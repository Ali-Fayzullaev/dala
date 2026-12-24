"""Заяц-толай: тело по скелету, шерсть по телу, позы сидя и бег.
blender -b --factory-startup -P scripts/real/hare.py -- <пиксели> <сэмплы> <тысяч волос> <номера|all> <папка>
Кадры 0-7 сидит: щиплет траву, поднял голову, столбиком, пригнулся перед прыжком. 8-23 бег."""
import sys, os; sys.path.insert(0, os.getcwd() + '/scripts/real'); from lab import *
av = sys.argv[sys.argv.index('--') + 1:]; PX, SPP, HAIR = int(av[0]), int(av[1]), int(av[2]) * 1000; WANT = range(24) if av[3] == 'all' else [int(x) for x in av[3].split(',')]; OUT = av[4]
# сантиметры: y вперёд, z вверх. таз, грудь, передние лапы Л П, задние Л П, наклон задней ступни Л П, голова(угол), уши(угол от морды назад), сгиб спины
RUN = np.array([
 [0.00, -9, 20, 11, 21,  2, 5, -4, 6,  12, 3, 16, 4,  -25, -20,  -4, 158, 5.0],
 [0.14, -12, 21, 15, 25, 17, 12, 12, 11, -2, .6, 2, .6,  12, 6,    4, 156, 2.5],
 [0.28, -16, 23, 18, 28.5, 30, 18, 25, 15, -28, 2, -24, 1,  62, 56,  8, 158, .5],
 [0.42, -17, 25, 18, 27, 38, 13, 31, 11, -40, 15, -36, 12,  150, 142,  4, 160, .2],
 [0.56, -15, 27, 16, 22, 26, 1.5, 32, 5, -31, 21, -26, 19,  160, 150, -4, 154, 1.5],
 [0.70, -12, 26, 13, 19.5, 5, .6, 13, .6, -12, 15, -6, 14,  70, 55, -10, 150, 4.0],
 [0.85, -10, 23, 11, 19.5, -11, 4, -4, .8, 5, 8, 10, 7,  5, -5,  -9, 154, 6.0]], float)
SIT = np.array([
 [0, -8, 9.5, 9, 11.5, 13, .6, 11, .6, 3, .6, 4, .6,  4, 4, -38, 150, 5.5],   # щиплет траву, уши прижаты
 [2, -8, 9.5, 9, 13.5, 13, .6, 11.5, .6, 3, .6, 4, .6, 4, 4,  -4, 112, 5.0],  # поднял голову
 [4, -7, 9.5, 7, 17.5, 12, .6, 10.5, .6, 4, .6, 5, .6, 4, 4,  8, 96, 3.5],    # вытянулся
 [5, -7, 9.5, 7, 17.5, 12, .6, 10.5, .6, 4, .6, 5, .6, 4, 4,  10, 92, 3.5],
 [7, -11, 10, 10, 11, 18, .6, 15, .6, 2, .6, 4, .6, 6, 6,  2, 146, 4.0]], float) # пригнулся
def pose(i):
    if i < 8: return np.array([np.interp(i, SIT[:, 0], SIT[:, k]) for k in range(1, SIT.shape[1])])
    t = (i - 8) / 16; T = np.concatenate([RUN[-2:, 0] - 1, RUN[:, 0], RUN[:2, 0] + 1]); Y = np.vstack([RUN[-2:], RUN, RUN[:2]])[:, 1:]; j = np.searchsorted(T, t, 'right') - 1; h = T[j + 1] - T[j]; u = (t - T[j]) / h; g = lambda q: (Y[q + 1] - Y[q - 1]) / (T[q + 1] - T[q - 1]) * h
    return (2 * u ** 3 - 3 * u ** 2 + 1) * Y[j] + (u ** 3 - 2 * u ** 2 + u) * g(j) + (-2 * u ** 3 + 3 * u ** 2) * Y[j + 1] + (u ** 3 - u ** 2) * g(j + 1)
def ik(a, b, l1, l2, s):
    d = b - a; L = np.clip(np.linalg.norm(d), abs(l1 - l2) + .1, l1 + l2 - .1); d = d / np.linalg.norm(d); c = (l1 ** 2 + L ** 2 - l2 ** 2) / (2 * l1 * L); q = math.sqrt(max(0, 1 - c * c)); return a + l1 * (d * c + s * q * np.array([0, d[2], -d[1]]))
v3 = lambda x, y, z: np.array([x, y, z], float); rot = lambda a: np.array([0, math.cos(math.radians(a)), math.sin(math.radians(a))])
def bones(q):
    """Части тела: имя, концы, радиусы, сплющенность вбок."""
    sit = q[1] < 14; pel, ch = v3(0, q[0], q[1]), v3(0, q[2], q[3]); mid = (pel + ch) / 2 + v3(0, 0, q[16]); B = []; add = lambda n, a, b, ra, rb, fx=1.: B.append((n, a, b, ra, rb, fx))
    add('body', pel, mid, 6.6, 6.6, .92); add('body', mid, ch, 6.6, 6.0, .86); add('belly', pel + v3(0, 2, -1.5), ch + v3(0, -2, -1.6), 5.6, 5.6, .86); add('body', pel, pel + v3(0, -3.5, -1.5), 6.4, 4.6, .95)
    hd = rot(q[14]); up = rot(q[14] + 90); nk = ch + v3(0, 3, 2.2); H = ch + (v3(0, 8.2, 7.2) if not sit else v3(0, 5.6 + 1.5 * (q[14] < -20), 8.6 - 9 * max(0, -q[14] - 10) / 28)); add('neck', nk, H, 4.6, 3.5, .9)
    add('head', H - hd * 1.0, H + hd * 3.4, 3.5, 2.9, .86); add('head', H + hd * 3.2, H + hd * 6.6 - up * .5, 2.7, 1.75, .88); add('cheek', H + hd * 1.6 - up * 1.2, H + hd * 4.4 - up * 1.4, 2.5, 1.9, 1.)
    for s in (-1, 1): e = rot(q[14] + q[15]); r = H - hd * 1.4 + up * 2.3 + v3(1.45 * s, 0, 0); m = r + e * 4.6 + v3(.9 * s, 0, 0); m2 = r + e * 9 + v3(1.3 * s, 0, 0); add('ear', r, m, 1.5, 1.95, .42); add('ear', m, m2, 1.95, 1.6, .42); add('ear', m2, r + e * 12.8 + v3(1.4 * s, 0, 0), 1.6, .45, .42)
    add('tail', pel + v3(0, -6.6, .6), pel + v3(0, -9.0, 1.8), 1.7, 1.4)
    for s, f, a in ((-1, q[8:10], q[12]), (1, q[10:12], q[13])):
        toe = v3(3.0 * s, *f); hk = toe + v3(0, -11.5 * math.cos(math.radians(a)), 11.5 * math.sin(math.radians(max(a, 4)))) ; hip = pel + v3(3.0 * s, 0.5, -1.0); hk[0] = 3.2 * s; kn = ik(hip, hk, 11.5, 13.5, -1); w = 1.25 if sit else 1.
        add('thigh', hip, (hip + kn) / 2 + v3(.5 * s, 0, 0), 5.4 * w, 4.6 * w, .62); add('thigh', (hip + kn) / 2 + v3(.5 * s, 0, 0), kn, 4.6 * w, 2.5, .66); add('hleg', kn, hk, 2.4, 1.25); add('foot', hk, toe, 1.25, 1.2); add('foot', toe, toe + rot(-min(a, 70) * .4) * 1.6, 1.2, .95)
    for s, f in ((-1, q[4:6]), (1, q[6:8])):
        paw = v3(2.0 * s, *f); sh = ch + v3(2.6 * s, 2.2, -2.6); el = ik(sh, paw + v3(0, -.5, 2.2), 8.2, 11.2, 1); wr = paw + v3(0, -.5, 2.2); add('fore', ch + v3(2.0 * s, 1.4, -.5), el, 4.0, 2.1, .8); add('fleg', el, wr, 1.9, 1.05); add('paw', wr, paw, 1.05, 1.0); add('paw', paw, paw + v3(0, 1.3, -.1), 1.0, .8)
    return B, H, hd, up
def field(P, B):
    """Расстояние до тела с мягкими стыками, ближняя часть и место вдоль неё."""
    D = np.empty((len(B), len(P)), np.float32); T = np.empty_like(D)
    for k, (n, a, b, ra, rb, fx) in enumerate(B):
        ax = b - a; L = max(np.linalg.norm(ax), 1e-3); pa = P - a; t = np.clip(pa @ ax / L ** 2, 0, 1); d = pa - t[:, None] * ax; d[:, 0] /= fx if fx > .5 else 1
        if fx <= .5: side = np.cross(ax / L, [1, 0, 0]); w = d @ side; al = d @ (ax / L); n_ = np.linalg.norm(d - w[:, None] * side - al[:, None] * ax / L, axis=1); dd = np.sqrt(w ** 2 + (n_ / .46) ** 2 + al ** 2)
        else: dd = np.linalg.norm(d, axis=1)
        D[k] = (dd - (ra + (rb - ra) * t)) * (.7 if fx <= .5 else min(1, fx + .1)); T[k] = t
    h = 1.5; m = D.min(0); return m - h * np.log(np.exp(-(D - m) / h * 2.2).sum(0)) / 2.2, D.argmin(0), T
SAND, BROWN, WHITE, BLACK, GREY = v3(.30, .195, .105), v3(.070, .042, .024), v3(.62, .57, .49), v3(.012, .010, .009), v3(.21, .165, .125)
sc = scene(SPP); mat = material('fur', .12, .8); skin = material('skin', 0., .9); eye = bpy.data.materials.new('eye'); eye.use_nodes = True; n = eye.node_tree.nodes['Principled BSDF']; n.inputs['Base Color'].default_value = (.018, .009, .004, 1); n.inputs['Roughness'].default_value = .06
def tint(P, k, T, B, rng, H, up, hd):
    nm_ = np.array([b[0] for b in B])[k]; t = T[k, np.arange(len(P))]; n = len(P); r = rng.random(n); c = np.where((r < .52)[:, None], SAND, np.where((r < .80)[:, None], GREY, BROWN)) * rng.uniform(.72, 1.3, (n, 1)); L = np.full(n, 1.9); 
    lo = np.isin(nm_, ['belly']) ; body = np.isin(nm_, ['body', 'belly', 'thigh', 'fore', 'neck'])
    a = np.array([b[1] for b in B])[k]; b_ = np.array([b[2] for b in B])[k]; low = (P - (a + (b_ - a) * t[:, None]))[:, 2]; und = np.clip((-low - 3.0) / 2.2, 0, 1) * np.isin(nm_, ['body', 'belly']) ; c = c * (1 - und[:, None]) + WHITE * und[:, None] * rng.uniform(.8, 1.1, (n, 1)); L = np.where(body, 2.0, L); top = np.clip((low + 1) / 6, 0, 1) * body * (.45 + .9 * fbm(P * .35 + 8, 3)); dk = rng.random(n) < top * .75; c = np.where(dk[:, None], BROWN * rng.uniform(.6, 1.5, (n, 1)), c); thi = nm_ == 'thigh'; c = np.where(thi[:, None], c * v3(.95, .92, .9), c)
    limb = np.isin(nm_, ['hleg', 'foot', 'fleg', 'paw']); c = np.where(limb[:, None], c * .5 + v3(.30, .185, .095) * .5 * rng.uniform(.6, 1.3, (n, 1)), c); L = np.where(limb, .62, L); hh = np.isin(nm_, ['head', 'cheek']); L = np.where(hh, .62, L); ck = nm_ == 'cheek'; c = np.where(ck[:, None], c * .4 + WHITE * .5, c)
    ear = nm_ == 'ear'; idx = np.array([i for i, b in enumerate(B) if b[0] == 'ear']); tip = ear & np.isin(k, idx[2::3]) & (t > .45); c = np.where(tip[:, None], BLACK, np.where(ear[:, None], c * .8, c)); L = np.where(ear, .42, L); tl = nm_ == 'tail'; c = np.where(tl[:, None], np.where((low > .2)[:, None], BLACK * 1.5, WHITE), c); L = np.where(tl, 1.9, L); ec = np.minimum(*[np.linalg.norm(P - (H + hd * 2.6 + up * .75 + v3(2.62 * s, 0, 0)), axis=1) for s in (-1, 1)]); ring = np.clip((1.45 - ec) / .4, 0, 1)[:, None]; c = c * (1 - ring) + v3(.55, .45, .32) * ring; nose = np.clip((1.0 - np.linalg.norm(P - (H + hd * 8.2 - up * .5), axis=1)) / .4, 0, 1)[:, None]; c = c * (1 - nose) + v3(.05, .03, .025) * nose; L = np.where(ec < 1.2, .25, L); return c, L, nm_
import bmesh
for i in WANT:
    for o in [o for o in sc.collection.objects if o.type in ('MESH', 'CURVES')]: bpy.data.objects.remove(o)
    rng = np.random.default_rng(5); B, H, hd, up = bones(pose(i)); lo = np.min([np.minimum(b[1], b[2]) - max(b[3], b[4]) for b in B], 0) - 1; hi = np.max([np.maximum(b[1], b[2]) + max(b[3], b[4]) for b in B], 0) + 1
    # точки на поверхности: случайные из объёма притягиваются к телу по градиенту
    M = HAIR; P = np.empty((0, 3))
    while len(P) < M:
        q = rng.uniform(lo, hi, (M * 6, 3)); f, _, _ = field(q, B); q, f = q[np.abs(f) < 1.1], f[np.abs(f) < 1.1]
        for _ in range(3): e = .08; g = np.stack([field(q + v3(*(e * np.eye(3)[a])), B)[0] - f for a in range(3)], 1) / e; q = q - g * (f / np.maximum((g ** 2).sum(1), .05))[:, None]; f = field(q, B)[0]
        P = np.vstack([P, q[np.abs(f) < .08]])
    P = P[:M]; f, k, T = field(P, B); N = np.stack([field(P + v3(*(.08 * np.eye(3)[a])), B)[0] - f for a in range(3)], 1); N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-9
    c, L, nm_ = tint(P, k, T, B, rng, H, up, hd); A = np.array([b[1] for b in B])[k]; Z = np.array([b[2] for b in B])[k]; fl = Z - A; fl /= np.linalg.norm(fl, axis=1, keepdims=True) + 1e-9; fl = np.where(np.isin(nm_, ['neck', 'head', 'cheek', 'body', 'belly'])[:, None], -np.sign(fl[:, 1:2] + 1e-6) * fl, fl); fl = np.where((nm_ == 'thigh')[:, None], fl * .5 + v3(0, -.8, -.3), fl)
    fl = fl - N * (fl * N).sum(1, keepdims=True); fl /= np.linalg.norm(fl, axis=1, keepdims=True) + 1e-9; j = rng.normal(0, .22, (M, 3)); L = L * rng.uniform(.6, 1.25, M); clump = fbm(P * .9 + 3, 2)[:, None] - .5; d = fl + N * (.38 + clump * .5) + j; d /= np.linalg.norm(d, axis=1, keepdims=True); S = np.linspace(0, 1, 5)[None, :, None]
    G = P[:, None] - N[:, None] * .15 + d[:, None] * S * L[:, None, None] + (fl * .5 - N * .25)[:, None] * S ** 2 * L[:, None, None]; G[..., 2] = np.maximum(G[..., 2], .05); strands(list(G / 100), np.where(L > 1, .019, .014) / 100, c, mat)
    # кожа под шерстью: сетка по полю
    st = .36; ax = [np.arange(lo[a], hi[a], st) for a in range(3)]; X = np.stack(np.meshgrid(*ax, indexing='ij'), -1); F = field(X.reshape(-1, 3), B)[0].reshape(X.shape[:3]); ins = F < -.12
    me = bpy.data.meshes.new('k'); bm = bmesh.new(); vm = {}; I = np.argwhere(ins)
    for dx in range(3):
        for sg in (-1, 1):
            nb = I.copy(); nb[:, dx] += sg; out = ~ins[tuple(np.clip(nb, 0, np.array(ins.shape) - 1).T)]; o1, o2 = [a for a in range(3) if a != dx]
            for p in I[out]:
                fc = []
                for (u, w) in ((0, 0), (1, 0), (1, 1), (0, 1)):
                    q = p.copy(); q[dx] += (sg > 0); q[o1] += u; q[o2] += w; key = tuple(q)
                    if key not in vm: vm[key] = bm.verts.new((lo + (q - .5) * st) / 100)
                    fc.append(vm[key])
                try: bm.faces.new(fc)
                except ValueError: pass
    for _ in range(5): bmesh.ops.smooth_vert(bm, verts=bm.verts, factor=.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
    bm.to_mesh(me); bm.free(); vc = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', vc); vc = vc.reshape(-1, 3) * 100; _, k2, T2 = field(vc, B); c2, _, n2 = tint(vc, k2, T2, B, rng, H, up, hd); paint(me, c2 * .55); me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), bool)); me.materials.append(skin); sc.collection.objects.link(bpy.data.objects.new('k', me))
    for s in (-1, 1):
        for r, off, m in ((.86, 0, eye),): bpy.ops.mesh.primitive_uv_sphere_add(radius=r / 100, location=tuple((H + hd * 2.6 + up * .75 + v3(2.62 * s, 0, 0)) / 100), segments=24, ring_count=16); bpy.context.object.data.materials.append(m); bpy.ops.object.shade_smooth()
        w = [np.stack([H + hd * 6.2 + v3(1.2 * s, 0, 0) - up * .7 + (v3(s * (1.6 + .5 * a), 0, 0) + rot(rng.uniform(-60, 60)) * 2.2) * u - v3(0, 0, .8) * u * u for u in np.linspace(0, 1.6, 6)]) / 100 for a in rng.random(9)]; strands(w, [.00012] * 9, [WHITE] * 9, mat)
    c = sc.camera; W, Hh = 1.10, .62; az = math.radians(14); D = 3.6; c.data.sensor_fit = 'HORIZONTAL'; c.data.angle_x = 2 * math.atan(W / 2 / D); c.data.shift_y = 0; ctr = v3(0, .02, Hh / 2 - .03); c.location = tuple(ctr + v3(math.cos(az) * D, math.sin(az) * D, .22)); c.rotation_euler = (math.pi / 2 - math.atan(.22 / D), 0, math.pi / 2 + az); sc.render.resolution_x = PX; sc.render.resolution_y = round(PX * Hh / W)
    # карточка смотрит вдоль -x: солнце утра на 58° левее взгляда, мех на просвет
    if 'ground' not in bpy.data.objects: ground((.16, .13, .06))
    shoot(sc, f'{OUT}/{i:02d}', 16, -90 - math.degrees(az) - 52)
