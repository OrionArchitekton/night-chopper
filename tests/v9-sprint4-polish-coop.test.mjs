import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { createRoleEnemy } from '../src/dynamic-models.js';
import { attachCoopToGame, stepCoopTick, computeCoopMvpAwards } from '../src/coop.js';
import { createHangarWingmanRig } from '../src/coop-visual.js';

const REPO_ROOT = path.resolve(import.meta.dirname, '..');

test('Sprint 4: SoftwareRenderer stays lazy-loaded out of view.js static graph', () => {
  const viewSrc = fs.readFileSync(path.join(REPO_ROOT, 'src', 'view.js'), 'utf8');
  assert.equal(/import\s+\{[^}]*SoftwareRenderer[^}]*\}\s+from\s+['"]\.\/software-renderer\.js['"]/.test(viewSrc), false, 'SoftwareRenderer must be dynamically imported only on WebGL2 fallback');
  assert.match(viewSrc, /import\(['"]\.\/software-renderer\.js['"]\)/, 'expected dynamic import fallback for software-renderer.js');
});

test('Sprint 4: Jammer enemy dome upgrades to holographic hexagonal Fresnel ShaderMaterial', () => {
  const jammer = createRoleEnemy('jammer', false);
  const dome = jammer.userData?.dome;
  assert.ok(dome, 'expected jammer dome mesh');
  assert.equal(dome.material?.isShaderMaterial, true, 'expected ShaderMaterial on jammer dome in WebGL2 mode');
  assert.ok(dome.material.uniforms?.uTime, 'expected uTime uniform on jammer hex dome');
  assert.match(dome.material.fragmentShader, /fresnel/i);
  assert.match(dome.material.fragmentShader, /hex/i);

  jammer.userData.update({}, 3.25, false);
  assert.equal(dome.material.uniforms.uTime.value, 3.25);
  jammer.userData.update({}, 5.0, true);
  assert.equal(dome.material.uniforms.uTime.value, 0, 'reduceMotion freezes hex dome scan wave');
  jammer.userData.dispose?.();
});

test('Sprint 4: Co-Op Wingman Link charges Twin Salvo super move and fires 4 synchronized rockets', () => {
  const shots = [];
  const events = [];
  let score = 0;
  const game = {
    state: 'playing',
    pilot: 'niko',
    maxRockets: 6,
    mission: { base: { x: 0, y: 1.5, z: 54 } },
    player: { x: 0, y: 18, z: 20, vx: 0, vy: 0, vz: 0, angle: 0, hp: 100, maxHp: 100, fireCd: 1, downed: false },
    enemies: [{ x: 0, y: 18, z: -20, dead: false }],
    shots: [],
    hazards: [],
    rescues: [],
    pickups: [],
    shoot: (actor, angle, opts) => shots.push({ actor, angle, ...opts }),
    emit: (type, data) => events.push({ type, ...data }),
    _addScore: (pts) => { score += pts; return pts; },
  };
  attachCoopToGame(game, { mode: 'dual' });
  // Place P2 in tight Wingman Formation beside P1
  game.player2.x = 8;
  game.player2.y = 18;
  game.player2.z = 20;

  // Fly in formation for 4.2s to charge Twin Salvo to 100%
  for (let i = 0; i < 42; i++) {
    stepCoopTick(game, 0.1, { p1: {}, p2: { hasLiveInput: true } });
  }
  assert.equal(game.coopLink.active, true);
  assert.equal(game.coopLink.syncCharge, 1, '4s of Wingman Formation must fully charge Twin Salvo');

  // Trigger Twin Salvo with Rocket press
  shots.length = 0;
  stepCoopTick(game, 0.05, { p1: {}, p2: { rocket: true, hasLiveInput: true } });
  const rockets = shots.filter((s) => s.rocket);
  assert.equal(rockets.length, 4, `expected 4 synchronized rockets from Sunbird + Bluejay, got ${rockets.length}`);
  assert.equal(rockets.filter((r) => r.shooter === 'p1').length, 2);
  assert.equal(rockets.filter((r) => r.shooter === 'p2').length, 2);
  assert.ok(game.coopLink.syncCharge < 0.05, 'Twin Salvo must consume syncCharge');
  assert.equal(game.coopStats.twinSalvos, 1);
  assert.equal(score, 0, 'Twin Salvo launch into air must not award points until combat impact');
  assert.ok(rockets.every((r) => r.twinSalvoToken && r.twinSalvoToken.bonus === 500), 'Twin Salvo rockets must carry shared combat bonus token');
  assert.ok(events.some((e) => e.type === 'salvoFire' && e.twin === true), 'expected twin salvoFire event');

  const awards = computeCoopMvpAwards(game);
  assert.ok(awards.some((a) => a.title === 'TWIN BARRAGE ACE'), 'expected TWIN BARRAGE ACE MVP badge after Twin Salvo');
});

test('Sprint 4: Hangar Dual-Chopper Wingman preview mounts beside lead helicopter and disposes cleanly', () => {
  const scene = new THREE.Scene();
  const lead = new THREE.Group();
  lead.position.set(21, 24, 9);
  lead.rotation.set(0, -1.05, -0.045);
  const rig = createHangarWingmanRig({ scene, compatibility: true, width: 1280, height: 720, settings: {} }, 'kyrie', 'emerald');
  assert.equal(rig.group.parent, scene);
  assert.equal(typeof rig.setLivery, 'function', 'Hangar wingman rig must support live P2 Paint Shop setLivery');
  rig.setLivery('crimson');
  rig.update(lead, 1.5, true);
  assert.equal(rig.group.visible, true);
  rig.update(lead, 2.0, false);
  assert.equal(rig.group.visible, false);
  rig.dispose();
  assert.equal(rig.group.parent, null);
});

test('Sprint 5: Dual-gamepad haptics target P1, P2, or all connected pads safely', async () => {
  const { FlightInput } = await import('../src/input.js');
  const calls = [];
  const mkPad = (id) => ({
    connected: true,
    vibrationActuator: {
      playEffect: (type, opts) => { calls.push({ id, type, ...opts }); return Promise.resolve(); }
    }
  });
  const prevNav = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: { getGamepads: () => [mkPad(1), mkPad(2)] }
  });
  try {
    const ic = new FlightInput(null);
    assert.equal(ic.rumble(0.5, 0.3, 120, 1), true);
    assert.deepEqual(calls.map((c) => c.id), [1]);
    calls.length = 0;
    assert.equal(ic.rumble(0.6, 0.4, 150, 2), true);
    assert.deepEqual(calls.map((c) => c.id), [2]);
    calls.length = 0;
    assert.equal(ic.rumble(0.7, 0.5, 200, 'all'), true);
    assert.deepEqual(calls.map((c) => c.id), [1, 2]);
    ic.dispose();
  } finally {
    if (prevNav) Object.defineProperty(globalThis, 'navigator', prevNav);
    else delete globalThis.navigator;
  }
});
