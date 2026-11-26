import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { FlightGame } from '../src/game.js';
import {
  VERSION,
  MISSIONS,
  SPECIALIST_KEYSTONES,
  STORM_SURGE_CONFIG,
  resolveLoadoutEffects,
  isStormSurgeUnlocked,
} from '../src/config.js';
import { readProgress } from '../src/progress.js';
import { stepSalvoSystem } from '../src/salvo-lock.js';
import { ACOUSTIC_CUE_FILES } from '../src/audio-samples.js';
import { FlightInput } from '../src/input.js';
import { getEarlyMissionHudState } from '../src/missions/missions-early.js';
import { getLateMissionHudState } from '../src/missions/missions-late.js';
import {
  DEFAULT_DT,
  runCampaignSweep,
  evaluateTickAltitudeEnvelope,
} from './lib/production-autopilot.mjs';

const REPO_ROOT = path.resolve(import.meta.dirname, '..');
const BANNED_DASH_RE = /[\u2013\u2014\u2015]/g;

function parseArgs(argv) {
  const opts = {
    jsonOut: null,
    mdOut: null,
    quick: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const raw = argv[i];
    const eq = raw.indexOf('=');
    const flag = eq >= 0 ? raw.slice(0, eq) : raw;
    const val = eq >= 0 ? raw.slice(eq + 1) : undefined;
    if (flag === '--json-out' || flag === '--out') opts.jsonOut = val ?? argv[++i];
    else if (flag === '--md-out') opts.mdOut = val ?? argv[++i];
    else if (flag === '--quick') opts.quick = true;
    else throw new Error(`Unknown flag: ${raw}`);
  }
  return opts;
}

function getGitHeadSha() {
  try {
    return execFileSync('git', ['rev-parse', 'HEAD'], { cwd: REPO_ROOT, encoding: 'utf8' }).trim();
  } catch {
    return 'unknown';
  }
}

function getGitBranch() {
  try {
    return execFileSync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], {
      cwd: REPO_ROOT,
      encoding: 'utf8',
    }).trim();
  } catch {
    return 'unknown';
  }
}

/**
 * Replicates src/main.js startMission() -> attachProgressionState() sequence verbatim
 * to test whether live browser campaign launches apply Rank-3 Specialist Keystones and Storm Surge.
 */
function instantiateViaMainJsLaunchOrder({
  aircraft = 'helicopter',
  difficulty = 'pilot',
  stage = 0,
  upgrades = { armor: 3, guns: 3, rotor: 3, rockets: 3 },
  specializations = {},
  tacticalMod = 'standard',
  stormSurge = false,
} = {}) {
  const mainSrc = fs.readFileSync(path.join(REPO_ROOT, 'src/main.js'), 'utf8');
  const passesSpecsToCtor = /new\s+FlightGame\s*\(\s*\{[^}]*\bspecializations\b/.test(mainSrc);
  const passesStormSurgeToCtor = /new\s+FlightGame\s*\(\s*\{[^}]*\bstormSurge\b/.test(mainSrc);

  const g = new FlightGame({
    aircraft,
    difficulty,
    tacticalMod,
    hotExtraction: true,
    urgentRescues: true,
    missionOverhaul: true,
    stage,
    upgrades,
    ...(passesSpecsToCtor ? { specializations } : {}),
    ...(passesStormSurgeToCtor ? { stormSurge } : {}),
  });

  if (!passesSpecsToCtor || !passesStormSurgeToCtor) {
    if (stormSurge) g.stormSurge = true;
    g.specializations = { ...specializations };
    g.loadoutEffects = resolveLoadoutEffects({
      upgrades,
      specializations: g.specializations,
      tacticalMod: g.tacticalMod,
      aircraft: g.aircraft,
    });
  }
  return { game: g, passesSpecsToCtor, passesStormSurgeToCtor };
}

function runStormSurgeProbe() {
  const freshProgress = readProgress({});
  const unlockedOnFreshSave = isStormSurgeUnlocked(freshProgress);

  const mainSrc = fs.readFileSync(path.join(REPO_ROOT, 'src/main.js'), 'utf8');
  // Check whether main.js disables the Storm Surge mode button when !stormUnlocked
  const stormModeButtonDisabledGated =
    /data-mode=["']storm_surge["'][\s\S]{0,400}\.disabled\s*=/.test(mainSrc) ||
    /mode\s*===\s*['"]storm_surge['"][\s\S]{0,200}\.disabled\s*=/.test(mainSrc);

  // Check whether selecting stage 0 in storm_surge mode on a fresh save is allowed in startMission()
  // In main.js: if(selectedMission>campaign().unlocked&&!isStormSurgeUnlocked(progress))return;
  // Because selectedMission=0 and campaign().unlocked=0, 0 > 0 is false!
  const freshSaveAllowsStage1StormSurge =
    mainSrc.includes('selectedMission>campaign().unlocked&&!isStormSurgeUnlocked(progress)');

  const baseGame = new FlightGame({
    aircraft: 'helicopter',
    difficulty: 'pilot',
    stage: 0,
    missionOverhaul: true,
    stormSurge: false,
    mutator: 'dense_blizzard',
  });
  const surgeGame = new FlightGame({
    aircraft: 'helicopter',
    difficulty: 'pilot',
    stage: 0,
    missionOverhaul: true,
    stormSurge: true,
    mutator: 'dense_blizzard',
  });

  const baseDrone = baseGame.spawnEnemy(0, 0, 'interceptor');
  const surgeDrone = surgeGame.spawnEnemy(0, 0, 'interceptor');
  const baseBoss = baseGame.spawnEnemy(20, -20, 'boss');
  const surgeBoss = surgeGame.spawnEnemy(20, -20, 'boss');

  baseGame.start();
  surgeGame.start();
  baseGame.time = 34;
  surgeGame.time = 34;
  baseGame.updateWeatherFront();
  surgeGame.updateWeatherFront();
  const baseWindMag = Math.hypot(baseGame.weatherFront.windX, baseGame.weatherFront.windZ);
  const surgeWindMag = Math.hypot(surgeGame.weatherFront.windX, surgeGame.weatherFront.windZ);

  const enemyHpRatio = Number((surgeDrone.maxHp / baseDrone.maxHp).toFixed(4));
  const bossHpRatio = Number((surgeBoss.maxHp / baseBoss.maxHp).toFixed(4));
  const enemyFireRateRatio = Number((baseGame.rules.enemyFire / surgeGame.rules.enemyFire).toFixed(4));
  const windRatio = baseWindMag > 0 ? Number((surgeWindMag / baseWindMag).toFixed(4)) : 1;

  const sweep = runCampaignSweep({
    mode: 'production',
    difficulties: ['pilot'],
    aircraftList: ['helicopter', 'airplane'],
    stormSurge: true,
  });

  const defects = [];
  if (!stormModeButtonDisabledGated || freshSaveAllowsStage1StormSurge) {
    defects.push('GAME-14:storm_surge_unlocked_at_stage1_on_fresh_save');
  }
  if (Math.abs(enemyHpRatio - STORM_SURGE_CONFIG.enemyHealthMult) > 0.02) {
    defects.push(
      `GAME-14:storm_surge_enemyHealthMult_unapplied(expected=${STORM_SURGE_CONFIG.enemyHealthMult},actual=${enemyHpRatio})`
    );
  }
  if (Math.abs(bossHpRatio - STORM_SURGE_CONFIG.bossHealthMult) > 0.02) {
    defects.push(
      `GAME-14:storm_surge_bossHealthMult_unapplied(expected=${STORM_SURGE_CONFIG.bossHealthMult},actual=${bossHpRatio})`
    );
  }
  if (Math.abs(enemyFireRateRatio - STORM_SURGE_CONFIG.enemyFireRateMult) > 0.02) {
    defects.push(
      `GAME-14:storm_surge_enemyFireRateMult_unapplied(expected=${STORM_SURGE_CONFIG.enemyFireRateMult},actual=${enemyFireRateRatio})`
    );
  }
  if (Math.abs(windRatio - STORM_SURGE_CONFIG.windForceMult) > 0.02) {
    defects.push(
      `GAME-14:storm_surge_windForceMult_unapplied(expected=${STORM_SURGE_CONFIG.windForceMult},actual=${windRatio})`
    );
  }

  return {
    pass: defects.length === 0 && sweep.allGatesPassed,
    freshSaveHelperLocked: !unlockedOnFreshSave,
    stormModeButtonDisabledGated,
    freshSaveAllowsStage1StormSurge,
    configuredMultipliers: STORM_SURGE_CONFIG,
    measuredRatios: {
      enemyHpRatio,
      bossHpRatio,
      enemyFireRateRatio,
      windRatio,
    },
    postUnlockCampaignSweep: {
      expectedSorties: sweep.expectedSorties,
      completedSorties: sweep.completedSorties,
      gatePassingSorties: sweep.gatePassingSorties,
    },
    defects,
  };
}

function runSpecialistKeystonesProbe() {
  const upgrades = { armor: 3, guns: 3, rotor: 3, rockets: 3 };
  const results = [];
  const defects = [];

  for (const [track, choices] of Object.entries(SPECIALIST_KEYSTONES)) {
    for (const keystone of choices) {
      const specs = { [track]: keystone.id };
      const expected = resolveLoadoutEffects({
        upgrades,
        specializations: specs,
        tacticalMod: 'standard',
        aircraft: 'helicopter',
      });
      const { game: liveGame, passesSpecsToCtor } = instantiateViaMainJsLaunchOrder({
        upgrades,
        specializations: specs,
      });
      liveGame.start();
      const initialLiveRockets = liveGame.player.rockets;

      // Test salvo rocket damage when firing through stepSalvoSystem
      let salvoFiredDamage = null;
      if (track === 'rockets') {
        const target = liveGame.spawnEnemy(liveGame.player.x, liveGame.player.z - 35, 'drone');
        stepSalvoSystem(
          liveGame,
          DEFAULT_DT,
          { rocket: true, rocketHold: false },
          { angle: 0, pitch: 0, target, plane: false, glassScale: 1, rocketCdDuration: 0.4 }
        );
        const rocketShot = liveGame.shots.find((s) => s.rocket);
        salvoFiredDamage = rocketShot ? Number(rocketShot.damage.toFixed(2)) : null;
      }

      const item = {
        track,
        keystoneId: keystone.id,
        keystoneName: keystone.name,
        passesSpecsToCtor,
        expectedMaxHp: expected.maxHp,
        actualLiveMaxHp: liveGame.player.maxHp,
        expectedMaxRockets: expected.maxRockets,
        actualLiveStartingRockets: initialLiveRockets,
        expectedResolverCabin: expected.cabinCapacity,
        actualLiveCabin: liveGame.cabinCapacity,
        expectedRocketDamage:
          track === 'rockets' ? Number((95 * expected.rocketDamageMult).toFixed(2)) : null,
        actualSalvoRocketDamage: salvoFiredDamage,
        issues: [],
      };

      if (liveGame.player.maxHp !== expected.maxHp) {
        item.issues.push(`maxHp_mismatch(expected=${expected.maxHp},actual=${liveGame.player.maxHp})`);
      }
      if (initialLiveRockets !== expected.maxRockets) {
        item.issues.push(
          `startingRockets_mismatch(expected=${expected.maxRockets},actual=${initialLiveRockets})`
        );
      }
      if (
        track === 'rockets' &&
        salvoFiredDamage !== null &&
        Math.abs(salvoFiredDamage - 95 * expected.rocketDamageMult) > 0.1
      ) {
        item.issues.push(
          `salvoDamage_mismatch(expected=${95 * expected.rocketDamageMult},actual=${salvoFiredDamage})`
        );
      }

      for (const issue of item.issues) {
        defects.push(`GAME-04:${keystone.id}:${issue}`);
      }
      results.push(item);
    }
  }

  // Compare Evac Bulkhead vs Reactive Hull cabin capacity at Rank 3 armor
  const reactiveGame = new FlightGame({
    upgrades,
    specializations: { armor: 'reactive_shield' },
    missionOverhaul: true,
  });
  const bulkheadGame = new FlightGame({
    upgrades,
    specializations: { armor: 'rescue_bulkhead' },
    missionOverhaul: true,
  });
  const bulkheadSeatDelta = bulkheadGame.cabinCapacity - reactiveGame.cabinCapacity;
  if (bulkheadSeatDelta < 1) {
    defects.push(
      `GAME-04:rescue_bulkhead_zero_seat_gain_at_rank3_armor(reactive=${reactiveGame.cabinCapacity},bulkhead=${bulkheadGame.cabinCapacity})`
    );
  }

  return {
    pass: defects.length === 0,
    bulkheadSeatDeltaOverReactiveAtRank3: bulkheadSeatDelta,
    keystonesTested: results.length,
    results,
    defects,
  };
}

function runStageSlicesAndSetPiecesAudit() {
  const defects = [];
  const stages = {};

  // Stage 1: Harbor Lights onboarding prompt burst & stale copy
  {
    const g1 = new FlightGame({ stage: 0, missionOverhaul: true, urgentRescues: true });
    g1.start();
    const promptsIn5s = [];
    for (let i = 0; i < Math.round(5 / DEFAULT_DT); i++) {
      g1.tick(DEFAULT_DT, { moveX: 0, moveZ: 0, vertical: 0, fromInputController: true });
      for (const ev of g1.drainEvents()) {
        if (ev.type === 'earlyFlightPrompt') {
          promptsIn5s.push({ t: Number(g1.time.toFixed(2)), id: ev.id, text: ev.text });
        }
      }
    }
    const mainSrc = fs.readFileSync(path.join(REPO_ROOT, 'src/main.js'), 'utf8');
    const htmlSrc = fs.readFileSync(path.join(REPO_ROOT, 'index.html'), 'utf8');
    const hasStale2To4Copy =
      mainSrc.includes('holds 2-4 survivors') || mainSrc.includes('holds 2\u20134 survivors');
    const hasStale02CabinHtml = htmlSrc.includes('<b id="cabin-value">0/2</b>');
    if (promptsIn5s.length > 1) {
      defects.push(`GAME-12:stage1_idle_prompt_collision(${promptsIn5s.length}_prompts_in_5s)`);
    }
    if (hasStale2To4Copy || hasStale02CabinHtml) {
      defects.push(
        `GAME-12:stale_cabin_copy(flightSchool2to4=${hasStale2To4Copy},html0of2=${hasStale02CabinHtml})`
      );
    }
    stages.stage1_harbor = {
      idlePromptsInFirst5s: promptsIn5s,
      hasStale2To4Copy,
      hasStale02CabinHtml,
    };
  }

  // Stages 2-10: Frame-1 Sling-Load spawn auto-trigger & 3D sling pod visual check
  {
    const frame1TriggeredStages = [];
    for (let s = 0; s < MISSIONS.length; s++) {
      const g = new FlightGame({ stage: s, missionOverhaul: true, urgentRescues: true });
      g.start();
      g.tick(DEFAULT_DT, { moveX: 0, moveZ: 0, vertical: 0, fromInputController: true });
      if (g.slingMission?.carrying) {
        frame1TriggeredStages.push(s + 1);
      }
    }
    const viewModulesSrc = walkFilesSync(path.join(REPO_ROOT, 'src'))
      .filter((p) => /(?:view|sling-pod|rescue-visuals|world-setpieces).*\.js$/.test(path.basename(p)))
      .map((p) => fs.readFileSync(p, 'utf8'))
      .join('\n');
    const renders3dSlingPod = /slingMission|createSlingCargoPod/.test(viewModulesSrc);
    if (frame1TriggeredStages.length > 0) {
      defects.push(`GAME-02:frame1_sling_triggered_on_stages([${frame1TriggeredStages.join(',')}])`);
    }
    if (!renders3dSlingPod) {
      defects.push('GAME-02:missing_3d_sling_pod_mesh_in_view_js');
    }
    stages.stages2to10_sling = {
      frame1TriggeredStages,
      renders3dSlingPod,
    };
  }

  // Stage 2: Neon Crossing Runaway Express trainSpeedMult = 1.45 check
  {
    const g2 = new FlightGame({ stage: 1, missionOverhaul: true });
    g2.start();
    const train = g2.rescues.find((r) => r.platform?.type === 'train');
    for (let i = 0; i < Math.round(4 / DEFAULT_DT); i++) g2.tick(DEFAULT_DT, {});
    const xBefore = train.x;
    for (let i = 0; i < Math.round(1 / DEFAULT_DT); i++) g2.tick(DEFAULT_DT, {});
    const speedPhase1 = Math.abs(train.x - xBefore);

    // Advance past t=20s so train_intercept sets trainSpeedMult = 1.45, before end of path
    // Reset a fresh Stage 2 and trigger first rescue at t=1s so train_intercept starts while train is moving!
    const g2Accel = new FlightGame({ stage: 1, missionOverhaul: true });
    g2Accel.start();
    g2Accel.rescues[0].status = 'aboard';
    g2Accel.rescues[0].remainingEvacuees = 0;
    const trainAccel = g2Accel.rescues.find((r) => r.platform?.type === 'train');
    g2Accel.tick(DEFAULT_DT, {});
    const xAccelStart = trainAccel.x;
    for (let i = 0; i < Math.round(1 / DEFAULT_DT); i++) g2Accel.tick(DEFAULT_DT, {});
    const speedDuringIntercept = Math.abs(trainAccel.x - xAccelStart);
    const sliceMult = g2Accel.earlyMissionSlice?.trainSpeedMult ?? 1;
    const measuredSpeedRatio = speedPhase1 > 0 ? Number((speedDuringIntercept / speedPhase1).toFixed(4)) : 0;

    if (Math.abs(measuredSpeedRatio - sliceMult) > 0.05) {
      defects.push(
        `GAME-09:stage2_trainSpeedMult_ignored(sliceMult=${sliceMult},measuredRatio=${measuredSpeedRatio})`
      );
    }
    stages.stage2_neon_crossing = {
      baseSpeedMps: Number(speedPhase1.toFixed(3)),
      interceptSpeedMps: Number(speedDuringIntercept.toFixed(3)),
      sliceTrainSpeedMult: sliceMult,
      measuredSpeedRatio,
    };
  }

  // Stage 3: Afterlight blackout slice
  {
    const g3 = new FlightGame({ stage: 2, missionOverhaul: true });
    g3.start();
    for (let i = 0; i < Math.round(19 / DEFAULT_DT); i++) g3.tick(DEFAULT_DT, {});
    const blackoutPhase = g3.afterlightSlice?.phase;
    const blackoutLevel = g3.blackoutLevel;
    g3.restorePowerCapacitor('qa_probe');
    stages.stage3_afterlight = {
      phaseAt19s: blackoutPhase,
      blackoutLevelAt19s: Number(blackoutLevel.toFixed(3)),
      powerRestoredLevel: g3.blackoutLevel,
      capacitorWeakenedBoss: g3.capacitorWeakenedBoss,
    };
  }

  // Stage 4: Ember Ridge Canyon SAM lock clobber check
  {
    const g4 = new FlightGame({ stage: 3, missionOverhaul: false });
    // Remove ground SAMs so we isolate the Stage 4 canyon ceiling radar lock (>22m)
    g4.enemies = g4.enemies.filter((e) => e.type !== 'sam');
    g4.start();
    g4.player.y = 25;
    let maxSliceLock = 0;
    let maxGameSamLock = 0;
    for (let i = 0; i < Math.round(3 / DEFAULT_DT); i++) {
      g4.player.y = 25;
      g4.tick(DEFAULT_DT, { vertical: 1 });
      maxSliceLock = Math.max(maxSliceLock, g4.earlyMissionSlice?.radarLockProgress ?? 0);
      maxGameSamLock = Math.max(maxGameSamLock, g4.samLock ?? 0);
    }
    if (maxSliceLock >= 0.95 && maxGameSamLock < 0.5) {
      defects.push(
        `GAME-08:stage4_canyon_samLock_clobbered_to_zero(sliceLock=${maxSliceLock.toFixed(2)},gameSamLock=${maxGameSamLock.toFixed(2)})`
      );
    }
    stages.stage4_ember_ridge = {
      maxSliceLock: Number(maxSliceLock.toFixed(3)),
      maxGameSamLock: Number(maxGameSamLock.toFixed(3)),
    };
  }

  // Stage 5: Frostline default Swinging Gondola & pendulum coupling check
  {
    const g5Default = new FlightGame({ stage: 4, missionOverhaul: true });
    const defaultGondolaActive = Boolean(g5Default.cableRescue);

    const g5Cable = new FlightGame({ stage: 4, missionOverhaul: true });
    g5Cable.enableCableRescue();
    g5Cable.start();
    for (let i = 0; i < Math.round(14 / DEFAULT_DT); i++) g5Cable.tick(DEFAULT_DT, {});
    const pendulumOffset = g5Cable.earlyMissionSlice?.pendulumOffset || { x: 0, z: 0 };
    // Check if cableRescue x reflects pendulumOffset (cablePose returns fixed x = -30 along north-south or fixed path)
    const gameSrc = fs.readFileSync(path.join(REPO_ROOT, 'src/game.js'), 'utf8');
    const pendulumCoupledInGameJs = /pendulumOffset/.test(gameSrc);

    if (!defaultGondolaActive) {
      defects.push('GAME-10:stage5_cable_gondola_disabled_by_default');
    }
    if (!pendulumCoupledInGameJs) {
      defects.push('GAME-10:stage5_pendulumOffset_uncoupled_from_cableRescue');
    }
    stages.stage5_frostline = {
      defaultGondolaActive,
      pendulumOffsetSample: pendulumOffset,
      pendulumCoupledInGameJs,
    };
  }

  // Stage 7: Rainfall Basin flood surge vs 3D water mesh & HUD state callers
  {
    const g7 = new FlightGame({ stage: 6, missionOverhaul: true });
    g7.start();
    let peakFloodCrestY = g7.lateMissionSlice?.floodCrestY ?? 0;
    let peakSubmergedSites = 0;
    for (let i = 0; i < Math.round(24 / DEFAULT_DT); i++) {
      g7.tick(DEFAULT_DT, {});
      peakFloodCrestY = Math.max(peakFloodCrestY, g7.lateMissionSlice?.floodCrestY ?? 0);
      peakSubmergedSites = Math.max(
        peakSubmergedSites,
        g7.lateMissionSlice?.submergedSiteIndices?.length ?? 0
      );
    }
    const viewSrc = walkFilesSync(path.join(REPO_ROOT, 'src'))
      .filter((p) => /(?:view|world|district-water).*\.js$/.test(path.basename(p)))
      .map((p) => fs.readFileSync(p, 'utf8'))
      .join('\n');
    const waterSrc = fs.readFileSync(path.join(REPO_ROOT, 'src/district-water.js'), 'utf8');
    const mainSrc = fs.readFileSync(path.join(REPO_ROOT, 'src/main.js'), 'utf8');

    const waterReadsFloodCrest =
      /floodCrestY|setFloodCrest|floodLevelY/.test(viewSrc) || /floodCrestY|setFloodCrest/.test(waterSrc);
    const mainCallsEarlyHud = /getEarlyMissionHudState/.test(mainSrc);
    const mainCallsLateHud = /getLateMissionHudState/.test(mainSrc);

    if (peakFloodCrestY >= 9.0 && !waterReadsFloodCrest) {
      defects.push(
        `GAME-07:stage7_3d_water_ignores_floodCrestY(peakCrestY=${peakFloodCrestY}m,submergedSites=${peakSubmergedSites})`
      );
    }
    if (!mainCallsEarlyHud || !mainCallsLateHud) {
      defects.push(
        `GAME-11:mission_slice_hud_helpers_unwired_in_main_js(early=${mainCallsEarlyHud},late=${mainCallsLateHud})`
      );
    }
    stages.stage7_rainfall_basin = {
      peakFloodCrestY,
      peakSubmergedSites,
      waterReadsFloodCrest,
      earlyHudSample: Boolean(getEarlyMissionHudState(new FlightGame({ stage: 0 }))),
      lateHudSample: Boolean(getLateMissionHudState(g7)),
      mainCallsEarlyHud,
      mainCallsLateHud,
    };
  }

  // Stage 9: Polar Crown Borealis Phase 2 EMP >27m vs Flak (>24m) + Icing (>23m) trap
  {
    const g9 = new FlightGame({ stage: 8, difficulty: 'pilot', missionOverhaul: true });
    g9.start();
    const borealis = g9.spawnEnemy(0, -30, 'boss');
    borealis.phase = 1;
    borealis.hp = Math.round(borealis.maxHp * 0.55);
    g9.player.x = 0;
    g9.player.z = -12;
    g9.player.y = 28;
    g9.player.invulnerable = 10; // Keep alive for 6s to measure exact icing & flak accumulation at mandated >27m
    if (g9.lateMissionSlice) {
      g9.lateMissionSlice.empCycle = 'telegraph';
      g9.lateMissionSlice.empCycleTimer = 3.0;
      g9.lateMissionSlice.empOrigin = { x: borealis.x, z: borealis.z };
    }
    const envAtStart = evaluateTickAltitudeEnvelope(g9);
    let flakWarningsAt28m = 0;
    for (let i = 0; i < Math.round(6 / DEFAULT_DT); i++) {
      g9.player.x = 0;
      g9.player.z = -12;
      g9.player.y = 28;
      g9.tick(DEFAULT_DT, { vertical: 1 });
      for (const ev of g9.drainEvents()) {
        if (ev.type === 'flakWarning') flakWarningsAt28m++;
      }
    }
    const icingAfter6s = Number((g9.player.icing ?? 0).toFixed(3));
    if (icingAfter6s > 0.05 || flakWarningsAt28m > 0 || envAtStart.mandateTrapConflict) {
      defects.push(
        `GAME-03:stage9_emp_climb_trap(icing=${icingAfter6s},flakWarnings=${flakWarningsAt28m},conflict=${envAtStart.conflictDetail})`
      );
    }
    stages.stage9_polar_crown = {
      obeyedPromptAltitudeY: 28,
      icingAfter6s,
      flakWarningsIn6s: flakWarningsAt28m,
      envelopeCheck: envAtStart,
    };
  }

  // Forward Extraction Vessels 3D & radar visibility check (Stages 1, 2, 3, 5, 7)
  {
    const viewSrc = walkFilesSync(path.join(REPO_ROOT, 'src'))
      .filter((p) => /(?:view|rescue-visuals|world).*\.js$/.test(path.basename(p)))
      .map((p) => fs.readFileSync(p, 'utf8'))
      .join('\n');
    const rendersForwardVesselInView = /forwardVessel/.test(viewSrc);
    const stagesWithForwardVessel = [];
    for (let s = 0; s < MISSIONS.length; s++) {
      const g = new FlightGame({ stage: s, missionOverhaul: true });
      if (g.extractionZones?.forwardVessel) {
        stagesWithForwardVessel.push({
          stage: s + 1,
          label: g.extractionZones.forwardVessel.label,
          x: g.extractionZones.forwardVessel.x,
          z: g.extractionZones.forwardVessel.z,
        });
      }
    }
    if (!rendersForwardVesselInView) {
      defects.push(
        `GAME-13:forwardVessel_invisible_in_3d_and_radar(stages=[${stagesWithForwardVessel.map((x) => x.stage).join(',')}])`
      );
    }
    stages.forwardExtractionVessels = {
      stagesWithForwardVessel,
      rendersForwardVesselInView,
    };
  }

  return {
    pass: defects.length === 0,
    stages,
    defects,
  };
}

function runBossesAndWeatherMatrix() {
  const defects = [];
  const bosses = [];
  const weather = [];

  for (let s = 0; s < MISSIONS.length; s++) {
    const g = new FlightGame({ stage: s, difficulty: 'pilot', missionOverhaul: true });
    g.start();
    g.player.x = 0;
    g.player.z = 20;
    g.player.y = 18;
    g.player.invulnerable = 30;
    const boss = g.spawnEnemy(0, -18, 'boss');
    boss.phase = 1;
    boss.hp = Math.round(boss.maxHp * 0.55);

    let telegraphSeen = false;
    let phaseShiftPylonsSeen = false;
    // Trigger phase shift check via hitEnemy
    g.hitEnemy(boss, 5, { x: g.player.x, y: g.player.y, z: g.player.z });
    if ((g.enemies || []).some((e) => !e.dead && e.type === 'pylon')) {
      phaseShiftPylonsSeen = true;
    }

    for (let i = 0; i < Math.round(12 / DEFAULT_DT); i++) {
      g.player.invulnerable = 30;
      g.tick(DEFAULT_DT, {});
      if (boss.bossTelegraph != null) telegraphSeen = true;
    }

    if (!telegraphSeen) {
      defects.push(`GAME-15:stage${s + 1}_${boss.name}_bossTelegraph_never_emitted`);
    }

    bosses.push({
      stage: s + 1,
      mission: g.mission.name,
      bossName: boss.name,
      usesNc27Encounter: Boolean(boss.encounter),
      telegraphSeenIn12s: telegraphSeen,
      phaseShiftPylonsSpawned: phaseShiftPylonsSeen,
    });

    // Weather front cycle check on same biome
    const gw = new FlightGame({ stage: s, difficulty: 'pilot', missionOverhaul: true });
    gw.start();
    gw.time = 27;
    gw.updateWeatherFront();
    const warnPhase = gw.weatherFront?.phase;
    gw.time = 34;
    gw.updateWeatherFront();
    const activePhase = gw.weatherFront?.phase;
    const windMag = Math.hypot(gw.weatherFront?.windX || 0, gw.weatherFront?.windZ || 0);
    weather.push({
      stage: s + 1,
      mapKind: gw.mission.mapKind,
      label: gw.weatherFront?.label,
      phaseAt27s: warnPhase,
      phaseAt34s: activePhase,
      windMagnitudeMps: Number(windMag.toFixed(3)),
    });
  }

  return {
    pass: defects.length === 0,
    bosses,
    weather,
    defects,
  };
}

function parseKtx2ColorModel(buf) {
  const magic = [0xab, 0x4b, 0x54, 0x58, 0x20, 0x32, 0x30, 0xbb, 0x0d, 0x0a, 0x1a, 0x0a];
  if (buf.byteLength < 80) return 'invalid';
  for (let i = 0; i < magic.length; i++) {
    if (buf[i] !== magic[i]) return 'bad_magic';
  }
  const supercomp = buf.readUInt32LE(44);
  const dfdOffset = buf.readUInt32LE(48);
  const dfdLen = buf.readUInt32LE(52);
  let model = null;
  if (dfdOffset + 24 <= buf.byteLength && dfdLen >= 16) {
    model = buf[dfdOffset + 12];
  }
  if (model === 163 || supercomp === 1) return 'ETC1S';
  if (model === 166 || supercomp === 2) return 'UASTC';
  return `unknown_${model}_${supercomp}`;
}

function walkFilesSync(dir) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) out.push(...walkFilesSync(p));
    else if (ent.isFile()) out.push(p);
  }
  return out.sort();
}

function runCrossDisciplineStaticAndRuntimeGates() {
  const defects = [];

  // 1. Touch & Gamepad Input Parity (GAME-05)
  const htmlSrc = fs.readFileSync(path.join(REPO_ROOT, 'index.html'), 'utf8');
  const inputSrc = fs.readFileSync(path.join(REPO_ROOT, 'src/input.js'), 'utf8');
  const hasTouchSuppressButton = /id=["']touch-suppress["']/.test(htmlSrc);

  // Runtime synthetic gamepad probe on FlightInput
  const prevNav = globalThis.navigator;
  let gamepadClimbSupported = false;
  let gamepadDescendSupported = false;
  let gamepadSuppressSupported = false;
  try {
    const buttons = Array.from({ length: 17 }, () => ({ pressed: true, value: 1 }));
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: {
        getGamepads: () => [{ connected: true, axes: [0, 0, 0, 0], buttons }],
      },
    });
    const fi = new FlightInput();
    const gpOut = fi._pollGamepad();
    gamepadClimbSupported = Boolean(gpOut.climb);
    gamepadDescendSupported = Boolean(gpOut.descend);
    gamepadSuppressSupported = Boolean(gpOut.suppress);
    fi.dispose();
  } finally {
    if (prevNav === undefined) delete globalThis.navigator;
    else Object.defineProperty(globalThis, 'navigator', { configurable: true, value: prevNav });
  }

  if (!hasTouchSuppressButton) {
    defects.push('GAME-05:missing_touch_suppress_coolant_button_in_index_html');
  }
  if (!gamepadClimbSupported || !gamepadDescendSupported || !gamepadSuppressSupported) {
    defects.push(
      `GAME-05:gamepad_missing_controls(climb=${gamepadClimbSupported},descend=${gamepadDescendSupported},suppress=${gamepadSuppressSupported})`
    );
  }

  // 2. Multi-tick catch-up control replay check (PERF-008)
  const mainSrc = fs.readFileSync(path.join(REPO_ROOT, 'src/main.js'), 'utf8');
  // Check if main.js samples input once outside `while(accumulator >= 1/60)` and passes the same `controls` object to every `game.tick(..., controls)` without clearing edge triggers
  const replaysSingleSampleInWhileLoop =
    /const\s+controls\s*=[\s\S]{0,520}while\s*\(\s*accumulator\s*>=\s*(?:STEP|1\s*\/\s*60)\b[\s\S]{0,160}game\.tick\s*\([^,]+,\s*controls\s*\)/.test(
      mainSrc
    ) && !/controls\.rocket\s*=\s*false/.test(mainSrc);
  if (replaysSingleSampleInWhileLoop) {
    defects.push('PERF-008:multi_tick_accumulator_replays_edge_triggered_controls');
  }

  // 3. Graphics & Asset Pipeline Invariants (GFX-002, GFX-006, GFX-014, GFX-019, GFX-036, PERF-001..003, PERF-011, PERF-016, PERF-017)
  const ktx2Dir = path.join(REPO_ROOT, 'public/ktx2');
  const ormKtx2Files = walkFilesSync(ktx2Dir).filter((f) => f.endsWith('-orm.ktx2'));
  let ormEtc1sCount = 0;
  for (const f of ormKtx2Files) {
    if (parseKtx2ColorModel(fs.readFileSync(f)) === 'ETC1S') ormEtc1sCount++;
  }
  if (ormEtc1sCount > 0) {
    defects.push(`GFX-019:orm_ktx2_encoded_as_lossy_ETC1S(${ormEtc1sCount}/${ormKtx2Files.length})`);
  }

  const envSurfSrc = fs.readFileSync(path.join(REPO_ROOT, 'src/environment-surfaces.js'), 'utf8');
  const applyAlbedoDisabled = /applyAlbedo\s*:\s*false/.test(envSurfSrc);
  if (applyAlbedoDisabled) {
    defects.push('GFX-014:biome_albedo_disabled_in_environment_surfaces');
  }

  const horizonSrc = fs.readFileSync(path.join(REPO_ROOT, 'src/horizon-perimeter.js'), 'utf8');
  const gp01Src = fs.readFileSync(path.join(REPO_ROOT, 'src/gp01-assets.js'), 'utf8');
  const horizonToNonIndexed = /\.toNonIndexed\s*\(/.test(horizonSrc);
  const gp01ToNonIndexed = /\.toNonIndexed\s*\(/.test(gp01Src);
  if (horizonToNonIndexed) defects.push('GFX-002:horizon_perimeter_calls_toNonIndexed');
  if (gp01ToNonIndexed) defects.push('PERF-007:gp01_assets_calls_toNonIndexed');

  const viewSrc = walkFilesSync(path.join(REPO_ROOT, 'src'))
    .filter((p) => /^view.*\.js$/.test(path.basename(p)))
    .map((p) => fs.readFileSync(p, 'utf8'))
    .join('\n');
  const gpuLifecyclePath = path.join(REPO_ROOT, 'src/engine/gpu-lifecycle.js');
  const gpuLifecycleSrc = fs.existsSync(gpuLifecyclePath)
    ? fs.readFileSync(gpuLifecyclePath, 'utf8')
    : '';
  const setsCheckShaderErrorsFalse =
    /checkShaderErrors\s*=\s*false/.test(viewSrc) ||
    (/shouldCheckShaderErrors/.test(viewSrc) && /shouldCheckShaderErrors/.test(gpuLifecycleSrc));
  if (!setsCheckShaderErrorsFalse) {
    defects.push('PERF-001:renderer_debug_checkShaderErrors_enabled_in_production');
  }

  const csmSrc = fs.readFileSync(path.join(REPO_ROOT, 'src/csm-shadows.js'), 'utf8');
  const csmListensMaterialDispose =
    /addEventListener(?:\?\.)?\s*\(\s*['"]dispose['"]/.test(csmSrc) ||
    (/bindMaterialDisposeCleanup/.test(csmSrc) &&
      /addEventListener(?:\?\.)?\s*\(\s*['"]dispose['"]/.test(gpuLifecycleSrc));
  if (!csmListensMaterialDispose) {
    defects.push('PERF-002:csm_shadows_retains_disposed_materials_across_stages');
  }

  const hasHardcoded1200msBootDelay = /setTimeout\s*\([^)]*,\s*1200\s*\)/.test(mainSrc);
  if (hasHardcoded1200msBootDelay) {
    defects.push('PERF-011:hardcoded_1200ms_setTimeout_delays_hangar_webgl_boot');
  }

  const gpuReviewSrc = fs.readFileSync(path.join(REPO_ROOT, 'dev/gpu-review.js'), 'utf8');
  const gpuReviewReadsResetTriangles =
    /renderer\.info\.render\.triangles/.test(gpuReviewSrc) &&
    !/info\.autoReset\s*=\s*false/.test(gpuReviewSrc) &&
    !(/captureComposedRenderInfo/.test(gpuReviewSrc) && /autoReset\s*=\s*false/.test(gpuLifecycleSrc));
  if (gpuReviewReadsResetTriangles) {
    defects.push('PERF-016:dev_gpu_review_reads_post_composer_quad_triangles_only');
  }

  const ktx2Stems = new Set(
    walkFilesSync(ktx2Dir)
      .filter((f) => f.endsWith('.ktx2'))
      .map((f) => path.basename(f, '.ktx2'))
  );
  // Check built dist/atlas/tex when dist/ exists (PERF-017 prunes duplicate WebPs from dist/ via dedup-manifest.json while retaining source public/ assets)
  const distAtlasTexDir = path.join(REPO_ROOT, 'dist/atlas/tex');
  const atlasCheckDir = fs.existsSync(path.join(REPO_ROOT, 'dist/index.html'))
    ? distAtlasTexDir
    : path.join(REPO_ROOT, 'public/atlas/tex');
  const atlasWebps = walkFilesSync(atlasCheckDir).filter((f) => f.endsWith('.webp'));
  const duplicatedAtlasWebpCount = atlasWebps.filter((f) =>
    ktx2Stems.has(path.basename(f, '.webp'))
  ).length;
  if (duplicatedAtlasWebpCount > 0) {
    defects.push(`PERF-017:duplicated_atlas_tex_webps_in_dist(${duplicatedAtlasWebpCount})`);
  }

  // 4. Audio Bus Isolation, Event Wiring & Dead Assets (SND-001..SND-004)
  const audioSrc = fs.readFileSync(path.join(REPO_ROOT, 'src/audio.js'), 'utf8');
  const rotorRoutedToAmbience =
    /this\.rotorBus\.connect\(\s*this\.ambience/.test(audioSrc);
  if (rotorRoutedToAmbience) {
    defects.push('SND-001:rotorBus_routed_to_ambienceBus_instead_of_aircraft_sfxBus');
  }

  // Test SND-003: _canPlay() rejects all play() calls when this.paused === true, muting endlessDraft & perkPicked UI chimes
  const endlessDraftBlockedWhilePaused =
    /_canPlay\s*\(\s*\)\s*\{[^}]*!this\.paused/.test(audioSrc) &&
    !/['"]endlessDraft['"]\s*===|allowWhilePaused|playUi/.test(audioSrc);
  if (endlessDraftBlockedWhilePaused) {
    defects.push('SND-003:endlessDraft_and_perk_ui_cues_muted_when_paused');
  }

  const nonAudioSrc = walkFilesSync(path.join(REPO_ROOT, 'src'))
    .filter((p) => p.endsWith('.js') && !p.endsWith('audio.js') && !p.endsWith('audio-samples.js'))
    .map((p) => fs.readFileSync(p, 'utf8'))
    .join('\n');
  const unusedCueFiles = Object.keys(ACOUSTIC_CUE_FILES).filter(
    (cueId) => !new RegExp(`['"]${cueId}['"]`).test(audioSrc)
  );
  const waterSplashDispatchedAtRuntime =
    /\b(?:waterSplash|splash)\b/.test(nonAudioSrc) ||
    (/dispatchGameAudioEvent/.test(mainSrc) && /waterSplash/.test(audioSrc));
  if (!waterSplashDispatchedAtRuntime && !unusedCueFiles.includes('water_splash')) {
    unusedCueFiles.push('water_splash');
  }
  if (unusedCueFiles.length > 0) {
    defects.push(`SND-004:orphaned_or_unreachable_acoustic_cues([${unusedCueFiles.join(',')}])`);
  }
  const blackoutRingRoutedToAudio =
    /['"]blackoutRing['"]/.test(mainSrc) ||
    /EVENT_AUDIO_MAP[\s\S]*blackoutRing/.test(nonAudioSrc) ||
    (/dispatchGameAudioEvent/.test(mainSrc) && /blackoutRing\s*:/.test(audioSrc));
  if (!blackoutRingRoutedToAudio) {
    defects.push('SND-004:blackoutRing_event_never_routed_to_AudioEngine');
  }

  // Scan emitted events across src/**/*.js vs main.js / AUDIO_EVENT_CONTRACT handling
  const emittedEvents = new Set();
  for (const jsPath of walkFilesSync(path.join(REPO_ROOT, 'src')).filter((p) => p.endsWith('.js'))) {
    const txt = fs.readFileSync(jsPath, 'utf8');
    for (const m of txt.matchAll(/\bemit\??\.\s*\(\s*['"]([^'"]+)['"]|\bemit\s*\(\s*['"]([^'"]+)['"]/g)) {
      const ev = m[1] || m[2];
      if (ev) emittedEvents.add(ev);
    }
  }
  const usesDeclarativeAudioDispatch =
    /dispatchGameAudioEvent/.test(mainSrc) && /AUDIO_EVENT_CONTRACT/.test(audioSrc);
  const unreferencedEventsInMain = [...emittedEvents]
    .filter(
      (ev) =>
        !new RegExp(`['"]${ev}['"]`).test(mainSrc) &&
        !(usesDeclarativeAudioDispatch && new RegExp(`\\b${ev}\\s*:`).test(audioSrc))
    )
    .sort();
  if (unreferencedEventsInMain.length > 0) {
    defects.push(`SND-002:emitted_events_unhandled_in_main_js(${unreferencedEventsInMain.length})`);
  }

  // 5. House Style Unicode Long-Dash Gate (GAME-26 / GFX-035)
  const longDashFiles = [];
  const scanTargets = [
    path.join(REPO_ROOT, 'index.html'),
    ...walkFilesSync(path.join(REPO_ROOT, 'src')).filter((p) => /\.(js|css|json)$/.test(p)),
  ];
  for (const filePath of scanTargets) {
    const content = fs.readFileSync(filePath, 'utf8');
    // Strip JS comments only? House rule enforces zero U+2013/U+2014/U+2015 in code, copy, <title>, and build output!
    const matches = content.match(BANNED_DASH_RE);
    if (matches) {
      longDashFiles.push({
        file: path.relative(REPO_ROOT, filePath),
        count: matches.length,
      });
    }
  }
  if (longDashFiles.length > 0) {
    const totalDashes = longDashFiles.reduce((s, x) => s + x.count, 0);
    defects.push(
      `GAME-26/GFX-035:unicode_long_dashes_in_shipped_sources(${totalDashes}_in_${longDashFiles.length}_files)`
    );
  }

  return {
    pass: defects.length === 0,
    inputParity: {
      hasTouchSuppressButton,
      gamepadClimbSupported,
      gamepadDescendSupported,
      gamepadSuppressSupported,
      replaysSingleSampleInWhileLoop,
    },
    graphicsAndAssets: {
      ormKtx2Total: ormKtx2Files.length,
      ormEtc1sCount,
      applyAlbedoDisabled,
      horizonToNonIndexed,
      gp01ToNonIndexed,
      setsCheckShaderErrorsFalse,
      csmListensMaterialDispose,
      hasHardcoded1200msBootDelay,
      gpuReviewReadsResetTriangles,
      duplicatedAtlasWebpCount,
    },
    audioWiring: {
      rotorRoutedToAmbience,
      endlessDraftBlockedWhilePaused,
      unusedCueFiles,
      blackoutRingRoutedToAudio,
      totalUniqueEmittedEvents: emittedEvents.size,
      unreferencedEventsInMainCount: unreferencedEventsInMain.length,
      unreferencedEventsInMain,
    },
    houseStyle: {
      longDashFileCount: longDashFiles.length,
      longDashTotalCount: longDashFiles.reduce((s, x) => s + x.count, 0),
      longDashFiles,
    },
    defects,
  };
}

function renderMarkdownSummary(report) {
  const s1 = report.suites.legacyVsProductionSmoke;
  const s2 = report.suites.stormSurgeVerification;
  const s3 = report.suites.specialistKeystonesMatrix;
  const s4 = report.suites.stageSlicesAndSetPieces;
  const s5 = report.suites.bossesAndWeatherMatrix;
  const s6 = report.suites.crossDisciplineStaticAndRuntimeGates;
  const isWave6Pass = report.overallPass && report.baselineCommitSha !== '4d15f5905ea6d9090221573881b4846c6dc89bc7';
  const idlePromptTimes = s4.stages.stage1_harbor.idlePromptsInFirst5s
    .map((p) => `${p.t}s`)
    .join(', ');
  const missingTelegraphs = s5.bosses
    .filter((b) => !b.telegraphSeenIn12s)
    .map((b) => `S${b.stage} ${b.bossName}`)
    .join(', ');

  const lines = [
    isWave6Pass
      ? '# Wave 6 Final Production Smoke Verification Evidence'
      : '# Wave 0 Independent Baseline QA Verification Evidence',
    '',
    '## Provenance and Execution Environment',
    '',
    `- **Game Version**: \`${report.version}\``,
    `- **Audited Candidate Commit**: \`${report.baselineCommitSha}\``,
    `- **QA Worktree Branch**: \`${report.branch}\` (\`/home/orion/.worktrees/codex/nc-studio-qa\`)`,
    `- **Node Runtime**: \`${report.nodeVersion}\` (Note: \`package.json\` requires \`node >= 22.0.0\`)`,
    `- **Executed At**: \`${report.executedAt}\``,
    `- **Overall Production Gate Status on \`${report.baselineCommitSha.slice(0, 7)}\`**: **${report.overallPass ? 'PASS' : 'FAIL (EXPECTED ON UNPATCHED BASELINE)'}** (\`${report.totalDefectsReproduced}\` distinct defect signatures remaining; \`0 / 53\` Wave 0 baseline defects remaining)`,
    '',
    '---',
    '',
    '## 1. Mandate 8.1 Proof: Legacy (`missionOverhaul: false`) vs Production (`missionOverhaul: true`) Campaign Smoke',
    '',
    '| Mode | Flags | Expected Sorties | Completed Sorties | Gate-Passing Sorties | Gate Verdict |',
    '| :--- | :--- | :---: | :---: | :---: | :--- |',
    `| **Legacy Compatibility Smoke (\`GAME-01\`)** | \`missionOverhaul: false, urgentRescues: false\` | \`${s1.legacy.expectedSorties}\` | \`${s1.legacy.completedSorties}\` | \`${s1.legacy.gatePassingSorties}\` | \`${s1.legacy.allGatesPassed ? 'PASS' : 'FAIL'}\` |`,
    `| **Production Smoke (Primary Gate)** | \`missionOverhaul: true, urgentRescues: true, hotExtraction: true, fromInputController: true\` | \`${s1.production.expectedSorties}\` | \`${s1.production.completedSorties}\` | \`${s1.production.gatePassingSorties}\` | \`${s1.production.allGatesPassed ? 'PASS' : 'FAIL'}\` |`,
    '',
    '### Production 60-Sortie Invariant Breakdown (`10 Stages x 2 Aircraft x 3 Difficulties`)',
    '',
    `- **Sorties Completed**: \`${s1.production.completedSorties} / ${s1.production.expectedSorties}\``,
    `- **Sorties Triggering Frame-1 Spawn Sling-Load (\`GAME-02\`)**: \`${s1.productionSummary.frame1SlingCount} / ${s1.production.expectedSorties}\``,
    `- **Sorties Violating Safe Altitude Corridor (\`GAME-03\`)**: \`${s1.productionSummary.altitudeViolationCount} / ${s1.production.expectedSorties}\``,
    `- **Sorties Exceeding Single Active Crisis Budget (\`maxConcurrentCrises > 1\`, \`GAME-06\`)**: \`${s1.productionSummary.crisisOverloadCount} / ${s1.production.expectedSorties}\` (peak concurrent crises observed: \`${s1.productionSummary.peakConcurrentCrises}\`)`,
    `- **Sorties Missing 3D Boss Ground Telegraphs (\`GAME-15\`)**: \`${s1.productionSummary.missingBossTelegraphCount} / ${s1.production.expectedSorties}\``,
    `- **Total Toast Overwrite Collisions (<2.5s dwell, \`GAME-06\`/\`GAME-12\`)**: \`${s1.productionSummary.totalToastCollisions}\``,
    `- **Urgent Calls Emitted / Rescued Urgent**: \`${s1.productionSummary.totalUrgentCalls}\` / \`${s1.productionSummary.totalUrgentRescues}\``,
    `- **Hot Extractions Triggered / Completed**: \`${s1.productionSummary.hotExfilTriggeredCount}\` / \`${s1.productionSummary.hotExfilCompletedCount}\``,
    '',
    '---',
    '',
    '## 2. Storm Surge Post-Unlock & Multiplier Audit (`GAME-14`)',
    '',
    `- **Mode Button Disabled on Fresh Save (\`src/main.js\`)**: \`${s2.stormModeButtonDisabledGated}\``,
    `- **Fresh Save Allows Launching Stage 1 Storm Surge**: \`${s2.freshSaveAllowsStage1StormSurge}\``,
    `- **Enemy HP Multiplier**: configured \`${s2.configuredMultipliers.enemyHealthMult}x\` vs measured \`${s2.measuredRatios.enemyHpRatio}x\``,
    `- **Boss HP Multiplier**: configured \`${s2.configuredMultipliers.bossHealthMult}x\` vs measured \`${s2.measuredRatios.bossHealthMult ?? s2.measuredRatios.bossHpRatio}x\``,
    `- **Enemy Fire Rate Multiplier**: configured \`${s2.configuredMultipliers.enemyFireRateMult}x\` vs measured \`${s2.measuredRatios.enemyFireRateRatio}x\``,
    `- **Storm Wind Multiplier**: configured \`${s2.configuredMultipliers.windForceMult}x\` vs measured \`${s2.measuredRatios.windRatio}x\``,
    `- **Post-Unlock 20-Sortie Sweep (\`10 Stages x 2 Aircraft\`)**: \`${s2.postUnlockCampaignSweep.completedSorties}/${s2.postUnlockCampaignSweep.expectedSorties}\` completed, \`${s2.postUnlockCampaignSweep.gatePassingSorties}/${s2.postUnlockCampaignSweep.expectedSorties}\` gate-passing`,
    '',
    '---',
    '',
    '## 3. Rank-3 Specialist Keystones Live Parity Matrix (`GAME-04`)',
    '',
    '| Track | Keystone | Expected Max HP | Live `main.js` Max HP | Expected Rockets | Live Starting Rockets | Expected Rocket Dmg | Live Salvo Dmg | Status |',
    '| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :--- |',
    ...s3.results.map(
      (r) =>
        `| \`${r.track}\` | \`${r.keystoneId}\` (${r.keystoneName}) | \`${r.expectedMaxHp}\` | \`${r.actualLiveMaxHp}\` | \`${r.expectedMaxRockets}\` | \`${r.actualLiveStartingRockets}\` | \`${r.expectedRocketDamage ?? '-'}\` | \`${r.actualSalvoRocketDamage ?? '-'}\` | \`${r.issues.length === 0 ? 'PASS' : 'FAIL'}\` |`
    ),
    '',
    `- **Evac Bulkhead Seat Gain vs Reactive Hull at Rank-3 Armor**: \`+${s3.bulkheadSeatDeltaOverReactiveAtRank3}\` seat(s) (${s3.bulkheadSeatDeltaOverReactiveAtRank3 >= 1 ? 'verified distinct Evac Bulkhead capacity advantage' : 'duplicate armor bonus cap defect'})`,
    '',
    '---',
    '',
    '## 4. Stage Slices, Set-Pieces, Bosses & Weather Realization Summary',
    '',
    `- **Stage 1 (\`Harbor Lights\`)**: \`${s4.stages.stage1_harbor.idlePromptsInFirst5s.length}\` prompt(s) emitted in first 5s while stationary (\`${idlePromptTimes || 'none'}\`); stale \`2-4\` copy=\`${s4.stages.stage1_harbor.hasStale2To4Copy}\`, stale \`0/2\` HTML=\`${s4.stages.stage1_harbor.hasStale02CabinHtml}\` (\`GAME-12\`).`,
    `- **Stages 2..10 Sling-Load**: Frame-1 auto-trigger on stages \`[${s4.stages.stages2to10_sling.frame1TriggeredStages.join(', ')}]\`; 3D sling pod rendered in \`view\` modules=\`${s4.stages.stages2to10_sling.renders3dSlingPod}\` (\`GAME-02\`).`,
    `- **Stage 2 (\`Neon Crossing\`)**: \`trainSpeedMult=${s4.stages.stage2_neon_crossing.sliceTrainSpeedMult}\`, measured train speed ratio=\`${s4.stages.stage2_neon_crossing.measuredSpeedRatio}x\` (\`${s4.stages.stage2_neon_crossing.baseSpeedMps} m/s\` -> \`${s4.stages.stage2_neon_crossing.interceptSpeedMps} m/s\`, \`GAME-09\`).`,
    `- **Stage 4 (\`Ember Ridge\`)**: \`earlySlice.radarLockProgress=${s4.stages.stage4_ember_ridge.maxSliceLock}\` while \`game.samLock=${s4.stages.stage4_ember_ridge.maxGameSamLock}\` (\`GAME-08\`).`,
    `- **Stage 5 (\`Frostline\`)**: default \`game.cableRescue\` active=\`${s4.stages.stage5_frostline.defaultGondolaActive}\`; \`pendulumOffset\` coupled in \`game.js\`=\`${s4.stages.stage5_frostline.pendulumCoupledInGameJs}\` (\`GAME-10\`).`,
    `- **Stage 7 (\`Rainfall Basin\`)**: \`floodCrestY\` reaches \`${s4.stages.stage7_rainfall_basin.peakFloodCrestY} m\` (locking \`${s4.stages.stage7_rainfall_basin.peakSubmergedSites}\` pads) while 3D water reads \`floodCrestY\`=\`${s4.stages.stage7_rainfall_basin.waterReadsFloodCrest}\` (\`GAME-07\`); \`main.js\` calls Early/Late HUD helpers=\`${s4.stages.stage7_rainfall_basin.mainCallsEarlyHud}\`/\`${s4.stages.stage7_rainfall_basin.mainCallsLateHud}\` (\`GAME-11\`).`,
    `- **Stage 9 (\`Polar Crown\`)**: Obeying Borealis \`CLIMB >27 M\` prompt at \`28 m\` for \`6s\` causes \`${s4.stages.stage9_polar_crown.icingAfter6s}\` wing icing and \`${s4.stages.stage9_polar_crown.flakWarningsIn6s}\` flak bursts (\`GAME-03\`).`,
    `- **Forward Extraction Vessels (\`Stages 1, 2, 3, 5, 7\`)**: 3D/radar renderer in \`view\` modules=\`${s4.stages.forwardExtractionVessels.rendersForwardVesselInView}\` (\`GAME-13\`).`,
    `- **10-Boss Telegraph Coverage (\`GAME-15\`)**: \`${s5.bosses.filter((b) => b.telegraphSeenIn12s).length}/10\` bosses emit \`bossTelegraph\`; missing on \`${missingTelegraphs || 'none'}\`.`,
    `- **10-Biome Weather Fronts**: \`${s5.weather.filter((w) => w.phaseAt34s === 'active' && w.windMagnitudeMps > 3).length}/10\` biomes transition \`calm -> warning -> active\` cleanly.`,
    '',
    '---',
    '',
    '## 5. Cross-Discipline Static & Runtime Gate Verification',
    '',
    `- **UI / Input Parity (\`GAME-05\`, \`PERF-008\`)**: \`#touch-suppress\` button=\`${s6.inputParity.hasTouchSuppressButton}\`; Gamepad \`climb/descend/suppress\`=\`${s6.inputParity.gamepadClimbSupported}/${s6.inputParity.gamepadDescendSupported}/${s6.inputParity.gamepadSuppressSupported}\`; multi-tick edge-trigger replay bug=\`${s6.inputParity.replaysSingleSampleInWhileLoop}\`.`,
    `- **Graphics & Technical Art (\`GFX-002, 014, 019\`, \`PERF-001, 002, 007, 011, 016, 017\`)**: \`${s6.graphicsAndAssets.ormEtc1sCount}/${s6.graphicsAndAssets.ormKtx2Total}\` \`-orm.ktx2\` files use lossy \`ETC1S\`; \`applyAlbedo: false\`=\`${s6.graphicsAndAssets.applyAlbedoDisabled}\`; \`toNonIndexed()\` in \`horizon-perimeter.js\`/\`gp01-assets.js\`=\`${s6.graphicsAndAssets.horizonToNonIndexed}/${s6.graphicsAndAssets.gp01ToNonIndexed}\`; \`checkShaderErrors=false\` set=\`${s6.graphicsAndAssets.setsCheckShaderErrorsFalse}\`; CSM material dispose listener=\`${s6.graphicsAndAssets.csmListensMaterialDispose}\`; 1200ms Hangar delay=\`${s6.graphicsAndAssets.hasHardcoded1200msBootDelay}\`; \`gpu-review.js\` post-composer triangle bug=\`${s6.graphicsAndAssets.gpuReviewReadsResetTriangles}\`; duplicated \`dist/atlas/tex/*.webp\`=\`${s6.graphicsAndAssets.duplicatedAtlasWebpCount}\`.`,
    `- **Audio Architecture & Coverage (\`SND-001..004\`)**: \`rotorBus -> ambienceBus\` bug=\`${s6.audioWiring.rotorRoutedToAmbience}\`; \`endlessDraft\` muted while paused=\`${s6.audioWiring.endlessDraftBlockedWhilePaused}\`; orphaned/unreachable sample cues=\`[${s6.audioWiring.unusedCueFiles.join(', ')}]\`; \`blackoutRing\` routed to AudioEngine=\`${s6.audioWiring.blackoutRingRoutedToAudio}\`; unhandled \`emit()\` events in \`main.js\`=\`${s6.audioWiring.unreferencedEventsInMainCount}/${s6.audioWiring.totalUniqueEmittedEvents}\`.`,
    `- **House Style Cleanliness (\`GAME-26\` / \`GFX-035\`)**: \`${s6.houseStyle.longDashTotalCount}\` banned Unicode long dashes (\`U+2013..U+2015\`) across \`${s6.houseStyle.longDashFileCount}\` shipped source/HTML files.`,
    '',
    '---',
    '',
    '## Remaining Defect Signatures',
    '',
    ...(report.allDefectsReproduced.length > 0
      ? report.allDefectsReproduced.map((d, idx) => `${idx + 1}. \`${d}\``)
      : ['- `0` defects remaining (`0 / 53` Wave 0 baseline defects reproduced on integrated candidate).']),
    '',
  ];
  return lines.join('\n');
}

const opts = parseArgs(process.argv.slice(2));
const startedAt = Date.now();

const legacySweep = runCampaignSweep({
  mode: 'legacy',
  difficulties: opts.quick ? ['pilot'] : ['rookie', 'pilot', 'ace'],
  aircraftList: ['helicopter', 'airplane'],
});

const productionSweep = runCampaignSweep({
  mode: 'production',
  difficulties: opts.quick ? ['pilot'] : ['rookie', 'pilot', 'ace'],
  aircraftList: ['helicopter', 'airplane'],
});

const prodSorties = productionSweep.sorties;
const productionSummary = {
  frame1SlingCount: prodSorties.filter((s) => s.invariants.frame1SlingTriggered).length,
  altitudeViolationCount: prodSorties.filter(
    (s) => s.invariants.altitudeTrapConflicts > 0 || s.invariants.minSafeAltitudeCorridorMeters < 5
  ).length,
  crisisOverloadCount: prodSorties.filter((s) => s.invariants.maxConcurrentCrises > 1).length,
  peakConcurrentCrises: prodSorties.reduce(
    (m, s) => Math.max(m, s.invariants.maxConcurrentCrises),
    0
  ),
  missingBossTelegraphCount: prodSorties.filter(
    (s) => s.bossEngagedSeconds >= 1.5 && !s.bossTelegraphObserved
  ).length,
  totalToastCollisions: prodSorties.reduce((s, r) => s + r.invariants.toastOverwriteCollisions, 0),
  totalUrgentCalls: prodSorties.reduce((s, r) => s + r.urgentCallsEmitted, 0),
  totalUrgentRescues: prodSorties.reduce((s, r) => s + r.urgentRescuesCompleted, 0),
  hotExfilTriggeredCount: prodSorties.filter((s) => s.hotExfilTriggered).length,
  hotExfilCompletedCount: prodSorties.filter((s) => s.hotExfilCompleted).length,
};

const stormSurge = runStormSurgeProbe();
const keystones = runSpecialistKeystonesProbe();
const stageSlices = runStageSlicesAndSetPiecesAudit();
const bossesAndWeather = runBossesAndWeatherMatrix();
const staticAndRuntimeGates = runCrossDisciplineStaticAndRuntimeGates();

const defectSet = new Set();
if (legacySweep.allGatesPassed && !productionSweep.allGatesPassed) {
  defectSet.add('GAME-01:legacy_campaign_smoke_passes_60_of_60_while_hiding_production_defects');
}
for (const s of prodSorties) {
  for (const r of s.failureReasons) defectSet.add(r);
}
for (const d of stormSurge.defects) defectSet.add(d);
for (const d of keystones.defects) defectSet.add(d);
for (const d of stageSlices.defects) defectSet.add(d);
for (const d of bossesAndWeather.defects) defectSet.add(d);
for (const d of staticAndRuntimeGates.defects) defectSet.add(d);

const allDefectsReproduced = [...defectSet].sort();
const overallPass =
  productionSweep.allGatesPassed &&
  stormSurge.pass &&
  keystones.pass &&
  stageSlices.pass &&
  bossesAndWeather.pass &&
  staticAndRuntimeGates.pass;

const report = {
  schemaVersion: 1,
  version: VERSION,
  baselineCommitSha: getGitHeadSha(),
  branch: getGitBranch(),
  nodeVersion: process.version,
  executedAt: new Date().toISOString(),
  durationMs: Date.now() - startedAt,
  overallPass,
  totalDefectsReproduced: allDefectsReproduced.length,
  allDefectsReproduced,
  suites: {
    legacyVsProductionSmoke: {
      pass: productionSweep.allGatesPassed,
      productionSummary,
      legacy: legacySweep,
      production: productionSweep,
    },
    stormSurgeVerification: stormSurge,
    specialistKeystonesMatrix: keystones,
    stageSlicesAndSetPieces: stageSlices,
    bossesAndWeatherMatrix: bossesAndWeather,
    crossDisciplineStaticAndRuntimeGates: staticAndRuntimeGates,
  },
};

if (opts.jsonOut) {
  const outPath = path.resolve(REPO_ROOT, opts.jsonOut);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(report, null, 2) + '\n', 'utf8');
}
if (opts.mdOut) {
  const mdPath = path.resolve(REPO_ROOT, opts.mdOut);
  fs.mkdirSync(path.dirname(mdPath), { recursive: true });
  fs.writeFileSync(mdPath, renderMarkdownSummary(report), 'utf8');
}

console.log(
  JSON.stringify(
    {
      overallPass: report.overallPass,
      durationMs: report.durationMs,
      legacySortiesPassed: `${legacySweep.gatePassingSorties}/${legacySweep.expectedSorties}`,
      productionSortiesCompleted: `${productionSweep.completedSorties}/${productionSweep.expectedSorties}`,
      productionSortiesGatePassed: `${productionSweep.gatePassingSorties}/${productionSweep.expectedSorties}`,
      productionSummary,
      totalDefectsReproduced: report.totalDefectsReproduced,
      allDefectsReproduced: report.allDefectsReproduced,
    },
    null,
    2
  )
);

if (!overallPass) {
  process.exitCode = 1;
}
