// Progression rules: rarity, gear, gacha, fighter levels and promotion auras.
(function (root) {
  'use strict';
  const EQ = root.Equipment || (typeof require !== 'undefined' ? require('./equipment.js') : null);
  const RARITIES = [
    { id: 'common',    mult: 1,    aura: null,     color: '#bbbbbb' },
    { id: 'uncommon',  mult: 1.5,  aura: 'green',  color: '#4caf50' },
    { id: 'rare',      mult: 2.2,  aura: 'blue',   color: '#2196f3' },
    { id: 'epic',      mult: 3.2,  aura: 'violet', color: '#9c27b0' },
    { id: 'legendary', mult: 5,    aura: 'yellow', color: '#ffc107' },
    { id: 'mythic',    mult: 8,    aura: 'red',    color: '#f44336' },
    { id: 'secret',    mult: 13,   aura: 'black',  color: '#111111' },
  ];
  const SLOTS = ['head', 'armor', 'boots', 'weapon'];
  // Base stat bonus per slot (fractions), multiplied by rarity mult.
  const SLOT_STATS = {
    head:   { hp: 0.08, power: 0.04 },
    armor:  { hp: 0.20 },
    boots:  { hp: 0.05, speed: 0.04 },
    weapon: { power: 0.10 },
  };
  // Weights (percent) by source. Common to epic are frequent; legendary and above only from PvP wins or gacha.
  const DROP = {
    enemy: [70, 22, 6, 2, 0, 0, 0],
    boss:  [30, 35, 25, 10, 0, 0, 0],
    pvp:   [30, 30, 20, 12, 6, 1.8, 0.2],
    gacha: [40, 28, 17, 9, 4.5, 1.3, 0.2],
  };
  const GACHA_COST = 100, GACHA_PITY = 10; // 10th pull is guaranteed epic or better

  function pickRarity(weights, rng) {
    const total = weights.reduce((a, b) => a + b, 0);
    let r = rng() * total;
    for (let i = 0; i < weights.length; i++) { r -= weights[i]; if (r < 0) return i; }
    return weights.findIndex((w) => w > 0);
  }
  function newItem(id, slot, rarity) { return { id, slot, rarity, owner: null }; }
  function randomItem(id, source, rng, minRarity = 0) {
    let r = pickRarity(DROP[source], rng);
    if (r < minRarity) r = minRarity;
    if (EQ) { const pool = EQ.ITEMS.filter((o) => o.rarity === r), o = pool[Math.floor(rng() * pool.length)]; return { id, cid: o.id, slot: o.slot, rarity: r, owner: null }; }
    return newItem(id, SLOTS[Math.floor(rng() * SLOTS.length)], r);
  }
  function itemStats(item) {
    const m = RARITIES[item.rarity].mult, out = {};
    for (const [k, v] of Object.entries(SLOT_STATS[item.slot])) out[k] = v * m;
    return out;
  }
  const levelCost = (lvl) => 20 * lvl;
  const promoCost = (tier) => 500 * Math.pow(2, tier);
  const promoLevelReq = (tier) => 10 * (tier + 1);
  // Combined multipliers for the simulator: { hp, power, speed }
  function statsFor(save, fighterId) {
    const lvl = (save.levels && save.levels[fighterId]) || 1;
    const tier = (save.promo && save.promo[fighterId]) || 0;
    const base = (1 + 0.05 * (lvl - 1)) * (1 + 0.1 * tier);
    const s = { hp: base, power: base, speed: 1 };
    const role = root.Progress && root.Progress.roleOf ? root.Progress.roleOf(fighterId) : null, worn = [];
    for (const it of save.items || []) {
      if (it.owner !== fighterId) continue;
      if (it.cid && EQ) { worn.push(it); const b = role ? EQ.itemBonus(it, role) : EQ.toMult(EQ.BY_ID[it.cid].stats, EQ.starMult(it)); s.hp += b.hp; s.power += b.power; s.speed += b.speed; continue; }
      const st = itemStats(it);
      s.hp += st.hp || 0; s.power += st.power || 0; s.speed += st.speed || 0;
    }
    if (EQ && worn.length) { const b = EQ.setBonus(worn); s.hp += b.hp; s.power += b.power; s.speed += b.speed; }
    return s;
  }
  // Combat modifiers (defense, crit, evade, passives) for the battle engine; null when the hero has none.
  function modsFor(save, fighterId) {
    const role = root.Progress && root.Progress.roleOf ? root.Progress.roleOf(fighterId) : null;
    if (!EQ || !role) return null;
    return EQ.modsFor((save.items || []).filter((it) => it.owner === fighterId && it.cid), role);
  }
  // PvP: asynchronous saved teams. Opponents are snapshots { name, party, hp, power, speed }.
  const NAMES = ['Frost Guard', 'Candy Raiders', 'Holly Knights', 'Snow Syndicate', 'Ember Elves', 'Tinsel Titans'];
  function ghostOpponents(rating, rng, nFighters, n) {
    const out = [];
    for (let i = 0; i < n; i++) {
      const m = 0.5 + rating / 2000 + i * 0.1;
      const party = [];
      while (party.length < 5) { const id = 1 + Math.floor(rng() * nFighters); if (!party.includes(id)) party.push(id); }
      out.push({ name: NAMES[Math.floor(rng() * NAMES.length)], party, hp: m, power: m, speed: 1 + (m - 1) * 0.1 });
    }
    return out;
  }
  const ratingDelta = (won) => (won ? 25 : -15);
  function exportTeam(save, name) {
    const ids = save.party, avg = (k) => ids.reduce((s, id) => s + statsFor(save, id)[k], 0) / ids.length;
    return JSON.stringify({ name, party: ids, hp: avg('hp'), power: avg('power'), speed: avg('speed') });
  }
  function importTeam(text, nFighters) {
    const t = JSON.parse(text);
    if (!t || !Array.isArray(t.party) || t.party.length !== 5 || new Set(t.party).size !== 5) throw new Error('bad team');
    if (!t.party.every((id) => Number.isInteger(id) && id >= 1 && id <= nFighters)) throw new Error('bad fighter id');
    const num = (v) => { const x = +v; if (!(x > 0 && x < 100)) throw new Error('bad stat'); return x; };
    return { name: String(t.name || 'Imported team').slice(0, 24), party: t.party, hp: num(t.hp), power: num(t.power), speed: num(t.speed) };
  }
  root.Progress = { ghostOpponents, ratingDelta, exportTeam, importTeam, RARITIES, SLOTS, DROP, GACHA_COST, GACHA_PITY, pickRarity, randomItem, itemStats,
    levelCost, promoCost, promoLevelReq, statsFor, modsFor };
  if (typeof module !== 'undefined') module.exports = root.Progress;
})(typeof window !== 'undefined' ? window : globalThis);
