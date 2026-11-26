import { WORLD, clamp } from './config.js';
import {
  CRUISE_ALTITUDE,
  HULL_CLEARANCE,
  MAX_ALTITUDE,
  altitudeLimits,
  rescueAltitudeRange,
  skyhookAltitude,
} from './altitude.js';

const ELEVATED_CRUISE_MAPS = new Set(['canyon', 'glacier', 'volcano']);
const FLAK_CEILING_SAFE_Y = 21.5;

function overlapsRect(x, z, rect, radius) {
  return (
    Math.abs(x - rect.x) < (rect.w ?? 0) * 0.5 + radius &&
    Math.abs(z - rect.z) < (rect.d ?? 0) * 0.5 + radius
  );
}

function safeAltitudeLimits(game, x, z, y, radius = 2.4) {
  if (typeof game?.altitudeLimits === 'function') {
    const res = game.altitudeLimits(x, z, y, radius);
    if (res && Number.isFinite(res.min) && Number.isFinite(res.max)) return res;
  }
  if (game?.layout && game?.mission?.base) {
    return altitudeLimits(game, x, z, y, radius);
  }
  let min = HULL_CLEARANCE;
  let max = MAX_ALTITUDE;
  for (const solid of game?.obstacles ?? []) {
    if (!overlapsRect(x, z, solid, radius)) continue;
    if (y <= (solid.bottom ?? -Infinity) - HULL_CLEARANCE + 1e-6) {
      max = Math.min(max, solid.bottom - HULL_CLEARANCE);
    } else {
      min = Math.max(min, solid.h + HULL_CLEARANCE);
    }
  }
  return { min, max, surface: min - HULL_CLEARANCE };
}

function resolveManualCommand(input) {
  if (!input || typeof input !== 'object') return { active: false, command: 0 };
  const directAlt = Number.isFinite(input.altitude) && input.altitude !== 0 ? input.altitude : 0;
  if (directAlt !== 0) return { active: true, command: clamp(directAlt, -1, 1) };

  const directVert = Number.isFinite(input.vertical) && input.vertical !== 0 ? input.vertical : 0;
  if (directVert !== 0) return { active: true, command: clamp(directVert, -1, 1) };

  const touchDir = (input.climb ? 1 : 0) - (input.descend ? 1 : 0);
  if (touchDir !== 0) return { active: true, command: clamp(touchDir, -1, 1) };

  const wheelDelta = Number.isFinite(input.wheelTrimDelta) && input.wheelTrimDelta !== 0 ? input.wheelTrimDelta : 0;
  if (wheelDelta !== 0) return { active: true, command: clamp(wheelDelta, -1, 1) };

  const wheelOffset =
    Number.isFinite(input.wheelTrimOffset) && Math.abs(input.wheelTrimOffset) > 1e-4
      ? input.wheelTrimOffset
      : 0;
  const wheelPulse =
    typeof input.wheelPulse === 'number' && Number.isFinite(input.wheelPulse) && input.wheelPulse !== 0
      ? input.wheelPulse
      : input.wheelPulse === true && wheelOffset !== 0
        ? wheelOffset
        : 0;
  if (wheelPulse !== 0) return { active: true, command: clamp(wheelPulse, -1, 1) };
  if (wheelOffset !== 0) return { active: true, command: clamp(wheelOffset, -1, 1) };

  return { active: false, command: 0 };
}

function pdCommand(targetY, currentY, vy, { kp = 0.24, kd = 0.14, deadband = 0.3, maxCmd = 0.65 } = {}) {
  const error = targetY - currentY;
  if (Math.abs(error) <= deadband && Math.abs(vy) <= 0.35) return 0;
  return clamp(error * kp - vy * kd, -maxCmd, maxCmd);
}

function collectExtractionPads(game) {
  const pads = [];
  const base = game?.mission?.base ?? game?.extractionZones?.home ?? game?.missionDef?.extractionZones?.home;
  if (base && Number.isFinite(base.x) && Number.isFinite(base.z)) {
    pads.push({ x: base.x, z: base.z, y: Number.isFinite(base.y) ? base.y : 1.5, kind: 'home' });
  }
  const farp = game?.farpPad;
  if (farp && farp.captured !== false && Number.isFinite(farp.x) && Number.isFinite(farp.z)) {
    pads.push({ x: farp.x, z: farp.z, y: Number.isFinite(farp.y) ? farp.y : 1.5, kind: 'farp' });
  } else {
    const regFarp = game?.extractionZones?.farp ?? game?.missionDef?.extractionZones?.farp;
    if (!farp && regFarp && regFarp.captured === true && Number.isFinite(regFarp.x) && Number.isFinite(regFarp.z)) {
      pads.push({ x: regFarp.x, z: regFarp.z, y: Number.isFinite(regFarp.y) ? regFarp.y : 1.5, kind: 'farp' });
    }
  }
  const vessel =
    game?.forwardVessel ??
    game?.extractionZones?.forwardVessel ??
    game?.missionDef?.extractionZones?.forwardVessel;
  if (vessel && vessel.active !== false && Number.isFinite(vessel.x) && Number.isFinite(vessel.z)) {
    pads.push({ x: vessel.x, z: vessel.z, y: Number.isFinite(vessel.y) ? vessel.y : 2.0, kind: 'vessel' });
  }
  return pads;
}

function findNearestLzPad(game, px, pz, horizSpeed, plane) {
  const onboardCount = Math.max(game?.cargo ?? 0, game?.sarState?.onboard ?? 0);
  const carryingCargo = onboardCount > 0 || Boolean(game?.hotExtractionActive);
  if (!carryingCargo) return null;

  const maxSpeed = plane ? Infinity : (game?.speed || 26) * 1.25;
  if (!plane && horizSpeed > maxSpeed) return null;

  const lzRadius = plane ? 34 : 26;
  let nearest = null;
  let bestDist = lzRadius;
  for (const pad of collectExtractionPads(game)) {
    const d = Math.hypot(px - pad.x, pz - pad.z);
    if (d <= bestDist) {
      bestDist = d;
      nearest = pad;
    }
  }
  return nearest;
}

function findNearestShelter(game, px, pz, vx, vz, plane) {
  if (game?.cabinFull) return null;
  if (game?.sarState && game.sarState.onboard >= game.sarState.cabinCapacity) return null;

  const shelterRadius = plane ? 38 : 26;
  const maxPlaneSpeed = (game?.speed || 31) * 1.45;
  if (plane && Math.hypot(vx, vz) > maxPlaneSpeed) return null;

  const candidates = [...(game?.rescues ?? [])];
  if (game?.bonusSpotter?.status === 'waiting') candidates.push(game.bonusSpotter);

  let nearest = null;
  let bestDist = shelterRadius;
  for (const site of candidates) {
    if (!site || site.status !== 'waiting') continue;
    if (site.remainingEvacuees != null && site.remainingEvacuees <= 0) continue;
    if (game?.isRescueLocked?.(site)) continue;
    const d = Math.hypot(px - site.x, pz - site.z);
    if (d > bestDist) continue;
    if (!plane) {
      const relSpeed = Math.hypot(vx - (site.vx || 0), vz - (site.vz || 0));
      if (relSpeed > 14.5) continue;
    }
    bestDist = d;
    nearest = site;
  }
  return nearest;
}

/**
 * Compute contextual altitude collective/elevator command in [-1, 1].
 * Yields 100% immediately to manual R/F, touch, mouse-wheel pulse, or smartAltitude=false.
 */
export function computeSmartAltitudeCommand(game, input = {}, dt = 1 / 60) {
  const safeDt = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.25) : 1 / 60;
  const p = game?.player ?? {};
  const px = Number.isFinite(p.x) ? p.x : 0;
  const pz = Number.isFinite(p.z) ? p.z : 0;
  const py = Number.isFinite(p.y) ? p.y : CRUISE_ALTITUDE;
  const vx = Number.isFinite(p.vx) ? p.vx : 0;
  const vy = Number.isFinite(p.vy) ? p.vy : 0;
  const vz = Number.isFinite(p.vz) ? p.vz : 0;
  const plane = game?.aircraft === 'airplane';

  const limitsNow = safeAltitudeLimits(game, px, pz, py, 2.4);
  const clampedCurrentY = clamp(py, limitsNow.min, Math.max(limitsNow.min, limitsNow.max));

  const manual = resolveManualCommand(input);
  if (manual.active || game?.settings?.smartAltitude === false) {
    return {
      command: manual.command,
      mode: 'manual',
      targetY: clampedCurrentY,
    };
  }

  const horizSpeed = Math.hypot(vx, vz);
  const candidateLz = findNearestLzPad(game, px, pz, horizSpeed, plane);
  const candidateShelter = findNearestShelter(game, px, pz, vx, vz, plane);
  const mustOffload = Boolean(
    game?.cabinFull ||
    (game?.sarState && game.sarState.onboard >= game.sarState.cabinCapacity) ||
    game?.hotExtractionActive
  );
  const lzDist = candidateLz ? Math.hypot(px - candidateLz.x, pz - candidateLz.z) : Infinity;
  const shelterDist = candidateShelter ? Math.hypot(px - candidateShelter.x, pz - candidateShelter.z) : Infinity;
  let nearestLz = null;
  let nearestShelter = null;
  if (candidateLz && (mustOffload || !candidateShelter || lzDist <= shelterDist)) {
    nearestLz = candidateLz;
  } else {
    nearestShelter = candidateShelter;
  }
  const nearApproachPad = Boolean(nearestLz || nearestShelter);

  // Look ahead along velocity (or airplane heading) for rising terrain/obstacles.
  const heading = Number.isFinite(p.angle) ? p.angle : 0;
  const dirX = horizSpeed >= 1 ? vx / horizSpeed : plane ? Math.sin(heading) : 0;
  const dirZ = horizSpeed >= 1 ? vz / horizSpeed : plane ? -Math.cos(heading) : 0;
  const lookSpeed = plane ? Math.max(horizSpeed, game?.speed || 31) : horizSpeed;
  const lookDistances =
    lookSpeed > 1 ? [lookSpeed * 0.35, lookSpeed * 0.75, Math.min(34, lookSpeed * 1.25)] : [];

  let maxAheadMin = limitsNow.min;
  for (const d of lookDistances) {
    const aheadLimits = safeAltitudeLimits(game, px + dirX * d, pz + dirZ * d, py, 2.6);
    if (aheadLimits.min > maxAheadMin) maxAheadMin = aheadLimits.min;
  }

  const ceilingSafe = Math.max(limitsNow.min, limitsNow.max - 0.35);
  const floorTrigger = limitsNow.min + (nearApproachPad ? 1.2 : 2.1);
  const projectedY = py + Math.min(0, vy) * Math.max(0.5, safeDt * 10);
  const terrainThreat =
    py < floorTrigger ||
    projectedY < limitsNow.min + (nearApproachPad ? 0.9 : 1.4) ||
    maxAheadMin + 1.8 > py;

  if (terrainThreat) {
    const desiredClearY = Math.max(limitsNow.min + 2.6, maxAheadMin + 2.6, py + 2.0);
    const targetY = clamp(desiredClearY, limitsNow.min, ceilingSafe);
    const rawCmd = pdCommand(targetY, py, vy, { kp: 0.42, kd: 0.14, deadband: 0.15, maxCmd: 1 });
    const command = targetY > py ? clamp(Math.max(0.28, rawCmd), 0.15, 1) : rawCmd;
    return { command, mode: 'smart_terrain', targetY };
  }

  if (nearestLz) {
    const padLimits = safeAltitudeLimits(game, nearestLz.x, nearestLz.z, py, 2.4);
    const desiredLz = plane
      ? Math.max(padLimits.min + 3.0, nearestLz.y + 8.5)
      : Math.max(padLimits.min + 2.2, nearestLz.y + 6.5);
    const maxLzY = Math.min(20, ceilingSafe);
    const minLzY = Math.min(maxLzY, padLimits.min + 1.5);
    const targetY = clamp(desiredLz, minLzY, maxLzY);
    const command = pdCommand(targetY, py, vy, { kp: 0.28, kd: 0.14, deadband: 0.25, maxCmd: 0.75 });
    return { command, mode: 'smart_lz', targetY };
  }

  if (nearestShelter) {
    const siteLimits = safeAltitudeLimits(game, nearestShelter.x, nearestShelter.z, py, 2.4);
    const range =
      typeof game?.rescueAltitudeRange === 'function'
        ? game.rescueAltitudeRange(nearestShelter)
        : rescueAltitudeRange(nearestShelter, plane);
    const hookY =
      typeof game?.pickupAltitude === 'function'
        ? game.pickupAltitude(nearestShelter)
        : skyhookAltitude(nearestShelter);
    const rawShelter = plane ? hookY : Math.max(11.5, (nearestShelter.y ?? 8) + 6.5);
    const maxShelterY = Math.min(range.max - (plane ? 0.5 : 1.5), ceilingSafe);
    const minShelterY = Math.min(maxShelterY, Math.max(range.min + 1.0, siteLimits.min + (plane ? 1.5 : 2.0)));
    const targetY = clamp(rawShelter, minShelterY, maxShelterY);
    const command = pdCommand(targetY, py, vy, { kp: 0.28, kd: 0.14, deadband: 0.25, maxCmd: 0.75 });
    return { command, mode: 'smart_shelter', targetY };
  }

  const wantsTerrainContour = Boolean(
    p.lowCover === true ||
    input?.terrainContour === true ||
    game?.settings?.terrainContour === true
  );
  if (wantsTerrainContour) {
    const contourTarget = clamp(
      Math.max(limitsNow.min + 3.2, maxAheadMin + 2.8, Math.min(py, 12.5)),
      limitsNow.min + 2.2,
      Math.min(13.2, ceilingSafe)
    );
    const command = pdCommand(contourTarget, py, vy, { kp: 0.24, kd: 0.14, deadband: 0.4, maxCmd: 0.5 });
    return { command, mode: 'terrain_contour', targetY: contourTarget };
  }

  const mapKind = game?.mission?.mapKind;
  const baseCruise = ELEVATED_CRUISE_MAPS.has(mapKind)
    ? Math.min(FLAK_CEILING_SAFE_Y, CRUISE_ALTITUDE + 2)
    : CRUISE_ALTITUDE;
  const terrainCruiseFloor = Math.max(limitsNow.min + 4.5, maxAheadMin + 3.5);
  const desiredCruise =
    terrainCruiseFloor > baseCruise ? terrainCruiseFloor : baseCruise;
  const targetY = clamp(desiredCruise, limitsNow.min, ceilingSafe);
  const command = pdCommand(targetY, py, vy, { kp: 0.22, kd: 0.13, deadband: 0.35, maxCmd: 0.55 });
  return { command, mode: 'cruise', targetY };
}

function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function angleDelta(from, to) {
  return Math.atan2(Math.sin(to - from), Math.cos(to - from));
}

/**
 * Compute smooth progressive soft-bank turn-in near arena perimeter walls.
 * Releases authority cleanly as soon as the aircraft velocity/heading turns back inward.
 */
export function computeArenaSoftBank(game, input = {}, dt = 1 / 60, worldBounds = WORLD) {
  const bounds = worldBounds ?? WORLD;
  const minX = Number.isFinite(bounds.minX) ? bounds.minX : WORLD.minX;
  const maxX = Number.isFinite(bounds.maxX) ? bounds.maxX : WORLD.maxX;
  const minZ = Number.isFinite(bounds.minZ) ? bounds.minZ : WORLD.minZ;
  const maxZ = Number.isFinite(bounds.maxZ) ? bounds.maxZ : WORLD.maxZ;
  const cx = (minX + maxX) * 0.5;
  const cz = (minZ + maxZ) * 0.5;

  const p = game?.player ?? {};
  const px = Number.isFinite(p.x) ? p.x : 0;
  const pz = Number.isFinite(p.z) ? p.z : 0;
  const vx = Number.isFinite(p.vx) ? p.vx : 0;
  const vz = Number.isFinite(p.vz) ? p.vz : 0;
  const angle = Number.isFinite(p.angle) ? p.angle : 0;
  const plane = game?.aircraft === 'airplane';
  const rawMx = Number.isFinite(input?.moveX) ? clamp(input.moveX, -1, 1) : 0;

  const speed = Math.hypot(vx, vz) || (plane ? game?.speed || 31 : 0);
  const fwdX = Math.sin(angle);
  const fwdZ = -Math.cos(angle);
  const dirX = speed > 0.5 ? vx / speed : fwdX;
  const dirZ = speed > 0.5 ? vz / speed : fwdZ;

  const lookahead = plane ? 0.9 : 0.35;
  const aheadX = px + dirX * speed * lookahead;
  const aheadZ = pz + dirZ * speed * lookahead;

  const softMargin = plane ? 16 : 12;
  const hardBeyond = plane ? 14 : 6;
  const span = softMargin + hardBeyond;

  const westRaw = clamp((minX + softMargin - aheadX) / span, 0, 1);
  const eastRaw = clamp((aheadX - (maxX - softMargin)) / span, 0, 1);
  const northRaw = clamp((minZ + softMargin - aheadZ) / span, 0, 1);
  const southRaw = clamp((aheadZ - (maxZ - softMargin)) / span, 0, 1);

  const westT = px < minX + 4 || dirX < 0.15 ? westRaw : 0;
  const eastT = px > maxX - 4 || dirX > -0.15 ? eastRaw : 0;
  const northT = pz < minZ + 4 || dirZ < 0.15 ? northRaw : 0;
  const southT = pz > maxZ - 4 || dirZ > -0.15 ? southRaw : 0;

  const rawMax = Math.max(westT, eastT, northT, southT);
  if (rawMax <= 0) {
    return {
      active: false,
      edgeFactor: 0,
      yawCommand: rawMx,
      targetBank: clamp(rawMx * (plane ? 0.58 : 0.34), -0.58, 0.58),
      pushX: 0,
      pushZ: 0,
    };
  }

  let inX = westT - eastT;
  let inZ = northT - southT;
  const inLen = Math.hypot(inX, inZ);
  if (inLen <= 1e-6) {
    inX = cx - px;
    inZ = cz - pz;
  }
  const normLen = Math.hypot(inX, inZ) || 1;
  const nx = inX / normLen;
  const nz = inZ / normLen;

  // Release assist smoothly if the aircraft is already pointed back inside, unless dangerously close to wall.
  const inwardAlignment = dirX * nx + dirZ * nz;
  const nearHardWall =
    px < minX + 6 || px > maxX - 6 || pz < minZ + 6 || pz > maxZ - 6;
  const alignmentMask = nearHardWall
    ? 1
    : clamp(1 - smoothstep(0.15, 0.65, inwardAlignment), 0, 1);

  const edgeFactor = clamp(smoothstep(0, 1, rawMax) * alignmentMask, 0, 1);
  if (edgeFactor <= 1e-4) {
    return {
      active: false,
      edgeFactor: 0,
      yawCommand: rawMx,
      targetBank: clamp(rawMx * (plane ? 0.58 : 0.34), -0.58, 0.58),
      pushX: 0,
      pushZ: 0,
    };
  }

  const desiredAngle = Math.atan2(nx, -nz);
  let delta = angleDelta(angle, desiredAngle);
  if (Math.abs(delta) > 2.55) {
    // Near head-on approach to a wall: respect pilot's turn direction if held,
    // otherwise turn toward the side of the arena with more clearance.
    if (Math.abs(rawMx) > 0.1) {
      delta = Math.sign(rawMx) * Math.PI;
    } else {
      const rightDot = dirX * (cz - pz) - dirZ * (cx - px);
      const dir = rightDot >= 0 ? 1 : -1;
      delta = dir * Math.PI;
    }
  }
  const returnYaw = clamp(delta * 1.4, -1, 1);
  const yawCommand = clamp(rawMx * (1 - edgeFactor) + returnYaw * edgeFactor, -1, 1);
  const targetBank = clamp(yawCommand * (plane ? 0.58 : 0.34), -0.58, 0.58);

  const cushionSpeed = plane ? 0 : Math.min(18, Math.max(6, speed * 0.65)) * edgeFactor;
  const pushX = nx * cushionSpeed;
  const pushZ = nz * cushionSpeed;

  return {
    active: true,
    edgeFactor,
    yawCommand,
    targetBank,
    pushX,
    pushZ,
  };
}
