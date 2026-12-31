"""PROTOTYPE, throwaway (issue #36). Dresses one downloaded body in the clothes agreed in #27 and writes a GLB.

python dress.py quaternius <Male.glb> <out.glb>
python dress.py makehuman <skin.png> <out.glb>     (needs MPFB installed for Blender's Python module)
"""
import sys
import bpy, bmesh
from mathutils import Vector

which, source, out = sys.argv[1:4]
bpy.ops.wm.read_factory_settings(use_empty=True)


def quaternius():
    bpy.ops.import_scene.gltf(filepath=source)
    rig = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
    body = next(o for o in bpy.data.objects if o.type == 'MESH' and 'Body' in o.data.name)
    images = {n.image.name: n.image for n in body.data.materials[0].node_tree.nodes if n.type == 'TEX_IMAGE' and n.image}
    colour = next(i for n, i in images.items() if 'BaseColor' in n)
    normal = next(i for n, i in images.items() if 'Normal' in n)
    return rig, body, colour, normal


def makehuman():
    import addon_utils
    name = 'bl_ext.user_default.mpfb'
    addon_utils.enable(name, default_set=True)
    import importlib
    HumanService = importlib.import_module(name + '.services.humanservice').HumanService
    TargetService = importlib.import_module(name + '.services.targetservice').TargetService
    macro = TargetService.get_default_macro_info_dict()
    macro.update(gender=1.0, age=0.5, muscle=0.68, weight=0.45, height=0.55, proportions=0.7)
    macro['race'] = dict(asian=0.0, caucasian=1.0, african=0.0)
    body = HumanService.create_human(macro_detail_dict=macro)
    rig = HumanService.add_builtin_rig(body, 'game_engine')
    bpy.context.view_layer.objects.active = body
    if body.data.shape_keys:
        bpy.ops.object.shape_key_remove(all=True, apply_mix=True)
    eye = body.vertex_groups['joint-l-eye'].index
    spots = [v.co.z for v in body.data.vertices if any(g.group == eye for g in v.groups)]
    global EYES
    EYES = sum(spots) / len(spots)
    print('EYES', EYES)
    # Drop the helper geometry that clothes are fitted to.
    keep = body.vertex_groups['body'].index
    bm = bmesh.new()
    bm.from_mesh(body.data)
    deform = bm.verts.layers.deform.active
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if keep not in v[deform]], context='VERTS')
    bm.to_mesh(body.data)
    for m in [m for m in body.modifiers if m.type != 'ARMATURE']:
        body.modifiers.remove(m)
    bones = {b.name for b in rig.data.bones}
    for g in [g for g in body.vertex_groups if g.name not in bones]:
        body.vertex_groups.remove(g)
    thin = body.modifiers.new('thin', 'DECIMATE')
    thin.ratio = 0.45
    bpy.ops.object.modifier_move_to_index(modifier='thin', index=0)
    bpy.ops.object.modifier_apply(modifier='thin')
    return rig, body, bpy.data.images.load(source), None


EYES = 1.686  # Quaternius
rig, body, colour, normal = {'quaternius': quaternius, 'makehuman': makehuman}[which]()
for o in list(bpy.data.objects):
    if o not in (rig, body):
        bpy.data.objects.remove(o)
bpy.context.view_layer.update()

# ---- materials ----
body.data.materials.clear()
SKIN, SHIRT, STRIPE, SHORTS, HARNESS = range(5)
for name in ('skin', 'shirt', 'stripe', 'shorts', 'harness'):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    body.data.materials.append(m)
nodes, links = body.data.materials[0].node_tree.nodes, body.data.materials[0].node_tree.links
shader = next(n for n in nodes if n.type == 'BSDF_PRINCIPLED')
colour.scale(1024, 1024)
picture = nodes.new('ShaderNodeTexImage')
picture.image = colour
links.new(picture.outputs['Color'], shader.inputs['Base Color'])
if normal:
    normal.scale(1024, 1024)
    picture = nodes.new('ShaderNodeTexImage')
    picture.image = normal
    normal.colorspace_settings.name = 'Non-Color'
    bump = nodes.new('ShaderNodeNormalMap')
    links.new(picture.outputs['Color'], bump.inputs['Color'])
    links.new(bump.outputs['Normal'], shader.inputs['Normal'])

# ---- where the clothes end, measured from the skeleton ----
to_body = body.matrix_world.inverted() @ rig.matrix_world
bone = lambda name: to_body @ rig.data.bones[name].head_local
up = (to_body.to_3x3() @ Vector((0, 0, 1))).normalized()
hips, neck = bone('thigh_l').lerp(bone('thigh_r'), 0.5), bone('neck_01')
height = lambda p: (p - hips).dot(up) / (neck - hips).dot(up)
size = (neck - hips).length / 0.5  # clothes are thicker on a bigger scale
at_level = lambda t: hips + up * (neck - hips).dot(up) * t
knee = height(bone('calf_l').lerp(bone('calf_r'), 0.5))
HEM, WAIST, RIBS, STRIPE_LOW, STRIPE_HIGH, COLLAR = knee * 0.72, 0.12, 0.33, 0.53, 0.61, 1.0
BELT = WAIST - 0.05

names = {g.index: g.name for g in body.vertex_groups}
bm = bmesh.new()
bm.from_mesh(body.data)
deform = bm.verts.layers.deform.active
ARM = ('upperarm', 'lowerarm', 'hand', 'thumb', 'index', 'middle', 'ring', 'pinky')


def part(v):
    if not v[deform]:
        return 'torso'
    name = names.get(max(v[deform].items(), key=lambda w: w[1])[0], '')
    return ('arm_' + name[-1]) if name.startswith(ARM) else 'torso'


def cut(point, direction, where):
    faces = [f for f in bm.faces if any(part(v).startswith(where) for v in f.verts)]
    geom = list({e for f in faces for e in f.edges}) + list({v for f in faces for v in f.verts}) + faces
    bmesh.ops.bisect_plane(bm, geom=geom, plane_co=point, plane_no=direction, dist=1e-5)


LEVELS = (HEM, BELT, WAIST, RIBS, STRIPE_LOW, STRIPE_HIGH)
for level in (HEM, BELT, WAIST, RIBS, STRIPE_LOW, STRIPE_HIGH):
    cut(at_level(level), up, 'torso')
# The collar is higher at the back.
front = (bone('ball_l') - bone('foot_l'))
front = (front - up * front.dot(up)).normalized()
collar_way = (up + front * 0.45).normalized()
collar_at = at_level(COLLAR) + up * 0.03 * size
cut(collar_at, collar_way, 'torso')
cuffs = {}
for s in 'lr':
    shoulder, elbow = bone('upperarm_' + s), bone('lowerarm_' + s)
    cuffs[s] = (shoulder.lerp(elbow, 0.62), (elbow - shoulder).normalized())
    cut(*cuffs[s], 'arm_' + s)


def region(f):
    c = f.calc_center_median()
    kinds = [part(v) for v in f.verts]
    arm = max(set(kinds), key=kinds.count)
    if arm != 'torso':
        at, way = cuffs[arm[-1]]
        return SHIRT if (c - at).dot(way) < 0 else SKIN
    level = height(c)
    if level < HEM or (c - collar_at).dot(collar_way) > 0:
        return SKIN
    if level < WAIST:
        return SHORTS
    return STRIPE if STRIPE_LOW < level < STRIPE_HIGH else SHIRT


bm.normal_update()
regions = {f: region(f) for f in bm.faces}
for f, r in regions.items():
    f.material_index = SKIN


def shell(faces, thickness, smoothing, material=None):
    made = bmesh.ops.duplicate(bm, geom=list(faces) + list({v for f in faces for v in f.verts}) + list({e for f in faces for e in f.edges}))
    copies = {a: b for a, b in made['face_map'].items() if isinstance(a, bmesh.types.BMFace)}
    new = [g for g in made['geom'] if isinstance(g, bmesh.types.BMFace)]
    for f in faces:
        copies[f].material_index = regions[f] if material is None else material
    verts = list({v for f in new for v in f.verts})
    # Neighbouring faces that only met at a texture seam have to move together.
    bmesh.ops.remove_doubles(bm, verts=verts, dist=1e-5 * size)
    new = [f for f in new if f.is_valid]
    verts = list({v for f in new for v in f.verts})
    edge = [e for e in {e for f in new for e in f.edges} if e.is_boundary]
    rim = {v for e in edge for v in e.verts}
    inner = [v for v in verts if v not in rim]
    level_ones = {v: height(v.co) for v in inner if any(abs(height(v.co) - l) < 1e-4 for l in LEVELS)}
    for _ in range(smoothing):
        bmesh.ops.smooth_vert(bm, verts=inner, factor=0.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
    # The seams stay level.
    for v, level in level_ones.items():
        v.co += up * (level - height(v.co)) * (neck - hips).dot(up)
    for f in new:
        f.normal_update()
    normals = {v: sum((f.normal * f.calc_area() for f in v.link_faces), Vector()).normalized() for v in verts}
    for v in verts:
        v.co += normals[v] * thickness * size
    # Turn the edges in, so that the cloth has a visible thickness.
    turned = bmesh.ops.extrude_edge_only(bm, edges=edge)['geom']
    for v in [g for g in turned if isinstance(g, bmesh.types.BMVert)]:
        near = min(rim, key=lambda r: (r.co - v.co).length_squared)
        v.co -= normals[near] * thickness * 1.3 * size


body_faces = list(regions)
torso_band = [f for f in body_faces if regions[f] in (SHIRT, STRIPE, SHORTS)
              and BELT <= height(f.calc_center_median()) <= RIBS and all(part(v) == 'torso' for v in f.verts)]
shell([f for f in body_faces if regions[f] in (SHIRT, STRIPE)], 0.007, 4)
shell([f for f in body_faces if regions[f] == SHORTS], 0.011, 5)
shell(torso_band, 0.018, 6, HARNESS)
# The skin under the clothes is never seen, apart from a little at their edges.
# The top of the skull makes room for the cap.
above = to_body @ Vector((0, 0, 0))
crown = [v for v in bm.verts if v.is_valid and part(v) == 'torso' and v.co.dot(up) > (body.matrix_world.inverted() @ Vector((0, 0, EYES + 0.042))).dot(up)]
centre = sum((v.co for v in crown), Vector()) / len(crown)
for v in crown:
    v.co = centre + (v.co - centre) * 0.88 - up * 0.004 * size
near_skin = {n for f in body_faces if regions[f] == SKIN for v in f.verts for n in v.link_faces}
edge_skin = {v for f in body_faces if regions[f] == SKIN for v in f.verts}
near_skin |= {n for f in near_skin for v in f.verts for n in v.link_faces}
hidden = [f for f in body_faces if regions[f] != SKIN and f not in near_skin]
# What is left of it lies well below the cloth.
for v in {v for f in near_skin if regions[f] != SKIN for v in f.verts} - edge_skin:
    v.co -= v.normal * 0.012 * size
bmesh.ops.delete(bm, geom=hidden, context='FACES')
bmesh.ops.triangulate(bm, faces=bm.faces)
for f in bm.faces:
    f.smooth = True
bm.to_mesh(body.data)
for name in [a.name for a in body.data.color_attributes]:
    body.data.color_attributes.remove(body.data.color_attributes[name])
if body.data.has_custom_normals:
    bpy.context.view_layer.objects.active = body
    bpy.ops.mesh.customdata_custom_splitnormals_clear()
print('TRIANGLES', len(body.data.polygons), {m.name: sum(p.material_index == i for p in body.data.polygons) for i, m in enumerate(body.data.materials)})
bpy.ops.export_scene.gltf(filepath=out, export_image_format='JPEG', export_image_quality=82, export_animations=False,
                          export_skins=True, export_all_influences=False, export_yup=True)
