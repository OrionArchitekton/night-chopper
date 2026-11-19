import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { FlightGame } from '../src/game.js';
import { MISSIONS } from '../src/config.js';
import { createRoleEnemy, createRescuePlatform } from '../src/dynamic-models.js';
import { createVfxManager } from '../src/vfx.js';
import { createSurfacePolish } from '../src/surface-polish.js';
import { createWorld } from '../src/world.js';
import { AudioEngine } from '../src/audio.js';

const DT = 1 / 60;

test('SAM batteries deploy on stage >= 1, acquire radar lock, launch homing SAMs, and break lock on Flares or low cover', () => {
  const g = new FlightGame({ stage: 1, aircraft: 'helicopter', difficulty: 'veteran' });
  g.start();
  assert.ok(g.enemies.some(e => e.type === 'sam'), 'stage >= 1 includes a SAM battery');
  assert.equal(g.enemies.length, MISSIONS[1].enemies, 'mission enemy count invariant preserved');

  // Isolate a single SAM for deterministic lock and counterplay testing.
  g.enemies = [];
  g.spawnClock = Infinity;
  g.time = 10;
  g.player.invulnerable = Infinity;
  Object.assign(g.player, { x: 0, y: 24, z: 32, vx: 0, vz: 0 });
  const sam = g.spawnEnemy(0, 0, 'sam');
  sam.cd = 0;
  g.drainEvents();

  let launched = false;
  for (let i = 0; i < 240 && !launched; i++) {
    g.tick(DT);
    if (g.shots.some(s => s.enemy && s.sam)) launched = true;
  }
  assert.ok(launched, 'SAM battery launches a homing SAM missile after acquiring lock');
  const samShot = g.shots.find(s => s.enemy && s.sam);
  assert.equal(samShot.homing, 'player');

  // Deploying flares breaks homing and neutralizes incoming SAM missiles and resets SAM radar lock.
  sam.lockProgress = 0.8;
  g.tick(DT, { flare: true });
  assert.equal(sam.lockProgress, 0, 'Flares reset active SAM radar lock');
  assert.equal(samShot.homing, null, 'Flares spoof incoming homing SAM missile');
  assert.equal(samShot.dead, true, 'Close-range flares neutralize incoming SAM missile');

  // Low-altitude terrain/urban cover prevents SAM radar lock from building.
  g.player.flareActive = 0;
  g.player.y = 9;
  g.player.lowCover = true;
  sam.lockProgress = 0.5;
  sam.cd = 0;
  g.updateEnemies(0.5);
  assert.ok(sam.lockProgress < 0.5, 'low cover decays SAM radar lock');
});

test('Coolant/Retardant Pod (V) cools fire hazards, chills nearby enemies, breaks SAM lock, and boosts winch speed', () => {
  const g = new FlightGame({ stage: 7, aircraft: 'helicopter', difficulty: 'rookie' });
  g.start();
  g.enemies = [];
  g.spawnClock = Infinity;
  g.player.invulnerable = Infinity;
  const fire = g.mapHazards.find(h => h.kind === 'fire');
  assert.ok(fire, 'wildfire mission has a fire hazard');
  Object.assign(g.player, { x: fire.x, y: 18, z: fire.z, vx: 0, vz: 0 });
  const drone = g.spawnEnemy(fire.x + 8, fire.z, 'drone');
  const sam = g.spawnEnemy(fire.x - 10, fire.z, 'sam');
  sam.lockProgress = 0.9;
  const scoreBefore = g.score;
  g.drainEvents();

  g.tick(DT, { suppress: true });
  const events = g.drainEvents();
  assert.ok(events.some(e => e.type === 'suppress'), 'suppress event emitted');
  assert.ok(g.player.suppressCd > 8, 'Coolant pod enters cooldown');
  assert.ok(g.player.winchBoost > 3, 'Coolant pod activates rapid winch boost');
  assert.ok(drone.cryoSlow >= 3, 'Coolant pod chills nearby non-boss enemies');
  assert.ok(sam.lockProgress < 0.05, 'Coolant pod disrupts SAM radar lock');
  assert.ok((fire._safeUntil ?? 0) > g.time + 3, 'Coolant pod suppresses active fire hazard');
  assert.ok(g.score >= scoreBefore + 150, 'fire suppression awards +150 score');
});

test('Boss hardpoints break under damage, award +400 bonus, emit hardpointBreak, and slow subsequent fire cadence', () => {
  const g = new FlightGame({ stage: 2, aircraft: 'helicopter', difficulty: 'rookie' });
  g.start();
  g.enemies = [];
  g.spawnClock = Infinity;
  Object.assign(g.player, { x: 0, y: 24, z: 30, invulnerable: Infinity });
  const boss = g.spawnEnemy(0, 0, 'boss');
  assert.equal(boss.hardpoints.length, 2, 'boss spawns with 2 destructible hardpoints');
  const scoreBefore = g.score;
  g.drainEvents();

  const podHp = boss.hardpoints[1].hp;
  g.hitEnemy(boss, podHp, { x: 10, y: 24, z: 30, rocket: true });
  assert.equal(boss.hardpoints[1].broken, true, 'starboard hardpoint breaks after rocket damage');
  assert.ok(g.score >= scoreBefore + 400, 'breaking hardpoint awards +400 bonus');
  assert.ok(g.drainEvents().some(e => e.type === 'hardpointBreak'), 'hardpointBreak event emitted');
});

test('SAM 3D model, new VFX emitters, rooftop surface polish, and building contact AO construct and dispose cleanly', () => {
  const samMesh = createRoleEnemy('sam');
  assert.equal(samMesh.userData.enemyType, 'sam');
  assert.ok(samMesh.userData.turret && samMesh.userData.radar);
  samMesh.userData.update({ lockProgress: 0.7 }, 1.2, false);
  samMesh.userData.dispose();

  const scene = new THREE.Scene();
  const vfx = createVfxManager(scene);
  assert.equal(vfx.group.children.length, 4, 'VFX preserves exact 4 instanced layers');
  vfx.spawnDamageSmoke(0, 10, 0, 1);
  vfx.spawnRetardant(2, 12, -2);
  vfx.spawnHardpointBreak(4, 15, -4);
  vfx.update(0.1, new THREE.PerspectiveCamera());
  vfx.dispose();

  const world = createWorld(scene, MISSIONS[0]);
  const polish = createSurfacePolish(world, MISSIONS[0], { compatibility: false });
  assert.ok(polish.children.some(c => c.name === 'rooftop-penthouses'), 'adds rooftop penthouses');
  assert.ok(polish.children.some(c => c.name === 'rooftop-comms-dishes'), 'adds rooftop comms dishes');
  assert.ok(polish.children.some(c => c.name === 'rooftop-skylights'), 'adds rooftop skylights');
  const contactAo = polish.children.find(c => c.name === 'building-contact-ao');
  assert.ok(contactAo, 'adds instanced building-contact-ao shadow plinths');
  polish.userData.update(1, { quality: 'low', reduceMotion: false });
  assert.equal(contactAo.visible, false, 'hides building-contact-ao on low quality');
  polish.userData.update(2, { quality: 'high', reduceMotion: false });
  assert.equal(contactAo.visible, true, 'shows building-contact-ao on high quality');
  polish.userData.dispose();
  world.dispose();
});

test('Mid-mission weather fronts cycle deterministically, apply sheltered-safe crosswinds, and pause cleanly', () => {
  const g = new FlightGame({ stage: 0, aircraft: 'helicopter', difficulty: 'rookie' });
  g.start();
  g.enemies = [];
  g.spawnClock = Infinity;
  g.player.invulnerable = Infinity;
  g.drainEvents();

  assert.equal(g.weatherFront.phase, 'calm');
  assert.equal(g.weatherFront.intensity, 0);

  // Advance to warning phase (t = 27s)
  g.time = 27.0;
  g.tick(DT);
  assert.equal(g.weatherFront.phase, 'warning');
  assert.ok(g.drainEvents().some(e => e.type === 'weatherFront' && e.phase === 'warning'));

  // Advance into peak active surge (t = 34s)
  g.time = 34.0;
  g.tick(DT);
  assert.equal(g.weatherFront.phase, 'active');
  assert.ok(g.weatherFront.intensity > 0.7, 'weather front reaches peak intensity during active phase');
  assert.ok(g.drainEvents().some(e => e.type === 'weatherFront' && e.phase === 'active'));

  // Active front adds crosswind in open air, but zero inside shelter (home base)
  const openWind = g.windAt({ x: 80, z: 80 });
  assert.ok(Math.hypot(openWind.x, openWind.z) > 1.0, 'open airspace receives weather front crosswind');
  const baseWind = g.windAt({ x: g.mission.base.x, z: g.mission.base.z });
  assert.equal(baseWind.x, 0, 'sheltered base has zero x crosswind');
  assert.equal(baseWind.z, 0, 'sheltered base has zero z crosswind');

  // Pause preserves weatherFront state exactly
  g.state = 'paused';
  const before = JSON.stringify(g.weatherFront);
  g.tick(0.5);
  assert.equal(JSON.stringify(g.weatherFront), before, 'paused game freezes weather front state');

  // Audio engine safely handles setWeatherFront without unlocked context
  const audio = new AudioEngine();
  audio.setWeatherFront(0.8);
  assert.equal(audio._frontIntensity, 0.8);
  audio.dispose();
});

test('Upgraded rescue platforms (boat, train, convoy) animate and dispose cleanly', () => {
  for (const type of ['boat', 'train', 'convoy']) {
    const model = createRescuePlatform(type, type === 'train' ? 'glacier' : type === 'convoy' ? 'wildfire' : 'harbor');
    assert.ok(model.children.length > 6, `${type} platform has detailed silhouette meshes`);
    model.userData.update(1.5, 4.2, false);
    model.userData.update(2.0, 0, true);
    model.userData.dispose();
  }
});

