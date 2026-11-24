import test from 'node:test';
import assert from 'node:assert/strict';
import { FlightGame } from '../src/game.js';
import { MISSIONS, DIFFICULTIES, WORLD } from '../src/config.js';
import { missionEvacueeCount } from '../src/missions/registry.js';

const DT = 1 / 60;
function game(options = {}) {
  const g = new FlightGame(options);
  g.enemies = [];
  g.spawnClock = Infinity;
  g.player.invulnerable = Infinity;
  g.start();
  g.drainEvents();
  return g;
}
function place(g, point) {
  Object.assign(g.player, { x: point.x, z: point.z, vx: 0, vz: 0 });
}
function advance(g, seconds, input = {}) {
  const events = [];
  for (let frame = 0; frame < Math.ceil(seconds / DT); frame++) {
    g.tick(DT, input);
    events.push(...g.drainEvents());
  }
  return events;
}
function collect(g, index) {
  const roof = g.rescues[index], plane = g.aircraft === 'airplane';
  const beforeRemaining = roof.remainingEvacuees ?? roof.evacuees ?? 1;
  place(g, { x: roof.x, z: roof.z + (plane ? 12 : 0) });
  if (plane) Object.assign(g.player, { angle: 0, vz: -g.speed });
  const events = advance(g, plane ? 0.15 : 1.9);
  const afterRemaining = roof.remainingEvacuees ?? 0;
  assert.ok(afterRemaining < beforeRemaining || roof.status !== 'waiting', `rescue ${index} in ${g.aircraft} stage ${g.stage}`);
  assert.equal(events.filter(e => e.type === 'rescue').length, 1);
  return events;
}
function extract(g) {
  const plane = g.aircraft === 'airplane';
  place(g, { x: g.mission.base.x, z: g.mission.base.z + (plane ? 12 : 0) });
  if (plane) Object.assign(g.player, { angle: 0, vz: -g.speed });
  return advance(g, plane ? 0.25 : 2.3);
}
function defeatBoss(g) {
  if (!g.mission.boss || g.bossDefeated) return [];
  g.prepareBossEncounter();
  if (!g.boss) advance(g, 3.1);
  assert.ok(g.boss, 'a required boss must arrive before the final rescue');
  g.hitEnemy(g.boss, g.boss.hp);
  return g.drainEvents();
}

test('rescue accepts any order, requires a slow sustained hover, and awards once', () => {
  const g = game();
  const roof = g.rescues[2];
  place(g, roof);
  g.player.vx = 12;
  g.updateRescues(1);
  assert.equal(roof.progress, 0, 'passing quickly over a rooftop must not winch a passenger');
  g.player.vx = 0;
  advance(g, 0.9);
  assert.equal(roof.status, 'waiting');
  const partial = roof.progress;
  place(g, { x: roof.x + 20, z: roof.z });
  advance(g, 0.6);
  assert.ok(roof.progress < partial, 'abandoned hover progress must decay');
  collect(g, 2);
  assert.deepEqual(g.rescues.map(r => r.status), ['waiting', 'waiting', 'aboard']);
  assert.equal(g.cargo, 1);
  assert.equal(g.totalRescued, 1);
  const score = g.score;
  advance(g, 3);
  assert.equal(g.score, score);
  assert.equal(g.totalRescued, 1);
  assert.equal(g.cargo, 1);
});

test('optional deliveries persist and hot extraction settles mission on final base offload', () => {
  const g = game();
  collect(g, 1);
  place(g, g.mission.base);
  advance(g, 0.7);
  assert.equal(g.delivered, 0);
  assert.ok(g.baseProgress > 0);
  place(g, { x: g.mission.base.x + 20, z: g.mission.base.z });
  advance(g, 0.1);
  assert.equal(g.baseProgress, 0);
  const delivery = extract(g);
  assert.equal(delivery.filter(e => e.type === 'delivery').length, 1);
  assert.equal(g.delivered, 1);
  assert.equal(g.cargo, 0);
  assert.equal(g.rescues[1].status, 'safe');
  assert.equal(g.state, 'playing');
  assert.equal(advance(g, 3).filter(e => e.type === 'delivery').length, 0);
  collect(g, 2);
  defeatBoss(g);
  collect(g, 0);
  assert.ok(Math.hypot(g.player.x - g.mission.base.x, g.player.z - g.mission.base.z) > 9);
  assert.equal(g.state, 'playing');
  assert.equal(g.hotExtractionActive, true);
  assert.equal(g.cargo, 2);
  const complete = extract(g);
  assert.equal(g.delivered, 3);
  assert.equal(g.cargo, 0);
  assert.equal(g.state, 'complete');
  assert.equal(complete.filter(e => e.type === 'complete').length, 1);
  assert.ok(g.rescues.every(r => r.status === 'safe'));
  const score = g.score;
  assert.equal(advance(g, 5).length, 0);
  g.completeMission();
  assert.equal(g.score, score, 'completed missions must not repeatedly award the extraction bonus');
});

test('Tempest arrives once at the final rescue and must fall before the last pickup wins', () => {
  const g = game({ stage: MISSIONS.length - 1 });
  for (let index = 0; index < g.rescues.length - 1; index++) {
    while (g.rescues[index].status === 'waiting') {
      if (g.cabinFull) extract(g);
      if (g.rescuedCount === g.totalRescues - 2) {
        const warning = collect(g, index);
        assert.equal(warning.filter(e => e.type === 'bossIncoming').length, 1);
        assert.equal(g.bossSpawned, true);
        assert.equal(g.boss, undefined, 'the warning must precede the boss');
      } else {
        const early = collect(g, index);
        if (g.rescuedCount < g.totalRescues - 1) {
          assert.ok(!early.some(e => e.type === 'bossIncoming'));
          assert.equal(g.bossSpawned, false);
        }
      }
    }
  }
  const events = advance(g, 3.1);
  assert.equal(events.filter(e => e.type === 'bossSpawn').length, 1);
  assert.equal(g.enemies.filter(e => e.type === 'boss').length, 1);
  const boss = g.boss;
  assert.equal(g.target, boss, 'the mission marker should now point to Tempest');
  const final = g.rescues.at(-1);
  place(g, final);
  const blockedEvents = advance(g, 2.1);
  assert.equal(g.state, 'playing');
  assert.equal(g.boss, boss);
  assert.equal(g.bossDefeated, false);
  assert.equal(g.finalRescueLocked, true);
  assert.equal(g.isRescueLocked(final), true);
  assert.equal(g.target, boss);
  assert.equal(g.hoverTarget, undefined);
  assert.equal(final.status, 'waiting');
  assert.equal(final.progress, 0);
  assert.equal(blockedEvents.filter(e => e.type === 'rescue' || e.type === 'complete').length, 0);
  const down = defeatBoss(g).find(e => e.type === 'bossDown');
  assert.equal(down.unlocked, true);
  assert.equal(g.finalRescueLocked, false);
  if (g.cabinFull) extract(g);
  collect(g, g.rescues.length - 1);
  const remainingEvents = extract(g);
  assert.equal(g.state, 'victory');
  assert.equal(g.delivered, g.totalRescues);
  assert.equal(g.cargo, 0);
  assert.ok(g.rescues.every(r => r.status === 'safe'));
  assert.equal(remainingEvents.filter(e => e.type === 'complete' && e.final).length, 1);
  const score = g.score;
  assert.equal(advance(g, 5).length, 0);
  assert.equal(g.score, score);
});

test('upgrades require completed missions, reject unknown or capped choices, and carry campaign progress', () => {
  for (const state of ['briefing', 'playing', 'paused', 'defeat', 'victory']) {
    const g = new FlightGame();
    g.state = state;
    const before = JSON.stringify(g.upgrades);
    assert.equal(g.nextMission('armor'), null, state);
    assert.equal(JSON.stringify(g.upgrades), before);
  }
  const g = game({ pilot: 'kyrie', aircraft: 'airplane', difficulty: 'pilot', upgrades: { armor: 2 }, score: 5400, totalRescued: 3, totalKills: 7 });
  g.state = 'complete';
  g.player.hp = 5;
  g.player.rockets = 0;
  assert.equal(g.nextMission('missing'), null);
  assert.equal(g.nextMission('constructor'), null);
  assert.equal(g.nextMission('armor'), null);
  const next = g.nextMission('guns');
  assert.ok(next instanceof FlightGame);
  assert.equal(next.stage, 1);
  assert.equal(next.state, 'briefing');
  assert.equal(next.pilot, 'kyrie');
  assert.equal(next.aircraft, 'airplane');
  assert.equal(next.difficulty, 'pilot');
  assert.equal(next.score, 5400);
  assert.equal(next.totalRescued, 3);
  assert.equal(next.totalKills, 7);
  assert.deepEqual(next.upgrades, { armor: 2, guns: 1, rotor: 0, rockets: 0 });
  assert.equal(g.upgrades.guns, 0, 'the completed mission remains an immutable progression source');
  assert.equal(next.player.hp, next.player.maxHp);
  assert.equal(next.player.rockets, next.maxRockets);
  const withoutUpgrade = g.nextMission();
  assert.equal(withoutUpgrade.stage, 1);
  assert.equal(withoutUpgrade.aircraft, 'airplane');
  assert.deepEqual(withoutUpgrade.upgrades, g.upgrades);
});

test('pause freezes combat, flight, rescue progress, timers, and damage until resume', () => {
  for (const aircraft of ['helicopter', 'airplane']) {
  const g = game({ aircraft });
  place(g, g.rescues[0]);
  advance(g, 0.4);
  g.spawnEnemy(g.player.x + 15, g.player.z);
  g.player.invulnerable = 0;
  g.player.shieldCd = 8;
  g.shoot(g.player, 0);
  g.pause();
  const before = JSON.stringify(g);
  advance(g, 4, { moveX: 1, firing: true, rocket: true, shield: true });
  g.damage(1000);
  assert.equal(JSON.stringify(g), before);
  g.resume();
  g.tick(DT, { moveX: 1 });
  assert.equal(g.state, 'playing');
  assert.ok(g.time > JSON.parse(before).time);
  assert.ok(g.player.shieldCd < 8);
  }
});

test('a replacement aircraft preserves delivered and aboard passengers; final loss stays stopped', () => {
  for (const aircraft of ['helicopter', 'airplane']) {
  const g = game({ aircraft, lives: 2 });
  collect(g, 0);
  extract(g);
  collect(g, 2);
  g.player.invulnerable = 0;
  g.hazards.push({ x: 0, z: 0, age: 0, delay: 1, life: 2, r: 10 });
  g.shoot(g.player, 0, { enemy: true });
  g.damage(10000);
  assert.equal(g.lives, 1);
  assert.equal(g.state, 'playing');
  assert.deepEqual(g.rescues.map(r => r.status), ['safe', 'waiting', 'aboard']);
  assert.equal(g.delivered, 1);
  assert.equal(g.cargo, 1);
  assert.equal(g.totalRescued, 2);
  assert.equal(g.player.hp, g.player.maxHp);
  if (aircraft === 'airplane') assert.ok(Math.hypot(g.player.vx, g.player.vz) > 0);
  assert.ok(g.player.invulnerable > 0);
  assert.equal(g.hazards.length, 0);
  assert.equal(g.shots.filter(s => s.enemy).length, 0);
  g.player.invulnerable = 0;
  g.damage(10000);
  assert.equal(g.state, 'defeat');
  assert.equal(g.lives, 0);
  g.drainEvents();
  const before = JSON.stringify(g);
  advance(g, 3, { moveX: 1, firing: true });
  assert.equal(JSON.stringify(g), before);
  }
});

test('both aircraft complete ten bosses and all 75 rescues, with victory only on level ten', () => {
  assert.deepEqual(MISSIONS.map(m => missionEvacueeCount(m)), [3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  const upgrades = ['armor', 'guns', 'armor', 'guns', 'rockets', 'rockets', 'rotor', 'rotor', undefined];
  for (const aircraft of ['helicopter', 'airplane']) {
  let g = game({ aircraft }), rescued = 0;
  for (let stage = 0; stage < MISSIONS.length; stage++) {
    assert.equal(g.stage, stage);
    assert.equal(g.aircraft, aircraft);
    const events = [];
    for (let index = g.rescues.length - 1; index >= 0; index--) {
      while (g.rescues[index].status === 'waiting') {
        if (g.cabinFull) events.push(...extract(g));
        if (g.finalRescueLocked) defeatBoss(g);
        events.push(...collect(g, index));
      }
    }
    if (g.state === 'playing' && g.cargo > 0) events.push(...extract(g));
    rescued += g.totalRescues;
    assert.equal(g.totalRescued, rescued);
    assert.equal(g.delivered, g.totalRescues);
    assert.equal(g.cargo, 0);
    assert.equal(events.filter(e => e.type === 'complete').length, 1);
    assert.equal(events.find(e => e.type === 'complete').final, stage === 9);
    if (stage < MISSIONS.length - 1) {
      assert.equal(g.state, 'complete');
      if (stage === 8) assert.ok(Object.values(g.upgrades).every(value => value === 2), 'the ninth transition must work after every upgrade is capped');
      g = g.nextMission(upgrades[stage]);
      assert.ok(g instanceof FlightGame, `level ${stage + 1} must lead to another playable map`);
      assert.equal(g.bossDefeated, false);
      assert.equal(g.bossSpawned, false);
      assert.equal(g.bossWarning, 0);
      g.enemies = [];
      g.spawnClock = Infinity;
      g.player.invulnerable = Infinity;
      g.start();
      g.drainEvents();
    }
  }
  assert.equal(g.state, 'victory');
  assert.equal(g.stage, 9);
  assert.equal(g.totalRescued, 75);
  assert.equal(g.totalKills, 10);
  assert.deepEqual(g.upgrades, { armor: 2, guns: 2, rotor: 2, rockets: 2 });
  assert.equal(g.nextMission(), null);
  assert.equal(g.nextMission('armor'), null);
  assert.equal(g.bossWarning, 0);
  assert.equal(advance(g, 6).length, 0);
  }
});

test('inherited or unknown difficulty names fall back to usable Rookie rules', () => {
  for (const difficulty of ['constructor', '__proto__', 'toString', 'missing']) {
    const g = new FlightGame({ difficulty, aircraft: difficulty });
    assert.equal(g.difficulty, 'rookie', difficulty);
    assert.ok(Number.isFinite(g.rules.damage));
    assert.ok(Number.isFinite(g.lives) && g.lives > 0);
    assert.ok(g.enemies.every(e => Number.isFinite(e.hp) && e.hp > 0));
    assert.equal(g.aircraft, 'helicopter');
  }
});

test('restored upgrade levels are bounded finite integers and cannot corrupt flight', () => {
  const g = game({ upgrades: { armor: -9, guns: Infinity, rotor: NaN, rockets: 99, unknown: 7 } });
  assert.deepEqual(Object.keys(g.upgrades).sort(), ['armor', 'guns', 'rockets', 'rotor']);
  for (const level of Object.values(g.upgrades)) {
    assert.ok(Number.isInteger(level) && level >= 0 && level <= 2);
  }
  assert.equal(g.upgrades.armor, 0);
  assert.equal(g.upgrades.rockets, 2);
  advance(g, 1, { moveX: 1, moveZ: -1, firing: true });
  for (const value of [g.player.x, g.player.z, g.player.hp, g.player.maxHp, g.player.rockets, g.speed]) {
    assert.ok(Number.isFinite(value));
  }
  assert.ok(g.player.hp > 0);
});

test('cursor-directed rockets do not turn toward an off-axis enemy; auto-aim can lock it', () => {
  const g = game();
  place(g, { x: 0, z: 0 });
  const enemy = g.spawnEnemy(20, 0);
  g.weapons(DT, { rocket: true, aimActive: true, aimX: 0, aimZ: -100 });
  const manual = g.shots[0];
  assert.notEqual(manual.homing, enemy.id);
  g.updateShots(0.05);
  assert.ok(Math.abs(manual.x) < 0.01, 'explicit northward aim must stay northward');
  g.shots = [];
  g.player.rocketCd = 0;
  g.weapons(DT, { rocket: true, autoAim: true, aimX: 0, aimZ: -100 });
  assert.equal(g.shots[0].homing, enemy.id);
  assert.ok(g.shots[0].vx > 0);
});

test('a fast shot strikes the nearest intersected enemy regardless of spawn order', () => {
  const g = game();
  place(g, { x: 0, z: 0 });
  const farther = g.spawnEnemy(0, -10);
  const nearer = g.spawnEnemy(0, -6.2);
  g.shoot(g.player, 0, { speed: 125, damage: 14 });
  g.updateShots(0.05);
  assert.equal(nearer.hp, nearer.maxHp - 14);
  assert.equal(farther.hp, farther.maxHp);
  assert.equal(g.shots.length, 0);
});

test('the heavy gunship stays in the playable world when retreating at its edge', () => {
  const g = game({ stage: MISSIONS.length - 1 });
  place(g, { x: WORLD.maxX - 17, z: 0 });
  const boss = g.spawnEnemy(WORLD.maxX - 1, 0, 'boss');
  for (let frame = 0; frame < 300; frame++) {
    g.updateEnemies(DT);
    assert.ok(boss.x >= WORLD.minX && boss.x <= WORLD.maxX, `x=${boss.x}`);
    assert.ok(boss.z >= WORLD.minZ && boss.z <= WORLD.maxZ, `z=${boss.z}`);
  }
});

test('airplanes cruise continuously, turn with bounded bank, and respond to throttle, slow and boost', () => {
  const setup = () => { const g = game({ aircraft: 'airplane' }); place(g, { x: 0, z: 30 }); return g; };
  const cruise = setup();
  advance(cruise, 1);
  const cruiseSpeed = Math.hypot(cruise.player.vx, cruise.player.vz);
  assert.ok(cruise.player.z < 5, 'no movement key is required for forward flight');
  assert.ok(cruiseSpeed > 29 && cruiseSpeed < 33);
  assert.equal(cruise.player.y, 18);
  const slow = setup(), fast = setup(), boost = setup();
  advance(slow, 1, { moveZ: 1 });
  advance(fast, 1, { moveZ: -1 });
  advance(boost, 1, { boost: true });
  assert.ok(Math.hypot(slow.player.vx, slow.player.vz) < cruiseSpeed * 0.8);
  assert.ok(Math.hypot(slow.player.vx, slow.player.vz) > 10, 'slowing must not become hovering');
  assert.ok(Math.hypot(fast.player.vx, fast.player.vz) > cruiseSpeed * 1.15);
  assert.ok(Math.hypot(boost.player.vx, boost.player.vz) > cruiseSpeed * 1.4);
  assert.ok(boost.player.energy < 100);
  const right = setup(), left = setup();
  advance(right, 0.5, { moveX: 1 });
  advance(left, 0.5, { moveX: -1 });
  assert.ok(right.player.angle > 0.5 && right.player.angle < 1.1);
  assert.ok(left.player.angle < -0.5 && left.player.angle > -1.1);
  assert.ok(right.player.bank > 0 && left.player.bank < 0);
  assert.ok(Math.abs(right.player.bank) <= 0.6);
});

test('a plane rescues on a fast fly-through while a helicopter must slow and hover', () => {
  const plane = game({ aircraft: 'airplane' }), helicopter = game();
  for (const g of [plane, helicopter]) {
    const roof = g.rescues[0];
    place(g, { x: roof.x, z: roof.z + 15 });
    Object.assign(g.player, { angle: 0, vz: -31 });
  }
  const events = advance(plane, 0.35);
  advance(helicopter, 0.35, { moveZ: -1 });
  assert.equal(plane.rescues[0].status, 'aboard');
  assert.equal(events.filter(e => e.type === 'rescue').length, 1);
  assert.ok(Math.hypot(plane.player.vx, plane.player.vz) > 25);
  assert.equal(plane.hoverTarget, undefined);
  assert.ok(plane.rescueRadius > helicopter.rescueRadius);
  assert.equal(helicopter.rescues[0].status, 'waiting');
  assert.equal(helicopter.rescues[0].progress, 0);
  advance(helicopter, 2.2);
  assert.equal(helicopter.rescues[0].status, 'aboard');
});

test('plane guns and rocket locks stay in the forward arc without rotating the aircraft toward the cursor', () => {
  const g = game({ aircraft: 'airplane' });
  place(g, { x: 0, z: 0 });
  const rear = g.spawnEnemy(0, 30);
  const front = g.spawnEnemy(4, -30);
  g.weapons(DT, { firing: true, rocket: true, aimActive: true, aimX: 0, aimZ: 100 });
  assert.equal(g.player.angle, 0, 'mouse aiming cannot steer a fixed-wing aircraft');
  for (const shot of g.shots) {
    assert.ok(Math.abs(shot.angle) <= 0.55 + 1e-9);
    assert.ok(shot.vz < 0);
    assert.notEqual(shot.homing, rear.id);
  }
  g.shots = [];
  g.player.fireCd = g.player.rocketCd = 0;
  g.weapons(DT, { firing: true, rocket: true, autoAim: true });
  assert.equal(g.shots.find(s => s.rocket).homing, front.id);
  assert.equal(g.player.angle, 0);
  g.enemies = [rear];
  g.shots = [];
  g.player.rocketCd = 0;
  g.weapons(DT, { rocket: true, autoAim: true });
  assert.equal(g.shots[0].angle, 0);
  assert.notEqual(g.shots[0].homing, rear.id);
});

test('edge assistance keeps planes bounded and gets them unstuck even with an opposing turn command', () => {
  const cases = [
    { x: WORLD.maxX - 0.1, z: 0, angle: Math.PI / 2, turn: 1 },
    { x: WORLD.minX + 0.1, z: 0, angle: -Math.PI / 2, turn: -1 },
    { x: 0, z: WORLD.minZ + 0.1, angle: 0, turn: -1 },
    { x: 0, z: WORLD.maxZ - 0.1, angle: Math.PI, turn: 1 },
    { x: WORLD.minX + 0.1, z: WORLD.minZ + 0.1, angle: -Math.PI / 4, turn: -1 },
    { x: WORLD.maxX - 0.1, z: WORLD.maxZ - 0.1, angle: Math.PI * 0.75, turn: 1 }
  ];
  for (const start of cases) {
    const g = game({ aircraft: 'airplane', upgrades: { rotor: 2 } });
    g.rescues = [];
    place(g, start);
    g.player.angle = start.angle;
    let escaped = false;
    for (let frame = 0; frame < 360; frame++) {
      g.tick(DT, { moveX: start.turn, moveZ: -1, boost: true });
      g.drainEvents();
      const p = g.player;
      assert.ok(Number.isFinite(p.x) && Number.isFinite(p.z));
      assert.ok(p.x >= WORLD.minX && p.x <= WORLD.maxX);
      assert.ok(p.z >= WORLD.minZ && p.z <= WORLD.maxZ);
      if (p.x > WORLD.minX + 8 && p.x < WORLD.maxX - 8 && p.z > WORLD.minZ + 8 && p.z < WORLD.maxZ - 8) escaped = true;
    }
    assert.ok(escaped, `aircraft remained pinned at ${JSON.stringify(start)}`);
  }
});

test('every difficulty and aircraft receives a gentle increase in health, damage and firing cadence by stage', () => {
  assert.deepEqual(MISSIONS.map(m => m.enemies), [4, 5, 6, 7, 8, 9, 10, 11, 12, 13]);
  for (const aircraft of ['helicopter', 'airplane']) {
    for (const difficulty of Object.keys(DIFFICULTIES)) {
      const originalRules = { ...DIFFICULTIES[difficulty] };
      let previous;
      for (let stage = 0; stage < MISSIONS.length; stage++) {
        const g = game({ aircraft, difficulty, stage });
        place(g, { x: 0, z: 0 });
        g.player.invulnerable = 0;
        const hp = g.player.hp;
        g.damage(10);
        const enemy = g.spawnEnemy(0, -30);
        enemy.cd = 0;
        g.time = 8;
        g.updateEnemies(DT);
        assert.ok(g.shots.some(s => s.enemy));
        const current = { hp: enemy.maxHp, damage: hp - g.player.hp, interval: enemy.cd };
        if (previous) {
          assert.ok(current.hp > previous.hp && current.hp < previous.hp * 1.2);
          assert.ok(current.damage > previous.damage && current.damage < previous.damage * 1.15);
          assert.ok(current.interval < previous.interval && current.interval > previous.interval * 0.85);
        }
        previous = current;
      }
      assert.deepEqual(DIFFICULTIES[difficulty], originalRules, 'stage tuning must not mutate shared presets');
    }
  }
});

test('a supply pass repairs and rearms a plane once per approach and permits optional early drop-off', () => {
  const g = game({ aircraft: 'airplane' });
  collect(g, 0);
  Object.assign(g.player, { hp: 40, energy: 20, rockets: 1 });
  place(g, g.mission.base);
  g.updateRescues(DT);
  assert.equal(g.player.hp, 70);
  assert.equal(g.player.energy, 45);
  assert.equal(g.player.rockets, 3);
  assert.equal(g.delivered, 1);
  assert.equal(g.cargo, 0);
  assert.equal(g.state, 'playing');
  const score = g.score;
  for (let frame = 0; frame < 20; frame++) g.updateRescues(DT);
  assert.equal(g.player.hp, 70, 'remaining in the service circle cannot farm repairs every frame');
  assert.equal(g.player.rockets, 3);
  assert.equal(g.score, score);
  place(g, { x: g.mission.base.x + 20, z: g.mission.base.z });
  g.updateRescues(DT);
  place(g, g.mission.base);
  g.updateRescues(DT);
  assert.equal(g.player.hp, 100);
  assert.equal(g.player.rockets, 5);
  assert.equal(g.delivered, 1);
});

test('oversized or invalid frame deltas cannot jump the simulation or corrupt either aircraft', () => {
  for (const aircraft of ['helicopter', 'airplane']) {
    const oversized = game({ aircraft }), bounded = game({ aircraft });
    const input = { moveX: 1, moveZ: -1, firing: true };
    oversized.tick(2, input);
    bounded.tick(0.05, input);
    assert.deepEqual(oversized.player, bounded.player);
    assert.equal(oversized.time, bounded.time);
    oversized.drainEvents();
    const before = JSON.stringify(oversized);
    for (const dt of [0, -1, NaN, Infinity]) oversized.tick(dt, input);
    assert.equal(JSON.stringify(oversized), before);
  }
});
