import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { MISSIONS, WORLD } from '../src/config.js';
import { getMapLayout } from '../src/map-layouts.js';
import { createWorld } from '../src/world.js';
import {
  MISSION_REGISTRY,
  getMissionDefinition,
  missionEvacueeCount,
  preloadMissionBiomeArt,
  registerBiomeBuilder,
  getRegisteredBiomeBuilder,
} from '../src/missions/registry.js';
import {
  PERF_BUDGETS,
  BOOT_BUDGET,
  PHASE_0_BASELINE,
  getPerfBudget,
} from '../src/perf-budget.js';

function isPointOnLand(x, z, land, margin = 0) {
  return land.some(
    rect =>
      Math.abs(x - rect.x) <= rect.w / 2 + margin &&
      Math.abs(z - rect.z) <= rect.d / 2 + margin
  );
}

test('MISSION_REGISTRY matches all 10 campaign stages with DEC-02 75-survivor grouped shelters', () => {
  assert.equal(MISSION_REGISTRY.length, 10);
  assert.deepEqual(
    MISSION_REGISTRY.map(m => missionEvacueeCount(m)),
    [3, 4, 5, 6, 7, 8, 9, 10, 11, 12]
  );

  const campaignTotal = MISSION_REGISTRY.reduce(
    (sum, mission) => sum + missionEvacueeCount(mission),
    0
  );
  assert.equal(campaignTotal, 75);

  const seenIds = new Set();
  const seenMapKinds = new Set();

  for (let i = 0; i < MISSIONS.length; i++) {
    const legacy = MISSIONS[i];
    const def = MISSION_REGISTRY[i];
    assert.equal(def.index, i);
    assert.equal(def.name, legacy.name);
    assert.equal(def.mapKind, legacy.mapKind);
    assert.equal(def.seed, legacy.seed);
    assert.deepEqual(def.base, legacy.base);
    assert.ok(typeof def.id === 'string' && def.id.length > 0);
    assert.ok(!seenIds.has(def.id), `duplicate mission id: ${def.id}`);
    assert.ok(!seenMapKinds.has(def.mapKind), `duplicate mapKind: ${def.mapKind}`);
    seenIds.add(def.id);
    seenMapKinds.add(def.mapKind);

    if (i <= 2) {
      assert.equal(def.shelterGroups.length, i + 3, `stage ${i} site count`);
    } else {
      assert.ok(
        def.shelterGroups.length >= 5 && def.shelterGroups.length <= 7,
        `stage ${i} shelterGroups.length=${def.shelterGroups.length} must be 5-7`
      );
    }

    assert.equal(
      def.shelterGroups.filter(s => s.platform).length,
      1,
      `stage ${i} must preserve one moving platform shelter`
    );

    for (const shelter of def.shelterGroups) {
      assert.ok(Number.isFinite(shelter.x) && Number.isFinite(shelter.z) && Number.isFinite(shelter.y));
      assert.ok(shelter.x >= WORLD.minX && shelter.x <= WORLD.maxX);
      assert.ok(shelter.z >= WORLD.minZ && shelter.z <= WORLD.maxZ);
      assert.ok(
        Number.isInteger(shelter.evacuees) && shelter.evacuees >= 1 && shelter.evacuees <= 3,
        `stage ${i} shelter evacuees=${shelter.evacuees} must be 1-3`
      );
      assert.ok(typeof shelter.shelterLabel === 'string' && shelter.shelterLabel.trim().length > 0);
    }
  }
});

test('shelterGroups and extractionZones sit on valid map geometry without overlapping base', () => {
  for (const def of MISSION_REGISTRY) {
    const layout = getMapLayout(def.mapKind, def.base);
    assert.ok(def.extractionZones?.home, `${def.id} missing home extractionZone`);
    assert.equal(def.extractionZones.home.x, def.base.x);
    assert.equal(def.extractionZones.home.z, def.base.z);

    if (def.extractionZones.farp) {
      const farp = def.extractionZones.farp;
      assert.ok(
        isPointOnLand(farp.x, farp.z, layout.land),
        `${def.id} FARP (${farp.x}, ${farp.z}) must sit on land`
      );
      assert.ok(
        Math.hypot(farp.x - def.base.x, farp.z - def.base.z) >= 40,
        `${def.id} FARP must be away from home base`
      );
    }

    for (const shelter of def.shelterGroups) {
      if (!shelter.platform) {
        assert.ok(
          isPointOnLand(shelter.x, shelter.z, layout.land),
          `${def.id} static shelter ${shelter.shelterLabel} (${shelter.x}, ${shelter.z}) must sit on land`
        );
      }
    }

    const world = createWorld(new THREE.Scene(), MISSIONS[def.index]);
    try {
      const tallObstacles = world.obstacles.filter(o => o.h > 16.2);
      const clearance = (pt, o) =>
        Math.hypot(Math.max(0, Math.abs(pt.x - o.x) - o.w / 2), Math.max(0, Math.abs(pt.z - o.z) - o.d / 2));

      if (def.extractionZones.farp) {
        const farp = def.extractionZones.farp;
        const blocked = world.obstacles.some(
          o => Math.abs(farp.x - o.x) < o.w / 2 + 6 && Math.abs(farp.z - o.z) < o.d / 2 + 6 && o.h > 2
        );
        assert.equal(blocked, false, `${def.id} FARP must clear world obstacles`);
        for (const tall of tallObstacles) {
          assert.ok(clearance(farp, tall) >= 10.4, `${def.id} FARP must clear tall obstacles >= 10.4m`);
        }
      }

      if (def.extractionZones.forwardVessel) {
        const vessel = def.extractionZones.forwardVessel;
        assert.equal(
          isPointOnLand(vessel.x, vessel.z, layout.land, 2),
          false,
          `${def.id} forwardVessel (${vessel.x}, ${vessel.z}) must sit over water`
        );
        const blocked = world.obstacles.some(
          o => Math.abs(vessel.x - o.x) < o.w / 2 + 6 && Math.abs(vessel.z - o.z) < o.d / 2 + 6 && o.h > 2
        );
        assert.equal(blocked, false, `${def.id} forwardVessel must clear world obstacles`);
      }

      for (const shelter of def.shelterGroups) {
        for (const tall of tallObstacles) {
          assert.ok(
            clearance(shelter, tall) + 1e-4 >= 12.4,
            `${def.id} shelter ${shelter.shelterLabel} must clear tall obstacles >= 12.4m`
          );
        }
      }
    } finally {
      world.dispose();
    }
  }
});

test('all 10 missions define setPiece, tacticalLinks, bossProfile, lightingProfile, audioProfile, and progressionReward', () => {
  const expectedBosses = [
    'Harbor Warden',
    'Crosswind',
    'Blackout',
    'Ridgekeeper',
    'Whiteout',
    'Daybreak',
    'Downpour',
    'Firebrand',
    'Borealis',
    'Tempest',
  ];
  const setPieceIds = new Set();

  for (let i = 0; i < MISSION_REGISTRY.length; i++) {
    const def = MISSION_REGISTRY[i];
    assert.ok(def.setPiece && typeof def.setPiece.id === 'string' && def.setPiece.id.length > 0);
    assert.ok(!setPieceIds.has(def.setPiece.id));
    setPieceIds.add(def.setPiece.id);
    assert.ok(typeof def.setPiece.title === 'string' && def.setPiece.title.length > 0);
    assert.ok(typeof def.setPiece.trigger === 'string' && def.setPiece.trigger.length > 0);
    assert.ok(Array.isArray(def.setPiece.phases) && def.setPiece.phases.length >= 2);

    assert.equal(typeof def.tacticalLinks.radarDisablesSam, 'boolean');
    assert.equal(typeof def.tacticalLinks.capacitorWeakensBossPylons, 'boolean');
    assert.equal(typeof def.tacticalLinks.barricadeBlocksRoute, 'boolean');
    assert.ok(
      def.tacticalLinks.flakCeilingMeters === null ||
        (Number.isFinite(def.tacticalLinks.flakCeilingMeters) && def.tacticalLinks.flakCeilingMeters > 0)
    );

    assert.equal(def.bossProfile.name, expectedBosses[i]);
    assert.equal(def.bossProfile.health, MISSIONS[i].bossHealth);
    assert.ok(Number.isInteger(def.bossProfile.phases) && def.bossProfile.phases >= 2);
    assert.ok(typeof def.bossProfile.signatureKind === 'string' && def.bossProfile.signatureKind.length > 0);
    assert.ok(Array.isArray(def.bossProfile.weakpoints) && def.bossProfile.weakpoints.length >= 1);

    assert.ok(def.lightingProfile && typeof def.lightingProfile.sky === 'string');
    assert.ok(def.audioProfile && typeof def.audioProfile.musicFamily === 'string');
    assert.ok(def.progressionReward && Number.isInteger(def.progressionReward.trackCap));
    assert.equal(def.progressionReward.trackCap, 3);
  }
});

test('getMissionDefinition and missionEvacueeCount handle lookups and edge cases safely', () => {
  assert.equal(getMissionDefinition(0)?.mapKind, 'harbor');
  assert.equal(getMissionDefinition(9)?.id, 'stormbreak-caldera');
  assert.equal(getMissionDefinition('2')?.mapKind, 'islands');
  assert.equal(getMissionDefinition('afterlight')?.index, 2);
  assert.equal(getMissionDefinition('AFTERLIGHT')?.index, 2);
  assert.equal(getMissionDefinition('volcano')?.index, 9);
  assert.equal(getMissionDefinition('Harbor Lights')?.index, 0);

  for (const invalid of [-1, 10, 1.5, NaN, Infinity, -Infinity, null, undefined, '', 'missing', '__proto__', 'constructor', 'toString', {}]) {
    assert.equal(getMissionDefinition(invalid), null, `expected null for ${String(invalid)}`);
  }

  assert.equal(missionEvacueeCount(null), 0);
  assert.equal(missionEvacueeCount({}), 0);
  assert.equal(missionEvacueeCount({ sites: [{}, {}, {}] }), 3);
  assert.equal(missionEvacueeCount({ sites: [{ evacuees: 2 }, { evacuees: 3 }, { evacuees: 0 }, {}] }), 6);
  assert.equal(missionEvacueeCount('harbor'), 3);
});

test('preloadMissionBiomeArt and biome builder registration stay offline-safe in Node', async () => {
  const originalFetch = globalThis.fetch;
  let fetchCalled = false;
  globalThis.fetch = () => {
    fetchCalled = true;
    throw new Error('preloadMissionBiomeArt must never call fetch in Node');
  };
  try {
    assert.equal(getRegisteredBiomeBuilder('__proto__'), null);
    assert.equal(await preloadMissionBiomeArt('missing-biome'), null);
    const customBuilder = () => ({ ok: true });
    registerBiomeBuilder('islands', customBuilder);
    assert.equal(getRegisteredBiomeBuilder('islands'), customBuilder);
    assert.equal(await preloadMissionBiomeArt('islands'), customBuilder);
    assert.equal(await preloadMissionBiomeArt('ISLANDS'), customBuilder);
    assert.equal(fetchCalled, false);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('perf-budget exports RTX 5060 Ti baseline anchored high, medium, and low budgets', () => {
  assert.ok(BOOT_BUDGET.maxInitialJsGzipBytes <= 350 * 1024);
  assert.ok(BOOT_BUDGET.maxHangarBootMs < 1000);
  assert.ok(PHASE_0_BASELINE.bootJsGzipBytes > BOOT_BUDGET.maxInitialJsGzipBytes);

  const high = getPerfBudget('high');
  const medium = getPerfBudget('medium');
  const low = getPerfBudget('low');

  assert.equal(high, PERF_BUDGETS.high);
  assert.equal(medium, PERF_BUDGETS.medium);
  assert.equal(low, PERF_BUDGETS.low);

  assert.equal(high.maxDrawCalls, 220);
  assert.equal(medium.maxDrawCalls, 140);
  assert.equal(low.maxDrawCalls, 85);

  assert.equal(high.maxVramMiB, 160);
  assert.equal(medium.maxVramMiB, 96);
  assert.equal(low.maxVramMiB, 64);

  assert.ok(high.maxBootBundleGzipBytes <= 350 * 1024);
  assert.ok(high.maxHangarBootMs < 1000);
  assert.ok(high.maxFrameTimeP99Ms <= 16.67);
  assert.ok(medium.maxFrameTimeP99Ms <= 16.67);
  assert.ok(low.maxFrameTimeP99Ms <= 16.67);

  assert.equal(getPerfBudget('__proto__'), PERF_BUDGETS.high);
  assert.equal(getPerfBudget('reduced').maxDrawCalls <= medium.maxDrawCalls, true);
});
