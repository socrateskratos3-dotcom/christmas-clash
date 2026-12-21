// Deterministic auto-battle simulator for Christmas Clash Idle RPG.
// Input: two parties of 5 fighter objects (data/fighters.json), optional stat multipliers and levels.
// Roles: CASTER/ANGEL cast ranged spells (E is an area spell), TANK/BRAWLER fight point-blank on the front line,
// RUSHER (assassin) always hunts the weakest enemy. Skills unlock by fighter level.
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

const TICK = 0.1; // seconds per simulation step
const MAX_TIME = 180; // seconds before a draw
const KEYS = ['Q', 'W', 'E', 'R'];
const SKILL_UNLOCK = { Q: 1, W: 5, E: 10, R: 20 }; // fighter level needed per skill
const RANGED = { CASTER: true, ANGEL: true };
const COMBO_WINDOW = 1.6, COMBO_BONUS = 0.5; // third cast of the combo order deals +50%
const SPECIAL_METER = 120, SPECIAL_DMG = 25; // meter fills from damage dealt; super hits every foe
const AOE_FACTOR = 0.6; // caster area spell damage on every enemy

function makeUnit(f, side, idx, mult, level) {
  const hp = f.hp * (mult.hp || 1);
  const power = f.power * (mult.power || 1);
  const skills = {};
  for (const k of KEYS) {
    const s = f.skills[k];
    if (!s || level < SKILL_UNLOCK[k]) continue;
    const d = parseDamage(s.damage);
    skills[k] = { ...d, cd: (s.cooldown || 1) / (mult.speed || 1), ready: 0, type: s.type, name: s.name };
  }
  const combo = (f.extra || []).find((e) => e.type === 'Combo');
  const seq = combo ? combo.key.split('-').join('') : null;
  return { id: f.id, name: f.name, role: f.role, side, idx, hp, maxHp: hp, power, skills, dead: false, seq, hist: [], meter: 0, level };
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
  const A = partyA.map((f, i) => makeUnit(f, 0, i, multA, lv(opts.levelsA, i)));
  const B = partyB.map((f, i) => makeUnit(f, 1, i, multB, lv(opts.levelsB, i)));
  const log = [];
  const ev = []; // replay events (only when opts.record)
  let t = 0;
  const hit = (u, target, k, skill, dmg, aoe, lead) => {
    target.hp -= dmg;
    if (opts.record) ev.push({ t: +t.toFixed(2), s: u.side, i: u.idx, k, ts: target.side, ti: target.idx, d: dmg,
      hp: Math.max(0, target.hp), max: target.maxHp, role: u.role, ty: skill ? skill.type : 'Special', aoe: !!aoe, lead: !!lead });
    u.meter += dmg;
    if (target.hp <= 0 && !target.dead) {
      target.dead = true;
      log.push({ t: +t.toFixed(1), killer: u.name, victim: target.name });
    }
  };
  while (t < MAX_TIME) {
    t += TICK;
    for (const u of [...A, ...B]) {
      if (u.dead) continue;
      const foes = (u.side === 0 ? B : A).filter((x) => !x.dead);
      if (!foes.length) break;
      // use the first ready skill, in Q-W-E-R order
      for (const k of KEYS) {
        const s = u.skills[k];
        if (!s || s.ready > t) continue;
        const target = pickTarget(u, foes, rng);
        let dmg = s.hits * s.per * u.power * (0.9 + rng() * 0.2);
        u.hist.push({ k, t });
        u.hist = u.hist.filter((h) => t - h.t <= COMBO_WINDOW).slice(-3);
        if (u.seq && u.hist.length === 3 && u.hist.map((h) => h.k).join('') === u.seq) {
          dmg += dmg * COMBO_BONUS; u.hist = [];
          log.push({ t: +t.toFixed(1), combo: u.name });
        }
        s.ready = t + s.cd;
        if (RANGED[u.role] && k === 'E') {
          // area spell: every enemy takes a share
          foes.forEach((foe, n) => hit(u, foe, k, s, dmg * AOE_FACTOR, true, n === 0));
        } else hit(u, target, k, s, dmg, false, true);
        if (u.meter >= SPECIAL_METER) {
          u.meter = 0;
          for (const foe of foes) {
            if (foe.dead) continue;
            hit(u, foe, 'X', null, SPECIAL_DMG * u.power, true, false);
          }
          u.meter = 0;
          log.push({ t: +t.toFixed(1), special: u.name });
        }
        break;
      }
    }
    if (!A.some((x) => !x.dead) || !B.some((x) => !x.dead)) break;
  }
  const aAlive = A.filter((x) => !x.dead).length;
  const bAlive = B.filter((x) => !x.dead).length;
  let winner = 'draw';
  if (aAlive && !bAlive) winner = 'A';
  else if (bAlive && !aAlive) winner = 'B';
  return { winner, time: +t.toFixed(1), aAlive, bAlive, log, ev, units: { A: A.map((x) => x.maxHp), B: B.map((x) => x.maxHp) } };
}

const api = { simulate, mulberry32, parseDamage, SKILL_UNLOCK };
if (typeof module !== 'undefined') module.exports = api;
else window.Sim = api;
