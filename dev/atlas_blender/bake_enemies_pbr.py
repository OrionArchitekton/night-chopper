"""Pass 4 Slice p4_enemies: Bake 4 Cycles OptiX PBR standard enemy archetype GLBs.

Outputs under <out-dir>/atlas/enemies/ (default <repo>/public/atlas/enemies/):
  - enemy-interceptor.glb  (~1,400 tris, stealth forward-swept interceptor facing -Z in glTF)
  - enemy-gunship.glb      (~1,500 tris, armored twin-pod assault gunship/bomber facing -Z)
  - enemy-drone.glb        (~1,200 tris, hex-armored autonomous quad-ducted drone facing -Z)
  - enemy-flak.glb         (~1,350 tris, armored hexagonal twin-barrel AA emplacement)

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


def _enemy_palette_materials():
    """Shared military-industrial Cycles PBR source material palette."""
    return [
        # 0: Dark slate composite armor
        _make_source_material('EnemyArmor', (0.14, 0.16, 0.20), roughness=0.46, metallic=0.38, ao_distance=0.45, ao_only_local=True),
        # 1: Gunmetal steel frame / barrels
        _make_source_material('EnemySteel', (0.09, 0.10, 0.13), roughness=0.34, metallic=0.72, ao_distance=0.35, ao_only_local=True),
        # 2: Crimson/rust hostile accent stripe
        _make_source_material('EnemyAccent', (0.58, 0.15, 0.14), roughness=0.42, metallic=0.18, ao_distance=0.40, ao_only_local=True),
        # 3: Smoked armored canopy glass
        _make_source_material('EnemyCanopy', (0.05, 0.09, 0.14), roughness=0.10, metallic=0.45, ao_distance=0.30, ao_only_local=True),
        # 4: Glowing amber/orange engine & thruster core
        _make_source_material('EnemyThruster', (1.0, 0.48, 0.14), roughness=0.20, emission=(1.0, 0.44, 0.10), emission_strength=1.4, ao_distance=0.25, ao_only_local=True),
        # 5: Glowing crimson sensor / optic eye
        _make_source_material('EnemyOptic', (1.0, 0.16, 0.16), roughness=0.16, emission=(1.0, 0.14, 0.14), emission_strength=1.5, ao_distance=0.25, ao_only_local=True),
        # 6: Weathered concrete / heavy plinth
        _make_source_material('EnemyPlinth', (0.24, 0.25, 0.27), roughness=0.78, metallic=0.05, ao_distance=0.55, ao_only_local=True),
    ]


def _build_interceptor(b: DualBuilder):
    """Stealth swept-wing interceptor in Blender Z-up (+Y forward -> -Z in glTF)."""
    # Main sleek fuselage + bevelled nosecone
    b.box((0.0, 0.15, 0.0), (1.05, 3.1, 0.54), mat=0, bevel=0.08)
    b.cyl((0.0, 1.65, -0.02), (0.0, 3.05, -0.06), 0.44, 0.08, segs=10, high_segs=20, mat=0)
    b.box((0.0, 1.55, 0.02), (0.48, 1.2, 0.18), mat=2, bevel=0.03)
    # Recessed smoked canopy
    b.sphere((0.0, 0.85, 0.28), (0.38, 0.92, 0.26), mat=3)
    b.box((0.0, 0.85, 0.20), (0.82, 1.55, 0.12), mat=1, bevel=0.02)
    # Twin side air intakes + swept main wings + wingtip rails
    for side in (-1.0, 1.0):
        b.box((side * 0.78, 0.30, -0.04), (0.46, 1.85, 0.44), mat=1, bevel=0.05)
        b.box((side * 1.95, -0.35, -0.02), (2.25, 1.35, 0.12), rot=(0.0, 0.0, side * -0.34), mat=0, bevel=0.03)
        b.box((side * 2.10, -0.10, 0.05), (1.65, 0.24, 0.06), rot=(0.0, 0.0, side * -0.34), mat=2, bevel=0.02)
        b.cyl((side * 3.02, -0.15, -0.06), (side * 3.02, -1.25, -0.06), 0.07, 0.07, segs=8, high_segs=14, mat=1)
        # Canted twin tail fins
        b.box((side * 0.72, -1.45, 0.52), (0.10, 1.15, 0.88), rot=(0.0, side * 0.30, 0.0), mat=0, bevel=0.02)
        b.box((side * 0.82, -1.55, 0.72), (0.12, 0.48, 0.18), rot=(0.0, side * 0.30, 0.0), mat=2, bevel=0.01)
        # Twin afterburner nozzles + glowing cores
        b.cyl((side * 0.36, -1.35, -0.02), (side * 0.36, -1.92, -0.02), 0.28, 0.22, segs=12, high_segs=20, mat=1)
        b.cyl((side * 0.36, -1.78, -0.02), (side * 0.36, -1.95, -0.02), 0.18, 0.16, segs=10, high_segs=16, mat=4)
    # Nose sensor optic
    b.sphere((0.0, 2.35, -0.14), (0.12, 0.16, 0.10), mat=5)


def _build_gunship(b: DualBuilder):
    """Armored twin-pod assault gunship/bomber (+Y forward -> -Z in glTF)."""
    # Heavy armored hull + nose turret chin
    b.box((0.0, 0.10, 0.06), (1.42, 3.25, 0.96), mat=0, bevel=0.10)
    b.box((0.0, 1.95, -0.08), (1.05, 0.95, 0.62), mat=0, bevel=0.08)
    b.box((0.0, 1.35, 0.50), (0.94, 1.18, 0.42), rot=(-0.22, 0.0, 0.0), mat=3, bevel=0.04)
    b.box((0.0, 0.0, 0.62), (1.08, 1.85, 0.24), mat=1, bevel=0.04)
    b.box((0.0, 0.45, 0.76), (0.96, 0.42, 0.12), mat=2, bevel=0.02)
    # Chin autocannon housing + barrels
    b.sphere((0.0, 2.15, -0.52), (0.28, 0.32, 0.24), mat=1)
    b.cyl((-0.10, 2.25, -0.54), (-0.10, 3.05, -0.58), 0.06, 0.05, segs=8, high_segs=14, mat=1)
    b.cyl((0.10, 2.25, -0.54), (0.10, 3.05, -0.58), 0.06, 0.05, segs=8, high_segs=14, mat=1)
    b.sphere((0.0, 2.48, -0.26), (0.14, 0.14, 0.12), mat=5)
    # Stub wings, rocket pods, and twin ducted engine nacelles
    for side in (-1.0, 1.0):
        b.box((side * 1.65, 0.05, 0.04), (1.95, 1.25, 0.24), rot=(0.0, side * -0.10, side * -0.12), mat=0, bevel=0.04)
        b.box((side * 1.70, 0.35, 0.18), (1.45, 0.26, 0.08), mat=2, bevel=0.02)
        # Underwing rocket pod
        b.cyl((side * 1.75, 0.80, -0.34), (side * 1.75, -0.55, -0.34), 0.32, 0.30, segs=12, high_segs=20, mat=1)
        b.cyl((side * 1.75, 0.85, -0.34), (side * 1.75, 0.72, -0.34), 0.26, 0.26, segs=10, high_segs=16, mat=2)
        # Wingtip thruster nacelle + tail boom
        b.cyl((side * 2.55, 0.55, 0.10), (side * 2.55, -1.25, 0.10), 0.36, 0.30, segs=12, high_segs=20, mat=0)
        b.cyl((side * 2.55, -1.10, 0.10), (side * 2.55, -1.32, 0.10), 0.24, 0.22, segs=10, high_segs=16, mat=4)
        b.box((side * 0.92, -2.05, 0.18), (0.34, 1.65, 0.38), mat=0, bevel=0.04)
        b.box((side * 0.92, -2.70, 0.58), (0.14, 0.68, 0.76), mat=1, bevel=0.02)
    # Horizontal tail bridge
    b.box((0.0, -2.72, 0.72), (1.98, 0.52, 0.12), mat=2, bevel=0.02)


def _build_drone(b: DualBuilder):
    """Compact hex-armored autonomous quad-ducted patrol drone (+Y forward -> -Z)."""
    # Central armored core + dorsal dome
    b.cyl((0.0, 0.0, -0.26), (0.0, 0.0, 0.28), 0.88, 0.72, segs=8, high_segs=16, mat=0, bevel=0.05)
    b.dome((0.0, 0.0, 0.24), 0.62, 0.32, mat=1)
    b.box((0.0, 0.15, 0.30), (0.78, 0.26, 0.14), mat=2, bevel=0.02)
    # Forward glowing crimson sensor eye + twin sensor prongs
    b.sphere((0.0, 0.82, 0.02), (0.26, 0.22, 0.22), mat=5)
    b.torus_ring((0.0, 0.76, 0.02), 0.27, 0.06, rot=(math.pi / 2.0, 0.0, 0.0), mat=1)
    # Dorsal comms mast
    b.cyl((0.0, -0.32, 0.42), (0.0, -0.45, 0.96), 0.06, 0.025, segs=8, high_segs=14, mat=1)
    b.sphere((0.0, -0.45, 0.98), (0.08, 0.08, 0.08), mat=5)
    # 4 armored diagonal arms + ducted fan rings + glowing thruster hubs
    for sx in (-1.0, 1.0):
        for sy in (-1.0, 1.0):
            ax, ay = sx * 1.18, sy * 1.12
            b.beam((sx * 0.45, sy * 0.42, 0.0), (ax, ay, 0.04), 0.12, mat=1)
            b.torus_ring((ax, ay, 0.04), 0.52, 0.12, mat=0)
            b.cyl((ax, ay, -0.06), (ax, ay, 0.16), 0.18, 0.14, segs=10, high_segs=18, mat=1)
            b.cyl((ax, ay, -0.10), (ax, ay, -0.02), 0.14, 0.12, segs=8, high_segs=14, mat=4)
            b.box((ax, ay + sy * 0.52, 0.04), (0.26, 0.12, 0.14), mat=2, bevel=0.02)


def _build_flak(b: DualBuilder):
    """Armored hexagonal AA flak emplacement sitting on y=0 in glTF (z=0 in Blender)."""
    # Heavy octagonal concrete/steel base plinth
    b.cyl((0.0, 0.0, 0.0), (0.0, 0.0, 0.52), 1.85, 1.62, segs=8, high_segs=16, mat=6, bevel=0.06)
    b.cyl((0.0, 0.0, 0.52), (0.0, 0.0, 0.88), 1.38, 1.24, segs=10, high_segs=20, mat=1, bevel=0.04)
    # Armored rotating cupola
    b.box((0.0, -0.08, 1.38), (1.76, 1.92, 0.96), mat=0, bevel=0.09)
    b.box((0.0, -0.05, 1.88), (1.32, 1.35, 0.24), mat=2, bevel=0.04)
    # Side ammo feed drums
    for side in (-1.0, 1.0):
        b.cyl((side * 1.12, -0.18, 1.36), (side * 0.86, -0.18, 1.36), 0.36, 0.36, segs=12, high_segs=20, mat=1)
        b.box((side * 1.16, -0.18, 1.36), (0.12, 0.42, 0.42), mat=2, bevel=0.02)
    # Twin elevated heavy autocannon barrels (+Y forward -> -Z in glTF)
    for ox in (-0.36, 0.36):
        b.cyl((ox, 0.72, 1.48), (ox, 2.55, 2.32), 0.14, 0.095, segs=10, high_segs=18, mat=1)
        b.cyl((ox, 2.40, 2.25), (ox, 2.72, 2.40), 0.14, 0.12, segs=10, high_segs=18, mat=2)
    # Target acquisition optic + dorsal radar array
    b.sphere((0.0, 0.92, 1.54), (0.20, 0.18, 0.18), mat=5)
    b.cyl((0.0, -0.58, 1.96), (0.0, -0.58, 2.52), 0.12, 0.10, segs=8, high_segs=14, mat=1)
    b.box((0.0, -0.58, 2.66), (1.42, 0.18, 0.56), rot=(-0.20, 0.0, 0.0), mat=0, bevel=0.03)
    b.box((0.0, -0.48, 2.66), (1.06, 0.08, 0.12), mat=2, bevel=0.01)
    b.sphere((0.0, -0.58, 3.04), (0.12, 0.12, 0.12), mat=4)


ENEMY_SPECS = [
    ('enemy-interceptor', _build_interceptor, 1380, 1100, 1650),
    ('enemy-gunship', _build_gunship, 1520, 1200, 1850),
    ('enemy-drone', _build_drone, 1180, 950, 1450),
    ('enemy-flak', _build_flak, 1360, 1080, 1650),
]


def bake_all_enemies(out_dir: Path, samples: int = 32):
    out_root = Path(out_dir) / 'atlas' / 'enemies'
    out_root.mkdir(parents=True, exist_ok=True)
    saved = []

    for slug, builder_fn, target_tris, min_tris, max_tris in ENEMY_SPECS:
        scene = bpy.context.scene
        _clear_scene(scene)
        _setup_cycles(scene, samples=samples)

        src_mats = _enemy_palette_materials()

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
                cage_extrusion=0.035,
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
            print(f'[P4_ENEMIES] {slug}.glb: {tris} tris, {out_path.stat().st_size} bytes')
            saved.append(out_path)

    return saved


def parse_args():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
    default_out = Path(__file__).resolve().parents[2] / 'public'
    parser = argparse.ArgumentParser(description='Bake Pass 4 standard enemy archetype GLBs via Cycles OptiX.')
    parser.add_argument('--out-dir', type=Path, default=default_out, help='Output root directory (writes <out-dir>/atlas/enemies/*.glb)')
    parser.add_argument('--samples', type=int, default=32, help='Cycles OptiX bake samples (default: 32)')
    return parser.parse_args(argv)


def main():
    args = parse_args()
    bake_all_enemies(args.out_dir.resolve(), samples=args.samples)


if __name__ == '__main__':
    main()
