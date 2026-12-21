'use strict';
// Battle presentation. Pure view layer: it replays the events produced by Sim.simulate and never changes results.
// Depends on globals from app.js (save, F, artUrl, R, PACING) that exist by the time these functions run.
const POS_L = [[38, 62], [38, 82], [14, 58], [25, 70], [14, 82]]; // all on the snow field, back line farther away
const ACTION_MS = 800; // one fighter acts per action; x2 and x3 speed it up
const SK_COL = { Q: '#5ad1ff', W: '#b57bff', E: '#ff9a3c', R: '#ff3cc8', X: '#ff8ad8' };
const MELEE = { TANK: 1, BRAWLER: 1 };
let arenaIds = { A: [], B: [] };
let pending = [];

function mountArena(parent) { const a = $('arena'); a.hidden = false; parent.appendChild(a); }
function clearPending() { pending.forEach(clearTimeout); pending = []; }
const unit = (c, i) => $('arena').querySelector(`.fx[data-c="${c}"][data-i="${i}"]`);
const pos = (u) => [parseFloat(u.style.left), parseFloat(u.style.top)];
function hpBar(c, i, frac) { const u = unit(c, i); if (u) u.querySelector('.hp i').style.width = Math.max(0, frac * 100) + '%'; }

function buildArena(A, B, lvA, lvB, spA, spB) {
  const a = $('arena');
  arenaIds = { A: A.slice(), B: B.slice() };
  let h = '<div class="aur"></div><div class="moon"></div><div class="mtn"></div>' + scene('castle') + '<div class="ground"></div><div class="fog"></div><div id="snow"></div><div class="vig"></div>' +
    scene('tree', '', 'left:3%') + scene('tree', '', 'left:93%') + scene('tree', '', 'left:27%;bottom:46%;opacity:.7;width:3.6%') + scene('tree', '', 'left:70%;bottom:46%;opacity:.7;width:3.6%');
  h += `<div class="hud"></div><div id="info" class="chip"></div><button class="btn sm" id="spd" aria-label="Battle speed">x${save.speed}</button><div id="order" aria-label="Turn order"></div>`;
  const side = (ids, cls, lv, sps) => ids.map((id, i) => {
    const [x, y] = POS_L[i], X = cls === 'e' ? 100 - x : x, f = F(id);
    const au = cls === 'p' ? R[save.promo[id] || 0].aura : null;
    return `<div class="fx ${cls}${au ? ' aura-' + au : ''}" data-c="${cls}" data-i="${i}" data-bx="${X}" data-by="${y}" style="left:${X}%;top:${y}%;z-index:${Math.round(y)}">` +
      `<span class="lv">${lv[i]}</span><span class="rolebadge" data-role="${f.role}">${ic(ROLE_IC[f.role])}</span><div class="ring"></div><img src="${artUrl(id)}" alt="">` +
      `<div class="hp"><i></i></div><div class="nm">${esc(dname(f))}</div><div class="sp">${ic('bolt')}${sps ? sps[i] : Math.round(Sim.baseSpeed(f))}</div></div>`;
  }).join('');
  h += side(A, 'p', lvA, spA) + side(B, 'e', lvB, spB);
  a.innerHTML = h;
  const sn = $('snow');
  for (let i = 0; i < 30; i++) {
    const e = document.createElement('i'); e.className = 'flake';
    e.style.cssText = `left:${(i * 3.4) % 100}%;--s:${3 + (i % 4) * 2}px;animation-duration:${4 + (i % 5)}s;animation-delay:${-(i % 7)}s`;
    sn.appendChild(e);
  }
  $('spd').onclick = () => { save.speed = save.speed % 3 + 1; $('spd').textContent = 'x' + save.speed; store(); };
}
function setHud(text) { const h = document.querySelector('#arena .hud'); if (h) h.innerHTML = `<span class="chip">${text}</span>`; }

function fxEl(cls, x, y, txt, ms, css) {
  const d = document.createElement('div'); d.className = cls;
  if (txt) d.textContent = txt;
  d.style.left = x + '%'; d.style.top = y + '%';
  if (css) Object.assign(d.style, css);
  $('arena').appendChild(d); setTimeout(() => d.remove(), ms); return d;
}
function proj(ax, ay, tx, ty, col, size, ms) {
  const p = fxEl('proj', ax, ay, '', ms + 60, { width: size + 'px', height: size + 'px', background: `radial-gradient(circle,#fff,${col} 50%,transparent 72%)`, boxShadow: `0 0 ${size}px ${col}` });
  p.animate([{ left: ax + '%', top: ay + '%' }, { left: tx + '%', top: ty + '%' }], { duration: ms, easing: 'ease-in', fill: 'forwards' });
}
// Every hero has its own signature: a color family, a spell shape and a melee style, derived from its id. View only.
const SKH = { Q: 0, W: 28, E: 55, R: 85, X: 0 };
const sigOf = (id) => ({ hue: (id * 47) % 360, cast: id % 6, melee: (id * 5 + 2) % 6 });
const actorId = (e) => arenaIds[e.s === 0 ? 'A' : 'B'][e.i];
const sigCol = (id, k, l) => `hsl(${(sigOf(id).hue + (SKH[k] || 0)) % 360} 95% ${l || 62}%)`;
function line(ax, ay, tx, ty, cls, col, ms, th) {
  const A = $('arena'), W = A.clientWidth, H = A.clientHeight, dx = (tx - ax) * W / 100, dy = (ty - ay) * H / 100, len = Math.hypot(dx, dy), ang = Math.atan2(dy, dx) * 180 / Math.PI;
  const d = fxEl(cls, ax, ay, '', ms + 40, { width: len + 'px', height: th + 'px', background: col, boxShadow: `0 0 14px ${col}`, transformOrigin: '0 50%', transform: `rotate(${ang}deg)` });
  d.animate([{ opacity: 1, transform: `rotate(${ang}deg) scaleY(1)` }, { opacity: 0, transform: `rotate(${ang}deg) scaleY(.2)` }], { duration: ms, easing: 'ease-out', fill: 'forwards' });
  return d;
}
function arc(ax, ay, tx, ty, col, size, ms) {
  const p = fxEl('proj', ax, ay, '', ms + 60, { width: size + 'px', height: size + 'px', background: `radial-gradient(circle,#fff,${col} 50%,transparent 72%)`, boxShadow: `0 0 ${size}px ${col}` });
  p.animate([{ left: ax + '%', top: ay + '%' }, { left: (ax + tx) / 2 + '%', top: Math.min(ay, ty) - 22 + '%', offset: .5 }, { left: tx + '%', top: ty + '%' }], { duration: ms, easing: 'ease-in-out', fill: 'forwards' });
}
function starShot(ax, ay, tx, ty, col, size, ms) {
  const p = fxEl('proj star', ax, ay, '', ms + 60, { width: size * 1.3 + 'px', height: size * 1.3 + 'px', background: col, boxShadow: `0 0 ${size}px ${col}`, borderRadius: 0 });
  p.animate([{ left: ax + '%', top: ay + '%', rotate: '0deg' }, { left: tx + '%', top: ty + '%', rotate: '540deg' }], { duration: ms, easing: 'ease-in', fill: 'forwards' });
}
// Spell effects scale with the damage (power) of the cast. Returns ms until impact.
function castFx(e, au, tu) {
  const id = actorId(e), sg = sigOf(id), [ax, ay] = pos(au), [tx, ty] = pos(tu), col = sigCol(id, e.k), size = Math.max(18, Math.min(72, 16 + e.d * DISP / 120));
  au.classList.add('casting'); setTimeout(() => au.classList.remove('casting'), 400);
  fxEl('pulse', ax, ay, '', 500, { borderColor: col });
  if (e.aoe && e.k !== 'X') {
    if (e.lead) {
      fxEl('rune', e.ts === 0 ? 26 : 74, 62, '', 950, { borderColor: col, boxShadow: `0 0 30px ${col}, inset 0 0 24px ${col}` });
      for (let n = 0; n < 5; n++) setTimeout(() => proj(ax, ay, e.ts === 0 ? 26 + (n - 2) * 4 : 74 + (n - 2) * 4, 62 + (n % 2 ? 8 : -8), col, size * 0.7, 260), n * 40);
    }
    return 320;
  }
  if (e.k === 'X') return 120;
  const ms = e.k === 'W' ? 200 : 300;
  if (e.k === 'R') {
    for (let n = 0; n < 4; n++) setTimeout(() => (sg.cast === 5 ? starShot : proj)(ax + (n - 1.5) * 2, ay - 18, tx, ty, col, size * 0.8, 260), n * 90);
    return 460;
  }
  switch (sg.cast) {
    case 1: line(ax, ay, tx, ty, 'beam bolt', col, 260, 7); return 120;            // jagged lightning
    case 2: for (let n = 0; n < 4; n++) setTimeout(() => proj(ax, ay, tx, ty, col, size * (1 - n * .18), ms), n * 35); return ms + 100; // comet with a tail
    case 3: for (let n = 0; n < 5; n++) proj(ax, ay + (n - 2) * 2.5, tx, ty + (n - 2) * 2.5, col, size * .5, ms); return ms + 10; // shard volley
    case 4: arc(ax, ay, tx, ty, col, size, ms + 150); return ms + 160;               // lobbed spell
    case 5: starShot(ax, ay, tx, ty, col, size, ms); return ms + 10;                 // spinning star
    default: proj(ax, ay, tx, ty, col, size, ms); return ms + 10;                    // orb
  }
}
function meleeFx(e, au, tu) {
  const id = actorId(e), sg = sigOf(id), col = sigCol(id, e.k, 70);
  const [tx, ty] = pos(tu), bx = +au.dataset.bx, by = +au.dataset.by, away = e.s === 0 ? -7 : 7, rush = e.role === 'RUSHER';
  au.classList.add(rush ? 'dash' : 'strike');
  au.style.left = (rush ? tx - away : tx + away) + '%'; au.style.top = (ty + (rush ? -2 : 0)) + '%'; // assassins slip behind, melee stand point-blank
  const t = rush ? 90 : 150, slash = (rot, delay, w) => setTimeout(() => fxEl('slash', tx, ty, '', 260, { transform: `translate(-50%,-50%) rotate(${rot}deg)`, background: `linear-gradient(90deg,transparent,${col},#fff,transparent)`, boxShadow: `0 0 14px ${col}`, width: (w || 13) + '%' }), delay);
  switch (sg.melee) {
    case 1: slash(-35, t); slash(35, t + 40); break;                                              // cross cut
    case 2: setTimeout(() => { fxEl('pulse', tx, ty + 8, '', 500, { borderColor: col, width: '18%', height: '7%', aspectRatio: 'auto', boxShadow: `0 0 20px ${col}` }); }, t); break; // ground smash shockwave
    case 3: slash(-60, t, 9); slash(10, t + 60, 11); slash(40, t + 120, 9); break;                 // flurry
    case 4: setTimeout(() => line(tx + away, ty, tx, ty, 'beam', col, 220, 6), t - 40); break;     // thrust
    case 5: setTimeout(() => fxEl('pulse', tx, ty, '', 500, { borderColor: col, width: '16%', boxShadow: `0 0 18px ${col}` }), t); break; // spin ring
    default: slash(-35, t);
  }
  if (rush) slash(35, t + 30);
  setTimeout(() => { au.style.left = bx + '%'; au.style.top = by + '%'; au.classList.remove('strike', 'dash'); }, rush ? 380 : 430);
  return t;
}
function applyHit(e, tu, tc) {
  tu.classList.add('hit'); setTimeout(() => tu.classList.remove('hit'), 140);
  hpBar(tc, e.ti, e.hp / e.max);
  const [x, y] = pos(tu);
  fxEl('dmg' + (e.k === 'X' || e.crit ? ' sp' : ''), x, y - 6, e.miss ? 'Miss' : (e.crit ? 'Crit -' : '-') + fmt(e.d * DISP), 1000);
  if (e.surv) fxEl('dmg sp', x, y - 14, 'Saved!', 1200);
  fxEl('spark' + (e.k === 'X' ? ' big' : ''), x, y, '', 350, e.k === 'X' ? null : { background: sigCol(actorId(e), e.k, 85) });
  if (e.k === 'X' && !REDUCED) {
    const a = $('arena');
    if (!a.classList.contains('shake')) {
      a.classList.add('shake'); setTimeout(() => a.classList.remove('shake'), 350);
      const fl = document.createElement('div'); fl.className = 'flash'; a.appendChild(fl); setTimeout(() => fl.remove(), 300);
    }
  }
  if (e.hp <= 0) tu.classList.add('dead');
}
function buildOrder(list) {
  const o = $('order'); if (!o || !list) return;
  o.innerHTML = list.filter((u) => { const el = unit(u.s === 0 ? 'p' : 'e', u.i); return el && !el.classList.contains('dead'); })
    .map((u) => { const id = arenaIds[u.s === 0 ? 'A' : 'B'][u.i]; return `<div class="ord ${u.s ? 'e' : ''}" data-k="${u.s}:${u.i}"><img src="${artUrl(id)}" alt=""><small>${u.sp}</small></div>`; }).join('');
}
function markTurn(ac, i, s) {
  document.querySelectorAll('#arena .fx.turn').forEach((x) => x.classList.remove('turn'));
  const u = unit(ac, i); if (u) u.classList.add('turn');
  document.querySelectorAll('#order .ord.cur').forEach((x) => { x.classList.remove('cur'); x.classList.add('done'); });
  const o = document.querySelector(`#order .ord[data-k="${s}:${i}"]`); if (o) o.classList.add('cur');
}
// Replays res.ev. Returns the replay length in ms. onEnd runs when the last action has finished.
function playBattle(res, A, B, label, lvE, onEnd) {
  clearPending();
  buildArena(A, B, A.map((id) => save.levels[id] || 1), B.map(() => lvE), res.speeds.A, res.speeds.B);
  setHud(label + ' · Round 1'); $('info').textContent = 'Battle'; buildOrder(res.rounds[0]);
  const sp = save.speed, seen = new Set(); let lastRound = 1;
  res.ev.forEach((e) => {
    pending.push(setTimeout(() => {
      const ac = e.s === 0 ? 'p' : 'e', tc = e.ts === 0 ? 'p' : 'e', au = unit(ac, e.i), tu = unit(tc, e.ti); if (!au || !tu) return;
      if (e.r !== lastRound) { lastRound = e.r; setHud(label + ' · Round ' + e.r); buildOrder(res.rounds[e.r - 1]); }
      if (e.k !== 'X' && !seen.has(e.n)) { seen.add(e.n); markTurn(ac, e.i, e.s); }
      let delay;
      if (e.k === 'X') delay = castFx(e, au, tu);
      else if (MELEE[e.role] || e.role === 'RUSHER') delay = (e.lead || !e.aoe) ? meleeFx(e, au, tu) : 150;
      else delay = castFx(e, au, tu);
      setTimeout(() => applyHit(e, tu, tc), delay / sp);
    }, ((e.n - 1) + (e.k === 'X' ? 0.5 : 0)) * ACTION_MS / sp));
  });
  const total = res.actions * ACTION_MS / sp;
  pending.push(setTimeout(() => {
    document.querySelectorAll('#arena .fx.turn').forEach((x) => x.classList.remove('turn'));
    if (onEnd) onEnd();
  }, total + 500));
  return total + 500;
}

// Result card over the arena. info = { win, label, rows:[{icon,label,value,cls}], mvp, acts:[{label,cls,fn}] }
function showResult(info) {
  const a = $('arena'); if (!a) return;
  const old = $('result'); if (old) old.remove();
  const d = document.createElement('div'); d.id = 'result';
  const rows = info.rows.map((r) => `<div class="row ${r.cls || ''}">${r.icon ? ic(r.icon) : ''}<span>${esc(r.label)}</span><b>${esc(r.value)}</b></div>`).join('');
  d.innerHTML = `<div class="panel res" role="dialog" aria-label="Battle result"><div class="ttl ${info.win ? '' : 'lose'}">${info.win ? 'Victory' : 'Defeat'}</div><div class="sub">${esc(info.label)}</div><div class="rows">${rows}</div><div class="acts"></div></div>`;
  const acts = d.querySelector('.acts');
  info.acts.forEach((x) => { const b = document.createElement('button'); b.className = 'btn ' + (x.cls || ''); b.textContent = x.label; b.onclick = () => { d.remove(); x.fn(); }; acts.appendChild(b); });
  a.appendChild(d);
  const f = acts.querySelector('button'); if (f) f.focus({ preventScroll: true });
}
