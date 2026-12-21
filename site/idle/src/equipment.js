// Equipment catalog rules: slots, class compatibility, stat bonuses and set bonuses.
// Source: approved Equipment Armory design document (data/equipment.json). Pure functions, no DOM.
(function (root) {
  'use strict';
  const DATA = root.EQUIPMENT_DATA || require('../data/equipment.json');
  const SLOTS = ['main_hand', 'off_hand', 'head', 'chest', 'shoulders', 'hands', 'legs', 'feet', 'back', 'accessory', 'artifact'];
  const SLOT_NAME = { main_hand: 'Main hand', off_hand: 'Off hand', head: 'Head', chest: 'Chest', shoulders: 'Shoulders', hands: 'Hands', legs: 'Legs', feet: 'Feet', back: 'Back', accessory: 'Accessory', artifact: 'Artifact' };
  // Hero roles in this game map to the document's classes. There is no Marksman hero role.
  const ROLE_CLASS = { TANK: 'tank', BRAWLER: 'fighter', CASTER: 'mage', RUSHER: 'assassin', ANGEL: 'support' };
  const ITEMS = DATA.items, SETS = DATA.sets, BY_ID = {};
  ITEMS.forEach((o) => { BY_ID[o.id] = o; });
  const SET_OF = {}; SETS.forEach((s) => s.pieces.forEach((p) => { SET_OF[p] = s.id; }));

  // Document section D: P = preferred, A = allowed, R = restricted.
  const M = { sword: 'PARRAP', greatsword: 'PARRRR', dual: 'PRRRAP', dagger: 'ARRRAP', spear: 'PARRPA', hammer: 'APRARR', bow: 'RRARPA', crossbow: 'RRRRPA',
    staff: 'RAPPRR', scepter: 'RAPPRR', grimoire: 'RRPPRR', shield: 'APRARR', heavy: 'PPRARR', medium: 'PARRPP', robes: 'RRPARR', holy: 'RAAPRR' };
  const CLS = ['fighter', 'tank', 'mage', 'support', 'marksman', 'assassin'];
  function typeKey(o) {
    const k = o.kind;
    if (o.id[0] === 'W') {
      if (/crossbow/.test(k)) return 'crossbow'; if (/bow/.test(k)) return 'bow'; if (/greatsword/.test(k)) return 'greatsword'; if (/dual blade/.test(k)) return 'dual';
      if (/dagger/.test(k)) return 'dagger'; if (/hammer/.test(k)) return 'hammer'; if (/spear/.test(k)) return 'spear'; if (/staff/.test(k)) return 'staff';
      if (/scepter/.test(k)) return 'scepter'; if (/grimoire/.test(k)) return 'grimoire'; if (/shield/.test(k)) return 'shield'; if (/sword/.test(k)) return 'sword';
    } else if (o.id[0] === 'A') {
      if (/holy/.test(k)) return 'holy'; if (/heavy/.test(k)) return 'heavy'; if (/leather|medium/.test(k)) return 'medium'; if (/robe|mage|wizard/.test(k)) return 'robes';
    }
    return null;
  }
  // Efficiency of an item for a hero role: 1 preferred, 0.85 allowed, 0 cannot equip.
  function efficiency(item, role) {
    const o = typeof item === 'string' ? BY_ID[item] : BY_ID[item.cid]; if (!o) return 1;
    const c = ROLE_CLASS[role];
    if (o.classes.includes('all') || o.classes.includes(c)) return 1;
    const t = typeKey(o); if (!t) return 0;
    const v = M[t][CLS.indexOf(c)]; return v === 'P' ? 1 : v === 'A' ? 0.85 : 0;
  }
  // Document stats feed the three multipliers the battle engine understands: hp, power, speed.
  const HP = { 'HP': 1, 'Resistance': 0.5 }; // DEF, Evasion, Crit and Penetration are real combat stats now (see modsFor)
  const PW = { 'ATK': 1, 'Magic ATK': 1, 'Skill Damage': 1, 'Accuracy': 0.5, 'Healing': 0.5, 'Energy Regen': 0.25, 'Cooldown Reduction': 0.25 };
  function toMult(stats, scale) {
    const o = { hp: 0, power: 0, speed: 0 };
    for (const [k, v] of Object.entries(stats || {})) {
      const f = v / 100 * scale;
      if (k === 'Attack Speed') o.speed += f;
      else if (k === 'All' || /^All /.test(k)) { o.hp += f; o.power += f; }
      else { o.hp += (HP[k] || 0) * f; o.power += (PW[k] || 0) * f; }
    }
    return o;
  }
  const STAR_PCT = 0.2, MAX_STARS = 5, starMult = (item) => 1 + STAR_PCT * Math.min(MAX_STARS, item.stars || 0); // each forge star adds +20% to the item's stats
  function itemBonus(item, role) { const o = BY_ID[item.cid]; return o ? toMult(o.stats, efficiency(item, role) * starMult(item)) : { hp: 0, power: 0, speed: 0 }; }
  function canEquip(item, slot, role) { const o = BY_ID[item.cid]; return !!o && o.slot === slot && efficiency(item, role) > 0; }
  // Set bonuses by distinct set pieces equipped by one hero.
  function setCounts(items) {
    const have = new Set(items.map((it) => it.cid)), c = {};
    SETS.forEach((st) => { const n = st.pieces.filter((p) => have.has(p)).length; if (n) c[st.id] = n; });
    return c;
  }
  function setStats(items) {
    const out = {}, c = setCounts(items);
    SETS.forEach((st) => (st.bonuses || []).forEach((b) => { if ((c[st.id] || 0) >= b.need) for (const [k, v] of Object.entries(b.stats)) out[k] = (out[k] || 0) + v; }));
    return out;
  }
  function setBonus(items) { return toMult(setStats(items), 1); }
  // Passive effects implemented by the battle engine. Values are proposals (the document gives no numbers) and live here only.
  const PASSIVES = {
    W017: { boss: 0.25 }, R009: { boss: 0.15 },                      // bonus damage against bosses
    W020: { lowHp: { thr: 0.3, bonus: 0.3 } }, W011: { lowHp: { thr: 0.5, bonus: 0.15 } }, // bonus damage against low-HP enemies
    R006: { selfLow: { thr: 0.4, bonus: 0.2 } },                      // bonus damage while own HP is low
    W023: { extra: { chance: 0.2, mult: 0.5, cd: 2 } },               // occasional additional strike
    A017: { lowDr: { thr: 0.4, dr: 0.15 } },                          // reduced damage below 40% HP
    A023: { first: 0.3 },                                             // first strike bonus
    W028: { survive: 0.15 }, A022: { survive: 0.3 }, X016: { survive: 0.1 }, // survive one lethal hit per battle
  };
  // Combat modifiers for one hero from equipped items (role decides efficiency) and set bonuses. null when none.
  function modsFor(items, role) {
    const st = {}, add = (stats, e) => { for (const [k, v] of Object.entries(stats)) st[k] = (st[k] || 0) + v * e; };
    const m = {}, pas = [];
    items.forEach((it) => { const o = BY_ID[it.cid], e = o ? efficiency(it, role) : 0; if (!o || !e) return; add(o.stats, e); if (PASSIVES[o.id]) pas.push(PASSIVES[o.id]); });
    add(setStats(items), 1);
    const def = (st['DEF'] || 0) + (st['Magic DEF'] || 0) + (st['Damage Reduction'] || 0) + (st['Block Rate'] || 0) + (st['Block'] || 0);
    if (def) m.dr = Math.min(0.6, def / (def + 100));
    if (st['Evasion']) m.evade = Math.min(0.5, st['Evasion'] / 100);
    if (st['Crit Rate']) { m.crit = Math.min(0.75, st['Crit Rate'] / 100); m.critDmg = 0.5 + (st['Crit Damage'] || 0) / 100; }
    if (st['Penetration']) m.pen = Math.min(0.5, st['Penetration'] / 100);
    pas.forEach((p) => { for (const [k, v] of Object.entries(p)) { if (k === 'survive') m.survive = Math.max(m.survive || 0, v); else if (typeof v === 'number') m[k] = (m[k] || 0) + v; else m[k] = v; } });
    return Object.keys(m).length ? m : null;
  }
  // Heroes can fill a slot only if the catalog has an item for it; slotless catalog entries are rejected by the validator.
  function validate() {
    const errs = [], ids = new Set();
    ITEMS.forEach((o) => { if (ids.has(o.id)) errs.push('dup ' + o.id); ids.add(o.id); if (!SLOTS.includes(o.slot)) errs.push('slot ' + o.id); if (!(o.rarity >= 0 && o.rarity <= 6)) errs.push('rarity ' + o.id); if (!o.classes.length) errs.push('classes ' + o.id); });
    SETS.forEach((s) => s.pieces.forEach((p) => { if (!ids.has(p)) errs.push('set piece ' + p); }));
    return errs;
  }
  const api = { STAR_PCT, MAX_STARS, starMult, ITEMS, SETS, BY_ID, SLOTS, SLOT_NAME, ROLE_CLASS, SET_OF, efficiency, itemBonus, canEquip, setCounts, setBonus, setStats, modsFor, PASSIVES, toMult, validate };
  root.Equipment = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
