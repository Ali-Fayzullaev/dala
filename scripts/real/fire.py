"""Пламя симуляцией и костёр. blender -b --factory-startup -P scripts/real/fire.py -- <sim|draw|pit> <пиксели> <сэмплы> [кадры]
sim считает пламя в assets-src/fire, draw снимает кадры, pit снимает камни и поленья."""
import sys, os; sys.path.insert(0, os.getcwd() + '/scripts/real'); from lab import *
av = sys.argv[sys.argv.index('--') + 1:]; MODE, PX, SPP = av[0], int(av[1]), int(av[2]); FILE = SRC + '/fire/fire.blend'; os.makedirs(SRC + '/fire', exist_ok=True); os.makedirs(SRC + '/out/fire', exist_ok=True)
FIRST, LAST = 1, 130
def logs(mat):
    """Шалаш из поленьев: кора, трещины, обугленный верх."""
    rng = np.random.default_rng(3); out = []
    for i in range(7):
        a = i / 7 * 2 * math.pi + .3 * math.sin(i * 3); p, q = np.array([math.sin(a) * .40, math.cos(a) * .40, .05]), np.array([math.sin(a + 2.8) * .05, math.cos(a + 2.8) * .05, .33 + .05 * math.sin(i * 5)]); r = .045 + .014 * rng.random(); d = q - p; L = np.linalg.norm(d); d /= L; e = np.cross(d, [0, 0, 1]); e /= np.linalg.norm(e); f = np.cross(d, e)
        t, u = np.meshgrid(np.linspace(0, 1, 160), np.linspace(0, 2 * math.pi, 120, endpoint=False), indexing='ij'); q_ = np.stack([np.cos(u) * 2.2 + i * 9, np.sin(u) * 2.2, t * 2.2], -1).reshape(-1, 3); n = fbm(q_, 4).reshape(t.shape); cr = np.abs(fbm(q_ * [1.6, 1.6, .5] + 20, 4).reshape(t.shape) - .5); crack = np.exp(-(cr / .035) ** 2)
        end = np.minimum(1, np.minimum(t, 1 - t) / .012) ** .5; R_ = r * (1 + .28 * (n - .5) - .16 * crack) * end; P = p + d * (t * L)[..., None] + e * (np.cos(u) * R_)[..., None] + f * (np.sin(u) * R_)[..., None]
        burn = np.clip((t - .30 + .5 * (n - .5)) / .25, 0, 1)[..., None]; bark = np.array([.20, .125, .075]) * (.5 + n)[..., None]; col = bark * (1 - burn) + np.array([.022, .020, .019]) * (.6 + .9 * n)[..., None] * burn; col *= (1 - .6 * crack)[..., None]; out.append((P, col, crack, burn[..., 0])); grid(P, np.clip(col, .004, .8), mat, True, 'log')
    return out
if MODE == 'sim':
    bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; sc.frame_start, sc.frame_end = FIRST, LAST; sc.render.fps = 30
    for i, (x, y, r) in enumerate(((0, 0, .11), (.15, .05, .07), (-.14, .07, .075), (.04, -.13, .07), (-.07, -.08, .06))):
        bpy.ops.mesh.primitive_uv_sphere_add(radius=r, location=(x, y, .10), segments=16, ring_count=10); e = bpy.context.object; e.scale.z = .55; m = e.modifiers.new('f', 'FLUID'); m.fluid_type = 'FLOW'; f = m.flow_settings; f.flow_type = 'FIRE'; f.flow_behavior = 'INFLOW'; f.fuel_amount = .95; f.surface_distance = .6; f.use_initial_velocity = True; f.velocity_coord = (0, 0, .35); f.volume_density = 0
        t = bpy.data.textures.new(f'n{i}', 'CLOUDS'); t.noise_scale = .10; f.noise_texture = t; f.use_texture = True; f.texture_map_type = 'AUTO'; f.texture_size = .9
        for k in range(FIRST, LAST + 1, 5): f.texture_offset = k * .03 + i * 3; f.keyframe_insert('texture_offset', frame=k); f.fuel_amount = .55 + .5 * abs(math.sin(k * .11 + i * 1.9)); f.keyframe_insert('fuel_amount', frame=k)
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, .85)); d = bpy.context.object; d.name = 'box'; d.scale = (1.0, 1.0, 1.7); m = d.modifiers.new('d', 'FLUID'); m.fluid_type = 'DOMAIN'; s = m.domain_settings; s.domain_type = 'GAS'; s.resolution_max = 128; s.use_adaptive_domain = False; s.use_noise = False; s.vorticity = .35; s.burning_rate = .85; s.flame_smoke = 0; s.flame_vorticity = .55; s.flame_ignition = 1.3; s.flame_max_temp = 2.6; s.alpha = .6; s.beta = 1.6
    for b in ('use_collision_border_bottom', 'use_collision_border_front', 'use_collision_border_back', 'use_collision_border_left', 'use_collision_border_right', 'use_collision_border_top'): setattr(s, b, b.endswith('bottom'))
    s.cache_directory = SRC + '/fire/cache'; s.cache_type = 'ALL'; s.cache_frame_start, s.cache_frame_end = FIRST, LAST; bpy.ops.wm.save_as_mainfile(filepath=FILE); bpy.context.view_layer.objects.active = d; bpy.ops.fluid.bake_all(); bpy.ops.wm.save_as_mainfile(filepath=FILE); print('готово')
if MODE == 'draw':
    bpy.ops.wm.open_mainfile(filepath=FILE); sc = bpy.context.scene; sc.render.engine = 'CYCLES'; p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'OPTIX'; p.get_devices()
    for v in p.devices: v.use = v.type != 'CPU'
    sc.cycles.device = 'GPU'; sc.cycles.samples = SPP; sc.cycles.use_denoising = True; sc.render.film_transparent = True; sc.view_settings.view_transform = 'Raw'; im = sc.render.image_settings; im.file_format = 'OPEN_EXR'; im.color_mode = 'RGBA'; w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[1].default_value = 0
    for o in sc.objects: o.hide_render = o.name != 'box'
    m = bpy.data.materials.new('fire'); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear(); n = nt.nodes.new; out, em, at, rp, mu = n('ShaderNodeOutputMaterial'), n('ShaderNodeEmission'), n('ShaderNodeAttribute'), n('ShaderNodeValToRGB'), n('ShaderNodeMath'); at.attribute_name = 'flame'
    e = rp.color_ramp.elements; e[0].position, e[0].color = .0, (0, 0, 0, 1); e[1].position, e[1].color = 1., (1., .62, .22, 1)
    for x, c in ((.10, (.10, .008, .0005, 1)), (.30, (.55, .075, .004, 1)), (.55, (1., .26, .028, 1)), (.8, (1., .45, .09, 1))): k = e.new(x); k.color = c
    mu.operation = 'MULTIPLY'; mu.inputs[1].default_value = 34; nt.links.new(at.outputs['Fac'], rp.inputs[0]); nt.links.new(rp.outputs[0], em.inputs[0]); nt.links.new(at.outputs['Fac'], mu.inputs[0]); nt.links.new(mu.outputs[0], em.inputs[1]); nt.links.new(em.outputs[0], out.inputs['Volume']); b = sc.objects['box']; b.data.materials.clear(); b.data.materials.append(m)
    c = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(c); sc.camera = c; c.location = (0, -5, .95); c.rotation_euler = (math.pi / 2, 0, 0); c.data.sensor_fit = 'HORIZONTAL'; W, H = .66, 1.1; c.data.lens = 36 * 5 / W; c.data.shift_y = (H / 2 - .95) / W; sc.render.resolution_x = PX; sc.render.resolution_y = round(PX * H / W)
    for i in [int(x) for x in av[3].split(',')] if len(av) > 3 else range(40, 130, 2): sc.frame_set(i); sc.render.filepath = f'{SRC}/out/fire/{i:03d}.exr'; bpy.ops.render.render(write_still=True)
if MODE == 'pit':
    sc = scene(SPP); mat = material('pit', 0, .9); logs(mat); rng = np.random.default_rng(8)
    for i in range(13):
        a = i / 13 * 2 * math.pi + rng.uniform(-.08, .08); r = .115 + .05 * rng.random(); c0 = np.array([math.sin(a) * .62, math.cos(a) * .62, r * .45]); u, v = np.meshgrid(np.linspace(0, 2 * math.pi, 120, endpoint=False), np.linspace(0, math.pi, 70)); D = np.stack([np.cos(u) * np.sin(v), np.sin(u) * np.sin(v), np.cos(v)], -1); n = fbm(D.reshape(-1, 3) * 1.6 + i * 7, 4).reshape(u.shape); n2 = fbm(D.reshape(-1, 3) * 7 + i * 3, 4).reshape(u.shape)
        P = c0 + D * (r * (.72 + .62 * n + .10 * n2))[..., None] * [1.15, 1.05, .8]; soot = np.clip((D[..., 0] * -math.sin(a) + D[..., 1] * -math.cos(a)) * 1.2, 0, 1)[..., None]; col = np.array([.17, .155, .14]) * (.55 + .9 * n2)[..., None] * (1 - .75 * soot); grid(P, np.clip(col, .004, .8), mat, True, 'stone')
    g = np.linspace(-3, 3, 420); X, Y = np.meshgrid(g, g); q = np.stack([X * 3, Y * 3, X * 0], -1).reshape(-1, 3); n = fbm(q, 4).reshape(X.shape); n2 = fbm(q * 7, 3).reshape(X.shape); rr = np.hypot(X, Y); ash = np.clip(1.25 - rr / .6, 0, 1)[..., None]; col = np.array([.15, .115, .08]) * (.5 + n2)[..., None] * (1 - ash) + np.array([.10, .095, .09]) * ash * (.5 + n2)[..., None]; o = grid(np.stack([X, Y, .03 * (n - .5) + .012 * (n2 - .5) - .02], -1), col, mat, name='floor')
    bpy.data.objects['sun'].data.energy = 0; bg = sc.world.node_tree.nodes['Background']; card(sc, -1.6, 1.6, -.30, .75, 7, 1.5, PX, (0, -7))
    F = [bpy.data.objects.new('fire', bpy.data.lights.new('fire', 'POINT')) for _ in range(3)]
    for k, f in enumerate(F): sc.collection.objects.link(f); f.location = ((.0, .06, -.07)[k], (0, -.05, .06)[k], (.42, .62, .28)[k]); f.data.shadow_soft_size = .13; f.data.energy = 0
    for t in 'af':
        bg.inputs[0].default_value = (1, 1, 1, 1); bg.inputs[1].default_value = float(t == 'a')
        for f in F: f.data.energy = 60. * (t == 'f'); f.data.color = (1, 1, 1)
        sc.render.filepath = f'{SRC}/out/fire/pit_{t}.exr'; bpy.ops.render.render(write_still=True)
