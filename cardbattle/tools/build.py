#!/usr/bin/env python3
"""Bundles the card battle (cards, fighters, engine, CPU, screen) into christmas-clash.html between the CB markers,
then regenerates site/play.html and the Android copy. Run after any change in cardbattle/.   python3 cardbattle/tools/build.py"""
import json, os, shutil
R = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..')) + '/'
CB = R + 'cardbattle/'
rd = lambda p: open(p, encoding='utf8').read()
cards = json.dumps(json.load(open(CB + 'cards.json'))['cards'], separators=(',', ':'), ensure_ascii=False)
skin = json.dumps(json.load(open(CB + 'skincards.json'))['cards'], separators=(',', ':'), ensure_ascii=False)
chaos = json.dumps(json.load(open(CB + 'chaoscards.json'))['cards'], separators=(',', ':'), ensure_ascii=False)
sig = json.dumps(json.load(open(CB + 'sigcards.json'))['cards'], separators=(',', ':'), ensure_ascii=False)
fighters = json.dumps(json.load(open(CB + 'fighters.json')), separators=(',', ':'))
bundle = '<!--CB:START--><script id="cardbattle">window.CC_CARDS=%s;window.CC_SKIN=%s;window.CC_CHAOS=%s;window.CC_SIG=%s;window.CC_FIGHTERS=%s;\n%s\n%s\n%s\n%s\n%s\n%s\n%s\n%s</script><!--CB:END-->' % (cards, skin, chaos, sig, fighters, rd(CB + 'engine.js'), rd(CB + 'cpu.js'), rd(CB + 'fx.js'), rd(CB + 'store.js'), rd(CB + 'net.js'), rd(CB + 'pve.js'), rd(CB + 'wiki.js'), rd(CB + 'ui.js'))
recs = open(CB + 'recs.json', encoding='utf8').read() if os.path.exists(CB + 'recs.json') else 'null'
bundle = bundle.replace('window.CC_CARDS=', 'window.CC_RECS=%s;window.CC_CARDS=' % recs, 1)
s = rd(R + 'christmas-clash.html')
if '<!--CB:START-->' in s:
    a = s.index('<!--CB:START-->'); b = s.index('<!--CB:END-->') + len('<!--CB:END-->'); s = s[:a] + bundle + s[b:]
else:
    assert s.rstrip().endswith('</body></html>'); s = s.rstrip()[:-len('</body></html>')] + bundle + '</body></html>\n'
open(R + 'christmas-clash.html', 'w', encoding='utf8').write(s)
# website and Android copies (same as before)
a = '<script src="config.js"></script></head>'; assert s.count(a) == 1
p = s.replace(a, '<script src="config.js"></script><link rel="manifest" href="manifest.webmanifest"><meta name="theme-color" content="#1a0f2e"><link rel="icon" href="assets/icons/icon-192.png"><link rel="apple-touch-icon" href="assets/icons/icon-192.png"></head>')
p = p.rstrip()[:-len('</body></html>')] + "<script>if('serviceWorker' in navigator)addEventListener('load',()=>navigator.serviceWorker.register('sw.js').catch(()=>{}))</script></body></html>\n"
open(R + 'site/play.html', 'w', encoding='utf8').write(p)
for d in ['android-app/www/index.html', 'android-app/android/app/src/main/assets/public/index.html']:
    if os.path.isdir(os.path.dirname(R + d)): shutil.copy(R + 'christmas-clash.html', R + d)
for d in ['android-app/www/cards', 'android-app/android/app/src/main/assets/public/cards']:
    if os.path.isdir(os.path.dirname(R + d)): shutil.rmtree(R + d, ignore_errors=True); shutil.copytree(R + 'site/cards', R + d)
print('built: bundle %d KB, game %d KB' % (len(bundle) // 1024, len(s) // 1024))
