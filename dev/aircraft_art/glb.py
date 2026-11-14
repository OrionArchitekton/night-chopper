"""Write compact, material-batched aircraft meshes in glTF's right-handed Y-up space."""
from collections import defaultdict
import json
import math
import struct


def face_normal(a, b, c):
    x, y, z = (b[i] - a[i] for i in range(3))
    u, v, w = (c[i] - a[i] for i in range(3))
    cross = (y*w - z*v, z*u - x*w, x*v - y*u)
    length = math.hypot(*cross)
    if length < 1e-10:
        raise ValueError(f'Degenerate aircraft face: {a} {b} {c}')
    return tuple(component / length for component in cross)


class Batch:
    """Faces for one fixed assembly or animated pivot, grouped by material index."""
    def __init__(self):
        self.faces = defaultdict(list)

    def triangle(self, material, a, b, c, normals=None):
        if normals is None:
            normals = (face_normal(a, b, c),) * 3
        self.faces[material].extend(tuple(p) + tuple(n) for p, n in zip((a, b, c), normals))

    def quad(self, material, a, b, c, d):
        self.triangle(material, a, b, c)
        self.triangle(material, a, c, d)


def _chunk(data, kind, padding):
    data += padding * (-len(data) % 4)
    return struct.pack('<I4s', len(data), kind) + data


def write_glb(path, root_name, materials, parts):
    binary = bytearray()
    views, accessors, meshes = [], [], []
    nodes = [dict(name=root_name, children=[])]

    def accessor(rows, scalar_format, kind, component, target, bounds=False):
        binary.extend(b'\0' * (-len(binary) % 4))
        offset = len(binary)
        encoder = struct.Struct('<' + scalar_format * len(rows[0]))
        for row in rows:
            binary.extend(encoder.pack(*row))
        descriptor = dict(bufferView=len(views), componentType=component, count=len(rows), type=kind)
        if bounds:
            descriptor.update(min=list(map(min, zip(*rows))), max=list(map(max, zip(*rows))))
        accessors.append(descriptor)
        views.append(dict(buffer=0, byteOffset=offset, byteLength=len(binary)-offset, target=target))
        return len(accessors)-1

    for name, batch, transform in parts:
        if not batch.faces:
            continue
        primitives = []
        for material, corners in sorted(batch.faces.items()):
            # Pack once to float32 before deduplication so bounds match GPU vertices exactly.
            float_vertex = struct.Struct('<6f')
            rounded = [float_vertex.unpack(float_vertex.pack(*corner)) for corner in corners]
            vertices = list(dict.fromkeys(rounded))
            lookup = {vertex: i for i, vertex in enumerate(vertices)}
            positions = accessor([v[:3] for v in vertices], 'f', 'VEC3', 5126, 34962, True)
            normals = accessor([v[3:] for v in vertices], 'f', 'VEC3', 5126, 34962)
            indices = accessor([(lookup[v],) for v in rounded], 'H', 'SCALAR', 5123, 34963)
            primitives.append(dict(attributes=dict(POSITION=positions, NORMAL=normals),
                                   indices=indices, material=material))
        nodes[0]['children'].append(len(nodes))
        nodes.append(dict(name=name, mesh=len(meshes), **transform))
        meshes.append(dict(name='geometry-'+name, primitives=primitives))

    model = dict(asset=dict(version='2.0', generator='Night Chopper / aircraft art'),
                 scene=0, scenes=[dict(nodes=[0])], nodes=nodes, meshes=meshes, materials=materials,
                 accessors=accessors, bufferViews=views, buffers=[dict(byteLength=len(binary))])
    extensions = sorted({e for m in materials for e in m.get('extensions', {})})
    if extensions:
        model['extensionsUsed'] = extensions
    data = _chunk(json.dumps(model, separators=(',', ':')).encode(), b'JSON', b' ')
    data += _chunk(bytes(binary), b'BIN\0', b'\0')
    path.write_bytes(struct.pack('<4sII', b'glTF', 2, len(data)+12) + data)


def materials_for(pilot, craft):
    """GP01 palette and exporter surface metadata, in the original per-craft index order."""
    def material(color, rough, metal=0, glass=False, emission=None):
        def linear(start):
            component = int(color[start:start+2], 16) / 255
            return component/12.92 if component <= .04045 else ((component+.055)/1.055)**2.4
        rgb = [linear(i) for i in (1, 3, 5)]
        record = dict(name=color, pbrMetallicRoughness=dict(baseColorFactor=rgb+[1],
                      roughnessFactor=rough, metallicFactor=metal), doubleSided=True,
                      extras=dict(previewSurfaceKind=5 if glass else 0))
        if emission:
            record.update(emissiveFactor=rgb, extensions={
                'KHR_materials_emissive_strength': dict(emissiveStrength=emission)})
        return record

    paint = material('#e3a15e', .35, .45) if pilot.lower() == 'niko' else material('#58b9d6', .32, .48)
    common = [paint, material('#192a34', .56, .65), material('#285669', .09, .82, glass=True),
              material('#e6e3cd', .5, .18)]
    navigation = [material('#ff5c47', .3, emission=2.6), material('#63f3b5', .3, emission=2.3)]
    steel = material('#8da4ab', .24, .9)
    if craft == 'helicopter':
        return common + [steel] + navigation + [material('#ffb85f', .4, emission=1.8)]
    return common + navigation + [steel]
