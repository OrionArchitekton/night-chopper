import test from 'node:test';
import assert from 'node:assert/strict';
import { FlightGame } from '../src/game.js';
import { MISSIONS } from '../src/config.js';
import { createMapHazards, sampleMapHazard, samplePlatform } from '../src/mission-dynamics.js';

const DT = 1 / 60;
function quietGame(options = {}) {
  const g = new FlightGame(options);
  g.enemies = []; g.spawnClock = Infinity; g.player.invulnerable = Infinity;
  g.start(); g.drainEvents(); return g;
}
function advance(g, seconds, input = {}) {
  const events = [];
  for (let n = 0; n < Math.ceil(seconds / DT); n++) { g.tick(DT, input); events.push(...g.drainEvents()); }
  return events;
}

test('all moving rescues repeat indefinitely and pause freezes vehicles and environmental hazards', () => {
  for (const mission of MISSIONS) {
    const g = quietGame({ stage: mission.index }), rescue = g.rescues.find(r => r.platform);
    if (!rescue) continue;
    advance(g, 4);
    assert.ok(Math.hypot(rescue.vx, rescue.vz) > 0);
    assert.equal(rescue.status, 'waiting');
    g.pause(); const frozen = JSON.stringify(g); advance(g, 5, { moveX: 1 });
    assert.equal(JSON.stringify(g), frozen);
    g.resume(); advance(g, 1); assert.ok(g.time > 4);
    for (const time of [60, 600, 3600]) {
      const p = samplePlatform(rescue.platform, time);
      assert.ok(Object.values(p).every(Number.isFinite));
      const xs = rescue.platform.path.map(p => p.x), zs = rescue.platform.path.map(p => p.z);
      assert.ok(p.x >= Math.min(...xs) && p.x <= Math.max(...xs));
      assert.ok(p.z >= Math.min(...zs) && p.z <= Math.max(...zs));
    }
    assert.equal(rescue.status, 'waiting', 'a moving passenger never expires');
  }
});

test('released helicopter movement matches a train, winches its passenger, and awards one perfect bonus', () => {
  const g = quietGame({ stage: 1 }), rescue = g.rescues.find(r => r.platform);
  Object.assign(g.player, { x: rescue.x, z: rescue.z, vx: 0, vz: 0 });
  advance(g, 1.6); assert.equal(rescue.status, 'waiting');
  const events = advance(g, .4), pickup = events.filter(e => e.type === 'rescue');
  assert.equal(pickup.length, 1); assert.equal(pickup[0].perfect, true);
  assert.equal(pickup[0].platform, 'train'); assert.equal(g.perfectRescues, 1);
  assert.equal(g.missionPerfectRescues, 1); assert.equal(g.score, 950);
  assert.ok(rescue.x > -76, 'the train must actually move during the pickup');
  const score = g.score; advance(g, 3); assert.equal(g.score, score); assert.equal(g.cargo, 1);
});

test('the last moving rescue rejects a swept pass until the boss is defeated, then completes exactly once', () => {
  const g = quietGame({ aircraft: 'airplane' }), rescue = g.rescues.find(r => r.platform);
  for (const other of g.rescues) if (other !== rescue) other.status = 'safe';
  g.totalRescued = 2; g.delivered = 2;
  Object.assign(rescue, { x: 0, z: 0, previousX: -1, previousZ: 0, vx: 6, vz: 0 });
  Object.assign(g.player, { x: 5, z: 9.5, vx: 80, vz: 0 });
  assert.ok(Math.hypot(g.player.x, g.player.z) > g.rescueRadius, 'endpoint alone misses the ring');
  g.updateRescues(DT, { x: -5, z: 9.5 });
  assert.equal(g.state, 'playing'); assert.equal(rescue.status, 'waiting'); assert.equal(rescue.progress, 0);
  assert.equal(g.finalRescueLocked, true);
  const boss = g.spawnEnemy(40, -40, 'boss'); g.hitEnemy(boss, boss.hp); g.drainEvents();
  g.updateRescues(DT, { x: -5, z: 9.5 });
  assert.equal(g.state, 'playing'); assert.equal(g.hotExtractionActive, true); assert.equal(g.cargo, 1);
  Object.assign(g.player, { x: g.mission.base.x, y: 12, z: g.mission.base.z, vx: 0, vz: 0 });
  g.updateRescues(DT);
  assert.equal(g.state, 'complete'); assert.equal(g.rescuedCount, 3); assert.equal(g.cargo, 0);
  const events = g.drainEvents(); assert.equal(events.filter(e => e.type === 'complete').length, 1);
  const score = g.score; g.completeMission(); advance(g, 4); assert.equal(g.score, score);
});

test('cargo warns before damage and can hit only once in each active swing', () => {
  const g = quietGame(), h = g.mapHazards[0]; g.player.invulnerable = 0;
  g.time = h.delay + .1; Object.assign(g.player, sampleMapHazard(h, g.time));
  g.updateMapHazards(); const hp = g.player.hp;
  assert.equal(h.phase, 'warning'); assert.ok(g.drainEvents().some(e => e.type === 'mapWarning'));
  g.applyMapHazardImpacts({ x: g.player.x, z: g.player.z }); assert.equal(g.player.hp, hp);
  g.time = h.delay + h.warningDuration + .2; Object.assign(g.player, sampleMapHazard(h, g.time));
  g.updateMapHazards(); g.applyMapHazardImpacts({ x: g.player.x, z: g.player.z });
  assert.ok(g.player.hp < hp); const damaged = g.player.hp;
  g.player.invulnerable = 0; g.applyMapHazardImpacts({ x: g.player.x, z: g.player.z });
  assert.equal(g.player.hp, damaged);
});

test('late hazard approach gets a monotonic warning countdown through activation', () => {
  const g = quietGame(), h = g.mapHazards[0];
  const end = h.delay + h.warningDuration;
  Object.assign(g.player, { x: 63.5, z: -14 });
  g.time = end - .05; g.updateMapHazards(); const before = g.activeWarning.remaining;
  g.time = end + .05; g.updateMapHazards(); const after = g.activeWarning.remaining;
  assert.ok(before > 1.5); assert.ok(after < before); assert.ok(after > 1.4);
  assert.equal(g.activeWarning.phase, 'warning');
  g.time = end + 1.6; g.updateMapHazards(); assert.equal(g.activeWarning.phase, 'active');
});

test('storms push only after notice, leave rescue/base space protected, and give Rookie more reaction time', () => {
  const g = quietGame({ stage: 2 }), h = g.mapHazards[0]; g.player.invulnerable = 0;
  g.time = h.delay + h.warningDuration + .1;
  const position = sampleMapHazard(h, g.time); Object.assign(g.player, { x: position.x, z: position.z });
  g.updateMapHazards(); assert.deepEqual(g.windAt(g.player), { x: 0, z: 0 });
  g.time += 1.7; g.updateMapHazards(); assert.ok(Math.hypot(...Object.values(g.windAt(g.player))) > 0);
  for (const point of [g.mission.base, g.rescues[0]]) {
    Object.assign(g.player, { x: point.x, z: point.z }); Object.assign(h, { x: point.x, z: point.z });
    assert.deepEqual(g.windAt(g.player), { x: 0, z: 0 });
    const hp = g.player.hp; g.applyMapHazardImpacts(point); assert.equal(g.player.hp, hp);
  }
  const rookie = createMapHazards(MISSIONS[2].mapHazards, 'rookie')[0];
  const ace = createMapHazards(MISSIONS[2].mapHazards, 'ace')[0];
  assert.ok(rookie.warningDuration > ace.warningDuration); assert.ok(rookie.restDuration > ace.restDuration);
});

test('escort shields reduce front hits, allow flanks, break under fire, and recharge', () => {
  const g = quietGame({ stage: 1 });
  const escort = g.spawnEnemy(20, 0, 'shield'), ally = g.spawnEnemy(20, -6, 'drone');
  escort.shieldAngle = 0; const hp = ally.hp;
  g.hitEnemy(ally, 10, { x: 20, z: -30 }); assert.ok(ally.hp < hp && ally.hp > hp - 10);
  const frontHp = ally.hp; g.hitEnemy(ally, 10, { x: 20, z: 30 }); assert.equal(ally.hp, frontHp - 10);
  g.hitEnemy(ally, 100, { x: 20, z: -30 }); assert.equal(escort.shieldActive, false);
  assert.ok(escort.shieldCooldown > 0); assert.ok(g.drainEvents().some(e => e.type === 'shieldBlock'));
  g.updateEnemies(escort.shieldRecharge + .01); assert.equal(escort.shieldActive, true); assert.equal(escort.shieldCharge, 1);
});

test('bombers announce their marked attack before damage and do not repeatedly detonate', () => {
  const g = quietGame({ stage: 1 }); Object.assign(g.player, { x: 30, z: 25, vx: 0, vz: 0, invulnerable: 0 });
  const bomber = g.spawnEnemy(30, -10, 'bomber'); bomber.cd = 0; g.updateEnemies(.01);
  const bomb = g.hazards.find(h => h.kind === 'bomb'); assert.ok(bomb);
  assert.ok(g.drainEvents().some(e => e.type === 'bombWarning')); const hp = g.player.hp;
  g.updateShots(bomb.delay - .01); assert.equal(g.player.hp, hp);
  g.updateShots(.02); assert.ok(g.player.hp < hp); const damaged = g.player.hp;
  g.player.invulnerable = 0; g.updateShots(.1); assert.equal(g.player.hp, damaged);
});

test('chasers lead a moving aircraft and later maps introduce heavier squadrons', () => {
  const g = quietGame({ stage: 1 }); Object.assign(g.player, { x: 50, z: 0, vx: 0, vz: 10 });
  const chaser = g.spawnEnemy(0, 0, 'chaser'); chaser.orbit = 0; g.time = 7; g.updateEnemies(.1);
  assert.ok(chaser.x > 1 && chaser.z > .1, 'the chaser leads forward motion instead of heading only for the current position');
  const first = new FlightGame(), last = new FlightGame({ stage: 2 });
  assert.ok(first.enemies.some(e => e.type === 'chaser'));
  assert.ok(first.enemies.some(e => e.type === 'shield'));
  assert.ok(!first.enemies.some(e => e.type === 'bomber'));
  assert.equal(last.enemies.filter(e => e.type === 'bomber').length, 2);
});
