/**
 * GPU lifecycle, shader-compile stall guard, composer render-target optimization,
 * HiDPI internal pixel ceiling, offscreen radar background cache, and composed
 * render-info telemetry helpers (PERF-001, PERF-002, PERF-003, PERF-005, PERF-009,
 * PERF-010, PERF-016, PERF-021, PERF-022, PERF-025).
 */

export const REFLECTION_SKIP_LAYER = 2;

/**
 * PERF-001: Disable synchronous gl.getProgramInfoLog() validation in production builds
 * while keeping GLSL error checks active in development and explicit CI checks.
 */
export function shouldCheckShaderErrors({ isDev = false, forceCheck = false } = {}) {
  return Boolean(isDev || forceCheck);
}

/**
 * PERF-003, PERF-021, PERF-025: Compute safe WebGL pixel ratio with an internal
 * pixel-count ceiling so QHD/4K HiDPI displays stay crisp in DOM HUD without
 * exhausting MSAA framebuffer VRAM or bandwidth.
 */
export function computeCappedPixelRatio({
  devicePixelRatio = 1,
  width = 1920,
  height = 1080,
  tierMaxDpr = 1.7,
  maxInternalPixels = 3_686_400,
  renderScale = 1,
  compatibility = false,
  compatibilityPixelRatio = 1,
  isSoftwareGl = false,
} = {}) {
  if (compatibility) {
    return Number.isFinite(compatibilityPixelRatio) && compatibilityPixelRatio > 0
      ? compatibilityPixelRatio
      : 1;
  }
  if (isSoftwareGl) return 1;

  const rawDpr = Number.isFinite(devicePixelRatio) && devicePixelRatio > 0 ? devicePixelRatio : 1;
  const maxDpr = Number.isFinite(tierMaxDpr) && tierMaxDpr > 0 ? tierMaxDpr : 1.7;
  const scale = Number.isFinite(renderScale) ? Math.min(1, Math.max(0.5, renderScale)) : 1;
  let pr = Math.min(rawDpr, maxDpr) * scale;

  const safeW = Number.isFinite(width) && width > 0 ? width : 0;
  const safeH = Number.isFinite(height) && height > 0 ? height : 0;
  if (safeW > 0 && safeH > 0 && Number.isFinite(maxInternalPixels) && maxInternalPixels > 0) {
    const cssPixels = safeW * safeH;
    const pixelCapRatio = Math.sqrt(maxInternalPixels / cssPixels);
    if (pixelCapRatio < pr) {
      pr = Math.max(0.5, pixelCapRatio);
    }
  }

  return pr;
}

/**
 * PERF-003: Replace EffectComposer's auto-cloned MSAA + DepthTexture renderTarget2
 * with a non-MSAA color-only HalfFloat ping-pong buffer, and align readBuffer to
 * renderTarget1 so RenderPass always renders 3D geometry into MSAA + Depth RT1.
 */
export function optimizeComposerRenderTarget2(composer, width, height, THREE) {
  if (!composer || !THREE?.WebGLRenderTarget) return null;
  const rt1 = composer.renderTarget1;
  const rt2 = composer.renderTarget2;
  if (!rt1 || !rt2 || rt1 === rt2) return rt2 ?? null;

  const safeW = Math.max(1, Math.round(width || rt1.width || 1));
  const safeH = Math.max(1, Math.round(height || rt1.height || 1));
  const needsReplacement = (rt2.samples ?? 0) > 0 || Boolean(rt2.depthBuffer) || Boolean(rt2.depthTexture);

  if (needsReplacement) {
    rt2.dispose?.();
    const lightweightRt2 = new THREE.WebGLRenderTarget(safeW, safeH, {
      type: rt1.texture?.type ?? THREE.HalfFloatType,
      samples: 0,
      depthBuffer: false,
      stencilBuffer: false,
    });
    if (lightweightRt2.texture) {
      lightweightRt2.texture.name = 'EffectComposer.rt2.pingpong';
    }
    composer.renderTarget2 = lightweightRt2;
  }

  composer.readBuffer = composer.renderTarget1;
  composer.writeBuffer = composer.renderTarget2;
  return composer.renderTarget2;
}

/**
 * PERF-003: Ensure EffectComposer starts every frame with renderTarget1 (MSAA + DepthTexture)
 * as readBuffer (RenderPass destination) and renderTarget2 (samples=0, depth=false) as writeBuffer.
 */
export function resetComposerFrameBuffers(composer) {
  if (!composer?.renderTarget1 || !composer?.renderTarget2) return;
  composer.readBuffer = composer.renderTarget1;
  composer.writeBuffer = composer.renderTarget2;
}

/**
 * PERF-002: Attach an idempotent one-shot 'dispose' cleanup callback to a Three.js Material.
 */
export function bindMaterialDisposeCleanup(material, onCleanup) {
  if (!material || typeof onCleanup !== 'function') return () => {};
  let active = true;
  const handler = () => {
    if (!active) return;
    active = false;
    material.removeEventListener?.('dispose', handler);
    onCleanup(material);
  };
  material.addEventListener?.('dispose', handler);
  return () => {
    if (!active) return;
    active = false;
    material.removeEventListener?.('dispose', handler);
  };
}

/**
 * PERF-002 & PERF-009: Replace a material texture slot while disposing any displaced
 * procedural DataTexture that is not shared or explicitly protected.
 */
export function replaceMaterialTexture(material, slot, nextTexture, protectedTextures = null) {
  if (!material || !slot) return nextTexture;
  const prev = material[slot];
  material[slot] = nextTexture ?? null;
  if (
    prev &&
    prev !== nextTexture &&
    prev.isDataTexture &&
    !prev.userData?.sharedCached &&
    !(protectedTextures && typeof protectedTextures.has === 'function' && protectedTextures.has(prev))
  ) {
    prev.dispose?.();
  }
  material.needsUpdate = true;
  return nextTexture;
}

/**
 * PERF-009: Deterministic event-listener lifecycle scope for mission/retry UI teardown.
 */
export function createListenerScope() {
  const entries = [];
  return {
    listen(target, type, listener, options) {
      if (!target || typeof target.addEventListener !== 'function') return () => {};
      target.addEventListener(type, listener, options);
      let removed = false;
      const remove = () => {
        if (removed) return;
        removed = true;
        target.removeEventListener?.(type, listener, options);
      };
      entries.push(remove);
      return remove;
    },
    get size() {
      return entries.length;
    },
    clear() {
      while (entries.length > 0) {
        const fn = entries.pop();
        try {
          fn();
        } catch {}
      }
    },
  };
}

/**
 * PERF-010: Render static landmass, road network, and tall building footprints once
 * per world + canvas size onto an offscreen canvas, then blit in a single drawImage call.
 */
export function drawCachedRadarBackground(
  holder,
  ctx,
  world,
  width,
  height,
  createCanvas = typeof document !== 'undefined' ? (w, h) => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  } : null
) {
  if (!ctx || !world || !(width > 0) || !(height > 0)) return false;
  const X = (x) => ((x + 113) / 226) * width;
  const Z = (z) => ((z + 95) / 184) * height;
  const roadCount = world.roads?.segments?.length ?? 0;
  const obstacleCount = world.obstacles?.length ?? 0;

  const cacheValid = Boolean(
    holder &&
    holder._radarBg &&
    holder._radarBgWorld === world &&
    holder._radarBg.width === width &&
    holder._radarBg.height === height &&
    holder._radarBgRoads === roadCount &&
    holder._radarBgObstacles === obstacleCount
  );

  if (!cacheValid && holder && typeof createCanvas === 'function') {
    const bg = createCanvas(width, height);
    const bc = bg?.getContext?.('2d');
    if (bc) {
      bc.clearRect?.(0, 0, width, height);
      bc.fillStyle = '#0d2535';
      const land = world.radarLand || [{ x: 0, z: -5, w: 200, d: 160 }];
      for (const r of land) {
        bc.fillRect(X(r.x - r.w / 2), Z(r.z - r.d / 2), (r.w / 226) * width, (r.d / 184) * height);
      }
      bc.strokeStyle = '#86c7d22c';
      bc.lineWidth = 1;
      for (const r of world.roads?.segments || []) {
        bc.beginPath();
        bc.moveTo(X(r.x1), Z(r.z1));
        bc.lineTo(X(r.x2), Z(r.z2));
        bc.stroke();
      }
      for (const b of world.obstacles || []) {
        if (b.h > 18) {
          bc.fillStyle = '#a1bac43c';
          bc.fillRect(X(b.x - b.w / 2), Z(b.z - b.d / 2), (b.w / 226) * width, (b.d / 184) * height);
        }
      }
      holder._radarBg = bg;
      holder._radarBgWorld = world;
      holder._radarBgRoads = roadCount;
      holder._radarBgObstacles = obstacleCount;
    }
  }

  ctx.clearRect(0, 0, width, height);
  if (holder?._radarBg && typeof ctx.drawImage === 'function') {
    ctx.drawImage(holder._radarBg, 0, 0);
    return true;
  }

  // Fallback for environments without offscreen canvas creation
  ctx.fillStyle = '#0d2535';
  const land = world.radarLand || [{ x: 0, z: -5, w: 200, d: 160 }];
  for (const r of land) {
    ctx.fillRect(X(r.x - r.w / 2), Z(r.z - r.d / 2), (r.w / 226) * width, (r.d / 184) * height);
  }
  ctx.strokeStyle = '#86c7d22c';
  ctx.lineWidth = 1;
  for (const r of world.roads?.segments || []) {
    ctx.beginPath();
    ctx.moveTo(X(r.x1), Z(r.z1));
    ctx.lineTo(X(r.x2), Z(r.z2));
    ctx.stroke();
  }
  for (const b of world.obstacles || []) {
    if (b.h > 18) {
      ctx.fillStyle = '#a1bac43c';
      ctx.fillRect(X(b.x - b.w / 2), Z(b.z - b.d / 2), (b.w / 226) * width, (b.d / 184) * height);
    }
  }
  return false;
}

/**
 * PERF-016: Capture full-frame draw calls and triangles across multi-pass EffectComposer
 * execution without letting OutputPass reset renderer.info.render to 1 triangle.
 */
export function captureComposedRenderInfo(renderer, renderFn) {
  const info = renderer?.info;
  if (!info || typeof renderFn !== 'function') {
    renderFn?.();
    return { calls: info?.render?.calls ?? 0, triangles: info?.render?.triangles ?? 0 };
  }
  const prevAutoReset = info.autoReset;
  info.autoReset = false;
  info.reset?.();
  try {
    renderFn();
    return {
      calls: info.render?.calls ?? 0,
      triangles: info.render?.triangles ?? 0,
      points: info.render?.points ?? 0,
      lines: info.render?.lines ?? 0,
    };
  } finally {
    info.autoReset = prevAutoReset;
  }
}

/**
 * PERF-005: Move non-reflective clutter onto REFLECTION_SKIP_LAYER so main camera
 * renders it while planar water reflector camera skips it in O(1) without scene.traverse().
 */
export function markReflectionSkip(object3d) {
  if (!object3d?.layers) return object3d;
  object3d.layers.set(REFLECTION_SKIP_LAYER);
  object3d.traverse?.((child) => {
    child.layers?.set?.(REFLECTION_SKIP_LAYER);
  });
  return object3d;
}

export function configureReflectionCameraLayers(reflectorCamera, mainCamera) {
  if (!reflectorCamera?.layers || !mainCamera?.layers) return;
  reflectorCamera.layers.mask = mainCamera.layers.mask;
  reflectorCamera.layers.disable(REFLECTION_SKIP_LAYER);
}

const GAMEPLAY_SILHOUETTE_RE = /(boss|telegraph|rescue|shelter|beacon|farp|forward|cutter|vessel|hazard|sam|helicopter|airplane|sky|terrain|tower|building|landmark)/i;

export function isGameplayCriticalSilhouette(object3d) {
  let cur = object3d;
  while (cur) {
    if (cur.userData?.gameplayCritical === true) return true;
    const name = cur.name || '';
    if (name && GAMEPLAY_SILHOUETTE_RE.test(name)) return true;
    cur = cur.parent;
  }
  return false;
}

export function shouldSkipWaterReflection(object3d) {
  if (!object3d || isGameplayCriticalSilhouette(object3d)) return false;
  if (object3d.userData?.reflectionSkip === true) return true;
  if (object3d.isPoints) return true;
  const name = object3d.name || '';
  return (
    name === 'VFX system' ||
    name === 'pad-rings-yellow' ||
    name.startsWith('atlas-traffic:') ||
    name.startsWith('car:') ||
    name.startsWith('remaster-yard-props')
  );
}

/**
 * PERF-005: One-time stage-load pass moving non-reflective micro-clutter onto
 * REFLECTION_SKIP_LAYER while keeping all gameplay silhouettes/telegraphs on Layer 0
 * and enabling REFLECTION_SKIP_LAYER on the main camera.
 */
export function applySceneReflectionLayerPolicy(scene, mainCamera = null) {
  if (mainCamera?.layers) {
    mainCamera.layers.enable(0);
    mainCamera.layers.enable(REFLECTION_SKIP_LAYER);
  }
  let skippedObjects = 0;
  let preservedGameplayObjects = 0;
  if (!scene?.traverse) return { skippedObjects, preservedGameplayObjects };

  const skipRoots = [];
  scene.traverse((obj) => {
    if (obj === scene) return;
    if (shouldSkipWaterReflection(obj)) {
      skipRoots.push(obj);
    } else if (isGameplayCriticalSilhouette(obj)) {
      preservedGameplayObjects++;
    }
  });

  for (let i = 0; i < skipRoots.length; i++) {
    const root = skipRoots[i];
    root.traverse((child) => {
      if (child.layers) {
        child.layers.set(REFLECTION_SKIP_LAYER);
        skippedObjects++;
      }
    });
  }

  return { skippedObjects, preservedGameplayObjects };
}

/**
 * PERF-022: Size KTX2/Meshopt decode worker pool conservatively without starving main thread.
 */
export function computeOptimalWorkerLimit(hardwareConcurrency = 4) {
  const cores = Number.isFinite(hardwareConcurrency) && hardwareConcurrency > 0 ? Math.floor(hardwareConcurrency) : 4;
  return Math.max(1, Math.min(4, Math.floor(cores / 2) || 1));
}
