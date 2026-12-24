import sys, numpy as np; sys.path.insert(0, 'scripts/real'); from exr import load; from PIL import Image
n = sys.argv[1]; a, s = load(f'assets-src/out/{n}_a.exr'), load(f'assets-src/out/{n}_s.exr'); bg = np.array([.62, .52, .40]); c = a[..., :3] * np.array([.42, .47, .58]) * .9 + s[..., :3] * np.array([3.4, 2.1, 1.05]) + bg * (1 - a[..., 3:])
Image.fromarray(np.uint8(np.clip(c, 0, 1) ** (1 / 2.2) * 255)).save(f'assets-src/out/{n}.jpg', quality=92); print(a.shape)
