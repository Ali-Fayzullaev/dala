"""Гнедая лошадь: позы и съёмка. blender -b assets-src/horse/bay.blend -P scripts/real/steed.py -- <набор> <сэмплы> <шаг кадров>"""
import sys, os; sys.path.insert(0, os.getcwd() + '/scripts/real'); import lab; from lab import *
from mathutils import Vector, Matrix
what, SPP, SKIP = sys.argv[-3], int(sys.argv[-2]), int(sys.argv[-1])
sc = bpy.context.scene; arm = next(o for o in sc.objects if o.type == 'ARMATURE'); hs = bpy.data.objects['bay']; pb = arm.pose.bones; OUT = SRC + '/out/steed'; os.makedirs(OUT, exist_ok=True)
p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'OPTIX'; p.get_devices()
for d in p.devices: d.use = d.type != 'CPU'
cy = sc.cycles; cy.device = 'GPU'; cy.samples = SPP; cy.use_denoising = True
for m in hs.data.materials:
    b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'); b.inputs['Roughness'].default_value = .55; b.inputs['Sheen Weight'].default_value = .7; b.inputs['Sheen Roughness'].default_value = .3; b.inputs['Sheen Tint'].default_value = (1, .92, .8, 1)
act = lambda s: next(a for a in bpy.data.actions if a.name.startswith(s))
root = bpy.data.objects.new('r', None); sc.collection.objects.link(root); hs.parent = root; top = arm.parent or arm; top.parent = root  # сетка и скелет поворачиваются вместе
def pose(name, t):
    root.rotation_euler = (0, 0, 0)
    a = act(name); arm.animation_data.action = a; arm.animation_data.action_slot = a.slots[0]; f0, f1 = a.frame_range; f = f0 + (f1 - f0) * t; sc.frame_set(int(f), subframe=f - int(f)); bpy.context.view_layer.update()
    keep = {b.name: b.matrix_basis.copy() for b in pb}; arm.animation_data.action = None
    for b in pb: b.matrix_basis = keep[b.name]
    bpy.context.view_layer.update()
def bend(names, deg, axis=Vector((1, 0, 0))):
    for n in names:
        b = pb[n]; bpy.context.view_layer.update(); M = arm.matrix_world @ b.matrix; q = M.translation.copy(); R = Matrix.Translation(q) @ Matrix.Rotation(math.radians(deg), 4, axis) @ Matrix.Translation(-q); b.matrix = arm.matrix_world.inverted() @ (R @ M)
NECK = ['neck_01', 'neck_02', 'neck1', 'neck_04', 'neck2', 'neck_06']
sc.render.film_transparent = True; cam = bpy.data.objects.get('cam') or sc.camera; cam.data.type = 'ORTHO'; bg = sc.world.node_tree.nodes['Background']; sun = bpy.data.objects['sun']; g = ground((.10, .085, .042))
def shot(name, yaw, w=3.1, px=360, cz=1.08, ratio=.8, passes='as', el=6, az=-13, pitch=0):
    """Мордой влево; yaw поворачивает к зрителю. Ширина кадра w метров."""
    root.rotation_euler = (0, 0, math.radians(-90 + yaw)); cam.data.ortho_scale = w; sc.render.resolution_x, sc.render.resolution_y = px, round(px * ratio); cam.location = (-.2 * math.cos(math.radians(yaw)), -9 * math.cos(math.radians(pitch)), cz + 9 * math.sin(math.radians(pitch))); cam.rotation_euler = (math.radians(90 - pitch), 0, 0); sun.rotation_euler = (math.radians(90 - el), 0, math.radians(180 - az))
    for t in passes: bg.inputs[0].default_value = (1, 1, 1, 1); bg.inputs[1].default_value = float(t == 'a'); sun.data.energy = math.pi * (t == 's'); sc.render.filepath = f'{OUT}/{name}_{t}.exr'; bpy.ops.render.render(write_still=True)
def graze(k=0.): bend(['neck_01'], 60 + k); bend(['neck_02', 'neck1'], 11); bend(['neck_04', 'neck2'], 5); bend(['head'], -44)
if what == 'test':
    for i in range(4): pose('walk', i / 4); shot(f't{i}', 0, passes='a')
    for i in range(4): pose('canter', i / 4); shot(f't{4 + i}', 0, passes='a')
    pose('idle', 0); shot('t8', 0, passes='a'); pose('idle', .6); graze(9); shot('t9', 0, passes='a'); pose('idle', .3); graze(16); shot('t10', 35, passes='a'); pose('walk', .4); shot('t11', 35, passes='a')
if what == 'graze':
    for i, (t, k, y) in enumerate(((0, 0, 0), (.4, 6, 30), (.7, -7, -28))): pose('idle', t); graze(k); shot(f'g{i}', y)
    pose('idle', .2); shot('g3', 18); pose('idle', .8); bend(['neck_01'], 24); bend(['head'], -8); shot('g4', -20); pose('idle', .5); bend(['neck_01'], 14); shot('g5', 152)
if what == 'walk':
    for i in range(0, 24, SKIP): pose('walk', i / 24); shot(f'w0_{i:02d}', 0); shot(f'w1_{i:02d}', 24)
if what == 'near':
    for i in range(0, 24, SKIP): pose('walk', i / 24); shot(f'n_{i:02d}', 14, px=620)
if what == 'canter':
    for i in range(0, 20, SKIP): pose('canter', i / 20); shot(f'c_{i:02d}', 8, px=460)
