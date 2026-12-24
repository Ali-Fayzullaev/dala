"""Трава: каждый стебель и волосок метёлки отдельная кривая, рендер в Cycles.
blender -b --factory-startup -P scripts/real/grass.py -- <сэмплы> <номера через запятую или all>"""
import bpy, sys, math, os, numpy as np
SPP, WHICH = int(sys.argv[-2]), sys.argv[-1]
OUT = os.getcwd().replace('\\', '/') + '/assets-src/out/grass'; os.makedirs(OUT, exist_ok=True)
rng = np.random.default_rng(1)
U = lambda a, b, n=None: rng.uniform(a, b, n)
STRAW, OLIVE, GREEN, RUST, PLUME = map(np.array, [(.40, .30, .135), (.150, .150, .050), (.085, .115, .036), (.24, .125, .055), (.80, .73, .58)])

class Bag:
    """Копилка кривых: точки, радиусы, цвет."""
    def __init__(s): s.p, s.r, s.c, s.n = [], [], [], []
    def add(s, P, r0, r1, col, col2=None):
        k = len(P); t = np.linspace(0, 1, k); s.p.append(P); s.r.append(r0 + (r1 - r0) * t ** 1.4); c2 = col if col2 is None else col2
        s.c.append(col[None] * (1 - t[:, None]) + c2[None] * t[:, None]); s.n.append(k)

def path(base, h, lean, side, k=12, droop=.0, kink=None):
    """Стебель: наклон lean (x, y), дуга, при желании излом."""
    t = np.linspace(0, 1, k); L = math.hypot(*lean); b = t ** 1.8
    P = np.stack([base[0] + lean[0] * h * b + side * np.sin(t * 7 + side * 99) * .012 * t, base[1] + lean[1] * h * b, base[2] + h * (t - .42 * min(L, 1.3) * L * b * t) - droop * h * t ** 4], -1)
    if kink:
        q = int(kink * (k - 1)); d = P[q] - P[q - 1]; d /= np.linalg.norm(d) + 1e-9; ang = U(1.3, 2.5); dirx = 1 if U(0, 1) > .35 else -1
        for i in range(q + 1, k): P[i] = P[q] + np.array([dirx * math.sin(ang), U(-.02, .02), math.cos(ang)]) * (h / k) * (i - q)
    P[:, 2] = np.maximum(P[:, 2], .004); return P

def leaves(b, x0, w, n, hmin, hmax, lean=.35, dead=.35, wind=.25, thick=1.):
    for _ in range(n):
        a = U(0, 6.283); r = w * math.sqrt(U(0, 1)); base = (x0 + math.cos(a) * r, math.sin(a) * r * .7, 0)
        h = U(hmin, hmax) * (1 - .35 * (r / w) ** 2); out = lean * (.35 + r / w)
        ln = (math.cos(a) * out * U(.3, 1.6) + wind * U(.4, 1.5), math.sin(a) * out * U(.3, 1.4))
        d = U(0, 1) < dead; base_c = (STRAW if d else OLIVE * U(0, 1) + GREEN * U(.3, 1)) * U(.6, 1.25); tip = STRAW * U(.7, 1.1) if U(0, 1) < .7 else base_c
        kink = U(.3, .8) if d and U(0, 1) < .3 else None
        b.add(path(base, h, ln, U(-1, 1), 11, U(0, .25), kink), .00085 * thick * U(.7, 1.5), .00012, base_c * .8, tip)

def plume(b, P0, d0, L, wind, flat):
    """Ость ковыля: длинное перо с шелковистыми волосками, ложится по ветру."""
    k = 22; t = np.linspace(0, 1, k); ph = U(0, 6)
    x = P0[0] + d0[0] * L * t * .45 + wind * L * t ** 1.35 * .82; z = P0[2] + d0[2] * L * t * (1 - t * flat) * .75 + np.sin(t * 5 + ph) * .012 * t - .16 * L * t ** 3 * flat; y = P0[1] + d0[1] * L * t * .5 + np.cos(t * 4 + ph) * .01 * t
    P = np.stack([x, y, z], -1); b.add(P, .00042, .00012, STRAW * 1.1, PLUME)
    T = np.gradient(P, axis=0); T /= np.linalg.norm(T, axis=1)[:, None]; m = int(L * 1500)
    for _ in range(m):
        s = U(.10, 1) ** .85; q = s * (k - 1); i = min(int(q), k - 2); c = P[i] * (1 - q + i) + P[i + 1] * (q - i); tt = T[i]
        a = U(0, 6.283); nrm = np.cross(tt, [0, 1, 0]); nrm /= np.linalg.norm(nrm) + 1e-9; bi = np.cross(tt, nrm); o = nrm * math.cos(a) + bi * math.sin(a)
        l = U(.006, .0125) * (1 - .55 * s) * min(1, (s - .05) * 6); e = c + (tt * .85 + o * .62) * l * 1.35
        b.add(np.stack([c, (c + e) / 2 + tt * l * .1, e]),   .00008, .00003, PLUME * U(.85, 1.1))

def stipa(b, x0, w, culms, h0, h1, wind, awns=(5, 10)):
    for _ in range(culms):
        a = U(0, 6.283); r = w * math.sqrt(U(0, 1)); base = (x0 + math.cos(a) * r, math.sin(a) * r * .7, 0); h = U(h0, h1)
        ln = (math.cos(a) * .16 * U(.2, 1.5) + wind * U(.14, .42), math.sin(a) * .22); P = path(base, h, ln, U(-1, 1), 14)
        col = (OLIVE * .6 + STRAW * .5) * U(.7, 1.15); b.add(P, .0008, .0005, col * .8, col * 1.2)
        d = P[-1] - P[-2]; d /= np.linalg.norm(d)
        for _ in range(rng.integers(*awns)): plume(b, P[-1] - d * U(0, .07), d + np.array([U(-.12, .12), U(-.3, .3), U(-.22, .3)]), U(.17, .30), wind * U(.55, 1.15), U(.35, 1.05))

def dry(b, x0, w, n, h0, h1, wind):
    """Прошлогодние стебли с колосками, часть сломана."""
    for _ in range(n):
        base = (x0 + U(-w, w), U(-w, w) * .5, 0); h = U(h0, h1); kink = U(.35, .85) if U(0, 1) < .38 else None
        P = path(base, h, (U(-.25, .3) + wind * .4, U(-.2, .2)), U(-1, 1), 40, 0, kink); col = (STRAW if U(0, 1) < .75 else RUST) * U(.7, 1.2); b.add(P, .0010, .0004, col * .75, col)
        dense = U(.5, 1)
        for i in range(int(40 * U(.55, .72)), 40):
            for _ in range(int(5 * dense) + 1):
                c = P[i] + U(-.002, .002, 3); d = P[i] - P[i - 1]; d /= np.linalg.norm(d) + 1e-9; v = d * U(.6, 1.2) + U(-.42, .42, 3); e = c + v * U(.006, .018) * (1.25 - i / 60)
                b.add(np.stack([c, (c + e) / 2, e]), .0008, .0002, col * U(.8, 1.3)); 
                if U(0, 1) < .3: b.add(np.stack([e, e + v * .006, e + v * .014]), .00012, .00005, col * 1.4)

def herb(b, x0, h, n, col):
    """Полынь: ветвистый серебристый кустик."""
    for _ in range(n):
        P = path((x0 + U(-.05, .05), U(-.04, .04), 0), h * U(.55, 1), (U(-.5, .6), U(-.4, .4)), U(-1, 1), 12); b.add(P, .0012, .0005, RUST * .7, col)
        for i in range(2, 12):
            for _ in range(5):
                a = U(0, 6.283); L = U(.02, .07) * (1.2 - i / 14); d = np.array([math.cos(a), math.sin(a) * .8, U(.3, 1.1)]); e = P[i] + d * L; b.add(np.stack([P[i], (P[i] + e) / 2 + [0, 0, .004], e]), .0006, .0003, col * .9, col)
                for _ in range(7):
                    c = P[i] + (e - P[i]) * U(.25, 1); f = c + (d * .5 + U(-.8, .8, 3)) * U(.006, .015); b.add(np.stack([c, (c + f) / 2, f]), .0011, .0004, col * U(.75, 1.25))
SAGE = np.array((.24, .25, .18))
def meadow(b, half, seedy=1.):
    for x in np.arange(-half, half, .16):
        leaves(b, x + U(-.05, .05), .11, 60, .16, .46, wind=.3, dead=.45, thick=1.5)
        if U(0, 1) < .55 * seedy: stipa(b, x, .06, rng.integers(2, 6), .42, .72, 1, (4, 7))
        if U(0, 1) < .3: dry(b, x, .08, 5, .4, .75, .5)

# имя, ширина кадра в метрах, рецепт
def r(*f): return f
TILES = [
    (1.0, lambda b: (leaves(b, -.16, .07, 260, .20, .50), stipa(b, -.16, .05, 13, .42, .66, 1))),
    (1.0, lambda b: (leaves(b, -.14, .08, 300, .18, .46), stipa(b, -.14, .06, 18, .40, .70, 1.1), dry(b, -.1, .1, 4, .4, .7, .5))),
    (1.0, lambda b: (leaves(b, -.18, .06, 220, .22, .52), stipa(b, -.18, .05, 10, .48, .74, .85), stipa(b, .02, .03, 3, .35, .5, 1))),
    (1.0, lambda b: (leaves(b, -.12, .09, 260, .15, .42), stipa(b, -.12, .07, 15, .36, .62, 1.25))),
    (1.0, lambda b: (leaves(b, -.1, .05, 110, .16, .40), stipa(b, -.1, .04, 4, .5, .76, .9))),
    (1.0, lambda b: (leaves(b, 0, .12, 120, .12, .34), stipa(b, -.2, .1, 6, .34, .6, 1.1, (3, 6)), dry(b, .1, .15, 5, .3, .6, .5))),
    (.8, lambda b: leaves(b, -.03, .08, 420, .22, .56, dead=.3)),
    (.8, lambda b: (leaves(b, -.02, .10, 380, .16, .48, dead=.55), dry(b, 0, .1, 5, .35, .6, .4))),
    (.8, lambda b: leaves(b, -.04, .07, 340, .20, .60, lean=.55, dead=.2)),
    (.8, lambda b: (leaves(b, 0, .2, 420, .08, .30, dead=.45), herb(b, .15, .22, 4, SAGE))),
    (1.0, lambda b: (dry(b, 0, .16, 26, .4, .86, .4), leaves(b, 0, .14, 180, .12, .36, dead=.7))),
    (1.0, lambda b: (dry(b, 0, .25, 18, .3, .74, .6), leaves(b, .05, .2, 200, .10, .30, dead=.6), stipa(b, -.1, .1, 3, .4, .6, 1))),
    (.8, lambda b: (herb(b, 0, .42, 13, SAGE), leaves(b, .1, .2, 120, .08, .26, dead=.5))),
    (.8, lambda b: leaves(b, 0, .36, 620, .05, .22, lean=.5, dead=.5, thick=1.1)),
    (3.0, lambda b: meadow(b, 1.32)),
    (3.0, lambda b: (meadow(b, 1.32, 1.7),)),
]
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
mt = bpy.data.materials.new('m'); mt.use_nodes = True; nt = mt.node_tree; nt.nodes.clear(); N = nt.nodes.new
o, mix, di, tr, at, add, gl = N('ShaderNodeOutputMaterial'), N('ShaderNodeMixShader'), N('ShaderNodeBsdfDiffuse'), N('ShaderNodeBsdfTranslucent'), N('ShaderNodeAttribute'), N('ShaderNodeMixShader'), N('ShaderNodeBsdfGlossy')
at.attribute_name = 'c'; mix.inputs[0].default_value = .58; add.inputs[0].default_value = .05; gl.inputs['Roughness'].default_value = .35
for s in (di, tr): nt.links.new(at.outputs['Color'], s.inputs['Color'])
nt.links.new(di.outputs[0], mix.inputs[1]); nt.links.new(tr.outputs[0], mix.inputs[2]); nt.links.new(mix.outputs[0], add.inputs[1]); nt.links.new(gl.outputs[0], add.inputs[2]); nt.links.new(add.outputs[0], o.inputs['Surface'])
gm = bpy.data.materials.new('g'); gm.use_nodes = True; gm.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.07, .055, .03, 1)
me = bpy.data.meshes.new('g'); me.from_pydata([(-9, -9, 0), (9, -9, 0), (9, 9, 0), (-9, 9, 0)], [], [(0, 1, 2, 3)]); me.materials.append(gm); g = bpy.data.objects.new('g', me); sc.collection.objects.link(g); g.visible_camera = False
cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); sc.collection.objects.link(cam); sc.camera = cam; cam.data.type = 'ORTHO'
su = bpy.data.objects.new('s', bpy.data.lights.new('s', 'SUN')); sc.collection.objects.link(su); su.data.angle = math.radians(1.2); su.rotation_euler = (math.radians(82), 0, math.radians(180 + 14))
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; bg = w.node_tree.nodes['Background']
sc.render.engine = 'CYCLES'; p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'OPTIX'; p.get_devices()
for d in p.devices: d.use = d.type != 'CPU'
cy = sc.cycles; cy.device = 'GPU'; cy.samples = SPP; cy.use_denoising = False; cy.max_bounces = 6; cy.transparent_max_bounces = 4; cy.pixel_filter_type = 'BLACKMAN_HARRIS'
sc.render.film_transparent = True; sc.view_settings.view_transform = 'Raw'; im = sc.render.image_settings; im.file_format = 'OPEN_EXR'; im.color_depth = '16'; im.color_mode = 'RGBA'
for i, (wid, make) in enumerate(TILES):
    if WHICH != 'all' and str(i) not in WHICH.split(','): continue
    rng = np.random.default_rng(100 + i); b = Bag(); make(b)
    hc = bpy.data.hair_curves.new('h'); hc.add_curves([int(x) for x in b.n])
    hc.attributes['position'].data.foreach_set('vector', np.concatenate(b.p).astype(np.float32).ravel())
    ra = hc.attributes.get('radius') or hc.attributes.new('radius', 'FLOAT', 'POINT'); ra.data.foreach_set('value', np.concatenate(b.r).astype(np.float32))
    c = np.concatenate(b.c); ca = hc.attributes.new('c', 'FLOAT_COLOR', 'POINT'); ca.data.foreach_set('color', np.concatenate([c, np.ones((len(c), 1))], 1).astype(np.float32).ravel()); hc.materials.append(mt)
    ob = bpy.data.objects.new('h', hc); sc.collection.objects.link(ob)
    hgt = 1.5 if wid > 2 else wid; sc.render.resolution_x = 1536 if wid > 2 else 1024; sc.render.resolution_y = 768 if wid > 2 else 1024
    cam.data.ortho_scale = wid; cam.location = (0, -8, hgt / 2 - .015); cam.rotation_euler = (math.pi / 2, 0, 0)
    for tag, sky, sun in (('a', 1, 0), ('s', 0, 1)):
        bg.inputs[0].default_value = (1, 1, 1, 1); bg.inputs[1].default_value = sky; su.data.energy = sun * math.pi; sc.render.filepath = f'{OUT}/{i:02d}{tag}.exr'; bpy.ops.render.render(write_still=True)
    print('плитка', i, 'кривых', len(b.n), flush=True); bpy.data.objects.remove(ob); bpy.data.hair_curves.remove(hc)
