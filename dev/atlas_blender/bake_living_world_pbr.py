"""Wave 13 Slice b8_living_world: Bake 9 Cycles OptiX PBR living-world prop GLBs.

Outputs under <out-dir>/atlas/props/ (default <repo>/public/atlas/props/):
  Vehicles (driving along +X in Three.js, wheels resting at Y=0 / Blender Z=0,
  neutral metallic-paint albedo for InstancedMesh per-instance color tinting,
  emissive warm headlights at +X and red taillights at -X):
    - prop-vehicle-sedan.glb   (~880 tris, 2.95 x 1.36 x 1.08 m)
    - prop-vehicle-van.glb     (~880 tris, 3.15 x 1.42 x 1.38 m)
    - prop-vehicle-truck.glb   (~920 tris, 3.75 x 1.50 x 1.68 m)

  Destructible tactical objectives (silo body centered at origin, Z in [-1.55, +1.85],
  replacing raw primitive cylinders/spheres in src/view.js createDestructibleMesh):
    - prop-destructible-fuel.glb      (~980 tris, pressurized crimson/amber fuel silo)
    - prop-destructible-radar.glb     (~980 tris, armored AA radar tower housing)
    - prop-destructible-cryo.glb      (~980 tris, finned cryogenic coolant silo)
    - prop-destructible-capacitor.glb (~980 tris, high-voltage arc-capacitor spire)

  Harbor maritime and cargo props:
    - prop-harbor-tug.glb          (~1300 tris, 7.8m wide x 17.2m long, bow at +Y -> Three -Z, 512px)
    - prop-shipping-container.glb  (~820 tris, normalized [-0.5, 0.5]^3 corrugated ISO container)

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


def _living_world_palette():
    """Shared industrial, maritime, vehicle, and emissive Cycles PBR materials."""
    return [
        # 0: Tintable neutral bright paint (for vehicles & shipping containers via instanceColor)
        _make_source_material('TintPaint', (0.80, 0.82, 0.84), roughness=0.34, metallic=0.22, ao_distance=0.45, ao_only_local=True),
        # 1: Dark glossy tinted automotive / bridge glass
        _make_source_material('DarkGlass', (0.07, 0.11, 0.16), roughness=0.12, metallic=0.65, ao_distance=0.30, ao_only_local=True),
        # 2: Matte vulcanized rubber (tires, boat fenders, bumpers)
        _make_source_material('Rubber', (0.08, 0.09, 0.10), roughness=0.82, metallic=0.04, ao_distance=0.30, ao_only_local=True),
        # 3: Brushed alloy / structural galvanized steel
        _make_source_material('AlloySteel', (0.56, 0.61, 0.66), roughness=0.36, metallic=0.72, ao_distance=0.35, ao_only_local=True),
        # 4: Dark gunmetal / chassis / industrial frame
        _make_source_material('Gunmetal', (0.16, 0.20, 0.25), roughness=0.44, metallic=0.68, ao_distance=0.35, ao_only_local=True),
        # 5: Warm LED headlights / deck floodlights (emissive)
        _make_source_material('Headlight', (1.0, 0.93, 0.74), roughness=0.14, emission=(1.0, 0.92, 0.68), emission_strength=3.2, ao_distance=0.15, ao_only_local=True),
        # 6: Red brake taillights / navigation markers (emissive)
        _make_source_material('Taillight', (1.0, 0.18, 0.14), roughness=0.18, emission=(1.0, 0.16, 0.12), emission_strength=2.8, ao_distance=0.15, ao_only_local=True),
        # 7: Amber hazard / utility lightbar / fuel glow (emissive)
        _make_source_material('AmberGlow', (1.0, 0.64, 0.18), roughness=0.18, emission=(1.0, 0.60, 0.16), emission_strength=2.6, ao_distance=0.20, ao_only_local=True),
        # 8: Fuel silo crimson industrial enamel
        _make_source_material('FuelRed', (0.68, 0.17, 0.12), roughness=0.36, metallic=0.38, ao_distance=0.50, ao_only_local=True),
        # 9: Radar armored slate hull
        _make_source_material('RadarSlate', (0.20, 0.24, 0.31), roughness=0.42, metallic=0.58, ao_distance=0.50, ao_only_local=True),
        # 10: Cryo insulated teal cladding
        _make_source_material('CryoTeal', (0.16, 0.48, 0.58), roughness=0.34, metallic=0.42, ao_distance=0.50, ao_only_local=True),
        # 11: Capacitor cobalt-steel armor
        _make_source_material('CapBlue', (0.15, 0.33, 0.48), roughness=0.34, metallic=0.56, ao_distance=0.50, ao_only_local=True),
        # 12: Magenta radar telemetry emissive
        _make_source_material('RadarGlow', (1.0, 0.34, 0.84), roughness=0.16, emission=(1.0, 0.30, 0.80), emission_strength=2.7, ao_distance=0.20, ao_only_local=True),
        # 13: Cyan cryo / plasma arc emissive
        _make_source_material('CyanGlow', (0.36, 0.96, 1.0), roughness=0.14, emission=(0.32, 0.95, 1.0), emission_strength=2.9, ao_distance=0.20, ao_only_local=True),
        # 14: Maritime navy hull steel
        _make_source_material('NavyHull', (0.11, 0.19, 0.29), roughness=0.44, metallic=0.45, ao_distance=0.75, ao_only_local=True),
        # 15: Maritime rust-orange deck / anti-fouling accent
        _make_source_material('TugOrange', (0.72, 0.28, 0.13), roughness=0.50, metallic=0.24, ao_distance=0.65, ao_only_local=True),
        # 16: Maritime weathered white pilothouse
        _make_source_material('TugWhite', (0.78, 0.82, 0.85), roughness=0.40, metallic=0.16, ao_distance=0.60, ao_only_local=True),
        # 17: Industrial hazard ochre / copper trim
        _make_source_material('HazardOchre', (0.76, 0.50, 0.16), roughness=0.40, metallic=0.44, ao_distance=0.40, ao_only_local=True),
        # 18: SAR emerald rescue strobe (emissive)
        _make_source_material('RescueGreen', (0.24, 1.0, 0.58), roughness=0.14, emission=(0.20, 1.0, 0.55), emission_strength=2.6, ao_distance=0.15, ao_only_local=True),
    ]


def _add_wheel_pair(b: DualBuilder, x: float, track_half: float, radius: float, width: float):
    """Add left/right wheels with alloy hubcaps along Y axis (Blender Z-up)."""
    for sy in (-1.0, 1.0):
        y_in = sy * (track_half - width * 0.5)
        y_out = sy * (track_half + width * 0.5)
        b.cyl((x, y_in, radius), (x, y_out, radius), radius, radius, segs=12, high_segs=20, mat=2)
        b.cyl((x, y_out - sy * 0.01, radius), (x, y_out + sy * 0.025, radius), radius * 0.56, radius * 0.52, segs=10, high_segs=16, mat=3)


def _build_vehicle_sedan(b: DualBuilder):
    """Modern 4-door coastal sedan (1:1 metric ~4.54m x 1.86m x 1.47m, +X forward, Z=0 wheel contact)."""
    # Dark chassis floorpan
    b.box((0.0, 0.0, 0.32), (4.24, 1.68, 0.22), mat=4, bevel=0.025)
    # Front and rear dark bumpers
    b.box((2.17, 0.0, 0.40), (0.20, 1.78, 0.32), mat=2, bevel=0.035)
    b.box((-2.17, 0.0, 0.42), (0.20, 1.78, 0.34), mat=2, bevel=0.035)
    # Main sculpted lower body shell
    b.box((0.0, 0.0, 0.66), (4.18, 1.80, 0.56), mat=0, bevel=0.07)
    # Sculpted hood step (+X) and trunk deck (-X)
    b.box((1.38, 0.0, 0.92), (1.32, 1.68, 0.16), mat=0, bevel=0.045)
    b.box((-1.48, 0.0, 0.95), (1.04, 1.68, 0.16), mat=0, bevel=0.045)
    # Greenhouse cabin shell & roof cap (max Z ~ 1.47m)
    b.box((-0.14, 0.0, 1.20), (2.10, 1.52, 0.50), mat=1, bevel=0.07)
    b.box((-0.16, 0.0, 1.43), (1.76, 1.46, 0.08), mat=0, bevel=0.035)
    # Front & rear pillar ribs separating glass cleanly
    for px in (-0.98, -0.08, 0.68):
        b.box((px, 0.0, 1.20), (0.09, 1.56, 0.46), mat=0, bevel=0.012)
    # Side mirrors
    for sy in (-1.0, 1.0):
        b.box((0.62, sy * 0.95, 1.00), (0.16, 0.18, 0.10), mat=4, bevel=0.018)
    # Front radiator grille + headlights (+X)
    b.box((2.12, 0.0, 0.66), (0.08, 0.92, 0.24), mat=4, bevel=0.012)
    for sy in (-0.60, 0.60):
        b.box((2.12, sy, 0.74), (0.10, 0.36, 0.16), mat=5, bevel=0.018)
    # Rear taillight bar (-X)
    for sy in (-0.60, 0.60):
        b.box((-2.12, sy, 0.78), (0.10, 0.42, 0.16), mat=6, bevel=0.018)
    # 4 metric wheels resting at Z=0
    _add_wheel_pair(b, 1.38, 0.84, 0.34, 0.22)
    _add_wheel_pair(b, -1.38, 0.84, 0.34, 0.22)


def _build_vehicle_van(b: DualBuilder):
    """Coastal rescue/utility van (1:1 metric ~5.80m x 2.08m x 2.24m, +X forward, Z=0 wheel contact)."""
    # Undercarriage chassis + bumpers
    b.box((0.0, 0.0, 0.38), (5.46, 1.88, 0.24), mat=4, bevel=0.025)
    b.box((2.80, 0.0, 0.48), (0.20, 2.02, 0.34), mat=2, bevel=0.035)
    b.box((-2.80, 0.0, 0.48), (0.20, 2.02, 0.34), mat=2, bevel=0.035)
    # Tall utility cargo hull
    b.box((-0.36, 0.0, 1.28), (4.68, 2.04, 1.56), mat=0, bevel=0.07)
    # Forward cab nose (+X)
    b.box((2.26, 0.0, 0.88), (0.92, 1.98, 0.76), mat=0, bevel=0.06)
    # Cab windshield + side front windows
    b.box((1.92, 0.0, 1.54), (0.52, 1.84, 0.58), mat=1, bevel=0.035)
    b.box((1.38, 0.0, 1.54), (0.98, 2.08, 0.52), mat=1, bevel=0.025)
    # Side cargo body rub strips
    for sy in (-1.0, 1.0):
        b.box((-0.62, sy * 1.035, 0.88), (3.42, 0.06, 0.14), mat=4, bevel=0.012)
    # Roof rack rails + amber utility beacon bar (max Z ~ 2.24m)
    for sy in (-0.78, 0.78):
        b.box((-0.42, sy, 2.12), (3.85, 0.08, 0.08), mat=4, bevel=0.012)
    for rx in (-1.95, -0.65, 0.65):
        b.box((rx, 0.0, 2.12), (0.08, 1.62, 0.07), mat=3, bevel=0.012)
    b.box((1.42, 0.0, 2.16), (0.32, 1.18, 0.16), mat=7, bevel=0.025)
    # Grille, headlights, taillights
    b.box((2.74, 0.0, 0.82), (0.08, 1.06, 0.30), mat=4, bevel=0.012)
    for sy in (-0.70, 0.70):
        b.box((2.74, sy, 0.88), (0.10, 0.34, 0.20), mat=5, bevel=0.018)
        b.box((-2.74, sy, 0.98), (0.10, 0.28, 0.42), mat=6, bevel=0.018)
    # 4 heavy metric wheels resting at Z=0
    _add_wheel_pair(b, 1.82, 0.94, 0.40, 0.24)
    _add_wheel_pair(b, -1.78, 0.94, 0.40, 0.24)


def _build_vehicle_truck(b: DualBuilder):
    """Cabover coastal freight box truck (1:1 metric ~9.48m x 2.48m x 3.24m, +X forward, Z=0 wheel contact)."""
    # Heavy chassis frame rails + rear dock bumper
    b.box((0.0, 0.0, 0.58), (9.04, 1.96, 0.34), mat=4, bevel=0.03)
    b.box((4.60, 0.0, 0.62), (0.28, 2.42, 0.42), mat=2, bevel=0.04)
    b.box((-4.60, 0.0, 0.58), (0.28, 2.42, 0.36), mat=4, bevel=0.03)
    # Forward cabover truck cab (+X)
    b.box((3.36, 0.0, 1.62), (2.24, 2.38, 1.82), mat=0, bevel=0.07)
    # Cab windshield + side windows
    b.box((4.38, 0.0, 1.94), (0.28, 2.16, 0.74), mat=1, bevel=0.03)
    b.box((3.38, 0.0, 1.94), (1.28, 2.42, 0.68), mat=1, bevel=0.03)
    # Cab roof aero wind deflector
    b.box((3.12, 0.0, 2.78), (1.52, 2.14, 0.48), mat=0, bevel=0.05)
    # Freight cargo box (-X) with corrugated side ribs + rear frame (max Z ~ 3.24m)
    b.box((-1.08, 0.0, 2.02), (6.36, 2.44, 2.44), mat=0, bevel=0.06)
    for rx in (-3.65, -2.40, -1.15, 0.10, 1.35):
        b.box((rx, 0.0, 2.02), (0.10, 2.50, 2.32), mat=3, bevel=0.015)
    # Rear roll-up door recess + locking bars
    b.box((-4.28, 0.0, 2.02), (0.08, 2.12, 2.18), mat=3, bevel=0.015)
    # Underslung diesel saddle tanks
    b.cyl((0.95, -1.08, 0.66), (2.05, -1.08, 0.66), 0.28, 0.28, segs=8, high_segs=14, mat=3)
    b.cyl((0.95, 1.08, 0.66), (2.05, 1.08, 0.66), 0.28, 0.28, segs=8, high_segs=14, mat=3)
    # Front grille, headlights, roof amber markers, rear taillights
    b.box((4.50, 0.0, 1.12), (0.08, 1.48, 0.44), mat=4, bevel=0.015)
    for sy in (-0.88, 0.88):
        b.box((4.50, sy, 0.92), (0.10, 0.38, 0.24), mat=5, bevel=0.02)
        b.box((-4.62, sy, 0.78), (0.10, 0.38, 0.24), mat=6, bevel=0.02)
        b.box((4.12, sy * 1.12, 2.62), (0.12, 0.18, 0.12), mat=7, bevel=0.015)
    # 6x4 metric truck wheels (front steer + tandem rear drive axles resting at Z=0)
    _add_wheel_pair(b, 3.38, 1.08, 0.52, 0.30)
    _add_wheel_pair(b, -2.18, 1.08, 0.52, 0.34)
    _add_wheel_pair(b, -3.38, 1.08, 0.52, 0.34)


def _build_destructible_fuel(b: DualBuilder):
    """Pressurized crimson/amber tactical fuel silo (Z in [-1.55, +1.70])."""
    # Base steel flange skirt
    b.cyl((0.0, 0.0, -1.55), (0.0, 0.0, -1.24), 1.02, 1.18, segs=14, high_segs=24, mat=4, bevel=0.04)
    # Main pressurized cylindrical tank body
    b.cyl((0.0, 0.0, -1.24), (0.0, 0.0, 1.24), 1.14, 1.14, segs=16, high_segs=28, mat=8)
    # Domed top and bottom steel pressure caps
    b.sphere((0.0, 0.0, 1.24), (1.12, 1.12, 0.50), mat=4)
    b.sphere((0.0, 0.0, -1.24), (1.12, 1.12, 0.42), mat=4)
    # Heavy reinforcing steel bands + hazard ochre collar
    for bz in (-0.72, 0.08, 0.96):
        b.torus_ring((0.0, 0.0, bz), 1.18, 0.085, mat=17)
    # Emissive warm pressure gauge ring
    b.cyl((0.0, 0.0, 0.36), (0.0, 0.0, 0.64), 1.18, 1.18, segs=16, high_segs=24, mat=7)
    # Dual external armored fuel transfer risers + valve manifolds
    for sx in (-1.0, 1.0):
        b.cyl((sx * 1.28, 0.0, -1.16), (sx * 1.28, 0.0, 1.16), 0.14, 0.14, segs=10, high_segs=16, mat=3)
        for bz in (-0.72, 0.08, 0.88):
            b.box((sx * 1.20, 0.0, bz), (0.28, 0.26, 0.16), mat=4, bevel=0.02)
    # Top pressure relief valve crown
    b.cyl((0.0, 0.0, 1.60), (0.0, 0.0, 1.82), 0.38, 0.32, segs=12, high_segs=18, mat=3)
    b.torus_ring((0.0, 0.0, 1.82), 0.36, 0.05, mat=17)


def _build_destructible_radar(b: DualBuilder):
    """Armored AA radar tower housing pedestal (Z in [-1.55, +1.85], rotating dish sits above)."""
    # Heavy octagonal armored bunker core
    b.cyl((0.0, 0.0, -1.55), (0.0, 0.0, -1.15), 1.12, 1.24, segs=8, high_segs=16, mat=4, bevel=0.04)
    b.cyl((0.0, 0.0, -1.15), (0.0, 0.0, 1.18), 1.18, 1.10, segs=8, high_segs=16, mat=9, bevel=0.04)
    # 4 vertical armored corner buttresses + heat-sink radiator banks
    for i in range(4):
        ang = (i + 0.5) * math.pi * 0.5
        cx, cy = math.cos(ang) * 1.08, math.sin(ang) * 1.08
        b.box((cx, cy, -0.05), (0.34, 0.34, 2.25), mat=4, bevel=0.03)
    # Emissive magenta phased-array telemetry band
    b.cyl((0.0, 0.0, 0.32), (0.0, 0.0, 0.62), 1.17, 1.17, segs=12, high_segs=20, mat=12)
    # Side cooling louver boxes
    for i in range(4):
        ang = i * math.pi * 0.5
        cx, cy = math.cos(ang) * 1.14, math.sin(ang) * 1.14
        b.box((cx, cy, -0.42), (0.28, 0.28, 0.92), mat=3, bevel=0.02)
    # Upper azimuth turret bearing ring (mounts animated rotating dish at Z=+1.85)
    b.cyl((0.0, 0.0, 1.18), (0.0, 0.0, 1.56), 1.04, 0.88, segs=14, high_segs=24, mat=4, bevel=0.03)
    b.torus_ring((0.0, 0.0, 1.54), 0.92, 0.08, mat=3)
    b.cyl((0.0, 0.0, 1.56), (0.0, 0.0, 1.85), 0.54, 0.44, segs=12, high_segs=20, mat=9)


def _build_destructible_cryo(b: DualBuilder):
    """Finned pressurized cryogenic coolant silo (Z in [-1.55, +1.70])."""
    # Base manifold collar
    b.cyl((0.0, 0.0, -1.55), (0.0, 0.0, -1.20), 1.00, 1.16, segs=14, high_segs=24, mat=4, bevel=0.03)
    # Main insulated teal cryo vessel
    b.cyl((0.0, 0.0, -1.20), (0.0, 0.0, 1.22), 1.12, 1.12, segs=16, high_segs=28, mat=10)
    b.sphere((0.0, 0.0, 1.22), (1.10, 1.10, 0.48), mat=3)
    b.sphere((0.0, 0.0, -1.20), (1.10, 1.10, 0.40), mat=4)
    # 4 radial cryogenic heat-exchanger fins
    for i in range(4):
        ang = i * math.pi * 0.5
        dx, dy = math.cos(ang), math.sin(ang)
        sx = 0.46 if abs(dx) > 0.5 else 0.18
        sy = 0.46 if abs(dy) > 0.5 else 0.18
        b.box((dx * 1.22, dy * 1.22, 0.0), (sx, sy, 2.08), mat=3, bevel=0.025)
    # Emissive cryo-coolant sight ring + frost bands
    b.cyl((0.0, 0.0, 0.34), (0.0, 0.0, 0.62), 1.16, 1.16, segs=16, high_segs=24, mat=13)
    for bz in (-0.64, 0.98):
        b.torus_ring((0.0, 0.0, bz), 1.16, 0.075, mat=3)
    # Top frost relief crown
    b.cyl((0.0, 0.0, 1.58), (0.0, 0.0, 1.78), 0.42, 0.28, segs=12, high_segs=18, mat=4)


def _build_destructible_capacitor(b: DualBuilder):
    """High-voltage arc-capacitor spire with stepped plasma coils (Z in [-1.55, +1.75])."""
    # Armored transformer base
    b.cyl((0.0, 0.0, -1.55), (0.0, 0.0, -1.16), 1.08, 1.22, segs=12, high_segs=20, mat=4, bevel=0.04)
    # Central cobalt-steel busbar core
    b.cyl((0.0, 0.0, -1.16), (0.0, 0.0, 1.32), 0.92, 0.84, segs=14, high_segs=24, mat=11)
    # 4 vertical heavy busbar stanchions
    for i in range(4):
        ang = (i + 0.5) * math.pi * 0.5
        b.cyl((math.cos(ang) * 0.98, math.sin(ang) * 0.98, -1.15), (math.cos(ang) * 0.94, math.sin(ang) * 0.94, 1.30), 0.10, 0.10, segs=8, high_segs=14, mat=4)
    # 3 stepped heavy insulator coils + glowing cyan plasma rings
    for cz, r in ((-0.74, 1.32), (0.04, 1.28), (0.82, 1.22)):
        b.torus_ring((0.0, 0.0, cz - 0.10), r * 0.94, 0.08, mat=3)
        b.torus_ring((0.0, 0.0, cz), r, 0.09, mat=13)
        b.torus_ring((0.0, 0.0, cz + 0.10), r * 0.94, 0.08, mat=3)
    # Top copper-ochre discharge toroid crown
    b.cyl((0.0, 0.0, 1.30), (0.0, 0.0, 1.62), 0.68, 0.52, segs=12, high_segs=20, mat=4)
    b.torus_ring((0.0, 0.0, 1.66), 0.66, 0.11, mat=17)


def _build_harbor_tug(b: DualBuilder):
    """Coastal harbor tugboat (7.8m wide X, 17.2m long Y, bow at +Y -> Three -Z, Z=0 waterline)."""
    # Stepped flared steel hull (broad stern at -Y, tapered bow at +Y)
    # Main midship-to-stern hull block
    b.box((0.0, -1.8, 0.42), (7.2, 11.4, 1.56), mat=14, bevel=0.35)
    # Tapered bow hull sections stepping toward +Y
    b.box((0.0, 4.9, 0.54), (5.8, 3.8, 1.68), mat=14, bevel=0.35)
    b.box((0.0, 7.1, 0.68), (3.4, 2.4, 1.72), mat=14, bevel=0.32)
    b.cyl((0.0, 8.15, -0.15), (0.0, 8.15, 1.56), 1.35, 1.15, segs=12, high_segs=20, mat=14)
    # Orange anti-skid working deck + gunwale bulwark rails
    b.box((0.0, -1.6, 1.26), (6.6, 10.6, 0.24), mat=15, bevel=0.06)
    b.box((0.0, 4.8, 1.44), (5.0, 3.4, 0.22), mat=15, bevel=0.06)
    # Bow rubber push-fender + twin mooring bitts
    b.cyl((0.0, 8.75, 1.10), (0.0, 8.75, 1.66), 0.72, 0.78, segs=10, high_segs=18, mat=2)
    for sx in (-1.35, 1.35):
        b.cyl((sx, 5.8, 1.48), (sx, 5.8, 2.08), 0.22, 0.24, segs=8, high_segs=14, mat=4)
        b.cyl((sx, -6.4, 1.32), (sx, -6.4, 1.96), 0.24, 0.26, segs=8, high_segs=14, mat=4)
    # Rear heavy towing winch drum
    b.cyl((-1.2, -4.4, 1.85), (1.2, -4.4, 1.85), 0.52, 0.52, segs=12, high_segs=20, mat=4)
    for sx in (-1.35, 1.35):
        b.box((sx, -4.4, 1.80), (0.28, 1.10, 0.92), mat=15, bevel=0.04)
    # 10 rubber tire fenders along port and starboard gunwales
    for sx in (-1.0, 1.0):
        for ty in (-5.6, -3.2, -0.8, 1.6, 4.0):
            wx = sx * (3.68 if ty < 3.5 else 3.05)
            b.cyl((wx - sx * 0.16, ty, 0.84), (wx + sx * 0.18, ty, 0.84), 0.42, 0.42, segs=10, high_segs=16, mat=2)
    # Lower deckhouse superstructure (weathered maritime white)
    b.box((0.0, 0.6, 2.15), (4.4, 5.8, 1.68), mat=16, bevel=0.10)
    # Upper wheelhouse bridge + wrap-around dark glass windows + visor roof
    b.box((0.0, 1.2, 3.32), (3.6, 3.6, 1.10), mat=16, bevel=0.08)
    b.box((0.0, 1.2, 3.40), (3.72, 3.72, 0.52), mat=1, bevel=0.04)
    b.box((0.0, 1.2, 3.94), (4.1, 4.1, 0.18), mat=4, bevel=0.04)
    # Twin angled marine exhaust funnels behind wheelhouse
    for sx in (-0.95, 0.95):
        b.cyl((sx, -1.65, 2.85), (sx, -2.05, 4.45), 0.36, 0.30, segs=10, high_segs=18, mat=4)
        b.cyl((sx, -1.88, 3.75), (sx, -1.96, 4.10), 0.35, 0.33, segs=10, high_segs=18, mat=15)
    # Radar mast, yardarm, warm bridge floodlights, and port/starboard nav markers
    b.cyl((0.0, 1.4, 3.98), (0.0, 1.4, 5.45), 0.11, 0.08, segs=8, high_segs=14, mat=3)
    b.box((0.0, 1.4, 4.88), (2.4, 0.14, 0.14), mat=3, bevel=0.02)
    b.box((0.0, 1.4, 5.38), (1.35, 0.18, 0.14), mat=16, bevel=0.02)
    # Emissive warm deck lights + red/amber mast lights
    for sx in (-1.2, 1.2):
        b.box((sx, 3.12, 3.82), (0.36, 0.18, 0.16), mat=5, bevel=0.02)
        b.box((sx, -2.36, 2.76), (0.38, 0.18, 0.18), mat=5, bevel=0.02)
    b.sphere((0.0, 1.4, 5.56), (0.16, 0.16, 0.16), mat=7)
    b.sphere((-2.02, 1.5, 3.92), (0.12, 0.12, 0.12), mat=6)


def _build_shipping_container(b: DualBuilder):
    """Corrugated ISO intermodal shipping container normalized to [-0.5, 0.5]^3 (Blender Z-up)."""
    # Heavy structural perimeter corner posts & top/bottom frame rails
    for sx in (-0.46, 0.46):
        for sy in (-0.46, 0.46):
            b.box((sx, sy, 0.0), (0.08, 0.08, 0.98), mat=0, bevel=0.01)
    for sz in (-0.46, 0.46):
        for sx in (-0.46, 0.46):
            b.box((sx, 0.0, sz), (0.08, 0.98, 0.08), mat=0, bevel=0.01)
        for sy in (-0.46, 0.46):
            b.box((0.0, sy, sz), (0.98, 0.08, 0.08), mat=0, bevel=0.01)
    # 8 recessed dark steel ISO corner twist-lock castings
    for sx in (-0.465, 0.465):
        for sy in (-0.465, 0.465):
            for sz in (-0.465, 0.465):
                b.box((sx, sy, sz), (0.09, 0.09, 0.09), mat=4, bevel=0.008)
    # Recessed inner shell box
    b.box((0.0, 0.0, 0.0), (0.86, 0.88, 0.86), mat=0, bevel=0.01)
    # Deep corrugated vertical side ribs along +/-X walls (container length along Y -> Three Z!)
    for i in range(9):
        ry = -0.36 + i * 0.09
        b.box((0.0, ry, 0.0), (0.95, 0.042, 0.82), mat=0, bevel=0.006)
    # Corrugated roof ribs on +Z face
    for i in range(8):
        ry = -0.35 + i * 0.10
        b.box((0.0, ry, 0.465), (0.84, 0.048, 0.045), mat=0, bevel=0.005)
    # Double cargo doors on +Y end with 4 vertical alloy locking cam bars
    b.box((0.0, 0.455, 0.0), (0.82, 0.03, 0.82), mat=0, bevel=0.005)
    for lx in (-0.30, -0.11, 0.11, 0.30):
        b.cyl((lx, 0.482, -0.38), (lx, 0.482, 0.38), 0.014, 0.014, segs=6, high_segs=10, mat=3)
    # Closed corrugated bulkhead wall on -Y end
    for lx in (-0.30, -0.15, 0.0, 0.15, 0.30):
        b.box((lx, -0.455, 0.0), (0.06, 0.045, 0.80), mat=0, bevel=0.006)


def _build_rescue_basket(b: DualBuilder):
    """SAR aviation steel hoist rescue basket (Z in [-0.42, +0.94], matches src/winch-cable.js)."""
    # Heavy non-slip dark drainage floor pan
    b.cyl((0.0, 0.0, -0.42), (0.0, 0.0, -0.26), 0.66, 0.74, segs=12, high_segs=20, mat=4, bevel=0.02)
    # Lower and upper welded stainless steel cage rings
    b.torus_ring((0.0, 0.0, -0.24), 0.75, 0.048, mat=3)
    b.torus_ring((0.0, 0.0, 0.22), 0.84, 0.052, mat=3)
    # High-visibility rescue-orange wrap-around flotation collar
    b.torus_ring((0.0, 0.0, 0.04), 0.88, 0.115, mat=15)
    # 6 vertical cage ribs + diagonal side retention struts
    for i in range(6):
        ang = i * (math.tau / 6.0)
        rx, ry = math.cos(ang), math.sin(ang)
        b.cyl((rx * 0.74, ry * 0.74, -0.26), (rx * 0.82, ry * 0.82, 0.24), 0.036, 0.036, segs=6, high_segs=10, mat=3)
    # 3-point suspension hoist bridle cables converging to forged swivel shackle at Z=+0.84
    top_shackle = (0.0, 0.0, 0.82)
    for i in range(3):
        ang = i * (math.tau / 3.0) + math.pi / 6.0
        b.beam((math.cos(ang) * 0.82, math.sin(ang) * 0.82, 0.22), top_shackle, 0.032, mat=3)
    # Forged top hoist hook housing + high-vis emerald SAR strobe beacon
    b.cyl((0.0, 0.0, 0.76), (0.0, 0.0, 0.92), 0.095, 0.075, segs=8, high_segs=14, mat=4)
    b.sphere((0.0, -0.18, 0.86), (0.10, 0.10, 0.10), mat=18)


def _build_sling_pod(b: DualBuilder):
    """Armored SAR slung medevac/supply cargo pod (~1.54m x 2.24m x 1.24m, resting at Z=0)."""
    # Twin tubular steel landing skids + crossbars resting on Z=0
    for sx in (-0.62, 0.62):
        b.cyl((sx, -1.02, 0.06), (sx, 1.02, 0.06), 0.06, 0.06, segs=8, high_segs=14, mat=4)
        for sy in (-0.68, 0.68):
            b.cyl((sx, sy, 0.06), (sx * 0.82, sy, 0.24), 0.045, 0.045, segs=6, high_segs=10, mat=3)
    for sy in (-0.68, 0.0, 0.68):
        b.box((0.0, sy, 0.16), (1.16, 0.09, 0.08), mat=4, bevel=0.01)
    # Armored SAR orange/slate container hull + side stiffener ribs
    b.box((0.0, 0.0, 0.56), (1.38, 2.04, 0.72), mat=15, bevel=0.06)
    b.box((0.0, 0.0, 0.56), (1.44, 1.36, 0.48), mat=4, bevel=0.03)
    for sy in (-0.72, -0.24, 0.24, 0.72):
        b.box((0.0, sy, 0.56), (1.46, 0.08, 0.64), mat=3, bevel=0.012)
    # 8 rubberized heavy corner impact bumpers
    for sx in (-0.68, 0.68):
        for sy in (-0.98, 0.98):
            for sz in (0.24, 0.88):
                b.box((sx, sy, sz), (0.16, 0.16, 0.14), mat=2, bevel=0.02)
    # Top cargo hatch + 4 forged hoist shackles + 4-leg wire bridle to swivel ring
    b.box((0.0, 0.0, 0.94), (0.96, 1.48, 0.08), mat=16, bevel=0.02)
    apex = (0.0, 0.0, 1.18)
    for sx in (-0.54, 0.54):
        for sy in (-0.76, 0.76):
            b.torus_ring((sx, sy, 0.96), 0.075, 0.022, maj_segs=10, min_segs=5, rot=(0.0, math.pi * 0.5, 0.0), mat=3)
            b.beam((sx, sy, 0.96), apex, 0.022, segs=6, high_segs=10, mat=3)
    b.torus_ring(apex, 0.10, 0.028, maj_segs=12, min_segs=6, rot=(math.pi * 0.5, 0.0, 0.0), mat=17)
    # Dual high-vis SAR emerald & amber locator strobes
    b.sphere((0.0, 0.88, 0.98), (0.09, 0.09, 0.09), mat=18)
    b.sphere((0.0, -0.88, 0.98), (0.09, 0.09, 0.09), mat=7)


# (slug, builder, target_tris, min_tris, max_tris, tex_size, uniform_scale)
LIVING_WORLD_SPECS = [
    ('prop-vehicle-sedan', _build_vehicle_sedan, 860, 620, 1080, 512, 1.0),
    ('prop-vehicle-van', _build_vehicle_van, 860, 620, 1080, 512, 1.0),
    ('prop-vehicle-truck', _build_vehicle_truck, 940, 700, 1180, 512, 1.0),
    ('prop-destructible-fuel', _build_destructible_fuel, 960, 720, 1220, 256, 1.0),
    ('prop-destructible-radar', _build_destructible_radar, 960, 720, 1220, 256, 1.0),
    ('prop-destructible-cryo', _build_destructible_cryo, 960, 720, 1220, 256, 1.0),
    ('prop-destructible-capacitor', _build_destructible_capacitor, 960, 720, 1220, 256, 1.0),
    ('prop-harbor-tug', _build_harbor_tug, 1280, 960, 1600, 512, 0.5),
    ('prop-shipping-container', _build_shipping_container, 820, 580, 1040, 256, 1.0),
    ('prop-rescue-basket', _build_rescue_basket, 520, 380, 660, 256, 1.0),
    ('prop-sling-pod', _build_sling_pod, 840, 620, 1140, 256, 1.0),
]


def bake_all_living_world(out_dir: Path, samples: int = 36, only: set[str] | None = None):
    out_root = Path(out_dir) / 'atlas' / 'props'
    out_root.mkdir(parents=True, exist_ok=True)
    saved = []

    prev_tex_size = _blc.TEX_SIZE
    try:
        for slug, builder_fn, target_tris, min_tris, max_tris, tex_size, uniform_scale in LIVING_WORLD_SPECS:
            if only and slug not in only:
                continue
            _blc.TEX_SIZE = int(tex_size)
            scene = bpy.context.scene
            _clear_scene(scene)
            _setup_cycles(scene, samples=samples)

            src_mats = _living_world_palette()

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

            if uniform_scale != 1.0:
                s_mat = Matrix.Scale(uniform_scale, 4)
                high_obj.data.transform(s_mat)
                low_obj.data.transform(s_mat)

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

                ensure_lightmap_uv2(low_obj, island_margin=0.03)
                out_path = out_root / f'{slug}.glb'
                _export_glb([root, low_obj], out_path)
                tris = _tri_count(low_obj)
                print(f'[B8_LIVING_WORLD] {slug}.glb: {tris} tris, {out_path.stat().st_size} bytes (tex={tex_size})')
                saved.append(out_path)
    finally:
        _blc.TEX_SIZE = prev_tex_size

    return saved


def parse_args():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
    default_out = Path(__file__).resolve().parents[2] / 'public'
    parser = argparse.ArgumentParser(description='Bake Wave 13 living-world 3D prop GLBs via Cycles OptiX.')
    parser.add_argument('--out-dir', type=Path, default=default_out, help='Output root directory (writes <out-dir>/atlas/props/*.glb)')
    parser.add_argument('--samples', type=int, default=36, help='Cycles OptiX bake samples (default: 36)')
    parser.add_argument('--only', default='', help='Optional comma-separated prop slugs to bake')
    return parser.parse_args(argv)


def main():
    args = parse_args()
    only = {s.strip() for s in args.only.split(',') if s.strip()} if args.only else None
    bake_all_living_world(args.out_dir.resolve(), samples=args.samples, only=only)


if __name__ == '__main__':
    main()
