import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

import {
  resolveAtlasKtx2Url,
  configureAtlasPbrCache,
  flushAtlasPbrCache,
  getAtlasPbrCacheStats,
  bindAtlasSidecarPbr,
  bindBiomeTilePbr,
  registerAtlasRenderer,
} from '../src/atlas-pbr.js';
import {
  finishAirframePaint,
  classifyAirframeMaterialSlot,
  finishAirframeHardware,
} from '../src/airframe-finishes.js';
import { finishBossMaterial } from '../src/boss-finishes.js';
import { setPartFinish, usePartFinish } from '../src/batched-finish.js';
import { createMapHazard, getSharedMeshoptGltfLoader } from '../src/dynamic-models.js';

function makeStubImageClass(created = []) {
  return class StubImage {
    constructor() {
      this._src = '';
      this.width = 256;
      this.height = 256;
      this.onload = null;
      this.onerror = null;
      created.push(this);
    }
    get src() {
      return this._src;
    }
    set src(val) {
      this._src = String(val);
    }
  };
}

test('Slice 3: resolveAtlasKtx2Url resolves /atlas/tex, /gp01/tex, src/textures, and Vite-hashed /assets/*.webp URLs', () => {
  assert.equal(
    resolveAtlasKtx2Url('/atlas/tex/harbor-hero-orm.webp'),
    '/ktx2/harbor-hero-orm.ktx2'
  );
  assert.equal(
    resolveAtlasKtx2Url('/gp01/tex/helicopter-niko-normal.webp'),
    '/ktx2/helicopter-niko-normal.ktx2'
  );
  assert.equal(
    resolveAtlasKtx2Url('https://cdn.example.com/gp01/tex/boss-stage-0-harbor-warden-orm.webp?v=3'),
    'https://cdn.example.com/ktx2/boss-stage-0-harbor-warden-orm.ktx2'
  );
  assert.equal(
    resolveAtlasKtx2Url('file:///home/orion/app/src/textures/atlas/biome-asphalt-normal.webp'),
    '/ktx2/biome-asphalt-normal.ktx2'
  );
  assert.equal(
    resolveAtlasKtx2Url('http://localhost:3000/src/textures/skies/harbor-low.webp'),
    'http://localhost:3000/ktx2/harbor-low.ktx2'
  );
  assert.equal(
    resolveAtlasKtx2Url('/assets/biome-concrete-albedo-B8x9Zp1Q.webp'),
    '/ktx2/biome-concrete-albedo.ktx2'
  );
  assert.equal(
    resolveAtlasKtx2Url('https://game.example.com/assets/vfx-explosion-col-9aBcDeF1.webp'),
    'https://game.example.com/ktx2/vfx-explosion-col.ktx2'
  );
  assert.equal(
    resolveAtlasKtx2Url('https://game.example.com/assets/harbor-low-Ab12Cd34.webp'),
    'https://game.example.com/ktx2/harbor-low.ktx2'
  );
  assert.equal(resolveAtlasKtx2Url('/assets/unknown-widget-Ab12Cd34.webp'), null);
  assert.equal(resolveAtlasKtx2Url(''), null);
  assert.equal(resolveAtlasKtx2Url(null), null);
});

test('Slice 3: atlas-pbr bounded LRU cache retains warm textures across retries, evicts oldest past cap, and flushes on renderer reset', () => {
  const PrevImage = globalThis.Image;
  const created = [];
  globalThis.Image = makeStubImageClass(created);
  try {
    configureAtlasPbrCache({ maxIdleEntries: 2, maxIdleBytes: 64 * 1024 * 1024 });

    const makeMat = stem => {
      const m = new THREE.MeshStandardMaterial();
      m.userData.atlasPbr = { albedo: `/gp01/tex/${stem}.webp` };
      return m;
    };

    const mA = makeMat('lru-a-albedo');
    const uA = bindAtlasSidecarPbr(mA, () => false);
    assert.equal(created.length, 1);
    created[0].onload();
    const texA = mA.map;
    let disposedA = 0;
    texA.addEventListener('dispose', () => disposedA++);

    // Release mA -> retained in idle LRU (disposedA stays 0)
    uA();
    assert.equal(disposedA, 0, 'warm LRU entry should not dispose on first release when maxIdleEntries=2');
    assert.equal(getAtlasPbrCacheStats().idleEntries, 1);

    // Re-acquire mA on Retry -> cache hit without creating a second Image!
    const mA2 = makeMat('lru-a-albedo');
    const uA2 = bindAtlasSidecarPbr(mA2, () => false);
    assert.equal(created.length, 1, 're-acquiring warm LRU texture must not re-fetch');
    assert.equal(mA2.map, texA);
    assert.equal(getAtlasPbrCacheStats().idleEntries, 0);
    assert.equal(getAtlasPbrCacheStats().activeEntries, 1);
    uA2();
    assert.equal(getAtlasPbrCacheStats().idleEntries, 1);

    // Load & release B and C -> A must be evicted when 3rd idle item enters maxIdleEntries=2
    const mB = makeMat('lru-b-albedo');
    const uB = bindAtlasSidecarPbr(mB, () => false);
    created[1].onload();
    const texB = mB.map;
    let disposedB = 0;
    texB.addEventListener('dispose', () => disposedB++);
    uB();
    assert.equal(disposedA, 0);
    assert.equal(getAtlasPbrCacheStats().idleEntries, 2);

    const mC = makeMat('lru-c-albedo');
    const uC = bindAtlasSidecarPbr(mC, () => false);
    created[2].onload();
    const texC = mC.map;
    let disposedC = 0;
    texC.addEventListener('dispose', () => disposedC++);
    uC();
    assert.equal(disposedA, 1, 'oldest LRU entry A must be evicted and disposed when cap=2 exceeded');
    assert.equal(disposedB, 0);
    assert.equal(disposedC, 0);
    assert.equal(getAtlasPbrCacheStats().idleEntries, 2);

    // Clearing renderer (context recovery / teardown) flushes all idle LRU entries immediately
    registerAtlasRenderer(null);
    assert.equal(disposedB, 1);
    assert.equal(disposedC, 1);
    assert.equal(getAtlasPbrCacheStats().idleEntries, 0);

    mA.dispose();
    mA2.dispose();
    mB.dispose();
    mC.dispose();
  } finally {
    configureAtlasPbrCache({ maxIdleEntries: 0 });
    flushAtlasPbrCache({ forceActive: true });
    globalThis.Image = PrevImage;
  }
});

test('Slice 3: bindAtlasSidecarPbr supports UV2 lightmap slot on channel 1 for TEXCOORD_1 architectural assets', () => {
  const mat = new THREE.MeshStandardMaterial();
  mat.userData.atlasPbr = {
    albedo: '/atlas/tex/citadel-hero-albedo.webp',
    lightmap: '/atlas/tex/citadel-hero-lightmap.webp',
    lightMapIntensity: 0.9,
  };
  const imgs = [];
  const unbind = bindAtlasSidecarPbr(mat, () => false, {
    createImage: url => {
      const img = { src: url, width: 128, height: 128, onload: null, onerror: null };
      imgs.push(img);
      return img;
    },
  });
  assert.equal(imgs.length, 2);
  for (const img of imgs) img.onload();
  assert.ok(mat.lightMap?.isTexture);
  assert.equal(mat.lightMap.channel, 1, 'lightMap must target UV channel 1 (TEXCOORD_1)');
  assert.equal(mat.lightMap.colorSpace, THREE.SRGBColorSpace);
  assert.equal(mat.lightMapIntensity, 0.9);
  unbind();
  mat.dispose();
});

test('Slice 4: airframe-finishes calibrates clearcoat, preserves cockpit interior hardware, chains hooks idempotently, and classifies semantic slots', () => {
  const physPaint = new THREE.MeshPhysicalMaterial({
    name: 'Sunbird marigold',
    color: '#d45a33',
    roughness: 0.44,
    metalness: 0.28,
    clearcoat: 0.68,
    clearcoatRoughness: 0.16,
  });
  let upstreamHookRan = false;
  physPaint.customProgramCacheKey = () => 'upstream-hook-v1';
  physPaint.onBeforeCompile = shader => {
    upstreamHookRan = true;
    shader.fragmentShader = '// upstream-marker\n' + shader.fragmentShader;
  };

  assert.equal(finishAirframePaint(physPaint), true);
  assert.equal(finishAirframePaint(physPaint), true, 'second call remains idempotent');
  assert.equal(physPaint.clearcoat, 0.78);
  assert.equal(physPaint.clearcoatRoughness, 0.14);
  assert.match(physPaint.customProgramCacheKey(), /upstream-hook-v1/);
  assert.match(physPaint.customProgramCacheKey(), /night-chopper-airframe-paint/);

  const shader = {
    uniforms: {},
    vertexShader: THREE.ShaderLib.physical.vertexShader,
    fragmentShader: THREE.ShaderLib.physical.fragmentShader,
  };
  physPaint.onBeforeCompile(shader);
  assert.equal(upstreamHookRan, true, 'upstream onBeforeCompile must not be clobbered');
  assert.match(shader.fragmentShader, /upstream-marker/);
  assert.equal(
    (shader.vertexShader.match(/varying vec3 ncPaintPosition;/g) || []).length,
    1,
    'varying ncPaintPosition must be injected exactly once'
  );
  physPaint.dispose();

  // Cockpit interior bezels/frames stay out of exterior clearcoat paint
  const bezel = new THREE.MeshStandardMaterial({ name: 'MFD_Bezel', color: '#1b222a', roughness: 0.42, metalness: 0.28 });
  assert.equal(finishAirframePaint(bezel), false);
  assert.equal(classifyAirframeMaterialSlot(bezel), 'cockpitHardware');
  assert.equal(finishAirframeHardware(bezel), true);
  assert.ok(bezel.roughness >= 0.58 && bezel.metalness <= 0.24);
  bezel.dispose();

  const hubAlloy = new THREE.MeshStandardMaterial({ name: 'main-rotor_HubAlloy', roughness: 0.28, metalness: 0.78 });
  assert.equal(classifyAirframeMaterialSlot(hubAlloy), 'metal');
  assert.equal(finishAirframeHardware(hubAlloy), true);
  assert.ok(hubAlloy.metalness >= 0.82 && hubAlloy.roughness <= 0.36);
  hubAlloy.dispose();

  const canopy = new THREE.MeshStandardMaterial({ name: 'Canopy deep glass', roughness: 0.16, metalness: 0.35 });
  assert.equal(classifyAirframeMaterialSlot(canopy), 'glass');
  canopy.dispose();

  const mfd = new THREE.MeshStandardMaterial({ name: 'Cockpit MFD' });
  assert.equal(classifyAirframeMaterialSlot(mfd), 'avionics');
  mfd.dispose();
});

test('Slice 4: boss-finishes handles Identity stripe and compiles idempotently; batched-finish clamps and chains hooks', () => {
  const stripe = new THREE.MeshStandardMaterial({ name: 'Identity stripe', color: '#cc5522', roughness: 0.4, metalness: 0.22 });
  finishBossMaterial(stripe, 'boss-stage-0-harbor-warden');
  assert.equal(stripe.userData?.heroFresnelRim?.attached, true, 'Identity stripe must receive boss Fresnel rim');
  stripe.dispose();

  const armor = new THREE.MeshStandardMaterial({ name: 'Enamel upper panels', color: '#334455' });
  finishBossMaterial(armor, 'boss-gunship');
  finishBossMaterial(armor, 'boss-gunship');
  const bossShader = {
    uniforms: {},
    vertexShader: THREE.ShaderLib.standard.vertexShader,
    fragmentShader: THREE.ShaderLib.standard.fragmentShader,
  };
  armor.onBeforeCompile(bossShader);
  assert.equal(
    (bossShader.vertexShader.match(/varying vec3 bossPoint;/g) || []).length,
    1,
    'bossPoint varying must be injected once even on repeat calls'
  );
  armor.dispose();

  const geo = new THREE.BoxGeometry(1, 1, 1);
  setPartFinish(geo, [-0.5, 1.8]);
  const pf = geo.getAttribute('partFinish');
  assert.equal(pf.array[0], 0);
  assert.equal(pf.array[1], 255);
  geo.dispose();

  const batchMat = new THREE.MeshStandardMaterial();
  let priorRan = false;
  batchMat.customProgramCacheKey = () => 'prior-batch-key';
  batchMat.onBeforeCompile = s => {
    priorRan = true;
    s.fragmentShader = '// prior-batch\n' + s.fragmentShader;
  };
  usePartFinish(batchMat);
  usePartFinish(batchMat);
  assert.match(batchMat.customProgramCacheKey(), /prior-batch-key/);
  assert.match(batchMat.customProgramCacheKey(), /night-chopper-batched-finish-v1/);
  const bShader = {
    uniforms: {},
    vertexShader: THREE.ShaderLib.standard.vertexShader,
    fragmentShader: THREE.ShaderLib.standard.fragmentShader,
  };
  batchMat.onBeforeCompile(bShader);
  assert.equal(priorRan, true);
  assert.equal((bShader.vertexShader.match(/attribute vec2 partFinish;/g) || []).length, 1);
  batchMat.dispose();
});

test('Slice 4: dynamic-models wires MeshoptDecoder on shared GLTFLoader and preserves indexed buffers in freezeGroup', () => {
  const loader = getSharedMeshoptGltfLoader();
  assert.ok(loader && typeof loader.loadAsync === 'function');
  assert.ok(loader.meshoptDecoder, 'shared GLTFLoader must register MeshoptDecoder for EXT_meshopt_compression');

  const hazard = createMapHazard({
    kind: 'cargo',
    anchor: { x: 0, z: 0 },
    arm: 14,
    r: 4,
  });
  let indexedBatchCount = 0;
  hazard.traverse(obj => {
    if (obj.isMesh && obj.name.endsWith('batch') && obj.geometry?.index) {
      indexedBatchCount++;
    }
  });
  assert.ok(indexedBatchCount >= 1, 'merged static box/cylinder paint batches should retain index buffers');
  hazard.userData.dispose();
});

