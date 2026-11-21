"""Slice B0 smoke test: high-poly beveled rotor hub baked via Cycles OPTIX to GLB."""
import argparse
import math
from pathlib import Path
import sys

import bmesh
import bpy
import mathutils

SCRIPT_DIR = Path(__file__).resolve().parent
if str(SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPT_DIR))

from common import (  # noqa: E402
    add_bevel_and_weighted_normals,
    bake_high_to_low,
    clean_scene,
    export_glb,
    init_cycles_optix,
    make_pbr_material,
    parse_script_args,
    set_seed,
    set_smooth_polygons,
    unwrap_smart,
)


def _add_cylinder(bm, matrix, radius_bottom, radius_top, depth, segments=24, mat_index=0):
    res = bmesh.ops.create_cone(
        bm,
        cap_ends=True,
        cap_tris=True,
        segments=segments,
        radius1=radius_bottom,
        radius2=radius_top,
        depth=depth,
        matrix=matrix,
    )
    verts = set(res["verts"])
    for f in bm.faces:
        if all(v in verts for v in f.verts):
            f.material_index = mat_index


def _build_high_poly_hub():
    bm = bmesh.new()
    # Core forged hub drum (slot 0 = graphite)
    _add_cylinder(bm, mathutils.Matrix.Translation((0.0, 0.0, 0.0)), 0.30, 0.27, 0.16, 32, 0)
    # Recessed upper shoulder ring (slot 1 = alloy)
    _add_cylinder(bm, mathutils.Matrix.Translation((0.0, 0.0, 0.10)), 0.21, 0.19, 0.06, 32, 1)
    # Top aerodynamic hub cap (slot 2 = marigold paint)
    _add_cylinder(bm, mathutils.Matrix.Translation((0.0, 0.0, 0.15)), 0.17, 0.08, 0.07, 24, 2)

    # 4 blade pitch horns and elastomeric damper sleeves around Z
    for i in range(4):
        ang = i * (math.pi * 0.5)
        rot_z = mathutils.Matrix.Rotation(ang, 4, "Z")
        rot_y = mathutils.Matrix.Rotation(math.pi * 0.5, 4, "Y")
        arm_mat = rot_z @ mathutils.Matrix.Translation((0.36, 0.0, 0.0)) @ rot_y
        _add_cylinder(bm, arm_mat, 0.062, 0.052, 0.24, 16, 1)
        cuff_mat = rot_z @ mathutils.Matrix.Translation((0.46, 0.0, 0.0)) @ rot_y
        _add_cylinder(bm, cuff_mat, 0.072, 0.070, 0.08, 16, 0)

    # 8 perimeter flange bolts on top face
    for i in range(8):
        ang = i * (math.pi * 0.25) + (math.pi * 0.125)
        bx = 0.23 * math.cos(ang)
        by = 0.23 * math.sin(ang)
        bolt_mat = mathutils.Matrix.Translation((bx, by, 0.088))
        _add_cylinder(bm, bolt_mat, 0.018, 0.016, 0.024, 6, 1)

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new("SmokeRotorHubHiMesh")
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new("SmokeRotorHubHi", mesh)
    bpy.context.scene.collection.objects.link(obj)
    obj.data.materials.append(
        make_pbr_material("SmokeGraphite", (0.08, 0.12, 0.15, 1.0), roughness=0.45, metallic=0.25)
    )
    obj.data.materials.append(
        make_pbr_material("SmokeAlloy", (0.55, 0.62, 0.65, 1.0), roughness=0.24, metallic=0.86)
    )
    obj.data.materials.append(
        make_pbr_material("SmokeMarigold", (0.85, 0.34, 0.04, 1.0), roughness=0.34, metallic=0.18)
    )
    add_bevel_and_weighted_normals(obj, bevel_width=0.006, segments=2, angle_deg=35.0)
    return obj


def _build_low_poly_hub():
    bm = bmesh.new()
    _add_cylinder(bm, mathutils.Matrix.Translation((0.0, 0.0, 0.0)), 0.33, 0.28, 0.18, 16, 0)
    _add_cylinder(bm, mathutils.Matrix.Translation((0.0, 0.0, 0.13)), 0.20, 0.09, 0.10, 12, 0)
    for i in range(4):
        ang = i * (math.pi * 0.5)
        rot_z = mathutils.Matrix.Rotation(ang, 4, "Z")
        rot_y = mathutils.Matrix.Rotation(math.pi * 0.5, 4, "Y")
        arm_mat = rot_z @ mathutils.Matrix.Translation((0.36, 0.0, 0.0)) @ rot_y
        _add_cylinder(bm, arm_mat, 0.072, 0.068, 0.26, 8, 0)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)

    mesh = bpy.data.meshes.new("SmokeRotorHubLoMesh")
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new("smoke-rotor-hub", mesh)
    bpy.context.scene.collection.objects.link(obj)
    obj.data.materials.append(make_pbr_material("SmokePlaceholder", (0.5, 0.5, 0.5, 1.0)))
    set_smooth_polygons(obj, True)
    unwrap_smart(obj, margin=0.02)
    return obj


def _setup_neutral_world():
    scene = bpy.context.scene
    if scene.world is None:
        scene.world = bpy.data.worlds.new("SmokeWorld")
    scene.world.use_nodes = True
    bg = scene.world.node_tree.nodes.get("Background")
    if bg is not None:
        bg.inputs["Color"].default_value = (0.35, 0.35, 0.35, 1.0)
        bg.inputs["Strength"].default_value = 1.0


def main(argv=None):
    parser = argparse.ArgumentParser(description="Bake B0 smoke rotor hub GLB.")
    parser.add_argument("--out-dir", required=True, help="Root output directory")
    args = parser.parse_args(argv if argv is not None else parse_script_args())

    out_dir = Path(args.out_dir)
    smoke_dir = out_dir / "smoke"
    smoke_dir.mkdir(parents=True, exist_ok=True)

    clean_scene()
    set_seed(42)
    init_cycles_optix(samples=16, tile_size=512, denoise=True)
    _setup_neutral_world()

    hi_hub = _build_high_poly_hub()
    lo_hub = _build_low_poly_hub()

    bake_high_to_low(
        [hi_hub],
        lo_hub,
        smoke_dir / "smoke-hub",
        size=256,
        samples=16,
        bake_emissive=False,
        quality=85,
        material_name="SmokeHubPBR",
    )

    glb_path = smoke_dir / "smoke-test.glb"
    size_bytes = export_glb(glb_path, objects=[lo_hub], image_quality=85)
    print(f"SMOKE_GLB_OK {size_bytes}")


if __name__ == "__main__":
    main()
