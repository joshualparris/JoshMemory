// Converts the central Geurie OpenStreetMap extract into the compact shared-region data
// module src/world/geurie-osm-data.js. Run: node tools/geurie-osm.mjs [file.osm|--fetch]
//
// Map data © OpenStreetMap contributors, ODbL 1.0 (https://www.openstreetmap.org/copyright).
// Privacy: residential buildings are never named; named homes lose name and address.
// The anchor is the surveyed Geurie Station node, so x is metres east and z metres south of it.
import fs from 'node:fs';
const BBOX = { minlat: -32.425, minlon: 148.785, maxlat: -32.37, maxlon: 148.875 };
const ANCHOR = { lat: -32.3978912, lon: 148.8304871 };
const EXTENT = { x0: -1600, x1: 800, z0: -1000, z1: 2000 };
let src = process.argv[2];
if (src === '--fetch' || !src) {
  src = '/tmp/geurie.osm';
  const url = `https://api.openstreetmap.org/api/0.6/map?bbox=${BBOX.minlon},${BBOX.minlat},${BBOX.maxlon},${BBOX.maxlat}`;
  const res = await fetch(url, { headers: { 'user-agent': 'RepositoryTownGeurie/1.0' }, signal: AbortSignal.timeout(180000) });
  if (!res.ok) throw new Error('OpenStreetMap API HTTP ' + res.status);
  fs.writeFileSync(src, await res.text());
}
const xml = fs.readFileSync(src, 'utf8');
const attrs = (s) => Object.fromEntries([...s.matchAll(/(\w[\w:]*)="([^"]*)"/g)].map((m) => [m[1], m[2].replace(/&amp;/g, '&').replace(/&apos;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>')]));
const tagsOf = (body) => Object.fromEntries([...body.matchAll(/<tag ([^>]*)\/>/g)].map((m) => { const a = attrs(m[1]); return [a.k, a.v]; }));
const R = 6371008.8, k = Math.PI / 180, cosLat = Math.cos(ANCHOR.lat * k);
const proj = (lat, lon) => [Math.round((lon - ANCHOR.lon) * k * R * cosLat * 10) / 10, Math.round(-(lat - ANCHOR.lat) * k * R * 10) / 10];
const inside = ([x, z]) => x >= EXTENT.x0 && x <= EXTENT.x1 && z >= EXTENT.z0 && z <= EXTENT.z1;

const nodes = new Map(), poiNodes = [];
for (const m of xml.matchAll(/<node ([^>]*?)(\/>|>([\s\S]*?)<\/node>)/g)) {
  const a = attrs(m[1]); const n = { id: a.id, lat: +a.lat, lon: +a.lon, tags: m[3] ? tagsOf(m[3]) : {} };
  nodes.set(n.id, n); if (n.tags.name) poiNodes.push(n);
}
const ways = [];
for (const m of xml.matchAll(/<way ([^>]*?)>([\s\S]*?)<\/way>/g)) {
  const refs = [...m[2].matchAll(/<nd ref="(\d+)"/g)].map((r) => r[1]);
  ways.push({ id: attrs(m[1]).id, refs, tags: tagsOf(m[2]) });
}
const nodeAt = (id) => nodes.get(id);
const line = (w) => w.refs.map(nodeAt).filter(Boolean).map((n) => proj(n.lat, n.lon));

// Clip a polyline to the game rectangle, emitting continuous runs with boundary points.
function clipSegment(a, b) {
  const [x0, z0] = a, [x1, z1] = b; const dx = x1 - x0, dz = z1 - z0;
  let t0 = 0, t1 = 1;
  for (const [p, q] of [[-dx, x0 - EXTENT.x0], [dx, EXTENT.x1 - x0], [-dz, z0 - EXTENT.z0], [dz, EXTENT.z1 - z0]]) {
    if (p === 0) { if (q < 0) return null; continue; }
    const t = q / p;
    if (p < 0) { if (t > t1) return null; if (t > t0) t0 = t; }
    else { if (t < t0) return null; if (t < t1) t1 = t; }
  }
  return [[x0 + t0 * dx, z0 + t0 * dz], [x0 + t1 * dx, z0 + t1 * dz]];
}
function clipLine(points) {
  const runs = []; let cur = [];
  for (let i = 0; i < points.length - 1; i++) {
    const c = clipSegment(points[i], points[i + 1]); if (!c) { if (cur.length > 1) runs.push(cur); cur = []; continue; }
    if (!cur.length || Math.hypot(cur.at(-1)[0] - c[0][0], cur.at(-1)[1] - c[0][1]) > 0.2) { if (cur.length > 1) runs.push(cur); cur = [c[0]]; }
    cur.push(c[1]);
  }
  if (cur.length > 1) runs.push(cur);
  return runs.map((r) => r.map(([x, z]) => [Math.round(x * 10) / 10, Math.round(z * 10) / 10]));
}
const ROAD_WIDTH = { trunk: 10, primary: 9, secondary: 9, tertiary: 8, unclassified: 7, residential: 7, service: 4.5, living_street: 6, track: 3.5, path: 1.8, footway: 1.8, steps: 1.6 };
const PRIVATE = (t) => /^(house|residential|detached|semidetached_house|bungalow)$/.test(t.building || '') || (/\b(house|residence|home)\b/i.test(t.name || '') && !t.shop && !t.amenity && !t.tourism);
const PERSON_NAMED = (name) => /\bby [A-Z][a-z]+|photograph/i.test(name || '');
const out = { source: 'OpenStreetMap', licence: 'ODbL 1.0', attribution: '© OpenStreetMap contributors', exported: new Date().toISOString().slice(0, 10),
  bbox: BBOX, anchor: ANCHOR, extent: EXTENT, roads: [], rail: [], water: [], areas: [], places: [], buildings: [] };
for (const w of ways) {
  const t = w.tags;
  if (t.highway && ROAD_WIDTH[t.highway]) { for (const pts of clipLine(line(w))) out.roads.push({ name: t.name || '', kind: t.highway, width: ROAD_WIDTH[t.highway], surface: t.surface || '', pts }); continue; }
  if (t.railway === 'rail') { for (const pts of clipLine(line(w))) out.rail.push({ name: t.name || '', pts }); continue; }
  if (t.waterway === 'river' || t.waterway === 'stream' || t.waterway === 'canal') { for (const pts of clipLine(line(w))) out.water.push({ kind: t.waterway, name: t.name || '', closed: false, pts }); continue; }
  if (t.railway === 'platform') { for (const pts of clipLine(line(w))) out.areas.push({ kind: 'platform', name: t.name || '', pts }); continue; }
  const raw = line(w); if (raw.length < 4) continue;
  const pts = raw.map(([x, z]) => [Math.round(x * 10) / 10, Math.round(z * 10) / 10]).slice(0, -1);
  if (!inside(pts[0])) continue;
  if (t.natural === 'water') out.water.push({ kind: 'water', name: t.name || '', closed: true, pts });
  else if (t.building) {
    const priv = PRIVATE(t), name = priv ? '' : (PERSON_NAMED(t.name) ? '' : t.name || '');
    out.buildings.push({ kind: t.building, name, levels: +t['building:levels'] || 0, amenity: t.amenity || t.shop || t.tourism || '', pts });
  } else if (t.leisure || t.landuse || t.natural === 'wood' || t.amenity === 'parking' || t.amenity === 'school' || t.amenity === 'cemetery') {
    out.areas.push({ kind: t.leisure || t.landuse || t.natural || t.amenity, name: t.name || '', pts });
  }
}
const centroid = (pts) => pts.reduce((a, p) => [a[0] + p[0] / pts.length, a[1] + p[1] / pts.length], [0, 0]).map((v) => Math.round(v * 10) / 10);
const addPlace = (t, pos) => {
  if (PRIVATE(t) || t.highway || t.railway || t.waterway || t.place) return;
  const kind = t.shop || t.amenity || t.tourism || t.office || t.leisure || t.craft || t.historic || t.healthcare || t.natural || '';
  if (!kind) return;
  const name = PERSON_NAMED(t.name) ? kind.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase()) : (t.name || '');
  if (!name) return;
  out.places.push({ name, kind, street: t['addr:street'] || '', number: t['addr:housenumber'] || '', x: pos[0], z: pos[1] });
};
for (const n of poiNodes) if (n.tags.name) { const p = proj(n.lat, n.lon); if (inside(p)) addPlace(n.tags, p); }
for (const w of ways) if (w.tags.name && !w.tags.building) { const pts = line(w); if (pts.length > 3) { const c = centroid(pts); if (inside(c)) addPlace(w.tags, c); } }
out.places = out.places.filter((p, i, a) => a.findIndex((q) => q.name === p.name && Math.hypot(q.x - p.x, q.z - p.z) < 60) === i);
const dest = new URL('../src/world/geurie-osm-data.js', import.meta.url);
fs.writeFileSync(dest, `// Generated by tools/geurie-osm.mjs from an OpenStreetMap extract — do not edit by hand.
// Map data © OpenStreetMap contributors, ODbL 1.0 — https://www.openstreetmap.org/copyright
// Local metres: x east, z south, origin at Geurie Station. Region extent is clipped.
export const GEURIE_OSM = ${JSON.stringify(out)};
`);
console.log(`wrote geurie-osm-data.js: ${out.roads.length} roads, ${out.rail.length} rail, ${out.water.length} water, ${out.areas.length} areas, ${out.places.length} places, ${out.buildings.length} OSM buildings`);
