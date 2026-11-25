import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { createWorld } from '../src/world.js';
import { createDestructibleMesh } from '../src/view.js';
import {
  ALL_LIVING_WORLD_PROP_KEYS,
  DESTRUCTIBLE_PROP_BY_KIND,
  VEHICLE_PROP_KEYS,
} from '../src/living-world-props.js';
import { MISSIONS } from '../src/config.js';

const REPO_ROOT = path.resolve(import.meta.dirname, '..');

function makeMockGlb(slug) {
  const scene = new THREE.Group();
  const geo = new THREE.BoxGeometry(1, 1, 1);
  const mat = new THREE.MeshStandardMaterial({ color: '#cccccc', roughness: 0.4, metalness: 0.3 });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = slug;
  scene.add(mesh);
  return { scene };
}

test('Wave 13 budget unlock: WOFF2 fonts replace TTF and legacy harbor sky is removed', () => {
  const displayWoff2 = path.join(REPO_ROOT, 'public/fonts/flight-display.woff2');
  const uiWoff2 = path.join(REPO_ROOT, 'public/fonts/flight-ui.woff2');
  assert.ok(fs.existsSync(displayWoff2), 'flight-display.woff2 must exist');
  assert.ok(fs.existsSync(uiWoff2), 'flight-ui.woff2 must exist');
  assert.ok(fs.statSync(displayWoff2).size < 32 * 1024, 'flight-display.woff2 should be compact');
  assert.ok(fs.statSync(uiWoff2).size < 32 * 1024, 'flight-ui.woff2 should be compact');
  assert.equal(fs.existsSync(path.join(REPO_ROOT, 'public/fonts/flight-display.ttf')), false);
  assert.equal(fs.existsSync(path.join(REPO_ROOT, 'public/fonts/flight-ui.ttf')), false);
  assert.equal(fs.existsSync(path.join(REPO_ROOT, 'src/textures/harbor-coastal-sky.webp')), false);

  const css = fs.readFileSync(path.join(REPO_ROOT, 'src/style.css'), 'utf8');
  assert.match(css, /flight-display\.woff2/);
  assert.match(css, /flight-ui\.woff2/);
  const html = fs.readFileSync(path.join(REPO_ROOT, 'index.html'), 'utf8');
  assert.match(html, /flight-display\.woff2/);
});

test('Wave 13 Atlas assets: all 9 living-world prop GLBs and sidecar PBR maps exist and are Node-parseable', () => {
  for (const key of ALL_LIVING_WORLD_PROP_KEYS) {
    const glbPath = path.join(REPO_ROOT, 'public/atlas/props', `${key}.glb`);
    assert.ok(fs.existsSync(glbPath), `Missing ${key}.glb`);
    const buf = fs.readFileSync(glbPath);
    assert.equal(buf.readUInt32LE(0), 0x46546c67, `${key}.glb must have glTF magic header`);
    assert.equal(buf.readUInt32LE(4), 2, `${key}.glb must be glTF v2`);
    const jsonLen = buf.readUInt32LE(12);
    const gltf = JSON.parse(buf.subarray(20, 20 + jsonLen).toString('utf8').trim());
    assert.equal((gltf.images || []).length, 0, `${key}.glb must have sidecar textures stripped for Node safety`);

    const resolveSidecarPath = (slot) => {
      const candidates = [
        path.join(REPO_ROOT, 'public/atlas/tex', `${key}-${slot}.webp`),
        path.join(REPO_ROOT, 'public/atlas/props/tex', `${key}-${slot}.webp`),
      ];
      return candidates.find((p) => fs.existsSync(p)) || candidates[0];
    };
    for (const slot of ['albedo', 'normal', 'orm']) {
      const sidecar = resolveSidecarPath(slot);
      assert.ok(fs.existsSync(sidecar), `Missing sidecar ${key}-${slot}.webp`);
      assert.ok(fs.statSync(sidecar).size > 512, `${key}-${slot}.webp should be non-empty`);
    }
    if (key !== 'prop-shipping-container') {
      const emissive = resolveSidecarPath('emissive');
      assert.ok(fs.existsSync(emissive), `Missing emissive sidecar ${key}-emissive.webp`);
    }
  }
});

test('createWorld upgrades Harbor street traffic, moored boats, and shipping containers cleanly', async () => {
  const requestedUrls = [];
  const propLoader = async (url) => {
    requestedUrls.push(url);
    return makeMockGlb(path.basename(url, '.glb'));
  };

  const scene = new THREE.Scene();
  const harbor = MISSIONS.find((m) => m.mapKind === 'harbor') || MISSIONS[0];
  const world = createWorld(scene, harbor, { texturedFacades: false, propLoader });
  const results = await world.livingWorldReady;
  assert.deepEqual(results, [true, true, true]);

  for (const key of VEHICLE_PROP_KEYS) {
    assert.ok(requestedUrls.includes(`/atlas/props/${key}.glb`), `Expected vehicle request ${key}`);
    const inst = world.group.getObjectByName(`atlas-traffic:${key}`);
    assert.ok(inst?.isInstancedMesh, `Expected instanced vehicle mesh for ${key}`);
    assert.equal(inst.userData.atlasStatus, 'ready');
  }

  assert.ok(requestedUrls.includes('/atlas/props/prop-harbor-tug.glb'));
  assert.ok(requestedUrls.includes('/atlas/props/prop-shipping-container.glb'));
  const containers = world.group.getObjectByName('atlas-shipping-containers');
  assert.ok(containers?.isInstancedMesh, 'Expected instanced shipping containers mesh');
  assert.equal(containers.count, 12);

  let tugMeshes = 0;
  world.group.traverse((o) => {
    if (o.name === 'atlas-harbor-tug') tugMeshes++;
  });
  assert.equal(tugMeshes, 2, 'Harbor stage should upgrade both moored boats');

  // Verify dynamic traffic matrix update runs cleanly without throwing
  world.update(0.1, 1.5, 0.2);
  world.dispose();
  assert.equal(world.group.getObjectByName('atlas-shipping-containers'), undefined);
});

test('createDestructibleMesh upgrades all 4 tactical kinds and disposes safely', async () => {
  for (const [kind, propKey] of Object.entries(DESTRUCTIBLE_PROP_BY_KIND)) {
    const urls = [];
    const loader = async (url) => {
      urls.push(url);
      return makeMockGlb(propKey);
    };
    const group = createDestructibleMesh(kind, { loader });
    const upgraded = await group.userData.atlasReady;
    assert.equal(upgraded, true, `${kind} should upgrade cleanly`);
    assert.deepEqual(urls, [`/atlas/props/${propKey}.glb`]);
    assert.equal(group.userData.atlasDestructibleKey, propKey);
    assert.equal(group.userData.atlasStatus, 'ready');
    assert.ok(group.userData.beacon, `${kind} keeps animated beacon`);
    if (kind === 'radar') assert.ok(group.userData.dish, 'radar keeps rotating dish');

    const primVisible = group.children.filter((c) => c.userData?.primitiveSilo && c.visible);
    assert.equal(primVisible.length, 0, `${kind} should hide primitive silo meshes after upgrade`);

    group.userData.dispose();
    assert.equal(group.getObjectByName(`atlas-destructible:${kind}`), undefined);
  }
});

test('createDestructibleMesh ignores late GLB resolution after dispose', async () => {
  let resolveLoad;
  const loader = () => new Promise((res) => { resolveLoad = res; });
  const group = createDestructibleMesh('fuel', { loader });
  group.userData.dispose();
  resolveLoad(makeMockGlb('prop-destructible-fuel'));
  const upgraded = await group.userData.atlasReady;
  assert.equal(upgraded, false);
  assert.equal(group.userData.atlasDestructibleMesh, undefined);
});
