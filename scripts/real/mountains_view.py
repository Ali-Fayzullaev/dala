import sys, numpy as np; sys.path.insert(0, 'scripts/real'); from exr import load; from PIL import Image
O = []
for n in sys.argv[1:]:
    a, s1, s2, d = [load(f'assets-src/out/{n}_{t}.exr') for t in ('sky', 'sun1', 'sun2', 'dist')]
    al = a[..., 3:]; D = d[..., :1] / np.maximum(d[..., 3:], 1e-3); h, w = D.shape[:2]
    x = (np.arange(w) / w - .5) * 120; y = 24 - np.arange(h) / h * 25.5; X, Y = np.meshgrid(x, y); g = np.hypot(X + 13, Y - 4)[..., None]
    sky = np.array([.36, .42, .52]) * .9 + np.exp(-g / 16) * np.array([1.3, .85, .45]) + np.exp(-g / 4) * np.array([5, 3.4, 1.9])
    haze = np.array([.42, .42, .46]) * .8 + np.exp(-g / 18) * np.array([1.0, .66, .36]); f = 1 - np.exp(-D / 22000)
    c = (a[..., :3] * np.array([.42, .47, .58]) + s1[..., :3] * np.array([3.2, 1.9, .9])) * (1 - f) + haze * f * al
    c = c + sky * (1 - al); c *= .62; c = c * (2.51 * c + .03) / (c * (2.43 * c + .59) + .14)
    O.append(np.uint8(np.clip(c, 0, 1) ** (1 / 2.2) * 255))
Image.fromarray(np.vstack(O)).save('assets-src/out/mnt.jpg', quality=92)
