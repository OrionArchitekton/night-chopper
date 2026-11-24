import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import * as THREE from 'three';

import {
  ktx2UrlFromWebpUrl,
  getSharedKtx2Loader,
  disposeSharedKtx2Loader,
  loadAtlasTextureWithKtx2Fallback,
} from '../src/ktx2-loader.js';
import {
  bindAtlasSidecarPbr,
  registerAtlasRenderer,
  getRegisteredAtlasRenderer,
} from '../src/atlas-pbr.js';
import { FlightView } from '../src/view.js';
import { MISSIONS } from '../src/config.js';
import { createWorld } from '../src/world.js';
import { createEnvironmentArt } from '../src/environment-art.js';
import { createWorldRemaster } from '../src/world-remaster.js';
import { createSurfacePolish } from '../src/surface-polish.js';
import { BOOT_BUDGET, PERF_BUDGETS } from '../src/perf-budget.js';

const ROOT = path.resolve(new URL('..', import.meta.url).pathname);

test('ktx2UrlFromWebpUrl maps /atlas/tex/*.webp sidecars to /ktx2/*.ktx2 and ignores non-atlas URLs', () => {
  assert.equal(ktx2UrlFromWebpUrl('/atlas/tex/harbor-hero-albedo.webp'), '/ktx2/harbor-hero-albedo.ktx2');
  assert.equal(ktx2UrlFromWebpUrl('/atlas/tex/crew-survivor-normal.webp?v=2'), '/ktx2/crew-survivor-normal.ktx2');
  assert.equal(ktx2UrlFromWebpUrl('/assets/biome-concrete-albedo-abc.webp'), null);
  assert.equal(ktx2UrlFromWebpUrl(''), null);
  assert.equal(ktx2UrlFromWebpUrl(null), null);
});

test('getSharedKtx2Loader returns null for headless/SoftwareRenderer and safely cleans up', () => {
  assert.equal(getSharedKtx2Loader(null), null);
  assert.equal(getSharedKtx2Loader({ isSoftware: true }), null);
  assert.equal(getSharedKtx2Loader({ getContext: () => null }), null);
  disposeSharedKtx2Loader(null);
});

test('loadAtlasTextureWithKtx2Fallback uses KTX2 first on happy path and skips WebP fallback', async () => {
  const requested = [];
  const compressed = new THREE.CompressedTexture(
    [{ data: new Uint8Array(16), width: 4, height: 4 }],
    4,
    4,
    THREE.RGBAFormat
  );
  const mockKtx2Loader = {
    async loadAsync(url) {
      requested.push(url);
      return compressed;
    }
  };
  let webpCalled = false;
  const tex = await loadAtlasTextureWithKtx2Fallback({
    ktx2Url: '/ktx2/harbor-hero-albedo.ktx2',
    webpUrl: '/atlas/tex/harbor-hero-albedo.webp',
    ktx2Loader: mockKtx2Loader,
    colorSpace: THREE.SRGBColorSpace,
    flipY: false,
    wrapS: THREE.ClampToEdgeWrapping,
    wrapT: THREE.ClampToEdgeWrapping,
    createImage: () => {
      webpCalled = true;
      return {};
    },
  });

  try {
    assert.deepEqual(requested, ['/ktx2/harbor-hero-albedo.ktx2']);
    assert.equal(webpCalled, false);
    assert.equal(tex, compressed);
    assert.equal(tex.colorSpace, THREE.SRGBColorSpace);
    assert.equal(tex.flipY, false);
    assert.equal(tex.wrapS, THREE.ClampToEdgeWrapping);
    assert.equal(tex.wrapT, THREE.ClampToEdgeWrapping);
    assert.equal(tex.userData.sourceFormat, 'ktx2');
    assert.equal(tex.userData.sourceUrl, '/ktx2/harbor-hero-albedo.ktx2');
  } finally {
    tex.dispose();
  }
});

test('loadAtlasTextureWithKtx2Fallback falls back cleanly to .webp when KTX2 fails', async () => {
  const failingKtx2Loader = {
    async loadAsync() {
      throw new Error('404 ktx2 missing or worker unsupported');
    }
  };
  const requestedImages = [];
  const fakeImg = { width: 64, height: 64 };
  const tex = await loadAtlasTextureWithKtx2Fallback({
    ktx2Url: '/ktx2/harbor-hero-normal.ktx2',
    webpUrl: '/atlas/tex/harbor-hero-normal.webp',
    ktx2Loader: failingKtx2Loader,
    colorSpace: THREE.NoColorSpace,
    flipY: false,
    wrapS: THREE.ClampToEdgeWrapping,
    wrapT: THREE.ClampToEdgeWrapping,
    createImage(url) {
      requestedImages.push(url);
      const img = {
        ...fakeImg,
        onload: null,
        onerror: null,
        set src(v) {
          this._src = v;
          queueMicrotask(() => this.onload?.());
        },
        get src() {
          return this._src || '';
        }
      };
      return img;
    },
  });

  try {
    assert.deepEqual(requestedImages, ['/atlas/tex/harbor-hero-normal.webp']);
    assert.equal(tex.isTexture, true);
    assert.equal(tex.colorSpace, THREE.NoColorSpace);
    assert.equal(tex.flipY, false);
    assert.equal(tex.userData.sourceFormat, 'webp');
    assert.equal(tex.userData.sourceUrl, '/atlas/tex/harbor-hero-normal.webp');
  } finally {
    tex.dispose();
  }
});

test('loadAtlasTextureWithKtx2Fallback resolves procedural fallback texture in headless mode', async () => {
  const tex = await loadAtlasTextureWithKtx2Fallback({
    ktx2Url: '/ktx2/harbor-hero-orm.ktx2',
    webpUrl: '/atlas/tex/harbor-hero-orm.webp',
    renderer: null,
    colorSpace: THREE.NoColorSpace,
  });

  try {
    assert.equal(tex.isTexture, true);
    assert.equal(tex.isDataTexture, true);
    assert.equal(tex.userData.sourceFormat, 'procedural');
    assert.equal(tex.colorSpace, THREE.NoColorSpace);
  } finally {
    tex.dispose();
  }
});

test('registerAtlasRenderer stores and clears active renderer while headless bindAtlasSidecarPbr still returns null', () => {
  const dummy = { getContext: () => null };
  registerAtlasRenderer(dummy);
  assert.equal(getRegisteredAtlasRenderer(), dummy);
  const mat = new THREE.MeshStandardMaterial();
  mat.userData.atlasPbr = { albedo: '/atlas/tex/harbor-hero-albedo.webp' };
  assert.equal(bindAtlasSidecarPbr(mat, () => false), null);
  registerAtlasRenderer(null);
  assert.equal(getRegisteredAtlasRenderer(), null);
  mat.dispose();
});

test('FlightView.prototype.warmMissionShaders prewarms pooled meshes and restores exact visibility flags', async () => {
  const compatView = Object.assign(Object.create(FlightView.prototype), {
    compatibility: true,
    disposed: false,
    graphicsSuspended: false,
  });
  assert.equal(await FlightView.prototype.warmMissionShaders.call(compatView, {}), false);

  const enemyA = new THREE.Object3D();
  enemyA.visible = false;
  const pickupA = new THREE.Object3D();
  pickupA.visible = true;
  const shield = new THREE.Object3D();
  shield.visible = false;
  const winch = new THREE.Object3D();
  winch.visible = false;
  const winchBasket = new THREE.Object3D();
  winchBasket.visible = false;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera();
  let seenDuringCompile = null;

  const view = Object.assign(Object.create(FlightView.prototype), {
    compatibility: false,
    disposed: false,
    graphicsSuspended: false,
    scene,
    camera,
    shield,
    winch,
    winchBasket,
    enemyModels: new Map([['e1', enemyA]]),
    pickupModels: new Map([['p1', pickupA]]),
    destructibleModels: new Map(),
    bombModels: new Map(),
    sensorBeaconModels: new Map(),
    supplyCrateModels: new Map(),
    mapHazardModels: new Map(),
    renderer: {
      async compileAsync(s, c) {
        assert.equal(s, scene);
        assert.equal(c, camera);
        seenDuringCompile = {
          enemyA: enemyA.visible,
          pickupA: pickupA.visible,
          shield: shield.visible,
          winch: winch.visible,
          winchBasket: winchBasket.visible,
        };
      }
    }
  });

  const ok = await FlightView.prototype.warmMissionShaders.call(view, {});
  assert.equal(ok, true);
  assert.deepEqual(seenDuringCompile, {
    enemyA: true,
    pickupA: true,
    shield: true,
    winch: true,
    winchBasket: true,
  });
  assert.equal(enemyA.visible, false);
  assert.equal(pickupA.visible, true);
  assert.equal(shield.visible, false);
  assert.equal(winch.visible, false);
  assert.equal(winchBasket.visible, false);

  // Also verify visibility is restored even when compileAsync rejects
  view.renderer.compileAsync = async () => {
    throw new Error('compile failure');
  };
  const failed = await FlightView.prototype.warmMissionShaders.call(view, {});
  assert.equal(failed, false);
  assert.equal(enemyA.visible, false);
  assert.equal(shield.visible, false);
  assert.equal(pickupA.visible, true);
});

test('public/basis transcoder and all 138 public/ktx2 Basis Universal files are valid', () => {
  const basisJs = path.join(ROOT, 'public', 'basis', 'basis_transcoder.js');
  const basisWasm = path.join(ROOT, 'public', 'basis', 'basis_transcoder.wasm');
  assert.equal(fs.existsSync(basisJs), true, 'missing public/basis/basis_transcoder.js');
  assert.equal(fs.existsSync(basisWasm), true, 'missing public/basis/basis_transcoder.wasm');
  assert.ok(fs.statSync(basisJs).size > 1024);
  assert.ok(fs.statSync(basisWasm).size > 100000);

  const webpFiles = fs.readdirSync(path.join(ROOT, 'public', 'atlas', 'tex')).filter(f => f.endsWith('.webp'));
  assert.equal(webpFiles.length, 138);
  const ktx2Magic = Buffer.from([0xab, 0x4b, 0x54, 0x58, 0x20, 0x32, 0x30, 0xbb, 0x0d, 0x0a, 0x1a, 0x0a]);
  for (const file of webpFiles) {
    const ktx2Path = path.join(ROOT, 'public', 'ktx2', file.replace(/\.webp$/, '.ktx2'));
    assert.equal(fs.existsSync(ktx2Path), true, `missing KTX2 file for ${file}`);
    const fd = fs.openSync(ktx2Path, 'r');
    const hdr = Buffer.alloc(12);
    fs.readSync(fd, hdr, 0, 12, 0);
    fs.closeSync(fd);
    assert.ok(hdr.equals(ktx2Magic), `invalid KTX2 magic header in ${ktx2Path}`);
  }
});

test('Harbor, Neon Crossing, and Afterlight static world+env+remaster+polish renderables stay within 220 draw call budget', () => {
  for (const idx of [0, 1, 2]) {
    const scene = new THREE.Scene();
    const mission = MISSIONS[idx];
    const world = createWorld(scene, mission, { texturedFacades: true });
    const env = createEnvironmentArt(world, mission);
    if (env) world.group.add(env);
    const remaster = createWorldRemaster(scene, world, mission, { quality: 'high' });
    const polish = createSurfacePolish(world, mission, { compatibility: false });
    scene.add(polish);
    try {
      let renderables = 0;
      scene.traverse(obj => {
        if (obj.userData?.tier && obj.userData.tier !== 'all' && obj.userData.tier !== 'high') return;
        let vis = true;
        let p = obj;
        while (p) {
          if (p.visible === false) { vis = false; break; }
          p = p.parent;
        }
        if (!vis) return;
        if (obj.isMesh || obj.isInstancedMesh) renderables++;
      });
      assert.ok(
        renderables <= PERF_BUDGETS.high.maxDrawCalls,
        `${mission.name} static renderables ${renderables} exceeds ${PERF_BUDGETS.high.maxDrawCalls}`
      );
    } finally {
      polish.userData.dispose();
      remaster.userData.dispose();
      world.dispose();
    }
  }
});

test('Vite build splits Three/FlightView out of initial Hangar JS and stays <= 350000 bytes gzipped', async () => {
  const distIndex = path.join(ROOT, 'dist', 'index.html');
  let html;
  let readAsset;

  if (fs.existsSync(distIndex)) {
    html = fs.readFileSync(distIndex, 'utf8');
    readAsset = ref => fs.readFileSync(path.join(ROOT, 'dist', ref.replace(/^\//, '')));
  } else {
    const { build } = await import('vite');
    const result = await build({ root: ROOT, logLevel: 'silent', build: { write: false } });
    const outputs = new Map(result.output.map(item => [item.fileName, item]));
    html = outputs.get('index.html').source;
    readAsset = ref => Buffer.from(outputs.get(ref.replace(/^\//, '')).code, 'utf8');
  }

  const refs = [
    ...html.matchAll(/<(?:script[^>]+src|link[^>]+rel="modulepreload"[^>]+href)="([^"]+\.js)"/g)
  ].map(m => m[1]);
  assert.ok(refs.length >= 1, 'expected initial JS entry in built index.html');
  assert.equal(refs.some(r => r.includes('vendor-three')), false, 'vendor-three must not be statically preloaded in index.html');

  let totalGzip = 0;
  for (const ref of refs) {
    totalGzip += zlib.gzipSync(readAsset(ref)).length;
  }
  assert.ok(
    totalGzip <= 350000 && totalGzip <= BOOT_BUDGET.maxInitialJsGzipBytes,
    `initial Hangar JS gzip ${totalGzip} exceeds 350000 byte budget`
  );
});

test('warmMissionShaders handles renderer.compile parallel shader sets with missing currentProgram without throwing', async () => {
  const matUndefined = new THREE.MeshBasicMaterial();
  const matReady = new THREE.MeshBasicMaterial();
  const matDelayed = new THREE.MeshBasicMaterial();
  const shield = new THREE.Object3D();
  shield.visible = false;
  let visibleDuringCompile = null;
  let visibleDuringPoll = null;
  let delayedChecks = 0;
  const compiledSet = new Set([matUndefined, matReady, matDelayed]);
  const propMap = new WeakMap([
    [matUndefined, { currentProgram: undefined }],
    [matReady, { currentProgram: { isReady: () => true } }],
    [matDelayed, { currentProgram: { isReady: () => { visibleDuringPoll = shield.visible; return ++delayedChecks >= 2; } } }],
  ]);

  const view = Object.assign(Object.create(FlightView.prototype), {
    compatibility: false,
    disposed: false,
    graphicsSuspended: false,
    shield,
    scene: new THREE.Scene(),
    camera: new THREE.PerspectiveCamera(),
    renderer: {
      compile: () => {
        visibleDuringCompile = shield.visible;
        return compiledSet;
      },
      properties: { get: mat => propMap.get(mat) },
      extensions: { get: name => (name === 'KHR_parallel_shader_compile' ? {} : null) },
    },
  });

  const ok = await FlightView.prototype.warmMissionShaders.call(view, {});
  assert.equal(ok, true);
  assert.equal(visibleDuringCompile, true);
  assert.equal(visibleDuringPoll, false);
  assert.equal(shield.visible, false);
  assert.equal(compiledSet.size, 0);
  matUndefined.dispose();
  matReady.dispose();
  matDelayed.dispose();
});

test('FlightView enables SoftwareRenderer compatibility mode when renderer=2d or forceCompatibility is set', () => {
  const savedWindow = globalThis.window;
  const savedDocument = globalThis.document;
  const savedLocation = globalThis.location;
  const savedInnerWidth = globalThis.innerWidth;
  const savedInnerHeight = globalThis.innerHeight;
  let webglRequested = false;
  const bodyClasses = new Set();
  const mockCtx2d = {
    save() {}, restore() {}, clearRect() {}, fillRect() {}, beginPath() {}, arc() {},
    fill() {}, stroke() {}, moveTo() {}, lineTo() {}, closePath() {}, fillText() {},
    createLinearGradient: () => ({ addColorStop() {} }),
    createRadialGradient: () => ({ addColorStop() {} }),
  };
  const mockCanvas = {
    width: 320,
    height: 180,
    style: {},
    getContext(kind) {
      if (kind === 'webgl2') webglRequested = true;
      return kind === '2d' ? mockCtx2d : null;
    },
  };
  const makeMockEl = () => {
    const el = {
      width: 96,
      height: 96,
      innerHTML: '',
      style: {},
      classList: { add() {}, remove() {}, toggle() {} },
      appendChild() {},
      append() {},
      querySelector: () => el,
      querySelectorAll: () => [],
      getContext: () => mockCtx2d,
    };
    return el;
  };
  globalThis.innerWidth = 320;
  globalThis.innerHeight = 180;
  globalThis.window = { addEventListener() {}, removeEventListener() {} };
  globalThis.document = {
    body: { classList: { add: c => bodyClasses.add(c), remove: c => bodyClasses.delete(c) } },
    getElementById: () => makeMockEl(),
    querySelector: () => makeMockEl(),
    createElement: () => makeMockEl(),
  };
  globalThis.location = { search: '?renderer=2d' };
  let fv = null;
  try {
    fv = new FlightView(mockCanvas, { quality: 'auto' });
    assert.equal(fv.compatibility, true);
    assert.equal(webglRequested, false);
    assert.equal(bodyClasses.has('compatibility'), true);
    fv.dispose();

    globalThis.location = { search: '' };
    const fvForced = new FlightView(mockCanvas, { quality: 'auto', forceCompatibility: true });
    assert.equal(fvForced.compatibility, true);
    assert.equal(webglRequested, false);
    fvForced.dispose();
  } finally {
    globalThis.window = savedWindow;
    globalThis.document = savedDocument;
    globalThis.location = savedLocation;
    globalThis.innerWidth = savedInnerWidth;
    globalThis.innerHeight = savedInnerHeight;
  }
});
