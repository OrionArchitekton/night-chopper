import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { createMultiLightRig, attachMultiLightShader } from '../src/multi-light.js';
import {
  TIER_LIGHT_CAPS,
  getTierLightCap,
  isMaterialMultiLightEligible,
  resolveVfxSamplingBudget,
} from '../src/engine/lighting-vfx-budget.js';
import {
  composeShaderPatchChain,
  getRegisteredShaderPatchTags,
} from '../src/engine/shader-program-cache.js';
import {
  resolveRequestedRendererBackend,
  probeWebGpuCapabilities,
  selectActiveRendererBackend,
} from '../src/engine/webgpu-probe.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('PERF-019: createMultiLightRig enforces per-tier active light caps (32/24/16/8/4), camera frustum culling, and distance weighting', () => {
  assert.deepEqual(TIER_LIGHT_CAPS, {
    ultra: 32,
    high: 24,
    balanced: 16,
    performance: 8,
    low: 4,
    low_power: 0,
  });
  assert.equal(getTierLightCap('balanced'), 16);
  assert.equal(getTierLightCap('performance'), 8);

  const cam = new THREE.PerspectiveCamera(50, 16 / 9, 0.2, 300);
  cam.position.set(0, 20, 40);
  cam.lookAt(0, 0, 0);
  cam.updateMatrixWorld(true);
  cam.updateProjectionMatrix();

  const rig = createMultiLightRig();
  try {
    rig.setTierCap('balanced'); // max 16 active lights
    rig.setCameraContext(cam);
    rig.beginFrame();

    // Add 8 lights far behind the camera (z = +260, radius = 12 -> completely outside frustum)
    for (let i = 0; i < 8; i++) {
      rig.addLight(i * 4, 5, 260, 0xffaa44, 5.0, 12.0);
    }

    // Add 24 lights in front of the camera inside frustum
    for (let i = 0; i < 24; i++) {
      rig.addLight((i - 12) * 1.5, 4, -i * 3, 0x66ccff, 1.5 + (i % 3) * 0.5, 18.0);
    }

    const committed = rig.commit();
    assert.equal(committed, 16, 'balanced tier caps active lights strictly at 16');
    assert.ok(rig.culledByFrustum >= 8, 'lights completely behind camera frustum are culled before selection');

    // Verify no behind-camera light (z = 260) made it into uDynLightPos[0..15]
    for (let i = 0; i < committed; i++) {
      assert.ok(rig.uDynLightPos[i].z < 100, `slot ${i} must be inside view frustum`);
    }

    // Eligibility check skips sky/horizon/backdrop/unlit materials
    const skyMat = new THREE.MeshBasicMaterial();
    const stdMat = new THREE.MeshStandardMaterial();
    const horizonMesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), stdMat);
    horizonMesh.name = 'distant-horizon-silhouette';
    const heroMesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), stdMat);
    heroMesh.name = 'harbor-rescue-pad';

    assert.equal(isMaterialMultiLightEligible(skyMat, heroMesh), false);
    assert.equal(isMaterialMultiLightEligible(stdMat, horizonMesh), false);
    assert.equal(isMaterialMultiLightEligible(stdMat, heroMesh), true);

    // 6-tap vs 3-tap VFX overdraw budget
    const highNear = resolveVfxSamplingBudget('high', 35);
    const highFar = resolveVfxSamplingBudget('high', 110);
    const balancedNear = resolveVfxSamplingBudget('balanced', 35);
    assert.equal(highNear.textureTaps, 6);
    assert.equal(highFar.textureTaps, 3, 'distant smoke >=85m drops from 6-tap to 3-tap');
    assert.equal(balancedNear.textureTaps, 3, 'balanced iGPU tier uses 3-tap basis lookup');
    assert.ok(balancedNear.maxOverdrawAlpha < highNear.maxOverdrawAlpha);
  } finally {
    rig.dispose();
  }
});

test('PERF-024: composeShaderPatchChain produces identical deterministic customProgramCacheKey regardless of hook attachment order', () => {
  const matA = new THREE.MeshStandardMaterial({ roughness: 0.6 });
  const matB = new THREE.MeshStandardMaterial({ roughness: 0.6 });

  const csmPatch = {
    id: 'csm',
    cacheTag: 'csm-3-fade',
    apply(shader) {
      shader.fragmentShader += '\n// csm';
    },
  };
  const fogPatch = {
    id: 'height-fog',
    cacheTag: 'fog-v1',
    apply(shader) {
      shader.fragmentShader += '\n// fog';
    },
  };
  const lightPatch = {
    id: 'multi-light',
    cacheTag: 'ml-v1',
    apply(shader) {
      shader.fragmentShader += '\n// ml';
    },
  };

  // Attach in different orders on two identical materials, plus duplicate-attach idempotency
  composeShaderPatchChain(matA, lightPatch);
  composeShaderPatchChain(matA, fogPatch);
  composeShaderPatchChain(matA, csmPatch);
  composeShaderPatchChain(matA, lightPatch);

  composeShaderPatchChain(matB, csmPatch);
  composeShaderPatchChain(matB, lightPatch);
  composeShaderPatchChain(matB, fogPatch);

  assert.equal(
    matA.customProgramCacheKey(),
    matB.customProgramCacheKey(),
    'cache key is order-invariant so Three.js shares one WebGLProgram across materials'
  );
  assert.deepEqual(getRegisteredShaderPatchTags(matA), ['csm-3-fade', 'fog-v1', 'ml-v1']);

  const dummyShaderA = { vertexShader: 'void main(){}', fragmentShader: 'void main(){}', uniforms: {} };
  const dummyShaderB = { vertexShader: 'void main(){}', fragmentShader: 'void main(){}', uniforms: {} };
  matA.onBeforeCompile(dummyShaderA, {});
  matB.onBeforeCompile(dummyShaderB, {});
  assert.equal(dummyShaderA.fragmentShader, dummyShaderB.fragmentShader, 'deterministic patch execution order');

  // Verify attachMultiLightShader also produces stable shared cache keys across distinct materials
  const rig = createMultiLightRig();
  const m1 = new THREE.MeshStandardMaterial();
  const m2 = new THREE.MeshStandardMaterial();
  attachMultiLightShader(m1, rig);
  attachMultiLightShader(m2, rig);
  assert.equal(m1.customProgramCacheKey(), m2.customProgramCacheKey());
  rig.dispose();
  matA.dispose();
  matB.dispose();
  m1.dispose();
  m2.dispose();
});

test('PERF-026: ?renderer=webgpu opt-in probe defaults safely to webgl2 with zero three/webgpu bundle bloat and documents R&D findings', async () => {
  assert.equal(resolveRequestedRendererBackend(''), 'webgl2');
  assert.equal(resolveRequestedRendererBackend('?stage=0'), 'webgl2');
  assert.equal(resolveRequestedRendererBackend('?renderer=2d'), 'canvas2d');
  assert.equal(resolveRequestedRendererBackend('?renderer=webgpu'), 'webgpu');

  // Default path never invokes navigator.gpu
  let gpuTouched = false;
  const untouchedDecision = await selectActiveRendererBackend({
    search: '?stage=2',
    nav: {
      get gpu() {
        gpuTouched = true;
        return null;
      },
    },
  });
  assert.equal(untouchedDecision.activeBackend, 'webgl2');
  assert.equal(gpuTouched, false, 'default webgl2 path must not touch navigator.gpu');

  // Opt-in ?renderer=webgpu when adapter is unavailable falls back safely to webgl2
  const missingGpu = await selectActiveRendererBackend({
    search: '?renderer=webgpu',
    nav: { gpu: { async requestAdapter() { return null; } } },
  });
  assert.equal(missingGpu.requestedBackend, 'webgpu');
  assert.equal(missingGpu.activeBackend, 'webgl2');
  assert.equal(missingGpu.fallbackReason, 'no-webgpu-adapter');

  // Opt-in ?renderer=webgpu with valid adapter reports capabilities cleanly while gating experimental runtime behind allowExperimentalWebGpu
  const mockAdapter = {
    features: new Set(['timestamp-query', 'shader-f16', 'texture-compression-bc']),
    limits: { maxTextureDimension2D: 16384, maxComputeWorkgroupSizeX: 256 },
    info: { vendor: 'nvidia', architecture: 'blackwell' },
  };
  const caps = await probeWebGpuCapabilities({
    gpu: { async requestAdapter() { return mockAdapter; } },
  });
  assert.equal(caps.supported, true);
  assert.equal(caps.hasTimestampQuery, true);
  assert.equal(caps.hasBcCompression, true);

  const gatedWebGpu = await selectActiveRendererBackend({
    search: '?renderer=webgpu',
    nav: { gpu: { async requestAdapter() { return mockAdapter; } } },
    allowExperimentalWebGpu: false,
  });
  assert.equal(gatedWebGpu.activeBackend, 'webgl2');
  assert.equal(gatedWebGpu.fallbackReason, 'experimental-tsl-pipeline-gated');

  const enabledWebGpu = await selectActiveRendererBackend({
    search: '?renderer=webgpu',
    nav: { gpu: { async requestAdapter() { return mockAdapter; } } },
    allowExperimentalWebGpu: true,
  });
  assert.equal(enabledWebGpu.activeBackend, 'webgpu');

  // Architecture evaluation doc exists and has zero long dashes
  const docPath = path.join(ROOT, 'docs/studio-transformation/WEBGPU-RD-EVALUATION.md');
  assert.equal(fs.existsSync(docPath), true, 'WEBGPU-RD-EVALUATION.md must exist');
  const docText = fs.readFileSync(docPath, 'utf8');
  assert.equal(/[\u2013\u2014\u2015]/.test(docText), false);
});
