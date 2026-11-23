import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { FlightGame } from '../src/game.js';
import { WORLD, clamp } from '../src/config.js';
import { CRUISE_ALTITUDE, HULL_CLEARANCE, updateAltitude } from '../src/altitude.js';
import { createAirplane } from '../src/airplane.js';
import { validateBufferGeometryInvariants } from '../src/geometry-invariants.js';
import { FlightInput, JOYSTICK_DEAD_ZONE } from '../src/input.js';
import { computeArenaSoftBank, computeSmartAltitudeCommand } from '../src/smart-flight.js';

const DT = 1 / 60;

test('computeSmartAltitudeCommand yields immediately to manual R/F/touch/wheel input and smartAltitude=false', () => {
  const game = new FlightGame({ stage: 0, aircraft: 'helicopter' });
  game.start();
  game.enemies = [];
  Object.assign(game.player, { x: 0, z: 0, y: 32, vx: 0, vz: 0, vy: 0 });

  // Without manual input, smart assist wants to descend toward cruise (18m)
  const auto = computeSmartAltitudeCommand(game, {}, DT);
  assert.equal(auto.mode, 'cruise');
  assert.ok(auto.command < 0);

  // Manual R (+1) overrides immediately even when way above cruise
  const climb = computeSmartAltitudeCommand(game, { altitude: 1 }, DT);
  assert.equal(climb.mode, 'manual');
  assert.equal(climb.command, 1);

  // Manual F / vertical (-1) overrides immediately even near floor
  game.player.y = 3.2;
  const descend = computeSmartAltitudeCommand(game, { vertical: -1 }, DT);
  assert.equal(descend.mode, 'manual');
  assert.equal(descend.command, -1);

  // Touch climb/descend flags override immediately
  const touchClimb = computeSmartAltitudeCommand(game, { climb: true }, DT);
  assert.equal(touchClimb.mode, 'manual');
  assert.equal(touchClimb.command, 1);

  const touchDescend = computeSmartAltitudeCommand(game, { descend: true }, DT);
  assert.equal(touchDescend.mode, 'manual');
  assert.equal(touchDescend.command, -1);

  // Mouse wheel trim pulse overrides immediately
  game.player.y = 32;
  const wheelDelta = computeSmartAltitudeCommand(game, { wheelTrimDelta: 0.6 }, DT);
  assert.equal(wheelDelta.mode, 'manual');
  assert.equal(wheelDelta.command, 0.6);

  const wheelOffset = computeSmartAltitudeCommand(game, { altitude: 0, wheelTrimOffset: -0.4 }, DT);
  assert.equal(wheelOffset.mode, 'manual');
  assert.equal(wheelOffset.command, -0.4);

  // smartAltitude === false completely disables smart assist
  game.settings = { smartAltitude: false };
  const disabledIdle = computeSmartAltitudeCommand(game, { altitude: 0 }, DT);
  assert.equal(disabledIdle.mode, 'manual');
  assert.equal(disabledIdle.command, 0);

  const disabledManual = computeSmartAltitudeCommand(game, { altitude: 0.8 }, DT);
  assert.equal(disabledManual.mode, 'manual');
  assert.equal(disabledManual.command, 0.8);
});

test('smart_terrain triggers immediate climb bias for low clearance and ahead obstacles', () => {
  const game = new FlightGame({ stage: 0, aircraft: 'helicopter' });
  game.start();
  game.enemies = [];

  // Low altitude over land slab (y = 3.2 vs surface 1.05 + 1.8 = 2.85)
  Object.assign(game.player, { x: game.mission.base.x + 18, z: game.mission.base.z, y: 3.1, vx: 0, vz: 0, vy: -1 });
  const lowRes = computeSmartAltitudeCommand(game, {}, DT);
  assert.equal(lowRes.mode, 'smart_terrain');
  assert.ok(lowRes.command > 0.2, `expected climb command > 0.2 near floor, got ${lowRes.command}`);
  assert.ok(lowRes.targetY > game.player.y);

  // Obstacle ahead in velocity corridor
  game.setObstacles([{ x: 20, z: 0, w: 12, d: 12, h: 28 }]);
  Object.assign(game.player, { x: 0, z: 0, y: 18, vx: 20, vz: 0, vy: 0 });
  const obstacleRes = computeSmartAltitudeCommand(game, {}, DT);
  assert.equal(obstacleRes.mode, 'smart_terrain');
  assert.ok(obstacleRes.command > 0.3, `expected climb ahead of 28m obstacle, got ${obstacleRes.command}`);
  assert.ok(obstacleRes.targetY >= 28 + HULL_CLEARANCE, `expected targetY above obstacle, got ${obstacleRes.targetY}`);

  // Under elevated rail bridge in Neon Crossing (stage 1) stays clear of underside
  const canal = new FlightGame({ stage: 1, aircraft: 'helicopter' });
  canal.start();
  canal.enemies = [];
  canal.setObstacles([{ x: 0, z: -21, w: 150, d: 7.2, h: 11.2, bottom: 8.6 }]);
  Object.assign(canal.player, { x: 0, z: -21, y: 4.5, vx: 0, vz: 10, vy: 0 });
  const underBridge = computeSmartAltitudeCommand(canal, {}, DT);
  assert.ok(underBridge.targetY <= 8.6 - HULL_CLEARANCE, `targetY (${underBridge.targetY}) must not push into bridge underside`);
});

test('smart_shelter smoothly descends to rescue height when in envelope with controlled speed', () => {
  for (const aircraft of ['helicopter', 'airplane']) {
    const game = new FlightGame({ stage: 0, aircraft });
    game.start();
    game.enemies = [];
    const site = game.rescues[0];
    const range = game.rescueAltitudeRange(site);

    Object.assign(game.player, {
      x: site.x + 12,
      z: site.z,
      y: range.max + 12,
      vx: aircraft === 'airplane' ? -28 : 2,
      vz: 0,
      vy: 0,
    });

    const res = computeSmartAltitudeCommand(game, {}, DT);
    assert.equal(res.mode, 'smart_shelter', `${aircraft} should enter smart_shelter in approach envelope`);
    assert.ok(res.command < 0, `${aircraft} above shelter should descend`);
    assert.ok(res.targetY >= range.min && res.targetY <= range.max, `${aircraft} targetY (${res.targetY}) inside [${range.min}, ${range.max}]`);

    // Simulate vertical convergence
    for (let i = 0; i < 180; i++) {
      const cmd = computeSmartAltitudeCommand(game, {}, DT);
      updateAltitude(game, cmd.command, DT);
    }
    assert.ok(game.inRescueAltitudeRange(site), `${aircraft} should converge into rescue altitude range (y=${game.player.y})`);
  }

  // Fast helicopter flyby should NOT dive into smart_shelter
  const fastHeli = new FlightGame({ stage: 0, aircraft: 'helicopter' });
  fastHeli.start();
  const site = fastHeli.rescues[0];
  Object.assign(fastHeli.player, { x: site.x + 12, z: site.z, y: 26, vx: 26, vz: 0, vy: 0 });
  const fastRes = computeSmartAltitudeCommand(fastHeli, {}, DT);
  assert.notEqual(fastRes.mode, 'smart_shelter');
});

test('smart_lz descends toward Home Base, captured FARP, or Forward Vessel when carrying onboard cargo', () => {
  const game = new FlightGame({ stage: 0, aircraft: 'helicopter' });
  game.start();
  game.enemies = [];
  game.cargo = 2;

  Object.assign(game.player, { x: game.mission.base.x + 14, z: game.mission.base.z, y: 26, vx: 4, vz: 0, vy: 0 });
  const baseLz = computeSmartAltitudeCommand(game, {}, DT);
  assert.equal(baseLz.mode, 'smart_lz');
  assert.ok(baseLz.command < 0);
  assert.ok(baseLz.targetY >= game.mission.base.y + HULL_CLEARANCE && baseLz.targetY <= 18);

  // Captured FARP with sarState.onboard also triggers smart_lz
  game.cargo = 0;
  game.sarState = { onboard: 1, cabinCapacity: 4 };
  game.farpPad = { x: 40, z: -40, y: 1.5, captured: true };
  Object.assign(game.player, { x: 48, z: -40, y: 24, vx: 0, vz: 0, vy: 0 });
  const farpLz = computeSmartAltitudeCommand(game, {}, DT);
  assert.equal(farpLz.mode, 'smart_lz');
  assert.ok(farpLz.command < 0);

  // Uncaptured FARP does NOT trigger smart_lz
  game.farpPad.captured = false;
  const uncaptured = computeSmartAltitudeCommand(game, {}, DT);
  assert.notEqual(uncaptured.mode, 'smart_lz');

  // Forward vessel in extractionZones triggers smart_lz
  game.extractionZones = { forwardVessel: { x: 92, z: 54, y: 2.0 } };
  Object.assign(game.player, { x: 84, z: 54, y: 25, vx: 0, vz: 0, vy: 0 });
  const vesselLz = computeSmartAltitudeCommand(game, {}, DT);
  assert.equal(vesselLz.mode, 'smart_lz');
  assert.ok(vesselLz.command < 0);
});

test('cruise stabilizes toward CRUISE_ALTITUDE with calm deadband and elevated canyon/glacier floor', () => {
  const game = new FlightGame({ stage: 0, aircraft: 'helicopter' });
  game.start();
  game.enemies = [];
  Object.assign(game.player, { x: 0, z: 0, y: 34, vx: 0, vz: 0, vy: 0 });

  for (let i = 0; i < 360; i++) {
    const res = computeSmartAltitudeCommand(game, {}, DT);
    assert.equal(res.mode, 'cruise');
    assert.equal(res.targetY, CRUISE_ALTITUDE);
    updateAltitude(game, res.command, DT);
  }
  assert.ok(Math.abs(game.player.y - CRUISE_ALTITUDE) < 0.4, `expected cruise settle near 18m, got ${game.player.y}`);

  // Inside deadband, hover stays completely calm (command === 0)
  game.player.y = CRUISE_ALTITUDE + 0.1;
  game.player.vy = 0;
  const calm = computeSmartAltitudeCommand(game, {}, DT);
  assert.equal(calm.mode, 'cruise');
  assert.equal(calm.command, 0);

  // Canyon & glacier cruise elevate gently while staying under 24m flak/icing ceiling
  for (const stage of [3, 8]) {
    const elevated = new FlightGame({ stage, aircraft: 'helicopter' });
    elevated.start();
    Object.assign(elevated.player, { x: 35, z: 0, y: 28, vx: 0, vz: 0, vy: 0 });
    const res = computeSmartAltitudeCommand(elevated, {}, DT);
    assert.equal(res.mode, 'cruise');
    assert.ok(res.targetY >= CRUISE_ALTITUDE && res.targetY < 24);
  }
});

test('computeArenaSoftBank applies smooth progressive turn-in near perimeter and releases once pointing inward', () => {
  const game = new FlightGame({ stage: 0, aircraft: 'airplane' });
  game.start();

  // Deep interior: inactive, respects manual steer 100%
  Object.assign(game.player, { x: 0, z: 0, angle: 0, vx: 0, vz: -31, bank: 0 });
  const interior = computeArenaSoftBank(game, { moveX: 0.4 }, DT);
  assert.equal(interior.active, false);
  assert.equal(interior.edgeFactor, 0);
  assert.equal(interior.yawCommand, 0.4);

  // Approaching east boundary facing east (angle = PI/2): progressive smoothstep bank
  Object.assign(game.player, { x: WORLD.maxX - 28, z: 0, angle: Math.PI / 2, vx: 31, vz: 0 });
  const outer = computeArenaSoftBank(game, { moveX: 0 }, DT);
  Object.assign(game.player, { x: WORLD.maxX - 16, z: 0, angle: Math.PI / 2, vx: 31, vz: 0 });
  const closer = computeArenaSoftBank(game, { moveX: 0 }, DT);
  assert.equal(closer.active, true);
  assert.ok(closer.edgeFactor > outer.edgeFactor && closer.edgeFactor < 1, 'edgeFactor ramps smoothly');
  assert.ok(closer.yawCommand < 0, 'facing east wall must turn left (negative yaw) back inward');
  assert.ok(Math.abs(closer.targetBank) <= 0.58);

  // Already turned back west inside the east margin: assist releases cleanly
  Object.assign(game.player, { x: WORLD.maxX - 12, z: 0, angle: -Math.PI / 2, vx: -31, vz: 0 });
  const inward = computeArenaSoftBank(game, { moveX: 0.5 }, DT);
  assert.equal(inward.edgeFactor, 0, 'inward heading inside margin must not fight the pilot');
  assert.equal(inward.yawCommand, 0.5);

  // Full soft-bank trajectory escape from edges & corners even with opposing turn input
  for (const start of [
    { x: WORLD.maxX - 4, z: 0, angle: Math.PI / 2, turn: 1 },
    { x: WORLD.minX + 4, z: 0, angle: -Math.PI / 2, turn: -1 },
    { x: 0, z: WORLD.minZ + 4, angle: 0, turn: -1 },
    { x: WORLD.maxX - 4, z: WORLD.maxZ - 4, angle: Math.PI * 0.75, turn: 1 },
  ]) {
    const p = game.player;
    Object.assign(p, { x: start.x, z: start.z, angle: start.angle, vx: Math.sin(start.angle) * 31, vz: -Math.cos(start.angle) * 31, bank: 0 });
    let turnedInside = false;
    for (let i = 0; i < 180; i++) {
      const sb = computeArenaSoftBank(game, { moveX: start.turn }, DT);
      const maxTurn = 1.85;
      p.angle = Math.atan2(Math.sin(p.angle + sb.yawCommand * maxTurn * DT), Math.cos(p.angle + sb.yawCommand * maxTurn * DT));
      p.bank += (sb.targetBank - p.bank) * (1 - Math.exp(-7 * DT));
      p.vx = Math.sin(p.angle) * 31;
      p.vz = -Math.cos(p.angle) * 31;
      p.x = clamp(p.x + p.vx * DT, WORLD.minX, WORLD.maxX);
      p.z = clamp(p.z + p.vz * DT, WORLD.minZ, WORLD.maxZ);
      if (p.x > WORLD.minX + 12 && p.x < WORLD.maxX - 12 && p.z > WORLD.minZ + 12 && p.z < WORLD.maxZ - 12) {
        turnedInside = true;
      }
    }
    assert.ok(turnedInside, `soft-bank should smoothly turn aircraft back inside from ${JSON.stringify(start)}`);
  }

  // Helicopter near north wall gets gentle inward velocity cushion
  const heli = new FlightGame({ stage: 0, aircraft: 'helicopter' });
  heli.start();
  Object.assign(heli.player, { x: 0, z: WORLD.minZ + 5, angle: 0, vx: 0, vz: -18 });
  const heliEdge = computeArenaSoftBank(heli, {}, DT);
  assert.equal(heliEdge.active, true);
  assert.ok(heliEdge.pushZ > 0, 'helicopter approaching north wall receives gentle +Z inward cushion');
});

test('FlightInput wheel trim integrates with computeSmartAltitudeCommand and disposes cleanly in bare Node without DOM', () => {
  assert.equal(JOYSTICK_DEAD_ZONE, 0.12);
  const prevWin = globalThis.window;
  const prevDoc = globalThis.document;
  const prevMatch = globalThis.matchMedia;
  const prevW = globalThis.innerWidth;
  const prevH = globalThis.innerHeight;

  try {
    delete globalThis.window;
    delete globalThis.document;
    delete globalThis.matchMedia;
    delete globalThis.innerWidth;
    delete globalThis.innerHeight;

    const canvas = new EventTarget();
    const input = new FlightInput(canvas);
    input.setEnabled(true);

    const game = new FlightGame({ stage: 0, aircraft: 'helicopter' });
    game.start();
    Object.assign(game.player, { x: 0, z: 0, y: 28, vx: 0, vz: 0, vy: 0 });

    const wheelEv = new Event('wheel', { cancelable: true });
    wheelEv.deltaY = -100;
    canvas.dispatchEvent(wheelEv);
    assert.equal(wheelEv.defaultPrevented, true);

    const s1 = input.readInput();
    const duringPulse = computeSmartAltitudeCommand(game, s1, DT);
    assert.equal(duringPulse.mode, 'manual', 'active wheel pulse overrides smart altitude immediately');
    assert.ok(duringPulse.command > 0);

    let s = s1;
    for (let i = 0; i < 60; i++) s = input.sample(undefined, DT);
    assert.equal(s.wheelTrimOffset, 0);
    const afterDecay = computeSmartAltitudeCommand(game, s, DT);
    assert.equal(afterDecay.mode, 'cruise', 'smart assist resumes cleanly once wheel trim decays');

    input.dispose();
    input.dispose();
  } finally {
    globalThis.window = prevWin;
    globalThis.document = prevDoc;
    globalThis.matchMedia = prevMatch;
    globalThis.innerWidth = prevW;
    globalThis.innerHeight = prevH;
  }
});

test('createAirplane exposes closed-solid articulated control surfaces and preserves geometry invariants', () => {
  const plane = createAirplane('#ff8754');
  const { ailerons, elevator, rudder, setControlSurfaces } = plane.userData;
  assert.ok(ailerons?.port && ailerons?.starboard, 'expected port and starboard ailerons');
  assert.ok(elevator && rudder, 'expected elevator and rudder pivots');
  assert.equal(typeof setControlSurfaces, 'function');

  // Every mesh geometry in the airplane model passes strict geometry invariants
  let meshCount = 0;
  let closedCount = 0;
  plane.traverse(node => {
    if (!node.isMesh) return;
    meshCount++;
    validateBufferGeometryInvariants(node.geometry, {
      label: node.name || 'airplane-mesh',
      requireUnitNormals: true,
    });
    if (node.geometry.userData?.closedSolid) closedCount++;
  });
  assert.ok(meshCount > 20);
  assert.ok(closedCount >= 7, `expected closedSolid hulls, wings, tail, fin, and control surfaces (>= 7), got ${closedCount}`);

  // Control surfaces deflect differentially for banking, pitch, and yaw
  setControlSurfaces({ bank: 0.45, pitch: 0.25, yaw: 0.4 });
  assert.ok(ailerons.port.rotation.x > 0.1 && ailerons.starboard.rotation.x < -0.1);
  assert.ok(elevator.rotation.x < -0.1);
  assert.ok(rudder.rotation.y > 0.1);

  // Reduced motion damps deflection cleanly
  setControlSurfaces({ bank: 0.45, pitch: 0.25, yaw: 0.4, reduced: true });
  assert.ok(Math.abs(ailerons.port.rotation.x) < 0.2);

  // Disposal is idempotent
  let disposed = 0;
  ailerons.port.traverse(node => {
    if (node.isMesh) node.geometry.addEventListener('dispose', () => disposed++);
  });
  plane.userData.dispose();
  plane.userData.dispose();
  assert.equal(disposed, 1);
});

test('computeSmartAltitudeCommand clamps commands cleanly and handles NaN or empty inputs safely', () => {
  const resEmpty = computeSmartAltitudeCommand(null, null, NaN);
  assert.ok(Number.isFinite(resEmpty.command) && resEmpty.command >= -1 && resEmpty.command <= 1);
  assert.ok(Number.isFinite(resEmpty.targetY));

  const resOver = computeSmartAltitudeCommand({ player: { y: 18 } }, { altitude: 5 }, DT);
  assert.equal(resOver.mode, 'manual');
  assert.equal(resOver.command, 1);

  const resUnder = computeSmartAltitudeCommand({ player: { y: 18 } }, { altitude: -5 }, DT);
  assert.equal(resUnder.mode, 'manual');
  assert.equal(resUnder.command, -1);

  const resNan = computeSmartAltitudeCommand({ player: { y: 18 } }, { altitude: NaN, vertical: NaN }, DT);
  assert.ok(Number.isFinite(resNan.command) && resNan.command >= -1 && resNan.command <= 1);
  assert.equal(resNan.mode, 'cruise');

  // Airplane resource disposal covers every geometry and material exactly once
  const plane = createAirplane('#7cd9e9');
  const resources = new Set();
  const counts = new Map();
  plane.traverse(node => {
    if (!node.isMesh) return;
    if (node.geometry) resources.add(node.geometry);
    for (const mat of Array.isArray(node.material) ? node.material : [node.material]) {
      if (mat) resources.add(mat);
    }
  });
  for (const r of resources) r.addEventListener('dispose', () => counts.set(r, (counts.get(r) || 0) + 1));
  plane.userData.dispose();
  plane.userData.dispose();
  assert.equal(counts.size, resources.size);
  for (const c of counts.values()) assert.equal(c, 1);
});
