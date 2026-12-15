// Christmas Clash Card Battle screen (DOM overlay on top of the game). Uses the game's own 49 fighter sprites (IM[id]).
// Needs: CardBattle (engine.js), CardCPU (cpu.js), CC_FIGHTERS, and the game's IM array. Opens with CCB.open().
(function () {
  'use strict';
  const CB = window.CardBattle, CPU = window.CardCPU, FI = window.CC_FIGHTERS, BY = CB.BY_ID;
  const CLS = { Rusher: '#ff9f1a', Brawler: '#ff5a64', Tank: '#4af2ff', Caster: '#b57bff', Angel: '#ffe27a' };
  const RAR = { Common: '#9aa4c4', Rare: '#4a9bff', Epic: '#c05bff', Legendary: '#ffd24a' };
  const ST_LABEL = { stun: ['STUN', 0], silence: ['SILENCE', 0], jam: ['JAM', 0], mark: ['MARK', 0], burnout: ['BURN', 0], noheal: ['NO HEAL', 0], disable: ['LOCKED', 0], forcetarget: ['FORCED', 0],
    evade: ['EVADE', 1], intercept: ['GUARD', 1], taunt: ['TAUNT', 1], reflect: ['REFLECT', 1], critimmune: ['NO CRIT', 1], nab: ['BONUS', 1] };
  const el = (t, c, h) => { const e = document.createElement(t); if (c) e.className = c; if (h !== undefined) e.innerHTML = h; return e; };
  const sfx = n => { try { typeof sf === 'function' && sf(n); } catch (e) {} };
  const sprite = id => { try { return IM[id] && IM[id].src ? IM[id].src : ''; } catch (e) { return ''; } };
  const wait = ms => new Promise(r => setTimeout(r, ms));
  let root = null, G = null, keyBlock = null, keyUp = null;

  const CSS = `
#cbx{position:fixed;inset:0;z-index:99999;background:radial-gradient(1200px 600px at 50% -10%,#2b1659,#0d0720 70%);color:#fff;font:600 13px system-ui,sans-serif;display:flex;flex-direction:column;user-select:none;-webkit-user-select:none;touch-action:manipulation;overflow:hidden}
#cbx *{box-sizing:border-box}
#cbx button{font:800 13px system-ui,sans-serif;color:#fff;background:linear-gradient(#2a1450,#150a2e);border:1.5px solid #7a5cff;border-radius:9px;padding:8px 14px;cursor:pointer}
#cbx button.go{border-color:#6bff7a;color:#6bff7a;box-shadow:0 0 12px #6bff7a55}
#cbx button.x{border-color:#ff5a64;color:#ff8a92}
#cbx button:disabled{opacity:.4;cursor:default;box-shadow:none}
.cb-top{display:flex;align-items:center;gap:10px;padding:6px 10px;border-bottom:1px solid #ffffff18;flex:0 0 auto}
.cb-top h2{margin:0;font-size:15px;color:#ffd24a;letter-spacing:.5px}
.cb-sp{flex:1}
.cb-en{display:flex;gap:4px;align-items:center}.cb-en i{width:16px;height:16px;border-radius:50%;border:2px solid #4af2ff;background:#4af2ff;box-shadow:0 0 8px #4af2ff}.cb-en i.off{background:transparent;box-shadow:none;opacity:.35}
.cb-row{display:flex;justify-content:center;gap:10px;padding:6px 10px;flex:0 0 auto}
.cb-f{position:relative;width:min(30vw,200px);border:2px solid #ffffff22;border-radius:12px;background:#ffffff0c;padding:4px 6px 6px;transition:.15s;text-align:center}
.cb-f.t{border-color:#ffd24a;box-shadow:0 0 14px #ffd24aaa;cursor:pointer}
.cb-f.act{border-color:#fff;box-shadow:0 0 16px #fff9}
.cb-f.dead{opacity:.28;filter:grayscale(1)}
.cb-f .pic{height:clamp(46px,11vh,96px);display:flex;justify-content:center;align-items:flex-end}
.cb-f .pic img{max-height:100%;max-width:100%;object-fit:contain;image-rendering:auto}
.cb-f.foe .pic img{transform:scaleX(-1)}
.cb-f .nm{font-size:10px;opacity:.85;display:flex;justify-content:space-between;gap:4px}.cb-f .nm b{font-weight:800}
.cb-bar{height:9px;border-radius:5px;background:#000a;overflow:hidden;position:relative;margin-top:2px}.cb-bar i{position:absolute;inset:0 auto 0 0;background:linear-gradient(#7dff8a,#2bb34a);transition:width .25s}.cb-bar i.sh{background:linear-gradient(#9fe8ff,#3aa6e6);opacity:.9;height:4px;top:auto}
.cb-hp{font-size:10px;margin-top:1px}
.cb-hy{height:3px;background:#0008;border-radius:2px;margin-top:2px;overflow:hidden}.cb-hy i{display:block;height:100%;background:#ffd24a}
.cb-chips{display:flex;flex-wrap:wrap;gap:2px;justify-content:center;min-height:14px;margin-top:2px}.cb-chips span{font-size:8px;font-weight:800;padding:1px 4px;border-radius:7px;background:#ff5a6466;border:1px solid #ff5a64}.cb-chips span.g{background:#4af2ff33;border-color:#4af2ff}
.cb-fl{position:absolute;left:50%;top:30%;transform:translateX(-50%);font:900 20px system-ui;pointer-events:none;animation:cbfl 1s ease-out forwards;text-shadow:0 2px 4px #000;white-space:nowrap;z-index:5}
@keyframes cbfl{from{opacity:1;transform:translate(-50%,0)}to{opacity:0;transform:translate(-50%,-44px)}}
.cb-shake{animation:cbsh .25s}@keyframes cbsh{25%{transform:translateX(-5px)}75%{transform:translateX(5px)}}
.cb-body{display:flex;flex-direction:column;flex:1 1 auto;min-height:0}.cb-field{display:flex;flex-direction:column;flex:1 1 auto;min-height:0;justify-content:space-between}
.cb-mid{flex:1 1 auto;min-height:26px;display:flex;align-items:center;justify-content:center;position:relative;padding:0 10px}
.cb-log{font-size:12px;color:#cbb8ee;text-align:center}.cb-log b{color:#ffd24a}
.cb-pop{position:absolute!important;left:50%;top:50%;transform:translate(-50%,-50%);z-index:20;pointer-events:none;animation:cbpop 1.1s ease forwards}
@keyframes cbpop{0%{opacity:0;transform:translate(-50%,-40%) scale(.7)}15%{opacity:1;transform:translate(-50%,-50%) scale(1)}80%{opacity:1}100%{opacity:0;transform:translate(-50%,-56%) scale(1.04)}}
.cb-hand{display:flex;gap:8px;padding:8px 10px 10px;overflow-x:auto;justify-content:safe center;flex:0 0 auto;background:#00000033;border-top:1px solid #ffffff18}
.cb-card{position:relative;flex:0 0 auto;width:clamp(84px,min(13.5vw,22vh),150px);aspect-ratio:.7;border-radius:10px;border:2.5px solid var(--rar);background:linear-gradient(#1c1040,#0e0820);overflow:hidden;cursor:pointer;display:flex;flex-direction:column;transition:transform .12s,box-shadow .12s}
.cb-card.big{width:min(62vw,300px)}
.cb-card:hover{transform:translateY(-4px)}
.cb-card.q{transform:translateY(-10px);box-shadow:0 0 16px #6bff7a;border-color:#6bff7a}
.cb-card.na{opacity:.4;filter:grayscale(.6);cursor:default}
.cb-card .art{flex:0 0 46%;background:#ffffff;overflow:hidden;display:flex;align-items:center;justify-content:center}.cb-card .art img{width:100%;height:100%;object-fit:cover}
.cb-card .cs{position:absolute;top:3px;left:3px;width:22px;height:22px;border-radius:50%;background:#150a2e;border:2px solid #4af2ff;color:#4af2ff;font:900 13px/18px system-ui;text-align:center}
.cb-card .cl{height:4px;background:var(--cls)}
.cb-card .cn{font:800 11px/1.1 system-ui;padding:3px 4px 0;text-align:center;color:#fff}
.cb-card .ct{font:600 9.5px/1.15 system-ui;padding:2px 5px;text-align:center;color:#d8ccf5;flex:1;overflow:hidden}
.cb-card .ck{font:700 8px system-ui;text-align:center;padding-bottom:2px;color:var(--cls);letter-spacing:.5px}
.cb-card .qn{position:absolute;top:3px;right:3px;background:#6bff7a;color:#041;border-radius:9px;padding:0 6px;font:900 12px system-ui}
.cb-card .own{position:absolute;top:30px;left:2px;width:30px;height:30px;border-radius:7px;background:#0009;border:1.5px solid var(--cls);display:flex;align-items:flex-end;justify-content:center;overflow:hidden}.cb-card .own img{max-height:100%;max-width:100%}
.cb-bar2{display:flex;gap:8px;align-items:center;padding:4px 10px;flex:0 0 auto;justify-content:center}
.cb-ov{position:absolute;inset:0;background:#05020ccc;z-index:30;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;text-align:center;padding:16px}
.cb-ov h1{margin:0;font-size:44px;letter-spacing:2px}
.cb-prompt{background:#ffd24a;color:#241400;font-weight:900;padding:5px 12px;border-radius:14px;font-size:13px}

.cb-stage{position:relative;flex:1 1 auto;min-height:140px;overflow:hidden;background:radial-gradient(500px 220px at 50% 20%,#4a2a7a55,transparent 70%),linear-gradient(#1b1040,#341a4c 60%)}
.cb-ground{position:absolute;left:0;right:0;bottom:0;height:44%;background:linear-gradient(#2e1a55,#110820);border-top:2px solid #8a6cff66}
.cb-ground:before{content:"";position:absolute;inset:0;background:repeating-linear-gradient(90deg,#ffffff07 0 2px,transparent 2px 60px)}
.cb-sn{position:absolute;inset:0;pointer-events:none}.cb-sn i{position:absolute;top:-6px;width:3px;height:3px;border-radius:50%;background:#ffffffaa;animation:cbsn linear infinite}
@keyframes cbsn{to{transform:translateY(60vh)}}
.cbu{position:absolute;width:calc(var(--sz) * .62);transform:translateX(-50%);display:flex;flex-direction:column;align-items:center}
.cbu .plate{width:max(84px,100%);text-align:center;padding:2px 3px;border-radius:8px;background:#0b0618cc;border:1px solid #ffffff22;margin-bottom:2px;position:relative;z-index:3}
.cbu .plate .cl{font-size:8px;font-weight:900;letter-spacing:.5px}
.cbu .mv,.cbu .ko,.cbu .bob{display:flex;justify-content:center;align-items:flex-end}
.cbu .mv{position:relative;height:var(--sz);width:100%}
.cbu .ko,.cbu .bob{height:100%;width:100%}
.cbu .bob{transform-origin:50% 100%;animation:cbbob 2.2s ease-in-out infinite}
@keyframes cbbob{0%,100%{transform:translateY(0) scale(1,1)}50%{transform:translateY(-4px) scale(1.015,.99)}}
.cbu img.spr{height:100%;max-width:none;width:auto;object-fit:contain;filter:drop-shadow(0 3px 3px #0008)}
.cbu.foe img.spr{transform:scaleX(-1)}
.cbu .shadow{position:absolute;left:50%;bottom:-5px;width:70%;height:12px;transform:translateX(-50%);background:radial-gradient(#000a,transparent 70%);border-radius:50%}
.cbu.act .shadow{background:radial-gradient(#ffd24acc,transparent 70%)}
.cbu.t{cursor:pointer}.cbu.t .arrow{display:block}
.cbu .arrow{display:none;position:absolute;top:-22px;font-size:20px;color:#ffd24a;animation:cbar .7s ease-in-out infinite alternate;z-index:6;text-shadow:0 0 8px #ffd24a}
@keyframes cbar{to{transform:translateY(6px)}}
.cbu.t .plate{border-color:#ffd24a;box-shadow:0 0 12px #ffd24aaa}
.cbu.dead .plate{opacity:.4}.cbu.dead img.spr{filter:grayscale(1) brightness(.6)}.cbu.dead .bob{animation:none}
.cbu .qm{position:absolute;right:-4px;top:-9px;font:900 10px system-ui;color:#041;background:#6bff7a;border-radius:8px;padding:0 5px}.cbu .qm:empty{display:none}
.cbu .cb-bar{margin-top:1px}.cbu .cb-hp{font-size:9px}
.cb-fx{position:absolute;pointer-events:none;z-index:50;transform:translate(-50%,-50%)}
.cb-ring{border-radius:50%;border:4px solid var(--c);box-shadow:0 0 14px var(--c),inset 0 0 14px var(--c)}
.cb-ult{position:absolute;inset:0;background:#fff;z-index:40;pointer-events:none;opacity:0}
.cb-mid{position:absolute;left:0;right:0;top:4px;z-index:30;pointer-events:none;min-height:0;padding:0 8px;flex:none}
.cb-mid .cb-log{background:#0009;border-radius:10px;padding:3px 12px;display:inline-block}
.cb-mid{display:flex;justify-content:center}
.cb-pop{top:30%!important}
/* setup */
.cb-setup{flex:1;overflow:auto;padding:10px;display:flex;flex-direction:column;gap:10px;align-items:center}
.cb-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(54px,1fr));gap:5px;width:min(100%,760px)}
.cb-g{height:64px;border-radius:8px;border:2px solid #ffffff22;background:#ffffff0d;display:flex;align-items:flex-end;justify-content:center;cursor:pointer;position:relative;overflow:hidden}.cb-g img{max-height:90%;max-width:92%}
.cb-g.on{border-color:#ffd24a;box-shadow:0 0 10px #ffd24a}.cb-g i{position:absolute;bottom:0;left:0;right:0;height:3px}
.cb-team{display:flex;gap:10px;justify-content:center;flex-wrap:wrap}
.cb-tf{width:min(30vw,200px);border:2px solid #ffd24a55;border-radius:12px;padding:6px;text-align:center;background:#ffffff0a;min-height:120px}
.cb-tf .mini{display:flex;gap:3px;justify-content:center;margin-top:4px}.cb-tf .mini img{width:24%;border-radius:3px;border:1px solid #ffffff33}
.cb-seg{display:flex;gap:6px}.cb-seg button.on{border-color:#ffd24a;color:#ffd24a}
@media (orientation:landscape) and (max-height:520px){.cb-body{flex-direction:row}.cb-field{flex:0 0 57%;min-width:0}.cb-hand{flex:1 1 auto;flex-wrap:wrap;align-content:flex-start;justify-content:flex-start;overflow-y:auto;overflow-x:hidden;border-top:0;border-left:1px solid #ffffff18}.cb-card{width:calc((100% - 16px)/3)}.cb-card:hover{transform:none}.cb-f{width:31%}}
@media (max-height:520px){.cb-top{padding:3px 8px}.cb-row{padding:3px 8px}.cb-card{width:clamp(80px,12vw,118px)}.cb-card .ct{font-size:8.5px}.cb-hand{padding:5px 8px 6px}.cb-f .pic{height:clamp(40px,14vh,76px)}.cb-f .nm{display:none}.cb-bar2{padding:2px 8px}#cbx button{padding:5px 12px}}
`;

  // ---- hands: each fighter carries 4 cards of its class (collections come later) ------------------------------
  function defaultTeam(ids) {
    const used = {}, mix = s => { s = s >>> 0; return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296; };
    return ids.map(id => {
      const f = FI.find(x => x.id === id), r = mix(id * 2654435761 + 7), own = CB.CARDS.filter(c => c.cls === f.cls || (f.cls === 'Angel' && (c.cls === 'Caster' || c.cls === 'Brawler')));
      const take = cats => { const pool = own.filter(c => cats.includes(c.cat) && c.rarity !== 'Legendary' && (used[c.id] || 0) < 2); while (pool.length) { const k = Math.floor(r() * pool.length), c = pool.splice(k, 1)[0]; if (!hand.includes(c.id)) { hand.push(c.id); used[c.id] = (used[c.id] || 0) + 1; return; } } };
      const hand = [];
      take(['Attack']); take(['Defense', 'Support']); take(['Debuff & Control', 'Support']); take(r() < 0.45 ? ['Ultimate'] : ['Attack', 'Defense']);
      while (hand.length < 4) take(['Attack', 'Defense', 'Support', 'Debuff & Control']);
      return Object.assign({}, f, { cards: hand });
    });
  }
  function randomIds(seed, n, not) { const r = (() => { let s = seed >>> 0; return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296; })(), out = [];
    while (out.length < n) { const id = FI[Math.floor(r() * FI.length)].id; if (!out.includes(id) && !(not || []).includes(id)) out.push(id); } return out; }

  // ---- card element ---------------------------------------------------------------------------------------------
  function cardEl(card, owner, extraCls) {
    const e = el('div', 'cb-card ' + (extraCls || '')); e.style.setProperty('--rar', RAR[card.rarity]); e.style.setProperty('--cls', CLS[card.cls]);
    const n = String(card.id).padStart(3, '0');
    e.innerHTML = `<div class="art"><img src="cards/${n}.webp" alt="" onerror="this.style.display='none'"></div><div class="cs">${card.cost}</div><div class="cl"></div><div class="cn">${card.name}</div><div class="ct">${card.text}</div><div class="ck">${card.cls.toUpperCase()} · ${card.cat.toUpperCase()}</div>`;
    if (owner !== undefined) { const o = el('div', 'own'); o.innerHTML = `<img src="${sprite(owner)}" alt="">`; e.appendChild(o); }
    return e;
  }

  // ---- setup screen -----------------------------------------------------------------------------------------------
  function setup() {
    const sel = G && G.sel ? G.sel.slice() : randomIds(Date.now() & 0xffff, 3), level = G && G.level || 'normal';
    root.innerHTML = '';
    const top = el('div', 'cb-top', '<h2>CARD BATTLE</h2><span class="cb-sp"></span>'); const back = el('button', 'x', 'Back to game'); back.onclick = close; top.appendChild(back); root.appendChild(top);
    const box = el('div', 'cb-setup'); root.appendChild(box);
    box.appendChild(el('div', '', 'Pick 3 fighters. Each carries 4 cards of its own type. Win by defeating all 3 of the enemy team.'));
    const team = el('div', 'cb-team'), grid = el('div', 'cb-grid'), lvl = el('div', 'cb-seg'), go = el('button', 'go', 'START BATTLE'), rnd = el('button', '', 'Random team');
    function paint() {
      team.innerHTML = ''; const t = defaultTeam(sel);
      t.forEach(f => { const d = el('div', 'cb-tf', `<img src="${sprite(f.id)}" style="height:70px;max-width:100%;object-fit:contain"><div style="color:${CLS[f.cls]};font-size:11px">${f.cls.toUpperCase()}</div>`); const m = el('div', 'mini'); f.cards.forEach(c => { const i = el('img'); i.src = 'cards/' + String(c).padStart(3, '0') + '.webp'; i.onerror = () => i.remove(); i.title = BY[c].name; m.appendChild(i); }); d.appendChild(m); team.appendChild(d); });
      grid.querySelectorAll('.cb-g').forEach(g => g.classList.toggle('on', sel.includes(+g.dataset.id))); go.disabled = sel.length !== 3;
    }
    FI.forEach(f => { const g = el('div', 'cb-g', `<img src="${sprite(f.id)}" alt=""><i style="background:${CLS[f.cls]}"></i>`); g.dataset.id = f.id; g.onclick = () => { sfx('ok'); const k = sel.indexOf(f.id); if (k >= 0) sel.splice(k, 1); else { if (sel.length >= 3) sel.shift(); sel.push(f.id); } paint(); }; grid.appendChild(g); });
    [['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard']].forEach(([k, n]) => { const b = el('button', k === level ? 'on' : '', n); b.onclick = () => { G = Object.assign(G || {}, { level: k }); lvl.querySelectorAll('button').forEach(x => x.classList.remove('on')); b.classList.add('on'); }; lvl.appendChild(b); });
    rnd.onclick = () => { sfx('ok'); sel.splice(0, 3, ...randomIds((Date.now() ^ (Math.random() * 1e9)) >>> 0, 3)); paint(); };
    go.onclick = () => { sfx('ok'); G = Object.assign(G || {}, { sel: sel.slice() }); start(sel.slice(), (G && G.level) || level); };
    box.append(team, el('div', 'cb-bar2'), grid); const act = el('div', 'cb-bar2'); act.append(lvl, rnd, go); box.insertBefore(act, grid); paint();
  }

  // ---- battle ---------------------------------------------------------------------------------------------------------------------
  let B = null, view = null, queued = [], pending = null, busy = false, level = 'normal', skip = false, mySel = [];
  function start(ids, lv) {
    level = lv; mySel = ids; G = Object.assign(G || {}, { level: lv, sel: ids });
    const mine = defaultTeam(ids), foeIds = randomIds((Date.now() * 7) >>> 0, 3, ids), foe = defaultTeam(foeIds);
    B = CB.create(mine, foe, (Date.now() ^ ids.reduce((a, b) => a * 31 + b, 7)) >>> 0);
    queued = []; pending = null; busy = false; skip = false; view = null; build(); sync(); refresh();
    document.querySelectorAll('.cbu').forEach((u, k) => { const side = u.classList.contains('foe') ? 1 : 0; u.querySelector('.mv').animate([{ transform: `translateX(${side ? 120 : -120}px)`, opacity: 0 }, { transform: 'translateX(0)', opacity: 1 }], { duration: 520, delay: (k >> 1) * 120, easing: 'ease-out', fill: 'backwards' }); });
  }
  function build() {
    root.innerHTML = '';
    const top = el('div', 'cb-top'); top.innerHTML = '<h2>CARD BATTLE</h2><span id="cbr" style="opacity:.8"></span><span class="cb-sp"></span><span class="cb-en" id="cbe"></span>';
    const sk = el('button', '', 'Skip'); sk.id = 'cbsk'; sk.onclick = () => { skip = true; }; const ex = el('button', 'x', 'Quit'); ex.onclick = () => { if (busy) skip = true; setup(); };
    top.append(sk, ex); root.appendChild(top);
    const field = el('div', 'cb-field'), body = el('div', 'cb-body'); const mid = el('div', 'cb-mid'); mid.innerHTML = '<div class="cb-log" id="cbl">Pick your cards, then press FIGHT.</div>'; mid.id = 'cbm';
    const stage = el('div', 'cb-stage'); stage.id = 'cbst'; stage.appendChild(el('div', 'cb-ground'));
    const sn = el('div', 'cb-sn'); for (let i = 0; i < 26; i++) { const d = el('i'); d.style.left = (i * 37 % 100) + '%'; d.style.animationDuration = (5 + i % 5) + 's'; d.style.animationDelay = (-i * 0.7) + 's'; sn.appendChild(d); } stage.appendChild(sn);
    SLOTS.forEach((sl, k) => [0, 1].forEach(side => stage.appendChild(unitEl(side, k, sl)))); stage.appendChild(mid);
    const bar = el('div', 'cb-bar2'); bar.innerHTML = '<span class="cb-prompt" id="cbp" style="display:none"></span>';
    const clr = el('button', '', 'Clear'); clr.id = 'cbc'; clr.onclick = () => { if (busy) return; queued = []; pending = null; refresh(); };
    const go = el('button', 'go', 'FIGHT!'); go.id = 'cbg'; go.onclick = fight; bar.append(clr, go);
    const hand = el('div', 'cb-hand'); hand.id = 'cbh';
    field.append(stage, bar); body.append(field, hand); root.appendChild(body);
  }
  const SLOTS = [{ x: 36, b: 9, k: 1 }, { x: 24, b: 21, k: .9 }, { x: 12, b: 33, k: .8 }];
  function unitEl(side, i, sl) {
    const f = B.teams[side].fighters[i], d = el('div', 'cbu' + (side ? ' foe' : ''));
    d.id = 'cbf' + side + '_' + i; d.style.left = (side ? 100 - sl.x : sl.x) + '%'; d.style.bottom = sl.b + '%'; d.style.zIndex = 100 - sl.b;
    d.style.setProperty('--sz', `calc(clamp(64px,23vh,150px) * ${sl.k})`);
    d.innerHTML = `<div class="plate"><div class="cl" style="color:${CLS[f.cls]}">${f.cls.toUpperCase()}</div><div class="cb-chips"></div><div class="cb-bar"><i class="hp"></i><i class="sh"></i></div><div class="cb-hp"></div><div class="cb-hy"><i></i></div><span class="qm"></span></div><div class="arrow">▼</div><div class="mv"><div class="shadow"></div><div class="ko"><div class="bob" style="animation-delay:${-(i * 0.6 + side * 0.9)}s"><img class="spr" src="${sprite(f.id)}" alt=""></div></div></div>`;
    d.onclick = () => pickTarget(side, i); return d;
  }
  function sync() { view = B.teams.map(t => t.fighters.map(f => ({ hp: f.hp, alive: f.alive }))); }
  function refresh(opt) {
    opt = opt || {};
    document.getElementById('cbr').textContent = 'Round ' + B.round + (B.round >= B.rules.fatigueFrom ? '  ·  OVERTIME' : '');
    const energyLeft = B.winner ? 0 : B.teams[0].energy - spentNow();
    document.getElementById('cbe').innerHTML = Array.from({ length: Math.max(B.teams[0].energy, 3) }, (_, i) => `<i class="${i < energyLeft ? '' : 'off'}"></i>`).join('');
    [0, 1].forEach(s => B.teams[s].fighters.forEach(f => {
      const d = document.getElementById('cbf' + s + '_' + f.i), v = view[s][f.i], live = opt.live;
      const hp = live ? v.hp : f.hp, alive = live ? v.alive : f.alive;
      d.classList.toggle('dead', !alive); d.querySelector('.hp').style.width = Math.max(0, 100 * hp / f.maxHp) + '%';
      d.querySelector('.sh').style.width = Math.min(100, 100 * (f.shield + f.shieldOld) / f.maxHp) + '%';
      d.querySelector('.cb-hp').textContent = Math.max(0, Math.round(hp)) + ' / ' + f.maxHp + ((f.shield + f.shieldOld) ? '   🛡' + (f.shield + f.shieldOld) : '');
      d.querySelector('.cb-hy i').style.width = f.hype + '%';
      d.querySelector('.qm').textContent = s === 0 ? queued.map((q, k) => { const h = B.teams[0].hand.find(x => x.uid === q.uid); return h && h.owner === f.i ? '▶' + (k + 1) : ''; }).filter(Boolean).join(' ') : '';
      d.querySelector('.cb-chips').innerHTML = f.st.filter(x => ST_LABEL[x.k] || x.k === 'atkmod' || x.k === 'spdmod' || x.k === 'incomingreduce' || x.k === 'dmgoutmod' || x.k === 'accmod').map(x => {
        let l = ST_LABEL[x.k], good; if (l) { good = l[1]; l = l[0]; } else { good = (x.k === 'atkmod' || x.k === 'incomingreduce') ? (x.pct > 0 ? 1 : 0) : (x.k === 'spdmod' ? (x.pct > 0 ? 1 : 0) : 0); l = { atkmod: 'ATK', spdmod: 'SPD', incomingreduce: 'DEF', dmgoutmod: 'WEAK', accmod: 'AIM' }[x.k] + (x.pct ? (x.pct > 0 ? '+' : '') + x.pct + '%' : ''); }
        return `<span class="${good ? 'g' : ''}">${l}</span>`; }).join('') + (B.teams[s].intern && f.i === 0 ? '<span class="g">INTERN</span>' : '');
      d.classList.toggle('t', !!pending && !B.winner && alive && ((pending.need === 'E' && s === 1) || ((pending.need === 'A' || pending.need === 'X') && s === 0)));
    }));
    const hand = document.getElementById('cbh'); hand.innerHTML = '';
    if (!B.winner) {
      const leg = CB.legal(B, 0), spent = spentNow();
      leg.forEach(l => {
        const c = BY[l.card], qi = queued.findIndex(q => q.uid === l.uid); const e = cardEl(c, B.teams[0].fighters[l.owner].id, qi >= 0 ? 'q' : '');
        const cost = l.cost; e.querySelector('.cs').textContent = cost; if (cost !== c.cost) e.querySelector('.cs').style.borderColor = cost > c.cost ? '#ff5a64' : '#6bff7a';
        const afford = qi >= 0 || (cost <= B.teams[0].energy - spent && l.playable);
        if (!afford || busy) e.classList.add('na');
        if (qi >= 0) e.appendChild(el('div', 'qn', String(qi + 1)));
        e.onclick = () => tapCard(l);
        hand.appendChild(e);
      });
    }
    const pr = document.getElementById('cbp'); pr.style.display = pending ? '' : 'none'; if (pending) pr.textContent = pending.msg;
    document.getElementById('cbg').disabled = busy || !!B.winner; document.getElementById('cbc').disabled = busy || !queued.length && !pending; document.getElementById('cbsk').style.display = busy ? '' : 'none';
    document.getElementById('cbg').textContent = queued.length ? 'FIGHT!' : 'PASS (no cards)';
  }
  function spentNow() { if (!queued.length) return 0; try { return CB.checkPicks(B, 0, queued); } catch (e) { return 0; } }
  function tapCard(l) {
    if (busy || B.winner) return;
    const qi = queued.findIndex(q => q.uid === l.uid);
    if (qi >= 0) { queued.splice(qi, 1); pending = null; sfx('back'); return refresh(); }
    const c = BY[l.card]; if (!l.playable) return flash('That fighter is silenced');
    if (l.cost > B.teams[0].energy - spentNow()) return flash('Not enough energy');
    sfx('ok');
    const p = { uid: l.uid, tgt: null }, needExtra = c.fx.some(o => o.k === 'forcetarget' || o.k === 'transfershield');
    if (c.tgt === 'E') pending = { p, need: 'E', msg: 'Pick an enemy for ' + c.name, extra: needExtra, card: c };
    else if (c.tgt === 'A') pending = { p, need: 'A', msg: 'Pick an ally for ' + c.name, extra: needExtra, card: c };
    else if (needExtra) pending = { p, need: 'X', msg: 'Pick an ally for ' + c.name, card: c };
    else { queued.push(p); pending = null; }
    refresh();
  }
  function pickTarget(side, i) {
    if (!pending || busy) return; const p = pending.p, f = B.teams[side].fighters[i]; if (!f.alive) return;
    if (pending.need === 'E' && side === 1) { p.tgt = i; if (pending.extra) { pending = { p, need: 'X', msg: 'Now pick your ally', card: pending.card }; return refresh(); } }
    else if (pending.need === 'A' && side === 0) { p.tgt = i; if (pending.extra) { pending = { p, need: 'X', msg: 'Now pick the second ally', card: pending.card }; return refresh(); } }
    else if (pending.need === 'X' && side === 0) { p.extra = i; if (p.tgt === null && !pending.card.tgt.startsWith('E') && pending.card.tgt !== 'A') p.tgt = null; }
    else return;
    queued.push(p); pending = null; sfx('ok'); refresh();
  }
  function flash(m) { const l = document.getElementById('cbl'); if (l) l.innerHTML = '<b>' + m + '</b>'; sfx('back'); }

  async function fight() {
    if (busy || B.winner) return; pending = null; busy = true; skip = false;
    let picks1; try { picks1 = CPU.pick(B, 1, level); } catch (e) { picks1 = CB.autoPick(B, 1); }
    let evs; const mine = queued; queued = [];
    try { evs = CB.resolveRound(B, mine, picks1); } catch (e) { busy = false; flash(e.message); return refresh(); }
    refresh({ live: true }); await playback(evs); busy = false; sync(); refresh();
    if (B.winner) end();
  }
  const D = ms => skip ? 0 : ms;
  const unit = (s, i) => document.getElementById('cbf' + s + '_' + i);
  const stageEl = () => document.getElementById('cbst');
  function anim(e, kf, o) { if (skip || !e || !e.animate) return Promise.resolve(); try { return e.animate(kf, o).finished.catch(() => {}); } catch (x) { return Promise.resolve(); } }
  function ctr(e) { const r = e.getBoundingClientRect(), sr = stageEl().getBoundingClientRect(); return { x: r.left + r.width / 2 - sr.left, y: r.top + r.height * 0.55 - sr.top }; }
  function fx(html, p, css) { const st = stageEl(); if (!st || skip) return null; const d = el('div', 'cb-fx', html); d.style.left = p.x + 'px'; d.style.top = p.y + 'px'; if (css) d.style.cssText += css; st.appendChild(d); return d; }
  function burst(p, emoji, size) { const d = fx(emoji, p, `font-size:${size || 46}px;line-height:1`); if (d) { anim(d, [{ transform: 'translate(-50%,-50%) scale(.2) rotate(-20deg)', opacity: 1 }, { transform: 'translate(-50%,-50%) scale(1.25) rotate(8deg)', opacity: 1, offset: .45 }, { transform: 'translate(-50%,-50%) scale(1.6) rotate(14deg)', opacity: 0 }], { duration: 480, easing: 'ease-out' }).then(() => d.remove()); } }
  function ring(p, color, size) { const d = fx('', p, `--c:${color};width:${size || 60}px;height:${size || 60}px`); if (d) { d.classList.add('cb-ring'); anim(d, [{ transform: 'translate(-50%,-50%) scale(.3)', opacity: 1 }, { transform: 'translate(-50%,-50%) scale(1.5)', opacity: 0 }], { duration: 650, easing: 'ease-out' }).then(() => d.remove()); } }
  async function orb(from, to, color) { const d = fx('', from, `width:18px;height:18px;border-radius:50%;background:radial-gradient(#fff,${color} 60%,transparent 72%);box-shadow:0 0 16px ${color}`); if (!d) return; await anim(d, [{ left: from.x + 'px', top: from.y + 'px' }, { left: to.x + 'px', top: to.y + 'px' }], { duration: 320, easing: 'ease-in' }); d.remove(); }
  const mvOf = u => u && u.querySelector('.mv'), koOf = u => u && u.querySelector('.ko');
  function hitReact(s, i, big) { const u = unit(s, i), k = koOf(u); if (!k) return; const dir = s ? 1 : -1;
    anim(k, [{ transform: 'translateX(0)', filter: 'brightness(1)' }, { transform: `translateX(${dir * (big ? 26 : 14)}px) rotate(${dir * 4}deg)`, filter: 'brightness(2.4) saturate(.4)', offset: .22 }, { transform: 'translateX(0)', filter: 'brightness(1)' }], { duration: big ? 420 : 320, easing: 'ease-out' }); burst(ctr(mvOf(u)), big ? '💥' : '✦', big ? 54 : 38); }
  function stageShake(power) { anim(stageEl(), [{ transform: 'translate(0,0)' }, { transform: `translate(${power}px,${-power}px)` }, { transform: `translate(${-power}px,${power}px)` }, { transform: `translate(${power / 2}px,0)` }, { transform: 'translate(0,0)' }], { duration: 380 }); }
  function flashStage() { const st = stageEl(); if (!st || skip) return; const d = el('div', 'cb-ult'); st.appendChild(d); anim(d, [{ opacity: 0 }, { opacity: .85, offset: .3 }, { opacity: 0 }], { duration: 520 }).then(() => d.remove()); }
  async function lunge(att, to, far) {
    const mv = mvOf(att); if (!mv) return () => Promise.resolve(); const a = ctr(mv), dx = to.x - a.x, dy = to.y - a.y, r = far ? 0.9 : 0.8, ox = Math.sign(dx) * -34;
    const f = { transform: `translate(${dx * r + ox}px,${dy * r}px) scale(1.12)` };
    await anim(mv, [{ transform: 'translate(0,0) scale(1)' }, { transform: `translate(${dx * .25}px,${dy * .25 - 34}px) scale(1.06)`, offset: .45 }, f], { duration: 300, easing: 'cubic-bezier(.3,0,.8,1)', fill: 'forwards' });
    return async () => { await anim(mv, [f, { transform: 'translate(0,0) scale(1)' }], { duration: 300, easing: 'ease-out' }); mv.getAnimations().forEach(x => x.cancel()); };
  }
  async function hop(att) { const mv = mvOf(att); await anim(mv, [{ transform: 'translateY(0) scale(1)' }, { transform: 'translateY(-26px) scale(1.08,.94)', offset: .5 }, { transform: 'translateY(0) scale(1)' }], { duration: 420, easing: 'ease-out' }); }

  async function playback(evs) {
    const groups = []; let cur = null;
    for (const e of evs) { if (e.t === 'play') { cur = { play: e, list: [] }; groups.push(cur); } else { if (!cur) { cur = { play: null, list: [] }; groups.push(cur); } cur.list.push(e); } }
    for (const g of groups) await playGroup(g);
  }
  async function playGroup(g) {
    const log = document.getElementById('cbl'); let back = null;
    if (g.play) {
      const e = g.play, c = BY[e.card], who = B.teams[e.side].fighters[e.f], att = unit(e.side, e.f);
      log.innerHTML = (e.side ? 'Enemy' : 'You') + ' play <b>' + c.name + '</b>';
      document.querySelectorAll('.cbu.act').forEach(x => x.classList.remove('act')); att && att.classList.add('act');
      if (!skip) { const p = cardEl(c, who.id, 'big'); p.classList.add('cb-pop'); p.style.width = 'min(22vw,100px)'; stageEl().appendChild(p); setTimeout(() => p.remove(), 700); }
      await wait(D(450));
      const foes = g.list.filter(x => x.side !== e.side && x.f !== undefined && ['dmg', 'miss', 'evade', 'intercept', 'status', 'stunned'].includes(x.t));
      const tg = [...new Set(g.list.filter(x => x.t === 'dmg' && x.side !== e.side).map(x => x.f))];
      const attacks = c.fx.some(o => o.k === 'dmg') && !g.list.some(x => ['stunned', 'silenced', 'disabled'].includes(x.t));
      if (attacks) {
        if (c.cat === 'Ultimate') { flashStage(); stageShake(7); await wait(D(120)); }
        if (c.tgt === 'EA' || tg.length > 1) {                          // hits everyone: charge to the middle of the enemy line
          const pts = B.teams[1 - e.side].fighters.map(f => unit(f.side, f.i)).map(u => ctr(mvOf(u))); const mid = { x: pts.reduce((a, p) => a + p.x, 0) / pts.length, y: pts.reduce((a, p) => a + p.y, 0) / pts.length };
          back = await lunge(att, mid, true); ring(mid, '#ff9f1a', 160); stageShake(5);
        } else {
          const t0 = foes[0] ? foes[0] : g.list.find(x => x.side !== e.side && x.f !== undefined), tu = t0 ? unit(t0.side, t0.f) : null;
          if (tu) back = await lunge(att, ctr(mvOf(tu))); else await hop(att);
        }
      } else if (g.list.some(x => ['stunned', 'silenced', 'disabled'].includes(x.t))) { /* fizzles: no motion */ }
      else if (c.cat === 'Defense' || c.cat === 'Support') {
        const to = g.list.filter(x => x.side === e.side && ['heal', 'shield', 'status'].includes(x.t) && x.f !== undefined);
        await hop(att);
        const col = c.fx.some(o => o.k === 'heal') ? '#6bff7a' : c.fx.some(o => o.k === 'shield') ? '#7ad7ff' : '#ffd24a';
        [...new Set(to.map(x => x.f))].forEach(fi => { const u = unit(e.side, fi); if (u) { ring(ctr(mvOf(u)), col, 90); burst({ x: ctr(mvOf(u)).x, y: ctr(mvOf(u)).y - 30 }, col === '#6bff7a' ? '✚' : col === '#7ad7ff' ? '🛡' : '✨', 34); } });
        if (!to.length) ring(ctr(mvOf(att)), col, 90);
      } else {                                                          // debuffs and control: send an orb at the target
        const t0 = foes[0], tu = t0 ? unit(t0.side, t0.f) : null, from = ctr(mvOf(att));
        await hop(att); if (tu) await orb(from, ctr(mvOf(tu)), '#c05bff');
      }
    }
    for (const e of g.list) {
      const v = e.side !== undefined && view[e.side] ? view[e.side][e.f] : null;
      if (e.t === 'dmg' && v) { v.hp = e.hp; fl(e.side, e.f, '-' + (e.amt + (e.shield || 0)), e.amt ? '#ff6b6b' : '#7ad7ff'); hitReact(e.side, e.f, e.amt >= 40); }
      else if (e.t === 'heal' && v) { v.hp = Math.min(B.teams[e.side].fighters[e.f].maxHp, v.hp + e.amt); fl(e.side, e.f, '+' + e.amt, '#6bff7a'); }
      else if (e.t === 'shield' && v) fl(e.side, e.f, '🛡+' + e.amt, '#7ad7ff');
      else if (e.t === 'selfdmg' && v) { v.hp = Math.max(0, v.hp + e.amt); if (e.amt < 0) fl(e.side, e.f, String(e.amt), '#ff6b6b'); }
      else if (e.t === 'burnout' && v) { v.hp = e.hp; fl(e.side, e.f, '🔥-' + B.rules.burnout, '#ff9f1a'); burst(ctr(mvOf(unit(e.side, e.f))), '🔥', 34); }
      else if (e.t === 'fatigue' && v) { v.hp = Math.max(0, v.hp - e.amt); fl(e.side, e.f, '⏳-' + e.amt, '#ff9f1a'); }
      else if (e.t === 'ko' && v) { v.alive = false; v.hp = 0; fl(e.side, e.f, 'KO!', '#fff'); const k = koOf(unit(e.side, e.f)); anim(k, [{ transform: 'rotate(0) translateY(0)', opacity: 1 }, { transform: `rotate(${e.side ? 82 : -82}deg) translateY(12px)`, opacity: .55 }], { duration: 480, easing: 'ease-in', fill: 'forwards' }); }
      else if (e.t === 'status' && v) fl(e.side, e.f, (ST_LABEL[e.name] || [e.name])[0], '#ffd24a');
      else if (e.t === 'crit') fl(e.side, e.f, 'CRIT!', '#ffd24a');
      else if (['miss', 'evade', 'stunned', 'silenced', 'disabled', 'intercept', 'critblocked', 'execute', 'markhit'].includes(e.t) && v) fl(e.side, e.f, { miss: 'MISS', evade: 'EVADE', stunned: 'STUNNED', silenced: 'SILENCED', disabled: 'LOCKED', intercept: 'GUARD', critblocked: 'NO CRIT', execute: 'EXECUTED', markhit: 'MARKED' }[e.t], '#fff');
      else continue;
      refresh({ live: true }); await wait(D(e.t === 'dmg' || e.t === 'heal' ? 300 : 200));
    }
    if (back) await back();
    document.querySelectorAll('.cbu.act').forEach(x => x.classList.remove('act'));
  }
  function fl(s, i, t, c) { const d = document.getElementById('cbf' + s + '_' + i); if (!d || skip) return; const f = el('div', 'cb-fl', t); f.style.color = c; f.style.top = '8%'; d.appendChild(f); setTimeout(() => f.remove(), 1000); }
  function shake(s, i) { const d = document.getElementById('cbf' + s + '_' + i); if (!d || skip) return; d.classList.remove('cb-shake'); void d.offsetWidth; d.classList.add('cb-shake'); }
  function mark(s, i) { document.querySelectorAll('.cb-f.act').forEach(x => x.classList.remove('act')); const d = document.getElementById('cbf' + s + '_' + i); if (d) d.classList.add('act'); setTimeout(() => d && d.classList.remove('act'), 700); }
  function end() {
    const w = B.winner, ov = el('div', 'cb-ov'), me = w === '0', dr = w === 'draw';
    ov.innerHTML = `<h1 style="color:${dr ? '#ffd24a' : me ? '#6bff7a' : '#ff5a64'}">${dr ? 'DRAW' : me ? 'VICTORY!' : 'DEFEAT'}</h1><div>${B.round} rounds${B.timeout ? ' · decided on remaining HP' : ''}</div>`;
    const a = el('button', 'go', 'Rematch'), b = el('button', '', 'New team'), c = el('button', 'x', 'Back to game');
    a.onclick = () => start(mySel, level); b.onclick = () => setup(); c.onclick = close; const r = el('div', 'cb-bar2'); r.append(a, b, c); ov.appendChild(r); root.appendChild(ov); sfx(me ? 'ok' : 'back');
  }

  function open() {
    if (root) return; const st = el('style'); st.id = 'cbs'; st.textContent = CSS; document.head.appendChild(st);
    root = el('div'); root.id = 'cbx'; document.body.appendChild(root);
    ['pointerdown', 'pointerup', 'mousedown', 'touchstart', 'touchend', 'click', 'wheel'].forEach(n => root.addEventListener(n, e => e.stopPropagation(), { passive: true }));
    keyBlock = e => { e.stopImmediatePropagation(); if (e.key === 'Escape') close(); };
    keyUp = e => e.stopImmediatePropagation(); window.addEventListener('keydown', keyBlock, true); window.addEventListener('keyup', keyUp, true);
    setup();
  }
  function close() { if (!root) return; root.remove(); root = null; const s = document.getElementById('cbs'); if (s) s.remove(); window.removeEventListener('keydown', keyBlock, true); window.removeEventListener('keyup', keyUp, true); B = null; busy = false; sfx('back'); }
  window.CCB = { open, close, _state: () => B };
})();
