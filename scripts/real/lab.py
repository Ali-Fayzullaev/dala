"""Общее для рендеров Blender: шум, фототекстуры, сетка с цветом вершин, свет, камера карточки."""
import bpy, math, os, numpy as np
ROOT = os.getcwd().replace('\\', '/'); SRC = ROOT + '/assets-src'
_L = np.random.default_rng(3).random((64, 64, 64)).astype(np.float32)
def vn3(P):
    i = np.floor(P).astype(np.int64); f = (P - i).astype(np.float32); f = f * f * (3 - 2 * f); x, y, z = [i[:, k] & 63 for k in range(3)]; X, Y, Z = (x + 1) & 63, (y + 1) & 63, (z + 1) & 63
    a = lambda u, v, w: _L[u, v, w]; fx, fy, fz = f.T
    return ((a(x, y, z) * (1 - fx) + a(X, y, z) * fx) * (1 - fy) + (a(x, Y, z) * (1 - fx) + a(X, Y, z) * fx) * fy) * (1 - fz) + ((a(x, y, Z) * (1 - fx) + a(X, y, Z) * fx) * (1 - fy) + (a(x, Y, Z) * (1 - fx) + a(X, Y, Z) * fx) * fy) * fz
def fbm(P, o=4):
    s, a, t = 0, .5, 0
    for k in range(o): s = s + a * vn3(P * 2.03 ** k + k * 7.7); t += a; a *= .5
    return s / t
def photo(name):
    im = bpy.data.images.load(f'{SRC}/tex/{name}.jpg'); w, h = im.size; a = np.empty(w * h * 4, np.float32); im.pixels.foreach_get(a); a = a.reshape(h, w, 4)[..., :3].copy()
    return np.where(a <= .04045, a / 12.92, ((a + .055) / 1.055) ** 2.4).astype(np.float32) if name.endswith('diff') else a
def tap(t, u, v):
    h, w = t.shape[:2]; x, y = (u % 1) * w - .5, (v % 1) * h - .5; i, j = np.floor(x).astype(int), np.floor(y).astype(int); a, b = (x - i)[:, None], (y - j)[:, None]
    g = lambda q, r: t[r % h, q % w]
    return (g(i, j) * (1 - a) + g(i + 1, j) * a) * (1 - b) + (g(i, j + 1) * (1 - a) + g(i + 1, j + 1) * a) * b
def box(t, P, N, size):
    w = np.abs(N) ** 4; w = w / w.sum(1, keepdims=True); q = P / size
    return tap(t, q[:, 1], q[:, 2]) * w[:, :1] + tap(t, q[:, 0] + .37, q[:, 2]) * w[:, 1:2] + tap(t, q[:, 0], q[:, 1] + .61) * w[:, 2:]
def scene(spp):
    bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; sc.render.engine = 'CYCLES'; p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'OPTIX'; p.get_devices()
    for d in p.devices: d.use = d.type != 'CPU'
    cy = sc.cycles; cy.device = 'GPU'; cy.samples = spp; cy.use_denoising = True; cy.max_bounces = 5
    sc.render.film_transparent = True; sc.view_settings.view_transform = 'Raw'; im = sc.render.image_settings; im.file_format = 'OPEN_EXR'; im.color_depth = '16'; im.color_mode = 'RGBA'
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; s = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); sc.collection.objects.link(s); s.data.angle = math.radians(1)
    c = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(c); sc.camera = c; c.rotation_euler = (math.pi / 2, 0, 0); c.data.clip_end = 5000
    return sc
def material(name='v', translucent=0., rough=.9):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear(); n = nt.nodes.new; o, a, d, t, x = n('ShaderNodeOutputMaterial'), n('ShaderNodeAttribute'), n('ShaderNodeBsdfDiffuse'), n('ShaderNodeBsdfTranslucent'), n('ShaderNodeMixShader')
    a.attribute_name = 'c'; x.inputs[0].default_value = translucent; d.inputs['Roughness'].default_value = rough
    for s in (d, t): nt.links.new(a.outputs['Color'], s.inputs['Color'])
    nt.links.new(d.outputs[0], x.inputs[1]); nt.links.new(t.outputs[0], x.inputs[2]); nt.links.new(x.outputs[0], o.inputs['Surface']); return m
def paint(me, col):
    a = me.color_attributes.new('c', 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', np.concatenate([col, np.ones((len(col), 1))], 1).astype(np.float32).ravel())
def grid(P, col, mat, wrap=False, name='g'):
    """P (n, m, 3): сетка в предмет сцены."""
    n, m = P.shape[:2]; me = bpy.data.meshes.new(name); me.vertices.add(n * m); me.vertices.foreach_set('co', P.astype(np.float32).ravel())
    k = m if wrap else m - 1; a = np.arange(n - 1)[:, None] * m; j = np.arange(k)[None]; F = np.stack([a + j, a + (j + 1) % m, a + m + (j + 1) % m, a + m + j], -1).reshape(-1, 4).astype(np.int32)
    me.loops.add(F.size); me.loops.foreach_set('vertex_index', F.ravel()); me.polygons.add(len(F)); me.polygons.foreach_set('loop_start', np.arange(0, F.size, 4, dtype=np.int32)); me.polygons.foreach_set('loop_total', np.full(len(F), 4, np.int32)); me.polygons.foreach_set('use_smooth', np.ones(len(F), bool))
    paint(me, col.reshape(-1, 3)); me.update(); me.materials.append(mat); o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); return o
def strands(paths, radius, cols, mat):
    h = bpy.data.hair_curves.new('s'); h.add_curves([len(p) for p in paths]); h.attributes['position'].data.foreach_set('vector', np.concatenate(paths).astype(np.float32).ravel())
    r = h.attributes.get('radius') or h.attributes.new('radius', 'FLOAT', 'POINT'); r.data.foreach_set('value', np.concatenate([np.full(len(p), q) for p, q in zip(paths, radius)]).astype(np.float32))
    c = h.attributes.new('c', 'FLOAT_COLOR', 'POINT'); c.data.foreach_set('color', np.concatenate([np.tile([*k, 1], (len(p), 1)) for p, k in zip(paths, cols)]).astype(np.float32).ravel()); h.materials.append(mat); o = bpy.data.objects.new('s', h); bpy.context.scene.collection.objects.link(o); return o
def ground(col=(.09, .075, .035), z=0., mat=None):
    m = mat or material('ground'); s = 900.; o = grid(np.array([[[-s, -s, z], [s, -s, z]], [[-s, s, z], [s, s, z]]]), np.tile(np.array(col), (4, 1)), m, name='ground'); o.visible_camera = False; return o
def card(sc, x0, x1, y0, y1, dist, eye, px, campos=(0, 0)):
    """Камера стоит на тропе и снимает ровно прямоугольник карточки: x вправо, y вверх, плоскость на расстоянии dist."""
    c = sc.camera; w, h = x1 - x0, y1 - y0; sc.render.resolution_x = px; sc.render.resolution_y = round(px * h / w); c.location = (campos[0], campos[1], eye); d = c.data; d.sensor_fit = 'HORIZONTAL'; d.sensor_width = 36; d.lens = 36 * dist / w; d.shift_x = ((x0 + x1) / 2 - campos[0]) / w; d.shift_y = ((y0 + y1) / 2 - eye) / w
def shoot(sc, path, sun_el=6., sun_az=-13., passes='as'):
    bg = sc.world.node_tree.nodes['Background']; s = bpy.data.objects['sun']; s.rotation_euler = (math.radians(90 - sun_el), 0, math.radians(180 - sun_az))
    for t in passes: bg.inputs[0].default_value = (1, 1, 1, 1); bg.inputs[1].default_value = float(t == 'a'); s.data.energy = math.pi * (t == 's'); sc.render.filepath = f'{SRC}/out/{path}_{t}.exr'; bpy.ops.render.render(write_still=True)
