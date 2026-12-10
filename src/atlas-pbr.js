import * as THREE from 'three';
import {
  getSharedKtx2Loader,
  ktx2UrlFromWebpUrl,
  loadAtlasTextureWithKtx2Fallback,
} from './ktx2-loader.js';

const KNOWN_BUNDLED_TEXTURE_STEMS = new Set([
  'biome-asphalt-albedo', 'biome-asphalt-normal', 'biome-asphalt-orm',
  'biome-basalt-albedo', 'biome-basalt-normal', 'biome-basalt-orm',
  'biome-concrete-albedo', 'biome-concrete-normal', 'biome-concrete-orm',
  'biome-sandstone-albedo', 'biome-sandstone-normal', 'biome-sandstone-orm',
  'biome-snow-albedo', 'biome-snow-normal', 'biome-snow-orm',
  'biome-stone-albedo', 'biome-stone-normal', 'biome-stone-orm',
  'foliage-albedo', 'foliage-normal', 'foliage-orm',
  'interiors-grid',
  'vfx-downwash-col', 'vfx-downwash-neg', 'vfx-downwash-pos',
  'vfx-explosion-col', 'vfx-explosion-neg', 'vfx-explosion-pos',
  'vfx-flare-col', 'vfx-flare-neg', 'vfx-flare-pos',
  'vfx-smoke-col', 'vfx-smoke-neg', 'vfx-smoke-pos',
  'building-facades', 'copper-basin-rock', 'weathered-concrete',
  'airframe-normal', 'airframe-orm', 'boss-armor-normal', 'boss-armor-orm', 'cockpit-mfd',
  'canal', 'canal-low', 'canyon', 'canyon-low', 'citadel', 'citadel-low',
  'glacier', 'glacier-low', 'harbor', 'harbor-low', 'islands', 'islands-low',
  'rain', 'rain-low', 'snow', 'snow-low', 'volcano', 'volcano-low', 'wildfire', 'wildfire-low',
]);

const SORTED_BUNDLED_TEXTURE_STEMS = [...KNOWN_BUNDLED_TEXTURE_STEMS].sort(
  (a, b) => b.length - a.length
);

export function resolveAtlasKtx2Url(webpUrl) {
  if (typeof webpUrl !== 'string' || !webpUrl) return null;
  const directAtlas = ktx2UrlFromWebpUrl(webpUrl);
  if (directAtlas) return directAtlas;

  const gp01Match = webpUrl.match(/^(.*)\/(?:gp01\/tex|atlas\/props\/tex)\/([^/?#]+)\.webp(?:[?#].*)?$/);
  if (gp01Match) {
    return `${gp01Match[1]}/ktx2/${gp01Match[2]}.ktx2`;
  }

  const fileMatch = webpUrl.match(/\/([^/?#]+)\.webp(?:[?#].*)?$/);
  if (!fileMatch) return null;
  const rawBase = fileMatch[1];
  const originMatch = webpUrl.match(/^(https?:\/\/[^/]+)/i);
  const originPrefix = originMatch ? originMatch[1] : '';

  if (KNOWN_BUNDLED_TEXTURE_STEMS.has(rawBase)) {
    return `${originPrefix}/ktx2/${rawBase}.ktx2`;
  }
  if (webpUrl.includes('/assets/')) {
    for (const stem of SORTED_BUNDLED_TEXTURE_STEMS) {
      if (
        rawBase.startsWith(`${stem}-`) &&
        /^[A-Za-z0-9_-]{6,12}$/.test(rawBase.slice(stem.length + 1))
      ) {
        return `${originPrefix}/ktx2/${stem}.ktx2`;
      }
    }
  }
  return null;
}

const SHARED_CACHE = new Map();
const IDLE_LRU = new Map();
let idleEstimatedBytes = 0;
let registeredRenderer = null;

const cacheConfig = {
  maxIdleEntries: 0,
  maxIdleBytes: 96 * 1024 * 1024,
};

function estimateTextureBytes(tex) {
  const img = tex?.image || (Array.isArray(tex?.mipmaps) && tex.mipmaps[0]) || null;
  const w = Number(img?.width || img?.naturalWidth || 256);
  const h = Number(img?.height || img?.naturalHeight || 256);
  const bpp = tex?.isCompressedTexture ? 1 : 4;
  return Math.max(1024, Math.round(w * h * bpp * (4 / 3)));
}

function destroyCacheEntry(entry) {
  if (!entry) return;
  if (IDLE_LRU.delete(entry.key)) {
    idleEstimatedBytes = Math.max(0, idleEstimatedBytes - (entry.estimatedBytes || 0));
  }
  if (entry.image) {
    entry.image.onload = null;
    entry.image.onerror = null;
    entry.image = null;
  }
  entry.waiters.clear();
  entry.texture?.dispose?.();
  entry.texture = null;
  if (SHARED_CACHE.get(entry.key) === entry) {
    SHARED_CACHE.delete(entry.key);
  }
}

function evictOverflowIdleEntries() {
  for (const [key, entry] of IDLE_LRU) {
    if (
      IDLE_LRU.size <= cacheConfig.maxIdleEntries &&
      idleEstimatedBytes <= cacheConfig.maxIdleBytes
    ) {
      break;
    }
    IDLE_LRU.delete(key);
    idleEstimatedBytes = Math.max(0, idleEstimatedBytes - (entry.estimatedBytes || 0));
    destroyCacheEntry(entry);
  }
}

export function configureAtlasPbrCache({
  maxIdleEntries,
  maxIdleBytes,
} = {}) {
  if (Number.isFinite(maxIdleEntries)) {
    cacheConfig.maxIdleEntries = Math.max(0, Math.floor(maxIdleEntries));
  }
  if (Number.isFinite(maxIdleBytes)) {
    cacheConfig.maxIdleBytes = Math.max(0, Math.floor(maxIdleBytes));
  }
  evictOverflowIdleEntries();
  return { ...cacheConfig };
}

export function flushAtlasPbrCache({ forceActive = false } = {}) {
  let disposedCount = 0;
  for (const entry of [...IDLE_LRU.values()]) {
    destroyCacheEntry(entry);
    disposedCount++;
  }
  IDLE_LRU.clear();
  idleEstimatedBytes = 0;

  if (forceActive) {
    for (const entry of [...SHARED_CACHE.values()]) {
      entry.refs = 0;
      destroyCacheEntry(entry);
      disposedCount++;
    }
    SHARED_CACHE.clear();
  }
  return disposedCount;
}

export function getAtlasPbrCacheStats() {
  let activeEntries = 0;
  let inFlightEntries = 0;
  for (const entry of SHARED_CACHE.values()) {
    if (entry.refs > 0) activeEntries++;
    if (!entry.settled) inFlightEntries++;
  }
  return {
    activeEntries,
    idleEntries: IDLE_LRU.size,
    inFlightEntries,
    idleEstimatedBytes,
    maxIdleEntries: cacheConfig.maxIdleEntries,
    maxIdleBytes: cacheConfig.maxIdleBytes,
  };
}

export function registerAtlasRenderer(renderer = null) {
  const next = renderer || null;
  if (next === null || next !== registeredRenderer) {
    flushAtlasPbrCache();
  }
  registeredRenderer = next;
}

export function getRegisteredAtlasRenderer() {
  return registeredRenderer;
}

const SLOT_CONFIG = {
  albedo: { colorSpace: THREE.SRGBColorSpace },
  normal: { colorSpace: THREE.NoColorSpace },
  orm: { colorSpace: THREE.NoColorSpace },
  emissive: { colorSpace: THREE.SRGBColorSpace },
  lightmap: { colorSpace: THREE.SRGBColorSpace },
};

function applySidecarTexture(material, slot, tex, extra = {}) {
  if (!material || !tex) return;
  if (slot === 'albedo') {
    material.map = tex;
    const tint = material.userData?.liveryTintHex;
    material.color?.set?.(typeof tint === 'string' && tint ? tint : '#ffffff');
    material.needsUpdate = true;
    return;
  }
  if (slot === 'normal') {
    material.normalMap = tex;
    if (material.normalScale?.set) material.normalScale.set(0.85, 0.85);
    material.needsUpdate = true;
    return;
  }
  if (slot === 'orm') {
    material.roughnessMap = tex;
    material.aoMap = tex;
    material.aoMapIntensity = 0.85;
    material.roughness = 1.0;
    if (material.userData?.airframeFinish !== 'paint' && (material.metalness ?? 0) > 0.08) {
      material.metalnessMap = tex;
      material.metalness = 1.0;
    }
    material.needsUpdate = true;
    return;
  }
  if (slot === 'emissive') {
    const pending = material.userData?._pendingSidecarEmissive;
    material.emissiveMap = tex;
    const restoredHex = Number.isInteger(pending?.hex) ? pending.hex : 0xffffff;
    if (material.emissive?.setHex) material.emissive.setHex(restoredHex);
    else material.emissive?.set?.('#ffffff');
    if (pending && Number.isFinite(pending.intensity)) {
      material.emissiveIntensity = pending.intensity;
    }
    if (material.userData) {
      material.userData._sidecarEmissiveHex = restoredHex;
      delete material.userData._pendingSidecarEmissive;
    }
    material.needsUpdate = true;
    return;
  }
  if (slot === 'lightmap') {
    tex.channel = Number.isInteger(extra.uvChannel) ? extra.uvChannel : 1;
    material.lightMap = tex;
    material.lightMapIntensity = Number.isFinite(extra.lightMapIntensity) ? extra.lightMapIntensity : 1.0;
    material.needsUpdate = true;
  }
}

export const BIOME_TILE_URLS = {
  asphalt: {
    albedo: new URL('./textures/atlas/biome-asphalt-albedo.webp', import.meta.url).href,
    normal: new URL('./textures/atlas/biome-asphalt-normal.webp', import.meta.url).href,
    orm: new URL('./textures/atlas/biome-asphalt-orm.webp', import.meta.url).href,
  },
  concrete: {
    albedo: new URL('./textures/atlas/biome-concrete-albedo.webp', import.meta.url).href,
    normal: new URL('./textures/atlas/biome-concrete-normal.webp', import.meta.url).href,
    orm: new URL('./textures/atlas/biome-concrete-orm.webp', import.meta.url).href,
  },
  sandstone: {
    albedo: new URL('./textures/atlas/biome-sandstone-albedo.webp', import.meta.url).href,
    normal: new URL('./textures/atlas/biome-sandstone-normal.webp', import.meta.url).href,
    orm: new URL('./textures/atlas/biome-sandstone-orm.webp', import.meta.url).href,
  },
  snow: {
    albedo: new URL('./textures/atlas/biome-snow-albedo.webp', import.meta.url).href,
    normal: new URL('./textures/atlas/biome-snow-normal.webp', import.meta.url).href,
    orm: new URL('./textures/atlas/biome-snow-orm.webp', import.meta.url).href,
  },
  stone: {
    albedo: new URL('./textures/atlas/biome-stone-albedo.webp', import.meta.url).href,
    normal: new URL('./textures/atlas/biome-stone-normal.webp', import.meta.url).href,
    orm: new URL('./textures/atlas/biome-stone-orm.webp', import.meta.url).href,
  },
  basalt: {
    albedo: new URL('./textures/atlas/biome-basalt-albedo.webp', import.meta.url).href,
    normal: new URL('./textures/atlas/biome-basalt-normal.webp', import.meta.url).href,
    orm: new URL('./textures/atlas/biome-basalt-orm.webp', import.meta.url).href,
  },
};

function configureTexture(tex, url, slot, {
  flipY = false,
  wrap = THREE.ClampToEdgeWrapping,
  repeat = 1,
  anisotropy = 4,
  uvChannel = 0,
} = {}) {
  const cfg = SLOT_CONFIG[slot] || SLOT_CONFIG.orm;
  tex.name = `atlas-pbr:${slot}:${url.split('/').pop() || slot}`;
  tex.flipY = flipY;
  tex.colorSpace = cfg.colorSpace;
  tex.wrapS = wrap;
  tex.wrapT = wrap;
  tex.channel = uvChannel;
  tex.repeat.set(repeat, repeat);
  if (wrap === THREE.RepeatWrapping) {
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.generateMipmaps = true;
  }
  tex.anisotropy = anisotropy;
  return tex;
}

function releaseSharedEntry(entry) {
  entry.refs = Math.max(0, entry.refs - 1);
  if (entry.refs > 0) return;

  if (
    entry.ready &&
    entry.texture &&
    cacheConfig.maxIdleEntries > 0 &&
    (entry.estimatedBytes || 0) <= cacheConfig.maxIdleBytes
  ) {
    if (!IDLE_LRU.has(entry.key)) {
      IDLE_LRU.set(entry.key, entry);
      idleEstimatedBytes += entry.estimatedBytes || 0;
    }
    evictOverflowIdleEntries();
    return;
  }

  destroyCacheEntry(entry);
}

function acquireShared(url, slot, texOpts = {}) {
  const wrap = texOpts.wrap ?? THREE.ClampToEdgeWrapping;
  const repeat = texOpts.repeat ?? 1;
  const flipY = texOpts.flipY ?? false;
  const uvChannel = texOpts.uvChannel ?? (slot === 'lightmap' ? 1 : 0);
  const renderer = texOpts.renderer ?? registeredRenderer;
  const ktx2Url = resolveAtlasKtx2Url(url);
  const ktx2Loader = ktx2Url && renderer ? getSharedKtx2Loader(renderer) : null;
  const modeKey = ktx2Loader ? 'k' : 'w';
  const key = `${modeKey}|${slot}|ch:${uvChannel}|fy:${flipY ? 1 : 0}|w:${wrap}|r:${repeat}|${url}`;
  let entry = SHARED_CACHE.get(key);
  if (entry && IDLE_LRU.delete(key)) {
    idleEstimatedBytes = Math.max(0, idleEstimatedBytes - (entry.estimatedBytes || 0));
  }
  if (!entry) {
    if (ktx2Loader && ktx2Url) {
      const cfg = SLOT_CONFIG[slot] || SLOT_CONFIG.orm;
      entry = {
        key,
        refs: 0,
        ready: false,
        settled: false,
        texture: null,
        image: null,
        estimatedBytes: 0,
        waiters: new Set(),
      };
      SHARED_CACHE.set(key, entry);
      loadAtlasTextureWithKtx2Fallback({
        ktx2Url,
        webpUrl: url,
        renderer,
        ktx2Loader,
        colorSpace: cfg.colorSpace,
        flipY: false,
        wrapS: wrap,
        wrapT: wrap,
        repeat,
        name: `atlas-pbr:${slot}:${url.split('/').pop() || slot}`,
        allowProceduralFallback: false,
      })
        .then(tex => {
          entry.settled = true;
          if (!tex || entry.refs <= 0) {
            tex?.dispose?.();
            if (SHARED_CACHE.get(key) === entry) SHARED_CACHE.delete(key);
            entry.waiters.clear();
            return;
          }
          if (!tex.isCompressedTexture && flipY) {
            tex.flipY = true;
            tex.needsUpdate = true;
          }
          tex.channel = uvChannel;
          entry.texture = tex;
          entry.estimatedBytes = estimateTextureBytes(tex);
          entry.ready = true;
          for (const fn of entry.waiters) fn(tex);
          entry.waiters.clear();
        })
        .catch(() => {
          entry.settled = true;
          entry.waiters.clear();
          if (SHARED_CACHE.get(key) === entry) SHARED_CACHE.delete(key);
        });
    } else {
      const tex = configureTexture(new THREE.Texture(), url, slot, { ...texOpts, uvChannel });
      entry = {
        key,
        refs: 0,
        ready: false,
        settled: false,
        texture: tex,
        image: null,
        estimatedBytes: 0,
        waiters: new Set(),
      };
      SHARED_CACHE.set(key, entry);
      try {
        const img = new Image();
        entry.image = img;
        img.onload = () => {
          entry.image = null;
          entry.settled = true;
          if (entry.refs <= 0) {
            tex.dispose();
            if (SHARED_CACHE.get(key) === entry) SHARED_CACHE.delete(key);
            entry.waiters.clear();
            return;
          }
          tex.image = img;
          tex.needsUpdate = true;
          entry.estimatedBytes = estimateTextureBytes(tex);
          entry.ready = true;
          for (const fn of entry.waiters) fn(tex);
          entry.waiters.clear();
        };
        img.onerror = () => {
          entry.image = null;
          entry.settled = true;
          entry.waiters.clear();
          if (SHARED_CACHE.get(key) === entry) SHARED_CACHE.delete(key);
          tex.dispose();
        };
        img.src = url;
      } catch {
        entry.image = null;
        entry.settled = true;
        if (SHARED_CACHE.get(key) === entry) SHARED_CACHE.delete(key);
        tex.dispose();
      }
    }
  }
  entry.refs++;
  return entry;
}

function loadIsolated(url, slot, createImage, onReady, texOpts = {}) {
  const uvChannel = texOpts.uvChannel ?? (slot === 'lightmap' ? 1 : 0);
  const tex = configureTexture(new THREE.Texture(), url, slot, { ...texOpts, uvChannel });
  let settled = false;
  let released = false;
  let img = null;
  try {
    img = createImage(url);
  } catch {
    tex.dispose();
    return () => {};
  }
  if (!img) {
    tex.dispose();
    return () => {};
  }
  img.onload = () => {
    settled = true;
    if (released) {
      tex.dispose();
      return;
    }
    tex.image = img;
    tex.needsUpdate = true;
    onReady(tex);
  };
  img.onerror = () => {
    settled = true;
    if (!released) tex.dispose();
  };
  if (typeof img.src !== 'string' || !img.src) img.src = url;
  return () => {
    if (released) return;
    released = true;
    if (img) {
      img.onload = null;
      img.onerror = null;
    }
    tex.dispose();
    if (!settled) settled = true;
  };
}

/**
 * Bind sidecar WebP/KTX2 PBR maps referenced in `material.userData.atlasPbr`.
 * Returns an idempotent unbind/release callback, or null when headless or unmapped.
 */
export function bindAtlasSidecarPbr(material, isDead = () => false, { createImage } = {}) {
  const spec = material?.userData?.atlasPbr;
  if (!spec || typeof spec !== 'object') return null;
  if (typeof createImage !== 'function' && typeof Image === 'undefined') return null;

  // Extracted sidecar GLBs retain emissiveFactor=[1,1,1] without an embedded emissiveTexture.
  // Mute unmapped emissive immediately so meshes never flash solid white while KTX2 decodes.
  if (typeof spec.emissive === 'string' && spec.emissive && !material.emissiveMap && material.emissive) {
    const rawHex = typeof material.emissive.getHex === 'function' ? material.emissive.getHex() : 0xffffff;
    const rawIntensity = Number.isFinite(material.emissiveIntensity) ? material.emissiveIntensity : 1.0;
    if (!material.userData._pendingSidecarEmissive) {
      material.userData._pendingSidecarEmissive = {
        hex: rawHex > 0 ? rawHex : 0xffffff,
        intensity: rawIntensity > 0 ? rawIntensity : 1.0,
      };
    }
    if (typeof material.emissive.setHex === 'function') material.emissive.setHex(0x000000);
    else material.emissive.set?.('#000000');
    material.emissiveIntensity = 0;
    material.needsUpdate = true;
  }

  let disposed = false;
  const cleanups = [];
  const extraOpts = {
    uvChannel: Number.isInteger(spec.lightMapChannel) ? spec.lightMapChannel : 1,
    lightMapIntensity: spec.lightMapIntensity,
  };

  for (const slot of ['albedo', 'normal', 'orm', 'emissive', 'lightmap']) {
    const url = spec[slot];
    if (typeof url !== 'string' || !url) continue;
    const slotOpts = slot === 'lightmap' ? { uvChannel: extraOpts.uvChannel } : {};

    if (typeof createImage === 'function') {
      const cleanup = loadIsolated(url, slot, createImage, tex => {
        if (!disposed && !isDead()) applySidecarTexture(material, slot, tex, extraOpts);
      }, slotOpts);
      cleanups.push(cleanup);
      continue;
    }

    const entry = acquireShared(url, slot, slotOpts);
    let waiter = null;
    if (entry.ready) {
      if (!disposed && !isDead()) applySidecarTexture(material, slot, entry.texture, extraOpts);
    } else if (!entry.settled) {
      waiter = tex => {
        if (!disposed && !isDead()) applySidecarTexture(material, slot, tex, extraOpts);
      };
      entry.waiters.add(waiter);
    }

    let released = false;
    cleanups.push(() => {
      if (released) return;
      released = true;
      if (waiter) {
        entry.waiters.delete(waiter);
        waiter = null;
      }
      releaseSharedEntry(entry);
    });
  }

  if (cleanups.length === 0) return null;

  return () => {
    if (disposed) return;
    disposed = true;
    for (const fn of cleanups) fn();
    cleanups.length = 0;
  };
}

/**
 * Bind seamless tiled Cycles biome PBR maps (albedo/normal/roughness) onto a terrain or surface material.
 * Strictly browser-only unless an explicit `createImage` seam is passed by a test.
 */
export function bindBiomeTilePbr(
  material,
  tileKey,
  {
    createImage,
    repeat = 1,
    normalScale = 0.45,
    applyAlbedo = false,
    anisotropy = 8,
    isDead = () => false,
  } = {}
) {
  const urls = BIOME_TILE_URLS[tileKey];
  if (!material || !urls) return null;
  if (typeof createImage !== 'function' && typeof Image === 'undefined') return null;

  let disposed = false;
  const cleanups = [];
  const texOpts = {
    flipY: true,
    wrap: THREE.RepeatWrapping,
    repeat,
    anisotropy,
  };

  const slots = applyAlbedo ? ['albedo', 'normal', 'orm'] : ['normal', 'orm'];
  for (const slot of slots) {
    const url = urls[slot];
    if (!url) continue;

    const applyTileTex = tex => {
      if (slot === 'albedo') {
        material.map = tex;
        material.needsUpdate = true;
      } else if (slot === 'normal') {
        material.normalMap = tex;
        if (material.normalScale?.set) material.normalScale.set(normalScale, normalScale);
        material.needsUpdate = true;
      } else if (slot === 'orm') {
        material.roughnessMap = tex;
        material.needsUpdate = true;
      }
    };

    if (typeof createImage === 'function') {
      const cleanup = loadIsolated(url, slot, createImage, tex => {
        if (!disposed && !isDead()) applyTileTex(tex);
      }, texOpts);
      cleanups.push(cleanup);
      continue;
    }

    const entry = acquireShared(url, slot, texOpts);
    let waiter = null;
    if (entry.ready) {
      if (!disposed && !isDead()) applyTileTex(entry.texture);
    } else if (!entry.settled) {
      waiter = tex => {
        if (!disposed && !isDead()) applyTileTex(tex);
      };
      entry.waiters.add(waiter);
    }

    let released = false;
    cleanups.push(() => {
      if (released) return;
      released = true;
      if (waiter) {
        entry.waiters.delete(waiter);
        waiter = null;
      }
      releaseSharedEntry(entry);
    });
  }

  if (cleanups.length === 0) return null;
  return () => {
    if (disposed) return;
    disposed = true;
    for (const fn of cleanups) fn();
    cleanups.length = 0;
  };
}
