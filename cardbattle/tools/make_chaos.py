#!/usr/bin/env python3
"""Builds chaoscards.json (Office Party set, ids 201-250) and sigcards.json (one locked signature card per fighter, ids 301-349).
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
 card(201, 'Sticky Note Snipe', 1, A_, R, 'Common', 'E', [dmg(24)], '📝'),
 card(202, 'Lanyard Whip', 1, A_, R, 'Common', 'E', [dmg(12, 2)], '🪪'),
 card(203, 'Stapler Barrage', 2, A_, R, 'Rare', 'E', [dmg(10, 5)], '📎'),
 card(204, 'Calendar Ambush', 1, X_, R, 'Rare', 'E', [dmg(14), st('mark')], '📅'),
 card(205, 'Coffee Run Dash', 1, S_, R, 'Common', 'S', [spd(30, 2), draw(1)], '☕'),
 card(206, 'Overtime Fury', 2, A_, R, 'Epic', 'E', [dmg(30), ang(1, 2, 'self')], '⏰'),
 card(207, 'Budget Grab', 1, X_, R, 'Rare', 'E', [dmg(10), {'k': 'stealshield', 'v': 25}], '💼'),
 card(208, 'Deadline Crunch', 0, S_, R, 'Epic', 'S', [{'k': 'energynext', 'n': 1}, self_hp(-10)], '🗓️'),
 card(209, 'Hole Punch Combo', 2, A_, R, 'Epic', 'E', [dmg(18, 3), hype(10, 'self')], '🖇️'),
 card(210, 'Paper Jam Blizzard', 3, U_, R, 'Legendary', 'EA', [dmg(30), spd(-25, 2)], '🖨️'),
 card(211, 'Rush Hour Hustle', 1, S_, R, 'Common', 'AA', [spd(15, 1)], '🚇'),
 card(212, 'Paper Cut', 1, A_, R, 'Common', 'E', [dmg(15), st('burnout', 2, 0.5)], '📄'),
 card(213, 'Donut Fist', 1, A_, B, 'Common', 'E', [dmg(22), hype(10, 'self')], '🍩'),
 card(214, 'Cubicle Charge', 2, A_, B, 'Rare', 'E', [dmg(42), PUSH], '🪑'),
 card(215, 'Passive-Aggressive Note', 1, S_, B, 'Rare', 'S', [ang(2, 2)], '🗒️'),
 card(216, 'Reply-All Backfire', 2, D_, B, 'Epic', 'S', [ret(100, 1), shield(15)], '📧'),
 card(217, 'Performance Review Grudge', 2, A_, B, 'Rare', 'E', [dmg(38), ang(1, 2, 'self')], '📋'),
 card(218, 'Written Warning', 1, X_, B, 'Common', 'E', [dmg(10), atk(-15, 2)], '⚠️'),
 card(219, 'Whiteboard Smash', 2, A_, B, 'Common', 'E', [dmg(46)], '🖍️'),
 card(220, 'Shredder Guard', 1, D_, B, 'Common', 'S', [shield(22), ret(50, 1)], '🗑️'),
 card(221, 'Monday Morning Hangover', 2, X_, B, 'Epic', 'E', [dmg(20), st('stun')], '😵'),
 card(222, 'Boss Mode', 3, U_, B, 'Legendary', 'S', [ang(4, 3), atk(25, 2), shield(30)], '👔'),
 card(223, 'Office Potluck Brawl', 3, U_, B, 'Legendary', 'EA', [dmg(28), ang(1, 2, 'self')], '🍲'),
 card(224, 'Inbox Avalanche', 2, A_, B, 'Rare', 'E', [dmg(16, 3)], '📨'),
 card(225, 'Free Pizza Day', 1, S_, B, 'Rare', 'S', [heal(20), ang(1, 2)], '🍕'),
 card(226, 'Cozy Cardigan', 1, D_, T, 'Common', 'S', [shield(25)], '🧥'),
 card(227, 'Cubicle Wall', 2, D_, T, 'Rare', 'A', [{'k': 'intercept', 'scope': 'ally'}, shield(20, 'self')], '🏢'),
 card(228, 'Open Office Barricade', 2, D_, T, 'Rare', 'AA', [shield(18)], '🗄️'),
 card(229, 'HR Policy', 1, D_, T, 'Common', 'S', [inc(30, 1)], '📜'),
 card(230, 'Anonymous Complaint', 1, D_, T, 'Epic', 'S', [ret(75, 1)], '📮'),
 card(231, 'Corner Office Fortress', 2, D_, T, 'Epic', 'S', [taunt(), ret(100, 1), shield(20)], '🏰'),
 card(232, 'Freezing AC', 2, X_, T, 'Rare', 'EA', [dmg(10), atk(-10, 2)], '🥶'),
 card(233, 'Standing Desk Stance', 1, D_, T, 'Common', 'S', [evade(), hype(10, 'self')], '🧍'),
 card(234, 'Wet Floor Sign', 1, X_, T, 'Common', 'E', [dmg(12), spd(-25, 2)], '⚠️'),
 card(235, 'Team Building Hug', 1, S_, T, 'Rare', 'A', [heal(25), cleanse(1)], '🫂'),
 card(236, 'Company Policy Lockdown', 3, U_, T, 'Legendary', 'AA', [shield(35), ret(75, 1)], '🏛️'),
 card(237, 'Watercooler Chat', 1, S_, C, 'Common', 'AA', [heal(12)], '💧'),
 card(238, 'Wi-Fi Outage', 1, X_, C, 'Common', 'E', [dmg(15), st('jam')], '📶'),
 card(239, 'Burnout Season', 2, X_, C, 'Rare', 'EA', [dmg(10), st('burnout', 2)], '🥵'),
 card(240, 'Endless Meeting', 2, X_, C, 'Epic', 'E', [st('stun'), st('silence')], '🗣️'),
 card(241, 'Motivational Poster', 1, S_, C, 'Common', 'A', [atk(15, 2), draw(1)], '🖼️'),
 card(242, 'Projector Blast', 2, A_, C, 'Rare', 'E', [dmg(45), hype(10, 'self')], '📽️'),
 card(243, 'Spreadsheet Overload', 2, A_, C, 'Epic', 'EA', [dmg(26)], '📊'),
 card(244, 'Office Supply Order', 1, S_, C, 'Rare', 'S', [draw(2)], '📦'),
 card(245, 'HR Wellness Day', 2, S_, C, 'Epic', 'A', [heal(35), cleanse()], '🧘'),
 card(246, "Micromanager's Glare", 1, X_, C, 'Rare', 'E', [st('mark'), atk(-10, 2)], '👀'),
 card(247, 'Union Walkout', 2, X_, C, 'Epic', 'EA', [st('jam'), {'k': 'energylose', 'n': 1}], '🪧'),
 card(248, 'Downsizing Memo', 3, U_, C, 'Legendary', 'E', [dmg(70), {'k': 'execute', 'pct': 0.2}], '📉'),
 card(249, 'Surprise Bonus', 3, U_, C, 'Legendary', 'AA', [heal(40), cleanse(), draw(2)], '💰'),
 card(250, 'Delegation', 2, S_, C, 'Epic', 'A', [{'k': 'bonusaction', 'maxCost': 1}], '🤝'),
]
# one unique locked signature card per fighter: (fighter id, class, name, icon, cost, category, target, effects)
SIG = [
 (0, 'Angel', "CEO's Blessing", '👑', 2, S_, 'AA', [heal(20), shield(15), cleanse(1)]),
 (1, T, 'Iron Filing Cabinet', '🗄️', 1, D_, 'S', [shield(30), ret(50, 1)]),
 (6, T, 'Reinforced Partition', '🧱', 2, D_, 'S', [shield(40), taunt()]),
 (9, T, 'Executive Lunch', '🍱', 2, D_, 'S', [inc(40, 1), heal(20)]),
 (18, T, 'Alt-Tab Escape', '⌨️', 1, D_, 'S', [evade(), shield(15)]),
 (22, T, 'Printer Thunder', '🖨️', 2, A_, 'E', [dmg(28), shield(20, 'self')]),
 (23, T, 'Passive-Aggressive Email', '📧', 1, D_, 'S', [ret(100, 1), hype(10, 'self')]),
 (26, T, 'Security Badge Check', '🪪', 1, D_, 'S', [{'k': 'intercept', 'scope': 'any'}, shield(20)]),
 (28, T, 'Silent Treatment', '🤐', 1, X_, 'E', [atk(-20, 2), shield(15, 'self')]),
 (30, T, 'Safety Briefing', '🦺', 1, D_, 'AA', [shield(15)]),
 (33, T, "Grumpy Manager's Rant", '😤', 2, S_, 'S', [ang(2, 2), taunt()]),
 (40, T, 'Filing Cabinet Slam', '🗃️', 2, A_, 'E', [dmg(36), PUSH]),
 (44, T, 'Rolled-Up Memo', '🗞️', 1, A_, 'E', [dmg(20), shield(15, 'self')]),
 (45, T, 'Hold the Line', '☎️', 2, D_, 'AA', [inc(25, 1)]),
 (46, T, 'Snarky Reply', '💬', 1, D_, 'S', [ret(75, 1), {'k': 'nexthitreduce', 'v': 15}]),
 (2, C, 'Meeting Minutes', '📝', 1, S_, 'S', [draw(2)]),
 (3, C, 'Spell Check Hex', '🔤', 1, X_, 'E', [dmg(18), st('jam')]),
 (5, C, 'Coffee Break Boost', '☕', 1, S_, 'A', [heal(25), cleanse(1)]),
 (10, C, 'Cable Tangle', '🪢', 2, X_, 'E', [dmg(10), st('stun')]),
 (11, C, 'Death by PowerPoint', '📊', 2, X_, 'EA', [dmg(15), spd(-15, 1)]),
 (12, C, 'Out of Office Reply', '🏖️', 1, X_, 'E', [acc(-30, 2), evade('self')]),
 (17, C, 'Turn It Off and On', '🔌', 2, A_, 'E', [dmg(40), st('silence')]),
 (20, C, 'Surprise Meeting', '📅', 1, X_, 'E', [st('mark'), atk(-15, 2), dmg(6)]),
 (25, C, 'Pivot Table Strike', '📈', 2, A_, 'E', [dmg(34), hype(20, 'self')]),
 (27, C, 'Blue Monday', '💙', 2, X_, 'EA', [atk(-25, 2), dmg(10)]),
 (34, C, 'Remote Work Mirage', '🏠', 1, S_, 'A', [evade(), heal(6)]),
 (35, C, 'Name Tag Curse', '🏷️', 2, X_, 'E', [dmg(22), st('mark'), {'k': 'energylose', 'n': 1}]),
 (36, C, 'Space Heater Sprite', '🔥', 1, X_, 'E', [dmg(12), st('burnout', 2)]),
 (39, C, 'Overtime Warp', '⏳', 1, S_, 'S', [{'k': 'energynext', 'n': 1}, draw(1)]),
 (42, C, 'Employee of the Month', '⭐', 2, S_, 'A', [shield(20), atk(20, 2)]),
 (47, C, 'Office Clown', '🤡', 1, A_, 'ER', [dmg(16, 2), st('jam', 1, 0.5)]),
 (4, B, 'Cubicle Gut Punch', '👊', 2, A_, 'E', [dmg(34), ang(1, 2, 'self')]),
 (8, B, 'Boss Bonus', '💰', 1, A_, 'E', [dmg(24), hype(20, 'self')]),
 (13, B, 'Red Pen Rage', '🖊️', 2, S_, 'S', [ang(3, 2), atk(10, 2)]),
 (15, B, 'Binder Brick', '📚', 2, A_, 'E', [dmg(30), st('stun', 1, 0.35)]),
 (21, B, 'Paperclip Barrage', '📎', 1, A_, 'E', [dmg(8, 3)]),
 (24, B, 'Tape Dispenser Takedown', '🤼', 1, A_, 'E', [{'k': 'removeshield', 'v': 30}, dmg(22)]),
 (29, B, 'Reply-All Cannon', '💥', 1, A_, 'E', [dmg(34), self_hp(-10)]),
 (32, B, "Micromanager's Wrath", '😈', 2, S_, 'S', [ang(3, 2), ret(60, 1), shield(12)]),
 (38, B, 'Rolling Chair Shove', '🪑', 1, A_, 'E', [dmg(26), PUSH]),
 (41, B, 'Break Room Brawl', '🥊', 2, A_, 'EA', [dmg(14)]),
 (43, B, 'Budget Hammer', '🔨', 2, A_, 'E', [dmg(48)]),
 (48, B, 'Happy Hour Tumble', '🍻', 1, A_, 'ER', [dmg(14, 2), evade('self')]),
 (7, R, 'Last-Minute Delivery', '📦', 1, A_, 'E', [dmg(16, 2), spd(20, 1, 'self')]),
 (14, R, 'Coffee Run', '🏃', 0, S_, 'S', [draw(1), spd(25, 1)]),
 (16, R, 'Letter Opener', '✉️', 1, A_, 'E', [dmg(22), st('mark')]),
 (19, R, 'Quick Filing', '🗂️', 1, A_, 'E', [dmg(12, 2), shield(12, 'self')]),
 (31, R, 'Express Intern', '🧑‍💼', 1, S_, 'S', [{'k': 'bonusaction', 'maxCost': 1}]),
 (37, R, 'Breath Mint Pounce', '🍬', 1, A_, 'E', [dmg(22), {'k': 'nextattackbonus', 'v': 10}]),
]
ICON = {201: 'sticky-note', 202: 'id-card', 203: 'paperclip', 204: 'calendar-clock', 205: 'coffee', 206: 'alarm-clock', 207: 'briefcase', 208: 'calendar-x', 209: 'link', 210: 'printer', 211: 'train-front', 212: 'scissors', 213: 'cookie', 214: 'armchair', 215: 'message-square-warning', 216: 'reply-all', 217: 'clipboard-list', 218: 'triangle-alert', 219: 'presentation', 220: 'trash-2', 221: 'battery-low', 222: 'briefcase-business', 223: 'utensils', 224: 'inbox', 225: 'pizza', 226: 'shirt', 227: 'building-2', 228: 'archive', 229: 'scroll-text', 230: 'mailbox', 231: 'landmark', 232: 'snowflake', 233: 'person-standing', 234: 'droplets', 235: 'hand-heart', 236: 'lock', 237: 'glass-water', 238: 'wifi-off', 239: 'flame', 240: 'messages-square', 241: 'image', 242: 'projector', 243: 'table-2', 244: 'package', 245: 'heart-pulse', 246: 'eye', 247: 'megaphone', 248: 'trending-down', 249: 'banknote', 250: 'handshake'}
SIGICON = {0: 'crown', 1: 'archive', 6: 'brick-wall', 9: 'sandwich', 18: 'keyboard', 22: 'printer', 23: 'mail', 26: 'badge-check', 28: 'volume-x', 30: 'hard-hat', 33: 'angry', 40: 'file-box', 44: 'newspaper', 45: 'phone', 46: 'message-circle', 2: 'notebook-pen', 3: 'spell-check', 5: 'coffee', 10: 'cable', 11: 'presentation', 12: 'sun', 17: 'power', 20: 'calendar-days', 25: 'trending-up', 27: 'cloud-rain', 34: 'house', 35: 'tag', 36: 'flame', 39: 'hourglass', 42: 'star', 47: 'smile', 4: 'swords', 8: 'coins', 13: 'pen', 15: 'library', 21: 'paperclip', 24: 'scissors', 29: 'bomb', 32: 'skull', 38: 'truck', 41: 'shield-alert', 43: 'hammer', 48: 'beer', 7: 'package', 14: 'footprints', 16: 'mail-open', 19: 'folder-open', 31: 'user-round', 37: 'candy'}
sig = [card(300 + f, n, c, cat, cls, 'Signature', t, fx, ic, only=f, sig=True) for f, cls, n, ic, c, cat, t, fx in SIG]
for c in CH: c['ic'] = ICON[c['id']]
for c in sig: c['ic'] = SIGICON[c['only']]
assert len(sig) == 49 and len({s['only'] for s in sig}) == 49 and len(CH) == 50 and len({c['id'] for c in CH}) == 50
json.dump({'version': 1, 'set': 'Office Party', 'cards': CH}, open(os.path.join(D, 'chaoscards.json'), 'w'), ensure_ascii=False, indent=1)
json.dump({'version': 1, 'note': 'One locked signature card per fighter. Added to that fighter automatically as a 5th card; no other fighter can use it.', 'cards': sig}, open(os.path.join(D, 'sigcards.json'), 'w'), ensure_ascii=False, indent=1)
from collections import Counter
print(Counter(c['rarity'] for c in CH), Counter(c['cls'] for c in CH), Counter(c['cat'] for c in CH))
