import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { FlightGame } from '../src/game.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const GAMEPLAY_OWNED_SRC = [
  'src/config.js',
  'src/game.js',
  'src/rescue-contract.js',
  'src/rescue-feedback.js',
  'src/salvo-lock.js',
  'src/progression-tree.js',
  'src/gameplay-state.js',
  'src/mission-expansion.js',
  'src/mission-overhaul.js',
  'src/altitude.js',
  'src/smart-flight.js',
  'src/air-combat.js',
  'src/airplane.js',
  'src/enemy-crash.js',
  'src/wingmate-relay.js',
  'src/nc27-boss-encounters.js',
  'src/frostline-cable.js',
  'src/missions/missions-early.js',
  'src/missions/missions-late.js',
  'src/missions/afterlight-slice.js',
  'src/missions/registry.js',
  'src/sortie-director.js',
];

test('GAME-26: gameplay-owned source modules contain zero Unicode long dashes (U+2013/U+2014/U+2015)', () => {
  const violations = [];
  const longDashRe = /[\u2013\u2014\u2015]/u;
  for (const rel of GAMEPLAY_OWNED_SRC) {
    const abs = path.join(ROOT, rel);
    const lines = fs.readFileSync(abs, 'utf8').split('\n');
    lines.forEach((line, idx) => {
      if (longDashRe.test(line)) {
        violations.push(`${rel}:${idx + 1}: ${line.trim()}`);
      }
    });
  }
  assert.deepEqual(violations, []);
});

test('GAME-02: sling-load never auto-attaches at spawn on Stages 2-10, requires deliberate pickup or return, and updates 3D podPose', () => {
  for (let stage = 1; stage <= 9; stage++) {
    const g = new FlightGame({ stage, missionOverhaul: true });
    g.start();
    assert.ok(g.slingMission?.active, `stage ${stage} should initialize slingMission`);
    assert.equal(g.slingMission.carrying, false, `stage ${stage} starts unloaded`);
    assert.equal(g.slingMission.podPose?.active, false, `stage ${stage} podPose starts inactive`);

    for (let i = 0; i < 60; i++) {
      g.tick(1 / 60, {});
    }
    assert.equal(
      g.slingMission.carrying,
      false,
      `stage ${stage} must not auto-attach sling pod while hovering at spawn cruise altitude`
    );
    assert.equal(
      g.events.some(ev => ev.type === 'slingLoaded'),
      false,
      `stage ${stage} must not emit slingLoaded on spawn`
    );
  }

  // Deliberate descent at base loads the pod and populates 3D podPose
  const g = new FlightGame({ stage: 2, missionOverhaul: true });
  g.start();
  g.player.y = 15.5;
  g.tick(0.1, { descend: true, vertical: -1 });
  assert.equal(g.slingMission.carrying, true, 'deliberate descent onto base pad loads sling pod');
  assert.equal(g.slingMission.podPose?.active, true, 'podPose becomes active while carrying');
  assert.equal(g.slingMission.podPose?.kind, g.slingMission.kind);
  assert.ok(g.slingMission.podPose.y < g.player.y, 'slung pod hangs below aircraft');

  // Post-departure return at normal service height (y <= 22) also loads the pod
  const gReturn = new FlightGame({ stage: 3, missionOverhaul: true });
  gReturn.start();
  gReturn.player.x = gReturn.mission.base.x + 28;
  gReturn.tick(0.1, { moveX: 1 });
  assert.equal(gReturn.slingMission.departedBase, true, 'tracks base departure');
  gReturn.player.x = gReturn.mission.base.x;
  gReturn.player.z = gReturn.mission.base.z;
  gReturn.player.y = 20;
  gReturn.tick(0.1, {});
  assert.equal(gReturn.slingMission.carrying, true, 'returning to base after departure loads sling pod at y <= 22');
});

test('GAME-03: Stage 9 Borealis EMP climb counterplay never triggers flak or icing punishment, low glacial cover counters EMP, and safe altitude band >= 5m', () => {
  const g = new FlightGame({ stage: 8, difficulty: 'normal', missionOverhaul: true });
  g.start();

  // Spawn Borealis (Phase 2) and nearby flak battery (silence direct cannon/pylons to isolate altitude hazards)
  g.enemies = [];
  g.mapHazards = [];
  const boss = g.spawnEnemy(0, -30, 'boss');
  boss.phase = 1;
  for (const e of g.enemies) {
    e.cd = 999;
    e.abilityCd = 999;
  }
  const flak = g.spawnEnemy(10, -20, 'flak');
  flak.cd = 0;
  flak.lockProgress = 0.68;

  Object.assign(g.player, { x: 4, z: -24, y: 18, vx: 0, vz: 0, shield: 0, flareActive: 0, icing: 0, invulnerable: 0 });

  // Advance until Borealis enters EMP telegraph (tick clamps dt to 0.05s)
  g.lateMissionSlice.empCycle = 'idle';
  g.lateMissionSlice.empCycleTimer = 13.97;
  g.tick(0.05, {});
  assert.equal(g.lateMissionSlice.empCycle, 'telegraph');
  g.drainEvents();

  // Player obeys prompt and climbs to 28.5m across telegraph (3s = 60 ticks) + pulse (1.2s = 24 ticks) + 2.5s descent grace (50 ticks)
  g.player.y = 28.5;
  const hpBefore = g.player.hp;
  for (let i = 0; i < 135; i++) {
    if (i >= 86) g.player.y = Math.max(18, g.player.y - 0.25);
    g.tick(0.05, {});
  }

  const events = g.drainEvents();
  assert.equal(g.lateMissionSlice.empPulseHit, false, 'climbing >= 27m counters Borealis EMP');
  assert.equal(g.player.hp, hpBefore, 'obeying EMP altitude prompt incurs zero hull damage');
  assert.equal(
    events.some(ev => ev.type === 'flakWarning'),
    false,
    'flak ceiling must not punish player during Borealis EMP climb/descent window'
  );
  assert.equal(g.player.icing, 0, 'Phase 2+ freeze ceiling must not ice player during EMP climb/descent window');

  // Low glacial cover (y <= 13.5m) also counters Borealis EMP without climbing
  g.lateMissionSlice.empCycle = 'telegraph';
  g.lateMissionSlice.empCycleTimer = 0.03;
  g.player.y = 12.5;
  g.player.shield = 0;
  g.player.flareActive = 0;
  const hpBeforeLow = g.player.hp;
  g.tick(0.05, {});
  assert.equal(g.lateMissionSlice.empPulseHit, false, 'hugging low glacial cover <= 13.5m counters EMP');
  assert.equal(g.player.hp, hpBeforeLow);

  // Across all 10 stages (including boss + weather shift states), safe altitude band width >= 5.0m
  for (let stage = 0; stage < 10; stage++) {
    const sg = new FlightGame({ stage, missionOverhaul: true });
    sg.start();
    const bandStart = sg.getSafeAltitudeBand?.();
    assert.ok(bandStart && bandStart.width >= 5.0, `stage ${stage} initial safe altitude band >= 5m`);
    if (sg.altWeatherShift) {
      sg.altWeatherShift.mode = 'active';
      sg.altWeatherShift.hazard = 'low_haze';
      sg.altWeatherShift.remaining = 12;
    }
    const bandWeather = sg.getSafeAltitudeBand?.();
    assert.ok(bandWeather && bandWeather.width >= 5.0, `stage ${stage} weather-shifted safe altitude band >= 5m`);
  }
});

test('GAME-04 & GAME-14: Rank-3 Keystones sync at construction and post-construction, salvo rockets propagate rocketDamageMult, and Storm Surge scales enemy/boss HP, fire rate, and wind', () => {
  const maxed = { armor: 3, guns: 3, rotor: 3, rockets: 3 };

  // 1. Direct construction with Keystones
  const direct = new FlightGame({
    stage: 0,
    difficulty: 'normal',
    upgrades: maxed,
    specializations: {
      armor: 'reactive_shield',
      rockets: 'micro_salvo',
    },
  });
  assert.equal(direct.player.maxHp, 255, 'reactive_shield grants 255 maxHp at armor 3');
  assert.equal(direct.player.hp, 255);
  assert.equal(direct.player.rockets, 20, 'micro_salvo grants 20 starting rockets at rockets 3');

  // 2. Post-construction attachProgressionState pattern used by src/main.js
  const attached = new FlightGame({ stage: 0, difficulty: 'normal', upgrades: maxed });
  attached.specializations = {
    armor: 'reactive_shield',
    rockets: 'thermobaric_warhead',
  };
  attached.loadoutEffects = attached.constructor.resolveLoadout
    ? attached.constructor.resolveLoadout(attached)
    : attached.loadoutEffects;
  // Simulate exact main.js assignment
  attached.applyProgressionState?.({
    upgrades: maxed,
    specializations: { armor: 'reactive_shield', rockets: 'thermobaric_warhead' },
  });
  assert.equal(attached.player.maxHp, 255, 'post-construction Keystone sync updates player.maxHp');
  assert.equal(attached.player.hp, 255, 'post-construction Keystone sync updates briefing player.hp');

  // Also test raw main.js property assignment without calling applyProgressionState explicitly
  const mainStyle = new FlightGame({ stage: 0, difficulty: 'normal', upgrades: maxed });
  mainStyle.stormSurge = true;
  mainStyle.specializations = { armor: 'rescue_bulkhead', rockets: 'micro_salvo' };
  mainStyle.loadoutEffects = {
    ...mainStyle.loadoutEffects,
    maxHp: 220,
    maxRockets: 20,
    cabinCapacityBonus: 1,
    extractionRepairBonus: 0.25,
    rocketDamageMult: 1.3,
  };
  assert.equal(mainStyle.player.rockets, 20, 'loadoutEffects setter syncs briefing rockets');
  assert.equal(mainStyle.cabinCapacity, 6, 'rescue_bulkhead reaches 6-seat cabin capacity');

  // 3. Salvo rocket damage multiplier propagation (thermobaric_warhead = 1.3x -> 95 * 1.3 = 123.5)
  const salvoGame = new FlightGame({
    stage: 0,
    difficulty: 'normal',
    upgrades: maxed,
    specializations: { rockets: 'thermobaric_warhead' },
  });
  salvoGame.start();
  salvoGame.enemies = [];
  const targetEnemy = salvoGame.spawnEnemy(salvoGame.player.x, salvoGame.player.z - 28, 'drone');
  targetEnemy.hp = 500;
  targetEnemy.maxHp = 500;
  salvoGame.shots = [];
  salvoGame.tick(0.05, { rocketHold: true });
  salvoGame.tick(0.05, { rocketHold: false });
  const salvoRocket = salvoGame.shots.find(s => s.rocket);
  assert.ok(salvoRocket, 'releasing rocketHold fires homing rocket');
  assert.ok(
    Math.abs(salvoRocket.damage - 95 * 1.3) < 0.01,
    `salvo rocket should apply rocketDamageMult 1.3x (got ${salvoRocket.damage})`
  );

  // 4. Storm Surge combat & wind scaling
  const baseGame = new FlightGame({ stage: 2, difficulty: 'normal', missionOverhaul: true });
  const surgeGame = new FlightGame({ stage: 2, difficulty: 'normal', missionOverhaul: true, stormSurge: true });
  assert.ok(
    Math.abs(surgeGame.rules.enemyHealth / baseGame.rules.enemyHealth - 1.25) < 0.001,
    'Storm Surge scales enemyHealth by 1.25x'
  );
  assert.ok(
    Math.abs(baseGame.rules.enemyFire / surgeGame.rules.enemyFire - 1.2) < 0.001,
    'Storm Surge increases enemy fire rate by 1.2x (reduces cooldown by /1.2)'
  );
  const baseBoss = baseGame.spawnEnemy(0, -30, 'boss');
  const surgeBoss = surgeGame.spawnEnemy(0, -30, 'boss');
  assert.ok(
    Math.abs(surgeBoss.maxHp / baseBoss.maxHp - 1.25) < 0.01,
    'Storm Surge scales boss maxHp by 1.25x'
  );
  baseGame.start();
  surgeGame.start();
  baseGame.time = 34;
  surgeGame.time = 34;
  baseGame.updateWeatherFront();
  surgeGame.updateWeatherFront();
  const baseWind = Math.hypot(baseGame.weatherFront.windX, baseGame.weatherFront.windZ);
  const surgeWind = Math.hypot(surgeGame.weatherFront.windX, surgeGame.weatherFront.windZ);
  assert.ok(baseWind > 0 && Math.abs(surgeWind / baseWind - 1.4) < 0.01, 'Storm Surge scales weather wind force by 1.4x');
});

test('GAME-06: SortieDirector enforces priority non-overwrite notification queue, 4-act tracking, and max 1 concurrent optional crisis without double Golden Hour stacking', () => {
  const g = new FlightGame({ stage: 1, difficulty: 'normal', missionOverhaul: true, urgentRescues: true });
  g.start();
  g.drainEvents();

  assert.ok(g.sortieDirector, 'FlightGame initializes sortieDirector');
  assert.equal(g.sortieDirector.actIndex, 1, 'starts in Act 1');

  // Emit a P0 critical boss alert followed immediately by P3 chatter and P2 tactical alerts
  g.emit('bossIncoming', { bossName: g.bossName, text: 'CRITICAL BOSS INBOUND' });
  const criticalActive = g.activeNotification;
  assert.ok(criticalActive, 'populates activeNotification');
  assert.equal(criticalActive.priority, 0, 'bossIncoming is P0_CRITICAL');

  g.emit('pickupDrop', { text: 'BLUEJAY: Supply drop near Rescue 2!' });
  g.emit('farpCaptured', { text: 'FORWARD FARP CAPTURED' });

  // Critical alert must NOT be overwritten before minDwell expires
  assert.equal(
    g.activeNotification?.type,
    'bossIncoming',
    'P0 critical alert is never clobbered by P2/P3 chatter during dwell window'
  );
  assert.ok(
    g.notificationQueue.some(n => n.type === 'farpCaptured'),
    'deferred P2 tactical alert queues cleanly in notificationQueue'
  );

  const emitted = g.drainEvents();
  assert.ok(
    emitted.every(ev => Number.isInteger(ev.priority) && typeof ev.channel === 'string' && ev.minDwellMs > 0),
    'all emitted events carry priority, channel, and minDwellMs contract fields'
  );

  // Advance past P0 dwell (4.0s) and verify queued P2 tactical alert promotes
  for (let i = 0; i < 85; i++) g.tick(0.05, {});
  assert.equal(g.activeNotification?.type, 'farpCaptured', 'queued P2 notification promotes after P0 expires');

  // Continuous 40s overhaul simulation: initial Golden Hour must not be overwritten by a 2nd urgentCall at t=24s,
  // and concurrent optional timed crises (escortDefense, radioChoice, midSortieUrgent) must stay <= 1.
  const sim = new FlightGame({ stage: 2, difficulty: 'normal', missionOverhaul: true, urgentRescues: true });
  sim.enemies = [];
  sim.mapHazards = [];
  sim.spawnClock = Infinity;
  sim.start();
  const initialUrgentSite = sim.urgentSiteIndex;
  assert.equal(initialUrgentSite, 0, 'initial Golden Hour targets site 0 for 55s');

  let maxConcurrent = 0;
  let midSortieUrgentFiredWhileInitialActive = false;
  for (let i = 0; i < 700; i++) {
    sim.tick(0.05, {});
    maxConcurrent = Math.max(maxConcurrent, sim.sortieDirector.activeCrises.length);
    if (sim.time < 50 && sim.midSortieUrgentTriggered && sim.rescues[initialUrgentSite].status === 'waiting') {
      midSortieUrgentFiredWhileInitialActive = true;
    }
  }
  assert.ok(maxConcurrent <= 1, `concurrent optional crises must be <= 1 (saw ${maxConcurrent})`);
  assert.equal(
    midSortieUrgentFiredWhileInitialActive,
    false,
    'must not stack a second Golden Hour call while initial 55s Golden Hour is still active'
  );
});

test('GAME-05, GAME-07..11, GAME-15, GAME-19: Coolant/altitude action hooks, Canyon SAM lock, Skytrain speed, Frostline gondola sway, Floodwall level, Mechanic HUD, nc27 boss telegraphs, and Airplane soft-bank/low-pass', () => {
  // 1. GAME-05: Coolant + Climb/Descend normalization + actionState
  const ctrl = new FlightGame({ stage: 4, missionOverhaul: true });
  ctrl.start();
  const yStart = ctrl.player.y;
  for (let i = 0; i < 10; i++) ctrl.tick(0.05, { climb: true });
  assert.ok(ctrl.player.y > yStart + 0.5, 'climb boolean input raises altitude without fromInputController');
  assert.equal(ctrl.actionState?.coolantReady, true, 'actionState reports coolantReady');
  assert.equal(ctrl.triggerCoolant(), true, 'triggerCoolant activates coolant pod');
  assert.equal(ctrl.actionState?.coolantReady, false, 'actionState reflects coolant cooldown');
  assert.equal(ctrl.triggerCoolant(), false, 'triggerCoolant rejects while on cooldown');

  // 2. GAME-08: Stage 4 Canyon radar lock preserved on game.samLock + fires canyon SAM on full lock
  const canyon = new FlightGame({ stage: 3, difficulty: 'normal', missionOverhaul: true });
  canyon.enemies = [];
  canyon.mapHazards = [];
  canyon.spawnClock = Infinity;
  canyon.start();
  Object.assign(canyon.player, { x: 0, z: 0, y: 28, flareActive: 0 });
  for (let i = 0; i < 95; i++) {
    canyon.player.y = 28;
    canyon.tick(0.05, {});
  }
  assert.ok(canyon.samLock >= 0.9, `Stage 4 samLock must preserve canyon radar lock (got ${canyon.samLock})`);
  assert.ok(
    canyon.shots.some(s => s.enemy && s.sam) || canyon.events.some(ev => ev.type === 'canyonSamFired'),
    'Stage 4 full canyon radar lock launches a homing ridge SAM'
  );

  // 3. GAME-09: Stage 2 Skytrain integrates trainSpeedMult (1.45x faster during train_intercept)
  const trainBase = new FlightGame({ stage: 1, missionOverhaul: false });
  const trainFast = new FlightGame({ stage: 1, missionOverhaul: true });
  trainBase.start();
  trainFast.start();
  trainFast.earlyMissionSlice.trainPressureActive = true;
  trainFast.earlyMissionSlice.trainSpeedMult = 1.45;
  const baseTrain = trainBase.rescues.find(r => r.platform?.type === 'train');
  const fastTrain = trainFast.rescues.find(r => r.platform?.type === 'train');
  const x0 = baseTrain.x;
  for (let i = 0; i < 40; i++) {
    trainBase.tick(0.05, {});
    trainFast.tick(0.05, {});
  }
  const baseDist = Math.abs(baseTrain.x - x0);
  const fastDist = Math.abs(fastTrain.x - x0);
  assert.ok(baseDist > 1 && fastDist > baseDist * 1.35, `Stage 2 train should move ~1.45x faster (${fastDist} vs ${baseDist})`);

  // 4. GAME-10: Stage 5 Frostline stock keeps cableRescue undefined, overhaul auto-enables + applies pendulumOffset
  const snowStock = new FlightGame({ stage: 4, missionOverhaul: false });
  assert.equal(snowStock.cableRescue, undefined, 'stock Stage 5 preserves opt-in cableRescue');
  const snowOverhaul = new FlightGame({ stage: 4, missionOverhaul: true });
  snowOverhaul.start();
  assert.ok(snowOverhaul.cableRescue, 'overhaul Stage 5 auto-enables gondola cableRescue');
  snowOverhaul.time = 24;
  snowOverhaul.earlyMissionSlice.elapsed = 24;
  for (let i = 0; i < 20; i++) snowOverhaul.tick(0.05, {});
  assert.ok(
    Math.abs(snowOverhaul.earlyMissionSlice.pendulumOffset.x) > 0.01,
    'Stage 5 pendulumOffset oscillates during whiteout'
  );
  assert.notEqual(
    snowOverhaul.cableRescue.pendulumOffsetX,
    0,
    'Stage 5 gondola rescue pose incorporates pendulum sway'
  );

  // 5. GAME-07 & GAME-11: Stage 7 floodLevelY tracks rising floodCrestY + Stages 1-10 expose missionMechanicHud
  const flood = new FlightGame({ stage: 6, missionOverhaul: true });
  flood.start();
  const baseWater = flood.floodLevelY;
  for (let i = 0; i < 320; i++) flood.tick(0.05, {});
  assert.ok(flood.floodLevelY > baseWater + 3.0, `Stage 7 floodLevelY rises with floodCrestY (${flood.floodLevelY} vs ${baseWater})`);
  for (let stage = 0; stage < 10; stage++) {
    const mg = new FlightGame({ stage, missionOverhaul: true });
    mg.start();
    mg.tick(0.05, {});
    assert.ok(mg.missionMechanicHud && mg.missionMechanicHud.title, `stage ${stage} exposes missionMechanicHud`);
  }

  // 6. GAME-15: Stages 1, 6, 10 nc27 bosses populate boss.bossTelegraph during tell and recovery
  for (const stage of [0, 5, 9]) {
    const bg = new FlightGame({ stage, difficulty: 'normal', missionOverhaul: true });
    bg.enemies = [];
    bg.start();
    const boss = bg.spawnEnemy(bg.player.x, bg.player.z - 40, 'boss');
    bg.tick(0.05, {});
    assert.equal(boss.encounter.phase, 'tell', `stage ${stage} nc27 boss enters tell`);
    assert.ok(boss.bossTelegraph && boss.bossTelegraph.phase === 'tell', `stage ${stage} nc27 boss populates 3D bossTelegraph during tell`);
  }

  // 7. GAME-19 / Mandate 8.7: Airplane low-pass hacks sensor beacon in fly-through passes
  const planeGame = new FlightGame({ stage: 3, aircraft: 'airplane', missionOverhaul: true });
  planeGame.enemies = [];
  planeGame.start();
  const beacon = planeGame.sensorBeacons[0];
  assert.ok(beacon && !beacon.hacked);
  Object.assign(planeGame.player, { x: beacon.x, z: beacon.z + 6, y: beacon.y + 8, angle: 0, vx: 0, vz: -31 });
  for (let i = 0; i < 14; i++) planeGame.tick(0.05, {});
  assert.equal(beacon.hacked, true, 'airplane low-pass sweep hacks sensor beacon without requiring hover');
});

test('GAME-01: nearestCombatTarget locks zone-blocking destructibles and runCampaignSmoke validates missionOverhaul production path', async () => {
  const g = new FlightGame({ stage: 2, aircraft: 'airplane', missionOverhaul: true });
  g.enemies = [];
  g.start();
  const cap = g.destructibles.find(d => !d.dead && d.kind === 'capacitor');
  assert.ok(cap, 'Stage 3 spawns capacitor destructibles');
  g.zoneLocks = [{ siteIndex: 1, kind: 'capacitor', label: 'CLEAR CAPACITOR', targetIds: [cap.id] }];
  Object.assign(g.player, { x: cap.x, z: cap.z + 32, y: cap.y, angle: 0, pitch: 0 });
  const combatTarget = g.nearestCombatTarget?.(72, true, 0, Math.PI / 3);
  assert.equal(combatTarget?.id, cap.id, 'nearestCombatTarget acquires zone-locking destructible in forward arc');

  const smokeMod = await import('./campaign-smoke.mjs');
  assert.equal(typeof smokeMod.runCampaignSmoke, 'function', 'campaign-smoke exports runCampaignSmoke');
  const results = smokeMod.runCampaignSmoke({
    mode: 'overhaul',
    aircraftOptions: ['helicopter', 'airplane'],
    difficultyOptions: ['rookie'],
    startStage: 0,
    stageCount: 2,
  });
  assert.equal(results.length, 4);
  for (const row of results) {
    assert.equal(row.overhaul, true);
    assert.ok(['complete', 'victory'].includes(row.state), `${row.aircraft} stage ${row.stage} completed`);
    assert.equal(row.frame1SlingAttached, false);
    assert.ok(row.minSafeCorridorWidth >= 5.0);
    assert.ok(row.maxConcurrentCrises <= 1);
  }
});
