// Card collection: coins, owned cards, decks, packs and battle rewards.
// Signed in: the server (Supabase functions in site/supabase/cards.sql) is the source of truth. Not signed in, or the functions are not installed yet: saved on this device.
(function () {
  'use strict';
  const CB = window.CardBattle, CARDS = CB.CARDS, BY = CB.BY_ID, FI = window.CC_FIGHTERS;
  const KEY = 'cclash.cards.v1', PACK = 100, START_COINS = 300, SLOT_ODDS = [['Legendary', .02], ['Epic', .12], ['Rare', .40]];
  let S = null, online = false, note = '';
  const today = () => new Date().toISOString().slice(0, 10);
  const starter = () => { const own = {}; CARDS.filter(c => c.rarity === 'Common').forEach(c => own[c.id] = 2); return { coins: START_COINS, own, decks: {}, wins: 0, losses: 0, packs: 0, day: '', dayBattles: 0, dayBonus: false, last: 0, adv: 0, lastAdv: 0, daily: null }; };
  const live = () => typeof rpc === 'function' && typeof SES !== 'undefined' && SES && typeof SBON !== 'undefined' && SBON;
  const saveLocal = () => { if (online) return; try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} };
  function loadLocal() { try { S = JSON.parse(localStorage.getItem(KEY)); } catch (e) { S = null; } if (!S || !S.own) S = starter(); if (S.adv === undefined) { S.adv = 0; S.lastAdv = 0; } if (S.daily && S.daily.day !== today()) S.daily = null; online = false; }
  function fromServer(r) { S = { coins: r.coins, own: r.own || {}, decks: r.decks || {}, wins: r.wins || 0, losses: r.losses || 0, packs: r.packs || 0, day: today(), dayBattles: r.day_battles || 0, dayBonus: !!r.day_bonus, last: 0, adv: r.adv | 0, lastAdv: 0, daily: r.daily || null, login: { day: r.login_today ? mnl() : '', done: r.played_today ? mnl() : '', streak: r.streak | 0, free: r.free_packs | 0 } }; online = true; }

  async function init() {
    note = '';
    if (live()) { try { const r = await rpc('cb_state', {}, 1); if (r && r.coins !== undefined) { fromServer(r); return S; } note = 'Could not load your online cards.'; } catch (e) { note = 'Online cards are not set up yet (run cards.sql). Playing with cards saved on this device.'; } }
    loadLocal(); if (!live()) note = 'Sign in to save your cards online.'; return S;
  }
  const state = () => S || (loadLocal(), S), isOnline = () => online, notice = () => note;
  const skinOwned = fid => { try { return typeof unl === 'function' && !!unl(fid); } catch (e) { return false; } };   // mastery skin unlocked in the main game
  const own = id => { const c = BY[id]; if (c && c.sig) return 1; return c && c.only !== undefined ? (skinOwned(c.only) ? 1 : 0) : (state().own[id] | 0); };
  const CHAOS_PACK = 150, CHAOS_ODDS = [['Legendary', .03], ['Epic', .14], ['Rare', .33]];
  const roll = (odds) => {
    const r = Math.random(); let rar = 'Common'; let acc = 0; for (const [n, p] of (odds || SLOT_ODDS)) { acc += p; if (r < acc) { rar = n; break; } }
    return rar;
  };
  const pickOf = (rar, src) => { const pool = (src || CARDS).filter(c => c.rarity === rar); return pool[Math.floor(Math.random() * pool.length)].id; };

  async function openPack() {
    const s = state(); if (s.coins < PACK) return { ok: false, error: 'coins' }; const before = Object.assign({}, s.own);
    if (online) { try { const r = await rpc('cb_open_pack', {}, 1); if (!r || !r.ok) return { ok: false, error: (r && r.error) || 'failed' }; s.coins = r.coins; s.own = r.own; s.packs++; return { ok: true, cards: r.cards, isNew: r.cards.map(c => !before[c]) }; } catch (e) { return { ok: false, error: 'network' }; } }
    const got = []; for (let i = 0; i < 5; i++) { let rar = roll(); if (i === 4 && !got.some(c => BY[c].rarity !== 'Common') && rar === 'Common') rar = 'Rare'; got.push(pickOf(rar)); }
    s.coins -= PACK; s.packs++; got.forEach(c => s.own[c] = (s.own[c] | 0) + 1); saveLocal();
    return { ok: true, cards: got, isNew: got.map((c, i) => !before[c] && got.indexOf(c) === i) };
  }
  async function openChaos() {
    const s = state(); if (s.coins < CHAOS_PACK) return { ok: false, error: 'coins' }; const before = Object.assign({}, s.own);
    if (online) { try { const r = await rpc('cb_open_chaos', {}, 1); if (!r || !r.ok) return { ok: false, error: (r && r.error) || 'failed' }; s.coins = r.coins; s.own = r.own; s.packs++; return { ok: true, chaos: true, cards: r.cards, isNew: r.cards.map(c => !before[c]) }; } catch (e) { return { ok: false, error: 'network' }; } }
    const got = []; for (let i = 0; i < 5; i++) { let rar = roll(CHAOS_ODDS); if (i === 4 && !got.some(c => BY[c].rarity !== 'Common') && rar === 'Common') rar = 'Rare'; got.push(pickOf(rar, CB.CHAOS_CARDS)); }
    s.coins -= CHAOS_PACK; s.packs++; got.forEach(c => s.own[c] = (s.own[c] | 0) + 1); saveLocal();
    return { ok: true, chaos: true, cards: got, isNew: got.map((c, i) => !before[c] && got.indexOf(c) === i) };
  }
  // Forge: surplus copies (more than the 2 a team can use) are melted into one card of the next rarity, from the set you choose.
  const FORGE = { Common: { n: 3, to: 'Rare' }, Rare: { n: 3, to: 'Epic' }, Epic: { n: 4, to: 'Legendary' } };
  const forgeable = c => c.only === undefined && !c.sig;
  const extraOf = rar => { const s = state(); return Object.keys(s.own).map(Number).filter(id => BY[id] && forgeable(BY[id]) && BY[id].rarity === rar && s.own[id] > 2).map(id => [id, s.own[id] - 2]); };
  const forgeInfo = () => Object.keys(FORGE).map(r => ({ rar: r, to: FORGE[r].to, need: FORGE[r].n, have: extraOf(r).reduce((a, x) => a + x[1], 0) }));
  async function forge(rar, pool) {
    const f = FORGE[rar], s = state(); if (!f || !['base', 'party'].includes(pool)) return { ok: false, error: 'bad' };
    if (forgeInfo().find(x => x.rar === rar).have < f.n) return { ok: false, error: 'not_enough' };
    const before = Object.assign({}, s.own);
    if (online) { try { const r = await rpc('cb_forge', { from_rar: rar, pool }, 1); if (!r || !r.ok) return { ok: false, error: (r && r.error) || 'failed' }; s.own = r.own; return { ok: true, forge: true, chaos: pool === 'party', cards: r.cards, isNew: r.cards.map(c => !before[c]) }; } catch (e) { return { ok: false, error: 'network' }; } }
    let need = f.n; extraOf(rar).sort((a, b) => b[1] - a[1] || a[0] - b[0]).forEach(([id, ex]) => { const t = Math.min(ex, need); s.own[id] -= t; need -= t; });
    const pick = pickOf(f.to, pool === 'party' ? CB.CHAOS_CARDS : CARDS); s.own[pick] = (s.own[pick] | 0) + 1; saveLocal();
    return { ok: true, forge: true, chaos: pool === 'party', cards: [pick], isNew: [!before[pick]] };
  }
  async function reward(level, won, rounds) {
    const s = state(), gain0 = { easy: 8, normal: 15, hard: 25 }[level] || 8;
    if (online) { try { const r = await rpc('cb_reward', { level, won, rounds }, 1); if (r && r.ok) { s.coins = r.coins; s.dayBattles = r.day_battles; won ? s.wins++ : s.losses++; return { gain: r.gain, bonus: r.bonus, capped: !!r.capped }; } return { gain: 0, bonus: 0, why: (r && r.error) || '' }; } catch (e) { return { gain: 0, bonus: 0, why: 'network' }; } }
    if (s.day !== today()) { s.day = today(); s.dayBattles = 0; s.dayBonus = false; }
    if (Date.now() - s.last < 20000) return { gain: 0, bonus: 0, why: 'too_fast' };
    if (s.dayBattles >= 15) return { gain: 0, bonus: 0, capped: true };
    const gain = won ? gain0 : Math.floor(gain0 / 3), bonus = won && !s.dayBonus ? 30 : 0;
    s.coins += gain + bonus; s.dayBattles++; if (won) { s.wins++; s.dayBonus = true; } else s.losses++; s.last = Date.now(); saveLocal();
    return { gain, bonus };
  }
  async function saveDeck(fid, cards) {
    const s = state(); if (new Set(cards).size !== 4 || cards.some(c => own(c) < 1)) return false;
    if (online) { try { const r = await rpc('cb_save_deck', { fid, cards }, 1); if (!r || !r.ok) return false; } catch (e) { return false; } }
    s.decks[fid] = cards.slice(); saveLocal(); return true;
  }
  // A good starting hand for a fighter from the cards you own: attack, defence/support, a control or support card, and one more.
  function deckFor(fid) {
    const s = state(); if (s.decks[fid] && s.decks[fid].length === 4 && s.decks[fid].every(c => own(c) > 0)) return s.decks[fid].slice();
    const f = FI.find(x => x.id === fid), r = (() => { let z = (fid * 2654435761 + 7) >>> 0; return () => (z = (Math.imul(z, 1664525) + 1013904223) >>> 0) / 4294967296; })();
    const mine = CARDS.filter(c => own(c.id) > 0 && (c.cls === f.cls || (f.cls === 'Angel' && (c.cls === 'Caster' || c.cls === 'Brawler')))), pool = mine.length >= 8 ? mine : CARDS.filter(c => own(c.id) > 0), hand = [];
    const take = cats => { const p = pool.filter(c => cats.includes(c.cat) && !hand.includes(c.id)); if (p.length) hand.push(p[Math.floor(r() * p.length)].id); };
    take(['Attack']); take(['Defense', 'Support']); take(['Debuff & Control', 'Support']); take(['Attack', 'Defense', 'Ultimate']);
    while (hand.length < 4) { const p = pool.filter(c => !hand.includes(c.id)); if (!p.length) break; hand.push(p[Math.floor(r() * p.length)].id); }
    return hand;
  }
  // Team rule: at most 2 copies of a card, and never more copies than you own. Swaps in owned cards where the team breaks it.
  function fixTeam(team) {
    const use = {}; team.forEach(f => f.cards.forEach(c => use[c] = (use[c] || 0) + 1));
    for (const f of team) for (let k = 0; k < 4; k++) {
      const c = f.cards[k]; if (use[c] <= Math.min(2, own(c))) continue;
      const cand = CARDS.filter(x => own(x.id) > 0 && !f.cards.includes(x.id) && (use[x.id] || 0) < Math.min(2, own(x.id)) && (x.cls === f.cls || f.cls === 'Angel')).concat(CARDS.filter(x => own(x.id) > 0 && !f.cards.includes(x.id) && (use[x.id] || 0) < Math.min(2, own(x.id))));
      if (cand.length) { use[c]--; use[cand[0].id] = (use[cand[0].id] || 0) + 1; f.cards[k] = cand[0].id; }
    }
    return team;
  }
  // ---- adventure and daily gauntlet ---------------------------------------------------------------------------
  const ADV_PAY = [40, 40, 50, 60, 150, 70, 80, 90, 100, 300, 110, 120, 130, 140, 400, 150, 160, 170, 180, 500], DAILY_PAY = [0, 20, 50, 90, 140, 220];
  async function advClear(stage) {
    const s = state();
    if (online) { try { const r = await rpc('cb_adv_clear', { stage }, 1); if (r && r.ok) { s.coins = r.coins; s.adv = r.adv; return { ok: true, first: r.first, gain: r.gain }; } return { ok: false, error: (r && r.error) || 'failed' }; } catch (e) { return { ok: false, error: 'network' }; } }
    if (stage < 1 || stage > ADV_PAY.length || stage > s.adv + 1) return { ok: false, error: 'locked' };
    if (Date.now() - (s.lastAdv || 0) < 20000) return { ok: false, error: 'too_fast' };
    const first = stage === s.adv + 1, gain = first ? ADV_PAY[stage - 1] : 0; if (first) { s.adv = stage; s.coins += gain; } s.lastAdv = Date.now(); saveLocal(); return { ok: true, first, gain };
  }
  function dailyLocal() { const s = state(); if (!s.daily || s.daily.day !== today()) s.daily = null; return s.daily; }
  async function dailyStart() {
    const s = state();
    if (online) { try { const r = await rpc('cb_daily_start', {}, 1); if (r && r.ok) { s.daily = { day: today(), wins: r.wins, done: r.done, reward: r.reward }; return s.daily; } } catch (e) {} return null; }
    if (!dailyLocal()) { s.daily = { day: today(), wins: 0, done: false, reward: 0, last: 0 }; saveLocal(); } return s.daily;
  }
  async function dailyFinish(wonOne) {
    const s = state(); let d = s.daily;
    if (online) { try { const r = await rpc(wonOne ? 'cb_daily_win' : 'cb_daily_end', {}, 1); if (r && r.ok) { d = s.daily = { day: today(), wins: r.wins, done: r.done, reward: r.reward }; if (r.coins !== undefined) s.coins = r.coins; return Object.assign({ ok: true }, d); } return { ok: false, error: (r && r.error) || 'failed' }; } catch (e) { return { ok: false, error: 'network' }; } }
    d = dailyLocal(); if (!d || d.done) return { ok: false, error: 'done' };
    if (wonOne) { if (Date.now() - (d.last || 0) < 20000) return { ok: false, error: 'too_fast' }; d.wins++; d.last = Date.now(); }
    if (!wonOne || d.wins >= 5) { d.done = true; d.reward = DAILY_PAY[d.wins]; s.coins += d.reward; }
    saveLocal(); return Object.assign({ ok: true }, d);
  }
  const dailyWin = () => dailyFinish(true), dailyEnd = () => dailyFinish(false), dailyEnd2 = won => won ? dailyFinish(true) : dailyFinish(false);
    // saved hand sets per fighter (device-local), 5 slots each
  const SETK = 'cclash.cb.sets', NSET = 5;
  function setsAll() { try { return JSON.parse(localStorage.getItem(SETK)) || {}; } catch (e) { return {}; } }
  function sets(fid) { const a = (setsAll()[fid] || []).slice(0, NSET); while (a.length < NSET) a.push(null); return a; }
  function setSave(fid, i, cards) { const all = setsAll(), a = sets(fid); a[i] = cards.slice(0, 4); all[fid] = a; try { localStorage.setItem(SETK, JSON.stringify(all)); } catch (e) {} }
  function setDel(fid, i) { const all = setsAll(), a = sets(fid); a[i] = null; all[fid] = a; try { localStorage.setItem(SETK, JSON.stringify(all)); } catch (e) {} }
    // ---- daily login: 1 secret card a day; 1 game a day for 7 days in a row = 1 free pack (days roll over at midnight Manila time)
  const LOGIN_ODDS = [['Legendary', .001], ['Epic', .01], ['Rare', .1]];
  const mnl = () => { try { return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Manila' }); } catch (e) { return today(); } };
  const dayBefore = d => new Date(Date.parse(d + 'T00:00:00Z') - 864e5).toISOString().slice(0, 10);
  const lg = () => { const s = state(); if (!s.login) s.login = { day: '', done: '', streak: 0, free: 0 }; return s.login; };
  function loginInfo() { const l = lg(), d = mnl(); return { claimed: l.day === d, played: l.done === d, streak: (l.done === d || l.done === dayBefore(d)) ? l.streak | 0 : 0, free: l.free | 0 }; }
  async function loginClaim() {
    const s = state(), l = lg(), d = mnl(); if (l.day === d) return { ok: false, error: 'claimed' };
    if (online) { try { const r = await rpc('cb_login_claim', {}, 1); if (!r || !r.ok) return { ok: false, error: (r && r.error) || 'failed' }; s.own = r.own; l.day = d; l.streak = r.streak | 0; return { ok: true, card: r.card, isNew: !!r.is_new }; } catch (e) { return { ok: false, error: 'network' }; } }
    const rar = roll(LOGIN_ODDS), pool = CARDS.concat(CB.CHAOS_CARDS || []).filter(c => c.rarity === rar), card = pool[Math.floor(Math.random() * pool.length)].id, isNew = !(s.own[card] > 0);
    if (l.done !== d && l.done !== dayBefore(d)) l.streak = 0; s.own[card] = (s.own[card] | 0) + 1; l.day = d; saveLocal();
    return { ok: true, card, isNew };
  }
  async function markPlayed() {
    const l = lg(), d = mnl(); if (l.day !== d || l.done === d) return { earned: false };
    if (online) { try { const r = await rpc('cb_login_played', {}, 1); if (!r || !r.ok) return { earned: false }; l.done = d; l.streak = r.earned ? 0 : r.streak | 0; l.free = r.free_packs | 0; return { earned: !!r.earned, streak: r.streak | 0 }; } catch (e) { return { earned: false }; } }
    l.done = d; l.streak = (l.streak | 0) + 1; let earned = false; if (l.streak >= 7) { l.streak = 0; l.free = (l.free | 0) + 1; earned = true; } saveLocal();
    return { earned, streak: earned ? 7 : l.streak };
  }
  async function openFree() {
    const s = state(), l = lg(); if ((l.free | 0) < 1) return { ok: false, error: 'no_free' }; const before = Object.assign({}, s.own);
    if (online) { try { const r = await rpc('cb_open_free', {}, 1); if (!r || !r.ok) return { ok: false, error: (r && r.error) || 'failed' }; s.own = r.own; s.packs++; l.free = Math.max(0, l.free - 1); return { ok: true, cards: r.cards, isNew: r.cards.map(c => !before[c]) }; } catch (e) { return { ok: false, error: 'network' }; } }
    const got = []; for (let i = 0; i < 5; i++) { let rar = roll(); if (i === 4 && !got.some(c => BY[c].rarity !== 'Common') && rar === 'Common') rar = 'Rare'; got.push(pickOf(rar)); }
    l.free--; s.packs++; got.forEach(c => s.own[c] = (s.own[c] | 0) + 1); saveLocal();
    return { ok: true, cards: got, isNew: got.map((c, i) => !before[c] && got.indexOf(c) === i) };
  }
  window.CBS = { init, state, isOnline, notice, own, loginInfo, loginClaim, markPlayed, openFree, sets, setSave, setDel, openPack, openChaos, CHAOS_PACK, forge, forgeInfo, reward: async (...a) => { const r = await reward(...a); markPlayed(); return r; }, saveDeck, deckFor, fixTeam, PACK, advClear: async (...a) => { const r = await advClear(...a); markPlayed(); return r; }, dailyStart, dailyWin: async () => { const r = await dailyWin(); markPlayed(); return r; }, dailyEnd, dailyEnd2, today, ADV_PAY, DAILY_PAY };
})();
