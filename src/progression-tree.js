/**
 * Branching Rank-3 Specialist Keystones, Storm Surge replay metadata,
 * and deterministic loadout effect aggregation (WP-12).
 */

export const UPGRADE_TRACK_IDS = ['armor', 'guns', 'rotor', 'rockets'];
export const TRACK_MAX_RANK = 3;
export const SAVE_SCHEMA_VERSION = 7;

const TRACK_ALIASES = Object.assign(Object.create(null), {
  armor: 'armor',
  guns: 'guns',
  cannon: 'guns',
  cannons: 'guns',
  rotor: 'rotor',
  rockets: 'rockets',
  bay: 'rockets'
});

const TRACK_ALIAS_PRIORITY = {
  armor: ['armor'],
  guns: ['guns', 'cannon', 'cannons'],
  rotor: ['rotor'],
  rockets: ['rockets', 'bay']
};

export const SPECIALIST_KEYSTONES = {
  armor: [
    {
      id: 'reactive_shield',
      track: 'armor',
      name: 'Reactive Hull',
      short: 'Reactive',
      tag: 'SHIELD + HULL',
      summary: '+35 bonus hull, -20% shield cooldown, +1.0s shield duration.',
      description: '+35 bonus hull, -20% shield cooldown, +1.0s shield duration.',
      effects: { bonusHp: 35, shieldCooldownMult: 0.8, shieldDurationBonus: 1 }
    },
    {
      id: 'rescue_bulkhead',
      track: 'armor',
      name: 'Evac Bulkhead',
      short: 'Bulkhead',
      tag: 'CABIN + REPAIR',
      summary: '+1 cabin seat (up to max 6) and +25% hull repair pulse on offload.',
      description: '+1 cabin seat (up to max 6) and +25% hull repair pulse on offload.',
      effects: { cabinCapacityBonus: 1, extractionRepairBonus: 0.25 }
    }
  ],
  guns: [
    {
      id: 'overclock_barrels',
      track: 'guns',
      name: 'Hyper-Cycle Barrels',
      short: 'Hyper-Cycle',
      tag: 'FIRE RATE',
      summary: '+22% cannon fire rate and +18% projectile velocity.',
      description: '+22% cannon fire rate and +18% projectile velocity.',
      effects: { cannonFireRateMult: 1.22, projectileSpeedMult: 1.18 }
    },
    {
      id: 'ion_arc_rounds',
      track: 'guns',
      name: 'Ion Disruptor Rounds',
      short: 'Ion Arc',
      tag: 'SHIELD BREAKER',
      summary: '+30% bonus damage vs shields & pylons and +12% cannon damage.',
      description: '+30% bonus damage vs shields & pylons and +12% cannon damage.',
      effects: { shieldBreakerMult: 1.3, cannonDamageMult: 1.12 }
    }
  ],
  rotor: [
    {
      id: 'vectored_thrusters',
      track: 'rotor',
      name: 'Vectored Thrusters',
      short: 'Vectored',
      tag: 'AIRSPEED',
      summary: '+14% flight speed and +25% boost energy recharge.',
      description: '+14% flight speed and +25% boost energy recharge.',
      effects: { speedMult: 1.14, energyRechargeMult: 1.25 }
    },
    {
      id: 'acoustic_hover',
      track: 'rotor',
      name: 'Whisper Stabilizer',
      short: 'Stabilizer',
      tag: 'WINCH OPS',
      summary: '+25% winch rescue speed and +1.5m pickup radius.',
      description: '+25% winch rescue speed and +1.5m pickup radius.',
      effects: { winchSpeedMult: 1.25, pickupRadiusBonus: 1.5 }
    }
  ],
  rockets: [
    {
      id: 'micro_salvo',
      track: 'rockets',
      name: 'Twin-Seeker Salvo',
      short: 'Twin Salvo',
      tag: 'SALVO PODS',
      summary: '+2 max rockets and -20% rocket reload delay.',
      description: '+2 max rockets and -20% rocket reload delay.',
      effects: { bonusRockets: 2, rocketCooldownMult: 0.8 }
    },
    {
      id: 'thermobaric_warhead',
      track: 'rockets',
      name: 'Thermobaric Warhead',
      short: 'Thermobaric',
      tag: 'BLAST +35%',
      summary: '+35% rocket blast radius and +30% rocket damage.',
      description: '+35% rocket blast radius and +30% rocket damage.',
      effects: { rocketSplashMult: 1.35, rocketDamageMult: 1.3 }
    }
  ]
};

export const STORM_SURGE_CONFIG = {
  id: 'storm_surge',
  name: 'Storm Surge',
  short: 'Storm Surge',
  tag: 'ELITE REMIX · +35% SCORE',
  unlockCondition: 'campaign_victory',
  scoreMult: 1.35,
  enemyHealthMult: 1.25,
  enemyFireRateMult: 1.2,
  windForceMult: 1.4,
  bossHealthMult: 1.25,
  description: 'Post-campaign storm remix with intensified crosswinds, denser SAM corridors, armored bosses, and +35% score bonus.'
};

function isPlainRecord(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function clampRank(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(TRACK_MAX_RANK, Math.floor(n)));
}

/** Normalize canonical and legacy track identifiers (e.g. cannon -> guns, bay -> rockets). */
export function normalizeTrackId(trackId) {
  if (typeof trackId !== 'string') return null;
  return Object.hasOwn(TRACK_ALIASES, trackId) ? TRACK_ALIASES[trackId] : null;
}

/** Return the maximum upgrade rank (3) for valid upgrade tracks, or 0 for unknown keys. */
export function getTrackMaxRank(trackId) {
  if (trackId === undefined || trackId === null) return TRACK_MAX_RANK;
  return normalizeTrackId(trackId) ? TRACK_MAX_RANK : 0;
}

/** Return the 2 Rank-3 Specialist Keystone options for a canonical or aliased track. */
export function getSpecialistChoices(trackId) {
  const canonical = normalizeTrackId(trackId);
  return canonical ? [...SPECIALIST_KEYSTONES[canonical]] : [];
}

/** Find a specific Specialist Keystone option on a given canonical or aliased track. */
export function getSpecialistKeystone(trackId, choiceId) {
  if (typeof choiceId !== 'string' || !choiceId) return null;
  const canonical = normalizeTrackId(trackId);
  if (!canonical) return null;
  return SPECIALIST_KEYSTONES[canonical].find(choice => choice.id === choiceId) || null;
}

/** Validate at most 1 Rank-3 Specialist Keystone id per upgrade track. */
export function cleanSpecializations(raw) {
  const src = isPlainRecord(raw) ? raw : null;
  const clean = { armor: null, guns: null, rotor: null, rockets: null };
  if (!src) return clean;
  for (const track of UPGRADE_TRACK_IDS) {
    for (const candidateKey of TRACK_ALIAS_PRIORITY[track]) {
      if (!Object.hasOwn(src, candidateKey)) continue;
      const match = getSpecialistKeystone(track, src[candidateKey]);
      if (match) {
        clean[track] = match.id;
        break;
      }
    }
  }
  return clean;
}

function normalizeUpgradeMap(raw) {
  const src = isPlainRecord(raw) ? raw : null;
  const normalized = { armor: 0, guns: 0, rotor: 0, rockets: 0 };
  if (!src) return normalized;
  for (const track of UPGRADE_TRACK_IDS) {
    for (const candidateKey of TRACK_ALIAS_PRIORITY[track]) {
      if (!Object.hasOwn(src, candidateKey)) continue;
      const numeric = Number(src[candidateKey]);
      if (Number.isFinite(numeric)) {
        normalized[track] = clampRank(numeric);
        break;
      }
    }
  }
  return normalized;
}

/** Check whether Storm Surge elite unlock conditions have been met in player progress. */
export function isStormSurgeUnlocked(progress) {
  if (!isPlainRecord(progress)) return false;
  if (progress.campaignVictory === true) return true;
  if (isPlainRecord(progress.stormSurge) && Number(progress.stormSurge.clears) > 0) return true;
  if (isPlainRecord(progress.campaigns)) {
    for (const slot of Object.values(progress.campaigns)) {
      if (isPlainRecord(slot) && isPlainRecord(slot.records) && Object.hasOwn(slot.records, '9')) {
        return true;
      }
    }
    return false;
  }
  if (progress.aceUnlocked === true) return true;
  return false;
}

/**
 * Resolve combined Rank 0..3 track scaling and active Rank-3 Specialist Keystones.
 * Supports both resolveLoadoutEffects({ upgrades, specializations, tacticalMod, aircraft })
 * and resolveLoadoutEffects(upgrades, specializations, options).
 */
export function resolveLoadoutEffects(inputOrUpgrades, specializationsArg, extraOptions = {}) {
  const isOptionsEnvelope =
    specializationsArg === undefined &&
    isPlainRecord(inputOrUpgrades) &&
    ('upgrades' in inputOrUpgrades ||
      'specializations' in inputOrUpgrades ||
      'tacticalMod' in inputOrUpgrades ||
      'aircraft' in inputOrUpgrades);

  const rawUpgrades = isOptionsEnvelope ? inputOrUpgrades.upgrades : inputOrUpgrades;
  const rawSpecializations = isOptionsEnvelope ? inputOrUpgrades.specializations : specializationsArg;
  const options = isOptionsEnvelope ? inputOrUpgrades : (isPlainRecord(extraOptions) ? extraOptions : {});

  const upgrades = normalizeUpgradeMap(rawUpgrades);
  const specializations = cleanSpecializations(rawSpecializations);
  const tacticalMod = typeof options.tacticalMod === 'string' && options.tacticalMod ? options.tacticalMod : 'standard';
  const aircraft = options.aircraft === 'airplane' ? 'airplane' : 'helicopter';

  const activeKeystones = { armor: null, guns: null, rotor: null, rockets: null };
  const unlockedKeystoneTracks = [];
  const effects = {
    bonusHp: 0,
    shieldCooldownMult: 1,
    shieldDurationBonus: 0,
    cabinCapacityBonus: 0,
    extractionRepairBonus: 0,
    cannonFireRateMult: 1,
    projectileSpeedMult: 1,
    shieldBreakerMult: 1,
    cannonDamageMult: 1,
    speedMult: 1,
    energyRechargeMult: 1,
    winchSpeedMult: 1,
    pickupRadiusBonus: 0,
    bonusRockets: 0,
    rocketCooldownMult: 1,
    rocketSplashMult: 1,
    rocketDamageMult: 1
  };

  for (const track of UPGRADE_TRACK_IDS) {
    if (upgrades[track] < TRACK_MAX_RANK) continue;
    unlockedKeystoneTracks.push(track);
    const chosenId = specializations[track];
    const keystone = chosenId ? getSpecialistKeystone(track, chosenId) : null;
    if (!keystone) continue;
    activeKeystones[track] = keystone.id;
    for (const [k, v] of Object.entries(keystone.effects)) {
      effects[k] = v;
    }
  }

  const modRechargeMult = tacticalMod === 'stealth_rotor' ? 1.25 : tacticalMod === 'standard' ? 1.1 : 1;
  const modWinchMult = tacticalMod === 'heavy_winch' ? 1.35 : 1;
  const modSplashMult = tacticalMod === 'cluster' ? 1.4 : 1;
  const totalRanks = upgrades.armor + upgrades.guns + upgrades.rotor + upgrades.rockets;

  return {
    aircraft,
    tacticalMod,
    upgrades,
    specializations,
    activeKeystones,
    unlockedKeystoneTracks,
    totalRanks,
    maxHp: 100 + upgrades.armor * 40 + effects.bonusHp,
    shieldCooldownMult: effects.shieldCooldownMult,
    shieldDurationBonus: effects.shieldDurationBonus,
    cabinCapacity: Math.min(
      6,
      4 + (upgrades.armor >= 2 ? 1 : 0) + (tacticalMod === 'heavy_winch' ? 1 : 0) + effects.cabinCapacityBonus
    ),
    extractionRepairBonus: effects.extractionRepairBonus,
    twinBarrels: upgrades.guns >= 1,
    cannonDamageMult: Number(((1 + 0.35 * upgrades.guns) * effects.cannonDamageMult).toFixed(4)),
    cannonFireRateMult: effects.cannonFireRateMult,
    projectileSpeedMult: effects.projectileSpeedMult,
    shieldBreakerMult: effects.shieldBreakerMult,
    speedMult: Number(((1 + 0.2 * upgrades.rotor) * effects.speedMult).toFixed(4)),
    energyRechargeRate: Number(((18 + upgrades.rotor * 6) * effects.energyRechargeMult * modRechargeMult).toFixed(4)),
    winchSpeedMult: Number((modWinchMult * effects.winchSpeedMult).toFixed(4)),
    pickupRadiusBonus: effects.pickupRadiusBonus,
    maxRockets: 6 + upgrades.rockets * 4 + effects.bonusRockets,
    rocketCooldown: Math.max(0.28, Number(((0.8 - upgrades.rockets * 0.14) * effects.rocketCooldownMult).toFixed(4))),
    rocketDamageMult: effects.rocketDamageMult,
    rocketSplashMult: Number((modSplashMult * effects.rocketSplashMult).toFixed(4)),
    hoverStealthScale: activeKeystones.rotor === 'acoustic_hover' ? 0.65 : 1,
    maxSalvoLocks: activeKeystones.rockets === 'micro_salvo' ? 6 : 3,
    salvoPaintMult: activeKeystones.rockets === 'micro_salvo' ? 0.8 : 1,
    reactiveShockwave: activeKeystones.armor === 'reactive_shield',
    bulkheadCabinGuard: activeKeystones.armor === 'rescue_bulkhead',
    hyperCycleCritEvery: activeKeystones.guns === 'overclock_barrels' ? 6 : 0,
    ionArcChain: activeKeystones.guns === 'ion_arc_rounds',
    vectoredEvade: activeKeystones.rotor === 'vectored_thrusters',
    thermobaricBlast: activeKeystones.rockets === 'thermobaric_warhead',
  };
}

/**
 * Deterministic external upgrade pod descriptor profile for Hangar and 3D aircraft views (GAME-24).
 */
export function getUpgradeVisualProfile(rawUpgrades = {}, rawSpecializations = {}, aircraft = 'helicopter') {
  const upgrades = normalizeUpgradeMap(rawUpgrades);
  const specs = cleanSpecializations(rawSpecializations);
  const airframe = aircraft === 'airplane' ? 'airplane' : 'helicopter';
  const pods = [];

  if (upgrades.armor >= 1) {
    pods.push({
      id: 'armor_plates',
      track: 'armor',
      rank: upgrades.armor,
      slot: 'hull_cheeks',
      meshes: upgrades.armor,
      keystone: upgrades.armor >= TRACK_MAX_RANK ? specs.armor : null,
    });
  }
  if (upgrades.guns >= 1) {
    pods.push({
      id: 'twin_cannon_pods',
      track: 'guns',
      rank: upgrades.guns,
      slot: airframe === 'airplane' ? 'wing_roots' : 'chin_turret',
      meshes: 1 + upgrades.guns,
      keystone: upgrades.guns >= TRACK_MAX_RANK ? specs.guns : null,
    });
  }
  if (upgrades.rotor >= 1) {
    pods.push({
      id: 'afterburn_shroud',
      track: 'rotor',
      rank: upgrades.rotor,
      slot: 'engine_nacelles',
      meshes: upgrades.rotor,
      keystone: upgrades.rotor >= TRACK_MAX_RANK ? specs.rotor : null,
    });
  }
  if (upgrades.rockets >= 1) {
    pods.push({
      id: 'ordnance_racks',
      track: 'rockets',
      rank: upgrades.rockets,
      slot: airframe === 'airplane' ? 'underwing_pylons' : 'stub_wings',
      meshes: 2 * upgrades.rockets,
      tubes: 2 + upgrades.rockets * 2,
      keystone: upgrades.rockets >= TRACK_MAX_RANK ? specs.rockets : null,
    });
  }

  const totalRanks = upgrades.armor + upgrades.guns + upgrades.rotor + upgrades.rockets;
  const visibleMeshCount = pods.reduce((sum, pod) => sum + pod.meshes, 0);

  return {
    aircraft: airframe,
    totalRanks,
    podCount: pods.length,
    visibleMeshCount,
    pods,
  };
}
