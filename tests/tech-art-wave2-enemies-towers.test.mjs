import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import * as THREE from 'three';

import { createOrdinaryAirframe } from '../src/ordinary-airframes.js';
import { createRoleEnemy } from '../src/dynamic-models.js';
import {
  MODULAR_TOWER_PROP_BY_BIOME,
  createRooftopKitbash,
} from '../src/rooftop-kitbash.js';
import { MISSIONS } from '../src/config.js';
import { createWorld } from '../src/world.js';
import { parseGlbBinary } from '../dev/validate-assets.mjs';

const ROOT_DIR = path.resolve(new URL('..', import.meta.url).pathname);

test('GFX-018 ordinary-airframes and dynamic-models replace UFO saucers with grounded military-SAR rotorcraft and relay masts', () => {
  for (const type of ['drone', 'shield']) {
    const airframe = createOrdinaryAirframe(type);
    assert.equal(airframe.userData.forward, '-Z');
    assert.equal(airframe.userData.silhouetteClass, 'ducted-rotorcraft');
    assert.equal(/saucer/i.test(airframe.name), false, `${type} label must not be a UFO saucer`);

    const hull = airframe.getObjectByName('hull');
    assert.ok(hull, `${type} missing hull`);
    hull.geometry.computeBoundingBox();
    const bb = hull.geometry.boundingBox;
    const spanX = bb.max.x - bb.min.x;
    const spanZ = bb.max.z - bb.min.z;
    // Grounded twin-ducted / quad-ducted airframe has asymmetric fuselage length vs wingspan, not a circular disc
    assert.ok(spanX > 3.0 && spanZ > 2.4, `${type} bounds too small: ${spanX} x ${spanZ}`);
    assert.ok(Math.abs(spanX - spanZ) > 0.25, `${type} must not have axisymmetric saucer planform`);
    airframe.userData.dispose();
  }

  const jammer = createRoleEnemy('jammer', true);
  assert.equal(jammer.userData.enemyType, 'jammer');
  jammer.userData.dispose();

  const pylon = createRoleEnemy('pylon', true);
  assert.equal(pylon.userData.enemyType, 'pylon');
  let hasOctaCrystal = false;
  pylon.traverse(o => {
    if (o.isMesh && o.material?.color?.getHexString?.() === '76f8ff') {
      hasOctaCrystal = true;
    }
  });
  assert.equal(hasOctaCrystal, false, 'pylon fallback must not use unlit cyan crystal');
  pylon.userData.dispose();
});

test('GFX-018 all 7 Cycles-baked enemy GLBs have grounded proportions, sidecar PBR, KHR_mesh_quantization, and TEXCOORD_1', async () => {
  const enemySlugs = [
    'enemy-interceptor',
    'enemy-gunship',
    'enemy-drone',
    'enemy-flak',
    'enemy-jammer',
    'enemy-dropship',
    'enemy-pylon',
  ];
  for (const slug of enemySlugs) {
    const rel = `public/atlas/enemies/${slug}.glb`;
    const buf = await fs.readFile(path.join(ROOT_DIR, rel));
    const info = parseGlbBinary(buf, rel);
    assert.equal(info.valid, true, `${rel} invalid`);
    assert.equal(info.usesQuantization, true, `${rel} missing KHR_mesh_quantization`);
    assert.equal(info.hasAtlasPbr, true, `${rel} missing sidecar PBR`);
    assert.equal(info.hasTexcoord1, true, `${rel} missing TEXCOORD_1 UV2`);
    assert.ok(info.triangles >= 700 && info.triangles <= 2200, `${rel} tris=${info.triangles} out of range`);
  }
});

test('GFX-005 & GFX-013 modular rooftop & biome tower GLBs bake with TEXCOORD_1 and mount cleanly via createRooftopKitbash', async () => {
  assert.deepEqual(MODULAR_TOWER_PROP_BY_BIOME, {
    citadel: 'prop-bastion-tower',
    wildfire: 'prop-lookout-tower',
    volcano: 'prop-cooling-tower',
    harbor: 'prop-fuel-manifold',
  });

  const requiredArchProps = [
    'roof-hvac',
    'roof-tank',
    'roof-penthouse',
    'roof-dish',
    'prop-bastion-tower',
    'prop-lookout-tower',
    'prop-cooling-tower',
    'prop-fuel-manifold',
  ];

  for (const slug of requiredArchProps) {
    const rel = `public/atlas/props/${slug}.glb`;
    const buf = await fs.readFile(path.join(ROOT_DIR, rel));
    const info = parseGlbBinary(buf, rel);
    assert.equal(info.valid, true, `${rel} invalid`);
    assert.equal(info.usesQuantization, true, `${rel} missing KHR_mesh_quantization`);
    assert.equal(info.hasAtlasPbr, true, `${rel} missing sidecar PBR`);
    assert.equal(info.hasTexcoord1, true, `${rel} missing TEXCOORD_1 lightmap UV channel`);
    assert.ok(Math.max(...info.bboxSizeM) < 12.5, `${rel} exceeds 12.5m span: ${info.bboxSizeM}`);
    if (slug.startsWith('prop-')) {
      assert.ok(Math.abs(info.bboxMinM[1]) < 0.08, `${rel} should rest grounded near y=0 (minY=${info.bboxMinM[1]})`);
      assert.ok(info.triangles >= 850 && info.triangles <= 2400, `${rel} tris=${info.triangles} out of range`);
    }
  }

  // Verify createRooftopKitbash upgrades biome modular tower props on HIGH/MEDIUM when loader is provided
  const citadelMission = MISSIONS.find(m => m.mapKind === 'citadel');
  const world = createWorld(new THREE.Scene(), citadelMission);
  const loadedUrls = [];
  const kitbash = createRooftopKitbash(world, citadelMission, {
    loader: async url => {
      loadedUrls.push(url);
      const scene = new THREE.Group();
      scene.add(new THREE.Mesh(new THREE.BoxGeometry(2, 5, 2), new THREE.MeshStandardMaterial()));
      return { scene };
    },
  });

  assert.equal(await kitbash.userData.modularPropsReady, true);
  assert.ok(loadedUrls.includes('/atlas/props/prop-bastion-tower.glb'));
  const mountedTower = kitbash.children.find(c => c.userData?.atlasPropKey === 'prop-bastion-tower');
  assert.ok(mountedTower?.isInstancedMesh, 'expected instanced modular bastion tower mesh');
  assert.ok(mountedTower.count >= 1);

  kitbash.userData.update(1.0, { x: 0, y: 12, z: 0 }, { x: 1, z: 0 }, 'low', false);
  assert.equal(mountedTower.visible, false, 'low tier hides modular tower instanced mesh');
  kitbash.userData.update(1.5, { x: 0, y: 12, z: 0 }, { x: 1, z: 0 }, 'high', false);
  assert.equal(mountedTower.visible, true);

  kitbash.userData.dispose();
  kitbash.userData.dispose();
  world.dispose();
});
