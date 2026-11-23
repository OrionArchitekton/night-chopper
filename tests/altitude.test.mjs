import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { FlightGame } from '../src/game.js';
import { createWorld } from '../src/world.js';
import { HULL_CLEARANCE, MAX_ALTITUDE } from '../src/altitude.js';

const dt = 1 / 60;
function flight(game, seconds, input = {}) {
  for (let i = 0; i < Math.round(seconds / dt); i++) game.updateFlight(dt, input);
}

test('both aircraft climb and descend, with level-off and forward flight specific to each craft', () => {
  for (const aircraft of ['helicopter', 'airplane']) {
    const g = new FlightGame({ aircraft }), p = g.player;
    g.start();
    flight(g, 2);
    assert.equal(p.y, 18);
    const start = { ...p };
    flight(g, 1.5, { vertical: 1 });
    assert.ok(p.y > start.y + 12 && p.vy > 0 && p.pitch > 0);
    if (aircraft === 'helicopter') {
      assert.equal(p.x, start.x); assert.equal(p.z, start.z);
    } else assert.ok(Math.hypot(p.vx, p.vz) > 15);
    flight(g, 3);
    const level = p.y;
    flight(g, .5);
    assert.equal(p.y, level);
    flight(g, 1, { vertical: -1 });
    assert.ok(p.y < level - 7 && p.vy < 0 && p.pitch < 0);
    flight(g, 10, { vertical: 1 });
    assert.equal(p.y, MAX_ALTITUDE);
    assert.equal(p.vy, 0);
    g.pause();
    g.tick(dt, { vertical: -1 });
    assert.equal(p.y, MAX_ALTITUDE);
  }
});

test('Harbor cargo mast blocks a low side approach, clears after climbing, and stops a descent from above', () => {
  const g = new FlightGame(), p = g.player, world = createWorld(new THREE.Scene(), g.mission);
  try {
    g.setObstacles(world.obstacles);
    g.start();
    const mast = g.mission.mapHazards[0].anchor;
    Object.assign(p, { x: mast.x - 12, z: mast.z, y: 18, invulnerable: 100 });
    flight(g, .8, { moveX: 1 });
    assert.ok(p.x <= mast.x - 3.9);
    flight(g, 1.4, { vertical: 1 });
    assert.ok(p.y > 32);
    flight(g, .28, { moveX: 1 });
    assert.ok(Math.abs(p.x - mast.x) < 3.9);
    // Settle exactly over the mast and descend by collective through the normal simulation.
    p.x = mast.x; p.vx = 0;
    flight(g, 3, { vertical: -1 });
    assert.equal(p.y, 28 + HULL_CLEARANCE);
    assert.equal(p.vy, 0);
  } finally { world.dispose(); }
});

test('Neon rail allows genuine underflight between supports and separate overflight above the same span', () => {
  const g = new FlightGame({ stage: 1 }), p = g.player, world = createWorld(new THREE.Scene(), g.mission);
  try {
    g.setObstacles(world.obstacles); g.start();
    const rail = g.layout.rail, span = world.obstacles.find(s => s.bottom && s.w === rail.length);
    assert.ok(span);
    for (const y of [4, 28]) {
      Object.assign(p, { x: 0, z: rail.z - 9, y, vx: 0, vz: 0 });
      flight(g, .85, { moveZ: 1 });
      assert.ok(p.z > rail.z + 7);
      assert.equal(p.y, y);
    }
    Object.assign(p, { x: 0, z: rail.z, y: 4, vx: 0, vz: 0 });
    flight(g, 1.2, { vertical: 1 });
    assert.equal(p.y, span.bottom - HULL_CLEARANCE);
    assert.equal(g.isBlocked(-8, rail.z, 2.4, 4), true, 'solid pier blocks underflight');
    assert.equal(g.isBlocked(0, rail.z, 2.4, 9), true, 'plane cannot fly through deck thickness');
  } finally { world.dispose(); }
});

test('the winch, skyhook, base servicing and boss lock all respect height', () => {
  for (const aircraft of ['helicopter', 'airplane']) {
    const g = new FlightGame({ aircraft }); g.start();
    const p = g.player, r = g.rescues[0];
    Object.assign(p, { x: r.x, z: r.z, y: 45, vx: 0, vz: 0, vy: 0 });
    for (let i = 0; i < 150; i++) g.updateRescues(dt);
    assert.equal(r.progress, 0);
    p.y = g.pickupAltitude(r);
    for (let i = 0; i < 150; i++) g.updateRescues(dt);
    assert.equal(r.status, 'aboard');
    const last = g.rescues.at(-1);
    g.rescues[1].status = 'aboard';
    Object.assign(p, { x: last.x, z: last.z, y: g.pickupAltitude(last), vx: last.vx, vz: last.vz });
    for (let i = 0; i < 150; i++) g.updateRescues(dt);
    assert.equal(last.progress, 0);
    Object.assign(p, { ...g.mission.base, y: 40, hp: 10 });
    g.updateRescues(dt);
    assert.equal(p.hp, 10);
    p.y = 18; g.updateRescues(dt);
    assert.ok(p.hp > 10);
  }
});

test('moving decks carry their physical clearance along the route and air traffic has vertical separation', () => {
  const g = new FlightGame(); g.start();
  const boat = g.rescues[2], initial = { ...boat };
  assert.equal(g.altitudeLimits(boat.x, boat.z, 10, 0).surface, boat.y);
  g.time = 5; g.updateMovingRescues();
  assert.ok(Math.hypot(boat.x - initial.x, boat.z - initial.z) > 12);
  assert.equal(g.altitudeLimits(boat.x, boat.z, 10, 0).surface, boat.y);
  assert.ok(g.altitudeLimits(initial.x, initial.z, 10, 0).surface < boat.y);
  const city = new FlightGame({ stage: 1 }); city.start();
  const traffic = city.mapHazards[0];
  city.time = traffic.delay + traffic.warningDuration + 2;
  city.updateMapHazards();
  traffic._noticeCycle = traffic.cycle; traffic._safeUntil = 0;
  Object.assign(city.player, { x: traffic.x, z: traffic.z, y: 32, invulnerable: 0 });
  city.applyMapHazardImpacts();
  assert.equal(city.damageTaken, 0);
  city.player.y = 18; city.applyMapHazardImpacts();
  assert.ok(city.damageTaken > 0);
});

test('a fast skyhook pass needs horizontal and vertical overlap at the same instant', () => {
  const g = new FlightGame({ aircraft: 'airplane' }); g.start();
  const site = g.rescues[0], p = g.player, top = g.rescueAltitudeRange(site).max;
  // At the start the plane is inside the ring horizontally but above its top.
  // When it descends into the vertical window it has already passed the ring.
  const start = { x: site.x + 8, z: site.z, y: top + 8 };
  Object.assign(p, { x: site.x + 16, z: site.z, y: top - 1 });
  g.updateRescues(dt, start);
  assert.equal(site.status, 'waiting');
  // This time the two windows overlap early in the pass, even though the end is outside.
  start.y = top - 1;
  g.updateRescues(dt, start);
  assert.equal(site.status, 'aboard');
});

test('a fatal side impact returns the aircraft to its own base and clears vertical velocity', () => {
  const game = new FlightGame(), p = game.player;
  game.start(); game.setObstacles([{ x: 4, z: 0, w: 2, d: 10, h: 35 }]);
  const lives = game.lives;
  Object.assign(p, { x: .59, z: 0, y: 10, vx: 18, vz: 2, vy: -2, hp: 1, invulnerable: 0 });
  game.updateFlight(dt, { moveX: 1, moveZ: 1, vertical: -1 });
  assert.equal(game.lives, lives - 1);
  assert.deepEqual([p.x, p.y, p.z, p.vy], [game.mission.base.x, 18, game.mission.base.z, 0]);
});

test('helicopter ground-effect cushion near pads and water softens sink without violating HULL_CLEARANCE', () => {
  const padGame = new FlightGame({ stage: 0, aircraft: 'helicopter' });
  padGame.start();
  padGame.enemies = [];
  const highGame = new FlightGame({ stage: 0, aircraft: 'helicopter' });
  highGame.start();
  highGame.enemies = [];

  // Gentle descent near Home Base pad vs open air at 36m
  Object.assign(padGame.player, { x: padGame.mission.base.x, z: padGame.mission.base.z, y: padGame.mission.base.y + HULL_CLEARANCE + 2.4, vx: 0, vz: 0, vy: -4 });
  Object.assign(highGame.player, { x: padGame.mission.base.x, z: padGame.mission.base.z, y: 36, vx: 0, vz: 0, vy: -4 });

  flight(padGame, 0.25, { vertical: -0.2 });
  flight(highGame, 0.25, { vertical: -0.2 });
  assert.ok(padGame.player.groundEffectFactor > 0.35, `expected pad groundEffectFactor > 0.35, got ${padGame.player.groundEffectFactor}`);
  assert.ok(Math.abs(padGame.player.vy) < Math.abs(highGame.player.vy), 'ground-effect cushion must soften descent near pad');

  // Over water also triggers gentle ground-effect cushion above water floor
  const waterGame = new FlightGame({ stage: 0, aircraft: 'helicopter' });
  waterGame.start();
  waterGame.enemies = [];
  Object.assign(waterGame.player, { x: 85, z: 45, y: 2.8, vx: 0, vz: 0, vy: -3.5 });
  flight(waterGame, 0.2, { vertical: 0 });
  assert.ok(waterGame.player.groundEffectFactor > 0.2, `expected water groundEffectFactor > 0.2, got ${waterGame.player.groundEffectFactor}`);
  assert.ok(waterGame.player.y >= waterGame.altitudeLimits(85, 45, waterGame.player.y).min);
});

test('airplane aerodynamic bank/turn lift coupling scales loadFactor and climb authority', () => {
  const level = new FlightGame({ stage: 0, aircraft: 'airplane' });
  level.start();
  level.enemies = [];
  const banked = new FlightGame({ stage: 0, aircraft: 'airplane' });
  banked.start();
  banked.enemies = [];

  for (let i = 0; i < 60; i++) {
    level.updateFlight(dt, { vertical: 1, moveX: 0 });
    banked.player.bank = 0.55;
    banked.updateFlight(dt, { vertical: 1, moveX: 0 });
  }
  assert.ok((banked.player.loadFactor ?? 1) > 1.12, `expected banked loadFactor > 1.12, got ${banked.player.loadFactor}`);
  assert.equal(level.player.loadFactor, 1);
  assert.ok(level.player.y > banked.player.y + 0.5, 'wings-level climb should outclimb a steeply banked turn');

  // Slow banked airplane exhibits slight induced turn sink, while wings-level cruise holds exact altitude
  const slowBank = new FlightGame({ stage: 0, aircraft: 'airplane' });
  slowBank.start();
  Object.assign(slowBank.player, { vx: 0, vz: -17, bank: 0.55, y: 22, vy: 0 });
  slowBank.updateFlight(0.25, { vertical: 0 });
  assert.ok(slowBank.player.vy < 0, 'slow steep bank should induce subtle aerodynamic turn sink');
});
