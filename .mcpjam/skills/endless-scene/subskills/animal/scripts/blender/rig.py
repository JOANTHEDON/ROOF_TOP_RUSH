# Headless: quadruped rig + weights. blender -b -P rig.py -- prep.blend joints.json outdir
# 1. joints: measured on the gridded side views (x, z in metres, Blender axes: x forward, y = the animal's left, z up);
#    the lateral (y) position of the lower leg joints is fitted to the mesh (centroid of that leg's vertices nearby).
# 2. AnimalWRig: anatomical bones (for heat weights). AnimalRig: same heads, every bone +Z, roll 0 -> identity rest in glTF.
# 3. weights: voxel proxy + heat weights (retry sizes: heat fails silently), Data Transfer, clean-up, smoothing, 4
#    influences; small loose parts (buckles, rings, studs) get one averaged weight set so they move rigidly.
# Writes joints.json (Blender metres, for markers) and rig.json (glTF metres: x fwd, y up, z = the animal's right) for the
# gait solver, and saves rig.blend.
import bpy, sys, os, json, math, bmesh
import numpy as np
from mathutils import Vector, Matrix
argv = sys.argv[sys.argv.index('--') + 1:]
blend, out = argv[0], argv[2]
os.makedirs(out, exist_ok=True)
bpy.ops.wm.open_mainfile(filepath=blend)
sh = bpy.data.objects['AnimalMesh']; me = sh.data
N = len(me.vertices)
co = np.empty(N * 3); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3); X, Y, Z = co.T

# ---- islands ----
bm = bmesh.new(); bm.from_mesh(me); bm.verts.ensure_lookup_table()
lab = -np.ones(N, int); isl = []
for v in bm.verts:
    if lab[v.index] >= 0: continue
    k = len(isl); st = [v]; lab[v.index] = k; ids = []
    while st:
        a = st.pop(); ids.append(a.index)
        for e in a.link_edges:
            b = e.other_vert(a)
            if lab[b.index] < 0: lab[b.index] = k; st.append(b)
    isl.append(np.array(ids))
bm.free()
big = max(range(len(isl)), key=lambda k: len(isl[k]))
body = lab == big

# ---- joints: x, z measured on the legviews.py renders (a JSON file, see examples/horse_joints.json); the lateral (y)
# position is the midline, a fixed value for joints buried in the trunk, or fitted to the mesh for the lower legs ----
JF = json.load(open(argv[1]))
XZ = {k: tuple(v) for k, v in JF['xz'].items()}
FIXED_Y = JF['fixed_y']
FIT = tuple(JF['fit'])
J = {}
fit_report = {}
for n, (x, z) in XZ.items():
    side = n[-1] if n[-1] in 'LR' and n not in ('Pelvis',) else None
    base = n[:-1] if side else n
    if side is None: J[n] = (x, 0.0, z); continue
    sg = 1 if side == 'L' else -1
    if base in FIXED_Y: J[n] = (x, sg * FIXED_Y[base], z); continue
    r = 0.06 if base not in ('FToe', 'HToe') else 0.05
    m = body & (np.sign(Y) == sg) & (np.hypot(X - x, Z - max(z, 0.02)) < r)
    y = float(np.median(Y[m])) if m.sum() >= 3 else sg * 0.16
    fit_report[n] = (round(y, 3), int(m.sum()))
    J[n] = (x, y, z)

# bones: name -> (head joint, tail joint, parent)
BONES = [('Root', 'Root', None, (-0.15, 0, 1.32)), ('Back', 'Back', 'Root', 'Pelvis'), ('Pelvis', 'Pelvis', 'Back', 'Tail1'),
         ('Chest', 'Chest', 'Root', 'Neck1'), ('Neck1', 'Neck1', 'Chest', 'Neck2'), ('Neck2', 'Neck2', 'Neck1', 'Head'),
         ('Head', 'Head', 'Neck2', 'HeadEnd')]
# the tail: as many bones as the joints file lists (Tail1..TailN, then TailEnd); 5 or 6 let long hair stream and wave
TAILS = sorted([n for n in XZ if n.startswith('Tail') and n[4:].isdigit()], key=lambda n: int(n[4:]))
for i, n in enumerate(TAILS):
    BONES.append((n, n, 'Pelvis' if i == 0 else TAILS[i - 1], TAILS[i + 1] if i + 1 < len(TAILS) else 'TailEnd'))
for s in 'LR':
    BONES += [('Scap' + s, 'Scap' + s, 'Chest', 'Shoulder' + s), ('Humerus' + s, 'Shoulder' + s, 'Scap' + s, 'Elbow' + s),
              ('Radius' + s, 'Elbow' + s, 'Humerus' + s, 'Carpus' + s), ('FCannon' + s, 'Carpus' + s, 'Radius' + s, 'FFetlock' + s),
              ('FPastern' + s, 'FFetlock' + s, 'FCannon' + s, 'FCoffin' + s), ('FHoof' + s, 'FCoffin' + s, 'FPastern' + s, 'FToe' + s),
              ('Femur' + s, 'Hip' + s, 'Pelvis', 'Stifle' + s), ('Tibia' + s, 'Stifle' + s, 'Femur' + s, 'Hock' + s),
              ('HCannon' + s, 'Hock' + s, 'Tibia' + s, 'HFetlock' + s), ('HPastern' + s, 'HFetlock' + s, 'HCannon' + s, 'HCoffin' + s),
              ('HHoof' + s, 'HCoffin' + s, 'HPastern' + s, 'HToe' + s)]
PREFIX = 'hz'

def build(name, export):
    old = bpy.data.objects.get(name)
    if old:
        d = old.data; bpy.data.objects.remove(old, do_unlink=True); bpy.data.armatures.remove(d)
    arm = bpy.data.armatures.new(name); ob = bpy.data.objects.new(name, arm); bpy.context.scene.collection.objects.link(ob)
    for o in bpy.context.selected_objects: o.select_set(False)
    bpy.context.view_layer.objects.active = ob; ob.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT')
    eb = {}
    for n, h, p, t in BONES:
        b = arm.edit_bones.new(PREFIX + n); hv = Vector(J[h]); b.head = hv
        tv = Vector(t) if isinstance(t, tuple) else Vector(J[t])
        if export: b.tail = hv + Vector((0, 0, max((tv - hv).length, 0.03)))
        else: b.tail = tv
        b.roll = 0; b.use_deform = n != 'Root'; eb[n] = b
    for n, h, p, t in BONES:
        if p: eb[n].parent = eb[p]; eb[n].use_connect = False
    bpy.ops.object.mode_set(mode='OBJECT')
    return ob

wrig = build('AnimalWRig', False)
rig = build('AnimalRig', True)

# ---- weights ----
def make_proxy(voxel):
    old = bpy.data.objects.get('AnimalPx')
    if old: bpy.data.objects.remove(old, do_unlink=True)
    px = sh.copy(); px.data = sh.data.copy(); px.name = 'AnimalPx'
    bpy.context.scene.collection.objects.link(px)
    for m in list(px.modifiers): px.modifiers.remove(m)
    px.vertex_groups.clear(); px.parent = None; px.matrix_world = Matrix.Identity(4)
    for o in bpy.context.selected_objects: o.select_set(False)
    bpy.context.view_layer.objects.active = px; px.select_set(True)
    m = px.modifiers.new('Remesh', 'REMESH'); m.mode = 'VOXEL'; m.voxel_size = voxel
    bpy.ops.object.modifier_apply(modifier='Remesh')
    # heat weighting fails for EVERY bone (all weights 0, one warning) when the proxy has floating islands (the tack
    # remeshes into its own small shells): keep the largest island only; loose parts get weights by transfer below.
    pb = bmesh.new(); pb.from_mesh(px.data); pb.verts.ensure_lookup_table()
    seen = set(); parts = []
    for v in pb.verts:
        if v.index in seen: continue
        st = [v]; seen.add(v.index); ids = []
        while st:
            a = st.pop(); ids.append(a)
            for e in a.link_edges:
                b = e.other_vert(a)
                if b.index not in seen: seen.add(b.index); st.append(b)
        parts.append(ids)
    parts.sort(key=len, reverse=True)
    bmesh.ops.delete(pb, geom=[v for ids in parts[1:] for v in ids], context='VERTS'); pb.to_mesh(px.data); pb.free()
    for o in bpy.context.selected_objects: o.select_set(False)
    px.select_set(True); wrig.select_set(True); bpy.context.view_layer.objects.active = wrig
    bpy.ops.object.parent_set(type='ARMATURE_AUTO')
    return px
def weighted_frac(px):
    n = len(px.data.vertices); w = np.zeros(n)
    for v in px.data.vertices:
        for g in v.groups: w[v.index] += g.weight
    return float((w > 1e-3).mean())
tries = {}
for vs in (0.016, 0.0165, 0.0155, 0.018, 0.02):
    px = make_proxy(vs); f = weighted_frac(px); tries[vs] = (round(f, 4), len(px.data.vertices))
    if f > 0.98: break
for mm in list(sh.modifiers): sh.modifiers.remove(mm)
sh.vertex_groups.clear(); sh.parent = None
for g in px.vertex_groups: sh.vertex_groups.new(name=g.name)
for o in bpy.context.selected_objects: o.select_set(False)
bpy.context.view_layer.objects.active = sh; sh.select_set(True)
dt = sh.modifiers.new('WeightTransfer', 'DATA_TRANSFER')
dt.object = px; dt.use_vert_data = True; dt.data_types_verts = {'VGROUP_WEIGHTS'}
dt.vert_mapping = 'POLYINTERP_NEAREST'; dt.layers_vgroup_select_src = 'ALL'; dt.layers_vgroup_select_dst = 'NAME'
bpy.ops.object.modifier_apply(modifier='WeightTransfer')
bpy.data.objects.remove(px, do_unlink=True)

vg = sh.vertex_groups; names = [g.name for g in vg]; idx = {n: i for i, n in enumerate(names)}
W = np.zeros((N, len(names)))
for v in me.vertices:
    for g in v.groups: W[v.index, g.group] = g.weight
rep = {'proxy_tries': {str(k): v for k, v in tries.items()}, 'unweighted_after_transfer': int((W.sum(1) < 1e-6).sum()), 'lateral_fit': fit_report}
def seg_dist(P, a, b):
    a = np.array(a); b = np.array(b); ab = b - a; t = np.clip(((P - a) @ ab) / (ab @ ab), 0, 1)
    return np.linalg.norm(P - (a + t[:, None] * ab), axis=1), t
def col(n): return idx[PREFIX + n]
# tail: hair cards + dock along the tail axis (the cards hang close to the hind legs: keep them off the legs)
tail_pts = [J[n] for n in TAILS] + [J['TailEnd']]
dsegs = [seg_dist(co, a, b) for a, b in zip(tail_pts[:-1], tail_pts[1:])]
dtail = np.min([d for d, t in dsegs], axis=0)
# the hair is welded to the body on generated meshes: pick it by place, not by island. Behind the buttock line (2 cm
# behind the dock) and near the tail axis; the buttock skin and the hind legs stay on Pelvis / the legs, so a streaming
# tail does not drag the croup with it
is_tail = (X < J[TAILS[0]][0] - 0.02) & (dtail < 0.14) & (np.abs(Y) < 0.14)
k_near = np.argmin([d for d, t in dsegs], axis=0); t_near = np.choose(k_near, [t for d, t in dsegs])
chain = ['Pelvis'] + TAILS
for i in np.nonzero(is_tail)[0]:
    k = k_near[i] + 1; t = t_near[i]; W[i] = 0
    if t < 0.25: wb = 0.5 + 2 * t; W[i, col(chain[k])] = wb; W[i, col(chain[k - 1])] += 1 - wb
    elif t > 0.75 and k + 1 < len(chain): wb = 0.5 + 2 * (1 - t); W[i, col(chain[k])] = wb; W[i, col(chain[k + 1])] += 1 - wb
    else: W[i, col(chain[k])] = 1
rep['tail_rebuilt'] = int(is_tail.sum())
tail_cols = [col(n) for n in TAILS]
off_tail = ~is_tail
take = W[:, tail_cols] * off_tail[:, None]; W[:, tail_cols] -= take; W[:, col('Pelvis')] += take.sum(1)
# mane cards: neck / head only (no leg or chest weights above the neck crest)
mane = (X > J['Neck1'][0] - 0.18) & (Z > J['Neck1'][2]) & (np.abs(Y) < 0.12) & ~body  # loose cards on the crest
keepc = [col(n) for n in ('Chest', 'Neck1', 'Neck2', 'Head')]
for i in np.nonzero(mane)[0]:
    kv = W[i, keepc].copy()
    if kv.sum() > 0: W[i] = 0; W[i, keepc] = kv
rep['mane'] = int(mane.sum())
# shoulder blade and femur: only their own region (heat weights spread them over the withers, the neck base, the croup
# and the flank, so a swinging leg dragged the neck up and stretched the rump). The rest goes to the trunk bone.
for s_ in 'LR':
    sg = 1 if s_ == 'L' else -1
    d, t = seg_dist(co, J['Scap' + s_], J['Shoulder' + s_])
    keep = (d < 0.17) & (Y * sg > 0.03) & (Z < J['Scap' + s_][2] - 0.02)
    k = np.clip((0.17 - d) / 0.05, 0, 1) * keep
    for src_ in ('Scap', 'Humerus'):
        c_ = col(src_ + s_); take = W[:, c_] * (1 - k if src_ == 'Scap' else (Z > J['Shoulder' + s_][2] + 0.12) * (1 - k))
        dst = np.where((X > J['Neck1'][0] - 0.02) & (Z > J['Neck1'][2] - 0.05), col('Neck1'), col('Chest'))
        W[:, c_] -= take
        np.add.at(W, (np.arange(N), dst), take)
    d, t = seg_dist(co, J['Hip' + s_], J['Stifle' + s_])
    keep = (d < 0.2) & (Y * sg > 0.03) & (Z < J['Hip' + s_][2] + 0.03)
    k = np.clip((0.2 - d) / 0.06, 0, 1) * keep
    c_ = col('Femur' + s_); take = W[:, c_] * (1 - k); W[:, c_] -= take; W[:, col('Pelvis')] += take
rep['scap_femur_trimmed'] = True
# smoothing on the mesh graph (tail kept apart)
E = np.array([e.vertices[:] for e in me.edges])
for _ in range(4):
    acc = np.zeros_like(W); deg = np.zeros(N)
    np.add.at(acc, E[:, 0], W[E[:, 1]]); np.add.at(acc, E[:, 1], W[E[:, 0]])
    np.add.at(deg, E[:, 0], 1); np.add.at(deg, E[:, 1], 1)
    avg = acc / np.maximum(deg, 1)[:, None]
    W = np.where(is_tail[:, None] | (deg[:, None] == 0), W, 0.5 * W + 0.5 * avg)
# small loose parts (buckles, rings, studs, bit): one averaged set, so they move rigidly
small = 0
for k, ids in enumerate(isl):
    if k == big: continue
    ext = co[ids].max(0) - co[ids].min(0)
    if np.linalg.norm(ext) < 0.09:
        w = W[ids].mean(0); W[ids] = w; small += 1
rep['rigid_parts'] = small
zero = W.sum(1) < 1e-6
if zero.any():
    from mathutils.kdtree import KDTree
    nz = np.nonzero(~zero)[0]; kd = KDTree(len(nz))
    for i in nz: kd.insert(co[i], int(i))
    kd.balance()
    for i in np.nonzero(zero)[0]: W[i] = W[kd.find(co[i])[1]]
rep['filled'] = int(zero.sum())
order = np.argsort(-W, 1); keep = np.zeros_like(W, bool); np.put_along_axis(keep, order[:, :4], True, 1)
W = np.where(keep, W, 0); W[W < 0.01] = 0; W /= np.maximum(W.sum(1, keepdims=True), 1e-9)
for gi, g in enumerate(vg):
    g.remove(list(range(N)))
    for i in np.nonzero(W[:, gi])[0]: g.add([int(i)], float(W[i, gi]), 'REPLACE')
am = sh.modifiers.new('Armature', 'ARMATURE'); am.object = rig
sh.parent = rig
rep['per_bone'] = {n: int((W[:, i] > 0.05).sum()) for i, n in enumerate(names)}
wrig.hide_render = True; wrig.hide_set(True)

# ---- outputs ----
json.dump({n: list(v) for n, v in J.items()}, open(os.path.join(out, 'joints.json'), 'w'), indent=0)
G = lambda p: [round(p[0], 4), round(p[2], 4), round(-p[1], 4)]  # Blender -> glTF / Spline local (x fwd, y up, z right)
rigj = {'joints': {n: G(v) for n, v in J.items()},
        'bones': [{'name': n, 'head': h, 'tail': (G(t) if isinstance(t, tuple) else t), 'parent': p} for n, h, p, t in BONES],
        'prefix': PREFIX}
json.dump(rigj, open(os.path.join(out, 'rig.json'), 'w'), indent=0)
json.dump(rep, open(os.path.join(out, 'weights_report.json'), 'w'), indent=0)
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(out, 'rig.blend'))
print('RIG', json.dumps({k: rep[k] for k in ('proxy_tries', 'unweighted_after_transfer', 'tail_rebuilt', 'mane', 'rigid_parts', 'filled')}))
print('FIT', json.dumps(fit_report))
