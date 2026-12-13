// Christmas Clash Online: phase 1 game server.
// The server owns the truth: clients only send "I want to go there" and chat lines.
const http = require('http');
const { WebSocketServer } = require('ws');
const M = require('./map');
const { findPath } = require('./path');

const PORT = +process.env.PORT || 8080;
const ORIGINS = (process.env.ALLOWED_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean); // empty = allow all (local dev)
const MAX_PLAYERS = +process.env.MAX_PLAYERS || 60;
const SPEED = 150;            // pixels per second
const TICK = 1000 / 20;       // simulation 20 Hz
const SNAP_EVERY = 2;         // send state 10 Hz
const HEROES = 49;

const server = http.createServer((req, res) => {
  if (req.url === '/health') { res.writeHead(200, { 'content-type': 'application/json' }); return res.end(JSON.stringify({ ok: true, players: players.size })); }
  res.writeHead(404); res.end();
});
const wss = new WebSocketServer({ server, maxPayload: 2048 });
const players = new Map();
let nextId = 1;

const clean = (s, n) => String(s ?? '').replace(/[\u0000-\u001f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, n);
const send = (ws, o) => { if (ws.readyState === 1) ws.send(JSON.stringify(o)); };
const all = o => { const s = JSON.stringify(o); for (const p of players.values()) if (p.ws.readyState === 1) p.ws.send(s); };

wss.on('connection', (ws, req) => {
  if (ORIGINS.length && !ORIGINS.includes(req.headers.origin || '')) return ws.close(1008, 'origin');
  ws.isAlive = true; ws.on('pong', () => { ws.isAlive = true; });
  let me = null, msgs = 0, win = Date.now();
  ws.on('message', buf => {
    const now = Date.now();
    if (now - win > 1000) { win = now; msgs = 0; }
    if (++msgs > 30) return ws.close(1008, 'rate');
    let m; try { m = JSON.parse(buf); } catch { return; }
    if (!m || typeof m.t !== 'string') return;
    if (!me) {
      if (m.t !== 'join') return;
      if (players.size >= MAX_PLAYERS) { send(ws, { t: 'full' }); return ws.close(); }
      const hero = Number.isInteger(m.hero) && m.hero >= 0 && m.hero < HEROES ? m.hero : 0;
      me = { id: nextId++, ws, name: clean(m.name, 16) || 'Elf' + nextId, hero, x: M.spawn.x + (Math.random() - .5) * 60, y: M.spawn.y, path: [], face: 1, lastChat: 0 };
      players.set(me.id, me);
      send(ws, { t: 'welcome', id: me.id, tile: M.TILE, cols: M.COLS, rows: M.ROWS, solid: Buffer.from(M.solid).toString('base64'),
        buildings: M.buildings, pond: M.pond, trees: M.trees, speed: SPEED });
      all({ t: 'sys', m: me.name + ' entered Frostpine Village' });
      return;
    }
    if (m.t === 'move') {
      const x = +m.x, y = +m.y; if (!isFinite(x) || !isFinite(y)) return;
      me.path = findPath(me.x, me.y, Math.max(0, Math.min(M.COLS * M.TILE, x)), Math.max(0, Math.min(M.ROWS * M.TILE, y)));
    } else if (m.t === 'stop') me.path = [];
    else if (m.t === 'chat') {
      const text = clean(m.m, 120), now2 = Date.now();
      if (!text || now2 - me.lastChat < 600) return;
      me.lastChat = now2; all({ t: 'chat', id: me.id, n: me.name, m: text });
    }
  });
  ws.on('close', () => { if (me && players.delete(me.id)) all({ t: 'left', id: me.id, n: me.name }); });
  ws.on('error', () => {});
});

let tick = 0;
setInterval(() => {
  const dt = TICK / 1000; tick++;
  for (const p of players.values()) {
    let step = SPEED * dt;
    while (step > 0 && p.path.length) {
      const [tx, ty] = p.path[0], dx = tx - p.x, dy = ty - p.y, d = Math.hypot(dx, dy);
      if (d <= step) { p.x = tx; p.y = ty; p.path.shift(); step -= d; }
      else { p.x += dx / d * step; p.y += dy / d * step; if (Math.abs(dx) > 1) p.face = dx > 0 ? 1 : -1; step = 0; }
    }
  }
  if (tick % SNAP_EVERY === 0 && players.size) {
    const list = [...players.values()].map(p => ({ id: p.id, x: Math.round(p.x), y: Math.round(p.y), n: p.name, h: p.hero, f: p.face, mv: p.path.length ? 1 : 0 }));
    all({ t: 'snap', p: list });
  }
}, TICK);

setInterval(() => { for (const ws of wss.clients) { if (!ws.isAlive) { ws.terminate(); continue; } ws.isAlive = false; ws.ping(); } }, 15000);

if (require.main === module) server.listen(PORT, () => console.log('Christmas Clash Online server on :' + PORT));
module.exports = { server, wss, players };
