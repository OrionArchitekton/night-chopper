import * as THREE from 'three';

const SHARED_CACHE = new Map();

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

function configureTexture(tex, url, slot) {
  const cfg = SLOT_CONFIG[slot] || SLOT_CONFIG.orm;
  tex.name = `atlas-pbr:${slot}:${url.split('/').pop() || slot}`;
  tex.flipY = false;
  tex.colorSpace = cfg.colorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = 4;
  return tex;
}

function acquireShared(url, slot) {
  const key = `${slot}|${url}`;
  let entry = SHARED_CACHE.get(key);
  if (!entry) {
    const tex = configureTexture(new THREE.Texture(), url, slot);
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
  entry.refs++;
  return entry;
}

function loadIsolated(url, slot, createImage, onReady) {
  const tex = configureTexture(new THREE.Texture(), url, slot);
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
        entry.texture.dispose();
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
