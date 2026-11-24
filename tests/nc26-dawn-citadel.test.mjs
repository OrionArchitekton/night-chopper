import assert from 'node:assert/strict';
import test from 'node:test';
import { Raycaster, Scene, Vector3 } from 'three';
import { HULL_CLEARANCE } from '../src/altitude.js';
import { createEnvironmentArt } from '../src/environment-art.js';
import { FlightGame } from '../src/game.js';
import { createSurfacePolish } from '../src/surface-polish.js';
import { createWorld } from '../src/world.js';

const stage = 5;
const gate = { x: -32.8, z: 23.4 };
const dt = 1 / 60;

function makeScene(aircraft = 'helicopter') {
  const game = new FlightGame({ stage, aircraft, difficulty: 'rookie' });
  const world = createWorld(new Scene(), game.mission);
  const original = world.obstacles.slice();
  const paving = world.group.getObjectByName('box:ground').material;
  const originalPaving = { color: paving.color.clone(), shader: paving.onBeforeCompile, key: paving.customProgramCacheKey };
  const art = createEnvironmentArt(world, game.mission);
  game.setObstacles(world.obstacles);
  game.start();
  return { world, game, original, art, paving, originalPaving };
}

test('the rendered gate matches its physical underside, sides and overflight interval', () => {
  const { game, world, art } = makeScene();
  try {
    const span = world.obstacles.find(o => o.nc26 === 'gate-bridge');
    assert.ok(span && Number.isFinite(span.bottom));
    const ray = new Raycaster(new Vector3(gate.x, 18, gate.z), new Vector3(0, 1, 0));
    for (const quality of ['high', 'low']) {
      for (const reduceMotion of [false, true]) {
        art.userData.update({ quality, reduceMotion });
        const visible = art.children.filter(mesh => mesh.visible);
        assert.ok(visible.length > 0);
        const underside = ray.intersectObjects(visible).at(0);
        assert.ok(underside && Math.abs(underside.point.y - span.bottom) < .02);
        for (let z = 18; z <= 29; z += .25) {
          const x = -1.4 * z;
          assert.equal(game.isBlocked(x, z, 2.4, 18), false, 'southwest radial underflight');
          assert.equal(game.isBlocked(x, z, 2.4, 28), false, 'southwest radial overflight');
        }
        assert.equal(game.altitudeLimits(gate.x, gate.z, 18).max, span.bottom - HULL_CLEARANCE);
        assert.equal(game.isBlocked(gate.x, gate.z, 2.4, 22), true);
        assert.equal(game.isBlocked(gate.x, gate.z, 2.4, 28), false);
      }
    }
    const piers = world.obstacles.filter(o => o.nc26 === 'gate-pier');
    assert.equal(piers.length, 2);
    for (const p of piers) assert.equal(game.isBlocked(p.x, p.z, 2.4, p.h / 2), true);
  } finally { art.userData.dispose(); world.dispose(); }
});

test('all eight pickup centers and the moving convoy retain safe flight altitude in both aircraft', () => {
  for (const aircraft of ['helicopter', 'airplane']) {
    const { game, world, art } = makeScene(aircraft);
    try {
      assert.equal(game.rescues.length, 6);
      assert.equal(game.totalRescues, 8);
      const roofs = game.rescues.filter(r => !r.platform);
      assert.equal(roofs.length, 5);
      for (const roof of roofs) {
        const y = game.pickupAltitude(roof);
        assert.ok(game.inRescueAltitudeRange(roof, y));
        assert.equal(game.isBlocked(roof.x, roof.z, 2.4, y), false);
        assert.equal(game.altitudeLimits(roof.x, roof.z, y).min, roof.y + HULL_CLEARANCE);
      }
      const convoy = game.rescues.find(r => r.platform);
      assert.deepEqual(convoy.platform.path, [{ x: -45, z: 0 }, { x: 43, z: 0 }]);
      const [start, end] = convoy.platform.path;
      const duration = 2 * Math.hypot(end.x - start.x, end.z - start.z) / convoy.platform.speed;
      for (let i = 0; i <= 200; i++) {
        game.time = duration * i / 200;
        game.updateMovingRescues();
        const y = game.pickupAltitude(convoy);
        assert.equal(game.isBlocked(convoy.x, convoy.z, 2.4, y), false);
        assert.equal(game.altitudeLimits(convoy.x, convoy.z, y).surface, convoy.y);
      }
      // Approach the survivor from above and descend with real collective on the helicopter.
      if (aircraft === 'helicopter') {
        const roof = roofs[0];
        Object.assign(game.player, { x: roof.x, z: roof.z, y: 36, vx: 0, vz: 0 });
        for (let i = 0; i < 150; i++) game.updateFlight(dt, { vertical: -1 });
        for (let i = 0; i < 180; i++) {
          game.updateFlight(dt, {});
          game.updateRescues(dt);
        }
        assert.equal(roof.status, 'aboard');
        assert.ok(game.player.y >= roof.y + HULL_CLEARANCE);
      }
    } finally { art.userData.dispose(); world.dispose(); }
  }
});

test('both flight models traverse the radial gate at cruise and after a climb', () => {
  const radial = new Vector3(1.4, 0, -1).normalize();
  for (const aircraft of ['helicopter', 'airplane']) {
    const { game, world, art } = makeScene(aircraft);
    try {
      for (const y of [18, 28]) {
        const start = {
          x: gate.x - 9 * radial.x, z: gate.z - 9 * radial.z, y,
          angle: Math.atan2(radial.x, -radial.z),
          vx: game.speed * radial.x, vy: 0, vz: game.speed * radial.z
        };
        Object.assign(game.player, start);
        const input = aircraft === 'airplane' ? {} : { moveX: radial.x, moveZ: radial.z };
        for (let i = 0; i < 42; i++) game.updateFlight(dt, input);
        assert.ok(game.player.x > gate.x + 5 && game.player.z < gate.z - 4);
        assert.equal(game.player.y, y);
        assert.equal(game.damageTaken, 0);
      }
    } finally { art.userData.dispose(); world.dispose(); }
  }
});

test('shops and terrace steps leave the radial avenues and convoy street open', () => {
  const { world, art } = makeScene();
  try {
    const streetFronts = world.obstacles.filter(o =>
      ['house-foundation', 'awning', 'terrace-step', 'gate-foot'].includes(o.nc26));
    for (const solid of streetFronts) {
      for (const road of world.roads.segments) {
        const dx = road.x2 - road.x1, dz = road.z2 - road.z1;
        const samples = Math.ceil(Math.hypot(dx, dz) * 4);
        for (let i = 0; i <= samples; i++) {
          const t = i / samples;
          const gapX = Math.max(0, Math.abs(road.x1 + t * dx - solid.x) - solid.w / 2);
          const gapZ = Math.max(0, Math.abs(road.z1 + t * dz - solid.z) - solid.d / 2);
          assert.ok(Math.hypot(gapX, gapZ) >= road.width / 2, solid.nc26 + ' crosses a street');
        }
      }
    }
  } finally { art.userData.dispose(); world.dispose(); }
});

test('the new masonry leaves a sightline from the settled mission camera to the western winch', () => {
  const { game, world, art } = makeScene();
  try {
    const site = game.rescues[0];
    const aircraft = new Vector3(site.x - 2.4, 18, site.z + .7);
    const survivor = new Vector3(site.x, site.y + 1, site.z);
    for (const cameraHeight of [65, 80]) { // Stock mission camera in landscape and portrait.
      const camera = aircraft.clone().add(new Vector3(0, cameraHeight, 61));
      for (const subject of [aircraft, survivor]) {
        const line = subject.clone().sub(camera);
        const ray = new Raycaster(camera, line.clone().normalize(), 0, line.length() - .1);
        assert.equal(ray.intersectObject(art, true).length, 0, 'gate or terrace hides the winch');
      }
    }
  } finally { art.userData.dispose(); world.dispose(); }
});

test('rebuilding citadel art keeps one set of colliders and releases it with the last owner', () => {
  const { game, world, original, art, paving, originalPaving } = makeScene();
  const installed = world.obstacles.slice();
  const second = createEnvironmentArt(world, game.mission);
  try {
    assert.ok(installed.length > original.length);
    assert.deepEqual(world.obstacles, installed);
    art.userData.dispose();
    art.userData.dispose();
    assert.deepEqual(world.obstacles, installed);
    second.userData.dispose();
    assert.deepEqual(world.obstacles, original);
    assert.ok(paving.color.equals(originalPaving.color));
    assert.equal(paving.onBeforeCompile, originalPaving.shader);
    assert.equal(paving.customProgramCacheKey, originalPaving.key);
    // The compatibility renderer draws the stock citadel. Its flight space follows that scene.
    const fallback = createSurfacePolish(world, game.mission, { compatibility: true });
    try {
      assert.equal(fallback.getObjectByName('Environment art / citadel'), undefined);
      assert.deepEqual(world.obstacles, original);
    } finally { fallback.userData.dispose(); }
  } finally { second.userData.dispose(); art.userData.dispose(); world.dispose(); }
});
