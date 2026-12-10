import { getMissionDefinition } from './missions/registry.js';

export const CABIN_DEFAULTS = Object.freeze({
  helicopter: 4,
  airplane: 4,
  maxUpgraded: 6,
});

const BOARDING_SECONDS_PER_EVACUEE = 0.6;
const PROGRESS_EPSILON = 1e-9;
const CHAIN_MULTIPLIERS = Object.freeze([1.0, 1.5, 2.0, 3.0, 4.0]);
const ZONE_FACTORS = Object.freeze({
  home: 1.0,
  runway: 1.0,
  farp: 1.1,
  forwardVessel: 1.2,
  forward_vessel: 1.2,
  cutter: 1.2,
  lifeboat: 1.2,
});

function clampInt(value, min, max) {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, Math.floor(value)));
}

function resolveCabinCapacity({ aircraft, cabinCapacity, upgrades, tacticalMod }) {
  if (Number.isFinite(cabinCapacity)) {
    return clampInt(cabinCapacity, 1, CABIN_DEFAULTS.maxUpgraded);
  }
  const base = aircraft === 'airplane' ? CABIN_DEFAULTS.airplane : CABIN_DEFAULTS.helicopter;
  const armorLevel = clampInt(upgrades?.armor ?? 0, 0, 3);
  const armorBonus = armorLevel >= 3 ? 2 : armorLevel >= 2 ? 1 : 0;
  const modBonus = tacticalMod === 'heavy_winch' ? 1 : 0;
  return clampInt(base + armorBonus + modBonus, 1, CABIN_DEFAULTS.maxUpgraded);
}

function resolveShelter(sarState, site) {
  const shelters = sarState?.shelters || [];
  if (typeof site === 'number') {
    return shelters[site] ?? null;
  }
  if (!site || typeof site !== 'object') return null;
  const direct = shelters.find(s => s === site);
  if (direct) return direct;
  if (site.id != null) {
    const byId = shelters.find(s => s.id === site.id);
    if (byId) return byId;
  }
  if (Number.isInteger(site.index)) {
    return shelters[site.index] ?? null;
  }
  return null;
}

function syncExternalSite(externalSite, shelter) {
  if (!externalSite || typeof externalSite !== 'object' || externalSite === shelter) return;
  externalSite.remainingEvacuees = shelter.remainingEvacuees;
  externalSite.boardingProgress = shelter.boardingProgress;
  externalSite.status = shelter.status;
}

function recordCabinFullEvent(sarState, shelter) {
  const prev = sarState.events.at(-1);
  if (prev?.type === 'cabinFull' && prev?.shelterId === shelter.id) return;
  sarState.events.push({
    type: 'cabinFull',
    shelterId: shelter.id,
    label: shelter.label,
    remainingEvacuees: shelter.remainingEvacuees,
  });
}

/** Initialize deterministic SAR shelter, cabin, relay, and extraction state for a mission. */
export function createSarMissionState(
  mission,
  { aircraft = 'helicopter', cabinCapacity, upgrades = {}, tacticalMod = null, instantBoarding = false } = {}
) {
  const resolvedMission =
    typeof mission === 'number' || typeof mission === 'string'
      ? getMissionDefinition(mission)
      : mission;

  const rawSites = Array.isArray(resolvedMission?.shelterGroups)
    ? resolvedMission.shelterGroups
    : Array.isArray(resolvedMission?.sites)
      ? resolvedMission.sites
      : [];

  const shelters = rawSites.map((site, index) => {
    const evacueesTotal = Number.isFinite(site?.evacuees)
      ? Math.max(0, Math.floor(site.evacuees))
      : 1;
    return {
      id: site?.id ?? `shelter-${index}`,
      index,
      label: site?.shelterLabel || site?.label || `Shelter ${index + 1}`,
      x: Number.isFinite(site?.x) ? site.x : 0,
      y: Number.isFinite(site?.y) ? site.y : 0,
      z: Number.isFinite(site?.z) ? site.z : 0,
      platform: site?.platform ?? null,
      evacueesTotal,
      remainingEvacuees: evacueesTotal,
      boardingProgress: 0,
      status: evacueesTotal > 0 ? 'waiting' : 'cleared',
    };
  });

  const totalEvacuees = shelters.reduce((sum, s) => sum + s.evacueesTotal, 0);

  return {
    missionId: resolvedMission?.id ?? null,
    aircraft: aircraft === 'airplane' ? 'airplane' : 'helicopter',
    tacticalMod: typeof tacticalMod === 'string' ? tacticalMod : null,
    instantBoarding: Boolean(instantBoarding),
    shelters,
    cabinCapacity: resolveCabinCapacity({ aircraft, cabinCapacity, upgrades, tacticalMod }),
    onboard: 0,
    relayed: 0,
    extracted: 0,
    chainMultiplier: CHAIN_MULTIPLIERS[0],
    cleanChainStreak: 0,
    totalEvacuees,
    bonusPoints: 0,
    events: [],
  };
}

/** Advance sequential shelter boarding while enforcing strict cabin capacity invariants. */
export function stepShelterBoarding(sarState, site, dt, { speedBonus = 1, instant = false } = {}) {
  const shelter = resolveShelter(sarState, site);
  if (!sarState || !shelter) {
    return {
      boardedNow: 0,
      shelterCleared: false,
      cabinFullNow: Boolean(sarState && sarState.onboard >= sarState.cabinCapacity),
      progress: 0,
    };
  }

  let freeSeats = Math.max(0, sarState.cabinCapacity - sarState.onboard);
  if (shelter.remainingEvacuees <= 0) {
    shelter.boardingProgress = 0;
    shelter.status = 'cleared';
    syncExternalSite(site, shelter);
    return {
      boardedNow: 0,
      shelterCleared: true,
      cabinFullNow: freeSeats <= 0,
      progress: 1,
    };
  }

  if (freeSeats <= 0) {
    shelter.boardingProgress = 0;
    syncExternalSite(site, shelter);
    recordCabinFullEvent(sarState, shelter);
    return {
      boardedNow: 0,
      shelterCleared: false,
      cabinFullNow: true,
      progress: 0,
    };
  }

  const useInstant = Boolean(instant || sarState.instantBoarding);
  let boardedNow = 0;

  if (useInstant) {
    boardedNow = Math.min(shelter.remainingEvacuees, freeSeats);
    shelter.remainingEvacuees -= boardedNow;
    sarState.onboard += boardedNow;
    shelter.boardingProgress = 0;
  } else {
    if (!Number.isFinite(dt) || dt <= 0) {
      return {
        boardedNow: 0,
        shelterCleared: false,
        cabinFullNow: false,
        progress: shelter.boardingProgress,
      };
    }
    const effectiveSpeed = Number.isFinite(speedBonus) && speedBonus > 0 ? speedBonus : 1;
    let remainingProgress =
      (Number.isFinite(shelter.boardingProgress) ? Math.max(0, shelter.boardingProgress) : 0) +
      (dt * effectiveSpeed) / BOARDING_SECONDS_PER_EVACUEE;

    while (remainingProgress + PROGRESS_EPSILON >= 1 && shelter.remainingEvacuees > 0 && freeSeats > 0) {
      remainingProgress = Math.max(0, remainingProgress - 1);
      shelter.remainingEvacuees -= 1;
      sarState.onboard += 1;
      freeSeats -= 1;
      boardedNow += 1;
    }

    if (shelter.remainingEvacuees === 0 || sarState.onboard >= sarState.cabinCapacity) {
      shelter.boardingProgress = 0;
    } else {
      shelter.boardingProgress = Math.min(1, Math.max(0, remainingProgress));
    }
  }

  const shelterCleared = shelter.remainingEvacuees === 0;
  if (shelterCleared) {
    shelter.status = 'cleared';
  }
  const cabinFullNow = sarState.onboard >= sarState.cabinCapacity;

  syncExternalSite(site, shelter);

  if (boardedNow > 0) {
    sarState.events.push({
      type: 'boarded',
      shelterId: shelter.id,
      label: shelter.label,
      count: boardedNow,
      remainingEvacuees: shelter.remainingEvacuees,
      onboard: sarState.onboard,
    });
  }
  if (shelterCleared) {
    sarState.events.push({
      type: 'shelterCleared',
      shelterId: shelter.id,
      label: shelter.label,
    });
  }
  if (cabinFullNow && !shelterCleared) {
    recordCabinFullEvent(sarState, shelter);
  }

  return {
    boardedNow,
    shelterCleared,
    cabinFullNow,
    progress: shelterCleared ? 1 : shelter.boardingProgress,
  };
}

/** Offload onboard evacuees (all, or up to explicit count) at an extraction zone and update clean-chain streak multiplier. */
export function offloadAtExtractionZone(sarState, zoneKind = 'home', { clean = true, count = null } = {}) {
  if (!sarState) {
    return { offloaded: 0, chainMultiplier: 1.0, bonusPoints: 0 };
  }

  const available = Math.max(0, Math.floor(sarState.onboard || 0));
  const requested = Number.isFinite(count) ? Math.max(0, Math.floor(count)) : available;
  const offloaded = Math.min(available, requested);
  const isClean = Boolean(clean);

  if (!isClean) {
    sarState.cleanChainStreak = 0;
    sarState.chainMultiplier = CHAIN_MULTIPLIERS[0];
  }

  if (offloaded <= 0) {
    return {
      offloaded: 0,
      chainMultiplier: sarState.chainMultiplier,
      bonusPoints: 0,
    };
  }

  sarState.onboard -= offloaded;
  sarState.extracted += offloaded;

  if (isClean) {
    sarState.cleanChainStreak = (sarState.cleanChainStreak || 0) + 1;
    const tierIdx = Math.min(sarState.cleanChainStreak, CHAIN_MULTIPLIERS.length - 1);
    sarState.chainMultiplier = CHAIN_MULTIPLIERS[tierIdx];
  }

  const zoneKey = typeof zoneKind === 'string' && Object.hasOwn(ZONE_FACTORS, zoneKind) ? zoneKind : 'home';
  const zoneScale = ZONE_FACTORS[zoneKey];
  const squadBonus = offloaded > 1 ? (offloaded - 1) * 150 : 0;
  const bonusPoints = isClean
    ? Math.round((offloaded * 250 + squadBonus) * sarState.chainMultiplier * zoneScale)
    : Math.round(offloaded * 100 * zoneScale);

  sarState.bonusPoints += bonusPoints;
  sarState.events.push({
    type: 'offload',
    zoneKind: zoneKey,
    offloaded,
    clean: isClean,
    chainMultiplier: sarState.chainMultiplier,
    bonusPoints,
  });

  return {
    offloaded,
    chainMultiplier: sarState.chainMultiplier,
    bonusPoints,
  };
}

/** Transfer up to maxTransfer onboard evacuees mid-air via Wingmate Skyhook Relay. */
export function stepSkyhookRelay(sarState, relayState, dt, { maxTransfer = 2, cooldownSeconds = 0 } = {}) {
  const limit = Number.isFinite(maxTransfer) ? Math.max(0, Math.floor(maxTransfer)) : 2;
  if (!sarState || !Number.isFinite(dt) || dt <= 0 || limit <= 0) {
    return { relayedNow: 0, bonusPoints: 0 };
  }

  if (relayState) {
    if (relayState.active === false || relayState.phase === 'done' || relayState.phase === 'skipped') {
      return { relayedNow: 0, bonusPoints: 0 };
    }
    if (Number.isFinite(relayState.cooldown) && relayState.cooldown > 0) {
      relayState.cooldown = Math.max(0, relayState.cooldown - dt);
      if (relayState.cooldown > PROGRESS_EPSILON) {
        return { relayedNow: 0, bonusPoints: 0 };
      }
    }
  }

  const availableOnboard = Math.max(0, Math.floor(sarState.onboard || 0));
  const relayedNow = Math.min(availableOnboard, limit);
  if (relayedNow <= 0) {
    return { relayedNow: 0, bonusPoints: 0 };
  }

  sarState.onboard -= relayedNow;
  sarState.relayed += relayedNow;

  const bonusPoints = Math.round(relayedNow * 200 * (sarState.chainMultiplier || 1));
  sarState.bonusPoints += bonusPoints;

  if (relayState) {
    relayState.totalRelayed = (relayState.totalRelayed || 0) + relayedNow;
    if (Number.isFinite(cooldownSeconds) && cooldownSeconds > 0) {
      relayState.cooldown = cooldownSeconds;
    }
  }

  sarState.events.push({
    type: 'relay',
    relayedNow,
    bonusPoints,
    onboard: sarState.onboard,
    relayed: sarState.relayed,
  });

  return { relayedNow, bonusPoints };
}

/** Produce a HUD/telemetry snapshot preserving strict evacuee conservation totals. */
export function serializeSarSummary(sarState) {
  let availableEvacuees = 0;
  let boardingEvacuees = 0;

  for (const shelter of sarState?.shelters || []) {
    const remaining = Math.max(0, Math.floor(shelter.remainingEvacuees || 0));
    if (remaining > 0 && (shelter.boardingProgress || 0) > 0) {
      boardingEvacuees += 1;
      availableEvacuees += remaining - 1;
    } else {
      availableEvacuees += remaining;
    }
  }

  return {
    totalEvacuees: Math.max(0, Math.floor(sarState?.totalEvacuees || 0)),
    availableEvacuees,
    boardingEvacuees,
    onboardEvacuees: Math.max(0, Math.floor(sarState?.onboard || 0)),
    relayedEvacuees: Math.max(0, Math.floor(sarState?.relayed || 0)),
    extractedEvacuees: Math.max(0, Math.floor(sarState?.extracted || 0)),
    cabinCapacity: sarState?.cabinCapacity ?? CABIN_DEFAULTS.helicopter,
    chainMultiplier: sarState?.chainMultiplier ?? CHAIN_MULTIPLIERS[0],
  };
}
