// Adventure stages and the daily gauntlet: fixed CPU teams built from a seed, so everyone faces the same enemies.
(function () {
  'use strict';
  const CB = window.CardBattle, FI = window.CC_FIGHTERS, CARDS = CB.CARDS;
  const STAGES = [
    { name: 'Intern Lobby', cls: 'Rusher', lv: 'easy', hp: 0.9 }, { name: 'The Mailroom', cls: 'Brawler', lv: 'easy', hp: 0.95 },
    { name: 'Cubicle Maze', cls: 'Caster', lv: 'easy', hp: 1 }, { name: 'Break Room Brawl', cls: 'Brawler', lv: 'normal', hp: 1 },
    { name: 'BOSS: Middle Manager', cls: 'Tank', lv: 'normal', hp: 1.15, boss: 1 }, { name: 'HR Department', cls: 'Caster', lv: 'normal', hp: 1 },
    { name: 'Server Closet', cls: 'Rusher', lv: 'normal', hp: 1.05 }, { name: 'Finance Floor', cls: 'Tank', lv: 'hard', hp: 1 },
    { name: 'Executive Suite', cls: 'Caster', lv: 'hard', hp: 1.1 }, { name: 'BOSS: The CEO', cls: 'Brawler', lv: 'hard', hp: 1.3, boss: 1 },
    { name: 'Stairwell', cls: 'Rusher', lv: 'hard', hp: 1.12 }, { name: 'Copy Room', cls: 'Caster', lv: 'hard', hp: 1.15 },
    { name: 'Payroll Office', cls: 'Tank', lv: 'hard', hp: 1.18 }, { name: 'Loading Dock', cls: 'Brawler', lv: 'hard', hp: 1.2 },
    { name: 'BOSS: Regional Director', cls: 'Tank', lv: 'hard', hp: 1.4, boss: 1 },
    { name: 'Legal Wing', cls: 'Caster', lv: 'hard', hp: 1.25 }, { name: 'Server Room', cls: 'Rusher', lv: 'hard', hp: 1.27 },
    { name: 'Boardroom Hallway', cls: 'Brawler', lv: 'hard', hp: 1.3 }, { name: 'Rooftop Garden', cls: 'Tank', lv: 'hard', hp: 1.35 },
    { name: 'BOSS: The Founder', cls: 'Caster', lv: 'hard', hp: 1.6, boss: 1 }];
  const PAY = [40, 40, 50, 60, 150, 70, 80, 90, 100, 300, 110, 120, 130, 140, 400, 150, 160, 170, 180, 500], DAILY = [0, 20, 50, 90, 140, 220];
  const rng = seed => { let s = seed >>> 0 || 1; return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296; };
  const hash = str => { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };

  function hand(f, r, o, used) {
    const own = CARDS.filter(c => c.cls === f.cls || (f.cls === 'Angel' && (c.cls === 'Caster' || c.cls === 'Brawler'))), h = [];
    const take = cats => { const pool = own.filter(c => cats.includes(c.cat) && (o.leg || c.rarity !== 'Legendary') && (used[c.id] || 0) < 2 && !h.includes(c.id)); if (pool.length) { const c = pool[Math.floor(r() * pool.length)]; h.push(c.id); used[c.id] = (used[c.id] || 0) + 1; } };
    take(['Attack']); take(['Defense', 'Support']); take(['Debuff & Control', 'Support']); take(r() < o.ult ? ['Ultimate'] : ['Attack', 'Defense']);
    while (h.length < 4) take(['Attack', 'Defense', 'Support', 'Debuff & Control', 'Ultimate']);
    return h;
  }
  // focus: class most of the team comes from; o: { hp, leg, ult }
  function team(seed, focus, o) {
    const r = rng(seed), ids = [], pickBy = cls => { const p = FI.filter(f => (!cls || f.cls === cls) && !ids.includes(f.id)); return p[Math.floor(r() * p.length)].id; };
    ids.push(pickBy(focus)); ids.push(pickBy(focus)); ids.push(pickBy(r() < 0.5 ? null : focus));
    const used = {};
    return ids.map(id => { const f = FI.find(x => x.id === id); return Object.assign({}, f, { hp: Math.round(f.hp * (o.hp || 1)), cards: hand(f, r, o, used) }); });
  }
  const stageTeam = i => { const s = STAGES[i - 1]; return team(7000 + i * 131, s.cls, { hp: s.hp, leg: !!s.boss, ult: s.boss ? 0.9 : 0.4 }); };
  const CLS4 = ['Rusher', 'Brawler', 'Tank', 'Caster'];
  function dailyTeam(day, i) {   // i = 0..4
    const seed = hash(day + ':' + i), lv = ['easy', 'normal', 'normal', 'hard', 'hard'][i], hp = [0.95, 1, 1.05, 1.1, 1.2][i];
    return { team: team(seed, CLS4[seed % 4], { hp, leg: i >= 3, ult: 0.3 + i * 0.15 }), lv };
  }
  const today = () => new Date().toISOString().slice(0, 10);
  window.CBPVE = { STAGES, PAY, DAILY, stageTeam, dailyTeam, today };
})();
