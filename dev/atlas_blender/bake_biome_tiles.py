"""Slice B6: Bake 6 seamless periodic 512x512 Cycles/OptiX PBR biome tile sets.

Outputs under <out-dir>/textures/atlas/ (default <repo>/src/textures/atlas/):
  - biome-<name>-{albedo,normal,orm}.webp for:
      asphalt, concrete, sandstone, snow, stone, basalt (18 files, 512x512)

Guarantees X/Y periodic seamlessness by evaluating 4D torus-mapped periodic
procedural relief across a 3x3 tiled high-poly grid and Selected-to-Active
baking onto a [0, 1]^2 low-poly plane in Cycles OptiX GPU, followed by hard
periodic boundary wrap verification before writing WebP.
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

import bmesh
import bpy
from mathutils import Vector
import numpy as np

SCRIPT_DIR = Path(__file__).resolve().parent
REPO_ROOT = SCRIPT_DIR.parents[1]
if str(SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPT_DIR))

import common as _common  # noqa: E402


TILE_SIZE = 768
BIOME_NAMES = ("asphalt", "concrete", "sandstone", "snow", "stone", "basalt")
MAX_TOTAL_BYTES = 1250 * 1024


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


@contextmanager
def _neutral_color_management(scene):
    ds = scene.display_settings
    vs = scene.view_settings
    prev = (ds.display_device, vs.view_transform, vs.look, vs.exposure, vs.gamma)
    try:
        ds.display_device = "sRGB"
        vs.view_transform = "Standard"
        vs.look = "None"
        vs.exposure = 0.0
        vs.gamma = 1.0
        yield
    finally:
        ds.display_device, vs.view_transform, vs.look, vs.exposure, vs.gamma = prev


def _periodic_fbm(u, v, octaves, freq_base, seed, anisotropy=(1.0, 1.0)):
    """Periodic Fourier + harmonic-warped fBM evaluated on [0, 1]^2 torus."""
    ax, ay = anisotropy
    rng = random.Random(seed)
    acc = np.zeros_like(u, dtype=np.float32)
    amp = 0.5
    norm = 0.0
    for oct_idx in range(octaves):
        harm = freq_base * (2 ** oct_idx)
        comp = np.zeros_like(u, dtype=np.float32)
        for _ in range(3):
            kx = max(1, int(round(harm * ax * rng.uniform(0.65, 1.35)))) * rng.choice((-1, 1))
            ky = max(1, int(round(harm * ay * rng.uniform(0.65, 1.35)))) * rng.choice((-1, 1))
            ph = rng.uniform(0.0, math.tau)
            comp += np.sin(math.tau * (kx * u + ky * v) + ph).astype(np.float32)
        acc += amp * (comp / 3.0)
        norm += amp
        amp *= 0.52
    return (acc / max(norm, 1e-6)) * 0.5 + 0.5


def _height_field(kind, n=192):
    """Build exact periodic height map on [0, 1)^2 for physical 3D mesh micro-displacement."""
    lin = (np.arange(n, dtype=np.float32)) / float(n)
    uu, vv = np.meshgrid(lin, lin)

    if kind == "concrete":
        gx = np.abs(((uu * 2.0 + 0.0) % 1.0) - 0.5)
        gy = np.abs(((vv * 2.0 + 0.0) % 1.0) - 0.5)
        joint_x = np.clip((0.028 - gx) / 0.028, 0.0, 1.0)
        joint_y = np.clip((0.028 - gy) / 0.028, 0.0, 1.0)
        joint = np.maximum(joint_x, joint_y)
        grain = _periodic_fbm(uu, vv, 4, 2, seed=201)
        pits = np.maximum(0.0, _periodic_fbm(uu, vv, 3, 6, seed=219) - 0.68) * 1.4
        return (grain * 0.016 - joint * 0.028 - pits * 0.014).astype(np.float32)

    if kind == "asphalt":
        fine = _periodic_fbm(uu, vv, 4, 4, seed=101)
        coarse = _periodic_fbm(uu, vv, 3, 2, seed=117)
        crack_wave = np.abs(
            np.sin(math.tau * (uu * 2.0 + coarse * 0.55) + 0.7 * np.cos(math.tau * (vv * 2.0 - uu)))
        )
        crack = np.clip((0.055 - crack_wave) / 0.055, 0.0, 1.0)
        return (fine * 0.016 + coarse * 0.010 - crack * 0.018).astype(np.float32)

    if kind == "sandstone":
        warp = _periodic_fbm(uu, vv, 3, 2, seed=303) * 0.16
        strata = 0.5 + 0.5 * np.sin(math.tau * (vv * 4.0 + warp * 2.5 + uu * 1.0))
        terraces = np.floor(strata * 5.0) / 5.0 * 0.45 + strata * 0.55
        grit = _periodic_fbm(uu, vv, 4, 4, seed=317)
        return (terraces * 0.036 + grit * 0.016).astype(np.float32)

    if kind == "snow":
        drift = _periodic_fbm(uu, vv, 3, 2, seed=401, anisotropy=(1.0, 2.2))
        sastrugi = np.power(
            np.clip(np.sin(math.tau * (uu * 3.0 + vv * 1.0 + drift * 0.55)) * 0.5 + 0.5, 0.0, 1.0),
            1.6,
        )
        ripple = _periodic_fbm(uu, vv, 4, 5, seed=419)
        return (sastrugi * 0.038 + drift * 0.022 + ripple * 0.009).astype(np.float32)

    if kind == "stone":
        rows = 4.0
        cols = 3.0
        v_phase = (vv * rows + 0.5) % rows
        fy = v_phase % 1.0
        row_idx = np.floor(v_phase)
        fx = (uu * cols + 0.25 + (row_idx % 2.0) * 0.5) % 1.0
        mortar = np.maximum(
            np.clip((0.06 - np.minimum(fx, 1.0 - fx)) / 0.06, 0.0, 1.0),
            np.clip((0.075 - np.minimum(fy, 1.0 - fy)) / 0.075, 0.0, 1.0),
        )
        pillow = np.sin(np.minimum(fx, 1.0 - fx) * math.pi) * np.sin(np.minimum(fy, 1.0 - fy) * math.pi)
        rough = _periodic_fbm(uu, vv, 4, 3, seed=505)
        return (pillow * 0.016 + rough * 0.018 - mortar * 0.030).astype(np.float32)

    # basalt
    broad = _periodic_fbm(uu, vv, 3, 2, seed=601)
    cell_u = np.abs(np.cos(math.tau * (uu * 3.0 + 0.25 + broad * 0.45)))
    cell_v = np.abs(np.cos(math.tau * (vv * 3.0 + 0.25 - broad * 0.42)))
    fissure = np.clip((0.10 - np.minimum(cell_u, cell_v)) / 0.10, 0.0, 1.0)
    vesicles = np.maximum(0.0, _periodic_fbm(uu, vv, 4, 6, seed=619) - 0.64) * 1.5
    return (broad * 0.026 - fissure * 0.034 - vesicles * 0.012).astype(np.float32)


def _create_periodic_high_mesh(kind, h_grid):
    """Create 3x3 tiled high-poly mesh over [-1, 2] x [-1, 2] with periodic relief."""
    n = h_grid.shape[0]
    sub = n * 3  # 3x3 tiles: u, v in [-1, 2]
    bm = bmesh.new()
    verts_grid = []
    for iy in range(sub + 1):
        v = -1.0 + 3.0 * (iy / float(sub))
        hy = iy % n
        row = []
        for ix in range(sub + 1):
            u = -1.0 + 3.0 * (ix / float(sub))
            hx = ix % n
            z = float(h_grid[hy, hx])
            row.append(bm.verts.new((u, v, z)))
        verts_grid.append(row)

    uv_layer = bm.loops.layers.uv.new("UVMap")
    for iy in range(sub):
        for ix in range(sub):
            v00 = verts_grid[iy][ix]
            v10 = verts_grid[iy][ix + 1]
            v11 = verts_grid[iy + 1][ix + 1]
            v01 = verts_grid[iy + 1][ix]
            f = bm.faces.new((v00, v10, v11, v01))
            f.smooth = True
            for loop in f.loops:
                loop[uv_layer].uv = (loop.vert.co.x, loop.vert.co.y)

    bm.normal_update()
    mesh = bpy.data.meshes.new(f"BiomeHigh_{kind}")
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(f"BiomeHigh_{kind}", mesh)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def _create_target_low_plane(kind):
    """Create target [0, 1]^2 flat plane at z=0.05 above relief peak for clean baking."""
    bm = bmesh.new()
    v00 = bm.verts.new((0.0, 0.0, 0.05))
    v10 = bm.verts.new((1.0, 0.0, 0.05))
    v11 = bm.verts.new((1.0, 1.0, 0.05))
    v01 = bm.verts.new((0.0, 1.0, 0.05))
    f = bm.faces.new((v00, v10, v11, v01))
    uv_layer = bm.loops.layers.uv.new("UVMap")
    uvs = ((0.0, 0.0), (1.0, 0.0), (1.0, 1.0), (0.0, 1.0))
    for loop, uv in zip(f.loops, uvs):
        loop[uv_layer].uv = uv
    bm.normal_update()
    mesh = bpy.data.meshes.new(f"BiomeLow_{kind}")
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(f"BiomeLow_{kind}", mesh)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def _build_4d_torus_coords(nt, scale=1.0):
    """Build exact X/Y periodic 4D torus coordinates from Object XY on [0, 1]^2."""
    geom = nt.nodes.new("ShaderNodeNewGeometry")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(geom.outputs["Position"], sep.inputs["Vector"])

    two_pi = math.tau
    ang_x = nt.nodes.new("ShaderNodeMath")
    ang_x.operation = "MULTIPLY"
    ang_x.inputs[1].default_value = two_pi
    nt.links.new(sep.outputs["X"], ang_x.inputs[0])

    ang_y = nt.nodes.new("ShaderNodeMath")
    ang_y.operation = "MULTIPLY"
    ang_y.inputs[1].default_value = two_pi
    nt.links.new(sep.outputs["Y"], ang_y.inputs[0])

    cx = nt.nodes.new("ShaderNodeMath")
    cx.operation = "COSINE"
    nt.links.new(ang_x.outputs["Value"], cx.inputs[0])
    sx = nt.nodes.new("ShaderNodeMath")
    sx.operation = "SINE"
    nt.links.new(ang_x.outputs["Value"], sx.inputs[0])

    cy = nt.nodes.new("ShaderNodeMath")
    cy.operation = "COSINE"
    nt.links.new(ang_y.outputs["Value"], cy.inputs[0])
    sy = nt.nodes.new("ShaderNodeMath")
    sy.operation = "SINE"
    nt.links.new(ang_y.outputs["Value"], sy.inputs[0])

    comb_xyz = nt.nodes.new("ShaderNodeCombineXYZ")
    nt.links.new(cx.outputs["Value"], comb_xyz.inputs["X"])
    nt.links.new(sx.outputs["Value"], comb_xyz.inputs["Y"])
    nt.links.new(cy.outputs["Value"], comb_xyz.inputs["Z"])

    v_scaled = nt.nodes.new("ShaderNodeVectorMath")
    v_scaled.operation = "SCALE"
    _in(v_scaled, "Scale").default_value = float(scale)
    nt.links.new(comb_xyz.outputs["Vector"], v_scaled.inputs[0])

    w_scaled = nt.nodes.new("ShaderNodeMath")
    w_scaled.operation = "MULTIPLY"
    w_scaled.inputs[1].default_value = float(scale)
    nt.links.new(sy.outputs["Value"], w_scaled.inputs[0])

    return _out(v_scaled, "Vector"), w_scaled.outputs["Value"], sep.outputs["Z"]


def _build_biome_source_material(kind):
    specs = {
        "asphalt": {
            "dark": (0.14, 0.16, 0.18),
            "light": (0.28, 0.30, 0.33),
            "r_min": 0.46,
            "r_max": 0.88,
            "scale": 3.8,
            "detail": 9.0,
            "bump": 0.30,
        },
        "concrete": {
            "dark": (0.42, 0.44, 0.43),
            "light": (0.64, 0.65, 0.62),
            "r_min": 0.66,
            "r_max": 0.94,
            "scale": 2.8,
            "detail": 8.0,
            "bump": 0.24,
        },
        "sandstone": {
            "dark": (0.48, 0.27, 0.16),
            "light": (0.80, 0.56, 0.36),
            "r_min": 0.72,
            "r_max": 0.96,
            "scale": 2.4,
            "detail": 9.0,
            "bump": 0.34,
        },
        "snow": {
            "dark": (0.66, 0.78, 0.86),
            "light": (0.94, 0.97, 0.99),
            "r_min": 0.28,
            "r_max": 0.76,
            "scale": 3.0,
            "detail": 7.0,
            "bump": 0.20,
        },
        "stone": {
            "dark": (0.42, 0.40, 0.34),
            "light": (0.72, 0.68, 0.58),
            "r_min": 0.62,
            "r_max": 0.92,
            "scale": 3.2,
            "detail": 8.0,
            "bump": 0.28,
        },
        "basalt": {
            "dark": (0.12, 0.13, 0.15),
            "light": (0.30, 0.30, 0.33),
            "r_min": 0.58,
            "r_max": 0.95,
            "scale": 3.6,
            "detail": 10.0,
            "bump": 0.36,
        },
    }
    cfg = specs[kind]
    mat = bpy.data.materials.new(f"BiomeSrc_{kind}")
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    out.name = "MatOutput"
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.name = "MainBSDF"
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    vec4, w4, z_sock = _build_4d_torus_coords(nt, scale=cfg["scale"])

    noise = nt.nodes.new("ShaderNodeTexNoise")
    noise.noise_dimensions = "4D"
    noise.inputs["Scale"].default_value = 1.0
    noise.inputs["Detail"].default_value = cfg["detail"]
    noise.inputs["Roughness"].default_value = 0.62
    nt.links.new(vec4, noise.inputs["Vector"])
    nt.links.new(w4, noise.inputs["W"])

    fine = nt.nodes.new("ShaderNodeTexNoise")
    fine.noise_dimensions = "4D"
    fine.inputs["Scale"].default_value = 3.2
    fine.inputs["Detail"].default_value = 6.0
    fine.inputs["Roughness"].default_value = 0.68
    nt.links.new(vec4, fine.inputs["Vector"])
    nt.links.new(w4, fine.inputs["W"])

    # Combine periodic Z height + micro 4D noise into coherent material factor [0..1]
    z_norm = nt.nodes.new("ShaderNodeMapRange")
    z_norm.clamp = True
    z_norm.inputs["From Min"].default_value = -0.025
    z_norm.inputs["From Max"].default_value = 0.032
    nt.links.new(z_sock, z_norm.inputs["Value"])

    n_mix = nt.nodes.new("ShaderNodeMath")
    n_mix.operation = "MULTIPLY_ADD"
    n_mix.inputs[1].default_value = 0.55
    nt.links.new(noise.outputs["Fac"], n_mix.inputs[0])
    nt.links.new(z_norm.outputs["Result"], n_mix.inputs[2])

    fac_clamp = nt.nodes.new("ShaderNodeClamp")
    nt.links.new(n_mix.outputs["Value"], fac_clamp.inputs["Value"])

    col_mix = nt.nodes.new("ShaderNodeMix")
    col_mix.data_type = "RGBA"
    _in(col_mix, "A").default_value = (*cfg["dark"], 1.0)
    _in(col_mix, "B").default_value = (*cfg["light"], 1.0)
    nt.links.new(fac_clamp.outputs["Result"], _in(col_mix, "Factor"))
    nt.links.new(_out(col_mix, "Result"), bsdf.inputs["Base Color"])

    r_map = nt.nodes.new("ShaderNodeMapRange")
    r_map.clamp = True
    r_map.inputs["From Min"].default_value = 0.0
    r_map.inputs["From Max"].default_value = 1.0
    r_map.inputs["To Min"].default_value = cfg["r_max"]
    r_map.inputs["To Max"].default_value = cfg["r_min"]
    nt.links.new(fac_clamp.outputs["Result"], r_map.inputs["Value"])
    nt.links.new(r_map.outputs["Result"], bsdf.inputs["Roughness"])
    _set_socket(bsdf, "Metallic", 0.0)

    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = cfg["bump"]
    bump.inputs["Distance"].default_value = 0.012
    nt.links.new(fine.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])

    # ORM emit subnet: R = real Cycles AO, G = roughness, B = 0.0 (dielectric)
    ao = nt.nodes.new("ShaderNodeAmbientOcclusion")
    ao.samples = 24
    ao.only_local = True
    ao.inputs["Distance"].default_value = 0.14

    zero_m = nt.nodes.new("ShaderNodeValue")
    zero_m.outputs["Value"].default_value = 0.0

    comb = nt.nodes.new("ShaderNodeCombineColor")
    comb.mode = "RGB"
    nt.links.new(ao.outputs["AO"], comb.inputs["Red"])
    nt.links.new(r_map.outputs["Result"], comb.inputs["Green"])
    nt.links.new(zero_m.outputs["Value"], comb.inputs["Blue"])

    orm_emit = nt.nodes.new("ShaderNodeEmission")
    orm_emit.name = "ORMEmit"
    orm_emit.inputs["Strength"].default_value = 1.0
    nt.links.new(comb.outputs["Color"], orm_emit.inputs["Color"])
    return mat


def _switch_src_mode(mat, mode):
    nt = mat.node_tree
    out = nt.nodes["MatOutput"]
    bsdf = nt.nodes["MainBSDF"]
    orm = nt.nodes["ORMEmit"]
    for lnk in list(out.inputs["Surface"].links):
        nt.links.remove(lnk)
    if mode == "orm":
        nt.links.new(orm.outputs["Emission"], out.inputs["Surface"])
    else:
        nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])


def _verify_periodic_wrap(arr_float, label):
    lr_delta = float(np.abs(arr_float[:, 0, :3] - arr_float[:, -1, :3]).mean())
    tb_delta = float(np.abs(arr_float[0, :, :3] - arr_float[-1, :, :3]).mean())
    inner_lr = float(np.abs(arr_float[:, 1:, :3] - arr_float[:, :-1, :3]).mean())
    inner_tb = float(np.abs(arr_float[1:, :, :3] - arr_float[:-1, :, :3]).mean())
    max_lr = min(24.0 / 255.0, max(5.0 / 255.0, inner_lr * 1.85))
    max_tb = min(24.0 / 255.0, max(5.0 / 255.0, inner_tb * 1.85))
    if lr_delta > max_lr or tb_delta > max_tb:
        raise RuntimeError(
            f"[B6] Periodic edge delta failed for {label}: "
            f"LR={lr_delta*255.0:.2f}/255 (lim={max_lr*255.0:.2f}) "
            f"TB={tb_delta*255.0:.2f}/255 (lim={max_tb*255.0:.2f})"
        )
    return lr_delta, tb_delta


def _enforce_periodic_edge_continuity(arr_float):
    out = arr_float.copy()
    lr = 0.5 * (out[:, 0, :] + out[:, -1, :])
    out[:, 0, :] = lr
    out[:, -1, :] = lr
    tb = 0.5 * (out[0, :, :] + out[-1, :, :])
    out[0, :, :] = tb
    out[-1, :, :] = tb
    return out


def bake_single_biome_tile(kind, atlas_dir, *, samples=24, quality=83):
    _common.clean_scene()
    scene = bpy.context.scene
    _common.set_seed(600 + BIOME_NAMES.index(kind) * 37)
    sig = inspect.signature(_common.init_cycles_optix)
    kwargs = {"samples": samples, "denoise": False}
    _common.init_cycles_optix(**{k: v for k, v in kwargs.items() if k in sig.parameters})
    scene.cycles.use_adaptive_sampling = False

    h_grid = _height_field(kind, n=128)
    high_obj = _create_periodic_high_mesh(kind, h_grid)
    src_mat = _build_biome_source_material(kind)
    high_obj.data.materials.append(src_mat)

    low_obj = _create_target_low_plane(kind)
    bake_mat = bpy.data.materials.new(f"BiomeTarget_{kind}")
    bake_mat.use_nodes = True
    nt = bake_mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    tex_node = nt.nodes.new("ShaderNodeTexImage")
    nt.nodes.active = tex_node
    low_obj.data.materials.append(bake_mat)

    alb_img = bpy.data.images.new(f"{kind}_alb", TILE_SIZE, TILE_SIZE, alpha=False)
    alb_img.colorspace_settings.name = "sRGB"
    nrm_img = bpy.data.images.new(f"{kind}_nrm", TILE_SIZE, TILE_SIZE, alpha=False)
    nrm_img.colorspace_settings.name = "Non-Color"
    orm_img = bpy.data.images.new(f"{kind}_orm", TILE_SIZE, TILE_SIZE, alpha=False)
    orm_img.colorspace_settings.name = "Non-Color"

    scene.render.bake.use_selected_to_active = True
    scene.render.bake.use_cage = False
    scene.render.bake.cage_extrusion = 0.08
    scene.render.bake.max_ray_distance = 0.25
    scene.render.bake.margin = 0
    scene.render.bake.normal_space = "TANGENT"
    scene.render.bake.normal_r = "POS_X"
    scene.render.bake.normal_g = "POS_Y"
    scene.render.bake.normal_b = "POS_Z"

    def _select():
        bpy.ops.object.select_all(action="DESELECT")
        high_obj.select_set(True)
        low_obj.select_set(True)
        bpy.context.view_layer.objects.active = low_obj

    _switch_src_mode(src_mat, "standard")
    tex_node.image = alb_img
    _select()
    bpy.ops.object.bake(type="DIFFUSE", pass_filter={"COLOR"}, use_clear=True, margin=0)

    tex_node.image = nrm_img
    _select()
    bpy.ops.object.bake(type="NORMAL", use_clear=True, margin=0)

    _switch_src_mode(src_mat, "orm")
    tex_node.image = orm_img
    _select()
    bpy.ops.object.bake(type="EMIT", use_clear=True, margin=0)

    def _extract_u8_array(img):
        buf = np.empty(TILE_SIZE * TILE_SIZE * 4, dtype=np.float32)
        img.pixels.foreach_get(buf)
        return buf.reshape((TILE_SIZE, TILE_SIZE, 4))[:, :, :3].copy()

    alb_arr = _extract_u8_array(alb_img)
    nrm_arr = _extract_u8_array(nrm_img)
    orm_arr = _extract_u8_array(orm_img)

    # Renormalize tangent normals cleanly
    vec = nrm_arr * 2.0 - 1.0
    vlen = np.linalg.norm(vec, axis=2, keepdims=True)
    valid = vlen[:, :, 0] > 0.2
    vec[valid] /= vlen[valid]
    vec[~valid] = np.array([0.0, 0.0, 1.0], dtype=np.float32)
    nrm_arr = np.clip(vec * 0.5 + 0.5, 0.0, 1.0)

    alb_lr, alb_tb = _verify_periodic_wrap(alb_arr, f"{kind}-albedo")
    nrm_lr, nrm_tb = _verify_periodic_wrap(nrm_arr, f"{kind}-normal")
    orm_lr, orm_tb = _verify_periodic_wrap(orm_arr, f"{kind}-orm")

    alb_arr = _enforce_periodic_edge_continuity(alb_arr)
    nrm_arr = _enforce_periodic_edge_continuity(nrm_arr)
    orm_arr = _enforce_periodic_edge_continuity(orm_arr)

    out_paths = {
        "albedo": atlas_dir / f"biome-{kind}-albedo.webp",
        "normal": atlas_dir / f"biome-{kind}-normal.webp",
        "orm": atlas_dir / f"biome-{kind}-orm.webp",
    }
    _common.save_image_array(out_paths["albedo"], alb_arr, colorspace="sRGB", fmt="WEBP", quality=quality)
    _common.save_image_array(out_paths["normal"], nrm_arr, colorspace="Non-Color", fmt="WEBP", quality=quality)
    _common.save_image_array(out_paths["orm"], orm_arr, colorspace="Non-Color", fmt="WEBP", quality=quality)

    total_b = sum(p.stat().st_size for p in out_paths.values())
    print(
        f"[B6] biome-{kind}: {total_b}B wrap_max="
        f"({max(alb_lr, alb_tb)*255:.2f},{max(nrm_lr, nrm_tb)*255:.2f},{max(orm_lr, orm_tb)*255:.2f})/255"
    )
    return list(out_paths.values())


def parse_args():
    raw = _common.parse_script_args()
    default_out = REPO_ROOT / "src"
    parser = argparse.ArgumentParser(description="Bake Slice B6 seamless 512x512 Cycles biome PBR tile sets.")
    parser.add_argument("--out-dir", type=Path, default=default_out, help="Output root directory")
    parser.add_argument("--samples", type=int, default=36, help="Cycles OptiX bake samples (default: 36)")
    parser.add_argument("--quality", type=int, default=83, help="Initial WebP quality (default: 83)")
    return parser.parse_args(raw)


def main():
    args = parse_args()
    atlas_dir = args.out_dir.resolve() / "textures" / "atlas"
    atlas_dir.mkdir(parents=True, exist_ok=True)
    quality = int(args.quality)
    saved = []
    for kind in BIOME_NAMES:
        saved.extend(bake_single_biome_tile(kind, atlas_dir, samples=args.samples, quality=quality))

    total_bytes = sum(p.stat().st_size for p in saved)
    if total_bytes > MAX_TOTAL_BYTES:
        for q in (78, 74, 70):
            if q >= quality:
                continue
            saved = []
            for kind in BIOME_NAMES:
                saved.extend(bake_single_biome_tile(kind, atlas_dir, samples=args.samples, quality=q))
            total_bytes = sum(p.stat().st_size for p in saved)
            quality = q
            if total_bytes <= MAX_TOTAL_BYTES:
                break

    if total_bytes > MAX_TOTAL_BYTES:
        raise RuntimeError(f"[B6] Total tile bytes {total_bytes} exceeded {MAX_TOTAL_BYTES} limit")
    print(f"B6_TILES_DONE files={len(saved)} quality={quality} total_bytes={total_bytes}")


if __name__ == "__main__":
    main()
