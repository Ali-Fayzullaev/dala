"""Юрты: войлок со складками, верёвки, дверь из старого дерева, грязь у земли.
blender -b --factory-startup -P scripts/real/yurts.py -- <пиксели> <сэмплы>"""
import sys, os; sys.path.insert(0, os.getcwd() + '/scripts/real'); from lab import *
PX, SPP = int(sys.argv[-2]), int(sys.argv[-1])
felt, feltd, linen, wood, woodd = photo('wool_boucle_diff'), photo('polar_fleece_disp'), photo('rough_linen_diff'), photo('weathered_planks_diff'), photo('weathered_planks_disp')
def yurt(name, x0, dist, turn, seed, R=3.05, wall=1.55, rise=1.6):
    """turn: куда смотрит дверь, радианы, 0 к зрителю, плюс вправо."""
    sc = scene(SPP); rng = np.random.default_rng(seed); mat, rope, dark = material('felt', .12), material('rope'), material('w'); C0 = np.array([0, dist, 0.])
    n, m = 620, 1500; th = np.linspace(0, 2 * math.pi, m, endpoint=False); s = np.linspace(0, 1, n); T, S = np.meshgrid(th, s); w = .44
    # профиль: стена чуть бочонком, крутой свод, плоский верх
    q = np.clip((S - w) / (1 - w), 0, 1); wl = np.clip(S / w, 0, 1); rad = np.where(S < w, R * (1 + .025 * np.sin(wl * math.pi)), R * (1 - .80 * q ** 1.12)); z = np.where(S < w, wall * wl, wall + rise * (1 - (1 - q) ** 1.42))
    A = np.stack([np.sin(T), -np.cos(T), z], -1); Q = np.stack([np.sin(T) * rad, -np.cos(T) * rad, z], -1); F = Q.reshape(-1, 3) + seed * 7.3
    roof = np.clip((S - w + .02) / .04, 0, 1)
    # решётка под войлоком проступает ромбами, жерди крыши рёбрами
    lat = np.abs(np.sin(T * 34 + z * 5.5)) ** 14 + np.abs(np.sin(T * 34 - z * 5.5)) ** 14; ribs = np.abs(np.cos(T * 32)) ** 10
    n1 = fbm(F * [1.1, 1.1, .55], 3).reshape(n, m); folds = fbm(np.stack([np.sin(T) * 9, np.cos(T) * 9, z * .55 + seed], -1).reshape(-1, 3), 3).reshape(n, m); fine = fbm(np.stack([np.sin(T) * 26, np.cos(T) * 26, z * 1.6 + seed], -1).reshape(-1, 3), 3).reshape(n, m)
    d = (1 - roof) * (.10 * (folds - .5) * 2 + .05 * (fine - .5) * 2 + .008 * lat) + roof * (.018 * ribs * (1 - q) + .10 * (n1 - .5) + .035 * (fine - .5))
    # провис войлока между верёвками
    ropes_z = [.42, .86, 1.30]
    for k, r in enumerate(ropes_z): zz = r + .03 * np.sin(T * 3 + k * 2 + seed) + .02 * np.sin(T * 11 + k); d -= (1 - roof) * .055 * np.exp(-((z - zz) / .055) ** 2)
    # крыша из двух больших полотен внахлёст, край низко свисает на стену
    seam = np.zeros_like(T)
    for a0 in (.5 + seed, 2.7 + seed, 4.6 + seed): dd = (T - a0 - .35 * (1 - q) + math.pi) % (2 * math.pi) - math.pi; d += roof * .022 / (1 + np.exp(np.clip(-dd / .006, -40, 40))) * (np.abs(dd) < .5); seam = np.maximum(seam, np.exp(-(dd / .012) ** 2) * roof)
    eave = w - .055 + .018 * np.sin(T * 5 + seed) + .012 * np.sin(T * 13); over = 1 / (1 + np.exp(-(S - eave) / .0022)); d += .035 * over * (1 - roof * .6)
    # подол стен собран складками у земли
    d += .06 * np.exp(-z / .16) * (fine - .35) * 2
    P = Q + np.stack([np.sin(T) * d, -np.cos(T) * d, .35 * d * roof], -1); P[..., 2] = np.where(S < .004, -.1, P[..., 2])
    # дверь
    dth = (T - turn + math.pi) % (2 * math.pi) - math.pi; hole = (np.abs(dth) < .145) & (z < 1.40)
    u, v = T * R / .9, z / .9 + S * .6; base = np.array([.50, .455, .375]); tx = tap(felt, u.ravel(), v.ravel()).mean(1).reshape(n, m); tx = tx / tx.mean(); c = base[None, None] * (.78 + .22 * tx)[..., None]
    stain = np.clip(fbm(np.stack([np.sin(T) * 5, np.cos(T) * 5, z * .7 + seed * 3], -1).reshape(-1, 3)).reshape(n, m) * 1.9 - .75, 0, 1); c = c * (1 - .42 * stain[..., None] * np.array([.8, 1, 1.25]))
    dirt = np.clip(1.15 - z / (.24 + .38 * fbm(np.stack([np.sin(T) * 6, np.cos(T) * 6, z * 0 + seed], -1).reshape(-1, 3)).reshape(n, m)), 0, 1)[..., None]; c = c * (1 - .88 * dirt) + np.array([.115, .085, .050]) * .88 * dirt
    soot = np.exp(-(1 - q) / .16)[..., None] * roof[..., None]; c = c * (1 - .62 * soot); c *= (1 - .45 * seam[..., None]); c *= 1 - .5 * np.exp(-((S - eave) / .006) ** 2)[..., None]
    pan = 1 + .10 * np.sign(np.sin(T * 1.5 + seed)) * (1 - roof); c = c * pan[..., None]; c = np.where(hole[..., None], .012, c); P = np.where(hole[..., None], P * [.93, .93, 1], P); grid(P + C0, np.clip(c, .004, .8), mat, True)
    # верёвки: поясом по стене и сеткой по крыше
    paths, rr, cc = [], [], []; RC = np.array([.17, .125, .075]); RC2 = np.array([.055, .04, .03])
    def on(t, zz=None, qq=None):
        if zz is not None: r = R * (1 + .025 * math.sin(zz / wall * math.pi)) + .02; return [math.sin(t) * r, -math.cos(t) * r, zz]
        r = R * (1 - .80 * qq ** 1.12) + .06; return [math.sin(t) * r, -math.cos(t) * r, wall + rise * (1 - (1 - qq) ** 1.42) + .045]
    for k, r in enumerate(ropes_z):
        for o in (0, .028): t = np.linspace(turn + .17, turn + 2 * math.pi - .17, 260); paths.append(np.array([on(a, r + o + .03 * math.sin(a * 3 + k * 2 + seed) + .02 * math.sin(a * 11 + k)) for a in t]) + C0); rr.append(.011); cc.append(RC2 if k == 1 else RC)
    for k in range(14):
        a = k / 14 * 2 * math.pi + seed; dr = (.62 if k % 2 else -.62) + rng.uniform(-.1, .1); t = np.linspace(0, 1, 60); paths.append(np.array([on(a + dr * i, qq=.93 * (1 - i)) for i in t] + [on(a + dr + .0, zz=max(1.5 - .22 * j, .3)) for j in range(1, 6)]) + C0); rr.append(.012); cc.append(RC2 if k % 3 else RC)
    strands(paths, rr, cc, rope)
    # дымовой круг: обод и крестовина под откинутой кошмой
    zt = wall + rise - .02; ring = [np.array([[math.sin(a) * r, -math.cos(a) * r, zt + h] for a in np.linspace(0, 6.4, 60)]) + C0 for r, h in ((.62, .03), (.60, .09))]
    for k in range(6): a = turn + k * math.pi / 6; ring.append(np.array([[math.sin(a) * i, -math.cos(a) * i, zt + .08 + .20 * (1 - (i / .6) ** 2)] for i in np.linspace(-.6, .6, 20)]) + C0)
    strands(ring, [.035, .03] + [.018] * 6, [np.array([.10, .055, .03])] * 8, dark)
    k1 = 70; gx, gy = np.meshgrid(np.linspace(-.75, .15, k1), np.linspace(-.72, .72, k1)); gz = zt + .13 + .17 * np.clip(1 - (gx ** 2 + gy ** 2) / .5, 0, 1) + .05 * fbm(np.stack([gx * 5, gy * 5, gx * 0 + seed], -1).reshape(-1, 3)).reshape(k1, k1) - .25 * np.clip(np.hypot(gx, gy) - .6, 0, 1); grid(np.stack([gx, gy, gz], -1) + C0, np.tile(base * .52, (k1, k1, 1)), mat)
    # дверь и рама
    ux, uy = np.array([math.cos(turn), math.sin(turn), 0]), np.array([math.sin(turn), -math.cos(turn), 0]); up = np.array([0, 0, 1.])
    def plank(cx, w_, z0, z1, off, depth, tone, uvx):
        a, b = 40, 120; X, Y = np.meshgrid(np.linspace(-w_ / 2, w_ / 2, a), np.linspace(z0, z1, b)); h = tap(woodd, (X.ravel() + uvx) / 1.1, Y.ravel() / 1.1)[:, 0].reshape(b, a); edge = np.minimum(1, np.minimum(np.arange(a), np.arange(a)[::-1]) / 2.)[None]; O = off + depth * edge + .012 * (h - .5)
        P = X[..., None] * ux + cx * ux + Y[..., None] * up + O[..., None] * uy; col = tap(wood, (X.ravel() + uvx) / 1.1, Y.ravel() / 1.1).reshape(b, a, 3) * tone * (.5 + .5 * np.clip(Y / .35, 0, 1))[..., None]; grid(P + C0, col, dark)
    ro = R + .02; TN = np.array([.75, .52, .38]); plank(-.40, .10, 0, 1.46, ro, .10, TN, 0.1); plank(.40, .10, 0, 1.46, ro, .10, TN, .5); plank(0, .94, 1.40, 1.56, ro + .01, .11, TN, .8); plank(-.18, .35, .05, 1.40, ro - .03, .03, TN * [1.05, .8, .7], .2); plank(.18, .35, .05, 1.40, ro - .03, .03, TN * [1.05, .8, .7], .65); plank(0, .9, -.02, .09, ro + .03, .12, TN * .7, .3)
    # войлочная занавесь скручена над дверью
    roll = [np.array([ux * i + up * (1.62 + .012 * math.sin(i * 9)) + uy * (ro + .06) for i in np.linspace(-.52, .52, 24)]) + C0]; strands(roll, [.075], [base * .75], rope)
    ground((.10, .085, .042)); card(sc, x0 - 3.9, x0 + 3.9, -.35, 3.85, dist, 1.4, PX, (0, 0))
    # предмет стоит в стороне от оси взгляда: сдвигаем всё к месту
    for o in sc.objects:
        if o.type in ('MESH', 'CURVES') and o.name != 'ground': o.location.x += x0
    shoot(sc, name)
yurt('yurt1', 20., 53., -.42, 1); yurt('yurt2', 30., 62., .5, 4)
