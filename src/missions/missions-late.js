import { clamp, dist } from '../config.js';
import { clearExpiredZoneLocks } from '../mission-overhaul.js';

export const LATE_MISSION_STAGES = Object.freeze([5, 6, 7, 8, 9]);

const MAP_KIND_TO_LATE_STAGE = Object.freeze({
  citadel: 5,
  rain: 6,
  wildfire: 7,
  glacier: 8,
  volcano: 9,
});

export const LATE_MISSION_SCRIPTS = Object.freeze({
  5: Object.freeze({
    stage: 5,
    id: 'dawn-citadel',
    name: 'Dawn Citadel',
    mapKind: 'citadel',
    setPieceId: 'citadel-breach',
    title: 'Citadel Breach & Armor Pylons',
    bossName: 'Daybreak',
    phases: Object.freeze(['outer_flak_ring', 'capacitor_breach', 'terrace_assault']),
    hudShape: 'diamond',
  }),
  6: Object.freeze({
    stage: 6,
    id: 'rainfall-basin',
    name: 'Rainfall Basin',
    mapKind: 'rain',
    setPieceId: 'spillway-surge',
    title: 'Spillway Flood Surge Cycle',
    bossName: 'Downpour',
    phases: Object.freeze(['sluice_alarm', 'urgent_low_pad_evac', 'downpour_storm']),
    hudShape: 'triangle',
  }),
  7: Object.freeze({
    stage: 7,
    id: 'wildfire-reach',
    name: 'Wildfire Reach',
    mapKind: 'wildfire',
    setPieceId: 'wildfire-tender-escort',
    title: 'Firebreak Tender Escort',
    bossName: 'Firebrand',
    phases: Object.freeze(['east_road_linkup', 'bridge_fireline_cool', 'firebrand_pursuit']),
    hudShape: 'square',
  }),
  8: Object.freeze({
    stage: 8,
    id: 'polar-crown',
    name: 'Polar Crown',
    mapKind: 'glacier',
    setPieceId: 'polar-icebreaker',
    title: 'Icebreaker Convoy & Borealis EMP',
    bossName: 'Borealis',
    phases: Object.freeze(['calving_trench_escort', 'whiteout_beacon_nav', 'borealis_emp_pulse']),
    hudShape: 'diamond',
  }),
  9: Object.freeze({
    stage: 9,
    id: 'stormbreak-caldera',
    name: 'Stormbreak Caldera',
    mapKind: 'volcano',
    setPieceId: 'caldera-finale',
    title: '3-Phase Caldera Finale',
    bossName: 'Tempest',
    phases: Object.freeze(['outer_flak_net', 'conduit_vent_run', 'tempest_dreadnought']),
    hudShape: 'diamond',
  }),
});

function resolveLateStage(game) {
  if (!game || typeof game !== 'object') return null;
  if (Number.isInteger(game.stage)) {
    return LATE_MISSION_STAGES.includes(game.stage) ? game.stage : null;
  }
  const mapKind = game.mission?.mapKind;
  if (typeof mapKind === 'string' && Object.hasOwn(MAP_KIND_TO_LATE_STAGE, mapKind)) {
    return MAP_KIND_TO_LATE_STAGE[mapKind];
  }
  return null;
}

function getBoss(game) {
  if (game.boss && !game.boss.dead) return game.boss;
  return (game.enemies || []).find((e) => !e.dead && e.type === 'boss') || null;
}

function removeLocksByPredicate(game, predicate, emitMessage = null) {
  if (!Array.isArray(game.zoneLocks) || game.zoneLocks.length === 0) return 0;
  let removed = 0;
  for (let i = game.zoneLocks.length - 1; i >= 0; i--) {
    const lock = game.zoneLocks[i];
    if (!predicate(lock)) continue;
    game.zoneLocks.splice(i, 1);
    removed += 1;
    if (emitMessage) {
      const site = game.rescues?.[lock.siteIndex];
      const num = String((lock.siteIndex ?? 0) + 1).padStart(2, '0');
      game.emit?.('zoneUnlocked', {
        siteIndex: lock.siteIndex,
        x: site?.x ?? game.player?.x ?? 0,
        y: site?.y ?? 18,
        z: site?.z ?? game.player?.z ?? 0,
        text: emitMessage(num, lock),
      });
    }
  }
  return removed;
}

function stripPylonsAndHardpoints(game, ratio = 0.35) {
  const scale = Math.max(0.1, 1 - ratio);
  game.capacitorWeakenedBoss = true;
  for (const e of game.enemies || []) {
    if (e.dead) continue;
    if (e.type === 'pylon' && !e._capWeakened) {
      e._capWeakened = true;
      e.hp = Math.max(1, Math.round(e.hp * scale));
      e.maxHp = Math.max(1, Math.round((e.maxHp || e.hp) * scale));
    }
    if (e.type === 'boss' && Array.isArray(e.hardpoints)) {
      for (const part of e.hardpoints) {
        if (!part.broken && !part.dead && !part._capWeakened) {
          part._capWeakened = true;
          part.hp = Math.max(1, Math.round(part.hp * scale));
          part.maxHp = Math.max(1, Math.round((part.maxHp || part.hp) * scale));
        }
      }
    }
  }
}

function spawnArmorPylonForBoss(game, boss, angle, weakened) {
  const radius = 18;
  const px = clamp((boss.x ?? 0) + Math.cos(angle) * radius, -90, 90);
  const pz = clamp((boss.z ?? 0) + Math.sin(angle) * radius, -76, 76);
  let pylon = null;
  if (typeof game.spawnEnemy === 'function') {
    pylon = game.spawnEnemy(px, pz, 'pylon');
  } else {
    if (!Array.isArray(game.enemies)) game.enemies = [];
    pylon = {
      id: (game.nextId = (game.nextId || 1) + 1),
      type: 'pylon',
      x: px,
      y: clamp((boss.y ?? 18) - 1, 14, 24),
      z: pz,
      hp: 55,
      maxHp: 55,
      r: 2.4,
      dead: false,
      age: 0,
    };
    game.enemies.push(pylon);
  }
  if (!pylon) return null;
  pylon.bossId = boss.id ?? null;
  pylon.armorPylon = true;
  if (weakened && !pylon._capWeakened) {
    pylon._capWeakened = true;
    const ratio = game.tacticalLinks?.pylonWeakenRatio ?? 0.35;
    pylon.hp = Math.max(1, Math.round(pylon.hp * Math.max(0.1, 1 - ratio)));
    pylon.maxHp = Math.max(1, Math.round((pylon.maxHp || pylon.hp) * Math.max(0.1, 1 - ratio)));
  }
  return pylon;
}

function openCitadelBreachGate(game, slice, triggerKind = 'barricade') {
  if (slice.breachGateOpen) return false;
  slice.breachGateOpen = true;
  slice.breachTriggerKind = triggerKind;
  if (slice.phase === 'outer_flak_ring') {
    slice.phase = 'capacitor_breach';
  }
  slice.innerBastionUnlocked = true;
  const unlockedCount = removeLocksByPredicate(
    game,
    (lock) =>
      lock.kind === 'citadel_breach' ||
      lock.kind === 'barricade' ||
      lock.kind === 'capacitor' ||
      lock.siteIndex === slice.innerBastionSiteIndex,
    (num) => `INNER BASTION RESCUE ${num} BREACHED`
  );
  clearExpiredZoneLocks?.(game);
  stripPylonsAndHardpoints(game, game.tacticalLinks?.pylonWeakenRatio ?? 0.35);
  game._addScore?.(200);
  game.emit?.('lateMissionBreach', {
    stage: 5,
    triggerKind,
    breachGateOpen: true,
    unlockedCount,
    text: 'CITADEL BREACH GATE OPEN - INNER BASTION UNLOCKED (+200)',
  });
  return true;
}

function clearRainfallFloodgate(game, slice, triggerKind = 'capacitor') {
  if (slice.floodgateCleared) return false;
  slice.floodgateCleared = true;
  slice.floodWarningSeconds = 0;
  slice.floodCrestY = slice.floodBaseY;
  slice.floodPhase = 'receding';
  slice.submergedSiteIndices = [];
  removeLocksByPredicate(
    game,
    (lock) => lock.kind === 'flood_surge',
    (num) => `RESCUE ${num} DRAINED & OPEN`
  );
  clearExpiredZoneLocks?.(game);
  game._addScore?.(200);
  game.emit?.('lateMissionFloodCleared', {
    stage: 6,
    triggerKind,
    floodgateCleared: true,
    floodCrestY: slice.floodCrestY,
    text: 'FLOODGATE CAPACITOR CLEARED - BASIN SURGE RECEDING (+200)',
  });
  return true;
}

function unlockWildfireRefuge(game, slice, source = 'tender_escort') {
  if (slice.smokeWallCleared && slice.shieldedRefugeUnlocked) return false;
  slice.smokeWallCleared = true;
  slice.shieldedRefugeUnlocked = true;
  slice.tenderProgress = 1;
  slice.tenderStatus = 'arrived';
  removeLocksByPredicate(
    game,
    (lock) =>
      lock.kind === 'smoke_wall' ||
      lock.kind === 'firebreak_refuge' ||
      (slice.refugeSiteIndex != null && lock.siteIndex === slice.refugeSiteIndex),
    (num) => `SHIELDED REFUGE ${num} OPEN`
  );
  clearExpiredZoneLocks?.(game);
  for (const fb of game.firebreakStates || []) {
    if (!fb.resolved) {
      fb.cooledUntil = Math.max(fb.cooledUntil || 0, (game.time || 0) + 25);
    }
  }
  game._addScore?.(300);
  game.emit?.('lateMissionSmokeCleared', {
    stage: 7,
    source,
    smokeWallCleared: true,
    shieldedRefugeUnlocked: true,
    text: 'FOAM TENDER CLEARED SMOKE WALL - SHIELDED REFUGE OPEN (+300)',
  });
  return true;
}

function advanceCalderaPhase(game, slice, nextPhase, message) {
  if (slice.calderaPhase === nextPhase) return false;
  slice.calderaPhase = nextPhase;
  slice.phase = nextPhase;
  game.emit?.('lateMissionCalderaPhase', {
    stage: 9,
    calderaPhase: nextPhase,
    text: message,
  });
  return true;
}

export function initLateMissionSlice(game) {
  const stage = resolveLateStage(game);
  if (stage === null) {
    if (game && typeof game === 'object') {
      game.lateMissionSlice = null;
    }
    return null;
  }

  const script = LATE_MISSION_SCRIPTS[stage];
  const baseSlice = {
    active: true,
    stage,
    id: script.id,
    name: script.name,
    mapKind: script.mapKind,
    setPieceId: script.setPieceId,
    title: script.title,
    bossName: script.bossName,
    phase: script.phases[0],
    phases: [...script.phases],
    hudShape: script.hudShape,
    bossEngaged: false,
  };

  let slice = baseSlice;

  if (stage === 5) {
    const rescues = game.rescues || [];
    const innerBastionSiteIndex = rescues.length >= 2 ? rescues.length - 2 : 0;
    slice = {
      ...baseSlice,
      breachGateOpen: false,
      breachTriggerKind: null,
      innerBastionSiteIndex,
      innerBastionUnlocked: false,
      pylonCooldown: 12,
      pylonRegenInterval: 12,
      pylonWeakenedInterval: 15,
      armorPylonsRestored: 0,
      maxPylonRestores: 3,
      armorPylonsObserved: false,
    };
  } else if (stage === 6) {
    slice = {
      ...baseSlice,
      floodPhase: 'low',
      floodCycleTimer: 0,
      floodLowSeconds: 12,
      floodRisingSeconds: 8,
      floodCrestSeconds: 10,
      floodRecedingSeconds: 6,
      floodWarningSeconds: 0,
      floodBaseY: 1.5,
      floodMaxCrestY: 9.5,
      floodCrestY: 1.5,
      floodgateCleared: false,
      submergedSiteIndices: [],
      floodWavesCount: 0,
    };
  } else if (stage === 7) {
    const rescues = game.rescues || [];
    const convoySite = rescues.find((r) => r.platform?.type === 'convoy') || null;
    const refugeSiteIndex =
      rescues.length >= 6 ? Math.min(8, rescues.length - 2) : Math.max(0, rescues.length - 1);
    slice = {
      ...baseSlice,
      tenderProgress: 0,
      tenderStatus: 'escorting',
      tenderRate: 0.05,
      escortRadius: 34,
      pauseRadius: 60,
      tenderSuppressed: false,
      tenderSuppressedManual: false,
      smokeWallCleared: false,
      shieldedRefugeUnlocked: false,
      refugeSiteIndex,
      tenderSiteIndex: convoySite?.index ?? Math.max(0, rescues.length - 1),
    };
  } else if (stage === 8) {
    slice = {
      ...baseSlice,
      convoyIntegrity: 100,
      convoyMaxIntegrity: 100,
      convoyCompromised: false,
      convoyGuarded: false,
      empCycle: 'idle',
      empCycleTimer: 0,
      empInterval: 14,
      empTelegraphSeconds: 3.0,
      empPulseSeconds: 1.2,
      empRadius: 42,
      empSafeCeilingY: 27,
      empWavesCount: 0,
      empCounteredCount: 0,
      empPulseHit: false,
      empSafeUntil: 0,
      empOrigin: { x: 0, z: -40 },
    };
  } else if (stage === 9) {
    const destructibles = game.destructibles || [];
    const initialRadars = destructibles.filter((d) => !d.dead && d.kind === 'radar').length;
    const initialFlak = (game.enemies || []).filter((e) => !e.dead && e.type === 'flak').length;
    slice = {
      ...baseSlice,
      calderaPhase: 'outer_flak_net',
      outerFlakTotal: Math.max(1, initialRadars + initialFlak),
      outerRadarsCleared: 0,
      outerFlakCleared: 0,
      outerNetCleared: false,
      conduitsCleared: 0,
      conduitRunComplete: false,
      tempestEngaged: false,
      tempestDefeated: false,
      hotExtractionUnlocked: false,
      hotExtractionActive: false,
      hotExtractionCompleted: false,
      _seenDeadDestructibleIds: new Set(),
      _seenDeadFlakIds: new Set(),
    };
  }

  game.lateMissionSlice = slice;
  return slice;
}

function updateStage6Citadel(game, slice, dt) {
  const deadBreachCanister = (game.destructibles || []).find(
    (d) => d.dead && (d.kind === 'barricade' || d.kind === 'capacitor')
  );
  if (deadBreachCanister && !slice.breachGateOpen) {
    openCitadelBreachGate(game, slice, deadBreachCanister.kind);
  }

  const boss = getBoss(game);
  if (!boss) return;

  slice.bossEngaged = true;
  slice.phase = 'terrace_assault';

  const activePylons = (game.enemies || []).filter(
    (e) => !e.dead && e.type === 'pylon' && (e.bossId == null || e.bossId === boss.id)
  );
  const regenInterval =
    slice.breachGateOpen || game.capacitorWeakenedBoss
      ? slice.pylonWeakenedInterval
      : slice.pylonRegenInterval;

  if (activePylons.length > 0) {
    slice.armorPylonsObserved = true;
    slice.pylonCooldown = regenInterval;
    return;
  }

  if (game.bossShieldStripped || slice.armorPylonsRestored >= slice.maxPylonRestores) {
    return;
  }

  if (dt > 0) {
    slice.pylonCooldown = Math.max(0, slice.pylonCooldown - dt);
  }
  if (slice.pylonCooldown <= 0) {
    const count = slice.breachGateOpen || game.capacitorWeakenedBoss ? 1 : 2;
    const weakened = Boolean(slice.breachGateOpen || game.capacitorWeakenedBoss);
    const spawnedIds = [];
    for (let i = 0; i < count; i++) {
      const angle = (slice.armorPylonsRestored + 1) * 1.1 + i * Math.PI;
      const pylon = spawnArmorPylonForBoss(game, boss, angle, weakened);
      if (pylon) spawnedIds.push(pylon.id);
    }
    slice.armorPylonsRestored += 1;
    slice.pylonCooldown = regenInterval;
    game.emit?.('lateMissionPylonsRestored', {
      stage: 5,
      armorPylonsRestored: slice.armorPylonsRestored,
      pylonCooldown: slice.pylonCooldown,
      pylonIds: spawnedIds,
      text: 'DAYBREAK IRONCLAD ARMOR PYLONS REGENERATED',
    });
  }
}

function syncFloodZoneLocks(game, slice, locked) {
  if (!Array.isArray(game.zoneLocks)) game.zoneLocks = [];
  if (!locked) {
    slice.submergedSiteIndices = [];
    removeLocksByPredicate(game, (lock) => lock.kind === 'flood_surge');
    return;
  }
  const rescues = game.rescues || [];
  const nextSubmerged = [];
  for (let i = 0; i < rescues.length; i++) {
    const site = rescues[i];
    if (!site || site.status !== 'waiting' || site.platform) continue;
    const y = site.y ?? 0;
    if (y <= slice.floodCrestY) {
      const idx = site.index ?? i;
      nextSubmerged.push(idx);
      const alreadyLocked = game.zoneLocks.some(
        (lock) => lock.siteIndex === idx && lock.kind === 'flood_surge'
      );
      if (!alreadyLocked) {
        game.zoneLocks.push({
          siteIndex: idx,
          kind: 'flood_surge',
          targetIds: [],
          persistent: true,
          label: 'SUBMERGED LZ - DESTROY CAPACITOR',
        });
      }
    }
  }
  slice.submergedSiteIndices = nextSubmerged;
}

function stepRainfallCycle(game, slice, dt, boss) {
  let remaining = dt;
  let guard = 0;
  while (guard++ < 8) {
    if (slice.floodPhase === 'low') {
      const need = slice.floodLowSeconds - slice.floodCycleTimer;
      if (remaining < need) {
        slice.floodCycleTimer += remaining;
        slice.floodCrestY = slice.floodBaseY;
        slice.floodWarningSeconds = 0;
        syncFloodZoneLocks(game, slice, false);
        break;
      }
      remaining -= Math.max(0, need);
      slice.floodPhase = 'rising';
      slice.floodCycleTimer = 0;
      slice.floodWarningSeconds = slice.floodRisingSeconds;
      if (!boss) slice.phase = 'sluice_alarm';
      game.emit?.('lateMissionFloodWarning', {
        stage: 6,
        floodPhase: 'rising',
        floodWarningSeconds: slice.floodWarningSeconds,
        text: 'SPILLWAY SURGE SIREN - FLOODWATERS RISING IN 8S',
      });
      if (remaining <= 0) break;
    } else if (slice.floodPhase === 'rising') {
      const need = slice.floodRisingSeconds - slice.floodCycleTimer;
      if (remaining < need) {
        slice.floodCycleTimer += remaining;
        slice.floodWarningSeconds = Math.max(0, slice.floodRisingSeconds - slice.floodCycleTimer);
        const ratio = clamp(slice.floodCycleTimer / Math.max(0.01, slice.floodRisingSeconds), 0, 1);
        slice.floodCrestY = slice.floodBaseY + (slice.floodMaxCrestY - slice.floodBaseY) * ratio;
        break;
      }
      remaining -= Math.max(0, need);
      slice.floodPhase = 'crest';
      slice.floodCycleTimer = 0;
      slice.floodWarningSeconds = 0;
      slice.floodCrestY = slice.floodMaxCrestY;
      slice.floodWavesCount += 1;
      if (!boss) slice.phase = 'urgent_low_pad_evac';
      syncFloodZoneLocks(game, slice, true);
      game.emit?.('lateMissionFloodCrest', {
        stage: 6,
        floodPhase: 'crest',
        floodCrestY: slice.floodCrestY,
        submergedSiteIndices: [...slice.submergedSiteIndices],
        text: 'FLOOD CREST - LOW PADS SUBMERGED UNLESS CAPACITOR CLEARED',
      });
      if (remaining <= 0) break;
    } else if (slice.floodPhase === 'crest') {
      const need = slice.floodCrestSeconds - slice.floodCycleTimer;
      if (remaining < need) {
        slice.floodCycleTimer += remaining;
        slice.floodCrestY = slice.floodMaxCrestY;
        slice.floodWarningSeconds = 0;
        syncFloodZoneLocks(game, slice, true);
        break;
      }
      remaining -= Math.max(0, need);
      slice.floodPhase = 'receding';
      slice.floodCycleTimer = 0;
      syncFloodZoneLocks(game, slice, false);
      game.emit?.('lateMissionFloodReceding', {
        stage: 6,
        floodPhase: 'receding',
        text: 'SURGE RECEDING - LOW LZS REOPENING',
      });
      if (remaining <= 0) break;
    } else if (slice.floodPhase === 'receding') {
      const need = slice.floodRecedingSeconds - slice.floodCycleTimer;
      if (remaining < need) {
        slice.floodCycleTimer += remaining;
        const ratio = clamp(slice.floodCycleTimer / Math.max(0.01, slice.floodRecedingSeconds), 0, 1);
        slice.floodCrestY =
          slice.floodMaxCrestY - (slice.floodMaxCrestY - slice.floodBaseY) * ratio;
        syncFloodZoneLocks(game, slice, false);
        break;
      }
      remaining -= Math.max(0, need);
      slice.floodPhase = 'low';
      slice.floodCycleTimer = 0;
      slice.floodCrestY = slice.floodBaseY;
      syncFloodZoneLocks(game, slice, false);
      if (remaining <= 0) break;
    }
  }
}

function updateStage7Rainfall(game, slice, dt) {
  const deadFloodCanister = (game.destructibles || []).find(
    (d) => d.dead && (d.kind === 'capacitor' || d.kind === 'radar')
  );
  if (deadFloodCanister && !slice.floodgateCleared) {
    clearRainfallFloodgate(game, slice, deadFloodCanister.kind);
  }

  const boss = getBoss(game);
  if (boss) {
    slice.bossEngaged = true;
    slice.phase = 'downpour_storm';
  }

  if (slice.floodgateCleared) {
    slice.floodPhase = 'low';
    slice.floodWarningSeconds = 0;
    slice.floodCrestY = slice.floodBaseY;
    syncFloodZoneLocks(game, slice, false);
    return;
  }

  stepRainfallCycle(game, slice, dt, boss);
}

function updateStage8Wildfire(game, slice, dt) {
  const deadClearance = (game.destructibles || []).find(
    (d) => d.dead && (d.kind === 'flak' || d.kind === 'capacitor' || d.kind === 'barricade')
  );
  if (deadClearance && !slice._clearanceBoosted) {
    slice._clearanceBoosted = true;
    slice.tenderSuppressedManual = false;
  }

  const boss = getBoss(game);
  if (boss) {
    slice.bossEngaged = true;
    slice.phase = 'firebrand_pursuit';
  } else if (slice.tenderProgress >= 0.45 && !slice.smokeWallCleared) {
    slice.phase = 'bridge_fireline_cool';
  }

  if (slice.smokeWallCleared) {
    slice.tenderStatus = 'arrived';
    slice.tenderProgress = 1;
    return;
  }

  const tenderSite = (game.rescues || []).find((r) => r.platform?.type === 'convoy') || null;
  const tenderPos = tenderSite
    ? { x: tenderSite.x ?? 67, z: tenderSite.z ?? 52 }
    : { x: 67, z: 52 - 104 * slice.tenderProgress };
  const tenderRescued = Boolean(tenderSite && tenderSite.status !== 'waiting');

  const nearbyThreat = (game.enemies || []).some(
    (e) =>
      !e.dead &&
      (['jammer', 'flak', 'shield'].includes(e.type) || e.escortTargetSite != null) &&
      dist(e, tenderPos) < 16
  );
  const stalledExternally = Boolean(
    game.escortDefense?.stalledUntil && (game.time || 0) < game.escortDefense.stalledUntil
  );
  slice.tenderSuppressed = Boolean(slice.tenderSuppressedManual || nearbyThreat || stalledExternally);

  const playerDist = game.player ? dist(game.player, tenderPos) : Infinity;
  const coolantBoost = (game.player?.winchBoost ?? 0) > 0 && playerDist <= slice.escortRadius ? 1.35 : 1;

  let speedMult = 0;
  if (slice.tenderSuppressed) {
    speedMult = 0;
    slice.tenderStatus = 'paused';
  } else if (playerDist <= slice.escortRadius) {
    speedMult = 1 * coolantBoost;
    slice.tenderStatus = 'escorting';
  } else if (playerDist <= slice.pauseRadius) {
    speedMult = 0.35;
    slice.tenderStatus = 'slowed';
  } else if (tenderRescued) {
    speedMult = 0.75;
    slice.tenderStatus = 'slowed';
  } else {
    speedMult = 0;
    slice.tenderStatus = 'paused';
  }

  if (dt > 0 && speedMult > 0) {
    slice.tenderProgress = clamp(slice.tenderProgress + slice.tenderRate * speedMult * dt, 0, 1);
  }
  if (slice.tenderProgress >= 1) {
    unlockWildfireRefuge(game, slice, 'tender_escort');
  }
}

function updateStage9Polar(game, slice, dt) {
  const trainSite =
    (game.rescues || []).find((r) => r.platform?.type === 'train') ||
    (game.rescues || [])[10] ||
    null;
  const convoyPos = trainSite
    ? { x: trainSite.x ?? 0, z: trainSite.z ?? -30 }
    : { x: 0, z: -30 };

  const playerDist = game.player ? dist(game.player, convoyPos) : Infinity;
  const raiders = (game.enemies || []).filter(
    (e) =>
      !e.dead &&
      ['chaser', 'interceptor', 'bomber', 'jammer', 'flak'].includes(e.type) &&
      dist(e, convoyPos) < 28
  );
  slice.convoyGuarded = playerDist <= 28;

  if (game.escortDefense && Number.isFinite(game.escortDefense.hp)) {
    slice.convoyIntegrity = Math.min(slice.convoyIntegrity, clamp(game.escortDefense.hp, 0, 100));
  }

  if (dt > 0 && !slice.convoyCompromised) {
    if (raiders.length > 0 && !slice.convoyGuarded) {
      const drain = raiders.length * 4.5 * dt;
      slice.convoyIntegrity = Math.max(0, slice.convoyIntegrity - drain);
    } else if (slice.convoyGuarded && raiders.length === 0) {
      slice.convoyIntegrity = Math.min(
        slice.convoyMaxIntegrity,
        slice.convoyIntegrity + 1.5 * dt
      );
    }
    if (slice.convoyIntegrity <= 0) {
      slice.convoyIntegrity = 0;
      slice.convoyCompromised = true;
      game.emit?.('lateMissionConvoyLost', {
        stage: 8,
        convoyIntegrity: 0,
        text: 'ICEBREAKER CONVOY HULL COMPROMISED - REROUTING SHELTER ESCORT',
      });
    }
  }

  const boss = getBoss(game);
  if (boss) {
    slice.bossEngaged = true;
    slice.phase = 'borealis_emp_pulse';
    slice.empOrigin = { x: boss.x ?? 0, z: boss.z ?? -30 };
  } else if (slice.empCycle === 'idle') {
    if ((game.radarJammed ?? 0) > 0) {
      slice.phase = 'whiteout_beacon_nav';
    }
    return;
  }

  if (dt <= 0) return;

  const p = game.player;
  if (slice.empCycle === 'idle' && boss) {
    slice.empCycleTimer += dt;
    const interval = (boss.phase || 0) >= 2 ? Math.max(8, slice.empInterval - 3) : slice.empInterval;
    if (slice.empCycleTimer >= interval) {
      slice.empCycle = 'telegraph';
      slice.empCycleTimer = slice.empTelegraphSeconds;
      slice.empPulseHit = false;
      slice.empSafeUntil = Math.max(slice.empSafeUntil || 0, (game.time || 0) + slice.empTelegraphSeconds + slice.empPulseSeconds + 4.0);
      game.emit?.('lateMissionEmpTelegraph', {
        stage: 8,
        empCycle: 'telegraph',
        radius: slice.empRadius,
        countdown: slice.empTelegraphSeconds,
        safeCeilingY: slice.empSafeCeilingY,
        safeLowCoverMaxY: 13.5,
        origin: { ...slice.empOrigin },
        text: 'BOREALIS EMP WAVE CHARGING - SHIELD [Q], FLARE [X], HUG ICE (<13.5 M), OR CLIMB >27 M',
      });
    }
  } else if (slice.empCycle === 'telegraph') {
    slice.empSafeUntil = Math.max(slice.empSafeUntil || 0, (game.time || 0) + slice.empCycleTimer + slice.empPulseSeconds + 4.0);
    slice.empCycleTimer = Math.max(0, slice.empCycleTimer - dt);
    if (slice.empCycleTimer <= 0) {
      slice.empCycle = 'pulse';
      slice.empCycleTimer = slice.empPulseSeconds;
      slice.empSafeUntil = Math.max(slice.empSafeUntil || 0, (game.time || 0) + slice.empPulseSeconds + 4.0);
      slice.empWavesCount += 1;

      const d = p ? Math.hypot((p.x ?? 0) - slice.empOrigin.x, (p.z ?? 0) - slice.empOrigin.z) : Infinity;
      const inRadius = d <= slice.empRadius;
      const shieldCounter = Boolean(p && (p.shield ?? 0) > 0);
      const flareCounter = Boolean(p && (p.flareActive ?? 0) > 0);
      const altitudeCounter = Boolean(p && (p.y ?? 18) >= slice.empSafeCeilingY);
      const lowCoverCounter = Boolean(p && (p.lowCover || (p.y ?? 18) <= 13.5));
      const countered = !inRadius || shieldCounter || flareCounter || altitudeCounter || lowCoverCounter;

      if (countered) {
        slice.empPulseHit = false;
        if (inRadius) {
          slice.empCounteredCount += 1;
          game._addScore?.(150);
        }
        game.emit?.('lateMissionEmpCountered', {
          stage: 8,
          empCycle: 'pulse',
          inRadius,
          counter: shieldCounter ? 'shield' : flareCounter ? 'flare' : altitudeCounter ? 'altitude' : lowCoverCounter ? 'low_cover' : 'range',
          text: inRadius ? 'BOREALIS EMP COUNTERED (+150)' : 'BOREALIS EMP PULSE EVADED',
        });
      } else {
        slice.empPulseHit = true;
        game.radarJammed = Math.max(game.radarJammed || 0, 4.5);
        if (p) {
          p.energy = Math.max(0, (p.energy ?? 100) - 25);
        }
        if (typeof game.damagePlayer === 'function') {
          game.damagePlayer(10, 'emp', slice.empOrigin);
        } else if (p && Number.isFinite(p.hp)) {
          p.hp = Math.max(1, p.hp - 10);
        }
        game.emit?.('lateMissionEmpPulse', {
          stage: 8,
          empCycle: 'pulse',
          radius: slice.empRadius,
          text: 'BOREALIS EMP HIT - RADAR JAMMED',
        });
      }
    }
  } else if (slice.empCycle === 'pulse') {
    slice.empSafeUntil = Math.max(slice.empSafeUntil || 0, (game.time || 0) + 4.0);
    slice.empCycleTimer = Math.max(0, slice.empCycleTimer - dt);
    if (slice.empCycleTimer <= 0) {
      slice.empCycle = 'idle';
      slice.empCycleTimer = 0;
    }
  }
}

export function isBorealisEmpClimbWindow(game) {
  const slice = game?.lateMissionSlice;
  if (!slice?.active || slice.stage !== 8) return false;
  if (slice.empCycle === 'telegraph' || slice.empCycle === 'pulse') return true;
  return Number.isFinite(slice.empSafeUntil) && slice.empSafeUntil > (game?.time ?? 0);
}

function updateStage10Caldera(game, slice) {
  for (const d of game.destructibles || []) {
    if (!d.dead || slice._seenDeadDestructibleIds.has(d.id)) continue;
    slice._seenDeadDestructibleIds.add(d.id);
    if (d.kind === 'radar') slice.outerRadarsCleared += 1;
    if (d.kind === 'capacitor' || d.kind === 'fuel') slice.conduitsCleared += 1;
  }
  for (const e of game.enemies || []) {
    if (!e.dead || e.type !== 'flak' || slice._seenDeadFlakIds.has(e.id)) continue;
    slice._seenDeadFlakIds.add(e.id);
    slice.outerFlakCleared += 1;
  }

  const totalRescues = Math.max(1, game.totalRescues || (game.rescues || []).length || 12);
  const rescuedCount = game.rescuedCount ?? 0;
  const boss = getBoss(game);
  const bossEngaged = Boolean(boss || game.bossSpawned);

  const outerCleared =
    slice.outerNetCleared ||
    slice.outerRadarsCleared + slice.outerFlakCleared >= Math.min(2, slice.outerFlakTotal) ||
    rescuedCount >= 3 ||
    bossEngaged;

  if (outerCleared && !slice.outerNetCleared) {
    slice.outerNetCleared = true;
    advanceCalderaPhase(
      game,
      slice,
      'conduit_vent_run',
      'CALDERA PHASE 2: OUTER FLAK NET SHATTERED - STRIKE CONDUIT VENTS'
    );
  }

  const conduitsComplete =
    slice.conduitRunComplete ||
    slice.conduitsCleared >= 1 ||
    rescuedCount >= Math.max(6, Math.ceil(totalRescues * 0.55)) ||
    bossEngaged;

  if (slice.outerNetCleared && conduitsComplete && !slice.conduitRunComplete) {
    slice.conduitRunComplete = true;
    if (slice.conduitsCleared >= 1) {
      stripPylonsAndHardpoints(game, game.tacticalLinks?.pylonWeakenRatio ?? 0.35);
    }
    advanceCalderaPhase(
      game,
      slice,
      'tempest_dreadnought',
      'CALDERA PHASE 3: TEMPEST DREADNOUGHT ENGAGED - PREPARE HOT EXTRACTION'
    );
  }

  slice.tempestEngaged = Boolean(boss);
  slice.tempestDefeated = Boolean(game.bossDefeated);
  slice.hotExtractionActive = Boolean(game.hotExtractionActive);

  const exfilReady = Boolean(
    game.hotExtractionActive ||
      (slice.tempestDefeated && rescuedCount >= totalRescues) ||
      game.state === 'victory' ||
      game.state === 'complete'
  );
  if (exfilReady && !slice.hotExtractionUnlocked) {
    slice.hotExtractionUnlocked = true;
    game.emit?.('lateMissionHotExfilUnlocked', {
      stage: 9,
      calderaPhase: slice.calderaPhase,
      hotExtractionUnlocked: true,
      text: 'TEMPEST DOWN - CALDERA HOT EXTRACTION UNLOCKED',
    });
  }
  if (game.state === 'victory' || game.state === 'complete') {
    slice.hotExtractionCompleted = true;
  }
}

export function updateLateMissionSlice(game, dt = 0) {
  const slice = game?.lateMissionSlice;
  if (!slice?.active) return null;

  if (game.stage === 9 && (game.state === 'victory' || game.state === 'complete')) {
    slice.hotExtractionUnlocked = true;
    slice.hotExtractionCompleted = true;
    return slice;
  }
  if (game.state !== 'playing') return slice;

  const step = Number.isFinite(dt) && dt > 0 ? dt : 0;

  if (slice.stage === 5) updateStage6Citadel(game, slice, step);
  else if (slice.stage === 6) updateStage7Rainfall(game, slice, step);
  else if (slice.stage === 7) updateStage8Wildfire(game, slice, step);
  else if (slice.stage === 8) updateStage9Polar(game, slice, step);
  else if (slice.stage === 9) updateStage10Caldera(game, slice);

  return slice;
}

export function onLateMissionSubsystemDestroyed(game, canister = null) {
  const slice = game?.lateMissionSlice;
  if (!slice?.active) return false;
  const kind = canister?.kind || canister?.type || 'capacitor';

  if (slice.stage === 5) {
    if (kind === 'barricade' || kind === 'capacitor') {
      openCitadelBreachGate(game, slice, kind);
      return true;
    }
    return false;
  }

  if (slice.stage === 6) {
    if (kind === 'capacitor' || kind === 'radar') {
      clearRainfallFloodgate(game, slice, kind);
      return true;
    }
    return false;
  }

  if (slice.stage === 7) {
    if (kind === 'flak' || kind === 'capacitor' || kind === 'barricade') {
      slice.tenderSuppressedManual = false;
      slice.tenderSuppressed = false;
      slice.tenderProgress = clamp(slice.tenderProgress + 0.25, 0, 1);
      if (slice.tenderProgress >= 1) {
        unlockWildfireRefuge(game, slice, kind);
      }
      return true;
    }
    return false;
  }

  if (slice.stage === 8) {
    if (kind === 'capacitor' || kind === 'radar') {
      if (slice.empCycle !== 'idle') {
        slice.empCycle = 'idle';
        slice.empCycleTimer = 0;
        slice.empCounteredCount += 1;
      }
      slice.empInterval = Math.min(24, slice.empInterval + 4);
      slice.empRadius = Math.max(24, Math.round(slice.empRadius * 0.85));
      game.emit?.('lateMissionEmpDisrupted', {
        stage: 8,
        kind,
        empInterval: slice.empInterval,
        empRadius: slice.empRadius,
        text: 'BOREALIS EMP RELAY DISRUPTED',
      });
      return true;
    }
    return false;
  }

  if (slice.stage === 9) {
    if (canister?.id != null) {
      if (kind === 'flak') slice._seenDeadFlakIds?.add(canister.id);
      else slice._seenDeadDestructibleIds?.add(canister.id);
    }
    if (kind === 'radar') slice.outerRadarsCleared += 1;
    else if (kind === 'flak') slice.outerFlakCleared += 1;
    else if (kind === 'capacitor' || kind === 'fuel') {
      slice.conduitsCleared += 1;
      stripPylonsAndHardpoints(game, game.tacticalLinks?.pylonWeakenRatio ?? 0.35);
    }
    updateStage10Caldera(game, slice);
    return true;
  }

  return false;
}

export function getLateMissionHudState(game) {
  const slice = game?.lateMissionSlice;
  if (!slice?.active) return null;

  if (slice.stage === 5) {
    return {
      active: true,
      stage: 5,
      scriptId: slice.id,
      title: slice.title,
      phase: slice.phase,
      subPhase: slice.breachGateOpen ? 'breached' : 'sealed',
      badge: slice.breachGateOpen ? 'GATE OPEN' : 'GATE SEALED',
      label: slice.bossEngaged
        ? `ARMOR PYLONS ${Math.ceil(slice.pylonCooldown)}s`
        : slice.breachGateOpen
          ? 'BASTION OPEN'
          : 'BREACH GATE',
      detail: slice.bossEngaged
        ? `Restores ${slice.armorPylonsRestored}/${slice.maxPylonRestores}`
        : slice.breachGateOpen
          ? 'Inner bastion lock cleared'
          : 'Destroy barricade or capacitor',
      alertLevel: slice.breachGateOpen ? 'clear' : 'caution',
      shapeHint: 'diamond',
      counters: {
        breachGateOpen: slice.breachGateOpen,
        pylonCooldown: slice.pylonCooldown,
        armorPylonsRestored: slice.armorPylonsRestored,
      },
    };
  }

  if (slice.stage === 6) {
    const warn = slice.floodPhase === 'rising' ? ` ${Math.ceil(slice.floodWarningSeconds)}s` : '';
    return {
      active: true,
      stage: 6,
      scriptId: slice.id,
      title: slice.title,
      phase: slice.phase,
      subPhase: slice.floodPhase,
      badge: slice.floodgateCleared
        ? 'DRAINED'
        : `FLOOD ${slice.floodPhase.toUpperCase()}${warn}`,
      label: slice.floodgateCleared ? 'FLOODGATE CLEAR' : `CREST ${slice.floodCrestY.toFixed(1)}M`,
      detail: slice.floodgateCleared
        ? 'Low LZs permanently open'
        : `${slice.submergedSiteIndices.length} low LZs submerged`,
      alertLevel:
        slice.floodPhase === 'crest'
          ? 'critical'
          : slice.floodPhase === 'rising'
            ? 'caution'
            : 'clear',
      shapeHint: 'triangle',
      counters: {
        floodPhase: slice.floodPhase,
        floodWarningSeconds: slice.floodWarningSeconds,
        floodCrestY: slice.floodCrestY,
        floodgateCleared: slice.floodgateCleared,
        submergedCount: slice.submergedSiteIndices.length,
      },
    };
  }

  if (slice.stage === 7) {
    const pct = Math.round(slice.tenderProgress * 100);
    return {
      active: true,
      stage: 7,
      scriptId: slice.id,
      title: slice.title,
      phase: slice.phase,
      subPhase: slice.tenderStatus,
      badge: slice.smokeWallCleared ? 'REFUGE OPEN' : `TENDER ${pct}%`,
      label: slice.smokeWallCleared ? 'SMOKE CLEARED' : `ESCORT ${slice.tenderStatus.toUpperCase()}`,
      detail: slice.smokeWallCleared
        ? 'Shielded refuge unlocked'
        : slice.tenderSuppressed
          ? 'Escort suppressed - clear threats'
          : 'Stay within 34m to escort tender',
      alertLevel: slice.tenderStatus === 'paused' ? 'caution' : 'clear',
      shapeHint: 'square',
      counters: {
        tenderProgress: slice.tenderProgress,
        tenderStatus: slice.tenderStatus,
        smokeWallCleared: slice.smokeWallCleared,
        shieldedRefugeUnlocked: slice.shieldedRefugeUnlocked,
      },
    };
  }

  if (slice.stage === 8) {
    return {
      active: true,
      stage: 8,
      scriptId: slice.id,
      title: slice.title,
      phase: slice.phase,
      subPhase: slice.empCycle,
      badge:
        slice.empCycle === 'telegraph'
          ? `EMP ${slice.empCycleTimer.toFixed(1)}s`
          : slice.empCycle === 'pulse'
            ? 'EMP PULSE'
            : `CONVOY ${Math.round(slice.convoyIntegrity)}%`,
      label:
        slice.empCycle === 'idle'
          ? `ICEBREAKER ${Math.round(slice.convoyIntegrity)}%`
          : `EMP RADIUS ${slice.empRadius}M`,
      detail:
        slice.empCycle === 'telegraph'
          ? 'Shield [Q], Flare [X], or climb above 27m'
          : `EMP waves ${slice.empWavesCount} (${slice.empCounteredCount} countered)`,
      alertLevel:
        slice.empCycle !== 'idle' || slice.convoyIntegrity < 45 ? 'critical' : 'clear',
      shapeHint: 'diamond',
      counters: {
        convoyIntegrity: slice.convoyIntegrity,
        empCycle: slice.empCycle,
        empCycleTimer: slice.empCycleTimer,
        empRadius: slice.empRadius,
      },
    };
  }

  return {
    active: true,
    stage: 9,
    scriptId: slice.id,
    title: slice.title,
    phase: slice.phase,
    subPhase: slice.calderaPhase,
    badge: slice.hotExtractionUnlocked
      ? 'HOT EXFIL'
      : slice.calderaPhase.toUpperCase().replace(/_/g, ' '),
    label: slice.hotExtractionUnlocked
      ? 'EXFIL READY'
      : slice.calderaPhase === 'outer_flak_net'
        ? 'PHASE 1: OUTER NET'
        : slice.calderaPhase === 'conduit_vent_run'
          ? 'PHASE 2: CONDUITS'
          : 'PHASE 3: TEMPEST',
    detail: slice.hotExtractionUnlocked
      ? 'Extract at Home Base H'
      : `Net ${slice.outerRadarsCleared + slice.outerFlakCleared} | Conduits ${slice.conduitsCleared}`,
    alertLevel: slice.hotExtractionUnlocked ? 'clear' : 'caution',
    shapeHint: 'diamond',
    counters: {
      calderaPhase: slice.calderaPhase,
      outerNetCleared: slice.outerNetCleared,
      conduitRunComplete: slice.conduitRunComplete,
      hotExtractionUnlocked: slice.hotExtractionUnlocked,
      hotExtractionCompleted: slice.hotExtractionCompleted,
    },
  };
}
