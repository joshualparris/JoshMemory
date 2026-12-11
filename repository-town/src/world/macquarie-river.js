import * as THREE from 'three';
import { MACQUARIE_RIVER as R } from './macquarie-river-data.js';
import { STREETS } from './narromine-layout.js';

// The Macquarie River (Wambuul) north of Narromine, from real NSW Spatial Services channel geometry.
// Walk in and the river bed shelves from the bank to about 2.5 m mid-channel: you wade first, then swim.
// The current follows the real channel downstream, fastest mid-channel and still at the banks, sized from
// the real flow at the Narromine gauge (BOM 421006) on R.gauge.time. A moored aluminium dinghy with an
// outboard sits at the bank nearest a mapped street; board it with E/✋ and steer with the movement keys.
const WATER_Y = 0.06, MID_DEPTH = 2.5, SWIM_EYE = 0.42, BANK_W = 12, BANK_H = 0.9;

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

// Cars stop before water deeper than a wheel (from #647's car depth guard, now on the real channel).
export const riverCarBlocked = (x, z) => { const h = riverAt(x, z); return !!h && h.depth > 0.45; };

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
  // A 4.2 m aluminium "tinny": flat-bottomed hull with flared sides and a pointed bow, riveted bench seats,
  // gunwale rails, a 15 hp outboard with cowling and tiller, and a white navigation light.
  const g = new THREE.Group();
  const alloy = new THREE.MeshStandardMaterial({ color: 0xc4cad0, metalness: 0.65, roughness: 0.38, side: THREE.DoubleSide });
  const paint = new THREE.MeshStandardMaterial({ color: 0x24486b, metalness: 0.3, roughness: 0.5, side: THREE.DoubleSide });
  const dark = new THREE.MeshStandardMaterial({ color: 0x1d1f21, roughness: 0.6 });
  // Hull: cross-sections from stern (z -2.1) to bow (z +2.1); bottom narrower than gunwales; bow rises and closes.
  const secs = [];
  for (let i = 0; i <= 12; i++) {
    const t = i / 12, z = -2.1 + 4.2 * t, bow = Math.max(0, (t - 0.62) / 0.38);
    const top = 0.88 * (1 - bow * bow * 0.98), bot = 0.62 * (1 - Math.min(1, bow * 1.25));
    const keel = 0.02 + bow * bow * 0.32, gun = 0.62 + bow * 0.12;
    secs.push([[-top, gun, z], [-bot, keel, z], [bot, keel, z], [top, gun, z]]);
  }
  const verts = [], idx = [];
  secs.forEach((sec) => sec.forEach((v) => verts.push(...v)));
  for (let i = 0; i < secs.length - 1; i++) for (let k = 0; k < 3; k++) {
    const a = i * 4 + k, b = a + 1, c = a + 4, d = a + 5; idx.push(a, c, b, b, c, d);
  }
  idx.push(0, 1, 2, 0, 2, 3);                                       // transom
  const hullGeo = new THREE.BufferGeometry();
  hullGeo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3)); hullGeo.setIndex(idx); hullGeo.computeVertexNormals();
  g.add(new THREE.Mesh(hullGeo, alloy));
  const stripe = new THREE.Mesh(hullGeo, paint); stripe.scale.set(1.004, 0.35, 1.002); stripe.position.y = 0.4; g.add(stripe);
  for (const side of [-1, 1]) {                                     // gunwale rails
    const pts = secs.map((sec) => new THREE.Vector3(...sec[side < 0 ? 0 : 3]));
    g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.035, 5), alloy));
  }
  for (const z of [-1.35, -0.1, 1.05]) {                            // bench seats
    const w = z > 0.9 ? 1.25 : 1.6;
    const seat = new THREE.Mesh(new THREE.BoxGeometry(w, 0.05, 0.32), alloy); seat.position.set(0, 0.42, z); g.add(seat);
  }
  const cowl = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.28, 4, 8), dark); cowl.position.set(0, 0.95, -2.22); g.add(cowl);
  const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.85, 0.16), dark); shaft.position.set(0, 0.35, -2.25); g.add(shaft);
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.2, 0.32), dark); fin.position.set(0, -0.06, -2.25); g.add(fin);
  const tiller = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.7, 6), dark);
  tiller.rotation.x = Math.PI / 2.3; tiller.position.set(0, 0.88, -1.9); g.add(tiller);
  const light = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff4cc, emissiveIntensity: 0.8 }));
  light.position.set(0, 0.95, 2.05); g.add(light);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.3, 4), dark); pole.position.set(0, 0.8, 2.05); g.add(pole);
  g.traverse((o) => { o.castShadow = true; });
  return g;
}

// Splash and foam particles: short-lived sprites that rise, spread and fade (white spray, flat foam).
function particles(parent) {
  const N = 400, pos = new Float32Array(N * 3), vel = new Float32Array(N * 3), life = new Float32Array(N), size = new Float32Array(N);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('size', new THREE.BufferAttribute(size, 1));
  const mat = new THREE.PointsMaterial({ color: 0xf2f5f0, size: 0.18, transparent: true, opacity: 0.85, depthWrite: false });
  const pts = new THREE.Points(geo, mat); pts.frustumCulled = false; parent.add(pts);
  let next = 0;
  for (let i = 0; i < N; i++) pos[i * 3 + 1] = -100;
  return {
    emit(x, z, n, up = 2, spread = 1.2) {
      for (let k = 0; k < n; k++) {
        const i = next; next = (next + 1) % N;
        pos[i * 3] = x + (Math.random() - 0.5) * 0.4; pos[i * 3 + 1] = WATER_Y + 0.05; pos[i * 3 + 2] = z + (Math.random() - 0.5) * 0.4;
        vel[i * 3] = (Math.random() - 0.5) * spread; vel[i * 3 + 1] = up * (0.4 + Math.random()); vel[i * 3 + 2] = (Math.random() - 0.5) * spread;
        life[i] = 0.6 + Math.random() * 0.6;
      }
    },
    update(dt) {
      for (let i = 0; i < N; i++) {
        if (life[i] <= 0) continue;
        life[i] -= dt;
        vel[i * 3 + 1] -= 9.8 * dt;
        pos[i * 3] += vel[i * 3] * dt; pos[i * 3 + 2] += vel[i * 3 + 2] * dt;
        pos[i * 3 + 1] = Math.max(WATER_Y + 0.02, pos[i * 3 + 1] + vel[i * 3 + 1] * dt);
        if (life[i] <= 0) pos[i * 3 + 1] = -100;
      }
      geo.attributes.position.needsUpdate = true;
    },
  };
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
  // Raised banks: the channel sits below its banks. A strip runs from just under the waterline (wet mud) up to
  // BANK_H at BANK_W metres inland (dry grass), so the river reads as cut into the plain. Walking onto it lifts you.
  {
    const v = [], col = [], idx = [], mud = new THREE.Color(0x5a4630), dry = new THREE.Color(0x8b8a5c);
    const n = ring.length;
    const outward = ring.map((p, i) => {
      const a = ring[(i + n - 1) % n], b = ring[(i + 1) % n];
      let nx = -(b[1] - a[1]), nz = b[0] - a[0]; const L = Math.hypot(nx, nz) || 1; nx /= L; nz /= L;
      return inRiver(p[0] + nx * 2, p[1] + nz * 2) ? [-nx, -nz] : [nx, nz];
    });
    ring.forEach((p, i) => {
      const [ox, oz] = outward[i];
      v.push(p[0] - ox * 0.6, WATER_Y - 0.08, p[1] - oz * 0.6, p[0] + ox * BANK_W, BANK_H, p[1] + oz * BANK_W);
      col.push(mud.r, mud.g, mud.b, dry.r, dry.g, dry.b);
    });
    for (let i = 0; i < n; i++) { const a = i * 2, b = ((i + 1) % n) * 2; idx.push(a, b, a + 1, b, b + 1, a + 1); }
    const bg = new THREE.BufferGeometry();
    bg.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); bg.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    bg.setIndex(idx); bg.computeVertexNormals();
    const banks = new THREE.Mesh(bg, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide }));
    banks.receiveShadow = true; banks.name = 'macquarie-banks'; group.add(banks);
  }
  // River red gums along the top of the bank (the Macquarie's signature tree).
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
      spots.push([x + nx * (BANK_W + 3) * o, z + nz * (BANK_W + 3) * o]);
    }
    run = (run + L) % 35;
  }
  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, spots.length), crowns = new THREE.InstancedMesh(crownGeo, crownMat, spots.length);
  const m = new THREE.Matrix4();
  spots.forEach(([x, z], i) => {
    const s = 0.8 + ((i * 37) % 10) / 20;
    m.makeScale(s, s, s).setPosition(x, 4.5 * s + BANK_H * 0.5, z); trunks.setMatrixAt(i, m);
    m.makeScale(s * 1.3, s * 0.8, s * 1.3).setPosition(x, 9.5 * s + BANK_H * 0.5, z); crowns.setMatrixAt(i, m);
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
  const fx = particles(group);
  parent.add(group);
  let strokeT = 0, wakeT = 0;

  let swimming = false, savedSpeed = null, hinted = false, t = 0;
  const api = {
    group, inRiver, riverAt, carBlocked: riverCarBlocked, boat, inWater: false,
    nearness: (p) => (Math.abs(p.x - (bbox.x0 + bbox.x1) / 2) > (bbox.x1 - bbox.x0) / 2 + 80 ? 0 : Math.max(0, 1 - distToRing(p.x, p.z) / 60)), rampDistance: Math.round(rampD), boating: false,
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
      if (inRiver(nx, nz) && distToRing(nx, nz) > 1.2) { boat.x = nx; boat.z = nz; }
      else { if (Math.abs(boat.speed) > 1.5) fx.emit(boat.x + Math.sin(boat.yaw) * 2, boat.z + Math.cos(boat.yaw) * 2, 18, 2.5); boat.speed *= -0.2; }   // bump the bank
      const sp = Math.abs(boat.speed);
      if (sp > 2.5) {                                            // bow spray and a foam wake behind the motor
        fx.emit(boat.x + Math.sin(boat.yaw) * 1.9, boat.z + Math.cos(boat.yaw) * 1.9, Math.ceil(sp / 3), 0.6 + sp * 0.15, 1.6);
        if ((wakeT -= dt) <= 0) { wakeT = 0.05; fx.emit(boat.x - Math.sin(boat.yaw) * 2.3, boat.z - Math.cos(boat.yaw) * 2.3, 3, 0.4, 2.2); }
      }
      fx.update(dt);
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
      tex.offset.x -= dt * 0.01; api.place(); fx.update(dt);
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
        if (!api.inWater) fx.emit(player.pos.x, player.pos.z, 30, 2.8, 2.2);          // entering the water
        api.inWater = true;
        const moving = Math.hypot(player.vel.x, player.vel.y);
        if (moving > 0.3 && (strokeT -= dt) <= 0) { strokeT = swimming ? 0.55 : 0.45; fx.emit(player.pos.x + Math.sin(-player.yaw) * 0.6, player.pos.z - Math.cos(player.yaw) * 0.6, swimming ? 8 : 4, swimming ? 1.5 : 0.9); }
        if (swimming && !was) return `Swimming in the Macquarie · current about ${here.speed.toFixed(2)} m/s downstream`;
        return null;
      }
      const msg = swimming ? 'Out of the water.' : null;
      api.inWater = false;
      restore(player);
      // Standing on a bank: rise with its slope (0 at BANK_W inland, BANK_H at the top, falling to the waterline).
      const d = distToRing(player.pos.x, player.pos.z);
      if (d < BANK_W && player.y < 0.3 && inBankBox(player.pos.x, player.pos.z)) player.baseHeight = Math.max(player.baseHeight, BANK_H * (d / BANK_W));
      if (!hinted && api.nearBoat(player.pos)) { hinted = true; return 'A dinghy is moored here. Press E or tap ✋ to take it out.'; }
      if (hinted && !api.nearBoat(player.pos)) hinted = false;
      return msg;
    },
  };
  function inBankBox(x, z) { return x > bbox.x0 - BANK_W && x < bbox.x1 + BANK_W && z > bbox.z0 - BANK_W && z < bbox.z1 + BANK_W; }
  function restore(player) {
    swimming = false;
    if (savedSpeed !== null) { player.speedFactor = savedSpeed; savedSpeed = null; }
    if (player.baseHeight !== 0 && player.baseHeight > -3 && player.baseHeight < BANK_H + 0.01) player.baseHeight = Math.abs(player.baseHeight) < 0.02 ? 0 : player.baseHeight * 0.85;
  }
  return api;
}
