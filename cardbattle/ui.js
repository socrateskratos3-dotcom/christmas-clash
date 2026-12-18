// Christmas Clash Card Battle screen (DOM overlay on top of the game). Uses the game's own 49 fighter sprites (IM[id]).
// Needs: CardBattle (engine.js), CardCPU (cpu.js), CC_FIGHTERS, and the game's IM array. Opens with CCB.open().
(function () {
  'use strict';
  const CB = window.CardBattle, CPU = window.CardCPU, FI = window.CC_FIGHTERS, BY = CB.BY_ID;
  const CLS = { Rusher: '#ff9f1a', Brawler: '#ff5a64', Tank: '#4af2ff', Caster: '#b57bff', Angel: '#ffe27a' };
  const RAR = { Common: '#9aa4c4', Rare: '#4a9bff', Epic: '#c05bff', Legendary: '#ffd24a', Mastery: '#ff7ad9', Signature: '#6bffd8' };
  const ST_LABEL = { stun: ['STUN', 0], silence: ['SILENCE', 0], jam: ['JAM', 0], mark: ['MARK', 0], burnout: ['BURN', 0], noheal: ['NO HEAL', 0], disable: ['LOCKED', 0], forcetarget: ['FORCED', 0],
    evade: ['EVADE', 1], intercept: ['GUARD', 1], taunt: ['TAUNT', 1], reflect: ['REFLECT', 1], retaliate: ['RETALIATE', 1], anger: ['ANGER', 1], critimmune: ['NO CRIT', 1], nab: ['BONUS', 1] };
  const el = (t, c, h) => { const e = document.createElement(t); if (c) e.className = c; if (h !== undefined) e.innerHTML = h; return e; };
  const sfx = n => { try { typeof sf === 'function' && sf(n); } catch (e) {} };
  const sprite = (id, sv) => { try { const on = sv !== undefined ? sv : (typeof skinOn === 'function' && skinOn(id)), im = on && IM[100 + id] && IM[100 + id].src ? IM[100 + id] : IM[id]; return im && im.src ? im.src : ''; } catch (e) { return ''; } };
  const ALLC = () => CB.CARDS.concat(CB.SKIN_CARDS || [], CB.CHAOS_CARDS || [], CB.SIG_CARDS || []);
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
.cb-bar{height:9px;border-radius:5px;background:#000a;overflow:hidden;position:relative;margin-top:2px}.cb-bar i{position:absolute;inset:0 auto 0 0;background:linear-gradient(#7dff8a,#2bb34a);transition:width .2s}.cb-bar i.lag{background:#fff;opacity:.85;transition:width .9s .35s}.cb-bar i.sh{background:linear-gradient(#9fe8ff,#3aa6e6);opacity:.9;height:4px;top:auto}
.cb-hp{font-size:10px;margin-top:1px}
.cb-hy{height:3px;background:#0008;border-radius:2px;margin-top:2px;overflow:hidden}.cb-hy i{display:block;height:100%;background:#ffd24a}
.cb-chips{display:flex;flex-wrap:wrap;gap:2px;justify-content:center;min-height:14px;margin-top:2px}.cb-chips span{font-size:8px;font-weight:800;padding:1px 4px;border-radius:7px;background:#ff5a6466;border:1px solid #ff5a64}.cb-chips span.g{background:#4af2ff33;border-color:#4af2ff}
.cb-fl{position:absolute;left:50%;top:30%;transform:translateX(-50%);font:900 clamp(20px,4vh,34px) system-ui;pointer-events:none;animation:cbfl 1.1s ease-out forwards;-webkit-text-stroke:3px #000;paint-order:stroke fill;white-space:nowrap;z-index:250}
@keyframes cbfl{0%{opacity:0;transform:translate(-50%,10px) scale(.3)}12%{opacity:1;transform:translate(-50%,-6px) scale(1.5)}28%{transform:translate(-50%,-10px) scale(1)}100%{opacity:0;transform:translate(-50%,-70px) scale(1)}}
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
.cb-ov{position:absolute;inset:0;background:#05020ccc;z-index:1000;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;text-align:center;padding:16px}
.cb-ov h1{margin:0;font-size:44px;letter-spacing:2px}
.cb-prompt{background:#ffd24a;color:#241400;font-weight:900;padding:5px 12px;border-radius:14px;font-size:13px}

.cb-stage{position:relative;flex:1 1 auto;min-height:140px;overflow:hidden;background:#0a0524}
.cb-sky{position:absolute;inset:0;background:linear-gradient(#070320 0%,#1b1050 30%,#5a2475 56%,#c8527a 78%,#ff9a82 100%)}
.cb-aur{position:absolute;left:-10%;right:-10%;top:-4%;height:55%;background:linear-gradient(100deg,transparent 8%,#2bffb066 28%,#4a9bff55 48%,#c05bff66 68%,transparent 92%);filter:blur(16px);opacity:.6;animation:cbaur 8s ease-in-out infinite alternate}
@keyframes cbaur{from{transform:translateX(-5%) skewX(-6deg);opacity:.35}to{transform:translateX(5%) skewX(6deg);opacity:.7}}
.cb-moon{position:absolute;left:67%;top:9%;width:clamp(38px,9vh,78px);aspect-ratio:1;border-radius:50%;background:radial-gradient(circle at 35% 32%,#fff,#ece8ff 50%,#bdb4ee);box-shadow:0 0 36px 10px #c8c0ff55,0 0 90px 30px #8a6cff33}
.cb-scene{position:absolute;left:0;right:0;bottom:42%;height:36%;width:100%}
.cb-lights{position:absolute;left:0;top:0;width:100%;height:34px;z-index:160;pointer-events:none}
.cb-lights circle{animation:cbtw 1.6s ease-in-out infinite alternate}@keyframes cbtw{from{opacity:.45}to{opacity:1}}
.cb-ground{position:absolute;left:0;right:0;bottom:0;height:44%;background:linear-gradient(#4a2a8a 0%,#24124f 40%,#0d0721 100%);box-shadow:inset 0 14px 40px #b58cff44;overflow:hidden}
.cb-ground:before{content:"";position:absolute;left:-30%;right:-30%;top:0;height:230%;transform-origin:50% 0;transform:perspective(260px) rotateX(58deg);background:repeating-linear-gradient(90deg,#ffffff14 0 2px,transparent 2px 70px),repeating-linear-gradient(0deg,#ffffff10 0 2px,transparent 2px 46px)}
.cb-rune{position:absolute;bottom:3%;width:42%;height:36%;transform:perspective(420px) rotateX(66deg);pointer-events:none;z-index:3}
.cb-rune.me{left:3%;--c:#ffd24a}.cb-rune.foe{right:3%;--c:#ff4a6a}
.cb-rune i{position:absolute;inset:0;border-radius:50%;border:3px solid var(--c);box-shadow:0 0 26px var(--c),inset 0 0 40px var(--c);background:radial-gradient(circle,transparent 55%,var(--c) 130%);opacity:.55}
.cb-rune i+i{inset:12%;border:3px dashed var(--c);box-shadow:0 0 14px var(--c);background:none;animation:cbspin 14s linear infinite;opacity:.75}
.cb-rune i+i+i{inset:26%;border:2px solid var(--c);animation:cbspin 9s linear infinite reverse;opacity:.5}
@keyframes cbspin{to{transform:rotate(360deg)}}
.cb-ray{position:absolute;top:-12%;width:15%;height:125%;background:linear-gradient(#ffffff2a,transparent 78%);transform:rotate(15deg);mix-blend-mode:screen;pointer-events:none;animation:cbray 6s ease-in-out infinite alternate}
@keyframes cbray{from{opacity:.4}to{opacity:1}}
.cb-vig{position:absolute;inset:0;background:radial-gradient(ellipse at 50% 58%,transparent 52%,#000b 100%);pointer-events:none;z-index:150}
.cb-dimmer{position:absolute;inset:0;background:#02000a;opacity:0;transition:opacity .3s;z-index:120;pointer-events:none}
.cb-banner{position:absolute;left:0;right:0;top:36%;z-index:270;text-align:center;pointer-events:none;padding:6px 0;background:linear-gradient(90deg,transparent,#000b 14%,#000b 86%,transparent)}
.cb-banner b{font:900 italic clamp(24px,7vh,58px)/1 system-ui;letter-spacing:2px;color:#fff;text-shadow:0 0 20px var(--c),0 0 40px var(--c),0 4px 0 #000;display:inline-block;transform:skewX(-10deg)}
.cb-banner small{display:block;font:800 clamp(10px,2vh,14px) system-ui;letter-spacing:6px;color:var(--c);margin-bottom:2px}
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
.cb-ult{position:absolute;inset:0;background:#fff;z-index:250;pointer-events:none;opacity:0}
.cb-mid{position:absolute;left:0;right:0;top:34px;z-index:300;pointer-events:none;min-height:0;padding:0 8px;flex:none}
.cb-mid .cb-log{background:#0009;border-radius:10px;padding:3px 12px;display:inline-block}
.cb-mid{display:flex;justify-content:center}
.cb-pop{top:30%!important;z-index:260!important}

.cb-tabs{display:flex;gap:6px}.cb-tabs button.on{border-color:#ffd24a;color:#ffd24a;box-shadow:0 0 10px #ffd24a66}
.cb-coin{font:800 14px system-ui;color:#ffd24a;background:#0006;border:1px solid #ffd24a66;border-radius:14px;padding:4px 12px}
.cb-note{font-size:12px;color:#ffb86b;background:#ff9f1a14;border:1px solid #ff9f1a55;border-radius:8px;padding:5px 10px;text-align:center;max-width:620px}
.cb-edit{font-size:10px;color:#7ad7ff;margin-top:2px}.cb-tf{cursor:pointer}.cb-tf:hover{border-color:#ffd24a}
.cb-filters{display:flex;flex-wrap:wrap;gap:8px;justify-content:center}.cb-filters .cb-seg button{padding:4px 9px;font-size:11px}
.cb-cards{display:flex;flex-wrap:wrap;gap:8px;justify-content:center;width:min(100%,1000px)}.cb-cards .cb-card{width:clamp(84px,11vw,120px)}
.cb-modal{background:#070412f2!important;overflow:auto;justify-content:flex-start;padding-top:24px}.cb-deck{align-items:center}.cb-deck h3{margin:0}
.cb-slots{display:flex;gap:8px;justify-content:center}.cb-slots .cb-card{width:clamp(70px,11vw,110px)}
.cb-pack{width:150px;height:200px;border-radius:14px;margin:6px auto;background:linear-gradient(145deg,#5a2fc8,#e04aa0 55%,#ffd24a);box-shadow:0 0 30px #c05bff99,inset 0 0 30px #fff3;display:flex;align-items:center;justify-content:center;animation:cbpk 2.4s ease-in-out infinite alternate;border:3px solid #fff8}
.cb-pack .pk{text-align:center;color:#fff;text-shadow:0 2px 8px #000}.cb-pack b{font:900 64px system-ui;display:block;line-height:1}.cb-pack small{letter-spacing:4px;font-weight:800}
@keyframes cbpk{to{transform:translateY(-8px) rotate(2deg)}}
.cb-bal{font-size:15px}
.cb-rv{display:flex;gap:10px;flex-wrap:wrap;justify-content:center}
.cb-flip{position:relative;width:clamp(84px,17vw,150px);aspect-ratio:.7;perspective:700px;cursor:pointer}
.cb-flip>.cb-card{position:absolute;inset:0;width:100%;backface-visibility:hidden;transition:transform .55s}
.cb-flip .front{transform:rotateY(180deg)}.cb-flip.on .front{transform:rotateY(0)}.cb-flip.on .backc{transform:rotateY(-180deg)}
.cb-flip .backc{background:linear-gradient(145deg,#2a1450,#5a2fc8);display:flex;align-items:center;justify-content:center;border-color:#7a5cff}.backc .bk{font-size:44px;color:#9fe8ff}
.cb-flip.glow{animation:cbgl 1.2s ease-out}@keyframes cbgl{0%{filter:drop-shadow(0 0 0 var(--g))}30%{filter:drop-shadow(0 0 28px var(--g))}100%{filter:drop-shadow(0 0 10px var(--g))}}

.cb-reveal{overflow:hidden;background:radial-gradient(ellipse at center,#1a0c3a,#030108 75%)!important;transition:background 1s,filter .3s}.cb-reveal.dim{background:#000!important}.cb-reveal.dim .cb-flip:not(.tense){opacity:.25;transition:opacity .6s}
.cb-rays{position:absolute;left:50%;top:50%;width:160vmax;height:160vmax;margin:-80vmax;pointer-events:none;opacity:0;background:repeating-conic-gradient(from 0deg,var(--g,#fff) 0 4deg,transparent 4deg 16deg);-webkit-mask:radial-gradient(circle,#000,transparent 55%);mask:radial-gradient(circle,#000,transparent 55%);transition:opacity .8s}.cb-rays.on{opacity:.4;animation:cbspin 14s linear infinite}@keyframes cbspin{to{transform:rotate(360deg)}}
.cb-flashfx{position:absolute;inset:0;background:#fff;opacity:0;pointer-events:none}.cb-flashfx.go{animation:cbfl .8s ease-out}.cb-flashfx.gold{background:#ffd24a}@keyframes cbfl{0%{opacity:.95}100%{opacity:0}}
.cb-pk2{position:relative;width:170px;height:230px;opacity:0;transform:scale(.4) translateY(120px);--g:#fff;--sh:2px;--gl:10px}.cb-pk2.in{opacity:1;transform:none;transition:all .5s cubic-bezier(.2,1.4,.4,1)}
.cb-pk2 .half{position:absolute;top:0;width:50%;height:100%;background:linear-gradient(145deg,#5a2fc8,#e04aa0 55%,#ffd24a);border:3px solid #fff9;box-shadow:0 0 var(--gl) var(--g),inset 0 0 30px #fff3;display:flex;align-items:center;justify-content:center;color:#fff;transition:transform .7s cubic-bezier(.5,0,.9,.4),opacity .7s}
.cb-pk2 .l{left:0;border-radius:14px 0 0 14px;border-right:0;justify-content:flex-end}.cb-pk2 .r{right:0;border-radius:0 14px 14px 0;border-left:0;justify-content:flex-start}.cb-pk2 .pkn{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;color:#fff;text-shadow:0 2px 8px #000;z-index:2;transition:opacity .2s}.cb-pk2 .pkn b{font:900 64px system-ui;line-height:1}.cb-pk2 .pkn small{letter-spacing:4px;font-weight:800}.cb-pk2.burst .pkn{opacity:0}
.cb-pk2 .seam{position:absolute;left:50%;top:0;bottom:0;width:3px;margin-left:-1.5px;background:#fff;box-shadow:0 0 18px 6px var(--g);opacity:0;transition:opacity .3s}
.cb-pk2.shake{animation:cbshk .42s linear}.cb-pk2.shake .seam{opacity:.7}@keyframes cbshk{0%,100%{transform:translate(0,0) rotate(0)}15%{transform:translate(calc(var(--sh)*-1),var(--sh)) rotate(-1.5deg)}35%{transform:translate(var(--sh),calc(var(--sh)*-.5)) rotate(1.5deg)}55%{transform:translate(calc(var(--sh)*-.8),0) rotate(-1deg)}75%{transform:translate(var(--sh),var(--sh)) rotate(1deg)}}
.cb-pk2.burst .seam{opacity:1;width:14px;margin-left:-7px}.cb-pk2.burst .l{transform:translateX(-160px) rotate(-18deg);opacity:0}.cb-pk2.burst .r{transform:translateX(160px) rotate(18deg);opacity:0}
.cb-hint{position:absolute;bottom:16px;width:100%;text-align:center;font-size:12px;opacity:.7;pointer-events:none}
.cb-reveal .cb-rv{position:relative;z-index:2;margin-top:6vh;width:min(96vw,920px)}.cb-reveal .cb-bar2{position:relative;z-index:2;margin-top:14px}
.cb-flip.drop{animation:cbdrop .55s cubic-bezier(.2,1.3,.4,1) backwards;animation-delay:var(--d)}@keyframes cbdrop{0%{opacity:0;transform:translateY(-70vh) rotate(-14deg) scale(1.4)}}
.cb-flip .backc{box-shadow:0 0 14px -2px var(--hint),inset 0 0 18px -6px var(--hint)}
.cb-flip.tense{animation:cbtense .12s linear infinite;z-index:5;transform:scale(1.18)}@keyframes cbtense{0%,100%{translate:0 0}25%{translate:-3px 2px}50%{translate:3px -2px}75%{translate:-2px -3px}}
.cb-flip.tense .backc{box-shadow:0 0 40px 8px var(--g)}.cb-flip.wait{pointer-events:none}
.cb-flip.pop1{animation:cbp 1s}.cb-flip.pop2{animation:cbp 1.2s;z-index:3}.cb-flip.pop3{animation:cbp3 1.8s;z-index:4}
@keyframes cbp{0%{transform:scale(1)}30%{transform:scale(1.22)}100%{transform:scale(1)}}@keyframes cbp3{0%{transform:scale(1.2)}25%{transform:scale(1.45)}100%{transform:scale(1.08)}}
.cb-reveal.shock{animation:cbsk .8s}@keyframes cbsk{0%,100%{transform:none}10%{transform:translate(-8px,6px)}25%{transform:translate(9px,-7px)}40%{transform:translate(-6px,-5px)}60%{transform:translate(5px,6px)}80%{transform:translate(-3px,2px)}}
.cb-legend{position:absolute;top:13%;left:0;right:0;text-align:center;font:900 clamp(34px,9vw,84px) system-ui;letter-spacing:6px;color:#ffd24a;text-shadow:0 0 30px #ffb300,0 4px 0 #7a4a00;animation:cbleg 2.2s ease-out forwards;pointer-events:none;z-index:6}@keyframes cbleg{0%{opacity:0;transform:scale(2.4)}15%{opacity:1;transform:scale(1)}80%{opacity:1}100%{opacity:0;transform:scale(1.1)}}

.cb-rhead{text-align:center}.cb-rhead .rt{font:900 22px system-ui;letter-spacing:5px;color:#ffd24a}.cb-rhead .rr{font-size:26px}.cb-rhead .rr b{color:#ffd24a}
.cb-lb{width:min(94vw,420px);background:#ffffff0a;border:1px solid #ffffff22;border-radius:10px;padding:8px 12px;font-size:13px}.cb-lb .row{display:flex;justify-content:space-between;padding:3px 0;border-top:1px solid #ffffff12}.cb-lb small{opacity:.6}

.cb-daily{width:min(96vw,640px);border:2px solid #ffd24a66;background:linear-gradient(135deg,#2a1450aa,#0a0620cc);border-radius:12px;padding:10px 12px;text-align:center}.cb-daily .dh{display:flex;justify-content:space-between;color:#ffd24a;font-size:15px}.cb-daily .dsub{font-size:11px;opacity:.75;margin:4px 0 6px}
.cb-erow{display:flex;gap:4px;justify-content:center;align-items:flex-end}.cb-erow img{height:34px;max-width:40px;object-fit:contain}
.cb-dc{display:flex;flex-direction:column;align-items:center;border:1px solid #ffffff2a;border-radius:8px;padding:3px 5px;min-width:62px}.cb-dc img{height:26px;margin:0 -2px}.cb-dc{flex-direction:row;flex-wrap:wrap;justify-content:center}.cb-dc small{width:100%;font-size:9px;opacity:.7}.cb-dc.ok{border-color:#6bff7a;background:#6bff7a14}
.cb-stages{display:flex;flex-direction:column;gap:6px;width:min(96vw,640px)}.cb-stg{display:flex;align-items:center;gap:10px;border:1px solid #ffffff2a;border-radius:10px;padding:6px 10px;cursor:pointer;background:#ffffff0a}.cb-stg:hover{border-color:#ffd24a}.cb-stg .sn{font:900 20px system-ui;width:30px;text-align:center;color:#ffd24a}.cb-stg .si{flex:1;display:flex;flex-direction:column}.cb-stg small{opacity:.65;font-size:11px}
.cb-stg.ok{border-color:#6bff7a66}.cb-stg.lock{opacity:.4;cursor:default}.cb-stg.boss{border-color:#ff5a64aa;background:#ff5a6414}

.cb-stage{--u:clamp(64px,23vh,150px)}
@supports (container-type:size){.cb-stage{container-type:size;--u:clamp(44px,min(26cqh,23cqw),150px)}}
.cb-top h2,.cb-coin,.cb-top button{white-space:nowrap}.cb-help{width:30px;height:30px;padding:0!important;border-radius:50%!important;font-weight:900}
.cb-tut{max-width:min(92vw,460px);text-align:center;gap:10px}.cb-tut h2{margin:0;color:#ffd24a;letter-spacing:2px}.cb-tut .tb{font-size:15px;line-height:1.5;min-height:110px;display:flex;align-items:center;justify-content:center}.cb-tut .ic{font-size:44px}
.cb-dots{display:flex;gap:6px;justify-content:center}.cb-dots i{width:8px;height:8px;border-radius:50%;background:#ffffff33}.cb-dots i.on{background:#ffd24a}
@media (max-width:900px){.cb-top{gap:6px}.cb-top h2{font-size:13px}.cb-tabs button{padding:5px 9px;font-size:12px}}
@media (max-width:640px){
.cb-top{flex-wrap:wrap;row-gap:4px}
.cb-tabs{order:5;flex:1 0 100%;overflow-x:auto;gap:4px;padding-bottom:2px}.cb-tabs button{padding:5px 9px;font-size:12px;white-space:nowrap;flex:0 0 auto}
.cb-tf{width:calc((100vw - 52px) / 3)}
.cb-hand{flex-wrap:wrap;overflow-x:hidden;overflow-y:auto;max-height:40vh;justify-content:center;align-content:flex-start}.cb-hand .cb-card{width:clamp(72px,29vw,118px)}
}
@media (max-height:520px){.cb-slots .cb-card{width:clamp(54px,15vh,80px)}.cb-deck .cb-cards .cb-card{width:clamp(64px,9vw,92px)}}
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
/* ---- battle HUD v2: play queue, crystals, game-style hand ---- */
.cb-q{display:flex;align-items:center;gap:10px;padding:6px 10px 8px;flex:0 0 auto;position:relative;z-index:200;background:linear-gradient(#1b0e3dee,#0c0620ee)}
.cb-q::after{content:'';position:absolute;left:0;right:0;bottom:0;height:2px;background:linear-gradient(90deg,transparent,#4af2ff,#ff7ad9,#ffd24a,transparent);opacity:.8}
.cb-q .qe{display:flex;flex-direction:column;align-items:center;gap:4px;flex:0 0 auto;padding:4px 8px;border:1.5px solid #4af2ff55;border-radius:10px;background:#04102a99}
.cb-q .qe b{font:900 9px system-ui;letter-spacing:2px;color:#4af2ff}
.cb-q .cb-en{gap:3px}.cb-q .cb-en i{width:14px;height:19px;border-radius:0;border:0;clip-path:polygon(50% 0,100% 36%,80% 100%,20% 100%,0 36%);background:linear-gradient(135deg,#d6fdff,#1ec8ea 60%,#0b7aa8);box-shadow:none;filter:drop-shadow(0 0 4px #4af2ff);transition:all .2s}
.cb-q .cb-en i.off{background:#2a2250;filter:none;opacity:.7;transform:scale(.8)}
.cb-q .lbl{position:absolute;left:50%;top:-1px;transform:translate(-50%,-50%);font:900 9px system-ui;letter-spacing:3px;color:#ffffff66;pointer-events:none;display:none}
.cb-qs{display:flex;gap:8px;flex:1 1 auto;min-width:0;justify-content:center;align-items:center}
.qc,.qempty{position:relative;flex:0 0 auto;width:clamp(62px,min(9.5vw,13vh),96px);height:clamp(74px,min(11.5vw,16vh),112px);border-radius:10px}
.qempty{border:2px dashed #ffffff2e;background:repeating-linear-gradient(45deg,#ffffff06 0 6px,#ffffff0d 6px 12px);display:flex;align-items:center;justify-content:center;color:#ffffff40;font:900 22px system-ui}
.qc{border:2.5px solid var(--rar);background:linear-gradient(#2b1658,#0e0820);overflow:hidden;cursor:pointer;box-shadow:0 0 12px var(--rar),0 6px 14px #0008;transition:transform .15s}
.qc:hover{transform:translateY(-3px)}
.qc .qa{height:50%;background:#fff;overflow:hidden}.qc .qa img{width:100%;height:100%;object-fit:cover}
.qc .qk{position:absolute;top:2px;left:2px;min-width:20px;height:20px;border-radius:10px;background:linear-gradient(#8bff98,#2bb34a);color:#031;font:900 12px/20px system-ui;text-align:center;box-shadow:0 0 8px #6bff7a}
.qc .qcost{position:absolute;top:2px;right:2px;width:19px;height:19px;border-radius:50%;background:#150a2e;border:2px solid #4af2ff;color:#4af2ff;font:900 11px/15px system-ui;text-align:center}
.qc .qnm{font:800 9.5px/1.05 system-ui;padding:3px 3px 0;text-align:center;color:#fff;height:22%;overflow:hidden}
.qc .qtg{position:absolute;left:0;right:0;bottom:0;height:25%;display:flex;align-items:center;justify-content:center;gap:3px;background:#000b;font:900 8.5px system-ui;color:#ffd24a;letter-spacing:.5px}
.qc .qtg img{height:92%;width:auto;filter:drop-shadow(0 0 3px #000)}
.qc.pend{border-color:#ffd24a;animation:cbpulse .7s infinite}.qc.pend .qtg{color:#fff;background:#ffd24acc;color:#241400}
.qc.played{cursor:default}.qc.played:hover{transform:none}.qc.played.done{opacity:.45;filter:grayscale(.7)}
.qc.on{transform:scale(1.14)!important;box-shadow:0 0 26px #fff,0 0 12px var(--rar);z-index:3;border-color:#fff}
@keyframes cbpulse{50%{transform:scale(1.04)}}
.cb-hand{background:linear-gradient(#0a051c00,#00000066);border-top:2px solid #7a5cff44;position:relative}
.cb-card{box-shadow:0 0 8px var(--rar),0 4px 10px #0007;transition:transform .15s,box-shadow .15s}
.cb-card:hover{transform:translateY(-9px) scale(1.05);box-shadow:0 10px 22px #000a,0 0 18px var(--rar);z-index:3}
.cb-card.na:hover{transform:none;box-shadow:0 0 8px var(--rar)}
.cb-card.rh::after{content:'';position:absolute;inset:0;background:linear-gradient(115deg,transparent 38%,#ffffff55 50%,transparent 62%);transform:translateX(-130%);pointer-events:none}.cb-card.rh:hover::after,.cb-hand .cb-card.rh::after{animation:cbshine 3.4s infinite}
@keyframes cbshine{55%,100%{transform:translateX(130%)}}
.cb-card.deal{animation:cbdeal .4s cubic-bezier(.2,1.3,.4,1) both}
@keyframes cbdeal{from{opacity:0;transform:translateY(70px) rotate(9deg) scale(.6)}to{opacity:1;transform:none}}
#cbx #cbg{min-width:150px;padding:11px 34px;font:900 20px system-ui;letter-spacing:3px;border:2px solid #ffb3b8;border-radius:8px 20px;background:linear-gradient(#ff6a72,#c4162f);color:#fff;text-shadow:0 2px 0 #0006;box-shadow:0 4px 0 #6d0b1a,0 0 14px #ff5a6455}
#cbx #cbg:active{transform:translateY(3px);box-shadow:0 1px 0 #6d0b1a}
#cbx #cbg.rdy{animation:cbgo 1s infinite}
#cbx #cbg:not(.rdy){background:linear-gradient(#4a4670,#2b2850);border-color:#8a86b8;box-shadow:0 4px 0 #14122c;font-size:15px;letter-spacing:1px}
@keyframes cbgo{50%{transform:scale(1.05)}}
.cb-prompt{animation:cbpulse2 .9s infinite;box-shadow:0 0 14px #ffd24a}
@keyframes cbpulse2{50%{transform:scale(1.06)}}
@media (max-height:520px){.cb-q{padding:3px 8px 5px;gap:6px}.qc,.qempty{width:54px;height:64px}.qc .qnm{font-size:8px}.cb-q .qe{padding:2px 5px}.cb-q .cb-en i{width:11px;height:15px}#cbx #cbg{padding:7px 22px;font-size:16px;min-width:110px}}
@media (max-width:520px) and (orientation:portrait){.qc,.qempty{width:clamp(56px,19vw,80px);height:clamp(68px,23vw,96px)}.cb-q{gap:6px;padding:5px 6px 7px}.cb-qs{gap:5px}}

/* ---- hub v3: game-menu look for the five tabs ---- */
.cb-top{background:linear-gradient(#1f1046,#0f0825);padding:8px 14px;position:relative;z-index:6;border-bottom:0}
.cb-top::after{content:'';position:absolute;left:0;right:0;bottom:0;height:2px;background:linear-gradient(90deg,transparent,#4af2ff,#ff7ad9,#ffd24a,transparent)}
.cb-logo{display:flex;flex-direction:column;line-height:1}.cb-logo small{font:800 9px system-ui;letter-spacing:4px;color:#4af2ff}
.cb-logo b{font:900 22px system-ui;font-style:italic;letter-spacing:1px;text-transform:uppercase;background:linear-gradient(90deg,#ffd24a,#ff5a8a);-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 2px 0 #0008)}
.cb-coin{display:flex;align-items:center;gap:7px;font:900 15px system-ui;color:#ffe27a;background:linear-gradient(#2a1a05,#150c02);border:1.5px solid #ffd24a;border-radius:16px;padding:4px 14px 4px 6px;box-shadow:0 0 12px #ffd24a44}
.cb-coin .cn{width:20px;height:20px;border-radius:50%;background:radial-gradient(circle at 35% 30%,#fff7c2,#ffd24a 45%,#b57a00);box-shadow:inset 0 0 0 2px #7a5000,0 0 8px #ffd24a;display:inline-block}
.cb-snow{position:absolute;left:0;right:0;top:-320px;bottom:0;pointer-events:none;z-index:0;opacity:.55;will-change:transform;background-image:radial-gradient(2px 2px at 10% 20%,#fff,transparent),radial-gradient(1.5px 1.5px at 32% 62%,#fff9,transparent),radial-gradient(2px 2px at 56% 35%,#fff,transparent),radial-gradient(1.5px 1.5px at 76% 76%,#fff9,transparent),radial-gradient(2px 2px at 91% 14%,#fff,transparent),radial-gradient(1.5px 1.5px at 44% 88%,#fff8,transparent);background-size:320px 320px;animation:cbsnow 16s linear infinite}
@keyframes cbsnow{to{transform:translateY(320px)}}
.cb-nav{display:flex;gap:4px;justify-content:center;padding:10px 12px 0;flex:0 0 auto;position:relative;z-index:5;background:linear-gradient(#0f0825,#0c0620)}
#cbx .cb-nav button{position:relative;display:flex;align-items:center;gap:8px;padding:10px 22px;border:0;border-radius:0;background:linear-gradient(#2e1a60,#1a0d3a);color:#b9a8ee;font:900 13px system-ui;letter-spacing:1.5px;text-transform:uppercase;clip-path:polygon(12px 0,100% 0,calc(100% - 12px) 100%,0 100%);transition:filter .15s,color .15s}
#cbx .cb-nav button:hover{filter:brightness(1.3);color:#fff}
#cbx .cb-nav button svg{width:20px;height:20px;flex:0 0 auto}
#cbx .cb-nav button.on{background:linear-gradient(#ffe27a,#ff9f1a);color:#2a1400;box-shadow:none}
.cb-setup{position:relative;z-index:1;background:radial-gradient(700px 360px at 12% 0,#3a1a7a66,transparent 70%),radial-gradient(600px 320px at 92% 8%,#ff2e6338,transparent 70%),radial-gradient(900px 420px at 50% 115%,#1ec8ea26,transparent 70%);padding:14px 12px 18px;gap:14px}
.cb-setup>*{position:relative;z-index:1}
.cb-h{text-align:center}.cb-h h1{margin:0;font:900 clamp(24px,5vw,40px) system-ui;font-style:italic;letter-spacing:2px;text-transform:uppercase;background:linear-gradient(90deg,#fff,#ffd24a 60%,#ff7ad9);-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 3px 0 #0009)}
.cb-h p{margin:4px 0 0;color:#b9a8ee;font-size:12.5px}
.cb-pan{position:relative;width:min(100%,820px);border:1.5px solid #7a5cff66;border-radius:14px;background:linear-gradient(160deg,#261253cc,#0f0826e6);padding:14px;box-shadow:0 10px 26px #0008,inset 0 1px 0 #ffffff14}
.cb-pan::before{content:'';position:absolute;left:-1.5px;top:-1.5px;width:26px;height:26px;border-top:3px solid #ffd24a;border-left:3px solid #ffd24a;border-radius:14px 0 0 0}
.cb-pan::after{content:'';position:absolute;right:-1.5px;bottom:-1.5px;width:26px;height:26px;border-bottom:3px solid #ff7ad9;border-right:3px solid #ff7ad9;border-radius:0 0 14px 0}
.cb-pan h3{margin:0 0 8px;font:900 13px system-ui;letter-spacing:3px;color:#4af2ff;text-transform:uppercase}
.cb-sub{font:900 11px system-ui;letter-spacing:3px;color:#b9a8ee;text-transform:uppercase;text-align:center}
#cbx button.cb-cta{padding:14px 46px;font:900 22px system-ui;letter-spacing:3px;text-transform:uppercase;border:2px solid #ffb3b8;border-radius:10px 24px;background:linear-gradient(#ff6a72,#c4162f);color:#fff;text-shadow:0 2px 0 #0006;box-shadow:0 5px 0 #6d0b1a,0 0 22px #ff5a6466;transition:transform .1s,box-shadow .1s}
#cbx button.cb-cta:hover:not(:disabled){filter:brightness(1.12)}#cbx button.cb-cta:active:not(:disabled){transform:translateY(3px);box-shadow:0 2px 0 #6d0b1a}
#cbx button.cb-cta.y{border-color:#fff2b0;background:linear-gradient(#ffe27a,#ff9f1a);color:#2a1400;text-shadow:none;box-shadow:0 5px 0 #7a4a00,0 0 22px #ffb30066}
#cbx button.cb-cta.g{border-color:#c8ffd0;background:linear-gradient(#6bff7a,#1fa43a);color:#03200a;text-shadow:none;box-shadow:0 5px 0 #0c5a1c,0 0 22px #6bff7a55}
#cbx button.cb-cta:disabled{filter:grayscale(.8) brightness(.7);box-shadow:0 4px 0 #1a1530;animation:none}
#cbx button.cb-cta.pulse:not(:disabled){animation:cbgo 1.1s infinite}
#cbx button.cb-ghost{padding:10px 18px;border:2px solid #7a5cff;border-radius:10px;background:linear-gradient(#2e1a60,#1a0d3a);font:900 13px system-ui;letter-spacing:1px}
.cb-act{position:sticky;bottom:-18px;z-index:20;width:calc(100% + 24px);margin:auto -12px -18px;display:flex;flex-direction:column;align-items:center;gap:8px;padding:20px 12px 20px;background:linear-gradient(#0c062000,#0c0620 22px)}
.cb-act .r{display:flex;gap:10px;align-items:center;justify-content:center}
.cb-lvs{display:flex;gap:8px;justify-content:center}
#cbx .cb-lvs button{display:flex;flex-direction:column;align-items:center;gap:1px;min-width:92px;padding:7px 14px;border:2px solid #ffffff2a;border-radius:10px;background:#ffffff0a;color:#d8ccf5;font:900 12px system-ui;letter-spacing:2px}
#cbx .cb-lvs button small{font:800 11px system-ui;letter-spacing:0;color:#ffd24a}
#cbx .cb-lvs button.on.easy{border-color:#6bff7a;color:#6bff7a;box-shadow:0 0 14px #6bff7a66;background:#6bff7a14}
#cbx .cb-lvs button.on.normal{border-color:#ffd24a;color:#ffd24a;box-shadow:0 0 14px #ffd24a66;background:#ffd24a14}
#cbx .cb-lvs button.on.hard{border-color:#ff5a64;color:#ff8a92;box-shadow:0 0 14px #ff5a6466;background:#ff5a6414}
.cb-team{display:flex;gap:12px;justify-content:center;flex-wrap:nowrap;width:100%}
.sq{--c:#9aa4c4;position:relative;flex:0 1 210px;min-width:0;border-radius:14px;border:2px solid var(--c);background:radial-gradient(circle at 50% 28%,#ffffff22,transparent 55%),linear-gradient(#251251,#0c0620);padding:12px 8px 8px;text-align:center;cursor:pointer;overflow:hidden;box-shadow:0 0 18px -2px var(--c),0 8px 18px #0008;transition:transform .15s}
.sq:hover{transform:translateY(-5px)}
.sq::before{content:'';position:absolute;left:0;right:0;top:0;height:5px;background:var(--c)}
.sq .sn{position:absolute;top:8px;left:10px;font:900 24px system-ui;font-style:italic;color:var(--c);text-shadow:0 2px 0 #000a}
.sq .spr{display:block;margin:6px auto 0;height:clamp(72px,18vh,140px);max-width:100%;object-fit:contain;}
.sq .cl{font:900 12px system-ui;letter-spacing:3px;color:var(--c);margin-top:6px}
.sq .mini{display:flex;gap:3px;justify-content:center;margin-top:7px}.sq .mini img{width:23%;border-radius:4px;border:1.5px solid #ffffff44;background:#fff}
.sq .ed{margin-top:7px;font:900 10px system-ui;letter-spacing:2px;color:#4af2ff}
.sq.empty{border-style:dashed;border-color:#ffffff33;box-shadow:none;min-height:190px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;color:#ffffff66}.sq.empty .pl{font:900 44px system-ui}.sq.empty::before{display:none}
.sq.sm .spr{height:clamp(52px,11vh,90px)}.sq.sm{padding-top:8px}
.cb-flt{display:flex;gap:6px;flex-wrap:wrap;justify-content:center;margin-bottom:10px}
#cbx .cb-flt button{padding:5px 12px;border-radius:14px;font:900 11px system-ui;letter-spacing:1px;border:1.5px solid #ffffff2a;background:#ffffff0a}
#cbx .cb-flt button.on{border-color:var(--c,#ffd24a);color:var(--c,#ffd24a);box-shadow:0 0 10px -2px var(--c,#ffd24a)}
.cb-grid{grid-template-columns:repeat(auto-fill,minmax(62px,1fr));gap:7px;width:100%}
.cb-g{height:72px;border-radius:10px;border:2px solid #ffffff1f;background:linear-gradient(#ffffff12,#ffffff04);transition:transform .12s,border-color .12s}
.cb-g:hover{transform:translateY(-3px);border-color:#ffffff66}
.cb-g.on{border-color:#ffd24a;background:linear-gradient(#ffd24a30,#ffd24a0a);box-shadow:0 0 14px #ffd24a99}
.cb-g b{position:absolute;top:2px;right:3px;min-width:18px;height:18px;border-radius:9px;background:#ffd24a;color:#241400;font:900 11px/18px system-ui;text-align:center}.cb-g b:empty{display:none}
.cb-prog{display:flex;align-items:center;gap:10px;width:min(100%,820px);font:900 11px system-ui;letter-spacing:2px;color:#b9a8ee}.cb-prog .bar{flex:1;height:10px;border-radius:6px;background:#0008;border:1px solid #ffffff22;overflow:hidden}.cb-prog .bar i{display:block;height:100%;background:linear-gradient(90deg,#ffd24a,#ff7ad9);box-shadow:0 0 10px #ffd24a;transition:width .6s}
.dg{width:min(100%,820px);border:2px solid #ffb300;border-radius:14px;padding:14px;background:radial-gradient(500px 200px at 10% 0,#ff7a0033,transparent 70%),linear-gradient(160deg,#3a1a0aee,#150a2ae6);box-shadow:0 0 24px #ff9f1a44,0 10px 24px #0008;position:relative}
.dg .dh{display:flex;justify-content:space-between;align-items:center;gap:8px;font:900 15px system-ui;letter-spacing:2px;color:#ffd24a}.dg .dh span{font-size:12px;color:#fff;background:#0007;border:1px solid #ffd24a66;border-radius:12px;padding:3px 10px;letter-spacing:1px}
.dg .dsub{font-size:11.5px;color:#e8d6c0;margin:6px 0 10px}
.dg .chain{display:flex;align-items:stretch;justify-content:center;gap:0}
.dg .dn{position:relative;flex:1 1 0;max-width:132px;min-width:0;border:2px solid #ffffff2a;border-radius:10px;background:#0006;padding:5px 3px;text-align:center;margin:0 7px}
.dg .dn:not(:last-child)::after{content:'';position:absolute;right:-9px;top:50%;width:9px;height:3px;background:#ffd24a66}
.dg .dn .no{font:900 10px system-ui;color:#ffd24a}.dg .dn .sp{display:flex;justify-content:center;align-items:flex-end;height:34px}.dg .dn .sp img{height:100%;max-width:34%;object-fit:contain;margin:0 -2px}
.dg .dn .lv{font:800 8.5px system-ui;letter-spacing:1px;opacity:.8}.dg .dn .rw{font:900 11px system-ui;color:#ffd24a}
.dg .dn.ok{border-color:#6bff7a;background:#6bff7a1c}.dg .dn.ok::before{content:'✓';position:absolute;top:-8px;right:-6px;width:18px;height:18px;border-radius:50%;background:#6bff7a;color:#031;font:900 12px/18px system-ui}
.dg .act{display:flex;justify-content:center;margin-top:12px}
.cb-stages{display:flex;flex-direction:column;gap:10px;width:min(100%,820px);position:relative}
.cb-stages::before{content:'';position:absolute;left:25px;top:24px;bottom:24px;width:4px;border-radius:2px;background:linear-gradient(#ffd24a66,#7a5cff55);z-index:0}
.cb-stg{position:relative;z-index:1;display:flex;align-items:center;gap:12px;border:2px solid #ffffff22;border-radius:12px;padding:8px 12px 8px 8px;cursor:pointer;background:linear-gradient(90deg,#241250dd,#120a2ad9);transition:transform .12s,border-color .12s}
.cb-stg:hover:not(.lock){transform:translateX(4px);border-color:#ffd24a}
.cb-stg .nd{flex:0 0 36px;width:36px;height:36px;border-radius:50%;display:flex;align-items:center;justify-content:center;font:900 16px system-ui;background:#1c1040;border:3px solid #7a5cff;color:#fff;margin-left:0;box-shadow:0 0 0 4px #0c0620}
.cb-stg.ok .nd{background:linear-gradient(#8bff98,#1fa43a);border-color:#c8ffd0;color:#031}
.cb-stg.cur{border-color:#ffd24a;box-shadow:0 0 22px #ffd24a66}.cb-stg.cur .nd{background:linear-gradient(#ffe27a,#ff9f1a);border-color:#fff2b0;color:#241400;animation:cbpulse2 1.2s infinite}
.cb-stg.boss{border-color:#ff5a6488;background:linear-gradient(90deg,#4a0f24dd,#120a2ad9)}.cb-stg.boss .nd{flex-basis:44px;width:44px;height:44px;border-color:#ff5a64;background:#3a0a1a;font-size:20px;margin:-4px 0}
.cb-stg.lock{opacity:.5;cursor:default}
.cb-stg .si{flex:1 1 auto;min-width:0}.cb-stg .si b{display:block;font:900 15px system-ui;letter-spacing:.5px}.cb-stg .si small{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-top:3px;font:700 11px system-ui;color:#ffd24a}
.cb-stg em{font:900 9px system-ui;font-style:normal;letter-spacing:1px;padding:2px 7px;border-radius:8px;border:1px solid}
.cb-stg em.easy{color:#6bff7a;border-color:#6bff7a}.cb-stg em.normal{color:#ffd24a;border-color:#ffd24a}.cb-stg em.hard{color:#ff8a92;border-color:#ff5a64}.cb-stg em.bs{background:#ff5a64;color:#fff;border-color:#ff5a64}
.cb-stg .go{font:900 11px system-ui;letter-spacing:2px;color:#241400;background:#ffd24a;border-radius:10px;padding:4px 10px}
.cb-stg .cb-erow img{height:44px;max-width:46px}
.rk{width:min(100%,820px);display:flex;align-items:center;gap:18px;justify-content:center;flex-wrap:wrap}
.rk .em{position:relative;width:120px;height:138px;color:var(--c,#9aa4c4);filter:drop-shadow(0 0 16px var(--c,#9aa4c4))}.rk .em svg{width:100%;height:100%}
.rk .em .tn{position:absolute;left:0;right:0;top:50%;transform:translateY(-50%);text-align:center;font:900 13px system-ui;letter-spacing:2px;color:#fff;text-shadow:0 2px 0 #000}
.rk .inf{text-align:left}.rk .inf .tier{font:900 12px system-ui;letter-spacing:4px;color:var(--c)}.rk .inf .big{font:900 56px/1 system-ui;font-style:italic;color:#fff;text-shadow:0 3px 0 #0009}.rk .inf .big small{font:800 12px system-ui;letter-spacing:2px;color:#b9a8ee;margin-left:6px;font-style:normal}
.rk .inf .wl{font:800 13px system-ui;color:#d8ccf5;margin-top:2px}.rk .pb{width:min(70vw,280px);height:8px;border-radius:5px;background:#0009;border:1px solid #ffffff22;margin-top:8px;overflow:hidden}.rk .pb i{display:block;height:100%;width:0;background:var(--c);box-shadow:0 0 10px var(--c);transition:width .8s}
.rk .nx{font-size:10.5px;color:#b9a8ee;margin-top:3px}
.cb-lb{width:min(100%,820px);background:linear-gradient(160deg,#261253cc,#0f0826e6);border:1.5px solid #7a5cff55;border-radius:14px;padding:12px 14px;font-size:13px}
.cb-lb>b{display:block;font:900 12px system-ui;letter-spacing:3px;color:#4af2ff;text-transform:uppercase;margin-bottom:6px}
.cb-lb .row{display:flex;justify-content:space-between;align-items:center;padding:6px 4px;border-top:1px solid #ffffff12}.cb-lb .row b{font-weight:900}
.cb-lb .row .rkn{display:inline-block;width:26px;font:900 13px system-ui;color:#b9a8ee}.cb-lb .row.top1{background:linear-gradient(90deg,#ffd24a22,transparent)}.cb-lb .row.top2{background:linear-gradient(90deg,#cfd6e622,transparent)}.cb-lb .row.top3{background:linear-gradient(90deg,#c9803a22,transparent)}
.cb-lb .row.w{border-left:4px solid #6bff7a}.cb-lb .row.l{border-left:4px solid #ff5a64}
.cb-col{width:min(100%,1000px);display:flex;flex-direction:column;gap:10px;align-items:center}
.cb-ov-bar{width:min(100%,820px);height:12px;border-radius:7px;background:#0009;border:1px solid #ffffff22;overflow:hidden}.cb-ov-bar i{display:block;height:100%;background:linear-gradient(90deg,#4af2ff,#c05bff,#ffd24a);box-shadow:0 0 10px #c05bff}
.cb-rch{display:flex;gap:8px;flex-wrap:wrap;justify-content:center}.cb-rch div{min-width:92px;text-align:center;border:1.5px solid var(--c);border-radius:10px;padding:5px 10px;background:#0007;box-shadow:0 0 10px -3px var(--c)}.cb-rch b{display:block;font:900 16px system-ui;color:var(--c)}.cb-rch small{font:800 9px system-ui;letter-spacing:2px;color:#d8ccf5;text-transform:uppercase}
.cb-filters{gap:10px 16px;width:100%}.cb-filters .cb-seg{flex-wrap:wrap;justify-content:center;align-items:center;gap:5px}
.cb-seg .fl{font:900 9px system-ui;letter-spacing:2px;color:#4af2ff;margin-right:4px;text-transform:uppercase}
#cbx .cb-filters .cb-seg button{padding:4px 11px;border-radius:14px;font:900 11px system-ui;border:1.5px solid #ffffff2a;background:#ffffff0a}
#cbx .cb-filters .cb-seg button.on{border-color:#ffd24a;color:#ffd24a;background:#ffd24a14;box-shadow:0 0 10px -2px #ffd24a}
.cb-cards{gap:10px}.cb-cards .cb-card{content-visibility:auto;contain-intrinsic-size:120px 172px}.cb-g{content-visibility:auto;contain-intrinsic-size:62px 72px}
.pk-stage{position:relative;width:min(100%,420px);height:clamp(230px,38vh,320px);display:flex;align-items:center;justify-content:center}
.pk-rays{position:absolute;left:50%;top:50%;width:520px;height:520px;margin:-260px;-webkit-mask:radial-gradient(circle,#000,transparent 66%);mask:radial-gradient(circle,#000,transparent 66%)}.pk-rays i{position:absolute;inset:0;background:repeating-conic-gradient(#ffd24a33 0 6deg,transparent 6deg 18deg);animation:cbspin 24s linear infinite;will-change:transform}
@keyframes cbspin{to{transform:rotate(360deg)}}
.pk-stage .cb-pack{position:relative;width:clamp(130px,19vh,170px);height:clamp(180px,27vh,230px);margin:0}
.pk-stage .cb-pack::after{content:'';position:absolute;inset:0;border-radius:11px;background:linear-gradient(115deg,transparent 35%,#ffffff66 50%,transparent 65%);transform:translateX(-130%);animation:cbshine 3s infinite}
.pk-stage .cb-pack{overflow:hidden}
.odds{display:flex;gap:8px;flex-wrap:wrap;justify-content:center}.odds div{min-width:84px;text-align:center;border-radius:10px;padding:6px 10px;background:#0007;border:1.5px solid var(--c);box-shadow:0 0 12px -4px var(--c)}.odds b{display:block;font:900 18px system-ui;color:var(--c)}.odds small{font:800 9px system-ui;letter-spacing:2px;color:#d8ccf5;text-transform:uppercase}
.earn{display:flex;gap:8px;flex-wrap:wrap;justify-content:center}.earn div{font:700 12px system-ui;color:#ffe27a;background:#0007;border:1px solid #ffd24a55;border-radius:12px;padding:5px 12px}.earn b{color:#fff;margin-right:4px}
.cb-bal{font:700 15px system-ui}.cb-bal b{color:#ffd24a;font-size:20px}
@media (max-width:420px){#cbx .cb-nav button{font-size:8.5px;letter-spacing:0}#cbx .cb-nav button svg{width:20px;height:20px}}
@media (max-width:700px){
.cb-nav{order:99;gap:4px;padding:6px 6px calc(6px + env(safe-area-inset-bottom));background:linear-gradient(#150a30,#0a0518);border-top:2px solid #7a5cff66}
#cbx .cb-nav button{flex:1 1 0;flex-direction:column;gap:2px;padding:6px 2px;min-width:0;clip-path:none;border-radius:12px;font-size:9.5px;letter-spacing:.3px}
#cbx .cb-nav button svg{width:22px;height:22px}
.cb-top{padding:6px 10px}.cb-logo b{font-size:17px}
.cb-team{gap:6px}.sq{padding:10px 4px 6px}.sq .sn{font-size:18px;top:6px;left:7px}.sq .cl{font-size:10px;letter-spacing:1.5px}.sq .ed{font-size:9px;letter-spacing:1px}
#cbx button.cb-cta{padding:12px 34px;font-size:19px}
#cbx .cb-lvs button{min-width:0;flex:1;padding:6px 8px;font-size:11px;letter-spacing:1px}
.dg .dn{margin:0 4px}.dg .dn .sp{height:28px}.dg .dn .no,.dg .dn .lv{font-size:8px}.dg .dn .rw{font-size:10px}.cb-stg .cb-erow img{height:34px;max-width:36px}
.rk{gap:10px}.rk .em{width:96px;height:112px}.rk .inf .big{font-size:44px}
}
@media (max-height:520px) and (min-width:701px){.cb-nav{padding-top:5px}#cbx .cb-nav button{padding:6px 16px}.cb-top{padding:4px 12px}.cb-logo b{font-size:17px}.cb-setup{padding:8px}.sq .spr{height:60px}}
@media (max-height:520px) and (max-width:700px){.cb-nav{padding-top:3px;padding-bottom:3px}#cbx .cb-nav button{flex-direction:row;justify-content:center;gap:6px;padding:5px 2px}}

@media (max-height:520px){.cb-act{flex-direction:row;flex-wrap:wrap;justify-content:center;gap:6px 12px;padding:12px 8px 14px;background:linear-gradient(#0c062000,#0c0620 10px)}#cbx button.cb-cta{padding:8px 26px;font-size:15px;border-radius:8px 16px;box-shadow:0 3px 0 #6d0b1a}#cbx .cb-lvs button{min-width:62px;padding:3px 8px;font-size:10px}#cbx button.cb-ghost{padding:7px 10px;font-size:11px}.cb-h h1{font-size:22px}.cb-h p{display:none}}
.cb-modal.cb-deck{justify-content:flex-start;padding:0 12px 20px;background:radial-gradient(800px 400px at 50% -10%,#3a1a7a,#0b0620 70%)!important}
.dk-top{position:sticky;top:0;z-index:6;width:100%;display:flex;flex-direction:column;align-items:center;gap:8px;padding:12px 0 10px;background:linear-gradient(#0b0620 88%,#0b062000)}
.dk-h{display:flex;align-items:center;gap:12px}.dk-h img{height:54px;filter:drop-shadow(0 4px 4px #000a)}.dk-h small{display:block;font:900 10px system-ui;letter-spacing:4px;color:#4af2ff;text-align:left}.dk-h b{font:900 24px system-ui;font-style:italic;letter-spacing:2px}
.dk-top .cb-slots{gap:10px;counter-reset:s}.dk-top .cb-slots .cb-card{width:clamp(62px,8.5vw,96px)}
.cb-slots .cb-card::before{counter-increment:s;content:counter(s);position:absolute;left:50%;bottom:-1px;transform:translateX(-50%);background:#ffd24a;color:#241400;font:900 11px system-ui;padding:0 9px;border-radius:8px 8px 0 0;z-index:2}
#cbx .dk-top .cb-bar2 button{padding:9px 28px;font:900 14px system-ui;letter-spacing:2px;border-radius:10px}
.cb-note:empty{display:none}

/* ---- UI v4: turn order, energy, hand, packs, adventure ---- */
#cbx #cbto{gap:4px;padding:6px 12px;background:linear-gradient(#150a33ee,#0b0620ee);border-bottom:2px solid #4af2ff44;box-shadow:0 4px 14px #0008;scrollbar-width:none}
#cbx #cbto::-webkit-scrollbar{display:none}#cbx #cbto{flex:1 1 0;min-width:0}
#cbx .to-h{font-size:9px;color:#0b0620;background:linear-gradient(#7af7ff,#1ec8ea);padding:3px 8px;border-radius:6px;letter-spacing:2px;box-shadow:0 0 10px #4af2ff88}
#cbx .to-i{padding:3px 10px 3px 4px;border-radius:10px;border:2px solid #5a4cc8;background:linear-gradient(#2a1660,#150a33);box-shadow:0 3px 8px #0007;margin-right:14px}
#cbx .to-i::after{content:'\\203A';position:absolute;right:-13px;top:50%;transform:translateY(-52%);font:900 18px system-ui;color:#ffffff55}
#cbx .to-i:last-of-type::after{display:none}
#cbx .to-i.foe{border-color:#ff5a8a;background:linear-gradient(#4a1236,#1f0a22)}
#cbx .to-i b{display:flex;align-items:center;justify-content:center;width:18px;height:18px;min-width:18px;border-radius:50%;background:linear-gradient(#ffe27a,#ff9f1a);color:#241400;font-size:11px}
#cbx .to-i:first-of-type{border-color:#ffd24a;box-shadow:0 0 14px #ffd24a88,0 3px 8px #0007;animation:cbpulse2 1.4s infinite}
#cbx .to-i:first-of-type::before{content:'NEXT';position:absolute;top:-8px;left:8px;padding:0 5px;border-radius:5px;background:#ffd24a;color:#241400;font:900 8px/12px system-ui;letter-spacing:1px}
#cbx .to-f{width:30px;height:30px;filter:drop-shadow(0 2px 3px #000)}
#cbx .to-c{border-radius:5px;border:1px solid #ffffff44}
.cb-q .qe{border-color:#4af2ffaa;background:linear-gradient(#08254a,#04102a);box-shadow:0 0 14px #4af2ff44,inset 0 0 10px #4af2ff22;min-width:74px}
.cb-q .qe b{font-size:10px;text-shadow:0 0 8px #4af2ff}
.cb-q .cb-en i{width:17px;height:23px;filter:drop-shadow(0 0 6px #4af2ff)}
.cb-q .cb-en{flex-wrap:nowrap}.cb-q .cb-en i{flex:0 0 auto}.cb-q .cb-en i.off{opacity:.7;filter:none;background:linear-gradient(135deg,#46598f,#202a55)}
.cb-q .cb-en em{font:900 13px system-ui;font-style:normal;color:#fff;margin-left:4px;text-shadow:0 0 8px #4af2ff}
.cb-q .cb-en em small{font-size:9px;color:#7fa8c8}
.qc{border-radius:12px;background:linear-gradient(#34196a,#0e0820)}
.qc .qa{box-shadow:inset 0 -14px 12px -8px #0008}
.qempty{border-radius:12px;border-color:#4af2ff33;background:repeating-linear-gradient(45deg,#4af2ff05 0 6px,#4af2ff10 6px 12px)}
.qc.pend{box-shadow:0 0 24px #ffd24a,0 0 8px #ffd24a}
.cb-hand{background:radial-gradient(ellipse 70% 120% at 50% 110%,#4a2aa066,transparent 70%),linear-gradient(#0a051c00,#00000099);border-top:2px solid #7a5cff77;box-shadow:0 -8px 22px #0006}
.cb-hand::before{content:'';position:absolute;left:8%;right:8%;top:-2px;height:2px;background:linear-gradient(90deg,transparent,#4af2ff,#ff7ad9,#ffd24a,transparent)}
.cb-card{border-radius:12px;background:linear-gradient(#2c1668,#0e0820)}
.cb-card:not(.na):not(.q){box-shadow:0 0 12px -2px var(--rar),0 6px 12px #000a}
.cb-card .cs{width:25px;height:25px;font-size:14px;line-height:21px;background:radial-gradient(circle at 35% 30%,#2a4a7a,#06122a);box-shadow:0 0 10px #4af2ff}
.cb-card.q{transform:translateY(-14px) scale(1.04);box-shadow:0 0 22px #6bff7a,0 10px 18px #000a}
.cb-card.na{opacity:.5;filter:grayscale(.75) brightness(.8)}
@media (min-width:700px) and (orientation:landscape) and (min-height:521px){.cb-hand .cb-card{rotate:0deg;translate:0 0}.cb-hand .cb-card:nth-child(1){rotate:-5deg;translate:0 8px}.cb-hand .cb-card:nth-child(2){rotate:-3deg;translate:0 3px}.cb-hand .cb-card:nth-child(3){rotate:-1deg}.cb-hand .cb-card:nth-child(4){rotate:1deg}.cb-hand .cb-card:nth-child(5){rotate:3deg;translate:0 3px}.cb-hand .cb-card:nth-child(6){rotate:5deg;translate:0 8px}.cb-hand .cb-card:hover{rotate:0deg}}
.pk-stage::after{content:'';position:absolute;left:50%;bottom:6px;width:70%;height:22px;margin-left:-35%;border-radius:50%;background:radial-gradient(ellipse,#ffd24a55,transparent 70%);filter:blur(4px)}
.pk-stage .cb-pack{animation:cbfloat 3.2s ease-in-out infinite;filter:drop-shadow(0 0 22px #ffd24a88)}
@keyframes cbfloat{50%{transform:translateY(-10px) rotate(-1.5deg)}}
.pk-rays i{background:repeating-conic-gradient(#ffd24a44 0 5deg,transparent 5deg 15deg)}
.cb-reveal{background:radial-gradient(ellipse at 50% 40%,#2d1566,#06020f 72%)!important}
.cb-reveal::before{content:'';position:absolute;inset:0;pointer-events:none;background:radial-gradient(ellipse at center,transparent 55%,#000a 100%);z-index:1}
.cb-flip{filter:drop-shadow(0 8px 14px #000a)}
.cb-stages::before{width:6px;left:24px;background:#ffffff1a;box-shadow:0 0 0 1px #0006}
.cb-stages::after{content:'';position:absolute;left:24px;top:24px;width:6px;height:calc((100% - 48px) * var(--prog,0));border-radius:3px;background:linear-gradient(#ffe27a,#ff9f1a);box-shadow:0 0 12px #ffb300;z-index:0;pointer-events:none}
.cb-stg{border-radius:14px;border-width:2px;background:linear-gradient(90deg,#2d1663ee,#140a30ee)}
.cb-stg.ok{border-color:#6bff7a55;background:linear-gradient(90deg,#123a2cdd,#0e1a26ee)}
.cb-stg.cur{background:linear-gradient(90deg,#5a3a08ee,#201040ee);box-shadow:0 0 26px #ffd24a77,inset 0 0 18px #ffd24a22;transform:scale(1.015)}
.cb-stg.cur .go{animation:cbgo 1s infinite;box-shadow:0 0 12px #ffd24a}
.cb-stg.boss{background:linear-gradient(90deg,#5a1030ee,#1a0a28ee);box-shadow:0 0 18px #ff5a6455}
.cb-stg.boss .nd{box-shadow:0 0 0 4px #0c0620,0 0 16px #ff5a64}
.cb-stg.lock{opacity:.55;background:repeating-linear-gradient(45deg,#ffffff05 0 8px,#ffffff0c 8px 16px),#120a2a}
.cb-stg .nd{border-width:3px;box-shadow:0 0 0 4px #0c0620,0 0 10px #7a5cff88}
.cb-prog .bar i{background:linear-gradient(90deg,#ffe27a,#ff9f1a);box-shadow:0 0 10px #ffb300}
.cb-card.sig{border-color:#6bffd8;box-shadow:0 0 14px #6bffd8,0 6px 12px #000a}.cb-card .sgb{position:absolute;left:0;right:0;top:34%;text-align:center;font:900 8px system-ui;letter-spacing:1.5px;color:#06281f;background:linear-gradient(90deg,#6bffd8,#bfffee);padding:1px 0;z-index:2}
.cb-card.locked{cursor:default}.cb-card .lk{position:absolute;left:0;right:0;bottom:0;text-align:center;font:900 9px system-ui;letter-spacing:1px;background:#06281fdd;color:#6bffd8;padding:3px 0;z-index:3}
.cb-chaos{width:min(100%,460px);margin:6px auto 10px;padding:12px 14px;border:2px solid #6bff7a88;border-radius:14px;background:linear-gradient(135deg,#0f3a24dd,#3a0f1add);box-shadow:0 0 22px #6bff7a44;text-align:center;display:flex;flex-direction:column;gap:8px;align-items:center}
.cb-chaos .cc-t b{display:block;font:900 17px system-ui;letter-spacing:1.5px;color:#fff;text-shadow:0 0 10px #6bff7a}.cb-chaos .cc-t small{font:700 11px system-ui;color:#c8f0d0}
.cb-chaos .cc-o{display:flex;gap:6px;flex-wrap:wrap;justify-content:center}.cb-chaos .cc-o span{font:900 10px system-ui;padding:3px 8px;border-radius:10px;border:1.5px solid var(--c);color:var(--c)}
.sq .mini img,.cb-tf .mini img{width:19%}.sq .mini img:nth-child(5),.cb-tf .mini img:nth-child(5){border-color:#6bffd8;box-shadow:0 0 6px #6bffd8}
.cb-flip .backc.bk-base,.cb-flip .backc.bk-party{background:center/100% 100% no-repeat;border:0;border-radius:12px}
.cb-flip .backc.bk-base{background-image:url(cards/back-starter.webp)}
.cb-flip .backc.bk-party{background-image:url(cards/back-party.webp)}
.backc .bkc{display:none}
.cb-reveal.party .cb-pk2 .half{background:linear-gradient(145deg,#6a2cff,#ff7ad9 55%,#1fd18a)}
.cb-forge{width:min(100%,460px);margin:6px auto 10px;padding:12px 14px;border:2px solid #ff9f1a88;border-radius:14px;background:linear-gradient(135deg,#3a1f08dd,#1a0a2add);box-shadow:0 0 22px #ff9f1a33;display:flex;flex-direction:column;gap:8px}
.cb-forge .fg-t b{display:block;font:900 17px system-ui;letter-spacing:2px;color:#ffd24a;text-align:center}.cb-forge .fg-t small{display:block;text-align:center;font:700 11px system-ui;color:#e0c8a0}
.cb-forge .fg-r{display:flex;align-items:center;gap:6px;flex-wrap:wrap;justify-content:space-between;border-top:1px solid #ffffff18;padding-top:8px}
.cb-forge .fg-l{font:900 12px system-ui;flex:1 1 150px}.cb-forge .fg-l small{display:block;font:700 10px system-ui;color:#b9a8ee}
.cb-forge button.on{border-color:#ffd24a;color:#ffd24a;box-shadow:0 0 10px #ffd24a66}.cb-forge button{padding:6px 10px;font-size:11px}
.cb-forge .fg-r{flex-wrap:nowrap}.cb-forge .fg-l{flex:1 1 auto}.cb-forge button{white-space:nowrap}#cbx .cb-chaos button.cb-cta{padding:12px 18px;font-size:16px;letter-spacing:1px;white-space:nowrap}

/* Office Party card frame */
@property --pa{syntax:'<angle>';inherits:false;initial-value:0deg}
.cb-card.party{border:0;background:linear-gradient(165deg,#3a1478,#140a30 55%,#0b0620);box-shadow:0 0 16px -2px #ff7ad9,0 0 28px -6px #4af2ff,0 6px 12px #000a;animation:pgl 3.2s ease-in-out infinite alternate}
.cb-card.party .pb{position:absolute;inset:0;border-radius:inherit;padding:4px;pointer-events:none;z-index:6;background:conic-gradient(from var(--pa),#ffe27a,#ff7ad9,#7a5cff,#4af2ff,#7aff9a,#ffe27a);-webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask:linear-gradient(#000 0 0) content-box exclude,linear-gradient(#000 0 0);animation:pspin 4s linear infinite}
.cb-card.party::after{content:'';position:absolute;inset:5px;border-radius:7px;border:1px solid #ffffff88;pointer-events:none;z-index:6}
.cb-card.party .ps{position:absolute;inset:0;pointer-events:none;z-index:7;background:linear-gradient(115deg,transparent 38%,#ffffff2a 47%,#ffffff66 50%,#ffffff2a 53%,transparent 62%) -160% 0/250% 100% no-repeat;mix-blend-mode:screen;animation:pshine 3.4s ease-in-out infinite}
.cb-card.party .pf{position:absolute;inset:0;pointer-events:none;z-index:7;background:radial-gradient(circle,#fff 0 1.6px,transparent 2.4px) 14% 18%/auto no-repeat,radial-gradient(circle,#ffe27a 0 1.6px,transparent 2.4px) 86% 30%/auto no-repeat,radial-gradient(circle,#4af2ff 0 1.6px,transparent 2.4px) 20% 62%/auto no-repeat,radial-gradient(circle,#ff7ad9 0 1.6px,transparent 2.4px) 90% 74%/auto no-repeat,radial-gradient(circle,#fff 0 1.6px,transparent 2.4px) 50% 8%/auto no-repeat;animation:ptw 1.6s ease-in-out infinite alternate}
.cb-card.party .cs{background:linear-gradient(135deg,#ffe27a,#ff7ad9);color:#1a0a30;border-color:#fff}
.cb-card.party .cn{text-shadow:0 0 8px #ff7ad9aa}
@keyframes pspin{to{--pa:360deg}}
@keyframes pshine{0%,20%{background-position:-160% 0}70%,100%{background-position:260% 0}}
@keyframes ptw{from{opacity:.25}to{opacity:1}}
@keyframes pgl{from{filter:brightness(1)}to{filter:brightness(1.12)}}
@media (prefers-reduced-motion:reduce){.cb-card.party,.cb-card.party .pb,.cb-card.party .ps,.cb-card.party .pf{animation:none}}

/* forge: fusion machine */
.cb-forge.fm{flex:0 0 auto;width:min(100%,470px);margin:8px auto 12px;padding:14px;border:2px solid #ffd24a66;border-radius:16px;background:radial-gradient(circle at 50% 58%,#3d1870,#150a2c 72%);box-shadow:0 0 24px #7a5cff44,inset 0 0 30px #0008;position:relative;overflow:hidden;gap:10px}
.fm .fm-t b{display:block;text-align:center;font:900 18px system-ui;letter-spacing:5px;color:#ffd24a;text-shadow:0 0 12px #ffb02088}.fm .fm-t small{display:block;text-align:center;font:700 11px system-ui;color:#c9b8f0;margin-top:2px}
.fm-tabs{display:flex;gap:6px}.fm-tab{flex:1;display:flex;align-items:center;justify-content:center;gap:5px;padding:7px 4px;border:2px solid #ffffff22;border-radius:9px;background:#0007;font:900 9px system-ui;letter-spacing:0;text-transform:uppercase;cursor:pointer}
.fm-tab i{width:14px;height:2px;background:#fff6;position:relative}.fm-tab i::after{content:'';position:absolute;right:-1px;top:-3px;border:4px solid transparent;border-left:6px solid #fff6;border-right:0}
.fm-tab.on{border-color:var(--c);box-shadow:0 0 12px -2px var(--c);background:#1b0e3acc}
.fm-m{display:grid;grid-template-columns:1fr 100px 1fr;align-items:center;gap:4px;margin:6px 0;position:relative;min-height:150px}
.fm-ln{position:absolute;top:50%;height:4px;margin-top:-2px;border-radius:2px;opacity:.18;background:linear-gradient(90deg,transparent,var(--c),transparent) 0 0/36px 100% repeat-x;animation:fmflow 1s linear infinite}
.fm-ln.l{left:22%;width:20%}.fm-ln.r{right:22%;width:20%;--c:var(--t)}.fm-m.ready .fm-ln{opacity:1}
@keyframes fmflow{to{background-position:36px 0}}
.fm-in{display:flex;flex-wrap:wrap;gap:8px;justify-content:center;max-width:132px;margin:0 auto;position:relative;z-index:1}
.fm-sk{width:58px;height:58px;border-radius:50%;border:3px dashed #ffffff3a;display:grid;place-items:center;overflow:hidden;background:#0009;color:#ffffff44;font:900 22px system-ui}
.fm-sk.f{border:3px solid var(--c);box-shadow:0 0 12px var(--c);background:#0b0620}.fm-sk img{width:100%;height:100%;object-fit:cover}
.fm-core{position:relative;width:100px;height:100px;margin:auto;display:grid;place-items:center;z-index:1}
.fm-core i{position:absolute;border-radius:50%}
.fm-core .r1{inset:0;background:conic-gradient(from 0deg,#ffe27a,transparent 30%,#ff7ad9 50%,transparent 80%,#4af2ff);-webkit-mask:radial-gradient(circle,transparent 60%,#000 62%);mask:radial-gradient(circle,transparent 60%,#000 62%);animation:fmspin 3s linear infinite;opacity:.55}
.fm-core .r2{inset:9px;border:2px dashed #ffffff55;animation:fmspin 7s linear infinite reverse}
.fm-core .gem{inset:22px;background:radial-gradient(circle at 35% 30%,#fff 0,var(--t) 38%,#150a2c 100%);box-shadow:0 0 16px var(--t);opacity:.55}
.fm-m.ready .fm-core .gem{opacity:1;animation:fmpulse 1.2s ease-in-out infinite alternate}.fm-m.ready .fm-core .r1{opacity:1}
.fm-core span{position:relative;font:900 22px system-ui;color:#fff;text-shadow:0 2px 6px #000}.fm-core small{font-size:12px;opacity:.8}
@keyframes fmspin{to{transform:rotate(360deg)}}@keyframes fmpulse{to{transform:scale(1.14);box-shadow:0 0 30px var(--t)}}
.fm-o{display:flex;flex-direction:column;align-items:center;gap:5px;position:relative;z-index:1}.fm-o small{font:900 10px system-ui;letter-spacing:2px}
.fm-out{width:72px;aspect-ratio:.714;border-radius:9px;border:3px solid var(--t);display:grid;place-items:center;background:#0b0620 center/cover no-repeat;box-shadow:0 0 8px -2px var(--t);filter:grayscale(.7) brightness(.6)}
.fm-out.base{background-image:url(cards/back-starter.webp)}.fm-out.party{background-image:url(cards/back-party.webp)}
.fm-out b{font:900 30px system-ui;color:#fff;text-shadow:0 0 12px var(--t),0 2px 4px #000}
.fm-m.ready .fm-out{filter:none;box-shadow:0 0 22px var(--t);animation:fmbob 1.6s ease-in-out infinite alternate}@keyframes fmbob{to{transform:translateY(-5px)}}
.fm-pool{display:flex;gap:6px;justify-content:center}.fm-pool button{flex:1;padding:7px 8px;border:2px solid #ffffff22;border-radius:9px;background:#0007;font:900 11px system-ui;cursor:pointer;color:#c9b8f0}
.fm-pool button.on{border-color:#ffd24a;color:#ffd24a;box-shadow:0 0 10px #ffd24a55}
.fm-go{width:100%}.fm-flash{position:absolute;inset:0;background:#fff;opacity:0;pointer-events:none;z-index:5}
.fm.run .fm-sk.f{animation:fmin .8s ease-in forwards}.fm.run .fm-core .r1{animation-duration:.5s}.fm.run .fm-core .gem{animation:fmcharge 1s ease-in forwards}.fm.run .fm-flash{animation:fmfl 1s ease-in forwards}
@keyframes fmin{to{transform:translate(95px,0) scale(.15);opacity:0}}@keyframes fmcharge{to{transform:scale(2);box-shadow:0 0 60px var(--t)}}@keyframes fmfl{0%,70%{opacity:0}100%{opacity:.9}}
@media (prefers-reduced-motion:reduce){.fm *{animation:none!important}}

/* FIT: every tab fits one screen, long lists use pages */
#cbx .cb-setup{overflow:hidden!important;padding:8px 10px!important;gap:8px!important;align-items:stretch!important}
#cbx .cb-setup>.cb-h{display:none}
#cbx .cb-setup>.cb-note{flex:0 0 auto;align-self:center;padding:3px 12px;font-size:11px}
#cbx .pg{flex:1 1 auto;min-height:0;display:flex;flex-direction:column;gap:6px;width:100%;max-width:1100px;margin:0 auto}
#cbx .pg-v{flex:1 1 auto;min-height:0;display:grid;justify-content:center;align-content:center;overflow:hidden;position:relative}
#cbx .pg-v.flow{display:flex;flex-wrap:wrap;gap:8px;align-content:flex-start;justify-content:center;align-items:stretch}
#cbx .pg-v.wk-kws{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));align-content:start;width:100%}
#cbx .pg-v.wk-cls{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));align-content:start;width:100%}
#cbx .pg-v.wk-rules{display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));align-content:start;width:100%}
#cbx .pg-v.wk-mix{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));align-content:start;width:100%}
#cbx .pg-v>.cb-card,#cbx .pg-v>.wk-tile{width:var(--cw)!important;height:var(--ch)!important;aspect-ratio:auto!important;min-width:0}
#cbx .pg-v>.wk-tile .cb-card{width:100%!important;height:100%!important;aspect-ratio:auto!important}
#cbx .pg-v>.cb-g{width:var(--cw);height:var(--ch)}
#cbx .pg-v.rows>*{height:var(--ch);min-height:0;overflow:hidden}
#cbx .pg-b{flex:0 0 auto;display:flex;align-items:center;justify-content:center;gap:14px;height:30px}
#cbx .pg-b button{width:46px;height:28px;padding:0;border-radius:8px;border:2px solid #7a5cff99;background:#1a0e3acc;color:#fff;font:900 18px/1 system-ui;cursor:pointer}
#cbx .pg-b button:disabled{opacity:.3;cursor:default}
#cbx .pg-b span{font:900 12px system-ui;letter-spacing:1px;color:#c9b8f0;min-width:80px;text-align:center}
#cbx .cb-subt{flex:0 0 auto;display:flex;gap:6px;justify-content:center;flex-wrap:wrap}
#cbx .cb-subt button{padding:6px 16px;border-radius:9px;border:2px solid #ffffff22;background:#0007;color:#c9b8f0;font:900 12px system-ui;letter-spacing:1px;text-transform:uppercase;cursor:pointer}
#cbx .cb-subt button.on{border-color:#ffd24a;color:#ffd24a;box-shadow:0 0 10px #ffd24a55}
#cbx .cb-subc{flex:1 1 auto;min-height:0;display:flex;flex-direction:column;gap:8px;width:100%;max-width:1100px;margin:0 auto;align-items:stretch}
#cbx .cb-filters.cmp{display:flex;gap:8px;flex-wrap:wrap;justify-content:center;flex:0 0 auto;align-items:center;margin:0}
#cbx .cb-sel{display:flex;align-items:center;gap:5px;font:800 10px system-ui;letter-spacing:1px;color:#b9a8ee;text-transform:uppercase}
#cbx .cb-sel select{background:#150a2e;color:#fff;border:1.5px solid #7a5cff88;border-radius:8px;padding:5px 6px;font:700 12px system-ui;max-width:110px}
#cbx .cb-filters.cmp .wk-search{width:200px;padding:6px 10px 6px 34px;background-position:10px center;background-size:16px;font-size:12px;border-radius:16px}
#cbx .cb-col.cmp{flex:0 0 auto;display:flex;flex-wrap:wrap;gap:10px;align-items:center;justify-content:center}
#cbx .cb-col.cmp .cb-sub{margin:0;font:800 12px system-ui}#cbx .cb-col.cmp .cb-rch{margin:0}
#cbx .cb-modal.cb-deck{overflow:hidden;padding:8px 10px;gap:6px;justify-content:flex-start}
#cbx .cb-deck .dk-top{flex:0 0 auto}#cbx .cb-deck .cb-slots .cb-card{width:clamp(60px,9vw,96px)}
/* battle: squad left, roster right on wide screens */
#cbx .cb-setup.bt{display:flex!important;flex-direction:column}
#cbx .cb-setup.bt .cb-pan{flex:1 1 auto;min-height:0;display:flex;flex-direction:column;width:100%;padding:8px;gap:6px}
#cbx .cb-setup.bt .cb-pan h3{margin:0;font-size:12px}#cbx .cb-setup.bt .cb-flt{margin:0;flex:0 0 auto}
#cbx .cb-setup.bt .cb-team{flex:0 0 auto}
#cbx .cb-setup.bt .cb-act,#cbx .cb-setup .cb-act{position:static;width:100%;margin:0;padding:0;background:none;flex:0 0 auto}
@media (min-width:700px) and (orientation:landscape){#cbx .cb-setup.bt{display:grid!important;grid-template-columns:minmax(0,5fr) minmax(0,6fr);grid-template-rows:minmax(0,1fr) auto;grid-template-areas:"team roster" "act roster";gap:10px 14px}
 #cbx .cb-setup.bt .cb-team{grid-area:team;align-self:center}#cbx .cb-setup.bt .cb-pan{grid-area:roster}#cbx .cb-setup.bt .cb-act{grid-area:act}#cbx .cb-setup.bt>.cb-note{grid-column:1/-1}}
/* packs */
#cbx .pkrow{flex:1 1 auto;min-height:0;display:flex;gap:12px;justify-content:center;align-items:stretch}
#cbx .pkc{flex:1 1 0;min-width:0;max-width:430px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;padding:10px;border:2px solid #ffd24a55;border-radius:14px;background:linear-gradient(160deg,#2a1356cc,#0f0826ee);box-shadow:0 0 18px #ffd24a22}
#cbx .pkc.party{border-color:#ff7ad999;box-shadow:0 0 18px #ff7ad933}
#cbx .pkc .cb-pack{width:min(24vh,120px);flex:0 0 auto;animation:none}
#cbx .pkc .cb-pack.party{background:linear-gradient(145deg,#a040ff,#22e0d0)}
#cbx .pkt{display:flex;flex-direction:column;align-items:center;gap:6px;text-align:center;min-height:0}#cbx .pkt b{font:900 15px system-ui;letter-spacing:2px;color:#ffd24a}#cbx .pkt small{font:700 11px system-ui;color:#c9b8f0}
#cbx .pkt .cc-o{display:flex;gap:5px;flex-wrap:wrap;justify-content:center}#cbx .pkt .cc-o span{font:800 10px system-ui;padding:2px 7px;border-radius:10px;border:1px solid var(--c);color:var(--c)}
#cbx .pkt button.cb-cta{padding:10px 16px;font-size:14px;white-space:nowrap}
#cbx .earn1{flex:0 0 auto;text-align:center;font:700 11px system-ui;color:#b9a8ee}
#cbx .cb-forge.fm{margin:0 auto;width:min(100%,520px)}
/* adventure */
#cbx .pg-v.rows>.cb-stg{padding:4px 10px 4px 6px;gap:8px}
#cbx .cb-subc .cb-prog{flex:0 0 auto;margin:0}
#cbx .dg{margin:0 auto}
/* wiki */
#cbx .wk-sub{flex:0 0 auto}
/* short screens (phone landscape) */
@media (max-height:520px){#cbx .pkc .cb-pack{width:70px}#cbx .pkt small{display:none}#cbx .pkt b{font-size:12px}#cbx .pkc{gap:4px;padding:6px}#cbx .pkt button.cb-cta{padding:6px 12px;font-size:12px}
 #cbx .cb-forge.fm{padding:8px;gap:6px}#cbx .fm .fm-t small{display:none}#cbx .fm-m{min-height:96px;margin:0}#cbx .fm-sk{width:40px;height:40px}#cbx .fm-in{max-width:100px;gap:5px}#cbx .fm-core{width:76px;height:76px}#cbx .fm-core .gem{inset:16px}#cbx .fm-out{width:50px}#cbx .fm-m{grid-template-columns:1fr 80px 1fr}#cbx .fm-go{padding:6px;font-size:13px}#cbx .fm-tab{padding:4px 2px}#cbx .fm-pool button{padding:4px}
 #cbx .dg .dsub{display:none}#cbx .cb-subt button{padding:4px 12px}#cbx .cb-setup{padding:4px 8px!important;gap:5px!important}}

@media (max-width:700px){#cbx .pkrow{flex-direction:column}#cbx .pkc{flex-direction:row;max-width:none;gap:12px;justify-content:flex-start}#cbx .pkc .cb-pack{width:min(20vw,84px)}#cbx .pkt{align-items:flex-start;text-align:left;flex:1;min-width:0}#cbx .pkt button.cb-cta{max-width:100%;white-space:normal;font-size:12px;padding:8px 10px}#cbx .pkt .cc-o{justify-content:flex-start}}
@media (max-height:520px){#cbx .pkrow{flex-direction:row}#cbx .pkc{flex-direction:row;justify-content:flex-start;gap:8px}#cbx .pkc .cb-pack{width:54px;height:auto;aspect-ratio:.7;flex:0 0 auto}#cbx .pkc .cb-pack .pk b{font-size:22px}#cbx .pkc .cb-pack .pk small{display:none}#cbx .pkt{align-items:flex-start;text-align:left}#cbx .pkt .cc-o{justify-content:flex-start}
 #cbx .rkp>.rk{margin:0 auto;zoom:.62}#cbx .rkp>div:not(.rk):not(.cb-team):not(.cb-act){display:none}#cbx .rkp>.cb-team .sq{padding:6px 4px 4px}#cbx .rkp>.cb-team .sq .mini{display:none}#cbx .rkp>.cb-team .sq .spr{max-height:64px}}

@media (max-height:520px) and (orientation:landscape){#cbx .cb-modal.cb-deck{display:grid;grid-template-columns:minmax(0,5fr) minmax(0,7fr);grid-template-rows:auto minmax(0,1fr);gap:6px 12px;align-items:stretch}
 #cbx .cb-deck .dk-top{grid-row:1/3;grid-column:1;align-self:center}#cbx .cb-deck>.cb-filters{grid-column:2;grid-row:1}#cbx .cb-deck>.pg{grid-column:2;grid-row:2}#cbx .cb-deck .dk-top{padding:0;min-width:0}#cbx .cb-deck .dk-top .cb-slots{gap:4px}#cbx .cb-deck .cb-slots .cb-card{width:clamp(40px,5.6vw,58px)}#cbx .cb-deck .cb-modal,#cbx .cb-modal.cb-deck{padding:8px 10px}}

/* HUB SHELL: sidebar + content, scroll only inside lists */
#cbx.hub .pg-b{display:none!important}
#cbx.hub .pg,#cbx.hub .cb-subc{max-width:none}
#cbx.hub .pg-v.scr{overflow-y:auto;overflow-x:hidden;align-content:start;scrollbar-width:thin;scrollbar-color:#7a5cff #0000;padding:6px 4px}
#cbx.hub .pg-v.sc{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:14px 10px;justify-items:center}
#cbx.hub .pg-v.sc>.cb-card,#cbx.hub .pg-v.sc>.wk-tile{width:136px!important;height:194px!important;aspect-ratio:auto!important;zoom:1.12}
#cbx.hub .pg-v.sc>.wk-tile .cb-card{width:100%!important;height:100%!important}
#cbx.hub .pg-v.sc>.cb-g{width:100%!important;height:84px!important;aspect-ratio:auto!important;max-width:96px;content-visibility:visible}#cbx.hub .pg-v.sc:has(>.cb-g){grid-auto-rows:84px}#cbx.hub .pg-v.sc>.cb-g img{width:100%;height:100%;object-fit:contain}
#cbx.hub .pg-v.sc:has(>.cb-g){grid-template-columns:repeat(auto-fill,minmax(74px,1fr));gap:8px}
#cbx.hub .pg-v.rows{display:flex;flex-direction:column;gap:8px;max-width:1000px;width:100%;margin:0 auto}
#cbx.hub .pg-v.rows>*{flex:0 0 auto}
#cbx.hub .pg-v.flow.scr{display:grid}
#cbx.hub .cb-sel{font-size:12px}#cbx.hub .cb-sel select{font-size:14px;padding:7px 8px;max-width:150px}
#cbx.hub .cb-subt button{font-size:13px;padding:8px 18px}
#cbx.hub .cb-col.cmp .cb-sub{font-size:14px}
#cbx.hub .cb-filters.cmp .wk-search{font-size:14px;width:240px;padding:8px 12px 8px 36px}
@media (min-width:900px),(min-width:700px) and (orientation:landscape){
 #cbx.hub{display:grid!important;grid-template-columns:clamp(170px,16vw,230px) minmax(0,1fr);grid-template-rows:auto minmax(0,1fr)}
 #cbx.hub>.cb-top{grid-column:1/-1;grid-row:1}
 #cbx.hub>.cb-nav{grid-column:1;grid-row:2;flex-direction:column;justify-content:flex-start;gap:6px;padding:14px 10px;border-right:2px solid #7a5cff44;background:linear-gradient(#130a2e,#0a0518);overflow-y:auto}
 #cbx.hub>.cb-setup{grid-column:2;grid-row:2;padding:14px 22px!important;gap:12px!important}
 #cbx.hub .cb-nav button{clip-path:none;border-radius:12px;padding:13px 16px;font-size:14px;letter-spacing:1.5px;justify-content:flex-start;gap:14px;background:#ffffff08;border:1px solid #ffffff12;width:100%}
 #cbx.hub .cb-nav button svg{width:24px;height:24px}
 #cbx.hub .cb-nav button.on{background:linear-gradient(90deg,#ffe27a,#ff9f1a);border-color:#ffd24a;color:#2a1400;box-shadow:0 0 16px #ffb02e66}
 /* packs: two equal big panels */
 #cbx.hub .pkrow{gap:22px;align-items:stretch}
 #cbx.hub .pkc{max-width:none;flex:1 1 0;gap:16px;padding:22px}
 #cbx.hub .pkc .cb-pack{width:min(30vh,190px)}
 #cbx.hub .pkt b{font-size:22px}#cbx.hub .pkt small{font-size:13px}#cbx.hub .pkt .cc-o span{font-size:12px;padding:3px 9px}
 #cbx.hub .pkt button.cb-cta{font-size:18px;padding:14px 26px}
 #cbx.hub .earn1{font-size:13px}
 #cbx.hub .cb-forge.fm{width:min(100%,720px)}
 /* battle */
 #cbx.hub .cb-setup.bt{grid-template-columns:minmax(360px,5fr) minmax(0,7fr)}
 #cbx.hub .cb-lvs button{font-size:14px;padding:10px 18px}#cbx.hub .cb-lvs small{font-size:12px}
 #cbx.hub .cb-cta{font-size:20px;padding:14px 30px}
 #cbx.hub .cb-setup.bt .cb-pan h3{font-size:14px}#cbx.hub .cb-flt button{font-size:13px;padding:6px 14px}
 /* ranked play */
 #cbx.hub .rkp{display:grid;grid-template-columns:minmax(0,4fr) minmax(0,6fr);grid-template-areas:"rk team" "tip team" "act act";align-items:center;gap:12px 28px}
 #cbx.hub .rkp>.rk{grid-area:rk;zoom:1}#cbx.hub .rkp>.cb-team{grid-area:team}#cbx.hub .rkp>.cb-act{grid-area:act;max-width:420px;margin:0 auto}
 #cbx.hub .rkp>div:not(.rk):not(.cb-team):not(.cb-act){grid-area:tip;font-size:13px}
}
@media (max-height:520px) and (orientation:landscape) and (min-width:700px){
 #cbx.hub{grid-template-columns:76px minmax(0,1fr)}
 #cbx.hub>.cb-nav{padding:6px 5px;gap:4px}
 #cbx.hub .cb-nav button{flex-direction:column;gap:3px;padding:7px 2px;font-size:10px;letter-spacing:.3px;justify-content:center;text-align:center}
 #cbx.hub .cb-nav button svg{width:22px;height:22px}
 #cbx.hub>.cb-setup{padding:8px 12px!important;gap:8px!important}
 #cbx.hub .pg-v.sc>.cb-card,#cbx.hub .pg-v.sc>.wk-tile{zoom:1}
 #cbx.hub .pkc .cb-pack{width:60px}#cbx.hub .pkt b{font-size:15px}#cbx.hub .pkt small{display:block;font-size:11px}#cbx.hub .pkt button.cb-cta{font-size:14px;padding:8px 14px}
 #cbx.hub .rkp{zoom:.8}
 #cbx.hub .pkc{padding:10px;gap:8px}#cbx.hub .pkc .cb-pack{width:46px}#cbx.hub .pkt button.cb-cta{font-size:12px;padding:8px 10px;white-space:normal}#cbx.hub .pkt .cc-o span{font-size:10px;padding:2px 6px}
}

/* ===== V2 MODERN SKIN (hub) ===== */
#cbx.hub{background:#0a0a14;font-family:Inter,system-ui,-apple-system,"Segoe UI",sans-serif}
#cbx.hub::before{content:"";position:absolute;inset:0;pointer-events:none;background:radial-gradient(640px 520px at 6% -8%,#6d4bff59,transparent 70%),radial-gradient(640px 520px at 96% 98%,#ff3d8b38,transparent 70%)}
#cbx.hub .cb-snow{opacity:.18}
#cbx.hub>.cb-top{background:none;border:0;padding:16px 26px 6px;box-shadow:none}
#cbx.hub .cb-logo small{color:#9b86ff;letter-spacing:3px;font-size:10px;font-weight:800}
#cbx.hub .cb-logo b{font-style:normal;text-transform:none;letter-spacing:0;font-size:24px;font-weight:800;background:none;-webkit-text-fill-color:#fff;color:#fff}
#cbx.hub .cb-coin{background:#ffffff12;border:1px solid #ffffff1f;color:#fff;border-radius:22px;padding:7px 16px;font-size:16px;font-weight:700}
#cbx.hub .cb-top .x,#cbx.hub .cb-top .cb-help{background:none;border:1px solid #ff7a9c80;color:#ff7a9c;border-radius:22px;padding:8px 18px;font:600 14px Inter,system-ui,sans-serif;box-shadow:none}
#cbx.hub .cb-top .cb-help{border-color:#ffffff30;color:#cfc8ee;padding:8px 13px}
#cbx.hub>.cb-nav{margin:6px 0 16px 24px;border:1px solid #ffffff1a;border-radius:24px;background:#ffffff0b;backdrop-filter:blur(14px);padding:14px 12px}
#cbx.hub .cb-nav button{background:none!important;border:0!important;border-radius:14px;color:#b5addb;font:500 16px Inter,system-ui,sans-serif;text-transform:none;letter-spacing:0;padding:14px 16px;box-shadow:none}
#cbx.hub .cb-nav button:hover{background:#ffffff10!important;color:#fff;filter:none}
#cbx.hub .cb-nav button.on{background:linear-gradient(90deg,#7c5cff,#ff4d8d)!important;color:#fff;font-weight:700;box-shadow:0 8px 24px #7c5cff55}
#cbx.hub>.cb-setup{background:none;margin:0 20px 16px 0}
#cbx.hub .cb-pan{border:1px solid #ffffff1a;border-radius:24px;background:#ffffff0a;backdrop-filter:blur(10px)}
#cbx.hub .cb-pan h3{color:#fff;font:700 18px Inter,system-ui,sans-serif;letter-spacing:0;text-transform:none}
#cbx.hub .sq{border-radius:20px;border:1px solid #ffffff1f;background:#ffffff0b;box-shadow:0 0 0 1px color-mix(in srgb,var(--c) 45%,transparent),0 10px 26px #0006}
#cbx.hub .sq .cl{font:700 11px Inter,system-ui,sans-serif;letter-spacing:1.5px}
#cbx.hub .cb-g{border-radius:14px;border:1px solid #ffffff1a;background:#ffffff0a}
#cbx.hub .cb-g.on{border:2px solid #ffd84d;box-shadow:0 0 14px #ffd84d66}
#cbx.hub .cb-flt button,#cbx.hub .cb-subt button{border-radius:22px;border:1px solid #ffffff1a;background:#ffffff0d;color:#b5addb;font:600 13px Inter,system-ui,sans-serif;letter-spacing:0;text-transform:none;box-shadow:none;padding:8px 18px}
#cbx.hub .cb-flt button.on,#cbx.hub .cb-subt button.on{background:#ffffff26;color:#fff;border-color:#ffffff40;box-shadow:none}
#cbx.hub .cb-lvs{background:#ffffff0b;border:1px solid #ffffff1a;border-radius:16px;padding:4px;gap:4px}
#cbx.hub .cb-lvs button{flex:1;border:0;border-radius:12px;background:none;color:#b5addb;box-shadow:none;font:700 14px Inter,system-ui,sans-serif}
#cbx.hub .cb-lvs button.on{background:linear-gradient(90deg,#7c5cff,#ff4d8d);color:#fff}
#cbx.hub .cb-cta{background:linear-gradient(90deg,#ff4d8d,#ff8a3d);border:0;border-radius:20px;color:#fff;font:800 22px Inter,system-ui,sans-serif;letter-spacing:2px;box-shadow:0 12px 32px #ff4d8d55;text-transform:uppercase}
#cbx.hub .cb-ghost{border-radius:22px;border:1px solid #ffffff24;background:#ffffff0f;color:#e6e0ff;font:600 14px Inter,system-ui,sans-serif;box-shadow:none}
#cbx.hub .cb-rch div{border-radius:16px;border-width:1px;background:color-mix(in srgb,var(--c) 12%,transparent);font-family:Inter,system-ui,sans-serif}
#cbx.hub .cb-sel select{background:#ffffff10;border:1px solid #ffffff24;border-radius:22px;color:#fff;padding:8px 14px}
#cbx.hub .pkc{border:1px solid #ffffff1a;border-radius:28px;background:#ffffff0a;box-shadow:none;position:relative;overflow:hidden}
#cbx.hub .pkc::before{content:"";position:absolute;width:320px;height:320px;border-radius:50%;background:#ffb02e;opacity:.14;filter:blur(90px);top:8%;left:50%;transform:translateX(-50%)}
#cbx.hub .pkc.party::before{background:#b07cff}
#cbx.hub .pkc>*{position:relative}
#cbx.hub .pkt b{font:800 26px Inter,system-ui,sans-serif;color:#fff;letter-spacing:0}
#cbx.hub .pkt small{color:#a79fd0;font-family:Inter,system-ui,sans-serif}
#cbx.hub .pkt .cc-o span{border:0;background:color-mix(in srgb,var(--c) 16%,transparent);font-weight:700}
#cbx.hub .pkt button.cb-cta{background:linear-gradient(90deg,#ffb02e,#ff4d8d);color:#1a0b2e;font-size:18px;letter-spacing:1px;box-shadow:0 10px 26px #ff4d8d44;border-radius:18px}
#cbx.hub .pkc.party .pkt button.cb-cta{background:linear-gradient(90deg,#b07cff,#22e0d0)}
#cbx.hub .pkc .cb-pack{border-radius:20px;border:2px solid #ffffff59;box-shadow:0 18px 40px #0008}
#cbx.hub .earn1{color:#8f87bc}
#cbx.hub .cb-forge.fm,#cbx.hub .dg,#cbx.hub .cb-prog{border-radius:24px;border:1px solid #ffffff1a;background:#ffffff0a}
#cbx.hub .cb-stg{border-radius:16px;border:1px solid #ffffff1a;background:#ffffff0b}
#cbx.hub .wk-tile .cb-card,#cbx.hub .pg-v.sc>.cb-card{border-radius:16px}
#cbx.hub .cb-modal{border-radius:24px;border:1px solid #ffffff22;background:#12102a}
@media (min-width:900px),(min-width:700px) and (orientation:landscape){#cbx.hub{grid-template-columns:clamp(190px,16vw,240px) minmax(0,1fr)}#cbx.hub>.cb-nav{align-self:stretch;margin-bottom:16px}}
#cbx.hub .cb-setup.bt .cb-team{gap:12px;width:100%}#cbx.hub .cb-setup.bt .sq{flex:1 1 0;max-width:none}#cbx.hub .cb-setup.bt .sq .spr{max-height:min(28vh,230px);width:auto}
@media (max-width:700px){#cbx.hub>.cb-nav{margin:0;border-radius:0;border-width:1px 0 0;padding:6px}#cbx.hub .cb-nav button{padding:6px 2px;font-size:10px}}
@media (max-height:520px) and (orientation:landscape) and (min-width:700px){#cbx.hub>.cb-nav{margin:4px 0 8px 8px;padding:6px 4px}#cbx.hub .cb-nav button{padding:7px 2px;font-size:10px}#cbx.hub>.cb-top{padding:6px 14px 2px}#cbx.hub .cb-logo b{font-size:18px}#cbx.hub>.cb-setup{margin:0 8px 8px 0}}

#cbx .cb-sets h5,.cb-sets h5{margin:10px 0 2px;font:800 12px Inter,system-ui,sans-serif;letter-spacing:1.5px;text-transform:uppercase;color:#9b86ff}
.cb-sets .bd{display:grid;grid-template-columns:auto 1fr auto auto;gap:10px;align-items:center;padding:8px 10px;border-radius:12px;background:#ffffff0a;border:1px solid color-mix(in srgb,var(--c) 55%,transparent)}
.cb-sets .bd.in{background:#7c5cff22;border-color:#7c5cff}.cb-sets .bd.na{opacity:.5}
.cb-sets .bd>div{text-align:left;min-width:0}.cb-sets .bd i{width:26px;height:26px;border-radius:50%;background:#7c5cff;color:#fff;font:800 13px Inter,system-ui,sans-serif;display:flex;align-items:center;justify-content:center;font-style:normal}
.cb-sets .bd b{display:block;font:700 14px Inter,system-ui,sans-serif;color:#fff}.cb-sets .bd small{display:block;font:500 12px Inter,system-ui,sans-serif;color:#b5addb;line-height:1.3}
.cb-sets .bd em{font:800 14px Inter,system-ui,sans-serif;color:#6bff9a;font-style:normal}
.cb-sets .bd button,.cb-sets .go{padding:7px 14px;border-radius:10px;border:1px solid #ffffff2a;background:#ffffff12;color:#fff;font:700 12px Inter,system-ui,sans-serif;cursor:pointer}
.cb-sets .go{background:linear-gradient(90deg,#7c5cff,#ff4d8d);border:0;padding:12px;font-size:14px;margin-top:4px}
.cb-sets .why{display:flex;flex-direction:column;gap:4px;padding:10px 12px;border-radius:12px;background:#6bff9a14;border:1px solid #6bff9a44}.cb-sets .why b{font:800 12px Inter,system-ui,sans-serif;letter-spacing:1.5px;text-transform:uppercase;color:#6bff9a}.cb-sets .why span{font:500 13px Inter,system-ui,sans-serif;color:#e6e0ff;text-align:left}
#cbx .cb-setb{background:#ffffff14;border:1px solid #ffffff30;color:#fff;border-radius:12px;padding:9px 16px;font:700 14px Inter,system-ui,sans-serif;cursor:pointer}
.cb-sets{position:fixed;inset:0;z-index:100000;background:#000b;display:flex;align-items:center;justify-content:center;padding:12px}
.cb-sets>div{width:min(100%,560px);max-height:100%;overflow:auto;background:#14102c;border:1px solid #ffffff26;border-radius:22px;padding:18px;display:flex;flex-direction:column;gap:8px;box-shadow:0 24px 60px #000}
.cb-sets h4{margin:0;font:800 18px Inter,system-ui,sans-serif;color:#fff}.cb-sets p{margin:0 0 4px;font:500 13px Inter,system-ui,sans-serif;color:#a79fd0}
.cb-sets .ss{display:grid;grid-template-columns:auto 1fr;gap:4px 12px;align-items:center;padding:10px 12px;border-radius:14px;background:#ffffff0a;border:1px solid #ffffff14}
.cb-sets .ss.full{border-color:#7c5cff80;background:#7c5cff14}.cb-sets .ss b{font:800 14px Inter,system-ui,sans-serif;color:#fff}
.cb-sets .ss span{font:500 12px Inter,system-ui,sans-serif;color:#b5addb;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.cb-sets .sb{grid-column:1/-1;display:flex;gap:6px;flex-wrap:wrap}.cb-sets .sb button{padding:7px 14px;border-radius:10px;border:1px solid #ffffff2a;background:#ffffff12;color:#fff;font:700 12px Inter,system-ui,sans-serif;cursor:pointer}
.cb-sets .sb button.d{color:#ff7a9c;border-color:#ff7a9c55}
#cbx.hub .cb-setup.rkpage{display:flex!important;flex-direction:column}
#cbx.hub .rkpage .rkp{flex:0 0 auto}
#cbx.hub .rklists{flex:1 1 0;min-height:180px;display:grid;grid-template-columns:1fr 1fr;gap:14px}
#cbx.hub .rkl{display:flex;flex-direction:column;min-height:0;border:1px solid #ffffff1a;border-radius:20px;background:#ffffff0a;padding:12px 14px}
#cbx.hub .rkl h4{margin:0 0 8px;font:700 16px Inter,system-ui,sans-serif;color:#fff}
#cbx.hub .rkl .pg{flex:1;min-height:0}
@media (max-width:700px),(max-height:520px){#cbx.hub .cb-setup.rkpage{overflow-y:auto!important;justify-content:flex-start}#cbx.hub .rklists{flex:0 0 auto;grid-template-columns:1fr}#cbx.hub .rkl{height:240px}}
#cbx .cd-i{position:absolute;right:4px;top:28px;width:22px;height:22px;border-radius:50%;border:1px solid #ffffff80;background:#000a;color:#fff;font:800 13px Inter,system-ui,sans-serif;font-style:italic;padding:0;cursor:pointer;z-index:3;display:flex;align-items:center;justify-content:center}#cbx .cd-i:hover{background:#7c5cff}
.cb-login{display:flex;align-items:center;justify-content:center;background:rgba(5,8,20,.82);z-index:99}
.cb-login .lgbox{width:min(92vw,380px);background:linear-gradient(160deg,#162044,#0c1228);border:1px solid #3a4a8a;border-radius:16px;padding:16px;text-align:center;box-shadow:0 20px 60px #000a}
.cb-login small{color:#8fa0d8;letter-spacing:.14em;font-size:11px}.cb-login h2{margin:4px 0 10px;font-size:20px}
.cb-login .lgcard{height:285px;display:flex;align-items:center;justify-content:center;cursor:pointer}
.cb-login .lgback{width:132px;height:184px;border-radius:12px;border:2px solid #5d74c9;background:repeating-linear-gradient(45deg,#1a2a5e,#1a2a5e 10px,#223575 10px,#223575 20px);display:flex;align-items:center;justify-content:center;font-size:54px;color:#9db2ff;animation:lgp 1.4s ease-in-out infinite}
@keyframes lgp{50%{transform:translateY(-6px);box-shadow:0 0 30px #5d74c9}}
.cb-login .lgcard>.cb-card{zoom:1.25}.cb-login .lgcard.flip>*{animation:lgf .6s ease}@keyframes lgf{from{transform:rotateY(90deg) scale(.7);opacity:0}}
.cb-login .lgcard.r-Legendary{filter:drop-shadow(0 0 22px #ffd24a)}.cb-login .lgcard.r-Epic{filter:drop-shadow(0 0 16px #c05bff)}.cb-login .lgcard.r-Rare{filter:drop-shadow(0 0 12px #4a9bff)}
.cb-login .lgmsg{min-height:22px;color:#cfd8ff;margin:4px 0 10px}
.cb-login .lgst{border-top:1px solid #2a3768;padding-top:10px;margin-bottom:10px}.cb-login .lgst b{font-size:13px}
.cb-login .lgd{display:flex;gap:5px;justify-content:center;margin:8px 0}
.cb-login .lgd i{font-style:normal;width:32px;height:32px;border-radius:8px;border:1px solid #3a4a8a;display:flex;align-items:center;justify-content:center;font-size:12px;color:#8fa0d8}
.cb-login .lgd i.on{background:#2fbf6a;border-color:#6bff9a;color:#04210f}.cb-login .lgd i.pk{width:44px;border-color:#ffd24a;color:#ffd24a;font-size:10px}
.cb-login .lgst span{font-size:11px;color:#8fa0d8}
.pkc.free{border-color:#ffd24a}
@media (max-height:520px){.cb-login .lgbox{max-height:96vh;overflow:auto;padding:10px}.cb-login .lgcard{height:150px}.cb-login .lgcard>.cb-card{zoom:.8}.cb-login .lgback{width:96px;height:134px;font-size:38px}.cb-login h2{margin:0 0 4px;font-size:16px}}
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
    const e = el('div', 'cb-card ' + (card.rarity === 'Common' || card.rarity === 'Rare' ? '' : 'rh ') + (extraCls || '')); e.style.setProperty('--rar', RAR[card.rarity]); e.style.setProperty('--cls', CLS[card.cls]);
    const n = String(card.id).padStart(3, '0');
    e.innerHTML = `<div class="art"><img src="cards/${n}.webp" alt="" onerror="this.style.display='none'"></div><div class="cs">${card.cost}</div><div class="cl"></div><div class="cn">${card.name}</div><div class="ct">${card.text}</div><div class="ck">${card.cls.toUpperCase()} · ${card.cat.toUpperCase()}</div>`;
    if (card.id >= 201 && card.id <= 250) { e.classList.add('party'); e.insertAdjacentHTML('beforeend', '<i class="pb"></i><i class="ps"></i><i class="pf"></i>'); }
    if (card.sig) { e.classList.add('sig'); e.appendChild(el('div', 'sgb', '★ SIGNATURE')); }
    if (owner !== undefined) { const o = el('div', 'own'); o.innerHTML = `<img src="${sprite(owner)}" alt="">`; e.appendChild(o); }
    return e;
  }

  // ---- home: Battle / Collection / Packs ----------------------------------------------------------------------------
  const CATS = ['Attack', 'Defense', 'Debuff & Control', 'Support', 'Ultimate'];
  let tab = 'battle', ME = 0, NET = null, tmr = 0, PVE = null;
  const myTeam = ids => CBS.fixTeam(ids.map(id => Object.assign({}, FI.find(x => x.id === id), { cards: CBS.deckFor(id) })));
  const ICON = {
    battle: '<path d="M14.5 17.5 3 6V3h3l11.5 11.5M13 19l6-6M16 16l4 4M19 21l2-2M14.5 6.5 18 3h3v3l-3.5 3.5M5 14l4 4M7 17l-3 3M3 19l2 2"/>',
    adventure: '<path d="M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3zM9 3v15M15 6v15"/>',
    ranked: '<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0zM7 6H4a3 3 0 0 0 3 4M17 6h3a3 3 0 0 1-3 4"/>',
    collection: '<rect x="3" y="6" width="11" height="15" rx="2"/><path d="M8 3h9a2 2 0 0 1 2 2v12"/>',
    wiki: '<path d="M4 4h6a3 3 0 0 1 3 3v13a2 2 0 0 0-2-2H4zM20 4h-6a3 3 0 0 0-3 3v13a2 2 0 0 1 2-2h7z"/>',
    packs: '<rect x="3" y="8" width="18" height="13" rx="2"/><path d="M12 8v13M3 13h18M12 8S9 2 6.5 4 9 8 12 8zM12 8s3-6 5.5-4S15 8 12 8z"/>' };
  const svgI = k => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + ICON[k] + '</svg>';
  function topbar() {
    const t = el('div', 'cb-top'); t.innerHTML = '<div class="cb-logo"><small>CHRISTMAS CLASH</small><b>Card Battle</b></div>';
    const hb = el('button', 'cb-help', '?'); hb.onclick = () => tutorial(); const ex = el('button', 'x', 'Exit'); ex.onclick = close;
    t.append(el('span', 'cb-sp'), hb, el('span', 'cb-coin', '<i class="cn"></i><b id="cbcoin">' + CBS.state().coins + '</b>'), ex); return t;
  }
  function navbar() {
    const n = el('div', 'cb-nav');
    [['battle', 'Battle'], ['adventure', 'Adventure'], ['ranked', 'Ranked'], ['collection', 'Collection'], ['packs', 'Packs'], ['wiki', 'Wiki']].forEach(([k, l]) => { const b = el('button', k === tab ? 'on' : '', svgI(k) + '<span>' + l + '</span>'); b.onclick = () => { if (k === tab) return; sfx('ok'); tab = k; setup(); }; n.appendChild(b); });
    return n;
  }
  const hdr = (t, s) => el('div', 'cb-h', '<h1>' + t + '</h1><p>' + s + '</p>');
  // ---- fit-to-screen helpers: pages instead of scrolling ---------------------------------------------------------
  function pager(o) {
    const w = el('div', 'pg'), v = el('div', 'pg-v ' + (o.flow ? 'flow ' : '') + (o.cls || '')), bar = el('div', 'pg-b'), pv = el('button', '', '\u2039'), nx = el('button', '', '\u203A'), lb = el('span', '');
    bar.append(pv, lb, nx); w.append(v, bar);
    let items = o.items || [], page = 0, pages = 1, brk = [0], first = true; let dirty = true;
    const show = () => { v.innerHTML = ''; const a = brk[page], b = brk[page + 1] === undefined ? items.length : brk[page + 1]; items.slice(a, b).forEach(i => v.appendChild(i));
      lb.textContent = pages > 1 ? (page + 1) + ' / ' + pages : (o.count ? items.length + ' ' + o.count : ''); pv.disabled = page <= 0; nx.disabled = page >= pages - 1; bar.style.visibility = pages > 1 || o.count ? '' : 'hidden'; };
    const layout = () => { if (o.scroll !== false) { if (!dirty) return; dirty = false; v.innerHTML = ''; items.forEach(i => v.appendChild(i)); v.classList.add('scr'); if (!o.flow && !o.rowH && !o.cols) v.classList.add('sc'); if (o.rowH) v.style.setProperty('--ch', o.rowH + 'px'); lb.textContent = ''; bar.style.display = 'none'; if (o.focus != null) requestAnimationFrame(() => { const t = items[o.focus]; if (t) v.scrollTop = Math.max(0, t.offsetTop - v.clientHeight / 2 + t.offsetHeight / 2); }); return; }
      const W = v.clientWidth, H = v.clientHeight; if (W < 30 || H < 30) return;
      if (o.flow) { brk = [0]; v.innerHTML = ''; let n = 0; for (let i = 0; i < items.length; i++) { v.appendChild(items[i]); if (n > 0 && v.scrollHeight > v.clientHeight + 1) { brk.push(i); v.innerHTML = ''; v.appendChild(items[i]); n = 1; } else n++; } }
      else { const g = o.gap == null ? 8 : o.gap; let cols = o.cols || Math.max(1, Math.floor((W + g) / (o.w + g))), cw = (W - (cols - 1) * g) / cols, ch = o.rowH || cw * o.r;
        if (ch > H) { ch = H; if (!o.rowH) { cw = ch / o.r; cols = Math.max(1, Math.floor((W + g) / (cw + g))); cw = Math.min(cw, (W - (cols - 1) * g) / cols); ch = cw * o.r; } }
        const rows = Math.max(1, Math.floor((H + g) / (ch + g))), cap = rows * cols;
        v.style.setProperty('--cw', cw + 'px'); v.style.setProperty('--ch', ch + 'px'); v.style.gridTemplateColumns = 'repeat(' + cols + ',' + (o.cols ? '1fr' : cw + 'px') + ')'; v.style.gridAutoRows = ch + 'px'; v.style.gap = g + 'px';
        brk = []; for (let i = 0; i < items.length; i += cap) brk.push(i); if (!brk.length) brk = [0]; }
      pages = brk.length; if (first && o.focus != null) { first = false; page = 0; brk.forEach((b, k) => { if (b <= o.focus) page = k; }); } first = false; page = Math.min(page, pages - 1); show(); };
    pv.onclick = () => { if (page > 0) { page--; show(); sfx('ok'); } }; nx.onclick = () => { if (page < pages - 1) { page++; show(); sfx('ok'); } };
    let x0 = null; v.addEventListener('touchstart', e => { x0 = e.touches[0].clientX; }, { passive: true }); v.addEventListener('touchend', e => { if (x0 == null) return; const dx = e.changedTouches[0].clientX - x0; x0 = null; if (dx < -50) nx.onclick(); else if (dx > 50) pv.onclick(); });
    if (window.ResizeObserver) new ResizeObserver(layout).observe(v); requestAnimationFrame(layout);
    return { el: w, set(n) { items = n; page = 0; dirty = true; layout(); }, relayout: layout };
  }
  const SUBT = {};
  function subTabs(box, key, defs) {
    const bar = el('div', 'cb-subt'), pane = el('div', 'cb-subc'); let cur = SUBT[key]; if (!defs.find(d => d[0] === cur)) cur = defs[0][0]; SUBT[key] = cur;
    defs.forEach(([id, l]) => { const b = el('button', id === cur ? 'on' : '', l); b.onclick = () => { if (id === SUBT[key]) return; sfx('ok'); SUBT[key] = id; bar.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); pane.innerHTML = ''; defs.find(d => d[0] === id)[2](pane); }; bar.appendChild(b); });
    box.append(bar, pane); defs.find(d => d[0] === cur)[2](pane);
  }
  function selBar(defs, st, redraw) {
    const bar = el('div', 'cb-filters cmp');
    defs.forEach(([lb, key, vals, noAll]) => { const w = el('label', 'cb-sel', '<span>' + lb + '</span>'), s = el('select'); (noAll ? vals : ['All'].concat(vals)).forEach(v => { const o = el('option', '', v === 'Debuff & Control' ? 'Debuff' : String(v)); o.value = String(v); s.appendChild(o); });
      s.value = String(st[key] == null ? (noAll ? vals[0] : 'All') : st[key]); s.onchange = () => { st[key] = s.value !== 'All' && vals.some(x => typeof x === 'number') ? +s.value : s.value; redraw(); }; w.appendChild(s); bar.appendChild(w); });
    return bar;
  }
  function setup() {
    clearTimer(); if (NET && NET.m) { try { NET.m.close(); } catch (e) {} } NET = null; PVE = null; ME = 0; B = null;
    window.CBFX && CBFX.detach(); root.innerHTML = ''; root.classList.add('hub'); root.appendChild(el('div', 'cb-snow')); root.appendChild(topbar()); root.appendChild(navbar());
    const box = el('div', 'cb-setup'); root.appendChild(box);
    const n = CBS.notice(); if (n) box.appendChild(el('div', 'cb-note', n));
    (tab === 'wiki' ? wikiTab : tab === 'collection' ? collection : tab === 'packs' ? packs : tab === 'ranked' ? rankedTab : tab === 'adventure' ? advTab : battleTab)(box);
  }
  function wikiInit() { if (window.CBWIKI) CBWIKI.init({ el, hdr, cardEl, sfx, sprite, CBS, ALLC, pager, selBar }); }
  function wikiTab(box) { wikiInit(); CBWIKI.render(box); }
  function battleTab(box) {
    const sel = G && G.sel ? G.sel.slice() : randomIds(Date.now() & 0xffff, 3), level = G && G.level || 'normal';
    box.classList.add('bt');
    const team = el('div', 'cb-team'), tiles = [], lvl = el('div', 'cb-lvs'), go = el('button', 'cb-cta pulse', 'Start battle'), rnd = el('button', 'cb-ghost', '🎲 Random squad'), flt = el('div', 'cb-flt');
    function paint() {
      team.innerHTML = ''; const t = myTeam(sel);
      t.forEach((f, k) => { const d = el('div', 'sq'); d.style.setProperty('--c', CLS[f.cls]); d.innerHTML = `<span class="sn">${k + 1}</span><img class="spr" src="${sprite(f.id)}" alt=""><div class="cl">${f.cls.toUpperCase()}</div>`; const m = el('div', 'mini'); f.cards.concat(CB.SIG_BY[f.id] ? [CB.SIG_BY[f.id].id] : []).forEach(c => { const i = el('img'); i.src = 'cards/' + String(c).padStart(3, '0') + '.webp'; i.onerror = () => i.remove(); i.title = BY[c].name; m.appendChild(i); }); d.appendChild(m); d.appendChild(el('div', 'ed', '✎ EDIT HAND')); d.onclick = () => deckEditor(f.id, sel, paint); team.appendChild(d); });
      for (let k = sel.length; k < 3; k++) team.appendChild(el('div', 'sq empty', '<span class="sn" style="color:#fff6">' + (k + 1) + '</span><div class="pl">+</div><div class="ed">PICK A FIGHTER</div>'));
      tiles.forEach(g => { const i = sel.indexOf(+g.dataset.id); g.classList.toggle('on', i >= 0); g.querySelector('b').textContent = i >= 0 ? i + 1 : ''; }); go.disabled = sel.length !== 3;
    }
    FI.forEach(f => { const g = el('div', 'cb-g', `<img src="${sprite(f.id)}" alt=""><i style="background:${CLS[f.cls]}"></i><b></b>`); g.dataset.id = f.id; g.dataset.cls = f.cls; g.onclick = () => { sfx('ok'); const k = sel.indexOf(f.id); if (k >= 0) sel.splice(k, 1); else { if (sel.length >= 3) sel.shift(); sel.push(f.id); } G = Object.assign(G || {}, { sel: sel.slice() }); paint(); }; tiles.push(g); });
    ['All', 'Rusher', 'Brawler', 'Tank', 'Caster', 'Angel'].forEach(c => { const b = el('button', c === 'All' ? 'on' : '', c); if (CLS[c]) b.style.setProperty('--c', CLS[c]); b.onclick = () => { flt.querySelectorAll('button').forEach(x => x.classList.remove('on')); b.classList.add('on'); rp.set(tiles.filter(g => c === 'All' || g.dataset.cls === c)); }; flt.appendChild(b); });
    [['easy', 'EASY', '+8'], ['normal', 'NORMAL', '+15'], ['hard', 'HARD', '+25']].forEach(([k, n, r]) => { const b = el('button', k + (k === level ? ' on' : ''), `${n}<small>${r} 🪙</small>`); b.onclick = () => { sfx('ok'); G = Object.assign(G || {}, { level: k }); lvl.querySelectorAll('button').forEach(x => x.classList.remove('on')); b.classList.add('on'); }; lvl.appendChild(b); });
    rnd.onclick = () => { sfx('ok'); sel.splice(0, 3, ...randomIds((Date.now() ^ (Math.random() * 1e9)) >>> 0, 3)); G = Object.assign(G || {}, { sel: sel.slice() }); paint(); };
    go.onclick = () => { sfx('ok'); G = Object.assign(G || {}, { sel: sel.slice() }); start(sel.slice(), (G && G.level) || level); };
    const rp = pager({ w: 58, r: 1.18, gap: 6, items: [] }); setTimeout(() => rp.set(tiles), 0);
    const roster = el('div', 'cb-pan'); roster.appendChild(el('h3', '', 'Roster · ' + FI.length + ' fighters')); roster.append(flt, rp.el);
    const act = el('div', 'cb-act'), row = el('div', 'r'); row.append(rnd, go); act.append(lvl, row);
    box.append(team, roster, act); paint();
  }
  function modal(html) { const m = el('div', 'cb-ov cb-modal'); m.innerHTML = html; root.appendChild(m); return m; }
  function filterBar(state, redraw) { return selBar([['Set', 'set', ['Starter', 'Office Party']], ['Class', 'cls', ['Rusher', 'Brawler', 'Tank', 'Caster']], ['Type', 'cat', CATS], ['Rarity', 'rar', ['Common', 'Rare', 'Epic', 'Legendary', 'Mastery']]], state, redraw); }
  const passes = (c, f) => (!f.set || f.set === 'All' || (f.set === 'Office Party' ? c.id >= 201 && c.id <= 250 : c.id <= 100)) && (!f.cls || f.cls === 'All' || c.cls === f.cls) && (!f.cat || f.cat === 'All' || c.cat === f.cat) && (!f.rar || f.rar === 'All' || c.rarity === f.rar);
  function collection(box) {
    const f = {}, BASEP = CB.CARDS.concat(CB.CHAOS_CARDS || []), have = BASEP.filter(c => CBS.own(c.id) > 0).length;
    const rc = ['Common', 'Rare', 'Epic', 'Legendary'].map(r => { const all = BASEP.filter(c => c.rarity === r); return `<div style="--c:${RAR[r]}"><b>${all.filter(c => CBS.own(c.id) > 0).length}/${all.length}</b><small>${r}</small></div>`; }).join('') + `<div style="--c:#ff6bd6"><b>${(CB.CHAOS_CARDS || []).filter(c => CBS.own(c.id) > 0).length}/${(CB.CHAOS_CARDS || []).length}</b><small>Office Party</small></div>` + `<div style="--c:${RAR.Mastery}"><b>${CB.SKIN_CARDS.filter(c => CBS.own(c.id) > 0).length}/${CB.SKIN_CARDS.length}</b><small>Mastery</small></div>`;
    const head = el('div', 'cb-col cmp', `<div class="cb-sub"><b>${have}</b> / ${BASEP.length} cards</div><div class="cb-rch">${rc}</div>`);
    const pg = pager({ w: innerWidth < 520 ? 76 : 92, r: 1 / 0.7, gap: 8, items: [], count: 'cards' });
    const draw = () => { const list = ALLC().filter(c => !c.sig && passes(c, f)); pg.set(list.map(c => { const n = CBS.own(c.id), e = cardEl(c, undefined, n ? '' : 'na'); if (n > 1) e.appendChild(el('div', 'qn', '×' + n)); e.onclick = () => { wikiInit(); CBWIKI.drawer(c.id, list); }; return e; })); };
    box.append(head, filterBar(f, draw), pg.el); draw();
  }
  function deckEditor(fid, sel, done) {
    const fi = FI.find(x => x.id === fid), cur = CBS.deckFor(fid), others = sel.filter(x => x !== fid).map(x => CBS.deckFor(x)), use = {}; others.flat().forEach(c => use[c] = (use[c] || 0) + 1);
    const m = modal(''); m.classList.add('cb-deck'); const f = { cls: 'All' };
    const slots = el('div', 'cb-slots'), pg = pager({ w: innerWidth < 520 || innerHeight < 520 ? 66 : 92, r: 1 / 0.7, gap: 8, items: [], count: 'cards' }), msg = el('div', 'cb-note', '');
    const top = el('div', 'dk-top'); top.innerHTML = '<div class="dk-h"><img src="' + sprite(fid) + '" alt=""><div><small>BUILD THE HAND · 4 + SIGNATURE</small><b style="color:' + CLS[fi.cls] + '">' + fi.cls.toUpperCase() + ' FIGHTER</b></div></div>'; top.append(slots); m.appendChild(top);
    const bar = filterBar(f, drawPool); m.appendChild(bar); m.appendChild(pg.el);
    const save = el('button', 'go', 'Save hand'), cancel = el('button', 'x', 'Cancel'), setb = el('button', 'cb-setb', 'Saved sets'), bsb = el('button', 'cb-setb', 'Builds'), row = el('div', 'cb-bar2'); row.append(cancel, setb, bsb, save); top.append(row, msg);
    bsb.onclick = () => { const RC = window.CC_RECS, R = RC && RC.fighters && RC.fighters[fid]; sfx('ok'); const sh = el('div', 'cb-sets'), pn = el('div', ''); sh.appendChild(pn); sh.onclick = e => { if (e.target === sh) sh.remove(); };
      const ok = id => { const c = BY[id]; return !!c && !c.sig && (c.only === undefined ? CBS.own(id) > 0 : c.only === fid) && Math.min(2, CBS.own(id)) - (use[id] || 0) >= 1; };
      const rowEl = (id, wr, n) => { const c = BY[id], inn = cur.includes(id), r = el('div', 'bd' + (inn ? ' in' : '') + (ok(id) || inn ? '' : ' na')); r.style.setProperty('--c', RARCOL[c.rarity] || '#ff5c7a');
        r.innerHTML = '<i>' + c.cost + '</i><div><b>' + c.name + '</b><small>' + c.text + '</small></div><em>' + (wr != null ? wr + '%' : '') + '</em>'; const b = el('button', '', inn ? 'Remove' : ok(id) ? 'Add' : 'Locked');
        b.onclick = () => { if (inn) cur.splice(cur.indexOf(id), 1); else if (ok(id) && cur.length < 4) cur.push(id); else { msg.textContent = cur.length >= 4 && ok(id) ? 'Your hand is full. Remove a card first.' : 'You do not have a free copy of that card yet.'; return; } msg.textContent = ''; drawSlots(); drawPool(); draw(); }; r.appendChild(b); return r; };
      const draw = () => { pn.innerHTML = '<h4>Builds · ' + fi.cls + ' fighter</h4><p>Win rates come from ' + (RC ? RC.battles.toLocaleString() : 0) + ' simulated battles against the CPU, not from live players.</p>';
        if (!R) { pn.appendChild(el('p', '', 'No build data in this version.')); } else {
          const sec = (title, B) => { if (!B) return; pn.appendChild(el('h5', '', title + ' · cards average ' + B.wr + '% win rate')); B.build.forEach(id => pn.appendChild(rowEl(id)));
            pn.appendChild(el('p', '', 'Energy curve ' + B.build.map(id => BY[id].cost).sort((x, y) => y - x).join(' · ') + '. You get 3 Energy a round: one 3-cost card, or a 2 and a 1, or three 1s.'));
            if (B.why && B.why.length) { const wy = el('div', 'why'); wy.innerHTML = '<b>Why it works</b>' + B.why.map(w => '<span>' + w + '</span>').join(''); pn.appendChild(wy); }
            const ap = el('button', 'go', 'Use this build'); ap.onclick = () => { const want = B.build.filter(ok), rest = R.top.map(t => t.id).filter(id => !want.includes(id) && ok(id)), pick = want.concat(rest).slice(0, 4); cur.splice(0, cur.length, ...pick); drawSlots(); drawPool(); msg.textContent = want.length < 4 ? 'Some recommended cards are not unlocked yet, so I filled in the next best you own.' : ''; sfx('ok'); sh.remove(); }; pn.appendChild(ap); };
          sec('Recommended build', R); sec('Budget build (Common and Rare only)', R.budget);
          pn.appendChild(el('h5', '', 'Top cards by win rate · tap to add')); R.top.forEach(t => pn.appendChild(rowEl(t.id, t.wr))); }
        const cl = el('button', 'cb-ghost', 'Close'); cl.onclick = () => sh.remove(); pn.appendChild(cl); };
      draw(); m.appendChild(sh); };
    setb.onclick = () => { sfx('ok'); const sh = el('div', 'cb-sets'), pn = el('div', ''); sh.appendChild(pn); sh.onclick = e => { if (e.target === sh) sh.remove(); };
      const draw = () => { pn.innerHTML = '<h4>Saved sets · ' + fi.cls + '</h4><p>Keep up to 5 hands for this fighter and swap between them.</p>';
        CBS.sets(fid).forEach((st, i) => { const r = el('div', 'ss' + (st ? ' full' : '')); const nm = st ? st.map(c => BY[c] ? BY[c].name : '?').join(' · ') : 'Empty slot';
          r.innerHTML = '<b>Set ' + (i + 1) + '</b><span>' + nm + '</span>'; const bs = el('div', 'sb');
          if (st) { const ld = el('button', '', 'Load'); ld.onclick = () => { const ok = st.filter(c => BY[c] && (BY[c].only === undefined ? CBS.own(c) > 0 : BY[c].only === fid) && Math.min(2, CBS.own(c)) - (use[c] || 0) >= 1); cur.splice(0, cur.length, ...ok.slice(0, 4)); drawSlots(); drawPool(); msg.textContent = ok.length < 4 ? 'Some cards in that set are not available right now (' + ok.length + '/4 loaded).' : ''; sfx('ok'); sh.remove(); }; bs.appendChild(ld); }
          const sv = el('button', '', st ? 'Overwrite' : 'Save here'); sv.onclick = () => { if (cur.length !== 4) { msg.textContent = 'Pick 4 cards first, then save them to a slot.'; sh.remove(); return; } CBS.setSave(fid, i, cur); sfx('ok'); draw(); }; bs.appendChild(sv);
          if (st) { const dl = el('button', 'd', 'Delete'); dl.onclick = () => { CBS.setDel(fid, i); draw(); }; bs.appendChild(dl); }
          r.appendChild(bs); pn.appendChild(r); });
        const cl = el('button', 'cb-ghost', 'Close'); cl.onclick = () => sh.remove(); pn.appendChild(cl); };
      draw(); m.appendChild(sh); };
    cancel.onclick = () => m.remove();
    save.onclick = async () => { if (cur.length !== 4) return; save.disabled = true; const ok = await CBS.saveDeck(fid, cur); if (!ok) { msg.textContent = 'Could not save this hand.'; save.disabled = false; return; } sfx('ok'); m.remove(); done(); };
    function drawSlots() { slots.innerHTML = ''; const sg = CB.SIG_BY && CB.SIG_BY[fid]; for (let k = 0; k < 4; k++) { const c = cur[k]; const d = c ? cardEl(BY[c], undefined, '') : el('div', 'cb-card na', '<div class="cn" style="margin:auto">empty</div>'); if (c) d.onclick = () => { cur.splice(k, 1); drawSlots(); drawPool(); }; slots.appendChild(d); } if (sg) { const d = cardEl(sg, undefined, 'locked'); d.appendChild(el('div', 'lk', 'LOCKED · AUTOMATIC')); d.onclick = () => { msg.textContent = 'Signature card: always in this fighter’s deck, and no one else can use it.'; }; slots.appendChild(d); } save.disabled = cur.length !== 4; }
    function drawPool() { const pl = ALLC().filter(c => !c.sig && (c.only === undefined ? CBS.own(c.id) > 0 : c.only === fid) && passes(c, f)); pg.set(pl.map(c => { const used = cur.includes(c.id), cap = Math.min(2, CBS.own(c.id)) - (use[c.id] || 0), e = cardEl(c, undefined, used ? 'q' : (cap < 1 ? 'na' : '')); if (CBS.own(c.id) > 1) e.appendChild(el('div', 'qn', '×' + CBS.own(c.id))); const ib = el('button', 'cd-i', 'i'); ib.onclick = ev => { ev.stopPropagation(); wikiInit(); CBWIKI.drawer(c.id, pl); }; e.appendChild(ib); e.onclick = () => { msg.textContent = ''; if (used) return; if (cap < 1) { msg.textContent = c.only !== undefined ? 'Master ' + c.skin + ' in the main game (300 mastery XP) to unlock this card.' : 'Your other fighters already use all copies of that card.'; return; } if (cur.length >= 4) { msg.textContent = 'Tap a card in the hand above to remove it first.'; return; } cur.push(c.id); sfx('ok'); drawSlots(); drawPool(); }; return e; })); }
    drawSlots(); drawPool();
  }
  const RARCOL = { Common: '#9aa4c4', Rare: '#4a9bff', Epic: '#c05bff', Legendary: '#ffd24a' };
  // ---- forge: fusion machine ---------------------------------------------------------------------------------------
  const FG = { tier: 'Common', pool: 'base' };
  function drawForge(fg, box) {
    const info = CBS.forgeInfo(), x = info.find(i => i.rar === FG.tier) || info[0], ok = x.have >= x.need;
    const spares = []; ALLC().filter(c => !c.sig && c.only === undefined && c.rarity === x.rar).forEach(c => { for (let k = 0; k < CBS.own(c.id) - 2; k++) spares.push(c.id); });
    const cin = RAR[x.rar], cto = RAR[x.to];
    let h = '<div class="fm-t"><b>THE FORGE</b><small>Fuse spare copies (beyond the 2 a team can use) into a higher rarity.</small></div><div class="fm-tabs">';
    info.forEach(i => { h += `<button class="fm-tab${i.rar === x.rar ? ' on' : ''}" data-r="${i.rar}" style="--c:${RAR[i.to]}"><span style="color:${RAR[i.rar]}">${i.rar}</span><i></i><span style="color:${RAR[i.to]}">${i.to}</span></button>`; });
    h += `</div><div class="fm-m${ok ? ' ready' : ''}" style="--c:${cin};--t:${cto}"><div class="fm-ln l"></div><div class="fm-ln r"></div><div class="fm-in">`;
    for (let k = 0; k < x.need; k++) { const id = spares[k]; h += id ? `<div class="fm-sk f" style="--c:${cin}"><img src="cards/${String(id).padStart(3, '0')}.webp" alt=""></div>` : '<div class="fm-sk"><b>+</b></div>'; }
    h += `</div><div class="fm-core"><i class="r1"></i><i class="r2"></i><i class="gem"></i><span>${Math.min(x.have, x.need)}<small>/${x.need}</small></span></div>`;
    h += `<div class="fm-o"><div class="fm-out ${FG.pool}"><b>?</b></div><small style="color:${cto}">${x.to.toUpperCase()}</small></div></div>`;
    h += `<div class="fm-pool"><button data-p="base" class="${FG.pool === 'base' ? 'on' : ''}">Office Mayhem</button><button data-p="party" class="${FG.pool === 'party' ? 'on' : ''}">Office Party</button></div><div class="fm-flash"></div>`;
    fg.innerHTML = h;
    const go = el('button', 'cb-cta y fm-go', ok ? `FUSE ${x.need} → 1 ${x.to.toUpperCase()}` : `Need ${x.need - x.have} more spare ${x.rar}`); go.disabled = !ok; fg.appendChild(go);
    fg.querySelectorAll('.fm-tab').forEach(b => b.onclick = () => { FG.tier = b.dataset.r; drawForge(fg, box); });
    fg.querySelectorAll('.fm-pool button').forEach(b => b.onclick = () => { FG.pool = b.dataset.p; drawForge(fg, box); });
    go.onclick = async () => { go.disabled = true; fg.classList.add('run'); try { thud(0.35); } catch (e) {} await new Promise(r => setTimeout(r, 1000));
      const r = await CBS.forge(x.rar, FG.pool); if (!r.ok) { fg.classList.remove('run'); fg.appendChild(el('div', 'cb-note', 'Could not forge (' + r.error + ').')); return; } sfx('ok'); box.innerHTML = ''; packs(box); reveal(r); };
  }
  function packs(box) {
    const s = CBS.state();
    subTabs(box, 'packs', [['open', 'Open packs', pane => {
      const row = el('div', 'pkrow');
      const odds = ([['Common', '60%'], ['Rare', '28%'], ['Epic', '10%'], ['Legendary', '2%']]).map(([n, p]) => `<span style="--c:${RAR[n]}">${n} ${p}</span>`).join('');
      const c1 = el('div', 'pkc', `<div class="cb-pack"><div class="pk"><b>5</b><small>CARDS</small></div></div><div class="pkt"><b>OFFICE MAYHEM PACK</b><small>100 base cards · 5 per pack, at least 1 Rare+</small><div class="cc-o">${odds}</div></div>`);
      const btn = el('button', 'cb-cta y pulse', 'Open pack · ' + CBS.PACK + ' 🪙'); btn.disabled = s.coins < CBS.PACK; c1.querySelector('.pkt').appendChild(btn);
      btn.onclick = async () => { btn.disabled = true; const r = await CBS.openPack(); if (!r.ok) { c1.appendChild(el('div', 'cb-note', r.error === 'coins' ? 'Not enough coins.' : 'Could not open the pack (' + r.error + ').')); return; } sfx('ok'); reveal(r); };
      const c2 = el('div', 'pkc party', `<div class="cb-pack party"><div class="pk"><b>5</b><small>PARTY</small></div></div><div class="pkt"><b>OFFICE PARTY PACK</b><small>50 new cards · Retaliate &amp; Anger · at least 1 Rare+</small><div class="cc-o"><span style="--c:${RAR.Common}">Common 50%</span><span style="--c:${RAR.Rare}">Rare 33%</span><span style="--c:${RAR.Epic}">Epic 14%</span><span style="--c:${RAR.Legendary}">Legend 3%</span></div></div>`);
      const cbtn = el('button', 'cb-cta g', 'Open Party pack · ' + CBS.CHAOS_PACK + ' 🪙'); cbtn.disabled = s.coins < CBS.CHAOS_PACK; c2.querySelector('.pkt').appendChild(cbtn);
      cbtn.onclick = async () => { cbtn.disabled = true; const r = await CBS.openChaos(); if (!r.ok) { c2.appendChild(el('div', 'cb-note', r.error === 'coins' ? 'Not enough coins.' : 'Could not open the pack (' + r.error + ').')); return; } sfx('ok'); reveal(r); };
      const li = CBS.loginInfo();
      const c3 = el('div', 'pkc free', `<div class="pkt"><b>FREE WEEKLY PACK</b><small>${li.free} available · streak ${li.streak}/7 (play 1 game a day)</small></div>`);
      const fb = el('button', 'cb-cta y', li.free ? 'Open free pack' : 'Locked'); fb.disabled = !li.free; c3.querySelector('.pkt').appendChild(fb);
      fb.onclick = async () => { fb.disabled = true; const r = await CBS.openFree(); if (!r.ok) { c3.appendChild(el('div', 'cb-note', 'Could not open (' + r.error + ').')); return; } sfx('ok'); reveal(r); };
      row.append(c1, c2); if (li.free) row.append(c3); pane.append(row, el('div', 'earn1', `Earn coins by winning: Easy +8 · Normal +15 · Hard +25 · first win each day +30 🪙 &nbsp;|&nbsp; packs opened: ${s.packs}`));
    }], ['forge', 'Forge', pane => { const fg = el('div', 'cb-forge fm'); drawForge(fg, box); pane.appendChild(fg); }]]);
  }
  // ---- pack opening ceremony -----------------------------------------------------------------------------------------
  let AC = null;
  function tone(f0, f1, d, type, vol, when) { try { if (typeof mus !== 'undefined' && !mus) return; AC = AC || new (window.AudioContext || window.webkitAudioContext)(); const t = AC.currentTime + (when || 0), o = AC.createOscillator(), g = AC.createGain(); o.type = type || 'sine'; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + d); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol || 0.15, t + Math.min(0.05, d / 3)); g.gain.exponentialRampToValueAtTime(0.0001, t + d); o.connect(g); g.connect(AC.destination); o.start(t); o.stop(t + d + 0.05); } catch (e) {} }
  const thud = (v) => { tone(120, 40, 0.25, 'sine', v || 0.3); tone(60, 30, 0.3, 'triangle', (v || 0.3) * 0.7); };
  const chime = (base, n) => { for (let i = 0; i < n; i++) tone(base * Math.pow(1.5, i % 3) * (i > 2 ? 2 : 1), base * Math.pow(1.5, i % 3) * (i > 2 ? 2 : 1), 0.5, 'triangle', 0.1, i * 0.07); };
  const BACK_BASE = '';
  const BACK_PARTY = '';
  const RANK = { Common: 0, Rare: 1, Epic: 2, Legendary: 3 };
  function reveal(r) {
    const order = r.cards.map((id, k) => ({ id, isNew: r.isNew[k] })).sort((x, y) => RANK[BY[x.id].rarity] - RANK[BY[y.id].rarity]);
    const best = order[order.length - 1], bestR = BY[best.id].rarity, hint = RARCOL[bestR];
    const m = modal(''); m.classList.add('cb-reveal'); if (r.chaos) m.classList.add('party'); let skip = false, alive = true; const live = () => alive && m.isConnected;
    m.innerHTML = '<div class="cb-rays"></div><div class="cb-flashfx"></div><div class="cb-pk2"><div class="half l"></div><div class="half r"></div><div class="pkn"><b>5</b><small>' + (r.chaos ? 'PARTY' : 'CARDS') + '</small></div><div class="seam"></div></div><div class="cb-hint">Tap to skip</div>';
    const pk = m.querySelector('.cb-pk2'), flash = m.querySelector('.cb-flashfx'), rays = m.querySelector('.cb-rays'), hintEl = m.querySelector('.cb-hint');
    pk.style.setProperty('--g', hint); m.onclick = () => { skip = true; };
    const sleep = async ms => { const t0 = Date.now(); while (live() && !skip && Date.now() - t0 < ms) await wait(30); };
    (async () => {
      // 1. the pack charges up: shake harder, glow toward the best card's rarity colour
      pk.classList.add('in'); tone(90, 90, 0.6, 'sine', 0.12); await sleep(500);
      for (let i = 0; i < 5 && live() && !skip; i++) { pk.style.setProperty('--sh', (2 + i * 2.2) + 'px'); pk.style.setProperty('--gl', (10 + i * 22) + 'px'); pk.classList.remove('shake'); void pk.offsetWidth; pk.classList.add('shake'); tone(110 + i * 55, 150 + i * 80, 0.42, 'sawtooth', 0.05 + i * 0.012); thud(0.12 + i * 0.05); await sleep(480 - i * 40); }
      if (!live()) return;
      // 2. rip open
      hintEl.style.visibility = 'hidden'; pk.classList.add('burst'); flash.classList.add('go'); rays.style.setProperty('--g', hint); rays.classList.add('on'); thud(0.5); tone(300, 1800, 0.5, 'sawtooth', 0.08); chime(520, 6); await sleep(900); if (!live()) return;
      pk.remove(); m.onclick = null;
      // 3. cards land face down in a row; their back edges glow the colour of what's inside
      const row = el('div', 'cb-rv'), done = el('button', 'go', 'Collect'), all = el('button', '', 'Reveal all'); done.style.visibility = 'hidden';
      const ctl = el('div', 'cb-bar2'); ctl.append(all, done); m.append(row, ctl); m.appendChild(el('div', 'cb-hint', 'Tap each card to reveal it — the best one is last'));
      let flipped = 0, busy = false; const wraps = [];
      done.onclick = () => { alive = false; m.remove(); setup(); };
      function finish() { done.style.visibility = 'visible'; all.style.visibility = 'hidden'; m.querySelector('.cb-hint:last-child') && (m.querySelector('.cb-hint:last-child').style.visibility = 'hidden'); if (RANK[bestR] >= 2) chime(660, 6); }
      async function flip(i, fast) {
        const w = wraps[i], c = BY[order[i].id], rk = RANK[c.rarity]; if (w.classList.contains('on')) return; w.classList.add('wait');
        w.style.setProperty('--g', RARCOL[c.rarity]);
        if (!fast && rk >= 1) { // suspense hold: shake and glow, longer the rarer the card
          const hold = [0, 700, 1100, 2100][rk]; w.classList.add('tense'); if (rk === 3) { m.classList.add('dim'); rays.classList.add('on'); rays.style.setProperty('--g', RARCOL.Legendary); }
          for (let t = 0; t < hold && live(); t += 220) { thud(0.15 + t / hold * 0.3); tone(140 + t * 0.4, 200 + t * 0.6, 0.3, 'sawtooth', 0.04 + t / hold * 0.05); await wait(220); }
          w.classList.remove('tense');
        }
        if (!live()) return; w.classList.remove('wait'); w.classList.add('on'); if (c.rarity !== 'Common') w.classList.add('glow', 'pop' + rk);
        if (rk === 0) tone(500, 700, 0.15, 'triangle', 0.08); else if (rk === 1) { chime(600, 3); } else if (rk === 2) { chime(520, 5); thud(0.35); } else { thud(0.6); chime(440, 8); tone(200, 2000, 0.9, 'sawtooth', 0.06); flash.classList.remove('go'); void flash.offsetWidth; flash.classList.add('go', 'gold'); m.classList.add('shock'); setTimeout(() => m.classList.remove('shock'), 900); const t = el('div', 'cb-legend', 'LEGENDARY!'); m.appendChild(t); setTimeout(() => t.remove(), 2200); }
        if (rk === 3) setTimeout(() => m.classList.remove('dim'), 1800);
        if (++flipped === order.length) finish();
      }
      order.forEach((o, i) => { const c = BY[o.id], wrap = el('div', 'cb-flip drop'), face = cardEl(c, undefined, ''); face.classList.add('front'); const back = el('div', 'cb-card backc ' + (r.chaos ? 'bk-party' : 'bk-base'), r.chaos ? BACK_PARTY : BACK_BASE); wrap.append(back, face); if (o.isNew) face.appendChild(el('div', 'qn', 'NEW')); wrap.style.setProperty('--d', i * 0.12 + 's'); wrap.style.setProperty('--hint', RARCOL[c.rarity]); wrap.onclick = async () => { if (busy) return; busy = true; await flip(i); busy = false; }; row.appendChild(wrap); wraps.push(wrap); tone(300 + i * 40, 200, 0.12, 'triangle', 0.07, i * 0.12); });
      all.onclick = async () => { if (busy) return; busy = true; for (let i = 0; i < order.length; i++) { await flip(i, i < order.length - 1); await wait(i < order.length - 1 ? 140 : 0); } busy = false; };
    })();
  }




  function bsfx(e) {
    if (skip) return;
    if (e.t === 'dmg') { if (e.amt >= 40) { thud(0.38); tone(180, 50, 0.25, 'square', 0.07); } else if (e.amt > 0) { thud(0.2); tone(300, 120, 0.1, 'square', 0.05); } else tone(900, 700, 0.1, 'triangle', 0.06); }
    else if (e.t === 'crit') tone(700, 1500, 0.18, 'square', 0.06);
    else if (e.t === 'heal') chime(700, 3);
    else if (e.t === 'shield') tone(500, 900, 0.18, 'triangle', 0.07);
    else if (e.t === 'draw') { tone(600, 900, 0.08, 'triangle', 0.06); tone(800, 1100, 0.08, 'triangle', 0.06); }
    else if (e.t === 'ko') { thud(0.55); tone(220, 40, 0.6, 'sawtooth', 0.07); }
    else if (e.t === 'fx' || e.t === 'status') tone(e.kind === 'buff' ? 500 : 420, e.kind === 'buff' ? 900 : 200, 0.2, 'triangle', 0.05);
  }
  // ---- how to play ------------------------------------------------------------------------------------------------------
  const TUT = [['🃏', '<b>Build a team.</b> Pick 3 fighters. Each one carries its own hand of 4 cards. Tap a fighter on the Battle tab to change its cards.'],
    ['⚡', '<b>Each round</b> you draw cards and have 3 energy. Tap a card, then a target, and press FIGHT. Both teams act at the same time, fastest fighters first.'],
    ['🎯', '<b>Card types:</b> Attack hits, Defense shields, Debuffs slow and silence, Support heals and draws, and Ultimates hit hardest. Cards that add Hype make a fighter\'s Ultimate cheaper.'],
    ['🏆', '<b>Win</b> by knocking out all 3 enemy fighters. After round 14 everyone takes growing overtime damage, so battles end.'],
    ['🎁', '<b>Earn coins</b> from battles, the Adventure and the Daily Gauntlet. Spend them on packs, collect rarer cards, and climb the Ranked ladder.']];
  function tutorial() {
    if (!root) return; let k = 0; const m = modal(''); m.classList.add('cb-tutm'); const box = el('div', 'cb-tut'); m.appendChild(box);
    const draw = () => { box.innerHTML = `<h2>HOW TO PLAY</h2><div class="ic">${TUT[k][0]}</div><div class="tb"><span>${TUT[k][1]}</span></div><div class="cb-dots">${TUT.map((_, i) => `<i class="${i === k ? 'on' : ''}"></i>`).join('')}</div>`;
      const row = el('div', 'cb-bar2'), skipB = el('button', 'x', 'Close'), nx = el('button', 'go', k === TUT.length - 1 ? 'Let\'s play!' : 'Next'); skipB.onclick = fin; nx.onclick = () => { sfx('ok'); if (k === TUT.length - 1) fin(); else { k++; draw(); } }; row.append(skipB, nx); box.appendChild(row); };
    const fin = () => { try { localStorage.setItem('cclash.cb.tut', '1'); } catch (e) {} m.remove(); };
    draw();
  }
  // ---- adventure and daily gauntlet ------------------------------------------------------------------------------------
  function enemyRow(team) { const w = el('div', 'cb-erow'); team.forEach(f => w.appendChild(el('img', '', '')) && (w.lastChild.src = sprite(f.id), w.lastChild.title = f.cls)); return w; }
  function advTab(box) {
    const sel = G && G.sel && G.sel.length === 3 ? G.sel.slice() : randomIds(Date.now() & 0xffff, 3); G = Object.assign(G || {}, { sel });
    const s = CBS.state(), P = CBPVE, NS = P.STAGES.length, done = Math.min(NS, s.adv | 0);
    subTabs(box, 'adv', [['tower', 'The Office Tower', pane => {
      pane.appendChild(el('div', 'cb-prog', `<span>FLOOR ${Math.min(done + 1, NS)} / ${NS}</span><div class="bar"><i style="width:${done / NS * 100}%"></i></div><span>${done} CLEARED</span>`));
      const rows = P.STAGES.map((st, k) => { const n = k + 1, cleared = s.adv >= n, open = s.adv >= n - 1, cur = open && !cleared, foe = P.stageTeam(n);
        const row = el('div', 'cb-stg' + (cleared ? ' ok' : cur ? ' cur' : ' lock') + (st.boss ? ' boss' : ''), `<div class="nd">${cleared ? '★' : open ? (st.boss ? '☠' : n) : '🔒'}</div><div class="si"><b>${st.name.replace('BOSS: ', '')}</b><small><em class="${st.lv}">${st.lv.toUpperCase()}</em>${st.boss ? '<em class="bs">BOSS</em>' : ''}<span>${cleared ? 'cleared' : 'first clear +' + P.PAY[k] + ' 🪙'}</span></small></div>`);
        row.appendChild(enemyRow(foe)); if (cur) row.appendChild(el('span', 'go', 'GO ▶')); if (open) row.onclick = () => { sfx('ok'); startStage(sel, n); }; return row; });
      const pg = pager({ cols: 1, rowH: 58, gap: 6, items: rows, focus: Math.min(done, NS - 1), cls: 'rows' }); pane.appendChild(pg.el);
    }], ['daily', 'Daily Gauntlet', pane => {
      const daily = el('div', 'dg');
      const d = s.daily && s.daily.day === CBS.today() ? s.daily : null, left = d ? d.wins : 0;
      daily.innerHTML = `<div class="dh"><b>DAILY GAUNTLET</b><span>${d && d.done ? 'Finished: +' + d.reward + ' 🪙' : left + ' / 5 wins'}</span></div><div class="dsub">5 battles in a row, one run a day, the same enemies for everyone. A loss ends the run, and you keep what you earned.</div>`;
      const dr = el('div', 'chain'); for (let i = 0; i < 5; i++) { const e = P.dailyTeam(CBS.today(), i), c = el('div', 'dn' + (d && i < d.wins ? ' ok' : ''), `<div class="no">${i + 1}</div>`), sp = el('div', 'sp'); e.team.forEach(f => { const im = el('img'); im.src = sprite(f.id); sp.appendChild(im); }); c.appendChild(sp); c.appendChild(el('div', 'lv', e.lv.toUpperCase())); c.appendChild(el('div', 'rw', '+' + P.DAILY[i + 1])); dr.appendChild(c); } daily.appendChild(dr);
      const db = el('button', 'cb-cta y pulse', d ? (left ? 'Resume run · battle ' + (left + 1) : 'Start run') : 'Start run'); if (d && d.done) { db.disabled = true; db.textContent = 'Come back tomorrow'; }
      db.onclick = async () => { db.disabled = true; sfx('ok'); const r = await CBS.dailyStart(); if (!r) { db.textContent = 'Could not start (sign in / update database)'; return; } if (r.done) return setup(); startDaily(sel, r.wins); }; const ac = el('div', 'act'); ac.appendChild(db); daily.appendChild(ac); pane.appendChild(daily);
    }]]);
  }
  function startStage(ids, n) { const st = CBPVE.STAGES[n - 1]; start(ids, st.lv, { kind: 'adv', stage: n, label: st.name, foe: CBPVE.stageTeam(n) }); }
  function startDaily(ids, wins) { const e = CBPVE.dailyTeam(CBS.today(), wins); start(ids, e.lv, { kind: 'daily', i: wins, ids, label: 'Gauntlet ' + (wins + 1) + '/5', foe: e.team }); }
  async function endPve() {
    const w = B.winner, win = w === '0', P = PVE, ov = el('div', 'cb-ov'), draw = w === 'draw';
    ov.innerHTML = `<h1 style="color:${draw ? '#ffd24a' : win ? '#6bff7a' : '#ff5a64'}">${draw ? 'DRAW' : win ? (P.kind === 'adv' && CBPVE.STAGES[P.stage - 1].boss ? 'BOSS DEFEATED!' : 'VICTORY!') : 'DEFEAT'}</h1><div>${P.label} · ${B.round} rounds</div><div id="cbrw" style="font-size:18px;color:#ffd24a;min-height:44px;text-align:center">…</div>`;
    const bar = el('div', 'cb-bar2'); ov.appendChild(bar); root.appendChild(ov); sfx(win ? 'ok' : 'back');
    const t = () => document.getElementById('cbrw'), btn = (txt, cls, f) => { const b = el('button', cls || '', txt); b.onclick = f; bar.appendChild(b); };
    const sel = P.kind === 'daily' ? P.ids : mySel;
    if (P.kind === 'adv') {
      let res = null; if (win) res = await CBS.advClear(P.stage);
      const d = t(); if (d) d.innerHTML = !win ? 'Try a different team or hands.' : !res.ok ? (res.error === 'too_fast' ? 'No reward: stages cleared too quickly.' : 'Could not record the clear (' + res.error + ').') : res.first ? `Stage cleared! +${res.gain} 🪙` : 'Cleared again (rewards are for the first clear).';
      if (win && P.stage < CBPVE.STAGES.length) btn('Next stage', 'go', () => startStage(sel, P.stage + 1)); btn(win ? 'Replay' : 'Retry', win ? '' : 'go', () => startStage(sel, P.stage)); btn('Map', '', () => { tab = 'adventure'; setup(); });
    } else {
      const res = await CBS.dailyEnd2(win), d = t();
      if (!res.ok) { d && (d.textContent = 'Could not record this battle (' + res.error + ').'); btn('Back', '', () => { tab = 'adventure'; setup(); }); return; }
      if (res.done) { d && (d.innerHTML = res.wins >= 5 ? `GAUNTLET CLEARED! 5/5<br>+${res.reward} 🪙` : `Run over: ${res.wins} / 5 wins<br>+${res.reward} 🪙`); btn('Back', 'go', () => { tab = 'adventure'; setup(); }); }
      else { d && (d.textContent = `${res.wins} / 5 wins. Next enemy is stronger.`); btn('Next battle', 'go', () => startDaily(sel, res.wins)); btn('Stop here', '', () => CBS.dailyEnd().then(() => { tab = 'adventure'; setup(); })); }
    }
  }
  // ---- ranked online --------------------------------------------------------------------------------------------------
  function clearTimer() { clearInterval(tmr_i); tmr_i = 0; tmr = 0; }
  let tmr_i = 0;
  const sig = () => { let t = B.round + '|' + B.rs + '|'; B.teams.forEach(x => { t += x.energy + ':' + x.fighters.map(f => f.hp + ',' + f.shield + ',' + f.hype + ',' + (f.alive ? 1 : 0)).join(';') + '|'; }); let h = 2166136261; for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
  const cleanPicks = a => { if (!Array.isArray(a) || a.length > 12) throw new Error('bad picks'); return a.map(p => { if (!p || !/^[01]\.[0-2]\.[0-3]$/.test(String(p.uid))) throw new Error('bad pick'); const ok = v => v === null || v === undefined || Number.isInteger(v) && v >= 0 && v <= 2; if (!ok(p.tgt) || !ok(p.extra)) throw new Error('bad target'); const o = { uid: String(p.uid), tgt: p.tgt === undefined ? null : p.tgt }; if (p.extra !== undefined && p.extra !== null) o.extra = p.extra; return o; }); };
  const TIERS = [[0, 'BRONZE', '#c9803a'], [900, 'SILVER', '#cfd6e6'], [1100, 'GOLD', '#ffd24a'], [1300, 'PLATINUM', '#4af2ff'], [1500, 'DIAMOND', '#7aa8ff'], [1700, 'LEGEND', '#ff7ad9']];
  function tierOf(r) { let i = 0; TIERS.forEach((t, k) => { if (r >= t[0]) i = k; }); const t = TIERS[i], n = TIERS[i + 1]; return { name: t[1], c: t[2], next: n ? n[1] : null, pct: n ? Math.max(4, Math.round(100 * (r - t[0]) / (n[0] - t[0]))) : 100, need: n ? n[0] - r : 0 }; }
  function rankedTab(box) {
    const sel = G && G.sel && G.sel.length === 3 ? G.sel.slice() : randomIds(Date.now() & 0xffff, 3); G = Object.assign(G || {}, { sel });
    const head = el('div', 'rk'); head.style.setProperty('--c', '#9aa4c4');
    head.innerHTML = '<div class="em"><svg viewBox="0 0 100 116" fill="none"><path d="M50 4 94 20v40c0 28-20 46-44 54C26 106 6 88 6 60V20z" fill="#150a2e" stroke="currentColor" stroke-width="5"/><path d="M50 18 80 29v30c0 19-13 32-30 38C33 91 20 78 20 59V29z" fill="currentColor" opacity=".25"/></svg><div class="tn" id="cbrt">UNRANKED</div></div><div class="inf"><div class="tier" id="cbrx">YOUR RATING</div><div class="big" id="cbrr">…<small>RATING</small></div><div class="wl" id="cbrs"></div><div class="pb"><i id="cbrp"></i></div><div class="nx" id="cbrn"></div></div>';
    const team = el('div', 'cb-team'), status = el('div', 'cb-note', ''), go = el('button', 'cb-cta pulse', 'Find match'), stop = el('button', 'x', 'Cancel');
    stop.style.display = status.style.display = 'none';
    const t = myTeam(sel); t.forEach((f, k) => { const d = el('div', 'sq sm'); d.style.setProperty('--c', CLS[f.cls]); d.innerHTML = `<span class="sn">${k + 1}</span><img class="spr" src="${sprite(f.id)}" alt=""><div class="cl">${f.cls.toUpperCase()}</div>`; const m = el('div', 'mini'); f.cards.concat(CB.SIG_BY[f.id] ? [CB.SIG_BY[f.id].id] : []).forEach(c => { const i = el('img'); i.src = 'cards/' + String(c).padStart(3, '0') + '.webp'; i.onerror = () => i.remove(); m.appendChild(i); }); d.appendChild(m); team.appendChild(d); });
    const tip = el('div', '', 'Your ranked squad is the one picked on the Battle tab, with your saved hands. Win +40 🪙, lose +10 🪙.');
    tip.style.cssText = 'font-size:12px;opacity:.75;max-width:560px;text-align:center';
    const act = el('div', 'cb-act'), bar = el('div', 'r'); bar.append(go, stop); act.append(status, bar);
    const lbList = (pane, getter, fmt, empty) => { const pg = pager({ cols: 1, rowH: 34, gap: 5, items: [], cls: 'rows lbr' }); pane.appendChild(pg.el); getter().then(l => { const rows = (Array.isArray(l) ? l : []).map(fmt); pg.set(rows.length ? rows : [el('div', 'row', empty)]); }); };
    box.classList.add('rkpage'); const play = el('div', 'rkp'); play.append(head, team, tip, act);
    const lists = el('div', 'rklists'), mk = (t, g, f, e) => { const p = el('div', 'rkl', '<h4>' + t + '</h4>'); lbList(p, g, f, e); return p; };
    lists.append(mk('Top players', () => CBNET.board(), (x, k) => el('div', 'row' + (k < 3 ? ' top' + (k + 1) : ''), `<span><span class="rkn">${k + 1}</span><b>${x.name}</b></span><span><b>${x.rating}</b> <small>${x.wins}W ${x.losses}L</small></span>`), 'No ranked matches yet. Be the first!'), mk('My matches', () => CBNET.history(), x => el('div', 'row ' + (x.won ? 'w' : 'l'), `<span>${x.won ? 'Victory' : 'Defeat'} vs <b>${x.opponent}</b></span><span style="color:${x.delta >= 0 ? '#6bff7a' : '#ff5a64'}"><b>${x.delta >= 0 ? '+' : ''}${x.delta}</b></span>`), 'Nothing yet.')); box.append(play, lists);
    CBNET.rating().then(r => { const a = document.getElementById('cbrr'); if (!a) return; if (!r) { a.innerHTML = '<span style="font-size:20px">' + (CBNET.live() ? 'Needs update' : 'Sign in to play') + '</span>'; return; } const ti = tierOf(r.rating); head.style.setProperty('--c', ti.c); a.innerHTML = r.rating + '<small>RATING</small>'; document.getElementById('cbrt').textContent = ti.name; document.getElementById('cbrx').textContent = ti.name + ' TIER'; document.getElementById('cbrs').textContent = `${r.wins}W – ${r.losses}L` + (r.rank ? ` · rank #${r.rank}` : ' · unranked'); setTimeout(() => { const p = document.getElementById('cbrp'); if (p) p.style.width = ti.pct + '%'; }, 60); document.getElementById('cbrn').textContent = ti.next ? ti.need + ' more to ' + ti.next : 'Top tier reached'; });
    go.onclick = () => {
      sfx('ok'); go.style.display = 'none'; stop.style.display = status.style.display = ''; status.textContent = 'Connecting…';
      const mine = myTeam(sel);
      CBNET.find({ team: mine.map(f => ({ id: f.id, sv: (typeof skinOn === 'function' && skinOn(f.id)) ? 1 : 0, cards: f.cards })), onStatus: s => { status.textContent = s; }, onFail: msg => { if (!root) return; status.style.display = ''; status.textContent = msg; go.style.display = ''; stop.style.display = 'none'; }, onMatch: m => startRanked(m, mine) });
    };
    stop.onclick = () => { CBNET.cancel(); sfx('back'); setup(); };
  }
  function startRanked(m, mine) {
    if (!root) return m.close();
    let oppT; try { oppT = m.opp.team.map(x => { const f = FI.find(z => z.id === x.id); if (!f) throw new Error('unknown fighter'); return Object.assign({}, f, { cards: x.cards }); }); if (new Set(oppT.map(f => f.id)).size !== 3) throw new Error('duplicate fighter'); CB.validateTeam(oppT); } catch (e) { m.close(); tab = 'ranked'; setup(); const n = root.querySelector('.cb-setup'); n && n.prepend(el('div', 'cb-note', 'The opponent sent an invalid team. Match cancelled.')); return; }
    ME = m.side; level = 'ranked'; mySel = mine.map(f => f.id); clearTimer();
    NET = { m, mine, inbox: {}, hashes: {}, wait: null, over: false, reported: false, oppSv: {} }; m.opp.team.forEach(x => { NET.oppSv[x.id] = !!x.sv; });
    const teams = ME === 0 ? [mine, oppT] : [oppT, mine];
    B = CB.create(teams[0], teams[1], m.seed);
    m.on(d => { if (!NET || NET.m !== m) return; if (d.t === 'p' && Number.isInteger(d.r)) { NET.inbox[d.r] = d.picks; } else if (d.t === 'h' && Number.isInteger(d.r)) { NET.hashes[d.r] = d.h; } else if (d.t === 'q') { NET.oppQuit = true; } if (NET.wait) NET.wait(); });
    m.onclose = () => { if (NET && NET.m === m) { NET.oppGone = true; if (NET.wait) NET.wait(); else if (!busy && B && !B.winner) oppLeft(); } };
    queued = []; pending = null; busy = false; skip = false; view = null; build(); sync(); refresh();
    document.querySelectorAll('.cbu').forEach((u, k) => { const side = u.classList.contains('foe') ? 1 : 0; u.querySelector('.mv').animate([{ transform: `translateX(${side ? 120 : -120}px)`, opacity: 0 }, { transform: 'translateX(0)', opacity: 1 }], { duration: 520, delay: (k >> 1) * 120, easing: 'ease-out', fill: 'backwards' }); });
    startTimer();
  }
  function startTimer() { clearTimer(); tmr = 60; tmr_i = setInterval(() => { if (!NET || busy || !B || B.winner) return; tmr--; if (tmr <= 0) { clearTimer(); if (!queued.length) { try { queued = CB.autoPick(B, ME, Math.random); } catch (e) { queued = []; } } netFight(); return; } refresh(); }, 1000); }
  function oppLeft() { if (!NET || NET.over) return; NET.over = true; NET.forfeitWin = true; B.winner = String(ME); end(); }
  async function netFight() {
    if (!NET || busy || B.winner) return; pending = null; busy = true; skip = false; clearTimer(); window.CBFX && CBFX.mute(false);
    const mine = queued, r = B.round; lastPlayed = mine.map(p => ({ p, i: qinfo(p) })); queued = [];
    try { CB.checkPicks(B, ME, mine); } catch (e) { busy = false; queued = mine; flash(e.message); startTimer(); return refresh(); }
    NET.m.send({ t: 'p', r, picks: cleanPicks(mine) }); refresh({ live: true }); flash('Waiting for your opponent…');
    const t0 = Date.now();
    while (NET && !NET.inbox[r] && !NET.oppGone && !NET.oppQuit && Date.now() - t0 < 80000) await new Promise(res => { NET.wait = res; setTimeout(res, 500); });
    if (!NET) return; NET.wait = null;
    if (!NET.inbox[r]) { busy = false; return oppLeft(); }
    let theirs; try { theirs = cleanPicks(NET.inbox[r]); CB.checkPicks(B, 1 - ME, theirs); } catch (e) { busy = false; return oppLeft(); }
    enemyPlan = theirs; lockedMine = mine; refresh({ live: true }); await new Promise(res => setTimeout(res, 1200));
    let evs; try { evs = CB.resolveRound(B, ME === 0 ? mine : theirs, ME === 0 ? theirs : mine); } catch (e) { busy = false; enemyPlan = null; return oppLeft(); } enemyPlan = null; lockedMine = [];
    const h = sig(); NET.m.send({ t: 'h', r, h });
    refresh({ live: true }); await playback(evs); busy = false; sync(); refresh();
    for (let i = 0; i < 20 && NET && NET.hashes[r] === undefined && !NET.oppGone; i++) await new Promise(res => setTimeout(res, 150));
    if (!NET) return;
    if (NET.hashes[r] !== undefined && NET.hashes[r] !== h) { NET.over = true; NET.desync = true; B.winner = B.winner || 'draw'; return end(); }
    if (B.winner) return end();
    startTimer();
  }
  function quitRanked() { if (!NET) return; NET.m.send({ t: 'q' }); B.winner = String(1 - ME); NET.quit = true; end(); }
  async function endRanked() {
    const w = B.winner, me = w === String(ME), dr = w === 'draw', n = NET, ov = el('div', 'cb-ov'); clearTimer(); n.over = true;
    const col = dr ? '#ffd24a' : me ? '#6bff7a' : '#ff5a64';
    ov.innerHTML = `<h1 style="color:${col}">${n.desync ? 'OUT OF SYNC' : dr ? 'DRAW' : me ? 'VICTORY!' : 'DEFEAT'}</h1><div>${n.desync ? 'The two games disagreed, so this match is not counted.' : n.forfeitWin ? 'Your opponent left the match.' : n.quit ? 'You left the match.' : B.round + ' rounds'}</div><div id="cbrw" style="font-size:18px;color:#ffd24a;min-height:48px;text-align:center">Confirming result…</div>`;
    const a = el('button', 'go', 'Back to Ranked'), c = el('button', 'x', 'Back to game'); a.onclick = () => { tab = 'ranked'; setup(); }; c.onclick = close; const r = el('div', 'cb-bar2'); r.append(a, c); ov.appendChild(r); root.appendChild(ov); sfx(me ? 'ok' : 'back');
    try { n.m.close(); } catch (e) {}
    const t = () => document.getElementById('cbrw'); if (n.desync || dr) { t() && (t().textContent = 'No rating change.'); return; }
    if (n.reported) return; n.reported = true;
    const res = await CBNET.report(n.m, me, Math.max(1, Math.min(40, B ? B.round : 1)), n.mine.map(f => ({ f: f.id, c: f.cards })), n.forfeitWin);
    const d = t(); if (!d) return;
    if (res.status === 'confirmed') { d.innerHTML = `${res.delta >= 0 ? '+' : ''}${res.delta} rating → <b>${res.rating}</b>` + (res.coins ? `<br>+${res.coins} 🪙` : ''); CBS.init(); }
    else if (res.status === 'pending') d.textContent = 'Waiting for your opponent to confirm. Your rating updates soon.';
    else if (res.status === 'disputed') d.textContent = 'Both players reported the same winner, so nothing counted.';
    else if (res.status === 'bad_deck') d.textContent = 'Your team has cards you do not own, so this match was not counted.';
    else d.textContent = 'Could not record the result (' + (res.status || 'error') + ').';
  }

  // ---- battle ---------------------------------------------------------------------------------------------------------------------
  let lastPlayed = [], fly = null, dealt = null;
  let B = null, view = null, queued = [], pending = null, busy = false, level = 'normal', skip = false, mySel = [];
  // ---- turn order strip (PvE): enemy plan is fixed before you pick, so both sides' order can be shown ----
  let enemyPlan = null, lockedMine = [];
  function planEnemy() {
    if (!B || NET || B.winner) return [];
    if (!enemyPlan) { try { enemyPlan = CPU.pick(CB.clone(B), 1, level); } catch (e) { enemyPlan = CB.autoPick(CB.clone(B), 1); } }
    return enemyPlan;
  }
  function orderList(mine) {
    const items = [];
    const add = (side, picks) => picks.forEach((p, k) => { const t = B.teams[side]; const h = t.hand.find(x => x.uid === p.uid); if (h) items.push({ side, h, k, f: t.fighters[h.owner], fi: h.owner }); });
    add(ME, mine); add(1 - ME, enemyPlan || []);
    items.sort((a, b) => CB.effSpd(b.f) - CB.effSpd(a.f) || B.tie[b.side][b.f.i] - B.tie[a.side][a.f.i] || a.side - b.side || a.k - b.k);
    return items;
  }
  function renderOrder() {
    const q = document.getElementById('cbqs'); if (!q) return;
    let el = document.getElementById('cbto');
    if (!el) { el = document.createElement('div'); el.id = 'cbto'; q.parentNode.insertBefore(el, q); }
    const show = B && !B.winner && (NET ? (busy && enemyPlan) : !busy);
    if (!show) { el.style.display = 'none'; return; }
    el.style.display = '';
    if (!NET) planEnemy();
    const items = orderList(NET ? lockedMine : queued);
    el.innerHTML = '<span class="to-h">TURN ORDER</span>' + (items.length ? items.map((x, n) => {
      const cid = typeof x.h.card === 'number' ? x.h.card : x.h.card.id, c = BY[cid];
      const f = B.teams[x.side].fighters[x.fi];
      return `<div class="to-i ${x.side === ME ? 'me' : 'foe'}"><b>${n + 1}</b><img class="to-f" src="${sprite(f.id)}" alt=""><img class="to-c" src="cards/${String(cid).padStart(3, '0')}.webp" alt=""><span>${c ? c.name : ''}</span></div>`;
    }).join('') : '<span class="to-e">Pick cards to see the order</span>');
  }
  (function () { const st = document.createElement('style'); st.textContent = '#cbto{display:flex;align-items:center;gap:6px;overflow-x:auto;padding:4px 10px;background:#0b0620cc;border-bottom:1px solid #3a2a6e}.to-h{font:900 10px system-ui;letter-spacing:3px;color:#4af2ff;white-space:nowrap;margin-right:4px}.to-i{position:relative;display:flex;align-items:center;gap:4px;padding:3px 6px 3px 4px;border-radius:8px;background:#1d1140;border:2px solid #6b5cff;white-space:nowrap}.to-i.foe{border-color:#ff5a8a}.to-i b{font:900 12px system-ui;color:#ffd24a;min-width:14px}.to-f{width:26px;height:26px;object-fit:contain}.to-c{width:40px;height:28px;object-fit:cover;border-radius:4px}.to-i span{font:700 11px system-ui;color:#fff;max-width:110px;overflow:hidden;text-overflow:ellipsis}.to-e{font:600 12px system-ui;color:#b9b4e0}'; document.head.appendChild(st); })();
  function start(ids, lv, opt) {
    NET = null; ME = 0; clearTimer(); level = lv; mySel = ids; PVE = opt || null; if (!opt) G = Object.assign(G || {}, { level: lv, sel: ids });
    const mine = myTeam(ids), foeIds = randomIds((Date.now() * 7) >>> 0, 3, ids), foe = opt ? opt.foe : defaultTeam(foeIds);
    B = CB.create(mine, foe, (Date.now() ^ ids.reduce((a, b) => a * 31 + b, 7)) >>> 0);
    if (PVE) { const lb = document.getElementById('cbr'); }
    queued = []; pending = null; busy = false; skip = false; view = null; build(); sync(); refresh();
    document.querySelectorAll('.cbu').forEach((u, k) => { const side = u.classList.contains('foe') ? 1 : 0; u.querySelector('.mv').animate([{ transform: `translateX(${side ? 120 : -120}px)`, opacity: 0 }, { transform: 'translateX(0)', opacity: 1 }], { duration: 520, delay: (k >> 1) * 120, easing: 'ease-out', fill: 'backwards' }); });
  }
  function build() {
    root.innerHTML = ''; root.classList.remove('hub');
    const top = el('div', 'cb-top'); top.innerHTML = '<h2>CARD BATTLE</h2><span id="cbr" style="opacity:.8"></span><span class="cb-sp"></span>';
    dealt = null; lastPlayed = []; fly = null;
    const sk = el('button', '', 'Skip'); sk.id = 'cbsk'; sk.onclick = () => { skip = true; window.CBFX && CBFX.mute(true); dim(false); }; const ex = el('button', 'x', 'Quit'); ex.onclick = () => { if (NET && !B.winner) { if (!confirm('Leave this ranked match? It counts as a loss.')) return; quitRanked(); return; } if (PVE && PVE.kind === 'daily' && !B.winner) { if (!confirm('Leave the gauntlet? Your run ends with the rewards you have earned.')) return; skip = true; window.CBFX && CBFX.mute(true); CBS.dailyEnd().then(() => setup()); return; } if (busy) { skip = true; window.CBFX && CBFX.mute(true); } clearTimer(); NET = null; ME = 0; setup(); };
    top.append(sk, ex); root.appendChild(top);
    const field = el('div', 'cb-field'), body = el('div', 'cb-body'); const mid = el('div', 'cb-mid'); mid.innerHTML = '<div class="cb-log" id="cbl">Pick your cards, then press FIGHT.</div>'; mid.id = 'cbm';
    const stage = el('div', 'cb-stage'); stage.id = 'cbst'; arenaEls(stage);
    SLOTS.forEach((sl, k) => [0, 1].forEach(side => stage.appendChild(unitEl(side, k, sl)))); stage.appendChild(mid); setTimeout(() => window.CBFX && CBFX.attach(stage), 0);
    const bar = el('div', 'cb-bar2'); bar.innerHTML = '<span class="cb-prompt" id="cbp" style="display:none"></span>';
    const clr = el('button', '', 'Clear'); clr.id = 'cbc'; clr.onclick = () => { if (busy) return; queued = []; pending = null; refresh(); };
    const go = el('button', 'go', 'FIGHT!'); go.id = 'cbg'; go.onclick = fight; bar.append(clr, go);
    const hand = el('div', 'cb-hand'); hand.id = 'cbh';
    const qd = el('div', 'cb-q'); qd.innerHTML = '<div class="qe"><b>ENERGY</b><span class="cb-en" id="cbe"></span></div><div class="cb-qs" id="cbqs"></div>';
    field.append(qd, stage, bar); body.append(field, hand); root.appendChild(body);
  }

  function arenaEls(st) {
    const add = (c, h) => { const d = el('div', c, h); st.appendChild(d); return d; };
    add('cb-sky'); add('cb-aur'); add('cb-moon');
    let trees = ''; const T = (x, h, c) => `<polygon points="${x - h * .22},40 ${x},${40 - h} ${x + h * .22},40" fill="${c}"/><polygon points="${x - h * .17},${40 - h * .35} ${x},${40 - h * 1.12} ${x + h * .17},${40 - h * .35}" fill="${c}"/><polygon points="${x - h * .03},${40 - h * 1.08} ${x},${40 - h * 1.12} ${x + h * .03},${40 - h * 1.08}" fill="#fff"/>`;
    [[3, 20], [8, 26], [13, 18], [19, 23], [27, 12], [73, 12], [81, 23], [87, 18], [92, 26], [97, 20], [40, 9], [60, 9]].forEach(([x, h]) => trees += T(x, h, h > 15 ? '#0c0622' : '#1c1040'));
    const sc = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); sc.setAttribute('class', 'cb-scene'); sc.setAttribute('viewBox', '0 0 100 40'); sc.setAttribute('preserveAspectRatio', 'none');
    sc.innerHTML = `<path d="M0 40V24L9 13L16 21L29 6L41 19L55 9L68 22L81 7L93 20L100 15V40Z" fill="#1e1148"/><path d="M26 9L29 6L32 10L30 9.5L29 11L27.5 9.5Z M78 10L81 7L84 11L82 10L81 12L79.5 10.5Z M52 12L55 9L58 13L56 12L55 14L53.5 12.5Z" fill="#e8e4ff"/><path d="M0 40V30Q18 24 38 30T76 28T100 31V40Z" fill="#0f0828"/>${trees}`;
    st.appendChild(sc);
    add('cb-ground'); add('cb-rune me', '<i></i><i></i><i></i>'); add('cb-rune foe', '<i></i><i></i><i></i>');
    const r1 = add('cb-ray'); r1.style.left = '16%'; const r2 = add('cb-ray'); r2.style.left = '62%'; r2.style.animationDelay = '-3s'; r2.style.transform = 'rotate(-13deg)';
    let L = ''; const cols = ['#ff4a5a', '#ffd24a', '#6bff7a', '#4af2ff', '#c05bff']; for (let i = 0; i < 26; i++) { const x = i / 25 * 100, y = 8 + 8 * Math.sin(i / 25 * Math.PI * 4 + 1); L += `<circle cx="${x}%" cy="${y}" r="4.2" fill="${cols[i % 5]}" style="animation-delay:${-(i % 5) * .35}s;filter:drop-shadow(0 0 5px ${cols[i % 5]})"/>`; }
    const lt = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); lt.setAttribute('class', 'cb-lights'); lt.innerHTML = `<path d="M0 8 ${Array.from({ length: 26 }, (_, i) => `L${i / 25 * 1000} ${8 + 8 * Math.sin(i / 25 * Math.PI * 4 + 1)}`).join(' ')}" stroke="#000a" stroke-width="2" fill="none" vector-effect="non-scaling-stroke" transform="scale(.001 1)" style="display:none"/>` + L; st.appendChild(lt);
    add('cb-vig'); add('cb-dimmer');
  }
  const SLOTS = [{ x: 36, b: 9, k: 1 }, { x: 24, b: 21, k: .9 }, { x: 12, b: 33, k: .8 }];
  function unitEl(side, i, sl) {
    const f = B.teams[side].fighters[i], mineU = side === ME, d = el('div', 'cbu' + (mineU ? '' : ' foe'));
    d.id = 'cbf' + side + '_' + i; d.style.left = (mineU ? sl.x : 100 - sl.x) + '%'; d.style.bottom = sl.b + '%'; d.style.zIndex = 100 - sl.b;
    d.style.setProperty('--sz', `calc(var(--u) * ${sl.k})`);
    d.innerHTML = `<div class="plate"><div class="cl" style="color:${CLS[f.cls]}">${f.cls.toUpperCase()}</div><div class="cb-chips"></div><div class="cb-bar"><i class="lag"></i><i class="hp"></i><i class="sh"></i></div><div class="cb-hp"></div><div class="cb-hy"><i></i></div><span class="qm"></span></div><div class="arrow">▼</div><div class="mv"><div class="shadow"></div><div class="ko"><div class="bob" style="animation-delay:${-(i * 0.6 + side * 0.9)}s"><img class="spr" src="${sprite(f.id, mineU ? undefined : !!(NET && NET.oppSv && NET.oppSv[f.id]))}" alt=""></div></div></div>`;
    d.onclick = () => pickTarget(side, i); return d;
  }
  const spr = (side, i) => { const id = B.teams[side].fighters[i].id; return sprite(id, side === ME ? undefined : !!(NET && NET.oppSv && NET.oppSv[id])); };
  function qinfo(p) { try { const l = CB.legal(B, ME).find(x => x.uid === p.uid); return l ? { card: BY[l.card], owner: l.owner, cost: l.cost } : null; } catch (e) { return null; } }
  function renderQ() {
    renderOrder();
    const qs = document.getElementById('cbqs'); if (!qs) return; qs.innerHTML = '';
    if (!busy) lastPlayed = [];
    const items = (busy ? lastPlayed : queued.map(p => ({ p, i: qinfo(p) }))).filter(x => x.i);
    if (pending && !busy) { const i = qinfo(pending.p); if (i) items.push({ p: pending.p, i, pend: true }); }
    const mk = (x, k) => {
      const c = x.i.card, p = x.p, d = el('div', 'qc' + (x.pend ? ' pend' : busy ? ' played' : '')); d.dataset.uid = p.uid; d.dataset.card = c.id; d.style.setProperty('--rar', RAR[c.rarity]);
      let tg = `<img src="${sprite(B.teams[ME].fighters[x.i.owner].id)}" alt="">`;
      if (p.tgt != null) tg += `<span>›</span><img src="${spr(c.tgt === 'E' ? 1 - ME : ME, p.tgt)}" alt="">`;
      else if (x.pend) tg += '<span>› ?</span>';
      else tg += `<span>${c.tgt === 'S' ? 'SELF' : (c.tgt || '').startsWith('E') ? 'ALL FOES' : 'ALLIES'}</span>`;
      if (p.extra != null) tg += `<span>+</span><img src="${spr(ME, p.extra)}" alt="">`;
      d.innerHTML = `<div class="qa"><img src="cards/${String(c.id).padStart(3, '0')}.webp" alt="" onerror="this.style.display='none'"></div><div class="qk">${k + 1}</div><div class="qcost">${x.i.cost}</div><div class="qnm">${c.name}</div><div class="qtg">${tg}</div>`;
      if (!busy) d.onclick = () => { if (x.pend) { pending = null; } else { const qi = queued.findIndex(q => q.uid === p.uid); if (qi >= 0) queued.splice(qi, 1); } sfx('back'); refresh(); };
      return d;
    };
    items.forEach((x, k) => qs.appendChild(mk(x, k)));
    for (let k = items.length; k < Math.max(3, items.length); k++) qs.appendChild(el('div', 'qempty', String(k + 1)));
    if (fly) { const c = qs.querySelector('.qc[data-uid="' + fly.uid + '"]'); if (c && c.animate && !skip && fly.r) { const r = c.getBoundingClientRect(), dx = fly.r.left + fly.r.width / 2 - (r.left + r.width / 2), dy = fly.r.top + fly.r.height / 2 - (r.top + r.height / 2); c.animate([{ transform: `translate(${dx}px,${dy}px) scale(${Math.min(1.8, fly.r.width / r.width)}) rotate(-6deg)`, opacity: .85 }, { transform: 'none', opacity: 1 }], { duration: 340, easing: 'cubic-bezier(.2,.9,.3,1.12)' }); } fly = null; }
  }
  function sync() { view = B.teams.map(t => t.fighters.map(f => ({ hp: f.hp, alive: f.alive }))); }
  function refresh(opt) {
    opt = opt || {};
    document.getElementById('cbr').textContent = (NET ? 'RANKED vs ' + NET.m.oppName + '  ·  ' : PVE ? PVE.label + '  ·  ' : '') + 'Round ' + B.round + (B.round >= B.rules.fatigueFrom ? '  ·  OVERTIME' : '') + (NET && tmr > 0 && !busy && !B.winner ? '  ·  ⏱ ' + tmr : '');
    const energyLeft = B.winner ? 0 : B.teams[ME].energy - spentNow();
    document.getElementById('cbe').innerHTML = Array.from({ length: Math.max(B.teams[ME].energy, 3) }, (_, i) => `<i class="${i < energyLeft ? '' : 'off'}"></i>`).join('') + `<em>${energyLeft}<small>/${Math.max(B.teams[ME].energy, 3)}</small></em>`;
    [0, 1].forEach(s => B.teams[s].fighters.forEach(f => {
      const d = document.getElementById('cbf' + s + '_' + f.i), v = view[s][f.i], live = opt.live;
      const hp = live ? v.hp : f.hp, alive = live ? v.alive : f.alive;
      d.classList.toggle('dead', !alive); d.querySelector('.hp').style.width = d.querySelector('.lag').style.width = Math.max(0, 100 * hp / f.maxHp) + '%';
      d.querySelector('.sh').style.width = Math.min(100, 100 * (f.shield + f.shieldOld) / f.maxHp) + '%';
      d.querySelector('.cb-hp').textContent = Math.max(0, Math.round(hp)) + ' / ' + f.maxHp + ((f.shield + f.shieldOld) ? '   🛡' + (f.shield + f.shieldOld) : '');
      d.querySelector('.cb-hy i').style.width = f.hype + '%';
      d.querySelector('.qm').textContent = s === ME ? queued.map((q, k) => { const h = B.teams[ME].hand.find(x => x.uid === q.uid); return h && h.owner === f.i ? '▶' + (k + 1) : ''; }).filter(Boolean).join(' ') : '';
      d.querySelector('.cb-chips').innerHTML = f.st.filter(x => ST_LABEL[x.k] || x.k === 'atkmod' || x.k === 'spdmod' || x.k === 'incomingreduce' || x.k === 'dmgoutmod' || x.k === 'accmod').map(x => {
        let l = ST_LABEL[x.k], good; if (l) { good = l[1]; l = l[0]; } else { good = (x.k === 'atkmod' || x.k === 'incomingreduce') ? (x.pct > 0 ? 1 : 0) : (x.k === 'spdmod' ? (x.pct > 0 ? 1 : 0) : 0); l = { atkmod: 'ATK', spdmod: 'SPD', incomingreduce: 'DEF', dmgoutmod: 'WEAK', accmod: 'AIM' }[x.k] + (x.pct ? (x.pct > 0 ? '+' : '') + x.pct + '%' : ''); }
        if (x.k === 'anger') l += ' ×' + x.stacks; return `<span class="${good ? 'g' : ''}">${l}</span>`; }).join('') + (B.teams[s].intern && f.i === 0 ? '<span class="g">INTERN</span>' : '');
      d.classList.toggle('t', !!pending && !B.winner && alive && ((pending.need === 'E' && s !== ME) || ((pending.need === 'A' || pending.need === 'X') && s === ME)));
    }));
    const hand = document.getElementById('cbh'); hand.innerHTML = '';
    if (!B.winner) {
      const leg = CB.legal(B, ME), spent = spentNow();
      const fresh = dealt !== B.round; dealt = B.round; let dk = 0;
      leg.forEach(l => {
        if (queued.some(q => q.uid === l.uid) || (pending && pending.p.uid === l.uid)) return;
        const c = BY[l.card], qi = -1; const e = cardEl(c, B.teams[ME].fighters[l.owner].id, qi >= 0 ? 'q' : '');
        const cost = l.cost; e.querySelector('.cs').textContent = cost; if (cost !== c.cost) e.querySelector('.cs').style.borderColor = cost > c.cost ? '#ff5a64' : '#6bff7a';
        const afford = qi >= 0 || (cost <= B.teams[ME].energy - spent && l.playable);
        if (!afford || busy) e.classList.add('na');
        if (qi >= 0) e.appendChild(el('div', 'qn', String(qi + 1)));
        e.onclick = ev => { if (e._lp) { e._lp = 0; return; } tapCard(l, ev); };
        e.oncontextmenu = ev => { ev.preventDefault(); window.CBWIKI && CBWIKI.openCard(c.id); };
        { let lt = 0; e.addEventListener('touchstart', () => { clearTimeout(lt); lt = setTimeout(() => { e._lp = 1; window.CBWIKI && CBWIKI.openCard(c.id); }, 480); }, { passive: true }); ['touchend', 'touchmove', 'touchcancel'].forEach(n => e.addEventListener(n, () => clearTimeout(lt), { passive: true })); }
        if (fresh && !skip) { e.classList.add('deal'); e.style.animationDelay = (dk++ * 70) + 'ms'; }
        hand.appendChild(e);
      });
    }
    renderQ();
    const pr = document.getElementById('cbp'); pr.style.display = pending ? '' : 'none'; if (pending) pr.textContent = pending.msg;
    document.getElementById('cbg').disabled = busy || !!B.winner; document.getElementById('cbc').disabled = busy || !queued.length && !pending; document.getElementById('cbsk').style.display = busy ? '' : 'none';
    document.getElementById('cbg').textContent = queued.length ? 'FIGHT!' : 'PASS (no cards)'; document.getElementById('cbg').classList.toggle('rdy', queued.length > 0 && !busy);
  }
  function spentNow() { if (!queued.length) return 0; try { return CB.checkPicks(B, ME, queued); } catch (e) { return 0; } }
  function tapCard(l, ev) {
    if (busy || B.winner) return;
    const from = ev && ev.currentTarget && ev.currentTarget.getBoundingClientRect ? ev.currentTarget.getBoundingClientRect() : null;
    const qi = queued.findIndex(q => q.uid === l.uid);
    if (qi >= 0) { queued.splice(qi, 1); pending = null; sfx('back'); return refresh(); }
    const c = BY[l.card]; if (!l.playable) return flash('That fighter is silenced');
    if (l.cost > B.teams[ME].energy - spentNow()) return flash('Not enough energy');
    sfx('ok'); fly = from ? { uid: l.uid, r: from } : null;
    const p = { uid: l.uid, tgt: null }, needExtra = c.fx.some(o => o.k === 'forcetarget' || o.k === 'transfershield');
    if (c.tgt === 'E') pending = { p, need: 'E', msg: 'Pick an enemy for ' + c.name, extra: needExtra, card: c };
    else if (c.tgt === 'A') pending = { p, need: 'A', msg: 'Pick an ally for ' + c.name, extra: needExtra, card: c };
    else if (needExtra) pending = { p, need: 'X', msg: 'Pick an ally for ' + c.name, card: c };
    else { queued.push(p); pending = null; }
    refresh();
  }
  function pickTarget(side, i) {
    if (!pending || busy) return; const p = pending.p, f = B.teams[side].fighters[i]; if (!f.alive) return;
    if (pending.need === 'E' && side !== ME) { p.tgt = i; if (pending.extra) { pending = { p, need: 'X', msg: 'Now pick your ally', card: pending.card }; return refresh(); } }
    else if (pending.need === 'A' && side === ME) { p.tgt = i; if (pending.extra) { pending = { p, need: 'X', msg: 'Now pick the second ally', card: pending.card }; return refresh(); } }
    else if (pending.need === 'X' && side === ME) { p.extra = i; if (p.tgt === null && !pending.card.tgt.startsWith('E') && pending.card.tgt !== 'A') p.tgt = null; }
    else return;
    queued.push(p); pending = null; sfx('ok'); refresh();
  }
  function flash(m) { const l = document.getElementById('cbl'); if (l) l.innerHTML = '<b>' + m + '</b>'; sfx('back'); }

  async function fight() {
    if (NET) return netFight();
    if (busy || B.winner) return; pending = null; busy = true; skip = false; window.CBFX && CBFX.mute(false);
    const picks1 = planEnemy(); enemyPlan = null;
    let evs; const mine = queued; lastPlayed = mine.map(p => ({ p, i: qinfo(p) })); queued = [];
    try { evs = CB.resolveRound(B, mine, picks1); } catch (e) { busy = false; flash(e.message); return refresh(); }
    refresh({ live: true }); await playback(evs); busy = false; sync(); refresh();
    if (B.winner) end();
  }
  const D = ms => skip ? 0 : ms;
  const unit = (s, i) => document.getElementById('cbf' + s + '_' + i);
  const stageEl = () => document.getElementById('cbst');
  const FX = () => (window.CBFX && !skip) ? window.CBFX : null;
  const mvOf = u => u && u.querySelector('.mv'), koOf = u => u && u.querySelector('.ko');
  function anim(e, kf, o) { if (skip || !e || !e.animate) return Promise.resolve(); try { return e.animate(kf, o).finished.catch(() => {}); } catch (x) { return Promise.resolve(); } }
  function ctr(e) { const r = e.getBoundingClientRect(), sr = stageEl().getBoundingClientRect(); return { x: r.left + r.width / 2 - sr.left, y: r.top + r.height * 0.55 - sr.top }; }
  const at = (s, i) => { const u = unit(s, i); return u ? ctr(mvOf(u)) : null; };
  let cur = { style: 'slash', col: '#ffb347', ult: false, hits: 1 };
  const STYLE = { Rusher: 'slash', Brawler: 'smash', Tank: 'bash', Caster: 'magic', Angel: 'magic' };
  function stageShake(power) { anim(stageEl(), [{ transform: 'translate(0,0)' }, { transform: `translate(${power}px,${-power}px)` }, { transform: `translate(${-power}px,${power * .6}px)` }, { transform: `translate(${power * .6}px,${power * .4}px)` }, { transform: `translate(${-power * .3}px,0)` }, { transform: 'translate(0,0)' }], { duration: 380 }); }
  function flashStage(col) { const st = stageEl(); if (!st || skip) return; const d = el('div', 'cb-ult'); if (col) d.style.background = col; st.appendChild(d); anim(d, [{ opacity: 0 }, { opacity: .85, offset: .25 }, { opacity: 0 }], { duration: 520 }).then(() => d.remove()); }
  function dim(on) { const d = document.querySelector('.cb-dimmer'); if (d) d.style.opacity = on ? '.62' : '0'; }
  async function banner(name, col) { const st = stageEl(); if (!st || skip) return; const b = el('div', 'cb-banner', `<small>ULTIMATE</small><b>${name.toUpperCase()}</b>`); b.style.setProperty('--c', col); st.appendChild(b);
    await anim(b, [{ transform: 'translateX(-110%)', opacity: 0 }, { transform: 'translateX(0)', opacity: 1, offset: .16 }, { transform: 'translateX(2%)', opacity: 1, offset: .82 }, { transform: 'translateX(110%)', opacity: 0 }], { duration: 1100, easing: 'ease-out' }); b.remove(); }
  function hitReact(s, i, big) {
    const u = unit(s, i), k = koOf(u); if (!k) return; const dir = s ? 1 : -1, p = at(s, i), g = FX();
    anim(k, [{ transform: 'translateX(0)', filter: 'brightness(1)' }, { transform: `translateX(${dir * (big ? 30 : 16)}px) rotate(${dir * 5}deg)`, filter: 'brightness(2.6) saturate(.3)', offset: .2 }, { transform: 'translateX(0)', filter: 'brightness(1)' }], { duration: big ? 460 : 330, easing: 'ease-out' });
    if (g && p) { const pw = (cur.ult ? 2.3 : big ? 1.7 : 1.2); g.impact(p.x, p.y, { color: cur.col, power: pw, style: cur.style });
      if (cur.style === 'slash') { g.slash(p.x, p.y, { color: cur.col, flip: !!s, len: 70 + 30 * pw }); if (big) g.slash(p.x, p.y, { color: '#fff', flip: !s, len: 60 }); }
      if (cur.style === 'magic' && !cur.ult && Math.random() < .5) g.lightning({ x: p.x, y: p.y - 140 }, p, { color: cur.col, dur: .2 });
      stageShake(big ? (cur.ult ? 9 : 6) : 2.5); }
  }
  async function trail(att, ms, col) {          // afterimages of the fighter while it dashes
    const g = FX(); if (!g) return; const img = att.querySelector('img.spr'), sr = stageEl().getBoundingClientRect(), flip = att.classList.contains('foe'); const t0 = performance.now();
    await new Promise(res => { const iv = setInterval(() => { if (performance.now() - t0 > ms || skip) { clearInterval(iv); return res(); } const r = img.getBoundingClientRect(); g.ghost(img, { x: r.left - sr.left, y: r.top - sr.top, w: r.width, h: r.height }, col, flip); }, 32); });
  }
  async function lunge(att, to, far, col) {
    const mv = mvOf(att); if (!mv) return () => Promise.resolve(); const a = ctr(mv), dx = to.x - a.x, dy = to.y - a.y, r = far ? 0.9 : 0.8, ox = Math.sign(dx) * -34;
    const f = { transform: `translate(${dx * r + ox}px,${dy * r}px) scale(1.14)` };
    trail(att, 300, col);
    await anim(mv, [{ transform: 'translate(0,0) scale(1)' }, { transform: `translate(${dx * .25}px,${dy * .25 - 34}px) scale(1.06)`, offset: .45 }, f], { duration: 300, easing: 'cubic-bezier(.3,0,.8,1)', fill: 'forwards' });
    return async () => { trail(att, 220, col); await anim(mv, [f, { transform: 'translate(0,0) scale(1)' }], { duration: 300, easing: 'ease-out' }); mv.getAnimations().forEach(x => x.cancel()); };
  }
  async function hop(att) { const mv = mvOf(att); await anim(mv, [{ transform: 'translateY(0) scale(1)' }, { transform: 'translateY(-30px) scale(1.1,.92)', offset: .5 }, { transform: 'translateY(0) scale(1)' }], { duration: 420, easing: 'ease-out' }); }

  async function playback(evs) {
    const groups = []; let c0 = null;
    for (const e of evs) { if (e.t === 'play') { c0 = { play: e, list: [] }; groups.push(c0); } else { if (!c0) { c0 = { play: null, list: [] }; groups.push(c0); } c0.list.push(e); } }
    for (const g of groups) await playGroup(g);
  }
  async function playGroup(g) {
    const log = document.getElementById('cbl'); let back = null, raised = [];
    if (g.play) {
      if (!skip) tone(240, 900, 0.2, 'sawtooth', 0.045);
      const e = g.play, c = BY[e.card], who = B.teams[e.side].fighters[e.f], att = unit(e.side, e.f), fxg = FX();
      { const qcs = [...document.querySelectorAll('.qc.played')]; qcs.filter(x => x.classList.contains('on')).forEach(x => { x.classList.remove('on'); x.classList.add('done'); }); if (e.side === ME) { const q = qcs.find(x => +x.dataset.card === e.card && !x.classList.contains('done') && !x.classList.contains('on')); if (q) q.classList.add('on'); } }
      log.innerHTML = (e.side !== ME ? 'Enemy' : 'You') + ' play <b>' + c.name + '</b>';
      document.querySelectorAll('.cbu.act').forEach(x => x.classList.remove('act')); att && att.classList.add('act');
      const col = CLS[c.cls] || '#ffb347', ult = c.cat === 'Ultimate', sty = STYLE[c.cls] || 'slash', hits = Math.max(1, ...c.fx.filter(o => o.k === 'dmg').map(o => o.hits));
      cur = { style: sty, col, ult, hits };
      if (!skip && !ult) { const p = cardEl(c, who.id, 'big'); p.classList.add('cb-pop'); p.style.width = 'min(22vw,100px)'; stageEl().appendChild(p); setTimeout(() => p.remove(), 700); }
      const foes = g.list.filter(x => x.side !== e.side && x.f !== undefined && ['dmg', 'miss', 'evade', 'intercept', 'status', 'stunned', 'fx'].includes(x.t));
      const tg = [...new Set(g.list.filter(x => x.t === 'dmg' && x.side !== e.side).map(x => x.f))];
      const fizz = g.list.some(x => ['stunned', 'silenced', 'disabled'].includes(x.t)), attacks = c.fx.some(o => o.k === 'dmg') && !fizz;
      const a0 = at(e.side, e.f);
      if (ult && !fizz) { dim(true); att.style.zIndex = 160; raised.push(att); banner(c.name, col); if (fxg && a0) fxg.charge(a0.x, a0.y, { color: col, dur: .75, radius: 140 }); stageShake(2); await wait(D(800)); flashStage(); stageShake(8); }
      else await wait(D(350));
      if (fizz) { /* nothing happens */ }
      else if (attacks) {
        const ranged = sty === 'magic', allT = c.tgt === 'EA' || tg.length > 1, t0 = foes.find(x => x.f !== undefined) || null;
        if (ranged) {
          if (fxg && a0) fxg.charge(a0.x, a0.y, { color: col, dur: .3, radius: 70 }); await Promise.all([hop(att), wait(D(300))]);
          const a1 = at(e.side, e.f), targets = allT ? B.teams[1 - e.side].fighters.filter(f => f.alive || true).map(f => at(f.side, f.i)) : [t0 && at(t0.side, t0.f)];
          if (fxg) { targets.filter(Boolean).forEach((p, k) => { if (ult) fxg.beam({ x: a1.x, y: a1.y - 20 }, p, { color: col, width: 34, dur: .7 }); else if ((e.card + k) % 2) fxg.lightning({ x: a1.x, y: a1.y - 20 }, p, { color: col, dur: .34 }); else fxg.bolt({ x: a1.x, y: a1.y - 20 }, p, { color: col }); }); await wait(D(ult ? 420 : 330)); }
        } else if (allT) {
          const pts = B.teams[1 - e.side].fighters.map(f => at(f.side, f.i)), mid = { x: pts.reduce((a, p) => a + p.x, 0) / pts.length, y: pts.reduce((a, p) => a + p.y, 0) / pts.length };
          back = await lunge(att, mid, true, col); if (fxg) { fxg.ring(mid.x, mid.y + 20, col, 200, .7, 9); } stageShake(5);
        } else {
          const tu = t0 ? unit(t0.side, t0.f) : null; if (tu) back = await lunge(att, ctr(mvOf(tu)), false, col); else await hop(att);
        }
      } else {
        if (fxg && a0) fxg.charge(a0.x, a0.y, { color: col, dur: .25, radius: 60 }); await hop(att);
        const dbf = [...new Set(g.list.filter(x => x.side !== e.side && x.f !== undefined && (x.t === 'fx' || x.t === 'status')).map(x => x.f))];
        if (fxg && dbf.length) { const a1 = at(e.side, e.f); await Promise.all(dbf.map(fi => { const p = at(1 - e.side, fi); return p ? fxg.bolt({ x: a1.x, y: a1.y - 20 }, p, { color: '#c05bff', size: 13 }) : 0; })); }
      }
    }
    const multi = cur.hits > 1;
    for (const e of g.list) {
      bsfx(e);
      const v = e.side !== undefined && view[e.side] ? view[e.side][e.f] : null, g2 = FX(), p = v && at(e.side, e.f);
      if (e.t === 'dmg' && v) { v.hp = e.hp; fl(e.side, e.f, '-' + (e.amt + (e.shield || 0)), e.amt ? '#ff6b6b' : '#7ad7ff'); hitReact(e.side, e.f, e.amt >= 40 || cur.ult); if (e.amt >= 40 || cur.ult) await wait(D(70)); }
      else if (e.t === 'heal' && v) { v.hp = Math.min(B.teams[e.side].fighters[e.f].maxHp, v.hp + e.amt); fl(e.side, e.f, '+' + e.amt, '#6bff7a'); g2 && p && g2.heal(p.x, p.y - 10); }
      else if (e.t === 'retaliate' && v) { fl(e.side, e.f, 'RETALIATE', '#c8f4ff'); g2 && p && g2.ring(p.x, p.y, '#c8f4ff', 80, .5, 4); }
      else if (e.t === 'anger' && v) { fl(e.side, e.f, 'ANGER +' + (e.n * 10) + '%', '#ff9a3a'); g2 && p && g2.ring(p.x, p.y, '#ff7a1a', 90, .6, 5); }
      else if (e.t === 'draw' && v) { fl(e.side, e.f, e.n ? '🃏 +' + e.n + ' CARD' + (e.n > 1 ? 'S' : '') : '🃏 hand full', '#ffd24a'); g2 && p && g2.ring(p.x, p.y, '#ffd24a', 90, .6, 5); }
      else if (e.t === 'shield' && v) { fl(e.side, e.f, '🛡+' + e.amt, '#7ad7ff'); g2 && p && g2.shield(p.x, p.y, '#7ad7ff'); }
      else if (e.t === 'fx' && v) { g2 && p && (e.kind === 'buff' ? g2.buff(p.x, p.y - 10, cur.col) : g2.debuff(p.x, p.y)); }
      else if (e.t === 'selfdmg' && v) { v.hp = Math.max(0, v.hp + e.amt); if (e.amt < 0) fl(e.side, e.f, String(e.amt), '#ff6b6b'); }
      else if (e.t === 'burnout' && v) { v.hp = e.hp; fl(e.side, e.f, '🔥-' + B.rules.burnout, '#ff9f1a'); g2 && p && g2.flames(p.x, p.y); }
      else if (e.t === 'fatigue' && v) { v.hp = Math.max(0, v.hp - e.amt); fl(e.side, e.f, '⏳-' + e.amt, '#ff9f1a'); }
      else if (e.t === 'ko' && v) { v.alive = false; v.hp = 0; fl(e.side, e.f, 'KO!', '#fff'); g2 && p && g2.koBlast(p.x, p.y); stageShake(7); anim(koOf(unit(e.side, e.f)), [{ transform: 'rotate(0) translateY(0)', opacity: 1 }, { transform: `rotate(${e.side ? 82 : -82}deg) translateY(12px)`, opacity: .55 }], { duration: 480, easing: 'ease-in', fill: 'forwards' }); }
      else if (e.t === 'status' && v) { fl(e.side, e.f, (ST_LABEL[e.name] || [e.name])[0], '#ffd24a'); if (g2 && p) { if (e.name === 'stun') g2.stars(p.x, p.y); else if (e.name === 'burnout') g2.flames(p.x, p.y); else g2.debuff(p.x, p.y); } }
      else if (e.t === 'crit') { fl(e.side, e.f, 'CRIT!', '#ffd24a'); flashStage('#ffd24a'); stageShake(5); }
      else if (['miss', 'evade', 'stunned', 'silenced', 'disabled', 'intercept', 'critblocked', 'execute', 'markhit'].includes(e.t) && v) fl(e.side, e.f, { miss: 'MISS', evade: 'EVADE', stunned: 'STUNNED', silenced: 'SILENCED', disabled: 'LOCKED', intercept: 'GUARD', critblocked: 'NO CRIT', execute: 'EXECUTED', markhit: 'MARKED' }[e.t], '#fff');
      else continue;
      refresh({ live: true }); await wait(D(e.t === 'dmg' ? (multi ? 170 : 300) : e.t === 'heal' || e.t === 'shield' || e.t === 'draw' ? 300 : 200));
    }
    if (back) await back();
    if (cur.ult) { dim(false); await wait(D(250)); }
    raised.forEach(x => { x.style.zIndex = ''; }); document.querySelectorAll('.cbu').forEach(u => { const m = u.id.match(/cbf(\d)_(\d)/); if (m) { const k = +m[2]; u.style.zIndex = 100 - SLOTS[k].b; } });
    document.querySelectorAll('.cbu.act').forEach(x => x.classList.remove('act')); cur = { style: 'slash', col: '#ffb347', ult: false, hits: 1 };
  }
  function fl(s, i, t, c) { const d = document.getElementById('cbf' + s + '_' + i); if (!d || skip) return; const f = el('div', 'cb-fl', t); f.style.color = c; f.style.top = '8%'; d.appendChild(f); setTimeout(() => f.remove(), 1000); }
  function shake(s, i) { const d = document.getElementById('cbf' + s + '_' + i); if (!d || skip) return; d.classList.remove('cb-shake'); void d.offsetWidth; d.classList.add('cb-shake'); }
  function mark(s, i) { document.querySelectorAll('.cb-f.act').forEach(x => x.classList.remove('act')); const d = document.getElementById('cbf' + s + '_' + i); if (d) d.classList.add('act'); setTimeout(() => d && d.classList.remove('act'), 700); }
  async function end() {
    if (NET) return endRanked();
    if (PVE) return endPve();
    const w = B.winner, ov = el('div', 'cb-ov'), me = w === String(ME), dr = w === 'draw';
    ov.innerHTML = `<h1 style="color:${dr ? '#ffd24a' : me ? '#6bff7a' : '#ff5a64'}">${dr ? 'DRAW' : me ? 'VICTORY!' : 'DEFEAT'}</h1><div>${B.round} rounds${B.timeout ? ' · decided on remaining HP' : ''}</div><div id="cbrw" style="font-size:18px;color:#ffd24a;min-height:24px">…</div>`;
    const a = el('button', 'go', 'Rematch'), b = el('button', '', 'New team'), c = el('button', 'x', 'Back to game');
    a.onclick = () => start(mySel, level); b.onclick = () => setup(); c.onclick = close; const r = el('div', 'cb-bar2'); r.append(a, b, c); ov.appendChild(r); root.appendChild(ov); sfx(me ? 'ok' : 'back');
    const rw = dr ? { gain: 0, bonus: 0 } : await CBS.reward(level, me, B.round), t = document.getElementById('cbrw');
    if (t) t.innerHTML = rw.capped ? 'Daily coin limit reached (15 battles)' : rw.gain + rw.bonus > 0 ? '+' + (rw.gain + rw.bonus) + ' 🪙' + (rw.bonus ? ' (includes +' + rw.bonus + ' first win of the day)' : '') : rw.why === 'too_fast' ? 'No coins: battles too close together' : '';
  }

  function loginPop() {
    const li = CBS.loginInfo(); if (li.claimed || !root) return;
    const m = modal(''); m.classList.add('cb-login');
    const dots = (n, e) => Array.from({ length: 7 }, (_, i) => `<i class="${i < n ? 'on' : ''}${i === 6 ? ' pk' : ''}">${i === 6 ? 'PACK' : i + 1}</i>`).join('');
    m.innerHTML = `<div class="lgbox"><small>DAILY LOGIN REWARD</small><h2>Your secret card</h2><div class="lgcard"><div class="lgback">?</div></div><div class="lgmsg">Tap to reveal</div><div class="lgst"><b>Weekly pack</b><div class="lgd">${dots(li.streak)}</div><span>Play 1 game each day for 7 days in a row to earn a free pack.</span></div><button class="go" style="visibility:hidden">Collect</button></div>`;
    const cw = m.querySelector('.lgcard'), msg = m.querySelector('.lgmsg'), btn = m.querySelector('button'); let busy = false, got = false;
    btn.onclick = () => m.remove();
    cw.onclick = async () => {
      if (busy || got) return; busy = true; const r = await CBS.loginClaim();
      if (!r.ok) { msg.textContent = r.error === 'claimed' ? 'Already claimed today.' : 'Could not claim (' + r.error + ').'; btn.style.visibility = 'visible'; got = true; return; }
      got = true; const c = BY[r.card]; cw.innerHTML = ''; const ce = cardEl(c); cw.appendChild(ce); cw.classList.add('flip', 'r-' + c.rarity);
      msg.innerHTML = `<b style="color:${RAR[c.rarity]}">${c.rarity}</b> · ${c.name}${r.isNew ? ' · NEW' : ''}`; sfx('ok'); btn.style.visibility = 'visible';
    };
  }
  function open() {
    if (root) return; window.CBPAUSE = true; wikiInit(); const st = el('style'); st.id = 'cbs'; st.textContent = CSS; document.head.appendChild(st);
    root = el('div'); root.id = 'cbx'; document.body.appendChild(root);
    ['pointerdown', 'pointerup', 'mousedown', 'touchstart', 'touchend', 'click', 'wheel'].forEach(n => root.addEventListener(n, e => e.stopPropagation(), { passive: true }));
    keyBlock = e => { e.stopImmediatePropagation(); if (e.key === 'Escape') close(); };
    keyUp = e => e.stopImmediatePropagation(); window.addEventListener('keydown', keyBlock, true); window.addEventListener('keyup', keyUp, true);
    setup(); CBS.init().then(() => { if (root && !B) setup(); if (root) loginPop(); }); try { if (!localStorage.getItem('cclash.cb.tut')) setTimeout(() => root && tutorial(), 400); } catch (e) {}
  }
  function close() { if (!root) return; window.CBPAUSE = false; clearTimer(); if (window.CBNET) CBNET.cancel(); if (NET && NET.m) { try { NET.m.close(); } catch (e) {} } NET = null; ME = 0; root.remove(); root = null; const s = document.getElementById('cbs'); if (s) s.remove(); window.removeEventListener('keydown', keyBlock, true); window.removeEventListener('keyup', keyUp, true); window.CBFX && CBFX.detach(); B = null; busy = false; sfx('back'); }
  try { if (/[?&]cards\b/.test(location.search)) { const go = () => setTimeout(() => { if (!root) open(); }, 700); if (document.readyState === 'complete') go(); else window.addEventListener('load', go); } } catch (e) {}
  window.CCB = { open, close, _state: () => B, _refresh: refresh, _auto: () => { try { queued = CB.autoPick(B, ME, Math.random); } catch (e) { queued = []; } fight(); }, _me: () => ME };
})();
