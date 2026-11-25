import { clamp, dist } from '../config.js';
import { clearExpiredZoneLocks } from '../mission-overhaul.js';

export const AFTERLIGHT_PHASES = Object.freeze({
  POWER_ON: 'power_on',
  GRID_BLACKOUT: 'grid_blackout',
  BLACKOUT_BOSS: 'blackout_boss',
});

export const AFTERLIGHT_BLACKOUT_DELAY = 18;
export const AFTERLIGHT_RESTORED_BLACKOUT = 0.2;
export const AFTERLIGHT_PYLON_STRIP_RATIO = 0.35;

function recordChoice(slice, choiceId, setPrimary = false) {
  if (!slice.tacticalChoicesCompleted.includes(choiceId)) {
    slice.tacticalChoicesCompleted.push(choiceId);
  }
  if (setPrimary || !slice.tacticalChoice) {
    slice.tacticalChoice = choiceId;
  }
}

function applyCapacitorWeakenToBoss(game, ratio = AFTERLIGHT_PYLON_STRIP_RATIO) {
  const scale = Math.max(0.1, 1 - ratio);
  game.capacitorWeakenedBoss = true;
  for (const e of game.enemies || []) {
    if (e.dead) continue;
    if (e.type === 'pylon' && !e._capWeakened) {
      e._capWeakened = true;
      e.hp = Math.max(1, Math.round(e.hp * scale));
      e.maxHp = Math.max(1, Math.round((e.maxHp || e.hp) * scale));
    }
    if (e.type === 'boss') {
      if (e.hardpoints?.length) {
        for (const part of e.hardpoints) {
          if (!part.broken && !part.dead && !part._capWeakened) {
            part._capWeakened = true;
            part.hp = Math.max(1, Math.round(part.hp * scale));
            part.maxHp = Math.max(1, Math.round((part.maxHp || part.hp) * scale));
          }
        }
      }
      if (!e._capExposedOnce) {
        e._capExposedOnce = true;
        e.exposedUntil = Math.max(e.exposedUntil || 0, (game.time || 0) + 2.5);
      }
    }
  }
}

function unlockCapacitorZones(game) {
  if (!game.zoneLocks?.length) return;
  for (let i = game.zoneLocks.length - 1; i >= 0; i--) {
    const lock = game.zoneLocks[i];
    if (lock.kind !== 'capacitor') continue;
    game.zoneLocks.splice(i, 1);
    const site = game.rescues?.[lock.siteIndex];
    const num = String(lock.siteIndex + 1).padStart(2, '0');
    game._addScore?.(200);
    game.emit?.('zoneUnlocked', {
      siteIndex: lock.siteIndex,
      x: site?.x ?? game.player?.x ?? 0,
      y: site?.y ?? 18,
      z: site?.z ?? game.player?.z ?? 0,
      text: `RESCUE ${num} SECTOR RESTORED · +200`,
    });
  }
}

function triggerBlackoutSurge(game, slice, triggeredBy) {
  if (slice.phase === AFTERLIGHT_PHASES.POWER_ON) {
    slice.phase = AFTERLIGHT_PHASES.GRID_BLACKOUT;
  }
  slice.triggeredBy ??= triggeredBy;
  if (!slice.powerRestored) {
    slice.targetBlackoutLevel = 1;
  }
  if (!slice.surgeEmitted) {
    slice.surgeEmitted = true;
    game.emit?.('blackoutSurge', {
      phase: slice.phase,
      triggeredBy: slice.triggeredBy,
      blackoutLevel: slice.blackoutLevel,
      targetBlackoutLevel: slice.targetBlackoutLevel,
      text: 'GRID BLACKOUT · DESTROY CAPACITOR, RESTORE POWER, OR EXFIL AT LIFEBOAT',
    });
  }
}

export function initAfterlightSlice(game) {
  if (!game || (game.stage !== 2 && game.mission?.mapKind !== 'islands')) {
    return null;
  }
  const forwardVessel = game.extractionZones?.forwardVessel
    ? { ...game.extractionZones.forwardVessel }
    : {
        id: 'forward-vessel',
        label: 'Afterlight Lifeboat Cutter',
        kind: 'lifeboat',
        x: 32,
        y: 1.8,
        z: -8,
        radius: 11,
      };
  const capacitors = (game.destructibles || []).filter((d) => !d.dead && d.kind === 'capacitor');
  for (const l of game.searchlights || []) {
    l.radarLinked = true;
    l.powered = true;
    l.rangeBoost = 1;
  }
  return {
    active: true,
    stage: game.stage ?? 2,
    mapKind: game.mission?.mapKind || 'islands',
    phase: AFTERLIGHT_PHASES.POWER_ON,
    blackoutLevel: 0,
    targetBlackoutLevel: 0,
    rampRate: 1.0,
    triggerTimeSeconds: AFTERLIGHT_BLACKOUT_DELAY,
    triggeredBy: null,
    surgeEmitted: false,
    substationDestroyed: false,
    powerRestored: false,
    lifeboatReached: false,
    tacticalChoice: null,
    tacticalChoicesCompleted: [],
    restoreProgress: 0,
    restoreDuration: 0.95,
    restoreRadius: 11.5,
    pylonStripRatio: AFTERLIGHT_PYLON_STRIP_RATIO,
    restoredBlackoutLevel: AFTERLIGHT_RESTORED_BLACKOUT,
    forwardVessel,
    substationAnchor: capacitors[0] ? { x: capacitors[0].x, z: capacitors[0].z } : { x: 38, z: -28 },
    searchlightsActive: (game.searchlights || []).length,
    searchlightsSuppressed: false,
  };
}

export function restoreAfterlightCapacitor(game, source = 'capacitor') {
  const slice = game?.afterlightSlice;
  if (!slice?.active || slice.powerRestored) return false;
  if (slice.phase === AFTERLIGHT_PHASES.POWER_ON) {
    triggerBlackoutSurge(game, slice, 'capacitor_restore');
  }
  slice.powerRestored = true;
  slice.restoreProgress = 1;
  slice.targetBlackoutLevel = slice.restoredBlackoutLevel;
  slice.blackoutLevel = slice.restoredBlackoutLevel;
  recordChoice(slice, 'capacitor_restored', true);

  const stripRatio = game.tacticalLinks?.pylonWeakenRatio ?? slice.pylonStripRatio;
  applyCapacitorWeakenToBoss(game, stripRatio);
  unlockCapacitorZones(game);
  clearExpiredZoneLocks(game);

  game.blackoutRadarDim = false;
  game.radarJammed = 0;
  game._addScore?.(250);
  game.emit?.('afterlightPowerRestored', {
    source,
    blackoutLevel: slice.blackoutLevel,
    pylonWeakenRatio: stripRatio,
    choice: 'capacitor_restored',
    text: 'GRID CAPACITOR RESTORED · BLACKOUT REDUCED & BOSS PYLONS STRIPPED 35%',
  });
  return true;
}

export function onAfterlightCapacitorDestroyed(game, canister = null) {
  const slice = game?.afterlightSlice;
  if (!slice?.active) return false;
  slice.substationDestroyed = true;
  recordChoice(slice, 'substation_destroyed', false);
  if (slice.phase === AFTERLIGHT_PHASES.POWER_ON) {
    triggerBlackoutSurge(game, slice, 'substation_destroyed');
  }
  const stripRatio = game.tacticalLinks?.pylonWeakenRatio ?? slice.pylonStripRatio;
  applyCapacitorWeakenToBoss(game, stripRatio);
  game.emit?.('afterlightSubstationDestroyed', {
    x: canister?.x ?? game.player?.x ?? 0,
    y: canister?.y ?? 17.5,
    z: canister?.z ?? game.player?.z ?? 0,
    pylonWeakenRatio: stripRatio,
    choice: 'substation_destroyed',
  });
  return true;
}

export function updateAfterlightSlice(game, dt = 0) {
  const slice = game?.afterlightSlice;
  if (!slice?.active) return null;
  if (game.state !== 'playing') return slice;

  const p = game.player;
  const bossActive = Boolean((game.boss && !game.boss.dead) || game.bossSpawned);
  const firstShelterRescued =
    (game.rescuedCount || 0) >= 1 ||
    (game.rescues || []).some(
      (r) =>
        r.status !== 'waiting' ||
        (r.remainingEvacuees ?? r.evacuees ?? 1) < (r.evacuees ?? 1)
    );

  if (slice.phase === AFTERLIGHT_PHASES.POWER_ON) {
    if (firstShelterRescued) {
      triggerBlackoutSurge(game, slice, 'first_rescue');
    } else if ((game.time || 0) >= slice.triggerTimeSeconds) {
      triggerBlackoutSurge(game, slice, 'timer_18s');
    } else if (bossActive) {
      triggerBlackoutSurge(game, slice, 'boss_spawn');
    }
  }

  if (bossActive && slice.phase !== AFTERLIGHT_PHASES.BLACKOUT_BOSS) {
    slice.phase = AFTERLIGHT_PHASES.BLACKOUT_BOSS;
    if (!slice.powerRestored) {
      slice.targetBlackoutLevel = 1;
    }
    game.emit?.('afterlightPhase', {
      phase: AFTERLIGHT_PHASES.BLACKOUT_BOSS,
      blackoutLevel: slice.blackoutLevel,
      text: 'BLACKOUT ENGAGED · FIGHT UNDER STROBES & RIM CONTRAST',
    });
  }

  if (dt > 0) {
    if (slice.blackoutLevel < slice.targetBlackoutLevel) {
      slice.blackoutLevel = Math.min(
        slice.targetBlackoutLevel,
        slice.blackoutLevel + dt * slice.rampRate
      );
    } else if (slice.blackoutLevel > slice.targetBlackoutLevel) {
      slice.blackoutLevel = Math.max(
        slice.targetBlackoutLevel,
        slice.blackoutLevel - dt * slice.rampRate * 1.5
      );
    }
  }
  slice.blackoutLevel = clamp(slice.blackoutLevel, 0, 1);

  // Radar-linked searchlights intensify in blackout when radar is alive and go dark when radar is suppressed/destroyed.
  const radarAlive = (game.destructibles || []).some((d) => !d.dead && d.kind === 'radar');
  const radarSuppressed = (game.radarSuppressedTimer ?? 0) > 0;
  const blackoutPhase = slice.phase !== AFTERLIGHT_PHASES.POWER_ON;
  let activeLights = 0;
  if (blackoutPhase && (!radarAlive || radarSuppressed)) {
    slice.searchlightsSuppressed = true;
    for (const l of game.searchlights || []) {
      if (l.radarLinked) {
        l.powered = false;
        l.alert = false;
        l.rangeBoost = 0;
      } else {
        activeLights++;
      }
    }
  } else {
    slice.searchlightsSuppressed = false;
    for (const l of game.searchlights || []) {
      l.powered = true;
      l.rangeBoost = blackoutPhase && l.radarLinked ? 1.18 : 1;
      activeLights++;
    }
  }
  slice.searchlightsActive = activeLights;

  if (!p) return slice;

  // Tactical Choice: Reach Stealth Lifeboat forward vessel off-grid.
  if (blackoutPhase && slice.forwardVessel) {
    const vessel = slice.forwardVessel;
    const reachRadius = Math.max(game.baseRadius || 10, vessel.radius || 11);
    if (dist(p, vessel) <= reachRadius && p.y <= 24) {
      if (!slice.lifeboatReached) {
        slice.lifeboatReached = true;
        recordChoice(slice, 'stealth_lifeboat', false);
        p.flareCd = 0;
        p.spotted = 0;
        p.flareActive = Math.max(p.flareActive || 0, 0.8);
        game._addScore?.(250);
        game.emit?.('afterlightLifeboat', {
          x: vessel.x,
          y: vessel.y,
          z: vessel.z,
          choice: 'stealth_lifeboat',
          text: 'STEALTH LIFEBOAT REACHED · OFF-GRID EXFIL & FLARES READY (+250)',
        });
      }
    }
  }

  // Tactical Choice: Restore power capacitor (hover close to intact capacitor or complete generator sling / beacon hack).
  if (blackoutPhase && !slice.powerRestored) {
    const nearCapacitor = (game.destructibles || []).some(
      (d) => !d.dead && d.kind === 'capacitor' && dist(p, d) <= slice.restoreRadius && p.y <= 26
    );
    const generatorDelivered = Boolean(game.slingMission?.kind === 'generator' && game.slingMission?.completed);
    const beaconHacked = (game.sensorBeacons || []).some((b) => b.hacked);
    if (generatorDelivered || beaconHacked) {
      restoreAfterlightCapacitor(game, generatorDelivered ? 'generator_sling' : 'sensor_beacon');
    } else if (nearCapacitor && dt > 0) {
      slice.restoreProgress = Math.min(1, slice.restoreProgress + dt / slice.restoreDuration);
      if (slice.restoreProgress >= 1) {
        restoreAfterlightCapacitor(game, 'capacitor_hover');
      }
    } else if (!nearCapacitor && dt > 0) {
      slice.restoreProgress = Math.max(0, slice.restoreProgress - dt * 0.45);
    }
  }

  return slice;
}

export function getAfterlightHudState(game) {
  const slice = game?.afterlightSlice;
  if (!slice?.active) return null;
  const pct = Math.round((slice.blackoutLevel ?? 0) * 100);
  return {
    active: true,
    stage: 2,
    id: 'afterlight_blackout',
    title: 'ISLAND BLACKOUT SURGE',
    phase: slice.phase,
    badge: slice.powerRestored ? 'GRID ONLINE' : `BLACKOUT ${pct}%`,
    label: slice.searchlightsSuppressed ? 'SPOTLIGHTS DARK' : 'SPOTLIGHTS SWEEPING',
    detail: slice.powerRestored
      ? 'Substation restored - searchlights offline'
      : 'Restore capacitor, deliver generator, or reach lifeboat',
    alertLevel: !slice.powerRestored && pct >= 60 ? 'caution' : 'clear',
    blackoutLevel: slice.blackoutLevel,
    powerRestored: slice.powerRestored,
    lifeboatReached: slice.lifeboatReached,
  };
}
