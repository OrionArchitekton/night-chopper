import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { MISSIONS } from '../src/config.js';
import {
  HERO_RIM_UNIFORMS,
  MIN_DIORAMA_CONTRAST_RATIO,
  applyTacticalDioramaLighting,
  computeContrastRatio,
  evaluateTacticalContrast,
  setGridBlackout,
  uGridBlackout,
} from '../src/tactical-diorama-lighting.js';
import { applyMissionLighting } from '../src/mission-lighting.js';
import { createMissionSkyMaterial } from '../src/mission-sky.js';
import { createFacadeSurfaceMaterial } from '../src/facade-surfaces.js';
import { finishAirframePaint } from '../src/airframe-finishes.js';
import { finishBossMaterial } from '../src/boss-finishes.js';
import { applyBiomeBloom } from '../src/bloom-tuning.js';
import { createInterceptorLabels, positionInterceptorLabels } from '../src/interceptor-visual.js';
import { createCrashSpiralPool, spawnEnemyCrashSpiral, stepCrashSpirals } from '../src/enemy-crash.js';
import { createBeacon, createSurvivor } from '../src/world.js';
import { createVfxManager } from '../src/vfx.js';
import { FlightView } from '../src/view.js';

function makeLightingRig() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color();
  scene.fog = new THREE.FogExp2();
  const helicopter = new THREE.Group();
  helicopter.add(new THREE.Mesh(
    new THREE.BoxGeometry(2, 1, 3),
    new THREE.MeshStandardMaterial({ color: '#39617a', roughness: 0.45, metalness: 0.1 })
  ));
  scene.add(helicopter);
  return {
    scene,
    helicopter,
    renderer: { toneMappingExposure: 1.0, shadowMap: { enabled: true } },
    sun: new THREE.DirectionalLight('#ffffff', 2.0),
    fill: new THREE.DirectionalLight('#8ac8ff', 0.15),
    hemisphere: new THREE.HemisphereLight('#a4b8d0', '#2b3848', 0.8),
    moon: { position: new THREE.Vector3(), material: new THREE.MeshBasicMaterial() },
    stars: { material: new THREE.PointsMaterial() },
    skyMaterial: createMissionSkyMaterial(),
    baseLighting: { sunColor: new THREE.Color() },
    mission: { mapKind: 'harbor' },
  };
}

test('G-03 tactical diorama lighting achieves >= 3.5:1 luminance contrast across dark, rain, fire, and all 10 biomes', () => {
  const darkRainFire = ['harbor', 'canal', 'rain', 'wildfire', 'volcano'];
  for (const kind of darkRainFire) {
    const direct = evaluateTacticalContrast(kind);
    assert.ok(
      direct.contrastRatio >= MIN_DIORAMA_CONTRAST_RATIO,
      `${kind} expected >= ${MIN_DIORAMA_CONTRAST_RATIO}:1 contrast, got ${direct.contrastRatio.toFixed(2)}:1`
    );
    assert.ok(direct.tier3HeroLuma > direct.tier1TerrainLuma, `${kind} hero tier must read brighter than terrain tier`);
  }

  const rig = makeLightingRig();
  for (const mission of MISSIONS) {
    rig.mission = mission;
    applyMissionLighting(rig, mission.mapKind);
    const calibrated = applyTacticalDioramaLighting(rig, mission);
    assert.ok(
      calibrated.contrastRatio >= 3.5,
      `${mission.mapKind} calibrated contrast expected >= 3.5:1, got ${calibrated.contrastRatio.toFixed(2)}:1`
    );
    if (['canal', 'islands', 'rain', 'snow'].includes(mission.mapKind)) {
      assert.ok(rig.fill.intensity < rig.sun.intensity * 0.1, `${mission.mapKind} fill ratio invariant preserved`);
    }
  }

  let foundRimOnHero = false;
  rig.helicopter.traverse((o) => {
    if (o.isMesh && o.material?.userData?.heroFresnelRim?.attached) foundRimOnHero = true;
  });
  assert.equal(foundRimOnHero, true, 'hero airframe receives Fresnel rim attachment');
  assert.ok(computeContrastRatio('#ffffff', '#000000') > 20);

  // Airframe and boss finish shaders include hero Fresnel rim without extra sampler2D textures
  const paintMat = new THREE.MeshStandardMaterial({ color: '#e69b30', roughness: 0.4, metalness: 0.2 });
  assert.equal(finishAirframePaint(paintMat), true);
  const paintShader = { vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
  paintMat.onBeforeCompile(paintShader);
  assert.match(paintShader.fragmentShader, /ncEvaluateHeroRim\(/);
  paintMat.dispose();

  const bossArmor = new THREE.MeshStandardMaterial({ name: 'Enamel upper panels', color: '#455666' });
  finishBossMaterial(bossArmor, 'boss-gunship');
  const bossShader = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
  bossArmor.onBeforeCompile(bossShader);
  assert.match(bossShader.fragmentShader, /ncEvaluateHeroRim\(/);
  bossArmor.dispose();

  rig.skyMaterial.dispose();
  rig.moon.material.dispose();
  rig.stars.material.dispose();
});

test('uGridBlackout dims building facades and window emissives while preserving hero rim and beacon contrast', () => {
  const prevBlackout = uGridBlackout.value;
  try {
    const facadeMat = createFacadeSurfaceMaterial('canal');
    const shader = {
      uniforms: {},
      vertexShader: THREE.ShaderLib.standard.vertexShader,
      fragmentShader: THREE.ShaderLib.standard.fragmentShader,
    };
    facadeMat.onBeforeCompile(shader);
    assert.equal(shader.uniforms.uGridBlackout, uGridBlackout);
    assert.match(shader.fragmentShader, /uGridBlackout/);

    const winMat = new THREE.MeshStandardMaterial({ color: '#9ee8f0', emissive: '#9ee8f0', emissiveIntensity: 1.05 });
    const winMesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), winMat);
    winMesh.name = 'box:window';
    const worldGroup = new THREE.Group();
    worldGroup.add(winMesh);

    const view = makeLightingRig();
    view.world = { group: worldGroup };
    applyTacticalDioramaLighting(view, { mapKind: 'canal' }, { blackoutLevel: 0 });
    const rimBefore = HERO_RIM_UNIFORMS.uHeroRimStrength.value;
    const winBefore = winMat.emissiveIntensity;

    const bloomNormal = applyBiomeBloom({ threshold: 1, strength: 0.3, radius: 0.4 }, 'canal', { blackoutLevel: 0 });
    const bloomBlackout = applyBiomeBloom({ threshold: 1, strength: 0.3, radius: 0.4 }, 'canal', { blackoutLevel: 0.95 });
    assert.ok(bloomBlackout.strength > bloomNormal.strength, 'bloom subtly lifts during grid blackout for strobes and flares');

    setGridBlackout(view, 0.95);
    assert.equal(uGridBlackout.value, 0.95);
    assert.equal(shader.uniforms.uGridBlackout.value, 0.95);
    assert.ok(winMat.emissiveIntensity < winBefore * 0.35, 'municipal window emissive dims sharply during grid blackout');
    assert.ok(HERO_RIM_UNIFORMS.uHeroRimStrength.value >= rimBefore, 'hero rim light is preserved/boosted during blackout');
    const blackoutContrast = evaluateTacticalContrast('canal', { blackoutLevel: 0.95 });
    assert.ok(blackoutContrast.contrastRatio >= 3.5, 'hero silhouette maintains >= 3.5:1 contrast during blackout');

    facadeMat.userData.releaseOwnedAssets?.();
    facadeMat.dispose();
    winMesh.geometry.dispose();
    winMat.dispose();
  } finally {
    setGridBlackout(null, prevBlackout);
  }
});

test('positionInterceptorLabels handles missing .flight-alerts panel cleanly without throwing', () => {
  const makeEl = () => {
    const bEl = { textContent: '' };
    return {
      className: '',
      innerHTML: '',
      textContent: '',
      hidden: false,
      dataset: {},
      style: { transform: '', opacity: '' },
      querySelector(sel) {
        return sel === 'b' ? bEl : null;
      },
    };
  };
  const prevDoc = globalThis.document;
  globalThis.document = {
    createElement: () => makeEl(),
    querySelector: (sel) => (sel === '.flight-alerts' ? null : null),
  };
  try {
    const appended = [];
    const layer = { append: (...nodes) => appended.push(...nodes) };
    const interceptorLabels = createInterceptorLabels(layer);
    assert.equal(interceptorLabels.alerts, null);
    assert.equal(appended.length, 2);

    const viewMock = {
      width: 1280,
      height: 720,
      interceptorLabels,
      game: {
        time: 5,
        player: { x: 0, y: 18, z: 0 },
        enemies: [
          {
            dead: false,
            x: 10,
            y: 20,
            z: -30,
            pass: { phase: 'tell', direction: 1, feedbackUntil: 6 },
          },
        ],
      },
      project: () => ({ x: 640, y: 180, z: 0.5, visible: true }),
    };

    assert.doesNotThrow(() => positionInterceptorLabels(viewMock));
    assert.equal(interceptorLabels.warning.hidden, false);
    assert.equal(interceptorLabels.warning.dataset.direction, 'climb');
    assert.equal(interceptorLabels.warning.dataset.phase, 'tell');
    assert.equal(interceptorLabels.detail.textContent, 'Climbing');
    assert.match(interceptorLabels.warning.style.transform, /translate\(/);
    assert.equal(interceptorLabels.nearMiss.hidden, false);
  } finally {
    if (prevDoc === undefined) delete globalThis.document;
    else globalThis.document = prevDoc;
  }
});

test('FlightView syncs 16 crash spirals, multi-survivor shelter crews, cabin pips, water/blackout, hitstop, and single-dispose cleanly', () => {
  const scene = new THREE.Scene();
  const dynamic = new THREE.Group();
  scene.add(dynamic);
  const helicopter = new THREE.Group();
  helicopter.userData = { visual: new THREE.Group() };
  helicopter.add(helicopter.userData.visual);
  scene.add(helicopter);
  const waterCalls = [];
  const waterMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(4, 4),
    new THREE.ShaderMaterial({
      uniforms: {
        uWaterTime: { value: 0 },
        uWaterDetail: { value: 1 },
        uImpactPos: { value: new THREE.Vector4() },
      },
    })
  );
  waterMesh.name = 'Animated open water';
  const worldGroup = new THREE.Group();
  worldGroup.add(waterMesh);
  const world = {
    group: worldGroup,
    mapKind: 'harbor',
    obstacles: [],
    updateWater(t) {
      waterCalls.push(t);
    },
    dispose() {
      waterMesh.geometry.dispose();
      waterMesh.material.dispose();
    },
  };

  const vfx = createVfxManager(scene, { compatibility: true });
  assert.equal(vfx.group.children.length, 4, 'vfx maintains 4-child group invariant');
  const [, smokeMesh, ringMesh] = vfx.group.children;
  vfx.spawnShockwave(0, 12, 0, '#7fe7ff', 24);
  vfx.update(0.016, new THREE.PerspectiveCamera());
  assert.equal(ringMesh.count, 1, 'single shockwave allocates 1 crisp shader ring instead of duplicates');
  vfx.clear();

  // Explosion followed immediately by spawnShockwave at same spot reuses ring instead of duplicating
  vfx.spawnExplosion(10, 12, 0, true, 'explosion', 'high', false);
  const countAfterExplosion = vfx.group.children[2].count;
  vfx.spawnShockwave(10, 12, 0, '#ff9b52', 28);
  vfx.update(0.005, new THREE.PerspectiveCamera());
  assert.ok(ringMesh.count <= countAfterExplosion + 2);
  vfx.clear();

  const crashPool = createCrashSpiralPool(16);
  for (let i = 0; i < 16; i++) {
    spawnEnemyCrashSpiral(
      crashPool,
      { id: i + 1, type: i % 3 === 0 ? 'gunboat' : 'drone', x: (i - 8) * 5, y: 24 + i, z: -15 - i, vx: 4, vz: -3, angle: 0.4 },
      { dx: 1, dz: -1 }
    );
  }
  const impacts = stepCrashSpirals(crashPool, 0.08, () => 0);
  assert.equal(impacts.length, 0);

  const rescueSite = { x: 20, y: 1.5, z: -10, status: 'waiting', evacuees: 4, remainingEvacuees: 4, progress: 0 };
  const rescuePerson = createSurvivor(false, { compatibility: true });
  const rescueBeacon = createBeacon('#aaf6d0', 5.5);
  const rescueSkyhook = new THREE.Group();
  rescueSkyhook.userData = { mark: new THREE.Object3D(), tether: new THREE.Object3D(), gates: [] };
  const rescueLock = new THREE.Group();
  dynamic.add(rescuePerson, rescueBeacon, rescueSkyhook, rescueLock);

  const view = Object.assign(Object.create(FlightView.prototype), {
    disposed: false,
    menu: false,
    compatibility: true,
    qualityLevel: 'high',
    time: 0,
    hitStopTimer: 0,
    camRecoil: 0,
    shake: 0,
    selectedAircraft: 'helicopter',
    activeLivery: 'stock',
    activeUpgrades: { armor: 0, guns: 0, rotor: 0, rockets: 0 },
    settings: { reduceMotion: false },
    scene,
    dynamic,
    helicopter,
    camera: new THREE.PerspectiveCamera(44, 16 / 9, 0.2, 700),
    renderer: { info: { render: { frame: 0, calls: 0 } }, render() {}, dispose() {} },
    world,
    vfx,
    mission: { index: 0, mapKind: 'harbor', base: { x: 0, y: 1.2, z: 0 } },
    rescueModels: [
      {
        beacon: rescueBeacon,
        person: rescuePerson,
        extraCrew: [],
        skyhook: rescueSkyhook,
        vehicle: null,
        lock: rescueLock,
        markerMaterials: [],
        locked: false,
        site: rescueSite,
        i: 0,
      },
    ],
    game: {
      aircraft: 'helicopter',
      cargo: 2,
      cabinCapacity: 4,
      blackoutLevel: 0.85,
      crashPool,
      rescues: [rescueSite],
      player: { x: 0, y: 18, z: 0, angle: 0 },
      pickupAltitude: () => 18,
      isRescueLocked: () => false,
    },
  });

  view.ensureUpgradeRig();
  view.updateCabinPips(1.0);
  const heliPips = view.cabinPips;
  assert.equal(heliPips.filter((p) => p.visible).length, 4);
  assert.equal(heliPips.filter((p) => p.visible && p.material.opacity > 0.6).length, 2);

  view.game.aircraft = 'airplane';
  view.game.cabinCapacity = 6;
  view.game.cargo = 5;
  view.updateCabinPips(1.2);
  assert.equal(view.cabinPips.filter((p) => p.visible).length, 6);
  assert.equal(view.cabinPips.filter((p) => p.visible && p.material.opacity > 0.6).length, 5);

  view.updateCrashSpirals(0.016, 1.0);
  assert.equal(view.crashWreckMeshes.length, 16);
  for (let i = 0; i < 16; i++) {
    const slot = crashPool.slots[i];
    const mesh = view.crashWreckMeshes[i];
    assert.equal(mesh.visible, true);
    assert.ok(Math.abs(mesh.position.x - slot.x) < 1e-6);
    assert.ok(Math.abs(mesh.rotation.y + slot.yaw) < 1e-6);
  }
  vfx.update(0.016, view.camera);
  assert.ok(smokeMesh.count > 0, 'active spinning crash slots emit damage smoke');

  // Crash impact event (water & ground) + hitstop event
  view.event({ type: 'crashImpact', x: 10, y: 0, z: -8, surfaceY: -0.75, waterImpact: true });
  view.event({ type: 'crashImpact', x: -12, y: 2, z: 6, surfaceY: 2.0, waterImpact: false });
  view.event({ type: 'hitstop', durationMs: 42 });
  assert.ok(view.hitStopTimer >= 0.042);

  // Render water & blackout sync
  const prevBlackout = uGridBlackout.value;
  try {
    view.render(0, 4.25);
    assert.deepEqual(waterCalls, [4.25]);
    assert.equal(waterMesh.material.uniforms.uWaterTime.value, 4.25);
    assert.ok(Math.abs(uGridBlackout.value - 0.85) < 1e-5);
  } finally {
    setGridBlackout(null, prevBlackout);
  }

  // Multi-survivor shelter crew visuals sync cleanly with remainingEvacuees
  view.updateRescueModels(view.game.player, 1.5);
  assert.equal(rescuePerson.visible, true);
  assert.equal(view.rescueModels[0].extraCrew.filter((c) => c.visible).length, 3);

  rescueSite.remainingEvacuees = 2;
  view.updateRescueModels(view.game.player, 1.8);
  assert.equal(rescuePerson.visible, true);
  assert.equal(view.rescueModels[0].extraCrew.filter((c) => c.visible).length, 1);

  rescueSite.status = 'rescued';
  rescueSite.remainingEvacuees = 0;
  view.updateRescueModels(view.game.player, 2.0);
  assert.equal(rescuePerson.visible, false);
  assert.equal(view.rescueModels[0].extraCrew.filter((c) => c.visible).length, 0);

  // Single-dispose & double-dispose hygiene on pooled crash wrecks, extra crew, and cabin pips
  const disposeCounts = new Map();
  const trackDispose = (obj, label) => {
    disposeCounts.set(label, 0);
    obj.addEventListener('dispose', () => disposeCounts.set(label, disposeCounts.get(label) + 1));
  };
  trackDispose(view._crashWreckAssets.hullGeo, 'wreck-hull-geo');
  trackDispose(view._crashWreckAssets.hullMat, 'wreck-hull-mat');
  trackDispose(view.cabinPips[0].geometry, 'pip-geo');
  trackDispose(view.cabinPips[0].material, 'pip-mat');
  const firstExtra = view.rescueModels[0].extraCrew[0];
  let extraGeo = null;
  firstExtra.traverse((o) => {
    if (!extraGeo && o.isMesh && o.geometry) extraGeo = o.geometry;
  });
  trackDispose(extraGeo, 'extra-crew-geo');

  view.clearMissionModels();
  view.clearMissionModels();
  assert.equal(view.crashWreckMeshes.length, 0);
  assert.equal(view.crashWreckGroup, null);
  assert.equal(view._crashWreckAssets, null);

  view.dispose();
  view.dispose();
  assert.equal(view.disposed, true);
  for (const [label, count] of disposeCounts.entries()) {
    assert.equal(count, 1, `${label} should dispose exactly once across clearMissionModels+double-dispose, got ${count}`);
  }
});
