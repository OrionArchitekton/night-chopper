/**
 * Zero-allocation 2D uniform obstacle spatial hash for dense maps (PERF-015).
 * Skips grid construction for sparse arenas (< 24 obstacles) so bare simulation
 * and unit tests pay zero lookup overhead, while accelerating 40-150+ building
 * urban stages with O(1) flat-array cell buckets and stamp deduplication.
 */

export const SPATIAL_HASH_MIN_OBSTACLES = 24;
export const SPATIAL_HASH_CELL_SIZE = 24;

// Flat world grid covers [-192..192] x [-168..168] in 24m cells (16 x 14 = 224 cells)
const MIN_GX = -8;
const MAX_GX = 7;
const MIN_GZ = -7;
const MAX_GZ = 6;
const GRID_COLS = MAX_GX - MIN_GX + 1;
const GRID_ROWS = MAX_GZ - MIN_GZ + 1;
const FLAT_CELL_COUNT = GRID_COLS * GRID_ROWS;
const INV_CELL = 1 / SPATIAL_HASH_CELL_SIZE;

function flatCellIndex(gx, gz) {
  if (gx < MIN_GX || gx > MAX_GX || gz < MIN_GZ || gz > MAX_GZ) return -1;
  return (gz - MIN_GZ) * GRID_COLS + (gx - MIN_GX);
}

export function buildObstacleSpatialGrid(obstacles) {
  if (!Array.isArray(obstacles) || obstacles.length < SPATIAL_HASH_MIN_OBSTACLES) {
    return null;
  }

  const flatBuckets = new Array(FLAT_CELL_COUNT);
  let overflowBuckets = null;
  const n = obstacles.length;

  for (let i = 0; i < n; i++) {
    const o = obstacles[i];
    if (!o || !(o.w > 0) || !(o.d > 0)) continue;
    const hw = o.w * 0.5;
    const hd = o.d * 0.5;
    const c0 = Math.floor((o.x - hw) * INV_CELL);
    const c1 = Math.floor((o.x + hw) * INV_CELL);
    const r0 = Math.floor((o.z - hd) * INV_CELL);
    const r1 = Math.floor((o.z + hd) * INV_CELL);

    for (let gz = r0; gz <= r1; gz++) {
      for (let gx = c0; gx <= c1; gx++) {
        const flatIdx = flatCellIndex(gx, gz);
        if (flatIdx >= 0) {
          let bucket = flatBuckets[flatIdx];
          if (!bucket) {
            bucket = [i];
            flatBuckets[flatIdx] = bucket;
          } else {
            bucket.push(i);
          }
        } else {
          overflowBuckets ??= new Map();
          const key = (gx + 16384) * 32768 + (gz + 16384);
          let bucket = overflowBuckets.get(key);
          if (!bucket) {
            bucket = [i];
            overflowBuckets.set(key, bucket);
          } else {
            bucket.push(i);
          }
        }
      }
    }
  }

  const grid = {
    length: n,
    flatBuckets,
    overflowBuckets,
    seenStamps: new Uint32Array(n),
    stamp: 0,
    candidates: [],
  };

  try {
    Object.defineProperty(obstacles, '_spatialGrid', {
      value: grid,
      writable: true,
      configurable: true,
      enumerable: false,
    });
  } catch {
    // Frozen arrays remain supported via fallback linear scan
    return null;
  }

  return grid;
}

export function queryObstacleBox(obstacles, minX, maxX, minZ, maxZ) {
  if (!obstacles || obstacles.length < SPATIAL_HASH_MIN_OBSTACLES) {
    return obstacles || [];
  }

  let grid = obstacles._spatialGrid;
  if (grid === null) {
    // Explicit linear opt-out or frozen array
    return obstacles;
  }
  if (!grid || grid.length !== obstacles.length) {
    grid = buildObstacleSpatialGrid(obstacles);
    if (!grid) return obstacles;
  }

  let nextStamp = grid.stamp + 1;
  if (nextStamp >= 0xfffffffe) {
    grid.seenStamps.fill(0);
    nextStamp = 1;
  }
  grid.stamp = nextStamp;

  const seen = grid.seenStamps;
  const out = grid.candidates;
  out.length = 0;

  const loX = minX <= maxX ? minX : maxX;
  const hiX = minX <= maxX ? maxX : minX;
  const loZ = minZ <= maxZ ? minZ : maxZ;
  const hiZ = minZ <= maxZ ? maxZ : minZ;

  const c0 = Math.floor(loX * INV_CELL);
  const c1 = Math.floor(hiX * INV_CELL);
  const r0 = Math.floor(loZ * INV_CELL);
  const r1 = Math.floor(hiZ * INV_CELL);
  const flat = grid.flatBuckets;
  const overflow = grid.overflowBuckets;

  for (let gz = r0; gz <= r1; gz++) {
    for (let gx = c0; gx <= c1; gx++) {
      let bucket = null;
      const flatIdx = flatCellIndex(gx, gz);
      if (flatIdx >= 0) {
        bucket = flat[flatIdx];
      } else if (overflow) {
        bucket = overflow.get((gx + 16384) * 32768 + (gz + 16384));
      }
      if (!bucket) continue;
      for (let k = 0; k < bucket.length; k++) {
        const idx = bucket[k];
        if (seen[idx] !== nextStamp) {
          seen[idx] = nextStamp;
          out.push(obstacles[idx]);
        }
      }
    }
  }

  return out;
}
