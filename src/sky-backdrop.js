import * as THREE from 'three';

// These are upper-hemisphere, sky-only LDR panoramas. They decorate the visible
// background; the accepted mission light rig and PMREM probe remain unchanged.
const skyFiles = {
  harbor: [new URL('./textures/skies/harbor.webp', import.meta.url), new URL('./textures/skies/harbor-low.webp', import.meta.url), 'Coastal marine twilight'],
  canal: [new URL('./textures/skies/canal.webp', import.meta.url), new URL('./textures/skies/canal-low.webp', import.meta.url), 'Canal blue-hour cirrus'],
  islands: [new URL('./textures/skies/islands.webp', import.meta.url), new URL('./textures/skies/islands-low.webp', import.meta.url), 'Moonlit maritime cloud banks'],
  canyon: [new URL('./textures/skies/canyon.webp', import.meta.url), new URL('./textures/skies/canyon-low.webp', import.meta.url), 'High-desert cirrus'],
  snow: [new URL('./textures/skies/snow.webp', import.meta.url), new URL('./textures/skies/snow-low.webp', import.meta.url), 'Winter frontal cloud deck'],
  citadel: [new URL('./textures/skies/citadel.webp', import.meta.url), new URL('./textures/skies/citadel-low.webp', import.meta.url), 'Late-afternoon high clouds'],
  rain: [new URL('./textures/skies/rain.webp', import.meta.url), new URL('./textures/skies/rain-low.webp', import.meta.url), 'Layered storm shelf'],
  wildfire: [new URL('./textures/skies/wildfire.webp', import.meta.url), new URL('./textures/skies/wildfire-low.webp', import.meta.url), 'Smoke-filtered dusk'],
  glacier: [new URL('./textures/skies/glacier.webp', import.meta.url), new URL('./textures/skies/glacier-low.webp', import.meta.url), 'Alpine ice cirrus'],
  volcano: [new URL('./textures/skies/volcano.webp', import.meta.url), new URL('./textures/skies/volcano-low.webp', import.meta.url), 'Ash-veiled cloud layers']
};

export const SKY_BACKDROP_KINDS = Object.freeze(Object.keys(skyFiles));

const HORIZON_FADE_BY_BIOME = {
  rain: 0.24,
  snow: 0.12,
  islands: 0.12,
  volcano: 0.11,
  wildfire: 0.11,
};

export function getSkyBackdropSpec(kind = 'harbor', quality = 'high') {
  const mapKind = Object.hasOwn(skyFiles, kind) ? kind : 'harbor';
  const tier = quality === 'high' ? 'high' : 'low';
  const [full, low, label] = skyFiles[mapKind];
  return Object.freeze({
    kind: mapKind, tier, key: `${mapKind}:${tier}`,
    url: (tier === 'high' ? full : low).href,
    label, exposure: 1, yaw: 0, horizonFade: HORIZON_FADE_BY_BIOME[mapKind] ?? .075,
    // All 10 biomes use seamless 360-degree 2:1 equirectangular sky panoramas.
    azimuthRepeat: 1
  });
}

// One active image and one selected request, never a ten-mission texture cache.
// Superseded requests settle immediately and can never replace the active sky.
export class MissionSkyBackdrop {
  constructor({ loader = new THREE.TextureLoader(), maxAnisotropy = 1, onChange = () => {} } = {}) {
    this.loader = loader;
    this.maxAnisotropy = maxAnisotropy;
    this.onChange = onChange;
    this.generation = 0;
    this.status = 'idle';
    this.current = null;
    this.pending = null;
    this.spec = null;
    this.disposed = false;
    this.released = new WeakSet();
    this.ready = Promise.resolve(false);
  }

  release(texture) {
    if (texture && !this.released.has(texture)) {
      this.released.add(texture);
      texture.dispose();
    }
  }

  snapshot() {
    const texture = this.current?.texture;
    const image = texture?.image;
    return {
      kind: this.spec?.kind ?? null, tier: this.spec?.tier ?? null,
      status: this.status, generation: this.generation,
      residentCount: texture ? 1 : 0, pendingCount: this.pending ? 1 : 0,
      activeTier: this.current?.spec.tier ?? null,
      width: image?.naturalWidth ?? image?.width ?? 0,
      height: image?.naturalHeight ?? image?.height ?? 0,
      asset: this.spec ? this.spec.url.split('/').at(-1) : null,
      azimuthRepeat: this.current?.spec.azimuthRepeat ?? this.spec?.azimuthRepeat ?? 1,
      lightingProbeChanged: false
    };
  }

  notify() {
    this.onChange(this.current?.texture ?? null, this.current?.spec ?? this.spec, this.snapshot());
  }

  cancelPending() {
    if (!this.pending) return;
    const request = this.pending;
    this.pending = null;
    this.release(request.texture);
    request.resolve(false);
  }

  load(kind, quality = 'high') {
    if (this.disposed) return Promise.resolve(false);
    const spec = getSkyBackdropSpec(kind, quality);
    if (this.spec?.key === spec.key && this.status !== 'idle') return this.ready;
    this.generation++;
    this.cancelPending();
    // A quality change retains the same mission's image until its replacement
    // arrives. A world change immediately restores that world's analytic sky.
    if (this.current && this.current.spec.kind !== spec.kind) {
      this.release(this.current.texture);
      this.current = null;
    }
    this.spec = spec;
    this.status = 'loading';
    const generation = this.generation;
    let resolveReady;
    this.ready = new Promise(resolve => { resolveReady = resolve; });
    const request = { generation, spec, texture: null, resolve: resolveReady };
    this.pending = request;
    this.notify();
    const failed = () => {
      this.release(request.texture);
      if (!this.disposed && generation === this.generation) {
        this.pending = null;
        this.status = 'fallback';
        this.notify();
      }
      resolveReady(false);
    };
    try {
      request.texture = this.loader.load(spec.url, texture => {
        if (this.disposed || generation !== this.generation) {
          this.release(texture);
          resolveReady(false);
          return;
        }
        texture.name = `${spec.label} (${spec.tier}, background only)`;
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.wrapS = THREE.RepeatWrapping;
        texture.wrapT = THREE.ClampToEdgeWrapping;
        texture.minFilter = THREE.LinearMipmapLinearFilter;
        texture.magFilter = THREE.LinearFilter;
        texture.anisotropy = Math.max(1, Math.min(4, this.maxAnisotropy));
        texture.needsUpdate = true;
        this.release(this.current?.texture);
        this.current = { texture, spec };
        this.pending = null;
        this.status = 'ready';
        this.notify();
        resolveReady(true);
      }, undefined, failed);
    } catch {
      failed();
    }
    return this.ready;
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.generation++;
    this.cancelPending();
    this.release(this.current?.texture);
    this.current = null;
    this.status = 'disposed';
    this.notify();
  }
}

export function applySkyBackdrop(uniforms, texture, spec) {
  if (!uniforms?.backdropPhoto) return;
  uniforms.backdropPhoto.value = texture;
  uniforms.backdropMix.value = texture ? 1 : 0;
  uniforms.backdropExposure.value = spec?.exposure ?? 1;
  uniforms.backdropYaw.value = spec?.yaw ?? 0;
  uniforms.backdropAzimuthRepeat.value = spec?.azimuthRepeat ?? 1;
  uniforms.backdropHorizonFade.value = spec?.horizonFade ?? .055;
}
