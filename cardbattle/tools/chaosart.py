#!/usr/bin/env python3
"""Cartoon art (same style as the starter set) for Office Party 201-250 and signatures 301-349 -> site/cards/NNN.webp (+ Android copy)."""
import json, os, io, shutil, re, random
from playwright.sync_api import sync_playwright
from PIL import Image
root = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..')); cb = os.path.join(root, 'cardbattle')
cards = json.load(open(cb + '/chaoscards.json'))['cards'] + json.load(open(cb + '/sigcards.json'))['cards']
out = os.path.join(root, 'site', 'cards'); os.makedirs(out, exist_ok=True)
ICD = '/tmp/ic/node_modules/lucide-static/icons/'
SKIN = ['#f2b98a', '#c98a5a', '#8d5a36', '#ffd2b0', '#e0a070']
HAIR = ['#e8302a', '#1b1b3a', '#5a3a1e', '#f0c030', '#d8d8d8', '#2a2a2a', '#ff7a1a']
TIE = ['#2a7bff', '#2fbf4a', '#ff7a1a', '#e8302a', '#a040ff', '#ffcc00', '#00b8c8']
PROP = {'Attack': '#ff9a8a', 'Defense': '#8ac8ff', 'Support': '#9af0a8', 'Debuff & Control': '#d0a0ff', 'Ultimate': '#ffe070'}
K = '#14141c'
def prop(name, col, size):
    v = open(ICD + name + '.svg').read()
    inner = re.search(r'<svg[^>]*>(.*)</svg>', v, re.S).group(1)
    s = size / 24.0
    return ('<g transform="scale(%.3f) translate(-12 -12)" stroke-linecap="round" stroke-linejoin="round">'
            '<g fill="none" stroke="%s" stroke-width="3.1">%s</g><g fill="%s" stroke="%s" stroke-width="1.3">%s</g></g>') % (s, K, inner, col, K, inner), s
def burst(cx, cy, r, c1, c2):
    pts = []
    for i in range(16):
        a = i * 3.14159 / 8; rr = r if i % 2 == 0 else r * .55
        import math; pts.append('%.1f,%.1f' % (cx + rr * math.cos(a), cy + rr * math.sin(a)))
    return '<polygon points="%s" fill="%s" stroke="%s" stroke-width="4" stroke-linejoin="round"/>' % (' '.join(pts), c1, K) + \
           '<circle cx="%d" cy="%d" r="%d" fill="%s"/>' % (cx, cy, r * .3, c2)
def paper(x, y, rot):
    return ('<g transform="translate(%d %d) rotate(%d)"><rect x="-13" y="-17" width="26" height="34" rx="2" fill="#fff" stroke="%s" stroke-width="3"/>'
            '<path d="M-7-8h14M-7-2h14M-7 4h9" stroke="#999" stroke-width="2"/></g>') % (x, y, rot, K)
def person(r, sig, cx=104, cy=0):
    sk = r.choice(SKIN); hc = r.choice(HAIR); tc = r.choice(TIE); mood = r.choice(['rage', 'grin', 'panic', 'smug'])
    x = cx
    spikes = ''.join('%d,%d ' % (x - 34 + i * 8.5, 108 - (22 if i % 2 else 6) - (6 if i in (3, 4, 5) else 0)) for i in range(9))
    hair = r.choice(['spike', 'flat', 'mohawk'])
    if hair == 'spike': h = '<polygon points="%d,112 %s %d,112" fill="%s" stroke="%s" stroke-width="4" stroke-linejoin="round"/>' % (x - 34, spikes, x + 34, hc, K)
    elif hair == 'flat': h = '<path d="M%d 112 Q%d 70 %d 70 Q%d 70 %d 112 Q%d 98 %d 96 Q%d 98 %d 112Z" fill="%s" stroke="%s" stroke-width="4" stroke-linejoin="round"/>' % (x - 35, x - 36, x, x + 36, x + 35, x + 14, x, x - 14, x - 35, hc, K)
    else: h = '<polygon points="%d,100 %d,66 %d,84 %d,60 %d,86 %d,66 %d,100" fill="%s" stroke="%s" stroke-width="4" stroke-linejoin="round"/>' % (x - 16, x - 14, x - 6, x, x + 6, x + 14, x + 16, hc, K)
    eyes = {'rage': '<path d="M%d 112l16 7M%d 112l-16 7" stroke="%s" stroke-width="5"/><circle cx="%d" cy="124" r="4" fill="%s"/><circle cx="%d" cy="124" r="4" fill="%s"/>',
            'grin': '', 'panic': '', 'smug': ''}
    if mood == 'rage': face = '<path d="M%d 112l15 7M%d 112l-15 7" stroke="%s" stroke-width="5" stroke-linecap="round"/><circle cx="%d" cy="124" r="4.5" fill="%s"/><circle cx="%d" cy="124" r="4.5" fill="%s"/><path d="M%d 142h24" stroke="%s" stroke-width="5" stroke-linecap="round"/><rect x="%d" y="140" width="24" height="9" fill="#fff" stroke="%s" stroke-width="3"/>' % (x - 24, x + 24, K, x - 13, K, x + 13, K, x - 12, K, x - 12, K)
    elif mood == 'grin': face = '<circle cx="%d" cy="123" r="5" fill="%s"/><circle cx="%d" cy="123" r="5" fill="%s"/><path d="M%d 137q14 18 28 0z" fill="#fff" stroke="%s" stroke-width="4" stroke-linejoin="round"/>' % (x - 13, K, x + 13, K, x - 14, K)
    elif mood == 'panic': face = '<circle cx="%d" cy="122" r="9" fill="#fff" stroke="%s" stroke-width="3.5"/><circle cx="%d" cy="122" r="9" fill="#fff" stroke="%s" stroke-width="3.5"/><circle cx="%d" cy="123" r="3.5" fill="%s"/><circle cx="%d" cy="123" r="3.5" fill="%s"/><path d="M%d 146q10-12 20 0" fill="none" stroke="%s" stroke-width="4.5" stroke-linecap="round"/><path d="M%d 100q4 8 0 16" stroke="#6ad0ff" stroke-width="4" fill="none" stroke-linecap="round"/>' % (x - 13, K, x + 13, K, x - 13, K, x + 13, K, x - 10, K, x + 36)
    else: face = '<path d="M%d 122q6-6 12 0M%d 122q6-6 12 0" fill="none" stroke="%s" stroke-width="4.5" stroke-linecap="round"/><path d="M%d 138q12 8 26-4" fill="none" stroke="%s" stroke-width="4.5" stroke-linecap="round"/>' % (x - 19, x + 7, K, x - 12, K)
    up = r.choice([0, 1])
    armL = '<path d="M%d 168 L%d %d" stroke="%s" stroke-width="15" stroke-linecap="round"/><path d="M%d 168 L%d %d" stroke="%s" stroke-width="8" stroke-linecap="round"/><circle cx="%d" cy="%d" r="9" fill="%s" stroke="%s" stroke-width="3.5"/>' % (x - 28, x - 52, 150 - up * 30, K, x - 28, x - 52, 150 - up * 30, sk, x - 52, 150 - up * 30, sk, K)
    armR = '<path d="M%d 168 L%d 140" stroke="%s" stroke-width="15" stroke-linecap="round"/><path d="M%d 168 L%d 140" stroke="%s" stroke-width="8" stroke-linecap="round"/><circle cx="%d" cy="140" r="9" fill="%s" stroke="%s" stroke-width="3.5"/>' % (x + 28, x + 56, K, x + 28, x + 56, sk, x + 56, sk, K)
    return ('<ellipse cx="%d" cy="248" rx="62" ry="10" fill="#00000030"/>'
            '<rect x="%d" y="208" width="22" height="30" fill="#1c2a5a" stroke="%s" stroke-width="4"/><rect x="%d" y="208" width="22" height="30" fill="#1c2a5a" stroke="%s" stroke-width="4"/>'
            '<ellipse cx="%d" cy="242" rx="17" ry="8" fill="#e8302a" stroke="%s" stroke-width="4"/><ellipse cx="%d" cy="242" rx="17" ry="8" fill="#e8302a" stroke="%s" stroke-width="4"/>'
            '%s%s'
            '<rect x="%d" y="154" width="56" height="62" rx="8" fill="#fff" stroke="%s" stroke-width="4"/>'
            '<polygon points="%d,156 %d,156 %d,200 %d,208 %d,200" fill="%s" stroke="%s" stroke-width="3.5" stroke-linejoin="round"/>'
            '<circle cx="%d" cy="120" r="35" fill="%s" stroke="%s" stroke-width="4.5"/>%s%s') % (
        x, x - 26, K, x + 4, K, x - 14, K, x + 14, K, armL, armR, x - 28, K, x - 6, x + 6, x + 5, x, x - 5, tc, K, x, sk, K, face, h)
def svg(c):
    r = random.Random(c['id'] * 7919); sig = c.get('sig')
    flip = c['id'] % 2
    b = ''.join('<rect x="%d" y="%d" width="%d" height="%d" fill="#dcdcdc"/>' % (bx, 235 - bh, bw, bh) + ''.join('<rect x="%d" y="%d" width="9" height="12" fill="#ecebc4"/>' % (bx + 8 + i % 2 * 24, 235 - bh + 10 + (i // 2) * 24) for i in range(bh // 24 * 2)) for bx, bw, bh in ((8, 52, 140), (62, 62, 190), (300, 52, 150), (340, 52, 185)))
    ground = '<rect y="235" width="392" height="53" fill="#b5b5b5"/>'
    bg = '#fff6d8' if sig else '#ffffff'
    col = PROP[c['cat']]
    p, s = prop(c['ic'], col, 118)
    fx = ''
    if c['cat'] in ('Attack', 'Ultimate'): fx = burst(250, 120, 34, '#ffb020', '#ff3a20')
    elif c['cat'] == 'Defense': fx = '<circle cx="290" cy="170" r="84" fill="#7ad0ff" fill-opacity=".28" stroke="#2a8aff" stroke-width="5" stroke-dasharray="14 8"/>'
    elif c['cat'] == 'Support': fx = ''.join('<path d="M%d %dh14M%d %dv14" stroke="#1fb84a" stroke-width="6" stroke-linecap="round" transform="translate(%d %d)"/>' % (a, b2 + 7, a + 7, b2, 0, 0) for a, b2 in ((230, 96), (350, 130), (232, 214)))
    else: fx = ''.join('<path d="M%d %dl10 -16 6 10 10 -14" fill="none" stroke="#ff3a20" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>' % (a, b2) for a, b2 in ((238, 108), (336, 96)))
    if sig: fx = '<circle cx="290" cy="165" r="92" fill="#ffd43a" fill-opacity=".45"/>' + ''.join('<path d="M%d %dl3 8 8 3-8 3-3 8-3-8-8-3 8-3z" fill="#fff" stroke="%s" stroke-width="2"/>' % (a, b2, K) for a, b2 in ((226, 96), (352, 120), (340, 230), (230, 220))) + fx
    papers = ''.join(paper(r.randint(150, 360), r.randint(36, 110), r.randint(-30, 30)) for _ in range(2))
    inner = fx + '<g transform="translate(290 168) rotate(%d)">%s</g>' % (r.choice([-14, -8, 8, 14]), p) + papers + person(r, sig)
    if flip: inner = '<g transform="translate(392 0) scale(-1 1)">%s</g>' % inner
    return '<svg xmlns="http://www.w3.org/2000/svg" width="392" height="288" viewBox="0 0 392 288"><rect width="392" height="288" fill="%s"/>%s%s%s%s</svg>' % (bg, b, ground, inner, '<rect y="278" width="392" height="10" fill="url(#g)"/><defs><linearGradient id="g"><stop offset="0" stop-color="#ffe27a"/><stop offset=".5" stop-color="#ff7ad9"/><stop offset="1" stop-color="#4af2ff"/></linearGradient></defs>' if sig else '')
with sync_playwright() as p:
    br = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox']); pg = br.new_page(viewport={'width': 392, 'height': 288}, device_scale_factor=2)
    for c in cards:
        pg.set_content('<body style="margin:0">' + svg(c)); pg.wait_for_timeout(20)
        Image.open(io.BytesIO(pg.screenshot())).convert('RGB').resize((392, 288), Image.LANCZOS).save(os.path.join(out, '%03d.webp' % c['id']), 'WEBP', quality=78, method=6)
    br.close()
a = os.path.join(root, 'android-app', 'www', 'cards')
if os.path.isdir(os.path.dirname(a)):
    os.makedirs(a, exist_ok=True)
    for c in cards: shutil.copy(os.path.join(out, '%03d.webp' % c['id']), a)
print(len(cards), 'art files')
