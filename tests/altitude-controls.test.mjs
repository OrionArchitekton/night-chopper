import test from 'node:test';
import assert from 'node:assert/strict';
import { FlightGame } from '../src/game.js';
import { HULL_CLEARANCE, rescueAltitudeRange, skyhookAltitude, hazardAtAltitude } from '../src/altitude.js';
import { rescueCue } from '../src/rescue-feedback.js';
import { flightGuide } from '../src/flight-guide.js';

for (const aircraft of ['helicopter', 'airplane']) {
  test(aircraft + ' gets an actionable approach height, then normal pickup guidance in range', () => {
    const game = new FlightGame({ aircraft });
    game.start();
    const roof = game.rescues.find(site => !site.platform);
    const { min, max } = game.rescueAltitudeRange(roof);
    Object.assign(game.player, { x: roof.x, z: roof.z, y: max + 6 });
    const above = rescueCue(game, null, false);
    assert.match(above.title, /Descend/);
    assert.equal(above.detail, 'Hold F to reach ' + Math.ceil(min) + '-' + Math.floor(max) + ' m');
    assert.match(rescueCue(game, null, true).detail, /Hold DOWN/);
    game.player.y = min - 1;
    assert.match(rescueCue(game, null, true).title, /Climb/);
    assert.match(rescueCue(game, null, false).detail, /Hold R/);
    game.player.y = (min + max) / 2;
    assert.doesNotMatch(rescueCue(game, null, false).title, /Descend|Climb/);
    for (const other of game.rescues) if (other !== roof) other.status = 'safe';
    game.player.y = max + 5;
    assert.equal(rescueCue(game).kind, 'locked');
  });
}

test('high flight over base offers a descent instead of claiming resupply', () => {
  const game = new FlightGame();
  game.start();
  Object.assign(game.player, { hp: 10, y: 55 });
  assert.match(rescueCue(game, null, false).detail, /Hold F/);
  assert.match(flightGuide(game, { touch: true }).text, /Hold DOWN/);
});

test('skyhookAltitude, rescueAltitudeRange, and hazardAtAltitude preserve strict vertical bounds', () => {
  const lowSite = { y: 2.3 };
  const roofSite = { y: 10 };
  assert.equal(skyhookAltitude(lowSite), 14);
  assert.equal(skyhookAltitude(roofSite), 17.5);
  assert.deepEqual(rescueAltitudeRange(roofSite, false), { min: 10 + HULL_CLEARANCE, max: 27 });
  assert.deepEqual(rescueAltitudeRange(roofSite, true), { min: 12.5, max: 22.5 });
  assert.equal(hazardAtAltitude({ kind: 'traffic', y: 18 }, 22.7), true);
  assert.equal(hazardAtAltitude({ kind: 'traffic', y: 18 }, 23.1), false);
  assert.equal(hazardAtAltitude({ kind: 'cargo', y: 18 }, 29), true);
  assert.equal(hazardAtAltitude({ kind: 'cargo', y: 18 }, 30), false);
  assert.equal(hazardAtAltitude({ kind: 'fire', y: 18 }, 34), true);
  assert.equal(hazardAtAltitude({ kind: 'fire', y: 18 }, 35), false);
});
