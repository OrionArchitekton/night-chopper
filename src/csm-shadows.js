import * as THREE from 'three';
import { CSM } from 'three/examples/jsm/csm/CSM.js';
import { bindMaterialDisposeCleanup } from './engine/gpu-lifecycle.js';

const ORIGINAL_LIGHTS_FRAGMENT_BEGIN = THREE.ShaderChunk.lights_fragment_begin;
const ORIGINAL_LIGHTS_PARS_BEGIN = THREE.ShaderChunk.lights_pars_begin;

export function createCsmRig({ camera, scene, shadowMapSize = 2048, cascades = 3, maxFar = 280 } = {}) {
  const dir = new THREE.Vector3(1, -1, 1).normalize();
  const csm = new CSM({
    camera,
    parent: scene,
    cascades,
    maxFar,
    mode: 'custom',
    customSplitsCallback(count, _near, _far, target) {
      if (count === 3) {
        target.push(0.22, 0.52, 1.0);
      } else {
        for (let i = 1; i < count; i++) target.push(i / count);
        target.push(1.0);
      }
    },
    shadowMapSize,
    shadowBias: -0.00045,
    lightDirection: dir,
    lightIntensity: 1.0,
    lightNear: 1,
    lightFar: 420,
    lightMargin: 150
  });
  csm.fade = true;
  csm.updateFrustums();

  const normalBiases = [0.025, 0.065, 0.125];
  for (let i = 0; i < csm.lights.length; i++) {
    const l = csm.lights[i];
    l.shadow.normalBias = normalBiases[i] ?? 0.1;
    l.shadow.bias = i === 0 ? -0.00025 : -0.00048;
  }

  let inScene = true;
  let active = false;
  let disposed = false;
  let sceneDirty = true;
  let lastChildCount = -1;
  let lastTailChild = null;
  let staggerFarCascade = true;
  let frameParity = 0;
  const lastFarCamPos = new THREE.Vector3(Infinity, Infinity, Infinity);
  const lastLightDir = new THREE.Vector3(Infinity, Infinity, Infinity);
  const stats = {
    syncCount: 0,
    farCascadeUpdates: 0,
    farCascadeSkips: 0,
    sceneTraversals: 0,
  };
  const bound = new Set();
  const disposeUnbinders = new Map();
  const savedHooks = new WeakMap();
  const lastSize = { value: shadowMapSize };
  const tmpDir = new THREE.Vector3();

  function detachDisposedMaterial(material) {
    if (!material) return;
    const unbind = disposeUnbinders.get(material);
    if (unbind) {
      disposeUnbinders.delete(material);
      unbind();
    }
    bound.delete(material);
    csm.shaders.delete(material);
    const hooks = savedHooks.get(material);
    if (hooks) {
      material.onBeforeCompile = hooks.prevOnBeforeCompile;
      material.customProgramCacheKey = hooks.prevCacheKey;
      savedHooks.delete(material);
    }
  }

  function setupMaterial(material) {
    if (!material || bound.has(material)) return;
    if (!(material.isMeshStandardMaterial || material.isMeshPhysicalMaterial || material.isMeshLambertMaterial || material.isMeshPhongMaterial)) return;
    bound.add(material);
    disposeUnbinders.set(material, bindMaterialDisposeCleanup(material, detachDisposedMaterial));

    const prevOnBeforeCompile = material.onBeforeCompile;
    const prevCacheKey = material.customProgramCacheKey;
    savedHooks.set(material, { prevOnBeforeCompile, prevCacheKey });

    material.defines = material.defines || {};
    material.defines.USE_CSM = 1;
    material.defines.CSM_CASCADES = csm.cascades;
    if (csm.fade) material.defines.CSM_FADE = '';

    const breaksVec2 = [];
    material.customProgramCacheKey = function () {
      const base = prevCacheKey ? prevCacheKey.call(this) : '';
      return `${base}/csm-${csm.cascades}`;
    };
    material.onBeforeCompile = function (shader, renderer) {
      if (prevOnBeforeCompile) prevOnBeforeCompile.call(this, shader, renderer);
      const far = Math.min(csm.camera.far, csm.maxFar);
      csm._getExtendedBreaks(breaksVec2);
      shader.uniforms.CSM_cascades = { value: breaksVec2 };
      shader.uniforms.cameraNear = { value: csm.camera.near };
      shader.uniforms.shadowFar = { value: far };
      csm.shaders.set(material, shader);
    };
    csm.shaders.set(material, null);
    material.needsUpdate = true;
  }

  function markSceneDirty() {
    sceneDirty = true;
  }

  function setStaggerMode(enabled = true) {
    staggerFarCascade = Boolean(enabled);
    frameParity = 0;
    if (!staggerFarCascade) {
      for (const l of csm.lights) {
        l.shadow.autoUpdate = true;
        l.shadow.needsUpdate = true;
      }
    }
  }

  function bindScene(force = false) {
    if (disposed || !active) return;
    const children = scene?.children || [];
    const childCount = children.length;
    const tailChild = childCount > 0 ? children[childCount - 1] : null;
    if (!force && !sceneDirty && childCount === lastChildCount && tailChild === lastTailChild) {
      return;
    }
    sceneDirty = false;
    lastChildCount = childCount;
    lastTailChild = tailChild;
    stats.sceneTraversals++;
    scene.traverse(obj => {
      if (!obj.isMesh) return;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) setupMaterial(m);
    });
  }

  function setEnabled(enabled) {
    if (disposed) return;
    const next = Boolean(enabled);
    if (next === active && inScene === next) return;
    active = next;
    if (next) {
      csm._injectInclude();
      if (!inScene) {
        for (const l of csm.lights) {
          scene.add(l);
          scene.add(l.target);
        }
        inScene = true;
      }
      frameParity = 0;
      bindScene(true);
    } else {
      if (inScene) {
        csm.remove();
        inScene = false;
      }
      for (const l of csm.lights) {
        l.shadow.map?.dispose();
        l.shadow.map = null;
        l.shadow.mapPass?.dispose();
        l.shadow.mapPass = null;
      }
      THREE.ShaderChunk.lights_fragment_begin = ORIGINAL_LIGHTS_FRAGMENT_BEGIN;
      THREE.ShaderChunk.lights_pars_begin = ORIGINAL_LIGHTS_PARS_BEGIN;
    }
  }

  // Start detached until explicitly enabled on GPU high/medium tiers
  csm.remove();
  inScene = false;
  THREE.ShaderChunk.lights_fragment_begin = ORIGINAL_LIGHTS_FRAGMENT_BEGIN;
  THREE.ShaderChunk.lights_pars_begin = ORIGINAL_LIGHTS_PARS_BEGIN;

  function setShadowMapSize(sz) {
    const clamped = Math.max(512, Math.min(2048, sz || 2048));
    if (lastSize.value === clamped) return;
    lastSize.value = clamped;
    csm.shadowMapSize = clamped;
    frameParity = 0;
    for (const l of csm.lights) {
      l.shadow.mapSize.set(clamped, clamped);
      l.shadow.map?.dispose();
      l.shadow.map = null;
      l.shadow.mapPass?.dispose();
      l.shadow.mapPass = null;
    }
  }

  function sync(sun, sunOffset, enabled, shadowSize) {
    if (disposed) return;
    setEnabled(enabled);
    if (!enabled) {
      sun.visible = true;
      return;
    }
    stats.syncCount++;
    if (shadowSize) setShadowMapSize(shadowSize);
    sun.visible = false;
    tmpDir.copy(sunOffset || sun.position).negate().normalize();
    csm.lightDirection.copy(tmpDir);
    for (const l of csm.lights) {
      l.color.copy(sun.color);
      l.intensity = sun.intensity;
    }
    bindScene(false);
    csm.updateFrustums();
    csm.update();

    // PERF-013: Keep cascade[0..last-1] (hero aircraft + near ground) updating every frame
    // while staggering outer cascade[last] to alternating frames unless camera/sun shifts.
    const count = csm.lights.length;
    if (staggerFarCascade && count >= 2) {
      for (let i = 0; i < count - 1; i++) {
        csm.lights[i].shadow.autoUpdate = true;
      }
      const farLight = csm.lights[count - 1];
      farLight.shadow.autoUpdate = false;
      const camPos = camera?.position;
      const camMovedSq = camPos ? camPos.distanceToSquared(lastFarCamPos) : Infinity;
      const dirMovedSq = tmpDir.distanceToSquared(lastLightDir);
      const refreshFar = (frameParity % 2 === 0) || camMovedSq > 36 || dirMovedSq > 1e-4;
      if (refreshFar) {
        farLight.shadow.needsUpdate = true;
        if (camPos) lastFarCamPos.copy(camPos);
        lastLightDir.copy(tmpDir);
        stats.farCascadeUpdates++;
      } else {
        stats.farCascadeSkips++;
      }
      frameParity++;
    } else {
      for (let i = 0; i < count; i++) {
        csm.lights[i].shadow.autoUpdate = true;
      }
    }
  }

  function releaseShadowMaps() {
    for (const l of csm.lights) {
      l.shadow.map?.dispose();
      l.shadow.map = null;
      l.shadow.mapPass?.dispose();
      l.shadow.mapPass = null;
    }
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    setEnabled(false);
    for (const unbind of disposeUnbinders.values()) unbind();
    disposeUnbinders.clear();
    for (const material of bound) {
      const hooks = savedHooks.get(material);
      if (hooks) {
        material.onBeforeCompile = hooks.prevOnBeforeCompile;
        material.customProgramCacheKey = hooks.prevCacheKey;
      }
      if (material.defines) {
        delete material.defines.USE_CSM;
        delete material.defines.CSM_CASCADES;
        delete material.defines.CSM_FADE;
      }
      material.needsUpdate = true;
    }
    bound.clear();
    csm.shaders.clear();
  }

  return {
    get lights() { return csm.lights; },
    get active() { return active; },
    get boundMaterialCount() { return bound.size; },
    stats,
    sync,
    setEnabled,
    setStaggerMode,
    markSceneDirty,
    bindScene,
    releaseShadowMaps,
    dispose
  };
}
