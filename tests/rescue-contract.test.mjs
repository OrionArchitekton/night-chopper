import test from 'node:test';
import assert from 'node:assert/strict';
import { MISSIONS } from '../src/config.js';
import { FlightGame } from '../src/game.js';
import { CONTRACT_REWARD, createRescueContract } from '../src/rescue-contract.js';

function sortie(options = {}, accept = true) {
  const game = new FlightGame(options);
  if (accept) game.acceptContract();
  game.start();
  return game;
}

// Place the craft, then let the stock pickup code judge speed, radius, damage and boss locks.
function attempt(game, rescue) {
  Object.assign(game.player, { x: rescue.x, z: rescue.z, vx: rescue.vx, vz: rescue.vz });
  game.updateRescues(1.8);
}

function hit(game) {
  game.player.invulnerable = 0;
  game.damage(10);
}

test('each aircraft gets both offers, and perfect requires a traversable moving route', () => {
  for (const aircraft of ['helicopter', 'airplane']) {
    const offers = MISSIONS.map(mission => createRescueContract(mission, aircraft));
    assert.equal(offers.filter(offer => offer.type === 'clean-pair').length, 5);
    assert.equal(offers.filter(offer => offer.type === 'perfect-platform').length, 5);
  }
  for (const sites of [[], [{}], [{ platform: { speed: 6, path: [{x: 2, z: 2}] } }]]) {
    assert.equal(createRescueContract({ index: 1, sites }, 'airplane').type, 'clean-pair');
  }
  assert.equal(createRescueContract(MISSIONS[1], 'unsupported').type, 'clean-pair');
});

test('a real hit resets a clean pair; shield, pause and enemy kills leave progress intact', () => {
  const game = sortie();
  const [first, second, last] = game.rescues;
  attempt(game, first);
  assert.equal(game.score, 700);
  game.pause();
  attempt(game, second);
  hit(game);
  assert.equal(game.contract.progress, 1);
  game.resume();
  game.player.shield = 1;
  hit(game);
  assert.equal(game.contract.progress, 1);
  game.player.shield = 0;
  hit(game);
  assert.equal(game.contract.progress, 0);
  assert.equal(game.drainEvents().filter(e => e.type === 'contractReset').length, 1);
  attempt(game, second);
  assert.equal(game.contract.progress, 1);
  attempt(game, last);
  assert.equal(last.status, 'waiting', 'the last pickup is boss gated');
  const boss = game.spawnEnemy(60, -60, 'boss');
  game.hitEnemy(boss, boss.hp);
  assert.equal(game.combo, 1);
  attempt(game, last);
  assert.equal(game.contract.status, 'complete');
  assert.equal(game.hotExtractionActive, true);
  Object.assign(game.player, { x: game.mission.base.x, y: 12, z: game.mission.base.z, vx: 0, vz: 0 });
  game.updateRescues(1.25);
  assert.equal(game.state, 'complete');
  assert.equal(game.combo, 1);
  assert.equal(game.drainEvents().filter(e => e.type === 'contractComplete').length, 1);
  const score = game.score;
  game.completeMission();
  attempt(game, last);
  assert.equal(game.score, score);
  const next = game.nextMission('armor');
  assert.equal(next.score, score);
  assert.equal(next.upgrades.armor, 1);
  assert.equal(next.contract.progress, 0);
  assert.equal(next.contract.status, 'skipped');
});

test('precision pays once on top of the stock 700 + 250 for either aircraft', () => {
  for (const aircraft of ['helicopter', 'airplane']) {
    for (const accepted of [false, true]) {
      const game = sortie({stage: 1, aircraft}, accepted);
      game.acceptContract(); // too late to change the choice
      const train = game.rescues.find(site => site.platform);
      attempt(game, train);
      attempt(game, train);
      const expected = accepted ? 'complete' : 'skipped';
      assert.equal(game.contract.status, expected);
      assert.equal(game.score, 950 + (accepted ? CONTRACT_REWARD : 0));
      assert.equal(game.missionPerfectRescues, 1);
      assert.equal(game.combo, 0);
    }
  }
});

test('an ordinary moving pickup leaves precision incomplete without blocking upgrades', () => {
  const game = sortie({stage: 1, aircraft: 'airplane'});
  const train = game.rescues.find(site => site.platform);
  hit(game); // too recent for an airborne perfect
  attempt(game, train);
  assert.equal(game.score, 700);
  assert.equal(game.contract.progress, 0);
  const boss = game.spawnEnemy(60, -60, 'boss');
  game.hitEnemy(boss, boss.hp);
  for (const site of game.rescues.filter(site => site.status === 'waiting')) attempt(game, site);
  assert.equal(game.hotExtractionActive, true);
  Object.assign(game.player, { x: game.mission.base.x, y: 12, z: game.mission.base.z, vx: 0, vz: 0 });
  game.updateRescues(0.1);
  assert.equal(game.state, 'complete');
  assert.equal(game.contract.status, 'incomplete');
  assert.equal(game.nextMission('rotor').upgrades.rotor, 1);
});

test('defeat closes an active contract and retry from entry starts with a fresh offer', () => {
  const entry = { score: 6000, lives: 1, aircraft: 'airplane' };
  const game = sortie(entry);
  attempt(game, game.rescues[0]);
  game.player.invulnerable = 0;
  game.damage(1000);
  assert.equal(game.state, 'defeat');
  assert.equal(game.contract.status, 'incomplete');
  const retry = new FlightGame(entry);
  assert.equal(retry.score, entry.score);
  assert.equal(retry.contract.status, 'skipped');
  assert.equal(retry.contract.progress, 0);
});

test('a paid sortie cannot bank its bonus again through defeat and retry', () => {
  const entry = {score: 6000, lives: 1, aircraft: 'airplane'};
  const first = sortie(entry);
  attempt(first, first.rescues[0]);
  attempt(first, first.rescues[1]);
  assert.equal(first.score, entry.score + 1400 + CONTRACT_REWARD);
  first.player.invulnerable = 0;
  first.damage(1000);
  assert.equal(first.state, 'defeat');
  assert.equal(first.contract.status, 'complete');

  // The retry button reconstructs the sortie from its saved entry totals.
  const retry = sortie(entry);
  attempt(retry, retry.rescues[0]);
  attempt(retry, retry.rescues[1]);
  assert.equal(retry.contract.status, 'complete');
  assert.equal(retry.score, first.score);
});
