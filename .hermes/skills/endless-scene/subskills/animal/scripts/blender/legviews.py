# Headless: zoomed solid side views of one side's legs (framing computed from the mesh) (body island only, other half removed) with optional joint
# markers. blender -b -P legviews.py -- prep.blend outdir side(R|L) [joints.json]
# Region renders: pixel (px, py) -> x = x0 + px * size / RES, z = z1 - py * size / RES (see regions below).
import bpy, sys, os, json, bmesh, math
argv = sys.argv[sys.argv.index('--') + 1:]
blend, out, side = argv[0], argv[1], argv[2]; mk = argv[3] if len(argv) > 3 else None
os.makedirs(out, exist_ok=True)
bpy.ops.wm.open_mainfile(filepath=blend)
sc = bpy.context.scene
ob = bpy.data.objects['AnimalMesh']
bm = bmesh.new(); bm.from_mesh(ob.data); bm.verts.ensure_lookup_table()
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
isl.sort(key=len, reverse=True); body = set(isl[0])
keep_pos = side == 'L'
kill = [v for v in bm.verts if v.index not in body or ((v.co.y > 0) != keep_pos and abs(v.co.y) > 0.0)]
bmesh.ops.delete(bm, geom=kill, context='VERTS')
bm.to_mesh(ob.data); bm.free()
if mk:
    J = json.load(open(mk))
    for n, p in J.items():
        if (p[1] > 0) != keep_pos and abs(p[1]) > 0.02: continue
        bpy.ops.mesh.primitive_uv_sphere_add(radius=0.012, location=p)
        s = bpy.context.object; s.name = 'mk_' + n; s.color = (1, 0, 0, 1)
sc.render.engine = 'BLENDER_WORKBENCH'
sc.display.shading.light = 'STUDIO'; sc.display.shading.color_type = 'OBJECT'
sc.display.shading.show_xray = bool(mk); sc.display.shading.xray_alpha = 0.45
RES = 1000
sc.render.resolution_x = RES; sc.render.resolution_y = RES
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam
cam.data.type = 'ORTHO'
ob.color = (0.75, 0.62, 0.5, 1)
Vb = [ob.matrix_world @ v.co for v in ob.data.vertices]
xlo, xhi, ztop = min(v.x for v in Vb), max(v.x for v in Vb), max(v.z for v in Vb)
S_ = round(0.78 * ztop, 2)  # a square that holds one pair of legs and the trunk above them
regions = {'fore': (round(xhi - S_, 2) if xhi - S_ > 0 else 0.0, S_ - 0.02, S_), 'hind': (round(xlo, 2), S_ - 0.02, S_), 'trunk': (round(xlo, 2), round(ztop + 0.05, 2), round(max(xhi - xlo, ztop) + 0.1, 2))}   # x0, z1, size
meta = {}
for k, (x0, z1, size) in regions.items():
    cam.data.ortho_scale = size
    y = -4 if side == 'R' else 4
    cam.location = (x0 + size / 2, y, z1 - size / 2)
    cam.rotation_euler = (math.pi / 2, 0, 0) if side == 'R' else (math.pi / 2, 0, math.pi)
    f = os.path.join(out, f'{side}_{k}.png'); sc.render.filepath = f
    bpy.ops.render.render(write_still=True)
    meta[k] = {'x0': x0, 'z1': z1, 'size': size, 'res': RES, 'mirrored': side == 'L'}
json.dump(meta, open(os.path.join(out, f'{side}_meta.json'), 'w'))
