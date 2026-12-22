'use strict';
// Cloud save: one save per account (Supabase, supabase/idle_cloud_save.sql), shared by every device that signs in.
// Every cloud save has a revision number. A device may only replace the revision it last synced with, so a stale
// device can't silently overwrite newer progress: it loads the newer save, or asks when both sides changed.
const CLOUD_EVERY = 15000, CLOUD_META = 'cc-idle-cloud:' + ACCT, GUEST_KEY = 'cc-idle-rpg-v2';
let cloudState = '', cloudBusy = null, cloudTimer = null, cloudChecked = false, cloudOff = false, cloudAsk = null, cloudBoot = true;
const cloudOn = () => !!(online() && auth && ACCT && !cloudOff && !frozen);
const cloudMeta = () => JSON.parse(localStorage.getItem(CLOUD_META) || 'null') || { rev: 0, sig: '' };
const setCloudMeta = (m) => localStorage.setItem(CLOUD_META, JSON.stringify({ noGuest: cloudMeta().noGuest, ...m }));
function setCloudState(s) { cloudState = s; const c = $('cloud'); c.innerHTML = ic('cloud'); c.classList.toggle('synced', s === 'Saved to cloud'); const t = $('cloud-txt'); if (t) t.textContent = cloudText(); }
const cloudText = () => (!online() ? 'Cloud save is not available in this build.' : !auth ? 'Sign in to keep the same progress on every device.' : cloudState || 'Checking your cloud save…');

// The opponents list is rebuilt from the server, so it is neither uploaded nor counted as progress.
function cloudCopy(s) { const c = JSON.parse(JSON.stringify(s)); if (c.pvp) c.pvp.opps = []; return c; }
// Fingerprint that ignores key order (Postgres jsonb reorders keys) and the "last saved" time.
function cloudSig(s) {
  const canon = (v) => (Array.isArray(v) ? '[' + v.map(canon).join() + ']' : v && typeof v === 'object' ? '{' + Object.keys(v).sort().map((k) => JSON.stringify(k) + ':' + canon(v[k])).join() + '}' : JSON.stringify(v));
  const c = cloudCopy(s); delete c.ts;
  let a = 0xdeadbeef, b = 0x41c6ce57; const t = canon(c);
  for (let i = 0; i < t.length; i++) { const x = t.charCodeAt(i); a = Math.imul(a ^ x, 2654435761); b = Math.imul(b ^ x, 1597334677); }
  return (a >>> 0).toString(36) + (b >>> 0).toString(36) + t.length.toString(36);
}
const saveIsBlank = (s) => !s || !(s.battles || s.stage > 1 || (s.items || []).length || Object.keys(s.levels || {}).length || Object.keys(s.promo || {}).length);
const cloudShape = (s) => !!s && typeof s === 'object' && Array.isArray(s.party) && Array.isArray(s.items) && s.stage >= 1 && s.coins >= 0 && !!s.pvp && !!s.quests && !!s.levels && !!s.promo;
const furtherThan = (a, b) => (a.stage - b.stage || a.wins - b.wins || a.battles - b.battles || (a.ts || 0) - (b.ts || 0)) > 0;
const cloudRpc = (fn, args, opt) => Promise.race([rpc(fn, args, false, opt), new Promise((_, no) => setTimeout(() => no(new Error('timeout')), 20000))]);

function replaceLocal(next, meta) {
  const old = localStorage.getItem(KEY);
  frozen = true; // nothing may write the old in-memory save back before the reload
  try { if (old && !saveIsBlank(JSON.parse(old))) localStorage.setItem(KEY + ':backup', old); } catch (e) { /* storage full: the backup is optional */ }
  localStorage.setItem(KEY, JSON.stringify(next));
  if (meta) setCloudMeta(meta);
  location.reload();
}
const takeCloud = (r) => replaceLocal(r.save, { rev: r.rev, sig: cloudSig(r.save) });

function cloudSync(opt) {
  if (!cloudOn() || cloudAsk) return Promise.resolve();
  if (!cloudBusy) cloudBusy = cloudRun(opt).catch((e) => {
    if (/http 404/.test(e.message)) { cloudOff = true; setCloudState('Cloud save is not switched on yet. Progress is saved on this device.'); }
    else setCloudState(auth ? 'Could not reach the cloud. Progress is saved on this device.' : 'Please sign in again to sync.');
  }).then(() => { cloudBusy = null; });
  return cloudBusy;
}
async function cloudRun(opt) {
  for (let i = 0; i < 3; i++) {
    let m = cloudMeta();
    if (!cloudChecked || m.pending) {
      const r = await cloudRpc('idle_load_save', { p_rev: m.rev });
      if (!r.ok) throw new Error(r.error);
      if (r.save && !cloudShape(r.save)) { setCloudState('The cloud save could not be read. Progress is saved on this device.'); return; }
      // Until the player enters the game, only what was stored before this launch counts as this device's progress.
      const mine = cloudBoot && $('title') && !$('title').classList.contains('out') ? JSON.parse(BOOT_RAW || 'null') : save;
      if (r.rev !== m.rev && r.save) {
        const sig = cloudSig(r.save);
        if (sig === m.pending || sig === cloudSig(save)) m = { rev: r.rev, sig }; // our own upload whose reply was lost
        else if (saveIsBlank(mine) || (m.sig && cloudSig(mine) === m.sig)) { takeCloud(r); return; }
        else { askCloud(r); return; }
      } else m = { rev: r.rev, sig: r.rev ? m.sig : '' };
      setCloudMeta(m); cloudChecked = true; cloudBoot = false;
      if (saveIsBlank(save) && !cloudMeta().noGuest && askGuest(m)) return;
    }
    const sig = cloudSig(save);
    if (sig === m.sig) { setCloudState('Saved to cloud'); return; }
    setCloudState('Saving to cloud…');
    setCloudMeta({ ...m, pending: sig });
    const r = await cloudRpc('idle_store_save', { p_save: cloudCopy(save), p_rev: m.rev, p_force: false }, opt);
    if (r.ok) { setCloudMeta({ rev: r.rev, sig }); setCloudState('Saved to cloud'); return; }
    if (r.error !== 'conflict') { setCloudMeta(m); setCloudState(r.error === 'too_big' ? 'This save is too big for the cloud. Sell some gear.' : 'Cloud save failed: ' + r.error); return; }
    setCloudMeta(m); cloudChecked = false; // another device saved first: load it and compare
  }
}
async function forceCloud(s) { // replaces the cloud save on purpose; the server keeps the replaced one in prev_save
  const c = cloudCopy(s), r = await cloudRpc('idle_store_save', { p_save: c, p_rev: 0, p_force: true });
  if (!r.ok) throw new Error(r.error);
  setCloudMeta({ rev: r.rev, sig: cloudSig(c) }); cloudChecked = true; cloudBoot = false;
}
const saveCard = (title, s, when) => `<div class="panel save-card"><b>${title}</b>${row('star', 'Stage', stageLabel(s.stage))}${row('swords', 'Battles', fmt(s.battles || 0))}${row('coin', 'Coins', fmt(s.coins))}${row('chest', 'Gear', s.items.length)}<span class="muted sm">${when ? 'Saved ' + esc(new Date(when).toLocaleString()) : ''}</span></div>`;
function askCloud(r) {
  setCloudState('Paused: choose which progress to keep');
  const cloudBest = furtherThan(r.save, save);
  const useCloud = { label: 'Use cloud save', cls: cloudBest ? 'go' : 'ghost', fn: () => takeCloud(r) };
  const useMine = { label: 'Keep this device', cls: cloudBest ? 'ghost' : 'go', fn: () => { cloudAsk = null; forceCloud(save).then(() => setCloudState('Saved to cloud'), () => { setCloudState('Could not reach the cloud. Try again.'); toast('Could not reach the cloud', 'x'); }); } };
  openModal({ title: 'Which progress do you want to keep?', body: `<p>This device and your cloud save have different progress. The one you don't pick is replaced.</p><div class="save-cards">${saveCard('Cloud save', r.save, r.updated_at)}${saveCard('This device', save, save.ts)}</div>`,
    actions: cloudBest ? [useMine, useCloud] : [useCloud, useMine], onOpen: (bg) => { cloudAsk = bg; } });
}
// First sign-in on a device that was played without an account: offer to move that progress into the account.
function askGuest(m) {
  const g = JSON.parse(localStorage.getItem(GUEST_KEY) || 'null');
  if (!cloudShape(g) || saveIsBlank(g)) return false;
  setCloudState('Paused: choose how to start');
  openModal({ title: 'Move your progress to this account?', body: `<p>You played on this device before signing in. <b>${esc(ACCT)}</b> has no progress yet.</p>${saveCard('Played without an account', g, g.ts)}`,
    actions: [{ label: 'Start fresh', fn: () => { cloudAsk = null; setCloudMeta({ ...m, noGuest: true }); cloudSync(); } }, { label: 'Use this progress', cls: 'go', fn: () => replaceLocal(g) }], onOpen: (bg) => { cloudAsk = bg; } });
  return true;
}
function cloudSoon() { if (cloudOn() && !cloudTimer) cloudTimer = setTimeout(() => { cloudTimer = null; cloudSync(); }, CLOUD_EVERY); }
const cloudFlush = () => (cloudChecked ? cloudSync({ keepalive: true }) : Promise.resolve());
// Also asks again if the player closed the question without choosing (until then nothing is uploaded).
function cloudRecheck() { if (!cloudOn() || cloudBusy || (cloudAsk && cloudAsk.isConnected)) return; cloudAsk = null; cloudChecked = false; cloudSync(); }

async function signOut() {
  store(); await Promise.race([cloudFlush(), new Promise((ok) => setTimeout(ok, 4000))]);
  frozen = true; clearAuth(); location.reload();
}
function eraseSave() {
  const cloud = cloudOn();
  const close = openModal({ title: 'Erase save?', body: `<p>This deletes your squad, gear, coins and progress ${cloud ? 'on this device <b>and in your cloud save</b>, so every device you play on starts over' : 'on this device'}. It cannot be undone.</p>`,
    actions: [{ label: 'Cancel' }, { label: 'Erase everything', cls: 'no', fn: () => {
      (async () => {
        const blank = fresh();
        if (cloud) { if (cloudBusy) await cloudBusy; if (!cloudOff) await forceCloud(blank); }
        frozen = true; localStorage.removeItem(KEY + ':backup');
        if (cloud && !cloudOff) localStorage.setItem(KEY, JSON.stringify(blank)); else localStorage.removeItem(KEY);
        if (cloud) setCloudMeta({ ...cloudMeta(), noGuest: true });
        location.reload();
      })().catch(() => { close(); toast('Nothing erased: could not reach the cloud', 'x'); });
      return false;
    } }] });
}
$('cloud').onclick = () => openModal({ title: 'Cloud save', body: `<p>${auth ? `Signed in as <b>${esc(auth.user)}</b>. ` : ''}<span id="cloud-txt">${esc(cloudText())}</span></p>`,
  actions: auth ? [{ label: 'Close' }, { label: 'Sync now', cls: 'go', fn: () => { cloudRecheck(); return false; } }] : [{ label: 'Close' }, { label: 'Sign in', cls: 'go', fn: () => { show('arena'); const u = $('un'); if (u) u.focus(); } }] });
$('reset').onclick = eraseSave;
ACT.out = signOut;
syncHook = () => { syncSoon(); cloudSoon(); };
document.addEventListener('visibilitychange', () => { if (document.hidden) { store(); cloudFlush(); } else cloudRecheck(); });
window.addEventListener('online', cloudRecheck);
setCloudState('');
if (cloudOn()) bootGate = Promise.race([cloudSync(), new Promise((ok) => setTimeout(ok, 5000))]); // the title screen waits for this
