import { clamp } from './config.js';

export const CRASH_SPIRAL_DURATION = 1.35;
export const DEFAULT_MAX_WRECKS = 16;
export const HITSTOP_BOSS_MS = 42;

const SUBSTEP_DT = 1 / 60;
const AGE_EPSILON = 1e-9;

const HITSTOP_EVENTS = new Set([
  'bossHardpoint',
  'hardpointBreak',
  'phaseBreak',
  'bossPhaseBreak',
  'bossPhaseShift',
  'bossCoreBreak',
  'bossDown',
]);

function makeEmptySlot(index) {
  return {
    active: false,
    slotIndex: index,
    seq: 0,
    enemyId: null,
    enemyType: 'drone',
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw: 0,
    roll: 0,
    pitch: 0,
    spinRate: 0,
    rollRate: 0,
    pitchRate: 0,
    spiralRadius: 0,
    spiralAngle: 0,
    spiralOmega: 0,
    gravity: 22,
    age: 0,
    duration: CRASH_SPIRAL_DURATION,
    smokeCadence: 0.075,
    smokeTimer: 0,
    smokePuffs: 0,
    emitSmokeNow: false,
    reduceMotion: false,
  };
}

function resetSlot(slot) {
  slot.active = false;
  slot.seq = 0;
  slot.enemyId = null;
  slot.enemyType = 'drone';
  slot.x = 0;
  slot.y = 0;
  slot.z = 0;
  slot.vx = 0;
  slot.vy = 0;
  slot.vz = 0;
  slot.yaw = 0;
  slot.roll = 0;
  slot.pitch = 0;
  slot.spinRate = 0;
  slot.rollRate = 0;
  slot.pitchRate = 0;
  slot.spiralRadius = 0;
  slot.spiralAngle = 0;
  slot.spiralOmega = 0;
  slot.gravity = 22;
  slot.age = 0;
  slot.duration = CRASH_SPIRAL_DURATION;
  slot.smokeCadence = 0.075;
  slot.smokeTimer = 0;
  slot.smokePuffs = 0;
  slot.emitSmokeNow = false;
  slot.reduceMotion = false;
}

function resolveHitDirection(hitDir, enemy, fallbackSeed) {
  if (typeof hitDir === 'number' && Number.isFinite(hitDir)) {
    return { nx: Math.sin(hitDir), nz: -Math.cos(hitDir) };
  }
  if (hitDir && typeof hitDir === 'object') {
    const rawX = Number.isFinite(hitDir.x) ? hitDir.x
      : Number.isFinite(hitDir.dx) ? hitDir.dx
      : Number.isFinite(hitDir.vx) ? hitDir.vx : 0;
    const rawZ = Number.isFinite(hitDir.z) ? hitDir.z
      : Number.isFinite(hitDir.dz) ? hitDir.dz
      : Number.isFinite(hitDir.vz) ? hitDir.vz : 0;
    const len = Math.hypot(rawX, rawZ);
    if (len > 1e-6) return { nx: rawX / len, nz: rawZ / len };
  }
  const angle = Number.isFinite(enemy?.angle) ? enemy.angle : fallbackSeed * 0.75;
  return { nx: Math.sin(angle), nz: -Math.cos(angle) };
}

function sampleTerrainSurface(terrainSampler, x, z, pool) {
  const defaultWaterY = Number.isFinite(pool.waterLevel) ? pool.waterLevel : 0;
  const defaultGroundY = Number.isFinite(pool.groundLevel) ? pool.groundLevel : 0;

  if (terrainSampler && typeof terrainSampler.sample === 'function') {
    const sample = terrainSampler.sample(x, z);
    const terrainKind = terrainSampler.layout?.terrain;
    const isDry = terrainKind === 'dry' || terrainKind === 'lava';
    const waterY = Number.isFinite(terrainSampler.layout?.waterY)
      ? terrainSampler.layout.waterY
      : (isDry ? -Infinity : -0.75);
    const rawY = Number.isFinite(sample?.y) ? sample.y : defaultGroundY;
    const waterSurface = !isDry && rawY <= waterY;
    return {
      surfaceY: waterSurface ? waterY : rawY,
      waterY,
      isDry,
      waterSurface,
    };
  }

  if (typeof terrainSampler === 'function') {
    const res = terrainSampler(x, z);
    if (typeof res === 'number') {
      const surfaceY = Number.isFinite(res) ? res : defaultGroundY;
      return {
        surfaceY,
        waterY: defaultWaterY,
        isDry: false,
        waterSurface: surfaceY <= defaultWaterY,
      };
    }
    if (res && typeof res === 'object') {
      const isDry = res.terrain === 'dry' || res.terrain === 'lava';
      const waterY = Number.isFinite(res.waterY) ? res.waterY
        : Number.isFinite(res.waterLevel) ? res.waterLevel : defaultWaterY;
      const rawY = Number.isFinite(res.y) ? res.y : defaultGroundY;
      const waterSurface = !isDry && (Boolean(res.waterImpact) || rawY <= waterY);
      const surfaceY = (!isDry && Number.isFinite(res.waterY) && rawY < res.waterY) ? res.waterY : rawY;
      return { surfaceY, waterY, isDry, waterSurface };
    }
  }

  return {
    surfaceY: defaultGroundY,
    waterY: defaultWaterY,
    isDry: false,
    waterSurface: defaultGroundY <= defaultWaterY,
  };
}

function acquireSlot(pool) {
  const len = pool.slots.length;
  for (let offset = 0; offset < len; offset++) {
    const idx = (pool.cursor + offset) % len;
    if (!pool.slots[idx].active) {
      pool.cursor = (idx + 1) % len;
      pool.activeCount++;
      return pool.slots[idx];
    }
  }
  let oldest = pool.slots[0];
  for (let i = 1; i < len; i++) {
    if (pool.slots[i].seq < oldest.seq) oldest = pool.slots[i];
  }
  pool.cursor = (oldest.slotIndex + 1) % len;
  return oldest;
}

/**
 * Create a fixed-cap ring pool (<= 16 concurrent wrecks) for enemy crash spirals.
 */
export function createCrashSpiralPool(maxWrecks = DEFAULT_MAX_WRECKS) {
  const capacity = Number.isFinite(maxWrecks)
    ? clamp(Math.floor(maxWrecks), 1, DEFAULT_MAX_WRECKS)
    : DEFAULT_MAX_WRECKS;
  const slots = Array.from({ length: capacity }, (_, index) => makeEmptySlot(index));
  return {
    maxWrecks: capacity,
    slots,
    activeCount: 0,
    cursor: 0,
    nextSeq: 1,
    waterLevel: 0,
    groundLevel: 0,
    disposed: false,
  };
}

/**
 * Activate a 1.35s spinning/smoking crash spiral wreck inside the ring pool.
 */
export function spawnEnemyCrashSpiral(pool, enemy, hitDir = null) {
  if (!pool || pool.disposed || !enemy || !Array.isArray(pool.slots) || pool.slots.length === 0) {
    return null;
  }
  const slot = acquireSlot(pool);
  const seq = pool.nextSeq++;
  const idSeed = Number.isFinite(enemy.id) ? Math.trunc(enemy.id) : seq;
  const spinDir = idSeed % 2 === 0 ? 1 : -1;
  const reduceMotion = Boolean(hitDir?.reduceMotion ?? enemy.reduceMotion ?? pool.reduceMotion ?? false);
  const { nx, nz } = resolveHitDirection(hitDir, enemy, idSeed);

  const baseVx = Number.isFinite(enemy.vx) ? enemy.vx * 0.5 : 0;
  const baseVz = Number.isFinite(enemy.vz) ? enemy.vz * 0.5 : 0;
  const kickSpeed = reduceMotion ? 3.5 : 9.5;

  slot.active = true;
  slot.seq = seq;
  slot.enemyId = enemy.id ?? null;
  slot.enemyType = enemy.type ?? 'drone';
  slot.x = Number.isFinite(enemy.x) ? enemy.x : 0;
  slot.y = Number.isFinite(enemy.y) ? enemy.y : 18;
  slot.z = Number.isFinite(enemy.z) ? enemy.z : 0;
  slot.vx = baseVx + nx * kickSpeed;
  slot.vy = reduceMotion ? -2.2 : -1.8;
  slot.vz = baseVz + nz * kickSpeed;
  slot.yaw = Number.isFinite(enemy.angle) ? enemy.angle : 0;
  slot.roll = 0;
  slot.pitch = -0.25;
  slot.spinRate = spinDir * (reduceMotion ? 1.35 : 7.8);
  slot.rollRate = spinDir * (reduceMotion ? 0.45 : 4.4);
  slot.pitchRate = reduceMotion ? 0.25 : 1.4;
  slot.spiralRadius = reduceMotion ? 0.35 : 1.85;
  slot.spiralAngle = Math.atan2(nz, nx);
  slot.spiralOmega = spinDir * (reduceMotion ? 1.2 : 5.2);
  slot.gravity = reduceMotion ? 16 : 22;
  slot.age = 0;
  slot.duration = CRASH_SPIRAL_DURATION;
  slot.smokeCadence = reduceMotion ? 0.22 : 0.075;
  slot.smokeTimer = 0;
  slot.smokePuffs = 0;
  slot.emitSmokeNow = false;
  slot.reduceMotion = reduceMotion;
  return slot;
}

/**
 * Integrate active crash spirals over dt, returning surface/water impact or expiry events.
 */
export function stepCrashSpirals(pool, dt, terrainSampler = null) {
  if (!pool || pool.disposed || !Array.isArray(pool.slots) || !(dt > 0) || !Number.isFinite(dt)) {
    return [];
  }
  const impacts = [];
  const subSteps = Math.min(300, Math.max(1, Math.ceil(dt / SUBSTEP_DT)));
  const stepDt = dt / subSteps;

  for (let i = 0; i < pool.slots.length; i++) {
    const wreck = pool.slots[i];
    if (!wreck.active) continue;
    wreck.emitSmokeNow = false;

    for (let s = 0; s < subSteps && wreck.active; s++) {
      wreck.age += stepDt;
      wreck.spiralAngle += wreck.spiralOmega * stepDt;

      const tangentialSpeed = wreck.spiralRadius * wreck.spiralOmega;
      const spiralVx = -Math.sin(wreck.spiralAngle) * tangentialSpeed;
      const spiralVz = Math.cos(wreck.spiralAngle) * tangentialSpeed;

      wreck.x += (wreck.vx + spiralVx) * stepDt;
      wreck.z += (wreck.vz + spiralVz) * stepDt;
      wreck.vy -= wreck.gravity * stepDt;
      wreck.y += wreck.vy * stepDt;

      wreck.yaw += wreck.spinRate * stepDt;
      wreck.roll += wreck.rollRate * stepDt;
      wreck.pitch = clamp(wreck.pitch + wreck.pitchRate * stepDt, -1.2, 1.2);

      wreck.smokeTimer += stepDt;
      while (wreck.smokeTimer >= wreck.smokeCadence - AGE_EPSILON) {
        wreck.smokeTimer -= wreck.smokeCadence;
        wreck.smokePuffs++;
        wreck.emitSmokeNow = true;
      }

      const surface = sampleTerrainSurface(terrainSampler, wreck.x, wreck.z, pool);
      const hitSurface = wreck.y <= surface.surfaceY;
      const expired = wreck.age >= wreck.duration - AGE_EPSILON;

      if (hitSurface || expired) {
        if (hitSurface) wreck.y = surface.surfaceY;
        const waterImpact = !surface.isDry && (
          wreck.y <= surface.waterY ||
          (hitSurface && surface.waterSurface)
        );
        wreck.active = false;
        pool.activeCount = Math.max(0, pool.activeCount - 1);
        impacts.push({
          x: wreck.x,
          y: wreck.y,
          z: wreck.z,
          waterImpact,
          enemyId: wreck.enemyId,
          enemyType: wreck.enemyType,
          expired,
          hitSurface,
          surfaceY: surface.surfaceY,
          smokePuffs: wreck.smokePuffs,
          age: Math.min(wreck.age, wreck.duration),
          wreck,
        });
      }
    }
  }

  return impacts;
}

/**
 * Return micro-hitstop duration in milliseconds (42 ms for boss breaks, 0 when reduceMotion).
 */
export function getHitstopDurationMs({ reduceMotion = false, event = 'bossHardpoint' } = {}) {
  if (reduceMotion || !event || event === 'none') return 0;
  if (HITSTOP_EVENTS.has(event) || String(event).startsWith('boss')) {
    return HITSTOP_BOSS_MS;
  }
  return 0;
}

/**
 * Clear all active crash spiral slots cleanly (idempotent).
 */
export function disposeCrashSpiralPool(pool) {
  if (!pool || !Array.isArray(pool.slots)) return;
  for (let i = 0; i < pool.slots.length; i++) {
    resetSlot(pool.slots[i]);
  }
  pool.activeCount = 0;
  pool.cursor = 0;
  pool.disposed = true;
}
