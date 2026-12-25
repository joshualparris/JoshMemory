// Fictional Lantern Road interiors: the Mitchell Inn common room and the Hollow Cave chamber.
// Both are authored at a far offset in the same Three.js scene so the region can switch into
// and out of them without loading another engine. All geometry is original procedural work.
import * as THREE from 'three';
import { Builder } from './builder.js';
import { CollisionWorld } from '../engine/collision.js';

const OFFSET_INN = 4000, OFFSET_CAVE = 4300, Z0 = 3000;
export const INN_BOUNDS = { x0: OFFSET_INN, x1: OFFSET_INN + 18, z0: Z0, z1: Z0 + 13 };
export const CAVE_BOUNDS = { x0: OFFSET_CAVE, x1: OFFSET_CAVE + 22, z0: Z0, z1: Z0 + 20 };
export const INN_SPAWN = { x: OFFSET_INN + 7.4, z: Z0 + 12.1, yaw: 0 };
export const CAVE_SPAWN = { x: OFFSET_CAVE + 11, z: Z0 + 18.6, yaw: 0 };

function labelSprite(makeLabel, text, kind, x, y, z, scale = 1) {
  const s = makeLabel(text, kind); s.position.set(x, y, z); s.scale.multiplyScalar(scale); return s;
}

function roomShell(b, o, W, D, H, floor, wall, ceiling) {
  const x0 = o.x0, x1 = o.x1, z0 = o.z0, z1 = o.z1, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  b.box(floor, W, 0.22, D, cx, -0.11, cz);                                  // floor top at y=0
  b.box(wall, W, H, 0.38, cx, H / 2, z0 - 0.19);                            // north
  b.box(wall, 0.38, H, D, x0 - 0.19, H / 2, cz);                            // west
  b.box(wall, 0.38, H, D, x1 + 0.19, H / 2, cz);                            // east
  // South wall split around a 2.2 m doorway near x = centre + 1.4.
  const doorX = cx + 1.4, gap = 2.2;
  b.box(wall, (doorX - gap / 2) - x0, H, 0.38, (x0 + doorX - gap / 2) / 2, H / 2, z1 + 0.19);
  b.box(wall, x1 - (doorX + gap / 2), H, 0.38, (doorX + gap / 2 + x1) / 2, H / 2, z1 + 0.19);
  b.box(ceiling, W, 0.24, D, cx, H + 0.12, cz);
  // exposed beams
  for (let i = 0; i < 6; i++) b.box('#4b3a2c', W, 0.18, 0.22, cx, H - 0.28, z0 + 0.8 + i * (D - 1.6) / 5);
  return { x0, x1, z0, z1, cx, cz, doorX, gap, wallH: H };
}

export function buildInnInterior(parent, makeLabel) {
  const group = new THREE.Group(); group.name = 'Mitchell Inn common room (fictional interior)'; parent.add(group);
  const b = new Builder(), colliders = [], spots = [], figureSpots = [], lamps = [];
  const o = INN_BOUNDS, W = o.x1 - o.x0, D = o.z1 - o.z0, H = 4.8;
  const shell = roomShell(b, o, W, D, H, '#6f5944', '#8b725b', '#4b3a2d');
  // wainscot / panelled walls
  for (const [x, z, w, d] of [[shell.cx, shell.z0 + 0.2, W - 0.5, 0.08], [shell.x0 + 0.2, shell.cz, 0.08, D - 0.5], [shell.x1 - 0.2, shell.cz, 0.08, D - 0.5]]) b.box('#5c4434', w, 1.25, d, x, 0.625, z);
  // bar counter along the north wall
  const barX0 = o.x0 + 3.1, barX1 = o.x0 + 11.3, barZ = o.z0 + 2.35;
  b.box('#7e5c3c', barX1 - barX0, 1.12, 1.15, (barX0 + barX1) / 2, 0.56, barZ);
  b.box('#d2b17b', barX1 - barX0 + 0.3, 0.13, 1.45, (barX0 + barX1) / 2, 1.16, barZ);
  b.box('#5a3f2c', barX1 - barX0, 0.88, 0.08, (barX0 + barX1) / 2, 0.6, barZ - 0.62);
  // back shelves with bottles
  for (let row = 0; row < 3; row++) {
    b.box('#6b4c34', 6.6, 0.10, 0.34, o.x0 + 7.3, 2.0 + row * 0.72, o.z0 + 0.32);
    for (let i = 0; i < 13; i++) { const col = ['#3f6a4c', '#7a3d35', '#c9a45b', '#4b5878', '#8f6a3e'][(i + row) % 5]; b.cyl(col, 0.075, 0.42, o.x0 + 4.4 + i * 0.45, 2.3 + row * 0.72, o.z0 + 0.34); }
  }
  b.box('#6b4c34', 7.0, 0.14, 0.55, o.x0 + 7.3, 3.9, o.z0 + 0.32);
  b.cyl('#d33b2f', 0.085, 0.5, o.x0 + 10.3, 4.08, o.z0 + 0.34);
  // fireplace on the west wall
  const fireZ = o.z0 + 6.0;
  b.box('#55504a', 0.75, 3.3, 3.7, o.x0 + 0.36, 1.65, fireZ); b.box('#8a7f70', 2.9, 0.38, 0.88, o.x0 + 0.44, 0.19, fireZ);
  b.box('#1a1512', 0.18, 1.55, 2.15, o.x0 + 0.82, 1.2, fireZ);
  b.box('#6b3e20', 0.3, 0.25, 1.35, o.x0 + 0.92, 0.52, fireZ);
  b.box('#e5a446', 0.38, 0.2, 1.0, o.x0 + 0.98, 0.7, fireZ); b.box('#f6d27e', 0.32, 0.22, 0.48, o.x0 + 1.02, 0.9, fireZ);
  // tables, benches, rugs
  const tables = [[o.x0 + 3.7, o.z0 + 6.6], [o.x0 + 10.4, o.z0 + 6.9], [o.x0 + 14.6, o.z0 + 9.2], [o.x0 + 5.8, o.z0 + 10.1]];
  for (const [tx, tz] of tables) {
    b.cyl('#7e5c3c', 0.12, 0.92, tx, 0.46, tz); b.cyl('#9d764e', 1.04, 0.13, tx, 0.98, tz);
    for (const [dx, dz] of [[-1.4, 0], [1.4, 0], [0, 1.3], [0, -1.3]]) { b.box('#5a4330', 0.65, 0.5, 0.65, tx + dx, 0.25, tz + dz); b.box('#7c5b3d', 0.7, 0.12, 0.7, tx + dx, 0.56, tz + dz); }
    for (const [dx, dz, col] of [[-0.35, 0.2, '#c8a25c'], [0.3, -0.25, '#8e593d'], [0.15, 0.42, '#46684a']]) b.cyl(col, 0.095, 0.34, tx + dx, 1.22, tz + dz);
    colliders.push({ x0: tx - 0.8, x1: tx + 0.8, z0: tz - 0.8, z1: tz + 0.8, top: 1.0 });
  }
  b.box('#7a3933', 5.6, 0.03, 3.6, o.x0 + 7.4, 0.025, o.z0 + 8.2); b.box('#bb8e58', 4.6, 0.035, 2.6, o.x0 + 7.4, 0.045, o.z0 + 8.2);
  // posts and lanterns
  for (const px of [o.x0 + 3.0, o.x1 - 3.0]) for (const pz of [o.z0 + 4.5, o.z1 - 4.5]) b.cyl('#4c3728', 0.17, H, px, H / 2, pz);
  for (const [lx, lz] of [[o.x0 + 7.3, o.z0 + 4.8], [o.x0 + 13.2, o.z0 + 8.0], [o.x0 + 3.2, o.z0 + 10.5]]) { b.cyl('#2e2924', 0.045, 0.48, lx, H - 0.62, lz); b.box('#f5c36a', 0.27, 0.34, 0.27, lx, H - 0.96, lz); lamps.push({ x: lx, y: H - 0.96, z: lz }); }
  // merchant stall: warm rug, crates, folded cloth, potion bottles
  const mx = o.x0 + 14.9, mz = o.z0 + 4.0;
  b.box('#7d3a33', 4.1, 0.035, 3.5, mx, 0.03, mz); b.box('#b9824d', 3.2, 0.12, 0.85, mx, 0.96, mz + 0.7);
  for (const sx of [-1.45, 1.45]) b.box('#644932', 0.16, 2.4, 0.16, mx + sx, 1.2, mz + 1.2);
  b.box('#5b3a2b', 3.25, 0.14, 1.05, mx, 2.43, mz + 0.75);
  for (const [dx, dz, col, sy] of [[-1.1, 0.68, '#3f6b57', 0.45], [-0.55, 0.75, '#a73d35', 0.35], [0.2, 0.68, '#c9a757', 0.55], [0.82, 0.76, '#4b5e8c', 0.4], [1.25, 0.65, '#8a5a42', 0.3]]) b.cyl(col, 0.11, sy, mx + dx, 1.02 + sy / 2, mz + dz);
  colliders.push({ x0: mx - 1.7, x1: mx + 1.7, z0: mz + 0.15, z1: mz + 1.1, top: 1.05 });
  // door and exit marker
  const doorX = shell.doorX, doorZ = shell.z1;
  b.box('#3b2b22', 2.15, 3.1, 0.14, doorX, 1.55, doorZ + 0.02);
  b.box('#c89e58', 0.13, 0.13, 0.1, doorX + 0.7, 1.45, doorZ - 0.08);
  // collision: room walls, bar, merchant table; furniture colliders above
  colliders.push(
    { x0: o.x0 - 0.5, x1: o.x1 + 0.5, z0: o.z0 - 0.5, z1: o.z0 + 0.05 },
    { x0: o.x0 - 0.5, x1: o.x0 + 0.05, z0: o.z0, z1: o.z1 },
    { x0: o.x1 - 0.05, x1: o.x1 + 0.5, z0: o.z0, z1: o.z1 },
    { x0: o.x0, x1: doorX - shell.gap / 2, z0: o.z1 - 0.05, z1: o.z1 + 0.5 },
    { x0: doorX + shell.gap / 2, x1: o.x1, z0: o.z1 - 0.05, z1: o.z1 + 0.5 },
    { x0: barX0, x1: barX1, z0: barZ - 0.62, z1: barZ + 0.62 },
    { x0: o.x0 + 0.6, x1: o.x0 + 1.0, z0: fireZ - 1.1, z1: fireZ + 1.1 },
  );
  // labels and interaction spots
  group.add(labelSprite(makeLabel, 'Mitchell Inn — common room', 'room', o.x0 + 8.9, 4.0, o.z0 + 2.3, 1.2));
  group.add(labelSprite(makeLabel, 'Maeve · innkeeper', 'prop', o.x0 + 7.3, 2.55, o.z0 + 1.55, 0.8));
  group.add(labelSprite(makeLabel, 'Juniper · lantern merchant', 'prop', mx, 2.25, mz + 1.5, 0.8));
  group.add(labelSprite(makeLabel, 'Mira Quickstep', 'prop', o.x0 + 3.7, 2.35, o.z0 + 7.6, 0.8));
  group.add(labelSprite(makeLabel, 'To Geurie', 'interactive', doorX, 3.4, doorZ + 0.5, 0.75));
  spots.push(
    { id: 'inn-exit', label: 'Leave Mitchell Inn', x: doorX, z: doorZ + 0.25, r: 2.2, space: 'inn', kind: 'exit' },
    { id: 'maeve', label: 'Maeve, the innkeeper', x: o.x0 + 7.3, z: o.z0 + 1.55, r: 3.0, space: 'inn', kind: 'npc' },
    { id: 'juniper', label: 'Juniper’s lantern stall', x: mx, z: mz + 1.4, r: 2.6, space: 'inn', kind: 'merchant' },
    { id: 'mira-inn', label: 'Mira Quickstep', x: o.x0 + 3.7, z: o.z0 + 7.6, r: 2.4, space: 'inn', kind: 'companion', companion: 'mira' },
    { id: 'inn-hearth', label: 'The hearth', x: o.x0 + 1.7, z: fireZ, r: 2.4, space: 'inn', kind: 'info' },
  );
  figureSpots.push(
    { id: 'maeve', name: 'Maeve', person: { name: 'Maeve', age: 52, job: 'innkeeper', gender: 'female' }, x: o.x0 + 7.3, z: o.z0 + 1.2, yaw: 0, space: 'inn' },
    { id: 'juniper', name: 'Juniper', person: { name: 'Juniper', age: 38, job: 'merchant', gender: 'female' }, x: mx + 0.3, z: mz + 1.8, yaw: Math.PI, space: 'inn' },
    { id: 'mira', name: 'Mira Quickstep', person: { name: 'Mira', age: 27, job: 'scout', gender: 'female' }, x: o.x0 + 4.7, z: o.z0 + 7.3, yaw: -1.0, space: 'inn' },
  );
  const built = b.build(); group.add(built);
  return { group, collision: new CollisionWorld(colliders), heightAt: () => 0, spots, figureSpots, lamps, bounds: o, built, spawn: INN_SPAWN };
}

export function buildCaveInterior(parent, makeLabel) {
  const group = new THREE.Group(); group.name = 'Hollow Cave chamber (fictional interior)'; parent.add(group);
  const b = new Builder(), colliders = [], spots = [], lamps = [];
  const o = CAVE_BOUNDS, W = o.x1 - o.x0, D = o.z1 - o.z0, H = 6.4;
  // floor, ceiling and irregular rock shell, all procedural.
  b.box('#3c3832', W, 0.24, D, o.x0 + W / 2, -0.12, o.z0 + D / 2);
  for (let i = 0; i < 26; i++) {
    const side = i % 4; let x, z;
    if (side === 0) { x = o.x0 + 0.4 + (i / 4) * (W - 0.8) / 6.5; z = o.z0 - 0.3; }
    else if (side === 1) { x = o.x0 + 0.4 + (i / 4) * (W - 0.8) / 6.5; z = o.z1 + 0.3; }
    else if (side === 2) { x = o.x0 - 0.3; z = o.z0 + 0.5 + (i / 4) * (D - 1) / 6.5; }
    else { x = o.x1 + 0.3; z = o.z0 + 0.5 + (i / 4) * (D - 1) / 6.5; }
    b.add('cone', i % 3 ? '#4d4a45' : '#5c574f', 2.4 + (i % 2) * 0.8, H + 0.8, 2.8, x, (H + 0.8) / 2, z, 0, i * 0.7, 0);
  }
  for (let i = 0; i < 16; i++) { const x = o.x0 + 1 + (i * 3.17) % (W - 2), z = o.z0 + 1.2 + (i * 5.31) % (D - 2.4); b.add('cone', '#55504a', 1.0 + (i % 3) * 0.5, H + 0.5, 1.2 + (i % 2) * 0.7, x, H / 2 + 0.2, z, Math.PI, 0, 0); }
  // rim rocks, glowing cyan crystals and a small underground pool
  for (const [x, z, s, c] of [[o.x0 + 2.6, o.z0 + 2.2, 1.2, '#62b4cc'], [o.x0 + 19.0, o.z0 + 5.0, 1.0, '#8b6fd1'], [o.x0 + 17.2, o.z0 + 15.0, 0.8, '#62b4cc'], [o.x0 + 3.6, o.z0 + 14.2, 0.9, '#c57fcd']]) {
    b.add('cone', c, s * 0.6, s * 2.8, s * 0.6, x, s * 1.4, z, 0, 0.3, 0); b.add('cone', c, s * 0.42, s * 1.9, s * 0.42, x + s * 0.45, s, z + s * 0.2, 0, 0.6, 0); lamps.push({ x, y: s * 1.3, z });
  }
  b.box('#27414a', 5.2, 0.06, 3.4, o.x0 + 8.2, 0.04, o.z0 + 14.4); b.box('#3c5d66', 4.2, 0.045, 2.5, o.x0 + 8.2, 0.075, o.z0 + 14.4);
  // central altar and ember plinth
  const ax = o.x0 + 11, az = o.z0 + 4.4;
  b.box('#6d655a', 3.4, 0.75, 3.4, ax, 0.375, az); b.box('#8d8372', 2.6, 0.7, 2.6, ax, 1.1, az); b.box('#a59a85', 1.5, 0.18, 1.5, ax, 1.54, az);
  b.cyl('#4c443b', 0.28, 1.9, ax, 2.45, az); b.add('cone', '#c98a45', 0.64, 0.85, 0.64, ax, 3.6, az);
  // treasure chest to the east of the altar
  const cx = o.x0 + 16.2, cz = o.z0 + 5.0;
  b.box('#59402d', 1.5, 0.8, 0.95, cx, 0.4, cz); b.box('#6e5138', 1.55, 0.22, 1.0, cx, 0.92, cz); b.box('#cda553', 0.16, 0.45, 0.05, cx, 0.65, cz + 0.51); b.box('#cda553', 1.6, 0.12, 0.14, cx, 0.84, cz + 0.48);
  colliders.push(
    { x0: o.x0 - 2, x1: o.x0 + 0.8, z0: o.z0 - 2, z1: o.z1 + 2 }, { x0: o.x1 - 0.8, x1: o.x1 + 2, z0: o.z0 - 2, z1: o.z1 + 2 },
    { x0: o.x0 - 2, x1: o.x1 + 2, z0: o.z0 - 2, z1: o.z0 + 0.8 }, { x0: o.x0, x1: o.x0 + 9.0, z0: o.z1 - 0.6, z1: o.z1 + 2 },
    { x0: o.x0 + 13.0, x1: o.x1, z0: o.z1 - 0.6, z1: o.z1 + 2 },
    { x0: ax - 1.8, x1: ax + 1.8, z0: az - 1.8, z1: az + 1.8, top: 1.7 },
    { x0: cx - 0.85, x1: cx + 0.85, z0: cz - 0.55, z1: cz + 0.55, top: 1.0 },
  );
  const doorX = o.x0 + 11;
  // dark south doorway with icy-blue rim
  b.box('#151412', 2.3, 3.3, 0.24, doorX, 1.65, o.z1 - 0.15); b.box('#7f8f98', 2.9, 0.24, 0.4, doorX, 3.45, o.z1 - 0.18);
  group.add(labelSprite(makeLabel, 'Hollow Cave', 'room', o.x0 + 11, 5.6, o.z0 + 6.0, 1.2));
  group.add(labelSprite(makeLabel, 'To Bald Hill', 'interactive', doorX, 3.7, o.z1 - 0.5, 0.75));
  spots.push(
    { id: 'cave-exit', label: 'Leave the Hollow Cave', x: doorX, z: o.z1 - 0.7, r: 2.5, space: 'cave', kind: 'exit' },
    { id: 'cave-altar', label: 'The ember altar', x: ax, z: az + 2.2, r: 3.1, space: 'cave', kind: 'cave-altar' },
    { id: 'cave-chest', label: 'The old chest', x: cx, z: cz + 0.9, r: 2.4, space: 'cave', kind: 'chest' },
  );
  const built = b.build(); group.add(built);
  return { group, collision: new CollisionWorld(colliders), heightAt: () => 0, spots, figureSpots: [], lamps, bounds: o, built, spawn: CAVE_SPAWN };
}
