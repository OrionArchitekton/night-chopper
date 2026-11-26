import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { getMapLayout } from './map-layouts.js';
import { createTerrainSampler } from './terrain-mesh.js';
import { loadAtlasPropMesh } from './living-world-props.js';

export const MODULAR_TOWER_PROP_BY_BIOME = Object.freeze({
  citadel: 'prop-bastion-tower',
  wildfire: 'prop-lookout-tower',
  volcano: 'prop-cooling-tower',
  harbor: 'prop-fuel-manifold',
});

const TAU = Math.PI * 2;
const UP = new THREE.Vector3(0, 1, 0);

function makeRng(seed = 101) {
  let s = seed | 0;
  return () => {
    s = (s + 0x6D2B79F5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function rectOverlap(x, z, w, d, r, margin = 0) {
  return Math.abs(x - r.x) < w * 0.5 + r.w * 0.5 + margin &&
    Math.abs(z - r.z) < d * 0.5 + r.d * 0.5 + margin;
}

function roadRect(r) {
  return {
    x: r.x,
    z: r.z,
    w: r.axis === 'x' ? r.length : r.width,
    d: r.axis === 'z' ? r.length : r.width
  };
}

function segmentDistance(px, pz, x1, z1, x2, z2) {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const lenSq = dx * dx + dz * dz;
  if (lenSq < 1e-6) return Math.hypot(px - x1, pz - z1);
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (pz - z1) * dz) / lenSq));
  return Math.hypot(px - (x1 + t * dx), pz - (z1 + t * dz));
}

function shapeBuilder() {
  const parts = [];
  const mat = new THREE.Matrix4();
  const pos = new THREE.Vector3();
  const scl = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  const euler = new THREE.Euler();
  const col = new THREE.Color();

  function add(geo, colorHex, p = [0, 0, 0], s = [1, 1, 1], r = [0, 0, 0]) {
    const base = geo.clone();
    for (const attrName of Object.keys(base.attributes)) {
      if (attrName !== 'position' && attrName !== 'normal') base.deleteAttribute(attrName);
    }
    if (!base.getAttribute('normal')) base.computeVertexNormals();
    const g = base.index ? base : mergeVertices(base, 1e-4);
    if (g !== base) base.dispose();
    mat.compose(pos.fromArray(p), quat.setFromEuler(euler.set(...r)), scl.fromArray(s));
    g.applyMatrix4(mat);
    const count = g.getAttribute('position').count;
    const colors = new Float32Array(count * 3);
    col.set(colorHex);
    for (let i = 0; i < count; i++) col.toArray(colors, i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    parts.push(g);
    if (geo !== g && geo !== base) geo.dispose();
  }

  function box(color, p, s, r = [0, 0, 0]) {
    add(new THREE.BoxGeometry(1, 1, 1), color, p, s, r);
  }

  function cyl(color, p, [rt, rb, h, sides = 12], r = [0, 0, 0]) {
    add(new THREE.CylinderGeometry(rt, rb, h, Math.max(10, sides)), color, p, [1, 1, 1], r);
  }

  function cone(color, p, [rad, h, sides = 12], r = [0, 0, 0]) {
    add(new THREE.ConeGeometry(rad, h, Math.max(10, sides)), color, p, [1, 1, 1], r);
  }

  function sphere(color, p, s, r = [0, 0, 0], segs = [12, 8]) {
    add(new THREE.SphereGeometry(1, Math.max(10, segs[0]), Math.max(6, segs[1])), color, p, s, r);
  }

  function beam(color, a, b, radius, sides = 8) {
    const va = new THREE.Vector3(...a);
    const vb = new THREE.Vector3(...b);
    const delta = vb.clone().sub(va);
    const len = delta.length();
    if (len < 1e-4) return;
    const g = new THREE.CylinderGeometry(radius, radius, len, Math.max(8, sides));
    const q = new THREE.Quaternion().setFromUnitVectors(UP, delta.normalize());
    const mid = va.add(vb).multiplyScalar(0.5);
    g.deleteAttribute('uv');
    g.applyQuaternion(q);
    g.translate(mid.x, mid.y, mid.z);
    const count = g.getAttribute('position').count;
    const colors = new Float32Array(count * 3);
    col.set(color);
    for (let i = 0; i < count; i++) col.toArray(colors, i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    parts.push(g);
  }

  function finish() {
    const merged = mergeGeometries(parts);
    for (const p of parts) p.dispose();
    merged.computeBoundingBox();
    merged.computeBoundingSphere();
    return merged;
  }

  return { add, box, cyl, cone, sphere, beam, finish };
}

function buildHvacHousingGeometry() {
  const b = shapeBuilder();
  b.box('#43545e', [0, 0.16, 0], [1.28, 0.32, 1.28]);
  b.box('#5f7380', [0, 0.34, 0], [1.18, 0.08, 1.18]);
  b.cyl('#313e47', [0, 0.42, 0], [0.54, 0.56, 0.18, 12]);
  b.cyl('#1a2329', [0, 0.43, 0], [0.46, 0.46, 0.16, 12]);
  for (const side of [-1, 1]) {
    b.box('#788d99', [side * 0.54, 0.20, 0], [0.06, 0.18, 0.92]);
    b.box('#788d99', [0, 0.20, side * 0.54], [0.92, 0.18, 0.06]);
  }
  return b.finish();
}

function buildHvacBladeGeometry() {
  const b = shapeBuilder();
  b.cyl('#b5c4cc', [0, 0, 0], [0.11, 0.11, 0.10, 8]);
  for (let i = 0; i < 4; i++) {
    const a = (i * TAU) / 4;
    b.box('#9ab0ba', [Math.cos(a) * 0.23, 0.01, Math.sin(a) * 0.23], [0.32, 0.025, 0.11], [0.22, -a, 0]);
  }
  return b.finish();
}

function buildWaterTowerGeometry() {
  const b = shapeBuilder();
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      b.beam('#3a4852', [sx * 0.62, 0, sz * 0.62], [sx * 0.44, 1.15, sz * 0.44], 0.055);
    }
    b.beam('#495965', [sx * 0.58, 0.25, -0.58], [sx * 0.48, 0.95, 0.48], 0.03);
    b.beam('#495965', [sx * 0.58, 0.25, 0.58], [sx * 0.48, 0.95, -0.48], 0.03);
  }
  b.box('#4e5d66', [0, 1.16, 0], [1.24, 0.10, 1.24]);
  b.cyl('#7d5e48', [0, 1.76, 0], [0.58, 0.62, 1.12, 12]);
  for (const y of [1.34, 1.72, 2.12]) {
    b.cyl('#2a353d', [0, y, 0], [0.63, 0.63, 0.05, 12]);
  }
  b.cone('#57656e', [0, 2.54, 0], [0.68, 0.48, 12]);
  return b.finish();
}

function buildRadioMastGeometry() {
  const b = shapeBuilder();
  b.box('#3e4e59', [0, 0.14, 0], [0.58, 0.28, 0.58]);
  b.cyl('#788b94', [0, 1.35, 0], [0.04, 0.11, 2.35, 6]);
  b.box('#90a4ae', [0, 1.65, 0], [0.95, 0.06, 0.06]);
  for (const side of [-1, 1]) {
    b.cyl('#dce6ea', [side * 0.42, 1.65, 0.12], [0.22, 0.16, 0.14, 10], [Math.PI / 2, 0, 0]);
    b.box('#485b66', [side * 0.42, 1.65, -0.02], [0.14, 0.14, 0.14]);
  }
  b.box('#90a4ae', [0, 2.15, 0], [0.52, 0.05, 0.05]);
  b.sphere('#ff6852', [0, 2.58, 0], [0.09, 0.09, 0.09]);
  return b.finish();
}

function buildPadStrobeGeometry() {
  const b = shapeBuilder();
  b.cyl('#26343d', [0, 0.06, 0], [0.22, 0.27, 0.12, 8]);
  b.box('#465863', [0, 0.13, 0], [0.28, 0.05, 0.28]);
  b.sphere('#ffffff', [0, 0.19, 0], [0.11, 0.09, 0.11]);
  return b.finish();
}

function buildTeuContainerGeometry() {
  const b = shapeBuilder();
  b.box('#ffffff', [0, 0.55, 0], [1.0, 1.0, 1.0]);
  b.box('#273540', [0, 0.04, 0], [1.02, 0.08, 1.02]);
  b.box('#d8e2e6', [0, 1.04, 0], [1.02, 0.06, 1.02]);
  for (let i = -3; i <= 3; i++) {
    b.box('#cbd6db', [i * 0.13, 0.55, 0], [0.035, 0.88, 1.025]);
  }
  for (const sx of [-1, 1]) {
    b.box('#344552', [sx * 0.49, 0.55, 0.505], [0.04, 0.92, 0.03]);
  }
  return b.finish();
}

function buildQuayBollardGeometry() {
  const b = shapeBuilder();
  b.box('#46545c', [0, 0.08, 0], [0.74, 0.16, 0.44]);
  for (const side of [-0.18, 0.18]) {
    b.cyl('#242d34', [side, 0.34, 0], [0.11, 0.13, 0.44, 8]);
    b.cyl('#39464f', [side, 0.56, 0], [0.16, 0.12, 0.09, 8]);
  }
  return b.finish();
}

function buildDockFloodPoleGeometry() {
  const b = shapeBuilder();
  b.cyl('#34424d', [0, 0.25, 0], [0.22, 0.28, 0.5, 8]);
  b.cyl('#6e818c', [0, 3.2, 0], [0.08, 0.14, 5.6, 8]);
  b.box('#899da8', [0, 5.95, 0], [1.35, 0.12, 0.14]);
  for (const sx of [-0.45, 0, 0.45]) {
    b.box('#2c3a44', [sx, 5.88, 0.16], [0.30, 0.18, 0.26], [0.35, 0, 0]);
    b.box('#ffe09e', [sx, 5.82, 0.24], [0.24, 0.10, 0.06], [0.35, 0, 0]);
  }
  return b.finish();
}

function buildNeonFrameGeometry() {
  const b = shapeBuilder();
  for (const sx of [-1.2, 1.2]) {
    b.beam('#374752', [sx, 0, 0], [sx, 1.45, 0], 0.055);
    b.beam('#374752', [sx, 0.15, -0.45], [sx, 1.15, 0], 0.04);
  }
  b.box('#27333c', [0, 0.92, 0], [2.65, 0.92, 0.08]);
  return b.finish();
}

function buildNeonGlowGeometry() {
  const b = shapeBuilder();
  b.box('#ffffff', [0, 1.35, 0.06], [2.45, 0.09, 0.06]);
  b.box('#ffffff', [0, 0.50, 0.06], [2.45, 0.09, 0.06]);
  for (const sx of [-1.2, 1.2]) b.box('#ffffff', [sx, 0.92, 0.06], [0.09, 0.92, 0.06]);
  b.box('#ffffff', [0, 0.92, 0.06], [1.75, 0.16, 0.06]);
  return b.finish();
}

function buildSkybridgeDuctGeometry() {
  const b = shapeBuilder();
  b.cyl('#667b87', [0, 0.42, 0], [0.34, 0.34, 4.6, 10], [0, 0, Math.PI / 2]);
  for (const x of [-1.9, -0.6, 0.6, 1.9]) {
    b.cyl('#394a56', [x, 0.42, 0], [0.40, 0.40, 0.10, 10], [0, 0, Math.PI / 2]);
    b.box('#4b5d69', [x, 0.21, 0], [0.14, 0.42, 0.62]);
  }
  return b.finish();
}

function buildTetrapodGeometry() {
  const b = shapeBuilder();
  // Four concrete legs radiating along tetrahedral directions
  const dirs = [
    [0, 1, 0],
    [0.943, -0.333, 0],
    [-0.471, -0.333, 0.816],
    [-0.471, -0.333, -0.816]
  ];
  for (const d of dirs) {
    const end = [d[0] * 0.95, d[1] * 0.95 + 0.42, d[2] * 0.95];
    b.beam('#7f8f92', [0, 0.42, 0], end, 0.24, 7);
    b.sphere('#93a2a3', end, [0.23, 0.23, 0.23], [0, 0, 0], [7, 5]);
  }
  b.sphere('#6e7e82', [0, 0.42, 0], [0.34, 0.34, 0.34], [0, 0, 0], [8, 5]);
  return b.finish();
}

function buildAviationBeaconGeometry() {
  const b = shapeBuilder();
  b.box('#44525a', [0, 0.2, 0], [0.95, 0.4, 0.95]);
  for (let i = 0; i < 4; i++) {
    const col = i % 2 === 0 ? '#d95344' : '#e8ece9';
    b.cyl(col, [0, 0.8 + i * 0.85, 0], [0.18 - i * 0.025, 0.22 - i * 0.025, 0.85, 6]);
  }
  b.box('#35424a', [0, 3.85, 0], [0.55, 0.08, 0.55]);
  b.sphere('#ff4b3e', [0, 4.08, 0], [0.19, 0.22, 0.19]);
  return b.finish();
}

function buildOreHopperGeometry() {
  const b = shapeBuilder();
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      b.beam('#49423e', [sx * 1.15, 0, sz * 1.15], [sx * 0.95, 2.25, sz * 0.95], 0.11);
    }
    b.beam('#5e544e', [sx * 1.05, 1.1, -1.05], [sx * 1.05, 1.1, 1.05], 0.06);
  }
  b.cyl('#a46a47', [0, 2.55, 0], [1.45, 0.52, 1.35, 4], [0, Math.PI / 4, 0]);
  b.box('#784c35', [0, 3.28, 0], [2.25, 0.22, 2.25]);
  b.cyl('#3d3735', [0, 1.65, 0], [0.38, 0.32, 0.55, 6]);
  return b.finish();
}

function buildPipeRackGeometry() {
  const b = shapeBuilder();
  for (const x of [-1.8, 0, 1.8]) {
    b.box('#4e5960', [x, 0.85, -0.65], [0.14, 1.7, 0.14]);
    b.box('#4e5960', [x, 0.85, 0.65], [0.14, 1.7, 0.14]);
    b.box('#6b777f', [x, 1.55, 0], [0.16, 0.14, 1.48]);
  }
  for (const [z, c] of [[-0.42, '#b67449'], [0, '#72848c'], [0.42, '#997a5b']]) {
    b.cyl(c, [0, 1.76, z], [0.13, 0.13, 4.4, 8], [0, 0, Math.PI / 2]);
  }
  return b.finish();
}

function buildScreeGeometry() {
  const b = shapeBuilder();
  b.sphere('#8d583e', [0, 0.35, 0], [0.95, 0.62, 0.78], [0.2, 0.4, 0.1], [5, 4]);
  b.sphere('#a96e4d', [0.65, 0.22, 0.38], [0.56, 0.38, 0.52], [-0.1, 1.1, 0.2], [5, 4]);
  b.sphere('#6d4534', [-0.58, 0.26, -0.32], [0.62, 0.44, 0.55], [0.3, -0.6, 0], [5, 4]);
  return b.finish();
}

function buildSnowSensorDomeGeometry() {
  const b = shapeBuilder();
  b.cyl('#395160', [0, 0.45, 0], [0.95, 1.05, 0.90, 10]);
  b.cyl('#688392', [0, 0.95, 0], [1.02, 1.02, 0.12, 10]);
  b.sphere('#dcecf2', [0, 1.12, 0], [0.88, 0.72, 0.88], [0, 0, 0], [10, 6]);
  b.sphere('#eef7fa', [0, 1.46, 0], [0.76, 0.42, 0.76], [0, 0, 0], [10, 5]);
  b.cyl('#8ab8c9', [0, 2.08, 0], [0.04, 0.06, 0.65, 6]);
  return b.finish();
}

function buildSnowTrestleBracketGeometry() {
  const b = shapeBuilder();
  b.box('#455b68', [0, 0.15, 0], [0.78, 0.3, 0.78]);
  b.beam('#5e7987', [-0.25, 0.25, 0], [0.18, 3.2, 0], 0.12);
  b.beam('#7995a4', [0.25, 0.25, 0], [0.18, 3.2, 0], 0.09);
  b.beam('#b9d3dc', [-0.15, 1.75, 0], [0.22, 2.45, 0], 0.07);
  return b.finish();
}

function buildBannerClothGeometry() {
  const geo = new THREE.PlaneGeometry(0.95, 2.45, 2, 6);
  geo.translate(0, -1.225, 0);
  // Taper lower pennant swallowtail slightly
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const t = Math.min(1, Math.max(0, -y / 2.45));
    const x = pos.getX(i);
    pos.setX(i, x * (1 - t * 0.32));
  }
  geo.computeVertexNormals();
  return geo;
}

function buildTerracottaCupolaGeometry() {
  const b = shapeBuilder();
  b.cyl('#cbbba0', [0, 0.42, 0], [0.92, 0.98, 0.84, 8]);
  b.cyl('#b5a387', [0, 0.88, 0], [1.04, 1.04, 0.12, 8]);
  b.sphere('#b86042', [0, 0.96, 0], [0.88, 0.82, 0.88], [0, 0, 0], [8, 5]);
  b.cyl('#6e8c7f', [0, 1.88, 0], [0.06, 0.16, 0.38, 6]);
  return b.finish();
}

function buildMarketAwningGeometry() {
  const b = shapeBuilder();
  for (const sx of [-1.25, 1.25]) {
    for (const sz of [-0.85, 0.85]) {
      b.cyl('#6b543f', [sx, 0.95, sz], [0.055, 0.065, 1.9, 6]);
    }
  }
  b.box('#d87846', [0, 2.02, -0.25], [2.85, 0.08, 1.15], [0.28, 0, 0]);
  b.box('#efe2c2', [0, 2.02, 0.25], [2.85, 0.08, 1.15], [-0.28, 0, 0]);
  b.box('#558478', [0, 2.18, 0], [2.90, 0.10, 0.24]);
  return b.finish();
}

function buildSubmergedCarGeometry() {
  const b = shapeBuilder();
  b.box('#566f7a', [0, 0.24, 0], [1.28, 0.46, 2.65], [0.16, 0.12, -0.18]);
  b.box('#284654', [0, 0.56, -0.14], [1.08, 0.34, 1.28], [0.16, 0.12, -0.18]);
  return b.finish();
}

function buildSpillwayBaffleGeometry() {
  const b = shapeBuilder();
  b.box('#5b6c6a', [0, 0.22, 0], [1.35, 0.44, 1.15]);
  b.cyl('#768884', [0, 0.64, -0.15], [0.38, 0.62, 0.55, 4], [0, Math.PI / 4, 0]);
  b.box('#445354', [0, 0.55, 0.32], [1.05, 0.36, 0.28]);
  return b.finish();
}

function buildLookoutBracingGeometry() {
  const b = shapeBuilder();
  for (const sx of [-1, 1]) {
    b.beam('#56656c', [sx * 2.5, 0, -2.5], [sx * 2.5, 3.2, 2.5], 0.09);
    b.beam('#56656c', [sx * 2.5, 0, 2.5], [sx * 2.5, 3.2, -2.5], 0.09);
  }
  for (const sz of [-1, 1]) {
    b.beam('#67777e', [-2.5, 0, sz * 2.5], [2.5, 3.2, sz * 2.5], 0.09);
    b.beam('#67777e', [2.5, 0, sz * 2.5], [-2.5, 3.2, sz * 2.5], 0.09);
  }
  return b.finish();
}

function buildCharredLogGeometry() {
  const b = shapeBuilder();
  b.cyl('#241f1e', [0, 0.20, 0], [0.22, 0.28, 3.2, 7], [0, 0, Math.PI / 2]);
  b.cyl('#382b26', [0.8, 0.32, 0.24], [0.12, 0.17, 1.1, 6], [0.2, 0.4, Math.PI / 2 - 0.3]);
  b.box('#ff7228', [-0.2, 0.38, 0.04], [1.65, 0.07, 0.11]);
  b.box('#ffb854', [0.1, 0.40, -0.05], [0.85, 0.05, 0.07]);
  return b.finish();
}

function buildGeodesicDomeGeometry() {
  const b = shapeBuilder();
  b.cyl('#3b515e', [0, 0.35, 0], [1.55, 1.65, 0.70, 12]);
  b.add(new THREE.IcosahedronGeometry(1.42, 1), '#cfe6ee', [0, 1.12, 0], [1, 0.85, 1]);
  b.cyl('#2c3d48', [0, 2.15, 0], [0.28, 0.34, 0.32, 8]);
  return b.finish();
}

function buildRadarDishGeometry() {
  const b = shapeBuilder();
  b.cyl('#8ea8b4', [0, 0.14, 0], [0.10, 0.14, 0.28, 8]);
  b.cyl('#e2eff5', [0, 0.36, 0.08], [0.68, 0.12, 0.24, 12], [-0.88, 0, 0]);
  b.beam('#2d3e4a', [0, 0.36, 0.08], [0, 0.62, -0.35], 0.035);
  b.sphere('#6de7ff', [0, 0.64, -0.36], [0.08, 0.08, 0.08]);
  return b.finish();
}

function buildIceShardGeometry() {
  const b = shapeBuilder();
  const specs = [
    [0, 0.95, 0, 0.36, 1.9, 0.14, 0.12, '#86e2fa'],
    [0.42, 0.65, 0.28, 0.26, 1.35, -0.25, -0.32, '#b8f0ff'],
    [-0.36, 0.58, -0.24, 0.24, 1.2, 0.32, 0.22, '#6ccbe8']
  ];
  for (const [x, y, z, r, h, rx, rz, col] of specs) {
    b.cone(col, [x, y, z], [r, h, 6], [rx, 0, rz]);
  }
  return b.finish();
}

function buildValveStackGeometry() {
  const b = shapeBuilder();
  b.box('#444e56', [0, 0.14, 0], [1.65, 0.28, 1.25]);
  for (const sx of [-0.45, 0.45]) {
    b.cyl('#6e7b84', [sx, 1.05, 0], [0.16, 0.18, 1.65, 8]);
    b.cyl('#d9683f', [sx, 1.45, 0.24], [0.22, 0.22, 0.06, 10], [Math.PI / 2, 0, 0]);
  }
  b.cyl('#7d8b94', [0, 1.15, 0], [0.14, 0.14, 1.35, 8], [0, 0, Math.PI / 2]);
  b.cyl('#b5c2c7', [0, 2.05, 0], [0.10, 0.14, 0.72, 8]);
  return b.finish();
}

function buildBasaltClusterGeometry() {
  const b = shapeBuilder();
  const cols = [
    [0, 0, 0.44, 1.9, '#393e47'],
    [0.56, 0.18, 0.38, 1.45, '#484e57'],
    [-0.52, 0.24, 0.36, 1.25, '#434852'],
    [0.24, -0.52, 0.34, 1.55, '#545358'],
    [-0.32, -0.44, 0.35, 1.05, '#353942'],
    [0.08, 0.58, 0.32, 0.92, '#5a5658']
  ];
  for (const [x, z, r, h, c] of cols) {
    b.cyl(c, [x, h * 0.5, z], [r * 0.94, r, h, 6]);
    b.cyl('#67615e', [x, h + 0.04, z], [r * 0.92, r * 0.94, 0.08, 6]);
  }
  return b.finish();
}

function attachBannerFlutter(material, uniforms) {
  const prevKey = material.customProgramCacheKey?.bind(material);
  const prevCompile = material.onBeforeCompile?.bind(material);
  material.customProgramCacheKey = () => (prevKey ? prevKey() + '|' : '') + 'nc-kitbash-banner-flutter-v1';
  material.onBeforeCompile = (shader, renderer) => {
    prevCompile?.(shader, renderer);
    if (!shader.uniforms) shader.uniforms = {};
    shader.uniforms.uTime = uniforms.uTime;
    shader.uniforms.uWindVec = uniforms.uWindVec;
    if (shader.vertexShader.includes('#include <begin_vertex>')) {
      shader.vertexShader = 'uniform float uTime;\nuniform vec2 uWindVec;\n' +
        shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
          float bHang = clamp(-transformed.y / 2.45, 0.0, 1.0);
          float bPhase = 0.0;
          #ifdef USE_INSTANCING
            bPhase = instanceMatrix[3][0] * 0.31 + instanceMatrix[3][2] * 0.23;
          #endif
          float bWind = 0.55 + length(uWindVec) * 0.22;
          float bWave = sin(uTime * 5.2 + bPhase + bHang * 4.8) * 0.16 * bWind;
          float bCurl = cos(uTime * 3.7 + bPhase * 1.4 + transformed.x * 2.5) * 0.08;
          transformed.z += (bWave + bCurl) * bHang;
          transformed.x += sin(uTime * 2.4 + bPhase) * 0.05 * bHang * bWind;
        `);
    }
  };
}

export function createRooftopKitbash(world = {}, mission = {}, options = {}) {
  const kind = mission?.mapKind ?? world?.mapKind ?? world?.group?.userData?.mapKind ?? 'harbor';
  const base = mission?.base ?? world?.base ?? { x: -68, z: 52, y: 1.5 };
  const sites = mission?.sites ?? [];
  const obstacles = world?.obstacles ?? [];
  const layout = getMapLayout(kind, base);
  const sampler = createTerrainSampler({ ...mission, mapKind: kind, base, sites }, obstacles);
  const rand = makeRng((mission?.seed ?? 47) + 8191);
  const compatOption = Boolean(options?.compatibility);

  const root = new THREE.Group();
  root.name = `rooftop-kitbash-${kind}`;

  const ownedGeometries = [];
  const ownedMaterials = [];
  const ownedInstanced = [];
  const layerRecords = [];
  const pendingStaticBatches = [];
  const uniforms = {
    uTime: { value: 0 },
    uWindVec: { value: new THREE.Vector2(0.8, 0.3) }
  };

  const regGeo = g => { ownedGeometries.push(g); return g; };
  const regMat = m => { ownedMaterials.push(m); return m; };

  const dummy = new THREE.Object3D();
  const colorObj = new THREE.Color();
  const bakeMat = new THREE.Matrix4();
  const bakePos = new THREE.Vector3();
  const bakeQuat = new THREE.Quaternion();
  const bakeEuler = new THREE.Euler();
  const bakeScale = new THREE.Vector3();

  function addLayer(name, geometry, material, items, { tier = 'medium', castShadow = true, dynamic = false } = {}) {
    if (!items.length) return null;
    if (!dynamic) {
      pendingStaticBatches.push({ name, geometry, material, items, tier, castShadow });
      return null;
    }
    const mesh = new THREE.InstancedMesh(geometry, material, items.length);
    mesh.name = name;
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    mesh.userData.tier = tier;
    mesh.frustumCulled = false;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    let hasColors = false;
    items.forEach((it, i) => {
      dummy.position.set(it.x, it.y, it.z);
      dummy.rotation.set(it.rx ?? 0, it.ry ?? 0, it.rz ?? 0);
      dummy.scale.set(it.sx ?? 1, it.sy ?? 1, it.sz ?? 1);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      if (it.color) {
        hasColors = true;
        colorObj.set(it.color);
        mesh.setColorAt(i, colorObj);
      } else {
        mesh.setColorAt(i, colorObj.set('#ffffff'));
      }
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (hasColors && mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
    ownedInstanced.push(mesh);
    root.add(mesh);
    layerRecords.push({ mesh, tier, fullCount: items.length });
    return mesh;
  }

  function flushStaticBatches() {
    const groups = new Map();
    for (const batch of pendingStaticBatches) {
      const matIdx = ownedMaterials.indexOf(batch.material);
      const groupKey = `${matIdx}:${batch.tier}:${batch.castShadow ? 1 : 0}`;
      let list = groups.get(groupKey);
      if (!list) {
        list = [];
        groups.set(groupKey, list);
      }
      list.push(batch);
    }
    for (const batches of groups.values()) {
      if (batches.length === 1) {
        const b = batches[0];
        const mesh = new THREE.InstancedMesh(b.geometry, b.material, b.items.length);
        mesh.name = b.name;
        mesh.castShadow = b.castShadow;
        mesh.receiveShadow = true;
        mesh.userData.tier = b.tier;
        let hasColors = false;
        b.items.forEach((it, i) => {
          dummy.position.set(it.x, it.y, it.z);
          dummy.rotation.set(it.rx ?? 0, it.ry ?? 0, it.rz ?? 0);
          dummy.scale.set(it.sx ?? 1, it.sy ?? 1, it.sz ?? 1);
          dummy.updateMatrix();
          mesh.setMatrixAt(i, dummy.matrix);
          if (it.color) {
            hasColors = true;
            colorObj.set(it.color);
            mesh.setColorAt(i, colorObj);
          } else {
            mesh.setColorAt(i, colorObj.set('#ffffff'));
          }
        });
        mesh.instanceMatrix.needsUpdate = true;
        if (hasColors && mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
        mesh.computeBoundingSphere();
        ownedInstanced.push(mesh);
        root.add(mesh);
        layerRecords.push({ mesh, tier: b.tier, fullCount: b.items.length });
        continue;
      }

      const bakedParts = [];
      const instanceEndVerts = [];
      let totalVerts = 0;
      const first = batches[0];
      for (const b of batches) {
        const rawClone = b.geometry.clone();
        for (const attrName of Object.keys(rawClone.attributes)) {
          if (attrName !== 'position' && attrName !== 'normal' && attrName !== 'color') {
            rawClone.deleteAttribute(attrName);
          }
        }
        if (!rawClone.getAttribute('normal')) rawClone.computeVertexNormals();
        const base = rawClone.index ? rawClone : mergeVertices(rawClone, 1e-4);
        if (base !== rawClone) rawClone.dispose();
        const vCount = base.getAttribute('position').count;
        const drawStep = base.index ? base.index.count : vCount;
        const baseColors = base.getAttribute('color');
        if (!baseColors && first.material?.vertexColors) {
          const white = new Float32Array(vCount * 3);
          white.fill(1);
          base.setAttribute('color', new THREE.BufferAttribute(white, 3));
        }
        const srcColors = base.getAttribute('color')?.array ?? null;
        for (const it of b.items) {
          const instGeo = base.clone();
          bakePos.set(it.x, it.y, it.z);
          bakeEuler.set(it.rx ?? 0, it.ry ?? 0, it.rz ?? 0);
          bakeQuat.setFromEuler(bakeEuler);
          bakeScale.set(it.sx ?? 1, it.sy ?? 1, it.sz ?? 1);
          bakeMat.compose(bakePos, bakeQuat, bakeScale);
          instGeo.applyMatrix4(bakeMat);
          if (srcColors && it.color) {
            colorObj.set(it.color);
            const colAttr = instGeo.getAttribute('color');
            const dst = colAttr.array;
            for (let k = 0; k < dst.length; k += 3) {
              dst[k] = srcColors[k] * colorObj.r;
              dst[k + 1] = srcColors[k + 1] * colorObj.g;
              dst[k + 2] = srcColors[k + 2] * colorObj.b;
            }
          }
          bakedParts.push(instGeo);
          totalVerts += drawStep;
          instanceEndVerts.push(totalVerts);
        }
        base.dispose();
      }
      const mergedGeo = regGeo(mergeGeometries(bakedParts, false));
      for (const g of bakedParts) g.dispose();
      const mesh = new THREE.Mesh(mergedGeo, first.material);
      mesh.name = `${first.name}-batch-${first.tier}`;
      mesh.castShadow = first.castShadow;
      mesh.receiveShadow = true;
      mesh.userData.tier = first.tier;
      mesh.geometry.computeBoundingSphere();
      root.add(mesh);
      layerRecords.push({
        mesh,
        tier: first.tier,
        fullCount: instanceEndVerts.length,
        instanceEndVerts
      });
    }
    pendingStaticBatches.length = 0;
  }

  const roads = layout.roads.map(roadRect);
  const paths = layout.paths ?? [];
  const movingLanes = [];
  for (const s of sites) {
    const p = s.platform?.path;
    if (!p?.length) continue;
    const segs = s.platform.loop ? p.length : p.length - 1;
    for (let i = 0; i < segs; i++) movingLanes.push([p[i], p[(i + 1) % p.length]]);
  }

  const canPlaceGround = (x, z, w, d, extraMargin = 1.8) => {
    if (!layout.land.some(l => !['carrier', 'platform'].includes(l.style) && rectOverlap(x, z, w, d, l, -1.6))) {
      return false;
    }
    if (Math.hypot(x - base.x, z - base.z) < 20) return false;
    if (sites.some(s => Math.hypot(x - s.x, z - s.z) < 12)) return false;
    if (movingLanes.some(([a, b]) => segmentDistance(x, z, a.x, a.z, b.x, b.z) < 14)) return false;
    if (roads.some(r => rectOverlap(x, z, w, d, r, 2.2))) return false;
    if (paths.some(p => segmentDistance(x, z, p.x1, p.z1, p.x2, p.z2) < (p.width ?? 5) * 0.5 + 2.6)) return false;
    if (layout.rail) {
      const railDist = layout.rail.axis === 'z' ? Math.abs(x - layout.rail.x) : Math.abs(z - layout.rail.z);
      if (railDist < 7.0) return false;
    }
    if (kind === 'volcano' && Math.hypot(x, z + 8) < 30) return false;
    if (obstacles.some(o => rectOverlap(x, z, w, d, o, extraMargin))) return false;
    const s = sampler.sample(x, z);
    return s.dLand <= -1.2 && s.dPad >= 1.2;
  };

  // Deduplicate building roofs from world.obstacles + layout.blocks (never rescue pads or bridges!)
  const roofList = [];
  const isRescueOrBase = (x, z) =>
    Math.hypot(x - base.x, z - base.z) < 14 ||
    sites.some(s => Math.hypot(x - s.x, z - s.z) < 9.5);

  for (const o of obstacles) {
    if ((o.bottom ?? 0) > 1.5 || o.surface === 'rock' || o.w < 5.5 || o.d < 5.5 || o.h < 3.5 || o.h > 17.5) continue;
    if (isRescueOrBase(o.x, o.z)) continue;
    roofList.push({ x: o.x, z: o.z, w: o.w, d: o.d, h: o.h });
  }
  for (const b of layout.blocks ?? []) {
    if (b.w < 5.5 || b.d < 5.5 || b.h < 3.5 || b.h > 17.5) continue;
    if (isRescueOrBase(b.x, b.z)) continue;
    if (roofList.some(r => Math.hypot(r.x - b.x, r.z - b.z) < 2.5)) continue;
    roofList.push(b);
  }

  const stdMat = regMat(new THREE.MeshStandardMaterial({
    color: '#ffffff',
    vertexColors: true,
    roughness: kind === 'rain' ? 0.36 : 0.68,
    metalness: 0.24
  }));
  const metalMat = regMat(new THREE.MeshStandardMaterial({
    color: '#ffffff',
    vertexColors: true,
    roughness: 0.42,
    metalness: 0.58
  }));
  const iceMat = kind === 'glacier' ? regMat(new THREE.MeshStandardMaterial({
    color: '#ffffff',
    vertexColors: true,
    roughness: 0.18,
    metalness: 0.14,
    emissive: '#1d4d64',
    emissiveIntensity: 0.28
  })) : null;
  const strobeMat = regMat(new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false }));
  const neonGlowMat = kind === 'canal' ? regMat(new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false })) : null;

  // 1. Shared urban rooftop & helipad props
  const hvacHousings = [];
  const hvacFans = [];
  const waterTowers = [];
  const radioMasts = [];

  for (let i = 0; i < roofList.length; i++) {
    const b = roofList[i];
    const hx = b.x + b.w * 0.20;
    const hz = b.z + b.d * 0.20;
    const hs = Math.min(1.05, Math.min(b.w, b.d) * 0.11);
    hvacHousings.push({ x: hx, y: b.h, z: hz, ry: (i % 4) * (Math.PI / 2), sx: hs, sy: hs, sz: hs });
    hvacFans.push({ x: hx, y: b.h + 0.44 * hs, z: hz, s: hs, phase: i * 0.85 });

    if (b.w >= 7 && b.d >= 7 && b.h <= 14.5 && i % 2 === 0) {
      waterTowers.push({
        x: b.x - b.w * 0.24,
        y: b.h,
        z: b.z - b.d * 0.24,
        ry: (i * 0.9) % TAU,
        sx: 0.92,
        sy: 0.92,
        sz: 0.92
      });
    }
    if (b.h <= 14.0 && i % 2 === 1) {
      radioMasts.push({
        x: b.x + b.w * 0.24,
        y: b.h,
        z: b.z - b.d * 0.24,
        ry: (i * 1.1) % TAU,
        sx: 1,
        sy: 1,
        sz: 1
      });
    }
  }

  // Helipad corner strobes strictly outside landing disk (r = 5 on sites, r = 8 on base)
  const padStrobes = [];
  for (const s of sites) {
    if (s.platform) continue;
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        padStrobes.push({
          x: s.x + sx * 5.75,
          y: s.y + 0.06,
          z: s.z + sz * 5.75,
          phase: (sx + sz) * 0.8 + padStrobes.length * 0.45,
          color: '#ffb64f'
        });
      }
    }
  }
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      padStrobes.push({
        x: base.x + sx * 9.2,
        y: base.y + 0.04,
        z: base.z + sz * 9.2,
        phase: padStrobes.length * 0.55,
        color: '#69f0ff'
      });
    }
  }

  addLayer('kitbash-hvac-housings', regGeo(buildHvacHousingGeometry()), metalMat, hvacHousings, { tier: 'medium' });
  const hvacFanMesh = addLayer(
    'kitbash-hvac-fans',
    regGeo(buildHvacBladeGeometry()),
    metalMat,
    hvacFans.map(f => ({ x: f.x, y: f.y, z: f.z, sx: f.s, sy: f.s, sz: f.s })),
    { tier: 'medium', castShadow: false, dynamic: true }
  );
  addLayer('kitbash-water-towers', regGeo(buildWaterTowerGeometry()), stdMat, waterTowers, { tier: 'high' });
  addLayer('kitbash-radio-masts', regGeo(buildRadioMastGeometry()), metalMat, radioMasts, { tier: 'medium' });
  const strobeMesh = addLayer('kitbash-pad-strobes', regGeo(buildPadStrobeGeometry()), strobeMat, padStrobes, {
    tier: 'medium',
    castShadow: false,
    dynamic: true
  });

  // 2. Per-biome signature props across all 10 mapKinds
  let glacierDishMesh = null;
  const glacierDishes = [];
  const beaconAnimated = [];
  let beaconMesh = null;
  let bannerMesh = null;
  const bannerItems = [];

  if (kind === 'harbor') {
    const teuItems = [];
    const bollardItems = [];
    const floodItems = [];
    const teuColors = ['#c96342', '#2d6d76', '#2a4c6e', '#c89e47'];
    for (let i = 0; i < 60 && teuItems.length < 22; i++) {
      const px = -90 + rand() * 180;
      const pz = -74 + rand() * 140;
      if (!canPlaceGround(px, pz, 4.6, 2.2, 2.0)) continue;
      const ry = (Math.floor(rand() * 2) * Math.PI) / 2;
      teuItems.push({ x: px, y: 1.06, z: pz, ry, sx: 2.0, sy: 2.0, sz: 4.4, color: teuColors[i % teuColors.length] });
    }
    for (const land of layout.land) {
      if (land.style === 'carrier' || land.style === 'platform') continue;
      for (let x = land.x - land.w / 2 + 8; x < land.x + land.w / 2 - 8; x += 16) {
        const z = land.z + land.d / 2 - 1.4;
        if (Math.hypot(x - base.x, z - base.z) < 18 || sites.some(s => Math.hypot(x - s.x, z - s.z) < 12)) continue;
        bollardItems.push({ x, y: 1.08, z, ry: 0 });
      }
      for (let z = land.z - land.d / 2 + 12; z < land.z + land.d / 2 - 12; z += 24) {
        const x = land.x + land.w / 2 - 2.0;
        if (Math.hypot(x - base.x, z - base.z) < 20 || sites.some(s => Math.hypot(x - s.x, z - s.z) < 12)) continue;
        floodItems.push({ x, y: 1.06, z, ry: -Math.PI / 2 });
      }
    }
    addLayer('kitbash-harbor-containers', regGeo(buildTeuContainerGeometry()), stdMat, teuItems, { tier: 'medium' });
    addLayer('kitbash-harbor-bollards', regGeo(buildQuayBollardGeometry()), metalMat, bollardItems, { tier: 'high' });
    addLayer('kitbash-harbor-floods', regGeo(buildDockFloodPoleGeometry()), metalMat, floodItems, { tier: 'high' });
  } else if (kind === 'canal') {
    const neonFrames = [];
    const neonGlows = [];
    const ductItems = [];
    const neonColors = ['#58f0e6', '#ff64aa', '#ffd36b'];
    for (let i = 0; i < roofList.length; i++) {
      const b = roofList[i];
      if (b.h > 15.5) continue;
      const side = i % 2 === 0 ? 1 : -1;
      const nx = b.x;
      const nz = b.z + side * (b.d * 0.42);
      const ry = side > 0 ? 0 : Math.PI;
      neonFrames.push({ x: nx, y: b.h, z: nz, ry });
      neonGlows.push({ x: nx, y: b.h, z: nz, ry, color: neonColors[i % neonColors.length] });
      if (b.w >= 7) {
        ductItems.push({ x: b.x, y: b.h + 0.05, z: b.z - b.d * 0.25, ry: i % 2 ? 0 : Math.PI / 2 });
      }
    }
    addLayer('kitbash-canal-neon-frames', regGeo(buildNeonFrameGeometry()), metalMat, neonFrames, { tier: 'medium' });
    addLayer('kitbash-canal-neon-glow', regGeo(buildNeonGlowGeometry()), neonGlowMat, neonGlows, { tier: 'medium', castShadow: false });
    addLayer('kitbash-canal-skybridge-ducts', regGeo(buildSkybridgeDuctGeometry()), metalMat, ductItems, { tier: 'high' });
  } else if (kind === 'islands') {
    const tetrapods = [];
    const beacons = [];
    const waterY = layout.waterY ?? -0.75;
    for (const land of layout.land) {
      if (land.style === 'carrier' || land.style === 'platform') continue;
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU;
        const tx = land.x + Math.cos(a) * (land.w * 0.5 + 1.1);
        const tz = land.z + Math.sin(a) * (land.d * 0.5 + 1.1);
        if (layout.land.some(other => other !== land && rectOverlap(tx, tz, 2, 2, other, 0.5))) continue;
        tetrapods.push({ x: tx, y: waterY + 0.15, z: tz, ry: rand() * TAU, sx: 1.25, sy: 1.25, sz: 1.25 });
      }
      if (land.w >= 14 && Math.hypot(land.x - base.x, land.z - base.z) > 25 &&
          !sites.some(s => Math.hypot(land.x - s.x, land.z - s.z) < 11)) {
        const bx = land.x + land.w * 0.34;
        const bz = land.z - land.d * 0.34;
        if (canPlaceGround(bx, bz, 1.5, 1.5, 1.0)) {
          beacons.push({ x: bx, y: 1.06, z: bz, ry: 0 });
          beaconAnimated.push({ x: bx, y: 5.14, z: bz, phase: beacons.length * 1.1 });
        }
      }
    }
    addLayer('kitbash-islands-tetrapods', regGeo(buildTetrapodGeometry()), stdMat, tetrapods, { tier: 'medium' });
    addLayer('kitbash-islands-beacons', regGeo(buildAviationBeaconGeometry()), metalMat, beacons, { tier: 'medium' });
    if (beaconAnimated.length) {
      beaconMesh = addLayer(
        'kitbash-islands-beacon-lamps',
        regGeo(new THREE.SphereGeometry(0.22, 8, 6)),
        strobeMat,
        beaconAnimated.map(b => ({ x: b.x, y: b.y, z: b.z, color: '#ff4b3e' })),
        { tier: 'medium', castShadow: false, dynamic: true }
      );
    }
  } else if (kind === 'canyon') {
    const hoppers = [];
    const racks = [];
    const scree = [];
    for (let i = 0; i < 65 && hoppers.length < 8; i++) {
      const x = -88 + rand() * 176;
      const z = -72 + rand() * 140;
      if (!canPlaceGround(x, z, 3.2, 3.2, 2.5)) continue;
      hoppers.push({ x, y: 1.06, z, ry: rand() * TAU });
    }
    for (let i = 0; i < 60 && racks.length < 10; i++) {
      const x = -88 + rand() * 176;
      const z = -72 + rand() * 140;
      if (!canPlaceGround(x, z, 4.8, 2.0, 2.2)) continue;
      racks.push({ x, y: 1.06, z, ry: (i % 2) * (Math.PI / 2) });
    }
    for (let i = 0; i < 80 && scree.length < 30; i++) {
      const x = -94 + rand() * 188;
      const z = -78 + rand() * 150;
      if (!canPlaceGround(x, z, 2.2, 2.2, 1.4)) continue;
      const s = sampler.sample(x, z);
      const sc = 0.8 + rand() * 0.7;
      scree.push({ x, y: s.y - 0.12, z, ry: rand() * TAU, sx: sc, sy: sc, sz: sc });
    }
    addLayer('kitbash-canyon-hoppers', regGeo(buildOreHopperGeometry()), metalMat, hoppers, { tier: 'medium' });
    addLayer('kitbash-canyon-piperacks', regGeo(buildPipeRackGeometry()), metalMat, racks, { tier: 'medium' });
    addLayer('kitbash-canyon-scree', regGeo(buildScreeGeometry()), stdMat, scree, { tier: 'high' });
  } else if (kind === 'snow') {
    const domes = [];
    const trestles = [];
    for (let i = 0; i < 60 && domes.length < 10; i++) {
      const x = -90 + rand() * 180;
      const z = -74 + rand() * 144;
      if (!canPlaceGround(x, z, 2.6, 2.6, 2.2)) continue;
      const s = sampler.sample(x, z);
      domes.push({ x, y: s.y - 0.05, z, ry: rand() * TAU });
    }
    const rail = layout.rail;
    if (rail) {
      for (let z = -64; z <= 64; z += 16) {
        if (rail.stations?.some(sz => Math.abs(sz - z) < 10)) continue;
        for (const side of [-1, 1]) {
          trestles.push({
            x: rail.x + side * 3.4,
            y: 1.06,
            z,
            ry: side > 0 ? Math.PI : 0,
            sx: 1.15,
            sy: 1.15,
            sz: 1.15
          });
        }
      }
    }
    addLayer('kitbash-snow-domes', regGeo(buildSnowSensorDomeGeometry()), stdMat, domes, { tier: 'medium' });
    addLayer('kitbash-snow-trestles', regGeo(buildSnowTrestleBracketGeometry()), metalMat, trestles, { tier: 'medium' });
  } else if (kind === 'citadel') {
    const cupolas = [];
    const awnings = [];
    const bannerColors = ['#c64e3d', '#3e7770', '#d6a446', '#7b3e52'];
    // Fluttering cloth banners on fortress keep and perimeter towers
    for (const [bx, by, bz, ry] of [
      [-12.1, 9.2, -20.0, 0], [12.1, 9.2, -20.0, 0],
      [-69, 10.6, -49.2, 0], [69, 10.6, -49.2, 0],
      [69, 10.6, 51.8, 0], [-62, 10.6, 43.8, 0],
      [-10, 8.6, -20.0, 0], [10, 8.6, -20.0, 0]
    ]) {
      bannerItems.push({ x: bx, y: by, z: bz, ry, color: bannerColors[bannerItems.length % bannerColors.length] });
    }
    for (let i = 0; i < roofList.length; i++) {
      const b = roofList[i];
      if (b.h > 15) continue;
      cupolas.push({ x: b.x, y: b.h, z: b.z, ry: (i * 0.8) % TAU });
    }
    for (let i = 0; i < 60 && awnings.length < 16; i++) {
      const x = -82 + rand() * 164;
      const z = -70 + rand() * 138;
      if (!canPlaceGround(x, z, 3.4, 2.6, 1.8)) continue;
      awnings.push({ x, y: 1.06, z, ry: (Math.floor(rand() * 4) * Math.PI) / 2 });
    }
    const bannerMat = regMat(new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.78,
      metalness: 0.04,
      side: THREE.DoubleSide
    }));
    attachBannerFlutter(bannerMat, uniforms);
    bannerMesh = addLayer('kitbash-citadel-banners', regGeo(buildBannerClothGeometry()), bannerMat, bannerItems, {
      tier: 'medium',
      castShadow: true
    });
    addLayer('kitbash-citadel-cupolas', regGeo(buildTerracottaCupolaGeometry()), stdMat, cupolas, { tier: 'medium' });
    addLayer('kitbash-citadel-awnings', regGeo(buildMarketAwningGeometry()), stdMat, awnings, { tier: 'high' });
  } else if (kind === 'rain') {
    const cars = [];
    const baffles = [];
    const waterY = layout.waterY ?? -0.75;
    for (let i = 0; i < 65 && cars.length < 14; i++) {
      const x = -92 + rand() * 184;
      const z = -76 + rand() * 150;
      if (layout.land.some(l => rectOverlap(x, z, 2.5, 2.5, l, 0.5))) continue;
      if (movingLanes.some(([a, b]) => segmentDistance(x, z, a.x, a.z, b.x, b.z) < 11)) continue;
      if (roads.some(r => rectOverlap(x, z, 2.5, 2.5, r, 1.8))) continue;
      cars.push({ x, y: waterY + 0.02, z, ry: rand() * TAU });
    }
    for (const land of layout.land) {
      if (land.style === 'carrier' || land.style === 'platform') continue;
      for (let x = land.x - land.w / 2 + 10; x < land.x + land.w / 2 - 10; x += 18) {
        const z = land.z - land.d / 2 + 1.6;
        if (Math.hypot(x - base.x, z - base.z) < 18 || sites.some(s => Math.hypot(x - s.x, z - s.z) < 12)) continue;
        baffles.push({ x, y: 1.06, z, ry: 0 });
      }
    }
    addLayer('kitbash-rain-submerged-cars', regGeo(buildSubmergedCarGeometry()), stdMat, cars, { tier: 'medium' });
    addLayer('kitbash-rain-baffles', regGeo(buildSpillwayBaffleGeometry()), stdMat, baffles, { tier: 'high' });
  } else if (kind === 'wildfire') {
    const bracing = [];
    const charredLogs = [];
    for (const [lx, lz] of [[-52, -11], [89, 25], [14, -74]]) {
      if (layout.land.some(l => rectOverlap(lx, lz, 6, 6, l, 0))) {
        bracing.push({ x: lx, y: 1.1, z: lz, ry: 0 });
      }
    }
    for (let i = 0; i < 70 && charredLogs.length < 24; i++) {
      const x = -92 + rand() * 184;
      const z = -74 + rand() * 144;
      if (!canPlaceGround(x, z, 3.6, 1.4, 1.8)) continue;
      const s = sampler.sample(x, z);
      charredLogs.push({ x, y: s.y - 0.04, z, ry: rand() * TAU });
    }
    const charredMat = regMat(new THREE.MeshStandardMaterial({
      color: '#ffffff',
      vertexColors: true,
      roughness: 0.90,
      metalness: 0.05,
      emissive: '#4d1b06',
      emissiveIntensity: 0.45
    }));
    addLayer('kitbash-wildfire-bracing', regGeo(buildLookoutBracingGeometry()), metalMat, bracing, { tier: 'medium' });
    addLayer('kitbash-wildfire-logs', regGeo(buildCharredLogGeometry()), charredMat, charredLogs, { tier: 'high' });
  } else if (kind === 'glacier') {
    const domes = [];
    const shards = [];
    for (const [gx, gz] of [[-52, 24], [51, 23], [-91, -14], [-38, -68], [46, -68], [62, 54], [-42, 62]]) {
      if (Math.hypot(gx - base.x, gz - base.z) < 20 || sites.some(s => Math.hypot(gx - s.x, gz - s.z) < 12)) continue;
      const matchingObs = obstacles.find(o => Math.hypot(o.x - gx, o.z - gz) < 4);
      if (matchingObs) {
        const y = matchingObs.h;
        domes.push({ x: gx, y, z: gz, ry: 0, sx: 0.65, sy: 0.65, sz: 0.65 });
        glacierDishes.push({ x: gx, y: y + 1.52, z: gz, s: 0.72, phase: domes.length * 1.3 });
      } else if (canPlaceGround(gx, gz, 3.6, 3.6, 2.0)) {
        const s = sampler.sample(gx, gz);
        domes.push({ x: gx, y: s.y - 0.04, z: gz, ry: 0 });
        glacierDishes.push({ x: gx, y: s.y + 2.30, z: gz, s: 1.0, phase: domes.length * 1.3 });
      }
    }
    for (let i = 0; i < 80 && shards.length < 28; i++) {
      const x = -92 + rand() * 184;
      const z = -76 + rand() * 148;
      if (!canPlaceGround(x, z, 2.0, 2.0, 1.5)) continue;
      const s = sampler.sample(x, z);
      const sc = 0.8 + rand() * 0.9;
      shards.push({ x, y: s.y - 0.06, z, ry: rand() * TAU, sx: sc, sy: sc * (0.9 + rand() * 0.5), sz: sc });
    }
    addLayer('kitbash-glacier-geodesic-domes', regGeo(buildGeodesicDomeGeometry()), stdMat, domes, { tier: 'medium' });
    glacierDishMesh = addLayer(
      'kitbash-glacier-radar-dishes',
      regGeo(buildRadarDishGeometry()),
      metalMat,
      glacierDishes.map(d => ({ x: d.x, y: d.y, z: d.z, sx: d.s, sy: d.s, sz: d.s })),
      { tier: 'medium', dynamic: true }
    );
    addLayer('kitbash-glacier-ice-shards', regGeo(buildIceShardGeometry()), iceMat, shards, { tier: 'high' });
  } else if (kind === 'volcano') {
    const valves = [];
    const basalt = [];
    for (let i = 0; i < 65 && valves.length < 10; i++) {
      const x = -90 + rand() * 180;
      const z = -74 + rand() * 144;
      if (!canPlaceGround(x, z, 2.4, 2.0, 2.0)) continue;
      valves.push({ x, y: 1.06, z, ry: (Math.floor(rand() * 4) * Math.PI) / 2 });
    }
    for (let i = 0; i < 80 && basalt.length < 28; i++) {
      const x = -94 + rand() * 188;
      const z = -78 + rand() * 150;
      if (!canPlaceGround(x, z, 2.2, 2.2, 1.6)) continue;
      const s = sampler.sample(x, z);
      const sc = 0.85 + rand() * 0.75;
      basalt.push({ x, y: s.y - 0.08, z, ry: rand() * TAU, sx: sc, sy: sc, sz: sc });
    }
    addLayer('kitbash-volcano-valves', regGeo(buildValveStackGeometry()), metalMat, valves, { tier: 'medium' });
    addLayer('kitbash-volcano-basalt', regGeo(buildBasaltClusterGeometry()), stdMat, basalt, { tier: 'high' });
  }

  flushStaticBatches();

  if (compatOption) root.visible = false;

  let disposed = false;
  const modularCleanups = [];

  const towerPropKey = MODULAR_TOWER_PROP_BY_BIOME[kind] ?? null;
  const modularTowerPlacements = [];
  if (towerPropKey) {
    const targetCount = kind === 'harbor' ? 5 : 4;
    const footprint = kind === 'harbor' ? 4.2 : 5.4;
    for (let i = 0; i < 80 && modularTowerPlacements.length < targetCount; i++) {
      const x = -84 + rand() * 168;
      const z = -68 + rand() * 136;
      if (!canPlaceGround(x, z, footprint, footprint, 2.4)) continue;
      if (modularTowerPlacements.some(p => Math.hypot(p.x - x, p.z - z) < 22)) continue;
      const s = sampler.sample(x, z);
      const scale = kind === 'harbor' ? 1.0 : (0.95 + rand() * 0.25);
      modularTowerPlacements.push({
        x,
        y: s.y - 0.04,
        z,
        ry: (Math.floor(rand() * 4) * Math.PI) / 2,
        sx: scale,
        sy: scale,
        sz: scale,
      });
    }
  }

  let modularPropsReady = Promise.resolve(false);
  const canLoadModular =
    !compatOption &&
    options?.quality !== 'low' &&
    modularTowerPlacements.length > 0 &&
    (Boolean(options?.loader) || typeof Image !== 'undefined');

  if (canLoadModular) {
    modularPropsReady = loadAtlasPropMesh(towerPropKey, {
      loader: options?.loader,
      isDisposed: () => disposed,
    }).then(loaded => {
      if (!loaded || disposed) {
        if (loaded) {
          loaded.unbindPbr?.();
          loaded.geometry.dispose();
          loaded.material.dispose();
        }
        return false;
      }
      const inst = new THREE.InstancedMesh(loaded.geometry, loaded.material, modularTowerPlacements.length);
      inst.name = `kitbash-modular:${towerPropKey}`;
      inst.castShadow = true;
      inst.receiveShadow = true;
      inst.userData.tier = 'high';
      inst.userData.atlasPropKey = towerPropKey;
      inst.userData.atlasStatus = 'ready';
      modularTowerPlacements.forEach((it, idx) => {
        dummy.position.set(it.x, it.y, it.z);
        dummy.rotation.set(0, it.ry, 0);
        dummy.scale.set(it.sx, it.sy, it.sz);
        dummy.updateMatrix();
        inst.setMatrixAt(idx, dummy.matrix);
      });
      inst.instanceMatrix.needsUpdate = true;
      inst.computeBoundingSphere();
      root.add(inst);
      layerRecords.push({ mesh: inst, tier: 'high', fullCount: modularTowerPlacements.length });
      modularCleanups.push(() => {
        loaded.unbindPbr?.();
        inst.dispose();
        loaded.geometry.dispose();
        loaded.material.dispose();
        inst.removeFromParent();
      });
      return true;
    }).catch(() => false);
  }

  function update(time = 0, windX = 0, windZ = 0, quality = 'high', reduceMotion = false) {
    if (disposed) return;
    const compat = compatOption || quality === 'compatibility';
    root.visible = !compat;
    if (compat) return;

    const low = quality === 'low';
    const reducedQuality = quality === 'reduced';
    const densityScale = low ? 0.35 : reducedQuality ? 0.55 : quality === 'medium' ? 0.80 : 1.0;

    for (const rec of layerRecords) {
      if (low && rec.tier === 'high') {
        rec.mesh.visible = false;
        continue;
      }
      rec.mesh.visible = true;
      const targetCount = densityScale >= 1
        ? rec.fullCount
        : Math.max(1, Math.round(rec.fullCount * densityScale));
      if (rec.mesh.isInstancedMesh) {
        if (rec.mesh.count !== targetCount) rec.mesh.count = targetCount;
      } else if (rec.instanceEndVerts) {
        const targetVerts = densityScale >= 1
          ? Infinity
          : rec.instanceEndVerts[Math.min(rec.instanceEndVerts.length - 1, targetCount - 1)];
        rec.mesh.geometry.setDrawRange(0, targetVerts);
      }
    }

    const t = reduceMotion ? 0 : (Number.isFinite(time) ? time : 0);
    uniforms.uTime.value = t;
    uniforms.uWindVec.value.set(
      reduceMotion || !Number.isFinite(windX) ? 0 : windX,
      reduceMotion || !Number.isFinite(windZ) ? 0 : windZ
    );

    if (hvacFanMesh && hvacFanMesh.visible && !reduceMotion) {
      const cnt = hvacFanMesh.count;
      for (let i = 0; i < cnt; i++) {
        const f = hvacFans[i];
        dummy.position.set(f.x, f.y, f.z);
        dummy.rotation.set(0, t * 6.5 + f.phase, 0);
        dummy.scale.setScalar(f.s);
        dummy.updateMatrix();
        hvacFanMesh.setMatrixAt(i, dummy.matrix);
      }
      hvacFanMesh.instanceMatrix.needsUpdate = true;
    }

    if (glacierDishMesh && glacierDishMesh.visible && !reduceMotion) {
      const cnt = glacierDishMesh.count;
      for (let i = 0; i < cnt; i++) {
        const d = glacierDishes[i];
        dummy.position.set(d.x, d.y, d.z);
        dummy.rotation.set(0, t * 1.45 + d.phase, 0);
        dummy.scale.setScalar(d.s);
        dummy.updateMatrix();
        glacierDishMesh.setMatrixAt(i, dummy.matrix);
      }
      glacierDishMesh.instanceMatrix.needsUpdate = true;
    }

    if (strobeMesh && strobeMesh.visible) {
      const cnt = strobeMesh.count;
      for (let i = 0; i < cnt; i++) {
        const p = padStrobes[i];
        const pulse = reduceMotion ? 0.75 : Math.pow(0.5 + 0.5 * Math.sin(t * 4.4 + p.phase), 4);
        colorObj.set(p.color).multiplyScalar(0.35 + pulse * 0.95);
        strobeMesh.setColorAt(i, colorObj);
      }
      if (strobeMesh.instanceColor) strobeMesh.instanceColor.needsUpdate = true;
    }

    if (beaconMesh && beaconMesh.visible) {
      const cnt = beaconMesh.count;
      for (let i = 0; i < cnt; i++) {
        const b = beaconAnimated[i];
        const pulse = reduceMotion ? 0.7 : Math.pow(0.5 + 0.5 * Math.sin(t * 3.8 + b.phase), 3);
        colorObj.set('#ff4b3e').multiplyScalar(0.35 + pulse * 1.0);
        beaconMesh.setColorAt(i, colorObj);
      }
      if (beaconMesh.instanceColor) beaconMesh.instanceColor.needsUpdate = true;
    }

    if (bannerMesh && bannerMesh.visible && !reduceMotion) {
      const cnt = bannerMesh.count;
      const windPush = Math.min(0.28, Math.hypot(uniforms.uWindVec.value.x, uniforms.uWindVec.value.y) * 0.04 + 0.06);
      for (let i = 0; i < cnt; i++) {
        const b = bannerItems[i];
        dummy.position.set(b.x, b.y, b.z);
        dummy.rotation.set(windPush + Math.sin(t * 3.1 + i) * 0.06, b.ry, Math.cos(t * 2.4 + i) * 0.04);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        bannerMesh.setMatrixAt(i, dummy.matrix);
      }
      bannerMesh.instanceMatrix.needsUpdate = true;
    }
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    for (const fn of modularCleanups) fn();
    modularCleanups.length = 0;
    for (const im of ownedInstanced) im.dispose();
    for (const g of ownedGeometries) g.dispose();
    for (const m of ownedMaterials) m.dispose();
    root.clear();
    root.removeFromParent();
  }

  root.update = update;
  root.dispose = dispose;
  root.userData = {
    biome: kind,
    uniforms,
    modularPropsReady,
    update,
    dispose
  };

  return root;
}
