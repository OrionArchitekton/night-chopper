import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { MISSIONS } from '../src/config.js';
import { FlightGame } from '../src/game.js';
import { FlightView } from '../src/view.js';

function sortie(stage = 0, aircraft = 'helicopter', accept = true) {
  const game = new FlightGame({ stage, aircraft });
  game.chooseApproachContract();
  if (accept) game.acceptContract();
  game.start();
  return game;
}
function place(game, waypoint, altitude = waypoint.y) {
  Object.assign(game.player, { x: waypoint.x, z: waypoint.z, y: altitude, vx: waypoint.vx || 0, vz: waypoint.vz || 0, vy: 0 });
  game.updateRescues(1 / 60);
}
function collect(game, site) {
  for (let i = 0; i < 115; i++) place(game, site, game.pickupAltitude(site));
}

test('all ten route cards point to distinct, existing landmarks and give aircraft-specific pickup instructions', () => {
  const titles = new Set();
  for (const [stage, mission] of MISSIONS.entries()) {
    const helicopter = sortie(stage), airplane = sortie(stage, 'airplane');
    const route = helicopter.contract;
    titles.add(route.title);
    assert.ok((mission.shelterGroups || mission.sites)[route.siteIndex]);
    assert.match(route.description, /winch/);
    assert.match(airplane.contract.description, /skyhook/);
    const [a, b] = route.gates;
    assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > route.radius * 2);
    assert.ok(Math.abs(a.y - b.y) > route.tolerance * 2);
  }
  assert.equal(titles.size, 10);
});

test('gates enforce order, height, horizontal radius, pause and re-entry', () => {
  const game = sortie();
  const [a, b] = game.contract.gates;
  place(game, b);
  place(game, a, a.y + game.contract.tolerance + 1);
  place(game, { ...a, x: a.x + game.contract.radius + 1 });
  assert.equal(game.contract.progress, 0);
  place(game, a); place(game, a);
  assert.equal(game.contract.progress, 1);
  game.pause();
  place(game, b);
  assert.equal(game.contract.progress, 1);
  game.resume();
  place(game, b);
  assert.equal(game.contract.progress, 2);
  assert.equal(game.target, game.rescues[game.contract.siteIndex]);
});

test('skipping or picking up early preserves the ordinary passenger and baseline score', () => {
  for (const aircraft of ['helicopter', 'airplane']) {
    const early = sortie(0, aircraft), skipped = sortie(0, aircraft, false);
    const stock = new FlightGame({ aircraft }); stock.start();
    for (const game of [early, skipped, stock]) collect(game, game.rescues[1]);
    assert.equal(early.contract.status, 'incomplete');
    assert.equal(skipped.contract.status, 'skipped');
    assert.equal(early.totalRescued, 1);
    assert.equal(early.score, stock.score); assert.equal(skipped.score, stock.score);
  }
});

test('only the specified survivor pays once and a locked last survivor keeps the boss waypoint', () => {
  const game = sortie(0, 'airplane');
  for (const gate of game.contract.gates) place(game, gate);
  const target = game.rescues[game.contract.siteIndex];
  for (const site of game.rescues.filter(r => r !== target)) collect(game, site);
  assert.equal(game.contract.progress, 2);
  assert.ok(game.finalRescueLocked);
  const boss = game.boss || game.spawnEnemy(30, 30, 'boss');
  assert.equal(game.target, boss);
  collect(game, target);
  assert.equal(target.status, 'waiting');
  game.hitEnemy(boss, boss.hp);
  collect(game, target);
  collect(game, target);
  const rewards = game.drainEvents().filter(e => e.type === 'contractComplete');
  assert.deepEqual(rewards.map(e => e.reward), [300]);
  assert.equal(game.contract.status, 'complete');
  assert.equal(game.hotExtractionActive, true);
  place(game, game.mission.base, 12);
  assert.equal(game.state, 'complete');
  assert.equal(game.nextMission().contract.status, 'skipped');
});

test('a replacement restarts the approach and the optional cable and default contract are independently selectable', () => {
  const game = sortie();
  place(game, game.contract.gates[0]);
  game.player.invulnerable = 0;
  game.damage(2000);
  assert.equal(game.contract.progress, 0);
  const frostline = new FlightGame({ stage: 4 });
  frostline.enableCableRescue();
  frostline.chooseApproachContract();
  assert.equal(frostline.cableRescue, frostline.rescues[2]);
  assert.notEqual(frostline.approachOffer.siteIndex, frostline.cableRescue.index);
  assert.equal(new FlightGame({ stage: 4 }).contract.type, 'clean-pair');
});

test('the approach reuses one optional mesh as the waypoint changes and disposes it at teardown', () => {
  const game = sortie(), view = { game, menu: false, dynamic: new THREE.Group() };
  const draw = () => FlightView.prototype.updateSignalMarker.call(view);
  draw();
  const marker = view.signalMarker;
  for (const gate of game.contract.gates) {
    assert.deepEqual(marker.position.toArray(), [gate.x, gate.y, gate.z]);
    place(game, gate); draw();
    assert.equal(view.signalMarker, marker);
  }
  assert.equal(marker.visible, false);
  let disposed = 0;
  for (const obj of [marker.material, marker.geometry]) obj.addEventListener('dispose', () => disposed++);
  FlightView.prototype.clearMissionModels.call(view);
  assert.equal(disposed, 2);
});
