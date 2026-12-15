// Ranked online: matchmaking through Supabase (cb_find) and a direct peer-to-peer link (PeerJS).
// Both players run the same deterministic engine from a shared seed and swap only their picks each round.
(function () {
  'use strict';
  const live = () => typeof rpc === 'function' && typeof SES !== 'undefined' && SES && typeof SBON !== 'undefined' && SBON;
  const rc = n => Array.from({ length: n }, () => 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 31)]).join('');
  let peer = null, conn = null, q = 0, keepT = 0, giveUp = 0, retryT = 0, tries = 0, H = null;

  function cleanup(cancel) {
    clearInterval(keepT); clearTimeout(giveUp); clearTimeout(retryT);
    if (q && cancel && live()) rpc('cb_cancel', {}, 1).catch(() => {});
    q = 0; try { conn && conn.close(); } catch (e) {} try { peer && peer.destroy(); } catch (e) {} conn = peer = null;
  }
  const cancel = () => cleanup(true);
  function fail(msg) { const h = H; cleanup(true); h && h.onFail && h.onFail(msg); }

  function find(h) {
    cleanup(true); H = h;
    if (!live()) return h.onFail('Sign in to play ranked (tap SIGN IN on the main menu).');
    if (typeof Peer === 'undefined') return h.onFail('Online play is not available here. Use the website or the app.');
    q = 1; tries = 0; const room = rc(6); h.onStatus('Connecting…');
    try { peer = new Peer('ccb-' + room, { config: { iceServers: ICE } }); } catch (e) { return fail('Online play is not available here.'); }
    peer.on('open', () => ask(room));
    peer.on('connection', c => { if (conn) { c.close(); return; } attach(c, 0); });
    peer.on('error', e => { if (q && !conn && e && e.type === 'peer-unavailable' && tries < 4) { tries++; ask(room); return; } if (q && !conn) fail('Could not reach the online server.'); });
    giveUp = setTimeout(() => { if (q && !conn) fail('No opponent found. Try again in a minute.'); }, 180000);
  }
  async function ask(room) {
    if (!q || conn) return; let r;
    try { r = await rpc('cb_find', { room }, 1); } catch (e) { return fail(/could not find the function|PGRST202|404/i.test(e && e.message || '') ? 'Ranked needs the database update: run site/supabase/cards.sql in Supabase.' : 'Matchmaking failed. Try again.'); }
    if (!q || conn) return;
    if (r && r.role === 'guest') {
      clearInterval(keepT); H.onStatus('Opponent found: ' + r.opponent + ' (' + r.opp_rating + ')…'); const n = ++tries;
      const c = peer.connect('ccb-' + r.room, { reliable: true, serialization: 'json' });
      c.on('open', () => { if (!conn) attach(c, 1, r.opponent); else if (conn !== c) c.close(); });
      retryT = setTimeout(() => { if (q && !conn && tries === n && tries < 5) ask(room); }, 9000);
    } else if (r && r.role === 'host') {
      H.onStatus('Looking for an opponent near your rating (' + r.my_rating + ')…');
      if (!keepT) keepT = setInterval(() => { if (q && !conn) rpc('cb_keep', {}, 1).then(ok => { if (ok === false && q && !conn) ask(room); }).catch(() => {}); }, 10000);
    } else fail((r && r.msg) || 'Matchmaking failed.');
  }

  function attach(c, side, oppName) {
    conn = c; clearInterval(keepT); clearTimeout(retryT);
    let got = null, started = false, fn = null; const buf = [];
    const m = { side, oppName: oppName || '', seed: 0, key: '', opp: null, closed: false,
      send: o => { try { c.send(o); } catch (e) {} },
      on: f => { fn = f; buf.splice(0).forEach(f); },
      onclose: null, close: () => { m.closed = true; try { c.close(); } catch (e) {} cleanup(false); } };
    const go = () => { started = true; q = 0; const h = H; h.onMatch(m); };
    const hi = () => m.send({ t: 'hi', u: SES.name, team: H.team });
    const open = () => hi();
    if (c.open) open(); else c.on('open', open);
    c.on('data', d => {
      if (!d || typeof d !== 'object') return;
      if (d.t === 'hi' && !got) {
        if (!Array.isArray(d.team) || d.team.length !== 3) return;
        got = { name: String(d.u || '').slice(0, 16), team: d.team.map(x => ({ id: x && x.id | 0, sv: x && x.sv ? 1 : 0, cards: Array.isArray(x && x.cards) ? x.cards.map(v => v | 0) : [] })) };
        m.opp = got; if (!m.oppName) m.oppName = got.name;
        if (side === 0) { m.seed = (Math.random() * 4294967296) >>> 0 || 1; m.key = rc(12); m.send({ t: 'go', seed: m.seed, key: m.key }); go(); }
      } else if (d.t === 'go' && side === 1 && got && !started) {
        if (!Number.isInteger(d.seed) || !/^[A-Za-z0-9]{8,40}$/.test(String(d.key || ''))) return;
        m.seed = d.seed >>> 0; m.key = String(d.key); go();
      } else if (started) { fn ? fn(d) : buf.push(d); }
    });
    c.on('close', () => { m.closed = true; if (m.onclose) m.onclose(); else if (!started && q) fail('Opponent left. Try again.'); });
    c.on('error', () => { m.closed = true; if (m.onclose) m.onclose(); });
  }

  // report my result (with the team I played), then wait for the server to confirm both reports
  async function report(m, won, rounds, deck, forfeit) {
    if (!live()) return { status: 'offline' };
    let r; try { r = await rpc('cb_submit_ranked', { match_key: m.key, opponent: m.oppName, won, rounds, deck, forfeit: !!forfeit }, 1); } catch (e) { return { status: 'error' }; }
    for (let i = 0; i < 6 && r && r.status === 'pending'; i++) { await new Promise(s => setTimeout(s, 3000)); try { r = await rpc('cb_ranked_result', { match_key: m.key }, 1); } catch (e) { break; } }
    return r || { status: 'error' };
  }
  const rating = () => live() ? rpc('cb_my_rating', {}, 1).catch(() => null) : Promise.resolve(null);
  const board = () => rpc('cb_lb', { lim: 10 }).catch(() => []);
  const history = () => live() ? rpc('cb_history', { lim: 8 }, 1).catch(() => []) : Promise.resolve([]);
  window.CBNET = { find, cancel, report, rating, board, history, live };
})();
