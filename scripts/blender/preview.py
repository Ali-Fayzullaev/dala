# Быстрый взгляд на модель: blender --background --python scripts/blender/preview.py -- вход.glb выход.png [клип] [кадры через запятую]
import bpy, sys, math
from mathutils import Vector
a = sys.argv[sys.argv.index('--') + 1:]
src, out = a[0], a[1]
clip = a[2] if len(a) > 2 else ''
frames = [int(f) for f in a[3].split(',')] if len(a) > 3 else [1]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
sc = bpy.context.scene
arm = next((o for o in bpy.data.objects if o.type == 'ARMATURE'), None)
for o in list(bpy.data.objects):
    if o.type == 'MESH' and arm and o.parent is None and 'Icosphere' in o.name:
        bpy.data.objects.remove(o)
if arm and clip:
    act = next((x for x in bpy.data.actions if x.name.startswith(clip)), None)
    print('КЛИП', act and act.name, [x.name for x in bpy.data.actions][:30])
    arm.animation_data_create()
    for t in arm.animation_data.nla_tracks: t.mute = True
    arm.animation_data.action = act
    if act and act.slots: arm.animation_data.action_slot = act.slots[0]
sc.render.engine = 'BLENDER_WORKBENCH'
sc.display.shading.light = 'STUDIO'
sc.display.shading.color_type = 'TEXTURE' if any(m.node_tree and any(n.type == 'TEX_IMAGE' for n in m.node_tree.nodes) for m in bpy.data.materials) else 'MATERIAL'
for m in bpy.data.materials:
    if m.node_tree:
        for n in m.node_tree.nodes:
            if n.type == 'BSDF_PRINCIPLED': m.diffuse_color = n.inputs['Base Color'].default_value
sc.render.film_transparent = False
sc.render.resolution_x, sc.render.resolution_y = 520, 400
cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); sc.collection.objects.link(cam); sc.camera = cam
cam.data.type = 'ORTHO'; cam.data.clip_end = 1e5
def box():
    dg = bpy.context.evaluated_depsgraph_get(); lo = Vector((1e9,)*3); hi = Vector((-1e9,)*3)
    for o in bpy.data.objects:
        if o.type != 'MESH': continue
        e = o.evaluated_get(dg); me = e.to_mesh()
        for v in me.vertices:
            w = e.matrix_world @ v.co
            for i in range(3): lo[i] = min(lo[i], w[i]); hi[i] = max(hi[i], w[i])
        e.to_mesh_clear()
    return lo, hi
for i, f in enumerate(frames):
    sc.frame_set(f)
    lo, hi = box(); c = (lo + hi) / 2; s = max(hi - lo)
    if i == 0: print('РАЗМЕР', [round(x, 3) for x in hi - lo], 'низ', round(lo.z, 3))
    for j, d in enumerate([(1, 0, .12), (.75, -.75, .35)]):
        d = Vector(d).normalized()
        cam.location = c + d * s * 3; cam.rotation_euler = d.to_track_quat('Z', 'Y').to_euler(); cam.data.ortho_scale = s * 1.25
        sc.render.filepath = out.replace('.png', f'-{i}{j}.png'); bpy.ops.render.render(write_still=True)
