import { clamp } from './config.js';
import { queryObstacleBox } from './engine/spatial-hash.js';

export const CRUISE_ALTITUDE = 18;
export const MAX_ALTITUDE = 64;
export const HULL_CLEARANCE = 1.8;
const EPSILON = 1e-6;

function overlapsRect(x, z, rect, radius) {
  return Math.abs(x - rect.x) < rect.w / 2 + radius && Math.abs(z - rect.z) < rect.d / 2 + radius;
}

/** The map slabs, exposed canyon/lagoon and pad use the rendered world's metre scale. */
export function terrainHeight(layout, base, x, z, radius = 0) {
  let ground = layout.waterY ?? -.75;
  if (layout.kind === 'canyon') ground = -14.9;
  if (layout.kind === 'wildfire') ground = -4.09;
  if (layout.kind === 'volcano') ground = -3.225;
  if (layout.frozenLagoon && overlapsRect(x, z, layout.frozenLagoon, radius)) ground = layout.frozenLagoon.y + .075;
  for (const land of layout.land) {
    if (overlapsRect(x, z, land, radius)) ground = Math.max(ground, 1.05);
  }
  if (Math.abs(x - base.x) < 15 + radius && Math.abs(z - base.z) < 13 + radius) ground = Math.max(ground, base.y);
  return ground;
}

function movingDeckOverlaps(site, x, z, radius) {
  const dx = x - site.x, dz = z - site.z;
  const { type, path, loop } = site.platform;
  if(type==='gondola')return Math.abs(dx)<site.platform.halfWidth+radius && Math.abs(dz)<site.platform.halfLength+radius;
  // Trains and non-looping convoys back up with their body facing along the first track segment.
  const fixed = type === 'train' || (type === 'convoy' && !loop);
  const heading = fixed && path?.length > 1 ? Math.atan2(path[1].x - path[0].x, path[0].z - path[1].z) : site.angle;
  const sin = Math.sin(heading), cos = Math.cos(heading);
  const side = dx * cos + dz * sin, aft = dz * cos - dx * sin;
  const train = site.platform.type === 'train', boat = site.platform.type === 'boat';
  return Math.abs(side) < (boat ? 3.3 : 1.8) + radius &&
    aft > -(boat ? 5.8 : 2.8) - radius && aft < (train ? 15 : boat ? 6.1 : 9.2) + radius;
}

function deckBottom(site) {
  if(site.platform.type==='gondola')return site.y-site.platform.depth;
  return site.platform.type === 'train' ? site.y - 2.6 : -Infinity;
}

/** Select the connected vertical interval on the aircraft's current side of any overhead span. */
export function altitudeLimits(game, x, z, y, radius) {
  let min = terrainHeight(game.layout, game.mission.base, x, z, radius) + HULL_CLEARANCE;
  let max = MAX_ALTITUDE;
  const nearObstacles = queryObstacleBox(game.obstacles, x - radius, x + radius, z - radius, z + radius);
  for (let i = 0; i < nearObstacles.length; i++) {
    const solid = nearObstacles[i];
    if (!overlapsRect(x, z, solid, radius)) continue;
    if (y <= (solid.bottom ?? -Infinity) - HULL_CLEARANCE + EPSILON) max = Math.min(max, solid.bottom - HULL_CLEARANCE);
    else min = Math.max(min, solid.h + HULL_CLEARANCE);
  }
  for (const site of game.rescues) {
    if (!site.platform || !movingDeckOverlaps(site, x, z, radius)) continue;
    const underside = deckBottom(site) - HULL_CLEARANCE;
    const belowMovingCar=site.platform.type==='gondola' && y < site.y-site.platform.depth/2;
    if (y <= underside + EPSILON || belowMovingCar) max = Math.min(max, underside);
    else min = Math.max(min, site.y + HULL_CLEARANCE);
  }
  return { min, max, surface: min - HULL_CLEARANCE };
}

export function isBlocked(game, x, z, radius, y) {
  if (y < 4 && y < terrainHeight(game.layout, game.mission.base, x, z, radius) + HULL_CLEARANCE - EPSILON) return true;
  const low = y - HULL_CLEARANCE + EPSILON, high = y + HULL_CLEARANCE - EPSILON;
  const nearObstacles = queryObstacleBox(game.obstacles, x - radius, x + radius, z - radius, z + radius);
  for (let i = 0; i < nearObstacles.length; i++) {
    const solid = nearObstacles[i];
    if (solid.h > low && (solid.bottom ?? -Infinity) < high && overlapsRect(x, z, solid, radius)) return true;
  }
  for (const site of game.rescues) {
    if (site.platform && site.y > low && deckBottom(site) < high && movingDeckOverlaps(site, x, z, radius)) return true;
  }
  return false;
}

function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

export function updateAltitude(game, command, dt) {
  const p = game.player, plane = game.aircraft === 'airplane';
  const stick = Number.isFinite(command) ? clamp(command, -1, 1) : 0;
  // Collective can change lift in a stationary hover. An airplane's climb rate
  // depends on forward airspeed, bank angle, and elevator trim.
  const airspeed = Math.hypot(p.vx, p.vz);
  const limits = game.altitudeLimits(p.x, p.z, p.y);
  const agl = p.y - limits.min;
  let geCeiling = 3.6, overPad = false, overWater = false;
  if (!plane) {
    p.loadFactor = 1;
    // Smooth Effective Translational Lift (ETL): rotor outruns its own downwash recirculation.
    const etlRise = smoothstep(3.8, 17.5, airspeed);
    const etlHighTaper = 1 - 0.55 * smoothstep(24, 38, airspeed);
    p.etl = clamp(etlRise * etlHighTaper, 0, 1);
    // Smooth Vortex Ring State (VRS / settling with power): steep vertical sink in own downwash column.
    const sinkDepth = smoothstep(-6.0, -9.2, p.vy);
    const lowAirspeed = 1 - smoothstep(2.2, 4.8, airspeed);
    const aglEnvelope = smoothstep(5.0, 8.5, agl);
    const vrsBuild = sinkDepth * lowAirspeed * aglEnvelope;
    const escapingVrs =
      airspeed >= 4.4 || p.boosting || (p.winchBoost ?? 0) > 0 || agl <= 5.5 || p.vy > -3.5;
    if (vrsBuild > 0.05 && !escapingVrs) {
      p.vrs = clamp((p.vrs || 0) + dt * (0.45 + 0.45 * vrsBuild), 0, 1);
    } else if (escapingVrs) {
      p.vrs = Math.max(0, (p.vrs || 0) - dt * (airspeed >= 5.5 || p.boosting ? 3.4 : 2.0));
    }
    const baseTerrain = terrainHeight(game.layout, game.mission.base, p.x, p.z, 0);
    const waterLevel = (game.layout?.waterY ?? -0.75) + 0.15;
    overPad =
      limits.surface > baseTerrain + 0.25 ||
      (Math.abs(p.x - game.mission.base.x) < 16 && Math.abs(p.z - game.mission.base.z) < 14);
    overWater =
      !overPad &&
      game.layout?.terrain !== 'dry' &&
      game.layout?.terrain !== 'lava' &&
      limits.surface <= waterLevel;
    geCeiling = overPad ? 4.2 : overWater ? 3.8 : 3.6;
    p.groundEffectFactor =
      agl >= 0 && agl < geCeiling ? Math.pow(clamp(1 - agl / geCeiling, 0, 1), 1.15) : 0;
  } else {
    p.etl = 0;
    p.vrs = 0;
    p.groundEffectFactor = 0;
  }
  const bank = Number.isFinite(p.bank) ? clamp(p.bank, -1.2, 1.2) : 0;
  const cosBank = Math.max(0.55, Math.cos(bank));
  const absBank = Math.abs(bank);
  const cruiseRef = Math.max(14, game.speed || 31);
  if (plane) p.loadFactor = 1 / cosBank;

  const etlClimbBonus = !plane && stick > 0 ? 1 + (p.etl || 0) * 0.15 : 1;
  const vrsClimbPenalty = !plane && stick > 0 && (p.vrs || 0) > 0.25 ? 1 - (p.vrs || 0) * 0.48 : 1;
  const rotorPenalty = (p.rotorStress || 0) > 0 && stick > 0 ? 0.86 : 1;
  const icingClimbPenalty = stick > 0 && (p.icing || 0) > 0.1 ? 1 - (p.icing || 0) * (plane ? 0.35 : 0.42) : 1;
  const liftRatio = clamp(airspeed / cruiseRef, 0.68, 1.32);
  const rate = plane
    ? clamp(airspeed, 14, 58) * (stick < 0 ? .57 : .42 * cosBank * (0.68 + 0.32 * liftRatio) * icingClimbPenalty)
    : (stick < 0 ? 12 : 15 * etlClimbBonus * vrsClimbPenalty * rotorPenalty * icingClimbPenalty);

  let targetVy = stick * rate;
  const slowBankSink = plane && absBank > 0.14 && stick >= -0.05 && airspeed < cruiseRef * 0.92;
  if (slowBankSink) {
    const stallMargin = 1 - clamp((airspeed - 14) / Math.max(1, cruiseRef * 0.92 - 14), 0, 1);
    targetVy -= (1 - cosBank) * stallMargin * 5.5;
  }
  p.vy += (targetVy - p.vy) * (1 - Math.exp(-(plane ? 3.5 : 8) * dt));
  if (!plane && (p.vrs || 0) > 0.35 && stick > 0) {
    // Pulling collective inside an active vortex ring without forward cyclic airspeed deepens recirculation sink.
    p.vy -= (p.vrs || 0) * 3.2 * dt;
  }
  if (!stick && !slowBankSink && Math.abs(p.vy) < .025) p.vy = 0;
  // Helicopter ground-effect cushion softens low-level touchdowns onto pads, decks, and water.
  if (!plane && agl >= 0 && agl < geCeiling && p.vy < -0.5 && stick >= -0.35) {
    const cushionStrength = overPad ? 5.6 : overWater ? 4.4 : 4.8;
    p.vy *= 1 - clamp(p.groundEffectFactor * dt * cushionStrength, 0, 0.6);
  }
  const requested = p.y + p.vy * dt;
  p.y = clamp(requested, limits.min, limits.max);
  if (p.y !== requested) {
    p.vy = 0;
    if (p.y === limits.min) p.vrs = 0;
  }
  const pitch = plane ? Math.atan2(p.vy, Math.max(airspeed, 1)) : p.vy * .006;
  p.pitch += (pitch - p.pitch) * (1 - Math.exp(-7 * dt));
}

export function skyhookAltitude(site) {
  return Math.max(14, site.y + 7.5);
}

export function rescueAltitudeRange(site, plane) {
  if (plane) {
    const ring = skyhookAltitude(site);
    return { min: Math.max(site.y + 2, ring - 5), max: ring + 5 };
  }
  return { min: site.y + HULL_CLEARANCE, max: site.y + 17 };
}

/** Clip the swept pass to the hook's vertical window before measuring distance to its moving center. */
export function crossesRescueWindow(start, end, site, range, radius) {
  // Measure the swept hook relative to the car's deck at both ends of this tick.
  const deckShift = site.platform?.type === 'gondola' ? site.y - (site.previousY ?? site.y) : 0;
  const startY = (start.y ?? end.y) + deckShift, dy = end.y - startY;
  let entry = 0, exit = 1;
  if (dy) {
    const a = (range.min - startY) / dy, b = (range.max - startY) / dy;
    entry = Math.max(0, Math.min(a, b)); exit = Math.min(1, Math.max(a, b));
    if (entry > exit) return false;
  } else if (startY < range.min || startY > range.max) return false;
  const x = start.x - (site.previousX ?? site.x), z = start.z - (site.previousZ ?? site.z);
  const dx = end.x - site.x - x, dz = end.z - site.z - z, length2 = dx * dx + dz * dz;
  const t = length2 ? clamp(-(x * dx + z * dz) / length2, entry, exit) : entry;
  return Math.hypot(x + t * dx, z + t * dz) < radius;
}

export function hazardAtAltitude(hazard, y) {
  if (hazard.kind === 'traffic') return Math.abs(y - hazard.y) <= 4.8;
  if (hazard.kind === 'cargo') return y >= hazard.y - 4 && y <= 29;
  return y <= (hazard.kind === 'fire' ? 34 : 48);
}

/**
 * Compute the continuous safe altitude corridor [minY, maxY] at the player's X/Z.
 * Enforces >= 5.0m corridor width across terrain, flak ceilings, boss freeze ceilings,
 * Borealis EMP counter windows, and altitude weather shifts.
 */
export function computeSafeAltitudeBand(game) {
  const p = game?.player ?? { x: 0, y: CRUISE_ALTITUDE, z: 0 };
  const limits = game?.layout && game?.mission?.base
    ? altitudeLimits(game, p.x ?? 0, p.z ?? 0, p.y ?? CRUISE_ALTITUDE, 2.4)
    : { min: HULL_CLEARANCE, max: MAX_ALTITUDE };

  let minY = limits.min;
  let maxY = Math.max(limits.min + 6, limits.max);
  const activeHazards = [];

  const slice = game?.lateMissionSlice;
  const empClimbWindow = Boolean(
    slice?.active &&
    slice.stage === 8 &&
    (slice.empCycle === 'telegraph' ||
      slice.empCycle === 'pulse' ||
      (Number.isFinite(slice.empSafeUntil) && slice.empSafeUntil > (game?.time ?? 0)))
  );

  if (empClimbWindow && (slice.empCycle === 'telegraph' || slice.empCycle === 'pulse')) {
    const safeHighMin = Math.max(minY, slice.empSafeCeilingY ?? 27);
    const lowBandWidth = 13.5 - minY;
    if ((p.y ?? CRUISE_ALTITUDE) <= 15 && lowBandWidth >= 5.0) {
      return {
        minY,
        maxY: 13.5,
        width: 13.5 - minY,
        activeHazards: ['borealis_emp_mid_band'],
      };
    }
    return {
      minY: safeHighMin,
      maxY: Math.max(safeHighMin + 6, maxY),
      width: Math.max(safeHighMin + 6, maxY) - safeHighMin,
      activeHazards: ['borealis_emp_low_band'],
    };
  }

  if (!empClimbWindow) {
    const activeFlak = !game?.flakCeilingCleared && (game?.enemies || []).some(e => !e.dead && e.type === 'flak');
    if (activeFlak) {
      const flakCap = Math.max(game?.tacticalLinks?.flakCeilingMeters ?? 24, minY + 6);
      maxY = Math.min(maxY, flakCap);
      activeHazards.push('flak_ceiling');
    }

    const boss = game?.boss;
    const bossName = boss?.name || game?.bossName;
    if (boss && !boss.dead && (bossName === 'Whiteout' || bossName === 'Borealis') && (boss.phase || 0) >= 1) {
      maxY = Math.min(maxY, Math.max(23, minY + 6));
      activeHazards.push('freeze_ceiling');
    }

    const aw = game?.altWeatherShift;
    const suppressWeather = Boolean(game?.boss || game?.bossSpawned || game?.hotExtractionActive);
    if (aw?.mode === 'active' && !suppressWeather) {
      if (aw.hazard === 'high_lightning') {
        maxY = Math.min(maxY, Math.max(22, minY + 6));
        activeHazards.push('high_lightning');
      } else if (aw.hazard === 'low_haze') {
        const hazeFloor = Math.min(18, maxY - 6);
        if (hazeFloor > minY) {
          minY = hazeFloor;
          activeHazards.push('low_haze');
        }
      }
    }
  }

  if (maxY - minY < 5.0) {
    maxY = minY + 5.0;
  }
  return {
    minY,
    maxY,
    width: maxY - minY,
    activeHazards,
  };
}
