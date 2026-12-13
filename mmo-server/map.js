// Frostpine Village: a 40 x 28 tile town. Shared by the server (collision) and sent to clients (drawing).
const TILE = 32, COLS = 40, ROWS = 28;
const solid = new Uint8Array(COLS * ROWS);
const rect = (x, y, w, h) => { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) if (i >= 0 && j >= 0 && i < COLS && j < ROWS) solid[j * COLS + i] = 1; };
// outer wall of pine trees
rect(0, 0, COLS, 1); rect(0, ROWS - 1, COLS, 1); rect(0, 0, 1, ROWS); rect(COLS - 1, 0, 1, ROWS);
// buildings (with a gap for doors in the walkable ring around them)
const buildings = [
  { id: 'inn', x: 5, y: 4, w: 6, h: 4, name: 'Frostpine Inn' },
  { id: 'shop', x: 29, y: 4, w: 6, h: 4, name: 'Elf Supplies' },
  { id: 'smith', x: 5, y: 19, w: 6, h: 4, name: 'Toy Forge' },
  { id: 'hall', x: 29, y: 19, w: 6, h: 4, name: 'Job Hall' },
];
for (const b of buildings) rect(b.x, b.y, b.w, b.h);
// frozen pond in the middle with a small walkway left open at the sides
const pond = { x: 16, y: 11, w: 8, h: 6 };
rect(pond.x, pond.y, pond.w, pond.h);
// scattered pine trees
const trees = [[3, 12], [3, 14], [36, 12], [36, 14], [14, 3], [25, 3], [14, 24], [25, 24], [12, 9], [27, 9], [12, 18], [27, 18], [19, 6], [20, 22]];
for (const [x, y] of trees) rect(x, y, 1, 1);
const spawn = { x: 20 * TILE + TILE / 2, y: 9 * TILE };
module.exports = { TILE, COLS, ROWS, solid, buildings, pond, trees, spawn };
