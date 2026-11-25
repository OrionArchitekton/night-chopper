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
