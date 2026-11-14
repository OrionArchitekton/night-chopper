import test from 'node:test';
import assert from 'node:assert/strict';
import { FlightGame } from '../src/game.js';
import { flightGuide } from '../src/flight-guide.js';
import { AdaptiveQuality } from '../src/adaptive-quality.js';

test('guidance uses touch instructions, yields to hazards, and disappears while paused', () => {
  const game = new FlightGame(); game.start();
  assert.match(flightGuide(game, {touch:true}).text, /stick/i);
  assert.equal(flightGuide(game, {warning:true}), null);
  assert.equal(flightGuide(game, {enabled:false}), null);
  game.pause(); assert.equal(flightGuide(game), null);
});
test('critical hull guidance takes priority over early flight instructions', () => {
  const game = new FlightGame(); game.start(); game.player.hp = 10;
  assert.equal(flightGuide(game).kind, 'repair');
  assert.match(flightGuide(game).text, /repair/i);
});
test('auto quality tolerates an isolated stall but steps down after sustained slow frames', () => {
  const quality = new AdaptiveQuality();
  for (let i=0;i<150;i++) quality.observe(16.7);
  assert.equal(quality.observe(230), null);
  for (let i=0;i<50;i++) quality.observe(16.7);
  assert.equal(quality.level, 'high');
  let change = null;
  for (let i=0;i<100;i++) change = quality.observe(40) || change;
  assert.equal(change, 'low');
  for (let i=0;i<1000;i++) quality.observe(16.7);
  assert.equal(quality.level, 'low', 'no distracting oscillation during a flight');
});
test('manual quality stays selected and automatic touch graphics start with the lighter budget', () => {
  for (const preference of ['high', 'low']) {
    const quality = new AdaptiveQuality(preference);
    for (let i=0;i<1000;i++) assert.equal(quality.observe(60), null);
    assert.equal(quality.level, preference);
  }
  assert.equal(new AdaptiveQuality('auto', {touch:true}).level, 'low');
  assert.equal(new AdaptiveQuality('auto', {compatibility:true}).level, 'low');
  const quality = new AdaptiveQuality();
  for (let i=0;i<1000;i++) quality.observe(80, false);
  assert.equal(quality.level, 'high', 'background and paused samples do not change graphics');
});
