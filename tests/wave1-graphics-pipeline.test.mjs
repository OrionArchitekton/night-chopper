import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { FlightView } from '../src/view.js';
import * as postEffects from '../src/post-effects.js';

globalThis.innerWidth = 128;
globalThis.innerHeight = 128;
globalThis.window ??= { addEventListener() {}, removeEventListener() {} };

function createComposerFixture({ highEffectsReview = false } = {}) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#132438');
  const waterMat = new THREE.ShaderMaterial({
    uniforms: {
      uDepthTex: postEffects.sharedDepthUniforms.uDepthTex,
    },
  });
  const water = new THREE.Mesh(new THREE.PlaneGeometry(10, 10), waterMat);
  water.name = 'Animated open water';
  const opaque = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), new THREE.MeshBasicMaterial());
  opaque.name = 'opaque-building';
  scene.add(opaque, water);

  const drawLog = [];
  const gl = {
    lost: false,
    NO_ERROR: 0,
    getError: () => 0,
    isContextLost() { return this.lost; },
  };
  const renderer = {
    autoClear: true,
    capabilities: { isWebGL2: true },
    outputColorSpace: THREE.SRGBColorSpace,
    shadowMap: { enabled: true },
    getContext: () => gl,
    getPixelRatio: () => 1,
    info: { render: { frame: 0, calls: 0 } },
    resetState() {},
    getClearColor: (target) => target?.set?.(0, 0, 0) ?? new THREE.Color(),
    setClearColor() {},
    getClearAlpha: () => 1,
    clear() {},
    clearDepth() {},
    target: null,
    getRenderTarget() { return this.target; },
    setRenderTarget(target) { this.target = target; },
    render(object, camera) {
      const boundDepth = postEffects.sharedDepthUniforms.uDepthTex.value;
      const targetDepth = this.target?.depthTexture ?? null;
      const forceClear = Boolean(object?.isScene && object.background?.isColor);
      drawLog.push({
        object,
        target: this.target,
        boundDepth,
        targetDepth,
        cameraMask: camera?.layers?.mask ?? -1,
        sceneBackground: object?.isScene ? object.background : null,
        wouldForceClear: Boolean(this.autoClear || forceClear),
      });
      this.info.render.frame++;
      this.info.render.calls = object === scene ? 2 : 1;
      scene.onAfterRender?.(this, scene, camera);
    },
    dispose() {},
  };

  const view = Object.assign(Object.create(FlightView.prototype), {
    scene,
    camera: new THREE.PerspectiveCamera(45, 1, 0.5, 500),
    renderer,
    qualityLevel: 'high',
    highEffectsReview,
    isSoftwareGl: false,
    sun: { shadow: {} },
    initEnvironment() {},
    setQuality(level) { if (this.bloomPass) this.bloomPass.enabled = level === 'high'; },
    clearMissionModels() {},
    labelLayer: {},
  });
  return { view, scene, water, drawLog };
}

test('GFX-036: SceneDepthRenderPass eliminates simultaneous FBO depth read/write across multi-frame ping-pong and strips MSAA/depth from renderTarget2', () => {
  assert.equal(typeof postEffects.SceneDepthRenderPass, 'function', 'expected SceneDepthRenderPass export in post-effects.js');

  const { view, water, drawLog } = createComposerFixture({ highEffectsReview: true });
  view.initPostProcessing();
  view.bloomPass.enabled = true;
  view.depthAoPass.enabled = true;
  view.contactShadowPass.enabled = true;

  assert.equal(view.composer.renderTarget2.samples, 0, 'renderTarget2 must not clone 4x MSAA color/depth buffers');
  assert.equal(view.composer.renderTarget2.depthBuffer, false, 'renderTarget2 must disable depthBuffer (-223 MiB VRAM at 4K)');
  assert.equal(view.composer.renderTarget2.depthTexture, null, 'renderTarget2 must not allocate a cloned DepthTexture');

  // Ensure water is tagged onto depth-reader layer so Layer 0 opaque pass never reads uDepthTex
  view.tagDepthReaderObjects?.(view.scene);
  assert.equal(water.layers.isEnabled(1), true, 'Animated open water should live on depth-reader layer 1');
  assert.equal(water.layers.isEnabled(0), false, 'Animated open water should be excluded from opaque layer 0 pass');

  // Render 4 consecutive frames to exercise odd/even EffectComposer swaps
  for (let frame = 0; frame < 4; frame++) {
    drawLog.length = 0;
    view.syncComposerDepthUniforms();
    view.composer.render();

    const sceneDraws = drawLog.filter((d) => d.object === view.scene);
    assert.ok(sceneDraws.length >= 2, `frame ${frame}: expected separate opaque + depth-reader scene draws`);
    for (const d of sceneDraws) {
      assert.equal(d.target, view.composer.renderTarget1, `frame ${frame}: scene must always render into renderTarget1`);
      assert.notEqual(
        d.boundDepth,
        d.targetDepth,
        `frame ${frame}: uDepthTex must NEVER equal active FBO depthTexture (WebGL2 feedback loop)`
      );
    }
    const waterDraw = sceneDraws[1];
    assert.ok(waterDraw.boundDepth?.isDepthTexture, `frame ${frame}: Layer 1 water pass must sample copied sceneDepthTexture`);
    assert.notEqual(waterDraw.boundDepth, view.mainDepthTexture, `frame ${frame}: copied depth texture must be distinct from mainDepthTexture`);
    assert.equal(waterDraw.sceneBackground, null, `frame ${frame}: Pass C must suppress scene.background Color so WebGLBackground forceClear does not wipe Layer 0`);
    assert.equal(waterDraw.wouldForceClear, false, `frame ${frame}: Pass C must never clear Pass A opaque color/depth`);
    assert.equal(Boolean(view.scene.background?.isColor), true, `frame ${frame}: scene.background must be restored after SceneDepthRenderPass`);
  }

  view.dispose();
});

test('GFX-006 / GFX-007 / GFX-021 / GFX-022: linear HDR fog & film grade shoulder, warmMissionShaders composer target, software review HDR probe, seamless sky repeat, and snow/glacier key-to-fill contrast', async () => {
  // 1. Trigger installHeightFog via a minimal FlightView construction / lighting call
  const { applyMissionLighting } = await import('../src/mission-lighting.js');
  const { createMissionSkyMaterial } = await import('../src/mission-sky.js');
  const { evaluateTacticalContrast } = await import('../src/tactical-diorama-lighting.js');

  const { view } = createComposerFixture({ highEffectsReview: true });
  view.isSoftwareGl = true;
  view.qualityTier = 'high';
  view.pmremGenerator = {
    fromScene: () => ({ texture: new THREE.Texture(), dispose() {} }),
    fromEquirectangular: () => ({ texture: new THREE.Texture(), dispose() {} }),
    dispose() {},
  };
  const fakeHdrTex = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
  view._hdrProbeLoader = () => Promise.resolve(fakeHdrTex);

  // Ensure height fog chunk is installed
  FlightView.installHeightFogForTest?.();
  assert.equal(
    THREE.ShaderChunk.fog_fragment.includes('sRGBTransferEOTF( vec4( fogColor'),
    false,
    'installHeightFog must not double-gamma-decode linear fogColor'
  );

  // 2. EnhancedFilmGradeShader must preserve linear HDR shoulder above 1.0 instead of squaring unclamped col
  assert.equal(
    postEffects.EnhancedFilmGradeShader.fragmentShader.includes('col * col * (3.0 - 2.0 * clamp(col, 0.0, 1.0))'),
    false,
    'EnhancedFilmGradeShader must not square unclamped HDR values > 1.0 before AgXToneMapping'
  );
  assert.match(
    postEffects.EnhancedFilmGradeShader.fragmentShader,
    /hdrExcess|max\(col\s*-\s*vec3\(1\.0\)|max\(col\s*-\s*1\.0/,
    'EnhancedFilmGradeShader must preserve linear HDR headroom above 1.0'
  );

  // 3. warmMissionShaders binds composer.readBuffer when usesBloom(view) is active
  view.initPostProcessing();
  view.bloomPass.enabled = true;
  let compileTarget = 'unset';
  view.renderer.compile = () => {
    compileTarget = view.renderer.getRenderTarget();
    return new Set();
  };
  await view.warmMissionShaders();
  assert.equal(
    compileTarget,
    view.composer.renderTarget1,
    'warmMissionShaders must bind composer renderTarget1 so linear non-tonemapped shader variants compile once'
  );
  assert.equal(view.renderer.getRenderTarget(), null, 'warmMissionShaders must restore previous renderTarget');

  // 4. GFX-007: software GL with highEffectsReview loads MissionHdrProbe and reaches hdrProbeStatus === ready
  view.updateBiomeEnvironment = FlightView.prototype.updateBiomeEnvironment.bind(view);
  view.updateBiomeEnvironment('harbor');
  assert.ok(view.hdrProbe, 'MissionHdrProbe should instantiate under isSoftwareGl when highEffectsReview is enabled');
  await view.hdrProbe.ready;
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(view.hdrProbeStatus, 'ready', 'view.hdrProbeStatus should report ready after HDR probe load');

  // 5. GFX-021: mission-sky photographicBackdrop mirrors multi-repeat azimuth tiles seamlessly
  const skyMat = createMissionSkyMaterial({ environment: false });
  assert.match(
    skyMat.fragmentShader,
    /backdropAzimuthRepeat\s*>\s*1\.05|mod\(tileIdx/,
    'photographicBackdrop should mirror multi-tile azimuth repeats to prevent Stage 02 180-deg sky seam'
  );
  skyMat.dispose();

  // 6. GFX-022: snow & glacier directional key-to-fill sculpture (ambient <= 0.62, key/hemi >= 4.2, fog <= 0.0050)
  for (const kind of ['snow', 'glacier']) {
    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2();
    scene.background = new THREE.Color();
    const rig = {
      scene,
      renderer: {},
      sun: new THREE.DirectionalLight(),
      fill: new THREE.DirectionalLight(),
      hemisphere: new THREE.HemisphereLight(),
      moon: { position: new THREE.Vector3(), material: new THREE.MeshBasicMaterial() },
      stars: { material: new THREE.PointsMaterial() },
      skyMaterial: createMissionSkyMaterial(),
      mission: { mapKind: kind },
    };
    applyMissionLighting(rig, kind);
    assert.ok(rig.hemisphere.intensity <= 0.62, `${kind}: hemisphere intensity ${rig.hemisphere.intensity} must stay <= 0.62`);
    assert.ok(rig.sun.intensity / rig.hemisphere.intensity >= 4.2, `${kind}: key/hemi ratio must be >= 4.2`);
    assert.ok(rig.scene.fog.density <= 0.0050, `${kind}: fog density ${rig.scene.fog.density} must stay <= 0.0050`);
    assert.ok(evaluateTacticalContrast(kind).contrastRatio >= 3.5, `${kind}: tactical contrast must stay >= 3.5:1`);
    rig.skyMaterial.dispose();
    rig.moon.material.dispose();
    rig.stars.material.dispose();
  }

  view.hdrProbe?.dispose?.();
  view.dispose();
});

test('GFX-001 / GFX-003 / GFX-042: >=0.55m flood trough clearance, radially densified shore water mesh, FBM capillary ripples (zero fract polka-dots), 1024px culling reflector, and tidal waterline plinth staining', async () => {
  const { MISSIONS } = await import('../src/config.js');
  const { createWorld } = await import('../src/world.js');
  const districtWater = await import('../src/district-water.js');
  const waterReflectionMod = await import('../src/water-reflection.js');
  const { createFoundationPlinths } = await import('../src/foundation-plinths.js');

  assert.equal(typeof districtWater.stabilizeWorldWaterClearance, 'function', 'expected stabilizeWorldWaterClearance export');
  assert.equal(typeof waterReflectionMod.REFLECTION_SKIP_LAYER, 'number', 'expected REFLECTION_SKIP_LAYER export');

  // 1. GFX-001: Stage 07 Rain flood slab clearance >= 0.55m below max wave trough & subdivided near-field water
  const rainMission = MISSIONS.find((m) => m.mapKind === 'rain');
  const rainScene = new THREE.Scene();
  const rainWorld = createWorld(rainScene, rainMission, { texturedFacades: true });
  const clearanceReport = districtWater.stabilizeWorldWaterClearance(rainWorld, rainMission, { quality: 'high' });
  assert.ok(clearanceReport.minFloodClearanceBelowTrough >= 0.55, `expected >=0.55m trough clearance, got ${clearanceReport.minFloodClearanceBelowTrough}`);
  assert.ok(clearanceReport.nearFieldCellPitch <= 2.4, `expected <=2.4m near-field water cell pitch, got ${clearanceReport.nearFieldCellPitch}`);

  // 2. GFX-003: Enhanced water + finishBasinWater replace fract() circular ring grids with domain-warped FBM capillary normals
  const waterMesh = rainWorld.group.getObjectByName('Animated open water');
  const compiledShader = {
    uniforms: {},
    vertexShader: waterMesh.material.vertexShader,
    fragmentShader: waterMesh.material.fragmentShader,
  };
  waterMesh.material.onBeforeCompile(compiledShader);
  assert.equal(
    compiledShader.fragmentShader.includes('vec2 rCell=fract(vWorldPos.xz*0.72)-0.5;'),
    false,
    'polka-dot rCell=fract(vWorldPos.xz*0.72) ring grid must be removed'
  );
  assert.equal(
    compiledShader.fragmentShader.includes('vec2 rainP=vWorldPos.xz*2.1, rainCell=floor(rainP);'),
    false,
    'polka-dot rainCell=floor(vWorldPos.xz*2.1) ring grid must be removed'
  );
  assert.match(compiledShader.fragmentShader, /ncCapillaryFbm/, 'expected dual-octave FBM capillary ripple function');

  // 3. GFX-003: createWaterReflection supports maxSize: 1024 on live WebGL HIGH while keeping default 512 and skipping REFLECTION_SKIP_LAYER
  const hiRefl = waterReflectionMod.createWaterReflection(waterMesh, { maxSize: 1024, maxHz: 60 });
  hiRefl.resize(1440, 900);
  assert.equal(hiRefl.stats.maxSize, 1024, 'HIGH WebGL water reflector should allow 1024px maxSize');
  assert.equal(hiRefl.stats.width, 1024, '1440x900 should scale cleanly to 1024px width');
  hiRefl.dispose();

  // 4. GFX-042: foundation-plinths injects wet tidal waterline darkening (0-1.25m above water) within <= 2 draw calls
  const harborMission = MISSIONS[0];
  const harborScene = new THREE.Scene();
  const harborWorld = createWorld(harborScene, harborMission, { texturedFacades: false });
  const plinths = createFoundationPlinths(harborWorld, harborMission, null, { quality: 'high' });
  assert.ok(plinths.stats.drawCalls <= 2, 'tidal waterline band must not exceed 2 draw calls');
  const plinthMat = plinths.group.getObjectByName('foundation-plinths-masonry').material;
  const pShader = {
    uniforms: {},
    vertexShader: THREE.ShaderLib.standard.vertexShader,
    fragmentShader: THREE.ShaderLib.standard.fragmentShader,
  };
  plinthMat.onBeforeCompile(pShader);
  assert.match(pShader.fragmentShader, /vPlinthWorldY/, 'expected height-based tidal waterline band in plinth shader');

  plinths.dispose();
  harborWorld.dispose();
  rainWorld.dispose();
});

test('GFX-002 / GFX-013 / GFX-014 / GFX-017 / GFX-028: indexed creased perimeter & kitbash BufferGeometry (>=85% shared vertices), applyAlbedo:true + triplanar cliff projection, and soft bokeh snow billboards', async () => {
  const fs = await import('node:fs');
  const { MISSIONS } = await import('../src/config.js');
  const { createWorld } = await import('../src/world.js');
  const { createWorldRemaster } = await import('../src/world-remaster.js');
  const { createRooftopKitbash } = await import('../src/rooftop-kitbash.js');
  const { applyEnvironmentSurfaces } = await import('../src/environment-surfaces.js');
  const { createAtmosphere } = await import('../src/atmosphere.js');

  // 1. GFX-002: Canyon stepped buttes, Islands sea arches, and Glacier icebergs must be indexed with >= 85% vertex sharing
  for (const [kind, targetName] of [
    ['canyon', 'remaster-perimeter-buttes'],
    ['islands', 'remaster-perimeter-arches'],
    ['glacier', 'remaster-perimeter-icebergs'],
  ]) {
    const mission = MISSIONS.find((m) => m.mapKind === kind);
    const scene = new THREE.Scene();
    const world = createWorld(scene, mission, { texturedFacades: false });
    const remaster = createWorldRemaster(world, mission);
    const mesh = remaster.getObjectByName(targetName);
    assert.ok(mesh?.geometry, `${kind}: expected ${targetName}`);
    assert.ok(mesh.geometry.index !== null, `${kind}: ${targetName} must preserve indexed BufferGeometry`);

    const idxArr = mesh.geometry.index.array;
    const vCount = mesh.geometry.getAttribute('position').count;
    const refCounts = new Uint16Array(vCount);
    for (let i = 0; i < idxArr.length; i++) refCounts[idxArr[i]]++;
    let sharedVerts = 0;
    for (let v = 0; v < vCount; v++) {
      if (refCounts[v] >= 2) sharedVerts++;
    }
    const sharingRatio = sharedVerts / Math.max(1, vCount);
    assert.ok(
      sharingRatio >= 0.85,
      `${kind}: ${targetName} expected >=85% shared vertices, got ${(sharingRatio * 100).toFixed(1)}%`
    );
    remaster.userData.dispose();
    world.dispose();
  }

  // 2. GFX-002 / GFX-013: rooftop-kitbash meshes preserve indexed BufferGeometry (zero toNonIndexed soup)
  const harbor = MISSIONS[0];
  const hScene = new THREE.Scene();
  const hWorld = createWorld(hScene, harbor, { texturedFacades: false });
  const kitbash = createRooftopKitbash(hWorld, harbor);
  let checkedKitbashGeos = 0;
  kitbash.traverse((obj) => {
    if ((obj.isMesh || obj.isInstancedMesh) && obj.geometry) {
      assert.ok(obj.geometry.index !== null, `rooftop-kitbash ${obj.name} must remain indexed`);
      checkedKitbashGeos++;
    }
  });
  assert.ok(checkedKitbashGeos > 0, 'expected rooftop-kitbash meshes');
  kitbash.dispose();
  hWorld.dispose();

  // 3. GFX-014 & GFX-017: environment-surfaces enables applyAlbedo: true and world-space triplanar cliff projection
  const envSrc = fs.readFileSync(new URL('../src/environment-surfaces.js', import.meta.url), 'utf8');
  assert.match(envSrc, /applyAlbedo:\s*true/, 'environment-surfaces.js must pass applyAlbedo: true to bindBiomeTilePbr');

  const canyon = MISSIONS.find((m) => m.mapKind === 'canyon');
  const cScene = new THREE.Scene();
  const cWorld = createWorld(cScene, canyon, { texturedFacades: false });
  applyEnvironmentSurfaces(cWorld, 'canyon', { quality: 'high' });
  const groundMat = cWorld.group.getObjectByName('box:ground').material;
  const testShader = {
    vertexShader: 'varying vec2 vMapUv; varying vec2 vNormalMapUv; varying vec2 vRoughnessMapUv; void main(){ #include <begin_vertex> }',
    fragmentShader: 'uniform vec3 diffuse; varying vec2 vMapUv; void main(){ #include <map_fragment>\n#include <color_fragment>\n#include <roughnessmap_fragment>\n#include <normal_fragment_maps>\n }',
    uniforms: {},
  };
  groundMat.onBeforeCompile(testShader);
  assert.match(testShader.fragmentShader, /ncTriplanarSample|ncCliffBlend/, 'expected world-space triplanar cliff projection in environment-surfaces shader');
  cWorld.dispose();

  // 4. GFX-028: Snow atmosphere uses soft bokeh billboard shader instead of faceted IcosahedronGeometry
  const snowMission = MISSIONS.find((m) => m.mapKind === 'snow');
  const atmos = createAtmosphere(snowMission, { compatibility: false });
  const snowParticles = atmos.userData.particles;
  assert.equal(snowParticles.geometry.type, 'PlaneGeometry', 'WebGL snow particles should use soft billboard PlaneGeometry');
  atmos.userData.dispose();
});

test('GFX-005 / GFX-008 / GFX-010 / GFX-012 / GFX-018 / GFX-023 / GFX-024 / GFX-027 / GFX-029 / GFX-037: studio remaster pass, GP01 PBR split, metric crew scale, rotor/shield shaders, soft-depth searchlight, volcano magma caldera, and autostart camera snap', async () => {
  const { readFile } = await import('node:fs/promises');
  const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
  const { MISSIONS } = await import('../src/config.js');
  const { createWorld, createHelicopter } = await import('../src/world.js');
  const { createMapHazard, createRoleEnemy } = await import('../src/dynamic-models.js');
  const { createSearchlightCone } = await import('../src/vfx.js');
  const { GP01Assets } = await import('../src/gp01-assets.js');
  const studioRemaster = await import('../src/studio-graphics-remaster.js');

  // 1. GFX-005 & GFX-012: Citadel tower PBR cladding + authored-facade legacy window overlap purge
  const citadel = MISSIONS.find((m) => m.mapKind === 'citadel');
  const citScene = new THREE.Scene();
  const citWorld = createWorld(citScene, citadel, { texturedFacades: true });
  const beforeObstacles = structuredClone(citWorld.obstacles);
  const citPass = studioRemaster.createStudioGraphicsRemaster(citWorld, citadel, { quality: 'high' });
  citScene.add(citPass.group);

  assert.deepEqual(citWorld.obstacles, beforeObstacles, 'studio remaster pass must never mutate flight obstacles');
  const rawStoneCyl = citWorld.group.getObjectByName('cylinder:stone');
  if (rawStoneCyl) {
    assert.equal(rawStoneCyl.visible, false, 'GFX-005: raw untextured cylinder:stone castle towers must be hidden');
  }
  assert.ok(citPass.group.getObjectByName('studio-remaster-towers'), 'GFX-005: expected PBR ashlar bastion towers');
  assert.ok(citPass.stats.culledWindowOverlays > 0, 'GFX-012: expected legacy box:window / box:warm facade overlaps culled');
  citPass.dispose();
  citWorld.dispose();

  // 2. GFX-029 & GFX-025: Stage 10 Volcano cracked magma caldera shader + replacement of 5-sided paper-cutout fire cones
  const volcano = MISSIONS.find((m) => m.mapKind === 'volcano');
  const volScene = new THREE.Scene();
  const volWorld = createWorld(volScene, volcano, { texturedFacades: true });
  const fireHazard = createMapHazard({ kind: 'fire', center: { x: 6, z: -8 }, radius: 13 });
  const mapHazards = new Map([['fire-0', fireHazard]]);
  const volPass = studioRemaster.createStudioGraphicsRemaster(volWorld, volcano, { quality: 'high', mapHazardModels: mapHazards });
  volScene.add(volPass.group);
  volPass.update(4.2, { quality: 'high', reduceMotion: false });

  const magmaPool = volPass.group.getObjectByName('studio-remaster-volcano-magma-pool');
  assert.ok(magmaPool?.isMesh, 'GFX-029: expected black-crust cracked magma caldera shader mesh on Stage 10');
  let fiveSidedSpikesVisible = 0;
  fireHazard.traverse((node) => {
    if (node.isMesh && node.visible && node.geometry?.parameters?.radialSegments === 5) {
      fiveSidedSpikesVisible++;
    }
  });
  assert.equal(fiveSidedSpikesVisible, 0, 'GFX-029: 5-sided paper-cutout fire cones must be replaced');
  volPass.dispose();
  volWorld.dispose();

  // 3. GFX-018: Saucer shield enemy retrofitted into grounded gunmetal twin-ducted SAR EW rotorcraft
  const shieldEnemy = createRoleEnemy('shield', false, { quality: 'high' });
  studioRemaster.retrofitEnemyVisual(shieldEnemy, 'shield', false);
  assert.ok(shieldEnemy.getObjectByName('studio-ew-rotorcraft'), 'GFX-018: expected twin-ducted SAR EW rotorcraft retrofit on shield enemy');

  // 4. GFX-008 & GFX-023: GP01 hero helicopter separates clearcoat paint, brushed metal hardware, and dark glass + cross-fades flight blades <= 0.10
  const loadGlb = async (url) => {
    const buf = await readFile(new URL('../public' + url, import.meta.url));
    return new GLTFLoader().parseAsync(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), '');
  };
  const gpCache = new GP01Assets(loadGlb);
  const heli = gpCache.create('helicopter-niko', createHelicopter());
  await heli.userData.ready;
  const heliMats = [];
  heli.userData.model.traverse((o) => {
    if (o.isMesh && o.material) heliMats.push(o.material);
  });
  assert.ok(heliMats.some((m) => m.isMeshPhysicalMaterial && m.clearcoat >= 0.7), 'GFX-008: expected clearcoat cowling material');
  assert.ok(heliMats.some((m) => m.metalness >= 0.72 && m.roughness <= 0.36), 'GFX-008: expected brushed metallic hardware material');
  assert.ok(heliMats.some((m) => m.userData?.previewSurfaceKind === 5 && m.roughness === 0.16), 'GFX-008: expected dark canopy glass');

  heli.userData.animate(5.0, false, 0, false);
  const rotorMesh = heli.userData.rotorNodes.find((r) => r.node.name === 'main-rotor');
  let bladeOpacity = 1;
  rotorMesh?.node.traverse((c) => {
    if (c.isMesh && c.material?.transparent) bladeOpacity = Math.min(bladeOpacity, c.material.opacity);
  });
  assert.ok(bladeOpacity <= 0.10, `GFX-023: airborne discrete rotor blade opacity expected <= 0.10, got ${bladeOpacity}`);
  heli.userData.dispose();
  gpCache.dispose();

  // 5. GFX-027: Searchlight cone samples read-only sceneDepthTexture via computeSoftDepthFade
  const cone = createSearchlightCone();
  assert.ok(cone.material.uniforms.uDepthTex, 'GFX-027: searchlight cone must bind shared uDepthTex uniform');
  assert.match(cone.material.fragmentShader, /computeSoftDepthFade/, 'GFX-027: searchlight cone must apply soft depth intersection');
  cone.geometry.dispose();
  cone.material.dispose();

  // 6. GFX-010, GFX-024 & GFX-037: metric sizeDeckCrew [1.0, 1.05], steep Fresnel^3.8 shield, and instant chase framing on !fromMenu autostart
  const crewDummy = new THREE.Object3D();
  crewDummy.visible = true;
  crewDummy.position.set(10, 2, -15);
  const mockView = Object.assign(Object.create(FlightView.prototype), {
    deckCrew: crewDummy,
    project: (x, y) => ({ x, y: y * 2, visible: true }),
  });
  mockView.sizeDeckCrew();
  assert.ok(crewDummy.scale.x >= 0.98 && crewDummy.scale.x <= 1.06, `GFX-010: sizeDeckCrew scale ${crewDummy.scale.x} must stay 1:1 metric [1.0, 1.05]`);

  const viewSrc = await readFile(new URL('../src/view.js', import.meta.url), 'utf8');
  assert.match(viewSrc, /pow\(1\.0-ndotv,\s*3\.8\)/, 'GFX-024: shield shader must use steep 3.8 Fresnel exponent');

  const autoGame = {
    stage: 0,
    mission: MISSIONS[0],
    aircraft: 'helicopter',
    pilot: 'niko',
    upgrades: {},
    player: { x: -20, y: 14, z: 30, angle: 0 },
    setObstacles() {},
  };
  const autoView = Object.assign(Object.create(FlightView.prototype), {
    menu: false,
    currentMission: 0,
    settings: { reduceMotion: false, camera: 'mission' },
    world: { obstacles: [] },
    helicopter: new THREE.Group(),
    camera: new THREE.PerspectiveCamera(44, 16 / 9, 0.2, 700),
    look: new THREE.Vector3(),
    setAircraft() {},
    setUpgrades() {},
  });
  autoView.setGame(autoGame);
  assert.ok(
    autoView.camera.position.y < autoGame.player.y + 16,
    `GFX-037: !fromMenu autostart must snap chase camera below y+16 instead of y+66 fog drop (got ${autoView.camera.position.y})`
  );
});




