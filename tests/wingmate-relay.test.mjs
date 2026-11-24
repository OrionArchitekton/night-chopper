import test from 'node:test';
import assert from 'node:assert/strict';
import { MISSIONS } from '../src/config.js';
import { createWingmateRelay, updateWingmateRelay } from '../src/wingmate-relay.js';

function setup(stage = 1, pilot = 'niko', aircraft = 'helicopter') {
  const mission = MISSIONS[stage];
  const relay = createWingmateRelay(mission, pilot, aircraft);
  const rescues = mission.sites.map(site => ({ ...site, status: 'waiting' }));
  const game = {
    state: 'playing', player: { ...mission.base, angle: 0, vx: 0, vz: 0 },
    rescues, isRescueLocked: () => false
  };
  const step = (frames = 1) => {
    const cues = [];
    for (let i = 0; i < frames; i++) {
      const cue = updateWingmateRelay(relay, game, 1 / 60);
      if (cue) cues.push(cue);
    }
    return cues;
  };
  return { game, relay, site: rescues[relay.siteIndex], step };
}

test('all ten campaign stages get the other pilot in the selected craft with valid shelter targets', () => {
  for (const mission of MISSIONS) {
    for (const [playerPilot, partner] of [['niko', 'kyrie'], ['kyrie', 'niko']]) {
      for (const aircraft of ['airplane', 'helicopter']) {
        const relay = createWingmateRelay(mission, playerPilot, aircraft);
        assert.ok(relay, `mission ${mission.index} should create relay`);
        assert.equal(relay.pilot, partner);
        assert.equal(relay.aircraft, aircraft);
        assert.equal(relay.supportsMidAirRelay, true);
        const sites = mission.shelterGroups || mission.sites;
        assert.ok(relay.siteIndex >= 0 && relay.siteIndex < sites.length);
        if (mission.index === 1) assert.equal(sites[relay.siteIndex].platform.type, 'train');
        if (mission.index === 6) assert.equal(sites[relay.siteIndex].platform.type, 'boat');
      }
    }
  }
});

test('flying past leaves the rendezvous open for a return visit, with one cue and a bank into formation', () => {
  const { game, relay, step } = setup();
  game.player.x += 75;
  assert.deepEqual(step(600), []);
  assert.equal(relay.phase, 'rendezvous');
  assert.equal(relay.marker, null);
  Object.assign(game.player, relay.rendezvous);
  assert.deepEqual(step(), [relay.cue]);
  assert.equal(relay.phase, 'formation');
  const start = { ...relay.pose };
  assert.deepEqual(step(12), []);
  assert.notDeepEqual(start, relay.pose);
  assert.ok(Math.abs(relay.pose.bank) > .05);
  const beforePause = structuredClone(relay);
  game.state = 'paused';
  step(600);
  assert.deepEqual(relay, beforePause);
  game.state = 'playing';
  assert.deepEqual(step(110), []);
  assert.equal(relay.phase, 'guide');
});

test('marker follows actual coordinates on direction changes; an uncollected survivor waits through repeated passes', () => {
  const { game, relay, site, step } = setup(6, 'kyrie', 'airplane');
  Object.assign(game.player, relay.rendezvous);
  step(380);
  assert.equal(relay.phase, 'mark');
  for (const [x, z] of [[-31, 4], [-31, -31], [-22, -31]]) {
    Object.assign(site, { x, z });
    step(45);
    assert.deepEqual(relay.marker, { x, z, y: site.y });
    assert.equal(site.status, 'waiting');
  }
  site.status = 'aboard'; // Observation from the stock player's pickup.
  const before = { ...relay.pose };
  step(24);
  assert.equal(relay.phase, 'depart');
  assert.equal(relay.marker, null);
  assert.ok(relay.pose.y > before.y);
  assert.ok(Math.hypot(relay.pose.x - before.x, relay.pose.z - before.z) > 6);
  step(200);
  assert.equal(relay.phase, 'done');
  assert.equal(relay.pose, null);
});

test('locking and releasing a marked target withdraws and restores the live marker without replaying the cue', () => {
  const { game, relay, site, step } = setup();
  Object.assign(game.player, relay.rendezvous);
  step(450);
  assert.equal(relay.phase, 'mark');
  game.isRescueLocked = () => true;
  step(60);
  assert.equal(relay.marker, null);
  assert.equal(relay.phase, 'hold');
  game.isRescueLocked = () => false;
  assert.deepEqual(step(240), []);
  assert.equal(relay.phase, 'mark');
  assert.deepEqual(relay.marker, { x: site.x, y: site.y, z: site.z });
});

test('getting the pickup solo ends the offer quietly', () => {
  const { relay, site, step } = setup();
  site.status = 'aboard';
  assert.deepEqual(step(300), []);
  assert.equal(relay.phase, 'skipped');
  assert.equal(relay.pose, null);
  assert.equal(relay.marker, null);
});
