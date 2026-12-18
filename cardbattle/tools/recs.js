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
const t0 = Date.now(), CF = '/tmp/recs-st.json', cached = process.env.USECACHE && fs.existsSync(CF);
if (cached) Object.assign(st, JSON.parse(fs.readFileSync(CF)));
for (let i = 0; i < (cached ? 0 : N); i++) { const T = [rt(), rt()], w = play(T, 5000 + i); if (w === 'draw') continue;
  T.forEach((tm, side) => { const win = w === String(side) ? 1 : 0; tm.forEach(f => f.cards.forEach(c => bump(c + ':' + (byId[c].cls === f.cls || byId[c].only === f.id ? 1 : 0), win))); }); }
if (!cached) fs.writeFileSync(CF, JSON.stringify(st));
console.error('sim s', (Date.now() - t0) / 1000);
const wr = (id, m) => { const o = st[id + ':' + m]; return o && o.n >= 30 ? o.w / o.n : null; };
const gl = {}; ALL.forEach(c => { let a = wr(c.id, 1), b = wr(c.id, 0); gl[c.id] = a ?? b ?? .5; });
const top = ALL.map(c => ({ id: c.id, wr: +(100 * gl[c.id]).toFixed(1) })).sort((a, b) => b.wr - a.wr);
const out = { battles: N, top: top.slice(0, 40), fighters: {} };
// ---- synergy rules (pair -> [points, reason]) ----
const has = (c, k, f) => c.fx.some(o => o.k === k && (!f || f(o))), stat = (c, n) => c.fx.some(o => o.k === 'status' && o.name === n);
const dmgOf = c => c.fx.reduce((a, o) => a + (o.k === 'dmg' ? o.v * (o.hits || 1) : 0), 0);
const big = c => dmgOf(c) >= 30 || has(c, 'execute'), ult = c => c.cat === 'Ultimate' || (c.cost === 3 && dmgOf(c) >= 40);
const defn = c => has(c, 'shield') || has(c, 'taunt') || has(c, 'intercept') || has(c, 'evade') || has(c, 'incomingreduce');
const R = [
  (a, b) => (stat(a, 'mark') && big(b)) ? [3, a.name + ' marks the target so ' + b.name + ' hits harder'] : null,
  (a, b) => (has(a, 'hype', o => o.v >= 10) && ult(b)) ? [3, a.name + ' builds Hype for ' + b.name] : null,
  (a, b) => (has(a, 'energynext') && b.cost === 3) ? [3, a.name + ' gives Energy next round to afford ' + b.name] : null,
  (a, b) => ((has(a, 'retaliate') || has(a, 'reflect')) && defn(b)) ? [3, b.name + ' keeps the fighter alive while ' + a.name + ' punishes attackers'] : null,
  (a, b) => (has(a, 'anger') && (has(b, 'dmg', o => (o.hits || 1) >= 2) || has(b, 'retaliate'))) ? [2, a.name + ' stacks Anger and ' + b.name + ' cashes it in'] : null,
  (a, b) => (has(a, 'nextattackbonus') && big(b)) ? [2, a.name + ' boosts ' + b.name] : null,
  (a, b) => (has(a, 'removeshield') && big(b)) ? [1.5, a.name + ' strips Shield before ' + b.name] : null,
  (a, b) => (has(a, 'atkmod', o => o.v < 0) && defn(b)) ? [1.5, a.name + ' weakens enemies and ' + b.name + ' soaks the rest'] : null,
  (a, b) => ((stat(a, 'stun') || stat(a, 'silence') || has(a, 'disablenext')) && ult(b)) ? [1.5, a.name + ' shuts down an enemy while ' + b.name + ' lands'] : null,
  (a, b) => (has(a, 'draw') && ult(b)) ? [1, a.name + ' digs for ' + b.name] : null,
];
const syn = (a, b) => { let p = 0; const why = []; R.forEach(r => { const x = r(a, b) || r(b, a); if (x) { p += x[0]; why.push(x[1]); } }); return [p, why]; };
const oldBuilds = {};
FI.forEach(f => { const pool = poolOf(f), sc = c => { const m = (c.cls === f.cls || c.only === f.id) ? 1 : 0; return wr(c.id, m) ?? (m ? gl[c.id] : (gl[c.id] - .04)); };
  const ranked = pool.map(c => ({ c, s: sc(c) })).sort((a, b) => b.s - a.s);
  const search = rk => { const cand = rk.slice(0, 26), WS = 1.0, need3 = rk.slice(0, 26).some(x => x.c.cost === 3); let best = null;
  for (let a = 0; a < cand.length; a++) for (let b = a + 1; b < cand.length; b++) for (let c = b + 1; c < cand.length; c++) for (let d = c + 1; d < cand.length; d++) {
    const h = [cand[a], cand[b], cand[c], cand[d]], co = h.map(x => x.c.cost); if (!co.includes(2) || !co.includes(1) || (need3 && !co.includes(3))) continue; if (co.filter(x => x === 3).length > 2) continue;
    let sy = 0; for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) sy += syn(h[i].c, h[j].c)[0];
    const sc2 = h.reduce((t, x) => t + (x.s - .5) * 100, 0) + WS * sy; if (!best || sc2 > best.sc) best = { sc: sc2, h, sy }; }
  return best; };
  const best = search(ranked), cheap = search(ranked.filter(x => x.c.rarity === 'Common' || x.c.rarity === 'Rare'));
  const why = []; for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) why.push(...syn(best.h[i].c, best.h[j].c)[1]);
  const bw = []; for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) bw.push(...syn(cheap.h[i].c, cheap.h[j].c)[1]);
  out.fighters[f.id] = { budget: { build: cheap.h.map(x => x.c.id), wr: +(100 * cheap.h.reduce((a, x) => a + x.s, 0) / 4).toFixed(1), why: bw.slice(0, 3) }, build: best.h.map(x => x.c.id), wr: +(100 * best.h.reduce((a, x) => a + x.s, 0) / 4).toFixed(1), syn: best.sy, why: why.slice(0, 4), top: ranked.slice(0, 14).map(x => ({ id: x.c.id, wr: +(100 * x.s).toFixed(1) })) };
  // previous (WR-only) build for comparison
  const pick = [], cost = () => pick.reduce((a, x) => a + x.c.cost, 0); for (const x of ranked) { if (pick.length >= 4) break; if (x.c.cost >= 3 && pick.some(y => y.c.cost >= 3)) continue; if (cost() + x.c.cost > 6) continue; pick.push(x); } oldBuilds[f.id] = pick.map(x => x.c.id); });
if (process.env.NOVAL) { fs.writeFileSync(__dirname + '/../recs.json', JSON.stringify(out)); process.exit(0); }
// validate: new build vs old build on mirrored teams, and vs random
function mk(f, hand) { let T; for (let q = 0; q < 60; q++) { T = [rt(), rt()]; T[0][0] = Object.assign({}, f, { cards: hand }); const cp = {}; T[0].forEach(x => x.cards.forEach(c => cp[c] = (cp[c] || 0) + 1)); if (Object.values(cp).every(v => v <= 2) && T[0].filter(x => x.id === f.id).length === 1) return T; } return null; }
let W = 0, G = 0, W2 = 0, G2 = 0; FI.forEach((f, k) => { for (let j = 0; j < 100; j++) { const T = mk(f, out.fighters[f.id].build); if (!T) continue; const w = play(T, 90000 + k * 100 + j); if (w !== 'draw') { G++; if (w === '0') W++; }
  const T2 = [T[0], T[0].map(x => Object.assign({}, x))]; T2[1][T2[1].findIndex(x => x.id === f.id)].cards = oldBuilds[f.id]; const cp = {}; T2[1].forEach(x => x.cards.forEach(c => cp[c] = (cp[c] || 0) + 1)); if (Object.values(cp).some(v => v > 2)) continue; const w2 = play(T2, 190000 + k * 100 + j); if (w2 !== 'draw') { G2++; if (w2 === '0') W2++; } } });
console.error('new build vs random teams', (100 * W / G).toFixed(1) + '%', G, '| new vs old build', (100 * W2 / G2).toFixed(1) + '%', G2);
fs.writeFileSync(__dirname + '/../recs.json', JSON.stringify(out));
