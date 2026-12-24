"""Қошқар мүйіз: бесшовная по ширине маска узора. python scripts/real/ornament.py -> assets-src/tex/ornament.png (R узор, G строчка по краю)"""
import math, numpy as np
from PIL import Image, ImageDraw, ImageFilter
S, K = 512, 3; N = S * K
im = Image.new('L', (N * 3, N), 0); g = ImageDraw.Draw(im)
def blob(x, y, r):
    for o in (0, 1, 2): g.ellipse([(x + o * S) * K - r * K, y * K - r * K, (x + o * S) * K + r * K, y * K + r * K], fill=255)
def horn(d, x, y, h, r, w, f):
    """Рог: стебель от ромба вверх, потом завиток наружу и внутрь."""
    P = []
    for i in range(60): t = i / 59; P.append((x + d * (6 + 10 * t * t), y - f * h * t, w))
    cx, cy = P[-1][0] + d * r, P[-1][1]
    for i in range(1, 260): t = i / 259; a = math.pi - t * math.pi * 2.35; k = r * (1 - .70 * t); P.append((cx + d * k * math.cos(a) - d * r * .10 * t, cy - f * k * math.sin(a), w * (1 - .35 * t)))
    for p in P: blob(p[0], p[1], p[2] / 2)
    blob(P[-1][0], P[-1][1], w * .62)
for d in (1, -1): horn(d, 256, 262, 108, 66, 34, 1); horn(d, 256, 262, 96, 52, 28, -1)
for o in (0, 1, 2):
    c = (256 + o * S) * K; y = 262 * K; g.polygon([(c, y - 74 * K), (c + 52 * K, y), (c, y + 74 * K), (c - 52 * K, y)], fill=255)
    c = o * S * K; g.polygon([(c, y - 108 * K), (c + 50 * K, y), (c, y + 108 * K), (c - 50 * K, y)], fill=255); g.polygon([(c, y - 56 * K), (c + 25 * K, y), (c, y + 56 * K), (c - 25 * K, y)], fill=0)
im = im.crop((N, 0, 2 * N, N)); m = np.asarray(im.resize((S, S), Image.LANCZOS))
wrap = Image.fromarray(np.hstack([m, m, m])); b = np.asarray(wrap.filter(ImageFilter.GaussianBlur(7)))[:, S:2 * S] / 255.; edge = np.exp(-((b - .5) / .16) ** 2)
u = np.arange(S)[None] + np.arange(S)[:, None]; stitch = edge * (np.sin(u * .55) > -.2)
Image.fromarray(np.dstack([m, np.uint8(stitch * 255), m * 0]).astype(np.uint8)).save('assets-src/tex/ornament.png')
