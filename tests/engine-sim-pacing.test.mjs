import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { FlightGame } from '../src/game.js';
import { altitudeLimits, isBlocked } from '../src/altitude.js';
import { worldEntry } from '../src/air-combat.js';
import { rayAabbDistance } from '../src/los-occlusion.js';
import {
  SPATIAL_HASH_MIN_OBSTACLES,
  buildObstacleSpatialGrid,
  queryObstacleBox,
} from '../src/engine/spatial-hash.js';
import {
  compactInPlace,
  ObjectPool,
  LruResourceCache,
} from '../src/engine/object-pool.js';
import {
  HANGAR_BOOT_DEFER_MS,
  consumeOneShotControls,
  stepFixedSimulation,
  computeRenderAlpha,
  interpolatePose,
  interpolateAngle,
} from '../src/engine/frame-pacing.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('PERF-015: spatial-hash skips sparse arenas (<24) with zero grid overhead and matches exact linear scan on 120-obstacle dense maps', () => {
  assert.equal(SPATIAL_HASH_MIN_OBSTACLES, 24);
  const sparse = [
    { x: 0, z: 0, w: 10, d: 10, h: 20 },
    { x: 25, z: -15, w: 8, d: 8, h: 16 },
  ];
  assert.equal(buildObstacleSpatialGrid(sparse), null);
  assert.equal(queryObstacleBox(sparse, -5, 5, -5, 5), sparse);

  // Build deterministic 120-obstacle dense urban city grid
  const dense = [];
  for (let i = 0; i < 120; i++) {
    const row = Math.floor(i / 12);
    const col = i % 12;
    dense.push({
      x: -110 + col * 19 + (row % 2) * 3,
      z: -95 + row * 18,
      w: 8 + (i % 5) * 2,
      d: 8 + ((i * 3) % 5) * 2,
      h: 14 + (i % 7) * 5,
      bottom: i % 17 === 0 ? 9 : undefined,
    });
  }

  const grid = buildObstacleSpatialGrid(dense);
  assert.ok(grid, 'dense obstacle array builds spatial grid');
  assert.equal(Object.keys(dense).includes('_spatialGrid'), false, '_spatialGrid must be non-enumerable');

  // Compare spatial query candidates against exact brute-force AABB overlap across 80 query windows
  const outBuf = queryObstacleBox(dense, -20, 20, -20, 20);
  for (let q = 0; q < 80; q++) {
    const cx = -115 + (q * 31) % 230;
    const cz = -100 + (q * 23) % 200;
    const r = 4 + (q % 18);
    const minX = cx - r, maxX = cx + r, minZ = cz - r, maxZ = cz + r;
    const got = new Set(queryObstacleBox(dense, minX, maxX, minZ, maxZ));
    for (const o of dense) {
      const overlaps = (o.x + o.w * 0.5 >= minX) && (o.x - o.w * 0.5 <= maxX) &&
        (o.z + o.d * 0.5 >= minZ) && (o.z - o.d * 0.5 <= maxZ);
      if (overlaps) {
        assert.equal(got.has(o), true, `spatial hash missed overlapping obstacle at query ${q}`);
      }
    }
  }
  assert.equal(queryObstacleBox(dense, 0, 2, 0, 2), outBuf, 'reuses internal candidate buffer with zero array allocation');

  // Verify FlightGame, altitudeLimits, isBlocked, worldEntry, and rayAabbDistance parity vs linear copy
  const gSpatial = new FlightGame({ stage: 0 });
  gSpatial.setObstacles(dense);
  const gLinear = new FlightGame({ stage: 0 });
  const unindexedProxy = new Proxy(dense.slice(), {
    get(target, prop, receiver) {
      if (prop === '_spatialGrid') return null;
      return Reflect.get(target, prop, receiver);
    },
  });
  gLinear.obstacles = unindexedProxy;

  for (let i = 0; i < 40; i++) {
    const px = -90 + i * 4.5;
    const pz = -75 + (i * 11) % 150;
    const py = 8 + (i % 5) * 6;
    assert.deepEqual(altitudeLimits(gSpatial, px, pz, py, 2.2), altitudeLimits(gLinear, px, pz, py, 2.2));
    assert.equal(isBlocked(gSpatial, px, pz, 2.2, py), isBlocked(gLinear, px, pz, 2.2, py));
    const start = { x: px, y: py, z: pz };
    const end = { x: px + 28, y: py - 2, z: pz - 24 };
    assert.equal(worldEntry(start, end, gSpatial), worldEntry(start, end, gLinear));
    assert.equal(
      rayAabbDistance(px, py, pz, 0.6, -0.1, -0.8, 90, dense),
      rayAabbDistance(px, py, pz, 0.6, -0.1, -0.8, 90, dense.slice(0, 20).concat(dense.slice(20)))
    );
  }

  // Mutation safety: pushing a new obstacle invalidates and rebuilds automatically
  dense.push({ x: 500, z: 500, w: 10, d: 10, h: 30 });
  const hitAdded = queryObstacleBox(dense, 496, 504, 496, 504);
  assert.equal(hitAdded.length, 1);
  assert.equal(hitAdded[0].x, 500);
});

test('PERF-015 & PERF-020: compactInPlace, ObjectPool, and LruResourceCache operate with zero leaks and deterministic bounds', () => {
  const items = [{ id: 1, dead: false }, { id: 2, dead: true }, { id: 3, dead: false }, { id: 4, dead: true }];
  const sameRef = compactInPlace(items, (x) => !x.dead);
  assert.equal(sameRef, items);
  assert.deepEqual(items.map((x) => x.id), [1, 3]);

  const pool = new ObjectPool(
    () => ({ x: 0, y: 0, active: false }),
    (obj) => { obj.x = 0; obj.y = 0; obj.active = false; }
  );
  pool.prewarm(4);
  assert.equal(pool.stats.free, 4);
  const a = pool.acquire();
  a.x = 42;
  a.active = true;
  assert.equal(pool.stats.active, 1);
  pool.release(a);
  assert.equal(pool.stats.active, 0);
  const b = pool.acquire();
  assert.equal(b, a, 'reuses pooled instance without allocation');
  assert.equal(b.x, 0, 'reset callback cleared state on release');

  const evicted = [];
  const lru = new LruResourceCache({
    maxUnusedEntries: 2,
    maxUnusedBytes: 100,
    onEvict: (key, val) => evicted.push([key, val]),
  });
  lru.acquire('texA', () => ({ id: 'A' }), 40);
  lru.acquire('texB', () => ({ id: 'B' }), 40);
  lru.acquire('texC', () => ({ id: 'C' }), 40);
  // Release A, B, C -> A must evict because maxUnusedEntries === 2 and 3*40 > 100
  lru.release('texA');
  lru.release('texB');
  assert.equal(evicted.length, 0);
  lru.release('texC');
  assert.equal(evicted.length, 1);
  assert.equal(evicted[0][0], 'texA');

  // Re-acquiring warm texB hits cache without recreating
  let recreated = false;
  const hitB = lru.acquire('texB', () => { recreated = true; return { id: 'B2' }; }, 40);
  assert.equal(recreated, false);
  assert.equal(hitB.id, 'B');
  lru.release('texB');
  lru.flushUnused();
  assert.equal(lru.unusedCount, 0);
});

test('PERF-008: multi-tick catch-up frame (dt=0.05 -> 3 ticks) consumes rocket/flare triggers once while preserving held fire', () => {
  const game = new FlightGame({ stage: 0, aircraft: 'helicopter', difficulty: 'rookie' });
  game.enemies = [];
  game.spawnClock = Infinity;
  game.start();
  const initialRockets = game.player.rockets;
  assert.ok(initialRockets >= 2, 'player starts with multiple rockets');

  const controls = {
    moveX: 0,
    moveZ: 0,
    vertical: 0,
    firing: true,
    rocket: true,
    flare: true,
    shield: false,
    suppress: false,
    wingmateCmd: true,
    wingmateDoctrine: true,
    radioChoice: 'alpha',
    wheelTrimDelta: 1.5,
  };

  const nextAcc = stepFixedSimulation(0.05, game, controls, 1 / 60);
  assert.ok(nextAcc >= 0 && nextAcc < 1 / 60);
  assert.equal(
    game.player.rockets,
    initialRockets - 1,
    'exactly 1 rocket must fire across a 3-tick catch-up frame'
  );
  assert.equal(controls.rocket, false);
  assert.equal(controls.flare, false);
  assert.equal(controls.radioChoice, null);
  assert.equal(controls.wheelTrimDelta, 0);
  assert.equal(controls.firing, true, 'continuous held fire remains active across sub-steps');

  // Also verify consumeOneShotControls directly
  const sample = { rocket: true, coolant: true, boost: true };
  consumeOneShotControls(sample);
  assert.equal(sample.rocket, false);
  assert.equal(sample.coolant, false);
  assert.equal(sample.boost, true);
});

test('PERF-011 & PERF-014: render pose interpolation smooths sub-tick alpha, snaps across teleports, and Hangar boot deferral eliminates 1200ms wait', () => {
  assert.ok(HANGAR_BOOT_DEFER_MS <= 100, 'Hangar WebGL deferral must be <= 100ms instead of 1200ms');
  const mainSrc = fs.readFileSync(path.join(ROOT, 'src/main.js'), 'utf8');
  assert.equal(/,\s*1200\s*\)/.test(mainSrc), false, 'hardcoded 1200ms Hangar deferral removed from src/main.js');

  assert.equal(computeRenderAlpha(0.5 / 60, 1 / 60, false), 0.5);
  assert.equal(computeRenderAlpha(0.5 / 60, 1 / 60, true), 1.0, 'paused/hitstop/respawn snaps alpha to 1');

  const out = { x: 0, y: 0, z: 0 };
  interpolatePose({ x: 10, y: 20, z: 30 }, { x: 20, y: 24, z: 50 }, 0.5, out);
  assert.deepEqual(out, { x: 15, y: 22, z: 40 });

  // Respawn teleport (>36m jump in single tick) snaps directly to current pose without streaking
  interpolatePose({ x: -80, y: 18, z: -60 }, { x: 0, y: 18, z: 0 }, 0.25, out);
  assert.deepEqual(out, { x: 0, y: 18, z: 0 });

  // Shortest-arc angle wrap across -PI / +PI boundary
  const mid = interpolateAngle(Math.PI - 0.1, -Math.PI + 0.1, 0.5);
  assert.ok(Math.abs(Math.abs(mid) - Math.PI) < 1e-6);
});
