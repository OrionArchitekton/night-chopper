import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import { FlightGame } from '../src/game.js';
import { FlightInput } from '../src/input.js';
import {
  P1_SHARED_KEYS,
  P2_SHARED_KEYS,
  detectCoopDropIn,
  sampleCoopInputs,
  attachCoopToGame,
  handlePlayerDamage,
  computeCoopMvpAwards,
} from '../src/coop.js';
import { createCoopVisualRig, computeCoopCinemaCamera } from '../src/coop-visual.js';

test('v9-s3a: shared-keyboard input cleanly splits WASD (P1) vs Arrows (P2) without cross-bleed', () => {
  const keys = new Set(['KeyW', 'KeyD', 'ArrowLeft', 'ArrowDown', 'Enter']);
  const pair = sampleCoopInputs({ keys }, { p2IdleSec: 0 }, 1 / 60);
  assert.equal(pair.p1.moveX, 1);
  assert.equal(pair.p1.moveZ, -1);
  assert.equal(pair.p1.firing, false);
  assert.equal(pair.p2.moveX, -1);
  assert.equal(pair.p2.moveZ, 1);
  assert.equal(pair.p2.firing, true);
  assert.equal(pair.p2.hasLiveInput, true);

  // Verify FlightInput honors coopActive flag so Arrow keys never steer P1 in 2P mode
  const input = new FlightInput(null);
  try {
    input.setEnabled(true);
    input.keys.add('ArrowRight');
    const soloSample = input.sample();
    assert.equal(soloSample.moveX, 1, 'Solo mode should still steer P1 with ArrowRight');
    input.coopActive = true;
    const coopSample = input.sample();
    assert.equal(coopSample.moveX, 0, 'Co-Op mode must block ArrowRight from steering P1');
  } finally {
    input.dispose();
  }

  // Verify zero key code overlap between P1 and P2 shared bindings
  const p1Set = new Set(Object.values(P1_SHARED_KEYS).flat());
  const p2Set = new Set(Object.values(P2_SHARED_KEYS).flat());
  for (const code of p2Set) {
    assert.ok(!p1Set.has(code), `Key ${code} must not overlap between P1 and P2`);
  }
});

test('v9-s3a: drop-in detection never hijacks 1P arrow-only players but triggers on Enter or simultaneous WASD+Arrows', () => {
  assert.equal(detectCoopDropIn(new Set(['ArrowUp']), { p1WasdActive: false }), false);
  assert.equal(detectCoopDropIn(new Set(['ArrowUp']), { p1WasdActive: true }), true);
  assert.equal(detectCoopDropIn(new Set(['Enter']), { p1WasdActive: false }), true);
  assert.equal(detectCoopDropIn(new Set(['Slash']), { p1WasdActive: false }), true);
});

test('v9-s3a: dual wingman flight, slipstream tailwind, 20s snack-break AI escort, and friendly fire OFF', () => {
  const game = new FlightGame({ pilot: 'niko', difficulty: 'rookie', aircraft: 'helicopter', stage: 0 });
  game.start();
  attachCoopToGame(game, { mode: 'dual', autoFire: false });
  assert.equal(game.coop.enabled, true);
  assert.equal(game.player2.pilot, 'kyrie');
  assert.equal(game.player2.callsign, 'BLUEJAY');
  assert.equal(game.relay, null, 'AI relay should yield to live Player 2');

  // Move P2 right with Arrows while P1 stays put
  const startP2X = game.player2.x;
  for (let i = 0; i < 30; i++) {
    game.tick(1 / 60, { p2: { moveX: 1, moveZ: 0, hasLiveInput: true } });
  }
  assert.ok(game.player2.x > startP2X + 4, 'P2 should fly right independently');

  // Friendly fire strictly OFF: P1 shots passing directly through P2 never damage P2
  game.player2.invulnerable = 0;
  game.player2.hp = 100;
  game.shots.push({
    id: 99999, x: game.player2.x, y: game.player2.y, z: game.player2.z,
    vx: 0, vy: 0, vz: 0, life: 1, enemy: false, damage: 50, dead: false,
  });
  game.tick(1 / 60, { p2: { hasLiveInput: true } });
  assert.equal(game.player2.hp, 100, 'Friendly P1 shots must never hurt P2');

  // 20-second snack-break AI fallback pulls idle P2 toward P1
  game.player.x = -30; game.player.z = 20;
  game.player2.x = 65; game.player2.z = 20;
  game.coop.p2IdleSec = 25;
  const beforeDist = Math.hypot(game.player2.x - game.player.x, game.player2.z - game.player.z);
  for (let i = 0; i < 60; i++) {
    game.tick(1 / 60, { p2: { moveX: 0, moveZ: 0, hasLiveInput: false } });
  }
  const afterDist = Math.hypot(game.player2.x - game.player.x, game.player2.z - game.player.z);
  assert.equal(game.player2.aiEscort, true);
  assert.ok(afterDist < beforeDist - 8, `Expected idle AI escort + slipstream to close gap (${beforeDist.toFixed(1)} -> ${afterDist.toFixed(1)})`);
});

test('v9-s3a: 2-second Sibling Hover Revive works both ways and only spends squad life if both downed', () => {
  const game = new FlightGame({ pilot: 'niko', difficulty: 'pilot', aircraft: 'helicopter', stage: 0 });
  game.start();
  attachCoopToGame(game, { mode: 'dual', autoFire: false });
  const initialLives = game.lives;
  game.player.invulnerable = 0;
  game.player2.invulnerable = 0;

  // Down P2 while P1 is alive -> enters Sibling Revive without spending squad life
  handlePlayerDamage(game, game.player2, 500);
  assert.equal(game.player2.downed, true);
  assert.equal(game.lives, initialLives, 'Downing one brother must NOT spend a shared squad life');

  // P1 hovers next to downed P2 for 2 seconds -> P2 revived at 55% HP!
  game.player.x = game.player2.x + 2;
  game.player.y = game.player2.y;
  game.player.z = game.player2.z + 2;
  for (let i = 0; i < 130; i++) {
    game.tick(1 / 60, { p2: { hasLiveInput: true } });
  }
  assert.equal(game.player2.downed, false, 'P1 hover should revive P2');
  assert.ok(game.player2.hp >= Math.round(game.player2.maxHp * 0.5), 'Revived P2 should return with >=50% hull');
  assert.equal(game.coopStats.p1.revives, 1);

  // Reverse direction: P1 downed while P2 alive -> P2 revives P1!
  game.player.invulnerable = 0;
  game.player.shield = 0;
  game.damage(500);
  assert.equal(game.player.downed, true);
  assert.equal(game.lives, initialLives);
  game.player2.x = game.player.x + 2;
  game.player2.y = game.player.y;
  game.player2.z = game.player.z + 2;
  for (let i = 0; i < 130; i++) {
    game.tick(1 / 60, { p2: { hasLiveInput: true } });
  }
  assert.equal(game.player.downed, false, 'P2 hover should revive P1');
  assert.equal(game.coopStats.p2.revives, 1);

  // Both downed simultaneously -> spends 1 shared squad life and respawns both cleanly at base
  game.player.invulnerable = 0; game.player.shield = 0;
  game.player2.invulnerable = 0; game.player2.shield = 0;
  handlePlayerDamage(game, game.player2, 500);
  assert.equal(game.player2.downed, true);
  game.damage(500);
  assert.equal(game.lives, initialLives - 1, 'Squad life spent only when both brothers are downed');
  assert.equal(game.player.downed, false);
  assert.equal(game.player2.downed, false);
});

test('v9-s3a: Formation Wingman Link, High-Five heal, P2 rescue/delivery, gunner mode, and dual MVP awards', () => {
  const game = new FlightGame({ pilot: 'niko', difficulty: 'rookie', aircraft: 'helicopter', stage: 0 });
  game.start();
  attachCoopToGame(game, { mode: 'dual', autoFire: false });

  // Place P1 & P2 side-by-side inside Wingman Link radius and trigger High-Five via P2 shield
  game.player.hp = 50;
  game.player2.hp = 50;
  game.player2.x = game.player.x + 5;
  game.player2.y = game.player.y;
  game.player2.z = game.player.z;
  game.tick(1 / 60, { p2: { hasLiveInput: true } });
  assert.equal(game.coopLink.active, true, 'Brothers within 16.5m should activate Wingman Link');
  game.tick(1 / 60, { p2: { shield: true, hasLiveInput: true } });
  assert.ok(game.player.hp >= 75 && game.player2.hp >= 75, 'Wingman High-Five should heal both brothers +25%');
  assert.equal(game.coopStats.highFives, 1);

  // P2 independent rescue & delivery
  const site = game.rescues.find(r => r.status === 'waiting' && !game.isRescueLocked(r));
  assert.ok(site, 'Expected unlocked waiting rescue site');
  game.player2.x = site.x;
  game.player2.z = site.z;
  game.player2.y = (site.y ?? 2) + 8;
  for (let i = 0; i < 100 && site.status === 'waiting'; i++) {
    game.tick(1 / 60, { p2: { hasLiveInput: true } });
  }
  assert.equal(site.status, 'aboard', 'P2 should board waiting survivors into cabin');
  assert.ok(game.cargo > 0 && game.coopStats.p2.rescues > 0);
  // Fly P2 to Home Base to offload
  game.player2.x = game.mission.base.x;
  game.player2.z = game.mission.base.z;
  game.tick(1 / 60, { p2: { hasLiveInput: true } });
  assert.equal(game.cargo, 0, 'P2 should offload cargo at Home Base');
  assert.equal(site.status, 'safe');

  // Dual positive MVP awards always honor BOTH brothers
  const awards = computeCoopMvpAwards(game);
  assert.equal(awards.length, 2);
  assert.equal(awards[0].name, 'Niko');
  assert.equal(awards[1].name, 'Kyrie');
  assert.ok(awards[0].title.length > 0 && awards[1].title.length > 0);

  // Gunner mode lets P2 fire chin turret from P1 airframe
  const gunnerGame = new FlightGame({ pilot: 'niko', difficulty: 'rookie', aircraft: 'helicopter', stage: 0 });
  gunnerGame.start();
  attachCoopToGame(gunnerGame, { mode: 'gunner', autoFire: false });
  const beforeShots = gunnerGame.shots.length;
  gunnerGame.tick(1 / 60, { p2: { moveX: 1, moveZ: 0, firing: true, hasLiveInput: true } });
  assert.ok(gunnerGame.shots.length > beforeShots, 'P2 gunner should fire chin turret shots');
  assert.equal(gunnerGame.shots.at(-1).shooter, 'p2');
});

test('v9-s3a: coop-visual builds P2 rig, shared dynamic camera zooms out cleanly, and files have zero long dashes', () => {
  const game = new FlightGame({ pilot: 'niko', difficulty: 'rookie', aircraft: 'helicopter', stage: 0 });
  game.start();
  attachCoopToGame(game, { mode: 'dual' });
  const dynamic = new THREE.Group();
  const fakeView = { dynamic, compatibility: true, settings: { reduceMotion: false }, assets: null };
  const rig = createCoopVisualRig(fakeView, game);
  try {
    assert.ok(dynamic.children.includes(rig.group));
    game.coopLink.active = true;
    rig.update(game, 1 / 60, 1.0);
    assert.equal(rig.linkBeam.visible, true, 'Wingman Link beam should illuminate when linked');
    game.player2.downed = true;
    rig.update(game, 1 / 60, 1.2);
    assert.equal(rig.reviveGroup.visible, true, 'Sibling Revive beacon should illuminate when downed');
  } finally {
    rig.dispose();
  }
  assert.equal(dynamic.children.includes(rig.group), false, 'Dispose must remove P2 rig cleanly');

  const closeCam = computeCoopCinemaCamera({ x: 0, y: 18, z: 0, angle: 0 }, { x: 4, y: 18, z: 0 });
  const wideCam = computeCoopCinemaCamera({ x: -35, y: 18, z: 0, angle: 0 }, { x: 35, y: 18, z: 0 });
  assert.ok(wideCam.camY > closeCam.camY + 25, 'Shared camera must pull back smoothly as brothers spread out');
  assert.ok(wideCam.fovBoost > closeCam.fovBoost);

  for (const rel of ['src/coop.js', 'src/coop-visual.js', 'src/input.js', 'src/main.js', 'index.html']) {
    const text = fs.readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8');
    assert.ok(!/[\u2013\u2014\u2015]/.test(text), `${rel} must contain zero Unicode long dashes`);
  }
});
