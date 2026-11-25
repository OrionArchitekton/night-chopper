import { WORLD, clamp, dist } from './config.js';

export const HITSTOP_BOSS_MS = 42;

const TELL_TIME = { rookie: 1.55, pilot: 1.25, ace: 1.05 };
const PHASE_THRESHOLDS = [0.6, 0.3];

const BOSS_ALIASES = {
  Ironclad: 'Daybreak',
};

export const BOSS_SHIELD_BREAK_PROFILES = Object.freeze({
  'Harbor Warden': Object.freeze({
    archetype: 'flare_dazzle_emitters',
    method: 'Pop Flare [X] during spotlight sweep or shatter twin emitters',
    pylonCount: 0,
    requiresPylons: false,
  }),
  Crosswind: Object.freeze({
    archetype: 'flank_intake_ducts',
    method: 'Bank outside gust corridor and strike side turbine ducts',
    pylonCount: 0,
    requiresPylons: false,
  }),
  Blackout: Object.freeze({
    archetype: 'rocket_charge_interrupt',
    method: 'Direct rocket during 0.75s EMP ring charge cracks core',
    pylonCount: 2,
    requiresPylons: false,
  }),
  Ridgekeeper: Object.freeze({
    archetype: 'radar_link_and_mortar_reload',
    method: 'Destroy canyon radar dome or punish mortar reload window',
    pylonCount: 0,
    requiresPylons: false,
  }),
  Whiteout: Object.freeze({
    archetype: 'cryo_coolant_shatter',
    method: 'Trigger Coolant [V] during frost nova tell to shatter cryo shell',
    pylonCount: 2,
    requiresPylons: false,
  }),
  Daybreak: Object.freeze({
    archetype: 'capacitor_breach_armor_shift',
    method: 'Breach outer capacitors (-35% armor) and punish post-shift lock',
    pylonCount: 3,
    requiresPylons: true,
  }),
  Downpour: Object.freeze({
    archetype: 'hydro_capacitor_grounding',
    method: 'Drain spillway arc capacitors or hold diagonal safe wedge',
    pylonCount: 2,
    requiresPylons: false,
  }),
  Firebrand: Object.freeze({
    archetype: 'thermal_coolant_quench',
    method: 'Quench magma intake with Coolant [V] or foam tender support',
    pylonCount: 0,
    requiresPylons: false,
  }),
  Borealis: Object.freeze({
    archetype: 'low_shelf_prism_overload',
    method: 'Hold low lagoon pocket (<=16.5m) through sweep then strike prism array',
    pylonCount: 2,
    requiresPylons: false,
  }),
  Tempest: Object.freeze({
    archetype: 'tri_phase_caldera_finale',
    method: 'Sequential emitter break, thermal vent coolant, then 3-pylon core shatter',
    pylonCount: 3,
    requiresPylons: true,
  }),
});

const SIGNATURE_CONFIG = {
  'Harbor Warden': {
    stage: 0,
    kind: 'spotlight_sweep',
    color: '#ffad78',
    label: 'SPOTLIGHT SWEEP',
    instruction: 'Climb/dive out of the sweep band or pop Flare [X]',
    cooldown: 5.5,
    weakpoints: ['port_emitter', 'starboard_emitter', 'searchlight_turret'],
    safeLane: { mode: 'altitude_or_lateral', halfWidth: 8.0, halfHeight: 4.5, escape: 'up' },
    counterplay: {
      primary: 'Flare dazzles searchlight turret or climb/dive clear of band',
      interruptibleBy: ['flare', 'capacitor_emp'],
      coreReason: 'SEARCHLIGHT VENTING',
      coreDuration: 2.2,
    },
    phaseProfiles: [
      { phase: 0, bolts: 3, hazards: 0, tellScale: 1.0 },
      { phase: 1, bolts: 5, hazards: 0, tellScale: 0.9 },
      { phase: 2, bolts: 7, hazards: 1, tellScale: 0.82 },
    ],
  },
  Crosswind: {
    stage: 1,
    kind: 'corridor',
    color: '#7ef2ff',
    label: 'GUST CORRIDOR',
    instruction: 'Bank sideways or boost out of the wind lane',
    cooldown: 5.8,
    weakpoints: ['port_emitter', 'starboard_emitter', 'turbine_duct'],
    safeLane: { mode: 'lateral_band', halfWidth: 8.5, halfHeight: Infinity, escape: 'lateral' },
    counterplay: {
      primary: 'Bank sideways out of corridor or boost evade through gust',
      interruptibleBy: ['evade', 'capacitor_emp'],
      coreReason: 'GUST VENTING',
      coreDuration: 2.0,
    },
    phaseProfiles: [
      { phase: 0, bolts: 3, twinCorridors: false, tellScale: 1.0 },
      { phase: 1, bolts: 5, twinCorridors: false, tellScale: 0.92 },
      { phase: 2, bolts: 5, twinCorridors: true, tellScale: 0.84 },
    ],
  },
  Blackout: {
    stage: 2,
    kind: 'emp',
    color: '#b88cff',
    label: 'EMP PULSE RING',
    instruction: 'Rocket to interrupt or boost clear',
    cooldown: 5.4,
    weakpoints: ['port_emitter', 'starboard_emitter', 'emp_capacitor_ring'],
    safeLane: { mode: 'radial_gap_or_range', radius: 36, halfHeight: Infinity, escape: 'gap' },
    counterplay: {
      primary: 'Direct rocket during charge interrupts EMP and exposes core',
      interruptibleBy: ['player_rocket', 'capacitor_emp'],
      coreReason: 'PULSE INTERRUPTED',
      coreDuration: 2.5,
    },
    phaseProfiles: [
      { phase: 0, bolts: 8, ringCharge: false, tellScale: 1.0 },
      { phase: 1, bolts: 8, ringCharge: true, tellScale: 0.92 },
      { phase: 2, bolts: 10, ringCharge: true, tellScale: 0.84 },
    ],
  },
  Ridgekeeper: {
    stage: 3,
    kind: 'mortar',
    color: '#ff9d54',
    label: 'CANYON MORTARS',
    instruction: 'Fly clear of the amber mortar rings',
    cooldown: 5.6,
    weakpoints: ['port_emitter', 'starboard_emitter', 'mortar_rack'],
    safeLane: { mode: 'ring_gaps', radius: 9, halfHeight: Infinity, escape: 'lateral' },
    counterplay: {
      primary: 'Clear mortar impact rings or douse with Coolant [V]',
      interruptibleBy: ['coolant', 'capacitor_emp'],
      coreReason: 'MORTARS RELOADING',
      coreDuration: 2.1,
    },
    phaseProfiles: [
      { phase: 0, mortars: 2, hazards: 0, tellScale: 1.0 },
      { phase: 1, mortars: 3, hazards: 0, tellScale: 0.92 },
      { phase: 2, mortars: 4, hazards: 0, tellScale: 0.84 },
    ],
  },
  Whiteout: {
    stage: 4,
    kind: 'frost',
    color: '#9feaff',
    label: 'FROST SQUALL NOVA',
    instruction: 'Trigger Coolant [V] or clear the cold ring',
    cooldown: 5.6,
    weakpoints: ['port_emitter', 'starboard_emitter', 'cryo_core'],
    safeLane: { mode: 'radial_gap_or_range', radius: 38, halfHeight: Infinity, escape: 'gap' },
    counterplay: {
      primary: 'Coolant [V] during tell triggers Coolant Breach core window',
      interruptibleBy: ['coolant', 'capacitor_emp'],
      coreReason: 'FROST SHATTERED',
      coreDuration: 2.3,
    },
    phaseProfiles: [
      { phase: 0, bolts: 8, cryoRings: 0, tellScale: 1.0 },
      { phase: 1, bolts: 8, cryoRings: 1, tellScale: 0.92 },
      { phase: 2, bolts: 8, cryoRings: 2, tellScale: 0.84 },
    ],
  },
  Daybreak: {
    stage: 5,
    kind: 'armor_shift',
    color: '#ffe094',
    label: 'CITADEL BEAM SHIFT',
    instruction: 'Climb/dive out of the locked band, then strike core',
    cooldown: 5.3,
    aliases: ['Ironclad'],
    weakpoints: ['port_emitter', 'starboard_emitter', 'dorsal_armor_core'],
    safeLane: { mode: 'altitude_or_lateral', halfWidth: 8.0, halfHeight: 4.5, escape: 'down' },
    counterplay: {
      primary: 'Shift altitude out of locked band then punish stationary core',
      interruptibleBy: ['capacitor_emp', 'evade'],
      coreReason: 'ARMOR CORE EXPOSED',
      coreDuration: 2.4,
    },
    phaseProfiles: [
      { phase: 0, bolts: 3, hazards: 0, tellScale: 1.0 },
      { phase: 1, bolts: 5, hazards: 0, tellScale: 0.9 },
      { phase: 2, bolts: 5, hazards: 1, tellScale: 0.84 },
    ],
  },
  Downpour: {
    stage: 6,
    kind: 'lightning',
    color: '#7bf7e4',
    label: 'DELTA ARC GRID',
    instruction: 'Slide out of the crossing lightning lanes',
    cooldown: 5.5,
    weakpoints: ['port_emitter', 'starboard_emitter', 'arc_capacitor'],
    safeLane: { mode: 'crossing_quadrants', halfWidth: 6.5, halfHeight: Infinity, escape: 'diagonal' },
    counterplay: {
      primary: 'Hold diagonal safe wedge between crossing arc lanes',
      interruptibleBy: ['evade', 'capacitor_emp'],
      coreReason: 'CAPACITOR DRAINED',
      coreDuration: 2.0,
    },
    phaseProfiles: [
      { phase: 0, lanes: 2, hazards: 0, tellScale: 1.0 },
      { phase: 1, lanes: 2, hazards: 1, tellScale: 0.92 },
      { phase: 2, lanes: 3, hazards: 1, tellScale: 0.84 },
    ],
  },
  Firebrand: {
    stage: 7,
    kind: 'thermal',
    color: '#ff7442',
    label: 'MAGMA CORRIDOR',
    instruction: 'Deploy Coolant [V] to douse or fly clear',
    cooldown: 5.5,
    weakpoints: ['port_emitter', 'starboard_emitter', 'thermal_intake'],
    safeLane: { mode: 'lateral_band', halfWidth: 8.5, halfHeight: Infinity, escape: 'lateral' },
    counterplay: {
      primary: 'Coolant [V] during tell triggers Coolant Breach core window',
      interruptibleBy: ['coolant', 'capacitor_emp'],
      coreReason: 'VENT COOLING',
      coreDuration: 2.4,
    },
    phaseProfiles: [
      { phase: 0, twinCorridors: false, tellScale: 1.0 },
      { phase: 1, twinCorridors: false, tellScale: 0.92 },
      { phase: 2, twinCorridors: true, tellScale: 0.84 },
    ],
  },
  Borealis: {
    stage: 8,
    kind: 'aurora',
    color: '#9bf7ff',
    label: 'AURORA BEAM SWEEP',
    instruction: 'Drop into low lagoon pocket (<=16.5 m) or weave between beams - stay below 23 m icing',
    cooldown: 5.4,
    weakpoints: ['port_emitter', 'starboard_emitter', 'aurora_prism_array'],
    safeLane: { mode: 'low_pocket_or_rotating_beams', halfWidth: 6.2, halfHeight: 10, lowSafeMaxY: 16.5, ceilingMaxY: 23.0, escape: 'dive_or_weave' },
    counterplay: {
      primary: 'Drop into low lagoon pocket (<=16.5 m) or weave between beams below 23 m icing ceiling',
      interruptibleBy: ['evade', 'capacitor_emp'],
      coreReason: 'PRISM EXPOSED',
      coreDuration: 2.4,
    },
    phaseProfiles: [
      { phase: 0, beams: 2, spinSpeed: 0.65, tellScale: 1.0 },
      { phase: 1, beams: 2, spinSpeed: 0.95, tellScale: 0.92 },
      { phase: 2, beams: 3, spinSpeed: 1.15, tellScale: 0.84 },
    ],
  },
  Tempest: {
    stage: 9,
    kind: 'caldera_multi',
    color: '#ff8a48',
    label: 'CALDERA SURGE',
    instruction: 'Clear paired sweep & altitude band, then strike core',
    cooldown: 5.0,
    weakpoints: ['port_emitter', 'starboard_emitter', 'caldera_shield_pylons'],
    safeLane: { mode: 'altitude_or_lateral', halfWidth: 8.0, halfHeight: 4.5, escape: 'up' },
    counterplay: {
      primary: 'Climb/dive out of caldera band, douse with Coolant [V], shatter pylons',
      interruptibleBy: ['coolant', 'capacitor_emp'],
      coreReason: 'CALDERA CORE VENTING',
      coreDuration: 2.4,
    },
    phaseProfiles: [
      { phase: 0, bolts: 3, hazards: 0, tellScale: 1.0 },
      { phase: 1, bolts: 5, hazards: 1, tellScale: 0.9 },
      { phase: 2, bolts: 7, hazards: 2, tellScale: 0.84 },
    ],
  },
};

function resolveBossName(rawName) {
  if (typeof rawName !== 'string') return null;
  const trimmed = rawName.trim();
  if (!trimmed) return null;
  if (Object.hasOwn(SIGNATURE_CONFIG, trimmed)) return trimmed;
  if (Object.hasOwn(BOSS_ALIASES, trimmed)) return BOSS_ALIASES[trimmed];
  return null;
}

function resolveEffectivePhase(boss) {
  if (!boss || typeof boss !== 'object') return 0;
  let phase = Number.isFinite(boss.phase) ? Math.max(0, Math.floor(boss.phase)) : 0;
  if (Number.isFinite(boss.hp) && Number.isFinite(boss.maxHp) && boss.maxHp > 0) {
    const ratio = boss.hp / boss.maxHp;
    if (ratio <= PHASE_THRESHOLDS[1]) phase = Math.max(phase, 2);
    else if (ratio <= PHASE_THRESHOLDS[0]) phase = Math.max(phase, 1);
  }
  return clamp(phase, 0, 2);
}

/**
 * Return true when a boss name (or alias such as Ironclad) has an interactive signature.
 */
export function hasBiomeBossSignature(name) {
  return resolveBossName(name) !== null;
}

/**
 * Return complete signature profile, phase thresholds, weakpoints, and hitstop timing.
 */
export function getBossSignatureConfig(bossOrName, options = {}) {
  const rawName = typeof bossOrName === 'string'
    ? bossOrName
    : (bossOrName && typeof bossOrName === 'object' ? (bossOrName.name ?? bossOrName.bossName) : null);
  const canonicalName = resolveBossName(rawName);
  if (!canonicalName) return null;

  const cfg = SIGNATURE_CONFIG[canonicalName];
  const reduceMotion = Boolean(
    options?.reduceMotion ?? (typeof bossOrName === 'object' && bossOrName !== null ? bossOrName.reduceMotion : false)
  );
  const phase = typeof bossOrName === 'object' && bossOrName !== null ? resolveEffectivePhase(bossOrName) : 0;

  return {
    name: canonicalName,
    aliases: cfg.aliases ? [...cfg.aliases] : [],
    stage: cfg.stage,
    kind: cfg.kind,
    signatureKind: cfg.kind,
    color: cfg.color,
    label: cfg.label,
    instruction: cfg.instruction,
    cooldown: cfg.cooldown,
    phases: 3,
    phase,
    phaseThresholds: [...PHASE_THRESHOLDS],
    weakpoints: [...cfg.weakpoints],
    safeLane: { ...cfg.safeLane },
    counterplay: {
      ...cfg.counterplay,
      interruptibleBy: [...cfg.counterplay.interruptibleBy],
    },
    shieldBreak: BOSS_SHIELD_BREAK_PROFILES[canonicalName]
      ? { ...BOSS_SHIELD_BREAK_PROFILES[canonicalName] }
      : null,
    phaseProfiles: cfg.phaseProfiles.map(entry => ({ ...entry })),
    hitstopMs: reduceMotion ? 0 : HITSTOP_BOSS_MS,
  };
}

export function clearBossTelegraph(boss) {
  if (!boss) return;
  boss.bossTelegraph = null;
  boss.abilityTell = false;
}

export function openBossCoreWindow(boss, game, duration = 2.5, reason = 'CORE EXPOSED') {
  if (!boss) return;
  boss.exposedUntil = Math.max(boss.exposedUntil ?? 0, game.time + duration);
  boss.bossTelegraph = {
    kind: 'open',
    color: '#9dffe5',
    x: boss.x,
    y: boss.y,
    z: boss.z,
    r: 12,
    angle: boss.angle,
    phase: 'open',
    remaining: duration,
    duration,
    label: `${reason} · +60% DMG`,
    instruction: 'Fire pulse cannons and rockets now!',
  };
}

function pointInBand(px, pz, ox, oz, angle, length, halfWidth) {
  const dx = px - ox;
  const dz = pz - oz;
  const fx = Math.sin(angle);
  const fz = -Math.cos(angle);
  const rx = Math.cos(angle);
  const rz = Math.sin(angle);
  const along = dx * fx + dz * fz;
  const side = Math.abs(dx * rx + dz * rz);
  return along >= -6 && along <= length && side <= halfWidth;
}

function laneAnglesFor(t, phase) {
  if (t.kind === 'lightning') {
    return phase >= 2
      ? [t.angle, t.angle + Math.PI / 3, t.angle + (Math.PI * 2) / 3]
      : [t.angle, t.angle + Math.PI / 2];
  }
  if (t.kind === 'aurora') {
    return phase >= 2
      ? [t.angle, t.angle + (Math.PI * 2) / 3, t.angle + (Math.PI * 4) / 3]
      : [t.angle, t.angle + Math.PI];
  }
  if ((t.kind === 'corridor' || t.kind === 'thermal') && phase >= 2) {
    const spread = t.kind === 'corridor' ? 0.45 : 0.35;
    return [t.angle - spread, t.angle + spread];
  }
  return [t.angle];
}

function isPointInLightningLane(point, t, laneAngle) {
  return Math.abs(Math.sin(laneAngle) * (point.z - t.z) - (-Math.cos(laneAngle)) * (point.x - t.x)) < 6.8;
}

function mortarPositions(t, phase) {
  const count = phase >= 2 ? 4 : phase === 1 ? 3 : 2;
  const baseAngle = Number.isFinite(t.mortarAngle) ? t.mortarAngle : t.angle;
  const positions = [];
  for (let i = 0; i < count; i++) {
    const step = (i - (count - 1) / 2) * 14;
    positions.push({
      x: clamp(t.x + Math.cos(baseAngle) * step, WORLD.minX + 10, WORLD.maxX - 10),
      z: clamp(t.z + Math.sin(baseAngle) * step, WORLD.minZ + 10, WORLD.maxZ - 10),
    });
  }
  return positions;
}

/**
 * Evaluate whether a world coordinate sits outside the boss's active tell danger volume.
 */
export function isBossTelegraphSafe(boss, point) {
  const t = boss?.bossTelegraph;
  if (!t || t.phase !== 'tell' || !point) return true;
  const phase = t.bossPhase ?? resolveEffectivePhase(boss);
  const py = Number.isFinite(point.y) ? point.y : t.y;

  if (t.kind === 'spotlight_sweep' || t.kind === 'armor_shift' || t.kind === 'caldera_multi') {
    const inAltBand = Math.abs(py - t.y) <= (t.halfHeight ?? 4.5);
    const inHoriz = pointInBand(point.x, point.z, t.x, t.z, t.angle, (t.r || 48) + 12, t.halfWidth ?? 8.0);
    return !(inAltBand && inHoriz);
  }
  if (t.kind === 'corridor' || t.kind === 'thermal') {
    return !laneAnglesFor(t, phase).some(a =>
      pointInBand(point.x, point.z, t.x, t.z, a, (t.r || 48) + 12, t.halfWidth ?? 8.5)
    );
  }
  if (t.kind === 'aurora') {
    if (py <= (t.lowSafeMaxY ?? 16.5)) return true;
    if (Math.abs(py - boss.y) >= 10) return true;
    return !laneAnglesFor(t, phase).some(a => pointInBand(point.x, point.z, boss.x, boss.z, a, t.r || 58, 6.2));
  }
  if (t.kind === 'lightning') {
    if (dist(point, t) >= 34) return true;
    return !laneAnglesFor(t, phase).some(laneAngle => isPointInLightningLane(point, t, laneAngle));
  }
  if (t.kind === 'mortar') {
    return !mortarPositions(t, phase).some(m => dist(point, m) < 9.5);
  }
  return dist(point, t) >= (t.r || 36);
}

function spawnDelayedBossHazard(game, x, z, y, { r = 9.5, delay = 1.75, life = 2.25, damage = 22 } = {}) {
  const hx = clamp(x, WORLD.minX + 10, WORLD.maxX - 10);
  const hz = clamp(z, WORLD.minZ + 10, WORLD.maxZ - 10);
  if (game.sheltered?.({ x: hx, z: hz, y })) return;
  game.hazards.push({
    id: game.nextId++,
    kind: 'boss',
    x: hx,
    z: hz,
    y,
    r,
    age: 0,
    delay,
    life,
    hit: false,
    damage,
  });
}

function shootSpread(game, boss, baseAngle, pitch, count, { speed = 40, damage = 15, step = 0.14 } = {}) {
  const half = (count - 1) / 2;
  for (let i = 0; i < count; i++) {
    game.shoot(boss, baseAngle + (i - half) * step, { pitch, enemy: true, speed, damage });
  }
}

const STRIKE_HANDLERS = {
  spotlight_sweep(game, boss, t, p, phase, { angleToPlayer, shotPitch }) {
    const bolts = phase >= 2 ? 7 : phase === 1 ? 5 : 3;
    shootSpread(game, boss, t.angle, shotPitch, bolts, { speed: 40, damage: 14, step: 0.12 });
    const inVert = Math.abs(p.y - t.y) <= (t.halfHeight ?? 4.5);
    if (inVert && pointInBand(p.x, p.z, t.x, t.z, t.angle, t.r + 12, t.halfWidth) && (p.evadeTimer ?? 0) <= 0) {
      game.damage(18, { x: boss.x, z: boss.z });
    }
    if (phase >= 2) {
      spawnDelayedBossHazard(game, p.x + p.vx * 0.25, p.z + p.vz * 0.25, p.y, { r: 8.5, delay: 1.8, life: 2.2, damage: 18 });
    }
    openBossCoreWindow(boss, game, 2.2, 'SEARCHLIGHT VENTING');
  },

  corridor(game, boss, t, p, phase, { shotPitch }) {
    const angles = laneAnglesFor(t, phase);
    const bolts = phase >= 1 ? 5 : 3;
    for (const laneAngle of angles) {
      shootSpread(game, boss, laneAngle, shotPitch, bolts, { speed: 44, damage: 15, step: 0.14 });
    }
    const hit = angles.some(a => pointInBand(p.x, p.z, t.x, t.z, a, t.r + 12, t.halfWidth));
    if (hit && (p.evadeTimer ?? 0) <= 0) {
      game.damage(18, { x: boss.x, z: boss.z });
    }
    openBossCoreWindow(boss, game, phase >= 2 ? 2.2 : 2.0, 'GUST VENTING');
  },

  emp(game, boss, _t, p, phase, { angleToPlayer, shotPitch }) {
    game.triggerBossSignature?.(boss, angleToPlayer, shotPitch, p);
    if (phase >= 2) {
      spawnDelayedBossHazard(game, p.x + p.vx * 0.2, p.z + p.vz * 0.2, p.y, { r: 9.5, delay: 1.7, life: 2.1, damage: 20 });
    }
    boss.bossTelegraph = null;
  },

  mortar(game, boss, t, p, phase) {
    for (const pos of mortarPositions(t, phase)) {
      spawnDelayedBossHazard(game, pos.x, pos.z, p.y, { r: 9, delay: 1.75, life: 2.25, damage: 22 });
    }
    openBossCoreWindow(boss, game, phase >= 2 ? 2.3 : 2.1, 'MORTARS RELOADING');
  },

  frost(game, boss, t, p, phase, { angleToPlayer, shotPitch }) {
    game.triggerBossSignature?.(boss, angleToPlayer, shotPitch, p);
    if (phase >= 1) {
      const offsets = phase >= 2 ? [-10, 10] : [0];
      for (const off of offsets) {
        spawnDelayedBossHazard(game, p.x + p.vx * 0.25 + off, p.z + p.vz * 0.25, p.y, { r: 10.5, delay: 1.55, life: 2.0, damage: 20 });
      }
    }
    if (dist(boss, p) < t.r && (p.evadeTimer ?? 0) <= 0 && p.shield <= 0) {
      p.energy = Math.max(0, p.energy - 14);
    }
    openBossCoreWindow(boss, game, phase >= 2 ? 2.5 : 2.3, 'FROST SHATTERED');
  },

  armor_shift(game, boss, t, p, phase, { shotPitch }) {
    const bolts = phase >= 1 ? 5 : 3;
    shootSpread(game, boss, t.angle, shotPitch, bolts, { speed: 42, damage: 16, step: 0.13 });
    const inVert = Math.abs(p.y - t.y) <= (t.halfHeight ?? 4.5);
    if (inVert && pointInBand(p.x, p.z, t.x, t.z, t.angle, t.r + 12, t.halfWidth) && (p.evadeTimer ?? 0) <= 0) {
      game.damage(22, { x: boss.x, z: boss.z });
    }
    if (phase >= 2) {
      spawnDelayedBossHazard(game, p.x + p.vx * 0.3, p.z + p.vz * 0.3, p.y, { r: 9, delay: 1.7, life: 2.2, damage: 22 });
    }
    openBossCoreWindow(boss, game, 2.4, 'ARMOR CORE EXPOSED');
  },

  lightning(game, boss, t, p, phase) {
    const angles = laneAnglesFor(t, phase);
    let struck = false;
    for (const laneAngle of angles) {
      if (isPointInLightningLane(p, t, laneAngle) && dist(p, t) < 34) struck = true;
      game.shoot(boss, laneAngle, { pitch: 0, enemy: true, speed: 42, damage: 14 });
    }
    if (struck && (p.evadeTimer ?? 0) <= 0) {
      game.damage(18, { x: t.x, z: t.z });
    }
    if (phase >= 1) {
      spawnDelayedBossHazard(game, t.x, t.z, p.y, { r: 9.5, delay: 1.7, life: 2.15, damage: 18 });
    }
    openBossCoreWindow(boss, game, phase >= 2 ? 2.2 : 2.0, 'CAPACITOR DRAINED');
  },

  thermal(game, boss, t, p, phase, { angleToPlayer, shotPitch }) {
    const angles = laneAnglesFor(t, phase);
    const hit = angles.some(a => pointInBand(p.x, p.z, t.x, t.z, a, t.r + 12, t.halfWidth));
    if (hit && (p.evadeTimer ?? 0) <= 0) {
      game.damage(20, { x: boss.x, z: boss.z });
    }
    game.triggerBossSignature?.(boss, angleToPlayer, shotPitch, p);
    openBossCoreWindow(boss, game, phase >= 2 ? 2.5 : 2.4, 'VENT COOLING');
  },

  aurora(game, boss, t, p, phase, { angleToPlayer, shotPitch }) {
    game.triggerBossSignature?.(boss, angleToPlayer, shotPitch, p);
    const hitBeam = laneAnglesFor(t, phase).some(a => pointInBand(p.x, p.z, boss.x, boss.z, a, t.r, 6.2));
    if (hitBeam && (p.evadeTimer ?? 0) <= 0 && p.y > (t.lowSafeMaxY ?? 16.5) && Math.abs(p.y - boss.y) < 10) {
      game.damage(18, { x: boss.x, z: boss.z });
    }
    openBossCoreWindow(boss, game, phase >= 2 ? 2.5 : 2.4, 'PRISM EXPOSED');
  },

  caldera_multi(game, boss, t, p, phase, { shotPitch }) {
    const bolts = phase >= 2 ? 7 : phase === 1 ? 5 : 3;
    shootSpread(game, boss, t.angle, shotPitch, bolts, { speed: 44, damage: 16, step: 0.13 });
    const inVert = Math.abs(p.y - t.y) <= (t.halfHeight ?? 4.5);
    if (inVert && pointInBand(p.x, p.z, t.x, t.z, t.angle, t.r + 12, t.halfWidth) && (p.evadeTimer ?? 0) <= 0) {
      game.damage(24, { x: boss.x, z: boss.z });
    }
    if (phase >= 1) {
      const rings = phase >= 2 ? [-11, 11] : [0];
      for (const off of rings) {
        spawnDelayedBossHazard(game, p.x + p.vx * 0.25 + off, p.z + p.vz * 0.25, p.y, { r: 9.5, delay: 1.75, life: 2.25, damage: 24 });
      }
    }
    openBossCoreWindow(boss, game, 2.4, 'CALDERA CORE VENTING');
  },
};

function executeTelegraphedStrike(game, boss, t, p, phase) {
  const angleToPlayer = Math.atan2(p.x - boss.x, -(p.z - boss.z));
  const dx = p.x - boss.x;
  const dy = p.y - boss.y;
  const dz = p.z - boss.z;
  const shotPitch = clamp(Math.atan2(dy, Math.max(1, Math.hypot(dx, dz))), -Math.PI / 3, Math.PI / 3);
  const name = resolveBossName(boss.name || game.bossName) || boss.name || game.bossName;

  const handler = STRIKE_HANDLERS[t.kind];
  if (handler) {
    handler(game, boss, t, p, phase, { angleToPlayer, shotPitch });
  }

  game.emit('bossSignature', { bossName: name, kind: t.kind, phase, x: boss.x, y: boss.y, z: boss.z });
  game.emit('enemyFire', { x: boss.x, y: boss.y, z: boss.z });
}

export function updateBiomeBossTelegraph(game, boss, dt, engaged) {
  const rawName = boss.name || game.bossName;
  const name = resolveBossName(rawName);
  const cfg = name ? SIGNATURE_CONFIG[name] : null;
  if (!cfg) return false;

  const phase = resolveEffectivePhase(boss);

  // Exposed window countdown
  if ((boss.exposedUntil ?? 0) > game.time) {
    const rem = boss.exposedUntil - game.time;
    if (boss.bossTelegraph?.phase === 'open') {
      boss.bossTelegraph.x = boss.x;
      boss.bossTelegraph.y = boss.y;
      boss.bossTelegraph.z = boss.z;
      boss.bossTelegraph.remaining = rem;
    }
  } else if (boss.bossTelegraph?.phase === 'open') {
    boss.bossTelegraph = null;
  }

  // Afterlight Blackout phase 2+ uses blackout-ring.js directly; sync 3D telegraph with it
  if (game.stage === 2 && name === 'Blackout' && phase >= 1) {
    if (boss.blackoutRing?.phase === 'charging') {
      boss.bossTelegraph = {
        kind: 'emp',
        color: cfg.color,
        x: boss.x,
        y: boss.y,
        z: boss.z,
        r: 36,
        angle: boss.angle,
        phase: 'tell',
        bossPhase: phase,
        remaining: Math.max(0, boss.abilityCd ?? 0),
        duration: 0.75,
        label: cfg.label,
        instruction: cfg.instruction,
      };
    } else if (boss.bossTelegraph?.kind === 'emp' && boss.bossTelegraph.phase === 'tell') {
      boss.bossTelegraph = null;
    }
    return false;
  }

  if (!engaged) {
    if (boss.bossTelegraph?.phase === 'tell') clearBossTelegraph(boss);
    return false;
  }

  const p = game.player;
  const tellBase = TELL_TIME[game.difficulty] || 1.25;
  const tellDur = phase >= 2 ? tellBase * 0.84 : phase === 1 ? tellBase * 0.92 : tellBase;
  const phaseFactor = phase >= 2 ? 0.74 : phase === 1 ? 0.96 : 1.28;

  if (boss.bossTelegraph?.phase === 'tell') {
    const t = boss.bossTelegraph;
    t.bossPhase = phase;

    // Tactical counterplay during tell: Flare dazzles Harbor Warden, Coolant staggers thermal/frost/caldera bosses
    if (t.kind === 'spotlight_sweep' && (p.flareActive ?? 0) > 0) {
      openBossCoreWindow(boss, game, 2.4, 'SPOTLIGHT DAZZLED');
      boss.abilityCd = cfg.cooldown * phaseFactor * game.rules.enemyFire;
      boss.abilityTell = false;
      game.emit('bossSignature', { bossName: name, kind: t.kind, interrupted: true, phase, x: boss.x, y: boss.y, z: boss.z });
      return false;
    }
    if (cfg.counterplay.interruptibleBy.includes('coolant') && (boss.coolantStaggerUntil ?? 0) > game.time) {
      openBossCoreWindow(boss, game, 2.8, 'COOLANT BREACH');
      boss.abilityCd = cfg.cooldown * phaseFactor * game.rules.enemyFire;
      boss.abilityTell = false;
      return false;
    }

    t.remaining = Math.max(0, t.remaining - dt);
    boss.warning = Math.max(boss.warning ?? 0, t.remaining);
    if (t.kind === 'aurora') {
      t.angle += dt * (phase >= 2 ? 1.15 : phase === 1 ? 0.95 : 0.65);
    }
    if (t.remaining <= 0) {
      executeTelegraphedStrike(game, boss, t, p, phase);
      boss.abilityCd = cfg.cooldown * phaseFactor * game.rules.enemyFire;
      boss.abilityTell = false;
      return true;
    }
    return false;
  }

  boss.abilityCd = (boss.abilityCd ?? (cfg.cooldown + tellDur) * game.rules.enemyFire) - dt;
  if (boss.abilityCd <= tellDur) {
    const rem = boss.abilityCd > 0 ? Math.min(tellDur, boss.abilityCd) : tellDur;
    const a = Math.atan2(p.x - boss.x, -(p.z - boss.z));
    const isBandOriginPlayer = cfg.kind === 'mortar' || cfg.kind === 'lightning';
    const isAltBand = cfg.kind === 'spotlight_sweep' || cfg.kind === 'armor_shift' || cfg.kind === 'caldera_multi';
    const cycle = isAltBand ? ((boss._telegraphCycle = (boss._telegraphCycle || 0) + 1)) : 0;
    const escape = isAltBand ? (cycle % 2 === 1 ? 'up' : 'down') : cfg.safeLane.escape;
    const mortarAngle = cfg.kind === 'mortar'
      ? (Math.hypot(p.vx, p.vz) > 1 ? Math.atan2(p.vz, p.vx) : a)
      : undefined;

    boss.abilityTell = true;
    boss.warning = Math.max(boss.warning ?? 0, rem);
    boss.bossTelegraph = {
      kind: cfg.kind,
      color: cfg.color,
      x: isBandOriginPlayer ? clamp(p.x + p.vx * 0.3, WORLD.minX + 12, WORLD.maxX - 12) : boss.x,
      y: p.y,
      z: isBandOriginPlayer ? clamp(p.z + p.vz * 0.3, WORLD.minZ + 12, WORLD.maxZ - 12) : boss.z,
      r: cfg.kind === 'frost' ? 38 : cfg.kind === 'emp' ? 36 : cfg.kind === 'aurora' ? 58 : 48,
      halfWidth: cfg.kind === 'corridor' || cfg.kind === 'thermal' ? 8.5 : cfg.kind === 'lightning' ? 6.5 : 8.0,
      halfHeight: isAltBand ? 4.5 : undefined,
      escape,
      mortarAngle,
      angle: a,
      phase: 'tell',
      bossPhase: phase,
      remaining: rem,
      duration: Math.max(rem, tellDur),
      label: cfg.label,
      instruction: cfg.instruction,
    };
    game.emit('bossTell', {
      bossName: name,
      beat: cfg.kind,
      phase,
      text: `${name.toUpperCase()}: ${cfg.label}`,
    });
  }
  return false;
}

export function biomeBossCue(boss) {
  const t = boss?.bossTelegraph;
  if (!t) return null;
  if (t.phase === 'open') {
    return {
      cue: 'open',
      label: t.label || `Core open · ${t.remaining.toFixed(1)}s`,
      instruction: t.instruction || 'Fire for +60% bonus damage',
    };
  }
  return {
    cue: 'tell',
    label: `${t.label} · ${t.remaining.toFixed(1)}s`,
    instruction: t.instruction,
  };
}

/**
 * Bridge nc27-boss-encounters state (Stages 1, 6, 10) into boss.bossTelegraph so
 * 3D ground projections and safe-lane queries match laneContains(encounter.lane).
 */
export function syncBossEncounterTelegraph(boss, game = null) {
  const rawName = boss?.name || game?.bossName;
  const name = resolveBossName(rawName);
  const cfg = name ? SIGNATURE_CONFIG[name] : null;
  const e = boss?.encounter;
  if (!boss || !cfg || !e) return null;

  const phase = resolveEffectivePhase(boss);
  if (e.phase === 'tell' && e.lane) {
    const lane = e.lane;
    const fx = Math.sin(lane.angle);
    const fz = -Math.cos(lane.angle);
    const ox = lane.x - fx * (lane.halfLength - 6);
    const oz = lane.z - fz * (lane.halfLength - 6);
    const r = Math.max(12, lane.halfLength * 2 - 18);
    boss.abilityTell = true;
    boss.bossTelegraph = {
      kind: cfg.kind,
      color: cfg.color,
      x: ox,
      y: lane.y,
      z: oz,
      laneCenterX: lane.x,
      laneCenterZ: lane.z,
      halfLength: lane.halfLength,
      r,
      halfWidth: lane.halfWidth,
      halfHeight: lane.halfHeight,
      escape: lane.escape,
      angle: lane.angle,
      phase: 'tell',
      bossPhase: phase,
      remaining: Math.max(0, e.remaining ?? 0),
      duration: Math.max(0.1, e.duration || e.remaining || 1.5),
      label: cfg.label,
      instruction: cfg.instruction,
      syncedFromEncounter: true,
    };
    return boss.bossTelegraph;
  }

  if ((e.phase === 'recovery' || e.phase === 'vulnerable') && e.coreOpen) {
    const rem = Math.max(0, e.phase === 'vulnerable' ? (e.timer ?? 0) : (e.remaining ?? 0));
    const dur = Math.max(0.1, e.duration || rem || 2.4);
    if (game && Number.isFinite(game.time)) {
      boss.exposedUntil = Math.max(boss.exposedUntil ?? 0, game.time + rem);
    }
    boss.abilityTell = false;
    boss.bossTelegraph = {
      kind: 'open',
      color: '#9dffe5',
      x: boss.x,
      y: boss.y,
      z: boss.z,
      r: 12,
      angle: boss.angle,
      phase: 'open',
      bossPhase: phase,
      remaining: rem,
      duration: dur,
      label: `${cfg.counterplay.coreReason} · +60% DMG`,
      instruction: 'Fire pulse cannons and rockets now!',
      syncedFromEncounter: true,
    };
    return boss.bossTelegraph;
  }

  if (boss.bossTelegraph?.syncedFromEncounter) {
    boss.bossTelegraph = null;
    boss.abilityTell = false;
  }
  return boss.bossTelegraph ?? null;
}

/**
 * Build exact 3D ground telegraph projection descriptors (bands & rings) for all 10
 * bosses across Phases 1..3 so view.js renders every twin corridor, multi-mortar,
 * and 3-beam sweep accurately.
 */
export function buildBossTelegraphDescriptors(boss) {
  const t = boss?.bossTelegraph;
  if (!t) return null;
  const phase = t.bossPhase ?? resolveEffectivePhase(boss);
  const progress = clamp(1 - (t.remaining ?? 0) / Math.max(0.1, t.duration || 1.2), 0, 1);
  const bands = [];
  const rings = [];

  if (t.phase === 'open' || t.kind === 'open') {
    rings.push({ x: t.x, z: t.z, radius: t.r || 12, fillScale: 1 });
  } else if (t.kind === 'spotlight_sweep' || t.kind === 'armor_shift' || t.kind === 'caldera_multi') {
    const alongMax = (t.r || 48) + 12;
    const totalLen = alongMax + 6;
    const midOffset = (alongMax - 6) * 0.5;
    const fx = Math.sin(t.angle);
    const fz = -Math.cos(t.angle);
    bands.push({
      x: t.x + fx * midOffset,
      z: t.z + fz * midOffset,
      width: (t.halfWidth ?? 8.0) * 2,
      length: totalLen,
      rotationY: -t.angle,
    });
    rings.push({ x: boss.x ?? t.x, z: boss.z ?? t.z, radius: 10, fillScale: 0 });
  } else if (t.kind === 'corridor' || t.kind === 'thermal') {
    const alongMax = (t.r || 48) + 12;
    const totalLen = alongMax + 6;
    const midOffset = (alongMax - 6) * 0.5;
    for (const a of laneAnglesFor(t, phase)) {
      const fx = Math.sin(a);
      const fz = -Math.cos(a);
      bands.push({
        x: t.x + fx * midOffset,
        z: t.z + fz * midOffset,
        width: (t.halfWidth ?? 8.5) * 2,
        length: totalLen,
        rotationY: -a,
      });
    }
  } else if (t.kind === 'mortar') {
    for (const pos of mortarPositions(t, phase)) {
      rings.push({ x: pos.x, z: pos.z, radius: 9.5, fillScale: Math.max(0.15, progress) });
    }
  } else if (t.kind === 'lightning') {
    rings.push({ x: t.x, z: t.z, radius: 34, fillScale: Math.max(0.1, progress) });
    for (const a of laneAnglesFor(t, phase)) {
      bands.push({ x: t.x, z: t.z, width: 13.6, length: 68, rotationY: -a });
    }
  } else if (t.kind === 'aurora') {
    const bx = boss.x ?? t.x;
    const bz = boss.z ?? t.z;
    const reach = t.r || 58;
    const totalLen = reach + 6;
    const midOffset = (reach - 6) * 0.5;
    rings.push({ x: bx, z: bz, radius: 10, fillScale: 0 });
    for (const a of laneAnglesFor(t, phase)) {
      const fx = Math.sin(a);
      const fz = -Math.cos(a);
      bands.push({
        x: bx + fx * midOffset,
        z: bz + fz * midOffset,
        width: 12.4,
        length: totalLen,
        rotationY: -a,
      });
    }
  } else {
    const rad = t.r || 36;
    rings.push({ x: t.x, z: t.z, radius: rad, fillScale: Math.max(0.05, progress) });
  }

  return {
    phase: t.phase,
    kind: t.kind,
    color: t.color || '#ff9d54',
    progress,
    escape: t.escape ?? null,
    bands,
    rings,
  };
}

const STAGE_MAP_KINDS = Object.freeze([
  'harbor', 'canal', 'islands', 'canyon', 'snow',
  'citadel', 'rain', 'wildfire', 'glacier', 'volcano',
]);

/**
 * Authoritative 10-stage vertical flight corridor contract (GAME-03).
 * Guarantees every stage 0..9 across every operational phase maintains a continuous
 * >= 5.0m hazard-free altitude band [safeMinY, safeMaxY], eliminating the Stage 9
 * Polar Crown EMP/icing/flak triple-stack trap.
 */
export function computeStageAltitudeEnvelope(stage, state = {}) {
  const s = clamp(Math.floor(Number(stage) || 0), 0, 9);
  const mapKind = STAGE_MAP_KINDS[s];
  const phase = state.phase || 'patrol';
  const radarSuppressed = Boolean(state.radarSuppressed);
  const floodgateCleared = Boolean(state.floodgateCleared);

  const flakCeilingY = s === 0 ? null : 24.0;
  const icingCeilingY = (s === 4 || s === 8) ? 23.0 : null;
  const samCeilingY = (s === 3 && !radarSuppressed) ? 22.0 : null;

  let safeMinY = 5.0;
  let safeMaxY = 36.0;
  if (flakCeilingY !== null) safeMaxY = Math.min(safeMaxY, flakCeilingY);
  if (icingCeilingY !== null) safeMaxY = Math.min(safeMaxY, icingCeilingY);
  if (samCeilingY !== null) safeMaxY = Math.min(safeMaxY, samCeilingY);

  // Stage 7 Rainfall Basin: active flood surge raises safe floor above 9.5m crest + 1.8m clearance
  if (s === 6 && phase === 'flood_crest' && !floodgateCleared) {
    safeMinY = 11.3;
  }
  // Stage 9 Polar Crown: EMP / Borealis aurora sweep preserves a guaranteed 11.5m low-lagoon pocket [5.0, 16.5]
  if (s === 8 && (phase === 'emp_wave' || phase === 'boss_phase_2')) {
    safeMinY = 5.0;
    safeMaxY = 16.5;
  }
  // Stage 10 Stormbreak Caldera: inner crater rim thermal phase requires clearing 10.1m rim + clearance
  if (s === 9 && phase === 'set_piece') {
    safeMinY = 11.9;
  }

  const bandHeight = Number((safeMaxY - safeMinY).toFixed(3));
  return {
    stage: s,
    mapKind,
    phase,
    safeMinY,
    safeMaxY,
    bandHeight,
    flakCeilingY,
    icingCeilingY,
    samCeilingY,
    valid: bandHeight >= 5.0,
  };
}

export function validateAllStageAltitudeEnvelopes() {
  const phases = ['patrol', 'set_piece', 'boss_phase_1', 'boss_phase_2', 'emp_wave', 'flood_crest'];
  const envelopes = [];
  let minBandHeight = Infinity;
  let valid = true;
  for (let stage = 0; stage < 10; stage++) {
    for (const phase of phases) {
      const env = computeStageAltitudeEnvelope(stage, { phase });
      envelopes.push(env);
      if (env.bandHeight < minBandHeight) minBandHeight = env.bandHeight;
      if (!env.valid) valid = false;
    }
  }
  return { valid, minBandHeight, envelopes };
}
