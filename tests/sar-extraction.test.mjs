import test from 'node:test';
import assert from 'node:assert/strict';
import { MISSIONS, UPGRADES } from '../src/config.js';
import { MISSION_REGISTRY, missionEvacueeCount } from '../src/missions/registry.js';
import { CABIN_DEFAULTS, serializeSarSummary } from '../src/gameplay-state.js';
import { createWingmateRelay } from '../src/wingmate-relay.js';
import { positionRescueLabels } from '../src/rescue-labels.js';
import { FlightView } from '../src/view.js';
import { FlightGame } from '../src/game.js';

const DT = 1 / 60;

function quietGame(options = {}) {
  const g = new FlightGame(options);
  g.enemies = [];
  g.spawnClock = Infinity;
  g.player.invulnerable = Infinity;
  g.start();
  g.drainEvents();
  return g;
}

function advanceRescues(g, seconds, input = {}) {
  for (let i = 0; i < Math.round(seconds / DT); i++) {
    g.updateRescues(DT);
    g.time += DT;
  }
}

test('DEC-02: MISSIONS uses grouped shelters (5-7 in stages 4-10) while preserving 75 total campaign evacuees', () => {
  assert.equal(MISSIONS.length, 10);
  assert.deepEqual(
    MISSIONS.map(m => (m.shelterGroups || m.sites).length),
    [3, 4, 5, 5, 6, 6, 6, 6, 6, 7]
  );
  assert.deepEqual(
    MISSIONS.map(m => missionEvacueeCount(m)),
    [3, 4, 5, 6, 7, 8, 9, 10, 11, 12]
  );
  assert.equal(MISSIONS.reduce((sum, m) => sum + missionEvacueeCount(m), 0), 75);
  assert.ok(UPGRADES.every(u => u.max === 3), 'WP-12 Gate G4 expands upgrades to max=3');

  for (let stage = 0; stage < 10; stage++) {
    const def = MISSION_REGISTRY[stage];
    const g = new FlightGame({ stage });
    assert.equal(g.rescues.length, def.shelterGroups.length);
    if (stage === 2) assert.equal(g.afterlightSlice?.active, true);
    else if ([0, 1, 3, 4].includes(stage)) assert.equal(g.earlySlice?.active, true);
    else assert.equal(g.lateSlice?.active, true);
    assert.equal(g.totalRescues, missionEvacueeCount(def));
    const summary = serializeSarSummary(g.sarState);
    assert.equal(summary.totalEvacuees, g.totalRescues);
    assert.equal(
      summary.availableEvacuees +
        summary.boardingEvacuees +
        summary.onboardEvacuees +
        summary.relayedEvacuees +
        summary.extractedEvacuees,
      summary.totalEvacuees
    );
  }
});

test('DEC-03: FlightGame cabinCapacity defaults to 4 seats and scales to 5-6 via upgrades and heavy_winch', () => {
  assert.equal(new FlightGame({ aircraft: 'helicopter' }).cabinCapacity, CABIN_DEFAULTS.helicopter);
  assert.equal(new FlightGame({ aircraft: 'airplane' }).cabinCapacity, CABIN_DEFAULTS.airplane);
  assert.equal(new FlightGame({ aircraft: 'helicopter' }).cabinCapacity, 4);
  assert.equal(new FlightGame({ aircraft: 'airplane' }).cabinCapacity, 4);
  assert.equal(new FlightGame({ upgrades: { armor: 2 } }).cabinCapacity, 5);
  assert.equal(new FlightGame({ tacticalMod: 'heavy_winch' }).cabinCapacity, 5);
  assert.equal(new FlightGame({ upgrades: { armor: 2 }, tacticalMod: 'heavy_winch' }).cabinCapacity, 6);
  assert.equal(new FlightGame({ upgrades: { armor: 3 }, tacticalMod: 'heavy_winch' }).cabinCapacity, 6);
});

test('Sequential shelter boarding takes ~0.6s/person in Pilot, assists in Rookie, and never overflows partial shelters', () => {
  // Stage 5 Dawn Citadel index 1 has 2 evacuees
  const pilot = quietGame({ stage: 5, difficulty: 'pilot' });
  const shelter2 = pilot.rescues[1];
  assert.equal(shelter2.evacuees, 2);
  Object.assign(pilot.player, {
    x: shelter2.x,
    z: shelter2.z,
    y: pilot.pickupAltitude(shelter2),
    vx: 0,
    vz: 0,
  });

  // 0.6s boards first evacuee only; shelter remains waiting with 1 left
  for (let i = 0; i < 36; i++) {
    pilot.updateRescues(DT);
    pilot.time += DT;
  }
  assert.equal(pilot.cargo, 1);
  assert.equal(pilot.rescuedCount, 1);
  assert.equal(shelter2.remainingEvacuees, 1);
  assert.equal(shelter2.status, 'waiting');

  // Another 0.6s clears the shelter
  for (let i = 0; i < 36; i++) {
    pilot.updateRescues(DT);
    pilot.time += DT;
  }
  assert.equal(pilot.cargo, 2);
  assert.equal(pilot.rescuedCount, 2);
  assert.equal(shelter2.remainingEvacuees, 0);
  assert.equal(shelter2.status, 'aboard');

  // Partial-board capacity guard on Stage 9 shelter with 3 evacuees
  const fullTest = quietGame({ stage: 9, difficulty: 'pilot' });
  const bigShelter = fullTest.rescues.find(r => r.evacuees === 3);
  assert.ok(bigShelter);
  // Pre-fill 3 seats cleanly via boarding 3 evacuees from earlier shelters
  const s0 = fullTest.rescues[0]; // 2 evacuees
  const s1 = fullTest.rescues[1]; // 2 evacuees
  Object.assign(fullTest.player, { x: s0.x, z: s0.z, y: fullTest.pickupAltitude(s0), vx: 0, vz: 0 });
  advanceRescues(fullTest, 1.3);
  Object.assign(fullTest.player, { x: s1.x, z: s1.z, y: fullTest.pickupAltitude(s1), vx: 0, vz: 0 });
  advanceRescues(fullTest, 0.65);
  assert.equal(fullTest.cargo, 3);

  fullTest.drainEvents();
  Object.assign(fullTest.player, {
    x: bigShelter.x,
    z: bigShelter.z,
    y: fullTest.pickupAltitude(bigShelter),
    vx: 0,
    vz: 0,
  });
  advanceRescues(fullTest, 2.0);
  assert.equal(fullTest.cargo, 4, 'must cap cargo strictly at cabinCapacity=4');
  assert.equal(bigShelter.remainingEvacuees, 2, 'must leave 2 evacuees waiting at shelter');
  assert.equal(bigShelter.status, 'waiting');
  assert.ok(fullTest.drainEvents().some(e => e.type === 'cabinFull'), 'must emit cabinFull when capacity reached');

  const summary = serializeSarSummary(fullTest.sarState);
  assert.equal(
    summary.availableEvacuees + summary.boardingEvacuees + summary.onboardEvacuees + summary.relayedEvacuees + summary.extractedEvacuees,
    summary.totalEvacuees
  );
});

test('Rookie mode retains forgiving assist and hoisting cue without overflowing cabin', () => {
  const rookie = quietGame({ stage: 5, difficulty: 'rookie' });
  const shelter2 = rookie.rescues[1];
  assert.equal(shelter2.evacuees, 2);
  Object.assign(rookie.player, {
    x: shelter2.x,
    z: shelter2.z,
    y: rookie.pickupAltitude(shelter2),
    vx: 0,
    vz: 0,
  });
  rookie.updateRescues(0.4);
  assert.equal(shelter2.status, 'waiting');
  assert.ok(shelter2.progress > 0, '0.4s must preserve lifting cue');
  advanceRescues(rookie, 1.5);
  assert.equal(rookie.cargo, 2);
  assert.equal(shelter2.status, 'aboard');
  assert.equal(shelter2.remainingEvacuees, 0);
});

test('True SAR extraction works via Home Base, captured FARP, Forward Vessel, and advances clean chain multiplier', () => {
  const g = quietGame({ stage: 1, aircraft: 'helicopter', difficulty: 'pilot' });
  g.farpState.captured = true;
  const { farp, forwardVessel } = g.extractionZones;
  assert.ok(farp && forwardVessel);

  // Rescue 0 -> offload cleanly at captured FARP (chain 1 -> streak 1 -> 1.5x)
  const r0 = g.rescues[0];
  Object.assign(g.player, { x: r0.x, z: r0.z, y: g.pickupAltitude(r0), vx: 0, vz: 0 });
  advanceRescues(g, 0.7);
  assert.equal(g.cargo, 1);
  Object.assign(g.player, { x: farp.x, z: farp.z, y: 2.5, vx: 0, vz: 0 });
  g.baseProgress = 0.99;
  g.updateRescues(0.1);
  assert.equal(g.cargo, 0);
  assert.equal(g.delivered, 1);
  assert.equal(g.chainMultiplier, 1.5);

  // Rescue 1 (train) -> take hull damage with cargo -> offload resets chainMultiplier to 1.0
  const r1 = g.rescues[1];
  Object.assign(g.player, { x: r1.x, z: r1.z, y: g.pickupAltitude(r1), vx: r1.vx, vz: r1.vz });
  advanceRescues(g, 0.7);
  assert.equal(g.cargo, 1);
  g.player.invulnerable = 0;
  g.damage(10);
  Object.assign(g.player, { x: forwardVessel.x, z: forwardVessel.z, y: 2.5, vx: 0, vz: 0 });
  g.baseProgress = 0.99;
  g.updateRescues(0.1);
  assert.equal(g.cargo, 0);
  assert.equal(g.delivered, 2);
  assert.equal(g.chainMultiplier, 1.0);

  // Default FlightGame enforces hot extraction if final survivor picked up away from base
  const boss = g.spawnEnemy(30, -30, 'boss');
  g.hitEnemy(boss, boss.hp);
  for (const r of [g.rescues[2], g.rescues[3]]) {
    Object.assign(g.player, { x: r.x, z: r.z, y: g.pickupAltitude(r), vx: 0, vz: 0 });
    advanceRescues(g, 0.7);
  }
  assert.equal(g.state, 'playing', 'must enter hot exfil rather than auto-completing with cargo onboard');
  assert.equal(g.hotExtractionActive, true);
  assert.equal(g.cargo, 2);

  // Offload at Home Base completes mission
  Object.assign(g.player, { x: g.mission.base.x, z: g.mission.base.z, y: 2.5, vx: 0, vz: 0 });
  for (let i = 0; i < 160; i++) {
    g.updateRescues(DT);
    g.time += DT;
    if (g.state === 'complete') break;
  }
  assert.equal(g.state, 'complete');
  assert.equal(g.cargo, 0);
  assert.equal(g.delivered, 4);
});

test('Wingmate Relay activates across all 10 stages and transfers onboard evacuees mid-air', () => {
  for (let stage = 0; stage < 10; stage++) {
    for (const aircraft of ['helicopter', 'airplane']) {
      const relay = createWingmateRelay(MISSIONS[stage], 'niko', aircraft);
      assert.ok(relay, `stage ${stage} (${aircraft}) must create a Wingmate Relay`);
      assert.ok(relay.siteIndex >= 0 && relay.siteIndex < MISSIONS[stage].sites.length);
    }
  }

  const g = quietGame({ stage: 3, aircraft: 'airplane' });
  const r0 = g.rescues[0];
  Object.assign(g.player, { x: r0.x, z: r0.z, y: g.pickupAltitude(r0), vx: 30, vz: 0 });
  g.updateRescues(DT);
  assert.equal(g.cargo, 1);

  assert.ok(g.relay);
  g.relay.phase = 'guide';
  g.relay.cooldown = 0;
  g.relay.pose = { x: g.player.x + 2, y: g.player.y, z: g.player.z + 2 };
  g.updateRescues(0.5);
  assert.equal(g.cargo, 0, 'Wingmate Skyhook Relay must offload passenger mid-air');
  assert.equal(g.delivered, 1);
  assert.equal(g.sarState.relayed, 1);
});

test('DEC-04 Tactical Links & Wave 2/3 seams (smartAltitude, hitstopTimer, triggerHitstop)', () => {
  const g = quietGame({ stage: 5 });
  assert.ok(g.tacticalLinks);
  assert.equal(g.smartAltitude, true);
  assert.equal(g.hitstopTimer, 0);

  g.triggerHitstop(0.08);
  assert.equal(g.hitstopTimer, 0.08);

  const reduced = quietGame({ stage: 5, reduceMotion: true });
  reduced.triggerHitstop(0.08);
  assert.equal(reduced.hitstopTimer, 0);

  // Radar dome suppresses SAM locks for 45s
  g.samLock = 0.9;
  g.destructibles = [{ kind: 'radar', x: 10, z: 10, r: 4, hp: 10, maxHp: 10, dead: false }];
  g.detonateDestructible(g.destructibles[0]);
  assert.ok(g.samSuppressedTimer >= 45);
  assert.equal(g.samLock, 0);

  // Capacitor weakens live boss pylons by 35%
  const boss = g.spawnEnemy(40, 40, 'boss');
  boss.hardpoints = [{ id: 'port_emitter', hp: 100, maxHp: 100, dead: false }];
  g.destructibles.push({ kind: 'capacitor', x: -30, y: 18, z: -30, r: 4, hp: 10, maxHp: 10, dead: false });
  g.detonateDestructible(g.destructibles.at(-1));
  assert.equal(g.capacitorWeakenedBoss, true);
  assert.equal(boss.hardpoints[0].hp, 65);

  // Barricade opens route lock
  g.destructibles.push({ kind: 'barricade', x: 30, z: 30, r: 4, hp: 10, maxHp: 10, dead: false });
  g.detonateDestructible(g.destructibles.at(-1));
  assert.equal(g.barricadeCleared, true);

  // Destroying last flak turret clears >24m flak ceiling
  g.enemies = [{ id: 99, type: 'flak', x: 15, z: 15, y: 4, hp: 10, maxHp: 10, dead: false }];
  g.hitEnemy(g.enemies[0], 20);
  assert.equal(g.flakCeilingCleared, true);
});

test('Gate G2 integration: input controller activates smartAltitude, shot-down enemies spiral to terrainHeight, and hardpoints set 42ms hitstop', () => {
  const g = quietGame({ stage: 0, aircraft: 'helicopter' });
  g.player.y = 32;
  g.updateFlight(DT, { fromInputController: true });
  assert.equal(g.smartAltitudeMode, 'cruise');
  assert.ok(g.player.vy < 0, 'fromInputController smartAltitude must assist altitude cleanly');

  const manualY = g.player.y;
  g.updateFlight(DT, { fromInputController: true, vertical: 1 });
  assert.equal(g.smartAltitudeMode, 'manual');
  assert.ok(g.player.y >= manualY, 'manual climb must override smart assist immediately');

  const boss = g.spawnEnemy(30, 30, 'boss');
  assert.ok(boss.signature);
  assert.equal(boss.signature.hitstopMs, 42);
  g.hitEnemy(boss, boss.hardpoints[0].hp * 2, { x: boss.x - 2, rocket: true });
  assert.ok(boss.hardpoints[0].broken);
  assert.ok(Math.abs(g.hitstopTimer - 0.042) < 1e-6);

  const drone = g.spawnEnemy(20, 20, 'drone');
  drone.y = 8;
  g.hitEnemy(drone, drone.hp * 2);
  assert.equal(g.crashPool.activeCount, 1);
  let sawImpact = false;
  for (let i = 0; i < 90; i++) {
    g.tick(DT);
    if (g.drainEvents().some(e => e.type === 'crashImpact')) sawImpact = true;
  }
  assert.ok(sawImpact, 'crash spiral must reach terrainHeight(this.layout) and emit crashImpact');
});

test('grouped shelter view & label synchronization: activeSites matches game.rescues across all 10 stages', () => {
  const prevDoc = globalThis.document;
  try {
    globalThis.document = {
      getElementById: () => null,
      querySelector: () => null,
      querySelectorAll: () => []
    };
    for (let stage = 0; stage < 10; stage++) {
      const g = new FlightGame({ stage });
      const activeSites = g.mission.shelterGroups || g.mission.sites;
      assert.equal(activeSites.length, g.rescues.length, `Stage ${stage + 1} rescues match shelterGroups`);
      const labels = [
        ...activeSites.map((_, idx) => ({
          hidden: true,
          dataset: { label: String(idx), mode: '' },
          classList: { toggle() {} },
          style: { setProperty() {} },
          offsetWidth: 96,
          offsetHeight: 22
        })),
        {
          hidden: true,
          dataset: { label: 'home', mode: '' },
          classList: { toggle() {} },
          style: { setProperty() {} },
          offsetWidth: 96,
          offsetHeight: 22
        }
      ];
      const fakeView = {
        game: g,
        width: 1280,
        height: 720,
        labels,
        rescueModels: activeSites.map((site, i) => ({
          site,
          i,
          vehicle: null,
          person: { position: { x: site.x, y: site.y, z: site.z }, scale: { y: 1 } }
        })),
        project: (x, y, z) => ({ x: 640 + x * 2, y: 360 + z * 2, visible: true })
      };
      assert.doesNotThrow(() => positionRescueLabels(fakeView, null, 0), `Stage ${stage + 1} positionRescueLabels must not throw`);
      // Verify FlightView.prototype.frameMovingPickup is safe even if deckCrewIndex is unset or out-of-range
      fakeView.deckCrewIndex = 99;
      assert.doesNotThrow(() => FlightView.prototype.frameMovingPickup.call(fakeView, g.player, 0, -1));
    }
  } finally {
    globalThis.document = prevDoc;
  }
});
