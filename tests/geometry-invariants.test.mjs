import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { MISSIONS } from '../src/config.js';
import { createWorld } from '../src/world.js';
import { createSculptedTerrain, createTerrainSampler } from '../src/terrain-mesh.js';
import {
  validateBufferGeometryInvariants,
  validateMissionNavigability
} from '../src/geometry-invariants.js';

function makeValidTriangleGeometry() {
  const geometry = new THREE.BufferGeometry();
  const positions = new Float32Array([
    0, 0, 0,
    1, 0, 0,
    0, 0, 1
  ]);
  const normals = new Float32Array([
    0, 1, 0,
    0, 1, 0,
    0, 1, 0
  ]);
  const colors = new Float32Array([
    0.2, 0.4, 0.6,
    0.3, 0.5, 0.7,
    0.4, 0.6, 0.8
  ]);
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.setIndex([0, 1, 2]);
  return geometry;
}

test('validateBufferGeometryInvariants validates finite indexed and non-indexed BufferGeometries and returns bounds', () => {
  const indexed = makeValidTriangleGeometry();
  const nonIndexed = new THREE.BoxGeometry(2, 4, 6).toNonIndexed();
  try {
    const resA = validateBufferGeometryInvariants(indexed, {
      label: 'unit-tri',
      minTriangles: 1,
      maxTriangles: 1,
      requireUnitNormals: true,
      requireColors: true,
      boundsCheck: b => b.min.x === 0 && b.max.x === 1 && b.max.z === 1
    });
    assert.equal(resA.triangleCount, 1);
    assert.equal(resA.vertexCount, 3);
    assert.deepEqual(resA.bounds.min, { x: 0, y: 0, z: 0 });
    assert.deepEqual(resA.bounds.max, { x: 1, y: 0, z: 1 });

    const resB = validateBufferGeometryInvariants(nonIndexed, {
      label: 'unit-box',
      minTriangles: 12,
      maxTriangles: 12,
      requireUnitNormals: true,
      requireColors: false,
      boundsCheck: b => Math.abs(b.size.x - 2) < 1e-6 && Math.abs(b.size.y - 4) < 1e-6 && Math.abs(b.size.z - 6) < 1e-6
    });
    assert.equal(resB.triangleCount, 12);
    assert.equal(resB.vertexCount, 36);
  } finally {
    indexed.dispose();
    nonIndexed.dispose();
  }
});

test('negative control: rejects NaN and Infinity vertex coordinates', () => {
  const nanGeo = makeValidTriangleGeometry();
  const infGeo = makeValidTriangleGeometry();
  try {
    nanGeo.attributes.position.array[4] = Number.NaN;
    assert.throws(
      () => validateBufferGeometryInvariants(nanGeo, { label: 'nan-pos' }),
      err => err instanceof assert.AssertionError && /position|non-finite|nan/i.test(err.message)
    );

    infGeo.attributes.position.array[2] = Number.POSITIVE_INFINITY;
    assert.throws(
      () => validateBufferGeometryInvariants(infGeo, { label: 'inf-pos' }),
      err => err instanceof assert.AssertionError && /position|non-finite/i.test(err.message)
    );
  } finally {
    nanGeo.dispose();
    infGeo.dispose();
  }
});

test('negative control: rejects degenerate zero-length, non-unit, and missing normals', () => {
  const zeroNorm = makeValidTriangleGeometry();
  const scaledNorm = makeValidTriangleGeometry();
  const missingNorm = makeValidTriangleGeometry();
  try {
    zeroNorm.attributes.normal.array.set([0, 0, 0], 3);
    assert.throws(
      () => validateBufferGeometryInvariants(zeroNorm, { label: 'zero-normal' }),
      err => err instanceof assert.AssertionError && /normal/i.test(err.message)
    );

    scaledNorm.attributes.normal.array.set([0, 2.5, 0], 0);
    assert.throws(
      () => validateBufferGeometryInvariants(scaledNorm, { label: 'scaled-normal' }),
      err => err instanceof assert.AssertionError && /normal/i.test(err.message)
    );

    missingNorm.deleteAttribute('normal');
    assert.throws(
      () => validateBufferGeometryInvariants(missingNorm, { label: 'missing-normal', requireUnitNormals: true }),
      err => err instanceof assert.AssertionError && /normal/i.test(err.message)
    );
  } finally {
    zeroNorm.dispose();
    scaledNorm.dispose();
    missingNorm.dispose();
  }
});

test('negative control: rejects out-of-range and invalid triangle indices', () => {
  const oobGeo = makeValidTriangleGeometry();
  const negGeo = makeValidTriangleGeometry();
  const shortGeo = makeValidTriangleGeometry();
  try {
    oobGeo.setIndex([0, 1, 99]);
    assert.throws(
      () => validateBufferGeometryInvariants(oobGeo, { label: 'oob-index' }),
      err => err instanceof assert.AssertionError && /index/i.test(err.message)
    );

    negGeo.setIndex(new THREE.BufferAttribute(new Int32Array([0, -1, 2]), 1));
    assert.throws(
      () => validateBufferGeometryInvariants(negGeo, { label: 'neg-index' }),
      err => err instanceof assert.AssertionError && /index/i.test(err.message)
    );

    shortGeo.setIndex([0, 1]);
    assert.throws(
      () => validateBufferGeometryInvariants(shortGeo, { label: 'non-tri-index' }),
      err => err instanceof assert.AssertionError && /index|triangle|multiple of 3/i.test(err.message)
    );
  } finally {
    oobGeo.dispose();
    negGeo.dispose();
    shortGeo.dispose();
  }
});

test('negative control: rejects missing colors when required and failing boundsCheck', () => {
  const geo = makeValidTriangleGeometry();
  try {
    geo.deleteAttribute('color');
    assert.throws(
      () => validateBufferGeometryInvariants(geo, { label: 'no-color', requireColors: true }),
      err => err instanceof assert.AssertionError && /color/i.test(err.message)
    );

    assert.throws(
      () => validateBufferGeometryInvariants(geo, {
        label: 'bad-bounds',
        boundsCheck: b => b.max.y > 10
      }),
      err => err instanceof assert.AssertionError && /bounds/i.test(err.message)
    );
  } finally {
    geo.dispose();
  }
});

test('validateMissionNavigability passes across all 10 campaign missions with sculpted terrain and sampler', () => {
  for (const mission of MISSIONS) {
    const world = createWorld(new THREE.Scene(), mission);
    const terrain = createSculptedTerrain(world, mission);
    const sampler = createTerrainSampler(mission, world.obstacles);
    try {
      const result = validateMissionNavigability(world, mission, terrain.mesh, sampler);
      assert.ok(result.baseClearanceMeters >= 10.4, `${mission.name}: base clearance ${result.baseClearanceMeters} < 10.4`);
      assert.ok(result.minSiteClearanceMeters >= 12.4, `${mission.name}: site clearance ${result.minSiteClearanceMeters} < 12.4`);
      assert.deepEqual(result.padElevationErrors, [], `${mission.name}: unexpected pad elevation errors`);
    } finally {
      terrain.dispose();
      world.dispose();
    }
  }
});

test('validateMissionNavigability supports function sampler(x, z) signature', () => {
  const mission = MISSIONS[0];
  const world = createWorld(new THREE.Scene(), mission);
  const terrain = createSculptedTerrain(world, mission);
  const samplerObj = createTerrainSampler(mission, world.obstacles);
  try {
    const result = validateMissionNavigability(
      world,
      mission,
      terrain.mesh,
      (x, z) => samplerObj.sample(x, z).y
    );
    assert.ok(result.baseClearanceMeters >= 10.4);
    assert.ok(result.minSiteClearanceMeters >= 12.4);
    assert.equal(result.padElevationErrors.length, 0);
  } finally {
    terrain.dispose();
    world.dispose();
  }
});

test('negative control: rejects sunken pad when terrainMesh or sampler elevation delta exceeds 0.12m', () => {
  const mission = MISSIONS[0];
  const world = createWorld(new THREE.Scene(), mission);
  const terrain = createSculptedTerrain(world, mission);
  const sampler = createTerrainSampler(mission, world.obstacles);
  try {
    // 1. Sunken sampler against intact terrain mesh at home base
    assert.throws(
      () => validateMissionNavigability(world, mission, terrain.mesh, (x, z) => {
        if (Math.hypot(x - mission.base.x, z - mission.base.z) < 5) return 0.5;
        return sampler.sample(x, z).y;
      }),
      err => err instanceof assert.AssertionError && /elevation|pad|0\.12/i.test(err.message)
    );

    // 2. Sunken terrain mesh vertices under rescue site 0 against intact sampler
    const site = mission.sites[0];
    const pos = terrain.mesh.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i), vz = pos.getZ(i);
      if (Math.hypot(vx - site.x, vz - site.z) < 4) {
        pos.setY(i, pos.getY(i) - 0.5);
      }
    }
    terrain.mesh.geometry.computeVertexNormals();
    assert.throws(
      () => validateMissionNavigability(world, mission, terrain.mesh, sampler),
      err => err instanceof assert.AssertionError && /elevation|pad|0\.12/i.test(err.message)
    );

    // 3. Sunken sampler when terrainMesh is omitted
    assert.throws(
      () => validateMissionNavigability(world, mission, null, (x, z) => {
        if (Math.hypot(x - site.x, z - site.z) < 4) return 0.4;
        return sampler.sample(x, z).y;
      }),
      err => err instanceof assert.AssertionError && /elevation|pad|0\.12/i.test(err.message)
    );
  } finally {
    terrain.dispose();
    world.dispose();
  }
});

test('negative control: rejects blocked home base (< 10.4m clearance) and blocked rescue site (< 12.4m clearance)', () => {
  const mission = MISSIONS[0];
  {
    const world = createWorld(new THREE.Scene(), mission);
    const terrain = createSculptedTerrain(world, mission);
    const sampler = createTerrainSampler(mission, world.obstacles);
    try {
      world.obstacles.push({
        x: mission.base.x + 8,
        z: mission.base.z,
        w: 2,
        d: 2,
        h: 22
      });
      assert.throws(
        () => validateMissionNavigability(world, mission, terrain.mesh, sampler),
        err => err instanceof assert.AssertionError && /base|clearance|10\.4/i.test(err.message)
      );
    } finally {
      terrain.dispose();
      world.dispose();
    }
  }

  {
    const world = createWorld(new THREE.Scene(), mission);
    const terrain = createSculptedTerrain(world, mission);
    const sampler = createTerrainSampler(mission, world.obstacles);
    try {
      world.obstacles.push({
        x: world.runway.x,
        z: world.runway.z,
        w: 4,
        d: 4,
        h: 22
      });
      assert.throws(
        () => validateMissionNavigability(world, mission, terrain.mesh, sampler),
        err => err instanceof assert.AssertionError && /base|clearance|10\.4/i.test(err.message)
      );
    } finally {
      terrain.dispose();
      world.dispose();
    }
  }

  {
    const world = createWorld(new THREE.Scene(), mission);
    const terrain = createSculptedTerrain(world, mission);
    const sampler = createTerrainSampler(mission, world.obstacles);
    try {
      const staticSite = mission.sites[0];
      world.obstacles.push({
        x: staticSite.x + 11,
        z: staticSite.z,
        w: 2,
        d: 2,
        h: 24
      });
      assert.throws(
        () => validateMissionNavigability(world, mission, terrain.mesh, sampler),
        err => err instanceof assert.AssertionError && /site|clearance|12\.4/i.test(err.message)
      );
    } finally {
      terrain.dispose();
      world.dispose();
    }
  }

  {
    const world = createWorld(new THREE.Scene(), mission);
    const terrain = createSculptedTerrain(world, mission);
    const sampler = createTerrainSampler(mission, world.obstacles);
    try {
      const movingSite = mission.sites.find(s => s.platform);
      const mid = movingSite.platform.path[0];
      world.obstacles.push({
        x: mid.x + 10,
        z: mid.z,
        w: 2,
        d: 2,
        h: 20
      });
      assert.throws(
        () => validateMissionNavigability(world, mission, terrain.mesh, sampler),
        err => err instanceof assert.AssertionError && /site|clearance|12\.4/i.test(err.message)
      );
    } finally {
      terrain.dispose();
      world.dispose();
    }
  }
});
