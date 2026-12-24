"""Юрта ночью: внутри (панорама от входа с далью) и снаружи (вид с тропы). Свет раздельно: небо, огонь в двух местах.
blender -b --factory-startup -P scripts/real/home.py -- <in|out|sill|near|felt> <пиксели> <сэмплы> [проходы: a,f,g,d]"""
import sys, os; sys.path.insert(0, os.getcwd() + '/scripts/real'); _av = sys.argv[sys.argv.index('--') + 1:]
sys.argv = sys.argv[:sys.argv.index('--') + 1] + ['64', '8', '2', 'none']; import build as B; from build import *
MODE, PX, SPP = _av[0], int(_av[1]), int(_av[2]); PASS = _av[3].split(',') if len(_av) > 3 else ['a', 'f', 'g', 'd']
B.TURN = 0.; B.C0 = np.zeros(3); rg = np.random.default_rng(11)
FIRE = [(0, 0, .30), (.10, -.06, .52)]
def orn(u, v): return tap(ORN, np.asarray(u).ravel(), np.clip(np.asarray(v), 0, .999).ravel()).reshape(np.shape(u) + (2,))
C = lambda *c: np.array(c, float)
RED, WINE, INK_, CREAM_, GOLD, TEAL, BLUE = C(.36, .030, .022), C(.16, .014, .018), C(.030, .020, .020), C(.62, .52, .36), C(.52, .26, .045), C(.020, .13, .13), C(.030, .055, .17)
def rugmap(U, V, w, l, pal, field='rows'):
    """Цвет ковра по координатам в метрах: кайма, ряд рогов, поле с медальонами. Возвращает цвет и высоту аппликации."""
    ground, fig, edge, line = pal; d = np.minimum(np.minimum(U, w - U), np.minimum(V, l - V)); c = np.ones(U.shape + (3,)) * ground; h = np.zeros(U.shape); b = min(w, l) * .15
    def put(m, col, k=0.):
        nonlocal c, h; m = np.clip(m, 0, 1); c = c * (1 - m[..., None]) + np.asarray(col) * m[..., None]; h = np.maximum(h, m * k)
    if field == 'rows':
        s = .44; n_ = max(1, round((w - 2 * b) / s)); m_ = max(1, round((l - 2 * b) / s)); u = (U - b) / (w - 2 * b) * n_; v = (V - b) / (l - 2 * b) * m_; o = orn(u, v % 1 * .94 + .03); alt = (np.floor(u) + np.floor(v)) % 2; put(alt * .999, ground * .55 + edge * .45); put(o[..., 0], fig, 1); put(o[..., 1] * .8, line)
    elif field == 'medal':
        cx = np.abs(U - w / 2); s = l / max(1, round(l / (w * .72))); cy = np.abs((V % s) - s / 2); r = cx / (w * .5 - b) + cy / (s * .5)
        for a, col in ((.92, edge), (.84, ground), (.70, fig), (.62, edge)): put((r < a) * 1., col, .3)
        o = orn((U - w / 2) / (w * .46) + .5, ((V % s) - s / 2) / (w * .46) + .5) * ((r < .60) & (cx < w * .23) & (cy < w * .23))[..., None]; put(o[..., 0], line, 1); st = (np.abs(((U + V) * 9) % 1 - .5) < .12) & (r > .95); put(st * .5, fig)
    k = d < b; along = np.where(np.minimum(U, w - U) < np.minimum(V, l - V), V, U); put(k * 1., edge); o = orn(along / (b * 1.15), d / b * .92 + .04) * k[..., None]; put(o[..., 0], line, 1); put(o[..., 1] * .7, fig)
    for a, e, col in ((0, .10, INK_), (.10, .17, fig), (.90, 1.0, INK_), (1.0, 1.07, fig)): put(((d > a * b) & (d < e * b)) * 1., col, .4)
    return c, h
def wool(U, V, s=1.): t = tap(felt, (U / .8).ravel(), (V / .8).ravel()).mean(1).reshape(U.shape); return (.72 + .28 * t / t.mean()) * (1 + .5 * (fbm(np.stack([U * 38, V * 38, U * 0 + s], -1).reshape(-1, 3), 3).reshape(U.shape) - .5))
def rug(cx, cy, w, l, a, pal, field, z, mat, dens=95):
    n_, m_ = int(l * dens), int(w * dens); U, V = np.meshgrid(np.linspace(0, w, m_), np.linspace(0, l, n_)); c, h = rugmap(U, V, w, l, pal, field); x, y = U - w / 2, V - l / 2; X, Y = cx + x * math.cos(a) - y * math.sin(a), cy + x * math.sin(a) + y * math.cos(a); d = np.minimum(np.minimum(U, w - U), np.minimum(V, l - V))
    Z = z + .012 * np.clip(d / .02, 0, 1) + .006 * h + .035 * (fbm(np.stack([X * 1.3, Y * 1.3, X * 0 + z * 40], -1).reshape(-1, 3), 3).reshape(U.shape) - .5) * 1. + .004 * fbm(np.stack([X * 40, Y * 40, X * 0], -1).reshape(-1, 3), 2).reshape(U.shape); inside = np.hypot(X, Y); Z = np.where((inside < .62) & (MODE != 'felt'), -.05, Z); P = np.stack([X, Y, Z], -1); grid(P, np.clip(c * wool(U, V)[..., None], .004, .8), mat)
def hang(a0, a1, z0, z1, pal, field, mat, r=R - .10, sag=.02):
    """Ковёр на стене: лежит по дуге, верх чуть провисает между петлями."""
    w, l = (a1 - a0) * r, z1 - z0; n_, m_ = int(l * 130), int(w * 130); U, V = np.meshgrid(np.linspace(0, w, m_), np.linspace(0, l, n_)); c, h = rugmap(U, V, w, l, pal, field); t = a0 + U / r; k = V / l; zz = z0 + V - sag * k * np.abs(np.sin(U / w * math.pi * 5)); rr = r - .008 * h - .035 * (fbm(np.stack([U * 2.2, V * .5, U * 0 + a0], -1).reshape(-1, 3), 3).reshape(U.shape) - .5) - .02 * (1 - k); grid(np.stack([np.sin(t) * rr, np.cos(t) * rr, zz], -1), np.clip(c * wool(U, V, 2)[..., None], .004, .8), mat)
def block(cx, cy, z0, w, dp, h, a, front, mat, soft=.03, tone_=1., rep=0):
    """Сундук или сложенное одеяло: коробка с мягкими краями, узор на передней стенке. front — цвет (фон, узор, кант)."""
    n_, m_ = 64, int(200 * max(1, w)); T_, S_ = np.meshgrid(np.linspace(0, 2 * math.pi, 180, endpoint=False), np.linspace(0, 1, 2)); e_ = max(.05, min(.9, soft / (min(h, dp) * .5))); p = 2 / e_ if e_ < .9 else 2.4
    X = np.linspace(-w / 2, w / 2, m_); ed = 1 - np.clip((np.abs(X) - (w / 2 - soft)) / soft, 0, 1) ** 2 * (.35 if soft < .05 else .6); ph = T_[0]; cs, sn = np.cos(ph), np.sin(ph); q = (np.abs(cs) ** p + np.abs(sn) ** p) ** (-1 / p); yy, zz = q * cs * dp / 2, q * sn * h / 2
    PX_ = np.repeat(X[None], 180, 0); PY = yy[:, None] * ed; PZ = zz[:, None] * ed; nz = fbm(np.stack([PX_ * 3 + cx * 9, PY * 5, PZ * 5 + z0 * 9], -1).reshape(-1, 3), 3).reshape(PX_.shape) - .5; k_ = 1 + (.10 if soft > .05 else .0) * nz; PY = PY * k_; PZ = PZ * k_; ground, fig, edge = front; c = np.ones(PX_.shape + (3,)) * ground; fr = PY < -dp * .30
    if rep: o = orn(PX_ / (w / rep) + .5, (PZ / h + .5) * .86 + .07) * fr[..., None]; c = c * (1 - o[..., :1]) + fig * o[..., :1]; bd = ((np.abs(PZ) > h * .41) | (np.abs(np.abs(PX_) - w * .485) < .012)) & fr; c = np.where(bd[..., None], edge, c)
    elif soft > .05: st = np.abs(((PX_ * 7 + PZ * 0) % 1) - .5) < .06; c = np.where(st[..., None], fig, c)
    c = c * wool(PX_, PZ + PY, z0)[..., None] * tone_; x, y = PX_, PY; P = np.stack([cx + x * math.cos(a) - y * math.sin(a), cy + x * math.sin(a) + y * math.cos(a), z0 + h / 2 + PZ], -1); grid(np.swapaxes(P, 0, 1), np.clip(np.swapaxes(c, 0, 1), .004, .8), mat, True)
    for s_ in (-1, 1): i_ = 0 if s_ < 0 else -1; E_ = P[:, i_]; mid = E_.mean(0); q_ = np.linspace(0, 1, 6)[:, None, None]; grid(mid + (E_ - mid)[None] * q_, np.tile(ground * tone_ * .8, (6, 180, 1)), mat, True)
def bowl(cx, cy, z, r, h, col, mat, prof=None):
    t = np.linspace(0, 1, 24); rr, zz = (prof if prof else (r * (.35 + .65 * t ** .5), h * t)); ph = np.linspace(0, 2 * math.pi, 64, endpoint=False); P = np.stack([cx + np.cos(ph)[None] * np.asarray(rr)[:, None], cy + np.sin(ph)[None] * np.asarray(rr)[:, None], z + np.repeat(np.asarray(zz)[:, None], 64, 1)], -1); band_ = np.abs(np.asarray(zz) / max(h, 1e-6) - .72) < .10; c = np.where(band_[:, None, None], BLUE, np.asarray(col)) * np.ones((24, 64, 1)); grid(P, c, mat, True)
def inside():
    mat, rope, dark, lath = material('felt', .0), material('rope'), material('w'), material('l', 0, .6)
    # стена и свод изнутри: войлок, перед ним решётка и уыки уже стоят в yurt()
    # тканая лента по верху решётки и широкие ленты по уыкам
    a = np.linspace(DOOR + .02, 2 * math.pi - DOOR - .02, 2600); v = np.linspace(0, 1, 46); A_, V_ = np.meshgrid(a, v); o = orn(A_ * 26 / (2 * math.pi), V_ * .9 + .05); c = RED * (1 - o[..., :1]) + CREAM_ * o[..., :1]; c = np.where(((V_ < .10) | (V_ > .90))[..., None], INK_, c); c = np.where(((np.abs(V_ - .13) < .025) | (np.abs(V_ - .87) < .025))[..., None], GOLD, c); r = R - .075 - .012 * np.sin(A_ * 40) * (V_ < .5); grid(pol(A_, r, WALL - .24 + V_ * .27), c * wool(A_ * R, V_ * .3)[..., None], mat)
    for k in range(8):
        a0 = (k + .5) / 8 * 2 * math.pi; q = np.linspace(0, .93, 160); w_ = np.linspace(-.5, .5, 26); Q, W_ = np.meshgrid(q, w_); rr, zz = R - .02 + (RT + .02 - R) * Q - .05, WALL + .02 + (ZT + .02 - WALL) * (1 - (1 - Q) ** 1.55) - .035; th_ = a0 + W_ * .13 / np.maximum(rr, .5); o = orn(Q * 9, W_ * .84 + .5); c = (WINE if k % 2 else RED) * (1 - o[..., :1]) + (GOLD if k % 2 else CREAM_) * o[..., :1]; c = np.where((np.abs(W_) > .43)[..., None], CREAM_ * .8, c); grid(pol(th_, rr, zz), c * wool(Q * 3, W_ * .2)[..., None], mat)
        # кисти на концах лент
        strands([np.stack([np.sin(a0 + j * .010) * (R - .12) * np.ones(6), -np.cos(a0 + j * .010) * (R - .12) * np.ones(6), np.linspace(WALL + .02, WALL - .20 - .02 * abs(j), 6)], -1) for j in range(-5, 6)], [.006] * 11, [RED if j % 2 else GOLD for j in range(11)], rope)
    # пол: войлок и ковры внахлёст, у очага голая земля
    g = np.linspace(-R, R, 500); X, Y = np.meshgrid(g, g); rr = np.hypot(X, Y); c = np.ones(X.shape + (3,)) * C(.30, .26, .20); ash = np.clip(1.3 - rr / .55, 0, 1)[..., None]; c = c * (1 - ash) + C(.075, .062, .052) * ash; Z = -.012 + .02 * (fbm(np.stack([X * 6, Y * 6, X * 0], -1).reshape(-1, 3)).reshape(X.shape) - .5); grid(np.stack([X, Y, np.where(rr < .62, Z, Z + .010)], -1), c * wool(X, Y)[..., None], mat)
    P1, P2, P3, P4 = (RED, CREAM_, WINE, GOLD), (CREAM_ * .9, RED, INK_, GOLD), (WINE, GOLD, BLUE, CREAM_), (BLUE, CREAM_, RED, GOLD)
    rug(0, 1.52, 2.9, 1.55, 0, P1, 'medal', .012, mat); rug(-1.62, .10, 1.5, 2.7, .10, P2, 'rows', .010, mat); rug(1.62, .10, 1.5, 2.7, -.10, P3, 'rows', .010, mat); rug(0, -1.50, 2.3, 1.5, 0, P2, 'rows', .014, mat); rug(-1.05, 1.0, 1.15, 1.7, .75, P4, 'medal', .034, mat); rug(1.12, 1.05, 1.15, 1.7, -.72, P1, 'rows', .034, mat)
    # стены: тускииз по середине, ковры по бокам
    hang(-.50, .50, .62, 1.50, (WINE, CREAM_, RED, GOLD), 'medal', mat); hang(.62, 1.42, .22, 1.34, P1, 'rows', mat); hang(-1.42, -.62, .22, 1.34, P4, 'rows', mat); hang(1.55, 2.2, .30, 1.30, P3, 'medal', mat); hang(-2.2, -1.55, .30, 1.30, P1, 'medal', mat)
    # жүк: сундуки и сложенные одеяла
    for cx, w_, f in ((-.62, 1.05, (C(.20, .055, .020), GOLD, INK_)), (.60, 1.10, (C(.035, .10, .095), GOLD, C(.30, .10, .03)))): block(cx, 2.36 - abs(cx) * .12, .02, w_, .52, .46, -cx * .20, f, dark, .02, rep=3)
    z = [.48, .48]; cols = [RED, TEAL, GOLD * .8, C(.22, .03, .12), CREAM_ * .8, BLUE, WINE, C(.42, .12, .03)]
    for j in range(9): s_ = j % 2; h_ = .095 + .02 * rg.random(); block((-.62, .60)[s_] + rg.normal(0, .015), 2.34, z[s_], .98 + .05 * rg.random(), .50, h_, (.12, -.12)[s_] + rg.normal(0, .02), (cols[j % 8], cols[(j + 3) % 8], INK_), mat, .06); z[s_] += h_ * .94
    # подушки-валики и корпе у стен
    for a_, k in ((1.02, 0), (1.42, 1), (-1.02, 2), (-1.42, 3)): x_, y_ = math.sin(a_) * 2.42, math.cos(a_) * 2.42; block(x_, y_, .04, .78, .30, .27, -a_, (cols[(k * 3) % 8], cols[(k * 3 + 4) % 8], INK_), mat, .12)
    # низкий стол с чаем
    tx_, ty_ = 1.28, .28; ph = np.linspace(0, 2 * math.pi, 90, endpoint=False); q = np.array([0, .3, .6, .86, .90, .97, 1, 1, .97]); hh = np.array([.30, .30, .30, .30, .31, .315, .30, .275, .27]); PP = np.stack([tx_ + np.cos(ph)[None] * q[:, None] * .44, ty_ + np.sin(ph)[None] * q[:, None] * .44, np.repeat(hh[:, None], 90, 1)], -1); c = tap(wood, (PP[..., 0] * 1.2).ravel(), (PP[..., 1] * 1.2).ravel()).reshape(9, 90, 3) * C(2.2, 1.1, .6); c[3:6] = GOLD * .8; grid(PP, np.clip(c, .004, .8), dark, True)
    strands([np.array([[tx_ + math.cos(b) * .30, ty_ + math.sin(b) * .30, .28], [tx_ + math.cos(b) * .34, ty_ + math.sin(b) * .34, .02]]) for b in (.6, 2.2, 3.7, 5.3)], [.028] * 4, [C(.30, .10, .04)] * 4, dark)
    for x_, y_, r_ in ((-.20, -.14, .062), (.02, -.24, .062), (.22, -.08, .062), (.06, .10, .11)): bowl(tx_ + x_, ty_ + y_, .302, r_, r_ * .75, CREAM_ * 1.1, dark)
    t = np.linspace(0, 1, 24); bowl(tx_ - .16, ty_ + .16, .302, .1, .19, C(.20, .13, .06), dark, (.085 * np.sin(np.clip(t * 1.25 + .28, 0, 2.9)) ** .7 + .02, .20 * t))
    # очаг: камни кругом, поленья, зола, казан на треноге
    for k in range(15): a_ = k / 15 * 2 * math.pi + rg.normal(0, .05); s_ = .085 + .035 * rg.random(); u_, v_ = np.meshgrid(np.linspace(0, 2 * math.pi, 40, endpoint=False), np.linspace(0, math.pi, 24)); N_ = np.stack([np.cos(u_) * np.sin(v_), np.sin(u_) * np.sin(v_), np.cos(v_)], -1); f_ = 1 + .55 * (fbm(N_.reshape(-1, 3) * 1.7 + k * 5, 3).reshape(u_.shape) - .5); P = N_ * f_[..., None] * s_ * C(1.15, .9, .72) + C(math.cos(a_) * .50, math.sin(a_) * .50, .035); c = C(.13, .12, .11) * (.6 + .8 * fbm(P.reshape(-1, 3) * 22, 3).reshape(u_.shape))[..., None]; c = c * (1 - .7 * np.clip(1 - np.abs(np.hypot(P[..., 0], P[..., 1]) - .36) / .10, 0, 1))[..., None]; grid(P, c, dark, True)
    for k in range(6): a_ = k / 6 * 2 * math.pi + .3; e0, e1 = C(math.cos(a_) * .36, math.sin(a_) * .36, .06), C(math.cos(a_ + 2.9) * .10, math.sin(a_ + 2.9) * .10, .17 + .03 * k); s_ = np.linspace(0, 1, 40)[:, None]; u_ = np.linspace(0, 2 * math.pi, 20, endpoint=False); ax = (e1 - e0) / np.linalg.norm(e1 - e0); p1 = np.cross(ax, C(0, 0, 1)); p1 /= np.linalg.norm(p1); p2 = np.cross(ax, p1); bark = 1 + .25 * (fbm(np.stack([np.cos(u_)[None] * 2 + k * 3 + 0 * s_, np.sin(u_)[None] * 2 + 0 * s_, s_ * 7 + 0 * u_[None]], -1).reshape(-1, 3), 3).reshape(40, 20) - .5) * 2; P = e0 + (e1 - e0) * s_[..., None] + (np.cos(u_)[None, :, None] * p1 + np.sin(u_)[None, :, None] * p2) * (.036 * bark)[..., None]; ch = np.clip(s_ * 2.2 - .5, 0, 1)[..., None]; grid(P, C(.13, .080, .045) * bark[..., None] * (1 - ch) + C(.012, .010, .009) * ch, dark, True)
    return mat
sc = scene(SPP); cam = sc.camera
if MODE in ('in', 'sill'):
    B.FC = np.ones(B.FC.shape) * C(.36, .325, .27) * (1 + .7 * (fbm(B.FP.reshape(-1, 3) * 5, 4).reshape(B.FC.shape[:2]) - .5))[..., None]; yurt(.945, 1.75); inside(); ground((.05, .045, .03), -.05); A_, V_ = np.meshgrid(np.linspace(DOOR + .02, 2 * math.pi - DOOR - .02, 400), np.linspace(-.1, .30, 8)); grid(pol(A_, R + .16, V_), np.ones(A_.shape + (3,)) * .25, material('skirt'))
    EYE = (0, -2.42, 1.0); cam.location = EYE; cd = cam.data; cd.type = 'PANO'; cd.panorama_type = 'EQUIRECTANGULAR'; LO, HI, HALF = -52, 78, 80; cd.latitude_min, cd.latitude_max, cd.longitude_min, cd.longitude_max = math.radians(LO), math.radians(HI), math.radians(-HALF), math.radians(HALF); cd.clip_start = .03; sc.render.resolution_x = PX; sc.render.resolution_y = round(PX * (HI - LO) / (2 * HALF)); cam.rotation_euler = (math.pi / 2, 0, 0)
    if MODE == 'sill':
        # пол у порога сверху: ковёр до порога, за ним кошма и земля, на которую падает свет очага
        mt = material('felt', .0); rug(0, -2.62, 1.62, .98, 0, (WINE, GOLD, BLUE, CREAM_), 'rows', .020, mt, 260); rug(.02, -3.72, 1.5, .92, .03, (CREAM_ * .9, RED, INK_, GOLD), 'rows', -.040, mt, 260); rug(0, -1.50, 2.3, 1.5, 0, (CREAM_ * .9, RED, INK_, GOLD), 'rows', .0145, mt, 260)
        gr = bpy.data.objects['ground']; gr.visible_camera = True; cd.type = 'ORTHO'; X0, X1, Y0, Y1 = -1.9, 1.9, -5.9, -1.1; cam.location = ((X0 + X1) / 2, (Y0 + Y1) / 2, .13); cam.rotation_euler = (0, 0, 0); cd.clip_start = .001; cd.ortho_scale = max(X1 - X0, Y1 - Y0); cd.sensor_fit = 'VERTICAL'; sc.render.resolution_x = PX; sc.render.resolution_y = round(PX * (Y1 - Y0) / (X1 - X0))
elif MODE == 'felt':
    rug(0, 0, 2.5, 1.5, 0, (CREAM_ * .9, RED, INK_, GOLD), 'rows', .02, material('felt', .0), 420); o_ = bpy.data.objects[-1]; cd = cam.data; cd.type = 'ORTHO'; cam.location = (0, 0, 2); cam.rotation_euler = (0, 0, 0); cd.ortho_scale = 2.6; cd.sensor_fit = 'HORIZONTAL'; sc.render.resolution_x = PX; sc.render.resolution_y = round(PX * 1.6 / 2.6)
elif MODE == 'near':
    yurt(1., 1.75); ground((.10, .085, .05)); card(sc, -1.6, 1.6, -.12, 2.42, 3.15, 1.45, PX, (0, -6.2))
else:
    yurt(1., 1.75); f = ground((.10, .085, .05)); f.visible_camera = True; f.is_shadow_catcher = True; EYE = (-.9, -9.2, 1.7); card(sc, -4.6, 4.6, -.7, 4.2, 9.2, EYE[2], PX, (EYE[0], EYE[1])); cam.data.lens = 36 * 9.2 / 9.2
sc.cycles.max_bounces = 7; sc.cycles.diffuse_bounces = 6; bg = sc.world.node_tree.nodes['Background']; sun = bpy.data.objects['sun']; sun.data.energy = 0; bg.inputs[0].default_value = (1, 1, 1, 1); lamps = []
for k, p in enumerate(FIRE if MODE in ('in', 'sill') else [(-10.2, -9.0, .8), (-10.0, -8.7, 1.3)]): L = bpy.data.objects.new('f', bpy.data.lights.new('f', 'POINT')); L.data.shadow_soft_size = (.11, .15)[k] if MODE in ('in', 'sill') else .35; L.location = p; sc.collection.objects.link(L); lamps.append(L)
def go(tag, sky, e): bg.inputs[1].default_value = sky; [setattr(l.data, 'energy', x) for l, x in zip(lamps, e)]; sc.render.filepath = f'{SRC}/out/home_{MODE}_{tag}.exr'; bpy.ops.render.render(write_still=True)
E_ = 700. if MODE in ('in', 'sill') else 900.
if 'a' in PASS: go('a', 1., (0, 0))
if 'f' in PASS: go('f', 0., (E_, 0))
if 'g' in PASS: go('g', 0., (0, E_))
if 'm' in PASS: bpy.data.objects['ground'].visible_camera = False; sc.cycles.samples = 16; go('m', 1., (0, 0))
if 'd' in PASS:
    for m in bpy.data.materials:
        if m.use_nodes: nt = m.node_tree; em = nt.nodes.new('ShaderNodeEmission'); cn = nt.nodes.new('ShaderNodeCameraData'); out = [x for x in nt.nodes if x.type == 'OUTPUT_MATERIAL'][0]; nt.links.new(cn.outputs['View Distance'], em.inputs['Strength']); nt.links.new(em.outputs[0], out.inputs['Surface'])
    sc.cycles.samples = 4; sc.cycles.use_denoising = False; sc.render.image_settings.color_depth = '32'; go('d', 0., (0, 0))
