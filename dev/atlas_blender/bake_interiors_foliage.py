"""Slice B4: Bake Cycles OptiX 3D mini-room interior atlas and Geometry Nodes botanical cards.

Outputs under <out-dir>/textures/atlas/ (default <repo>/src/textures/atlas/):
  - interiors-grid.webp (1024x1024 RGB, 3x2 grid of 6 Cycles-lit 3D room dioramas)
  - foliage-albedo.webp (1024x1024 RGBA, 2x2 quadrants with 4px alpha-bleed dilation)
  - foliage-normal.webp (1024x1024 RGB, camera-space tangent normal map per needle/leaf)
  - foliage-orm.webp    (1024x1024 RGB, R=AO, G=Roughness, B=Translucency/Subsurface mask)

Interiors 3x2 grid layout (1024x1024):
  Pixel bounds (top-down image coords, y=0 top):
    Columns c in {0, 1, 2}: x in [0, 341), [341, 683), [683, 1024)  (widths 341, 342, 341)
    Rows    r in {0, 1}:    y in [0, 512), [512, 1024)              (heights 512, 512)
  Three.js UV bounds (flipY=true, u right, v up):
    Cell (c, r): u in [c / 3.0, (c + 1) / 3.0], v in [1.0 - (r + 1) * 0.5, 1.0 - r * 0.5]
      (0) col=0, row=0 (v in [0.5, 1.0]): Harbor dispatch office
      (1) col=1, row=0 (v in [0.5, 1.0]): Neon cyber loft
      (2) col=2, row=0 (v in [0.5, 1.0]): Sandstone citadel vaulted hall
      (3) col=0, row=1 (v in [0.0, 0.5]): Polar research lab
      (4) col=1, row=1 (v in [0.0, 0.5]): Turbine industrial plant
      (5) col=2, row=1 (v in [0.0, 0.5]): Emergency stairwell / helipad ready room

Foliage 2x2 grid layout (1024x1024, 512x512 per quadrant):
  (0, 0) top-left     (v in [0.5, 1.0], u in [0.0, 0.5]): pine
  (1, 0) top-right    (v in [0.5, 1.0], u in [0.5, 1.0]): broadleaf
  (0, 1) bottom-left  (v in [0.0, 0.5], u in [0.0, 0.5]): cypress
  (1, 1) bottom-right (v in [0.0, 0.5], u in [0.5, 1.0]): spruce
"""

import argparse
import inspect
import math
import random
import sys
import tempfile
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils import Euler, Matrix, Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import init_cycles_optix

INTERIOR_SIZE = 1024
FOLIAGE_SIZE = 1024
FOLIAGE_QUAD = 512
INTERIOR_COL_EDGES = (0, 341, 683, 1024)
INTERIOR_ROW_EDGES = (0, 512, 1024)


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
    for name in names:
        for sock in node.inputs:
            if sock.name == name:
                sock.default_value = value
                return sock
    return None


def _setup_cycles(scene, samples=32, denoiser='OPTIX'):
    sig = inspect.signature(init_cycles_optix)
    kwargs = {}
    if 'scene' in sig.parameters:
        kwargs['scene'] = scene
    if 'samples' in sig.parameters:
        kwargs['samples'] = samples
    if 'denoise' in sig.parameters:
        kwargs['denoise'] = bool(denoiser)
    init_cycles_optix(**kwargs)

    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'GPU'
    scene.cycles.samples = samples
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.adaptive_threshold = 0.02
    scene.cycles.use_auto_tile = True
    scene.cycles.tile_size = 512
    scene.cycles.max_bounces = 6
    scene.cycles.diffuse_bounces = 3
    scene.cycles.glossy_bounces = 3
    scene.cycles.transmission_bounces = 4
    scene.cycles.transparent_max_bounces = 8
    scene.cycles.use_denoising = bool(denoiser)
    if denoiser:
        for candidate in (denoiser, 'OPENIMAGEDENOISE'):
            try:
                scene.cycles.denoiser = candidate
                break
            except (TypeError, ValueError):
                continue


def _set_view_management(scene, view_transform='AgX', looks=('AgX - Medium High Contrast', 'AgX - Base Contrast', 'None'), exposure=0.0):
    scene.display_settings.display_device = 'sRGB'
    for vt in (view_transform, 'Standard'):
        try:
            scene.view_settings.view_transform = vt
            break
        except (TypeError, ValueError):
            continue
    for lk in looks:
        try:
            scene.view_settings.look = lk
            break
        except (TypeError, ValueError):
            continue
    scene.view_settings.exposure = exposure
    scene.view_settings.gamma = 1.0
    scene.view_settings.use_curve_mapping = False


def _clear_scene(scene):
    for obj in list(bpy.data.objects):
        bpy.data.objects.remove(obj, do_unlink=True)
    for col in list(bpy.data.collections):
        if col != scene.collection:
            bpy.data.collections.remove(col)
    for store in (
        bpy.data.meshes,
        bpy.data.curves,
        bpy.data.materials,
        bpy.data.node_groups,
        bpy.data.cameras,
        bpy.data.lights,
        bpy.data.worlds,
    ):
        for item in list(store):
            store.remove(item, do_unlink=True)
    for img in list(bpy.data.images):
        if img.name not in ('Render Result', 'Viewer Node'):
            bpy.data.images.remove(img, do_unlink=True)


def _new_world(scene, color=(0.02, 0.025, 0.035), strength=0.4):
    world = bpy.data.worlds.new('World')
    world.use_nodes = True
    nt = world.node_tree
    nt.nodes.clear()
    bg = nt.nodes.new('ShaderNodeBackground')
    bg.inputs['Color'].default_value = (*color, 1.0)
    bg.inputs['Strength'].default_value = strength
    out = nt.nodes.new('ShaderNodeOutputWorld')
    nt.links.new(bg.outputs['Background'], out.inputs['Surface'])
    scene.world = world
    return world


def _render_to_topdown(scene, width, height, tmp_dir, tag, fmt='PNG', color_depth='16', color_mode='RGBA', transparent=False):
    ext = 'exr' if fmt == 'OPEN_EXR' else 'png'
    out_path = Path(tmp_dir) / f'{tag}.{ext}'
    scene.render.resolution_x = width
    scene.render.resolution_y = height
    scene.render.resolution_percentage = 100
    scene.render.film_transparent = transparent
    scene.render.image_settings.file_format = fmt
    scene.render.image_settings.color_mode = color_mode
    scene.render.image_settings.color_depth = color_depth
    scene.render.filepath = str(out_path)
    bpy.ops.render.render(write_still=True)

    img = bpy.data.images.load(str(out_path))
    buf = np.empty(width * height * 4, dtype=np.float32)
    img.pixels.foreach_get(buf)
    bpy.data.images.remove(img, do_unlink=True)
    arr = buf.reshape((height, width, 4))
    return np.flipud(arr).copy()


def _save_webp_from_topdown(arr_topdown, out_path, scene, quality=86, color_mode='RGBA'):
    h, w, c = arr_topdown.shape
    rgba = np.ones((h, w, 4), dtype=np.float32)
    rgba[..., :min(c, 4)] = np.clip(arr_topdown[..., :min(c, 4)], 0.0, 1.0)
    bottom_up = np.flipud(rgba).astype(np.float32).ravel()

    img = bpy.data.images.new(
        'webp_export',
        width=w,
        height=h,
        alpha=(color_mode == 'RGBA'),
        float_buffer=True,
    )
    img.colorspace_settings.name = 'sRGB'
    img.alpha_mode = 'STRAIGHT'
    img.pixels.foreach_set(bottom_up)

    _set_view_management(scene, view_transform='Standard', looks=('None',), exposure=0.0)
    scene.render.image_settings.file_format = 'WEBP'
    scene.render.image_settings.color_mode = color_mode
    scene.render.image_settings.quality = quality
    out_path.parent.mkdir(parents=True, exist_ok=True)
    img.save_render(str(out_path), scene=scene)
    bpy.data.images.remove(img, do_unlink=True)


def _dilate_rgb_into_alpha(rgba, passes=4, alpha_thresh=0.02, fallback_rgb=(0.25, 0.38, 0.28), use_mean_fill=True):
    """Dilate valid RGB pixels outward into alpha=0 regions to stop alpha-to-coverage halos."""
    out = rgba.copy()
    rgb = out[..., :3]
    valid = out[..., 3] > alpha_thresh
    if not np.any(valid):
        rgb[:] = np.array(fallback_rgb, dtype=np.float32)
        return out
    fill = rgb[valid].mean(axis=0) if use_mean_fill else np.array(fallback_rgb, dtype=np.float32)
    rgb[~valid] = fill
    for _ in range(passes):
        padded_rgb = np.pad(rgb, ((1, 1), (1, 1), (0, 0)), mode='edge')
        padded_val = np.pad(valid, ((1, 1), (1, 1)), mode='constant', constant_values=False)
        acc = np.zeros_like(rgb)
        cnt = np.zeros(valid.shape, dtype=np.float32)
        for dy in (-1, 0, 1):
            for dx in (-1, 0, 1):
                if dy == 0 and dx == 0:
                    continue
                sl_y = slice(1 + dy, 1 + dy + rgb.shape[0])
                sl_x = slice(1 + dx, 1 + dx + rgb.shape[1])
                mask = padded_val[sl_y, sl_x]
                acc[mask] += padded_rgb[sl_y, sl_x][mask]
                cnt[mask] += 1.0
        grow = (~valid) & (cnt > 0.0)
        rgb[grow] = acc[grow] / cnt[grow, None]
        valid = valid | grow
    return out


# ---------------------------------------------------------------------------
# Part A: 6 Cycles-Lit 3D Mini-Room Dioramas
# ---------------------------------------------------------------------------

def _make_pbr_mat(name, base_color, roughness=0.55, metallic=0.0, noise_scale=14.0, bump_strength=0.06, emission=None, emission_strength=0.0, transmission=0.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    bsdf = nt.nodes.new('ShaderNodeBsdfPrincipled')
    nt.links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])

    _set_socket(bsdf, 'Metallic', metallic)
    _set_socket(bsdf, 'Transmission Weight', transmission)
    if emission is not None and emission_strength > 0.0:
        _set_socket(bsdf, ('Emission Color', 'Emission'), (*emission, 1.0))
        _set_socket(bsdf, 'Emission Strength', emission_strength)

    tex_coord = nt.nodes.new('ShaderNodeTexCoord')
    noise = nt.nodes.new('ShaderNodeTexNoise')
    noise.inputs['Scale'].default_value = noise_scale
    noise.inputs['Detail'].default_value = 6.0
    noise.inputs['Roughness'].default_value = 0.65
    nt.links.new(tex_coord.outputs['Object'], noise.inputs['Vector'])

    mix_col = nt.nodes.new('ShaderNodeMix')
    mix_col.data_type = 'RGBA'
    mix_col.blend_type = 'MIX'
    dark = tuple(max(0.0, c * 0.78) for c in base_color)
    light = tuple(min(1.0, c * 1.15) for c in base_color)
    _in(mix_col, 'A').default_value = (*dark, 1.0)
    _in(mix_col, 'B').default_value = (*light, 1.0)
    nt.links.new(noise.outputs['Fac'], _in(mix_col, 'Factor'))
    nt.links.new(_out(mix_col, 'Result'), bsdf.inputs['Base Color'])

    rough_map = nt.nodes.new('ShaderNodeMapRange')
    rough_map.inputs['From Min'].default_value = 0.2
    rough_map.inputs['From Max'].default_value = 0.8
    rough_map.inputs['To Min'].default_value = max(0.04, roughness - 0.12)
    rough_map.inputs['To Max'].default_value = min(0.98, roughness + 0.12)
    nt.links.new(noise.outputs['Fac'], rough_map.inputs['Value'])
    nt.links.new(rough_map.outputs['Result'], bsdf.inputs['Roughness'])

    if bump_strength > 0.0:
        bump = nt.nodes.new('ShaderNodeBump')
        bump.inputs['Strength'].default_value = bump_strength
        bump.inputs['Distance'].default_value = 0.02
        nt.links.new(noise.outputs['Fac'], bump.inputs['Height'])
        nt.links.new(bump.outputs['Normal'], bsdf.inputs['Normal'])
    else:
        _set_socket(bsdf, 'Roughness', roughness)
    return mat


def _make_radar_screen_mat(name, base_col=(0.04, 0.24, 0.30), ring_col=(0.18, 0.96, 1.0), sweep_mode='radar'):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    bsdf = nt.nodes.new('ShaderNodeBsdfPrincipled')
    _set_socket(bsdf, 'Base Color', (*base_col, 1.0))
    _set_socket(bsdf, 'Roughness', 0.12)
    _set_socket(bsdf, 'Metallic', 0.05)

    tc = nt.nodes.new('ShaderNodeTexCoord')
    sep = nt.nodes.new('ShaderNodeSeparateXYZ')
    nt.links.new(tc.outputs['Generated'], sep.inputs['Vector'])

    if sweep_mode == 'radar':
        # Concentric glowing range circles + crosshairs
        comb = nt.nodes.new('ShaderNodeCombineXYZ')
        sub_x = nt.nodes.new('ShaderNodeMath')
        sub_x.operation = 'SUBTRACT'
        sub_x.inputs[1].default_value = 0.5
        nt.links.new(sep.outputs['X'], sub_x.inputs[0])
        sub_z = nt.nodes.new('ShaderNodeMath')
        sub_z.operation = 'SUBTRACT'
        sub_z.inputs[1].default_value = 0.5
        nt.links.new(sep.outputs['Z'], sub_z.inputs[0])
        nt.links.new(sub_x.outputs['Value'], comb.inputs['X'])
        nt.links.new(sub_z.outputs['Value'], comb.inputs['Y'])

        vlen = nt.nodes.new('ShaderNodeVectorMath')
        vlen.operation = 'LENGTH'
        nt.links.new(comb.outputs['Vector'], vlen.inputs[0])

        mul = nt.nodes.new('ShaderNodeMath')
        mul.operation = 'MULTIPLY'
        mul.inputs[1].default_value = 22.0
        nt.links.new(vlen.outputs['Value'], mul.inputs[0])
        wave = nt.nodes.new('ShaderNodeMath')
        wave.operation = 'SINE'
        nt.links.new(mul.outputs['Value'], wave.inputs[0])
        thresh = nt.nodes.new('ShaderNodeMath')
        thresh.operation = 'GREATER_THAN'
        thresh.inputs[1].default_value = 0.65
        nt.links.new(wave.outputs['Value'], thresh.inputs[0])
        fac_out = thresh.outputs['Value']
    else:
        # Telemetry horizontal trace lines + status bars
        wave = nt.nodes.new('ShaderNodeTexWave')
        wave.wave_type = 'BANDS'
        wave.bands_direction = 'Z'
        wave.inputs['Scale'].default_value = 8.0
        wave.inputs['Distortion'].default_value = 1.4
        nt.links.new(tc.outputs['Generated'], wave.inputs['Vector'])
        thresh = nt.nodes.new('ShaderNodeMath')
        thresh.operation = 'GREATER_THAN'
        thresh.inputs[1].default_value = 0.58
        nt.links.new(wave.outputs['Fac'], thresh.inputs[0])
        fac_out = thresh.outputs['Value']

    mix_e = nt.nodes.new('ShaderNodeMix')
    mix_e.data_type = 'RGBA'
    _in(mix_e, 'A').default_value = (*base_col, 1.0)
    _in(mix_e, 'B').default_value = (*ring_col, 1.0)
    nt.links.new(fac_out, _in(mix_e, 'Factor'))
    nt.links.new(_out(mix_e, 'Result'), _in(bsdf, 'Emission Color', 'Emission'))
    _set_socket(bsdf, 'Emission Strength', 4.5)
    nt.links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])
    return mat


def _bm_add_box(bm, center, size, rot_euler=(0.0, 0.0, 0.0), mat_index=0):
    ret = bmesh.ops.create_cube(bm, size=1.0)
    verts = ret['verts']
    mat = Matrix.Translation(center) @ Euler(rot_euler, 'XYZ').to_matrix().to_4x4() @ Matrix.Diagonal((*size, 1.0))
    bmesh.ops.transform(bm, matrix=mat, verts=verts)
    for f in set(f for v in verts for f in v.link_faces):
        f.material_index = mat_index
    return verts


def _bm_add_cyl(bm, p0, p1, r0, r1=None, segs=12, mat_index=0, cap_ends=True):
    if r1 is None:
        r1 = r0
    v0 = Vector(p0)
    v1 = Vector(p1)
    delta = v1 - v0
    length = delta.length
    if length < 1e-5:
        return []
    mid = (v0 + v1) * 0.5
    quat = delta.normalized().to_track_quat('Z', 'Y')
    mat = Matrix.Translation(mid) @ quat.to_matrix().to_4x4()
    ret = bmesh.ops.create_cone(
        bm,
        cap_ends=cap_ends,
        cap_tris=False,
        segments=segs,
        radius1=r0,
        radius2=r1,
        depth=length,
    )
    verts = ret['verts']
    bmesh.ops.transform(bm, matrix=mat, verts=verts)
    for f in set(f for v in verts for f in v.link_faces):
        f.material_index = mat_index
    return verts


def _bm_add_tapered_shell(bm, fx=1.08, fz=1.58, bx=0.68, bz=1.04, depth=2.25, mat_wall=0, mat_floor=1, mat_ceil=2):
    """Build tapered 1-point perspective room box so an orthographic camera sees all 5 inner faces."""
    f_verts = [
        bm.verts.new((-fx, 0.0, -fz)),
        bm.verts.new((fx, 0.0, -fz)),
        bm.verts.new((fx, 0.0, fz)),
        bm.verts.new((-fx, 0.0, fz)),
    ]
    b_verts = [
        bm.verts.new((-bx, depth, -bz)),
        bm.verts.new((bx, depth, -bz)),
        bm.verts.new((bx, depth, bz)),
        bm.verts.new((-bx, depth, bz)),
    ]
    faces = [
        (b_verts[0], b_verts[1], b_verts[2], b_verts[3], mat_wall),   # back wall
        (f_verts[0], b_verts[0], b_verts[3], f_verts[3], mat_wall),   # left wall
        (b_verts[1], f_verts[1], f_verts[2], b_verts[2], mat_wall),   # right wall
        (f_verts[0], f_verts[1], b_verts[1], b_verts[0], mat_floor),  # floor
        (b_verts[3], b_verts[2], f_verts[2], f_verts[3], mat_ceil),   # ceiling
    ]
    for v0, v1, v2, v3, mi in faces:
        f = bm.faces.new((v0, v1, v2, v3))
        f.material_index = mi


def _commit_bmesh(name, bm, materials, smooth=False):
    mesh = bpy.data.meshes.new(name)
    bm.normal_update()
    bm.to_mesh(mesh)
    bm.free()
    for m in materials:
        mesh.materials.append(m)
    mesh.polygons.foreach_set('use_smooth', [smooth] * len(mesh.polygons))
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def _add_area_light(name, loc, rot_deg, energy, color, size=0.6, size_y=0.35):
    ld = bpy.data.lights.new(name, type='AREA')
    ld.shape = 'RECTANGLE'
    ld.size = size
    ld.size_y = size_y
    ld.energy = energy
    ld.color = color
    obj = bpy.data.objects.new(name, ld)
    obj.location = loc
    obj.rotation_euler = tuple(math.radians(a) for a in rot_deg)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def _add_point_light(name, loc, energy, color, radius=0.06):
    ld = bpy.data.lights.new(name, type='POINT')
    ld.energy = energy
    ld.color = color
    ld.shadow_soft_size = radius
    obj = bpy.data.objects.new(name, ld)
    obj.location = loc
    bpy.context.scene.collection.objects.link(obj)
    return obj


def _setup_room_camera(scene):
    cd = bpy.data.cameras.new('RoomCam')
    cd.type = 'ORTHO'
    cd.sensor_fit = 'VERTICAL'
    cd.ortho_scale = 3.0
    cd.clip_start = 0.05
    cd.clip_end = 15.0
    cam = bpy.data.objects.new('RoomCam', cd)
    cam.location = (0.0, -2.5, 0.0)
    cam.rotation_euler = (math.pi * 0.5, 0.0, 0.0)
    scene.collection.objects.link(cam)
    scene.camera = cam
    return cam


def _build_room_0_harbor_dispatch(scene):
    """(0) Harbor dispatch office: warm ceiling troffer, desk, twin glowing cyan/amber radar displays, slanted venetian blinds."""
    m_wall = _make_pbr_mat('HarborWall', (0.14, 0.22, 0.28), roughness=0.72, noise_scale=10.0)
    m_floor = _make_pbr_mat('HarborFloor', (0.10, 0.11, 0.12), roughness=0.48, noise_scale=18.0)
    m_ceil = _make_pbr_mat('HarborCeil', (0.28, 0.26, 0.24), roughness=0.80, noise_scale=22.0)
    m_desk = _make_pbr_mat('HarborDesk', (0.28, 0.17, 0.10), roughness=0.42, noise_scale=16.0)
    m_metal = _make_pbr_mat('HarborMetal', (0.16, 0.20, 0.23), roughness=0.35, metallic=0.75)
    m_troffer = _make_pbr_mat('HarborTroffer', (1.0, 0.85, 0.62), roughness=0.2, emission=(1.0, 0.78, 0.45), emission_strength=9.0)
    m_radar = _make_radar_screen_mat('HarborRadar', (0.03, 0.20, 0.25), (0.14, 0.94, 1.0), 'radar')
    m_amber = _make_radar_screen_mat('HarborAmber', (0.22, 0.11, 0.02), (1.0, 0.64, 0.16), 'bars')
    m_blinds = _make_pbr_mat('HarborBlinds', (0.48, 0.44, 0.39), roughness=0.36, metallic=0.15)
    mats = [m_wall, m_floor, m_ceil, m_desk, m_metal, m_troffer, m_radar, m_amber, m_blinds]

    bm = bmesh.new()
    _bm_add_tapered_shell(bm, mat_wall=0, mat_floor=1, mat_ceil=2)
    # Recessed ceiling troffer frame + diffuser
    _bm_add_box(bm, (0.0, 1.20, 1.18), (0.95, 0.72, 0.06), mat_index=4)
    _bm_add_box(bm, (0.0, 1.20, 1.15), (0.86, 0.62, 0.04), mat_index=5)
    # Control desk + side return + monitor bezels
    _bm_add_box(bm, (0.0, 1.55, -0.58), (1.28, 0.54, 0.07), mat_index=3)
    _bm_add_box(bm, (-0.54, 1.55, -0.84), (0.10, 0.46, 0.48), mat_index=4)
    _bm_add_box(bm, (0.54, 1.55, -0.84), (0.10, 0.46, 0.48), mat_index=4)
    # Twin radar and telemetry monitors on desk + large wall chart screen
    _bm_add_box(bm, (-0.28, 1.66, -0.34), (0.42, 0.06, 0.30), (0.0, 0.0, 0.12), mat_index=4)
    _bm_add_box(bm, (-0.28, 1.62, -0.34), (0.37, 0.02, 0.25), (0.0, 0.0, 0.12), mat_index=6)
    _bm_add_box(bm, (0.28, 1.66, -0.34), (0.42, 0.06, 0.30), (0.0, 0.0, -0.12), mat_index=4)
    _bm_add_box(bm, (0.28, 1.62, -0.34), (0.37, 0.02, 0.25), (0.0, 0.0, -0.12), mat_index=7)
    _bm_add_box(bm, (0.0, 2.16, 0.18), (0.92, 0.05, 0.56), mat_index=4)
    _bm_add_box(bm, (0.0, 2.13, 0.18), (0.84, 0.02, 0.48), mat_index=6)
    # Operator chair silhouette
    _bm_add_box(bm, (0.04, 1.18, -0.76), (0.34, 0.30, 0.07), mat_index=4)
    _bm_add_box(bm, (0.04, 1.04, -0.46), (0.32, 0.07, 0.52), (-0.08, 0.0, 0.0), mat_index=4)
    # Foreground slanted venetian blinds across upper window edge
    for i in range(9):
        z = 0.62 + i * 0.105
        _bm_add_box(bm, (0.0, 0.20, z), (2.05, 0.08, 0.015), (0.48, 0.0, 0.0), mat_index=8)
    _bm_add_box(bm, (-0.52, 0.20, 1.05), (0.018, 0.02, 0.92), mat_index=4)
    _bm_add_box(bm, (0.52, 0.20, 1.05), (0.018, 0.02, 0.92), mat_index=4)

    _commit_bmesh('HarborDispatch', bm, mats)
    _add_area_light('TrofferLight', (0.0, 1.20, 1.10), (0.0, 0.0, 0.0), 48.0, (1.0, 0.80, 0.50), 0.90, 0.65)
    _add_area_light('DispatchFill', (0.0, 0.35, 0.15), (72.0, 0.0, 0.0), 12.0, (1.0, 0.78, 0.54), 1.3, 0.8)
    _add_point_light('ScreenBounceL', (-0.28, 1.48, -0.30), 5.5, (0.20, 0.92, 1.0), 0.10)
    _add_point_light('ScreenBounceR', (0.28, 1.48, -0.30), 5.2, (1.0, 0.64, 0.18), 0.10)


def _build_room_1_neon_cyber_loft(scene):
    """(1) Neon cyber loft: magenta/cyan accent strips, server racks with blinking LED strips, glass partition."""
    m_wall = _make_pbr_mat('CyberWall', (0.08, 0.09, 0.12), roughness=0.46, metallic=0.25, noise_scale=18.0)
    m_floor = _make_pbr_mat('CyberFloor', (0.05, 0.06, 0.08), roughness=0.18, metallic=0.35, noise_scale=24.0)
    m_rack = _make_pbr_mat('ServerRack', (0.06, 0.07, 0.09), roughness=0.38, metallic=0.82)
    m_cyan = _make_pbr_mat('NeonCyan', (0.2, 0.95, 1.0), roughness=0.1, emission=(0.12, 0.92, 1.0), emission_strength=11.0)
    m_mag = _make_pbr_mat('NeonMag', (1.0, 0.2, 0.78), roughness=0.1, emission=(1.0, 0.18, 0.72), emission_strength=11.0)
    m_amber = _make_pbr_mat('LedAmb', (1.0, 0.7, 0.2), roughness=0.1, emission=(1.0, 0.65, 0.15), emission_strength=7.5)
    m_glass = _make_pbr_mat('GlassPart', (0.55, 0.82, 0.92), roughness=0.14, metallic=0.0, transmission=0.82)
    mats = [m_wall, m_floor, m_wall, m_rack, m_cyan, m_mag, m_amber, m_glass]

    bm = bmesh.new()
    _bm_add_tapered_shell(bm, mat_wall=0, mat_floor=1, mat_ceil=2)
    # Recessed neon ceiling coves & vertical wall light strips
    _bm_add_box(bm, (-0.42, 1.10, 1.16), (0.05, 1.40, 0.04), mat_index=4)
    _bm_add_box(bm, (0.42, 1.10, 1.16), (0.05, 1.40, 0.04), mat_index=5)
    _bm_add_box(bm, (-0.72, 1.65, 0.0), (0.04, 0.04, 1.85), mat_index=5)
    _bm_add_box(bm, (0.72, 1.65, 0.0), (0.04, 0.04, 1.85), mat_index=4)
    # Twin tall server racks on back wall with LED indicator bars
    for rx, x_off in ((-0.36, -0.36), (0.36, 0.36)):
        _bm_add_box(bm, (rx, 1.92, -0.10), (0.46, 0.36, 1.72), mat_index=3)
        for row in range(10):
            lz = -0.78 + row * 0.15
            _bm_add_box(bm, (x_off, 1.73, lz), (0.38, 0.015, 0.03), mat_index=3)
            for bx, mi in ((-0.12, 4), (-0.02, 5), (0.09, 6 if row % 2 == 0 else 4)):
                _bm_add_box(bm, (x_off + bx, 1.72, lz), (0.05, 0.015, 0.016), mat_index=mi)
    # Midground glass partition with dark aluminum frame
    _bm_add_box(bm, (-0.30, 0.92, -0.15), (0.72, 0.025, 1.65), mat_index=7)
    _bm_add_box(bm, (0.06, 0.92, -0.15), (0.04, 0.05, 1.70), mat_index=3)
    _bm_add_box(bm, (-0.30, 0.92, 0.68), (0.74, 0.05, 0.04), mat_index=3)
    _bm_add_box(bm, (-0.30, 0.92, -0.96), (0.74, 0.05, 0.04), mat_index=3)

    _commit_bmesh('CyberLoft', bm, mats)
    _add_area_light('CyberKeyCyan', (0.36, 0.85, 0.95), (15.0, 0.0, 0.0), 18.0, (0.20, 0.90, 1.0), 0.7, 0.8)
    _add_area_light('CyberKeyMag', (-0.38, 1.25, 0.85), (15.0, 0.0, 0.0), 18.0, (1.0, 0.22, 0.78), 0.7, 0.8)


def _build_room_2_citadel_hall(scene):
    """(2) Sandstone citadel vaulted hall: warm arched colonnade, suspended amber lanterns."""
    m_stone = _make_pbr_mat('CitadelStone', (0.46, 0.31, 0.19), roughness=0.84, noise_scale=9.0, bump_strength=0.14)
    m_trim = _make_pbr_mat('CitadelTrim', (0.58, 0.42, 0.26), roughness=0.76, noise_scale=14.0, bump_strength=0.10)
    m_floor = _make_pbr_mat('CitadelPaver', (0.32, 0.23, 0.16), roughness=0.68, noise_scale=12.0, bump_strength=0.08)
    m_brass = _make_pbr_mat('LanternBrass', (0.55, 0.38, 0.16), roughness=0.34, metallic=0.85)
    m_amber = _make_pbr_mat('LanternGlow', (1.0, 0.72, 0.30), roughness=0.15, emission=(1.0, 0.62, 0.22), emission_strength=13.0)
    mats = [m_stone, m_floor, m_trim, m_brass, m_amber]

    bm = bmesh.new()
    _bm_add_tapered_shell(bm, mat_wall=0, mat_floor=1, mat_ceil=2)
    # Recessed arched colonnade ribs & piers along left/right & back wall
    for y_pos, sx, sz in ((0.65, 0.86, 1.25), (1.35, 0.74, 1.06), (2.05, 0.62, 0.90)):
        _bm_add_box(bm, (-sx, y_pos, -0.15 * (1.0 - (y_pos - 0.6) * 0.2)), (0.16, 0.16, sz * 1.45), mat_index=2)
        _bm_add_box(bm, (sx, y_pos, -0.15 * (1.0 - (y_pos - 0.6) * 0.2)), (0.16, 0.16, sz * 1.45), mat_index=2)
        # Overhead segmented vault arch
        segs = 10
        z_spring = sz * 0.38
        arch_r = sx
        for i in range(segs):
            a0 = math.pi * (i / segs)
            a1 = math.pi * ((i + 1) / segs)
            p0 = (math.cos(a0) * arch_r, y_pos, z_spring + math.sin(a0) * (sz * 0.56))
            p1 = (math.cos(a1) * arch_r, y_pos, z_spring + math.sin(a1) * (sz * 0.56))
            _bm_add_cyl(bm, p0, p1, 0.085, 0.085, segs=8, mat_index=2)
    # Back wall pointed/rounded central niche
    _bm_add_box(bm, (0.0, 2.15, -0.25), (0.64, 0.08, 1.15), mat_index=1)
    # Two suspended amber brass lanterns
    for lx, ly, lz in ((-0.30, 0.95, 0.42), (0.30, 1.48, 0.30)):
        _bm_add_cyl(bm, (lx, ly, lz + 0.18), (lx, ly, 1.12), 0.012, 0.012, segs=6, mat_index=3)
        _bm_add_cyl(bm, (lx, ly, lz + 0.14), (lx, ly, lz + 0.20), 0.09, 0.03, segs=6, mat_index=3)
        _bm_add_cyl(bm, (lx, ly, lz - 0.10), (lx, ly, lz + 0.14), 0.072, 0.072, segs=6, mat_index=4)
        _bm_add_cyl(bm, (lx, ly, lz - 0.15), (lx, ly, lz - 0.10), 0.03, 0.085, segs=6, mat_index=3)

    _commit_bmesh('CitadelHall', bm, mats)
    _add_point_light('LanternL', (-0.30, 0.95, 0.42), 34.0, (1.0, 0.68, 0.30), 0.10)
    _add_point_light('LanternR', (0.30, 1.48, 0.30), 28.0, (1.0, 0.64, 0.26), 0.10)
    _add_point_light('HearthFloorBounce', (0.0, 1.35, -0.58), 18.0, (1.0, 0.66, 0.32), 0.24)
    _add_area_light('CitadelFill', (0.0, 0.15, 0.4), (75.0, 0.0, 0.0), 14.0, (0.95, 0.78, 0.58), 1.4, 1.0)


def _build_room_3_polar_lab(scene):
    """(3) Polar research lab: ice-blue ceiling panel, instrument consoles, frosted glass locker."""
    m_wall = _make_pbr_mat('LabWall', (0.62, 0.72, 0.78), roughness=0.45, noise_scale=12.0)
    m_floor = _make_pbr_mat('LabFloor', (0.18, 0.26, 0.32), roughness=0.36, metallic=0.10)
    m_ceil = _make_pbr_mat('LabCeil', (0.50, 0.60, 0.68), roughness=0.52)
    m_panel = _make_pbr_mat('LabCeilPanel', (0.68, 0.93, 1.0), roughness=0.1, emission=(0.56, 0.88, 1.0), emission_strength=7.5)
    m_console = _make_pbr_mat('LabConsole', (0.28, 0.35, 0.40), roughness=0.38, metallic=0.62)
    m_screen = _make_radar_screen_mat('LabScreen', (0.05, 0.22, 0.30), (0.36, 0.92, 1.0), 'bars')
    m_frost = _make_pbr_mat('FrostedGlass', (0.62, 0.86, 0.95), roughness=0.38, transmission=0.78)
    m_steel = _make_pbr_mat('LabSteel', (0.64, 0.70, 0.74), roughness=0.25, metallic=0.88)
    mats = [m_wall, m_floor, m_ceil, m_panel, m_console, m_screen, m_frost, m_steel]

    bm = bmesh.new()
    _bm_add_tapered_shell(bm, mat_wall=0, mat_floor=1, mat_ceil=2)
    # Ice-blue backlit ceiling light panel
    _bm_add_box(bm, (0.0, 1.18, 1.18), (1.06, 0.98, 0.04), mat_index=3)
    # Instrument consoles along left and back wall
    _bm_add_box(bm, (-0.28, 1.75, -0.58), (0.86, 0.48, 0.72), mat_index=4)
    _bm_add_box(bm, (-0.36, 1.68, -0.04), (0.56, 0.26, 0.38), (0.14, 0.0, 0.0), mat_index=4)
    _bm_add_box(bm, (-0.36, 1.54, -0.02), (0.48, 0.02, 0.28), (0.14, 0.0, 0.0), mat_index=5)
    # Vertical cryo sample cylinders on bench
    for cx in (0.02, 0.12):
        _bm_add_cyl(bm, (cx, 1.62, -0.22), (cx, 1.62, 0.12), 0.036, 0.036, segs=10, mat_index=6)
        _bm_add_cyl(bm, (cx, 1.62, 0.12), (cx, 1.62, 0.16), 0.042, 0.042, segs=10, mat_index=7)
    # Frosted glass specimen locker on right side
    _bm_add_box(bm, (0.46, 1.56, -0.14), (0.44, 0.40, 1.56), mat_index=7)
    _bm_add_box(bm, (0.46, 1.36, -0.14), (0.36, 0.03, 1.40), mat_index=6)
    for sz in (-0.42, -0.02, 0.36):
        _bm_add_box(bm, (0.46, 1.56, sz), (0.38, 0.34, 0.025), mat_index=7)

    _commit_bmesh('PolarLab', bm, mats)
    _add_area_light('LabCeilingLight', (0.0, 1.18, 1.10), (0.0, 0.0, 0.0), 32.0, (0.68, 0.90, 1.0), 0.96, 0.85)
    _add_point_light('LockerGlow', (0.46, 1.56, 0.12), 5.0, (0.42, 0.88, 1.0), 0.10)


def _build_room_4_turbine_plant(scene):
    """(4) Turbine industrial plant: catwalk grating, amber hazard beacon, pipe manifold."""
    m_wall = _make_pbr_mat('PlantWall', (0.16, 0.20, 0.23), roughness=0.58, metallic=0.45, noise_scale=14.0, bump_strength=0.10)
    m_floor = _make_pbr_mat('PlantFloor', (0.12, 0.14, 0.15), roughness=0.65, metallic=0.35)
    m_pipe = _make_pbr_mat('PlantPipe', (0.38, 0.44, 0.48), roughness=0.28, metallic=0.88)
    m_yellow = _make_pbr_mat('HazardYellow', (0.86, 0.62, 0.12), roughness=0.38, metallic=0.25)
    m_grate = _make_pbr_mat('CatwalkGrate', (0.20, 0.23, 0.26), roughness=0.42, metallic=0.85)
    m_beacon = _make_pbr_mat('HazardBeacon', (1.0, 0.50, 0.10), roughness=0.12, emission=(1.0, 0.46, 0.08), emission_strength=14.0)
    m_lamp = _make_pbr_mat('PlantLamp', (1.0, 0.88, 0.70), roughness=0.2, emission=(1.0, 0.80, 0.54), emission_strength=8.0)
    mats = [m_wall, m_floor, m_wall, m_pipe, m_yellow, m_grate, m_beacon, m_lamp]

    bm = bmesh.new()
    _bm_add_tapered_shell(bm, mat_wall=0, mat_floor=1, mat_ceil=2)
    # Overhead & back-wall pipe manifold with flanges and turbine cylinder
    _bm_add_cyl(bm, (-0.30, 1.85, -0.95), (-0.30, 1.85, 0.55), 0.26, 0.26, segs=16, mat_index=3)
    for fz in (-0.6, -0.1, 0.4):
        _bm_add_cyl(bm, (-0.30, 1.85, fz - 0.03), (-0.30, 1.85, fz + 0.03), 0.30, 0.30, segs=16, mat_index=4)
    for pz in (0.62, 0.86):
        _bm_add_cyl(bm, (-0.80, 1.72, pz), (0.80, 1.72, pz), 0.065, 0.065, segs=10, mat_index=3)
    _bm_add_cyl(bm, (0.36, 1.72, -0.95), (0.36, 1.72, 0.86), 0.075, 0.075, segs=10, mat_index=3)
    _bm_add_cyl(bm, (0.36, 1.58, 0.15), (0.36, 1.66, 0.15), 0.12, 0.12, segs=12, mat_index=4)
    # Catwalk deck with open grating bars and safety-yellow handrail
    _bm_add_box(bm, (0.0, 1.08, -0.40), (1.72, 0.42, 0.05), mat_index=4)
    for gx in range(-7, 8):
        _bm_add_box(bm, (gx * 0.11, 1.08, -0.36), (0.03, 0.38, 0.02), mat_index=5)
    for px in (-0.68, 0.0, 0.68):
        _bm_add_cyl(bm, (px, 0.89, -0.38), (px, 0.89, 0.14), 0.022, 0.022, segs=8, mat_index=4)
    _bm_add_cyl(bm, (-0.75, 0.89, 0.14), (0.75, 0.89, 0.14), 0.026, 0.026, segs=8, mat_index=4)
    _bm_add_cyl(bm, (-0.75, 0.89, -0.12), (0.75, 0.89, -0.12), 0.018, 0.018, segs=8, mat_index=4)
    # Amber hazard beacon on right stanchion + overhead worklamp
    _bm_add_cyl(bm, (0.58, 1.28, 0.36), (0.58, 1.28, 0.50), 0.065, 0.055, segs=12, mat_index=6)
    _bm_add_box(bm, (-0.18, 1.15, 1.16), (0.52, 0.22, 0.05), mat_index=7)

    _commit_bmesh('TurbinePlant', bm, mats)
    _add_point_light('BeaconLight', (0.58, 1.28, 0.44), 34.0, (1.0, 0.52, 0.14), 0.10)
    _add_area_light('PlantWorkLight', (-0.18, 1.15, 1.10), (0.0, 0.0, 0.0), 34.0, (1.0, 0.82, 0.56), 0.65, 0.35)
    _add_point_light('CatwalkUnderGlow', (-0.10, 1.05, -0.52), 16.0, (0.95, 0.66, 0.34), 0.22)
    _add_area_light('PlantFill', (0.0, 0.25, 0.10), (75.0, 0.0, 0.0), 10.0, (0.62, 0.76, 0.88), 1.3, 0.9)


def _build_room_5_stairwell_ready(scene):
    """(5) Emergency stairwell / helipad ready room: warm amber doorway light, concrete steps, pipe railing."""
    m_wall = _make_pbr_mat('StairWall', (0.34, 0.37, 0.39), roughness=0.82, noise_scale=14.0, bump_strength=0.10)
    m_dado = _make_pbr_mat('StairDado', (0.20, 0.24, 0.27), roughness=0.72, noise_scale=14.0)
    m_step = _make_pbr_mat('ConcreteStep', (0.26, 0.28, 0.30), roughness=0.88, noise_scale=18.0, bump_strength=0.12)
    m_rail = _make_pbr_mat('PipeRail', (0.82, 0.62, 0.16), roughness=0.32, metallic=0.65)
    m_door = _make_pbr_mat('DoorSteel', (0.24, 0.18, 0.14), roughness=0.45, metallic=0.40)
    m_amber = _make_pbr_mat('DoorAmber', (1.0, 0.72, 0.34), roughness=0.12, emission=(1.0, 0.66, 0.26), emission_strength=11.0)
    m_exit = _make_pbr_mat('ExitGreen', (0.22, 0.96, 0.52), roughness=0.12, emission=(0.18, 0.95, 0.48), emission_strength=7.0)
    mats = [m_wall, m_dado, m_wall, m_step, m_rail, m_door, m_amber, m_exit]

    bm = bmesh.new()
    _bm_add_tapered_shell(bm, mat_wall=0, mat_floor=1, mat_ceil=2)
    # Painted safety dado stripe along side walls
    _bm_add_box(bm, (-0.82, 1.15, -0.35), (0.04, 1.85, 0.08), (0.0, 0.0, 0.16), mat_index=4)
    _bm_add_box(bm, (0.82, 1.15, -0.35), (0.04, 1.85, 0.08), (0.0, 0.0, -0.16), mat_index=4)
    # Concrete stair flight rising up to a back landing
    for i in range(6):
        sx = -0.52 + i * 0.18
        sy = 0.85 + i * 0.19
        sz = -0.88 + i * 0.16
        _bm_add_box(bm, (sx, sy, sz), (0.44, 0.24, 0.18), mat_index=3)
        _bm_add_box(bm, (sx, sy - 0.10, sz + 0.09), (0.44, 0.04, 0.015), mat_index=4)
    # Upper landing platform
    _bm_add_box(bm, (0.34, 1.92, -0.08), (0.76, 0.54, 0.18), mat_index=3)
    # Steel pipe handrail ascending beside steps
    _bm_add_cyl(bm, (-0.58, 0.78, -0.80), (-0.58, 0.78, -0.22), 0.025, 0.025, segs=8, mat_index=4)
    _bm_add_cyl(bm, (0.02, 1.42, -0.25), (0.02, 1.42, 0.34), 0.025, 0.025, segs=8, mat_index=4)
    _bm_add_cyl(bm, (-0.60, 0.76, -0.22), (0.46, 1.76, 0.54), 0.032, 0.032, segs=8, mat_index=4)
    _bm_add_cyl(bm, (-0.60, 0.76, -0.45), (0.46, 1.76, 0.31), 0.020, 0.020, segs=8, mat_index=4)
    # Back landing doorway with warm amber bulkhead lamp + green exit sign
    _bm_add_box(bm, (0.28, 2.14, 0.42), (0.48, 0.06, 0.86), mat_index=5)
    _bm_add_box(bm, (0.28, 2.10, 0.42), (0.40, 0.02, 0.78), mat_index=5)
    _bm_add_box(bm, (0.28, 2.08, 0.90), (0.28, 0.07, 0.09), mat_index=6)
    _bm_add_box(bm, (-0.34, 2.10, 0.78), (0.26, 0.05, 0.10), mat_index=7)

    _commit_bmesh('StairwellReady', bm, mats)
    _add_point_light('DoorAmberLight', (0.28, 1.92, 0.82), 38.0, (1.0, 0.68, 0.30), 0.12)
    _add_point_light('StepRiserBounce', (-0.22, 1.05, -0.42), 14.0, (1.0, 0.72, 0.40), 0.22)
    _add_area_light('StairCoolBounce', (-0.3, 0.4, 0.8), (55.0, 0.0, 0.0), 14.0, (0.68, 0.80, 0.92), 1.0, 0.7)


ROOM_BUILDERS = (
    (0, 0, 'harbor_dispatch', _build_room_0_harbor_dispatch),
    (1, 0, 'neon_cyber_loft', _build_room_1_neon_cyber_loft),
    (2, 0, 'citadel_vault_hall', _build_room_2_citadel_hall),
    (0, 1, 'polar_research_lab', _build_room_3_polar_lab),
    (1, 1, 'turbine_plant', _build_room_4_turbine_plant),
    (2, 1, 'stairwell_ready_room', _build_room_5_stairwell_ready),
)


def bake_interiors_grid(out_dir, samples=32):
    out_path = Path(out_dir) / 'textures' / 'atlas' / 'interiors-grid.webp'
    atlas = np.zeros((INTERIOR_SIZE, INTERIOR_SIZE, 3), dtype=np.float32)

    with tempfile.TemporaryDirectory(prefix='nc_rooms_') as tmp_dir:
        scene = bpy.context.scene
        for col, row, name, builder in ROOM_BUILDERS:
            _clear_scene(scene)
            _setup_cycles(scene, samples=samples, denoiser='OPTIX')
            _set_view_management(scene, view_transform='AgX', exposure=0.45)
            _new_world(scene, color=(0.028, 0.032, 0.042), strength=0.42)
            _setup_room_camera(scene)
            builder(scene)

            x0, x1 = INTERIOR_COL_EDGES[col], INTERIOR_COL_EDGES[col + 1]
            y0, y1 = INTERIOR_ROW_EDGES[row], INTERIOR_ROW_EDGES[row + 1]
            cell_w = x1 - x0
            cell_h = y1 - y0
            rendered = _render_to_topdown(
                scene,
                cell_w,
                cell_h,
                tmp_dir,
                tag=f'room_{col}_{row}_{name}',
                fmt='PNG',
                color_depth='16',
                color_mode='RGB',
                transparent=False,
            )
            atlas[y0:y1, x0:x1, :] = rendered[..., :3]
            print(f'[B4] Rendered room ({col},{row}) {name}: {cell_w}x{cell_h}')

        _clear_scene(scene)
        _save_webp_from_topdown(atlas, out_path, scene, quality=84, color_mode='RGB')
    print(f'[B4] Saved {out_path} ({out_path.stat().st_size} bytes)')
    return out_path


# ---------------------------------------------------------------------------
# Part B: Geometry Nodes Botanical Cards (Albedo, Normal, ORM)
# ---------------------------------------------------------------------------

def _create_botanical_shader_materials(kind):
    """Create bark and foliage materials that can toggle cleanly between Albedo, Normal, and ORM passes."""
    bark_mat = bpy.data.materials.new(f'Bark_{kind}')
    bark_mat.use_nodes = True
    leaf_mat = bpy.data.materials.new(f'Foliage_{kind}')
    leaf_mat.use_nodes = True
    return bark_mat, leaf_mat


def _configure_botanical_materials_pass(kind, bark_mat, leaf_mat, pass_mode):
    """Configure bark and leaf material node trees for 'albedo', 'normal', or 'orm' pass."""
    palettes = {
        'pine': {
            'bark': (0.38, 0.28, 0.22),
            'leaf_dark': (0.34, 0.60, 0.40),
            'leaf_light': (0.56, 0.86, 0.62),
            'tip_accent': (0.76, 0.98, 0.78),
            'roughness': 0.72,
            'translucency': 0.84,
            'frost': 0.0,
        },
        'broadleaf': {
            'bark': (0.40, 0.30, 0.23),
            'leaf_dark': (0.36, 0.62, 0.36),
            'leaf_light': (0.60, 0.90, 0.56),
            'tip_accent': (0.80, 1.00, 0.72),
            'roughness': 0.66,
            'translucency': 0.90,
            'frost': 0.0,
        },
        'cypress': {
            'bark': (0.42, 0.32, 0.24),
            'leaf_dark': (0.38, 0.58, 0.34),
            'leaf_light': (0.62, 0.86, 0.54),
            'tip_accent': (0.78, 0.94, 0.68),
            'roughness': 0.76,
            'translucency': 0.78,
            'frost': 0.0,
        },
        'spruce': {
            'bark': (0.36, 0.29, 0.26),
            'leaf_dark': (0.36, 0.56, 0.52),
            'leaf_light': (0.58, 0.82, 0.76),
            'tip_accent': (0.90, 0.97, 1.00),
            'roughness': 0.68,
            'translucency': 0.80,
            'frost': 0.55,
        },
    }
    cfg = palettes[kind]

    for is_leaf, mat in ((False, bark_mat), (True, leaf_mat)):
        nt = mat.node_tree
        nt.nodes.clear()
        out = nt.nodes.new('ShaderNodeOutputMaterial')

        if pass_mode == 'normal':
            # Output camera-space normal (N_cam * 0.5 + 0.5) as emission for exact tangent normal map
            geom = nt.nodes.new('ShaderNodeNewGeometry')
            neg = nt.nodes.new('ShaderNodeVectorMath')
            neg.operation = 'SCALE'
            neg.inputs['Scale'].default_value = -1.0
            nt.links.new(geom.outputs['Normal'], neg.inputs[0])

            flip_n = nt.nodes.new('ShaderNodeMix')
            flip_n.data_type = 'VECTOR'
            nt.links.new(geom.outputs['Backfacing'], _in(flip_n, 'Factor'))
            nt.links.new(geom.outputs['Normal'], _in(flip_n, 'A'))
            nt.links.new(neg.outputs['Vector'], _in(flip_n, 'B'))

            vtrans = nt.nodes.new('ShaderNodeVectorTransform')
            vtrans.vector_type = 'NORMAL'
            vtrans.convert_from = 'WORLD'
            vtrans.convert_to = 'CAMERA'
            nt.links.new(_out(flip_n, 'Result'), vtrans.inputs['Vector'])

            # Clamp camera-facing Z slightly positive and normalize so normals face out of card
            sep = nt.nodes.new('ShaderNodeSeparateXYZ')
            nt.links.new(vtrans.outputs['Vector'], sep.inputs['Vector'])
            clamp_z = nt.nodes.new('ShaderNodeMath')
            clamp_z.operation = 'MAXIMUM'
            clamp_z.inputs[1].default_value = 0.08
            nt.links.new(sep.outputs['Z'], clamp_z.inputs[0])
            comb = nt.nodes.new('ShaderNodeCombineXYZ')
            nt.links.new(sep.outputs['X'], comb.inputs['X'])
            nt.links.new(sep.outputs['Y'], comb.inputs['Y'])
            nt.links.new(clamp_z.outputs['Value'], comb.inputs['Z'])

            norm = nt.nodes.new('ShaderNodeVectorMath')
            norm.operation = 'NORMALIZE'
            nt.links.new(comb.outputs['Vector'], norm.inputs[0])

            scale = nt.nodes.new('ShaderNodeVectorMath')
            scale.operation = 'SCALE'
            scale.inputs['Scale'].default_value = 0.5
            nt.links.new(norm.outputs['Vector'], scale.inputs[0])

            bias = nt.nodes.new('ShaderNodeVectorMath')
            bias.operation = 'ADD'
            bias.inputs[1].default_value = (0.5, 0.5, 0.5)
            nt.links.new(scale.outputs['Vector'], bias.inputs[0])

            emit = nt.nodes.new('ShaderNodeEmission')
            emit.inputs['Strength'].default_value = 1.0
            nt.links.new(bias.outputs['Vector'], emit.inputs['Color'])
            nt.links.new(emit.outputs['Emission'], out.inputs['Surface'])
            continue

        if pass_mode == 'orm':
            # Pack R = Cycles AO, G = Roughness, B = Translucency/Subsurface mask
            ao = nt.nodes.new('ShaderNodeAmbientOcclusion')
            ao.samples = 16
            ao.only_local = False
            ao.inputs['Distance'].default_value = 0.35

            obj_info = nt.nodes.new('ShaderNodeObjectInfo')
            if is_leaf:
                rough_map = nt.nodes.new('ShaderNodeMapRange')
                rough_map.inputs['To Min'].default_value = max(0.28, cfg['roughness'] - 0.14)
                rough_map.inputs['To Max'].default_value = min(0.88, cfg['roughness'] + 0.10)
                nt.links.new(obj_info.outputs['Random'], rough_map.inputs['Value'])
                rough_sock = rough_map.outputs['Result']

                tip_attr = nt.nodes.new('ShaderNodeAttribute')
                tip_attr.attribute_name = 'TipGrad'
                trans_map = nt.nodes.new('ShaderNodeMapRange')
                trans_map.inputs['To Min'].default_value = max(0.42, cfg['translucency'] - 0.24)
                trans_map.inputs['To Max'].default_value = min(0.98, cfg['translucency'] + 0.10)
                nt.links.new(tip_attr.outputs['Fac'], trans_map.inputs['Value'])
                trans_sock = trans_map.outputs['Result']
            else:
                rough_val = nt.nodes.new('ShaderNodeValue')
                rough_val.outputs['Value'].default_value = 0.90
                rough_sock = rough_val.outputs['Value']
                trans_val = nt.nodes.new('ShaderNodeValue')
                trans_val.outputs['Value'].default_value = 0.04
                trans_sock = trans_val.outputs['Value']

            comb = nt.nodes.new('ShaderNodeCombineColor')
            comb.mode = 'RGB'
            nt.links.new(ao.outputs['AO'], comb.inputs['Red'])
            nt.links.new(rough_sock, comb.inputs['Green'])
            nt.links.new(trans_sock, comb.inputs['Blue'])

            emit = nt.nodes.new('ShaderNodeEmission')
            emit.inputs['Strength'].default_value = 1.0
            nt.links.new(comb.outputs['Color'], emit.inputs['Color'])
            nt.links.new(emit.outputs['Emission'], out.inputs['Surface'])
            continue

        # Albedo beauty pass
        bsdf = nt.nodes.new('ShaderNodeBsdfPrincipled')
        nt.links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])
        tc = nt.nodes.new('ShaderNodeTexCoord')
        noise = nt.nodes.new('ShaderNodeTexNoise')
        noise.inputs['Scale'].default_value = 28.0 if not is_leaf else 16.0
        noise.inputs['Detail'].default_value = 6.0
        nt.links.new(tc.outputs['Object'], noise.inputs['Vector'])

        if not is_leaf:
            mix_b = nt.nodes.new('ShaderNodeMix')
            mix_b.data_type = 'RGBA'
            dark_b = tuple(c * 0.72 for c in cfg['bark'])
            light_b = tuple(min(1.0, c * 1.25) for c in cfg['bark'])
            _in(mix_b, 'A').default_value = (*dark_b, 1.0)
            _in(mix_b, 'B').default_value = (*light_b, 1.0)
            nt.links.new(noise.outputs['Fac'], _in(mix_b, 'Factor'))
            nt.links.new(_out(mix_b, 'Result'), bsdf.inputs['Base Color'])
            _set_socket(bsdf, 'Roughness', 0.90)
            bump = nt.nodes.new('ShaderNodeBump')
            bump.inputs['Strength'].default_value = 0.22
            bump.inputs['Distance'].default_value = 0.015
            nt.links.new(noise.outputs['Fac'], bump.inputs['Height'])
            nt.links.new(bump.outputs['Normal'], bsdf.inputs['Normal'])
        else:
            obj_info = nt.nodes.new('ShaderNodeObjectInfo')
            tip_attr = nt.nodes.new('ShaderNodeAttribute')
            tip_attr.attribute_name = 'TipGrad'

            mix_base = nt.nodes.new('ShaderNodeMix')
            mix_base.data_type = 'RGBA'
            _in(mix_base, 'A').default_value = (*cfg['leaf_dark'], 1.0)
            _in(mix_base, 'B').default_value = (*cfg['leaf_light'], 1.0)
            nt.links.new(obj_info.outputs['Random'], _in(mix_base, 'Factor'))

            mix_tip = nt.nodes.new('ShaderNodeMix')
            mix_tip.data_type = 'RGBA'
            _in(mix_tip, 'A').default_value = (*cfg['leaf_light'], 1.0)
            _in(mix_tip, 'B').default_value = (*cfg['tip_accent'], 1.0)
            nt.links.new(_out(mix_base, 'Result'), _in(mix_tip, 'A'))

            if cfg['frost'] > 0.0:
                geom = nt.nodes.new('ShaderNodeNewGeometry')
                sep_n = nt.nodes.new('ShaderNodeSeparateXYZ')
                nt.links.new(geom.outputs['Normal'], sep_n.inputs['Vector'])
                frost_map = nt.nodes.new('ShaderNodeMapRange')
                frost_map.inputs['From Min'].default_value = 0.15
                frost_map.inputs['From Max'].default_value = 0.85
                frost_map.inputs['To Min'].default_value = 0.0
                frost_map.inputs['To Max'].default_value = cfg['frost']
                nt.links.new(sep_n.outputs['Z'], frost_map.inputs['Value'])
                mul_t = nt.nodes.new('ShaderNodeMath')
                mul_t.operation = 'MULTIPLY'
                nt.links.new(tip_attr.outputs['Fac'], mul_t.inputs[0])
                nt.links.new(frost_map.outputs['Result'], mul_t.inputs[1])
                nt.links.new(mul_t.outputs['Value'], _in(mix_tip, 'Factor'))
            else:
                mul_t = nt.nodes.new('ShaderNodeMath')
                mul_t.operation = 'MULTIPLY'
                mul_t.inputs[1].default_value = 0.72
                nt.links.new(tip_attr.outputs['Fac'], mul_t.inputs[0])
                nt.links.new(mul_t.outputs['Value'], _in(mix_tip, 'Factor'))

            nt.links.new(_out(mix_tip, 'Result'), bsdf.inputs['Base Color'])
            _set_socket(bsdf, 'Roughness', cfg['roughness'])
            _set_socket(bsdf, 'Subsurface Weight', 0.22)
            _set_socket(bsdf, 'Specular IOR Level', 0.45)


def _create_sprig_prototype_collection(kind, leaf_mat, seed):
    """Build 3 sculpted 3D foliage sprig meshes (needles, folded leaves, cypress scales) for Geometry Nodes instancing."""
    rng = random.Random(seed)
    col = bpy.data.collections.new(f'Sprigs_{kind}')
    bpy.context.scene.collection.children.link(col)

    for variant in range(3):
        bm = bmesh.new()
        tip_vals = []

        if kind in ('pine', 'spruce'):
            # Conifer whorl: 18-24 slender 3D prism needles radiating outward from a shoot core
            count = 20 if kind == 'pine' else 24
            shoot_len = 0.14 if kind == 'pine' else 0.15
            for i in range(count):
                t = (i + 0.5) / count
                z_base = t * shoot_len
                ang = i * 2.399963 + variant * 0.8 + rng.uniform(-0.15, 0.15)
                cone_pitch = (0.58 if kind == 'pine' else 0.78) + rng.uniform(-0.12, 0.12)
                if kind == 'spruce':
                    # Drooping/flattening needle comb bias
                    ang_flat = math.sin(ang) * 0.55
                    dir_v = Vector((math.cos(ang), ang_flat, math.cos(cone_pitch) * 0.85)).normalized()
                else:
                    dir_v = Vector((math.cos(ang) * math.sin(cone_pitch), math.sin(ang) * math.sin(cone_pitch), math.cos(cone_pitch))).normalized()
                n_len = (0.11 if kind == 'pine' else 0.085) * (1.08 - t * 0.25) * rng.uniform(0.85, 1.15)
                n_w = 0.011 if kind == 'pine' else 0.013

                p0 = Vector((0.0, 0.0, z_base))
                p_mid = p0 + dir_v * (n_len * 0.52)
                p_tip = p0 + dir_v * n_len
                side = dir_v.cross(Vector((0.0, 0.0, 1.0)))
                if side.length < 1e-4:
                    side = Vector((1.0, 0.0, 0.0))
                side.normalize()
                up_n = side.cross(dir_v).normalized()

                v_b0 = bm.verts.new(p0 - side * n_w)
                v_b1 = bm.verts.new(p0 + side * n_w)
                v_b2 = bm.verts.new(p0 + up_n * (n_w * 0.7))
                v_m0 = bm.verts.new(p_mid - side * (n_w * 0.75))
                v_m1 = bm.verts.new(p_mid + side * (n_w * 0.75))
                v_m2 = bm.verts.new(p_mid + up_n * (n_w * 0.55))
                v_t = bm.verts.new(p_tip)

                for v in (v_b0, v_b1, v_b2):
                    tip_vals.append((v, 0.15))
                for v in (v_m0, v_m1, v_m2):
                    tip_vals.append((v, 0.60))
                tip_vals.append((v_t, 1.0))

                for a, b, c, d in ((v_b0, v_b1, v_m1, v_m0), (v_b1, v_b2, v_m2, v_m1), (v_b2, v_b0, v_m0, v_m2)):
                    bm.faces.new((a, b, c, d))
                for a, b in ((v_m0, v_m1), (v_m1, v_m2), (v_m2, v_m0)):
                    bm.faces.new((a, b, v_t))

        elif kind == 'broadleaf':
            # Lush cluster of 6 folded, cambered ovate leaf blades on short petioles
            for i in range(6):
                t = i / 5.0
                yaw = i * 2.15 + variant * 0.7
                pitch = 0.55 + t * 0.45 + rng.uniform(-0.15, 0.15)
                roll = rng.uniform(-0.45, 0.45)
                rot = Euler((pitch, roll, yaw), 'XYZ').to_matrix()
                origin = Vector((0.0, 0.0, t * 0.11))
                leaf_l = 0.14 * (1.0 - t * 0.22) * rng.uniform(0.88, 1.12)
                leaf_w = leaf_l * 0.54

                rows = (
                    (0.0, 0.0, 0.0, 0.05),
                    (0.28, leaf_w * 0.85, 0.014, 0.35),
                    (0.65, leaf_w * 0.95, 0.018, 0.72),
                    (1.0, 0.0, -0.012, 1.0),
                )
                v_left, v_mid, v_right = [], [], []
                for frac, hw, camber, tv in rows:
                    y_pos = frac * leaf_l
                    if hw <= 1e-4:
                        vm = bm.verts.new(origin + rot @ Vector((0.0, 0.0, y_pos)))
                        tip_vals.append((vm, tv))
                        v_left.append(vm)
                        v_mid.append(vm)
                        v_right.append(vm)
                    else:
                        vl = bm.verts.new(origin + rot @ Vector((-hw, camber + 0.008, y_pos)))
                        vm = bm.verts.new(origin + rot @ Vector((0.0, camber - 0.008, y_pos)))
                        vr = bm.verts.new(origin + rot @ Vector((hw, camber + 0.008, y_pos)))
                        tip_vals.append((vl, tv))
                        tip_vals.append((vm, tv * 0.85))
                        tip_vals.append((vr, tv))
                        v_left.append(vl)
                        v_mid.append(vm)
                        v_right.append(vr)
                bm.faces.new((v_mid[0], v_right[1], v_mid[1]))
                bm.faces.new((v_mid[0], v_mid[1], v_left[1]))
                bm.faces.new((v_mid[1], v_right[1], v_right[2], v_mid[2]))
                bm.faces.new((v_left[1], v_mid[1], v_mid[2], v_left[2]))
                bm.faces.new((v_mid[2], v_right[2], v_mid[3]))
                bm.faces.new((v_left[2], v_mid[2], v_mid[3]))

        else:
            # Cypress: tight upright scale-leaf plume tuft
            for i in range(8):
                t = i / 7.0
                yaw = i * 2.4 + variant * 0.9
                rot = Euler((0.28 + rng.uniform(-0.08, 0.08), rng.uniform(-0.2, 0.2), yaw), 'XYZ').to_matrix()
                origin = Vector((0.0, 0.0, t * 0.14))
                frond_l = 0.095 * (1.0 - t * 0.20)
                frond_w = 0.026
                vb = bm.verts.new(origin)
                vl = bm.verts.new(origin + rot @ Vector((-frond_w, 0.008, frond_l * 0.55)))
                vr = bm.verts.new(origin + rot @ Vector((frond_w, 0.008, frond_l * 0.55)))
                vm = bm.verts.new(origin + rot @ Vector((0.0, -0.006, frond_l * 0.50)))
                vt = bm.verts.new(origin + rot @ Vector((0.0, 0.004, frond_l)))
                tip_vals.extend([(vb, 0.1), (vl, 0.6), (vr, 0.6), (vm, 0.5), (vt, 1.0)])
                bm.faces.new((vb, vr, vm))
                bm.faces.new((vb, vm, vl))
                bm.faces.new((vm, vr, vt))
                bm.faces.new((vl, vm, vt))

        bm.verts.ensure_lookup_table()
        bm.verts.index_update()
        mesh = bpy.data.meshes.new(f'Sprig_{kind}_{variant}')
        bm.normal_update()
        bm.to_mesh(mesh)

        # Store TipGrad color/float attribute so leaf/needle tips shade cleanly
        attr = mesh.attributes.new(name='TipGrad', type='FLOAT', domain='POINT')
        tip_arr = [0.5] * len(mesh.vertices)
        for v, val in tip_vals:
            if v.index < len(tip_arr):
                tip_arr[v.index] = val
        attr.data.foreach_set('value', tip_arr)
        bm.free()

        mesh.materials.append(leaf_mat)
        mesh.polygons.foreach_set('use_smooth', [True] * len(mesh.polygons))
        obj = bpy.data.objects.new(f'Sprig_{kind}_{variant}', mesh)
        col.objects.link(obj)
        obj.hide_render = True
        obj.hide_viewport = True

    return col


def _build_botanical_trees(kind, bark_mat, leaf_mat, sprig_col, seed):
    """Build exact-radius tapered bark mesh in bmesh + Geometry Nodes 3D foliage sprig scatter."""
    rng = random.Random(seed)
    bark_bm = bmesh.new()
    fol_bm = bmesh.new()
    v_fol = {}

    def add_bark_segment(p0, p1, r0, r1, sides=6):
        d = p1 - p0
        length = d.length
        if length < 1e-4:
            return
        mid = (p0 + p1) * 0.5
        quat = d.normalized().to_track_quat('Z', 'Y')
        xform = Matrix.Translation(mid) @ quat.to_matrix().to_4x4()
        ret = bmesh.ops.create_cone(
            bark_bm,
            cap_ends=True,
            cap_tris=False,
            segments=sides,
            radius1=float(r0),
            radius2=float(r1),
            depth=length,
        )
        bmesh.ops.transform(bark_bm, matrix=xform, verts=ret['verts'])

    def add_chain(pts, r0, r1, fol_start=0.0):
        prev = None
        n = len(pts) - 1
        for i, p in enumerate(pts):
            t = i / max(1, n)
            rad = r0 + (r1 - r0) * t
            if i > 0:
                t_prev = (i - 1) / max(1, n)
                rad_prev = r0 + (r1 - r0) * t_prev
                add_bark_segment(pts[i - 1], p, rad_prev, rad, sides=6)
            v = fol_bm.verts.new(p)
            v_fol[v] = t >= fol_start
            if prev is not None:
                fol_bm.edges.new((prev, v))
            prev = v

    # Main trunk from bottom (-0.88) to top (+0.78) well inside ortho frame
    trunk_pts = []
    steps = 10
    for i in range(steps + 1):
        t = i / steps
        sway_x = math.sin(t * math.pi * 1.6) * (0.02 if kind == 'cypress' else 0.042)
        sway_y = math.cos(t * math.pi * 1.2) * 0.025
        z = -0.88 + t * 1.66
        trunk_pts.append(Vector((sway_x, sway_y, z)))
    add_chain(trunk_pts, 0.048 if kind != 'cypress' else 0.038, 0.008, fol_start=0.22)

    # Tiered lateral primary and secondary branchlets fitting within |X| <= 0.78
    tiers = 12 if kind == 'cypress' else 8
    branches_per_tier = 4
    for tier in range(tiers):
        t = tier / max(1, tiers - 1)
        z_root = (-0.62 + t * 1.02) if kind == 'cypress' else (-0.52 + t * 1.18)
        base_x = math.sin((t * 0.8 + 0.18) * math.pi * 1.6) * (0.02 if kind == 'cypress' else 0.04)
        for b in range(branches_per_tier):
            yaw = (b / branches_per_tier) * math.tau + tier * 0.92 + rng.uniform(-0.22, 0.22)
            dx = math.cos(yaw)
            dy = math.sin(yaw) * 0.40
            if kind == 'cypress':
                reach = (0.36 - t * 0.20) * rng.uniform(0.88, 1.12)
                rise = 0.20 * (1.0 - t * 0.35) + rng.uniform(0.0, 0.04)
                mid_droop = 0.02
            elif kind == 'broadleaf':
                reach = (0.58 * math.sin(0.28 + t * 0.72 * math.pi)) * rng.uniform(0.86, 1.10)
                rise = 0.18 - t * 0.05
                mid_droop = 0.03
            elif kind == 'spruce':
                reach = (0.66 * (1.0 - t * 0.72)) * rng.uniform(0.88, 1.10)
                rise = -0.05 + t * 0.17
                mid_droop = -0.06
            else:
                reach = (0.64 * (1.0 - t * 0.68)) * rng.uniform(0.88, 1.10)
                rise = 0.06 + t * 0.14
                mid_droop = -0.03

            p0 = Vector((base_x, 0.0, z_root))
            p1 = p0 + Vector((dx * reach * 0.5, dy * reach * 0.5, rise * 0.45 + mid_droop))
            p2 = p0 + Vector((dx * reach, dy * reach, rise))
            r_b = 0.020 * (1.0 - t * 0.55)
            add_chain((p0, p1, p2), r_b, 0.005, fol_start=0.0)

            if kind != 'cypress' or t < 0.75:
                for side in (-1.0, 1.0):
                    fork_yaw = yaw + side * (0.45 if kind != 'cypress' else 0.24)
                    sub_len = reach * 0.40
                    sp1 = p1 + Vector((math.cos(fork_yaw) * sub_len, math.sin(fork_yaw) * sub_len * 0.4, rise * 0.30 + 0.03))
                    add_chain((p1, sp1), r_b * 0.62, 0.004, fol_start=0.0)

    bark_bm.normal_update()
    bark_mesh = bpy.data.meshes.new(f'BarkMesh_{kind}')
    bark_bm.to_mesh(bark_mesh)
    bark_bm.free()
    bark_mesh.materials.append(bark_mat)
    bark_mesh.polygons.foreach_set('use_smooth', [True] * len(bark_mesh.polygons))
    bark_obj = bpy.data.objects.new(f'Bark_{kind}', bark_mesh)
    bpy.context.scene.collection.objects.link(bark_obj)

    fol_bm.verts.ensure_lookup_table()
    fol_mesh = bpy.data.meshes.new(f'FoliageGuide_{kind}')
    fol_bm.to_mesh(fol_mesh)
    fol_arr = [bool(v_fol.get(v, True)) for v in fol_bm.verts]
    fol_bm.free()
    a_fol = fol_mesh.attributes.new(name='is_foliage', type='BOOLEAN', domain='POINT')
    a_fol.data.foreach_set('value', fol_arr)

    fol_obj = bpy.data.objects.new(f'Botanical_{kind}', fol_mesh)
    bpy.context.scene.collection.objects.link(fol_obj)

    # Geometry Nodes instances ONLY 3D leaf/needle sprigs onto outer branch points
    mod = fol_obj.modifiers.new(name=f'GeoNodes_{kind}', type='NODES')
    ng = bpy.data.node_groups.new(f'TreeGen_{kind}', 'GeometryNodeTree')
    ng.interface.new_socket(name='Geometry', in_out='INPUT', socket_type='NodeSocketGeometry')
    ng.interface.new_socket(name='Geometry', in_out='OUTPUT', socket_type='NodeSocketGeometry')
    mod.node_group = ng

    nodes = ng.nodes
    links = ng.links

    g_in = nodes.new('NodeGroupInput')
    g_out = nodes.new('NodeGroupOutput')

    mesh_to_curve = nodes.new('GeometryNodeMeshToCurve')
    links.new(_out(g_in, 'Geometry'), _in(mesh_to_curve, 'Mesh'))

    resample = nodes.new('GeometryNodeResampleCurve')
    if hasattr(resample, 'mode'):
        resample.mode = 'COUNT'
    else:
        _in(resample, 'Mode').default_value = 'Count'
    _in(resample, 'Count').default_value = 6
    links.new(_out(mesh_to_curve, 'Curve'), _in(resample, 'Curve'))

    attr_fol = nodes.new('GeometryNodeInputNamedAttribute')
    attr_fol.data_type = 'BOOLEAN'
    _in(attr_fol, 'Name').default_value = 'is_foliage'

    curve_pts = nodes.new('GeometryNodeCurveToPoints')
    curve_pts.mode = 'LENGTH'
    _in(curve_pts, 'Length').default_value = 0.032 if kind == 'cypress' else (0.044 if kind != 'broadleaf' else 0.062)
    links.new(_out(resample, 'Curve'), _in(curve_pts, 'Curve'))

    col_info = nodes.new('GeometryNodeCollectionInfo')
    _in(col_info, 'Collection').default_value = sprig_col
    _in(col_info, 'Separate Children').default_value = True
    _in(col_info, 'Reset Children').default_value = True

    rand_scale = nodes.new('FunctionNodeRandomValue')
    rand_scale.data_type = 'FLOAT'
    _in(rand_scale, 'Min').default_value = 0.88 if kind == 'cypress' else (0.72 if kind != 'broadleaf' else 0.80)
    _in(rand_scale, 'Max').default_value = 1.38 if kind == 'cypress' else (1.18 if kind != 'broadleaf' else 1.25)
    _in(rand_scale, 'Seed').default_value = seed + 11

    inst_pts = nodes.new('GeometryNodeInstanceOnPoints')
    _in(inst_pts, 'Pick Instance').default_value = True
    links.new(_out(curve_pts, 'Points'), _in(inst_pts, 'Points'))
    links.new(_out(attr_fol, 'Attribute'), _in(inst_pts, 'Selection'))
    links.new(_out(col_info, 'Instances', 'Geometry'), _in(inst_pts, 'Instance'))
    links.new(_out(curve_pts, 'Rotation'), _in(inst_pts, 'Rotation'))
    links.new(_out(rand_scale, 'Value'), _in(inst_pts, 'Scale'))

    rand_rot = nodes.new('FunctionNodeRandomValue')
    rand_rot.data_type = 'FLOAT_VECTOR'
    _in(rand_rot, 'Min').default_value = (-0.52, -0.52, -math.pi)
    _in(rand_rot, 'Max').default_value = (0.52, 0.52, math.pi)
    _in(rand_rot, 'Seed').default_value = seed + 29

    rot_inst = nodes.new('GeometryNodeRotateInstances')
    _in(rot_inst, 'Local Space').default_value = True
    links.new(_out(inst_pts, 'Instances'), _in(rot_inst, 'Instances'))
    links.new(_out(rand_rot, 'Value'), _in(rot_inst, 'Rotation'))

    realize = nodes.new('GeometryNodeRealizeInstances')
    links.new(_out(rot_inst, 'Instances'), _in(realize, 'Geometry'))

    set_leaf_mat = nodes.new('GeometryNodeSetMaterial')
    _in(set_leaf_mat, 'Material').default_value = leaf_mat
    links.new(_out(realize, 'Geometry'), _in(set_leaf_mat, 'Geometry'))
    links.new(_out(set_leaf_mat, 'Geometry'), _in(g_out, 'Geometry'))
    return bark_obj, fol_obj


def _setup_foliage_camera_and_lights(scene):
    cd = bpy.data.cameras.new('FoliageCam')
    cd.type = 'ORTHO'
    cd.sensor_fit = 'VERTICAL'
    cd.ortho_scale = 2.35
    cd.clip_start = 0.05
    cd.clip_end = 15.0
    cam = bpy.data.objects.new('FoliageCam', cd)
    cam.location = (0.0, -3.0, 0.0)
    cam.rotation_euler = (math.pi * 0.5, 0.0, 0.0)
    scene.collection.objects.link(cam)
    scene.camera = cam

    # Soft botanical wrap rig: overhead sun + gentle front sky fill + ground bounce so shadows stay luminous
    _add_area_light('FoliageKey', (-1.2, -2.0, 2.2), (42.0, 0.0, -28.0), 65.0, (1.0, 0.98, 0.93), 2.2, 2.2)
    _add_area_light('FoliageFill', (1.4, -2.4, 0.4), (78.0, 0.0, 32.0), 38.0, (0.86, 0.93, 1.0), 2.8, 2.8)
    _add_area_light('FoliageBounce', (0.0, -1.6, -2.2), (145.0, 0.0, 0.0), 22.0, (0.72, 0.80, 0.68), 2.5, 2.5)


FOLIAGE_SPECS = (
    (0, 0, 'pine', (0.34, 0.62, 0.42)),
    (1, 0, 'broadleaf', (0.38, 0.68, 0.36)),
    (0, 1, 'cypress', (0.40, 0.58, 0.34)),
    (1, 1, 'spruce', (0.36, 0.56, 0.52)),
)


def bake_foliage_cards(out_dir, samples=32, seed=47):
    atlas_dir = Path(out_dir) / 'textures' / 'atlas'
    albedo_atlas = np.zeros((FOLIAGE_SIZE, FOLIAGE_SIZE, 4), dtype=np.float32)
    normal_atlas = np.zeros((FOLIAGE_SIZE, FOLIAGE_SIZE, 3), dtype=np.float32)
    orm_atlas = np.zeros((FOLIAGE_SIZE, FOLIAGE_SIZE, 3), dtype=np.float32)

    with tempfile.TemporaryDirectory(prefix='nc_foliage_') as tmp_dir:
        scene = bpy.context.scene
        for idx, (col, row, kind, mean_fallback) in enumerate(FOLIAGE_SPECS):
            _clear_scene(scene)
            _new_world(scene, color=(0.55, 0.62, 0.68), strength=0.85)
            _setup_foliage_camera_and_lights(scene)

            bark_mat, leaf_mat = _create_botanical_shader_materials(kind)
            sprig_col = _create_sprig_prototype_collection(kind, leaf_mat, seed + idx * 101)
            _build_botanical_trees(kind, bark_mat, leaf_mat, sprig_col, seed + idx * 101)

            x0, x1 = col * FOLIAGE_QUAD, (col + 1) * FOLIAGE_QUAD
            y0, y1 = row * FOLIAGE_QUAD, (row + 1) * FOLIAGE_QUAD

            # Pass 1: Cycles Albedo (Beauty + Alpha) -> 4px RGB dilation
            _setup_cycles(scene, samples=samples, denoiser='OPTIX')
            _set_view_management(scene, view_transform='AgX', exposure=0.25)
            _configure_botanical_materials_pass(kind, bark_mat, leaf_mat, 'albedo')
            raw_alb = _render_to_topdown(
                scene, FOLIAGE_QUAD, FOLIAGE_QUAD, tmp_dir,
                tag=f'{kind}_albedo', fmt='PNG', color_depth='16', color_mode='RGBA', transparent=True,
            )

            # Hard botanical silhouette & chroma integrity gates
            alpha = raw_alb[..., 3]
            solid_cov = float((alpha > 0.5).mean())
            border_max = float(max(
                alpha[:4, :].max(), alpha[-4:, :].max(),
                alpha[:, :4].max(), alpha[:, -4:].max(),
            ))
            if not (0.18 <= solid_cov <= 0.65):
                raise RuntimeError(
                    f'[B4] Foliage {kind} alpha coverage cov={solid_cov:.3f} outside [0.18, 0.65] '
                    f'(border={border_max:.4f})'
                )
            if border_max >= 0.02:
                raise RuntimeError(
                    f'[B4] Foliage {kind} border={border_max:.4f} >= 0.02 (cov={solid_cov:.3f})'
                )
            fg_mask = alpha > 0.5
            fg_rgb = raw_alb[fg_mask, :3]
            mean_r, mean_g, mean_b = float(fg_rgb[:, 0].mean()), float(fg_rgb[:, 1].mean()), float(fg_rgb[:, 2].mean())
            if kind == 'spruce':
                if mean_g < mean_r:
                    raise RuntimeError(f'[B4] Foliage {kind} not green/frosted enough: rgb=({mean_r:.3f},{mean_g:.3f},{mean_b:.3f})')
            else:
                if mean_g <= mean_r * 1.06:
                    raise RuntimeError(f'[B4] Foliage {kind} lacks green chroma: rgb=({mean_r:.3f},{mean_g:.3f},{mean_b:.3f})')

            albedo_atlas[y0:y1, x0:x1, :] = _dilate_rgb_into_alpha(
                raw_alb, passes=4, alpha_thresh=0.02, fallback_rgb=mean_fallback, use_mean_fill=True,
            )

            # Pass 2: Cycles Normal -> 32-bit EXR -> renormalize + 4px dilation + (0.5, 0.5, 1.0) background
            _setup_cycles(scene, samples=max(12, samples // 2), denoiser=None)
            _set_view_management(scene, view_transform='Standard', looks=('None',), exposure=0.0)
            _configure_botanical_materials_pass(kind, bark_mat, leaf_mat, 'normal')
            raw_nrm = _render_to_topdown(
                scene, FOLIAGE_QUAD, FOLIAGE_QUAD, tmp_dir,
                tag=f'{kind}_normal', fmt='OPEN_EXR', color_depth='32', color_mode='RGBA', transparent=True,
            )
            fg = raw_nrm[..., 3] > 0.05
            if np.any(fg):
                vec = raw_nrm[fg, :3] * 2.0 - 1.0
                vlen = np.linalg.norm(vec, axis=-1, keepdims=True)
                valid_v = vlen[..., 0] > 1e-4
                vec[valid_v] /= vlen[valid_v]
                vec[~valid_v] = np.array([0.0, 0.0, 1.0], dtype=np.float32)
                raw_nrm[fg, :3] = vec * 0.5 + 0.5
            dil_nrm = _dilate_rgb_into_alpha(
                raw_nrm, passes=4, alpha_thresh=0.05, fallback_rgb=(0.5, 0.5, 1.0), use_mean_fill=False,
            )
            normal_atlas[y0:y1, x0:x1, :] = dil_nrm[..., :3]

            # Pass 3: Cycles ORM (R=AO, G=Roughness, B=Translucency) -> 32-bit EXR -> 4px dilation
            _configure_botanical_materials_pass(kind, bark_mat, leaf_mat, 'orm')
            raw_orm = _render_to_topdown(
                scene, FOLIAGE_QUAD, FOLIAGE_QUAD, tmp_dir,
                tag=f'{kind}_orm', fmt='OPEN_EXR', color_depth='32', color_mode='RGBA', transparent=True,
            )
            dil_orm = _dilate_rgb_into_alpha(
                raw_orm, passes=4, alpha_thresh=0.05, fallback_rgb=(1.0, 0.72, 0.0), use_mean_fill=False,
            )
            orm_atlas[y0:y1, x0:x1, :] = dil_orm[..., :3]
            print(
                f'[B4] Rendered foliage quadrant ({col},{row}) {kind}: '
                f'cov={solid_cov:.3f} border={border_max:.4f} mean_rgb=({mean_r:.3f},{mean_g:.3f},{mean_b:.3f})'
            )

        _clear_scene(scene)
        albedo_path = atlas_dir / 'foliage-albedo.webp'
        normal_path = atlas_dir / 'foliage-normal.webp'
        orm_path = atlas_dir / 'foliage-orm.webp'
        _save_webp_from_topdown(albedo_atlas, albedo_path, scene, quality=84, color_mode='RGBA')
        _save_webp_from_topdown(normal_atlas, normal_path, scene, quality=84, color_mode='RGB')
        _save_webp_from_topdown(orm_atlas, orm_path, scene, quality=84, color_mode='RGB')
        for p in (albedo_path, normal_path, orm_path):
            print(f'[B4] Saved {p} ({p.stat().st_size} bytes)')
    return albedo_path, normal_path, orm_path


def parse_args():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
    default_out = Path(__file__).resolve().parents[2] / 'src'
    parser = argparse.ArgumentParser(description='Bake Slice B4 interior rooms and botanical foliage atlases.')
    parser.add_argument('--out-dir', type=Path, default=default_out, help='Output root directory (writes <out-dir>/textures/atlas/*.webp)')
    parser.add_argument('--samples', type=int, default=32, help='Cycles OptiX samples for room and foliage beauty renders')
    parser.add_argument('--seed', type=int, default=47, help='Deterministic seed for botanical Geometry Nodes branching')
    parser.add_argument('--only', choices=('all', 'interiors', 'foliage'), default='all', help='Select subset to bake')
    return parser.parse_args(argv)


def main():
    args = parse_args()
    out_dir = args.out_dir.resolve()
    if args.only in ('all', 'interiors'):
        bake_interiors_grid(out_dir, samples=args.samples)
    if args.only in ('all', 'foliage'):
        bake_foliage_cards(out_dir, samples=args.samples, seed=args.seed)


if __name__ == '__main__':
    main()
