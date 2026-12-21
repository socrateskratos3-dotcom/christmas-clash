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
  const HP = { 'HP': 1, 'DEF': 1, 'Magic DEF': 1, 'Damage Reduction': 1, 'Block Rate': 1, 'Block': 1, 'Resistance': 0.5, 'Evasion': 0.5 };
  const PW = { 'ATK': 1, 'Magic ATK': 1, 'Skill Damage': 1, 'Crit Rate': 0.5, 'Crit Damage': 0.5, 'Penetration': 0.5, 'Accuracy': 0.5, 'Healing': 0.5, 'Energy Regen': 0.25, 'Cooldown Reduction': 0.25 };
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
  function itemBonus(item, role) { const o = BY_ID[item.cid]; return o ? toMult(o.stats, efficiency(item, role)) : { hp: 0, power: 0, speed: 0 }; }
  function canEquip(item, slot, role) { const o = BY_ID[item.cid]; return !!o && o.slot === slot && efficiency(item, role) > 0; }
  // Set bonuses by distinct set pieces equipped by one hero.
  function setCounts(items) {
    const have = new Set(items.map((it) => it.cid)), c = {};
    SETS.forEach((st) => { const n = st.pieces.filter((p) => have.has(p)).length; if (n) c[st.id] = n; });
    return c;
  }
  function setBonus(items) {
    const out = { hp: 0, power: 0, speed: 0 }, c = setCounts(items);
    SETS.forEach((s) => (s.bonuses || []).forEach((b) => { if ((c[s.id] || 0) >= b.need) { const m = toMult(b.stats, 1); out.hp += m.hp; out.power += m.power; out.speed += m.speed; } }));
    return out;
  }
  // Heroes can fill a slot only if the catalog has an item for it; slotless catalog entries are rejected by the validator.
  function validate() {
    const errs = [], ids = new Set();
    ITEMS.forEach((o) => { if (ids.has(o.id)) errs.push('dup ' + o.id); ids.add(o.id); if (!SLOTS.includes(o.slot)) errs.push('slot ' + o.id); if (!(o.rarity >= 0 && o.rarity <= 6)) errs.push('rarity ' + o.id); if (!o.classes.length) errs.push('classes ' + o.id); });
    SETS.forEach((s) => s.pieces.forEach((p) => { if (!ids.has(p)) errs.push('set piece ' + p); }));
    return errs;
  }
  const api = { ITEMS, SETS, BY_ID, SLOTS, SLOT_NAME, ROLE_CLASS, SET_OF, efficiency, itemBonus, canEquip, setCounts, setBonus, toMult, validate };
  root.Equipment = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
