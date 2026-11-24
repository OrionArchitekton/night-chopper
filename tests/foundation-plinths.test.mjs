import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

import { MISSIONS } from '../src/config.js';
import { createWorld } from '../src/world.js';
import { createTerrainSampler } from '../src/terrain-mesh.js';
import { createFoundationPlinths } from '../src/foundation-plinths.js';
import {
  validateBufferGeometryInvariants,
  validateMissionNavigability
} from '../src/geometry-invariants.js';

function trackDisposals(root) {
  const counts = [];
  const seen = new Set();
  const spy = (label, target) => {
    if (!target || typeof target.dispose !== 'function' || seen.has(target)) return;
    seen.add(target);
    const entry = { label, count: 0 };
    counts.push(entry);
    const orig = target.dispose.bind(target);
    target.dispose = () => {
      entry.count += 1;
      return orig();
    };
  };

  root.traverse((obj) => {
    if (obj.isInstancedMesh) spy(`mesh:${obj.name || 'instanced'}`, obj);
    if (obj.geometry) spy(`geo:${obj.name || 'geo'}`, obj.geometry);
    const mats = Array.isArray(obj.material) ? obj.material : obj.material ? [obj.material] : [];
    for (const mat of mats) {
      spy(`mat:${mat.name || 'mat'}`, mat);
      for (const value of Object.values(mat)) {
        if (value?.isTexture) spy(`tex:${value.name || 'tex'}`, value);
      }
    }
  });
  return counts;
}

test('createFoundationPlinths stays within <= 2 draw calls, preserves obstacles, and passes invariants on all 10 missions', () => {
  for (const mission of MISSIONS) {
    const scene = new THREE.Scene();
    const world = createWorld(scene, mission, { texturedFacades: false });
    const sampler = createTerrainSampler(mission, world.obstacles);
    const beforeObstacles = JSON.stringify(world.obstacles);

    const plinths = createFoundationPlinths(world, mission, sampler, { quality: 'high' });
    assert.ok(plinths.group instanceof THREE.Group, `${mission.mapKind}: missing group`);
    assert.ok(plinths.stats.drawCalls <= 2, `${mission.mapKind}: drawCalls ${plinths.stats.drawCalls} > 2`);
    assert.ok(plinths.stats.plinthCount > 0, `${mission.mapKind}: expected >0 plinths`);
    assert.equal(plinths.stats.drawCalls, plinths.group.children.length, `${mission.mapKind}: drawCalls mismatch`);

    assert.equal(JSON.stringify(world.obstacles), beforeObstacles, `${mission.mapKind}: obstacles mutated`);

    const plinthMesh = plinths.group.getObjectByName('foundation-plinths-masonry');
    assert.ok(plinthMesh?.isInstancedMesh, `${mission.mapKind}: missing masonry InstancedMesh`);
    const plinthGeoCheck = validateBufferGeometryInvariants(plinthMesh.geometry, {
      label: `${mission.mapKind}:plinth-geo`,
      minTriangles: 12,
      requireUnitNormals: true,
      requireColors: true,
      boundsCheck: (b) => b.minX >= -0.51 && b.maxX <= 0.51 && b.minY >= -0.51 && b.maxY <= 0.51 && b.minZ >= -0.51 && b.maxZ <= 0.51
    });
    assert.ok(plinthGeoCheck.triangleCount >= 12, `${mission.mapKind}: expected closed plinth triangles`);

    // Verify every plinth instance embeds below sampler terrain around its footprint
    const m4 = new THREE.Matrix4();
    const p = new THREE.Vector3();
    const q = new THREE.Quaternion();
    const s = new THREE.Vector3();
    for (let i = 0; i < plinthMesh.count; i++) {
      plinthMesh.getMatrixAt(i, m4);
      m4.decompose(p, q, s);
      const bottomY = p.y - s.y * 0.5;
      const groundY = sampler.sample(p.x, p.z).y;
      assert.ok(bottomY <= groundY - 0.5, `${mission.mapKind}: plinth ${i} not embedded (${bottomY.toFixed(2)} vs ${groundY.toFixed(2)})`);
    }

    const aoMesh = plinths.group.getObjectByName('foundation-plinths-ao');
    if (aoMesh) {
      assert.ok(aoMesh.isInstancedMesh, `${mission.mapKind}: AO must be InstancedMesh`);
      assert.equal(aoMesh.material.blending, THREE.NormalBlending, `${mission.mapKind}: AO must use NormalBlending`);
      assert.ok(aoMesh.material.map?.isDataTexture, `${mission.mapKind}: AO needs in-memory DataTexture`);
      const aoGeoCheck = validateBufferGeometryInvariants(aoMesh.geometry, {
        label: `${mission.mapKind}:ao-geo`,
        minTriangles: 2,
        requireUnitNormals: true,
        boundsCheck: (b) => b.minX >= -0.51 && b.maxX <= 0.51 && b.minZ >= -0.51 && b.maxZ <= 0.51
      });
      assert.equal(aoGeoCheck.triangleCount, 2, `${mission.mapKind}: expected quad AO geometry`);
    }

    const nav = validateMissionNavigability(world, mission, null, sampler);
    assert.ok(nav.baseClearanceMeters >= 10.4, `${mission.mapKind}: base clearance < 10.4`);
    assert.ok(nav.minSiteClearanceMeters >= 12.4, `${mission.mapKind}: site clearance < 12.4`);
    assert.equal(nav.padElevationErrors.length, 0, `${mission.mapKind}: pad elevation errors`);

    const plinthCounters = trackDisposals(plinths.group);
    plinths.dispose();
    plinths.dispose();
    for (const c of plinthCounters) {
      assert.equal(c.count, 1, `${mission.mapKind}: ${c.label} disposed ${c.count} times on plinths double-dispose`);
    }

    const worldCounters = trackDisposals(world.group);
    world.dispose();
    world.dispose();
    for (const c of worldCounters) {
      assert.equal(c.count, 1, `${mission.mapKind}: ${c.label} disposed ${c.count} times on world double-dispose`);
    }
  }
});

test('createWorld embeds foundationPlinths cleanly and works across high/medium/low tiers with zero double-dispose', () => {
  for (const tier of ['high', 'medium', 'low']) {
    const mission = MISSIONS[0];
    const scene = new THREE.Scene();
    const world = createWorld(scene, mission, { texturedFacades: tier !== 'low' });
    assert.ok(world.foundationPlinths, `${tier}: world.foundationPlinths missing`);
    assert.ok(world.foundationPlinths.stats.drawCalls <= 2, `${tier}: drawCalls > 2`);
    assert.ok(world.group.getObjectByName('foundation-plinths'), `${tier}: not attached to world.group`);

    const counters = trackDisposals(world.group);
    world.dispose();
    world.dispose();
    for (const c of counters) {
      assert.equal(c.count, 1, `${tier}: ${c.label} disposed ${c.count} times`);
    }
    assert.equal(world.group.getObjectByName('foundation-plinths'), undefined, `${tier}: plinths not detached on dispose`);
  }
});

test('G-02 horizon collar bridges foreground rim cleanly across all 10 maps without pad/nav regressions', async () => {
  const { createWorldRemaster } = await import('../src/world-remaster.js');
  for (const mission of MISSIONS) {
    const scene = new THREE.Scene();
    const world = createWorld(scene, mission, { texturedFacades: false });
    const sampler = createTerrainSampler(mission, world.obstacles);
    const remaster = createWorldRemaster(world, mission);
    scene.add(remaster);

    const collar = remaster.getObjectByName('remaster-perimeter-terrain-collar');
    assert.ok(collar?.isMesh, `${mission.mapKind}: missing remaster-perimeter-terrain-collar`);
    const geoCheck = validateBufferGeometryInvariants(collar.geometry, {
      label: `${mission.mapKind}:collar-geo`,
      minTriangles: 100,
      requireUnitNormals: true,
      requireColors: true,
      boundsCheck: (b) => b.minY >= -30 && b.maxY <= 175
    });
    assert.ok(geoCheck.triangleCount > 100, `${mission.mapKind}: expected dense welded collar triangles`);

    const nav = validateMissionNavigability(world, mission, null, sampler);
    assert.ok(nav.baseClearanceMeters >= 10.4, `${mission.mapKind}: base clearance`);
    assert.ok(nav.minSiteClearanceMeters >= 12.4, `${mission.mapKind}: site clearance`);
    assert.equal(nav.padElevationErrors.length, 0, `${mission.mapKind}: pad elevation errors`);

    const remasterCounters = trackDisposals(remaster);
    remaster.userData.dispose();
    remaster.userData.dispose();
    for (const c of remasterCounters) {
      assert.equal(c.count, 1, `${mission.mapKind}: remaster ${c.label} disposed ${c.count} times`);
    }
    world.dispose();
  }
});

test('G-04 hex-tiling shaders distinguish high/medium vs low tiers cleanly and keep chunk fallback guards', async () => {
  const { applyEnvironmentSurfaces } = await import('../src/environment-surfaces.js');
  const { attachTerrainTransitionFinish } = await import('../src/terrain-transitions.js');
  const { getMapLayout } = await import('../src/map-layouts.js');

  for (const kind of ['harbor', 'canyon']) {
    const mission = MISSIONS.find((m) => m.mapKind === kind);
    const scene = new THREE.Scene();
    const world = createWorld(scene, mission, { texturedFacades: false });
    applyEnvironmentSurfaces(world, kind, { quality: 'high' });

    const groundMat = world.group.getObjectByName('box:ground').material;
    assert.equal(groundMat.userData.uDetailQuality.value, 1, `${kind}: high surface detail uniform should be 1`);

    const brokenShader = { vertexShader: 'void main(){}', fragmentShader: 'void main(){}', uniforms: {} };
    groundMat.onBeforeCompile(brokenShader);
    assert.equal(brokenShader.fragmentShader, 'void main(){}', `${kind}: missing chunks must preserve original shader`);

    const validShader = {
      vertexShader: 'varying vec2 vMapUv; varying vec2 vNormalMapUv; varying vec2 vRoughnessMapUv; void main(){ #include <begin_vertex> }',
      fragmentShader: 'uniform vec3 diffuse; varying vec2 vMapUv; void main(){ #include <map_fragment>\n#include <color_fragment>\n#include <roughnessmap_fragment>\n#include <normal_fragment_maps>\n }',
      uniforms: {}
    };
    groundMat.onBeforeCompile(validShader);
    assert.match(validShader.fragmentShader, /orionHexSample/, `${kind}: expected hex-tiling sampler in surface shader`);
    assert.match(validShader.fragmentShader, /orionMacroSplat/, `${kind}: expected macro splat in surface shader`);
    assert.equal(validShader.fragmentShader.includes('diffuseColor *= sampledDiffuseColor'), false);

    applyEnvironmentSurfaces(world, kind, { quality: 'low' });
    assert.equal(groundMat.userData.uDetailQuality.value, 0, `${kind}: low surface detail uniform should be 0`);
    world.dispose();
  }

  // Verify terrain-transitions hex tiling & fallback guard
  const tMat = new THREE.MeshStandardMaterial();
  tMat.customProgramCacheKey = () => 'base';
  tMat.onBeforeCompile = () => {};
  attachTerrainTransitionFinish(tMat, { kind: 'harbor', layout: getMapLayout('harbor'), quality: 'medium' });
  assert.equal(tMat.userData.uDetailQuality.value, 1);

  const ttValid = {
    vertexShader: 'varying vec2 vMapUv; void main(){ #include <begin_vertex> }',
    fragmentShader: 'void main(){ #include <map_fragment>\n#include <color_fragment>\n#include <roughnessmap_fragment>\n#include <normal_fragment_maps>\n }',
    uniforms: {}
  };
  tMat.onBeforeCompile(ttValid);
  assert.equal(tMat.userData.terrainTransitions.shaderReady, true);
  assert.match(ttValid.fragmentShader, /orionHexSample/);
  assert.equal(ttValid.fragmentShader.includes('diffuseColor *= sampledDiffuseColor'), false);
  tMat.dispose();
});

test('G-05 water surf foam, tagged vessel wake quads, and foliage wind sway respect tiers and reduceMotion', async () => {
  const { updateWater } = await import('../src/district-water.js');
  const { createFoliageCardCanopy } = await import('../src/foliage-cards.js');

  const harbor = MISSIONS[0];
  const scene = new THREE.Scene();
  const world = createWorld(scene, harbor, { texturedFacades: true });
  assert.ok(world.boatWakes?.group, 'harbor should build vessel wake group');
  assert.equal(world.boatWakes.group.userData.wake, true, 'wake group must carry userData.wake');
  assert.ok(world.boatWakes.mesh?.userData?.wake, 'wake InstancedMesh must carry userData.wake');
  assert.ok(world.boatWakes.stats.wakeCount > 0, 'harbor has moored boats requiring wakes');

  world.update(0.016, 2.5, 0);
  const waterMesh = world.group.getObjectByName('Animated open water');
  assert.ok(waterMesh.material.userData.districtWaterEnhanced, 'harbor water should be enhanced');
  assert.equal(waterMesh.material.uniforms.uWaterTime.value, 2.5);
  assert.equal(world.boatWakes.mesh.material.userData.uWakeTime.value, 2.5);

  updateWater(waterMesh.material, 4.0, { quality: 'low', reduceMotion: true });
  assert.equal(waterMesh.material.uniforms.uWaterDetail.value, 0);
  assert.equal(waterMesh.material.uniforms.uWaterTime.value, 0);

  world.dispose();

  const canopy = createFoliageCardCanopy({ obstacles: [] }, MISSIONS[4], createTerrainSampler(MISSIONS[4], []));
  assert.ok(canopy.uniforms.uSwayAmp, 'foliage canopy must expose uSwayAmp uniform');
  canopy.update(3.0, 0, -999, 0, 0, 1.0, 0.5, 'high', false);
  assert.equal(canopy.visible, true);
  assert.equal(canopy.uniforms.uSwayAmp.value, 1);

  canopy.update(3.0, 0, -999, 0, 0, 1.0, 0.5, 'medium', false);
  assert.equal(canopy.visible, true);
  assert.ok(canopy.uniforms.uSwayAmp.value > 0 && canopy.uniforms.uSwayAmp.value < 1);

  canopy.update(3.0, 0, -999, 0, 0, 1.0, 0.5, 'high', true);
  assert.equal(canopy.uniforms.uSwayAmp.value, 0, 'reduceMotion must zero foliage uSwayAmp');

  canopy.update(3.0, 0, -999, 0, 0, 1.0, 0.5, 'low', false);
  assert.equal(canopy.visible, false, 'low tier keeps canopy hidden per Slice B4b');
  assert.equal(canopy.uniforms.uSwayAmp.value, 0, 'low tier zeros uSwayAmp');

  const canopyCounters = trackDisposals(canopy);
  canopy.dispose();
  canopy.dispose();
  for (const c of canopyCounters) {
    assert.equal(c.count, 1, `canopy ${c.label} disposed ${c.count} times`);
  }
});
