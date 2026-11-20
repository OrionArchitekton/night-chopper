import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { FlightGame } from '../src/game.js';
import { readProgress, recordMission, recordEndless } from '../src/progress.js';
import { createVfx } from '../src/vfx.js';
import { createFlightEffects } from '../src/flight-effects.js';
import { createWorld } from '../src/world.js';
import { AudioEngine } from '../src/audio.js';
import { MISSIONS } from '../src/config.js';

test('Wave 3 searchlights: sweeping beam spots player above low cover and flares break lock', () => {
  const game = new FlightGame({ stage: 0, aircraft: 'helicopter' });
  game.start();
  assert.ok(Array.isArray(game.searchlights) && game.searchlights.length >= 2, 'stage spawns ground searchlights');
  const light = game.searchlights[0];
  const beamX = light.x + Math.sin(light.angle) * 8;
  const beamZ = light.z - Math.cos(light.angle) * 8;
  game.player.x = beamX;
  game.player.z = beamZ;
  game.player.y = 20;
  game.player.lowCover = false;
  game.updateSearchlights(0.05);
  assert.ok(game.player.spotted > 0, 'player in active searchlight beam is spotted');
  const events = game.drainEvents();
  assert.ok(events.some(e => e.type === 'spotted'));

  // Activating flare clears spotted & radarJammed
  game.radarJammed = 2.5;
  game.player.flareCd = 0;
  game.weapons(0.02, { flare: true });
  assert.equal(game.player.spotted, 0, 'flare clears searchlight spotted lock');
  assert.equal(game.radarJammed, 0, 'flare clears radar jam');

  // Blackout Grid mutator spawns 4 searchlights and doctrine cycling returns { doctrine, name }
  const gridGame = new FlightGame({ stage: 0, aircraft: 'helicopter', mutator: 'blackout_grid' });
  assert.equal(gridGame.searchlights.length, 4, 'blackout_grid spawns 4 ground searchlights');
  const nextDoc = gridGame.cycleWingmateDoctrine();
  assert.equal(typeof nextDoc.doctrine, 'string');
  assert.equal(typeof nextDoc.name, 'string');
});

test('Wave 3 boss signatures: Blackout jams radar and Borealis drains cryo energy', () => {
  const blackoutGame = new FlightGame({ stage: 2, aircraft: 'helicopter' });
  blackoutGame.start();
  const blackout = blackoutGame.spawnEnemy(0, -25, 'boss');
  blackout.name = 'Blackout';
  blackoutGame.triggerBossSignature(blackout, 0, 0, blackoutGame.player);
  assert.ok(blackoutGame.radarJammed > 2, 'Blackout signature triggers radarJammed');
  const blackoutEvents = blackoutGame.drainEvents();
  assert.ok(blackoutEvents.some(e => e.type === 'radarJam'));
  assert.ok(blackoutEvents.some(e => e.type === 'bossSignature' && e.kind === 'emp'));

  // Shattering a hardpoint clears radarJam early
  blackout.hardpoints = [{ id: 'emitter', hp: 10, maxHp: 10, dead: false }];
  blackoutGame.hitEnemy(blackout, 50, { x: blackout.x, y: blackout.y, z: blackout.z });
  assert.equal(blackoutGame.radarJammed, 0, 'breaking boss hardpoint clears EMP jam');

  const borealisGame = new FlightGame({ stage: 8, aircraft: 'helicopter' });
  borealisGame.start();
  const borealis = borealisGame.spawnEnemy(borealisGame.player.x, borealisGame.player.z - 20, 'boss');
  borealis.name = 'Borealis';
  borealisGame.player.energy = 80;
  borealisGame.player.shield = 0;
  borealisGame.triggerBossSignature(borealis, Math.PI, 0, borealisGame.player);
  assert.ok(borealisGame.player.energy < 80, 'Borealis cryo pulse drains boost energy when unshielded');
});

test('Wave 3 gameplay: Hot-Zone rescue awards +150, hover freezes combo decay, and cargo adds inertia', () => {
  const game = new FlightGame({ stage: 0, aircraft: 'helicopter' });
  game.start();
  const site = game.rescues[0];
  game.player.x = site.x;
  game.player.y = site.y + 5;
  game.player.z = site.z;
  game.combo = 4;
  game.comboTime = 1.2;

  // Hovering freezes comboTime decay
  game.tick(0.05, {});
  assert.equal(game.comboTime, 1.2, 'active winch hover preserves comboTime');

  // Enemy nearby triggers Hot-Zone +150 bonus
  game.spawnEnemy(site.x + 12, site.z, 'chaser');
  site.progress = 0.99;
  const beforeScore = game.score;
  game.updateRescues(0.1, { x: game.player.x, y: game.player.y, z: game.player.z });
  const events = game.drainEvents();
  const rescueEv = events.find(e => e.type === 'rescue');
  assert.ok(rescueEv?.hotZone, 'nearby threat classifies extraction as Hot-Zone');
  assert.equal(game.hotZoneRescues, 1);
  assert.ok(game.score >= beforeScore + 850, 'base +700 plus +150 Hot-Zone bonus');

  // Heavy cargo slows horizontal response smoothly
  const emptyGame = new FlightGame({ stage: 0, aircraft: 'helicopter' });
  emptyGame.start();
  emptyGame.cargo = 0;
  emptyGame.updateFlight(0.05, { moveX: 1, moveZ: 0 });
  const lightVx = emptyGame.player.vx;

  const loadedGame = new FlightGame({ stage: 0, aircraft: 'helicopter' });
  loadedGame.start();
  loadedGame.cargo = 3;
  loadedGame.updateFlight(0.05, { moveX: 1, moveZ: 0 });
  const heavyVx = loadedGame.player.vx;
  assert.ok(heavyVx < lightVx, `cargo >= 2 adds noticeable inertia (${heavyVx} < ${lightVx})`);
});

test('Wave 3 debrief & Endless Night-Shift: computes accuracy/rank and escalates endless waves', () => {
  const game = new FlightGame({ stage: 0, aircraft: 'helicopter', endless: true });
  game.start();
  game.shotsFired = 10;
  game.shotsHit = 8;
  game.hotZoneRescues = 2;
  game.samIntercepts = 2;
  game.missionPerfectRescues = 2;
  const stats = game.stats;
  assert.equal(stats.accuracy, 80);
  assert.equal(stats.rank, 'S');

  // Clearing all rescues in endless advances wave instead of ending mission
  game.bossDefeated = true;
  for (const r of game.rescues) r.status = 'aboard';
  game.completeMission();
  assert.equal(game.state, 'playing');
  assert.equal(game.wave, 2);
  assert.ok(game.rescues.every(r => r.status === 'waiting'));
  const events = game.drainEvents();
  assert.ok(events.some(e => e.type === 'endlessWave' && e.wave === 2));
});

test('Wave 3 persistence: unlocks Ace livery on S rank / Wave 3 and records endless bests', () => {
  const clean = readProgress({ aceUnlocked: false, livery: 'ace', endless: { bestWave: '4', bestScore: 12000 } });
  assert.equal(clean.aceUnlocked, false);
  assert.equal(clean.livery, 'stock', 'ace livery cannot be selected before unlock');
  assert.deepEqual(clean.endless, { bestWave: 4, bestScore: 12000 });

  recordMission(clean, {
    state: 'complete',
    stage: 0,
    aircraft: 'helicopter',
    difficulty: 'rookie',
    score: 9500,
    upgrades: { armor: 1, guns: 0, rotor: 0, rockets: 0 },
    stats: { medal: 3, score: 9500, time: 110, perfectRescues: 2, rank: 'S' }
  });
  assert.equal(clean.aceUnlocked, true, 'S-rank sortie unlocks Ace Gold finish');

  const endlessProg = readProgress();
  recordEndless(endlessProg, { endless: true, wave: 3, score: 15000 });
  assert.deepEqual(endlessProg.endless, { bestWave: 3, bestScore: 15000 });
  assert.equal(endlessProg.aceUnlocked, true);
});

test('Wave 3 VFX, Mist & Audio: pooled ricochet/flare/hardpoint VFX, valley-mist parting, and threat audio', () => {
  const scene = new THREE.Scene();
  const vfx = createVfx(scene);
  assert.doesNotThrow(() => {
    vfx.spawnRicochet(0, 18, 0, '#9ee2ff');
    vfx.spawnShockwave(0, 18, 0, '#7fe7ff', 22);
    vfx.spawnRescueFlare(4, 2, -6, true);
    vfx.spawnHardpointDamage(-4, 18, -10);
    vfx.update(0.016, new THREE.PerspectiveCamera());
  });
  vfx.dispose();

  const world = createWorld(scene, MISSIONS[0]);
  const fx = createFlightEffects(scene);
  fx.userData.setWorld(MISSIONS[0], world);
  assert.ok(fx.userData.mist, 'valley-mist pool initialized');
  const dummyModel = new THREE.Group();
  dummyModel.position.set(0, 12, 0);
  fx.userData.update({ player: { x: 0, y: 12, z: 0, vx: 12, vz: 0, angle: 0, bank: 0.45, groundEffect: true }, speed: 26, aircraft: 'airplane' }, dummyModel, 1.0, 0.016, { quality: 'high' });
  assert.ok(fx.userData.mist.count > 0, 'valley-mist puffs active on high quality');
  fx.userData.dispose();
  world.dispose();

  const audio = new AudioEngine();
  audio.setThreat({ boss: true, samLock: 0.85, criticalHull: true, spotted: true });
  assert.equal(audio._threat.spotted, true);
  assert.equal(audio._threat.samLock, 0.85);
  assert.equal(audio.play('spotted'), false);
  assert.equal(audio.play('radarJam'), false);
  assert.equal(audio.play('hotZone'), false);
  assert.equal(audio.play('endlessWave'), false);
  audio.dispose();
});
