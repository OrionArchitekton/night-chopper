import test from 'node:test';
import assert from 'node:assert/strict';
import { FlightGame } from '../src/game.js';
import { CONTRACT_REWARD } from '../src/rescue-contract.js';

function startHarbor(aircraft, accept = true) {
  const game = new FlightGame({ aircraft });
  game.chooseEvacuationContract();
  if (accept) game.acceptContract();
  game.start();
  return game;
}

// Isolate the normal winch/skyhook and pad triggers, with combat covered by the campaign smoke.
function pickup(game, site) {
  Object.assign(game.player, {
    x: site.x, y: game.pickupAltitude(site), z: site.z,
    vx: site.vx, vy: 0, vz: site.vz
  });
  game.updateRescues(1.8);
}

function inspectPad(game, { height = 18, speed = 0, dt = 1.25, offset = 0 } = {}) {
  const base = game.mission.base;
  Object.assign(game.player, { x: base.x + offset, y: height, z: base.z, vx: speed, vz: 0 });
  game.updateRescues(dt);
}

function clearBoss(game) {
  const boss = game.boss || game.spawnEnemy(60, -60, 'boss');
  game.hitEnemy(boss, boss.hp);
}

for (const aircraft of ['helicopter', 'airplane']) {
  test(`${aircraft}: named passenger must reach a qualifying pad visit, and pays once`, () => {
    const game = startHarbor(aircraft);
    const target = game.rescues[game.contract.siteIndex];
    const other = game.rescues.find(site => site !== target && !site.platform);
    assert.equal(game.contract.type, 'critical-evacuation');
    assert.equal(target.platform, undefined);

    inspectPad(game);
    pickup(game, other);
    inspectPad(game);
    assert.deepEqual([game.score, game.delivered, game.contract.progress], [1200, 1, 0]);

    pickup(game, target);
    assert.equal(target.status, 'aboard');
    assert.equal(game.target, game.mission.base);
    game.deliverCargo(); // Cargo cannot be handed off while still at the roof.
    assert.equal(game.score, 1900);
    assert.equal(game.contract.progress, 1);
    inspectPad(game, { height: 30 });
    if (aircraft === 'helicopter') {
      inspectPad(game, { speed: 12 });
      inspectPad(game, { dt: 0.75 });
    } else {
      inspectPad(game, { offset: 15 });
    }
    assert.equal(game.cargo, 1);
    game.pause();
    inspectPad(game);
    assert.equal(game.score, 1900);
    game.resume();
    inspectPad(game, { dt: 0.5, speed: aircraft === 'airplane' ? 28 : 0 });
    assert.deepEqual([target.status, game.contract.status, game.cargo, game.delivered],
      ['safe', 'complete', 0, 2]);
    assert.equal(game.score, 2650 + CONTRACT_REWARD);
    game.pause();
    game.resume();
    inspectPad(game);
    inspectPad(game, { offset: 25 });
    inspectPad(game);
    const events = game.drainEvents();
    assert.deepEqual(events.filter(e => e.type === 'delivery').map(e => e.count), [1, 1]);
    assert.deepEqual(events.filter(e => e.type === 'contractComplete').map(e => e.reward), [CONTRACT_REWARD]);
    assert.equal(game.score, 2650 + CONTRACT_REWARD);
  });

  test(`${aircraft}: mixed cargo pays for both survivors and one evacuation`, () => {
    const game = startHarbor(aircraft);
    for (const site of game.rescues.filter(site => !site.platform)) pickup(game, site);
    assert.equal(game.contract.status, 'active');
    assert.equal(game.cargo, 2);
    inspectPad(game);
    inspectPad(game);
    assert.equal(game.score, 2 * (700 + 500) + 150 + CONTRACT_REWARD);
    assert.equal(game.delivered, 2);
    const events = game.drainEvents();
    assert.deepEqual(events.filter(e => e.type === 'delivery').map(e => [e.count, e.squadBonus]), [[2, 150]]);
    assert.equal(events.filter(e => e.type === 'contractComplete').length, 1);
  });

  test(`${aircraft}: replacement spawn with Mara aboard preserves cargo pay without completing her return`, () => {
    const game = startHarbor(aircraft);
    pickup(game, game.rescues[game.contract.siteIndex]);
    game.player.invulnerable = 0;
    game.damage(10000);
    assert.equal(game.state, 'playing');
    assert.equal(game.cargo, 1);
    assert.equal(game.player.x, game.mission.base.x);
    assert.equal(game.player.z, game.mission.base.z);
    game.updateRescues(1.25);
    assert.equal(game.delivered, 1);
    assert.equal(game.score, 1200);
    assert.equal(game.contract.status, 'incomplete');
    inspectPad(game, { offset: 25 });
    inspectPad(game);
    assert.equal(game.drainEvents().filter(e => e.type === 'contractComplete').length, 0);
  });

  test(`${aircraft}: final pickup away from base enters hot exfil rather than auto-completing`, () => {
    for (const targetLast of [false, true]) {
      const game = startHarbor(aircraft);
      const target = game.rescues[game.contract.siteIndex];
      const others = game.rescues.filter(site => site !== target);
      const order = targetLast ? [...others, target] : [target, ...others];
      const [first, second, final] = order;
      pickup(game, first);
      pickup(game, second);
      pickup(game, final);
      assert.equal(final.status, 'waiting');
      assert.equal(game.finalRescueLocked, true);
      clearBoss(game);
      pickup(game, final);
      assert.equal(game.state, 'playing');
      assert.equal(game.hotExtractionActive, true);
      assert.equal(game.contract.status, 'active');
      assert.equal(game.delivered, 0);
      assert.equal(game.cargo, 3);
      inspectPad(game);
      assert.deepEqual([game.state, game.cargo, game.delivered, game.contract.status],
        ['complete', 0, 3, 'complete']);
      assert.equal(game.drainEvents().filter(e => e.type === 'contractComplete').length, 1);
      assert.equal(game.nextMission('armor').stage, 1);
    }
  });

  test(`${aircraft}: selecting and launching without acceptance leaves standard rewards`, () => {
    const game = startHarbor(aircraft, false);
    const target = game.rescues[game.contract.siteIndex];
    game.acceptContract(); // The choice closed when the mission started.
    pickup(game, target);
    inspectPad(game);
    assert.equal(game.score, 1200);
    assert.equal(game.contract.status, 'skipped');
  });
}

test('a replacement helicopter can fly out with Mara before unloading and return for the handoff', () => {
  const game = startHarbor('helicopter');
  pickup(game, game.rescues[game.contract.siteIndex]);
  game.player.invulnerable = 0;
  game.damage(10000);
  const base = game.mission.base;
  for (let frame = 0; frame < 45; frame++) game.tick(1 / 60, { moveX: 1 });
  assert.ok(game.player.x - base.x > 12);
  assert.equal(game.cargo, 1);
  assert.equal(game.contract.status, 'active');
  for (let frame = 0; frame < 240 && game.cargo; frame++) {
    const moveX = Math.max(-1, Math.min(1, (base.x - game.player.x) / 8));
    game.tick(1 / 60, { moveX });
  }
  assert.equal(game.score, 1200 + CONTRACT_REWARD);
  assert.equal(game.contract.status, 'complete');
  assert.equal(game.drainEvents().filter(e => e.type === 'contractComplete').length, 1);
});

test('evacuation is a Harbor-only alternative to its existing clean-pair offer', () => {
  const defaultHarbor = new FlightGame();
  defaultHarbor.acceptContract();
  assert.equal(defaultHarbor.contract.type, 'clean-pair');
  for (let stage = 1; stage < 10; stage++) {
    const game = new FlightGame({ stage });
    const standard = game.contract;
    game.chooseEvacuationContract();
    assert.equal(game.contract, standard);
  }
});
