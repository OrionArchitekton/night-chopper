import * as THREE from 'three';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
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
      const activeLoader = this.loader ?? (this.loader = new RGBELoader());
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
  // The quay has amber work lights, with blue water and steel on its shadow side.
  harbor: {
    sky: '#10243b', haze: '#526c80', density: .0054, glow: '#c7b59a', glowStrength: .20,
    key: '#ece9e0', keyPower: 1.82, from: [96, 54, -57], exposure: .98,
    overhead: '#b5c5d4', bounce: '#3c4349', ambient: .64, rim: '#b3c2cf', rimPower: .12, env: .86,
    stars: .05, cloudCover: .52, cloudLight: '#8199ad', cloudShade: '#253d55',
    sunRadiance: 8, groundRadiance: .20, cloudOpacity: .88
  },
  canal: {
    sky: '#101b38', haze: '#465e80', density: .0058, glow: '#677490', glowStrength: .36,
    key: '#d3ddeb', keyPower: 1.88, from: [67, 62, -81], exposure: .98,
    overhead: '#a4b4cb', bounce: '#343d50', ambient: .69, rim: '#a0b5cc', rimPower: .18, env: .68,
    stars: .34, cloudCover: .52, cloudLight: '#697e98', cloudShade: '#182b48',
    sunRadiance: .85, groundRadiance: .18, cloudOpacity: .88
  },
  // Broad cool light catches the top of the aircraft. Low ambient leaves the
  // roofs dark enough for the stock beacons and warm station windows to carry.
  islands: {
    sky: '#081225', haze: '#30435e', density: .0054, glow: '#4c526d', glowStrength: .26,
    key: '#d4e1f1', keyPower: 2.20, from: [-86, 68, 37], exposure: 1.00,
    overhead: '#9baeca', bounce: '#343e4a', ambient: .66, rim: '#c4ccd4', rimPower: .18, env: .72,
    stars: .48, cloudCover: .40, cloudLight: '#697a93', cloudShade: '#122039',
    sunRadiance: .70, groundRadiance: .16, cloudOpacity: .88
  },
  // Rake the sandstone across and from behind. Front faces on the near wall
  // stay in cool skylight while the far crest takes on the dusty blue haze.
  canyon: {
    sky: '#5189a2', haze: '#a6bdc6', density: .0048, glow: '#ebcb9d', glowStrength: .44,
    key: '#fff0d9', keyPower: 3.15, from: [-95, 57, -30], exposure: 1.00,
    overhead: '#c6d1dc', bounce: '#6f655b', ambient: .69, rim: '#bdcbd4', rimPower: .12, env: .76,
    stars: 0, cloudCover: .31, cloudLight: '#dfd7c6', cloudShade: '#66849b',
    sunRadiance: 24, groundRadiance: .25, cloudOpacity: .72
  },
  snow: {
    sky: '#273b56', haze: '#90a4b2', density: .0066, glow: '#baabb1', glowStrength: .33,
    key: '#e0e9f0', keyPower: 1.78, from: [-78, 51, -80], exposure: .98,
    overhead: '#c4d2dc', bounce: '#8695a3', ambient: .91, rim: '#b6c6d2', rimPower: .10, env: .74,
    stars: .06, cloudCover: .71, cloudLight: '#bec9d2', cloudShade: '#465d78',
    sunRadiance: 2, groundRadiance: .35, cloudOpacity: .94
  },
  // A low east key splits the gate faces and reaches across the convoy street.
  // Keep the fill and exposure down so pale stone leaves room for the tracer.
  citadel: {
    sky: '#566986', haze: '#a5a5a3', density: .0055, glow: '#efbd8f', glowStrength: .48,
    key: '#ffe1bd', keyPower: 2.85, from: [98, 56, -46], exposure: .98,
    overhead: '#bdc6d0', bounce: '#665c59', ambient: .65, rim: '#b5becb', rimPower: .12,
    stars: .025, bloom: .25, env: .72, cloudCover: .44, cloudLight: '#d2b9a7', cloudShade: '#596780',
    sunRadiance: 18, groundRadiance: .21, cloudOpacity: .82
  },
  rain: {
    sky: '#283c4a', haze: '#657a86', density: .0083, glow: '#88999b', glowStrength: .30,
    key: '#d8e2e6', keyPower: 1.32, from: [-62, 84, -62], exposure: 1.00,
    overhead: '#bbcbd4', bounce: '#4d606a', ambient: 1.00, rim: '#a7bbc8', rimPower: .10,
    stars: 0, bloom: .24, env: .72, cloudCover: .85, cloudLight: '#9baeb5', cloudShade: '#314a5c',
    sunRadiance: 1.2, groundRadiance: .20, cloudOpacity: .97
  },
  wildfire: {
    sky: '#453945', haze: '#91786c', density: .0067, glow: '#dfa277', glowStrength: .62,
    key: '#f4c8a4', keyPower: 2.35, from: [-91, 51, -62], exposure: .98,
    overhead: '#b8b9c0', bounce: '#655045', ambient: .74, rim: '#b1bac4', rimPower: .12,
    stars: 0, bloom: .32, env: .72, cloudCover: .66, cloudLight: '#c1a08a', cloudShade: '#554c59',
    sunRadiance: 4, groundRadiance: .18, cloudOpacity: .94
  },
  glacier: {
    sky: '#42647c', haze: '#b1c5cd', density: .0058, glow: '#deddd2', glowStrength: .35,
    key: '#eef3f6', keyPower: 2.35, from: [69, 91, -49], exposure: .98,
    overhead: '#ccdae2', bounce: '#91a7b4', ambient: .86, rim: '#b8cad5', rimPower: .12,
    stars: 0, bloom: .22, env: .78, cloudCover: .48, cloudLight: '#dfedf0', cloudShade: '#65869b',
    sunRadiance: 9, groundRadiance: .42, cloudOpacity: .82
  },
  volcano: {
    sky: '#322e43', haze: '#82777c', density: .0062, glow: '#ca8d74', glowStrength: .56,
    key: '#edc5b1', keyPower: 2.15, from: [85, 52, -70], exposure: .98,
    overhead: '#babac7', bounce: '#5f4b48', ambient: .70, rim: '#aeb7c5', rimPower: .14,
    stars: 0, bloom: .34, env: .70, cloudCover: .70, cloudLight: '#b99b9e', cloudShade: '#48475c',
    sunRadiance: 3.2, groundRadiance: .18, cloudOpacity: .94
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
