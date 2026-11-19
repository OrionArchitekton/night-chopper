import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { MISSIONS, WORLD } from '../src/config.js';
import { FlightGame } from '../src/game.js';
import { createWorld } from '../src/world.js';
import { createSurfacePolish } from '../src/surface-polish.js';
import { buildDistrictLandmarks } from '../src/district-landmarks.js';
import { createEnvironmentArt } from '../src/environment-art.js';
import { createVfxManager } from '../src/vfx.js';
import { createRoleEnemy } from '../src/dynamic-models.js';

const DT = 1 / 60;

test('all ten missions author northern skyline landmarks clear of playable space with single disposal', () => {
  for (const mission of MISSIONS) {
    const parts = [];
    const recorder = {
      box(color, x, y, z, w, h, d, style = 'solid', tier = 'all') {
        parts.push({ kind: 'box', color, x, y, z, w, h, d, maxZ: z + d * 0.5, style, tier });
      },
      beam(color, a, b, radius, style = 'solid', tier = 'all') {
        parts.push({ kind: 'beam', color, a, b, radius, maxZ: Math.max(a[2], b[2]), style, tier });
      },
      quad(color, a, b, c, d, style = 'solid', tier = 'all') {
        parts.push({ kind: 'quad', color, maxZ: Math.max(a[2], b[2], c[2], d[2]), pts: [a, b, c, d], style, tier });
      },
      tri(color, a, b, c, style = 'solid', tier = 'all') {
        parts.push({ kind: 'tri', color, maxZ: Math.max(a[2], b[2], c[2]), pts: [a, b, c], style, tier });
      },
      slope() {}
    };
    const fakeWorld = {
      obstacles: [],
      layout: { sites: mission.sites, roads: [] }
    };
    buildDistrictLandmarks(recorder, fakeWorld, mission);
    assert.ok(parts.length >= 4, `${mission.name}: expected multi-part district landmark geometry`);
    if (mission.mapKind !== 'harbor') {
      const maxZ = Math.max(...parts.map(p => p.maxZ));
      assert.ok(maxZ <= WORLD.minZ + 6, `${mission.name}: landmark intrudes south past ${maxZ}`);
    }

    const scene = new THREE.Scene();
    const world = createWorld(scene, mission);
    const art = createEnvironmentArt(world, mission);
    assert.ok(art, `${mission.name}: createEnvironmentArt missing`);
    const tracked = new Set();
    art.traverse(o => {
      if (!o.isMesh && !o.isInstancedMesh) return;
      const pos = o.geometry.getAttribute('position');
      assert.ok(pos && pos.array.every(Number.isFinite), `${mission.name}: non-finite landmark vertices`);
      tracked.add(o.geometry);
      tracked.add(o.material);
      if (o.isInstancedMesh) tracked.add(o);
    });
    const disposals = new Map();
    for (const r of tracked) r.addEventListener('dispose', () => disposals.set(r, (disposals.get(r) || 0) + 1));
    art.userData.dispose();
    art.userData.dispose();
    for (const r of tracked) assert.equal(disposals.get(r), 1, `${mission.name}: art resource not disposed once`);
    world.dispose();
  }
});

test('world-remaster 3-rock variants, surf wedges, clutter, and mist toggle quality tiers and dispose once', () => {
  for (const kind of ['harbor', 'canyon', 'glacier', 'volcano']) {
    const mission = MISSIONS.find(m => m.mapKind === kind);
    const scene = new THREE.Scene();
    const world = createWorld(scene, mission);
    const polish = createSurfacePolish(world, mission);
    const remaster = polish.getObjectByName('World remaster / ' + kind);
    assert.ok(remaster.children.some(c => c.name === 'remaster-shore-rocks'), `${kind}: missing rock variant 0`);
    assert.ok(remaster.children.some(c => c.name === 'remaster-shore-rocks-1'), `${kind}: missing rock variant 1`);
    assert.ok(remaster.children.some(c => c.name === 'remaster-shore-rocks-2'), `${kind}: missing rock variant 2`);
    polish.userData.update(2.4, { quality: 'low', reduceMotion: false });
    const mist = remaster.children.find(c => c.name === 'remaster-valley-mist');
    if (mist) assert.equal(mist.visible, false);
    polish.userData.update(3.6, { quality: 'high', reduceMotion: false });
    if (mist) assert.equal(mist.visible, true);
    polish.userData.dispose();
    world.dispose();
  }
});

test('VFX debris, flare decoys, and wingmate command rings spawn and clear reliably', () => {
  const scene = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(50, 1, 0.1, 200);
  const vfx = createVfxManager(scene, { compatibility: false });
  vfx.spawnExplosion(0, 18, 0, true, '#ff9d52');
  vfx.spawnFlare(4, 18, -2, 0.4);
  vfx.spawnWingmateOrder(-10, 20, -10);
  vfx.update(0.05, cam);
  const [spriteMesh, smokeMesh, ringMesh, debrisMesh] = vfx.group.children;
  assert.ok(spriteMesh.count > 0);
  assert.ok(smokeMesh.count > 0);
  assert.ok(ringMesh.count >= 3);
  assert.ok(debrisMesh.count > 0);
  vfx.clear();
  assert.equal(debrisMesh.count, 0);
  assert.equal(ringMesh.count, 0);
  vfx.dispose();
});

test('enemy shield barrier uses animated shader in GPU mode and falls back cleanly in compatibility mode', () => {
  for (const compat of [false, true]) {
    const enemy = createRoleEnemy('shield', compat);
    enemy.userData.update({ shieldActive: true, angle: 0, shieldAngle: 0.4, shieldRadius: 12, shieldFlash: 1, shieldCharge: 0.5 }, 1.5, false);
    assert.equal(enemy.userData.shield.visible, true);
    enemy.userData.dispose();
  }
});

test('countermeasure flare decoys enemy shots, awards score, and respects cooldown', () => {
  const g = new FlightGame({ stage: 0 });
  g.enemies = [];
  g.spawnClock = Infinity;
  g.start();
  g.drainEvents();
  Object.assign(g.player, { x: 0, z: 0, y: 18, flareCd: 0 });
  const shot = g.shoot(g.player, 0, { enemy: true, speed: 30, damage: 15 });
  Object.assign(shot, { x: 0, z: -16, y: 18 });
  const scoreBefore = g.score;
  g.tick(DT, { flare: true });
  const events = g.drainEvents();
  assert.equal(shot.dead, true, 'flare should neutralize nearby incoming projectile');
  assert.ok(events.some(e => e.type === 'flare' && e.cleared === 1));
  assert.ok(g.score >= scoreBefore + 50);
  assert.ok(g.player.flareCd > 9);
  g.tick(DT, { flare: true });
  assert.equal(g.drainEvents().some(e => e.type === 'flare'), false, 'cooldown blocks immediate repeat flare');
});

test('wingmate command issues salvo at nearby enemy and falls back to tactical supply drop when clear', () => {
  const g = new FlightGame({ stage: 1, pilot: 'niko' });
  g.enemies = [];
  g.spawnClock = Infinity;
  g.start();
  g.drainEvents();
  g.relay.phase = 'formation';
  g.relay.pose = { x: 10, y: 18, z: -10, angle: 0 };
  const foe = g.spawnEnemy(25, -20, 'drone');
  g.player.wingmateCmdCd = 0;
  g.tick(DT, { wingmateCmd: true });
  let ev = g.drainEvents().find(e => e.type === 'wingmateOrder');
  assert.equal(ev?.mode, 'strike');
  assert.equal(g.shots.filter(s => s.wingmate).length >= 3, true);
  assert.ok(g.player.wingmateCmdCd > 13);

  foe.dead = true;
  g.enemies = [];
  g.player.wingmateCmdCd = 0;
  g.player.hp = g.player.maxHp * 0.4;
  g.tick(DT, { wingmateCmd: true });
  ev = g.drainEvents().find(e => e.type === 'wingmateOrder');
  assert.equal(ev?.mode, 'supply');
  assert.ok(g.pickups.some(p => p.kind === 'repair'));
});

test('airplane dive converts altitude drop into extra speed and low terrain hugs activate stealth cover', () => {
  const g = new FlightGame({ stage: 3, aircraft: 'airplane' });
  g.enemies = [];
  g.spawnClock = Infinity;
  g.start();
  g.drainEvents();
  Object.assign(g.player, { x: 0, z: 0, y: 20, angle: 0, vx: 0, vz: -g.speed });
  g.tick(DT, { vertical: -1 });
  const divingSpeed = Math.hypot(g.player.vx, g.player.vz);
  assert.ok(divingSpeed > g.speed, 'diving should build airspeed above base cruise speed');

  Object.assign(g.player, { y: 10.5 });
  g.tick(DT, {});
  assert.equal(g.player.lowCover, true, 'skimming low inside canyon activates terrain low-cover stealth');
});
