// Geurie outdoor world: SRTM terrain, OSM roads/rail/reserve, Microsoft-traced building
// footprints, hand-built public landmarks, Bald Hill adventure sites and interpretive
// vegetation. It reuses Repository Town's merged Builder, CollisionWorld and label sprite.
import * as THREE from 'three';
import { Builder } from './builder.js';
import { CollisionWorld } from '../engine/collision.js';
import { makeLabel } from '../ui/labels.js';
import { LANDMARKS, STREETS, RAIL, WATER, AREAS, FOOTPRINTS, SITES, TRAIL, REGION, heightAt, RESERVE, WATER as CREEKS, ANCHOR } from './geurie-layout.js';

const rgb = (hex) => new THREE.Color(hex);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function inPoly(x, z, pts) { let c = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [xi, zi] = pts[i], [xj, zj] = pts[j]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c; } return c; }
const dist2 = (ax, az, bx, bz) => (ax - bx) ** 2 + (az - bz) ** 2;
function segDist2(px, pz, ax, az, bx, bz) { const dx = bx - ax, dz = bz - az, l = dx * dx + dz * dz || 1; const t = clamp(((px - ax) * dx + (pz - az) * dz) / l, 0, 1); return { d: dist2(px, pz, ax + dx * t, az + dz * t), x: ax + dx * t, z: az + dz * t }; }
function colorGeometry(g, hex) { const c = rgb(hex), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('uv'); return g; }

// Adds a roof prism into a Builder's merged vertex-colour batch. Local coords are the
// builder's current frame; the ridge runs along the longer horizontal axis unless requested.
function addGableRoof(b, color, w, d, h, y = 0, ridge = null, ox = 0, oz = 0) {
  const alongX = ridge ? ridge === 'x' : w >= d;
  const W = alongX ? w : d, D = alongX ? d : w, hw = W / 2, hd = D / 2;
  const v = [[-hw, 0, -hd], [-hw, 0, hd], [-hw, h, 0], [hw, 0, -hd], [hw, 0, hd], [hw, h, 0]];
  if (!alongX) for (const p of v) [p[0], p[2]] = [p[2], p[0]];
  const faces = [[1, 4, 5], [1, 5, 2], [0, 2, 5], [0, 5, 3], [0, 1, 2], [3, 5, 4]];
  const pos = [], col = rgb(color), colors = [];
  for (const f of faces) for (const i of f) { pos.push(v[i][0] + ox, v[i][1] + y, v[i][2] + oz); colors.push(col.r, col.g, col.b); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  // Builder's shared primitives are indexed; keep the merged batch compatible.
  g.setIndex([...Array(pos.length / 3).keys()]);
  g.computeVertexNormals();
  g.applyMatrix4(b.matrix);
  b.parts.push(g);
}

// Flat ribbon that follows terrain. Colours are per-vertex for one merged draw call.
class Ribbons {
  constructor() { this.pos = []; this.col = []; this.idx = []; }
  add(points, width, lift, hex, { close = false } = {}) {
    if (!points || points.length < 2) return;
    const base = this.pos.length / 3, c = rgb(hex);
    for (let i = 0; i < points.length; i++) {
      const prev = points[Math.max(0, i - 1)], next = points[Math.min(points.length - 1, i + 1)];
      let tx = next[0] - prev[0], tz = next[1] - prev[1]; const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l;
      const nx = -tz, nz = tx, hw = width / 2;
      for (const s of [-1, 1]) { const x = points[i][0] + nx * hw * s, z = points[i][1] + nz * hw * s; this.pos.push(x, heightAt(x, z) + lift, z); this.col.push(c.r, c.g, c.b); }
    }
    for (let i = 0; i < points.length - 1; i++) { const a = base + i * 2; this.idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setIndex(this.idx); g.computeVertexNormals(); return g;
  }
}

// Terrain colour: valley pasture, dry hill grass, exposed rock, and darker woodland floor.
function terrainColor(x, z, h, slope, reserve) {
  const low = rgb('#7d8a55'), dry = rgb('#9b9560'), rock = rgb('#8a7e6a'), wood = rgb('#4f6545');
  const t = clamp((h - 305) / 120, 0, 1);
  const c = low.clone().lerp(dry, clamp(t * 1.45 + (Math.sin(x * 0.013) * Math.cos(z * 0.011)) * 0.13, 0, 1));
  if (reserve) c.lerp(wood, 0.46 + 0.15 * Math.sin(x * 0.009 + z * 0.007));
  c.lerp(rock, clamp((slope - 0.2) * 2.2, 0, 0.6));
  // faint patchwork variation without claiming real crop boundaries
  c.multiplyScalar(0.93 + 0.11 * Math.sin(x * 0.027 + z * 0.019));
  return c;
}

function makeSky() {
  const geo = new THREE.SphereGeometry(3200, 24, 14);
  const pos = geo.attributes.position, colors = [];
  const top = rgb('#182947'), mid = rgb('#845c6e'), horizon = rgb('#e6a06e'), bottom = rgb('#5f5f55');
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i) / 3200, t = clamp((y + 0.1) / 1.1, 0, 1);
    let c;
    if (t < 0.18) c = bottom.clone().lerp(horizon, t / 0.18);
    else if (t < 0.5) c = horizon.clone().lerp(mid, (t - 0.18) / 0.32);
    else c = mid.clone().lerp(top, (t - 0.5) / 0.5);
    colors.push(c.r, c.g, c.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }));
  mesh.renderOrder = -10; mesh.name = 'geurie-sky-dome';
  return mesh;
}

function canvasGlow(colour = '255,190,90') {
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, `rgba(${colour},0.95)`); g.addColorStop(0.28, `rgba(${colour},0.45)`); g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; return tex;
}

// A public-landmark storey model in the landmark's rotated local frame.
function buildLandmark(b, glow, labels, lms, base, kind) {
  const lm = lms[0], { w, d, height } = lm;
  const localGlow = new THREE.Group(); localGlow.position.set(lm.x, base, lm.z); localGlow.rotation.y = lm.yaw; glow.add(localGlow);
  const wall = { station: '#bfa889', inn: '#a75d49', 'post-office': '#d9cbb4', cafe: '#d9cbb4', police: '#b39a86', church: '#e5dfd0', school: '#b97f65', hall: '#d7c7aa', garage: '#c9c4b8', bowling: '#cbbda9', pool: '#d8cfbc', showground: '#c9b99d' }[kind] || '#c7b59d';
  const roof = { station: '#575b5e', inn: '#4e5558', 'post-office': '#6e4b3e', police: '#5b5b60', church: '#5d5a55', school: '#5d6364', hall: '#76604e', garage: '#8e9598', bowling: '#5e6a6c' }[kind] || '#615b53';
  const H = Math.max(lm.height || 4.2, kind === 'inn' ? 7.4 : kind === 'school' ? 5.6 : kind === 'church' ? 5.6 : 4.1);
  b.at(lm.x, base, lm.z, lm.yaw, () => {
    b.block(wall, w - 0.35, H, d - 0.35, 0, 0, 0);
    const roofH = kind === 'church' ? 4.2 : kind === 'inn' ? 2.4 : 1.8;
    addGableRoof(b, roof, w + 0.8, d + 0.8, roofH, H);
    // eaves fascia
    b.box('#e8dfc9', w + 0.9, 0.16, d + 0.9, 0, H + 0.05, 0);
    // chimneys
    b.block('#7a5d4d', 0.7, 1.5, 0.7, w * 0.25, H + roofH * 0.35, 0.2);
    if (kind === 'inn') {
      // two-storey verandah, warm windows, balcony rail and posts
      b.box('#3d3b38', w + 2.2, 0.18, 3.6, 0, 3.65, d / 2 + 1.35);
      b.box('#463f37', w + 2.2, 0.15, 1.0, 0, 7.05, d / 2 + 0.4);
      for (let i = -5; i <= 5; i++) b.cyl('#e8dcc3', 0.09, 3.5, i * (w / 11), 1.75, d / 2 + 2.9);
      for (let i = -5; i <= 5; i++) b.cyl('#e8dcc3', 0.07, 3.5, i * (w / 11), 5.3, d / 2 + 0.2);
      b.box('#e8dcc3', w + 2.2, 0.12, 0.14, 0, 5.15, d / 2 + 2.9);
      for (let i = -4; i <= 4; i++) for (let f = 0; f < 2; f++) glowWindow(localGlow, lm, 0, 0, i * (w / 9), 1.95 + f * 3.55, d / 2 + 0.19, 0, 0, 0.95, 1.25, '#ffc56e');
      // entrance
      b.box('#2f2420', 2.1, 2.75, 0.25, w * 0.18, 1.38, d / 2 + 0.16);
      b.box('#e6c15d', 0.11, 0.11, 0.08, w * 0.18 + 0.65, 1.35, d / 2 + 0.32);
      // hanging sign board
      b.box('#3a2923', 3.2, 0.75, 0.16, 0, 4.1, d / 2 + 3.3);
    } else if (kind === 'church') {
      // tower + spire at the front-west corner
      const tx = -w / 2 + 0.9, tz = d / 2 - 0.9;
      b.block(wall, 3.2, H + 3.8, 3.2, tx, 0, tz);
      b.add('cone', roof, 4.3, 5.0, 4.3, tx, H + 6.4, tz);
      b.box('#d8c695', 0.11, 1.0, 0.11, tx, H + 9.0, tz);
      b.box('#d8c695', 0.58, 0.11, 0.11, tx, H + 8.8, tz);
      b.ring('#d7b765', 0.34, tx, H + 4.4, tz + 1.65, Math.PI / 2);
      // arched-looking tall windows
      for (let i = -2; i <= 2; i++) if (i !== 0) glowWindow(localGlow, lm, 0, 0, i * (w / 6.5), 2.35, d / 2 + 0.18, 0, 0, 0.75, 2.0, '#fff0bd');
      b.box('#3a2e28', 1.7, 2.8, 0.25, 0.3, 1.4, d / 2 + 0.16);
    } else if (kind === 'school') {
      for (let i = -3; i <= 3; i++) { if (i === 0) continue; glowWindow(localGlow, lm, 0, 0, i * (w / 7.2), 2.2, d / 2 + 0.18, 0, 0, 1.2, 1.45, '#ffe3a2'); }
      b.box('#3a2e28', 1.4, 2.4, 0.2, 0, 1.2, d / 2 + 0.17);
      // portico roof and sign
      b.box('#e9e0ce', 6.0, 0.2, 2.2, 0, 3.1, d / 2 + 1.0);
      for (const sx of [-2.6, 2.6]) b.cyl('#e9e0ce', 0.12, 3.0, sx, 1.5, d / 2 + 2.0);
    } else if (kind === 'hall') {
      b.box('#e8ddc8', 3.2, 0.78, 0.18, 0, 3.3, d / 2 + 0.2);
      b.box('#3a2e28', 2.4, 2.65, 0.22, 0, 1.325, d / 2 + 0.16);
      for (let i = -2; i <= 2; i++) if (i !== 0) glowWindow(localGlow, lm, 0, 0, i * (w / 6), 2.0, d / 2 + 0.18, 0, 0, 0.95, 1.5, '#ffd897');
      b.box('#d7c7aa', 3.8, 0.18, 1.8, 0, 2.95, d / 2 + 0.95);
    } else if (kind === 'police') {
      b.box('#e9e5da', 2.8, 0.55, 0.16, 0, 3.1, d / 2 + 0.17);
      b.box('#334153', 1.3, 2.3, 0.22, -0.7, 1.15, d / 2 + 0.16);
      b.ball('#4f84d8', 0.18, 1.3, 3.45, d / 2 + 0.3);
      glowWindow(localGlow, lm, 0, 0, 1.9, 1.9, d / 2 + 0.18, 0, 0, 0.9, 1.2, '#bfe3ff');
    } else if (kind === 'garage') {
      b.box('#e7e2d6', 1.0, 0.25, 5.6, 0, 3.35, d / 2 + 2.2);
      for (const sx of [-2.2, 2.2]) b.cyl('#5c6066', 0.14, 3.25, sx, 1.62, d / 2 + 2.2);
      b.box('#44484b', 2.7, 2.55, 0.22, 0, 1.275, d / 2 + 0.16);
      b.box('#d94a38', 0.8, 1.35, 0.5, -1.7, 0.68, d / 2 + 1.8);
      b.box('#d9c25b', 0.12, 2.5, 0.12, d / 2 - 2.2, 1.25, d / 2 + 0.16);
      b.box('#3a3a3a', 0.7, 0.55, 0.55, d / 2 - 2.55, 2.2, d / 2 + 0.16);
    } else if (kind === 'bowling') {
      b.box('#f0eadc', 3.0, 0.5, 0.16, 0, 3.2, d / 2 + 0.17);
      for (let i = -2; i <= 2; i++) glowWindow(localGlow, lm, 0, 0, i * (w / 6), 1.95, d / 2 + 0.18, 0, 0, 1.0, 1.25, '#ffd68f');
      b.box('#3a2e28', 1.2, 2.3, 0.2, 0, 1.15, d / 2 + 0.16);
    } else if (kind === 'post-office') {
      b.box('#efe7d8', 3.0, 0.55, 0.16, -w * 0.22, 3.15, d / 2 + 0.17);
      b.box('#efe7d8', 3.0, 0.55, 0.16, w * 0.22, 3.15, d / 2 + 0.17);
      b.box('#3d3029', 1.35, 2.4, 0.2, -w * 0.22, 1.2, d / 2 + 0.16);
      b.box('#3d3029', 1.35, 2.4, 0.2, w * 0.22, 1.2, d / 2 + 0.16);
      for (const sx of [-w * 0.12, w * 0.1]) glowWindow(localGlow, lm, 0, 0, sx, 1.95, d / 2 + 0.18, 0, 0, 0.9, 1.2, '#ffe4a8');
      b.box('#c23d31', 0.85, 0.9, 0.5, w / 2 + 0.75, 1.0, d / 2 + 2.2);
    } else if (kind === 'cafe') {
      // sign and awning added on the shared post-office building
      b.box('#e8dfc9', 1.9, 0.5, 3.2, 0, 3.0, d / 2 + 1.3);
      b.box('#8c3e36', 2.6, 0.15, 2.8, 0.3, 2.8, d / 2 + 1.25);
      for (const sx of [0.1, 1.9]) b.cyl('#e8dfc9', 0.09, 2.8, sx, 1.4, d / 2 + 2.55);
    } else if (kind === 'pool') {
      b.box('#5e6d78', 0.18, 0.05, 4.0, 0, 0.15, 0);
      b.box('#3d9fbb', w + 4, 0.22, d + 4, 0, 0.04, 0);
    }
  });
}

function glowWindow(localGlow, lm, offX, offY, lx, ly, lz, rx, ry, w, h, colour) {
  const mat = new THREE.MeshBasicMaterial({ color: colour, transparent: true, opacity: 0.88, side: THREE.DoubleSide, depthWrite: false });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  // Local frame: +z is the road-facing front, so every landmark's windows turn with its footprint.
  m.position.set(lx, ly, lz); localGlow.add(m);
}

// A simple 3D figure factory that falls back gracefully if the resident rig cannot be built.
function makeFigure(id, person, makeLabel, labelText) {
  let fig = null;
  try {
    const { makeResidentFigure } = makeResidentFigureModule;
    fig = makeResidentFigure(id, person, { mode: 'casual' });
    const g = fig.group; g.position.y = 0;
    if (labelText) { const label = makeLabel(labelText, 'prop'); label.position.set(0, 2.45, 0); label.scale.multiplyScalar(0.7); g.add(label); }
    return { fig, group: g };
  } catch (e) {
    const g = new THREE.Group(); const mat = new THREE.MeshLambertMaterial({ color: person.color || 0x596273 });
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 0.85, 4, 8), mat); body.position.y = 1.15; g.add(body);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.23, 10, 8), new THREE.MeshLambertMaterial({ color: person.skin || 0xd7a27e })); head.position.y = 1.93; g.add(head);
    if (labelText) { const label = makeLabel(labelText, 'prop'); label.position.set(0, 2.45, 0); label.scale.multiplyScalar(0.7); g.add(label); }
    return { fig: null, group: g };
  }
}
// Late-bound import so a browser without the optional resident module can still boot the region.
let makeResidentFigureModule = {};
try { makeResidentFigureModule = await import('./resident-figure.js'); } catch {}

export function buildGeurieWorld(parent, label = makeLabel) {
  const group = new THREE.Group(); group.name = 'Geurie region'; parent.add(group);
  const b = new Builder(), colliders = [], glow = new THREE.Group(); glow.name = 'Warm windows'; group.add(glow);
  const labelSprites = [];
  const addLabel = (text, kind, x, y, z, scale = 1) => { const s = label(text, kind); s.position.set(x, y, z); s.scale.multiplyScalar(scale); group.add(s); labelSprites.push(s); return s; };

  // Sky and large base plane.
  group.add(makeSky());
  const base = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000), new THREE.MeshLambertMaterial({ color: '#5e6b50' }));
  base.rotation.x = -Math.PI / 2; base.position.set(-400, 292, 500); group.add(base);

  // Terrain mesh (20 m grid; SRTM interpolated).
  const TX0 = REGION.x0, TZ0 = REGION.z0, TX1 = REGION.x1, TZ1 = REGION.z1, STEP = 20;
  const nx = Math.round((TX1 - TX0) / STEP) + 1, nz = Math.round((TZ1 - TZ0) / STEP) + 1;
  const tpos = [], tcol = [], tidx = [];
  const reservePts = RESERVE?.pts || [];
  for (let iz = 0; iz < nz; iz++) for (let ix = 0; ix < nx; ix++) {
    const x = TX0 + ix * STEP, z = TZ0 + iz * STEP, h = heightAt(x, z);
    const dx = (heightAt(x + 10, z) - heightAt(x - 10, z)) / 20, dz = (heightAt(x, z + 10) - heightAt(x, z - 10)) / 20;
    const c = terrainColor(x, z, h, Math.hypot(dx, dz), reservePts.length && inPoly(x, z, reservePts));
    tpos.push(x, h, z); tcol.push(c.r, c.g, c.b);
  }
  for (let iz = 0; iz < nz - 1; iz++) for (let ix = 0; ix < nx - 1; ix++) { const a = iz * nx + ix, b2 = a + 1, c2 = a + nx, d2 = c2 + 1; tidx.push(a, c2, b2, b2, c2, d2); }
  const terrainGeo = new THREE.BufferGeometry();
  terrainGeo.setAttribute('position', new THREE.Float32BufferAttribute(tpos, 3));
  terrainGeo.setAttribute('color', new THREE.Float32BufferAttribute(tcol, 3));
  terrainGeo.setIndex(tidx); terrainGeo.computeVertexNormals();
  const terrain = new THREE.Mesh(terrainGeo, new THREE.MeshLambertMaterial({ vertexColors: true }));
  terrain.name = 'SRTM terrain'; group.add(terrain);

  // Roads, shoulders, tracks and the Lantern Road trail (one merged mesh each family).
  const roads = new Ribbons(), shoulders = new Ribbons();
  const roadColor = { trunk: '#414548', primary: '#45494d', secondary: '#4b4e51', tertiary: '#4e5052', residential: '#54575a', unclassified: '#58564f', service: '#666156', track: '#8e7d61', path: '#a18b67', footway: '#a18b67' };
  const lift = { trunk: 0.24, primary: 0.23, secondary: 0.22, tertiary: 0.21, residential: 0.20, unclassified: 0.19, service: 0.17, track: 0.13, path: 0.14, footway: 0.14 };
  for (const r of STREETS) {
    const paved = ['trunk', 'primary', 'secondary', 'tertiary', 'residential', 'unclassified', 'service'].includes(r.kind);
    if (paved) shoulders.add(r.pts, r.width + (r.kind === 'trunk' ? 3.4 : 2.2), lift[r.kind] - 0.015, r.kind === 'trunk' ? '#7d7665' : '#857e6d');
    roads.add(r.pts, r.width, lift[r.kind] || 0.15, roadColor[r.kind] || '#666156');
  }
  // Glowing trail from the reserve edge to the summit.
  const trailRibbon = new Ribbons(); trailRibbon.add(TRAIL, 1.8, 0.07, '#b28e58');
  const roadMesh = new THREE.Mesh(roads.geometry(), new THREE.MeshLambertMaterial({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  const shoulderMesh = new THREE.Mesh(shoulders.geometry(), new THREE.MeshLambertMaterial({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
  const trailMesh = new THREE.Mesh(trailRibbon.geometry(), new THREE.MeshLambertMaterial({ vertexColors: true, emissive: '#5b4022', emissiveIntensity: 0.16, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
  group.add(shoulderMesh, roadMesh, trailMesh);

  // Water: creeks as slightly wider blue-grey ribbons with a soft highlight.
  const waterRibbon = new Ribbons();
  for (const w of WATER) waterRibbon.add(w.pts, w.kind === 'water' ? 10 : 2.2, 0.09, w.kind === 'water' ? '#426b76' : '#587b82');
  if (waterRibbon.pos.length) group.add(new THREE.Mesh(waterRibbon.geometry(), new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.82 })));

  // Railway corridor: ballast, steel rails and sleepers following terrain.
  const railBase = new Ribbons(), railSteel = new Ribbons();
  const sleeperGeo = new THREE.BoxGeometry(2.3, 0.12, 0.3), sleeperMat = new THREE.MeshLambertMaterial({ color: '#4b3a2d' });
  const sleepers = [];
  for (const r of RAIL) {
    railBase.add(r.pts, 4.0, 0.11, '#696158');
    for (const side of [-0.78, 0.78]) {
      const pts = r.pts.map((p, i) => { const prev = r.pts[Math.max(0, i - 1)], next = r.pts[Math.min(r.pts.length - 1, i + 1)]; const tx = next[0] - prev[0], tz = next[1] - prev[1], l = Math.hypot(tx, tz) || 1; return [p[0] - (tz / l) * side, p[1] + (tx / l) * side]; });
      railSteel.add(pts, 0.16, 0.30, '#8c9396');
    }
    // Sleepers every ~2.4 m.
    for (let i = 0; i < r.pts.length - 1; i++) {
      const [ax, az] = r.pts[i], [bx, bz] = r.pts[i + 1], len = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(len / 2.4));
      for (let k = 0; k < n; k++) { const t = (k + 0.5) / n, x = lerp(ax, bx, t), z = lerp(az, bz, t), yaw = Math.atan2(bx - ax, bz - az); sleepers.push({ x, z, yaw, y: heightAt(x, z) + 0.17 }); }
    }
  }
  if (railBase.pos.length) {
    group.add(new THREE.Mesh(railBase.geometry(), new THREE.MeshLambertMaterial({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })));
    group.add(new THREE.Mesh(railSteel.geometry(), new THREE.MeshLambertMaterial({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 })));
    const inst = new THREE.InstancedMesh(sleeperGeo, sleeperMat, sleepers.length), m = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(1, 1, 1);
    sleepers.forEach((s, i) => { q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), s.yaw); m.compose(new THREE.Vector3(s.x, s.y, s.z), q, sc); inst.setMatrixAt(i, m); });
    inst.instanceMatrix.needsUpdate = true; inst.name = 'Railway sleepers'; group.add(inst);
  }

  // Landmark footprint grouping; these replace the generic traced houses.
  const byFootprint = new Map(), standalone = [];
  for (const lm of LANDMARKS) { if (lm.footprint >= 0) { if (!byFootprint.has(lm.footprint)) byFootprint.set(lm.footprint, []); byFootprint.get(lm.footprint).push(lm); } else standalone.push(lm); }
  const landmarkForIndex = new Map(); for (const [i, lms] of byFootprint) landmarkForIndex.set(i, lms);
  const random = rng(2818), wallPalette = ['#b88f77', '#c6ad91', '#d9cdbc', '#e1ddd3', '#9a7d66', '#c7b9a4', '#a46f59', '#cfc2af', '#8f8b82'];
  const roofPalette = ['#7d4d3c', '#565a5d', '#4d5e58', '#7b7770', '#6e5a4a', '#8a8175', '#45494d'];
  const trim = '#e5dcc9';
  function roadInfo(px, pz) {
    let best = Infinity, bx = px, bz = pz;
    for (const r of STREETS) for (let i = 0; i < r.pts.length - 1; i++) { const s = segDist2(px, pz, r.pts[i][0], r.pts[i][1], r.pts[i + 1][0], r.pts[i + 1][1]); if (s.d < best) { best = s.d; bx = s.x; bz = s.z; } }
    return { x: bx, z: bz, d: Math.sqrt(best) };
  }
  function frontSide(x, z, w, d, yaw) {
    const r = roadInfo(x, z), dx = r.x - x, dz = r.z - z, c = Math.cos(yaw), s = Math.sin(yaw);
    const lx = c * dx - s * dz, lz = s * dx + c * dz;
    return Math.abs(lx) / Math.max(1, w) >= Math.abs(lz) / Math.max(1, d) ? (lx > 0 ? '+x' : '-x') : (lz > 0 ? '+z' : '-z');
  }
  function addGeneric(fp, index) {
    const [x, z, w, d, yaw, h0] = fp;
    if (w < 4 || d < 4) return;
    const area = w * d, h = clamp(h0 > 1.5 ? h0 : 3.1 + random() * 1.3 + (area > 180 ? 0.9 : 0), 2.8, 8.2);
    const wall = wallPalette[Math.floor(random() * wallPalette.length)], roof = roofPalette[Math.floor(random() * roofPalette.length)];
    const baseY = heightAt(x, z) - 0.35, roofH = clamp(1.1 + Math.min(w, d) * 0.075, 1.2, 2.3);
    const front = frontSide(x, z, w, d, yaw);
    b.at(x, baseY, z, yaw, () => {
      b.block(wall, w - 0.25, h, d - 0.25, 0, 0, 0);
      b.box(trim, w - 0.18, 0.14, d - 0.18, 0, 0.06, 0);
      addGableRoof(b, roof, w + 0.7, d + 0.7, roofH, h);
      if (random() < 0.6) b.block('#7e6555', 0.55, roofH + 0.7, 0.55, w * (random() < 0.5 ? -0.26 : 0.26), h, d * 0.12);
      const windowMat = random() < 0.25 ? '#f0c66a' : '#31424b';
      // Front door + windows.
      const addFrontBox = (pos, along, y, width, height, depth, color) => {
        if (front === '+x') b.box(color, depth, height, width, w / 2 - 0.12, y, along);
        else if (front === '-x') b.box(color, depth, height, width, -w / 2 + 0.12, y, along);
        else if (front === '+z') b.box(color, width, height, depth, along, y, d / 2 - 0.12);
        else b.box(color, width, height, depth, along, y, -d / 2 + 0.12);
      };
      const span = (front === '+x' || front === '-x') ? d : w;
      addFrontBox(front, 0, 1.0, 1.0, 2.0, 0.18, '#34261f');
      for (const k of [-1, 1]) addFrontBox(front, k * Math.min(span * 0.28, 3.2), 1.55, 1.1, 1.0, 0.16, windowMat);
      if (h > 4.6) for (const k of [-1, 1]) addFrontBox(front, k * Math.min(span * 0.22, 2.8), h - 1.2, 1.0, 1.1, 0.16, windowMat);
      // modest verandah on buildings close to a street
      if (roadInfo(x, z).d < 24 && random() < 0.58) {
        const vw = Math.min(span * 0.7, 5.4), depth = 1.55;
        if (front === '+z' || front === '-z') { const sgn = front === '+z' ? 1 : -1; b.box(roof, vw, 0.14, depth, 0, 2.45, sgn * (d / 2 + depth / 2 - 0.1)); b.cyl(trim, 0.075, 2.35, -vw / 2 + 0.3, 1.18, sgn * (d / 2 + depth - 0.25)); b.cyl(trim, 0.075, 2.35, vw / 2 - 0.3, 1.18, sgn * (d / 2 + depth - 0.25)); }
        else { const sgn = front === '+x' ? 1 : -1; b.box(roof, depth, 0.14, vw, sgn * (w / 2 + depth / 2 - 0.1), 2.45, 0); b.cyl(trim, 0.075, 2.35, sgn * (w / 2 + depth - 0.25), 1.18, -vw / 2 + 0.3); b.cyl(trim, 0.075, 2.35, sgn * (w / 2 + depth - 0.25), 1.18, vw / 2 - 0.3); }
      }
    });
    const c = Math.cos(yaw), s = Math.sin(yaw), hw = w / 2, hd = d / 2, pts = [];
    for (const [lx, lz] of [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]]) pts.push([x + c * lx + s * lz, z - s * lx + c * lz]);
    colliders.push({ x0: Math.min(...pts.map((p) => p[0])), x1: Math.max(...pts.map((p) => p[0])), z0: Math.min(...pts.map((p) => p[1])), z1: Math.max(...pts.map((p) => p[1])), poly: pts });
  }

  // Build all 518 real outlines; landmark footprints are replaced once below.
  FOOTPRINTS.forEach((fp, i) => { if (!landmarkForIndex.has(i)) addGeneric(fp, i); });

  // Hand-built landmark buildings, each replacing its actual footprint or placed at its public site.
  for (const [fpIndex, lms] of byFootprint) {
    const lm = lms[0], baseY = heightAt(lm.x, lm.z) - 0.3;
    const kinds = new Set(lms.map((x) => x.kind));
    if (kinds.has('cafe') && kinds.has('post-office')) {
      buildLandmark(b, glow, labelSprites, lms, baseY, 'post-office');
      // A second awning/sign for the cafe half.
      b.at(lm.x, baseY, lm.z, lm.yaw, () => { b.box('#e8dfc9', 2.2, 0.55, 0.16, lm.w * 0.22, 3.15, lm.d / 2 + 0.19); b.box('#8c3e36', 2.5, 0.15, 2.6, lm.w * 0.22, 2.82, lm.d / 2 + 1.2); });
    } else buildLandmark(b, glow, labelSprites, lms, baseY, lms[0].kind);
    const c = Math.cos(lm.yaw), s = Math.sin(lm.yaw), hw = lm.w / 2, hd = lm.d / 2, pts = [];
    for (const [lx, lz] of [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]]) pts.push([lm.x + c * lx + s * lz, lm.z - s * lx + c * lz]);
    colliders.push({ x0: Math.min(...pts.map((p) => p[0])), x1: Math.max(...pts.map((p) => p[0])), z0: Math.min(...pts.map((p) => p[1])), z1: Math.max(...pts.map((p) => p[1])), poly: pts });
    for (const one of lms) {
      const lx = one.kind === 'cafe' ? lm.w * 0.22 : 0, ly = (one.kind === 'church' ? lm.height + 5.4 : lm.height + 3.3);
      const lc = Math.cos(lm.yaw), ls = Math.sin(lm.yaw);
      addLabel(one.name, 'street', lm.x + lc * lx + ls * (lm.d / 2 + (one.kind === 'inn' ? 2.2 : 1.1)), baseY + ly, lm.z - ls * lx + lc * (lm.d / 2 + (one.kind === 'inn' ? 2.2 : 1.1)), one.kind === 'inn' ? 1.15 : 0.9);
    }
  }

  // Station: an accessible platform and modest timber station building at the real rail stop.
  {
    const sx = 1.4, sz = -1.4, sy = heightAt(sx, sz), yaw = -0.62;
    b.at(sx, sy, sz, yaw, () => {
      b.box('#b7ad9c', 24, 0.12, 5.4, 0, 0.06, 0);
      b.box('#e4d8bc', 24.2, 0.06, 0.18, 0, 0.15, 2.6);
      b.block('#b78668', 9.2, 3.3, 4.2, -4, 0.12, -3.6);
      b.box('#ded3ba', 9.8, 0.15, 4.8, -4, 3.5, -3.6);
      addGableRoof(b, '#4b5154', 10.2, 5.0, 1.8, 0.12 + 3.3, 'x', -4, -3.6);
      // Wait-room windows and door.
      b.box('#3d3029', 1.3, 2.25, 0.18, -3.2, 1.245, -1.45);
      // Platform lamp posts.
      for (const x of [-8, 7]) { b.cyl('#1e262c', 0.08, 2.7, x, 1.75, 0.0); b.ball('#f6c064', 0.18, x, 3.15, 0); }
    });
    // Warm station windows on the front face, in the station's rotated local frame.
    const stationGlow = new THREE.Group(); stationGlow.position.set(sx, sy, sz); stationGlow.rotation.y = yaw; glow.add(stationGlow);
    for (const x of [-7.0, -4.8, -1.1]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.85, 1.3), new THREE.MeshBasicMaterial({ color: '#ffd58e', transparent: true, opacity: 0.9, depthWrite: false })); m.position.set(x, 2.1, -1.43); stationGlow.add(m); }
    // Only the station building is solid; the platform stays fully walkable.
    const sc = Math.cos(yaw), ss = Math.sin(yaw), scx = sx, scz = sz, stationPts = [];
    for (const [lx, lz] of [[-8.6, -5.7], [0.6, -5.7], [0.6, -1.5], [-8.6, -1.5]]) stationPts.push([scx + sc * lx + ss * lz, scz - ss * lx + sc * lz]);
    colliders.push({ x0: Math.min(...stationPts.map((p) => p[0])), x1: Math.max(...stationPts.map((p) => p[0])), z0: Math.min(...stationPts.map((p) => p[1])), z1: Math.max(...stationPts.map((p) => p[1])), poly: stationPts });
    addLabel('Geurie Station', 'street', sx - 4.0, sy + 6.3, sz - 3.2, 0.9);
  }

  // Wise Park, pool and showground edges are recognisable public spaces.
  for (const area of AREAS) {
    if (area.name === 'Wise Park') {
      // low fence and a picnic table
      const xs = area.pts.map((p) => p[0]), zs = area.pts.map((p) => p[1]), cx = (Math.min(...xs) + Math.max(...xs)) / 2, cz = (Math.min(...zs) + Math.max(...zs)) / 2;
      const y = heightAt(cx, cz) - 0.2;
      b.at(cx, y, cz, 0, () => { b.box('#cabfa7', 2.2, 0.14, 0.9, 0, 1.0, 0); b.box('#9a8b70', 2.2, 0.1, 0.32, 0, 0.62, 1.0); b.box('#9a8b70', 2.2, 0.1, 0.32, 0, 0.62, -1.0); for (const sx of [-0.8, 0.8]) { b.box('#766651', 0.16, 0.95, 0.16, sx, 0.48, 0); } });
    }
    if (area.name === 'Geurie Public Pool') {
      const xs = area.pts.map((p) => p[0]), zs = area.pts.map((p) => p[1]), cx = (Math.min(...xs) + Math.max(...xs)) / 2, cz = (Math.min(...zs) + Math.max(...zs)) / 2, y = heightAt(cx, cz);
      const w = Math.max(...xs) - Math.min(...xs) + 1, d = Math.max(...zs) - Math.min(...zs) + 1;
      b.at(cx, y - 0.12, cz, 0, () => { b.box('#c9bda7', w, 0.18, d, 0, 0.09, 0); b.box('#4aa6c0', w - 1.2, 0.08, d - 1.2, 0, 0.2, 0); for (let i = -1; i <= 1; i++) b.box('#d9eef5', w - 2, 0.028, 0.10, 0, 0.27, i * d * 0.19); });
      for (let i = 0; i < 8; i++) { const x = cx - w / 2 + i * w / 7; b.cyl('#77756e', 0.06, 1.1, x, y + 0.55, cz - d / 2); }
      addLabel('Geurie Public Pool', 'street', cx, y + 3.0, cz - d / 2 - 1.5, 0.8);
    }
    if (area.name === 'Tom Culkin Oval') {
      const xs = area.pts.map((p) => p[0]), zs = area.pts.map((p) => p[1]), cx = (Math.min(...xs) + Math.max(...xs)) / 2, cz = (Math.min(...zs) + Math.max(...zs)) / 2, y = heightAt(cx, cz);
      b.at(cx, y + 0.02, cz, 0, () => { b.box('#8faa6e', (Math.max(...xs) - Math.min(...xs)) * 0.82, 0.02, (Math.max(...zs) - Math.min(...zs)) * 0.36, 0, 0, 0); });
    }
    if (area.name === 'Geurie Showground') {
      addLabel('Geurie Showground', 'street', 620, heightAt(620, -394) + 5, -394, 0.8);
    }
  }

  // Adventure sites: signs, camp, ruin, cave mouth, summit beacon and a welcome sign.
  const wood = '#6e5843', stone = '#78746c', glowTex = canvasGlow('255,190,90');
  const addHalo = (x, y, z, color = 0xffb45b, scale = 2.4) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false })); s.position.set(x, y, z); s.scale.set(scale, scale, 1); group.add(s); return s; };
  // Trailhead sign at the reserve edge.
  { const { x, z } = SITES.trailhead, y = heightAt(x, z); b.at(x, y, z, 0.3, () => { b.block(wood, 0.18, 2.5, 0.18, -1.15, 0, 0); b.block(wood, 0.18, 2.5, 0.18, 1.15, 0, 0); b.box('#e6d6b2', 2.7, 0.8, 0.14, 0, 2.1, 0); }); addLabel('Bald Hill trailhead', 'interactive', x, y + 3.1, z, 0.9); }
  // Wayfarer's camp: canvas tent, fire ring, logs.
  { const { x, z } = SITES.camp, y = heightAt(x, z); b.at(x, y, z, 0.6, () => { b.add('cone', '#b9a77f', 5.2, 3.2, 4.4, 2.0, 1.7, -1.2, 0, 0, 0); b.box('#7d2f27', 3.0, 0.16, 2.4, -0.5, 0.08, 0.3); for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; b.add('cyl', '#4e3d2f', 0.16, 0.95, 0.16, -0.5 + Math.cos(a) * 0.45, 0.26, 0.3 + Math.sin(a) * 0.45, Math.PI / 2, a, 0); } b.add('cyl', '#7b5b3f', 0.16, 1.3, 0.16, -2.6, 0.17, 2.1, Math.PI / 2, 0.3, 0); }); addHalo(x, y + 1.0, z, 0xff7a35, 3.2); addLabel('Wayfarer’s Camp', 'interactive', x, y + 3.7, z, 0.85); }
  // Broken Lantern ruin: standing stones, fallen lintel, rune arch and a treasure plinth.
  { const { x, z } = SITES.ruin, y = heightAt(x, z); b.at(x, y, z, -0.35, () => { for (const [px, pz, hh, ww] of [[-3.2, 0, 4.5, 1.1], [0, -2.4, 3.5, 1.0], [3.2, 0, 4.2, 1.1], [0, 2.4, 2.7, 1.0]]) { b.block(stone, ww, hh, ww, px, 0, pz); } b.box('#8d887e', 6.7, 0.8, 1.3, 0, 4.75, 0); b.box('#d2b262', 0.22, 1.1, 0.2, -1.4, 2.6, 0.35); b.box('#d2b262', 0.22, 1.1, 0.2, 1.4, 2.6, 0.35); b.box('#a39c8e', 2.4, 0.5, 2.4, 0, 0.25, 0); }); addLabel('The Broken Lantern ruin', 'interactive', x, y + 6.3, z, 0.9); }
  // Hollow Cave mouth: dark arch set into a rock outcrop.
  { const { x, z } = SITES.cave, y = heightAt(x, z); b.at(x, y, z, 0.25, () => { b.add('cone', '#635f59', 10, 7, 8, 0, 3.5, 0); b.box('#161411', 3.0, 3.4, 0.3, 0, 1.75, 3.2); b.box('#2f2a25', 4.2, 0.45, 0.5, 0, 3.5, 3.15); b.block('#56514b', 1.5, 1.2, 1.2, -2.8, 0, 2.4); b.block('#56514b', 1.7, 0.9, 1.4, 2.9, 0, 2.2); }); addHalo(x, y + 1.9, z, 0x62c9ff, 2.6); addLabel('The Hollow Cave', 'interactive', x, y + 5.5, z, 0.9); }
  // Bald Hill beacon: ring of stones, tall brazier and a rune-carved pillar that can be lit later.
  { const { x, z } = SITES.summit, y = heightAt(x, z); b.at(x, y, z, 0.4, () => { b.cyl('#5b564f', 3.6, 0.35, 0, 0.175, 0); for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; b.block(stone, 0.95, 0.9 + (i % 3) * 0.22, 0.8, Math.cos(a) * 3.5, 0.2, Math.sin(a) * 3.5); } for (let i = 0; i < 3; i++) b.block('#77716a', 0.75, 2.6, 0.45, Math.cos(i * 2.094) * 1.6, 0.35, Math.sin(i * 2.094) * 1.6); b.cyl('#3f3a35', 0.45, 1.5, 0, 0.95, 0); b.cyl('#b68a3e', 0.62, 0.45, 0, 1.92, 0); }); addLabel('Bald Hill beacon', 'interactive', x, y + 4.7, z, 0.95); }
  // Welcome sign near the eastern entrance to the village.
  { const x = 414, z = 365, y = heightAt(x, z); b.at(x, y, z, -0.25, () => { b.block(wood, 0.2, 2.6, 0.2, -1.8, 0, 0); b.block(wood, 0.2, 2.6, 0.2, 1.8, 0, 0); b.box('#f0e4c6', 4.2, 1.05, 0.18, 0, 2.25, 0); }); addLabel('Welcome to Geurie', 'street', x, y + 3.4, z, 0.9); }

  // Interpretive street lanterns, placed at village focal points (not claimed as surveyed lamps).
  const lanterns = [];
  const lanternSpots = [[-10, 36], [-20, 44], [-38, 78], [-72, 100], [-128, 8], [-192, 60], [-262, 166], [-300, 206], [-52, -130], [-92, -206], [40, -138], [30, 40], [-122, 250], [-200, 330], [-430, -140], [-820, -12], [-885, 577], [-1008, 720], [-1180, 880], [SITES.summit.x, SITES.summit.z]];
  for (const [x, z] of lanternSpots) {
    const y = heightAt(x, z), isSite = !(x > -500 && z > -400 && z < 400) || x < -700;
    if (isSite) { addHalo(x, y + 2.4, z, 0xffb45b, 2.0); continue; }
    b.at(x, y, z, 0, () => { b.cyl('#2d2a26', 0.08, 3.0, 0, 1.5, 0); b.box('#2d2a26', 0.85, 0.08, 0.12, 0.35, 2.95, 0); b.box('#f6c46b', 0.28, 0.42, 0.28, 0.65, 2.72, 0); });
    addHalo(x + 0.65, y + 2.72, z, 0xffb45b, 2.0); lanterns.push({ x: x + 0.65, y: y + 2.72, z });
  }

  // Trees: instanced eucalypts in the reserve and along the creeks. Exclusions keep roads,
  // buildings, the trail and the game sites clear; placement is explicitly interpretive.
  const collision = new CollisionWorld(colliders);
  const roadSegs = STREETS.flatMap((r) => r.pts.slice(1).map((p, i) => [r.pts[i][0], r.pts[i][1], p[0], p[1], r.width]));
  const clearSites = [SITES.camp, SITES.ruin, SITES.cave, SITES.summit, SITES.trailhead, SITES.arrival];
  function clearSpot(x, z, radius) {
    if (collision.hits(x, z, radius + 2.6)) return false;
    for (const [ax, az, bx, bz, w] of roadSegs) if (segDist2(x, z, ax, az, bx, bz).d < (w / 2 + radius + 2.4) ** 2) return false;
    for (const s of clearSites) if (Math.hypot(x - s.x, z - s.z) < radius + 8) return false;
    for (let i = 0; i < TRAIL.length - 1; i++) if (segDist2(x, z, TRAIL[i][0], TRAIL[i][1], TRAIL[i + 1][0], TRAIL[i + 1][1]).d < (radius + 3.2) ** 2) return false;
    return true;
  }
  const treeRng = rng(4408), trees = [];
  const pushTree = (x, z) => { if (!clearSpot(x, z, 2.4)) return; const h = heightAt(x, z); trees.push({ x, z, y: h, scale: 0.75 + treeRng() * 0.8, rot: treeRng() * Math.PI * 2, variant: treeRng(), tint: treeRng() }); };
  if (reservePts.length) for (let i = 0; i < 1900 && trees.length < 780; i++) { const x = lerp(-1530, 20, treeRng()), z = lerp(-50, 1750, treeRng()); if (inPoly(x, z, reservePts)) pushTree(x, z); }
  // roadside and creek-side trees, inside the region and outside the built village core
  for (let i = 0; i < 420 && trees.length < 1010; i++) { const x = lerp(REGION.x0 + 50, REGION.x1 - 50, treeRng()), z = lerp(REGION.z0 + 50, REGION.z1 - 50, treeRng()); if (Math.hypot(x, z) > 560 || z > 700) pushTree(x, z); }
  if (trees.length) {
    const trunkGeo = new THREE.CylinderGeometry(0.16, 0.28, 1, 6), canopyGeo = new THREE.IcosahedronGeometry(1, 1);
    const trunkMat = new THREE.MeshLambertMaterial({ color: '#7b6d5f' }), canopyMat = new THREE.MeshLambertMaterial({ color: 0xffffff, vertexColors: false, flatShading: true });
    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, trees.length), canopy = new THREE.InstancedMesh(canopyGeo, canopyMat, trees.length * 2);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), c = new THREE.Color(), e = new THREE.Euler();
    trees.forEach((t, i) => {
      const th = 4.2 * t.scale, cw = 2.7 * t.scale;
      q.setFromEuler(e.set(0, t.rot, 0));
      m.compose(new THREE.Vector3(t.x, t.y + th / 2, t.z), q, new THREE.Vector3(1, th, 1)); trunks.setMatrixAt(i, m);
      for (let k = 0; k < 2; k++) {
        const cx = t.x + (k ? 0.7 * cw * Math.cos(t.rot + 1.2) : 0), cz = t.z + (k ? 0.7 * cw * Math.sin(t.rot + 1.2) : 0), cy = t.y + th + (k ? 0.1 : 0.7) * t.scale;
        q.setFromEuler(e.set(t.rot + k, k * 1.7, 0));
        m.compose(new THREE.Vector3(cx, cy, cz), q, new THREE.Vector3(cw * (k ? 0.75 : 1), (k ? 1.7 : 2.3) * t.scale, cw * (k ? 0.78 : 1)));
        canopy.setMatrixAt(i * 2 + k, m);
        c.set(t.variant > 0.72 ? '#6f8050' : t.variant > 0.38 ? '#556b49' : '#657650'); c.multiplyScalar(0.82 + t.tint * 0.32); canopy.setColorAt(i * 2 + k, c);
      }
    });
    trunks.instanceMatrix.needsUpdate = true; canopy.instanceMatrix.needsUpdate = true; if (canopy.instanceColor) canopy.instanceColor.needsUpdate = true;
    trunks.name = 'Reserve eucalypt trunks'; canopy.name = 'Reserve eucalypt canopy'; group.add(trunks, canopy);
  }

  // Rocks in the hill (instanced) and a few fireflies as additive points.
  const rocks = [], rockRng = rng(88);
  for (let i = 0; i < 220; i++) { const x = lerp(-1530, 100, rockRng()), z = lerp(-40, 1750, rockRng()); if (reservePts.length && inPoly(x, z, reservePts) && clearSpot(x, z, 1.2)) rocks.push({ x, z, y: heightAt(x, z), s: 0.35 + rockRng() * 1.15, r: rockRng() * 6.28, q: rockRng() }); }
  if (rocks.length) {
    const geo = new THREE.DodecahedronGeometry(1, 0), mesh = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial({ color: '#89847b', flatShading: true }), rocks.length), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    rocks.forEach((r, i) => { q.setFromEuler(e.set(r.r, r.r * 1.7, r.q)); m.compose(new THREE.Vector3(r.x, r.y + r.s * 0.25, r.z), q, new THREE.Vector3(r.s * 1.4, r.s * 0.75, r.s)); mesh.setMatrixAt(i, m); });
    mesh.instanceMatrix.needsUpdate = true; mesh.name = 'Bald Hill rocks'; group.add(mesh);
  }
  const ffGeo = new THREE.BufferGeometry(), ffs = [];
  for (let i = 0; i < 130; i++) { const x = lerp(-1500, -700, Math.sin(i * 2.11) * 0.5 + 0.5), z = lerp(0, 1400, Math.cos(i * 1.73) * 0.5 + 0.5); ffs.push(x, heightAt(x, z) + 1.2 + (i % 7) * 0.18, z); }
  ffGeo.setAttribute('position', new THREE.Float32BufferAttribute(ffs, 3));
  const fireflies = new THREE.Points(ffGeo, new THREE.PointsMaterial({ color: 0xffd67b, size: 0.16, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending }));
  fireflies.name = 'Fireflies'; group.add(fireflies);

  // Merge the hand-built landmark/site geometry and add its shared collision.
  const built = b.build(); group.add(built);
  const worldCollision = new CollisionWorld([...colliders, ...b.solids]);
  // Add region boundary colliders (invisible fences at the far edge).
  for (const c of [{ x0: REGION.x0 - 8, x1: REGION.x0, z0: REGION.z0, z1: REGION.z1 }, { x0: REGION.x1, x1: REGION.x1 + 8, z0: REGION.z0, z1: REGION.z1 }, { x0: REGION.x0, x1: REGION.x1, z0: REGION.z0 - 8, z1: REGION.z0 }, { x0: REGION.x0, x1: REGION.x1, z0: REGION.z1, z1: REGION.z1 + 8 }]) worldCollision.add(c);

  return {
    group, terrain, sky: group.getObjectByName('geurie-sky-dome'), collision: worldCollision,
    heightAt, labels: labelSprites, lanterns, glow, trees: trees.length, landmarkFootprints: byFootprint.size,
    landmarkColliders: colliders.length, footprints: FOOTPRINTS.length, addHalo,
    spotLabels: { trailhead: `Bald Hill trailhead`, camp: `Wayfarer’s Camp`, ruin: `Broken Lantern ruin`, cave: `Hollow Cave`, summit: `Bald Hill beacon` },
    update(time) {
      // gentle firefly drift; no physics or collision side effects
      const p = ffGeo.attributes.position;
      if (p) for (let i = 0; i < p.count; i++) { p.setY(i, p.getY(i) + Math.sin(time * 0.6 + i * 1.7) * 0.0007); }
      if (p) p.needsUpdate = true;
      for (let i = 0; i < built.children.length; i++) { const m = built.children[i]; if (m.userData.anim?.type === 'glow') m.material.emissiveIntensity = 0.6 + 0.4 * Math.sin(time * 3 + i); }
    },
  };
}

export { inPoly, segDist2 };
