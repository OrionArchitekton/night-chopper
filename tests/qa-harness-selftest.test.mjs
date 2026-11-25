import test from 'node:test';
import assert from 'node:assert/strict';
import { FlightGame } from '../src/game.js';
import {
  buildUpgradesForStage,
  evaluateTickAltitudeEnvelope,
  countActiveCrises,
  evaluateSortiePass,
  runSortieAutopilot,
} from './lib/production-autopilot.mjs';
import { validateAcceptanceMatrix } from '../dev/validate-acceptance-matrix.mjs';

test('QA harness: buildUpgradesForStage caps tracks at Rank 3 deterministically', () => {
  const s0 = buildUpgradesForStage(0);
  assert.deepEqual(s0, { armor: 0, guns: 0, rotor: 0, rockets: 0 });
  const s9 = buildUpgradesForStage(9);
  assert.equal(s9.armor, 3);
  assert.equal(s9.guns, 2);
  assert.equal(s9.rockets, 2);
  assert.equal(s9.rotor, 2);
});

test('QA harness: evaluateTickAltitudeEnvelope detects clean corridor vs Stage 9 Borealis EMP trap (canary)', () => {
  const cleanGame = new FlightGame({ stage: 0, missionOverhaul: false });
  cleanGame.start();
  const cleanEnv = evaluateTickAltitudeEnvelope(cleanGame);
  assert.equal(cleanEnv.mandateTrapConflict, false);
  assert.ok(cleanEnv.maxSafeSpanMeters >= 10, 'Harbor start should have wide safe altitude span');

  // Negative canary: Stage 9 Borealis Phase 2 EMP telegraph (>27m) + Borealis freeze (>23m) + Flak (>24m)
  const trapGame = new FlightGame({ stage: 8, difficulty: 'pilot', missionOverhaul: true });
  trapGame.start();
  const borealis = trapGame.spawnEnemy(0, -24, 'boss');
  borealis.phase = 1;
  trapGame.player.x = 0;
  trapGame.player.z = -12;
  trapGame.player.y = 20;
  trapGame.lateMissionSlice.empCycle = 'telegraph';
  trapGame.lateMissionSlice.empOrigin = { x: 0, z: -24 };
  trapGame.lateMissionSlice.empSafeCeilingY = 27;

  const trapEnv = evaluateTickAltitudeEnvelope(trapGame);
  assert.equal(trapEnv.mandateTrapConflict, true, 'Must catch contradictory Borealis EMP climb trap');
  assert.match(trapEnv.conflictDetail, /borealis_emp_safe_ceiling/);
});

test('QA harness: countActiveCrises and evaluateSortiePass fail closed on production invariant breaches', () => {
  const game = new FlightGame({ stage: 1, missionOverhaul: true, urgentRescues: true });
  game.start();
  game.radioChoice = { options: [{}, {}], expiresAt: 30, resolved: false };
  game.escortDefense.active = true;
  const crises = countActiveCrises(game);
  assert.ok(crises.length >= 2, 'Should detect simultaneous crisis stacking');

  const failingRecord = {
    state: 'complete',
    missionOverhaul: true,
    sliceActive: true,
    bossName: 'Harbor Warden',
    bossKills: 1,
    bossDefeated: true,
    bossEngagedSeconds: 5.0,
    bossTelegraphObserved: false,
    rescues: 3,
    delivered: 3,
    cargo: 0,
    total: 3,
    invariants: {
      frame1SlingTriggered: true,
      minSafeAltitudeCorridorMeters: 12,
      altitudeTrapConflicts: 0,
      maxConcurrentCrises: 3,
      toastOverwriteCollisions: 2,
      nanDetected: false,
    },
  };
  const verdict = evaluateSortiePass(failingRecord, { enforceProductionInvariants: true });
  assert.equal(verdict.pass, false);
  assert.ok(verdict.failureReasons.some((r) => r.startsWith('GAME-02:')));
  assert.ok(verdict.failureReasons.some((r) => r.startsWith('GAME-06:')));
  assert.ok(verdict.failureReasons.some((r) => r.startsWith('GAME-15:')));

  const legacyVerdict = evaluateSortiePass(
    { ...failingRecord, missionOverhaul: false },
    { enforceProductionInvariants: false }
  );
  assert.equal(legacyVerdict.pass, true, 'Legacy mode evaluates completion invariants only');
});

test('QA harness: runSortieAutopilot completes Stage 1 Harbor Lights under missionOverhaul=true', () => {
  const game = new FlightGame({
    stage: 0,
    aircraft: 'helicopter',
    difficulty: 'rookie',
    missionOverhaul: true,
    urgentRescues: true,
    hotExtraction: true,
  });
  const res = runSortieAutopilot(game, { maxSeconds: 180 });
  assert.equal(res.completed, true, 'Production autopilot must complete Stage 1 cleanly');
  assert.equal(res.rescues, res.total);
  assert.equal(res.delivered, res.total);
  assert.equal(res.cargo, 0);
  assert.equal(res.bossDefeated, true);
  assert.equal(res.invariants.nanDetected, false);
});

test('QA harness: ACCEPTANCE-MATRIX.md covers all 124 findings with zero banned Unicode long dashes', () => {
  const res = validateAcceptanceMatrix();
  assert.equal(res.pass, true, `Acceptance matrix validation failed: ${(res.failures || []).join('; ')}`);
  assert.equal(res.foundFindingCount, 124);
  assert.equal(res.expectedFindingCount, 124);
  assert.equal(res.failures.length, 0);
});
