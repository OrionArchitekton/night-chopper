import * as THREE from 'three';

// These are closed, lit leaf masses, not transparent cards. Their gaps and
// unequal branch lengths survive mip filtering and do not add overdraw. Each
// helper stays inside the primitive it replaces; placement/RNG belongs to the
// caller and is deliberately not consumed here.
const TAU = Math.PI * 2;
const fraction = value => value - Math.floor(value);
const hash = (a, b = 0) => fraction(Math.sin(a * 127.1 + b * 311.7 + 91.73) * 43758.5453);

function geometryFromFaces(vertices, triangles, shades, snow = false) {
  const normals = vertices.map(() => new THREE.Vector3());
  const positions = [], colors = [], outputNormals = [];
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (const [ia, ib, ic] of triangles) {
    a.fromArray(vertices[ia]); b.fromArray(vertices[ib]); c.fromArray(vertices[ic]);
    const n = b.sub(a).cross(c.sub(a));
    for (const i of [ia, ib, ic]) normals[i].add(n);
  }
  for (const n of normals) n.normalize();
  for (const triangle of triangles) for (const i of triangle) {
    positions.push(...vertices[i]); outputNormals.push(...normals[i].toArray());
    const shade = shades[i]; colors.push(shade * (snow ? .98 : .96), shade, shade * (snow ? 1 : .88));
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(outputNormals, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeBoundingBox(); geometry.computeBoundingSphere();
  return geometry;
}

export function createBroadleafCanopyGeometry() {
  const source = new THREE.IcosahedronGeometry(1, 0);
  const positions = [], normals = [], colors = [];
  // A broken upper crown, an open lower centre and short side branches replace
  // the uninterrupted oval. Fourteen 20-face clusters cost 280 triangles.
  const clusters = [
    [0, .38, -.02, .47, .56, .44],
    [-.37, .20, .23, .49, .52, .43], [.40, .24, -.13, .46, .48, .49],
    [-.12, .22, -.48, .43, .42, .38], [.13, .16, .49, .43, .43, .37],
    [-.57, -.16, -.19, .37, .42, .39], [.57, -.17, .21, .36, .41, .38],
    [-.29, -.36, .44, .33, .39, .35], [.28, -.37, -.43, .35, .40, .34],
    [-.12, .64, .17, .34, .34, .32], [.25, .54, -.34, .31, .32, .33],
    [-.46, .32, -.39, .31, .32, .32], [.47, .22, .46, .30, .34, .30],
    [-.24, -.64, -.07, .30, .32, .31]
  ];
  const point = new THREE.Vector3(), normal = new THREE.Vector3();
  const p = source.attributes.position;
  for (let cluster = 0; cluster < clusters.length; cluster++) {
    const [cx, cy, cz, sx, sy, sz] = clusters[cluster];
    for (let i = 0; i < p.count; i++) {
      point.fromBufferAttribute(p, i);
      const taper = .88 + .12 * hash(Math.round(point.x * 11), Math.round(point.z * 17) + cluster);
      normal.set(point.x / sx, point.y / sy, point.z / sz).normalize();
      const x = cx + point.x * sx * taper;
      const y = cy + point.y * sy * taper;
      const z = cz + point.z * sz * taper;
      positions.push(x, y, z); normals.push(...normal.toArray());
      const exposure = .72 + .15 * (normal.y * .5 + .5) + .10 * hash(cluster, 2);
      colors.push(exposure * .96, exposure, exposure * .83);
    }
  }
  source.dispose();
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeBoundingBox(); geometry.computeBoundingSphere();
  geometry.userData.vegetation = { kind: 'broadleaf', triangles: 280, originalBounds: [-1, 1], alphaCards: false };
  return geometry;
}

export function createConiferCrownGeometry({ snow = false } = {}) {
  const vertices = [], triangles = [], shades = [];
  const addVertex = (p, shade) => { vertices.push(p); shades.push(shade); return vertices.length - 1; };
  for (let whorl = 0; whorl < 4; whorl++) {
    const count = 7 - whorl, y = -.31 + whorl * .19;
    const reach = .96 - whorl * .21, rotation = whorl * 2.13;
    for (let branch = 0; branch < count; branch++) {
      const angle = TAU * branch / count + rotation;
      const length = reach * (.84 + .16 * hash(branch, whorl));
      const width = length * .31, dx = Math.cos(angle), dz = Math.sin(angle);
      const center = [.035 * Math.sin(whorl * 1.3), y, -.025 * whorl];
      const at = (r, side, height) => [center[0] + dx * r - dz * side, height,
        center[2] + dz * r + dx * side];
      const shade = snow ? .94 : .72 + hash(branch + 7, whorl) * .24;
      const first = vertices.length;
      // The outer branch droops, while its narrow raised midrib catches light.
      for (const point of [at(.03, 0, y - .075), at(.07, 0, y + .17),
        at(length * .57, -width, y - .025), at(length, 0, y - .12),
        at(length * .61, width, y - .04)]) addVertex(point, shade);
      const faces = snow ? [[1, 3, 2], [1, 4, 3]]
        : [[1, 3, 2], [1, 4, 3], [0, 2, 3], [0, 3, 4], [0, 1, 2], [0, 4, 1]];
      for (const face of faces) triangles.push(face.map(i => first + i));
    }
  }
  const tip = addVertex([.025, .5, -.06], snow ? .98 : .97);
  const centre = addVertex([0, .20, -.055], snow ? .95 : .74);
  const ring = [];
  for (let i = 0; i < 8; i++) {
    const angle = TAU * i / 8;
    ring.push(addVertex([Math.cos(angle) * .17, .19 - .025 * Math.sin(angle * 3),
      Math.sin(angle) * .17 - .055], snow ? .96 : .86));
  }
  for (let i = 0; i < 8; i++) {
    triangles.push([tip, ring[(i + 1) % 8], ring[i]]);
    if (!snow) triangles.push([centre, ring[i], ring[(i + 1) % 8]]);
  }
  const geometry = geometryFromFaces(vertices, triangles, shades, snow);
  geometry.userData.vegetation = { kind: snow ? 'conifer-snow' : 'conifer',
    triangles: triangles.length, originalBounds: { radius: 1, minY: -.5, maxY: .5 }, alphaCards: false };
  return geometry;
}
