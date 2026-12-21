// Deterministic auto-battle simulator for Christmas Clash Idle RPG (Phase 0).
// Input: two parties of 5 fighter objects (from data/fighters.json, optionally with stat multipliers).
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
const COMBO_WINDOW = 1.6, COMBO_BONUS = 0.5; // third cast of the combo order deals +50%
const SPECIAL_METER = 120, SPECIAL_DMG = 25; // meter fills from damage dealt; super hits every foe

function makeUnit(f, side, idx, mult = {}) {
  const hp = f.hp * (mult.hp || 1);
  const power = f.power * (mult.power || 1);
  const skills = {};
  for (const k of KEYS) {
    const s = f.skills[k];
    if (!s) continue;
    const d = parseDamage(s.damage);
    skills[k] = { ...d, cd: (s.cooldown || 1) / (mult.speed || 1), ready: 0 };
  }
  const combo = (f.extra || []).find((e) => e.type === 'Combo');
  const seq = combo ? combo.key.split('-').join('') : null;
  return { id: f.id, name: f.name, role: f.role, side, idx, hp, maxHp: hp, power, skills, dead: false, cdTimer: 0,
    seq, hist: [], meter: 0 };
}

// Damage per use = total of hits * power multiplier. Cooldown timers tick each step.
function simulate(partyA, partyB, opts = {}) {
  const seed = opts.seed ?? 1;
  const rng = mulberry32(seed);
  const multA = opts.multA || {};
  const multB = opts.multB || {};
  const A = partyA.map((f, i) => makeUnit(f, 0, i, multA));
  const B = partyB.map((f, i) => makeUnit(f, 1, i, multB));
  const log = [];
  const ev = []; // replay events (only when opts.record)
  let t = 0;
  while (t < MAX_TIME) {
    t += TICK;
    for (const u of [...A, ...B]) {
      if (u.dead) continue;
      const foes = (u.side === 0 ? B : A).filter((x) => !x.dead);
      if (!foes.length) break;
      // use the first ready skill, in Q-W-E-R order; basic cadence is the lowest-cd skill
      for (const k of KEYS) {
        const s = u.skills[k];
        if (!s || s.ready > t) continue;
        const target = foes[Math.floor(rng() * foes.length)];
        const dmg = s.hits * s.per * u.power * (0.9 + rng() * 0.2);
        let total = dmg;
        u.hist.push({ k, t });
        u.hist = u.hist.filter((h) => t - h.t <= COMBO_WINDOW).slice(-3);
        if (u.seq && u.hist.length === 3 && u.hist.map((h) => h.k).join('') === u.seq) {
          total += dmg * COMBO_BONUS; u.hist = [];
          log.push({ t: +t.toFixed(1), combo: u.name });
        }
        target.hp -= total;
        if (opts.record) ev.push({ t: +t.toFixed(2), s: u.side, i: u.idx, k, ts: target.side, ti: target.idx, d: total, hp: Math.max(0, target.hp), max: target.maxHp });
        s.ready = t + s.cd;
        u.meter += total;
        if (target.hp <= 0) {
          target.dead = true;
          log.push({ t: +t.toFixed(1), killer: u.name, victim: target.name });
        }
        if (u.meter >= SPECIAL_METER) {
          u.meter = 0;
          for (const foe of foes) {
            if (foe.dead) continue;
            foe.hp -= SPECIAL_DMG * u.power;
            if (opts.record) ev.push({ t: +t.toFixed(2), s: u.side, i: u.idx, k: 'X', ts: foe.side, ti: foe.idx, d: SPECIAL_DMG * u.power, hp: Math.max(0, foe.hp), max: foe.maxHp });
            if (foe.hp <= 0) { foe.dead = true; log.push({ t: +t.toFixed(1), killer: u.name + ' (special)', victim: foe.name }); }
          }
          log.push({ t: +t.toFixed(1), special: u.name });
        }
        break;
      }
    }
    const aAlive = A.some((x) => !x.dead);
    const bAlive = B.some((x) => !x.dead);
    if (!aAlive || !bAlive) break;
  }
  const aAlive = A.filter((x) => !x.dead).length;
  const bAlive = B.filter((x) => !x.dead).length;
  let winner = 'draw';
  if (aAlive && !bAlive) winner = 'A';
  else if (bAlive && !aAlive) winner = 'B';
  return { winner, time: +t.toFixed(1), aAlive, bAlive, log, ev, units: { A: A.map((x) => x.maxHp), B: B.map((x) => x.maxHp) } };
}

if (typeof module !== 'undefined') module.exports = { simulate, mulberry32, parseDamage };
else window.Sim = { simulate, mulberry32, parseDamage };
