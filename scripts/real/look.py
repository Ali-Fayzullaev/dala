"""Быстрый лист рендеров: look.py <jpg> <колонок> <высота> <имена без _a.exr...>. Свет утра на светлом фоне."""
import sys, OpenEXR, numpy as np
from PIL import Image
def rd(p): c = OpenEXR.File(p).channels(); return (c['RGBA'].pixels if 'RGBA' in c else np.stack([c[k].pixels for k in 'RGBA'], -1)).astype(float)
def im(n, h):
    a, s = rd(n + '_a.exr'), rd(n + '_s.exr'); A = a[..., 3:]; c = a[..., :3] * [.5, .55, .7] + s[..., :3] * [3.2, 2.6, 1.9] + (1 - A) * [.36, .42, .5]; i = Image.fromarray((np.clip(c / (c + .35) * 1.3, 0, 1) ** (1 / 2.2) * 255).astype('uint8')); return i.resize((round(i.width * h / i.height), h))
out, n, h = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]); L = [im(x, h) for x in sys.argv[4:]]; w = max(i.width for i in L); S = Image.new('RGB', (w * n, h * -(-len(L) // n)))
for k, i in enumerate(L): S.paste(i, (k % n * w, k // n * h))
S.save(out, quality=88)
