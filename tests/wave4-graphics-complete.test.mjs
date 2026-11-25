import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import { FlightView } from '../src/view.js';
import * as postEffects from '../src/post-effects.js';
import { MISSIONS } from '../src/config.js';
import { createWorld } from '../src/world.js';
import { applyEnvironmentSurfaces } from '../src/environment-surfaces.js';
import { createFacadeSurfaceMaterial } from '../src/facade-surfaces.js';
import { createStudioGraphicsRemaster } from '../src/studio-graphics-remaster.js';

test('Slice 1 (GFX-006 / GFX-036 / GFX-042): ?highEffects=1 works unclipped in production dist, SceneDepthRenderPass enforces NoToneMapping during linear HDR scene draws, and coastal/rooftop/helipad grime variations bind cleanly', () => {
  // 1. main.js must not strip ?highEffects=1 behind import.meta.env.DEV in built dist/
  const mainSrc = fs.readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
  assert.equal(
    /import\.meta\.env\.DEV\s*&&\s*params\.get\(\s*['"]highEffects['"]\s*\)/.test(mainSrc),
    false,
    'src/main.js must honor ?highEffects=1 in built dist/ without import.meta.env.DEV gate'
  );

  // 2. FlightView.setHighEffectsReviewMode and reviewsHighEffects must not depend on import.meta.env.DEV
  const viewSrc = fs.readFileSync(new URL('../src/view.js', import.meta.url), 'utf8');
  assert.equal(
    /function\s+reviewsHighEffects[\s\S]{0,120}isDevOrTestEnv/.test(viewSrc),
    false,
    'reviewsHighEffects must not block ?highEffects=1 in production dist builds'
  );

  // 3. SceneDepthRenderPass must force renderer.toneMapping = NoToneMapping during Pass A & Pass C
  //    and restore AgXToneMapping afterward so OutputPass performs the single AgX conversion
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#132438');
  const opaque = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial());
  const water = new THREE.Mesh(
    new THREE.PlaneGeometry(4, 4),
    new THREE.ShaderMaterial({ uniforms: { uDepthTex: postEffects.sharedDepthUniforms.uDepthTex } })
  );
  water.layers.set(postEffects.DEPTH_READER_LAYER);
  scene.add(opaque, water);

  const observedToneMappings = [];
  const depthTex = new THREE.DepthTexture(64, 64, THREE.UnsignedIntType);
  const rt1 = new THREE.WebGLRenderTarget(64, 64, {
    type: THREE.HalfFloatType,
    depthBuffer: true,
    depthTexture: depthTex,
  });
  const renderer = {
    autoClear: true,
    toneMapping: THREE.AgXToneMapping,
    target: null,
    getRenderTarget() { return this.target; },
    setRenderTarget(t) { this.target = t; },
    clear() {},
    render() {
      observedToneMappings.push(this.toneMapping);
    },
  };
  const pass = new postEffects.SceneDepthRenderPass(scene, new THREE.PerspectiveCamera(45, 1, 0.5, 500), {
    composer: { renderTarget1: rt1 },
    mainDepthTexture: depthTex,
    width: 64,
    height: 64,
    pixelRatio: 1,
  });
  pass.render(renderer, null, rt1);
  assert.equal(observedToneMappings.length, 3, 'expected Pass A + Pass B depth copy + Pass C renders');
  assert.ok(
    observedToneMappings.every((tm) => tm === THREE.NoToneMapping),
    'SceneDepthRenderPass Pass A/B/C must render with NoToneMapping so HDR > 1.0 reaches Bloom/OutputPass unclipped'
  );
  assert.equal(renderer.toneMapping, THREE.AgXToneMapping, 'SceneDepthRenderPass must restore renderer.toneMapping for OutputPass');
  pass.dispose();
  rt1.dispose();
  depthTex.dispose();

  // 4. GFX-042: coastal quay waterline darkening in environment-surfaces, roof grime in facade-surfaces, and helipad scorch ring in studio-graphics-remaster
  const harbor = MISSIONS[0];
  const worldScene = new THREE.Scene();
  const world = createWorld(worldScene, harbor, { texturedFacades: false });
  applyEnvironmentSurfaces(world, 'harbor', { quality: 'high' });
  const edgeMat = world.group.getObjectByName('box:edge').material;
  const eShader = {
    vertexShader: 'void main(){ #include <begin_vertex> }',
    fragmentShader: 'void main(){ #include <color_fragment>\n#include <roughnessmap_fragment> }',
    uniforms: {},
  };
  edgeMat.onBeforeCompile(eShader);
  assert.match(eShader.fragmentShader, /ncTidalWet/, 'environment-surfaces coastal quay walls should darken & polish within 0-1.2m tidal band');

  const facadeMat = createFacadeSurfaceMaterial('harbor');
  const fShader = {
    vertexShader: THREE.ShaderLib.standard.vertexShader,
    fragmentShader: THREE.ShaderLib.standard.fragmentShader,
    uniforms: {},
  };
  facadeMat.onBeforeCompile(fShader);
  assert.match(fShader.fragmentShader, /roofSootGrime/, 'facade-surfaces roof tiles should include rooftop soot/HVAC grime variation');
  facadeMat.userData.releaseOwnedAssets();
  facadeMat.dispose();

  const remaster = createStudioGraphicsRemaster(world, harbor, { quality: 'high' });
  const helipadScorch = remaster.group.getObjectByName('studio-helipad-scorch-decals');
  assert.ok(helipadScorch?.isInstancedMesh && helipadScorch.count >= 1, 'studio-graphics-remaster should add instanced helipad oil/exhaust scorch decals under H pads');

  remaster.dispose();
  world.dispose();
});

test('Slice 2 (GFX-025 / GFX-026): boss & storm/fire danger decals conform per-vertex to sloped terrain, FlightView drives SF-12 control surface deflections in flight, and hoist cable trails smoothly under lateral velocity', async () => {
  const { createAirplane } = await import('../src/airplane.js');
  const { createMapHazard } = await import('../src/dynamic-models.js');
  const { createWinchCable } = await import('../src/winch-cable.js');

  // 1. GFX-025: Boss telegraph decals conform to sloped terrain across ring & fill vertices (including encounter lane fallback)
  const slopedSurfaceY = (x, z) => 3.0 + x * 0.22 - z * 0.16;
  const dynamic = new THREE.Group();
  const boss = {
    id: 99,
    type: 'boss',
    dead: false,
    x: 10,
    y: 22,
    z: -12,
    angle: 0.4,
    hp: 100,
    maxHp: 100,
    bossTelegraph: {
      kind: 'aoe',
      phase: 'warn',
      x: 10,
      z: -12,
      r: 24,
      remaining: 0.6,
      duration: 1.2,
      color: '#ff9d54',
    },
  };
  const mockView = Object.assign(Object.create(FlightView.prototype), {
    menu: false,
    compatibility: false,
    qualityTier: 'high',
    qualityLevel: 'high',
    settings: { reduceMotion: false },
    dynamic,
    enemyModels: new Map([[99, Object.assign(new THREE.Group(), { userData: { enemyType: 'boss', baseScale: 1 } })]]),
    pickupModels: new Map(),
    destructibleModels: new Map(),
    bombModels: new Map(),
    mapHazardModels: new Map(),
    sensorBeaconModels: new Map(),
    supplyCrateModels: new Map(),
    game: {
      stage: 5,
      time: 4.0,
      player: { x: 0, y: 20, z: 10 },
      enemies: [boss],
      boss,
      pickups: [],
      destructibles: [],
      hazards: [],
      mapHazards: [],
      altitudeLimits: (x, z) => ({ surface: slopedSurfaceY(x, z), ceiling: 90 }),
    },
  });
  mockView.updateEntities(0.016, 4.0);
  assert.ok(mockView.bossTelegraphGroup?.visible, 'expected bossTelegraphGroup visible');
  mockView.bossTelegraphGroup.updateMatrixWorld(true);
  const ringMesh = mockView.bossTelegraphGroup.userData.ring;
  const posAttr = ringMesh.geometry.getAttribute('position');
  assert.ok(posAttr.count > 96, 'expected subdivided ring geometry for sloped terrain projection');
  const wp = new THREE.Vector3();
  let maxSlopeErr = 0;
  let minY = Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < posAttr.count; i++) {
    wp.fromBufferAttribute(posAttr, i).applyMatrix4(ringMesh.matrixWorld);
    const expectedY = slopedSurfaceY(wp.x, wp.z) + 0.32;
    maxSlopeErr = Math.max(maxSlopeErr, Math.abs(wp.y - expectedY));
    minY = Math.min(minY, wp.y);
    maxY = Math.max(maxY, wp.y);
  }
  assert.ok(maxY - minY > 4.0, `ring vertices must span sloped elevation (>4m delta), got ${(maxY - minY).toFixed(2)}m`);
  assert.ok(maxSlopeErr < 0.45, `ring vertices must hug sloped terrain within 0.45m, max error was ${maxSlopeErr.toFixed(2)}m`);

  // Also check storm hazard ring conforming in studio-graphics-remaster on Stage 05 (snow)
  const snowMission = MISSIONS.find((m) => m.mapKind === 'snow');
  const snowScene = new THREE.Scene();
  const snowWorld = createWorld(snowScene, snowMission, { texturedFacades: false });
  const stormDesc = { kind: 'storm', effect: 'snow', center: { x: -24, z: 16 }, r: 14 };
  const stormModel = createMapHazard(stormDesc);
  stormModel.userData.descriptor = stormDesc;
  const snowRemaster = createStudioGraphicsRemaster(snowWorld, snowMission, {
    quality: 'high',
    mapHazardModels: new Map([['storm-0', stormModel]]),
  });
  stormModel.userData.update({ ...stormDesc, x: -24, y: 18, z: 16, phase: 'warning', phaseProgress: 0.5 }, 2.0, false);
  stormModel.updateMatrixWorld(true);
  const boundary = stormModel.userData.boundary;
  const bWorldPos = new THREE.Vector3();
  bWorldPos.fromBufferAttribute(boundary.geometry.getAttribute('position'), 0).applyMatrix4(boundary.matrixWorld);
  assert.ok(bWorldPos.y < 8.0, `GFX-025: storm warning ring must project onto ground surface (<8m) instead of hovering at y=18 (got ${bWorldPos.y.toFixed(2)})`);
  snowRemaster.dispose();
  snowWorld.dispose();
  mockView.bossTelegraphGroup.userData.dispose();

  // 2. GFX-026: FlightView.update drives SF-12 airplane control surface deflections (ailerons, elevator, rudder)
  const planeMesh = createAirplane('#ff8754');
  const planeScene = new THREE.Scene();
  planeScene.fog = new THREE.FogExp2('#152d45', 0.003);
  const planeView = Object.assign(Object.create(FlightView.prototype), {
    disposed: false,
    menu: false,
    compatibility: false,
    qualityTier: 'high',
    qualityLevel: 'high',
    width: 1280,
    height: 720,
    settings: { reduceMotion: false, camera: 'mission' },
    renderSettings: { quality: 'high', reduceMotion: false },
    scene: planeScene,
    camera: new THREE.PerspectiveCamera(44, 16 / 9, 0.2, 700),
    cameraTarget: new THREE.Vector3(),
    look: new THREE.Vector3(),
    lookTarget: new THREE.Vector3(),
    sun: Object.assign(new THREE.DirectionalLight(), { shadow: { camera: new THREE.OrthographicCamera(-50, 50, 50, -50, 1, 200), mapSize: new THREE.Vector2(1024, 1024) } }),
    _sunOffset: new THREE.Vector3(-40, 80, 30),
    hemisphere: new THREE.HemisphereLight(),
    helicopter: planeMesh,
    shadow: new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial()),
    shield: new THREE.Mesh(new THREE.SphereGeometry(1), new THREE.MeshBasicMaterial()),
    winchArc: new THREE.Mesh(new THREE.RingGeometry(0.5, 1, 8), new THREE.MeshBasicMaterial()),
    winch: new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial()),
    baseBeacon: new THREE.Group(),
    world: { obstacles: [], group: new THREE.Group(), update() {}, setTreeWash() {} },
    flightEffects: { userData: { update() {} } },
    projectiles: { update() {} },
    mission: MISSIONS[0],
    game: {
      state: 'playing',
      time: 3.0,
      aircraft: 'airplane',
      speed: 38,
      rescues: [],
      shots: [],
      enemies: [],
      pickups: [],
      mapHazards: [],
      player: {
        x: 0, y: 22, z: 0,
        vx: 14, vz: -28,
        angle: 0.35,
        bank: 0.42,
        pitch: -0.20,
        throttle: 1.15,
        hp: 100, maxHp: 100, shield: 0, invulnerable: 0,
      },
      altitudeLimits: () => ({ surface: 1.2, ceiling: 90 }),
    },
    updateWingmate() {},
    updateRescueModels() {},
    updateEntities() {},
    updateCabinPips() {},
    updateCrashSpirals() {},
    sizeDeckCrew() {},
    updateLabels() {},
    updateCallouts() {},
    drawRadar() {},
    updateParticles() {},
    render() {},
  });
  planeView.sun.add(planeView.sun.target);
  planeView.prevPlayerAngle = 0.22;
  planeView.update(0.016, 3.0);
  assert.ok(Math.abs(planeMesh.userData.ailerons.port.rotation.x) > 0.08, 'SF-12 port aileron must deflect during banked turn');
  assert.equal(
    Math.sign(planeMesh.userData.ailerons.port.rotation.x),
    -Math.sign(planeMesh.userData.ailerons.starboard.rotation.x),
    'SF-12 port and starboard ailerons must deflect antisymmetrically'
  );
  assert.ok(Math.abs(planeMesh.userData.elevator.rotation.x) > 0.05, 'SF-12 elevator must deflect with pitch');
  assert.ok(Math.abs(planeMesh.userData.rudder.rotation.y) > 0.02, 'SF-12 rudder must deflect with turn yaw rate');
  planeMesh.userData.dispose();

  // 3. GFX-026: Hoist cable trails smoothly backward under lateral flight and settles when hovering still
  const cable = createWinchCable();
  const targetSite = { x: 0, y: 2, z: 0, status: 'waiting', progress: 0.25 };
  for (let step = 0; step < 15; step++) {
    cable.update(0.032, step * 0.032, {
      aircraft: 'helicopter',
      player: { x: 0, y: 16, z: 0, vx: 18, vz: -12, angle: 0 },
      target: targetSite,
      active: true,
      winching: true,
      progress: 0.25,
      windX: 0,
      windZ: 0,
      reduceMotion: false,
    });
  }
  const midSeg = cable.group.getObjectByName('Winch cable segment 5');
  assert.ok(midSeg.position.x < -0.15 && midSeg.position.z > 0.10, `winch cable midpoint should bow opposite lateral airspeed (got x=${midSeg.position.x.toFixed(2)}, z=${midSeg.position.z.toFixed(2)})`);
  cable.dispose?.();
});

test('Slice 3 (GFX-015 / GFX-016 / GFX-027): studio remaster retires legacy polyhedral blob trees when foliage cards are active, foliage-cards injects 0.75-1.35x scale/hue jitter + world-up snow normal frosting, and explosion/spray VFX bind soft-depth fade', async () => {
  const { createFoliageCardCanopy } = await import('../src/foliage-cards.js');
  const { createVfxManager } = await import('../src/vfx.js');
  const { createFlightEffects } = await import('../src/flight-effects.js');

  // 1. GFX-015: Harbor legacy polyhedral sphere:tree blob meshes are retired when studio-graphics-remaster runs on high/medium
  const harbor = MISSIONS[0];
  const hScene = new THREE.Scene();
  const hWorld = createWorld(hScene, harbor, { texturedFacades: true });
  const blobTrees = hWorld.group.getObjectByName('sphere:tree');
  assert.ok(blobTrees, 'expected baseline sphere:tree batch in harbor world');
  const hRemaster = createStudioGraphicsRemaster(hWorld, harbor, { quality: 'high' });
  assert.equal(blobTrees.visible, false, 'GFX-015: legacy icosahedral sphere:tree blob canopies must be hidden on HIGH tier');
  hRemaster.dispose();
  hWorld.dispose();

  // 2. GFX-016: Stage 05 Frostline foliage-cards applies 0.75-1.35x scale variation, per-instance hue jitter, and world-up normal snow frosting
  const snowMission = MISSIONS.find((m) => m.mapKind === 'snow');
  const sScene = new THREE.Scene();
  const sWorld = createWorld(sScene, snowMission, { texturedFacades: false });
  const canopy = createFoliageCardCanopy(sWorld, snowMission, { quality: 'high' });
  const cardsMat = canopy.cards.material;
  const fShader = {
    vertexShader: THREE.ShaderLib.standard.vertexShader,
    fragmentShader: THREE.ShaderLib.standard.fragmentShader,
    uniforms: {},
  };
  cardsMat.onBeforeCompile(fShader);
  assert.match(
    fShader.fragmentShader,
    /vFoliageWorldNormalY/,
    'GFX-016: snow foliage-cards shader must blend world-up normal snow frosting (vFoliageWorldNormalY)'
  );
  const uniqueColors = new Set();
  const col = new THREE.Color();
  for (let i = 0; i < canopy.cards.count; i++) {
    canopy.cards.getColorAt(i, col);
    uniqueColors.add(col.getHexString());
  }
  assert.ok(uniqueColors.size > 6, `GFX-016: expected >6 per-instance hue-jittered conifer tints, got ${uniqueColors.size}`);
  canopy.dispose();
  sWorld.dispose();

  // 3. GFX-027: VFX explosion spriteMat & downwashRingMat sample read-only sceneDepthTex via computeSoftDepthFade, and flight-effects boosts <14m water spray
  const vfxScene = new THREE.Scene();
  const vfx = createVfxManager(vfxScene, { compatibility: false, quality: 'high' });
  const explosionMesh = vfx.group.children[0];
  assert.ok(explosionMesh.material.uniforms?.uDepthTex, 'GFX-027: explosion spriteMat must bind shared uDepthTex');
  assert.match(explosionMesh.material.fragmentShader, /computeSoftDepthFade/, 'GFX-027: explosion spriteMat must apply soft-depth intersection');
  const downwashRingMesh = vfx.downwashGroup.children[1];
  assert.ok(downwashRingMesh.material.uniforms?.uDepthTex, 'GFX-027: downwashRingMat must bind shared uDepthTex');
  assert.match(downwashRingMesh.material.fragmentShader, /computeSoftDepthFade/, 'GFX-027: downwashRingMat must apply soft-depth intersection');
  vfx.dispose();

  const fx = createFlightEffects();
  const fxShader = {
    vertexShader: 'void main(){ #include <uv_vertex> }',
    fragmentShader: 'void main(){ vec4 diffuseColor = vec4(1.0); #include <color_fragment> }',
    uniforms: {},
  };
  fx.userData.wash.material.onBeforeCompile(fxShader);
  assert.match(fxShader.fragmentShader, /sprayRing/, 'GFX-027: flight-effects wash shader should include crisp water spray foam ring');
  fx.userData.dispose();
});


