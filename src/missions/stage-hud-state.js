import { clamp } from '../config.js';
import { MISSION_REGISTRY, getMissionDefinition } from './registry.js';
import { getEarlyMissionHudState } from './missions-early.js';
import { getLateMissionHudState } from './missions-late.js';
import { getTenderCrossingHudState } from '../wildfire-tender-crossing.js';

function sanitizeCopy(value) {
  return String(value ?? '').replace(/[\u2013\u2014\u2015]/g, '-');
}

function resolveStageIndex(game) {
  if (!game || typeof game !== 'object') return null;
  if (Number.isInteger(game.stage) && game.stage >= 0 && game.stage < MISSION_REGISTRY.length) {
    return game.stage;
  }
  const byKind = getMissionDefinition(game.mission?.mapKind ?? game.mission?.id ?? game.mission?.name ?? '');
  return byKind ? byKind.index : null;
}

function buildEarlyNormalizedHud(stage, raw, reg) {
  if (stage === 0) {
    const ready = Boolean(raw.hotLaunchReady);
    const cutter = Boolean(raw.cutterReached);
    return {
      active: true,
      stage: 0,
      id: reg.id,
      title: sanitizeCopy(raw.title || reg.setPiece.title),
      phase: raw.phase || 'hover_check',
      badge: cutter ? 'CUTTER LOCKED' : ready ? 'CUTTER EXFIL' : 'HOT LAUNCH',
      label: raw.phase === 'cutter_exfil' ? 'EXFIL AT CUTTER [H]' : ready ? 'QUAY SWEEP LIVE' : 'SPOOLING ROTORS',
      detail: cutter
        ? 'Offload cabin crew on Coast Guard Cutter stern deck'
        : 'Rescue harbor crew or offload forward at Coast Guard Cutter',
      hudShape: 'circle',
      alertLevel: 'clear',
      urgent: false,
      progress: ready ? 1 : clamp(1 - (raw.hotLaunchRemaining ?? 0) / 1.8, 0, 1),
      raw,
    };
  }

  if (stage === 1) {
    const unlocked = Boolean(raw.routeShortcutUnlocked);
    const runaway = Boolean(raw.trainPressureActive && !unlocked);
    return {
      active: true,
      stage: 1,
      id: reg.id,
      title: sanitizeCopy(raw.title || reg.setPiece.title),
      phase: raw.phase || 'rail_barricade_breach',
      badge: unlocked ? 'VIADUCT OPEN' : runaway ? `EXPRESS ${(raw.trainSpeedMult ?? 1.45).toFixed(2)}X` : 'RAIL CORRIDOR',
      label: unlocked ? 'SHORTCUT CLEARED' : runaway ? 'RUNAWAY EXPRESS' : 'CANAL TRANSIT',
      detail: unlocked
        ? 'East viaduct barricade breached - direct exfil lane open'
        : 'Breach rail barricade or intercept skytrain before speed surge',
      hudShape: 'square',
      alertLevel: runaway ? 'caution' : 'clear',
      urgent: runaway,
      progress: unlocked ? 1 : runaway ? 0.65 : 0.25,
      raw,
    };
  }

  if (stage === 3) {
    const suppressed = Boolean(raw.radarSuppressed || (raw.suppressRemaining ?? 0) > 0);
    const locked = Boolean(raw.radarLocked);
    const lockProg = clamp(raw.radarLockProgress ?? 0, 0, 1);
    const ceiling = raw.ceilingMeters ?? 22;
    return {
      active: true,
      stage: 3,
      id: reg.id,
      title: sanitizeCopy(raw.title || reg.setPiece.title),
      phase: raw.phase || 'low_canyon_mask',
      badge: suppressed
        ? `SAM OFF ${Math.ceil(raw.suppressRemaining ?? 0)}S`
        : locked
          ? 'SAM LOCKED'
          : lockProg > 0.02
            ? `SAM LOCK ${Math.round(lockProg * 100)}%`
            : `CEILING ${ceiling}M`,
      label: suppressed
        ? 'RADAR SUPPRESSED'
        : lockProg > 0.02
          ? `DIVE BELOW ${ceiling}M`
          : 'CANYON MASK SAFE',
      detail: suppressed
        ? 'High canyon corridor open while radar dome is offline'
        : `Stay at or below ${ceiling}m rim or destroy radar dome`,
      hudShape: 'triangle',
      alertLevel: locked ? 'critical' : lockProg > 0.05 ? 'caution' : 'clear',
      urgent: !suppressed && (locked || lockProg > 0.25),
      progress: suppressed ? 1 : lockProg,
      raw,
    };
  }

  const whiteout = Boolean(raw.whiteoutActive);
  const visPct = Math.round(clamp(raw.visibilityScale ?? 1, 0.2, 1) * 100);
  return {
    active: true,
    stage: 4,
    id: reg.id,
    title: sanitizeCopy(raw.title || reg.setPiece.title),
    phase: raw.phase || 'thermal_icing_warn',
    badge: whiteout ? 'WHITEOUT SQUALL' : raw.phase === 'gondola_winch' ? 'GONDOLA WINCH' : 'FJORD CLEAR',
    label: whiteout ? `VISIBILITY ${visPct}%` : 'CABLEWAY ACTIVE',
    detail: whiteout
      ? `Crosswind ${(raw.windForce ?? 5).toFixed(1)} m/s - hold steady on cable beacons`
      : 'Match swinging gondola cabin or offload at Fjord Cutter',
    hudShape: 'triangle',
    alertLevel: whiteout ? 'caution' : 'clear',
    urgent: whiteout,
    progress: whiteout ? 1 - clamp(raw.visibilityScale ?? 0.5, 0, 1) : 0.5,
    raw,
  };
}

function buildAfterlightNormalizedHud(game, slice, reg) {
  const phase = slice.phase || 'power_on';
  const restored = Boolean(slice.powerRestored);
  const lifeboat = Boolean(slice.lifeboatReached);
  const levelPct = Math.round(clamp(slice.blackoutLevel ?? 0, 0, 1) * 100);
  const countdown = Math.max(0, Math.ceil((slice.triggerTimeSeconds ?? 18) - (game.time ?? 0)));
  return {
    active: true,
    stage: 2,
    id: reg.id,
    title: sanitizeCopy(reg.setPiece.title),
    phase,
    badge: restored
      ? 'GRID RESTORED'
      : lifeboat
        ? 'STEALTH EXFIL'
        : phase === 'power_on'
          ? 'GRID ONLINE'
          : 'GRID BLACKOUT',
    label: restored
      ? 'BOSS PYLONS -35%'
      : phase === 'power_on'
        ? `SURGE IN ${countdown}S`
        : `BLACKOUT ${levelPct}%`,
    detail: restored
      ? 'Capacitor online - searchlights calmed & boss pylons weakened'
      : 'Restore capacitor, strike radar, or exfil at Stealth Lifeboat',
    hudShape: 'diamond',
    alertLevel: phase !== 'power_on' && !restored ? 'caution' : 'clear',
    urgent: phase === 'blackout_boss' && !restored,
    progress: restored ? 1 : clamp(slice.restoreProgress ?? slice.blackoutLevel ?? 0, 0, 1),
    raw: { ...slice },
  };
}

/**
 * Unified 10-stage Mission Mechanic HUD selector reconciling earlyMissionSlice/earlySlice,
 * afterlightSlice/afterlight, lateMissionSlice/lateSlice, and Stage 8 tender-crossing HUD state.
 */
export function getMissionSliceHudState(game) {
  const stage = resolveStageIndex(game);
  if (stage === null) return null;
  const reg = MISSION_REGISTRY[stage];
  if (!reg) return null;

  // Stages 1, 2, 4, 5 (0, 1, 3, 4)
  if (stage === 0 || stage === 1 || stage === 3 || stage === 4) {
    const early = game.earlyMissionSlice ?? game.earlySlice ?? null;
    if (!early?.active) return null;
    const raw = getEarlyMissionHudState({ ...game, earlyMissionSlice: early }) ?? early;
    return buildEarlyNormalizedHud(stage, raw, reg);
  }

  // Stage 3 Afterlight (2)
  if (stage === 2) {
    const afterlight = game.afterlightSlice ?? game.afterlight ?? null;
    if (!afterlight?.active) return null;
    return buildAfterlightNormalizedHud(game, afterlight, reg);
  }

  // Stages 6..10 (5..9)
  const late = game.lateMissionSlice ?? game.lateSlice ?? null;
  if (!late?.active) return null;
  const rawLate = getLateMissionHudState({ ...game, lateMissionSlice: late });
  if (!rawLate) return null;

  let badge = sanitizeCopy(rawLate.badge);
  let label = sanitizeCopy(rawLate.label);
  let detail = sanitizeCopy(rawLate.detail);
  let urgent = rawLate.alertLevel === 'critical';
  let progress = 0;

  if (stage === 5) {
    progress = late.breachGateOpen ? 1 : 0;
  } else if (stage === 6) {
    progress = late.floodgateCleared
      ? 1
      : clamp(((late.floodCrestY ?? 1.5) - 1.5) / Math.max(0.1, (late.floodMaxCrestY ?? 9.5) - 1.5), 0, 1);
    urgent = urgent || late.floodPhase === 'rising' || late.floodPhase === 'crest';
  } else if (stage === 7) {
    progress = clamp(late.tenderProgress ?? 0, 0, 1);
    const hazard = (game.mapHazards || []).find(h => h?.tenderCrossing || h?.kind === 'thermal' || h?.type === 'fire');
    const tender = (game.rescues || []).find(r => r?.platform?.type === 'convoy');
    const tenderHud = hazard && tender ? getTenderCrossingHudState(hazard, tender, game.time ?? 0) : null;
    if (tenderHud?.active) {
      rawLate.tenderCrossing = tenderHud;
      if (tenderHud.corridorOpen) {
        badge = sanitizeCopy(tenderHud.badge);
      }
      detail = sanitizeCopy(`${tenderHud.badge}: ${tenderHud.label}`);
    }
  } else if (stage === 8) {
    progress = clamp((late.convoyIntegrity ?? 100) / 100, 0, 1);
    if (late.empCycle === 'telegraph') {
      // Stage 9 GAME-03 safe low-lagoon pocket alignment ([5.0m, 16.5m])
      detail = 'Dive <=16.5m lagoon pocket, Shield [Q], or Flare [X]';
      urgent = true;
    } else if (late.empCycle === 'pulse') {
      urgent = true;
    }
  } else if (stage === 9) {
    progress = late.hotExtractionUnlocked
      ? 1
      : late.calderaPhase === 'tempest_dreadnought'
        ? 0.75
        : late.calderaPhase === 'conduit_vent_run'
          ? 0.45
          : 0.15;
  }

  return {
    active: true,
    stage,
    id: reg.id,
    title: sanitizeCopy(rawLate.title || reg.setPiece.title),
    phase: rawLate.phase,
    badge,
    label,
    detail,
    hudShape: rawLate.shapeHint || 'diamond',
    alertLevel: rawLate.alertLevel || 'clear',
    urgent,
    progress,
    raw: rawLate,
  };
}
