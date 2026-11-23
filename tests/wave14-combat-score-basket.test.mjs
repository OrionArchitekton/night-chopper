import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { FlightGame as Game } from '../src/game.js';
import { AudioEngine } from '../src/audio.js';
import { createWinchCable } from '../src/winch-cable.js';
import { MAX_SALVO_LOCKS, SALVO_PAINT_INTERVAL, SALVO_LAUNCH_STAGGER } from '../src/salvo-lock.js';

const REPO_ROOT = path.resolve(import.meta.dirname, '..');

function makeMockGlb(slug) {
  const scene = new THREE.Group();
  const geo = new THREE.BoxGeometry(1, 1, 1);
  const mat = new THREE.MeshStandardMaterial({ color: '#cccccc', roughness: 0.4, metalness: 0.4 });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = slug;
  scene.add(mesh);
  return { scene };
}

test('Wave 14 Multi-Lock Salvo paints up to 3 enemies/destructibles on hold and fires staggered curving barrage on release', () => {
  const g = new Game({ stage: 0, pilot: 'niko', aircraft: 'helicopter', difficulty: 'standard' });
  g.start();
  g.player.rockets = 6;
  g.player.rocketCd = 0;
  const bx = g.mission.base.x;
  const bz = g.mission.base.z;
  g.player.x = bx;
  g.player.z = bz;
  g.player.y = 24;
  // Reposition 2 real spawned enemies + 1 destructible cleanly in front of player
  const e0 = g.enemies[0] || { id: 901, type: 'drone', vx: 0, vz: 0, vy: 0, angle: 0, phase: 0, speed: 6, cd: 9, r: 2.2, hp: 40, maxHp: 40, dead: false };
  const e1 = g.enemies[1] || { ...e0, id: 902, type: 'chaser' };
  Object.assign(e0, { id: 901, x: bx, y: 24, z: bz - 55, home: { x: bx, z: bz - 55 }, cd: 9, dead: false });
  Object.assign(e1, { id: 902, x: bx + 18, y: 24, z: bz - 58, home: { x: bx + 18, z: bz - 58 }, cd: 9, dead: false });
  g.enemies = [e0, e1];
  g.destructibles = [
    { id: 903, kind: 'fuel', x: bx - 18, y: 24, z: bz - 56, r: 2.4, hp: 50, maxHp: 50, dead: false },
  ];
  g.events = [];

  // Hold rocket input long enough to paint all 3 locks
  const totalHold = SALVO_PAINT_INTERVAL * 3 + 0.05;
  for (let t = 0; t < totalHold; t += 0.05) {
    g.tick(0.05, { rocket: true, rocketHold: true });
  }
  assert.equal(g.salvoLocks.length, MAX_SALVO_LOCKS, 'should paint 3 locks across enemies and destructibles');
  const lockEvents = g.events.filter((e) => e.type === 'salvoLock');
  assert.equal(lockEvents.length, 3);
  assert.deepEqual(lockEvents.map((e) => e.slot), [1, 2, 3]);

  // Release to fire barrage
  g.tick(0.05, { rocket: false, rocketHold: false });
  assert.equal(g.salvoLocks.length, 0);
  assert.equal(g.player.rockets, 3, 'should deduct 3 rockets for a 3-lock salvo');
  const fireEvt = g.events.find((e) => e.type === 'salvoFire');
  assert.ok(fireEvt, 'should emit salvoFire event');
  assert.equal(fireEvt.count, 3);

  // Advance through staggered launch window
  for (let i = 0; i < 6; i++) g.tick(SALVO_LAUNCH_STAGGER, { rocket: false, rocketHold: false });
  const salvoRockets = g.shots.filter((s) => s.rocket && s.salvoCurve);
  assert.equal(salvoRockets.length, 3, 'all 3 curving salvo rockets should launch');
  const homingIds = new Set(salvoRockets.map((s) => s.homing));
  assert.deepEqual([...homingIds].sort(), [901, 902, 903]);
});

test('Wave 14 Multi-Lock Salvo allows stacking 3 locks on a solo boss and preserves legacy tap rocket compatibility', () => {
  const g = new Game({ stage: 0, pilot: 'niko', aircraft: 'helicopter', difficulty: 'standard' });
  g.start();
  g.player.rockets = 5;
  g.player.rocketCd = 0;
  g.player.x = 0;
  g.player.z = 0;
  g.player.y = 18;
  g.enemies = [{ id: 777, type: 'boss', x: 0, y: 18, z: -35, r: 4.5, hp: 500, maxHp: 500, dead: false }];
  g.destructibles = [];

  for (let i = 0; i < 10; i++) g.tick(0.06, { rocket: true, rocketHold: true });
  assert.equal(g.salvoLocks.length, 3, 'should stack 3 locks on solo boss');
  assert.ok(g.salvoLocks.every((l) => l.id === 777));

  // Legacy direct `{ rocket: true }` (no rocketHold property) fires 1 rocket immediately
  const gLegacy = new Game({ stage: 0, pilot: 'niko', aircraft: 'helicopter', difficulty: 'standard' });
  gLegacy.start();
  gLegacy.player.rockets = 4;
  gLegacy.player.rocketCd = 0;
  gLegacy.tick(0.016, { rocket: true });
  assert.equal(gLegacy.player.rockets, 3);
  assert.equal(gLegacy.shots.filter((s) => s.rocket).length, 1);
});

test('Wave 14 Adaptive Music escalates tempo & stems for Overdrive and Boss Phases and supports salvo/gpws SFX', () => {
  const audio = new AudioEngine();
  const baseStep = audio._currentNoteStep();
  audio.setBossPhase(1);
  const p1Step = audio._currentNoteStep();
  audio.setOverdrive(true);
  const odStep = audio._currentNoteStep();
  audio.setBossPhase(2);
  const p2Step = audio._currentNoteStep();
  audio.setBossPhase(3);
  const p3Step = audio._currentNoteStep();

  assert.ok(p1Step < baseStep, 'boss phase 1 tightens tempo');
  assert.ok(odStep < p1Step, 'overdrive tightens tempo further');
  assert.ok(p2Step < odStep, 'boss phase 2 tightens tempo over overdrive');
  assert.ok(p3Step < p2Step, 'boss phase 3 is fastest');

  // Verify _scoreStep runs cleanly across all 16 beats with both Overdrive + Boss Phase 3 active
  const tones = [];
  audio._tone = (cfg) => tones.push(cfg);
  audio._noise = () => {};
  audio._intensity = 0.8;
  for (let step = 0; step < 16; step++) audio._scoreStep(step, step * p3Step);
  assert.ok(tones.length > 25, 'adaptive stems should schedule pad, bass, arp, overdrive lead, and boss ostinato');

  // Verify telemetry impulse routing for new sound names
  assert.equal(audio.recordImpulse('salvoLock', { slot: 2 }), true);
  assert.equal(audio.recordImpulse('salvoFire'), true);
  assert.equal(audio.recordImpulse('gpws'), true);
  audio.setBossActive(false);
  assert.equal(audio._bossPhase, 0);
});

test('Wave 14 GPWS PULL UP fires on rapid low-clearance descent away from base and stays quiet over home pad', () => {
  const g = new Game({ stage: 0, pilot: 'niko', aircraft: 'helicopter', difficulty: 'standard' });
  g.start();
  // Move away from base pad into clear open air, descending rapidly near surface
  g.player.x = 60;
  g.player.z = -50;
  const surface = g.altitudeLimits(60, -50, 10, 0).surface;
  g.player.y = surface + 3.2;
  g.player.vy = -5.5;
  g.player.gpwsCd = 0;
  g.events = [];

  g.tick(0.016, { vertical: -1 });
  const gpwsEvt = g.events.find((e) => e.type === 'gpwsPullUp');
  assert.ok(gpwsEvt, 'rapid descent with low clearance should emit gpwsPullUp');
  assert.ok(g.player.gpwsAlert > 0.5, 'should set gpwsAlert HUD timer');

  // Cooldown suppresses spam on next frame
  g.events = [];
  g.player.y = surface + 3.0;
  g.player.vy = -5.0;
  g.tick(0.016, { vertical: -1 });
  assert.equal(g.events.some((e) => e.type === 'gpwsPullUp'), false, 'GPWS cooldown prevents spam');

  // Over home base pad should NOT trigger GPWS
  g.player.x = g.mission.base.x;
  g.player.z = g.mission.base.z;
  g.player.y = g.mission.base.y + 3.0;
  g.player.vy = -5.0;
  g.player.gpwsCd = 0;
  g.events = [];
  g.tick(0.016, { vertical: -1 });
  assert.equal(g.events.some((e) => e.type === 'gpwsPullUp'), false, 'landing at home base does not trigger GPWS');
});

test('Wave 14 3D Rescue Basket GLB + sidecars validate and createWinchCable upgrades and disposes cleanly', async () => {
  const glbPath = path.join(REPO_ROOT, 'public/atlas/props/prop-rescue-basket.glb');
  assert.ok(fs.existsSync(glbPath), 'prop-rescue-basket.glb must exist');
  const buf = fs.readFileSync(glbPath);
  assert.equal(buf.readUInt32LE(0), 0x46546c67);
  for (const slot of ['albedo', 'normal', 'orm', 'emissive']) {
    assert.ok(fs.existsSync(path.join(REPO_ROOT, 'public/atlas/tex', `prop-rescue-basket-${slot}.webp`)));
  }

  const urls = [];
  const cable = createWinchCable({
    loader: async (url) => {
      urls.push(url);
      return makeMockGlb('prop-rescue-basket');
    },
  });
  const ok = await cable.basketReady;
  assert.equal(ok, true);
  assert.deepEqual(urls, ['/atlas/props/prop-rescue-basket.glb']);
  assert.equal(cable.basket.userData.atlasStatus, 'ready');
  assert.ok(cable.basket.getObjectByName('atlas-rescue-basket'));

  cable.dispose();
  assert.equal(cable.basket.getObjectByName('atlas-rescue-basket'), undefined);

  // Check HUD markup and CSS selectors
  const html = fs.readFileSync(path.join(REPO_ROOT, 'index.html'), 'utf8');
  assert.match(html, /id="salvo-locks"/);
  assert.match(html, /id="gpws-alert"/);
  const css = fs.readFileSync(path.join(REPO_ROOT, 'src/flight-hud.css'), 'utf8');
  assert.match(css, /#salvo-locks \.salvo-pip/);
  assert.match(css, /#gpws-alert/);
});
