import * as THREE from 'three';
import {
  getSharedKtx2Loader,
  ktx2UrlFromWebpUrl,
  loadAtlasTextureWithKtx2Fallback,
} from './ktx2-loader.js';

const SHARED_CACHE = new Map();
let registeredRenderer = null;

export function registerAtlasRenderer(renderer = null) {
  registeredRenderer = renderer || null;
}

export function getRegisteredAtlasRenderer() {
  return registeredRenderer;
}

const SLOT_CONFIG = {
  albedo: { colorSpace: THREE.SRGBColorSpace },
  normal: { colorSpace: THREE.NoColorSpace },
  orm: { colorSpace: THREE.NoColorSpace },
  emissive: { colorSpace: THREE.SRGBColorSpace },
};

function applySidecarTexture(material, slot, tex) {
  if (!material || !tex) return;
  if (slot === 'albedo') {
    material.map = tex;
    material.color?.set?.('#ffffff');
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
    material.emissiveMap = tex;
    material.emissive?.set?.('#ffffff');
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
} = {}) {
  const cfg = SLOT_CONFIG[slot] || SLOT_CONFIG.orm;
  tex.name = `atlas-pbr:${slot}:${url.split('/').pop() || slot}`;
  tex.flipY = flipY;
  tex.colorSpace = cfg.colorSpace;
  tex.wrapS = wrap;
  tex.wrapT = wrap;
  tex.repeat.set(repeat, repeat);
  if (wrap === THREE.RepeatWrapping) {
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.generateMipmaps = true;
  }
  tex.anisotropy = anisotropy;
  return tex;
}

function acquireShared(url, slot, texOpts = {}) {
  const wrap = texOpts.wrap ?? THREE.ClampToEdgeWrapping;
  const repeat = texOpts.repeat ?? 1;
  const flipY = texOpts.flipY ?? false;
  const renderer = texOpts.renderer ?? registeredRenderer;
  const ktx2Url = ktx2UrlFromWebpUrl(url);
  const ktx2Loader = ktx2Url && renderer ? getSharedKtx2Loader(renderer) : null;
  const modeKey = ktx2Loader ? 'k' : 'w';
  const key = `${modeKey}|${slot}|fy:${flipY ? 1 : 0}|w:${wrap}|r:${repeat}|${url}`;
  let entry = SHARED_CACHE.get(key);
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
        waiters: new Set(),
      };
      SHARED_CACHE.set(key, entry);
      loadAtlasTextureWithKtx2Fallback({
        ktx2Url,
        webpUrl: url,
        renderer,
        ktx2Loader,
        colorSpace: cfg.colorSpace,
        flipY,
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
          entry.texture = tex;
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
      const tex = configureTexture(new THREE.Texture(), url, slot, texOpts);
      entry = {
        key,
        refs: 0,
        ready: false,
        settled: false,
        texture: tex,
        image: null,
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
  const tex = configureTexture(new THREE.Texture(), url, slot, texOpts);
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
 * Bind sidecar WebP PBR maps referenced in `material.userData.atlasPbr`.
 * Returns an idempotent unbind/release callback, or null when headless or unmapped.
 */
export function bindAtlasSidecarPbr(material, isDead = () => false, { createImage } = {}) {
  const spec = material?.userData?.atlasPbr;
  if (!spec || typeof spec !== 'object') return null;
  if (typeof createImage !== 'function' && typeof Image === 'undefined') return null;

  let disposed = false;
  const cleanups = [];

  for (const slot of ['albedo', 'normal', 'orm', 'emissive']) {
    const url = spec[slot];
    if (typeof url !== 'string' || !url) continue;

    if (typeof createImage === 'function') {
      const cleanup = loadIsolated(url, slot, createImage, tex => {
        if (!disposed && !isDead()) applySidecarTexture(material, slot, tex);
      });
      cleanups.push(cleanup);
      continue;
    }

    const entry = acquireShared(url, slot);
    let waiter = null;
    if (entry.ready) {
      if (!disposed && !isDead()) applySidecarTexture(material, slot, entry.texture);
    } else if (!entry.settled) {
      waiter = tex => {
        if (!disposed && !isDead()) applySidecarTexture(material, slot, tex);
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
      entry.refs = Math.max(0, entry.refs - 1);
      if (entry.refs === 0) {
        if (entry.image) {
          entry.image.onload = null;
          entry.image.onerror = null;
          entry.image = null;
        }
        entry.waiters.clear();
        entry.texture?.dispose?.();
        entry.texture = null;
        if (SHARED_CACHE.get(entry.key) === entry) SHARED_CACHE.delete(entry.key);
      }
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
      entry.refs = Math.max(0, entry.refs - 1);
      if (entry.refs === 0) {
        if (entry.image) {
          entry.image.onload = null;
          entry.image.onerror = null;
          entry.image = null;
        }
        entry.waiters.clear();
        entry.texture?.dispose?.();
        entry.texture = null;
        if (SHARED_CACHE.get(entry.key) === entry) SHARED_CACHE.delete(entry.key);
      }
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
