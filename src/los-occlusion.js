import { queryObstacleBox } from './engine/spatial-hash.js';

const EPS = 1e-8;
const END_EPS = 1e-4;

/**
 * Pure, allocation-free 3D slab ray-AABB intersection distance against
 * obstacles of shape { x, z, w, d, h, bottom? }.
 * Returns hit distance in [0, maxDist], or maxDist if unobstructed.
 */
export function rayAabbDistance(ox, oy, oz, dx, dy, dz, maxDist, obstacles) {
  let best = maxDist === Infinity ? Infinity : (Number.isFinite(maxDist) ? Math.max(0, maxDist) : 0);
  if (best <= 0 || !obstacles || !obstacles.length) return best;

  const dirLen = Math.hypot(dx, dy, dz);
  if (!Number.isFinite(dirLen) || dirLen <= 1e-9) return best;
  const nx = dx / dirLen;
  const ny = dy / dirLen;
  const nz = dz / dirLen;

  const reach = Number.isFinite(best) ? best : 512;
  const ex = ox + nx * reach;
  const ez = oz + nz * reach;
  const candidates = queryObstacleBox(
    obstacles,
    ox <= ex ? ox : ex,
    ox <= ex ? ex : ox,
    oz <= ez ? oz : ez,
    oz <= ez ? ez : oz
  );
  for (let i = 0; i < candidates.length; i++) {
    const o = candidates[i];
    if (!o) continue;
    const hw = o.w * 0.5;
    const hd = o.d * 0.5;
    const maxY = o.h;
    if (!(hw > 0 && hd > 0 && Number.isFinite(maxY))) continue;

    const minY = Number.isFinite(o.bottom) ? o.bottom : -Infinity;
    if (minY >= maxY) continue;

    const minX = o.x - hw;
    const maxX = o.x + hw;
    const minZ = o.z - hd;
    const maxZ = o.z + hd;

    let tMin = -Infinity;
    let tMax = best;

    if (Math.abs(nx) < EPS) {
      if (ox < minX || ox > maxX) continue;
    } else {
      const invX = 1 / nx;
      let t1 = (minX - ox) * invX;
      let t2 = (maxX - ox) * invX;
      if (t1 > t2) {
        const tmp = t1;
        t1 = t2;
        t2 = tmp;
      }
      if (t1 > tMin) tMin = t1;
      if (t2 < tMax) tMax = t2;
      if (tMin > tMax) continue;
    }

    if (Math.abs(nz) < EPS) {
      if (oz < minZ || oz > maxZ) continue;
    } else {
      const invZ = 1 / nz;
      let t1 = (minZ - oz) * invZ;
      let t2 = (maxZ - oz) * invZ;
      if (t1 > t2) {
        const tmp = t1;
        t1 = t2;
        t2 = tmp;
      }
      if (t1 > tMin) tMin = t1;
      if (t2 < tMax) tMax = t2;
      if (tMin > tMax) continue;
    }

    if (Math.abs(ny) < EPS) {
      if (oy < minY || oy > maxY) continue;
    } else if (minY === -Infinity) {
      const tTop = (maxY - oy) / ny;
      if (ny > 0) {
        if (tTop < tMax) tMax = tTop;
      } else {
        if (tTop > tMin) tMin = tTop;
      }
      if (tMin > tMax) continue;
    } else {
      const invY = 1 / ny;
      let t1 = (minY - oy) * invY;
      let t2 = (maxY - oy) * invY;
      if (t1 > t2) {
        const tmp = t1;
        t1 = t2;
        t2 = tmp;
      }
      if (t1 > tMin) tMin = t1;
      if (t2 < tMax) tMax = t2;
      if (tMin > tMax) continue;
    }

    if (tMax <= 1e-5) continue;
    if (tMin <= 0) return 0;
    if (tMin < best) best = tMin;
  }

  return best;
}

/**
 * Computes clipped searchlight distance from origin { x, y, z } toward target { x, y, z }
 * against obstacles, with zero heap allocations.
 */
export function computeSearchlightClip(origin, target, obstacles) {
  if (!origin || !target) return 0;
  const ox = origin.x;
  const oy = origin.y;
  const oz = origin.z;
  const dx = target.x - ox;
  const dy = target.y - oy;
  const dz = target.z - oz;
  const len = Math.hypot(dx, dy, dz);
  if (!Number.isFinite(len) || len <= 1e-6) return 0;
  return rayAabbDistance(ox, oy, oz, dx / len, dy / len, dz / len, len, obstacles);
}

/**
 * Returns true if segment from a { x, y, z } to b { x, y, z } has clear line of sight
 * through obstacles, false if blocked.
 */
export function hasLineOfSight(a, b, obstacles) {
  if (!a || !b) return false;
  const ax = a.x;
  const ay = a.y;
  const az = a.z;
  const dx = b.x - ax;
  const dy = b.y - ay;
  const dz = b.z - az;
  const len = Math.hypot(dx, dy, dz);
  if (!Number.isFinite(len) || len <= 1e-6 || !obstacles || !obstacles.length) return true;
  const hit = rayAabbDistance(ax, ay, az, dx / len, dy / len, dz / len, len, obstacles);
  return hit >= len - END_EPS;
}
