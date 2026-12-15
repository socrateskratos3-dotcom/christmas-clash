// Christmas Clash Card Battle: effects engine. Two canvases over the arena: a back one for snow and a front one for combat effects
// (slashes, impacts, lightning, beams, orbs, auras, afterimages). Additive light blending, no images, no sprite caches.
(function () {
  'use strict';
  let back = null, front = null, bc = null, fc = null, W = 0, H = 0, dpr = 1, raf = 0, last = 0, ro = null, host = null;
  let parts = [], shapes = [], snow = [], muted = false;
  const R = (a, b) => a + Math.random() * (b - a), TAU = Math.PI * 2;
  const rgba = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16 & 255},${n >> 8 & 255},${n & 255},${a})`; };
  const mix = (hex, t) => { const n = parseInt(hex.slice(1), 16), c = k => Math.round(((n >> k) & 255) * (1 - t) + 255 * t); return `rgb(${c(16)},${c(8)},${c(0)})`; };

  function attach(stage) {
    detach(); host = stage;
    const mk = z => { const c = document.createElement('canvas'); c.style.cssText = `position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:${z}`; stage.appendChild(c); return c; };
    back = mk(2); front = mk(200); bc = back.getContext('2d'); fc = front.getContext('2d');
    size(); if (window.ResizeObserver) { ro = new ResizeObserver(size); ro.observe(stage); }
    snow = Array.from({ length: 70 }, () => ({ x: Math.random(), y: Math.random(), z: R(.3, 1), p: R(0, TAU) }));
    parts = []; shapes = []; last = performance.now(); raf = requestAnimationFrame(loop);
  }
  function detach() { cancelAnimationFrame(raf); raf = 0; if (ro) { ro.disconnect(); ro = null; } [back, front].forEach(c => c && c.remove()); back = front = bc = fc = host = null; parts = []; shapes = []; }
  function size() { if (!host || !back) return; const r = host.getBoundingClientRect(); dpr = Math.min(2, window.devicePixelRatio || 1); W = r.width; H = r.height;
    [back, front].forEach(c => { c.width = Math.max(2, W * dpr); c.height = Math.max(2, H * dpr); }); bc.setTransform(dpr, 0, 0, dpr, 0, 0); fc.setTransform(dpr, 0, 0, dpr, 0, 0); }
  function clear() { parts = []; shapes = []; }

  function loop(t) {
    raf = requestAnimationFrame(loop); const dt = Math.min(.05, (t - last) / 1000); last = t; if (!fc) return;
    // snow
    bc.clearRect(0, 0, W, H); bc.fillStyle = '#fff';
    for (const s of snow) { s.y += dt * (.05 + .09 * s.z); s.x += Math.sin(t / 1100 + s.p) * dt * .02; if (s.y > 1) { s.y = -.02; s.x = Math.random(); } bc.globalAlpha = .25 + .6 * s.z; bc.beginPath(); bc.arc(s.x * W, s.y * H, .8 + 1.8 * s.z, 0, TAU); bc.fill(); }
    bc.globalAlpha = 1;
    // effects
    fc.clearRect(0, 0, W, H); fc.globalCompositeOperation = 'lighter';
    for (const s of shapes) { s.t += dt; if (s.upd) s.upd(s, dt); const k = Math.min(1, s.t / s.dur); fc.save(); s.draw(fc, k, s); fc.restore(); if (s.t >= s.dur) { s.done = true; if (s.res) s.res(); } }
    shapes = shapes.filter(s => !s.done);
    for (const p of parts) {
      p.t += dt; if (p.t >= p.life) { p.done = true; continue; }
      p.vy += (p.g || 0) * dt; p.x += p.vx * dt; p.y += p.vy * dt; if (p.drag) { p.vx *= 1 - p.drag * dt; p.vy *= 1 - p.drag * dt; }
      const k = p.t / p.life, a = (1 - k) * (p.a == null ? 1 : p.a); fc.globalAlpha = a; fc.fillStyle = fc.strokeStyle = p.c;
      if (p.type === 'streak') { fc.lineWidth = p.s; fc.lineCap = 'round'; fc.beginPath(); fc.moveTo(p.x, p.y); fc.lineTo(p.x - p.vx * .035, p.y - p.vy * .035); fc.stroke(); }
      else if (p.type === 'shard') { fc.save(); fc.translate(p.x, p.y); fc.rotate(p.rot + p.vr * p.t); fc.beginPath(); fc.moveTo(0, -p.s * 1.6); fc.lineTo(p.s * .7, 0); fc.lineTo(0, p.s * 1.6); fc.lineTo(-p.s * .7, 0); fc.closePath(); fc.fill(); fc.restore(); }
      else if (p.type === 'cross') { const s = p.s * (1 - k * .4); fc.fillRect(p.x - s, p.y - s / 3, s * 2, s * .66); fc.fillRect(p.x - s / 3, p.y - s, s * .66, s * 2); }
      else if (p.type === 'chev') { const s = p.s; fc.lineWidth = 3; fc.lineCap = 'round'; fc.beginPath(); fc.moveTo(p.x - s, p.y + s / 2); fc.lineTo(p.x, p.y - s / 2); fc.lineTo(p.x + s, p.y + s / 2); fc.stroke(); }
      else if (p.type === 'star') { fc.save(); fc.translate(p.x, p.y); fc.rotate(p.rot + p.vr * p.t); fc.beginPath(); for (let i = 0; i < 10; i++) { const r = i % 2 ? p.s * .45 : p.s; fc.lineTo(Math.cos(i * Math.PI / 5) * r, Math.sin(i * Math.PI / 5) * r); } fc.closePath(); fc.fill(); fc.restore(); }
      else { fc.beginPath(); fc.arc(p.x, p.y, Math.max(.3, p.s * (p.shrink ? 1 - k : 1)), 0, TAU); fc.fill(); }
    }
    parts = parts.filter(p => !p.done); fc.globalAlpha = 1; fc.globalCompositeOperation = 'source-over';
  }

  const P = o => { if (parts.length < 900) parts.push(Object.assign({ t: 0, life: .5, s: 2, g: 0, c: '#fff', type: 'dot', rot: Math.random() * TAU, vr: R(-6, 6) }, o)); };
  const S = o => { if (shapes.length < 80) shapes.push(Object.assign({ t: 0, dur: .4 }, o)); };
  function burstParts(x, y, c, n, spd, life, size, g, type) { for (let i = 0; i < n; i++) { const a = R(0, TAU), v = R(.35, 1) * spd; P({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: R(.6, 1) * life, s: R(.6, 1) * size, c: i % 3 ? c : '#ffffff', g, type: type || 'streak', drag: 1.5 }); } }

  // ---- combat effects ---------------------------------------------------------------------------------------
  function impact(x, y, o) {
    if (muted || !fc) return; o = o || {}; const c = o.color || '#ffb347', pw = o.power || 1;
    S({ dur: .16, draw: (g, k) => { const r = (20 + 70 * pw) * (.4 + k); const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, `rgba(255,255,255,${1 - k})`); gr.addColorStop(.4, rgba(c, .7 * (1 - k))); gr.addColorStop(1, rgba(c, 0)); g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); } });
    ring(x, y, c, 40 + 70 * pw, .42, 7);
    burstParts(x, y, c, Math.round(10 + 12 * pw), 260 + 260 * pw, .55, 2.6, 520, 'streak');
    if (o.style === 'smash') { S({ dur: .5, draw: (g, k) => { g.strokeStyle = rgba('#ffffff', .8 * (1 - k)); g.lineWidth = 3; g.lineCap = 'round'; for (let i = 0; i < 7; i++) { const a = i / 7 * TAU + .3, l = (30 + 60 * pw) * Math.min(1, k * 3); g.beginPath(); g.moveTo(x + Math.cos(a) * 14, y + Math.sin(a) * 8 + 30); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l * .45 + 30); g.stroke(); } } }); }
    if (o.style === 'bash') { for (let i = 0; i < 9; i++) { const a = R(0, TAU), v = R(120, 380); P({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 80, life: R(.4, .8), s: R(3, 6), c: '#bff4ff', g: 700, type: 'shard', drag: .6 }); } }
    if (o.style === 'magic') { S({ dur: .45, draw: (g, k) => { g.strokeStyle = rgba(c, 1 - k); g.lineWidth = 3; for (let i = 0; i < 10; i++) { const a = i / 10 * TAU + k, l = 16 + (60 + 40 * pw) * k; g.beginPath(); g.moveTo(x + Math.cos(a) * l * .4, y + Math.sin(a) * l * .4); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); } } }); for (let i = 0; i < 6; i++) P({ x, y, vx: R(-120, 120), vy: R(-200, -40), life: R(.5, .9), s: R(5, 9), c, type: 'star', g: 200 }); }
  }
  function ring(x, y, c, r, dur, w) { if (muted || !fc) return; S({ dur: dur || .5, draw: (g, k) => { g.strokeStyle = rgba(c, 1 - k); g.lineWidth = (w || 5) * (1 - k) + 1; g.beginPath(); g.ellipse(x, y, r * (.2 + k), r * (.2 + k) * .62, 0, 0, TAU); g.stroke(); } }); }
  function slash(x, y, o) {
    if (muted || !fc) return; o = o || {}; const c = o.color || '#ff9f1a', len = o.len || 90, a0 = o.ang !== undefined ? o.ang : R(-.9, -.2) + (o.flip ? Math.PI : 0);
    S({ dur: .24, draw: (g, k) => { const sw = Math.min(1, k * 2.6), steps = 22; g.lineCap = 'round'; for (let pass = 0; pass < 2; pass++) { for (let i = 0; i < steps * sw; i++) { const u = i / steps, a = a0 - 1.3 + u * 2.6, w = (pass ? 3 : 11) * Math.sin(Math.PI * u) * (1 - Math.max(0, k - .35) / .65);
          g.strokeStyle = pass ? '#fff' : rgba(c, .9); g.lineWidth = Math.max(.5, w); g.beginPath(); g.arc(x - Math.cos(a0) * 12, y - Math.sin(a0) * 12, len, a, a + .13); g.stroke(); } } } });
    burstParts(x, y, c, 8, 320, .4, 2.2, 300, 'streak');
  }
  function lightning(a, b, o) {
    if (muted || !fc) return; o = o || {}; const c = o.color || '#c05bff', dur = o.dur || .32; let path = null, tt = 0;
    const gen = () => { let pts = [a, b]; for (let lv = 0; lv < 5; lv++) { const n = []; for (let i = 0; i < pts.length - 1; i++) { const p = pts[i], q = pts[i + 1], m = { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 }, l = Math.hypot(q.x - p.x, q.y - p.y); m.x += R(-.18, .18) * l; m.y += R(-.18, .18) * l; n.push(p, m); } n.push(pts[pts.length - 1]); pts = n; } return pts; };
    S({ dur, upd: (s, dt) => { tt += dt; if (!path || tt > .045) { path = gen(); tt = 0; } }, draw: (g, k) => { if (!path) return; const f = 1 - k * k; for (const [w, col] of [[24, rgba(c, .22 * f)], [10, rgba(c, .7 * f)], [3.5, `rgba(255,255,255,${f})`]]) { g.strokeStyle = col; g.lineWidth = w; g.lineJoin = 'round'; g.beginPath(); path.forEach((p, i) => i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)); g.stroke(); } } });
    burstParts(b.x, b.y, c, 10, 300, .5, 2.4, 400, 'streak');
  }
  function beam(a, b, o) {
    if (muted || !fc) return; o = o || {}; const c = o.color || '#ff5a64', w = o.width || 26, dur = o.dur || .6, ang = Math.atan2(b.y - a.y, b.x - a.x);
    S({ dur, upd: (s, dt) => { if (Math.random() < .8) { const u = Math.random(); P({ x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u, vx: R(-60, 60), vy: R(-90, 20), life: .4, s: R(1.5, 3.5), c: Math.random() < .5 ? c : '#fff', g: -60 }); } },
      draw: (g, k) => { const env = Math.sin(Math.PI * Math.min(1, k * 1.1)) * (1 + .12 * Math.sin(k * 90)); const grow = Math.min(1, k * 7); const ex = a.x + (b.x - a.x) * grow, ey = a.y + (b.y - a.y) * grow; g.lineCap = 'round';
        for (const [m, col] of [[1.7, rgba(c, .22)], [1, rgba(c, .6)], [.42, '#ffffff']]) { g.strokeStyle = col; g.lineWidth = w * m * env; g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(ex, ey); g.stroke(); }
        const gr = g.createRadialGradient(a.x, a.y, 0, a.x, a.y, w * 1.6 * env); gr.addColorStop(0, '#fff'); gr.addColorStop(1, rgba(c, 0)); g.fillStyle = gr; g.beginPath(); g.arc(a.x, a.y, w * 1.6 * env, 0, TAU); g.fill(); } });
  }
  function bolt(a, b, o) {          // a travelling glowing orb with a particle trail; resolves when it lands
    return new Promise(res => { if (muted || !fc) return res(); o = o || {}; const c = o.color || '#c05bff', dur = o.dur || .34, arc = o.arc === undefined ? 40 : o.arc;
      S({ dur, res, upd: s => { const k = s.t / s.dur, x = a.x + (b.x - a.x) * k, y = a.y + (b.y - a.y) * k - Math.sin(k * Math.PI) * arc; s.x = x; s.y = y; for (let i = 0; i < 3; i++) P({ x: x + R(-4, 4), y: y + R(-4, 4), vx: R(-40, 40), vy: R(-40, 40), life: R(.25, .5), s: R(2, 6), c: i ? c : '#fff', shrink: 1 }); },
        draw: (g, k, s) => { if (s.x === undefined) return; const r = o.size || 16; const gr = g.createRadialGradient(s.x, s.y, 0, s.x, s.y, r * 2.2); gr.addColorStop(0, '#fff'); gr.addColorStop(.35, rgba(c, .9)); gr.addColorStop(1, rgba(c, 0)); g.fillStyle = gr; g.beginPath(); g.arc(s.x, s.y, r * 2.2, 0, TAU); g.fill(); } }); });
  }
  function charge(x, y, o) {        // energy gathers into the caster before a big move
    if (muted || !fc) return; o = o || {}; const c = o.color || '#ffd24a', dur = o.dur || .5, rr = o.radius || 90;
    S({ dur, upd: s => { for (let i = 0; i < 3; i++) { const a = R(0, TAU), r = R(rr * .6, rr); P({ x: x + Math.cos(a) * r, y: y + Math.sin(a) * r, vx: -Math.cos(a) * r / .28, vy: -Math.sin(a) * r / .28, life: .28, s: R(1.5, 3.5), c: i ? c : '#fff' }); } },
      draw: (g, k) => { const r = 12 + 34 * k; const gr = g.createRadialGradient(x, y, 0, x, y, r * 2); gr.addColorStop(0, `rgba(255,255,255,${.4 + .5 * k})`); gr.addColorStop(.45, rgba(c, .55)); gr.addColorStop(1, rgba(c, 0)); g.fillStyle = gr; g.beginPath(); g.arc(x, y, r * 2, 0, TAU); g.fill(); } });
    ring(x, y, c, rr * 1.4, dur, 4);
  }
  function ghost(img, rect, c, flip) {   // afterimage of a fighter while it dashes
    if (muted || !fc || !img || !img.naturalWidth) return;
    S({ dur: .26, draw: (g, k) => { g.globalAlpha = .5 * (1 - k); g.save(); if (flip) { g.translate(rect.x + rect.w / 2, 0); g.scale(-1, 1); g.drawImage(img, -rect.w / 2, rect.y, rect.w, rect.h); } else g.drawImage(img, rect.x, rect.y, rect.w, rect.h); g.restore(); g.globalAlpha = .35 * (1 - k); g.fillStyle = c; g.fillRect(rect.x, rect.y, 0, 0); } });
  }
  // ---- support effects -----------------------------------------------------------------------------------------
  function heal(x, y) { if (muted || !fc) return; ring(x, y + 30, '#6bff7a', 80, .7, 5); for (let i = 0; i < 16; i++) P({ x: x + R(-34, 34), y: y + R(10, 56), vx: R(-12, 12), vy: R(-110, -50), life: R(.7, 1.2), s: R(4, 8), c: i % 4 ? '#7dff9a' : '#ffffff', type: i % 3 ? 'dot' : 'cross', g: -20 }); }
  function shield(x, y, c) { if (muted || !fc) return; c = c || '#7ad7ff'; S({ dur: .8, draw: (g, k) => { const f = k < .25 ? k / .25 : 1 - (k - .25) / .75, r = 46 + 6 * Math.sin(k * 14); g.strokeStyle = rgba(c, .9 * f); g.lineWidth = 4; g.beginPath(); g.ellipse(x, y, r, r * 1.15, 0, 0, TAU); g.stroke(); const gr = g.createRadialGradient(x, y, r * .3, x, y, r); gr.addColorStop(0, rgba(c, 0)); gr.addColorStop(1, rgba(c, .45 * f)); g.fillStyle = gr; g.fill();
    g.lineWidth = 1.5; g.strokeStyle = rgba('#ffffff', .6 * f); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + k * 2; g.beginPath(); g.moveTo(x + Math.cos(a) * r * .5, y + Math.sin(a) * r * .55); g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r * 1.15); g.stroke(); } } }); burstParts(x, y, c, 8, 180, .5, 2, 0, 'dot'); }
  function buff(x, y, c) { if (muted || !fc) return; c = c || '#ffd24a'; ring(x, y + 36, c, 70, .6, 4); for (let i = 0; i < 9; i++) P({ x: x + R(-28, 28), y: y + R(30, 60), vx: 0, vy: R(-150, -90), life: R(.5, .9), s: R(5, 9), c, type: 'chev', g: 0 }); for (let i = 0; i < 10; i++) P({ x: x + R(-30, 30), y: y + R(0, 60), vx: R(-20, 20), vy: R(-80, -20), life: R(.5, 1), s: R(5, 8), c: '#fff', type: 'star', g: 0 }); }
  function debuff(x, y, c) { if (muted || !fc) return; c = c || '#c05bff'; ring(x, y, c, 70, .55, 5); S({ dur: .9, draw: (g, k) => { for (let i = 0; i < 14; i++) { const a = i / 14 * TAU + k * 7, r = 52 * (1 - k * .7) + 6 * Math.sin(i + k * 12); g.fillStyle = rgba(i % 2 ? c : '#ff3a8a', .7 * (1 - k)); g.beginPath(); g.arc(x + Math.cos(a) * r, y + Math.sin(a) * r * .8, 3 + 3 * (1 - k), 0, TAU); g.fill(); } } });
    for (let i = 0; i < 5; i++) P({ x: x + R(-20, 20), y: y - 20, vx: R(-10, 10), vy: R(40, 90), life: .8, s: 8, c: '#ff5a64', type: 'chev', g: 0, a: .9 }); }
  function stars(x, y) { if (muted || !fc) return; S({ dur: 1.1, draw: (g, k) => { for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + k * 12, px = x + Math.cos(a) * 28, py = y - 48 + Math.sin(a) * 9; g.fillStyle = rgba('#ffe27a', 1 - k * k); g.beginPath(); for (let j = 0; j < 10; j++) { const r = j % 2 ? 3 : 7; g.lineTo(px + Math.cos(j * Math.PI / 5) * r, py + Math.sin(j * Math.PI / 5) * r); } g.closePath(); g.fill(); } } }); }
  function flames(x, y) { if (muted || !fc) return; for (let i = 0; i < 22; i++) P({ x: x + R(-22, 22), y: y + R(20, 56), vx: R(-20, 20), vy: R(-170, -70), life: R(.4, .8), s: R(4, 9), c: i % 3 ? '#ff8a1a' : '#ffd24a', g: -80, shrink: 1 }); }
  function koBlast(x, y) { if (muted || !fc) return; impact(x, y, { color: '#ffffff', power: 1.6 }); ring(x, y, '#ffd24a', 150, .8, 8); for (let i = 0; i < 14; i++) P({ x, y, vx: R(-300, 300), vy: R(-420, -60), life: R(.7, 1.2), s: R(4, 8), c: '#ffd24a', type: 'star', g: 600 }); }

  window.CBFX = { attach, detach, clear, impact, ring, slash, lightning, beam, bolt, charge, ghost, heal, shield, buff, debuff, stars, flames, koBlast, mute: v => { muted = !!v; if (muted) clear(); } };
})();
