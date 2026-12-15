#!/usr/bin/env python3
"""Builds ../cards.json from the Office Mayhem sheet text (extracted_text.json) plus the structured effects below.
Run:  python3 make_cards.py
All balance numbers live in this file, so a change here plus a re-run updates the data."""
import json, re, html, os
HERE = os.path.dirname(os.path.abspath(__file__))
raw = {r['n']: r for r in json.load(open(os.path.join(HERE, 'extracted_text.json')))}

# ---- effect helpers -------------------------------------------------------------------------------
# Targets (who the player picks): E one enemy, EA all enemies, ER random enemy, S self, A one ally (may be self), AA all allies.
# Every op acts on the card's target unless it has on='self' | 'allies' | 'enemies'.
def dmg(v, hits=1, **k): return dict(k='dmg', v=v, hits=hits, **k)
def shield(v, **k): return dict(k='shield', v=v, **k)
def heal(v, **k): return dict(k='heal', v=v, **k)
def hype(v, **k): return dict(k='hype', v=v, **k)
def draw(n): return dict(k='draw', n=n)
def st(name, dur=1, **k): return dict(k='status', name=name, dur=dur, **k)       # jam, silence, stun(dur in actions), mark, burnout, nohead...
def atk(pct, dur=2, **k): return dict(k='atkmod', pct=pct, dur=dur, **k)         # Attack is always a percentage
def self_(op): op = dict(op); op['on'] = 'self'; return op
def allies(op): op = dict(op); op['on'] = 'allies'; return op
def enemies(op): op = dict(op); op['on'] = 'enemies'; return op

# id: (class, rarity-override or None, target, [ops], new printed text or None when the sheet text stays)
C = {}
def card(n, cls, tgt, ops, text=None, rarity=None, note=None): C[n] = dict(cls=cls, tgt=tgt, ops=ops, text=text, rarity=rarity, note=note)

R_, B_, T_, K_ = 'Rusher', 'Brawler', 'Tank', 'Caster'
# ---- ATTACK -------------------------------------------------------------------------------------
card(1,  R_, 'E',  [dmg(25)])
card(2,  R_, 'E',  [dmg(15, 3)])
card(3,  B_, 'E',  [dmg(20), self_(hype(10))], '20 damage; gain 10 Hype', note='Hype 1 became 10 (Hype is a 0-100 meter).')
card(4,  B_, 'E',  [dmg(45)])
card(5,  K_, 'E',  [dmg(20), st('jam', 1, chance=0.2)])
card(6,  B_, 'E',  [dmg(40), dict(k='push')], note='Push = target acts last this round.')
card(7,  T_, 'E',  [dmg(25, bonusIf='shield', bonus=10)], note='Assumed +10 damage if the target has Shield.')
card(8,  R_, 'ER', [dmg(35)])
card(9,  B_, 'E',  [dmg(65)])
card(10, K_, 'E',  [dmg(20), atk(-10, 2)], '20 damage; reduce Attack by 10% for 2 rounds', note='Flat Attack 5 became a percentage; assumed 2 rounds.')
card(11, T_, 'E',  [dmg(25)], note='Same effect as Stapler Shot.')
card(12, R_, 'E',  [dmg(10, 3)])
card(13, B_, 'E',  [dmg(45), self_(dict(k='selfhp', v=-10))])
card(14, B_, 'EA', [dmg(25)])
card(15, B_, 'E',  [dmg(70)])
card(16, T_, 'E',  [dmg(30)])
card(17, B_, 'E',  [dmg(50)])
card(18, T_, 'E',  [dmg(25), self_(shield(10))])
card(19, R_, 'E',  [dmg(20, 2)])
card(20, R_, 'E',  [dmg(25), self_(draw(1))])
card(21, B_, 'E',  [dmg(60), st('stun', 1, ifHpBelow=0.3)])
card(22, K_, 'E',  [dmg(20), st('mark', 1)])
card(23, T_, 'E',  [dict(k='removeshield', v=20), dmg(40)], note='Assumed the 20 Shield is removed before the damage lands.')
card(24, K_, 'E',  [dmg(50, bonusIf='debuffed', bonus=15)], note='Assumed +15 damage if the target has any debuff.')
card(25, K_, 'EA', [dmg(30)])
# ---- DEFENSE ------------------------------------------------------------------------------------
card(26, T_, 'S',  [shield(35)])
card(27, R_, 'S',  [shield(25), draw(1)])
card(28, T_, 'S',  [shield(20), dict(k='nexthitreduce', v=10)])
card(29, K_, 'S',  [shield(10), dict(k='cleanse', n=1)])
card(30, T_, 'S',  [shield(50)])
card(31, T_, 'S',  [shield(30), dict(k='critimmune')])
card(32, T_, 'A',  [self_(shield(20)), dict(k='intercept', scope='ally')])
card(33, B_, 'S',  [dict(k='incomingreduce', pct=30, dur=1)])
card(34, K_, 'S',  [heal(35)])
card(35, R_, 'S',  [shield(20), dict(k='evade', n=1)])
card(36, T_, 'AA', [shield(20)])
card(37, K_, 'S',  [dict(k='reflect', pct=20, dur=1)])
card(38, T_, 'S',  [heal(15), shield(15)])
card(39, B_, 'S',  [shield(25), hype(10)], 'Gain 25 Shield; gain 10 Hype', note='Hype 1 became 10.')
card(40, T_, 'AA', [dict(k='incomingreduce', pct=25, dur=1)])
card(41, T_, 'S',  [dict(k='intercept', scope='any')])
card(42, K_, 'S',  [heal(25), dict(k='cleanse', names=['burnout'])])
card(43, T_, 'S',  [shield(40), dict(k='taunt', dur=1)])
card(44, R_, 'S',  [dict(k='evade', n=1), hype(-10)])
card(45, B_, 'S',  [shield(60), heal(20)])
# ---- DEBUFF & CONTROL ---------------------------------------------------------------------------
card(46, B_, 'E',  [dict(k='dmgoutmod', pct=-20, dur=1)])
card(47, K_, 'E',  [atk(-15, 2)], 'Reduce Attack by 15% for 2 rounds', note='Flat Attack 15 became a percentage.')
card(48, K_, 'E',  [st('silence', 1)], note='Silence = cannot play Ultimate cards.')
card(49, T_, 'E',  [st('stun', 1)])
card(50, R_, 'E',  [dict(k='energylose', n=1)])
card(51, K_, 'E',  [dict(k='forcetarget', dur=1)], note='Needs a second pick: the ally the target must attack.')
card(52, K_, 'E',  [dict(k='accmod', pct=-25, dur=2)])
card(53, K_, 'E',  [st('noheal', 1)])
card(54, K_, 'E',  [st('mark', 1)])
card(55, R_, 'E',  [dict(k='spdmod', pct=-30, dur=2)], note='Assumed 2 rounds.')
card(56, T_, 'EA', [st('stun', 1)])
card(57, K_, 'E',  [dict(k='disablenext', minCost=2)])
card(58, T_, 'E',  [dict(k='removeshield', v=40)])
card(59, B_, 'E',  [st('burnout', 2)])
card(60, K_, 'E',  [dict(k='removebuffs')])
card(61, R_, 'E',  [hype(-20)])
card(62, K_, 'E',  [st('silence', 1)])
card(63, R_, 'E',  [dict(k='delay')], note='Delay = target acts last this round.')
card(64, T_, 'EA', [atk(-20, 2)])
card(65, B_, 'E',  [dmg(35), dict(k='execute', pct=0.10)])
# ---- SUPPORT ------------------------------------------------------------------------------------
card(66, T_, 'A',  [heal(25)])
card(67, R_, 'AA', [shield(20), hype(10)])
card(68, R_, 'S',  [dict(k='energynext', n=1)])
card(69, B_, 'A',  [atk(20, 2)])
card(70, R_, 'S',  [heal(20), hype(20)])
card(71, R_, 'S',  [draw(2)])
card(72, R_, 'A',  [dict(k='nextattackbonus', v=15)])
card(73, T_, 'AA', [heal(10)])
card(74, B_, 'A',  [atk(25, 2)])
card(75, R_, 'A',  [dict(k='bonusaction', maxCost=1)])
card(76, K_, 'S',  [dict(k='summon', unit='intern', hp=50, dmg=10)])
card(77, K_, 'A',  [dict(k='cleanse', names=['jam', 'silence'])])
card(78, R_, 'S',  [hype(20)], 'Gain 20 Hype', note='Hype 2 became 20.')
card(79, T_, 'A',  [dict(k='transfershield', v=20)], note='Needs a second pick: the ally that receives the Shield.')
card(80, B_, 'AA', [atk(15, 1)], 'All allies gain 15% Attack for 1 round', note='Flat Attack 15 became a percentage.')
card(81, R_, 'S',  [draw(1), shield(10)])
card(82, R_, 'S',  [dict(k='preview', n=3, pick=1)])
card(83, B_, 'EA', [st('mark', 1)])
card(84, K_, 'A',  [heal(30), dict(k='cleanse', n=1)])
card(85, T_, 'AA', [heal(25), shield(25)])
# ---- ULTIMATE -----------------------------------------------------------------------------------
card(86, B_, 'E',  [dmg(100)], rarity='Legendary')
card(87, K_, 'EA', [dmg(70)], rarity='Legendary')
card(88, K_, 'E',  [dict(k='removebuffs'), dmg(60, perBuffRemoved=20)])
card(89, B_, 'E',  [dict(k='removeshield', v='all'), dmg(80)])
card(90, B_, 'E',  [dmg(50), dict(k='execute', pct=0.20)])
card(91, T_, 'EA', [st('stun', 1), allies(shield(30))])
card(92, K_, 'EA', [dmg(50), st('jam', 1)])
card(93, R_, 'E',  [dmg(80), self_(hype(50))])
card(94, R_, 'E',  [dmg(60), st('mark', 2)])
card(95, B_, 'E',  [dmg(70), self_(heal(30))])
card(96, R_, 'EA', [dmg(40), self_(dict(k='energynext', n=2))])
card(97, B_, 'E',  [dmg(90), dict(k='stealshield', v=30)], rarity='Legendary')
card(98, K_, 'EA', [dmg(35), atk(-25, 2)], note='Assumed 2 rounds.')
card(99, B_, 'E',  [dmg(110), self_(dict(k='selfhp', v=-20))], rarity='Legendary')
card(100, T_, 'E', [dmg(80), allies(heal(20)), allies(hype(30))], rarity='Legendary')


# ---- balance pass 1 (from tools/sim.js, 8000 battles): the strongest Ultimates and one control card were too good --------------
BAL = {  # id: (cost override or None, [(old text, new text)], effect edits {op index: {field: value}})
    87: (None, [('70 damage', '45 damage'), ('; Silence 1 round', '')], {0: {'v': 45}}),
    92: (None, [('50 damage', '32 damage')], {0: {'v': 32}}),
    96: (None, [('40 damage', '28 damage')], {0: {'v': 28}}),
    100: (None, [('80 damage', '70 damage')], {0: {'v': 70}}),
    94: (None, [('60 damage', '50 damage')], {0: {'v': 50}}),
    93: (None, [('80 damage', '70 damage')], {0: {'v': 70}}),
    56: (3, [], {}),
    64: (2, [], {}),
    37: (None, [('20%', '35%')], {0: {'pct': 35}}),
}
for n, (cost, subs, edits) in BAL.items():
    c = C[n]
    for i, e in edits.items(): c['ops'][i].update(e)
    c['cost'] = cost; c['subs'] = subs

# ---- text cleanup ---------------------------------------------------------------------------------
CATS = {'ATTACK': 'Attack', 'DEFENSE': 'Defense', 'DEBUFF & CONTROL': 'Debuff & Control', 'SUPPORT': 'Support', 'ULTIMATE': 'Ultimate'}
NOISE = set('$?!Zz X_')
def parse(n):
    t = [html.unescape(x).strip() for x in raw[n]['t']]
    ci = next(i for i, x in enumerate(t) if x.upper() in CATS)
    ri = next(i for i, x in enumerate(t) if ' / ' in x and x.split(' / ')[0] in ('COMMON', 'RARE', 'EPIC'))
    name = [x for x in t[:ci] if len(x) > 3 and not set(x) <= NOISE and x != 'EXIT'][-1]
    cost = int([x for x in t[:ci] if x.isdigit()][-1])
    text = ' '.join(t[ci + 1:ri]).replace('<', '').strip()
    return name, cost, CATS[t[ci].upper()], text
def titleize(s):
    out = []
    for w in s.split(' '):
        if w in ('HR', 'IT', 'CEO'): out.append(w)
        elif w == "CEO'S": out.append("CEO's")
        elif '-' in w: out.append('-'.join(p.capitalize() for p in w.split('-')))
        elif w == '3000': out.append(w)
        else: out.append(w.capitalize() if "'" not in w else w[0] + w[1:].lower())
    return ' '.join(w if i == 0 or w not in ('Of', 'The') else w.lower() for i, w in enumerate(out))
def rarity_for(cost, cat):
    if cat == 'Ultimate': return 'Epic'
    if cat == 'Debuff & Control': return 'Rare' if cost <= 1 else 'Epic'
    return 'Common' if cost <= 1 else ('Rare' if cost == 2 else 'Epic')

cards = []
for n in range(1, 101):
    name, cost, cat, sheet_text = parse(n)
    c = C[n]
    if c.get('cost') is not None: cost = c['cost']
    for a, b in c.get('subs', []): sheet_text_new = (c['text'] or sheet_text).replace(a, b); c['text'] = sheet_text_new
    text = re.sub(r'\bturns?\b', lambda m: 'rounds' if m.group(0) == 'turns' else 'round', c['text'] or sheet_text)   # one word for time: round
    d = dict(id=n, name=titleize(name), cost=cost, cat=cat, cls=c['cls'], rarity=c['rarity'] or rarity_for(cost, cat),
             tgt=c['tgt'], fx=c['ops'], text=text)
    if text != sheet_text: d['sheetText'] = sheet_text       # printed on the current card art; the art needs a refresh
    if c['note']: d['note'] = c['note']
    cards.append(d)
json.dump(dict(version=1, set='Office Mayhem', cards=cards), open(os.path.join(HERE, '..', 'cards.json'), 'w'), indent=1, ensure_ascii=False)
print('wrote', len(cards), 'cards')
