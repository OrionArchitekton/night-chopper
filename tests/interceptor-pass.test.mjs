import assert from 'node:assert/strict';
import test from 'node:test';
import { Scene } from 'three';
import { FlightGame } from '../src/game.js';
import { createWorld } from '../src/world.js';
import { resolveInterceptorPass } from '../src/interceptor-pass.js';

const step = 1 / 60;

// Use the mission's authored spawn and obstacle list, including rooftop structures.
const world = createWorld(new Scene(), new FlightGame().mission);
const obstacles = world.obstacles;
world.dispose();
function sortie(aircraft = 'helicopter') {
  const g = new FlightGame({ aircraft });
  g.setObstacles(obstacles);
  g.start();
  return g;
}
function replay(response, aircraft = 'helicopter', { wait = 0, shield = false, pause = false } = {}) {
  const game = sortie(aircraft), enemy = game.enemies.find(e => e.pass);
  const events = [], phases = [];
  let tell, previous = 'patrol', minDistance = Infinity, paused = false;
  for (let i = 0; i < (wait + 8) / step; i++) {
    const elapsed = game.time - (tell ?? Infinity);
    const input = aircraft === 'helicopter' && game.time >= wait ? { moveZ: -1 } : {};
    if (elapsed >= .55) {
      if (response === 'climb' && elapsed < 2) input.vertical = 1;
      if (response === 'near' && elapsed < 1.1) input.vertical = 1;
      if (response === 'descend' && elapsed < 1.38) input.vertical = -1;
      if (response === 'turn' && elapsed < 1.85) input.moveX = 1;
      if (shield && elapsed < .65) input.shield = true;
    }
    game.tick(step, input);
    events.push(...game.drainEvents());
    const phase = enemy.pass.phase;
    if (phase === 'tell' && tell == null) tell = game.time;
    if (phase !== previous) {
      phases.push({ phase, time: game.time, hull: game.player.hp, altitude: game.player.y, heading: enemy.angle });
      previous = phase;
    }
    if (phase === 'commit') {
      assert.equal(enemy.angle, enemy.pass.heading, 'committed pass cannot reacquire');
      minDistance = Math.min(minDistance, Math.hypot(enemy.x - game.player.x, enemy.y - game.player.y, enemy.z - game.player.z));
      if (pause && !paused) {
        game.pause();
        const frozen = JSON.stringify(enemy.pass);
        for (let n = 0; n < 120; n++) game.tick(step, input);
        assert.equal(JSON.stringify(enemy.pass), frozen);
        assert.deepEqual(game.drainEvents(), []);
        game.resume();
        paused = true;
      }
    }
    if (phase === 'spent') break;
  }
  assert.deepEqual(phases.map(p => p.phase), ['tell', 'commit', 'disengage', 'spent']);
  assert.ok(phases[1].time - phases[0].time >= 1.5);
  return { game, enemy, events, phases, minDistance };
}
const nearCues = events => events.filter(e => e.type === 'interceptorNearMiss').length;

test('the real Rookie Harbor interceptor warns, holds its line, and both craft can evade', () => {
  for (const [craft, maneuver] of [['helicopter', 'climb'], ['helicopter','descend'], ['airplane', 'turn'], ['airplane','climb']]) {
    const { game, enemy, events, minDistance } = replay(maneuver, craft);
    assert.equal(enemy.type, 'interceptor');
    assert.equal(enemy.pass.direction, -1);
    assert.ok(minDistance > 4, craft + ' ' + maneuver);
    assert.equal(nearCues(events), minDistance < 9 ? 1 : 0);
    assert.equal(game.player.hp, 100);
    assert.equal(game.kills, 0);
  }
});

test('a clean close pass emits once across pause, resume, mission exit and replay', () => {
  const { game, enemy, events, minDistance } = replay('near', 'helicopter', { wait: 3.15, pause: true });
  assert.ok(minDistance > 4 && minDistance < 9);
  assert.equal(nearCues(events), 1);
  assert.equal(game.player.hp, 100);
  assert.equal(game.score, 0);
  const until = enemy.pass.feedbackUntil;
  game.pause();
  game.tick(.05, {});
  assert.equal(enemy.pass.feedbackUntil, until);
  game.resume();
  for (let n = 0; n < 400; n++) game.tick(step, {});
  assert.equal(nearCues(game.drainEvents()), 0);
  assert.ok(!game.enemies.includes(enemy));
  const next = sortie();
  assert.equal(next.enemies.find(e => e.pass).pass.feedbackUntil, 0);
  assert.equal(nearCues(next.drainEvents()), 0);
});

test('swept interceptor contact applies stock damage and never doubles as a near miss', () => {
  const vulnerable = replay('level', 'helicopter', { wait: 3.15 });
  assert.equal(vulnerable.enemy.pass.contact, true);
  assert.equal(vulnerable.game.player.hp, 100 - 10 * vulnerable.game.rules.damage);
  assert.equal(nearCues(vulnerable.events), 0);
  for (const options of [{ wait: 3.15, shield: true }, { wait: 0 }]) {
    const protectedPass = replay('level', 'helicopter', options);
    assert.equal(protectedPass.enemy.pass.contact, true);
    assert.equal(protectedPass.game.player.hp, 100);
    assert.equal(nearCues(protectedPass.events), 0);
  }
  // Both endpoints exceed even the near radius, but their paths cross mid-step.
  const g = sortie(), e = g.enemies.find(e => e.pass);
  const p = g.player;
  e.previousPosition = { x: p.x - 12, y: p.y, z: p.z };
  Object.assign(e, { x: p.x + 12, y: p.y, z: p.z });
  Object.assign(e.pass, {phase: 'disengage', remaining: 0, close: true, lives:g.lives});
  p.invulnerable = 0;
  resolveInterceptorPass(g, e, p, 'commit');
  assert.equal(p.hp, 100 - 10 * g.rules.damage);
  assert.equal(nearCues(g.drainEvents()), 0);
});

test('a replacement on the pass cannot inherit close-pass feedback', () => {
  const g = sortie(), e = g.enemies.find(e => e.pass);
  e.previousPosition = { x: e.x, y: e.y, z: e.z };
  Object.assign(e.pass, { phase: 'disengage', remaining: 0, close: true, lives: g.lives });
  g.player.invulnerable = 0;
  g.damage(1000);
  assert.equal(g.lives, e.pass.lives - 1);
  resolveInterceptorPass(g, e, g.player, 'disengage');
  assert.equal(nearCues(g.drainEvents()), 0);
  assert.equal(e.pass.feedbackUntil, 0);
});

test('the same Harbor interceptor announces a climb when the pilot departs above it', () => {
  const game = sortie(), enemy = game.enemies.find(e => e.pass);
  while (game.time < 2.15) game.tick(step, { vertical: 1 });
  while (enemy.pass.phase === 'patrol' && game.time < 4) game.tick(step, { moveZ: -1 });
  assert.equal(enemy.pass.direction, 1);
  assert.equal(enemy.pass.phase, 'tell');
  const startHeight = enemy.y, targetHeight = enemy.pass.targetY;
  for (let n = 0; n < 300 && enemy.pass.phase !== 'spent'; n++) {
    const before = enemy.y;
    game.tick(step, { moveZ: -1, vertical: -1 });
    assert.equal(enemy.pass.direction, 1);
    assert.equal(enemy.pass.targetY, targetHeight);
    assert.ok(Math.abs(enemy.y - before) <= 11 * step + 1e-8);
    const limits = game.altitudeLimits(enemy.x, enemy.z, enemy.y, enemy.r);
    assert.ok(enemy.y >= limits.min && enemy.y <= limits.max);
  }
  assert.ok(game.player.y < startHeight);
  assert.ok(enemy.y > startHeight + 8);
  assert.equal(enemy.pass.phase, 'spent');
});
