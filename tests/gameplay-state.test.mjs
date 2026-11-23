import test from 'node:test';
import assert from 'node:assert/strict';
import { getMissionDefinition } from '../src/missions/registry.js';
import {
  CABIN_DEFAULTS,
  createSarMissionState,
  stepShelterBoarding,
  offloadAtExtractionZone,
  stepSkyhookRelay,
  serializeSarSummary,
} from '../src/gameplay-state.js';

function assertInvariant(sarState, label = '') {
  const summary = serializeSarSummary(sarState);
  const waitingRemaining = sarState.shelters.reduce((sum, s) => sum + s.remainingEvacuees, 0);
  assert.equal(
    summary.availableEvacuees + summary.boardingEvacuees,
    waitingRemaining,
    `${label}: available + boarding must equal waitingRemaining`
  );
  assert.equal(
    summary.availableEvacuees +
      summary.boardingEvacuees +
      summary.onboardEvacuees +
      summary.relayedEvacuees +
      summary.extractedEvacuees,
    summary.totalEvacuees,
    `${label}: conservation invariant failed`
  );
  assert.ok(summary.onboardEvacuees >= 0 && summary.onboardEvacuees <= summary.cabinCapacity, `${label}: cabin overflow`);
  return summary;
}

test('CABIN_DEFAULTS and createSarMissionState honor base, upgraded, and explicit capacities', () => {
  assert.deepEqual(CABIN_DEFAULTS, { helicopter: 4, airplane: 4, maxUpgraded: 6 });

  const caldera = getMissionDefinition('volcano');
  const heliBase = createSarMissionState(caldera, { aircraft: 'helicopter' });
  assert.equal(heliBase.cabinCapacity, 4);
  assert.equal(heliBase.totalEvacuees, 12);
  assert.equal(heliBase.shelters.length, 7);
  assert.equal(heliBase.chainMultiplier, 1.0);
  assert.equal(heliBase.cleanChainStreak, 0);
  assert.equal(heliBase.onboard, 0);
  assert.equal(heliBase.relayed, 0);
  assert.equal(heliBase.extracted, 0);
  assert.equal(heliBase.bonusPoints, 0);
  assert.ok(Array.isArray(heliBase.events));
  assertInvariant(heliBase, 'initial caldera');

  const upgraded = createSarMissionState(caldera, {
    aircraft: 'airplane',
    upgrades: { armor: 2 },
    tacticalMod: 'heavy_winch',
  });
  assert.equal(upgraded.cabinCapacity, 6);

  const explicit = createSarMissionState(caldera, { cabinCapacity: 3 });
  assert.equal(explicit.cabinCapacity, 3);

  const clamped = createSarMissionState(caldera, { cabinCapacity: 99 });
  assert.equal(clamped.cabinCapacity, 6);
});

test('stepShelterBoarding enforces sequential 0.6s boarding and partial boarding at cabin cap without overflow', () => {
  const mission = {
    id: 'test-grouped',
    shelterGroups: [
      { x: 10, z: 10, y: 8, evacuees: 3, shelterLabel: 'Alpha Shelter' },
      { x: -10, z: -10, y: 8, evacuees: 3, shelterLabel: 'Beta Shelter' },
    ],
  };
  const sar = createSarMissionState(mission, { aircraft: 'helicopter' });
  const alpha = sar.shelters[0];
  const beta = sar.shelters[1];

  // Halfway through 1st survivor at 0.3s
  const mid = stepShelterBoarding(sar, alpha, 0.3);
  assert.equal(mid.boardedNow, 0);
  assert.equal(mid.shelterCleared, false);
  assert.equal(mid.cabinFullNow, false);
  assert.ok(Math.abs(mid.progress - 0.5) < 1e-6);
  const midSummary = assertInvariant(sar, 'mid-boarding');
  assert.equal(midSummary.boardingEvacuees, 1);
  assert.equal(midSummary.availableEvacuees, 5);

  // Complete 1st survivor at +0.3s
  const first = stepShelterBoarding(sar, alpha, 0.3);
  assert.equal(first.boardedNow, 1);
  assert.equal(first.shelterCleared, false);
  assert.equal(first.cabinFullNow, false);
  assert.equal(sar.onboard, 1);
  assert.equal(alpha.remainingEvacuees, 2);
  assertInvariant(sar, 'first boarded');

  // Speed bonus 2x completes remaining 2 survivors in 0.6s
  const rest = stepShelterBoarding(sar, alpha, 0.6, { speedBonus: 2 });
  assert.equal(rest.boardedNow, 2);
  assert.equal(rest.shelterCleared, true);
  assert.equal(rest.cabinFullNow, false);
  assert.equal(sar.onboard, 3);
  assert.equal(alpha.remainingEvacuees, 0);
  assertInvariant(sar, 'alpha cleared');

  // Now onboard = 3 (1 free seat left out of 4); Beta has 3 waiting
  // Must board 1, leave 2 waiting on Beta, and report cabinFullNow: true
  const partial = stepShelterBoarding(sar, beta, 2.0);
  assert.equal(partial.boardedNow, 1);
  assert.equal(partial.shelterCleared, false);
  assert.equal(partial.cabinFullNow, true);
  assert.equal(sar.onboard, 4);
  assert.equal(beta.remainingEvacuees, 2);
  assertInvariant(sar, 'partial cap');

  // Attempting to board more while full must do nothing and not overflow
  const blocked = stepShelterBoarding(sar, beta, 0.6);
  assert.equal(blocked.boardedNow, 0);
  assert.equal(blocked.shelterCleared, false);
  assert.equal(blocked.cabinFullNow, true);
  assert.equal(sar.onboard, 4);
  assert.equal(beta.remainingEvacuees, 2);
  assertInvariant(sar, 'blocked at cap');

  // Instant mode also respects remaining free seats
  const off = offloadAtExtractionZone(sar, 'home', { clean: true });
  assert.equal(off.offloaded, 4);
  assert.equal(sar.onboard, 0);
  const instantFinish = stepShelterBoarding(sar, beta, 0, { instant: true });
  assert.equal(instantFinish.boardedNow, 2);
  assert.equal(instantFinish.shelterCleared, true);
  assert.equal(instantFinish.cabinFullNow, false);
  assertInvariant(sar, 'instant finish');
});

test('offloadAtExtractionZone tracks clean chain multipliers 1.0->1.5->2.0->3.0->4.0 and resets on dirty drop', () => {
  const mission = {
    shelterGroups: Array.from({ length: 6 }, (_, i) => ({
      x: i * 10,
      z: 0,
      y: 8,
      evacuees: 1,
      shelterLabel: `S${i + 1}`,
    })),
  };
  const sar = createSarMissionState(mission);
  assert.equal(sar.chainMultiplier, 1.0);

  const expectedMultipliers = [1.5, 2.0, 3.0, 4.0, 4.0];
  for (let i = 0; i < 5; i++) {
    stepShelterBoarding(sar, sar.shelters[i], 0.6);
    const res = offloadAtExtractionZone(sar, i % 2 === 0 ? 'home' : 'farp', { clean: true });
    assert.equal(res.offloaded, 1);
    assert.equal(res.chainMultiplier, expectedMultipliers[i]);
    assert.ok(res.bonusPoints > 0);
    assertInvariant(sar, `clean offload ${i + 1}`);
  }

  // Dirty offload resets streak & multiplier to 1.0
  stepShelterBoarding(sar, sar.shelters[5], 0.6);
  const dirty = offloadAtExtractionZone(sar, 'home', { clean: false });
  assert.equal(dirty.offloaded, 1);
  assert.equal(dirty.chainMultiplier, 1.0);
  assert.equal(sar.cleanChainStreak, 0);
  assert.equal(sar.chainMultiplier, 1.0);
  assertInvariant(sar, 'dirty offload');

  // Empty offload awards 0
  const empty = offloadAtExtractionZone(sar, 'home', { clean: true });
  assert.equal(empty.offloaded, 0);
  assert.equal(empty.bonusPoints, 0);
});

test('stepSkyhookRelay transfers up to maxTransfer onboard evacuees to relayed and frees seats', () => {
  const mission = {
    shelterGroups: [
      { x: 0, z: 0, y: 8, evacuees: 3, shelterLabel: 'Pier' },
      { x: 20, z: 0, y: 8, evacuees: 3, shelterLabel: 'Depot' },
    ],
  };
  const sar = createSarMissionState(mission, { aircraft: 'airplane' });
  const relayState = { phase: 'guide', cooldown: 0 };

  stepShelterBoarding(sar, sar.shelters[0], 0, { instant: true });
  assert.equal(sar.onboard, 3);

  const r1 = stepSkyhookRelay(sar, relayState, 0.25, { maxTransfer: 2 });
  assert.equal(r1.relayedNow, 2);
  assert.ok(r1.bonusPoints > 0);
  assert.equal(sar.onboard, 1);
  assert.equal(sar.relayed, 2);
  assertInvariant(sar, 'after first relay');

  // Now 3 seats are free again, so all 3 from Depot can board!
  const b2 = stepShelterBoarding(sar, sar.shelters[1], 0, { instant: true });
  assert.equal(b2.boardedNow, 3);
  assert.equal(b2.cabinFullNow, true);
  assert.equal(sar.onboard, 4);
  assertInvariant(sar, 'board after relay freed seats');

  // Relay 2 more, then offload remaining 2
  const r2 = stepSkyhookRelay(sar, relayState, 0.25, { maxTransfer: 2 });
  assert.equal(r2.relayedNow, 2);
  const ex = offloadAtExtractionZone(sar, 'forwardVessel', { clean: true });
  assert.equal(ex.offloaded, 2);
  const finalSummary = assertInvariant(sar, 'final relay+extract');
  assert.equal(finalSummary.availableEvacuees, 0);
  assert.equal(finalSummary.boardingEvacuees, 0);
  assert.equal(finalSummary.onboardEvacuees, 0);
  assert.equal(finalSummary.relayedEvacuees, 4);
  assert.equal(finalSummary.extractedEvacuees, 2);
  assert.equal(finalSummary.relayedEvacuees + finalSummary.extractedEvacuees, 6);
});

test('full 12-evacuee Stage 10 cycle preserves accounting invariant across every tick', () => {
  const caldera = getMissionDefinition(9);
  const sar = createSarMissionState(caldera, { aircraft: 'helicopter' });
  const relayState = { phase: 'mark' };

  for (const shelter of sar.shelters) {
    while (shelter.remainingEvacuees > 0) {
      const res = stepShelterBoarding(sar, shelter, 0.15);
      assertInvariant(sar, `boarding ${shelter.label}`);
      if (res.cabinFullNow) {
        if (sar.onboard > 2) {
          stepSkyhookRelay(sar, relayState, 0.2, { maxTransfer: 1 });
          assertInvariant(sar, 'mid-sortie relay');
        }
        offloadAtExtractionZone(sar, 'farp', { clean: true });
        assertInvariant(sar, 'farp offload');
      }
    }
  }
  if (sar.onboard > 0) {
    offloadAtExtractionZone(sar, 'home', { clean: true });
  }
  const done = assertInvariant(sar, 'caldera complete');
  assert.equal(done.totalEvacuees, 12);
  assert.equal(done.availableEvacuees, 0);
  assert.equal(done.boardingEvacuees, 0);
  assert.equal(done.onboardEvacuees, 0);
  assert.equal(done.relayedEvacuees + done.extractedEvacuees, 12);
});

test('60Hz frame-stepping, relay cooldowns, and invalid deltas behave deterministically', () => {
  const sar = createSarMissionState(
    {
      id: 'precision-test',
      shelterGroups: [{ x: 0, z: 0, y: 8, evacuees: 2, shelterLabel: 'Roof A' }],
    },
    { upgrades: { armor: 3 } }
  );
  assert.equal(sar.cabinCapacity, 6);

  const site = sar.shelters[0];
  let boarded = 0;
  for (let frame = 0; frame < 36; frame++) {
    const res = stepShelterBoarding(sar, site, 1 / 60);
    boarded += res.boardedNow;
    assertInvariant(sar, `60Hz frame ${frame}`);
  }
  assert.equal(boarded, 1, '36 frames at 60Hz (0.6s) must complete exactly 1 boarding without float drift');
  assert.equal(site.remainingEvacuees, 1);

  // Invalid deltas are strict no-ops
  const noOp = stepShelterBoarding(sar, site, -0.5);
  assert.equal(noOp.boardedNow, 0);
  assert.equal(site.remainingEvacuees, 1);

  // Relay cooldown, partial transfer, and done phase handling
  const relay = { phase: 'mark', cooldown: 0 };
  const r1 = stepSkyhookRelay(sar, relay, 0.25, { maxTransfer: 2, cooldownSeconds: 1.0 });
  assert.equal(r1.relayedNow, 1);
  assert.equal(relay.totalRelayed, 1);

  stepShelterBoarding(sar, site, 0, { instant: true });
  const cooling = stepSkyhookRelay(sar, relay, 0.4, { maxTransfer: 2 });
  assert.equal(cooling.relayedNow, 0);

  const cooled = stepSkyhookRelay(sar, relay, 0.7, { maxTransfer: 2 });
  assert.equal(cooled.relayedNow, 1);

  relay.phase = 'done';
  assert.equal(stepSkyhookRelay(sar, relay, 0.5).relayedNow, 0);

  const emptySar = createSarMissionState(null);
  assert.equal(emptySar.totalEvacuees, 0);
  assertInvariant(emptySar, 'empty state');
});
