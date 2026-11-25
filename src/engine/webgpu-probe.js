/**
 * Zero-bloat opt-in ?renderer=webgpu capability probe and safe fallback router (PERF-026).
 *
 * Design guarantees:
 * 1. Zero static or eager imports of 'three/webgpu' or 'three/tsl' so default WebGL2
 *    entry/lazy bundles incur 0 bytes of WebGPU overhead.
 * 2. Default runtime (no ?renderer=webgpu query param) returns 'webgl2' immediately
 *    without touching navigator.gpu or requesting an adapter.
 * 3. When ?renderer=webgpu is explicitly requested, probes adapter features/limits and
 *    gracefully falls back to 'webgl2' unless allowExperimentalWebGpu === true and a
 *    hardware adapter is present.
 */

export function resolveRequestedRendererBackend(search = '') {
  if (typeof search !== 'string' || !search) return 'webgl2';
  const normalized = search.startsWith('?') ? search.slice(1) : search;
  const params = new URLSearchParams(normalized);
  const raw = (params.get('renderer') || '').trim().toLowerCase();
  if (raw === '2d' || raw === 'canvas' || raw === 'software') return 'canvas2d';
  if (raw === 'webgpu') return 'webgpu';
  return 'webgl2';
}

export async function probeWebGpuCapabilities(nav = typeof navigator !== 'undefined' ? navigator : null) {
  if (!nav || !nav.gpu || typeof nav.gpu.requestAdapter !== 'function') {
    return {
      supported: false,
      reason: 'navigator-gpu-unavailable',
      features: [],
      hasTimestampQuery: false,
      hasShaderF16: false,
      hasBcCompression: false,
      hasAstcCompression: false,
      limits: null,
      adapterInfo: null,
    };
  }

  try {
    const adapter = await nav.gpu.requestAdapter({ powerPreference: 'high-performance' });
    if (!adapter) {
      return {
        supported: false,
        reason: 'no-webgpu-adapter',
        features: [],
        hasTimestampQuery: false,
        hasShaderF16: false,
        hasBcCompression: false,
        hasAstcCompression: false,
        limits: null,
        adapterInfo: null,
      };
    }

    const features = adapter.features ? Array.from(adapter.features) : [];
    const featureSet = new Set(features);
    const limits = adapter.limits
      ? {
          maxTextureDimension2D: adapter.limits.maxTextureDimension2D ?? null,
          maxComputeWorkgroupSizeX: adapter.limits.maxComputeWorkgroupSizeX ?? null,
          maxColorAttachmentBytesPerSample: adapter.limits.maxColorAttachmentBytesPerSample ?? null,
        }
      : null;

    return {
      supported: true,
      reason: null,
      features,
      hasTimestampQuery: featureSet.has('timestamp-query'),
      hasShaderF16: featureSet.has('shader-f16'),
      hasBcCompression: featureSet.has('texture-compression-bc'),
      hasAstcCompression: featureSet.has('texture-compression-astc'),
      limits,
      adapterInfo: adapter.info
        ? {
            vendor: adapter.info.vendor || '',
            architecture: adapter.info.architecture || '',
            device: adapter.info.device || '',
          }
        : null,
    };
  } catch (err) {
    return {
      supported: false,
      reason: `adapter-request-error:${err?.message || 'unknown'}`,
      features: [],
      hasTimestampQuery: false,
      hasShaderF16: false,
      hasBcCompression: false,
      hasAstcCompression: false,
      limits: null,
      adapterInfo: null,
    };
  }
}

export async function selectActiveRendererBackend({
  search = typeof location !== 'undefined' ? location.search : '',
  nav = typeof navigator !== 'undefined' ? navigator : null,
  allowExperimentalWebGpu = false,
} = {}) {
  const requestedBackend = resolveRequestedRendererBackend(search);
  if (requestedBackend === 'canvas2d') {
    return {
      requestedBackend,
      activeBackend: 'canvas2d',
      fallbackReason: null,
      webgpuCapabilities: null,
    };
  }
  if (requestedBackend !== 'webgpu') {
    return {
      requestedBackend: 'webgl2',
      activeBackend: 'webgl2',
      fallbackReason: null,
      webgpuCapabilities: null,
    };
  }

  const caps = await probeWebGpuCapabilities(nav);
  if (!caps.supported) {
    return {
      requestedBackend: 'webgpu',
      activeBackend: 'webgl2',
      fallbackReason: caps.reason || 'no-webgpu-adapter',
      webgpuCapabilities: caps,
    };
  }

  if (!allowExperimentalWebGpu) {
    return {
      requestedBackend: 'webgpu',
      activeBackend: 'webgl2',
      fallbackReason: 'experimental-tsl-pipeline-gated',
      webgpuCapabilities: caps,
    };
  }

  return {
    requestedBackend: 'webgpu',
    activeBackend: 'webgpu',
    fallbackReason: null,
    webgpuCapabilities: caps,
  };
}
