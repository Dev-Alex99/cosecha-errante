"""SPIKE: same method as arte/herramientas/legible.py, over the captures of each light mode, plus the players.
usage: <arte>/.venv/bin/python legible_luz.py <scenario> <mode>...   (from any folder)"""
import json, os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); VER = os.path.join(HERE, '../../.verify/ver')
os.chdir(os.path.expanduser('~/.cache/claude-scratch/cosecha-errante/arte/herramientas')); sys.path.insert(0, '.')
src = open('legible.py').read(); exec(src[:src.index('res={}')])  # only the functions; the rest writes files
R['player'] = 7
scen, modes = sys.argv[1], sys.argv[2:]
for m in modes:
    d = f'{VER}/{scen}-{m}-1280x720'; st = json.load(open(d + '/estado.json')); cam = st['camara']
    img = np.array(Image.open(d + '/01.png').convert('RGB').resize((640, 360), 0), float)
    # without the interface, which covers enemies: outside its boxes only
    hud = lambda x, y: (165 < x < 475 and y < 42) or (225 < x < 415 and y > 298)
    foes = [(key(q['tipo']), q['x'], q['y']) for q in st['enemigos'] if not hud(q['x'] - cam['x'], q['y'] - cam['y'])]
    who = [('player', q['x'], q['y']) for q in st['jugadores']]
    a, b = med(img, foes, -cam['x'], -cam['y']), med(img, who, -cam['x'], -cam['y'])
    print(f'{scen} {m:18}', ' '.join(f"{k}: {v['mediana']}/{v['p10']}/{v['bajo20']}de{v['n']}" for k, v in a.items()), '| jugadores', ' '.join(str(v['mediana']) for v in b.values()))
