"""Pass 4B + Wave 2 Slice p4b_rooftops: Bake 8 Cycles OptiX PBR rooftop & modular tower GLBs.

Outputs under <out-dir>/atlas/props/ (default <repo>/public/atlas/props/):
  Rooftop kitbash modules (origin-centered for surface-polish.js InstancedMesh):
    - roof-hvac.glb      (~820 tris, normalized to [-0.5, 0.5]^3)
    - roof-tank.glb      (~960 tris, centered matching CylinderGeometry(0.68, 0.72, 1.15))
    - roof-penthouse.glb (~840 tris, normalized to [-0.5, 0.5]^3)
    - roof-dish.glb      (~860 tris, centered matching ConeGeometry(0.55, 0.32))

  Modular biome architectural & industrial towers (grounded at y=0 / Blender z=0, GFX-005 & GFX-013):
    - prop-bastion-tower.glb  (~1,380 tris, Stage 6 Dawn Citadel sandstone Gothic bastion tower)
    - prop-lookout-tower.glb  (~1,380 tris, Stage 8 Wildfire Reach steel-truss fire lookout tower)
    - prop-cooling-tower.glb  (~1,380 tris, Stage 10 Stormbreak Caldera hyperboloid cooling tower)
    - prop-fuel-manifold.glb  (~1,180 tris, Stage 1 / 10 pressurized industrial tank & pipe manifold)

All 8 GLBs carry TEXCOORD_1 ('UVLightmap') non-overlapping secondary UVs.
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
    _center_and_ground_pair,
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
    """Industrial & architectural Cycles PBR material palette."""
    return [
        # 0: Weathered galvanized sheet metal / HVAC housing
        _make_source_material('RoofMetal', (0.36, 0.41, 0.45), roughness=0.52, metallic=0.42, ao_distance=0.40, ao_only_local=True),
        # 1: Dark structural steel / vents / trusses
        _make_source_material('RoofSteel', (0.14, 0.17, 0.21), roughness=0.40, metallic=0.74, ao_distance=0.35, ao_only_local=True),
        # 2: Architectural precast concrete / cooling shell
        _make_source_material('RoofConcrete', (0.34, 0.37, 0.40), roughness=0.78, metallic=0.05, ao_distance=0.55, ao_only_local=True),
        # 3: Painted industrial cladding / pressurized tank shell
        _make_source_material('RoofCladding', (0.58, 0.63, 0.67), roughness=0.38, metallic=0.36, ao_distance=0.40, ao_only_local=True),
        # 4: Safety ochre / copper pipe & valve accent
        _make_source_material('RoofPipe', (0.56, 0.30, 0.16), roughness=0.44, metallic=0.56, ao_distance=0.30, ao_only_local=True),
        # 5: Warm amber beacon / brazier / lookout window glow
        _make_source_material('RoofBeacon', (1.0, 0.58, 0.24), roughness=0.20, emission=(1.0, 0.54, 0.18), emission_strength=1.4, ao_distance=0.25, ao_only_local=True),
        # 6: Carved citadel ashlar sandstone
        _make_source_material('CitadelAshlar', (0.64, 0.49, 0.33), roughness=0.84, metallic=0.04, noise_scale=10.0, bump_strength=0.18, ao_distance=0.60, ao_only_local=True),
        # 7: Dark weathered timber / bronze trim
        _make_source_material('DarkTimber', (0.36, 0.24, 0.16), roughness=0.76, metallic=0.12, noise_scale=16.0, bump_strength=0.14, ao_distance=0.45, ao_only_local=True),
    ]


def _build_roof_hvac(b: DualBuilder):
    """Industrial rooftop HVAC chiller normalized to [-0.5, 0.5]^3 (Blender Z-up)."""
    b.box((0.0, -0.38, -0.44), (0.94, 0.10, 0.12), mat=1, bevel=0.015)
    b.box((0.0, 0.38, -0.44), (0.94, 0.10, 0.12), mat=1, bevel=0.015)
    b.box((0.0, 0.0, -0.04), (0.88, 0.84, 0.68), mat=0, bevel=0.04)
    b.box((0.0, 0.0, 0.32), (0.92, 0.88, 0.07), mat=1, bevel=0.015)
    for oy in (-0.21, 0.21):
        b.torus_ring((0.0, oy, 0.40), 0.18, 0.045, mat=1)
        b.cyl((0.0, oy, 0.34), (0.0, oy, 0.44), 0.06, 0.05, segs=8, high_segs=14, mat=0)
    for sx in (-1.0, 1.0):
        for iz in (-0.18, -0.02, 0.14):
            b.box((sx * 0.45, 0.0, iz), (0.05, 0.64, 0.06), mat=1, bevel=0.01)
    b.cyl((-0.22, 0.44, -0.28), (-0.22, 0.44, 0.16), 0.045, 0.045, segs=8, high_segs=14, mat=4)
    b.cyl((0.22, 0.44, -0.28), (0.22, 0.44, 0.16), 0.045, 0.045, segs=8, high_segs=14, mat=4)
    b.cyl((-0.22, 0.44, 0.14), (0.22, 0.44, 0.14), 0.04, 0.04, segs=8, high_segs=14, mat=4)
    b.sphere((0.36, -0.36, 0.42), (0.04, 0.04, 0.04), mat=5)


def _build_roof_tank(b: DualBuilder):
    """Elevated industrial rooftop water tower centered at origin (z in [-0.58, +0.62])."""
    leg_r = 0.44
    for i in range(4):
        ang = (i + 0.5) * math.pi * 0.5
        lx, ly = math.cos(ang) * leg_r, math.sin(ang) * leg_r
        b.beam((lx * 1.15, ly * 1.15, -0.58), (lx * 0.88, ly * 0.88, -0.14), 0.055, mat=1)
    b.torus_ring((0.0, 0.0, -0.34), 0.45, 0.035, mat=1)
    b.cyl((0.0, 0.0, -0.16), (0.0, 0.0, -0.08), 0.68, 0.68, segs=12, high_segs=20, mat=1, bevel=0.02)
    b.cyl((0.0, 0.0, -0.08), (0.0, 0.0, 0.42), 0.58, 0.56, segs=14, high_segs=24, mat=3)
    for bz in (0.02, 0.18, 0.34):
        b.torus_ring((0.0, 0.0, bz), 0.58, 0.022, mat=1)
    b.cyl((0.0, 0.0, 0.42), (0.0, 0.0, 0.62), 0.62, 0.10, segs=14, high_segs=24, mat=0)
    b.cyl((0.0, 0.0, 0.60), (0.0, 0.0, 0.68), 0.12, 0.12, segs=10, high_segs=16, mat=1)
    b.cyl((0.0, 0.0, -0.58), (0.0, 0.0, -0.08), 0.11, 0.11, segs=8, high_segs=14, mat=4)
    b.beam((0.62, -0.10, -0.56), (0.62, -0.10, 0.42), 0.022, mat=1)
    b.beam((0.62, 0.10, -0.56), (0.62, 0.10, 0.42), 0.022, mat=1)
    for rz in (-0.40, -0.22, -0.04, 0.14, 0.32):
        b.beam((0.62, -0.10, rz), (0.62, 0.10, rz), 0.016, mat=1)


def _build_roof_penthouse(b: DualBuilder):
    """Architectural mechanical penthouse normalized to [-0.5, 0.5]^3 (Blender Z-up)."""
    b.box((0.0, 0.0, -0.04), (0.90, 0.90, 0.84), mat=2, bevel=0.04)
    b.box((0.0, 0.0, 0.41), (0.96, 0.96, 0.10), mat=0, bevel=0.02)
    b.box((0.0, 0.0, 0.46), (0.76, 0.76, 0.04), mat=1, bevel=0.01)
    b.box((-0.18, 0.46, -0.12), (0.28, 0.05, 0.56), mat=1, bevel=0.015)
    b.box((-0.18, 0.49, 0.20), (0.34, 0.10, 0.05), mat=0, bevel=0.01)
    b.sphere((-0.08, 0.50, -0.14), (0.025, 0.025, 0.025), mat=5)
    for sx in (-1.0, 1.0):
        b.box((sx * 0.46, 0.0, 0.04), (0.05, 0.58, 0.36), mat=1, bevel=0.015)
        for iz in (-0.06, 0.04, 0.14):
            b.box((sx * 0.48, 0.0, iz), (0.03, 0.50, 0.04), mat=0, bevel=0.008)
    b.cyl((0.24, -0.20, 0.44), (0.24, -0.20, 0.60), 0.09, 0.08, segs=10, high_segs=16, mat=0)
    b.cyl((0.24, -0.20, 0.60), (0.24, -0.20, 0.65), 0.12, 0.04, segs=10, high_segs=16, mat=1)


def _build_roof_dish(b: DualBuilder):
    """Parabolic comms/radar dish assembly centered at origin (matching ConeGeometry(0.55, 0.32))."""
    b.cyl((0.0, 0.0, -0.44), (0.0, 0.0, -0.16), 0.24, 0.16, segs=10, high_segs=18, mat=1, bevel=0.02)
    b.box((0.0, -0.12, -0.10), (0.28, 0.26, 0.24), mat=0, bevel=0.03)
    b.cyl((0.0, 0.0, -0.04), (0.0, 0.0, 0.12), 0.22, 0.48, segs=16, high_segs=28, mat=3)
    b.cyl((0.0, 0.0, 0.12), (0.0, 0.0, 0.22), 0.48, 0.58, segs=16, high_segs=28, mat=3)
    b.torus_ring((0.0, 0.0, 0.22), 0.58, 0.032, mat=1)
    feed_top = (0.0, 0.0, 0.48)
    for i in range(3):
        ang = i * (math.tau / 3.0)
        b.beam((math.cos(ang) * 0.46, math.sin(ang) * 0.46, 0.16), feed_top, 0.022, mat=1)
    b.cyl((0.0, 0.0, 0.38), (0.0, 0.0, 0.52), 0.075, 0.045, segs=10, high_segs=16, mat=0)
    b.sphere((0.0, 0.0, 0.54), (0.055, 0.055, 0.055), mat=5)


def _build_prop_bastion_tower(b: DualBuilder):
    """Stage 6 Dawn Citadel modular Gothic/sandstone stone bastion tower (~7.8m tall, grounded z=0)."""
    # Stepped battered stone foundation plinth
    b.cyl((0.0, 0.0, 0.0), (0.0, 0.0, 0.95), 2.15, 1.88, segs=8, high_segs=16, mat=6, bevel=0.04)
    # Octagonal ashlar bastion shaft + 4 heavy corner buttress piers
    b.cyl((0.0, 0.0, 0.95), (0.0, 0.0, 5.45), 1.68, 1.52, segs=8, high_segs=16, mat=6, bevel=0.03)
    for i in range(4):
        ang = (i + 0.5) * math.pi * 0.5
        px, py = math.cos(ang) * 1.58, math.sin(ang) * 1.58
        b.box((px, py, 2.85), (0.58, 0.58, 4.10), rot=(0.0, 0.0, ang), mat=6, bevel=0.03)
    # Recessed lancet arrow-slit / lantern embrasures on cardinal faces
    for i in range(4):
        ang = i * math.pi * 0.5
        wx, wy = math.cos(ang) * 1.52, math.sin(ang) * 1.52
        b.box((wx, wy, 3.65), (0.20, 0.36, 1.18), rot=(0.0, 0.0, ang), mat=7, bevel=0.015)
        b.box((wx * 0.98, wy * 0.98, 3.65), (0.14, 0.20, 0.88), rot=(0.0, 0.0, ang), mat=5, bevel=0.01)
    # Machicolated corbel gallery + crenellated parapet merlons
    b.cyl((0.0, 0.0, 5.45), (0.0, 0.0, 5.95), 1.56, 1.88, segs=8, high_segs=16, mat=6, bevel=0.03)
    b.cyl((0.0, 0.0, 5.95), (0.0, 0.0, 6.32), 1.88, 1.88, segs=8, high_segs=16, mat=7, bevel=0.02)
    for i in range(8):
        ang = i * (math.tau / 8.0)
        mx, my = math.cos(ang) * 1.72, math.sin(ang) * 1.72
        b.box((mx, my, 6.64), (0.32, 0.62, 0.64), rot=(0.0, 0.0, ang), mat=6, bevel=0.02)
    # Watchtower signal brazier tripod & glowing fire bowl on roof
    b.cyl((0.0, 0.0, 6.32), (0.0, 0.0, 7.12), 0.38, 0.52, segs=8, high_segs=14, mat=1)
    b.sphere((0.0, 0.0, 7.22), (0.44, 0.44, 0.28), mat=5)


def _build_prop_lookout_tower(b: DualBuilder):
    """Stage 8 Wildfire Reach modular steel-truss forest fire lookout tower (~8.4m tall, grounded z=0)."""
    bot, top = 1.42, 0.86
    z0, z1 = 0.35, 5.10
    for sx in (-1.0, 1.0):
        for sy in (-1.0, 1.0):
            b.cyl((sx * bot, sy * bot, 0.0), (sx * bot, sy * bot, 0.42), 0.34, 0.28, segs=8, high_segs=14, mat=2, bevel=0.02)
    cb = [(-bot, -bot), (bot, -bot), (bot, bot), (-bot, bot)]
    ct = [(-top, -top), (top, -top), (top, top), (-top, top)]
    for i in range(4):
        b.beam((*cb[i], z0), (*ct[i], z1), 0.085, segs=6, high_segs=12, mat=1)
        nb, nt = cb[(i + 1) % 4], ct[(i + 1) % 4]
        xm0, ym0 = (cb[i][0] + ct[i][0]) * 0.5, (cb[i][1] + ct[i][1]) * 0.5
        xm1, ym1 = (nb[0] + nt[0]) * 0.5, (nb[1] + nt[1]) * 0.5
        zm = (z0 + z1) * 0.5
        b.beam((*cb[i], z0), (xm1, ym1, zm), 0.045, mat=1)
        b.beam((*nb, z0), (xm0, ym0, zm), 0.045, mat=1)
        b.beam((xm0, ym0, zm), (*nt, z1), 0.045, mat=1)
        b.beam((xm1, ym1, zm), (*ct[i], z1), 0.045, mat=1)
    b.box((0.0, 0.0, 2.65), (1.38, 1.38, 0.14), mat=7, bevel=0.015)
    b.beam((-0.42, -0.88, 0.38), (0.34, 0.34, 2.65), 0.065, mat=7)
    b.beam((0.34, 0.34, 2.65), (-0.34, -0.34, 5.10), 0.065, mat=7)
    # Catwalk deck + observation cab + pyramid metal roof + aviation beacon
    b.box((0.0, 0.0, 5.18), (2.92, 2.92, 0.18), mat=7, bevel=0.02)
    for rz in (5.56, 5.88):
        for s in (-1.38, 1.38):
            b.box((0.0, s, rz), (2.82, 0.05, 0.05), mat=1)
            b.box((s, 0.0, rz), (0.05, 2.82, 0.05), mat=1)
    b.box((0.0, 0.0, 5.64), (1.84, 1.84, 0.76), mat=0, bevel=0.02)
    b.box((0.0, 0.0, 6.38), (1.74, 1.74, 0.74), mat=5, bevel=0.015)
    for sx in (-0.84, 0.84):
        for sy in (-0.84, 0.84):
            b.box((sx, sy, 6.38), (0.14, 0.14, 0.82), mat=1)
    b.cyl((0.0, 0.0, 6.78), (0.0, 0.0, 7.62), 1.56, 0.14, segs=4, high_segs=8, mat=4)
    b.cyl((0.0, 0.0, 7.62), (0.0, 0.0, 8.32), 0.04, 0.02, segs=6, high_segs=10, mat=1)
    b.sphere((0.0, 0.0, 8.38), (0.10, 0.10, 0.12), mat=5)


def _build_prop_cooling_tower(b: DualBuilder):
    """Stage 10 Stormbreak Caldera hyperboloid geothermal cooling tower (~8.2m tall, grounded z=0)."""
    # Cold-water concrete collection basin ring + 8 diagonal V-struts
    b.cyl((0.0, 0.0, 0.0), (0.0, 0.0, 0.48), 2.88, 2.78, segs=16, high_segs=28, mat=2, bevel=0.03)
    for i in range(8):
        a0 = (i / 8.0) * math.tau
        a_l = a0 - 0.24
        a_r = a0 + 0.24
        b.beam(
            (math.cos(a0) * 2.68, math.sin(a0) * 2.68, 0.42),
            (math.cos(a_l) * 2.38, math.sin(a_l) * 2.38, 1.48),
            0.095,
            mat=1,
        )
        b.beam(
            (math.cos(a0) * 2.68, math.sin(a0) * 2.68, 0.42),
            (math.cos(a_r) * 2.38, math.sin(a_r) * 2.38, 1.48),
            0.095,
            mat=1,
        )
    # Hyperboloid shell profile (stacked smooth frustum bands narrowing to throat at z=5.8, flaring to z=8.0)
    stations = [
        (1.42, 2.42),
        (2.65, 2.02),
        (3.95, 1.72),
        (5.25, 1.56),
        (6.45, 1.64),
        (7.85, 1.88),
    ]
    for (za, ra), (zb, rb) in zip(stations, stations[1:]):
        b.cyl((0.0, 0.0, za), (0.0, 0.0, zb), ra, rb, segs=18, high_segs=32, mat=2)
    # Structural stiffening wind-girder rings + hazard aviation band near crown
    for rz, rr, m_idx in ((1.48, 2.44, 1), (5.25, 1.59, 1), (7.35, 1.82, 4), (7.86, 1.92, 1)):
        b.torus_ring((0.0, 0.0, rz), rr, 0.055, maj_segs=18, high_maj=32, mat=m_idx)
    # Recessed thermal steam-glow throat core + twin aviation warning beacons
    b.cyl((0.0, 0.0, 7.30), (0.0, 0.0, 7.65), 1.56, 1.62, segs=16, high_segs=24, mat=5)
    for sx in (-1.0, 1.0):
        b.sphere((sx * 1.92, 0.0, 8.02), (0.11, 0.11, 0.12), mat=5)


def _build_prop_fuel_manifold(b: DualBuilder):
    """Harbor / Caldera industrial twin horizontal pressure tank & pipe manifold skid (~4.8m wide, grounded z=0)."""
    # Heavy concrete & steel containment bund skid
    b.box((0.0, 0.0, 0.18), (4.55, 2.95, 0.36), mat=2, bevel=0.03)
    for tx in (-1.15, 1.15):
        for sy in (-0.75, 0.75):
            b.box((tx, sy, 0.56), (1.18, 0.24, 0.48), mat=1, bevel=0.02)
        # Pressurized horizontal cylindrical storage drum + hemispherical endcaps
        b.cyl((tx, -1.08, 1.18), (tx, 1.08, 1.18), 0.68, 0.68, segs=14, high_segs=24, mat=3)
        b.sphere((tx, 1.08, 1.18), (0.67, 0.28, 0.67), mat=0)
        b.sphere((tx, -1.08, 1.18), (0.67, 0.28, 0.67), mat=0)
        b.torus_ring((tx, 0.0, 1.18), 0.70, 0.04, rot=(math.pi * 0.5, 0.0, 0.0), mat=4)
        # Vertical riser pipe to overhead manifold header
        b.cyl((tx, 0.0, 1.82), (tx, 0.0, 2.48), 0.11, 0.11, segs=8, high_segs=14, mat=4)
    # Overhead flanged pipe bridge + central pressure gauge / telemetry beacon
    b.cyl((-1.35, 0.0, 2.48), (1.35, 0.0, 2.48), 0.13, 0.13, segs=10, high_segs=16, mat=4)
    for fx in (-0.65, 0.0, 0.65):
        b.cyl((fx - 0.04, 0.0, 2.48), (fx + 0.04, 0.0, 2.48), 0.20, 0.20, segs=10, high_segs=16, mat=1)
    b.box((0.0, 0.85, 0.88), (0.62, 0.44, 1.05), mat=1, bevel=0.02)
    b.sphere((0.0, 0.0, 2.74), (0.12, 0.12, 0.12), mat=5)


# (slug, builder_fn, target_tris, min_tris, max_tris, ground_on_z0)
ROOFTOP_SPECS = [
    ('roof-hvac', _build_roof_hvac, 820, 620, 1020, False),
    ('roof-tank', _build_roof_tank, 960, 720, 1180, False),
    ('roof-penthouse', _build_roof_penthouse, 840, 640, 1040, False),
    ('roof-dish', _build_roof_dish, 860, 640, 1060, False),
    ('prop-bastion-tower', _build_prop_bastion_tower, 1380, 1050, 1750, True),
    ('prop-lookout-tower', _build_prop_lookout_tower, 1380, 1050, 1750, True),
    ('prop-cooling-tower', _build_prop_cooling_tower, 1380, 1050, 1750, True),
    ('prop-fuel-manifold', _build_prop_fuel_manifold, 1180, 920, 1520, True),
]


def bake_all_rooftops(out_dir: Path, samples: int = 32, tex_size: int = 256):
    out_root = Path(out_dir) / 'atlas' / 'props'
    out_root.mkdir(parents=True, exist_ok=True)
    saved = []

    prev_tex_size = _blc.TEX_SIZE
    _blc.TEX_SIZE = int(tex_size)
    try:
        for slug, builder_fn, target_tris, min_tris, max_tris, ground_on_z0 in ROOFTOP_SPECS:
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

            if ground_on_z0:
                _center_and_ground_pair(high_obj, low_obj)

            _unwrap_object_uv(low_obj, island_margin=0.03)

            with tempfile.TemporaryDirectory(prefix=f'nc_{slug}_') as tmp_dir:
                imgs = _create_bake_target_images(slug)
                _bake_pair_into_images(
                    scene,
                    [high_obj],
                    low_obj,
                    src_mats,
                    imgs,
                    cage_extrusion=0.030 if ground_on_z0 else 0.025,
                    max_ray_dist=0.14 if ground_on_z0 else 0.10,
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
                print(f'[P4B_ROOFTOPS] {slug}.glb: {tris} tris, {out_path.stat().st_size} bytes')
                saved.append(out_path)
    finally:
        _blc.TEX_SIZE = prev_tex_size

    return saved


def parse_args():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
    default_out = Path(__file__).resolve().parents[2] / 'public'
    parser = argparse.ArgumentParser(description='Bake Pass 4B + Wave 2 modular rooftop & tower GLBs via Cycles OptiX.')
    parser.add_argument('--out-dir', type=Path, default=default_out, help='Output root directory (writes <out-dir>/atlas/props/*.glb)')
    parser.add_argument('--samples', type=int, default=32, help='Cycles OptiX bake samples (default: 32)')
    parser.add_argument('--tex-size', type=int, default=256, help='Baked PBR texture size (default: 256)')
    return parser.parse_args(argv)


def main():
    args = parse_args()
    bake_all_rooftops(args.out_dir.resolve(), samples=args.samples, tex_size=args.tex_size)


if __name__ == '__main__':
    main()
