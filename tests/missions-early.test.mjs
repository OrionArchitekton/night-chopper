import test from 'node:test';
import assert from 'node:assert/strict';
import { MISSION_REGISTRY } from '../src/missions/registry.js';
import { WORLD } from '../src/config.js';
import { FlightGame } from '../src/game.js';
import {
  EARLY_MISSION_STAGES,
  EARLY_MISSION_SCRIPTS,
  initEarlyMissionSlice,
  updateEarlyMissionSlice,
  onEarlyMissionSubsystemDestroyed,
  getEarlyMissionHudState,
} from '../src/missions/missions-early.js';

function createMockGame(stage, overrides = {}) {
  const mission = overrides.mission !== undefined
    ? overrides.mission
    : MISSION_REGISTRY[stage] ?? null;

  const events = [];
  const scoreAdds = [];
  const game = {
    stage,
    mission,
    state: 'playing',
    time: 0,
    score: 0,
    player: { x: 0, y: 12, z: 0, vx: 0, vy: 0, vz: 0 },
    rescues: [],
    rescuedCount: 0,
    enemies: [],
    boss: null,
    bossSpawned: false,
    bossDefeated: false,
    destructibles: [],
    tacticalLinks: mission?.tacticalLinks ? { ...mission.tacticalLinks } : {
      radarDisablesSam: stage === 3,
      capacitorWeakensBossPylons: false,
      barricadeBlocksRoute: stage === 1,
      flakCeilingMeters: stage === 3 ? 24 : null,
      samSuppressSeconds: 45,
      pylonWeakenRatio: 0.35,
    },
    samLock: 0,
    samSuppressedTimer: 0,
    radarSuppressedTimer: 0,
    barricadeCleared: false,
    zoneLocks: [],
    cableRescue: stage === 4 ? { x: -30, y: 20, z: 20 } : null,
    weatherFront: { active: false, windX: 0, windZ: 0, visibility: 1 },
    events,
    scoreAdds,
    emit(type, data) {
      events.push({ type, data });
    },
    _addScore(pts) {
      this.score += pts;
      scoreAdds.push(pts);
    },
    ...overrides,
  };
  return game;
}

function stepGame(game, seconds, stepDt = 0.1) {
  const steps = Math.round(seconds / stepDt);
  for (let i = 0; i < steps; i++) {
    game.time += stepDt;
    if (game.samSuppressedTimer > 0) {
      game.samSuppressedTimer = Math.max(0, game.samSuppressedTimer - stepDt);
    }
    if (game.radarSuppressedTimer > 0) {
      game.radarSuppressedTimer = Math.max(0, game.radarSuppressedTimer - stepDt);
    }
    updateEarlyMissionSlice(game, stepDt);
  }
}

test('EARLY_MISSION_STAGES and EARLY_MISSION_SCRIPTS export exact early stage contracts', () => {
  assert.deepEqual(EARLY_MISSION_STAGES, [0, 1, 3, 4]);
  assert.equal(Object.isFrozen(EARLY_MISSION_STAGES), true);
  assert.equal(Object.isFrozen(EARLY_MISSION_SCRIPTS), true);

  for (const stage of EARLY_MISSION_STAGES) {
    const script = EARLY_MISSION_SCRIPTS[stage];
    const reg = MISSION_REGISTRY[stage];
    assert.ok(script, `missing script for stage ${stage}`);
    assert.equal(script.stage, stage);
    assert.equal(script.id, reg.id);
    assert.equal(script.name, reg.name);
    assert.equal(script.mapKind, reg.mapKind);
    assert.equal(script.setPieceId, reg.setPiece.id);
    assert.deepEqual(script.phases, reg.setPiece.phases);
  }
});

test('initEarlyMissionSlice rejects non-early stages and mismatched mapKind cleanly', () => {
  assert.equal(initEarlyMissionSlice(null), null);
  assert.equal(getEarlyMissionHudState(null), null);

  for (const invalidStage of [2, 5, 6, 7, 8, 9, -1, 99]) {
    const game = createMockGame(invalidStage);
    assert.equal(initEarlyMissionSlice(game), null);
    assert.equal(updateEarlyMissionSlice(game, 0.1), null);
    assert.equal(getEarlyMissionHudState(game), null);
  }

  const mismatched = createMockGame(0, {
    mission: { ...MISSION_REGISTRY[0], mapKind: 'canal' },
  });
  assert.equal(initEarlyMissionSlice(mismatched), null);

  const pausedGame = createMockGame(0, { state: 'paused' });
  const pausedSlice = initEarlyMissionSlice(pausedGame);
  assert.ok(pausedSlice?.active);
  updateEarlyMissionSlice(pausedGame, 2.0);
  assert.equal(pausedSlice.hotLaunchReady, false);
});

test('Stage 1 (Harbor Lights) reaches hot launch under 2.0s, caps prompts at 3, and tracks cutter/boss phases', () => {
  const game = createMockGame(0, {
    rescues: [{ x: 40, z: 30, rescued: false }],
  });
  const slice = initEarlyMissionSlice(game);
  assert.ok(slice);
  assert.equal(slice.active, true);
  assert.equal(slice.stage, 0);
  assert.equal(slice.mapKind, 'harbor');
  assert.ok(slice.hotLaunchWindow > 0 && slice.hotLaunchWindow < 2.0);
  assert.equal(slice.hotLaunchReady, false);
  assert.equal(slice.maxFlightPrompts, 3);
  assert.equal(slice.promptsShown instanceof Set, true);
  assert.equal(slice.bossPhase, 'inactive');
  assert.equal(slice.phase, 'hover_check');

  // Climb/fly briefly: before 1.8s hot launch timer has not yet cleared
  stepGame(game, 1.0, 0.25);
  assert.equal(slice.hotLaunchReady, false);

  // Cross <2.0s hot launch readiness window
  stepGame(game, 1.0, 0.25);
  assert.equal(slice.hotLaunchReady, true);
  assert.equal(slice.phase, 'quay_jammer_clear');

  // Drive every prompt trigger (rescues, combat, cutter exfil) repeatedly
  game.rescues[0].rescued = true;
  game.rescuedCount = 1;
  game.bossSpawned = true;
  game.boss = { hp: 100, maxHp: 100, x: 80, z: 45 };
  stepGame(game, 2.0, 0.25);
  assert.equal(slice.bossPhase, 'phase_1');

  game.boss.hp = 60;
  stepGame(game, 0.5, 0.25);
  assert.equal(slice.bossPhase, 'phase_2');

  game.boss.hp = 25;
  stepGame(game, 0.5, 0.25);
  assert.equal(slice.bossPhase, 'phase_3');

  game.boss.hp = 0;
  game.bossDefeated = true;
  stepGame(game, 0.5, 0.25);
  assert.equal(slice.bossPhase, 'defeated');
  assert.equal(slice.phase, 'cutter_exfil');

  // Simulate further movement near forward cutter and prolonged tick
  game.player.x = 92;
  game.player.z = 54;
  stepGame(game, 10.0, 0.5);

  assert.ok(slice.promptsShown.size >= 1 && slice.promptsShown.size <= 3);
  const promptEvents = game.events.filter((e) => e.type === 'earlyFlightPrompt');
  assert.equal(promptEvents.length, slice.promptsShown.size);
  assert.ok(promptEvents.length <= 3);

  const hud = getEarlyMissionHudState(game);
  assert.equal(hud.stage, 0);
  assert.equal(hud.hotLaunchReady, true);
  assert.equal(hud.maxFlightPrompts, 3);
  assert.equal(hud.promptsCount, slice.promptsShown.size);
  assert.equal(hud.bossPhase, 'defeated');
});

test('Stage 2 (Neon Crossing) drives runaway express train cadence and unlocks +250 route shortcut on barricade or fuel', () => {
  const game = createMockGame(1, {
    zoneLocks: [{ id: 'lock-barricade', kind: 'barricade', cleared: false }],
  });
  const slice = initEarlyMissionSlice(game);
  assert.ok(slice);
  assert.equal(slice.routeShortcutUnlocked, false);
  assert.ok(slice.trainSpeedMult >= 1.0);

  // Advance train hazard window (20s trigger or rescue)
  stepGame(game, 22.0, 0.5);
  assert.ok(slice.trainSpeedMult > 1.0, 'expected runaway train speed multiplier to elevate');
  assert.ok(slice.warningCount >= 1, 'expected periodic runaway train warning emission');
  const warnEvents = game.events.filter((e) => e.type === 'runawayTrainWarning');
  assert.equal(warnEvents.length, slice.warningCount);
  assert.ok(warnEvents.length <= 8, 'warning cadence should not spam every tick');

  // Destroy barricade to unlock shortcut + award +250 once
  const firstHit = onEarlyMissionSubsystemDestroyed(game, { id: 'bar-1', kind: 'barricade' });
  assert.equal(firstHit, true);
  assert.equal(slice.routeShortcutUnlocked, true);
  assert.equal(game.barricadeCleared, true);
  assert.equal(game.score, 250);
  assert.equal(game.zoneLocks[0].cleared, true);
  assert.ok(game.events.some((e) => e.type === 'earlyShortcutUnlocked'));

  // Duplicate trigger is idempotent on score
  const dupHit = onEarlyMissionSubsystemDestroyed(game, { id: 'bar-1', kind: 'barricade' });
  assert.equal(dupHit, false);
  assert.equal(game.score, 250);

  // Fuel destructible also unlocks route shortcut cleanly
  const fuelGame = createMockGame(1);
  const fuelSlice = initEarlyMissionSlice(fuelGame);
  const fuelHit = onEarlyMissionSubsystemDestroyed(fuelGame, { id: 'fuel-1', kind: 'fuel' });
  assert.equal(fuelHit, true);
  assert.equal(fuelSlice.routeShortcutUnlocked, true);
  assert.equal(fuelGame.score, 250);

  const hud = getEarlyMissionHudState(fuelGame);
  assert.equal(hud.stage, 1);
  assert.equal(hud.routeShortcutUnlocked, true);
  assert.ok(typeof hud.trainSpeedMult === 'number');
});

test('Stage 4 (Ember Ridge) enforces 22m radar lock ceiling, clears on descent, and suppresses 45s on radar/capacitor strike', () => {
  const game = createMockGame(3, {
    player: { x: 0, y: 18, z: 0, vx: 0, vy: 0, vz: 0 },
  });
  const slice = initEarlyMissionSlice(game);
  assert.ok(slice);
  assert.equal(slice.ceilingMeters, 22);
  assert.equal(slice.radarLockTimer, 0);
  assert.equal(slice.radarLocked, false);

  // Stay at or below 22m: no lock accumulation
  stepGame(game, 3.0, 0.25);
  game.player.y = 22;
  stepGame(game, 1.0, 0.25);
  assert.equal(slice.radarLockTimer, 0);
  assert.equal(slice.radarLocked, false);
  assert.equal(slice.samEscalated, false);
  assert.equal(game.samLock, 0);

  // Climb above 22m: accumulates to full radar lock + SAM escalation
  game.player.y = 26;
  stepGame(game, 3.0, 0.25);
  assert.ok(slice.radarLockTimer > 0);
  assert.equal(slice.radarLocked, true);
  assert.equal(slice.samEscalated, true);
  assert.ok(game.samLock > 0);
  assert.ok(game.events.some((e) => e.type === 'canyonRadarLock'));

  // Immediate descent <= 22m clears lock on the first step
  game.player.y = 20;
  stepGame(game, 0.1, 0.1);
  assert.equal(slice.radarLockTimer, 0);
  assert.equal(slice.radarLocked, false);
  assert.equal(slice.samEscalated, false);
  assert.equal(game.samLock, 0);

  // Re-acquire lock then destroy radar to verify 45s suppression + instant lock clear
  game.player.y = 28;
  stepGame(game, 3.0, 0.25);
  assert.equal(slice.radarLocked, true);

  const radarHit = onEarlyMissionSubsystemDestroyed(game, { id: 'rad-1', kind: 'radar' });
  assert.equal(radarHit, true);
  assert.equal(slice.radarLockTimer, 0);
  assert.equal(slice.radarLocked, false);
  assert.equal(slice.samEscalated, false);
  assert.equal(game.samLock, 0);
  assert.ok(game.samSuppressedTimer >= 45);
  assert.ok(game.radarSuppressedTimer >= 45);

  const hudSuppressed = getEarlyMissionHudState(game);
  assert.equal(hudSuppressed.radarSuppressed, true);
  assert.ok(hudSuppressed.suppressRemaining > 40);

  // Flying high while suppressed must NOT build radar lock
  game.player.y = 35;
  stepGame(game, 10.0, 0.5);
  assert.equal(slice.radarLockTimer, 0);
  assert.equal(slice.radarLocked, false);

  // After 45s suppression expires, flying > 22m resumes radar lock accumulation
  stepGame(game, 38.0, 0.5);
  assert.equal(getEarlyMissionHudState(game).radarSuppressed, false);
  assert.ok(slice.radarLockTimer > 0);

  // Capacitor destruction also enforces DEC-04 45s suppression
  const capGame = createMockGame(3);
  initEarlyMissionSlice(capGame);
  assert.equal(onEarlyMissionSubsystemDestroyed(capGame, { id: 'cap-1', kind: 'capacitor' }), true);
  assert.ok(capGame.samSuppressedTimer >= 45);
});

test('Stage 5 (Frostline) runs cyclic blizzard whiteout pulses coupled smoothly to bounded gondola pendulum', () => {
  const game = createMockGame(4);
  const slice = initEarlyMissionSlice(game);
  assert.ok(slice);
  assert.equal(slice.pendulumAngle, 0);
  assert.deepEqual(slice.pendulumOffset, { x: 0, z: 0 });
  assert.equal(slice.whiteoutActive, false);
  assert.equal(slice.visibilityScale, 1);

  let sawClear = false;
  let sawWhiteout = false;
  let maxCalmSwing = 0;
  let maxWhiteoutSwing = 0;
  let prevAngle = slice.pendulumAngle;

  const dt = 0.25;
  for (let i = 0; i < 160; i++) {
    stepGame(game, dt, dt);
    assert.ok(Number.isFinite(slice.pendulumAngle));
    assert.ok(Number.isFinite(slice.pendulumOffset.x));
    assert.ok(Number.isFinite(slice.pendulumOffset.z));
    assert.ok(Math.abs(slice.pendulumAngle) <= 0.45, `pendulumAngle out of bounds: ${slice.pendulumAngle}`);

    const offsetMag = Math.hypot(slice.pendulumOffset.x, slice.pendulumOffset.z);
    assert.ok(offsetMag <= 2.5, `pendulumOffset out of bounds: ${offsetMag}`);
    assert.ok(Math.abs(slice.pendulumAngle - prevAngle) < 0.25, 'pendulum step must stay smooth');
    prevAngle = slice.pendulumAngle;

    if (game.cableRescue) {
      const worldX = game.cableRescue.x + slice.pendulumOffset.x;
      const worldZ = game.cableRescue.z + slice.pendulumOffset.z;
      assert.ok(worldX >= WORLD.minX && worldX <= WORLD.maxX);
      assert.ok(worldZ >= WORLD.minZ && worldZ <= WORLD.maxZ);
    }

    if (slice.whiteoutActive) {
      sawWhiteout = true;
      assert.ok(slice.visibilityScale < 1 && slice.visibilityScale >= 0.3);
      assert.ok(slice.windForce > 0);
      maxWhiteoutSwing = Math.max(maxWhiteoutSwing, Math.abs(slice.pendulumAngle));
    } else {
      sawClear = true;
      assert.equal(slice.visibilityScale, 1);
      maxCalmSwing = Math.max(maxCalmSwing, Math.abs(slice.pendulumAngle));
    }
  }

  assert.equal(sawClear, true, 'expected clear periods in blizzard cycle');
  assert.equal(sawWhiteout, true, 'expected active whiteout pulse in blizzard cycle');
  assert.ok(maxWhiteoutSwing > maxCalmSwing, 'expected whiteout gusts to drive stronger gondola swing');
  assert.ok(game.events.some((e) => e.type === 'frostlineWhiteout'));

  const hud = getEarlyMissionHudState(game);
  assert.equal(hud.stage, 4);
  assert.equal(typeof hud.pendulumAngle, 'number');
  assert.equal(typeof hud.whiteoutActive, 'boolean');
  assert.equal(typeof hud.visibilityScale, 'number');
  assert.equal(typeof hud.windForce, 'number');
});

test('Real FlightGame instances across early stages (0, 1, 3, 4) interoperate cleanly', () => {
  for (const stage of EARLY_MISSION_STAGES) {
    const g = new FlightGame({ stage });
    g.enemies = [];
    g.spawnClock = Infinity;
    g.player.invulnerable = Infinity;
    g.start();
    g.drainEvents();

    const slice = initEarlyMissionSlice(g);
    assert.ok(slice?.active, `expected active early slice for FlightGame stage ${stage}`);
    g.tick(0.1, {});
    updateEarlyMissionSlice(g, 0.1);
    const hud = getEarlyMissionHudState(g);
    assert.equal(hud?.stage, stage);
    assert.equal(hud?.mapKind, MISSION_REGISTRY[stage].mapKind);
  }

  for (const nonEarly of [2, 5]) {
    const g = new FlightGame({ stage: nonEarly });
    g.start();
    assert.equal(initEarlyMissionSlice(g), null);
  }
});
