"""SPIKE: contrast of the slam warning (its line, 46 px from the pumpkin) with the floor just outside, per mode."""
import json, os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); VER = os.path.join(HERE, '../../.verify/ver')
os.chdir(os.path.expanduser('~/.cache/claude-scratch/cosecha-errante/arte/herramientas')); sys.path.insert(0, '.')
src = open('legible.py').read(); exec(src[:src.index('res={}')])
for m in sys.argv[1:]:
    d = f'{VER}/pelea-48-{m}-1280x720'; st = json.load(open(d + '/estado.json')); cam = st['camara']
    img = np.array(Image.open(d + '/01.png').convert('RGB').resize((640, 360), 0), float); Y, X = np.mgrid[0:360, 0:640] + .5
    best = None
    for q in st['enemigos']:
        if 'Calabaza' not in q['tipo']: continue
        for dx in range(-6, 7):
            for dy in range(-6, 7):
                r = np.hypot(X - (q['x'] - cam['x'] + dx), Y - (q['y'] - cam['y'] + dy)); ring = (r > 43) & (r < 46)
                red = (img[ring][:, 0] - img[ring][:, 1]).mean()
                if best is None or red > best[0]: best = (red, r)
    r = best[1]; out = []
    for c, k in CVD.items():
        L = lab(cvd(img, k)); bg = np.median(L[(r > 48) & (r < 54)], 0)
        edge = max(np.linalg.norm(np.median(L[(r > a) & (r < a + 1.2)], 0) - bg) for a in np.arange(42, 47, .5)); out.append(f'{c} {edge:.0f}')
    print(m, 'borde del aviso contra el suelo:', ' · '.join(out))
