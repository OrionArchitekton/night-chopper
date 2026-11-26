export const MAX_SALVO_LOCKS = 3;
export const SALVO_PAINT_INTERVAL = 0.16;
export const SALVO_LAUNCH_STAGGER = 0.065;
export const SALVO_RANGE = 94;

/**
 * Distinct secondary ordnance envelopes separating helicopter hover-support
 * Hydra pods from high-velocity fixed-wing Sidewinder interceptors.
 */
export const ORDNANCE_PROFILES = {
  helicopter: {
    name: 'HYDRA',
    speed: 62,
    damage: 95,
    maxRange: 92,
    turnRate: 7.4,
    curveScale: 2.2,
    pitchKick: 0.36,
  },
  airplane: {
    name: 'SIDEWINDER',
    speed: 84,
    damage: 95,
    maxRange: 118,
    turnRate: 6.2,
    curveScale: 1.35,
    pitchKick: 0.18,
  },
};

export function getOrdnanceProfile(plane = false) {
  return plane ? ORDNANCE_PROFILES.airplane : ORDNANCE_PROFILES.helicopter;
}

const CURVE_PATTERN = [-1.0, 1.0, -0.75];

const angleDelta = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
const angleTo = (a, b) => Math.atan2(b.x - a.x, -(b.z - a.z));
const elevationTo = (a, b) => {
  const horiz = Math.max(0.001, Math.hypot(b.x - a.x, b.z - a.z));
  return Math.atan2((b.y ?? 18) - (a.y ?? 18), horiz);
};
const airDist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z, ((a.y ?? 18) - (b.y ?? 18)) * 0.85);

/**
 * Return alive combat targets (enemies and tactical destructibles) within
 * salvo lock range, sorted by aim cursor proximity or forward-cone priority.
 */
export function findSalvoCandidates(game, { angle = 0, maxRange = SALVO_RANGE, plane = false, cursor = null } = {}) {
  const p = game?.player;
  if (!p) return [];
  const out = [];
  const consider = (entity, kind) => {
    if (!entity || entity.dead) return;
    const d = airDist(p, entity);
    if (d > maxRange) return;
    const da = Math.abs(angleDelta(angle, angleTo(p, entity)));
    if (plane && da > 1.25) return;
    const cursorScore = cursor ? Math.hypot(cursor.x - entity.x, cursor.z - entity.z) * 1.4 : da * 46;
    const bossBonus = entity.type === 'boss' ? -14 : (entity.type === 'sam' ? -8 : 0);
    out.push({
      id: entity.id,
      kind,
      isBoss: entity.type === 'boss',
      entity,
      score: cursorScore + d * 0.35 + bossBonus,
    });
  };
  for (const e of game.enemies ?? []) consider(e, 'enemy');
  for (const d of game.destructibles ?? []) consider(d, 'destructible');
  out.sort((a, b) => a.score - b.score);
  return out;
}

function resolveTarget(game, lock) {
  if (!lock) return null;
  if (lock.kind === 'destructible') {
    return (game.destructibles ?? []).find((d) => !d.dead && d.id === lock.id) || null;
  }
  return (game.enemies ?? []).find((e) => !e.dead && e.id === lock.id) || null;
}

/**
 * Step the hold-to-paint Multi-Lock Rocket Salvo system.
 * Returns true if the salvo system owned rocket handling this tick; returns false
 * when `input.rocketHold === undefined` so direct unit-test `{ rocket: true }`
 * calls preserve legacy single-shot behavior untouched.
 */
export function stepSalvoSystem(
  game,
  dt,
  input,
  { angle, pitch, cursor = null, target = null, plane = false, glassScale = 1, rocketCdDuration = 0.6 } = {},
) {
  const p = game.player;
  game.salvoLocks ??= [];
  game.salvoQueue ??= [];
  game.salvoHold ??= false;
  game.salvoHoldTime ??= 0;

  const ord = getOrdnanceProfile(plane);
  const rocketDamageMult = game.loadoutEffects?.rocketDamageMult ?? 1;

  // 1. Drain any queued curving salvo rockets
  for (let i = game.salvoQueue.length - 1; i >= 0; i--) {
    const queued = game.salvoQueue[i];
    queued.delay -= dt;
    if (queued.delay > 0) continue;
    game.salvoQueue.splice(i, 1);
    const liveTarget = resolveTarget(game, queued.lock);
    const validTarget = liveTarget && Number.isFinite(liveTarget.x) && Number.isFinite(liveTarget.z) ? liveTarget : null;
    const launchAngle = validTarget ? angleTo(p, validTarget) : (queued.fallbackAngle ?? angle);
    const launchPitch = validTarget ? elevationTo(p, validTarget) : (queued.fallbackPitch ?? pitch);
    const shot = game.shoot(p, launchAngle, {
      pitch: launchPitch,
      rocket: true,
      damage: ord.damage * glassScale * rocketDamageMult,
      speed: ord.speed,
      homing: validTarget?.id ?? queued.lock?.id,
    });
    shot.salvoCurve = queued.curve;
    shot.salvoArcTime = 0.24;
    shot.ordnance = ord.name;
    shot.turnRate = ord.turnRate;
    shot.curveScale = ord.curveScale;
    shot.pitchKick = ord.pitchKick;
    game.shotsFired++;
    game.emit('rocket', { x: p.x, y: p.y, z: p.z, salvo: true, ordnance: ord.name });
  }

  // 2. Refresh active lock coordinates and drop destroyed targets
  if (game.salvoLocks.length) {
    const alive = [];
    for (const lock of game.salvoLocks) {
      const live = resolveTarget(game, lock);
      if (!live) continue;
      lock.x = live.x;
      lock.y = live.y ?? 18;
      lock.z = live.z;
      lock.slot = alive.length + 1;
      alive.push(lock);
    }
    game.salvoLocks = alive;
  }

  // Legacy callers (unit tests passing `{ rocket: true }` without `rocketHold`)
  if (input.rocketHold === undefined) return false;

  const hold = Boolean(input.rocketHold);
  const wasHeld = Boolean(game.salvoHold);
  const salvoCap = Math.max(MAX_SALVO_LOCKS, game.loadoutEffects?.maxSalvoLocks ?? MAX_SALVO_LOCKS);
  const maxLocks = Math.min(salvoCap, p.rockets);

  const fireSingle = (chosenTarget) => {
    if (p.rockets <= 0) {
      if ((p.dryFireCd ?? 0) <= 0) {
        p.dryFireCd = 0.45;
        game.emit('dryFire', { x: p.x, y: p.y, z: p.z });
      }
      return;
    }
    if (p.rocketCd > 0) return;
    p.rockets--;
    p.rocketCd = rocketCdDuration;
    const aimTarget = chosenTarget || target || game.nearestCombatTarget?.(ord.maxRange, plane, angle, 0.62) || game.nearestEnemy(ord.maxRange, plane, angle, 0.62);
    const shot = game.shoot(p, angle, {
      pitch: aimTarget ? elevationTo(p, aimTarget) : pitch,
      rocket: true,
      damage: ord.damage * glassScale * rocketDamageMult,
      speed: ord.speed,
      homing: aimTarget?.id,
    });
    shot.ordnance = ord.name;
    shot.turnRate = ord.turnRate;
    game.shotsFired++;
    game.emit('rocket', { x: p.x, y: p.y, z: p.z, ordnance: ord.name });
  };

  const tryAcquireLock = () => {
    if (game.salvoLocks.length >= maxLocks) return false;
    const candidates = findSalvoCandidates(game, { angle, maxRange: ord.maxRange, plane, cursor });
    if (!candidates.length) return false;
    const lockedIds = new Set(game.salvoLocks.map((l) => `${l.kind}:${l.id}`));
    let picked = candidates.find((c) => !lockedIds.has(`${c.kind}:${c.id}`));
    if (!picked) {
      // Allow stacking additional locks onto an active boss so players can salvo a boss
      picked = candidates.find((c) => c.isBoss);
    }
    if (!picked) return false;
    const slot = game.salvoLocks.length + 1;
    const lock = {
      id: picked.id,
      kind: picked.kind,
      isBoss: picked.isBoss,
      slot,
      x: picked.entity.x,
      y: picked.entity.y ?? 18,
      z: picked.entity.z,
    };
    game.salvoLocks.push(lock);
    game.emit('salvoLock', { x: lock.x, y: lock.y, z: lock.z, slot, count: slot, targetId: lock.id, isBoss: lock.isBoss });
    return true;
  };

  // Edge press
  if (hold && !wasHeld) {
    if (p.rockets <= 0) {
      if ((p.dryFireCd ?? 0) <= 0) {
        p.dryFireCd = 0.45;
        game.emit('dryFire', { x: p.x, y: p.y, z: p.z });
      }
      return true;
    }
    if (p.rockets === 1 && p.rocketCd <= 0) {
      fireSingle(target);
      return true;
    }
    game.salvoHold = true;
    game.salvoHoldTime = 0;
    game.salvoLocks = [];
    if (p.rocketCd <= 0) tryAcquireLock();
    return true;
  }

  // Sustained hold: paint additional targets every SALVO_PAINT_INTERVAL
  if (hold && wasHeld) {
    game.salvoHoldTime += dt;
    const paintInterval =
      SALVO_PAINT_INTERVAL *
      (game.pilotTraits?.salvoPaintMult ?? 1) *
      (game.loadoutEffects?.salvoPaintMult ?? 1);
    if (p.rocketCd <= 0 && game.salvoLocks.length < maxLocks) {
      const targetLocks = Math.min(maxLocks, 1 + Math.floor(game.salvoHoldTime / paintInterval));
      while (game.salvoLocks.length < targetLocks) {
        if (!tryAcquireLock()) break;
      }
    }
    return true;
  }

  // Edge release: barrage if >=2 locks, else fire single homing rocket
  if (!hold && wasHeld) {
    const locks = game.salvoLocks.slice(0, Math.min(salvoCap, p.rockets));
    game.salvoHold = false;
    game.salvoHoldTime = 0;
    game.salvoLocks = [];
    if (locks.length >= 2 && p.rocketCd <= 0) {
      p.rockets -= locks.length;
      p.rocketCd = Math.max(0.45, rocketCdDuration * 1.15);
      locks.forEach((lock, idx) => {
        game.salvoQueue.push({
          lock,
          delay: idx * SALVO_LAUNCH_STAGGER,
          curve: CURVE_PATTERN[idx % CURVE_PATTERN.length],
          fallbackAngle: angle,
          fallbackPitch: pitch,
        });
      });
      game.emit('salvoFire', {
        x: p.x,
        y: p.y,
        z: p.z,
        count: locks.length,
        text: `SALVO LOCK ×${locks.length} · FOX THREE!`,
      });
    } else if (p.rocketCd <= 0) {
      const firstTarget = locks[0] ? resolveTarget(game, locks[0]) : target;
      fireSingle(firstTarget);
    }
    return true;
  }

  // Instant tap (queued press that already released before this sample)
  if (input.rocket && !hold && !wasHeld) {
    fireSingle(target);
  }
  return true;
}
