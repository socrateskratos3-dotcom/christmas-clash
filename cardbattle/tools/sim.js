// node tools/sim.js [battles] [json]  : plays random teams with the normal CPU and reports win rates by card, class and fighter.
const CB = require('../engine.js'), CPU = require('../cpu.js'), FI = require('../fighters.json');
const N = +process.argv[2] || 6000, rules = process.argv[3] ? JSON.parse(process.argv[3]) : {};
let seed = 12345; const r = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
function rt() { const p = [], cp = {}; while (p.length < 3) { const f = FI[Math.floor(r() * FI.length)]; if (!p.includes(f)) p.push(f); }
  return p.map(f => { const pool = CB.CARDS.filter(c => c.cls === f.cls || r() < .3).map(c => c.id), cards = [];
    while (cards.length < 4) { const id = pool[Math.floor(r() * pool.length)]; if (!cards.includes(id) && (cp[id] || 0) < 2) { cards.push(id); cp[id] = (cp[id] || 0) + 1; } } return Object.assign({}, f, { cards }); }); }
const card = {}, fig = {}, cls = {}, rounds = [], seat = [0, 0]; let draws = 0;
const bump = (m, k, w) => { const o = m[k] || (m[k] = { n: 0, w: 0 }); o.n++; o.w += w; };
for (let i = 0; i < N; i++) {
  const T = [rt(), rt()], s = CB.create(T[0], T[1], 777 + i, rules);
  while (!s.winner) CB.resolveRound(s, CPU.pick(s, 0, 'normal'), CPU.pick(s, 1, 'normal'));
  rounds.push(s.round); if (s.winner === 'draw') { draws++; continue; } seat[+s.winner]++;
  T.forEach((tm, side) => { const w = s.winner === String(side) ? 1 : 0; const seen = new Set();
    tm.forEach(f => { bump(fig, f.id, w); bump(cls, f.cls, w); f.cards.forEach(c => { if (!seen.has(c)) { seen.add(c); bump(card, c, w); } }); }); });
}
rounds.sort((a, b) => a - b);
const pct = o => (100 * o.w / o.n);
console.log(`battles ${N} | rounds median ${rounds[N >> 1]} p10 ${rounds[Math.floor(N * .1)]} p90 ${rounds[Math.floor(N * .9)]} | seat0 ${(100 * seat[0] / (seat[0] + seat[1])).toFixed(1)}% | draws ${draws}`);
console.log('classes:', Object.entries(cls).map(([k, o]) => `${k} ${pct(o).toFixed(1)}%`).join('  '));
const cs = Object.entries(card).map(([id, o]) => ({ id: +id, n: o.n, wr: pct(o) })).sort((a, b) => b.wr - a.wr);
const nm = id => CB.BY_ID[id].name + ' (' + id + ', cost ' + CB.BY_ID[id].cost + ')';
console.log('top cards:\n ' + cs.slice(0, 10).map(c => `${c.wr.toFixed(1)}%  ${nm(c.id)}`).join('\n '));
console.log('bottom cards:\n ' + cs.slice(-10).map(c => `${c.wr.toFixed(1)}%  ${nm(c.id)}`).join('\n '));
const fs = Object.entries(fig).map(([id, o]) => ({ id, wr: pct(o) })).sort((a, b) => b.wr - a.wr);
console.log('fighters top/bottom:', fs.slice(0, 5).map(f => `#${f.id} ${f.wr.toFixed(0)}%`).join(' '), '...', fs.slice(-5).map(f => `#${f.id} ${f.wr.toFixed(0)}%`).join(' '));
require('fs').writeFileSync(__dirname + '/sim-result.json', JSON.stringify({ N, rules, cards: cs, fighters: fs }, null, 0));
