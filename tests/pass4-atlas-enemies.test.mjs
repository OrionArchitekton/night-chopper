import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { createRoleEnemy, attachAtlasEnemyModel } from '../src/dynamic-models.js';
import { createInterceptor } from '../src/interceptor-visual.js';

function fakeGltfLoader(calls) {
  return async (url) => {
    calls.push(url);
    const scene = new THREE.Group();
    scene.name = 'fake-enemy-scene';
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshStandardMaterial({ color: '#8899aa' })
    );
    scene.add(mesh);
    return { scene };
  };
}

test('attachAtlasEnemyModel mounts quantized enemy GLB and preserves shield child on shield enemies', async () => {
  const calls = [];
  const loader = fakeGltfLoader(calls);

  const shieldEnemy = createRoleEnemy('shield', false, { loader, quality: 'high' });
  await new Promise((r) => setTimeout(r, 10));

  assert.deepEqual(calls, ['/atlas/enemies/enemy-gunship.glb']);
  assert.equal(shieldEnemy.userData.atlasStatus, 'ready');
  assert.ok(shieldEnemy.userData.atlasModel, 'expected mounted atlas enemy model');
  assert.ok(shieldEnemy.userData.shield, 'expected shield barrier child preserved');
  assert.equal(shieldEnemy.userData.shield.parent, shieldEnemy);

  shieldEnemy.userData.dispose?.();
});

test('createInterceptor and createRoleEnemy route enemy archetypes to /atlas/enemies/*.glb and fall back cleanly', async () => {
  const calls = [];
  const loader = fakeGltfLoader(calls);

  const interceptor = createInterceptor(false, { loader, quality: 'high' });
  const drone = createRoleEnemy('drone', false, { loader, quality: 'high' });
  const flak = createRoleEnemy('flak', false, { loader, quality: 'high' });
  await new Promise((r) => setTimeout(r, 10));

  assert.ok(calls.includes('/atlas/enemies/enemy-interceptor.glb'));
  assert.ok(calls.includes('/atlas/enemies/enemy-drone.glb'));
  assert.ok(calls.includes('/atlas/enemies/enemy-flak.glb'));
  assert.equal(interceptor.userData.atlasStatus, 'ready');
  assert.equal(drone.userData.atlasStatus, 'ready');
  assert.equal(flak.userData.atlasStatus, 'ready');

  // Compatibility mode and low quality skip Atlas GLB loading
  const lowEnemy = createRoleEnemy('bomber', false, { loader, quality: 'low' });
  assert.notEqual(lowEnemy.userData.atlasStatus, 'ready');

  // Reject unknown enemy keys cleanly
  const ok = await attachAtlasEnemyModel(new THREE.Group(), 'not-an-enemy', { loader });
  assert.equal(ok, false);

  interceptor.userData.dispose?.();
  drone.userData.dispose?.();
  flak.userData.dispose?.();
  lowEnemy.userData.dispose?.();
});
