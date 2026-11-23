"""Slice B7: Bake Cycles OptiX 3D sculpted architectural relief facade atlas (4x4, 1024x1024).

Replaces src/textures/building-facades.webp in-place with 16 physically modeled and
Cycles-lit 3D architectural surface tiles while preserving exact tile positions,
linear-light color calibration, repeating tile periods (FACADE_TILE_METRES),
window mullion/cross-rail coordinates (tiles 8 & 9), and 8px extruded tile margins
so Three.js mipmap sampling never bleeds across neighboring tiles.
"""

import argparse
import inspect
import math
import sys
import tempfile
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils import Euler, Matrix, Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import init_cycles_optix

ATLAS_SIZE = 1024
TILE_SIZE = 256
MARGIN = 8
INNER = TILE_SIZE - 2 * MARGIN  # 240x240 content area (matches 120x120 at 512px)


def _in(node, *names):
    for name in names:
        for sock in node.inputs:
            if sock.enabled and sock.name == name:
                return sock
    for name in names:
        for sock in node.inputs:
            if sock.name == name:
                return sock
    raise KeyError(f'Missing input socket {names} on {node.bl_idname}')


def _out(node, *names):
    for name in names:
        for sock in node.outputs:
            if sock.enabled and sock.name == name:
                return sock
    for name in names:
        for sock in node.outputs:
            if sock.name == name:
                return sock
    raise KeyError(f'Missing output socket {names} on {node.bl_idname}')


def _set_socket(node, names, value):
    if isinstance(names, str):
        names = (names,)
    for name in names:
        for sock in node.inputs:
            if sock.enabled and sock.name == name:
                sock.default_value = value
                return sock
    return None


def _setup_cycles(scene, samples=32):
    sig = inspect.signature(init_cycles_optix)
    kwargs = {}
    if 'scene' in sig.parameters:
        kwargs['scene'] = scene
    if 'samples' in sig.parameters:
        kwargs['samples'] = samples
    if 'denoise' in sig.parameters:
        kwargs['denoise'] = True
    init_cycles_optix(**kwargs)
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'GPU'
    scene.cycles.samples = samples
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.adaptive_threshold = 0.02
    scene.cycles.max_bounces = 4
    scene.cycles.diffuse_bounces = 2
    scene.cycles.glossy_bounces = 2
    scene.cycles.use_denoising = True
    try:
        scene.cycles.denoiser = 'OPTIX'
    except (TypeError, ValueError):
        pass


def _clear_scene(scene):
    for obj in list(bpy.data.objects):
        bpy.data.objects.remove(obj, do_unlink=True)
    for store in (
        bpy.data.meshes,
        bpy.data.materials,
        bpy.data.cameras,
        bpy.data.lights,
        bpy.data.worlds,
    ):
        for item in list(store):
            store.remove(item, do_unlink=True)
    for img in list(bpy.data.images):
        if img.name not in ('Render Result', 'Viewer Node'):
            bpy.data.images.remove(img, do_unlink=True)


def _setup_ortho_studio(scene, warm=0.0):
    world = bpy.data.worlds.new('FacadeWorld')
    world.use_nodes = True
    nt = world.node_tree
    nt.nodes.clear()
    bg = nt.nodes.new('ShaderNodeBackground')
    bg.inputs['Color'].default_value = (0.42 + 0.04 * warm, 0.44, 0.47 - 0.03 * warm, 1.0)
    bg.inputs['Strength'].default_value = 0.92
    out = nt.nodes.new('ShaderNodeOutputWorld')
    nt.links.new(bg.outputs['Background'], out.inputs['Surface'])
    scene.world = world

    # Orthographic top-down camera viewing [-0.5..0.5] x [-0.5..0.5] exactly
    cd = bpy.data.cameras.new('TileCam')
    cd.type = 'ORTHO'
    cd.ortho_scale = 1.0
    cd.clip_start = 0.05
    cd.clip_end = 10.0
    cam = bpy.data.objects.new('TileCam', cd)
    cam.location = (0.0, 0.0, 2.0)
    cam.rotation_euler = (0.0, 0.0, 0.0)
    scene.collection.objects.link(cam)
    scene.camera = cam

    # Subtle raking key + soft overhead fill for real 3D architectural relief shadows
    def add_sun(name, rot_deg, energy, col, angle_deg):
        ld = bpy.data.lights.new(name, type='SUN')
        ld.energy = energy
        ld.color = col
        ld.angle = math.radians(angle_deg)
        lo = bpy.data.objects.new(name, ld)
        lo.rotation_euler = tuple(math.radians(a) for a in rot_deg)
        scene.collection.objects.link(lo)

    add_sun('KeySun', (34.0, -22.0, 25.0), 1.75, (1.0, 0.97, 0.92), 18.0)
    add_sun('FillSun', (-28.0, 20.0, -15.0), 0.65, (0.84, 0.91, 1.0), 42.0)

    scene.display_settings.display_device = 'sRGB'
    for vt in ('Standard', 'AgX'):
        try:
            scene.view_settings.view_transform = vt
            scene.view_settings.look = 'None'
            scene.view_settings.exposure = 0.0
            scene.view_settings.gamma = 1.0
            break
        except (TypeError, ValueError):
            continue


def _mat(name, base_col, roughness=0.65, metallic=0.0, noise_scale=16.0, bump=0.08, dark_fac=0.80, light_fac=1.14, streaky=False):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    bsdf = nt.nodes.new('ShaderNodeBsdfPrincipled')
    nt.links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])
    _set_socket(bsdf, 'Metallic', metallic)

    tc = nt.nodes.new('ShaderNodeTexCoord')
    mp = nt.nodes.new('ShaderNodeMapping')
    mp.inputs['Scale'].default_value = (1.0, 0.22, 1.0) if streaky else (1.0, 1.0, 1.0)
    nt.links.new(tc.outputs['Object'], mp.inputs['Vector'])

    noise = nt.nodes.new('ShaderNodeTexNoise')
    noise.inputs['Scale'].default_value = noise_scale
    noise.inputs['Detail'].default_value = 9.0
    noise.inputs['Roughness'].default_value = 0.65
    nt.links.new(mp.outputs['Vector'], noise.inputs['Vector'])

    ao = nt.nodes.new('ShaderNodeAmbientOcclusion')
    ao.samples = 16
    ao.inputs['Distance'].default_value = 0.06

    mix_c = nt.nodes.new('ShaderNodeMix')
    mix_c.data_type = 'RGBA'
    dark = tuple(max(0.0, c * dark_fac) for c in base_col)
    light = tuple(min(1.0, c * light_fac) for c in base_col)
    _in(mix_c, 'A').default_value = (*dark, 1.0)
    _in(mix_c, 'B').default_value = (*light, 1.0)
    nt.links.new(noise.outputs['Fac'], _in(mix_c, 'Factor'))

    mix_ao = nt.nodes.new('ShaderNodeMix')
    mix_ao.data_type = 'RGBA'
    mix_ao.blend_type = 'MULTIPLY'
    _in(mix_ao, 'Factor').default_value = 0.52
    nt.links.new(_out(mix_c, 'Result'), _in(mix_ao, 'A'))
    nt.links.new(ao.outputs['AO'], _in(mix_ao, 'B'))
    nt.links.new(_out(mix_ao, 'Result'), bsdf.inputs['Base Color'])

    rm = nt.nodes.new('ShaderNodeMapRange')
    rm.clamp = True
    rm.inputs['From Min'].default_value = 0.22
    rm.inputs['From Max'].default_value = 0.78
    rm.inputs['To Min'].default_value = max(0.08, roughness - 0.14)
    rm.inputs['To Max'].default_value = min(0.96, roughness + 0.14)
    nt.links.new(noise.outputs['Fac'], rm.inputs['Value'])
    nt.links.new(rm.outputs['Result'], bsdf.inputs['Roughness'])

    if bump > 0.0:
        bn = nt.nodes.new('ShaderNodeBump')
        bn.inputs['Strength'].default_value = bump
        bn.inputs['Distance'].default_value = 0.012
        nt.links.new(noise.outputs['Fac'], bn.inputs['Height'])
        nt.links.new(bn.outputs['Normal'], bsdf.inputs['Normal'])
    return m


def _box(bm, cx, cy, cz, sx, sy, sz, mat_idx=0, rot=(0.0, 0.0, 0.0), bevel=0.0):
    ret = bmesh.ops.create_cube(bm, size=1.0)
    verts = ret['verts']
    xform = Matrix.Translation((cx, cy, cz)) @ Euler(rot, 'XYZ').to_matrix().to_4x4() @ Matrix.Diagonal((sx, sy, sz, 1.0))
    bmesh.ops.transform(bm, matrix=xform, verts=verts)
    faces = list({f for v in verts for f in v.link_faces})
    for f in faces:
        f.material_index = mat_idx
    if bevel > 0.0:
        edges = list({e for f in faces for e in f.edges})
        bmesh.ops.bevel(bm, geom=edges, offset=bevel, segments=2, affect='EDGES', clamp_overlap=True)
    return verts


def _cyl(bm, cx, cy, cz, r1, r2, depth, segs=24, mat_idx=0, rot=(0.0, 0.0, 0.0)):
    ret = bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=segs, radius1=r1, radius2=r2, depth=depth)
    verts = ret['verts']
    xform = Matrix.Translation((cx, cy, cz)) @ Euler(rot, 'XYZ').to_matrix().to_4x4()
    bmesh.ops.transform(bm, matrix=xform, verts=verts)
    for f in {f for v in verts for f in v.link_faces}:
        f.material_index = mat_idx
    return verts


def _commit(name, bm, mats, smooth=False):
    mesh = bpy.data.meshes.new(name)
    bm.normal_update()
    bm.to_mesh(mesh)
    bm.free()
    for m in mats:
        mesh.materials.append(m)
    mesh.polygons.foreach_set('use_smooth', [smooth] * len(mesh.polygons))
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    return obj


# --- 16 3D Architectural Relief Tile Builders ---

def _tile_00_siding():
    """Tile 0: 12 corrugated vertical siding ribs with fasteners."""
    m_main = _mat('SidingSheet', (0.48, 0.51, 0.43), roughness=0.58, metallic=0.14, noise_scale=14.0, bump=0.07, streaky=True)
    m_seam = _mat('SidingGroove', (0.28, 0.31, 0.27), roughness=0.72, metallic=0.18, noise_scale=18.0)
    m_bolt = _mat('SidingBolt', (0.16, 0.19, 0.18), roughness=0.40, metallic=0.65)
    bm = bmesh.new()
    _box(bm, 0, 0, -0.02, 1.3, 1.3, 0.04, 1)
    n = 12
    step = 1.0 / n
    for i in range(-1, n + 2):
        x = -0.5 + (i + 0.5) * step
        _box(bm, x, 0, 0.012, step * 0.68, 1.25, 0.024, 0, bevel=0.004)
        for ry in (-0.36, 0.38):
            _cyl(bm, x, ry, 0.026, 0.0055, 0.0055, 0.006, 8, 2)
    _commit('Tile00', bm, [m_main, m_seam, m_bolt])


def _tile_01_brick():
    """Tile 1: 3.5 x 8 running-bond 3D sculpted clay brick wall."""
    m_mortar = _mat('Mortar', (0.26, 0.21, 0.17), roughness=0.92, noise_scale=28.0, bump=0.16)
    b_cols = [
        (0.50, 0.33, 0.24),
        (0.45, 0.29, 0.21),
        (0.54, 0.36, 0.26),
        (0.41, 0.27, 0.20),
    ]
    b_mats = [_mat(f'Brick{i}', c, roughness=0.84, noise_scale=22.0, bump=0.14) for i, c in enumerate(b_cols)]
    bm = bmesh.new()
    _box(bm, 0, 0, -0.02, 1.3, 1.3, 0.04, 0)
    rows = 8
    cols = 4
    rh = 1.0 / rows
    cw = 1.0 / cols
    for r in range(-1, rows + 1):
        cy = -0.5 + (r + 0.5) * rh
        off = 0.5 * cw if (r % 2) else 0.0
        for c in range(-1, cols + 2):
            cx = -0.5 + c * cw + off
            mi = 1 + ((r * 5 + c * 3) & 3)
            z_jit = (((r * 7 + c * 11) % 5) - 2) * 0.0014
            _box(bm, cx, cy, 0.014 + z_jit, cw * 0.90, rh * 0.84, 0.028, mi, bevel=0.0045)
    _commit('Tile01', bm, [m_mortar, *b_mats])


def _tile_02_concrete():
    """Tile 2: 2x2 precast concrete architectural panels with reveal joints & tie holes."""
    m_joint = _mat('ConcJoint', (0.20, 0.23, 0.21), roughness=0.92, noise_scale=22.0)
    m_slab = _mat('ConcSlab', (0.48, 0.52, 0.47), roughness=0.72, noise_scale=15.0, bump=0.12, streaky=True)
    m_hole = _mat('TieHole', (0.14, 0.16, 0.15), roughness=0.88)
    bm = bmesh.new()
    _box(bm, 0, 0, -0.02, 1.3, 1.3, 0.04, 0)
    for ix in (-0.25, 0.25):
        for iy in (-0.25, 0.25):
            _box(bm, ix, iy, 0.014, 0.476, 0.476, 0.028, 1, bevel=0.006)
            for hx in (-0.16, 0.16):
                for hy in (-0.16, 0.16):
                    _cyl(bm, ix + hx, iy + hy, 0.027, 0.008, 0.008, 0.005, 10, 2)
    _commit('Tile02', bm, [m_joint, m_slab, m_hole])


def _tile_03_stucco():
    """Tile 3: Warm troweled plaster / limestone stucco."""
    m = _mat('Stucco', (0.50, 0.45, 0.34), roughness=0.90, noise_scale=12.0, bump=0.22, dark_fac=0.84, light_fac=1.12)
    bm = bmesh.new()
    _box(bm, 0, 0, 0.0, 1.3, 1.3, 0.04, 0)
    _commit('Tile03', bm, [m])


def _tile_04_zinc_roof():
    """Tile 4: Standing-seam metal roof (5 raised vertical seams)."""
    m_sheet = _mat('ZincSheet', (0.32, 0.39, 0.38), roughness=0.58, metallic=0.42, noise_scale=14.0, bump=0.06, streaky=True)
    m_rib = _mat('ZincRib', (0.40, 0.47, 0.46), roughness=0.44, metallic=0.55, noise_scale=18.0)
    bm = bmesh.new()
    _box(bm, 0, 0, 0.0, 1.3, 1.3, 0.02, 0)
    n = 5
    step = 1.0 / n
    for i in range(-1, n + 2):
        x = -0.5 + (i + 0.5) * step
        _box(bm, x, 0, 0.022, 0.024, 1.25, 0.032, 1, bevel=0.004)
    _commit('Tile04', bm, [m_sheet, m_rib])


def _tile_05_felt_roof():
    """Tile 5: Bitumen roofing-felt panels with lap joints and mineral grit."""
    m_felt = _mat('FeltRoof', (0.19, 0.23, 0.23), roughness=0.92, noise_scale=34.0, bump=0.18)
    m_seam = _mat('FeltSeam', (0.12, 0.15, 0.16), roughness=0.82, noise_scale=24.0)
    bm = bmesh.new()
    _box(bm, 0, 0, -0.01, 1.3, 1.3, 0.02, 1)
    _box(bm, -0.25, 0.0, 0.008, 0.486, 1.25, 0.016, 0, bevel=0.003)
    _box(bm, 0.25, 0.0, 0.010, 0.486, 1.25, 0.016, 0, bevel=0.003)
    _box(bm, -0.25, -0.18, 0.016, 0.49, 0.012, 0.006, 1)
    _box(bm, 0.25, 0.22, 0.018, 0.49, 0.012, 0.006, 1)
    _commit('Tile05', bm, [m_felt, m_seam])


def _tile_06_shutter():
    """Tile 6: Slatted steel roll-up garage shutter with latch handle."""
    m_back = _mat('ShutterBack', (0.11, 0.14, 0.15), roughness=0.78, metallic=0.35)
    m_slat = _mat('ShutterSlat', (0.24, 0.30, 0.29), roughness=0.52, metallic=0.45, noise_scale=18.0, bump=0.06)
    m_handle = _mat('ShutterHandle', (0.09, 0.11, 0.12), roughness=0.42, metallic=0.65)
    bm = bmesh.new()
    _box(bm, 0, 0, -0.02, 1.3, 1.3, 0.04, 0)
    # Left & right vertical guide tracks
    _box(bm, -0.47, 0, 0.025, 0.06, 1.25, 0.05, 0, bevel=0.004)
    _box(bm, 0.47, 0, 0.025, 0.06, 1.25, 0.05, 0, bevel=0.004)
    rows = 14
    rh = 1.0 / rows
    for r in range(-1, rows + 1):
        cy = -0.5 + (r + 0.5) * rh
        _box(bm, 0, cy, 0.014, 0.88, rh * 0.78, 0.022, 1, rot=(0.14, 0.0, 0.0), bevel=0.003)
    _box(bm, 0.0, -0.34, 0.032, 0.18, 0.034, 0.018, 2, bevel=0.004)
    _commit('Tile06', bm, [m_back, m_slat, m_handle])


def _tile_07_hazard():
    """Tile 7: Weathered diagonal industrial safety hazard stripes."""
    m_dark = _mat('HazDark', (0.15, 0.19, 0.20), roughness=0.72, metallic=0.22, noise_scale=18.0, bump=0.08)
    m_amber = _mat('HazAmber', (0.64, 0.41, 0.14), roughness=0.62, metallic=0.08, noise_scale=16.0, bump=0.08)
    bm = bmesh.new()
    _box(bm, 0, 0, 0.0, 1.3, 1.3, 0.02, 0)
    for k in range(-5, 6):
        _box(bm, k * 0.20, 0.0, 0.014, 0.082, 1.9, 0.012, 1, rot=(0.0, 0.0, -math.pi * 0.25), bevel=0.002)
    _commit('Tile07', bm, [m_dark, m_amber])


def _tile_window(tile_id, pane_col):
    """Tiles 8 & 9: 3D beveled architectural window frame matching exact facade-surfaces.js pane rects."""
    m_frame = _mat(f'WinFrame{tile_id}', (0.16, 0.22, 0.24), roughness=0.46, metallic=0.38, noise_scale=20.0, bump=0.06)
    m_pane = _mat(f'WinPane{tile_id}', pane_col, roughness=0.16, metallic=0.10, noise_scale=12.0, bump=0.01)
    bm = bmesh.new()
    # Recessed glazing backing
    _box(bm, 0, 0, -0.015, 1.0, 1.0, 0.02, 1)
    # Exact perimeter frame & central mullion matching pane rects:
    # paneL: x=[4..56]/120, paneR: x=[62..115]/120, y=[6..116]/120 (bottom-up), cross-rail y=[31..35]/120
    # Left border (0..4/120 -> x=-0.5..-0.4667), Right border (115..120/120 -> x=0.4583..0.5)
    _box(bm, -0.483, 0.0, 0.022, 0.036, 1.06, 0.044, 0, bevel=0.004)
    _box(bm, 0.479, 0.0, 0.022, 0.044, 1.06, 0.044, 0, bevel=0.004)
    # Bottom sill (0..6/120 -> y=-0.5..-0.45), Top lintel (116..120/120 -> y=0.4667..0.5)
    _box(bm, 0.0, -0.475, 0.026, 1.06, 0.052, 0.052, 0, bevel=0.005)
    _box(bm, 0.0, 0.483, 0.024, 1.06, 0.036, 0.048, 0, bevel=0.004)
    # Center vertical mullion (56..62/120 -> x=-0.0333..+0.0167)
    _box(bm, -0.0083, 0.0, 0.020, 0.050, 1.02, 0.040, 0, bevel=0.004)
    # Horizontal cross-rail at bottom-up y=31..35/120 -> world y = -0.5 + 33/120 = -0.225
    _box(bm, 0.0, -0.225, 0.018, 1.02, 0.034, 0.036, 0, bevel=0.003)
    _commit(f'Tile{tile_id:02d}', bm, [m_frame, m_pane])


def _tile_10_limestone():
    """Tile 10: Warm architectural limestone plaster."""
    m = _mat('Limestone', (0.66, 0.63, 0.51), roughness=0.86, noise_scale=11.0, bump=0.16, dark_fac=0.86, light_fac=1.10)
    bm = bmesh.new()
    _box(bm, 0, 0, 0.0, 1.3, 1.3, 0.04, 0)
    _commit('Tile10', bm, [m])


def _tile_11_louvers():
    """Tile 11: Deep recessed metal ventilation louvers."""
    m_cav = _mat('LouverCav', (0.06, 0.09, 0.10), roughness=0.90)
    m_slat = _mat('LouverSlat', (0.28, 0.34, 0.34), roughness=0.46, metallic=0.52, noise_scale=18.0, bump=0.05)
    m_frame = _mat('LouverFrame', (0.16, 0.21, 0.22), roughness=0.55, metallic=0.45)
    bm = bmesh.new()
    _box(bm, 0, 0, -0.03, 1.1, 1.1, 0.02, 0)
    _box(bm, -0.47, 0, 0.02, 0.06, 1.04, 0.06, 2, bevel=0.004)
    _box(bm, 0.47, 0, 0.02, 0.06, 1.04, 0.06, 2, bevel=0.004)
    _box(bm, 0, -0.47, 0.02, 1.04, 0.06, 0.06, 2, bevel=0.004)
    _box(bm, 0, 0.47, 0.02, 1.04, 0.06, 0.06, 2, bevel=0.004)
    for i in range(11):
        y = -0.40 + i * 0.08
        _box(bm, 0, y, 0.012, 0.88, 0.048, 0.018, 1, rot=(0.45, 0.0, 0.0), bevel=0.002)
    _commit('Tile11', bm, [m_cav, m_slat, m_frame])


def _tile_12_door():
    """Tile 12: Heavy industrial steel service door with vision lite, handle & kickplate."""
    m_wall = _mat('DoorSurround', (0.24, 0.30, 0.30), roughness=0.72, noise_scale=16.0, bump=0.08)
    m_frame = _mat('DoorFrame', (0.11, 0.15, 0.16), roughness=0.52, metallic=0.50)
    m_leaf = _mat('DoorLeaf', (0.27, 0.34, 0.33), roughness=0.48, metallic=0.42, noise_scale=18.0, bump=0.05)
    m_glass = _mat('DoorGlass', (0.22, 0.34, 0.38), roughness=0.14, metallic=0.18)
    m_brass = _mat('DoorHandle', (0.72, 0.64, 0.44), roughness=0.32, metallic=0.72)
    bm = bmesh.new()
    _box(bm, 0, 0, -0.02, 1.1, 1.1, 0.04, 0)
    # Recessed jamb
    _box(bm, 0, 0, 0.006, 0.84, 0.88, 0.018, 1)
    # Door leaf
    _box(bm, 0, 0, 0.020, 0.76, 0.80, 0.024, 2, bevel=0.005)
    # Vision window bezel + pane
    _box(bm, -0.04, 0.18, 0.034, 0.48, 0.24, 0.016, 1, bevel=0.004)
    _box(bm, -0.04, 0.18, 0.036, 0.41, 0.17, 0.008, 3)
    # Handle & kickplate
    _box(bm, 0.22, -0.06, 0.038, 0.12, 0.036, 0.018, 4, bevel=0.003)
    _box(bm, 0.0, -0.32, 0.034, 0.72, 0.12, 0.008, 1, bevel=0.002)
    _commit('Tile12', bm, [m_wall, m_frame, m_leaf, m_glass, m_brass])


def _tile_13_fan():
    """Tile 13: Sculpted 3D recessed cylindrical industrial exhaust fan."""
    m_wall = _mat('FanWall', (0.24, 0.29, 0.28), roughness=0.72, noise_scale=16.0, bump=0.09)
    m_cav = _mat('FanCav', (0.05, 0.08, 0.09), roughness=0.92)
    m_ring = _mat('FanRing', (0.16, 0.22, 0.22), roughness=0.44, metallic=0.58)
    m_blade = _mat('FanBlade', (0.34, 0.42, 0.42), roughness=0.38, metallic=0.68, noise_scale=20.0)
    m_hub = _mat('FanHub', (0.58, 0.56, 0.44), roughness=0.36, metallic=0.62)
    bm = bmesh.new()
    _box(bm, 0, 0, -0.03, 1.1, 1.1, 0.04, 0)
    # Deep recessed fan well
    _cyl(bm, 0, 0, -0.006, 0.40, 0.40, 0.012, 32, 1)
    # Raised outer shroud ring built from 24 segments
    segs = 24
    for i in range(segs):
        a = (i / segs) * math.tau
        _box(bm, math.cos(a) * 0.41, math.sin(a) * 0.41, 0.022, 0.045, 0.12, 0.044, 2, rot=(0.0, 0.0, a), bevel=0.004)
    # 6 pitched 3D fan blades
    for i in range(6):
        a = (i / 6.0) * math.tau + 0.25
        _box(bm, math.cos(a) * 0.22, math.sin(a) * 0.22, 0.008, 0.28, 0.13, 0.012, 3, rot=(0.24, 0.0, a), bevel=0.002)
    # Center hub cap
    _cyl(bm, 0, 0, 0.020, 0.09, 0.075, 0.028, 20, 4)
    _commit('Tile13', bm, [m_wall, m_cav, m_ring, m_blade, m_hub])


def _tile_14_hatch():
    """Tile 14: Heavy steel roof access hatch with hinges and latch."""
    m_deck = _mat('HatchDeck', (0.24, 0.29, 0.27), roughness=0.76, noise_scale=16.0, bump=0.10)
    m_curb = _mat('HatchCurb', (0.12, 0.16, 0.17), roughness=0.56, metallic=0.52)
    m_lid = _mat('HatchLid', (0.31, 0.36, 0.34), roughness=0.50, metallic=0.45, noise_scale=18.0, bump=0.06)
    m_hinge = _mat('HatchHinge', (0.64, 0.60, 0.46), roughness=0.38, metallic=0.68)
    bm = bmesh.new()
    _box(bm, 0, 0, -0.02, 1.1, 1.1, 0.04, 0)
    _box(bm, 0, 0, 0.012, 0.78, 0.78, 0.028, 1, bevel=0.005)
    _box(bm, 0, 0, 0.026, 0.70, 0.70, 0.018, 2, bevel=0.006)
    # Two top hinges + bottom latch handle
    _box(bm, -0.22, 0.36, 0.036, 0.08, 0.09, 0.024, 3, bevel=0.003)
    _box(bm, 0.22, 0.36, 0.036, 0.08, 0.09, 0.024, 3, bevel=0.003)
    _box(bm, 0.0, -0.24, 0.038, 0.16, 0.036, 0.018, 1, bevel=0.003)
    _commit('Tile14', bm, [m_deck, m_curb, m_lid, m_hinge])


def _tile_15_utility_sign():
    """Tile 15: Framed industrial utility badge & recessed vertical louver slots."""
    m_wall = _mat('UtilWall', (0.18, 0.24, 0.25), roughness=0.72, noise_scale=16.0, bump=0.08)
    m_trim = _mat('UtilTrim', (0.68, 0.60, 0.42), roughness=0.48, metallic=0.35, noise_scale=18.0)
    m_slot = _mat('UtilSlot', (0.08, 0.11, 0.12), roughness=0.88)
    bm = bmesh.new()
    _box(bm, 0, 0, -0.02, 1.1, 1.1, 0.04, 0)
    # Outer raised brass/sandstone border frame
    _box(bm, 0, 0.40, 0.016, 0.84, 0.045, 0.024, 1, bevel=0.004)
    _box(bm, 0, -0.40, 0.016, 0.84, 0.045, 0.024, 1, bevel=0.004)
    _box(bm, -0.40, 0, 0.016, 0.045, 0.84, 0.024, 1, bevel=0.004)
    _box(bm, 0.40, 0, 0.016, 0.045, 0.84, 0.024, 1, bevel=0.004)
    # Inner dark recess + angled top bar + 3 bold relief pillars
    _box(bm, 0, 0, 0.004, 0.72, 0.72, 0.012, 2)
    _box(bm, 0, 0.18, 0.022, 0.56, 0.085, 0.020, 1, rot=(0.0, 0.0, 0.10), bevel=0.004)
    for bx in (-0.20, 0.0, 0.20):
        _box(bm, bx, -0.14, 0.022, 0.12, 0.34, 0.020, 1, bevel=0.004)
    _commit('Tile15', bm, [m_wall, m_trim, m_slot])


TILE_BUILDERS = [
    (0, True, _tile_00_siding),
    (1, True, _tile_01_brick),
    (2, True, _tile_02_concrete),
    (3, True, _tile_03_stucco),
    (4, True, _tile_04_zinc_roof),
    (5, True, _tile_05_felt_roof),
    (6, True, _tile_06_shutter),
    (7, False, _tile_07_hazard),
    (8, False, lambda: _tile_window(8, (0.14, 0.28, 0.34))),
    (9, False, lambda: _tile_window(9, (0.50, 0.34, 0.16))),
    (10, False, _tile_10_limestone),
    (11, False, _tile_11_louvers),
    (12, False, _tile_12_door),
    (13, False, _tile_13_fan),
    (14, False, _tile_14_hatch),
    (15, False, _tile_15_utility_sign),
]


def _render_tile(scene, tmp_dir, tile_id):
    out_png = Path(tmp_dir) / f'tile_{tile_id:02d}.png'
    scene.render.resolution_x = INNER
    scene.render.resolution_y = INNER
    scene.render.resolution_percentage = 100
    scene.render.film_transparent = False
    scene.render.image_settings.file_format = 'PNG'
    scene.render.image_settings.color_mode = 'RGB'
    scene.render.image_settings.color_depth = '16'
    scene.render.filepath = str(out_png)
    bpy.ops.render.render(write_still=True)

    img = bpy.data.images.load(str(out_png))
    buf = np.empty(INNER * INNER * 4, dtype=np.float32)
    img.pixels.foreach_get(buf)
    bpy.data.images.remove(img, do_unlink=True)
    arr = buf.reshape((INNER, INNER, 4))
    return np.flipud(arr[..., :3]).copy()


def _pad_tile(tile_rgb, wrap=False):
    mode = 'wrap' if wrap else 'edge'
    return np.pad(tile_rgb, ((MARGIN, MARGIN), (MARGIN, MARGIN), (0, 0)), mode=mode)


def _save_webp(arr_topdown, out_path, scene, quality=84):
    h, w, _ = arr_topdown.shape
    rgba = np.ones((h, w, 4), dtype=np.float32)
    rgba[..., :3] = np.clip(arr_topdown, 0.0, 1.0)
    bottom_up = np.flipud(rgba).astype(np.float32).ravel()

    img = bpy.data.images.new('facade_atlas_out', width=w, height=h, alpha=False, float_buffer=True)
    img.colorspace_settings.name = 'sRGB'
    img.pixels.foreach_set(bottom_up)
    scene.display_settings.display_device = 'sRGB'
    scene.view_settings.view_transform = 'Standard'
    scene.view_settings.look = 'None'
    scene.view_settings.exposure = 0.0
    scene.view_settings.gamma = 1.0
    scene.render.resolution_x = w
    scene.render.resolution_y = h
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = 'WEBP'
    scene.render.image_settings.color_mode = 'RGB'
    scene.render.image_settings.quality = quality
    out_path.parent.mkdir(parents=True, exist_ok=True)
    img.save_render(str(out_path), scene=scene)
    bpy.data.images.remove(img, do_unlink=True)


def bake_facades_atlas(out_dir, samples=32, quality=84):
    out_path = Path(out_dir) / 'textures' / 'building-facades.webp'
    atlas = np.zeros((ATLAS_SIZE, ATLAS_SIZE, 3), dtype=np.float32)

    with tempfile.TemporaryDirectory(prefix='nc_facades_') as tmp_dir:
        scene = bpy.context.scene
        for tile_id, is_wrap, builder in TILE_BUILDERS:
            _clear_scene(scene)
            _setup_cycles(scene, samples=samples)
            _setup_ortho_studio(scene, warm=0.3 if tile_id in (1, 3, 7, 9, 10, 15) else 0.0)
            builder()
            inner = _render_tile(scene, tmp_dir, tile_id)
            padded = _pad_tile(inner, wrap=is_wrap)
            row = tile_id // 4
            col = tile_id % 4
            y0, y1 = row * TILE_SIZE, (row + 1) * TILE_SIZE
            x0, x1 = col * TILE_SIZE, (col + 1) * TILE_SIZE
            atlas[y0:y1, x0:x1, :] = padded
            print(f'[B7] Rendered facade tile {tile_id:02d} (row={row}, col={col}, wrap={is_wrap})')

        _clear_scene(scene)
        _save_webp(atlas, out_path, scene, quality=quality)

    print(f'[B7] Saved {out_path} ({out_path.stat().st_size} bytes)')
    return out_path


def parse_args():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
    default_out = Path(__file__).resolve().parents[2] / 'src'
    parser = argparse.ArgumentParser(description='Bake Cycles OptiX 3D architectural relief building-facades.webp.')
    parser.add_argument('--out-dir', type=Path, default=default_out, help='Output root directory (writes <out-dir>/textures/building-facades.webp)')
    parser.add_argument('--samples', type=int, default=32, help='Cycles OptiX samples per tile')
    parser.add_argument('--quality', type=int, default=84, help='WebP compression quality')
    return parser.parse_args(argv)


def main():
    args = parse_args()
    bake_facades_atlas(args.out_dir.resolve(), samples=args.samples, quality=args.quality)


if __name__ == '__main__':
    main()
