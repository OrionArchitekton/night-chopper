import * as THREE from 'three';
import { FlightGame } from '../../src/game.js';
import { MISSIONS, WORLD, dist, clamp } from '../../src/config.js';
import { createWorld } from '../../src/world.js';
import { activeUrgentRescue, chooseRadioOrder } from '../../src/mission-overhaul.js';
import { computeActiveOptionalCrises } from '../../src/sortie-director.js';
import { isBorealisEmpClimbWindow } from '../../src/missions/missions-late.js';
import { closestServicePad } from '../../src/mission-expansion.js';
import { isBossTelegraphSafe } from '../../src/boss-signatures.js';
import { laneContains } from '../../src/nc27-boss-encounters.js';

export const DEFAULT_DT = 1 / 60;
export const DEFAULT_UPGRADE_PATH = [
  'armor',
  'guns',
  'armor',
  'guns',
  'rockets',
  'rockets',
  'rotor',
  'rotor',
  'armor',
];

export const DEFAULT_RANK3_SPECIALIZATIONS = Object.freeze({
  armor: 'reactive_shield',
  guns: 'ion_arc_rounds',
  rotor: 'vectored_thrusters',
  rockets: 'thermobaric_warhead',
});

const angleDelta = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
const angleTo = (a, b) => Math.atan2(b.x - a.x, -(b.z - a.z));

export function buildUpgradesForStage(stageIndex, upgradePath = DEFAULT_UPGRADE_PATH) {
  const upgrades = { armor: 0, guns: 0, rotor: 0, rockets: 0 };
  for (const key of upgradePath.slice(0, Math.max(0, stageIndex))) {
    if (key && Object.hasOwn(upgrades, key)) {
      upgrades[key] = Math.min(3, upgrades[key] + 1);
    }
  }
  return upgrades;
}

export function navigateAroundObstacles(game, goal, plane, navAltitude = null) {
  const p = game.player;
  if (!goal || !Number.isFinite(goal.x) || !Number.isFinite(goal.z)) {
    return { x: p.x, z: p.z };
  }
  const r = plane ? 7 : 4;
  const refY = Number.isFinite(navAltitude) ? navAltitude : Math.max(16.2, p.y || 18);
  const obstacles = (game.obstacles || []).filter((o) => o.h > refY - 0.8);
  const clear = (a, b) => {
    const d = dist(a, b);
    const n = Math.max(1, Math.ceil(d / 3));
    for (let i = 1; i <= n; i++) {
      const x = a.x + ((b.x - a.x) * i) / n;
      const z = a.z + ((b.z - a.z) * i) / n;
      if (
        obstacles.some(
          (o) => Math.abs(x - o.x) < o.w / 2 + r && Math.abs(z - o.z) < o.d / 2 + r
        )
      ) {
        return false;
      }
    }
    return true;
  };
  if (clear(p, goal)) return goal;

  const nodes = [p, goal];
  for (const o of obstacles) {
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const point = {
          x: o.x + sx * (o.w / 2 + r + 2.2),
          z: o.z + sz * (o.d / 2 + r + 2.2),
        };
        if (
          point.x > WORLD.minX + 4 &&
          point.x < WORLD.maxX - 4 &&
          point.z > WORLD.minZ + 4 &&
          point.z < WORLD.maxZ - 4 &&
          !game.isBlocked(point.x, point.z, r, refY)
        ) {
          nodes.push(point);
        }
      }
    }
  }

  const costs = nodes.map(() => Infinity);
  const previous = [];
  const visited = new Set();
  costs[0] = 0;
  for (let count = 0; count < nodes.length; count++) {
    let at = -1;
    let best = Infinity;
    for (let i = 0; i < nodes.length; i++) {
      if (!visited.has(i) && costs[i] < best) {
        best = costs[i];
        at = i;
      }
    }
    if (at < 0) break;
    if (at === 1) {
      let next = 1;
      while (previous[next] > 0) next = previous[next];
      return nodes[next];
    }
    visited.add(at);
    for (let i = 0; i < nodes.length; i++) {
      if (!visited.has(i) && clear(nodes[at], nodes[i])) {
        const cost = costs[at] + dist(nodes[at], nodes[i]);
        if (cost < costs[i]) {
          costs[i] = cost;
          previous[i] = at;
        }
      }
    }
  }
  return goal;
}

/**
 * Evaluate the unobstructed safe altitude envelope [min, max] on the current tick.
 * Detects contradictory altitude traps (such as Stage 9 Borealis EMP >27m colliding
 * with active flak >24m and Borealis wing icing >23m, or altWeatherShift clamps).
 */
export function evaluateTickAltitudeEnvelope(game, { forceRawOverlay = false } = {}) {
  if (!forceRawOverlay && typeof game.getSafeAltitudeBand === 'function') {
    const band = game.getSafeAltitudeBand();
    const late = game.lateMissionSlice;
    const inEmpWindow =
      late?.active &&
      late.stage === 8 &&
      (late.empCycle === 'telegraph' || late.empCycle === 'pulse');
    const exempted = typeof isBorealisEmpClimbWindow === 'function' && isBorealisEmpClimbWindow(game);
    const mandateTrapConflict = Boolean(inEmpWindow && !exempted && band.width < 5.0);
    return {
      limitsMin: Number(band.minY.toFixed(2)),
      limitsMax: Number(band.maxY.toFixed(2)),
      maxSafeSpanMeters: Number(band.width.toFixed(2)),
      safeBands: [{ min: band.minY, max: band.maxY, span: band.width }],
      mandateTrapConflict,
      conflictDetail: mandateTrapConflict ? 'borealis_emp_unexempted_ceiling_trap' : null,
    };
  }
  const p = game.player;
  const limits = game.altitudeLimits(p.x, p.z, p.y);
  const minBound = Number.isFinite(limits?.min) ? limits.min : 4;
  const maxBound = Number.isFinite(limits?.max) ? limits.max : 38;
  const blocked = [];

  const flakAlive =
    !game.flakCeilingCleared &&
    (game.enemies || []).some((e) => !e.dead && e.type === 'flak' && dist(e, p) < 88);
  if (flakAlive) {
    const flakCeil = game.tacticalLinks?.flakCeilingMeters ?? 24;
    blocked.push({ min: flakCeil, max: maxBound + 10, reason: 'flak_ceiling' });
  }

  const canyonSlice = game.earlyMissionSlice;
  if (
    canyonSlice?.active &&
    canyonSlice.stage === 3 &&
    !(canyonSlice.suppressRemaining > 0) &&
    !(game.samSuppressedTimer > 0)
  ) {
    blocked.push({
      min: canyonSlice.ceilingMeters ?? 22,
      max: maxBound + 10,
      reason: 'canyon_sam_ceiling',
    });
  }

  if (game.missionOverhaul && game.stageTwist?.icing) {
    blocked.push({ min: 23.5, max: maxBound + 10, reason: 'frostline_icing' });
  }

  const boss = game.boss;
  if (
    game.missionOverhaul &&
    boss &&
    !boss.dead &&
    (boss.phase || 0) >= 1 &&
    (boss.name === 'Whiteout' || boss.name === 'Borealis')
  ) {
    blocked.push({ min: 23, max: maxBound + 10, reason: 'boss_freeze_ceiling' });
  }

  const aw = game.altWeatherShift;
  if (aw && aw.mode === 'active') {
    if (aw.hazard === 'high_lightning') {
      blocked.push({ min: 22, max: maxBound + 10, reason: 'upper_air_lightning' });
    } else if (aw.hazard === 'low_haze') {
      blocked.push({ min: -10, max: 18, reason: 'low_deck_haze' });
    }
  }

  let requiredMinY = null;
  let requiredReason = null;
  const late = game.lateMissionSlice;
  if (
    late?.active &&
    late.stage === 8 &&
    (late.empCycle === 'telegraph' || late.empCycle === 'pulse')
  ) {
    const empOrigin = late.empOrigin || { x: 0, z: -40 };
    if (dist(p, empOrigin) <= (late.empRadius || 42)) {
      requiredMinY = late.empSafeCeilingY ?? 27;
      requiredReason = 'borealis_emp_safe_ceiling';
    }
  }

  // Merge blocked intervals clipped to [minBound, maxBound]
  const clipped = blocked
    .map((b) => ({
      min: Math.max(minBound, b.min),
      max: Math.min(maxBound, b.max),
      reason: b.reason,
    }))
    .filter((b) => b.max > b.min)
    .sort((a, b) => a.min - b.min);

  const merged = [];
  for (const seg of clipped) {
    const last = merged.at(-1);
    if (!last || seg.min > last.max) {
      merged.push({ min: seg.min, max: seg.max, reasons: [seg.reason] });
    } else {
      last.max = Math.max(last.max, seg.max);
      if (!last.reasons.includes(seg.reason)) last.reasons.push(seg.reason);
    }
  }

  const safeBands = [];
  let cursor = minBound;
  for (const seg of merged) {
    if (seg.min > cursor) {
      safeBands.push({ min: cursor, max: seg.min, span: seg.min - cursor });
    }
    cursor = Math.max(cursor, seg.max);
  }
  if (maxBound > cursor) {
    safeBands.push({ min: cursor, max: maxBound, span: maxBound - cursor });
  }

  const maxSafeSpanMeters = safeBands.reduce((m, s) => Math.max(m, s.span), 0);

  let mandateTrapConflict = false;
  let conflictDetail = null;
  if (requiredMinY !== null) {
    const mandatedSafe = safeBands.filter((b) => b.max > requiredMinY);
    const mandatedSpan = mandatedSafe.reduce(
      (m, b) => Math.max(m, b.max - Math.max(b.min, requiredMinY)),
      0
    );
    if (mandatedSpan < 3.0) {
      mandateTrapConflict = true;
      const overlappingReasons = clipped
        .filter((b) => b.max > requiredMinY)
        .map((b) => b.reason);
      conflictDetail = `${requiredReason}(>=${requiredMinY}m) overlaps [${overlappingReasons.join(', ')}]`;
    }
  }

  return {
    limitsMin: Number(minBound.toFixed(2)),
    limitsMax: Number(maxBound.toFixed(2)),
    maxSafeSpanMeters: Number(maxSafeSpanMeters.toFixed(2)),
    safeBands,
    mandateTrapConflict,
    conflictDetail,
  };
}

export function countActiveCrises(game) {
  if (game?.sortieDirector && typeof computeActiveOptionalCrises === 'function') {
    return computeActiveOptionalCrises(game);
  }
  const active = [];
  if (activeUrgentRescue(game)) active.push('urgent_rescue');
  if (game.radioChoice && !game.radioChoice.resolved) active.push('radio_choice');
  if (game.escortDefense?.active) active.push('escort_ambush');
  if ((game.enemies || []).some((e) => !e.dead && e.type === 'dropship')) active.push('dropship');
  if (game.altWeatherShift?.mode === 'active') active.push(`alt_weather_${game.altWeatherShift.hazard}`);
  if (game.whiteoutState?.phase === 'squall') active.push('whiteout_squall');
  if (
    (game.firebreakStates || []).some(
      (fb) => !fb.resolved && !fb.failed && fb.warned && game.time > (fb.cooledUntil || 0)
    )
  ) {
    active.push('firebreak_surge');
  }
  return active;
}

function hasNonFiniteState(game) {
  const p = game.player;
  if (!p || ![p.x, p.y, p.z, p.vx, p.vz, p.hp, p.maxHp, p.energy].every(Number.isFinite)) {
    return true;
  }
  for (const e of game.enemies || []) {
    if (!e.dead && ![e.x, e.y, e.z, e.hp].every(Number.isFinite)) return true;
  }
  for (const r of game.rescues || []) {
    if (![r.x, r.y, r.z].every(Number.isFinite)) return true;
  }
  return false;
}

function resolveZoneLockCombatTarget(game, rescue) {
  const lock = game.getRescueLock(rescue);
  if (!lock) return null;
  if (lock.target && !lock.target.dead) return lock.target;
  if (lock.kind === 'flood_surge') {
    return (
      (game.destructibles || []).find(
        (d) => !d.dead && (d.kind === 'capacitor' || d.kind === 'radar')
      ) || null
    );
  }
  return null;
}

function chooseCombatAndNavObjective(game, plane) {
  const p = game.player;
  const boss = game.boss && !game.boss.dead ? game.boss : null;

  // 1. Hot Extraction: immediately fly to Home Base to finish mission
  if (game.hotExtractionActive) {
    return { mode: 'offload', goal: game.mission.base, combatTarget: null };
  }

  // 2. Boss shield relay pylons take top combat priority when boss is active
  if (boss) {
    const pylons = (game.enemies || [])
      .filter((e) => !e.dead && e.type === 'pylon')
      .sort((a, b) => dist(p, a) - dist(p, b));
    if (pylons.length > 0 && (game.finalRescueLocked || dist(p, boss) < 70)) {
      return { mode: 'attack_target', goal: pylons[0], combatTarget: pylons[0] };
    }
    if (game.finalRescueLocked) {
      return { mode: 'boss_duel', goal: boss, combatTarget: boss };
    }
  }

  // 3. Complete active sling delivery if target rescue site is near or convenient
  if (game.slingMission?.carrying && !game.slingMission.completed) {
    const slingSite = game.rescues[game.slingMission.targetSiteIndex];
    if (slingSite && dist(p, slingSite) < 65) {
      return { mode: 'sling_drop', goal: slingSite, combatTarget: null };
    }
  }

  // 4. Offload when cabin is full, or when carrying cargo and no unlocked non-final rescues remain
  const waiting = (game.rescues || []).filter((r) => r.status === 'waiting');
  const unlockedWaiting = waiting.filter((r) => !game.isRescueLocked(r));
  const bestPad = game.missionOverhaul
    ? closestServicePad(game) || game.mission.base
    : game.mission.base;

  if (game.cabinFull || (game.cargo > 0 && waiting.length === 0)) {
    return { mode: 'offload', goal: bestPad, combatTarget: null };
  }
  if (game.cargo > 0 && unlockedWaiting.length === 0 && game.finalRescueLocked && boss) {
    if (dist(p, bestPad) < 48 || game.cargo >= Math.max(2, game.cabinCapacity - 1)) {
      return { mode: 'offload', goal: bestPad, combatTarget: null };
    }
  }

  // 5. Urgent rescue or Firebreak rescue if unlocked
  const urgent = activeUrgentRescue(game);
  if (urgent && !game.isRescueLocked(urgent)) {
    return { mode: 'rescue', goal: urgent, rescue: urgent, combatTarget: null };
  }
  const urgentFirebreak = (game.firebreakStates || [])
    .filter((fb) => !fb.resolved && !fb.failed)
    .map((fb) => game.rescues[fb.siteIndex])
    .find((r) => r && r.status === 'waiting' && !game.isRescueLocked(r));
  if (urgentFirebreak) {
    return { mode: 'rescue', goal: urgentFirebreak, rescue: urgentFirebreak, combatTarget: null };
  }

  // 6. Nearest unlocked rescue
  if (unlockedWaiting.length > 0) {
    const sorted = [...unlockedWaiting].sort((a, b) => dist(p, a) - dist(p, b));
    return { mode: 'rescue', goal: sorted[0], rescue: sorted[0], combatTarget: null };
  }

  // 7. All remaining waiting rescues are locked: break a zone lock!
  for (const lockedSite of waiting) {
    const lock = game.getRescueLock(lockedSite);
    if (lock?.allowLowCoverBypass && !plane) {
      return { mode: 'low_cover_rescue', goal: lockedSite, rescue: lockedSite, combatTarget: null };
    }
    const lockTarget = resolveZoneLockCombatTarget(game, lockedSite);
    if (lockTarget) {
      return { mode: 'attack_target', goal: lockTarget, combatTarget: lockTarget };
    }
  }

  // 8. Boss fallback or Home Base offload
  if (boss) {
    return { mode: 'boss_duel', goal: boss, combatTarget: boss };
  }
  return { mode: 'offload', goal: game.mission.base, combatTarget: null };
}

export function runSortieAutopilot(
  game,
  {
    maxSeconds = 320,
    dt = DEFAULT_DT,
    useInputControllerFlag = true,
    useSalvo = true,
    attachWorldObstacles = true,
  } = {}
) {
  const scene = attachWorldObstacles ? new THREE.Scene() : null;
  const world = attachWorldObstacles ? createWorld(scene, game.mission) : null;
  if (world) {
    game.setObstacles(world.obstacles);
  }

  const expectedSliceActive = Boolean(
    game.earlySlice?.active || game.afterlightSlice?.active || game.lateSlice?.active
  );
  const sliceRef = game.earlySlice || game.afterlightSlice || game.lateSlice || null;

  game.start();

  let waypoint = null;
  let nextPathAt = 0;
  let minHull = game.player.hp;
  let bossKills = 0;
  let warnings = 0;
  let frame1SlingTriggered = false;
  let minSafeAltitudeCorridorMeters = Infinity;
  let altitudeTrapConflicts = 0;
  const altitudeTrapSamples = [];
  let maxConcurrentCrises = 0;
  let toastOverwriteCollisions = 0;
  let lastToastAt = -Infinity;
  let lastToastDuration = 0;
  let bossEngagedTicks = 0;
  let bossTelegraphObserved = false;
  let pylonsDestroyed = 0;
  let hardpointsBroken = 0;
  let urgentCallsEmitted = 0;
  let urgentRescuesCompleted = 0;
  let hotExfilTriggered = false;
  let hotExfilCompleted = false;
  let weatherFrontActivated = false;
  let venturiShearObserved = false;
  let nanDetected = false;
  const offloadZonesUsed = new Set();
  let planeExitLoopTarget = null;
  let salvoPaintTicks = 0;

  const maxFrames = Math.ceil(maxSeconds / dt);

  try {
    for (let frame = 0; frame < maxFrames && game.state === 'playing'; frame++) {
      const p = game.player;
      const plane = game.aircraft === 'airplane';

      if (game.radioChoice && !game.radioChoice.resolved) {
        chooseRadioOrder(game, 0);
      }

      const plan = chooseCombatAndNavObjective(game, plane);
      let navGoal = plan.goal || game.mission.base;
      let desiredY = 18;

      if (plan.mode === 'offload') {
        const pad = plan.goal || game.mission.base;
        // Fly at safe cruise height (18m) across city blocks; descend into [12, 18] near pad (inBaseAltitudeRange is <= 22m)
        desiredY = dist(p, pad) < 15 ? clamp((pad.y ?? 1.5) + 12, 11, 18) : 18.5;
        if (plane && game.baseVisit && dist(p, pad) < 16) {
          if (!planeExitLoopTarget || dist(p, planeExitLoopTarget) < 8) {
            const awayX = clamp(pad.x + (pad.x < 0 ? 36 : -36), WORLD.minX + 14, WORLD.maxX - 14);
            const awayZ = clamp(pad.z + (pad.z > 0 ? -36 : 36), WORLD.minZ + 14, WORLD.maxZ - 14);
            planeExitLoopTarget = { x: awayX, z: awayZ };
          }
          navGoal = planeExitLoopTarget;
        } else {
          planeExitLoopTarget = null;
        }
      } else if (plan.mode === 'rescue' || plan.mode === 'low_cover_rescue') {
        const site = plan.rescue;
        const altRange = game.rescueAltitudeRange(site);
        const nearSite = dist(p, site) < (plane ? 28 : 16);
        desiredY = !nearSite
          ? Math.max(18, clamp((altRange.min + altRange.max) * 0.5, altRange.min + 1, altRange.max - 1))
          : plan.mode === 'low_cover_rescue'
            ? clamp(altRange.min + 0.8, 5, 11.2)
            : clamp((altRange.min + altRange.max) * 0.5, altRange.min + 0.8, altRange.max - 0.8);
        if (plane && site.platform) {
          const lead = Math.min(1.2, (dist(p, site) / Math.max(20, game.speed)) * 0.5);
          navGoal = {
            x: clamp(site.x + (site.vx || 0) * lead, WORLD.minX + 8, WORLD.maxX - 8),
            z: clamp(site.z + (site.vz || 0) * lead, WORLD.minZ + 8, WORLD.maxZ - 8),
          };
        }
      } else if (plan.mode === 'sling_drop') {
        desiredY = dist(p, plan.goal) < 18 ? clamp((plan.goal.y ?? 10) + 6, 12, 20) : 18.5;
      } else if (plan.mode === 'attack_target') {
        const tgt = plan.combatTarget;
        desiredY = clamp(tgt.y ?? 17.5, 13, 21);
        if (!plane) {
          const standOff = 28;
          const a = Math.atan2(p.z - tgt.z, p.x - tgt.x) + 0.25;
          navGoal = {
            x: clamp(tgt.x + Math.cos(a) * standOff, WORLD.minX + 10, WORLD.maxX - 10),
            z: clamp(tgt.z + Math.sin(a) * standOff, WORLD.minZ + 10, WORLD.maxZ - 10),
          };
        } else if (dist(p, tgt) < 16) {
          navGoal = {
            x: clamp(tgt.x + (tgt.x < 0 ? 44 : -44), WORLD.minX + 14, WORLD.maxX - 14),
            z: clamp(tgt.z + (tgt.z < 0 ? 44 : -44), WORLD.minZ + 14, WORLD.maxZ - 14),
          };
        }
      } else if (plan.mode === 'boss_duel') {
        const boss = plan.combatTarget;
        desiredY = clamp(boss.y ?? 18, 14, 21);
        if (boss.encounter?.lane && laneContains(boss.encounter.lane, p)) {
          desiredY =
            boss.encounter.lane.escape === 'up'
              ? Math.min(23, boss.encounter.lane.y + 6.5)
              : Math.max(9, boss.encounter.lane.y - 6.5);
        }
        if (!plane) {
          const orbitAngle = Math.atan2(p.z - boss.z, p.x - boss.x) + 0.45;
          navGoal = {
            x: clamp(boss.x + Math.cos(orbitAngle) * 32, WORLD.minX + 10, WORLD.maxX - 10),
            z: clamp(boss.z + Math.sin(orbitAngle) * 32, WORLD.minZ + 10, WORLD.maxZ - 10),
          };
        } else if (dist(p, boss) < 18) {
          navGoal = {
            x: clamp(boss.x + (boss.x < 0 ? 48 : -48), WORLD.minX + 14, WORLD.maxX - 14),
            z: clamp(boss.z + (boss.z < 0 ? 48 : -48), WORLD.minZ + 14, WORLD.maxZ - 14),
          };
        }
      }

      // Stay below active flak/SAM/icing ceilings when not forced to climb over tall obstacles
      const flakThreat =
        !game.flakCeilingCleared && (game.enemies || []).some((e) => !e.dead && e.type === 'flak');
      if (flakThreat && plan.mode !== 'rescue') {
        desiredY = Math.min(desiredY, 20.5);
      }
      if (game.stage === 3 && !(game.samSuppressedTimer > 0) && plan.mode !== 'rescue') {
        desiredY = Math.min(desiredY, 19.5);
      }

      // Dodge active delayed ground/air hazard spheres
      const imminentHazard = (game.hazards || []).find(
        (h) => !h.hit && Math.hypot(p.x - h.x, p.z - h.z) < (h.r || 9) + 4
      );
      if (imminentHazard) {
        const away = Math.atan2(p.z - imminentHazard.z, p.x - imminentHazard.x);
        navGoal = {
          x: clamp(imminentHazard.x + Math.cos(away) * ((imminentHazard.r || 9) + 16), WORLD.minX + 8, WORLD.maxX - 8),
          z: clamp(imminentHazard.z + Math.sin(away) * ((imminentHazard.r || 9) + 16), WORLD.minZ + 8, WORLD.maxZ - 8),
        };
      }

      if (game.time >= nextPathAt || !waypoint || dist(p, waypoint) < 6) {
        waypoint = navigateAroundObstacles(game, navGoal, plane, Math.max(16.2, desiredY));
        nextPathAt = game.time + 0.45;
      }

      const dx = waypoint.x - p.x;
      const dz = waypoint.z - p.z;
      const desiredHeading = Math.atan2(dx, -dz);
      let moveX = plane
        ? clamp(angleDelta(p.angle, desiredHeading) * 2.6, -1, 1)
        : clamp(dx / 8, -1, 1);
      let moveZ = plane ? 1 : clamp(dz / 8, -1, 1);

      if (!plane) {
        if (plan.mode === 'offload' && dist(p, plan.goal) < 5.2) {
          moveX = 0;
          moveZ = 0;
        } else if (
          (plan.mode === 'rescue' || plan.mode === 'low_cover_rescue') &&
          plan.rescue &&
          !plan.rescue.platform &&
          dist(p, plan.rescue) < 5.5
        ) {
          moveX = 0;
          moveZ = 0;
        } else if (
          (plan.mode === 'rescue' || plan.mode === 'low_cover_rescue') &&
          plan.rescue?.platform &&
          dist(p, plan.rescue) < 5.8
        ) {
          moveX = 0;
          moveZ = 0;
        }
      }

      let vertical = 0;
      const limitsHere = game.altitudeLimits(p.x, p.z, p.y);
      const clampedTargetY = clamp(desiredY, limitsHere.min + 0.8, limitsHere.max - 0.5);
      if (p.y > clampedTargetY + 1.1) vertical = -1;
      else if (p.y < clampedTargetY - 1.1) vertical = 1;

      const nearestHostile = game.nearestEnemy(74, plane);
      const aimTarget = plan.combatTarget || nearestHostile;
      const aimDist = aimTarget ? dist(p, aimTarget) : Infinity;
      const incomingSam = (game.shots || []).some(
        (s) => s.enemy && s.sam && !s.dead && dist(s, p) < 36
      );
      const threatShot = (game.shots || []).some(
        (s) => s.enemy && !s.dead && dist(s, p) < 18
      );
      const bossUnsafe =
        game.boss &&
        !game.boss.dead &&
        ((game.boss.bossTelegraph && !isBossTelegraphSafe(game.boss, p)) ||
          (game.boss.encounter?.lane && laneContains(game.boss.encounter.lane, p)));

      const needCoolant =
        p.suppressCd <= 0 &&
        ((p.icing ?? 0) > 0.25 ||
          (p.rotorStress ?? 0) > 0 ||
          (p.avionicsGlitch ?? 0) > 0 ||
          (p.winchStrain ?? 0) > 0 ||
          (game.boss &&
            !game.boss.dead &&
            dist(p, game.boss) < 28 &&
            ['Firebrand', 'Tempest', 'Ridgekeeper', 'Whiteout'].includes(game.boss.name)) ||
          (game.firebreakStates || []).some(
            (fb) => !fb.resolved && game.rescues[fb.siteIndex] && dist(p, game.rescues[fb.siteIndex]) < 36
          ));

      const wantRocket = Boolean(aimTarget && aimDist < (plane ? 88 : 66) && p.rockets > 0 && p.rocketCd <= 0);
      let rocketHold = undefined;
      if (useSalvo) {
        if (wantRocket && salvoPaintTicks < 14 && p.rockets >= 2) {
          rocketHold = true;
          salvoPaintTicks++;
        } else {
          rocketHold = false;
          salvoPaintTicks = 0;
        }
      }

      const wantBoost =
        Boolean(imminentHazard || bossUnsafe || threatShot) ||
        (!plane && plan.mode === 'offload' && game.hotExtractionActive && dist(p, plan.goal) > 22 && p.energy > 35);

      const input = {
        moveX,
        moveZ,
        vertical,
        firing: Boolean(aimTarget && aimDist < 82) || !game.missionOverhaul,
        autoAim: plane && !plan.combatTarget,
        aimX: aimTarget?.x,
        aimY: aimTarget?.y ?? 17.5,
        aimZ: aimTarget?.z,
        aimId: aimTarget && aimTarget.type ? aimTarget.id : undefined,
        aimActive: Boolean(aimTarget),
        rocket: wantRocket,
        ...(useSalvo ? { rocketHold } : {}),
        shield: p.shieldCd <= 0,
        flare: p.flareCd <= 0 && (incomingSam || (game.samLock ?? 0) > 0.45 || (p.spotted ?? 0) > 0 || (game.radarJammed ?? 0) > 0),
        suppress: needCoolant,
        boost: wantBoost,
        wingmateCmd: p.wingmateCmdCd <= 0 && Boolean(game.relay?.pose),
        fromInputController: Boolean(useInputControllerFlag),
      };

      const prevPylons = (game.enemies || []).filter((e) => !e.dead && e.type === 'pylon').length;
      const prevNotif = game.activeNotification ? { ...game.activeNotification } : null;
      game.tick(dt, input);
      const nowPylons = (game.enemies || []).filter((e) => !e.dead && e.type === 'pylon').length;
      if (nowPylons < prevPylons) pylonsDestroyed += prevPylons - nowPylons;

      if (frame === 0 && game.slingMission?.carrying) {
        frame1SlingTriggered = true;
      }

      if (game.weatherFront?.phase === 'active') weatherFrontActivated = true;
      if (p.venturiShear) venturiShearObserved = true;
      if (hasNonFiniteState(game)) nanDetected = true;

      if (game.boss && !game.boss.dead) {
        bossEngagedTicks++;
        if (
          game.boss.bossTelegraph != null ||
          game.boss.blackoutRing != null ||
          game.boss.encounter?.phase === 'tell'
        ) {
          bossTelegraphObserved = true;
        }
      }

      const env = evaluateTickAltitudeEnvelope(game);
      if (env.maxSafeSpanMeters < minSafeAltitudeCorridorMeters) {
        minSafeAltitudeCorridorMeters = env.maxSafeSpanMeters;
      }
      if (env.mandateTrapConflict) {
        altitudeTrapConflicts++;
        if (altitudeTrapSamples.length < 3) {
          altitudeTrapSamples.push({ t: Number(game.time.toFixed(2)), detail: env.conflictDetail });
        }
      }

      const crises = countActiveCrises(game);
      if (crises.length > maxConcurrentCrises) {
        maxConcurrentCrises = crises.length;
      }

      if (game.sortieDirector) {
        const curNotif = game.activeNotification;
        if (
          prevNotif &&
          curNotif &&
          curNotif.id !== prevNotif.id &&
          game.time < prevNotif.minDwellUntil &&
          curNotif.priority >= prevNotif.priority
        ) {
          toastOverwriteCollisions++;
        }
      }

      for (const event of game.drainEvents()) {
        if (event.type === 'bossDown') bossKills++;
        if (event.type === 'bossTell' || event.type === 'blackoutRing') bossTelegraphObserved = true;
        if (event.type === 'mapWarning') warnings++;
        if (event.type === 'hardpointBreak') hardpointsBroken++;
        if (event.type === 'urgentCall') urgentCallsEmitted++;
        if (event.type === 'rescue' && event.urgent) urgentRescuesCompleted++;
        if (event.type === 'hotExfil') hotExfilTriggered = true;
        if (event.type === 'hotExfilComplete') hotExfilCompleted = true;
        if (event.type === 'delivery' && event.zoneKind) offloadZonesUsed.add(event.zoneKind);

        if (!game.sortieDirector && typeof event.text === 'string' && event.text.length > 0) {
          if (game.time - lastToastAt < Math.min(2.5, lastToastDuration * 0.7)) {
            toastOverwriteCollisions++;
          }
          lastToastAt = game.time;
          lastToastDuration = 3.5;
        }
      }

      minHull = Math.min(minHull, game.player.hp);
    }
  } finally {
    world?.dispose();
  }

  return {
    stage: game.stage + 1,
    map: game.mission.name,
    mapKind: game.mission.mapKind,
    aircraft: game.aircraft,
    difficulty: game.difficulty,
    missionOverhaul: Boolean(game.missionOverhaul),
    stormSurge: Boolean(game.stormSurge),
    state: game.state,
    completed: ['complete', 'victory'].includes(game.state),
    sliceActive: expectedSliceActive,
    sliceId: sliceRef?.id || (game.afterlightSlice?.active ? 'afterlight' : null),
    sliceFinalPhase: sliceRef?.phase ?? null,
    rescues: game.rescuedCount,
    delivered: game.delivered,
    cargo: game.cargo,
    total: game.totalRescues,
    bossName: game.bossName,
    bossKills,
    bossDefeated: game.bossDefeated,
    bossEngagedSeconds: Number((bossEngagedTicks * dt).toFixed(2)),
    bossTelegraphObserved,
    pylonsDestroyed,
    hardpointsBroken,
    urgentCallsEmitted,
    urgentRescuesCompleted,
    hotExfilTriggered,
    hotExfilCompleted,
    offloadZonesUsed: [...offloadZonesUsed],
    weatherFrontActivated,
    venturiShearObserved,
    seconds: Math.round(game.time * 10) / 10,
    score: game.score,
    lives: game.lives,
    minHull: Math.round(minHull),
    damage: Math.round(game.damageTaken),
    warnings,
    invariants: {
      frame1SlingTriggered,
      minSafeAltitudeCorridorMeters: Number.isFinite(minSafeAltitudeCorridorMeters)
        ? minSafeAltitudeCorridorMeters
        : 0,
      altitudeTrapConflicts,
      altitudeTrapSamples,
      maxConcurrentCrises,
      toastOverwriteCollisions,
      nanDetected,
    },
  };
}

export function evaluateSortiePass(record, { enforceProductionInvariants = true } = {}) {
  const reasons = [];
  if (!['complete', 'victory'].includes(record.state)) {
    reasons.push(`sortie_not_completed(${record.state})`);
  }
  if (!record.sliceActive) {
    reasons.push('stage_slice_inactive');
  }
  if (record.bossKills !== 1 || !record.bossDefeated) {
    reasons.push(`boss_not_defeated(kills=${record.bossKills})`);
  }
  if (record.rescues !== record.total || record.delivered !== record.total || record.cargo !== 0) {
    reasons.push(
      `evacuee_mismatch(rescued=${record.rescues}/${record.total},delivered=${record.delivered},cargo=${record.cargo})`
    );
  }
  if (record.invariants?.nanDetected) {
    reasons.push('non_finite_state_detected');
  }

  if (enforceProductionInvariants && record.missionOverhaul) {
    if (record.invariants.frame1SlingTriggered) {
      reasons.push('GAME-02:frame1_sling_auto_triggered_at_spawn');
    }
    if (record.invariants.altitudeTrapConflicts > 0 || record.invariants.minSafeAltitudeCorridorMeters < 5.0) {
      reasons.push(
        `GAME-03:unsafe_altitude_corridor(minSpan=${record.invariants.minSafeAltitudeCorridorMeters}m,conflicts=${record.invariants.altitudeTrapConflicts})`
      );
    }
    if (record.invariants.maxConcurrentCrises > 1) {
      reasons.push(`GAME-06:concurrent_crisis_overload(max=${record.invariants.maxConcurrentCrises})`);
    }
    if (record.bossEngagedSeconds >= 5.0 && !record.bossTelegraphObserved) {
      reasons.push(`GAME-15:boss_telegraph_missing(${record.bossName})`);
    }
  }

  return {
    pass: reasons.length === 0,
    failureReasons: reasons,
  };
}

export function runCampaignSweep({
  mode = 'production',
  difficulties = ['rookie', 'pilot', 'ace'],
  aircraftList = ['helicopter', 'airplane'],
  startStage = 0,
  stageCount = MISSIONS.length - startStage,
  stormSurge = false,
  specializations = DEFAULT_RANK3_SPECIALIZATIONS,
  maxSecondsPerStage = 320,
} = {}) {
  const isProduction = mode !== 'legacy';
  const endStage = startStage + stageCount;
  const sorties = [];

  for (const difficulty of difficulties) {
    for (const aircraft of aircraftList) {
      const initialUpgrades = stormSurge
        ? { armor: 3, guns: 3, rotor: 3, rockets: 3 }
        : buildUpgradesForStage(startStage);
      let game = new FlightGame({
        aircraft,
        difficulty,
        stage: startStage,
        upgrades: initialUpgrades,
        specializations: isProduction ? specializations : {},
        missionOverhaul: isProduction,
        urgentRescues: isProduction,
        hotExtraction: true,
        stormSurge: Boolean(stormSurge),
        mutator: stormSurge ? 'dense_blizzard' : 'none',
      });

      for (let stage = startStage; stage < endStage; stage++) {
        const res = runSortieAutopilot(game, {
          maxSeconds: maxSecondsPerStage,
          useInputControllerFlag: isProduction,
          useSalvo: isProduction,
        });
        const gate = evaluateSortiePass(res, { enforceProductionInvariants: isProduction });
        sorties.push({ ...res, gatePass: gate.pass, failureReasons: gate.failureReasons });

        if (!res.completed) {
          // If a stage failed to complete (defeat or timeout), instantiate next stage directly so all 10 stages are still measured!
          if (stage < endStage - 1) {
            const nextUpgrades = stormSurge
              ? { armor: 3, guns: 3, rotor: 3, rockets: 3 }
              : buildUpgradesForStage(stage + 1);
            game = new FlightGame({
              aircraft,
              difficulty,
              stage: stage + 1,
              upgrades: nextUpgrades,
              specializations: isProduction ? specializations : {},
              missionOverhaul: isProduction,
              urgentRescues: isProduction,
              hotExtraction: true,
              stormSurge: Boolean(stormSurge),
              mutator: stormSurge ? 'dense_blizzard' : 'none',
            });
          }
          continue;
        }
        if (stage < endStage - 1) {
          const upg = stormSurge ? null : DEFAULT_UPGRADE_PATH[stage];
          game =
            game.nextMission(upg, isProduction ? specializations : {}) ||
            new FlightGame({
              aircraft,
              difficulty,
              stage: stage + 1,
              upgrades: stormSurge
                ? { armor: 3, guns: 3, rotor: 3, rockets: 3 }
                : buildUpgradesForStage(stage + 1),
              specializations: isProduction ? specializations : {},
              missionOverhaul: isProduction,
              urgentRescues: isProduction,
              hotExtraction: true,
              stormSurge: Boolean(stormSurge),
              mutator: stormSurge ? 'dense_blizzard' : 'none',
            });
        }
      }
    }
  }

  const expectedTotal = difficulties.length * aircraftList.length * stageCount;
  const completedCount = sorties.filter((s) => s.completed).length;
  const gatePassCount = sorties.filter((s) => s.gatePass).length;

  return {
    mode: stormSurge ? 'storm_surge' : isProduction ? 'production' : 'legacy',
    missionOverhaul: isProduction,
    stormSurge: Boolean(stormSurge),
    expectedSorties: expectedTotal,
    executedSorties: sorties.length,
    completedSorties: completedCount,
    gatePassingSorties: gatePassCount,
    allCompleted: sorties.length === expectedTotal && completedCount === expectedTotal,
    allGatesPassed: sorties.length === expectedTotal && gatePassCount === expectedTotal,
    sorties,
  };
}
