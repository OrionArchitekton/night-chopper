import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createWaterReflection, waterReflectionAllowed } from '../src/water-reflection.js';

function fixture({ throwOnDraw = false } = {}) {
  const water = new THREE.Mesh(new THREE.PlaneGeometry(100, 100), new THREE.ShaderMaterial({ uniforms: {
    uReflectionMap: { value: null }, uReflectionMatrix: { value: new THREE.Matrix4() }, uReflectionStrength: { value: 0 }
  } }));
  water.rotation.x = -Math.PI / 2; water.position.y = -.75; water.updateMatrixWorld();
  const originalHook = water.onBeforeRender;
  const scene = new THREE.Scene(); scene.add(water);
  const camera = new THREE.PerspectiveCamera(47, 1.6, .2, 700);
  camera.position.set(3, 25, 45); camera.lookAt(0, 5, 0); camera.updateMatrixWorld();
  let time = 0, draws = 0;
  const originalTarget = { name: 'main HDR target' };
  const renderer = {
    target: originalTarget, xr: { enabled: true }, shadowMap: { autoUpdate: true, needsUpdate: true },
    info: { autoReset: true, render: { calls: 11, triangles: 120 } }, autoClear: true,
    state: { buffers: { depth: { setMask() {} } } },
    getRenderTarget() { return this.target; },
    setRenderTarget(target) { this.target = target; },
    getViewport(v) { return v.set(0, 0, 1440, 900); }, setViewport() {},
    getScissor(v) { return v.set(0, 0, 1440, 900); }, setScissor() {},
    getScissorTest() { return false; }, setScissorTest() {},
    render(scene, reflectedCamera) {
      draws++;
      assert.equal(water.visible, false, 'reflection excludes its own source surface');
      assert.equal(this.xr.enabled, false);
      assert.equal(this.shadowMap.autoUpdate, false);
      assert.equal(this.shadowMap.needsUpdate, false);
      assert.ok(Math.abs(reflectedCamera.position.y - (-26.5)) < 1e-8);
      assert.notEqual(this.target, originalTarget);
      // A nested/manual draw cannot reenter the expensive pass.
      water.onBeforeRender(this, scene, reflectedCamera);
      if (throwOnDraw) throw Error('reflected scene failed');
      this.info.render.calls += 7; this.info.render.triangles += 600;
    }
  };
  const reflection = createWaterReflection(water, { now: () => time });
  return { water, camera, scene, renderer, originalTarget, originalHook, reflection,
    advance(t) { time = t; }, draw() { water.onBeforeRender(renderer, scene, camera); }, draws: () => draws,
    dispose() { reflection.dispose(); water.geometry.dispose(); water.material.dispose(); } };
}

test('water reflection is exact High hardware only, with an explicit review exception', () => {
  for (const quality of ['high', 'medium', 'reduced', 'low']) {
    assert.equal(waterReflectionAllowed({ quality, compatibility: false, softwareGL: false }), quality === 'high');
    assert.equal(waterReflectionAllowed({ quality, compatibility: false, softwareGL: true }), false);
    assert.equal(waterReflectionAllowed({ quality, compatibility: true, softwareGL: false, reviewSoftware: true }), false);
  }
  assert.equal(waterReflectionAllowed({ quality: 'high', compatibility: false, softwareGL: true, reviewSoftware: true }), true);
});

test('reflection is HDR, bounded, rate-limited, non-recursive and restores renderer state', () => {
  const f = fixture(), { reflection, water, renderer } = f;
  reflection.resize(1440, 900);
  assert.equal(reflection.target.width, 512); assert.equal(reflection.target.height, 320);
  assert.equal(reflection.target.samples, 0); assert.equal(reflection.target.texture.type, THREE.HalfFloatType);
  assert.equal(water.material.uniforms.uReflectionStrength.value, 0);
  f.draw();
  assert.equal(f.draws(), 1); assert.equal(reflection.stats.updates, 1);
  assert.equal(reflection.stats.lastPassDraws, 7); assert.equal(reflection.stats.lastPassTriangles, 600);
  assert.ok(reflection.matrix.elements.every(Number.isFinite));
  assert.equal(water.material.uniforms.uReflectionStrength.value, 1);
  const retainedMatrix = reflection.matrix.clone();
  f.advance(20); f.camera.position.x += 1; f.camera.updateMatrixWorld(); f.draw();
  assert.equal(f.draws(), 1, 'a reused target keeps its original projection');
  assert.deepEqual(reflection.matrix.elements, retainedMatrix.elements);
  f.advance(40); f.draw(); assert.equal(f.draws(), 2);
  assert.notDeepEqual(reflection.matrix.elements, retainedMatrix.elements);
  assert.equal(water.visible, true); assert.equal(renderer.target, f.originalTarget);
  assert.equal(renderer.xr.enabled, true); assert.equal(renderer.shadowMap.autoUpdate, true);
  assert.equal(renderer.shadowMap.needsUpdate, true); assert.equal(renderer.info.autoReset, true);
  reflection.resize(390, 844);
  assert.equal(reflection.target.height, 512); assert.ok(reflection.target.width < 512);
  assert.equal(water.material.uniforms.uReflectionStrength.value, 0);
  f.dispose();
});

test('a failed reflected draw falls back, restores state and releases the target once', () => {
  const f = fixture({ throwOnDraw: true });
  let disposals = 0; f.reflection.target.addEventListener('dispose', () => disposals++);
  assert.doesNotThrow(() => f.draw());
  assert.equal(f.reflection.stats.failures, 1);
  assert.match(f.reflection.stats.lastError, /reflected scene failed/);
  assert.equal(f.water.material.uniforms.uReflectionStrength.value, 0);
  assert.equal(f.water.visible, true); assert.equal(f.renderer.target, f.originalTarget);
  assert.equal(f.renderer.xr.enabled, true); assert.equal(f.renderer.shadowMap.autoUpdate, true);
  assert.equal(f.renderer.shadowMap.needsUpdate, true); assert.equal(f.renderer.info.autoReset, true);
  f.advance(100); f.draw(); assert.equal(f.draws(), 1, 'failed generation does not retry each frame');
  f.dispose(); f.reflection.dispose();
  assert.equal(disposals, 1); assert.equal(f.water.material.uniforms.uReflectionMap.value, null);
  assert.equal(f.water.onBeforeRender, f.originalHook);
});
