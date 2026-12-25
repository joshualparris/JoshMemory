// Pure Lantern Road adventure state for the Geurie region. No three.js and no DOM, so Node
// tests can drive quest progression, skill checks, combat, trading, save/restore and endings
// deterministically. The 3D controller in src/geurie.js renders this state and calls in here.
//
// Creative continuity: the four companions, their voices and the Lantern Road tone are adapted
// from the Lantern Road project (Sister Brindle, Garrick Vale, Mira Quickstep, Oren Thale).
// Geurie places, characters and The Unlit Lantern quest are fictional; geography is real/cited.

export const COMPANION_ORDER = Object.freeze(['brindle', 'garrick', 'mira', 'oren']);
export const ACTIVE_PARTY_LIMIT = 3; // Lantern Road canon: the player + three active companions.
export const COMPANIONS = Object.freeze({
  brindle: Object.freeze({ id: 'brindle', name: 'Sister Brindle', short: 'Brindle', role: 'Field chaplain', blurb: 'Warm, observant, unwilling to make pain sound cleaner than it is.',
    hp: 18, ac: 13, attack: 4, damage: '1d6+1', skills: ['insight', 'medicine'], where: 'St Matthews church', bio: 'She keeps a lantern for the people the road forgets.' }),
  garrick: Object.freeze({ id: 'garrick', name: 'Garrick Vale', short: 'Garrick', role: 'Roadwarden', blurb: 'Short, practical, dry. He stands in front and expects others to share the weight.',
    hp: 22, ac: 15, attack: 4, damage: '1d8+2', skills: ['athletics'], where: 'Geurie Station', bio: 'A shield-for-hire who has stopped counting the roads he has held.' }),
  mira: Object.freeze({ id: 'mira', name: 'Mira Quickstep', short: 'Mira', role: 'Scout', blurb: 'Quick, dry, observant. She notices exits, lies and the one coin you dropped.',
    hp: 16, ac: 14, attack: 5, damage: '1d6+2', skills: ['survival', 'stealth', 'perception'], where: 'Mitchell Inn', bio: 'She can find the path to anywhere except somewhere she is told to be.' }),
  oren: Object.freeze({ id: 'oren', name: 'Oren Thale', short: 'Oren', role: 'Scholar of the old road', blurb: 'Precise, curious, self-correcting. He resists certainty unsupported by evidence.',
    hp: 15, ac: 12, attack: 3, damage: '1d8+1', skills: ['arcana', 'history'], where: 'Geurie Public School', bio: 'He came to Geurie to read a ruined ledger and stayed for the quiet.' }),
});
export const COMPANION_KEYS = COMPANION_ORDER;

export const ITEMS = Object.freeze({
  poultice: { name: 'Healing poultice', icon: '🩹', desc: 'Restores 2d4+2 HP. Use it outside or inside a fight.' },
  ration: { name: 'Wayfarer’s ration', icon: '🥖', desc: 'The camp fire needs one ration to make a proper rest.' },
  lampOil: { name: 'Flask of lantern oil', icon: '🪔', desc: 'Adds one use of Lantern Flash in combat.' },
  rope: { name: 'Bald Hill rope', icon: '🪢', desc: 'A steady rope; it gives advantage on ruin Athletics checks.' },
  runeStone: { name: 'Rune stone', icon: '🪨', desc: 'A carved fragment from the Broken Lantern ruin.' },
  oldCoin: { name: 'Cobborah coin', icon: '🪙', desc: 'An old shire coin, warm despite the evening air.' },
});
export const SHOP = Object.freeze([
  Object.freeze({ id: 'poultice', name: 'Healing poultice', price: 8, desc: 'Restores 2d4+2 HP. Can be used in or out of combat.' }),
  Object.freeze({ id: 'ration', name: 'Wayfarer’s ration', price: 3, desc: 'One is needed for a proper camp rest.' }),
  Object.freeze({ id: 'lampOil', name: 'Flask of lantern oil', price: 5, desc: 'Adds one Lantern Flash use in combat.' }),
  Object.freeze({ id: 'rope', name: 'Bald Hill rope', price: 6, desc: 'Advantage on the ruin’s Athletics check.' }),
  Object.freeze({ id: 'charm', name: 'Tinker’s ward', price: 12, unique: true, desc: 'A small brass charm: +1 AC for the rest of the journey.' }),
]);

const STAGES = new Set(['arrival', 'tavern', 'hunt', 'beacon', 'complete']);
const SAVE_VERSION = 1;
const MODS = Object.freeze({ strength: 2, dexterity: 1, constitution: 1, intelligence: 1, wisdom: 2, charisma: 1 });
export const SKILLS = Object.freeze({
  athletics: { name: 'Athletics', ability: 'strength' }, acrobatics: { name: 'Acrobatics', ability: 'dexterity' },
  stealth: { name: 'Stealth', ability: 'dexterity' }, insight: { name: 'Insight', ability: 'wisdom' },
  perception: { name: 'Perception', ability: 'wisdom' }, survival: { name: 'Survival', ability: 'wisdom' },
  arcana: { name: 'Arcana', ability: 'intelligence' }, history: { name: 'History', ability: 'intelligence' },
  persuasion: { name: 'Persuasion', ability: 'charisma' }, medicine: { name: 'Medicine', ability: 'wisdom' },
});

export function makeRng(seed = 1) {
  let a = (seed >>> 0) || 1;
  return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
const die = (sides, rng) => 1 + Math.floor(rng() * sides);
function rollExpr(expr, rng) {
  const m = /^(\d*)d(\d+)(?:([+-])(\d+))?$/.exec(String(expr).replace(/\s+/g, ''));
  if (!m) return Number(expr) || 0;
  const count = m[1] ? Number(m[1]) : 1, sides = Number(m[2]), sign = m[3] === '-' ? -1 : 1, bonus = m[4] ? Number(m[4]) : 0;
  let total = 0; for (let i = 0; i < count; i++) total += die(sides, rng);
  return total + sign * bonus;
}
export function d20(rng = Math.random) { return { roll: die(20, rng), natural: null }; }
export { rollExpr };

function companionDefaults() {
  return Object.fromEntries(COMPANION_ORDER.map((id) => [id, { hp: COMPANIONS[id].hp, maxHp: COMPANIONS[id].hp, ac: COMPANIONS[id].ac, down: false }]));
}
export function createInitialState() {
  return {
    version: SAVE_VERSION, stage: 'arrival',
    hp: 24, maxHp: 24, ac: 14, level: 1, xp: 0,
    gold: 12, lanternCharges: 1,
    inventory: { poultice: 2, ration: 1 },
    party: [], roster: [], companions: companionDefaults(),
    embers: { hearth: false, road: false, dawn: false },
    flags: { arrived: false, questGiven: false, houndDefeated: false, ruinRead: false, ruinWon: false, ruinLooted: false, caveLooted: false, caveChest: false, camped: false, wardenDefeated: false, beaconLit: false, charm: false, ropeBonus: false, brambleGift: false },
    choices: {}, memory: [],
    defeated: {}, visited: { station: true }, time: 18 * 60 + 20,
    log: [], combat: null, ending: null,
  };
}

export function addLog(state, text) { state.log.unshift({ text, at: state.time }); state.log.length = Math.min(60, state.log.length); }
export function remember(state, key, label, value) {
  state.choices[key] = value;
  state.memory = state.memory.filter((m) => m.key !== key);
  state.memory.push({ key, label, value });
  state.memory = state.memory.slice(-12);
}
export function addItem(state, id, count = 1) { state.inventory[id] = Math.max(0, (state.inventory[id] || 0) + count); }
export function removeItem(state, id, count = 1) { if ((state.inventory[id] || 0) < count) return false; state.inventory[id] -= count; return true; }
export function addXp(state, amount) {
  state.xp += amount; let gained = 0;
  while (state.xp >= state.level * 100) { state.xp -= state.level * 100; state.level++; state.maxHp += 4; state.hp = Math.min(state.maxHp, state.hp + 4); gained++; }
  if (gained) addLog(state, `The party reaches level ${state.level}. Everyone feels steadier.`);
  return gained;
}
export function skillMod(state, skill) { return (MODS[SKILLS[skill]?.ability] || 0); }
export function skillAdvantage(state, skill) {
  if (state.party.includes('oren') && ['arcana', 'history'].includes(skill)) return true;
  if (state.party.includes('mira') && ['survival', 'stealth', 'perception'].includes(skill)) return true;
  if (state.party.includes('brindle') && ['insight', 'medicine'].includes(skill)) return true;
  if (state.party.includes('garrick') && skill === 'athletics') return true;
  return false;
}
// D20 skill check. Advantage from a relevant companion, plus the ruin rope bonus when passed.
export function skillCheck(state, skill, dc, rng = Math.random, { advantage = null } = {}) {
  const adv = advantage == null ? skillAdvantage(state, skill) : advantage;
  const a = die(20, rng), b = adv ? die(20, rng) : null, roll = adv ? Math.max(a, b) : a;
  const mod = skillMod(state, skill), total = roll + mod, success = roll === 20 || (roll !== 1 && total >= dc);
  addLog(state, `${SKILLS[skill]?.name || skill}: d20 ${roll}${adv ? ` (advantage ${a}/${b})` : ''} ${mod >= 0 ? '+' : ''}${mod} = ${total} vs DC ${dc} — ${success ? 'success' : 'failure'}.`);
  return { roll, other: b, advantage: adv, mod, total, dc, success, critical: roll === 20, fumble: roll === 1 };
}

// Quest chain. Recruiting is optional but makes checks, combat and the epilogue richer.
export function giveQuest(state) {
  if (state.flags.questGiven) return false;
  state.flags.questGiven = true; state.stage = 'hunt';
  state.flags.maeveMet = true;
  addItem(state, 'poultice', 1); state.gold += 8;
  addLog(state, 'Maeve asked you to relight the Bald Hill beacon. She gave you eight silver and a poultice.');
  return true;
}
export function recruit(state, id) {
  if (!COMPANIONS[id] || state.roster.includes(id)) return false;
  if (!state.flags.questGiven) return false;
  state.roster.push(id); state.companions[id].down = false;
  if (!state.companions[id].hp) state.companions[id].hp = state.companions[id].maxHp;
  if (state.party.length < ACTIVE_PARTY_LIMIT) { state.party.push(id); addLog(state, `${COMPANIONS[id].name} joined the active party.`); }
  else addLog(state, `${COMPANIONS[id].name} joined the roster and waits in reserve; the active party is full at three companions.`);
  return true;
}
// Player + three active companions. Additional recruited companions are kept in the roster.
export function activateCompanion(state, id) {
  if (!state.roster.includes(id)) return { ok: false, message: 'They have not joined you yet.' };
  if (state.party.includes(id)) return { ok: true, active: true };
  if (state.party.length >= ACTIVE_PARTY_LIMIT) return { ok: false, message: 'The active party already has three companions. Leave one in reserve first.' };
  state.party.push(id); addLog(state, `${COMPANIONS[id].name} steps into the active party.`);
  return { ok: true, active: true };
}
export function deactivateCompanion(state, id) {
  if (!state.party.includes(id)) return { ok: false, message: 'They are not in the active party.' };
  state.party = state.party.filter((x) => x !== id); addLog(state, `${COMPANIONS[id].name} waits in reserve at the inn.`);
  return { ok: true, active: false };
}
export function healParty(state) {
  state.hp = state.maxHp;
  for (const id of state.roster) { state.companions[id].hp = state.companions[id].maxHp; state.companions[id].down = false; }
}
export function restAtCamp(state) {
  if (!removeItem(state, 'ration', 1)) return { ok: false, message: 'The camp has no rations left. Buy one from Juniper, then rest.' };
  healParty(state); state.time += 120; state.flags.camped = true; addLog(state, 'The party rests by the Wayfarer’s fire and wakes restored.');
  return { ok: true };
}
export function usePoultice(state, rng = Math.random) {
  if (!removeItem(state, 'poultice', 1)) return { ok: false, message: 'No poultices left.' };
  const healed = rollExpr('2d4+2', rng); const before = state.hp; state.hp = Math.min(state.maxHp, state.hp + healed);
  addLog(state, `A poultice restores ${state.hp - before} HP.`);
  return { ok: true, healed: state.hp - before };
}
export function buyItem(state, id) {
  const item = SHOP.find((x) => x.id === id); if (!item) return { ok: false, message: 'That is not for sale.' };
  if (item.unique && state.flags.charm) return { ok: false, message: 'You already carry the tinker’s ward.' };
  if (state.gold < item.price) return { ok: false, message: `You need ${item.price} silver; you have ${state.gold}.` };
  state.gold -= item.price;
  if (id === 'lampOil') state.lanternCharges++;
  else if (id === 'charm') state.flags.charm = true, state.ac++;
  else addItem(state, id, 1);
  addLog(state, `Bought ${item.name} for ${item.price} silver.`);
  return { ok: true, message: `${item.name} acquired.` };
}

export const ENCOUNTERS = Object.freeze({
  hound: Object.freeze({ id: 'hound', name: 'A Hollow Hound', flee: false, xp: 30, gold: 3,
    enemies: [Object.freeze({ id: 'hound', name: 'Hollow Hound', hp: 10, ac: 11, attack: 2, damage: '1d6' })],
    intro: 'A lantern-eyed hound unfolds from the shadows of the platform. Its growl smells of cold ash.' }),
  ruin: Object.freeze({ id: 'ruin', name: 'Wardens of the Broken Lantern', flee: true, xp: 60, gold: 6,
    enemies: [Object.freeze({ id: 'shade-a', name: 'Hollow Shade', hp: 14, ac: 12, attack: 3, damage: '1d6' }), Object.freeze({ id: 'shade-b', name: 'Hollow Shade', hp: 14, ac: 12, attack: 3, damage: '1d6' })],
    intro: 'Two shapes rise from the rune dust, keeping a watch that ended long ago.' }),
  warden: Object.freeze({ id: 'warden', name: 'The Hollow Warden', flee: false, xp: 120, gold: 12,
    enemies: [Object.freeze({ id: 'warden', name: 'The Hollow Warden', hp: 38, ac: 14, attack: 5, damage: '2d6' }), Object.freeze({ id: 'shade-c', name: 'Hollow Shade', hp: 12, ac: 12, attack: 3, damage: '1d6' })],
    intro: 'The Hollow Warden lifts a lantern that contains no flame. “You came to light a road that was never yours,” it says.' }),
});
export function encounterName(id) { return ENCOUNTERS[id]?.name || id; }
export function startCombat(state, id, rng = Math.random) {
  const enc = ENCOUNTERS[id]; if (!enc) return { ok: false, message: 'No such encounter.' };
  if (state.combat) return { ok: false, message: 'A fight is already in progress.' };
  if (id === 'hound' && state.flags.houndDefeated) return { ok: false, message: 'The platform is quiet now.' };
  if (id === 'ruin' && state.flags.ruinWon) return { ok: false, message: 'Nothing else rises from the ruin dust.' };
  if (id === 'warden' && state.flags.wardenDefeated) return { ok: false, message: 'The beacon waits to be lit.' };
  state.combat = {
    id, name: enc.name, canFlee: enc.flee, round: 1, target: 0, ended: null,
    enemies: enc.enemies.map((e) => ({ ...e, maxHp: e.hp })), secondWindUsed: false, flashUsed: false,
    brindleHealUsed: false, guard: false, playerBonus: 0, log: [enc.intro, 'Roll for initiative — you act first.'],
  };
  addLog(state, `Encounter started: ${enc.name}.`);
  return { ok: true, message: enc.intro };
}
export function livingEnemies(state) { return state.combat ? state.combat.enemies.filter((e) => e.hp > 0) : []; }
export function setCombatTarget(state, index) { if (state.combat?.enemies[index]?.hp > 0) { state.combat.target = index; return true; } return false; }
export function companionAlive(state, id) { return state.party.includes(id) && state.companions[id].hp > 0; }

function allyTargets(state) {
  const out = [{ kind: 'player', name: 'You', hp: state.hp, maxHp: state.maxHp, ac: state.ac }];
  for (const id of state.party) { const c = state.companions[id]; if (c.hp > 0) out.push({ kind: 'companion', id, name: COMPANIONS[id].short, hp: c.hp, maxHp: c.maxHp, ac: c.ac }); }
  return out;
}
function attackRoll(attack, ac, rng, bonus = 0) {
  const roll = die(20, rng), total = roll + attack + bonus;
  return { roll, total, hit: roll === 20 || (roll !== 1 && total >= ac), crit: roll === 20, fumble: roll === 1 };
}
function hurtTarget(state, target, amount) {
  amount = Math.max(0, Math.round(amount));
  if (target.kind === 'player') { state.hp = Math.max(0, state.hp - amount); }
  else { const c = state.companions[target.id]; c.hp = Math.max(0, c.hp - amount); if (c.hp === 0) c.down = true; }
  return amount;
}
function enemyPhase(state, rng) {
  const combat = state.combat, log = combat.log, ward = companionAlive(state, 'garrick') ? 2 : 0;
  for (const enemy of combat.enemies) {
    if (enemy.hp <= 0) continue;
    const targets = allyTargets(state); if (!targets.length) break;
    const target = targets[Math.floor(rng() * targets.length)];
    const atk = attackRoll(enemy.attack, target.ac, rng);
    if (!atk.hit) { log.push(`${enemy.name} attacks ${target.name} — miss (${atk.roll}).`); continue; }
    let dmg = rollExpr(enemy.damage, rng) + (atk.crit ? rollExpr(enemy.damage, rng) : 0);
    if (ward) dmg = Math.max(1, dmg - ward);
    if (target.kind === 'player' && combat.guard) dmg = Math.max(0, dmg - 4);
    const dealt = hurtTarget(state, target, dmg);
    log.push(`${enemy.name} hits ${target.name} for ${dealt}${atk.crit ? ' (critical!)' : ''}${target.kind === 'player' && combat.guard ? ' — your guard absorbs some' : ''}.`);
    if (target.kind === 'companion' && state.companions[target.id].hp === 0) log.push(`${target.name} falls back, unable to continue.`);
    if (state.hp <= 0) break;
  }
  combat.guard = false;
  if (state.hp <= 0) { combat.ended = 'lose'; log.push('The lantern gutters. You fall to one knee, and the night closes in.'); }
  return state.hp <= 0;
}
function partyPhase(state, rng) {
  const combat = state.combat, log = combat.log;
  // Brindle tends the most wounded ally once per fight.
  if (companionAlive(state, 'brindle') && !combat.brindleHealUsed) {
    const allies = allyTargets(state); const worst = allies.filter((a) => a.hp < a.maxHp * 0.55).sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
    if (worst) {
      const healed = rollExpr('1d6+2', rng); combat.brindleHealUsed = true;
      if (worst.kind === 'player') state.hp = Math.min(state.maxHp, state.hp + healed); else { const c = state.companions[worst.id]; c.hp = Math.min(c.maxHp, c.hp + healed); c.down = c.hp === 0; }
      log.push(`Sister Brindle murmurs a benediction and restores ${healed} HP to ${worst.name}.`);
    }
  }
  for (const id of state.party) {
    if (!companionAlive(state, id)) continue;
    const c = COMPANIONS[id];
    const targets = livingEnemies(state); if (!targets.length) break;
    let target = targets.find((e) => e === combat.enemies[combat.target]) || targets[0];
    const attacks = id === 'mira' ? 2 : 1;
    for (let n = 0; n < attacks; n++) {
      const t = livingEnemies(state); if (!t.length) break; target = t.find((e) => e === target) || t[0];
      const atk = attackRoll(c.attack, target.ac, rng);
      if (!atk.hit) { log.push(`${c.short} attacks ${target.name} — miss (${atk.roll}).`); continue; }
      const dmg = rollExpr(c.damage, rng) + (atk.crit ? rollExpr(c.damage, rng) : 0); target.hp = Math.max(0, target.hp - dmg);
      log.push(`${c.short} hits ${target.name} for ${dmg}${atk.crit ? ' (critical!)' : ''}.`);
      if (target.hp === 0) log.push(`${target.name} dissolves into ash.`);
    }
  }
  if (companionAlive(state, 'oren') && livingEnemies(state).length) { combat.playerBonus = 2; log.push('Oren marks a weakness in the ash: your next attack has +2.'); }
  return livingEnemies(state).length === 0;
}
function winCombat(state) {
  const combat = state.combat, enc = ENCOUNTERS[combat.id]; combat.ended = 'win';
  state.defeated[combat.id] = (state.defeated[combat.id] || 0) + 1;
  state.gold += enc.gold; addXp(state, enc.xp);
  if (combat.id === 'hound') { state.flags.houndDefeated = true; if (state.stage === 'arrival') state.stage = 'tavern'; addItem(state, 'poultice', 1); }
  if (combat.id === 'ruin') { state.flags.ruinWon = true; }
  if (combat.id === 'warden') { state.flags.wardenDefeated = true; state.embers.dawn = true; state.stage = 'beacon'; addItem(state, 'runeStone', 1); }
  combat.log.push(`Victory. The party gains ${enc.xp} XP and ${enc.gold} silver.`);
  addLog(state, `Victory over ${enc.name}.`);
  return combat;
}
// The main combat turn. action is one of attack / flash / second-wind / guard / poultice / flee.
export function combatAction(state, action, rng = Math.random) {
  const combat = state.combat; if (!combat) return { ok: false, message: 'No combat in progress.' };
  if (combat.ended) return { ok: false, message: 'The fight has already ended.', ended: combat.ended };
  if (action === 'attack' || action === 'flash') {
    const targets = livingEnemies(state); if (!targets.length) return winCombat(state) && { ok: true, ended: 'win' };
    const target = targets.find((e) => e === combat.enemies[combat.target]) || targets[0];
    if (action === 'flash') {
      if (combat.flashUsed) return { ok: false, message: 'The lantern has already flared this fight.' };
      if (state.lanternCharges <= 0) return { ok: false, message: 'The lantern is dry. Buy oil from Juniper.' };
      combat.flashUsed = true; state.lanternCharges--;
    }
    const atk = attackRoll(4, target.ac, rng, combat.playerBonus); combat.playerBonus = 0;
    if (!atk.hit) combat.log.push(`You attack ${target.name} — miss (${atk.roll}).`);
    else {
      const base = action === 'flash' ? '2d6+2' : '1d8+2';
      const dmg = rollExpr(base, rng) + (atk.crit ? rollExpr(base, rng) : 0); target.hp = Math.max(0, target.hp - dmg);
      combat.log.push(`${action === 'flash' ? 'Your lantern flares' : 'You strike'} at ${target.name}: ${dmg} damage${atk.crit ? ' (critical!)' : ''}.`);
      if (target.hp === 0) combat.log.push(`${target.name} falls.`);
    }
    if (!livingEnemies(state).length) { winCombat(state); return { ok: true, ended: 'win' }; }
    if (partyPhase(state, rng)) { winCombat(state); return { ok: true, ended: 'win' }; }
    const lost = enemyPhase(state, rng);
    if (!lost) combat.round++;
    return { ok: true, ended: combat.ended };
  }
  if (action === 'second-wind') {
    if (combat.secondWindUsed) return { ok: false, message: 'Second Wind is already spent.' };
    combat.secondWindUsed = true; const healed = rollExpr('1d8+3', rng); state.hp = Math.min(state.maxHp, state.hp + healed); combat.log.push(`You catch your breath and recover ${healed} HP.`);
    if (partyPhase(state, rng)) { winCombat(state); return { ok: true, ended: 'win' }; }
    const lost = enemyPhase(state, rng); if (!lost) combat.round++; return { ok: true, ended: combat.ended };
  }
  if (action === 'guard') {
    combat.guard = true; combat.log.push('You raise your guard; incoming damage is reduced by 4 until your next turn.');
    if (partyPhase(state, rng)) { winCombat(state); return { ok: true, ended: 'win' }; }
    const lost = enemyPhase(state, rng); if (!lost) combat.round++; return { ok: true, ended: combat.ended };
  }
  if (action === 'poultice') {
    if (!removeItem(state, 'poultice', 1)) return { ok: false, message: 'No poultices left.' };
    const healed = Math.min(state.maxHp - state.hp, rollExpr('2d4+2', rng)); state.hp += healed; combat.log.push(`You bind your wounds; ${healed} HP restored.`);
    if (partyPhase(state, rng)) { winCombat(state); return { ok: true, ended: 'win' }; }
    const lost = enemyPhase(state, rng); if (!lost) combat.round++; return { ok: true, ended: combat.ended };
  }
  if (action === 'flee') {
    if (!combat.canFlee) { combat.log.push('There is nowhere to run.'); const lost = enemyPhase(state, rng); if (!lost) combat.round++; return { ok: true, ended: combat.ended }; }
    combat.log.push('You look for a way out.');
    const atk = attackRoll(1, 10, rng);
    if (atk.hit) { combat.ended = 'flee'; combat.log.push('You break away into the trees. The fight is left unfinished.'); return { ok: true, ended: 'flee' }; }
    combat.log.push(`The retreat fails (${atk.roll}).`); const lost = enemyPhase(state, rng); if (!lost) combat.round++; return { ok: true, ended: combat.ended };
  }
  return { ok: false, message: 'Unknown combat action.' };
}
// Clears a finished fight. A loss wakes the party at the Mitchell Inn with a small silver penalty.
export function finishCombat(state) {
  const combat = state.combat; if (!combat?.ended) return { ok: false };
  const outcome = combat.ended; state.combat = null;
  if (outcome === 'lose') {
    state.hp = Math.max(1, Math.floor(state.maxHp * 0.55)); state.gold = Math.max(0, state.gold - 4);
    for (const id of state.party) { if (state.companions[id].hp <= 0) state.companions[id].hp = 1, state.companions[id].down = false; }
    state.flags.pendingWake = true; addLog(state, 'You wake in the Mitchell Inn with a bruised head and four fewer silver.');
  }
  if (outcome === 'flee') addLog(state, 'You withdraw from the fight. The lanterns can wait a little longer.');
  return { ok: true, outcome, wake: outcome === 'lose' };
}

// Progress summary for the HUD and journal. `optional` recruitment lines never gate the quest.
export function questProgress(state) {
  const objectives = [];
  if (!state.flags.questGiven) objectives.push({ id: 'maeve', text: 'Meet Maeve at the Mitchell Inn', kind: 'main', target: 'maeve' });
  else {
    if (!state.embers.hearth) objectives.push({ id: 'hearth', text: 'Find the Hearth Ember in the Hollow Cave', kind: 'main', target: 'cave' });
    if (!state.embers.road) objectives.push({ id: 'road', text: 'Recover the Road Ember from the Broken Lantern ruin', kind: 'main', target: 'ruin' });
    if (!state.flags.wardenDefeated) objectives.push({ id: 'dawn', text: 'Face the Hollow Warden on Bald Hill', kind: 'main', target: 'summit' });
    if (state.stage === 'beacon' && !state.flags.beaconLit) objectives.push({ id: 'beacon', text: 'Light the beacon with all three embers', kind: 'main', target: 'summit' });
    if (state.embers.dawn) objectives.push({ id: 'dawn-done', text: 'Dawn Ember recovered', kind: 'done', target: 'summit' });
  }
  if (state.flags.questGiven) for (const id of COMPANION_ORDER) if (!state.roster.includes(id)) objectives.push({ id: `recruit-${id}`, text: `Find ${COMPANIONS[id].name} at ${COMPANIONS[id].where}`, kind: 'optional', target: id });
  if (state.flags.beaconLit) objectives.push({ id: 'ending', text: 'The Lantern Road is lit', kind: 'done', target: 'summit' });
  return objectives;
}
export function nextObjective(state) {
  const list = questProgress(state).filter((o) => o.kind !== 'done');
  if (!list.length) return null;
  if (state.flags.questGiven && !state.embers.hearth && !state.embers.road && !state.party.length) {
    const mira = list.find((o) => o.id === 'recruit-mira'); if (mira) return mira;
  }
  return list.find((o) => o.kind === 'main') || list[0];
}
export function objectiveTargetLabel(id) { return { maeve: 'Mitchell Inn', cave: 'Hollow Cave', ruin: 'Broken Lantern ruin', summit: 'Bald Hill', brindle: 'St Matthews', garrick: 'Geurie Station', mira: 'Mitchell Inn', oren: 'Geurie Public School' }[id] || id; }

// Final epilogue. Choices recorded in state.choices change specific paragraphs and the title.
export function endingFor(state) {
  const party = state.party;
  const mercy = state.choices.brindleMercy === true;
  const weight = state.choices.garrickWeight === true;
  const tab = state.choices.miraTab === 'paid';
  const book = state.choices.orenBook === true;
  const title = mercy ? 'A Lantern for the Hollow' : (party.length >= 3 ? 'The Hard Road Lit' : 'One Flame Against the Night');
  const paragraphs = [];
  paragraphs.push('The beacon catches. Light rolls down Bald Hill in slow gold, touching the broken stones, the cave mouth and the roofs of Geurie. Far below, one window after another warms in answer.');
  if (party.includes('brindle')) paragraphs.push(mercy ? 'Sister Brindle stands beside you without saying “I told you so”. The Hollow Warden’s lantern no longer holds a void; it holds a small, steady flame. “You offered them dawn,” she says. “That is not the same as defeating them. It is better.”' : 'Sister Brindle closes her eyes as the last shade dissolves. “We made the road safe,” she says carefully. “I will keep asking what else we could have made it.”');
  else paragraphs.push('No chaplain walked with you, and the Hollow Warden’s lantern goes dark rather than gentle. The beacon still burns. You are not sure who it is for.');
  if (party.includes('garrick')) paragraphs.push(weight ? 'Garrick leans on his shield and looks at the trail behind you. “We shared it,” he says, as if testing whether the words are allowed. “Good.”' : 'Garrick stands a little apart from the others, watching the road. “You gave orders. I followed them. That is the whole of it,” he says, though he stays until the last lantern is lit.');
  else paragraphs.push('The trail up was quieter than it should have been. You held the front alone, and the beacon remembers.');
  if (party.includes('mira')) paragraphs.push(tab ? 'Mira produces a stolen lantern-oil receipt from her sleeve and grins. “You paid my tab. I’ll keep the truth in my pocket for a while.”' : 'Mira kicks a loose stone off the summit track. “You still owe me a truth,” she says. “I’ll collect on the way down.”');
  else paragraphs.push('Mira was never at your shoulder to spot the safe footing. You found the way anyway, and it cost time.');
  if (party.includes('oren')) paragraphs.push(book ? 'Oren folds the copied ledger page into his coat like something that might yet become evidence. “The lights match the old survey,” he says. “Our survey, now.”' : 'Oren copies the beacon’s inscription by lantern light. “I have three readings of this,” he says. “I am keeping all of them.”');
  else paragraphs.push('The runes on the beacon have never been read. They look, in the dawn, like a question.');
  if (party.length < 3) paragraphs.push(`${party.length === 0 ? 'You stood alone' : party.length === 1 ? 'Only one companion stood with you' : 'Two companions stood with you'} on the summit${state.roster.length > party.length ? `; ${state.roster.length - party.length} more waited in reserve` : ''}. The village will hear the story differently.`);
  paragraphs.push('In the morning, the Mitchell Inn puts a lantern in every window. The Lantern Road has never needed to be perfect. It only needed someone to walk it.');
  const rank = state.roster.length === 4 ? 'Lantern-bearer of the Four' : state.roster.length >= 2 ? 'Roadwarden of Bald Hill' : 'Lone Lamplighter';
  return { title, paragraphs, rank, party, choices: { mercy, weight, tab, book }, stats: { level: state.level, gold: state.gold, xp: state.xp, embers: Object.values(state.embers).filter(Boolean).length, camped: !!state.flags.camped } };
}
export function lightBeacon(state) {
  if (!state.flags.wardenDefeated || !state.embers.hearth || !state.embers.road || !state.embers.dawn) return { ok: false, message: 'All three embers must burn before the beacon will take them.' };
  state.flags.beaconLit = true; state.stage = 'complete'; state.time = 5 * 60 + 40; state.ending = endingFor(state);
  addLog(state, 'The beacon on Bald Hill burns. The Lantern Road is lit.');
  return { ok: true, ending: state.ending };
}

// Save/restore: combat is deliberately not serialised, so resuming reloads before the last fight.
export function snapshot(state) {
  const { combat, ...rest } = state;
  return JSON.parse(JSON.stringify(rest));
}
export function restoreSnapshot(saved) {
  if (!saved || saved.version !== SAVE_VERSION || !STAGES.has(saved.stage)) return null;
  const base = createInitialState(), s = JSON.parse(JSON.stringify(saved));
  const merged = { ...base, ...s };
  merged.flags = { ...base.flags, ...(s.flags || {}) };
  merged.choices = { ...base.choices, ...(s.choices || {}) };
  merged.embers = { ...base.embers, ...(s.embers || {}) };
  merged.inventory = { ...base.inventory, ...(s.inventory || {}) };
  merged.visited = { ...base.visited, ...(s.visited || {}) };
  merged.companions = Object.fromEntries(COMPANION_ORDER.map((id) => [id, { ...base.companions[id], ...((s.companions || {})[id] || {}) }]));
  merged.party = Array.isArray(s.party) ? s.party.filter((id) => COMPANIONS[id]) : [];
  merged.roster = Array.isArray(s.roster) ? s.roster.filter((id) => COMPANIONS[id]) : [...merged.party];
  // Keep active party within canon (player + three) and always a subset of the roster.
  merged.party = merged.party.filter((id) => merged.roster.includes(id)).slice(0, ACTIVE_PARTY_LIMIT);
  for (const id of merged.roster) if (merged.party.length < ACTIVE_PARTY_LIMIT && !merged.party.includes(id)) merged.party.push(id);
  merged.memory = Array.isArray(s.memory) ? s.memory.slice(-12) : [];
  merged.log = Array.isArray(s.log) ? s.log.slice(0, 60) : [];
  merged.defeated = s.defeated && typeof s.defeated === 'object' ? s.defeated : {};
  merged.combat = null;
  if (!Number.isFinite(merged.hp)) merged.hp = base.hp; merged.hp = Math.max(0, Math.min(merged.maxHp || base.maxHp, merged.hp));
  return merged;
}
