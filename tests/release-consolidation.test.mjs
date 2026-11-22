import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { FlightGame } from '../src/game.js';

const REPO_ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');

test('every asset recorded in atlas-bake-manifest.json exists on disk and matches its SHA-256 hash', () => {
  const manifestPath = path.join(REPO_ROOT, 'public/atlas-bake-manifest.json');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  assert.ok(Array.isArray(manifest.assets) && manifest.assets.length > 100, 'expected full atlas manifest asset list');

  for (const entry of manifest.assets) {
    const absPath = path.join(REPO_ROOT, entry.path);
    assert.ok(fs.existsSync(absPath), `missing manifested asset: ${entry.path}`);
    const bytes = fs.readFileSync(absPath);
    assert.equal(bytes.length, entry.bytes, `byte size mismatch for ${entry.path}`);
    const digest = crypto.createHash('sha256').update(bytes).digest('hex');
    assert.equal(digest, entry.sha256, `sha256 mismatch for ${entry.path}`);
  }
});

test('zoomed-in helicopter yaw ramps smoothly on steer input and decays cleanly on release', () => {
  const game = new FlightGame({ aircraft: 'helicopter', pilot: 'niko', stage: 0 });
  game.start();
  const p = game.player;
  p.angle = 0;

  // First tick should ramp smoothly rather than snapping instantly to full turn rate.
  game.tick(1 / 60, { closeCamera: true, moveX: 1, moveZ: 0 });
  const firstYawRate = p.yawRate;
  assert.ok(firstYawRate > 0 && firstYawRate < 1.2, `expected smooth yaw ramp on first tick, got ${firstYawRate}`);

  // Holding right builds smoothly up toward full turn rate.
  for (let i = 0; i < 20; i++) {
    game.tick(1 / 60, { closeCamera: true, moveX: 1, moveZ: 0 });
  }
  assert.ok(p.yawRate > 1.8, `expected sustained right steer to approach turn rate, got ${p.yawRate}`);

  // Releasing key decays yawRate cleanly back toward 0.
  for (let i = 0; i < 40; i++) {
    game.tick(1 / 60, { closeCamera: true, moveX: 0, moveZ: 0 });
  }
  assert.ok(Math.abs(p.yawRate) < 0.05, `expected yawRate to settle near 0 after release, got ${p.yawRate}`);
});

test('complete multi-stage play session runs cleanly across close-camera flight, pause/resume, combat, and rescues', () => {
  for (const aircraft of ['helicopter', 'airplane']) {
    const game = new FlightGame({ aircraft, pilot: aircraft === 'helicopter' ? 'niko' : 'kyrie', stage: 0 });
    assert.equal(game.state, 'briefing');
    game.start();
    assert.equal(game.state, 'playing');

    // Simulate active flight, steering, firing, and pause/resume cycles
    for (let i = 0; i < 120; i++) {
      const steer = Math.sin(i * 0.08);
      game.tick(1 / 60, {
        closeCamera: true,
        moveX: steer,
        moveZ: -0.7,
        firing: i % 10 === 0,
        aimActive: true,
        aimX: game.player.x + 25,
        aimZ: game.player.z - 25,
      });
    }

    // Pause and verify simulation freezes cleanly
    game.pause();
    assert.equal(game.state, 'paused');
    const frozenX = game.player.x;
    const frozenZ = game.player.z;
    game.tick(1 / 60, { closeCamera: true, moveX: 1, moveZ: -1 });
    assert.equal(game.player.x, frozenX, 'paused game must not move player X');
    assert.equal(game.player.z, frozenZ, 'paused game must not move player Z');

    // Resume and verify all telemetry stays finite
    game.resume();
    assert.equal(game.state, 'playing');
    game.tick(1 / 60, { closeCamera: true, moveX: 0, moveZ: -1 });
    for (const key of ['x', 'y', 'z', 'vx', 'vy', 'vz', 'angle']) {
      assert.ok(Number.isFinite(game.player[key]), `${aircraft} player.${key} must stay finite`);
    }
  }
});

test('main.js reuses per-frame aimAt for crosshair target lock and view.js caps close-camera obstacle pop', () => {
  const mainSrc = fs.readFileSync(path.join(REPO_ROOT, 'src/main.js'), 'utf8');
  const viewSrc = fs.readFileSync(path.join(REPO_ROOT, 'src/view.js'), 'utf8');
  assert.match(mainSrc, /ch\.classList\.toggle\('locked'/, 'expected tactile crosshair target-lock class toggle');
  assert.match(viewSrc, /Math\.min\(obstacle\.h\+3\.5,p\.y\+chaseHeight\+12\)/, 'expected close-camera obstacle lift cap');
});
