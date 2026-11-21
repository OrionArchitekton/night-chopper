import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MISSIONS } from '../src/config.js';
import { getRenderQuality } from '../src/render-quality.js';
import { createMultiLightRig, attachMultiLightShader, MAX_DYNAMIC_LIGHTS } from '../src/multi-light.js';
import { ContactShadowPass, EnhancedFilmGradeShader, sharedDepthUniforms } from '../src/post-effects.js';
import { createWaterReflection } from '../src/water-reflection.js';
import { createCloudDeck, cloudShadowUniforms } from '../src/cloud-deck.js';
import { createWinchCable } from '../src/winch-cable.js';
import { createWindsocks } from '../src/windsocks.js';
import { rayAabbDistance, computeSearchlightClip, hasLineOfSight } from '../src/los-occlusion.js';
import { createVfxManager } from '../src/vfx.js';
import { GP01Assets, MODEL_KEYS, BOSS_STAGE_KEYS, bossStageModelKey, applyBossDamageStage } from '../src/gp01-assets.js';
import { finishBossMaterial } from '../src/boss-finishes.js';
import { createFoliageCardCanopy } from '../src/foliage-cards.js';
import { createRooftopKitbash } from '../src/rooftop-kitbash.js';
import { createWorld } from '../src/world.js';
import { createSurfacePolish } from '../src/surface-polish.js';

const loadGlb = async url => {
  const buf = await readFile(new URL('../public' + url, import.meta.url));
  return new GLTFLoader().parseAsync(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), '');
};

test('Phase 1 render quality tiers, AgX tone mapping source, and 30Hz/60Hz water reflection cap', async () => {
  const high = getRenderQuality('high');
  const med = getRenderQuality('medium');
  const red = getRenderQuality('reduced');
  const low = getRenderQuality('low');
  assert.equal(high.contactShadows, true);
  assert.equal(high.waterReflectionHz, 60);
  assert.equal(high.multiLights, 32);
  assert.equal(med.waterReflectionHz, 30);
  assert.equal(med.multiLights, 16);
  assert.equal(red.multiLights, 8);
  assert.equal(low.multiLights, 0);
  assert.equal(low.foliageCards, false);

  const viewSrc = await readFile(new URL('../src/view.js', import.meta.url), 'utf8');
  assert.match(viewSrc, /AgXToneMapping/);

  const water = new THREE.Mesh(
    new THREE.PlaneGeometry(10, 10),
    new THREE.ShaderMaterial({
      uniforms: {
        uReflectionMap: { value: null },
        uReflectionMatrix: { value: new THREE.Matrix4() },
        uReflectionStrength: { value: 0 }
      }
    })
  );
  const reflDefault = createWaterReflection(water);
  assert.equal(reflDefault.stats.maxHz, 30);
  reflDefault.dispose();

  const refl60 = createWaterReflection(water, { maxHz: 60 });
  assert.equal(refl60.stats.maxHz, 60);
  refl60.dispose();
  water.geometry.dispose();
  water.material.dispose();
});

test('Phase 1 multi-light rig caps at 32, chains existing hooks without clobbering, and disposes cleanly', () => {
  const rig = createMultiLightRig();
  rig.beginFrame();
  for (let i = 0; i < 45; i++) {
    rig.addLight(i, 4, -i, '#ff8844', i + 1, 20);
  }
  const active = rig.commit();
  assert.equal(active, MAX_DYNAMIC_LIGHTS);
  assert.equal(rig.uniforms.uDynLightCount.value, 32);

  let origCompiled = false;
  const mat = new THREE.MeshStandardMaterial({ color: '#ffffff' });
  mat.customProgramCacheKey = () => 'custom-base';
  mat.onBeforeCompile = () => { origCompiled = true; };

  attachMultiLightShader(mat, rig);
  attachMultiLightShader(mat, rig);
  assert.ok(mat.customProgramCacheKey().includes('custom-base'));
  assert.ok(mat.customProgramCacheKey().includes('multi-light'));

  const mockShader = {
    uniforms: {},
    vertexShader: '#include <common>\nvoid main() {\n#include <begin_vertex>\n}',
    fragmentShader: '#include <common>\nvoid main() {\n#include <dithering_fragment>\n}'
  };
  mat.onBeforeCompile(mockShader, {});
  assert.equal(origCompiled, true);
  assert.equal(mockShader.uniforms.uDynLightCount, rig.uniforms.uDynLightCount);
  assert.ok(mockShader.fragmentShader.includes('ncEvalMultiLights'));

  rig.dispose();
  mat.dispose();
});

test('Phase 1 ContactShadowPass initializes, tracks sun, resizes, falls back safely, and disposes once', () => {
  const camera = new THREE.PerspectiveCamera(47, 16 / 9, 0.2, 700);
  camera.position.set(0, 20, 20);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();

  const pass = new ContactShadowPass(camera, 800, 600);
  const grade = { uniforms: { ...EnhancedFilmGradeShader.uniforms } };
  pass.gradePass = grade;
  const prevDepth = sharedDepthUniforms.uDepthTex.value;
  sharedDepthUniforms.uDepthTex.value = null;

  pass.setSunDirection(new THREE.Vector3(-40, 80, 30), camera);
  pass.render({}, null, null);
  assert.equal(pass.hasContactShadow, false);
  assert.equal(grade.uniforms.uHasContactShadow.value, 0);

  pass.setSize(1280, 720);
  assert.equal(pass.shadowTarget.width, 640);
  assert.equal(pass.shadowTarget.height, 360);

  let disposals = 0;
  pass.shadowTarget.addEventListener('dispose', () => disposals++);
  pass.dispose();
  pass.dispose();
  assert.equal(disposals, 1);
  sharedDepthUniforms.uDepthTex.value = prevDepth;
});

test('Phase 2 volumetrics, catenary winch, windsocks, LOS occlusion, and VFX pools operate cleanly', () => {
  const mission = MISSIONS[0];
  const deck = createCloudDeck(mission);
  deck.update(2.5, 4, -3, new THREE.Vector3(1, 2, -1).normalize(), 'high', false);
  assert.equal(deck.group.visible, true);
  assert.ok(cloudShadowUniforms.uCloudShadowStrength.value > 0);
  deck.update(2.5, 4, -3, null, 'low', false);
  assert.equal(deck.group.visible, false);
  deck.dispose();
  deck.dispose();
  assert.equal(cloudShadowUniforms.uCloudShadowStrength.value, 0);

  const winch = createWinchCable();
  winch.update(0.016, 1.0, {
    aircraft: 'helicopter',
    player: { x: 0, y: 18, z: 0, vx: 3, vz: -2, angle: 0 },
    target: { x: 0, y: 6, z: 0, status: 'waiting', progress: 0.45 },
    active: true,
    winching: true,
    progress: 0.45,
    windX: 2,
    windZ: -1
  });
  assert.equal(winch.group.children.some(c => c.visible), true);
  winch.update(0.016, 1.0, null);
  winch.dispose();
  winch.dispose();

  const socks = createWindsocks(mission, mission.sites);
  assert.ok(socks.windsocks.length >= 1);
  socks.update(1.5, 5, -2, false);
  socks.dispose();
  socks.dispose();

  const obstacles = [{ x: 10, z: 0, w: 6, d: 6, bottom: 0, h: 18 }];
  const hit = rayAabbDistance(0, 5, 0, 1, 0, 0, 30, obstacles);
  assert.ok(hit > 6.9 && hit < 7.1, `expected ray hit at x=7 (distance ~7), got ${hit}`);
  const clip = computeSearchlightClip({ x: 0, y: 5, z: 0 }, { x: 25, y: 5, z: 0 }, obstacles);
  assert.ok(clip < 10);
  assert.equal(hasLineOfSight({ x: 0, y: 5, z: 0 }, { x: 25, y: 5, z: 0 }, obstacles), false);
  assert.equal(hasLineOfSight({ x: 0, y: 22, z: 0 }, { x: 25, y: 22, z: 0 }, obstacles), true);

  const scene = new THREE.Scene();
  const vfx = createVfxManager(scene);
  assert.equal(vfx.group.children.length, 4);
  vfx.spawnDownwash(0, 1, 0, 'water', 1, 2, -1);
  vfx.spawnScorchDecal(2, 1.1, 3, 4.5);
  vfx.updateFlares(0.05, 1.0, [{ x: 4, y: 8, z: 4, status: 'waiting' }], false, 3, -1, 'high');
  vfx.update(0.05, new THREE.PerspectiveCamera());
  assert.ok(vfx.downwashGroup.children.some(m => m.count > 0));
  assert.ok(vfx.decalGroup.children[0].count > 0);
  assert.ok(vfx.flareGroup.children[0].count > 0);
  vfx.clear();
  assert.equal(vfx.decalGroup.children[0].count, 0);
  vfx.dispose();
  vfx.dispose();
});

test('Phase 3 all 10 stage boss GLBs parse cleanly, have distinct finishes, and support reversible battle damage', async () => {
  assert.equal(MODEL_KEYS.length, 7);
  assert.equal(BOSS_STAGE_KEYS.length, 10);

  const cache = new GP01Assets(loadGlb);
  const reflection = cache.reflection;
  const shaderKeys = new Set();

  for (let stage = 0; stage < 10; stage++) {
    const key = bossStageModelKey(stage);
    const actor = cache.create(key, new THREE.Group());
    await actor.userData.ready;
    assert.equal(actor.userData.status, 'ready', `${key} failed to load`);
    const size = new THREE.Box3().setFromObject(actor).getSize(new THREE.Vector3());
    assert.ok(size.toArray().every(Number.isFinite));
    assert.ok(Math.max(size.x, size.z) < 13, `${key} span exceeded 13m`);

    const armorL = actor.getObjectByName('armor-l');
    const armorR = actor.getObjectByName('armor-r');
    const turret = actor.getObjectByName('turret-0');
    assert.ok(armorL && armorR && turret, `${key} missing destructible nodes`);

    applyBossDamageStage(actor, 0.2);
    assert.equal(armorL.visible, false);
    assert.equal(armorR.visible, false);
    assert.equal(turret.visible, false);
    applyBossDamageStage(actor, 1.0);
    assert.equal(armorL.visible, true);
    assert.equal(armorR.visible, true);
    assert.equal(turret.visible, true);

    const armorMat = new THREE.MeshStandardMaterial({ name: 'Enamel upper panels' });
    finishBossMaterial(armorMat, key, reflection);
    shaderKeys.add(armorMat.customProgramCacheKey());
    armorMat.dispose();
    actor.userData.dispose();
  }
  assert.equal(shaderKeys.size, 10);
  cache.dispose();
});

test('Phase 3 foliage cards and rooftop kitbash build across all 10 biomes without mutating obstacles and dispose once', () => {
  for (const mission of MISSIONS) {
    const scene = new THREE.Scene();
    const world = createWorld(scene, mission);
    const beforeCount = world.obstacles.length;
    const beforeObstacles = JSON.stringify(world.obstacles);

    const foliage = createFoliageCardCanopy(world, mission);
    const kitbash = createRooftopKitbash(world, mission);
    assert.equal(JSON.stringify(world.obstacles), beforeObstacles);

    foliage.update(1.2, 0, 8, 0, 0.8, 3, -2, 'high', false);
    kitbash.update(1.2, 3, -2, 'high', false);

    const polish = createSurfacePolish(world, mission);
    polish.userData.update(1.2, { quality: 'high', reduceMotion: false });
    assert.equal(JSON.stringify(world.obstacles.slice(0, beforeCount)), beforeObstacles);
    assert.ok(world.obstacles.slice(beforeCount).every(o => typeof o.nc26 === 'string'));
    const polishObstacles = JSON.stringify(world.obstacles);
    polish.userData.update(2.4, { quality: 'high', reduceMotion: false });
    assert.equal(JSON.stringify(world.obstacles), polishObstacles);

    polish.userData.dispose();
    foliage.dispose();
    foliage.dispose();
    kitbash.dispose();
    kitbash.dispose();
    world.dispose();
  }
});
