import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { createRoleEnemy } from '../src/dynamic-models.js';

function fakeLoader(calls) {
  return async (url) => {
    calls.push(url);
    const scene = new THREE.Group();
    scene.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: '#778899' })));
    return { scene };
  };
}

test('Wave 8 special enemies (jammer, dropship, pylon) attach Cycles GLBs and preserve dynamic effects', async () => {
  const calls = [];
  const loader = fakeLoader(calls);

  const jammer = createRoleEnemy('jammer', false, { loader, quality: 'high' });
  const dropship = createRoleEnemy('dropship', false, { loader, quality: 'high' });
  const pylon = createRoleEnemy('pylon', false, { loader, quality: 'high' });
  await new Promise((r) => setTimeout(r, 15));

  assert.deepEqual(calls.sort(), [
    '/atlas/enemies/enemy-dropship.glb',
    '/atlas/enemies/enemy-jammer.glb',
    '/atlas/enemies/enemy-pylon.glb',
  ]);
  assert.equal(jammer.userData.atlasStatus, 'ready');
  assert.equal(dropship.userData.atlasStatus, 'ready');
  assert.equal(pylon.userData.atlasStatus, 'ready');
  assert.equal(jammer.userData.aura.visible, true, 'jammer EW aura must stay visible');
  assert.equal(jammer.userData.dome.visible, true, 'jammer EW dome must stay visible');
  assert.ok(dropship.userData.rotors.every((r) => r.visible), 'dropship rotor hubs must stay visible');

  jammer.userData.dispose?.();
  dropship.userData.dispose?.();
  pylon.userData.dispose?.();
});
