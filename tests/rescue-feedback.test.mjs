import test from 'node:test';
import assert from 'node:assert/strict';
import { FlightGame } from '../src/game.js';
import { pickupNotice, rescueCue } from '../src/rescue-feedback.js';

function fly(aircraft) {
  const game = new FlightGame({ aircraft });
  game.start();
  const roof = game.rescues.find(r => !r.platform);
  Object.assign(game.player, { x: roof.x, z: roof.z, vx: 0, vz: 0 });
  return { game, roof };
}

test('a real partial winch, an interrupted hover and a return follow the pickup progress', () => {
  const { game, roof } = fly('helicopter');
  game.updateRescues(.4);
  assert.equal(rescueCue(game).kind, 'lifting');
  assert.equal(rescueCue(game).value, roof.progress);
  game.player.x += game.rescueRadius + 2;
  game.updateRescues(.1);
  assert.equal(rescueCue(game).kind, 'interrupted');
  assert.equal(rescueCue(game).value, roof.progress);
  game.player.x = roof.x;
  game.updateRescues(.1);
  assert.equal(rescueCue(game).kind, 'lifting');
  assert.equal(game.score, 0);
});

for (const aircraft of ['airplane', 'helicopter']) {
  test(aircraft + ' shows one confirmation for the real rescue at the original score', () => {
    const { game } = fly(aircraft);
    for (let i = 0; i < 120; i++) game.updateRescues(1 / 60);
    const pickups = game.drainEvents().filter(event => event.type === 'rescue');
    assert.equal(pickups.length, 1);
    assert.equal(game.rescuedCount, 1);
    assert.equal(game.score, 700);
    const notice = pickupNotice(game, pickups[0]);
    const cue = rescueCue(game, notice);
    assert.equal(cue.title, aircraft === 'helicopter' ? 'Crew aboard!' : 'Skyhook caught!');
    assert.equal(cue.readout, '1/3');
    game.pause();
    assert.equal(rescueCue(game, notice), null);
    game.resume();
    assert.equal(rescueCue(game, notice).kind, 'aboard');
    game.time = notice.until;
    assert.notEqual(rescueCue(game, notice)?.kind, 'aboard');
    assert.equal(game.score, 700);
  });

  test(aircraft + ' shows a lock and cannot produce a pickup confirmation at the final survivor', () => {
    const { game, roof } = fly(aircraft);
    for (const r of game.rescues) if (r !== roof) r.status = 'safe';
    game.updateRescues(.1);
    const cue = rescueCue(game);
    assert.equal(cue.kind, 'locked');
    assert.match(cue.detail, /Harbor Warden/);
    assert.equal(roof.progress, 0);
    assert.ok(game.drainEvents().every(event => event.type !== 'rescue'));
  });
}
