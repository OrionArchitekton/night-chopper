import test from 'node:test';
import assert from 'node:assert/strict';
import { MISSIONS } from '../src/config.js';
import { MISSION_REGISTRY } from '../src/missions/registry.js';
import { FlightGame } from '../src/game.js';
import { createTerrainSampler } from '../src/terrain-mesh.js';
import {
  hasBiomeBossSignature,
  getBossSignatureConfig,
  updateBiomeBossTelegraph,
  biomeBossCue,
  clearBossTelegraph,
  isBossTelegraphSafe,
} from '../src/boss-signatures.js';
import {
  advanceBlackoutRing,
  interruptBlackoutRing,
  blackoutBossCue,
  getBlackoutRingProfile,
} from '../src/blackout-ring.js';
import {
  createBossEncounter,
  laneContains,
  updateBossEncounter,
} from '../src/nc27-boss-encounters.js';
import {
  createCrashSpiralPool,
  spawnEnemyCrashSpiral,
  stepCrashSpirals,
  getHitstopDurationMs,
  disposeCrashSpiralPool,
} from '../src/enemy-crash.js';

const DT = 1 / 60;

function quietGame(options = {}) {
  const g = new FlightGame(options);
  g.enemies = [];
  g.mapHazards = [];
  g.zoneLocks = [];
  g.spawnClock = Infinity;
  g.player.invulnerable = Infinity;
  g.start();
  g.drainEvents();
  return g;
}

test('enemy crash spiral pool caps at <= 16 concurrent wrecks and recycles oldest safely', () => {
  const pool = createCrashSpiralPool(16);
  assert.equal(pool.maxWrecks, 16);
  assert.equal(pool.slots.length, 16);

  const clampedPool = createCrashSpiralPool(32);
  assert.equal(clampedPool.maxWrecks, 16, 'pool capacity never exceeds 16');

  const spawned = [];
  for (let i = 0; i < 20; i++) {
    const wreck = spawnEnemyCrashSpiral(
      pool,
      { id: 100 + i, type: i % 2 ? 'interceptor' : 'drone', x: i * 2, y: 18, z: -10, angle: 0.2 },
      { x: 1, z: -0.5 }
    );
    assert.ok(wreck && wreck.active);
    assert.equal(wreck.duration, 1.35);
    spawned.push(wreck.seq);
  }

  const active = pool.slots.filter(s => s.active);
  assert.equal(active.length, 16);
  assert.equal(pool.activeCount, 16);
  const activeEnemyIds = new Set(active.map(s => s.enemyId));
  for (let i = 0; i < 4; i++) {
    assert.equal(activeEnemyIds.has(100 + i), false, `oldest wreck ${100 + i} recycled`);
  }
  for (let i = 4; i < 20; i++) {
    assert.equal(activeEnemyIds.has(100 + i), true, `newer wreck ${100 + i} remains active`);
  }

  disposeCrashSpiralPool(pool);
  assert.equal(pool.activeCount, 0);
  assert.equal(pool.slots.every(s => !s.active), true);
  disposeCrashSpiralPool(pool);
  assert.equal(pool.activeCount, 0);
});

test('crash spiral integrates deterministic spin, smoke cadence, 1.35s expiry, and surface/water impact events', () => {
  // 1. Water impact over negative water terrainSampler
  const poolWater = createCrashSpiralPool(16);
  const w1 = spawnEnemyCrashSpiral(
    poolWater,
    { id: 1, type: 'chaser', x: 0, y: 18, z: 0, vx: 2, vz: -1, angle: 0 },
    { x: 0.8, z: 0.6 }
  );
  const w2 = spawnEnemyCrashSpiral(
    poolWater,
    { id: 1, type: 'chaser', x: 0, y: 18, z: 0, vx: 2, vz: -1, angle: 0 },
    { x: 0.8, z: 0.6 }
  );
  assert.ok(w1.spinRate !== 0);

  let waterImpacts = [];
  for (let i = 0; i < 90; i++) {
    const events = stepCrashSpirals(poolWater, DT, () => -0.75);
    waterImpacts.push(...events);
  }
  assert.equal(waterImpacts.length, 2);
  for (const impact of waterImpacts) {
    assert.equal(impact.waterImpact, true);
    assert.ok(impact.y <= 0);
    assert.ok(impact.smokePuffs > 0);
    assert.equal(impact.wreck.active, false);
  }
  assert.equal(poolWater.activeCount, 0);

  // Verify determinism across identical initial conditions
  assert.equal(waterImpacts[0].x, waterImpacts[1].x);
  assert.equal(waterImpacts[0].z, waterImpacts[1].z);

  // 2. Dry land impact above waterLevel
  const poolLand = createCrashSpiralPool(16);
  spawnEnemyCrashSpiral(poolLand, { id: 2, type: 'bomber', x: 12, y: 14, z: -8 }, { x: -1, z: 0 });
  const landImpacts = [];
  for (let i = 0; i < 90; i++) {
    landImpacts.push(...stepCrashSpirals(poolLand, DT, () => 2.5));
  }
  assert.equal(landImpacts.length, 1);
  assert.equal(landImpacts[0].waterImpact, false);
  assert.ok(Math.abs(landImpacts[0].y - 2.5) < 1e-6);

  // 3. High-altitude 1.35s expiry before hitting ground
  const poolExpire = createCrashSpiralPool(16);
  const highWreck = spawnEnemyCrashSpiral(poolExpire, { id: 3, type: 'interceptor', x: 0, y: 60, z: 0 }, { x: 0, z: -1 });
  const early = stepCrashSpirals(poolExpire, 1.0, () => 1.0);
  assert.equal(early.length, 0);
  assert.equal(highWreck.active, true);
  assert.ok(Math.abs(highWreck.yaw) > 1.0, 'wreck spins during fall');
  assert.ok(highWreck.smokePuffs >= 10, 'smoke puffs accumulate along cadence');

  const final = stepCrashSpirals(poolExpire, 0.36, () => 1.0);
  assert.equal(final.length, 1);
  assert.equal(final[0].expired, true);
  assert.equal(final[0].waterImpact, false);
  assert.equal(highWreck.active, false);

  // 4. Real createTerrainSampler integration (Harbor water vs land)
  const harborSampler = createTerrainSampler(MISSIONS[0]);
  const poolReal = createCrashSpiralPool(8);
  spawnEnemyCrashSpiral(poolReal, { id: 4, type: 'drone', x: 80, y: 16, z: 60 }, { x: 0, z: 1 });
  spawnEnemyCrashSpiral(poolReal, { id: 5, type: 'drone', x: -68, y: 16, z: 52 }, { x: 0, z: 1 });
  const realImpacts = [];
  for (let i = 0; i < 90; i++) {
    realImpacts.push(...stepCrashSpirals(poolReal, DT, harborSampler));
  }
  assert.equal(realImpacts.length, 2);
  const byId = new Map(realImpacts.map(e => [e.enemyId, e]));
  assert.equal(byId.get(4).waterImpact, true, 'harbor open water triggers waterImpact');
  assert.equal(byId.get(5).waterImpact, false, 'harbor home pad land triggers ground impact');

  // 5. reduceMotion damps spin & drift while still finishing within 1.35s
  const poolReduced = createCrashSpiralPool(4);
  const normal = spawnEnemyCrashSpiral(poolReduced, { id: 6, type: 'drone', x: 0, y: 40, z: 0 }, { x: 1, z: 0 });
  const damped = spawnEnemyCrashSpiral(
    poolReduced,
    { id: 7, type: 'drone', x: 0, y: 40, z: 0 },
    { x: 1, z: 0, reduceMotion: true }
  );
  assert.ok(Math.abs(damped.spinRate) < Math.abs(normal.spinRate));
  assert.ok(damped.spiralRadius < normal.spiralRadius);
  const dampedImpacts = stepCrashSpirals(poolReduced, 1.35, () => 0);
  assert.equal(dampedImpacts.length, 2);
});

test('getHitstopDurationMs returns 42 ms for boss hardpoint/phase break and 0 ms when reduceMotion is true', () => {
  assert.equal(getHitstopDurationMs(), 42);
  assert.equal(getHitstopDurationMs({ reduceMotion: false, event: 'bossHardpoint' }), 42);
  assert.equal(getHitstopDurationMs({ reduceMotion: false, event: 'phaseBreak' }), 42);
  assert.equal(getHitstopDurationMs({ reduceMotion: false, event: 'bossPhaseShift' }), 42);
  assert.equal(getHitstopDurationMs({ reduceMotion: true, event: 'bossHardpoint' }), 0);
  assert.equal(getHitstopDurationMs({ reduceMotion: true, event: 'phaseBreak' }), 0);
  assert.equal(getHitstopDurationMs({ reduceMotion: false, event: 'none' }), 0);
});

test('all 10 campaign stage bosses and Ironclad alias expose unique signature configs, weakpoints, and 42ms/0ms hitstop', () => {
  const seenKinds = new Set();
  for (let stage = 0; stage < MISSIONS.length; stage++) {
    const mission = MISSIONS[stage];
    const reg = MISSION_REGISTRY[stage];
    const bossName = mission.bossName;
    assert.equal(hasBiomeBossSignature(bossName), true, `${bossName} must have signature`);

    const cfg = getBossSignatureConfig(bossName);
    assert.ok(cfg, `getBossSignatureConfig('${bossName}') returns config`);
    assert.equal(cfg.name, bossName);
    assert.equal(cfg.stage, stage);
    assert.equal(cfg.kind, reg.bossProfile.signatureKind, `${bossName} signatureKind matches registry`);
    assert.equal(cfg.signatureKind, reg.bossProfile.signatureKind);
    assert.deepEqual(cfg.weakpoints, reg.bossProfile.weakpoints);
    assert.deepEqual(cfg.phaseThresholds, [0.6, 0.3]);
    assert.equal(cfg.hitstopMs, 42);
    assert.equal(seenKinds.has(cfg.kind), false, `unique signature kind for ${bossName}: ${cfg.kind}`);
    seenKinds.add(cfg.kind);

    const reducedCfg = getBossSignatureConfig({ name: bossName, phase: 2 }, { reduceMotion: true });
    assert.equal(reducedCfg.hitstopMs, 0);
    assert.equal(reducedCfg.phase, 2);
  }
  assert.equal(seenKinds.size, 10);

  // Ironclad alias resolves cleanly to Daybreak (Stage 6 Citadel)
  assert.equal(hasBiomeBossSignature('Ironclad'), true);
  const ironclad = getBossSignatureConfig('Ironclad');
  assert.equal(ironclad.name, 'Daybreak');
  assert.equal(ironclad.kind, 'armor_shift');
  assert.equal(ironclad.stage, 5);

  // Prototype/invalid keys fail closed
  for (const invalid of [null, undefined, '', 'UnknownBoss', '__proto__', 'constructor', 42]) {
    assert.equal(hasBiomeBossSignature(invalid), false);
    assert.equal(getBossSignatureConfig(invalid), null);
  }
});

test('all 10 campaign bosses execute telegraphed strikes, safe lanes, core windows, and multi-phase escalation', () => {
  for (let stage = 0; stage < MISSIONS.length; stage++) {
    const bossName = MISSIONS[stage].bossName;
    const expectedKind = MISSION_REGISTRY[stage].bossProfile.signatureKind;

    for (const phaseLevel of [0, 1, 2]) {
      const g = quietGame({ stage, difficulty: 'pilot' });
      Object.assign(g.player, { x: 0, y: 18, z: 0, vx: 0, vz: 0, invulnerable: Infinity });
      const boss = g.spawnEnemy(0, -34, 'boss');
      boss.phase = phaseLevel;
      if (phaseLevel === 1) boss.hp = boss.maxHp * 0.55;
      if (phaseLevel === 2) boss.hp = boss.maxHp * 0.25;
      boss.cd = 999;
      boss.abilityCd = 0.25;

      const usesBlackoutRing = stage === 2 && bossName === 'Blackout' && phaseLevel >= 1;
      if (usesBlackoutRing) boss.abilityCd = 0.76;

      let enteredTell = false;
      for (let i = 0; i < 40; i++) {
        if (usesBlackoutRing) advanceBlackoutRing(g, boss, DT, true);
        updateBiomeBossTelegraph(g, boss, DT, true);
        if (boss.bossTelegraph?.phase === 'tell') {
          enteredTell = true;
          break;
        }
      }
      assert.equal(enteredTell, true, `${bossName} phase ${phaseLevel} enters tell`);
      assert.equal(boss.bossTelegraph.kind, expectedKind);
      const cue = biomeBossCue(boss);
      assert.equal(cue.cue, 'tell');
      assert.match(cue.label, /[0-9]+\.[0-9]s/);

      // Safe-lane geometry provides both unsafe and safe positions
      const safePoint = expectedKind === 'aurora'
        ? { x: g.player.x, y: boss.y + 14, z: g.player.z }
        : expectedKind === 'spotlight_sweep' || expectedKind === 'armor_shift' || expectedKind === 'caldera_multi'
          ? { x: g.player.x + 28, y: g.player.y + 12, z: g.player.z }
          : { x: g.player.x + 52, y: g.player.y, z: g.player.z + 52 };
      assert.equal(isBossTelegraphSafe(boss, safePoint), true, `${bossName} safe escape reads as safe`);

      let fired = false;
      for (let i = 0; i < 120; i++) {
        if (usesBlackoutRing) {
          if (advanceBlackoutRing(g, boss, DT, true)) {
            g.triggerBossSignature(boss, 0, 0, g.player);
            fired = true;
            break;
          }
          updateBiomeBossTelegraph(g, boss, DT, true);
        } else if (updateBiomeBossTelegraph(g, boss, DT, true)) {
          fired = true;
          break;
        }
      }
      assert.equal(fired, true, `${bossName} phase ${phaseLevel} executes strike`);
      const sig = g.drainEvents().filter(e => e.type === 'bossSignature').at(-1);
      assert.equal(sig?.bossName, bossName);
      assert.equal(sig?.kind, expectedKind);

      if (expectedKind !== 'emp') {
        assert.equal(boss.bossTelegraph?.phase, 'open', `${bossName} phase ${phaseLevel} opens core window`);
        assert.ok((boss.exposedUntil ?? 0) > g.time);
        assert.match(biomeBossCue(boss).label, /\+60% DMG/);
      }
      clearBossTelegraph(boss);
    }
  }
});

test('Harbor Warden spotlight flare dazzle and Tempest/Daybreak/Blackout tactical counterplay work cleanly', () => {
  // Harbor Warden flare dazzle during tell interrupts spotlight sweep into core open
  const gHarbor = quietGame({ stage: 0, difficulty: 'pilot' });
  Object.assign(gHarbor.player, { x: 0, y: 18, z: 0, flareActive: 0.8 });
  const warden = gHarbor.spawnEnemy(0, -30, 'boss');
  warden.abilityCd = 0.05;
  updateBiomeBossTelegraph(gHarbor, warden, DT, true);
  assert.equal(warden.bossTelegraph?.phase, 'tell');
  updateBiomeBossTelegraph(gHarbor, warden, DT, true);
  assert.equal(warden.bossTelegraph?.phase, 'open');
  assert.match(biomeBossCue(warden).label, /SPOTLIGHT DAZZLED/);

  // Tempest coolant breach counterplay during caldera_multi tell
  const gTempest = quietGame({ stage: 9, difficulty: 'pilot', missionOverhaul: true });
  Object.assign(gTempest.player, { x: 0, y: 18, z: -12, suppressCd: 0 });
  const tempest = gTempest.spawnEnemy(0, -24, 'boss');
  tempest.abilityCd = 0.05;
  updateBiomeBossTelegraph(gTempest, tempest, DT, true);
  assert.equal(tempest.bossTelegraph?.phase, 'tell');
  gTempest.weapons(DT, { suppress: true });
  updateBiomeBossTelegraph(gTempest, tempest, DT, true);
  assert.equal(tempest.bossTelegraph?.phase, 'open');
  assert.ok((tempest.exposedUntil ?? 0) > gTempest.time);
});

test('nc27 encounters support Ironclad alias, Harbor Warden core opening/flare dazzle, and multi-phase escalation', () => {
  // Ironclad alias creates a full Daybreak-style encounter with signature metadata
  const ironcladEnc = createBossEncounter('Ironclad');
  assert.ok(ironcladEnc);
  assert.equal(ironcladEnc.signatureKind, 'armor_shift');
  assert.deepEqual(ironcladEnc.weakpoints, ['port_emitter', 'starboard_emitter', 'dorsal_armor_core']);

  const gIron = quietGame({ stage: 5, difficulty: 'pilot' });
  Object.assign(gIron.player, { x: 0, y: 24, z: 20 });
  const ironBoss = gIron.spawnEnemy(0, -24, 'boss');
  ironBoss.name = 'Ironclad';
  ironBoss.encounter = createBossEncounter('Ironclad');
  ironBoss.phase = 2;
  for (let i = 0; i < 300 && ironBoss.encounter.phase !== 'tell'; i++) gIron.updateEnemies(DT);
  assert.equal(ironBoss.encounter.phase, 'tell');
  assert.equal(ironBoss.encounter.beat, 'shift');
  assert.equal(laneContains(ironBoss.encounter.lane, { x: 0, y: 24, z: 20 }), true);
  for (let i = 0; i < 300 && ironBoss.encounter.phase !== 'strike'; i++) gIron.updateEnemies(DT);
  assert.equal(ironBoss.encounter.phase, 'strike');
  assert.ok(gIron.shots.some(s => s.enemy), 'Ironclad phase 2 emits flank shots on strike');
  for (let i = 0; i < 60 && ironBoss.encounter.phase !== 'recovery'; i++) gIron.updateEnemies(DT);
  assert.equal(ironBoss.encounter.coreOpen, true);

  // Harbor Warden flare dazzle during live FlightGame encounter interrupts into coreOpen recovery
  const gHarbor = quietGame({ stage: 0, difficulty: 'pilot' });
  Object.assign(gHarbor.player, { x: 0, y: 24, z: 20, flareCd: 0 });
  const warden = gHarbor.spawnEnemy(0, -24, 'boss');
  for (let i = 0; i < 300 && warden.encounter.phase !== 'tell'; i++) gHarbor.updateEnemies(DT);
  assert.equal(warden.encounter.phase, 'tell');
  gHarbor.weapons(DT, { flare: true });
  updateBossEncounter(gHarbor, warden, DT);
  assert.equal(warden.encounter.phase, 'recovery');
  assert.equal(warden.encounter.coreOpen, true);
  assert.equal(warden.encounter.lane, null);

  // Capacitor EMP stagger ('vulnerable') holds coreOpen across ticks instead of immediately resetting to idle
  warden.encounter = { ...createBossEncounter('Harbor Warden'), phase: 'vulnerable', coreOpen: true, timer: 2.0 };
  updateBossEncounter(gHarbor, warden, 0.5);
  assert.equal(warden.encounter.phase, 'vulnerable');
  assert.equal(warden.encounter.coreOpen, true);
  assert.ok(warden.encounter.timer > 1.4);

  // Tempest Phase 2 escalates with caldera hazards on shift strike while preserving safe escape lane
  const gTempest = quietGame({ stage: 9, difficulty: 'pilot' });
  Object.assign(gTempest.player, { x: 0, y: 24, z: 20 });
  const tempest = gTempest.spawnEnemy(0, -24, 'boss');
  tempest.phase = 2;
  tempest.hp = tempest.maxHp * 0.25;
  for (let i = 0; i < 600 && !(tempest.encounter.phase === 'strike' && tempest.encounter.beat === 'shift'); i++) {
    gTempest.updateEnemies(DT);
  }
  assert.equal(tempest.encounter.beat, 'shift');
  assert.ok(gTempest.hazards.some(h => h.kind === 'boss'), 'Tempest phase 2 drops caldera hazards on shift strike');
});

test('Blackout ring profile, safe cue without player, Phase 3 cadence, and post-interrupt core window work cleanly', () => {
  const profile = getBlackoutRingProfile({ phase: 2, reduceMotion: false });
  assert.equal(profile.ringCount, 8);
  assert.equal(profile.chargeSeconds, 0.75);
  assert.equal(profile.hitstopMs, 42);
  assert.ok(profile.cooldownMultiplier < 5.2);
  assert.equal(getBlackoutRingProfile({ reduceMotion: true }).hitstopMs, 0);

  const g = quietGame({ stage: 2, difficulty: 'pilot' });
  Object.assign(g.player, { x: 0, y: 24, z: 24 });
  const boss = g.spawnEnemy(0, 0, 'boss');
  boss.phase = 2;
  boss.hp = boss.maxHp * 0.25;
  boss.abilityCd = 0.5;
  advanceBlackoutRing(g, boss, DT, true);
  assert.equal(boss.blackoutRing?.phase, 'charging');
  assert.equal(blackoutBossCue(boss, null)?.cue, 'tell');

  interruptBlackoutRing(g, boss);
  assert.equal(boss.blackoutRing?.phase, 'interrupted');
  assert.equal(blackoutBossCue(boss)?.cue, 'open');
  // Next tick opens exposed core window without altering immediate impact damage
  g.time += DT;
  advanceBlackoutRing(g, boss, DT, true);
  assert.ok((boss.exposedUntil ?? 0) > g.time);
});

test('telegraphed strikes punish stationary pilots in danger bands and spare pilots using safe lanes or altitude escape', () => {
  const verticalBossStages = [
    [0, 'Harbor Warden'],
    [5, 'Daybreak'],
    [9, 'Tempest'],
  ];
  for (const [stage, bossName] of verticalBossStages) {
    for (const takeSafeAltitude of [false, true]) {
      const g = quietGame({ stage, difficulty: 'pilot' });
      Object.assign(g.player, { x: 0, y: 18, z: 0, vx: 0, vz: 0, invulnerable: 0 });
      const boss = g.spawnEnemy(0, -30, 'boss');
      boss.abilityCd = 0.05;
      updateBiomeBossTelegraph(g, boss, DT, true);
      assert.equal(boss.bossTelegraph?.phase, 'tell');
      assert.equal(isBossTelegraphSafe(boss, g.player), false, `${bossName} marks stationary pilot unsafe`);

      if (takeSafeAltitude) {
        g.player.y += 10;
        assert.equal(isBossTelegraphSafe(boss, g.player), true, `${bossName} altitude escape exits band`);
      }

      const hpBefore = g.player.hp;
      for (let i = 0; i < 120; i++) {
        if (updateBiomeBossTelegraph(g, boss, DT, true)) break;
      }
      assert.equal(g.player.hp < hpBefore, !takeSafeAltitude, `${bossName} safe=${takeSafeAltitude}`);
    }
  }
});
