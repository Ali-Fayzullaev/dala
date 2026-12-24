"""Камни в траве: сканы Poly Haven, полоса 3 на 1,5 метра. blender -b --factory-startup -P scripts/real/stones.py -- <сэмплы>"""
import sys, os; sys.path.insert(0, os.getcwd() + '/scripts/real'); from lab import *
from mathutils import Vector
sc = scene(int(sys.argv[-1])); rng = np.random.default_rng(4); pool = []
for r in ('namaqualand_stones_01', 'rock_07', 'rock_09'):
    b = set(sc.objects); bpy.ops.import_scene.gltf(filepath=f'{SRC}/rocks/{r}/{r}.gltf')
    for o in set(sc.objects) - b:
        if o.type == 'MESH': o.hide_render = True; pool.append(o)
print('камней', len(pool)); used = []
def put(x, y, size):
    o = pool[rng.integers(len(pool))]; q = o.copy(); sc.collection.objects.link(q); q.hide_render = False; q.parent = None; d = max(o.dimensions); c = sum((Vector(v) for v in o.bound_box), Vector()) / 8; k = size / max(max(v[i] for v in o.bound_box) - min(v[i] for v in o.bound_box) for i in range(3)); q.scale = (k, k, k); q.rotation_mode = 'XYZ'; q.rotation_euler = (math.pi / 2 * 0 + rng.normal(0, .2), rng.normal(0, .2), rng.uniform(0, 6.28)); q.location = (x - c[0] * k, y - c[1] * k, size * .12 - c[2] * k * .8)
    bpy.context.view_layer.update(); z = [(q.matrix_world @ Vector(v))[2] for v in q.bound_box]; q.location.z -= min(z) + .22 * (max(z) - min(z))
for x, s in ((-1.05, .34), (-.62, .16), (-.2, .12), (.18, .46), (.55, .2), (.98, .26), (1.22, .11)): put(x, rng.uniform(-.1, .1), s)
for _ in range(46): put(rng.uniform(-1.35, 1.35), rng.uniform(-.3, .3), .025 + .07 * rng.random() ** 2)
ground((.10, .08, .045)); cam = sc.camera; cam.data.type = 'ORTHO'; cam.data.ortho_scale = 3; cam.location = (0, -8, .735); sc.render.resolution_x, sc.render.resolution_y = 1024, 512; shoot(sc, 'stones', 8)
