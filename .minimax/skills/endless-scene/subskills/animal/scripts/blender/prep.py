# Headless: raw animal GLB -> welded, normals fixed, scaled to metres, hooves on z = 0, centred; saves prep.blend
# and measurements (back profile, leg cross-sections) + a side view with a 10 cm grid.
# blender -b -P prep.py -- in.glb outdir WITHERS_M [TURN_DEG]  (render it first: the head must end up on +x)
import bpy, sys, os, bmesh, json, math
from mathutils import Vector

argv = sys.argv[sys.argv.index('--') + 1:]
src, out, WITHERS = argv[0], argv[1], float(argv[2]); TURN = float(argv[3]) if len(argv) > 3 else 0.0  # degrees about z so the head faces +x
os.makedirs(out, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
ob = [o for o in bpy.context.scene.objects if o.type == 'MESH'][0]
ob.name = 'AnimalMesh'
for o in list(bpy.context.scene.objects):
    if o is not ob and o.type == 'EMPTY':
        pass
# apply any import transform
bpy.context.view_layer.objects.active = ob; ob.select_set(True)
ob.parent = None
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
me = ob.data
if TURN: me.transform(__import__('mathutils').Matrix.Rotation(math.radians(TURN), 4, 'Z')); me.update()
bm = bmesh.new(); bm.from_mesh(me)
bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
before = [f.normal.copy() for f in bm.faces]
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
flipped = sum(1 for f, n in zip(bm.faces, before) if f.normal.dot(n) < 0)
bm.to_mesh(me); bm.free()

# islands: the largest is the body
bm = bmesh.new(); bm.from_mesh(me); bm.verts.ensure_lookup_table()
seen = set(); isl = []
for v in bm.verts:
    if v.index in seen: continue
    st = [v]; seen.add(v.index); ids = []
    while st:
        a = st.pop(); ids.append(a.index)
        for e in a.link_edges:
            b = e.other_vert(a)
            if b.index not in seen: seen.add(b.index); st.append(b)
    isl.append(ids)
bm.free()
isl.sort(key=len, reverse=True)
body = set(isl[0])
V = [v.co.copy() for v in me.vertices]
# level the stance: the AI pose stands nose-down (hind hooves ~3 deg higher than the fore hooves). Rotate about y so the
# lowest hind and fore hoof points sit at the same height.
hind = min((V[i] for i in body if V[i].x < -0.15), key=lambda p: p.z)
fore = min((V[i] for i in body if V[i].x > 0.1), key=lambda p: p.z)
pitch = math.atan2(hind.z - fore.z, fore.x - hind.x)   # > 0: hind higher
c, s_ = math.cos(-pitch), math.sin(-pitch)
for v in me.vertices:
    x, z = v.co.x, v.co.z
    v.co.x = x * c + z * s_; v.co.z = -x * s_ + z * c
me.update()
V = [v.co.copy() for v in me.vertices]
zmin = min(V[i].z for i in body)
# withers: highest body point between the shoulder blades (x in the front third of the trunk, away from neck/head)
xs = [V[i].x for i in body]; xlo, xhi = min(xs), max(xs)
def top_at(x0, w=0.01, ids=body):
    zs = [V[i].z for i in ids if abs(V[i].x - x0) < w]
    return max(zs) if zs else None
prof_raw = [(round(xlo + k * (xhi - xlo) / 60, 4), top_at(xlo + k * (xhi - xlo) / 60)) for k in range(61)]
# the back dips behind the withers then rises to the croup; take the withers as the max of the top line in x in [0.02, 0.2]
cand = [(x, z) for x, z in prof_raw if z is not None and 0.0 <= x <= 0.22]
# the neck rises steadily forward; the withers is the first local maximum going forward from the back's low point
s = None
pts = sorted(cand)
lowx, lowz = min(pts, key=lambda p: p[1])
wz = None
for x, z in pts:
    if x >= lowx:
        if wz is None or z >= wz - 1e-4: wz = z
        else: break
sc = WITHERS / (wz - zmin)
cx = (xlo + xhi) / 2
for v in me.vertices:
    v.co = Vector(((v.co.x - cx) * sc, v.co.y * sc, (v.co.z - zmin) * sc))
me.update()
V = [v.co.copy() for v in me.vertices]
hz = {k: round(min([V[i].z for i in body if (V[i].x < 0) == (k[0] == 'H') and (V[i].y > 0) == (k[1] == 'L')]), 4) for k in ('FL', 'FR', 'HL', 'HR')}
info = {'pitch_deg': math.degrees(pitch), 'hoof_low_z': hz, 'flipped_faces': flipped, 'islands': len(isl), 'body_verts': len(body), 'scale': sc, 'withers_raw': wz,
        'bbox': [[min(v[k] for v in V) for k in range(3)], [max(v[k] for v in V) for k in range(3)]]}
# back profile (body island) and belly profile
info['top'] = [(round(x, 3), round(max([V[i].z for i in body if abs(V[i].x - x) < 0.02] or [0]), 3)) for x in [k * 0.05 - 1.4 for k in range(57)]]
info['bottom_trunk'] = [(round(x, 3), round(min([V[i].z for i in body if abs(V[i].x - x) < 0.02 and V[i].z > 0.6] or [0]), 3)) for x in [k * 0.05 - 1.0 for k in range(41)]]
# leg cross-sections: for each height, cluster body verts by (x sign quadrant) and y sign
legs = {}
for h in [round(0.04 * k, 2) for k in range(1, 26)]:
    row = {}
    for i in body:
        p = V[i]
        if abs(p.z - h) > 0.012: continue
        key = ('F' if p.x > 0 else 'H') + ('L' if p.y > 0 else 'R')
        row.setdefault(key, []).append(p)
    legs[h] = {k: [round(sum(q.x for q in v) / len(v), 3), round(sum(q.y for q in v) / len(v), 3), round(max(q.x for q in v) - min(q.x for q in v), 3), len(v)] for k, v in row.items()}
info['legs'] = legs
json.dump(info, open(os.path.join(out, 'prep.json'), 'w'), indent=0)
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(out, 'prep.blend'))
print('PREP', json.dumps({k: info[k] for k in ('flipped_faces', 'islands', 'body_verts', 'scale', 'bbox')}))
