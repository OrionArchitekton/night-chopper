import * as THREE from 'three';

/** A small architectural chamfer, measured in metres and cut inward from the
 * original box. Six faces, twelve bevel strips and eight corner caps cost 44
 * triangles. Its bounds remain exactly those of the collider-backed box. */
export function createArchitecturalBox(width, height, depth, requestedRadius = .06) {
  const half = [width / 2, height / 2, depth / 2];
  if (!half.every(value => Number.isFinite(value) && value > 0)) {
    throw new RangeError('Architectural box dimensions must be finite and positive');
  }
  const radius = Math.min(Math.max(Number.isFinite(requestedRadius) ? requestedRadius : .06, .0001), Math.min(...half) * .45);
  const inner = half.map(value => value - radius);
  const positions = [], normals = [];
  const a = new THREE.Vector3(), b = new THREE.Vector3(), cross = new THREE.Vector3();
  function face(points, direction) {
    const normal = new THREE.Vector3(...direction).normalize();
    a.fromArray(points[1]).sub(new THREE.Vector3(...points[0]));
    b.fromArray(points[2]).sub(new THREE.Vector3(...points[0]));
    cross.crossVectors(a, b);
    if (cross.dot(normal) < 0) points = [...points].reverse();
    for (let i = 1; i < points.length - 1; i++) {
      for (const point of [points[0], points[i], points[i + 1]]) {
        positions.push(...point); normals.push(normal.x, normal.y, normal.z);
      }
    }
  }
  for (let axis = 0; axis < 3; axis++) {
    const u = (axis + 1) % 3, v = (axis + 2) % 3;
    for (const sign of [-1, 1]) {
      const points = [[-1,-1],[1,-1],[1,1],[-1,1]].map(([su, sv]) => {
        const p = [0,0,0]; p[axis] = sign * half[axis]; p[u] = su * inner[u]; p[v] = sv * inner[v]; return p;
      });
      const n = [0,0,0]; n[axis] = sign; face(points, n);
    }
  }
  for (let free = 0; free < 3; free++) {
    const u = (free + 1) % 3, v = (free + 2) % 3;
    for (const su of [-1,1]) for (const sv of [-1,1]) {
      const points = [[-1,0],[-1,1],[1,1],[1,0]].map(([along, side]) => {
        const p = [0,0,0]; p[free] = along * inner[free];
        p[u] = su * (side ? inner[u] : half[u]);
        p[v] = sv * (side ? half[v] : inner[v]); return p;
      });
      const n = [0,0,0]; n[u] = su; n[v] = sv; face(points, n);
    }
  }
  for (const sx of [-1,1]) for (const sy of [-1,1]) for (const sz of [-1,1]) {
    const signs = [sx,sy,sz];
    face([0,1,2].map(axis => signs.map((sign,k) => sign * (k === axis ? half[k] : inner[k]))), signs);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.computeBoundingBox(); geometry.computeBoundingSphere();
  geometry.userData.architecturalEdges = { radius, triangles: 44, boundsPreserved: true };
  return geometry;
}
