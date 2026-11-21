import { clamp } from './config.js';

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
  for (const solid of game.obstacles) {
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
  for (const solid of game.obstacles) {
    if (solid.h > low && (solid.bottom ?? -Infinity) < high && overlapsRect(x, z, solid, radius)) return true;
  }
  for (const site of game.rescues) {
    if (site.platform && site.y > low && deckBottom(site) < high && movingDeckOverlaps(site, x, z, radius)) return true;
  }
  return false;
}

export function updateAltitude(game, command, dt) {
  const p = game.player, plane = game.aircraft === 'airplane';
  const stick = Number.isFinite(command) ? clamp(command, -1, 1) : 0;
  // Collective can change lift in a stationary hover. An airplane's climb rate
  // depends on forward airspeed, and its elevator levels off more gradually.
  const airspeed = Math.hypot(p.vx, p.vz);
  const limits = game.altitudeLimits(p.x, p.z, p.y);
  const agl = p.y - limits.min;
  if (!plane) {
    // Effective Translational Lift (ETL): rotor outruns its own downwash recirculation between 5 and 24 m/s.
    p.etl = clamp((airspeed - 4.5) / 13.5, 0, 1) * clamp((34 - airspeed) / 12, 0.35, 1);
    // Vortex Ring State (VRS / settling with power): steep vertical descent in own downwash column at low horizontal speed.
    const inVrsEnvelope = agl > 6 && airspeed < 4.2 && p.vy < -7.2;
    const escapingVrs = airspeed >= 4.2 || p.boosting || (p.winchBoost ?? 0) > 0 || agl <= 6 || p.vy > -3.5;
    if (inVrsEnvelope) {
      p.vrs = clamp((p.vrs || 0) + dt * 0.72, 0, 1);
    } else if (escapingVrs) {
      p.vrs = Math.max(0, (p.vrs || 0) - dt * (airspeed >= 5.5 || p.boosting ? 3.2 : 1.8));
    }
    p.groundEffectFactor = agl >= 0 && agl < 3.6 ? clamp(1 - agl / 3.6, 0, 1) : 0;
  } else {
    p.etl = 0;
    p.vrs = 0;
    p.groundEffectFactor = 0;
  }
  const etlClimbBonus = !plane && stick > 0 ? 1 + (p.etl || 0) * 0.14 : 1;
  const vrsClimbPenalty = !plane && stick > 0 && (p.vrs || 0) > 0.25 ? 1 - (p.vrs || 0) * 0.48 : 1;
  const rotorPenalty = (p.rotorStress || 0) > 0 && stick > 0 ? 0.86 : 1;
  const icingClimbPenalty = stick > 0 && (p.icing || 0) > 0.1 ? 1 - (p.icing || 0) * (plane ? 0.35 : 0.42) : 1;
  const rate = plane
    ? clamp(airspeed, 14, 58) * (stick < 0 ? .57 : .42 * icingClimbPenalty)
    : (stick < 0 ? 12 : 15 * etlClimbBonus * vrsClimbPenalty * rotorPenalty * icingClimbPenalty);
  p.vy += (stick * rate - p.vy) * (1 - Math.exp(-(plane ? 3.5 : 8) * dt));
  if (!plane && (p.vrs || 0) > 0.35 && stick > 0) {
    // Pulling collective inside an active vortex ring without forward cyclic airspeed deepens recirculation sink.
    p.vy -= (p.vrs || 0) * 3.4 * dt;
  }
  if (!stick && Math.abs(p.vy) < .025) p.vy = 0;
  // Subtle helicopter ground-effect cushion softens low-level touchdowns onto decks and streets.
  if (!plane && agl >= 0 && agl < 3.5 && p.vy < -1.5 && stick >= -0.25) {
    const cushion = 1 - agl / 3.5;
    p.vy *= 1 - clamp(cushion * dt * 4.5, 0, 0.55);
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
