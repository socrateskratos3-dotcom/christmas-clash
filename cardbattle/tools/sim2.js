// node tools/sim2.js [battles] : random teams drawing from base + Office Party cards; reports win rate per party card and per fighter (signature included).
const CB = require('../engine.js'), CPU = require('../cpu.js'), FI = require('../fighters.json');
const N = +process.argv[2] || 5000; let seed = 4242; const r = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
const ALL = CB.CARDS.concat(CB.CHAOS_CARDS);
function rt() { const p = [], cp = {}; while (p.length < 3) { const f = FI[Math.floor(r() * FI.length)]; if (!p.includes(f)) p.push(f); }
  return p.map(f => { const pool = ALL.filter(c => c.cls === f.cls || r() < .3).map(c => c.id), cards = [];
    while (cards.length < 4) { const id = pool[Math.floor(r() * pool.length)]; if (!cards.includes(id) && (cp[id] || 0) < 2) { cards.push(id); cp[id] = (cp[id] || 0) + 1; } } return Object.assign({}, f, { cards }); }); }
const card = {}, fig = {}; const bump = (m, k, w) => { const o = m[k] || (m[k] = { n: 0, w: 0 }); o.n++; o.w += w; };
for (let i = 0; i < N; i++) { const T = [rt(), rt()], s = CB.create(T[0], T[1], 900 + i, {});
  while (!s.winner) CB.resolveRound(s, CPU.pick(s, 0, 'normal'), CPU.pick(s, 1, 'normal'));
  if (s.winner === 'draw') continue;
  T.forEach((tm, side) => { const w = s.winner === String(side) ? 1 : 0, seen = new Set(); tm.forEach(f => { bump(fig, f.id, w); f.cards.forEach(c => { if (!seen.has(c)) { seen.add(c); bump(card, c, w); } }); }); }); }
const row = (k, o) => ({ k, n: o.n, wr: +(100 * o.w / o.n).toFixed(1) });
const base = Object.entries(card).filter(([k]) => +k <= 100).map(([k, o]) => 100 * o.w / o.n), avg = base.reduce((a, b) => a + b, 0) / base.length;
const party = Object.entries(card).filter(([k]) => +k > 200).map(([k, o]) => row(k, o)).sort((a, b) => b.wr - a.wr);
const F = Object.entries(fig).map(([k, o]) => row(k, o)).sort((a, b) => b.wr - a.wr);
const nm = id => (CB.BY_ID ? CB.BY_ID[id] : null);
console.log('base avg WR', avg.toFixed(1));
console.log('party top', JSON.stringify(party.slice(0, 8)));
console.log('party bottom', JSON.stringify(party.slice(-8)));
console.log('fighters top', JSON.stringify(F.slice(0, 6)), 'bottom', JSON.stringify(F.slice(-6)));
console.log('fighter wr spread', F[0].wr, F[F.length - 1].wr);
