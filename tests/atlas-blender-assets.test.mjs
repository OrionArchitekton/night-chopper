import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { access, readdir, readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MISSIONS } from '../src/config.js';
import { createVfxManager } from '../src/vfx.js';
import { createFacadeSurfaceMaterial } from '../src/facade-surfaces.js';
import { createFoliageCardCanopy } from '../src/foliage-cards.js';
import { createWorld } from '../src/world.js';
import { createWorldRemaster, createAtlasLandmarkLayer } from '../src/world-remaster.js';
import { MissionHdrProbe } from '../src/mission-lighting.js';
import { GP01Assets, MODEL_KEYS, BOSS_STAGE_KEYS } from '../src/gp01-assets.js';
import { attachAtlasFleetModel } from '../src/dynamic-models.js';
import { createSurvivor, poseSurvivor, attachAtlasSurvivor } from '../src/rescue-crew.js';
import { bindAtlasSidecarPbr, BIOME_TILE_URLS, bindBiomeTilePbr } from '../src/atlas-pbr.js';

const ROOT_DIR = path.resolve(new URL('..', import.meta.url).pathname);

async function fileExists(relPath) {
  try {
    await access(path.join(ROOT_DIR, relPath));
    return true;
  } catch {
    return false;
  }
}

async function listMatchingFiles(relDir, ext) {
  const fullDir = path.join(ROOT_DIR, relDir);
  try {
    const entries = await readdir(fullDir, { withFileTypes: true });
    const out = [];
    for (const entry of entries) {
      if (entry.isFile() && entry.name.endsWith(ext)) {
        out.push(path.posix.join(relDir, entry.name));
      }
    }
    return out.sort();
  } catch {
    return [];
  }
}

async function parseGlbFile(relPath) {
  const buf = await readFile(path.join(ROOT_DIR, relPath));
  return new GLTFLoader().parseAsync(
    buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength),
    ''
  );
}

function assertValidWebpHeader(buf, label) {
  assert.ok(buf.length >= 12, `${label}: webp too small (${buf.length} bytes)`);
  assert.equal(buf.subarray(0, 4).toString('ascii'), 'RIFF', `${label}: missing RIFF header`);
  assert.equal(buf.subarray(8, 12).toString('ascii'), 'WEBP', `${label}: missing WEBP FourCC`);
}

function assertValidHdrHeader(buf, label) {
  assert.ok(buf.length >= 16, `${label}: hdr too small (${buf.length} bytes)`);
  const head = buf.subarray(0, 64).toString('ascii');
  assert.ok(head.startsWith('#?RADIANCE') || head.startsWith('#?RGBE'), `${label}: invalid Radiance HDR header`);
}

function assertValidGlbScene(gltf, label, maxSpan = 13, checkForwardZ = false) {
  const root = gltf?.scene;
  assert.ok(root, `${label}: missing GLB scene`);
  let meshCount = 0;
  root.traverse(o => {
    if (o.isMesh) {
      meshCount++;
      const pos = o.geometry?.getAttribute('position');
      assert.ok(pos && pos.count > 0, `${label}: mesh ${o.name} has empty positions`);
      for (let i = 0; i < pos.array.length; i++) {
        assert.ok(Number.isFinite(pos.array[i]), `${label}: non-finite vertex position in ${o.name}`);
      }
    }
  });
  assert.ok(meshCount > 0, `${label}: GLB contains no meshes`);
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  const size = box.getSize(new THREE.Vector3());
  assert.ok(size.toArray().every(Number.isFinite), `${label}: non-finite bounds`);
  assert.ok(Math.max(size.x, size.y, size.z) < maxSpan, `${label}: span ${size.toArray()} exceeds ${maxSpan}m`);
  if (checkForwardZ) {
    assert.ok(box.min.z < 0 && box.max.z > 0, `${label}: expected nose/tail straddling Z=0`);
  }
}

function makeTestModelGlb(span = 4, includeNamedSurvivor = false, includeEmbeddedMaps = false) {
  const scene = new THREE.Group();
  const geo = new THREE.BoxGeometry(span, span * 0.6, span);
  const embedded = {};
  const matOpts = { color: '#77aacc', roughness: 0.5, metalness: 0.2 };
  if (includeEmbeddedMaps) {
    embedded.normalMap = new THREE.DataTexture(new Uint8Array([128, 128, 255, 255]), 1, 1);
    embedded.roughnessMap = new THREE.DataTexture(new Uint8Array([180, 180, 180, 255]), 1, 1);
    embedded.aoMap = embedded.roughnessMap;
    embedded.emissiveMap = new THREE.DataTexture(new Uint8Array([255, 200, 100, 255]), 1, 1);
    Object.assign(matOpts, embedded);
  }
  const mat = new THREE.MeshStandardMaterial(matOpts);
  if (includeNamedSurvivor) {
    const body = new THREE.Mesh(geo, mat);
    body.name = 'survivor-body';
    const arm = new THREE.Mesh(geo.clone(), mat.clone());
    arm.name = 'survivor-arm';
    arm.position.set(0.24, 1.22, 0);
    arm.rotation.z = 0.25;
    scene.add(body, arm);
  } else {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = 'Enamel upper panels';
    scene.add(mesh);
    if (includeEmbeddedMaps) {
      const mfdMat = new THREE.MeshStandardMaterial({
        color: '#ffffff',
        emissive: '#ffffff',
        emissiveMap: embedded.emissiveMap
      });
      const mfdMesh = new THREE.Mesh(geo.clone(), mfdMat);
      mfdMesh.name = 'Cockpit MFD';
      scene.add(mfdMesh);
    }
  }
  return { scene, embedded, geo, mat };
}

function makeStubImageClass(createdLog = []) {
  return class StubImage {
    constructor() {
      this._src = '';
      this.onload = null;
      this.onerror = null;
      this.width = 64;
      this.height = 64;
      this.naturalWidth = 64;
      this.naturalHeight = 64;
      createdLog.push(this);
    }
    get src() {
      return this._src;
    }
    set src(value) {
      this._src = String(value);
    }
  };
}

test('Asset integrity: existing GP01 GLBs and optional atlas-bake-manifest.json validate cleanly', async t => {
  const gp01Glbs = await listMatchingFiles('public/gp01', '.glb');
  assert.ok(gp01Glbs.length >= MODEL_KEYS.length + BOSS_STAGE_KEYS.length, 'expected all GP01 aircraft & boss GLBs');
  for (const rel of gp01Glbs) {
    const gltf = await parseGlbFile(rel);
    assertValidGlbScene(gltf, rel, 13, !rel.includes('fleet-'));
  }

  const skyWebps = await listMatchingFiles('src/textures/skies', '.webp');
  assert.equal(skyWebps.length, 20, 'expected 20 sky webp backdrops across 10 missions');
  for (const rel of skyWebps) {
    assertValidWebpHeader(await readFile(path.join(ROOT_DIR, rel)), rel);
  }

  const manifestRel = 'public/atlas-bake-manifest.json';
  if (!(await fileExists(manifestRel))) {
    // Pre-bake state: existing GP01 GLBs and sky WebP headers validated above.
    return;
  }

  const manifest = JSON.parse(await readFile(path.join(ROOT_DIR, manifestRel), 'utf8'));
  assert.equal(typeof manifest, 'object');
  assert.ok(manifest !== null);

  let entries = [];
  if (Array.isArray(manifest.files)) {
    entries = manifest.files;
  } else if (Array.isArray(manifest.assets)) {
    entries = manifest.assets;
  } else if (manifest.files && typeof manifest.files === 'object') {
    entries = Object.entries(manifest.files).map(([p, meta]) => ({ path: p, ...meta }));
  } else if (manifest.assets && typeof manifest.assets === 'object') {
    entries = Object.entries(manifest.assets).map(([p, meta]) => ({ path: p, ...meta }));
  }
  assert.ok(entries.length > 0, 'manifest must list at least one baked asset entry');

  let totalAtlasBytes = 0;
  const baselineBytes = 3164000 + 928000; // 110e8a9 public/gp01 + src/textures baseline

  for (const entry of entries) {
    const rel = entry.path || entry.file || entry.name;
    assert.equal(typeof rel, 'string', 'manifest entry missing path');
    const abs = path.join(ROOT_DIR, rel);
    const info = await stat(abs);
    const bytes = await readFile(abs);
    totalAtlasBytes += info.size;
    if (typeof entry.bytes === 'number') assert.equal(info.size, entry.bytes, `${rel}: byte size mismatch`);
    if (typeof entry.size === 'number') assert.equal(info.size, entry.size, `${rel}: size mismatch`);
    if (typeof entry.sha256 === 'string') {
      const digest = createHash('sha256').update(bytes).digest('hex');
      assert.equal(digest, entry.sha256, `${rel}: sha256 mismatch`);
    }
    if (rel.endsWith('.webp')) assertValidWebpHeader(bytes, rel);
    if (rel.endsWith('.hdr')) assertValidHdrHeader(bytes, rel);
    if (rel.endsWith('.glb')) {
      const gltf = await new GLTFLoader().parseAsync(
        bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
        ''
      );
      assertValidGlbScene(gltf, rel, 13, false);
      let sidecarSpecs = 0;
      const sidecarUrls = [];
      gltf.scene.traverse(obj => {
        if (!obj.isMesh) return;
        for (const m of Array.isArray(obj.material) ? obj.material : obj.material ? [obj.material] : []) {
          const pbr = m?.userData?.atlasPbr;
          if (!pbr) continue;
          sidecarSpecs++;
          for (const url of Object.values(pbr)) {
            if (typeof url === 'string' && !sidecarUrls.includes(url)) sidecarUrls.push(url);
          }
        }
      });
      assert.ok(sidecarSpecs > 0, `${rel}: expected at least one material with userData.atlasPbr`);
      for (const url of sidecarUrls) {
        const diskRel = path.posix.join('public', url.replace(/^\/+/, ''));
        assertValidWebpHeader(await readFile(path.join(ROOT_DIR, diskRel)), diskRel);
      }
      if (rel.endsWith('crew-survivor.glb')) {
        assert.ok(gltf.scene.getObjectByName('survivor-body'), 'crew-survivor.glb missing survivor-body');
        assert.ok(gltf.scene.getObjectByName('survivor-arm'), 'crew-survivor.glb missing survivor-arm');
      }
    }
  }

  for (const dir of ['public/gp01/lod1', 'public/atlas/fleet', 'public/atlas/landmarks']) {
    for (const rel of await listMatchingFiles(dir, '.glb')) {
      assertValidGlbScene(await parseGlbFile(rel), rel, 13, false);
    }
  }
  if (await fileExists('public/atlas/crew-survivor.glb')) {
    const crewGltf = await parseGlbFile('public/atlas/crew-survivor.glb');
    assertValidGlbScene(crewGltf, 'public/atlas/crew-survivor.glb', 13, false);
    assert.ok(crewGltf.scene.getObjectByName('survivor-body'), 'crew-survivor.glb missing survivor-body');
    assert.ok(crewGltf.scene.getObjectByName('survivor-arm'), 'crew-survivor.glb missing survivor-arm');
  }

  const hdrFiles = await listMatchingFiles('src/textures/skies', '.hdr');
  for (const rel of hdrFiles) {
    assertValidHdrHeader(await readFile(path.join(ROOT_DIR, rel)), rel);
  }
  if (hdrFiles.length === 10) {
    // Check horizontal seam continuity on all 20 baked sky panoramas using PIL.
    const wrapScript = [
      'import glob, numpy as np; from PIL import Image',
      'files = sorted(glob.glob("src/textures/skies/*.webp"))',
      'assert len(files) == 20, len(files)',
      'for f in files:',
      '    arr = np.asarray(Image.open(f).convert("RGB"), dtype=np.float32)',
      '    mid = arr[arr.shape[0]//3:2*arr.shape[0]//3]',
      '    delta = float(np.mean(np.abs(mid[:, 0] - mid[:, -1])))',
      '    assert delta < 4.0, f"{f}: wrap edge delta {delta:.2f} >= 4.0"'
    ].join('\n');
    execFileSync('python3', ['-c', wrapScript], { cwd: ROOT_DIR, stdio: 'pipe' });
  }

  // Verify tangent-space normal detail variance across baked sidecar normal maps.
  const normScript = [
    'import glob, numpy as np; from PIL import Image',
    'norms = sorted(glob.glob("public/gp01/tex/*-normal.webp") + glob.glob("public/atlas/tex/*-normal.webp"))',
    'assert len(norms) >= 31, f"expected >=31 normal maps, got {len(norms)}"',
    'for p in norms[::5] + [norms[-1]]:',
    '    arr = np.asarray(Image.open(p).convert("RGB"), dtype=np.float32)',
    '    assert float(np.std(arr)) > 0.5, f"{p}: near-flat normal variance {np.std(arr):.3f}"'
  ].join('\n');
  execFileSync('python3', ['-c', normScript], { cwd: ROOT_DIR, stdio: 'pipe' });

  const addedBytes = Math.max(0, totalAtlasBytes - baselineBytes);
  assert.ok(addedBytes <= 15.0 * 1024 * 1024, `added atlas bytes ${addedBytes} exceeded 15.0 MiB`);
});

test('Slice B3 VFX preserves 4-child invariant, supports headless fallback, loads 6-way flipbooks, and double-disposes cleanly', async () => {
  const scene = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(50, 1, 0.1, 200);
  const vfx = createVfxManager(scene, { compatibility: false });
  assert.equal(vfx.group.children.length, 4);
  const [spriteMesh, smokeMesh] = vfx.group.children;
  const downwashMesh = vfx.downwashGroup.children[0];
  const flareMesh = vfx.flareGroup.children[0];

  assert.equal(smokeMesh.material.uniforms.uUse6Way.value, 0);
  assert.equal(spriteMesh.material.uniforms.uUse6Way.value, 0);
  assert.equal(downwashMesh.material.uniforms.uUse6Way.value, 0);
  assert.equal(flareMesh.material.uniforms.uUse6Way.value, 0);
  assert.deepEqual(smokeMesh.material.uniforms.uGridSize.value.toArray(), [8, 8]);
  assert.deepEqual(flareMesh.material.uniforms.uGridSize.value.toArray(), [4, 4]);

  vfx.spawnExplosion(0, 12, 0, true, 'explosion', 'high', false);
  vfx.spawnDownwash(2, 1, 2, 'water', 1, 1, -1);
  vfx.updateFlares(0.05, 1.0, [{ x: 5, y: 4, z: 5, status: 'waiting' }], false, 1, 0, 'high');
  vfx.update(0.05, cam);
  assert.ok(spriteMesh.count > 0 && smokeMesh.count > 0);
  assert.ok(downwashMesh.count > 0 && flareMesh.count > 0);
  vfx.dispose();
  vfx.dispose();
  assert.equal(vfx.group.parent, null);

  // Browser mock loader: partial load stays 0, full load flips to 1, low disables, double-dispose disposes once.
  const created = [];
  const vfxLoaded = createVfxManager(scene, {
    compatibility: false,
    quality: 'high',
    createImage: url => {
      const img = { src: url, onload: null, onerror: null };
      created.push(img);
      return img;
    }
  });
  assert.equal(created.length, 12, 'expected 4 flipbook sets x 3 channels (col/pos/neg)');
  assert.ok(created.some(i => i.src.includes('vfx-smoke-col.webp')));
  assert.ok(created.some(i => i.src.includes('vfx-explosion-pos.webp')));
  assert.ok(created.some(i => i.src.includes('vfx-downwash-neg.webp')));
  assert.ok(created.some(i => i.src.includes('vfx-flare-col.webp')));

  const [, lSmoke] = vfxLoaded.group.children;
  assert.equal(lSmoke.material.uniforms.uUse6Way.value, 0);
  created[0].onload();
  assert.equal(lSmoke.material.uniforms.uUse6Way.value, 0, 'partial channel load must not enable 6-way');
  for (let i = 1; i < created.length; i++) created[i].onload();
  assert.equal(await vfxLoaded.flipbooksReady, true);
  assert.equal(lSmoke.material.uniforms.uUse6Way.value, 1);
  assert.equal(vfxLoaded.downwashGroup.children[0].material.uniforms.uUse6Way.value, 1);
  assert.equal(vfxLoaded.flareGroup.children[0].material.uniforms.uUse6Way.value, 1);
  assert.ok(lSmoke.material.uniforms.uFlipCol.value?.isTexture);

  const flipTexCounts = new Map();
  for (const m of [lSmoke.material, vfxLoaded.group.children[0].material, vfxLoaded.downwashGroup.children[0].material, vfxLoaded.flareGroup.children[0].material]) {
    for (const k of ['uFlipCol', 'uFlipPos', 'uFlipNeg']) {
      const tex = m.uniforms[k].value;
      flipTexCounts.set(tex, 0);
      tex.addEventListener('dispose', () => flipTexCounts.set(tex, flipTexCounts.get(tex) + 1));
    }
  }

  vfxLoaded.setQuality('low');
  assert.equal(lSmoke.material.uniforms.uUse6Way.value, 0, 'low tier must disable 6-way flipbook');
  vfxLoaded.setQuality('high');
  assert.equal(lSmoke.material.uniforms.uUse6Way.value, 1);
  vfxLoaded.dispose();
  vfxLoaded.dispose();
  for (const count of flipTexCounts.values()) assert.equal(count, 1);

  // Error + late-load-after-dispose safety
  const errImages = [];
  const vfxErr = createVfxManager(scene, {
    createImage: url => {
      const img = { src: url, onload: null, onerror: null };
      errImages.push(img);
      return img;
    }
  });
  errImages[0].onerror();
  const lateOnload = errImages[3].onload;
  vfxErr.dispose();
  lateOnload?.();
  assert.equal(await vfxErr.flipbooksReady, false);
  assert.equal(vfxErr.group.children[1].material.uniforms.uUse6Way.value, 0);
});

test('Slice B4a facade interiors-grid atlas loads lazily, blends in parallax shader, falls back on error, and double-disposes cleanly', async () => {
  for (const mission of MISSIONS) {
    const mat = createFacadeSurfaceMaterial(mission.mapKind);
    const shader = {
      vertexShader: THREE.ShaderLib.standard.vertexShader,
      fragmentShader: THREE.ShaderLib.standard.fragmentShader
    };
    mat.onBeforeCompile(shader);
    assert.equal(mat.userData.facadeSurface.shaderReady, true, `${mission.mapKind}: facade shader hook failed`);
    assert.equal(shader.uniforms.uHasInteriorAtlas.value, 0);
    assert.match(shader.fragmentShader, /uniform sampler2D uInteriorAtlas;/);
    assert.match(shader.fragmentShader, /roomCell=floor\(mod\(floor\(roomVariant\*6\.0\),6\.0\)\)/);
    mat.userData.releaseOwnedAssets();
    mat.userData.releaseOwnedAssets();
    mat.dispose();
  }

  // Per-material createInteriorImage seam: success, error fallback, and late cancellation.
  const imgOk = {};
  const mOk = createFacadeSurfaceMaterial('harbor', { createInteriorImage: () => imgOk });
  assert.match(imgOk.src, /interiors-grid\.webp$/);
  assert.equal(mOk.userData.facadeSurface.interiorUniforms.uHasInteriorAtlas.value, 0);
  imgOk.onload();
  assert.equal(await mOk.userData.interiorReady, true);
  const atlasTex = mOk.userData.facadeSurface.interiorUniforms.uInteriorAtlas.value;
  assert.ok(atlasTex?.isTexture);
  assert.equal(mOk.userData.facadeSurface.interiorUniforms.uHasInteriorAtlas.value, 1);
  let texDisposals = 0;
  atlasTex.addEventListener('dispose', () => texDisposals++);
  mOk.userData.releaseOwnedAssets();
  mOk.userData.releaseOwnedAssets();
  assert.equal(texDisposals, 1);
  mOk.dispose();

  const imgErr = {};
  const mErr = createFacadeSurfaceMaterial('canal', { createInteriorImage: () => imgErr });
  imgErr.onerror();
  assert.equal(await mErr.userData.interiorReady, false);
  assert.equal(mErr.userData.facadeSurface.interiorUniforms.uHasInteriorAtlas.value, 0);
  mErr.userData.releaseOwnedAssets();
  mErr.dispose();

  // Shared browser Image singleton: loads once across multiple materials and disposes on last release.
  const PrevImage = globalThis.Image;
  const created = [];
  globalThis.Image = makeStubImageClass(created);
  try {
    const a = createFacadeSurfaceMaterial('harbor');
    const b = createFacadeSurfaceMaterial('rain');
    const interiorImgs = created.filter(i => i.src.includes('interiors-grid.webp'));
    assert.equal(interiorImgs.length, 1, 'shared interior atlas should only issue 1 Image load');
    interiorImgs[0].onload();
    assert.deepEqual(await Promise.all([a.userData.interiorReady, b.userData.interiorReady]), [true, true]);
    const sharedTex = a.userData.facadeSurface.interiorUniforms.uInteriorAtlas.value;
    assert.equal(sharedTex, b.userData.facadeSurface.interiorUniforms.uInteriorAtlas.value);
    let sharedDisposals = 0;
    sharedTex.addEventListener('dispose', () => sharedDisposals++);
    a.userData.releaseOwnedAssets();
    assert.equal(sharedDisposals, 0, 'releasing first subscriber must keep shared interior texture alive');
    b.userData.releaseOwnedAssets();
    assert.equal(sharedDisposals, 1, 'releasing last subscriber must dispose shared interior texture once');
    a.dispose();
    b.dispose();
  } finally {
    globalThis.Image = PrevImage;
  }
});

test('Slice B4b foliage cards start synchronously, upgrade 2x2 quadrants across biomes without obstacle mutation, and double-dispose cleanly', async () => {
  const expectedQuadrants = {
    harbor: [0, 0],   // pine
    canal: [1, 0],    // broadleaf
    canyon: [0, 1],   // cypress
    snow: [1, 1],     // spruce
    wildfire: [1, 1]  // snag
  };

  for (const mission of MISSIONS) {
    const world = createWorld(new THREE.Scene(), mission);
    const obsSnapshot = JSON.stringify(world.obstacles);
    const canopy = createFoliageCardCanopy(world, mission);
    assert.equal(JSON.stringify(world.obstacles), obsSnapshot);
    assert.ok(canopy.cards.material.map?.isTexture, `${mission.mapKind}: synchronous fallback texture missing`);
    if (expectedQuadrants[mission.mapKind]) {
      assert.deepEqual(canopy.userData.atlasQuadrant, expectedQuadrants[mission.mapKind]);
    }
    canopy.update(1.0, 0, 8, 0, 0.5, 2, -1, 'high', false);
    assert.equal(canopy.visible, true);
    canopy.update(1.0, 0, 8, 0, 0.5, 2, -1, 'low', false);
    assert.equal(canopy.visible, false);

    canopy.dispose();
    canopy.dispose();
    world.dispose();
  }

  // Async botanical atlas upgrade with createImage seam
  const world = createWorld(new THREE.Scene(), MISSIONS[1]); // canal -> broadleaf [1, 0]
  const imgs = [];
  const canopy = createFoliageCardCanopy(world, MISSIONS[1], {
    createImage: url => {
      const img = { src: url, onload: null, onerror: null };
      imgs.push(img);
      return img;
    }
  });
  assert.equal(imgs.length, 3);
  assert.ok(imgs.some(i => i.src.includes('foliage-albedo.webp')));
  assert.ok(imgs.some(i => i.src.includes('foliage-normal.webp')));
  assert.ok(imgs.some(i => i.src.includes('foliage-orm.webp')));
  const initialMap = canopy.cards.material.map;
  for (const img of imgs) img.onload();
  assert.equal(await canopy.userData.atlasReady, true);
  assert.notEqual(canopy.cards.material.map, initialMap);
  assert.ok(canopy.cards.material.normalMap?.isTexture);
  assert.ok(canopy.cards.material.roughnessMap?.isTexture);
  assert.equal(canopy.cards.material.aoMap, canopy.cards.material.roughnessMap);
  assert.ok(Math.abs(canopy.cards.material.map.offset.x - 0.504) < 1e-4);
  assert.ok(Math.abs(canopy.cards.material.map.offset.y - 0.504) < 1e-4);

  const disposals = new Map();
  for (const tex of [initialMap, canopy.cards.material.map, canopy.cards.material.normalMap, canopy.cards.material.roughnessMap]) {
    disposals.set(tex, 0);
    tex.addEventListener('dispose', () => disposals.set(tex, disposals.get(tex) + 1));
  }
  canopy.dispose();
  canopy.dispose();
  for (const count of disposals.values()) assert.equal(count, 1);

  // Low tier skips upgrade; failure keeps fallback; late load after dispose does not resurrect.
  const lowImgs = [];
  const lowCanopy = createFoliageCardCanopy(world, MISSIONS[0], {
    quality: 'low',
    createImage: url => { lowImgs.push(url); return {}; }
  });
  assert.equal(lowImgs.length, 0);
  assert.equal(await lowCanopy.userData.atlasReady, false);
  lowCanopy.dispose();

  const failImgs = [];
  const failCanopy = createFoliageCardCanopy(world, MISSIONS[0], {
    createImage: url => { const img = { src: url, onload: null, onerror: null }; failImgs.push(img); return img; }
  });
  failImgs[1].onerror();
  assert.equal(await failCanopy.userData.atlasReady, false);
  assert.equal(failCanopy.cards.material.normalMap, null);
  failCanopy.dispose();

  const lateImgs = [];
  const lateCanopy = createFoliageCardCanopy(world, MISSIONS[0], {
    createImage: url => { const img = { src: url, onload: null, onerror: null }; lateImgs.push(img); return img; }
  });
  const lateCallbacks = lateImgs.map(i => i.onload);
  lateCanopy.dispose();
  for (const cb of lateCallbacks) cb?.();
  assert.equal(await lateCanopy.userData.atlasReady, false);
  assert.equal(lateCanopy.cards.material.normalMap, null);

  world.dispose();
});

test('Slice B5a world-remaster & createAtlasLandmarkLayer pick clear coordinates, handle mock loader/errors/late-dispose, and preserve obstacles', async () => {
  for (const mission of MISSIONS) {
    const scene = new THREE.Scene();
    const world = createWorld(scene, mission);
    const beforeObs = JSON.stringify(world.obstacles);

    let loadedUrl = null;
    const { scene: mockScene, geo, mat } = makeTestModelGlb(20); // oversized -> must scale < 10m
    let geoDisposals = 0;
    let matDisposals = 0;
    geo.addEventListener('dispose', () => geoDisposals++);
    mat.addEventListener('dispose', () => matDisposals++);

    const layer = createAtlasLandmarkLayer(world, mission, {
      loader: async url => {
        loadedUrl = url;
        return { scene: mockScene };
      }
    });
    assert.equal(layer.name, 'atlas-hero-landmark');
    assert.equal(layer.userData.tier, 'high');
    assert.equal(loadedUrl, `/atlas/landmarks/${mission.mapKind}-hero.glb`);
    assert.equal(JSON.stringify(world.obstacles), beforeObs);

    const pos = layer.userData.pedestal;
    assert.ok(Math.hypot(pos.x - mission.base.x, pos.z - mission.base.z) >= 12, `${mission.mapKind}: too close to base`);
    for (const s of mission.sites) {
      assert.ok(Math.hypot(pos.x - s.x, pos.z - s.z) >= 12, `${mission.mapKind}: too close to rescue site`);
    }
    for (const o of world.obstacles) {
      const clearX = Math.abs(pos.x - o.x) >= o.w * 0.5 + 4.5;
      const clearZ = Math.abs(pos.z - o.z) >= o.d * 0.5 + 4.5;
      assert.ok(clearX || clearZ, `${mission.mapKind}: overlaps obstacle`);
    }

    assert.equal(await layer.userData.ready, true);
    assert.equal(layer.userData.status, 'ready');
    layer.updateMatrixWorld(true);
    const size = new THREE.Box3().setFromObject(layer).getSize(new THREE.Vector3());
    assert.ok(Math.max(size.x, size.y, size.z) < 10, `${mission.mapKind}: scaled size exceeded 10m`);

    layer.userData.dispose();
    layer.userData.dispose();
    assert.equal(geoDisposals, 1);
    assert.equal(matDisposals, 1);
    world.dispose();
  }

  // Rejection fallback + late load after disposal + full createWorldRemaster mount
  const world = createWorld(new THREE.Scene(), MISSIONS[0]);
  const beforeObs = JSON.stringify(world.obstacles);
  const failLayer = createAtlasLandmarkLayer(world, MISSIONS[0], {
    loader: async () => { throw new Error('404 landmark'); }
  });
  assert.equal(await failLayer.userData.ready, false);
  assert.equal(failLayer.userData.status, 'fallback');
  failLayer.userData.dispose();

  let resolveLate;
  const lateLayer = createAtlasLandmarkLayer(world, MISSIONS[0], {
    loader: () => new Promise(r => { resolveLate = r; })
  });
  const lateModel = makeTestModelGlb(6);
  let lateGeoDisposals = 0;
  lateModel.geo.addEventListener('dispose', () => lateGeoDisposals++);
  lateLayer.userData.dispose();
  resolveLate({ scene: lateModel.scene });
  assert.equal(await lateLayer.userData.ready, false);
  assert.equal(lateLayer.children.length, 0);
  assert.equal(lateGeoDisposals, 1);

  const remaster = createWorldRemaster(world, MISSIONS[0], {
    landmarkLoader: async () => ({ scene: makeTestModelGlb(6).scene })
  });
  const mounted = remaster.getObjectByName('atlas-hero-landmark');
  assert.ok(mounted);
  assert.equal(await mounted.userData.ready, true);
  assert.equal(JSON.stringify(world.obstacles), beforeObs);
  remaster.userData.update(1.0, { quality: 'low', reduceMotion: false });
  assert.equal(mounted.visible, false);
  remaster.userData.update(1.5, { quality: 'high', reduceMotion: false });
  assert.equal(mounted.visible, true);
  remaster.userData.dispose();
  remaster.userData.dispose();
  world.dispose();
});

test('Slice B2 MissionHdrProbe manages single active probe, cancels stale requests, falls back on low/error, and double-disposes cleanly', async () => {
  const requests = [];
  const probe = new MissionHdrProbe({
    loader: url => new Promise((resolve, reject) => {
      const tex = new THREE.DataTexture(new Float32Array(4), 1, 1, THREE.RGBAFormat, THREE.FloatType);
      const item = { url, tex, resolve, reject, disposals: 0 };
      tex.addEventListener('dispose', () => item.disposals++);
      requests.push(item);
    })
  });
  const pmremTargets = [];
  const pmrem = {
    fromEquirectangular(tex) {
      assert.equal(tex.mapping, THREE.EquirectangularReflectionMapping);
      const rt = { texture: new THREE.Texture(), disposals: 0, dispose() { this.disposals++; this.texture.dispose(); } };
      pmremTargets.push(rt);
      return rt;
    }
  };

  const harborPromise = probe.load('harbor', pmrem, { quality: 'high' });
  const rainPromise = probe.load('rain', pmrem, { quality: 'high' });
  assert.equal(await harborPromise, false, 'superseded request must resolve false');
  requests[0].resolve(requests[0].tex);
  await Promise.resolve();
  assert.equal(requests[0].disposals, 1, 'stale HDR texture must be disposed');
  assert.equal(pmremTargets.length, 0, 'stale HDR texture must not generate PMREM');

  requests[1].resolve(requests[1].tex);
  assert.equal(await rainPromise, true);
  assert.equal(probe.snapshot().residentCount, 1);
  assert.equal(probe.snapshot().kind, 'rain');
  assert.equal(requests[1].disposals, 1, 'source HDR texture must be disposed after PMREM conversion');

  // Switching to low tier releases current probe and falls back cleanly
  assert.equal(await probe.load('rain', pmrem, { quality: 'low' }), false);
  assert.equal(probe.snapshot().residentCount, 0);
  assert.equal(pmremTargets[0].disposals, 1);

  // Error fallback
  const errPromise = probe.load('volcano', pmrem, { quality: 'high' });
  requests[2].reject(new Error('404 hdr'));
  assert.equal(await errPromise, false);
  assert.equal(probe.snapshot().status, 'fallback');

  probe.dispose();
  probe.dispose();
  assert.equal(probe.snapshot().status, 'disposed');
});

test('Slice B1 GP01Assets preserves embedded PBR maps and supports lod1 fallback to lod0', async () => {
  const { scene: embeddedScene, embedded } = makeTestModelGlb(4, false, true);
  const PrevImage = globalThis.Image;
  const pbrImgs = [];
  globalThis.Image = makeStubImageClass(pbrImgs);
  try {
    const cache = new GP01Assets(async url => {
      if (url.includes('/lod1/')) throw new Error('missing lod1');
      return { scene: embeddedScene };
    });
    cache.setQualityTier('low');
    assert.equal(cache.qualityTier, 'low');

    const actor = cache.create('helicopter-niko', new THREE.Group());
    assert.equal(await actor.userData.ready, true, 'lod1 failure should fall back cleanly to lod0');
    for (const img of pbrImgs) img.onload?.();

    const mesh = actor.userData.model.getObjectByName('Enamel upper panels');
    const mfd = actor.userData.model.getObjectByName('Cockpit MFD');
    assert.ok(mesh && mfd);
    assert.equal(mesh.material.normalMap, embedded.normalMap, 'embedded normalMap must not be clobbered');
    assert.equal(mesh.material.roughnessMap, embedded.roughnessMap, 'embedded roughnessMap must not be clobbered');
    assert.equal(mfd.material.emissiveMap, embedded.emissiveMap, 'embedded emissiveMap must not be clobbered');

    actor.userData.dispose();
    actor.userData.dispose();
    cache.dispose();
    cache.dispose();

    // Also verify lod1 loads cleanly when present
    const lod1Model = makeTestModelGlb(3);
    let requestedUrl = null;
    const lod1Cache = new GP01Assets(async url => {
      requestedUrl = url;
      return { scene: lod1Model.scene };
    });
    lod1Cache.setQualityTier('reduced');
    const lod1Actor = lod1Cache.create('airplane-niko', new THREE.Group());
    assert.equal(await lod1Actor.userData.ready, true);
    assert.equal(requestedUrl, '/gp01/lod1/airplane-niko-lod1.glb');
    lod1Actor.userData.dispose();
    lod1Cache.dispose();
  } finally {
    globalThis.Image = PrevImage;
  }
});

test('Slice B1b attachAtlasFleetModel mounts hero fleet GLBs, handles low/error/late-dispose, and double-disposes cleanly', async () => {
  for (const key of ['fleet-cutter', 'fleet-train', 'fleet-tender', 'fleet-telar']) {
    const group = new THREE.Group();
    const procChild = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial());
    group.add(procChild);
    let procDisposed = 0;
    group.userData.dispose = () => { procDisposed++; procChild.geometry.dispose(); procChild.material.dispose(); };

    const model = makeTestModelGlb(5);
    const ok = await attachAtlasFleetModel(group, key, {
      loader: async url => {
        assert.equal(url, `/atlas/fleet/${key}.glb`);
        return { scene: model.scene };
      }
    });
    assert.equal(ok, true);
    assert.equal(group.userData.atlasStatus, 'ready');
    assert.equal(procChild.visible, false);
    assert.ok(group.getObjectByName(`atlas-${key}`));
    group.userData.dispose();
    group.userData.dispose();
    assert.equal(procDisposed, 1);
  }

  const lowGroup = new THREE.Group();
  let calls = 0;
  assert.equal(await attachAtlasFleetModel(lowGroup, 'fleet-cutter', { quality: 'low', loader: async () => { calls++; return null; } }), false);
  assert.equal(calls, 0);

  const errGroup = new THREE.Group();
  const proc = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial());
  errGroup.add(proc);
  assert.equal(await attachAtlasFleetModel(errGroup, 'fleet-train', { loader: async () => { throw new Error('missing fleet'); } }), false);
  assert.equal(errGroup.userData.atlasStatus, 'fallback');
  assert.equal(proc.visible, true);
  proc.geometry.dispose();
  proc.material.dispose();

  let resolveLateFleet;
  const lateGroup = new THREE.Group();
  const lateFleet = makeTestModelGlb(5);
  let lateFleetGeoDisposals = 0;
  lateFleet.geo.addEventListener('dispose', () => lateFleetGeoDisposals++);
  const lateFleetPromise = attachAtlasFleetModel(lateGroup, 'fleet-tender', {
    loader: () => new Promise(r => { resolveLateFleet = r; })
  });
  lateGroup.userData.dispose();
  resolveLateFleet({ scene: lateFleet.scene });
  assert.equal(await lateFleetPromise, false);
  assert.equal(lateFleetGeoDisposals, 1);
});

test('Slice B5b attachAtlasSurvivor loads survivor-body/arm, preserves poseSurvivor continuity, falls back on error, and double-disposes cleanly', async () => {
  const person = createSurvivor(false, { variant: 0 });
  const mock = makeTestModelGlb(1, true);
  const ok = await attachAtlasSurvivor(person, false, {
    loader: async url => {
      assert.equal(url, '/atlas/crew-survivor.glb');
      return { scene: mock.scene };
    }
  });
  assert.equal(ok, true);
  assert.equal(person.userData.atlasStatus, 'ready');
  assert.ok(person.userData.atlasModel?.getObjectByName('survivor-body'));

  const rescue = { x: 0, z: 0, progress: 0 };
  const player = { x: 10, y: 12, z: 10 };
  poseSurvivor(person, player, rescue, true, false, 1.0, 0);
  const lockedZ = person.userData.arm.rotation.z;
  rescue.progress = 0.5;
  poseSurvivor(person, player, rescue, false, false, 1.0, 0);
  const liftZ = person.userData.arm.rotation.z;
  assert.notEqual(lockedZ, liftZ);
  rescue.progress = 0;
  poseSurvivor(person, player, rescue, false, true, 1.0, 0);
  const reducedZ = person.userData.arm.rotation.z;
  assert.notEqual(reducedZ, liftZ);

  person.userData.dispose();
  person.userData.dispose();

  const errPerson = createSurvivor(true, { variant: 1 });
  const errOk = await attachAtlasSurvivor(errPerson, true, {
    loader: async () => { throw new Error('missing survivor'); }
  });
  assert.equal(errOk, false);
  assert.equal(errPerson.userData.atlasStatus, 'fallback');
  poseSurvivor(errPerson, player, rescue, false, false, 0.5, 0);
  errPerson.userData.dispose();
  errPerson.userData.dispose();

  // Low tier skips survivor GLB load; late load after dispose releases cleanly
  const lowPerson = createSurvivor(false, { variant: 0 });
  let survivorLoads = 0;
  assert.equal(await attachAtlasSurvivor(lowPerson, false, { quality: 'low', loader: async () => { survivorLoads++; return null; } }), false);
  assert.equal(survivorLoads, 0);
  lowPerson.userData.dispose();

  let resolveLateSurvivor;
  const latePerson = createSurvivor(false, { variant: 2 });
  const lateModel = makeTestModelGlb(1, true);
  let lateSurvivorGeoDisposals = 0;
  lateModel.geo.addEventListener('dispose', () => lateSurvivorGeoDisposals++);
  const latePromise = attachAtlasSurvivor(latePerson, false, {
    loader: () => new Promise(r => { resolveLateSurvivor = r; })
  });
  latePerson.userData.dispose();
  resolveLateSurvivor({ scene: lateModel.scene });
  assert.equal(await latePromise, false);
  assert.equal(lateSurvivorGeoDisposals, 1);
});

test('Sidecar PBR binder sets flipY=false, obeys isDead cancellation, shares browser textures by refcount, and unbinds idempotently', () => {
  const mat = new THREE.MeshStandardMaterial({ color: '#8899aa', roughness: 0.5, metalness: 0.4 });
  mat.userData.atlasPbr = {
    albedo: '/gp01/tex/helicopter-niko-albedo.webp',
    normal: '/gp01/tex/helicopter-niko-normal.webp',
    orm: '/gp01/tex/helicopter-niko-orm.webp',
  };
  assert.equal(bindAtlasSidecarPbr(mat, () => false), null, 'headless Node without Image should no-op');

  const imgs = [];
  const unbind = bindAtlasSidecarPbr(mat, () => false, {
    createImage: url => {
      const img = { src: url, width: 64, height: 64, onload: null, onerror: null };
      imgs.push(img);
      return img;
    }
  });
  assert.equal(imgs.length, 3);
  for (const img of imgs) img.onload();
  assert.equal(mat.map.flipY, false);
  assert.equal(mat.normalMap.flipY, false);
  assert.equal(mat.roughnessMap.flipY, false);
  assert.equal(mat.aoMap, mat.roughnessMap);
  assert.equal(mat.color.getHexString(), 'ffffff');

  let disposals = 0;
  mat.map.addEventListener('dispose', () => disposals++);
  unbind();
  unbind();
  assert.equal(disposals, 1);
  mat.dispose();

  // Dead check prevents binding even if onload fires before unbind.
  const deadMat = new THREE.MeshStandardMaterial();
  deadMat.userData.atlasPbr = { albedo: '/gp01/tex/test-dead-albedo.webp' };
  const deadImgs = [];
  const deadUnbind = bindAtlasSidecarPbr(deadMat, () => true, {
    createImage: url => {
      const img = { src: url, onload: null, onerror: null };
      deadImgs.push(img);
      return img;
    }
  });
  deadImgs[0].onload();
  assert.equal(deadMat.map, null);
  deadUnbind();
  deadMat.dispose();

  // Shared browser Image cache across 2 instances refcounts and disposes once.
  const PrevImage = globalThis.Image;
  const sharedCreated = [];
  globalThis.Image = makeStubImageClass(sharedCreated);
  try {
    const m1 = new THREE.MeshStandardMaterial();
    const m2 = new THREE.MeshStandardMaterial();
    m1.userData.atlasPbr = { normal: '/gp01/tex/shared-normal.webp' };
    m2.userData.atlasPbr = { normal: '/gp01/tex/shared-normal.webp' };
    const u1 = bindAtlasSidecarPbr(m1, () => false);
    const u2 = bindAtlasSidecarPbr(m2, () => false);
    assert.equal(sharedCreated.length, 1, 'shared cache must load each sidecar URL once');
    sharedCreated[0].onload();
    assert.ok(m1.normalMap && m1.normalMap === m2.normalMap);
    assert.equal(m1.normalMap.flipY, false);
    let sharedDisposals = 0;
    m1.normalMap.addEventListener('dispose', () => sharedDisposals++);
    u1();
    assert.equal(sharedDisposals, 0);
    u2();
    u2();
    assert.equal(sharedDisposals, 1);
    m1.dispose();
    m2.dispose();
  } finally {
    globalThis.Image = PrevImage;
  }
});

test('Pass 2 B6 biome tiles, B5b emissive landmark sidecars, and quantized KHR_mesh_quantization GLBs satisfy contracts', async () => {
  const biomeKinds = ['asphalt', 'concrete', 'sandstone', 'snow', 'stone', 'basalt'];
  const slots = ['albedo', 'normal', 'orm'];
  for (const kind of biomeKinds) {
    assert.ok(BIOME_TILE_URLS[kind], `BIOME_TILE_URLS missing ${kind}`);
    for (const slot of slots) {
      const rel = `src/textures/atlas/biome-${kind}-${slot}.webp`;
      assert.equal(await fileExists(rel), true, `missing ${rel}`);
      assertValidWebpHeader(await readFile(path.join(ROOT_DIR, rel)), rel);
    }
  }

  for (const kind of ['canal', 'harbor', 'snow', 'glacier', 'rain', 'volcano']) {
    const rel = `public/atlas/tex/${kind}-hero-emissive.webp`;
    assert.equal(await fileExists(rel), true, `missing ${rel}`);
    assertValidWebpHeader(await readFile(path.join(ROOT_DIR, rel)), rel);
  }
  assertValidWebpHeader(await readFile(path.join(ROOT_DIR, 'public/atlas/tex/crew-survivor-emissive.webp')), 'crew-survivor-emissive.webp');

  const glbRels = [
    ...(await listMatchingFiles('public/gp01', '.glb')),
    ...(await listMatchingFiles('public/gp01/lod1', '.glb')),
    ...(await listMatchingFiles('public/atlas/fleet', '.glb')),
    ...(await listMatchingFiles('public/atlas/landmarks', '.glb')),
    'public/atlas/crew-survivor.glb',
  ];
  assert.equal(glbRels.length, 49, `expected 49 GLBs, found ${glbRels.length}`);

  for (const rel of glbRels) {
    const buf = await readFile(path.join(ROOT_DIR, rel));
    const jsonLen = buf.readUInt32LE(12);
    const gltfJson = JSON.parse(buf.subarray(20, 20 + jsonLen).toString('utf8').replace(/\0+$/, ''));
    const extUsed = gltfJson.extensionsUsed || [];
    const extReq = gltfJson.extensionsRequired || [];
    assert.ok(extUsed.includes('KHR_mesh_quantization'), `${rel}: missing KHR_mesh_quantization in extensionsUsed`);
    assert.ok(extReq.includes('KHR_mesh_quantization'), `${rel}: missing KHR_mesh_quantization in extensionsRequired`);
    assert.equal(extReq.includes('KHR_draco_mesh_compression'), false, `${rel}: unexpected Draco requirement`);
    assert.equal(extReq.includes('EXT_meshopt_compression'), false, `${rel}: unexpected Meshopt requirement`);

    const gltf = await new GLTFLoader().parseAsync(
      buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength),
      ''
    );
    assertValidGlbScene(gltf, rel, 13, false);
  }
});

test('bindBiomeTilePbr preserves headless no-op, RepeatWrapping with flipY=true, shared refcount, and idempotent disposal', () => {
  const headlessMat = new THREE.MeshStandardMaterial({ roughness: 0.9 });
  assert.equal(bindBiomeTilePbr(headlessMat, 'sandstone', { repeat: 8 }), null);

  const created = [];
  const isoMat = new THREE.MeshStandardMaterial({ roughness: 0.9 });
  const unbindIso = bindBiomeTilePbr(isoMat, 'sandstone', {
    applyAlbedo: true,
    repeat: 10,
    normalScale: 0.35,
    createImage: url => {
      const img = { src: url, width: 512, height: 512, onload: null, onerror: null };
      created.push(img);
      return img;
    }
  });
  assert.equal(created.length, 3);
  for (const img of created) img.onload();
  for (const tex of [isoMat.map, isoMat.normalMap, isoMat.roughnessMap]) {
    assert.ok(tex);
    assert.equal(tex.flipY, true);
    assert.equal(tex.wrapS, THREE.RepeatWrapping);
    assert.equal(tex.wrapT, THREE.RepeatWrapping);
    assert.equal(tex.repeat.x, 10);
    assert.equal(tex.repeat.y, 10);
  }
  assert.ok(Math.abs(isoMat.normalScale.x - 0.35) < 1e-6);
  let isoDisposals = 0;
  isoMat.normalMap.addEventListener('dispose', () => isoDisposals++);
  unbindIso();
  unbindIso();
  assert.equal(isoDisposals, 1);
  isoMat.dispose();

  const PrevImage = globalThis.Image;
  const sharedImgs = [];
  globalThis.Image = makeStubImageClass(sharedImgs);
  try {
    const m1 = new THREE.MeshStandardMaterial({ roughness: 0.9 });
    const m2 = new THREE.MeshStandardMaterial({ roughness: 0.9 });
    const u1 = bindBiomeTilePbr(m1, 'basalt', { repeat: 6, normalScale: 0.4 });
    const u2 = bindBiomeTilePbr(m2, 'basalt', { repeat: 6, normalScale: 0.4 });
    assert.equal(sharedImgs.length, 2, 'shared biome tile binder should request normal+orm once');
    for (const img of sharedImgs) img.onload();
    assert.ok(m1.normalMap && m1.normalMap === m2.normalMap);
    assert.ok(m1.roughnessMap && m1.roughnessMap === m2.roughnessMap);
    let disposals = 0;
    m1.normalMap.addEventListener('dispose', () => disposals++);
    m1.roughnessMap.addEventListener('dispose', () => disposals++);
    u1();
    assert.equal(disposals, 0);
    u2();
    u2();
    assert.equal(disposals, 2);
    m1.dispose();
    m2.dispose();
  } finally {
    globalThis.Image = PrevImage;
  }
});
