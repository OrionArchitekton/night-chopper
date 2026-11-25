import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createCsmRig } from '../src/csm-shadows.js';
import { createWaterReflection } from '../src/water-reflection.js';
import {
  REFLECTION_SKIP_LAYER,
  applySceneReflectionLayerPolicy,
} from '../src/engine/gpu-lifecycle.js';
import {
  createRenderInterpolator,
  measureSubTickJitter,
} from '../src/engine/frame-pacing.js';

test('PERF-005: applySceneReflectionLayerPolicy moves micro-clutter/particles to REFLECTION_SKIP_LAYER while preserving gameplay silhouettes and telegraphs on Layer 0', () => {
  const scene = new THREE.Scene();
  const mainCam = new THREE.PerspectiveCamera(45, 16 / 9, 0.2, 700);

  const sky = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial());
  sky.name = 'Distant sky and layered clouds';
  const building = new THREE.Mesh(new THREE.BoxGeometry(10, 30, 10), new THREE.MeshStandardMaterial());
  building.name = 'harbor-tower';
  const bossTelegraph = new THREE.Group();
  bossTelegraph.name = 'boss-telegraph-corridor';
  const telegraphRing = new THREE.Mesh(new THREE.RingGeometry(2, 3, 16), new THREE.MeshBasicMaterial());
  bossTelegraph.add(telegraphRing);
  const forwardCutter = new THREE.Group();
  forwardCutter.name = 'forward-extraction-vessel';
  const rescueBeacon = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 8, 12), new THREE.MeshBasicMaterial());
  rescueBeacon.name = 'rescue-beacon-01';

  const vfxGroup = new THREE.Group();
  vfxGroup.name = 'VFX system';
  const smokeMesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial());
  vfxGroup.add(smokeMesh);
  const stars = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial());
  stars.name = 'starfield';
  const trafficCar = new THREE.Mesh(new THREE.BoxGeometry(2, 1, 4), new THREE.MeshStandardMaterial());
  trafficCar.name = 'atlas-traffic:sedan-01';
  const carBatch = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial(), 4);
  carBatch.name = 'car:body';

  scene.add(sky, building, bossTelegraph, forwardCutter, rescueBeacon, vfxGroup, stars, trafficCar, carBatch);

  const summary = applySceneReflectionLayerPolicy(scene, mainCam);
  assert.ok(summary.skippedObjects >= 5, 'particles, stars, and traffic move to REFLECTION_SKIP_LAYER');

  // Main camera must see BOTH Layer 0 and REFLECTION_SKIP_LAYER (2)
  assert.equal(mainCam.layers.test(building.layers), true);
  assert.equal(mainCam.layers.test(smokeMesh.layers), true);
  assert.equal(mainCam.layers.test(stars.layers), true);
  assert.equal(mainCam.layers.test(trafficCar.layers), true);

  // Planar reflection camera mimics water-reflection.js mask copy + disable(REFLECTION_SKIP_LAYER)
  const reflCam = new THREE.PerspectiveCamera();
  reflCam.layers.mask = mainCam.layers.mask;
  reflCam.layers.disable(REFLECTION_SKIP_LAYER);

  assert.equal(reflCam.layers.test(sky.layers), true, 'sky remains visible in water reflection');
  assert.equal(reflCam.layers.test(building.layers), true, 'buildings remain visible in water reflection');
  assert.equal(reflCam.layers.test(telegraphRing.layers), true, 'boss telegraphs remain visible');
  assert.equal(reflCam.layers.test(forwardCutter.layers), true, 'forward extraction vessels remain visible');
  assert.equal(reflCam.layers.test(rescueBeacon.layers), true, 'rescue beacons remain visible');

  assert.equal(reflCam.layers.test(smokeMesh.layers), false, 'VFX particles culled from reflection pass');
  assert.equal(reflCam.layers.test(stars.layers), false, 'star Points culled from reflection pass');
  assert.equal(reflCam.layers.test(trafficCar.layers), false, 'street traffic culled from reflection pass');
  assert.equal(reflCam.layers.test(carBatch.layers), false, 'car instanced batch culled from reflection pass');
});

test('PERF-005: createWaterReflection disables REFLECTION_SKIP_LAYER during planar reflection render', () => {
  const waterMat = new THREE.ShaderMaterial({
    uniforms: {
      uReflectionMap: { value: null },
      uReflectionMatrix: { value: new THREE.Matrix4() },
      uReflectionStrength: { value: 0 },
    },
  });
  const water = new THREE.Mesh(new THREE.PlaneGeometry(100, 100), waterMat);
  water.rotation.x = -Math.PI / 2;
  water.updateMatrixWorld(true);

  const scene = new THREE.Scene();
  scene.add(water);
  const cam = new THREE.PerspectiveCamera(45, 16 / 9, 0.2, 500);
  cam.position.set(0, 25, 40);
  cam.lookAt(0, 0, 0);
  cam.layers.enable(REFLECTION_SKIP_LAYER);
  cam.updateMatrixWorld(true);

  let seenLayerMaskDuringReflect = null;
  const mockRenderer = {
    xr: { enabled: false },
    shadowMap: { autoUpdate: true, needsUpdate: false },
    info: { autoReset: true, render: { calls: 0, triangles: 0 } },
    autoClear: true,
    state: { buffers: { depth: { setMask() {} } } },
    getRenderTarget: () => null,
    setRenderTarget() {},
    getActiveCubeFace: () => 0,
    getActiveMipmapLevel: () => 0,
    getViewport: (v) => v.set(0, 0, 512, 512),
    setViewport() {},
    getScissor: (v) => v.set(0, 0, 512, 512),
    setScissor() {},
    getScissorTest: () => false,
    setScissorTest() {},
    getClearColor: (c) => c.set(0),
    getClearAlpha: () => 1,
    clear() {},
    render(_s, renderCam) {
      seenLayerMaskDuringReflect = renderCam.layers.mask;
      mockRenderer.info.render.calls += 12;
      mockRenderer.info.render.triangles += 2400;
    },
  };

  const wr = createWaterReflection(water, { maxSize: 256, maxHz: 30, now: () => 1000 });
  try {
    water.onBeforeRender(mockRenderer, scene, cam);
    assert.ok(seenLayerMaskDuringReflect !== null, 'reflection pass executed');
    assert.equal((seenLayerMaskDuringReflect & (1 << 0)) !== 0, true, 'Layer 0 enabled in reflection camera');
    assert.equal((seenLayerMaskDuringReflect & (1 << REFLECTION_SKIP_LAYER)) === 0, true, 'REFLECTION_SKIP_LAYER disabled in reflection camera');
  } finally {
    wr.dispose();
    water.geometry.dispose();
    waterMat.dispose();
  }
});

test('PERF-013: createCsmRig updates cascade[0] every frame while staggering far cascade[last] on alternating steady frames and skipping redundant scene.traverse', () => {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(45, 16 / 9, 0.2, 700);
  camera.position.set(0, 24, 48);
  camera.updateMatrixWorld(true);

  const heroMat = new THREE.MeshStandardMaterial();
  const heroMesh = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 4), heroMat);
  scene.add(heroMesh);

  const sun = new THREE.DirectionalLight(0xffffff, 1.5);
  sun.position.set(60, 110, 40);
  const sunOffset = new THREE.Vector3(60, 110, 40);

  const rig = createCsmRig({ camera, scene, shadowMapSize: 1024, cascades: 3, maxFar: 280 });
  try {
    // Frame 1: initial sync binds scene and updates all cascades including far cascade[2]
    rig.sync(sun, sunOffset, true, 1024);
    assert.equal(rig.lights.length, 3);
    assert.equal(rig.lights[0].shadow.autoUpdate, true, 'hero near cascade[0] always auto-updates every frame');
    assert.equal(rig.lights[2].shadow.autoUpdate, false, 'far cascade[2] uses staggered manual needsUpdate');
    assert.equal(rig.lights[2].shadow.needsUpdate, true, 'frame 1 updates far cascade[2]');

    // Simulate WebGLShadowMap consuming needsUpdate at end of Frame 1 render
    rig.lights[2].shadow.needsUpdate = false;
    const traversalsAfterFrame1 = rig.stats.sceneTraversals;

    // Frame 2 (tiny sub-meter camera motion): cascade[0] updates, far cascade[2] skips!
    camera.position.set(0.2, 24, 47.8);
    camera.updateMatrixWorld(true);
    rig.sync(sun, sunOffset, true, 1024);
    assert.equal(rig.lights[0].shadow.autoUpdate, true);
    assert.equal(rig.lights[2].shadow.needsUpdate, false, 'frame 2 skips far cascade shadow re-render');
    assert.equal(rig.stats.farCascadeSkips, 1);
    assert.equal(rig.stats.sceneTraversals, traversalsAfterFrame1, 'clean scene skips full scene.traverse()');

    // Frame 3: alternating frame refreshes far cascade[2]
    camera.position.set(0.4, 24, 47.6);
    camera.updateMatrixWorld(true);
    rig.sync(sun, sunOffset, true, 1024);
    assert.equal(rig.lights[2].shadow.needsUpdate, true, 'frame 3 refreshes far cascade');

    // Consume needsUpdate, then make a large >8m camera jump on an odd skip frame -> forces immediate far cascade update!
    rig.lights[2].shadow.needsUpdate = false;
    camera.position.set(18.0, 24, 47.6);
    camera.updateMatrixWorld(true);
    rig.sync(sun, sunOffset, true, 1024);
    assert.equal(rig.lights[2].shadow.needsUpdate, true, 'large camera displacement forces immediate far cascade update');

    // Adding a new mesh to scene triggers automatic re-bind without manual traverse every frame
    const dynamicProp = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial());
    scene.add(dynamicProp);
    rig.sync(sun, sunOffset, true, 1024);
    assert.equal(rig.boundMaterialCount, 2, 'newly added scene mesh material auto-bound');
    dynamicProp.geometry.dispose();
    dynamicProp.material.dispose();
  } finally {
    rig.dispose();
    heroMesh.geometry.dispose();
    heroMat.dispose();
  }
});

test('PERF-014: createRenderInterpolator smooths 144Hz sub-tick entity & camera motion while snapping across hitstop/respawn teleports', () => {
  const interp = createRenderInterpolator();
  const game = {
    state: 'playing',
    hitstopTimer: 0,
    player: { x: 0, y: 18, z: 0, vx: 60, vy: 0, vz: 0, angle: 0 },
    enemies: [{ id: 'e1', x: 20, y: 18, z: -10, angle: 0.2 }],
    shots: [{ id: 's1', x: 5, y: 18, z: 0, vx: 120, vy: 0, vz: 0 }],
  };

  // Simulate 144 Hz display (dt = 1/144s) stepping fixed 60 Hz simulation (step = 1/60s)
  const stepSec = 1 / 60;
  const frameDt = 1 / 144;
  let acc = 0;
  const uninterpolatedX = [];
  const interpolatedX = [];

  // Seed initial physics step [t - stepSec, t] before 144Hz render loop begins
  interp.captureBeforeStep(game);
  game.player.x += game.player.vx * stepSec;
  for (let f = 0; f < 60; f++) {
    acc += frameDt;
    while (acc >= stepSec) {
      interp.captureBeforeStep(game);
      game.player.x += game.player.vx * stepSec;
      game.enemies[0].x -= 30 * stepSec;
      game.shots[0].x += game.shots[0].vx * stepSec;
      acc -= stepSec;
    }
    uninterpolatedX.push(game.player.x);
    const viewPose = interp.samplePlayer(game, acc, stepSec);
    interpolatedX.push(viewPose.x);
  }

  const rawJitter = measureSubTickJitter(uninterpolatedX);
  const smoothJitter = measureSubTickJitter(interpolatedX);
  assert.ok(rawJitter.stepStdDev > 0.3, '60Hz step-hold at 144Hz exhibits beat-cadence step variance');
  assert.ok(smoothJitter.stepStdDev < 0.001, `sub-tick interpolation eliminates 144Hz step variance (got ${smoothJitter.stepStdDev})`);

  // Respawn teleport (>36m jump) snaps immediately with zero mid-arena streak even when alpha=0.5
  interp.captureBeforeStep(game);
  game.player.x = -120;
  game.player.z = 85;
  const snapped = interp.samplePlayer(game, 0.5 * stepSec, stepSec);
  assert.equal(snapped.x, -120);
  assert.equal(snapped.z, 85);

  // Hitstop forces alpha = 1.0 snap
  interp.captureBeforeStep(game);
  game.player.x = -118;
  game.hitstopTimer = 0.03;
  const hitstopPose = interp.samplePlayer(game, 0.25 * stepSec, stepSec);
  assert.equal(hitstopPose.x, -118);
});
