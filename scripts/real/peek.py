"""Просмотр пар a/s: python scripts/real/peek.py <куда.jpg> <сила неба> <имена без _a.exr>"""
import sys; sys.path.insert(0, 'scripts/real'); from exr import load; import numpy as np; from PIL import Image
R = []
for n in sys.argv[3:]:
    a, s = load(f'assets-src/out/{n}_a.exr'), load(f'assets-src/out/{n}_s.exr'); c = a[..., :3] * float(sys.argv[2]) + s[..., :3] * np.array([1., .6, .3]) * 1.5 + (1 - a[..., 3:]) * .03; c = c / (1 + c) * 1.3; R.append(np.uint8(np.clip(c, 0, 1) ** (1 / 2.2) * 255))
Image.fromarray(np.vstack(R)).save(sys.argv[1], quality=90)
