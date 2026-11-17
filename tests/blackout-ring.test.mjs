import test from 'node:test';
import assert from 'node:assert/strict';
import { FlightGame } from '../src/game.js';

const FRAME = 1 / 60;
const EDGE = 1 / 64; // Exact binary fractions for the charge boundaries.

function encounter({ aircraft = 'helicopter', stage = 2, distance = 24 } = {}) {
  const game = new FlightGame({ stage, aircraft, difficulty: 'rookie' });
  game.start();
  game.enemies = [];
  game.destructibles = [];
  game.mapHazards = [];
  game.setObstacles([]);
  game.spawnClock = Infinity;
  Object.assign(game.player, { x: 0, y: 24, z: distance, angle: 0, invulnerable: 0 });
  const boss = game.spawnEnemy(0, 0, 'boss');
  Object.assign(boss, { y: 24, hp: boss.maxHp * .49, cd: Infinity, abilityCd: .75 + EDGE });
  game.drainEvents();
  return { game, boss };
}

function aimAt(target) {
  return { aimX: target.x, aimY: target.y, aimZ: target.z, aimId: target.id };
}

function ringShots(game) {
  return game.shots.filter(shot => shot.enemy && shot.damage === 16 && shot.speed === 29);
}

// Freeze the boss clock while resolving one stock weapon in an empty firing lane.
// This separates the projectile contact from the clock edge under test.
function resolvePlayerShot(game, input) {
  game.weapons(FRAME, input);
  assert.ok(game.shots.some(shot => !shot.enemy));
  for (let i = 0; i < 210 && game.shots.some(shot => !shot.enemy); i++) game.updateShots(FRAME);
  assert.ok(game.shots.every(shot => shot.enemy));
}

for (const aircraft of ['helicopter', 'airplane']) {
  test(`${aircraft}: a rocket already in flight interrupts on impact; the ordinary volley and next ring still fire`, () => {
    const { game, boss } = encounter({ aircraft });
    const hp = boss.hp, rockets = game.player.rockets;
    boss.cd = .9;
    // The rocket leaves before the tell. Advance through the normal tick ordering.
    game.tick(FRAME, { rocket: true, ...aimAt(boss) });
    assert.equal(boss.hp, hp);
    assert.equal(game.player.rockets, rockets - 1);
    const seen = new Map();
    for (let i = 0; i < 60; i++) {
      game.tick(FRAME);
      for (const shot of game.shots.filter(s => s.enemy)) seen.set(shot.id, shot);
    }
    assert.equal(boss.hp, hp - 95);
    assert.equal([...seen.values()].filter(s => s.damage === 16).length, 0);
    assert.equal([...seen.values()].filter(s => s.damage === 18 && s.speed === 37).length, 7);
    assert.ok(game.hazards.some(h => h.kind === 'boss' && h.damage === 28));

    // Stay in range without changing either attack clock. Keep the emitted shots
    // so we can count the complete next signature even at its spawning frame.
    game.player.x = boss.x;
    game.player.z = boss.z + 30;
    const maxFrames = Math.ceil((5.2 * game.rules.enemyFire + 1) / FRAME);
    for (let i = 0; i < maxFrames && !ringShots(game).length; i++) game.updateEnemies(FRAME);
    assert.equal(ringShots(game).length, 8);
    assert.equal(game.player.rockets, rockets - 1);
    const events = game.drainEvents();
    assert.equal(events.filter(e => e.type === 'bossTell' && e.beat === 'ring').length, 2);
    assert.deepEqual(events.filter(e => e.type === 'blackoutRing').map(e => [e.bossId, e.phase]),
      [[boss.id, 'interrupted'], [boss.id, 'released']]);
  });
}

for (const [label, elapsed, cancelled] of [
  ['before opening', 0, false],
  ['at opening', EDGE, true],
  ['one frame before expiry', .75, true],
  ['at expiry', .75 + EDGE, false],
  ['after release', .75 + EDGE * 2, false],
]) {
  test(`Blackout direct rocket ${label}`, () => {
    const { game, boss } = encounter();
    for (let t = 0; t < elapsed; t += EDGE) game.updateEnemies(EDGE);
    const hp = boss.hp;
    resolvePlayerShot(game, { rocket: true, ...aimAt(boss) });
    assert.equal(boss.hp, hp - 95);
    for (let i = 0; i < 64; i++) game.updateEnemies(EDGE);
    assert.equal(ringShots(game).length, cancelled ? 0 : 8);
  });
}

test('a rocket fired during the tell but landing after release cannot recall the ring', () => {
  const { game, boss } = encounter({ distance: 35 });
  for (let i = 0; i < 47; i++) game.updateEnemies(EDGE);
  assert.equal(boss.blackoutRing?.phase, 'charging');
  const hp = boss.hp;
  game.tick(FRAME, { rocket: true, ...aimAt(boss) });
  for (let i = 0; i < 40; i++) game.tick(FRAME);
  const endings = game.drainEvents().filter(e => e.type === 'blackoutRing');
  assert.deepEqual(endings.map(e => e.phase), ['released']);
  assert.equal(boss.hp, hp - 95);
});

for (const [kind, damage] of [['miss', 0], ['bullet', 14], ['rocket splash', 95 * .65], ['fuel canister', 95]]) {
  test(`${kind} during Blackout's charge leaves the eight shots armed`, () => {
    const { game, boss } = encounter();
    game.updateEnemies(EDGE);
    const hp = boss.hp;
    let target = boss;
    if (kind === 'miss') target = { x: 50, y: 24, z: 24 };
    if (kind === 'rocket splash') {
      target = game.spawnEnemy(boss.x, boss.z + 8, 'drone');
      target.y = boss.y;
    }
    if (kind === 'fuel canister') {
      target = { id: game.nextId++, x: boss.x, y: boss.y, z: boss.z + 10, kind: 'fuel', r: 2.2 };
      game.destructibles.push(target);
    }
    resolvePlayerShot(game, { rocket: kind !== 'bullet', firing: kind === 'bullet', ...aimAt(target) });
    assert.equal(boss.hp, hp - damage);
    if (kind === 'fuel canister') assert.equal(target.dead, true);
    for (let i = 0; i < 48; i++) game.updateEnemies(EDGE);
    assert.equal(ringShots(game).length, 8);
  });
}

test('a friendly projectile marked as a wingmate rocket cannot interrupt for the player', () => {
  const { game, boss } = encounter();
  game.updateEnemies(EDGE);
  const hp = boss.hp;
  const wingmate = { x: boss.x, y: boss.y, z: boss.z + 15 };
  game.shoot(wingmate, 0, { wingmate: true, rocket: true, speed: 60, damage: 95 });
  for (let i = 0; i < 12; i++) game.updateShots(FRAME);
  assert.equal(boss.hp, hp - 95);
  assert.equal(boss.blackoutRing?.phase, 'charging');
  for (let i = 0; i < 48; i++) game.updateEnemies(EDGE);
  assert.equal(ringShots(game).length, 8);
});

test('Blackout starts charging only below half health and strictly inside 78 metres', () => {
  for (const [health, distance, armed] of [[.5, 40, false], [.49, 78, false], [.49, 78 - EDGE, true]]) {
    const { game, boss } = encounter({ distance });
    boss.hp = boss.maxHp * health;
    game.updateEnemies(EDGE);
    assert.equal(boss.blackoutRing?.phase === 'charging', armed, `HP fraction ${health}, range ${distance}`);
  }
});

test('leaving range freezes the charge: an out-of-range direct hit deals damage and the ring resumes on return', () => {
  const { game, boss } = encounter();
  game.updateEnemies(EDGE);
  assert.equal(boss.blackoutRing?.phase, 'charging');
  const remaining = boss.abilityCd, hp = boss.hp;
  game.player.z = boss.z + 80;
  game.updateEnemies(EDGE);
  resolvePlayerShot(game, { rocket: true, ...aimAt(boss) });
  assert.equal(boss.hp, hp - 95);
  assert.equal(boss.abilityCd, remaining);
  assert.ok(game.drainEvents().every(e => e.type !== 'blackoutRing'));
  game.player.z = boss.z + 24;
  for (let i = 0; i < 48; i++) game.updateEnemies(EDGE);
  assert.equal(ringShots(game).length, 8);
  assert.equal(boss.blackoutRing?.phase, 'released');
});

test('Whiteout still releases its frost nova after a direct rocket during its tell', () => {
  const { game, boss } = encounter({ stage: 4 });
  assert.equal(boss.name, 'Whiteout');
  game.updateEnemies(EDGE);
  assert.equal(boss.abilityTell, true);
  const hp = boss.hp;
  resolvePlayerShot(game, { rocket: true, ...aimAt(boss) });
  assert.equal(boss.hp, hp - 95);
  for (let i = 0; i < 48; i++) game.updateEnemies(EDGE);
  assert.equal(ringShots(game).length, 8);
  assert.ok(game.drainEvents().every(e => e.type !== 'blackoutRing' && e.beat !== 'ring'));
});

test('saving the rocket leaves a flyable gap in the unbroken ring', () => {
  for (const strafeFrames of [0, 32]) {
    const { game, boss } = encounter({ distance: 35 });
    boss.abilityCd = EDGE;
    game.updateEnemies(EDGE);
    const shots = ringShots(game);
    assert.equal(shots.length, 8);
    for (let i = 1; i < shots.length; i++) {
      assert.ok(Math.abs(shots[i].angle - shots[i - 1].angle - Math.PI / 4) < 1e-9);
    }
    for (let i = 0; i < 100; i++) game.tick(FRAME, { moveX: i < strafeFrames ? 1 : 0 });
    assert.equal(game.player.rockets, game.maxRockets);
    assert.equal(game.damageTaken > 0, strafeFrames === 0);
  }
});
