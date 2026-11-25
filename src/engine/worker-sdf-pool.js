/**
 * Cached and Web-Worker-offloaded 384x384 shoreline signed-distance / bathymetry
 * buffer generator (PERF-022).
 *
 * Eliminates the synchronous ~15-40 ms 147,456-cell CPU distance loop on mission
 * switches and retries while guaranteeing bit-for-bit parity with world.js
 * bakeShorelineSdf(layout, kind).
 */

import { computeOptimalWorkerLimit } from './gpu-lifecycle.js';

const SDF_CACHE = new Map();

function buildRectsForKind(layout, kind) {
  const land = Array.isArray(layout?.land) ? layout.land : [];
  const rects = land.map((r) => ({ x: Number(r.x) || 0, z: Number(r.z) || 0, w: Number(r.w) || 0, d: Number(r.d) || 0 }));
  if (kind === 'harbor') {
    rects.push({ x: 106, z: 26, w: 14, d: 54 }, { x: 38, z: 83, w: 72, d: 17 });
  }
  return rects;
}

function layoutCacheKey(rects, kind, size) {
  let sig = `${kind || 'default'}|${size}|`;
  for (let i = 0; i < rects.length; i++) {
    const r = rects[i];
    sig += `${r.x},${r.z},${r.w},${r.d};`;
  }
  return sig;
}

export function computeShorelineSdfFromRects(rects, size = 384) {
  const safeSize = Math.max(8, Math.min(1024, Math.floor(size) || 384));
  const data = new Uint8Array(safeSize * safeSize * 4);
  const maxDist = 26;
  const count = rects.length;

  for (let py = 0; py < safeSize; py++) {
    const z = -120 + ((py + 0.5) / safeSize) * 240;
    for (let px = 0; px < safeSize; px++) {
      const x = -140 + ((px + 0.5) / safeSize) * 280;
      let minD = maxDist;
      for (let i = 0; i < count; i++) {
        const r = rects[i];
        const dx = Math.max(0, Math.abs(x - r.x) - r.w * 0.5);
        const dz = Math.max(0, Math.abs(z - r.z) - r.d * 0.5);
        const d = Math.hypot(dx, dz);
        if (d < minD) minD = d;
        if (minD === 0) break;
      }
      const sdf = Math.round(Math.max(0, Math.min(1, minD / maxDist)) * 255);
      const bathy = Math.round(Math.max(0, Math.min(1, Math.sqrt(Math.min(1, minD / 18)))) * 255);
      const idx = (py * safeSize + px) * 4;
      data[idx] = sdf;
      data[idx + 1] = bathy;
      data[idx + 2] = sdf;
      data[idx + 3] = 255;
    }
  }
  return data;
}

export function computeShorelineSdfBuffer(layout, kind = 'harbor', size = 384) {
  const rects = buildRectsForKind(layout, kind);
  return computeShorelineSdfFromRects(rects, size);
}

export function getCachedShorelineSdfBuffer(layout, kind = 'harbor', size = 384) {
  const rects = buildRectsForKind(layout, kind);
  const key = layoutCacheKey(rects, kind, size);
  let canonical = SDF_CACHE.get(key);
  if (!canonical) {
    canonical = computeShorelineSdfFromRects(rects, size);
    if (SDF_CACHE.size >= 24) {
      const oldestKey = SDF_CACHE.keys().next().value;
      SDF_CACHE.delete(oldestKey);
    }
    SDF_CACHE.set(key, canonical);
  }
  // Return a fast isolated copy (~0.1 ms for 589 KB) so caller DataTexture disposal never mutates cache
  return canonical.slice();
}

export function clearShorelineSdfCache() {
  SDF_CACHE.clear();
}

const WORKER_SOURCE = `
self.onmessage = function (ev) {
  const { id, rects, size } = ev.data;
  const safeSize = Math.max(8, Math.min(1024, Math.floor(size) || 384));
  const data = new Uint8Array(safeSize * safeSize * 4);
  const maxDist = 26;
  const count = rects.length;
  for (let py = 0; py < safeSize; py++) {
    const z = -120 + ((py + 0.5) / safeSize) * 240;
    for (let px = 0; px < safeSize; px++) {
      const x = -140 + ((px + 0.5) / safeSize) * 280;
      let minD = maxDist;
      for (let i = 0; i < count; i++) {
        const r = rects[i];
        const dx = Math.max(0, Math.abs(x - r.x) - r.w * 0.5);
        const dz = Math.max(0, Math.abs(z - r.z) - r.d * 0.5);
        const d = Math.hypot(dx, dz);
        if (d < minD) minD = d;
        if (minD === 0) break;
      }
      const sdf = Math.round(Math.max(0, Math.min(1, minD / maxDist)) * 255);
      const bathy = Math.round(Math.max(0, Math.min(1, Math.sqrt(Math.min(1, minD / 18)))) * 255);
      const idx = (py * safeSize + px) * 4;
      data[idx] = sdf;
      data[idx + 1] = bathy;
      data[idx + 2] = sdf;
      data[idx + 3] = 255;
    }
  }
  self.postMessage({ id, buffer: data.buffer }, [data.buffer]);
};
`;

export function createShorelineSdfWorkerPool({
  hardwareConcurrency = typeof navigator !== 'undefined' ? navigator.hardwareConcurrency : 4,
  maxWorkers = null,
} = {}) {
  const limit = Number.isFinite(maxWorkers) && maxWorkers > 0
    ? Math.min(4, Math.max(1, Math.floor(maxWorkers)))
    : computeOptimalWorkerLimit(hardwareConcurrency);

  const canSpawnBrowserWorker =
    typeof Worker === 'function' &&
    typeof Blob === 'function' &&
    typeof URL !== 'undefined' &&
    typeof URL.createObjectURL === 'function';

  const workers = [];
  const pending = new Map();
  let blobUrl = null;
  let nextTaskId = 1;
  let rrIndex = 0;
  let disposed = false;

  function ensureWorker() {
    if (!canSpawnBrowserWorker || disposed) return null;
    if (workers.length < limit) {
      try {
        if (!blobUrl) {
          blobUrl = URL.createObjectURL(new Blob([WORKER_SOURCE], { type: 'application/javascript' }));
        }
        const w = new Worker(blobUrl);
        w.onmessage = (ev) => {
          const { id, buffer } = ev.data || {};
          const slot = pending.get(id);
          if (!slot) return;
          pending.delete(id);
          const arr = new Uint8Array(buffer);
          SDF_CACHE.set(slot.key, arr.slice());
          slot.resolve(arr);
        };
        w.onerror = (err) => {
          for (const [id, slot] of pending.entries()) {
            if (slot.worker === w) {
              pending.delete(id);
              slot.resolve(getCachedShorelineSdfBuffer(slot.layout, slot.kind, slot.size));
            }
          }
          return err;
        };
        workers.push(w);
        return w;
      } catch {
        return null;
      }
    }
    const chosen = workers[rrIndex % workers.length];
    rrIndex++;
    return chosen;
  }

  return {
    maxWorkers: limit,
    get activeWorkers() {
      return workers.length;
    },
    async bakeAsync(layout, kind = 'harbor', size = 384) {
      const rects = buildRectsForKind(layout, kind);
      const key = layoutCacheKey(rects, kind, size);
      const hit = SDF_CACHE.get(key);
      if (hit) return hit.slice();

      const worker = ensureWorker();
      if (!worker) {
        return getCachedShorelineSdfBuffer(layout, kind, size);
      }
      return new Promise((resolve) => {
        const id = nextTaskId++;
        pending.set(id, { resolve, worker, key, layout, kind, size });
        worker.postMessage({ id, rects, size });
      });
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      for (const w of workers) {
        try { w.terminate(); } catch {}
      }
      workers.length = 0;
      if (blobUrl && typeof URL.revokeObjectURL === 'function') {
        try { URL.revokeObjectURL(blobUrl); } catch {}
        blobUrl = null;
      }
      for (const [, slot] of pending) {
        slot.resolve(getCachedShorelineSdfBuffer(slot.layout, slot.kind, slot.size));
      }
      pending.clear();
    },
  };
}
