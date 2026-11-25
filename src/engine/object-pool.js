/**
 * Zero-allocation array compaction, reusable object pool, and bounded LRU
 * resource cache primitives (PERF-015, PERF-020).
 */

export function compactInPlace(arr, keepFn) {
  if (!Array.isArray(arr) || arr.length === 0) return arr;
  let writeIdx = 0;
  for (let i = 0; i < arr.length; i++) {
    const item = arr[i];
    if (keepFn(item, i)) {
      arr[writeIdx++] = item;
    }
  }
  arr.length = writeIdx;
  return arr;
}

export class ObjectPool {
  constructor(createFn, resetFn = null) {
    this._create = createFn;
    this._reset = resetFn;
    this._free = [];
    this._active = 0;
    this._created = 0;
    this._reused = 0;
  }

  prewarm(count = 0) {
    for (let i = 0; i < count; i++) {
      this._free.push(this._create());
      this._created++;
    }
    return this;
  }

  acquire() {
    this._active++;
    if (this._free.length > 0) {
      this._reused++;
      return this._free.pop();
    }
    this._created++;
    return this._create();
  }

  release(item) {
    if (!item) return;
    if (this._reset) this._reset(item);
    this._active = Math.max(0, this._active - 1);
    this._free.push(item);
  }

  clear() {
    this._free.length = 0;
    this._active = 0;
  }

  get stats() {
    return {
      active: this._active,
      free: this._free.length,
      created: this._created,
      reused: this._reused,
    };
  }
}

/**
 * PERF-020: Reference-counted LRU cache for textures/materials so rapid mission
 * retries and adjacent stages avoid redundant WASM KTX2 re-transcodes while
 * deterministically evicting zero-ref entries past entry/byte caps or context loss.
 */
export class LruResourceCache {
  constructor({ maxUnusedEntries = 48, maxUnusedBytes = 96 * 1024 * 1024, onEvict = null } = {}) {
    this.maxUnusedEntries = Math.max(0, maxUnusedEntries);
    this.maxUnusedBytes = Math.max(0, maxUnusedBytes);
    this.onEvict = onEvict;
    this._entries = new Map();
    this._unusedOrder = new Map();
    this._unusedBytes = 0;
  }

  acquire(key, factory, estBytes = 0) {
    let entry = this._entries.get(key);
    if (entry) {
      if (entry.refs === 0 && this._unusedOrder.has(key)) {
        this._unusedOrder.delete(key);
        this._unusedBytes = Math.max(0, this._unusedBytes - entry.bytes);
      }
      entry.refs++;
      return entry.value;
    }
    const value = factory();
    const bytes = Math.max(0, Number(estBytes) || 0);
    entry = { key, value, refs: 1, bytes };
    this._entries.set(key, entry);
    return value;
  }

  release(key) {
    const entry = this._entries.get(key);
    if (!entry) return false;
    entry.refs = Math.max(0, entry.refs - 1);
    if (entry.refs === 0) {
      this._unusedOrder.delete(key);
      this._unusedOrder.set(key, entry);
      this._unusedBytes += entry.bytes;
      this._evictIfNeeded();
    }
    return true;
  }

  _evictIfNeeded() {
    while (
      this._unusedOrder.size > 0 &&
      (this._unusedOrder.size > this.maxUnusedEntries || this._unusedBytes > this.maxUnusedBytes)
    ) {
      const oldestKey = this._unusedOrder.keys().next().value;
      const oldest = this._unusedOrder.get(oldestKey);
      this._unusedOrder.delete(oldestKey);
      if (!oldest || oldest.refs > 0) continue;
      this._unusedBytes = Math.max(0, this._unusedBytes - oldest.bytes);
      this._entries.delete(oldestKey);
      this.onEvict?.(oldest.key, oldest.value);
    }
  }

  flushUnused() {
    for (const [key, entry] of [...this._unusedOrder.entries()]) {
      this._unusedOrder.delete(key);
      if (entry.refs === 0) {
        this._unusedBytes = Math.max(0, this._unusedBytes - entry.bytes);
        this._entries.delete(key);
        this.onEvict?.(entry.key, entry.value);
      }
    }
  }

  get size() {
    return this._entries.size;
  }

  get unusedCount() {
    return this._unusedOrder.size;
  }

  get unusedBytes() {
    return this._unusedBytes;
  }
}
