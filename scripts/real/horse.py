"""Лист кадров: лошадь шагом, вид сбоку и вполоборота, плюс пасущаяся. Свет неба и солнце сзади отдельно.
blender -b --factory-startup -P scripts/real/horse.py -- <сэмплы> <каждый n-й кадр>"""
import sys, os; sys.path.insert(0, os.getcwd() + '/scripts/real'); from lab import *
from mathutils import Quaternion, Vector, Matrix
SPP, SKIP = int(sys.argv[-2]), int(sys.argv[-1]); sc = scene(SPP); os.makedirs(SRC + '/out/horse', exist_ok=True)
bpy.ops.import_scene.gltf(filepath=SRC + '/horse/h.glb')
for o in list(sc.objects):
    if 'Icosphere' in o.name: bpy.data.objects.remove(o)
arm = next(o for o in sc.objects if o.type == 'ARMATURE'); hs = next(o for o in sc.objects if o.type == 'MESH'); print('высота', hs.dimensions[:])
for t in list(arm.animation_data.nla_tracks): arm.animation_data.nla_tracks.remove(t)
for m in hs.data.materials:
    nt = m.node_tree; b = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'); i = b.inputs['Base Color']; l = i.links[0].from_socket if i.links else None
    x = nt.nodes.new('ShaderNodeMix'); x.data_type = 'RGBA'; x.blend_type = 'MULTIPLY'; x.inputs[0].default_value = 1; x.inputs['B'].default_value = (.20, .115, .07, 1)
    if l: nt.links.new(l, x.inputs['A']); nt.links.new(x.outputs['Result'], i)
    b.inputs['Roughness'].default_value = .5; b.inputs['Sheen Weight'].default_value = 1; b.inputs['Sheen Roughness'].default_value = .25; b.inputs['Sheen Tint'].default_value = (1, .92, .8, 1)
pb = arm.pose.bones; tail = [b.name for b in pb if b.name.startswith('tail')]; neck = [b.name for b in pb if b.name.startswith('neck')] + ['head']
walk = next(a for a in bpy.data.actions if a.name.startswith('walk'))
def play(a):
    arm.animation_data.action = a
    if a and a.slots: arm.animation_data.action_slot = a.slots[0]
def freeze():
    """Поза отрывается от анимации, иначе рендер вернёт её назад."""
    keep = {b.name: b.matrix_basis.copy() for b in pb}; arm.animation_data.action = None
    for b in pb: b.matrix_basis = keep[b.name]
    bpy.context.view_layer.update()
def bend(names, deg, axis=Vector((1, 0, 0))):
    """Поворот цепочки костей в мире вокруг поперечной оси лошади."""
    for n in names:
        b = pb[n]; bpy.context.view_layer.update(); M = arm.matrix_world @ b.matrix; p = M.translation.copy(); R = Matrix.Translation(p) @ Matrix.Rotation(math.radians(deg), 4, axis) @ Matrix.Translation(-p); b.matrix = arm.matrix_world.inverted() @ (R @ M)
def low(d):
    """Хвост опущен: корень вниз, дальше висит отвесно."""
    bend(tail[:1], -42 + d); bend(tail[1:2], -8); bend(tail[2:5], 17)
ground((.10, .085, .042)); cam = sc.camera; cam.data.type = 'ORTHO'; cam.data.ortho_scale = 3.3; sc.render.resolution_x, sc.render.resolution_y = 396, 324
# модель смотрит в -y, нам нужна мордой влево: поворот сцены вокруг z
root = bpy.data.objects.new('r', None); sc.collection.objects.link(root)
for o in (arm,): 
    if not o.parent: o.parent = root
sun = bpy.data.objects['sun']; bg = sc.world.node_tree.nodes['Background']
def shot(name, yaw):
    root.rotation_euler = (0, 0, math.radians(-90 + yaw)); cam.location = (0, -9, 1.30)
    sun.rotation_euler = (math.radians(84), 0, math.radians(193))
    for t in 'as': bg.inputs[1].default_value = float(t == 'a'); sun.data.energy = math.pi * (t == 's'); sc.render.filepath = f'{SRC}/out/horse/{name}_{t}.exr'; bpy.ops.render.render(write_still=True)
play(walk); f0, f1 = walk.frame_range; feet = {n: [] for n in ('frontToe.L', 'rearToe.L')}
for i in range(0, 32, SKIP):
    root.rotation_euler = (0, 0, 0); play(walk); f = f0 + (f1 - f0) * i / 32; sc.frame_set(int(f), subframe=f - int(f)); bpy.context.view_layer.update()
    for n in feet: feet[n].append((arm.matrix_world @ pb[n].head)[:])
    freeze(); low(2 * math.sin(i / 32 * 6.283)); bend(neck[:3], 5)
    for v, y in ((0, 0), (1, 28)): shot(f'w{v}_{i:02d}', y)
for n, p in feet.items(): print(n, [round(q[1], 2) for q in p], [round(q[2], 2) for q in p])
# пасётся: шея и голова опущены до травы
play(next(a for a in bpy.data.actions if a.name.startswith('idle'))); root.rotation_euler = (0, 0, 0); sc.frame_set(0); freeze(); low(0)
bend(neck[:1], 38); bend(neck[1:3], 17); bend(neck[4:6], 4); bend(['head'], -30); shot('g0', 0); shot('g1', -32)
