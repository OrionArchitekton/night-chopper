"""Pass 4B Slice p4b_rooftops: Bake 4 Cycles OptiX PBR modular rooftop prop GLBs.

Outputs under <out-dir>/atlas/props/ (default <repo>/public/atlas/props/):
  - roof-hvac.glb      (~800 tris, normalized to [-0.5, 0.5]^3 for roofs InstancedMesh)
  - roof-tank.glb      (~950 tris, centered matching CylinderGeometry(0.68, 0.72, 1.15))
  - roof-penthouse.glb (~850 tris, normalized to [-0.5, 0.5]^3 for pentMesh InstancedMesh)
  - roof-dish.glb      (~850 tris, centered matching ConeGeometry(0.55, 0.32))

Reuses the proven Blender 5.2.2 LTS Cycles OptiX DualBuilder high-to-low bake
and glTF export pipeline from bake_landmarks_crew.py.
"""

from __future__ import annotations

import argparse
import math
import sys
import tempfile
from pathlib import Path

import bpy
from mathutils import Matrix

SCRIPT_DIR = Path(__file__).resolve().parent
if str(SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPT_DIR))

import bake_landmarks_crew as _blc  # noqa: E402
from bake_landmarks_crew import (  # noqa: E402
    DualBuilder,
    _bake_pair_into_images,
    _clear_scene,
    _create_bake_target_images,
    _export_glb,
    _finalize_baked_images_and_material,
    _make_source_material,
    _setup_cycles,
    _tri_count,
    _unwrap_object_uv,
)


def _rooftop_palette_materials():
    """Industrial architectural rooftop Cycles PBR material palette."""
    return [
        # 0: Weathered galvanized sheet metal / HVAC housing
        _make_source_material('RoofMetal', (0.36, 0.41, 0.45), roughness=0.52, metallic=0.42, ao_distance=0.35, ao_only_local=True),
        # 1: Dark structural steel / vents / fan grilles
        _make_source_material('RoofSteel', (0.14, 0.17, 0.21), roughness=0.40, metallic=0.72, ao_distance=0.30, ao_only_local=True),
        # 2: Architectural precast concrete / penthouse shell
        _make_source_material('RoofConcrete', (0.32, 0.36, 0.40), roughness=0.76, metallic=0.06, ao_distance=0.40, ao_only_local=True),
        # 3: Painted industrial dish / tank cladding
        _make_source_material('RoofCladding', (0.58, 0.63, 0.67), roughness=0.38, metallic=0.35, ao_distance=0.35, ao_only_local=True),
        # 4: Safety rust / copper pipe accent
        _make_source_material('RoofPipe', (0.48, 0.28, 0.18), roughness=0.46, metallic=0.58, ao_distance=0.25, ao_only_local=True),
        # 5: Subtle warm status / aviation beacon LED
        _make_source_material('RoofBeacon', (1.0, 0.56, 0.24), roughness=0.20, emission=(1.0, 0.52, 0.18), emission_strength=1.1, ao_distance=0.20, ao_only_local=True),
    ]


def _build_roof_hvac(b: DualBuilder):
    """Industrial rooftop HVAC chiller normalized to [-0.5, 0.5]^3 (Blender Z-up)."""
    # Steel base skid rails
    b.box((0.0, -0.38, -0.44), (0.94, 0.10, 0.12), mat=1, bevel=0.015)
    b.box((0.0, 0.38, -0.44), (0.94, 0.10, 0.12), mat=1, bevel=0.015)
    # Main bevelled galvanized chiller body
    b.box((0.0, 0.0, -0.04), (0.88, 0.84, 0.68), mat=0, bevel=0.04)
    # Top cap flange
    b.box((0.0, 0.0, 0.32), (0.92, 0.88, 0.07), mat=1, bevel=0.015)
    # Dual circular fan shrouds & central motor hubs on top
    for oy in (-0.21, 0.21):
        b.torus_ring((0.0, oy, 0.40), 0.18, 0.045, mat=1)
        b.cyl((0.0, oy, 0.34), (0.0, oy, 0.44), 0.06, 0.05, segs=8, high_segs=14, mat=0)
    # Side louver intake panels on +/-X faces
    for sx in (-1.0, 1.0):
        for iz in (-0.18, -0.02, 0.14):
            b.box((sx * 0.45, 0.0, iz), (0.05, 0.64, 0.06), mat=1, bevel=0.01)
    # Chilled-water pipe manifold along +Y end
    b.cyl((-0.22, 0.44, -0.28), (-0.22, 0.44, 0.16), 0.045, 0.045, segs=8, high_segs=14, mat=4)
    b.cyl((0.22, 0.44, -0.28), (0.22, 0.44, 0.16), 0.045, 0.045, segs=8, high_segs=14, mat=4)
    b.cyl((-0.22, 0.44, 0.14), (0.22, 0.44, 0.14), 0.04, 0.04, segs=8, high_segs=14, mat=4)
    b.sphere((0.36, -0.36, 0.42), (0.04, 0.04, 0.04), mat=5)


def _build_roof_tank(b: DualBuilder):
    """Elevated industrial rooftop water tower centered at origin (z in [-0.58, +0.62])."""
    # 4 steel support legs + perimeter ring base
    leg_r = 0.44
    for i in range(4):
        ang = (i + 0.5) * math.pi * 0.5
        lx, ly = math.cos(ang) * leg_r, math.sin(ang) * leg_r
        b.beam((lx * 1.15, ly * 1.15, -0.58), (lx * 0.88, ly * 0.88, -0.14), 0.055, mat=1)
    b.torus_ring((0.0, 0.0, -0.34), 0.45, 0.035, mat=1)
    # Platform deck under tank
    b.cyl((0.0, 0.0, -0.16), (0.0, 0.0, -0.08), 0.68, 0.68, segs=12, high_segs=20, mat=1, bevel=0.02)
    # Main cylindrical water tank barrel + steel tension bands
    b.cyl((0.0, 0.0, -0.08), (0.0, 0.0, 0.42), 0.58, 0.56, segs=14, high_segs=24, mat=3)
    for bz in (0.02, 0.18, 0.34):
        b.torus_ring((0.0, 0.0, bz), 0.58, 0.022, mat=1)
    # Conical metal roof + top vent cap
    b.cyl((0.0, 0.0, 0.42), (0.0, 0.0, 0.62), 0.62, 0.10, segs=14, high_segs=24, mat=0)
    b.cyl((0.0, 0.0, 0.60), (0.0, 0.0, 0.68), 0.12, 0.12, segs=10, high_segs=16, mat=1)
    # Central insulated riser pipe + side service ladder
    b.cyl((0.0, 0.0, -0.58), (0.0, 0.0, -0.08), 0.11, 0.11, segs=8, high_segs=14, mat=4)
    b.beam((0.62, -0.10, -0.56), (0.62, -0.10, 0.42), 0.022, mat=1)
    b.beam((0.62, 0.10, -0.56), (0.62, 0.10, 0.42), 0.022, mat=1)
    for rz in (-0.40, -0.22, -0.04, 0.14, 0.32):
        b.beam((0.62, -0.10, rz), (0.62, 0.10, rz), 0.016, mat=1)


def _build_roof_penthouse(b: DualBuilder):
    """Architectural mechanical penthouse normalized to [-0.5, 0.5]^3 (Blender Z-up)."""
    # Main bevelled concrete/steel core
    b.box((0.0, 0.0, -0.04), (0.90, 0.90, 0.84), mat=2, bevel=0.04)
    # Roof parapet flashing collar
    b.box((0.0, 0.0, 0.41), (0.96, 0.96, 0.10), mat=0, bevel=0.02)
    b.box((0.0, 0.0, 0.46), (0.76, 0.76, 0.04), mat=1, bevel=0.01)
    # Recessed steel bulkhead access door on +Y face + lintel canopy
    b.box((-0.18, 0.46, -0.12), (0.28, 0.05, 0.56), mat=1, bevel=0.015)
    b.box((-0.18, 0.49, 0.20), (0.34, 0.10, 0.05), mat=0, bevel=0.01)
    b.sphere((-0.08, 0.50, -0.14), (0.025, 0.025, 0.025), mat=5)
    # Industrial exhaust louver bank on +X and -X sides
    for sx in (-1.0, 1.0):
        b.box((sx * 0.46, 0.0, 0.04), (0.05, 0.58, 0.36), mat=1, bevel=0.015)
        for iz in (-0.06, 0.04, 0.14):
            b.box((sx * 0.48, 0.0, iz), (0.03, 0.50, 0.04), mat=0, bevel=0.008)
    # Rooftop exhaust vent flue + gooseneck cap
    b.cyl((0.24, -0.20, 0.44), (0.24, -0.20, 0.60), 0.09, 0.08, segs=10, high_segs=16, mat=0)
    b.cyl((0.24, -0.20, 0.60), (0.24, -0.20, 0.65), 0.12, 0.04, segs=10, high_segs=16, mat=1)


def _build_roof_dish(b: DualBuilder):
    """Parabolic comms/radar dish assembly centered at origin (matching ConeGeometry(0.55, 0.32))."""
    # Pedestal base + rear transceiver electronics housing
    b.cyl((0.0, 0.0, -0.44), (0.0, 0.0, -0.16), 0.24, 0.16, segs=10, high_segs=18, mat=1, bevel=0.02)
    b.box((0.0, -0.12, -0.10), (0.28, 0.26, 0.24), mat=0, bevel=0.03)
    # Stepped parabolic dish reflector + reinforcement rim ring (open toward +Z matching ConeGeometry)
    b.cyl((0.0, 0.0, -0.04), (0.0, 0.0, 0.12), 0.22, 0.48, segs=16, high_segs=28, mat=3)
    b.cyl((0.0, 0.0, 0.12), (0.0, 0.0, 0.22), 0.48, 0.58, segs=16, high_segs=28, mat=3)
    b.torus_ring((0.0, 0.0, 0.22), 0.58, 0.032, mat=1)
    # Central feedhorn tripod struts + glowing telemetry transceiver tip
    feed_top = (0.0, 0.0, 0.48)
    for i in range(3):
        ang = i * (math.tau / 3.0)
        b.beam((math.cos(ang) * 0.46, math.sin(ang) * 0.46, 0.16), feed_top, 0.022, mat=1)
    b.cyl((0.0, 0.0, 0.38), (0.0, 0.0, 0.52), 0.075, 0.045, segs=10, high_segs=16, mat=0)
    b.sphere((0.0, 0.0, 0.54), (0.055, 0.055, 0.055), mat=5)


ROOFTOP_SPECS = [
    ('roof-hvac', _build_roof_hvac, 820, 620, 1020),
    ('roof-tank', _build_roof_tank, 960, 720, 1180),
    ('roof-penthouse', _build_roof_penthouse, 840, 640, 1040),
    ('roof-dish', _build_roof_dish, 860, 640, 1060),
]


def bake_all_rooftops(out_dir: Path, samples: int = 32, tex_size: int = 256):
    out_root = Path(out_dir) / 'atlas' / 'props'
    out_root.mkdir(parents=True, exist_ok=True)
    saved = []

    prev_tex_size = _blc.TEX_SIZE
    _blc.TEX_SIZE = int(tex_size)
    try:
        for slug, builder_fn, target_tris, min_tris, max_tris in ROOFTOP_SPECS:
            scene = bpy.context.scene
            _clear_scene(scene)
            _setup_cycles(scene, samples=samples)

            src_mats = _rooftop_palette_materials()

            b_high = DualBuilder(high_mode=True)
            builder_fn(b_high)
            high_obj = b_high.to_mesh_object(f'high-{slug}', src_mats)

            b_low = DualBuilder(high_mode=False)
            builder_fn(b_low)
            low_obj = b_low.to_mesh_object(
                slug,
                src_mats,
                target_tris=target_tris,
                min_tris=min_tris,
                max_tris=max_tris,
            )

            _unwrap_object_uv(low_obj, island_margin=0.03)

            with tempfile.TemporaryDirectory(prefix=f'nc_{slug}_') as tmp_dir:
                imgs = _create_bake_target_images(slug)
                _bake_pair_into_images(
                    scene,
                    [high_obj],
                    low_obj,
                    src_mats,
                    imgs,
                    cage_extrusion=0.025,
                    max_ray_dist=0.10,
                    use_clear=True,
                )
                pbr_mat = _finalize_baked_images_and_material(slug, imgs, tmp_dir)

                bpy.data.objects.remove(high_obj, do_unlink=True)
                low_obj.data.materials.clear()
                low_obj.data.materials.append(pbr_mat)

                root = bpy.data.objects.new(f'{slug}-root', None)
                scene.collection.objects.link(root)
                low_obj.parent = root
                low_obj.matrix_parent_inverse = Matrix.Identity(4)

                out_path = out_root / f'{slug}.glb'
                _export_glb([root, low_obj], out_path)
                tris = _tri_count(low_obj)
                print(f'[P4B_ROOFTOPS] {slug}.glb: {tris} tris, {out_path.stat().st_size} bytes')
                saved.append(out_path)
    finally:
        _blc.TEX_SIZE = prev_tex_size

    return saved


def parse_args():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
    default_out = Path(__file__).resolve().parents[2] / 'public'
    parser = argparse.ArgumentParser(description='Bake Pass 4B modular rooftop prop GLBs via Cycles OptiX.')
    parser.add_argument('--out-dir', type=Path, default=default_out, help='Output root directory (writes <out-dir>/atlas/props/*.glb)')
    parser.add_argument('--samples', type=int, default=32, help='Cycles OptiX bake samples (default: 32)')
    parser.add_argument('--tex-size', type=int, default=256, help='Baked PBR texture size (default: 256)')
    return parser.parse_args(argv)


def main():
    args = parse_args()
    bake_all_rooftops(args.out_dir.resolve(), samples=args.samples, tex_size=args.tex_size)


if __name__ == '__main__':
    main()
