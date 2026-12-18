#!/usr/bin/env python3
"""Builds chaoscards.json (Christmas Chaos set, ids 201-250) and sigcards.json (one locked signature card per fighter, ids 301-349).
Run: python3 make_chaos.py   (then python3 build.py)"""
import json, os
D = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
def dmg(v, h=1): return {'k': 'dmg', 'v': v, 'hits': h}
def shield(v, on=None): return {'k': 'shield', 'v': v, **({'on': on} if on else {})}
def heal(v, on=None): return {'k': 'heal', 'v': v, **({'on': on} if on else {})}
def hype(v, on=None): return {'k': 'hype', 'v': v, **({'on': on} if on else {})}
def draw(n): return {'k': 'draw', 'n': n}
def st(name, dur=1, chance=None, on=None):
    o = {'k': 'status', 'name': name, 'dur': dur}
    if chance: o['chance'] = chance
    if on: o['on'] = on
    return o
def atk(p, d=2, on=None): return {'k': 'atkmod', 'pct': p, 'dur': d, **({'on': on} if on else {})}
def spd(p, d=1, on=None): return {'k': 'spdmod', 'pct': p, 'dur': d, **({'on': on} if on else {})}
def acc(p, d=2): return {'k': 'accmod', 'pct': p, 'dur': d}
def inc(p, d=1, on=None): return {'k': 'incomingreduce', 'pct': p, 'dur': d, **({'on': on} if on else {})}
def ret(p=100, d=1, on=None): return {'k': 'retaliate', 'pct': p, 'dur': d, **({'on': on} if on else {})}
def ang(n=0, d=2, on=None): return {'k': 'anger', 'stacks': n, 'dur': d, **({'on': on} if on else {})}
def evade(on=None): return {'k': 'evade', **({'on': on} if on else {})}
def taunt(on=None): return {'k': 'taunt', 'dur': 1, **({'on': on} if on else {})}
def cleanse(n=None, on=None): return {'k': 'cleanse', **({'n': n} if n else {}), **({'on': on} if on else {})}
PUSH = {'k': 'push'}
def self_hp(v): return {'k': 'selfhp', 'v': v}
def txt(fx, tgt):
    who = {'E': 'the target', 'EA': 'all enemies', 'ER': 'a random enemy', 'S': 'self', 'A': 'an ally', 'AA': 'all allies'}
    out = []
    for o in fx:
        k = o['k']; on = {'self': 'self', 'allies': 'all allies', 'enemies': 'all enemies'}.get(o.get('on'))
        sfx = (' on ' + on) if on else ''
        if k == 'dmg':
            t = '%d damage' % o['v'] + (' × %d hits' % o['hits'] if o['hits'] > 1 else '')
            out.append(t + (' to all enemies' if tgt == 'EA' else ' to a random enemy' if tgt == 'ER' else ''))
        elif k == 'shield': out.append('%d Shield%s' % (o['v'], sfx))
        elif k == 'heal': out.append('Heal %d%s' % (o['v'], sfx))
        elif k == 'hype': out.append('gain %d Hype' % o['v'])
        elif k == 'draw': out.append('draw %d card%s' % (o['n'], 's' if o['n'] > 1 else ''))
        elif k == 'status':
            n = {'jam': 'Jam', 'silence': 'Silence', 'stun': 'Stun', 'mark': 'Mark', 'burnout': 'Burnout'}[o['name']]
            out.append(('%d%% chance to ' % round(o['chance'] * 100) if o.get('chance') else '') + n + sfx)
        elif k == 'atkmod': out.append('Attack %+d%% for %d rounds%s' % (o['pct'], o['dur'], sfx))
        elif k == 'spdmod': out.append('Speed %+d%% for %d round%s%s' % (o['pct'], o['dur'], 's' if o['dur'] > 1 else '', sfx))
        elif k == 'accmod': out.append('Accuracy %+d%% for %d rounds' % (o['pct'], o['dur']))
        elif k == 'incomingreduce': out.append('take %d%% less damage this round%s' % (o['pct'], sfx))
        elif k == 'retaliate': out.append('Retaliate %d%%%s' % (o['pct'], sfx))
        elif k == 'anger': out.append(('gain Anger with %d stack%s' % (o['stacks'], 's' if o['stacks'] != 1 else '') if o['stacks'] else 'gain Anger') + ' for %d rounds' % o['dur'] + ('' if o.get('on') == 'self' else sfx))
        elif k == 'evade': out.append('Evade the next attack' + sfx)
        elif k == 'taunt': out.append('Taunt for 1 round' + sfx)
        elif k == 'cleanse': out.append('remove %s debuff%s' % (o.get('n', 'all'), 's' if o.get('n', 2) != 1 else ''))
        elif k == 'push': out.append('target acts last')
        elif k == 'selfhp': out.append('lose %d HP' % -o['v'])
        elif k == 'execute': out.append('defeat if HP below %d%%' % round(o['pct'] * 100))
        elif k == 'energynext': out.append('gain %d Energy next round' % o['n'])
        elif k == 'energylose': out.append('enemies lose %d Energy next round' % o['n'])
        elif k == 'removeshield': out.append('remove %d Shield' % o['v'])
        elif k == 'bonusaction': out.append('play one cost-%d card for free' % o['maxCost'])
        elif k == 'nextattackbonus': out.append('next attack +%d damage' % o['v'])
        elif k == 'nexthitreduce': out.append('next hit -%d damage' % o['v'])
        else: out.append(k)
    s = '; '.join(out); s = s[0].upper() + s[1:]
    if tgt == 'AA' and not any(o.get('on') for o in fx): s += ' (all allies)'
    return s
def card(cid, name, cost, cat, cls, rar, tgt, fx, ic, **kw):
    c = {'id': cid, 'name': name, 'cost': cost, 'cat': cat, 'cls': cls, 'rarity': rar, 'tgt': tgt, 'fx': fx, 'text': txt(fx, tgt), 'ic': ic}
    c.update(kw); return c
R, B, T, C = 'Rusher', 'Brawler', 'Tank', 'Caster'
A_, D_, X_, S_, U_ = 'Attack', 'Defense', 'Debuff & Control', 'Support', 'Ultimate'
CH = [
 card(201, 'Snowball Snipe', 1, A_, R, 'Common', 'E', [dmg(24)], '❄️'),
 card(202, 'Tinsel Whip', 1, A_, R, 'Common', 'E', [dmg(12, 2)], '🎀'),
 card(203, 'Sleigh Bell Barrage', 2, A_, R, 'Rare', 'E', [dmg(10, 5)], '🔔'),
 card(204, 'Mistletoe Ambush', 1, X_, R, 'Rare', 'E', [dmg(14), st('mark')], '🌿'),
 card(205, 'Reindeer Dash', 1, S_, R, 'Common', 'S', [spd(30, 2), draw(1)], '🦌'),
 card(206, 'Eggnog Fury', 2, A_, R, 'Epic', 'E', [dmg(30), ang(1, 2, 'self')], '🥛'),
 card(207, 'Grinch Grab', 1, X_, R, 'Rare', 'E', [dmg(10), {'k': 'stealshield', 'v': 25}], '🧤'),
 card(208, 'Last-Minute Gift Run', 0, S_, R, 'Epic', 'S', [{'k': 'energynext', 'n': 1}, self_hp(-10)], '🎁'),
 card(209, 'Candy Cane Combo', 2, A_, R, 'Epic', 'E', [dmg(18, 3), hype(10, 'self')], '🍭'),
 card(210, 'Blizzard Blitz', 3, U_, R, 'Legendary', 'EA', [dmg(30), spd(-25, 2)], '🌨️'),
 card(211, 'Humbug Hustle', 1, S_, R, 'Common', 'AA', [spd(15, 1)], '🏃'),
 card(212, 'Wrapping Paper Cut', 1, A_, R, 'Common', 'E', [dmg(15), st('burnout', 2, 0.5)], '🧻'),
 card(213, 'Fruitcake Fist', 1, A_, B, 'Common', 'E', [dmg(22), hype(10, 'self')], '🍰'),
 card(214, 'Turkey Tackle', 2, A_, B, 'Rare', 'E', [dmg(42), PUSH], '🦃'),
 card(215, 'Angry Elf Rage', 1, S_, B, 'Rare', 'S', [ang(2, 2)], '🧝'),
 card(216, 'Return to Sender', 2, D_, B, 'Epic', 'S', [ret(100, 1), shield(15)], '↩️'),
 card(217, 'Grudge Match', 2, A_, B, 'Rare', 'E', [dmg(38), ang(1, 2, 'self')], '🥊'),
 card(218, 'Coal in the Stocking', 1, X_, B, 'Common', 'E', [dmg(10), atk(-15, 2)], '🪨'),
 card(219, 'Snowman Smash', 2, A_, B, 'Common', 'E', [dmg(46)], '⛄'),
 card(220, 'Yule Log Roast', 1, D_, B, 'Common', 'S', [shield(22), ret(50, 1)], '🔥'),
 card(221, 'Holiday Hangover', 2, X_, B, 'Epic', 'E', [dmg(20), st('stun')], '🥴'),
 card(222, 'Krampus Mode', 3, U_, B, 'Legendary', 'S', [ang(4, 3), atk(25, 2), shield(30)], '👹'),
 card(223, 'Family Feud', 3, U_, B, 'Legendary', 'EA', [dmg(28), ang(1, 2, 'self')], '🍽️'),
 card(224, 'Wrath of the Wreath', 2, A_, B, 'Rare', 'E', [dmg(16, 3)], '🎄'),
 card(225, 'Pie Fight', 1, S_, B, 'Rare', 'S', [heal(20), ang(1, 2)], '🥧'),
 card(226, 'Cozy Sweater', 1, D_, T, 'Common', 'S', [shield(25)], '🧶'),
 card(227, 'Chimney Block', 2, D_, T, 'Rare', 'A', [{'k': 'intercept', 'scope': 'ally'}, shield(20, 'self')], '🧱'),
 card(228, 'Snow Fort', 2, D_, T, 'Rare', 'AA', [shield(18)], '⛺'),
 card(229, 'Humbug Barrier', 1, D_, T, 'Common', 'S', [inc(30, 1)], '🚧'),
 card(230, 'Karma Cookie', 1, D_, T, 'Epic', 'S', [ret(75, 1)], '🍪'),
 card(231, 'Fruitcake Fortress', 2, D_, T, 'Epic', 'S', [taunt(), ret(100, 1), shield(20)], '🏰'),
 card(232, 'Frostbite Aura', 2, X_, T, 'Rare', 'EA', [dmg(10), atk(-10, 2)], '🥶'),
 card(233, 'Nutcracker Stance', 1, D_, T, 'Common', 'S', [evade(), hype(10, 'self')], '🪖'),
 card(234, 'Ice Skating Lesson', 1, X_, T, 'Common', 'E', [dmg(12), spd(-25, 2)], '⛸️'),
 card(235, 'Grumpy Hug', 1, S_, T, 'Rare', 'A', [heal(25), cleanse(1)], '🫂'),
 card(236, 'Winter Solstice', 3, U_, T, 'Legendary', 'AA', [shield(35), ret(75, 1)], '🌅'),
 card(237, 'Mulled Cider', 1, S_, C, 'Common', 'AA', [heal(12)], '☕'),
 card(238, 'Jingle Hex', 1, X_, C, 'Common', 'E', [dmg(15), st('jam')], '🔔'),
 card(239, 'Mulled Wine Miasma', 2, X_, C, 'Rare', 'EA', [dmg(10), st('burnout', 2)], '🍷'),
 card(240, 'Snow Globe Prison', 2, X_, C, 'Epic', 'E', [st('stun'), st('silence')], '🔮'),
 card(241, 'Candle Vigil', 1, S_, C, 'Common', 'A', [atk(15, 2), draw(1)], '🕯️'),
 card(242, 'Aurora Blast', 2, A_, C, 'Rare', 'E', [dmg(45), hype(10, 'self')], '🌌'),
 card(243, 'Fairy Lights Overload', 2, A_, C, 'Epic', 'EA', [dmg(26)], '✨'),
 card(244, 'Wishlist Whisper', 1, S_, C, 'Rare', 'S', [draw(2)], '📜'),
 card(245, 'Spirit of Christmas Past', 2, S_, C, 'Epic', 'A', [heal(35), cleanse()], '👻'),
 card(246, 'Grudge Hex', 1, X_, C, 'Rare', 'E', [st('mark'), atk(-10, 2)], '🧿'),
 card(247, 'Elf Union Strike', 2, X_, C, 'Epic', 'EA', [st('jam'), {'k': 'energylose', 'n': 1}], '🪧'),
 card(248, 'Ghost of Christmas Wrath', 3, U_, C, 'Legendary', 'E', [dmg(70), {'k': 'execute', 'pct': 0.2}], '💀'),
 card(249, 'Christmas Miracle', 3, U_, C, 'Legendary', 'AA', [heal(40), cleanse(), draw(2)], '🌟'),
 card(250, 'Secret Santa Swap', 2, S_, C, 'Epic', 'A', [{'k': 'bonusaction', 'maxCost': 1}], '🎅'),
]
# one unique locked signature card per fighter: (fighter id, class, name, icon, cost, category, target, effects)
SIG = [
 (0, 'Angel', "Archangel's Descent", '👼', 2, S_, 'AA', [heal(20), shield(15), cleanse(1)]),
 (1, T, 'Iron Stocking', '🧦', 1, D_, 'S', [shield(30), ret(50, 1)]),
 (6, T, 'Gingerbread Wall', '🧱', 2, D_, 'S', [shield(40), taunt()]),
 (9, T, 'Big Boss Belly', '🎅', 2, D_, 'S', [inc(40, 1), heal(20)]),
 (18, T, 'Frosty Reflexes', '❄️', 1, D_, 'S', [evade(), shield(15)]),
 (22, T, 'Heavy Metal Carol', '🎸', 2, A_, 'E', [dmg(28), shield(20, 'self')]),
 (23, T, 'Passive-Aggressive Wrap', '🎁', 1, D_, 'S', [ret(100, 1), hype(10, 'self')]),
 (26, T, 'Snow Angel Guard', '😇', 1, D_, 'S', [{'k': 'intercept', 'scope': 'any'}, shield(20)]),
 (28, T, 'Cold Shoulder', '🥶', 1, X_, 'E', [atk(-20, 2), shield(15, 'self')]),
 (30, T, 'Wreath Armor', '💚', 1, D_, 'AA', [shield(15)]),
 (33, T, "Grumpy Uncle's Rant", '😤', 2, S_, 'S', [ang(2, 2), taunt()]),
 (40, T, 'Stuffing Slam', '🥘', 2, A_, 'E', [dmg(36), PUSH]),
 (44, T, 'Candy Cane Cudgel', '🍬', 1, A_, 'E', [dmg(20), shield(15, 'self')]),
 (45, T, 'Ho Ho Hold the Line', '🛡️', 2, D_, 'AA', [inc(25, 1)]),
 (46, T, 'Lump of Coal Retort', '⚫', 1, D_, 'S', [ret(75, 1), {'k': 'nexthitreduce', 'v': 15}]),
 (2, C, 'Aurora Memo', '📝', 1, S_, 'S', [draw(2)]),
 (3, C, 'Frost Spell Check', '🧊', 1, X_, 'E', [dmg(18), st('jam')]),
 (5, C, 'Hot Cocoa Hex', '🍫', 1, S_, 'A', [heal(25), cleanse(1)]),
 (10, C, 'Tinsel Tangle', '🪢', 2, X_, 'E', [dmg(10), st('stun')]),
 (11, C, 'Snowstorm Presentation', '📊', 2, X_, 'EA', [dmg(15), spd(-15, 1)]),
 (12, C, 'Chimney Smoke Screen', '💨', 1, X_, 'E', [acc(-30, 2), evade('self')]),
 (17, C, 'Elf Magic Overload', '🪄', 2, A_, 'E', [dmg(40), st('silence')]),
 (20, C, 'Mistletoe Meeting', '🌿', 1, X_, 'E', [st('mark'), atk(-10, 2)]),
 (25, C, "Santa's Spreadsheet", '📈', 2, A_, 'E', [dmg(34), hype(20, 'self')]),
 (27, C, 'Blue Christmas', '💙', 2, X_, 'EA', [atk(-15, 2)]),
 (34, C, 'Eggnog Mirage', '🥛', 1, S_, 'A', [evade(), heal(15)]),
 (35, C, 'Gift Tag Curse', '🏷️', 2, X_, 'E', [dmg(15), st('mark'), {'k': 'energylose', 'n': 1}]),
 (36, C, 'Fireplace Fairy', '🧚', 1, X_, 'E', [dmg(12), st('burnout', 2)]),
 (39, C, 'Tinsel Time Warp', '⏳', 1, S_, 'S', [{'k': 'energynext', 'n': 1}, draw(1)]),
 (42, C, 'Wishing Star', '⭐', 2, S_, 'A', [shield(20), atk(20, 2)]),
 (47, C, "Jester's Jingle", '🃏', 1, A_, 'ER', [dmg(16, 2), st('jam', 1, 0.5)]),
 (4, B, 'Gingerbread Gut Punch', '🍪', 2, A_, 'E', [dmg(34), ang(1, 2, 'self')]),
 (8, B, 'Mob Boss Bonus', '💰', 1, A_, 'E', [dmg(24), hype(20, 'self')]),
 (13, B, "Rudolph's Red Rage", '🦌', 2, S_, 'S', [ang(3, 2), atk(10, 2)]),
 (15, B, 'Fruitcake Brick', '🧈', 2, A_, 'E', [dmg(30), st('stun', 1, 0.35)]),
 (21, B, 'Pinecone Barrage', '🌲', 1, A_, 'E', [dmg(8, 3)]),
 (24, B, 'Wrapping Wrestler', '🤼', 1, A_, 'E', [{'k': 'removeshield', 'v': 30}, dmg(22)]),
 (29, B, 'Glass Cannon Cracker', '💥', 1, A_, 'E', [dmg(34), self_hp(-10)]),
 (32, B, "Evil Santa's Wrath", '😈', 2, S_, 'S', [ang(2, 2), ret(50, 1)]),
 (38, B, 'Snowplow Shove', '🚜', 1, A_, 'E', [dmg(26), PUSH]),
 (41, B, 'Boxing Day Brawl', '🥊', 2, A_, 'EA', [dmg(14)]),
 (43, B, 'Sledgehammer Sleigh', '🛷', 2, A_, 'E', [dmg(48)]),
 (48, B, 'Tipsy Tumble', '🥴', 1, A_, 'ER', [dmg(14, 2), evade('self')]),
 (7, R, 'Last-Second Delivery', '📦', 1, A_, 'E', [dmg(16, 2), spd(20, 1, 'self')]),
 (14, R, "Dasher's Dash", '🦌', 0, S_, 'S', [draw(1), spd(25, 1)]),
 (16, R, 'Icicle Throw', '🧊', 1, A_, 'E', [dmg(22), st('mark')]),
 (19, R, 'Quick Wrap', '🎀', 1, A_, 'E', [dmg(12, 2), shield(12, 'self')]),
 (31, R, 'Express Elf', '🧝', 1, S_, 'S', [{'k': 'bonusaction', 'maxCost': 1}]),
 (37, R, 'Peppermint Pounce', '🍭', 1, A_, 'E', [dmg(22), {'k': 'nextattackbonus', 'v': 10}]),
]
sig = [card(300 + f, n, c, cat, cls, 'Signature', t, fx, ic, only=f, sig=True) for f, cls, n, ic, c, cat, t, fx in SIG]
assert len(sig) == 49 and len({s['only'] for s in sig}) == 49 and len(CH) == 50 and len({c['id'] for c in CH}) == 50
json.dump({'version': 1, 'set': 'Christmas Chaos', 'cards': CH}, open(os.path.join(D, 'chaoscards.json'), 'w'), ensure_ascii=False, indent=1)
json.dump({'version': 1, 'note': 'One locked signature card per fighter. Added to that fighter automatically as a 5th card; no other fighter can use it.', 'cards': sig}, open(os.path.join(D, 'sigcards.json'), 'w'), ensure_ascii=False, indent=1)
from collections import Counter
print(Counter(c['rarity'] for c in CH), Counter(c['cls'] for c in CH), Counter(c['cat'] for c in CH))
