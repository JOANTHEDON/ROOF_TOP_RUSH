# Pose bench: the gait solver's poses (sim.js dump: per bone world rotation D in glTF axes + Root head) applied to the
# skinned animal, rendered side-on as a contact sheet (one row per gait, 8 phases). Also reports the lowest point of
# each hoof per frame (the mesh, not the bones) to catch hooves through the ground.
# blender -b -P bench.py -- rig.blend poses.json rig.json out.png [rows]   (poses.json from sim.js)
import bpy, sys, os, json, math
from mathutils import Matrix, Vector
argv = sys.argv[sys.argv.index('--') + 1:]
blend, poses, rigp, outp = argv[:4]
rows = argv[4].split(',') if len(argv) > 4 else ['stand', 'walk', 'trot', 'gallop']
bpy.ops.wm.open_mainfile(filepath=blend)
P = json.load(open(poses)); R = json.load(open(rigp))
ob = bpy.data.objects['AnimalRig']; sh = bpy.data.objects['AnimalMesh']; pre = R['prefix']
C = Matrix(((1, 0, 0), (0, 0, -1), (0, 1, 0)))  # glTF (x, y, z) -> Blender (x, -z, y)
J = {n: Vector(v) for n, v in R['joints'].items()}
B = {b['name']: b for b in R['bones']}
order = [b['name'] for b in R['bones']]
for pb in ob.pose.bones: pb.rotation_mode = 'QUATERNION'
sc = bpy.context.scene
sc.render.engine = 'BLENDER_WORKBENCH'; sc.display.shading.light = 'STUDIO'; sc.display.shading.color_type = 'MATERIAL'
RES = 420; sc.render.resolution_x = RES; sc.render.resolution_y = RES
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam
cam.data.type = 'ORTHO'; cam.data.ortho_scale = 2.9; cam.location = (0.0, -6, 1.05); cam.rotation_euler = (math.pi / 2, 0, 0)
bpy.ops.mesh.primitive_plane_add(size=6, location=(0, 0, 0)); gnd = bpy.context.object; gnd.name = 'Ground'
for o in sc.objects:
    if o.type == 'ARMATURE' or o.name.startswith('AnimalWRig'): o.hide_render = True
def apply(fr):
    D = {n: C @ Matrix(fr['D'][n]) @ C.transposed() for n in order}
    H = {}
    for n in order:
        b = B[n]; p = b['parent']
        if p is None: H[n] = C @ Vector(fr['root'])
        else: H[n] = H[p] + D[p] @ (C @ (J[B[n]['head']] - J[B[p]['head']]))
    for n in order:
        pb = ob.pose.bones[pre + n]
        rest = pb.bone.matrix_local.to_3x3()
        M = (D[n] @ rest).to_4x4(); M.translation = H[n]
        pb.matrix = M
        bpy.context.view_layer.update()
    return H
low = {}; files = []
for r, g in enumerate(rows):
    frames = P[g]['frames'][:8]
    for c, fr in enumerate(frames):
        apply(fr)
        dg = bpy.context.evaluated_depsgraph_get(); e = sh.evaluated_get(dg); me = e.to_mesh()
        zmin = {'F': 9, 'H': 9}
        for v in me.vertices:
            w = sh.matrix_world @ v.co
            if w.z < 0.25: k = 'F' if w.x > -0.1 else 'H'; zmin[k] = min(zmin[k], w.z)
        e.to_mesh_clear()
        low.setdefault(g, []).append((round(zmin['F'] * 100, 1), round(zmin['H'] * 100, 1)))
        f = os.path.join(os.path.dirname(outp), f'bench_{g}_{c}.png'); sc.render.filepath = f; bpy.ops.render.render(write_still=True)
        files.append([r, c, f])
json.dump({'res': RES, 'rows': len(rows), 'files': files, 'out': outp}, open(outp + '.json', 'w'))
print('LOW_CM', json.dumps(low))
