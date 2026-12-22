'use strict';
// Game state, rules and screens. Rules (combat, progression, rewards, saves) are unchanged from the original build;
// only presentation and layout were redesigned. See docs/AUDIT.md.
const ACCT = (JSON.parse(localStorage.getItem('cc-idle-auth') || 'null') || {}).user || ''; // progress is saved per signed-in account on this device
const P = Progress, R = P.RARITIES, KEY = 'cc-idle-rpg-v2' + (ACCT ? ':' + ACCT : ''), BATTLE_SEC = 6, OFFLINE_CAP = 8 * 3600, WINS_PER_STAGE = 10, STAGES_PER_CHAPTER = 10, DISP = 100;
const today = () => new Date().toISOString().slice(0, 10);
const fresh = () => ({ party: [], stage: 1, wins: 0, coins: 300, ts: Date.now(), battles: 0, levels: {}, promo: {}, items: [], nextItem: 1, pity: 0, speed: 1, sound: false,
  quests: { day: today(), wins: 0, pulls: 0, levels: 0, claimed: [] }, pvp: { rating: 1000, wins: 0, losses: 0, opps: [], seed: 1, uid: '', name: 'Player' } });
const BOOT_RAW = localStorage.getItem(KEY);
let save = Object.assign(fresh(), JSON.parse(BOOT_RAW || 'null') || {});
if (!save.pvp.uid) save.pvp.uid = Math.random().toString(36).slice(2, 12) + Math.random().toString(36).slice(2, 8);
if (!save.pvp.name) save.pvp.name = 'Player';
if (save.quests.day !== today()) save.quests = { day: today(), wins: 0, pulls: 0, levels: 0, claimed: [] };
if (!save.idleTs) save.idleTs = Date.now();
let running = false, timer = null, view = { screen: 'campaign', hero: null, rf: 'ALL', sort: 'id', fsel: null, bagf: 'all' };
const F = (id) => FIGHTERS.find((f) => f.id === id), EQ = Equipment;
// Formation: slots 1-2 are the front line (tank, brawler, angel/support), slots 3-5 the back line (caster, assassin).
const FRONT_ROLES = { TANK: 1, BRAWLER: 1, ANGEL: 1 };
function normalizeParty(ids) {
  let front = ids.filter((id) => FRONT_ROLES[F(id).role]), back = ids.filter((id) => !FRONT_ROLES[F(id).role]);
  back = back.concat(front.slice(2)); front = front.slice(0, 2);
  while (front.length < 2 && back.length > 2) { const k = back.reduce((b, id, i) => (F(id).hp > F(back[b]).hp ? i : b), 0); front.push(back.splice(k, 1)[0]); }
  return front.concat(back);
}
save.party = normalizeParty(save.party);
P.roleOf = (id) => (F(id) || {}).role;
// Old saves used 4 generic slots; convert each to a catalog item of the same rarity (rarity and owner are kept).
(function migrateItems() {
  const map = { weapon: 'main_hand', head: 'head', armor: 'chest', boots: 'feet' };
  save.items.forEach((it) => {
    if (it.cid) return;
    const slot = map[it.slot] || 'main_hand', n = parseInt(String(it.id).replace(/\D/g, ''), 10) || 0;
    const pool = EQ.ITEMS.filter((o) => o.slot === slot), d = Math.min(...pool.map((o) => Math.abs(o.rarity - it.rarity))), c = pool.filter((o) => Math.abs(o.rarity - it.rarity) === d), o = c[n % c.length];
    it.cid = o.id; it.slot = o.slot;
    if (it.owner && F(it.owner) && !EQ.canEquip(it, o.slot, F(it.owner).role)) it.owner = null;
  });
})();
let syncHook = null, bootGate = null, frozen = false; // frozen: the stored save was replaced or erased, a reload is coming
const store = () => { if (frozen) return; save.ts = Date.now(); localStorage.setItem(KEY, JSON.stringify(save)); if (syncHook) syncHook(); };
const rnd = Math.random;
const artUrl = (id) => `assets/fighters/${String(id).padStart(2, '0')}.webp`;
const dname = (f) => (f.name === 'ARCHANGEL' ? 'Archangel' : f.name.replace('FIGHTER ', 'Hero '));
const heroPower = (id) => F(id).power * P.statsFor(save, id).power * DISP * 10;
const heroHp = (id) => F(id).hp * P.statsFor(save, id).hp * DISP;
const heroSpeed = (id) => Math.round(Sim.baseSpeed(F(id)) * P.statsFor(save, id).speed);
const rcls = (r) => 'r' + r;
const step = () => save.wins % WINS_PER_STAGE + 1, isBoss = () => step() === WINS_PER_STAGE && !(save.farm > 0); // after a lost boss fight the next battles are regular farm fights
const chapter = () => Math.floor((save.stage - 1) / STAGES_PER_CHAPTER) + 1;
const stageLabel = (s) => `${Math.floor((s - 1) / STAGES_PER_CHAPTER) + 1}-${((s - 1) % STAGES_PER_CHAPTER) + 1}`;
// Idle income: coins per second grow with the campaign stage and the squad's levels; it accrues even with no fight running, up to the offline cap.
const idleRate = () => 0.2 + 0.1 * (save.stage - 1) + 0.02 * save.party.reduce((s, id) => s + (save.levels[id] || 1), 0);
const idleSec = () => Math.min(OFFLINE_CAP, Math.max(0, (Date.now() - (save.idleTs || Date.now())) / 1000));
const idleStored = () => Math.floor(idleRate() * idleSec());
function claimIdle() { const c = idleStored(); if (c <= 0) return; save.coins += c; save.idleTs = Date.now(); store(); toast('+' + fmt(c) + ' coins from idle income', 'coin'); renderTop(); renderCampaign(true); }
const sess = { battles: 0, wins: 0, coins: 0, gear: 0, start: Date.now() };
const logs = [];
const log = (t) => { logs.unshift(t); logs.length = Math.min(logs.length, 30); const l = $('log'); if (l) l.textContent = logs.join('\n'); };
const RN = (r) => R[r].id;
const SLOT_ICON = { main_hand: 'sword', off_hand: 'shield', head: 'helmet', chest: 'armor', shoulders: 'armor', hands: 'fist', legs: 'boot', feet: 'boot', back: 'wings', accessory: 'star', artifact: 'orb' };
const itemName = (it) => (it.cid ? EQ.BY_ID[it.cid].name : `${RN(it.rarity)} ${it.slot}`);
const itemStatText = (it) => (it.cid ? Object.entries(EQ.BY_ID[it.cid].stats).map(([k, v]) => `+${+(v * EQ.starMult(it)).toFixed(1)}% ${k}`).join(' · ') : '');
const starsTxt = (it) => (it.stars ? '★'.repeat(it.stars) : '');
let audio = null;
function sfx(freqs) {
  if (!save.sound) return;
  try { audio = audio || new AudioContext(); freqs.forEach((f, i) => { const o = audio.createOscillator(), g = audio.createGain(); o.frequency.value = f; g.gain.value = 0.05; o.connect(g); g.connect(audio.destination);
    const t = audio.currentTime + i * 0.09; o.start(t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12); o.stop(t + 0.13); }); } catch (e) { /* audio unavailable */ }
}
const roleBadge = (role) => `<span class="rolebadge" data-role="${role}" data-tip="${ROLE_NAME[role]}">${ic(ROLE_IC[role])}</span>`;
const pips = (t) => `<span class="pips" aria-label="Promotion tier ${t} of 6">${Array.from({ length: 6 }, (_, i) => `<i class="pip" style="${i < t ? 'background:var(--r' + (i + 1) + ')' : ''}"></i>`).join('')}</span>`;
const row = (icon, label, val) => `<div class="statrow"><span>${icon ? ic(icon) : ''}${label}</span><b>${val}</b></div>`;

/* ---------- game rules (unchanged) ---------- */
function enemyMult() { const m = 1 + 0.08 * (save.stage - 1); return { hp: m * (isBoss() ? 1.4 : 1), power: m * (isBoss() ? 1.2 : 1) }; }
function enemyParty(seed) { return [0, 1, 2, 3, 4].map((i) => FIGHTERS[(seed * 7 + i * 13 + save.stage * 3) % FIGHTERS.length]); }
function addItem(source, minRarity) { const it = P.randomItem('i' + save.nextItem++, source, rnd, minRarity || 0); save.items.push(it); return it; }
function partyMult() {
  const m = {}; save.party.forEach((id) => m[id] = P.statsFor(save, id));
  const avg = (k) => save.party.reduce((s, id) => s + m[id][k], 0) / save.party.length;
  return { hp: avg('hp'), power: avg('power'), speed: avg('speed') };
}

/* ---------- campaign ---------- */
function showIdleArena() {
  const ids = save.party.length ? save.party : [1, 2, 3, 4, 5], B = enemyParty(save.battles + 1);
  buildArena(ids, B.map((f) => f.id), ids.map((id) => save.levels[id] || 1), B.map(() => save.stage * 2),
    ids.map((id) => Math.round(Sim.baseSpeed(F(id)) * (save.party.length ? partyMult().speed : 1))), B.map((f) => Math.round(Sim.baseSpeed(f))));
  setHud(`Stage ${stageLabel(save.stage)}${isBoss() ? ' · Boss' : ''} · Battle ${step()}/${WINS_PER_STAGE}`);
  $('info').textContent = save.party.length ? 'Ready' : 'Build a squad first';
}
function fightOnce() {
  if (!save.party.length) return 3000;
  const farm = save.farm > 0, seed = save.battles + 1, boss = isBoss(), stage = save.stage, A = save.party.slice(), Bf = enemyParty(seed);
  const res = Sim.simulate(A.map(F), Bf, { seed, record: true, multA: partyMult(), multB: enemyMult(), levelsA: A.map((id) => save.levels[id] || 1), levelsB: stage * 2, modsA: A.map((id) => P.modsFor(save, id)), boss });
  save.battles++; sess.battles++;
  const info = { win: res.winner === 'A', label: `Stage ${stageLabel(stage)}${boss ? ' · Boss' : ''}`, rows: [], acts: [] };
  const dmg = A.map(() => 0); res.ev.forEach((e) => { if (e.s === 0) dmg[e.i] += e.d * DISP; });
  const mv = dmg.indexOf(Math.max(...dmg));
  if (res.winner === 'A') {
    const c = 10 + stage * 2 * (boss ? 3 : 1); if (!farm) save.wins++; save.coins += c; save.quests.wins++; sess.wins++; sess.coins += c;
    info.rows.push({ icon: 'coin', label: 'Coins', value: '+' + c, cls: 'good' });
    let drop = '';
    if (boss || rnd() < 0.15) { const it = addItem(boss ? 'boss' : 'enemy'); drop = ' · ' + itemName(it); sess.gear++; info.rows.push({ icon: SLOT_ICON[it.slot], label: 'Gear dropped', value: itemName(it), cls: 'r' + it.rarity }); }
    sfx(boss ? [523, 659, 784] : [660]); log(`Stage ${stage}${boss ? ' boss' : ''}: win +${c} coins${drop}`);
  } else log(`Stage ${stage}${boss ? ' boss' : ''}: ${res.winner === 'B' ? 'defeat' : 'draw'}`);
  if (farm) { save.farm--; info.rows.push({ icon: 'coin', label: 'Farm battle', value: save.farm ? save.farm + ' more before the boss' : 'Boss next' }); }
  else if (boss && res.winner !== 'A') { save.farm = 5; info.rows.push({ icon: 'coin', label: 'Boss too strong', value: 'Farm 5 battles to level up' }); }
  const prev = save.stage; save.stage = Math.floor(save.wins / WINS_PER_STAGE) + 1;
  if (save.stage > prev) info.rows.push({ icon: 'star', label: 'Stage cleared', value: 'Next: ' + stageLabel(save.stage), cls: 'good' });
  info.rows.push({ icon: 'swords', label: 'Rounds', value: `${res.time} (${res.actions} actions)` }, { icon: 'bolt', label: 'Damage dealt', value: fmt(dmg.reduce((a, b) => a + b, 0)) },
    { icon: 'crown', label: 'MVP', value: dname(F(A[mv])) + ' · ' + fmt(dmg[mv]) });
  info.acts = [{ label: 'Next battle', cls: 'go', fn: skipWait }, { label: 'Stop', cls: 'ghost', fn: toggleRun }];
  store();
  let wait = BATTLE_SEC * 1000 / save.speed;
  if (view.screen === 'campaign') { const ms = playBattle(res, A, Bf.map((f) => f.id), info.label, stage * 2, () => showResult(info)); wait = ms + 3000; }
  renderTop(); renderCampaign(true);
  return wait;
}
function loop() { if (!running) return; const d = fightOnce(); timer = setTimeout(loop, d); }
function skipWait() { if (!running) return; clearTimeout(timer); loop(); }
function applyOffline() {
  if (!save.party.length || !save.wasRunning) return null;
  const away = Math.min((Date.now() - save.ts) / 1000, OFFLINE_CAP), n = Math.floor(away / BATTLE_SEC);
  if (n <= 0) return null;
  let coins = 0, wins = 0, drops = 0;
  for (let i = 0; i < n; i++) {
    const chance = Math.max(0.2, 1 - (save.stage - 1) * 0.05);
    if (rnd() < chance) { wins++; coins += 10 + save.stage * 2; save.wins++; save.stage = Math.floor(save.wins / WINS_PER_STAGE) + 1; if (rnd() < 0.15) { addItem('enemy'); drops++; } }
  }
  save.coins += coins; save.battles += n; save.quests.wins += wins;
  log(`Away ${Math.floor(away / 60)} min: ${wins}/${n} wins, +${coins} coins, ${drops} gear`);
  return { away, n, wins, coins, drops };
}
function toggleRun() {
  running = !running; save.wasRunning = running; store(); clearTimeout(timer);
  if (running) { log('Adventure started.'); loop(); } else { clearPending(); log('Adventure stopped.'); if (view.screen === 'campaign') showIdleArena(); }
  renderCampaign(true);
}
function mini(id, lv, sp) { const f = F(id); return `<div class="mini">${roleBadge(f.role)}<img src="${artUrl(id)}" alt="${esc(dname(f))}"><small>Lv ${lv}</small><small>${ic('bolt')}${sp}</small></div>`; }
function renderCampaign(light) {
  const has = save.party.length > 0, boss = isBoss(), em = enemyMult(), B = enemyParty(save.battles + 1);
  const pm = has ? partyMult() : { speed: 1 };
  $('prep').innerHTML = `<div class="panel-h">${ic('swords')}Battle preparation${boss ? ' <span class="tag" style="color:var(--bad)">Boss</span>' : ''}</div>` + (has ? `
    <div class="prep"><div class="lineup">${save.party.map((id) => mini(id, save.levels[id] || 1, Math.round(Sim.baseSpeed(F(id)) * pm.speed))).join('')}</div><div class="vs">VS</div>
    <div class="lineup foe">${B.map((f) => mini(f.id, save.stage * 2, Math.round(Sim.baseSpeed(f)))).join('')}</div></div>
    <div style="margin:10px 0">${row('star', 'Stage', stageLabel(save.stage))}${row('swords', 'Battle in stage', `${step()} / ${WINS_PER_STAGE}`)}${row('skull', 'Enemy level', save.stage * 2)}${row('heart', 'Enemy HP / attack', `x${em.hp.toFixed(2)} / x${em.power.toFixed(2)}`)}</div>
    <button class="btn big ${running ? 'no' : 'go'}" data-act="go" style="width:100%">${running ? 'Stop adventure' : 'Start adventure'}</button>` :
    `<p class="muted">Your squad is empty. Pick five heroes to start fighting.</p><button class="btn go" data-s="squad">${ic('squad')}Build squad</button>`);
  const base = (chapter() - 1) * STAGES_PER_CHAPTER;
  $('path-h').innerHTML = `${ic('trophy')}Chapter ${chapter()}`;
  $('path').innerHTML = Array.from({ length: STAGES_PER_CHAPTER }, (_, i) => { const s = base + i + 1, c = s < save.stage ? 'done' : s === save.stage ? 'cur' : '';
    return `<div class="node ${c} ${i === STAGES_PER_CHAPTER - 1 ? 'boss' : ''}" aria-label="Stage ${s}">${s < save.stage ? ic('check') : i === STAGES_PER_CHAPTER - 1 ? ic('skull') : s}</div>` + (i < STAGES_PER_CHAPTER - 1 ? '<div class="conn"></div>' : ''); }).join('');
  $('squadmini').innerHTML = `<div class="panel-h">${ic('squad')}Squad</div>` + (has ? save.party.map((id, i) => `<div class="statrow"><span>${i < 2 ? 'Front' : 'Back'} · ${esc(dname(F(id)))}</span><b>${fmt(heroPower(id))}</b></div>`).join('') : '<p class="muted">No heroes selected.</p>') +
    `<button class="btn sm ghost" data-s="squad" style="margin-top:8px">Edit squad</button>`;
  const cap = idleRate() * OFFLINE_CAP;
  $('idle').innerHTML = `<div class="panel-h">${ic('coin')}Idle income</div>${row('coin', 'Per second', idleRate().toFixed(2))}${row('chest', 'Stored', `<span id="idle-amt">${fmt(idleStored())}</span>`)}
    <div class="bar" style="margin:6px 0"><i id="idle-bar" style="width:${Math.min(100, idleStored() / cap * 100)}%"></i></div>
    <button class="btn go sm" data-act="claim" style="width:100%" ${idleStored() < 1 ? 'disabled' : ''} id="idle-btn">Claim coins</button>
    <p class="muted sm" style="margin:8px 0 0">Higher stage and hero levels raise it. It fills for up to 8 hours.</p>`;
  $('sess').innerHTML = `<div class="panel-h">${ic('coin')}This session</div>${row('swords', 'Battles', sess.battles)}${row('trophy', 'Wins', sess.wins)}${row('coin', 'Coins earned', fmt(sess.coins))}${row('chest', 'Gear found', sess.gear)}
    <p class="muted sm" style="margin:8px 0 0">While away, battles continue for up to 8 hours.</p>`;
  $('log-h').innerHTML = `${ic('scroll')}Log`;
  if (!light && !running) showIdleArena();
}

/* ---------- heroes ---------- */
function autoTeam() {
  const pick = ['TANK', 'BRAWLER', 'CASTER', 'RUSHER', 'ANGEL'].map((r) => FIGHTERS.filter((f) => f.role === r).sort((a, b) => b.hp * b.power - a.hp * a.power)[0]).filter(Boolean).map((f) => f.id);
  save.party = normalizeParty(pick.slice(0, 5)); store(); refresh();
}
function toggleParty(id) { const i = save.party.indexOf(id); if (i >= 0) save.party.splice(i, 1); else if (save.party.length < 5) save.party.push(id); else log('Squad is full (5).'); save.party = normalizeParty(save.party); store(); refresh(); }
function levelUp(id) {
  const l = save.levels[id] || 1, c = P.levelCost(l); if (save.coins < c) return;
  save.coins -= c; save.levels[id] = l + 1; save.quests.levels++;
  for (const k of Object.keys(Sim.SKILL_UNLOCK)) if (Sim.SKILL_UNLOCK[k] === l + 1 && F(id).skills[k]) { toast(`Skill unlocked: ${k} · ${F(id).skills[k].name}`); sfx([784, 1047]); }
  store(); refresh();
}
function promote(id) {
  const t = save.promo[id] || 0, l = save.levels[id] || 1;
  if (t >= R.length - 1 || l < P.promoLevelReq(t) || save.coins < P.promoCost(t)) return;
  save.coins -= P.promoCost(t); save.promo[id] = t + 1; store(); refresh();
}
function equip(id, slot, itemId) { save.items.forEach((it) => { if (it.owner === id && it.slot === slot) it.owner = null; }); const it = save.items.find((x) => x.id === itemId); if (it && EQ.canEquip(it, slot, F(id).role)) it.owner = id; store(); refresh(); }
const ROLES = ['TANK', 'BRAWLER', 'CASTER', 'RUSHER', 'ANGEL'];
function heroList() {
  const l = FIGHTERS.filter((f) => view.rf === 'ALL' || f.role === view.rf);
  const key = { id: (f) => f.id, power: (f) => -heroPower(f.id), level: (f) => -(save.levels[f.id] || 1), speed: (f) => -heroSpeed(f.id) }[view.sort];
  return l.sort((a, b) => key(a) - key(b) || a.id - b.id);
}
function hcard(f, sel) {
  const t = save.promo[f.id] || 0;
  return `<button class="hcard ${sel ? 'sel' : ''} ${save.party.includes(f.id) ? 'in' : ''}" data-role="${f.role}" data-view="${f.id}" style="${t ? 'border-color:var(--r' + t + ')' : ''}" aria-label="${esc(dname(f))} level ${save.levels[f.id] || 1}">
    <span class="lv">${save.levels[f.id] || 1}</span>${roleBadge(f.role)}<img loading="lazy" src="${artUrl(f.id)}" alt=""><span class="nm">${esc(dname(f))}</span></button>`;
}
function filters(on) {
  return `<div class="tabs" role="tablist">${['ALL', ...ROLES].map((r) => `<button class="tab ${view.rf === r ? 'on' : ''}" data-rf="${r}">${r === 'ALL' ? 'All' : ROLE_NAME[r]}</button>`).join('')}</div>` + (on ? `<div class="tabs">${[['id', 'Number'], ['power', 'Power'], ['level', 'Level'], ['speed', 'Speed']].map(([k, n]) => `<button class="tab ${view.sort === k ? 'on' : ''}" data-sort="${k}">${n}</button>`).join('')}</div>` : '');
}
function renderHeroes() {
  const id = view.hero || save.party[0] || 1, f = F(id), l = save.levels[id] || 1, t = save.promo[id] || 0, aura = R[t].aura, inP = save.party.includes(id), list = heroList();
  const role = f.role, worn = save.items.filter((it) => it.owner === id);
  const slots = EQ.SLOTS.map((sl) => {
    const opts = save.items.filter((it) => it.slot === sl && (!it.owner || it.owner === id) && EQ.canEquip(it, sl, role)).sort((a, b) => b.rarity - a.rarity), cur = worn.find((it) => it.slot === sl);
    const eff = cur ? Math.round(EQ.efficiency(cur, role) * 100) : 0;
    return `<div class="slotbox"><div class="slot ${cur ? rcls(cur.rarity) : ''}" ${cur ? `data-tip="${esc(itemArt(cur).name + ': ' + itemStatText(cur) + (eff < 100 ? ' (' + eff + '% efficiency)' : ''))}" tabindex="0"` : ''}>${cur ? iimg(cur) : ic(SLOT_ICON[sl])}<span>${cur ? RN(cur.rarity) : EQ.SLOT_NAME[sl]}</span></div>
      <select aria-label="${EQ.SLOT_NAME[sl]}" data-eq="${id}" data-slot="${sl}" style="width:84px"><option value="">${cur ? 'Unequip' : 'Empty'}</option>${opts.map((it) => `<option value="${it.id}" ${cur && cur.id === it.id ? 'selected' : ''}>${esc(itemArt(it).name)} (${RN(it.rarity)})${EQ.efficiency(it, role) < 1 ? ' 85%' : ''}</option>`).join('')}</select></div>`;
  }).join('');
  const mods = P.modsFor(save, id), pct = (v) => Math.round(v * 100) + '%';
  const combat = (mods ? [mods.dr && row('shield', 'Damage reduction', pct(mods.dr)), mods.evade && row('wings', 'Evade', pct(mods.evade)), mods.crit && row('bolt', 'Crit chance / damage', pct(mods.crit) + ' / +' + pct(mods.critDmg)), mods.pen && row('dagger', 'Penetration', pct(mods.pen))].filter(Boolean).join('') : '') +
    worn.filter((it) => EQ.BY_ID[it.cid].effect).map((it) => `<div class="statrow"><span>${esc(itemArt(it).name)}</span><b style="font-size:12px;color:${EQ.PASSIVES[it.cid] ? 'var(--good)' : 'var(--muted)'}">${EQ.PASSIVES[it.cid] ? 'Active' : 'Text only'}</b></div><div class="muted sm" style="padding:0 8px 4px">${esc(EQ.BY_ID[it.cid].effect)}</div>`).join('');
  const sc = EQ.setCounts(worn), setRows = EQ.SETS.filter((st) => sc[st.id]).map((st) => `<div class="statrow"><span>${esc(st.name)}</span><b>${sc[st.id]}/${st.pieces.length}</b></div>` + st.bonuses.filter((bn) => sc[st.id] >= bn.need).map((bn) => `<div class="muted sm" style="padding:0 8px 4px">${bn.need}-piece: ${esc(bn.text)}</div>`).join('')).join('');
  const sk = ['Q', 'W', 'E', 'R'].map((k) => { const sd = f.skills[k]; if (!sd) return ''; const need = Sim.SKILL_UNLOCK[k], on = l >= need;
    return `<div class="skill ${on ? '' : 'locked'}"><div class="key">${on ? k : ic('lock')}</div><div><b>${esc(sd.name)}</b><span class="muted sm">${on ? `${esc(sd.type)} · Damage ${esc(sd.damage)} · Cooldown ${Sim.TURN_CD[k]} rounds` : `Unlocks at level ${need}`}</span></div></div>`; }).join('');
  const cost = P.levelCost(l), pc = t < R.length - 1 ? P.promoCost(t) : 0, pl = t < R.length - 1 ? P.promoLevelReq(t) : 0;
  $('s-heroes').innerHTML = `<div class="heroes"><div class="panel"><div class="panel-h">${ic('heroes')}Heroes (${list.length}/${FIGHTERS.length})</div>${filters(true)}<div class="grid">${list.map((x) => hcard(x, x.id === id)).join('')}</div></div>
  <div class="panel profile"><div class="art ${aura ? 'aura-' + aura : ''}"><button class="nav l" data-nav="-1" aria-label="Previous hero">${ic('left')}</button><img src="${artUrl(id)}" alt="${esc(dname(f))}"><button class="nav r" data-nav="1" aria-label="Next hero">${ic('right')}</button></div>
    <h2>${esc(dname(f))}</h2><div class="tc" style="margin:4px 0 8px">${roleBadge(f.role)} <span class="rtxt">${ROLE_NAME[f.role]}</span> · ${aura ? aura + ' aura' : 'no aura'} ${pips(t)}</div>
    <div style="margin-bottom:10px">${row('crown', 'Level', l)}${row("star", "Power", fmt(heroPower(id)))}${row('heart', 'HP', fmt(heroHp(id)))}${row('sword', 'Attack', fmt(F(id).power * P.statsFor(save, id).power * DISP))}${row('bolt', 'Speed', heroSpeed(id))}</div>
    <div class="tc" style="margin-bottom:10px"><button class="btn go" data-lv="${id}" ${save.coins < cost ? 'disabled' : ''}>${ic('up')}Level up ${ic('coin')}${cost}</button>
      <button class="btn" data-promo="${id}" ${t >= R.length - 1 || l < pl || save.coins < pc ? 'disabled' : ''}>${t >= R.length - 1 ? 'Max tier' : `Promote ${ic('coin')}${pc} · Lv ${pl}`}</button>
      <button class="btn ${inP ? 'no' : 'go'}" data-tp="${id}">${inP ? 'Remove from squad' : 'Add to squad'}</button></div>
    <div class="panel-h">Equipment</div><div style="margin-bottom:8px"><button class="btn sm go" data-autoeq="${id}">Auto equip this hero</button> <button class="btn sm ghost" data-autoeq="all">Auto equip whole squad</button></div><div class="slots" style="margin-bottom:10px">${slots}</div>${combat ? `<div class="panel-h">Combat</div><div style="margin-bottom:10px">${combat}</div>` : ''}${setRows ? `<div class="panel-h">Set bonuses</div><div style="margin-bottom:10px">${setRows}</div>` : ''}<div class="panel-h">Skills</div>${sk}</div></div>`;
}

/* ---------- squad formation ---------- */
const FPOS = [[62, 34], [62, 68], [34, 22], [30, 48], [34, 76]];
function renderSquad() {
  const sel = view.fsel, n = save.party.length;
  const slots = FPOS.map(([x, y], i) => { const id = save.party[i], f = id ? F(id) : null;
    return `<button class="fslot ${f ? '' : 'empty'} ${sel === i ? 'sel' : ''}" data-fs="${i}" style="left:${x}%;top:${y}%;z-index:${y}" aria-label="Slot ${i + 1} ${f ? esc(dname(f)) : 'empty'}"><div class="pad"></div><span class="tagn">${i + 1}</span>
      ${f ? `<img src="${artUrl(id)}" alt=""><div class="info">${esc(dname(f))}</div>` : `<div class="plus">${ic('plus')}</div>`}</button>`; }).join('');
  const comp = ROLES.map((r) => `${ROLE_NAME[r]} ${save.party.filter((id) => F(id).role === r).length}`).join(' · ');
  const tray = FIGHTERS.filter((f) => view.rf === 'ALL' || f.role === view.rf).sort((a, b) => heroPower(b.id) - heroPower(a.id));
  const selId = sel !== null ? save.party[sel] : null;
  $('s-squad').innerHTML = `<div class="formation"><div><div class="panel"><div class="panel-h">${ic('squad')}Formation</div>
    <div class="board"><span class="lbl" style="left:10px">Back line</span><span class="lbl" style="right:10px">Front line</span>${slots}</div>
    <p class="muted sm" style="margin:8px 0">Front line (slots 1-2): tanks, brawlers and angels. Back line (slots 3-5): casters and assassins. Heroes are placed automatically by role.</p>
    <div class="tc"><button class="btn go sm" data-auto="1">Auto squad</button> <button class="btn ghost sm" data-clear="1">Clear</button>${selId ? ` <button class="btn no sm" data-fremove="1">Remove ${esc(dname(F(selId)))}</button>` : ''}</div></div>
    <div class="panel"><div class="panel-h">${ic('bolt')}Squad strength</div><div class="strength">
      <div class="cell"><b>${fmt(save.party.reduce((s, id) => s + heroPower(id), 0))}</b>Power</div><div class="cell"><b>${fmt(save.party.reduce((s, id) => s + heroHp(id), 0))}</b>Total HP</div>
      <div class="cell"><b>${n ? Math.max(...save.party.map(heroSpeed)) : 0}</b>Fastest</div><div class="cell"><b>${n}/5</b>Heroes</div></div>
      <p class="muted sm" style="margin:8px 0 0">${comp}</p></div></div>
    <div class="panel"><div class="panel-h">${ic('heroes')}Roster</div>${filters(false)}<div class="grid">${tray.map((f) => hcard(f, false).replace('data-view=', 'data-fput=')).join('')}</div></div></div>`;
}
function fslot(i) {
  const a = view.fsel;
  if (a !== null && a !== i && a < save.party.length && i < save.party.length) { const t = save.party[a]; save.party[a] = save.party[i]; save.party[i] = t; view.fsel = null; save.party = normalizeParty(save.party); store(); }
  else view.fsel = a === i ? null : i;
  renderSquad(); renderTop();
}
function fput(id) {
  const sel = view.fsel, j = save.party.indexOf(id);
  if (sel === null) { if (j >= 0) view.fsel = j; else if (save.party.length < 5) save.party.push(id); else { log('Squad is full: select a slot first.'); toast('Squad is full. Select a slot to replace.', 'lock'); } }
  else {
    if (j >= 0 && j !== sel) { if (sel < save.party.length) { save.party[j] = save.party[sel]; save.party[sel] = id; } else { save.party.splice(j, 1); save.party.push(id); } }
    else if (j < 0) { if (sel < save.party.length) save.party[sel] = id; else save.party.push(id); }
    view.fsel = null; save.party = normalizeParty(save.party);
  }
  store(); renderSquad(); renderTop();
}

/* ---------- summon / bag / quests ---------- */
let lastPulls = [];
function pull(n) {
  const cost = n === 10 ? P.GACHA_COST * 9 : P.GACHA_COST;
  if (save.coins < cost) { log('Not enough coins.'); return; }
  save.coins -= cost; const got = [];
  for (let i = 0; i < n; i++) { save.pity++; const it = addItem('gacha', save.pity >= P.GACHA_PITY ? 3 : 0); if (it.rarity >= 3) save.pity = 0; got.push(it); save.quests.pulls++; }
  lastPulls = got; sfx(got.some((i) => i.rarity >= 4) ? [523, 659, 784, 1047] : got.some((i) => i.rarity >= 3) ? [523, 659] : [440]);
  store(); renderSummon(); renderTop();
}
const iimg = (it) => `<img class="iart" src="${itemArt(it).src}" alt="">`;
const icard = (it, delay) => `<div class="icard ${rcls(it.rarity)} ${delay !== undefined ? 'new' : ''}" ${delay !== undefined ? `style="animation-delay:${delay}ms"` : ''}>${iimg(it)}<b class="iname">${esc(itemArt(it).name)} <span class="stars">${starsTxt(it)}</span></b><span class="rtxt">${RN(it.rarity)}</span><span>${EQ.SLOT_NAME[it.slot] || it.slot}</span><span class="muted">${itemStatText(it)}</span>${it.cid && EQ.BY_ID[it.cid].effect ? `<span class="muted sm">${esc(EQ.BY_ID[it.cid].effect)}</span>` : ''}${it.owner ? `<span class="tag">${esc(dname(F(it.owner)))}</span>` : ''}</div>`;
function renderSummon() {
  const tot = P.DROP.gacha.reduce((a, b) => a + b, 0);
  $('s-summon').innerHTML = `<div class="panel tc"><div class="panel-h" style="justify-content:center">${ic('chest')}Summon</div>
    <p class="muted">Equipment from common to secret. An epic or better is guaranteed every ${P.GACHA_PITY} pulls.</p>
    <div class="bar" style="max-width:260px;margin:0 auto 4px"><i style="width:${save.pity / P.GACHA_PITY * 100}%"></i></div><p class="muted sm">Pity ${save.pity} / ${P.GACHA_PITY}</p>
    <button class="btn go big" data-pull="1" ${save.coins < P.GACHA_COST ? 'disabled' : ''}>Pull x1 ${ic('coin')}${P.GACHA_COST}</button> <button class="btn big" data-pull="10" ${save.coins < P.GACHA_COST * 9 ? 'disabled' : ''}>Pull x10 ${ic('coin')}${P.GACHA_COST * 9}</button></div>
    ${lastPulls.length ? `<div class="panel"><div class="panel-h">Last summon</div><div class="grid">${lastPulls.map((it, i) => icard(it, i * 90)).join('')}</div></div>` : ''}
    <div class="panel"><div class="panel-h">Drop rates</div><table class="odds"><tr><th>Rarity</th><th>Chance</th></tr>${P.DROP.gacha.map((w, i) => `<tr class="${rcls(i)}"><td class="rtxt">${RN(i)}</td><td>${(w / tot * 100).toFixed(1)}%</td></tr>`).join('')}</table></div>`;
}
function sell() { let n = 0; save.items = save.items.filter((it) => { if (!it.owner && it.rarity <= 1) { n++; return false; } return true; }); save.coins += n * 5; log(`Sold ${n} items for ${n * 5} coins`); store(); renderBag(); renderTop(); }
// ---- Auto-equip and star forging ----
function autoEquip(only) {
  const squad = only ? [only] : save.party.slice(); if (!squad.length) { toast('Build a squad first', 'lock'); return; }
  const pool = save.items.filter((it) => it.cid && (!it.owner || squad.includes(it.owner)));
  pool.forEach((it) => { it.owner = null; });
  const val = (it, id) => { const b = EQ.itemBonus(it, F(id).role); return b.hp + b.power + b.speed * 2; };
  let n = 0;
  for (const slot of EQ.SLOTS) {
    const pairs = [];
    for (const it of pool) if (EQ.BY_ID[it.cid].slot === slot) for (const id of squad) if (EQ.canEquip(it, slot, F(id).role)) pairs.push([val(it, id), it, id]);
    pairs.sort((a, b) => b[0] - a[0]); const usedI = new Set(), usedH = new Set();
    for (const [, it, id] of pairs) if (!usedI.has(it) && !usedH.has(id)) { it.owner = id; usedI.add(it); usedH.add(id); n++; }
  }
  log(`Auto-equipped ${n} items`); toast(`Equipped ${n} best items`, 'check'); store(); refresh();
}
function forgeGroups() {
  const g = {};
  for (const it of save.items) if (it.cid && (it.stars || 0) < EQ.MAX_STARS) (g[it.cid + ':' + (it.stars || 0)] = g[it.cid + ':' + (it.stars || 0)] || []).push(it);
  return Object.values(g).filter((l) => l.length >= 3);
}
function forgeOne(list) {
  const base = list.find((x) => x.owner) || list[0], others = list.filter((x) => x !== base && !x.owner).slice(0, 2);
  if (others.length < 2) return false;
  base.stars = (base.stars || 0) + 1; save.items = save.items.filter((x) => !others.includes(x)); return true;
}
function forge(key) { const l = forgeGroups().find((g) => g[0].cid + ':' + (g[0].stars || 0) === key); if (l && forgeOne(l)) { toast('Forged +1 star', 'check'); store(); renderBag(); } }
function forgeAll() { let n = 0, again = true; while (again) { again = false; for (const l of forgeGroups()) if (forgeOne(l)) { n++; again = true; break; } } log(`Forged ${n} times`); toast(n ? `Forged ${n} times` : 'Nothing to forge', n ? 'check' : 'x'); store(); renderBag(); }
function forgePanel() {
  const gs = forgeGroups(); return `<div class="panel" style="margin-bottom:10px"><div class="panel-h">Forge</div><p class="muted sm">Merge 3 copies of the same item and star level into 1 with +1 star (+${EQ.STAR_PCT * 100}% stats per star, max ${EQ.MAX_STARS}). Keeps an equipped copy.</p>${gs.length ? gs.map((l) => `<div class="quest" style="border:0;padding:2px 0"><div class="body"><b>${esc(itemArt(l[0]).name)}</b> <span class="stars">${starsTxt(l[0])}</span> <span class="muted sm">x${l.length}</span></div><button class="btn sm go" data-forge="${l[0].cid}:${l[0].stars || 0}">Forge</button></div>`).join('') + '<button class="btn sm" data-forgeall="1">Forge all</button>' : '<p class="muted sm">No item has 3 copies yet.</p>'}</div>`;
}
function renderBag() {
  const items = save.items.filter((it) => view.bagf === 'all' || it.slot === view.bagf).sort((a, b) => b.rarity - a.rarity);
  $('s-bag').innerHTML = `<div class="panel"><div class="panel-h">${ic('bag')}Bag (${save.items.length}) · Codex ${new Set(save.items.map((i) => i.cid)).size}/${EQ.ITEMS.length}</div>
    <div class="tabs">${['all', ...EQ.SLOTS].map((s) => `<button class="tab ${view.bagf === s ? 'on' : ''}" data-bagf="${s}">${s === 'all' ? 'All' : ic(SLOT_ICON[s]) + EQ.SLOT_NAME[s]}</button>`).join('')}</div>
    <div class="grid" style="margin-bottom:10px">${items.map((it) => icard(it)).join('') || '<p class="muted">No gear here yet. Win battles or summon.</p>'}</div>
    ${forgePanel()}<button class="btn sm ghost" data-sell="1">Sell unequipped common and uncommon (${ic('coin')}5 each)</button></div>`;
}
const QUESTS = [{ id: 'wins', label: 'Win 20 battles', need: 20, key: 'wins', reward: 150 }, { id: 'pulls', label: 'Do 3 summons', need: 3, key: 'pulls', reward: 100 }, { id: 'levels', label: 'Level up 2 times', need: 2, key: 'levels', reward: 80 }];
function claim(id) { const q = QUESTS.find((x) => x.id === id); if (save.quests[q.key] < q.need || save.quests.claimed.includes(id)) return; save.quests.claimed.push(id); save.coins += q.reward; store(); renderQuests(); renderTop(); }
function renderQuests() {
  $('s-quests').innerHTML = `<div class="panel"><div class="panel-h">${ic('scroll')}Daily quests</div>` + QUESTS.map((q) => { const v = Math.min(save.quests[q.key], q.need), done = save.quests.claimed.includes(q.id);
    return `<div class="quest"><div class="body"><b>${q.label}</b> <span class="muted sm">${v}/${q.need} · +${q.reward} coins</span><div class="bar"><i style="width:${v / q.need * 100}%"></i></div></div><button class="btn sm go" data-q="${q.id}" ${done || v < q.need ? 'disabled' : ''}>${done ? 'Claimed' : 'Claim'}</button></div>`; }).join('') + '</div>';
}

/* ---------- PvP arena ---------- */
const CFG = window.CCLASH_CONFIG || {}, EM = (u) => u + '@clash.player', UOK = /^[a-z0-9_]{3,16}$/;
const online = () => !!(CFG.url && CFG.key);
let auth = JSON.parse(localStorage.getItem('cc-idle-auth') || 'null');
async function authCall(path, body) { const r = await fetch(CFG.url + '/auth/v1/' + path, { method: 'POST', headers: { apikey: CFG.key, 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); return r.json(); }
function setAuth(j, user) { auth = { user, access: j.access_token, refresh: j.refresh_token }; localStorage.setItem('cc-idle-auth', JSON.stringify(auth)); }
function clearAuth() { auth = null; localStorage.removeItem('cc-idle-auth'); }
let refreshing = null;
// Refresh tokens work once, so parallel calls share one refresh and a token already renewed by another tab is reused.
function refreshAuth(used) {
  const saved = JSON.parse(localStorage.getItem('cc-idle-auth') || 'null');
  if (saved && auth && saved.user === auth.user && saved.access !== used) { auth = saved; return Promise.resolve(true); }
  if (auth.access !== used) return Promise.resolve(true);
  if (!refreshing) refreshing = authCall('token?grant_type=refresh_token', { refresh_token: auth.refresh }).then((j) => { if (j.access_token) setAuth(j, auth.user); return !!j.access_token; }).finally(() => { refreshing = null; });
  return refreshing;
}
async function rpc(fn, args, retried, opt) {
  const used = auth && auth.access, body = JSON.stringify(args || {});
  const r = await fetch(`${CFG.url}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: CFG.key, 'Content-Type': 'application/json', Authorization: 'Bearer ' + (used || CFG.key) }, body, keepalive: !!(opt && opt.keepalive) && body.length < 20000 }); // browsers cap keepalive bodies at 64 KB
  if (r.status === 401 && auth && !retried) { if (await refreshAuth(used)) return rpc(fn, args, true, opt); clearAuth(); renderArena(); }
  if (!r.ok) throw new Error('http ' + r.status); return r.json();
}
async function signIn(create) {
  const u = $('un').value.trim().toLowerCase(), p = $('pw').value;
  if (!UOK.test(u) || p.length < 6) { log('Username: 3-16 letters, numbers or _. Password: 6+ characters.'); toast('Username 3-16 letters/numbers, password 6+', 'lock'); return; }
  try {
    const j = await authCall(create ? 'signup' : 'token?grant_type=password', { email: EM(u), password: p });
    if (!j.access_token) { log(create ? 'Could not create the account (name may be taken).' : 'Wrong username or password.'); toast(create ? 'Could not create account' : 'Wrong username or password', 'x'); return; }
    setAuth(j, u);
    if (create) { const c = await rpc('claim_username', { name: u }); if (c !== 'ok' && c !== 'already') log('Username problem: ' + c); }
    store(); location.reload(); // reload so this account loads its own progress
  } catch (e) { log('Could not reach the server.'); toast('Could not reach the server', 'x'); }
}
// ---- Saved builds: your squad (levels, tiers, gear stats) is uploaded automatically while signed in, so anyone can fight it, even offline. ----
function myBuild() {
  const heroes = save.party.map((id) => { const st = P.statsFor(save, id), m = P.modsFor(save, id);
    return { id, lv: save.levels[id] || 1, tier: save.promo[id] || 0, hp: +st.hp.toFixed(4), power: +st.power.toFixed(4), speed: +st.speed.toFixed(4), ...(m ? { mods: m } : {}) }; });
  return { v: 1, score: Math.round(save.party.reduce((x, id) => x + heroPower(id), 0)), heroes };
}
let lastSynced = '', syncTimer = null, syncState = '';
function syncSoon() { if (!auth || save.party.length !== 5) return; clearTimeout(syncTimer); syncTimer = setTimeout(syncBuild, 2500); }
async function syncBuild() {
  if (!auth || save.party.length !== 5) return;
  const b = myBuild(), j = JSON.stringify(b); if (j === lastSynced) return;
  try { const r = await rpc('idle_save_build', { p_build: b }); if (r.ok) { lastSynced = j; save.pvp.rating = r.rating; syncState = 'Saved build online'; renderTop(); if (view.screen === 'arena') renderArena(); } else syncState = 'Build not saved: ' + r.error; }
  catch (e) { syncState = 'Could not reach the server'; }
}
syncHook = syncSoon;
// Turns a server opponent (with a saved build) into the arguments of Sim.simulate. Values are clamped again on this side.
function oppFromServer(o) {
  const num = (v, lo, hi, d) => { const x = +v; return x >= lo && x <= hi ? x : d; };
  const hs = (o.build && o.build.heroes) || [];
  const t = { name: String(o.name || 'Player').slice(0, 16), uid: String(o.uid), rating: +o.rating || 0, party: hs.map((h) => h.id), hp: num(o.hp, 0.1, 30, 1), power: num(o.power, 0.1, 30, 1), speed: num(o.speed, 0.1, 30, 1) };
  if (hs.length === 5 && new Set(t.party).size === 5 && t.party.every((id) => Number.isInteger(id) && id >= 1 && id <= FIGHTERS.length)) {
    t.multB = hs.map((h) => ({ hp: num(h.hp, 0.1, 60, 1), power: num(h.power, 0.1, 60, 1), speed: num(h.speed, 0.5, 5, 1) }));
    t.levelsB = hs.map((h) => Math.max(1, Math.min(500, Math.floor(+h.lv) || 1)));
    t.modsB = hs.map((h) => (h.mods && typeof h.mods === 'object' ? h.mods : null));
    t.score = +(o.build && o.build.score) || 0;
  } else t.party = (o.party || []).slice(0, 5);
  return t;
}
function refreshLocal(keep) { save.pvp.opps = (keep ? save.pvp.opps : []).concat(P.ghostOpponents(save.pvp.rating, rnd, FIGHTERS.length, 5 - (keep ? save.pvp.opps.length : 0))); store(); renderArena(); }
async function refreshOpps(keep) {
  if (auth) {
    try {
      await syncBuild();
      const r = await rpc('idle_opponents', { lim: 5 });
      if (!r.ok) log(r.error === 'upload_team_first' ? 'Fill your squad of 5 first so players can fight your build.' : 'Could not load opponents.');
      else { save.pvp.rating = r.rating; const list = (r.opponents || []).map(oppFromServer).filter((t) => t.party.length === 5);
        save.pvp.opps = list.concat(P.ghostOpponents(save.pvp.rating, rnd, FIGHTERS.length, Math.max(0, 5 - list.length))); store(); renderArena(); renderTop(); return; }
    } catch (e) { log('Server unreachable, using practice teams.'); }
  }
  refreshLocal(keep);
}
let lbRows = null, lbBusy = false;
async function loadBoard() {
  if (!online() || lbBusy) return; lbBusy = true;
  try { lbRows = await rpc('idle_lb', { lim: 50 }); } catch (e) { lbRows = null; toast('Leaderboard unavailable', 'x'); }
  lbBusy = false; if (view.screen === 'arena') renderArena();
}
// Fights one opponent. Server opponents use their saved build; practice teams use the old averaged stats.
async function pvpRun(o, afterWin) {
  if (!o || save.party.length !== 5) { log('Pick a full squad of 5 first.'); toast('Squad needs 5 heroes', 'lock'); return; }
  const seed = save.pvp.seed++, A = save.party.slice(), build = !!o.multB;
  const simOpts = build
    ? { multA: A.map((id) => { const st = P.statsFor(save, id); return { hp: st.hp, power: st.power, speed: st.speed }; }), multB: o.multB, levelsA: A.map((id) => save.levels[id] || 1), levelsB: o.levelsB, modsA: A.map((id) => P.modsFor(save, id)), modsB: o.modsB }
    : { multA: partyMult(), multB: { hp: o.hp, power: o.power, speed: o.speed }, levelsA: A.map((id) => save.levels[id] || 1), levelsB: o.lv || 20, modsA: A.map((id) => P.modsFor(save, id)) };
  const res = Sim.simulate(A.map(F), o.party.map(F), { seed, record: true, ...simOpts });
  const won = res.winner === 'A', before = save.pvp.rating;
  if (o.uid && auth) {
    try { const r = await rpc('idle_submit_result', { p_opp: o.uid, p_won: won }); if (r.ok) save.pvp.rating = r.rating; else { log('Result not counted: ' + r.error); toast(r.error === 'too_fast' ? 'Wait a few seconds between fights' : 'Result not counted', 'lock'); return; } }
    catch (e) { log('Server unreachable. Result not counted.'); return; }
  } else save.pvp.rating = Math.max(0, save.pvp.rating + P.ratingDelta(won));
  show('arena'); mountArena($('arena-slot2'));
  const info = { win: won, label: 'Arena vs ' + o.name, rows: [{ icon: 'trophy', label: 'Rating', value: `${before} → ${save.pvp.rating}`, cls: won ? 'good' : '' }], acts: [{ label: 'Back to arena', cls: 'go', fn: () => { renderArena(); if (lbRows) loadBoard(); } }] };
  if (won) { save.pvp.wins++; const it = addItem('pvp'); save.coins += 30; info.rows.push({ icon: 'coin', label: 'Coins', value: '+30', cls: 'good' }, { icon: SLOT_ICON[it.slot], label: 'Gear dropped', value: itemName(it), cls: 'r' + it.rarity }); log(`Arena vs ${o.name}: win, rating ${save.pvp.rating}, +30 coins, ${itemName(it)}`); }
  else { save.pvp.losses++; log(`Arena vs ${o.name}: defeat, rating ${save.pvp.rating}`); }
  info.rows.push({ icon: 'swords', label: 'Rounds', value: `${res.time} (${res.actions} actions)` });
  store(); renderTop(); if (afterWin) afterWin();
  playBattle(res, A, o.party.slice(), 'Arena vs ' + esc(o.name), build ? Math.max(...o.levelsB) : (o.lv || 20), () => { showResult(info); if (save.pvp.opps.length < 3) { if (auth) refreshOpps(false); else refreshLocal(true); } });
}
const pvpFight = (i) => { const o = save.pvp.opps[i]; return pvpRun(o, () => save.pvp.opps.splice(i, 1)); };
async function challenge(uid) {
  try { const r = await rpc('idle_get_build', { p_uid: uid }); if (!r.ok) { toast('Player not available', 'x'); return; } await pvpRun(oppFromServer(r.opponent)); }
  catch (e) { toast('Could not load that build', 'x'); }
}
function renderArena() {
  const acct = !online() ? '<span class="muted sm">Online arena is not set up yet. Practice teams work offline.</span>' : auth
    ? `Signed in as <b>${esc(auth.user)}</b> <button class="btn sm ghost" data-act="out">Sign out</button> <span class="muted sm">${save.party.length === 5 ? esc(syncState || 'Your squad build is saved online automatically') : 'Fill your squad of 5 to appear on the leaderboard'}</span>`
    : `<input id="un" placeholder="username" maxlength="16" aria-label="Username"> <input id="pw" type="password" placeholder="password" aria-label="Password"> <button class="btn sm" data-act="si">Sign in</button> <button class="btn sm go" data-act="su">Create account</button><div class="muted sm" style="margin-top:6px">Sign in to play the same progress on every device, fight other players' saved builds and join the leaderboard.</div>`;
  const tab = view.at || 'fight';
  const head = `<div class="panel"><div class="panel-h">${ic('arena')}Arena · ${save.pvp.rating} · ${save.pvp.wins}W/${save.pvp.losses}L</div><div style="margin-bottom:8px">${acct}</div>
    <div class="tabs"><button class="tab ${tab === 'fight' ? 'on' : ''}" data-at="fight">Opponents</button>${online() ? `<button class="tab ${tab === 'ranks' ? 'on' : ''}" data-at="ranks">Leaderboard</button>` : ''}</div></div>`;
  const noSquad = save.party.length !== 5 ? `<div class="panel"><p class="muted">You need a full squad of 5 to fight in the arena.</p><button class="btn go sm" data-s="squad">Build squad</button></div>` : '';
  let body;
  if (tab === 'ranks') {
    body = `<div class="panel"><div class="panel-h">${ic('trophy')}Leaderboard <button class="btn sm ghost" data-act="board" style="margin-left:auto">Refresh</button></div>` + (!lbRows ? '<p class="muted">Loading...</p>' : lbRows.length ? `<table class="odds"><tr><th>#</th><th>Player</th><th>Rating</th><th></th></tr>${lbRows.map((r) => {
      const me = auth && r.username === auth.user;
      return `<tr style="${me ? 'background:#ffffff14' : ''}"><td>${r.rank}</td><td>${esc(r.username)} <span class="muted sm">${r.wins}W/${r.losses}L · power ${fmt(r.score)}</span></td><td>${r.rating}</td><td>${me || !auth ? '' : `<button class="btn sm go" data-ch="${esc(r.uid)}" ${save.party.length !== 5 ? 'disabled' : ''}>Fight</button>`}</td></tr>`; }).join('')}</table>` : '<p class="muted">No players yet. Be the first: fill a squad of 5 while signed in.</p>') + '</div>';
  } else {
    body = `<div class="panel"><button class="btn sm" data-act="refresh">Refresh opponents</button> <span class="muted sm">Real players are matched by rating. Their saved builds fight even when they are offline.</span></div>` + noSquad +
      save.pvp.opps.map((o, i) => `<div class="panel"><div class="quest" style="border:0;padding:0 0 8px"><div class="body"><b class="h">${esc(o.name)}</b> ${o.uid ? '<span class="tag">Player</span>' : '<span class="tag">Practice</span>'}${o.rating ? ` <span class="tag">${o.rating}</span>` : ''}${o.score ? ` <span class="tag">power ${fmt(o.score)}</span>` : ` <span class="tag">x${o.power.toFixed(2)} power</span>`}</div><button class="btn sm go" data-pvp="${i}" ${save.party.length !== 5 ? 'disabled' : ''}>Fight</button></div>
      <div class="lineup">${o.party.map((id, j) => `<div class="mini">${roleBadge(F(id).role)}<img src="${artUrl(id)}" alt="${esc(dname(F(id)))}">${o.levelsB ? `<small>Lv ${o.levelsB[j]}</small>` : ''}</div>`).join('')}</div></div>`).join('');
  }
  $('arena-body').innerHTML = head + body;
}

/* ---------- shell ---------- */
const NAV = [['campaign', 'swords', 'Battle'], ['heroes', 'heroes', 'Heroes'], ['squad', 'squad', 'Squad'], ['summon', 'chest', 'Summon'], ['bag', 'bag', 'Bag'], ['arena', 'arena', 'Arena'], ['quests', 'scroll', 'Quests']];
$('nav').innerHTML = NAV.map(([s, i, n]) => `<button data-s="${s}" aria-label="${n}">${ic(i)}<span>${n}</span></button>`).join('');
function renderTop() {
  $('chip-coins').innerHTML = ic('coin') + '<span>' + fmt(save.coins) + '</span>'; $('chip-rating').innerHTML = ic('trophy') + '<span>' + save.pvp.rating + '</span>';
  $('chip-stage').innerHTML = ic('star') + '<span>' + stageLabel(save.stage) + '</span>';
  $('snd').innerHTML = ic(save.sound ? 'soundOn' : 'soundOff'); $('reset').innerHTML = ic('reset');
}
const RENDER = { heroes: renderHeroes, squad: renderSquad, summon: renderSummon, bag: renderBag, quests: renderQuests, arena: renderArena, campaign: () => renderCampaign(true) };
function refresh() { renderTop(); RENDER[view.screen](); }
function show(name) {
  view.screen = name; document.querySelectorAll('.screen').forEach((s) => s.classList.toggle('on', s.id === 's-' + name));
  document.querySelectorAll('#nav button').forEach((b) => { b.classList.toggle('on', b.dataset.s === name); b.setAttribute('aria-current', b.dataset.s === name ? 'page' : 'false'); });
  if (name === 'campaign') { mountArena($('arena-slot')); clearPending(); if (!running) showIdleArena(); renderCampaign(true); }
  else if (name === 'arena') { mountArena($('arena-slot2')); clearPending(); showIdleArena(); renderArena(); }
  else RENDER[name]();
  window.scrollTo(0, 0);
}
function stepHero(dir) { const l = heroList(), cur = view.hero || save.party[0] || 1, i = Math.max(0, l.findIndex((f) => f.id === cur)); view.hero = l[(i + dir + l.length) % l.length].id; renderHeroes(); }
const ACT = {
  go: toggleRun, claim: claimIdle, board: loadBoard, si: () => signIn(false), su: () => signIn(true),
  refresh: () => refreshOpps(false),
};
document.addEventListener('click', (e) => {
  const t = e.target.closest('[data-s],[data-act],[data-auto],[data-clear],[data-view],[data-nav],[data-lv],[data-promo],[data-tp],[data-pull],[data-sell],[data-autoeq],[data-forge],[data-forgeall],[data-q],[data-pvp],[data-rf],[data-sort],[data-fs],[data-fput],[data-fremove],[data-bagf],[data-at],[data-ch]'); if (!t) return;
  const d = t.dataset;
  if (d.s) show(d.s); else if (d.act) ACT[d.act](); else if (d.auto) autoTeam();
  else if (d.clear) { save.party = []; view.fsel = null; store(); refresh(); }
  else if (d.view) { view.hero = +d.view; renderHeroes(); if (innerWidth < 1000) window.scrollTo(0, document.querySelector('.profile').offsetTop - 60); }
  else if (d.nav) stepHero(+d.nav);
  else if (d.lv) levelUp(+d.lv); else if (d.promo) promote(+d.promo); else if (d.tp) toggleParty(+d.tp);
  else if (d.rf) { view.rf = d.rf; refresh(); } else if (d.sort) { view.sort = d.sort; refresh(); }
  else if (d.fs !== undefined) fslot(+d.fs); else if (d.fput) fput(+d.fput);
  else if (d.fremove) { if (view.fsel !== null && view.fsel < save.party.length) save.party.splice(view.fsel, 1); view.fsel = null; store(); renderSquad(); renderTop(); }
  else if (d.bagf) { view.bagf = d.bagf; renderBag(); }
  else if (d.at) { view.at = d.at; renderArena(); if (d.at === 'ranks') loadBoard(); }
  else if (d.ch) challenge(d.ch);
  else if (d.pull) pull(+d.pull); else if (d.sell !== undefined) sell(); else if (d.autoeq) autoEquip(d.autoeq === 'all' ? 0 : +d.autoeq); else if (d.forge) forge(d.forge); else if (d.forgeall) forgeAll(); else if (d.q) claim(d.q); else if (d.pvp !== undefined) pvpFight(+d.pvp);
});
document.addEventListener('change', (e) => { const s = e.target; if (s.dataset && s.dataset.eq) equip(+s.dataset.eq, s.dataset.slot, s.value); });
$('snd').onclick = () => { save.sound = !save.sound; store(); renderTop(); sfx([660, 880]); };
window.addEventListener('beforeunload', () => store());
setInterval(() => { const a = $('idle-amt'); if (!a) return; const st = idleStored(); a.textContent = fmt(st); $('idle-bar').style.width = Math.min(100, st / (idleRate() * OFFLINE_CAP) * 100) + '%'; $('idle-btn').disabled = st < 1; }, 1000);
if (!save.pvp.opps.length) save.pvp.opps = P.ghostOpponents(save.pvp.rating, rnd, FIGHTERS.length, 5);
const offline = applyOffline();
if (save.wasRunning && save.party.length) { running = true; timer = setTimeout(loop, 800); log('Adventure resumed.'); }
store(); renderTop(); show('campaign');
if (offline) openModal({ title: 'Welcome back', body: `<p class="muted">Away for ${Math.floor(offline.away / 60)} min.</p>${row('swords', 'Battles', offline.n)}${row('trophy', 'Wins', offline.wins)}${row('coin', 'Coins', '+' + fmt(offline.coins))}${row('chest', 'Gear found', offline.drops)}`, actions: [{ label: 'Continue', cls: 'go' }] });

/* ---------- title screen with real asset preloading ---------- */
(function () {
  const ids = [1, 6, 12, 20, 33];
  const sn = $('tsnow'); for (let i = 0; i < 30; i++) { const e = document.createElement('i'); e.className = 'flake'; e.style.cssText = `left:${(i * 3.4) % 100}%;--s:${3 + (i % 4) * 2}px;animation-duration:${5 + (i % 6)}s;animation-delay:${-(i % 8)}s`; sn.appendChild(e); }
  // Only the title art and fonts gate the Enter button; the rest of the roster loads in the background.
  const urls = ids.map(artUrl); let done = 0; const bar = $('loadbar').firstElementChild, btn = $('enter');
  let isReady = false; const ready = () => { if (bootGate) { $('loadtxt').textContent = 'Checking your cloud save'; bootGate.then(() => { bootGate = null; if (!frozen) ready(); }); return; } if (isReady) return; isReady = true; bar.style.animation = 'none'; bar.style.width = '100%'; btn.disabled = false; $('loadtxt').textContent = 'Ready'; btn.focus(); FIGHTERS.forEach((f) => { new Image().src = artUrl(f.id); }); };
  const tick = () => { done++; bar.style.width = Math.round(done / (urls.length + 1) * 100) + '%'; if (done >= urls.length + 1) ready(); };
  urls.forEach((u) => { const im = new Image(); im.onload = im.onerror = tick; im.src = u; });
  (document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve()).then(tick, tick);
  setTimeout(ready, 2000);
  btn.onclick = () => { if (!save.soundSet) { save.sound = true; save.soundSet = true; store(); renderTop(); } sfx([523, 659, 784, 1047]); $('title').classList.add('out'); setTimeout(() => $('title').remove(), 700); };
})();
