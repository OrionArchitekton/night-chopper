import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import * as THREE from 'three';
import { FlightGame } from '../src/game.js';
import { MISSIONS, WORLD, dist, clamp } from '../src/config.js';
import { closestServicePad } from '../src/mission-expansion.js';
import { createWorld } from '../src/world.js';
export { runCampaignSweep } from './lib/production-autopilot.mjs';

const DT = 1 / 60;
const angleDelta = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

// Realistic 9-mission upgrade progression reaching Rank-3 Specialist Keystones on Armor, Guns, and Rockets.
export const DEFAULT_UPGRADE_PATH = [
  'armor',
  'guns',
  'rockets',
  'armor',
  'armor',
  'guns',
  'guns',
  'rockets',
  'rockets',
];

export const DEFAULT_KEYSTONES = {
  armor: 'reactive_shield',
  guns: 'ion_arc_rounds',
  rotor: 'acoustic_hover',
  rockets: 'thermobaric_warhead',
};

function navigation(game, goal, plane) {
  const p = game.player;
  const r = plane ? 7 : 4;
  const clearanceY = Math.max(16.2, p.y - 1.2);
  const obstacles = game.obstacles.filter(o => o.h > clearanceY);
  const clear = (a, b) => {
    const n = Math.max(1, Math.ceil(dist(a, b) / 3));
    for (let i = 1; i <= n; i++) {
      const x = a.x + ((b.x - a.x) * i) / n;
      const z = a.z + ((b.z - a.z) * i) / n;
      if (obstacles.some(o => Math.abs(x - o.x) < o.w / 2 + r && Math.abs(z - o.z) < o.d / 2 + r)) {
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
        const point = { x: o.x + sx * (o.w / 2 + r + 2.5), z: o.z + sz * (o.d / 2 + r + 2.5) };
        if (
          point.x > WORLD.minX + 5 &&
          point.x < WORLD.maxX - 5 &&
          point.z > WORLD.minZ + 5 &&
          point.z < WORLD.maxZ - 5 &&
          !game.isBlocked(point.x, point.z, r, clearanceY)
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

function resolveZoneBreakerTarget(game, waiting) {
  for (const site of waiting) {
    const lock = game.getRescueLock?.(site);
    if (!lock) continue;
    if (lock.target && !lock.target.dead) return { kind: 'strike', target: lock.target };
    if (lock.kind === 'flood_surge') {
      const cap = (game.destructibles || []).find(
        d => !d.dead && (d.kind === 'capacitor' || d.kind === 'radar')
      );
      if (cap) return { kind: 'strike', target: cap };
    }
    if (lock.kind === 'smoke_wall' || lock.kind === 'firebreak_refuge') {
      const tender = (game.rescues || []).find(r => r.platform?.type === 'convoy');
      if (tender) return { kind: 'escort', target: tender };
      const cap = (game.destructibles || []).find(
        d => !d.dead && (d.kind === 'flak' || d.kind === 'capacitor' || d.kind === 'barricade')
      );
      if (cap) return { kind: 'strike', target: cap };
    }
  }
  if (game.boss && !game.boss.dead) {
    return { kind: 'boss', target: game.boss };
  }
  return null;
}

function activeKeystonesForUpgrades(upgrades, keystones = DEFAULT_KEYSTONES) {
  const out = {};
  for (const [track, id] of Object.entries(keystones)) {
    if ((upgrades[track] || 0) >= 3) out[track] = id;
  }
  return out;
}

export function runSingleSortieSmoke(game, { maxSeconds = 320 } = {}) {
  const scene = new THREE.Scene();
  const world = createWorld(scene, game.mission);
  game.setObstacles(world.obstacles);
  game.start();

  const aircraft = game.aircraft;
  const plane = aircraft === 'airplane';
  let target = null;
  let waypoint = null;
  let nextPathAt = 0;
  let minHull = game.player.hp;
  let bossKills = 0;
  let warnings = 0;
  let frame1SlingAttached = false;
  let minSafeCorridorWidth = Infinity;
  let maxConcurrentCrises = 0;
  let planeReapproachUntil = 0;

  const expectedSliceActive = Boolean(
    game.earlySlice?.active || game.afterlightSlice?.active || game.lateSlice?.active
  );

  const maxFrames = Math.ceil(maxSeconds / DT);
  for (let frame = 0; frame < maxFrames && game.state === 'playing'; frame++) {
    const p = game.player;
    const waiting = game.rescues.filter(r => r.status === 'waiting');
    const unlocked = waiting.filter(r => !game.isRescueLocked(r));
    const urgent = unlocked.find(r => (r.urgentUntil ?? 0) > game.time);

    if (urgent) {
      target = urgent;
    } else if (!target || target.status !== 'waiting' || game.isRescueLocked(target)) {
      target = unlocked.sort((a, b) => dist(p, a) - dist(p, b))[0] || null;
    }

    const activePylon = (game.enemies || [])
      .filter(e => !e.dead && e.type === 'pylon')
      .sort((a, b) => dist(p, a) - dist(p, b))[0];

    const bossFocus =
      (game.finalRescueLocked && game.boss && !game.boss.dead) ||
      (!target && !game.hotExtractionActive && game.cargo === 0 && game.boss && !game.boss.dead)
        ? activePylon || game.boss
        : null;

    const breaker = !target && !bossFocus && waiting.length ? resolveZoneBreakerTarget(game, waiting) : null;
    const offloading =
      game.hotExtractionActive ||
      game.cabinFull ||
      (game.cargo > 0 && !target && !breaker && (!game.mission.boss || game.bossDefeated));

    const offloadPad = game.hotExtractionActive ? game.mission.base : closestServicePad(game);
    const combatObjective = bossFocus || (breaker?.kind === 'strike' ? breaker.target : null);

    let goal = offloadPad;
    if (offloading) {
      if (plane && game.baseVisit && dist(p, offloadPad) < game.baseRadius + 4) {
        planeReapproachUntil = Math.max(planeReapproachUntil, game.time + 1.2);
      }
      if (plane && game.time < planeReapproachUntil) {
        goal = {
          x: clamp(offloadPad.x + (offloadPad.x < 0 ? 34 : -34), WORLD.minX + 14, WORLD.maxX - 14),
          z: clamp(offloadPad.z + (offloadPad.z > 0 ? -34 : 34), WORLD.minZ + 14, WORLD.maxZ - 14),
        };
      } else {
        goal = offloadPad;
      }
    } else if (combatObjective) {
      if (plane) {
        const d = dist(p, combatObjective);
        if (d < 16) {
          const away = Math.atan2(p.x - combatObjective.x, -(p.z - combatObjective.z));
          goal = {
            x: clamp(combatObjective.x + Math.sin(away) * 44, WORLD.minX + 14, WORLD.maxX - 14),
            z: clamp(combatObjective.z - Math.cos(away) * 44, WORLD.minZ + 14, WORLD.maxZ - 14),
          };
        } else {
          goal = combatObjective;
        }
      } else {
        const orbitRadius = combatObjective.type === 'boss' ? 30 : 24;
        const a = Math.atan2(p.z - combatObjective.z, p.x - combatObjective.x) + 0.42;
        goal = {
          x: clamp(combatObjective.x + Math.cos(a) * orbitRadius, WORLD.minX + 10, WORLD.maxX - 10),
          z: clamp(combatObjective.z + Math.sin(a) * orbitRadius, WORLD.minZ + 10, WORLD.maxZ - 10),
        };
      }
    } else if (breaker?.kind === 'escort' && breaker.target) {
      goal = breaker.target;
    } else if (target) {
      if (plane) {
        const lead = Math.min(1.2, (dist(p, target) / Math.max(20, game.speed)) * 0.5);
        goal = { x: target.x + (target.vx || 0) * lead, z: target.z + (target.vz || 0) * lead };
      } else {
        goal = target;
      }
    }

    if (game.time >= nextPathAt || !waypoint || dist(p, waypoint) < 6) {
      waypoint = navigation(game, goal, plane);
      nextPathAt = game.time + 0.45;
    }

    const dx = waypoint.x - p.x;
    const dz = waypoint.z - p.z;
    const desired = Math.atan2(dx, -dz);
    let moveX = plane ? clamp(angleDelta(p.angle, desired) * 2.6, -1, 1) : clamp(dx / 8, -1, 1);
    let moveZ = plane ? 1 : clamp(dz / 8, -1, 1);
    if (!plane && !combatObjective) {
      if (offloading && dist(p, offloadPad) < 4.8) {
        moveX = 0;
        moveZ = 0;
      } else if (!offloading && target && dist(p, target) < 5.5) {
        if (target.platform) {
          moveX = clamp((target.vx || 0) / Math.max(18, game.speed), -1, 1);
          moveZ = clamp((target.vz || 0) / Math.max(18, game.speed), -1, 1);
        } else {
          moveX = 0;
          moveZ = 0;
        }
      }
    }

    const nearest = game.nearestCombatTarget(70, plane);
    const aim = combatObjective && (!plane || Math.abs(angleDelta(p.angle, Math.atan2(combatObjective.x - p.x, -(combatObjective.z - p.z)))) <= 0.55)
      ? combatObjective
      : nearest;

    let vertical = 0;
    const empClimb =
      game.lateMissionSlice?.stage === 8 &&
      (game.lateMissionSlice.empCycle === 'telegraph' || game.lateMissionSlice.empCycle === 'pulse');
    const encounterTell =
      game.boss && !game.boss.dead && game.boss.encounter?.phase === 'tell' ? game.boss.encounter.lane : null;

    if (empClimb) {
      vertical = p.y < 28.5 ? 1 : 0;
    } else if (encounterTell) {
      vertical = encounterTell.escape === 'up' ? (p.y < encounterTell.y + 6 ? 1 : 0) : (p.y > encounterTell.y - 6 ? -1 : 0);
    } else if (offloading && (!plane || dist(p, offloadPad) < 38)) {
      if (p.y > 19.5) vertical = -1;
      else if (p.y < Math.max(6, (offloadPad.y ?? 1.5) + 3.5)) vertical = 1;
    } else if (!combatObjective && target && dist(p, target) < 42) {
      const r = game.rescueAltitudeRange(target);
      const mid = (r.min + r.max) * 0.5;
      if (p.y > r.max - 1.2) vertical = -1;
      else if (p.y < r.min + 1.2) vertical = 1;
      else if (plane && Math.abs(p.y - mid) > 1.5) vertical = p.y < mid ? 0.6 : -0.6;
    } else if (combatObjective) {
      const targetY = clamp(combatObjective.y ?? 18, 14, 22);
      if (p.y < targetY - 2) vertical = 1;
      else if (p.y > targetY + 2) vertical = -1;
    } else {
      const band = game.getSafeAltitudeBand();
      const cruiseY = clamp(18, band.minY + 2, Math.min(22, band.maxY - 2));
      if (p.y < cruiseY - 1.5) vertical = 1;
      else if (p.y > cruiseY + 1.5) vertical = -1;
    }

    const wantFlare =
      p.flareCd <= 0 &&
      ((game.samLock ?? 0) >= 0.45 ||
        (game.radarJammed ?? 0) > 0 ||
        (p.spotted ?? 0) > 0 ||
        (game.boss?.name === 'Harbor Warden' && game.boss?.encounter?.phase === 'tell'));
    const wantSuppress =
      p.suppressCd <= 0 &&
      ((p.icing ?? 0) > 0.28 ||
        (p.rotorStress ?? 0) > 0 ||
        (game.boss && !game.boss.dead && dist(p, game.boss) < 26) ||
        (game.firebreakStates || []).some(fb => !fb.resolved && dist(p, game.rescues[fb.siteIndex]) < 40));
    const wantBoost =
      p.energy > 50 &&
      ((offloading && dist(p, offloadPad) > 30) ||
        (!offloading && !combatObjective && target && dist(p, target) > 38) ||
        game.shots.some(s => s.enemy && !s.dead && dist(s, p) < 18));
    const fireRocket = Boolean(
      aim && dist(p, aim) < 62 && (aim.type === 'boss' || aim.type === 'pylon' || aim.kind || p.rockets >= 2)
    );

    game.tick(DT, {
      fromInputController: Boolean(game.missionOverhaul),
      moveX,
      moveZ,
      vertical,
      climb: vertical > 0.1,
      descend: vertical < -0.1,
      boost: wantBoost,
      firing: Boolean(aim),
      autoAim: plane && !combatObjective,
      aimX: aim?.x,
      aimY: aim?.y,
      aimZ: aim?.z,
      aimId: aim?.id,
      aimActive: Boolean(aim),
      rocket: fireRocket,
      shield: p.shieldCd <= 0 && (p.hp < p.maxHp * 0.9 || Boolean(combatObjective) || empClimb),
      flare: wantFlare,
      suppress: wantSuppress,
      wingmateCmd: p.wingmateCmdCd <= 0 && Boolean(game.relay?.pose),
      radioChoice: game.radioChoice && !game.radioChoice.resolved ? 0 : undefined,
    });

    if (frame === 0 && game.slingMission?.carrying) {
      frame1SlingAttached = true;
    }
    const safeBand = game.getSafeAltitudeBand();
    minSafeCorridorWidth = Math.min(minSafeCorridorWidth, safeBand.width);
    maxConcurrentCrises = Math.max(maxConcurrentCrises, game.sortieDirector?.activeCrises?.length ?? 0);

    for (const event of game.drainEvents()) {
      if (event.type === 'bossDown') bossKills++;
      if (event.type === 'mapWarning') warnings++;
    }
    minHull = Math.min(minHull, game.player.hp);
  }

  const summary = {
    overhaul: Boolean(game.missionOverhaul),
    stormSurge: Boolean(game.stormSurge),
    difficulty: game.difficulty,
    aircraft,
    stage: game.stage + 1,
    map: game.mission.name,
    state: game.state,
    sliceActive: expectedSliceActive,
    mechanicHudActive: Boolean(game.missionMechanicHud?.title),
    rescues: game.rescuedCount,
    delivered: game.delivered,
    cargo: game.cargo,
    total: game.totalRescues,
    bossKills,
    bossDefeated: game.bossDefeated,
    frame1SlingAttached,
    minSafeCorridorWidth: Number(minSafeCorridorWidth.toFixed(2)),
    maxConcurrentCrises,
    activeKeystones: Object.values(game.loadoutEffects?.activeKeystones || {}).filter(Boolean),
    seconds: Math.round(game.time * 10) / 10,
    lives: game.lives,
    minHull: Math.round(minHull),
    damage: Math.round(game.damageTaken),
    warnings,
  };
  world.dispose();
  return summary;
}

export function runCampaignSmoke({
  mode = 'overhaul',
  aircraftOptions = ['helicopter', 'airplane'],
  difficultyOptions = ['rookie', 'pilot', 'ace'],
  startStage = 0,
  stageCount = MISSIONS.length - startStage,
  stormSurge = false,
  upgradePath = DEFAULT_UPGRADE_PATH,
  keystones = DEFAULT_KEYSTONES,
} = {}) {
  const endStage = startStage + stageCount;
  const normalizedMode = mode === 'production' ? 'overhaul' : mode;
  const modes = normalizedMode === 'both' ? ['overhaul', 'legacy'] : [normalizedMode];
  const report = [];

  for (const activeMode of modes) {
    const isOverhaul = activeMode !== 'legacy';
    for (const difficulty of difficultyOptions) {
      for (const aircraft of aircraftOptions) {
        const upgrades = {};
        for (const up of upgradePath.slice(0, startStage)) {
          if (up) upgrades[up] = Math.min(3, (upgrades[up] || 0) + 1);
        }
        let specializations = isOverhaul ? activeKeystonesForUpgrades(upgrades, keystones) : {};
        let game = new FlightGame({
          aircraft,
          difficulty,
          stage: startStage,
          upgrades,
          specializations,
          missionOverhaul: isOverhaul,
          urgentRescues: isOverhaul,
          hotExtraction: isOverhaul,
          stormSurge: Boolean(stormSurge),
        });

        for (let stage = startStage; stage < endStage; stage++) {
          const row = runSingleSortieSmoke(game, { maxSeconds: isOverhaul ? 340 : 300 });
          report.push(row);
          if (!['complete', 'victory'].includes(game.state)) break;
          if (stage < endStage - 1) {
            const nextTrack = upgradePath[stage] ?? null;
            const nextUpgrades = { ...game.upgrades };
            if (nextTrack && (nextUpgrades[nextTrack] || 0) < 3) {
              nextUpgrades[nextTrack] = (nextUpgrades[nextTrack] || 0) + 1;
            }
            specializations = isOverhaul ? activeKeystonesForUpgrades(nextUpgrades, keystones) : {};
            const useTrack = nextTrack && (game.upgrades[nextTrack] || 0) < 3 ? nextTrack : null;
            game = game.nextMission(useTrack, specializations);
          }
        }
      }
    }
  }
  return report;
}

export function isSmokeReportPassing(report, expectedRows) {
  if (!Array.isArray(report) || report.length !== expectedRows) return false;
  return report.every(
    r =>
      ['complete', 'victory'].includes(r.state) &&
      r.sliceActive &&
      r.mechanicHudActive &&
      r.bossKills === 1 &&
      r.rescues === r.total &&
      r.delivered === r.total &&
      r.cargo === 0 &&
      r.frame1SlingAttached === false &&
      r.minSafeCorridorWidth >= 5.0 &&
      r.maxConcurrentCrises <= 1
  );
}

const isCliEntry =
  process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isCliEntry) {
  let selectedAircraft = null;
  let selectedDifficulty = 'all';
  let startStage = 0;
  let stageCount = null;
  let mode = 'overhaul';
  let stormSurge = false;
  let jsonOut = null;

  const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i++) {
    const raw = args[i];
    const eqIdx = raw.indexOf('=');
    const flag = eqIdx >= 0 ? raw.slice(0, eqIdx) : raw;
    const inline = eqIdx >= 0 ? raw.slice(eqIdx + 1) : undefined;

    if (['helicopter', 'airplane'].includes(flag) && inline === undefined) {
      selectedAircraft = flag;
      continue;
    }
    if (['rookie', 'pilot', 'ace', 'all'].includes(flag) && inline === undefined) {
      selectedDifficulty = flag;
      continue;
    }
    if (flag === '--overhaul' || flag === '--production') {
      mode = 'overhaul';
      continue;
    }
    if (flag === '--legacy') {
      mode = 'legacy';
      continue;
    }
    if (flag === '--both') {
      mode = 'both';
      continue;
    }
    if (flag === '--storm-surge' || flag === '--stormSurge') {
      stormSurge = true;
      mode = 'overhaul';
      continue;
    }
    if (flag === '--mode') {
      const val = inline ?? args[++i];
      if (!['overhaul', 'production', 'legacy', 'both'].includes(val)) {
        throw new Error(`Unknown mode: ${val}`);
      }
      mode = val === 'production' ? 'overhaul' : val;
      continue;
    }
    if (flag === '--mission-overhaul' || flag === '--missionOverhaul') {
      const val = inline ?? args[++i];
      if (val === 'false' || val === '0') mode = 'legacy';
      else if (val === 'true' || val === '1') mode = 'overhaul';
      else throw new Error(`Expected boolean for ${flag}: ${val}`);
      continue;
    }
    if (flag === '--json-out' || flag === '--out') {
      jsonOut = inline ?? args[++i];
      continue;
    }
    if (flag === '--difficulty') {
      const val = inline ?? args[++i];
      if (!['rookie', 'pilot', 'ace', 'all'].includes(val)) {
        throw new Error(`Unknown difficulty: ${val}`);
      }
      selectedDifficulty = val;
      continue;
    }
    if (!['--start-stage', '--startStage', '--stage-count', '--stageCount'].includes(flag)) {
      throw new Error(`Unknown argument: ${raw}`);
    }
    const value = Number(inline ?? args[++i]);
    if (!Number.isInteger(value)) throw new Error(`Expected an integer for ${flag}`);
    if (flag === '--start-stage' || flag === '--startStage') startStage = value;
    else stageCount = value;
  }

  stageCount ??= MISSIONS.length - startStage;
  if (startStage < 0 || stageCount < 1 || startStage + stageCount > MISSIONS.length) {
    throw new Error('Stage range must fit the campaign; start-stage is zero-based.');
  }
  const aircraftOptions = selectedAircraft ? [selectedAircraft] : ['helicopter', 'airplane'];
  const difficultyOptions = selectedDifficulty === 'all' ? ['rookie', 'pilot', 'ace'] : [selectedDifficulty];
  const expectedModes = mode === 'both' ? 2 : 1;

  const report = runCampaignSmoke({
    mode,
    aircraftOptions,
    difficultyOptions,
    startStage,
    stageCount,
    stormSurge,
  });

  const jsonText = JSON.stringify(report, null, 2);
  if (jsonOut) {
    fs.writeFileSync(jsonOut, jsonText + '\n', 'utf8');
  }
  console.log(jsonText);
  const expectedRows = expectedModes * difficultyOptions.length * aircraftOptions.length * stageCount;
  if (!isSmokeReportPassing(report, expectedRows)) {
    process.exitCode = 1;
  }
}
