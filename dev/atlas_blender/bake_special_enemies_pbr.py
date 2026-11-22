"""Wave 8 Slice p8_special_enemies: Bake 3 Cycles OptiX PBR special enemy GLBs.

Completes 100% Cycles-baked 3D Blender PBR coverage across every enemy archetype:
  - enemy-jammer.glb   (~1,250 tris, EW AWACS tilt-rotor with dorsal radome facing -Z)
  - enemy-dropship.glb (~1,350 tris, heavy armored VTOL carrier with shrouded fans facing -Z)
  - enemy-pylon.glb    (~950 tris, boss shield-relay obelisk pylon with cyan energy core)

Outputs under <out-dir>/atlas/enemies/ (default <repo>/public/atlas/enemies/).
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


def _special_enemy_materials():
    """Shared military-industrial + EW/energy Cycles PBR source materials."""
    return [
        # 0: Stealth dark slate composite armor
        _make_source_material('SpecArmor', (0.16, 0.19, 0.26), roughness=0.44, metallic=0.40, ao_distance=0.45, ao_only_local=True),
        # 1: Gunmetal steel frame / shrouds / nacelles
        _make_source_material('SpecSteel', (0.09, 0.11, 0.15), roughness=0.34, metallic=0.74, ao_distance=0.35, ao_only_local=True),
        # 2: Crimson / amber heavy assault accent
        _make_source_material('SpecCrimson', (0.60, 0.18, 0.16), roughness=0.42, metallic=0.22, ao_distance=0.40, ao_only_local=True),
        # 3: Violet EW stealth trim
        _make_source_material('SpecViolet', (0.46, 0.30, 0.72), roughness=0.36, metallic=0.45, ao_distance=0.35, ao_only_local=True),
        # 4: Glowing violet EW emitter
        _make_source_material('SpecVioletGlow', (0.78, 0.56, 1.0), roughness=0.18, emission=(0.74, 0.48, 1.0), emission_strength=1.5, ao_distance=0.25, ao_only_local=True),
        # 5: Glowing cyan shield-relay core
        _make_source_material('SpecCyanGlow', (0.44, 0.96, 1.0), roughness=0.14, emission=(0.38, 0.94, 1.0), emission_strength=1.6, ao_distance=0.25, ao_only_local=True),
        # 6: Glowing amber/red assault bay & thrusters
        _make_source_material('SpecRedGlow', (1.0, 0.34, 0.22), roughness=0.20, emission=(1.0, 0.30, 0.18), emission_strength=1.5, ao_distance=0.25, ao_only_local=True),
    ]


def _build_jammer(b: DualBuilder):
    """EW Jammer AWACS tilt-rotor in Blender Z-up (+Y forward -> -Z in glTF)."""
    # Faceted central stealth fuselage + nose radome
    b.box((0.0, 0.05, 0.0), (1.35, 3.35, 0.78), mat=0, bevel=0.10)
    b.cyl((0.0, 1.65, -0.02), (0.0, 2.75, -0.08), 0.54, 0.14, segs=10, high_segs=18, mat=0)
    b.box((0.0, 0.95, 0.42), (0.86, 1.15, 0.28), rot=(-0.18, 0.0, 0.0), mat=1, bevel=0.04)
    # Twin high swept wings + tilt-rotor nacelles + duct rings
    for side in (-1.0, 1.0):
        b.box((side * 1.95, -0.20, 0.12), (2.45, 1.08, 0.20), rot=(0.0, 0.0, side * -0.18), mat=3, bevel=0.03)
        b.cyl((side * 3.10, -0.35, 0.18), (side * 3.10, -0.35, 0.88), 0.34, 0.28, segs=10, high_segs=18, mat=0)
        b.torus_ring((side * 3.10, -0.35, 0.88), 0.96, 0.09, mat=1)
        b.sphere((side * 3.10, -0.58, 0.02), (0.20, 0.20, 0.18), mat=4)
        # Twin canted tail stabilizers
        b.box((side * 0.72, -1.85, 0.46), (0.12, 0.95, 0.72), rot=(0.0, side * 0.28, 0.0), mat=0, bevel=0.02)
    # Dorsal pylon struts + octagonal rotating EW AWACS radome saucer
    b.beam((-0.38, -0.25, 0.38), (-0.42, -0.25, 1.18), 0.11, mat=1)
    b.beam((0.38, -0.25, 0.38), (0.42, -0.25, 1.18), 0.11, mat=1)
    b.cyl((0.0, -0.25, 1.16), (0.0, -0.25, 1.48), 1.56, 1.48, segs=12, high_segs=24, mat=0, bevel=0.05)
    b.torus_ring((0.0, -0.25, 1.32), 1.54, 0.08, mat=4)
    b.dome((0.0, -0.25, 1.48), 0.78, 0.26, mat=3)
    b.sphere((0.0, 2.30, -0.18), (0.15, 0.15, 0.12), mat=4)


def _build_dropship(b: DualBuilder):
    """Heavy armored VTOL dropship carrier (+Y forward -> -Z in glTF)."""
    # Armored transport fuselage + sloped cockpit + belly bay
    b.box((0.0, 0.05, 0.08), (2.05, 4.15, 1.34), mat=0, bevel=0.12)
    b.box((0.0, 2.25, -0.06), (1.42, 1.10, 0.82), mat=0, bevel=0.09)
    b.box((0.0, 1.65, 0.62), (1.18, 1.15, 0.44), rot=(-0.24, 0.0, 0.0), mat=1, bevel=0.04)
    b.box((0.0, 0.10, 0.80), (1.46, 2.65, 0.22), mat=2, bevel=0.03)
    # Glowing red rear troop assault bay + angled ramp hatch
    b.box((0.0, -2.02, -0.14), (1.46, 0.24, 0.84), mat=6, bevel=0.02)
    b.box((0.0, -2.42, -0.52), (1.52, 0.92, 0.14), rot=(0.35, 0.0, 0.0), mat=1, bevel=0.02)
    # Chin twin autocannons
    for ox in (-0.34, 0.34):
        b.cyl((ox, 2.55, -0.46), (ox, 3.35, -0.52), 0.08, 0.065, segs=8, high_segs=14, mat=1)
    # Twin stub wings + massive shrouded VTOL tilt-fan nacelles
    for side in (-1.0, 1.0):
        b.box((side * 1.92, 0.08, 0.26), (1.78, 1.35, 0.34), mat=0, bevel=0.05)
        b.box((side * 1.92, 0.22, 0.46), (1.35, 0.32, 0.10), mat=2, bevel=0.02)
        b.torus_ring((side * 2.86, 0.10, 0.84), 1.18, 0.16, mat=1)
        b.cyl((side * 2.86, 0.10, 0.56), (side * 2.86, 0.10, 1.02), 0.32, 0.26, segs=10, high_segs=18, mat=0)
        b.cyl((side * 2.86, 0.10, 0.48), (side * 2.86, 0.10, 0.60), 0.24, 0.24, segs=8, high_segs=14, mat=6)
        # Rear stabilizer fins
        b.box((side * 1.05, -2.10, 0.62), (0.16, 0.98, 0.86), rot=(0.0, side * 0.18, 0.0), mat=0, bevel=0.02)


def _build_pylon(b: DualBuilder):
    """Boss shield-relay obelisk pylon centered at origin (Z-up)."""
    # Central glowing cyan crystalline energy core
    b.cyl((0.0, 0.0, -1.15), (0.0, 0.0, 0.0), 0.16, 0.82, segs=6, high_segs=12, mat=5)
    b.cyl((0.0, 0.0, 0.0), (0.0, 0.0, 1.15), 0.82, 0.16, segs=6, high_segs=12, mat=5)
    # Dual armored containment emitter rings
    b.torus_ring((0.0, 0.0, 0.48), 1.24, 0.11, mat=1)
    b.torus_ring((0.0, 0.0, -0.48), 1.24, 0.11, mat=1)
    b.torus_ring((0.0, 0.0, 0.0), 1.48, 0.08, mat=5)
    # 3 symmetric armored buttress stabilizer fins
    for i in range(3):
        ang = i * (math.tau / 3.0)
        cx, cy = math.cos(ang) * 1.32, math.sin(ang) * 1.32
        b.box((cx, cy, 0.0), (0.34, 0.56, 2.35), rot=(0.0, 0.0, ang), mat=0, bevel=0.04)
        b.box((math.cos(ang) * 1.50, math.sin(ang) * 1.50, 0.85), (0.18, 0.28, 0.48), rot=(0.0, 0.0, ang), mat=2, bevel=0.02)
        b.beam((math.cos(ang) * 0.45, math.sin(ang) * 0.45, 1.18), (cx, cy, 0.92), 0.08, mat=1)
        b.beam((math.cos(ang) * 0.45, math.sin(ang) * 0.45, -1.18), (cx, cy, -0.92), 0.08, mat=1)
    # Top and bottom cap emitter nodes
    b.cyl((0.0, 0.0, 1.10), (0.0, 0.0, 1.48), 0.42, 0.18, segs=8, high_segs=16, mat=1)
    b.cyl((0.0, 0.0, -1.48), (0.0, 0.0, -1.10), 0.18, 0.42, segs=8, high_segs=16, mat=1)


SPECIAL_ENEMY_SPECS = [
    ('enemy-jammer', _build_jammer, 1240, 960, 1520),
    ('enemy-dropship', _build_dropship, 1340, 1040, 1640),
    ('enemy-pylon', _build_pylon, 940, 720, 1180),
]


def bake_all_special_enemies(out_dir: Path, samples: int = 32, tex_size: int = 256):
    out_root = Path(out_dir) / 'atlas' / 'enemies'
    out_root.mkdir(parents=True, exist_ok=True)
    saved = []

    prev_tex_size = _blc.TEX_SIZE
    _blc.TEX_SIZE = int(tex_size)
    try:
        for slug, builder_fn, target_tris, min_tris, max_tris in SPECIAL_ENEMY_SPECS:
            scene = bpy.context.scene
            _clear_scene(scene)
            _setup_cycles(scene, samples=samples)

            src_mats = _special_enemy_materials()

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

            _unwrap_object_uv(low_obj, island_margin=0.025)

            with tempfile.TemporaryDirectory(prefix=f'nc_{slug}_') as tmp_dir:
                imgs = _create_bake_target_images(slug)
                _bake_pair_into_images(
                    scene,
                    [high_obj],
                    low_obj,
                    src_mats,
                    imgs,
                    cage_extrusion=0.032,
                    max_ray_dist=0.14,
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
                print(f'[P8_SPECIAL_ENEMIES] {slug}.glb: {tris} tris, {out_path.stat().st_size} bytes')
                saved.append(out_path)
    finally:
        _blc.TEX_SIZE = prev_tex_size

    return saved


def parse_args():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
    default_out = Path(__file__).resolve().parents[2] / 'public'
    parser = argparse.ArgumentParser(description='Bake Wave 8 special enemy GLBs via Cycles OptiX.')
    parser.add_argument('--out-dir', type=Path, default=default_out, help='Output root directory (writes <out-dir>/atlas/enemies/*.glb)')
    parser.add_argument('--samples', type=int, default=32, help='Cycles OptiX bake samples (default: 32)')
    parser.add_argument('--tex-size', type=int, default=256, help='Baked PBR texture size (default: 256)')
    return parser.parse_args(argv)


def main():
    args = parse_args()
    bake_all_special_enemies(args.out_dir.resolve(), samples=args.samples, tex_size=args.tex_size)


if __name__ == '__main__':
    main()
