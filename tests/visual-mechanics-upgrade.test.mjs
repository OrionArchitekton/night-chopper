import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { FlightGame } from '../src/game.js';
import { AdaptiveQuality } from '../src/adaptive-quality.js';
import { createAtmosphere } from '../src/atmosphere.js';

const DT = 1 / 60;

function quietGame(options = {}) {
  const g = new FlightGame(options);
  g.enemies = [];
  g.mapHazards = [];
  g.destructibles = [];
  g.spawnClock = Infinity;
  g.start();
  g.drainEvents();
  return g;
}

test('capacitor EMP detonation strips active escort shields and awards EMP bonus damage', () => {
  const g = quietGame({ stage: 1 });
  const shield = g.spawnEnemy(6, -20, 'shield');
  shield.shieldActive = true;
  shield.shieldCharge = 1;
  const canister = { id: 910, x: 0, y: 17.5, z: -20, r: 2.2, kind: 'capacitor', dead: false };
  g.destructibles = [canister];
  const hpBefore = shield.hp;
  g.detonateDestructible(canister);
  const events = g.drainEvents();
  assert.equal(canister.dead, true);
  assert.equal(shield.shieldActive, false, 'EMP blast immediately disables active shield');
  assert.equal(shield.shieldCharge, 0);
  assert.ok(shield.hp <= hpBefore - 105, 'EMP deals boosted 105 damage to shielded escorts');
  assert.ok(events.some(e => e.type === 'chainBlast' && e.text === 'EMP BLAST +150'));
  assert.ok(events.some(e => e.type === 'shieldBlock' && e.broken === true));
});

test('cryo canister freezes/slows nearby non-boss enemies and suppresses fire hazards', () => {
  const g = quietGame({ stage: 4 });
  const chaser = g.spawnEnemy(6, -20, 'chaser');
  const boss = g.spawnEnemy(-6, -20, 'boss');
  const fire = { id: 'f1', kind: 'fire', x: 0, z: -20, r: 12, phase: 'active', _safeUntil: 0 };
  g.mapHazards = [fire];
  const canister = { id: 911, x: 0, y: 17.5, z: -20, r: 2.2, kind: 'cryo', dead: false };
  g.destructibles = [canister];
  g.detonateDestructible(canister);
  const events = g.drainEvents();
  assert.ok(chaser.cryoSlow > 4, 'chaser is chilled by cryo blast');
  assert.equal(boss.cryoSlow ?? 0, 0, 'boss stays immune to cryo speed debuff');
  assert.ok(fire._safeUntil > g.time, 'cryo blast temporarily cools active fire hazard');
  assert.ok(events.some(e => e.type === 'chainBlast' && e.text === 'CRYO BLAST +150'));

  const cdBefore = chaser.cd = 5;
  g.updateEnemies(1.0);
  assert.ok(chaser.cd > cdBefore - 0.6, 'chilled enemy weapon cooldown recovers at half speed');
});

test('AdaptiveQuality steps cleanly through high -> medium -> reduced -> low under sustained load', () => {
  const aq = new AdaptiveQuality('auto');
  assert.equal(aq.level, 'high');
  // Burn warmup (1.5s)
  for (let i = 0; i < 40; i++) aq.observe(40, true);
  let sawMedium = false, sawReduced = false, sawLow = false;
  for (let i = 0; i < 90; i++) {
    const res = aq.observe(40, true);
    if (res === 'medium') sawMedium = true;
    if (res === 'reduced') sawReduced = true;
    if (res === 'low') sawLow = true;
  }
  assert.ok(sawMedium && sawReduced && sawLow, 'AdaptiveQuality should step through medium, reduced, and low tiers');
  assert.equal(aq.level, 'low');
});

test('AdaptiveQuality ignores external 30Hz compositor pacing when renderMs is fast', () => {
  const aq = new AdaptiveQuality('auto');
  for (let i = 0; i < 60; i++) {
    assert.equal(aq.observe(33.4, true, 4.0), null);
  }
  assert.equal(aq.level, 'high');
  assert.equal(aq.tier, 0);
});

test('GPU atmosphere shader compiles cleanly and avoids redundant matrix uploads between ticks', () => {
  const group = createAtmosphere({ seed: 7, weather: { kind: 'rain', intensity: 1 } }, { compatibility: false });
  const { particles, update, dispose } = group.userData;
  const standard = THREE.ShaderLib.basic;
  const shader = {
    uniforms: {},
    vertexShader: standard.vertexShader,
    fragmentShader: standard.fragmentShader
  };
  particles.material.onBeforeCompile(shader);
  assert.ok(shader.uniforms.uSubTime, 'GPU weather shader registers uSubTime uniform');
  assert.notEqual(shader.vertexShader, standard.vertexShader);

  update(1.002, { x: 0, z: 0 }, { quality: 'high' });
  const v0 = particles.instanceMatrix.version;
  update(1.012, { x: 0, z: 0 }, { quality: 'high' });
  assert.equal(particles.instanceMatrix.version, v0, 'sub-tick frames advance via uSubTime without uploading instanceMatrix');
  assert.ok(shader.uniforms.uSubTime.value > 0);
  dispose();
});
