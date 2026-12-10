"""Slice B1 & B1b: Cycles OPTIX high-to-low aircraft, 13 bosses, and 4 fleet GLBs."""
import argparse
from bisect import bisect_right
import json
import math
from math import cos, hypot, pi, sin, tau
from pathlib import Path
import sys

import bmesh
import bpy
import mathutils
import numpy as np

SCRIPT_DIR = Path(__file__).resolve().parent
if str(SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPT_DIR))

from common import (  # noqa: E402
    _get_or_create_gltf_output_group,
    _set_colorspace,
    add_bevel_and_weighted_normals,
    bake_high_to_low,
    clean_scene,
    decimate_lod1,
    export_glb,
    init_cycles_optix,
    make_pbr_material,
    parse_script_args,
    save_image_array,
    set_seed,
    set_smooth_polygons,
    unwrap_smart,
)

MAX_GP01_BYTES = int(7.3 * 1024 * 1024)

ORDERED_GP01_KEYS = [
    "helicopter-niko",
    "helicopter-kyrie",
    "airplane-niko",
    "airplane-kyrie",
    "boss-gunship",
    "boss-storm",
    "boss-interceptor",
    "boss-stage-0-harbor-warden",
    "boss-stage-1-crosswind",
    "boss-stage-2-blackout",
    "boss-stage-3-ridgekeeper",
    "boss-stage-4-whiteout",
    "boss-stage-5-daybreak",
    "boss-stage-6-downpour",
    "boss-stage-7-firebrand",
    "boss-stage-8-borealis",
    "boss-stage-9-tempest",
]


def _srgb_hex(hex_str):
    h = hex_str.lstrip("#")
    vals = []
    for i in (0, 2, 4):
        v = int(h[i : i + 2], 16) / 255.0
        vals.append(v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4)
    return tuple(vals)


def _g2b(p):
    """Convert glTF (+X right, +Y up, -Z fwd) point to Blender (+X right, +Y fwd, +Z up)."""
    return (float(p[0]), float(-p[2]), float(p[1]))


def _unit(v):
    length = hypot(*v)
    if length < 1e-10:
        return (0.0, 0.0, 1.0)
    return tuple(c / length for c in v)


def _cross(a, b):
    return (
        a[1] * b[2] - a[2] * b[1],
        a[2] * b[0] - a[0] * b[2],
        a[0] * b[1] - a[1] * b[0],
    )


class MeshBuilder:
    """Bmesh wrapper storing vertices in glTF coords and building Blender meshes cleanly."""

    def __init__(self):
        self.bm = bmesh.new()
        self.vert_cache = {}
        self.uv_layer = self.bm.loops.layers.uv.new("UVMap")

    def _vert(self, p_gltf):
        bx, by, bz = _g2b(p_gltf)
        key = (round(bx, 5), round(by, 5), round(bz, 5))
        v = self.vert_cache.get(key)
        if v is None:
            v = self.bm.verts.new((bx, by, bz))
            self.vert_cache[key] = v
        return v

    def _assign_uvs(self, face, uvs):
        if uvs is not None:
            for loop, uv in zip(face.loops, uvs):
                loop[self.uv_layer].uv = (float(uv[0]), float(uv[1]))

    def tri(self, mat_idx, a, b, c, uvs=None):
        va, vb, vc = self._vert(a), self._vert(b), self._vert(c)
        if va == vb or vb == vc or vc == va:
            return None
        try:
            f = self.bm.faces.new((va, vb, vc))
            f.material_index = int(mat_idx)
            f.smooth = True
            self._assign_uvs(f, uvs)
            return f
        except ValueError:
            return None

    def quad(self, mat_idx, a, b, c, d, uvs=None):
        va, vb, vc, vd = self._vert(a), self._vert(b), self._vert(c), self._vert(d)
        uniq = []
        for v in (va, vb, vc, vd):
            if v not in uniq:
                uniq.append(v)
        if len(uniq) < 3:
            return None
        try:
            f = self.bm.faces.new(uniq)
            f.material_index = int(mat_idx)
            f.smooth = True
            if uvs is not None and len(uniq) == 4:
                self._assign_uvs(f, uvs)
            return f
        except ValueError:
            u0 = (uvs[0], uvs[1], uvs[2]) if uvs else None
            u1 = (uvs[0], uvs[2], uvs[3]) if uvs else None
            self.tri(mat_idx, a, b, c, uvs=u0)
            self.tri(mat_idx, a, c, d, uvs=u1)
            return None

    def polygon(self, mat_idx, pts):
        if len(pts) < 3:
            return
        if len(pts) == 3:
            self.tri(mat_idx, pts[0], pts[1], pts[2])
            return
        if len(pts) == 4:
            self.quad(mat_idx, pts[0], pts[1], pts[2], pts[3])
            return
        cx = sum(p[0] for p in pts) / len(pts)
        cy = sum(p[1] for p in pts) / len(pts)
        cz = sum(p[2] for p in pts) / len(pts)
        center = (cx, cy, cz)
        for i in range(len(pts)):
            self.tri(mat_idx, center, pts[i], pts[(i + 1) % len(pts)])

    def shell(self, mat_idx, ring_a, ring_b):
        n = len(ring_a)
        for i in range(n):
            j = (i + 1) % n
            self.quad(mat_idx, ring_a[i], ring_a[j], ring_b[j], ring_b[i])

    def box(self, mat_idx, x0, x1, y0, y1, z0, z1, front_mat=None):
        v = [
            (x0, y0, z0),
            (x1, y0, z0),
            (x1, y1, z0),
            (x0, y1, z0),
            (x0, y0, z1),
            (x1, y0, z1),
            (x1, y1, z1),
            (x0, y1, z1),
        ]
        self.quad(front_mat if front_mat is not None else mat_idx, v[1], v[0], v[3], v[2])
        self.quad(mat_idx, v[4], v[5], v[6], v[7])
        self.quad(mat_idx, v[0], v[4], v[7], v[3])
        self.quad(mat_idx, v[5], v[1], v[2], v[6])
        self.quad(mat_idx, v[3], v[7], v[6], v[2])
        self.quad(mat_idx, v[0], v[1], v[5], v[4])

    def spar(self, a, b, radius, mat_idx, end_radius=None, count=8):
        axis = _unit(tuple(e - s for s, e in zip(a, b)))
        ref = (0.0, 1.0, 0.0) if abs(axis[1]) < 0.9 else (1.0, 0.0, 0.0)
        tan = _unit(_cross(ref, axis))
        bitan = _cross(axis, tan)
        r1 = radius if end_radius is None else end_radius

        def sec(p, r):
            return [
                tuple(
                    p[k] + r * (cos(t * tau / count) * tan[k] + sin(t * tau / count) * bitan[k])
                    for k in range(3)
                )
                for t in range(count)
            ]

        near = sec(a, radius)
        far = sec(b, r1)
        self.shell(mat_idx, near, far)
        self.polygon(mat_idx, near[::-1])
        self.polygon(mat_idx, far)

    def plate(self, mat_idx, footprint_xz, height, thickness, side_mat=1):
        top = [(x, height, z) for x, z in footprint_xz]
        bot = [(x, height - thickness, z) for x, z in footprint_xz]
        self.polygon(mat_idx, top[::-1])
        self.polygon(side_mat, bot)
        self.shell(side_mat, bot, top)

    def fin(self, side, x, y, shape_zh, cant, mat_idx, edge_mat=2, thickness=0.08):
        half_t = thickness * 0.5
        near = [(side * (x + cant * h) - half_t, y + h, z) for z, h in shape_zh]
        far = [(side * (x + cant * h) + half_t, y + h, z) for z, h in shape_zh]
        self.polygon(mat_idx, near[::-1])
        self.polygon(mat_idx, far)
        self.shell(edge_mat, near, far)

    def solid_fin(self, outline_zy, x, thickness, mat_idx):
        a = [(x - thickness * 0.5, y, z) for z, y in outline_zy]
        b = [(x + thickness * 0.5, y, z) for z, y in outline_zy]
        self.shell(mat_idx, a, b)
        self.polygon(mat_idx, a[::-1])
        self.polygon(mat_idx, b)

    def loft(self, stations, mat_fn, x=0.0, segments=20, depress=None):
        rings = []
        for i, (z, radius, y, height) in enumerate(stations):
            ring = []
            for j in range(segments):
                ang = j * tau / segments
                c, s = cos(ang), sin(ang)
                py = y + height * s
                if depress is not None:
                    py -= depress(i, s)
                ring.append((x + radius * c, py, z))
            rings.append(ring)
        for i, (a, b) in enumerate(zip(rings, rings[1:])):
            for j in range(segments):
                k = (j + 1) % segments
                m = mat_fn(i, (j + 0.5) * tau / segments)
                self.quad(m, a[j], a[k], b[k], b[j])
        self.polygon(mat_fn(0, 0.0), rings[0][::-1])
        self.polygon(mat_fn(len(stations) - 2, 0.0), rings[-1])

    def nacelle(self, sections, colors, caps, count=14):
        rings = [
            [(x + rx * cos(i * tau / count), y + ry * sin(i * tau / count), z) for i in range(count)]
            for z, x, y, rx, ry in sections
        ]
        for k, (a, b) in enumerate(zip(rings, rings[1:])):
            self.shell(colors[k], a, b)
        self.polygon(caps[0], rings[0][::-1])
        self.polygon(caps[1], rings[-1])

    def shroud_ring(self, cx, cy, cz, r_in, r_out, height, mat_outer, mat_inner, mat_lip, segs=24):
        yb, yt = cy - height * 0.5, cy + height * 0.5
        rings = [
            [(cx + r_out * cos(t * tau / segs), yt, cz + r_out * sin(t * tau / segs)) for t in range(segs)],
            [(cx + r_in * cos(t * tau / segs), yt, cz + r_in * sin(t * tau / segs)) for t in range(segs)],
            [(cx + r_in * cos(t * tau / segs), yb, cz + r_in * sin(t * tau / segs)) for t in range(segs)],
            [(cx + r_out * cos(t * tau / segs), yb, cz + r_out * sin(t * tau / segs)) for t in range(segs)],
        ]
        mats = [mat_lip, mat_inner, mat_inner, mat_outer]
        for k in range(4):
            self.shell(mats[k], rings[k], rings[(k + 1) % 4])

    def add_high_detail(
        self,
        rng,
        panel_mat_indices,
        rivet_mat_idx,
        seam_mat_idx,
        glass_indices=(),
        bolt_size=0.016,
    ):
        """Stamp 3D panel ridges and domed fasteners onto high-poly bmesh."""
        self.bm.normal_update()
        candidates = [
            f
            for f in list(self.bm.faces)
            if f.material_index not in glass_indices and f.calc_area() > 0.008
        ]
        if not candidates:
            return
        step = max(1, len(candidates) // 180)
        for idx in range(0, len(candidates), step):
            f = candidates[idx]
            c = f.calc_center_median()
            n = f.normal
            if n.length < 0.5:
                continue
            area = f.calc_area()
            ref = mathutils.Vector((0.0, 0.0, 1.0)) if abs(n.z) < 0.9 else mathutils.Vector((1.0, 0.0, 0.0))
            t1 = n.cross(ref).normalized()
            t2 = n.cross(t1).normalized()
            r_scale = min(bolt_size * 1.35, max(bolt_size * 0.75, math.sqrt(area) * 0.06))
            offset = t1 * (r_scale * 1.8) if (idx % 2 == 0) else t2 * (r_scale * 1.8)
            pos = c + offset
            rot = mathutils.Matrix((t1, t2, n)).transposed().to_4x4()
            mat = mathutils.Matrix.Translation(pos) @ rot
            res = bmesh.ops.create_cone(
                self.bm,
                cap_ends=True,
                cap_tris=True,
                segments=6,
                radius1=r_scale,
                radius2=r_scale * 0.65,
                depth=r_scale * 0.85,
                matrix=mat,
            )
            rverts = set(res["verts"])
            for rf in self.bm.faces:
                if all(v in rverts for v in rf.verts):
                    rf.material_index = rivet_mat_idx

            if area > 0.04 and f.material_index in panel_mat_indices and rng.random() < 0.48:
                w = min(0.16, math.sqrt(area) * 0.34)
                h = 0.011
                rib_mat = (
                    mathutils.Matrix.Translation(c + n * (h * 0.45))
                    @ rot
                    @ mathutils.Matrix.Diagonal((w, w * 0.24, h, 1.0))
                )
                bres = bmesh.ops.create_cube(self.bm, size=1.0, matrix=rib_mat)
                bverts = set(bres["verts"])
                for bf in self.bm.faces:
                    if all(v in bverts for v in bf.verts):
                        bf.material_index = seam_mat_idx

    def to_object(
        self,
        name,
        materials,
        parent=None,
        location=(0.0, 0.0, 0.0),
        rotation_euler=(0.0, 0.0, 0.0),
    ):
        bmesh.ops.recalc_face_normals(self.bm, faces=self.bm.faces)
        mesh = bpy.data.meshes.new(name + "_mesh")
        self.bm.to_mesh(mesh)
        self.bm.free()

        obj = bpy.data.objects.new(name, mesh)
        bpy.context.scene.collection.objects.link(obj)
        for mat in materials:
            obj.data.materials.append(mat)
        obj.location = location
        obj.rotation_euler = rotation_euler
        if parent is not None:
            obj.parent = parent
        set_smooth_polygons(obj, True)
        return obj


def _mirror(side, outline):
    return [(side * x, z) for x, z in outline][::side]


def _setup_bake_world():
    scene = bpy.context.scene
    if scene.world is None:
        scene.world = bpy.data.worlds.new("BakeWorld")
    scene.world.use_nodes = True
    bg = scene.world.node_tree.nodes.get("Background")
    if bg is not None:
        bg.inputs["Color"].default_value = (0.42, 0.44, 0.48, 1.0)
        bg.inputs["Strength"].default_value = 1.0


def _apply_modifiers(obj):
    if not obj.modifiers:
        return
    prev_active = bpy.context.view_layer.objects.active
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    try:
        for mod in list(obj.modifiers):
            bpy.ops.object.modifier_apply(modifier=mod.name)
    finally:
        if prev_active is not None:
            bpy.context.view_layer.objects.active = prev_active


def _attach_shared_normal_orm(mat, normal_path, orm_path):
    """Attach Cycles-baked Normal + AO maps to preserved secondary materials."""
    if not mat or not mat.use_nodes:
        return
    nt = mat.node_tree
    nodes = nt.nodes
    links = nt.links
    bsdf = nodes.get("Principled BSDF")
    if bsdf is None:
        return

    tex_n = nodes.new("ShaderNodeTexImage")
    img_n = bpy.data.images.load(str(normal_path), check_existing=False)
    _set_colorspace(img_n, "Non-Color")
    tex_n.image = img_n

    nmap = nodes.new("ShaderNodeNormalMap")
    nmap.space = "TANGENT"
    links.new(tex_n.outputs["Color"], nmap.inputs["Color"])
    links.new(nmap.outputs["Normal"], bsdf.inputs["Normal"])

    tex_orm = nodes.new("ShaderNodeTexImage")
    img_orm = bpy.data.images.load(str(orm_path), check_existing=False)
    _set_colorspace(img_orm, "Non-Color")
    tex_orm.image = img_orm

    sep = nodes.new("ShaderNodeSeparateColor")
    sep.mode = "RGB"
    links.new(tex_orm.outputs["Color"], sep.inputs["Color"])

    gltf_group = _get_or_create_gltf_output_group()
    grp = nodes.new("ShaderNodeGroup")
    grp.node_tree = gltf_group
    if "Occlusion" in grp.inputs:
        links.new(sep.outputs["Red"], grp.inputs["Occlusion"])


def _downsample_baked_maps(outputs, dst_prefix, target_size=256, quality=72):
    """Downsample baked Albedo/Normal/ORM maps to 256px for LOD1 cleanly."""
    dst = Path(dst_prefix)
    dst.parent.mkdir(parents=True, exist_ok=True)
    result = {}
    for kind, src_path in outputs.items():
        img = bpy.data.images.load(str(src_path), check_existing=False)
        try:
            is_data = kind in ("normal", "orm")
            _set_colorspace(img, "Non-Color" if is_data else "sRGB")
            img.scale(int(target_size), int(target_size))
            buf = np.empty(target_size * target_size * 4, dtype=np.float32)
            img.pixels.foreach_get(buf)
            arr = buf.reshape((target_size, target_size, 4))
            if kind == "normal":
                n = arr[:, :, :3] * 2.0 - 1.0
                norms = np.maximum(np.linalg.norm(n, axis=2, keepdims=True), 1e-6)
                arr[:, :, :3] = (n / norms) * 0.5 + 0.5
            out_p = dst.parent / f"{dst.name}-{kind}.webp"
            save_image_array(
                out_p,
                arr,
                colorspace="Non-Color" if is_data else "sRGB",
                fmt="WEBP",
                quality=quality,
            )
            result[kind] = out_p
        finally:
            bpy.data.images.remove(img)
    return result


def _rebind_baked_material(mat, maps):
    """Point an existing baked PBR material at downsampled LOD1 textures."""
    if not mat or not mat.use_nodes:
        return
    for node in mat.node_tree.nodes:
        if node.type == "TEX_IMAGE" and node.image is not None:
            name = Path(node.image.filepath).name
            for kind, p in maps.items():
                if f"-{kind}." in name:
                    new_img = bpy.data.images.load(str(p), check_existing=False)
                    _set_colorspace(new_img, "Non-Color" if kind in ("normal", "orm") else "sRGB")
                    node.image = new_img
                    break


# ---------------------------------------------------------------------------
# Player Helicopter & Airplane Builders (exact GP01 envelopes & pivots)
# ---------------------------------------------------------------------------

def _heli_hull_materials(niko):
    paint_hex = "E5821A" if niko else "17B8CC"
    ivory_hex = "EFE0C2" if niko else "D4ECEA"
    oxide_hex = "8A3B16" if niko else "153F5E"
    return [
        make_pbr_material("Sunbird marigold" if niko else "Bluejay cyan", _srgb_hex(paint_hex), 0.34, 0.22),
        make_pbr_material("Sliding door and carbon frames", _srgb_hex("19282E"), 0.41, 0.28),
        make_pbr_material("Smoked cockpit glass", _srgb_hex("2D4951"), 0.16, 0.35, alpha=0.36, glass=True),
        make_pbr_material("Rescue ivory", _srgb_hex(ivory_hex), 0.38, 0.14),
        make_pbr_material("Brushed alloy", _srgb_hex("8DA4AB"), 0.26, 0.84),
        make_pbr_material("Port beacon", _srgb_hex("FF5C47"), 0.30, 0.05, emission=_srgb_hex("FF5C47"), emission_strength=1.4),
        make_pbr_material("Starboard beacon", _srgb_hex("63F3B5"), 0.30, 0.05, emission=_srgb_hex("63F3B5"), emission_strength=1.4),
        make_pbr_material("Amber searchlight", _srgb_hex("FFB85F"), 0.35, 0.10, emission=_srgb_hex("FFB85F"), emission_strength=1.2),
        make_pbr_material("Sunbird oxide" if niko else "Bluejay ink", _srgb_hex(oxide_hex), 0.40, 0.22),
        make_pbr_material("FLIR optic", _srgb_hex("0C1620"), 0.16, 0.45),
    ]


def _build_heli_cabin(mb, niko, detail_slices=1):
    paint, graphite, glass, ivory, alloy, red, green, amber, enamel, optic = range(10)
    stations = (
        [
            (-2.22, 0.05, -0.21, -0.11),
            (-2.05, 0.54, -0.44, 0.12),
            (-1.65, 0.93, -0.59, 0.52),
            (-0.95, 1.07, -0.66, 0.85),
            (-0.48, 1.10, -0.67, 0.90),
            (0.64, 1.10, -0.65, 0.86),
            (1.13, 0.96, -0.54, 0.75),
            (1.58, 0.61, -0.29, 0.58),
            (1.88, 0.34, -0.08, 0.48),
        ]
        if niko
        else [
            (-2.22, 0.04, -0.20, -0.11),
            (-2.05, 0.46, -0.46, 0.15),
            (-1.64, 0.81, -0.60, 0.54),
            (-0.93, 0.97, -0.67, 0.89),
            (-0.50, 1.00, -0.63, 0.94),
            (0.25, 0.98, -0.58, 0.87),
            (0.88, 0.83, -0.49, 0.71),
            (1.48, 0.48, -0.24, 0.50),
            (1.82, 0.26, -0.03, 0.45),
        ]
    )
    exp = 0.73 if niko else 0.95

    def sample(z, angle, side):
        end = len(stations) - 1
        idx = next((i for i in range(end) if z <= stations[i + 1][0]), end - 1)
        a, b = stations[idx : idx + 2]
        prev = stations[max(0, idx - 1)]
        nxt = stations[min(end, idx + 2)]
        w = b[0] - a[0]
        f = min(1.0, max(0.0, (z - a[0]) / w))

        def cubic(k):
            s0 = w * (b[k] - prev[k]) / (b[0] - prev[0])
            s1 = w * (nxt[k] - a[k]) / (nxt[0] - a[0])
            return (
                (2 * f ** 3 - 3 * f ** 2 + 1) * a[k]
                + (f ** 3 - 2 * f ** 2 + f) * s0
                + (-2 * f ** 3 + 3 * f ** 2) * b[k]
                + (f ** 3 - f ** 2) * s1
            )

        bw, lo_y, hi_y = (cubic(k) for k in (1, 2, 3))
        t = (angle - 0.5) * pi
        sn, cs = sin(t), max(0.0, cos(t))
        x = bw * cs ** exp if abs(t) < pi * 0.5 - 1e-8 else 0.0
        y = (hi_y + lo_y) * 0.5 + (hi_y - lo_y) * 0.5 * (1.0 if sn >= 0 else -1.0) * abs(sn) ** exp
        return (side * x, y, z)

    def patch(side, z0, z1, t0, t1, mat, slices=1, levels=1):
        if not isinstance(t0, tuple):
            t0 = (t0, t0)
        if not isinstance(t1, tuple):
            t1 = (t1, t1)
        rings = []
        for i in range(slices + 1):
            u = i / slices
            lo_t = t0[0] + (t0[1] - t0[0]) * u
            hi_t = t1[0] + (t1[1] - t1[0]) * u
            rings.append([sample(z0 + (z1 - z0) * u, lo_t + (hi_t - lo_t) * j / levels, side) for j in range(levels + 1)])
        for i in range(slices):
            for j in range(levels):
                corners = [rings[i][j], rings[i][j + 1], rings[i + 1][j + 1], rings[i + 1][j]]
                if side < 0:
                    corners = corners[::-1]
                mb.quad(mat, *corners)

    nose, end = stations[0][0], stations[-1][0]
    front = (-2.06, -0.53 if niko else -0.49)
    side_win = (front[1] + 0.085, 0.60 if niko else 0.42)
    rear = (side_win[1] + 0.11, 1.05 if niko else 0.90)
    panes = [front, side_win, rear]
    z_breaks = sorted({nose, end, *(s[0] for s in stations), *(z for p in panes for z in p)})
    sill = 0.515 if niko else 0.495
    levels = [0.0, 0.15, 0.30, 0.365, sill, 0.655, 0.77, 0.824, 0.915, 0.979, 1.0]

    for side in (-1, 1):
        for a, b in zip(z_breaks, z_breaks[1:]):
            zc = (a + b) * 0.5
            pane = next((i for i, (lo, hi) in enumerate(panes) if lo <= zc <= hi), None)
            top_t = (0.979, 0.824, 0.77)[pane] if pane is not None else 0.0
            for lo, hi in zip(levels, levels[1:]):
                tc = (lo + hi) * 0.5
                mat = graphite if tc < 0.15 else (enamel if tc < 0.30 else paint)
                if pane is not None and sill < tc < top_t:
                    mat = glass
                elif pane == 0 and tc >= 0.979:
                    mat = graphite
                elif front[1] < zc < side_win[0] and tc > sill:
                    mat = graphite
                elif 0.40 <= tc <= 0.49 and a >= -1.8:
                    mat = ivory
                sl = max(1, round((b - a) / (0.14 if detail_slices > 1 else 0.24)))
                patch(side, a, b, lo, hi, mat, slices=sl)

    for z in (nose, end):
        ring = [sample(z, k / 16, 1) for k in range(17)] + [sample(z, k / 16, -1) for k in range(15, 0, -1)]
        mb.polygon(paint, ring[::-1] if z == nose else ring)

    # Recessed cabin interior tub & bulkheads
    mb.box(graphite, -0.68, 0.68, -0.34, -0.30, -1.68, 0.54)
    mb.box(enamel, -0.70, -0.25, -0.34, 0.64, -0.38, -0.30)
    mb.box(enamel, 0.25, 0.70, -0.34, 0.64, -0.38, -0.30)
    mb.box(graphite, -0.36, 0.36, -0.32, 0.06, -1.68, -1.36)

    # Hull cheek strakes, wire-strike cutters, rescue winch hoist
    for side in (-1, 1):
        mb.box(enamel if side > 0 else graphite, side * 0.48, side * 0.62, -0.42, -0.24, -1.72, -1.10)
        mb.box(alloy, side * 0.72, side * 0.78, 0.64, 0.70, -0.40, 0.86)
    mb.box(alloy, -0.025, 0.025, 0.62, 0.86, -1.52, -1.24)
    mb.box(graphite, -0.025, 0.025, -0.74, -0.52, -1.62, -1.36)

    wx = 1.06 if niko else 0.92
    mb.nacelle(
        [(-0.08, wx, 0.58, 0.11, 0.10), (0.06, wx, 0.58, 0.14, 0.13), (0.26, wx, 0.58, 0.14, 0.13), (0.36, wx, 0.58, 0.09, 0.08)],
        [paint, ivory, enamel],
        (graphite, graphite),
        12,
    )
    mb.spar((wx - 0.18, 0.56, 0.14), (wx + 0.12, 0.52, 0.14), 0.035, alloy, count=8)
    mb.spar((wx + 0.11, 0.52, 0.14), (wx + 0.11, 0.28, 0.14), 0.024, amber, count=6)

    # Skids + float fairings + chin FLIR / searchlight
    for side in (-1, 1):
        x = (1.28 if niko else 1.09) * side
        rail = [(x * 0.89, -0.78, -1.65), (x * 0.96, -0.99, -1.42), (x, -1.07, -1.12), (x, -1.07, 1.14), (x * 0.98, -0.99, 1.43)]
        for i, (a, b) in enumerate(zip(rail, rail[1:])):
            mb.spar(a, b, 0.075, graphite if i == 2 else alloy, count=8)
        for z in (-0.84, 0.76):
            mb.spar((side * 0.66, -0.39, z - 0.12), (x, -1.02, z + 0.18), 0.070, alloy, count=8)
            mb.spar((x, -1.07, z + 0.01), (x, -1.07, z + 0.30), 0.088, ivory, count=8)
        if niko:
            mb.nacelle(
                [
                    (-1.22, side * 1.01, -0.34, 0.065, 0.08),
                    (-0.92, side * 1.045, -0.31, 0.23, 0.19),
                    (-0.56, side * 1.055, -0.30, 0.25, 0.20),
                    (0.76, side * 1.055, -0.29, 0.25, 0.20),
                    (1.16, side * 1.00, -0.25, 0.10, 0.11),
                ],
                [enamel, paint, ivory, enamel],
                (enamel, enamel),
                12,
            )
        bx = side * (1.22 if niko else 0.91)
        mb.spar((bx - 0.04 * side, -0.02, 0.72), (bx + 0.055 * side, -0.02, 0.72), 0.075, red if side < 0 else green, count=8)

    mb.spar((-0.24, -0.44, -1.78), (-0.24, -0.58, -1.80), 0.082, graphite, count=8)
    mb.nacelle(
        [(-1.96, -0.24, -0.60, 0.09, 0.09), (-1.88, -0.24, -0.60, 0.15, 0.15), (-1.70, -0.24, -0.59, 0.14, 0.14)],
        [optic, enamel],
        (optic, graphite),
        12,
    )
    mb.nacelle(
        [(-1.94, 0.32, -0.48, 0.12, 0.11), (-1.88, 0.32, -0.48, 0.17, 0.15), (-1.68, 0.31, -0.44, 0.14, 0.12)],
        [alloy, graphite],
        (amber, graphite),
        12,
    )

    # Engines & rotor mast collar
    if niko:
        for side in (-1, 1):
            x = side * 0.47
            mb.nacelle(
                [
                    (-0.60, x, 0.82, 0.22, 0.15),
                    (-0.46, x, 0.86, 0.31, 0.23),
                    (-0.28, x, 0.87, 0.34, 0.25),
                    (0.46, x, 0.85, 0.33, 0.25),
                    (0.84, x, 0.83, 0.24, 0.18),
                    (1.10, x, 0.85, 0.20, 0.14),
                ],
                [alloy, ivory, paint, enamel, alloy],
                (graphite, graphite),
                16,
            )
    else:
        mb.nacelle(
            [
                (-0.66, 0, 0.84, 0.18, 0.10),
                (-0.40, 0, 0.89, 0.38, 0.16),
                (-0.23, 0, 0.92, 0.42, 0.20),
                (0.52, 0, 0.85, 0.41, 0.24),
                (0.88, 0, 0.75, 0.30, 0.20),
                (1.32, 0, 0.62, 0.12, 0.12),
            ],
            [enamel, ivory, enamel, paint, paint],
            (graphite, enamel),
            16,
        )
        for side in (-1, 1):
            mb.nacelle(
                [(0.31, 0.32 * side, 0.82, 0.14, 0.12), (0.62, 0.40 * side, 0.84, 0.16, 0.14), (0.86, 0.43 * side, 0.84, 0.12, 0.10)],
                [enamel, alloy],
                (enamel, graphite),
                12,
            )
    mb.spar((0, 0.92, 0.10), (0, 1.18, 0.10), 0.24, graphite, 0.18, 12)
    mb.spar((0, 1.15, 0.10), (0, 1.43, 0.10), 0.108, alloy, count=12)
    mb.spar((0, 1.22, 0.10), (0, 1.31, 0.10), 0.21, enamel, count=12)

    # Tail boom, horizontal tailplane, vertical fin / fenestron shroud
    mb.nacelle(
        [
            (1.33, 0, 0.22, 0.57, 0.38),
            (1.75, 0, 0.27, 0.38, 0.29),
            (2.52, 0, 0.36, 0.255, 0.225),
            (3.22, 0, 0.45, 0.165, 0.17),
            (3.60, 0, 0.48, 0.145, 0.145),
            (4.34 if niko else 3.90, 0, 0.54, 0.10, 0.10),
        ],
        [paint, paint, ivory, enamel, paint],
        (paint, enamel),
        14,
    )
    for side in (-1, 1):
        secs = (
            [(0.06, 2.74, 3.52, 0.43), (0.97, 2.86, 3.50, 0.46), (1.31, 2.91, 3.46, 0.48)]
            if niko
            else [(0.06, 2.71, 3.30, 0.47), (0.88, 3.14, 3.61, 0.62), (1.32, 3.42, 3.72, 0.74)]
        )
        rings = [
            [(side * x, h, f), (side * x, h + 0.08, f + 0.13), (side * x, h + 0.035, b), (side * x, h - 0.028, b - 0.04)]
            for x, f, b, h in secs
        ]
        for j, (ra, rb) in enumerate(zip(rings, rings[1:])):
            for k in range(4):
                nk = (k + 1) % 4
                c = ivory if (j == 1 and niko) else enamel if (j == 1 or k == 3) else paint
                q = [ra[k], ra[nk], rb[nk], rb[k]]
                mb.quad(c, *(q if side > 0 else q[::-1]))
        mb.polygon(enamel, rings[-1] if side > 0 else rings[-1][::-1])
        if not niko:
            mb.solid_fin([(3.40, 0.74), (3.63, 1.07), (3.77, 1.08), (3.72, 0.71)], side * 1.31, 0.06, ivory)

    if niko:
        mb.solid_fin([(3.33, 0.42), (3.91, 1.44), (4.47, 1.53), (4.61, 0.50), (4.45, 0.21)], 0.0, 0.17, paint)
        mb.solid_fin([(3.91, 1.44), (4.13, 1.79), (4.49, 1.81), (4.47, 1.53)], 0.0, 0.17, ivory)
        mb.spar((0.0, 0.55, 4.28), (0.26, 0.55, 4.28), 0.11, alloy, count=10)
    else:
        rings = []
        for x, r in [(-0.19, 0.50), (-0.19, 0.376), (0.32, 0.376), (0.32, 0.50)]:
            ring = []
            for i in range(28):
                ang = i * tau / 28
                aft = 0.08 * max(0.0, cos(ang)) ** 2 if r == 0.50 else 0.0
                ring.append((x, 0.55 + r * sin(ang), 4.28 + r * cos(ang) + aft))
            rings.append(ring)
        for k in range(4):
            m = graphite if k == 1 else ivory if k in (0, 2) else paint
            mb.shell(m, rings[k], rings[(k + 1) % 4])
        mb.solid_fin([(3.89, 0.98), (4.29, 1.65), (4.70, 1.84), (4.63, 1.45), (4.47, 1.01)], 0.0, 0.16, enamel)
        mb.spar((-0.16, 0.55, 4.28), (0.26, 0.55, 4.28), 0.08, alloy, count=10)


def _build_cockpit_mfd(parent, pos_gltf, hw=0.25, hh=0.11):
    mats = [
        make_pbr_material("Cockpit MFD", _srgb_hex("103834"), 0.22, 0.12, emission=_srgb_hex("1E9E8C"), emission_strength=1.1),
        make_pbr_material("MFD_Bezel", _srgb_hex("19282E"), 0.42, 0.28),
    ]
    mb = MeshBuilder()
    mb.box(1, -hw - 0.025, hw + 0.025, -hh - 0.02, hh + 0.02, -0.035, 0.025)
    # Front-facing screen quad with explicit [0,1] UVs facing pilot (+Z in glTF)
    tilt = 0.06
    p_bl = (-hw, -hh, 0.028 + tilt * 0.5)
    p_br = (hw, -hh, 0.028 + tilt * 0.5)
    p_tr = (hw, hh, 0.028 - tilt * 0.5)
    p_tl = (-hw, hh, 0.028 - tilt * 0.5)
    mb.quad(0, p_bl, p_br, p_tr, p_tl, uvs=((0, 0), (1, 0), (1, 1), (0, 1)))
    return mb.to_object("cockpit-mfd", mats, parent=parent, location=_g2b(pos_gltf))


def _build_pilot_seat(parent, paint_hex, ivory_hex, suit_hex, offsets, pos_gltf):
    mats = [
        make_pbr_material("Seat_Frame", _srgb_hex("19282E"), 0.42, 0.28),
        make_pbr_material("Seat_Alloy", _srgb_hex("8DA4AB"), 0.28, 0.78),
        make_pbr_material("Pilot flight suit", _srgb_hex(suit_hex), 0.74, 0.05),
        make_pbr_material("Pilot visor", _srgb_hex("0C1620"), 0.16, 0.45),
        make_pbr_material("Pilot_Harness", _srgb_hex(paint_hex), 0.36, 0.20),
        make_pbr_material("Pilot_Helmet", _srgb_hex(ivory_hex), 0.38, 0.14),
    ]
    mb = MeshBuilder()
    for idx, cx in enumerate(offsets):
        mb.box(0, cx - 0.16, cx + 0.16, 0.0, 0.08, -0.15, 0.15)
        mb.box(0, cx - 0.15, cx + 0.15, 0.08, 0.50, 0.09, 0.17)
        mb.spar((cx, 0.03, -0.22), (cx, 0.26, -0.27), 0.022, 1, count=6)
        mb.box(2, cx - 0.13, cx + 0.13, 0.08, 0.46, -0.06, 0.09)
        mb.box(4 if idx == 0 else 5, cx - 0.10, cx + 0.10, 0.25, 0.47, -0.068, -0.02)
        mb.nacelle(
            [(-0.11, cx, 0.59, 0.075, 0.075), (0.0, cx, 0.59, 0.115, 0.115), (0.11, cx, 0.59, 0.080, 0.080)],
            [5, 5],
            (5, 5),
            10,
        )
        mb.nacelle(
            [(-0.12, cx, 0.585, 0.085, 0.055), (-0.03, cx, 0.585, 0.11, 0.06)],
            [3],
            (3, 3),
            10,
        )
    return mb.to_object("pilot-seat", mats, parent=parent, location=_g2b(pos_gltf))


def _build_heli_rotor(name, niko, small, location_gltf, rotation_euler):
    """Dedicated rotor object with separate dielectric paint/composite materials."""
    paint_hex = "EC972B" if niko else "19C3CF"
    ivory_hex = "F4E5C8" if niko else "DCEFEA"
    mats = [
        make_pbr_material(f"{name}_Composite", _srgb_hex("19282E"), 0.42, 0.18),
        make_pbr_material(f"{name}_TipStripe", _srgb_hex(ivory_hex), 0.38, 0.14),
        make_pbr_material(f"{name}_Livery", _srgb_hex(paint_hex), 0.34, 0.20),
        make_pbr_material(f"{name}_HubAlloy", _srgb_hex("8DA4AB"), 0.26, 0.78),
    ]
    comp, tip, livery, alloy = 0, 1, 2, 3
    mb = MeshBuilder()
    count = (3 if niko else 7) if small else 4
    radius = (0.65 if niko else 0.353) if small else 3.34
    if small:
        tip_hw = (0.075 + 0.034 / radius) if niko else 0.105
        secs = [(0.10, 0.033, 0.0), (0.34, 0.107, -0.025), (0.72, 0.12, 0.003), (1.0, tip_hw, 0.075)]
    else:
        secs = [
            (0.055, 0.030, 0.0),
            (0.22, 0.061, -0.014),
            (0.55, 0.060, -0.014),
            (0.76, 0.059, -0.006),
            (0.92, 0.056, 0.030 if niko else 0.070),
            (1.0, 0.031, 0.068 if niko else 0.121),
        ]
    for blade in range(count):
        theta = blade * tau / count

        def span(sf, ch, h):
            r = radius * sf
            return (r * cos(theta) + ch * sin(theta), h, -r * sin(theta) + ch * cos(theta))

        def ring(sec):
            rf, cf, sw = sec
            c = cf * radius
            s = sw * radius
            dy = 0.022 if not small else 0.011
            return [span(rf, s - c, 0.0), span(rf, s - c * 0.5, dy), span(rf, s + c, 0.0), span(rf, s - c * 0.3, -dy)]

        for k, (sa, sb) in enumerate(zip(secs, secs[1:])):
            ra, rb = ring(sa), ring(sb)
            col = (comp if k < 2 else tip) if small else (alloy if k == 0 else comp if k in (1, 2) else livery if k == 3 else tip)
            mb.shell(col, ra, rb)
            if k == len(secs) - 2:
                mb.polygon(col, rb)
    if not small:
        mb.spar((0, -0.09, 0), (0, 0.07, 0), 0.24, comp, 0.20, 14)
        mb.spar((0, 0.07, 0), (0, 0.14, 0), 0.17, alloy, 0.10, 14)
        for blade in range(count):
            theta = blade * tau / count
            c, s = cos(theta), sin(theta)
            mb.spar((0.15 * c, -0.02, -0.15 * s), (0.42 * c, 0.0, -0.42 * s), 0.052, comp, 0.04, 8)
    else:
        mb.spar((0, -0.05, 0), (0, 0.055, 0), 0.085, alloy, count=12)

    return mb.to_object(name, mats, location=_g2b(location_gltf), rotation_euler=rotation_euler)


def _sample_stations(stations, coord):
    i = max(0, min(len(stations) - 2, bisect_right([row[0] for row in stations], coord) - 1))
    a, b = stations[i : i + 2]
    t = (coord - a[0]) / (b[0] - a[0])
    return tuple(lo + (hi - lo) * t for lo, hi in zip(a[1:], b[1:]))


def _air_hull_materials(sunbird):
    paint_hex = "F4A337" if sunbird else "35D2E6"
    ivory_hex = "FFF0CC" if sunbird else "DAF3F3"
    acc_hex = "AD4C22" if sunbird else "246580"
    return [
        make_pbr_material("Flight amber" if sunbird else "Glacier cyan", _srgb_hex(paint_hex), 0.32, 0.20),
        make_pbr_material("Carbon blue", _srgb_hex("172D43"), 0.42, 0.20),
        make_pbr_material("Canopy deep glass", _srgb_hex("2D4951"), 0.16, 0.35, alpha=0.36, glass=True),
        make_pbr_material("Rescue ivory", _srgb_hex(ivory_hex), 0.40, 0.12),
        make_pbr_material("Brushed alloy", _srgb_hex("829499"), 0.28, 0.80),
        make_pbr_material("Port beacon", _srgb_hex("FF5C47"), 0.30, 0.05, emission=_srgb_hex("FF5C47"), emission_strength=1.4),
        make_pbr_material("Starboard beacon", _srgb_hex("63F3B5"), 0.30, 0.05, emission=_srgb_hex("63F3B5"), emission_strength=1.4),
        make_pbr_material("Burnt copper" if sunbird else "Deep ocean", _srgb_hex(acc_hex), 0.35, 0.24),
    ]


def _build_air_hull(mb, sunbird, segs=28):
    paint, navy, glass, pearl, steel, port, stbd, accent = range(8)
    body = [
        (-2.84, 0.43, 0.00, 0.42),
        (-2.76, 0.52, 0.00, 0.50),
        (-2.63, 0.57, 0.01, 0.54),
        (-2.46, 0.63, 0.01, 0.58),
        (-1.72, 0.64, 0.00, 0.60),
        (-1.30, 0.69, 0.01, 0.62),
        (-0.54, 0.73, -0.01, 0.60),
        (0.36, 0.67, 0.02, 0.55),
        (0.98, 0.53, 0.02, 0.44),
        (1.57, 0.39, 0.08, 0.34),
        (2.20, 0.24, 0.10, 0.23),
        (2.64, 0.14, 0.12, 0.15),
        (2.78, 0.05, 0.12, 0.08),
    ]

    def livery(i, a):
        s = sin(a)
        if i == 0:
            return steel
        if i in (1, 2):
            return navy if i == 1 else pearl
        if s < -0.52:
            return navy
        if -0.52 <= s < -0.23:
            return accent
        if i == 9:
            return pearl
        if i in (3, 4) and s > 0.73:
            return accent if sunbird else navy
        return paint

    def cockpit_well(i, s):
        if i in (5, 6) and s > 0.58:
            return 0.34 * ((s - 0.58) / 0.42)
        return 0.0

    mb.loft(body, livery, segments=segs, depress=cockpit_well)
    mb.loft([(-2.854, 0.34, 0.0, 0.33), (-2.845, 0.415, 0.0, 0.40)], lambda i, a: navy, segments=segs)
    mb.loft(
        [(-3.225, 0.033, 0.0, 0.033), (-3.17, 0.166, 0.0, 0.166), (-3.05, 0.265, 0.0, 0.265), (-2.96, 0.295, 0.0, 0.295)],
        lambda i, a: (pearl if sunbird else paint) if i < 2 else steel,
        segments=segs,
    )

    can_rows = (
        [
            (-1.53, 0.35, 0.34, 0.15),
            (-1.30, 0.51, 0.35, 0.34),
            (-0.82, 0.58, 0.35, 0.66),
            (-0.09, 0.58, 0.35, 0.75),
            (0.52, 0.51, 0.32, 0.65),
            (0.96, 0.35, 0.31, 0.40),
            (1.23, 0.21, 0.27, 0.24),
        ]
        if sunbird
        else [
            (-1.59, 0.26, 0.34, 0.15),
            (-1.33, 0.44, 0.35, 0.36),
            (-0.86, 0.53, 0.36, 0.67),
            (-0.12, 0.55, 0.36, 0.74),
            (0.54, 0.45, 0.32, 0.62),
            (0.91, 0.30, 0.31, 0.40),
            (1.30, 0.18, 0.26, 0.21),
        ]
    )

    def can_mat(i, a):
        elev = sin(a)
        if elev < 0.36:
            return navy
        if i in (2, 4) or (sunbird and abs(cos(a)) < 0.095 and i == 3):
            return steel
        if i in (0, 5):
            return paint if i == 5 else navy
        return glass

    mb.loft(can_rows, can_mat, segments=segs)

    sun_wing = [
        (0.0, -1.33, 1.44, 0.03, 0.34),
        (0.50, -1.32, 1.45, -0.04, 0.34),
        (0.90, -1.17, 1.18, -0.22, 0.29),
        (1.31, -1.11, 0.97, -0.31, 0.23),
        (2.05, -1.03, 0.91, -0.12, 0.19),
        (2.94, -0.86, 0.83, 0.12, 0.15),
        (3.48, -0.66, 0.73, 0.21, 0.11),
        (3.78, -0.43, 0.59, 0.25, 0.08),
        (3.95, -0.03, 0.25, 0.28, 0.05),
    ]
    jay_wing = [
        (0.0, -1.50, 1.37, 0.02, 0.35),
        (0.52, -1.48, 1.37, -0.02, 0.34),
        (0.89, -1.25, 1.05, -0.09, 0.26),
        (1.30, -1.19, 0.85, -0.08, 0.18),
        (2.12, -0.83, 0.95, -0.02, 0.16),
        (3.18, -0.15, 1.06, 0.11, 0.12),
        (3.65, 0.18, 1.18, 0.20, 0.09),
        (3.95, 0.70, 1.29, 0.57, 0.044),
    ]
    sun_stab = [(0.0, 1.30, 2.72, 0.16, 0.13), (0.57, 1.51, 2.74, 0.18, 0.12), (1.24, 1.78, 2.69, 0.23, 0.08), (1.70, 2.19, 2.43, 0.29, 0.05)]
    jay_stab = [(0.0, 1.32, 2.68, 0.16, 0.14), (0.61, 1.48, 2.71, 0.18, 0.12), (1.13, 1.81, 2.74, 0.23, 0.09), (1.68, 2.25, 2.78, 0.28, 0.06)]
    section = [(0.0, 0.0), (0.10, 0.56), (0.30, 0.79), (0.69, 0.45), (0.76, 0.35), (1.0, 0.0)]

    def skin_pt(rows, side, sp, ch, top=True):
        lead, trail, y, depth = _sample_stations(rows, sp)
        camber, = _sample_stations(section, ch)
        return (side * sp, y + depth * camber * (1.0 if top else -0.56), lead + (trail - lead) * ch)

    main_w = sun_wing if sunbird else jay_wing
    stab_w = sun_stab if sunbird else jay_stab
    chords = [0.0, 0.10, 0.30, 0.50, 0.69, 0.76, 0.88, 1.0]
    for side in (-1, 1):
        for rows, is_stab in ((main_w, False), (stab_w, True)):
            bands = [0.76, 0.86, 1.18, 1.29] if is_stab else ([0.93, 1.23, 1.85, 2.43, 2.78, 2.97, 3.34, 3.52] if sunbird else [0.94, 1.28, 1.80, 2.31, 2.46, 2.70, 3.09, 3.42])
            spans = sorted(set([r[0] for r in rows] + bands))
            for x0, x1 in zip(spans, spans[1:]):
                for c0, c1 in zip(chords, chords[1:]):
                    for top in (True, False):
                        m = paint
                        if is_stab and (0.76 <= x0 < 0.86 or x0 >= 1.29):
                            m = pearl if sunbird else navy
                        elif not is_stab and sunbird:
                            if x0 >= 3.52 or 0.93 <= x0 < 1.23:
                                m = navy
                            elif 2.43 <= x0 < 2.78 or 2.97 <= x0 < 3.34:
                                m = pearl
                            elif c1 <= 0.10 and x0 < 2.43:
                                m = accent
                        elif not is_stab:
                            if x0 >= 3.42 or 0.94 <= x0 < 1.28 or (c0 >= 0.76 and x0 > 1.28):
                                m = navy
                            elif 2.31 <= x0 < 2.46 or 2.70 <= x0 < 3.09:
                                m = pearl
                        if not top and c0 >= 0.76:
                            m = accent
                        corners = [(x0, c0), (x0, c1), (x1, c1), (x1, c0)]
                        if (side > 0) != top:
                            corners.reverse()
                        mb.quad(m, *(skin_pt(rows, side, x, c, top) for x, c in corners))
            xtip = spans[-1]
            for c0, c1 in zip(chords, chords[1:]):
                poly = [skin_pt(rows, side, xtip, c0), skin_pt(rows, side, xtip, c1), skin_pt(rows, side, xtip, c1, False), skin_pt(rows, side, xtip, c0, False)]
                if side < 0:
                    poly.reverse()
                mb.polygon(navy, poly)

        lead, trail, h_tip, _ = _sample_stations(main_w, 3.87)
        ztip = lead + (trail - lead) * 0.33
        mb.spar((side * 3.88, h_tip + 0.03, ztip - 0.05), (side * 3.88, h_tip + 0.03, ztip + 0.06), 0.042, port if side < 0 else stbd, count=10)
        for sp in (1.42, 2.30, 3.12):
            pl = skin_pt(main_w, side, sp, 0.62, False)
            pa = skin_pt(main_w, side, sp, 0.86, False)
            mb.spar((pl[0], pl[1] - 0.025, pl[2]), (pa[0], pa[1] - 0.02, pa[2]), 0.040, navy, 0.020, 8)
        for i in range(3):
            z = -2.24 + 0.20 * i
            mb.nacelle(
                [(z, side * 0.58, -0.09, 0.055, 0.065), (z + 0.09, side * 0.60, -0.06, 0.095, 0.105), (z + 0.18, side * 0.58, -0.05, 0.065, 0.072)],
                [steel, navy],
                (steel, navy),
                10,
            )
        if not sunbird:
            mb.nacelle(
                [(1.59, side * 0.90, 0.22, 0.035, 0.04), (1.85, side * 0.90, 0.23, 0.095, 0.11), (2.40, side * 0.90, 0.25, 0.088, 0.10), (2.72, side * 0.90, 0.27, 0.038, 0.05)],
                [accent, paint, accent],
                (navy, navy),
                12,
            )
            mb.fin(side, 0.90, 0.22, [(1.29, 0.0), (1.81, 0.60), (2.13, 1.04), (2.55, 1.04), (2.75, 0.02)], 0.42, paint, navy, 0.11)

    if sunbird:
        mb.solid_fin([(0.84, 0.23), (1.76, 1.13), (2.21, 1.66), (2.47, 1.66), (2.76, 0.23)], 0.0, 0.14, paint)

    mb.box(navy, -0.38, 0.38, 0.31, 0.36, -1.32, 0.38)
    mb.box(navy, -0.36, 0.36, 0.35, 0.70, 0.28, 0.39)
    mb.box(navy, -0.07, 0.07, 0.33, 0.45, 1.15, 1.65)
    mb.solid_fin([(1.30, 0.42), (1.45, 0.70), (1.62, 0.68), (1.56, 0.42)], 0.0, 0.036, steel)
    mb.nacelle(
        [(-1.62, 0.0, -0.58, 0.12, 0.06), (-1.42, 0.0, -0.61, 0.21, 0.11), (-0.74, 0.0, -0.60, 0.20, 0.10), (-0.18, 0.0, -0.52, 0.11, 0.05)],
        [steel, navy, accent],
        (navy, navy),
        12,
    )


def _build_propeller(sunbird):
    paint_hex = "F4A337" if sunbird else "35D2E6"
    ivory_hex = "FFF0CC" if sunbird else "DAF3F3"
    mats = [
        make_pbr_material("Prop_Composite", _srgb_hex("172D43"), 0.40, 0.18),
        make_pbr_material("Prop_TipStripe", _srgb_hex(ivory_hex), 0.38, 0.14),
        make_pbr_material("Prop_HubAlloy", _srgb_hex("829499"), 0.28, 0.78),
        make_pbr_material("Prop_Accent", _srgb_hex(paint_hex), 0.32, 0.20),
    ]
    comp, tip, alloy = 0, 1, 2
    mb = MeshBuilder()
    count = 3 if sunbird else 4
    secs = [
        (0.18, -0.075, 0.082, 0.043),
        (0.38, -0.106, 0.14, 0.052),
        (0.68, -0.099, 0.212, 0.043),
        (0.86, -0.050, 0.227, 0.032),
        (1.046, 0.105, 0.170, 0.012),
    ]
    for i in range(count):
        ang = 0.18 + i * tau / count

        def sec(row):
            r, l, h, d = row

            def vx(t, y):
                return (r * cos(ang) - t * sin(ang), y, r * sin(ang) + t * cos(ang))

            return [vx(l, -d), vx(h, 0.0), vx(h, d), vx(l, 0.0)]

        for j, (sa, sb) in enumerate(zip(secs, secs[1:])):
            col = tip if j >= 2 else alloy if j == 0 else comp
            mb.shell(col, sec(sa), sec(sb))
        mb.polygon(tip, sec(secs[-1]))
        mb.spar((0.08 * cos(ang), 0.0, 0.08 * sin(ang)), (0.19 * cos(ang), 0.0, 0.19 * sin(ang)), 0.046, alloy, 0.040, 8)
    mb.spar((0.0, -0.04, 0.0), (0.0, 0.04, 0.0), 0.13, comp, 0.11, 14)
    return mb.to_object("propeller", mats, location=_g2b((0.0, 0.0, -2.95)), rotation_euler=(-pi * 0.5, 0.0, 0.0))


# ---------------------------------------------------------------------------
# Boss Builders (3 legacy + 10 stage bosses)
# ---------------------------------------------------------------------------

SKIN, DARK, EDGE, STRIPE, GLASS, LAMP = range(6)


def _boss_materials(skin_hex, stripe_hex, signal_hex):
    return [
        make_pbr_material("Enamel upper panels", _srgb_hex(skin_hex), 0.34, 0.27),
        make_pbr_material("Carbon belly", _srgb_hex("273038"), 0.50, 0.36),
        make_pbr_material("Machined alloy", _srgb_hex("A8AFAB"), 0.28, 0.64),
        make_pbr_material("Identity stripe", _srgb_hex(stripe_hex), 0.40, 0.22),
        make_pbr_material("Laminated cockpit glass", _srgb_hex("2D4951"), 0.16, 0.35, alpha=1.0, glass=True),
        make_pbr_material("Recessed running lamps", _srgb_hex(signal_hex), 0.28, 0.12, emission=_srgb_hex(signal_hex), emission_strength=1.8),
    ]


def _add_boss_canopy(mb, stations, segs=22):
    def pane(i, a):
        if sin(a) < 0.12 or i in (0, len(stations) - 2):
            return DARK
        if i == 2 or abs(cos(a)) < 0.12:
            return EDGE
        return GLASS

    mb.loft(stations, pane, segments=segs)


def _add_boss_nacelle(mb, x, y, nose, length, rad, segs=20):
    prof = [(0.0, 0.72), (0.06, 0.96), (0.20, 1.0), (0.60, 1.0), (0.85, 0.86), (1.0, 0.65)]
    mb.loft(
        [(nose + f * length, rad * r, y, rad * r * 0.92) for f, r in prof],
        lambda i, a: [EDGE, DARK, SKIN, SKIN, EDGE][i] if sin(a) > -0.45 else DARK,
        x=x,
        segments=segs,
    )
    for z, r in ((nose, rad * 0.68), (nose + length, rad * 0.60)):
        mb.spar((x, y, z - 0.02), (x, y, z + 0.02), r * 0.82, DARK, count=14)


def _build_boss_rotor_obj(name, mats, radius=2.3, blades=4, hub_rad=0.24, chord=0.26, location=(0.0, 0.0, 0.0), rot_x=0.0):
    mb = MeshBuilder()
    for b_idx in range(blades):
        ang = b_idx * tau / blades
        c0, s0 = cos(ang), sin(ang)
        corners = [
            (0.14, -chord * 0.48),
            (radius * 0.22, -chord * 0.70),
            (radius * 0.95, chord * 0.08),
            (radius, chord * 0.95),
            (radius * 0.88, chord * 1.10),
            (radius * 0.22, chord * 0.45),
        ]
        rot = [(u * c0 - v * s0, u * s0 + v * c0) for u, v in corners]
        mb.plate(DARK, rot, 0.02, 0.06, EDGE)
        tips = [
            (radius * 0.80, -chord * 0.04),
            (radius * 0.90, chord * 0.02),
            (radius * 0.98, chord * 0.96),
            (radius * 0.87, chord * 1.04),
        ]
        trot = [(u * c0 - v * s0, u * s0 + v * c0) for u, v in tips]
        mb.plate(STRIPE, trot, 0.028, 0.012, STRIPE)
    mb.spar((0.0, -0.08, 0.0), (0.0, 0.12, 0.0), hub_rad, EDGE, hub_rad * 0.58, 12)
    return mb.to_object(name, mats, location=_g2b(location), rotation_euler=(rot_x, 0.0, 0.0))


def _build_boss_armor_obj(name, side, mats, length=2.0, width=0.45, height=0.42, loc=(0.0, 0.0, 0.0)):
    mb = MeshBuilder()
    # Uses Identity stripe, Carbon belly, Machined alloy (avoids sampling hull-UV Enamel map)
    mb.plate(STRIPE, _mirror(side, [(0.04, -length * 0.5), (width, -length * 0.35), (width * 0.92, length * 0.42), (0.02, length * 0.5)]), height * 0.5, height, DARK)
    mb.plate(EDGE, _mirror(side, [(0.10, -length * 0.34), (width * 0.82, -length * 0.24), (width * 0.78, length * 0.22), (0.08, length * 0.28)]), height * 0.52, 0.04, DARK)
    for z in (-length * 0.28, 0.0, length * 0.28):
        mb.spar((side * width * 0.85, -height * 0.15, z), (side * (width + 0.10), 0.06, z), 0.055, EDGE, count=8)
    return mb.to_object(name, mats, location=_g2b(loc))


def _build_boss_turret_obj(mats, barrels=2, scale=1.0, loc=(0.0, 0.0, 0.0)):
    mb = MeshBuilder()
    mb.loft(
        [(-0.36 * scale, 0.16 * scale, 0.0, 0.14 * scale), (-0.18 * scale, 0.32 * scale, 0.0, 0.24 * scale), (0.20 * scale, 0.34 * scale, 0.0, 0.24 * scale), (0.38 * scale, 0.20 * scale, 0.0, 0.16 * scale)],
        lambda i, a: EDGE if i == 0 else DARK if sin(a) < 0 else STRIPE,
        segments=14,
    )
    offsets = (0.0,) if barrels == 1 else (-0.13 * scale, 0.13 * scale)
    for ox in offsets:
        mb.spar((ox, -0.04 * scale, -0.24 * scale), (ox, -0.04 * scale, -0.98 * scale), 0.055 * scale, EDGE, 0.042 * scale, 10)
        mb.spar((ox, -0.04 * scale, -0.96 * scale), (ox, -0.04 * scale, -1.08 * scale), 0.064 * scale, LAMP, 0.052 * scale, 10)
    mb.box(STRIPE, -0.22 * scale, 0.22 * scale, 0.12 * scale, 0.22 * scale, -0.12 * scale, 0.14 * scale)
    return mb.to_object("turret-0", mats, location=_g2b(loc))


def _boss_blueprint(slug):
    """Return palette + geometry builder specs for each of the 13 GP01 bosses."""
    if slug == "boss-gunship":
        return "8A968E", "F1A247", "FF843E", "Warden armored gondola", dict(
            hull=[(-3.8, 0.13, -0.15, 0.28), (-3.53, 0.68, -0.12, 0.6), (-2.87, 1.12, -0.04, 0.92), (-1.8, 1.25, 0.02, 1.03), (-0.9, 1.3, 0.04, 1.05), (1.62, 1.22, 0.1, 0.98), (2.55, 0.82, 0.17, 0.68), (3.36, 0.37, 0.35, 0.41), (3.64, 0.25, 0.39, 0.29)],
            canopy=[(-3.53, 0.24, 0.14, 0.18), (-3.15, 0.71, 0.27, 0.48), (-2.55, 1.02, 0.31, 0.77), (-1.52, 1.05, 0.42, 0.74), (-1.28, 0.93, 0.52, 0.57)],
            kind="twin_rotor",
            nacelle_x=2.84,
            rotor_r=2.42,
            armor_loc=(1.22, 0.12, -0.10),
            turret_loc=(0.0, -0.92, -2.28),
            turret_scale=0.95,
        )
    if slug == "boss-interceptor":
        return "984957", "EDAB78", "FF9160", "Interceptor cranked airframe", dict(
            hull=[(-5.15, 0.05, -0.02, 0.07), (-4.3, 0.38, -0.01, 0.29), (-3.02, 0.69, 0.02, 0.51), (-1.38, 0.91, 0.08, 0.61), (0.11, 1.02, 0.08, 0.7), (1.01, 0.98, 0.06, 0.61), (2.6, 0.63, 0.03, 0.47), (3.41, 0.34, 0.1, 0.29)],
            canopy=[(-3.65, 0.18, 0.18, 0.15), (-3.05, 0.4, 0.28, 0.39), (-2.30, 0.61, 0.35, 0.64), (-1.18, 0.56, 0.42, 0.55), (-0.42, 0.19, 0.43, 0.1)],
            kind="cranked",
            armor_loc=(1.45, 0.14, -0.05),
            turret_loc=(0.0, -0.64, -1.75),
            turret_scale=0.78,
        )
    if slug == "boss-storm":
        return "8297B2", "D1CE9C", "70D7FF", "Storm shield and outriggers", dict(
            kind="disc_storm",
            armor_loc=(3.65, 0.04, 0.25),
            turret_loc=(0.0, -0.92, -1.65),
            turret_scale=0.85,
        )
    if slug == "boss-stage-0-harbor-warden":
        return "748794", "F4963D", "FF7E3A", "Harbor Warden patrol hull", dict(
            hull=[(-4.05, 0.18, -0.16, 0.24), (-3.65, 0.72, -0.12, 0.56), (-2.85, 1.16, -0.02, 0.88), (-1.65, 1.28, 0.05, 0.98), (0.20, 1.26, 0.08, 0.96), (1.75, 1.06, 0.14, 0.80), (2.85, 0.56, 0.28, 0.48), (3.72, 0.22, 0.38, 0.25)],
            canopy=[(-3.60, 0.26, 0.14, 0.18), (-3.12, 0.74, 0.28, 0.46), (-2.42, 1.04, 0.32, 0.72), (-1.52, 1.06, 0.42, 0.68), (-1.22, 0.90, 0.50, 0.50)],
            kind="twin_rotor",
            radar_mast=True,
            nacelle_x=2.90,
            rotor_r=2.35,
            armor_loc=(1.32, 0.10, -0.18),
            turret_loc=(0.0, -0.92, -2.42),
            turret_scale=1.08,
        )
    if slug == "boss-stage-1-crosswind":
        return "35414E", "5EE5F5", "72F3FF", "Crosswind stealth fuselage", dict(
            hull=[(-4.90, 0.06, -0.02, 0.06), (-4.05, 0.52, -0.02, 0.20), (-2.65, 1.05, 0.02, 0.38), (-1.05, 1.24, 0.06, 0.48), (0.65, 1.18, 0.05, 0.44), (2.25, 0.86, 0.04, 0.34), (3.45, 0.42, 0.06, 0.20)],
            canopy=[(-3.35, 0.20, 0.14, 0.14), (-2.65, 0.46, 0.24, 0.36), (-1.75, 0.64, 0.30, 0.54), (-0.85, 0.60, 0.34, 0.48), (-0.25, 0.28, 0.30, 0.20)],
            kind="stealth_fan",
            armor_loc=(1.32, 0.12, -0.15),
            turret_loc=(0.0, -0.52, -2.05),
            turret_scale=0.90,
        )
    if slug == "boss-stage-2-blackout":
        return "3F456E", "B68EFF", "C9A3FF", "Blackout EMP storm carrier", dict(
            kind="disc_blackout",
            armor_loc=(4.45, 0.04, 0.0),
            turret_loc=(0.0, -0.98, -1.78),
            turret_scale=0.96,
        )
    if slug == "boss-stage-3-ridgekeeper":
        return "7A614F", "F09644", "FFAD58", "Ridgekeeper mining crane hull", dict(
            hull=[(-4.10, 0.30, -0.08, 0.28), (-3.55, 0.98, 0.02, 0.72), (-2.35, 1.25, 0.14, 0.88), (-1.20, 1.15, 0.18, 0.80), (-0.40, 0.74, 0.28, 0.54), (2.75, 0.58, 0.36, 0.42), (3.55, 0.28, 0.42, 0.26)],
            canopy=[(-3.62, 0.34, 0.20, 0.20), (-3.08, 0.82, 0.36, 0.48), (-2.20, 0.94, 0.44, 0.58), (-1.55, 0.74, 0.50, 0.42)],
            kind="crane",
            armor_loc=(1.45, 0.14, -0.65),
            turret_loc=(0.0, -0.95, -2.45),
            turret_scale=1.18,
        )
    if slug == "boss-stage-4-whiteout":
        return "B6C8D4", "FF8B47", "9DF2FF", "Whiteout polar tilt-rotor hull", dict(
            hull=[(-4.15, 0.20, -0.12, 0.22), (-3.68, 0.78, -0.08, 0.58), (-2.65, 1.18, 0.0, 0.86), (-1.10, 1.28, 0.04, 0.92), (1.35, 1.18, 0.08, 0.84), (2.65, 0.72, 0.20, 0.56), (3.65, 0.28, 0.36, 0.28)],
            canopy=[(-3.65, 0.28, 0.18, 0.18), (-3.05, 0.78, 0.30, 0.48), (-2.18, 0.98, 0.38, 0.64), (-1.42, 0.88, 0.44, 0.50)],
            kind="tilt_rotor",
            armor_loc=(1.38, 0.12, -0.15),
            turret_loc=(0.0, -0.92, -2.35),
            turret_scale=1.05,
        )
    if slug == "boss-stage-5-daybreak":
        return "946646", "F4D078", "FFD27E", "Daybreak citadel gunship", dict(
            hull=[(-4.55, 0.10, -0.06, 0.16), (-3.88, 0.66, -0.04, 0.48), (-2.65, 1.15, 0.04, 0.82), (-0.85, 1.30, 0.08, 0.92), (1.15, 1.18, 0.12, 0.80), (2.75, 0.68, 0.22, 0.48), (3.65, 0.26, 0.34, 0.24)],
            canopy=[(-3.65, 0.22, 0.20, 0.16), (-2.95, 0.64, 0.32, 0.44), (-1.95, 0.86, 0.42, 0.60), (-1.15, 0.74, 0.46, 0.46)],
            kind="citadel",
            armor_loc=(1.36, 0.10, -0.12),
            turret_loc=(0.0, -0.86, -2.28),
            turret_scale=1.06,
        )
    if slug == "boss-stage-6-downpour":
        return "356E78", "E8D14A", "7CF6EA", "Downpour twin-hull carrier", dict(
            kind="catamaran",
            armor_loc=(2.82, -0.14, -0.30),
            turret_loc=(0.0, -0.12, -1.95),
            turret_scale=1.05,
        )
    if slug == "boss-stage-7-firebrand":
        return "45383B", "F26430", "FF8B3D", "Firebrand incendiary command bomber", dict(
            hull=[(-4.85, 0.14, -0.04, 0.18), (-4.05, 0.64, -0.02, 0.50), (-2.65, 1.08, 0.04, 0.76), (-0.65, 1.24, 0.06, 0.84), (1.35, 1.08, 0.08, 0.72), (2.95, 0.62, 0.16, 0.44), (3.95, 0.24, 0.24, 0.22)],
            canopy=[(-4.10, 0.24, 0.24, 0.18), (-3.35, 0.58, 0.36, 0.42), (-2.25, 0.82, 0.44, 0.58), (-1.25, 0.72, 0.46, 0.46)],
            kind="bomber",
            armor_loc=(1.42, -0.12, -0.10),
            turret_loc=(0.0, -0.92, -1.55),
            turret_scale=1.12,
        )
    if slug == "boss-stage-8-borealis":
        return "668299", "7CF5E2", "98FAFF", "Borealis forward-swept interceptor", dict(
            hull=[(-5.30, 0.05, 0.0, 0.06), (-4.35, 0.42, 0.02, 0.30), (-2.85, 0.88, 0.06, 0.56), (-0.95, 1.12, 0.08, 0.66), (0.95, 1.04, 0.06, 0.58), (2.75, 0.64, 0.08, 0.38), (3.75, 0.28, 0.12, 0.20)],
            canopy=[(-3.60, 0.20, 0.22, 0.16), (-2.85, 0.48, 0.34, 0.44), (-1.85, 0.64, 0.40, 0.60), (-0.85, 0.52, 0.40, 0.46)],
            kind="forward_swept",
            armor_loc=(1.45, 0.10, -0.18),
            turret_loc=(0.0, -0.64, -1.95),
            turret_scale=0.92,
        )
    return "33353D", "FF6E38", "FFA24D", "Tempest dreadnought hull", dict(
        hull=[(-4.55, 0.18, -0.12, 0.26), (-3.85, 0.86, -0.06, 0.66), (-2.65, 1.38, 0.04, 0.98), (-0.65, 1.54, 0.08, 1.10), (1.55, 1.36, 0.12, 0.94), (2.95, 0.86, 0.22, 0.60), (3.85, 0.36, 0.34, 0.30)],
        canopy=[(-3.82, 0.32, 0.20, 0.20), (-3.15, 0.84, 0.34, 0.50), (-2.25, 1.12, 0.40, 0.74), (-1.25, 1.05, 0.46, 0.64)],
        kind="dreadnought",
        armor_loc=(1.62, 0.10, -0.18),
        turret_loc=(0.0, -1.04, -2.42),
        turret_scale=1.25,
    )


def _populate_boss_hull(mb, cfg, segs=26):
    kind = cfg["kind"]
    rotors = []

    if "hull" in cfg:
        mb.loft(cfg["hull"], lambda i, a: DARK if sin(a) < -0.24 else (STRIPE if -0.24 < sin(a) < 0.12 else SKIN), segments=segs)
    if "canopy" in cfg:
        _add_boss_canopy(mb, cfg["canopy"], segs=max(18, segs - 2))

    if kind == "twin_rotor":
        if cfg.get("radar_mast"):
            mb.box(EDGE, -0.20, 0.20, 0.94, 1.72, 0.10, 0.86)
            mb.box(STRIPE, -0.92, 0.92, 1.66, 1.84, 0.34, 0.58)
            mb.box(LAMP, -0.94, -0.76, 1.68, 1.82, 0.32, 0.60)
            mb.box(LAMP, 0.76, 0.94, 1.68, 1.82, 0.32, 0.60)
        else:
            mb.box(EDGE, -0.22, 0.22, 1.02, 1.24, -0.45, 0.55)
        nx = cfg["nacelle_x"]
        for s in (-1, 1):
            mb.plate(SKIN, _mirror(s, [(0.75, -1.00), (2.78, -0.65), (3.42, 0.14), (3.10, 1.22), (0.88, 0.94)]), 0.50, 0.36)
            mb.plate(STRIPE, _mirror(s, [(1.55, -0.78), (2.15, -0.68), (2.40, 1.06), (1.75, 0.98)]), 0.52, 0.02, EDGE)
            _add_boss_nacelle(mb, s * nx, 0.43, -1.16, 2.26, 0.58, segs=max(16, segs - 4))
            mb.spar((s * nx, 0.72, 0.0), (s * nx, 1.47, 0.0), 0.19, DARK, 0.15, 12)
            mb.fin(s, 0.64, 0.20, [(1.80, 0.0), (2.45, 0.34), (3.30, 1.38), (3.62, 1.30), (3.35, 0.02)], 0.18, SKIN)
            mb.plate(SKIN, _mirror(s, [(0.28, 2.12), (1.64, 2.75), (1.63, 3.07), (0.23, 2.90)]), 0.47, 0.14)
            mb.spar((s * 0.80, -0.26, -3.12), (s * 0.94, -0.16, -2.82), 0.09, LAMP, count=8)
            mb.spar((s * 0.65, -0.54, -2.12), (s * 0.80, -1.12, -1.81), 0.075, EDGE, count=8)
            mb.spar((s * 0.80, -1.12, -2.33), (s * 0.80, -1.12, 0.41), 0.105, DARK, count=8)
            rotors.append((f"boss-rotor-{'port' if s < 0 else 'starboard'}", cfg["rotor_r"], 4, 0.25, 0.28, (s * nx, 1.48, 0.0), 0.0))

    elif kind == "cranked":
        for s in (-1, 1):
            mb.plate(SKIN, _mirror(s, [(0.55, -2.53), (1.48, -1.46), (4.29, 1.54), (4.97, 1.89), (4.72, 2.42), (2.62, 1.82), (0.76, 1.27)]), 0.10, 0.24)
            mb.plate(STRIPE, _mirror(s, [(1.65, -1.17), (2.07, -0.66), (3.17, 1.65), (2.80, 1.51)]), 0.12, 0.02, EDGE)
            mb.plate(DARK, _mirror(s, [(0.50, 1.47), (1.30, 1.72), (2.46, 3.33), (1.42, 3.16), (0.49, 2.68)]), 0.27, 0.16)
            _add_boss_nacelle(mb, s * 0.97, 0.04, -1.17, 3.98, 0.43, segs=max(16, segs - 4))
            mb.fin(s, 1.04, 0.31, [(0.64, 0.0), (1.22, 0.48), (2.39, 1.66), (2.77, 1.62), (2.57, 0.04)], 0.30, SKIN)
            mb.spar((s * 3.94, 0.09, 1.91), (s * 4.56, 0.11, 2.11), 0.047, LAMP, count=8)

    elif kind in ("disc_storm", "disc_blackout"):
        is_blackout = kind == "disc_blackout"
        rings = (
            [(0.20, 1.02), (0.92, 1.12), (1.62, 0.88), (2.38, 0.54), (3.08, 0.24), (3.58, 0.08), (3.65, -0.08), (3.28, -0.26), (2.60, -0.44), (1.68, -0.68), (0.88, -0.88), (0.20, -0.94)]
            if is_blackout
            else [(0.18, 0.92), (0.89, 1.03), (1.55, 0.82), (2.31, 0.52), (3.02, 0.24), (3.56, 0.10), (3.67, -0.05), (3.36, -0.21), (2.71, -0.37), (1.72, -0.60), (0.90, -0.82), (0.21, -0.88)]
        )
        n_az = 40 if segs >= 24 else 28
        for j in range(n_az):
            a = j * tau / n_az
            c = (j + 1) * tau / n_az
            for i, ((r1, y1), (r2, y2)) in enumerate(zip(rings, rings[1:])):
                mat = [GLASS, GLASS, EDGE if j % 6 == 0 else SKIN, SKIN, DARK, EDGE, DARK, DARK, DARK, SKIN, DARK][i]
                mb.quad(mat, (r1 * cos(a), y1, r1 * sin(a)), (r1 * cos(c), y1, r1 * sin(c)), (r2 * cos(c), y2, r2 * sin(c)), (r2 * cos(a), y2, r2 * sin(a)))
            mb.tri(GLASS, (0.0, rings[0][1], 0.0), (rings[0][0] * cos(c), rings[0][1], rings[0][0] * sin(c)), (rings[0][0] * cos(a), rings[0][1], rings[0][0] * sin(a)))
            mb.tri(DARK, (0.0, rings[-1][1], 0.0), (rings[-1][0] * cos(a), rings[-1][1], rings[-1][0] * sin(a)), (rings[-1][0] * cos(c), rings[-1][1], rings[-1][0] * sin(c)))
        if is_blackout:
            mb.shroud_ring(0.0, -0.04, 0.0, 3.85, 4.48, 0.52, SKIN, DARK, EDGE, 36)
            for k in range(6):
                ang = k * tau / 6 + pi / 6
                px, pz = 4.18 * cos(ang), 4.18 * sin(ang)
                mb.spar((px, -0.58, pz), (px, 0.72, pz), 0.18, DARK, 0.14, 10)
                mb.spar((px, 0.46, pz), (px, 0.86, pz), 0.22, LAMP, 0.10, 10)
                mb.spar((3.45 * cos(ang), 0.0, 3.45 * sin(ang)), (px, 0.0, pz), 0.13, EDGE, count=8)
            rotors.append(("boss-rotor-core", 3.55, 6, 0.35, 0.24, (0.0, -0.32, 0.0), 0.0))
        else:
            for sector in range(3):
                center = -pi * 0.5 + sector * tau / 3
                for t in (-0.56, 0.56):
                    a = center + t
                    mb.spar((3.0 * cos(a), 0.11, 3.0 * sin(a)), (4.26 * cos(a), -0.15, 4.26 * sin(a)), 0.14, DARK, 0.13, 8)
                arc_segs = 12
                for j in range(arc_segs):
                    a = center - 0.78 + 1.56 * j / arc_segs
                    c = a + 1.56 / arc_segs

                    def sec(t):
                        return [(3.76 * cos(t), 0.04, 3.76 * sin(t)), (4.14 * cos(t), 0.24, 4.14 * sin(t)), (4.61 * cos(t), 0.14, 4.61 * sin(t)), (4.80 * cos(t), -0.10, 4.80 * sin(t)), (4.51 * cos(t), -0.43, 4.51 * sin(t)), (4.10 * cos(t), -0.46, 4.10 * sin(t))]

                    u, v = sec(a), sec(c)
                    for k, mat in enumerate((DARK, SKIN, EDGE, STRIPE if j in (0, arc_segs - 1) else SKIN, DARK, LAMP if j % 3 == 0 else DARK)):
                        nk = (k + 1) % len(u)
                        mb.quad(mat, u[k], v[k], v[nk], u[nk])

    elif kind == "stealth_fan":
        for s in (-1, 1):
            mb.plate(SKIN, _mirror(s, [(0.95, -2.10), (4.45, 0.55), (4.75, 1.65), (2.15, 1.55), (0.90, 1.15)]), 0.14, 0.20)
            mb.plate(STRIPE, _mirror(s, [(1.35, -1.55), (3.95, 0.65), (3.85, 1.05), (1.30, -1.10)]), 0.16, 0.02, EDGE)
            mb.shroud_ring(s * 2.55, 0.14, -0.05, 1.12, 1.46, 0.40, SKIN, DARK, EDGE, 24)
            mb.fin(s, 0.88, 0.22, [(1.35, 0.0), (2.05, 0.55), (3.12, 1.42), (3.44, 1.36), (3.15, 0.04)], 0.42, SKIN)
            mb.spar((s * 4.25, 0.14, 1.25), (s * 4.68, 0.16, 1.58), 0.055, LAMP, count=8)
            rotors.append((f"boss-rotor-{'port' if s < 0 else 'starboard'}", 1.06, 6, 0.20, 0.18, (s * 2.55, 0.14, -0.05), 0.0))

    elif kind == "crane":
        mb.box(EDGE, -0.45, 0.45, 0.78, 1.06, -1.80, 2.20)
        for z in (-1.2, -0.2, 0.8, 1.8):
            mb.box(STRIPE, -0.52, 0.52, 0.74, 1.10, z - 0.12, z + 0.12)
        for s in (-1, 1):
            mb.spar((s * 0.85, 0.36, -0.65), (s * 2.55, 0.42, -0.35), 0.20, EDGE, 0.16, 10)
            _add_boss_nacelle(mb, s * 2.65, 0.35, -1.85, 2.75, 0.64, segs=18)
            mb.spar((s * 2.65, 0.35, -2.05), (s * 2.65, 0.35, -1.80), 0.28, LAMP, 0.22, 12)
            mb.spar((s * 2.65, 0.72, -0.25), (s * 2.65, 1.48, -0.25), 0.20, DARK, 0.16, 10)
            mb.fin(s, 0.68, 0.32, [(2.25, 0.0), (2.75, 0.48), (3.42, 1.25), (3.65, 1.18), (3.48, 0.02)], 0.12, SKIN)
            rotors.append((f"boss-rotor-{'port' if s < 0 else 'starboard'}", 2.25, 4, 0.26, 0.28, (s * 2.65, 1.50, -0.25), 0.0))

    elif kind == "tilt_rotor":
        for s in (-1, 1):
            _add_boss_nacelle(mb, s * 0.62, -0.42, -3.55, 1.10, 0.24, segs=14)
            mb.spar((s * 0.62, -0.42, -3.65), (s * 0.62, -0.42, -3.50), 0.18, LAMP, 0.18, 10)
            mb.plate(SKIN, _mirror(s, [(0.72, -1.15), (3.45, -0.72), (3.55, 0.68), (0.82, 0.95)]), 0.76, 0.34)
            mb.plate(STRIPE, _mirror(s, [(2.15, -0.90), (2.85, -0.80), (2.92, 0.65), (2.20, 0.78)]), 0.78, 0.02, EDGE)
            _add_boss_nacelle(mb, s * 3.65, 0.64, -1.25, 2.55, 0.68, segs=18)
            mb.spar((s * 3.65, 0.94, -0.10), (s * 3.65, 1.56, -0.10), 0.24, EDGE, 0.18, 12)
            mb.fin(s, 0.72, 0.28, [(2.20, 0.0), (2.78, 0.42), (3.55, 1.38), (3.85, 1.32), (3.55, 0.02)], 0.22, SKIN)
            rotors.append((f"boss-rotor-{'port' if s < 0 else 'starboard'}", 2.52, 4, 0.28, 0.30, (s * 3.65, 1.58, -0.10), 0.0))

    elif kind == "citadel":
        mb.solid_fin([(-1.05, 0.82), (0.15, 1.72), (1.85, 1.88), (2.75, 1.15), (2.45, 0.72)], 0.0, 0.28, SKIN)
        mb.solid_fin([(0.15, 1.72), (0.55, 2.15), (1.75, 2.18), (1.85, 1.88)], 0.0, 0.20, STRIPE)
        for s in (-1, 1):
            mb.plate(SKIN, _mirror(s, [(0.82, -1.35), (3.15, -0.40), (3.55, 0.95), (1.85, 1.25), (0.88, 0.92)]), 0.22, 0.28)
            mb.plate(STRIPE, _mirror(s, [(1.35, -1.05), (2.65, -0.52), (2.88, 0.85), (1.52, 0.95)]), 0.24, 0.02, EDGE)
            mb.shroud_ring(s * 2.75, 0.36, 0.15, 1.18, 1.54, 0.46, SKIN, DARK, EDGE, 24)
            mb.fin(s, 1.02, 0.26, [(1.40, 0.0), (2.05, 0.45), (3.10, 1.35), (3.42, 1.30), (3.10, 0.02)], 0.26, SKIN)
            mb.spar((s * 3.45, 0.24, 0.45), (s * 3.85, 0.26, 0.68), 0.065, LAMP, count=8)
            rotors.append((f"boss-rotor-{'port' if s < 0 else 'starboard'}", 1.12, 5, 0.22, 0.20, (s * 2.75, 0.36, 0.15), 0.0))

    elif kind == "catamaran":
        mb.box(SKIN, -1.65, 1.65, 0.08, 0.86, -1.65, 1.45)
        mb.box(STRIPE, -1.45, 1.45, 0.86, 0.98, -1.25, 1.05)
        _add_boss_canopy(mb, [(-1.75, 0.32, 0.62, 0.18), (-1.35, 0.78, 0.72, 0.42), (-0.55, 0.94, 0.76, 0.48), (0.25, 0.72, 0.74, 0.36)], segs=18)
        for s in (-1, 1):
            mb.loft([(-4.20, 0.14, -0.45, 0.22), (-3.55, 0.64, -0.32, 0.56), (-2.15, 0.82, -0.24, 0.68), (0.95, 0.84, -0.22, 0.68), (2.75, 0.66, -0.18, 0.54), (3.65, 0.28, -0.10, 0.28)], lambda i, a: DARK if sin(a) < -0.15 else (STRIPE if i == 1 else SKIN), x=s * 1.92, segments=18)
            _add_boss_nacelle(mb, s * 2.55, -0.86, -2.85, 5.20, 0.36, segs=14)
            mb.spar((s * 1.92, 0.48, -0.20), (s * 1.92, 1.38, -0.20), 0.20, EDGE, 0.15, 10)
            mb.fin(s, 1.92, 0.42, [(1.95, 0.0), (2.48, 0.36), (3.32, 1.24), (3.62, 1.18), (3.35, 0.02)], 0.08, SKIN)
            mb.spar((s * 1.92, -0.16, -3.72), (s * 1.92, -0.12, -3.45), 0.10, LAMP, count=8)
            rotors.append((f"boss-rotor-{'port' if s < 0 else 'starboard'}", 2.25, 4, 0.25, 0.26, (s * 1.92, 1.40, -0.20), 0.0))

    elif kind == "bomber":
        mb.solid_fin([(1.85, 0.36), (2.65, 1.05), (3.55, 1.92), (3.92, 1.88), (3.65, 0.28)], 0.0, 0.24, SKIN)
        for s in (-1, 1):
            mb.plate(SKIN, _mirror(s, [(0.75, -1.85), (4.85, 1.15), (4.95, 2.05), (2.15, 1.65), (0.80, 1.25)]), 0.18, 0.26)
            mb.plate(STRIPE, _mirror(s, [(1.35, -1.25), (4.25, 1.10), (4.30, 1.55), (1.42, -0.75)]), 0.20, 0.02, EDGE)
            _add_boss_nacelle(mb, s * 2.15, -0.38, -1.35, 2.85, 0.52, segs=18)
            mb.plate(SKIN, _mirror(s, [(0.25, 2.25), (1.75, 2.95), (1.75, 3.45), (0.25, 3.25)]), 0.26, 0.16)
            mb.spar((s * 4.55, 0.18, 1.45), (s * 4.92, 0.20, 1.78), 0.06, LAMP, count=8)
            rotors.append((f"boss-rotor-{'port' if s < 0 else 'starboard'}", 0.46, 8, 0.14, 0.10, (s * 2.15, -0.38, -1.22), pi * 0.5))

    elif kind == "forward_swept":
        for s in (-1, 1):
            mb.plate(SKIN, _mirror(s, [(0.55, -2.95), (1.85, -2.15), (1.85, -1.65), (0.62, -1.95)]), 0.14, 0.12)
            mb.plate(SKIN, _mirror(s, [(0.88, -0.35), (4.65, -2.15), (4.90, -1.25), (1.95, 1.05), (0.85, 1.35)]), 0.10, 0.22)
            mb.plate(STRIPE, _mirror(s, [(1.30, -0.15), (4.20, -1.75), (4.35, -1.35), (1.42, 0.45)]), 0.12, 0.02, EDGE)
            _add_boss_nacelle(mb, s * 1.08, 0.08, -1.20, 3.85, 0.44, segs=18)
            mb.fin(s, 1.05, 0.30, [(0.85, 0.0), (1.55, 0.48), (2.72, 1.55), (3.12, 1.48), (2.82, 0.02)], 0.34, SKIN)
            mb.spar((s * 4.55, 0.12, -1.85), (s * 4.85, 0.14, -1.45), 0.055, LAMP, count=8)
            rotors.append((f"boss-rotor-{'port' if s < 0 else 'starboard'}", 0.36, 8, 0.12, 0.09, (s * 1.08, 0.08, -1.08), pi * 0.5))

    elif kind == "dreadnought":
        mb.box(SKIN, -0.72, 0.72, 0.88, 1.52, -1.15, 1.25)
        _add_boss_canopy(mb, [(-1.12, 0.44, 1.32, 0.24), (-0.55, 0.64, 1.38, 0.36), (0.25, 0.58, 1.36, 0.32), (0.68, 0.34, 1.32, 0.20)], segs=16)
        mb.box(STRIPE, -0.36, 0.36, 1.52, 1.88, 0.15, 0.95)
        for s in (-1, 1):
            mb.plate(SKIN, _mirror(s, [(0.85, -1.45), (3.35, -0.78), (3.78, 0.45), (3.25, 1.48), (0.95, 1.15)]), 0.46, 0.42)
            mb.plate(STRIPE, _mirror(s, [(1.65, -1.15), (2.85, -0.70), (3.12, 1.15), (1.78, 1.02)]), 0.48, 0.025, EDGE)
            _add_boss_nacelle(mb, s * 3.35, 0.28, -2.05, 3.65, 0.72, segs=18)
            mb.spar((s * 3.35, 0.28, -2.25), (s * 3.35, 0.28, -1.95), 0.32, LAMP, 0.24, 12)
            mb.shroud_ring(s * 3.35, 1.22, -0.05, 1.36, 1.72, 0.44, SKIN, DARK, EDGE, 24)
            mb.fin(s, 0.85, 0.36, [(1.75, 0.0), (2.45, 0.48), (3.45, 1.52), (3.80, 1.44), (3.48, 0.04)], 0.22, SKIN)
            mb.spar((s * 0.95, -0.28, -3.45), (s * 1.12, -0.16, -3.12), 0.11, LAMP, count=8)
            rotors.append((f"boss-rotor-{'port' if s < 0 else 'starboard'}", 1.30, 5, 0.26, 0.24, (s * 3.35, 1.22, -0.05), 0.0))

    return rotors


# ---------------------------------------------------------------------------
# B1b Hero Fleet Builders (4 surface/sea rescue & threat targets, < 12m span)
# ---------------------------------------------------------------------------

def _build_fleet_cutter(mb):
    hull, dark, alloy, accent, glass, lamp = range(6)
    s = 0.76
    stations = [
        (-5.6 * s, 0.04, -1.1 * s, 0.4 * s),
        (-4.5 * s, 1.4 * s, -0.8 * s, 1.0 * s),
        (-2.2 * s, 2.3 * s, -0.7 * s, 1.2 * s),
        (1.8 * s, 2.4 * s, -0.7 * s, 1.2 * s),
        (4.8 * s, 2.2 * s, -0.6 * s, 1.1 * s),
    ]
    mb.loft(stations, lambda i, a: accent if 0.1 < sin(a) < 0.45 else (dark if sin(a) < -0.3 else hull), segments=24)
    mb.box(dark, -2.1 * s, 2.1 * s, 0.0, 0.11 * s, -4.0 * s, 4.6 * s)
    mb.box(hull, -1.5 * s, 1.5 * s, 0.13 * s, 1.13 * s, -3.8 * s, -1.5 * s)
    mb.box(glass, -1.3 * s, 1.3 * s, 0.72 * s, 1.08 * s, -3.88 * s, -3.72 * s)
    mb.box(accent, -1.65 * s, 1.65 * s, 1.16 * s, 1.32 * s, -3.6 * s, -1.7 * s)
    mb.box(alloy, -0.85 * s, 0.85 * s, 2.15 * s, 2.28 * s, -2.7 * s, -2.5 * s)
    mb.box(lamp, -0.65 * s, 0.65 * s, 2.32 * s, 2.44 * s, -2.65 * s, -2.55 * s)
    for side in (-1, 1):
        mb.spar((side * 0.9 * s, 0.2 * s, -1.2 * s), (side * 0.9 * s, 1.5 * s, -1.1 * s), 0.18 * s, dark, 0.15 * s, 12)
        mb.spar((side * 1.4 * s, 0.4 * s, 2.8 * s), (side * 1.4 * s, 0.4 * s, 4.1 * s), 0.28 * s, accent, 0.24 * s, 12)
        mb.spar((side * 2.0 * s, 0.45 * s, -1.4 * s), (side * 2.0 * s, 0.45 * s, 4.2 * s), 0.045, alloy, count=8)
        for pz in (-1.2, 0.0, 1.2, 2.4, 3.6):
            mb.spar((side * 2.0 * s, 0.1 * s, pz * s), (side * 2.0 * s, 0.48 * s, pz * s), 0.04, alloy, count=6)
    mb.spar((1.2 * s, 0.2 * s, 3.2 * s), (0.8 * s, 1.5 * s, 3.9 * s), 0.12 * s, alloy, count=10)
    mb.box(accent, -1.1 * s, 1.1 * s, 0.13 * s, 0.19 * s, 1.1 * s, 1.6 * s)
    mb.box(accent, -0.25 * s, 0.25 * s, 0.20 * s, 0.25 * s, 0.3 * s, 2.4 * s)


def _build_fleet_train(mb):
    hull, dark, alloy, accent, glass, lamp = range(6)
    for cz, length, is_cab in ((-2.75, 4.8, True), (2.75, 4.8, False)):
        mb.box(dark, -1.45, 1.45, -1.25, -0.87, cz - length * 0.5, cz + length * 0.5)
        if is_cab:
            mb.box(accent, -1.44, 1.44, -0.84, -0.46, cz - 2.3, cz + 2.35)
            mb.box(hull, -1.42, 1.42, -0.43, 0.71, cz - 1.8, cz + 2.3)
            mb.box(glass, -1.18, 1.18, 0.0, 0.58, cz - 2.40, cz - 2.15)
            mb.box(lamp, -0.85, -0.55, -0.55, -0.35, cz - 2.44, cz - 2.33)
            mb.box(lamp, 0.55, 0.85, -0.55, -0.35, cz - 2.44, cz - 2.33)
            mb.box(alloy, -0.65, 0.65, 0.74, 0.92, cz - 0.8, cz + 0.9)
            mb.spar((-0.42, 0.92, cz + 1.4), (0.0, 1.45, cz + 1.7), 0.04, alloy, count=8)
            mb.spar((0.42, 0.92, cz + 1.4), (0.0, 1.45, cz + 1.7), 0.04, alloy, count=8)
            mb.box(dark, -0.58, 0.58, 1.42, 1.48, cz + 1.62, cz + 1.78)
        else:
            mb.box(hull, -1.38, 1.38, -0.84, 0.17, cz - 2.2, cz + 2.2)
            mb.box(accent, -1.40, 1.40, 0.20, 0.34, cz - 2.22, cz + 2.22)
        for side in (-1, 1):
            for wz in (-1.65, -0.65, 0.65, 1.65):
                mb.spar((side * 1.15, -1.32, cz + wz), (side * 1.46, -1.32, cz + wz), 0.34, dark, count=14)
                mb.spar((side * 1.44, -1.32, cz + wz), (side * 1.50, -1.32, cz + wz), 0.16, alloy, count=10)
    mb.box(dark, -0.55, 0.55, -1.05, -0.72, -0.45, 0.45)


def _build_fleet_tender(mb):
    hull, dark, alloy, accent, glass, lamp = range(6)
    mb.box(dark, -1.15, 1.15, -1.15, -0.78, -4.4, 4.4)
    mb.box(hull, -1.36, 1.36, -0.78, 0.82, -4.3, -2.5)
    mb.box(accent, -1.40, 1.40, 0.82, 0.98, -4.35, -2.45)
    mb.box(glass, -1.18, 1.18, 0.05, 0.65, -4.35, -4.22)
    mb.box(lamp, -0.68, -0.22, 0.98, 1.14, -3.85, -3.55)
    mb.box(lamp, 0.22, 0.68, 0.98, 1.14, -3.85, -3.55)
    mb.box(hull, -1.32, 1.32, -0.78, 0.56, -1.8, 4.3)
    mb.box(accent, -1.34, 1.34, -0.62, -0.44, -1.82, 4.32)
    mb.spar((-0.85, 0.52, -2.1), (0.85, 0.52, -2.1), 0.46, dark, count=16)
    mb.spar((0.0, 0.56, 2.2), (0.0, 1.15, 2.2), 0.16, alloy, count=12)
    mb.spar((0.0, 1.12, 2.2), (0.0, 1.32, 1.3), 0.10, accent, count=10)
    for side in (-1, 1):
        for wz in (-3.25, 0.45, 2.85):
            mb.spar((side * 1.15, -1.15, wz), (side * 1.48, -1.15, wz), 0.58, dark, count=18)
            mb.spar((side * 1.46, -1.15, wz), (side * 1.52, -1.15, wz), 0.28, alloy, count=12)
            mb.box(dark, side * 1.15, side * 1.52, -0.58, -0.42, wz - 0.52, wz + 0.52)


def _build_fleet_telar(mb):
    hull, dark, alloy, accent, glass, lamp = range(6)
    mb.plate(hull, [(-1.55, -2.55), (1.55, -2.55), (1.65, 2.35), (-1.65, 2.35)], -0.35, 0.85, dark)
    mb.box(dark, -1.15, 1.15, -0.45, 0.05, -2.35, -1.55)
    mb.box(glass, -0.92, -0.18, -0.22, 0.0, -2.38, -2.25)
    mb.box(glass, 0.18, 0.92, -0.22, 0.0, -2.38, -2.25)
    for side in (-1, 1):
        mb.box(dark, side * 1.32, side * 1.88, -1.25, -0.58, -2.35, 2.35)
        mb.box(hull, side * 1.30, side * 1.92, -0.58, -0.34, -2.40, 2.40)
        for wz in (-1.75, -1.05, -0.35, 0.35, 1.05, 1.75):
            mb.spar((side * 1.55, -1.10, wz), (side * 1.88, -1.10, wz), 0.25, alloy, count=12)
    mb.spar((0.0, -0.35, 0.0), (0.0, 0.18, 0.0), 1.15, hull, 1.08, 18)
    mb.box(dark, -0.72, 0.72, 0.18, 0.78, -0.72, 0.85)
    for side in (-1, 1):
        mb.box(hull, side * 0.90, side * 1.62, 0.42, 1.15, -1.25, 1.05)
        for ox in (-0.16, 0.16):
            mb.spar((side * 1.26 + ox, 0.82, 0.95), (side * 1.26 + ox, 1.15, -1.35), 0.15, alloy, count=12)
            mb.spar((side * 1.26 + ox, 1.16, -1.34), (side * 1.26 + ox, 1.18, -1.42), 0.11, lamp, count=8)


def _build_fleet_telar_radar(hull_obj):
    by_name = {m.name: m for m in hull_obj.data.materials if m is not None}
    mats = [
        by_name.get("FleetAlloy") or make_pbr_material("FleetRadarAlloy", _srgb_hex("9BB0B6"), 0.28, 0.78),
        by_name.get("FleetBeacon") or make_pbr_material("FleetRadarLamp", _srgb_hex("FF5B4D"), 0.30, 0.10, emission=_srgb_hex("FF5B4D"), emission_strength=0.9),
    ]
    mb = MeshBuilder()
    mb.spar((0.0, -0.54, 0.0), (0.0, 0.0, 0.0), 0.10, 0, count=10)
    mb.box(0, -0.88, 0.88, 0.0, 0.48, -0.07, 0.07)
    mb.box(1, -0.14, 0.14, 0.48, 0.68, -0.10, 0.10)
    return mb.to_object("sam-radar", mats, parent=hull_obj, location=_g2b((0.0, 1.32, 0.35)))


# ---------------------------------------------------------------------------
# Cycles Procedural Aerospace Weathering Shader (Hero Player Craft v2)
# ---------------------------------------------------------------------------

def _mix_in(node, name):
    for sock in node.inputs:
        if sock.enabled and sock.name == name:
            return sock
    return node.inputs[name]


def _mix_out(node, name="Result"):
    for sock in node.outputs:
        if sock.enabled and sock.name == name:
            return sock
    return node.outputs[name]


def _apply_aerospace_weathering(mat, *, seed_offset=0.0, exhaust_soot=True):
    """Inject 3D panel seams, rivet micro-bump, AO crevice grime, brushed edge wear, and exhaust soot."""
    if mat is None or not mat.use_nodes:
        return
    if mat.get("previewSurfaceKind", 0) == 5:
        return
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    if bsdf is None:
        return
    emit_strength = bsdf.inputs.get("Emission Strength")
    if emit_strength is not None and float(emit_strength.default_value) > 0.05:
        return

    base_col = tuple(bsdf.inputs["Base Color"].default_value[:3])
    base_rough = float(bsdf.inputs["Roughness"].default_value)
    base_metal = float(bsdf.inputs["Metallic"].default_value)
    links = nt.links

    tc = nt.nodes.new("ShaderNodeTexCoord")
    geom = nt.nodes.new("ShaderNodeNewGeometry")

    # 3D object-space coordinates offset slightly per material slot
    mapping = nt.nodes.new("ShaderNodeMapping")
    mapping.inputs["Location"].default_value = (seed_offset, seed_offset * 0.7, -seed_offset * 0.4)
    mapping.inputs["Scale"].default_value = (1.65, 1.35, 1.65)
    links.new(tc.outputs["Object"], mapping.inputs["Vector"])

    # Brushed fuselage skin + subtle paint tonal modulation
    noise_macro = nt.nodes.new("ShaderNodeTexNoise")
    noise_macro.noise_dimensions = "3D"
    noise_macro.inputs["Scale"].default_value = 3.2
    noise_macro.inputs["Detail"].default_value = 8.0
    noise_macro.inputs["Roughness"].default_value = 0.58
    links.new(mapping.outputs["Vector"], noise_macro.inputs["Vector"])

    # Anisotropic micro-brush streaks along fuselage fore-aft axis (Blender Y)
    brush_map = nt.nodes.new("ShaderNodeMapping")
    brush_map.inputs["Scale"].default_value = (18.0, 2.8, 18.0)
    links.new(tc.outputs["Object"], brush_map.inputs["Vector"])
    noise_brush = nt.nodes.new("ShaderNodeTexNoise")
    noise_brush.noise_dimensions = "3D"
    noise_brush.inputs["Scale"].default_value = 6.5
    noise_brush.inputs["Detail"].default_value = 10.0
    noise_brush.inputs["Roughness"].default_value = 0.65
    links.new(brush_map.outputs["Vector"], noise_brush.inputs["Vector"])

    # Sleek aligned aerospace fuselage skin panels (large rectangular bulkhead plates, not staggered masonry)
    brick = nt.nodes.new("ShaderNodeTexBrick")
    brick.offset = 0.0
    brick.inputs["Scale"].default_value = 0.65
    brick.inputs["Brick Width"].default_value = 0.95
    brick.inputs["Row Height"].default_value = 0.72
    brick.inputs["Mortar Size"].default_value = 0.008
    brick.inputs["Mortar Smooth"].default_value = 0.25
    brick.inputs["Color1"].default_value = (1.0, 1.0, 1.0, 1.0)
    brick.inputs["Color2"].default_value = (0.95, 0.96, 0.97, 1.0)
    brick.inputs["Mortar"].default_value = (0.0, 0.0, 0.0, 1.0)
    links.new(mapping.outputs["Vector"], brick.inputs["Vector"])

    # Subtle micro-rivet dimples via Voronoi
    vor_rivet = nt.nodes.new("ShaderNodeTexVoronoi")
    vor_rivet.feature = "F1"
    vor_rivet.inputs["Scale"].default_value = 18.0
    vor_rivet.inputs["Randomness"].default_value = 0.02
    links.new(mapping.outputs["Vector"], vor_rivet.inputs["Vector"])
    rivet_bump = nt.nodes.new("ShaderNodeMapRange")
    rivet_bump.clamp = True
    rivet_bump.inputs["From Min"].default_value = 0.0
    rivet_bump.inputs["From Max"].default_value = 0.10
    rivet_bump.inputs["To Min"].default_value = 1.0
    rivet_bump.inputs["To Max"].default_value = 0.0
    links.new(vor_rivet.outputs["Distance"], rivet_bump.inputs["Value"])

    # Cycles Ambient Occlusion crevice darkening
    ao = nt.nodes.new("ShaderNodeAmbientOcclusion")
    ao.samples = 16
    ao.inputs["Distance"].default_value = 0.36
    ao_ramp = nt.nodes.new("ShaderNodeMapRange")
    ao_ramp.clamp = True
    ao_ramp.inputs["From Min"].default_value = 0.22
    ao_ramp.inputs["From Max"].default_value = 0.96
    ao_ramp.inputs["To Min"].default_value = 0.64
    ao_ramp.inputs["To Max"].default_value = 1.0
    links.new(ao.outputs["AO"], ao_ramp.inputs["Value"])

    # Crisp metallic edge highlight strictly on sharp convex bevels (preserves saturated livery paint)
    edge_ramp = nt.nodes.new("ShaderNodeMapRange")
    edge_ramp.clamp = True
    edge_ramp.interpolation_type = "SMOOTHSTEP"
    edge_ramp.inputs["From Min"].default_value = 0.548
    edge_ramp.inputs["From Max"].default_value = 0.625
    edge_ramp.inputs["To Min"].default_value = 0.0
    edge_ramp.inputs["To Max"].default_value = 0.18
    links.new(geom.outputs["Pointiness"], edge_ramp.inputs["Value"])

    # Crisp aerospace tonal panel modulation preserving vibrant Sunbird/Bluejay enamel contrast
    panel_dark = tuple(max(0.0, c * 0.84) for c in base_col)
    panel_light = tuple(min(1.0, c * 1.08) for c in base_col)
    mix_var = nt.nodes.new("ShaderNodeMix")
    mix_var.data_type = "RGBA"
    mix_var.clamp_factor = True
    _mix_in(mix_var, "A").default_value = (*panel_dark, 1.0)
    _mix_in(mix_var, "B").default_value = (*panel_light, 1.0)
    links.new(noise_macro.outputs["Fac"], _mix_in(mix_var, "Factor"))

    # Crisp dark hairline panel grooves
    seam_col = tuple(max(0.0, c * 0.62) for c in base_col)
    mix_seam = nt.nodes.new("ShaderNodeMix")
    mix_seam.data_type = "RGBA"
    mix_seam.clamp_factor = True
    _mix_in(mix_seam, "A").default_value = (*seam_col, 1.0)
    links.new(brick.outputs["Color"], _mix_in(mix_seam, "Factor"))
    links.new(_mix_out(mix_var), _mix_in(mix_seam, "B"))

    # Multiply by AO crevice shading
    mix_ao = nt.nodes.new("ShaderNodeMix")
    mix_ao.data_type = "RGBA"
    mix_ao.blend_type = "MULTIPLY"
    _mix_in(mix_ao, "Factor").default_value = 0.72
    links.new(_mix_out(mix_seam), _mix_in(mix_ao, "A"))
    links.new(ao_ramp.outputs["Result"], _mix_in(mix_ao, "B"))

    # Blend subtle metallic titanium edge wear along sharp ribs/leading edges
    mix_edge = nt.nodes.new("ShaderNodeMix")
    mix_edge.data_type = "RGBA"
    mix_edge.clamp_factor = True
    _mix_in(mix_edge, "B").default_value = (0.64, 0.70, 0.74, 1.0)
    links.new(edge_ramp.outputs["Result"], _mix_in(mix_edge, "Factor"))
    links.new(_mix_out(mix_ao), _mix_in(mix_edge, "A"))
    final_col_out = _mix_out(mix_edge)

    # Aft engine exhaust thermal soot streak (Blender -Y is aft because glTF +Z -> Blender -Y)
    if exhaust_soot:
        sep = nt.nodes.new("ShaderNodeSeparateXYZ")
        links.new(tc.outputs["Object"], sep.inputs["Vector"])
        aft_mask = nt.nodes.new("ShaderNodeMapRange")
        aft_mask.clamp = True
        aft_mask.interpolation_type = "SMOOTHSTEP"
        aft_mask.inputs["From Min"].default_value = -0.55
        aft_mask.inputs["From Max"].default_value = -1.85
        aft_mask.inputs["To Min"].default_value = 0.0
        aft_mask.inputs["To Max"].default_value = 0.28
        links.new(sep.outputs["Y"], aft_mask.inputs["Value"])

        soot_noise_mul = nt.nodes.new("ShaderNodeMath")
        soot_noise_mul.operation = "MULTIPLY"
        links.new(aft_mask.outputs["Result"], soot_noise_mul.inputs[0])
        links.new(noise_brush.outputs["Fac"], soot_noise_mul.inputs[1])

        mix_soot = nt.nodes.new("ShaderNodeMix")
        mix_soot.data_type = "RGBA"
        mix_soot.clamp_factor = True
        _mix_in(mix_soot, "B").default_value = (0.045, 0.040, 0.038, 1.0)
        links.new(soot_noise_mul.outputs["Value"], _mix_in(mix_soot, "Factor"))
        links.new(final_col_out, _mix_in(mix_soot, "A"))
        final_col_out = _mix_out(mix_soot)

    links.new(final_col_out, bsdf.inputs["Base Color"])

    # Roughness variation: crisp clearcoat plates + slightly rougher brushed grain & soiled seams
    rough_var = nt.nodes.new("ShaderNodeMapRange")
    rough_var.clamp = True
    rough_var.inputs["From Min"].default_value = 0.25
    rough_var.inputs["From Max"].default_value = 0.78
    rough_var.inputs["To Min"].default_value = max(0.12, base_rough - 0.09)
    rough_var.inputs["To Max"].default_value = min(0.84, base_rough + 0.12)
    links.new(noise_brush.outputs["Fac"], rough_var.inputs["Value"])

    seam_rough = nt.nodes.new("ShaderNodeMix")
    seam_rough.data_type = "FLOAT"
    seam_rough.clamp_factor = True
    _mix_in(seam_rough, "A").default_value = min(0.88, base_rough + 0.22)
    links.new(brick.outputs["Fac"], _mix_in(seam_rough, "Factor"))
    links.new(rough_var.outputs["Result"], _mix_in(seam_rough, "B"))
    links.new(_mix_out(seam_rough), bsdf.inputs["Roughness"])

    # Boost metallic along exposed edge wear
    metal_edge = nt.nodes.new("ShaderNodeMix")
    metal_edge.data_type = "FLOAT"
    metal_edge.clamp_factor = True
    _mix_in(metal_edge, "A").default_value = base_metal
    _mix_in(metal_edge, "B").default_value = min(0.92, max(base_metal, 0.78))
    links.new(edge_ramp.outputs["Result"], _mix_in(metal_edge, "Factor"))
    links.new(_mix_out(metal_edge), bsdf.inputs["Metallic"])

    # Micro-normal height: crisp hairline panel seams + subtle rivets + fine brushed sheen
    h_seam = nt.nodes.new("ShaderNodeMath")
    h_seam.operation = "MULTIPLY"
    h_seam.inputs[1].default_value = 0.42
    links.new(brick.outputs["Color"], h_seam.inputs[0])

    h_rivet = nt.nodes.new("ShaderNodeMath")
    h_rivet.operation = "MULTIPLY"
    h_rivet.inputs[1].default_value = 0.10
    links.new(rivet_bump.outputs["Result"], h_rivet.inputs[0])

    h_grain = nt.nodes.new("ShaderNodeMath")
    h_grain.operation = "MULTIPLY"
    h_grain.inputs[1].default_value = 0.06
    links.new(noise_brush.outputs["Fac"], h_grain.inputs[0])

    h_sum1 = nt.nodes.new("ShaderNodeMath")
    h_sum1.operation = "ADD"
    links.new(h_seam.outputs["Value"], h_sum1.inputs[0])
    links.new(h_rivet.outputs["Value"], h_sum1.inputs[1])

    h_total = nt.nodes.new("ShaderNodeMath")
    h_total.operation = "ADD"
    links.new(h_sum1.outputs["Value"], h_total.inputs[0])
    links.new(h_grain.outputs["Value"], h_total.inputs[1])

    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.16
    bump.inputs["Distance"].default_value = 0.012
    links.new(h_total.outputs["Value"], bump.inputs["Height"])
    links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])


# ---------------------------------------------------------------------------
# Unified High-to-Low Bake & LOD0/LOD1 Export Driver
# ---------------------------------------------------------------------------

def _bake_and_export_craft(
    key,
    lo_hull_builder,
    hi_hull_builder,
    hull_name,
    mats_fn,
    out_dir,
    tex_size=512,
    samples=32,
    quality=80,
    sub_builders=None,
    baked_mat_name=None,
    preserve_names=(),
    glass_indices=(2,),
    panel_mat_indices=(0, 3),
    rivet_mat_idx=4,
    seam_mat_idx=1,
    bevel_lo=False,
    max_hull_tris=4600,
    write_lod1=True,
    rng=None,
    target_glb_dir=None,
    aerospace_weathering=False,
):
    clean_scene()
    set_seed(42)
    init_cycles_optix(samples=samples, tile_size=512, denoise=True)
    _setup_bake_world()

    if rng is None:
        rng = np.random.default_rng(42)

    tmp_tex_dir = Path(out_dir) / "_bake_tmp" / key
    tmp_tex_dir.mkdir(parents=True, exist_ok=True)
    gp01_dir = target_glb_dir if target_glb_dir is not None else (Path(out_dir) / "gp01")
    gp01_dir.mkdir(parents=True, exist_ok=True)

    hi_mats = mats_fn()
    for idx, m in enumerate(hi_mats):
        m.name = f"{m.name}__hi"
        if aerospace_weathering:
            _apply_aerospace_weathering(m, seed_offset=float(idx) * 1.37 + 0.5, exhaust_soot=True)
    lo_mats = mats_fn()

    hi_mb = MeshBuilder()
    hi_hull_builder(hi_mb)
    hi_mb.add_high_detail(
        rng,
        panel_mat_indices=panel_mat_indices,
        rivet_mat_idx=min(rivet_mat_idx, len(hi_mats) - 1),
        seam_mat_idx=seam_mat_idx,
        glass_indices=glass_indices,
    )
    hi_hull = hi_mb.to_object(hull_name + "_hi", hi_mats)
    add_bevel_and_weighted_normals(hi_hull, bevel_width=0.012, segments=2, angle_deg=34.0)

    lo_mb = MeshBuilder()
    lo_hull_builder(lo_mb)
    lo_hull = lo_mb.to_object(hull_name, lo_mats)
    if bevel_lo:
        add_bevel_and_weighted_normals(lo_hull, bevel_width=0.010, segments=1, angle_deg=35.0)
        _apply_modifiers(lo_hull)
    if max_hull_tris and len(lo_hull.data.polygons) > int(max_hull_tris):
        trimmed = decimate_lod1(
            lo_hull,
            ratio=float(max_hull_tris) / float(len(lo_hull.data.polygons)),
            name=hull_name + "_trimmed",
        )
        bpy.data.objects.remove(lo_hull, do_unlink=True)
        trimmed.name = hull_name
        lo_hull = trimmed
    unwrap_smart(lo_hull, margin=0.02)

    baked_mat, baked_paths = bake_high_to_low(
        [hi_hull],
        lo_hull,
        tmp_tex_dir / "hull",
        size=tex_size,
        samples=samples,
        bake_emissive=False,
        quality=quality,
        material_name=baked_mat_name or lo_mats[0].name,
        preserve_material_names=preserve_names,
    )
    bpy.data.objects.remove(hi_hull, do_unlink=True)

    export_objs = [lo_hull]
    if sub_builders is not None:
        export_objs.extend(sub_builders(lo_hull, baked_paths))

    lod0_path = gp01_dir / f"{key}.glb"
    lod0_bytes = export_glb(lod0_path, objects=export_objs, image_quality=quality)
    lod0_tris = sum(len(o.data.polygons) for o in export_objs if o.type == "MESH")

    lod1_path = None
    lod1_bytes = 0
    lod1_tris = 0
    if write_lod1:
        lod1_dir = gp01_dir / "lod1"
        lod1_dir.mkdir(parents=True, exist_ok=True)
        lod1_maps = _downsample_baked_maps(
            baked_paths,
            tmp_tex_dir / "hull-lod1",
            target_size=256,
            quality=max(64, quality - 8),
        )
        _rebind_baked_material(baked_mat, lod1_maps)

        target_ratio = max(0.24, min(0.42, 1320.0 / max(1320, lod0_tris)))
        lod1_map = {}
        lod1_objs = []
        for o in export_objs:
            if o.type == "MESH":
                if len(o.data.polygons) < 60:
                    copy_o = o.copy()
                    copy_o.data = o.data.copy()
                    for col in o.users_collection or [bpy.context.scene.collection]:
                        col.objects.link(copy_o)
                else:
                    r = target_ratio if o == lo_hull else max(0.38, min(0.75, target_ratio * 1.45))
                    copy_o = decimate_lod1(o, ratio=r, name=o.name + "_lod1_tmp")
                lod1_map[o] = copy_o
                lod1_objs.append(copy_o)
            else:
                lod1_objs.append(o)

        # Rewire parent-child relationships onto LOD1 copies and preserve exact node names
        for old_o, new_o in lod1_map.items():
            if old_o.parent in lod1_map:
                new_o.parent = lod1_map[old_o.parent]
                new_o.matrix_parent_inverse = old_o.matrix_parent_inverse.copy()
            orig_name = old_o.name
            old_o.name = orig_name + "_lod0_tmp"
            new_o.name = orig_name

        lod1_path = lod1_dir / f"{key}-lod1.glb"
        lod1_bytes = export_glb(lod1_path, objects=lod1_objs, image_quality=max(64, quality - 8))
        lod1_tris = sum(len(o.data.polygons) for o in lod1_objs if o.type == "MESH")

    return {
        "key": key,
        "lod0_path": str(lod0_path),
        "lod0_bytes": lod0_bytes,
        "lod0_tris": lod0_tris,
        "lod1_path": str(lod1_path) if lod1_path else None,
        "lod1_bytes": lod1_bytes,
        "lod1_tris": lod1_tris,
    }


def _bake_player_aircraft(out_dir, samples=32, quality=78):
    results = []
    rng = np.random.default_rng(20261120)

    for pilot in ("niko", "kyrie"):
        niko = pilot == "niko"
        key = f"helicopter-{pilot}"
        paint_hex = "E5821A" if niko else "17B8CC"
        ivory_hex = "EFE0C2" if niko else "D4ECEA"
        suit_hex = "2A3A40" if niko else "233549"

        def make_subs(lo_hull, _paths, is_niko=niko, ph=paint_hex, ih=ivory_hex, sh=suit_hex):
            mfd = _build_cockpit_mfd(lo_hull, (0.0, 0.06, -1.44))
            seat = _build_pilot_seat(lo_hull, ph, ih, sh, (0.27, -0.27) if is_niko else (0.0,), (0.0, -0.28, -0.92))
            main_r = _build_heli_rotor("main-rotor", is_niko, False, (0.0, 1.47, 0.10), (0.0, 0.0, 0.0))
            tail_r = _build_heli_rotor("tail-rotor", is_niko, True, (0.26, 0.55, 4.28), (0.0, pi * 0.5, 0.0))
            return [mfd, seat, main_r, tail_r]

        res = _bake_and_export_craft(
            key=key,
            lo_hull_builder=lambda mb, n=niko: _build_heli_cabin(mb, n, detail_slices=1),
            hi_hull_builder=lambda mb, n=niko: _build_heli_cabin(mb, n, detail_slices=2),
            hull_name="rescue-airframe",
            mats_fn=lambda n=niko: _heli_hull_materials(n),
            out_dir=out_dir,
            tex_size=1024,
            samples=samples,
            quality=quality,
            sub_builders=make_subs,
            baked_mat_name="Sunbird marigold" if niko else "Bluejay cyan",
            preserve_names=("Smoked cockpit glass", "Port beacon", "Starboard beacon", "Amber searchlight"),
            glass_indices=(2,),
            panel_mat_indices=(0, 3, 8),
            rivet_mat_idx=4,
            seam_mat_idx=1,
            bevel_lo=False,
            rng=rng,
            aerospace_weathering=True,
        )
        results.append(res)

    for pilot in ("niko", "kyrie"):
        sunbird = pilot == "niko"
        key = f"airplane-{pilot}"
        paint_hex = "F4A337" if sunbird else "35D2E6"
        ivory_hex = "FFF0CC" if sunbird else "DAF3F3"
        suit_hex = "2B3A42" if sunbird else "23354A"

        def make_air_subs(lo_hull, _paths, is_sun=sunbird, ph=paint_hex, ih=ivory_hex, sh=suit_hex):
            mfd = _build_cockpit_mfd(lo_hull, (0.0, 0.57, -0.96), hw=0.21, hh=0.085)
            seat = _build_pilot_seat(lo_hull, ph, ih, sh, (0.0,), (0.0, 0.34, -0.22))
            prop = _build_propeller(is_sun)
            return [mfd, seat, prop]

        res = _bake_and_export_craft(
            key=key,
            lo_hull_builder=lambda mb, s=sunbird: _build_air_hull(mb, s, segs=26),
            hi_hull_builder=lambda mb, s=sunbird: _build_air_hull(mb, s, segs=36),
            hull_name="SF-12 " + ("Sunbird 01" if sunbird else "Bluejay 02"),
            mats_fn=lambda s=sunbird: _air_hull_materials(s),
            out_dir=out_dir,
            tex_size=1024,
            samples=samples,
            quality=quality,
            sub_builders=make_air_subs,
            baked_mat_name="Flight amber" if sunbird else "Glacier cyan",
            preserve_names=("Canopy deep glass", "Port beacon", "Starboard beacon"),
            glass_indices=(2,),
            panel_mat_indices=(0, 3, 7),
            rivet_mat_idx=4,
            seam_mat_idx=1,
            bevel_lo=False,
            rng=rng,
            aerospace_weathering=True,
        )
        results.append(res)

    return results


def _bake_bosses(out_dir, samples=32, quality=76):
    results = []
    rng = np.random.default_rng(20261121)
    boss_keys = [k for k in ORDERED_GP01_KEYS if k.startswith("boss")]

    for key in boss_keys:
        skin_hex, stripe_hex, signal_hex, hull_name, cfg = _boss_blueprint(key)
        rotors_meta = []

        def build_hull(mb, c=cfg, segs=26, capture=False):
            rlist = _populate_boss_hull(mb, c, segs=segs)
            if capture:
                rotors_meta.clear()
                rotors_meta.extend(rlist)

        def make_boss_subs(lo_hull, _paths, c=cfg):
            # Reuse preserved boss material slots directly from lo_hull (avoids .001 duplicates)
            by_name = {m.name: m for m in lo_hull.data.materials if m is not None}
            sub_mats = [
                by_name["Enamel upper panels"],
                by_name["Carbon belly"],
                by_name["Machined alloy"],
                by_name["Identity stripe"],
                by_name["Laminated cockpit glass"],
                by_name["Recessed running lamps"],
            ]
            ax, ay, az = c["armor_loc"]
            tx, ty, tz = c["turret_loc"]
            subs = [
                _build_boss_armor_obj("armor-l", -1, sub_mats, loc=(-ax, ay, az)),
                _build_boss_armor_obj("armor-r", 1, sub_mats, loc=(ax, ay, az)),
                _build_boss_turret_obj(sub_mats, barrels=2, scale=c["turret_scale"], loc=(tx, ty, tz)),
            ]
            for r_name, r_rad, r_blades, r_hub, r_chord, r_loc, r_rx in rotors_meta:
                subs.append(_build_boss_rotor_obj(r_name, sub_mats, r_rad, r_blades, r_hub, r_chord, r_loc, r_rx))
            return subs

        res = _bake_and_export_craft(
            key=key,
            lo_hull_builder=lambda mb, c=cfg: build_hull(mb, c, segs=24, capture=True),
            hi_hull_builder=lambda mb, c=cfg: build_hull(mb, c, segs=32, capture=False),
            hull_name=hull_name,
            mats_fn=lambda sh=skin_hex, sth=stripe_hex, sigh=signal_hex: _boss_materials(sh, sth, sigh),
            out_dir=out_dir,
            tex_size=512,
            samples=samples,
            quality=quality,
            sub_builders=make_boss_subs,
            baked_mat_name="Enamel upper panels",
            preserve_names=("Identity stripe", "Carbon belly", "Machined alloy", "Laminated cockpit glass", "Recessed running lamps"),
            glass_indices=(4,),
            panel_mat_indices=(0, 3),
            rivet_mat_idx=2,
            seam_mat_idx=1,
            bevel_lo=True,
            rng=rng,
            aerospace_weathering=True,
        )
        results.append(res)

    return results


def _bake_fleet(out_dir, samples=32, quality=74):
    results = []
    rng = np.random.default_rng(20261122)
    fleet_dir = Path(out_dir) / "atlas" / "fleet"
    fleet_dir.mkdir(parents=True, exist_ok=True)

    specs = [
        ("fleet-cutter", "274459", "DE8750", "A5F7CF", "Rescue Cutter", _build_fleet_cutter),
        ("fleet-train", "A62D23", "FFC760", "9CF4FF", "Alpine Rescue Train", _build_fleet_train),
        ("fleet-tender", "D69D44", "E5E6D6", "FF5F4C", "Wildfire 6x6 Tender", _build_fleet_tender),
        ("fleet-telar", "3D4E5C", "C87642", "FF5B4D", "TELAR SAM Battery", _build_fleet_telar),
    ]
    for key, hull_hex, accent_hex, lamp_hex, obj_name, fn in specs:
        def make_fleet_mats(hh=hull_hex, ah=accent_hex, lh=lamp_hex):
            return [
                make_pbr_material("FleetHull", _srgb_hex(hh), 0.42, 0.24),
                make_pbr_material("FleetDark", _srgb_hex("1B2832"), 0.56, 0.30),
                make_pbr_material("FleetAlloy", _srgb_hex("9BB0B6"), 0.28, 0.78),
                make_pbr_material("FleetAccent", _srgb_hex(ah), 0.36, 0.20),
                make_pbr_material("Laminated fleet glass", _srgb_hex("2D4951"), 0.16, 0.35, alpha=1.0, glass=True),
                make_pbr_material("FleetBeacon", _srgb_hex(lh), 0.30, 0.10, emission=_srgb_hex(lh), emission_strength=0.9),
            ]

        sub_fn = (lambda ho, _p: [_build_fleet_telar_radar(ho)]) if key == "fleet-telar" else None

        res = _bake_and_export_craft(
            key=key,
            lo_hull_builder=fn,
            hi_hull_builder=fn,
            hull_name=obj_name,
            mats_fn=make_fleet_mats,
            out_dir=out_dir,
            tex_size=512,
            samples=samples,
            quality=quality,
            sub_builders=sub_fn,
            write_lod1=False,
            baked_mat_name="FleetHullBaked",
            preserve_names=("Laminated fleet glass", "FleetBeacon"),
            glass_indices=(4,),
            panel_mat_indices=(0, 3),
            rivet_mat_idx=2,
            seam_mat_idx=1,
            bevel_lo=True,
            max_hull_tris=2200,
            rng=rng,
            target_glb_dir=fleet_dir,
            aerospace_weathering=True,
        )
        results.append(res)
    return results


def _update_gp01_manifest(gp01_dir):
    manifest_path = gp01_dir / "manifest.json"
    if manifest_path.exists():
        doc = json.loads(manifest_path.read_text(encoding="utf-8"))
    else:
        doc = {
            "build": "GP01",
            "coordinateSystem": "Right-handed, Y up, aircraft nose -Z",
            "unit": "meters (nominal art scale)",
            "animation": "Rotors and propellers are separately named nodes. No baked animation clips; rotate in the host game.",
            "assets": [],
        }
    by_name = {row["name"]: row for row in doc.get("assets", [])}
    for key in ORDERED_GP01_KEYS:
        p = gp01_dir / f"{key}.glb"
        if p.exists():
            by_name[p.name] = {"name": p.name, "bytes": p.stat().st_size}
    doc["assets"] = [by_name[f"{k}.glb"] for k in ORDERED_GP01_KEYS if f"{k}.glb" in by_name]
    manifest_path.write_text(json.dumps(doc, indent=2), encoding="utf-8")


def _gp01_total_bytes(gp01_dir):
    total = 0
    for p in gp01_dir.rglob("*"):
        if p.is_file():
            total += p.stat().st_size
    return total


def main(argv=None):
    parser = argparse.ArgumentParser(description="Bake B1 aircraft/bosses and B1b fleet GLBs.")
    parser.add_argument("--out-dir", required=True, help="Root output directory")
    parser.add_argument(
        "--mode",
        choices=("all", "aircraft", "bosses", "fleet"),
        default="all",
        help="Subset to bake",
    )
    parser.add_argument("--samples", type=int, default=32, help="Cycles samples per bake pass")
    args = parser.parse_args(argv if argv is not None else parse_script_args())

    out_dir = Path(args.out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    receipts_dir = out_dir / "receipts"
    receipts_dir.mkdir(parents=True, exist_ok=True)

    all_results = []
    if args.mode in ("all", "aircraft"):
        all_results.extend(_bake_player_aircraft(out_dir, samples=args.samples, quality=70))
    if args.mode in ("all", "bosses"):
        all_results.extend(_bake_bosses(out_dir, samples=args.samples, quality=70))
    if args.mode in ("all", "fleet"):
        all_results.extend(_bake_fleet(out_dir, samples=args.samples, quality=74))

    gp01_dir = out_dir / "gp01"
    if gp01_dir.exists():
        _update_gp01_manifest(gp01_dir)
        total_gp01 = _gp01_total_bytes(gp01_dir)
        if total_gp01 > MAX_GP01_BYTES:
            raise RuntimeError(
                f"public/gp01 budget exceeded: {total_gp01} bytes > {MAX_GP01_BYTES} bytes"
            )

    summary = {"mode": args.mode, "assets": all_results}
    (receipts_dir / f"b1-{args.mode}.json").write_text(json.dumps(summary, indent=2), encoding="utf-8")
    print(f"B1_BAKE_OK mode={args.mode} count={len(all_results)}")


if __name__ == "__main__":
    main()
