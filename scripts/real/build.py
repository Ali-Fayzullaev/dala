"""Сборка юрты по кадрам: дверь, решётка раздвигается, шанырак на шесте, жерди, войлок, верёвки.
blender -b --factory-startup -P scripts/real/build.py -- <пиксели> <сэмплы> <кадров> <номера через запятую или all> [папка]"""
import sys, os; sys.path.insert(0, os.getcwd() + '/scripts/real'); from lab import *
av = sys.argv[sys.argv.index('--') + 1:]; PX, SPP, NF = int(av[0]), int(av[1]), int(av[2]); WANT = range(NF) if av[3] == 'all' else [] if av[3] == 'none' else [int(x) for x in av[3].split(',')]; OUT = av[4] if len(av) > 4 else 'build'
felt, wood, woodd = photo('polar_fleece_diff'), photo('weathered_planks_diff'), photo('weathered_planks_disp')
_o = bpy.data.images.load(SRC + '/tex/ornament.png'); _a = np.empty(512 * 512 * 4, np.float32); _o.pixels.foreach_get(_a); ORN = _a.reshape(512, 512, 4)[..., :2].copy()
R, WALL, RISE, TURN, SEED, DIST = 3.05, 1.55, 1.6, -.30, 2, 17.; C0 = np.array([0, DIST, 0.]); RT = .62; ZT = WALL + RISE - .02
sm = lambda a, b, t: (lambda x: x * x * (3 - 2 * x))(min(1., max(0., (t - a) / (b - a))))
pol = lambda th, r, z: np.stack([np.sin(th) * r, -np.cos(th) * r, z], -1)
OCHRE, PALE, DARK = np.array([.34, .105, .040]), np.array([.40, .25, .13]), np.array([.10, .055, .03]); RED, INK, CREAM = np.array([.30, .030, .022]), np.array([.045, .028, .022]), np.array([.62, .54, .40])
rng = np.random.default_rng(5); tone = rng.uniform(.75, 1.25, 400); DOOR = .165  # половина проёма, радианы
def profile(q): return R * (1 - .80 * q ** 1.12), WALL + RISE * (1 - (1 - q) ** 1.42)
# войлок считается один раз, по кадрам открывается часть граней
# FINE: крупный план у двери, только передний сектор, но шаг сетки 3 мм вместо 16
FINE = bool(os.environ.get('FINE')); n, m = (1500, 1400) if FINE else (420, 1200); W = .44; th = np.linspace(-.66, .66, m) if FINE else np.linspace(0, 2 * math.pi, m, endpoint=False); s = np.linspace(0, 1, n); T, S = np.meshgrid(th, s)
def cover():
    q = np.clip((S - W) / (1 - W), 0, 1); wl = np.clip(S / W, 0, 1); pr, pz = profile(q); rad = np.where(S < W, R * (1 + .02 * np.sin(wl * math.pi)), pr); z = np.where(S < W, WALL * wl, pz); roof = np.clip((S - W + .02) / .04, 0, 1); F = pol(T, rad, z).reshape(-1, 3) + SEED * 7.3; ring = lambda k, kz=.0: fbm(np.stack([np.sin(T) * k, np.cos(T) * k, z * kz + SEED], -1).reshape(-1, 3), 3).reshape(n, m)
    lat = np.abs(np.sin(T * 28 + z * 5.5)) ** 14 + np.abs(np.sin(T * 28 - z * 5.5)) ** 14; ribs = np.abs(np.cos(T * 28)) ** 10; n1 = fbm(F * [1.1, 1.1, .55], 3).reshape(n, m); folds, fine = ring(9, .55), ring(26, 1.6)
    d = .045 + (1 - roof) * (.08 * (folds - .5) + .05 * (fine - .5) + .008 * lat) + roof * (.018 * ribs * (1 - q) + .09 * (n1 - .5) + .03 * (fine - .5))
    if FINE: d += .006 * (fbm(F * 60, 3).reshape(n, m) - .5) + .004 * (fbm(F * [140, 140, 200], 2).reshape(n, m) - .5)
    for k, r in enumerate((.42, .86, 1.24)): d -= (1 - roof) * .045 * np.exp(-((z - r - .02 * np.sin(T * 5 + k)) / .055) ** 2)
    eave = W - .055 + .010 * np.sin(T * 5 + SEED) + .006 * np.sin(T * 13); over = 1 / (1 + np.exp(-(S - eave) / .0025)); d += .035 * over * (1 - roof * .6); d += .05 * np.exp(-z / .16) * (fine - .35) * 2
    P = pol(T, rad + d, z + .35 * d * roof); P[..., 2] = np.where(S < .004, -.06, P[..., 2])
    base = np.array([.54, .50, .43]); wool = (fbm(F * 16, 4) - .5).reshape(n, m) * .9 + (fbm(F * [3, 3, 5] + 9, 3) - .5).reshape(n, m) * .7; tx = tap(felt, (T * R / .9).ravel(), (z / .9 + S * .6).ravel()).mean(1).reshape(n, m); c = base * ((.78 + .22 * tx / tx.mean()) * (1 + .55 * wool))[..., None]
    
    if FINE: c = c * (1 + .35 * (fbm(F * [70, 70, 110], 3).reshape(n, m) - .5))[..., None]
    stain = np.clip(fbm(F * .9 + 3).reshape(n, m) * 1.9 - .8, 0, 1); c = c * (1 - .28 * stain[..., None] * np.array([.8, 1, 1.25])); dirt = np.clip(1.1 - z / (.16 + .25 * ring(6)), 0, 1)[..., None]; c = c * (1 - .7 * dirt) + np.array([.12, .09, .055]) * .7 * dirt
    # аппликация: полоса рогов по краю крыши и тканая лента под ней
    def band(v, rep, ground, fig): o = tap(ORN, T.ravel() * rep / (2 * math.pi), np.clip(v, 0, .999).ravel()).reshape(n, m, 2); inside = ((v > 0) & (v < 1))[..., None]; k = ground * (.8 + .2 * tx / tx.mean())[..., None]; k = k * (1 - o[..., :1]) + fig * (.8 + .2 * tx / tx.mean())[..., None] * o[..., :1]; k = k * (1 - .75 * o[..., 1:]) + CREAM * .75 * o[..., 1:]; return inside, k, o[..., 0]
    v = (S - eave - .012) / .118; i, k, o = band(v, 30, np.array([.50, .43, .33]), RED); c = np.where(i, k, c); d2 = np.where(i[..., 0], .012 * o, 0); P += pol(T, d2, d2 * .4)
    for a, b in ((-.05, .0), (1., 1.05)): c = np.where(((v > a) & (v < b))[..., None], INK, c)
    soot = np.exp(-(1 - q) / .14)[..., None] * roof[..., None]; c = c * (1 - .5 * soot); c *= 1 - .45 * np.exp(-((S - eave) / .006) ** 2)[..., None]; return P, np.clip(c, .004, .8), z, q
FP, FC, FZ, FQ = cover()
def faces(P, col, keep, mat, name):
    """Сетка только из видимых граней, по кругу замкнута."""
    a = np.arange(n - 1)[:, None] * m; j = np.arange(m)[None]; F = np.stack([a + j, a + (j + 1) % m, a + m + (j + 1) % m, a + m + j], -1).reshape(-1, 4); k = keep.ravel(); F = F[k[F].all(1)].astype(np.int32)
    if FINE: F = F[np.abs(F[:, 0] % m - F[:, 1] % m) < 2]
    if not len(F): return
    u, inv = np.unique(F, return_inverse=True); F = inv.reshape(-1, 4).astype(np.int32); me = bpy.data.meshes.new(name); me.vertices.add(len(u)); me.vertices.foreach_set('co', P.reshape(-1, 3)[u].astype(np.float32).ravel()); me.loops.add(F.size); me.loops.foreach_set('vertex_index', F.ravel()); me.polygons.add(len(F)); me.polygons.foreach_set('loop_start', np.arange(0, F.size, 4, dtype=np.int32)); me.polygons.foreach_set('loop_total', np.full(len(F), 4, np.int32)); me.polygons.foreach_set('use_smooth', np.ones(len(F), bool)); paint(me, col.reshape(-1, 3)[u]); me.update(); me.materials.append(mat)
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); 
    if FINE: return
    x = o.modifiers.new('t', 'SOLIDIFY'); x.thickness = .02; x.offset = -1
def tube(A, B, r, col, mat, w=48, uv=0., lay=.0):
    """Рулон или жердь из фактуры, концы закрыты спиралью цвета."""
    A, B = np.array(A, float), np.array(B, float); ax = (B - A) / np.linalg.norm(B - A); u = np.cross(ax, [0, 0, 1.]); u = u if np.linalg.norm(u) > .1 else np.cross(ax, [1., 0, 0]); u /= np.linalg.norm(u); v = np.cross(ax, u); h = 60; tt = np.linspace(0, 1, h); a = np.linspace(0, 2 * math.pi, w, endpoint=False); X, Y = np.meshgrid(a, tt); rr = r * (1 + .10 * (fbm(np.stack([np.sin(X) * 2, np.cos(X) * 2, Y * 5 + uv], -1).reshape(-1, 3)).reshape(h, w) - .5) * 2)
    P = A + (B - A) * Y[..., None] + (np.cos(X) * rr)[..., None] * u + (np.sin(X) * rr)[..., None] * v; tx = tap(felt, (X * r / .9).ravel(), (Y * np.linalg.norm(B - A) / .9 + uv).ravel()).mean(1).reshape(h, w); grid(P + C0, col * (.75 + .25 * tx / tx.mean())[..., None], mat, True)
    for e, sgn in ((A, -1), (B, 1)): q = np.linspace(.02, 1, 14); Xq, Q = np.meshgrid(a, q); spir = .55 + .45 * (np.sin(Q * 34 + Xq) > -.3); grid(e + C0 + (np.cos(Xq) * Q * r)[..., None] * u + (np.sin(Xq) * Q * r)[..., None] * v + ax * sgn * .01, (col * spir[..., None]), mat, True)
def yurt(t, ajar=0.):
    """Юрта на шаге t сборки. ajar: на сколько радиан распахнута дверь."""
    mat, rope, dark, lath = material('felt', .10), material('rope'), material('w'), material('l', 0, .6)
    # решётка: четыре звена раздвигаются от двери по кругу
    span = 2 * math.pi - 2 * DOOR; sec = 4; per = 14; L = 2.05; full = span / sec; e = [sm(.02 + .065 * k, .14 + .065 * k, t) for k in range(sec)]; wid = [full * (.07 + .93 * x) for x in e]; at = TURN + DOOR; P, rr, cc = [], [], []
    for k in range(sec):
        # ширина ячейки меняет наклон реек: сжатое звено выше
        lean = wid[k] * R / per * 4.2; h = min(math.sqrt(max(L * L - lean * lean, .4)), 2.0) if e[k] < 1 else WALL + .10; h = h + (WALL + .10 - h) * e[k]; hidden = 0
        for f in (1, -1):
            for j in range(-4, per + 1):
                z = np.linspace(0, 1, 22); a = at + wid[k] * (j + (z if f > 0 else 1 - z) * 4.2) / per; ok = (a >= at - .001) & (a <= at + wid[k] + .001)
                if ok.sum() < 3: continue
                z, a = z[ok], a[ok]; P.append(pol(a, R - .045 + .014 * f - .05 * (z - .5) ** 2 * 4 + .04, z * h + .01) + C0); rr.append(.0165); cc.append(OCHRE * tone[(k * 40 + j + f * 20) % 400])
        at += wid[k]
    strands(P, rr, cc, lath)
    # шанырак поднимают на шесте с развилкой
    up = sm(.30, .42, t); zr = .30 + (ZT - .30) * up; tilt = .16 * math.sin(up * math.pi); x0 = np.array([1.1 * (1 - sm(.27, .36, t)), -.9 * (1 - sm(.27, .36, t)), 0]); ringp = lambda r, h_: np.stack([np.sin(A_) * r, -np.cos(A_) * r, zr + h_ + np.sin(A_) * r * tilt], -1) + C0 + x0; A_ = np.linspace(0, 2 * math.pi + .05, 90); P, rr, cc = [ringp(RT, 0), ringp(RT + .01, .05), ringp(RT - .02, .09)], [.045, .04, .03], [OCHRE * .9, OCHRE, OCHRE * .8]
    for f in range(2):
        for o in (-.17, 0, .17):
            i_ = np.linspace(-1, 1, 30); ln = math.sqrt(RT * RT - o * o); x, y = (i_ * ln, 0 * i_ + o) if f else (0 * i_ + o, i_ * ln); ca, sa = math.cos(.5), math.sin(.5); P.append(np.stack([x * ca - y * sa, x * sa + y * ca, zr + .08 + .26 * (1 - i_ ** 2) + x * tilt], -1) + C0 + x0); rr.append(.021); cc.append(OCHRE * 1.1)
    if .26 < t < .80 and up > 0: gone = sm(.70, .78, t); P.append(np.array([[0, 0, -.02 - gone * 3], [.02, 0, zr * .5 - gone * 3], [0, 0, zr - gone * 3]]) + C0 + x0); rr.append(.034); cc.append(PALE)
    strands(P, rr, cc, lath)
    # жерди: каждая поднимается снаружи и встаёт в обод, порядок крест-накрест, как их ставят
    NU = 56; order = np.argsort([(k * 21) % NU for k in range(NU)]); P, rr, cc = [], [], []; left = 0
    for k in range(NU):
        a = TURN + (k + .5) / NU * 2 * math.pi; t0 = .425 + .20 * order[k] / NU; g = sm(t0, t0 + .035, t)
        if g <= 0: left += 1; continue
        q = np.linspace(0, 1, 26); r = R - .02 + (RT + .02 - R) * q; z = WALL + .02 + (ZT + .02 - WALL) * (1 - (1 - q) ** 1.55); lift = 1 - g; r = r + lift * (1.4 + 1.3 * q); z = z - lift * (1.15 - .2 * q) ; a_ = a + lift * .10; P.append(pol(np.full(26, a_), r, np.maximum(z, .05)) + C0); rr.append(.021); cc.append(OCHRE * tone[k])
    if P: strands(P, rr, cc, lath)
    # запас: жерди лежат пучком, войлок в рулонах, арканы
    P, rr, cc = [], [], []
    for k in range(left): row = k % 14; lay = k // 14; b = np.array([-4.9 + row * .052 + lay * .02, -1.35 + .3 * tone[k] - .3, .03 + lay * .045]); P.append(b + np.linspace(0, 1, 12)[:, None] * np.array([.55 + .1 * (tone[k] - 1), 2.45, 0]) + C0); rr.append(.022); cc.append(OCHRE * tone[k])
    if P: strands(P, rr, cc, lath)
    cream = np.array([.55, .50, .42]); st = [(.76, [3.75, -1.9, .24], [4.75, -.5, .24], .24), (.81, [4.2, -2.1, .24], [5.2, -.7, .24], .24), (.60, [3.98, -2.0, .62], [4.98, -.6, .62], .23), (.86, [-4.4, -2.3, .2], [-3.2, -1.95, .2], .20)]
    for k, (gone, a, b, r) in enumerate(st):
        x = sm(gone, gone + .03, t)
        go = np.array([-1.7 if k < 3 else 2.4, .9, 0]) * x
        if x < 1: tube(np.array(a) + go, np.array(b) + go, r * (1 - .4 * x), cream * tone[k], mat, uv=k * .37)
    # войлок стен раскатывают вокруг решётки: впереди идёт рулон
    ang = (T - TURN - DOOR) % (2 * math.pi) / span; keep = np.zeros((n, m), bool); side = S < W - .012; g = [sm(.635, .745, t), sm(.665, .775, t)]
    keep |= side & (ang <= 1) & ((ang < .5 * g[0]) | (ang > 1 - .5 * g[1]))
    for x, f in ((g[0], 1), (g[1], -1)):
        if 0 < x < 1: a = TURN + (DOOR + span * .5 * x) * f; r = .20 * (1 - x) + .06; c = pol(np.array(a), R + r + .05, np.array(0.)); tube(c + [0, 0, .02], c + [0, 0, WALL - .02], r, cream, mat, 40, .2)
    # крыша: три полотна тянут снизу вверх за верёвки
    for k, a0 in enumerate((2.3, 4.4, .1)):
        x = sm(.76 + .05 * k, .84 + .05 * k, t); dd = np.abs((T - TURN - a0 + math.pi) % (2 * math.pi) - math.pi); keep |= (S >= W - .075) & (dd < 1.13) & (x > 0) & (FQ + .02 * np.sin(T * 7) < -.03 + 1.05 * x)
    dth = np.abs((T - TURN + math.pi) % (2 * math.pi) - math.pi); keep &= ~((dth < DOOR - .01) & (FZ < 1.42)); faces(FP + C0, FC, keep, mat, 'felt')
    # верёвки
    rp = sm(.90, .965, t); P, rr, cc = [], [], []; RC, RC2 = np.array([.30, .24, .16]), np.array([.10, .07, .05])
    if rp > 0:
        for k, r in enumerate((.42, .86, 1.24)): a = np.linspace(TURN + .18, TURN + .18 + (2 * math.pi - .36) * rp, 240); P += [pol(a, R + .072 + 0 * a, r + o + .02 * np.sin(a * 5 + k)) + C0 for o in (0, .026)]; rr += [.011] * 2; cc += [RC2 if k == 1 else RC] * 2
        for k in range(16):
            a = TURN + (k + .5) / 16 * 2 * math.pi; q = np.linspace(.95, 0, 40); q = q[: max(2, int(40 * rp))]; dr = .5 if k % 2 else -.5; pr, pz = profile(q); P.append(pol(a + dr * (.95 - q), pr + .115, pz + .055) + C0); rr.append(.0115); cc.append(RC2 if k % 3 else RC)
        strands(P, rr, cc, rope)
    # дверь и рама стоят с самого начала
    ux, uy, up_ = np.array([math.cos(TURN), math.sin(TURN), 0]), np.array([math.sin(TURN), -math.cos(TURN), 0]), np.array([0, 0, 1.])
    def plank(cx, w_, z0, z1, off, depth, tn, uvx, orn=0, hinge=None):
        a, b = (220, 760) if FINE else (40, 120); X, Y = np.meshgrid(np.linspace(-w_ / 2, w_ / 2, a), np.linspace(z0, z1, b)); h = tap(woodd, (X.ravel() + uvx) / 1.1, Y.ravel() / 1.1)[:, 0].reshape(b, a); edge = np.minimum(1, np.minimum(np.arange(a), np.arange(a)[::-1]) / 2.)[None]; O = off + depth * edge + .012 * (h - .5); col = tap(wood, (X.ravel() + uvx) / 1.1, Y.ravel() / 1.1).reshape(b, a, 3) * tn
        if orn: o = tap(ORN, (X / w_ + .5).ravel(), (Y / w_).ravel() + .1)[:, 0].reshape(b, a) * (np.abs(X) < w_ * .42); O = O - .010 * o; col = col * (1 - .45 * o[..., None])
        XX = X + cx
        if hinge is not None: r_ = (XX - hinge) * math.copysign(1, hinge); XX, O = hinge + math.copysign(1, hinge) * r_ * math.cos(ajar), O - r_ * math.sin(ajar)
        grid(XX[..., None] * ux + Y[..., None] * up_ + O[..., None] * uy + C0, col * (.6 + .4 * np.clip(Y / .35, 0, 1))[..., None], dark)
    ro = R - .02; TN = np.array([2.1, 1.05, .62]); plank(-.46, .11, 0, 1.52, ro, .13, TN, .1); plank(.46, .11, 0, 1.52, ro, .13, TN, .5); plank(0, 1.06, 1.46, 1.62, ro + .01, .14, TN, .8, 1); plank(-.205, .40, .05, 1.46, ro - .01, .05, TN * [1.1, .85, .75], .2, 1, -.41); plank(.205, .40, .05, 1.46, ro - .01, .05, TN * [1.1, .85, .75], .65, 1, .41); plank(0, 1.0, -.02, .09, ro + .03, .14, TN * .7, .3)
    # откинутая кошма дымового круга
    x = sm(.95, 1., t)
    if x > 0: k1 = 70; gx, gy = np.meshgrid(np.linspace(-.80, -.80 + 1.0 * x, k1), np.linspace(-.75, .75, k1)); gz = ZT + .16 + .24 * np.clip(1 - (gx ** 2 + gy ** 2) / .5, 0, 1) + .04 * fbm(np.stack([gx * 5, gy * 5, gx * 0], -1).reshape(-1, 3)).reshape(k1, k1) - .25 * np.clip(np.hypot(gx, gy) - .6, 0, 1); grid(np.stack([gx, gy, gz], -1) + C0, np.tile(cream * .8, (k1, k1, 1)), mat)
def frame(i, t):
    sc = scene(SPP); yurt(t); f = ground((.12, .10, .05)); f.visible_camera = True; f.is_shadow_catcher = True
    card(sc, -5.5, 6.3, -.75, 4.15, DIST, 1.6, PX); shoot(sc, f'{OUT}/{i:02d}', 36, -106)
for i in WANT: frame(i, i / (NF - 1))
