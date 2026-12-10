import bpy
import bmesh
import math
import os

OUT_DIR = "/workspace/assets/models"
os.makedirs(OUT_DIR, exist_ok=True)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_mat(name, rgba, roughness=0.55, metallic=0.0):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = rgba
        bsdf.inputs["Roughness"].default_value = roughness
        bsdf.inputs["Metallic"].default_value = metallic
    return mat


def smart_uv(obj):
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=0.02)
    bpy.ops.object.mode_set(mode='OBJECT')
    obj.select_set(False)


def add_box(name, size, loc, mat, bevel=0.04, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = (size[0], size[1], size[2])
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    if bevel > 0:
        mod = obj.modifiers.new(name="Bevel", type='BEVEL')
        mod.width = bevel
        mod.segments = 2
        bpy.ops.object.modifier_apply(modifier=mod.name)
    obj.data.materials.append(mat)
    smart_uv(obj)
    return obj


def add_cyl(name, radius, depth, loc, mat, rot=(0, 0, 0), segs=18):
    bpy.ops.mesh.primitive_cylinder_add(
        vertices=segs, radius=radius, depth=depth, location=loc, rotation=rot
    )
    obj = bpy.context.active_object
    obj.name = name
    obj.data.materials.append(mat)
    smart_uv(obj)
    return obj


def add_sphere(name, radius, loc, mat, scale=(1, 1, 1), segs=16):
    bpy.ops.mesh.primitive_uv_sphere_add(
        segments=segs, ring_count=12, radius=radius, location=loc
    )
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    obj.data.materials.append(mat)
    smart_uv(obj)
    return obj


def add_cone(name, r1, r2, depth, loc, mat, rot=(0, 0, 0), segs=16):
    bpy.ops.mesh.primitive_cone_add(
        vertices=segs, radius1=r1, radius2=r2, depth=depth, location=loc, rotation=rot
    )
    obj = bpy.context.active_object
    obj.name = name
    obj.data.materials.append(mat)
    smart_uv(obj)
    return obj


def join_objects(objs, name):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    res = bpy.context.active_object
    res.name = name
    return res


def export_glb(filename):
    path = os.path.join(OUT_DIR, filename)
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format='GLB',
        export_lights=False,
        export_yup=True,
    )
    print(f"Exported {path}")


# ---------------------------------------------------------
# 1. TEAL HATCHBACK WITH ROOF RACK, VINTAGE ARMCHAIR & PATCHWORK BEAR
#    Forward = +Y in Blender -> -Z in Three.js
# ---------------------------------------------------------
def build_hatchback():
    clear_scene()
    m_teal = make_mat("TealBody", (0.10, 0.66, 0.62, 1.0), 0.35)
    m_cream = make_mat("CreamRoof", (0.96, 0.93, 0.84, 1.0), 0.45)
    m_glass = make_mat("WindowGlass", (0.20, 0.30, 0.40, 1.0), 0.15)
    m_chrome = make_mat("Chrome", (0.85, 0.88, 0.90, 1.0), 0.25, 0.6)
    m_tire = make_mat("TireBlack", (0.11, 0.12, 0.14, 1.0), 0.8)
    m_hub = make_mat("HubCap", (0.92, 0.92, 0.94, 1.0), 0.3, 0.4)
    m_headlight = make_mat("Headlight", (1.0, 0.92, 0.45, 1.0), 0.2)
    m_taillight = make_mat("Taillight", (0.92, 0.18, 0.22, 1.0), 0.25)
    m_plate = make_mat("PlateYellow", (0.98, 0.84, 0.22, 1.0), 0.4)
    m_rack = make_mat("RackMetal", (0.22, 0.24, 0.28, 1.0), 0.5)
    m_chair = make_mat("ArmchairOchre", (0.88, 0.54, 0.14, 1.0), 0.75)
    m_chair_trim = make_mat("ArmchairWood", (0.42, 0.24, 0.10, 1.0), 0.65)
    m_rope = make_mat("RopeTan", (0.84, 0.72, 0.48, 1.0), 0.85)
    m_bear = make_mat("BearBrown", (0.58, 0.36, 0.20, 1.0), 0.85)
    m_scarf = make_mat("BearScarf", (0.88, 0.22, 0.28, 1.0), 0.7)

    body_parts = []
    # Main lower chassis (compact & chunky cartoon proportions)
    body_parts.append(add_box("Chassis", (1.68, 3.15, 0.68), (0, 0.0, 0.58), m_teal, bevel=0.10))
    # Rounded bonnet / hood (forward +Y)
    body_parts.append(add_box("Bonnet", (1.56, 1.05, 0.24), (0, 1.02, 0.94), m_teal, bevel=0.08))
    # Cabin upper greenhouse
    body_parts.append(add_box("Cabin", (1.46, 1.72, 0.68), (0, -0.22, 1.24), m_teal, bevel=0.09))
    # Cream roof cap
    body_parts.append(add_box("RoofCap", (1.42, 1.66, 0.12), (0, -0.22, 1.60), m_cream, bevel=0.04))
    # Windows (front, rear, sides)
    body_parts.append(add_box("Windshield", (1.30, 0.10, 0.48), (0, 0.61, 1.24), m_glass, bevel=0.02, rot=(-0.22, 0, 0)))
    body_parts.append(add_box("RearWindow", (1.26, 0.10, 0.44), (0, -1.04, 1.24), m_glass, bevel=0.02, rot=(0.18, 0, 0)))
    body_parts.append(add_box("SideWindows", (1.50, 1.32, 0.42), (0, -0.22, 1.25), m_glass, bevel=0.02))
    # Bumpers & grille
    body_parts.append(add_box("FrontBumper", (1.76, 0.20, 0.18), (0, 1.60, 0.36), m_chrome, bevel=0.04))
    body_parts.append(add_box("RearBumper", (1.76, 0.20, 0.18), (0, -1.60, 0.36), m_chrome, bevel=0.04))
    body_parts.append(add_box("Grille", (0.76, 0.08, 0.26), (0, 1.56, 0.62), m_chrome, bevel=0.02))
    # Headlights
    body_parts.append(add_cyl("Headlight_L", 0.16, 0.12, (-0.58, 1.56, 0.74), m_headlight, rot=(math.pi / 2, 0, 0)))
    body_parts.append(add_cyl("Headlight_R", 0.16, 0.12, (0.58, 1.56, 0.74), m_headlight, rot=(math.pi / 2, 0, 0)))
    # Taillights
    body_parts.append(add_box("Taillight_L", (0.20, 0.08, 0.28), (-0.64, -1.58, 0.68), m_taillight, bevel=0.02))
    body_parts.append(add_box("Taillight_R", (0.20, 0.08, 0.28), (0.64, -1.58, 0.68), m_taillight, bevel=0.02))
    # Rear yellow license plate
    body_parts.append(add_box("RearPlate", (0.56, 0.05, 0.16), (0, -1.59, 0.56), m_plate, bevel=0.01))
    # Side mirrors
    body_parts.append(add_box("Mirror_L", (0.18, 0.12, 0.12), (-0.86, 0.44, 1.04), m_chrome, bevel=0.02))
    body_parts.append(add_box("Mirror_R", (0.18, 0.12, 0.12), (0.86, 0.44, 1.04), m_chrome, bevel=0.02))
    # Wheel arches
    for sx in (-0.84, 0.84):
        for sy in (0.96, -0.94):
            body_parts.append(add_box("Fender", (0.12, 0.66, 0.22), (sx, sy, 0.52), m_teal, bevel=0.03))
    # Roof rack bars
    body_parts.append(add_box("RackBar_L", (0.07, 1.48, 0.07), (-0.56, -0.22, 1.72), m_rack, bevel=0.01))
    body_parts.append(add_box("RackBar_R", (0.07, 1.48, 0.07), (0.56, -0.22, 1.72), m_rack, bevel=0.01))
    body_parts.append(add_box("RackCross_F", (1.20, 0.07, 0.07), (0, 0.36, 1.72), m_rack, bevel=0.01))
    body_parts.append(add_box("RackCross_B", (1.20, 0.07, 0.07), (0, -0.80, 1.72), m_rack, bevel=0.01))

    join_objects(body_parts, "CarBody")

    # Separate Rooftop Vintage Armchair + Patchwork Bear group (so it can wobble!)
    chair_parts = []
    chair_parts.append(add_box("ChairSeat", (0.86, 0.82, 0.28), (0, -0.24, 1.92), m_chair, bevel=0.06))
    chair_parts.append(add_box("ChairBack", (0.86, 0.24, 0.78), (0, -0.58, 2.34), m_chair, bevel=0.07))
    chair_parts.append(add_box("ChairArm_L", (0.20, 0.78, 0.42), (-0.42, -0.22, 2.10), m_chair, bevel=0.05))
    chair_parts.append(add_box("ChairArm_R", (0.20, 0.78, 0.42), (0.42, -0.22, 2.10), m_chair, bevel=0.05))
    # Wooden legs
    for lx in (-0.34, 0.34):
        for ly in (0.08, -0.56):
            chair_parts.append(add_cyl("ChairLeg", 0.04, 0.14, (lx, ly, 1.78), m_chair_trim, segs=8))
    # Rope straps tying chair to roof
    chair_parts.append(add_box("Rope_1", (0.98, 0.06, 0.06), (0, -0.08, 2.08), m_rope, bevel=0.01))
    chair_parts.append(add_box("Rope_2", (0.06, 0.90, 0.06), (-0.48, -0.24, 1.96), m_rope, bevel=0.01))
    chair_parts.append(add_box("Rope_3", (0.06, 0.90, 0.06), (0.48, -0.24, 1.96), m_rope, bevel=0.01))
    # Cute patchwork bear riding in the armchair!
    chair_parts.append(add_sphere("BearBody", 0.18, (0, -0.24, 2.20), m_bear, scale=(1.0, 0.9, 1.15)))
    chair_parts.append(add_sphere("BearHead", 0.15, (0, -0.22, 2.48), m_bear))
    chair_parts.append(add_sphere("BearEar_L", 0.055, (-0.11, -0.22, 2.60), m_bear))
    chair_parts.append(add_sphere("BearEar_R", 0.055, (0.11, -0.22, 2.60), m_bear))
    chair_parts.append(add_box("BearScarf", (0.24, 0.22, 0.07), (0, -0.22, 2.34), m_scarf, bevel=0.02))
    join_objects(chair_parts, "RooftopChair")

    # 4 separate wheels (centered at their own axle origins for clean spinning!)
    wheel_coords = [
        ("Wheel_FL", -0.84, 0.96, 0.34),
        ("Wheel_FR", 0.84, 0.96, 0.34),
        ("Wheel_RL", -0.84, -0.94, 0.34),
        ("Wheel_RR", 0.84, -0.94, 0.34),
    ]
    for wname, wx, wy, wz in wheel_coords:
        tire = add_cyl(wname + "_T", 0.34, 0.24, (wx, wy, wz), m_tire, rot=(0, math.pi / 2, 0), segs=18)
        hub = add_cyl(wname + "_H", 0.18, 0.26, (wx, wy, wz), m_hub, rot=(0, math.pi / 2, 0), segs=14)
        w = join_objects([tire, hub], wname)
        bpy.context.scene.cursor.location = (wx, wy, wz)
        bpy.ops.object.select_all(action='DESELECT')
        w.select_set(True)
        bpy.context.view_layer.objects.active = w
        bpy.ops.object.origin_set(type='ORIGIN_CURSOR')

    bpy.context.scene.cursor.location = (0, 0, 0)
    export_glb("hatchback.glb")


# ---------------------------------------------------------
# 2. CLASSIC RED DOUBLE-DECKER BUS
# ---------------------------------------------------------
def build_bus():
    clear_scene()
    m_red = make_mat("BusRed", (0.86, 0.14, 0.16, 1.0), 0.35)
    m_cream = make_mat("BusStripe", (0.96, 0.92, 0.80, 1.0), 0.45)
    m_glass = make_mat("BusGlass", (0.22, 0.34, 0.46, 1.0), 0.15)
    m_tire = make_mat("BusTire", (0.12, 0.12, 0.14, 1.0), 0.8)
    m_head = make_mat("BusLight", (1.0, 0.92, 0.48, 1.0), 0.2)
    m_sign = make_mat("BusSign", (0.12, 0.12, 0.14, 1.0), 0.5)

    parts = []
    parts.append(add_box("LowerDeck", (2.35, 6.2, 1.75), (0, 0, 1.25), m_red, bevel=0.10))
    parts.append(add_box("UpperDeck", (2.28, 6.0, 1.65), (0, -0.05, 2.95), m_red, bevel=0.12))
    parts.append(add_box("CreamBand", (2.40, 6.24, 0.20), (0, 0, 2.12), m_cream, bevel=0.02))
    # Windows
    parts.append(add_box("WinLower", (2.38, 4.9, 0.72), (0, -0.1, 1.46), m_glass, bevel=0.02))
    parts.append(add_box("WinUpper", (2.32, 5.2, 0.78), (0, -0.05, 3.05), m_glass, bevel=0.02))
    parts.append(add_box("WinFrontL", (1.95, 0.10, 0.82), (0, 3.08, 1.48), m_glass, bevel=0.02))
    parts.append(add_box("WinFrontU", (1.95, 0.10, 0.82), (0, 2.95, 3.06), m_glass, bevel=0.02))
    parts.append(add_box("DestSign", (1.45, 0.08, 0.28), (0, 2.98, 2.38), m_sign, bevel=0.02))
    parts.append(add_cyl("HeadL", 0.18, 0.10, (-0.78, 3.10, 0.82), m_head, rot=(math.pi / 2, 0, 0)))
    parts.append(add_cyl("HeadR", 0.18, 0.10, (0.78, 3.10, 0.82), m_head, rot=(math.pi / 2, 0, 0)))
    # Wheels
    for wx in (-1.12, 1.12):
        for wy in (1.9, -1.9):
            parts.append(add_cyl("Wheel", 0.52, 0.34, (wx, wy, 0.52), m_tire, rot=(0, math.pi / 2, 0), segs=16))

    join_objects(parts, "DoubleDeckerBus")
    export_glb("bus.glb")


# ---------------------------------------------------------
# 3. PLUMP CITY PIGEON (with separate wings)
# ---------------------------------------------------------
def build_pigeon():
    clear_scene()
    m_grey = make_mat("PigeonGrey", (0.54, 0.58, 0.64, 1.0), 0.7)
    m_neck = make_mat("PigeonNeck", (0.24, 0.62, 0.48, 1.0), 0.5)
    m_wing = make_mat("PigeonWing", (0.34, 0.38, 0.44, 1.0), 0.7)
    m_beak = make_mat("PigeonBeak", (0.95, 0.68, 0.18, 1.0), 0.4)
    m_eye = make_mat("PigeonEye", (0.98, 0.46, 0.10, 1.0), 0.2)

    body_parts = []
    body_parts.append(add_sphere("Torso", 0.26, (0, 0, 0.30), m_grey, scale=(0.85, 1.25, 0.90)))
    body_parts.append(add_sphere("Neck", 0.16, (0, 0.22, 0.46), m_neck))
    body_parts.append(add_sphere("Head", 0.14, (0, 0.28, 0.60), m_grey))
    body_parts.append(add_cone("Beak", 0.045, 0.005, 0.14, (0, 0.44, 0.58), m_beak, rot=(-math.pi / 2, 0, 0), segs=10))
    body_parts.append(add_box("Tail", (0.20, 0.26, 0.05), (0, -0.34, 0.26), m_wing, bevel=0.01, rot=(0.25, 0, 0)))
    body_parts.append(add_sphere("EyeL", 0.03, (-0.11, 0.32, 0.63), m_eye, segs=8))
    body_parts.append(add_sphere("EyeR", 0.03, (0.11, 0.32, 0.63), m_eye, segs=8))
    join_objects(body_parts, "PigeonBody")

    # Wings with pivot near shoulder
    wl = add_box("Wing_L", (0.34, 0.36, 0.06), (-0.30, -0.02, 0.34), m_wing, bevel=0.02)
    bpy.context.scene.cursor.location = (-0.16, 0.0, 0.34)
    bpy.ops.object.select_all(action='DESELECT')
    wl.select_set(True)
    bpy.context.view_layer.objects.active = wl
    bpy.ops.object.origin_set(type='ORIGIN_CURSOR')

    wr = add_box("Wing_R", (0.34, 0.36, 0.06), (0.30, -0.02, 0.34), m_wing, bevel=0.02)
    bpy.context.scene.cursor.location = (0.16, 0.0, 0.34)
    bpy.ops.object.select_all(action='DESELECT')
    wr.select_set(True)
    bpy.context.view_layer.objects.active = wr
    bpy.ops.object.origin_set(type='ORIGIN_CURSOR')

    bpy.context.scene.cursor.location = (0, 0, 0)
    export_glb("pigeon.glb")


# ---------------------------------------------------------
# 4. CLASSIC RED TELEPHONE BOOTH
# ---------------------------------------------------------
def build_telephone_booth():
    clear_scene()
    m_red = make_mat("BoothRed", (0.86, 0.12, 0.14, 1.0), 0.35)
    m_glass = make_mat("BoothGlass", (0.76, 0.88, 0.96, 1.0), 0.15)
    m_dark = make_mat("BoothBase", (0.18, 0.18, 0.20, 1.0), 0.6)

    parts = []
    parts.append(add_box("Base", (1.16, 1.16, 0.20), (0, 0, 0.10), m_dark, bevel=0.02))
    parts.append(add_box("LowerBody", (1.06, 1.06, 0.72), (0, 0, 0.56), m_red, bevel=0.03))
    parts.append(add_box("GlassCore", (0.94, 0.94, 1.50), (0, 0, 1.65), m_glass, bevel=0.01))
    # Corner pillars
    for sx in (-0.48, 0.48):
        for sy in (-0.48, 0.48):
            parts.append(add_box("Pillar", (0.14, 0.14, 1.60), (sx, sy, 1.68), m_red, bevel=0.02))
    # Top cornice + domed roof
    parts.append(add_box("TopFrame", (1.12, 1.12, 0.28), (0, 0, 2.58), m_red, bevel=0.03))
    parts.append(add_sphere("Dome", 0.54, (0, 0, 2.74), m_red, scale=(1.0, 1.0, 0.55)))
    join_objects(parts, "TelephoneBooth")
    export_glb("telephone_booth.glb")


# ---------------------------------------------------------
# 5. ROOFTOP FURNITURE UPGRADES (Lamp, Side Table, Velvet Ottoman)
# ---------------------------------------------------------
def build_upgrades():
    clear_scene()
    m_brass = make_mat("Brass", (0.90, 0.72, 0.22, 1.0), 0.3, 0.7)
    m_shade = make_mat("LampShade", (1.0, 0.88, 0.48, 1.0), 0.4)
    m_oak = make_mat("OakWood", (0.58, 0.34, 0.16, 1.0), 0.6)
    m_cup = make_mat("TeaCup", (0.96, 0.96, 0.98, 1.0), 0.25)
    m_velvet = make_mat("VelvetPlush", (0.54, 0.18, 0.68, 1.0), 0.8)
    m_tassel = make_mat("GoldTassel", (0.98, 0.78, 0.18, 1.0), 0.4)

    # Upgrade 1: Vintage Floor Lamp (positioned at right side of roof rack)
    lamp_parts = []
    lamp_parts.append(add_cyl("LampBase", 0.18, 0.06, (0.58, -0.52, 1.76), m_brass, segs=14))
    lamp_parts.append(add_cyl("LampPole", 0.035, 1.05, (0.58, -0.52, 2.28), m_brass, segs=10))
    lamp_parts.append(add_cone("LampShade", 0.28, 0.16, 0.34, (0.58, -0.52, 2.86), m_shade, segs=14))
    join_objects(lamp_parts, "Upgrade_Lamp")

    # Upgrade 2: Vintage Oak Side Table + Teacup (left side of roof rack)
    table_parts = []
    table_parts.append(add_box("TableTop", (0.48, 0.48, 0.07), (-0.56, -0.56, 2.22), m_oak, bevel=0.02))
    for tx in (-0.72, -0.40):
        for ty in (-0.72, -0.40):
            table_parts.append(add_cyl("TableLeg", 0.03, 0.48, (tx, ty, 1.96), m_oak, segs=8))
    table_parts.append(add_cyl("TeaCup", 0.09, 0.12, (-0.56, -0.56, 2.31), m_cup, segs=12))
    join_objects(table_parts, "Upgrade_Table")

    # Upgrade 3: Tufted Velvet Ottoman Cushion (front of roof rack)
    cush_parts = []
    cush_parts.append(add_box("OttomanBody", (0.74, 0.44, 0.24), (0, 0.42, 1.88), m_velvet, bevel=0.08))
    for cx in (-0.34, 0.34):
        for cy in (0.24, 0.60):
            cush_parts.append(add_sphere("Tassel", 0.05, (cx, cy, 1.86), m_tassel, segs=8))
    join_objects(cush_parts, "Upgrade_Cushion")

    export_glb("upgrades.glb")


if __name__ == "__main__":
    build_hatchback()
    build_bus()
    build_pigeon()
    build_telephone_booth()
    build_upgrades()
    print("All 5 GLB models built successfully!")
