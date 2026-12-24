"""Гнедая лошадь получает скелет и движения арабской: blender -b --factory-startup -P scripts/real/bay.py  ->  assets-src/horse/bay.blend"""
import sys, os; sys.path.insert(0, os.getcwd() + '/scripts/real'); from lab import *
from mathutils import kdtree
sc = scene(4); bpy.ops.import_scene.gltf(filepath=SRC + '/horse/h.glb'); arm = next(o for o in sc.objects if o.type == 'ARMATURE'); ar = next(o for o in sc.objects if o.type == 'MESH' and 'Ico' not in o.name)
for t in list(arm.animation_data.nla_tracks): arm.animation_data.nla_tracks.remove(t)
arm.animation_data.action = None; arm.data.pose_position = 'REST'; bpy.context.view_layer.update()
old = set(sc.objects); bpy.ops.import_scene.gltf(filepath=SRC + '/grab/horse/m.glb'); bay = next(o for o in sc.objects if o not in old and o.type == 'MESH')
bpy.ops.object.select_all(action='DESELECT'); bay.select_set(True); bpy.context.view_layer.objects.active = bay; bay.location.y -= .25; bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM'); bpy.ops.object.transform_apply()
# швы текстуры разрезают сетку: без сварки она рвётся в движении
import bmesh; bm = bmesh.new(); bm.from_mesh(bay.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=.00008); bm.to_mesh(bay.data); bm.free(); bay.data.polygons.foreach_set('use_smooth', np.ones(len(bay.data.polygons), bool)); print('вершин', len(bay.data.vertices))
W = arm.matrix_world; A = {b.name: np.array(W @ b.head_local) for b in arm.data.bones}; B = {}
NECK = {'neck_01': (-.42, 1.38), 'neck_02': (-.53, 1.47), 'neck1': (-.66, 1.56), 'neck_04': (-.79, 1.64), 'neck2': (-.92, 1.71), 'neck_06': (-1.04, 1.76), 'head': (-1.16, 1.73)}
TAIL = {'tail_01': (.72, 1.33), 'tail1': (.80, 1.31), 'tail_03': (.87, 1.24), 'tail2': (.90, 1.12), 'tail3': (.92, .98), 'tail_06': (.93, .83), 'tail4': (.93, .68), 'tail_08': (.93, .53), 'tail_09': (.93, .42)}
for n, p in A.items():
    q = p.copy(); q[0] = p[0] - .005
    if n.startswith('rear'): q[0] *= .56
    elif n.startswith(('front', 'clav')): q[0] *= .68
    if n in NECK: q = np.array([0, *NECK[n]])
    if n in TAIL: q = np.array([0, *TAIL[n]])
    B[n] = q
# тонкая пластина через пары суставов переносит сетку арабской на гнедую
K = np.array(list(A.values())); V = np.array(list(B.values())); extra = np.array([[s * .3, y, z] for s in (-1, 1) for y, z in ((-.2, 1.1), (.2, 1.1), (.45, 1.1))] + [[0, -1.18, 1.58], [0, .1, .84], [0, .1, 1.41]]); K = np.vstack([K, extra]); V = np.vstack([V, extra + np.array([[0, 0, 0]] * 6 + [[0, -.22, -.06], [0, 0, -.03], [0, 0, 0]])])
r = lambda a, b: np.linalg.norm(a[:, None] - b[None], axis=-1); n = len(K); G = r(K, K) + np.eye(n) * 1e-3; P = np.hstack([np.ones((n, 1)), K]); M = np.block([[G, P], [P.T, np.zeros((4, 4))]]); C = np.linalg.solve(M, np.vstack([V, np.zeros((4, 3))]))
co = np.empty(len(ar.data.vertices) * 3, np.float32); ar.data.vertices.foreach_get('co', co); co = co.reshape(-1, 3) @ np.array(ar.matrix_world)[:3, :3].T + np.array(ar.matrix_world)[:3, 3]
warp = np.vstack([np.hstack([r(c, K), np.ones((len(c), 1)), c]) @ C for c in np.array_split(co, 20)]); print('сдвиг сетки', np.abs(warp - co).max(0))
names = [g.name for g in ar.vertex_groups]; Wt = np.zeros((len(co), len(names)), np.float32)
for i, v in enumerate(ar.data.vertices):
    for g in v.groups: Wt[i, g.group] = g.weight
tree = kdtree.KDTree(len(warp)); [tree.insert(p, i) for i, p in enumerate(warp)]; tree.balance()
q = np.empty(len(bay.data.vertices) * 3, np.float32); bay.data.vertices.foreach_get('co', q); q = q.reshape(-1, 3); out = np.zeros((len(q), len(names)), np.float32)
for i, p in enumerate(q):
    f = tree.find_n(p, 10); j = [k[1] for k in f]; d = np.array([k[2] for k in f]); w = 1 / (d + .01) ** 2; out[i] = (Wt[j] * w[:, None]).sum(0) / w.sum()
# ноги разных сторон и хвост не должны тянуть друг друга
side = {k: (-1 if '.R' in n else 1) for k, n in enumerate(names) if '.L' in n or '.R' in n}
for k, s in side.items(): out[q[:, 0] * s < -.03, k] = 0
E = np.empty(len(bay.data.edges) * 2, np.int32); bay.data.edges.foreach_get('vertices', E); E = E.reshape(-1, 2); deg = np.bincount(E.ravel(), minlength=len(q))[:, None] + 1
for _ in range(14): s = out.copy(); np.add.at(s, E[:, 0], out[E[:, 1]]); np.add.at(s, E[:, 1], out[E[:, 0]]); out = s / deg
# хвост висит рядом с ногами: делим по месту и ведём только хвостовыми костями
z, y, x = q[:, 2], q[:, 1], np.abs(q[:, 0])
# ниже бедра ноги и пряди хвоста не соединены: разбираем их на отдельные куски
low = (z < .87) & (y > .35); e = E[low[E[:, 0]] & low[E[:, 1]]]; lab = np.arange(len(q))
while True:
    m = np.minimum(lab[e[:, 0]], lab[e[:, 1]]); new = lab.copy(); np.minimum.at(new, e[:, 0], m); np.minimum.at(new, e[:, 1], m); new = new[new]
    if (new == lab).all(): break
    lab = new
strand = np.zeros(len(q))
for k in np.unique(lab[low]):
    i = np.nonzero(low & (lab == k))[0]
    if len(i) > 3000: print('кусок', len(i), 'z', z[i].min().round(2), 'x', q[i, 0].mean().round(2), 'y', y[i].mean().round(2))
    if z[i].min() > .12 and y[i].mean() > .6: strand[i] = 1
tl = np.clip(np.where(z < .86, strand, np.where(z < 1.2, (y - .74 - .06 * (z - .86)) / .05, (y - .82) / .06)), 0, 1) * (x < np.where(y > .84, .3, .13)); T = [names.index(k) for k in TAIL]; tz = np.array([TAIL[k][1] for k in TAIL])
for k in T: out[:, k] = 0
u = np.interp(z, tz[::-1], np.arange(len(tz))[::-1]); out *= (1 - tl)[:, None]; lo = np.floor(u).astype(int).clip(0, len(T) - 1); hi = np.minimum(lo + 1, len(T) - 1); f = u - lo; T = np.array(T); i = np.arange(len(q)); np.add.at(out, (i, T[lo]), tl * (1 - f)); np.add.at(out, (i, T[hi]), tl * f)
for _ in range(4): s = out.copy(); np.add.at(s, E[:, 0], out[E[:, 1]]); np.add.at(s, E[:, 1], out[E[:, 0]]); out = s / deg
out /= np.maximum(out.sum(1, keepdims=True), 1e-6)
for k, n in enumerate(names):
    g = bay.vertex_groups.new(name=n); lv = np.round(out[:, k] * 64).astype(int)
    for u in np.unique(lv[lv > 0]): g.add(np.nonzero(lv == u)[0].tolist(), u / 64, 'REPLACE')
bpy.ops.object.select_all(action='DESELECT'); bpy.context.view_layer.objects.active = arm; arm.select_set(True); bpy.ops.object.mode_set(mode='EDIT'); Wi = W.inverted()
from mathutils import Vector
for b in arm.data.edit_bones: b.use_connect = False
for b in arm.data.edit_bones: d = b.tail - b.head; h = Wi @ Vector(B[b.name]); b.head = h; b.tail = h + d
bpy.ops.object.mode_set(mode='OBJECT'); arm.data.pose_position = 'POSE'; bpy.data.objects.remove(ar)
m = bay.modifiers.new('a', 'ARMATURE'); m.object = arm; bay.name = 'bay'
for o in list(sc.objects):
    if 'Icosphere' in o.name: bpy.data.objects.remove(o)
for a in bpy.data.actions: a.use_fake_user = True
bpy.ops.wm.save_as_mainfile(filepath=SRC + '/horse/bay.blend', compress=True); print('готово')
