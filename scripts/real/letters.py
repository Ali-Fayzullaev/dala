"""Буквы DALA: каменные глыбы высотой 28 м. blender -b --factory-startup -P scripts/real/letters.py -- <пиксели> <сэмплы>"""
import sys, os; sys.path.insert(0, os.getcwd() + '/scripts/real'); from lab import *
PX, SPP = int(sys.argv[-2]), int(sys.argv[-1]); sc = scene(SPP); HT = 28.; Z = 160.; CX = 34.
def D(w, s, t):
    def arc(x0, x1, y0, y1):
        cy, ry = (y0 + y1) / 2, (y1 - y0) / 2; mx = max(x0, x1 - ry * 1.05); a = np.linspace(-math.pi / 2, math.pi / 2, 28); return [(x0, y1), (x0, y0)] + [(mx + (x1 - mx) * math.cos(q), cy + ry * math.sin(q)) for q in a]
    return [arc(0, w, 0, 1), arc(s, w - s, t, 1 - t)]
def Aa(w, s, bar, by, flat):
    c, f = w / 2, flat / 2; e = lambda y: (c - f) * y; k = c - f - s + s * .42; n = lambda y: s + k * y; y0, y1 = by, by + bar; ty = min(.97, (c - s) / k)
    return [[(0, 0), (s, 0), (n(y0), y0), (w - n(y0), y0), (w - s, 0), (w, 0), (w - e(1), 1), (e(1), 1)], [(n(y1), y1), (c, ty), (w - n(y1), y1)]]
L = lambda w, s, t: [[(0, 0), (w, 0), (w, t), (s, t), (s, 1), (0, 1)]]
G = [(D(.6, .165, .14), .6), (Aa(.68, .18, .12, .24, .19), .68), (L(.5, .165, .17), .5), (Aa(.68, .18, .12, .24, .19), .68)]; GAP = [.17, .17, .09, 0]; total = sum(g[1] for g in G) + sum(GAP)
diff, disp = photo('rock_face_03_diff'), photo('rock_face_03_disp'); mat = material('stone'); rng = np.random.default_rng(5)
x = CX - total * HT / 2; feet = []
for i, (loops, w) in enumerate(G):
    cu = bpy.data.curves.new('l', 'CURVE'); cu.dimensions = '2D'; cu.fill_mode = 'BOTH'; cu.extrude = .085 * HT
    for lp in loops:
        sp = cu.splines.new('POLY'); sp.points.add(len(lp) - 1); sp.use_cyclic_u = True
        for p, q in zip(sp.points, lp): p.co = (q[0] * HT, q[1] * (HT + 2) - 2, 0, 1)
    o = bpy.data.objects.new('l', cu); sc.collection.objects.link(o); bpy.context.view_layer.objects.active = o; o.select_set(True)
    m = o.modifiers.new('r', 'REMESH'); m.mode = 'VOXEL'; m.voxel_size = .13; k = o.modifiers.new('k', 'SMOOTH'); k.iterations = 14; k.factor = .5
    me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); bpy.data.objects.remove(o)
    n = len(me.vertices); P = np.empty(n * 3, np.float32); me.vertices.foreach_get('co', P); N = np.empty(n * 3, np.float32); me.vertices.foreach_get('normal', N); P, N = P.reshape(-1, 3)[:, [0, 2, 1]] * [1, -1, 1], N.reshape(-1, 3)[:, [0, 2, 1]] * [1, -1, 1]
    # каждая глыба чуть просела и повёрнута по-своему
    a = [.012, -.018, .022, -.01][i]; P = P @ np.array([[math.cos(a), 0, math.sin(a)], [0, 1, 0], [-math.sin(a), 0, math.cos(a)]]); S = P + [i * 41., 0, 0]
    big = fbm(S / 7.) - .5; mid = 1 - np.abs(2 * fbm(S / 3.1 + 9, 3) - 1); tex = box(disp, S, N, 9.)[:, 0]
    d = 1.5 * big - .55 * np.clip(mid - .72, 0, 1) * 3 + .75 * (tex - .5) + .12 * (fbm(S / .8, 2) - .5)
    # трещины: глыбы сложены из пластов, швы неровные
    for y in np.sort(rng.uniform(3, HT - 2, 4)):
        s = P[:, 2] - y - 1.6 * (fbm(S / 5. + y, 3) - .5) * 2 - .12 * (P[:, 0] - w * HT / 2) * rng.uniform(-1, 1); d -= .55 * np.exp(-(s / .16) ** 2) * (.4 + .9 * vn3(S / 3 + y)); d += .22 * np.tanh(s / .8) * (vn3(np.full((1, 3), y * 3.3))[0] - .5)
    chip = np.clip(fbm(S / 2.6 + 50, 3) - .60, 0, 1) * 5; d -= chip * .7
    P = P + N * d[:, None]; me.vertices.foreach_set('co', (P + [x, Z, 0]).astype(np.float32).ravel()); c = box(diff, S, N, 9.) * 1.0
    g = c.mean(1, keepdims=True); c = c * .55 + g * .45; tone = .62 + .75 * fbm(S / 11 + 3)[:, None]; c = c * tone * [1.02, 1., .95]
    # подтёки сверху, лишайник, земля у подножия
    streak = np.clip(fbm(S * [1 / 1.1, 1 / 1.1, 1 / 14.]) * 1.7 - .72, 0, 1)[:, None]; c = c * (1 - .5 * streak); lich = np.clip(fbm(S / 1.7 + 80) - .58, 0, 1)[:, None] * 5; c = c * (1 - lich * .5) + np.array([.17, .155, .085]) * lich * .5
    low = np.clip(1 - P[:, 2:] / 3.2 + (fbm(S / 1.5)[:, None] - .5), 0, 1); c = c * (1 - low * .6) + np.array([.075, .058, .032]) * low * .6; paint(me, np.clip(c, .015, .6)); me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), bool)); me.materials.append(mat); me.update(); q = bpy.data.objects.new('L', me); sc.collection.objects.link(q)
    foot = P[(P[:, 2] < 1.2) & (P[:, 2] > -.5)]; feet.append(foot + [x, Z, 0]); x += (w + GAP[i]) * HT
# осыпь у подножия: обломки той же породы и насыпь
import itertools
def boulder(c, r, seed):
    a, b = np.linspace(0, math.pi, 26), np.linspace(0, 2 * math.pi, 40, endpoint=False); T, F = np.meshgrid(a, b, indexing='ij'); U = np.stack([np.sin(T) * np.cos(F), np.sin(T) * np.sin(F), np.cos(T)], -1).reshape(-1, 3); q = 1 + 1.0 * (fbm(U * 1.4 + seed) - .5) + .35 * (fbm(U * 4 + seed, 3) - .5); P = U * q[:, None] * r * rng.uniform(.7, 1.2, 3) * [1, 1, .72]; col = box(diff, P + seed * 3, U, 5.); col = (col * .6 + col.mean(1, keepdims=True) * .4) * .8; grid((P + c).reshape(26, 40, 3), col, mat, True)
F = np.concatenate(feet)
for k in range(90): p = F[rng.integers(len(F))]; r = .25 + 1.5 * rng.random() ** 4; boulder(p + [rng.normal(0, 2.2), rng.normal(-1.5, 2.), -.1 - p[2] + r * .1], r, k * 5.1)
ground(); eye = 1.2
card(sc, CX - 44, CX + 44, -1.5, 31.5, Z - 5, eye, PX, (0, 5)); shoot(sc, 'letters'); print('готово', len(F))
