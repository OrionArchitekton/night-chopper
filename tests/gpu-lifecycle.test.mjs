import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { createCsmRig } from '../src/csm-shadows.js';
import {
  REFLECTION_SKIP_LAYER,
  shouldCheckShaderErrors,
  computeCappedPixelRatio,
  optimizeComposerRenderTarget2,
  resetComposerFrameBuffers,
  bindMaterialDisposeCleanup,
  replaceMaterialTexture,
  createListenerScope,
  drawCachedRadarBackground,
  captureComposedRenderInfo,
  markReflectionSkip,
  configureReflectionCameraLayers,
  computeOptimalWorkerLimit,
} from '../src/engine/gpu-lifecycle.js';

test('PERF-001: shouldCheckShaderErrors disables synchronous info-log stalls in production while keeping dev/CI active', () => {
  assert.equal(shouldCheckShaderErrors({ isDev: false }), false);
  assert.equal(shouldCheckShaderErrors({ isDev: true }), true);
  assert.equal(shouldCheckShaderErrors({ isDev: false, forceCheck: true }), true);
  assert.equal(shouldCheckShaderErrors(), false);
});

test('PERF-003 & PERF-021: computeCappedPixelRatio enforces HiDPI internal pixel ceiling and guards zero/portrait dimensions', () => {
  // 1080p DPR 1 -> exact 1.0
  assert.equal(
    computeCappedPixelRatio({ devicePixelRatio: 1, width: 1920, height: 1080, tierMaxDpr: 1.7, maxInternalPixels: 3_686_400 }),
    1
  );
  // 1080p DPR 1.7 -> capped to QHD pixel budget (~1.3333 -> <= 3.69M internal pixels instead of 5.99M)
  const pr1080HiDpi = computeCappedPixelRatio({
    devicePixelRatio: 1.7,
    width: 1920,
    height: 1080,
    tierMaxDpr: 1.7,
    maxInternalPixels: 3_686_400,
  });
  assert.ok(pr1080HiDpi < 1.35 && pr1080HiDpi > 1.3);
  assert.ok(Math.round(1920 * pr1080HiDpi) * Math.round(1080 * pr1080HiDpi) <= 3_700_000);

  // 1440p DPR 1.7 -> clamped to 1.0 (prevents 4352x2448 6.42 FPS collapse)
  const pr1440HiDpi = computeCappedPixelRatio({
    devicePixelRatio: 1.7,
    width: 2560,
    height: 1440,
    tierMaxDpr: 1.7,
    maxInternalPixels: 3_686_400,
  });
  assert.ok(Math.abs(pr1440HiDpi - 1.0) < 1e-6);

  // Mobile portrait 390x844 DPR 3 and zero-rect transient mount never return NaN or 0
  const prPortrait = computeCappedPixelRatio({
    devicePixelRatio: 3,
    width: 390,
    height: 844,
    tierMaxDpr: 1.7,
    maxInternalPixels: 1_600_000,
  });
  assert.ok(Number.isFinite(prPortrait) && prPortrait >= 1.0 && prPortrait <= 1.7);
  assert.equal(
    computeCappedPixelRatio({ devicePixelRatio: 2, width: 0, height: 0, tierMaxDpr: 1.7 }),
    1.7
  );
  assert.equal(
    computeCappedPixelRatio({ devicePixelRatio: 2, width: 1920, height: 1080, compatibility: true, compatibilityPixelRatio: 0.65 }),
    0.65
  );
  assert.equal(
    computeCappedPixelRatio({ devicePixelRatio: 2, width: 1920, height: 1080, isSoftwareGl: true }),
    1
  );
});

test('PERF-003: optimizeComposerRenderTarget2 replaces cloned MSAA/Depth RT2 and pins scene render to RT1', () => {
  const mockRenderer = {
    getPixelRatio: () => 1,
    getSize: (v) => v.set(1920, 1080),
  };
  const depthTex = new THREE.DepthTexture(1920, 1080, THREE.UnsignedIntType);
  const rt1 = new THREE.WebGLRenderTarget(1920, 1080, {
    type: THREE.HalfFloatType,
    samples: 4,
    depthBuffer: true,
    depthTexture: depthTex,
  });
  const composer = new EffectComposer(mockRenderer, rt1);
  const clonedRt2 = composer.renderTarget2;
  assert.equal(clonedRt2.samples, 4);
  assert.equal(clonedRt2.depthBuffer, true);

  let clonedDisposed = 0;
  clonedRt2.addEventListener('dispose', () => { clonedDisposed++; });

  const nextRt2 = optimizeComposerRenderTarget2(composer, 1920, 1080, THREE);
  assert.equal(clonedDisposed, 1, 'cloned MSAA/depth RT2 must be disposed immediately');
  assert.equal(composer.renderTarget2, nextRt2);
  assert.equal(composer.renderTarget2.samples, 0);
  assert.equal(composer.renderTarget2.depthBuffer, false);
  assert.equal(composer.renderTarget1.samples, 4);
  assert.equal(composer.renderTarget1.depthTexture, depthTex);
  assert.equal(composer.readBuffer, composer.renderTarget1);
  assert.equal(composer.writeBuffer, composer.renderTarget2);

  // Simulate an odd-pass swap and verify resetComposerFrameBuffers restores RT1 as readBuffer
  composer.swapBuffers();
  assert.equal(composer.readBuffer, composer.renderTarget2);
  resetComposerFrameBuffers(composer);
  assert.equal(composer.readBuffer, composer.renderTarget1);
  assert.equal(composer.writeBuffer, composer.renderTarget2);

  composer.dispose();
  depthTex.dispose();
});

test('PERF-002: createCsmRig releases disposed mission materials immediately without waiting for view.dispose()', () => {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(45, 16 / 9, 0.2, 700);
  const sun = new THREE.DirectionalLight('#ffffff', 2);
  const rig = createCsmRig({ camera, scene, shadowMapSize: 1024, cascades: 3, maxFar: 280 });

  const stageMat = new THREE.MeshStandardMaterial({ color: '#8899aa' });
  const prevCompile = () => {};
  stageMat.onBeforeCompile = prevCompile;
  const stageMesh = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), stageMat);
  scene.add(stageMesh);

  rig.sync(sun, sun.position, true, 1024);
  assert.notEqual(stageMat.onBeforeCompile, prevCompile, 'CSM hooked material');
  assert.equal(rig.boundMaterialCount, 1);

  // Disposing the stage material during mission transition must evict it from CSM tracking immediately
  scene.remove(stageMesh);
  stageMesh.geometry.dispose();
  stageMat.dispose();

  assert.equal(rig.boundMaterialCount, 0, 'disposed material must not stay pinned in CSM Set/Map');
  assert.equal(stageMat.onBeforeCompile, prevCompile, 'original material hook restored on dispose');

  rig.dispose();
});

test('PERF-002 & PERF-009: replaceMaterialTexture disposes displaced procedural DataTextures and createListenerScope cleans up listeners', () => {
  const procNormal = new THREE.DataTexture(new Uint8Array(16), 2, 2);
  const sharedAtlas = new THREE.Texture();
  let procDisposed = 0;
  let sharedDisposed = 0;
  procNormal.addEventListener('dispose', () => { procDisposed++; });
  sharedAtlas.addEventListener('dispose', () => { sharedDisposed++; });

  const mat = new THREE.MeshStandardMaterial({ normalMap: procNormal });
  replaceMaterialTexture(mat, 'normalMap', sharedAtlas);
  assert.equal(mat.normalMap, sharedAtlas);
  assert.equal(procDisposed, 1, 'displaced procedural DataTexture disposed');

  // Protected/shared texture is not disposed when replaced if marked shared
  const protectedSet = new Set([sharedAtlas]);
  const replacement2 = new THREE.Texture();
  replaceMaterialTexture(mat, 'normalMap', replacement2, protectedSet);
  assert.equal(sharedDisposed, 0);

  // Listener scope removes all registered listeners cleanly on dispose/reset
  const scope = createListenerScope();
  let count = 0;
  const target = new EventTarget();
  scope.listen(target, 'ping', () => { count++; });
  target.dispatchEvent(new Event('ping'));
  assert.equal(count, 1);
  scope.clear();
  target.dispatchEvent(new Event('ping'));
  assert.equal(count, 1, 'cleared scope must leave zero active listeners');

  const unbind = bindMaterialDisposeCleanup(mat, () => { count += 10; });
  assert.equal(typeof unbind, 'function');
  mat.dispose();
  assert.equal(count, 11);
  sharedAtlas.dispose();
  replacement2.dispose();
});

test('PERF-010: drawCachedRadarBackground renders static landmass/roads/buildings once per world+size and blits cached layer', () => {
  let strokeCalls = 0;
  let blitCalls = 0;
  const makeCtx = () => ({
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    clearRect() {},
    fillRect() {},
    beginPath() {},
    moveTo() {},
    lineTo() {},
    stroke() { strokeCalls++; },
    drawImage() { blitCalls++; },
  });
  const createCanvas = (w, h) => ({
    width: w,
    height: h,
    getContext: () => makeCtx(),
  });

  const holder = {};
  const mainCtx = makeCtx();
  const worldA = {
    radarLand: [{ x: 0, z: 0, w: 120, d: 100 }],
    roads: { segments: [{ x1: -40, z1: 0, x2: 40, z2: 0 }, { x1: 0, z1: -30, x2: 0, z2: 30 }] },
    obstacles: [{ x: 10, z: 10, w: 12, d: 12, h: 24 }],
  };

  drawCachedRadarBackground(holder, mainCtx, worldA, 180, 140, createCanvas);
  assert.equal(strokeCalls, 2);
  assert.equal(blitCalls, 1);

  // Subsequent frames on same world + dimensions reuse offscreen canvas without re-stroking roads
  for (let i = 0; i < 10; i++) {
    drawCachedRadarBackground(holder, mainCtx, worldA, 180, 140, createCanvas);
  }
  assert.equal(strokeCalls, 2, 'roads must not be re-stroked on cached frames');
  assert.equal(blitCalls, 11);

  // Resize or new world invalidates and re-bakes cleanly
  drawCachedRadarBackground(holder, mainCtx, worldA, 220, 160, createCanvas);
  assert.equal(strokeCalls, 4);
});

test('PERF-005, PERF-016 & PERF-022: captureComposedRenderInfo preserves full-frame triangles, reflection skip layer excludes clutter, and worker limit scales safely', () => {
  const info = {
    autoReset: true,
    render: { frame: 5, calls: 0, triangles: 0, points: 0, lines: 0 },
    reset() {
      this.render.calls = 0;
      this.render.triangles = 0;
    },
  };
  const renderer = { info };

  const stats = captureComposedRenderInfo(renderer, () => {
    // Pass 1: CSM + main scene
    if (info.autoReset) info.reset();
    info.render.calls += 412;
    info.render.triangles += 615_000;
    // Pass 2: OutputPass quad (normally resets info when autoReset===true!)
    if (info.autoReset) info.reset();
    info.render.calls += 1;
    info.render.triangles += 1;
  });

  assert.equal(stats.calls, 413);
  assert.equal(stats.triangles, 615_001, 'composed frame must report full-frame triangles instead of 1');
  assert.equal(info.autoReset, true, 'autoReset restored after capture');

  const vfxObj = new THREE.Group();
  markReflectionSkip(vfxObj);
  const mainCam = new THREE.PerspectiveCamera();
  mainCam.layers.enable(REFLECTION_SKIP_LAYER);
  const reflCam = new THREE.PerspectiveCamera();
  configureReflectionCameraLayers(reflCam, mainCam);
  assert.equal(mainCam.layers.test(vfxObj.layers), true, 'main camera still renders VFX');
  assert.equal(reflCam.layers.test(vfxObj.layers), false, 'reflection camera skips REFLECTION_SKIP_LAYER in O(1)');

  assert.equal(computeOptimalWorkerLimit(20), 4);
  assert.equal(computeOptimalWorkerLimit(4), 2);
  assert.equal(computeOptimalWorkerLimit(1), 1);
});
