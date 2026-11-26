import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { SMAAPass } from 'three/examples/jsm/postprocessing/SMAAPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { applyMissionLighting, buildBiomeEnvironment, MissionHdrProbe } from './mission-lighting.js';
import { createMissionSkyMaterial } from './mission-sky.js';
import { MissionSkyBackdrop, applySkyBackdrop } from './sky-backdrop.js';
import { createWaterReflection, waterReflectionAllowed, REFLECTION_SKIP_LAYER } from './water-reflection.js';
import { getRenderQuality } from './render-quality.js';
import { DepthAoPass, ContactShadowPass, EnhancedFilmGradeShader, SceneDepthRenderPass, DEPTH_READER_LAYER, syncSharedDepth } from './post-effects.js';
import { clamp } from './config.js';
import { getRegisteredAtlasRenderer, registerAtlasRenderer } from './atlas-pbr.js';
import { disposeSharedKtx2Loader } from './ktx2-loader.js';
import { getStudioTierBudget } from './perf-budget.js';
import { computeCappedPixelRatio, optimizeComposerRenderTarget2 } from './engine/gpu-lifecycle.js';
import { BIOME_LIGHT_PALETTES, disposeModel, disposePostProcessing, drawFlightFrame, reviewsHighEffects, usesBloom } from './view-rig-helpers.js';

const sunProj = new THREE.Vector3();
const camFwd = new THREE.Vector3();

export function initViewEnvironment(view) {
  if (view.compatibility || !view.renderer?.capabilities || view.envMap) return;
  try {
    view.pmremGenerator ??= new THREE.PMREMGenerator(view.renderer);
    updateViewBiomeEnvironment(view, view.mission?.mapKind || 'harbor');
  } catch { view.envMap = null; }
}

export function initViewSkyAsset(view, loader = new THREE.TextureLoader()) {
  if (view.skyReady) return view.skyReady;
  if (view.compatibility) { view.skyAssetStatus = 'fallback'; view.skyReady = Promise.resolve(false); return view.skyReady; }
  view.skyAssetStatus = 'loading';
  view.skyReady = new Promise(resolve => {
    let requested;
    requested = loader.load(new URL('./textures/skies/harbor-low.webp', import.meta.url).href, texture => {
      if (view.disposed) { texture.dispose(); resolve(false); return; }
      texture.name = 'Harbor coastal blue-hour sky (LDR)';
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.wrapS = THREE.RepeatWrapping;
      texture.wrapT = THREE.ClampToEdgeWrapping;
      texture.minFilter = THREE.LinearMipmapLinearFilter;
      texture.magFilter = THREE.LinearFilter;
      texture.anisotropy = Math.min(4, view.renderer?.capabilities?.getMaxAnisotropy?.() ?? 1);
      texture.needsUpdate = true;
      view.skyTexture = texture;
      view.skyMaterial.uniforms.skyPhoto.value = texture;
      view.skyAssetStatus = 'ready';
      if (view.mission?.mapKind === 'harbor' && !view.graphicsSuspended) {
        view.envKind = null;
        applyMissionLighting(view, 'harbor');
        view._sunOffset?.copy(view.sun.position).sub(view.sun.target.position);
      }
      resolve(true);
    }, undefined, () => {
      requested?.dispose();
      if (!view.disposed) view.skyAssetStatus = 'fallback';
      resolve(false);
    });
  });
  return view.skyReady;
}

export function initViewBackdropAsset(view, mapKind = view.mission?.mapKind || 'harbor', loader) {
  if (view.disposed) return Promise.resolve(false);
  if (view.compatibility) {
    view.backdropKind = mapKind; view.backdropAssetStatus = 'fallback';
    view.backdropReady = Promise.resolve(false); return view.backdropReady;
  }
  view.backdropAssets ??= new MissionSkyBackdrop({
    loader,
    maxAnisotropy: view.renderer?.capabilities?.getMaxAnisotropy?.() ?? 1,
    onChange: (texture, spec, snapshot) => {
      view.backdropKind = snapshot.kind; view.backdropAssetStatus = snapshot.status;
      view.backdropSnapshot = snapshot;
      applySkyBackdrop(view.skyMaterial?.uniforms, texture, spec);
    }
  });
  view.backdropReady = view.backdropAssets.load(mapKind, view.qualityTier ?? 'high');
  return view.backdropReady;
}

export function updateViewBiomeEnvironment(view, mapKind = 'harbor') {
  if (view.compatibility || !view.renderer?.capabilities) return;
  if (view.envKind === mapKind && view.envMap) return;
  try {
    view.pmremGenerator ??= new THREE.PMREMGenerator(view.renderer);
    const nextRT = buildBiomeEnvironment(view.pmremGenerator, mapKind, view.skyTexture ?? null);
    view.envRT?.dispose();
    view.envRT = nextRT;
    view.envKind = mapKind;
    view.envMap = nextRT.texture;
    view.scene.environment = view.envMap;
  } catch {
    if (!view.envMap) {
      try {
        const envScene = new RoomEnvironment();
        view.envRT = view.pmremGenerator.fromScene(envScene, .04);
        envScene.dispose();
        view.envMap = view.envRT.texture;
        view.scene.environment = view.envMap;
      } catch { view.envMap = null; }
    }
  }
  const tier = view.qualityTier ?? view.qualityLevel ?? 'high';
  const allowHdr = (!view.isSoftwareGl || reviewsHighEffects(view));
  if (tier === 'high' && allowHdr && view.pmremGenerator && (view.hdrProbe || view._hdrProbeLoader || (typeof Image !== 'undefined' && typeof fetch !== 'undefined'))) {
    view.hdrProbe ??= new MissionHdrProbe({
      loader: view._hdrProbeLoader,
      maxAnisotropy: view.renderer?.capabilities?.getMaxAnisotropy?.() ?? 1
    });
    const expectedKind = mapKind;
    const probe = view.hdrProbe;
    probe.load(expectedKind, view.pmremGenerator, { quality: tier }).then(ok => {
      if (!ok || view.disposed || view.graphicsSuspended || view.hdrProbe !== probe) return;
      if (view.envKind !== expectedKind || !probe.currentRT?.texture) return;
      if ((view.qualityTier ?? view.qualityLevel ?? 'high') !== 'high') return;
      view.envRT?.dispose();
      view.envRT = null;
      view.envMap = probe.currentRT.texture;
      view.scene.environment = view.envMap;
    });
  }
}

export function initViewPostProcessing(view) {
  if (view.compatibility || (view.isSoftwareGl && !reviewsHighEffects(view)) || view.composer || !view.renderer?.capabilities) return;
  let target, depthTex;
  try {
    const w = Math.max(1, innerWidth), h = Math.max(1, innerHeight);
    const pr = view.renderer.getPixelRatio?.() || 1;
    const realGpu = typeof Image !== 'undefined' && !view.isSoftwareGl && Number(view.renderer.capabilities.maxTextureSize) > 0;
    const useAdvanced = realGpu || reviewsHighEffects(view);
    const budget = getRenderQuality(view.qualityTier ?? view.qualityLevel);
    const samples = realGpu ? (budget.samples ?? 4) : 0;
    const targetOpts = { type: THREE.HalfFloatType, samples };
    if (useAdvanced) {
      depthTex = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
      depthTex.format = THREE.DepthFormat;
      depthTex.minFilter = THREE.NearestFilter;
      depthTex.magFilter = THREE.NearestFilter;
      targetOpts.depthBuffer = true;
      targetOpts.depthTexture = depthTex;
      view.mainDepthTexture = depthTex;
    }
    target = new THREE.WebGLRenderTarget(w, h, targetOpts);
    view.composer = new EffectComposer(view.renderer, target);
    optimizeComposerRenderTarget2(view.composer, w, h, THREE);
    view.camera?.layers?.enable?.(DEPTH_READER_LAYER);
    view.tagDepthReaderObjects?.(view.scene);
    view.renderPass = useAdvanced
      ? new SceneDepthRenderPass(view.scene, view.camera, {
          composer: view.composer,
          mainDepthTexture: depthTex,
          width: w,
          height: h,
          pixelRatio: pr
        })
      : new RenderPass(view.scene, view.camera);
    view.bloomPass = new UnrealBloomPass(new THREE.Vector2(w, h), .38, .48, 1.08);
    const highPass = view.bloomPass.materialHighPassFilter;
    highPass.fragmentShader = highPass.fragmentShader.replace('float v = luminance( texel.xyz );', `
      uvec4 exponent = floatBitsToUint(texel) & uvec4(0x7f800000u);
      if (any(equal(exponent, uvec4(0x7f800000u)))) {
        gl_FragColor = vec4(defaultColor, defaultOpacity);
        return;
      }
      float v = luminance( texel.xyz );
    `);
    view.outputPass = new OutputPass();
    view.composer.addPass(view.renderPass);
    if (useAdvanced) {
      const pw = Math.max(1, Math.round(w * pr)), ph = Math.max(1, Math.round(h * pr));
      view.depthAoPass = new DepthAoPass(view.camera, pw, ph);
      view.contactShadowPass = new ContactShadowPass(view.camera, pw, ph);
      view.gradePass = new ShaderPass(EnhancedFilmGradeShader);
      view.depthAoPass.gradePass = view.gradePass;
      view.contactShadowPass.gradePass = view.gradePass;
      view.composer.addPass(view.depthAoPass);
      view.composer.addPass(view.contactShadowPass);
      syncSharedDepth(depthTex, view.camera, w, h, pr);
    }
    view.composer.addPass(view.bloomPass);
    if (useAdvanced && view.gradePass) {
      view.composer.addPass(view.gradePass);
      if (realGpu && samples === 0) {
        view.smaaPass = new SMAAPass(Math.max(1, Math.round(w * pr)), Math.max(1, Math.round(h * pr)));
        view.composer.addPass(view.smaaPass);
      }
    }
    view.composer.addPass(view.outputPass);
    view.world?.setComposerHdrMode?.(usesBloom(view));
  } catch (error) {
    if (!view.composer) {
      target?.dispose();
      depthTex?.dispose?.();
    }
    disposePostProcessing(view);
    if (view.restoreWithBloom) throw error;
  }
}

export function addViewSky(view) {
  const geo = new THREE.SphereGeometry(550, 32, 16);
  view.skyMaterial = createMissionSkyMaterial();
  const sky = new THREE.Mesh(geo, view.skyMaterial);
  sky.name = 'Distant sky and layered clouds';
  sky.frustumCulled = false;
  view.scene.add(sky);
  const moon = new THREE.Mesh(new THREE.SphereGeometry(7, 20, 16), new THREE.MeshBasicMaterial({ color: '#ffd9a8', toneMapped: false }));
  moon.position.set(-130, 120, -260);
  view.scene.add(moon); view.moon = moon; moon.visible = view.compatibility;
  const positions = [];
  for (let i = 0; i < 200; i++) {
    const angle = i * 2.399;
    const y = 70 + (i * 31 % 230);
    positions.push(Math.cos(angle) * 380, y, Math.sin(angle) * 380);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  view.stars = new THREE.Points(g, new THREE.PointsMaterial({ color: '#a6d4ec', size: .55, sizeAttenuation: true, transparent: true, opacity: .55 }));
  view.scene.add(view.stars);
}

export function setViewQuality(view, level = 'high') {
  const mapped = level === 'performance' ? 'reduced' : (level === 'low-power' || level === 'low_power') ? 'low' : level;
  const resolvedTier = ['low', 'reduced', 'medium', 'balanced', 'high', 'ultra'].includes(mapped) ? mapped : 'high';
  view.qualityTier = resolvedTier;
  view.qualityLevel = resolvedTier === 'low' ? 'low' : 'high';
  view.assets?.setQualityTier?.(resolvedTier === 'balanced' ? 'medium' : resolvedTier === 'ultra' ? 'high' : resolvedTier);
  const budget = getRenderQuality(resolvedTier);
  view.renderSettings.quality = view.qualityLevel;
  if (view.skyMaterial?.uniforms?.skyDetail) view.skyMaterial.uniforms.skyDetail.value = (resolvedTier === 'high' || resolvedTier === 'ultra') ? 1 : 0;
  const maxPx = getStudioTierBudget(resolvedTier).maxInternalPixels;
  view.renderer.setPixelRatio(computeCappedPixelRatio({
    devicePixelRatio: globalThis.devicePixelRatio || 1,
    width: view.width || (globalThis.innerWidth || 1280),
    height: view.height || (globalThis.innerHeight || 720),
    tierMaxDpr: budget.pixelRatio,
    maxInternalPixels: maxPx,
    compatibility: view.compatibility,
    compatibilityPixelRatio: budget.compatibilityPixelRatio,
    isSoftwareGl: view.isSoftwareGl
  }));
  const shadows = budget.shadows && !view.compatibility && (!view.isSoftwareGl || reviewsHighEffects(view));
  view.renderer.shadowMap.enabled = shadows; view.sun.castShadow = shadows;
  if (!shadows) {
    view.sun.shadow.map?.dispose(); view.sun.shadow.map = null;
    view.sun.shadow.mapPass?.dispose(); view.sun.shadow.mapPass = null;
  } else {
    const sz = budget.shadowMapSize || 2048;
    if (view.sun.shadow.mapSize && (view.sun.shadow.mapSize.x !== sz || view.sun.shadow.mapSize.y !== sz)) {
      view.sun.shadow.mapSize.set(sz, sz);
      view.sun.shadow.map?.dispose(); view.sun.shadow.map = null;
      view.sun.shadow.mapPass?.dispose(); view.sun.shadow.mapPass = null;
    }
    view.sun.shadow.needsUpdate = true;
  }
  view.csmRig?.sync(view.sun, view._sunOffset, shadows && resolvedTier !== 'low', budget.shadowMapSize);
  const realGpu = typeof Image !== 'undefined' && !view.isSoftwareGl && Number(view.renderer?.capabilities?.maxTextureSize) > 0;
  if (view.composer && realGpu && budget.samples != null && view.composer.renderTarget1?.samples !== budget.samples) {
    disposePostProcessing(view);
    view.initPostProcessing();
  }
  if (view.helicopter?.userData.light) {
    const spot = view.helicopter.userData.light;
    spot.visible = shadows;
    const spotShadow = shadows && (resolvedTier === 'high' || resolvedTier === 'ultra');
    if (spot.shadow) {
      spot.shadow.mapSize.set(512, 512);
      spot.shadow.camera.near = 1.5; spot.shadow.camera.far = 48;
      spot.shadow.bias = -.0008; spot.shadow.normalBias = .08; spot.shadow.radius = 2.5;
      if (!spotShadow) { spot.shadow.map?.dispose(); spot.shadow.map = null; }
    }
    spot.castShadow = spotShadow;
  }
  if (view.searchlightCone) view.searchlightCone.visible = budget.shadows && !view.compatibility && view.selectedAircraft === 'helicopter';
  if (view.bloomPass) view.bloomPass.enabled = view.qualityLevel === 'high' && !view.compatibility && (!view.isSoftwareGl || reviewsHighEffects(view));
  if (view.depthAoPass) view.depthAoPass.enabled = (resolvedTier === 'high' || resolvedTier === 'ultra' || resolvedTier === 'medium' || resolvedTier === 'balanced') && !view.compatibility && (!view.isSoftwareGl || reviewsHighEffects(view));
  if (view.contactShadowPass) view.contactShadowPass.enabled = Boolean(budget.contactShadows && !view.compatibility && (!view.isSoftwareGl || reviewsHighEffects(view)));
  if (view.smaaPass) view.smaaPass.enabled = view.qualityLevel === 'high' && !view.compatibility && !view.isSoftwareGl;
  if (view.gradePass) view.gradePass.enabled = view.qualityLevel === 'high' && !view.compatibility && (!view.isSoftwareGl || reviewsHighEffects(view));
  if (view.particles.length > budget.particleLimit) view.particles.splice(0, view.particles.length - budget.particleLimit);
  if (view.mission && view.skyMaterial) view.initBackdropAsset?.(view.mission.mapKind);
  const wantHdr = resolvedTier === 'high' || resolvedTier === 'ultra';
  if (view.hdrProbe && view.mission?.mapKind && view.scene) {
    if (!wantHdr) {
      const hadHdr = Boolean(view.hdrProbe.currentRT);
      view.hdrProbe.dispose();
      view.hdrProbe = null;
      if (hadHdr && !view.compatibility && !view.graphicsSuspended) {
        view.envKind = null;
        view.envMap = null;
        view.updateBiomeEnvironment?.(view.mission.mapKind);
      }
    } else if (!view.compatibility && (!view.isSoftwareGl || reviewsHighEffects(view)) && !view.graphicsSuspended && (view.hdrProbe.kind !== view.mission.mapKind || view.hdrProbe.status !== 'ready')) {
      view.envKind = null;
      view.updateBiomeEnvironment?.(view.mission.mapKind);
    }
  } else if (wantHdr && !view.hdrProbe && view.mission?.mapKind && view.scene && !view.compatibility && (!view.isSoftwareGl || reviewsHighEffects(view)) && !view.graphicsSuspended && view.pmremGenerator && (view._hdrProbeLoader || (typeof Image !== 'undefined' && typeof fetch !== 'undefined'))) {
    view.envKind = null;
    view.updateBiomeEnvironment?.(view.mission.mapKind);
  }
  view.world?.setComposerHdrMode?.(usesBloom(view));
  view.resize();
  view.updateWaterReflection();
  return view.qualityLevel;
}

export function updateViewWaterReflection(view) {
  const water = view.world?.group?.getObjectByName('Animated open water');
  const reviewSoftware = Boolean(view.waterReflectionReview || reviewsHighEffects(view));
  const enabled = water?.visible && view.qualityTier && waterReflectionAllowed({
    quality: view.qualityTier, compatibility: view.compatibility, softwareGL: view.isSoftwareGl, reviewSoftware
  });
  if (!enabled || view.waterReflection?.water !== water) { view.waterReflection?.dispose(); view.waterReflection = null; }
  if (enabled && !view.waterReflection) {
    const hz = view.isSoftwareGl ? 15 : (getRenderQuality(view.qualityTier ?? view.qualityLevel).waterReflectionHz || 30);
    const maxSize = (!view.isSoftwareGl && typeof view.renderer?.getContext === 'function') ? 1024 : 512;
    view.waterReflection = createWaterReflection(water, { maxSize, maxHz: hz });
    view.waterReflection?.resize(view.width || innerWidth, view.height || innerHeight);
  }
}

export function resizeView(view) {
  view.width = Math.max(1, innerWidth || 1); view.height = Math.max(1, innerHeight || 1);
  view.camera.aspect = view.width / view.height; view.camera.updateProjectionMatrix();
  if (view.qualityTier && typeof view.renderer?.setPixelRatio === 'function') {
    const budget = getRenderQuality(view.qualityTier);
    view.renderer.setPixelRatio(computeCappedPixelRatio({
      devicePixelRatio: globalThis.devicePixelRatio || 1,
      width: view.width,
      height: view.height,
      tierMaxDpr: budget.pixelRatio,
      maxInternalPixels: getStudioTierBudget(view.qualityTier).maxInternalPixels,
      compatibility: view.compatibility,
      compatibilityPixelRatio: budget.compatibilityPixelRatio,
      isSoftwareGl: view.isSoftwareGl
    }));
  }
  view.renderer.setSize(view.width, view.height, false);
  if (view.composer) {
    const pr = view.renderer.getPixelRatio?.() || 1;
    const pw = Math.max(1, Math.round(view.width * pr)), ph = Math.max(1, Math.round(view.height * pr));
    view.composer.setPixelRatio?.(pr);
    view.composer.setSize(view.width, view.height);
    view.renderPass?.setDepthMetrics?.(view.width, view.height, pr);
    view.renderPass?.setSize?.(pw, ph);
    view.depthAoPass?.setSize?.(pw, ph);
    view.contactShadowPass?.setSize?.(pw, ph);
    view.bloomPass?.resolution?.set(view.width, view.height);
    view.smaaPass?.setSize?.(pw, ph);
    if (view.mainDepthTexture) syncSharedDepth(view.mainDepthTexture, view.camera, view.width, view.height, pr);
  }
  view.waterReflection?.resize(view.width, view.height);
}

export function syncViewComposerDepthUniforms(view) {
  const pr = view.renderer?.getPixelRatio?.() || 1;
  const w = view.width || innerWidth || 1280, h = view.height || innerHeight || 720;
  view.renderPass?.setDepthMetrics?.(w, h, pr);
  syncSharedDepth(view.mainDepthTexture ?? null, view.camera, w, h, pr);
}

export function tagViewDepthReaderObjects(view, root = view.scene) {
  view.camera?.layers?.enable?.(DEPTH_READER_LAYER);
  view.camera?.layers?.enable?.(REFLECTION_SKIP_LAYER);
  if (view.stars) view.stars.layers.set(REFLECTION_SKIP_LAYER);
  if (view.particleMesh) view.particleMesh.layers.set(REFLECTION_SKIP_LAYER);
  view.atmosphere?.traverse?.(o => { if (o.layers) o.layers.set(REFLECTION_SKIP_LAYER); });
  view.flightEffects?.traverse?.(o => { if (o.layers) o.layers.set(REFLECTION_SKIP_LAYER); });
  if (!root) return;
  const water = root.getObjectByName?.('Animated open water') ?? view.world?.group?.getObjectByName?.('Animated open water');
  if (water) water.layers.set(DEPTH_READER_LAYER);
  if (view.searchlightCone) view.searchlightCone.layers.set(DEPTH_READER_LAYER);
  const vfxSoftGroups = [
    view.vfx?.group?.children?.[0],
    view.vfx?.group?.children?.[1],
    ...(view.vfx?.downwashGroup?.children ?? []),
    ...(view.vfx?.flareGroup?.children ?? [])
  ];
  for (const m of vfxSoftGroups) {
    if (m?.layers && m.material?.uniforms?.uDepthTex) m.layers.set(DEPTH_READER_LAYER);
  }
}

export async function runWarmViewMissionShaders(view, game = view.game) {
  if (view.disposed || view.compatibility || view.graphicsSuspended) return false;
  const renderer = view.renderer, scene = view.scene, camera = view.camera;
  if (!renderer || (typeof renderer.compile !== 'function' && typeof renderer.compileAsync !== 'function') || !scene || !camera) return false;
  void game;
  const candidates = new Set([
    view.shield, view.winch, view.winchBasket, view.winchArc, view.wingmate,
    view.pylonTetherGroup, view.farpModel, view.bossSignal, view.bossTelegraphGroup,
    view.spotterGroup, view.pdDomeMesh, view.samLaser, view.searchlightSpot,
    view.searchlightCone, view.rotorBlurDisc, view.baseBeacon, view.shadow,
    view.winchCable?.group, view.rescueVisuals?.group, view.setPieceVisuals?.group,
    view.carriedSlingPod, ...(view.winchSegments ?? []), ...(view.enemySearchlights ?? []),
    ...(view.enemyModels?.values?.() ?? []), ...(view.pickupModels?.values?.() ?? []),
    ...(view.destructibleModels?.values?.() ?? []), ...(view.bombModels?.values?.() ?? []),
    ...(view.sensorBeaconModels?.values?.() ?? []), ...(view.supplyCrateModels?.values?.() ?? []),
    ...(view.mapHazardModels?.values?.() ?? []), view.particleMesh,
    ...(view.projectiles?.group?.children ?? []), view.flightEffects,
    ...(view.flightEffects?.children ?? []), ...(view.vfx?.group?.children ?? []),
    ...(view.vfx?.heatGroup?.children ?? []), ...(view.vfx?.decalGroup?.children ?? []),
    ...(view.vfx?.wreckGroup?.children ?? []), ...(view.vfx?.downwashGroup?.children ?? []),
    ...(view.vfx?.flareGroup?.children ?? [])
  ]);
  const warmKey = `${view.currentMission ?? -1}:${Boolean(usesBloom(view))}:${view.selectedAircraft}`;
  const isRealSoftwareGl = Boolean(view.isSoftwareGl && renderer instanceof THREE.WebGLRenderer);
  if (isRealSoftwareGl && view._lastWarmShaderKey === warmKey) return true;
  const saved = [];
  const restoreVisibility = () => { while (saved.length) { const [obj, prev] = saved.pop(); obj.visible = prev; } };
  if (!isRealSoftwareGl) {
    for (const obj of candidates) {
      if (!obj || typeof obj.visible !== 'boolean') continue;
      saved.push([obj, obj.visible]);
      obj.visible = true;
    }
  }
  const prevCompileTarget = typeof renderer.getRenderTarget === 'function' ? renderer.getRenderTarget() : null;
  const warmComposerTarget = usesBloom(view) && view.composer?.renderTarget1 ? view.composer.renderTarget1 : null;
  try {
    if (warmComposerTarget && typeof renderer.setRenderTarget === 'function') renderer.setRenderTarget(warmComposerTarget);
    if (typeof renderer.compile === 'function') {
      const compiled = renderer.compile(scene, camera);
      view._lastWarmShaderKey = warmKey;
      if (warmComposerTarget && typeof renderer.setRenderTarget === 'function') renderer.setRenderTarget(prevCompileTarget);
      restoreVisibility();
      const supported = typeof renderer.getContext === 'function'
        ? renderer.getContext()?.getSupportedExtensions?.()?.includes?.('KHR_parallel_shader_compile')
        : true;
      if (compiled && typeof compiled.forEach === 'function' && renderer.properties?.get && supported && renderer.extensions?.get?.('KHR_parallel_shader_compile')) {
        for (let tick = 0; tick < 25 && compiled.size > 0; tick++) {
          compiled.forEach(mat => {
            const prog = renderer.properties.get(mat)?.currentProgram;
            if (view.disposed || view.graphicsSuspended || !prog || typeof prog.isReady !== 'function' || prog.isReady()) compiled.delete(mat);
          });
          if (compiled.size === 0 || view.disposed || view.graphicsSuspended) break;
          await new Promise(resolve => setTimeout(resolve, 10));
        }
      }
      return !view.disposed && !view.graphicsSuspended;
    }
    await renderer.compileAsync(scene, camera);
    return !view.disposed && !view.graphicsSuspended;
  } catch {
    return false;
  } finally {
    if (warmComposerTarget && typeof renderer.setRenderTarget === 'function' && renderer.getRenderTarget() === warmComposerTarget) {
      renderer.setRenderTarget(prevCompileTarget);
    }
    restoreVisibility();
  }
}

export function updateViewGradeUniforms(view, p, wf, frontIntensity, time, close) {
  if (view.gradePass?.uniforms?.uPulse) {
    const hitPulse = p?.hitFlash > 0 ? p.hitFlash * .7 : 0;
    const evadePulse = (p?.evadeTimer ?? 0) > 0 ? p.evadeTimer * .6 : 0;
    const bviOptical = (view.acousticTelemetry?.bladeSlapPulse ?? 0) * (view.acousticTelemetry?.bviIntensity ?? 0) * .14;
    view.gradePass.uniforms.uPulse.value = view.settings.reduceMotion ? 0 : Math.max(hitPulse, evadePulse, view.camRecoil * .28, bviOptical);
    if (view.gradePass.uniforms.uTime) view.gradePass.uniforms.uTime.value = view.settings.reduceMotion ? 0 : time;
    const mapKind = view.mission?.mapKind;
    const lowWaterSpray = p && view.game && view.game.altitudeLimits(p.x, p.z, p.y, 0).surface < 1.05 && p.y < 13 ? clamp((13 - p.y) / 8, 0, 1) : 0;
    const frontWet = wf?.kind === 'squall' ? frontIntensity * .68 : 0;
    const frontHeat = wf?.kind === 'ember' ? frontIntensity * .45 : 0;
    const baseFrost = (mapKind === 'snow' || mapKind === 'glacier') ? (mapKind === 'glacier' ? .56 : .42) : 0;
    const frontFrost = wf?.kind === 'whiteout' ? frontIntensity * .55 : 0;
    if (view.gradePass.uniforms.uWet) view.gradePass.uniforms.uWet.value = view.settings.reduceMotion ? 0 : clamp(Math.max(mapKind === 'rain' ? .85 : mapKind === 'harbor' ? .25 : 0, lowWaterSpray * .75) + frontWet, 0, 1.2);
    if (view.gradePass.uniforms.uHeat) view.gradePass.uniforms.uHeat.value = view.settings.reduceMotion ? 0 : clamp((mapKind === 'volcano' ? .85 : mapKind === 'wildfire' ? .65 : 0) + frontHeat, 0, 1.2);
    const squallFrost = !view.menu && view.game?.whiteoutState?.phase === 'squall' ? .52 : 0;
    if (view.gradePass.uniforms.uFrost) view.gradePass.uniforms.uFrost.value = view.settings.reduceMotion ? 0 : clamp(baseFrost + frontFrost + squallFrost + (!view.menu ? (p?.icing ?? 0) * .95 : 0), 0, 1.15);
    if (view.gradePass.uniforms.uTexel) view.gradePass.uniforms.uTexel.value.set(1 / Math.max(1, view.width), 1 / Math.max(1, view.height));
    if (view.gradePass.uniforms.uAoStrength) view.gradePass.uniforms.uAoStrength.value = view.qualityLevel === 'high' ? .24 : .12;
    if (view.gradePass.uniforms.uGodRay && view.gradePass.uniforms.uSunScreen && view.gradePass.uniforms.uSunTint) {
      const baseRay = mapKind === 'canyon' || mapKind === 'citadel' ? .72 : mapKind === 'harbor' || mapKind === 'wildfire' || mapKind === 'glacier' ? .56 : mapKind === 'islands' || mapKind === 'snow' ? .42 : .28;
      const rayMod = wf?.kind === 'squall' || wf?.kind === 'whiteout' ? 1 - frontIntensity * .55 : wf?.kind === 'dust' ? 1 + frontIntensity * .25 : 1;
      view.gradePass.uniforms.uGodRay.value = view.settings.reduceMotion ? 0 : baseRay * rayMod;
      view.gradePass.uniforms.uSunTint.value.copy(view.sun.color);
    }
    if (view.gradePass.uniforms.uBiomeTint) {
      const biomeGrades = { harbor: '#d8e8f8', canal: '#cfe0f6', islands: '#d2e2f6', canyon: '#ffe2c8', snow: '#e2f0fa', citadel: '#ffe8d4', rain: '#cde0e4', wildfire: '#ffd4be', glacier: '#dcf4ff', volcano: '#f6cfc4' };
      view.gradePass.uniforms.uBiomeTint.value.set(biomeGrades[mapKind] || '#ffffff');
    }
    if (view.gradePass.uniforms.uBoostStreak) view.gradePass.uniforms.uBoostStreak.value = !view.settings.reduceMotion && p?.boosting ? 1 : 0;
    if (view.gradePass.uniforms.uVelocityBlur) {
      if (!view.settings.reduceMotion && p?.boosting) {
        const spd = Math.hypot(p.vx || 0, p.vz || 0);
        const bx = spd > .5 ? clamp(p.vx / spd, -.4, .4) * .008 : 0;
        const by = spd > .5 ? clamp(-p.vz / spd, -.4, .4) * .008 : .006;
        view.gradePass.uniforms.uVelocityBlur.value.set(bx, by);
      } else view.gradePass.uniforms.uVelocityBlur.value.set(0, 0);
    }
    if (view.gradePass.uniforms.uVisor) view.gradePass.uniforms.uVisor.value = !view.menu && view.visor ? 1 : 0;
    if (view.gradePass.uniforms.uEmpPulse) view.gradePass.uniforms.uEmpPulse.value = view.settings.reduceMotion ? 0 : clamp(view._empPulseTimer * 1.5, 0, 1);
  }
  void close;
}

export function updateViewSunScreen(view) {
  if (!view.gradePass?.uniforms?.uSunScreen) return;
  sunProj.copy(view._sunOffset).normalize();
  view.camera.getWorldDirection(camFwd);
  const facing = sunProj.dot(camFwd);
  if (facing > 0.02) {
    sunProj.multiplyScalar(360).add(view.camera.position).project(view.camera);
    const sx = sunProj.x * .5 + .5, sy = sunProj.y * .5 + .5;
    const edgeFade = clamp(1 - Math.max(Math.abs(sx - .5) - .55, Math.abs(sy - .5) - .55) * 1.8, 0, 1);
    view.gradePass.uniforms.uSunScreen.value.set(sx, sy, clamp((facing - .02) * 2.6, 0, 1) * edgeFade);
  } else {
    view.gradePass.uniforms.uSunScreen.value.set(.5, .78, 0);
  }
}

export function updateViewDynamicLighting(view, p, dt, time) {
  if (view.multiLightRig) {
    view.multiLightRig.beginFrame();
    const maxDyn = getRenderQuality(view.qualityTier ?? view.qualityLevel).multiLights ?? 0;
    if (maxDyn > 0 && !view.compatibility) {
      let remaining = maxDyn;
      if (view._transientLights?.length) {
        let write = 0;
        for (let i = 0; i < view._transientLights.length; i++) {
          const tl = view._transientLights[i];
          tl.life -= dt;
          if (tl.life <= 0) continue;
          view._transientLights[write++] = tl;
          if (remaining > 0) {
            const fade = clamp(tl.life / Math.max(.05, tl.maxLife), 0, 1);
            view.multiLightRig.addLight(tl.x, tl.y, tl.z, tl.color, tl.intensity * fade, tl.radius, 100 + tl.intensity * fade);
            remaining--;
          }
        }
        view._transientLights.length = write;
      }
      if (!view.menu && view.game) {
        if (view.searchlightSpot?.visible && remaining > 0) {
          view.multiLightRig.addLight(view.searchlightSpot.position.x, view.searchlightSpot.position.y + 1.4, view.searchlightSpot.position.z, '#b8eeff', 3.8, 24, 75);
          remaining--;
        }
        if (view.mission?.mapKind === 'volcano' && remaining > 0) {
          const flick = view.settings.reduceMotion ? 1 : .85 + .15 * Math.sin(time * 11);
          view.multiLightRig.addLight(0, 6.5, 0, '#ff5822', 9.5 * flick, 52, 70);
          remaining--;
        }
        for (const h of view.game.mapHazards ?? []) {
          if (remaining <= 0) break;
          if (h.kind === 'fire' && h.phase === 'active') {
            const flick = view.settings.reduceMotion ? 1 : .8 + .2 * Math.sin(time * 9.5 + h.x);
            view.multiLightRig.addLight(h.x, (h.y ?? 2) + 4.5, h.z, '#ff7636', 7.8 * flick, (h.r || 12) * 2.4, 65);
            remaining--;
          }
        }
        const bossRef = view.game.boss;
        if (bossRef && !bossRef.dead && remaining > 0) {
          view.multiLightRig.addLight(bossRef.x, (bossRef.y ?? 18) + 1.5, bossRef.z, '#ff7a48', 6.2, 34, 60);
          remaining--;
        }
        for (const r of view.game.rescues ?? []) {
          if (remaining <= 0) break;
          if (r.status === 'waiting') {
            const locked = view.game.isRescueLocked?.(r);
            view.multiLightRig.addLight(r.x, (r.y ?? 2) + 3.2, r.z, locked ? '#ffb86c' : '#74ffd0', 4.6, 22, 45);
            remaining--;
          }
        }
        for (const d of view.game.destructibles ?? []) {
          if (remaining <= 0) break;
          if (d.dead) continue;
          const dc = d.kind === 'cryo' ? '#96f7ff' : d.kind === 'capacitor' ? '#75f0ff' : d.kind === 'radar' ? '#ff72dc' : '#ff9d54';
          view.multiLightRig.addLight(d.x, (d.y ?? 2) + 3, d.z, dc, 3.8, 20, 35);
          remaining--;
        }
        const base = view.mission?.base;
        if (base && remaining > 0) {
          const pal = BIOME_LIGHT_PALETTES[view.mission.mapKind] || BIOME_LIGHT_PALETTES.harbor;
          view.multiLightRig.addLight(base.x, (base.y ?? 2) + 5, base.z, pal[0], 5.2, 28, 30);
          remaining--;
        }
      }
    }
    view.multiLightRig.commit();
  }
  if (view.biomeLights?.length) {
    const activeHigh = !view.compatibility && view.qualityLevel === 'high';
    if (activeHigh && !view.menu && p && view._biomeSlots) {
      const slots = view._biomeSlots;
      for (let i = 0; i < slots.length; i++) { slots[i].dist = Infinity; slots[i].intensity = 0; }
      const offer = (ox, oy, oz, col, intensity, flicker = false) => {
        const d = Math.hypot(ox - p.x, oz - p.z);
        if (d > 95) return;
        let worst = 0;
        for (let i = 1; i < slots.length; i++) if (slots[i].dist > slots[worst].dist) worst = i;
        if (d < slots[worst].dist) {
          const s = slots[worst]; s.x = ox; s.y = oy; s.z = oz; s.dist = d; s.color = col; s.intensity = intensity; s.flicker = flicker;
        }
      };
      for (const h of view.game?.mapHazards ?? []) {
        if (h.kind === 'fire' && h.phase === 'active') offer(h.x, (h.y ?? 2) + 6, h.z, '#ff7a38', 8.2, true);
      }
      if (view.mission?.mapKind === 'volcano') offer(0, 8, 0, '#ff5a28', 9.2, true);
      const bossRef = view.game?.boss;
      if (bossRef && !bossRef.dead) offer(bossRef.x, (bossRef.y ?? 18) + 2, bossRef.z, '#ff784c', 7.4, false);
      for (const r of view.game?.rescues ?? []) {
        if (r.status === 'waiting') offer(r.x, (r.y ?? 2) + 5.5, r.z, view.game.isRescueLocked?.(r) ? '#ffb86c' : '#72ffc2', 5.4, false);
      }
      for (const d of view.game?.destructibles ?? []) {
        if (d.dead) continue;
        const dc = d.kind === 'cryo' ? '#96f7ff' : d.kind === 'capacitor' ? '#75f0ff' : d.kind === 'radar' ? '#ff72dc' : '#ff9d54';
        offer(d.x, (d.y ?? 2) + 5, d.z, dc, 4.8, false);
      }
      const base = view.mission?.base;
      if (base) offer(base.x, (base.y ?? 2) + 6, base.z, (BIOME_LIGHT_PALETTES[view.mission.mapKind] || BIOME_LIGHT_PALETTES.harbor)[0], 6.2, false);
      for (let i = 0; i < view.biomeLights.length; i++) {
        const target = slots[i], slot = view.biomeLights[i];
        if (target.intensity > 0) {
          slot.light.position.set(target.x, target.y, target.z);
          slot.light.color.set(target.color);
          slot.baseIntensity = target.intensity;
          slot.flicker = target.flicker;
        }
        const mod = view.settings.reduceMotion ? 1 : (slot.flicker ? (.78 + .22 * Math.sin(time * 9.5 + slot.phase) * Math.cos(time * 5.1 + slot.phase)) : (.86 + .14 * Math.sin(time * 1.8 + slot.phase)));
        slot.light.intensity = (target.intensity > 0 ? slot.baseIntensity : slot.baseIntensity * .35) * mod;
      }
    } else {
      for (const slot of view.biomeLights) {
        if (activeHigh) {
          const mod = view.settings.reduceMotion ? 1 : (slot.flicker ? (.78 + .22 * Math.sin(time * 9.5 + slot.phase) * Math.cos(time * 5.1 + slot.phase)) : (.86 + .14 * Math.sin(time * 1.8 + slot.phase)));
          slot.light.intensity = slot.baseIntensity * mod;
        } else slot.light.intensity = 0;
      }
    }
  }
}

export function prepareViewGraphicsRecovery(view) {
  if (view.disposed || !view.renderer.getContext?.()?.isContextLost?.()) return false;
  if (view.graphicsSuspended) return true;
  disposeSharedKtx2Loader(view.renderer);
  view.csmRig?.setEnabled(false); view.csmRig?.releaseShadowMaps();
  view.waterReflection?.dispose(); view.waterReflection = null;
  const geometries = new Set(), materials = new Set(), textures = new Set();
  view.scene.traverse(o => {
    if (o.isInstancedMesh) o.dispose();
    if (o.geometry) geometries.add(o.geometry);
    for (const m of Array.isArray(o.material) ? o.material : o.material ? [o.material] : []) {
      materials.add(m);
      for (const value of Object.values(m)) if (value?.isTexture) textures.add(value);
      for (const uniform of Object.values(m.uniforms || {})) if (uniform?.value?.isTexture) textures.add(uniform.value);
    }
  });
  view.assets?.templates.forEach(template => { template.traverse(node => { if (node.geometry) geometries.add(node.geometry); }); });
  view.assets?.lodTemplates?.forEach(template => { template.traverse(node => { if (node.geometry) geometries.add(node.geometry); }); });
  geometries.forEach(g => g.dispose()); textures.forEach(t => t.dispose()); materials.forEach(m => m.dispose());
  view.restoreWithBloom ||= usesBloom(view);
  disposePostProcessing(view);
  view.hdrProbe?.dispose(); view.hdrProbe = null;
  view.envRT?.dispose(); view.envRT = null; view.envKind = null; view.envMap = null;
  if (view.scene.environment) view.scene.environment = null;
  view.pmremGenerator?.dispose(); view.pmremGenerator = null;
  view.sun.shadow.map?.dispose(); view.sun.shadow.map = null;
  view.sun.shadow.mapPass?.dispose(); view.sun.shadow.mapPass = null;
  view.renderer.renderLists?.dispose();
  view.graphicsSuspended = true;
  return true;
}

export function restoreViewGraphics(view) {
  const gl = view.renderer.getContext?.();
  if (view.disposed || !gl || gl.isContextLost()) return false;
  view.graphicsSuspended = false;
  view.renderer.resetState();
  const supportedExts = new Set(gl.getSupportedExtensions?.() || []);
  for (const extName of ['EXT_color_buffer_float', 'EXT_color_buffer_half_float', 'EXT_texture_compression_bptc', 'EXT_texture_compression_rgtc', 'WEBGL_compressed_texture_s3tc', 'WEBGL_compressed_texture_s3tc_srgb', 'WEBGL_compressed_texture_astc', 'WEBGL_compressed_texture_etc']) {
    if (supportedExts.has(extName)) view.renderer.extensions?.get?.(extName);
  }
  view.initEnvironment?.();
  view.initPostProcessing?.();
  if (view.mission?.mapKind) {
    view.sun.target?.position?.set(0, 0, 0);
    applyMissionLighting(view, view.mission.mapKind);
    view._sunOffset?.copy(view.sun.position);
  }
  view.setQuality(view.qualityTier ?? view.qualityLevel);
  const composed = usesBloom(view);
  if (view.restoreWithBloom && !composed) return false;
  const info = view.renderer.info, stats = info.render;
  const previousFrame = stats.frame;
  const previousCalls = info.autoReset === false ? stats.calls : 0;
  const afterScene = view.scene.onAfterRender;
  let sceneFrame = 0;
  if (composed) {
    view.scene.onAfterRender = function (...args) {
      if (stats.calls > previousCalls) sceneFrame = stats.frame;
      afterScene.apply(this, args);
    };
  }
  try {
    drawFlightFrame(view);
  } finally {
    if (composed) view.scene.onAfterRender = afterScene;
  }
  const error = gl.getError();
  if (error !== gl.NO_ERROR) throw new Error(`First restored draw reported WebGL error 0x${error.toString(16)}`);
  const drawn = !gl.isContextLost() && stats.frame > previousFrame && stats.calls > previousCalls &&
    (!composed || (sceneFrame > previousFrame && stats.frame > sceneFrame));
  if (drawn) view.restoreWithBloom = false;
  return drawn;
}

export function disposeViewResources(view) {
  if (view.disposed) return;
  view.disposed = true;
  globalThis.window?.removeEventListener?.('resize', view.onResize);
  view.clearMissionModels();
  view.disposeCrashWrecks?.();
  view.vfx?.dispose(); view.vfx = null;
  if (view.carriedSlingPod) { view.carriedSlingPod.userData?.dispose?.(); view.carriedSlingPod = null; }
  if (view.searchlightCone) { view.searchlightCone.geometry.dispose(); view.searchlightCone.material.dispose(); view.searchlightCone.removeFromParent(); view.searchlightCone = null; }
  if (view.rotorBlurDisc) { view.rotorBlurDisc.geometry.dispose(); view.rotorBlurDisc.material.dispose(); view.rotorBlurDisc.removeFromParent(); view.rotorBlurDisc = null; }
  if (view.searchlightSpot) { view.searchlightSpot.geometry.dispose(); view.searchlightSpot.material.dispose(); view.searchlightSpot.removeFromParent(); view.searchlightSpot = null; }
  if (view.winchBasket) { disposeModel(view.winchBasket); view.winchBasket = null; }
  if (view.winchCable) { view.winchCable.dispose(); view.winchCable = null; }
  if (view.upgradeRig) { view.upgradeRig.userData.dispose(); view.upgradeRig = null; }
  for (const sl of view.enemySearchlights ?? []) sl.userData.dispose();
  view.enemySearchlights = [];
  if (view.samLaser) { view.samLaser.geometry.dispose(); view.samLaser.material.dispose(); view.samLaser.removeFromParent(); view.samLaser = null; }
  if (view.hazardGlowLight) { view.hazardGlowLight.removeFromParent(); view.hazardGlowLight.dispose?.(); view.hazardGlowLight = null; }
  for (const slot of view.biomeLights ?? []) { slot.light.removeFromParent(); slot.light.dispose?.(); }
  view.biomeLights = [];
  view.multiLightRig?.dispose(); view.multiLightRig = null;
  view.backdropAssets?.dispose(); view.backdropAssets = null;
  view.hdrProbe?.dispose(); view.hdrProbe = null;
  view.csmRig?.dispose(); view.csmRig = null;
  disposePostProcessing(view);
  view.envRT?.dispose(); view.envRT = null;
  view.pmremGenerator?.dispose(); view.pmremGenerator = null;
  view.skyTexture?.dispose(); view.skyTexture = null;
  view.world?.dispose(); view.world = null;
  disposeModel(view.flightEffects); view.flightEffects = null;
  disposeModel(view.helicopter);
  view.assets?.dispose();
  if (view.scene) { disposeModel(view.scene); view.scene.clear(); }
  if (view.renderer) {
    disposeSharedKtx2Loader(view.renderer);
    if (getRegisteredAtlasRenderer() === view.renderer) registerAtlasRenderer(null);
    view.renderer.dispose?.();
  }
  if (view.labelLayer) view.labelLayer.innerHTML = '';
}
