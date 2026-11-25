import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

import { parseGlbBinary, parseWebpBinary } from '../dev/validate-assets.mjs';
import {
  LANDMARK_METRIC_HEIGHTS_M,
  getLandmarkMetricScale,
  resolveLandmarkAssetUrl,
} from '../src/landmark-metrics.js';
import { FLEET_METRIC_SPECS, attachAtlasFleetModel } from '../src/dynamic-models.js';
import { createFoliageCardCanopy, shouldRetirePolyhedralTrees } from '../src/foliage-cards.js';
import { getSkyBackdropSpec, SKY_BACKDROP_KINDS } from '../src/sky-backdrop.js';
import { createSlingCargoPod } from '../src/sling-pod-visual.js';
import { MISSIONS } from '../src/config.js';
import { createWorld } from '../src/world.js';

const ROOT_DIR = path.resolve(new URL('..', import.meta.url).pathname);

async function loadDiskGlb(url) {
  const bytes = await fs.readFile(path.join(ROOT_DIR, 'public', url.replace(/^\/+/, '')));
  return new GLTFLoader().parseAsync(
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
    ''
  );
}

test('GFX-011 & GFX-038 all 10 biome hero landmarks ship high-detail LOD0 (4.8k-10k tris) + LOD1 (<=45% tris) + TEXCOORD_1 + 24-45m metric scale', async () => {
  for (const kind of SKY_BACKDROP_KINDS) {
    const lod0Rel = `public/atlas/landmarks/${kind}-hero.glb`;
    const lod1Rel = `public/atlas/landmarks/lod1/${kind}-hero-lod1.glb`;
    const [lod0Buf, lod1Buf] = await Promise.all([
      fs.readFile(path.join(ROOT_DIR, lod0Rel)),
      fs.readFile(path.join(ROOT_DIR, lod1Rel)),
    ]);
    const lod0 = parseGlbBinary(lod0Buf, lod0Rel);
    const lod1 = parseGlbBinary(lod1Buf, lod1Rel);

    assert.equal(lod0.valid, true, `${lod0Rel} invalid`);
    assert.equal(lod1.valid, true, `${lod1Rel} invalid`);
    assert.ok(
      lod0.triangles >= 4800 && lod0.triangles <= 10500,
      `${lod0Rel} expected 4.8k-10.5k sculpted tris, got ${lod0.triangles}`
    );
    assert.ok(
      lod1.triangles >= 900 && lod1.triangles <= Math.ceil(lod0.triangles * 0.45),
      `${lod1Rel} expected LOD1 <= 45% of LOD0 (${lod0.triangles}), got ${lod1.triangles}`
    );
    assert.equal(lod0.usesQuantization, true, `${lod0Rel} missing quantization`);
    assert.equal(lod1.usesQuantization, true, `${lod1Rel} missing quantization`);
    assert.equal(lod0.hasTexcoord1, true, `${lod0Rel} missing TEXCOORD_1 lightmap UV`);
    assert.equal(lod1.hasTexcoord1, true, `${lod1Rel} missing TEXCOORD_1 lightmap UV`);
    assert.equal(lod0.hasAtlasPbr, true, `${lod0Rel} missing sidecar PBR`);
    assert.equal(lod1.hasAtlasPbr, true, `${lod1Rel} missing sidecar PBR`);
    assert.ok(Math.abs(lod0.bboxMinM[1]) < 0.08, `${lod0Rel} plinth not grounded at y=0 (minY=${lod0.bboxMinM[1]})`);

    const targetH = LANDMARK_METRIC_HEIGHTS_M[kind];
    assert.ok(targetH >= 24 && targetH <= 45, `${kind} metric height ${targetH}m outside [24, 45]m`);
    const scale = getLandmarkMetricScale(kind, lod0.bboxSizeM[1]);
    assert.ok(Math.abs(lod0.bboxSizeM[1] * scale - targetH) < 0.05);
    assert.equal(resolveLandmarkAssetUrl(kind, 'lod0'), `/atlas/landmarks/${kind}-hero.glb`);
    assert.equal(resolveLandmarkAssetUrl(kind, 'lod1'), `/atlas/landmarks/lod1/${kind}-hero-lod1.glb`);
  }
});

test('GFX-010 & GAME-02 metric 1:1 street vehicles, 1.80m survivor, 24m fleet-cutter scale, and real prop-sling-pod.glb validate cleanly', async () => {
  const vehicleChecks = [
    ['prop-vehicle-sedan', 4.3, 4.8, 1.35, 1.65],
    ['prop-vehicle-van', 5.5, 6.1, 2.0, 2.5],
    ['prop-vehicle-truck', 9.0, 10.0, 2.9, 3.6],
  ];
  for (const [slug, minLen, maxLen, minH, maxH] of vehicleChecks) {
    const rel = `public/atlas/props/${slug}.glb`;
    const info = parseGlbBinary(await fs.readFile(path.join(ROOT_DIR, rel)), rel);
    assert.equal(info.valid, true, `${rel} invalid`);
    assert.equal(info.hasTexcoord1, true, `${rel} missing TEXCOORD_1`);
    assert.ok(
      info.bboxSizeM[0] >= minLen && info.bboxSizeM[0] <= maxLen,
      `${slug} metric length ${info.bboxSizeM[0]}m outside [${minLen}, ${maxLen}]m`
    );
    assert.ok(
      info.bboxSizeM[1] >= minH && info.bboxSizeM[1] <= maxH,
      `${slug} metric height ${info.bboxSizeM[1]}m outside [${minH}, ${maxH}]m`
    );
    assert.ok(Math.abs(info.bboxMinM[1]) < 0.06, `${slug} wheels not resting on y=0`);
  }

  // Real prop-sling-pod.glb on disk + mounted in createSlingCargoPod
  const slingRel = 'public/atlas/props/prop-sling-pod.glb';
  const slingInfo = parseGlbBinary(await fs.readFile(path.join(ROOT_DIR, slingRel)), slingRel);
  assert.equal(slingInfo.valid, true);
  assert.equal(slingInfo.usesQuantization, true);
  assert.equal(slingInfo.hasAtlasPbr, true);
  assert.equal(slingInfo.hasTexcoord1, true);
  assert.ok(slingInfo.triangles >= 500 && slingInfo.triangles <= 2000);

  const realSling = createSlingCargoPod({ kind: 'skyhook', loader: loadDiskGlb });
  assert.equal(await realSling.userData.ready, true);
  assert.equal(realSling.userData.atlasStatus, 'ready');
  realSling.userData.dispose();

  // Crew survivor 1.80m human scale lock
  const crewRel = 'public/atlas/crew-survivor.glb';
  const crewGltf = await loadDiskGlb('/atlas/crew-survivor.glb');
  const bodyNode = crewGltf.scene.getObjectByName('survivor-body');
  assert.ok(bodyNode, 'crew-survivor.glb missing survivor-body');
  const bodyBox = new THREE.Box3().setFromObject(bodyNode);
  const bodyHeight = bodyBox.max.y - bodyBox.min.y;
  assert.ok(
    bodyHeight >= 1.74 && bodyHeight <= 1.86,
    `crew-survivor body/helmet height ${bodyHeight.toFixed(3)}m outside 1.80m +/- 0.06m`
  );
  const crewInfo = parseGlbBinary(await fs.readFile(path.join(ROOT_DIR, crewRel)), crewRel);
  assert.equal(crewInfo.hasTexcoord1, true, 'crew-survivor.glb missing TEXCOORD_1');

  // Fleet cutter 24m world metric scale
  assert.equal(FLEET_METRIC_SPECS['fleet-cutter'].targetLengthM, 24.0);
  const cutterGroup = new THREE.Group();
  assert.equal(
    await attachAtlasFleetModel(cutterGroup, 'fleet-cutter', {
      loader: loadDiskGlb,
      metricScale: true,
    }),
    true
  );
  cutterGroup.updateMatrixWorld(true);
  const cutterSize = new THREE.Box3().setFromObject(cutterGroup).getSize(new THREE.Vector3());
  const cutterLen = Math.max(cutterSize.x, cutterSize.z);
  assert.ok(cutterLen >= 22.0 && cutterLen <= 28.0, `scaled fleet-cutter length ${cutterLen.toFixed(2)}m outside [22, 28]m`);
  cutterGroup.userData.dispose();
});

test('GFX-015 coastal palm + charred snag botanical cards & GFX-021 full 360-deg 2:1 sky specs validate cleanly', async () => {
  assert.equal(shouldRetirePolyhedralTrees('high'), true);
  assert.equal(shouldRetirePolyhedralTrees('medium'), true);
  assert.equal(shouldRetirePolyhedralTrees('low'), false);

  const islandsMission = MISSIONS.find(m => m.mapKind === 'islands');
  const world = createWorld(new THREE.Scene(), islandsMission);
  const canopy = createFoliageCardCanopy(world, islandsMission);
  assert.equal(canopy.userData.foliageStyle, 'palm');
  assert.ok(canopy.cards.geometry.getAttribute('position').count > 60);
  canopy.dispose();
  world.dispose();

  for (const kind of SKY_BACKDROP_KINDS) {
    const spec = getSkyBackdropSpec(kind, 'high');
    assert.equal(spec.azimuthRepeat, 1, `${kind} sky should use true 360-deg azimuthRepeat=1`);
    const hiInfo = parseWebpBinary(await fs.readFile(path.join(ROOT_DIR, `src/textures/skies/${kind}.webp`)));
    const loInfo = parseWebpBinary(await fs.readFile(path.join(ROOT_DIR, `src/textures/skies/${kind}-low.webp`)));
    assert.equal(hiInfo.width, hiInfo.height * 2, `${kind}.webp not 2:1`);
    assert.equal(loInfo.width, loInfo.height * 2, `${kind}-low.webp not 2:1`);
  }
});
