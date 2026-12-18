#!/usr/bin/env python3
"""Rewrites the card_rarity rows in site/supabase/cards.sql from cards.json. Run after changing a card's rarity, then run the SQL again in Supabase."""
import json, os
R = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..')) + '/'
cards = json.load(open(R + 'cardbattle/cards.json'))['cards'] + json.load(open(R + 'cardbattle/chaoscards.json'))['cards']
rows = ',\n'.join("  (%d,'%s')" % (c['id'], c['rarity']) for c in cards)
p = R + 'site/supabase/cards.sql'; s = open(p).read()
a = s.index('-- RARITY:START') + len('-- RARITY:START\n'); b = s.index('-- RARITY:END')
s = s[:a] + 'insert into public.card_rarity (id, rarity) values\n' + rows + '\non conflict (id) do update set rarity = excluded.rarity;\n' + s[b:]
open(p, 'w').write(s); print('updated', len(cards), 'rows')
