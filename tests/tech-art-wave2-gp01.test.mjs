import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

import { GP01Assets } from '../src/gp01-assets.js';
import { getSharedMeshoptGltfLoader } from '../src/dynamic-models.js';
import { createHelicopter } from '../src/world.js';
import { isExistingKtx2Compliant } from '../dev/bake-ktx2-atlases.mjs';
import {
  UPGRADE_POD_KEYS,
  createAirframeUpgradeRig,
  attachAirframeUpgradeRig,
} from '../src/airframe-upgrades-visual.js';
import {
  SLING_POD_PROP_KEY,
  createSlingCargoPod,
} from '../src/sling-pod-visual.js';

const ROOT_DIR = path.resolve(new URL('..', import.meta.url).pathname);

async function loadRealGlb(url) {
  const bytes = await fs.readFile(path.join(ROOT_DIR, 'public', url.replace(/^\/+/, '')));
  return new GLTFLoader().parseAsync(
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
    ''
  );
}

test('isExistingKtx2Compliant invalidates stale KTX2 when source WebP mtime is newer', async () => {
  const srcWebpPath = path.join(ROOT_DIR, 'public/atlas/tex/harbor-hero-albedo.webp');
  const existingKtx2Path = path.join(ROOT_DIR, 'public/ktx2/harbor-hero-albedo.ktx2');
  const [srcBuf, ktx2Buf] = await Promise.all([
    fs.readFile(srcWebpPath),
    fs.readFile(existingKtx2Path),
  ]);

  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'nc-ktx2-mtime-'));
  const tmpKtx2 = path.join(tmpDir, 'harbor-hero-albedo.ktx2');
  try {
    await fs.writeFile(tmpKtx2, ktx2Buf);
    const oldTime = new Date(Date.now() - 60_000);
    await fs.utimes(tmpKtx2, oldTime, oldTime);
    const ktx2Stat = await fs.stat(tmpKtx2);

    const freshCheck = await isExistingKtx2Compliant(
      tmpKtx2,
      'harbor-hero-albedo',
      srcBuf,
      ktx2Stat.mtimeMs - 1000
    );
    assert.ok(freshCheck && freshCheck.bytes === ktx2Buf.length);

    const staleCheck = await isExistingKtx2Compliant(
      tmpKtx2,
      'harbor-hero-albedo',
      srcBuf,
      ktx2Stat.mtimeMs + 5000
    );
    assert.equal(staleCheck, false, 'newer source WebP mtime must trigger KTX2 re-encode');
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});

test('GP01Assets preserves 100% indexed VBOs and separates clearcoat paint, alloy metal, cockpit hardware, glass, and MFD', async () => {
  const defaultCache = new GP01Assets();
  assert.equal(typeof defaultCache.load, 'function');
  assert.equal(defaultCache.gltfLoader, getSharedMeshoptGltfLoader());
  defaultCache.dispose();

  const cache = new GP01Assets(loadRealGlb);
  for (const key of ['helicopter-niko', 'airplane-niko', 'boss-gunship']) {
    const actor = cache.create(key, createHelicopter());
    assert.equal(await actor.userData.ready, true);

    const template = cache.templates.get(key);
    assert.ok(template, `${key}: missing cached template`);

    let meshCount = 0;
    const liveMaterials = new Map();
    actor.userData.model.traverse(node => {
      if (!node.isMesh) return;
      meshCount++;
      assert.ok(
        node.geometry.index !== null,
        `${key}/${node.name}: expected indexed BufferGeometry (zero runtime toNonIndexed)`
      );
      const norm = node.geometry.getAttribute('normal');
      assert.ok(norm && norm.count > 0, `${key}/${node.name}: missing normals`);
      let maxNormLen = 0;
      for (let i = 0; i < Math.min(norm.count, 16); i++) {
        const len = Math.hypot(norm.getX(i), norm.getY(i), norm.getZ(i));
        if (len > maxNormLen) maxNormLen = len;
      }
      assert.ok(maxNormLen > 0.85, `${key}/${node.name}: normals collapsed (${maxNormLen})`);
      if (node.material) liveMaterials.set(node.material.name, node.material);
    });
    assert.ok(meshCount >= 4, `${key}: expected multi-slot meshes`);

    if (!key.startsWith('boss')) {
      const paintName = key === 'helicopter-niko' ? 'Sunbird marigold' : 'Flight amber';
      const paint = liveMaterials.get(paintName);
      assert.ok(paint?.isMeshPhysicalMaterial, `${key}: ${paintName} should be clearcoat physical paint`);
      assert.ok(paint.clearcoat >= 0.78, `${key}: expected clearcoat >= 0.78`);
      assert.ok(paint.metalness <= 0.04, `${key}: expected dielectric paint metalness <= 0.04`);
      assert.equal(paint.userData.airframeFinish, 'paint');

      const hubName = key === 'helicopter-niko' ? 'main-rotor_HubAlloy' : 'Prop_HubAlloy';
      const hubMetal = liveMaterials.get(hubName);
      assert.ok(hubMetal, `${key}: ${hubName} must not be merged into composite paint`);
      assert.ok(hubMetal.metalness >= 0.85, `${key}: ${hubName} should be brushed metal >= 0.85`);
      assert.ok(hubMetal.roughness <= 0.34, `${key}: ${hubName} roughness <= 0.34`);
      assert.equal(hubMetal.userData.airframeFinish, 'metal');

      const seatFrame = liveMaterials.get('Seat_Frame');
      assert.ok(seatFrame, `${key}: Seat_Frame must exist`);
      assert.equal(Boolean(seatFrame.isMeshPhysicalMaterial), false, 'cockpit hardware must not get exterior clearcoat');
      assert.equal(seatFrame.userData.airframeFinish, 'cockpitHardware');
      assert.ok(seatFrame.roughness >= 0.62);

      const mfd = liveMaterials.get('Cockpit MFD');
      assert.ok(mfd, `${key}: Cockpit MFD must remain isolated`);
    } else {
      const alloy = liveMaterials.get('Machined alloy');
      const belly = liveMaterials.get('Carbon belly');
      assert.ok(alloy && belly, 'boss-gunship must keep Machined alloy separate from Carbon belly');
      assert.ok(alloy.metalness > belly.metalness + 0.15);
    }

    actor.userData.dispose();
  }
  cache.dispose();
});

test('GP01Assets streams shared PBR maps through KTX2 loader first with clean disposal', async () => {
  const requestedKtx2 = [];
  const mockKtx2Loader = {
    async loadAsync(url) {
      requestedKtx2.push(url);
      return new THREE.CompressedTexture(
        [{ data: new Uint8Array(16), width: 4, height: 4 }],
        4,
        4,
        THREE.RGBAFormat
      );
    },
  };

  const cache = new GP01Assets(loadRealGlb, { ktx2Loader: mockKtx2Loader });
  const actor = cache.create('helicopter-niko', createHelicopter());
  assert.equal(await actor.userData.ready, true);
  await new Promise(r => setTimeout(r, 15));

  assert.ok(requestedKtx2.includes('/ktx2/airframe-normal.ktx2'));
  assert.ok(requestedKtx2.includes('/ktx2/airframe-orm.ktx2'));
  assert.ok(requestedKtx2.includes('/ktx2/cockpit-mfd.ktx2'));

  let mfdMat = null;
  actor.userData.model.traverse(o => {
    if (o.material?.name === 'Cockpit MFD') mfdMat = o.material;
  });
  assert.ok(mfdMat?.emissiveMap?.isCompressedTexture, 'Cockpit MFD should receive KTX2 compressed texture');

  let disposedCount = 0;
  for (const entry of cache._pbrMaps.values()) {
    entry.texture?.addEventListener?.('dispose', () => disposedCount++);
  }
  actor.userData.dispose();
  cache.dispose();
  assert.ok(disposedCount >= 3, 'shared GP01 KTX2 PBR textures must dispose on cache.dispose()');
});

test('GAME-24 createAirframeUpgradeRig builds indexed 3D rank upgrade pods, toggles cleanly, and disposes idempotently', async () => {
  assert.deepEqual(UPGRADE_POD_KEYS, [
    'hoistBoom',
    'sensorRadome',
    'ventralArmor',
    'rocketPylons',
  ]);

  const rig = createAirframeUpgradeRig({ airframe: 'helicopter' });
  for (const key of UPGRADE_POD_KEYS) {
    const pod = rig.userData.pods[key];
    assert.ok(pod, `missing pod ${key}`);
    assert.equal(pod.visible, false, `${key} should start hidden at rank 0`);
    let hasIndexedMesh = false;
    pod.traverse(o => {
      if (o.isMesh) {
        hasIndexedMesh = true;
        assert.ok(o.geometry.index !== null, `${key} mesh must stay indexed`);
      }
    });
    assert.equal(hasIndexedMesh, true);
  }

  rig.userData.setUpgrades({ rank: 2 });
  assert.equal(rig.userData.pods.hoistBoom.visible, true);
  assert.equal(rig.userData.pods.sensorRadome.visible, true);
  assert.equal(rig.userData.pods.ventralArmor.visible, false);
  assert.equal(rig.userData.pods.rocketPylons.visible, false);

  rig.userData.setUpgrades({ rank: 4, hoistBoom: false });
  assert.equal(rig.userData.pods.hoistBoom.visible, false);
  assert.equal(rig.userData.pods.rocketPylons.visible, true);

  rig.userData.update(1.5, false);
  const scanYaw = rig.userData.radomeGimbal.rotation.y;
  assert.notEqual(scanYaw, 0);
  rig.userData.update(2.5, true);
  assert.equal(rig.userData.radomeGimbal.rotation.y, 0);

  const cache = new GP01Assets(loadRealGlb);
  const actor = cache.create('helicopter-niko', createHelicopter());
  await actor.userData.ready;
  const attached = attachAirframeUpgradeRig(actor, { rank: 3 });
  assert.equal(attached.userData.pods.ventralArmor.visible, true);
  actor.userData.dispose();
  assert.equal(attached.userData.disposed, true);
  rig.userData.dispose();
  rig.userData.dispose();
  cache.dispose();
});

test('GAME-02 createSlingCargoPod builds indexed 3D slung pod + Skyhook rig, upgrades from /atlas/props/prop-sling-pod.glb, and disposes cleanly', async () => {
  assert.equal(SLING_POD_PROP_KEY, 'prop-sling-pod');
  const requested = [];
  const mockGlbScene = new THREE.Group();
  const mockGeo = new THREE.BoxGeometry(1.6, 1.1, 2.2);
  const mockMat = new THREE.MeshStandardMaterial({ color: '#d87a3c', roughness: 0.48, metalness: 0.22 });
  mockGlbScene.add(new THREE.Mesh(mockGeo, mockMat));

  const pod = createSlingCargoPod({
    kind: 'skyhook',
    loader: async url => {
      requested.push(url);
      return { scene: mockGlbScene };
    },
  });
  assert.equal(pod.userData.forward, '-Z');
  assert.equal(await pod.userData.ready, true);
  assert.deepEqual(requested, ['/atlas/props/prop-sling-pod.glb']);
  assert.equal(pod.userData.atlasStatus, 'ready');

  pod.userData.update({ cableLength: 7.5, tension: 0.85, swayX: 0.14, swayZ: -0.09, hooked: true }, 1.2, false);
  assert.ok(pod.userData.cable.scale.y > 6.5);
  assert.notEqual(pod.userData.payloadPivot.rotation.z, 0);

  pod.userData.update({ cableLength: 5.0, hooked: false }, 2.0, true);
  assert.equal(pod.userData.payloadPivot.rotation.z, 0);

  let geoDisposals = 0;
  pod.traverse(o => {
    if (o.isMesh && o.geometry) {
      assert.ok(o.geometry.index !== null, `${o.name}: expected indexed geometry`);
      o.geometry.addEventListener('dispose', () => geoDisposals++);
    }
  });
  pod.userData.dispose();
  pod.userData.dispose();
  assert.ok(geoDisposals >= 2);
});
