// node tools/tune.js : nudges each fighter's HP toward a 50% win rate using tools/sim-result.json, then rewrites fighters.json from fighters.base.json.
const fs = require('fs'), D = __dirname, base = require('../fighters.base.json'), sim = require('./sim-result.json');
const tune = fs.existsSync(D + '/tune.json') ? JSON.parse(fs.readFileSync(D + '/tune.json')) : {};
for (const f of sim.fighters) { const err = f.wr - 50; if (Math.abs(err) < 3) continue; tune[f.id] = Math.max(0.45, Math.min(1.5, (tune[f.id] || 1) * (1 - 0.012 * err))); }
fs.writeFileSync(D + '/tune.json', JSON.stringify(tune));
fs.writeFileSync(D + '/../fighters.json', JSON.stringify(base.map(f => Object.assign({}, f, { hp: Math.round(f.hp * (tune[f.id] || 1)) }))));
console.log('tuned', Object.keys(tune).length, 'fighters');
