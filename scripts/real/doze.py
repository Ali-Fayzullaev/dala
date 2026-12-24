"""Спящая лошадь у костра: лежит, ноги подобраны, голова опущена. Свет неба (a) и костра (s) отдельно.
blender -b assets-src/horse/bay.blend -P scripts/real/doze.py -- <пиксели> <сэмплы> <проходы>"""
import sys, os; sys.path.insert(0, os.getcwd() + '/scripts/real'); import lab; from lab import *
from mathutils import Vector, Matrix
PX, SPP, PASS = int(sys.argv[-3]), int(sys.argv[-2]), sys.argv[-1]
sc = bpy.context.scene; arm = next(o for o in sc.objects if o.type == 'ARMATURE'); hs = bpy.data.objects['bay']; pb = arm.pose.bones; OUT = SRC + '/out/doze'; os.makedirs(OUT, exist_ok=True)
p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'OPTIX'; p.get_devices()
for d in p.devices: d.use = d.type != 'CPU'
cy = sc.cycles; cy.device = 'GPU'; cy.samples = SPP; cy.use_denoising = True
if PASS == 'bones':
    for b in arm.data.bones: q = arm.matrix_world @ b.head_local; print('BONE', b.name, b.parent.name if b.parent else '-', *[round(x, 2) for x in q])
    sys.exit()
for m in hs.data.materials:
    b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'); b.inputs['Roughness'].default_value = .55; b.inputs['Sheen Weight'].default_value = .5; b.inputs['Sheen Roughness'].default_value = .3; b.inputs['Sheen Tint'].default_value = (1, .92, .8, 1)
root = bpy.data.objects.new('r', None); sc.collection.objects.link(root); hs.parent = root; top = arm.parent or arm; top.parent = root
a = next(a for a in bpy.data.actions if a.name.startswith('idle')); arm.animation_data.action = a; arm.animation_data.action_slot = a.slots[0]; sc.frame_set(int(a.frame_range[0])); bpy.context.view_layer.update()
keep = {b.name: b.matrix_basis.copy() for b in pb}; arm.animation_data.action = None
for b in pb: b.matrix_basis = keep[b.name]
W = arm.matrix_world.copy(); upd = bpy.context.view_layer.update; upd()
head = lambda n: (arm.matrix_world @ pb[n].matrix).translation.copy()
def turn(n, R):
    upd(); M = arm.matrix_world @ pb[n].matrix; q = M.translation.copy(); pb[n].matrix = arm.matrix_world.inverted() @ Matrix.Translation(q) @ R.to_4x4() @ Matrix.Translation(-q) @ M; upd()
def aim(n, child, to):
    """Повернуть кость так, чтобы следующий сустав смотрел на точку."""
    upd(); q = head(n); turn(n, (head(child) - q).rotation_difference(Vector(to) - q).to_matrix())
def bend(names, deg, axis=(1, 0, 0)): [turn(n, Matrix.Rotation(math.radians(deg), 3, Vector(axis))) for n in names]
DROP = .79
for s, S_ in ((1, 'L'), (-1, 'R')):
    f = 1 if s > 0 else 0; x = .15 * s
    aim(f'frontUpr.{S_}', f'frontLwr.{S_}', (x, -.36, .96)); aim(f'frontLwr.{S_}', f'frontLeg.{S_}_04', (x * 1.15, -.74 - .10 * f, .80)); aim(f'frontLeg.{S_}_04', f'frontHorselink.{S_}', (x * .75, -.42 - .10 * f, .765)); aim(f'frontHorselink.{S_}', f'frontFoot.{S_}', (x * .7, -.2, .76)); aim(f'frontFoot.{S_}', f'frontToe.{S_}', (x * .7, -.1, .78))
    aim(f'rearUpr.{S_}', f'rearLwr.{S_}', (.24 * s, .28, .98)); aim(f'rearLwr.{S_}', f'rearHorselink.{S_}', (.25 * s, .66, .80)); aim(f'rearHorselink.{S_}', f'rearLeg.{S_}_04', (.24 * s, .30, .765)); aim(f'rearLeg.{S_}_04', f'rearFoot.{S_}', (.22 * s, .1, .765)); aim(f'rearFoot.{S_}', f'rearToe.{S_}', (.22 * s, .0, .76))
bend(['neck_01'], 38); bend(['neck_02', 'neck1'], 9); bend(['neck_04', 'neck2', 'neck_06'], 5); bend(['head'], -22)
bend(['tail_01', 'tail1'], -10); bend(['tail2', 'tail3', 'tail_06'], -16)
YAW = float(os.environ.get('YAW', '-62')); root.rotation_euler = (0, math.radians(7), math.radians(YAW)); root.location = (0, 0, -DROP); upd()
dg = bpy.context.evaluated_depsgraph_get(); ev = hs.evaluated_get(dg); me = ev.to_mesh(); co = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3) @ np.array(ev.matrix_world)[:3, :3].T + np.array(ev.matrix_world)[:3, 3]; print('ГАБАРИТ', co.min(0), co.max(0), 'низ', np.percentile(co[:, 2], [.5, 2, 5]))
sc.render.film_transparent = True; cam = bpy.data.objects.get('cam') or sc.camera; bg = sc.world.node_tree.nodes['Background']; sun = bpy.data.objects['sun']; g = ground((.08, .07, .05)); g.visible_camera = False
cd = cam.data; cd.type = 'ORTHO'; cd.ortho_scale = 3.0; sc.render.resolution_x = PX; sc.render.resolution_y = round(PX * .5); cam.location = (0, -9, .62 + 9 * math.tan(math.radians(6))); cam.rotation_euler = (math.radians(84), 0, 0)
sun.rotation_euler = (math.radians(80), 0, math.radians(-42)); sun.data.angle = math.radians(9)
for t in PASS: bg.inputs[0].default_value = (1, 1, 1, 1); bg.inputs[1].default_value = float(t == 'a'); sun.data.energy = math.pi * (t == 's'); sc.render.filepath = f'{OUT}/doze{os.environ.get("TAG", "")}_{t}.exr'; bpy.ops.render.render(write_still=True)
