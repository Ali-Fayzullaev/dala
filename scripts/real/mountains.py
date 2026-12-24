"""Горы: рендер веера рельефа в Cycles. Отдельно свет неба, отдельно солнце на двух высотах, отдельно даль.
blender -b --factory-startup -P scripts/real/mountains.py -- <имя> <ширина> <сэмплы> [снимки: sky,dist,метка:азимут:высота,...]"""
import bpy, sys, math, os, numpy as np
av = sys.argv[sys.argv.index('--') + 1:]; name, W, SPP = av[0], int(av[1]), int(av[2]); SHOTS = av[3].split(',') if len(av) > 3 else ['sky', 'sun1:-13:5', 'sun2:-13:11', 'dist']
R = os.getcwd().replace('\\', '/') + '/assets-src'
z = np.load(f'{R}/dem/{name}.npz'); H, C, az, ds, h0 = z['H'].astype(np.float64), z['C'].astype(np.float32) / 255, z['az'], z['ds'], float(z['h0'])
LO, HI, HALF = -1.5, 24.0, 60.0
n, m = H.shape
rng = np.random.default_rng(7); LAT = rng.random((512, 512)).astype(np.float32)
def vn(x, y):
    i, j = np.floor(x).astype(np.int64), np.floor(y).astype(np.int64); u, v = (x - i).astype(np.float32), (y - j).astype(np.float32)
    u, v = u * u * (3 - 2 * u), v * v * (3 - 2 * v); L = lambda a, b: LAT[a & 511, b & 511]
    return (L(i, j) * (1 - u) + L(i + 1, j) * u) * (1 - v) + (L(i, j + 1) * (1 - u) + L(i + 1, j + 1) * u) * v
A, D = np.meshgrid(np.radians(az), ds); X, Y = np.sin(A) * D, np.cos(A) * D
# уклон исходного рельефа
def slopes(H):
    dr = np.gradient(H, axis=0) / np.gradient(D, axis=0); da = np.gradient(H, axis=1) / np.maximum(np.gradient(A, axis=1) * D, .1)
    return dr, da
dr, da = slopes(H); steep = np.clip(np.hypot(dr, da), 0, 1.6)
# мелкий рельеф, которого нет в карте 30 м: острые гребешки, растут с крутизной
det = np.zeros_like(H, dtype=np.float32); a, f = 1., 1 / 150.
wx, wy = X + 60 * vn(X / 210 + 9, Y / 210), Y + 60 * vn(X / 210, Y / 210 + 31)
amp = 0
for o in range(6):
    r = 1 - np.abs(2 * vn(wx * f + o * 17.3, wy * f - o * 9.1) - 1); det += a * r * r; amp += a; a *= .52; f *= 2.07
det = det / amp - .45
rough = np.clip((steep - .18) / .5, 0, 1); H2 = H + det * (3 + 62 * rough) * np.clip((D - 500) / 2500, 0, 1)
curve = D * D / (2 * 6371000) * .87
EX = 1.5  # высоты растянуты в полтора раза: так горы видит длиннофокусный объектив
Z = (H2 - h0) * np.where(H2 > h0, EX, 1) - curve - 1.6
dr2, da2 = slopes(H2)
# снимок сделан днём: солнце с юго-востока, высота 63 градуса. Убираем его тени из цвета
head = math.radians(float(z['head'])); sa, se = math.radians(150) - head, math.radians(63)
s = np.array([math.sin(sa) * math.cos(se), math.cos(sa) * math.cos(se), math.sin(se)])
gx = dr * np.sin(A) + da * np.cos(A); gy = dr * np.cos(A) - da * np.sin(A); k = 1 / np.sqrt(1 + gx * gx + gy * gy)
cosi = np.clip((-gx * s[0] - gy * s[1] + s[2]) * k, .12, 1)
lin = np.clip(C, 0, 1) ** 2.2; alb = lin / (.25 + .75 * cosi / s[2])[..., None]
lum = alb @ np.array([.3, .59, .11], np.float32)
snow = np.clip((lum - .30) / .25, 0, 1)
# рёбра породы режут снег, пятна делают склон неоднородным
nz = vn(wx / 37, wy / 37) * .6 + vn(wx / 13 + 5, wy / 13) * .4
st2 = np.hypot(dr2, da2); cut = np.clip((st2 - .85) / .45 + (nz - .5) * 1.1, 0, 1)
rock = np.stack([.085 + .05 * nz, .078 + .042 * nz, .070 + .035 * nz], -1)
alb = np.clip(alb, .012, .80) * (.72 + .56 * nz)[..., None]
alb = alb * (1 - (snow * cut)[..., None]) + rock * (snow * cut)[..., None]
alb[..., 2] *= .93
# пашни у подножия превращаем в степь: на равнине цвет ровнее и суше
flat = (np.clip(1 - steep / .10, 0, 1) * np.clip((16000 - D) / 5000, 0, 1))[..., None]; st = np.array([.155, .125, .058]) * (.75 + .5 * vn(X / 420, Y / 420))[..., None] * (.8 + .4 * nz)[..., None]; alb = alb * (1 - .85 * flat) + st * .85 * flat
print('снег %.2f' % snow.mean(), 'цвет', alb.mean((0, 1)))
me = bpy.data.meshes.new('t'); V = np.stack([X, Y, Z], -1).reshape(-1, 3).astype(np.float32)
q = (np.arange(n - 1)[:, None] * m + np.arange(m - 1)[None]).ravel(); F = np.stack([q, q + 1, q + m + 1, q + m], -1).astype(np.int32)
me.vertices.add(len(V)); me.vertices.foreach_set('co', V.ravel()); me.loops.add(F.size); me.loops.foreach_set('vertex_index', F.ravel())
me.polygons.add(len(F)); me.polygons.foreach_set('loop_start', np.arange(0, F.size, 4, dtype=np.int32)); me.polygons.foreach_set('loop_total', np.full(len(F), 4, np.int32))
me.polygons.foreach_set('use_smooth', np.ones(len(F), bool)); ca = me.color_attributes.new('c', 'FLOAT_COLOR', 'POINT')
cc = np.ones((len(V), 4), np.float32); cc[:, :3] = alb.reshape(-1, 3); ca.data.foreach_set('color', cc.ravel()); me.update()
sc = bpy.context.scene
for o in list(sc.objects): bpy.data.objects.remove(o)
ob = bpy.data.objects.new('t', me); sc.collection.objects.link(ob)
mt = bpy.data.materials.new('m'); mt.use_nodes = True; nt = mt.node_tree; nt.nodes.clear()
out, dif, at = nt.nodes.new('ShaderNodeOutputMaterial'), nt.nodes.new('ShaderNodeBsdfDiffuse'), nt.nodes.new('ShaderNodeAttribute'); at.attribute_name = 'c'; dif.inputs['Roughness'].default_value = 1
nt.links.new(at.outputs['Color'], dif.inputs['Color']); nt.links.new(dif.outputs[0], out.inputs['Surface']); me.materials.append(mt)
cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); sc.collection.objects.link(cam); sc.camera = cam; cam.rotation_euler = (math.pi / 2, 0, 0)
cd = cam.data; cd.type = 'PANO'; cd.panorama_type = 'EQUIRECTANGULAR'; cd.latitude_min, cd.latitude_max = math.radians(LO), math.radians(HI); cd.longitude_min, cd.longitude_max = math.radians(-HALF), math.radians(HALF); cd.clip_end = 1e6; cd.clip_start = 1
sc.render.engine = 'CYCLES'; p = bpy.context.preferences.addons['cycles'].preferences
for t in ('OPTIX', 'CUDA'):
    try: p.compute_device_type = t; p.get_devices(); break
    except Exception: pass
for d in p.devices: d.use = d.type != 'CPU'
cy = sc.cycles; cy.device = 'GPU'; cy.samples = SPP; cy.use_denoising = True; cy.max_bounces = 3; cy.diffuse_bounces = 2; cy.use_adaptive_sampling = True
try: cy.denoiser = 'OPENIMAGEDENOISE'
except Exception: pass
sc.render.film_transparent = True; sc.render.resolution_x = W; sc.render.resolution_y = round(W * (HI - LO) / (2 * HALF)); sc.render.resolution_percentage = 100
sc.view_settings.view_transform = 'Raw'; ims = sc.render.image_settings; ims.file_format = 'OPEN_EXR'; ims.color_depth = '16'; ims.color_mode = 'RGBA'
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; bg = w.node_tree.nodes['Background']
su = bpy.data.objects.new('s', bpy.data.lights.new('s', 'SUN')); sc.collection.objects.link(su); su.data.angle = math.radians(.6)
def shot(tag, sky, sun, el, az=-13.):
    bg.inputs[0].default_value = (1, 1, 1, 1); bg.inputs[1].default_value = sky; su.data.energy = sun * math.pi
    su.rotation_euler = (math.radians(90 - el), 0, math.radians(180 - az)); sc.render.filepath = f'{R}/out/{name}_{tag}.exr'; bpy.ops.render.render(write_still=True)
for s_ in SHOTS:
    if s_ == 'sky': shot('sky', 1, 0, 5)
    elif ':' in s_: t_, a_, e_ = s_.split(':'); shot(t_, 0, 1, float(e_), float(a_))
if 'dist' not in SHOTS: sys.exit()
# даль: логарифм расстояния излучением
em = nt.nodes.new('ShaderNodeEmission'); cdn = nt.nodes.new('ShaderNodeCameraData'); nt.links.new(cdn.outputs['View Distance'], em.inputs['Strength']); nt.links.new(em.outputs[0], out.inputs['Surface'])
cy.samples = 1; cy.use_denoising = False; ims.color_depth = '32'; shot('dist', 0, 0, 5)
