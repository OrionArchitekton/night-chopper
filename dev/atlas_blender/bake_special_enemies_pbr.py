"""Wave 8 Slice p8_special_enemies: Bake 3 Cycles OptiX PBR special enemy GLBs.

Grounded military-SAR / industrial silhouettes across every special enemy archetype:
  - enemy-jammer.glb   (~1,260 tris, EW tilt-rotor with Erieye balance-beam AESA radar pod facing -Z)
  - enemy-dropship.glb (~1,360 tris, heavy armored VTOL carrier with shrouded fans facing -Z)
  - enemy-pylon.glb    (~980 tris, armored tactical relay turret & radiator mast with amber strobe)

Includes TEXCOORD_1 ('UVLightmap') secondary non-overlapping UV channel on all exported GLBs.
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

from common import ensure_lightmap_uv2  # noqa: E402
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
    """Shared military-industrial + EW Cycles PBR source materials."""
    return [
        # 0: Stealth dark slate composite armor
        _make_source_material('SpecArmor', (0.16, 0.19, 0.25), roughness=0.44, metallic=0.42, ao_distance=0.45, ao_only_local=True),
        # 1: Gunmetal steel frame / shrouds / nacelles
        _make_source_material('SpecSteel', (0.09, 0.11, 0.15), roughness=0.32, metallic=0.78, ao_distance=0.35, ao_only_local=True),
        # 2: Crimson / hazard ochre military trim
        _make_source_material('SpecCrimson', (0.64, 0.22, 0.14), roughness=0.40, metallic=0.22, ao_distance=0.40, ao_only_local=True),
        # 3: Dark gunmetal anodized AESA array casing
        _make_source_material('SpecArrayCase', (0.24, 0.27, 0.36), roughness=0.36, metallic=0.55, ao_distance=0.35, ao_only_local=True),
        # 4: Glowing violet/amber EW AESA telemetry strip
        _make_source_material('SpecEwGlow', (0.82, 0.56, 1.0), roughness=0.18, emission=(0.76, 0.48, 1.0), emission_strength=1.4, ao_distance=0.25, ao_only_local=True),
        # 5: Warm amber/orange tactical relay emitter strobe
        _make_source_material('SpecRelayAmber', (1.0, 0.58, 0.22), roughness=0.16, emission=(1.0, 0.52, 0.16), emission_strength=1.6, ao_distance=0.25, ao_only_local=True),
        # 6: Glowing red assault bay & thrusters
        _make_source_material('SpecRedGlow', (1.0, 0.34, 0.22), roughness=0.20, emission=(1.0, 0.30, 0.18), emission_strength=1.5, ao_distance=0.25, ao_only_local=True),
    ]


def _build_jammer(b: DualBuilder):
    """EW Jammer tilt-rotor with Erieye rectangular dorsal AESA radar beam (+Y forward -> -Z)."""
    b.box((0.0, 0.05, 0.0), (1.32, 3.40, 0.76), mat=0, bevel=0.10)
    b.cyl((0.0, 1.68, -0.02), (0.0, 2.78, -0.08), 0.52, 0.14, segs=10, high_segs=18, mat=0)
    b.box((0.0, 0.96, 0.42), (0.84, 1.14, 0.26), rot=(-0.18, 0.0, 0.0), mat=1, bevel=0.04)
    for side in (-1.0, 1.0):
        b.box((side * 1.95, -0.20, 0.12), (2.45, 1.08, 0.20), rot=(0.0, 0.0, side * -0.18), mat=3, bevel=0.03)
        b.cyl((side * 3.10, -0.35, 0.18), (side * 3.10, -0.35, 0.88), 0.34, 0.28, segs=10, high_segs=18, mat=0)
        b.torus_ring((side * 3.10, -0.35, 0.88), 0.96, 0.09, mat=1)
        b.sphere((side * 3.10, -0.58, 0.02), (0.18, 0.18, 0.16), mat=4)
        b.box((side * 0.72, -1.85, 0.46), (0.12, 0.95, 0.72), rot=(0.0, side * 0.28, 0.0), mat=0, bevel=0.02)
    # Dorsal struts + grounded Erieye balance-beam rectangular phased-array pod (zero UFO saucer)
    b.beam((0.0, 0.65, 0.38), (0.0, 0.55, 1.18), 0.11, mat=1)
    b.beam((0.0, -0.95, 0.38), (0.0, -0.85, 1.18), 0.11, mat=1)
    b.box((0.0, -0.15, 1.32), (0.56, 2.88, 0.38), mat=3, bevel=0.05)
    b.box((0.0, -0.15, 1.53), (0.42, 2.64, 0.08), mat=2, bevel=0.02)
    for side in (-1.0, 1.0):
        b.box((side * 0.30, -0.15, 1.32), (0.05, 2.38, 0.20), mat=4, bevel=0.01)
    b.cyl((0.0, 1.28, 1.32), (0.0, 1.62, 1.32), 0.24, 0.08, segs=8, high_segs=14, mat=1)
    b.sphere((0.0, 2.32, -0.18), (0.14, 0.14, 0.12), mat=4)


def _build_dropship(b: DualBuilder):
    """Heavy armored VTOL dropship carrier (+Y forward -> -Z in glTF)."""
    b.box((0.0, 0.05, 0.08), (2.05, 4.15, 1.34), mat=0, bevel=0.12)
    b.box((0.0, 2.25, -0.06), (1.42, 1.10, 0.82), mat=0, bevel=0.09)
    b.box((0.0, 1.65, 0.62), (1.18, 1.15, 0.44), rot=(-0.24, 0.0, 0.0), mat=1, bevel=0.04)
    b.box((0.0, 0.10, 0.80), (1.46, 2.65, 0.22), mat=2, bevel=0.03)
    b.box((0.0, -2.02, -0.14), (1.46, 0.24, 0.84), mat=6, bevel=0.02)
    b.box((0.0, -2.42, -0.52), (1.52, 0.92, 0.14), rot=(0.35, 0.0, 0.0), mat=1, bevel=0.02)
    for ox in (-0.34, 0.34):
        b.cyl((ox, 2.55, -0.46), (ox, 3.35, -0.52), 0.08, 0.065, segs=8, high_segs=14, mat=1)
    for side in (-1.0, 1.0):
        b.box((side * 1.92, 0.08, 0.26), (1.78, 1.35, 0.34), mat=0, bevel=0.05)
        b.box((side * 1.92, 0.22, 0.46), (1.35, 0.32, 0.10), mat=2, bevel=0.02)
        b.torus_ring((side * 2.86, 0.10, 0.84), 1.18, 0.16, mat=1)
        b.cyl((side * 2.86, 0.10, 0.56), (side * 2.86, 0.10, 1.02), 0.32, 0.26, segs=10, high_segs=18, mat=0)
        b.cyl((side * 2.86, 0.10, 0.48), (side * 2.86, 0.10, 0.60), 0.24, 0.24, segs=8, high_segs=14, mat=6)
        b.box((side * 1.05, -2.10, 0.62), (0.16, 0.98, 0.86), rot=(0.0, side * 0.18, 0.0), mat=0, bevel=0.02)


def _build_pylon(b: DualBuilder):
    """Grounded armored tactical relay turret & radiator mast (Z-up)."""
    # Heavy octagonal steel base collar + central armored mast column
    b.cyl((0.0, 0.0, -1.42), (0.0, 0.0, -0.92), 1.18, 1.02, segs=8, high_segs=16, mat=1, bevel=0.04)
    b.cyl((0.0, 0.0, -0.92), (0.0, 0.0, 1.18), 0.58, 0.44, segs=10, high_segs=20, mat=0, bevel=0.03)
    # Armored microwave waveguide rings & warm amber tactical strobe band
    b.torus_ring((0.0, 0.0, 0.54), 1.18, 0.10, mat=1)
    b.torus_ring((0.0, 0.0, -0.44), 1.18, 0.10, mat=1)
    b.cyl((0.0, 0.0, -0.08), (0.0, 0.0, 0.32), 0.68, 0.68, segs=12, high_segs=20, mat=5)
    # 3 armored heat-sink radiator fins + steel truss struts
    for i in range(3):
        ang = i * (math.tau / 3.0)
        cx, cy = math.cos(ang) * 1.28, math.sin(ang) * 1.28
        b.box((cx, cy, 0.04), (0.30, 0.58, 2.15), rot=(0.0, 0.0, ang), mat=0, bevel=0.04)
        b.box((math.cos(ang) * 1.46, math.sin(ang) * 1.46, 0.78), (0.16, 0.30, 0.44), rot=(0.0, 0.0, ang), mat=2, bevel=0.02)
        b.beam((math.cos(ang) * 0.44, math.sin(ang) * 0.44, 1.08), (cx, cy, 0.88), 0.08, mat=1)
        b.beam((math.cos(ang) * 0.52, math.sin(ang) * 0.52, -0.92), (cx, cy, -0.82), 0.08, mat=1)
    # Top telemetry whip collar & strobe cap
    b.cyl((0.0, 0.0, 1.18), (0.0, 0.0, 1.54), 0.38, 0.16, segs=8, high_segs=16, mat=1)
    b.sphere((0.0, 0.0, 1.62), (0.14, 0.14, 0.14), mat=5)


SPECIAL_ENEMY_SPECS = [
    ('enemy-jammer', _build_jammer, 1260, 980, 1560),
    ('enemy-dropship', _build_dropship, 1360, 1040, 1660),
    ('enemy-pylon', _build_pylon, 980, 760, 1240),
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
                ensure_lightmap_uv2(low_obj, island_margin=0.03)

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
