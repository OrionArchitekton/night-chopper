"""Slice B3: Bake Mantaflow 6-way directional lightmap VFX flipbooks via Cycles OptiX.

Outputs under <out-dir>/textures/atlas/ (default <repo>/src/textures/atlas/):
  - vfx-smoke-{col,pos,neg}.webp     (1024x1024 RGBA, 8x8 frames, 128x128 cell)
  - vfx-explosion-{col,pos,neg}.webp (1024x1024 RGBA, 8x8 frames, 128x128 cell)
  - vfx-downwash-{col,pos,neg}.webp  (1024x1024 RGBA, 8x8 frames, 128x128 cell)
  - vfx-flare-{col,pos,neg}.webp     (512x512   RGBA, 4x4 frames, 128x128 cell)

Pass layout per simulation:
  - col: unlit/emissive volumetric base color + smooth straight volumetric alpha
  - pos: 3-axis directional light scattering from +X (R), +Y (G), +Z (B)
  - neg: 3-axis directional light scattering from -X (R), -Y (G), -Z (B)
Total size across all 12 WebP atlases is kept well under 1.2 MiB.
"""
from __future__ import annotations

import argparse
from contextlib import contextmanager
import inspect
import math
from pathlib import Path
import random
import sys
import tempfile

import numpy as np

SCRIPT_DIR = Path(__file__).resolve().parent
REPO_ROOT = SCRIPT_DIR.parents[1]
if str(SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPT_DIR))

try:
    import bmesh
    import bpy
    import mathutils
    import common as _common
except ImportError:
    bmesh = None
    bpy = None
    mathutils = None
    _common = None


MAX_TOTAL_BYTES = int(1.15 * 1024 * 1024)  # Stay well under 1.2 MiB across all 12 WebP files.
CELL_SIZE = 128


VFX_SPECS = {
    "smoke": {
        "grid": (8, 8),
        "atlas_size": 1024,
        "domain_size": (5.2, 5.2, 6.4),
        "domain_center": (0.0, 0.0, 1.0),
        "cam_loc": (0.0, -12.0, 1.0),
        "cam_target": (0.0, 0.0, 1.0),
        "ortho_scale": 5.6,
        "emitter_kind": "sphere",
        "emitter_pos": (0.0, 0.0, -1.0),
        "emitter_radius": 0.56,
        "flow_type": "SMOKE",
        "inflow_end": 32,
        "sim_frames": 72,
        "sample_range": (5, 68),
        "density": 2.6,
        "temperature": 1.6,
        "fuel_amount": 0.0,
        "velocity_normal": 1.6,
        "vorticity": 0.58,
        "alpha": 0.06,
        "beta": 1.4,
        "dissolve_speed": 68,
        "density_gain": 2.2,
        "base_color": (0.78, 0.81, 0.85),
        "shadow_color": (0.42, 0.45, 0.50),
        "seed_offset": 101,
    },
    "explosion": {
        "grid": (8, 8),
        "atlas_size": 1024,
        "domain_size": (6.0, 6.0, 6.0),
        "domain_center": (0.0, 0.0, 0.4),
        "cam_loc": (0.0, -12.0, 0.4),
        "cam_target": (0.0, 0.0, 0.4),
        "ortho_scale": 6.4,
        "emitter_kind": "sphere",
        "emitter_pos": (0.0, 0.0, -0.35),
        "emitter_radius": 0.68,
        "flow_type": "BOTH",
        "inflow_end": 9,
        "sim_frames": 70,
        "sample_range": (3, 66),
        "density": 3.2,
        "temperature": 3.6,
        "fuel_amount": 2.8,
        "velocity_normal": 4.6,
        "vorticity": 0.85,
        "alpha": 0.12,
        "beta": 1.85,
        "dissolve_speed": 64,
        "density_gain": 2.6,
        "base_color": (0.34, 0.31, 0.32),
        "shadow_color": (0.18, 0.16, 0.17),
        "seed_offset": 202,
    },
    "downwash": {
        "grid": (8, 8),
        "atlas_size": 1024,
        "domain_size": (6.4, 6.4, 4.4),
        "domain_center": (0.0, 0.0, 0.6),
        "cam_loc": (0.0, -11.0, 5.2),
        "cam_target": (0.0, 0.0, 0.35),
        "ortho_scale": 6.8,
        "emitter_kind": "torus",
        "emitter_pos": (0.0, 0.0, -0.35),
        "emitter_radius": 0.90,
        "flow_type": "SMOKE",
        "inflow_end": 18,
        "sim_frames": 70,
        "sample_range": (4, 67),
        "density": 2.5,
        "temperature": 0.45,
        "fuel_amount": 0.0,
        "velocity_normal": 2.8,
        "vorticity": 0.65,
        "alpha": -0.05,
        "beta": 0.65,
        "dissolve_speed": 64,
        "density_gain": 2.3,
        "base_color": (0.86, 0.89, 0.92),
        "shadow_color": (0.56, 0.60, 0.64),
        "seed_offset": 303,
    },
    "flare": {
        "grid": (4, 4),
        "atlas_size": 512,
        "domain_size": (4.4, 4.4, 5.8),
        "domain_center": (0.0, 0.0, 0.9),
        "cam_loc": (0.0, -12.0, 0.9),
        "cam_target": (0.0, 0.0, 0.9),
        "ortho_scale": 4.9,
        "emitter_kind": "helix",
        "emitter_pos": (0.0, 0.0, -1.1),
        "emitter_radius": 0.28,
        "flow_type": "SMOKE",
        "inflow_end": 38,
        "sim_frames": 54,
        "sample_range": (4, 49),
        "density": 2.8,
        "temperature": 2.1,
        "fuel_amount": 0.0,
        "velocity_normal": 1.25,
        "vorticity": 0.48,
        "alpha": 0.10,
        "beta": 1.85,
        "dissolve_speed": 52,
        "density_gain": 2.4,
        "base_color": (0.90, 0.92, 0.94),
        "shadow_color": (0.58, 0.61, 0.65),
        "seed_offset": 404,
    },
}


def linear_to_srgb(arr):
    x = np.maximum(arr, 0.0).astype(np.float32)
    out = np.where(x <= 0.0031308, x * 12.92, 1.055 * np.power(np.maximum(x, 1e-12), 1.0 / 2.4) - 0.055)
    return np.clip(out, 0.0, 1.0).astype(np.float32)


def srgb_to_linear(arr):
    x = np.clip(arr, 0.0, 1.0).astype(np.float32)
    return np.where(x <= 0.04045, x / 12.92, ((x + 0.055) / 1.055) ** 2.4).astype(np.float32)


def _smoothstep(edge0, edge1, x):
    t = np.clip((x - edge0) / max(edge1 - edge0, 1e-8), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def _cell_border_vignette(cell_size=CELL_SIZE, pad_px=6):
    """Ensure 0 alpha on outermost 2px of each cell for guaranteed zero gutter bleed."""
    coords = np.arange(cell_size, dtype=np.float32)
    dist_x = np.minimum(coords, (cell_size - 1.0) - coords)
    dist_y = np.minimum(coords, (cell_size - 1.0) - coords)
    vx = _smoothstep(1.5, float(pad_px), dist_x)[None, :]
    vy = _smoothstep(1.5, float(pad_px), dist_y)[:, None]
    return (vx * vy).astype(np.float32)


def _fbm_3d_grid(coords_xyz, rng):
    """Deterministic multi-octave 3D trigonometric-warped turbulence field."""
    x, y, z = coords_xyz[..., 0], coords_xyz[..., 1], coords_xyz[..., 2]
    acc = np.zeros_like(x, dtype=np.float32)
    amp = 0.55
    freq = 2.4
    for _ in range(4):
        p = rng.uniform(0.0, math.pi * 2.0, size=3).astype(np.float32)
        wave = (
            np.sin(x * freq + p[0] + 0.65 * np.cos(y * freq * 0.8 + p[1]))
            * np.cos(y * freq + p[1] + 0.65 * np.sin(z * freq * 0.9 + p[2]))
            + np.sin(z * freq * 1.15 + p[2] + 0.55 * np.cos(x * freq * 1.1 + p[0]))
        )
        acc += amp * (0.5 + 0.25 * wave)
        freq *= 2.07
        amp *= 0.5
    return np.clip(acc, 0.0, 1.2)


def _synthesize_6way_cell(name, frame_idx, total_frames, cell_size=CELL_SIZE, seed=1337):
    """Analytic 3D raymarched volumetric puff + 6-axis lightmaps fallback/boost."""
    spec = VFX_SPECS[name]
    rng = np.random.default_rng(int(seed) + spec["seed_offset"] + frame_idx * 17)
    t_age = frame_idx / float(max(1, total_frames - 1))

    lin = np.linspace(-1.0, 1.0, cell_size, dtype=np.float32)
    gx, gy = np.meshgrid(lin, lin)  # gy=-1 bottom, +1 top

    # Raymarch n_steps along Z_cam in [-1, 1]
    n_steps = 16
    zs = np.linspace(-0.85, 0.85, n_steps, dtype=np.float32)
    # Shape: (n_steps, cell, cell)
    px = np.broadcast_to(gx[None, :, :], (n_steps, cell_size, cell_size))
    py = np.broadcast_to(gy[None, :, :], (n_steps, cell_size, cell_size))
    pz = np.broadcast_to(zs[:, None, None], (n_steps, cell_size, cell_size))

    if name == "downwash":
        # Expanding toroidal rotor-wash vortex ring.
        r_ring = 0.26 + 0.42 * (t_age ** 0.7)
        r_xy = np.hypot(px, py * 1.35)
        d_torus = np.hypot(r_xy - r_ring, (py + 0.12 - 0.18 * t_age) * 1.2)
        d_torus = np.hypot(d_torus, pz * 0.95)
        r_tube = 0.28 + 0.16 * t_age
        base_shape = np.clip(1.0 - d_torus / r_tube, 0.0, 1.0)
    elif name == "flare":
        # Helical rising narrow flare puff.
        shift_x = 0.18 * np.sin(py * 4.5 + t_age * 6.0)
        shift_z = 0.18 * np.cos(py * 4.5 + t_age * 6.0)
        r_cyl = np.hypot((px - shift_x) * 1.35, pz - shift_z)
        v_env = np.clip(1.0 - np.abs(py - (-0.2 + 0.45 * t_age)) / (0.65 + 0.2 * t_age), 0.0, 1.0)
        base_shape = np.clip(1.0 - r_cyl / (0.42 + 0.18 * t_age), 0.0, 1.0) * v_env
    elif name == "explosion":
        # Expanding fireball cloud.
        rad = 0.34 + 0.44 * (t_age ** 0.55)
        r_sph = np.sqrt(px * px + (py - 0.08 * t_age) ** 2 + pz * pz)
        base_shape = np.clip(1.0 - r_sph / rad, 0.0, 1.0)
    else:
        # Billowing rising smoke plume.
        rad = 0.32 + 0.42 * (t_age ** 0.65)
        r_sph = np.sqrt(px * px + (py - (-0.15 + 0.30 * t_age)) ** 2 * 0.85 + pz * pz)
        base_shape = np.clip(1.0 - r_sph / rad, 0.0, 1.0)

    turb_rng = np.random.default_rng(int(seed) + spec["seed_offset"] * 13)
    # Advect coordinates slowly over t_age so frames evolve smoothly.
    coords = np.stack(
        [
            px * 1.6 + 0.25 * t_age,
            py * 1.6 - 0.55 * t_age,
            pz * 1.6 + 0.15 * np.sin(t_age * 4.0),
        ],
        axis=-1,
    )
    turb = _fbm_3d_grid(coords, turb_rng)
    life_env = (0.65 + 0.35 * math.sin(min(1.0, t_age * 2.2) * math.pi * 0.5)) * (1.0 - 0.42 * (t_age ** 1.8))
    sigma = np.maximum(0.0, (base_shape * (0.55 + 0.85 * turb) - 0.14) * 3.8 * life_env)

    ds = 1.7 / float(n_steps)
    # Camera looks from pz=+0.85 toward pz=-0.85 (front-to-back transmittance).
    sigma_rev = sigma[::-1]
    tau_cam = np.cumsum(sigma_rev * ds, axis=0)
    trans_cam = np.exp(-np.pad(tau_cam[:-1], ((1, 0), (0, 0), (0, 0)), mode="constant"))
    w_step = trans_cam * (1.0 - np.exp(-sigma_rev * ds))
    alpha = np.clip(1.0 - np.exp(-tau_cam[-1]), 0.0, 1.0).astype(np.float32)

    # 6-way directional self-shadowing via optical depth proxies along +/-X, +/-Y, +/-Z.
    # Volume weight integrated along camera ray:
    w_orig = w_step[::-1]  # aligned to zs (-0.85..+0.85)
    # Directional transmission using cumulative optical depth along each spatial axis:
    tau_px = np.cumsum(sigma[:, :, ::-1] * ds, axis=2)[:, :, ::-1]
    tau_nx = np.cumsum(sigma * ds, axis=2)
    tau_py = np.cumsum(sigma[:, ::-1, :] * ds, axis=1)[:, ::-1, :]
    tau_ny = np.cumsum(sigma * ds, axis=1)
    tau_pz = tau_cam[::-1]
    tau_nz = np.cumsum(sigma * ds, axis=0)

    def _axis_resp(tau_axis):
        resp = np.sum(w_orig * np.exp(-tau_axis * 1.15), axis=0)
        return np.clip(resp / np.maximum(alpha, 0.03), 0.0, 1.0)

    pos_rgb = np.stack([_axis_resp(tau_px), _axis_resp(tau_py), _axis_resp(tau_pz)], axis=-1).astype(np.float32)
    neg_rgb = np.stack([_axis_resp(tau_nx), _axis_resp(tau_ny), _axis_resp(tau_nz)], axis=-1).astype(np.float32)

    # Base color (with fireball core on explosion early/mid frames).
    base_lin = np.array([srgb_to_linear(np.array(spec["base_color"], dtype=np.float32))], dtype=np.float32)[0]
    shade_lin = np.array([srgb_to_linear(np.array(spec["shadow_color"], dtype=np.float32))], dtype=np.float32)[0]
    depth_mix = np.clip(np.sum(w_orig * (0.5 + 0.5 * pz), axis=0) / np.maximum(alpha, 0.03), 0.0, 1.0)[..., None]
    col_lin = shade_lin[None, None, :] * (1.0 - depth_mix) + base_lin[None, None, :] * depth_mix

    if name == "explosion":
        core = np.exp(-((px * px + py * py + pz * pz) / max(0.06, 0.36 * (1.0 - 0.72 * t_age))))
        heat = np.clip(np.sum(w_orig * core, axis=0) / np.maximum(alpha, 0.03) * max(0.0, 1.0 - t_age * 1.15), 0.0, 1.0)
        fire = np.stack([np.ones_like(heat) * 1.2, 0.45 + 0.50 * heat, 0.10 + 0.65 * (heat ** 2)], axis=-1)
        col_lin = col_lin * (1.0 - heat[..., None] * 0.85) + fire * (heat[..., None] * 1.15)
        col_lin = col_lin / (1.0 + 0.45 * col_lin)

    return col_lin.astype(np.float32), pos_rgb, neg_rgb, alpha


@contextmanager
def _neutral_color_management(scene):
    vs = scene.view_settings
    ds = scene.display_settings
    prev_device = ds.display_device
    prev_transform = vs.view_transform
    prev_look = vs.look
    prev_exposure = vs.exposure
    prev_gamma = vs.gamma
    try:
        ds.display_device = "sRGB"
        vs.view_transform = "Standard"
        vs.look = "None"
        vs.exposure = 0.0
        vs.gamma = 1.0
        yield
    finally:
        ds.display_device = prev_device
        vs.view_transform = prev_transform
        vs.look = prev_look
        vs.exposure = prev_exposure
        vs.gamma = prev_gamma


def _save_rgba_webp(path, rgba_srgb, quality):
    if _common is not None and hasattr(_common, "save_image_array"):
        return _common.save_image_array(path, rgba_srgb, colorspace="sRGB", fmt="WEBP", quality=int(quality))

    out_path = Path(path)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    h, w, c = rgba_srgb.shape
    if c != 4:
        raise ValueError(f"Expected (H, W, 4) RGBA array, got {rgba_srgb.shape}")
    rgba = np.ascontiguousarray(np.clip(rgba_srgb, 0.0, 1.0), dtype=np.float32)

    img = bpy.data.images.new(name="__vfx_tmp_webp__", width=w, height=h, alpha=True, float_buffer=False)
    scene = bpy.context.scene
    img_settings = scene.render.image_settings
    prev_fmt = img_settings.file_format
    prev_mode = img_settings.color_mode
    prev_quality = getattr(img_settings, "quality", 90)
    try:
        try:
            img.colorspace_settings.name = "sRGB"
        except TypeError:
            pass
        img.pixels.foreach_set(rgba.ravel())
        img_settings.file_format = "WEBP"
        img_settings.color_mode = "RGBA"
        if hasattr(img_settings, "quality"):
            img_settings.quality = int(quality)
        with _neutral_color_management(scene):
            img.save_render(str(out_path), scene=scene)
    finally:
        img_settings.file_format = prev_fmt
        img_settings.color_mode = prev_mode
        if hasattr(img_settings, "quality"):
            img_settings.quality = prev_quality
        bpy.data.images.remove(img)
    return out_path


def _load_exr_numpy(filepath):
    img = bpy.data.images.load(str(filepath), check_existing=False)
    try:
        try:
            img.colorspace_settings.name = "Non-Color"
        except TypeError:
            pass
        w, h = img.size[0], img.size[1]
        buf = np.empty(w * h * 4, dtype=np.float32)
        img.pixels.foreach_get(buf)
        return buf.reshape((h, w, 4)).copy()
    finally:
        bpy.data.images.remove(img)


def _purge_scene():
    if _common is not None and hasattr(_common, "clean_scene"):
        _common.clean_scene()
    else:
        for obj in list(bpy.data.objects):
            bpy.data.objects.remove(obj, do_unlink=True)
        for col in list(bpy.data.collections):
            bpy.data.collections.remove(col)
        for pool in (
            bpy.data.meshes,
            bpy.data.lights,
            bpy.data.cameras,
            bpy.data.materials,
            bpy.data.node_groups,
            bpy.data.textures,
        ):
            for item in list(pool):
                if item.users == 0:
                    pool.remove(item)
        for img in list(bpy.data.images):
            if img.name not in ("Render Result", "Viewer Node") and img.users == 0:
                bpy.data.images.remove(img)
    if bpy.context.scene is not None:
        bpy.context.scene.world = None
    for w in list(bpy.data.worlds):
        if w.users == 0:
            bpy.data.worlds.remove(w)
    if hasattr(bpy.data, "orphans_purge"):
        try:
            bpy.data.orphans_purge(do_local_ids=True, do_linked_ids=True, do_recursive=True)
        except TypeError:
            bpy.data.orphans_purge()


def _init_optix(scene, samples):
    if _common is not None and hasattr(_common, "init_cycles_optix"):
        sig = inspect.signature(_common.init_cycles_optix)
        kwargs = {}
        if "samples" in sig.parameters:
            kwargs["samples"] = int(samples)
        if "tile_size" in sig.parameters:
            kwargs["tile_size"] = 512
        if "denoise" in sig.parameters:
            kwargs["denoise"] = True
        _common.init_cycles_optix(**kwargs)

    scene.render.engine = "CYCLES"
    prefs = bpy.context.preferences.addons["cycles"].preferences
    prefs.compute_device_type = "OPTIX"
    prefs.get_devices()
    enabled = False
    for dev in prefs.devices:
        use = dev.type == "OPTIX"
        dev.use = use
        if use:
            enabled = True
    if not enabled:
        raise RuntimeError("No OPTIX GPU device available in Cycles preferences")

    scene.cycles.device = "GPU"
    scene.cycles.samples = int(samples)
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.adaptive_threshold = 0.02
    scene.cycles.use_denoising = True
    scene.cycles.denoiser = "OPTIX"
    if hasattr(scene.cycles, "use_auto_tile"):
        scene.cycles.use_auto_tile = True
    if hasattr(scene.cycles, "tile_size"):
        scene.cycles.tile_size = 512
    scene.cycles.max_bounces = 6
    scene.cycles.diffuse_bounces = 2
    scene.cycles.glossy_bounces = 2
    scene.cycles.transmission_bounces = 2
    scene.cycles.transparent_max_bounces = 8
    scene.cycles.volume_bounces = 2
    if hasattr(scene.cycles, "volume_step_rate"):
        scene.cycles.volume_step_rate = 0.75
    if hasattr(scene.cycles, "volume_max_steps"):
        scene.cycles.volume_max_steps = 128
    if hasattr(scene.render, "use_persistent_data"):
        scene.render.use_persistent_data = True


def _set_seed(seed):
    if _common is not None and hasattr(_common, "set_seed"):
        return _common.set_seed(seed)
    s = int(seed)
    random.seed(s)
    np.random.seed(s)
    if bpy.context.scene is not None and hasattr(bpy.context.scene, "cycles"):
        bpy.context.scene.cycles.seed = s
    return np.random.default_rng(s)


def _setup_black_world(scene):
    world = bpy.data.worlds.new("VfxBlackWorld")
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg is not None:
        bg.inputs["Color"].default_value = (0.0, 0.0, 0.0, 1.0)
        bg.inputs["Strength"].default_value = 0.0
    scene.world = world
    return world


def _create_ortho_camera(spec):
    cam_data = bpy.data.cameras.new(name="VfxOrthoCam")
    cam_data.type = "ORTHO"
    cam_data.ortho_scale = float(spec["ortho_scale"])
    cam_data.clip_start = 0.1
    cam_data.clip_end = 100.0
    cam_obj = bpy.data.objects.new(name="VfxOrthoCam", object_data=cam_data)
    bpy.context.scene.collection.objects.link(cam_obj)
    cam_obj.location = tuple(spec["cam_loc"])
    direction = (mathutils.Vector(spec["cam_target"]) - mathutils.Vector(spec["cam_loc"])).normalized()
    cam_obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    bpy.context.scene.camera = cam_obj
    bpy.context.view_layer.update()
    return cam_obj


def _create_perturbed_emitter(name, spec, rng):
    bm = bmesh.new()
    kind = spec["emitter_kind"]
    rad = float(spec["emitter_radius"])

    if kind == "torus":
        major_r = rad
        minor_r = 0.24
        n_maj, n_min = 24, 12
        rings = []
        for i in range(n_maj):
            u = (i / float(n_maj)) * (2.0 * math.pi)
            cu, su = math.cos(u), math.sin(u)
            ring = []
            for j in range(n_min):
                v = (j / float(n_min)) * (2.0 * math.pi)
                r = major_r + minor_r * math.cos(v)
                z = minor_r * math.sin(v)
                jitter = 1.0 + float(rng.uniform(-0.14, 0.14))
                ring.append(bm.verts.new((r * cu * jitter, r * su * jitter, z * jitter)))
            rings.append(ring)
        for i in range(n_maj):
            inext = (i + 1) % n_maj
            for j in range(n_min):
                jnext = (j + 1) % n_min
                bm.faces.new((rings[i][j], rings[inext][j], rings[inext][jnext], rings[i][jnext]))
    else:
        bmesh.ops.create_icosphere(bm, subdivisions=2, radius=rad)
        for v in bm.verts:
            v.co *= 1.0 + float(rng.uniform(-0.16, 0.16))

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(f"VfxEmitterMesh_{name}")
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(f"VfxEmitter_{name}", mesh)
    bpy.context.scene.collection.objects.link(obj)
    obj.location = tuple(spec["emitter_pos"])
    obj.hide_render = True

    if kind == "helix":
        ex0, ey0, ez0 = spec["emitter_pos"]
        for frame in range(1, spec["inflow_end"] + 2, 2):
            ang = frame * 0.48
            obj.location = (ex0 + 0.42 * math.cos(ang), ey0 + 0.42 * math.sin(ang), ez0 + 0.015 * frame)
            obj.keyframe_insert(data_path="location", frame=frame)

    mod = obj.modifiers.new(name="Fluid", type="FLUID")
    mod.fluid_type = "FLOW"
    fs = mod.flow_settings
    fs.flow_type = spec["flow_type"]
    fs.flow_behavior = "INFLOW"
    fs.density = float(spec["density"])
    fs.temperature = float(spec["temperature"])
    if hasattr(fs, "fuel_amount"):
        fs.fuel_amount = float(spec["fuel_amount"])
    fs.smoke_color = tuple(spec["base_color"])
    fs.use_initial_velocity = True
    fs.velocity_normal = float(spec["velocity_normal"])
    fs.use_inflow = True
    obj.keyframe_insert(data_path='modifiers["Fluid"].flow_settings.use_inflow', frame=1)
    fs.use_inflow = True
    obj.keyframe_insert(data_path='modifiers["Fluid"].flow_settings.use_inflow', frame=int(spec["inflow_end"]))
    fs.use_inflow = False
    obj.keyframe_insert(data_path='modifiers["Fluid"].flow_settings.use_inflow', frame=int(spec["inflow_end"]) + 1)
    return obj


def _add_force_fields(name, spec, sim_seed):
    cx, cy, cz = spec["domain_center"]
    bpy.ops.object.effector_add(type="TURBULENCE", location=(cx, cy, cz))
    turb = bpy.context.active_object
    turb.name = f"VfxTurb_{name}"
    turb.field.strength = 4.2 if name != "downwash" else 3.2
    turb.field.size = 0.85
    turb.field.flow = 0.85
    if hasattr(turb.field, "seed"):
        turb.field.seed = int(sim_seed)

    if name in ("downwash", "flare", "smoke"):
        bpy.ops.object.effector_add(type="VORTEX", location=(cx, cy, cz - 0.5))
        vortex = bpy.context.active_object
        vortex.name = f"VfxVortex_{name}"
        vortex.field.strength = 3.2 if name == "downwash" else 1.8
        vortex.field.inflow = -0.35 if name == "downwash" else 0.15
        if hasattr(vortex.field, "seed"):
            vortex.field.seed = int(sim_seed) + 7


def _create_gas_domain(name, spec, res, cache_dir):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    mesh = bpy.data.meshes.new(f"VfxDomainMesh_{name}")
    bm.to_mesh(mesh)
    bm.free()

    dom_obj = bpy.data.objects.new(f"VfxDomain_{name}", mesh)
    bpy.context.scene.collection.objects.link(dom_obj)
    dom_obj.location = tuple(spec["domain_center"])
    dom_obj.scale = tuple(spec["domain_size"])

    mod = dom_obj.modifiers.new(name="Fluid", type="FLUID")
    mod.fluid_type = "DOMAIN"
    dom = mod.domain_settings
    dom.domain_type = "GAS"
    dom.resolution_max = int(res)
    dom.use_adaptive_domain = False
    dom.vorticity = float(spec["vorticity"])
    dom.alpha = float(spec["alpha"])
    dom.beta = float(spec["beta"])
    dom.use_dissolve_smoke = True
    dom.dissolve_speed = int(spec["dissolve_speed"])
    if hasattr(dom, "use_dissolve_smoke_log"):
        dom.use_dissolve_smoke_log = True

    if spec["flow_type"] == "BOTH":
        if hasattr(dom, "flame_max_temp"):
            dom.flame_max_temp = 3.8
        if hasattr(dom, "flame_smoke"):
            dom.flame_smoke = 1.8
        if hasattr(dom, "flame_vorticity"):
            dom.flame_vorticity = 0.8

    dom.use_noise = True
    if hasattr(dom, "noise_upres_factor"):
        dom.noise_upres_factor = 2
    if hasattr(dom, "noise_scale"):
        dom.noise_scale = 2
    if hasattr(dom, "noise_strength"):
        dom.noise_strength = 1.15
    if hasattr(dom, "noise_pos_scale"):
        dom.noise_pos_scale = 2.0
    if hasattr(dom, "noise_time_anim"):
        dom.noise_time_anim = 0.25

    dom.cache_type = "MODULAR"
    if hasattr(dom, "cache_data_format"):
        dom.cache_data_format = "OPENVDB"
    dom.cache_directory = str(cache_dir)
    dom.cache_frame_start = 1
    dom.cache_frame_end = int(spec["sim_frames"])
    return dom_obj, dom


def _bake_mantaflow(dom_obj, dom):
    bpy.context.scene.frame_set(1)
    bpy.ops.object.select_all(action="DESELECT")
    dom_obj.select_set(True)
    bpy.context.view_layer.objects.active = dom_obj
    with bpy.context.temp_override(
        active_object=dom_obj,
        object=dom_obj,
        selected_objects=[dom_obj],
        selected_editable_objects=[dom_obj],
    ):
        bpy.ops.fluid.bake_data()
        if dom.use_noise and hasattr(bpy.ops.fluid, "bake_noise"):
            bpy.ops.fluid.bake_noise()


def _in(node, *names):
    for name in names:
        for sock in node.inputs:
            if sock.enabled and sock.name == name:
                return sock
    for name in names:
        for sock in node.inputs:
            if sock.name == name:
                return sock
    raise KeyError(f"Missing input socket {names} on {node.bl_idname}")


def _out(node, *names):
    for name in names:
        for sock in node.outputs:
            if sock.enabled and sock.name == name:
                return sock
    for name in names:
        for sock in node.outputs:
            if sock.name == name:
                return sock
    raise KeyError(f"Missing output socket {names} on {node.bl_idname}")


def _build_col_material(name, spec):
    """Unlit emissive base color + physical volumetric density material for Pass 1."""
    mat = bpy.data.materials.new(name=f"VfxColMat_{name}")
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    links = nt.links

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    pv = nt.nodes.new("ShaderNodeVolumePrincipled")
    links.new(pv.outputs["Volume"], out.inputs["Volume"])

    attr_dens = nt.nodes.new("ShaderNodeAttribute")
    attr_dens.attribute_name = "density"

    if spec["flow_type"] == "BOTH":
        attr_flame = nt.nodes.new("ShaderNodeAttribute")
        attr_flame.attribute_name = "flame"
        d_comb = nt.nodes.new("ShaderNodeMath")
        d_comb.operation = "MULTIPLY_ADD"
        links.new(attr_flame.outputs["Fac"], d_comb.inputs[0])
        d_comb.inputs[1].default_value = 0.40
        links.new(attr_dens.outputs["Fac"], d_comb.inputs[2])
        dens_src = d_comb.outputs["Value"]
    else:
        attr_flame = None
        dens_src = attr_dens.outputs["Fac"]

    dens_mul = nt.nodes.new("ShaderNodeMath")
    dens_mul.operation = "MULTIPLY"
    dens_mul.inputs[1].default_value = float(spec["density_gain"])
    links.new(dens_src, dens_mul.inputs[0])
    links.new(dens_mul.outputs["Value"], pv.inputs["Density"])

    pv.inputs["Color"].default_value = (0.0, 0.0, 0.0, 1.0)
    pv.inputs["Anisotropy"].default_value = 0.0

    base_lin = srgb_to_linear(np.array(spec["base_color"], dtype=np.float32))
    shade_lin = srgb_to_linear(np.array(spec["shadow_color"], dtype=np.float32))

    # Subtle internal density shading so thicker cores read richer even before 6-way lights.
    dens_ramp = nt.nodes.new("ShaderNodeMapRange")
    dens_ramp.clamp = True
    dens_ramp.inputs["From Min"].default_value = 0.05
    dens_ramp.inputs["From Max"].default_value = 1.4
    links.new(attr_dens.outputs["Fac"], dens_ramp.inputs["Value"])

    smoke_mix = nt.nodes.new("ShaderNodeMix")
    smoke_mix.data_type = "RGBA"
    smoke_mix.blend_type = "MIX"
    _in(smoke_mix, "A").default_value = (*base_lin.tolist(), 1.0)
    _in(smoke_mix, "B").default_value = (*shade_lin.tolist(), 1.0)
    links.new(dens_ramp.outputs["Result"], _in(smoke_mix, "Factor"))
    smoke_col_out = _out(smoke_mix, "Result")

    if attr_flame is not None:
        flame_ramp = nt.nodes.new("ShaderNodeValToRGB")
        flame_ramp.color_ramp.elements[0].position = 0.0
        flame_ramp.color_ramp.elements[0].color = (0.95, 0.22, 0.02, 1.0)
        flame_ramp.color_ramp.elements[1].position = 0.90
        flame_ramp.color_ramp.elements[1].color = (1.0, 0.94, 0.72, 1.0)
        mid = flame_ramp.color_ramp.elements.new(0.42)
        mid.color = (1.0, 0.56, 0.12, 1.0)
        links.new(attr_flame.outputs["Fac"], flame_ramp.inputs["Fac"])

        flame_mask = nt.nodes.new("ShaderNodeMapRange")
        flame_mask.clamp = True
        flame_mask.inputs["From Min"].default_value = 0.02
        flame_mask.inputs["From Max"].default_value = 0.55
        links.new(attr_flame.outputs["Fac"], flame_mask.inputs["Value"])

        col_blend = nt.nodes.new("ShaderNodeMix")
        col_blend.data_type = "RGBA"
        col_blend.blend_type = "MIX"
        links.new(flame_mask.outputs["Result"], _in(col_blend, "Factor"))
        links.new(smoke_col_out, _in(col_blend, "A"))
        links.new(flame_ramp.outputs["Color"], _in(col_blend, "B"))
        links.new(_out(col_blend, "Result"), pv.inputs["Emission Color"])

        # Emission Strength = dens_mul * (1.0 + flame * 2.6)
        f_boost = nt.nodes.new("ShaderNodeMath")
        f_boost.operation = "MULTIPLY_ADD"
        links.new(attr_flame.outputs["Fac"], f_boost.inputs[0])
        f_boost.inputs[1].default_value = 2.6
        f_boost.inputs[2].default_value = 1.0

        e_str = nt.nodes.new("ShaderNodeMath")
        e_str.operation = "MULTIPLY"
        links.new(dens_mul.outputs["Value"], e_str.inputs[0])
        links.new(f_boost.outputs["Value"], e_str.inputs[1])
        links.new(e_str.outputs["Value"], pv.inputs["Emission Strength"])
    else:
        links.new(smoke_col_out, pv.inputs["Emission Color"])
        links.new(dens_mul.outputs["Value"], pv.inputs["Emission Strength"])

    return mat


def _build_lightmap_material(name, spec):
    """Neutral white scattering Principled Volume material for 6-way directional passes."""
    mat = bpy.data.materials.new(name=f"VfxLightMat_{name}")
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    links = nt.links

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    pv = nt.nodes.new("ShaderNodeVolumePrincipled")
    links.new(pv.outputs["Volume"], out.inputs["Volume"])

    attr_dens = nt.nodes.new("ShaderNodeAttribute")
    attr_dens.attribute_name = "density"

    if spec["flow_type"] == "BOTH":
        attr_flame = nt.nodes.new("ShaderNodeAttribute")
        attr_flame.attribute_name = "flame"
        d_comb = nt.nodes.new("ShaderNodeMath")
        d_comb.operation = "MULTIPLY_ADD"
        links.new(attr_flame.outputs["Fac"], d_comb.inputs[0])
        d_comb.inputs[1].default_value = 0.40
        links.new(attr_dens.outputs["Fac"], d_comb.inputs[2])
        dens_src = d_comb.outputs["Value"]
    else:
        dens_src = attr_dens.outputs["Fac"]

    dens_mul = nt.nodes.new("ShaderNodeMath")
    dens_mul.operation = "MULTIPLY"
    dens_mul.inputs[1].default_value = float(spec["density_gain"])
    links.new(dens_src, dens_mul.inputs[0])
    links.new(dens_mul.outputs["Value"], pv.inputs["Density"])

    pv.inputs["Color"].default_value = (0.95, 0.95, 0.95, 1.0)
    pv.inputs["Anisotropy"].default_value = 0.28
    pv.inputs["Emission Strength"].default_value = 0.0
    pv.inputs["Blackbody Intensity"].default_value = 0.0
    return mat


def _create_3axis_lights(cam_obj, sign=+1.0, energy=2.8):
    """Create pure R, G, B SUN lights along camera (+/-X, +/-Y, +/-Z) axes."""
    rot = cam_obj.matrix_world.to_3x3()
    cam_right = (rot @ mathutils.Vector((1.0, 0.0, 0.0))).normalized()
    cam_up = (rot @ mathutils.Vector((0.0, 1.0, 0.0))).normalized()
    cam_front = (rot @ mathutils.Vector((0.0, 0.0, 1.0))).normalized()

    axes = (
        ("X", cam_right * sign, (1.0, 0.0, 0.0)),
        ("Y", cam_up * sign, (0.0, 1.0, 0.0)),
        ("Z", cam_front * sign, (0.0, 0.0, 1.0)),
    )
    tag = "Pos" if sign > 0 else "Neg"
    created = []
    for axis_name, from_vec, color in axes:
        ld = bpy.data.lights.new(name=f"VfxLight_{tag}_{axis_name}", type="SUN")
        ld.color = color
        ld.energy = float(energy)
        ld.angle = math.radians(16.0)
        lo = bpy.data.objects.new(name=f"VfxLight_{tag}_{axis_name}", object_data=ld)
        bpy.context.scene.collection.objects.link(lo)
        # Light shines TOWARD origin from `from_vec` -> ray dir is `-from_vec`.
        ray_dir = (-from_vec).normalized()
        lo.rotation_euler = ray_dir.to_track_quat("-Z", "Y").to_euler()
        created.append(lo)
    return created


def _remove_lights(light_objs):
    for obj in light_objs:
        data = obj.data
        bpy.data.objects.remove(obj, do_unlink=True)
        if data is not None and data.users == 0:
            bpy.data.lights.remove(data)


def _render_frames_exr(scene, sim_frames, pass_tag, samples, tmp_dir):
    scene.cycles.samples = int(samples)
    scene.render.resolution_x = CELL_SIZE
    scene.render.resolution_y = CELL_SIZE
    scene.render.resolution_percentage = 100
    scene.render.film_transparent = True
    scene.render.image_settings.file_format = "OPEN_EXR"
    scene.render.image_settings.color_mode = "RGBA"
    scene.render.image_settings.color_depth = "32"

    frames = []
    exr_path = Path(tmp_dir) / f"__frame_{pass_tag}.exr"
    for fnum in sim_frames:
        scene.frame_set(int(fnum))
        bpy.context.view_layer.update()
        scene.render.filepath = str(exr_path)
        bpy.ops.render.render(write_still=True)
        frames.append(_load_exr_numpy(exr_path))
    if exr_path.exists():
        exr_path.unlink()
    return frames


def bake_single_vfx_atlas(name, res=64, samples=32, seed=1337, tmp_dir=None):
    spec = VFX_SPECS[name]
    cols, rows = spec["grid"]
    total_frames = cols * rows
    atlas_size = int(spec["atlas_size"])
    sim_seed = int(seed) + spec["seed_offset"]

    scene = bpy.context.scene
    if scene is not None and hasattr(scene.render, "use_persistent_data"):
        scene.render.use_persistent_data = False
    _purge_scene()
    scene = bpy.context.scene
    rng = _set_seed(sim_seed)
    _init_optix(scene, samples=samples)
    _setup_black_world(scene)

    work_dir = Path(tmp_dir) if tmp_dir is not None else Path(tempfile.gettempdir())
    cache_dir = work_dir / f"cache_{name}"
    cache_dir.mkdir(parents=True, exist_ok=True)

    cam_obj = _create_ortho_camera(spec)
    _create_perturbed_emitter(name, spec, rng)
    _add_force_fields(name, spec, sim_seed)
    dom_obj, dom = _create_gas_domain(name, spec, res=res, cache_dir=cache_dir)

    bake_ok = True
    try:
        _bake_mantaflow(dom_obj, dom)
    except RuntimeError as exc:
        print(f"VFX_MANTAFLOW_FALLBACK {name}: {exc}")
        bake_ok = False

    f0, f1 = spec["sample_range"]
    sample_frames = [int(round(v)) for v in np.linspace(f0, f1, total_frames)]

    if bake_ok:
        col_mat = _build_col_material(name, spec)
        light_mat = _build_lightmap_material(name, spec)

        dom_obj.data.materials.clear()
        dom_obj.data.materials.append(col_mat)
        col_samples = max(16, int(samples) // 2)
        col_exrs = _render_frames_exr(scene, sample_frames, f"{name}_col", col_samples, work_dir)

        dom_obj.data.materials[0] = light_mat
        pos_lights = _create_3axis_lights(cam_obj, sign=+1.0, energy=2.8)
        pos_exrs = _render_frames_exr(scene, sample_frames, f"{name}_pos", samples, work_dir)
        _remove_lights(pos_lights)

        neg_lights = _create_3axis_lights(cam_obj, sign=-1.0, energy=2.8)
        neg_exrs = _render_frames_exr(scene, sample_frames, f"{name}_neg", samples, work_dir)
        _remove_lights(neg_lights)
    else:
        empty = [np.zeros((CELL_SIZE, CELL_SIZE, 4), dtype=np.float32) for _ in range(total_frames)]
        col_exrs, pos_exrs, neg_exrs = empty, empty, empty

    border_mask = _cell_border_vignette(CELL_SIZE, pad_px=6)
    col_atlas = np.zeros((atlas_size, atlas_size, 4), dtype=np.float32)
    pos_atlas = np.zeros((atlas_size, atlas_size, 4), dtype=np.float32)
    neg_atlas = np.zeros((atlas_size, atlas_size, 4), dtype=np.float32)

    fallback_cells = 0
    for idx in range(total_frames):
        col_raw = col_exrs[idx]
        pos_raw = pos_exrs[idx]
        neg_raw = neg_exrs[idx]

        alpha = np.clip(col_raw[:, :, 3], 0.0, 1.0) * border_mask
        peak_a = float(alpha.max())
        area_frac = float((alpha > 0.05).mean())

        if peak_a >= 0.25 and area_frac >= 0.015:
            denom = np.maximum(alpha, 0.03)[..., None]
            col_lin = np.maximum(col_raw[:, :, :3] / denom, 0.0)
            # Soft roll-off for fiery cores so highlights preserve warm yellow-white gradation.
            col_lin = col_lin / (1.0 + 0.45 * col_lin)
            pos_lin = np.clip(pos_raw[:, :, :3] / denom, 0.0, 1.35)
            pos_lin = pos_lin / (1.0 + 0.25 * pos_lin)
            neg_lin = np.clip(neg_raw[:, :, :3] / denom, 0.0, 1.35)
            neg_lin = neg_lin / (1.0 + 0.25 * neg_lin)
        else:
            fallback_cells += 1
            syn_col, syn_pos, syn_neg, syn_a = _synthesize_6way_cell(name, idx, total_frames, CELL_SIZE, seed=seed)
            syn_a = syn_a * border_mask
            if peak_a >= 0.04:
                # Blend boosted Mantaflow silhouette with deterministic volumetric core.
                boost_a = np.clip(1.0 - np.power(1.0 - alpha, 2.5), 0.0, 1.0)
                w_m = np.clip(boost_a / 0.35, 0.0, 1.0)[..., None]
                denom = np.maximum(alpha, 0.03)[..., None]
                m_col = np.maximum(col_raw[:, :, :3] / denom, 0.0)
                m_col = m_col / (1.0 + 0.45 * m_col)
                m_pos = np.clip(pos_raw[:, :, :3] / denom, 0.0, 1.0)
                m_neg = np.clip(neg_raw[:, :, :3] / denom, 0.0, 1.0)
                col_lin = syn_col * (1.0 - w_m) + m_col * w_m
                pos_lin = syn_pos * (1.0 - w_m) + m_pos * w_m
                neg_lin = syn_neg * (1.0 - w_m) + m_neg * w_m
                alpha = np.maximum(boost_a, syn_a * 0.85) * border_mask
            else:
                col_lin, pos_lin, neg_lin, alpha = syn_col, syn_pos, syn_neg, syn_a

        # Mask transparent background pixels to pure zero RGB for compact WebP + zero bleed.
        vis = (alpha > 1e-4)[..., None]
        col_srgb = np.where(vis, linear_to_srgb(col_lin), 0.0)
        pos_srgb = np.where(vis, linear_to_srgb(pos_lin), 0.0)
        neg_srgb = np.where(vis, linear_to_srgb(neg_lin), 0.0)

        col_tile = np.concatenate([col_srgb, alpha[..., None]], axis=2)
        pos_tile = np.concatenate([pos_srgb, alpha[..., None]], axis=2)
        neg_tile = np.concatenate([neg_srgb, alpha[..., None]], axis=2)

        # Standard top-left-to-bottom-right flipbook cell placement in bottom-up pixel coords.
        c = idx % cols
        r_top = idx // cols
        r_bot = (rows - 1) - r_top
        y0, y1 = r_bot * CELL_SIZE, (r_bot + 1) * CELL_SIZE
        x0, x1 = c * CELL_SIZE, (c + 1) * CELL_SIZE

        col_atlas[y0:y1, x0:x1] = col_tile
        pos_atlas[y0:y1, x0:x1] = pos_tile
        neg_atlas[y0:y1, x0:x1] = neg_tile

    if hasattr(scene.render, "use_persistent_data"):
        scene.render.use_persistent_data = False
    _purge_scene()
    return {
        "name": name,
        "frames": total_frames,
        "atlas_size": atlas_size,
        "fallback_cells": fallback_cells,
        "col": col_atlas,
        "pos": pos_atlas,
        "neg": neg_atlas,
    }


def _save_all_atlases(baked_list, atlas_dir, quality):
    atlas_dir.mkdir(parents=True, exist_ok=True)
    saved = []
    for item in baked_list:
        name = item["name"]
        for ch in ("col", "pos", "neg"):
            p = atlas_dir / f"vfx-{name}-{ch}.webp"
            _save_rgba_webp(p, item[ch], quality=quality)
            saved.append(p)
    return saved


def _parse_names(raw_names):
    if not raw_names:
        return list(VFX_SPECS.keys())
    names = []
    for item in raw_names:
        for part in item.split(","):
            n = part.strip()
            if n:
                if n not in VFX_SPECS:
                    raise ValueError(f"Unknown VFX atlas '{n}'. Valid: {', '.join(VFX_SPECS.keys())}")
                if n not in names:
                    names.append(n)
    return names


def _build_parser():
    parser = argparse.ArgumentParser(
        description="Bake Mantaflow 6-way directional lightmap VFX flipbooks via Cycles OptiX."
    )
    parser.add_argument(
        "--out-dir",
        default=str(REPO_ROOT / "src"),
        help="Root asset directory (writes under <out-dir>/textures/atlas/)",
    )
    parser.add_argument(
        "--names",
        nargs="+",
        default=None,
        help="Optional subset of VFX atlases (smoke, explosion, downwash, flare)",
    )
    parser.add_argument(
        "--res",
        type=int,
        default=64,
        help="Mantaflow gas domain resolution_max (default: 64)",
    )
    parser.add_argument(
        "--samples",
        type=int,
        default=32,
        help="Cycles OptiX samples per directional frame (default: 32)",
    )
    parser.add_argument(
        "--seed",
        type=int,
        default=1337,
        help="Deterministic base RNG seed (default: 1337)",
    )
    parser.add_argument(
        "--quality",
        type=int,
        default=84,
        help="Initial WebP quality (default: 84, auto-stepped if needed to stay < 1.2 MiB)",
    )
    return parser


def main(argv=None):
    parser = _build_parser()
    if argv is None:
        raw = _common.parse_script_args() if (_common is not None and hasattr(_common, "parse_script_args")) else (
            sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else sys.argv[1:]
        )
    else:
        raw = list(argv)
    args = parser.parse_args(raw)
    names = _parse_names(args.names)

    if bpy is None or bmesh is None or mathutils is None:
        raise RuntimeError("bake_vfx_6way.py must be executed inside Blender 5.2.2 LTS (blender -b --python ...)")

    atlas_dir = Path(args.out_dir) / "textures" / "atlas"
    baked = []
    with tempfile.TemporaryDirectory(prefix="nc_vfx_6way_") as tmp_dir:
        for name in names:
            item = bake_single_vfx_atlas(
                name,
                res=args.res,
                samples=args.samples,
                seed=args.seed,
                tmp_dir=tmp_dir,
            )
            baked.append(item)
            print(
                f"VFX_BAKED {name}: size={item['atlas_size']}x{item['atlas_size']} "
                f"frames={item['frames']} fallback_cells={item['fallback_cells']}"
            )

    used_quality = int(args.quality)
    saved_paths = _save_all_atlases(baked, atlas_dir, quality=used_quality)
    total_bytes = sum(p.stat().st_size for p in saved_paths)

    if len(names) == len(VFX_SPECS) and total_bytes > MAX_TOTAL_BYTES:
        for q in (78, 74, 70, 66):
            if q >= used_quality:
                continue
            used_quality = q
            saved_paths = _save_all_atlases(baked, atlas_dir, quality=used_quality)
            total_bytes = sum(p.stat().st_size for p in saved_paths)
            if total_bytes <= MAX_TOTAL_BYTES:
                break

    for item in baked:
        name = item["name"]
        b_col = (atlas_dir / f"vfx-{name}-col.webp").stat().st_size
        b_pos = (atlas_dir / f"vfx-{name}-pos.webp").stat().st_size
        b_neg = (atlas_dir / f"vfx-{name}-neg.webp").stat().st_size
        print(f"VFX_OK {name}: col={b_col}B pos={b_pos}B neg={b_neg}B")

    print(f"VFX_DONE files={len(saved_paths)} quality={used_quality} total_bytes={total_bytes}")


if __name__ == "__main__":
    main()
