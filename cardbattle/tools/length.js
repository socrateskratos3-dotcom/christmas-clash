// Measures battle length for a few hpScale values with a simple greedy player (attacks first, focus the weakest enemy).
const CB = require('../engine.js'), FI = require('../fighters.json');
function rt(seed) { let s = seed >>> 0; const r = () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296; const p = [], cp = {};
  while (p.length < 3) { const f = FI[Math.floor(r() * FI.length)]; if (!p.includes(f)) p.push(f); }
  return p.map(f => { const pool = CB.CARDS.filter(c => c.cls === f.cls || r() < .3).map(c => c.id), cards = [];
    while (cards.length < 4) { const id = pool[Math.floor(r() * pool.length)]; if (!cards.includes(id) && (cp[id] || 0) < 2) { cards.push(id); cp[id] = (cp[id] || 0) + 1; } } return Object.assign({}, f, { cards }); }); }
function greedy(b, side) {
  const t = b.teams[side], o = b.teams[1 - side]; let e = t.energy; const picks = [], seen = {};
  const dmg = c => c.fx.filter(x => x.k === 'dmg').reduce((a, x) => a + x.v * x.hits, 0) * (c.tgt === 'EA' ? 2 : 1);
  const score = h => { const c = CB.BY_ID[h.card]; return dmg(c) / Math.max(0.5, c.cost) + (c.cat === 'Defense' ? 5 : 0); };
  const tg = o.fighters.filter(f => f.alive).sort((a, b) => a.hp - b.hp)[0];
  for (const h of t.hand.slice().sort((a, b) => score(b) - score(a))) {
    const c = CB.BY_ID[h.card], f = t.fighters[h.owner]; if (!f.alive || (c.cat === 'Ultimate' && f.st.some(s => s.k === 'silence'))) continue;
    const cost = c.cost + (!seen[f.i] && f.st.some(s => s.k === 'jam') ? 1 : 0) - (c.cat === 'Ultimate' && f.hype >= 100 ? 1 : 0); if (cost > e || cost < 0) continue;
    const al = t.fighters.filter(x => x.alive); const p = { uid: h.uid, tgt: c.tgt === 'E' ? tg.i : c.tgt === 'A' ? al[0].i : null };
    if (c.fx.some(x => x.k === 'forcetarget')) p.extra = al[0].i; if (c.fx.some(x => x.k === 'transfershield')) { const x = al.find(y => y.i !== p.tgt); if (!x) continue; p.extra = x.i; }
    picks.push(p); e -= cost; seen[f.i] = 1; }
  return picks;
}
for (const sc of [0.6, 0.8, 1.0, 1.3, 1.6]) { const r = []; for (let i = 0; i < 400; i++) { const b = CB.create(rt(i * 2 + 1), rt(i * 2 + 2), 5000 + i, { hpScale: sc });
  while (!b.winner) CB.resolveRound(b, greedy(b, 0), greedy(b, 1)); r.push(b.round); } r.sort((a, b) => a - b);
  console.log('hpScale', sc, '-> rounds median', r[200], 'p10', r[40], 'p90', r[360]); }
