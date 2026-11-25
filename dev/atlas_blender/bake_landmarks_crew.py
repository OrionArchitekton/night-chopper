"""Slice B5: Bake 10 sculpted biome hero landmarks and the SAR survivor GLB via Cycles OptiX.

Outputs under <out-dir>/atlas/ (default <repo>/public/atlas/):
  - landmarks/<kind>-hero.glb for:
      harbor, canal, islands, canyon, snow, citadel, rain, wildfire, glacier, volcano
      (1.2k-2.2k tris, < 10m footprint, origin-centered sitting on y=0, 512px embedded WebP PBR maps)
  - crew-survivor.glb
      (~1,400 tris, 1.68m height, standing at y=0 facing -Z in glTF,
       strictly two named child meshes: survivor-body and survivor-arm at shoulder (0.244, 1.22, 0.0))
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
from common import ensure_lightmap_uv2, init_cycles_optix

TEX_SIZE = 512
LANDMARK_KINDS = (
    'harbor',
    'canal',
    'islands',
    'canyon',
    'snow',
    'citadel',
    'rain',
    'wildfire',
    'glacier',
    'volcano',
)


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


def _setup_cycles(scene, samples=32):
    sig = inspect.signature(init_cycles_optix)
    kwargs = {}
    if 'scene' in sig.parameters:
        kwargs['scene'] = scene
    if 'samples' in sig.parameters:
        kwargs['samples'] = samples
    if 'denoise' in sig.parameters:
        kwargs['denoise'] = False
    init_cycles_optix(**kwargs)

    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'GPU'
    scene.cycles.samples = samples
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.adaptive_threshold = 0.02
    scene.cycles.use_auto_tile = True
    scene.cycles.tile_size = 512
    scene.cycles.use_denoising = False
    scene.cycles.max_bounces = 4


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


def _get_gltf_occlusion_group():
    name = 'glTF Material Output'
    ng = bpy.data.node_groups.get(name)
    if ng is None:
        ng = bpy.data.node_groups.new(name, 'ShaderNodeTree')
        ng.interface.new_socket(name='Occlusion', in_out='INPUT', socket_type='NodeSocketFloat')
    return ng


def _make_source_material(
    name,
    base_color,
    roughness=0.55,
    metallic=0.0,
    noise_scale=12.0,
    bump_strength=0.14,
    emission=None,
    emission_strength=0.0,
    ao_distance=1.1,
    ao_only_local=False,
    strata=False,
):
    """Create a procedural Cycles source material with switchable ORM bake output."""
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new('ShaderNodeOutputMaterial')
    out.name = 'MatOutput'
    bsdf = nt.nodes.new('ShaderNodeBsdfPrincipled')
    bsdf.name = 'MainBSDF'
    nt.links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])

    _set_socket(bsdf, 'Specular IOR Level', 0.5)
    if emission is not None and emission_strength > 0.0:
        _set_socket(bsdf, ('Emission Color', 'Emission'), (*emission, 1.0))
        _set_socket(bsdf, 'Emission Strength', emission_strength)

    tc = nt.nodes.new('ShaderNodeTexCoord')
    geom = nt.nodes.new('ShaderNodeNewGeometry')
    if strata:
        # Stratified horizontal canyon layers + fine mineral grain
        wave = nt.nodes.new('ShaderNodeTexWave')
        wave.wave_type = 'BANDS'
        wave.bands_direction = 'Z'
        wave.inputs['Scale'].default_value = 3.2
        wave.inputs['Distortion'].default_value = 4.2
        wave.inputs['Detail'].default_value = 8.0
        nt.links.new(tc.outputs['Object'], wave.inputs['Vector'])
        fac_sock = wave.outputs['Fac']
    else:
        noise = nt.nodes.new('ShaderNodeTexNoise')
        noise.inputs['Scale'].default_value = noise_scale
        noise.inputs['Detail'].default_value = 10.0
        noise.inputs['Roughness'].default_value = 0.68
        nt.links.new(tc.outputs['Object'], noise.inputs['Vector'])

        # Subtle architectural stone/concrete/panel micro-variation via Voronoi
        vor = nt.nodes.new('ShaderNodeTexVoronoi')
        vor.feature = 'F1'
        vor.inputs['Scale'].default_value = max(2.2, noise_scale * 0.48)
        nt.links.new(tc.outputs['Object'], vor.inputs['Vector'])

        mix_fac = nt.nodes.new('ShaderNodeMix')
        mix_fac.data_type = 'FLOAT'
        mix_fac.clamp_factor = True
        _in(mix_fac, 'Factor').default_value = 0.24
        nt.links.new(noise.outputs['Fac'], _in(mix_fac, 'A'))
        nt.links.new(vor.outputs['Distance'], _in(mix_fac, 'B'))
        fac_sock = _out(mix_fac, 'Result')

    mix_col = nt.nodes.new('ShaderNodeMix')
    mix_col.data_type = 'RGBA'
    dark = tuple(max(0.0, c * 0.72) for c in base_color)
    light = tuple(min(1.0, c * 1.18) for c in base_color)
    _in(mix_col, 'A').default_value = (*dark, 1.0)
    _in(mix_col, 'B').default_value = (*light, 1.0)
    nt.links.new(fac_sock, _in(mix_col, 'Factor'))

    # Ground-contact foundation weathering gradient (bottom 0..1.4m gently darkened)
    sep_z = nt.nodes.new('ShaderNodeSeparateXYZ')
    nt.links.new(tc.outputs['Object'], sep_z.inputs['Vector'])
    base_wear = nt.nodes.new('ShaderNodeMapRange')
    base_wear.clamp = True
    base_wear.interpolation_type = 'SMOOTHSTEP'
    base_wear.inputs['From Min'].default_value = 0.0
    base_wear.inputs['From Max'].default_value = 1.4
    base_wear.inputs['To Min'].default_value = 0.74
    base_wear.inputs['To Max'].default_value = 1.0
    nt.links.new(sep_z.outputs['Z'], base_wear.inputs['Value'])

    mix_ground = nt.nodes.new('ShaderNodeMix')
    mix_ground.data_type = 'RGBA'
    mix_ground.blend_type = 'MULTIPLY'
    _in(mix_ground, 'Factor').default_value = 0.82
    nt.links.new(_out(mix_col, 'Result'), _in(mix_ground, 'A'))
    nt.links.new(base_wear.outputs['Result'], _in(mix_ground, 'B'))

    # Subtle sunlit architectural edge wear on sharp corners via Geometry.Pointiness
    edge_ramp = nt.nodes.new('ShaderNodeMapRange')
    edge_ramp.clamp = True
    edge_ramp.interpolation_type = 'SMOOTHSTEP'
    edge_ramp.inputs['From Min'].default_value = 0.542
    edge_ramp.inputs['From Max'].default_value = 0.625
    edge_ramp.inputs['To Min'].default_value = 0.0
    edge_ramp.inputs['To Max'].default_value = 0.20
    nt.links.new(geom.outputs['Pointiness'], edge_ramp.inputs['Value'])

    edge_tint = tuple(min(1.0, c * 1.28 + 0.08) for c in base_color)
    mix_edge = nt.nodes.new('ShaderNodeMix')
    mix_edge.data_type = 'RGBA'
    mix_edge.clamp_factor = True
    _in(mix_edge, 'B').default_value = (*edge_tint, 1.0)
    nt.links.new(edge_ramp.outputs['Result'], _in(mix_edge, 'Factor'))
    nt.links.new(_out(mix_ground, 'Result'), _in(mix_edge, 'A'))
    nt.links.new(_out(mix_edge, 'Result'), bsdf.inputs['Base Color'])

    rough_map = nt.nodes.new('ShaderNodeMapRange')
    rough_map.inputs['From Min'].default_value = 0.2
    rough_map.inputs['From Max'].default_value = 0.8
    rough_map.inputs['To Min'].default_value = max(0.06, roughness - 0.14)
    rough_map.inputs['To Max'].default_value = min(0.96, roughness + 0.14)
    nt.links.new(fac_sock, rough_map.inputs['Value'])
    nt.links.new(rough_map.outputs['Result'], bsdf.inputs['Roughness'])

    _set_socket(bsdf, 'Metallic', metallic)

    if bump_strength > 0.0:
        bump = nt.nodes.new('ShaderNodeBump')
        bump.inputs['Strength'].default_value = min(0.45, bump_strength * 1.25)
        bump.inputs['Distance'].default_value = 0.025
        nt.links.new(fac_sock, bump.inputs['Height'])
        nt.links.new(bump.outputs['Normal'], bsdf.inputs['Normal'])

    # ORM bake subnet: R = AO, G = Roughness, B = Metallic
    ao = nt.nodes.new('ShaderNodeAmbientOcclusion')
    ao.samples = 16
    ao.only_local = ao_only_local
    ao.inputs['Distance'].default_value = ao_distance

    metal_val = nt.nodes.new('ShaderNodeValue')
    metal_val.outputs['Value'].default_value = metallic

    comb = nt.nodes.new('ShaderNodeCombineColor')
    comb.mode = 'RGB'
    nt.links.new(ao.outputs['AO'], comb.inputs['Red'])
    nt.links.new(rough_map.outputs['Result'], comb.inputs['Green'])
    nt.links.new(metal_val.outputs['Value'], comb.inputs['Blue'])

    orm_emit = nt.nodes.new('ShaderNodeEmission')
    orm_emit.name = 'ORMEmit'
    orm_emit.inputs['Strength'].default_value = 1.0
    nt.links.new(comb.outputs['Color'], orm_emit.inputs['Color'])
    return mat


def _switch_materials_mode(materials, mode):
    for mat in materials:
        nt = mat.node_tree
        out = nt.nodes.get('MatOutput')
        bsdf = nt.nodes.get('MainBSDF')
        orm_emit = nt.nodes.get('ORMEmit')
        if out is None or bsdf is None or orm_emit is None:
            continue
        for lnk in list(out.inputs['Surface'].links):
            nt.links.remove(lnk)
        if mode == 'orm':
            nt.links.new(orm_emit.outputs['Emission'], out.inputs['Surface'])
        else:
            nt.links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])


# ---------------------------------------------------------------------------
# Dual-resolution Procedural Mesh Builder (High-Poly + Low-Poly)
# ---------------------------------------------------------------------------

class DualBuilder:
    """Build matched high-poly and low-poly geometry in Blender Z-up space."""

    def __init__(self, high_mode=False):
        self.high = high_mode
        self.bm = bmesh.new()

    def _tag_faces(self, verts, mat_index):
        faces = set()
        for v in verts:
            faces.update(v.link_faces)
        for f in faces:
            f.material_index = mat_index
        return list(faces)

    def box(self, center, size, rot=(0.0, 0.0, 0.0), mat=0, bevel=0.0):
        ret = bmesh.ops.create_cube(self.bm, size=1.0)
        verts = ret['verts']
        xform = Matrix.Translation(center) @ Euler(rot, 'XYZ').to_matrix().to_4x4() @ Matrix.Diagonal((*size, 1.0))
        bmesh.ops.transform(self.bm, matrix=xform, verts=verts)
        faces = self._tag_faces(verts, mat)
        if self.high and bevel > 0.0:
            edges = list({e for f in faces for e in f.edges})
            bmesh.ops.bevel(self.bm, geom=edges, offset=bevel, segments=2, affect='EDGES', clamp_overlap=True)
        return verts

    def cyl(self, p0, p1, r0, r1=None, segs=10, high_segs=20, mat=0, cap=True, bevel=0.0):
        if r1 is None:
            r1 = r0
        v0 = Vector(p0)
        v1 = Vector(p1)
        delta = v1 - v0
        length = delta.length
        if length < 1e-5:
            return []
        s = high_segs if self.high else segs
        mid = (v0 + v1) * 0.5
        quat = delta.normalized().to_track_quat('Z', 'Y')
        xform = Matrix.Translation(mid) @ quat.to_matrix().to_4x4()
        ret = bmesh.ops.create_cone(
            self.bm, cap_ends=cap, cap_tris=False, segments=s, radius1=r0, radius2=r1, depth=length,
        )
        verts = ret['verts']
        bmesh.ops.transform(self.bm, matrix=xform, verts=verts)
        faces = self._tag_faces(verts, mat)
        if self.high and bevel > 0.0 and cap:
            cap_edges = list({e for f in faces if len(f.verts) > 4 for e in f.edges})
            if cap_edges:
                bmesh.ops.bevel(self.bm, geom=cap_edges, offset=bevel, segments=2, affect='EDGES', clamp_overlap=True)
        return verts

    def sphere(self, center, radii, u_segs=12, v_segs=7, high_u=24, high_v=14, mat=0, rot=(0.0, 0.0, 0.0)):
        u = high_u if self.high else u_segs
        v = high_v if self.high else v_segs
        ret = bmesh.ops.create_uvsphere(self.bm, u_segments=u, v_segments=v, radius=1.0)
        verts = ret['verts']
        xform = Matrix.Translation(center) @ Euler(rot, 'XYZ').to_matrix().to_4x4() @ Matrix.Diagonal((*radii, 1.0))
        bmesh.ops.transform(self.bm, matrix=xform, verts=verts)
        self._tag_faces(verts, mat)
        return verts

    def icosphere(self, center, radii, subdiv=2, high_subdiv=3, mat=0, noise_amp=0.0, seed=1):
        sub = high_subdiv if self.high else subdiv
        ret = bmesh.ops.create_icosphere(self.bm, subdivisions=sub, radius=1.0)
        verts = ret['verts']
        rng = random.Random(seed)
        if noise_amp > 0.0:
            for v in verts:
                n = 1.0 + noise_amp * (
                    math.sin(v.co.x * 4.2 + v.co.z * 5.7) * 0.45
                    + math.cos(v.co.y * 5.1 - v.co.z * 3.8) * 0.35
                    + (rng.random() - 0.5) * 0.25
                )
                v.co.x *= n
                v.co.y *= n
                v.co.z *= max(0.4, n)
        xform = Matrix.Translation(center) @ Matrix.Diagonal((*radii, 1.0))
        bmesh.ops.transform(self.bm, matrix=xform, verts=verts)
        self._tag_faces(verts, mat)
        return verts

    def dome(self, center, radius, height, u_segs=14, v_segs=6, high_u=28, high_v=12, mat=0):
        u = high_u if self.high else u_segs
        v = high_v if self.high else v_segs
        rings = []
        cx, cy, cz = center
        for iv in range(v + 1):
            phi = (iv / v) * (math.pi * 0.5)
            r = math.cos(phi) * radius
            z = cz + math.sin(phi) * height
            if iv == v:
                rings.append([self.bm.verts.new((cx, cy, cz + height))])
            else:
                ring = []
                for iu in range(u):
                    ang = (iu / u) * math.tau
                    ring.append(self.bm.verts.new((cx + math.cos(ang) * r, cy + math.sin(ang) * r, z)))
                rings.append(ring)
        faces = []
        for iv in range(v - 1):
            a_ring, b_ring = rings[iv], rings[iv + 1]
            for iu in range(u):
                jn = (iu + 1) % u
                f = self.bm.faces.new((a_ring[iu], a_ring[jn], b_ring[jn], b_ring[iu]))
                f.material_index = mat
                faces.append(f)
        top_v = rings[-1][0]
        last_ring = rings[-2]
        for iu in range(u):
            jn = (iu + 1) % u
            f = self.bm.faces.new((last_ring[iu], last_ring[jn], top_v))
            f.material_index = mat
            faces.append(f)
        # Base cap
        f_bot = self.bm.faces.new(list(reversed(rings[0])))
        f_bot.material_index = mat
        return faces

    def torus_ring(self, center, major_r, minor_r, maj_segs=16, min_segs=6, high_maj=32, high_min=10, rot=(0.0, 0.0, 0.0), mat=0):
        mj = high_maj if self.high else maj_segs
        mn = high_min if self.high else min_segs
        xform = Matrix.Translation(center) @ Euler(rot, 'XYZ').to_matrix().to_4x4()
        rings = []
        for i in range(mj):
            a = (i / mj) * math.tau
            ca, sa = math.cos(a), math.sin(a)
            ring = []
            for j in range(mn):
                b = (j / mn) * math.tau
                rr = major_r + math.cos(b) * minor_r
                zz = math.sin(b) * minor_r
                pt = xform @ Vector((ca * rr, sa * rr, zz))
                ring.append(self.bm.verts.new(pt))
            rings.append(ring)
        for i in range(mj):
            inext = (i + 1) % mj
            for j in range(mn):
                jnext = (j + 1) % mn
                f = self.bm.faces.new((rings[i][j], rings[inext][j], rings[inext][jnext], rings[i][jnext]))
                f.material_index = mat

    def beam(self, a, b, radius, segs=6, high_segs=12, mat=0):
        return self.cyl(a, b, radius, radius, segs=segs, high_segs=high_segs, mat=mat, cap=True)

    def to_mesh_object(self, name, materials, target_tris=None, min_tris=None, max_tris=None, clean_triangulate=True):
        if clean_triangulate:
            bmesh.ops.triangulate(self.bm, faces=self.bm.faces[:])
        self.bm.normal_update()
        mesh = bpy.data.meshes.new(name)
        self.bm.to_mesh(mesh)
        self.bm.free()
        for m in materials:
            mesh.materials.append(m)
        mesh.polygons.foreach_set('use_smooth', [True] * len(mesh.polygons))
        obj = bpy.data.objects.new(name, mesh)
        bpy.context.scene.collection.objects.link(obj)

        if target_tris is not None or min_tris is not None or max_tris is not None:
            _enforce_tri_budget(obj, min_tris or 1200, max_tris or 2200, target_tris or 1700)
        return obj


def _tri_count(obj):
    return sum(max(1, len(p.vertices) - 2) for p in obj.data.polygons)


def _enforce_tri_budget(obj, min_tris, max_tris, target_tris):
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    cur = _tri_count(obj)
    if cur < min_tris:
        # Subdivide flat/long triangles until within [min_tris, max_tris]
        bm = bmesh.new()
        bm.from_mesh(obj.data)
        for _ in range(8):
            if len(bm.faces) >= min_tris:
                break
            long_edges = sorted(bm.edges, key=lambda e: e.calc_length(), reverse=True)
            pick = long_edges[: max(1, min(len(long_edges), (min_tris - len(bm.faces)) // 2 + 4))]
            bmesh.ops.subdivide_edges(bm, edges=pick, cuts=1, use_grid_fill=False)
            bmesh.ops.triangulate(bm, faces=bm.faces[:])
            if len(bm.faces) > max_tris:
                break
        bm.normal_update()
        bm.to_mesh(obj.data)
        bm.free()
        obj.data.polygons.foreach_set('use_smooth', [True] * len(obj.data.polygons))
        cur = _tri_count(obj)

    if cur > max_tris:
        mod = obj.modifiers.new('DecimateBudget', 'DECIMATE')
        mod.decimate_type = 'COLLAPSE'
        mod.ratio = max(0.15, min(0.98, target_tris / max(1, cur)))
        bpy.ops.object.modifier_apply(modifier=mod.name)
        bm = bmesh.new()
        bm.from_mesh(obj.data)
        bmesh.ops.triangulate(bm, faces=bm.faces[:])
        bm.normal_update()
        bm.to_mesh(obj.data)
        bm.free()
        obj.data.polygons.foreach_set('use_smooth', [True] * len(obj.data.polygons))
    obj.select_set(False)


# ---------------------------------------------------------------------------
# 10 Biome Hero Landmarks (High + Low Builders)
# ---------------------------------------------------------------------------

def _add_landmark_architectural_detail(b, kind, mats):
    """Add grounded monumental terrace plinth, radial buttresses, stairways, bollards, and floodlights."""
    m_base = 0
    m_struct = min(1, len(mats) - 1)
    m_trim = min(2, max(0, len(mats) - 2))
    m_emit = len(mats) - 1

    # 16-sided stepped architectural foundation terrace apron + coping rim (strictly z >= 0.0)
    b.cyl((0.0, 0.0, 0.0), (0.0, 0.0, 0.24), 2.76, 2.66, segs=16, high_segs=32, mat=m_base, bevel=0.025)
    b.cyl((0.0, 0.0, 0.24), (0.0, 0.0, 0.44), 2.52, 2.44, segs=16, high_segs=32, mat=m_base, bevel=0.02)
    b.torus_ring((0.0, 0.0, 0.44), 2.46, 0.055, maj_segs=24, min_segs=6, high_maj=36, high_min=10, mat=m_trim)

    # 8 radial battered buttress piers, perimeter bollards, up-lighting floodlight drums, and structural flute ribs
    for i in range(8):
        ang = (i / 8.0) * math.tau + (math.pi / 8.0)
        ca, sa = math.cos(ang), math.sin(ang)
        # Buttress pier & gusset collar
        b.box((ca * 2.18, sa * 2.18, 0.68), (0.34, 0.48, 0.92), (0.0, 0.0, ang), mat=m_base, bevel=0.02)
        b.box((ca * 1.92, sa * 1.92, 1.32), (0.24, 0.32, 0.64), (0.0, 0.0, ang), mat=m_struct, bevel=0.015)
        # Perimeter bollard post + domed cap at terrace edge
        bx, by = ca * 2.58, sa * 2.58
        b.cyl((bx, by, 0.24), (bx, by, 0.72), 0.075, 0.068, segs=10, high_segs=16, mat=m_trim)
        b.sphere((bx, by, 0.74), (0.075, 0.075, 0.065), u_segs=10, v_segs=6, high_u=16, high_v=10, mat=m_trim)
        # Architectural floodlight housing aimed upward at monument core
        fx, fy = ca * 2.28, sa * 2.28
        b.cyl((fx, fy, 0.46), (fx * 0.94, fy * 0.94, 0.66), 0.09, 0.11, segs=10, high_segs=16, mat=m_struct)
        b.sphere((fx * 0.93, fy * 0.93, 0.68), (0.08, 0.08, 0.05), u_segs=8, v_segs=5, high_u=12, high_v=8, mat=m_emit)
        # Vertical tower/monument structural flute rib
        b.beam((ca * 1.32, sa * 1.32, 0.85), (ca * 1.02, sa * 1.02, 3.85), 0.048, segs=8, high_segs=12, mat=m_trim)

    # Opposing north/south 5-step approach staircases with twin tubular handrails
    for sy in (-1.0, 1.0):
        for step in range(5):
            sz = 0.045 + step * 0.085
            ry = sy * (2.78 - step * 0.12)
            b.box((0.0, ry, sz), (0.96, 0.16, 0.09), mat=m_base, bevel=0.01)
        for sx in (-0.52, 0.52):
            b.beam((sx, sy * 2.80, 0.42), (sx, sy * 2.24, 0.86), 0.028, segs=8, high_segs=12, mat=m_trim)
            b.cyl((sx, sy * 2.78, 0.04), (sx, sy * 2.78, 0.44), 0.026, 0.026, segs=6, high_segs=10, mat=m_trim)
            b.cyl((sx, sy * 2.26, 0.42), (sx, sy * 2.26, 0.88), 0.026, 0.026, segs=6, high_segs=10, mat=m_trim)

    # Mid-elevation architectural inspection gallery ring + 12 safety stanchions
    b.torus_ring((0.0, 0.0, 2.95), 1.62, 0.055, maj_segs=28, min_segs=8, high_maj=40, high_min=12, mat=m_struct)
    b.torus_ring((0.0, 0.0, 3.38), 1.64, 0.032, maj_segs=28, min_segs=6, high_maj=40, high_min=10, mat=m_trim)
    for i in range(12):
        ang = (i / 12.0) * math.tau
        gx, gy = math.cos(ang) * 1.63, math.sin(ang) * 1.63
        b.cyl((gx, gy, 2.95), (gx, gy, 3.40), 0.028, 0.028, segs=6, high_segs=10, mat=m_trim)


def _build_landmark_harbor(b, mats):
    """Harbor: steel harbor crane winch & lighthouse radar cupola."""
    # Stepped concrete & stone quay plinth
    b.cyl((0, 0, 0.0), (0, 0, 1.15), 2.15, 1.92, segs=8, high_segs=16, mat=0, bevel=0.03)
    b.cyl((0, 0, 1.15), (0, 0, 1.42), 2.04, 1.98, segs=8, high_segs=16, mat=0, bevel=0.02)
    # Tapered ribbed lighthouse tower shaft
    b.cyl((0, 0, 1.42), (0, 0, 4.95), 1.45, 1.05, segs=12, high_segs=24, mat=1, bevel=0.02)
    # Crane winch side frame + drum & pulley hook arm
    b.box((1.35, 0.0, 2.35), (1.15, 1.25, 1.75), mat=2, bevel=0.02)
    b.cyl((1.35, -0.50, 2.55), (1.35, 0.50, 2.55), 0.42, 0.42, segs=10, high_segs=20, mat=3, bevel=0.015)
    b.beam((1.35, 0.0, 3.15), (2.45, 0.0, 4.55), 0.14, segs=6, high_segs=12, mat=2)
    b.beam((0.95, 0.0, 3.55), (2.45, 0.0, 4.55), 0.09, segs=6, high_segs=10, mat=2)
    b.cyl((2.42, 0.0, 3.55), (2.42, 0.0, 4.50), 0.04, 0.04, segs=6, high_segs=10, mat=3)
    b.box((2.42, 0.0, 3.42), (0.36, 0.36, 0.32), mat=4, bevel=0.02)
    # Observation gallery deck & lit lantern cupola + radar T-bar + beacon
    b.cyl((0, 0, 4.95), (0, 0, 5.20), 1.42, 1.46, segs=12, high_segs=24, mat=2, bevel=0.02)
    b.torus_ring((0, 0, 5.75), 1.38, 0.045, maj_segs=12, min_segs=5, high_maj=24, high_min=8, mat=4)
    b.cyl((0, 0, 5.20), (0, 0, 6.25), 0.92, 0.88, segs=12, high_segs=24, mat=6, bevel=0.01)
    b.dome((0, 0, 6.25), 0.98, 0.65, u_segs=12, v_segs=5, high_u=24, high_v=10, mat=2)
    b.cyl((0, 0, 6.90), (0, 0, 7.65), 0.10, 0.07, segs=8, high_segs=14, mat=3)
    b.box((0, 0, 7.38), (1.75, 0.22, 0.18), (0.0, 0.0, 0.35), mat=1, bevel=0.015)
    b.sphere((0, 0, 7.72), (0.20, 0.20, 0.22), u_segs=8, v_segs=5, high_u=16, high_v=10, mat=6)
    if b.high:
        # High-poly bolt flanges, vertical lighthouse ribs, winch drum ribs
        for i in range(8):
            a = (i / 8.0) * math.tau
            b.beam((math.cos(a) * 1.42, math.sin(a) * 1.42, 1.45), (math.cos(a) * 1.04, math.sin(a) * 1.04, 4.92), 0.045, mat=2)
        for i in range(6):
            y_off = -0.38 + i * 0.15
            b.torus_ring((1.35, y_off, 2.55), 0.43, 0.022, rot=(math.pi * 0.5, 0, 0), mat=4)


def _build_landmark_canal(b, mats):
    """Canal: neon holographic transit gate & antenna spire."""
    # Stepped brutalist concrete plinth
    b.box((0, 0, 0.32), (5.60, 2.50, 0.64), mat=0, bevel=0.03)
    # Twin canted steel & concrete portal pylons
    for sx in (-1.95, 1.95):
        b.box((sx, 0, 2.85), (0.92, 1.35, 4.45), (0, sx * -0.05, 0), mat=1, bevel=0.025)
        b.box((sx * 0.78, 0, 2.85), (0.14, 1.40, 4.05), (0, sx * -0.05, 0), mat=4, bevel=0.01)
    # Overhead holographic arch header & glowing cyan/magenta neon channels
    b.box((0, 0, 5.25), (5.45, 1.55, 0.78), mat=1, bevel=0.03)
    b.box((0, 0, 4.84), (3.45, 1.62, 0.14), mat=4, bevel=0.01)
    b.box((0, 0, 5.66), (4.85, 1.62, 0.14), mat=5, bevel=0.01)
    # Backlit translucent holo-banner frame inside arch
    b.box((0, 0, 4.25), (2.75, 0.16, 0.72), mat=2, bevel=0.015)
    b.box((0, 0, 4.25), (2.50, 0.22, 0.52), mat=4, bevel=0.01)
    # Asymmetric telemetry antenna spire & microwave dish
    b.box((-1.55, 0, 6.25), (0.95, 0.95, 1.25), mat=2, bevel=0.02)
    b.cyl((-1.55, 0, 6.85), (-1.55, 0, 8.65), 0.14, 0.04, segs=8, high_segs=16, mat=3)
    b.box((-1.55, 0, 7.75), (1.35, 0.08, 0.08), mat=3)
    b.box((-1.55, 0, 8.20), (0.88, 0.07, 0.07), mat=4)
    b.sphere((-1.55, 0, 8.70), (0.14, 0.14, 0.16), u_segs=8, v_segs=5, high_u=16, high_v=10, mat=5)
    if b.high:
        # Chamfered pylon fins and recessed cable conduit ribs
        for sx in (-1.95, 1.95):
            for z in (1.4, 2.4, 3.4, 4.4):
                b.box((sx, 0, z), (0.98, 1.42, 0.06), (0, sx * -0.05, 0), mat=2)


def _build_landmark_islands(b, mats):
    """Islands: coastal Doppler weather radome on steel truss."""
    # Anchored coastal concrete piers
    for sx in (-1.35, 1.35):
        for sy in (-1.35, 1.35):
            b.cyl((sx, sy, 0.35), (sx, sy, 0.70), 0.42, 0.34, segs=8, high_segs=14, mat=0, bevel=0.02)
    b.box((0, 0, 0.30), (3.20, 3.20, 0.60), mat=0, bevel=0.02)
    # 4-leg battered steel lattice truss tower + diagonal X-bracing
    bot = 1.30
    top = 0.78
    z0, z1 = 0.65, 4.65
    corners_b = [(-bot, -bot), (bot, -bot), (bot, bot), (-bot, bot)]
    corners_t = [(-top, -top), (top, -top), (top, top), (-top, top)]
    for i in range(4):
        cb, ct = corners_b[i], corners_t[i]
        b.beam((cb[0], cb[1], z0), (ct[0], ct[1], z1), 0.10, segs=6, high_segs=12, mat=1)
        nb, nt = corners_b[(i + 1) % 4], corners_t[(i + 1) % 4]
        xm0, ym0 = (cb[0] + ct[0]) * 0.5, (cb[1] + ct[1]) * 0.5
        xm1, ym1 = (nb[0] + nt[0]) * 0.5, (nb[1] + nt[1]) * 0.5
        zm = (z0 + z1) * 0.5
        b.beam((cb[0], cb[1], z0), (xm1, ym1, zm), 0.055, mat=2)
        b.beam((nb[0], nb[1], z0), (xm0, ym0, zm), 0.055, mat=2)
        b.beam((xm0, ym0, zm), (nt[0], nt[1], z1), 0.055, mat=2)
        b.beam((xm1, ym1, zm), (ct[0], ct[1], z1), 0.055, mat=2)
    # Maintenance platform deck + guardrail ring
    b.cyl((0, 0, 4.72), (0, 0, 4.92), 1.65, 1.72, segs=12, high_segs=24, mat=1, bevel=0.02)
    b.torus_ring((0, 0, 5.45), 1.66, 0.04, maj_segs=12, min_segs=5, high_maj=24, high_min=8, mat=3)
    # Geodesic white Doppler radome sphere + base collar + lightning mast
    b.cyl((0, 0, 4.92), (0, 0, 5.45), 1.05, 1.18, segs=12, high_segs=24, mat=2)
    b.icosphere((0, 0, 6.45), (1.36, 1.36, 1.36), subdiv=2, high_subdiv=3, mat=4)
    b.cyl((0, 0, 7.75), (0, 0, 8.65), 0.05, 0.025, segs=6, high_segs=12, mat=2)
    b.sphere((0, 0, 8.70), (0.12, 0.12, 0.14), u_segs=8, v_segs=5, high_u=14, high_v=8, mat=5)
    if b.high:
        # Truss corner gusset plates & geodesic rib bands
        for x, y in corners_t:
            b.box((x, y, z1), (0.28, 0.28, 0.22), mat=2, bevel=0.015)
        for ang in (0.0, math.pi / 3.0, 2.0 * math.pi / 3.0):
            b.torus_ring((0, 0, 6.45), 1.365, 0.025, rot=(math.pi * 0.5, 0.0, ang), mat=2)


def _build_landmark_canyon(b, mats):
    """Canyon: stratified desert mesa spire & comms relay."""
    # Layered sandstone talus & stepped stratified mesa spire
    strata = (
        ((0.0, 0.0, 0.75), (2.75, 2.45, 0.90), 0.16, 11),
        ((0.15, -0.10, 2.05), (2.05, 1.85, 0.95), 0.18, 23),
        ((-0.10, 0.12, 3.45), (1.48, 1.32, 0.98), 0.20, 37),
        ((0.05, -0.05, 4.75), (1.05, 0.95, 0.85), 0.15, 53),
    )
    for center, rad, amp, sd in strata:
        b.icosphere(center, rad, subdiv=2, high_subdiv=3, mat=0, noise_amp=amp, seed=sd)
    # Flattish mesa ledge cap at top for comms relay
    b.cyl((0.0, 0.0, 5.10), (0.0, 0.0, 5.55), 1.15, 0.98, segs=9, high_segs=18, mat=1, bevel=0.03)
    # Anchored comms equipment cabinet, solar wing & microwave dish
    b.box((-0.25, 0.0, 6.02), (0.82, 0.76, 0.86), mat=2, bevel=0.02)
    b.box((-0.95, 0.0, 6.32), (0.95, 0.65, 0.06), (0.35, -0.25, 0.0), mat=3, bevel=0.01)
    b.cyl((0.42, 0.0, 5.55), (0.42, 0.0, 8.25), 0.10, 0.04, segs=8, high_segs=14, mat=2)
    b.cyl((0.42, 0.28, 7.05), (0.42, 0.56, 7.12), 0.36, 0.44, segs=10, high_segs=18, mat=4)
    b.sphere((0.42, 0.0, 8.32), (0.12, 0.12, 0.14), u_segs=8, v_segs=5, high_u=14, high_v=8, mat=5)
    if b.high:
        # Rock ledges & bolted equipment straps
        for z_ledge in (1.3, 2.6, 4.0):
            b.cyl((0, 0, z_ledge), (0, 0, z_ledge + 0.14), 2.3 - z_ledge * 0.35, 2.1 - z_ledge * 0.35, segs=14, mat=1)


def _build_landmark_snow(b, mats):
    """Snow: timber & steel alpine ski-lift bullwheel terminal."""
    # Stone/concrete foundation abutment
    b.box((0, 0, 0.55), (4.20, 3.60, 1.10), mat=0, bevel=0.03)
    # Heavy-timber A-frame bents & steel machinery gantry
    for sy in (-1.35, 1.35):
        b.beam((-1.55, sy, 1.05), (-0.75, sy, 4.15), 0.16, segs=6, high_segs=10, mat=1)
        b.beam((1.55, sy, 1.05), (0.75, sy, 4.15), 0.16, segs=6, high_segs=10, mat=1)
        b.beam((-1.15, sy, 2.55), (1.15, sy, 2.55), 0.12, segs=6, high_segs=10, mat=1)
    # Cantilevered steel drive house + gable timber roof with snow drift cap
    b.box((0.0, 0.0, 4.45), (2.85, 3.35, 0.85), mat=2, bevel=0.02)
    b.box((-0.65, 0.0, 5.25), (2.05, 3.65, 0.18), (0.0, -0.38, 0.0), mat=1, bevel=0.02)
    b.box((0.65, 0.0, 5.25), (2.05, 3.65, 0.18), (0.0, 0.38, 0.0), mat=1, bevel=0.02)
    # Snow drift layer on roof slopes
    b.box((-0.68, 0.0, 5.40), (2.00, 3.55, 0.14), (0.0, -0.38, 0.0), mat=4, bevel=0.03)
    b.box((0.68, 0.0, 5.40), (2.00, 3.55, 0.14), (0.0, 0.38, 0.0), mat=4, bevel=0.03)
    # Large spoked alpine bullwheel drive sheave extending out front (+Y)
    b.cyl((0.0, 1.55, 3.35), (0.0, 1.55, 4.10), 0.28, 0.28, segs=10, high_segs=18, mat=2)
    b.torus_ring((0.0, 1.55, 3.55), 1.48, 0.11, maj_segs=16, min_segs=6, high_maj=32, high_min=10, mat=3)
    for i in range(6):
        a = (i / 6.0) * math.tau
        b.beam((0.0, 1.55, 3.55), (math.cos(a) * 1.44, 1.55 + math.sin(a) * 1.44, 3.55), 0.06, mat=3)
    # Warm amber floodlamp under gable eaves + illuminated operator window
    b.box((0.0, 1.72, 4.72), (0.58, 0.22, 0.20), mat=5, bevel=0.01)
    b.box((0.0, 1.66, 4.38), (1.55, 0.14, 0.42), mat=5, bevel=0.01)
    if b.high:
        # Timber knee braces & bullwheel rim bolt flanges
        for sy in (-1.35, 1.35):
            b.beam((-0.95, sy, 3.45), (-0.45, sy, 4.10), 0.09, mat=1)
            b.beam((0.95, sy, 3.45), (0.45, sy, 4.10), 0.09, mat=1)


def _build_landmark_citadel(b, mats):
    """Citadel: sandstone domed pavilion with finial & buttresses."""
    # Stepped octagonal sandstone plinth
    b.cyl((0, 0, 0.0), (0, 0, 0.45), 2.85, 2.75, segs=8, high_segs=16, mat=0, bevel=0.03)
    b.cyl((0, 0, 0.45), (0, 0, 0.85), 2.45, 2.38, segs=8, high_segs=16, mat=0, bevel=0.025)
    # 4 heavy corner buttress piers + arched colonnade drum
    for i in range(4):
        a = (i * math.pi * 0.5) + math.pi * 0.25
        px, py = math.cos(a) * 1.85, math.sin(a) * 1.85
        b.box((px, py, 2.55), (0.72, 0.72, 3.40), (0, 0, a), mat=0, bevel=0.025)
        b.box((px * 1.18, py * 1.18, 1.75), (0.55, 0.55, 1.80), (0, 0, a), mat=1, bevel=0.02)
    # Upper clerestory octagonal drum
    b.cyl((0, 0, 3.85), (0, 0, 4.85), 1.82, 1.76, segs=12, high_segs=24, mat=1, bevel=0.025)
    b.cyl((0, 0, 4.85), (0, 0, 5.10), 1.94, 1.90, segs=12, high_segs=24, mat=0, bevel=0.02)
    # Ribbed sandstone dome + gilded bronze finial spire
    b.dome((0, 0, 5.10), 1.72, 1.85, u_segs=14, v_segs=6, high_u=28, high_v=12, mat=2)
    b.cyl((0, 0, 6.90), (0, 0, 7.25), 0.34, 0.18, segs=10, high_segs=18, mat=3)
    b.cyl((0, 0, 7.25), (0, 0, 8.35), 0.08, 0.02, segs=8, high_segs=14, mat=3)
    b.sphere((0, 0, 7.55), (0.20, 0.20, 0.20), u_segs=8, v_segs=5, high_u=16, high_v=10, mat=3)
    # Suspended warm amber central lantern brazier
    b.cyl((0, 0, 2.55), (0, 0, 3.85), 0.03, 0.03, segs=6, high_segs=8, mat=3)
    b.cyl((0, 0, 2.18), (0, 0, 2.55), 0.26, 0.22, segs=8, high_segs=12, mat=4)
    if b.high:
        # Carved upper dome rib arches & cornice corbels (kept strictly above drum z=5.10)
        for i in range(8):
            a = (i / 8.0) * math.tau
            ca, sa = math.cos(a), math.sin(a)
            pts = [
                (ca * math.cos(phi) * 1.74, sa * math.cos(phi) * 1.74, 5.10 + math.sin(phi) * 1.86)
                for phi in (0.05, 0.45, 0.85, 1.25, 1.52)
            ]
            for j in range(len(pts) - 1):
                b.beam(pts[j], pts[j + 1], 0.032, mat=1)
        for i in range(12):
            a = (i / 12.0) * math.tau
            b.box((math.cos(a) * 1.88, math.sin(a) * 1.88, 4.92), (0.14, 0.14, 0.18), (0, 0, a), mat=1)


def _build_landmark_rain(b, mats):
    """Rain: concrete spillway floodgate hoist tower."""
    # Massive concrete sill + twin battered spillway piers
    b.box((0, 0, 0.35), (5.40, 3.00, 0.70), mat=0, bevel=0.03)
    for sx in (-1.85, 1.85):
        b.box((sx, 0, 3.45), (1.15, 2.15, 5.60), mat=0, bevel=0.03)
        b.box((sx, -1.08, 2.10), (0.85, 0.45, 2.80), mat=1, bevel=0.02)
    # Recessed vertical-lift steel sluice gate with stiffener ribs
    b.box((0, 0.15, 2.15), (2.65, 0.26, 3.00), mat=1, bevel=0.02)
    for gz in (1.05, 1.85, 2.65, 3.45):
        b.box((0, 0.0, gz), (2.60, 0.18, 0.14), mat=2, bevel=0.01)
    # Top hoist machinery bridge + twin winch gearboxes & sheaves
    b.box((0, 0, 6.45), (5.20, 2.30, 0.85), mat=0, bevel=0.025)
    for sx in (-1.15, 1.15):
        b.box((sx, 0, 7.20), (0.85, 0.95, 0.65), mat=2, bevel=0.02)
        b.cyl((sx, -0.52, 7.18), (sx, 0.52, 7.18), 0.34, 0.34, segs=10, high_segs=20, mat=1, bevel=0.015)
        b.cyl((sx, 0.15, 3.65), (sx, 0.15, 6.45), 0.045, 0.045, segs=6, high_segs=10, mat=2)
    # Safety yellow walkway guardrail & canal signal lights
    b.box((0, -1.25, 7.35), (4.80, 0.06, 0.06), mat=3)
    b.box((0, -1.25, 7.05), (4.80, 0.05, 0.05), mat=3)
    for px in (-2.2, -0.7, 0.7, 2.2):
        b.cyl((px, -1.25, 6.85), (px, -1.25, 7.38), 0.035, 0.035, segs=6, high_segs=10, mat=3)
    b.sphere((-2.15, -1.15, 6.50), (0.14, 0.14, 0.16), u_segs=8, v_segs=5, high_u=14, high_v=8, mat=4)
    b.sphere((2.15, -1.15, 6.50), (0.14, 0.14, 0.16), u_segs=8, v_segs=5, high_u=14, high_v=8, mat=5)
    if b.high:
        # Board-formed concrete bands & gate guide rails
        for gz in (1.5, 3.0, 4.5):
            for sx in (-1.85, 1.85):
                b.box((sx, 0, gz), (1.20, 2.22, 0.06), mat=1)


def _build_landmark_wildfire(b, mats):
    """Wildfire: steel cab forest fire lookout tower."""
    # 4 concrete footing pads
    bot, top = 1.48, 0.88
    z0, z1 = 0.35, 4.85
    for sx in (-1, 1):
        for sy in (-1, 1):
            b.cyl((sx * bot, sy * bot, 0.0), (sx * bot, sy * bot, 0.42), 0.36, 0.30, segs=8, high_segs=14, mat=0, bevel=0.02)
    # Battered steel X-braced lookout frame + central stair column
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
    # Mid-height stair landing + diagonal stair stringer
    b.box((0, 0, 2.55), (1.45, 1.45, 0.14), mat=2, bevel=0.015)
    b.beam((-0.45, -0.95, 0.35), (0.35, 0.35, 2.55), 0.07, mat=2)
    b.beam((0.35, 0.35, 2.55), (-0.35, -0.35, 4.85), 0.07, mat=2)
    # Wraparound catwalk gallery deck + safety rails
    b.box((0, 0, 4.92), (3.10, 3.10, 0.18), mat=2, bevel=0.02)
    for rail_z in (5.32, 5.65):
        b.box((0, 1.50, rail_z), (3.00, 0.05, 0.05), mat=1)
        b.box((0, -1.50, rail_z), (3.00, 0.05, 0.05), mat=1)
        b.box((1.50, 0, rail_z), (0.05, 3.00, 0.05), mat=1)
        b.box((-1.50, 0, rail_z), (0.05, 3.00, 0.05), mat=1)
    # Steel lookout cab with warm amber glazed windows & pitched metal roof
    b.box((0, 0, 5.38), (1.92, 1.92, 0.78), mat=1, bevel=0.02)
    b.box((0, 0, 6.18), (1.82, 1.82, 0.82), mat=4, bevel=0.015)
    for sx in (-0.88, 0.88):
        for sy in (-0.88, 0.88):
            b.box((sx, sy, 6.18), (0.14, 0.14, 0.88), mat=1)
    b.cyl((0, 0, 6.62), (0, 0, 7.55), 1.65, 0.14, segs=4, high_segs=8, mat=3)
    b.cyl((0, 0, 7.55), (0, 0, 8.55), 0.04, 0.02, segs=6, high_segs=10, mat=1)
    b.sphere((0, 0, 8.60), (0.11, 0.11, 0.13), u_segs=8, v_segs=5, high_u=14, high_v=8, mat=4)
    if b.high:
        # Catwalk corner posts & window mullions
        for sx in (-1.50, 0.0, 1.50):
            for sy in (-1.50, 1.50):
                b.cyl((sx, sy, 5.0), (sx, sy, 5.68), 0.035, 0.035, mat=1)
        for s in (-1.50, 1.50):
            b.cyl((s, 0.0, 5.0), (s, 0.0, 5.68), 0.035, 0.035, mat=1)


def _build_landmark_glacier(b, mats):
    """Glacier: arctic geodesic dome & ice-radar mast."""
    # Elevated insulated steel piling deck over frost base
    b.cyl((-0.45, 0, 0.0), (-0.45, 0, 0.45), 2.55, 2.40, segs=12, high_segs=24, mat=0, bevel=0.02)
    for px in (-1.85, -0.45, 0.95):
        for py in (-1.35, 1.35):
            b.cyl((px, py, 0.20), (px, py, 0.92), 0.14, 0.14, segs=8, high_segs=14, mat=1)
    b.box((-0.45, 0, 1.02), (3.95, 3.55, 0.24), mat=1, bevel=0.02)
    # High-vis orange/white faceted geodesic dome + airlock vestibule porch
    b.dome((-0.55, 0, 1.14), 1.72, 1.68, u_segs=10, v_segs=4, high_u=20, high_v=8, mat=2)
    b.box((1.05, 0, 1.72), (1.05, 1.15, 1.12), mat=1, bevel=0.025)
    b.box((1.58, 0, 1.72), (0.14, 0.72, 0.85), mat=3, bevel=0.015)
    # Porthole observation windows glowing ice-cyan
    for a in (0.65, -0.65, 2.35):
        b.cyl((-0.55 + math.cos(a) * 1.48, math.sin(a) * 1.48, 2.02),
              (-0.55 + math.cos(a) * 1.66, math.sin(a) * 1.66, 2.02), 0.24, 0.24, segs=10, high_segs=18, mat=4)
    # Flanked lattice ice-radar mast + rotating scanner bar
    mx, my = 1.95, -0.85
    b.box((mx, my, 0.45), (0.95, 0.95, 0.90), mat=0, bevel=0.02)
    for sx in (-0.28, 0.28):
        for sy in (-0.28, 0.28):
            b.beam((mx + sx, my + sy, 0.90), (mx + sx * 0.45, my + sy * 0.45, 6.20), 0.05, mat=1)
    b.cyl((mx, my, 6.20), (mx, my, 6.75), 0.16, 0.12, segs=8, high_segs=16, mat=2)
    b.box((mx, my, 6.52), (1.55, 0.18, 0.16), (0.0, 0.0, -0.45), mat=3, bevel=0.015)
    b.sphere((mx, my, 6.85), (0.13, 0.13, 0.15), u_segs=8, v_segs=5, high_u=14, high_v=8, mat=4)
    if b.high:
        # Above-deck geodesic rib arches & bolt hubs
        for i in range(6):
            a = (i / 6.0) * math.tau
            ca, sa = math.cos(a), math.sin(a)
            pts = [
                (-0.55 + ca * math.cos(phi) * 1.73, sa * math.cos(phi) * 1.73, 1.14 + math.sin(phi) * 1.69)
                for phi in (0.04, 0.48, 0.95, 1.42)
            ]
            for j in range(len(pts) - 1):
                b.beam(pts[j], pts[j + 1], 0.025, mat=1)


def _build_landmark_volcano(b, mats):
    """Volcano: basalt seismic monitoring tripod & thermal sensor pylon."""
    # Clustered hexagonal basalt outcrop base with glowing thermal fissure seams
    cols = (
        (0.0, 0.0, 1.05, 1.35),
        (-1.15, 0.55, 0.72, 0.95),
        (1.15, 0.62, 0.78, 0.85),
        (0.15, -1.25, 0.76, 0.90),
        (-0.95, -0.95, 0.65, 0.70),
        (1.05, -0.85, 0.68, 0.75),
    )
    for cx, cy, rad, h in cols:
        b.cyl((cx, cy, 0.0), (cx, cy, h), rad, rad * 0.92, segs=6, high_segs=6, mat=0, bevel=0.03)
    # Glowing magma fissure ring & vent core beneath tripod
    b.cyl((0.0, 0.0, 1.30), (0.0, 0.0, 1.44), 0.95, 0.65, segs=8, high_segs=16, mat=4)
    # Heavy titanium seismic tripod legs anchored into basalt
    for i in range(3):
        a = (i / 3.0) * math.tau + 0.35
        b.beam((math.cos(a) * 1.55, math.sin(a) * 1.55, 0.75), (math.cos(a) * 0.42, math.sin(a) * 0.42, 4.15), 0.13, segs=6, high_segs=12, mat=1)
        b.beam((math.cos(a) * 1.15, math.sin(a) * 1.15, 1.85), (0.0, 0.0, 2.45), 0.06, mat=2)
    # Central armored borehole probe & telemetry head + solar fin + thermal strobe
    b.cyl((0.0, 0.0, 1.42), (0.0, 0.0, 5.25), 0.24, 0.18, segs=8, high_segs=16, mat=2, bevel=0.015)
    b.box((0.0, 0.0, 4.25), (0.98, 0.92, 0.78), mat=1, bevel=0.025)
    b.box((0.88, 0.0, 4.65), (0.92, 0.68, 0.06), (0.28, -0.35, 0.0), mat=3, bevel=0.01)
    b.cyl((0.0, 0.0, 5.25), (0.0, 0.0, 6.85), 0.12, 0.06, segs=8, high_segs=14, mat=2)
    b.sphere((0.0, 0.0, 6.92), (0.16, 0.16, 0.18), u_segs=8, v_segs=5, high_u=16, high_v=10, mat=4)
    if b.high:
        # Sensor cooling fins & armored cable collars
        for fz in (2.8, 3.1, 3.4, 5.6, 5.9):
            b.cyl((0, 0, fz), (0, 0, fz + 0.05), 0.34, 0.34, segs=12, mat=2)


LANDMARK_BUILDERS = {
    'harbor': (_build_landmark_harbor, lambda: [
        _make_source_material('PierConcrete', (0.42, 0.44, 0.45), roughness=0.86),
        _make_source_material('TowerPaint', (0.76, 0.78, 0.76), roughness=0.48, metallic=0.12),
        _make_source_material('CraneSteel', (0.24, 0.30, 0.35), roughness=0.36, metallic=0.82),
        _make_source_material('WinchIron', (0.14, 0.17, 0.20), roughness=0.32, metallic=0.90),
        _make_source_material('SafetyYellow', (0.86, 0.62, 0.14), roughness=0.38, metallic=0.15),
        _make_source_material('CupolaGlass', (0.16, 0.32, 0.42), roughness=0.14, metallic=0.25),
        _make_source_material('AmberBeacon', (1.0, 0.68, 0.22), roughness=0.15, emission=(1.0, 0.62, 0.18), emission_strength=2.2),
    ]),
    'canal': (_build_landmark_canal, lambda: [
        _make_source_material('CanalConcrete', (0.28, 0.30, 0.33), roughness=0.82),
        _make_source_material('CanalAnodized', (0.13, 0.17, 0.22), roughness=0.34, metallic=0.78),
        _make_source_material('CanalSlate', (0.18, 0.24, 0.30), roughness=0.42, metallic=0.45),
        _make_source_material('CanalMast', (0.58, 0.64, 0.68), roughness=0.26, metallic=0.88),
        _make_source_material('NeonCyan', (0.18, 0.92, 1.0), roughness=0.12, emission=(0.18, 0.92, 1.0), emission_strength=2.2),
        _make_source_material('NeonMagenta', (1.0, 0.24, 0.78), roughness=0.12, emission=(1.0, 0.24, 0.78), emission_strength=2.2),
    ]),
    'islands': (_build_landmark_islands, lambda: [
        _make_source_material('IslandConcrete', (0.48, 0.49, 0.46), roughness=0.86),
        _make_source_material('TrussSteel', (0.34, 0.42, 0.46), roughness=0.38, metallic=0.82),
        _make_source_material('DarkSteel', (0.18, 0.23, 0.28), roughness=0.36, metallic=0.88),
        _make_source_material('RailYellow', (0.85, 0.64, 0.16), roughness=0.40, metallic=0.20),
        _make_source_material('RadomeShell', (0.84, 0.87, 0.89), roughness=0.44, metallic=0.05),
        _make_source_material('StrobeRed', (1.0, 0.28, 0.18), roughness=0.15, emission=(1.0, 0.24, 0.16), emission_strength=1.8),
    ]),
    'canyon': (_build_landmark_canyon, lambda: [
        _make_source_material('MesaSandstone', (0.64, 0.35, 0.20), roughness=0.90, noise_scale=6.0, bump_strength=0.24, strata=True),
        _make_source_material('MesaCap', (0.52, 0.29, 0.18), roughness=0.88, noise_scale=8.0, bump_strength=0.18, strata=True),
        _make_source_material('RelayMetal', (0.42, 0.46, 0.48), roughness=0.40, metallic=0.72),
        _make_source_material('SolarPanel', (0.10, 0.18, 0.34), roughness=0.20, metallic=0.65),
        _make_source_material('DishWhite', (0.80, 0.79, 0.74), roughness=0.45, metallic=0.12),
        _make_source_material('RelayBeacon', (1.0, 0.34, 0.16), roughness=0.15, emission=(1.0, 0.32, 0.14), emission_strength=1.8),
    ]),
    'snow': (_build_landmark_snow, lambda: [
        _make_source_material('AlpineStone', (0.36, 0.39, 0.42), roughness=0.86),
        _make_source_material('AlpineTimber', (0.38, 0.25, 0.16), roughness=0.78, noise_scale=18.0),
        _make_source_material('LiftSteel', (0.20, 0.25, 0.30), roughness=0.36, metallic=0.82),
        _make_source_material('BullwheelRed', (0.72, 0.22, 0.16), roughness=0.42, metallic=0.30),
        _make_source_material('SnowCap', (0.86, 0.92, 0.96), roughness=0.62, bump_strength=0.10),
        _make_source_material('WarmFlood', (1.0, 0.80, 0.42), roughness=0.15, emission=(1.0, 0.78, 0.40), emission_strength=2.2),
    ]),
    'citadel': (_build_landmark_citadel, lambda: [
        _make_source_material('SandAshlar', (0.68, 0.52, 0.35), roughness=0.84, noise_scale=10.0, bump_strength=0.16),
        _make_source_material('CarvedTrim', (0.56, 0.41, 0.27), roughness=0.80, noise_scale=14.0, bump_strength=0.14),
        _make_source_material('DomeStone', (0.76, 0.62, 0.42), roughness=0.74),
        _make_source_material('GildedBronze', (0.74, 0.56, 0.24), roughness=0.28, metallic=0.90),
        _make_source_material('LanternAmber', (1.0, 0.68, 0.24), roughness=0.15, emission=(1.0, 0.64, 0.20), emission_strength=2.0),
    ]),
    'rain': (_build_landmark_rain, lambda: [
        _make_source_material('SpillConcrete', (0.38, 0.42, 0.43), roughness=0.72, bump_strength=0.14),
        _make_source_material('SluiceSteel', (0.20, 0.26, 0.30), roughness=0.34, metallic=0.84),
        _make_source_material('HoistIron', (0.14, 0.18, 0.22), roughness=0.30, metallic=0.90),
        _make_source_material('SafetyYellow', (0.88, 0.68, 0.16), roughness=0.36, metallic=0.15),
        _make_source_material('SignalGreen', (0.20, 0.96, 0.58), roughness=0.15, emission=(0.18, 0.94, 0.54), emission_strength=2.2),
        _make_source_material('SignalAmber', (1.0, 0.62, 0.16), roughness=0.15, emission=(1.0, 0.58, 0.14), emission_strength=2.2),
    ]),
    'wildfire': (_build_landmark_wildfire, lambda: [
        _make_source_material('PadConcrete', (0.34, 0.34, 0.32), roughness=0.88),
        _make_source_material('LookoutSteel', (0.24, 0.27, 0.29), roughness=0.40, metallic=0.82),
        _make_source_material('CharTimber', (0.36, 0.26, 0.19), roughness=0.80),
        _make_source_material('RoofMetal', (0.48, 0.26, 0.18), roughness=0.46, metallic=0.55),
        _make_source_material('CabGlow', (1.0, 0.68, 0.28), roughness=0.18, emission=(1.0, 0.62, 0.24), emission_strength=2.2),
    ]),
    'glacier': (_build_landmark_glacier, lambda: [
        _make_source_material('FrostPlinth', (0.72, 0.84, 0.90), roughness=0.64),
        _make_source_material('ArcticSteel', (0.30, 0.37, 0.43), roughness=0.34, metallic=0.85),
        _make_source_material('ArcticOrange', (0.90, 0.36, 0.14), roughness=0.40, metallic=0.10),
        _make_source_material('IcePanel', (0.82, 0.89, 0.93), roughness=0.38, metallic=0.15),
        _make_source_material('IceCyan', (0.28, 0.90, 1.0), roughness=0.15, emission=(0.24, 0.88, 1.0), emission_strength=2.2),
    ]),
    'volcano': (_build_landmark_volcano, lambda: [
        _make_source_material('BasaltRock', (0.14, 0.14, 0.16), roughness=0.88, noise_scale=12.0, bump_strength=0.22),
        _make_source_material('TitaniumLeg', (0.36, 0.40, 0.44), roughness=0.32, metallic=0.88),
        _make_source_material('SensorIron', (0.18, 0.20, 0.22), roughness=0.30, metallic=0.90),
        _make_source_material('SolarFin', (0.12, 0.20, 0.34), roughness=0.20, metallic=0.65),
        _make_source_material('MagmaVent', (1.0, 0.38, 0.08), roughness=0.18, emission=(1.0, 0.38, 0.08), emission_strength=2.2),
    ]),
}


# ---------------------------------------------------------------------------
# Baking + glTF Export Helpers
# ---------------------------------------------------------------------------

def _unwrap_object_uv(obj, island_margin=0.025, uv_scale=None, uv_offset=None):
    mesh = obj.data
    if not mesh.uv_layers:
        mesh.uv_layers.new(name='UVMap')
    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(
        angle_limit=math.radians(66.0),
        island_margin=island_margin,
        area_weight=0.4,
        correct_aspect=True,
        scale_to_bounds=True,
    )
    bpy.ops.object.mode_set(mode='OBJECT')
    obj.select_set(False)

    if uv_scale is not None or uv_offset is not None:
        sx, sy = uv_scale or (1.0, 1.0)
        ox, oy = uv_offset or (0.0, 0.0)
        uv_layer = mesh.uv_layers.active.data
        for loop in uv_layer:
            loop.uv.x = loop.uv.x * sx + ox
            loop.uv.y = loop.uv.y * sy + oy


def _create_bake_target_images(prefix):
    alb = bpy.data.images.new(f'{prefix}_albedo', TEX_SIZE, TEX_SIZE, alpha=False, float_buffer=False)
    alb.colorspace_settings.name = 'sRGB'
    nrm = bpy.data.images.new(f'{prefix}_normal', TEX_SIZE, TEX_SIZE, alpha=False, float_buffer=False)
    nrm.colorspace_settings.name = 'Non-Color'
    orm = bpy.data.images.new(f'{prefix}_orm', TEX_SIZE, TEX_SIZE, alpha=False, float_buffer=False)
    orm.colorspace_settings.name = 'Non-Color'
    emt = bpy.data.images.new(f'{prefix}_emissive', TEX_SIZE, TEX_SIZE, alpha=False, float_buffer=False)
    emt.colorspace_settings.name = 'sRGB'
    return alb, nrm, orm, emt


def _attach_temp_bake_mat(low_obj, target_img):
    bake_mat = bpy.data.materials.get(f'{low_obj.name}_BakeTemp')
    if bake_mat is None:
        bake_mat = bpy.data.materials.new(f'{low_obj.name}_BakeTemp')
        bake_mat.use_nodes = True
    low_obj.data.materials.clear()
    low_obj.data.materials.append(bake_mat)
    for poly in low_obj.data.polygons:
        poly.material_index = 0
    nt = bake_mat.node_tree
    tex_node = nt.nodes.get('BakeTargetTex')
    if tex_node is None:
        nt.nodes.clear()
        out = nt.nodes.new('ShaderNodeOutputMaterial')
        bsdf = nt.nodes.new('ShaderNodeBsdfPrincipled')
        nt.links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])
        tex_node = nt.nodes.new('ShaderNodeTexImage')
        tex_node.name = 'BakeTargetTex'
    tex_node.image = target_img
    nt.nodes.active = tex_node
    return bake_mat


def _bake_pair_into_images(scene, high_objs, low_obj, src_mats, imgs, cage_extrusion, max_ray_dist, use_clear):
    alb_img, nrm_img, orm_img, emt_img = imgs
    scene.render.bake.use_selected_to_active = True
    scene.render.bake.use_cage = False
    scene.render.bake.cage_extrusion = cage_extrusion
    scene.render.bake.max_ray_distance = max_ray_dist
    scene.render.bake.margin = 6
    scene.render.bake.margin_type = 'EXTEND'
    scene.render.bake.normal_space = 'TANGENT'
    scene.render.bake.normal_r = 'POS_X'
    scene.render.bake.normal_g = 'POS_Y'
    scene.render.bake.normal_b = 'POS_Z'

    def select_pair():
        bpy.ops.object.select_all(action='DESELECT')
        for ho in high_objs:
            ho.select_set(True)
        low_obj.select_set(True)
        bpy.context.view_layer.objects.active = low_obj

    # 1. Diffuse Albedo
    _switch_materials_mode(src_mats, 'standard')
    _attach_temp_bake_mat(low_obj, alb_img)
    select_pair()
    bpy.ops.object.bake(type='DIFFUSE', pass_filter={'COLOR'}, use_clear=use_clear, margin=6)

    # 2. Tangent Normal
    _attach_temp_bake_mat(low_obj, nrm_img)
    select_pair()
    bpy.ops.object.bake(type='NORMAL', use_clear=use_clear, margin=6)

    # 3. ORM (R=AO, G=Roughness, B=Metallic)
    _switch_materials_mode(src_mats, 'orm')
    _attach_temp_bake_mat(low_obj, orm_img)
    select_pair()
    bpy.ops.object.bake(type='EMIT', use_clear=use_clear, margin=6)

    # 4. Emissive
    _switch_materials_mode(src_mats, 'standard')
    _attach_temp_bake_mat(low_obj, emt_img)
    select_pair()
    bpy.ops.object.bake(type='EMIT', use_clear=use_clear, margin=6)


def _finalize_baked_images_and_material(name, imgs, tmp_dir):
    """Sanitize missed normal pixels, ground albedo lightly with AO, save PNGs for glTF WEBP packing, build PBR mat."""
    alb_img, nrm_img, orm_img, emt_img = imgs
    count = TEX_SIZE * TEX_SIZE * 4

    alb = np.empty(count, dtype=np.float32)
    nrm = np.empty(count, dtype=np.float32)
    orm = np.empty(count, dtype=np.float32)
    emt = np.empty(count, dtype=np.float32)
    alb_img.pixels.foreach_get(alb)
    nrm_img.pixels.foreach_get(nrm)
    orm_img.pixels.foreach_get(orm)
    emt_img.pixels.foreach_get(emt)

    alb_r = alb.reshape((-1, 4))
    nrm_r = nrm.reshape((-1, 4))
    orm_r = orm.reshape((-1, 4))
    emt_r = emt.reshape((-1, 4))

    # Fix any missed tangent normal pixels and renormalize
    vec = nrm_r[:, :3] * 2.0 - 1.0
    vlen = np.linalg.norm(vec, axis=1, keepdims=True)
    bad = vlen[:, 0] < 0.25
    vec[~bad] /= vlen[~bad]
    vec[bad] = np.array([0.0, 0.0, 1.0], dtype=np.float32)
    nrm_r[:, :3] = np.clip(vec * 0.5 + 0.5, 0.0, 1.0)
    nrm_r[:, 3] = 1.0

    # Ground albedo with 28% baked Cycles AO for crisp architectural crevices
    ao = np.clip(orm_r[:, 0:1], 0.15, 1.0)
    alb_r[:, :3] = np.clip(alb_r[:, :3] * (0.72 + 0.28 * ao), 0.0, 1.0)
    alb_r[:, 3] = 1.0

    alb_img.pixels.foreach_set(alb_r.ravel())
    nrm_img.pixels.foreach_set(nrm_r.ravel())

    has_emissive = bool(np.max(emt_r[:, :3]) > 0.02)

    def save_and_reload(img, tag, colorspace):
        p = Path(tmp_dir) / f'{name}_{tag}.png'
        img.filepath_raw = str(p)
        img.file_format = 'PNG'
        img.save()
        bpy.data.images.remove(img, do_unlink=True)
        loaded = bpy.data.images.load(str(p))
        loaded.colorspace_settings.name = colorspace
        return loaded

    alb_file = save_and_reload(alb_img, 'albedo', 'sRGB')
    nrm_file = save_and_reload(nrm_img, 'normal', 'Non-Color')
    orm_file = save_and_reload(orm_img, 'orm', 'Non-Color')
    emt_file = save_and_reload(emt_img, 'emissive', 'sRGB') if has_emissive else None
    if not has_emissive:
        bpy.data.images.remove(emt_img, do_unlink=True)

    # Build clean glTF 2.0 PBR material
    mat = bpy.data.materials.new(f'{name}_PBR')
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new('ShaderNodeOutputMaterial')
    bsdf = nt.nodes.new('ShaderNodeBsdfPrincipled')
    nt.links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])
    _set_socket(bsdf, 'Specular IOR Level', 0.5)

    uv = nt.nodes.new('ShaderNodeTexCoord')

    tex_alb = nt.nodes.new('ShaderNodeTexImage')
    tex_alb.image = alb_file
    nt.links.new(uv.outputs['UV'], tex_alb.inputs['Vector'])
    nt.links.new(tex_alb.outputs['Color'], bsdf.inputs['Base Color'])

    tex_orm = nt.nodes.new('ShaderNodeTexImage')
    tex_orm.image = orm_file
    sep = nt.nodes.new('ShaderNodeSeparateColor')
    sep.mode = 'RGB'
    nt.links.new(uv.outputs['UV'], tex_orm.inputs['Vector'])
    nt.links.new(tex_orm.outputs['Color'], sep.inputs['Color'])

    gltf_out = nt.nodes.new('ShaderNodeGroup')
    gltf_out.node_tree = _get_gltf_occlusion_group()
    nt.links.new(sep.outputs['Red'], gltf_out.inputs['Occlusion'])
    nt.links.new(sep.outputs['Green'], bsdf.inputs['Roughness'])
    nt.links.new(sep.outputs['Blue'], bsdf.inputs['Metallic'])

    tex_nrm = nt.nodes.new('ShaderNodeTexImage')
    tex_nrm.image = nrm_file
    nrm_map = nt.nodes.new('ShaderNodeNormalMap')
    nrm_map.space = 'TANGENT'
    nt.links.new(uv.outputs['UV'], tex_nrm.inputs['Vector'])
    nt.links.new(tex_nrm.outputs['Color'], nrm_map.inputs['Color'])
    nt.links.new(nrm_map.outputs['Normal'], bsdf.inputs['Normal'])

    if emt_file is not None:
        tex_emt = nt.nodes.new('ShaderNodeTexImage')
        tex_emt.image = emt_file
        nt.links.new(uv.outputs['UV'], tex_emt.inputs['Vector'])
        nt.links.new(tex_emt.outputs['Color'], _in(bsdf, 'Emission Color', 'Emission'))
        _set_socket(bsdf, 'Emission Strength', 1.6)

    mat['_has_emissive'] = has_emissive
    return mat


def _export_glb(objects_to_export, out_path):
    out_path.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.object.select_all(action='DESELECT')
    for obj in objects_to_export:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objects_to_export[0]
    bpy.ops.export_scene.gltf(
        filepath=str(out_path),
        use_selection=True,
        export_format='GLB',
        export_yup=True,
        export_apply=True,
        export_normals=True,
        export_tangents=True,
        export_texcoords=True,
        export_extras=True,
        export_image_format='WEBP',
        export_image_quality=85,
        export_draco_mesh_compression_enable=False,
    )


def _center_and_ground_pair(high_obj, low_obj):
    """Center X/Y at origin and rest min_z cleanly on 0.0 (Three.js y=0) for both meshes."""
    coords = [low_obj.matrix_world @ v.co for v in low_obj.data.vertices]
    xs = [c.x for c in coords]
    ys = [c.y for c in coords]
    zs = [c.z for c in coords]
    cx = 0.5 * (min(xs) + max(xs))
    cy = 0.5 * (min(ys) + max(ys))
    mz = min(zs)
    shift = Vector((-cx, -cy, -mz))
    for obj in (high_obj, low_obj):
        for v in obj.data.vertices:
            v.co += shift
        obj.data.update()
    bpy.context.view_layer.update()
    span_x = max(xs) - min(xs)
    span_y = max(ys) - min(ys)
    span_z = max(zs) - min(zs)
    return span_x, span_y, span_z


def bake_all_landmarks(out_dir, samples=32):
    landmarks_dir = Path(out_dir) / 'atlas' / 'landmarks'
    results = []

    with tempfile.TemporaryDirectory(prefix='nc_landmarks_') as tmp_dir:
        scene = bpy.context.scene
        for kind in LANDMARK_KINDS:
            _clear_scene(scene)
            _setup_cycles(scene, samples=samples)
            builder_fn, mats_fn = LANDMARK_BUILDERS[kind]
            src_mats = mats_fn()

            b_high = DualBuilder(high_mode=True)
            builder_fn(b_high, src_mats)
            _add_landmark_architectural_detail(b_high, kind, src_mats)
            high_obj = b_high.to_mesh_object(f'{kind}-high', src_mats)

            b_low = DualBuilder(high_mode=False)
            builder_fn(b_low, src_mats)
            _add_landmark_architectural_detail(b_low, kind, src_mats)
            low_obj = b_low.to_mesh_object(
                f'{kind}-hero', src_mats, target_tris=5400, min_tris=5050, max_tris=6400,
            )

            sx, sy, sz = _center_and_ground_pair(high_obj, low_obj)
            _unwrap_object_uv(low_obj, island_margin=0.022)

            imgs = _create_bake_target_images(f'lm_{kind}')
            _bake_pair_into_images(
                scene, [high_obj], low_obj, src_mats, imgs,
                cage_extrusion=0.032, max_ray_dist=0.14, use_clear=True,
            )
            pbr_mat = _finalize_baked_images_and_material(f'lm_{kind}', imgs, tmp_dir)
            has_emt = bool(pbr_mat.get('_has_emissive', False))
            if kind in ('canal', 'harbor', 'snow', 'glacier', 'rain', 'volcano') and not has_emt:
                raise RuntimeError(f'[B5] Landmark {kind}-hero expected non-empty emissive bake')

            # Delete high-poly source before export and assign single baked PBR mat
            bpy.data.objects.remove(high_obj, do_unlink=True)
            low_obj.data.materials.clear()
            low_obj.data.materials.append(pbr_mat)

            ensure_lightmap_uv2(low_obj, island_margin=0.022)
            tris = _tri_count(low_obj)
            out_path = landmarks_dir / f'{kind}-hero.glb'
            _export_glb([low_obj], out_path)

            # Build and export decimated LOD1 (<= 45% of LOD0 triangles) sharing LOD0 PBR sidecar material
            lod1_obj = low_obj.copy()
            lod1_obj.data = low_obj.data.copy()
            lod1_obj.name = f'{kind}-hero-lod1'
            scene.collection.objects.link(lod1_obj)
            _enforce_tri_budget(
                lod1_obj,
                min_tris=1200,
                max_tris=int(tris * 0.42),
                target_tris=int(tris * 0.34),
            )
            ensure_lightmap_uv2(lod1_obj, island_margin=0.025)
            lod1_tris = _tri_count(lod1_obj)
            lod1_path = landmarks_dir / 'lod1' / f'{kind}-hero-lod1.glb'
            _export_glb([lod1_obj], lod1_path)

            results.append((kind, tris, sx, sy, sz, out_path.stat().st_size))
            print(
                f'[B5] {kind}-hero.glb: lod0={tris} tris ({out_path.stat().st_size}B), '
                f'lod1={lod1_tris} tris ({lod1_path.stat().st_size}B), '
                f'footprint=({sx:.2f}m x {sy:.2f}m x {sz:.2f}m), emissive={has_emt}'
            )
    return results


# ---------------------------------------------------------------------------
# Sculpted SAR Survivor (crew-survivor.glb)
# ---------------------------------------------------------------------------

def _build_survivor_body(b, mats):
    """Build SAR survivor static body standing at z=0, height=1.68m, facing +Y (glTF -Z).

    Material indices:
      0=uniform, 1=vest, 2=tape, 3=boots/graphite, 4=harness/belt, 5=alloy,
      6=skin, 7=hair, 8=lip, 9=headgear, 10=visor, 11=glove, 12=flare_body, 13=flare_glow
    """
    # Legs, knee pads, boots (toes pointing +Y forward)
    for side in (-1.0, 1.0):
        x = side * 0.14
        # Sole resting flush at z=0.0..0.042, boot upper pointing +Y
        b.box((x, 0.040, 0.021), (0.185, 0.270, 0.042), mat=3, bevel=0.008)
        b.sphere((x, 0.055, 0.098), (0.102, 0.175, 0.088), u_segs=8, v_segs=5, high_u=16, high_v=10, mat=3)
        # Calf & knee pad & thigh
        b.cyl((x, -0.012, 0.14), (x, 0.005, 0.44), 0.086, 0.098, segs=8, high_segs=16, mat=0, bevel=0.008)
        b.cyl((x, 0.015, 0.41), (x, 0.015, 0.49), 0.102, 0.102, segs=8, high_segs=14, mat=4)
        b.cyl((x, 0.0, 0.46), (x * 0.92, 0.0, 0.84), 0.104, 0.122, segs=8, high_segs=16, mat=0)
        # Leg harness loop
        b.cyl((x * 0.95, 0.0, 0.71), (x * 0.95, 0.0, 0.76), 0.124, 0.124, segs=8, high_segs=16, mat=4)

    # Torso uniform, high-vis safety vest, reflective waist band, belt
    b.cyl((0, 0.0, 0.80), (0, 0.0, 1.28), 0.205, 0.255, segs=10, high_segs=20, mat=0, bevel=0.012)
    b.cyl((0, 0.005, 0.86), (0, 0.005, 1.25), 0.222, 0.264, segs=10, high_segs=20, mat=1, bevel=0.012)
    b.cyl((0, 0.005, 0.95), (0, 0.005, 1.01), 0.244, 0.244, segs=10, high_segs=18, mat=2)
    b.cyl((0, 0.0, 0.79), (0, 0.0, 0.86), 0.215, 0.215, segs=10, high_segs=18, mat=4)

    # Diagonal chest & back harness straps + front alloy buckles (+Y front, -Y back)
    for side in (-1.0, 1.0):
        b.box((side * 0.130, 0.184, 1.13), (0.052, 0.028, 0.19), (0, side * 0.14, 0), mat=2, bevel=0.005)
        b.box((side * 0.115, -0.168, 1.125), (0.056, 0.028, 0.195), (0, side * -0.42, 0), mat=2, bevel=0.005)
        b.box((side * 0.084, 0.194, 1.07), (0.042, 0.020, 0.38), (0, side * -0.52, 0), mat=4)
        b.box((side * 0.084, -0.175, 1.07), (0.042, 0.020, 0.38), (0, side * 0.52, 0), mat=4)
    b.box((0.0, 0.204, 1.06), (0.058, 0.026, 0.066), mat=5, bevel=0.005)
    b.box((0.0, 0.184, 0.83), (0.068, 0.028, 0.056), mat=5, bevel=0.005)

    # Back-mounted rescue radio pack (-Y back) + whip antenna (below helmet crown) + front shoulder mic
    b.box((-0.075, -0.195, 1.06), (0.135, 0.078, 0.22), (-0.06, 0, 0), mat=3, bevel=0.008)
    b.box((-0.075, -0.236, 1.08), (0.095, 0.014, 0.055), (-0.06, 0, 0), mat=2)
    b.cyl((-0.145, -0.220, 1.15), (-0.172, -0.245, 1.54), 0.010, 0.005, segs=6, high_segs=10, mat=3)
    b.sphere((-0.172, -0.245, 1.55), (0.013, 0.013, 0.013), u_segs=6, v_segs=4, high_u=10, high_v=6, mat=13)
    b.box((-0.155, 0.176, 1.19), (0.046, 0.026, 0.068), (0, -0.18, -0.25), mat=3, bevel=0.005)

    # Collar, neck, sculpted head (jaw, nose, brow, ears, hair nape) calibrated to 1.80m human height
    b.cyl((0, 0, 1.26), (0, 0, 1.37), 0.145, 0.112, segs=10, high_segs=18, mat=0)
    b.cyl((0, 0, 1.34), (0, 0, 1.46), 0.084, 0.079, segs=8, high_segs=14, mat=6)
    b.sphere((0, 0.010, 1.585), (0.128, 0.136, 0.152), u_segs=12, v_segs=7, high_u=24, high_v=14, mat=6)
    # Jawline taper, nose bridge (+Y), lips, hair nape (-Y), ears
    b.sphere((0, 0.032, 1.505), (0.094, 0.106, 0.074), u_segs=10, v_segs=5, high_u=18, high_v=10, mat=6)
    b.sphere((0, 0.144, 1.588), (0.022, 0.026, 0.045), u_segs=8, v_segs=5, high_u=14, high_v=8, mat=6)
    b.sphere((0, 0.134, 1.528), (0.036, 0.010, 0.009), u_segs=8, v_segs=4, high_u=12, high_v=6, mat=8)
    b.sphere((0, -0.048, 1.638), (0.132, 0.088, 0.120), u_segs=10, v_segs=5, high_u=18, high_v=10, mat=7)
    for side in (-1.0, 1.0):
        b.sphere((side * 0.130, 0.006, 1.575), (0.022, 0.024, 0.038), u_segs=6, v_segs=4, high_u=10, high_v=6, mat=6)
        b.box((side * 0.054, 0.128, 1.640), (0.056, 0.016, 0.014), mat=7)

    # SAR safety helmet (max_z cleanly at 1.800m!) + wraparound visor (+Y front) + temple hinges
    b.cyl((0, 0, 1.662), (0, 0, 1.718), 0.156, 0.144, segs=12, high_segs=24, mat=9)
    b.dome((0, -0.004, 1.706), 0.150, 0.094, u_segs=12, v_segs=5, high_u=24, high_v=10, mat=9)
    # Helmet front peak brim & wraparound visor
    b.sphere((0, 0.070, 1.692), (0.162, 0.116, 0.018), u_segs=12, v_segs=4, high_u=20, high_v=6, mat=9)
    b.cyl((0, 0.018, 1.628), (0, 0.016, 1.684), 0.146, 0.150, segs=12, high_segs=22, mat=10)
    b.box((0, 0.144, 1.724), (0.062, 0.020, 0.034), mat=2)
    for side in (-1.0, 1.0):
        b.sphere((side * 0.148, 0.022, 1.676), (0.018, 0.024, 0.024), u_segs=6, v_segs=4, high_u=10, high_v=6, mat=5)

    # Left resting arm & gloved hand (-X side)
    b.cyl((-0.245, 0.0, 1.21), (-0.295, 0.005, 1.00), 0.070, 0.058, segs=8, high_segs=14, mat=0)
    b.cyl((-0.295, 0.005, 1.00), (-0.312, 0.068, 0.83), 0.056, 0.048, segs=8, high_segs=14, mat=0)
    b.sphere((-0.305, 0.085, 0.80), (0.056, 0.062, 0.072), u_segs=8, v_segs=5, high_u=14, high_v=8, mat=11)


def _build_survivor_arm(b, mats):
    """Build articulated signal arm + gripped rescue flare around shoulder origin (0, 0, 0).

    Note: Object placed at Blender (0.244, 0.0, 1.22) -> glTF (0.244, 1.22, 0.0).
    Reaches local z ~ 0.75m (world z ~ 1.97m > 1.80m helmet clearance).
    """
    # Shoulder joint sphere & raised upper sleeve
    b.sphere((0.0, 0.0, 0.0), (0.074, 0.068, 0.068), u_segs=8, v_segs=5, high_u=14, high_v=8, mat=0)
    b.cyl((0.0, 0.0, 0.0), (0.122, 0.0, 0.235), 0.070, 0.056, segs=8, high_segs=16, mat=0)
    b.cyl((0.086, 0.0, 0.160), (0.120, 0.0, 0.222), 0.066, 0.062, segs=8, high_segs=16, mat=1)
    # Raised forearm & reflective wrist band
    b.cyl((0.122, 0.0, 0.235), (0.198, 0.010, 0.485), 0.056, 0.045, segs=8, high_segs=16, mat=0)
    b.cyl((0.178, 0.007, 0.420), (0.192, 0.009, 0.465), 0.050, 0.048, segs=8, high_segs=16, mat=2)
    # Gloved fist & thumb gripping flare
    b.sphere((0.208, 0.012, 0.535), (0.062, 0.046, 0.088), u_segs=8, v_segs=5, high_u=14, high_v=8, mat=11)
    b.sphere((0.158, 0.012, 0.528), (0.028, 0.032, 0.044), u_segs=6, v_segs=4, high_u=10, high_v=6, mat=11)
    # Cylindrical rescue flare stick & glowing ember cap (local z up to ~0.75m -> world 1.97m)
    b.cyl((0.200, 0.014, 0.495), (0.244, 0.014, 0.695), 0.021, 0.023, segs=8, high_segs=14, mat=12)
    b.cyl((0.196, 0.014, 0.485), (0.204, 0.014, 0.518), 0.025, 0.025, segs=8, high_segs=14, mat=3)
    b.sphere((0.248, 0.014, 0.705), (0.034, 0.034, 0.044), u_segs=8, v_segs=5, high_u=14, high_v=8, mat=13)


def bake_survivor_glb(out_dir, samples=32):
    scene = bpy.context.scene
    _clear_scene(scene)
    _setup_cycles(scene, samples=samples)

    src_mats = [
        _make_source_material('SurvUniform', (0.15, 0.22, 0.30), roughness=0.76, ao_distance=0.30, ao_only_local=True),
        _make_source_material('SurvVest', (0.94, 0.66, 0.16), roughness=0.58, ao_distance=0.30, ao_only_local=True),
        _make_source_material('SurvTape', (0.88, 0.92, 0.72), roughness=0.30, metallic=0.15, ao_distance=0.30, ao_only_local=True),
        _make_source_material('SurvGraphite', (0.11, 0.14, 0.17), roughness=0.52, metallic=0.25, ao_distance=0.30, ao_only_local=True),
        _make_source_material('SurvHarness', (0.14, 0.20, 0.25), roughness=0.68, ao_distance=0.30, ao_only_local=True),
        _make_source_material('SurvAlloy', (0.68, 0.74, 0.78), roughness=0.26, metallic=0.90, ao_distance=0.30, ao_only_local=True),
        _make_source_material('SurvSkin', (0.58, 0.36, 0.25), roughness=0.62, ao_distance=0.22, ao_only_local=True),
        _make_source_material('SurvHair', (0.16, 0.12, 0.11), roughness=0.80, ao_distance=0.22, ao_only_local=True),
        _make_source_material('SurvLip', (0.44, 0.22, 0.18), roughness=0.56, ao_distance=0.22, ao_only_local=True),
        _make_source_material('SurvHelmet', (0.20, 0.31, 0.40), roughness=0.34, metallic=0.10, ao_distance=0.28, ao_only_local=True),
        _make_source_material('SurvVisor', (0.08, 0.18, 0.25), roughness=0.12, metallic=0.35, ao_distance=0.25, ao_only_local=True),
        _make_source_material('SurvGlove', (0.24, 0.22, 0.19), roughness=0.72, ao_distance=0.22, ao_only_local=True),
        _make_source_material('SurvFlareBody', (0.78, 0.20, 0.14), roughness=0.42, ao_distance=0.20, ao_only_local=True),
        _make_source_material('SurvFlareGlow', (1.0, 0.62, 0.24), roughness=0.18, emission=(1.0, 0.56, 0.20), emission_strength=1.0, ao_distance=0.20, ao_only_local=True),
    ]

    # Build high & low meshes for body and arm
    b_high_body = DualBuilder(high_mode=True)
    _build_survivor_body(b_high_body, src_mats)
    high_body = b_high_body.to_mesh_object('high-body', src_mats)

    b_low_body = DualBuilder(high_mode=False)
    _build_survivor_body(b_low_body, src_mats)
    low_body = b_low_body.to_mesh_object('survivor-body', src_mats, target_tris=1020, min_tris=920, max_tris=1120)

    b_high_arm = DualBuilder(high_mode=True)
    _build_survivor_arm(b_high_arm, src_mats)
    high_arm = b_high_arm.to_mesh_object('high-arm', src_mats)

    b_low_arm = DualBuilder(high_mode=False)
    _build_survivor_arm(b_low_arm, src_mats)
    low_arm = b_low_arm.to_mesh_object('survivor-arm', src_mats, target_tris=380, min_tris=320, max_tris=440)

    # Exact shoulder pivot in Blender Z-up before Y-up export -> (0.244, 1.22, 0.0) in Three.js
    shoulder_loc = (0.244, 0.0, 1.22)
    high_arm.location = shoulder_loc
    low_arm.location = shoulder_loc

    # Pack non-overlapping UVs side-by-side into one shared 512x512 atlas
    _unwrap_object_uv(low_body, island_margin=0.025, uv_scale=(0.70, 0.96), uv_offset=(0.02, 0.02))
    _unwrap_object_uv(low_arm, island_margin=0.025, uv_scale=(0.23, 0.96), uv_offset=(0.75, 0.02))

    with tempfile.TemporaryDirectory(prefix='nc_survivor_') as tmp_dir:
        imgs = _create_bake_target_images('survivor')
        _bake_pair_into_images(
            scene, [high_body], low_body, src_mats, imgs,
            cage_extrusion=0.022, max_ray_dist=0.08, use_clear=True,
        )
        _bake_pair_into_images(
            scene, [high_arm], low_arm, src_mats, imgs,
            cage_extrusion=0.022, max_ray_dist=0.08, use_clear=False,
        )
        pbr_mat = _finalize_baked_images_and_material('crew_survivor', imgs, tmp_dir)

        bpy.data.objects.remove(high_body, do_unlink=True)
        bpy.data.objects.remove(high_arm, do_unlink=True)

        for obj in (low_body, low_arm):
            obj.data.materials.clear()
            obj.data.materials.append(pbr_mat)
            ensure_lightmap_uv2(obj, island_margin=0.025)

        root = bpy.data.objects.new('survivor-root', None)
        scene.collection.objects.link(root)
        low_body.parent = root
        low_body.matrix_parent_inverse = Matrix.Identity(4)
        low_arm.parent = root
        low_arm.matrix_parent_inverse = Matrix.Identity(4)

        out_path = Path(out_dir) / 'atlas' / 'crew-survivor.glb'
        _export_glb([root, low_body, low_arm], out_path)

        body_tris = _tri_count(low_body)
        arm_tris = _tri_count(low_arm)
        print(
            f'[B5] crew-survivor.glb: {body_tris + arm_tris} tris '
            f'(body={body_tris}, arm={arm_tris}), {out_path.stat().st_size} bytes'
        )
    return out_path


def parse_args():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
    default_out = Path(__file__).resolve().parents[2] / 'public'
    parser = argparse.ArgumentParser(description='Bake Slice B5 hero biome landmarks and sculpted SAR survivor.')
    parser.add_argument('--out-dir', type=Path, default=default_out, help='Output root directory (writes <out-dir>/atlas/**/*.glb)')
    parser.add_argument('--samples', type=int, default=32, help='Cycles OptiX bake samples')
    parser.add_argument('--seed', type=int, default=105, help='Deterministic build seed')
    parser.add_argument('--only', choices=('all', 'landmarks', 'survivor'), default='all', help='Select subset to bake')
    return parser.parse_args(argv)


def main():
    args = parse_args()
    out_dir = args.out_dir.resolve()
    if args.only in ('all', 'landmarks'):
        bake_all_landmarks(out_dir, samples=args.samples)
    if args.only in ('all', 'survivor'):
        bake_survivor_glb(out_dir, samples=args.samples)


if __name__ == '__main__':
    main()
