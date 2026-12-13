// A* on the tile grid (8 directions, no corner cutting). Returns a list of world-pixel waypoints.
const { TILE, COLS, ROWS, solid } = require('./map');
const free = (i, j) => i >= 0 && j >= 0 && i < COLS && j < ROWS && !solid[j * COLS + i];
function nearestFree(i, j) {
  if (free(i, j)) return [i, j];
  for (let r = 1; r < 6; r++) for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) if (Math.max(Math.abs(di), Math.abs(dj)) === r && free(i + di, j + dj)) return [i + di, j + dj];
  return null;
}
function findPath(sx, sy, tx, ty) {
  const s = nearestFree(Math.floor(sx / TILE), Math.floor(sy / TILE));
  const g = nearestFree(Math.floor(tx / TILE), Math.floor(ty / TILE));
  if (!s || !g) return [];
  const key = (i, j) => j * COLS + i, h = (i, j) => Math.hypot(i - g[0], j - g[1]);
  const open = [[h(s[0], s[1]), s[0], s[1]]], came = new Map(), cost = new Map([[key(s[0], s[1]), 0]]);
  let guard = 0;
  while (open.length && guard++ < 4000) {
    let bi = 0; for (let k = 1; k < open.length; k++) if (open[k][0] < open[bi][0]) bi = k;
    const [, ci, cj] = open.splice(bi, 1)[0];
    if (ci === g[0] && cj === g[1]) {
      const out = []; let k = key(ci, cj);
      while (k !== undefined) { out.push([(k % COLS) * TILE + TILE / 2, Math.floor(k / COLS) * TILE + TILE / 2]); k = came.get(k); }
      out.reverse(); out.shift(); return out;
    }
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      if (!di && !dj) continue;
      const ni = ci + di, nj = cj + dj;
      if (!free(ni, nj)) continue;
      if (di && dj && (!free(ci + di, cj) || !free(ci, cj + dj))) continue;
      const c = cost.get(key(ci, cj)) + (di && dj ? 1.414 : 1);
      if (c < (cost.get(key(ni, nj)) ?? Infinity)) { cost.set(key(ni, nj), c); came.set(key(ni, nj), key(ci, cj)); open.push([c + h(ni, nj), ni, nj]); }
    }
  }
  return [];
}
module.exports = { findPath, free };
