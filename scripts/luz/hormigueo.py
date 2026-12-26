"""SPIKE: shimmer between frames of a burst taken with CRUDO=1. Frames are lined up by world pixel; a pixel shimmers
when it changes and goes back within three frames. usage: hormigueo.py <captures dir> [burst index] [scale]"""
import glob, json, sys, numpy as np
from PIL import Image
d, k, sc = sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else '0', int(sys.argv[3]) if len(sys.argv) > 3 else 2
F = []
xs, ys = np.meshgrid(np.arange(-150, 200), np.arange(-90, 110))   # world pixels, inside the shell
for p in sorted(glob.glob(f'{d}/crudo-{k}-*.png')):
    im = np.array(Image.open(p).convert('RGB')).astype(int); c = json.load(open(p[:-3] + 'json'))
    ix = np.rint((xs - c['x']) * sc).astype(int) + sc // 2; iy = np.rint((ys - c['y']) * sc).astype(int) + sc // 2
    ok = (ix >= 0) & (iy >= 0) & (ix < im.shape[1]) & (iy < im.shape[0]) & ~((iy < 90 * sc / 2) | ((iy > 600 * sc / 2) & (ix > 450 * sc / 2) & (ix < 830 * sc / 2)))
    f = np.full((*xs.shape, 3), -999); f[ok] = im[iy[ok], ix[ok]]; F.append((f, c))
F_ = [f for f, _ in F]; T = 6; ch = []; fl = []
for a, b, c in zip(F_, F_[1:], F_[2:]):
    ok = (a[..., 0] >= 0) & (b[..., 0] >= 0) & (c[..., 0] >= 0)
    # the player, the arrow and the numbers move: leave out a box around the biggest changes is not needed far from them
    ab = np.abs(a - b).max(-1) > T; bc = np.abs(b - c).max(-1) > T; ac = np.abs(a - c).max(-1) > T
    ch.append((ab & ok).sum() / ok.sum()); fl.append((ab & bc & ~ac & ok).sum() / ok.sum())
cam = [c for _, c in F]
print(f"{d.split('/')[-1]:50} camara {cam[0]['x']:.2f},{cam[0]['y']:.2f} -> {cam[-1]['x']:.2f},{cam[-1]['y']:.2f}  cambian/cuadro {100*np.mean(ch):.2f}%  van y vuelven {100*np.mean(fl):.3f}% (max {100*max(fl):.3f}%)")
