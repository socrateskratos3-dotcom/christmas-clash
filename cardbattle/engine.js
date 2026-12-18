// Christmas Clash Card Battle: deterministic 3v3 engine. No DOM, no timers, no Math.random.
// Same teams + same seed + same picks = same battle, on every device. Works in Node and in the browser.
//
// Flow:  const b = CB.create(teamA, teamB, seed);   // starts round 1 (draws, energy)
//        CB.legal(b, side)                          // what each side may pick
//        CB.resolveRound(b, picksA, picksB)         // plays the round, starts the next, returns events
//        b.winner  ('0' | '1' | 'draw' | null)
// A pick is { uid, tgt, extra }: uid of a hand card, tgt = fighter index (0..2) of the chosen target, extra = second pick for cards 51 and 79.
(function (root, make) {
  if (typeof module === 'object' && module.exports) module.exports = make(require('./cards.json').cards, require('./skincards.json').cards, require('./chaoscards.json').cards, require('./sigcards.json').cards);
  else root.CardBattle = make(root.CC_CARDS, root.CC_SKIN || [], root.CC_CHAOS || [], root.CC_SIG || []);
})(typeof self !== 'undefined' ? self : this, function (CARDS, SKIN_CARDS, CHAOS_CARDS, SIG_CARDS) {
  'use strict';
  const BY_ID = {}; CARDS.forEach(c => BY_ID[c.id] = c); SKIN_CARDS.forEach(c => BY_ID[c.id] = c); CHAOS_CARDS.forEach(c => BY_ID[c.id] = c);
  const SIG_BY = {}; SIG_CARDS.forEach(c => { BY_ID[c.id] = c; SIG_BY[c.only] = c; });   // every fighter carries its locked signature card as an automatic 5th card
  const DEFAULTS = { energy: 3, draw: 3, handMax: 6, classBonus: 0.10, critChance: 0.10, critMul: 1.5, markBonus: 0.20,
    burnout: 10, internHp: 50, internDmg: 10, hpScale: 1.0, maxRounds: 30, hypePerAction: 0, energyRamp: null, fatigueFrom: 14, fatigueDmg: 6 };
  const CARRY = new Set(['jam', 'silence', 'noheal', 'taunt', 'mark', 'forcetarget', 'nab', 'disable', 'dmgoutmod', 'stun']);   // these also cover the next round
  const DEBUFFS = new Set(['jam', 'silence', 'stun', 'mark', 'burnout', 'noheal', 'disable', 'forcetarget']);

  // ---- seeded random (state is one uint32, so battles can be saved, cloned and replayed) --------------
  function rnd(S) { let t = S.rs = (S.rs + 0x6D2B79F5) >>> 0; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
  function shuffle(S, a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd(S) * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

  // ---- setup --------------------------------------------------------------------------------------------
  // fighter spec: { id, name?, cls: Rusher|Brawler|Tank|Caster|Angel, hp, spd, pow, cards: [4 card ids] }
  function validateTeam(team) {
    if (!Array.isArray(team) || team.length !== 3) throw new Error('a team has 3 fighters');
    const copies = {};
    for (const f of team) {
      if (!f.cards || f.cards.length !== 4) throw new Error('a fighter carries 4 cards');
      if (new Set(f.cards).size !== 4) throw new Error('no duplicate card on one fighter');
      for (const id of f.cards) { if (!BY_ID[id]) throw new Error('unknown card ' + id); if (BY_ID[id].only !== undefined && BY_ID[id].only !== f.id) throw new Error('card ' + id + ' belongs to fighter ' + BY_ID[id].only); copies[id] = (copies[id] || 0) + 1; if (copies[id] > 2) throw new Error('at most 2 copies of card ' + id + ' per team'); }
    }
  }
  function mkTeam(side, team, R) {
    const fighters = team.map((s, i) => ({ i, side, id: s.id, name: s.name || ('#' + s.id), cls: s.cls, maxHp: Math.round(s.hp * R.hpScale), hp: Math.round(s.hp * R.hpScale),
      spd: s.spd, pow: s.pow, cards: s.cards.slice(), hype: 0, shield: 0, shieldOld: 0, st: [], alive: true }));
    const deck = [];
    fighters.forEach(f => { f.cards.forEach((id, k) => deck.push({ uid: side + '.' + f.i + '.' + k, card: id, owner: f.i })); if (SIG_BY[f.id]) deck.push({ uid: side + '.' + f.i + '.s', card: SIG_BY[f.id].id, owner: f.i }); });
    return { side, fighters, deck, discard: [], hand: [], energy: 0, energyNext: 0, energyLose: 0, intern: null };
  }
  function create(teamA, teamB, seed, rules) {
    validateTeam(teamA); validateTeam(teamB);
    const R = Object.assign({}, DEFAULTS, rules || {});
    const S = { rules: R, rs: (seed >>> 0) || 1, round: 0, teams: null, winner: null, phase: 'pick', log: [], tie: [[], []] };
    S.teams = [mkTeam(0, teamA, R), mkTeam(1, teamB, R)];
    S.teams.forEach(t => shuffle(S, t.deck));
    startRound(S);
    return S;
  }

  // ---- helpers ------------------------------------------------------------------------------------------
  const team = (S, side) => S.teams[side], foe = (S, side) => S.teams[1 - side];
  const alive = t => t.fighters.filter(f => f.alive);
  const hasSt = (f, k) => f.st.some(s => s.k === k);
  const getSt = (f, k) => f.st.find(s => s.k === k);
  const dropSt = (f, k) => { const i = f.st.findIndex(s => s.k === k); if (i >= 0) f.st.splice(i, 1); return i >= 0; };
  const sum = (f, k) => f.st.reduce((a, s) => a + (s.k === k ? s.pct : 0), 0);
  const totalShield = f => f.shield + f.shieldOld;
  function addSt(S, f, o) {
    const d = (CARRY.has(o.k) ? o.d + 1 : o.d);
    if (['atkmod', 'spdmod', 'accmod', 'incomingreduce', 'nexthitreduce'].includes(o.k)) { f.st.push(Object.assign({}, o, { d })); return; }
    const e = getSt(f, o.k);
    if (e) Object.assign(e, o, { d: Math.max(e.d, d) }); else f.st.push(Object.assign({}, o, { d }));
  }
  function ev(S, e) { e.r = S.round; S.log.push(e); return e; }
  function effSpd(f) { return f.spd * Math.max(0.2, 1 + sum(f, 'spdmod') / 100); }
  function isBuff(s) { return (s.k === 'atkmod' && s.pct > 0) || ['incomingreduce', 'reflect', 'retaliate', 'anger', 'evade', 'nab', 'critimmune'].includes(s.k); }
  function isDebuffed(f) { return f.st.some(s => DEBUFFS.has(s.k) || (['atkmod', 'spdmod'].includes(s.k) && s.pct < 0) || (s.k === 'accmod') || (s.k === 'dmgoutmod' && s.pct < 0)); }

  // ---- deck ---------------------------------------------------------------------------------------------
  function purgeDead(t) { const ok = x => t.fighters[x.owner].alive; t.hand = t.hand.filter(ok); t.deck = t.deck.filter(ok); t.discard = t.discard.filter(ok); }
  function drawOne(S, t) {
    if (t.hand.length >= S.rules.handMax) return null;
    if (!t.deck.length) { t.deck = shuffle(S, t.discard.filter(x => t.fighters[x.owner].alive)); t.discard = []; }
    const c = t.deck.shift(); if (c) t.hand.push(c); return c || null;
  }
  const drawN = (S, t, n) => { for (let i = 0; i < n; i++) drawOne(S, t); };

  function startRound(S) {
    S.round++;
    S.teams.forEach((t, s) => {
      purgeDead(t);
      t.energy = Math.max(0, (S.rules.energyRamp ? S.rules.energyRamp[Math.min(S.round, S.rules.energyRamp.length) - 1] : S.rules.energy) + t.energyNext - t.energyLose); t.energyNext = 0; t.energyLose = 0;
      drawN(S, t, S.rules.draw);
      S.tie[s] = t.fighters.map(() => rnd(S));
    });
    S.phase = 'pick';
  }

  // ---- picking ------------------------------------------------------------------------------------------
  function costOf(S, f, c, firstOfFighter, ultFirst) {
    let cost = c.cost;
    if (firstOfFighter && hasSt(f, 'jam')) cost += 1;
    if (c.cat === 'Ultimate' && ultFirst && f.hype >= 100) cost -= 1;
    return Math.max(0, cost);
  }
  // Every card the side can pick right now, with the cost it would have and who it can target.
  function legal(S, side) {
    const t = team(S, side), out = [];
    const seen = {}, ultSeen = {};
    t.hand.forEach(h => {
      const c = BY_ID[h.card], f = t.fighters[h.owner]; if (!f.alive) return;
      const silenced = c.cat === 'Ultimate' && hasSt(f, 'silence');
      out.push({ uid: h.uid, card: h.card, owner: h.owner, cost: costOf(S, f, c, true, c.cat === 'Ultimate'), tgt: c.tgt, playable: !silenced });
    });
    return out;
  }
  function checkPicks(S, side, picks) {
    const t = team(S, side), used = new Set(), perF = {}, ultF = {}; let spent = 0;
    for (const p of picks) {
      const h = t.hand.find(x => x.uid === p.uid); if (!h) throw new Error('card not in hand: ' + p.uid);
      if (used.has(p.uid)) throw new Error('card picked twice: ' + p.uid); used.add(p.uid);
      const c = BY_ID[h.card], f = t.fighters[h.owner]; if (!f.alive) throw new Error('fighter is defeated');
      if (c.cat === 'Ultimate' && hasSt(f, 'silence')) throw new Error('fighter is silenced');
      spent += costOf(S, f, c, !perF[f.i], c.cat === 'Ultimate' && !ultF[f.i]);
      perF[f.i] = 1; if (c.cat === 'Ultimate') ultF[f.i] = 1;
      if (c.tgt === 'E' && !(Number.isInteger(p.tgt) && foe(S, side).fighters[p.tgt])) throw new Error('pick an enemy');
      if (c.tgt === 'A' && !(Number.isInteger(p.tgt) && t.fighters[p.tgt])) throw new Error('pick an ally');
      if (c.fx.some(o => ['forcetarget', 'transfershield'].includes(o.k)) && !(Number.isInteger(p.extra) && t.fighters[p.extra])) throw new Error('this card needs a second pick');
    }
    if (spent > t.energy) throw new Error('not enough energy: ' + spent + ' > ' + t.energy);
    return spent;
  }

  // ---- damage and effects -------------------------------------------------------------------------------
  function pickRandom(S, arr) { return arr.length ? arr[Math.floor(rnd(S) * arr.length)] : null; }
  function ko(S, f) {
    if (!f.alive || f.hp > 0) return; f.alive = false; f.hp = 0; f.shield = f.shieldOld = 0; f.st = [];
    ev(S, { t: 'ko', side: f.side, f: f.i });
  }
  function hit(S, src, tgt, amount, ctx) {            // amount is final; shield absorbs first
    let a = Math.max(0, Math.round(amount)); if (!a) return 0;
    const absorbed = Math.min(a, tgt.shieldOld); tgt.shieldOld -= absorbed; a -= absorbed;
    const a2 = Math.min(a, tgt.shield); tgt.shield -= a2; a -= a2;
    tgt.hp -= a; const ang = getSt(tgt, 'anger'); if (ang && a + absorbed + a2 > 0) ang.stacks = Math.min(10, ang.stacks + 1);   // Anger: +1 stack for every hit taken
    ev(S, { t: 'dmg', side: tgt.side, f: tgt.i, amt: a, shield: absorbed + a2, hp: Math.max(0, tgt.hp) });
    return a + absorbed + a2;
  }
  function damage(S, src, tgt, base, card, ctx, op) {
    const R = S.rules;
    let v = base;
    const nab = getSt(src, 'nab'); if (nab && !ctx.nabUsed) { v += nab.v; ctx.nabUsed = true; dropSt(src, 'nab'); }
    if (op.bonusIf === 'shield' && totalShield(tgt) > 0) v += op.bonus;
    if (op.bonusIf === 'debuffed' && isDebuffed(tgt)) v += op.bonus;
    if (op.perBuffRemoved) v += op.perBuffRemoved * (ctx.removedBuffs || 0);
    let m = (card.cls === src.cls ? 1 + R.classBonus : 1) * src.pow * Math.max(0.1, 1 + sum(src, 'atkmod') / 100) * Math.max(0.1, 1 + sum(src, 'dmgoutmod') / 100);
    if (hasSt(tgt, 'mark')) { m *= 1 + R.markBonus; dropSt(tgt, 'mark'); ev(S, { t: 'markhit', side: tgt.side, f: tgt.i }); }
    if (ctx.crit) { if (hasSt(tgt, 'critimmune')) { dropSt(tgt, 'critimmune'); ev(S, { t: 'critblocked', side: tgt.side, f: tgt.i }); } else m *= R.critMul; }
    m *= Math.max(0.1, 1 - sum(tgt, 'incomingreduce') / 100);
    if (ctx.angerMul) m *= ctx.angerMul;
    let out = v * m;
    const nh = getSt(tgt, 'nexthitreduce'); if (nh) { out -= nh.v; dropSt(tgt, 'nexthitreduce'); }
    const dealt = hit(S, src, tgt, out, ctx);
    const rf = getSt(tgt, 'reflect');
    if (rf && src.alive && dealt > 0 && !ctx.reflected) { ctx.reflected = true; hit(S, tgt, src, dealt * rf.pct / 100, ctx); ko(S, src); }
    const rt = getSt(tgt, 'retaliate');
    if (rt && src.alive && dealt > 0) { hit(S, tgt, src, dealt * rt.pct / 100, {}); ev(S, { t: 'retaliate', side: tgt.side, f: tgt.i, to: src.i }); ko(S, src); }   // Retaliate: every hit taken goes back at its attacker
    ko(S, tgt);
    return dealt;
  }
  function healF(S, f, v) {
    if (!f.alive || hasSt(f, 'noheal')) return; const a = Math.min(Math.round(v), f.maxHp - f.hp); f.hp += a; ev(S, { t: 'heal', side: f.side, f: f.i, amt: a });
  }
  function targets(S, side, src, tgtType, p, on) {
    const me = team(S, side), op = foe(S, side);
    if (on === 'self') return [src];
    if (on === 'allies') return alive(me);
    if (on === 'enemies') return alive(op);
    const pickFrom = (grp, i) => { const f = grp.fighters[i]; return f && f.alive ? f : pickRandom(S, alive(grp)); };
    switch (tgtType) {
      case 'E': return [pickFrom(op, p.tgt)];
      case 'EA': return alive(op);
      case 'ER': return [pickRandom(S, alive(op))];
      case 'S': return [src];
      case 'A': return [pickFrom(me, p.tgt)];
      case 'AA': return alive(me);
    }
    return [];
  }

  function play(S, side, pick, free) {
    const t = team(S, side), op = foe(S, side), R = S.rules;
    const h = pick.h, card = BY_ID[h.card], src = t.fighters[h.owner];
    if (!src.alive) return;
    ev(S, { t: 'play', side, f: src.i, card: card.id });
    if (!free) t.discard.push(h);
    if (dropSt(src, 'stun')) { ev(S, { t: 'stunned', side, f: src.i }); return; }
    const dis = getSt(src, 'disable'); if (dis && card.cost >= dis.minCost) { dropSt(src, 'disable'); ev(S, { t: 'disabled', side, f: src.i }); return; }
    if (card.cat === 'Ultimate' && hasSt(src, 'silence')) { ev(S, { t: 'silenced', side, f: src.i }); return; }
    if (card.cat === 'Ultimate' && src.hype >= 100) src.hype = 0;
    if (R.hypePerAction) src.hype = Math.min(100, src.hype + R.hypePerAction);
    dropSt(src, 'jam');

    const p = { tgt: pick.tgt, extra: pick.extra };
    const attacks = card.fx.some(o => o.k === 'dmg');
    const ctx = { crit: false, removedBuffs: 0, nabUsed: false, reflected: false };
    if (attacks) {
      const an = getSt(src, 'anger'); if (an && an.stacks > 0) { ctx.angerMul = 1 + 0.1 * an.stacks; ev(S, { t: 'anger', side, f: src.i, n: an.stacks }); an.stacks = 0; }   // Anger: +10% per stack on the next damage, then it resets
      if (rnd(S) < R.critChance) ctx.crit = true;
      ctx.acc = Math.max(0, 1 + sum(src, 'accmod') / 100);
    }
    let missed = false;
    for (const o of card.fx) {
      let tl = targets(S, side, src, card.tgt, p, o.on).filter(Boolean);
      if (o.k === 'dmg' && card.tgt === 'E' && !o.on) tl = tl.map(x => redirect(S, side, src, x, ctx)).filter(Boolean);
      if (o.on !== 'self' && (o.k === 'dmg') && ctx.acc < 1 && !missed && rnd(S) >= ctx.acc) { missed = true; ev(S, { t: 'miss', side, f: src.i, why: 'accuracy' }); }
      if (missed && o.k === 'dmg') continue;
      applyOp(S, side, src, card, o, tl, p, ctx);
    }
    if (ctx.crit && ctx.didHit) ev(S, { t: 'crit', side, f: src.i });
    if (R.hypePerAction === 0) { /* hype only from cards */ }
    [0, 1].forEach(s => S.teams[s].fighters.forEach(f => ko(S, f)));
  }
  // forced target (Micromanagement), taunt, evade and intercept, in that order
  function redirect(S, side, src, tgt, ctx) {
    const op = foe(S, side);
    const fo = getSt(src, 'forcetarget'); let x = tgt;
    if (fo) { const f = op.fighters[fo.who]; if (f && f.alive) x = f; }
    const ta = alive(op).filter(f => hasSt(f, 'taunt')); if (ta.length) x = ta[0];
    const ic = alive(op).find(f => f !== x && (hasSt(f, 'intercept') && (getSt(f, 'intercept').scope === 'any' || getSt(f, 'intercept').who === x.i)));
    if (ic) { dropSt(ic, 'intercept'); ev(S, { t: 'intercept', side: ic.side, f: ic.i, for: x.i }); x = ic; }
    if (dropSt(x, 'evade')) { ev(S, { t: 'evade', side: x.side, f: x.i }); return null; }
    return x;
  }
  function applyOp(S, side, src, card, o, tl, p, ctx) {
    const R = S.rules, me = team(S, side), op = foe(S, side);
    const cb = card.cls === src.cls ? 1 + R.classBonus : 1;
    const isAll = card.tgt === 'EA';
    const fxk = { atkmod: o.pct > 0 ? 'buff' : 'debuff', spdmod: o.pct > 0 ? 'buff' : 'debuff', accmod: 'debuff', dmgoutmod: 'debuff', incomingreduce: 'buff', nexthitreduce: 'buff', reflect: 'buff', retaliate: 'buff', anger: 'buff', evade: 'buff', critimmune: 'buff', taunt: 'buff', intercept: 'buff', nextattackbonus: 'buff', forcetarget: 'debuff', disablenext: 'debuff', removebuffs: 'debuff', energylose: 'debuff', energynext: 'buff', bonusaction: 'buff' }[o.k];
    if (fxk) (tl.length ? tl : [src]).forEach(x => x && ev(S, { t: 'fx', kind: fxk, side: x.side, f: x.i }));        // for the battle screen's effects
    switch (o.k) {
      case 'dmg':
        for (const x of tl) {
          if (!x.alive) continue; ctx.didHit = true;
          for (let i = 0; i < o.hits; i++) { if (!x.alive) break; damage(S, src, x, o.v, card, ctx, o); }
          if (isAll && (!o.on) && op.intern) { op.intern.hp -= Math.round(o.v * cb * src.pow); ev(S, { t: 'interndmg', side: op.side }); if (op.intern.hp <= 0) op.intern = null; }
        }
        break;
      case 'shield': tl.forEach(x => { if (x.alive) { const a = Math.round(o.v * cb); x.shield += a; ev(S, { t: 'shield', side: x.side, f: x.i, amt: a }); } }); break;
      case 'heal': tl.forEach(x => healF(S, x, o.v * cb)); break;
      case 'hype': tl.forEach(x => { x.hype = Math.max(0, Math.min(100, x.hype + o.v)); }); break;
      case 'draw': { const h0 = me.hand.length; drawN(S, me, o.n); ev(S, { t: 'draw', side: src.side, f: src.i, n: me.hand.length - h0 }); break; }
      case 'preview': {
        if (me.hand.length >= R.handMax) break;
        if (me.deck.length < o.n) { me.deck = me.deck.concat(shuffle(S, me.discard.filter(x => me.fighters[x.owner].alive))); me.discard = []; }
        const top = me.deck.splice(0, o.n); if (!top.length) break;
        const chosen = (p.preview && top.find(x => x.uid === p.preview)) || top[0];     // the screen lets players choose; the CPU takes the first
        me.hand.push(chosen); me.deck.unshift(...top.filter(x => x !== chosen)); break;
      }
      case 'selfhp': if (!src.alive) break; src.hp = Math.min(src.maxHp, src.hp + o.v); ev(S, { t: 'selfdmg', side, f: src.i, amt: o.v }); break;
      case 'status': tl.forEach(x => {
        if (!x.alive) return;
        if (o.ifHpBelow !== undefined && !(x.hp < o.ifHpBelow * x.maxHp)) return;
        if (o.chance !== undefined && !(rnd(S) < o.chance)) return;
        addSt(S, x, { k: o.name, d: o.dur, pct: 0, minCost: 0 }); ev(S, { t: 'status', side: x.side, f: x.i, name: o.name });
      }); break;
      case 'atkmod': tl.forEach(x => x.alive && addSt(S, x, { k: 'atkmod', pct: o.pct, d: o.dur })); break;
      case 'spdmod': tl.forEach(x => x.alive && addSt(S, x, { k: 'spdmod', pct: o.pct, d: o.dur })); break;
      case 'accmod': tl.forEach(x => x.alive && addSt(S, x, { k: 'accmod', pct: o.pct, d: o.dur })); break;
      case 'dmgoutmod': tl.forEach(x => x.alive && addSt(S, x, { k: 'dmgoutmod', pct: o.pct, d: o.dur })); break;
      case 'incomingreduce': tl.forEach(x => x.alive && addSt(S, x, { k: 'incomingreduce', pct: o.pct, d: o.dur })); break;
      case 'nexthitreduce': tl.forEach(x => x.alive && addSt(S, x, { k: 'nexthitreduce', v: o.v, d: 2 })); break;
      case 'reflect': tl.forEach(x => x.alive && addSt(S, x, { k: 'reflect', pct: o.pct, d: o.dur })); break;
      case 'retaliate': tl.forEach(x => x.alive && addSt(S, x, { k: 'retaliate', pct: o.pct, d: o.dur })); break;
      case 'anger': tl.forEach(x => { if (!x.alive) return; const e = getSt(x, 'anger'), n = o.stacks || 0; if (e) { e.stacks = Math.min(10, e.stacks + n); e.d = Math.max(e.d, o.dur); } else x.st.push({ k: 'anger', stacks: Math.min(10, n), d: o.dur }); }); break;
      case 'evade': tl.forEach(x => x.alive && addSt(S, x, { k: 'evade', d: 2 })); break;
      case 'critimmune': tl.forEach(x => x.alive && addSt(S, x, { k: 'critimmune', d: 2 })); break;
      case 'taunt': tl.forEach(x => x.alive && addSt(S, x, { k: 'taunt', d: o.dur })); break;
      case 'intercept': {
        const who = o.scope === 'ally' ? tl[0] && tl[0].i : null;           // card 32 protects the chosen ally; card 41 any ally
        if (o.scope === 'ally') { if (tl[0] && tl[0] !== src) addSt(S, src, { k: 'intercept', scope: 'ally', who, d: 2 }); }
        else addSt(S, src, { k: 'intercept', scope: 'any', d: 2 });
        break;
      }
      case 'nextattackbonus': tl.forEach(x => x.alive && addSt(S, x, { k: 'nab', v: o.v, d: 2 })); break;
      case 'forcetarget': tl.forEach(x => x.alive && addSt(S, x, { k: 'forcetarget', who: p.extra, d: o.dur })); break;
      case 'disablenext': tl.forEach(x => x.alive && addSt(S, x, { k: 'disable', minCost: o.minCost, d: 2 })); break;
      case 'cleanse': tl.forEach(x => {
        if (!x.alive) return; const names = o.names || null; let n = o.n || 99;
        for (let i = x.st.length - 1; i >= 0 && n > 0; i--) { const s = x.st[i]; const bad = DEBUFFS.has(s.k) || (['atkmod', 'spdmod'].includes(s.k) && s.pct < 0) || s.k === 'accmod' || (s.k === 'dmgoutmod' && s.pct < 0);
          if (bad && (!names || names.includes(s.k))) { x.st.splice(i, 1); n--; } }
      }); break;
      case 'removeshield': tl.forEach(x => { if (!x.alive) return; let n = o.v === 'all' ? 1e9 : o.v; const a = Math.min(n, x.shieldOld); x.shieldOld -= a; n -= a; x.shield -= Math.min(n, x.shield); }); break;
      case 'stealshield': tl.forEach(x => { if (!x.alive) return; let n = o.v; const a = Math.min(n, x.shieldOld); x.shieldOld -= a; n -= a; const b = Math.min(n, x.shield); x.shield -= b; src.shield += a + b; }); break;
      case 'transfershield': {
        const from = tl[0], to = me.fighters[p.extra]; if (!from || !to || !to.alive || from === to) break;
        let n = o.v; const a = Math.min(n, from.shieldOld); from.shieldOld -= a; n -= a; const b = Math.min(n, from.shield); from.shield -= b; to.shield += a + b; break;
      }
      case 'removebuffs': tl.forEach(x => { if (!x.alive) return; const n = x.st.filter(isBuff).length; ctx.removedBuffs += n; x.st = x.st.filter(s => !isBuff(s)); }); break;
      case 'energylose': op.energyLose += o.n; break;
      case 'energynext': me.energyNext += o.n; break;
      case 'delay': case 'push': tl.forEach(x => ctx.delay = (ctx.delay || []).concat(x)); S.delayed = (S.delayed || []).concat(tl.map(x => x.side + '.' + x.i)); break;
      case 'execute': tl.forEach(x => { if (x.alive && x.hp > 0 && x.hp < o.pct * x.maxHp) { x.hp = 0; ev(S, { t: 'execute', side: x.side, f: x.i }); ko(S, x); } }); break;
      case 'bonusaction': tl.forEach(x => {
        if (!x.alive) return;
        const h = me.hand.find(y => y.owner === x.i && BY_ID[y.card].cost <= o.maxCost && BY_ID[y.card].cat !== 'Ultimate'); if (!h) return;
        me.hand.splice(me.hand.indexOf(h), 1); me.discard.push(h);
        const c = BY_ID[h.card], e = alive(op); const pk = { h, tgt: e.length ? pickRandom(S, e).i : 0, extra: x.i };
        play(S, side, pk, true);
      }); break;
      case 'summon': me.intern = { hp: o.hp, dmg: o.dmg }; ev(S, { t: 'summon', side }); break;
      default: throw new Error('unknown op ' + o.k);
    }
  }

  // ---- round --------------------------------------------------------------------------------------------
  function resolveRound(S, picksA, picksB) {
    if (S.winner) throw new Error('battle is over');
    const start = S.log.length, all = [picksA || [], picksB || []];
    all.forEach((pk, side) => checkPicks(S, side, pk));
    // order actions: fighter speed (fastest first), seeded tie-break, then pick order
    const acts = [];
    all.forEach((pk, side) => { const t = team(S, side); pk.forEach((p, k) => { const h = t.hand.find(x => x.uid === p.uid); acts.push({ side, h, tgt: p.tgt, extra: p.extra, preview: p.preview, k, f: t.fighters[h.owner] }); }); });
    // cards leave the hand when picked
    all.forEach((pk, side) => { const t = team(S, side); t.hand = t.hand.filter(h => !pk.some(p => p.uid === h.uid)); });
    acts.sort((a, b) => effSpd(b.f) - effSpd(a.f) || S.tie[b.side][b.f.i] - S.tie[a.side][a.f.i] || a.side - b.side || a.k - b.k);
    S.delayed = [];
    let queue = acts.slice();
    while (queue.length && !S.winner) {
      const a = queue.shift(); play(S, a.side, a, false);
      if (S.delayed.length) {                   // Push / Delay: those fighters' remaining actions go to the end
        const late = queue.filter(x => S.delayed.includes(x.side + '.' + x.f.i)); queue = queue.filter(x => !late.includes(x)).concat(late); S.delayed = [];
      }
      checkWin(S);
    }
    if (!S.winner) endRound(S);
    if (!S.winner) startRound(S);
    return S.log.slice(start);
  }
  function endRound(S) {
    S.teams.forEach(t => {
      if (t.intern) { const e = alive(foe(S, t.side)); const x = pickRandom(S, e); if (x) { hit(S, null, x, t.intern.dmg, {}); ko(S, x); } }
    });
    S.teams.forEach(t => t.fighters.forEach(f => {
      if (!f.alive) return;
      const b = getSt(f, 'burnout'); if (b) { f.hp -= S.rules.burnout; ev(S, { t: 'burnout', side: f.side, f: f.i, hp: Math.max(0, f.hp) }); ko(S, f); }
    }));
    if (S.round >= S.rules.fatigueFrom) {                                  // Overtime: everyone loses more HP each round, so no battle can stall
      const d = S.rules.fatigueDmg * (S.round - S.rules.fatigueFrom + 1);
      S.teams.forEach(t => t.fighters.forEach(f => { if (f.alive) { f.hp -= d; ev(S, { t: 'fatigue', side: f.side, f: f.i, amt: d }); ko(S, f); } }));
    }
    S.teams.forEach(t => t.fighters.forEach(f => {
      f.shieldOld = f.shield; f.shield = 0;                              // Shield lasts until the end of the next round
      f.st.forEach(s => s.d--); f.st = f.st.filter(s => s.d > 0);
    }));
    checkWin(S);
    if (!S.winner && S.round >= S.rules.maxRounds) {
      const r = t => t.fighters.reduce((a, f) => a + f.hp, 0) / t.fighters.reduce((a, f) => a + f.maxHp, 0);
      const a = r(S.teams[0]), b = r(S.teams[1]); S.winner = a > b ? '0' : b > a ? '1' : 'draw'; S.timeout = true;
    }
  }
  function checkWin(S) {
    const a = alive(S.teams[0]).length, b = alive(S.teams[1]).length;
    if (!a && !b) S.winner = 'draw'; else if (!a) S.winner = '1'; else if (!b) S.winner = '0';
  }

  // ---- a simple random player, used by tests and as the CPU's starting point ---------------------------------
  function autoPick(S, side, rng) {
    const R = rng || (() => rnd(S)), t = team(S, side), o = foe(S, side);
    let energy = t.energy; const picks = [], perF = {}, ultF = {};
    const hand = shuffle({ rs: (S.rs ^ (S.round * 977 + side * 131)) >>> 0 || 1 }, t.hand.slice());
    for (const h of hand) {
      const c = BY_ID[h.card], f = t.fighters[h.owner]; if (!f.alive) continue;
      if (c.cat === 'Ultimate' && hasSt(f, 'silence')) continue;
      const cost = costOf(S, f, c, !perF[f.i], c.cat === 'Ultimate' && !ultF[f.i]); if (cost > energy) continue;
      const ea = alive(o), aa = alive(t);
      const p = { uid: h.uid, tgt: c.tgt === 'E' ? ea[Math.floor(R() * ea.length)].i : c.tgt === 'A' ? aa[Math.floor(R() * aa.length)].i : null };
      if (c.fx.some(x => x.k === 'forcetarget')) p.extra = aa[Math.floor(R() * aa.length)].i;
      if (c.fx.some(x => x.k === 'transfershield')) { const others = aa.filter(x => x.i !== p.tgt); if (!others.length) continue; p.extra = others[Math.floor(R() * others.length)].i; }
      picks.push(p); energy -= cost; perF[f.i] = 1; if (c.cat === 'Ultimate') ultF[f.i] = 1;
    }
    return picks;
  }

  const clone = S => { const l = S.log; S.log = []; const c = JSON.parse(JSON.stringify(S)); S.log = l; return c; };
  return { clone, CARDS, SKIN_CARDS, CHAOS_CARDS, SIG_CARDS, SIG_BY, BY_ID, DEFAULTS, create, legal, checkPicks, resolveRound, autoPick, validateTeam, effSpd, rnd };
});
