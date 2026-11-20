import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { MISSIONS, WORLD } from '../src/config.js';
import { createWorld } from '../src/world.js';
import { createSurfacePolish } from '../src/surface-polish.js';
import { createWorldRemaster } from '../src/world-remaster.js';

const EXPECTED_SIGNATURES = {
  harbor: ['remaster-perimeter-freighter', 'remaster-perimeter-structures', 'remaster-perimeter-conifers'],
  canal: ['remaster-perimeter-structures', 'remaster-perimeter-glows', 'remaster-perimeter-conifers'],
  islands: ['remaster-perimeter-buttes', 'remaster-perimeter-arches', 'remaster-perimeter-freighter', 'remaster-perimeter-turbine'],
  canyon: ['remaster-perimeter-buttes', 'remaster-perimeter-structures', 'remaster-perimeter-rocks-1'],
  snow: ['remaster-perimeter-structures', 'remaster-perimeter-conifers', 'remaster-perimeter-conifers-snow'],
  citadel: ['remaster-perimeter-arches', 'remaster-perimeter-cypress', 'remaster-perimeter-freighter'],
  rain: ['remaster-perimeter-structures', 'remaster-perimeter-trusses', 'remaster-perimeter-snags', 'remaster-perimeter-conifers'],
  wildfire: ['remaster-perimeter-conifers', 'remaster-perimeter-snags', 'remaster-perimeter-structures'],
  glacier: ['remaster-perimeter-icebergs', 'remaster-perimeter-radar-domes', 'remaster-perimeter-beacons'],
  volcano: ['remaster-perimeter-buttes', 'remaster-perimeter-lava-channels', 'remaster-perimeter-glows']
};

test('all ten missions build 360-degree perimeter art outside playable space, preserve colliders, and dispose cleanly', t => {
  const attempts = [];
  const rejectRequest = url => { attempts.push(String(url)); throw new Error('unexpected asset request'); };
  t.mock.method(globalThis, 'fetch', rejectRequest);
  t.mock.method(THREE.DefaultLoadingManager, 'itemStart', rejectRequest);

  const instanceMat = new THREE.Matrix4();
  const pos = new THREE.Vector3();
  const box = new THREE.Box3();

  for (const mission of MISSIONS) {
    const scene = new THREE.Scene();
    const world = createWorld(scene, mission);
    const beforeObstacles = structuredClone(world.obstacles);
    const directRemaster = createWorldRemaster(world, mission);
    assert.deepEqual(world.obstacles, beforeObstacles, `${mission.name}: world remaster & perimeter must not mutate flight obstacles`);
    directRemaster.userData.dispose();

    const polish = createSurfacePolish(world, mission);
    scene.add(polish);

    try {
      const remaster = polish.getObjectByName('World remaster / ' + mission.mapKind);
      assert.ok(remaster, `${mission.name}: missing remaster root`);

      const perimObjects = remaster.children.filter(c => c.name.startsWith('remaster-perimeter-'));
      assert.ok(perimObjects.length >= 3, `${mission.name}: expected perimeter layers`);

      for (const expectedName of EXPECTED_SIGNATURES[mission.mapKind]) {
        assert.ok(
          perimObjects.some(o => o.name === expectedName),
          `${mission.name}: missing signature perimeter object ${expectedName}`
        );
      }

      // Check 360-degree quadrant coverage & strict flight clearance
      const quadrants = new Set();
      for (const obj of perimObjects) {
        assert.ok(obj.userData.tier === 'all' || obj.userData.tier === 'high', `${mission.name}: ${obj.name} missing tier`);
        obj.updateMatrixWorld(true);
        if (obj.isInstancedMesh) {
          obj.geometry.computeBoundingBox();
          const geoBox = obj.geometry.boundingBox;
          for (let i = 0; i < obj.count; i++) {
            obj.getMatrixAt(i, instanceMat);
            pos.setFromMatrixPosition(instanceMat);
            assert.ok(Number.isFinite(pos.x) && Number.isFinite(pos.y) && Number.isFinite(pos.z));
            quadrants.add(`${pos.x >= 0 ? 'E' : 'W'}${pos.z >= 0 ? 'S' : 'N'}`);
            box.copy(geoBox).applyMatrix4(instanceMat);
            const insidePlayable = pos.x >= WORLD.minX && pos.x <= WORLD.maxX && pos.z >= WORLD.minZ && pos.z <= WORLD.maxZ;
            if (insidePlayable) {
              assert.ok(box.max.y < 1.5, `${mission.name}: ${obj.name} protrudes into playable airspace (${box.max.y.toFixed(2)})`);
            }
          }
        } else if (obj.isGroup) {
          const targets = obj.position.lengthSq() === 0 && obj.children.length ? obj.children : [obj];
          for (const target of targets) {
            target.getWorldPosition(pos);
            quadrants.add(`${pos.x >= 0 ? 'E' : 'W'}${pos.z >= 0 ? 'S' : 'N'}`);
            const insidePlayable = pos.x >= WORLD.minX && pos.x <= WORLD.maxX && pos.z >= WORLD.minZ && pos.z <= WORLD.maxZ;
            assert.equal(insidePlayable, false, `${mission.name}: perimeter group ${obj.name} must stay outside playable rect`);
          }
        }
      }
      assert.ok(quadrants.size >= 3, `${mission.name}: perimeter scenery must wrap around multiple sides, saw ${[...quadrants].join(',')}`);

      // Verify animation & low/high tier toggling run cleanly without errors
      polish.userData.update(0.5, { quality: 'low', reduceMotion: false });
      assert.ok(perimObjects.filter(o => o.userData.tier === 'high').every(o => !o.visible));
      polish.userData.update(2.5, { quality: 'high', reduceMotion: false });
      assert.ok(perimObjects.filter(o => o.userData.tier === 'high').every(o => o.visible));
      polish.userData.update(3.0, { quality: 'high', reduceMotion: true });
    } finally {
      polish.userData.dispose();
      world.dispose();
    }
  }
  assert.deepEqual(attempts, []);
});
