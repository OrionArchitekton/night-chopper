import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import * as THREE from 'three';
import { MISSIONS } from '../src/config.js';
import { createWorld } from '../src/world.js';
import { createSurfacePolish } from '../src/surface-polish.js';

function makeRealMissionWorld() {
  const scene = new THREE.Scene();
  const mission = MISSIONS[0];
  const world = createWorld(scene, mission);
  return { mission, world };
}

test('createSurfacePolish upgrades all 4 instanced rooftop props from /atlas/props/*.glb and disposes cleanly', async () => {
  const loadedUrls = [];
  const loader = async (url) => {
    loadedUrls.push(url);
    const scene = new THREE.Group();
    const geo = new THREE.BoxGeometry(0.9, 0.9, 0.9);
    const mat = new THREE.MeshStandardMaterial({ color: '#778899' });
    scene.add(new THREE.Mesh(geo, mat));
    return { scene };
  };

  const { mission, world } = makeRealMissionWorld();
  const polish = createSurfacePolish(world, mission, { loader });
  const results = await polish.userData.rooftopReady;

  assert.deepEqual(results, [true, true, true, true]);
  assert.deepEqual(loadedUrls.sort(), [
    '/atlas/props/roof-dish.glb',
    '/atlas/props/roof-hvac.glb',
    '/atlas/props/roof-penthouse.glb',
    '/atlas/props/roof-tank.glb',
  ]);

  const upgraded = polish.children.filter((c) => c.userData?.atlasStatus === 'ready');
  assert.equal(upgraded.length, 4, 'expected all 4 instanced rooftop meshes to mark atlasStatus=ready');

  polish.userData.dispose();
  world.dispose?.();
});

test('compatibility mode skips rooftop GLB loading and view.js wires mouse-tracking helicopter chin turret', () => {
  const loadedUrls = [];
  const loader = async (url) => {
    loadedUrls.push(url);
    return { scene: new THREE.Group() };
  };

  const { mission, world } = makeRealMissionWorld();
  const compatPolish = createSurfacePolish(world, mission, { compatibility: true, loader });
  assert.equal(loadedUrls.length, 0, 'compatibility mode must not load rooftop GLBs');
  compatPolish.userData.dispose();
  world.dispose?.();

  const viewSrc = readFileSync(new URL('../src/view.js', import.meta.url), 'utf8');
  assert.match(viewSrc, /chinTurret\s*=\s*new THREE\.Group\(\)/, 'expected chinTurret gimbal in createUpgradeRig');
  assert.match(viewSrc, /p\.aimAngle\s*-\s*p\.angle/, 'expected chinTurret to track p.aimAngle relative to hull heading');
});
