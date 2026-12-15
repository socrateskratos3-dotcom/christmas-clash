#!/usr/bin/env python3
"""Renders the 100 Office Mayhem artwork-only SVGs to small WebP files: site/cards/NNN.webp (and the Android copy).
usage: python3 art.py <folder with the *_art.svg files>"""
import sys, os, glob, io, shutil
from playwright.sync_api import sync_playwright
from PIL import Image
src = sys.argv[1]; root = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
out = os.path.join(root, 'site', 'cards'); os.makedirs(out, exist_ok=True)
files = sorted(glob.glob(os.path.join(src, '*_art.svg')))
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox']); pg = b.new_page(viewport={'width': 654, 'height': 480})
    for f in files:
        n = int(os.path.basename(f).split('_')[0]); pg.goto('file://' + f); pg.wait_for_timeout(120)
        im = Image.open(io.BytesIO(pg.screenshot())).convert('RGB').resize((392, 288), Image.LANCZOS)
        im.save(os.path.join(out, '%03d.webp' % n), 'WEBP', quality=76, method=6)
    b.close()
sz = sum(os.path.getsize(x) for x in glob.glob(out + '/*.webp'))
print(len(files), 'cards,', round(sz / 1e6, 2), 'MB')
a = os.path.join(root, 'android-app', 'www', 'cards')
if os.path.isdir(os.path.dirname(a)): shutil.rmtree(a, ignore_errors=True); shutil.copytree(out, a)
