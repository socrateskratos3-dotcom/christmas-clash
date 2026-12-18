#!/usr/bin/env python3
"""Draws art for the Christmas Chaos set (201-250) and the signature cards (301-349) into site/cards/NNN.webp (+ Android copy)."""
import json, os, io, shutil
from playwright.sync_api import sync_playwright
from PIL import Image
root = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..')); cb = os.path.join(root, 'cardbattle')
cards = json.load(open(cb + '/chaoscards.json'))['cards'] + json.load(open(cb + '/sigcards.json'))['cards']
COL = {'Rusher': ('#ff9a3a', '#7a2a00'), 'Brawler': ('#ff5a6a', '#5a0a1a'), 'Tank': ('#4aa8ff', '#0a2a5a'), 'Caster': ('#c870ff', '#35105a'), 'Angel': ('#ffe27a', '#6a4a00')}
out = os.path.join(root, 'site', 'cards'); os.makedirs(out, exist_ok=True)
def html(c):
    a, b = COL[c['cls']]; sig = c.get('sig')
    ring = '#ffe9a0' if sig else '#ffffff'
    flakes = ''.join('<i style="left:%d%%;top:%d%%;font-size:%dpx;opacity:%.2f">%s</i>' % ((k * 37) % 96, (k * 53) % 90, 14 + (k * 7) % 16, .25 + (k % 4) * .1, '✦' if sig else '❄') for k in range(14))
    t = '''<html><body style="margin:0"><div style="position:relative;width:392px;height:288px;overflow:hidden;background:radial-gradient(circle at 50% 42%,@A 0,@B 78%)">
<style>i{position:absolute;color:#fff;font-style:normal}</style>@FL
<div style="position:absolute;left:50%;top:50%;width:210px;height:210px;margin:-105px 0 0 -105px;border-radius:50%;background:radial-gradient(circle,@R66,transparent 68%);border:4px solid @R88;box-shadow:0 0 38px @A"></div>
<div style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:132px;filter:drop-shadow(0 8px 10px #0009)">@IC</div>@BAR</div></body></html>'''
    bar = '<div style="position:absolute;left:0;right:0;bottom:0;height:10px;background:linear-gradient(90deg,#ffe27a,#ff7ad9,#4af2ff)"></div>' if sig else ''
    for k, v in (('@FL', flakes), ('@BAR', bar), ('@IC', c['ic']), ('@A', a), ('@B', b), ('@R', ring)): t = t.replace(k, v)
    return t
with sync_playwright() as p:
    br = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox']); pg = br.new_page(viewport={'width': 392, 'height': 288})
    for c in cards:
        pg.set_content(html(c)); pg.wait_for_timeout(40)
        Image.open(io.BytesIO(pg.screenshot())).convert('RGB').save(os.path.join(out, '%03d.webp' % c['id']), 'WEBP', quality=80, method=6)
    br.close()
a = os.path.join(root, 'android-app', 'www', 'cards')
if os.path.isdir(os.path.dirname(a)):
    os.makedirs(a, exist_ok=True)
    for c in cards: shutil.copy(os.path.join(out, '%03d.webp' % c['id']), a)
print(len(cards), 'art files')
