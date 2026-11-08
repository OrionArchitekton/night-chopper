import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { FlightGame } from '../src/game.js';
import { DIFFICULTIES, MISSIONS } from '../src/config.js';
import { createMapHazards, sampleMapHazard } from '../src/mission-dynamics.js';
import { createMapHazard } from '../src/dynamic-models.js';

const FIRE = { id: 'test-fire', kind: 'fire', label: 'HEAT BUILDUP', activeLabel: 'HEAT BURST', center: { x: 16, z: 24 },
  drift: { x: 0, z: 0 }, r: 10, delay: 1, warning: 3, active: 4, rest: 6, damage: 20, wind: 4 };
function fireGame(options = {}, descriptor = FIRE) {
  const g = new FlightGame(options);
  g.enemies = []; g.spawnClock = Infinity; g.mapHazards = createMapHazards([descriptor], g.difficulty);
  g.player.invulnerable = 0; g.start(); g.drainEvents(); return g;
}
function sample(g, time) {
  g.time = time; const h = g.mapHazards[0], p = sampleMapHazard(h, time);
  Object.assign(g.player, { x: p.x + 4, z: p.z - 3 }); g.updateMapHazards(); return h;
}
function impact(g) { g.applyMapHazardImpacts({ x: g.player.x, z: g.player.z }); }
function nextCycle(g) {
  const h = g.mapHazards[0], start = h.delay + h.warningDuration + h.activeDuration + h.restDuration;
  sample(g, start + .01); sample(g, start + h.warningDuration + .05); impact(g);
}
function snapshot(model) {
  const objects = [];
  model.traverse(o => objects.push({ visible: o.visible, p: o.position.toArray(), r: [o.rotation.x, o.rotation.y, o.rotation.z],
    s: o.scale.toArray(), opacity: o.material?.opacity, color: o.material?.color?.getHex() }));
  return JSON.stringify(objects);
}

test('fire warns before radial heat and damage, hits once per cycle, and rests in every flight/difficulty mode', () => {
  for (const aircraft of ['helicopter', 'airplane']) for (const difficulty of Object.keys(DIFFICULTIES)) {
    const g = fireGame({ aircraft, difficulty }), h = g.mapHazards[0], hp = g.player.hp;
    for (const time of [h.delay - .1, h.delay + .01]) {
      sample(g, time); impact(g); assert.equal(g.player.hp, hp); assert.deepEqual(g.windAt(g.player), { x: 0, z: 0 });
    }
    assert.equal(h.phase, 'warning'); g.updateMapHazards();
    assert.equal(g.drainEvents().filter(e => e.type === 'mapWarning' && e.kind === 'fire').length, 1);
    sample(g, h.delay + h.warningDuration + .05);
    const wind = g.windAt(g.player), dx = g.player.x - h.x, dz = g.player.z - h.z;
    assert.ok(wind.x * dx + wind.z * dz > 0, 'heat pushes outward');
    assert.ok(Math.abs(wind.x * dz - wind.z * dx) < 1e-8, 'heat follows the radial direction');
    assert.ok(Math.hypot(wind.x, wind.z) <= FIRE.wind * 1.15 + 1e-8);
    assert.deepEqual(g.windAt(h), { x: 0, z: 0 }, 'the center must remain finite');
    assert.equal(g.activeWarning.phase, 'active'); assert.ok(g.activeWarning.text.startsWith('HEAT BURST'));
    impact(g); assert.ok(Math.abs(g.player.hp - (hp - FIRE.damage * g.rules.damage)) < 1e-8);
    const damaged = g.player.hp; g.player.invulnerable = 0; impact(g); g.updateMapHazards(); assert.equal(g.player.hp, damaged);
    const events = g.drainEvents();
    assert.equal(events.filter(e => e.type === 'mapActive').length, 1); assert.equal(events.filter(e => e.type === 'mapImpact').length, 1);
    sample(g, h.delay + h.warningDuration + h.activeDuration + .01);
    assert.equal(h.phase, 'idle'); assert.deepEqual(g.windAt(g.player), { x: 0, z: 0 });
    nextCycle(g); assert.ok(g.player.hp < damaged, 'a new warned cycle can hit again');
  }
});

test('late fire arrivals receive a pausable countdown and a shield absorbs the whole burst', () => {
  for (const aircraft of ['helicopter', 'airplane']) {
    const g = fireGame({ aircraft }), h = g.mapHazards[0], hp = g.player.hp;
    sample(g, h.delay + h.warningDuration + .1); impact(g);
    assert.equal(h.phase, 'active'); assert.equal(g.activeWarning.phase, 'warning'); assert.ok(g.activeWarning.text.startsWith('HEAT BUILDUP'));
    assert.equal(g.player.hp, hp); assert.deepEqual(g.windAt(g.player), { x: 0, z: 0 });
    const first = g.activeWarning.remaining; g.pause(); const frozen = JSON.stringify(g);
    for (let i = 0; i < 120; i++) g.tick(1 / 60, { moveX: 1, boost: true });
    assert.equal(JSON.stringify(g), frozen); g.resume(); sample(g, g.time + .2);
    assert.ok(g.activeWarning.remaining < first); impact(g); assert.equal(g.player.hp, hp);
    sample(g, h._safeUntil + .01); assert.equal(g.activeWarning.phase, 'active');
    g.player.shield = 2; impact(g); assert.equal(g.player.hp, hp);
    g.player.shield = 0; g.player.invulnerable = 0; impact(g);
    assert.equal(g.player.hp, hp, 'ending a shield cannot reapply the same burst');
    nextCycle(g); assert.ok(g.player.hp < hp);
  }
});

test('home and waiting rooftop/moving rescues exclude both fire damage and thermal push', () => {
  for (const aircraft of ['helicopter', 'airplane']) {
    const g = fireGame({ aircraft }), h = g.mapHazards[0];
    sample(g, h.delay + .01); sample(g, h.delay + h.warningDuration + .05);
    const moving = g.rescues.find(r => r.platform), rooftop = g.rescues.find(r => !r.platform);
    for (const [target, radius] of [[g.mission.base, 20], [rooftop, 12], [moving, 12]]) {
      Object.assign(g.player, { x: target.x + radius - .5, z: target.z });
      h.center = { x: g.player.x - 3, z: g.player.z }; g.updateMapHazards();
      assert.equal(h.phase, 'active'); assert.ok(g.time > h._safeUntil); assert.equal(g.activeWarning, null);
      assert.deepEqual(g.windAt(g.player), { x: 0, z: 0 }); const hp = g.player.hp; impact(g); assert.equal(g.player.hp, hp);
    }
    moving.status = 'safe'; g.updateMapHazards(); assert.ok(Math.hypot(...Object.values(g.windAt(g.player))) > 0);
    const hp = g.player.hp; impact(g); assert.ok(g.player.hp < hp, 'shelter applies while the passenger waits');
  }
});

test('both fire maps repeat finite warning/active/rest cycles with gentler Rookie warning time', () => {
  const missions = MISSIONS.filter(m => m.mapHazards.some(h => h.kind === 'fire'));
  assert.deepEqual(missions.map(m => m.mapKind), ['wildfire', 'volcano']);
  for (const mission of missions) for (const descriptor of mission.mapHazards.filter(h => h.kind === 'fire')) {
    const rookie = createMapHazards([descriptor], 'rookie')[0], ace = createMapHazards([descriptor], 'ace')[0];
    assert.ok(rookie.warningDuration > ace.warningDuration); assert.ok(rookie.restDuration > ace.restDuration);
    for (const h of [rookie, ace]) {
      assert.equal(sampleMapHazard(h, h.delay + .01).phase, 'warning');
      assert.equal(sampleMapHazard(h, h.delay + h.warningDuration + .01).phase, 'active');
      assert.equal(sampleMapHazard(h, h.delay + h.warningDuration + h.activeDuration + .01).phase, 'idle');
      for (const time of [0, 7, 60, 600, 3600]) {
        const state = sampleMapHazard(h, time); assert.ok(['idle', 'warning', 'active'].includes(state.phase));
        for (const key of ['x', 'z', 'y', 'vx', 'vz', 'angle', 'phaseProgress', 'warningRemaining', 'activeRemaining']) assert.ok(Number.isFinite(state[key]), `${mission.name}: ${key}`);
      }
    }
  }
});

test('fire uses flame/smoke/ember meshes, steady reduced-motion states, and exactly-once resource disposal', () => {
  const model = createMapHazard(FIRE), scene = new THREE.Scene(); scene.add(model);
  const resources = new Set(), disposed = new Map();
  model.traverse(o => { if (o.isInstancedMesh) resources.add(o); if (o.geometry) resources.add(o.geometry); if (o.material) resources.add(o.material); });
  for (const r of resources) r.addEventListener('dispose', () => disposed.set(r, (disposed.get(r) || 0) + 1));
  try {
    assert.equal(model.userData.hazardKind, 'fire');
    const state = { x: 16, z: 24, y: 18, phase: 'idle', phaseProgress: .4 };
    model.userData.update(state, 1, false);
    assert.equal(model.userData.flames.visible, false); assert.equal(model.userData.boundary.visible, false);
    state.phase = 'warning'; model.userData.update(state, 2, false);
    assert.equal(model.userData.flames.visible, false); assert.equal(model.userData.boundary.visible, true);
    assert.ok(model.userData.smoke.children.length > 0 && model.userData.embers.children.length > 0);
    state.phase = 'active'; model.userData.update(state, 3, true); model.updateMatrixWorld(true);
    assert.equal(model.userData.flames.visible, true); assert.equal(model.userData.heatRing.visible, true);
    const bounds = new THREE.Box3().setFromObject(model.userData.flames);
    assert.ok(bounds.min.y < 4 && bounds.max.y > 19, 'flames reach from ground through flight height');
    const stable = snapshot(model); model.userData.update(state, 300, true);
    assert.equal(snapshot(model), stable, 'reduced motion cannot move particles or pulse brightness');
    model.traverse(o => {
      assert.ok([...o.position.toArray(), ...o.scale.toArray()].every(Number.isFinite));
      if (o.geometry) assert.ok([...o.geometry.getAttribute('position').array].every(Number.isFinite));
      if (o.material) assert.ok(o.material.isMeshBasicMaterial || o.material.isMeshStandardMaterial, 'no WebGL-only shader is required');
    });
    state.phase = 'idle'; model.userData.update(state, 301, true);
    assert.equal(model.userData.flames.visible, false); assert.equal(model.userData.embers.visible, false);
  } finally { model.userData.dispose(); model.userData.dispose(); }
  assert.equal(scene.children.length, 0); assert.equal(disposed.size, resources.size);
  for (const count of disposed.values()) assert.equal(count, 1);
});

test('snow hazard events identify the effect and a visible gust replaces lightning', () => {
  const descriptor = { ...FIRE, kind: 'storm', effect: 'snow', label: 'WHITEOUT', activeLabel: 'BLIZZARD GUST' };
  const g = fireGame({}, descriptor), h = g.mapHazards[0]; sample(g, h.delay + .01);
  assert.equal(g.drainEvents().find(e => e.type === 'mapWarning').effect, 'snow');
  sample(g, h.delay + h.warningDuration + .01);
  assert.equal(g.drainEvents().find(e => e.type === 'mapActive').effect, 'snow'); assert.equal(g.activeWarning.effect, 'snow');
  const model = createMapHazard(descriptor);
  try {
    model.userData.update(h, g.time, true); assert.equal(model.userData.bolt.visible, false);
    assert.equal(model.userData.gust.visible, true); assert.ok(model.userData.gust.children.length > 0);
    const stable = snapshot(model); model.userData.update(h, g.time + 100, true); assert.equal(snapshot(model), stable);
  } finally { model.userData.dispose(); }
});
