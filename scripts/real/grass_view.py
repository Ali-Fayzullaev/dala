import sys, numpy as np, os; sys.path.insert(0, 'scripts/real'); from exr import load; from PIL import Image
ids = sys.argv[1].split(','); T = []
for i in ids:
    a, s = load(f'assets-src/out/grass/{int(i):02d}a.exr'), load(f'assets-src/out/grass/{int(i):02d}s.exr')
    al = a[..., 3:]; bg = np.array([.30, .27, .22]); 
    for c in (a[..., :3] * .5 + s[..., :3] * np.array([1.6, 1.1, .6]) * 1.3,):
        v = c + bg * (1 - al); T.append(Image.fromarray(np.uint8(np.clip(v, 0, 1) ** (1 / 2.2) * 255)))
W = sum(t.width for t in T); S = Image.new('RGB', (W, max(t.height for t in T))); x = 0
for t in T: S.paste(t, (x, 0)); x += t.width
S.thumbnail((2400, 1200)); S.save('assets-src/out/grass.jpg', quality=90)
