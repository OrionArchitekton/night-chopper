import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { MISSIONS } from '../src/config.js';
import { createWorld } from '../src/world.js';
import { createSculptedTerrain, createTerrainSampler } from '../src/terrain-mesh.js';
import { sampleTerrainCover, attachTerrainTransitionFinish } from '../src/terrain-transitions.js';
import { createBroadleafCanopyGeometry, createConiferCrownGeometry } from '../src/vegetation-geometry.js';
import { validateBufferGeometryInvariants, validateMissionNavigability } from '../src/geometry-invariants.js';

test('all ten foreground terrain shapes preserve finite geometry invariants, bounds, and pad navigability', () => {
  for (const mission of MISSIONS) {
    const world = createWorld(new THREE.Scene(), mission);
    const terrain = createSculptedTerrain(world, mission);
    const geometry = terrain.mesh.geometry;
    const sampler = createTerrainSampler(mission, world.obstacles);
    try {
      const stats = validateBufferGeometryInvariants(geometry, {
        label: `${mission.mapKind}-foreground-terrain`,
        minTriangles: 21850,
        maxTriangles: 21850,
        requireUnitNormals: true,
        requireColors: true,
        boundsCheck: b => (
          b.minX === -118 && b.maxX === 118 &&
          b.minZ === -100 && b.maxZ === 96 &&
          b.minY >= -20 && b.maxY <= 10
        )
      });
      assert.equal(stats.triangleCount, 21850);
      assert.equal(geometry.index.count / 3, 21850);
      assert.ok(geometry.attributes.terrainTransition.array.every(Number.isFinite));

      const nav = validateMissionNavigability(world, mission, terrain.mesh, sampler);
      assert.ok(nav.baseClearanceMeters >= 10.4);
      assert.ok(nav.minSiteClearanceMeters >= 12.4);
      assert.deepEqual(nav.padElevationErrors, []);
    } finally {
      terrain.dispose();
      world.dispose();
    }
  }
});

test('snow, exposed rock, vegetation and prepared ground receive distinct bounded coverage', () => {
  const flat = { x: 8, z: 19, normalY: 1, dLand: -8, dPad: 4, seed: 49 };
  for (const kind of ['snow', 'glacier']) {
    const resting = sampleTerrainCover({ ...flat, kind });
    const cliff = sampleTerrainCover({ ...flat, kind, normalY: .2, dLand: 1.5 });
    assert.ok(resting.snow > .8 && cliff.snow === 0, 'snow rests on gentle land, not exposed vertical rock');
    assert.ok(cliff.rock > resting.rock + .5);
  }
  for (const kind of MISSIONS.map(m => m.mapKind)) {
    const prepared = sampleTerrainCover({ ...flat, kind, dPad: -2 });
    assert.equal(prepared.sediment, 0, kind + ': dirt shoulder cannot enter prepared pad interior');
    assert.equal(prepared.plant, 0, kind + ': vegetation cannot enter prepared pad interior');
    for (let i = 0; i < 20; i++) {
      const sample = sampleTerrainCover({ ...flat, kind, x: i * 9, normalY: i / 19, dLand: i / 3 - 3 });
      for (const value of Object.values(sample)) assert.ok(value >= 0 && value <= 1 && Number.isFinite(value));
    }
  }
});

test('terrain finish uses the mission water level, preserves standard lighting, and does not color dry terrain wet', () => {
  for (const [kind, layout] of [['islands', { terrain: 'water', waterY: -3.2 }], ['canyon', { terrain: 'dry' }]]) {
    const material = new THREE.MeshStandardMaterial();
    const finish = attachTerrainTransitionFinish(material, { kind, layout });
    try {
      const shader = { vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
      material.onBeforeCompile(shader);
      assert.equal(material.userData.terrainTransitions.shaderReady, true);
      for (const chunk of ['lights_fragment_begin', 'tonemapping_fragment', 'colorspace_fragment'])
        assert.ok(shader.fragmentShader.includes('#include <' + chunk + '>'));
      assert.equal(material.userData.terrainTransitions.waterY, kind === 'islands' ? -3.2 : null);
      assert.ok(shader.fragmentShader.includes(kind === 'islands' ? 'smoothstep(-3.100, -2.380, vTerrainWorld.y)' : 'float terrainWet = 0.0'));
      assert.ok(!shader.fragmentShader.includes('diffuseColor *= sampledDiffuseColor'), 'mineral chroma is never directly multiplied into ground');
    } finally { finish.release(); material.dispose(); }
  }
});

test('terrain owns new mineral textures once and safely cancels pending loads', async () => {
  let image;
  const terrain = createSculptedTerrain({ obstacles: [] }, MISSIONS[3], { createImage: () => image = {} });
  const material = terrain.mesh.material, callback = image.onload;
  assert.ok(image.src.endsWith('copper-basin-rock.webp'));
  const releases = new Map(terrain.textures.map(texture => [texture, 0]));
  for (const texture of releases.keys()) texture.addEventListener('dispose', () => releases.set(texture, releases.get(texture) + 1));
  terrain.dispose(); terrain.dispose(); callback();
  assert.equal(await material.userData.textureReady, false);
  assert.equal(material.map, null);
  for (const count of releases.values()) assert.equal(count, 1);

  let loaded;
  const readyTerrain = createSculptedTerrain({ obstacles: [] }, MISSIONS[3], { createImage: () => loaded = {} });
  loaded.onload();
  assert.equal(await readyTerrain.mesh.material.userData.textureReady, true);
  assert.equal(readyTerrain.mesh.material.map.colorSpace, THREE.SRGBColorSpace);
  readyTerrain.dispose();
});

test('terrain can borrow a ready alpine texture without owning or reviving it', async () => {
  let settle;
  const texture = new THREE.Texture();
  const source = new THREE.MeshStandardMaterial();
  source.userData.textureReady = new Promise(resolve => settle = resolve);
  const terrain = createSculptedTerrain({ obstacles: [] }, MISSIONS[4], { mineralSource: source });
  source.map = texture; settle(true);
  assert.equal(await terrain.mesh.material.userData.textureReady, true);
  assert.equal(terrain.mesh.material.map, texture);
  assert.ok(!terrain.textures.includes(texture));
  let releases = 0; texture.addEventListener('dispose', () => releases++);
  terrain.dispose();
  assert.equal(releases, 0, 'the environment remains sole owner of the borrowed mineral');
  texture.dispose(); source.dispose();
  assert.equal(releases, 1);

  let late;
  const pendingSource = new THREE.MeshStandardMaterial();
  pendingSource.userData.textureReady = new Promise(resolve => late = resolve);
  const cancelled = createSculptedTerrain({ obstacles: [] }, MISSIONS[8], { mineralSource: pendingSource });
  cancelled.dispose(); pendingSource.map = new THREE.Texture(); late(true);
  await Promise.resolve();
  assert.equal(await cancelled.mesh.material.userData.textureReady, false);
  assert.equal(cancelled.mesh.material.map, null);
  pendingSource.map.dispose(); pendingSource.dispose();
});

test('replacement crowns remain deterministic inside primitive bounds at bounded triangle cost', () => {
  for (const [build, maximum, conifer] of [[createBroadleafCanopyGeometry, 280, false],
    [createConiferCrownGeometry, 148, true], [() => createConiferCrownGeometry({ snow: true }), 52, true]]) {
    const a = build(), b = build();
    try {
      assert.deepEqual(a.attributes.position.array, b.attributes.position.array);
      assert.deepEqual(a.attributes.normal.array, b.attributes.normal.array);
      assert.equal(a.attributes.position.count / 3, maximum);
      validateBufferGeometryInvariants(a, {
        label: a.userData.vegetation.kind,
        minTriangles: maximum,
        maxTriangles: maximum,
        requireUnitNormals: true,
        requireColors: true,
        boundsCheck: bounds => (
          Math.abs(bounds.minX) <= 1 && Math.abs(bounds.maxX) <= 1 &&
          Math.abs(bounds.minZ) <= 1 && Math.abs(bounds.maxZ) <= 1 &&
          Math.abs(bounds.minY) <= (conifer ? .500001 : 1) &&
          Math.abs(bounds.maxY) <= (conifer ? .500001 : 1)
        )
      });
      for (const attribute of Object.values(a.attributes)) assert.ok(attribute.array.every(Number.isFinite));
      const p = a.attributes.position, n = a.attributes.normal;
      for (let i = 0; i < p.count; i++) {
        assert.ok(Math.abs(p.getX(i)) <= 1 && Math.abs(p.getZ(i)) <= 1);
        assert.ok(Math.abs(p.getY(i)) <= (conifer ? .500001 : 1));
        assert.ok(Math.abs(Math.hypot(n.getX(i), n.getY(i), n.getZ(i)) - 1) < 1e-5);
      }
      if (a.userData.vegetation.kind === 'conifer-snow') {
        for (let i = 0; i < n.count; i++) assert.ok(n.getY(i) > 0, 'snow patches face upward');
      }
    } finally { a.dispose(); b.dispose(); }
  }
});
