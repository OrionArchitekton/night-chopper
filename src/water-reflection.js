import * as THREE from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { REFLECTION_SKIP_LAYER } from './engine/gpu-lifecycle.js';

export { REFLECTION_SKIP_LAYER };
const DEPTH_READER_SKIP_BIT = 1 << 1;

export function waterReflectionAllowed({ quality, compatibility, softwareGL, reviewSoftware = false }) {
  return (quality === 'high' || quality === 'ultra') && !compatibility && (!softwareGL || reviewSoftware);
}

// Render the actual waterfront into a bounded linear HDR target. Reflector supplies
// its oblique near plane and mirrored camera; its mirror material is never drawn.
// The game's water shader keeps absorption, Fresnel, waves, wakes and shore foam.
export function createWaterReflection(water, { maxSize = 512, maxHz = 30, now = () => performance.now() } = {}) {
  const uniforms = water?.material?.uniforms;
  if (!uniforms?.uReflectionMap || !uniforms.uReflectionMatrix || !uniforms.uReflectionStrength) return null;
  const bound = Math.min(1024, Math.max(64, Math.floor(maxSize)));
  const hz = Math.min(60, Math.max(1, maxHz));
  const geometry = new THREE.PlaneGeometry(1, 1);
  const reflector = new Reflector(geometry, { textureWidth: bound, textureHeight: bound, multisample: 0, clipBias: .001 });
  const target = reflector.getRenderTarget();
  target.texture.name = 'Bounded waterfront reflection';
  target.texture.colorSpace = THREE.LinearSRGBColorSpace;
  target.texture.minFilter = THREE.LinearFilter;
  target.texture.magFilter = THREE.LinearFilter;
  target.texture.generateMipmaps = false;
  const matrix = reflector.material.uniforms.textureMatrix.value;
  const previousHook = water.onBeforeRender;
  const viewport = new THREE.Vector4(), scissor = new THREE.Vector4();
  let disposed = false, updating = false, valid = false, failed = false, lastTime = -Infinity;
  const stats = {
    updates: 0, width: bound, height: bound, maxSize: bound, maxHz: hz,
    lastPassDraws: 0, lastPassTriangles: 0, framePassDraws: 0, framePassTriangles: 0,
    failures: 0, lastError: null
  };
  uniforms.uReflectionMap.value = target.texture;
  uniforms.uReflectionMatrix.value = matrix;
  uniforms.uReflectionStrength.value = 0;

  function beforeRender(renderer, scene, camera, ...args) {
    previousHook.call(water, renderer, scene, camera, ...args);
    if (disposed || updating || failed) return;
    stats.framePassDraws = stats.framePassTriangles = 0;
    // Water is horizontal in every mission. A camera below it must use the
    // shader's sky fallback rather than an old capture from above the surface.
    if (camera.matrixWorld.elements[13] <= water.matrixWorld.elements[13] + .02) {
      uniforms.uReflectionStrength.value = 0;
      valid = false;
      return;
    }
    const time = now();
    if (valid && time - lastTime < 1000 / hz) return;
    updating = true;
    const state = {
      visible: water.visible, target: renderer.getRenderTarget(),
      cubeFace: renderer.getActiveCubeFace?.() ?? 0, mip: renderer.getActiveMipmapLevel?.() ?? 0,
      xr: renderer.xr.enabled, shadowAuto: renderer.shadowMap.autoUpdate,
      shadowDirty: renderer.shadowMap.needsUpdate, autoReset: renderer.info.autoReset,
      scissorTest: renderer.getScissorTest?.()
    };
    renderer.getViewport?.(viewport);
    renderer.getScissor?.(scissor);
    const calls = renderer.info.render.calls, triangles = renderer.info.render.triangles;
    const savedSceneBg = scene.background;
    try {
      water.visible = false;
      renderer.shadowMap.autoUpdate = false;
      renderer.shadowMap.needsUpdate = false;
      renderer.info.autoReset = false;
      if (scene.background === null && scene.userData?._passCSavedBackground) {
        scene.background = scene.userData._passCSavedBackground;
      }
      reflector.matrixWorld.copy(water.matrixWorld);
      reflector.camera.layers.mask = (camera.layers.mask | 1) & ~((1 << REFLECTION_SKIP_LAYER) | DEPTH_READER_SKIP_BIT);
      reflector.onBeforeRender(renderer, scene, camera);
      stats.updates++;
      stats.framePassDraws = stats.lastPassDraws = Math.max(0, renderer.info.render.calls - calls);
      stats.framePassTriangles = stats.lastPassTriangles = Math.max(0, renderer.info.render.triangles - triangles);
      valid = true;
      lastTime = time;
      uniforms.uReflectionStrength.value = 1;
    } catch (error) {
      // Reflections are optional. Keep the game rendering with its sky-water
      // fallback; the diagnostics retain the failure for the review receipt.
      failed = true; valid = false;
      stats.failures++; stats.lastError = String(error?.message ?? error);
      uniforms.uReflectionStrength.value = 0;
    } finally {
      // Reflector's upstream implementation does not wrap failed draws in a
      // finally block. Restore state even if compilation/context loss throws.
      scene.background = savedSceneBg;
      water.visible = state.visible;
      renderer.xr.enabled = state.xr;
      renderer.shadowMap.autoUpdate = state.shadowAuto;
      renderer.shadowMap.needsUpdate = state.shadowDirty;
      renderer.info.autoReset = state.autoReset;
      renderer.setRenderTarget(state.target, state.cubeFace, state.mip);
      renderer.setViewport?.(viewport);
      renderer.setScissor?.(scissor);
      if (state.scissorTest !== undefined) renderer.setScissorTest?.(state.scissorTest);
      updating = false;
    }
  }
  water.onBeforeRender = beforeRender;

  return {
    water, target, matrix, stats,
    invalidate() { valid = false; lastTime = -Infinity; uniforms.uReflectionStrength.value = 0; },
    resize(width, height) {
      const w = Math.max(1, Number(width) || 1), h = Math.max(1, Number(height) || 1);
      const scale = Math.min(1, bound / Math.max(w, h));
      const x = Math.max(1, Math.floor(w * scale)), y = Math.max(1, Math.floor(h * scale));
      if (x === stats.width && y === stats.height) return;
      target.setSize(x, y); stats.width = x; stats.height = y;
      valid = false; lastTime = -Infinity; uniforms.uReflectionStrength.value = 0;
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      if (water.onBeforeRender === beforeRender) water.onBeforeRender = previousHook;
      if (uniforms.uReflectionMap.value === target.texture) {
        uniforms.uReflectionMap.value = null;
        uniforms.uReflectionStrength.value = 0;
      }
      reflector.dispose();
      geometry.dispose();
    }
  };
}
