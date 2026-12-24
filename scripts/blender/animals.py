# Готовит животное: склеить, сгладить, покрасить вершины, оставить нужные клипы, измерить шаг, выгрузить GLB.
# blender --background --python scripts/blender/animals.py -- имя вход.glb выход.glb
import bpy, sys, json, math
from mathutils import Vector

name, src, out = sys.argv[sys.argv.index('--') + 1:]
KEEP = {
    'horse': ['Walk', 'Gallop', 'Eating', 'Idle', 'Idle_Headlow'],
    'cow': ['Eating', 'Idle', 'Walk'],
    'hare': ['Bunny_idle', 'Bunny_walk'],
    'hawk': ['Fly'],
}[name]
# альфа вершины = признак части: 1 грива и хвост, 0.5 копыта, рога и глаза, 0 шерсть
PAINT = {
    'horse': {'Main': ((.30, .165, .085), 0), 'Main_Dark': ((.20, .105, .06), 0), 'Main_Light': ((.36, .21, .12), 0), 'Hair': ((.055, .04, .04), 1),
              'Muzzle': ((.13, .085, .075), 0), 'Hooves': ((.07, .055, .05), .5), 'Eye_Black': ((.01, .01, .012), .5), 'Eye_White': ((.05, .035, .03), .5)},
    'cow': {'Main': ((.36, .15, .07), 0), 'Main_Light': ((.78, .69, .58), 0), 'Muzzle': ((.42, .26, .22), 0), 'Hooves': ((.12, .09, .08), .5),
            'Eye_Black': ((.01, .01, .012), .5), 'Eye_White': ((.10, .07, .06), .5), 'Horns': ((.62, .54, .42), .5)},
    'hare': {'Fur': ((.42, .30, .19), 0), 'Fur_white': ((.80, .72, .62), 0), 'Black': ((.02, .015, .015), .5)},
}

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
meshes = [o for o in bpy.data.objects if o.type == 'MESH' and any(m.type == 'ARMATURE' for m in o.modifiers)]
for o in [o for o in bpy.data.objects if o.type == 'MESH' and o not in meshes]:
    bpy.data.objects.remove(o)

if name == 'hawk':
    img = next(i for i in bpy.data.images if i.size[0] > 0)
    W, H = img.size
    px = img.pixels[:]

def eagle(c):
    # из ястреба беркут: тёмно-бурый, маховые почти чёрные, затылок золотистый, лапы и клюв жёлтые
    l = c[0] * .3 + c[1] * .59 + c[2] * .11
    if c[0] > .45 and c[1] > .35 and c[2] < .25: return (.50, .33, .06), .5
    grey = abs(c[0] - c[2]) < .06 and l > .3
    if grey: return (.42, .26, .11), 0
    return tuple(Vector((.085, .048, .028)).lerp(Vector((.24, .145, .075)), min(1, l * 1.5))), 0

for o in meshes:
    me = o.data
    ca = me.color_attributes.new('Paint', 'FLOAT_COLOR', 'POINT')
    val = [None] * len(me.vertices)
    if name == 'hawk':
        uv = me.uv_layers.active.data
        for lp in me.loops:
            u = uv[lp.index].uv
            i = (int(min(max(u.y % 1, 0), .9999) * H) * W + int(min(max(u.x % 1, 0), .9999) * W)) * 4
            val[lp.vertex_index] = eagle(px[i:i + 3])
    else:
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
bpy.ops.object.mode_set(mode='OBJECT')
if body.data.has_custom_normals: bpy.ops.mesh.customdata_custom_splitnormals_clear()

if name != 'hawk':
    # квадраты сглаживаются ровнее треугольников
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.tris_convert_to_quads(face_threshold=math.radians(45), shape_threshold=math.radians(45))
    bpy.ops.object.mode_set(mode='OBJECT')
    s = body.modifiers.new('sub', 'SUBSURF'); s.levels = 1; s.render_levels = 1
    while body.modifiers[0].name != 'sub': bpy.ops.object.modifier_move_up(modifier='sub')
    bpy.ops.object.modifier_apply(modifier='sub')
bpy.ops.object.shade_smooth()

mat = bpy.data.materials.new(name)
mat.use_nodes = True
nt = mat.node_tree
ca = nt.nodes.new('ShaderNodeVertexColor'); ca.layer_name = 'Paint'
nt.links.new(ca.outputs['Color'], nt.nodes['Principled BSDF'].inputs['Base Color'])
body.data.materials.clear(); body.data.materials.append(mat)
for p in body.data.polygons: p.material_index = 0
while body.data.uv_layers: body.data.uv_layers.remove(body.data.uv_layers[0])
body.data.color_attributes.active_color = body.data.color_attributes['Paint']
body.name = name

short = lambda a: a.name.split('|')[-1].split('.')[0]
if arm.animation_data:
    for t in list(arm.animation_data.nla_tracks): arm.animation_data.nla_tracks.remove(t)
else: arm.animation_data_create()
seen = {}
for a in list(bpy.data.actions):
    if short(a) in KEEP and short(a) not in seen: seen[short(a)] = a
for a in list(bpy.data.actions):
    if a not in seen.values(): bpy.data.actions.remove(a)
for n, a in seen.items(): a.name = n

sc = bpy.context.scene
fps = sc.render.fps
info = {'fps': fps, 'tris': sum(len(p.vertices) - 2 for p in body.data.polygons), 'verts': len(body.data.vertices), 'clips': {}}

def verts():
    dg = bpy.context.evaluated_depsgraph_get(); e = body.evaluated_get(dg); me = e.to_mesh()
    r = [e.matrix_world @ v.co for v in me.vertices]; e.to_mesh_clear(); return r

for n, a in seen.items():
    arm.animation_data.action = a
    if a.slots: arm.animation_data.action_slot = a.slots[0]
    f0, f1 = int(a.frame_range[0]), int(round(a.frame_range[1]))
    fast = n in ('Walk', 'Gallop', 'Bunny_walk')
    rows = []
    for f in range(f0, f1 + 1, 1 if fast else 6):
        sc.frame_set(f); rows.append(verts())
    lo = [min(v[i] for r in rows for v in r) for i in range(3)]
    hi = [max(v[i] for r in rows for v in r) for i in range(3)]
    d = {'frames': f1 - f0, 'lo': [round(x, 2) for x in lo], 'hi': [round(x, 2) for x in hi]}
    if fast:
        # скорость опоры: самые низкие вершины едут назад ровно с нужной скоростью
        h = hi[2] - lo[2]; sp = []
        for i in range(len(rows) - 1):
            sp += [(rows[i + 1][k].y - rows[i][k].y) * fps for k, v in enumerate(rows[i]) if v.z < lo[2] + h * .03 and rows[i + 1][k].z < lo[2] + h * .03]
        sp.sort()
        if sp: d['speed'] = [round(sp[len(sp) * q // 4], 2) for q in (1, 2, 3)]
    info['clips'][n] = d
print('ИТОГ', name, json.dumps(info, ensure_ascii=False))

arm.animation_data.action = None
for n, a in seen.items():
    t = arm.animation_data.nla_tracks.new(); t.name = n
    st = t.strips.new(n, int(a.frame_range[0]), a); st.name = n
bpy.ops.object.select_all(action='DESELECT'); arm.select_set(True); body.select_set(True)
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', use_selection=True, export_animations=True, export_animation_mode='NLA_TRACKS',
    export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_texcoords=False, export_materials='EXPORT', export_skins=True, export_morph=False,
    export_optimize_animation_size=True, export_yup=True)
