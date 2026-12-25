// Geurie, NSW — real village and Bald Hill Reserve, reached as an independently loaded
// Lantern Road region. Pure data (no three.js) so the world builder, gameplay, saves and
// Node tests share one geographic contract.
//
// Evidence boundaries:
//  - streets, rail, waterways, park/reserve outlines and named public places: OpenStreetMap
//    (ODbL 1.0, © OpenStreetMap contributors), anchor = Geurie Station.
//  - building footprints inside the region: Microsoft Global ML Building Footprints
//    (CDLA Permissive 2.0, © Microsoft), fitted to rotated rectangles.
//  - terrain: SRTM 30 m public-domain elevation, bilinearly sampled.
//  - private homes are never named. The Unlit Lantern story, named game characters, interiors,
//    ruins, cave, camp and festival dressing are fictional and labelled as such in play.
import { GEURIE_OSM as OSM } from './geurie-osm-data.js';
import { GEURIE_BUILDINGS as FOOTPRINTS } from './geurie-buildings-data.js';
import { GEURIE_ELEVATION as ELEVATION } from './geurie-elevation-data.js';
export { OSM, FOOTPRINTS };

export const REGION = Object.freeze({ ...OSM.extent });
export const ANCHOR = Object.freeze({ ...OSM.anchor });
export const STREETS = OSM.roads;
export const RAIL = OSM.rail;
export const WATER = OSM.water;
export const AREAS = OSM.areas;
export const PLACES = OSM.places;
export const RESERVE = AREAS.find((a) => a.name === 'Geurie Bald Hill Reserve') || null;
export const PEAK = PLACES.find((p) => p.name === 'Geurie Bald Hill') || { x: -1384.4, z: 1053.8 };

// Bilinear SRTM elevation lookup in metres above sea level.
export function heightAt(x, z) {
  const xs = ELEVATION.xs, zs = ELEVATION.zs, hs = ELEVATION.heights;
  const fx = (x - xs[0]) / (xs[1] - xs[0]), fz = (z - zs[0]) / (zs[1] - zs[0]);
  const ix = Math.max(0, Math.min(xs.length - 2, Math.floor(fx))), iz = Math.max(0, Math.min(zs.length - 2, Math.floor(fz)));
  const tx = Math.max(0, Math.min(1, fx - ix)), tz = Math.max(0, Math.min(1, fz - iz));
  const w = xs.length;
  const h00 = hs[iz * w + ix], h10 = hs[iz * w + ix + 1], h01 = hs[(iz + 1) * w + ix], h11 = hs[(iz + 1) * w + ix + 1];
  return (h00 * (1 - tx) + h10 * tx) * (1 - tz) + (h01 * (1 - tx) + h11 * tx) * tz;
}

// Footprints are snapped to real buildings so bespoke models replace, never duplicate, the
// generic house. A footprint index means "this actual mapped building"; use -1 for new sites.
const snap = (index) => {
  if (index < 0) return null;
  const [x, z, w, d, yaw, h] = FOOTPRINTS[index];
  return { x, z, w, d, yaw, h };
};
const landmark = (base, index = -1) => {
  const s = snap(index);
  return Object.freeze({ ...base, footprint: index, x: s?.x ?? base.osmX, z: s?.z ?? base.osmZ,
    w: s?.w ?? base.w ?? 10, d: s?.d ?? base.d ?? 8, yaw: s?.yaw ?? base.yaw ?? 0,
    height: s?.h || base.height || 4 });
};

// Public landmarks only. Street addresses are those published by the NSW LEP/OSM for public
// buildings, not private residences. Fictional uses are marked in `fiction`.
export const LANDMARKS = Object.freeze([
  landmark({ id: 'station', name: 'Geurie Station', kind: 'station', osmX: 0, osmZ: 0, height: 4.2,
    note: 'Main Western Line railway station (opened 1885); the game arrival point.', fiction: 'The lamplit platform scene is fictional.' }),
  landmark({ id: 'mitchell-inn', name: 'Mitchell Inn', kind: 'inn', osmX: -25.8, osmZ: 56.1, height: 8.2,
    note: 'Village hotel on Buckenbah Street; the tavern in the story.' }, 31),
  landmark({ id: 'post-office', name: 'Geurie Post Office', kind: 'post-office', osmX: -6, osmZ: 71.1, height: 4.2,
    note: 'Village post office named in OpenStreetMap.' }, 123),
  landmark({ id: 'heritage-cafe', name: 'Heritage Cafe', kind: 'cafe', osmX: -1.2, osmZ: 75.1, height: 4.2,
    note: 'Village cafe named in OpenStreetMap, sharing the post-office building block.' }, 123),
  landmark({ id: 'police', name: 'Geurie Police Station', kind: 'police', osmX: -279.5, osmZ: 162.5, height: 4.2,
    note: 'Local police station named in OpenStreetMap.' }, 284),
  landmark({ id: 'st-matthews', name: 'St Matthews', kind: 'church', osmX: 27.7, osmZ: -144.8, height: 7.5,
    note: 'Catholic church on Narragal Street named in OpenStreetMap.' }, 462),
  landmark({ id: 'holy-name', name: 'Holy Name of Jesus', kind: 'church', osmX: -297.7, osmZ: 216.9, height: 7.2,
    note: 'Church named in OpenStreetMap.' }, 283),
  landmark({ id: 'school', name: 'Geurie Public School', kind: 'school', osmX: -104, osmZ: -224.9, height: 8.0,
    note: 'Public school on Narragal Street, mapped by OpenStreetMap.' }, 260),
  landmark({ id: 'war-memorial-hall', name: 'Geurie War Memorial Hall', kind: 'hall', osmX: -47, osmZ: -144, height: 6.0,
    note: 'War Memorial Hall, 36 Narragal Street (NSW heritage register). Its exact position on Narragal Street is a mapped-building approximation.', fiction: 'Interior and festival use are fictional.' }, 4),
  landmark({ id: 'pitstop', name: 'Geurie Pitstop Garage', kind: 'garage', osmX: -122.6, osmZ: -11.9, height: 4.2,
    note: 'Village service station and fast-food stop named in OpenStreetMap.' }, 420),
  landmark({ id: 'bowling-club', name: 'Geurie Bowling Club', kind: 'bowling', osmX: -372.2, osmZ: 94, height: 4.2,
    note: 'Bowling club on Jennings Street, named in OpenStreetMap.' }, 422),
  landmark({ id: 'pool', name: 'Geurie Public Pool', kind: 'pool', osmX: -17, osmZ: 263, height: 4.0,
    note: 'Public swimming pool on Mitchell Street, mapped in OpenStreetMap; the pool water/fence is reconstructed.' }),
  landmark({ id: 'showground', name: 'Geurie Showground', kind: 'showground', osmX: 700, osmZ: -394, height: 3.2,
    note: 'Showground east of the village; only the western edge is inside this game region.' }),
]);

// Fictional Lantern Road adventure sites on and around Bald Hill. They are not real ruins or caves.
export const SITES = Object.freeze({
  arrival: Object.freeze({ id: 'arrival', name: 'Geurie Station platform', x: 9.4, z: 7.2, yaw: 0.7 }),
  innDoor: Object.freeze({ id: 'innDoor', name: 'Mitchell Inn door', x: -26, z: 70, yaw: 0 }),
  innInteriorSpawn: Object.freeze({ x: 4007, z: 3003.5, yaw: 0 }),
  caveInteriorSpawn: Object.freeze({ x: 4300, z: 3010, yaw: 0 }),
  trailhead: Object.freeze({ id: 'trailhead', name: 'Bald Hill trailhead', x: -836, z: -18 }),
  camp: Object.freeze({ id: 'camp', name: 'The Wayfarer’s Camp', x: -884, z: 575 }),
  ruin: Object.freeze({ id: 'ruin', name: 'The Broken Lantern Ruin', x: -1008, z: 720 }),
  cave: Object.freeze({ id: 'cave', name: 'The Hollow Cave', x: -1180, z: 880 }),
  summit: Object.freeze({ id: 'summit', name: 'Bald Hill Beacon', x: PEAK.x, z: PEAK.z }),
  hound: Object.freeze({ id: 'hound', name: 'Hollow Hound', x: -930, z: 625 }),
  warden: Object.freeze({ id: 'warden', name: 'The Hollow Warden', x: PEAK.x - 9, z: PEAK.z + 10 }),
});

// The lower track follows surveyed OSM tracks; the upper spur to the summit is a fictional
// Lantern Road walking route, not a claim that a formal public track exists there.
export const TRAIL = Object.freeze([
  [-827, -18], [-853, 107], [-865, 156], [-868, 203], [-875, 240], [-878, 304],
  [-903, 451], [-915, 497], [-878, 569], [-870, 654], [-930, 690], [-1008, 720],
  [-1060, 770], [-1120, 825], [-1180, 880], [-1280, 960], [PEAK.x, PEAK.z],
]);

export const landing = Object.freeze({ x: SITES.arrival.x, z: SITES.arrival.z, yaw: SITES.arrival.yaw });

export function insideRegion(x, z) {
  return x >= REGION.x0 && x <= REGION.x1 && z >= REGION.z0 && z <= REGION.z1;
}

// Nearest road-facing point of a mapped landmark footprint, used for doors, NPCs and prompts.
// It is an approximation for access, not a survey of the building entrance.
export function frontPoint(lm, extra = 2) {
  let best = Infinity, bx = lm.x, bz = lm.z;
  for (const r of STREETS) for (let i = 0; i < r.pts.length - 1; i++) {
    const ax = r.pts[i][0], az = r.pts[i][1], dx = r.pts[i + 1][0] - ax, dz = r.pts[i + 1][1] - az, l = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((lm.x - ax) * dx + (lm.z - az) * dz) / l)), x = ax + dx * t, z = az + dz * t, d = Math.hypot(lm.x - x, lm.z - z);
    if (d < best) { best = d; bx = x; bz = z; }
  }
  const dx = bx - lm.x, dz = bz - lm.z, c = Math.cos(lm.yaw), s = Math.sin(lm.yaw);
  const lx = c * dx - s * dz, lz = s * dx + c * dz;
  const side = Math.abs(lx) / Math.max(1, lm.w) >= Math.abs(lz) / Math.max(1, lm.d) ? (lx > 0 ? '+x' : '-x') : (lz > 0 ? '+z' : '-z');
  let px, pz, ox, oz;
  if (side === '+x') { const l = lm.w / 2 + extra; ox = c; oz = -s; px = lm.x + c * l; pz = lm.z - s * l; }
  else if (side === '-x') { const l = -(lm.w / 2 + extra); ox = -c; oz = s; px = lm.x + c * l; pz = lm.z - s * l; }
  else if (side === '+z') { const l = lm.d / 2 + extra; ox = s; oz = c; px = lm.x + s * l; pz = lm.z + c * l; }
  else { const l = -(lm.d / 2 + extra); ox = -s; oz = -c; px = lm.x + s * l; pz = lm.z + c * l; }
  return { x: px, z: pz, out: [ox, oz], yaw: Math.atan2(ox, oz), side, roadDistance: best };
}
