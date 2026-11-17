import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { MISSIONS } from '../src/config.js';
import { createWorld } from '../src/world.js';
import { createSurfacePolish } from '../src/surface-polish.js';

test('all ten missions build finite 3D remaster scenery, support low/high quality, and dispose cleanly without network loads', t => {
  const attempts = [];
  const rejectRequest = url => { attempts.push(String(url)); throw new Error('unexpected asset request'); };
  t.mock.method(globalThis, 'fetch', rejectRequest);
  t.mock.method(THREE.DefaultLoadingManager, 'itemStart', rejectRequest);

  for (const mission of MISSIONS) {
    const scene = new THREE.Scene();
    const world = createWorld(scene, mission);
    const facadeMesh = world.group.getObjectByName('Ordinary building facades');
    assert.ok(facadeMesh.material.normalMap?.isTexture, `${mission.name}: facades need normalMap`);
    assert.ok(facadeMesh.material.roughnessMap?.isTexture, `${mission.name}: facades need roughnessMap`);
    assert.ok(facadeMesh.material.emissiveMap?.isTexture, `${mission.name}: facades need emissiveMap`);

    let worldReleases = 0;
    world.group.traverse(o => {
      o.geometry?.addEventListener('dispose', () => worldReleases++);
      o.material?.addEventListener('dispose', () => worldReleases++);
    });

    const polish = createSurfacePolish(world, mission);
    scene.add(polish);
    const remaster = polish.getObjectByName('World remaster / ' + mission.mapKind);
    assert.ok(remaster, `${mission.name}: remaster group missing`);
    assert.ok(remaster.children.some(c => c.name.startsWith('remaster-mountain-')), `${mission.name}: missing sculpted mountain range`);
    assert.ok(remaster.children.some(c => c.name === 'remaster-shore-rocks'), `${mission.name}: missing grounded shoreline rocks`);

    const owned = new Set();
    remaster.traverse(o => {
      if (o.isInstancedMesh) owned.add(o);
      if (o.geometry) {
        const pos = o.geometry.getAttribute('position');
        assert.ok(pos && pos.array.every(Number.isFinite), `${mission.name}: non-finite remaster geometry`);
        owned.add(o.geometry);
      }
      if (o.material) {
        owned.add(o.material);
        for (const val of Object.values(o.material)) if (val?.isTexture) owned.add(val);
      }
    });

    const counts = new Map();
    for (const r of owned) r.addEventListener('dispose', () => counts.set(r, (counts.get(r) || 0) + 1));

    polish.userData.update(1.5, { quality: 'low', reduceMotion: false });
    const highObjects = remaster.children.filter(c => c.userData.tier === 'high');
    assert.ok(highObjects.every(c => !c.visible), `${mission.name}: low quality should hide high-tier scenery`);

    polish.userData.update(3.0, { quality: 'high', reduceMotion: false });
    assert.ok(highObjects.every(c => c.visible), `${mission.name}: high quality should restore high-tier scenery`);

    polish.userData.dispose();
    polish.userData.dispose();
    assert.equal(remaster.parent, null);
    assert.equal(worldReleases, 0, `${mission.name}: remaster dispose must not touch world resources`);
    for (const r of owned) assert.equal(counts.get(r), 1, `${mission.name}: owned remaster resource leaked or double-disposed`);

    world.dispose();
  }
  assert.deepEqual(attempts, []);
});
