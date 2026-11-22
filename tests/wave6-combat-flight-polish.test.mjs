import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { FlightGame } from '../src/game.js';

const REPO_ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');

test('player hits emit enemyHit on surviving targets while wingmate hits do not', () => {
  const game = new FlightGame({ aircraft: 'helicopter', pilot: 'niko', stage: 0 });
  game.start();
  const target = game.enemies.find((e) => !e.dead);
  assert.ok(target, 'expected an active enemy on stage 1');
  target.hp = 200;

  game.events.length = 0;
  game.hitEnemy(target, 20, { x: game.player.x, y: game.player.y, z: game.player.z, enemy: false });
  const playerHits = game.events.filter((ev) => ev.type === 'enemyHit');
  assert.equal(playerHits.length, 1, 'expected 1 enemyHit event on surviving enemy');

  game.events.length = 0;
  game.hitEnemy(target, 20, { x: game.player.x, y: game.player.y, z: game.player.z, enemy: false, wingmate: true });
  const wingHits = game.events.filter((ev) => ev.type === 'enemyHit');
  assert.equal(wingHits.length, 0, 'wingmate hits must not emit player enemyHit markers');
});

test('coordinated helicopter turn carving blends smooth lateral bank motion while flying forward', () => {
  const game = new FlightGame({ aircraft: 'helicopter', pilot: 'niko', stage: 0 });
  game.start();
  const p = game.player;
  p.angle = 0;
  p.vx = 0;
  p.vz = 0;
  p.bank = 0.34;
  p.yawRate = 0;

  // Single tick facing north (angle=0) with right bank (+0.34) and forward thrust (moveZ=-1):
  // coordinated carve should introduce gentle +X lateral velocity alongside -Z forward speed.
  game.tick(1 / 60, { closeCamera: true, moveX: 0, moveZ: -1 });
  assert.ok(p.vz < -1.5, `expected forward -Z velocity, got vz=${p.vz}`);
  assert.ok(p.vx > 0.08, `expected coordinated right carve +X velocity when banked right, got vx=${p.vx}`);
});

test('view.js, main.js, audio.js, and flight-hud.css wire Wave 6 shockwaves, muzzle aim alignment, hit-markers, and enemyHit SFX', () => {
  const viewSrc = fs.readFileSync(path.join(REPO_ROOT, 'src/view.js'), 'utf8');
  const mainSrc = fs.readFileSync(path.join(REPO_ROOT, 'src/main.js'), 'utf8');
  const audioSrc = fs.readFileSync(path.join(REPO_ROOT, 'src/audio.js'), 'utf8');
  const hudCss = fs.readFileSync(path.join(REPO_ROOT, 'src/flight-hud.css'), 'utf8');

  assert.match(viewSrc, /e\.type==='explosion'\|\|e\.type==='chainBlast'[\s\S]{0,2000}spawnShockwave\?\.\(/, 'expected shockwave on explosion/chainBlast');
  assert.match(viewSrc, /e\.type==='bossDown'[\s\S]{0,600}spawnShockwave\?\.\(/, 'expected shockwave on bossDown');
  assert.match(viewSrc, /player\?\.aimAngle[\s\S]{0,250}spawnMuzzle\(/, 'expected helicopter muzzle flash aligned to chin turret aimAngle');
  assert.match(mainSrc, /hitConfirmTimer/, 'expected hit-marker timer in main.js');
  assert.match(mainSrc, /enemyHit/, 'expected enemyHit handler in main.js');
  assert.match(audioSrc, /case 'enemyHit':/, 'expected studio enemyHit tick in audio.js');
  assert.match(hudCss, /#crosshair\.hit-confirm/, 'expected crosshair hit-confirm styling in flight-hud.css');
  assert.match(hudCss, /#crosshair\.kill-confirm/, 'expected crosshair kill-confirm styling in flight-hud.css');
});
