import * as THREE from 'three';
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js';

const SHARED_LOADERS = new WeakMap();
const DEFAULT_TRANSCODER_PATH = '/basis/';

export function ktx2UrlFromWebpUrl(webpUrl) {
  if (typeof webpUrl !== 'string' || !webpUrl) return null;
  const match = webpUrl.match(/^(.*)\/atlas\/tex\/([^/?#]+)\.webp(?:[?#].*)?$/);
  if (!match) return null;
  return `${match[1]}/ktx2/${match[2]}.ktx2`;
}

export function getSharedKtx2Loader(renderer, { transcoderPath = DEFAULT_TRANSCODER_PATH } = {}) {
  if (!renderer || typeof renderer.getContext !== 'function' || !renderer.capabilities) {
    return null;
  }
  const existing = SHARED_LOADERS.get(renderer);
  if (existing !== undefined) return existing;

  // KTX2Loader relies on Web Workers + WebGL extensions; skip cleanly when unavailable.
  if (typeof Worker === 'undefined' || !renderer.extensions || typeof renderer.extensions.get !== 'function') {
    SHARED_LOADERS.set(renderer, null);
    return null;
  }

  let loader = null;
  try {
    loader = new KTX2Loader();
    loader.setTranscoderPath(transcoderPath);
    loader.detectSupport(renderer);
  } catch {
    loader?.dispose?.();
    loader = null;
  }
  SHARED_LOADERS.set(renderer, loader);
  return loader;
}

export function disposeSharedKtx2Loader(renderer) {
  if (!renderer) return;
  const loader = SHARED_LOADERS.get(renderer);
  if (loader) {
    loader.dispose?.();
  }
  SHARED_LOADERS.delete(renderer);
}

function applyTextureSettings(texture, {
  renderer = null,
  colorSpace = THREE.NoColorSpace,
  flipY = false,
  wrapS = THREE.RepeatWrapping,
  wrapT = THREE.RepeatWrapping,
  repeat = 1,
  name = null,
  sourceFormat = 'unknown',
  sourceUrl = null,
} = {}) {
  if (!texture) return null;
  if (name) texture.name = name;
  if (colorSpace !== undefined && colorSpace !== null) {
    texture.colorSpace = colorSpace;
  }
  texture.flipY = Boolean(flipY);
  texture.wrapS = wrapS;
  texture.wrapT = wrapT;
  if (texture.repeat?.set) {
    texture.repeat.set(repeat, repeat);
  }
  if (!texture.isCompressedTexture && wrapS === THREE.RepeatWrapping && wrapT === THREE.RepeatWrapping) {
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.generateMipmaps = true;
  }
  const maxAniso = renderer?.capabilities?.getMaxAnisotropy?.();
  if (typeof maxAniso === 'number' && maxAniso > 0) {
    texture.anisotropy = Math.min(4, maxAniso);
  }
  texture.userData = {
    ...(texture.userData || {}),
    sourceFormat,
    sourceUrl,
  };
  texture.needsUpdate = true;
  return texture;
}

function loadKtx2(loader, url) {
  if (!loader || !url) return Promise.reject(new Error('KTX2 loader or URL unavailable'));
  if (typeof loader.loadAsync === 'function') {
    return Promise.resolve(loader.loadAsync(url));
  }
  if (typeof loader.load === 'function') {
    return new Promise((resolve, reject) => {
      loader.load(url, resolve, undefined, reject);
    });
  }
  return Promise.reject(new Error('KTX2 loader missing loadAsync/load'));
}

function loadWebp(url, createImage) {
  if (typeof url !== 'string' || !url) {
    return Promise.reject(new Error('WebP URL unavailable'));
  }
  const hasCtor = typeof Image !== 'undefined';
  if (typeof createImage !== 'function' && !hasCtor) {
    return Promise.reject(new Error('Image loader unavailable in headless runtime'));
  }
  return new Promise((resolve, reject) => {
    let img = null;
    try {
      img = typeof createImage === 'function' ? createImage(url) : new Image();
    } catch (err) {
      reject(err);
      return;
    }
    if (!img) {
      reject(new Error('createImage returned null'));
      return;
    }
    let settled = false;
    img.onload = () => {
      if (settled) return;
      settled = true;
      resolve(new THREE.Texture(img));
    };
    img.onerror = (err) => {
      if (settled) return;
      settled = true;
      reject(err instanceof Error ? err : new Error(`Failed to decode WebP: ${url}`));
    };
    try {
      if ('crossOrigin' in img && !img.crossOrigin) img.crossOrigin = 'anonymous';
    } catch {}
    if (typeof img.src !== 'string' || !img.src) {
      img.src = url;
    }
  });
}

function createProceduralFallbackTexture(colorSpace) {
  const isLinearNormal = colorSpace === THREE.NoColorSpace;
  const pixel = isLinearNormal
    ? new Uint8Array([128, 128, 255, 255, 128, 128, 255, 255, 128, 128, 255, 255, 128, 128, 255, 255])
    : new Uint8Array([196, 196, 196, 255, 196, 196, 196, 255, 196, 196, 196, 255, 196, 196, 196, 255]);
  const tex = new THREE.DataTexture(pixel, 2, 2, THREE.RGBAFormat);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  return tex;
}

export async function loadAtlasTextureWithKtx2Fallback({
  ktx2Url = null,
  webpUrl = null,
  renderer = null,
  ktx2Loader = null,
  colorSpace = THREE.NoColorSpace,
  flipY = false,
  wrapS = THREE.RepeatWrapping,
  wrapT = THREE.RepeatWrapping,
  repeat = 1,
  name = null,
  createImage = null,
  allowProceduralFallback = true,
} = {}) {
  const resolvedKtx2Url = ktx2Url || ktx2UrlFromWebpUrl(webpUrl);
  const loader = ktx2Loader || (resolvedKtx2Url ? getSharedKtx2Loader(renderer) : null);

  if (loader && resolvedKtx2Url) {
    try {
      const ktx2Texture = await loadKtx2(loader, resolvedKtx2Url);
      if (ktx2Texture && ktx2Texture.isTexture !== false) {
        return applyTextureSettings(ktx2Texture, {
          renderer,
          colorSpace,
          flipY,
          wrapS,
          wrapT,
          repeat,
          name,
          sourceFormat: 'ktx2',
          sourceUrl: resolvedKtx2Url,
        });
      }
    } catch {
      // Fall back cleanly to .webp when KTX2 fetch or Basis transcode fails.
    }
  }

  if (webpUrl) {
    try {
      const webpTexture = await loadWebp(webpUrl, createImage);
      return applyTextureSettings(webpTexture, {
        renderer,
        colorSpace,
        flipY,
        wrapS,
        wrapT,
        repeat,
        name,
        sourceFormat: 'webp',
        sourceUrl: webpUrl,
      });
    } catch {
      if (!allowProceduralFallback) {
        throw new Error(`Failed to load atlas texture (${webpUrl})`);
      }
    }
  }

  if (!allowProceduralFallback) return null;

  const fallback = createProceduralFallbackTexture(colorSpace);
  return applyTextureSettings(fallback, {
    renderer,
    colorSpace,
    flipY,
    wrapS,
    wrapT,
    repeat,
    name: name || 'atlas-procedural-fallback',
    sourceFormat: 'procedural',
    sourceUrl: null,
  });
}
