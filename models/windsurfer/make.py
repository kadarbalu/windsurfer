"""Makes the windsurfer's body with MPFB (MakeHuman for Blender), dresses it and writes it as a GLB.

python make.py <skin.png> <out.glb>     See README.md for what this needs.
"""
import importlib
import sys

import bpy  # First, because it makes Blender's other modules known.
import addon_utils
import bmesh
from mathutils import Vector

skin_picture, out = sys.argv[1:3]
MPFB = 'bl_ext.user_default.mpfb'
# How much of the body's triangles is kept. The game shows it from a few metres away.
DETAIL = 0.45


def create_body():
    addon_utils.enable(MPFB, default_set=True)
    HumanService = importlib.import_module(MPFB + '.services.humanservice').HumanService
    TargetService = importlib.import_module(MPFB + '.services.targetservice').TargetService
    build = TargetService.get_default_macro_info_dict()
    build.update(gender=1.0, age=0.5, muscle=0.68, weight=0.45, height=0.55, proportions=0.7)
    build['race'] = dict(asian=0.0, caucasian=1.0, african=0.0)
    body = HumanService.create_human(macro_detail_dict=build)
    rig = HumanService.add_builtin_rig(body, 'game_engine')
    bpy.context.view_layer.objects.active = body
    if body.data.shape_keys:
        bpy.ops.object.shape_key_remove(all=True, apply_mix=True)

    eye = body.vertex_groups['joint-l-eye'].index
    spots = [v.co.copy() for v in body.data.vertices if any(g.group == eye for g in v.groups)]
    eye_at = sum(spots, Vector()) / len(spots)
    print('Left eye, in metres (y is up in the GLB):', body.matrix_world @ eye_at)

    # Drop the helper shapes that MakeHuman fits its clothes to.
    keep = body.vertex_groups['body'].index
    mesh = bmesh.new()
    mesh.from_mesh(body.data)
    weights = mesh.verts.layers.deform.active
    bmesh.ops.delete(mesh, geom=[v for v in mesh.verts if keep not in v[weights]], context='VERTS')
    mesh.to_mesh(body.data)
    for modifier in [m for m in body.modifiers if m.type != 'ARMATURE']:
        body.modifiers.remove(modifier)
    bones = {b.name for b in rig.data.bones}
    for group in [g for g in body.vertex_groups if g.name not in bones]:
        body.vertex_groups.remove(group)
    thin = body.modifiers.new('thin', 'DECIMATE')
    thin.ratio = DETAIL
    bpy.ops.object.modifier_move_to_index(modifier='thin', index=0)
    bpy.ops.object.modifier_apply(modifier='thin')
    return rig, body, eye_at.z


bpy.ops.wm.read_factory_settings(use_empty=True)
rig, body, EYES = create_body()
for o in list(bpy.data.objects):
    if o not in (rig, body):
        bpy.data.objects.remove(o)
bpy.context.view_layer.update()

# ---- Materials. The game sets their colours. ----
body.data.materials.clear()
SKIN, SHIRT, STRIPE, SHORTS, HARNESS = range(5)
for name in ('skin', 'shirt', 'stripe', 'shorts', 'harness'):
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    body.data.materials.append(material)
nodes, links = body.data.materials[SKIN].node_tree.nodes, body.data.materials[SKIN].node_tree.links
picture = nodes.new('ShaderNodeTexImage')
picture.image = bpy.data.images.load(skin_picture)
picture.image.scale(1024, 1024)
shader = next(n for n in nodes if n.type == 'BSDF_PRINCIPLED')
links.new(picture.outputs['Color'], shader.inputs['Base Color'])

# ---- Where the clothes end, measured from the skeleton. 0 is the hips and 1 the base of the neck. ----
UP = Vector((0, 0, 1))
to_body = body.matrix_world.inverted() @ rig.matrix_world
bone = lambda name: to_body @ rig.data.bones[name].head_local
hips, neck = bone('thigh_l').lerp(bone('thigh_r'), 0.5), bone('neck_01')
TORSO = (neck - hips).dot(UP)
level_of = lambda p: (p - hips).dot(UP) / TORSO
at_level = lambda level: hips + UP * TORSO * level
HEM = level_of(bone('calf_l').lerp(bone('calf_r'), 0.5)) * 0.72
WAIST, RIBS, STRIPE_LOW, STRIPE_HIGH = 0.12, 0.33, 0.53, 0.61
BELT = WAIST - 0.05
SEAMS = (HEM, BELT, WAIST, RIBS, STRIPE_LOW, STRIPE_HIGH)

names = {g.index: g.name for g in body.vertex_groups}
bm = bmesh.new()
bm.from_mesh(body.data)
weights = bm.verts.layers.deform.active
ARM = ('upperarm', 'lowerarm', 'hand', 'thumb', 'index', 'middle', 'ring', 'pinky')


def part(v):
    if not v[weights]:
        return 'torso'
    name = names.get(max(v[weights].items(), key=lambda w: w[1])[0], '')
    return ('arm_' + name[-1]) if name.startswith(ARM) else 'torso'


def cut(point, direction, where):
    faces = [f for f in bm.faces if any(part(v) == where for v in f.verts)]
    geom = list({e for f in faces for e in f.edges}) + list({v for f in faces for v in f.verts}) + faces
    # Corners close to the cut move onto it, because slivers beside it would catch the light oddly.
    bmesh.ops.bisect_plane(bm, geom=geom, plane_co=point, plane_no=direction, dist=0.005, use_snap_center=True)


for level in SEAMS:
    cut(at_level(level), UP, 'torso')
# The collar is higher at the back.
front = bone('ball_l') - bone('foot_l')
front = (front - UP * front.dot(UP)).normalized()
collar_way = (UP + front * 0.45).normalized()
collar_at = at_level(1) + UP * 0.03
cut(collar_at, collar_way, 'torso')
cuffs = {}
for s in 'lr':
    shoulder, elbow = bone('upperarm_' + s), bone('lowerarm_' + s)
    cuffs[s] = (shoulder.lerp(elbow, 0.62), (elbow - shoulder).normalized())
    cut(*cuffs[s], 'arm_' + s)


def region(f):
    middle = f.calc_center_median()
    parts = [part(v) for v in f.verts]
    main = max(set(parts), key=parts.count)
    if main != 'torso':
        at, way = cuffs[main[-1]]
        return SHIRT if (middle - at).dot(way) < 0 else SKIN
    level = level_of(middle)
    if level < HEM or (middle - collar_at).dot(collar_way) > 0:
        return SKIN
    if level < WAIST:
        return SHORTS
    return STRIPE if STRIPE_LOW < level < STRIPE_HIGH else SHIRT


regions = {f: region(f) for f in bm.faces}
for f in regions:
    f.material_index = SKIN


def smooth_weights(verts, rounds):
    """Cloth follows the bones more loosely than skin, so that no single muscle pulls its seams out of line."""
    for _ in range(rounds):
        blended = {}
        for v in verts:
            near = [v, *(e.other_vert(v) for e in v.link_edges)]
            total = {}
            for n in near:
                for group, weight in n[weights].items():
                    total[group] = total.get(group, 0) + weight / len(near)
            blended[v] = total
        for v, total in blended.items():
            v[weights].clear()
            for group, weight in sorted(total.items(), key=lambda w: -w[1])[:4]:
                v[weights][group] = weight


def smooth_rim(edges, rounds):
    """Takes the steps out of an edge that crosses the body's triangles."""
    beside = {}
    for e in edges:
        for v in e.verts:
            beside.setdefault(v, []).append(e.other_vert(v))
    for _ in range(rounds):
        moved = {v: (v.co * 2 + sum((n.co for n in near), Vector())) / (2 + len(near)) for v, near in beside.items()}
        for v, co in moved.items():
            v.co = co


def add_cloth(faces, thickness, smoothing, loosening, material=None):
    """A layer over these faces of the body, with its edges turned in so that it has a visible thickness."""
    faces = list(faces)
    made = bmesh.ops.duplicate(bm, geom=faces + list({v for f in faces for v in f.verts}) + list({e for f in faces for e in f.edges}))
    for old, new in made['face_map'].items():
        if old in regions:
            new.material_index = regions[old] if material is None else material
    new = [g for g in made['geom'] if isinstance(g, bmesh.types.BMFace)]
    # Neighbouring faces that only met at a seam of the skin's picture have to move together.
    bmesh.ops.remove_doubles(bm, verts=list({v for f in new for v in f.verts}), dist=1e-5)
    new = [f for f in new if f.is_valid]
    verts = list({v for f in new for v in f.verts})
    edge = [e for e in {e for f in new for e in f.edges} if e.is_boundary]
    rim = {v for e in edge for v in e.verts}
    inner = [v for v in verts if v not in rim]
    on_seams = {v: level_of(v.co) for v in verts if any(abs(level_of(v.co) - s) < 1e-4 for s in SEAMS)}
    for _ in range(smoothing):
        bmesh.ops.smooth_vert(bm, verts=inner, factor=0.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
    smooth_rim(edge, 6)
    smooth_weights(verts, loosening)
    for f in new:
        f.normal_update()
    normals = {v: sum((f.normal * f.calc_area() for f in v.link_faces), Vector()).normalized() for v in verts}
    for v in verts:
        v.co += normals[v] * thickness
    # The seams stay level.
    for v, level in on_seams.items():
        v.co += UP * (level - level_of(v.co)) * TORSO
    turned = bmesh.ops.extrude_edge_only(bm, edges=edge)['geom']
    for v in [g for g in turned if isinstance(g, bmesh.types.BMVert)]:
        near = min(rim, key=lambda r: (r.co - v.co).length_squared)
        v.co -= normals[near] * thickness * 1.3


on_body = list(regions)
band = [f for f in on_body if BELT <= level_of(f.calc_center_median()) <= RIBS and all(part(v) == 'torso' for v in f.verts)]
# The harness hides what is below it, apart from its edges.
hidden = {f for f in band if all(BELT + 0.04 < level_of(v.co) < RIBS - 0.04 for v in f.verts)}
add_cloth([f for f in on_body if regions[f] in (SHIRT, STRIPE) and f not in hidden], 0.008, 4, 8)
add_cloth([f for f in on_body if regions[f] == SHORTS and f not in hidden], 0.012, 6, 3)
add_cloth(band, 0.02, 16, 6, HARNESS)

# The top of the skull makes room for the cap.
crown = [v for v in bm.verts if part(v) == 'torso' and v.co.dot(UP) > EYES + 0.042]
centre = sum((v.co for v in crown), Vector()) / len(crown)
for v in crown:
    v.co = centre + (v.co - centre) * 0.88 - UP * 0.004

# The skin under the clothes is never seen, apart from a little at their edges. What is left lies well below the cloth.
bare = {v for f in on_body if regions[f] == SKIN for v in f.verts}
near_skin = {f for v in bare for f in v.link_faces}
near_skin |= {n for f in near_skin for v in f.verts for n in v.link_faces}
for v in {v for f in near_skin if regions.get(f, SKIN) != SKIN for v in f.verts} - bare:
    v.co -= v.normal * 0.012
bmesh.ops.delete(bm, geom=[f for f in on_body if regions[f] != SKIN and f not in near_skin], context='FACES')

bmesh.ops.triangulate(bm, faces=bm.faces)
for f in bm.faces:
    f.smooth = True
bm.to_mesh(body.data)
for name in [a.name for a in body.data.color_attributes]:
    body.data.color_attributes.remove(body.data.color_attributes[name])
if body.data.has_custom_normals:
    bpy.ops.mesh.customdata_custom_splitnormals_clear()
print('Triangles:', len(body.data.polygons))
bpy.ops.export_scene.gltf(filepath=out, export_image_format='JPEG', export_image_quality=95, export_animations=False,
                          export_skins=True, export_all_influences=False, export_yup=True)
