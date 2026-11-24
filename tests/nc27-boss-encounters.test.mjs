import test from 'node:test';
import assert from 'node:assert/strict';
import { FlightGame } from '../src/game.js';

const DT = 1 / 60;
const aircraftTypes = ['helicopter', 'airplane'];

function isolate(stage, aircraft) {
  const g = new FlightGame({ stage, aircraft, difficulty: 'rookie' });
  g.enemies = [];
  g.spawnClock = Infinity;
  g.mapHazards = [];
  g.start();
  g.drainEvents();
  return g;
}

function encounter(stage, aircraft) {
  const g = isolate(stage, aircraft);
  Object.assign(g.player, { x: 0, y: 24, z: 20, invulnerable: 0 });
  g.spawnEnemy(0, -24, 'boss');
  return g;
}

function waitForPhase(g, phase) {
  for (let frame = 0; frame < 900 && g.boss.encounter?.phase !== phase; frame++) {
    g.updateEnemies(DT);
  }
  assert.equal(g.boss.encounter?.phase, phase);
}

for (const aircraft of aircraftTypes) {
  for (const [stage, name] of [[0, 'Harbor Warden'], [5, 'Daybreak'], [9, 'Tempest']]) {
    test(`${aircraft} must defeat ${name} and fly the final pickup to finish`, () => {
      const g = isolate(stage, aircraft);
      // Stage the final fixed rooftop. Boss inbound, spawn, damage, pickup and
      // completion then go through their normal game paths.
      const final = g.rescues.find(r => !r.platform && (r.evacuees ?? 1) === 1);
      for (const r of g.rescues) if (r !== final) r.status = 'safe';
      g.delivered = g.totalRescued = g.totalRescues - 1;
      Object.assign(g.player, { x: final.x, z: final.z, y: g.pickupAltitude(final) });
      for (let i = 0; i < 190; i++) g.updateRescues(DT);
      const boss = g.boss;
      assert.equal(boss.name, name);
      assert.equal(g.target, boss);
      assert.equal(final.status, 'waiting');
      assert.equal(final.progress, 0);
      // Put the craft in a clear firing lane and use its stock gun/rocket,
      // aim cone and collision detection to deliver the last point of damage.
      boss.hp = 1;
      Object.assign(g.player, { x: boss.x, y: boss.y, z: boss.z + 12, angle: 0 });
      g.weapons(DT, { firing: true, aimX: boss.x, aimY: boss.y, aimZ: boss.z, aimId: boss.id });
      for (let i = 0; i < 15; i++) g.updateShots(DT);
      assert.equal(g.bossDefeated, true);
      assert.equal(g.finalRescueLocked, false);
      assert.equal(g.state, 'playing');
      assert.equal(g.target, final);
      g.hitEnemy(boss, 1); // A late collision on the dead boss is harmless.
      Object.assign(g.player, { x: final.x, z: final.z, y: g.pickupAltitude(final), vx: 0, vz: 0, vy: 0 });
      for (let i = 0; i < 160; i++) g.tick(DT);
      assert.equal(g.hotExtractionActive, true);
      Object.assign(g.player, { x: g.mission.base.x, z: g.mission.base.z, y: 12, vx: 0, vz: 0, vy: 0 });
      for (let i = 0; i < 160 && g.state === 'playing'; i++) g.tick(DT);
      assert.equal(g.state, stage === 9 ? 'victory' : 'complete');
      assert.equal(g.delivered, g.totalRescues);
      const events = g.drainEvents().map(e => e.type);
      assert.deepEqual(events.filter(e => ['bossIncoming','bossSpawn','bossDown','rescue','hotExfil','complete'].includes(e)),
        ['bossIncoming','bossSpawn','bossDown','rescue','hotExfil','complete']);
    });
  }
}

for (const aircraft of aircraftTypes) {
  test(`${aircraft} can clear the Warden lane with altitude controls or take one warned hit`, () => {
    for (const escape of [false, true]) {
      const g = encounter(0, aircraft);
      g.setObstacles([]);
      Object.assign(g.player, { z: 64, y: 20 });
      Object.assign(g.boss, { x: 0, z: 18 });
      const startHp = g.player.hp;
      g.tick(DT);
      waitForPhase(g, 'tell');
      const cue = g.boss.encounter;
      const lane = { ...cue.lane };
      const tellFrames = Math.ceil(cue.remaining / DT);
      assert.ok(tellFrames >= 150, 'Rookie gets at least 2.5 seconds to read the first tell');
      const vertical = escape ? (lane.escape === 'up' ? 1 : -1) : 0;
      for (let i = 0; i < tellFrames - 1; i++) {
        g.tick(DT, { vertical, moveZ: aircraft === 'airplane' ? 1 : 0 });
        assert.equal(g.player.hp, startHp);
        assert.deepEqual(g.boss.encounter.lane, lane, 'the marker must stay where it was announced');
      }
      for (let i = 0; i < 40; i++) g.tick(DT, { vertical, moveZ: aircraft === 'airplane' ? 1 : 0 });
      const hits = g.drainEvents().filter(e => e.type === 'hit');
      assert.equal(hits.length, escape ? 0 : 1);
      if (escape) assert.ok(Math.abs(g.player.y - lane.y) > lane.halfHeight);
    }
  });
}

test('Rookie can take a lateral Warden escape at constant altitude', () => {
  const g = encounter(0, 'helicopter');
  waitForPhase(g, 'tell');
  const lane = g.boss.encounter.lane;
  const initialY = g.player.y;
  for (let i = 0; i < 240; i++) g.tick(DT, { moveX: 1 });
  assert.equal(g.player.hp, g.player.maxHp);
  assert.equal(g.player.y, initialY);
  assert.ok(Math.abs(g.player.x - lane.x) > lane.halfWidth);
});

test('pause holds the committed lane and the warning clock until explicit resume', () => {
  const g = encounter(0, 'helicopter');
  waitForPhase(g, 'tell');
  g.pause();
  const paused = structuredClone(g.boss.encounter);
  for (let i = 0; i < 300; i++) g.tick(DT, { vertical: 1 });
  assert.deepEqual(g.boss.encounter, paused);
  g.resume();
  g.tick(DT);
  assert.ok(g.boss.encounter.remaining < paused.remaining);
  assert.deepEqual(g.boss.encounter.lane, paused.lane);
});

test('an overdue update cannot introduce and resolve a new attack at once', () => {
  const g = encounter(0, 'helicopter');
  g.updateEnemies(10);
  assert.equal(g.boss.encounter.phase, 'tell');
  assert.ok(g.boss.encounter.remaining > 2);
  assert.equal(g.player.hp, g.player.maxHp);
});

test('shield and replacement protection consume an incoming pulse without deferred damage', () => {
  for (const protection of ['shield','invulnerable']) {
    const g = encounter(0, 'helicopter');
    waitForPhase(g, 'tell');
    g.player[protection] = 5;
    waitForPhase(g, 'strike');
    g.player[protection] = 0;
    for (let i = 0; i < 40; i++) g.updateEnemies(DT);
    assert.equal(g.player.hp, g.player.maxHp);
    assert.equal(g.drainEvents().filter(e => e.type === 'hit').length, 0);
  }
});

test('Daybreak climbs, yields a short damage opening, then starts the other height shift', () => {
  const g = encounter(5, 'helicopter');
  const boss = g.boss;
  const startY = boss.y;
  waitForPhase(g, 'tell');
  assert.equal(boss.encounter.beat, 'shift');
  assert.equal(boss.encounter.lane.escape, 'down');
  const hp = boss.hp;
  g.hitEnemy(boss, 10);
  assert.equal(boss.hp, hp - 10);
  waitForPhase(g, 'strike');
  assert.ok(boss.y > startY + 8);
  waitForPhase(g, 'recovery');
  assert.equal(boss.encounter.coreOpen, true);
  assert.ok(boss.encounter.remaining > 1 && boss.encounter.remaining < 3);
  g.hitEnemy(boss, 10);
  assert.equal(boss.hp, hp - 27);
  const stationary = [boss.x, boss.z];
  for (let i = 0; i < 60; i++) g.updateEnemies(DT);
  assert.deepEqual([boss.x, boss.z], stationary);
  waitForPhase(g, 'tell');
  assert.equal(boss.encounter.coreOpen, false);
  assert.equal(boss.encounter.lane.escape, 'up');
});

test('Tempest chains two independently warned lanes before the recovery opening', () => {
  const g = encounter(9, 'helicopter');
  waitForPhase(g, 'tell');
  const cue = g.boss.encounter;
  assert.equal(cue.beat, 'sweep');
  assert.equal(cue.lane.escape, 'up');
  // Cross above the first lane, then descend out of the second with vertical input.
  for (let i = 0; i < 240 && cue.phase === 'tell'; i++) g.tick(DT, { vertical: g.player.y < 32 ? 1 : 0 });
  assert.equal(cue.phase, 'strike');
  waitForPhase(g, 'idle');
  assert.equal(cue.coreOpen, false);
  waitForPhase(g, 'tell');
  assert.equal(cue.beat, 'shift');
  assert.equal(cue.lane.escape, 'down');
  assert.ok(cue.remaining > 2);
  for (let i = 0; i < 240 && cue.phase === 'tell'; i++) g.tick(DT, { vertical: g.player.y > 22 ? -1 : 0 });
  assert.equal(cue.phase, 'strike');
  waitForPhase(g, 'recovery');
  assert.equal(cue.coreOpen, true);
  assert.equal(g.player.hp, g.player.maxHp);
  assert.deepEqual(g.drainEvents().filter(e => e.type === 'bossTell').map(e => e.beat), ['sweep', 'shift']);
});
