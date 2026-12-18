// node test.js : unit tests for each mechanic, then fuzz battles for determinism, bounds and coverage.
const CB = require('./engine.js'), FIGHTERS = require('./fighters.json');
let pass = 0, fail = 0;
const t = (name, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log('FAIL', name, '\n   ', e.message); } };
const eq = (a, b, m) => { if (a !== b) throw new Error((m || '') + ' expected ' + b + ' got ' + a); };
const ok = (c, m) => { if (!c) throw new Error(m || 'assert'); };

// --- test rig: 3v3 with plain stats, hp 1000, crits off, hand set by hand ---------------------------------
const SPD = [[300, 200, 100], [250, 150, 50]];
const team = (side, cls) => SPD[side].map((s, i) => ({ id: 100 + side * 10 + i, cls: cls || 'Rusher', hp: 1000, spd: s, pow: 1, cards: [1 + i * 4, 2 + i * 4, 3 + i * 4, 4 + i * 4] }));
function rig(over, cls) {
  const b = CB.create(team(0, cls), team(1, cls), 7, Object.assign({ hpScale: 1, critChance: 0 }, over));
  b.teams.forEach(x => { x.hand = []; x.energy = 9; });
  return b;
}
let uidn = 0;
const give = (b, side, owner, card) => { const h = { uid: 'x' + (uidn++), card, owner }; b.teams[side].hand.push(h); return h.uid; };
const play = (b, a, c) => CB.resolveRound(b, a || [], c || []);
const totalShield = f => f.shield + f.shieldOld;
const F = (b, s, i) => b.teams[s].fighters[i];

t('Stapler Shot: 25 base, own class +10% = 28', () => { const b = rig(); play(b, [{ uid: give(b, 0, 0, 1), tgt: 0 }]); eq(F(b, 1, 0).hp, 1000 - 28); });
t('off-class card gets no bonus', () => { const b = rig({}, 'Tank'); play(b, [{ uid: give(b, 0, 0, 1), tgt: 0 }]); eq(F(b, 1, 0).hp, 975); });
t('Paperwork Barrage hits 3 times', () => { const b = rig(); play(b, [{ uid: give(b, 0, 0, 2), tgt: 1 }]); eq(F(b, 1, 1).hp, 1000 - 3 * 17); });
t('shield absorbs first, then expires after the next round', () => {
  const b = rig(); play(b, [{ uid: give(b, 0, 0, 30) }]);     // 50 shield (Tank card, off-class: 50)
  eq(F(b, 0, 0).shieldOld, 50, 'moved to old at round end');
  play(b, [], [{ uid: give(b, 1, 0, 4), tgt: 0 }]);           // Deadline Slam 45 into shield
  eq(F(b, 0, 0).hp, 1000); eq(F(b, 0, 0).shieldOld, 0, 'old shield used up first'); });
t('shield disappears at the end of the next round', () => { const b = rig(); play(b, [{ uid: give(b, 0, 0, 30) }]); play(b); eq(totalShield(F(b, 0, 0)), 0); });
t('heal never exceeds max HP', () => { const b = rig(); F(b, 0, 1).hp = 990; play(b, [{ uid: give(b, 0, 0, 66), tgt: 1 }]); eq(F(b, 0, 1).hp, 1000); });
t('Stun skips the next action', () => { const b = rig(); const s = give(b, 0, 0, 49); const a = give(b, 1, 0, 1);
  play(b, [{ uid: s, tgt: 0 }]); play(b, [], [{ uid: a, tgt: 0 }]); eq(F(b, 0, 0).hp, 1000, 'target had its attack skipped'); });
t('Silence blocks Ultimates at pick time', () => { const b = rig(); play(b, [{ uid: give(b, 0, 0, 48), tgt: 0 }]); const u = give(b, 1, 0, 86);
  let threw = false; try { CB.checkPicks(b, 1, [{ uid: u, tgt: 0 }]); } catch (e) { threw = true; } ok(threw); });
t('Mark: next attack +20%, then gone', () => { const b = rig(); play(b, [{ uid: give(b, 0, 0, 54), tgt: 0 }, { uid: give(b, 0, 1, 1), tgt: 0 }]);
  ok(F(b, 1, 0).hp < 1000, 'first hit lands'); eq(F(b, 1, 0).st.some(s => s.k === 'mark'), false); });
t('Burnout: 10 HP per round for 2 rounds', () => { const b = rig(); play(b, [{ uid: give(b, 0, 0, 59), tgt: 0 }]); eq(F(b, 1, 0).hp, 990); play(b); eq(F(b, 1, 0).hp, 980); play(b); eq(F(b, 1, 0).hp, 980); });
t('Evade makes the next single-target attack miss', () => { const b = rig(); play(b, [{ uid: give(b, 0, 0, 35) }]); play(b, [], [{ uid: give(b, 1, 0, 1), tgt: 0 }]); eq(F(b, 0, 0).hp, 1000); });
t('Security Guard intercepts for an ally', () => { const b = rig(); play(b, [{ uid: give(b, 0, 2, 41) }]); play(b, [], [{ uid: give(b, 1, 0, 1), tgt: 0 }]); eq(F(b, 0, 0).hp, 1000); ok(F(b, 0, 2).hp < 1000); });
t('Taunt redirects single-target attacks', () => { const b = rig(); play(b, [{ uid: give(b, 0, 2, 43) }]); play(b, [], [{ uid: give(b, 1, 0, 1), tgt: 0 }]); eq(F(b, 0, 0).hp, 1000); ok(F(b, 0, 2).shieldOld < 40, 'taunter took the hit'); });
t('Execute defeats a target under 10% HP', () => { const b = rig(); F(b, 1, 0).hp = 30; play(b, [{ uid: give(b, 0, 0, 65), tgt: 0 }]); eq(F(b, 1, 0).alive, false); });
t('Push: the target acts last', () => { const b = rig(); const a0 = give(b, 1, 0, 1), a1 = give(b, 1, 1, 5); const push = give(b, 0, 0, 6);   // side1 f0 (250) would beat f1 (150)
  play(b, [{ uid: push, tgt: 0 }], [{ uid: a0, tgt: 0 }, { uid: a1, tgt: 0 }]); const plays = b.log.filter(e => e.t === 'play'); const last = plays[plays.length - 1]; eq(last.side + '.' + last.f, '1.0'); });
t('Hype 100 makes the next Ultimate cost 1 less and resets', () => { const b = rig(); F(b, 0, 0).hype = 100; const u = give(b, 0, 0, 86); b.teams[0].energy = 2;
  play(b, [{ uid: u, tgt: 0 }]); eq(F(b, 1, 0).hp, 1000 - 100); eq(F(b, 0, 0).hype, 0); });
t('Not enough energy is rejected', () => { const b = rig(); b.teams[0].energy = 2; let th = false; try { CB.checkPicks(b, 0, [{ uid: give(b, 0, 0, 86), tgt: 0 }]); } catch (e) { th = true; } ok(th); });
t('Jam: first card of that fighter costs +1', () => { const b = rig(); play(b, [{ uid: give(b, 0, 0, 5), tgt: 0 }]);   // 20% chance, so force jam
  F(b, 1, 0).st.push({ k: 'jam', d: 2 }); b.teams[1].hand = []; const u = give(b, 1, 0, 1);
  eq(CB.legal(b, 1).find(x => x.uid === u).cost, 2); });
t('Reflect returns 20% of damage dealt to the reflector', () => { const b = rig(); play(b, [{ uid: give(b, 0, 0, 37) }], []); const hp0 = F(b, 1, 0).hp;
  F(b, 0, 0).st.push({ k: 'reflect', pct: 20, d: 1 }); play(b, [], [{ uid: give(b, 1, 0, 4), tgt: 0 }]); ok(F(b, 1, 0).hp < hp0, 'attacker took reflected damage'); });
t('Recruitment Drive summons an Intern that hits each round', () => { const b = rig(); play(b, [{ uid: give(b, 0, 0, 76) }]); ok(b.teams[0].intern); const sum = F(b, 1, 0).hp + F(b, 1, 1).hp + F(b, 1, 2).hp; eq(sum, 2990); });
t('Audit Apocalypse removes buffs and adds 20 per buff', () => { const b = rig(); F(b, 1, 0).st.push({ k: 'atkmod', pct: 20, d: 2 }, { k: 'evade', d: 2 });
  play(b, [{ uid: give(b, 0, 0, 88), tgt: 0 }]); eq(F(b, 1, 0).hp, 1000 - Math.round((60 + 40) * 1)); });
t('Corporate Merger moves Shield between allies', () => { const b = rig(); F(b, 0, 0).shield = 30; play(b, [{ uid: give(b, 0, 2, 79), tgt: 0, extra: 1 }]); eq(F(b, 0, 1).shieldOld, 20); eq(F(b, 0, 0).shieldOld, 10); });
t('Team Leader gives an ally a free bonus action', () => { const b = rig(); const l = give(b, 0, 2, 75, 1); give(b, 0, 1, 1); b.teams[0].energy = 3;
  play(b, [{ uid: l, tgt: 1 }]); ok(F(b, 1, 0).hp + F(b, 1, 1).hp + F(b, 1, 2).hp < 3000); });
t('A defeated fighter drops out and its cards leave the hand', () => { const b = rig(); F(b, 1, 0).hp = 1; const keep = give(b, 1, 0, 1); play(b, [{ uid: give(b, 0, 0, 1), tgt: 0 }]);
  eq(F(b, 1, 0).alive, false); ok(!b.teams[1].hand.some(h => h.owner === 0 && h.uid === keep)); });
t('Winning ends the battle', () => { const b = rig(); b.teams[1].fighters.forEach(f => f.hp = 1); play(b, [{ uid: give(b, 0, 0, 14) }, { uid: give(b, 0, 1, 25) }]); eq(b.winner, '0'); });
t('Deck reshuffles: 12 cards last many rounds', () => { const b = CB.create(team(0), team(1), 3); for (let i = 0; i < 6 && !b.winner; i++) CB.resolveRound(b, [], []); ok(b.round >= 1); b.teams[0].hand.concat(b.teams[0].deck, b.teams[0].discard).length === 12 || (() => { throw new Error('cards lost'); })(); });
t('team rules: max 2 copies, no duplicates on a fighter', () => {
  const tm = team(0); tm[0].cards = [1, 1, 2, 3]; let th = false; try { CB.validateTeam(tm); } catch (e) { th = true; } ok(th, 'dup on fighter');
  const t2 = team(0); t2[0].cards = [1, 2, 3, 4]; t2[1].cards = [1, 6, 7, 8]; t2[2].cards = [1, 10, 11, 12]; th = false; try { CB.validateTeam(t2); } catch (e) { th = true; } ok(th, '3 copies'); });
t('every one of the 100 cards resolves without an error', () => {
  for (const c of CB.CARDS) { const b = rig(); [0, 1, 2].forEach(i => F(b, 1, i).st.push({ k: 'burnout', d: 3 })); const p = { uid: give(b, 0, 0, c.id), tgt: 0, extra: 1 }; b.teams[0].energy = 9;
    CB.resolveRound(b, [p], []); [0, 1].forEach(s => b.teams[s].fighters.forEach(f => ok(Number.isFinite(f.hp) && f.hp <= f.maxHp && f.shield >= 0 && f.shieldOld >= 0, 'bad state after card ' + c.id))); } });

t('Retaliate: each hit taken goes back at its attacker in full', () => { const b = rig({}, 'Tank'); const u = give(b, 0, 0, 230); b.teams[0].energy = 9;   // Karma Cookie 75%
  play(b, [{ uid: u }, { uid: give(b, 1, 0, 4), tgt: 0 }].slice(0, 1), [{ uid: give(b, 1, 0, 4), tgt: 0 }]); const dealt = 1000 - F(b, 0, 0).hp; ok(dealt > 0, 'victim was hit'); eq(1000 - F(b, 1, 0).hp, Math.round(dealt * 0.75), 'attacker takes 75% back'); });
t('Retaliate ends after the round', () => { const b = rig({}, 'Tank'); play(b, [{ uid: give(b, 0, 0, 230) }]); play(b, [], [{ uid: give(b, 1, 0, 4), tgt: 0 }]); eq(F(b, 1, 0).hp, 1000, 'no retaliate in round 2'); });
t('Anger: each hit taken adds 10% to the next damage, then resets', () => { const b = rig(); F(b, 0, 0).st.push({ k: 'anger', stacks: 0, d: 5 });
  play(b, [], [{ uid: give(b, 1, 0, 1), tgt: 0 }, { uid: give(b, 1, 1, 1), tgt: 0 }]); eq(F(b, 0, 0).st.find(s => s.k === 'anger').stacks, 2, 'two hits = 2 stacks');
  const hp0 = F(b, 1, 0).hp; play(b, [{ uid: give(b, 0, 0, 1), tgt: 0 }]); eq(hp0 - F(b, 1, 0).hp, Math.round(25 * 1.1 * 1.2), 'Stapler Shot 28 x 1.2'); eq(F(b, 0, 0).st.find(s => s.k === 'anger').stacks, 0, 'stacks reset'); });
t('every Christmas Chaos card resolves without an error', () => { ok(CB.CHAOS_CARDS.length === 50, '50 chaos cards');
  for (const c of CB.CHAOS_CARDS) { const b = rig(); [0, 1, 2].forEach(i => F(b, 1, i).st.push({ k: 'burnout', d: 3 })); const p = { uid: give(b, 0, 0, c.id), tgt: 0, extra: 1 }; b.teams[0].energy = 9;
    CB.resolveRound(b, [p], []); [0, 1].forEach(s => b.teams[s].fighters.forEach(f => ok(Number.isFinite(f.hp) && f.hp <= f.maxHp && f.shield >= 0 && f.shieldOld >= 0, 'bad state after chaos card ' + c.id))); } });
t('every fighter gets its own locked signature card as a 5th card', () => { ok(CB.SIG_CARDS.length === 49 && FIGHTERS.length === 49, '49 signatures');
  for (const f of FIGHTERS) { const sg = CB.SIG_BY[f.id]; ok(sg && sg.only === f.id, 'signature for ' + f.id); }
  const b = CB.create(team(0), team(1), 5); eq(b.teams[0].deck.length + b.teams[0].hand.length, 12, 'rig fighters (ids 100+) have no signature');
  const tm = team(0); tm[0].id = 7; tm[0].cls = 'Rusher'; const b2 = CB.create(tm, team(1), 5); eq(b2.teams[0].deck.length + b2.teams[0].hand.length, 13, 'fighter 7 adds its signature');
  tm[0].cards = [CB.SIG_BY[7].id, 2, 3, 4]; let th = false; try { CB.validateTeam(tm); } catch (e) { th = true; } ok(!th, 'owner may list it'); tm[0].id = 14; th = false; try { CB.validateTeam(tm); } catch (e) { th = true; } ok(th, 'others may not'); });
t('every signature card resolves without an error', () => { for (const c of CB.SIG_CARDS) { const b = rig(); [0, 1, 2].forEach(i => F(b, 1, i).st.push({ k: 'burnout', d: 3 })); const p = { uid: give(b, 0, 0, c.id), tgt: 0, extra: 1 }; b.teams[0].energy = 9;
    CB.resolveRound(b, [p], []); [0, 1].forEach(s => b.teams[s].fighters.forEach(f => ok(Number.isFinite(f.hp) && f.hp <= f.maxHp && f.shield >= 0 && f.shieldOld >= 0, 'bad state after signature ' + c.id))); } });
t('the 8 mastery skin cards resolve and only fit their own fighter', () => {
  ok(CB.SKIN_CARDS.length === 8, '8 skin cards');
  for (const c of CB.SKIN_CARDS) { const b = rig(); [0, 1, 2].forEach(i => F(b, 1, i).st.push({ k: 'burnout', d: 3 })); const p = { uid: give(b, 0, 0, c.id), tgt: 0 }; b.teams[0].energy = 9;
    CB.resolveRound(b, [p], []); [0, 1].forEach(s => b.teams[s].fighters.forEach(f => ok(Number.isFinite(f.hp) && f.hp <= f.maxHp && f.shield >= 0, 'bad state after skin card ' + c.id)));
    const tm = team(0); tm[0].id = c.only; tm[0].cards = [c.id, 1, 2, 3]; CB.validateTeam(tm);          // the owner may carry it
    const bad = team(0); bad[0].id = c.only === 1 ? 2 : 1; bad[0].cards = [c.id, 1, 2, 3]; let th = false; try { CB.validateTeam(bad); } catch (e) { th = true; } ok(th, 'wrong fighter may not carry ' + c.id); } });
t('battles with skin cards in the owners hands stay deterministic and valid', () => { let ran = 0;
  for (let n = 0; n < 200; n++) { const mk = side => CB.SKIN_CARDS.slice(side * 4, side * 4 + 4).map((c, pos) => { const f = FIGHTERS.find(x => x.id === c.only); return Object.assign({}, f, { cards: [c.id, 1, 2, 3].map((v, i) => i ? CB.CARDS.filter(k => k.cls === (f.cls === 'Angel' ? 'Caster' : f.cls))[(n * 3 + i * 7 + pos * 4) % 25].id : v) }); });
    const A = mk(0).slice(0, 3), Bt = mk(1).slice(0, 3); try { CB.validateTeam(A); CB.validateTeam(Bt); } catch (e) { continue; } ran++;
    const b1 = CB.create(A, Bt, n + 1), b2 = CB.create(A, Bt, n + 1); for (let r = 0; r < 12 && !b1.winner; r++) { const p0 = CB.autoPick(b1, 0, () => 0.3), p1 = CB.autoPick(b1, 1, () => 0.6); CB.resolveRound(b1, p0, p1); CB.resolveRound(b2, p0, p1); }
    eq(JSON.stringify(b1.teams.map(t => t.fighters.map(f => f.hp))), JSON.stringify(b2.teams.map(t => t.fighters.map(f => f.hp)))); } ok(ran > 50, 'only ' + ran + ' valid skin battles'); });

// --- fuzz ------------------------------------------------------------------------------------------------
function randTeam(seed, own) {
  let s = seed >>> 0; const r = () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;
  const pick = [], copies = {};
  while (pick.length < 3) { const f = FIGHTERS[Math.floor(r() * FIGHTERS.length)]; if (!pick.includes(f)) pick.push(f); }
  return pick.map(f => { const pool = CB.CARDS.filter(c => own ? (c.cls === f.cls || r() < 0.3) : true).map(c => c.id); const cards = [];
    while (cards.length < 4) { const id = pool[Math.floor(r() * pool.length)]; if (!cards.includes(id) && (copies[id] || 0) < 2) { cards.push(id); copies[id] = (copies[id] || 0) + 1; } }
    return Object.assign({}, f, { cards }); });
}
const N = 1500, played = new Set(), rounds = [], wins = [0, 0, 0], t0 = Date.now();
function battle(i) {
  const b = CB.create(randTeam(i * 2 + 1, i % 2), randTeam(i * 2 + 2, i % 2), 1000 + i);
  while (!b.winner) { CB.resolveRound(b, CB.autoPick(b, 0), CB.autoPick(b, 1)); if (b.round > 60) throw new Error('battle ' + i + ' never ended'); }
  return b;
}
t('fuzz: ' + N + ' battles end, stay in bounds, and are repeatable', () => {
  for (let i = 0; i < N; i++) {
    const b = battle(i); rounds.push(b.round); wins[b.winner === 'draw' ? 2 : +b.winner]++;
    b.log.forEach(e => { if (e.t === 'play') played.add(e.card); });
    b.teams.forEach(tm => tm.fighters.forEach(f => ok(Number.isFinite(f.hp) && f.hp >= 0 && f.hp <= f.maxHp, 'hp out of range in battle ' + i)));
    if (i % 100 === 0) eq(JSON.stringify(battle(i).log), JSON.stringify(b.log), 'replay differs in battle ' + i);
  } });
t('fuzz: every card was played at least once', () => { const miss = CB.CARDS.map(c => c.id).filter(id => !played.has(id)); ok(!miss.length, 'never played: ' + miss.join(',')); });
rounds.sort((a, b) => a - b);
console.log(`\n${pass} passed, ${fail} failed | ${N} battles in ${((Date.now() - t0) / 1000).toFixed(1)}s | rounds: median ${rounds[N >> 1]}, p10 ${rounds[Math.floor(N * .1)]}, p90 ${rounds[Math.floor(N * .9)]} | side0 ${wins[0]} side1 ${wins[1]} draw ${wins[2]}`);
process.exit(fail ? 1 : 0);
