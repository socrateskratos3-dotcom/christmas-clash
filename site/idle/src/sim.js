// Deterministic turn-based auto-battle simulator for Christmas Clash Idle RPG.
// Each round every living fighter acts once, fastest Speed first. Roles: CASTER/ANGEL cast ranged spells
// (E is an area spell), TANK/BRAWLER fight point-blank on the front line, RUSHER (assassin) hunts the weakest enemy.
// Skills unlock by fighter level. Skill cooldowns are counted in rounds.
'use strict';

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// "3x8.4" -> 3 hits of 8.4; "14" -> 1 hit of 14
function parseDamage(s) {
  if (s === undefined || s === null || s === '') return { hits: 0, per: 0 };
  const m = String(s).match(/^(\d+)x([\d.]+)$/);
  if (m) return { hits: +m[1], per: +m[2] };
  return { hits: 1, per: parseFloat(s) || 0 };
}

const MAX_ROUNDS = 40; // rounds before a draw
const KEYS = ['R', 'E', 'W', 'Q']; // priority: strongest ready skill first
const SKILL_UNLOCK = { Q: 1, W: 5, E: 10, R: 20 }; // fighter level needed per skill
const TURN_CD = { Q: 1, W: 2, E: 3, R: 5 }; // cooldown in rounds
const RANGED = { CASTER: true, ANGEL: true };
const COMBO_BONUS = 0.5; // third skill of the combo order in a row deals +50%
const SPECIAL_METER = 120, SPECIAL_DMG = 25; // meter fills from damage dealt; super hits every foe
const AOE_FACTOR = 0.6; // caster area spell damage on every enemy
const DMG_SCALE = 2; // global damage tuning per action
const BASE_SPEED = { RUSHER: 120, ANGEL: 105, CASTER: 100, BRAWLER: 95, TANK: 85 };

// Speed stat of a fighter (gear and boots multiply it). Highest speed acts first each round.
const baseSpeed = (f) => (BASE_SPEED[f.role] || 90) + ((f.id * 7) % 11);

function makeUnit(f, side, idx, mult, level) {
  const hp = f.hp * (mult.hp || 1);
  const power = f.power * (mult.power || 1);
  const skills = {};
  for (const k of KEYS) {
    const s = f.skills[k];
    if (!s || level < SKILL_UNLOCK[k]) continue;
    const d = parseDamage(s.damage);
    skills[k] = { ...d, ready: Math.max(0, TURN_CD[k] - 2), type: s.type, name: s.name };
  }
  const combo = (f.extra || []).find((e) => e.type === 'Combo');
  const seq = combo ? combo.key.split('-').join('') : null;
  return { id: f.id, name: f.name, role: f.role, side, idx, hp, maxHp: hp, power, skills, dead: false, seq, hist: [], meter: 0, level,
    spd: baseSpeed(f) * (mult.speed || 1) };
}

// Who a unit attacks: assassins take the weakest (lowest HP), melee take the front line, casters pick freely.
function pickTarget(u, foes, rng) {
  if (u.role === 'RUSHER') return foes.reduce((a, b) => (b.hp < a.hp ? b : a));
  if (RANGED[u.role]) return foes[Math.floor(rng() * foes.length)];
  return foes.reduce((a, b) => (b.idx < a.idx ? b : a)); // lowest idx = front row
}

function simulate(partyA, partyB, opts = {}) {
  const rng = mulberry32(opts.seed ?? 1);
  const multA = opts.multA || {}, multB = opts.multB || {};
  const lv = (l, i) => (Array.isArray(l) ? l[i] : l) ?? 99;
  const mu = (m, i) => (Array.isArray(m) ? m[i] || {} : m); // a side multiplier, or one per unit (online builds)
  const A = partyA.map((f, i) => makeUnit(f, 0, i, mu(multA, i), lv(opts.levelsA, i)));
  const B = partyB.map((f, i) => makeUnit(f, 1, i, mu(multB, i), lv(opts.levelsB, i)));
  const log = [];
  const ev = []; // replay events (only when opts.record)
  const rounds = []; // acting order of each round
  let n = 0, round = 0;
  // Optional per-unit mods (gear stats and passives). A separate random stream keeps units without mods bit-identical.
  const rng2 = mulberry32((opts.seed ?? 1) ^ 0x5bd1e995);
  const mA = opts.modsA || [], mB = opts.modsB || [];
  A.forEach((x, i) => { x.mods = mA[i] || null; }); B.forEach((x, i) => { x.mods = mB[i] || null; });
  const hit = (u, target, k, skill, dmg, aoe, lead) => {
    let miss = false, crit = false, surv = false;
    if (u.mods || target.mods) {
      const um = u.mods, tm = target.mods;
      if (um) {
        if (um.crit && rng2() < um.crit) { dmg *= 1 + (um.critDmg || 0.5); crit = true; }
        if (um.boss && opts.boss && target.side === 1) dmg *= 1 + um.boss;
        if (um.lowHp && target.hp / target.maxHp < um.lowHp.thr) dmg *= 1 + um.lowHp.bonus;
        if (um.selfLow && u.hp / u.maxHp < um.selfLow.thr) dmg *= 1 + um.selfLow.bonus;
        if (um.first && !u.opened) { dmg *= 1 + um.first; u.opened = true; }
      }
      if (tm) {
        if (tm.evade && rng2() < tm.evade) { dmg = 0; miss = true; }
        else { let dr = (tm.dr || 0) * (1 - ((um && um.pen) || 0)); if (tm.lowDr && target.hp / target.maxHp < tm.lowDr.thr) dr += tm.lowDr.dr; dmg *= 1 - Math.min(0.75, dr); }
      }
    }
    target.hp -= dmg;
    if (target.hp <= 0 && target.mods && target.mods.survive && !target.survived) { target.survived = true; target.hp = target.maxHp * target.mods.survive; surv = true; }
    if (opts.record) ev.push({ n, r: round, k, s: u.side, i: u.idx, ts: target.side, ti: target.idx, d: dmg,
      hp: Math.max(0, target.hp), max: target.maxHp, role: u.role, ty: skill ? skill.type : 'Special', aoe: !!aoe, lead: !!lead, ...(miss ? { miss: 1 } : {}), ...(crit ? { crit: 1 } : {}), ...(surv ? { surv: 1 } : {}) });
    u.meter += dmg;
    if (target.hp <= 0 && !target.dead) {
      target.dead = true;
      log.push({ r: round, killer: u.name, victim: target.name });
    }
  };
  while (round < MAX_ROUNDS) {
    round++;
    const order = [...A, ...B].filter((x) => !x.dead).sort((a, b) => b.spd - a.spd || a.side - b.side || a.idx - b.idx);
    rounds.push(order.map((u) => ({ s: u.side, i: u.idx, sp: Math.round(u.spd) })));
    for (const u of order) {
      if (u.dead) continue;
      const foes = (u.side === 0 ? B : A).filter((x) => !x.dead);
      if (!foes.length) break;
      const k = KEYS.find((key) => u.skills[key] && u.skills[key].ready <= round);
      if (!k) continue;
      n++;
      const s = u.skills[k];
      const target = pickTarget(u, foes, rng);
      let dmg = s.hits * s.per * u.power * DMG_SCALE * (0.9 + rng() * 0.2);
      u.hist.push(k); u.hist = u.hist.slice(-3);
      if (u.seq && u.hist.length === 3 && u.hist.join('') === u.seq) {
        dmg += dmg * COMBO_BONUS; u.hist = [];
        log.push({ r: round, combo: u.name });
      }
      s.ready = round + TURN_CD[k];
      if (RANGED[u.role] && k === 'E') {
        foes.forEach((foe, c) => hit(u, foe, k, s, dmg * AOE_FACTOR, true, c === 0)); // area spell: every enemy takes a share
      } else {
        hit(u, target, k, s, dmg, false, true);
        const ex = u.mods && u.mods.extra;
        if (ex && round >= (u.extraReady || 0) && !target.dead && rng2() < ex.chance) { u.extraReady = round + ex.cd; hit(u, target, k, s, dmg * ex.mult, false, false); }
      }
      if (u.meter >= SPECIAL_METER) {
        for (const foe of foes) if (!foe.dead) hit(u, foe, 'X', null, SPECIAL_DMG * u.power * DMG_SCALE, true, false);
        u.meter = 0;
        log.push({ r: round, special: u.name });
      }
    }
    if (!A.some((x) => !x.dead) || !B.some((x) => !x.dead)) break;
  }
  const aAlive = A.filter((x) => !x.dead).length;
  const bAlive = B.filter((x) => !x.dead).length;
  let winner = 'draw';
  if (aAlive && !bAlive) winner = 'A';
  else if (bAlive && !aAlive) winner = 'B';
  return { winner, time: round, actions: n, aAlive, bAlive, log, ev, rounds,
    units: { A: A.map((x) => x.maxHp), B: B.map((x) => x.maxHp) }, speeds: { A: A.map((x) => Math.round(x.spd)), B: B.map((x) => Math.round(x.spd)) } };
}

const api = { simulate, mulberry32, parseDamage, SKILL_UNLOCK, baseSpeed, TURN_CD };
if (typeof module !== 'undefined') module.exports = api;
else window.Sim = api;
