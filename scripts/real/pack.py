"""Рендеры Blender в сжатые текстуры сайта: python scripts/real/pack.py [что: sky,mnt,grass,letters,yurts,horses,ground]"""
import sys, os, json, numpy as np
sys.path.insert(0, 'scripts/real'); from exr import load
from PIL import Image
Image.MAX_IMAGE_PIXELS = None
OUT, SRC = 'public/real', 'assets-src/out'; os.makedirs(OUT, exist_ok=True)
what = sys.argv[1].split(',') if len(sys.argv) > 1 else 'sky,mnt,grass,letters,yurts,horses,ground'.split(',')
srgb = lambda c: np.where(c <= .0031308, c * 12.92, 1.055 * np.clip(c, 1e-6, None) ** (1 / 2.4) - .055)
q8 = lambda c: np.uint8(np.clip(c, 0, 1) * 255 + .5)
def save(img, name, q=80, aq=90, small=.5):
    for k, suf in ((1, ''), (small, '-s')):
        im = img if k == 1 else img.resize((round(img.width * k), round(img.height * k)), Image.LANCZOS)
        im.save(f'{OUT}/{name}{suf}.webp', quality=q, alpha_quality=aq, method=6, exact=True)
    print(name, img.size, *[os.path.getsize(f'{OUT}/{name}{s}.webp') // 1024 for s in ('', '-s')], 'КБ')
def resize(a, w, h): return np.stack([np.asarray(Image.fromarray(a[..., i].astype(np.float32)).resize((w, h), Image.LANCZOS)) for i in range(a.shape[2])], -1)
def split(a, s):
    """Делим на прозрачность и растягиваем цвет за край, чтобы не было тёмной каймы."""
    al = np.clip(a[..., 3], 0, 1); k = np.maximum(al, 1e-4)[..., None]; A, S = a[..., :3] / k, s[..., :3] / k
    w = al.copy(); PA, PS = a[..., :3].copy(), s[..., :3].copy(); fa, fs, fw = PA.copy(), PS.copy(), w.copy()
    for r in (2, 4, 8, 16, 32, 64):
        h, W = al.shape; sm = lambda x: np.asarray(Image.fromarray(x.astype(np.float32)).resize((max(1, W // r), max(1, h // r)), Image.BOX).resize((W, h), Image.BILINEAR)); g = .5 ** np.log2(r) * .02
        fw += g * sm(w); fa += g * np.stack([sm(PA[..., i]) for i in range(3)], -1); fs += g * np.stack([sm(PS[..., i]) for i in range(3)], -1)
    fw = np.maximum(fw, 1e-7)[..., None]; t = np.clip(al * 8, 0, 1)[..., None]; return A * t + fa / fw * (1 - t), S * t + fs / fw * (1 - t), al
def pair(a, s, name, qa=80, qs=76, gain=1., sgain=1.):
    A, S, al = split(a, s); save(Image.fromarray(np.dstack([q8(srgb(A * gain)), q8(al)]), 'RGBA'), name + '-a', qa); save(Image.fromarray(q8(srgb(S * sgain))), name + '-s0', qs)

if 'sky' in what:
    s = np.load('assets-src/sky/rocky_ridge_puresky.npy').astype(np.float32); M = 14.
    l = s.max(-1, keepdims=True); s = s * np.minimum(1, M / np.maximum(l, 1e-6)); s = resize(s, 1600, 684); e = np.log2(1 + np.clip(s, 0, M) * 6) / np.log2(1 + M * 6)
    e += (np.random.default_rng(0).random(e.shape[:2] + (1,)) - .5) / 255; save(Image.fromarray(q8(e)), 'sky', 95)
if 'mnt' in what:
    a, s1, s2, d = [load(f'{SRC}/O_{t}.exr') for t in ('sky', 'sun1', 'sun2', 'dist')]; A, S, al = split(a, s1); _, S2, _ = split(a, s2)
    D = d[..., :3] / np.maximum(d[..., 3:], 1e-3); dd = split(np.dstack([D * d[..., 3:], d[..., 3:]]), a)[0][..., 0]; L = np.log(np.clip(dd, 300, 60000) / 300) / np.log(200)
    save(Image.fromarray(np.dstack([q8(srgb(A)), q8(al)]), 'RGBA'), 'mnt-a', 92); lum = lambda c: c @ np.array([.3, .59, .11])
    save(Image.fromarray(q8(np.vstack([srgb(lum(S)), srgb(lum(S2)), L])), 'L'), 'mnt-s0', 90)
    h, w = al.shape; col = al[:, int(w * (.5 - 13 / 120))]; print('гребень под солнцем, градусы', 24 - np.argmax(col > .5) / h * 25.5)
if 'grass' in what:
    A, S = np.zeros((2560, 2048, 4), np.float32), np.zeros((2560, 2048, 4), np.float32)
    for i in range(16):
        x, y, w = (i % 4 * 512, i // 4 * 512, 512) if i < 14 else (1024, 1536, 1024) if i == 14 else (0, 2048, 1024)
        for T, t in ((A, 'a'), (S, 's')): T[y:y + 512, x:x + w] = resize(load(f'{SRC}/grass/{i:02d}{t}.exr'), w, 512)
    if os.path.exists(f'{SRC}/stones_a.exr'):
        for T, t in ((A, 'a'), (S, 's')): T[2048:2560, 1024:] = resize(load(f'{SRC}/stones_{t}.exr'), 1024, 512)
    pair(np.clip(A, 0, None), np.clip(S, 0, None), 'grass', 74, 70)
if 'letters' in what: pair(load(f'{SRC}/letters_a.exr'), load(f'{SRC}/letters_s.exr'), 'letters', 92, 90, 2.)
if 'yurts' in what: pair(*[np.hstack([resize(load(f'{SRC}/yurt{k}_{t}.exr'), 768, 413) for k in (1, 2)]) for t in 'as'], 'yurts', 92, 90)
def atlas(names, src, cols, W, H, out, qa, qs, gain):
    rows = -(-len(names) // cols); A, S = np.zeros((H * rows, W * cols, 4), np.float32), np.zeros((H * rows, W * cols, 4), np.float32)
    for k, f in enumerate(names):
        for T, t in ((A, 'a'), (S, 's')): T[k // cols * H:(k // cols + 1) * H, k % cols * W:(k % cols + 1) * W] = resize(load(f'{SRC}/{src}/{f}_{t}.exr'), W, H)
    pair(np.clip(A, 0, None), np.clip(S, 0, None), out, qa, qs, gain); print(out, cols, 'на', rows)
if 'steeds' in what:
    atlas([f'w0_{i:02d}' for i in range(24)] + [f'w1_{i:02d}' for i in range(24)] + [f'g{i}' for i in range(6)], 'steed', 8, 256, 205, 'horses', 62, 74, 3.)
    atlas([f'n_{i:02d}' for i in range(24)], 'steed', 5, 512, 410, 'steed', 66, 72, 3.)
if 'gallop' in what: atlas([f'c_{i:02d}' for i in range(20)], 'steed', 5, 448, 358, 'gallop', 64, 72, 3.)
if 'horses' in what:
    n = [f'w0_{i:02d}' for i in range(32)] + [f'w1_{i:02d}' for i in range(32)] + ['g0', 'g1']; W, H = 256, 210; A, S = np.zeros((H * 9, W * 8, 4), np.float32), np.zeros((H * 9, W * 8, 4), np.float32)
    for k, f in enumerate(n):
        for T, t in ((A, 'a'), (S, 's')): T[k // 8 * H:(k // 8 + 1) * H, k % 8 * W:(k % 8 + 1) * W] = resize(load(f'{SRC}/horse/{f}_{t}.exr'), W, H)
    pair(np.clip(A, 0, None), np.clip(S, 0, None), 'horses', 60, 74, 3.)
if 'ground' in what:
    im = Image.open('assets-src/tex/brown_mud_leaves_01_diff.jpg').convert('RGB'); hh = Image.open('assets-src/tex/brown_mud_leaves_01_disp.jpg').convert('L').resize(im.size); save(Image.merge('RGBA', (*im.split(), hh)), 'ground', 72, 70)
t = [sum(os.path.getsize(f'{OUT}/{f}') for f in os.listdir(OUT) if f.endswith('-s.webp') == s) / 1e6 for s in (False, True)]; print('всего МБ: компьютер %.2f, телефон %.2f' % tuple(t))

def heaven(src, name, col, gain):
    """Небо сцены: col — столбец панорамы в градусах, который станет азимутом 0. Поле то же, что у рассвета."""
    a = np.nan_to_num(np.load(f'assets-src/sky/{src}.npy').astype(np.float32), posinf=6e4); H, W = a.shape[:2]; x = np.arange(int((col - 62) / 360 * W), int((col + 62) / 360 * W)) % W; s = a[int(40 / 180 * H):int(93 / 180 * H)][:, x] * gain
    print(name, 'медиана', np.median(s, (0, 1))); l = s.max(-1, keepdims=True); s = s * np.minimum(1, 14 / np.maximum(l, 1e-6)); s = resize(s, 1600, 684); e = np.log2(1 + np.clip(s, 0, 14) * 6) / np.log2(1 + 14 * 6); e += (np.random.default_rng(0).random(e.shape[:2] + (1,)) - .5) / 255; save(Image.fromarray(q8(e)), name, 95)
if 'heavens' in what: heaven('table_mountain_2', 'sky-mor', 229.7 + 45, 2.4); heaven('kloofendal_48d_partly_cloudy', 'sky-day', 214.2 + 106, 1.5); heaven('belfast_sunset', 'sky-sun', 217.7 - 9, .5)
def ridge(name, a, suns, dist, out):
    """Тени гор: до двух положений солнца и даль, три полосы одна под другой."""
    a = load(f'{SRC}/{a}.exr'); d = load(f'{SRC}/{dist}.exr'); lum = lambda c: c @ np.array([.3, .59, .11]); w, h = 2400, round(2400 * a.shape[0] / a.shape[1]); R = []
    for s in suns: s = load(f'{SRC}/{s}.exr'); s = resize(s, a.shape[1], a.shape[0]) if s.shape != a.shape else s; A, S, al = split(a, s); R.append(srgb(lum(S)))
    while len(R) < 2: R.append(R[0] * 0)
    if d.shape != a.shape: d = resize(d, a.shape[1], a.shape[0])
    D = d[..., :3] / np.maximum(d[..., 3:], 1e-3); dd = split(np.dstack([D * d[..., 3:], d[..., 3:]]), a)[0][..., 0]; R.append(np.log(np.clip(dd, 300, 60000) / 300) / np.log(200)); save(Image.fromarray(q8(np.vstack(R)), 'L').resize((w, h * 3), Image.LANCZOS), out + '-s0', 84)
    if name: save(Image.fromarray(np.dstack([q8(srgb(A)), q8(al)]), 'RGBA').resize((w, h), Image.LANCZOS), name + '-a', 84)
if 'ridges' in what: ridge('', 'O_sky', ['O_mor', 'O_day'], 'O_dist', 'noon')
if 'eagle' in what:
    atlas([f'{i:02d}' for i in range(26)], 'eagle', 6, 320, 320, 'eagle', 74, 74, 2.)
    pair(*[np.clip(resize(load(f'{SRC}/eagle/26_{t}.exr'), 1000, 2450), 0, None) for t in 'as'], 'wing', 74, 70, 2.)
if 'hare' in what: atlas([f'{i:02d}' for i in range(24)], 'hare', 4, 576, 325, 'hare', 74, 74, 2.)
def lit(f, amb, sun, wa=.2):
    """Свет сведён заранее: цвет готовый, тень на земле ушла в прозрачность."""
    a, s = np.clip(load(f + '_a.exr'), 0, None), np.clip(load(f + '_s.exr'), 0, None); C = a[..., :3] * amb + s[..., :3] * sun; al = 1 - ((1 - np.clip(a[..., 3], 0, 1)) * wa + (1 - np.clip(s[..., 3], 0, 1)) * (1 - wa)); return np.dstack([C, al])
def one(L, name, q, gain, small=.5): A, _, al = split(L, L); save(Image.fromarray(np.dstack([q8(srgb(A / gain)), q8(al)]), 'RGBA'), name, q, 88, small)
if 'build' in what:
    amb, sun = np.array([1.15, 1.25, 1.5]), np.array([8., 7.1, 5.6]); W, H, n = 800, 332, 48; T = np.zeros((H * 8, W * 6, 4), np.float32)
    for k in range(n): T[k // 6 * H:(k // 6 + 1) * H, k % 6 * W:(k % 6 + 1) * W] = resize(lit(f'{SRC}/build/{k:02d}', amb, sun), W, H)
    print('ярче всего', np.percentile(T[..., :3], 99.9)); one(np.clip(T, 0, None), 'build', 70, 6.)
if 'cow' in what:
    amb, sun = np.array([1.15, 1.25, 1.5]), np.array([8., 7.1, 5.6]); one(np.hstack([resize(lit(f'{SRC}/cow/{k}', amb, sun), 512, 304) for k in (0, 1)]), 'cow', 78, 6.)
if 'fire' in what:
    W, H, n, x = 224, 373, 40, 5; F = [np.clip(resize(load(f'{SRC}/fire/{40 + 2 * k:03d}.exr')[..., :3], W, H), 0, None) for k in range(n + x)]
    for k in range(x): F[k] = F[k] * ((k + 1) / (x + 1)) + F[n + k] * (1 - (k + 1) / (x + 1))
    T = np.zeros((H * 5, W * 8, 3), np.float32)
    for k in range(n): T[k // 8 * H:(k // 8 + 1) * H, k % 8 * W:(k % 8 + 1) * W] = F[k]
    save(Image.fromarray(q8(np.sqrt(T / 8.))), 'fire', 84)
    a, f = load(f'{SRC}/fire/pit_a.exr'), load(f'{SRC}/fire/pit_f.exr'); h, w = a.shape[:2]; Y, X = np.mgrid[0:h, 0:w]; x_ = X / w * 3.2 - 1.6; y_ = .75 - Y / h * 1.05; depth = np.clip((y_ + .30) / .42, 0, 1); m = np.clip(1.5 - np.hypot(x_ / 1.5, 0), 0, 1); r = np.hypot(x_ / 1.35, (y_ + .045) / .20); stone = np.hypot(x_ / .86, (y_ - .02) / .40) < 1; al = np.where(stone, 1, np.clip(1.7 - 1.7 * r, 0, 1)) * a[..., 3]
    a = np.dstack([a[..., :3] * al[..., None], al]); f = np.dstack([f[..., :3] * al[..., None], al]); print('огонь', np.percentile(f[..., :3], 99.5)); pair(a.astype(np.float32), (f / np.array([3, 3, 3, 1])).astype(np.float32), 'pit', 80, 80)
if 'room' in what:
    a, f, g, d = [load(f'{SRC}/home_in_{k}.exr') for k in 'afgd']; f[..., :3] = np.minimum(f[..., :3], 12); g[..., :3] = np.minimum(g[..., :3], 12); al = np.clip(a[..., 3], 0, 1); print('даль', np.percentile(d[..., 0], [1, 50, 99]), 'огонь', np.percentile(f[..., :3], [50, 99, 99.9]), 'небо', np.percentile(a[..., :3], [50, 99, 99.9]), 'дыра', (al < .5).mean())
    lum = lambda c: c @ np.array([.3, .59, .11]); G = 3.; rat = np.clip(np.asarray(Image.fromarray((lum(g[..., :3]) / np.maximum(lum(f[..., :3]), 1e-3)).astype(np.float32)).resize((600, 488), Image.BOX)) / 2, 0, 1)
    save(Image.fromarray(np.dstack([q8(srgb(np.clip(f[..., :3] / G, 0, 1))), q8(al)]), 'RGBA'), 'room-f', 82, 90)
    save(Image.fromarray(q8(srgb(np.clip(resize(a[..., :3], 1200, 975) / .35, 0, 1)))), 'room-a', 80); save(Image.fromarray(q8(rat), 'L'), 'room-g', 84, 90, 1)
    D = d[..., 0] / np.maximum(d[..., 3], 1e-3); D = np.asarray(Image.fromarray(np.where(al > .5, D, 4.).astype(np.float32)).resize((200, 163), Image.BOX)); np.uint16(np.clip(D / 8, 0, 1) * 65535).tofile(f'{OUT}/room.bin'); print('сетка', D.min(), D.max())
if 'home' in what:
    a, f, g = [load(f'{SRC}/home_out_{k}.exr') for k in 'afg']; print('снаружи огонь', np.percentile(f[..., :3], [50, 99, 99.9]), 'небо', np.percentile(a[..., :3], [50, 99])); f[..., :3] = (np.minimum(f[..., :3], 12) + np.minimum(g[..., :3], 12)) / 2; A, F, al = split(a, np.dstack([f[..., :3] / 3, f[..., 3]]))
    save(Image.fromarray(np.dstack([q8(srgb(A)), q8(al)]), 'RGBA'), 'home-a', 80, 90); save(Image.fromarray(q8(srgb(np.clip(F, 0, 1)))), 'home-f', 84)
if 'door' in what:
    a, f, g = [load(f'{SRC}/home_near_{k}.exr') for k in 'afg']; f[..., :3] = (np.minimum(f[..., :3], 12) + np.minimum(g[..., :3], 12)) / 2; A, F, al = split(a, np.dstack([f[..., :3] / 3, f[..., 3]]))
    save(Image.fromarray(np.dstack([q8(srgb(A)), q8(al)]), 'RGBA'), 'door-a', 78, 88); save(Image.fromarray(q8(srgb(np.clip(F, 0, 1)))), 'door-f', 82)
if 'sill' in what:
    # предметы хранят цвет, земля хранит падающий свет: её цвет добавит сайт
    f, a, m = [load(f'{SRC}/home_sill_{k}.exr') for k in 'fam']; k = np.clip(m[..., 3:], 0, 1); g0 = np.array([.05, .045, .03]); lum = (f[..., :3] / g0).mean(-1, keepdims=True); F = f[..., :3] / 3 * k + np.repeat(lum, 3, -1) / 1.5 * (1 - k); print('свет за порогом', np.percentile(lum[k[..., 0] < .1], [50, 90, 99]), 'ковёр', np.percentile(f[..., :3][k[..., 0] > .9], [50, 99]))
    save(Image.fromarray(np.dstack([q8(srgb(np.clip(F, 0, 1))), q8(k[..., 0])]), 'RGBA'), 'sill-f', 80, 90); save(Image.fromarray(q8(srgb(np.clip(resize(a[..., :3], a.shape[1] // 2, a.shape[0] // 2), 0, 1)))), 'sill-a', 76)
if 'felt' in what: L = load(f'{SRC}/home_felt_a.exr'); A, _, al = split(L, L); save(Image.fromarray(np.dstack([q8(srgb(A)), q8(al)]), 'RGBA'), 'felt', 78, 88)
if 'doze' in what: pair(np.clip(load(f'{SRC}/doze/doze_a.exr'), 0, None), np.clip(load(f'{SRC}/doze/doze_s.exr'), 0, None), 'doze', 80, 80, 2., 1.)
