import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { FlightGame } from '../src/game.js';
import { FlightInput } from '../src/input.js';
import {
  attachCoopToGame,
  sampleCoopInputs,
  mergeCoopFrameControls,
  detectCoopDropIn,
  stepCoopTick,
  handlePlayerDamage,
} from '../src/coop.js';
import * as THREE from 'three';
import { MISSIONS } from '../src/config.js';
import { createWorld } from '../src/world.js';
import { createStageSetPieceVisuals } from '../src/world-setpieces.js';
import { readProgress } from '../src/progress.js';
import { AudioEngine, RADIO_CALLOUT_CATALOG } from '../src/audio.js';

const REPO_ROOT = path.resolve(import.meta.dirname, '..');

test('PR50-F1: all prop-*.webp textures match public/atlas-bake-manifest.json SHA-256 and byte sizes', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'public', 'atlas-bake-manifest.json'), 'utf8'));
  const propTexEntries = (manifest.assets || []).filter(item =>
    typeof item?.path === 'string' && item.path.startsWith('public/atlas/tex/prop-') && item.path.endsWith('.webp')
  );
  assert.ok(propTexEntries.length >= 30, `expected >= 30 prop webp entries, got ${propTexEntries.length}`);
  for (const item of propTexEntries) {
    const abs = path.join(REPO_ROOT, item.path);
    assert.ok(fs.existsSync(abs), `missing baked prop texture ${item.path}`);
    const buf = fs.readFileSync(abs);
    assert.equal(buf.length, item.bytes, `byte mismatch for ${item.path}`);
    const sha = crypto.createHash('sha256').update(buf).digest('hex');
    assert.equal(sha, item.sha256, `sha256 mismatch for ${item.path}`);
  }
});

test('PR50-F2: idle P2 at Home Base never offloads P1 airborne cargo; P2 offloads own crew with altitude/speed & hot-exfil rules', () => {
  const game = new FlightGame({ pilot: 'niko', difficulty: 'pilot', aircraft: 'helicopter', stage: 0 });
  game.start();
  game.hotExtractionEnabled = true;
  attachCoopToGame(game, { mode: 'dual', autoFire: false });

  // P2 stays idle right on Home Base
  const base = game.mission.base;
  game.player2.x = base.x + 2;
  game.player2.z = base.z;
  game.player2.y = 12;
  game.player2.vx = 0;
  game.player2.vz = 0;

  // P1 flies out to an unlocked rescue site and boards it
  const unlocked = game.rescues.filter(r => r.status === 'waiting' && !game.isRescueLocked(r));
  assert.ok(unlocked.length >= 2, 'expected at least 2 unlocked rescue sites on stage 0');
  const siteA = unlocked[0];
  siteA.evacuees = 1;
  siteA.remainingEvacuees = 1;
  game.player.x = siteA.x;
  game.player.z = siteA.z;
  game.player.y = Math.max(game.rescueAltitudeRange(siteA).min + 1, (siteA.y ?? 2) + 4);
  game.player.vx = 0;
  game.player.vz = 0;
  for (let i = 0; i < 180 && siteA.status === 'waiting'; i++) {
    game.tick(1 / 60, { p2: { hasLiveInput: true } });
  }
  assert.equal(siteA.status, 'aboard', 'P1 should board siteA');
  assert.equal(siteA.p1Aboard, 1);
  assert.equal(game.player2.cargo, 0);
  const cargoAfterP1Board = game.cargo;
  assert.ok(cargoAfterP1Board > 0);

  // Tick 10 more frames while P2 sits directly on Home Base -> P1 airborne cargo must stay untouched!
  for (let i = 0; i < 10; i++) {
    game.tick(1 / 60, { p2: { hasLiveInput: true } });
  }
  assert.equal(game.cargo, cargoAfterP1Board, 'Idle P2 at Home Base must NOT steal/offload P1 airborne cargo');
  assert.equal(siteA.status, 'aboard', 'P1 site must remain aboard until P1 delivers');

  // Now P2 boards siteB independently
  const siteB = unlocked[1];
  siteB.evacuees = 1;
  siteB.remainingEvacuees = 1;
  game.player2.x = siteB.x;
  game.player2.z = siteB.z;
  game.player2.y = (siteB.y ?? 2) + 6;
  for (let i = 0; i < 120 && siteB.status === 'waiting'; i++) {
    game.tick(1 / 60, { p2: { hasLiveInput: true } });
  }
  assert.equal(siteB.status, 'aboard');
  assert.equal(game.player2.cargo, 1);
  assert.equal(game.cargo, cargoAfterP1Board + 1);

  // P2 flying too high or too fast over Home Base must NOT offload
  game.player2.x = base.x;
  game.player2.z = base.z;
  game.player2.y = 36;
  game.player2.vx = 0;
  game.player2.vz = 0;
  game.tick(1 / 60, { p2: { hasLiveInput: true } });
  assert.equal(game.player2.cargo, 1, 'P2 above base altitude range must not offload');

  game.player2.y = 14;
  game.player2.vx = 18;
  game.tick(1 / 60, { p2: { hasLiveInput: true } });
  assert.equal(game.player2.cargo, 1, 'P2 flying too fast over base must not offload');

  // Slow low hover at base offloads ONLY P2 cargo while leaving P1 cargo aboard!
  game.player2.vx = 0;
  game.player2.vz = 0;
  game.player2.y = 14;
  game.tick(1 / 60, { p2: { hasLiveInput: true } });
  assert.equal(game.player2.cargo, 0, 'P2 should offload its own cargo at low hover');
  assert.equal(siteB.status, 'safe');
  assert.equal(siteA.status, 'aboard', 'P1 site must still be aboard after P2 offload');
  assert.equal(game.cargo, cargoAfterP1Board, 'P1 cargo must remain after P2 offload');

  // Verify hot extraction does not complete early when P2 unloads while P1 still holds cargo,
  // and awards hotExfilComplete bonus when final cargo reaches base.
  for (const r of game.rescues) {
    if (r !== siteA && r !== siteB) { r.status = 'safe'; r.remainingEvacuees = 0; }
  }
  game.bossDefeated = true;
  game.hotExtractionActive = true;
  game.hotExtractionTimer = 30;
  game.player2.cargo = 1;
  game.cargo = 2; // 1 aboard P1, 1 aboard P2
  siteB.status = 'aboard';
  siteB.p2Aboard = 1;
  game.player2.x = base.x;
  game.player2.z = base.z;
  game.player2.y = 14;
  game.player2.vx = 0;
  game.player2.vz = 0;
  game.tick(1 / 60, { p2: { hasLiveInput: true } });
  assert.equal(game.state, 'playing', 'Mission must stay in hot extraction while P1 still has airborne cargo');
  assert.equal(game.cargo, 1);

  // Now P1 delivers the final cargo at base -> awards hotExfilComplete and completes mission
  game.player.x = base.x;
  game.player.z = base.z;
  game.player.y = 12;
  game.player.vx = 0;
  game.player.vz = 0;
  game.baseProgress = 1;
  game.deliverCargo();
  const events = game.drainEvents();
  assert.ok(events.some(e => e.type === 'hotExfilComplete'), 'Expected hotExfilComplete timed bonus event');
  assert.equal(game.state, 'complete');
});

test('PR50-F3: Co-Op control merge preserves P1 mouse, touch, remapped keys, hybrid 1-pad split, and P1 Twin Salvo trigger', () => {
  const prevNav = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  const solePad = {
    connected: true,
    index: 0,
    axes: [1, 0, 0, 0],
    buttons: Array.from({ length: 16 }, () => ({ pressed: false, value: 0 })),
  };
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: { getGamepads: () => [solePad] },
  });
  const input = new FlightInput(null);
  try {
    input.setEnabled(true);
    input.coopActive = true;
    input.setKeyBindings({ fire: ['KeyJ'], rocket: ['KeyK'] });
    input.mouse.fire = true;
    input.mouse.active = true;
    input.touch.x = 0.5;
    input.keys.add('KeyK');

    const base = input.sample({ x: 12, y: 18, z: -24 });
    assert.equal(base.moveX, 0.5, 'In 1-pad Co-Op, sole gamepad must NOT steer P1 (touch X=0.5 preserved)');
    assert.equal(base.firing, true, 'Mouse click-to-fire must stay active for P1 in Co-Op');
    assert.equal(base.rocket, true, 'Remapped KeyK rocket must stay active for P1 in Co-Op');
    assert.equal(base.aimActive, true, 'Mouse aim must stay active for P1 in Co-Op');

    const coopState = { p2IdleSec: 0 };
    const pair = sampleCoopInputs(input, coopState, 1 / 60);
    const merged = mergeCoopFrameControls(base, pair, true);
    assert.equal(merged.firing, true);
    assert.equal(merged.moveX, 0.5);
    assert.equal(merged.aimActive, true);
    assert.equal(merged.p1.rocket, true, 'merged.p1.rocket must be forwarded to stepCoopTick');
    assert.equal(merged.p2.moveX, 1, 'Sole gamepad must steer P2 in hybrid 1-pad Co-Op');

    // Verify P1 pressing rocket triggers Twin Salvo when Wingman Link syncCharge === 1
    const shots = [];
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
      emit: () => {},
      _addScore: pts => pts,
    };
    attachCoopToGame(game, { mode: 'dual', autoFire: false });
    game.player2.x = 6;
    game.player2.y = 18;
    game.player2.z = 20;
    game.coopLink.active = true;
    game.coopLink.syncCharge = 1;
    stepCoopTick(game, 1 / 60, merged);
    assert.equal(shots.filter(s => s.rocket).length, 4, 'P1 rocket press via merged controls must fire 4-rocket Twin Salvo');
  } finally {
    input.dispose();
    if (prevNav) Object.defineProperty(globalThis, 'navigator', prevNav);
    else delete globalThis.navigator;
  }
});

test('PR50-F4: enemy contact with P2 damages P2 (not P1) and SAM homes on nearer live aircraft', () => {
  const game = new FlightGame({ pilot: 'niko', difficulty: 'pilot', aircraft: 'helicopter', stage: 0 });
  game.start();
  attachCoopToGame(game, { mode: 'dual', autoFire: false });
  game.enemies = [];
  game.player.x = -65; game.player.y = 18; game.player.z = -40;
  game.player.invulnerable = 0; game.player.shield = 0; game.player.hp = 100;
  game.player2.x = 25; game.player2.y = 18; game.player2.z = 25;
  game.player2.invulnerable = 0; game.player2.shield = 0; game.player2.hp = 100;

  // Drone right on top of P2 -> must damage P2, NOT P1!
  const drone = game.spawnEnemy(25.2, 25, 'drone');
  drone.y = 18;
  game.updateEnemies(1 / 60);
  assert.equal(game.player.hp, 100, 'Enemy colliding with P2 must NOT damage P1');
  assert.ok(game.player2.hp < 100, 'Enemy colliding with P2 must damage P2');

  // Homing SAM near P2 steers toward P2 and breaks lock when P2 deploys flares
  const sam = {
    id: 90001, enemy: true, sam: true, homing: 'player',
    x: 25, y: 18, z: 40, vx: 0, vy: 0, vz: -30,
    speed: 30, angle: 0.45, pitch: 0, life: 4, damage: 18, dead: false,
  };
  game.shots = [sam];
  const beforeAngle = sam.angle;
  game.updateShots(0.05);
  assert.ok(sam.angle < beforeAngle, `SAM near P2 should steer toward angle 0 (P2), not far-left P1 (${beforeAngle} -> ${sam.angle})`);

  game.player2.flareActive = 1.2;
  game.updateShots(0.05);
  assert.equal(sam.homing, null, 'P2 flares must break SAM homing targeting P2');
});

test('PR50-F5: Co-Op Gunner and Dual modes honor calmHazards, autoGuard, rookieGrace, and clean rescue bookkeeping', () => {
  for (const mode of ['gunner', 'dual']) {
    const game = new FlightGame({
      pilot: 'niko', difficulty: 'rookie', aircraft: 'helicopter', stage: 0,
      assist: { calmHazards: true, autoGuard: true },
    });
    game.start();
    attachCoopToGame(game, { mode, autoFire: false });
    game.player.invulnerable = 0; game.player.shield = 0; game.player.shieldCd = 0;
    game.cargo = 1;
    game.cleanPickupStreak = 3;
    if (game.sarState) game.sarState.cleanChainStreak = 2;

    // 1. calmHazards halves hazard damage vs standard damage
    const hp0 = game.player.hp;
    game.damage(20, { x: 0, z: 0, hazard: true });
    const hazardLoss = hp0 - game.player.hp;
    assert.equal(game.cleanPickupStreak, 0, `${mode}: hit must reset cleanPickupStreak`);
    assert.equal(game.tookDamageWithCargo, true, `${mode}: hit with cargo must flag tookDamageWithCargo`);
    if (game.sarState) assert.equal(game.sarState.cleanChainStreak, 0, `${mode}: hit with cargo must reset cleanChainStreak`);

    game.player.invulnerable = 0;
    const hp1 = game.player.hp;
    game.damage(20, { x: 0, z: 0 });
    const normalLoss = hp1 - game.player.hp;
    assert.ok(Math.abs(hazardLoss * 2 - normalLoss) < 1e-6, `${mode}: calmHazards must halve hazard damage (${hazardLoss} vs ${normalLoss})`);

    // 2. Rookie emergency grace triggers below 22% HP
    game.player.invulnerable = 0; game.player.shield = 0; game.player.shieldCd = 10;
    game.rookieGraceReady = true;
    game.player.hp = Math.round(game.player.maxHp * 0.30);
    game.damage(Math.round((game.player.maxHp * 0.15) / game.rules.damage));
    assert.equal(game.rookieGraceReady, false, `${mode}: rookieGraceReady should fire below 22% HP`);
    assert.ok(game.player.shield >= 2.0, `${mode}: rookieGrace should grant emergency shield`);

    // 3. Auto-Guard intercepts lethal hit on P1 (and P2 in dual mode)
    game.player.invulnerable = 0; game.player.shield = 0; game.player.shieldCd = 0;
    game.player.hp = 10;
    game.damage(500);
    assert.equal(game.player.hp, 10, `${mode}: autoGuard must save P1 from lethal hit`);
    assert.ok(game.player.shield > 0);
    assert.equal(game.player.downed, false);

    if (mode === 'dual') {
      game.player2.invulnerable = 0; game.player2.shield = 0; game.player2.shieldCd = 0;
      game.player2.hp = 10;
      handlePlayerDamage(game, game.player2, 500);
      assert.equal(game.player2.hp, 10, 'dual: autoGuard must save P2 from lethal hit too');
      assert.ok(game.player2.shield > 0);
      assert.equal(game.player2.downed, false);
    }
  }
});

test('PR50-F6: Stage 8 wildfire fireline curtain retains uv attribute spanning V in [0, 1]', () => {
  const wf = MISSIONS.find(m => m.mapKind === 'wildfire');
  const world = createWorld(new THREE.Scene(), wf, { texturedFacades: false });
  const layer = createStageSetPieceVisuals(world, wf);
  try {
    const curtain = layer.elements?.firelineCurtain;
    assert.ok(curtain, 'expected firelineCurtain mesh on wildfire stage');
    const uv = curtain.geometry?.attributes?.uv;
    assert.ok(uv, 'firelineCurtain geometry must retain uv attribute for ShaderMaterial');
    assert.equal(uv.count, curtain.geometry.attributes.position.count);
    let minV = Infinity;
    let maxV = -Infinity;
    for (let i = 0; i < uv.count; i++) {
      const v = uv.getY(i);
      if (v < minV) minV = v;
      if (v > maxV) maxV = v;
    }
    assert.ok(minV <= 0.01 && maxV >= 0.99, `expected fireline UV.y spanning 0..1, got ${minV}..${maxV}`);
  } finally {
    layer.dispose?.();
    world.dispose?.();
  }
});

test('PR50-F7: solo Arrow keys never hijack into 2P Co-Op (no lastP1WasdAt 3s window)', () => {
  const mainSrc = fs.readFileSync(path.join(REPO_ROOT, 'src', 'main.js'), 'utf8');
  assert.equal(/\blastP1WasdAt\b/.test(mainSrc), false, 'src/main.js must not use lastP1WasdAt=0 trailing window');
  assert.match(mainSrc, /simultaneousWasdArrows/, 'src/main.js should require simultaneous WASD+Arrows or explicit join key');
  assert.equal(detectCoopDropIn(new Set(['ArrowLeft']), { p1WasdActive: false }), false);
  assert.equal(detectCoopDropIn(new Set(['ArrowUp', 'ArrowRight']), { p1WasdActive: false }), false);
  assert.equal(detectCoopDropIn(new Set(['KeyW', 'ArrowUp']), { p1WasdActive: true }), true);
});

test('PR50-F8: readProgress persists and Ace-gates p2Livery across reloads and backup restores', () => {
  const saved = readProgress({ aceUnlocked: false, livery: 'crimson', p2Livery: 'emerald' });
  assert.equal(saved.livery, 'crimson');
  assert.equal(saved.p2Livery, 'emerald', 'readProgress must persist non-Ace p2Livery');
  const roundTrip = readProgress(JSON.parse(JSON.stringify(saved)));
  assert.equal(roundTrip.p2Livery, 'emerald');

  const gated = readProgress({ aceUnlocked: false, p2Livery: 'ace' });
  assert.equal(gated.p2Livery, 'stock', 'readProgress must gate Ace p2Livery before campaign victory');

  const unlocked = readProgress({ aceUnlocked: true, p2Livery: 'ace' });
  assert.equal(unlocked.p2Livery, 'ace', 'readProgress must allow Ace p2Livery once unlocked');
});

test('PR50-F9: FlightInput.rumble preserves gamepad slot indices and hybrid 1-pad Co-Op routing', () => {
  const calls = [];
  const noRumblePad = { connected: true, index: 0 };
  const rumblePad = (id) => ({
    connected: true,
    index: id,
    vibrationActuator: {
      playEffect: (type, opts) => { calls.push({ id, type, ...opts }); return Promise.resolve(); },
    },
  });
  const prevNav = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  try {
    // Pad 0 has no rumble, Pad 1 has rumble: targeting P1 must NOT shift Pad 1 into slot 0!
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: { getGamepads: () => [noRumblePad, rumblePad(1)] },
    });
    const ic = new FlightInput(null);
    try {
      assert.equal(ic.rumble(0.5, 0.3, 120, 1), false, 'P1 target must not vibrate P2 pad when pad 0 lacks rumble');
      assert.deepEqual(calls, []);
      assert.equal(ic.rumble(0.5, 0.3, 120, 2), true, 'P2 target must vibrate pad 1');
      assert.deepEqual(calls.map(c => c.id), [1]);

      // Hybrid 1-pad Co-Op: keyboard=P1, sole pad=P2
      calls.length = 0;
      Object.defineProperty(globalThis, 'navigator', {
        configurable: true,
        value: { getGamepads: () => [rumblePad(0)] },
      });
      ic.coopActive = true;
      assert.equal(ic.rumble(0.5, 0.3, 120, 1), false, 'Hybrid 1-pad Co-Op must not vibrate P2 pad on P1-only event');
      assert.deepEqual(calls, []);
      assert.equal(ic.rumble(0.6, 0.4, 150, 2), true, 'Hybrid 1-pad Co-Op must vibrate sole pad for P2');
      assert.deepEqual(calls.map(c => c.id), [0]);
      calls.length = 0;
      assert.equal(ic.rumble(0.7, 0.5, 180, 'all'), true, 'Hybrid 1-pad Co-Op must vibrate sole pad on squad-wide event');
      assert.deepEqual(calls.map(c => c.id), [0]);
    } finally {
      ic.dispose();
    }
  } finally {
    if (prevNav) Object.defineProperty(globalThis, 'navigator', prevNav);
    else delete globalThis.navigator;
  }
});

test('PR50-F10: RADIO_CALLOUT_CATALOG matches manifest durations and playRadioCallout extends to decoded buffer duration', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'public', 'audio', 'radio', 'manifest.json'), 'utf8'));
  for (const clip of manifest.clips) {
    const spec = RADIO_CALLOUT_CATALOG[clip.id];
    assert.ok(spec, `missing RADIO_CALLOUT_CATALOG entry for ${clip.id}`);
    assert.ok(
      spec.durationSec >= clip.durationSec - 0.005,
      `${clip.id}: catalog durationSec (${spec.durationSec}) must cover actual clip duration (${clip.durationSec})`
    );
  }

  const audio = new AudioEngine();
  try {
    audio.unlocked = true;
    audio.context = { state: 'running', currentTime: 10, close: () => Promise.resolve() };
    audio.effectsBus = {};
    audio._radioVoiceMode = 'on';
    audio.muted = false;
    audio._triggerDuck = () => {};
    audio._squelch = () => {};
    audio._tone = () => {};
    audio.radioSamples.buffers.set('rad_p2_joined', { duration: 4.15 });
    audio.radioSamples.playOneShot = () => ({ id: 'rad_p2_joined' });

    const played = audio.playRadioCallout('rad_p2_joined');
    assert.ok(played);
    assert.equal(played.durationSec, 4.15, 'playRadioCallout must extend durationSec to decoded AudioBuffer duration');
    assert.equal(played.endsAt, 14.15);

    // At t=13.5 (past old 2.35s catalog cap, still inside 4.15s decoded clip), caption must remain active and block overlap
    audio.context.currentTime = 13.5;
    assert.equal(audio.getActiveRadioCaption()?.id, 'rad_p2_joined');
    assert.equal(audio.playRadioCallout('rad_sam_spike'), null, 'must not talk over active decoded radio clip');
  } finally {
    audio.dispose();
  }
});

test('PR50-F11: install_uncle_dan_voice.sh uses private mktemp workspace, 0600 upload, trap cleanup, and valid bash syntax', () => {
  const scriptPath = path.join(REPO_ROOT, 'dev', 'audio_bake', 'install_uncle_dan_voice.sh');
  const script = fs.readFileSync(scriptPath, 'utf8');
  assert.equal(script.includes('/tmp/night-chopper-voice-bake'), false, 'must not use fixed shared /tmp path');
  assert.match(script, /mktemp -d \/tmp\/night-chopper-voice-XXXXXX/);
  assert.match(script, /chmod 700/);
  assert.match(script, /--chmod=F600/);
  assert.match(script, /trap cleanup_remote EXIT INT TERM/);
  assert.doesNotThrow(() => execFileSync('bash', ['-n', scriptPath], { stdio: 'pipe' }), 'shell script must pass bash -n');
});
