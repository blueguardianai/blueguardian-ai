# Renders one Lab prototype for the app and the website (Blender, background mode, EEVEE).
#   blender -b --factory-startup --python lab3d/render.py -- model.glb out.jpg '{"env": "water", ...}'
# The model comes from Sculta (lab3d/<id>.sculta) as glTF, in metres. Parts named scene_* are scenery.
# Options (all lengths in millimetres, like the Sculta scripts):
#   env      studio | water | sand | under      the backdrop
#   water    [x0, y0, x1, y1, z]                a water surface over that rectangle (water and under)
#   az, el   camera direction in degrees        default -38, 24
#   zoom     <1 closer, >1 further              default 1
#   focus    [x, y, z]                          point to frame instead of the model's centre
#   floor    z                                  floor height (default: under the model)
#   haze     how far the underwater fog reaches, in camera distances (default 5)
import bpy, sys, json, math
from mathutils import Vector

argv = sys.argv[sys.argv.index('--') + 1:]
glb, out, opt = argv[0], argv[1], json.loads(argv[2] if len(argv) > 2 else '{}')
env = opt.get('env', 'studio')
MM = 0.001

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=glb)
sc = bpy.context.scene
objs = [o for o in sc.objects if o.type == 'MESH']
device = [o for o in objs if not o.name.startswith('scene_')] or objs

# Framing: the device's bounding box (scenery may run off the edges).
pts = [o.matrix_world @ Vector(c) for o in device for c in o.bound_box]
lo = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
hi = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
centre = Vector(opt['focus']) * MM if 'focus' in opt else (lo + hi) / 2
radius = (hi - lo).length / 2

def material(name, color, rough=0.5, metal=0.0, alpha=1.0, bump=0.0, bump_scale=40.0, emit=None):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*color, 1)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    if alpha < 1:
        b.inputs['Alpha'].default_value = alpha
        m.surface_render_method = 'BLENDED'
    if emit:
        b.inputs['Emission Color'].default_value = (*emit, 1)
        b.inputs['Emission Strength'].default_value = 1.0
    if bump:
        tex = nt.nodes.new('ShaderNodeTexNoise')
        tex.inputs['Scale'].default_value = bump_scale
        tex.inputs['Detail'].default_value = 6
        bn = nt.nodes.new('ShaderNodeBump')
        bn.inputs['Strength'].default_value = bump
        nt.links.new(tex.outputs['Fac'], bn.inputs['Height'])
        nt.links.new(bn.outputs['Normal'], b.inputs['Normal'])
    return m

def plane(name, x0, y0, x1, y1, z, mat):
    bpy.ops.mesh.primitive_plane_add(size=1, location=((x0 + x1) / 2 * MM, (y0 + y1) / 2 * MM, z * MM))
    p = bpy.context.object
    p.name = name
    p.scale = ((x1 - x0) * MM, (y1 - y0) * MM, 1)
    p.data.materials.append(mat)
    return p

# Backdrop: a large floor, a world colour, and the water surface.
floor_z = opt.get('floor', lo.z / MM - 0.5)
world = bpy.data.worlds.new('world')
sc.world = world
world.use_nodes = True
bg = world.node_tree.nodes['Background']
if env == 'under':
    # Deep blue below, lighter towards the surface (EEVEE in background mode has no world volume:
    # the haze is a depth fog added to every material after the camera is placed).
    wt = world.node_tree
    tc = wt.nodes.new('ShaderNodeTexCoord')
    sep = wt.nodes.new('ShaderNodeSeparateXYZ')
    ramp = wt.nodes.new('ShaderNodeValToRGB')
    ramp.color_ramp.elements[0].position, ramp.color_ramp.elements[0].color = 0.45, (0.01, 0.10, 0.17, 1)
    ramp.color_ramp.elements[1].position, ramp.color_ramp.elements[1].color = 0.75, (0.10, 0.42, 0.50, 1)
    mr = wt.nodes.new('ShaderNodeMapRange')
    mr.inputs['From Min'].default_value, mr.inputs['From Max'].default_value = -1, 1
    wt.links.new(tc.outputs['Generated'], sep.inputs['Vector'])
    wt.links.new(sep.outputs['Z'], mr.inputs['Value'])
    wt.links.new(mr.outputs['Result'], ramp.inputs['Fac'])
    wt.links.new(ramp.outputs['Color'], bg.inputs['Color'])
    bg.inputs['Strength'].default_value = 1.0
    plane('floor', -20000, -20000, 20000, 20000, floor_z, material('seabed', (0.80, 0.68, 0.48), rough=0.95, bump=0.25, bump_scale=60))
else:
    bg.inputs['Color'].default_value = (0.86, 0.90, 0.96, 1)
    bg.inputs['Strength'].default_value = 0.7
    if env == 'sand':
        plane('floor', -20000, -20000, 20000, 20000, floor_z, material('sand', (0.86, 0.74, 0.52), rough=0.95, bump=0.35, bump_scale=90))
    else:
        plane('floor', -20000, -20000, 20000, 20000, floor_z, material('floor', (0.90, 0.92, 0.95), rough=0.8))
if 'water' in opt:
    x0, y0, x1, y1, z = opt['water']
    if env == 'under':  # seen from below: the surface shimmers above
        surface = plane('surface', x0, y0, x1, y1, z, material('surface', (0.55, 0.85, 0.95), rough=0.15, alpha=0.6, bump=0.5, bump_scale=12))
        surface.visible_shadow = False
    else:
        plane('water', x0, y0, x1, y1, z, material('water', (0.02, 0.30, 0.62), rough=0.03, alpha=0.86, bump=0.3, bump_scale=26))

# Light: a soft sun from the upper left and the sky.
sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
sc.collection.objects.link(sun)
sun.data.energy = 5.0 if env != 'under' else 3.5
sun.data.angle = math.radians(6)
sun.rotation_euler = (math.radians(38), math.radians(-18), math.radians(-30))
if env == 'under':
    sun.data.color = (0.75, 0.95, 1.0)

# Camera: from the given direction, far enough to fit the device.
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
sc.collection.objects.link(cam)
sc.camera = cam
cam.data.lens = 50
cam.data.sensor_fit = 'VERTICAL'
cam.data.sensor_height = 24
az, el = math.radians(opt.get('az', -38)), math.radians(opt.get('el', 24))
fov = 2 * math.atan(12 / 50)
dist = radius / math.sin(fov / 2) * opt.get('zoom', 1.0) * 0.82
d = Vector((math.cos(el) * math.sin(az), -math.cos(el) * math.cos(az), math.sin(el)))
cam.location = centre + d * dist
cam.rotation_euler = (centre - cam.location).to_track_quat('-Z', 'Y').to_euler()
cam.data.clip_start = dist / 100
cam.data.clip_end = dist * 100
if env == 'under':
    fog = (0.05, 0.30, 0.38)
    for m in bpy.data.materials:
        if not m.node_tree:
            continue
        nt = m.node_tree
        mout = next(n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL')
        link = mout.inputs['Surface'].links[0]
        src = link.from_socket
        nt.links.remove(link)
        em = nt.nodes.new('ShaderNodeEmission')
        em.inputs['Color'].default_value = (*fog, 1)
        cd = nt.nodes.new('ShaderNodeCameraData')
        mr = nt.nodes.new('ShaderNodeMapRange')
        mr.inputs['From Min'].default_value = dist * 0.7
        mr.inputs['From Max'].default_value = dist * opt.get('haze', 5)
        mr.inputs['To Max'].default_value = 0.92
        mix = nt.nodes.new('ShaderNodeMixShader')
        nt.links.new(cd.outputs['View Distance'], mr.inputs['Value'])
        nt.links.new(mr.outputs['Result'], mix.inputs['Fac'])
        nt.links.new(src, mix.inputs[1])
        nt.links.new(em.outputs['Emission'], mix.inputs[2])
        nt.links.new(mix.outputs['Shader'], mout.inputs['Surface'])
if opt.get('dof'):
    cam.data.dof.use_dof = True
    cam.data.dof.focus_distance = dist
    cam.data.dof.aperture_fstop = opt['dof']

# Render: EEVEE with ray tracing, 1120 × 700 like the other Lab pictures.
sc.render.engine = 'BLENDER_EEVEE'
sc.eevee.taa_render_samples = 96
sc.eevee.use_raytracing = True
sc.eevee.use_shadows = True
sc.render.resolution_x, sc.render.resolution_y = opt.get('size', [1120, 700])
sc.render.film_transparent = False
sc.view_settings.view_transform = opt.get('view', 'Khronos PBR Neutral')
sc.view_settings.look = opt.get('look', 'None')
sc.view_settings.exposure = opt.get('exposure', -0.3)
sc.render.image_settings.file_format = 'JPEG'
sc.render.image_settings.quality = 88
sc.render.filepath = out
bpy.ops.render.render(write_still=True)
print('RENDERED', out)
