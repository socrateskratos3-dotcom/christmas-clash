// node tools/recs.js [battles] : simulates CPU battles, writes recs.json = global top cards + recommended 4-card build per fighter.
const fs = require('fs'), CB = require('../engine.js'), CPU = require('../cpu.js'), FI = require('../fighters.json');
const N = +process.argv[2] || 60000; let seed = 777; const r = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
const ALL = CB.CARDS.concat(CB.CHAOS_CARDS), SK = CB.SKIN_CARDS, byId = {}; ALL.concat(SK).forEach(c => byId[c.id] = c);
const poolOf = f => ALL.concat(SK.filter(c => c.only === f.id));
function rt() { const p = [], cp = {}; while (p.length < 3) { const f = FI[Math.floor(r() * FI.length)]; if (!p.includes(f)) p.push(f); }
  return p.map(f => { const pool = poolOf(f).filter(c => c.cls === f.cls || c.only === f.id || r() < .3).map(c => c.id), cards = [];
    while (cards.length < 4) { const id = pool[Math.floor(r() * pool.length)]; if (!cards.includes(id) && (cp[id] || 0) < 2) { cards.push(id); cp[id] = (cp[id] || 0) + 1; } } return Object.assign({}, f, { cards }); }); }
const st = {}; const bump = (k, w) => { const o = st[k] || (st[k] = { n: 0, w: 0 }); o.n++; o.w += w; };
function play(T, sd) { const s = CB.create(T[0], T[1], sd, {}); while (!s.winner) CB.resolveRound(s, CPU.pick(s, 0, 'normal'), CPU.pick(s, 1, 'normal')); return s.winner; }
const t0 = Date.now();
for (let i = 0; i < N; i++) { const T = [rt(), rt()], w = play(T, 5000 + i); if (w === 'draw') continue;
  T.forEach((tm, side) => { const win = w === String(side) ? 1 : 0; tm.forEach(f => f.cards.forEach(c => bump(c + ':' + (byId[c].cls === f.cls || byId[c].only === f.id ? 1 : 0), win))); }); }
console.error('sim s', (Date.now() - t0) / 1000);
const wr = (id, m) => { const o = st[id + ':' + m]; return o && o.n >= 30 ? o.w / o.n : null; };
const gl = {}; ALL.forEach(c => { let a = wr(c.id, 1), b = wr(c.id, 0); gl[c.id] = a ?? b ?? .5; });
const top = ALL.map(c => ({ id: c.id, wr: +(100 * gl[c.id]).toFixed(1) })).sort((a, b) => b.wr - a.wr);
const out = { battles: N, top: top.slice(0, 40), fighters: {} };
FI.forEach(f => { const pool = poolOf(f), sc = c => { const m = (c.cls === f.cls || c.only === f.id) ? 1 : 0; return wr(c.id, m) ?? (m ? gl[c.id] : (gl[c.id] - .04)); };
  const ranked = pool.map(c => ({ c, s: sc(c) })).sort((a, b) => b.s - a.s), pick = [], cost = () => pick.reduce((a, x) => a + x.c.cost, 0);
  for (const x of ranked) { if (pick.length >= 4) break; if (x.c.cost >= 3 && pick.some(y => y.c.cost >= 3)) continue; if (cost() + x.c.cost > 6) continue; pick.push(x); }
  out.fighters[f.id] = { build: pick.map(x => x.c.id), wr: +(100 * pick.reduce((a, x) => a + x.s, 0) / pick.length).toFixed(1), top: ranked.slice(0, 14).map(x => ({ id: x.c.id, wr: +(100 * x.s).toFixed(1) })) }; });
// validate: recommended hand vs random hand for 40 fighters x 120 battles
let W = 0, G = 0; FI.forEach((f, k) => { for (let j = 0; j < 80; j++) { const rb = out.fighters[f.id].build; let T; for (let q = 0; q < 50; q++) { T = [rt(), rt()]; T[0][0] = Object.assign({}, f, { cards: rb }); const cp = {}; T[0].forEach(x => x.cards.forEach(c => cp[c] = (cp[c] || 0) + 1)); if (Object.values(cp).every(v => v <= 2) && T[0].filter(x => x.id === f.id).length === 1) break; } const w = play(T, 90000 + k * 100 + j); if (w === 'draw') continue; G++; if (w === '0') W++; } });
console.error('rec build win rate vs random teams', (100 * W / G).toFixed(1) + '%', G);
fs.writeFileSync(__dirname + '/../recs.json', JSON.stringify(out));
