import test from 'node:test';
import assert from 'node:assert/strict';
import { FlightGame } from '../src/game.js';
import { MISSIONS, DIFFICULTIES, WORLD } from '../src/config.js';
import { hasBiomeBossSignature, getBossSignatureConfig } from '../src/boss-signatures.js';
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
  g.enemies = []; g.mapHazards = []; g.spawnClock = Infinity;
  g.player.invulnerable = Infinity; g.start(); g.drainEvents();
  return g;
}
function place(g, point) {
  Object.assign(g.player, { x: point.x, z: point.z, vx: 0, vz: 0, windX: 0, windZ: 0 });
}
function leaveFinal(g) {
  const final = g.rescues.at(-1);
  for (const r of g.rescues) {
    Object.assign(r, {
      status: r === final ? 'waiting' : 'safe',
      progress: 0,
      evacuees: r === final ? 1 : r.evacuees,
      remainingEvacuees: r === final ? 1 : 0,
    });
  }
  g.delivered = g.totalRescues - 1;
  g.cargo = 0;
  g.totalRescued = g.delivered;
  g.syncSarState?.();
  return final;
}
function advance(g, seconds) {
  const events = [];
  for (let i = 0; i < Math.ceil(seconds / DT); i++) { g.tick(DT); events.push(...g.drainEvents()); }
  return events;
}

test('every map locks its final rescue in both aircraft, then unlocks and completes once after boss defeat', () => {
  for (const mission of MISSIONS) for (const aircraft of ['helicopter', 'airplane']) {
    assert.equal(mission.boss, true);
    const g = quietGame({ stage: mission.index, aircraft }), final = leaveFinal(g);
    place(g, final); final.progress = .9;
    assert.equal(g.finalRescueLocked, true);
    assert.equal(g.isRescueLocked(final), true);
    assert.equal(g.target, final, 'the final survivor remains marked during inbound');
    assert.equal(g.hoverTarget, undefined);
    g.updateFlight(DT, {}); g.updateRescues(DT);
    assert.ok(!g.player.winchAssist);
    assert.equal(final.status, 'waiting'); assert.equal(final.progress, 0);
    assert.equal(g.totalRescued, g.totalRescues - 1);
    assert.ok(!g.drainEvents().some(e => e.type === 'rescue' || e.type === 'complete'));
    const spawn = g.bossSpawnPosition(); assert.ok(spawn);
    const boss = g.spawnEnemy(spawn.x, spawn.z, 'boss');
    assert.equal(g.target, boss);
    g.hitEnemy(boss, boss.hp);
    const down = g.drainEvents().find(e => e.type === 'bossDown');
    assert.equal(down.unlocked, true); assert.equal(down.bossName, mission.bossName);
    assert.equal(g.finalRescueLocked, false); assert.equal(g.target, final);
    place(g, final); g.updateRescues(1.9);
    if (g.state === 'playing' && g.hotExtractionActive) {
      g.player.y = 18;
      for (let t = 0; t < 1.2 && g.state === 'playing'; t += DT) {
        place(g, g.mission.base); g.updateRescues(DT);
      }
    }
    assert.equal(g.state, mission.index === MISSIONS.length - 1 ? 'victory' : 'complete');
    assert.equal(g.delivered, g.totalRescues); assert.equal(g.cargo, 0);
    assert.equal(g.drainEvents().filter(e => e.type === 'complete').length, 1);
    const score = g.score; g.completeMission(); g.updateRescues(2);
    assert.equal(g.score, score); assert.equal(g.drainEvents().length, 0);
  }
});

test('same-tick overlapping and swept pickups cannot collect the newly locked final survivor', () => {
  for (const aircraft of ['helicopter', 'airplane']) {
    const g = quietGame({ aircraft });
    for (const r of g.rescues) Object.assign(r, { x: 0, z: 0, previousX: 0, previousZ: 0, vx: 0, vz: 0, platform: undefined, progress: .999 });
    place(g, aircraft === 'airplane' ? { x: 5, z: 9.5 } : { x: 0, z: 0 });
    g.updateRescues(DT, aircraft === 'airplane' ? { x: -5, z: 9.5 } : null);
    assert.equal(g.rescuedCount, g.totalRescues - 1);
    assert.equal(g.finalRescueLocked, true); assert.equal(g.state, 'playing');
    const waiting = g.rescues.filter(r => r.status === 'waiting');
    assert.equal(waiting.length, 1); assert.equal(waiting[0].progress, 0);
    const events = g.drainEvents();
    assert.equal(events.filter(e => e.type === 'rescue').length, g.totalRescues - 1);
    assert.equal(events.filter(e => e.type === 'bossIncoming').length, 1);
    assert.ok(!events.some(e => e.type === 'complete'));
  }
  const g = quietGame();
  g.rescues[2].status = 'safe'; g.totalRescued = 1; g.delivered = 1;
  for (const r of g.rescues.slice(0, 2)) Object.assign(r, { x: 0, z: 0, vx: 0, vz: 0, platform: undefined });
  g.rescues[0].progress = .4; g.rescues[1].progress = .999; place(g, { x: 0, z: 0 });
  g.updateRescues(.05);
  assert.equal(g.rescues[0].status, 'waiting');
  assert.equal(g.rescues[0].progress, 0, 'a target processed earlier in the loop must lose partial winch progress when it becomes final');
});

test('completion has an independent boss guard and early boss defeat does not announce a nonexistent final unlock', () => {
  const g = quietGame();
  for (const r of g.rescues) r.status = 'aboard';
  g.cargo = g.totalRescues; g.totalRescued = g.totalRescues;
  g.completeMission();
  assert.equal(g.state, 'playing'); assert.equal(g.score, 0); assert.equal(g.delivered, 0);
  const boss = g.spawnEnemy(20, -30, 'boss'); g.hitEnemy(boss, boss.hp);
  assert.equal(g.drainEvents().find(e => e.type === 'bossDown').unlocked, false);
  g.completeMission(); assert.equal(g.state, 'complete');
  const early = quietGame({ stage: 2 });
  const earlyBoss = early.spawnEnemy(20, -30, 'boss'); early.hitEnemy(earlyBoss, earlyBoss.hp);
  assert.equal(early.drainEvents().find(e => e.type === 'bossDown').unlocked, false);
  assert.equal(early.finalRescueLocked, false);
});

test('inbound warning freezes on pause, survives replacement aircraft, and the next map resets the encounter', () => {
  for (const aircraft of ['helicopter', 'airplane']) {
    const g = quietGame({ aircraft, lives: 3 }), final = leaveFinal(g);
    g.updateRescues(DT);
    const inbound = g.drainEvents().filter(e => e.type === 'bossIncoming');
    assert.equal(inbound.length, 1); assert.equal(inbound[0].remaining, 3);
    assert.equal(g.boss, undefined);
    g.pause(); const paused = JSON.stringify(g); advance(g, 5);
    assert.equal(JSON.stringify(g), paused);
    g.resume(); advance(g, .4);
    const warning = g.bossWarning;
    g.player.invulnerable = 0; g.damage(10000);
    assert.equal(g.bossWarning, warning); assert.equal(g.bossSpawned, true);
    assert.equal(g.bossDefeated, false); assert.equal(final.status, 'waiting');
    g.drainEvents();
    const events = advance(g, 3.2);
    assert.equal(events.filter(e => e.type === 'bossSpawn').length, 1);
    assert.equal(events.filter(e => e.type === 'bossIncoming').length, 0);
    assert.equal(g.enemies.filter(e => e.type === 'boss').length, 1);
    const boss = g.boss; g.hitEnemy(boss, 10); const hp = boss.hp;
    g.player.invulnerable = 0; g.damage(10000);
    assert.equal(g.boss, boss); assert.equal(boss.hp, hp); assert.equal(g.finalRescueLocked, true);
    g.hitEnemy(boss, boss.hp); place(g, final); g.updateRescues(1.9);
    if (g.state === 'playing' && g.hotExtractionActive) {
      g.player.y = 18;
      for (let t = 0; t < 1.2 && g.state === 'playing'; t += DT) {
        place(g, g.mission.base); g.updateRescues(DT);
      }
    }
    assert.equal(g.state, 'complete');
    const next = g.nextMission('armor');
    assert.equal(next.aircraft, aircraft); assert.equal(next.bossDefeated, false);
    assert.equal(next.bossSpawned, false); assert.equal(next.bossWarning, 0);
    assert.equal(next.finalRescueLocked, false); assert.equal(next.boss, undefined);
  }
});

test('required bosses spawn outside towers and away from the player, then slide along tall collisions', () => {
  const g = quietGame(); leaveFinal(g); place(g, { x: 0, z: 0 });
  const ring = Array.from({ length: 16 }, (_, i) => {
    const angle = Math.PI / 4 + i * Math.PI / 8;
    return { x: Math.sin(angle) * 52, z: -Math.cos(angle) * 52, w: 8, d: 8, h: 30 };
  });
  g.setObstacles(ring); g.updateRescues(3.1);
  assert.ok(g.boss, 'cleared base/rescue space must provide a fallback after nearby candidates are blocked');
  assert.ok(Math.hypot(g.boss.x - g.player.x, g.boss.z - g.player.z) >= 28);
  assert.equal(g.isBlocked(g.boss.x, g.boss.z, 6), false);
  const sliding = quietGame(); place(sliding, { x: 100, z: 0 });
  sliding.setObstacles([{ x: 16, z: 0, w: 10, d: 60, h: 30 }]);
  const boss = sliding.spawnEnemy(0, 0, 'boss');
  for (let frame = 0; frame < 480; frame++) {
    sliding.updateEnemies(DT);
    assert.equal(sliding.isBlocked(boss.x, boss.z, 6), false);
    assert.ok(boss.x >= WORLD.minX + 8 && boss.x <= WORLD.maxX - 8);
    assert.ok(boss.z >= WORLD.minZ + 8 && boss.z <= WORLD.maxZ - 8);
  }
  assert.ok(boss.x > 0 && boss.x <= 5.01, 'the gunship approaches the tower without entering it');
});

test('boss health follows each map and difficulty; stock gunships keep their volley sizes and area strikes', () => {
  assert.deepEqual(MISSIONS.map(m => m.bossHealth), [320, 400, 480, 560, 640, 720, 800, 880, 960, 1040]);
  for (const mission of MISSIONS) for (const difficulty of Object.keys(DIFFICULTIES)) {
    const g = quietGame({ stage: mission.index, difficulty }); place(g, { x: 0, z: 0 });
    const boss = g.spawnEnemy(0, -42, 'boss');
    assert.equal(boss.name, mission.bossName);
    assert.equal(boss.maxHp, mission.bossHealth * g.rules.enemyHealth);
    // The three authored encounters have their own telegraphed attack tests.
    if (['Harbor Warden', 'Daybreak', 'Tempest'].includes(boss.name)) continue;
    boss.cd = 0; g.updateEnemies(DT);
    assert.equal(g.shots.filter(s => s.enemy).length, mission.index === 0 ? 3 : 5);
    assert.equal(g.hazards.length, 0);
    g.shots = []; boss.hp = boss.maxHp * .4; boss.cd = 0;
    g.updateEnemies(DT);
    assert.equal(g.shots.filter(s => s.enemy).length, mission.index === 0 ? 3 : mission.index === 1 ? 5 : 7);
    assert.equal(g.hazards.filter(h => h.kind === 'boss').length, mission.index >= 2 ? 1 : 0);
    assert.ok(g.hazards.every(h => h.age === 0 && h.delay >= 1.7));
  }
});

test('ten-map patrol growth adds separated aircraft without multiplying bomber pressure', () => {
  assert.deepEqual(MISSIONS.map(m => m.enemies), [4, 5, 6, 7, 8, 9, 10, 11, 12, 13]);
  for (const mission of MISSIONS) {
    const g = new FlightGame({ stage: mission.index });
    assert.equal(g.enemies.length, mission.enemies);
    assert.ok(g.enemies.filter(e => e.type === 'bomber').length <= 2);
    if (mission.index >= 2) {
      g.random = () => .65;
      assert.notEqual(g.reinforcementType(), 'bomber', 'reinforcements cannot add a third bomber');
    }
    for (let i = 0; i < g.enemies.length; i++) for (let j = i + 1; j < g.enemies.length; j++) {
      assert.ok(Math.hypot(g.enemies[i].x - g.enemies[j].x, g.enemies[i].z - g.enemies[j].z) >= 6);
    }
  }
});

test('all ten stage bosses carry interactive signature configs, hardpoints, 42ms hitstop, and 1.35s crash spirals', () => {
  const pool = createCrashSpiralPool(16);
  for (const mission of MISSIONS) {
    assert.equal(hasBiomeBossSignature(mission.bossName), true, `${mission.bossName} has signature`);
    const g = quietGame({ stage: mission.index, difficulty: 'pilot' });
    const boss = g.spawnEnemy(0, -40, 'boss');
    const cfg = getBossSignatureConfig(boss);
    assert.ok(cfg, `signature config present for ${mission.bossName}`);
    assert.equal(cfg.name, mission.bossName);
    assert.deepEqual(cfg.phaseThresholds, [0.6, 0.3]);
    assert.ok(cfg.weakpoints.includes('port_emitter') && cfg.weakpoints.includes('starboard_emitter'));
    assert.equal(cfg.hitstopMs, 42);
    assert.equal(getBossSignatureConfig(boss, { reduceMotion: true }).hitstopMs, 0);

    // Hardpoint break event pairs with 42ms hitstop (0ms when reduceMotion is active)
    const portHp = boss.hardpoints[0].hp;
    g.hitEnemy(boss, portHp * 2, { x: boss.x - 10, y: boss.y, z: boss.z, rocket: true });
    assert.equal(boss.hardpoints[0].broken, true);
    assert.ok(g.drainEvents().some(e => e.type === 'hardpointBreak'));
    assert.equal(getHitstopDurationMs({ reduceMotion: false, event: 'bossHardpoint' }), 42);
    assert.equal(getHitstopDurationMs({ reduceMotion: true, event: 'bossHardpoint' }), 0);

    // Defeat boss and validate 1.35s crash spiral teardown
    g.hitEnemy(boss, boss.hp);
    assert.equal(boss.dead, true);
    const wreck = spawnEnemyCrashSpiral(pool, boss, { x: 1, z: -1 });
    assert.ok(wreck && wreck.active);
    const impacts = stepCrashSpirals(pool, 1.35, () => 1.0);
    assert.equal(impacts.length, 1);
    assert.equal(impacts[0].waterImpact, false);
    assert.equal(wreck.active, false);
  }
  disposeCrashSpiralPool(pool);
  assert.equal(pool.activeCount, 0);
});
