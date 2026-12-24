"""Лист из EXR: python scripts/real/sheet.py <куда.jpg> <колонок> <файлы A...>; рядом с _a ищет _s."""
import sys, os; sys.path.insert(0, 'scripts/real'); from exr import load
import numpy as np; from PIL import Image
out, n, fs = sys.argv[1], int(sys.argv[2]), sys.argv[3:]; ims = []
for f in fs:
    a = load(f); c = a[..., :3] * .55; s = f.replace('_a.exr', '_s.exr')
    if s != f and os.path.exists(s): c = c + load(s)[..., :3] * np.array([4., 2.6, 1.4]) * .5
    c = c + (1 - a[..., 3:4]) * np.array([.36, .40, .46]); ims.append(Image.fromarray(np.uint8(np.clip(c, 0, 1) ** (1 / 2.2) * 255)))
w, h = ims[0].size; o = Image.new('RGB', (w * n, h * -(-len(ims) // n)))
for i, m in enumerate(ims): o.paste(m, (i % n * w, i // n * h))
o.save(out, quality=88)
