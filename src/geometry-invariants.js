import * as THREE from 'three';
import { getMapLayout } from './map-layouts.js';
import { samplePlatform } from './mission-dynamics.js';
import { createTerrainSampler } from './terrain-mesh.js';

const NORMAL_UNIT_TOLERANCE = 1e-3;
const BASE_CLEARANCE_MIN = 10.4;
const SITE_CLEARANCE_MIN = 12.4;
const PAD_ELEVATION_TOLERANCE = 0.12;
const TALL_OBSTACLE_HEIGHT = 16.2;
const DEFAULT_LAND_GROUND_Y = 1.065;
const HULL_CLEARANCE = 1.8;
const BARYCENTRIC_EPS = 1e-5;

const nodeAssert = typeof process !== 'undefined' && typeof process.getBuiltinModule === 'function'
  ? process.getBuiltinModule('node:assert/strict')
  : null;

class FallbackAssertionError extends Error {
  /** Browser-safe AssertionError fallback matching Node AssertionError shape. */
  constructor({ message, actual, expected, operator = 'fail' }) {
    super(message);
    this.name = 'AssertionError';
    this.code = 'ERR_ASSERTION';
    if (actual !== undefined) this.actual = actual;
    if (expected !== undefined) this.expected = expected;
    this.operator = operator;
  }
}

const AssertionErrorCtor = nodeAssert?.AssertionError ?? FallbackAssertionError;

function failInvariant(message, details = {}) {
  throw new AssertionErrorCtor({
    message,
    actual: details.actual,
    expected: details.expected,
    operator: details.operator ?? 'fail'
  });
}

function getAttribute(geometry, name) {
  if (typeof geometry?.getAttribute === 'function') {
    return geometry.getAttribute(name) ?? geometry.attributes?.[name] ?? null;
  }
  return geometry?.attributes?.[name] ?? null;
}

function getIndexAttribute(geometry) {
  if (typeof geometry?.getIndex === 'function') {
    return geometry.getIndex() ?? geometry.index ?? null;
  }
  return geometry?.index ?? null;
}

function readAttrComponent(attr, vertexIndex, componentIndex) {
  if (attr.isInterleavedBufferAttribute || !attr.array) {
    if (componentIndex === 0) return attr.getX(vertexIndex);
    if (componentIndex === 1) return attr.getY(vertexIndex);
    if (componentIndex === 2) return attr.getZ(vertexIndex);
    return attr.getW(vertexIndex);
  }
  return attr.array[vertexIndex * (attr.itemSize || 1) + componentIndex];
}

function assertAttributeBuffer(attr, label, attrName, expectedCount, minSize, exactSize = null) {
  if (!attr || typeof attr !== 'object') {
    failInvariant(`${label}: missing ${attrName} attribute`);
  }
  if (!Number.isInteger(attr.count) || attr.count <= 0) {
    failInvariant(`${label}: ${attrName} attribute must have positive integer count`, {
      actual: attr.count
    });
  }
  if (expectedCount != null && attr.count !== expectedCount) {
    failInvariant(`${label}: ${attrName} count (${attr.count}) does not match vertexCount (${expectedCount})`, {
      actual: attr.count,
      expected: expectedCount
    });
  }
  const itemSize = attr.itemSize ?? minSize;
  if (!Number.isInteger(itemSize) || itemSize < minSize || (exactSize != null && itemSize !== exactSize)) {
    failInvariant(`${label}: ${attrName} itemSize (${itemSize}) is invalid`, {
      actual: itemSize,
      expected: exactSize ?? `>= ${minSize}`
    });
  }
  if (!attr.isInterleavedBufferAttribute) {
    if (!attr.array || typeof attr.array.length !== 'number') {
      failInvariant(`${label}: ${attrName} attribute missing backing array`);
    }
    if (attr.array.length < attr.count * itemSize) {
      failInvariant(`${label}: ${attrName} backing array truncated`, {
        actual: attr.array.length,
        expected: attr.count * itemSize
      });
    }
  }
}

function validatePositionsAndBounds(position, label) {
  assertAttributeBuffer(position, label, 'position', null, 3, 3);
  const vertexCount = position.count;
  const interleaved = Boolean(position.isInterleavedBufferAttribute || !position.array);
  const arr = position.array;

  let minX = Infinity, maxX = -Infinity;
  let minY = Infinity, maxY = -Infinity;
  let minZ = Infinity, maxZ = -Infinity;

  for (let i = 0; i < vertexCount; i++) {
    const x = interleaved ? position.getX(i) : arr[i * 3];
    const y = interleaved ? position.getY(i) : arr[i * 3 + 1];
    const z = interleaved ? position.getZ(i) : arr[i * 3 + 2];
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) {
      failInvariant(`${label}: non-finite position at vertex ${i} (${x}, ${y}, ${z})`);
    }
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
    if (z < minZ) minZ = z;
    if (z > maxZ) maxZ = z;
  }

  return {
    vertexCount,
    bounds: {
      min: { x: minX, y: minY, z: minZ },
      max: { x: maxX, y: maxY, z: maxZ },
      minX,
      maxX,
      minY,
      maxY,
      minZ,
      maxZ,
      size: { x: maxX - minX, y: maxY - minY, z: maxZ - minZ }
    }
  };
}

function validateTriangleIndices(index, vertexCount, minTriangles, maxTriangles, label) {
  let triangleCount;
  if (index != null) {
    if (!Number.isInteger(index.count) || index.count < 0 || !index.array || index.array.length < index.count) {
      failInvariant(`${label}: invalid index buffer`);
    }
    if (index.count % 3 !== 0) {
      failInvariant(`${label}: index count (${index.count}) must be a multiple of 3`, {
        actual: index.count
      });
    }
    const arr = index.array;
    for (let i = 0; i < index.count; i++) {
      const idx = arr[i];
      if (!Number.isInteger(idx) || idx < 0 || idx >= vertexCount) {
        failInvariant(`${label}: out-of-range triangle index ${idx} at slot ${i} (vertexCount=${vertexCount})`, {
          actual: idx,
          expected: `[0, ${vertexCount - 1}]`
        });
      }
    }
    triangleCount = index.count / 3;
  } else {
    if (vertexCount % 3 !== 0) {
      failInvariant(`${label}: non-indexed vertex count (${vertexCount}) must be a multiple of 3`, {
        actual: vertexCount
      });
    }
    triangleCount = vertexCount / 3;
  }

  if (triangleCount < minTriangles || triangleCount > maxTriangles) {
    failInvariant(`${label}: triangleCount ${triangleCount} outside [${minTriangles}, ${maxTriangles}]`, {
      actual: triangleCount,
      expected: `[${minTriangles}, ${maxTriangles}]`
    });
  }
  return triangleCount;
}

function validateNormals(normal, vertexCount, requireUnitNormals, label) {
  if (normal == null) {
    if (requireUnitNormals) {
      failInvariant(`${label}: missing normal attribute`);
    }
    return;
  }
  assertAttributeBuffer(normal, label, 'normal', vertexCount, 3, 3);
  const interleaved = Boolean(normal.isInterleavedBufferAttribute || !normal.array);
  const arr = normal.array;

  for (let i = 0; i < vertexCount; i++) {
    const nx = interleaved ? normal.getX(i) : arr[i * 3];
    const ny = interleaved ? normal.getY(i) : arr[i * 3 + 1];
    const nz = interleaved ? normal.getZ(i) : arr[i * 3 + 2];
    if (!Number.isFinite(nx) || !Number.isFinite(ny) || !Number.isFinite(nz)) {
      failInvariant(`${label}: non-finite normal at vertex ${i} (${nx}, ${ny}, ${nz})`);
    }
    if (requireUnitNormals) {
      const len = Math.hypot(nx, ny, nz);
      if (!Number.isFinite(len) || Math.abs(len - 1) > NORMAL_UNIT_TOLERANCE) {
        failInvariant(`${label}: non-unit or degenerate normal at vertex ${i} (length=${len})`, {
          actual: len,
          expected: 1
        });
      }
    }
  }
}

function validateColors(color, vertexCount, requireColors, label) {
  if (color == null) {
    if (requireColors) {
      failInvariant(`${label}: missing color attribute`);
    }
    return;
  }
  assertAttributeBuffer(color, label, 'color', vertexCount, 3);
  const itemSize = color.itemSize ?? 3;
  const interleaved = Boolean(color.isInterleavedBufferAttribute || !color.array);
  const arr = color.array;

  for (let i = 0; i < vertexCount; i++) {
    for (let c = 0; c < itemSize; c++) {
      const val = interleaved ? readAttrComponent(color, i, c) : arr[i * itemSize + c];
      if (!Number.isFinite(val) || val < -1e-6) {
        failInvariant(`${label}: invalid color component at vertex ${i}[${c}] (${val})`);
      }
    }
  }
}

function validateRemainingAttributes(geometry, vertexCount, label) {
  const attrs = geometry.attributes;
  if (!attrs || typeof attrs !== 'object') return;

  for (const [name, attr] of Object.entries(attrs)) {
    if (name === 'position' || name === 'normal' || name === 'color' || !attr) continue;
    const itemSize = attr.itemSize ?? 1;
    assertAttributeBuffer(attr, label, name, vertexCount, 1);
    const interleaved = Boolean(attr.isInterleavedBufferAttribute || !attr.array);
    const arr = attr.array;
    for (let i = 0; i < vertexCount; i++) {
      for (let c = 0; c < itemSize; c++) {
        const val = interleaved ? readAttrComponent(attr, i, c) : arr[i * itemSize + c];
        if (!Number.isFinite(val)) {
          failInvariant(`${label}: non-finite value in attribute ${name} at vertex ${i}[${c}]`);
        }
      }
    }
  }
}

/**
 * Validates structural, finite-coordinate, index-range, normal-length, color, and
 * bounding-box invariants of a Three.js BufferGeometry without requiring browser DOM.
 */
export function validateBufferGeometryInvariants(geometry, {
  label = 'geometry',
  minTriangles = 1,
  maxTriangles = Infinity,
  requireUnitNormals = true,
  requireColors = false,
  boundsCheck = null
} = {}) {
  if (!geometry || typeof geometry !== 'object') {
    failInvariant(`${label}: geometry must be an object`);
  }

  const position = getAttribute(geometry, 'position');
  const { vertexCount, bounds } = validatePositionsAndBounds(position, label);
  const index = getIndexAttribute(geometry);
  const triangleCount = validateTriangleIndices(index, vertexCount, minTriangles, maxTriangles, label);
  const normal = getAttribute(geometry, 'normal');
  validateNormals(normal, vertexCount, requireUnitNormals, label);
  const color = getAttribute(geometry, 'color');
  validateColors(color, vertexCount, requireColors, label);
  validateRemainingAttributes(geometry, vertexCount, label);

  if (typeof boundsCheck === 'function') {
    let checkResult;
    try {
      checkResult = boundsCheck(bounds);
    } catch (err) {
      if (err instanceof AssertionErrorCtor || err?.name === 'AssertionError') throw err;
      failInvariant(`${label}: boundsCheck threw: ${err?.message || err}`, { actual: bounds });
    }
    if (checkResult === false || (typeof checkResult === 'string' && checkResult.length > 0)) {
      failInvariant(
        typeof checkResult === 'string' ? `${label}: ${checkResult}` : `${label}: boundsCheck failed`,
        { actual: bounds }
      );
    }
  }

  return { triangleCount, vertexCount, bounds };
}

function isIdentityMatrix4(matrix) {
  const e = matrix?.elements;
  if (!e) return true;
  return (
    e[0] === 1 && e[1] === 0 && e[2] === 0 && e[3] === 0 &&
    e[4] === 0 && e[5] === 1 && e[6] === 0 && e[7] === 0 &&
    e[8] === 0 && e[9] === 0 && e[10] === 1 && e[11] === 0 &&
    e[12] === 0 && e[13] === 0 && e[14] === 0 && e[15] === 1
  );
}

function buildTerrainHeightSampler(terrainMesh, label) {
  if (terrainMesh == null) return null;
  const geometry = terrainMesh.geometry ?? terrainMesh;
  const { bounds } = validateBufferGeometryInvariants(geometry, {
    label,
    requireUnitNormals: true
  });

  terrainMesh.updateMatrixWorld?.(true);
  const matrix = terrainMesh.matrixWorld ?? null;
  const transform = matrix && !isIdentityMatrix4(matrix);
  const position = getAttribute(geometry, 'position');
  const index = getIndexAttribute(geometry);
  const vertexCount = position.count;
  const interleaved = Boolean(position.isInterleavedBufferAttribute || !position.array);
  const posArr = position.array;

  let worldPositions;
  if (!interleaved && !transform) {
    worldPositions = posArr;
  } else {
    worldPositions = new Float64Array(vertexCount * 3);
    const vec = new THREE.Vector3();
    for (let i = 0; i < vertexCount; i++) {
      const x = interleaved ? position.getX(i) : posArr[i * 3];
      const y = interleaved ? position.getY(i) : posArr[i * 3 + 1];
      const z = interleaved ? position.getZ(i) : posArr[i * 3 + 2];
      vec.set(x, y, z);
      if (transform) vec.applyMatrix4(matrix);
      worldPositions[i * 3] = vec.x;
      worldPositions[i * 3 + 1] = vec.y;
      worldPositions[i * 3 + 2] = vec.z;
    }
  }

  let worldBounds = bounds;
  if (transform) {
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (let i = 0; i < vertexCount; i++) {
      const x = worldPositions[i * 3], y = worldPositions[i * 3 + 1], z = worldPositions[i * 3 + 2];
      if (x < minX) minX = x; if (x > maxX) maxX = x;
      if (y < minY) minY = y; if (y > maxY) maxY = y;
      if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
    }
    worldBounds = { minX, maxX, minY, maxY, minZ, maxZ };
  }

  const indexArr = index?.array ?? null;
  const triCount = index ? index.count / 3 : vertexCount / 3;

  function sampleY(x, z) {
    if (
      x < worldBounds.minX - BARYCENTRIC_EPS || x > worldBounds.maxX + BARYCENTRIC_EPS ||
      z < worldBounds.minZ - BARYCENTRIC_EPS || z > worldBounds.maxZ + BARYCENTRIC_EPS
    ) {
      return null;
    }
    let hitY = null;
    for (let t = 0; t < triCount; t++) {
      const ia = (indexArr ? indexArr[t * 3] : t * 3) * 3;
      const ib = (indexArr ? indexArr[t * 3 + 1] : t * 3 + 1) * 3;
      const ic = (indexArr ? indexArr[t * 3 + 2] : t * 3 + 2) * 3;
      const ax = worldPositions[ia], az = worldPositions[ia + 2];
      const bx = worldPositions[ib], bz = worldPositions[ib + 2];
      const cx = worldPositions[ic], cz = worldPositions[ic + 2];

      const triMinX = Math.min(ax, bx, cx), triMaxX = Math.max(ax, bx, cx);
      if (x < triMinX - BARYCENTRIC_EPS || x > triMaxX + BARYCENTRIC_EPS) continue;
      const triMinZ = Math.min(az, bz, cz), triMaxZ = Math.max(az, bz, cz);
      if (z < triMinZ - BARYCENTRIC_EPS || z > triMaxZ + BARYCENTRIC_EPS) continue;

      const v0x = cx - ax, v0z = cz - az;
      const v1x = bx - ax, v1z = bz - az;
      const v2x = x - ax, v2z = z - az;
      const denom = v0x * v1z - v1x * v0z;
      if (Math.abs(denom) < 1e-10) continue;

      const u = (v2x * v1z - v1x * v2z) / denom;
      const v = (v0x * v2z - v2x * v0z) / denom;
      const w = 1 - u - v;
      if (u >= -BARYCENTRIC_EPS && v >= -BARYCENTRIC_EPS && w >= -BARYCENTRIC_EPS) {
        const y = w * worldPositions[ia + 1] + v * worldPositions[ib + 1] + u * worldPositions[ic + 1];
        if (hitY == null || y > hitY) hitY = y;
      }
    }
    return hitY;
  }

  return { sampleY, bounds: worldBounds };
}

function resolveSampler(sampler, mission, obstacles, label) {
  let rawSampler = sampler;
  if (rawSampler == null) {
    rawSampler = createTerrainSampler(mission, obstacles);
  }
  let sampleFn = null;
  let samplerLayout = null;
  if (typeof rawSampler === 'function') {
    sampleFn = rawSampler;
  } else if (rawSampler && typeof rawSampler.sample === 'function') {
    sampleFn = rawSampler.sample;
    samplerLayout = rawSampler.layout ?? null;
  } else {
    failInvariant(`${label}: sampler must be a function(x, z) or { sample(x, z) }`);
  }

  const land = samplerLayout?.land
    ?? (mission?.mapKind ? getMapLayout(mission.mapKind, mission.base)?.land : null)
    ?? [];

  function sampleY(x, z) {
    const out = sampleFn(x, z);
    return typeof out === 'number' ? out : out?.y;
  }

  return { sampleY, land };
}

function edgeSeparationXZ(point, obstacle) {
  const dx = Math.max(0, Math.abs(point.x - obstacle.x) - (obstacle.w ?? 0) * 0.5);
  const dz = Math.max(0, Math.abs(point.z - obstacle.z) - (obstacle.d ?? 0) * 0.5);
  return Math.hypot(dx, dz);
}

function rectSeparationXZ(rect, obstacle) {
  const rw = rect.axis === 'x' ? rect.length : (rect.width ?? rect.w ?? 0);
  const rd = rect.axis === 'z' ? rect.length : (rect.width ?? rect.d ?? 0);
  const dx = Math.max(0, Math.abs(rect.x - obstacle.x) - ((obstacle.w ?? 0) + rw) * 0.5);
  const dz = Math.max(0, Math.abs(rect.z - obstacle.z) - ((obstacle.d ?? 0) + rd) * 0.5);
  return Math.hypot(dx, dz);
}

function platformRouteSamples(platform) {
  const path = platform?.path;
  if (!Array.isArray(path) || path.length === 0) return [];
  const loop = Boolean(platform.loop);
  const speed = Math.max(0.1, Number(platform.speed) || 1);
  let length = 0;
  const distances = [];
  const segCount = loop ? path.length : path.length - 1;
  for (let i = 0; i < segCount; i++) {
    distances.push(length);
    const a = path[i], b = path[(i + 1) % path.length];
    length += Math.hypot(b.x - a.x, b.z - a.z);
  }
  if (length <= 0) return [path[0]];
  const period = length * (loop ? 1 : 2) / speed;
  const steps = Math.max(4, Math.ceil(length * (loop ? 1 : 2) * 2));
  const times = Array.from({ length: steps + 1 }, (_, i) => period * i / steps);
  for (const d of [...distances, length]) {
    const t = d / speed;
    times.push(t);
    if (!loop) times.push(period - t);
  }
  return times.map(t => samplePlatform(platform, t));
}

function isInsideLandStyle(land, x, z, style) {
  return land.some(
    r => r.style === style && Math.abs(x - r.x) <= r.w * 0.5 && Math.abs(z - r.z) <= r.d * 0.5
  );
}

function findInstanceBottomY(world, meshName, tx, tz, minWidth) {
  const inst = world?.group?.getObjectByName?.(meshName);
  if (!inst || typeof inst.getMatrixAt !== 'function') return null;
  const mat4 = new THREE.Matrix4();
  const pos = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  const scale = new THREE.Vector3();
  for (let i = 0; i < inst.count; i++) {
    inst.getMatrixAt(i, mat4);
    mat4.decompose(pos, quat, scale);
    if (Math.abs(pos.x - tx) < 0.5 && Math.abs(pos.z - tz) < 0.5 && scale.x >= minWidth) {
      return pos.y - scale.y * 0.5;
    }
  }
  return null;
}

function computeClearances(world, mission) {
  const obstacles = Array.isArray(world?.obstacles) ? world.obstacles : [];
  const base = mission?.base;
  if (!base || !Number.isFinite(base.x) || !Number.isFinite(base.z)) {
    failInvariant(`${mission?.name ?? 'mission'}: mission.base must have finite x/z coordinates`);
  }

  let baseClearanceMeters = Infinity;
  const baseVerticalFloor = (base.y ?? 1.5) + HULL_CLEARANCE;
  for (const o of obstacles) {
    if (o.h > baseVerticalFloor && ((o.bottom ?? -Infinity) < 22 || o.h > TALL_OBSTACLE_HEIGHT)) {
      baseClearanceMeters = Math.min(baseClearanceMeters, edgeSeparationXZ(base, o));
    }
  }
  if (world?.runway) {
    for (const o of obstacles) {
      if (o.h > TALL_OBSTACLE_HEIGHT) {
        baseClearanceMeters = Math.min(baseClearanceMeters, rectSeparationXZ(world.runway, o));
      }
    }
  }

  let minSiteClearanceMeters = Infinity;
  const sites = Array.isArray(mission?.sites) ? mission.sites : [];
  for (const site of sites) {
    const points = site.platform ? platformRouteSamples(site.platform) : [site];
    for (const pt of points) {
      for (const o of obstacles) {
        if (o.h > TALL_OBSTACLE_HEIGHT) {
          minSiteClearanceMeters = Math.min(minSiteClearanceMeters, edgeSeparationXZ(pt, o));
        }
      }
    }
    if (!site.platform) {
      for (const o of obstacles) {
        if (o.h > (site.y ?? 0) + 3.0 && (o.bottom ?? -Infinity) < Math.max(22, (site.y ?? 0) + 9.3)) {
          const sep = edgeSeparationXZ(site, o);
          if (sep < 3.0) {
            minSiteClearanceMeters = Math.min(minSiteClearanceMeters, sep);
          }
        }
      }
    }
  }

  return { baseClearanceMeters, minSiteClearanceMeters };
}

function computePadElevationErrors(world, mission, land, meshSampler, sampleY) {
  const errors = [];
  const base = mission.base;
  const pads = [
    {
      label: 'base',
      x: base.x,
      z: base.z,
      y: base.y,
      groundY: base.groundY,
      isBase: true,
      offshore: isInsideLandStyle(land, base.x, base.z, 'carrier')
    },
    ...(mission.sites ?? [])
      .map((s, index) => ({ s, index }))
      .filter(({ s }) => !s.platform)
      .map(({ s, index }) => ({
        label: `site-${index}`,
        x: s.x,
        z: s.z,
        y: s.y,
        groundY: s.groundY,
        isBase: false,
        offshore: isInsideLandStyle(land, s.x, s.z, 'platform')
      }))
  ];

  for (const pad of pads) {
    const samplerY = sampleY(pad.x, pad.z);
    if (!Number.isFinite(samplerY)) {
      errors.push({
        label: pad.label,
        x: pad.x,
        z: pad.z,
        expectedY: DEFAULT_LAND_GROUND_Y,
        actualY: samplerY,
        delta: Infinity,
        reason: 'non-finite sampler elevation'
      });
      continue;
    }

    if (meshSampler != null) {
      const meshY = meshSampler.sampleY(pad.x, pad.z);
      if (!Number.isFinite(meshY)) {
        errors.push({
          label: pad.label,
          x: pad.x,
          z: pad.z,
          expectedY: samplerY,
          actualY: null,
          delta: Infinity,
          reason: 'pad outside terrain mesh footprint'
        });
        continue;
      }
      const centerDelta = Math.abs(meshY - samplerY);
      if (centerDelta > PAD_ELEVATION_TOLERANCE) {
        errors.push({
          label: pad.label,
          x: pad.x,
          z: pad.z,
          expectedY: samplerY,
          actualY: meshY,
          delta: centerDelta,
          reason: 'terrainMesh vs sampler elevation delta exceeds 0.12m'
        });
        continue;
      }

      const b = meshSampler.bounds;
      for (const [dx, dz] of [[2.5, 0], [-2.5, 0], [0, 2.5], [0, -2.5]]) {
        const qx = pad.x + dx, qz = pad.z + dz;
        if (qx < b.minX || qx > b.maxX || qz < b.minZ || qz > b.maxZ) continue;
        const rimSamplerY = sampleY(qx, qz);
        if (!Number.isFinite(rimSamplerY) || Math.abs(rimSamplerY - samplerY) > 0.01) continue;
        const rimMeshY = meshSampler.sampleY(qx, qz);
        if (!Number.isFinite(rimMeshY) || Math.abs(rimMeshY - rimSamplerY) > PAD_ELEVATION_TOLERANCE) {
          errors.push({
            label: pad.label,
            x: qx,
            z: qz,
            expectedY: rimSamplerY,
            actualY: rimMeshY,
            delta: Number.isFinite(rimMeshY) ? Math.abs(rimMeshY - rimSamplerY) : Infinity,
            reason: 'pad footprint terrainMesh vs sampler delta exceeds 0.12m'
          });
          break;
        }
      }
    }

    if (!pad.offshore) {
      let structuralGroundY = Number.isFinite(pad.groundY) ? pad.groundY : null;
      if (structuralGroundY == null && world?.group) {
        structuralGroundY = pad.isBase
          ? findInstanceBottomY(world, 'box:sidewalk', pad.x, pad.z, 20)
          : findInstanceBottomY(world, 'box:building', pad.x, pad.z, 12);
      }
      if (structuralGroundY == null && (meshSampler == null || mission.base?.y === 1.5)) {
        structuralGroundY = DEFAULT_LAND_GROUND_Y;
      }
      if (structuralGroundY != null) {
        const groundDelta = Math.abs(samplerY - structuralGroundY);
        if (groundDelta > PAD_ELEVATION_TOLERANCE) {
          errors.push({
            label: pad.label,
            x: pad.x,
            z: pad.z,
            expectedY: structuralGroundY,
            actualY: samplerY,
            delta: groundDelta,
            reason: 'pad sampler elevation delta vs ground exceeds 0.12m'
          });
        }
      }
    }
  }

  return errors;
}

/**
 * Validates mission navigability across home base approach clearance (>= 10.4m),
 * rescue site tall obstacle clearance (>= 12.4m), and pad elevation alignment
 * against terrainMesh and sampler(x, z) (<= 0.12m).
 */
export function validateMissionNavigability(world, mission, terrainMesh, sampler) {
  if (!mission || typeof mission !== 'object') {
    failInvariant('validateMissionNavigability: mission is required');
  }
  const label = mission.name || mission.mapKind || 'mission';
  const obstacles = Array.isArray(world?.obstacles) ? world.obstacles : [];
  const { sampleY, land } = resolveSampler(sampler, mission, obstacles, label);
  const meshSampler = buildTerrainHeightSampler(terrainMesh, `${label} terrain`);

  const { baseClearanceMeters, minSiteClearanceMeters } = computeClearances(world, mission);
  const padElevationErrors = computePadElevationErrors(world, mission, land, meshSampler, sampleY);

  const failures = [];
  if (baseClearanceMeters < BASE_CLEARANCE_MIN) {
    failures.push(`home base clearance ${baseClearanceMeters.toFixed(2)}m < ${BASE_CLEARANCE_MIN}m`);
  }
  if (minSiteClearanceMeters < SITE_CLEARANCE_MIN) {
    failures.push(`rescue site clearance ${minSiteClearanceMeters.toFixed(2)}m < ${SITE_CLEARANCE_MIN}m`);
  }
  if (padElevationErrors.length > 0) {
    const first = padElevationErrors[0];
    failures.push(
      `pad elevation delta ${Number.isFinite(first.delta) ? first.delta.toFixed(3) : first.delta}m > ${PAD_ELEVATION_TOLERANCE}m at ${first.label} (${first.x}, ${first.z})`
    );
  }
  if (failures.length > 0) {
    failInvariant(`${label}: ${failures.join('; ')}`, {
      actual: { baseClearanceMeters, minSiteClearanceMeters, padElevationErrors }
    });
  }

  return { baseClearanceMeters, minSiteClearanceMeters, padElevationErrors };
}
