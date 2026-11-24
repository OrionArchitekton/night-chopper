import test from 'node:test';
import assert from 'node:assert/strict';
import { FlightGame } from '../src/game.js';
import { sampleMapHazard } from '../src/mission-dynamics.js';

function mission(aircraft = 'helicopter', difficulty = 'rookie') {
  const g = new FlightGame({stage:7, aircraft, difficulty});
  g.start();
  return g;
}

function sample(g, time) {
  g.time = time;
  g.updateMovingRescues();
  g.updateMapHazards();
}

function takePassenger(g, site, start = 6.6) {
  for (let i = 0; site.status === 'waiting' && i < 115; i++) {
    sample(g, start + i / 60);
    Object.assign(g.player, {x:site.x, z:site.z, y:g.pickupAltitude(site), vx:site.vx, vz:site.vz, vy:0});
    g.updateRescues(1 / 60);
  }
  assert.equal(site.status, 'aboard');
  assert.ok(g.drainEvents().some(e => e.type === 'rescue' && e.siteIndex === site.index));
}

function nearFire(g, h, time) {
  const pose = sampleMapHazard(h, time);
  Object.assign(g.player, {x:pose.x + 3, z:pose.z, y:18, invulnerable:0});
  sample(g, time);
}

for (const aircraft of ['helicopter', 'airplane']) {
  test(aircraft + ' pickup and next road pass suppress one full eastern burst on each difficulty', () => {
    for (const difficulty of ['rookie','pilot','ace']) {
      const g = mission(aircraft, difficulty), [west,east] = g.mapHazards, tender = g.rescues.find(r => r.platform?.type === 'convoy');
      takePassenger(g, tender);
      nearFire(g, west, 8.55);
      sample(g, 10.42);
      assert.equal(east.tenderCrossing.phase, 'armed');
      assert.ok(!tender.sprayTarget && !tender.steamTarget);
      sample(g, 10.45);
      assert.equal(east.tenderCrossing.phase, 'spray');
      assert.deepEqual(tender.sprayTarget, {x:east.x, z:east.z});
      assert.ok(!tender.steamTarget);
      nearFire(g, west, 10.8);
      const westHP = g.player.hp;
      assert.ok(Math.hypot(g.wind.x, g.wind.z) > 0);
      g.applyMapHazardImpacts();
      assert.ok(g.player.hp < westHP, 'western heat still damages on this pass');
      const end = east.delay + east.warningDuration + east.activeDuration;
      const hp = g.player.hp;
      for (const t of [east.delay, end - east.activeDuration + .01, end - .01]) {
        nearFire(g, east, t);
        assert.equal(east.phase, 'idle');
        assert.equal(east.tenderCrossing.phase, 'open');
        assert.deepEqual(tender.steamTarget, {x:east.x, z:east.z});
        assert.ok(!tender.sprayTarget);
        assert.equal(g.activeWarning, null);
        assert.deepEqual(g.wind, {x:0,z:0});
        g.applyMapHazardImpacts();
        assert.equal(g.player.hp, hp);
      }
      sample(g, end + .01);
      assert.equal(east.tenderCrossing.phase, 'spent');
      assert.ok(!tender.sprayTarget && !tender.steamTarget);
      const next = end + east.restDuration;
      nearFire(g, east, next + .001);
      assert.equal(g.activeWarning.phase, 'warning');
      assert.match(g.activeWarning.text, / · EAST FIRE RETURNS/);
      assert.ok(g.activeWarning.remaining > east.warningDuration - .002);
      nearFire(g, east, next + east.warningDuration - .001);
      assert.deepEqual(g.wind, {x:0,z:0});
      nearFire(g, east, next + east.warningDuration + .01);
      assert.equal(g.activeWarning.phase, 'active');
      assert.ok(Math.hypot(g.wind.x, g.wind.z) > 0);
      const earlierDamage = g.damageTaken;
      g.applyMapHazardImpacts();
      assert.ok(g.damageTaken > earlierDamage);
      const events = g.drainEvents();
      assert.equal(events.filter(e => e.type === 'mapActive' && e.id === east.id).length, 1);
      assert.equal(events.filter(e => e.type === 'tenderCrossing' && e.phase === 'open').length, 1);
    }
  });

  test(aircraft + ' missed tender, overflight, and a different rescue leave eastern heat intact', () => {
    const g = mission(aircraft), [,east] = g.mapHazards, tender = g.rescues.find(r => r.platform?.type === 'convoy');
    takePassenger(g, g.rescues[0], 1);
    for (let i = 0; i < 45; i++) {
      sample(g, 9.9 + i / 60);
      Object.assign(g.player, {x:tender.x, z:tender.z, y:aircraft === 'airplane' ? 45 : g.pickupAltitude(tender),
        vx:tender.vx, vz:tender.vz, vy:0});
      g.updateRescues(1 / 60);
    }
    assert.equal(tender.status, 'waiting');
    assert.equal(east.tenderCrossing, undefined);
    nearFire(g, east, 15.1);
    nearFire(g, east, 20);
    assert.ok(Math.hypot(g.wind.x, g.wind.z) > 0);
    assert.ok(!tender.steamTarget && !tender.sprayTarget);
  });
}

test('pickup just beyond the northbound mark waits for the southbound pass; a retry starts cold', () => {
  const g = mission('airplane'), [,east] = g.mapHazards, tender = g.rescues.find(r => r.platform?.type === 'convoy');
  takePassenger(g, tender, 10.6);
  sample(g, 10.7);
  nearFire(g, east, 15.1);
  nearFire(g, east, 20);
  assert.equal(east.tenderCrossing.phase, 'armed');
  assert.equal(east.phase, 'active');
  sample(g, 34.77);
  assert.ok(!tender.sprayTarget);
  sample(g, 34.80);
  assert.equal(east.tenderCrossing.cycle, 1);
  assert.ok(tender.sprayTarget);
  nearFire(g, east, 41);
  assert.equal(east.phase, 'idle');
  assert.ok(tender.steamTarget);
  const retry = mission('airplane');
  sample(retry, 10.42);
  sample(retry, 10.45);
  nearFire(retry, retry.mapHazards[1], 20);
  assert.equal(retry.mapHazards[1].phase, 'active');
  assert.equal(retry.mapHazards[1].tenderCrossing, undefined);
  assert.ok(!retry.rescues.find(r => r.platform?.type === 'convoy').steamTarget);
});

test('a pass during live fire reserves the following burst and leaves current wind and damage intact', () => {
  // For Rookie the southbound road pass at 125.22s falls inside cycle five's active burst.
  const g = mission('airplane'), [,east] = g.mapHazards, tender = g.rescues.find(r => r.platform?.type === 'convoy');
  takePassenger(g, tender, 119);
  nearFire(g, east, 121);
  nearFire(g, east, 125.20);
  nearFire(g, east, 125.23);
  assert.equal(east.phase, 'active');
  assert.equal(east.tenderCrossing.cycle, east.cycle + 1);
  assert.ok(tender.sprayTarget && !tender.steamTarget);
  nearFire(g, east, 125.5);
  assert.ok(Math.hypot(g.wind.x, g.wind.z) > 0);
  const hp = g.player.hp;
  g.applyMapHazardImpacts();
  assert.ok(g.player.hp < hp);
});

test('a delivered passenger still earns the pass; water arriving during a warning cancels its whole burst', () => {
  const g = mission('airplane'), [,east] = g.mapHazards, tender = g.rescues.find(r => r.platform?.type === 'convoy');
  takePassenger(g, tender, 74);
  Object.assign(g.player, g.mission.base);
  g.deliverCargo();
  assert.equal(tender.status, 'safe');
  nearFire(g, east, 77.2);
  assert.equal(east.phase, 'warning');
  assert.equal(east._noticeCycle, 3);
  nearFire(g, east, 80.01);
  assert.equal(east.phase, 'idle');
  assert.ok(tender.sprayTarget && tender.steamTarget);
  nearFire(g, east, 82);
  assert.deepEqual(g.wind, {x:0,z:0});
  const before = g.damageTaken;
  g.applyMapHazardImpacts();
  assert.equal(g.damageTaken, before);
  assert.equal(g.drainEvents().filter(e => e.type === 'mapActive' && e.id === east.id).length, 0);
});
