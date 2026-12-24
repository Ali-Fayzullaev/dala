"""Корова на пастбище: blender -b --factory-startup -P scripts/real/cow.py -- <пиксели> <сэмплы>  ->  out/cow/{0,1}"""
import sys, os; sys.path.insert(0, os.getcwd() + '/scripts/real'); from lab import *
av = sys.argv[sys.argv.index('--') + 1:]; PX, SPP = int(av[0]), int(av[1]); sc = scene(SPP); bpy.ops.import_scene.gltf(filepath=SRC + '/grab/cow/m.glb'); o = next(o for o in sc.objects if o.type == 'MESH')
bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o; bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM'); bpy.ops.object.transform_apply()
co = np.empty(len(o.data.vertices) * 3, np.float32); o.data.vertices.foreach_get('co', co); co = co.reshape(-1, 3); print('габарит', co.min(0), co.max(0)); k = 1.35 / (co[:, 2].max() - co[:, 2].min()); co = (co - [(co[:, 0].min() + co[:, 0].max()) / 2, (co[:, 1].min() + co[:, 1].max()) / 2, co[:, 2].min()]) * k; o.data.vertices.foreach_set('co', co.astype(np.float32).ravel()); o.data.update()
for m in o.data.materials:
    nt = m.node_tree; b = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'); b.inputs['Metallic'].default_value = 0; [nt.links.remove(l) for l in list(b.inputs['Metallic'].links) + list(b.inputs['Roughness'].links)]; b.inputs['Roughness'].default_value = .75
    l = b.inputs['Base Color'].links
    if l: src = l[0].from_socket; x = nt.nodes.new('ShaderNodeMix'); x.data_type = 'RGBA'; x.blend_type = 'MULTIPLY'; x.inputs[0].default_value = 1; x.inputs[7].default_value = (.62, .36, .22, 1); nt.links.new(src, x.inputs[6]); nt.links.new(x.outputs[2], b.inputs['Base Color'])
g = ground((.12, .11, .05)); W = 3.2; H = 1.9; os.makedirs(SRC + '/out/cow', exist_ok=True)
for i, a in enumerate((70, -125)): o.rotation_euler = (0, 0, math.radians(a)); card(sc, -W / 2, W / 2, -.12, H - .12, 26, 1.5, PX, (0, -26)); shoot(sc, f'cow/{i}', 36, -106)
