"""Ночное небо из карт NASA: широта 43, летняя ночь, вид на юго-запад. Млечный Путь картинкой, яркие звёзды точками.
python scripts/real/night.py [просмотр.jpg]  -> public/real/milky.webp, public/real/stars.bin"""
import sys, math, numpy as np
sys.path.insert(0, 'scripts/real'); from exr import load
from PIL import Image
LAT, LST, HEAD = math.radians(43), 19.35 * 15, 222.   # звёздное время и курс, куда смотрит азимут 0
SPAN, TOP, TALL = 150., 82., 84.
def eq(az, el):
    """Азимут и высота кадра (радианы) в прямое восхождение и склонение, градусы. Мир за водой зеркален, поэтому азимут перевёрнут."""
    a = math.radians(HEAD) - az; n, e, u = np.cos(a) * np.cos(el), np.sin(a) * np.cos(el), np.sin(el)
    sd = u * math.sin(LAT) + n * math.cos(LAT); x = u * math.cos(LAT) - n * math.sin(LAT); return (LST - np.degrees(np.arctan2(-e, x))) % 360, np.degrees(np.arcsin(np.clip(sd, -1, 1)))
def tap(t, ra, dec):
    h, w = t.shape[:2]; x = ((.5 - ra / 360) % 1) * w - .5; y = (90 - dec) / 180 * h - .5; i, j = np.floor(x).astype(int), np.clip(np.floor(y).astype(int), 0, h - 2); a, b = (x - i)[..., None], np.clip(y - j, 0, 1)[..., None]
    return (t[j, i % w] * (1 - a) + t[j, (i + 1) % w] * a) * (1 - b) + (t[j + 1, i % w] * (1 - a) + t[j + 1, (i + 1) % w] * a) * b
W, H = 1920, round(1920 * TALL / SPAN); az, el = np.meshgrid(((np.arange(W) + .5) / W - .5) * math.radians(SPAN), np.radians(TOP - (np.arange(H) + .5) / H * TALL)); ra, dec = eq(az, el)
M = load('assets-src/stars/milkyway.exr')[..., :3]; m = tap(M, ra, dec); S = load('assets-src/stars/starmap.exr')[..., :3].astype(np.float32); print('путь', M.shape, np.percentile(m, [5, 50, 95, 99.9]), 'звёзды', S.shape, S.max())
# яркие звёзды: пики карты
L = S.sum(-1); h, w = L.shape; P = np.pad(L, 1, mode='wrap'); peak = np.ones_like(L, bool)
for dy in (-1, 0, 1):
    for dx in (-1, 0, 1):
        if dx or dy: peak &= L >= P[1 + dy:1 + dy + h, 1 + dx:1 + dx + w]
F = sum(np.roll(S, (dy, dx), (0, 1)) for dy in (-1, 0, 1) for dx in (-1, 0, 1)); y, x = np.where(peak & (F.sum(-1) > .25)); f = F[y, x] * np.cos(np.radians(90 - (y + .5) / h * 180))[:, None]; ra_, dec_ = (.5 - (x + .5) / w) % 1 * 2 * math.pi, np.radians(90 - (y + .5) / h * 180)
ha = math.radians(LST) - ra_; u = np.sin(dec_) * math.sin(LAT) + np.cos(dec_) * np.cos(ha) * math.cos(LAT); e = -np.cos(dec_) * np.sin(ha); n = np.sin(dec_) * math.cos(LAT) - np.cos(dec_) * np.cos(ha) * math.sin(LAT)
a = (math.radians(HEAD) - np.arctan2(e, n) + math.pi) % (2 * math.pi) - math.pi; see = (u > .0) & (np.abs(a) < math.radians(85)); a, el_, f = a[see], np.arcsin(u[see]), f[see]
o = np.argsort(-f.sum(-1)); o = o[:5200]; a, el_, f = a[o], el_[o], f[o]; lum = f.sum(-1); print('звёзд', len(o), 'ярчайшая', lum[0], 'слабейшая', lum[-1])
c = f / f.max(-1, keepdims=True); mag = np.log2(lum / lum[-1]) / np.log2(lum[0] / lum[-1])
B = np.empty((len(o), 4), '<i2'); B[:, 0] = np.round(a / math.pi * 32767); B[:, 1] = np.round(el_ / math.pi * 32767); B[:, 2] = np.round(mag * 32767); B[:, 3] = (np.uint8(c[:, 0] * 15).astype(int) << 8) | (np.uint8(c[:, 1] * 15).astype(int) << 4) | np.uint8(c[:, 2] * 15); B.tofile('public/real/stars.bin')
# слабые звёзды остаются зерном в картинке Млечного Пути
s = tap(np.minimum(S, .22), ra, dec); g = m * 1.0 + s * .30; g = np.clip(g / np.percentile(g, 99.95), 0, 1) ** (1 / 2.2); im = Image.fromarray(np.uint8(g * 255 + .5))
for suf, k in (('', 1), ('-s', .5)): im.resize((round(W * k), round(H * k)), Image.LANCZOS).save(f'public/real/milky{suf}.webp', quality=72, method=6)
import os; print([os.path.getsize('public/real/' + x) // 1024 for x in ('milky.webp', 'milky-s.webp', 'stars.bin')], 'КБ')
if len(sys.argv) > 1: im.save(sys.argv[1])
