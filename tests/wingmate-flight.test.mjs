import test from 'node:test';
import assert from 'node:assert/strict';
import { FlightGame } from '../src/game.js';

const step = 1 / 60;

// Place the player at the specified station. The original flight tick still
// moves the vehicle, tests the pickup window, scores and enforces the boss gate.
function atStation(game, station, height, frames) {
  for (let i = 0; i < frames && game.state === 'playing'; i++) {
    Object.assign(game.player, {
      x: station.x, y: height, z: station.z,
      vx: station.vx || 0, vy: 0, vz: station.vz || 0
    });
    game.tick(step);
  }
}

function joinRelay(game) {
  const station = game.relay.rendezvous;
  atStation(game, station, station.y, 120);
  assert.equal(game.drainEvents().filter(event => event.type === 'wingmateJoined').length, 1);
  assert.ok(['guide', 'mark'].includes(game.relay.phase));
}

for (const aircraft of ['helicopter', 'airplane']) {
  test(aircraft + ' cannot use the relay to take the last boat from Downpour', () => {
    const game = new FlightGame({ stage: 6, aircraft });
    game.start();
    joinRelay(game);
    const boat = game.rescues[game.relay.siteIndex];
    for (const roof of game.rescues.filter(site => site !== boat)) {
      if (game.cabinFull) {
        atStation(game, { ...game.mission.base, vx: 0, vz: 0 }, 12, aircraft === 'airplane' ? 2 : 120);
      }
      atStation(game, roof, game.pickupAltitude(roof), aircraft === 'airplane' ? 1 : 110);
      assert.notEqual(roof.status, 'waiting');
    }
    if (game.cabinFull) {
      atStation(game, { ...game.mission.base, vx: 0, vz: 0 }, 12, aircraft === 'airplane' ? 2 : 120);
    }
    atStation(game, boat, game.pickupAltitude(boat), 200);
    assert.equal(game.boss?.name, 'Downpour');
    assert.ok(game.boss.hp > 0);
    assert.equal(game.target, game.boss);
    assert.equal(boat.status, 'waiting');
    assert.equal(boat.progress, 0);
    assert.equal(game.totalRescued, 8);
    assert.equal(game.relay.phase, 'hold');
    assert.equal(game.relay.marker, null);

    game.hitEnemy(game.boss, game.boss.hp);
    atStation(game, game.mission.base, 32, 5);
    assert.equal(game.relay.marker.x, boat.x);
    assert.equal(game.relay.marker.z, boat.z);
    assert.equal(boat.status, 'waiting');
    atStation(game, boat, game.pickupAltitude(boat), 120);
    if (game.state === 'playing') {
      atStation(game, { ...game.mission.base, vx: 0, vz: 0 }, 12, aircraft === 'airplane' ? 5 : 150);
    }
    assert.equal(game.state, 'complete');
    assert.equal(game.totalRescued, 9);
    assert.equal(game.contract.status, 'skipped');
    assert.equal(game.drainEvents().filter(event => event.type === 'complete').length, 1);
    assert.ok(game.nextMission().relay);
  });
}

test('skipping or joining the train relay pays the same pickup and preserves the selected contract', () => {
  for (const accept of [true, false]) {
    const scores = [];
    for (const join of [true, false]) {
      const game = new FlightGame({ stage: 1, aircraft: 'airplane', pilot: 'kyrie' });
      if (accept) game.acceptContract();
      game.start();
      if (join) joinRelay(game);
      const train = game.rescues[game.relay.siteIndex];
      atStation(game, train, game.pickupAltitude(train), 2);
      scores.push(game.score);
      assert.equal(game.totalRescued, 1);
      assert.equal(game.relay.phase, join ? 'depart' : 'skipped');
      assert.equal(game.contract.status, accept ? 'complete' : 'skipped');
      assert.equal(game.score, 700 + 250 + (accept ? game.contract.reward : 0));
      assert.equal(game.drainEvents().filter(event => event.type === 'contractComplete').length, accept ? 1 : 0);
    }
    assert.equal(scores[0], scores[1]);
  }
});
