"""Беркут из перьев: круг в небе, заход и крупный план крыла, которое закрывает кадр.
blender -b --factory-startup -P scripts/real/eagle.py -- <пиксели ячейки> <сэмплы> 27 <номера|all> [папка]"""
import sys, os; sys.path.insert(0, os.getcwd() + '/scripts/real'); from lab import *
from mathutils import Matrix, Euler, Vector
av = sys.argv[sys.argv.index('--') + 1:]; PX, SPP, NF = int(av[0]), int(av[1]), int(av[2]); WANT = range(NF) if av[3] == 'all' else [int(x) for x in av[3].split(',')]; OUT = av[4] if len(av) > 4 else 'eagle'
V = lambda *a: np.array(a, float); nm = lambda a: a / np.maximum(np.linalg.norm(a, axis=-1, keepdims=True), 1e-9); rng = np.random.default_rng(4)
DARK, MID, PALE, GOLD, GREY = V(.030, .018, .011), V(.075, .043, .022), V(.20, .125, .065), V(.34, .19, .075), V(.17, .15, .13)
VS, CS, FS, K = [], [], [], 0
def feather(root, d, nrm, L, w, base, tip, curve=.10, n=40, m=17, bars=0., edge=.35, blunt=.55, slot=0.):
    """Перо: ось с изгибом, опахало с косыми бородками, светлая кайма, поперечные полосы."""
    global K
    d, nrm = nm(np.asarray(d, float)), nm(np.asarray(nrm, float)); s = nm(np.cross(d, nrm)); nrm = np.cross(s, d); t = np.linspace(0, 1, n)[:, None]; u = np.linspace(-1, 1, m)[None]
    pr = np.clip(t / .12, 0, 1) ** .7 * np.clip((1 - t ** (1 / (1 - blunt + .02) * 1.4)), 0, 1) ** .5; pr = pr * (1 - slot * np.clip((t - .45) / .2, 0, 1) * .45); asym = np.where(u < 0, .72, 1.12); sd = rng.random() * 99
    P = np.asarray(root) + d * (t * L)[..., None] + s * (u * asym * pr * w * .5)[..., None] + nrm * (-curve * L * t ** 2 + .10 * w * (1 - u ** 2) - .012 * w)[..., None]
    q = np.stack([np.broadcast_to(t * L * 34 - np.abs(u) * w * 40, (n, m)), np.broadcast_to(u * 1.6, (n, m)), np.full((n, m), sd)], -1).reshape(-1, 3); barb = fbm(q, 3).reshape(n, m); wide = fbm(q * [.18, 1, 1] + 5, 2).reshape(n, m)
    c = base * (1 - t[..., None]) + tip * t[..., None]; c = np.broadcast_to(c, (n, m, 3)) * (.45 + 1.1 * barb)[..., None] * (.6 + .8 * wide)[..., None]; e = np.clip((np.abs(u) - .62) / .38, 0, 1) * 1. + np.clip((t - .86) / .14, 0, 1); c = c * (1 - edge * np.clip(e, 0, 1)[..., None]) + PALE * edge * np.clip(e, 0, 1)[..., None] * (.6 + .8 * barb)[..., None]
    if bars: b = (np.sin(t * L * 70 + 3 * wide + sd) > .35) * np.clip(1.1 - t * 1.2, 0, 1); c = c * (1 - bars * b[..., None]) + GREY * bars * b[..., None]
    sh = np.exp(-(u / .07) ** 2) * (1 - t * .8); c = c * (1 - .55 * sh[..., None]) + V(.20, .14, .08) * .55 * sh[..., None]
    a = np.arange(n - 1)[:, None] * m; j = np.arange(m - 1)[None]; F = np.stack([a + j, a + j + 1, a + m + j + 1, a + m + j], -1).reshape(-1, 4) + K; VS.append(P.reshape(-1, 3)); CS.append(np.broadcast_to(c, (n, m, 3)).reshape(-1, 3)); FS.append(F); K += n * m
# скелет правого крыла: плечо, локоть, кисть, кончик. x вправо, y вперёд, z вверх
BONE = V([.07, .06, .02], [.30, .02, .07], [.60, .13, .11], [.86, .05, .15])
def along(s): k = np.clip(s * 3, 0, 2.999); i = int(k); f = k - i; return BONE[i] * (1 - f) + BONE[i + 1] * f
def wing(sx):
    S = V(sx, 1, 1); up = V(0, .0, 1)
    F = lambda r, d, nr, L, w, *a, **k: feather(V(*r) * S, V(*d) * S, V(*nr) * S, L, w, *a, **k)
    lay = 0
    for i in range(10):   # маховые кисти: пальцы врозь, концы загнуты вверх
        f = i / 9; a = math.radians(-80 + 84 * f ** 1.1); r = BONE[2] * (1 - f) + BONE[3] * f + V(0, 0, -.012 - .002 * i); d = V(math.cos(a), math.sin(a), .10 + .22 * f); F(r, d, V(-.30 * f, .06, 1), .50 + .14 * math.sin(f * math.pi * .9 + .3), .098, MID * .8, DARK * .55, curve=-.16 - .16 * f, bars=.20, edge=.10, slot=.8 if i > 4 else .1, n=70, m=21)
    for i in range(15):   # второстепенные
        f = i / 14; r = along(f * .66) + V(0, -.02, -.014 - .0016 * (14 - i)); F(r, V(-.10 + .16 * f, -1, -.03), V(0, -.06, 1), .36 + .05 * math.sin(f * 3), .092, MID, DARK, curve=.05, bars=.28, edge=.18, n=56, m=19)
    for row, (n_, L, w, back, z, c0, c1, e) in enumerate(((26, .20, .062, -.005, -.002, MID * .9, DARK * 1.3, .40), (30, .135, .054, .012, .010, MID * 1.1, MID * .7, .55), (34, .095, .046, .034, .019, MID * 1.3, MID * .8, .60), (36, .075, .042, .058, .023, GOLD * .45, MID, .60), (36, .062, .038, .080, .020, GOLD * .55, MID * 1.2, .55))):
        for i in range(n_):
            f = (i + rng.uniform(-.2, .2)) / (n_ - 1); r = along(np.clip(f, 0, 1) * .97) + V(0, back - .01, z + .004 * rng.normal()); a = math.radians(-97 + 40 * max(0, f - .55) / .45 + rng.normal(0, 4)); F(r, V(math.cos(a), math.sin(a), -.08), V(0, -.10, 1), L * rng.uniform(.9, 1.12), w, c0 * rng.uniform(.75, 1.3), c1, curve=.12, edge=e, n=26, m=11)
    for i in range(170):  # изнанка: мелкие кроющие снизу
        f, g = rng.random(), rng.random(); r = along(f * .95) + V(0, .05 - .17 * g, -.030 - .006 * g); F(r, V(.12 * f, -1, .03), V(0, .1, -1), .085, .046, MID * rng.uniform(.7, 1.3), PALE * .5, curve=.06, edge=.4, n=18, m=9)
wing(1); wing(-1)
for i in range(12):       # хвост веером
    f = i / 11 * 2 - 1; a = math.radians(-90 + 27 * f); feather(V(.030 * f, -.24, -.005 - .004 * abs(f)), V(math.cos(a), math.sin(a), -.02), V(.12 * f, 0, 1), .30, .070, GREY * .8, DARK * .7, curve=.05, bars=.55, edge=.10, n=50, m=17)
# тело: чешуя мелких перьев на веретене
def body(y): return float(np.interp(y, [-.30, -.2, -.08, .08, .2, .28, .34, .39, .43, .455], [.022, .052, .080, .092, .086, .068, .052, .044, .038, .022])), float(np.interp(y, [-.3, .2, .40], [-.004, .0, .012]))
for y in np.arange(.452, -.30, -.0115):
    r, z0 = body(y); n_ = max(9, int(r * 270))
    for i in range(n_): a = (i + .5 * (int(y * 80) % 2) + rng.uniform(-.2, .2)) / n_ * 2 * math.pi; N_ = V(math.cos(a), .25, math.sin(a)); head = np.clip((y - .20) / .16, 0, 1) * np.clip(.62 + math.sin(a) * .6, 0, 1); b = MID * rng.uniform(.7, 1.25) * (1 - head) + GOLD * rng.uniform(.8, 1.15) * head; L = .062 - .028 * head; feather(V(math.cos(a) * r * 1.05, y, z0 + math.sin(a) * r), V(math.cos(a) * .12, -1, math.sin(a) * .12), N_, L, .036 - .012 * head, b * .7, b, curve=.08, edge=.45, n=12, m=7)
def blob(c, r, col, ang=0., n=24):
    global K
    u, v = np.meshgrid(np.linspace(0, 2 * math.pi, n * 2, endpoint=False), np.linspace(0, math.pi, n)); P = np.stack([np.cos(u) * np.sin(v), np.sin(u) * np.sin(v), np.cos(v)], -1) * r; hk = P[..., 1] > 0; P[..., 2] -= ang * np.clip(P[..., 1], 0, 1) ** 2 / max(r[1], 1e-6); a = np.arange(n - 1)[:, None] * n * 2; j = np.arange(n * 2)[None]; F = np.stack([a + j, a + (j + 1) % (n * 2), a + n * 2 + (j + 1) % (n * 2), a + n * 2 + j], -1).reshape(-1, 4) + K; VS.append((P + c).reshape(-1, 3)); CS.append(np.tile(col, (P.size // 3, 1))); FS.append(F); K += P.size // 3
blob(V(0, .08, .0), V(.074, .28, .072), DARK); blob(V(0, .33, .008), V(.044, .10, .042), MID); blob(V(0, .41, .012), V(.036, .052, .034), GOLD * .5); blob(V(0, .463, .004), V(.0135, .042, .017), V(.045, .042, .045), 1.1); blob(V(0, .452, .005), V(.017, .018, .018), V(.55, .33, .03))
for s_ in (-1, 1): blob(V(.035 * s_, .432, .020), V(.006, .008, .008), V(.30, .15, .02)); blob(V(.0385 * s_, .434, .020), V(.003, .0045, .0045), V(.004, .004, .004))
sc = scene(SPP); P, Cc, F = np.concatenate(VS), np.concatenate(CS), np.concatenate(FS).astype(np.int32); print('вершин', len(P)); me = bpy.data.meshes.new('e'); me.vertices.add(len(P)); me.vertices.foreach_set('co', P.astype(np.float32).ravel()); me.loops.add(F.size); me.loops.foreach_set('vertex_index', F.ravel()); me.polygons.add(len(F)); me.polygons.foreach_set('loop_start', np.arange(0, F.size, 4, dtype=np.int32)); me.polygons.foreach_set('loop_total', np.full(len(F), 4, np.int32)); me.polygons.foreach_set('use_smooth', np.ones(len(F), bool)); paint(me, np.clip(Cc, .002, .8)); me.update(); me.materials.append(material('f', .22, .6)); o = bpy.data.objects.new('e', me); sc.collection.objects.link(o)
# ракурсы: 0-15 круг в небе, 16-25 заход на камеру, 26 крупно у самой камеры. курс, крен, тангаж, высота над глазом в градусах
VIEW = [(k * 22.5, 24, 0, 13) for k in range(16)]
for k in range(10): f = k / 9; e = f * f * (3 - 2 * f); VIEW.append((157.5 - 67.5 * e, 24 + 54 * e, -3 * (1 - e), 13 * (1 - f) ** 1.3))
VIEW.append((90, 78, 0, 0)); c = sc.camera; c.data.sensor_fit = 'HORIZONTAL'; c.data.clip_start = .02; o.rotation_mode = 'QUATERNION'
for i in (range(len(VIEW)) if av[3] == 'all' else WANT):
    h, b, p, el = VIEW[i]; big = i == 26; D = 5.; o.rotation_quaternion = (Matrix.Rotation(-math.radians(h), 4, 'Z') @ Matrix.Rotation(math.radians(p), 4, 'X') @ Matrix.Rotation(math.radians(b), 4, 'Y')).to_quaternion()
    e = math.radians(el); c.location = (0, -D * math.cos(e), -D * math.sin(e)); c.rotation_euler = (math.pi / 2 + e, 0, 0); W = 1.1 if big else 2.7; c.data.angle_x = 2 * math.atan(W / 2 / D); sc.render.resolution_x = PX if not big else PX * 3; sc.render.resolution_y = PX if not big else round(PX * 3 * 2.45); shoot(sc, f'{OUT}/{i:02d}', 24, -58)
