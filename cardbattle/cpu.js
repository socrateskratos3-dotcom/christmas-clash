// CPU opponent for card battles. level: 'easy' (random), 'normal' (value heuristic), 'hard' (tries the best pick sets against a guess of your hand).
(function (root, make) {
  if (typeof module === 'object' && module.exports) module.exports = make(require('./engine.js'));
  else root.CardCPU = make(root.CardBattle);
})(typeof self !== 'undefined' ? self : this, function (CB) {
  'use strict';
  const BY = CB.BY_ID;
  const has = (f, k) => f.st.some(s => s.k === k);
  const sh = f => f.shield + f.shieldOld;

  // How much one card is worth when played by `f` at `tgtF` (higher is better), in rough HP points.
  function value(S, side, f, card, tgtF) {
    const me = S.teams[side], op = S.teams[1 - side], cb = card.cls === f.cls ? 1.1 : 1;
    let v = 0, foes = op.fighters.filter(x => x.alive), al = me.fighters.filter(x => x.alive);
    const needHeal = al.reduce((a, x) => a + (x.maxHp - x.hp), 0);
    for (const o of card.fx) {
      const grp = o.on === 'self' ? 1 : (o.on === 'allies' || card.tgt === 'AA') ? al.length : (card.tgt === 'EA' ? foes.length : 1);
      switch (o.k) {
        case 'dmg': { let d = o.v * o.hits * cb * f.pow * (1 + f.st.filter(s => s.k === 'atkmod').reduce((a, s) => a + s.pct, 0) / 100);
          const x = card.tgt === 'EA' ? null : tgtF; if (x) { d = Math.min(d, x.hp + sh(x) + 10); if (x.hp + sh(x) <= d) d += 30; }   // kills are worth extra
          v += d * (card.tgt === 'EA' ? foes.length : 1); break; }
        case 'shield': v += Math.min(o.v * cb, 0.6 * 60) * 0.7 * grp; break;
        case 'heal': { const x = card.tgt === 'AA' ? null : tgtF; const miss = x ? x.maxHp - x.hp : needHeal / Math.max(1, al.length); v += Math.min(o.v * cb, miss) * 0.9 * grp; break; }
        case 'hype': v += o.v * 0.15; break;
        case 'draw': v += 10 * o.n; break;
        case 'preview': v += 8; break;
        case 'status': v += { stun: 35, silence: 14, mark: 14, burnout: 12 * o.dur, jam: 10, noheal: 8 }[o.name] * (o.chance || 1) * (card.tgt === 'EA' ? foes.length : 1); break;
        case 'atkmod': v += Math.abs(o.pct) * 0.5 * o.dur * (o.pct > 0 ? 1 : 1) * (card.tgt === 'EA' || card.tgt === 'AA' ? 2 : 1); break;
        case 'energynext': v += 18 * o.n; break; case 'energylose': v += 16 * o.n; break;
        case 'evade': v += 22; break; case 'intercept': v += 20; break; case 'taunt': v += 14; break; case 'reflect': v += 10; break; case 'retaliate': v += 14 * (o.pct / 100); break; case 'anger': v += 8 + 4 * (o.stacks || 0); break;
        case 'incomingreduce': v += o.pct * 0.6 * grp; break; case 'dmgoutmod': v += Math.abs(o.pct) * 0.5; break;
        case 'removeshield': { const s = tgtF ? sh(tgtF) : 0; v += Math.min(s, o.v === 'all' ? 99 : o.v) * 0.7; break; }
        case 'removebuffs': v += 12; break; case 'cleanse': v += f.st.length ? 14 : 2; break; case 'critimmune': v += 4; break;
        case 'execute': v += 12; break; case 'selfhp': v += o.v * 0.8; break; case 'push': case 'delay': v += 8; break;
        default: v += 8;
      }
    }
    return v;
  }
  // All pick sets (subsets of the hand that fit the energy), best-first by total value.
  function candidates(S, side, rnd, noise) {
    const t = S.teams[side], o = S.teams[1 - side], foes = o.fighters.filter(x => x.alive), al = t.fighters.filter(x => x.alive);
    const items = [];
    for (const h of t.hand) {
      const c = BY[h.card], f = t.fighters[h.owner]; if (!f.alive || (c.cat === 'Ultimate' && has(f, 'silence'))) continue;
      let best = null;
      const opts = c.tgt === 'E' ? foes : c.tgt === 'A' ? al : [null];
      for (const x of opts) { const val = value(S, side, f, c, x) * (1 + (rnd() - 0.5) * noise); if (!best || val > best.val) best = { val, tgt: x ? x.i : null }; }
      if (!best) continue;
      const p = { uid: h.uid, tgt: best.tgt, extra: undefined };
      if (c.fx.some(x => x.k === 'forcetarget')) p.extra = al.slice().sort((a, b) => b.hp - a.hp)[0].i;
      if (c.fx.some(x => x.k === 'transfershield')) { const from = al.slice().sort((a, b) => sh(b) - sh(a))[0], to = al.filter(x => x !== from).sort((a, b) => a.hp - b.hp)[0]; if (!to) continue; p.tgt = from.i; p.extra = to.i; }
      items.push({ p, val: best.val, h });
    }
    const out = [], n = items.length;
    for (let m = 1; m < (1 << n); m++) {
      const picks = [], vals = []; for (let i = 0; i < n; i++) if (m >> i & 1) { picks.push(items[i].p); vals.push(items[i].val); }
      let ok = true; try { CB.checkPicks(S, side, picks); } catch (e) { ok = false; }
      if (ok) out.push({ picks, val: vals.reduce((a, b) => a + b, 0) });
    }
    out.sort((a, b) => b.val - a.val);
    return out;
  }
  function pick(S, side, level, rng) {
    const rnd = rng || (() => CB.rnd(S));
    if (level === 'easy') return CB.autoPick(S, side, rnd);
    const cand = candidates(S, side, rnd, level === 'hard' ? 0.05 : 0.25);
    if (!cand.length) return [];
    if (level !== 'hard') return cand[0].picks;
    // hard: try the top sets against a guess of the opponent's hand, keep the best result after one round
    const guess = clone => { const op = clone.teams[1 - side], pool = op.hand.concat(op.deck); const k = op.hand.length; op.hand = []; op.deck = pool.slice();
      for (let i = 0; i < k && op.deck.length; i++) op.hand.push(op.deck.splice(Math.floor(rnd() * op.deck.length), 1)[0]); return clone; };
    let bestScore = -1e9, best = cand[0].picks;
    for (const c of cand.slice(0, 12)) {
      let sc = 0;
      for (let r = 0; r < 6; r++) {
        const sim = guess(CB.clone(S)); sim.rs = (S.rs + r * 7919 + 13) >>> 0;
        const opp = pick(sim, 1 - side, 'normal', rnd);
        try { if (side === 0) CB.resolveRound(sim, c.picks, opp); else CB.resolveRound(sim, opp, c.picks); } catch (e) { sc = -1e9; break; }
        const hp = (tm) => tm.fighters.reduce((a, f) => a + f.hp + sh(f) * 0.5, 0), kills = tm => tm.fighters.filter(f => !f.alive).length;
        sc += hp(sim.teams[side]) - hp(sim.teams[1 - side]) + 40 * (kills(sim.teams[1 - side]) - kills(sim.teams[side])) + (sim.winner === String(side) ? 500 : sim.winner === String(1 - side) ? -500 : 0);
      }
      if (sc > bestScore) { bestScore = sc; best = c.picks; }
    }
    return best;
  }
  return { pick, value, candidates };
});
