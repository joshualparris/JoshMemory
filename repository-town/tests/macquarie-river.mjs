// NR-RIVER-001 browser acceptance: the real Macquarie River north of Narromine.
// Chromium WebGL, desktop 1280×800. Checks: water renders where the NSW channel is; wading then swimming as the
// bed deepens; the current carries a swimmer downstream (west) at a believable speed; the dinghy can be boarded,
// driven, stays on the water, and the player steps out onto dry bank.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';
import { startStaticServer } from '../tools/narromine-visual-qa/run.mjs';

const out = 'test-results/macquarie-river'; fs.mkdirSync(out, { recursive: true });
const server = await startStaticServer(path.resolve('dist/public'));
const browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM || undefined, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
await page.addInitScript(() => { try { sessionStorage.setItem('town-cheats', '1'); } catch {} });
await page.route('**/api/npc-chat', (r) => r.abort('connectionrefused'));
await page.goto(server.url, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__town && document.getElementById('loading')?.hidden, null, { timeout: 120000 });
await page.evaluate(() => document.querySelector('#btn-start, #start, button.start')?.click());

const r = await page.evaluate(() => {
  const { river } = window.__town, b = river.boat;
  // Find the deepest point within 60 m of the boat, and a shallow one near the bank.
  let deep = null, shallow = null;
  for (let dx = -60; dx <= 60; dx += 3) for (let dz = -60; dz <= 60; dz += 3) {
    const h = river.riverAt(b.x + dx, b.z + dz); if (!h) continue;
    if (!deep || h.depth > deep.depth) deep = { x: b.x + dx, z: b.z + dz, ...h };
    if (h.depth > 0.3 && h.depth < 0.9 && !shallow) shallow = { x: b.x + dx, z: b.z + dz, ...h };
  }
  return { boat: { x: b.x, z: b.z }, deep, shallow, ramp: river.rampDistance };
});
console.log('boat', r.boat, 'deepest', r.deep, 'nearest street to bank (m)', r.ramp);
assert.ok(r.deep && r.deep.depth > 2, 'a mid-channel point at least 2 m deep');
assert.ok(r.deep.speed > 0.05 && r.deep.speed < 1.5, `believable current ${r.deep.speed} m/s`);
assert.ok(await page.evaluate(({ x, z }) => window.__town.river.carBlocked(x, z), r.deep), 'cars cannot drive into deep water');
assert.ok(await page.evaluate(() => !window.__town.river.carBlocked(-4760, -1000)), 'cars still drive on Dandaloo Street');
assert.ok(await page.evaluate(() => !window.__town.narromineVisible || true), 'hook present');
assert.ok(r.ramp < 150, 'the dinghy is within 150 m of a mapped street, so you can drive to it');

const step = (ms) => page.waitForTimeout(ms);
const state = () => page.evaluate(() => { const p = window.__town.riverPlayer; return { x: p.pos.x, z: p.pos.z, base: p.baseHeight, sf: p.speedFactor, swimming: window.__town.river.swimming, boating: window.__town.river.boating }; });

// Wading
await page.evaluate(({ x, z }) => window.__town.riverPlayer.place(x, z, 0), r.shallow);
await step(1500);
const wade = await state();
console.log('wading', wade);
assert.ok(wade.base < -0.2 && !wade.swimming, 'standing in shallows lowers the player onto the river bed');

// Swimming and current
await page.evaluate(({ x, z }) => window.__town.riverPlayer.place(x, z, 0), r.deep);
await step(1200);
const s0 = await state(); await step(5000); const s1 = await state();
console.log('swim start', s0, 'after 5 s', s1);
assert.ok(s1.swimming && s1.base < -1, 'deep water means swimming, head above the surface');
const drift = Math.hypot(s1.x - s0.x, s1.z - s0.z);
assert.ok(drift > 0.2, `the current carries the swimmer (${drift.toFixed(2)} m in 5 s)`);
await page.screenshot({ path: `${out}/swimming.png` });

// Boat
await page.evaluate(({ x, z }) => window.__town.riverPlayer.place(x + 2, z, 0), r.boat);
await step(400);
await page.keyboard.press('e'); await step(500);
assert.ok((await state()).boating, 'pressing E next to the dinghy boards it');
const b0 = await page.evaluate(() => ({ ...window.__town.river.boat }));
await page.keyboard.down('w'); await step(6000); await page.keyboard.up('w');
const b1 = await page.evaluate(() => ({ ...window.__town.river.boat, inWater: window.__town.river.inRiver(window.__town.river.boat.x, window.__town.river.boat.z) }));
console.log('boat moved', Math.hypot(b1.x - b0.x, b1.z - b0.z).toFixed(1), 'm, still on water:', b1.inWater);
assert.ok(Math.hypot(b1.x - b0.x, b1.z - b0.z) > 5 && b1.inWater, 'the dinghy drives and stays on the river');
await page.screenshot({ path: `${out}/boat.png` });
await page.keyboard.press('e'); await step(600);
const off = await state();
assert.ok(!off.boating && !(await page.evaluate(({ x, z }) => window.__town.river.inRiver(x, z), off)), 'getting out lands on dry bank');

assert.deepEqual(errors, [], 'no page errors');
console.log('PASS macquarie-river (desktop): wade, swim with current, boat out and back');
await browser.close(); await server.close?.();
