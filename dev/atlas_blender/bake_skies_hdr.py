"""Slice B2: Bake Cycles OptiX 3D volumetric skies and calibrated HDR IBL probes.

Outputs under <out-dir>/textures/skies/ (default <repo>/src/textures/skies/):
  - <kind>-ibl.hdr  (256x128 32-bit Radiance HDR full-sphere environment probe)
  - <kind>.webp     (2048x1024 sRGB RGB upper-hemisphere backdrop, quality=86)
  - <kind>-low.webp (1280x640  sRGB RGB upper-hemisphere backdrop, quality=82)

Matches the 10 biome mapKinds, key vectors ('from'), and palettes in
src/mission-lighting.js while preserving MissionSkyBackdrop's azimuth/elevation
projection in src/mission-sky.js (u=0.5 aligned to mission key bearing,
v=asin(clamp(d.y, 0, 1))/(pi/2), seamless 360-deg periodic wrap at u=0/1).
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


IBL_WIDTH = 256
IBL_HEIGHT = 128
SKY_HIGH_WIDTH = 2048
SKY_HIGH_HEIGHT = 1024
SKY_LOW_WIDTH = 1280
SKY_LOW_HEIGHT = 640
CLOUD_DOME_RADIUS = 380.0


# Calibrated 10 biome specs matching src/mission-lighting.js profiles exactly.
BIOME_PROFILES = {
    "harbor": {
        "label": "Harbor Lights - Coastal marine twilight",
        "from": (96.0, 54.0, -57.0),
        "sky": "#10243b",
        "haze": "#526c80",
        "glow": "#c7b59a",
        "glow_strength": 0.20,
        "key": "#ece9e0",
        "overhead": "#b5c5d4",
        "bounce": "#3c4349",
        "stars": 0.05,
        "cloud_cover": 0.52,
        "cloud_light": "#8199ad",
        "cloud_shade": "#253d55",
        "sun_radiance": 8.0,
        "ground_radiance": 0.20,
        "cloud_opacity": 0.88,
        "altitude": 120.0,
        "air_density": 1.35,
        "dust_density": 1.65,
        "ozone_density": 2.20,
        "sky_mix": 0.26,
        "hdr_peak": 4.2,
        "cloud_scale": (0.014, 0.014, 0.032),
        "cirrus_weight": 0.35,
        "under_glow": 0.015,
    },
    "canal": {
        "label": "Neon Crossing - Canal blue-hour cirrus",
        "from": (67.0, 62.0, -81.0),
        "sky": "#101b38",
        "haze": "#465e80",
        "glow": "#677490",
        "glow_strength": 0.36,
        "key": "#d3ddeb",
        "overhead": "#a4b4cb",
        "bounce": "#343d50",
        "stars": 0.34,
        "cloud_cover": 0.52,
        "cloud_light": "#697e98",
        "cloud_shade": "#182b48",
        "sun_radiance": 0.85,
        "ground_radiance": 0.18,
        "cloud_opacity": 0.88,
        "altitude": 180.0,
        "air_density": 1.25,
        "dust_density": 1.20,
        "ozone_density": 2.85,
        "sky_mix": 0.10,
        "hdr_peak": 3.4,
        # Stretched slightly horizontally so azimuthRepeat=2 in sky-backdrop.js reads naturally.
        "cloud_scale": (0.010, 0.016, 0.036),
        "cirrus_weight": 0.55,
        "under_glow": 0.025,
    },
    "islands": {
        "label": "Afterlight - Moonlit maritime cloud banks",
        "from": (-86.0, 68.0, 37.0),
        "sky": "#081225",
        "haze": "#30435e",
        "glow": "#4c526d",
        "glow_strength": 0.26,
        "key": "#d4e1f1",
        "overhead": "#9baeca",
        "bounce": "#343e4a",
        "stars": 0.48,
        "cloud_cover": 0.40,
        "cloud_light": "#697a93",
        "cloud_shade": "#122039",
        "sun_radiance": 0.70,
        "ground_radiance": 0.16,
        "cloud_opacity": 0.88,
        "altitude": 100.0,
        "air_density": 1.15,
        "dust_density": 0.90,
        "ozone_density": 2.95,
        "sky_mix": 0.07,
        "hdr_peak": 3.2,
        "cloud_scale": (0.015, 0.015, 0.034),
        "cirrus_weight": 0.30,
        "under_glow": 0.010,
    },
    "canyon": {
        "label": "Ember Ridge - High-desert cirrus",
        "from": (-95.0, 57.0, -30.0),
        "sky": "#5189a2",
        "haze": "#a6bdc6",
        "glow": "#ebcb9d",
        "glow_strength": 0.44,
        "key": "#fff0d9",
        "overhead": "#c6d1dc",
        "bounce": "#6f655b",
        "stars": 0.0,
        "cloud_cover": 0.31,
        "cloud_light": "#dfd7c6",
        "cloud_shade": "#66849b",
        "sun_radiance": 24.0,
        "ground_radiance": 0.25,
        "cloud_opacity": 0.72,
        "altitude": 1800.0,
        "air_density": 0.90,
        "dust_density": 1.85,
        "ozone_density": 1.25,
        "sky_mix": 0.62,
        "hdr_peak": 11.5,
        "cloud_scale": (0.016, 0.012, 0.042),
        "cirrus_weight": 0.72,
        "under_glow": 0.0,
    },
    "snow": {
        "label": "Frostline - Winter frontal cloud deck",
        "from": (-78.0, 51.0, -80.0),
        "sky": "#273b56",
        "haze": "#90a4b2",
        "glow": "#baabb1",
        "glow_strength": 0.33,
        "key": "#e0e9f0",
        "overhead": "#c4d2dc",
        "bounce": "#8695a3",
        "stars": 0.06,
        "cloud_cover": 0.71,
        "cloud_light": "#bec9d2",
        "cloud_shade": "#465d78",
        "sun_radiance": 2.0,
        "ground_radiance": 0.35,
        "cloud_opacity": 0.94,
        "altitude": 900.0,
        "air_density": 1.45,
        "dust_density": 1.35,
        "ozone_density": 1.90,
        "sky_mix": 0.28,
        "hdr_peak": 4.2,
        "cloud_scale": (0.012, 0.012, 0.028),
        "cirrus_weight": 0.25,
        "under_glow": 0.0,
    },
    "citadel": {
        "label": "Dawn Citadel - Late-afternoon high clouds",
        "from": (98.0, 56.0, -46.0),
        "sky": "#566986",
        "haze": "#a5a5a3",
        "glow": "#efbd8f",
        "glow_strength": 0.48,
        "key": "#ffe1bd",
        "overhead": "#bdc6d0",
        "bounce": "#665c59",
        "stars": 0.025,
        "cloud_cover": 0.44,
        "cloud_light": "#d2b9a7",
        "cloud_shade": "#596780",
        "sun_radiance": 18.0,
        "ground_radiance": 0.21,
        "cloud_opacity": 0.82,
        "altitude": 650.0,
        "air_density": 1.25,
        "dust_density": 2.30,
        "ozone_density": 1.40,
        "sky_mix": 0.56,
        "hdr_peak": 9.2,
        "cloud_scale": (0.015, 0.013, 0.036),
        "cirrus_weight": 0.58,
        "under_glow": 0.0,
    },
    "rain": {
        "label": "Rainfall Basin - Layered storm shelf",
        "from": (-62.0, 84.0, -62.0),
        "sky": "#283c4a",
        "haze": "#657a86",
        "glow": "#88999b",
        "glow_strength": 0.30,
        "key": "#d8e2e6",
        "overhead": "#bbcbd4",
        "bounce": "#4d606a",
        "stars": 0.0,
        "cloud_cover": 0.85,
        "cloud_light": "#9baeb5",
        "cloud_shade": "#314a5c",
        "sun_radiance": 1.2,
        "ground_radiance": 0.20,
        "cloud_opacity": 0.97,
        "altitude": 150.0,
        "air_density": 1.60,
        "dust_density": 1.80,
        "ozone_density": 1.65,
        "sky_mix": 0.24,
        "hdr_peak": 4.0,
        "cloud_scale": (0.011, 0.011, 0.026),
        "cirrus_weight": 0.15,
        "under_glow": 0.0,
    },
    "wildfire": {
        "label": "Wildfire Reach - Smoke-filtered dusk",
        "from": (-91.0, 51.0, -62.0),
        "sky": "#453945",
        "haze": "#91786c",
        "glow": "#dfa277",
        "glow_strength": 0.62,
        "key": "#f4c8a4",
        "overhead": "#b8b9c0",
        "bounce": "#655045",
        "stars": 0.0,
        "cloud_cover": 0.66,
        "cloud_light": "#c1a08a",
        "cloud_shade": "#554c59",
        "sun_radiance": 4.0,
        "ground_radiance": 0.18,
        "cloud_opacity": 0.94,
        "altitude": 500.0,
        "air_density": 1.75,
        "dust_density": 4.50,
        "ozone_density": 1.05,
        "sky_mix": 0.34,
        "hdr_peak": 4.0,
        "cloud_scale": (0.013, 0.013, 0.029),
        "cirrus_weight": 0.22,
        "under_glow": 0.065,
    },
    "glacier": {
        "label": "Polar Crown - Alpine ice cirrus",
        "from": (69.0, 91.0, -49.0),
        "sky": "#42647c",
        "haze": "#b1c5cd",
        "glow": "#deddd2",
        "glow_strength": 0.35,
        "key": "#eef3f6",
        "overhead": "#ccdae2",
        "bounce": "#91a7b4",
        "stars": 0.0,
        "cloud_cover": 0.48,
        "cloud_light": "#dfedf0",
        "cloud_shade": "#65869b",
        "sun_radiance": 9.0,
        "ground_radiance": 0.42,
        "cloud_opacity": 0.82,
        "altitude": 2200.0,
        "air_density": 0.85,
        "dust_density": 0.55,
        "ozone_density": 2.40,
        "sky_mix": 0.52,
        "hdr_peak": 5.8,
        "cloud_scale": (0.016, 0.013, 0.040),
        "cirrus_weight": 0.68,
        "under_glow": 0.0,
    },
    "volcano": {
        "label": "Stormbreak Caldera - Ash-veiled cloud layers",
        "from": (85.0, 52.0, -70.0),
        "sky": "#322e43",
        "haze": "#82777c",
        "glow": "#ca8d74",
        "glow_strength": 0.56,
        "key": "#edc5b1",
        "overhead": "#babac7",
        "bounce": "#5f4b48",
        "stars": 0.0,
        "cloud_cover": 0.70,
        "cloud_light": "#b99b9e",
        "cloud_shade": "#48475c",
        "sun_radiance": 3.2,
        "ground_radiance": 0.18,
        "cloud_opacity": 0.94,
        "altitude": 1100.0,
        "air_density": 1.85,
        "dust_density": 4.80,
        "ozone_density": 1.15,
        "sky_mix": 0.25,
        "hdr_peak": 3.6,
        "cloud_scale": (0.012, 0.012, 0.025),
        "cirrus_weight": 0.18,
        "under_glow": 0.140,
    },
}


def _hex_to_srgb(hex_str):
    s = hex_str.lstrip("#")
    return tuple(int(s[i : i + 2], 16) / 255.0 for i in (0, 2, 4))


def _srgb_to_linear_scalar(c):
    if c <= 0.04045:
        return c / 12.92
    return ((c + 0.055) / 1.055) ** 2.4


def _hex_to_linear(hex_str):
    return tuple(_srgb_to_linear_scalar(c) for c in _hex_to_srgb(hex_str))


def srgb_to_linear(arr):
    x = np.clip(arr, 0.0, 1.0).astype(np.float32)
    return np.where(x <= 0.04045, x / 12.92, ((x + 0.055) / 1.055) ** 2.4).astype(np.float32)


def linear_to_srgb(arr):
    x = np.maximum(arr, 0.0).astype(np.float32)
    out = np.where(x <= 0.0031308, x * 12.92, 1.055 * np.power(np.maximum(x, 1e-12), 1.0 / 2.4) - 0.055)
    return np.clip(out, 0.0, 1.0).astype(np.float32)


def _area_downsample_1d(arr, dst_len, axis):
    """Exact vectorized 1D area average from src_len >= dst_len along axis."""
    src_len = arr.shape[axis]
    if src_len == dst_len:
        return arr.copy()
    arr_moved = np.moveaxis(arr, axis, 0)
    tail_shape = arr_moved.shape[1:]
    prefix = np.zeros((src_len + 1,) + tail_shape, dtype=np.float64)
    np.cumsum(arr_moved, axis=0, out=prefix[1:])

    scale = src_len / float(dst_len)
    edges = np.arange(dst_len + 1, dtype=np.float64) * scale
    idx = np.clip(np.floor(edges).astype(np.int64), 0, src_len - 1)
    frac = edges - idx
    # At right boundary edge == src_len, set idx = src_len and frac = 0.
    at_end = edges >= src_len
    idx[at_end] = src_len
    frac[at_end] = 0.0

    integral = prefix[idx].copy()
    interior = ~at_end
    if np.any(interior):
        i_int = idx[interior]
        f_int = frac[interior].reshape((-1,) + (1,) * len(tail_shape))
        integral[interior] += f_int * arr_moved[i_int]

    out = (integral[1:] - integral[:-1]) / scale
    return np.moveaxis(out.astype(np.float32), 0, axis)


def area_downsample(img, dst_h, dst_w):
    """Exact 2D vectorized area downsample in linear float space."""
    lin = srgb_to_linear(img)
    down_y = _area_downsample_1d(lin, dst_h, axis=0)
    down_xy = _area_downsample_1d(down_y, dst_w, axis=1)
    return linear_to_srgb(down_xy)


def _smoothstep(edge0, edge1, x):
    t = np.clip((x - edge0) / max(edge1 - edge0, 1e-8), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def _feather_equirect_seam(img, feather_px=4):
    """Smoothly eliminate any 2D denoiser discrepancy across the periodic x=0/W-1 seam."""
    h, w, _ = img.shape
    out = img.copy()
    n = max(1, min(int(feather_px), w // 8))
    for k in range(n):
        # Cosine taper: at k=0 (outermost column), weight toward circular midpoint is 0.5.
        w_blend = 0.5 * math.cos((k / float(n)) * (math.pi * 0.5))
        left = out[:, k, :].copy()
        right = out[:, w - 1 - k, :].copy()
        avg = 0.5 * (left + right)
        out[:, k, :] = left * (1.0 - w_blend) + avg * w_blend
        out[:, w - 1 - k, :] = right * (1.0 - w_blend) + avg * w_blend
    return out


def remap_upper_hemisphere(full_sphere_srgb, haze_srgb, dst_w=SKY_HIGH_WIDTH, dst_h=SKY_HIGH_HEIGHT):
    """Resample upper hemisphere (0..90 deg) from full-sphere equirectangular image.

    Bottom row (row=0) corresponds to horizon (v=0 -> theta=0);
    top row (row=dst_h-1) corresponds to zenith (v=1 -> theta=pi/2).
    Matches src/mission-sky.js photographicBackdrop v = asin(clamp(y, 0, 1)) / (pi/2).
    """
    src_h, src_w, _ = full_sphere_srgb.shape
    src_lin = srgb_to_linear(_feather_equirect_seam(full_sphere_srgb, feather_px=4))

    # Row center coordinates: bottom row=0 -> v_out near 0, top row=dst_h-1 -> v_out near 1.
    v_out = (np.arange(dst_h, dtype=np.float32) + 0.5) / float(dst_h)
    v_src = 0.5 + 0.5 * v_out  # maps [0..1] upper hemisphere to [0.5..1.0] full sphere
    y_src = np.clip(v_src * float(src_h) - 0.5, 0.0, float(src_h - 1))

    y0 = np.floor(y_src).astype(np.int32)
    y1 = np.minimum(y0 + 1, src_h - 1)
    fy = (y_src - y0)[:, None, None]

    u_out = (np.arange(dst_w, dtype=np.float32) + 0.5) / float(dst_w)
    x_src = u_out * float(src_w) - 0.5
    x0 = np.floor(x_src).astype(np.int32) % src_w
    x1 = (x0 + 1) % src_w
    fx = (x_src - np.floor(x_src))[None, :, None]

    row0 = src_lin[y0[:, None], x0[None, :]] * (1.0 - fx) + src_lin[y0[:, None], x1[None, :]] * fx
    row1 = src_lin[y1[:, None], x0[None, :]] * (1.0 - fx) + src_lin[y1[:, None], x1[None, :]] * fx
    hemi_lin = row0 * (1.0 - fy) + row1 * fy

    # Subtle horizon haze blend on bottom 3% toward biome authored fog color.
    haze_lin = np.array([_srgb_to_linear_scalar(c) for c in haze_srgb], dtype=np.float32)[None, None, :]
    h_blend = _smoothstep(0.0, 0.03, v_out)[:, None, None]
    # Preserve atmospheric gradient while grounding the bottom horizon seam smoothly.
    h_weight = 0.35 + 0.65 * h_blend
    hemi_lin = haze_lin * (1.0 - h_weight) + hemi_lin * h_weight

    # Smooth zenith cap on top 3% converging azimuthally so polar banking has zero pinch.
    z_blend = _smoothstep(0.97, 1.0, v_out)[:, None, None]
    row_means = hemi_lin.mean(axis=1, keepdims=True)
    top_cap_mean = row_means[-max(2, dst_h // 64) :, :, :].mean(axis=0, keepdims=True)
    zenith_target = row_means * (1.0 - z_blend * 0.5) + top_cap_mean * (z_blend * 0.5)
    hemi_lin = hemi_lin * (1.0 - z_blend) + zenith_target * z_blend

    out_srgb = linear_to_srgb(hemi_lin)
    out_srgb = _feather_equirect_seam(out_srgb, feather_px=6)
    return out_srgb


def enforce_u8_wrap_delta(srgb_float, max_delta=1):
    """Quantize to uint8 and verify/enforce horizontal periodic wrap delta < 2/255."""
    u8 = np.clip(np.rint(srgb_float * 255.0), 0, 255).astype(np.uint8)
    diff = np.abs(u8[:, 0, :].astype(np.int16) - u8[:, -1, :].astype(np.int16))
    if int(diff.max()) > int(max_delta):
        mid = np.rint(0.5 * (u8[:, 0, :].astype(np.float32) + u8[:, -1, :].astype(np.float32))).astype(np.uint8)
        u8[:, 0, :] = mid
        u8[:, -1, :] = mid
    final_delta = int(np.abs(u8[:, 0, :].astype(np.int16) - u8[:, -1, :].astype(np.int16)).max())
    if final_delta >= 2:
        raise RuntimeError(f"Sky wrap edge delta {final_delta}/255 exceeds <2/255 limit")
    return u8, final_delta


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


def _save_rgb_webp(path, u8_rgb, quality):
    """Save a uint8 (H, W, 3) bottom-up sRGB array to RGB WebP without PIL."""
    out_path = Path(path)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    h, w, c = u8_rgb.shape
    if c != 3:
        raise ValueError(f"Expected (H, W, 3) RGB array, got {u8_rgb.shape}")

    alpha = np.ones((h, w, 1), dtype=np.float32)
    rgba = np.ascontiguousarray(np.concatenate([u8_rgb.astype(np.float32) / 255.0, alpha], axis=2), dtype=np.float32)

    img = bpy.data.images.new(
        name="__sky_tmp_webp__",
        width=w,
        height=h,
        alpha=False,
        float_buffer=False,
    )
    scene = bpy.context.scene
    img_settings = scene.render.image_settings
    prev_fmt = img_settings.file_format
    prev_mode = img_settings.color_mode
    prev_quality = getattr(img_settings, "quality", 90)
    prev_rx = scene.render.resolution_x
    prev_ry = scene.render.resolution_y
    prev_pct = scene.render.resolution_percentage
    try:
        try:
            img.colorspace_settings.name = "sRGB"
        except TypeError:
            pass
        img.pixels.foreach_set(rgba.ravel())
        img_settings.file_format = "WEBP"
        img_settings.color_mode = "RGB"
        if hasattr(img_settings, "quality"):
            img_settings.quality = int(quality)
        scene.render.resolution_x = w
        scene.render.resolution_y = h
        scene.render.resolution_percentage = 100
        with _neutral_color_management(scene):
            img.save_render(str(out_path), scene=scene)
    finally:
        scene.render.resolution_x = prev_rx
        scene.render.resolution_y = prev_ry
        scene.render.resolution_percentage = prev_pct
        img_settings.file_format = prev_fmt
        img_settings.color_mode = prev_mode
        if hasattr(img_settings, "quality"):
            img_settings.quality = prev_quality
        bpy.data.images.remove(img)
    return out_path


def _load_image_numpy(filepath, colorspace="sRGB"):
    img = bpy.data.images.load(str(filepath), check_existing=False)
    try:
        try:
            img.colorspace_settings.name = colorspace
        except TypeError:
            pass
        w, h = img.size[0], img.size[1]
        buf = np.empty(w * h * 4, dtype=np.float32)
        img.pixels.foreach_get(buf)
        return buf.reshape((h, w, 4)).copy()
    finally:
        bpy.data.images.remove(img)


def _purge_scene_and_worlds():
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

    scene = bpy.context.scene
    if scene is not None:
        scene.world = None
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
    if hasattr(scene.cycles, "denoising_input_passes"):
        try:
            scene.cycles.denoising_input_passes = "RGB_ALBEDO_NORMAL"
        except TypeError:
            pass
    scene.cycles.adaptive_threshold = 0.015
    scene.cycles.max_bounces = 8
    scene.cycles.diffuse_bounces = 3
    scene.cycles.glossy_bounces = 3
    scene.cycles.transmission_bounces = 2
    scene.cycles.transparent_max_bounces = 8
    scene.cycles.volume_bounces = 2
    if hasattr(scene.cycles, "volume_step_rate"):
        scene.cycles.volume_step_rate = 0.45
    if hasattr(scene.cycles, "volume_max_steps"):
        scene.cycles.volume_max_steps = 192


def _set_seed(seed):
    if _common is not None and hasattr(_common, "set_seed"):
        return _common.set_seed(seed)
    s = int(seed)
    random.seed(s)
    np.random.seed(s)
    if bpy.context.scene is not None and hasattr(bpy.context.scene, "cycles"):
        bpy.context.scene.cycles.seed = s
    return np.random.default_rng(s)


def _create_equirect_camera(name="SkyCam"):
    cam_data = bpy.data.cameras.new(name=name)
    cam_data.type = "PANO"
    cam_data.panorama_type = "EQUIRECTANGULAR"
    cam_data.clip_start = 0.1
    cam_data.clip_end = 2000.0
    cam_obj = bpy.data.objects.new(name=name, object_data=cam_data)
    bpy.context.scene.collection.objects.link(cam_obj)
    cam_obj.location = (0.0, 0.0, 2.0)
    cam_obj.rotation_euler = (math.pi * 0.5, 0.0, -math.pi * 0.5)
    bpy.context.scene.camera = cam_obj
    return cam_obj


def _calibrate_tex_sky_azimuth(tmp_dir):
    """Empirically calibrate ShaderNodeTexSky.sun_rotation vs world XY azimuth once."""
    _purge_scene_and_worlds()
    scene = bpy.context.scene
    _init_optix(scene, samples=1)
    scene.cycles.use_adaptive_sampling = False
    scene.cycles.use_denoising = False

    cam_obj = _create_equirect_camera("SkyCalibCam")
    cam_obj.rotation_euler = (math.pi * 0.5, 0.0, -math.pi * 0.5)

    world = bpy.data.worlds.new("SkyCalibWorld")
    world.use_nodes = True
    nt = world.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputWorld")
    bg = nt.nodes.new("ShaderNodeBackground")
    sky = nt.nodes.new("ShaderNodeTexSky")
    sky.sky_type = "MULTIPLE_SCATTERING"
    if hasattr(sky, "sun_disc"):
        sky.sun_disc = True
    if hasattr(sky, "sun_size"):
        sky.sun_size = math.radians(10.0)
    if hasattr(sky, "sun_intensity"):
        sky.sun_intensity = 4.0
    sky.sun_elevation = math.radians(22.0)
    nt.links.new(sky.outputs["Color"], bg.inputs["Color"])
    nt.links.new(bg.outputs["Background"], out.inputs["Surface"])
    scene.world = world

    scene.render.resolution_x = 64
    scene.render.resolution_y = 32
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "HDR"
    scene.render.image_settings.color_mode = "RGB"

    def _measure_three_azimuth(rot_rad):
        sky.sun_rotation = rot_rad
        probe_path = Path(tmp_dir) / f"calib_{rot_rad:.3f}.hdr"
        scene.render.filepath = str(probe_path)
        bpy.ops.render.render(write_still=True)
        arr = _load_image_numpy(probe_path, colorspace="Non-Color")[:, :, :3]
        lum = arr.sum(axis=2)
        # Upper hemisphere rows only.
        upper = lum[16:, :]
        ry, rx = np.unravel_index(int(np.argmax(upper)), upper.shape)
        # In Three.js equirectUv: u = atan2(z_t, x_t)/(2*pi) + 0.5; Blender XY is (x_t, -z_t).
        u_peak = (rx + 0.5) / 64.0
        az_three = (u_peak - 0.5) * (2.0 * math.pi)
        az_blender = -az_three
        return az_blender

    try:
        az0 = _measure_three_azimuth(0.0)
        az90 = _measure_three_azimuth(math.pi * 0.5)
        # Snap base_az to nearest pi/2 and sign to +1 or -1.
        base_az = round(az0 / (math.pi * 0.5)) * (math.pi * 0.5)
        delta = math.atan2(math.sin(az90 - az0), math.cos(az90 - az0))
        sign = 1.0 if delta >= 0.0 else -1.0
        return base_az, sign
    except Exception:
        # Standard Blender convention: sun_rotation=0 points toward -Y (-pi/2), clockwise (-1).
        return -math.pi * 0.5, -1.0
    finally:
        _purge_scene_and_worlds()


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


def _world_math_node(nt, op, v0=None, v1=None):
    n = nt.nodes.new("ShaderNodeMath")
    n.operation = op
    if v0 is not None:
        n.inputs[0].default_value = float(v0)
    if v1 is not None:
        n.inputs[1].default_value = float(v1)
    return n


def _world_vec_node(nt, op, v0=None, v1=None):
    n = nt.nodes.new("ShaderNodeVectorMath")
    n.operation = op
    if v0 is not None:
        n.inputs[0].default_value = tuple(v0)
    if v1 is not None:
        n.inputs[1].default_value = tuple(v1)
    return n


def _mix_rgb_node(nt, factor=0.5, col_a=(0, 0, 0), col_b=(1, 1, 1)):
    n = nt.nodes.new("ShaderNodeMix")
    n.data_type = "RGBA"
    n.blend_type = "MIX"
    n.clamp_factor = True
    _in(n, "Factor").default_value = float(factor)
    _in(n, "A").default_value = (*col_a, 1.0)
    _in(n, "B").default_value = (*col_b, 1.0)
    return n


def _build_biome_world(kind, profile, sky_calib):
    """Create physical Multiple-Scattering Nishita + biome sky/ground world shader."""
    fx, fy, fz = profile["from"]
    # Three.js (X, Y_up, Z) -> Blender (X, -Z, Y_up)
    sx, sy, sz = fx, -fz, fy
    s_len = math.sqrt(sx * sx + sy * sy + sz * sz)
    sun_dir = (sx / s_len, sy / s_len, sz / s_len)
    sun_elev = math.asin(max(-1.0, min(1.0, sun_dir[2])))
    theta_b = math.atan2(sun_dir[1], sun_dir[0])
    base_az, az_sign = sky_calib
    sun_rot = az_sign * (theta_b - base_az)

    world = bpy.data.worlds.new(name=f"SkyWorld_{kind}")
    world.use_nodes = True
    nt = world.node_tree
    nt.nodes.clear()
    links = nt.links

    out = nt.nodes.new("ShaderNodeOutputWorld")
    out.location = (1100, 0)
    bg = nt.nodes.new("ShaderNodeBackground")
    bg.location = (900, 0)
    bg.inputs["Strength"].default_value = 1.0
    links.new(bg.outputs["Background"], out.inputs["Surface"])

    # World ray direction D = normalize(TexCoord.Generated).
    tc = nt.nodes.new("ShaderNodeTexCoord")
    tc.location = (-900, 0)
    d_norm = _world_vec_node(nt, "NORMALIZE")
    d_norm.location = (-720, 0)
    links.new(tc.outputs["Generated"], d_norm.inputs[0])

    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    sep.location = (-540, 120)
    links.new(d_norm.outputs["Vector"], sep.inputs["Vector"])

    # Physical Multiple-Scattering sky (sun_disc disabled so Night Chopper moon/stars stay clean).
    sky = nt.nodes.new("ShaderNodeTexSky")
    sky.location = (-540, 420)
    sky.sky_type = "MULTIPLE_SCATTERING"
    if hasattr(sky, "sun_disc"):
        sky.sun_disc = False
    if hasattr(sky, "sun_elevation"):
        sky.sun_elevation = max(math.radians(3.0), sun_elev) if profile["stars"] > 0.1 else sun_elev
    if hasattr(sky, "sun_rotation"):
        sky.sun_rotation = sun_rot
    if hasattr(sky, "altitude"):
        sky.altitude = float(profile["altitude"])
    if hasattr(sky, "air_density"):
        sky.air_density = float(profile["air_density"])
    if hasattr(sky, "dust_density"):
        sky.dust_density = float(profile["dust_density"])
    if hasattr(sky, "ozone_density"):
        sky.ozone_density = float(profile["ozone_density"])
    if hasattr(sky, "sun_intensity"):
        sky.sun_intensity = 1.0

    # Clamp Nishita atmospheric scatter scale to keep biome exposure consistent.
    sky_gain = _world_vec_node(nt, "SCALE")
    _in(sky_gain, "Scale").default_value = 0.085
    links.new(sky.outputs["Color"], sky_gain.inputs[0])

    # Analytic biome upper-hemisphere gradient matching src/mission-lighting.js.
    u_elev = _world_math_node(nt, "MAXIMUM", v1=0.0)
    links.new(sep.outputs["Z"], u_elev.inputs[0])
    alt_pow = _world_math_node(nt, "POWER", v1=0.58)
    links.new(u_elev.outputs["Value"], alt_pow.inputs[0])

    sky_lin = _hex_to_linear(profile["sky"])
    haze_lin = _hex_to_linear(profile["haze"])
    glow_lin = _hex_to_linear(profile["glow"])
    key_lin = _hex_to_linear(profile["key"])
    bounce_lin = _hex_to_linear(profile["bounce"])

    grad_mix = _mix_rgb_node(nt, 0.0, haze_lin, sky_lin)
    links.new(alt_pow.outputs["Value"], _in(grad_mix, "Factor"))

    # Blend Nishita scattering with biome gradient.
    sky_blend = _mix_rgb_node(nt, profile["sky_mix"])
    links.new(_out(grad_mix, "Result"), _in(sky_blend, "A"))
    links.new(_out(sky_gain, "Vector"), _in(sky_blend, "B"))

    # Directional Mie aureole + horizon glow toward sun_dir (no hard disc).
    dot_sun = _world_vec_node(nt, "DOT_PRODUCT", v1=sun_dir)
    links.new(d_norm.outputs["Vector"], dot_sun.inputs[0])
    toward = _world_math_node(nt, "MAXIMUM", v1=0.0)
    links.new(dot_sun.outputs["Value"], toward.inputs[0])

    pow_broad = _world_math_node(nt, "POWER", v1=14.0)
    links.new(toward.outputs["Value"], pow_broad.inputs[0])
    pow_peak = _world_math_node(nt, "POWER", v1=180.0)
    links.new(toward.outputs["Value"], pow_peak.inputs[0])

    # Horizon glow term: exp(-u_elev * 4.4) * pow(toward, 3.0) * glow_strength
    neg_elev = _world_math_node(nt, "MULTIPLY", v1=-4.4)
    links.new(u_elev.outputs["Value"], neg_elev.inputs[0])
    exp_h = _world_math_node(nt, "EXPONENT")
    links.new(neg_elev.outputs["Value"], exp_h.inputs[0])
    pow_3 = _world_math_node(nt, "POWER", v1=3.0)
    links.new(toward.outputs["Value"], pow_3.inputs[0])
    h_glow_fac = _world_math_node(nt, "MULTIPLY")
    links.new(exp_h.outputs["Value"], h_glow_fac.inputs[0])
    links.new(pow_3.outputs["Value"], h_glow_fac.inputs[1])
    h_glow_scaled = _world_math_node(nt, "MULTIPLY", v1=profile["glow_strength"] * 0.48)
    links.new(h_glow_fac.outputs["Value"], h_glow_scaled.inputs[0])

    h_glow_vec = _world_vec_node(nt, "SCALE", v0=glow_lin)
    links.new(h_glow_scaled.outputs["Value"], _in(h_glow_vec, "Scale"))

    # Combine crisp directional atmospheric opening + tight HDR peak for IBL probe.
    broad_s = _world_math_node(nt, "MULTIPLY", v1=0.14 + 0.14 * profile["glow_strength"])
    links.new(pow_broad.outputs["Value"], broad_s.inputs[0])
    peak_s = _world_math_node(nt, "MULTIPLY", v1=float(profile["hdr_peak"]))
    peak_s.name = "HdrSunPeakScale"
    links.new(pow_peak.outputs["Value"], peak_s.inputs[0])
    sun_sum = _world_math_node(nt, "ADD")
    links.new(broad_s.outputs["Value"], sun_sum.inputs[0])
    links.new(peak_s.outputs["Value"], sun_sum.inputs[1])

    sun_vec = _world_vec_node(nt, "SCALE", v0=key_lin)
    links.new(sun_sum.outputs["Value"], _in(sun_vec, "Scale"))

    upper_plus_glow = _world_vec_node(nt, "ADD")
    links.new(_out(sky_blend, "Result"), upper_plus_glow.inputs[0])
    links.new(_out(h_glow_vec, "Vector"), upper_plus_glow.inputs[1])

    upper_total = _world_vec_node(nt, "ADD")
    links.new(_out(upper_plus_glow, "Vector"), upper_total.inputs[0])
    links.new(_out(sun_vec, "Vector"), upper_total.inputs[1])

    # Crisp pinpoint Voronoi starfield on night/twilight skies (masked above horizon)
    if float(profile["stars"]) > 0.04:
        vor = nt.nodes.new("ShaderNodeTexVoronoi")
        vor.feature = "F1"
        vor.inputs["Scale"].default_value = 92.0
        links.new(d_norm.outputs["Vector"], vor.inputs["Vector"])

        star_pt = nt.nodes.new("ShaderNodeMapRange")
        star_pt.clamp = True
        star_pt.inputs["From Min"].default_value = 0.055
        star_pt.inputs["From Max"].default_value = 0.010
        star_pt.inputs["To Min"].default_value = 0.0
        star_pt.inputs["To Max"].default_value = 1.0
        links.new(vor.outputs["Distance"], star_pt.inputs["Value"])

        star_mask = nt.nodes.new("ShaderNodeMapRange")
        star_mask.clamp = True
        star_mask.interpolation_type = "SMOOTHSTEP"
        star_mask.inputs["From Min"].default_value = 0.04
        star_mask.inputs["From Max"].default_value = 0.24
        links.new(u_elev.outputs["Value"], star_mask.inputs["Value"])

        star_gain = _world_math_node(nt, "MULTIPLY")
        links.new(star_pt.outputs["Result"], star_gain.inputs[0])
        links.new(star_mask.outputs["Result"], star_gain.inputs[1])

        star_power = _world_math_node(nt, "MULTIPLY", v1=0.65 + 1.45 * float(profile["stars"]))
        links.new(star_gain.outputs["Value"], star_power.inputs[0])

        star_vec = _world_vec_node(nt, "SCALE", v0=(0.86, 0.92, 1.0))
        links.new(star_power.outputs["Value"], _in(star_vec, "Scale"))

        upper_with_stars = _world_vec_node(nt, "ADD")
        links.new(_out(upper_total, "Vector"), upper_with_stars.inputs[0])
        links.new(_out(star_vec, "Vector"), upper_with_stars.inputs[1])
        upper_total = upper_with_stars

    # Organic localized polar aurora veil for subpolar glacier & snow maps
    if kind in ("glacier", "snow"):
        aur_warp = nt.nodes.new("ShaderNodeTexNoise")
        aur_warp.inputs["Scale"].default_value = 2.2
        aur_warp.inputs["Detail"].default_value = 4.0
        aur_warp.inputs["Roughness"].default_value = 0.55
        links.new(d_norm.outputs["Vector"], aur_warp.inputs["Vector"])

        aur_bias = _world_math_node(nt, "SUBTRACT", v1=0.5)
        links.new(aur_warp.outputs["Fac"], aur_bias.inputs[0])
        aur_amp = _world_math_node(nt, "MULTIPLY", v1=0.24)
        links.new(aur_bias.outputs["Value"], aur_amp.inputs[0])
        aur_elev_w = _world_math_node(nt, "ADD")
        links.new(u_elev.outputs["Value"], aur_elev_w.inputs[0])
        links.new(aur_amp.outputs["Value"], aur_elev_w.inputs[1])

        aur_off = _world_math_node(nt, "SUBTRACT", v1=0.28)
        links.new(aur_elev_w.outputs["Value"], aur_off.inputs[0])
        aur_dist = _world_math_node(nt, "ABSOLUTE")
        links.new(aur_off.outputs["Value"], aur_dist.inputs[0])

        aur_ribbon = nt.nodes.new("ShaderNodeMapRange")
        aur_ribbon.clamp = True
        aur_ribbon.interpolation_type = "SMOOTHSTEP"
        aur_ribbon.inputs["From Min"].default_value = 0.0
        aur_ribbon.inputs["From Max"].default_value = 0.15
        aur_ribbon.inputs["To Min"].default_value = 1.0
        aur_ribbon.inputs["To Max"].default_value = 0.0
        links.new(aur_dist.outputs["Value"], aur_ribbon.inputs["Value"])

        aur_ray_map = nt.nodes.new("ShaderNodeMapping")
        aur_ray_map.inputs["Scale"].default_value = (9.5, 9.5, 0.65)
        links.new(d_norm.outputs["Vector"], aur_ray_map.inputs["Vector"])

        aur_ray_noise = nt.nodes.new("ShaderNodeTexNoise")
        aur_ray_noise.inputs["Scale"].default_value = 1.6
        aur_ray_noise.inputs["Detail"].default_value = 5.0
        aur_ray_noise.inputs["Roughness"].default_value = 0.6
        links.new(aur_ray_map.outputs["Vector"], aur_ray_noise.inputs["Vector"])

        aur_ray = nt.nodes.new("ShaderNodeMapRange")
        aur_ray.clamp = True
        aur_ray.interpolation_type = "SMOOTHSTEP"
        aur_ray.inputs["From Min"].default_value = 0.36
        aur_ray.inputs["From Max"].default_value = 0.84
        aur_ray.inputs["To Min"].default_value = 0.0
        aur_ray.inputs["To Max"].default_value = 1.0
        links.new(aur_ray_noise.outputs["Fac"], aur_ray.inputs["Value"])

        aur_az = nt.nodes.new("ShaderNodeMapRange")
        aur_az.clamp = True
        aur_az.interpolation_type = "SMOOTHSTEP"
        aur_az.inputs["From Min"].default_value = -0.15
        aur_az.inputs["From Max"].default_value = 0.55
        aur_az.inputs["To Min"].default_value = 0.0
        aur_az.inputs["To Max"].default_value = 1.0
        links.new(sep.outputs["Y"], aur_az.inputs["Value"])

        aur_lo = nt.nodes.new("ShaderNodeMapRange")
        aur_lo.clamp = True
        aur_lo.interpolation_type = "SMOOTHSTEP"
        aur_lo.inputs["From Min"].default_value = 0.10
        aur_lo.inputs["From Max"].default_value = 0.22
        aur_lo.inputs["To Min"].default_value = 0.0
        aur_lo.inputs["To Max"].default_value = 1.0
        links.new(u_elev.outputs["Value"], aur_lo.inputs["Value"])

        aur_hi = nt.nodes.new("ShaderNodeMapRange")
        aur_hi.clamp = True
        aur_hi.interpolation_type = "SMOOTHSTEP"
        aur_hi.inputs["From Min"].default_value = 0.60
        aur_hi.inputs["From Max"].default_value = 0.85
        aur_hi.inputs["To Min"].default_value = 1.0
        aur_hi.inputs["To Max"].default_value = 0.0
        links.new(u_elev.outputs["Value"], aur_hi.inputs["Value"])

        aur_m1 = _world_math_node(nt, "MULTIPLY")
        links.new(aur_ribbon.outputs["Result"], aur_m1.inputs[0])
        links.new(aur_ray.outputs["Result"], aur_m1.inputs[1])

        aur_m2 = _world_math_node(nt, "MULTIPLY")
        links.new(aur_az.outputs["Result"], aur_m2.inputs[0])
        links.new(aur_lo.outputs["Result"], aur_m2.inputs[1])

        aur_m3 = _world_math_node(nt, "MULTIPLY")
        links.new(aur_m1.outputs["Value"], aur_m3.inputs[0])
        links.new(aur_m2.outputs["Value"], aur_m3.inputs[1])

        aur_m4 = _world_math_node(nt, "MULTIPLY")
        links.new(aur_m3.outputs["Value"], aur_m4.inputs[0])
        links.new(aur_hi.outputs["Result"], aur_m4.inputs[1])

        aur_peak = _world_math_node(nt, "MULTIPLY", v1=0.38 if kind == "glacier" else 0.19)
        links.new(aur_m4.outputs["Value"], aur_peak.inputs[0])

        aur_vec = _world_vec_node(nt, "SCALE", v0=(0.14, 0.92, 0.68))
        links.new(aur_peak.outputs["Value"], _in(aur_vec, "Scale"))

        upper_with_aur = _world_vec_node(nt, "ADD")
        links.new(_out(upper_total, "Vector"), upper_with_aur.inputs[0])
        links.new(_out(aur_vec, "Vector"), upper_with_aur.inputs[1])
        upper_total = upper_with_aur

    # Lower hemisphere (dz < 0) bounce radiance for full-sphere HDR IBL probe.
    neg_z = _world_math_node(nt, "MULTIPLY", v1=-1.0)
    links.new(sep.outputs["Z"], neg_z.inputs[0])
    d_below = _world_math_node(nt, "MAXIMUM", v1=0.0)
    links.new(neg_z.outputs["Value"], d_below.inputs[0])
    below_norm = _world_math_node(nt, "DIVIDE", v1=0.68)
    links.new(d_below.outputs["Value"], below_norm.inputs[0])
    below_clamp = _world_math_node(nt, "MINIMUM", v1=1.0)
    links.new(below_norm.outputs["Value"], below_clamp.inputs[0])

    g_rad = float(profile["ground_radiance"])
    u_glow = float(profile["under_glow"])
    nadir_col = (
        bounce_lin[0] * g_rad * 1.45 + glow_lin[0] * u_glow * 1.55,
        bounce_lin[1] * g_rad * 1.45 + glow_lin[1] * u_glow * 1.55,
        bounce_lin[2] * g_rad * 1.45 + glow_lin[2] * u_glow * 1.55,
    )
    haze_dim = tuple(c * 0.92 for c in haze_lin)
    lower_mix = _mix_rgb_node(nt, 0.0, haze_dim, nadir_col)
    links.new(below_clamp.outputs["Value"], _in(lower_mix, "Factor"))

    # Smooth equator blend (-0.015 .. +0.015) between lower bounce and upper sky.
    hemi_ramp = nt.nodes.new("ShaderNodeMapRange")
    hemi_ramp.clamp = True
    hemi_ramp.interpolation_type = "SMOOTHSTEP"
    hemi_ramp.inputs["From Min"].default_value = -0.015
    hemi_ramp.inputs["From Max"].default_value = 0.015
    hemi_ramp.inputs["To Min"].default_value = 0.0
    hemi_ramp.inputs["To Max"].default_value = 1.0
    links.new(sep.outputs["Z"], hemi_ramp.inputs["Value"])

    final_mix = _mix_rgb_node(nt, 0.0)
    links.new(hemi_ramp.outputs["Result"], _in(final_mix, "Factor"))
    links.new(_out(lower_mix, "Result"), _in(final_mix, "A"))
    links.new(_out(upper_total, "Vector"), _in(final_mix, "B"))
    links.new(_out(final_mix, "Result"), bg.inputs["Color"])

    bpy.context.scene.world = world
    return world, sun_dir


def _build_cloud_dome(kind, profile, seed, sun_dir):
    """Build closed atmospheric volume dome shell above horizon z=3..80 with Principled Volume."""
    bm = bmesh.new()
    n_rings = 20
    n_seg = 64
    r_max = CLOUD_DOME_RADIUS

    def _heights(r):
        frac = min(1.0, r / r_max)
        # z = 12..80 overhead, smoothly curving down to z = 3..18 near rim r=380
        z_bot = 3.0 + 9.0 * (1.0 - frac * frac)
        z_top = 18.0 + 62.0 * (1.0 - frac * frac)
        return z_bot, z_top

    bot_center = bm.verts.new((0.0, 0.0, _heights(0.0)[0]))
    top_center = bm.verts.new((0.0, 0.0, _heights(0.0)[1]))
    bot_rings = []
    top_rings = []

    for ri in range(1, n_rings + 1):
        # Concentrate rings toward horizon for crisp silhouette curvature.
        t = ri / float(n_rings)
        r = r_max * (t ** 1.25)
        zb, zt = _heights(r)
        b_ring = []
        t_ring = []
        for si in range(n_seg):
            ang = (si / float(n_seg)) * (2.0 * math.pi)
            x = r * math.cos(ang)
            y = r * math.sin(ang)
            b_ring.append(bm.verts.new((x, y, zb)))
            t_ring.append(bm.verts.new((x, y, zt)))
        bot_rings.append(b_ring)
        top_rings.append(t_ring)

    # Bottom cap fan + rings.
    for si in range(n_seg):
        sn = (si + 1) % n_seg
        bm.faces.new((bot_center, bot_rings[0][sn], bot_rings[0][si]))
        bm.faces.new((top_center, top_rings[0][si], top_rings[0][sn]))

    for ri in range(n_rings - 1):
        for si in range(n_seg):
            sn = (si + 1) % n_seg
            bm.faces.new((bot_rings[ri][si], bot_rings[ri][sn], bot_rings[ri + 1][sn], bot_rings[ri + 1][si]))
            bm.faces.new((top_rings[ri][si], top_rings[ri + 1][si], top_rings[ri + 1][sn], top_rings[ri][sn]))

    # Outer rim wall joining bottom and top at r=r_max.
    b_outer = bot_rings[-1]
    t_outer = top_rings[-1]
    for si in range(n_seg):
        sn = (si + 1) % n_seg
        bm.faces.new((b_outer[si], b_outer[sn], t_outer[sn], t_outer[si]))

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name=f"CloudDomeMesh_{kind}")
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name=f"CloudDome_{kind}", object_data=mesh)
    bpy.context.scene.collection.objects.link(obj)

    # Volumetric cloud material: Principled Volume driven by 3D multi-octave Noise + Gradient horizon fade.
    mat = bpy.data.materials.new(name=f"CloudVolMat_{kind}")
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    links = nt.links

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    out.location = (980, 0)
    pv = nt.nodes.new("ShaderNodeVolumePrincipled")
    pv.location = (680, 0)
    links.new(pv.outputs["Volume"], out.inputs["Volume"])

    cloud_light = _hex_to_linear(profile["cloud_light"])
    cloud_shade = _hex_to_linear(profile["cloud_shade"])
    glow_lin = _hex_to_linear(profile["glow"])

    pv.inputs["Anisotropy"].default_value = 0.74
    pv.inputs["Absorption Color"].default_value = (
        cloud_shade[0] * 0.52 + 0.16,
        cloud_shade[1] * 0.52 + 0.16,
        cloud_shade[2] * 0.52 + 0.16,
        1.0,
    )

    # World Position coordinates so 360-deg wrap has zero UV discontinuity.
    geom = nt.nodes.new("ShaderNodeNewGeometry")
    geom.location = (-950, 0)
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    sep.location = (-740, -140)
    links.new(geom.outputs["Position"], sep.inputs["Vector"])

    # Compute horizontal distance squared r2 = (x^2 + y^2) / r_max^2 and shell height h_frac.
    x2 = _world_math_node(nt, "MULTIPLY")
    links.new(sep.outputs["X"], x2.inputs[0])
    links.new(sep.outputs["X"], x2.inputs[1])
    y2 = _world_math_node(nt, "MULTIPLY")
    links.new(sep.outputs["Y"], y2.inputs[0])
    links.new(sep.outputs["Y"], y2.inputs[1])
    xy2 = _world_math_node(nt, "ADD")
    links.new(x2.outputs["Value"], xy2.inputs[0])
    links.new(y2.outputs["Value"], xy2.inputs[1])
    r2_norm = _world_math_node(nt, "DIVIDE", v1=r_max * r_max)
    links.new(xy2.outputs["Value"], r2_norm.inputs[0])

    one_minus_r2 = _world_math_node(nt, "SUBTRACT", v0=1.0)
    links.new(r2_norm.outputs["Value"], one_minus_r2.inputs[1])
    omr2_clamp = _world_math_node(nt, "MAXIMUM", v1=0.0)
    links.new(one_minus_r2.outputs["Value"], omr2_clamp.inputs[0])

    # z_bot = 3 + 9*(1-r2), z_top = 18 + 62*(1-r2) -> thick = 15 + 53*(1-r2)
    zb_part = _world_math_node(nt, "MULTIPLY", v1=9.0)
    links.new(omr2_clamp.outputs["Value"], zb_part.inputs[0])
    zb = _world_math_node(nt, "ADD", v1=3.0)
    links.new(zb_part.outputs["Value"], zb.inputs[0])

    th_part = _world_math_node(nt, "MULTIPLY", v1=53.0)
    links.new(omr2_clamp.outputs["Value"], th_part.inputs[0])
    thick = _world_math_node(nt, "ADD", v1=15.0)
    links.new(th_part.outputs["Value"], thick.inputs[0])

    z_rel = _world_math_node(nt, "SUBTRACT")
    links.new(sep.outputs["Z"], z_rel.inputs[0])
    links.new(zb.outputs["Value"], z_rel.inputs[1])
    h_frac = _world_math_node(nt, "DIVIDE")
    links.new(z_rel.outputs["Value"], h_frac.inputs[0])
    links.new(thick.outputs["Value"], h_frac.inputs[1])

    # Vertical envelope inside shell: peaks mid-deck, fades to 0 at bottom/top boundary.
    h_bot_fade = nt.nodes.new("ShaderNodeMapRange")
    h_bot_fade.clamp = True
    h_bot_fade.interpolation_type = "SMOOTHSTEP"
    h_bot_fade.inputs["From Min"].default_value = 0.02
    h_bot_fade.inputs["From Max"].default_value = 0.25
    links.new(h_frac.outputs["Value"], h_bot_fade.inputs["Value"])

    h_top_fade = nt.nodes.new("ShaderNodeMapRange")
    h_top_fade.clamp = True
    h_top_fade.interpolation_type = "SMOOTHSTEP"
    h_top_fade.inputs["From Min"].default_value = 0.45
    h_top_fade.inputs["From Max"].default_value = 0.96
    h_top_fade.inputs["To Min"].default_value = 1.0
    h_top_fade.inputs["To Max"].default_value = 0.0
    links.new(h_frac.outputs["Value"], h_top_fade.inputs["Value"])

    v_env = _world_math_node(nt, "MULTIPLY")
    links.new(h_bot_fade.outputs["Result"], v_env.inputs[0])
    links.new(h_top_fade.outputs["Result"], v_env.inputs[1])

    # Horizon fade using ShaderNodeTexGradient (QUADRATIC_SPHERE) scaled over dome radius.
    grad_map = nt.nodes.new("ShaderNodeMapping")
    grad_map.location = (-740, -420)
    grad_map.inputs["Location"].default_value = (0.0, 0.0, -10.0 / r_max)
    grad_map.inputs["Scale"].default_value = (1.0 / r_max, 1.0 / r_max, 1.0 / 120.0)
    links.new(geom.outputs["Position"], grad_map.inputs["Vector"])

    grad = nt.nodes.new("ShaderNodeTexGradient")
    grad.location = (-520, -420)
    grad.gradient_type = "QUADRATIC_SPHERE"
    links.new(grad_map.outputs["Vector"], grad.inputs["Vector"])

    grad_fade = nt.nodes.new("ShaderNodeMapRange")
    grad_fade.clamp = True
    grad_fade.interpolation_type = "SMOOTHSTEP"
    grad_fade.inputs["From Min"].default_value = 0.01
    grad_fade.inputs["From Max"].default_value = 0.28
    links.new(grad.outputs["Fac"], grad_fade.inputs["Value"])

    # Quiet zenith fade near overhead pole so clouds open slightly and stay serene at zenith.
    z_clamp = _world_math_node(nt, "MAXIMUM", v1=1.0)
    links.new(sep.outputs["Z"], z_clamp.inputs[0])
    z2 = _world_math_node(nt, "MULTIPLY")
    links.new(z_clamp.outputs["Value"], z2.inputs[0])
    links.new(z_clamp.outputs["Value"], z2.inputs[1])
    tan2_theta = _world_math_node(nt, "DIVIDE")
    links.new(xy2.outputs["Value"], tan2_theta.inputs[0])
    links.new(z2.outputs["Value"], tan2_theta.inputs[1])
    zenith_fade = nt.nodes.new("ShaderNodeMapRange")
    zenith_fade.clamp = True
    zenith_fade.interpolation_type = "SMOOTHSTEP"
    zenith_fade.inputs["From Min"].default_value = 0.02
    zenith_fade.inputs["From Max"].default_value = 0.22
    zenith_fade.inputs["To Min"].default_value = 0.18
    zenith_fade.inputs["To Max"].default_value = 1.0
    links.new(tan2_theta.outputs["Value"], zenith_fade.inputs["Value"])

    # Primary 3D multi-octave cloud bank noise + secondary sheared cirrus noise.
    rng = np.random.default_rng(int(seed))
    off1 = tuple(float(v) for v in rng.uniform(-120.0, 120.0, size=3))
    off2 = tuple(float(v) for v in rng.uniform(-120.0, 120.0, size=3))
    sx_c, sy_c, sz_c = profile["cloud_scale"]

    map_main = nt.nodes.new("ShaderNodeMapping")
    map_main.location = (-740, 260)
    map_main.inputs["Location"].default_value = off1
    map_main.inputs["Scale"].default_value = (sx_c, sy_c, sz_c)
    links.new(geom.outputs["Position"], map_main.inputs["Vector"])

    noise_main = nt.nodes.new("ShaderNodeTexNoise")
    noise_main.location = (-520, 260)
    noise_main.noise_dimensions = "3D"
    noise_main.inputs["Scale"].default_value = 1.65
    noise_main.inputs["Detail"].default_value = 12.0
    noise_main.inputs["Roughness"].default_value = 0.66
    noise_main.inputs["Distortion"].default_value = 0.52
    links.new(map_main.outputs["Vector"], noise_main.inputs["Vector"])

    # Sculpted Worley/Voronoi cellular cumulus billows carved from main cloud deck
    vor_billow = nt.nodes.new("ShaderNodeTexVoronoi")
    vor_billow.location = (-520, 60)
    vor_billow.feature = "F1"
    vor_billow.inputs["Scale"].default_value = 3.6
    vor_billow.inputs["Randomness"].default_value = 0.88
    links.new(map_main.outputs["Vector"], vor_billow.inputs["Vector"])

    billow_carve = nt.nodes.new("ShaderNodeMapRange")
    billow_carve.clamp = True
    billow_carve.inputs["From Min"].default_value = 0.12
    billow_carve.inputs["From Max"].default_value = 0.88
    billow_carve.inputs["To Min"].default_value = 0.16
    billow_carve.inputs["To Max"].default_value = -0.14
    links.new(vor_billow.outputs["Distance"], billow_carve.inputs["Value"])

    cloud_sculpted = _world_math_node(nt, "ADD")
    links.new(noise_main.outputs["Fac"], cloud_sculpted.inputs[0])
    links.new(billow_carve.outputs["Result"], cloud_sculpted.inputs[1])

    map_cirrus = nt.nodes.new("ShaderNodeMapping")
    map_cirrus.location = (-740, 480)
    map_cirrus.inputs["Location"].default_value = off2
    map_cirrus.inputs["Scale"].default_value = (sx_c * 0.90, sy_c * 3.2, sz_c * 1.8)
    map_cirrus.inputs["Rotation"].default_value = (0.0, 0.0, float(rng.uniform(0.0, math.pi)))
    links.new(geom.outputs["Position"], map_cirrus.inputs["Vector"])

    noise_cirrus = nt.nodes.new("ShaderNodeTexNoise")
    noise_cirrus.location = (-520, 480)
    noise_cirrus.noise_dimensions = "3D"
    noise_cirrus.inputs["Scale"].default_value = 2.4
    noise_cirrus.inputs["Detail"].default_value = 10.0
    noise_cirrus.inputs["Roughness"].default_value = 0.62
    noise_cirrus.inputs["Distortion"].default_value = 1.05
    links.new(map_cirrus.outputs["Vector"], noise_cirrus.inputs["Vector"])

    mix_noise = _world_math_node(nt, "MULTIPLY_ADD")
    links.new(noise_cirrus.outputs["Fac"], mix_noise.inputs[0])
    mix_noise.inputs[1].default_value = float(profile["cirrus_weight"]) * 0.42
    links.new(cloud_sculpted.outputs["Value"], mix_noise.inputs[2])

    cover = float(profile["cloud_cover"])
    threshold = 0.68 - 0.32 * cover
    cloud_ramp = nt.nodes.new("ShaderNodeMapRange")
    cloud_ramp.clamp = True
    cloud_ramp.interpolation_type = "SMOOTHSTEP"
    cloud_ramp.inputs["From Min"].default_value = threshold
    cloud_ramp.inputs["From Max"].default_value = min(0.94, threshold + 0.12)
    links.new(mix_noise.outputs["Value"], cloud_ramp.inputs["Value"])

    # Combine cloud field * vertical height envelope * horizon gradient * zenith taper.
    d1 = _world_math_node(nt, "MULTIPLY")
    links.new(cloud_ramp.outputs["Result"], d1.inputs[0])
    links.new(v_env.outputs["Value"], d1.inputs[1])

    d2 = _world_math_node(nt, "MULTIPLY")
    links.new(d1.outputs["Value"], d2.inputs[0])
    links.new(grad_fade.outputs["Result"], d2.inputs[1])

    d3 = _world_math_node(nt, "MULTIPLY")
    links.new(d2.outputs["Value"], d3.inputs[0])
    links.new(zenith_fade.outputs["Result"], d3.inputs[1])

    # Subtle central cloud break around mission key bearing so HDR peak & silver-lining open cleanly.
    pos_from_cam = _world_vec_node(nt, "SUBTRACT", v1=(0.0, 0.0, 2.0))
    links.new(geom.outputs["Position"], pos_from_cam.inputs[0])
    dir_from_cam = _world_vec_node(nt, "NORMALIZE")
    links.new(_out(pos_from_cam, "Vector"), dir_from_cam.inputs[0])
    sun_dot = _world_vec_node(nt, "DOT_PRODUCT", v1=sun_dir)
    links.new(_out(dir_from_cam, "Vector"), sun_dot.inputs[0])
    sun_pos = _world_math_node(nt, "MAXIMUM", v1=0.0)
    links.new(sun_dot.outputs["Value"], sun_pos.inputs[0])
    sun_cone = _world_math_node(nt, "POWER", v1=12.0)
    links.new(sun_pos.outputs["Value"], sun_cone.inputs[0])
    break_fac = nt.nodes.new("ShaderNodeMapRange")
    break_fac.clamp = True
    break_fac.inputs["From Min"].default_value = 0.0
    break_fac.inputs["From Max"].default_value = 1.0
    break_fac.inputs["To Min"].default_value = 1.0
    break_fac.inputs["To Max"].default_value = 0.22
    links.new(sun_cone.outputs["Value"], break_fac.inputs["Value"])

    d4 = _world_math_node(nt, "MULTIPLY")
    links.new(d3.outputs["Value"], d4.inputs[0])
    links.new(break_fac.outputs["Result"], d4.inputs[1])

    density_gain = (0.058 + 0.105 * cover) * float(profile["cloud_opacity"])
    d_final = _world_math_node(nt, "MULTIPLY", v1=density_gain)
    links.new(d4.outputs["Value"], d_final.inputs[0])
    links.new(d_final.outputs["Value"], pv.inputs["Density"])

    # Albedo tint transitions from deeper cool cloud shade at bottom to crisp sunlit cloud light at top.
    shade_deep = tuple(c * 0.74 for c in cloud_shade)
    light_bright = tuple(min(1.0, c * 1.24) for c in cloud_light)
    col_mix = _mix_rgb_node(nt, 0.0, shade_deep, light_bright)
    links.new(h_frac.outputs["Value"], _in(col_mix, "Factor"))
    links.new(_out(col_mix, "Result"), pv.inputs["Color"])

    # Rich under-cloud warm glow for wildfire / volcanic caldera / city night glow.
    under_glow = float(profile["under_glow"])
    if under_glow > 0.0:
        under_ramp = nt.nodes.new("ShaderNodeMapRange")
        under_ramp.clamp = True
        under_ramp.interpolation_type = "SMOOTHSTEP"
        under_ramp.inputs["From Min"].default_value = 0.02
        under_ramp.inputs["From Max"].default_value = 0.45
        under_ramp.inputs["To Min"].default_value = 1.0
        under_ramp.inputs["To Max"].default_value = 0.0
        links.new(h_frac.outputs["Value"], under_ramp.inputs["Value"])

        e_mul = _world_math_node(nt, "MULTIPLY", v1=under_glow * 0.78)
        links.new(under_ramp.outputs["Result"], e_mul.inputs[0])
        e_dens = _world_math_node(nt, "MULTIPLY")
        links.new(e_mul.outputs["Value"], e_dens.inputs[0])
        links.new(cloud_ramp.outputs["Result"], e_dens.inputs[1])
        links.new(e_dens.outputs["Value"], pv.inputs["Emission Strength"])
        pv.inputs["Emission Color"].default_value = (*glow_lin, 1.0)
    else:
        pv.inputs["Emission Strength"].default_value = 0.0

    obj.data.materials.append(mat)
    return obj


def _add_sun_light(name, direction_from, color_linear, energy, angle_deg=6.0):
    ld = bpy.data.lights.new(name=name, type="SUN")
    ld.color = color_linear
    ld.energy = float(energy)
    ld.angle = math.radians(float(angle_deg))
    lo = bpy.data.objects.new(name=name, object_data=ld)
    bpy.context.scene.collection.objects.link(lo)
    # Sun light shines along local -Z.
    light_ray = mathutils.Vector((-direction_from[0], -direction_from[1], -direction_from[2])).normalized()
    lo.rotation_euler = light_ray.to_track_quat("-Z", "Y").to_euler()
    return lo


def _configure_view_transform(scene, preferred=("AgX", "Filmic", "Standard")):
    vs = scene.view_settings
    for vt in preferred:
        try:
            vs.view_transform = vt
            vs.look = "None"
            vs.exposure = 0.0
            vs.gamma = 1.0
            return vt
        except (TypeError, ValueError):
            continue
    return vs.view_transform


def bake_biome_sky(kind, out_dir, sky_calib, *, samples=48, hdr_samples=32, seed=42, tmp_dir=None):
    profile = BIOME_PROFILES[kind]
    skies_dir = Path(out_dir) / "textures" / "skies"
    skies_dir.mkdir(parents=True, exist_ok=True)

    _purge_scene_and_worlds()
    scene = bpy.context.scene
    biome_seed = int(seed) + sum((idx + 1) * ord(ch) for idx, ch in enumerate(kind))
    _set_seed(biome_seed)
    _init_optix(scene, samples=hdr_samples)

    _, sun_dir = _build_biome_world(kind, profile, sky_calib)
    _build_cloud_dome(kind, profile, seed=biome_seed, sun_dir=sun_dir)

    key_lin = _hex_to_linear(profile["key"])
    bounce_lin = _hex_to_linear(profile["bounce"])
    glow_lin = _hex_to_linear(profile["glow"])
    sun_energy = max(0.55, min(6.5, math.sqrt(max(0.25, profile["sun_radiance"])) * 1.45))
    _add_sun_light(f"SunKey_{kind}", sun_dir, key_lin, energy=sun_energy, angle_deg=6.5)

    bounce_col = (
        bounce_lin[0] * profile["ground_radiance"] + glow_lin[0] * profile["under_glow"] * 2.0,
        bounce_lin[1] * profile["ground_radiance"] + glow_lin[1] * profile["under_glow"] * 2.0,
        bounce_lin[2] * profile["ground_radiance"] + glow_lin[2] * profile["under_glow"] * 2.0,
    )
    _add_sun_light(f"GroundBounce_{kind}", (0.0, 0.0, -1.0), bounce_col, energy=1.15, angle_deg=45.0)

    cam_obj = _create_equirect_camera(f"SkyCam_{kind}")

    # Pass 1: Full-sphere 256x128 32-bit Radiance HDR IBL probe (Three.js world-aligned).
    hdr_path = skies_dir / f"{kind}-ibl.hdr"
    cam_obj.rotation_euler = (math.pi * 0.5, 0.0, -math.pi * 0.5)
    scene.cycles.samples = int(hdr_samples)
    scene.render.resolution_x = IBL_WIDTH
    scene.render.resolution_y = IBL_HEIGHT
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "HDR"
    scene.render.image_settings.color_mode = "RGB"
    scene.render.filepath = str(hdr_path)
    bpy.ops.render.render(write_still=True)

    hdr_pixels = _load_image_numpy(hdr_path, colorspace="Non-Color")[:, :, :3]
    hdr_max = float(np.max(hdr_pixels))
    if not np.isfinite(hdr_pixels).all() or hdr_max <= 1.0:
        raise RuntimeError(f"HDR probe {hdr_path} failed dynamic-range check (max={hdr_max:.3f})")

    # Pass 2: Full-sphere 2048x2048 equirectangular render rotated to sun azimuth (u=0.5).
    # Temper the tight HDR sun specular spike on the LDR backdrop so there is no artificial oval hotspot,
    # while keeping rich volumetric Mie scatter and silver-lined cloud rims.
    peak_node = scene.world.node_tree.nodes.get("HdrSunPeakScale") if scene.world and scene.world.node_tree else None
    if peak_node is not None:
        peak_node.inputs[1].default_value = float(profile["hdr_peak"]) * 0.14
    fx, _, fz = profile["from"]
    theta_sun = math.atan2(fz, fx)
    cam_obj.rotation_euler = (math.pi * 0.5, 0.0, -math.pi * 0.5 - theta_sun)

    scene.cycles.samples = int(samples)
    scene.render.resolution_x = SKY_HIGH_WIDTH
    scene.render.resolution_y = SKY_HIGH_WIDTH
    scene.render.resolution_percentage = 100
    _configure_view_transform(scene, ("AgX", "Filmic", "Standard"))

    work_dir = Path(tmp_dir) if tmp_dir is not None else skies_dir
    tmp_png = work_dir / f"__tmp_{kind}_2048.png"
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGB"
    scene.render.image_settings.color_depth = "16"
    scene.render.filepath = str(tmp_png)
    bpy.ops.render.render(write_still=True)

    full_srgb = _load_image_numpy(tmp_png, colorspace="sRGB")[:, :, :3]
    if tmp_png.exists():
        tmp_png.unlink()

    high_srgb = remap_upper_hemisphere(full_srgb, _hex_to_srgb(profile["haze"]), SKY_HIGH_WIDTH, SKY_HIGH_HEIGHT)
    high_u8, delta_high = enforce_u8_wrap_delta(high_srgb)
    high_path = skies_dir / f"{kind}.webp"
    _save_rgb_webp(high_path, high_u8, quality=84)

    low_srgb = area_downsample(high_u8.astype(np.float32) / 255.0, SKY_LOW_HEIGHT, SKY_LOW_WIDTH)
    low_srgb = _feather_equirect_seam(low_srgb, feather_px=4)
    low_u8, delta_low = enforce_u8_wrap_delta(low_srgb)
    low_path = skies_dir / f"{kind}-low.webp"
    _save_rgb_webp(low_path, low_u8, quality=80)

    _purge_scene_and_worlds()

    return {
        "kind": kind,
        "hdr": str(hdr_path),
        "hdr_bytes": hdr_path.stat().st_size,
        "hdr_max": hdr_max,
        "high": str(high_path),
        "high_bytes": high_path.stat().st_size,
        "high_wrap_delta": delta_high,
        "low": str(low_path),
        "low_bytes": low_path.stat().st_size,
        "low_wrap_delta": delta_low,
    }


def _parse_kinds(raw_kinds):
    if not raw_kinds:
        return list(BIOME_PROFILES.keys())
    kinds = []
    for item in raw_kinds:
        for part in item.split(","):
            k = part.strip()
            if k:
                if k not in BIOME_PROFILES:
                    raise ValueError(f"Unknown biome kind '{k}'. Valid: {', '.join(BIOME_PROFILES.keys())}")
                if k not in kinds:
                    kinds.append(k)
    return kinds


def _build_parser():
    parser = argparse.ArgumentParser(
        description="Bake Cycles OptiX 3D volumetric skies and 256x128 HDR IBL probes."
    )
    parser.add_argument(
        "--out-dir",
        default=str(REPO_ROOT / "src"),
        help="Root asset directory (writes under <out-dir>/textures/skies/)",
    )
    parser.add_argument(
        "--kinds",
        nargs="+",
        default=None,
        help="Optional subset of biome mapKinds (default: all 10 biomes)",
    )
    parser.add_argument(
        "--samples",
        type=int,
        default=48,
        help="Cycles OptiX samples for 2048x2048 sky backdrop pass (default: 48)",
    )
    parser.add_argument(
        "--hdr-samples",
        type=int,
        default=32,
        help="Cycles OptiX samples for 256x128 HDR IBL pass (default: 32)",
    )
    parser.add_argument(
        "--seed",
        type=int,
        default=42,
        help="Deterministic base seed (default: 42)",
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
    kinds = _parse_kinds(args.kinds)

    if bpy is None or bmesh is None or mathutils is None:
        raise RuntimeError("bake_skies_hdr.py must be executed inside Blender 5.2.2 LTS (blender -b --python ...)")

    with tempfile.TemporaryDirectory(prefix="nc_skies_bake_") as tmp_dir:
        sky_calib = _calibrate_tex_sky_azimuth(tmp_dir)
        print(f"TEX_SKY_CALIB base_az={math.degrees(sky_calib[0]):.1f}deg sign={sky_calib[1]:+.0f}")
        results = []
        for kind in kinds:
            info = bake_biome_sky(
                kind,
                args.out_dir,
                sky_calib,
                samples=args.samples,
                hdr_samples=args.hdr_samples,
                seed=args.seed,
                tmp_dir=tmp_dir,
            )
            results.append(info)
            print(
                f"SKY_OK {info['kind']}: "
                f"hdr={info['hdr_bytes']}B (max={info['hdr_max']:.2f}), "
                f"high={info['high_bytes']}B (wrap={info['high_wrap_delta']}/255), "
                f"low={info['low_bytes']}B (wrap={info['low_wrap_delta']}/255)"
            )

    total_hdr = sum(r["hdr_bytes"] for r in results)
    total_webp = sum(r["high_bytes"] + r["low_bytes"] for r in results)
    print(f"SKIES_DONE count={len(results)} hdr_total={total_hdr}B webp_total={total_webp}B")


if __name__ == "__main__":
    main()
