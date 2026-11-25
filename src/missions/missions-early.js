import { WORLD, clamp, dist } from '../config.js';
import { MISSION_REGISTRY } from './registry.js';
import { clearExpiredZoneLocks } from '../mission-overhaul.js';

/**
 * Zero-based campaign stage indices covered by early-campaign mission scripts
 * (Stage 1 Harbor Lights, Stage 2 Neon Crossing, Stage 4 Ember Ridge, Stage 5 Frostline).
 */
export const EARLY_MISSION_STAGES = Object.freeze([0, 1, 3, 4]);

const HARBOR_STAGE = 0;
const CANAL_STAGE = 1;
const CANYON_STAGE = 3;
const SNOW_STAGE = 4;

const HOT_LAUNCH_WINDOW_SECONDS = 1.8;
const MAX_FLIGHT_SCHOOL_PROMPTS = 3;
const TRAIN_TRIGGER_SECONDS = 20;
const TRAIN_WARNING_INTERVAL = 4.5;
const ROUTE_SHORTCUT_BONUS = 250;
const CANYON_CEILING_METERS = 22;
const CANYON_LOCK_THRESHOLD_SECONDS = 2.2;
const DEFAULT_SAM_SUPPRESS_SECONDS = 45;
const FROSTLINE_CYCLE_SECONDS = 20;
const FROSTLINE_WHITEOUT_START = 11;
const PENDULUM_MAX_ANGLE = 0.38;
const PENDULUM_SWING_ARM = 5.0;
const PENDULUM_MAX_OFFSET = 2.0;

const STAGE_SCRIPTS = {};
for (const stage of EARLY_MISSION_STAGES) {
  const reg = MISSION_REGISTRY[stage];
  if (!reg) continue;
  STAGE_SCRIPTS[stage] = Object.freeze({
    stage,
    id: reg.id,
    name: reg.name,
    mapKind: reg.mapKind,
    setPieceId: reg.setPiece?.id ?? null,
    title: reg.setPiece?.title ?? reg.name,
    trigger: reg.setPiece?.trigger ?? null,
    phases: Object.freeze([...(reg.setPiece?.phases ?? [])]),
  });
}

/**
 * Frozen metadata catalog for early-campaign mission set-pieces keyed by 0-based stage index.
 */
export const EARLY_MISSION_SCRIPTS = Object.freeze(STAGE_SCRIPTS);

function buildHarborState(game) {
  const vessel = MISSION_REGISTRY[HARBOR_STAGE]?.forwardVessel;
  return {
    hotLaunchWindow: HOT_LAUNCH_WINDOW_SECONDS,
    hotLaunchReady: false,
    maxFlightPrompts: MAX_FLIGHT_SCHOOL_PROMPTS,
    promptsShown: new Set(),
    promptHistory: [],
    bossPhase: resolveBossPhase(game),
    cutterReached: false,
    forwardVessel: vessel
      ? { ...vessel }
      : { id: 'forward-vessel', label: 'Coast Guard Cutter', kind: 'cutter', x: 92, y: 2.0, z: 54, radius: 11 },
  };
}

function buildCanalState() {
  return {
    trainSpeedMult: 1.0,
    baseTrainSpeedMult: 1.0,
    runawayTrainSpeedMult: 1.45,
    trainPressureActive: false,
    routeShortcutUnlocked: false,
    warningInterval: TRAIN_WARNING_INTERVAL,
    lastWarningAt: -Infinity,
    warningCount: 0,
  };
}

function buildCanyonState(game) {
  const regLinks = MISSION_REGISTRY[CANYON_STAGE]?.tacticalLinks;
  const suppressSeconds = game.tacticalLinks?.samSuppressSeconds
    ?? regLinks?.samSuppressSeconds
    ?? DEFAULT_SAM_SUPPRESS_SECONDS;
  const initialSam = game.samSuppressedTimer ?? 0;
  const initialRadar = game.radarSuppressedTimer ?? 0;
  return {
    ceilingMeters: CANYON_CEILING_METERS,
    lockThresholdSeconds: CANYON_LOCK_THRESHOLD_SECONDS,
    suppressSeconds,
    suppressRemaining: Math.max(0, initialSam, initialRadar),
    _prevSamTimer: initialSam,
    _prevRadarTimer: initialRadar,
    radarLockTimer: 0,
    radarLockProgress: 0,
    radarLocked: false,
    samEscalated: false,
  };
}

function buildSnowState() {
  return {
    pendulumAngle: 0,
    pendulumOmega: 0,
    pendulumOffset: { x: 0, z: 0 },
    whiteoutActive: false,
    visibilityScale: 1,
    windForce: 0,
    whiteoutPeriod: FROSTLINE_CYCLE_SECONDS,
    whiteoutWindowStart: FROSTLINE_WHITEOUT_START,
  };
}

const STAGE_BUILDERS = {
  [HARBOR_STAGE]: buildHarborState,
  [CANAL_STAGE]: buildCanalState,
  [CANYON_STAGE]: buildCanyonState,
  [SNOW_STAGE]: buildSnowState,
};

function resolveBossPhase(game) {
  if (game.bossDefeated || (game.boss && game.boss.hp <= 0)) return 'defeated';
  if (game.boss) {
    const maxHp = Math.max(1, game.boss.maxHp || 320);
    const ratio = clamp((game.boss.hp ?? maxHp) / maxHp, 0, 1);
    if (ratio <= 0.34) return 'phase_3';
    if (ratio <= 0.67) return 'phase_2';
    return 'phase_1';
  }
  if (game.bossSpawned) return 'inbound';
  return 'inactive';
}

function maybeShowFlightPrompt(game, slice, id, title, text) {
  if (slice.promptsShown.has(id) || slice.promptsShown.size >= slice.maxFlightPrompts) {
    return false;
  }
  slice.promptsShown.add(id);
  slice.promptHistory.push(id);
  game.emit?.('earlyFlightPrompt', {
    stage: slice.stage,
    id,
    title,
    text,
    index: slice.promptsShown.size,
    max: slice.maxFlightPrompts,
  });
  return true;
}

function updateHarborLights(game, slice) {
  if (!slice.hotLaunchReady && slice.elapsed >= slice.hotLaunchWindow) {
    slice.hotLaunchReady = true;
    if (slice.phase === 'hover_check') slice.phase = 'quay_jammer_clear';
    game.emit?.('earlyHotLaunchReady', {
      stage: HARBOR_STAGE,
      elapsed: slice.elapsed,
    });
  }

  if (slice.elapsed >= 0.4) {
    maybeShowFlightPrompt(
      game,
      slice,
      'hover_launch',
      'HOT LAUNCH READY',
      'Lift clear of South Quay and sweep toward the harbor beacons.'
    );
  }
  const departedQuay = Boolean(
    game.player && game.mission?.base && dist(game.player, game.mission.base) >= 12
  );
  if (slice.hotLaunchReady && (departedQuay || (game.rescuedCount ?? 0) > 0 || slice.elapsed >= 6.5)) {
    maybeShowFlightPrompt(
      game,
      slice,
      'winch_rescue',
      'WINCH EXTRACTION',
      'Hold steady above survivors to hoist them aboard before patrol arrives.'
    );
  }

  const nextBossPhase = resolveBossPhase(game);
  if (nextBossPhase !== slice.bossPhase) {
    slice.bossPhase = nextBossPhase;
    game.emit?.('earlyBossPhaseChanged', {
      stage: HARBOR_STAGE,
      bossPhase: nextBossPhase,
    });
  }

  if (slice.bossPhase !== 'inactive' || (game.rescuedCount ?? 0) > 0 || (game.cargo ?? 0) > 0 || slice.elapsed >= 18.0) {
    maybeShowFlightPrompt(
      game,
      slice,
      'cutter_exfil',
      'CUTTER EXFIL VECTOR',
      'Drop rescued crew at the Coast Guard Cutter once the patrol threat clears.'
    );
  }

  const allRescued = Array.isArray(game.rescues)
    && game.rescues.length > 0
    && game.rescues.every((r) => r.rescued);
  if (slice.bossPhase === 'defeated' || (allRescued && slice.hotLaunchReady)) {
    slice.phase = 'cutter_exfil';
  }

  if (game.player && slice.forwardVessel) {
    const radius = slice.forwardVessel.radius ?? 11;
    slice.cutterReached = dist(game.player, slice.forwardVessel) <= radius;
  }
}

function updateNeonCrossing(game, slice) {
  if (!slice.trainPressureActive && (slice.elapsed >= TRAIN_TRIGGER_SECONDS || (game.rescuedCount ?? 0) > 0)) {
    slice.trainPressureActive = true;
    if (!slice.routeShortcutUnlocked && slice.phase === 'rail_barricade_breach') {
      slice.phase = 'train_intercept';
    }
  }

  if (slice.routeShortcutUnlocked) {
    slice.trainSpeedMult = slice.baseTrainSpeedMult;
    slice.phase = 'viaduct_exfil';
    return;
  }

  if (!slice.trainPressureActive) return;

  slice.trainSpeedMult = slice.runawayTrainSpeedMult;
  const train = (game.rescues || []).find((r) => r.platform?.type === 'train');
  if (train && !slice.barricadeImpacted && (train.x ?? -76) >= 52) {
    slice.barricadeImpacted = true;
    train.escortStalledUntil = Math.max(train.escortStalledUntil || 0, (game.time || 0) + 4.0);
    game.emit?.('trainBarricadeImpact', {
      stage: CANAL_STAGE,
      x: train.x,
      y: train.y ?? 11.2,
      z: train.z ?? -21,
      text: 'SKYTRAIN HIT RAIL BARRICADE - BLAST BARRICADE TO CLEAR TRACK!',
    });
  }
  if (slice.elapsed - slice.lastWarningAt >= slice.warningInterval) {
    slice.lastWarningAt = slice.elapsed;
    slice.warningCount += 1;
    game.emit?.('runawayTrainWarning', {
      stage: CANAL_STAGE,
      warningCount: slice.warningCount,
      trainSpeedMult: slice.trainSpeedMult,
    });
  }
}

function clearCanyonRadarLock(game, slice) {
  slice.radarLockTimer = 0;
  slice.radarLockProgress = 0;
  slice.radarLocked = false;
  slice.samEscalated = false;
  if (game) game.samLock = 0;
}

function syncExternalRadarSuppression(game, slice, dt) {
  const samTimer = game.samSuppressedTimer ?? 0;
  const radarTimer = game.radarSuppressedTimer ?? 0;
  if (samTimer > slice._prevSamTimer) {
    slice.suppressRemaining = Math.max(slice.suppressRemaining, samTimer);
  }
  if (radarTimer > slice._prevRadarTimer) {
    slice.suppressRemaining = Math.max(slice.suppressRemaining, radarTimer);
  }
  slice.suppressRemaining = Math.max(0, slice.suppressRemaining - dt);
  slice._prevSamTimer = samTimer;
  slice._prevRadarTimer = radarTimer;
  return slice.suppressRemaining > 0;
}

function updateEmberRidge(game, slice, dt) {
  const suppressed = syncExternalRadarSuppression(game, slice, dt);
  const altitude = game.player?.y ?? 0;

  if (suppressed || altitude <= slice.ceilingMeters) {
    clearCanyonRadarLock(game, slice);
    if (!suppressed && game.bossSpawned) {
      slice.phase = 'ridgekeeper_ambush';
    } else {
      slice.phase = 'low_canyon_mask';
    }
    return;
  }

  slice.radarLockTimer = clamp(slice.radarLockTimer + dt, 0, slice.lockThresholdSeconds);
  slice.radarLockProgress = clamp(slice.radarLockTimer / slice.lockThresholdSeconds, 0, 1);
  game.samLock = Math.max(game.samLock ?? 0, slice.radarLockProgress);
  slice.phase = 'radar_dome_strike';

  if (slice.radarLockProgress >= 1 && !slice.radarLocked) {
    slice.radarLocked = true;
    slice.samEscalated = true;
    game.samLock = 1;
    game.emit?.('canyonRadarLock', {
      stage: CANYON_STAGE,
      altitude,
      ceilingMeters: slice.ceilingMeters,
    });
  }
}

function updateFrostlineWeather(game, slice) {
  const cyclePos = slice.elapsed % slice.whiteoutPeriod;
  const frontActive = game.weatherFront?.phase === 'active' || game.weatherFront?.active === true;
  const cycleActive = cyclePos >= slice.whiteoutWindowStart;
  const nextWhiteout = cycleActive || frontActive;

  if (nextWhiteout) {
    const span = Math.max(0.01, slice.whiteoutPeriod - slice.whiteoutWindowStart);
    const norm = cycleActive ? clamp((cyclePos - slice.whiteoutWindowStart) / span, 0, 1) : 0.5;
    const pulse = clamp(Math.sin(Math.PI * norm), 0.25, 1);
    const frontWind = frontActive
      ? Math.hypot(game.weatherFront?.windX || 0, game.weatherFront?.windZ || 0)
      : 0;
    slice.visibilityScale = Number((1 - 0.55 * pulse).toFixed(4));
    slice.windForce = Number((Math.max(3.4 + 5.6 * pulse, frontWind)).toFixed(4));
  } else {
    slice.visibilityScale = 1;
    slice.windForce = Number((0.7 * Math.abs(Math.sin(slice.elapsed * 0.45))).toFixed(4));
  }

  if (nextWhiteout !== slice.whiteoutActive) {
    slice.whiteoutActive = nextWhiteout;
    game.emit?.('frostlineWhiteout', {
      stage: SNOW_STAGE,
      active: nextWhiteout,
      visibilityScale: slice.visibilityScale,
      windForce: slice.windForce,
    });
  }
}

function updateFrostlinePendulum(game, slice, dt) {
  const subSteps = Math.max(1, Math.ceil(dt / 0.05));
  const stepDt = dt / subSteps;
  const gustScale = slice.whiteoutActive ? 1.0 : 0.2;
  let angle = slice.pendulumAngle;
  let omega = slice.pendulumOmega;

  for (let i = 0; i < subSteps; i++) {
    const t = slice.elapsed - dt + (i + 1) * stepDt;
    const gustDrive = gustScale * Math.sin(t * 1.45) + 0.045 * slice.windForce * Math.cos(t * 0.9);
    const accel = -4.2 * angle - 2.3 * omega + 1.05 * gustDrive;
    omega = clamp(omega + accel * stepDt, -1.5, 1.5);
    angle = clamp(angle + omega * stepDt, -PENDULUM_MAX_ANGLE, PENDULUM_MAX_ANGLE);
  }

  slice.pendulumAngle = angle;
  slice.pendulumOmega = omega;

  let offsetX = clamp(Math.sin(angle) * PENDULUM_SWING_ARM, -PENDULUM_MAX_OFFSET, PENDULUM_MAX_OFFSET);
  let offsetZ = clamp((1 - Math.cos(angle)) * 1.6, -0.8, 0.8);

  if (game.cableRescue) {
    offsetX = clamp(
      offsetX,
      WORLD.minX - game.cableRescue.x,
      WORLD.maxX - game.cableRescue.x
    );
    offsetZ = clamp(
      offsetZ,
      WORLD.minZ - game.cableRescue.z,
      WORLD.maxZ - game.cableRescue.z
    );
  }

  slice.pendulumOffset = { x: offsetX, z: offsetZ };
}

function updateFrostline(game, slice, dt) {
  updateFrostlineWeather(game, slice);
  updateFrostlinePendulum(game, slice, dt);

  if (slice.whiteoutActive) {
    slice.phase = 'whiteout_squall';
  } else if (game.cableRescue && game.player && dist(game.player, game.cableRescue) <= 18) {
    slice.phase = 'gondola_winch';
  } else {
    slice.phase = 'thermal_icing_warn';
  }
}

const STAGE_UPDATERS = {
  [HARBOR_STAGE]: updateHarborLights,
  [CANAL_STAGE]: updateNeonCrossing,
  [CANYON_STAGE]: updateEmberRidge,
  [SNOW_STAGE]: updateFrostline,
};

function clearBarricadeLocks(game) {
  if (!Array.isArray(game.zoneLocks) || game.zoneLocks.length === 0) return;
  let hasTargetIds = false;
  for (const lock of game.zoneLocks) {
    if (lock.kind === 'barricade' || lock.kind === 'fuel') {
      lock.cleared = true;
      if (Array.isArray(lock.targetIds)) hasTargetIds = true;
    }
  }
  if (hasTargetIds) {
    clearExpiredZoneLocks(game);
  }
}

/**
 * Initializes the early-campaign mission script state when `game.stage` is in
 * `EARLY_MISSION_STAGES` (`0, 1, 3, 4`) and `game.mission.mapKind` matches.
 *
 * @param {object|null} game
 * @returns {object|null} Active early mission slice state, or null if not applicable.
 */
export function initEarlyMissionSlice(game) {
  if (!game || !EARLY_MISSION_STAGES.includes(game.stage)) return null;
  const script = EARLY_MISSION_SCRIPTS[game.stage];
  if (!script) return null;
  if (game.mission?.mapKind && game.mission.mapKind !== script.mapKind) return null;

  const builder = STAGE_BUILDERS[game.stage];
  const slice = {
    active: true,
    stage: script.stage,
    id: script.id,
    name: script.name,
    mapKind: script.mapKind,
    setPieceId: script.setPieceId,
    title: script.title,
    phase: script.phases[0] ?? 'active',
    elapsed: 0,
    ...(builder ? builder(game) : {}),
  };

  game.earlyMissionSlice = slice;
  return slice;
}

/**
 * Advances active early-campaign set-piece mechanics by `dt` seconds.
 *
 * @param {object|null} game
 * @param {number} [dt=0]
 * @returns {object|null} Updated slice state, or null when inactive.
 */
export function updateEarlyMissionSlice(game, dt = 0) {
  const slice = game?.earlyMissionSlice;
  if (!slice?.active) return null;
  if (game.state && game.state !== 'playing') return slice;
  if (!Number.isFinite(dt) || dt <= 0) return slice;

  slice.elapsed += dt;
  const updater = STAGE_UPDATERS[slice.stage];
  if (updater) updater(game, slice, dt);
  return slice;
}

/**
 * Handles mission-coupled destructible triggers for early stages
 * (Stage 2 barricade/fuel route shortcut, Stage 4 radar/capacitor SAM suppression).
 *
 * @param {object|null} game
 * @param {object|null} [canister=null]
 * @returns {boolean} True when a mission link triggered.
 */
export function onEarlyMissionSubsystemDestroyed(game, canister = null) {
  const slice = game?.earlyMissionSlice;
  if (!slice?.active || !canister) return false;
  const kind = canister.kind || canister.type;

  if (slice.stage === CANAL_STAGE && (kind === 'barricade' || kind === 'fuel')) {
    if (slice.routeShortcutUnlocked) return false;
    slice.routeShortcutUnlocked = true;
    slice.trainSpeedMult = slice.baseTrainSpeedMult;
    slice.phase = 'viaduct_exfil';
    game.barricadeCleared = true;
    clearBarricadeLocks(game);
    game._addScore?.(ROUTE_SHORTCUT_BONUS);
    game.emit?.('earlyShortcutUnlocked', {
      stage: CANAL_STAGE,
      kind,
      canisterId: canister.id ?? null,
      bonus: ROUTE_SHORTCUT_BONUS,
    });
    return true;
  }

  if (slice.stage === CANYON_STAGE && (kind === 'radar' || kind === 'capacitor')) {
    const duration = slice.suppressSeconds
      ?? game.tacticalLinks?.samSuppressSeconds
      ?? DEFAULT_SAM_SUPPRESS_SECONDS;
    slice.suppressRemaining = Math.max(slice.suppressRemaining || 0, duration);
    game.samSuppressedTimer = Math.max(game.samSuppressedTimer ?? 0, duration);
    game.radarSuppressedTimer = Math.max(game.radarSuppressedTimer ?? 0, duration);
    slice._prevSamTimer = game.samSuppressedTimer;
    slice._prevRadarTimer = game.radarSuppressedTimer;
    clearCanyonRadarLock(game, slice);
    slice.phase = 'low_canyon_mask';
    game.emit?.('earlyRadarSuppressed', {
      stage: CANYON_STAGE,
      kind,
      canisterId: canister.id ?? null,
      duration,
    });
    return true;
  }

  return false;
}

const HUD_FIELDS = {
  [HARBOR_STAGE]: (slice) => ({
    hotLaunchReady: slice.hotLaunchReady,
    hotLaunchRemaining: Math.max(0, Number((slice.hotLaunchWindow - slice.elapsed).toFixed(2))),
    promptsShown: Array.from(slice.promptsShown),
    promptsCount: slice.promptsShown.size,
    maxFlightPrompts: slice.maxFlightPrompts,
    bossPhase: slice.bossPhase,
    cutterReached: slice.cutterReached,
  }),
  [CANAL_STAGE]: (slice) => ({
    trainSpeedMult: slice.trainSpeedMult,
    trainPressureActive: slice.trainPressureActive,
    routeShortcutUnlocked: slice.routeShortcutUnlocked,
    warningCount: slice.warningCount,
  }),
  [CANYON_STAGE]: (slice) => ({
    ceilingMeters: slice.ceilingMeters,
    radarLockTimer: slice.radarLockTimer,
    radarLockProgress: slice.radarLockProgress,
    radarLocked: slice.radarLocked,
    samEscalated: slice.samEscalated,
    radarSuppressed: slice.suppressRemaining > 0,
    suppressRemaining: Number(slice.suppressRemaining.toFixed(2)),
  }),
  [SNOW_STAGE]: (slice) => ({
    pendulumAngle: slice.pendulumAngle,
    pendulumOffset: { ...slice.pendulumOffset },
    whiteoutActive: slice.whiteoutActive,
    visibilityScale: slice.visibilityScale,
    windForce: slice.windForce,
  }),
};

/**
 * Returns a concise HUD snapshot for the active early-campaign mission slice,
 * or null when inactive.
 *
 * @param {object|null} game
 * @returns {object|null}
 */
export function getEarlyMissionHudState(game) {
  const slice = game?.earlyMissionSlice;
  if (!slice?.active) return null;

  const extra = HUD_FIELDS[slice.stage]?.(slice) ?? {};
  return {
    active: true,
    stage: slice.stage,
    id: slice.id,
    name: slice.name,
    mapKind: slice.mapKind,
    title: slice.title,
    phase: slice.phase,
    ...extra,
  };
}
