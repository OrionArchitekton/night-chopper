import * as THREE from 'three';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { setReflectionLight } from './flight-glazing.js';
import { createMissionSkyMaterial, createMissionSkyUniforms, setMissionSkyUniforms } from './mission-sky.js';
import { HEIGHT_FOG_MODEL } from './mission-height-fog.js';
import { applyTacticalDioramaLighting, uGridBlackout } from './tactical-diorama-lighting.js';

const HDR_PROBE_URLS = {
  harbor: new URL('./textures/skies/harbor-ibl.hdr', import.meta.url).href,
  canal: new URL('./textures/skies/canal-ibl.hdr', import.meta.url).href,
  islands: new URL('./textures/skies/islands-ibl.hdr', import.meta.url).href,
  canyon: new URL('./textures/skies/canyon-ibl.hdr', import.meta.url).href,
  snow: new URL('./textures/skies/snow-ibl.hdr', import.meta.url).href,
  citadel: new URL('./textures/skies/citadel-ibl.hdr', import.meta.url).href,
  rain: new URL('./textures/skies/rain-ibl.hdr', import.meta.url).href,
  wildfire: new URL('./textures/skies/wildfire-ibl.hdr', import.meta.url).href,
  glacier: new URL('./textures/skies/glacier-ibl.hdr', import.meta.url).href,
  volcano: new URL('./textures/skies/volcano-ibl.hdr', import.meta.url).href,
};

export class MissionHdrProbe {
  constructor({ loader, maxAnisotropy = 1, onReady = () => {} } = {}) {
    this._customLoader = Boolean(loader);
    this.loader = loader ?? null;
    this.maxAnisotropy = maxAnisotropy;
    this.onReady = onReady;
    this.generation = 0;
    this.status = 'idle';
    this.kind = null;
    this.currentRT = null;
    this.pending = null;
    this.disposed = false;
    this.released = new WeakSet();
    this.ready = Promise.resolve(false);
    this._pmrem = null;
  }

  release(resource) {
    if (resource && !this.released.has(resource)) {
      this.released.add(resource);
      resource.dispose?.();
    }
  }

  snapshot() {
    return {
      kind: this.kind,
      status: this.status,
      generation: this.generation,
      residentCount: this.currentRT ? 1 : 0,
      pendingCount: this.pending ? 1 : 0,
      url: this.kind ? (HDR_PROBE_URLS[this.kind] ?? HDR_PROBE_URLS.harbor) : null,
    };
  }

  cancelPending() {
    if (!this.pending) return;
    const request = this.pending;
    this.pending = null;
    this.release(request.texture);
    request.resolve(false);
  }

  load(mapKind = 'harbor', pmremGenerator, { quality = 'high' } = {}) {
    if (this.disposed) return Promise.resolve(false);
    if (quality !== 'high') {
      this.generation++;
      this.cancelPending();
      if (this.currentRT) {
        this.release(this.currentRT);
        this.currentRT = null;
      }
      this.status = 'fallback';
      return Promise.resolve(false);
    }
    if (!this._customLoader && (typeof fetch === 'undefined' || typeof Image === 'undefined')) {
      return Promise.resolve(false);
    }
    if (typeof pmremGenerator?.fromEquirectangular !== 'function') {
      return Promise.resolve(false);
    }
    const kind = Object.hasOwn(HDR_PROBE_URLS, mapKind) ? mapKind : 'harbor';
    const url = HDR_PROBE_URLS[kind];
    if (this.kind === kind && this._pmrem === pmremGenerator && (this.status === 'loading' || (this.status === 'ready' && this.currentRT))) {
      return this.ready;
    }
    this.generation++;
    this.cancelPending();
    if (this.currentRT && this.kind !== kind) {
      this.release(this.currentRT);
      this.currentRT = null;
    }
    this.kind = kind;
    this._pmrem = pmremGenerator;
    this.status = 'loading';
    const generation = this.generation;
    let resolveReady;
    this.ready = new Promise(resolve => { resolveReady = resolve; });
    const request = { generation, kind, texture: null, resolve: resolveReady };
    this.pending = request;

    const cleanupFailed = () => {
      this.release(request.texture);
      if (!this.disposed && generation === this.generation) {
        this.pending = null;
        this.status = 'fallback';
      }
      resolveReady(false);
    };

    const handleLoaded = hdrTex => {
      if (!hdrTex || this.disposed || generation !== this.generation) {
        this.release(hdrTex);
        this.release(request.texture);
        resolveReady(false);
        return;
      }
      let nextRT = null;
      try {
        if (hdrTex.mapping !== THREE.EquirectangularReflectionMapping) {
          hdrTex.mapping = THREE.EquirectangularReflectionMapping;
        }
        nextRT = pmremGenerator.fromEquirectangular(hdrTex);
      } catch {
        nextRT = null;
      } finally {
        this.release(hdrTex);
        this.release(request.texture);
      }
      if (!nextRT || this.disposed || generation !== this.generation) {
        this.release(nextRT);
        if (!this.disposed && generation === this.generation) {
          this.pending = null;
          this.status = 'fallback';
        }
        resolveReady(false);
        return;
      }
      this.release(this.currentRT);
      this.currentRT = nextRT;
      this.pending = null;
      this.status = 'ready';
      this.onReady(nextRT, this.snapshot());
      resolveReady(true);
    };

    try {
      const activeLoader = this.loader ?? (this.loader = new HDRLoader());
      if (typeof activeLoader === 'function') {
        Promise.resolve(activeLoader(url)).then(handleLoaded, cleanupFailed);
      } else if (typeof activeLoader.load === 'function') {
        request.texture = activeLoader.load(url, handleLoaded, undefined, cleanupFailed);
      } else if (typeof activeLoader.loadAsync === 'function') {
        Promise.resolve(activeLoader.loadAsync(url)).then(handleLoaded, cleanupFailed);
      } else {
        cleanupFailed();
      }
    } catch {
      cleanupFailed();
    }
    return this.ready;
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.generation++;
    this.cancelPending();
    this.release(this.currentRT);
    this.currentRT = null;
    this.kind = null;
    this._pmrem = null;
    this.status = 'disposed';
  }
}

// Colors are authored in display sRGB. Fog and the bottom of the sky share a
// color so distant geometry can dissolve into the horizon on either renderer.
// Key positions are in world space, looking back towards the centre of the map.
// These are scene-referred artistic values, not physical light measurements.
// The key supplies shape; the broad sky and restrained ground/opposite fill
// retain readable shadow faces without lighting every edge like a studio rig.
export const MISSION_LIGHTING_VERSION = 'foreground-world-lighting-v1';
const profiles = {
  // Deep coastal night indigo with warm amber harbor glow so beacons, searchlights, and liveries pop.
  harbor: {
    sky: '#0a182d', haze: '#243c54', density: .0050, glow: '#f0b878', glowStrength: .34,
    key: '#dce9f8', keyPower: 2.05, from: [96, 54, -57], exposure: .96,
    overhead: '#7294ba', bounce: '#26313d', ambient: .44, rim: '#9ec4e6', rimPower: .16, env: .56,
    stars: .28, cloudCover: .48, cloudLight: '#4e6f8c', cloudShade: '#13263d',
    sunRadiance: 6.5, groundRadiance: .18, cloudOpacity: .86
  },
  // Rich neon-district midnight with cool indigo shadow depth and crisp specular reflections.
  canal: {
    sky: '#071128', haze: '#1c314e', density: .0054, glow: '#5ea6cc', glowStrength: .42,
    key: '#c9def5', keyPower: 2.10, from: [67, 62, -81], exposure: .96,
    overhead: '#6984ab', bounce: '#202b3d', ambient: .42, rim: '#8bb8db', rimPower: .18, env: .52,
    stars: .45, cloudCover: .48, cloudLight: '#446082', cloudShade: '#0d1d36',
    sunRadiance: .85, groundRadiance: .16, cloudOpacity: .86
  },
  // Moonlit offshore midnight; crisp moonlight catches aircraft silhouettes above dark ocean swells.
  islands: {
    sky: '#050c1d', haze: '#192b45', density: .0050, glow: '#4f5d80', glowStrength: .30,
    key: '#d8e7fa', keyPower: 2.35, from: [-86, 68, 37], exposure: .98,
    overhead: '#6682a8', bounce: '#1e2a38', ambient: .40, rim: '#a8c2d8', rimPower: .18, env: .50,
    stars: .60, cloudCover: .38, cloudLight: '#455c7a', cloudShade: '#0b162b',
    sunRadiance: .70, groundRadiance: .15, cloudOpacity: .86
  },
  // Copper-hour desert dusk: warm raking amber key across sandstone cliffs against deep slate twilight.
  canyon: {
    sky: '#2c4c6e', haze: '#7e6c68', density: .0042, glow: '#f5b06e', glowStrength: .58,
    key: '#ffcf96', keyPower: 3.15, from: [-95, 57, -30], exposure: .98,
    overhead: '#8ea8c2', bounce: '#523d33', ambient: .46, rim: '#b4c6d4', rimPower: .14, env: .60,
    stars: .04, cloudCover: .30, cloudLight: '#d8b798', cloudShade: '#4a5f78',
    sunRadiance: 22, groundRadiance: .24, cloudOpacity: .72
  },
  // Sapphire pre-dawn alpine squall: high directional key/fill relief so snow never washes to flat grey.
  snow: {
    sky: '#10203a', haze: '#395570', density: .0044, glow: '#d8a69e', glowStrength: .38,
    key: '#dceeff', keyPower: 2.45, from: [-78, 51, -80], exposure: .94,
    overhead: '#7596b5', bounce: '#2f4559', ambient: .42, rim: '#9ebad0', rimPower: .12, env: .54,
    stars: .24, cloudCover: .60, cloudLight: '#8ea6bc', cloudShade: '#20354f',
    sunRadiance: 2.0, groundRadiance: .28, cloudOpacity: .88
  },
  // Rose-gold dawn fortress: warm low sunrise raking coursed limestone against cool violet shadows.
  citadel: {
    sky: '#2b3d61', haze: '#7c6f78', density: .0045, glow: '#f7b279', glowStrength: .58,
    key: '#ffd29d', keyPower: 2.95, from: [98, 56, -46], exposure: .96,
    overhead: '#8fa0b8', bounce: '#473c3c', ambient: .46, rim: '#adb9cc', rimPower: .14,
    stars: .06, bloom: .28, env: .58, cloudCover: .42, cloudLight: '#cca694', cloudShade: '#3d4c69',
    sunRadiance: 16, groundRadiance: .21, cloudOpacity: .80
  },
  // Moody slate storm squall seamlessly bridging horizon mist into layered rain clouds (zero black seam).
  rain: {
    sky: '#142330', haze: '#354b59', density: .0072, glow: '#6e8c99', glowStrength: .32,
    key: '#c4d8e3', keyPower: 1.48, from: [-62, 84, -62], exposure: .96,
    overhead: '#7b99ad', bounce: '#2d3f4a', ambient: .58, rim: '#8aa7ba', rimPower: .11,
    stars: 0, bloom: .28, env: .52, cloudCover: .84, cloudLight: '#6e8694', cloudShade: '#1c2f3d',
    sunRadiance: 1.2, groundRadiance: .18, cloudOpacity: .96
  },
  // Ember-lit wildfire dusk: dramatic smoky amber glow from active firelines against deep charcoal dusk.
  wildfire: {
    sky: '#2c1d27', haze: '#6e4538', density: .0062, glow: '#ff8b47', glowStrength: .72,
    key: '#ffb982', keyPower: 2.45, from: [-91, 51, -62], exposure: .96,
    overhead: '#8d7d87', bounce: '#6e3420', ambient: .48, rim: '#c49d88', rimPower: .14,
    stars: 0, bloom: .36, env: .56, cloudCover: .64, cloudLight: '#bd7c5d', cloudShade: '#362733',
    sunRadiance: 4.0, groundRadiance: .18, cloudOpacity: .92
  },
  // Polar twilight with subtle aurora horizon tint and crisp directional glacial ice sculpture.
  glacier: {
    sky: '#163452', haze: '#4a7087', density: .0042, glow: '#88e8cf', glowStrength: .40,
    key: '#e4f3fc', keyPower: 2.45, from: [69, 91, -49], exposure: .92,
    overhead: '#7ca3bd', bounce: '#375469', ambient: .44, rim: '#9fd0db', rimPower: .12,
    stars: .16, bloom: .24, env: .58, cloudCover: .44, cloudLight: '#b3d2dc', cloudShade: '#31536b',
    sunRadiance: 8.5, groundRadiance: .32, cloudOpacity: .78
  },
  // Volcanic caldera finale: deep basalt twilight underlit by molten magma glow.
  volcano: {
    sky: '#1d182e', haze: '#5c3c3e', density: .0058, glow: '#ff7842', glowStrength: .70,
    key: '#ffb894', keyPower: 2.35, from: [85, 52, -70], exposure: .96,
    overhead: '#8e849e', bounce: '#7a2f1d', ambient: .46, rim: '#c4968c', rimPower: .16,
    stars: .08, bloom: .38, env: .56, cloudCover: .68, cloudLight: '#b5776b', cloudShade: '#2d263d',
    sunRadiance: 3.2, groundRadiance: .18, cloudOpacity: .92
  }
};

const studio = {
  overhead: '#e4f0ff', bounce: '#c5a991', ambient: 1.12, haze: '#506475',
  key: '#ffecd1', keyPower: 2.5, from: [-3, 6, -4], exposure: 1.1,
  rim: '#b1defc', rimPower: 2.3, fillFrom: [4, 2, 4], env: .52
};

export function buildBiomeEnvironment(pmremGenerator, mapKind = 'harbor', photoTexture = null) {
  const p = profiles[mapKind] ?? profiles.harbor;
  const envScene = new THREE.Scene();
  const uniforms = createMissionSkyUniforms({ photoTexture });
  setMissionSkyUniforms(uniforms, p, mapKind);
  const geometry = new THREE.SphereGeometry(28, 24, 14);
  const material = createMissionSkyMaterial({ environment: true, uniforms });
  envScene.add(new THREE.Mesh(geometry, material));
  // The cube-UV target owns the result; the temporary source has no lifetime
  // past this call, including a failed allocation during graphics recovery.
  try {
    return pmremGenerator.fromScene(envScene, .022);
  } finally {
    geometry.dispose();
    material.dispose();
  }
}

// Models in the inspector use the same key, fill, exposure and canopy uniforms as flight.
export function applyObjectLighting(view, kind) {
  const p = kind === 'studio' ? studio : profiles[kind] ?? profiles.harbor;
  const { scene, renderer, hemisphere, sun, fill } = view;
  if (view.assets?.reflection) setReflectionLight(view.assets.reflection, p);
  renderer.toneMappingExposure = p.exposure;
  scene.environmentIntensity = p.env ?? (p.stars > .2 ? .48 : .62);
  hemisphere.color.set(p.overhead);
  hemisphere.groundColor.set(p.bounce);
  hemisphere.intensity = p.ambient;
  sun.color.set(p.key);
  sun.intensity = p.keyPower;
  sun.position.set(...p.from);
  fill.color.set(p.rim);
  fill.intensity = p.rimPower;
  // Fill the side away from the key on tiers that have no cast shadows too.
  if (p.fillFrom) fill.position.set(...p.fillFrom);
  else fill.position.set(-p.from[0], 38, -p.from[2]);
  if (kind !== 'studio' && sun.shadow) {
    // Retain the established offset for this broad shadow volume. Tighter
    // values produced visible self-shadow striping on quays, rock and paint
    // in native review; local contact depth belongs in the surface treatment.
    sun.shadow.bias = -.0006;
    sun.shadow.normalBias = .12;
  }

  return p;
}

export function applyMissionLighting(view, mapKind) {
  const p = applyObjectLighting(view, mapKind);
  const { scene, sun, skyMaterial, moon, stars } = view;
  view.updateBiomeEnvironment?.(mapKind);
  scene.fog.color.set(p.haze);
  scene.fog.density = p.density;
  scene.background.set(p.haze);
  // The Canvas renderer paints its own two-stop sky and water gradients.
  scene.userData.backgroundPalette = {
    skyTop: p.sky, skyBottom: p.haze,
    waterTop: mapKind === 'rain' ? '#153342' : '#102b40',
    waterBottom: mapKind === 'rain' ? '#234a53' : '#163b4b'
  };

  if (view.bloomPass) {
    view.bloomPass.strength = p.bloom ?? (p.stars > .2 ? .31 : .25);
    view.bloomPass.threshold = p.stars > .2 ? 1.05 : 1.12;
  }
  const u = skyMaterial.uniforms;
  setMissionSkyUniforms(u, p, mapKind);
  moon.position.copy(sun.position).normalize().multiplyScalar(345);
  moon.material.color.set(p.key);
  stars.material.opacity = p.stars;

  const waterUniforms = view.world?.group?.getObjectByName('Animated open water')?.material?.uniforms;
  if (waterUniforms?.uSunDir) {
    waterUniforms.uSunDir.value.copy(sun.position).normalize();
    // This shader's analytic glint has no automatic light-uniform plumbing.
    // Respect the same key energy/cloud cover instead of giving a storm or
    // moonlit canal the original unit-strength daylight sparkle.
    view.waterKeyStrength = Math.min(1, p.keyPower / 3) * (1 - .6 * (p.cloudCover ?? .45));
    waterUniforms.uSunColor.value.set(p.key).multiplyScalar(view.waterKeyStrength);
    waterUniforms.uSkyColor.value.set(p.sky);
    waterUniforms.uHorizonColor.value.set(p.haze);
  }
  if (view.baseLighting) {
    view.baseLighting.sunIntensity = sun.intensity;
    view.baseLighting.sunColor.copy(sun.color);
    view.baseLighting.glowStrength = u.strength.value;
    view.baseLighting.fogDensity = scene.fog.density;
    view.baseLighting.cloudCover = u.cloudCover.value;
    view.lightningFlash = 0;
  }
  applyTacticalDioramaLighting(view, view.mission ?? { mapKind }, {
    blackoutLevel: view.gridBlackout ?? view.game?.blackoutLevel ?? view.game?.gridBlackout ?? uGridBlackout.value,
    syncFillLight: false
  });
}

// Read actual rig state only when making a review receipt. This does not probe
// the GPU, allocate a texture, or modify the scene during a render/recovery.
export function snapshotMissionLighting(view) {
  const kind = view.mission?.mapKind ?? 'harbor';
  const shadow = view.sun?.shadow;
  const camera = shadow?.camera;
  const uniforms = view.skyMaterial?.uniforms;
  const water = view.world?.group?.getObjectByName('Animated open water')?.material?.uniforms;
  const color = value => value?.getHexString ? '#' + value.getHexString() : null;
  const light = value => value ? { color: color(value.color), intensity: value.intensity, position: value.position.toArray() } : null;
  return {
    version: MISSION_LIGHTING_VERSION, mapKind: kind,
    calibration: 'Authored scene radiance; LDR backdrop pixels are not a measured light source',
    exposure: view.renderer?.toneMappingExposure,
    environment: { kind: view.envKind ?? null, ready: Boolean(view.envMap), intensity: view.scene?.environmentIntensity,
      source: view.hdrProbe?.currentRT && view.hdrProbe?.kind === kind && view.hdrProbe?.status === 'ready'
        ? 'HDR IBL radiance probe'
        : (kind === 'harbor' && view.skyTexture ? 'existing LDR-assisted Harbor probe' : 'analytic mission radiance') },
    key: light(view.sun), fill: light(view.fill),
    hemisphere: view.hemisphere ? { sky: color(view.hemisphere.color), ground: color(view.hemisphere.groundColor), intensity: view.hemisphere.intensity } : null,
    fog: { model: HEIGHT_FOG_MODEL, color: color(view.scene?.fog?.color), density: view.scene?.fog?.density },
    shadow: shadow ? { enabled: Boolean(view.renderer?.shadowMap?.enabled), bias: shadow.bias, normalBias: shadow.normalBias,
      mapWidth: shadow.mapSize.x, mapHeight: shadow.mapSize.y,
      volume: camera ? { left: camera.left, right: camera.right, top: camera.top, bottom: camera.bottom, near: camera.near, far: camera.far } : null } : null,
    radiance: { sun: uniforms?.sunRadiance?.value ?? null, ground: uniforms?.groundRadiance?.value ?? null,
      cloudOpacity: uniforms?.cloudOpacity?.value ?? null, cloudCover: uniforms?.cloudCover?.value ?? null },
    water: water ? { key: color(water.uSunColor?.value), keyStrength: view.waterKeyStrength ?? null, direction: water.uSunDir?.value?.toArray() ?? null,
      sky: color(water.uSkyColor?.value), horizon: color(water.uHorizonColor?.value) } : null
  };
}
