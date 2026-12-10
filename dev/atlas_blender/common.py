"""Shared Blender 5.2.2 LTS Cycles OptiX, baking, decimation, and glTF export helpers."""
from contextlib import contextmanager
import math
from pathlib import Path
import random
import sys

import bmesh
import bpy
import mathutils
import numpy as np


def parse_script_args():
    """Return CLI arguments after '--' when invoked via Blender, or sys.argv[1:]."""
    if "--" in sys.argv:
        return sys.argv[sys.argv.index("--") + 1 :]
    return sys.argv[1:]


def clean_scene():
    """Reset the active Blender scene and purge unused datablocks deterministically."""
    if bpy.context.object is not None and bpy.context.object.mode != "OBJECT":
        if bpy.ops.object.mode_set.poll():
            bpy.ops.object.mode_set(mode="OBJECT")

    for obj in list(bpy.data.objects):
        bpy.data.objects.remove(obj, do_unlink=True)
    for col in list(bpy.data.collections):
        bpy.data.collections.remove(col)

    for datablocks in (
        bpy.data.meshes,
        bpy.data.curves,
        bpy.data.lights,
        bpy.data.cameras,
        bpy.data.materials,
        bpy.data.node_groups,
        bpy.data.textures,
    ):
        for item in list(datablocks):
            if item.users == 0:
                datablocks.remove(item)

    for img in list(bpy.data.images):
        if img.name not in ("Render Result", "Viewer Node") and img.users == 0:
            bpy.data.images.remove(img)


def set_seed(seed=42):
    """Seed Python, NumPy, and Cycles RNG state deterministically."""
    seed_int = int(seed)
    random.seed(seed_int)
    np.random.seed(seed_int)
    scene = bpy.context.scene
    if scene is not None and hasattr(scene, "cycles"):
        scene.cycles.seed = seed_int
    return np.random.default_rng(seed_int)


def init_cycles_optix(samples=32, tile_size=512, denoise=True):
    """Configure Cycles on GPU using OPTIX (or explicit NC_CYCLES_BACKEND=CUDA override)."""
    import os

    scene = bpy.context.scene
    scene.render.engine = "CYCLES"

    backend = os.environ.get("NC_CYCLES_BACKEND", "OPTIX").strip().upper()
    if backend not in ("OPTIX", "CUDA"):
        raise RuntimeError(f"Unsupported NC_CYCLES_BACKEND: {backend}")

    prefs = bpy.context.preferences.addons["cycles"].preferences
    prefs.compute_device_type = backend
    prefs.get_devices()

    enabled = []
    for dev in prefs.devices:
        if dev.type == backend:
            dev.use = True
            enabled.append(dev.name)
        else:
            dev.use = False

    if not enabled:
        raise RuntimeError(f"No {backend} compute device available in Cycles preferences")

    scene.cycles.device = "GPU"
    scene.cycles.samples = int(samples)
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.adaptive_threshold = 0.02
    scene.cycles.use_auto_tile = True
    scene.cycles.tile_size = int(tile_size)
    scene.cycles.use_denoising = bool(denoise)
    if denoise:
        scene.cycles.denoiser = "OPTIX" if backend == "OPTIX" else "OPENIMAGEDENOISE"
    scene.cycles.max_bounces = 8
    scene.cycles.diffuse_bounces = 3
    scene.cycles.glossy_bounces = 4
    scene.cycles.transmission_bounces = 6
    scene.cycles.transparent_max_bounces = 8
    return enabled


def _set_colorspace(img, colorspace):
    try:
        img.colorspace_settings.name = colorspace
    except TypeError:
        fallback = "Linear Rec.709" if "Linear" in colorspace else "Non-Color"
        img.colorspace_settings.name = fallback


@contextmanager
def _neutral_color_management(scene):
    ds = scene.display_settings
    vs = scene.view_settings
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


def save_image_array(path, arr, *, colorspace="sRGB", fmt="WEBP", quality=88):
    """Save a NumPy (H, W, 3|4) float32 image array through Blender without PIL."""
    out_path = Path(path)
    out_path.parent.mkdir(parents=True, exist_ok=True)

    data = np.asarray(arr, dtype=np.float32)
    if data.ndim != 3 or data.shape[2] not in (3, 4):
        raise ValueError(f"Expected (H, W, 3) or (H, W, 4) array, got {data.shape}")

    h, w, c = data.shape
    if c == 3:
        alpha = np.ones((h, w, 1), dtype=np.float32)
        rgba = np.concatenate([data, alpha], axis=2)
    else:
        rgba = data

    if fmt != "HDR":
        rgba = np.clip(rgba, 0.0, 1.0)
    else:
        rgba = np.maximum(rgba, 0.0)
    rgba = np.ascontiguousarray(rgba, dtype=np.float32)

    img = bpy.data.images.new(
        name="__atlas_tmp_save__",
        width=w,
        height=h,
        alpha=(fmt == "WEBP"),
        float_buffer=(fmt == "HDR"),
    )
    scene = bpy.context.scene
    img_settings = scene.render.image_settings
    prev_fmt = img_settings.file_format
    prev_mode = img_settings.color_mode
    prev_quality = getattr(img_settings, "quality", 90)
    try:
        _set_colorspace(img, colorspace)
        img.pixels.foreach_set(rgba.ravel())
        img_settings.file_format = fmt
        img_settings.color_mode = "RGBA" if fmt == "WEBP" else "RGB"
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


def make_pbr_material(
    name,
    base_color=(0.5, 0.5, 0.5, 1.0),
    roughness=0.5,
    metallic=0.0,
    emission=(0, 0, 0),
    emission_strength=0.0,
    alpha=1.0,
    glass=False,
):
    """Create a Principled BSDF material compatible with Blender 5.2.2 and glTF extras."""
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    if bsdf is None:
        nt.nodes.clear()
        bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
        out = nt.nodes.new("ShaderNodeOutputMaterial")
        nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    if len(base_color) >= 4:
        col_alpha = float(base_color[3]) * float(alpha)
    else:
        col_alpha = float(alpha)

    bsdf.inputs["Base Color"].default_value = (
        float(base_color[0]),
        float(base_color[1]),
        float(base_color[2]),
        1.0,
    )
    bsdf.inputs["Metallic"].default_value = float(metallic)
    bsdf.inputs["Roughness"].default_value = float(roughness)
    bsdf.inputs["Alpha"].default_value = col_alpha
    bsdf.inputs["Emission Color"].default_value = (
        float(emission[0]),
        float(emission[1]),
        float(emission[2]),
        1.0,
    )
    bsdf.inputs["Emission Strength"].default_value = float(emission_strength)
    if glass:
        bsdf.inputs["IOR"].default_value = 1.5
        if col_alpha < 1.0 and hasattr(mat, "blend_method"):
            mat.blend_method = "BLEND"

    mat["previewSurfaceKind"] = 5 if glass else 0
    return mat


def set_smooth_polygons(obj, smooth=True):
    """Set polygon smooth shading without Blender 3.x removed auto-smooth APIs."""
    mesh = obj.data
    if mesh.polygons:
        mesh.polygons.foreach_set("use_smooth", [bool(smooth)] * len(mesh.polygons))
    mesh.update()


def add_bevel_and_weighted_normals(obj, bevel_width=0.015, segments=2, angle_deg=32.0):
    """Apply angle-limited BEVEL and WEIGHTED_NORMAL modifiers cleanly."""
    set_smooth_polygons(obj, True)
    bevel = obj.modifiers.new(name="Bevel", type="BEVEL")
    bevel.width = float(bevel_width)
    bevel.segments = int(segments)
    bevel.limit_method = "ANGLE"
    bevel.angle_limit = math.radians(float(angle_deg))
    bevel.use_clamp_overlap = True

    wn = obj.modifiers.new(name="WeightedNormal", type="WEIGHTED_NORMAL")
    wn.keep_sharp = True


def _ensure_no_ngons(mesh):
    """Triangulate any polygon with >4 vertices so MikkTSpace tangents never fail."""
    has_ngons = any(len(p.vertices) > 4 for p in mesh.polygons)
    if not has_ngons:
        return
    bm = bmesh.new()
    bm.from_mesh(mesh)
    ngons = [f for f in bm.faces if len(f.verts) > 4]
    if ngons:
        bmesh.ops.triangulate(bm, faces=ngons)
        bm.to_mesh(mesh)
        mesh.update()
    bm.free()


def unwrap_smart(obj, margin=0.02):
    """Smart UV Project an object cleanly in OBJECT->EDIT->OBJECT sequence."""
    if obj.type != "MESH":
        raise TypeError(f"Expected MESH object for unwrap_smart, got {obj.type}")
    _ensure_no_ngons(obj.data)
    if not obj.data.uv_layers:
        obj.data.uv_layers.new(name="UVMap")

    prev_active = bpy.context.view_layer.objects.active
    prev_hidden = obj.hide_viewport
    obj.hide_viewport = False
    try:
        bpy.ops.object.select_all(action="DESELECT")
        obj.select_set(True)
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.mode_set(mode="EDIT")
        bpy.ops.mesh.select_all(action="SELECT")
        bpy.ops.uv.smart_project(
            angle_limit=math.radians(66.0),
            island_margin=float(margin),
            area_weight=0.0,
            correct_aspect=True,
            scale_to_bounds=True,
        )
        bpy.ops.object.mode_set(mode="OBJECT")
    finally:
        obj.hide_viewport = prev_hidden
        if prev_active is not None:
            bpy.context.view_layer.objects.active = prev_active


def _get_or_create_gltf_output_group():
    group = bpy.data.node_groups.get("glTF Material Output")
    if group is None:
        group = bpy.data.node_groups.new("glTF Material Output", "ShaderNodeTree")
        if hasattr(group, "interface"):
            group.interface.new_socket(
                name="Occlusion",
                in_out="INPUT",
                socket_type="NodeSocketFloat",
            )
        group.nodes.new("NodeGroupInput")
    return group


def _create_baked_pbr_material(name, albedo_path, normal_path, orm_path, emit_path=None):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    nodes = nt.nodes
    links = nt.links
    nodes.clear()

    out = nodes.new("ShaderNodeOutputMaterial")
    out.location = (600, 0)
    bsdf = nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.location = (260, 0)
    links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    tex_albedo = nodes.new("ShaderNodeTexImage")
    tex_albedo.location = (-360, 280)
    img_albedo = bpy.data.images.load(str(albedo_path), check_existing=False)
    _set_colorspace(img_albedo, "sRGB")
    tex_albedo.image = img_albedo
    links.new(tex_albedo.outputs["Color"], bsdf.inputs["Base Color"])

    tex_normal = nodes.new("ShaderNodeTexImage")
    tex_normal.location = (-360, -260)
    img_normal = bpy.data.images.load(str(normal_path), check_existing=False)
    _set_colorspace(img_normal, "Non-Color")
    tex_normal.image = img_normal

    normal_map = nodes.new("ShaderNodeNormalMap")
    normal_map.location = (-40, -260)
    normal_map.space = "TANGENT"
    links.new(tex_normal.outputs["Color"], normal_map.inputs["Color"])
    links.new(normal_map.outputs["Normal"], bsdf.inputs["Normal"])

    tex_orm = nodes.new("ShaderNodeTexImage")
    tex_orm.location = (-360, 0)
    img_orm = bpy.data.images.load(str(orm_path), check_existing=False)
    _set_colorspace(img_orm, "Non-Color")
    tex_orm.image = img_orm

    sep = nodes.new("ShaderNodeSeparateColor")
    sep.location = (-40, 0)
    sep.mode = "RGB"
    links.new(tex_orm.outputs["Color"], sep.inputs["Color"])
    links.new(sep.outputs["Green"], bsdf.inputs["Roughness"])
    links.new(sep.outputs["Blue"], bsdf.inputs["Metallic"])

    gltf_group = _get_or_create_gltf_output_group()
    grp_node = nodes.new("ShaderNodeGroup")
    grp_node.location = (260, -320)
    grp_node.node_tree = gltf_group
    if "Occlusion" in grp_node.inputs:
        links.new(sep.outputs["Red"], grp_node.inputs["Occlusion"])

    if emit_path is not None:
        tex_emit = nodes.new("ShaderNodeTexImage")
        tex_emit.location = (-360, 540)
        img_emit = bpy.data.images.load(str(emit_path), check_existing=False)
        _set_colorspace(img_emit, "sRGB")
        tex_emit.image = img_emit
        links.new(tex_emit.outputs["Color"], bsdf.inputs["Emission Color"])
        bsdf.inputs["Emission Strength"].default_value = 1.0

    mat["previewSurfaceKind"] = 0
    return mat


def _find_principled_and_output(mat):
    if not mat or not mat.use_nodes or not mat.node_tree:
        return None, None
    bsdf = None
    out = None
    for node in mat.node_tree.nodes:
        if node.type == "BSDF_PRINCIPLED" and bsdf is None:
            bsdf = node
        elif node.type == "OUTPUT_MATERIAL" and (out is None or node.is_active_output):
            out = node
    return bsdf, out


def _read_image_pixels(img, size):
    buf = np.empty(size * size * 4, dtype=np.float32)
    img.pixels.foreach_get(buf)
    return buf.reshape((size, size, 4))


def bake_high_to_low(
    hi_objs,
    lo_obj,
    out_prefix,
    size=1024,
    samples=32,
    bake_emissive=False,
    quality=85,
    material_name=None,
    preserve_material_names=(),
):
    """Bake high-poly surface detail onto low-poly mesh via Cycles selected_to_active."""
    if not isinstance(hi_objs, (list, tuple)):
        hi_list = [hi_objs]
    else:
        hi_list = list(hi_objs)

    if not hi_list:
        raise ValueError("hi_objs must contain at least one object")

    prefix = Path(out_prefix)
    prefix.parent.mkdir(parents=True, exist_ok=True)
    size = int(size)

    if not lo_obj.data.uv_layers:
        unwrap_smart(lo_obj, margin=0.02)

    set_smooth_polygons(lo_obj, True)
    _ensure_no_ngons(lo_obj.data)

    scene = bpy.context.scene
    if scene.render.engine != "CYCLES":
        init_cycles_optix(samples=samples)
    prev_samples = scene.cycles.samples
    prev_adaptive = scene.cycles.use_adaptive_sampling
    scene.cycles.samples = int(samples)
    scene.cycles.use_adaptive_sampling = False

    orig_mats = list(lo_obj.data.materials)
    orig_mat_indices = [p.material_index for p in lo_obj.data.polygons]
    preserve_names = set(preserve_material_names)

    # Save scene visibility and hide unrelated objects so AO stays isolated to hi_objs.
    keep_visible = set(hi_list) | {lo_obj}
    saved_vis = {}
    for obj in bpy.data.objects:
        saved_vis[obj] = (obj.hide_viewport, obj.hide_render)
        if obj in keep_visible:
            obj.hide_viewport = False
            obj.hide_render = False
        elif obj.type == "MESH":
            obj.hide_render = True

    # Collect unique high-poly materials for metallic override during DIFFUSE/METALLIC bakes.
    hi_mats = []
    seen_mats = set()
    for h in hi_list:
        for m in h.data.materials:
            if m is not None and m not in seen_mats:
                seen_mats.add(m)
                hi_mats.append(m)

    bake_mat = bpy.data.materials.new(name="__atlas_bake_target__")
    bake_mat.use_nodes = True
    bt_nodes = bake_mat.node_tree.nodes
    bt_img_node = bt_nodes.new("ShaderNodeTexImage")
    bt_img_node.select = True
    bt_nodes.active = bt_img_node

    lo_obj.data.materials.clear()
    lo_obj.data.materials.append(bake_mat)
    for p in lo_obj.data.polygons:
        p.material_index = 0

    bake = scene.render.bake
    prev_selected_to_active = bake.use_selected_to_active
    prev_cage = bake.use_cage
    prev_extrusion = bake.cage_extrusion
    prev_ray_dist = bake.max_ray_distance
    prev_margin = bake.margin
    prev_clear = bake.use_clear
    prev_target = bake.target

    bake.use_selected_to_active = True
    bake.use_cage = False
    bake.cage_extrusion = 0.08
    bake.max_ray_distance = 0.30
    bake.margin = max(4, size // 64)
    if hasattr(bake, "margin_type"):
        bake.margin_type = "EXTEND"
    bake.use_clear = True
    bake.target = "IMAGE_TEXTURES"

    tmp_images = []

    def _new_target_image(tag, colorspace):
        img = bpy.data.images.new(
            name=f"__bake_{tag}__",
            width=size,
            height=size,
            alpha=False,
            float_buffer=True,
        )
        _set_colorspace(img, colorspace)
        bt_img_node.image = img
        tmp_images.append(img)
        return img

    def _select_for_bake():
        if bpy.context.object is not None and bpy.context.object.mode != "OBJECT":
            bpy.ops.object.mode_set(mode="OBJECT")
        bpy.ops.object.select_all(action="DESELECT")
        for h in hi_list:
            h.select_set(True)
        lo_obj.select_set(True)
        bpy.context.view_layer.objects.active = lo_obj

    saved_metallic = []
    saved_surfaces = []

    try:
        # 1. Bake DIFFUSE color only with Metallic temporarily zeroed so metals do not bake black.
        for m in hi_mats:
            bsdf, _ = _find_principled_and_output(m)
            if bsdf is None:
                continue
            m_inp = bsdf.inputs["Metallic"]
            links_backup = [(l.from_socket, l.to_socket) for l in m_inp.links]
            val_backup = float(m_inp.default_value)
            saved_metallic.append((m, bsdf, val_backup, links_backup))
            for l in list(m_inp.links):
                m.node_tree.links.remove(l)
            m_inp.default_value = 0.0

        img_diff = _new_target_image("diffuse", "sRGB")
        bake.use_pass_direct = False
        bake.use_pass_indirect = False
        bake.use_pass_color = True
        _select_for_bake()
        bpy.ops.object.bake(type="DIFFUSE")
        albedo_arr = _read_image_pixels(img_diff, size)[:, :, :3]

        # Restore Metallic on high-poly materials.
        for m, bsdf, val_backup, links_backup in saved_metallic:
            m_inp = bsdf.inputs["Metallic"]
            m_inp.default_value = val_backup
            for from_sock, to_sock in links_backup:
                m.node_tree.links.new(from_sock, to_sock)

        # 2. Bake Tangent Normal (+X, +Y, +Z for Three.js / glTF).
        img_norm = _new_target_image("normal", "Non-Color")
        bake.normal_space = "TANGENT"
        bake.normal_r = "POS_X"
        bake.normal_g = "POS_Y"
        bake.normal_b = "POS_Z"
        _select_for_bake()
        bpy.ops.object.bake(type="NORMAL")
        normal_arr = _read_image_pixels(img_norm, size)[:, :, :3]
        n_vec = normal_arr * 2.0 - 1.0
        n_len = np.linalg.norm(n_vec, axis=2, keepdims=True)
        bad = n_len[:, :, 0] < 0.05
        if np.any(bad):
            normal_arr[bad] = np.array([0.5, 0.5, 1.0], dtype=np.float32)

        # 3. Bake AO.
        img_ao = _new_target_image("ao", "Non-Color")
        _select_for_bake()
        bpy.ops.object.bake(type="AO")
        ao_arr = _read_image_pixels(img_ao, size)[:, :, 0]

        # 4. Bake Roughness.
        img_rough = _new_target_image("roughness", "Non-Color")
        _select_for_bake()
        bpy.ops.object.bake(type="ROUGHNESS")
        rough_arr = _read_image_pixels(img_rough, size)[:, :, 0]

        # 5. Optional Emissive bake (before overriding Material Output for Metallic).
        emit_arr = None
        if bake_emissive:
            img_emit = _new_target_image("emit", "sRGB")
            _select_for_bake()
            bpy.ops.object.bake(type="EMIT")
            emit_arr = _read_image_pixels(img_emit, size)[:, :, :3]

        # 6. Bake Metallic via temporary Emission shader into Material Output.
        for m in hi_mats:
            bsdf, out = _find_principled_and_output(m)
            if bsdf is None or out is None:
                continue
            surf_inp = out.inputs["Surface"]
            orig_links = [l.from_socket for l in surf_inp.links]
            emit_node = m.node_tree.nodes.new("ShaderNodeEmission")
            m_inp = bsdf.inputs["Metallic"]
            if m_inp.is_linked:
                emit_node.inputs["Color"].default_value = (1.0, 1.0, 1.0, 1.0)
                m.node_tree.links.new(m_inp.links[0].from_socket, emit_node.inputs["Strength"])
            else:
                mv = float(m_inp.default_value)
                emit_node.inputs["Color"].default_value = (mv, mv, mv, 1.0)
                emit_node.inputs["Strength"].default_value = 1.0
            for l in list(surf_inp.links):
                m.node_tree.links.remove(l)
            m.node_tree.links.new(emit_node.outputs["Emission"], surf_inp)
            saved_surfaces.append((m, out, emit_node, orig_links))

        img_metal = _new_target_image("metallic", "Non-Color")
        _select_for_bake()
        bpy.ops.object.bake(type="EMIT")
        metal_arr = _read_image_pixels(img_metal, size)[:, :, 0]

    finally:
        # Restore Material Output links on high-poly materials.
        for m, out, emit_node, orig_links in saved_surfaces:
            surf_inp = out.inputs["Surface"]
            for l in list(surf_inp.links):
                m.node_tree.links.remove(l)
            for src in orig_links:
                m.node_tree.links.new(src, surf_inp)
            m.node_tree.nodes.remove(emit_node)

        # Restore bake & Cycles settings and object visibility.
        bake.use_selected_to_active = prev_selected_to_active
        bake.use_cage = prev_cage
        bake.cage_extrusion = prev_extrusion
        bake.max_ray_distance = prev_ray_dist
        bake.margin = prev_margin
        bake.use_clear = prev_clear
        bake.target = prev_target

        scene.cycles.samples = prev_samples
        scene.cycles.use_adaptive_sampling = prev_adaptive

        for obj, (hv, hr) in saved_vis.items():
            obj.hide_viewport = hv
            obj.hide_render = hr

        for img in tmp_images:
            if img.name in bpy.data.images:
                bpy.data.images.remove(img)

    orm_arr = np.stack(
        [
            np.clip(ao_arr, 0.0, 1.0),
            np.clip(rough_arr, 0.0, 1.0),
            np.clip(metal_arr, 0.0, 1.0),
            np.ones((size, size), dtype=np.float32),
        ],
        axis=2,
    )

    albedo_path = prefix.parent / f"{prefix.name}-albedo.webp"
    normal_path = prefix.parent / f"{prefix.name}-normal.webp"
    orm_path = prefix.parent / f"{prefix.name}-orm.webp"
    save_image_array(albedo_path, albedo_arr, colorspace="sRGB", fmt="WEBP", quality=quality)
    save_image_array(normal_path, normal_arr, colorspace="Non-Color", fmt="WEBP", quality=quality)
    save_image_array(orm_path, orm_arr, colorspace="Non-Color", fmt="WEBP", quality=quality)

    emit_path = None
    if emit_arr is not None:
        emit_path = prefix.parent / f"{prefix.name}-emissive.webp"
        save_image_array(emit_path, emit_arr, colorspace="sRGB", fmt="WEBP", quality=quality)

    # Identify preserved slots and free baked_name from unpreserved orig_mats before creation.
    preserved_slots = {}
    new_mats = [None]
    for idx, m in enumerate(orig_mats):
        if m is None:
            continue
        is_glass = m.get("previewSurfaceKind") == 5 or "glass" in m.name.lower()
        if is_glass or m.name in preserve_names:
            preserved_slots[idx] = len(new_mats)
            new_mats.append(m)
        else:
            m.name = f"{m.name}__src"

    baked_name = material_name or f"{lo_obj.name}_PBR"
    baked_mat = _create_baked_pbr_material(
        baked_name,
        albedo_path,
        normal_path,
        orm_path,
        emit_path=emit_path,
    )
    baked_mat.name = baked_name
    new_mats[0] = baked_mat

    lo_obj.data.materials.clear()
    for m in new_mats:
        lo_obj.data.materials.append(m)

    for poly, old_idx in zip(lo_obj.data.polygons, orig_mat_indices):
        poly.material_index = preserved_slots.get(old_idx, 0)

    bpy.data.materials.remove(bake_mat)

    outputs = {
        "albedo": albedo_path,
        "normal": normal_path,
        "orm": orm_path,
    }
    if emit_path is not None:
        outputs["emissive"] = emit_path
    return baked_mat, outputs


def decimate_lod1(obj, ratio=0.38, name=None):
    """Create a lightweight LOD1 copy of a mesh object preserving UVs and material slots."""
    lod = obj.copy()
    lod.data = obj.data.copy()
    lod.name = name or f"{obj.name}_LOD1"
    for col in obj.users_collection or [bpy.context.scene.collection]:
        col.objects.link(lod)

    prev_active = bpy.context.view_layer.objects.active
    prev_hidden = lod.hide_viewport
    lod.hide_viewport = False
    try:
        bpy.ops.object.select_all(action="DESELECT")
        lod.select_set(True)
        bpy.context.view_layer.objects.active = lod
        for existing_mod in list(lod.modifiers):
            bpy.ops.object.modifier_apply(modifier=existing_mod.name)
        mod = lod.modifiers.new(name="DecimateLOD1", type="DECIMATE")
        mod.decimate_type = "COLLAPSE"
        mod.ratio = max(0.05, min(1.0, float(ratio)))
        mod.use_collapse_triangulate = True
        bpy.ops.object.modifier_apply(modifier=mod.name)
        set_smooth_polygons(lod, True)
        _ensure_no_ngons(lod.data)
    finally:
        lod.hide_viewport = prev_hidden
        if prev_active is not None:
            bpy.context.view_layer.objects.active = prev_active
    return lod


def _world_horizontal_span(objs):
    bpy.context.view_layer.update()
    depsgraph = bpy.context.evaluated_depsgraph_get()
    xs = []
    ys = []
    for obj in objs:
        if obj.type != "MESH":
            continue
        eval_obj = obj.evaluated_get(depsgraph)
        mesh = eval_obj.to_mesh()
        try:
            for v in mesh.vertices:
                w = obj.matrix_world @ v.co
                xs.append(w.x)
                ys.append(w.y)
        finally:
            eval_obj.to_mesh_clear()
    if not xs:
        return 0.0
    return max(max(xs) - min(xs), max(ys) - min(ys))


def ensure_lightmap_uv2(obj, *, island_margin=0.03, angle_limit_deg=66.0):
    """Ensure a second non-overlapping TEXCOORD_1 ('UVLightmap') layer exists on a mesh object."""
    if obj.type != "MESH" or not obj.data.polygons:
        return None
    uv_layers = obj.data.uv_layers
    if not uv_layers:
        uv_layers.new(name="UVMap")
    primary_name = uv_layers[0].name
    uv2 = uv_layers.get("UVLightmap")
    if uv2 is None:
        uv2 = uv_layers.new(name="UVLightmap")
    prev_active = bpy.context.view_layer.objects.active
    prev_hidden = obj.hide_viewport
    obj.hide_viewport = False
    try:
        if bpy.context.object is not None and bpy.context.object.mode != "OBJECT":
            bpy.ops.object.mode_set(mode="OBJECT")
        bpy.ops.object.select_all(action="DESELECT")
        obj.select_set(True)
        bpy.context.view_layer.objects.active = obj
        uv_layers.active = uv_layers["UVLightmap"]
        bpy.ops.object.mode_set(mode="EDIT")
        bpy.ops.mesh.select_all(action="SELECT")
        bpy.ops.uv.smart_project(
            angle_limit=math.radians(float(angle_limit_deg)),
            island_margin=float(island_margin),
            correct_aspect=True,
            scale_to_bounds=True,
        )
        bpy.ops.object.mode_set(mode="OBJECT")
    finally:
        primary = uv_layers.get(primary_name) or uv_layers[0]
        uv_layers.active = primary
        uv_layers.active_index = 0
        primary.active_render = True
        obj.hide_viewport = prev_hidden
        if prev_active is not None:
            bpy.context.view_layer.objects.active = prev_active
    return uv_layers.get("UVLightmap")


def export_glb(path, objects=None, *, image_quality=85, max_span=12.8, ensure_uv2=False):
    """Export scene or selected objects as standard non-Draco GLB with embedded WebP."""
    out_path = Path(path)
    out_path.parent.mkdir(parents=True, exist_ok=True)

    target_objs = list(objects) if objects is not None else list(bpy.context.scene.objects)
    mesh_objs = [o for o in target_objs if o.type == "MESH"]

    for obj in mesh_objs:
        if not obj.data.uv_layers:
            obj.data.uv_layers.new(name="UVMap")
        if ensure_uv2:
            ensure_lightmap_uv2(obj)
        _ensure_no_ngons(obj.data)

    span = _world_horizontal_span(mesh_objs)
    if span >= float(max_span):
        raise ValueError(
            f"GLB horizontal span {span:.3f}m meets or exceeds {max_span:.2f}m limit: {out_path}"
        )

    if bpy.context.object is not None and bpy.context.object.mode != "OBJECT":
        bpy.ops.object.mode_set(mode="OBJECT")

    use_sel = objects is not None
    if use_sel:
        bpy.ops.object.select_all(action="DESELECT")
        for o in target_objs:
            o.hide_viewport = False
            o.select_set(True)
        if target_objs:
            bpy.context.view_layer.objects.active = target_objs[0]

    bpy.ops.export_scene.gltf(
        filepath=str(out_path),
        use_selection=use_sel,
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_normals=True,
        export_tangents=True,
        export_texcoords=True,
        export_extras=True,
        export_image_format="WEBP",
        export_image_quality=int(image_quality),
        export_draco_mesh_compression_enable=False,
    )
    if not out_path.exists() or out_path.stat().st_size == 0:
        raise RuntimeError(f"GLB export failed to write non-empty file: {out_path}")
    return out_path.stat().st_size
