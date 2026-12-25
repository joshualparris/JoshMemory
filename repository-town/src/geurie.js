// Lantern Road — Geurie. A complete 3D region/adventure that shares Repository Town's
// Three.js build, Builder, CollisionWorld, Player, Input, labels and resident figure rig.
// Geography is real and cited (see docs/GEURIE_LANTERN_ROAD_2026-12-25.md); the Unlit Lantern
// story, named game characters, interiors, ruins, cave and festival dressing are fictional.
import * as THREE from 'three';
import { Input } from './engine/input.js';
import { Player } from './engine/player.js';
import { buildGeurieWorld } from './world/geurie-world.js';
import { buildInnInterior, buildCaveInterior, INN_SPAWN, CAVE_SPAWN } from './world/geurie-interiors.js';
import { makeLabel } from './ui/labels.js';
import { makeResidentFigure, poseResident } from './world/resident-figure.js';
import * as G from './world/geurie-state.js';
import { LANDMARKS, SITES, heightAt, frontPoint, STREETS, RAIL, WATER, AREAS, REGION, PEAK } from './world/geurie-layout.js';
import { mountRegionSelector } from './ui/region-selector.js';

const $ = (id) => document.getElementById(id);
const canvas = $('scene');
const SAVE_KEY = 'geurie-lantern-road-save-v1';
const TOUCH = matchMedia('(pointer: coarse)').matches;
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const fmtTime = (m) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(Math.floor(m) % 60).padStart(2, '0')}`;
const playerYawOut = ([dx, dz]) => Math.atan2(-dx, -dz);
const waitFrame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));

let scene, camera, renderer, input, player, sun, hemi, world, inn, cave, marker, partyGroup, playerShadow, handLantern;
let state = G.createInitialState();
let spotState = null, space = 'world', currentSpace = null, currentCollision = null, currentHeight = heightAt;
let gameReady = false, gameStarted = false, panelOpen = false, panelClosable = false, nearHotspot = null, activePanel = null;
let lastTime = performance.now(), elapsed = 0, hudClock = 0, minimapClock = 0, autoSaveClock = 0;
let hound = null, warden = null, shades = [], beaconFlames = null, houndPos = { x: 2.2, z: 0.8 };
let staticNpcs = {}, partyVisuals = {}, npcPos = {}, hotspots = [], innHotspots = [], caveHotspots = [], worldHotspots = [];
let mapBase = null, mapCtx = null, toastTimer = null;
let lastSave = null;
const COMPANION_PEOPLE = {
  brindle: { name: 'Brindle', age: 34, job: 'chaplain', gender: 'female', workplaceKind: 'church' },
  garrick: { name: 'Garrick', age: 41, job: 'soldier', gender: 'male', workplaceKind: 'station' },
  mira: { name: 'Mira', age: 27, job: 'scout', gender: 'female', workplaceKind: 'hill' },
  oren: { name: 'Oren', age: 36, job: 'scholar', gender: 'male', workplaceKind: 'school' },
};
const EXTRA_PEOPLE = {
  maeve: { name: 'Maeve', age: 54, job: 'innkeeper', gender: 'female' },
  juniper: { name: 'Juniper', age: 38, job: 'merchant', gender: 'female' },
};
const SHOP_ICON = { poultice: '🩹', ration: '🥖', lampOil: '🪔', rope: '🪢', charm: '🧿' };

function setLoading(text, pct) { if ($('loading-text')) $('loading-text').textContent = text; if ($('loading-progress') && pct) $('loading-progress').style.width = pct + '%'; }
function toast(text, ms = 3000) {
  const el = $('toast'); el.textContent = text; el.classList.add('show'); clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), ms);
}
function barHtml(value, max) { const p = clamp(Math.round((value / Math.max(1, max)) * 100), 0, 100); return `<span class="bar"><span style="width:${p}%"></span></span>`; }

// ---------------------------------------------------------------------------------------------
// Save / restore
// ---------------------------------------------------------------------------------------------
function readSave() {
  try {
    const raw = localStorage.getItem(SAVE_KEY); if (!raw) return null;
    const data = JSON.parse(raw); if (!data || data.version !== 1 || !data.state) return null;
    const restored = G.restoreSnapshot(data.state); if (!restored) return null;
    if (!Number.isFinite(data.player?.x) || !Number.isFinite(data.player?.z)) return null;
    return { ...data, state: restored };
  } catch { return null; }
}
function writeSave() {
  if (!gameStarted || !state) return;
  try {
    if (state.combat && !state.combat.ended) return;
    const payload = { version: 1, savedAt: Date.now(), space, state: G.snapshot(state), player: { x: player.pos.x, z: player.pos.z, yaw: player.yaw } };
    localStorage.setItem(SAVE_KEY, JSON.stringify(payload)); lastSave = payload.savedAt;
  } catch { /* private mode or storage full: the run still works */ }
}
function saveNow(show = true) { writeSave(); if (show) toast('Journey saved on this device.'); }

// ---------------------------------------------------------------------------------------------
// Figure helpers
// ---------------------------------------------------------------------------------------------
function fallbackHuman(color = 0x6b5a48) {
  const g = new THREE.Group(), skin = new THREE.MeshLambertMaterial({ color: 0xd7a27e }), cloth = new THREE.MeshLambertMaterial({ color });
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 0.8, 4, 8), cloth); body.position.y = 1.15; g.add(body);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.23, 10, 8), skin); head.position.y = 1.92; g.add(head);
  for (const s of [-1, 1]) { const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.11, 0.8, 7), new THREE.MeshLambertMaterial({ color: 0x2f3540 })); leg.position.set(s * 0.16, 0.4, 0); g.add(leg); }
  return g;
}
function makeHuman(id, person, labelText, scale = 1) {
  let fig = null, group;
  try { fig = makeResidentFigure(id, person, { mode: 'night' }); group = fig.group; group.scale.setScalar(scale); }
  catch (e) { console.warn('Lantern Road: resident figure fallback for', id, e); group = fallbackHuman(person.tint || 0x6b5a48); }
  if (labelText) {
    const label = makeLabel(labelText, 'prop'); label.position.set(0, 2.5 / scale, 0); label.scale.multiplyScalar(0.62 / scale); group.add(label); group.userData.nameLabel = label;
  }
  group.userData.figure = fig; return { fig, group };
}

// ---------------------------------------------------------------------------------------------
// Scene, lights, player
// ---------------------------------------------------------------------------------------------
function setupRenderer() {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', alpha: false });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, TOUCH ? 1.5 : 2));
  renderer.setSize(innerWidth, innerHeight, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  scene = new THREE.Scene(); scene.background = new THREE.Color('#182033');
  scene.add(camera = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, 0.08, 6000));
  hemi = new THREE.HemisphereLight('#b8c6ea', '#493b2d', 1.25); scene.add(hemi);
  sun = new THREE.DirectionalLight('#ffc18a', 2.35); sun.position.set(-1400, 640, 1350); sun.target.position.set(-500, 340, 900); scene.add(sun, sun.target);
  input = new Input(canvas, $('touch'));
  player = new Player(camera); player.speedFactor = 1;
  addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); });
}

function snapshotCamera() { camera.position.set(player.pos.x, player.baseHeight + player.y + player.eye, player.pos.z); camera.rotation.set(player.pitch, player.yaw, 0, 'YXZ'); }

function setSpace(next, x, z, yaw = 0, { save = false } = {}) {
  space = next; currentSpace = next === 'inn' ? inn : next === 'cave' ? cave : world;
  world.group.visible = next === 'world'; inn.group.visible = next === 'inn'; cave.group.visible = next === 'cave';
  currentCollision = currentSpace.collision; currentHeight = currentSpace.heightAt || (() => 0);
  if (next === 'world') {
    scene.background.set('#182033'); scene.fog = new THREE.FogExp2('#6f5b60', 0.00058); hemi.intensity = 1.18; sun.intensity = 2.35; renderer.toneMappingExposure = 1.12;
  } else if (next === 'inn') {
    scene.background.set('#17110d'); scene.fog = new THREE.FogExp2('#17110d', 0.025); hemi.intensity = 0.55; sun.intensity = 0.12; renderer.toneMappingExposure = 1.05;
  } else {
    scene.background.set('#070b12'); scene.fog = new THREE.FogExp2('#070b12', 0.04); hemi.intensity = 0.42; sun.intensity = 0.03; renderer.toneMappingExposure = 1.0;
  }
  player.place(x, z, yaw); player.baseHeight = currentHeight(x, z); player.eye = 1.65; snapshotCamera();
  snapFollowers();
  hidePrompt();
  if (save) writeSave();
}

function snapFollowers() {
  let n = 0;
  for (const id of G.COMPANION_ORDER) {
    if (!state.party.includes(id)) continue;
    const vis = partyVisuals[id]; if (!vis) continue;
    const o = followerOffset(n++);
    const f = player.forward(), rx = Math.cos(player.yaw), rz = -Math.sin(player.yaw);
    vis.x = player.pos.x - f.x * o.back + rx * o.side; vis.z = player.pos.z - f.z * o.back + rz * o.side;
    placeFollowerVisual(vis);
  }
}
const FOLLOWER_OFFSETS = [{ back: 1.65, side: -1.0 }, { back: 1.65, side: 1.0 }, { back: 2.9, side: -1.55 }, { back: 2.9, side: 1.55 }];
const followerOffset = (i) => FOLLOWER_OFFSETS[i % FOLLOWER_OFFSETS.length];
function placeFollowerVisual(vis) {
  vis.group.position.set(vis.x, currentHeight(vis.x, vis.z), vis.z);
}

// ---------------------------------------------------------------------------------------------
// World actors and creatures
// ---------------------------------------------------------------------------------------------
function setupActors() {
  const lm = Object.fromEntries(LANDMARKS.map((l) => [l.id, l]));
  const innFront = frontPoint(lm['mitchell-inn'], 2.3), innOut = frontPoint(lm['mitchell-inn'], 3.5);
  const stmFront = frontPoint(lm['st-matthews'], 2.3), schoolFront = frontPoint(lm['school'], 2.3);
  spotState = { innFront, innOut, lm };
  npcPos = {
    maeve: { space: 'inn', x: inn.bounds.x0 + 7.3, z: inn.bounds.z0 + 1.2, yaw: 0 },
    juniper: { space: 'inn', x: inn.bounds.x0 + 15.1, z: inn.bounds.z0 + 5.55, yaw: 0 },
    mira: { space: 'inn', x: inn.bounds.x0 + 4.75, z: inn.bounds.z0 + 7.25, yaw: -0.95 },
    brindle: { space: 'world', x: stmFront.x, z: stmFront.z, yaw: stmFront.yaw },
    garrick: { space: 'world', x: 5.4, z: 3.3, yaw: -2.1 },
    oren: { space: 'world', x: schoolFront.x, z: schoolFront.z, yaw: schoolFront.yaw },
  };
  const labels = { maeve: 'Maeve · innkeeper', juniper: 'Juniper · merchant', mira: 'Mira Quickstep', brindle: 'Sister Brindle', garrick: 'Garrick Vale', oren: 'Oren Thale' };
  for (const [id, p] of Object.entries(npcPos)) {
    const person = COMPANION_PEOPLE[id] || EXTRA_PEOPLE[id];
    const made = makeHuman(id, person, labels[id]);
    const parent = p.space === 'inn' ? inn.group : world.group;
    const height = p.space === 'inn' ? 0 : currentHeight(p.x, p.z);
    made.group.position.set(p.x, height, p.z); made.group.rotation.y = p.yaw; parent.add(made.group);
    staticNpcs[id] = { ...made, ...p };
  }
  partyGroup = new THREE.Group(); partyGroup.name = 'Lantern Road party'; scene.add(partyGroup);

  // Warm point lights inside the fictional interiors (the hidden group's parent toggles them).
  const innLight = new THREE.PointLight('#ffb064', 28, 19, 1.7); innLight.position.set(inn.bounds.x0 + 2.3, 1.6, inn.bounds.z0 + 6.0); inn.group.add(innLight);
  const innFill = new THREE.PointLight('#ffd7a0', 14, 16, 1.8); innFill.position.set(inn.bounds.x0 + 9, 3.8, inn.bounds.z0 + 6.8); inn.group.add(innFill);
  const caveLight = new THREE.PointLight('#78c7e0', 30, 23, 1.8); caveLight.position.set(cave.bounds.x0 + 11, 3.2, cave.bounds.z0 + 5.0); cave.group.add(caveLight);
  const caveWarm = new THREE.PointLight('#ff9a54', 18, 15, 1.8); caveWarm.position.set(cave.bounds.x0 + 4.7, 1.4, cave.bounds.z0 + 6.0); cave.group.add(caveWarm);

  // Warm village lantern point light at the inn front; the remaining glows are cheap sprites.
  const innFrontLight = new THREE.PointLight('#ffb15c', 20, 22, 1.8); innFrontLight.position.set(innFront.x, currentHeight(innFront.x, innFront.z) + 3.2, innFront.z); world.group.add(innFrontLight);

  makeWorldHotspots();
  makeCreatures();
  mountMinimap();
}

function makeWorldHotspots() {
  const stamp = (id, label, x, z, r, enabled = () => true, handlerId = id, extra = {}) => ({ id, handlerId, space: 'world', label, getLabel: extra.getLabel || (() => label), x, z, r, enabled, ...extra });
  worldHotspots = [
    stamp('inn', 'Enter the Mitchell Inn', spotState.innFront.x, spotState.innFront.z, 3.0, () => true, 'enter-inn'),
    stamp('hound', 'Face the Hollow Hound', houndPos.x, houndPos.z, 2.8, () => state.flags.arrived && !state.flags.houndDefeated, 'hound'),
    stamp('brindle', 'Sister Brindle', npcPos.brindle.x, npcPos.brindle.z, 2.7, () => !state.roster.includes('brindle'), 'brindle'),
    stamp('garrick', 'Garrick Vale', npcPos.garrick.x, npcPos.garrick.z, 2.7, () => !state.roster.includes('garrick'), 'garrick'),
    stamp('oren', 'Oren Thale', npcPos.oren.x, npcPos.oren.z, 2.7, () => !state.roster.includes('oren'), 'oren'),
    stamp('trailhead', 'Bald Hill trailhead', SITES.trailhead.x, SITES.trailhead.z, 3.1, () => true, 'trailhead'),
    stamp('camp', 'Wayfarer’s Camp', SITES.camp.x, SITES.camp.z, 3.4, () => true, 'camp'),
    stamp('ruin', 'Broken Lantern ruin', SITES.ruin.x, SITES.ruin.z, 3.4, () => true, 'ruin'),
    stamp('cave', 'Enter the Hollow Cave', SITES.cave.x, SITES.cave.z, 3.5, () => true, 'cave'),
    stamp('summit', 'Bald Hill beacon', SITES.summit.x, SITES.summit.z, 3.7, () => true, 'summit', {
      getLabel: () => state.flags.beaconLit ? 'Bald Hill beacon' : state.flags.wardenDefeated ? 'Light the beacon' : 'The Hollow Warden at the beacon' }),
  ];
  hotspots = worldHotspots;
  innHotspots = inn.spots.map((s) => {
    if (s.id === 'mira-inn') return { ...s, handlerId: 'mira', r: 2.5, getLabel: () => 'Mira Quickstep', enabled: () => !state.roster.includes('mira') };
    if (s.id === 'maeve') return { ...s, handlerId: 'maeve', r: 3.1, getLabel: () => 'Maeve, the innkeeper', enabled: () => true };
    if (s.id === 'juniper') return { ...s, handlerId: 'juniper', r: 2.7, getLabel: () => 'Juniper’s lantern stall', enabled: () => true };
    if (s.id === 'inn-hearth') return { ...s, handlerId: 'inn-hearth', r: 2.5, getLabel: () => 'The hearth', enabled: () => true };
    if (s.id === 'inn-exit') return { ...s, handlerId: 'exit-inn', r: 2.3, getLabel: () => 'Leave the Mitchell Inn', enabled: () => true };
    return { ...s, handlerId: s.id, enabled: () => true };
  });
  caveHotspots = cave.spots.map((s) => {
    if (s.id === 'cave-altar') return { ...s, handlerId: 'cave-altar', r: 3.2, getLabel: () => state.embers.hearth ? 'The quiet altar' : 'The ember altar', enabled: () => true };
    if (s.id === 'cave-chest') return { ...s, handlerId: 'cave-chest', r: 2.5, getLabel: () => state.flags.caveChest ? 'The opened chest' : 'The old chest', enabled: () => true };
    if (s.id === 'cave-exit') return { ...s, handlerId: 'exit-cave', r: 2.6, getLabel: () => 'Leave the Hollow Cave', enabled: () => true };
    return { ...s, handlerId: s.id, enabled: () => true };
  });
}

function makeCreatures() {
  // Hound: a low, long silhouette with two ember eyes.
  hound = new THREE.Group();
  {
    const dark = new THREE.MeshLambertMaterial({ color: 0x151b24, flatShading: true }), ember = new THREE.MeshBasicMaterial({ color: 0xff8a3d });
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.34, 0.95, 4, 8), dark); body.rotation.z = Math.PI / 2; body.position.y = 0.85; hound.add(body);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.3, 9, 7), dark); head.position.set(0.78, 1.06, 0); head.scale.set(1.15, 0.95, 0.92); hound.add(head);
    for (const z of [-0.18, 0.18]) { const ear = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.36, 5), dark); ear.position.set(0.65, 1.42, z); ear.rotation.z = 0.16; hound.add(ear); const eye = new THREE.Mesh(new THREE.SphereGeometry(0.045, 6, 5), ember); eye.position.set(1.02, 1.15, z * 0.72); hound.add(eye); }
    for (const [x, z] of [[-0.36, -0.23], [-0.36, 0.23], [0.36, -0.23], [0.36, 0.23]]) { const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.07, 0.62, 6), dark); leg.position.set(x, 0.35, z); leg.rotation.z = x > 0 ? -0.28 : 0.28; hound.add(leg); }
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.75, 5), dark); tail.position.set(-0.8, 1.02, 0); tail.rotation.z = Math.PI / 2 + 0.35; hound.add(tail);
    const label = makeLabel('Hollow Hound', 'prop'); label.position.set(0, 2.1, 0); label.scale.multiplyScalar(0.72); hound.add(label);
  }
  hound.position.set(houndPos.x, currentHeight(houndPos.x, houndPos.z), houndPos.z); hound.rotation.y = 2.1; hound.visible = false; world.group.add(hound);

  // Two ruin shades.
  shades = [[-1008, 724], [-1004, 716]].map(([x, z]) => {
    const g = wraith(0x7cc7dd, 1.95), label = makeLabel('Hollow Shade', 'prop'); label.position.set(0, 2.4, 0); label.scale.multiplyScalar(0.62); g.add(label);
    g.position.set(x, currentHeight(x, z), z); world.group.add(g); return { group: g, x, z };
  });

  // The Hollow Warden: a tall, dark robed figure with a lantern that gives no light.
  warden = wraith(0x2a303d, 2.65, true); {
    const label = makeLabel('The Hollow Warden', 'prop'); label.position.set(0, 3.35, 0); label.scale.multiplyScalar(0.74); warden.add(label);
    const lantern = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.36, 8), new THREE.MeshBasicMaterial({ color: 0xbdebff })); lantern.position.set(0.52, 1.42, 0.32); warden.add(lantern);
    const light = new THREE.PointLight('#9ad6ff', 14, 14, 1.8); light.position.set(0.52, 1.5, 0.32); warden.add(light);
  }
  warden.position.set(SITES.warden.x, currentHeight(SITES.warden.x, SITES.warden.z), SITES.warden.z); warden.rotation.y = -0.4; world.group.add(warden);

  // Beacon flames, hidden until the beacon is lit.
  beaconFlames = new THREE.Group();
  for (const [r, h, col, y] of [[0.75, 2.6, 0xff9a3f, 2.0], [0.48, 2.0, 0xffd36a, 2.35], [0.3, 1.4, 0xbfe4ff, 2.6]]) {
    const f = new THREE.Mesh(new THREE.ConeGeometry(r, h, 8), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.74, depthWrite: false, blending: THREE.AdditiveBlending }));
    f.position.y = y; beaconFlames.add(f);
  }
  const bLight = new THREE.PointLight('#ffc36e', 55, 45, 1.7); bLight.position.y = 3.2; beaconFlames.add(bLight);
  beaconFlames.position.set(SITES.summit.x, currentHeight(SITES.summit.x, SITES.summit.z) - 0.2, SITES.summit.z); beaconFlames.visible = false; world.group.add(beaconFlames);
}

function wraith(color, height, tall = false) {
  const g = new THREE.Group(), mat = new THREE.MeshLambertMaterial({ color, transparent: true, opacity: 0.86, flatShading: true });
  const body = new THREE.Mesh(new THREE.ConeGeometry(0.58, height, 9), mat); body.position.y = height / 2; g.add(body);
  const hood = new THREE.Mesh(new THREE.SphereGeometry(0.33, 9, 7), mat); hood.position.y = height * 0.86; hood.scale.set(1, 1.12, 0.92); g.add(hood);
  const face = new THREE.Mesh(new THREE.SphereGeometry(0.19, 8, 6), new THREE.MeshBasicMaterial({ color: 0xd7e8f2 })); face.position.set(0, height * 0.88, 0.24); face.scale.set(0.82, 1.24, 0.3); g.add(face);
  for (const s of [-1, 1]) { const eye = new THREE.Mesh(new THREE.SphereGeometry(0.04, 6, 5), new THREE.MeshBasicMaterial({ color: 0x9fe6ff })); eye.position.set(s * 0.085, height * 0.91, 0.43); g.add(eye); }
  if (tall) for (const s of [-1, 1]) { const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.3, 1.45, 7), mat); arm.position.set(s * 0.52, height * 0.55, 0.05); arm.rotation.z = s * 0.3; g.add(arm); }
  g.userData.wraith = true; return g;
}

// ---------------------------------------------------------------------------------------------
// Marker + minimap
// ---------------------------------------------------------------------------------------------
function mountMarker() {
  marker = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({ color: 0xffd37c, transparent: true, opacity: 0.3, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.5, 1, 12, 1, true), mat); beam.scale.y = 9; beam.position.y = 4.5; marker.add(beam);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.8, 0.045, 7, 28), mat); ring.rotation.x = Math.PI / 2; ring.position.y = 0.3; marker.add(ring);
  const jewel = new THREE.Mesh(new THREE.OctahedronGeometry(0.2, 0), new THREE.MeshBasicMaterial({ color: 0xffe6ae })); jewel.position.y = 3.0; marker.add(jewel);
  marker.userData = { beam, ring, jewel }; scene.add(marker);
}

function targetWorld() {
  const next = G.nextObjective(state); if (!next) return null;
  switch (next.target) {
    case 'maeve': return space === 'inn' ? { space: 'inn', x: inn.bounds.x0 + 7.3, z: inn.bounds.z0 + 1.55 } : { space: 'world', x: spotState.innFront.x, z: spotState.innFront.z };
    case 'mira': return space === 'inn' ? { space: 'inn', x: inn.bounds.x0 + 4.75, z: inn.bounds.z0 + 7.5 } : { space: 'world', x: spotState.innFront.x, z: spotState.innFront.z };
    case 'brindle': return { space: 'world', x: npcPos.brindle.x, z: npcPos.brindle.z };
    case 'garrick': return { space: 'world', x: npcPos.garrick.x, z: npcPos.garrick.z };
    case 'oren': return { space: 'world', x: npcPos.oren.x, z: npcPos.oren.z };
    case 'cave': return { space: 'world', x: SITES.cave.x, z: SITES.cave.z };
    case 'ruin': return { space: 'world', x: SITES.ruin.x, z: SITES.ruin.z };
    case 'summit': return { space: 'world', x: SITES.summit.x, z: SITES.summit.z };
    default: return null;
  }
}
function updateMarker(dt) {
  if (!marker) return;
  const t = targetWorld();
  const show = gameStarted && !state.flags.beaconLit && t && t.space === space;
  marker.visible = !!show; if (!show) return;
  const y = currentHeight(t.x, t.z); marker.position.set(t.x, y, t.z);
  marker.userData.ring.rotation.z += dt * 0.7; marker.userData.jewel.position.y = 3.0 + Math.sin(elapsed * 2.2) * 0.18; marker.userData.jewel.rotation.y += dt * 1.2;
  marker.userData.beam.material.opacity = 0.24 + Math.sin(elapsed * 2) * 0.06;
}

function mountMinimap() {
  const map = $('minimap'); mapCtx = map.getContext('2d'); mapBase = document.createElement('canvas'); mapBase.width = map.width; mapBase.height = map.height;
  const c = mapBase.getContext('2d'), W = mapBase.width, H = mapBase.height, X = (x) => (x - REGION.x0) / (REGION.x1 - REGION.x0) * W, Z = (z) => (z - REGION.z0) / (REGION.z1 - REGION.z0) * H;
  const grd = c.createLinearGradient(0, 0, 0, H); grd.addColorStop(0, '#13243a'); grd.addColorStop(1, '#0a141f'); c.fillStyle = grd; c.fillRect(0, 0, W, H);
  // Reserve shape.
  c.fillStyle = 'rgba(93,132,83,.44)'; c.beginPath(); (function () { const r = AREAS.find((a) => a.name === 'Geurie Bald Hill Reserve'); if (!r) return; r.pts.forEach(([x, z], i) => i ? c.lineTo(X(x), Z(z)) : c.moveTo(X(x), Z(z))); c.closePath(); })(); c.fill();
  // Creek lines.
  c.strokeStyle = 'rgba(90,170,195,.45)'; c.lineWidth = 1.1; for (const w of WATER) { if (!w.pts || w.pts.length < 2) continue; c.beginPath(); w.pts.forEach(([x, z], i) => i ? c.lineTo(X(x), Z(z)) : c.moveTo(X(x), Z(z))); c.stroke(); }
  // Roads.
  for (const r of STREETS) { if (!r.pts || r.pts.length < 2) continue; c.strokeStyle = ['trunk', 'primary', 'secondary', 'tertiary'].includes(r.kind) ? 'rgba(233,203,143,.86)' : r.kind === 'track' ? 'rgba(173,139,93,.52)' : 'rgba(194,202,211,.58)'; c.lineWidth = ['trunk', 'tertiary'].includes(r.kind) ? 2 : r.kind === 'residential' ? 1.35 : 0.9; c.beginPath(); r.pts.forEach(([x, z], i) => i ? c.lineTo(X(x), Z(z)) : c.moveTo(X(x), Z(z))); c.stroke(); }
  // Railway.
  c.strokeStyle = 'rgba(255,255,255,.46)'; c.lineWidth = 1.2; c.setLineDash([3, 3]); for (const r of RAIL) { c.beginPath(); r.pts.forEach(([x, z], i) => i ? c.lineTo(X(x), Z(z)) : c.moveTo(X(x), Z(z))); c.stroke(); } c.setLineDash([]);
  // Peak label and station dot.
  c.fillStyle = 'rgba(246,231,198,.85)'; c.font = 'bold 8px system-ui'; c.textAlign = 'center'; c.fillText('BALD HILL', X(PEAK.x), Z(PEAK.z) - 8);
  c.fillStyle = 'rgba(127,216,230,.9)'; c.beginPath(); c.arc(X(0), Z(0), 2.1, 0, Math.PI * 2); c.fill();
  c.fillStyle = 'rgba(246,231,198,.7)'; c.font = 'bold 7px system-ui'; c.textAlign = 'left'; c.fillText('GEURIE', X(24), Z(-24));
}

function drawMinimap() {
  if (!mapCtx || !mapBase) return; const map = $('minimap'), c = mapCtx, W = map.width, H = map.height;
  if (space !== 'world') {
    c.fillStyle = '#0a1220'; c.fillRect(0, 0, W, H); c.strokeStyle = 'rgba(244,195,108,.35)'; c.lineWidth = 2; c.strokeRect(8, 8, W - 16, H - 16);
    c.fillStyle = '#f4c36c'; c.font = 'bold 12px system-ui'; c.textAlign = 'center'; c.fillText(space === 'inn' ? 'Mitchell Inn' : 'Hollow Cave', W / 2, H / 2 - 5);
    c.fillStyle = 'rgba(230,226,210,.7)'; c.font = '10px system-ui'; c.fillText('fictional interior', W / 2, H / 2 + 13);
    $('minimap-label').textContent = space === 'inn' ? 'Mitchell Inn' : 'Hollow Cave'; return;
  }
  c.drawImage(mapBase, 0, 0); const X = (x) => (x - REGION.x0) / (REGION.x1 - REGION.x0) * W, Z = (z) => (z - REGION.z0) / (REGION.z1 - REGION.z0) * H;
  const t = targetWorld(); if (t && t.space === 'world') { c.fillStyle = '#ffd37c'; c.beginPath(); c.arc(X(t.x), Z(t.z), 3.2, 0, Math.PI * 2); c.fill(); c.strokeStyle = 'rgba(255,211,124,.5)'; c.beginPath(); c.arc(X(t.x), Z(t.z), 6 + Math.sin(elapsed * 3) * 1.5, 0, Math.PI * 2); c.stroke(); }
  // Player arrow.
  const px = X(player.pos.x), pz = Z(player.pos.z), fx = -Math.sin(player.yaw), fz = -Math.cos(player.yaw), ang = Math.atan2(fz, fx);
  c.save(); c.translate(px, pz); c.rotate(ang); c.fillStyle = '#fff4d5'; c.beginPath(); c.moveTo(7, 0); c.lineTo(-4, -4); c.lineTo(-2, 0); c.lineTo(-4, 4); c.closePath(); c.fill(); c.restore();
  $('minimap-label').textContent = 'Geurie';
}

// ---------------------------------------------------------------------------------------------
// HUD and panels
// ---------------------------------------------------------------------------------------------
function questTitle() { return state.stage === 'arrival' ? 'The lanterns have gone out' : state.stage === 'tavern' ? 'A light in the Mitchell Inn' : state.stage === 'hunt' ? 'Three embers, one hill' : state.stage === 'beacon' ? 'Light the beacon' : 'The Lantern Road is lit'; }
function refreshHud() {
  if (!state) return;
  $('clock').textContent = fmtTime(state.time); $('gold').textContent = `${state.gold} silver`; $('level').textContent = `Lv ${state.level}`;
  $('hp-fill').style.width = clamp(state.hp / Math.max(1, state.maxHp) * 100, 0, 100) + '%'; $('hp-text').textContent = `${state.hp}/${state.maxHp}`;
  $('btn-party').textContent = `👥 Party ${state.party.length}/${G.ACTIVE_PARTY_LIMIT}${state.roster.length > state.party.length ? ` +${state.roster.length - state.party.length} reserve` : ''}`;
  $('quest-title').textContent = questTitle();
  const items = G.questProgress(state), main = items.filter((o) => o.kind === 'main'), optional = items.filter((o) => o.kind === 'optional'), done = items.filter((o) => o.kind === 'done');
  const shown = main.slice(0, 3); if (shown.length < 3 && optional.length) shown.push(optional[0]); if (!shown.length && done.length) shown.push(done[done.length - 1]);
  $('quest-list').innerHTML = shown.map((o) => `<li class="${o.kind}">${esc(o.text)}</li>`).join('') || '<li class="done">The road is at rest</li>';
  closeXVisible();
}
function closeXVisible() { const b = $('panel-close'); if (b) b.hidden = !panelOpen || !panelClosable; }
function openPanel(panel) {
  if (!panel) return; activePanel = panel;
  input.reset(); panelOpen = true; panelClosable = panel.closable !== false;
  $('panel').hidden = false; $('panel-kicker').textContent = panel.kicker || ''; $('panel-title').textContent = panel.title || ''; $('panel-body').innerHTML = panel.html || '';
  const card = $('panel-card'); card.classList.toggle('wide', !!panel.wide); card.classList.toggle('combat-card', panel.kind === 'combat');
  const wrap = $('panel-actions'); wrap.innerHTML = '';
  for (const a of panel.actions || []) {
    let el;
    if (a.href) { el = document.createElement('a'); el.href = a.href; el.className = 'panel-action' + (a.primary ? ' primary' : ''); el.textContent = a.label; if (a.target) el.target = a.target; if (a.rel) el.rel = a.rel; el.addEventListener('click', () => closePanel()); }
    else {
      el = document.createElement('button'); el.type = 'button'; el.className = 'panel-action' + (a.primary ? ' primary' : ''); el.textContent = a.label; el.disabled = !!a.disabled;
      el.addEventListener('click', async () => { if (el.disabled) return; const next = await a.onClick?.(); if (next === 'keep') return; if (next) openPanel(next); else closePanel(); });
    }
    wrap.append(el);
  }
  closeXVisible();
}
function closePanel() {
  if (!panelOpen) return; panelOpen = false; panelClosable = false; activePanel = null; $('panel').hidden = true; input.consume('use'); input.consume('back');
  if (input.reset) input.reset();
}
function hidePrompt() { nearHotspot = null; $('prompt').hidden = true; }

function showTitle() {
  gameStarted = false; hidePrompt(); refreshHud();
  openPanel({
    kicker: 'Repository Town · Regional world', title: 'Lantern Road — The Unlit Lantern', closable: false,
    html: `<p class="lead">Geurie, New South Wales, 2818. The lanterns along the old road have gone out.</p>
      <p>You step off the 6:12 at Geurie Station with a cracked lantern and no particular plan. Three embers — Hearth, Road and Dawn — are missing. Somewhere above the village, Bald Hill is waiting.</p>
      <p>This is a fictional Lantern Road adventure set in a recognisably real village. Streets, railway, parks and the shape of Bald Hill come from public geodata; the Hollow Warden, the Unlit Lantern and every named game character are invented.</p>
      <p class="dim">Playtime: roughly 30–60 minutes. Your progress saves automatically on this device.</p>`,
    actions: [
      { label: 'Begin a new story', primary: true, onClick: () => startNewWithConfirm() },
      ...(readSave() ? [{ label: 'Continue journey', onClick: () => { continueGame(); return 'keep'; } }] : []),
      { label: 'How to play', onClick: () => helpPanel(() => titlePanel()) },
      { label: 'What is real here?', onClick: () => creditsPanel(() => titlePanel()) },
      { label: 'Open Repository Town', href: 'index.html' },
    ],
  });
}
function titlePanel() {
  return {
    kicker: 'Repository Town · Regional world', title: 'Lantern Road — The Unlit Lantern', closable: false,
    html: `<p class="lead">Geurie, NSW, 2818. The lanterns along the old road have gone out.</p><p>Choose a new story, or continue your saved journey.</p>`,
    actions: [
      { label: 'Begin a new story', primary: true, onClick: () => startNewWithConfirm() },
      ...(readSave() ? [{ label: 'Continue journey', onClick: () => { continueGame(); return 'keep'; } }] : []),
      { label: 'How to play', onClick: () => helpPanel(() => titlePanel()) },
      { label: 'What is real here?', onClick: () => creditsPanel(() => titlePanel()) },
      { label: 'Open Repository Town', href: 'index.html' },
    ],
  };
}
function confirmNewPanel() {
  return { kicker: 'A new story', title: 'Start over?', closable: true, html: `<p>There is a saved journey on this device. Starting a new story will replace it.</p>`, actions: [
    { label: 'Start a new story', primary: true, onClick: () => { try { localStorage.removeItem(SAVE_KEY); } catch {} startNewGame(); return 'keep'; } },
    { label: 'Keep my saved journey', onClick: () => null },
  ] };
}
function startNewWithConfirm() { if (readSave()) return confirmNewPanel(); startNewGame(); return 'keep'; }
function helpPanel(back = null) {
  return { kicker: 'How to play', title: 'Walk, decide, light the road', closable: true,
    html: `<p><b>Move:</b> WASD / arrow keys or the left thumb joystick. <b>Look:</b> drag with the mouse or right thumb. <b>Run:</b> Shift. <b>Interact:</b> E or ✋ when a prompt appears.</p>
      <p><b>Combat is turn-based.</b> You choose one action, then your recruited companions act, then the Hollow things hit back. Pick a target, use terrain of the mind, and spend poultices before the last HP is gone.</p>
      <p><b>Skill checks</b> are a d20 plus a modifier against a Difficulty Class. The right companion grants advantage; a failure usually costs HP or silver rather than stopping the story. You can also simply take the ember by force.</p>
      <p><b>Camp</b> at the Wayfarer’s fire uses one ration and restores the whole party. Buy rations and poultices from Juniper inside the Mitchell Inn.</p>
      <p><b>Party:</b> You lead the party with three active companions, as in Lantern Road canon. Brindle, Garrick, Mira and Oren are all recruitable; the fourth waits in reserve and can be swapped in from the Party panel. Checks, fights and the ending notice who is active, and companions remember choices you make when they join.</p>
      <p><b>Save:</b> press Save in the journal, or let the game save automatically. A fight in progress is never saved mid-round; reloading returns you before it.</p>
      <p class="note">Keys: J journal · P party · Esc close a panel. On phones the joystick appears under your left thumb and the action buttons sit at bottom right.</p>`,
    actions: [{ label: back ? 'Back to title' : 'Close', primary: true, onClick: () => back ? back() : null }] };
}
function creditsPanel(back = null) {
  return { kicker: 'Reality and make-believe', title: 'What is real in Geurie?', closable: true,
    html: `<p><b>Real and cited:</b> the village street network, Main Western Line railway, Geurie Station, waterways, park and reserve outlines and public place names from OpenStreetMap (ODbL 1.0, © OpenStreetMap contributors); residential and public building footprints from Microsoft Global ML Building Footprints (CDLA Permissive 2.0, © Microsoft); hills and elevation from SRTM 30 m (NASA/USGS, public domain). Private homes are never named.</p>
      <p><b>Interpretive:</b> model choices, facade details, street furniture, festival lanterns, tree placement and pool dressing. The Bald Hill upper trail, ruins, cave, camp and beacon are invented for this game.</p>
      <p><b>Fictional:</b> The Unlit Lantern, the Hollow Warden, Maeve, Juniper, the party members’ Geurie roles and all dialogue and interiors. The four companions are adapted from the Lantern Road project (Brindle, Garrick, Mira and Oren). Repository Town and its residents are separate fictional layers.</p>
      <p class="dim">No Street View pixels, personal data, private addresses or paid services are used.</p>`,
    actions: [{ label: back ? 'Back' : 'Close', primary: true, onClick: () => back ? back() : null }] };
}

// ---------------------------------------------------------------------------------------------
// New game, arrival and continue
// ---------------------------------------------------------------------------------------------
function applyVisualsForState() {
  if (!world) return;
  hound.visible = !!state.flags.arrived && !state.flags.houndDefeated;
  warden.visible = !state.flags.wardenDefeated;
  for (const s of shades) s.group.visible = !state.flags.ruinWon;
  beaconFlames.visible = !!state.flags.beaconLit;
  for (const [id, npc] of Object.entries(staticNpcs)) if (G.COMPANION_ORDER.includes(id)) npc.group.visible = !state.roster.includes(id);
  for (const [id, vis] of Object.entries(partyVisuals)) vis.group.visible = state.party.includes(id);
}
function startNewGame() {
  state = G.createInitialState(); gameStarted = true;
  try { localStorage.removeItem(SAVE_KEY); } catch {}
  for (const vis of Object.values(partyVisuals)) vis.group.visible = false;
  applyVisualsForState();
  setSpace('world', SITES.arrival.x, SITES.arrival.z, SITES.arrival.yaw, { save: false });
  writeSave(); refreshHud(); openArrivalPanel(); return 'keep';
}
function arrivalPanel() {
  return { kicker: 'Chapter One · Geurie Station', title: 'The lanterns have gone out', closable: false,
    html: `<p>The 6:12 from Dubbo leaves you on an empty platform. Milestones come to Geurie this way: quietly, and at dusk. Every lantern you can see has gone dark.</p>
      <p class="quote">At your feet lies a cracked iron lantern. Inside, one ember turns over slowly, as if keeping watch.</p>
      <p>A shape unfolds from the shadow of the station. Long. Low. Lantern-eyed. A Hollow Hound.</p>`,
    actions: [
      { label: 'Raise the lantern', primary: true, onClick: () => { state.flags.arrived = true; applyVisualsForState(); closePanel(); beginEncounter('hound'); return 'keep'; } },
      { label: 'Look around first', onClick: () => arrivalLookPanel() },
    ] };
}
function arrivalLookPanel() {
  return { kicker: 'Geurie Station', title: 'Dusk on the platform', closable: true,
    html: `<p>The station clock has stopped at 6:12. Across the rail line, the village has drawn its curtains. Woodsmoke and something colder drift up from the south-west, from the dark shoulder of Bald Hill.</p><p>The hound has not moved. It is waiting for you to choose.</p>`,
    actions: [
      { label: 'Face the hound', primary: true, onClick: () => { state.flags.arrived = true; applyVisualsForState(); closePanel(); beginEncounter('hound'); return 'keep'; } },
      { label: 'Back', onClick: () => arrivalPanel() },
    ] };
}
function continueGame() {
  const data = readSave(); if (!data) { toast('No saved journey was found on this device.'); closePanel(); return; }
  state = data.state; gameStarted = true;
  for (const vis of Object.values(partyVisuals)) vis.group.visible = false;
  ensureFollowersForParty();
  applyVisualsForState();
  const nextSpace = ['world', 'inn', 'cave'].includes(data.space) ? data.space : 'world';
  setSpace(nextSpace, data.player.x, data.player.z, data.player.yaw, { save: false });
  refreshHud();
  if (state.stage === 'arrival' && !state.flags.houndDefeated && !state.flags.questGiven) { openArrivalPanel(); return; }
  if (state.stage === 'complete') { const ending = state.ending || G.endingFor(state); openEndingPanel(ending, true); return; }
  closePanel(); toast('Welcome back to Geurie.'); writeSave();
}
function openArrivalPanel() { openPanel(arrivalPanel()); }

// ---------------------------------------------------------------------------------------------
// Combat
// ---------------------------------------------------------------------------------------------
function beginEncounter(id) {
  const result = G.startCombat(state, id); if (!result.ok) { toast(result.message); return; }
  if (id === 'ruin' && state.combat && state.flags.ruinRead) { state.combat.playerBonus = 2; state.combat.log.push('The rune-lock’s weak point is still bright in your mind: your next attack has +2.'); }
  writeSave(); openCombatPanel();
}
function combatLogHtml() { return state.combat.log.slice(-10).reverse().map((l) => `<li>${esc(l)}</li>`).join(''); }
function openCombatPanel() {
  const c = state.combat; if (!c) { closePanel(); return; }
  const enemies = c.enemies.filter((e) => e.hp > 0), target = enemies.find((e) => e === c.enemies[c.target]) || enemies[0];
  const enemyRows = c.enemies.map((e, i) => e.hp > 0 ? `<div class="enemy-row${e === target ? ' target' : ''}"><span class="enemy-name">${esc(e.name)}<span class="enemy-line">AC ${e.ac} · initiative ${c.round}${e === target ? ' · your target' : ''}</span></span>${barHtml(e.hp, e.maxHp)}<b>${e.hp}/${e.maxHp}</b></div>` : `<div class="enemy-row" style="opacity:.45"><span class="enemy-name">${esc(e.name)}<span class="enemy-line">dissolved</span></span></div>`).join('');
  const allies = [{ name: 'You', hp: state.hp, maxHp: state.maxHp, down: state.hp <= 0 }, ...state.party.map((id) => ({ name: G.COMPANIONS[id].short, hp: state.companions[id].hp, maxHp: state.companions[id].maxHp, down: state.companions[id].hp <= 0 }))];
  const allyHtml = allies.map((a) => `<div class="combat-ally${a.down ? ' down' : ''}"><b>${esc(a.name)}</b> <span class="dim">${a.hp}/${a.maxHp}</span>${barHtml(a.hp, a.maxHp)}</div>`).join('');
  const actions = [];
  if (enemies.length > 1) for (const e of enemies) actions.push({ label: `${e === target ? '🎯' : '○'} ${e.name} (${e.hp})`, onClick: () => { G.setCombatTarget(state, c.enemies.indexOf(e)); openCombatPanel(); return 'keep'; } });
  actions.push({ label: '⚔ Attack', primary: true, onClick: () => combatActionClick('attack') });
  if (!c.flashUsed && state.lanternCharges > 0) actions.push({ label: `🪔 Lantern Flash (${state.lanternCharges})`, onClick: () => combatActionClick('flash') });
  if (!c.secondWindUsed) actions.push({ label: '💨 Second Wind', onClick: () => combatActionClick('second-wind') });
  actions.push({ label: '🛡 Guard', onClick: () => combatActionClick('guard') });
  if ((state.inventory.poultice || 0) > 0) actions.push({ label: `🩹 Poultice (${state.inventory.poultice})`, onClick: () => combatActionClick('poultice') });
  if (c.canFlee) actions.push({ label: '🏃 Withdraw', onClick: () => combatActionClick('flee') });
  openPanel({ kind: 'combat', wide: true, closable: false, kicker: `Combat · round ${c.round}`, title: c.name,
    html: `<p class="dim">${c.canFlee ? 'You can try to slip away, but the hill will remember.' : 'There is no way back through this one.'}</p>${enemyRows}<div class="combat-bars">${allyHtml}</div><ul class="combat-log">${combatLogHtml()}</ul>`,
    actions });
}
function combatActionClick(action) {
  const result = G.combatAction(state, action);
  if (!result.ok) { toast(result.message); openCombatPanel(); return 'keep'; }
  if (state.combat?.ended) { afterCombat(); return 'keep'; }
  openCombatPanel(); return 'keep';
}
function afterCombat() {
  const c = state.combat; if (!c?.ended) return openCombatPanel();
  const outcome = c.ended, id = c.id, before = { gold: state.gold, level: state.level };
  const finished = G.finishCombat(state);
  let extra = '';
  if (outcome === 'win') {
    if (id === 'ruin') { state.embers.road = true; state.flags.ruinLooted = true; G.addItem(state, 'runeStone', 1); G.addItem(state, 'oldCoin', 1); extra = '<p>The Road Ember is yours. In the rubble you also find an old shire coin and a rune stone.</p>'; }
    if (id === 'warden') { extra = '<p>The Hollow Warden comes apart like smoke given a purpose. Its lantern falls, empty. Three embers are yours — and the beacon is only a spark away.</p><p class="note">The beacon can be lit from the summit. You can also rest, shop or gather the others first.</p>'; }
    if (id === 'hound') { extra = '<p>The Hollow Hound dissolves into ash and cold air. In the quiet you notice the village lanterns are still dark.</p>'; }
    applyVisualsForState(); writeSave(); refreshHud();
    openPanel({ kicker: 'Victory', title: id === 'warden' ? 'The Warden falls silent' : id === 'ruin' ? 'The ruin lets go' : 'The platform is quiet', closable: false,
      html: `<p>${esc(c.name)} is defeated.</p>${extra}<p>Rewards: ${G.ENCOUNTERS[id].xp} XP and ${G.ENCOUNTERS[id].gold} silver${state.level > before.level ? `. The party reaches level ${state.level}.` : '.'}</p>`,
      actions: [{ label: 'Continue', primary: true, onClick: () => null }] });
  } else if (outcome === 'lose') {
    if (state.stage === 'arrival') state.stage = 'tavern';
    state.flags.pendingWake = false;
    setSpace('inn', INN_SPAWN.x, INN_SPAWN.z, 0, { save: false });
    applyVisualsForState(); writeSave(); refreshHud();
    openPanel({ kicker: 'The night wins this round', title: 'You wake at the Mitchell Inn', closable: false,
      html: `<p>The fight goes dark. You come to in a warm back room with a bandage and a bruise, four silver lighter.</p><p>Maeve has left the kettle on. The road is still out there, and the lanterns are still waiting.</p>`,
      actions: [{ label: 'Rise', primary: true, onClick: () => null }] });
  } else {
    writeSave(); refreshHud();
    openPanel({ kicker: 'Withdrawn', title: 'You break away', closable: false, html: `<p>The Hollow things let you go — or perhaps they were never holding on. You are back on the trail with the fight unfinished.</p>`, actions: [{ label: 'Keep walking', primary: true, onClick: () => null }] });
  }
  return 'keep';
}

// ---------------------------------------------------------------------------------------------
// Story dialogues
// ---------------------------------------------------------------------------------------------
function questAcceptedPanel() {
  const companions = state.party.length ? `With ${state.party.length === 1 ? 'one companion' : state.party.length + ' companions'} already at your side,` : 'The road will be lonelier if you go alone, but there is no rule that says you must.';
  return { kicker: 'The Unlit Lantern', title: 'Three embers, one hill', closable: true,
    html: `<p>Maeve presses a warm poultice and a small pouch of silver into your hand. “Three embers keep the road lit: <b>Hearth</b>, <b>Road</b> and <b>Dawn</b>. The Hollow Warden carried all three up Bald Hill.”</p>
      <p>“Bring them back and light the beacon. The Hollow Cave holds Hearth. The Broken Lantern ruin holds Road. Dawn only ever goes to whoever faces the Warden.”</p>
      <p>${companions}</p>
      <p class="dim">New objectives are in your journal. Recruit help in Geurie; the cave and ruin are on the dark side of Bald Hill.</p>`,
    actions: [
      { label: 'Ask about the people who can help', primary: true, onClick: () => maeveHintsPanel() },
      { label: 'Step out into Geurie', onClick: () => null },
    ] };
}
function maeveHintsPanel() {
  return { kicker: 'Maeve’s advice', title: 'Where to begin', closable: true,
    html: `<p><b>Sister Brindle</b> is at St Matthews on Narragal Street, keeping a wick she cannot light.</p>
      <p><b>Garrick Vale</b> is standing where the platform meets the track, watching the dark the way other people watch weather.</p>
      <p><b>Mira Quickstep</b> is at the table by the fire, losing at dice to herself.</p>
      <p><b>Oren Thale</b> is at the Geurie school with a rubbing from the Broken Lantern ruin.</p>
      <p>The <b>Bald Hill trailhead</b> is west of the village at the reserve edge. The Wayfarer’s Camp is along the lower track, and the Hollow Cave is near the top. The <b>Broken Lantern ruin</b> sits between the camp and the cave.</p>
      <p>Juniper sells poultices, rations and lantern oil from her stall beside the bar. I’d not go up that hill without at least one full ration.</p>`,
    actions: [{ label: 'Back to Maeve', onClick: () => maevePanel() }, { label: 'Close', onClick: () => null }] };
}
function maeveMemoryHtml() {
  const lines = [];
  if (state.roster.includes('brindle')) lines.push(state.choices.brindleMercy === true ? '“Brindle tells me you promised the Hollow dawn. That’s a harder promise than a sword.”' : '“Brindle says you promised to end it, whatever stood in the way. I hope she heard the same thing you meant.”');
  if (state.roster.includes('garrick')) lines.push(state.choices.garrickWeight === true ? '“Garrick says you’ll share the weight. He doesn’t say that about many.”' : '“Garrick says you told him to be the shield. He’s still deciding what that makes you.”');
  if (state.roster.includes('mira')) lines.push(state.choices.miraTab === 'paid' ? '“Mira’s been grinning at the receipt you paid her tab with. Don’t ask me what she’s planning.”' : '“Mira says you owe her a truth. She’ll collect on the road, mark my words.”');
  if (state.roster.includes('oren')) lines.push(state.choices.orenBook === true ? '“Oren tells me you asked him to read the ruin with you. That boy needed to be asked.”' : '“Oren says you wanted a fighter, not a book. He’s still here, so make of that what you will.”');
  return lines.length ? `<p class="dim">She remembers: ${lines.join(' ')}</p>` : '';
}
function maevePanel() {
  if (!state.flags.questGiven) {
    return { kicker: 'Mitchell Inn · common room', title: 'Maeve, keeper of the inn', closable: true,
      html: `<p>The inn is warm in the way a held breath is warm. Maeve looks up from a wick she is trimming and sees the lantern at your belt.</p>
        <p class="quote">“So the road sent someone after all. Three embers keep the Lantern Road lit — Hearth, Road and Dawn. Last night the Hollow Warden took all three up Bald Hill. Without them the beacon is cold and the road forgets its way.”</p>
        <p>She sets down the wick. “I can’t climb that hill. You can. Will you go?”</p>`,
      actions: [
        { label: 'What is the Hollow Warden?', onClick: () => maeveWardenInfo() },
        { label: 'I’ll light the road.', primary: true, onClick: () => { G.giveQuest(state); state.flags.lanternObtained = true; state.lanternCharges = Math.max(1, state.lanternCharges); writeSave(); refreshHud(); if (input.touch === false) return questAcceptedPanel(); return questAcceptedPanel(); } },
        { label: 'Not tonight.', onClick: () => null },
      ] };
  }
  if (state.flags.beaconLit) {
    return { kicker: 'Mitchell Inn · common room', title: 'The road is lit', closable: true,
      html: `<p>Maeve has stopped wiping the same clean glass. “They saw it from the showground,” she says. “The whole village.”</p>${maeveMemoryHtml()}<p>She tips her head toward the door. “Go on. The night’s yours.”</p>`,
      actions: [{ label: 'Close', onClick: () => null }] };
  }
  const lead = state.stage === 'beacon' ? '“The hill’s gone quiet,” Maeve says. “That’ll be you, then. Light the beacon before the night changes its mind.”' : state.flags.questGiven ? '“You’re still standing. That’s a start. The hill hasn’t finished with you yet.”' : '';
  return { kicker: 'Mitchell Inn · common room', title: 'Maeve, keeper of the inn', closable: true,
    html: `<p>${lead}</p>${maeveMemoryHtml()}<p class="dim">Current party: ${state.party.length ? state.party.map((id) => G.COMPANIONS[id].short).join(', ') : 'you, alone'}. Hearth ember: ${state.embers.hearth ? 'recovered' : 'out there'}. Road ember: ${state.embers.road ? 'recovered' : 'out there'}.</p>`,
    actions: [
      { label: 'Where should I look?', onClick: () => maeveHintsPanel() },
      { label: 'What is the Hollow Warden?', onClick: () => maeveWardenInfo() },
      { label: 'Back to the road', onClick: () => null },
    ] };
}
function maeveWardenInfo() {
  return { kicker: 'Old stories', title: 'The Hollow Warden', closable: true,
    html: `<p class="quote">“It’s not a ghost, and it’s not quite a man. The old lamplighters used to say a road remembers every promise made on it. The Hollow Warden is what’s left when the promises stop being kept.”</p>
      <p>“It took the embers because it could. I don’t know if it wants to put the road out, or just to be asked why it should burn. If you get a chance to offer it something other than a fight — Brindle would tell you to take it.”</p>`,
    actions: [{ label: 'Back', onClick: () => maevePanel() }] };
}
function acceptQuest() { G.giveQuest(state); state.flags.lanternObtained = true; state.lanternCharges = Math.max(1, state.lanternCharges); writeSave(); refreshHud(); return questAcceptedPanel(); }

function shopPanel() {
  const items = G.SHOP.map((it) => {
    const owned = it.unique && state.flags.charm;
    const p = it.id === 'lampOil' ? ` · lantern charges ${state.lanternCharges}` : '';
    return `<div class="item"><span>${SHOP_ICON[it.id] || '✦'} <b>${esc(it.name)}</b><small>${esc(it.desc)}${p}</small></span><span>${owned ? 'owned' : it.price + ' silver'}</span></div>`;
  }).join('');
  const actions = G.SHOP.map((it) => ({ label: `${SHOP_ICON[it.id] || '✦'} ${it.name} — ${it.price} silver${(it.unique && state.flags.charm) ? ' (owned)' : ''}`, disabled: state.gold < it.price || (it.unique && state.flags.charm), onClick: () => { const r = G.buyItem(state, it.id); if (!r.ok) toast(r.message); else { toast(r.message); writeSave(); refreshHud(); } return shopPanel(); } }));
  actions.push({ label: 'Leave the stall', primary: true, onClick: () => null });
  return { kicker: 'Mitchell Inn · beside the fire', title: 'Juniper’s lantern stall', closable: true,
    html: `<p>Juniper has arranged her wares on a clean cloth as though the end of the road began at a market stall. “You’ll want <b>rations</b> before the hill,” she says. “And something to stop the bleeding.”</p><p class="dim">You have ${state.gold} silver.</p>${items}`,
    actions };
}

function miraPanel() {
  if (!state.flags.questGiven) return { kicker: 'Mitchell Inn · common room', title: 'Mira Quickstep', closable: true, html: `<p>“You’ve the look of someone about to do something foolish,” Mira says without looking up from her dice. “Come back when there’s a reason. I only offer my bad ideas to a paying audience.”</p>`, actions: [{ label: 'Leave her to the dice', onClick: () => null }] };
  if (state.roster.includes('mira')) return { kicker: 'Mitchell Inn', title: 'Mira Quickstep', closable: true, html: `<p>“Still here. Still faster than you. Still deciding whether that’s a compliment.”</p>`, actions: [{ label: 'Close', onClick: () => null }] };
  return { kicker: 'Mitchell Inn · common room', title: 'Mira Quickstep', closable: true,
    html: `<p>Mira scoops her dice into one hand and looks at the lantern on your belt. “A lantern road, a hollow hill and a ghost with a grudge. You’ll want someone who can see the footing before you put your boot on it.”</p><p>“My tab’s eight silver. Or I’ll take a truth, to be named later.”</p>`,
    actions: [
      { label: 'Pay her tab — 8 silver', disabled: state.gold < 8, primary: true, onClick: () => { if (state.gold < 8) return; state.gold -= 8; G.remember(state, 'miraTab', 'Mira remembers you paid her tab', 'paid'); recruitCompanion('mira'); return joinedPanel('mira', '“Well,” Mira says, tucking the coins away. “Now I’m invested. Literally.”'); } },
      { label: 'Owe her a truth', onClick: () => { G.remember(state, 'miraTab', 'Mira remembers you owe her a truth', 'owed'); recruitCompanion('mira'); return joinedPanel('mira', '“One truth, to be named later,” Mira says. “I’ll know it when I hear it.”'); } },
      { label: 'Another time', onClick: () => null },
    ] };
}
function brindlePanel() {
  if (!state.flags.questGiven) return { kicker: 'St Matthews', title: 'Sister Brindle', closable: true, html: `<p>Sister Brindle is trimming a wick that will not catch. “Maeve at the inn will know what the road wants,” she says. “I’ll be here when it asks.”</p>`, actions: [{ label: 'Leave her to the wick', onClick: () => null }] };
  if (state.roster.includes('brindle')) return { kicker: 'St Matthews', title: 'Sister Brindle', closable: true, html: `<p>“I’m here,” Brindle says. “That is usually the first thing someone needs.”</p>`, actions: [{ label: 'Close', onClick: () => null }] };
  return { kicker: 'St Matthews · Narragal Street', title: 'Sister Brindle', closable: true,
    html: `<p>Sister Brindle is trimming a wick that will not catch. She looks at the lantern at your belt, then at you.</p><p class="quote">“You’re going up Bald Hill. You’ll meet people there who were people once. When it comes to the Hollow — what will you offer them?”</p>`,
    actions: [
      { label: 'Dawn, if they’ll take it.', primary: true, onClick: () => { G.remember(state, 'brindleMercy', 'Brindle remembers your promise about the Hollow', true); recruitCompanion('brindle'); return joinedPanel('brindle', '“Then I’ll walk with you,” Brindle says, and sets down the dead wick. “Not to make your choice for you. To remind you it was a choice.”'); } },
      { label: 'An end to it, whatever stands in the way.', onClick: () => { G.remember(state, 'brindleMercy', 'Brindle remembers your promise about the Hollow', false); recruitCompanion('brindle'); return joinedPanel('brindle', 'Brindle is quiet for a moment. “I’ll come,” she says at last. “And I’ll keep asking what else we could have made of it.”'); } },
      { label: 'Let me think.', onClick: () => null },
    ] };
}
function garrickPanel() {
  if (!state.flags.questGiven) return { kicker: 'Geurie Station', title: 'Garrick Vale', closable: true, html: `<p>“Need something?” Garrick says. “Ask Maeve at the inn before you ask me. She knows what the hill wants.”</p>`, actions: [{ label: 'Leave him watching the track', onClick: () => null }] };
  if (state.roster.includes('garrick')) return { kicker: 'Geurie Station', title: 'Garrick Vale', closable: true, html: `<p>“Still here,” Garrick says. “Point me at the thing that needs standing in front of.”</p>`, actions: [{ label: 'Close', onClick: () => null }] };
  return { kicker: 'Geurie Station', title: 'Garrick Vale', closable: true,
    html: `<p>Garrick Vale stands where the platform meets the track, shield strapped across his back.</p><p class="quote">“You want a shield on that hill. Fine. Tell me what you expect me to stand in front of.”</p>`,
    actions: [
      { label: 'We share the weight.', primary: true, onClick: () => { G.remember(state, 'garrickWeight', 'Garrick remembers that you promised to share the weight', true); recruitCompanion('garrick'); return joinedPanel('garrick', 'Garrick nods once. “Then I’ll stand beside you, not in front. If I see a reason to move, I’ll say so.”'); } },
      { label: 'Whatever comes. I’ll be behind you.', onClick: () => { G.remember(state, 'garrickWeight', 'Garrick remembers that you called him your shield', false); recruitCompanion('garrick'); return joinedPanel('garrick', '“That’s a job,” Garrick says. “I’ve had worse. I’ll come.”'); } },
      { label: 'Not yet.', onClick: () => null },
    ] };
}
function orenPanel() {
  if (!state.flags.questGiven) return { kicker: 'Geurie Public School', title: 'Oren Thale', closable: true, html: `<p>Oren Thale has covered a school desk in careful chalk rubbings. “The lantern on your belt suggests you’ve been sent by the road,” he says. “Maeve will explain. I’ll be here.”</p>`, actions: [{ label: 'Leave him to the chalk', onClick: () => null }] };
  if (state.roster.includes('oren')) return { kicker: 'Geurie Public School', title: 'Oren Thale', closable: true, html: `<p>“I have three thoughts,” Oren says. “One is that we should keep moving. The other two can wait.”</p>`, actions: [{ label: 'Close', onClick: () => null }] };
  return { kicker: 'Geurie Public School', title: 'Oren Thale', closable: true,
    html: `<p>Oren has chalked a copy of the Broken Lantern’s rune-lock across a school desk. “This is a fragment of the outer ward,” he says. “It’s a question, not a lock. I can come, if you’ll have a second pair of eyes.”</p>`,
    actions: [
      { label: 'Read it with me.', primary: true, onClick: () => { G.remember(state, 'orenBook', 'Oren remembers that you asked him to read the ruin with you', true); recruitCompanion('oren'); return joinedPanel('oren', '“Good,” Oren says, gathering the rubbings. “I have been waiting for someone to ask a better question.”'); } },
      { label: 'I need a fighter more than a book.', onClick: () => { G.remember(state, 'orenBook', 'Oren remembers that you wanted a fighter, not a book', false); recruitCompanion('oren'); return joinedPanel('oren', 'Oren’s mouth tightens. “Then you’ll need both,” he says, and takes up the rubbings anyway.'); } },
      { label: 'Not yet.', onClick: () => null },
    ] };
}
function joinedPanel(id, line) {
  const active = state.party.includes(id);
  return { kicker: active ? 'A companion joins' : 'A companion joins the roster', title: `${G.COMPANIONS[id].name} joins the road`, closable: true,
    html: `<p class="quote">${esc(line)}</p><p><b>${esc(G.COMPANIONS[id].role)}.</b> ${esc(G.COMPANIONS[id].blurb)}</p><p class="dim">${esc(G.COMPANIONS[id].bio)}</p>${active ? '' : `<p class="note">The active party already has three companions. ${esc(G.COMPANIONS[id].short)} joins the roster and waits in reserve; open the Party panel to swap them in.</p>`}`,
    actions: [{ label: 'Welcome to the road', primary: true, onClick: () => null }, { label: 'Check the party', onClick: () => partyPanel() }] };
}
function companionQuote(id) {
  if (id === 'brindle') return state.choices.brindleMercy === true ? '“You promised them dawn. I’m holding you to the gentler half of that.”' : state.choices.brindleMercy === false ? '“I haven’t forgotten what you said you would do to the Hollow.”' : '“I can listen. I cannot promise wisdom tonight.”';
  if (id === 'garrick') return state.choices.garrickWeight === true ? '“We share the weight. I haven’t forgotten.”' : state.choices.garrickWeight === false ? '“You told me to be the shield. I’m still deciding what that makes you.”' : '“Say what you need. I’ll tell you if it’s a bad idea.”';
  if (id === 'mira') return state.choices.miraTab === 'paid' ? '“You paid my tab. I remember exactly how much.”' : state.choices.miraTab === 'owed' ? '“One truth, still owed. I’m keeping the ledger.”' : '“You need a route, a lie spotted, or an opinion you’ll ignore?”';
  return state.choices.orenBook === true ? '“You asked me to read it with you. That is why I am still here.”' : state.choices.orenBook === false ? '“You said you needed a fighter. I stayed to prove the difference.”' : '“I have three answers. You have not asked anything yet.”';
}

// ---------------------------------------------------------------------------------------------
// Menus
// ---------------------------------------------------------------------------------------------
function partyPanel() {
  const rows = G.COMPANION_ORDER.map((id) => {
    const c = G.COMPANIONS[id], active = state.party.includes(id), recruited = state.roster.includes(id), cp = state.companions[id];
    if (active) return `<div class="item"><span><b>${esc(c.name)}</b> · ${esc(c.role)} <small>${esc(companionQuote(id))}</small><small>Active · HP ${cp.hp}/${cp.maxHp} · AC ${cp.ac}</small></span>${barHtml(cp.hp, cp.maxHp)}</div>`;
    if (recruited) return `<div class="item"><span><b>${esc(c.name)}</b> · ${esc(c.role)}<small>Waiting in reserve at the Mitchell Inn. You can bring them back into the active party when a slot is free.</small><small>${esc(c.blurb)}</small></span><span class="dim">reserve</span></div>`;
    return `<div class="item"><span><b>${esc(c.name)}</b> · ${esc(c.role)}<small>Find them at ${esc(c.where)}.</small><small>${esc(c.blurb)}</small></span><span class="dim">not yet joined</span></div>`;
  }).join('');
  const talk = G.COMPANION_ORDER.filter((id) => state.party.includes(id)).map((id) => ({ label: `Talk to ${G.COMPANIONS[id].short}`, onClick: () => companionTalkPanel(id) }));
  const leave = G.COMPANION_ORDER.filter((id) => state.party.includes(id)).map((id) => ({ label: `Leave ${G.COMPANIONS[id].short} in reserve`, onClick: () => { G.deactivateCompanion(state, id); applyVisualsForState(); snapFollowers(); writeSave(); refreshHud(); return partyPanel(); } }));
  const bring = G.COMPANION_ORDER.filter((id) => state.roster.includes(id) && !state.party.includes(id)).map((id) => ({ label: `Bring ${G.COMPANIONS[id].short} into the party`, disabled: state.party.length >= G.ACTIVE_PARTY_LIMIT, onClick: () => { const r = G.activateCompanion(state, id); if (!r.ok) { toast(r.message); return partyPanel(); } ensureFollower(id); applyVisualsForState(); snapFollowers(); writeSave(); refreshHud(); return partyPanel(); } }));
  return { kicker: 'The four who may walk with you', title: 'Your party', closable: true,
    html: `<p class="lead">You lead. ${state.party.length} of ${G.ACTIVE_PARTY_LIMIT} active companion places are filled.${state.roster.length ? ` ${state.roster.length} companion${state.roster.length > 1 ? 's' : ''} recruited in total.` : ' Brindle, Garrick, Mira and Oren can each be recruited in Geurie.'}</p><p class="dim">Lantern Road canon: the player plus three active companions. A fourth recruit waits in reserve and can be swapped in whenever a slot is free. Recruited companions are not on the trail while in reserve.</p>${rows}`,
    actions: [...talk, ...leave, ...bring, { label: 'Close', primary: true, onClick: () => null }] };
}
function companionTalkPanel(id) {
  const c = G.COMPANIONS[id];
  return { kicker: 'On the road', title: c.name, closable: true,
    html: `<p class="quote">${esc(companionQuote(id))}</p><p><b>${esc(c.role)}.</b> ${esc(c.blurb)}</p><p class="dim">${esc(c.bio)}</p>`,
    actions: [{ label: 'Back to party', primary: true, onClick: () => partyPanel() }, { label: 'Close', onClick: () => null }] };
}
function journalPanel() {
  const objectives = G.questProgress(state), embers = [['🔥', 'Hearth', state.embers.hearth], ['🛣', 'Road', state.embers.road], ['🌅', 'Dawn', state.embers.dawn]];
  const inv = Object.entries(state.inventory).filter(([, n]) => n > 0).map(([id, n]) => `<li>${SHOP_ICON[id] || '✦'} ${esc(G.ITEMS[id]?.name || id)} × ${n}</li>`).join('') || '<li>Nothing yet.</li>';
  const memories = state.memory.length ? state.memory.map((m) => `<li>${esc(m.label)}: ${m.value === true ? 'yes' : m.value === false ? 'no' : esc(String(m.value))}</li>`).join('') : '<li>No promises made yet.</li>';
  return { kicker: 'The Unlit Lantern', title: 'Journal', closable: true, wide: true,
    html: `<div class="item"><span><b>Party</b><small>${state.party.length} of ${G.ACTIVE_PARTY_LIMIT} active companions${state.roster.length > state.party.length ? ` · ${state.roster.length - state.party.length} in reserve` : ''}</small></span><span>${state.gold} silver · level ${state.level}</span></div>
      <h3 style="margin:14px 0 4px;font-family:Georgia,serif">The road</h3><ul>${objectives.map((o) => `<li>${o.kind === 'done' ? '✓' : '◇'} ${esc(o.text)}</li>`).join('') || '<li>The road is at rest.</li>'}</ul>
      <p>${embers.map(([i, n, v]) => `${i} ${n}: ${v ? '<b>recovered</b>' : 'missing'}`).join(' · ')}</p>
      <h3 style="margin:14px 0 4px;font-family:Georgia,serif">Bag</h3><ul>${inv}</ul>
      <p class="dim">Lantern charges: ${state.lanternCharges} · Camped: ${state.flags.camped ? 'yes' : 'no'} · Hound: ${state.flags.houndDefeated ? 'defeated' : 'unresolved'}</p>
      <h3 style="margin:14px 0 4px;font-family:Georgia,serif">People remember</h3><ul>${memories}</ul>
      <p class="note">A fictional Lantern Road story set in real Geurie and Bald Hill Reserve. Geography © OpenStreetMap contributors (ODbL), Microsoft building footprints, SRTM elevation. No private homes or people are identified.</p>`,
    actions: [{ label: 'Save now', primary: true, onClick: () => { saveNow(); return journalPanel(); } }, { label: 'Party', onClick: () => partyPanel() }, { label: 'Close', onClick: () => null }] };
}

// ---------------------------------------------------------------------------------------------
// Interactions on landmarks, the trail and interiors
// ---------------------------------------------------------------------------------------------
function enterInn() { setSpace('inn', INN_SPAWN.x, INN_SPAWN.z, 0, { save: true }); toast('The common room smells of woodsmoke and fresh bread.'); }
function exitInn() { const o = spotState.innOut; setSpace('world', o.x, o.z, playerYawOut(o.out), { save: true }); toast('You step back out into the evening.'); }
function enterCave() { setSpace('cave', CAVE_SPAWN.x, CAVE_SPAWN.z, 0, { save: true }); if (!state.flags.caveEntered) { state.flags.caveEntered = true; writeSave(); toast('The air turns cold and mineral. Somewhere ahead, something glows.'); } }
function exitCave() { setSpace('world', SITES.cave.x + 1.2, SITES.cave.z + 7.5, Math.PI, { save: true }); }
function trailheadPanel() {
  return { kicker: 'Bald Hill Reserve', title: 'The trail into the trees', closable: true,
    html: `<p>An old track leaves the edge of Geurie and climbs into box gum and stringybark. A sign says <b>Bald Hill Reserve</b>.</p>
      <p class="dim">The reserve is real: bushland, walking tracks, a lookout and cross-country mountain-bike trails. The upper Lantern Road path, the ruin, the cave and the beacon are fictional parts of this game. The ridge ahead is real SRTM terrain.</p>
      ${state.flags.questGiven ? '<p>Maeve’s directions hold: the Wayfarer’s Camp is up the lower track, the Hollow Cave is higher and to the west, and the beacon waits at the summit.</p>' : '<p class="dim">Maeve at the Mitchell Inn may know why the lanterns are out.</p>'}`,
    actions: [{ label: 'Follow the trail', primary: true, onClick: () => null }] };
}
function campPanel() {
  const quotes = state.party.map((id) => `<p class="dim">${esc(G.COMPANIONS[id].short)}: ${esc(companionQuote(id))}</p>`).join('');
  return { kicker: 'Bald Hill · lower track', title: 'Wayfarer’s Camp', closable: true,
    html: `<p>A canvas tent leans against the dark. The fire ring still holds a little warmth. Someone before you left dry wood under the fly.</p>${quotes}<p class="dim">Rations: ${state.inventory.ration || 0}. Resting uses one and restores the whole party.</p>`,
    actions: [
      { label: 'Rest by the fire (uses 1 ration)', primary: true, disabled: (state.inventory.ration || 0) < 1, onClick: () => { const r = G.restAtCamp(state); if (!r.ok) { toast(r.message); return campPanel(); } writeSave(); refreshHud(); return restPanel(); } },
      { label: 'Keep watch and move on', onClick: () => null },
    ] };
}
function restPanel() {
  return { kicker: 'Wayfarer’s Camp', title: 'The fire burns low', closable: true,
    html: `<p>You wake with the taste of woodsmoke and the ache gone out of your shoulders. The party is whole again.</p>${state.party.map((id) => `<p class="dim">${esc(G.COMPANIONS[id].short)}: ${esc(companionQuote(id))}</p>`).join('')}<p class="note">Health restored. Time passed: two hours. The Hearth, Road and Dawn embers are still wherever they were.</p>`,
    actions: [{ label: 'Back to the trail', primary: true, onClick: () => null }] };
}
function ruinPanel() {
  if (!state.flags.questGiven) return { kicker: 'The Broken Lantern ruin', title: 'A door with no key', closable: true, html: `<p>Four standing stones hold up nothing but sky. A rune-lock glows faintly in the dust. You feel you should know why you came here before you touch it.</p><p class="dim">Maeve at the Mitchell Inn might know.</p>`, actions: [{ label: 'Step back', onClick: () => null }] };
  if (state.flags.ruinLooted) return { kicker: 'The Broken Lantern ruin', title: 'Only dust and runes', closable: true, html: `<p>The plinth is empty, the ward broken. Whatever the ruin was guarding, it has let go.</p>`, actions: [{ label: 'Move on', onClick: () => null }] };
  if (state.flags.ruinWon && !state.flags.ruinLooted) { state.embers.road = true; state.flags.ruinLooted = true; G.addItem(state, 'runeStone', 1); G.addItem(state, 'oldCoin', 1); }
  if (state.flags.ruinLooted) return ruinPanel();
  return { kicker: 'The Broken Lantern ruin · fiction', title: 'Runes in the dust', closable: true,
    html: `<p>The pillars are older than the village below. Between them, a plinth holds a single ember the colour of a struck match: the <b>Road Ember</b>.</p>
      <p>A ward circles the plinth. Understand it and the fight to come will go cleaner. Break it by force and the ward will wake the things that keep it.</p>
      ${state.flags.ruinRead ? '<p class="note">You have already read the rune-lock. Your next attack in this fight has +2.</p>' : ''}`,
    actions: [
      { label: 'Study the rune-lock — Arcana DC 12', primary: !state.flags.ruinRead, onClick: () => ruinCheck('arcana') },
      { label: 'Tie the rope and haul — Athletics DC 13', disabled: !(state.inventory.rope > 0), onClick: () => ruinCheck('athletics', true) },
      { label: 'Take the Road Ember by force', onClick: () => { closePanel(); beginEncounter('ruin'); return 'keep'; } },
      { label: 'Not yet', onClick: () => null },
    ] };
}
function ruinCheck(skill, useRope = false) {
  let advantage = G.skillAdvantage(state, skill);
  if (useRope) { if (G.removeItem(state, 'rope', 1)) { advantage = true; } }
  const result = G.skillCheck(state, skill, skill === 'arcana' ? 12 : 13, Math.random, { advantage });
  if (result.success) { state.flags.ruinRead = true; writeSave(); refreshHud(); }
  const label = G.SKILLS[skill].name;
  return { kicker: 'The Broken Lantern ruin', title: result.success ? 'The ward opens' : 'The ward holds', closable: true,
    html: `<p><b>${label} check:</b> d20 ${result.roll}${result.advantage ? ' with advantage' : ''} ${result.mod >= 0 ? '+' : ''}${result.mod} = <b>${result.total}</b> against DC ${result.dc} — <b>${result.success ? 'success' : 'failure'}</b>.</p>
      ${result.success ? (skill === 'arcana' ? '<p>The ward is a question, not a lock. You answer it, and the rune-light turns from warning to welcome. You know exactly where the wardens will strike first.</p><p class="note">Your next attack in the ruin fight has +2.</p>' : '<p>The rope holds. The plinth shifts, and the ward’s pattern breaks along a seam. You will get the first clean strike.</p>') : '<p>The runes flare and your answer falls flat. The ward is still there. The embers are still waiting.</p>'}<p>Taking the ember will wake the wardens either way.</p>`,
    actions: [
      { label: 'Take the Road Ember', primary: true, onClick: () => { closePanel(); beginEncounter('ruin'); return 'keep'; } },
      { label: 'Try the other approach', onClick: () => ruinPanel() },
    ] };
}
function caveEntryPanel() {
  if (!state.flags.questGiven) return { kicker: 'The Hollow Cave', title: 'A cold breath', closable: true, html: `<p>The cave mouth is dark and patient. You have no reason to go in yet.</p><p class="dim">Maeve at the Mitchell Inn might know.</p>`, actions: [{ label: 'Step back', onClick: () => null }] };
  return { kicker: 'The Hollow Cave · fiction', title: 'Go in?', closable: true, html: `<p>The trail ends at a split in the rock. Cold air breathes out, carrying the smell of struck flint. The Hearth Ember is in there — Maeve was certain.</p>`, actions: [{ label: 'Enter the cave', primary: true, onClick: () => { enterCave(); return null; } }, { label: 'Not yet', onClick: () => null }] };
}
function altarPanel() {
  if (state.embers.hearth) return { kicker: 'The Hollow Cave', title: 'The quiet altar', closable: true, html: `<p>The stone hand is empty now. Its ward has gone still, and the cave seems a fraction warmer for it.</p>`, actions: [{ label: 'Step away', onClick: () => null }] };
  return { kicker: 'The Hollow Cave', title: 'The ember altar', closable: true,
    html: `<p>A stone hand rises from the cave floor, palm up. The <b>Hearth Ember</b> burns there without smoke. The air around it hums with a simple riddle:</p>
      <p class="quote">“Feed me and I live. Give me drink and I die. What am I?”</p>
      <p class="dim">You could answer it, study the ward, or simply close your hand around it and take the burn.</p>`,
    actions: [
      { label: 'Answer: fire', primary: true, onClick: () => takeHearth(false) },
      { label: 'Study the ward — Arcana DC 11', onClick: () => altarCheck() },
      { label: 'Take it by force', onClick: () => takeHearth(true) },
      { label: 'Step away', onClick: () => null },
    ] };
}
function altarCheck() {
  const result = G.skillCheck(state, 'arcana', 11, Math.random);
  if (result.success) { return { kicker: 'The Hollow Cave', title: 'The ward is a riddle', closable: true, html: `<p><b>Arcana check:</b> d20 ${result.roll} ${result.mod >= 0 ? '+' : ''}${result.mod} = <b>${result.total}</b> against DC 11 — <b>success</b>.</p><p>“Fire,” you say, and the stone hand opens. The Hearth Ember drops into your lantern without burning you.</p>`, actions: [{ label: 'Take the Hearth Ember', primary: true, onClick: () => takeHearth(false) }] }; }
  return { kicker: 'The Hollow Cave', title: 'The ward stays closed', closable: true, html: `<p><b>Arcana check:</b> d20 ${result.roll} ${result.mod >= 0 ? '+' : ''}${result.mod} = <b>${result.total}</b> against DC 11 — <b>failure</b>.</p><p>The fire in the stone flares, and you snatch your hand back. The ember is still there. It always was going to burn a little.</p>`, actions: [{ label: 'Take the Hearth Ember anyway', primary: true, onClick: () => takeHearth(true) }, { label: 'Leave it', onClick: () => null }] };
}
function takeHearth(burn) {
  state.embers.hearth = true; state.flags.caveLooted = true;
  if (burn) { state.hp = Math.max(1, state.hp - 3); G.addLog(state, 'The Hearth Ember burns your palm; 3 HP lost.'); }
  else { state.lanternCharges++; G.addLog(state, 'The Hearth Ember settles into your lantern; one lantern charge granted.'); }
  G.addLog(state, 'Hearth Ember recovered.');
  writeSave(); refreshHud(); applyVisualsForState();
  return { kicker: 'The Hollow Cave', title: 'The Hearth Ember is yours', closable: true, html: `<p>The ember is warmer than a stone has any right to be. It settles in your lantern like a second heart.</p>${burn ? '<p class="dim">The burn still stings. You lose 3 HP.</p>' : '<p class="dim">The ember leaves a clean spark behind. Your lantern holds one extra charge.</p>'}<p class="note">Hearth Ember recovered. The Road Ember waits in the Broken Lantern ruin. Dawn belongs to the Hollow Warden at the summit.</p>`, actions: [{ label: 'Continue', primary: true, onClick: () => null }] };
}
function chestPanel() {
  if (state.flags.caveChest) return { kicker: 'The Hollow Cave', title: 'The opened chest', closable: true, html: `<p>Nothing but dust and a bent hinge. The cave keeps its remaining secrets to itself.</p>`, actions: [{ label: 'Step away', onClick: () => null }] };
  return { kicker: 'The Hollow Cave', title: 'The old chest', closable: true, html: `<p>A sea-chest of dark, swollen wood sits against the cave wall. The lock is old, but it was never a very good lock.</p>`, actions: [
    { label: 'Steady the lock and open it — Acrobatics DC 12', primary: true, onClick: () => chestCheck() },
    { label: 'Leave it', onClick: () => null },
  ] };
}
function chestCheck() {
  const result = G.skillCheck(state, 'acrobatics', 12, Math.random);
  state.flags.caveChest = true; let got = 6; G.addItem(state, 'lampOil', 1); G.addItem(state, 'poultice', 1);
  if (result.success) { got += 4; } else { G.addItem(state, 'oldCoin', 1); }
  if (!result.success) state.hp = Math.max(1, state.hp - 2);
  state.gold += got; writeSave(); refreshHud();
  return { kicker: 'The Hollow Cave', title: result.success ? 'The lock gives quietly' : 'The lock gives — loudly', closable: true,
    html: `<p><b>Acrobatics check:</b> d20 ${result.roll} ${result.mod >= 0 ? '+' : ''}${result.mod} = <b>${result.total}</b> against DC 12 — <b>${result.success ? 'success' : 'failure'}</b>.</p>${result.success ? '<p>The lid lifts on a clean hinge. Inside: a flask of lantern oil, a sealed poultice and a handful of silver.</p>' : '<p>The lid bursts open in a puff of old grit, and you crack your wrist against the edge. You find a flask of oil, a poultice and a few coins.</p><p class="dim">You lose 2 HP.</p>'}<p class="dim">Found: ${got} silver, 1 lamp oil, 1 poultice${result.success ? '' : ', 1 old coin'}.</p>`,
    actions: [{ label: 'Take what is useful', primary: true, onClick: () => null }] };
}

function summitPanel() {
  if (state.flags.beaconLit) { const ending = state.ending || G.endingFor(state); return endingPanelData(ending, true); }
  if (state.flags.wardenDefeated) {
    if (!state.embers.hearth || !state.embers.road || !state.embers.dawn) return { kicker: 'Bald Hill beacon', title: 'Three embers are needed', closable: true, html: `<p>The Warden is gone, but the beacon’s bowl is still cold. You are missing one of the three embers.</p>`, actions: [{ label: 'Step back', onClick: () => null }] };
    return { kicker: 'Bald Hill beacon', title: 'The beacon waits', closable: true, html: `<p>The beacon’s bowl is dark. Hearth, Road and Dawn are warm at your belt. One spark will finish it.</p><p class="dim">After you light the beacon, the story reaches its ending. You can keep walking the region afterwards.</p>`, actions: [
      { label: 'Light the beacon', primary: true, onClick: () => { const r = G.lightBeacon(state); if (!r.ok) { toast(r.message); return summitPanel(); } applyVisualsForState(); writeSave(); refreshHud(); return endingPanelData(r.ending, false); } },
      { label: 'Not yet', onClick: () => null },
    ] };
  }
  if (!state.flags.questGiven) return { kicker: 'Bald Hill summit', title: 'A figure at the beacon', closable: true, html: `<p>A tall, lantern-bearing figure stands at the summit, watching Geurie. You feel underdressed for whatever conversation is about to happen.</p><p class="dim">Maeve at the Mitchell Inn might know who it is.</p>`, actions: [{ label: 'Step back', onClick: () => null }] };
  if (!state.embers.hearth || !state.embers.road) return { kicker: 'Bald Hill summit', title: 'The Hollow Warden', closable: true, html: `<p class="quote">“You came early,” the Warden says, in a voice like wind through a broken window. “And empty-handed. The beacon does not wake for half a lantern.”</p><p>A cold weight settles on the path. Hearth and Road must be found before the Warden will treat with you.</p>`, actions: [{ label: 'Step back', onClick: () => null }] };
  if (state.party.length < 2) return { kicker: 'Bald Hill summit', title: 'The Hollow Warden', closable: true, html: `<p class="quote">“You came alone?” The Warden’s lantern holds no flame. “Or nearly. I have watched a great many lonely people climb this hill. Most of them are still here.”</p><p>The air thickens. You do not think you can face the Warden without at least two companions at your side.</p><p class="dim">Return when more of Geurie walks with you: Brindle, Garrick, Mira and Oren each have their own reasons to climb.</p>`, actions: [{ label: 'Step back', onClick: () => null }] };
  return { kicker: 'Bald Hill summit', title: 'The Hollow Warden', closable: true,
    html: `<p class="lead">The Warden stands at the beacon with a lantern that gives no light. Its hood turns toward you.</p><p class="quote">“You came to light a road that was never yours,” it says. “Why should the hill listen?”</p>`,
    actions: [
      { label: 'I lit it for the people who walk it.', primary: true, onClick: () => { G.addLog(state, 'You answered the Hollow Warden: the road is for the people who walk it.'); closePanel(); beginEncounter('warden'); return 'keep'; } },
      { label: 'Because someone has to.', onClick: () => { G.addLog(state, 'You answered the Hollow Warden: because someone has to.'); closePanel(); beginEncounter('warden'); return 'keep'; } },
      { label: 'Step aside.', onClick: () => null },
    ] };
}
function endingPanelData(ending, alreadyLit) {
  return { kicker: alreadyLit ? 'The Lantern Road' : 'Ending', title: ending.title, closable: true, wide: true,
    html: `<p class="lead">${esc(ending.rank)} · level ${ending.stats.level} · ${ending.stats.gold} silver · ${ending.stats.embers}/3 embers</p>${ending.paragraphs.map((p) => `<p>${esc(p)}</p>`).join('')}<p class="note">${alreadyLit ? 'The road is already lit. You can keep walking Geurie and Bald Hill, or start a new story from the title screen (reload the page).' : 'The story is complete. You can keep walking the region, or start a new story from the title screen after reloading.'}</p><p class="dim">Party: ${ending.party.length ? ending.party.map((id) => G.COMPANIONS[id].name).join(', ') : 'you alone'}. Choices: ${ending.choices.mercy ? 'promised the Hollow dawn' : 'promised to end it'} · ${ending.choices.weight ? 'shared the weight' : 'named Garrick the shield'} · ${ending.choices.tab === 'paid' ? 'paid Mira’s tab' : 'owed Mira a truth'} · ${ending.choices.book ? 'read the ruin with Oren' : 'asked Oren for a fighter'}.</p>`,
    actions: [{ label: alreadyLit ? 'Walk the road again' : 'Return to the evening', primary: true, onClick: () => null }, { label: 'Journal', onClick: () => journalPanel() }] };
}
function openEndingPanel(ending, alreadyLit = false) { openPanel(endingPanelData(ending, alreadyLit)); }

// ---------------------------------------------------------------------------------------------
// Input + interaction dispatch
// ---------------------------------------------------------------------------------------------
function activeHotspots() { return space === 'world' ? worldHotspots : space === 'inn' ? innHotspots : caveHotspots; }
function findNearestHotspot() {
  let best = null, bd = Infinity;
  for (const h of activeHotspots()) {
    if (h.enabled && !h.enabled()) continue;
    const d = Math.hypot(player.pos.x - h.x, player.pos.z - h.z); if (d <= h.r + 0.35 && d < bd) { bd = d; best = h; }
  }
  return best;
}
function updatePrompt() {
  if (!gameStarted || panelOpen || state.combat) { hidePrompt(); return; }
  const h = findNearestHotspot(); nearHotspot = h;
  if (!h) { $('prompt').hidden = true; return; }
  $('prompt').hidden = false; $('prompt').querySelector('kbd').textContent = TOUCH ? '✋' : 'E'; $('prompt-text').textContent = (h.getLabel ? h.getLabel() : h.label);
}
function interact() {
  if (!nearHotspot) return; const h = nearHotspot; const handler = handlers[h.handlerId]; if (!handler) return; input.consume('use'); handler(h);
}

const handlers = {
  'enter-inn': () => enterInn(), 'exit-inn': () => exitInn(), 'enter-cave': () => { if (!state.flags.questGiven) { openPanel(caveEntryPanel()); return; } if (state.embers.hearth && state.flags.caveChest) { openPanel({ kicker: 'The Hollow Cave', title: 'The Hollow Cave', closable: true, html: `<p>The cave has given up what it means to give. Cold air moves in the dark.</p>`, actions: [{ label: 'Enter', primary: true, onClick: () => { enterCave(); return null; } }, { label: 'Leave it', onClick: () => null }] }); return; } openPanel(caveEntryPanel()); },
  'exit-cave': () => exitCave(),
  'cave-altar': () => openPanel(altarPanel()), 'cave-chest': () => openPanel(chestPanel()), 'inn-hearth': () => openPanel({ kicker: 'Mitchell Inn', title: 'The hearth', closable: true, html: `<p>The fire has burned low. A pot of something brown and honest hangs above it. For a moment the whole village feels a long way away.</p>`, actions: [{ label: 'Warm your hands', onClick: () => null }] }),
  'maeve': () => openPanel(maevePanel()), 'juniper': () => openPanel(shopPanel()), 'mira': () => openPanel(miraPanel()),
  'brindle': () => openPanel(brindlePanel()), 'garrick': () => openPanel(garrickPanel()), 'oren': () => openPanel(orenPanel()),
  'hound': () => { if (state.flags.houndDefeated) return; closePanel(); beginEncounter('hound'); },
  'trailhead': () => openPanel(trailheadPanel()), 'camp': () => openPanel(campPanel()), 'ruin': () => openPanel(ruinPanel()), 'summit': () => openPanel(summitPanel()),
  'cave': () => handlers['enter-cave'](),
};

// ---------------------------------------------------------------------------------------------
// Followers, animation and frame loop
// ---------------------------------------------------------------------------------------------
function ensureFollower(id) {
  if (partyVisuals[id]) { partyVisuals[id].group.visible = true; return partyVisuals[id]; }
  const made = makeHuman(id, COMPANION_PEOPLE[id], G.COMPANIONS[id].name);
  made.group.visible = false; partyGroup.add(made.group);
  const vis = { ...made, id, x: player.pos.x, z: player.pos.z, moving: false };
  partyVisuals[id] = vis; if (state.party.includes(id)) { made.group.visible = true; const o = followerOffset(state.party.indexOf(id)); const f = player.forward(); vis.x = player.pos.x - f.x * o.back + o.side; vis.z = player.pos.z - f.z * o.back; placeFollowerVisual(vis); }
  return vis;
}
function ensureFollowersForParty() { for (const id of state.party) ensureFollower(id); }
function recruitCompanion(id) { if (!G.recruit(state, id)) return false; ensureFollower(id); applyVisualsForState(); writeSave(); refreshHud(); return true; }
function updateFollowers(dt) {
  let n = 0;
  for (const id of G.COMPANION_ORDER) {
    if (!state.party.includes(id)) continue;
    const vis = partyVisuals[id] || ensureFollower(id); if (!vis) continue;
    const o = followerOffset(n++), f = player.forward(), rx = Math.cos(player.yaw), rz = -Math.sin(player.yaw);
    const tx = player.pos.x - f.x * o.back + rx * o.side, tz = player.pos.z - f.z * o.back + rz * o.side;
    let dx = tx - vis.x, dz = tz - vis.z; const dist = Math.hypot(dx, dz);
    if (dist > 15) { vis.x = tx; vis.z = tz; vis.moving = false; }
    else if (dist > 0.2) {
      const step = Math.min(dist, Math.max(2.2, Math.min(8.5, dist * 2.2)) * Math.max(0, dt)); dx /= dist; dz /= dist;
      const pos = { x: vis.x, z: vis.z }; currentCollision.move(pos, dx * step, dz * step, 0.36, 0); vis.x = pos.x; vis.z = pos.z;
      vis.moving = step > 0.012; vis.group.rotation.y = Math.atan2(dx, dz);
    } else vis.moving = false;
    placeFollowerVisual(vis);
    if (vis.fig && dt > 0) poseResident(vis.fig, dt, elapsed + n, vis.moving, true);
    else if (vis.fig) poseResident(vis.fig, 1 / 60, elapsed + n, false, false);
  }
}
function updateActors(dt) {
  let i = 0;
  for (const npc of Object.values(staticNpcs)) {
    if (!npc.group.visible || !npc.fig) continue;
    if (space !== npc.space) continue; poseResident(npc.fig, Math.min(dt, 0.04), elapsed + i++ * 1.7, false, false);
  }
  if (hound.visible) { hound.position.y = currentHeight(houndPos.x, houndPos.z) + Math.sin(elapsed * 1.6) * 0.035; hound.rotation.y = 2.1 + Math.sin(elapsed * 0.7) * 0.06; }
  if (warden.visible) { warden.position.y = currentHeight(SITES.warden.x, SITES.warden.z) + Math.sin(elapsed * 1.1) * 0.04; }
  for (let k = 0; k < shades.length; k++) if (shades[k].group.visible) shades[k].group.position.y = currentHeight(shades[k].x, shades[k].z) + Math.sin(elapsed * 1.3 + k) * 0.06;
  if (beaconFlames.visible) { const s = 1 + Math.sin(elapsed * 6) * 0.08; beaconFlames.scale.set(s, 1 + Math.sin(elapsed * 4.5) * 0.06, s); }
}

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - lastTime) / 1000); lastTime = now; elapsed += dt;
  if (!gameReady) return;
  const interactive = gameStarted && !panelOpen && !state.combat;
  if (interactive) {
    player.baseHeight = currentHeight(player.pos.x, player.pos.z);
    player.update(dt, input, currentCollision, 0.0024);
    if (input.consume('use')) interact();
  }
  updateFollowers(interactive ? dt : 0);
  updateActors(dt);
  updateMarker(dt);
  updatePrompt();
  if (world?.update) world.update(elapsed);
  // Player blob shadow and hand lantern follow the camera.
  if (playerShadow) { playerShadow.position.set(player.pos.x, currentHeight(player.pos.x, player.pos.z) + 0.04, player.pos.z); playerShadow.rotation.x = -Math.PI / 2; }
  if (handLantern) { handLantern.position.y = -0.27 + Math.sin(player.bob * 2.1) * 0.006; }
  hudClock += dt; if (hudClock > 0.25) { hudClock = 0; refreshHud(); }
  minimapClock += dt; if (minimapClock > 0.12) { minimapClock = 0; drawMinimap(); }
  autoSaveClock += dt; if (autoSaveClock > 12) { autoSaveClock = 0; if (interactive) writeSave(); }
  renderer.render(scene, camera);
}

function addPlayerExtras() {
  // Blob shadow (cheap grounding without paying for a shadow map on phones).
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); const g = x.createRadialGradient(32, 32, 2, 32, 32, 31); g.addColorStop(0, 'rgba(0,0,0,.55)'); g.addColorStop(0.65, 'rgba(0,0,0,.25)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c); playerShadow = new THREE.Mesh(new THREE.PlaneGeometry(1.35, 1.35), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0.8 })); playerShadow.renderOrder = 5; scene.add(playerShadow);
  // A small lantern carried low in view.
  handLantern = new THREE.Group(); const glass = new THREE.Mesh(new THREE.SphereGeometry(0.038, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffc36a })); handLantern.add(glass);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color: 0xffb45b, transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending })); halo.scale.set(0.55, 0.55, 1); handLantern.add(halo);
  handLantern.position.set(0.36, -0.27, -0.62); camera.add(handLantern);
  const playerLight = new THREE.PointLight('#ffb15a', 6, 7, 2); playerLight.position.set(0.2, -0.1, 0.1); camera.add(playerLight);
  scene.add(camera);
}

// ---------------------------------------------------------------------------------------------
// Boot
// ---------------------------------------------------------------------------------------------
async function init() {
  try {
    setupRenderer();
    addPlayerExtras();
    setLoading('Laying out the SRTM terrain…', 20); await waitFrame();
    world = buildGeurieWorld(scene, makeLabel);
    setLoading('Raising Geurie from public footprints…', 48); await waitFrame();
    inn = buildInnInterior(scene, makeLabel); cave = buildCaveInterior(scene, makeLabel);
    setLoading('Writing the Unlit Lantern…', 72); await waitFrame();
    inn.group.visible = false; cave.group.visible = false;
    setupActors(); mountMarker();
    mountRegionSelector($('region-select'), { current: 'geurie' });
    if (TOUCH) { $('touch').hidden = false; document.body.classList.add('touch'); }
    // UI events
    $('btn-journal').addEventListener('click', () => { if (panelOpen) return; openPanel(journalPanel()); });
    $('btn-party').addEventListener('click', () => { if (panelOpen) return; openPanel(partyPanel()); });
    $('btn-help').addEventListener('click', () => { if (panelOpen) return; openPanel(helpPanel()); });
    $('btn-quest-more').addEventListener('click', () => { if (panelOpen) return; openPanel(journalPanel()); });
    $('panel-close').addEventListener('click', () => closePanel());
    $('panel').addEventListener('click', (e) => { if (e.target === $('panel') && panelClosable) closePanel(); });
    addEventListener('keydown', (e) => {
      if (e.repeat) return;
      if (e.key === 'Escape') { if (panelOpen && panelClosable) { e.preventDefault(); closePanel(); } return; }
      if (panelOpen) return;
      const k = e.key.toLowerCase();
      if (k === 'j') { e.preventDefault(); openPanel(journalPanel()); }
      else if (k === 'p') { e.preventDefault(); openPanel(partyPanel()); }
    });
    // Pause/persist on backgrounding.
    addEventListener('pagehide', () => writeSave());
    document.addEventListener('visibilitychange', () => { if (document.hidden) writeSave(); });
    setLoading('Lighting the lanterns…', 90); await waitFrame();
    gameReady = true;
    loading.classList.add('done'); setTimeout(() => { $('loading').hidden = true; }, 500);
    // Title screen over the real arrival view.
    setSpace('world', SITES.arrival.x, SITES.arrival.z, SITES.arrival.yaw, { save: false });
    applyVisualsForState(); refreshHud(); drawMinimap(); showTitle();
    requestAnimationFrame((t) => { lastTime = t; frame(t); });
  } catch (err) {
    console.error(err);
    if ($('loading-text')) $('loading-text').textContent = 'Lantern Road could not start: ' + (err?.message || err) + '. Try reloading, or open Repository Town.';
    if ($('loading-progress')) $('loading-progress').style.background = '#e36b62';
  }
}

// Automation/debug surface. Real browser tests use these to place the player, interact and
// inspect the same state the UI renders. No test bypass changes quest eligibility rules.
window.__geurie = {
  ready: () => gameReady,
  state: () => JSON.parse(JSON.stringify(state)),
  snapshot: () => ({ space, player: { x: player.pos.x, z: player.pos.z, yaw: player.yaw }, hp: state.hp, stage: state.stage, party: [...state.party], gold: state.gold, embers: { ...state.embers }, flags: { ...state.flags }, objective: G.nextObjective(state) }),
  places: () => ({ innFront: spotState.innFront, innOut: spotState.innOut, npcPos: JSON.parse(JSON.stringify(npcPos)), sites: SITES }),
  place: (x, z, yaw = 0) => { if (panelOpen) closePanel(); player.place(x, z, yaw); player.baseHeight = currentHeight(x, z); snapshotCamera(); snapFollowers(); },
  teleport: (next, x, z, yaw = 0) => { setSpace(next, x, z, yaw, { save: false }); },
  interact: (id) => { const h = activeHotspots().find((x) => x.id === id) || activeHotspots().find((x) => x.handlerId === id); if (!h) return false; const fn = handlers[h.handlerId]; if (!fn) return false; fn(h); return true; },
  near: () => nearHotspot?.id || null,
  closePanel: () => closePanel(),
  begin: () => { if (!gameStarted) startNewGame(); else openArrivalPanel(); },
  continue: () => continueGame(),
  recruit: (id) => { if (!state.flags.questGiven) G.giveQuest(state); recruitCompanion(id); return state.roster.includes(id); },
  giveQuest: () => { G.giveQuest(state); writeSave(); refreshHud(); },
  startEncounter: (id) => { closePanel(); beginEncounter(id); },
  combat: (action) => { if (!state.combat) return false; const r = G.combatAction(state, action); if (state.combat?.ended) afterCombat(); else openCombatPanel(); return r; },
  settle: () => { if (state.combat?.ended) afterCombat(); },
  debugHill: (embers = true, warden = false) => { state.flags.questGiven = true; if (state.stage === 'tavern' || state.stage === 'arrival') state.stage = 'hunt'; if (embers) { state.embers.hearth = true; state.embers.road = true; } if (warden) { state.embers.dawn = true; state.flags.wardenDefeated = true; state.stage = 'beacon'; } applyVisualsForState(); writeSave(); refreshHud(); },
  openJournal: () => openPanel(journalPanel()), openParty: () => openPanel(partyPanel()), openShop: () => openPanel(shopPanel()),
  save: () => saveNow(false), continueAvailable: () => !!readSave(),
  regionOptions: () => [...$('region-select').options].map((o) => o.value),
};

init();
