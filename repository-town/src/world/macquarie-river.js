import * as THREE from 'three';
import { MACQUARIE_RIVER as R } from './macquarie-river-data.js';
import { STREETS } from './narromine-layout.js';

// The Macquarie River (Wambuul) north of Narromine, from real NSW Spatial Services channel geometry.
// Walk in and the river bed shelves from the bank to about 2.5 m mid-channel: you wade first, then swim.
// The current follows the real channel downstream, fastest mid-channel and still at the banks, sized from
// the real flow at the Narromine gauge (BOM 421006) on R.gauge.time. A moored aluminium dinghy with an
// outboard sits at the bank nearest a mapped street; board it with E/✋ and steer with the movement keys.
const WATER_Y = 0.06, MID_DEPTH = 2.5, SWIM_EYE = 0.42;

const ring = R.outers[0] || [];
const holes = R.holes || [];

function inside(poly, x, z) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i], [xj, zj] = poly[j];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
  }
  return c;
}
const bbox = ring.reduce((b, [x, z]) => ({ x0: Math.min(b.x0, x), x1: Math.max(b.x1, x), z0: Math.min(b.z0, z), z1: Math.max(b.z1, z) }),
  { x0: Infinity, x1: -Infinity, z0: Infinity, z1: -Infinity });
export const inRiver = (x, z) => x >= bbox.x0 && x <= bbox.x1 && z >= bbox.z0 && z <= bbox.z1 &&
  inside(ring, x, z) && !holes.some((h) => inside(h, x, z));

// Centreline oriented downstream. The Macquarie flows from Wellington (south-east) past Narromine towards
// Warren (north-west), so downstream is towards decreasing world x across this reach.
const centre = (R.centre[0] || []).slice();
if (centre.length > 1 && centre[centre.length - 1][0] > centre[0][0]) centre.reverse();
const distToRing = (x, z) => {
  let best = Infinity;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length];
    best = Math.min(best, segDist(x, z, a, b).d);
  }
  return best;
};
function segDist(x, z, a, b) {
  const dx = b[0] - a[0], dz = b[1] - a[1], L = dx * dx + dz * dz || 1;
  const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / L));
  const px = a[0] + dx * t, pz = a[1] + dz * t;
  return { d: Math.hypot(x - px, z - pz), t };
}
// Half-width of the channel at each centreline vertex (distance to the nearest mapped bank).
const halfW = centre.map(([x, z]) => Math.max(8, distToRing(x, z)));
const flow = R.gauge?.flow_m3s ?? 10;

// Depth below the surface and current velocity at a point in the river.
export function riverAt(x, z) {
  if (!centre.length || !inRiver(x, z)) return null;
  let best = { d: Infinity, i: 0, t: 0 };
  for (let i = 0; i < centre.length - 1; i++) {
    const s = segDist(x, z, centre[i], centre[i + 1]);
    if (s.d < best.d) best = { d: s.d, i, t: s.t };
  }
  const a = centre[best.i], b = centre[best.i + 1];
  const h = halfW[best.i] + (halfW[best.i + 1] - halfW[best.i]) * best.t;
  // Distance to the bank decides depth (a smooth bowl), so shallows hug the real edge even where the
  // mapped centreline is off-centre.
  const bank = distToRing(x, z), frac = Math.min(1, bank / Math.max(4, h));
  const depth = MID_DEPTH * (1 - (1 - frac) * (1 - frac));
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  // Mean velocity = flow / (width × mean depth); the profile peaks at 1.5× mean mid-channel, zero at the bank.
  const mean = flow / (2 * h * MID_DEPTH * (2 / 3));
  const speed = 1.5 * mean * frac * (2 - frac);
  return { depth, speed, vx: ((b[0] - a[0]) / len) * speed, vz: ((b[1] - a[1]) / len) * speed };
}

function rippleTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#6a7a5a'; g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 260; i++) {
    const x = Math.random() * 128, y = Math.random() * 128, w = 6 + Math.random() * 18;
    g.strokeStyle = `rgba(${200 + Math.random() * 40},${210 + Math.random() * 30},${190},${0.05 + Math.random() * 0.12})`;
    g.lineWidth = 1; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + w / 2, y - 2, x + w, y); g.stroke();
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function dinghy() {
  const g = new THREE.Group();
  const alloy = new THREE.MeshStandardMaterial({ color: 0xb8bec4, metalness: 0.6, roughness: 0.45 });
  const green = new THREE.MeshStandardMaterial({ color: 0x2f5e3a, roughness: 0.6 });
  const shape = new THREE.Shape();
  shape.moveTo(-0.85, -2.0); shape.lineTo(0.85, -2.0); shape.lineTo(0.85, 1.2); shape.quadraticCurveTo(0.7, 2.1, 0, 2.3);
  shape.quadraticCurveTo(-0.7, 2.1, -0.85, 1.2); shape.closePath();
  const hull = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.55, bevelEnabled: false }), alloy);
  hull.rotation.x = Math.PI / 2; hull.position.y = 0.55; g.add(hull);
  const floor = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.05, 3.6), new THREE.MeshStandardMaterial({ color: 0x6b6f72 }));
  floor.position.set(0, 0.12, 0.1); g.add(floor);
  for (const z of [-0.9, 0.6]) { const s = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.06, 0.3), alloy); s.position.set(0, 0.42, z); g.add(s); }
  const motor = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.55, 0.42), green); motor.position.set(0, 0.6, -2.15); g.add(motor);
  const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.6, 0.14), new THREE.MeshStandardMaterial({ color: 0x222222 })); leg.position.set(0, 0.05, -2.2); g.add(leg);
  g.traverse((o) => { o.castShadow = true; });
  return g;
}

export function createMacquarieRiver(parent) {
  const group = new THREE.Group(); group.name = 'macquarie-river';
  if (!ring.length) return { group, inRiver: () => false, afterPlayer() {}, boating: false };
  // Water surface. Shape in (x, -z) then laid flat, so it matches world x/z exactly.
  const shape = new THREE.Shape(ring.map(([x, z]) => new THREE.Vector2(x, -z)));
  for (const h of holes) shape.holes.push(new THREE.Path(h.map(([x, z]) => new THREE.Vector2(x, -z))));
  const geo = new THREE.ShapeGeometry(shape);
  const uv = geo.attributes.uv, pos = geo.attributes.position;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, pos.getX(i) / 9, pos.getY(i) / 9);   // ripples about 9 m across
  const tex = rippleTexture();
  const water = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0x5f6f4f, map: tex, roughness: 0.18, metalness: 0.15,
    transparent: true, opacity: 0.9 }));
  water.rotation.x = -Math.PI / 2; water.position.y = WATER_Y; water.receiveShadow = true; water.name = 'macquarie-water';
  group.add(water);
  // Muddy bank edge, then river red gums along the bank (the Macquarie's signature tree).
  const edge = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(ring.map(([x, z]) => new THREE.Vector3(x, WATER_Y + 0.01, z))),
    new THREE.LineBasicMaterial({ color: 0x7a5a3a }));
  group.add(edge);
  const trunkGeo = new THREE.CylinderGeometry(0.35, 0.6, 9, 6), crownGeo = new THREE.SphereGeometry(4.5, 7, 5);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0xd8d2c4, roughness: 0.9 });   // pale red-gum bark
  const crownMat = new THREE.MeshStandardMaterial({ color: 0x5c6e48, roughness: 1 });
  const spots = [];
  for (let i = 0, run = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    for (let s = (35 - run); s < L; s += 35 + ((i * 7) % 15)) {
      const t = s / L, x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t;
      // Step 6 m outward (away from water) so trunks stand on the bank, not in the channel.
      const nx = -(b[1] - a[1]) / L, nz = (b[0] - a[0]) / L;
      const o = inRiver(x + nx * 6, z + nz * 6) ? -1 : 1;
      spots.push([x + nx * 6 * o, z + nz * 6 * o]);
    }
    run = (run + L) % 35;
  }
  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, spots.length), crowns = new THREE.InstancedMesh(crownGeo, crownMat, spots.length);
  const m = new THREE.Matrix4();
  spots.forEach(([x, z], i) => {
    const s = 0.8 + ((i * 37) % 10) / 20;
    m.makeScale(s, s, s).setPosition(x, 4.5 * s, z); trunks.setMatrixAt(i, m);
    m.makeScale(s * 1.3, s * 0.8, s * 1.3).setPosition(x, 9.5 * s, z); crowns.setMatrixAt(i, m);
  });
  trunks.castShadow = crowns.castShadow = true;
  group.add(trunks, crowns);

  // Dinghy at the water's edge nearest any mapped Narromine street, nudged 5 m into the channel.
  let ramp = ring[0], rampD = Infinity;
  for (const p of ring) for (const st of STREETS) for (const q of st.pts) {
    const d = Math.hypot(p[0] - q[0], p[1] - q[1]); if (d < rampD) { rampD = d; ramp = p; }
  }
  const c0 = centre.reduce((b, q) => (Math.hypot(q[0] - ramp[0], q[1] - ramp[1]) < Math.hypot(b[0] - ramp[0], b[1] - ramp[1]) ? q : b), centre[0] || ramp);
  const inward = Math.atan2(c0[0] - ramp[0], c0[1] - ramp[1]);
  const boat = { x: ramp[0] + Math.sin(inward) * 5, z: ramp[1] + Math.cos(inward) * 5, yaw: inward, speed: 0, mesh: dinghy() };
  group.add(boat.mesh);
  parent.add(group);

  let swimming = false, savedSpeed = null, hinted = false, t = 0;
  const api = {
    group, inRiver, riverAt, boat, rampDistance: Math.round(rampD), boating: false,
    get swimming() { return swimming; },
    nearBoat: (p) => !api.boating && Math.hypot(p.x - boat.x, p.z - boat.z) < 4.5,
    board(player) {
      api.boating = true; restore(player); player.pos.set(boat.x, 0, boat.z); player.yaw = boat.yaw + Math.PI;
      return 'In the dinghy. Forward/back = throttle, left/right = steer. Press E or ✋ to get out at the bank.';
    },
    leaveBoat(player) {
      // Step onto the nearest dry bank within 40 m; never strand the player mid-river.
      for (let r = 2; r <= 40; r += 2) for (let k = 0; k < 16; k++) {
        const a = (k / 16) * Math.PI * 2, x = boat.x + Math.sin(a) * r, z = boat.z + Math.cos(a) * r;
        if (!inRiver(x, z)) { api.boating = false; boat.speed = 0; player.place(x, z, a + Math.PI); return 'You step out onto the bank.'; }
      }
      return 'Steer closer to the bank to get out.';
    },
    updateBoat(dt, input, player, camera) {
      input.takeLook();
      const mv = input.movement();
      const throttle = -mv.z, steer = -mv.x;               // forward key = mv.z < 0, matching the walking controls
      const max = 8.5;                                      // about 30 km/h: a 15 hp aluminium dinghy
      boat.speed += (throttle * max - boat.speed) * Math.min(1, (throttle ? 0.6 : 0.25) * dt);
      boat.yaw += steer * dt * (0.25 + Math.min(1, Math.abs(boat.speed) / 4)) * Math.sign(boat.speed || 1);
      const cur = riverAt(boat.x, boat.z) || { vx: 0, vz: 0 };
      const nx = boat.x + (Math.sin(boat.yaw) * boat.speed + cur.vx) * dt, nz = boat.z + (Math.cos(boat.yaw) * boat.speed + cur.vz) * dt;
      if (inRiver(nx, nz) && distToRing(nx, nz) > 1.2) { boat.x = nx; boat.z = nz; } else boat.speed *= -0.2;   // bump the bank
      api.place();
      player.pos.set(boat.x, 0, boat.z); player.yaw = boat.yaw + Math.PI; player.pitch = 0;
      const back = 7, hx = Math.sin(boat.yaw), hz = Math.cos(boat.yaw);
      camera.position.set(boat.x - hx * back, 3.2, boat.z - hz * back);
      camera.lookAt(boat.x + hx * 12, 0.8, boat.z + hz * 12);
    },
    place() {
      t += 1 / 60;
      boat.mesh.position.set(boat.x, WATER_Y - 0.08 + Math.sin(t * 1.7) * 0.03, boat.z);
      boat.mesh.rotation.set(Math.sin(t * 1.3) * 0.015, boat.yaw, Math.sin(t * 1.1) * 0.02 - boat.speed * 0.004);
    },
    // Called after the normal walking update. Returns a one-off status message, if any.
    afterPlayer(dt, player) {
      tex.offset.x -= dt * 0.01; api.place();
      if (api.boating) return null;
      const here = player.y < 0.3 ? riverAt(player.pos.x, player.pos.z) : null;
      if (here) {
        if (savedSpeed === null) savedSpeed = player.speedFactor ?? 1;
        const wading = here.depth < 1.2;
        // Wading: you stand on the bed, sinking with the depth. Swimming: head and shoulders out, slower.
        const target = wading ? -here.depth : -(1.65 - SWIM_EYE);
        player.baseHeight += (target - player.baseHeight) * Math.min(1, 4 * dt);
        player.speedFactor = wading ? 0.6 - here.depth * 0.2 : 0.3;
        player.pos.x += here.vx * dt; player.pos.z += here.vz * dt;
        const was = swimming; swimming = !wading;
        if (swimming && !was) return `Swimming in the Macquarie · current about ${here.speed.toFixed(2)} m/s downstream`;
        return null;
      }
      const msg = swimming ? 'Out of the water.' : null;
      restore(player);
      if (!hinted && api.nearBoat(player.pos)) { hinted = true; return 'A dinghy is moored here. Press E or tap ✋ to take it out.'; }
      if (hinted && !api.nearBoat(player.pos)) hinted = false;
      return msg;
    },
  };
  function restore(player) {
    swimming = false;
    if (savedSpeed !== null) { player.speedFactor = savedSpeed; savedSpeed = null; }
    if (player.baseHeight < 0) player.baseHeight = Math.min(0, player.baseHeight * 0.85 + 0.0) > -0.02 ? 0 : player.baseHeight * 0.85;
  }
  return api;
}
