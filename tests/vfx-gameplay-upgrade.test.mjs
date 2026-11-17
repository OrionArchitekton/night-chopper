import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { FlightGame } from '../src/game.js';
import { createVfxManager } from '../src/vfx.js';

const DT = 1 / 60;

function quietGame(options = {}) {
  const g = new FlightGame(options);
  g.enemies = [];
  g.mapHazards = [];
  g.destructibles = [];
  g.spawnClock = Infinity;
  g.start();
  g.drainEvents();
  return g;
}

test('slow wall graze emits scrape without damage while high-speed slam deals scaled damage', () => {
  const g = quietGame({ aircraft: 'helicopter' });
  g.player.invulnerable = 0;
  g.setObstacles([{ x: 0, z: -20, w: 20, d: 8, h: 30 }]);
  Object.assign(g.player, { x: 0, z: -13.5, y: 18, vx: 0, vz: -8 });
  const hpBefore = g.player.hp;
  g.tick(DT, { moveZ: -0.25 });
  const scrapeEvents = g.drainEvents();
  assert.equal(g.player.hp, hpBefore, 'slow graze should slide cleanly without full wall damage');
  assert.ok(scrapeEvents.some(e => e.type === 'scrape'), 'slow graze emits scrape sparks');

  g.player.scrapeCd = 0;
  Object.assign(g.player, { x: 0, z: -13.5, y: 18, vx: 0, vz: -28 });
  g.tick(DT, { moveZ: -1, boost: true });
  assert.ok(g.player.hp < hpBefore, 'high-speed head-on impact still deals damage');
});

test('boost activation near incoming fire triggers timed EVADE countermeasure', () => {
  const g = quietGame({ aircraft: 'helicopter' });
  g.player.invulnerable = 0;
  Object.assign(g.player, { x: 0, z: 0, y: 18, energy: 100 });
  g.shoot(g.player, 0, { enemy: true, speed: 30, damage: 15 });
  // Place enemy shot 9 m away within evade detection and clear radius
  Object.assign(g.shots[0], { x: 0, z: -9, y: 18 });
  const scoreBefore = g.score;
  g.tick(DT, { moveZ: -1, boost: true });
  const events = g.drainEvents();
  assert.ok(events.some(e => e.type === 'evade' && e.text === 'EVADE +100'));
  assert.ok(g.score >= scoreBefore + 100);
  assert.ok(g.player.evadeTimer > 0);
  assert.ok(g.player.evadeCd > 2);
  assert.equal(g.shots.filter(s => s.enemy && !s.dead).length, 0, 'immediate incoming shot within 12 m is dodged/cleared');
});

test('pilot weapon differentiation and combo overdrive scale speed, crit tracers, and flank crits', () => {
  const niko = quietGame({ pilot: 'niko' });
  const nikoShots = [];
  for (let i = 0; i < 4; i++) {
    niko.player.fireCd = 0;
    niko.weapons(DT, { firing: true });
    nikoShots.push(niko.shots.at(-1));
  }
  assert.equal(nikoShots[0].crit, false);
  assert.equal(nikoShots[3].crit, true, 'Niko fires a heavy crit tracer every 4th burst');

  const kyrie = quietGame({ pilot: 'kyrie' });
  kyrie.combo = 6;
  kyrie.weapons(DT, { firing: true });
  const kyrieShot = kyrie.shots.at(-1);
  assert.equal(kyrieShot.rail, true);
  assert.equal(kyrieShot.overdrive, true);
  assert.ok(kyrieShot.speed > 170);

  const escort = kyrie.spawnEnemy(20, 0, 'shield');
  escort.shieldAngle = 0;
  const hpStart = escort.hp;
  kyrie.hitEnemy(escort, 10, { x: 20, z: 30 });
  assert.equal(escort.hp, hpStart - 17.5, 'rear flank strike on shield drone deals 1.75x crit damage');
  assert.ok(kyrie.drainEvents().some(e => e.type === 'crit' && e.text === 'FLANK CRIT'));
});

test('destructible explosive canisters detonate via weapon fire and damage surrounding enemies', () => {
  const g = quietGame();
  const canister = { id: 901, x: 0, y: 17.5, z: -20, r: 2.2, kind: 'fuel', dead: false };
  const foe = g.spawnEnemy(6, -20, 'bomber');
  const hpBefore = foe.hp;
  g.destructibles = [canister];
  g.player.x = 0;
  g.player.z = 0;
  g.player.y = 17.5;
  g.shoot(g.player, 0, { speed: 125, damage: 14 });
  g.updateShots(0.25);
  const events = g.drainEvents();
  assert.equal(canister.dead, true);
  assert.ok(events.some(e => e.type === 'chainBlast'));
  assert.equal(foe.dead, true);
  assert.equal(g.score, 380, 'canister (+150) + bomber kill (+230) awarded');
});

test('non-custom Phase 2 boss uses bespoke signature abilityCd without altering stock cd volleys', () => {
  const g = quietGame({ stage: 2 }); // Blackout (stage 2, non-custom)
  Object.assign(g.player, { x: 0, z: 0, invulnerable: Infinity });
  const boss = g.spawnEnemy(0, -40, 'boss');
  assert.equal(boss.name, 'Blackout');
  boss.hp = boss.maxHp * 0.4;
  boss.cd = 10;
  boss.abilityCd = 0.01;
  g.updateEnemies(0.05);
  const shots = g.shots.filter(s => s.enemy);
  assert.equal(shots.length, 8, 'Blackout Phase 2 Ring Barrage emits 8 radial projectiles');
});

test('active wingmate provides tracer support and supply drop without breaking relay contract', () => {
  const g = quietGame({ stage: 1, pilot: 'niko' });
  assert.ok(g.relay);
  const foe = g.spawnEnemy(g.relay.rendezvous.x + 12, g.relay.rendezvous.z, 'drone');
  Object.assign(g.player, g.relay.rendezvous);
  g.tick(DT);
  g.relay.phase = 'mark';
  g.relay.fireCd = 0;
  g.tick(DT);
  assert.ok(g.shots.some(s => s.wingmate && !s.enemy), 'wingmate fires friendly tracer at nearby drone');
  assert.ok(g.pickups.length >= 1, 'wingmate deploys a tactical supply pickup on mark phase');
  assert.ok(g.drainEvents().some(e => e.type === 'pickupDrop'));
  assert.ok(foe.hp <= foe.maxHp);
});

test('squad extraction awards multi-passenger bonus and reloads supplies cleanly', () => {
  const g = quietGame({ stage: 1 });
  g.rescues[0].status = 'aboard';
  g.rescues[1].status = 'aboard';
  g.cargo = 2;
  g.player.hp = 50;
  g.player.rockets = 2;
  g.updateRescues(1.25);
  const ev = g.drainEvents().find(e => e.type === 'delivery');
  assert.equal(ev.count, 2);
  assert.equal(ev.squadBonus, 150);
  assert.equal(g.score, 2 * 500 + 150);
  assert.ok(g.player.hp > 50);
  assert.equal(g.player.rockets, 3);
});

test('createVfxManager spawns, updates, clears, and disposes cleanly', () => {
  const scene = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(50, 1, 0.1, 200);
  const vfx = createVfxManager(scene, { compatibility: false });
  vfx.spawnExplosion(0, 18, 0, true, '#ff9d52');
  vfx.spawnMuzzle(2, 18, -2, 0, true);
  vfx.spawnRocketTrail(4, 18, -4, 'high');
  vfx.spawnScrape(1, 18, 1);
  vfx.spawnEvade(0, 18, 0);
  vfx.update(0.016, cam);
  const [spriteMesh, , ringMesh] = vfx.group.children;
  assert.ok(spriteMesh.count > 0);
  assert.ok(ringMesh.count > 0);
  vfx.clear();
  assert.equal(spriteMesh.count, 0);
  vfx.dispose();
  assert.equal(vfx.group.parent, null);
});
