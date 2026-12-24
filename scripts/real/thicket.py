"""Стена ковыля для перехода: бесшовная по ширине картинка из кустов атласа. python scripts/real/thicket.py"""
import numpy as np
from PIL import Image

rng = np.random.default_rng(7)
atlas = np.asarray(Image.open('public/real/grass-a.webp').convert('RGBA'), np.float32) / 255
W, H = 1536, 1536
out = np.zeros((H, W, 4), np.float32)
C = 512
cells = [(0, 0), (0, 1), (0, 2), (0, 3), (1, 0), (1, 2), (1, 3), (2, 0), (2, 3), (1, 2), (2, 0)]
tiles = [Image.fromarray((np.dstack([atlas[r * C:r * C + C, c * C:c * C + C, :3], atlas[r * C:r * C + C, c * C:c * C + C, 3]]) * 255).astype(np.uint8)) for r, c in cells]
# от дальних и высоких к ближним и низким
N = 330
for i in range(N):
    t = i / N
    base = H * (0.50 + 0.72 * t) + rng.normal(0, 26)
    k = int(rng.integers(len(tiles)))
    size = int(C * rng.uniform(0.95, 1.55))
    im = tiles[k].rotate(float(rng.normal(0, 7)), resample=Image.BICUBIC, center=(C // 2, C - 8)).resize((size, size), Image.LANCZOS)
    a = np.asarray(im, np.float32) / 255
    if rng.random() < 0.22: a = a[:, ::-1]
    y = np.linspace(1, 0, size)[:, None, None]
    # солнце сзади: кончики горят, у корней темно
    warm = np.array([1.0, 0.86, 0.62], np.float32)
    lin = a[..., :3] ** 2.2 * (0.10 + 2.5 * np.clip(y, 0, 1) ** 1.5 * warm) * rng.uniform(0.6, 1.3) * (1 - 0.35 * t)
    x0, y0 = int(rng.integers(W)), int(base) - size
    ys = slice(max(0, y0), min(H, y0 + size))
    if ys.start >= ys.stop: continue
    src = slice(ys.start - y0, ys.stop - y0)
    xs = (np.arange(size) + x0) % W
    al = np.clip(a[src, :, 3:4] * 1.25, 0, 1)
    d = out[ys][:, xs]
    d[..., :3] = lin[src] * al + d[..., :3] * (1 - al)
    d[..., 3:] = al + d[..., 3:] * (1 - al)
    out[np.ix_(np.arange(ys.start, ys.stop), xs)] = d
# ниже середины сплошная тень между стеблями
y = np.linspace(0, 1, H)[:, None, None]
solid = np.clip((y - 0.36) / 0.13, 0, 1); solid = solid * solid * (3 - 2 * solid)
shade = np.array([0.020, 0.016, 0.007], np.float32)
al = out[..., 3:]
full = al + (1 - al) * solid
rgb = (out[..., :3] + shade * (1 - al) * solid) / np.maximum(full, 1e-4)
print('максимум яркости', rgb.max(), 'сплошное ниже', (full[int(H * 0.5):] > 0.995).mean())
rgb = np.clip(rgb / 0.9, 0, 1) ** (1 / 2.2)
img = Image.fromarray((np.dstack([rgb, full]) * 255 + 0.5).astype(np.uint8))
for name, s, q in (('thicket', 1024, 60), ('thicket-s', 512, 58)):
    img.resize((s, s), Image.LANCZOS).save(f'public/real/{name}.webp', quality=q, alpha_quality=60, method=6)
b = Image.new('RGB', img.size, (120, 150, 190)); b.paste(img, (0, 0), img)
import sys; b.resize((1000, 1000)).save(sys.argv[1])
