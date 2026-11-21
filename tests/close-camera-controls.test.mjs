import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { FlightGame } from '../src/game.js';

const baseControls = {
  moveX: 0,
  moveZ: 0,
  vertical: 0,
  firing: false,
  rocket: false,
  shield: false,
  boost: false,
  aimActive: false,
  autoAim: false,
};

test('zoomed-in helicopter decouples hull heading from mouse aim while turret shoots toward cursor', () => {
  const game = new FlightGame({ aircraft: 'helicopter', pilot: 'niko', stage: 0 });
  game.start();
  const p = game.player;
  p.angle = 0;

  // Aim due east (+X) with mouse active in closeCamera mode without pressing steering keys.
  for (let i = 0; i < 20; i++) {
    game.tick(1 / 60, {
      ...baseControls,
      closeCamera: true,
      aimActive: true,
      aimX: p.x + 40,
      aimZ: p.z,
      firing: i === 19,
    });
  }

  assert.ok(
    Math.abs(p.angle) < 0.05,
    `expected closeCamera helicopter hull angle to stay steady near 0, got ${p.angle}`
  );
  const playerShots = game.shots.filter((s) => !s.enemy);
  assert.ok(playerShots.length > 0, 'expected cannon shot to fire toward mouse cursor');
  const shot = playerShots[0];
  assert.ok(
    shot.vx > 20 && Math.abs(shot.vz) < Math.abs(shot.vx) * 0.5,
    `expected turret shot to fly east toward cursor, got vx=${shot.vx}, vz=${shot.vz}`
  );
});

test('zoomed-in helicopter WASD/Arrows steer yaw and fly camera-relative forward and reverse', () => {
  const game = new FlightGame({ aircraft: 'helicopter', pilot: 'niko', stage: 0 });
  game.start();
  const p = game.player;
  p.angle = 0;

  // Turn right with ArrowRight / D
  for (let i = 0; i < 30; i++) {
    game.tick(1 / 60, { ...baseControls, closeCamera: true, moveX: 1 });
  }
  assert.ok(p.angle > 0.6, `expected right steer to yaw clockwise, got angle=${p.angle}`);

  // Face due east and press W / ArrowUp (moveZ = -1): must accelerate east (+X), not north (-Z).
  p.angle = Math.PI / 2;
  p.vx = 0;
  p.vz = 0;
  for (let i = 0; i < 20; i++) {
    game.tick(1 / 60, { ...baseControls, closeCamera: true, moveZ: -1 });
  }
  assert.ok(
    p.vx > 8 && Math.abs(p.vz) < Math.abs(p.vx) * 0.25,
    `expected W/Up while facing east to fly +X, got vx=${p.vx}, vz=${p.vz}`
  );

  // Press S / ArrowDown (moveZ = +1): must accelerate west (-X).
  p.vx = 0;
  p.vz = 0;
  for (let i = 0; i < 20; i++) {
    game.tick(1 / 60, { ...baseControls, closeCamera: true, moveZ: 1 });
  }
  assert.ok(
    p.vx < -5 && Math.abs(p.vz) < Math.abs(p.vx) * 0.25,
    `expected S/Down while facing east to reverse -X, got vx=${p.vx}, vz=${p.vz}`
  );
});

test('overview camera preserves twin-stick world-axis movement and mouse-facing helicopter', () => {
  const game = new FlightGame({ aircraft: 'helicopter', pilot: 'niko', stage: 0 });
  game.start();
  const p = game.player;
  p.angle = 0;

  for (let i = 0; i < 20; i++) {
    game.tick(1 / 60, {
      ...baseControls,
      closeCamera: false,
      aimActive: true,
      aimX: p.x + 40,
      aimZ: p.z,
      moveZ: -1,
    });
  }

  assert.ok(p.angle > 0.8, `expected overview mouse aim to rotate helicopter, got angle=${p.angle}`);
  assert.ok(p.vz < -8, `expected overview moveZ=-1 to push world north (-Z), got vz=${p.vz}`);
});

test('view aimAt provides horizon-safe forward ray fallback and main passes closeCamera flag', () => {
  const viewSrc = readFileSync(new URL('../src/view.js', import.meta.url), 'utf8');
  const mainSrc = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
  assert.match(viewSrc, /aimAt\(x,y\)[\s\S]{0,900}ray\.at\(/, 'expected horizon-safe ray.at fallback in view.aimAt');
  assert.match(mainSrc, /closeCamera\s*:\s*settings\.camera\s*!==\s*'overview'/, 'expected main.js to pass closeCamera flag');
});
