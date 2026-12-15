// node tools/cpu-strength.js : plays CPU levels against each other (each matchup both ways round) to check that harder means stronger.
const CB = require('../engine.js'), CPU = require('../cpu.js'), FI = require('../fighters.json');
function rt(seed) { let s = seed >>> 0; const r = () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296; const p = [], cp = {};
  while (p.length < 3) { const f = FI[Math.floor(r() * FI.length)]; if (!p.includes(f)) p.push(f); }
  return p.map(f => { const pool = CB.CARDS.filter(c => c.cls === f.cls || r() < .3).map(c => c.id), cards = [];
    while (cards.length < 4) { const id = pool[Math.floor(r() * pool.length)]; if (!cards.includes(id) && (cp[id] || 0) < 2) { cards.push(id); cp[id] = (cp[id] || 0) + 1; } } return Object.assign({}, f, { cards }); }); }
for (const [a, b, N] of [['normal', 'easy', 200], ['hard', 'normal', 80], ['hard', 'easy', 80]]) {
  let wa = 0, wb = 0, dr = 0; const t0 = Date.now();
  for (let i = 0; i < N; i++) for (const flip of [0, 1]) {
    const T = [rt(i * 2 + 1), rt(i * 2 + 2)], lv = flip ? [b, a] : [a, b];       // side 0 and side 1 levels; the same two teams swap seats
    const s = CB.create(T[0], T[1], 9000 + i);
    while (!s.winner) CB.resolveRound(s, CPU.pick(s, 0, lv[0]), CPU.pick(s, 1, lv[1]));
    if (s.winner === 'draw') dr++; else if (lv[+s.winner] === a) wa++; else wb++;
  }
  console.log(`${a} vs ${b}: ${a} won ${wa}, ${b} won ${wb}, draws ${dr}  (${((Date.now() - t0) / 1000).toFixed(1)}s)`);
}
