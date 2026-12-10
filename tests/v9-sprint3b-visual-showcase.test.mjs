import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import { MISSIONS } from '../src/config.js';
import { createWorld } from '../src/world.js';
import { createWorldRemaster } from '../src/world-remaster.js';
import { createHorizonLandscape } from '../src/horizon-landscape.js';
import { configureWorldTheme } from '../src/world-themes.js';

test('v9-s3b: open water exposes uWashPos2 for dual-chopper Co-Op rotor downwash ripples', () => {
  const scene = new THREE.Scene();
  const world = createWorld(scene, MISSIONS[0], { texturedFacades: false });
  try {
    const water = world.group.getObjectByName('Animated open water');
    assert.ok(water?.material?.uniforms?.uWashPos, 'water must keep P1 uWashPos uniform');
    assert.ok(water?.material?.uniforms?.uWashPos2, 'water must expose P2 uWashPos2 uniform');
    assert.match(water.material.fragmentShader, /uniform vec3 uWashPos2;/);
    assert.match(water.material.fragmentShader, /washD2/);
  } finally {
    world.dispose();
  }
});

test('v9-s3b: Harbor remaster adds volumetric lamp cones and zero floating north skyline pines', () => {
  const scene = new THREE.Scene();
  const world = createWorld(scene, MISSIONS[0], { texturedFacades: false });
  const remaster = createWorldRemaster(world, MISSIONS[0]);
  try {
    const lampCones = remaster.getObjectByName('remaster-lamp-cones');
    assert.ok(lampCones?.isInstancedMesh && lampCones.count > 0, 'Harbor should render instanced volumetric streetlamp cones');
    const conifers = remaster.getObjectByName('remaster-perimeter-conifers');
    if (conifers?.isInstancedMesh) {
      const mat4 = new THREE.Matrix4();
      const pos = new THREE.Vector3();
      for (let i = 0; i < conifers.count; i++) {
        conifers.getMatrixAt(i, mat4);
        pos.setFromMatrixPosition(mat4);
        assert.ok(
          !(pos.z < -105 && Math.abs(pos.x) < 195),
          `Harbor conifer at (${pos.x.toFixed(1)}, ${pos.z.toFixed(1)}) must not float behind the north skyline`
        );
      }
    }
  } finally {
    remaster.userData?.dispose?.();
    world.dispose();
  }
});

test('v9-s3b: Stage 9 Glacier uses specular subsurface ice and elongated wind-carved snowdrifts', () => {
  const glacier = MISSIONS.find(m => m.mapKind === 'glacier');
  const mats = {};
  configureWorldTheme('glacier', mats);
  assert.ok(mats.ice.roughness <= 0.18, 'Glacier ice roughness should be specular (<= 0.18)');
  assert.ok(mats.ice.emissiveIntensity >= 0.30, 'Glacier ice should carry cool subsurface emissive radiance');

  const scene = new THREE.Scene();
  const world = createWorld(scene, glacier, { texturedFacades: false });
  const remaster = createWorldRemaster(world, glacier);
  try {
    const berms = remaster.getObjectByName('remaster-snow-berms');
    assert.ok(berms?.isInstancedMesh && berms.count > 0);
    const mat4 = new THREE.Matrix4();
    const pos = new THREE.Vector3(), quat = new THREE.Quaternion(), scl = new THREE.Vector3();
    let flatDrifts = 0;
    for (let i = 0; i < Math.min(38, berms.count); i++) {
      berms.getMatrixAt(i, mat4);
      mat4.decompose(pos, quat, scl);
      if (scl.y <= 0.36 && scl.x > scl.z * 1.15) flatDrifts++;
    }
    assert.ok(flatDrifts >= 5, `Expected elongated flat sastrugi drifts on Glacier, got ${flatDrifts}`);
  } finally {
    remaster.userData?.dispose?.();
    world.dispose();
  }
});

test('v9-s3b: Stage 10 Volcano horizon injects HDR linear emissive glow and hero lighting gates fill lift', () => {
  const landscapeSrc = fs.readFileSync(new URL('../src/horizon-landscape.js', import.meta.url), 'utf8');
  assert.match(landscapeSrc, /totalEmissiveRadiance \+= moltenHot \+ moltenCore;/);
  assert.match(landscapeSrc, /warpB/);

  const lightingSrc = fs.readFileSync(new URL('../src/tactical-diorama-lighting.js', import.meta.url), 'utf8');
  assert.match(lightingSrc, /rimGatedFill/);

  const postSrc = fs.readFileSync(new URL('../src/post-effects.js', import.meta.url), 'utf8');
  assert.match(postSrc, /illum \* 0\.044/);

  const viteSrc = fs.readFileSync(new URL('../vite.config.js', import.meta.url), 'utf8');
  assert.match(viteSrc, /const lead = .*\\n.*const trail =/s, 'GLSL minifier must preserve leading/trailing newlines to avoid directive fusion');

  for (const rel of [
    'src/horizon-perimeter.js',
    'src/horizon-landscape.js',
    'src/tactical-diorama-lighting.js',
    'src/gp01-assets.js',
    'src/view-rig-helpers.js',
    'src/world.js',
    'src/district-water.js',
    'src/world-remaster.js',
    'src/world-themes.js',
    'src/facade-surfaces.js',
    'src/post-effects.js',
  ]) {
    const text = fs.readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8');
    assert.ok(!/[\u2013\u2014\u2015]/.test(text), `${rel} must contain zero Unicode long dashes`);
  }
});
