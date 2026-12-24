# Готовит животное: склеить, сгладить, покрасить, добавить гриву, снять кадры движений и сжать.
# blender --background --python scripts/blender/animals.py -- имя вход.glb выход.vat [превью.png]
# Формат .vat: gzip( длина шапки u32, шапка JSON, индексы u16, цвет u8x4, по кадрам: xyz i16 и нормаль i8x2, разности с прошлым кадром )
import bpy, sys, json, math, gzip, struct
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

name, src, out = sys.argv[sys.argv.index('--') + 1:][:3]
# клип: имя в файле, сколько кадров оставить
CLIPS = {
    'horse': {'walk': ('Walk', 12), 'gallop': ('Gallop', 12), 'eat': ('Eating', 16), 'idle': ('Idle', 6), 'rest': ('Idle_Headlow', 6)},
    'cow': {'eat': ('Eating', 18), 'idle': ('Idle', 8)},
    'hare': {'idle': ('Bunny_idle', 16), 'hop': ('Bunny_walk', 14)},
    'eagle': {'fly': ('eagle', 16)},
}[name]
# альфа вершины = часть тела: 1 грива и хвост, 0.5 копыта, рога и глаза, 0 шерсть
PAINT = {
    'horse': {'Main': ((.30, .165, .085), 0), 'Main_Dark': ((.20, .105, .06), 0), 'Main_Light': ((.36, .21, .12), 0), 'Hair': ((.055, .04, .04), 1),
              'Muzzle': ((.13, .085, .075), 0), 'Hooves': ((.07, .055, .05), .5), 'Eye_Black': ((.01, .01, .012), .5), 'Eye_White': ((.05, .035, .03), .5)},
    'cow': {'Main': ((.36, .15, .07), 0), 'Main_Light': ((.78, .69, .58), 0), 'Muzzle': ((.42, .26, .22), 0), 'Hooves': ((.12, .09, .08), .5),
            'Eye_Black': ((.01, .01, .012), .5), 'Eye_White': ((.10, .07, .06), .5), 'Horns': ((.62, .54, .42), .5)},
    'hare': {'Fur': ((.42, .30, .19), 0), 'Fur_white': ((.80, .72, .62), 0), 'Black': ((.02, .015, .015), .5)},
}
sc = bpy.context.scene
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
sc = bpy.context.scene
arm = next((o for o in bpy.data.objects if o.type == 'ARMATURE'), None)
meshes = [o for o in bpy.data.objects if o.type == 'MESH' and 'Icosphere' not in o.name and (not arm or any(m.type == 'ARMATURE' for m in o.modifiers))]
for o in [o for o in bpy.data.objects if o.type == 'MESH' and o not in meshes]: bpy.data.objects.remove(o)

for o in meshes:
    me = o.data
    ca = me.color_attributes.new('Paint', 'FLOAT_COLOR', 'POINT')
    val = [None] * len(me.vertices)
    if name != 'eagle':
        for p in me.polygons:
            m = me.materials[p.material_index].name.split('.')[0]
            for v in p.vertices: val[v] = PAINT[name][m]
    for i, v in enumerate(val):
        c, a = v or ((.2, .2, .2), 0)
        ca.data[i].color = (*c, a)

bpy.ops.object.select_all(action='DESELECT')
for o in meshes: o.select_set(True)
bpy.context.view_layer.objects.active = meshes[0]
if len(meshes) > 1: bpy.ops.object.join()
body = bpy.context.view_layer.objects.active
xs = [v.co for v in body.data.vertices]
size = max(max(v[i] for v in xs) - min(v[i] for v in xs) for i in range(3))
bpy.ops.object.mode_set(mode='EDIT')
bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.mesh.remove_doubles(threshold=size * 2e-5)
bpy.ops.mesh.normals_make_consistent(inside=False)
if name != 'eagle': bpy.ops.mesh.tris_convert_to_quads(face_threshold=math.radians(45), shape_threshold=math.radians(45))
bpy.ops.object.mode_set(mode='OBJECT')
if body.data.has_custom_normals: bpy.ops.mesh.customdata_custom_splitnormals_clear()
bpy.ops.object.shade_smooth()

def add_strands(o, strands, colour):
    """Плоские пряди с весами ближайших вершин тела."""
    me = o.data
    base = len(me.vertices)
    from mathutils.kdtree import KDTree
    kd = KDTree(base)
    for v in me.vertices: kd.insert(v.co, v.index)
    kd.balance()
    vs = [p for s in strands for p in s['v']]
    fs, at = [], base
    for s in strands:
        n = len(s['v']) // 2
        fs += [(at + 2 * i, at + 2 * i + 1, at + 2 * i + 3, at + 2 * i + 2) for i in range(n - 1)]
        at += len(s['v'])
    m2 = bpy.data.meshes.new('s'); m2.from_pydata([v for v in vs], [], [[i - base for i in f] for f in fs]); m2.update()
    c2 = m2.color_attributes.new('Paint', 'FLOAT_COLOR', 'POINT')
    for i in range(len(vs)): c2.data[i].color = (*colour, 1)
    s2 = bpy.data.objects.new('s', m2); sc.collection.objects.link(s2); s2.matrix_world = o.matrix_world
    k = 0
    for s in strands:
        near = me.vertices[kd.find(s['root'])[1]]
        w = [(o.vertex_groups[g.group].name, g.weight) for g in near.groups]
        ids = list(range(k, k + len(s['v']))); k += len(s['v'])
        for g, x in w: (s2.vertex_groups.get(g) or s2.vertex_groups.new(name=g)).add(ids, x, 'REPLACE')
    for p in m2.polygons: p.use_smooth = True
    bpy.ops.object.select_all(action='DESELECT'); s2.select_set(True); o.select_set(True); bpy.context.view_layer.objects.active = o
    bpy.ops.object.join()

if name == 'horse':
    me = body.data
    # дальше всё в мировых осях: z вверх, морда в -y
    M = body.matrix_world.copy(); me.transform(M); body.parent = None
    body.matrix_world = M @ M.inverted()
    bpy.context.view_layer.update()
    bm_v = [v.co.copy() for v in me.vertices]
    hair = [v.index for v in me.vertices if me.color_attributes['Paint'].data[v.index].color[3] > .9]
    lo = Vector([min(v[i] for v in bm_v) for i in range(3)]); hi = Vector([max(v[i] for v in bm_v) for i in range(3)])
    print('ОСИ', [round(x, 4) for x in lo], [round(x, 4) for x in hi], 'мир', body.matrix_world.to_scale()[:])
    H = hi.z - lo.z
    # хвост гуще: раздвигаем его вокруг оси
    tail = [i for i in hair if bm_v[i].y > lo.y + (hi.y - lo.y) * .75]
    zs = [bm_v[i].z for i in tail]; z0, z1 = min(zs), max(zs)
    for i in tail:
        v = bm_v[i]; near = [bm_v[j] for j in tail if abs(bm_v[j].z - v.z) < H * .035]
        c = sum(near, Vector()) / len(near); t = (z1 - v.z) / (z1 - z0)
        me.vertices[i].co = c + (v - c) * (1 + 1.1 * math.sin(math.pi * min(1, t * .9 + .05))) + Vector((0, 0, -H * .05 * t))
    bvh = BVHTree.FromPolygons(bm_v, [p.vertices[:] for p in me.polygons])
    # линия гривы: верх шеи от холки до затылка
    ya, yb = lo.y + (hi.y - lo.y) * .175, lo.y + (hi.y - lo.y) * .46
    crest = []
    for k in range(34):
        y = yb + (ya - yb) * k / 33
        hit = bvh.ray_cast(Vector((0, y, hi.z + 1)), Vector((0, 0, -1)))
        if hit[0]: crest.append(hit[0])
    strands = []
    import random
    random.seed(4)
    for k, c in enumerate(crest):
        f = k / len(crest)
        for side in (1, -1) if k % 2 else (1,):
            L = H * (.115 + .10 * math.sin(math.pi * min(1, f * 1.05 + .06))) * random.uniform(.8, 1.2) * (1 if side > 0 else .7)
            w = H * .034 * random.uniform(.8, 1.25); back = random.uniform(.05, .5)
            pts, n = [], 4
            for j in range(n):
                t = j / (n - 1)
                p = c + Vector((side * H * .10 * min(1, t * 2.2), back * L * t * t, H * .012 * (1 - t) - L * t))
                q = bvh.find_nearest(p)
                lift = H * (.010 + .004 * (k % 3) + .014 * math.sin(math.pi * t))
                if q[0] is not None and (p - q[0]).length < H * .12: p = q[0] + q[1] * lift
                ww = w * (1 - t ** 3) + H * .001
                pts += [p + Vector((0, -ww, ww * .25)), p + Vector((0, ww, -ww * .25))]
            strands.append({'root': c, 'v': pts})
    add_strands(body, strands, (.055, .04, .04))

s = body.modifiers.new('sub', 'SUBSURF'); s.levels = 1; s.render_levels = 1

short = lambda a: a.name.split('|')[-1].split('.')[0]
acts = {}
if arm:
    arm.animation_data_create()
    for t in arm.animation_data.nla_tracks: t.mute = True
    for a in bpy.data.actions:
        for k, (n, _) in CLIPS.items():
            if short(a) == n and k not in acts: acts[k] = a
else:
    acts = {'fly': bpy.data.actions[0]}
print('КЛИПЫ', {k: (a.name, tuple(a.frame_range)) for k, a in acts.items()})

def grab():
    dg = bpy.context.evaluated_depsgraph_get(); e = body.evaluated_get(dg); me = e.to_mesh()
    n = len(me.vertices)
    co = np.empty(n * 3, 'f4'); me.vertices.foreach_get('co', co); co = co.reshape(n, 3)
    no = np.empty(n * 3, 'f4'); me.vertex_normals.foreach_get('vector', no); no = no.reshape(n, 3)
    M = np.array(e.matrix_world); co = co @ M[:3, :3].T + M[:3, 3]; no = no @ np.linalg.inv(M[:3, :3])
    no /= np.linalg.norm(no, axis=1, keepdims=True) + 1e-9
    me.calc_loop_triangles()
    tri = np.empty(len(me.loop_triangles) * 3, 'i4'); me.loop_triangles.foreach_get('vertices', tri)
    col = np.empty(n * 4, 'f4'); me.color_attributes['Paint'].data.foreach_get('color', col)
    e.to_mesh_clear()
    # мир three: x вправо, y вверх, z к зрителю; зверь смотрит в +z
    f = lambda a: np.stack([a[:, 0], a[:, 2], -a[:, 1]], 1)
    return f(co), f(no), tri, col.reshape(n, 4)

frames, info, tri, col, at = [], {}, None, None, 0
fps = sc.render.fps
for k, (n, keep) in CLIPS.items():
    a = acts[k]
    if arm:
        # кости без ключей в этом клипе иначе сохранили бы позу прошлого
        arm.animation_data.action = None
        for b in arm.pose.bones: b.matrix_basis.identity()
        arm.animation_data.action = a
        if a.slots: arm.animation_data.action_slot = a.slots[0]
    f0, f1 = a.frame_range
    for i in range(keep):
        f = f0 + (f1 - f0) * i / keep
        sc.frame_set(int(f), subframe=f % 1)
        co, no, tri, col = grab(); frames.append((co, no))
    info[k] = {'at': at, 'n': keep, 'sec': round((f1 - f0) / fps, 3)}
    if k in ('walk', 'gallop'):
        # скорость опоры: самые низкие вершины едут назад ровно с этой скоростью
        P = np.stack([c for c, _ in frames[at:at + keep]]); low = P[:, :, 1].min() + (P[:, :, 1].max() - P[:, :, 1].min()) * .02
        d = np.roll(P, -1, 0) - P; on = (P[:, :, 1] < low) & (np.roll(P, -1, 0)[:, :, 1] < low)
        info[k]['speed'] = round(float(np.median(-d[:, :, 2][on])) * keep / info[k]['sec'], 3)
    at += keep

P = np.stack([c for c, _ in frames])
if name == 'eagle':
    # размер в метрах: размах 2.1
    P *= 2.1 / (P[:, :, 0].max() - P[:, :, 0].min()); P -= np.array([0, P[:, :, 1].mean(), P[:, :, 2].mean()])
else:
    ground = P[:, :, 1].min(1).max() if name == 'hare' else np.median(P[:, :, 1].min(1))
    k = {'horse': 1.62 / np.median(P[info['idle']['at'], :, 1].max() - ground) * 1.16 if name == 'horse' else 1, 'cow': 1.0, 'hare': 1.0}[name]
    if name == 'cow': k = 1.45 / (np.percentile(P[info['idle']['at'], :, 1], 97) - ground)
    if name == 'hare': k = .52 / (P[0, :, 1].max() - ground)
    k = float(k); P = (P - np.array([0, ground, 0])) * k
    for c in info.values():
        if 'speed' in c: c['speed'] = round(c['speed'] * k, 3)
if name == 'horse':
    # степная лошадь: ноги короче, корпус шире, шея крепче
    y = P[:, :, 1]; P[:, :, 1] = np.where(y < .9, y * .88, y - .108); P[:, :, 0] *= 1.16
if name == 'cow':
    # казахская белоголовая: рыжая, голова, брюхо и низ ног белые
    R = P[info['idle']['at']]; Rn = frames[info['idle']['at']][1]; f = (R[:, 2] - R[:, 2].min()) / (R[:, 2].max() - R[:, 2].min())
    fur = col[:, 3] < .25; pink = (col[:, 0] - col[:, 1] > .12) & (col[:, 0] > .4) & (f > .85)
    red = np.array([.30, .105, .045]); white = np.array([.74, .66, .56])
    k = np.clip((f - .80) / .035, 0, 1); k = np.maximum(k, np.clip((.60 - R[:, 1]) / .05, 0, 1) * np.clip((-Rn[:, 1] - .2) / .3, 0, 1)); k = np.maximum(k, np.clip((.26 - R[:, 1]) / .05, 0, 1))
    c = red * (1 - k[:, None]) + white * k[:, None]; w = fur & ~pink; col[w, :3] = c[w]
if name == 'eagle':
    R = P[12]; ax = np.abs(R[:, 0]); z = (R[:, 2] - R[:, 2].min()) / (R[:, 2].max() - R[:, 2].min())
    mix = lambda a, b, t: a * (1 - t[:, None]) + b * t[:, None]
    s = lambda a, b, v: np.clip((v - a) / (b - a), 0, 1)
    c = mix(np.tile([.085, .050, .030], (len(R), 1)), np.array([.20, .125, .065]), s(.45, .75, z) * s(.10, .2, ax))
    c = mix(c, np.array([.035, .024, .020]), s(.55, .85, ax))
    c = mix(c, np.array([.42, .235, .075]), s(.80, .90, z) * (1 - s(.06, .12, ax)))
    c = mix(c, np.array([.46, .40, .33]), s(.20, .14, z) * s(.06, .12, z) * (1 - s(.10, .16, ax)))
    c = mix(c, np.array([.38, .25, .05]), s(.965, .985, z) * (1 - s(.03, .05, ax)))
    col[:, :3] = c; col[:, 3] = 0
lo, hi = P.min((0, 1)), P.max((0, 1))
span = float((hi - lo).max())
q = np.round((P - lo) / span * 4095).astype('i2')
N = np.stack([n for _, n in frames]); l = np.abs(N).sum(2, keepdims=True); o = N / l
s2 = lambda v: np.where(v >= 0, 1, -1)
ox = np.where(o[:, :, 2] >= 0, o[:, :, 0], (1 - np.abs(o[:, :, 1])) * s2(o[:, :, 0])); oy = np.where(o[:, :, 2] >= 0, o[:, :, 1], (1 - np.abs(o[:, :, 0])) * s2(o[:, :, 1]))
no = np.round(np.stack([ox, oy], 2) * 127).astype('i2')
dq = np.diff(q, axis=0, prepend=np.zeros_like(q[:1])); dn = np.diff(no, axis=0, prepend=np.zeros_like(no[:1])).astype('i1')
dq = dq.astype('<i2').view('u1').reshape(*q.shape, 2)
raw = b''.join([tri.astype('<u2').tobytes(), (np.clip(col, 0, 1) ** np.array([1 / 2.2] * 3 + [1]) * 255).round().astype('u1').tobytes(),
    dq[..., 0].transpose(0, 2, 1).tobytes(), dq[..., 1].transpose(0, 2, 1).tobytes(), dn.transpose(0, 2, 1).tobytes()])
head = json.dumps({'verts': q.shape[1], 'index': len(tri), 'frames': q.shape[0], 'lo': [round(float(x), 5) for x in lo], 'span': round(span, 5), 'clips': info}).encode()
head += b' ' * (-len(head) % 4)
data = gzip.compress(struct.pack('<I', len(head)) + head + raw, 9)
open(out, 'wb').write(data)
print('ИТОГ', name, 'вершин', q.shape[1], 'треугольников', len(tri) // 3, 'кадров', q.shape[0], 'КБ', len(data) // 1024, 'размер', [round(float(x), 2) for x in hi - lo], json.dumps(info))
