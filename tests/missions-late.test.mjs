import assert from 'node:assert/strict';
import test from 'node:test';

import { FlightGame } from '../src/game.js';
import {
  LATE_MISSION_SCRIPTS,
  LATE_MISSION_STAGES,
  getLateMissionHudState,
  initLateMissionSlice,
  onLateMissionSubsystemDestroyed,
  updateLateMissionSlice,
} from '../src/missions/missions-late.js';

function createPlayingFlightGame(stage, extra = {}) {
  const game = new FlightGame({
    stage,
    aircraft: 'helicopter',
    missionOverhaul: true,
    hotExtraction: true,
    ...extra,
  });
  game.start();
  initLateMissionSlice(game);
  return game;
}

test('LATE_MISSION_STAGES and initLateMissionSlice gate strictly to stages 5..9', () => {
  assert.deepEqual([...LATE_MISSION_STAGES], [5, 6, 7, 8, 9]);
  for (const stage of LATE_MISSION_STAGES) {
    assert.ok(LATE_MISSION_SCRIPTS[stage], `missing script for stage ${stage}`);
    assert.equal(LATE_MISSION_SCRIPTS[stage].stage, stage);
  }

  for (const earlyStage of [0, 1, 2, 3, 4]) {
    const g = new FlightGame({ stage: earlyStage });
    assert.equal(initLateMissionSlice(g), null);
    assert.equal(updateLateMissionSlice(g, 1), null);
    assert.equal(onLateMissionSubsystemDestroyed(g, { kind: 'capacitor' }), false);
    assert.equal(getLateMissionHudState(g), null);
  }

  assert.equal(initLateMissionSlice(null), null);
  assert.equal(initLateMissionSlice({ stage: 99, mission: { mapKind: 'islands' } }), null);

  // MapKind fallback when stage is omitted.
  const citadelStub = { stage: undefined, mission: { mapKind: 'citadel' }, rescues: [], destructibles: [], enemies: [] };
  const slice = initLateMissionSlice(citadelStub);
  assert.ok(slice?.active);
  assert.equal(slice.stage, 5);
});

test('Stage 6 (Dawn Citadel): Fortress Breach Gate unlocks inner bastion lock and Daybreak armor pylons regenerate after cooldown', () => {
  const game = createPlayingFlightGame(5);
  const slice = game.lateMissionSlice;
  assert.equal(slice.stage, 5);
  assert.equal(slice.phase, 'outer_flak_ring');
  assert.equal(slice.breachGateOpen, false);

  // Seed an explicit inner bastion lock alongside existing locks.
  game.zoneLocks.push({
    siteIndex: slice.innerBastionSiteIndex,
    kind: 'citadel_breach',
    label: 'INNER BASTION SEALED',
  });

  // Destroying barricade opens breach gate, removes bastion lock, awards +200, and flips phase.
  const scoreBefore = game.score;
  const handled = onLateMissionSubsystemDestroyed(game, { id: 901, kind: 'barricade' });
  assert.equal(handled, true);
  assert.equal(slice.breachGateOpen, true);
  assert.equal(slice.breachTriggerKind, 'barricade');
  assert.equal(slice.phase, 'capacitor_breach');
  assert.equal(
    game.zoneLocks.some((l) => l.kind === 'citadel_breach' || l.siteIndex === slice.innerBastionSiteIndex),
    false
  );
  assert.equal(game.capacitorWeakenedBoss, true);
  assert.ok(game.score >= scoreBefore + 200);
  assert.ok(game.drainEvents().some((e) => e.type === 'lateMissionBreach'));

  // Engage Daybreak boss -> terrace_assault phase & armor pylon regeneration after cooldown.
  const boss = game.spawnEnemy(0, -30, 'boss');
  updateLateMissionSlice(game, 0.5);
  assert.equal(slice.phase, 'terrace_assault');
  assert.equal(slice.armorPylonsRestored, 0);

  // Clear any non-boss pylons, then step past weakened regen interval (15s).
  for (const e of game.enemies) {
    if (e.type === 'pylon') e.dead = true;
  }
  const initialCooldown = slice.pylonCooldown;
  updateLateMissionSlice(game, 4);
  assert.ok(slice.pylonCooldown < initialCooldown, 'pylonCooldown must count down when pylons are absent');

  // Step remaining cooldown -> regenerates weakened armor pylon(s).
  updateLateMissionSlice(game, 12);
  assert.equal(slice.armorPylonsRestored, 1);
  const regenerated = game.enemies.filter((e) => !e.dead && e.type === 'pylon' && e.bossId === boss.id);
  assert.ok(regenerated.length >= 1, 'expected regenerated armor pylon around Daybreak');
  assert.ok(regenerated.every((p) => p._capWeakened === true), 'breach gate weakens regenerated armor pylons');
  assert.ok(game.drainEvents().some((e) => e.type === 'lateMissionPylonsRestored'));

  // While pylon remains alive, cooldown resets & does not regenerate extra waves.
  updateLateMissionSlice(game, 20);
  assert.equal(slice.armorPylonsRestored, 1);
});

test('Stage 7 (Rainfall Basin): Surge Flood cycles low -> rising -> crest -> receding and floodgate capacitor permanently clears low-LZ locks', () => {
  const game = createPlayingFlightGame(6);
  const slice = game.lateMissionSlice;
  assert.equal(slice.floodPhase, 'low');
  assert.equal(slice.floodWarningSeconds, 0);

  // Advance past low window (12s) -> rising with siren countdown.
  updateLateMissionSlice(game, 12.2);
  assert.equal(slice.floodPhase, 'rising');
  assert.ok(slice.floodWarningSeconds > 0 && slice.floodWarningSeconds < 8.1);
  assert.ok(slice.floodCrestY > slice.floodBaseY);
  assert.ok(game.drainEvents().some((e) => e.type === 'lateMissionFloodWarning'));

  // Advance through remaining rising phase -> crest submerges stationary low-elevation LZs (y <= 9.5).
  updateLateMissionSlice(game, 8.2);
  assert.equal(slice.floodPhase, 'crest');
  assert.equal(slice.floodCrestY, slice.floodMaxCrestY);
  const floodLocks = game.zoneLocks.filter((l) => l.kind === 'flood_surge');
  assert.ok(floodLocks.length > 0, 'expected low-elevation LZs to receive flood_surge locks');

  // Verify high-elevation LZs (y > 9.5) and floating rescue boat remain unlocked by flood_surge.
  const lockedIndices = new Set(floodLocks.map((l) => l.siteIndex));
  for (const r of game.rescues) {
    if (!r.platform && r.y > slice.floodMaxCrestY) {
      assert.equal(lockedIndices.has(r.index), false, `high LZ ${r.index} (y=${r.y}) must stay above crest`);
    }
    if (r.platform?.type === 'boat') {
      assert.equal(lockedIndices.has(r.index), false, 'floating boat platform must not be submerged');
    }
  }

  // Advance through crest -> receding clears temporary flood_surge locks.
  updateLateMissionSlice(game, 10.2);
  assert.equal(slice.floodPhase, 'receding');
  assert.equal(game.zoneLocks.some((l) => l.kind === 'flood_surge'), false);

  // Trigger a second crest, then destroy floodgate capacitor -> drains immediately & stops future surges.
  updateLateMissionSlice(game, 6.2 + 12.2 + 8.2);
  assert.equal(slice.floodPhase, 'crest');
  assert.ok(game.zoneLocks.some((l) => l.kind === 'flood_surge'));

  const cleared = onLateMissionSubsystemDestroyed(game, { id: 902, kind: 'capacitor' });
  assert.equal(cleared, true);
  assert.equal(slice.floodgateCleared, true);
  assert.equal(slice.floodCrestY, slice.floodBaseY);
  assert.equal(game.zoneLocks.some((l) => l.kind === 'flood_surge'), false);
  assert.ok(game.drainEvents().some((e) => e.type === 'lateMissionFloodCleared'));

  // Subsequent ticks remain permanently low with no surge re-lock.
  updateLateMissionSlice(game, 30);
  assert.equal(slice.floodPhase, 'low');
  assert.equal(game.zoneLocks.some((l) => l.kind === 'flood_surge'), false);
});

test('Stage 8 (Wildfire Reach): Tender escort slows/pauses when distant or suppressed and unlocks shielded refuge on completion', () => {
  const game = createPlayingFlightGame(7);
  const slice = game.lateMissionSlice;
  const tenderSite = game.rescues.find((r) => r.platform?.type === 'convoy');
  assert.ok(tenderSite, 'expected convoy tender in Stage 8');

  // Clear any ambient enemies spawned adjacent to tender start so distance & suppression checks are deterministic.
  for (const e of game.enemies) {
    if (Math.hypot((e.x ?? 0) - tenderSite.x, (e.z ?? 0) - tenderSite.z) < 20) e.dead = true;
  }

  game.zoneLocks.push({
    siteIndex: slice.refugeSiteIndex,
    kind: 'smoke_wall',
    label: 'DENSE SMOKE WALL - ESCORT TENDER',
  });

  // 1. Distant player (>60m) -> tender pauses.
  game.player.x = tenderSite.x - 80;
  game.player.z = tenderSite.z;
  updateLateMissionSlice(game, 2);
  assert.equal(slice.tenderStatus, 'paused');
  assert.equal(slice.tenderProgress, 0);

  // 2. Medium range (34..60m) -> tender slows (0.35x rate).
  game.player.x = tenderSite.x - 45;
  updateLateMissionSlice(game, 2);
  assert.equal(slice.tenderStatus, 'slowed');
  const slowDelta = slice.tenderProgress;
  assert.ok(slowDelta > 0 && slowDelta < 0.05 * 2);

  // 3. Close escort (<=34m) while enemy suppresses tender -> pauses cleanly.
  game.player.x = tenderSite.x - 10;
  const jammer = game.spawnEnemy(tenderSite.x + 5, tenderSite.z, 'jammer');
  updateLateMissionSlice(game, 2);
  assert.equal(slice.tenderSuppressed, true);
  assert.equal(slice.tenderStatus, 'paused');
  assert.equal(slice.tenderProgress, slowDelta);

  // 4. Clear threat and escort closely -> completes tenderProgress -> smokeWallCleared + refuge unlocked.
  jammer.dead = true;
  for (let i = 0; i < 25 && !slice.smokeWallCleared; i++) {
    updateLateMissionSlice(game, 1);
  }
  assert.equal(slice.smokeWallCleared, true);
  assert.equal(slice.shieldedRefugeUnlocked, true);
  assert.equal(slice.tenderProgress, 1);
  assert.equal(slice.tenderStatus, 'arrived');
  assert.equal(
    game.zoneLocks.some((l) => l.kind === 'smoke_wall' || l.siteIndex === slice.refugeSiteIndex),
    false
  );
  assert.ok(game.drainEvents().some((e) => e.type === 'lateMissionSmokeCleared'));
});

test('Stage 9 (Polar Crown): Icebreaker convoy integrity and Borealis EMP cycle telegraph/pulse with shield, flare, and altitude counterplay', () => {
  const game = createPlayingFlightGame(8);
  const slice = game.lateMissionSlice;
  const trainSite = game.rescues.find((r) => r.platform?.type === 'train');
  assert.ok(trainSite, 'expected arctic train in Stage 9');

  // Place player far away and spawn raider near convoy -> integrity drains.
  game.player.x = -80;
  game.player.z = 55;
  const raider = game.spawnEnemy(trainSite.x + 6, trainSite.z, 'chaser');
  updateLateMissionSlice(game, 2);
  assert.ok(slice.convoyIntegrity < 100, 'unguarded raider must damage convoyIntegrity');
  const damagedIntegrity = slice.convoyIntegrity;

  // Player clears raider and escorts near train -> integrity halts drain & repairs slowly.
  raider.dead = true;
  game.player.x = trainSite.x;
  game.player.z = trainSite.z;
  updateLateMissionSlice(game, 2);
  assert.equal(slice.convoyGuarded, true);
  assert.ok(slice.convoyIntegrity > damagedIntegrity);

  // Spawn Borealis boss and run EMP wave 1 (unguarded inside radius -> pulse hit).
  const boss = game.spawnEnemy(0, -30, 'boss');
  game.player.x = 5;
  game.player.z = -25;
  game.player.y = 16;
  game.player.shield = 0;
  game.player.flareActive = 0;

  updateLateMissionSlice(game, 14.1);
  assert.equal(slice.empCycle, 'telegraph');
  assert.ok(game.drainEvents().some((e) => e.type === 'lateMissionEmpTelegraph'));

  const hpBeforePulse = game.player.hp;
  updateLateMissionSlice(game, 3.1);
  assert.equal(slice.empCycle, 'pulse');
  assert.equal(slice.empWavesCount, 1);
  assert.equal(slice.empPulseHit, true);
  assert.ok(game.radarJammed > 0);
  assert.ok(game.player.hp < hpBeforePulse);
  assert.ok(game.drainEvents().some((e) => e.type === 'lateMissionEmpPulse'));

  // Finish pulse -> returns to idle.
  updateLateMissionSlice(game, 1.3);
  assert.equal(slice.empCycle, 'idle');

  // Wave 2 inside radius WITH Shield counterplay -> avoids pulse hit & grants counter credit.
  updateLateMissionSlice(game, 14.1);
  assert.equal(slice.empCycle, 'telegraph');
  game.player.shield = 2.0;
  const hpBeforeShieldPulse = game.player.hp;
  updateLateMissionSlice(game, 3.1);
  assert.equal(slice.empCycle, 'pulse');
  assert.equal(slice.empPulseHit, false);
  assert.equal(game.player.hp, hpBeforeShieldPulse);
  assert.equal(slice.empCounteredCount, 1);
  assert.ok(game.drainEvents().some((e) => e.type === 'lateMissionEmpCountered'));
  updateLateMissionSlice(game, 1.3);

  // Wave 3 inside radius WITH high altitude counterplay (y >= 27) & Flare counterplay.
  updateLateMissionSlice(game, 14.1);
  assert.equal(slice.empCycle, 'telegraph');
  game.player.shield = 0;
  game.player.y = 28.5;
  const hpBeforeAltPulse = game.player.hp;
  updateLateMissionSlice(game, 3.1);
  assert.equal(slice.empPulseHit, false);
  assert.equal(game.player.hp, hpBeforeAltPulse);
  assert.equal(slice.empCounteredCount, 2);

  // Verify flare counterplay & capacitor disruption.
  updateLateMissionSlice(game, 1.3);
  game.player.y = 16;
  updateLateMissionSlice(game, 14.1);
  assert.equal(slice.empCycle, 'telegraph');
  game.player.flareActive = 2.0;
  const hpBeforeFlarePulse = game.player.hp;
  updateLateMissionSlice(game, 3.1);
  assert.equal(slice.empPulseHit, false);
  assert.equal(game.player.hp, hpBeforeFlarePulse);
  assert.equal(slice.empCounteredCount, 3);

  updateLateMissionSlice(game, 1.3);
  updateLateMissionSlice(game, 14.1);
  assert.equal(slice.empCycle, 'telegraph');
  assert.equal(onLateMissionSubsystemDestroyed(game, { id: 909, kind: 'capacitor' }), true);
  assert.equal(slice.empCycle, 'idle');
  assert.ok(slice.empRadius < 42);

  // Verify unguarded convoy depletion emits lateMissionConvoyLost at 0 integrity.
  const depletedGame = createPlayingFlightGame(8);
  const depTrain = depletedGame.rescues.find((r) => r.platform?.type === 'train');
  depletedGame.player.x = -80;
  depletedGame.player.z = 55;
  depletedGame.spawnEnemy(depTrain.x + 5, depTrain.z, 'chaser');
  depletedGame.spawnEnemy(depTrain.x - 5, depTrain.z, 'chaser');
  updateLateMissionSlice(depletedGame, 15);
  assert.equal(depletedGame.lateMissionSlice.convoyIntegrity, 0);
  assert.equal(depletedGame.lateMissionSlice.convoyCompromised, true);
  assert.ok(depletedGame.drainEvents().some((e) => e.type === 'lateMissionConvoyLost'));
  assert.ok(boss);
});

test('Stage 10 (Stormbreak Caldera): 3-phase caldera progression (outer_flak_net -> conduit_vent_run -> tempest_dreadnought) and hot exfil tracking', () => {
  const game = createPlayingFlightGame(9);
  const slice = game.lateMissionSlice;
  assert.equal(slice.calderaPhase, 'outer_flak_net');
  assert.equal(slice.hotExtractionUnlocked, false);

  // Phase 1 -> Phase 2 by clearing outer net radars/flak.
  onLateMissionSubsystemDestroyed(game, { id: 920, kind: 'radar' });
  onLateMissionSubsystemDestroyed(game, { id: 921, kind: 'flak' });
  assert.equal(slice.outerNetCleared, true);
  assert.equal(slice.calderaPhase, 'conduit_vent_run');

  // Phase 2 -> Phase 3 by destroying thermal conduit capacitor (also weakens Tempest pylons).
  onLateMissionSubsystemDestroyed(game, { id: 922, kind: 'capacitor' });
  assert.equal(slice.conduitRunComplete, true);
  assert.equal(slice.calderaPhase, 'tempest_dreadnought');
  assert.equal(game.capacitorWeakenedBoss, true);

  // Engage & defeat Tempest -> hotExtractionUnlocked activates cleanly.
  const tempest = game.spawnEnemy(0, -30, 'boss');
  updateLateMissionSlice(game, 0.2);
  assert.equal(slice.tempestEngaged, true);
  assert.equal(slice.hotExtractionUnlocked, false);

  tempest.dead = true;
  game.bossDefeated = true;
  for (const r of game.rescues) {
    r.status = 'safe';
    r.remainingEvacuees = 0;
  }
  game.hotExtractionActive = true;
  updateLateMissionSlice(game, 0.2);
  assert.equal(slice.tempestDefeated, true);
  assert.equal(slice.hotExtractionActive, true);
  assert.equal(slice.hotExtractionUnlocked, true);
  assert.ok(game.drainEvents().some((e) => e.type === 'lateMissionHotExfilUnlocked'));

  // Victory completion updates hotExtractionCompleted cleanly even after state leaves playing.
  game.state = 'victory';
  updateLateMissionSlice(game, 0.2);
  assert.equal(slice.hotExtractionCompleted, true);
});

test('getLateMissionHudState returns accurate phase, badge, shapeHint, and counters for stages 5..9', () => {
  const expectedShapes = {
    5: 'diamond',
    6: 'triangle',
    7: 'square',
    8: 'diamond',
    9: 'diamond',
  };

  for (const stage of LATE_MISSION_STAGES) {
    const game = createPlayingFlightGame(stage);
    updateLateMissionSlice(game, 0.5);
    const hud = getLateMissionHudState(game);
    assert.ok(hud && hud.active);
    assert.equal(hud.stage, stage);
    assert.equal(hud.shapeHint, expectedShapes[stage]);
    assert.equal(typeof hud.badge, 'string');
    assert.equal(typeof hud.label, 'string');
    assert.equal(typeof hud.detail, 'string');
    assert.ok(hud.counters && typeof hud.counters === 'object');
  }
});
