"""Быстрый взгляд на модель с четырёх сторон: blender -b --factory-startup -P scripts/real/look.py -- <glb> <куда.png>"""
import sys, os; sys.path.insert(0, os.getcwd() + '/scripts/real'); from lab import *
from mathutils import Vector
glb, out = sys.argv[-2:]; sc = scene(24); bpy.ops.import_scene.gltf(filepath=glb)
ms = [o for o in sc.objects if o.type == 'MESH' and 'Icosphere' not in o.name]; bpy.context.view_layer.update()
P = [o.matrix_world @ Vector(c) for o in ms for c in o.bound_box]; lo = Vector([min(p[i] for p in P) for i in range(3)]); hi = Vector([max(p[i] for p in P) for i in range(3)]); print('габариты', (hi - lo)[:], [o.name for o in sc.objects], [a.name for a in bpy.data.actions])
m = (lo + hi) / 2; R = max(hi - lo) * 1.15; c = sc.camera; c.data.type = 'ORTHO'; c.data.ortho_scale = R; sc.render.resolution_x = sc.render.resolution_y = 480
bpy.data.objects['sun'].data.energy = 3; bpy.data.objects['sun'].rotation_euler = (.8, .2, .6); sc.render.film_transparent = False; sc.world.node_tree.nodes['Background'].inputs[0].default_value = (.5, .55, .6, 1)
sc.view_settings.view_transform = 'AgX'; sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_depth = '8'
for k, a in enumerate((0, 90, 215, -1)):
    if a < 0: c.location = m + Vector((0, 0, R * 2)); c.rotation_euler = (0, 0, 0)
    else: t = math.radians(a); c.location = m + Vector((math.sin(t), -math.cos(t), .12)) * R * 2; c.rotation_euler = (m - c.location).to_track_quat('-Z', 'Y').to_euler()
    sc.render.filepath = f'{out}_{k}.png'; bpy.ops.render.render(write_still=True)
