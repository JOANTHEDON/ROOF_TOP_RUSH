# Headless: export the skinned animal (AnimalRig + AnimalMesh, rest pose, no animation, Draco) and check the GLB JSON:
# joint count, identity rest rotations (the document's maths assumes them), vertex count, images.
# blender -b -P export.py -- rig.blend out.glb
import bpy, sys, json, struct, os
argv = sys.argv[sys.argv.index('--') + 1:]
blend, outp = argv[0], argv[1]; prefix = argv[2] if len(argv) > 2 else 'hz'; label = argv[3] if len(argv) > 3 else 'Animal'
bpy.ops.wm.open_mainfile(filepath=blend)
rig = bpy.data.objects['AnimalRig']; sh = bpy.data.objects['AnimalMesh']
# one bone prefix per animal: the document finds bones by name, two animals must not share them (vertex groups follow)
for bn in rig.data.bones: bn.name = prefix + bn.name[2:]
rig.name = label + ' Rig'; sh.name = label + ' Mesh'
rig.animation_data_clear()
for pb in rig.pose.bones: pb.matrix_basis.identity()
rig.data.pose_position = 'REST'
for o in bpy.context.scene.objects: o.select_set(False)
rig.select_set(True); sh.select_set(True); bpy.context.view_layer.objects.active = rig
kw = dict(filepath=outp, export_format='GLB', use_selection=True, export_animations=False, export_skins=True,
          export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=7, export_draco_position_quantization=14,
          export_draco_normal_quantization=10, export_draco_texcoord_quantization=12, export_draco_generic_quantization=12,
          export_def_bones=False, export_leaf_bone=False, export_yup=True, export_apply=False)
try:
    bpy.ops.export_scene.gltf(export_image_format='WEBP', **kw)
except TypeError:
    bpy.ops.export_scene.gltf(**kw)
b = open(outp, 'rb').read(); L = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + L])
sk = j['skins'][0]; joints = sk['joints']
bad = [j['nodes'][i]['name'] for i in joints if any(abs(a - c) > 1e-5 for a, c in zip(j['nodes'][i].get('rotation', [0, 0, 0, 1]), [0, 0, 0, 1]))]
rootn = [n for n in j['nodes'] if n.get('name') == prefix + 'Root'][0]
print('GLB', json.dumps({'bytes': len(b), 'joints': len(joints), 'non_identity_rest': bad, 'root_translation': rootn.get('translation'),
      'verts': [j['accessors'][p['attributes']['POSITION']]['count'] for m in j['meshes'] for p in m['primitives']],
      'images': [(im.get('mimeType'), j['bufferViews'][im['bufferView']]['byteLength']) for im in j.get('images', [])],
      'nodes': [n.get('name') for n in j['nodes'] if 'skin' in n or 'mesh' in n or n.get('name', '').endswith('Rig')]}))
