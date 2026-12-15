#!/usr/bin/env python3
"""Makes site/cards/101..108.webp (mastery skin card art) from the legendary skin portraits (FACES) inside christmas-clash.html."""
import re, json, base64, io, math, os
from PIL import Image, ImageDraw, ImageFilter, ImageChops
R = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..')) + '/'
html = open(R + 'christmas-clash.html', encoding='utf8').read()
faces = json.loads(re.search(r'const FACES=(\{.*?\});', html, re.S).group(1))
skin = json.load(open(R + 'cardbattle/skincards.json'))['cards']
COL = {47: '#e0204a', 3: '#ff2a2a', 27: '#3ddc84', 2: '#5b8cff', 0: '#ffd24a', 32: '#b03cff', 4: '#ffb02e', 8: '#ff3a3a'}
W, H = 392, 288
for c in skin:
    fid = c['only']; col = Image.new('RGB', (1, 1), COL[fid]).getpixel((0, 0))
    bg = Image.new('RGB', (W, H), (10, 6, 28)); px = bg.load()
    for y in range(H):
        for x in range(W):
            d = math.hypot(x - W / 2, y - H * 0.55) / (W * 0.62); k = max(0, 1 - d) ** 1.6
            a = math.atan2(y - H * 0.55, x - W / 2); ray = 0.5 + 0.5 * math.cos(a * 9)
            k2 = k * (0.55 + 0.45 * ray)
            px[x, y] = tuple(int(10 + (col[i] - 10) * k2 * 0.85) for i in range(3))
    img = Image.open(io.BytesIO(base64.b64decode(faces[str(fid)].split(',')[1]))).convert('RGBA')
    s = H * 1.02 / img.height; img = img.resize((int(img.width * s), int(img.height * s)), Image.LANCZOS)
    glow = Image.new('RGBA', bg.size, (0, 0, 0, 0)); a = img.split()[3].filter(ImageFilter.GaussianBlur(10)); gl = Image.new('RGBA', img.size, col + (255,)); gl.putalpha(a.point(lambda v: int(v * 0.8)))
    ox, oy = (W - img.width) // 2, H - img.height + 6
    bg = bg.convert('RGBA'); bg.alpha_composite(gl, (ox, oy)); bg.alpha_composite(img, (ox, oy))
    dr = ImageDraw.Draw(bg)
    for i in range(14):   # sparkles
        sx, sy = (i * 97 + fid * 31) % W, (i * 53 + fid * 17) % int(H * 0.8); r = 2 + (i % 3)
        dr.polygon([(sx, sy - r * 2), (sx + r // 2 + 1, sy), (sx, sy + r * 2), (sx - r // 2 - 1, sy)], fill=(255, 240, 180, 220))
    dr.rectangle([0, 0, W - 1, H - 1], outline=(255, 210, 74, 255), width=4)
    bg.convert('RGB').save(R + 'site/cards/%03d.webp' % c['id'], 'WEBP', quality=80)
print('wrote', len(skin), 'skin card images')
