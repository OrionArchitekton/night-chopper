import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { FlightGame } from '../src/game.js';
import {
  attachCoopToGame,
  mergeCoopFrameControls,
  stepCoopTick,
  isCoopNorthUpCamera,
  resolveCoopCloseCamera,
} from '../src/coop.js';
import { computeCoopCinemaCamera } from '../src/coop-visual.js';
import { createRenderInterpolator } from '../src/engine/frame-pacing.js';
import { updateViewLabels } from '../src/view-hud-radar.js';

const DT = 1 / 60;
const degDiff = (a, b) => Math.acos(Math.max(-1, Math.min(1, Math.cos(a - b)))) * 180 / Math.PI;
const camHeading = (c) => Math.atan2(c.lookX - c.camX, c.camZ - c.lookZ);

function launchDual(opts = {}) {
  const g = new FlightGame({
    pilot: opts.pilot || 'niko',
    aircraft: opts.aircraft || 'helicopter',
    difficulty: opts.difficulty || 'rookie',
    stage: 0,
    missionOverhaul: true,
    urgentRescues: true,
    hotExtraction: true,
  });
  g.start();
  attachCoopToGame(g, { mode: opts.mode || 'dual', autoFire: false });
  return g;
}

function projectToNdc(pose, pt, aspect = 16 / 9, baseFov = 46.5) {
  const cam = new THREE.PerspectiveCamera(baseFov + (pose.fovBoost || 0), aspect, 0.2, 700);
  cam.position.set(pose.camX, pose.camY, pose.camZ);
  cam.lookAt(pose.lookX, pose.lookY, pose.lookZ);
  cam.updateMatrixWorld();
  return new THREE.Vector3(pt.x, pt.y ?? 18, pt.z).project(cam);
}

test('Batch 1: dual-helicopter Rookie defaults to north-up shared view while preserving solo, Pilot/Ace, and airplane', () => {
  assert.equal(typeof isCoopNorthUpCamera, 'function', 'coop.js must export isCoopNorthUpCamera');
  assert.equal(typeof resolveCoopCloseCamera, 'function', 'coop.js must export resolveCoopCloseCamera');

  const dualRookie = launchDual({ difficulty: 'rookie', aircraft: 'helicopter' });
  assert.equal(isCoopNorthUpCamera(dualRookie, 'mission'), true);
  assert.equal(resolveCoopCloseCamera(dualRookie, 'mission'), false);
  assert.equal(resolveCoopCloseCamera(dualRookie, 'close'), true);
  assert.equal(resolveCoopCloseCamera(dualRookie, 'overview'), false);

  const dualPilot = launchDual({ difficulty: 'pilot', aircraft: 'helicopter' });
  assert.equal(isCoopNorthUpCamera(dualPilot, 'mission'), false);
  assert.equal(resolveCoopCloseCamera(dualPilot, 'mission'), true);

  const dualPlane = launchDual({ difficulty: 'rookie', aircraft: 'airplane' });
  assert.equal(isCoopNorthUpCamera(dualPlane, 'mission'), false);
  assert.equal(resolveCoopCloseCamera(dualPlane, 'mission'), true);

  const gunnerRookie = launchDual({ difficulty: 'rookie', aircraft: 'helicopter', mode: 'gunner' });
  assert.equal(isCoopNorthUpCamera(gunnerRookie, 'mission'), false);
  assert.equal(resolveCoopCloseCamera(gunnerRookie, 'mission'), true);

  const soloHeli = new FlightGame({ pilot: 'niko', aircraft: 'helicopter', difficulty: 'rookie', stage: 0 });
  soloHeli.start();
  assert.equal(isCoopNorthUpCamera(soloHeli, 'mission'), false);
  assert.equal(resolveCoopCloseCamera(soloHeli, 'mission'), true);
  assert.equal(resolveCoopCloseCamera(soloHeli, 'overview'), false);
});

test('Batch 1: both helicopter pilots align to the shared camera plane across all four headings and separations', () => {
  const headings = [0, Math.PI / 2, Math.PI, -Math.PI / 2];
  const seps = [10, 36, 60, 90];

  for (const h of headings) {
    for (const sep of seps) {
      const g = launchDual({ difficulty: 'pilot' });
      Object.assign(g.player, { x: 0, z: 0, y: 18, vx: 0, vy: 0, vz: 0, angle: h, invulnerable: 0 });
      Object.assign(g.player2, { x: Math.min(sep, 75), z: 0, y: 18, vx: 0, vy: 0, vz: 0, angle: h, invulnerable: 0 });

      for (let i = 0; i < 12; i++) {
        g.tick(DT, mergeCoopFrameControls(
          { moveX: 0, moveZ: -1, fromInputController: true },
          { p2: { moveX: 0, moveZ: -1, hasLiveInput: true } },
          true
        ));
      }
      const v1 = Math.hypot(g.player.vx, g.player.vz);
      const v2 = Math.hypot(g.player2.vx, g.player2.vz);
      assert.ok(v1 > 10 && v2 > 10, `Both pilots must accelerate forward (h=${h.toFixed(2)}, sep=${sep})`);
      const dot = (g.player.vx * g.player2.vx + g.player.vz * g.player2.vz) / (v1 * v2);
      assert.ok(dot > 0.9, `Both pilots must move in matching direction (h=${h.toFixed(2)}, sep=${sep}, dot=${dot.toFixed(3)})`);
    }
  }

  // Right stick / D + ArrowRight while facing south on close chase moves both screen-right (-X)
  const gSouth = launchDual({ difficulty: 'pilot' });
  Object.assign(gSouth.player, { x: 0, z: 0, y: 18, vx: 0, vy: 0, vz: 0, angle: Math.PI });
  Object.assign(gSouth.player2, { x: 7, z: 0, y: 18, vx: 0, vy: 0, vz: 0, angle: Math.PI });
  for (let i = 0; i < 10; i++) {
    gSouth.tick(DT, mergeCoopFrameControls(
      { moveX: 1, moveZ: 0, fromInputController: true },
      { p2: { moveX: 1, moveZ: 0, hasLiveInput: true } },
      true
    ));
  }
  assert.ok(gSouth.player.vx < -5 && gSouth.player2.vx < -5,
    `Facing south, right input must push both pilots screen-right (-X): P1=${gSouth.player.vx.toFixed(1)}, P2=${gSouth.player2.vx.toFixed(1)}`);

  // North-up shared view: facing south, pressing forward (W + Up) moves both north (-Z)
  const gNorthUp = launchDual({ difficulty: 'rookie' });
  Object.assign(gNorthUp.player, { x: 0, z: 0, y: 18, vx: 0, vy: 0, vz: 0, angle: Math.PI });
  Object.assign(gNorthUp.player2, { x: 7, z: 0, y: 18, vx: 0, vy: 0, vz: 0, angle: Math.PI });
  for (let i = 0; i < 12; i++) {
    gNorthUp.tick(DT, mergeCoopFrameControls(
      { moveX: 0, moveZ: -1, fromInputController: true },
      { p2: { moveX: 0, moveZ: -1, hasLiveInput: true } },
      false
    ));
  }
  assert.ok(gNorthUp.player.vz < -10 && gNorthUp.player2.vz < -10,
    `North-up forward must fly north (-Z) for both pilots: P1=${gNorthUp.player.vz.toFixed(1)}, P2=${gNorthUp.player2.vz.toFixed(1)}`);
});

test('Batch 1: Gunner aim projects into horizontal camera plane in chase view and north-up in overview', () => {
  const g = launchDual({ mode: 'gunner' });
  Object.assign(g.player, { x: 0, z: 0, y: 18, angle: Math.PI });
  // Chase camera facing south: aiming Up (moveZ=-1) must point south (PI)
  stepCoopTick(g, DT, mergeCoopFrameControls({}, { p2: { moveX: 0, moveZ: -1, hasLiveInput: true } }, true), { phase: 'pre' });
  assert.ok(degDiff(g.player2.gunnerAngle, Math.PI) < 2, `Expected south aim PI, got ${g.player2.gunnerAngle}`);

  // Chase camera facing south: aiming Right (moveX=1) must point screen-right (West = -PI/2)
  stepCoopTick(g, DT, mergeCoopFrameControls({}, { p2: { moveX: 1, moveZ: 0, hasLiveInput: true } }, true), { phase: 'pre' });
  assert.ok(degDiff(g.player2.gunnerAngle, -Math.PI / 2) < 2, `Expected west aim -PI/2, got ${g.player2.gunnerAngle}`);

  // Overview camera: aiming Up (moveZ=-1) points north (0) even when craft faces south
  stepCoopTick(g, DT, mergeCoopFrameControls({}, { p2: { moveX: 0, moveZ: -1, hasLiveInput: true } }, false), { phase: 'pre' });
  assert.ok(degDiff(g.player2.gunnerAngle, 0) < 2, `Expected north aim 0 in overview, got ${g.player2.gunnerAngle}`);
});

test('Batch 1: fixed-wing airplane banking and solo close-camera controls stay intact', () => {
  const plane = launchDual({ aircraft: 'airplane', difficulty: 'rookie' });
  Object.assign(plane.player, { x: 0, z: 0, y: 18, angle: 0, bank: 0 });
  for (let i = 0; i < 15; i++) {
    plane.tick(DT, mergeCoopFrameControls({ moveX: 1, moveZ: 0, fromInputController: true }, { p2: { hasLiveInput: true } }, true));
  }
  assert.ok(plane.player.angle > 0.25 && Math.abs(plane.player.bank) > 0.1,
    `Airplane must continue banking and yawing cleanly (angle=${plane.player.angle.toFixed(2)}, bank=${plane.player.bank.toFixed(2)})`);
});

test('Batch 1: shared camera yaw is continuous across southbound 36.2->36.3m, all headings, U-turns, reduced motion, and downed states', () => {
  // 1. Exact 36.2 -> 36.3 m southbound check
  const c1 = computeCoopCinemaCamera({ x: 0, z: 0, y: 18, angle: Math.PI }, { x: 36.2, z: 0, y: 18, angle: Math.PI }, 16 / 9, 46.5, false);
  const c2 = computeCoopCinemaCamera({ x: 0, z: 0, y: 18, angle: Math.PI }, { x: 36.3, z: 0, y: 18, angle: Math.PI }, 16 / 9, 46.5, false);
  const shift01 = degDiff(camHeading(c1), camHeading(c2));
  assert.ok(shift01 < 3, `Expected <3 deg target shift across 36.2->36.3m, got ${shift01.toFixed(2)} deg`);

  // 2. Separation sweep across all 4 headings and both reducedMotion states
  for (const reduceMotion of [false, true]) {
    for (const h of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
      let prevHeading = null;
      let prevYaw = null;
      for (let sep = 8; sep <= 92; sep += 0.5) {
        const pose = computeCoopCinemaCamera(
          { x: 0, z: 0, y: 18, angle: h },
          { x: sep, z: 0, y: 18, angle: h },
          16 / 9,
          46.5,
          reduceMotion,
          { prevYaw, dt: DT }
        );
        const curH = camHeading(pose);
        if (prevHeading !== null) {
          const stepDeg = degDiff(prevHeading, curH);
          assert.ok(stepDeg < 5, `Discontinuous camera target at h=${h.toFixed(2)} sep=${sep} rm=${reduceMotion}: ${stepDeg.toFixed(2)} deg`);
        }
        prevHeading = curH;
        prevYaw = pose.yaw;
      }
      // Check both aircraft remain visible in frame at 10, 36, 60, and 90m
      for (const sep of [10, 36, 60, 90]) {
        const p1 = { x: -sep * 0.5, z: 0, y: 18, angle: h };
        const p2 = { x: sep * 0.5, z: 0, y: 18, angle: h };
        const pose = computeCoopCinemaCamera(p1, p2, 16 / 9, 46.5, reduceMotion);
        const n1 = projectToNdc(pose, p1, 16 / 9, reduceMotion ? 44 : 46.5);
        const n2 = projectToNdc(pose, p2, 16 / 9, reduceMotion ? 44 : 46.5);
        assert.ok(Math.abs(n1.x) <= 0.9 && Math.abs(n1.y) <= 0.9 && n1.z <= 1, `P1 outside view at sep=${sep}, h=${h.toFixed(2)}`);
        assert.ok(Math.abs(n2.x) <= 0.9 && Math.abs(n2.y) <= 0.9 && n2.z <= 1, `P2 outside view at sep=${sep}, h=${h.toFixed(2)}`);
      }
    }
  }

  // 3. Full 360-degree U-turn sweep at separations 10, 36, 60, 90m with prevYaw + dt
  for (const sep of [10, 36, 60, 90]) {
    let prevHeading = null;
    let prevYaw = 0;
    for (let deg = 0; deg <= 360; deg += 3) {
      const h = (deg * Math.PI) / 180;
      const pose = computeCoopCinemaCamera(
        { x: 0, z: 0, y: 18, angle: h },
        { x: sep, z: 0, y: 18, angle: h },
        16 / 9,
        46.5,
        false,
        { prevYaw, dt: DT }
      );
      const curH = camHeading(pose);
      if (prevHeading !== null) {
        const stepDeg = degDiff(prevHeading, curH);
        assert.ok(stepDeg < 6, `Camera jump during U-turn at sep=${sep} deg=${deg}: ${stepDeg.toFixed(2)} deg`);
      }
      prevHeading = curH;
      prevYaw = pose.yaw;
    }
  }

  // 4. Both downed states remain continuous and north-up stays locked to 0
  for (const downedState of [{ p1Down: true, p2Down: false }, { p1Down: false, p2Down: true }]) {
    const p1 = { x: -18, z: 0, y: 18, angle: Math.PI, downed: downedState.p1Down };
    const p2 = { x: 18, z: 0, y: 18, angle: 0, downed: downedState.p2Down };
    const northPose = computeCoopCinemaCamera(p1, p2, 16 / 9, 46.5, false, { northUp: true });
    assert.ok(degDiff(camHeading(northPose), 0) < 0.1, 'North-up shared camera must stay locked to 0 deg regardless of downed state');
    const chaseStep = computeCoopCinemaCamera(p1, p2, 16 / 9, 46.5, false, { prevYaw: Math.PI / 2, dt: DT });
    assert.ok(degDiff(camHeading(chaseStep), Math.PI / 2) < 6, 'Downed transition with prevYaw must slew smoothly without snap');
  }
});

test('Batch 1: render interpolator interpolates both P1 and P2 poses for jitter-free shared camera framing', () => {
  const interp = createRenderInterpolator();
  assert.equal(typeof interp.samplePlayer2, 'function', 'renderInterpolator must expose samplePlayer2');
  const game = {
    state: 'playing',
    hitstopTimer: 0,
    player: { x: 0, y: 18, z: 0, angle: 0, bank: 0, pitch: 0 },
    player2: { x: 10, y: 18, z: 0, angle: 0, bank: 0, pitch: 0 },
    enemies: [],
    shots: [],
  };
  interp.captureBeforeStep(game);
  game.player.x = 2;
  game.player2.x = 14;
  game.player2.angle = 0.4;
  const pose1 = interp.samplePlayer(game, DT * 0.5, DT);
  const pose2 = interp.samplePlayer2(game, DT * 0.5, DT);
  assert.ok(Math.abs(pose1.x - 1) < 1e-4);
  assert.ok(Math.abs(pose2.x - 12) < 1e-4, `Expected interpolated P2 x=12, got ${pose2.x}`);
  assert.ok(Math.abs(pose2.angle - 0.2) < 1e-4, `Expected interpolated P2 angle=0.2, got ${pose2.angle}`);
});

test('Batch 1: offscreen partner arrow tracks EITHER P1 or P2 when offscreen', () => {
  const mkEl = () => {
    const child0 = { style: {} };
    const child1 = { textContent: '' };
    return {
      hidden: true,
      dataset: {},
      style: {},
      classList: { toggle() {}, contains() { return false; } },
      firstElementChild: child0,
      lastElementChild: child1,
      getBoundingClientRect() { return { bottom: 0 }; },
    };
  };
  const elements = {
    '#target-pointer': mkEl(),
    '#threat-pointer': mkEl(),
    '#p2-pointer': mkEl(),
    '#boss-hud': mkEl(),
    '#hud': mkEl(),
    '#toast': mkEl(),
  };
  const prevDoc = globalThis.document;
  globalThis.document = {
    querySelector: (sel) => elements[sel] || null,
    getElementById: () => null,
  };
  try {
    const g = launchDual();
    g.player.x = -80; g.player.z = 60; g.player.y = 18;
    g.player2.x = 0; g.player2.z = 0; g.player2.y = 18;
    const cam = new THREE.PerspectiveCamera(46.5, 16 / 9, 0.2, 700);
    cam.position.set(0, 30, 26);
    cam.lookAt(0, 18, 0);
    cam.updateMatrixWorld();
    const view = {
      game: g,
      width: 1280,
      height: 720,
      camera: cam,
      hazardLabels: new Map(),
      rescueLabels: new Map(),
      interceptorLabels: { warning: mkEl(), detail: mkEl(), nearMiss: mkEl(), alerts: null },
      labels: [],
      enemyModels: new Map(),
      project(x, y, z) {
        const v = new THREE.Vector3(x, y, z).project(cam);
        return { x: (v.x * 0.5 + 0.5) * 1280, y: (-0.5 * v.y + 0.5) * 720, visible: v.z < 1 && v.z > 0 };
      },
    };
    // P1 is offscreen while P2 is centered -> offscreen partner pointer must show SUNBIRD!
    updateViewLabels(view, null);
    assert.equal(elements['#p2-pointer'].hidden, false, 'Expected partner pointer visible when P1 is offscreen');
    assert.match(elements['#p2-pointer'].lastElementChild.textContent, /SUNBIRD/i);
  } finally {
    globalThis.document = prevDoc;
  }
});
