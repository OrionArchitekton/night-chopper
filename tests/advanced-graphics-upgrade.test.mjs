import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { DepthAoPass, EnhancedFilmGradeShader } from '../src/post-effects.js';
import { createCsmRig } from '../src/csm-shadows.js';
import { createVfxManager } from '../src/vfx.js';
import { createSurfacePolish } from '../src/surface-polish.js';
import { createWorld } from '../src/world.js';
import { MISSIONS } from '../src/config.js';

test('DepthAoPass and EnhancedFilmGradeShader wire depth/AO uniforms and dispose cleanly', () => {
  const camera = new THREE.PerspectiveCamera(47, 16 / 9, 0.2, 700);
  const aoPass = new DepthAoPass(camera, 800, 600);
  assert.equal(aoPass.aoTargetA.width, 400);
  assert.equal(aoPass.aoTargetA.height, 300);
  assert.ok(aoPass.aoTexture);

  const mockGradePass = {
    uniforms: {
      tAo: { value: null },
      tDepth: { value: null },
      uHasAo: { value: 0 },
      uHasDepth: { value: 0 }
    }
  };
  aoPass.gradePass = mockGradePass;
  aoPass.render({}, null, {});
  assert.equal(aoPass.hasAo, false);
  assert.equal(mockGradePass.uniforms.uHasAo.value, 0);
  assert.equal(mockGradePass.uniforms.uHasDepth.value, 0);

  aoPass.setSize(1024, 512);
  assert.equal(aoPass.aoTargetA.width, 512);
  assert.equal(aoPass.aoTargetA.height, 256);

  assert.ok(EnhancedFilmGradeShader.uniforms.uGodRay);
  assert.ok(EnhancedFilmGradeShader.uniforms.tDepth);
  assert.ok(EnhancedFilmGradeShader.fragmentShader.includes('skyMask'));
  assert.ok(EnhancedFilmGradeShader.fragmentShader.includes('ignDither'));

  aoPass.dispose();
  assert.equal(aoPass.gradePass, null);
});

test('createCsmRig manages 3 cascades, chains existing material hooks, and restores them on dispose', () => {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(47, 16 / 9, 0.2, 700);
  const sun = new THREE.DirectionalLight('#ffffff', 1.4);
  const offset = new THREE.Vector3(-40, 60, -30);

  let origCompiled = false;
  const mat = new THREE.MeshStandardMaterial({ color: '#8899aa' });
  mat.customProgramCacheKey = () => 'custom-base';
  mat.onBeforeCompile = (shader) => {
    origCompiled = true;
    shader.fragmentShader += '\n// custom hook';
  };
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), mat);
  scene.add(mesh);

  const rig = createCsmRig({ camera, scene, shadowMapSize: 1024, cascades: 3, maxFar: 280 });
  assert.equal(rig.lights.length, 3);
  assert.equal(rig.active, false);

  rig.sync(sun, offset, true, 1024);
  assert.equal(rig.active, true);
  assert.equal(sun.visible, false);
  assert.equal(mat.defines.USE_CSM, 1);
  assert.equal(mat.defines.CSM_CASCADES, 3);
  assert.ok(mat.customProgramCacheKey().includes('custom-base/csm-3'));

  const mockShader = { uniforms: {}, vertexShader: '', fragmentShader: '' };
  mat.onBeforeCompile(mockShader, {});
  assert.equal(origCompiled, true, 'chaining preserves prior material onBeforeCompile');
  assert.ok(mockShader.uniforms.CSM_cascades, 'CSM uniform injected onto material shader');

  rig.sync(sun, offset, false, 1024);
  assert.equal(rig.active, false);
  assert.equal(sun.visible, true);

  rig.dispose();
  assert.equal(mat.defines.USE_CSM, undefined);
  assert.equal(mat.customProgramCacheKey(), 'custom-base');
  mesh.geometry.dispose();
  mat.dispose();
});

test('createVfxManager spawns localized heat shimmer in heatGroup while keeping 4-child group invariant', () => {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(47, 16 / 9, 0.2, 700);
  const vfx = createVfxManager(scene, { compatibility: false });
  assert.equal(vfx.group.children.length, 4);
  assert.equal(vfx.heatGroup.children.length, 1);

  vfx.spawnHeatShimmer(10, 4, -8, 3.2, 0.5);
  vfx.update(0.05, camera);
  assert.equal(vfx.heatGroup.children[0].count, 1);

  vfx.clear();
  assert.equal(vfx.heatGroup.children[0].count, 0);
  vfx.dispose();
  assert.equal(vfx.heatGroup.parent, null);
});

test('createSurfacePolish builds feathered contact-AO alphaMap and disposes cleanly', () => {
  const scene = new THREE.Scene();
  const world = createWorld(scene, MISSIONS[0], { texturedFacades: true });
  const polish = createSurfacePolish(world, MISSIONS[0], { compatibility: false });
  const aoMesh = polish.getObjectByName('building-contact-ao');
  assert.ok(aoMesh, 'building-contact-ao instanced mesh exists');
  assert.ok(aoMesh.material.alphaMap, 'building-contact-ao uses feathered alphaMap');
  assert.equal(aoMesh.material.alphaMap.image.width, 48);
  polish.userData.dispose();
  world.dispose();
});
