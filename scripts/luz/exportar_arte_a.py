"""SPIKE: renders one still of each direction-A sprite, to judge the light with the art it is meant for."""
import os, sys, numpy as np
from PIL import Image
out = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../packages/client/src/spike-art'); os.makedirs(out, exist_ok=True)
os.chdir(os.path.expanduser('~/.cache/claude-scratch/cosecha-errante/arte/herramientas')); sys.path.insert(0, '.')
import a_scene as M, a_sprites as SA
def save(name, a, foot=0, rim=None):
    a = a[:a.shape[0] - foot].copy()
    if rim:
        p = np.zeros((a.shape[0] + 2, a.shape[1] + 2, 4), np.uint8); p[1:-1, 1:-1] = a; m = p[..., 3] > 0
        o = m.copy(); o[1:] |= m[:-1]; o[:-1] |= m[1:]; o[:, 1:] |= m[:, :-1]; o[:, :-1] |= m[:, 1:]; p[o & ~m] = [*M.hx(rim), 255]; a = p
    ys, xs = np.where(a[..., 3] > 0); a = a[ys.min():ys.max() + 1]; c = a.shape[1] // 2; w = max(c - xs.min(), xs.max() + 1 - c); a = a[:, max(0, c - w):c + w]
    Image.fromarray(a).save(f'{out}/{name}.png')
for k in ('tick', 'wasp', 'locust', 'corn', 'chili', 'pumpkin'):
    s, foot = M.body(dict(k=k, x=0, y=0, p=.1)); save(k, s.a, max(0, foot - 3) if k != 'wasp' else 0)
for i, (t, r) in enumerate((('blue', '#2f4fa8'), ('blue', '#86c8ff'), ('red', '#f6c85a'), ('red', '#ffffff'))): save(f'player{i}', SA.idle(t, 'f')[0].a, 2, r)
for k in range(3): save(f'ripe{k}', M.crop(k, 4, 0).a, 4)
save('sprout0', M.crop(0, 2, 0).a, 4); save('sprout1', M.crop(1, 3, 0).a, 4); save('heart', M.heart(0).a, 6)
Image.fromarray(M.world_tile()).save(f'{out}/ground.png')
M.W, M.H, M.OX, M.OY = 660, 432, 330, 203
Image.fromarray(M.static()).save(f'{out}/shell.png')
