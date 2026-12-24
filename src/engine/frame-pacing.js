/**
 * Fixed-timestep frame pacing, discrete one-shot control consumption, sub-tick
 * render pose interpolation, and fast post-paint Hangar WebGL boot helpers
 * (PERF-008, PERF-011, PERF-014).
 */

export const FIXED_STEP_SEC = 1 / 60;
export const MAX_ACCUMULATOR_SEC = 0.12;
export const HANGAR_BOOT_DEFER_MS = 60;

/**
 * PERF-008: Clear discrete edge-triggered actions after the first fixed simulation
 * sub-step in a catch-up frame so multi-tick frames never double-fire consumables
 * while continuous held controls (firing, boost, moveX/moveZ, vertical) persist.
 */
export function consumeOneShotControls(controls) {
  if (!controls || typeof controls !== 'object') return controls;
  controls.rocket = false;
  controls.shield = false;
  controls.flare = false;
  controls.suppress = false;
  controls.coolant = false;
  controls.wingmateCmd = false;
  controls.wingmateDoctrine = false;
  controls.radioChoice = null;
  controls.wheelTrimDelta = 0;
  return controls;
}

/**
 * Step deterministic fixed simulation ticks and consume discrete triggers after tick 0.
 * Returns the remaining sub-tick accumulator in [0, stepSec).
 */
export function stepFixedSimulation(accumulator, game, controls, stepSec = FIXED_STEP_SEC) {
  let acc = Number.isFinite(accumulator) ? Math.min(Math.max(0, accumulator), MAX_ACCUMULATOR_SEC) : 0;
  if (!game || !(stepSec > 0)) return 0;
  while (acc >= stepSec && game.state === 'playing') {
    game.tick(stepSec, controls);
    acc -= stepSec;
    consumeOneShotControls(controls);
  }
  return Math.max(0, acc);
}

/**
 * PERF-014: Compute normalized sub-tick interpolation factor alpha in [0, 1]
 * for smooth 90/120/144/240 Hz rendering between 60 Hz simulation steps.
 */
export function computeRenderAlpha(accumulator, stepSec = FIXED_STEP_SEC, snapToCurrent = false) {
  if (snapToCurrent || !Number.isFinite(accumulator) || !(stepSec > 0)) return 1;
  const raw = accumulator / stepSec;
  return raw <= 0 ? 0 : raw >= 1 ? 1 : raw;
}

/**
 * PERF-014: Interpolate 3D entity position with automatic teleport/respawn snap guard.
 */
export function interpolatePose(prev, curr, alpha, out = { x: 0, y: 0, z: 0 }, teleportDistSq = 36 * 36) {
  if (!curr) return out;
  if (!prev || alpha >= 0.9999) {
    out.x = curr.x;
    out.y = curr.y;
    out.z = curr.z;
    return out;
  }
  const dx = curr.x - prev.x;
  const dy = (curr.y ?? 0) - (prev.y ?? 0);
  const dz = curr.z - prev.z;
  if (dx * dx + dy * dy + dz * dz > teleportDistSq) {
    out.x = curr.x;
    out.y = curr.y;
    out.z = curr.z;
    return out;
  }
  const t = alpha <= 0 ? 0 : alpha;
  out.x = prev.x + dx * t;
  out.y = (prev.y ?? curr.y ?? 0) + dy * t;
  out.z = prev.z + dz * t;
  return out;
}

/**
 * PERF-014: Shortest-arc angular interpolation across the -PI/+PI seam.
 */
export function interpolateAngle(prevAngle, currAngle, alpha) {
  if (!Number.isFinite(prevAngle) || !Number.isFinite(currAngle) || alpha >= 0.9999) {
    return currAngle || 0;
  }
  const delta = Math.atan2(Math.sin(currAngle - prevAngle), Math.cos(currAngle - prevAngle));
  const raw = prevAngle + delta * (alpha <= 0 ? 0 : alpha);
  return Math.atan2(Math.sin(raw), Math.cos(raw));
}

/**
 * PERF-014: Sub-tick pose and camera-anchor interpolator that eliminates 60 Hz
 * beat judder on 90/120/144/240 Hz displays without mutating simulation state.
 */
export function createRenderInterpolator({ teleportDistSq = 36 * 36 } = {}) {
  let prevPlayer = null;
  let prevPlayer2 = null;
  let entityPoses = new WeakMap();

  function captureActorPose(actor, prevSlot) {
    if (!actor) return null;
    if (!prevSlot) {
      return { x: actor.x, y: actor.y ?? 0, z: actor.z, angle: actor.angle ?? 0, bank: actor.bank ?? 0, pitch: actor.pitch ?? 0 };
    }
    prevSlot.x = actor.x;
    prevSlot.y = actor.y ?? 0;
    prevSlot.z = actor.z;
    prevSlot.angle = actor.angle ?? 0;
    prevSlot.bank = actor.bank ?? 0;
    prevSlot.pitch = actor.pitch ?? 0;
    return prevSlot;
  }

  function sampleActorPose(actor, prevSlot, game, accumulator, stepSec, out) {
    if (!actor) return out;
    const snap = game.state !== 'playing' || (game.hitstopTimer ?? 0) > 0 || !prevSlot;
    const alpha = computeRenderAlpha(accumulator, stepSec, snap);
    interpolatePose(prevSlot, actor, alpha, out, teleportDistSq);
    const snappedByDist = out.x === actor.x && out.z === actor.z && alpha < 0.9999 && prevSlot && (prevSlot.x !== actor.x || prevSlot.z !== actor.z);
    if (snap || snappedByDist) {
      out.angle = actor.angle ?? 0;
      out.bank = actor.bank ?? 0;
      out.pitch = actor.pitch ?? 0;
    } else {
      out.angle = interpolateAngle(prevSlot.angle, actor.angle ?? 0, alpha);
      out.bank = prevSlot.bank + ((actor.bank ?? 0) - prevSlot.bank) * alpha;
      out.pitch = prevSlot.pitch + ((actor.pitch ?? 0) - prevSlot.pitch) * alpha;
    }
    return out;
  }

  function captureEntity(entity) {
    if (!entity || typeof entity !== 'object') return;
    let slot = entityPoses.get(entity);
    if (!slot) {
      slot = { x: 0, y: 0, z: 0, angle: 0 };
      entityPoses.set(entity, slot);
    }
    slot.x = entity.x ?? 0;
    slot.y = entity.y ?? 0;
    slot.z = entity.z ?? 0;
    slot.angle = entity.angle ?? 0;
  }

  return {
    reset() {
      prevPlayer = null;
      prevPlayer2 = null;
      entityPoses = new WeakMap();
    },
    captureBeforeStep(game) {
      if (!game?.player) return;
      prevPlayer = captureActorPose(game.player, prevPlayer);
      prevPlayer2 = game.player2 ? captureActorPose(game.player2, prevPlayer2) : null;
      const enemies = game.enemies || [];
      for (let i = 0; i < enemies.length; i++) captureEntity(enemies[i]);
      const shots = game.shots || [];
      for (let i = 0; i < shots.length; i++) captureEntity(shots[i]);
    },
    samplePlayer(game, accumulator, stepSec = FIXED_STEP_SEC, out = { x: 0, y: 0, z: 0, angle: 0, bank: 0, pitch: 0 }) {
      return sampleActorPose(game?.player, prevPlayer, game, accumulator, stepSec, out);
    },
    samplePlayer2(game, accumulator, stepSec = FIXED_STEP_SEC, out = { x: 0, y: 0, z: 0, angle: 0, bank: 0, pitch: 0 }) {
      return sampleActorPose(game?.player2, prevPlayer2, game, accumulator, stepSec, out);
    },
    sampleEntity(entity, game, accumulator, stepSec = FIXED_STEP_SEC, out = { x: 0, y: 0, z: 0, angle: 0 }) {
      if (!entity) return out;
      const prev = entity.previousPosition || entityPoses.get(entity);
      const snap = !game || game.state !== 'playing' || (game.hitstopTimer ?? 0) > 0 || !prev;
      const alpha = computeRenderAlpha(accumulator, stepSec, snap);
      interpolatePose(prev, entity, alpha, out, teleportDistSq);
      out.angle = snap ? (entity.angle ?? 0) : interpolateAngle(prev.angle ?? entity.angle ?? 0, entity.angle ?? 0, alpha);
      return out;
    },
    sampleCameraTarget(prevTarget, currTarget, alpha, out = { x: 0, y: 0, z: 0 }) {
      return interpolatePose(prevTarget, currTarget, alpha, out, teleportDistSq);
    },
  };
}

/**
 * PERF-014: Quantify frame-to-frame step delta variance on high-refresh-rate timelines.
 */
export function measureSubTickJitter(samples) {
  if (!Array.isArray(samples) || samples.length < 3) {
    return { count: 0, stepMean: 0, stepStdDev: 0, stepP95: 0 };
  }
  const deltas = new Array(samples.length - 1);
  let sum = 0;
  for (let i = 1; i < samples.length; i++) {
    const d = samples[i] - samples[i - 1];
    deltas[i - 1] = d;
    sum += d;
  }
  const mean = sum / deltas.length;
  let varSum = 0;
  for (let i = 0; i < deltas.length; i++) {
    const diff = deltas[i] - mean;
    varSum += diff * diff;
  }
  const sortedAbs = deltas.map((d) => Math.abs(d - mean)).sort((a, b) => a - b);
  return {
    count: deltas.length,
    stepMean: Number(mean.toFixed(6)),
    stepStdDev: Number(Math.sqrt(varSum / deltas.length).toFixed(6)),
    stepP95: Number(sortedAbs[Math.min(sortedAbs.length - 1, Math.floor(sortedAbs.length * 0.95))].toFixed(6)),
  };
}
