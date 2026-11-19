import test from 'node:test';
import assert from 'node:assert/strict';
import { PerspectiveCamera } from 'three';
import { FlightGame } from '../src/game.js';
import { AudioEngine } from '../src/audio.js';
import { createProjectileMeshes } from '../src/projectile-meshes.js';
import { createWorld } from '../src/world.js';
import { createSurfacePolish } from '../src/surface-polish.js';
import { MISSIONS } from '../src/config.js';
import * as THREE from 'three';

test('Wave 2 combat: cannon shots intercept incoming SAM missiles mid-air for +75 score', () => {
  const game = new FlightGame({ stage: 1, aircraft: 'helicopter' });
  game.start();
  const samShot = game.shoot({ x: game.player.x, y: 18, z: game.player.z - 22 }, Math.PI, {
    enemy: true,
    speed: 34,
    damage: 18,
    homing: 'player'
  });
  samShot.sam = true;
  samShot.x = game.player.x;
  samShot.y = 18;
  samShot.z = game.player.z - 16;

  const playerShot = game.shoot({ x: game.player.x, y: 18, z: game.player.z - 10 }, 0, {
    enemy: false,
    speed: 140,
    damage: 18
  });
  playerShot.x = game.player.x;
  playerShot.y = 18;
  playerShot.z = game.player.z - 14.5;

  const beforeScore = game.score;
  game.updateShots(0.03, { ...game.player });
  const events = game.drainEvents();

  assert.ok(samShot.dead, 'incoming SAM missile should be intercepted mid-air');
  assert.ok(playerShot.dead, 'intercepting cannon shot should be consumed');
  assert.equal(game.score, beforeScore + 75);
  assert.ok(events.some(e => e.type === 'missileIntercept'));
});

test('Wave 2 stealth: lowCover speeds boost energy regen and ambush kills award +50 bonus', () => {
  const game = new FlightGame({ stage: 1, aircraft: 'helicopter' });
  game.start();
  game.player.energy = 20;
  game.player.y = 10;
  game.updateFlight(0.5, { moveX: 0, moveZ: 0, vertical: 0, boost: false });
  assert.ok(game.player.lowCover, 'canal low flight should activate lowCover');
  assert.ok(game.player.energy > 31, `lowCover should add bonus regen (got ${game.player.energy})`);

  const target = game.enemies.find(e => !e.dead && e.type !== 'boss');
  assert.ok(target);
  const before = game.score;
  game.hitEnemy(target, 9999, { x: game.player.x, y: game.player.y, z: game.player.z });
  const events = game.drainEvents();
  assert.ok(events.some(e => e.type === 'ambushKill' && e.points === 50));
  assert.ok(game.score >= before + 200);
});

test('Wave 2 boss synergy: capacitor EMP detonation staggers nearby idle/recovering boss', () => {
  const game = new FlightGame({ stage: 2, aircraft: 'helicopter' });
  game.start();
  const boss = game.spawnEnemy(0, -18, 'boss');
  boss.encounter = { phase: 'recovery', coreOpen: false, timer: 0 };
  const cap = { id: 9999, x: 10, y: 18, z: -18, r: 2.2, kind: 'capacitor', dead: false };
  game.destructibles.push(cap);
  const hpBefore = boss.hp;
  game.detonateDestructible(cap);
  assert.equal(boss.encounter.phase, 'vulnerable');
  assert.equal(boss.encounter.coreOpen, true);
  assert.ok(boss.hp < hpBefore);
});

test('Wave 2 projectiles: SAM missiles render in dedicated 3D batch without altering Hostile tracers', () => {
  const { group, update, clear } = createProjectileMeshes();
  const sam = group.getObjectByName('SAM missiles');
  const hostile = group.getObjectByName('Hostile tracers');
  assert.ok(sam && hostile);
  const camera = new PerspectiveCamera(47, 16 / 9, 0.2, 700);
  camera.position.set(0, 30, 50);
  camera.lookAt(0, 18, 0);
  camera.updateMatrixWorld();

  update([
    { x: 0, y: 18, z: -20, angle: 0, pitch: 0, enemy: true, sam: true },
    { x: 4, y: 18, z: -20, angle: 0, pitch: 0, enemy: true, sam: false }
  ], camera, 900);
  assert.equal(sam.count, 1);
  assert.equal(hostile.count, 1);
  clear();
  assert.equal(sam.count, 0);
});

test('Wave 2 living landmarks build per biome, toggle on quality tiers, and dispose cleanly', () => {
  for (const stage of [0, 4, 7, 8, 9]) {
    const mission = MISSIONS[stage];
    const scene = new THREE.Scene();
    const world = createWorld(scene, mission);
    const polish = createSurfacePolish(world, mission);
    const remaster = polish.getObjectByName('World remaster / ' + mission.mapKind);
    assert.ok(remaster);
    if (mission.mapKind === 'harbor') {
      assert.ok(remaster.getObjectByName('remaster-lighthouse-beam'));
    }
    if (mission.mapKind === 'snow' || mission.mapKind === 'glacier') {
      assert.ok(remaster.getObjectByName('remaster-glacier-fissures'));
    }
    if (mission.mapKind === 'wildfire' || mission.mapKind === 'volcano') {
      assert.ok(remaster.getObjectByName('remaster-thermal-vents'));
    }
    polish.userData.update(2.4, { quality: 'low', reduceMotion: false });
    polish.userData.update(2.8, { quality: 'high', reduceMotion: false });
    polish.userData.dispose();
    world.dispose();
  }
});

test('Wave 2 audio: handles surface rotor state and new sound cues cleanly headless', () => {
  const audio = new AudioEngine();
  audio.setRotor({ speed: 0.7, boost: true, active: true, altitude: 8, climb: 1, lowCover: true, surface: 'water' });
  assert.equal(audio._rotorState.surface, 'water');
  assert.equal(audio.play('missileIntercept'), false);
  assert.equal(audio.play('flyby'), false);
  assert.equal(audio.play('winchLatch'), false);
  assert.equal(audio.play('samLock', { urgency: 0.9 }), false);
  audio.dispose();
});
