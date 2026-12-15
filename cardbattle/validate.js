// Checks cards.json against the design rules. Run:  node validate.js
const { cards } = require('./cards.json');
const bad = [], warn = [];
const OPS = new Set(['dmg','shield','heal','hype','draw','status','atkmod','selfhp','push','removeshield','nexthitreduce','cleanse','critimmune','intercept','incomingreduce','evade','reflect','taunt','dmgoutmod','energylose','forcetarget','accmod','spdmod','disablenext','removebuffs','delay','execute','energynext','nextattackbonus','bonusaction','summon','transfershield','preview','stealshield']);
const TGT = new Set(['E','EA','ER','S','A','AA']), CAT = new Set(['Attack','Defense','Debuff & Control','Support','Ultimate']);
const CLS = ['Rusher','Brawler','Tank','Caster'], RAR = ['Common','Rare','Epic','Legendary'];
const STATUS = new Set(['jam','silence','stun','mark','burnout','noheal']);
const need = (ok, msg) => { if (!ok) bad.push(msg); };
need(cards.length === 100, 'expected 100 cards, got ' + cards.length);
const ids = new Set();
for (const c of cards) {
  const w = `#${c.id} ${c.name}`;
  need(!ids.has(c.id), w + ': duplicate id'); ids.add(c.id);
  need(Number.isInteger(c.cost) && c.cost >= 0 && c.cost <= 3, w + ': cost must be 0 to 3');
  need(CAT.has(c.cat), w + ': bad category'); need(CLS.includes(c.cls), w + ': bad class'); need(RAR.includes(c.rarity), w + ': bad rarity');
  need(TGT.has(c.tgt), w + ': bad target'); need(c.text && c.text.length > 3, w + ': no text');
  need(Array.isArray(c.fx) && c.fx.length > 0, w + ': no effects');
  need(!/\bturns?\b/i.test(c.text), w + ': text still says "turn"; use round or action');
  for (const o of c.fx || []) {
    need(OPS.has(o.k), w + ': unknown op ' + o.k);
    if (o.k === 'status') need(STATUS.has(o.name), w + ': unknown status ' + o.name);
    if (o.k === 'hype') need(Math.abs(o.v) >= 10 && o.v % 10 === 0, w + ': Hype must be a multiple of 10');
    if (o.k === 'atkmod') need(Number.isInteger(o.pct) && Math.abs(o.pct) <= 50, w + ': Attack must be a percentage');
  }
  // single-target attacks should land near 22-24 damage per energy; flag outliers
  if (c.cat === 'Attack' && c.tgt === 'E' && c.cost > 0) {
    const d = c.fx.find(o => o.k === 'dmg'); const per = d.v * d.hits / c.cost;
    if (per < 16 || per > 28) warn.push(`${w}: ${per.toFixed(1)} damage per energy`);
  }
}
const count = k => cards.reduce((m, c) => (m[c[k]] = (m[c[k]] || 0) + 1, m), {});
for (const k of CLS) need(count('cls')[k] === 25, `class ${k} has ${count('cls')[k]} cards, expected 25`);
console.log('classes ', JSON.stringify(count('cls')));
console.log('rarity  ', JSON.stringify(count('rarity')));
console.log('category', JSON.stringify(count('cat')));
console.log('class x category');
for (const k of CLS) console.log(' ', k.padEnd(8), [...CAT].map(t => cards.filter(c => c.cls === k && c.cat === t).length).join(' '));
if (warn.length) console.log('notes:\n ' + warn.join('\n '));
if (bad.length) { console.log('\nFAILED:\n ' + bad.join('\n ')); process.exit(1); }
console.log('\nOK: ' + cards.length + ' cards valid');
