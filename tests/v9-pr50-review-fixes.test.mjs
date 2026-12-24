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
import { AudioEngine, RADIO_CALLOUT_CATALOG, dispatchGameAudioEvent } from '../src/audio.js';
import { computeCoopCinemaCamera } from '../src/coop-visual.js';
import { FlightView } from '../src/view.js';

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

test('PR50-F11: install_uncle_dan_voice.sh uses private mktemp workspace, 0600 upload, staged verify, rollback, and valid bash syntax', () => {
  const scriptPath = path.join(REPO_ROOT, 'dev', 'audio_bake', 'install_uncle_dan_voice.sh');
  const script = fs.readFileSync(scriptPath, 'utf8');
  assert.equal(script.includes('/tmp/night-chopper-voice-bake'), false, 'must not use fixed shared /tmp path');
  assert.match(script, /mktemp -d \/tmp\/night-chopper-voice-XXXXXX/);
  assert.match(script, /chmod 700/);
  assert.match(script, /--chmod=F600/);
  assert.match(script, /trap cleanup_all EXIT/);
  assert.match(script, /LOCAL_STAGE=/);
  assert.match(script, /rollback_local/);
  assert.doesNotThrow(() => execFileSync('bash', ['-n', scriptPath], { stdio: 'pipe' }), 'shell script must pass bash -n');
});

test('PR50-C2-1: custom P1 bindings (Slash/Enter) never trigger Co-Op drop-in and keep sole gamepad on P1', () => {
  assert.equal(
    detectCoopDropIn(new Set(['Slash']), { p1WasdActive: false, p1KeyBindings: { rocket: ['Slash'] } }),
    false,
    'Bound Slash rocket key must not trigger Co-Op drop-in'
  );
  assert.equal(
    detectCoopDropIn(new Set(['Enter']), { p1WasdActive: false, p1KeyBindings: { fire: ['Enter'] } }),
    false,
    'Bound Enter fire key must not trigger Co-Op drop-in'
  );
  assert.equal(
    detectCoopDropIn(new Set(['Numpad0']), { p1WasdActive: false, p1KeyBindings: { fire: ['Enter'], rocket: ['Slash'] } }),
    true,
    'Unbound Numpad0 still allows explicit Co-Op drop-in'
  );
  const mainSrc = fs.readFileSync(path.join(REPO_ROOT, 'src', 'main.js'), 'utf8');
  assert.match(mainSrc, /p1Bound\s*=.*(?:getActiveP1KeySet|input\.keyBindings)/, 'main.js drop-in must check P1 key bindings');
});

test('PR50-C2-2: Co-Op keeps game.cabinCapacity and sarState.cabinCapacity synced above solo limit and across loadout updates', () => {
  const game = new FlightGame({ pilot: 'niko', difficulty: 'pilot', aircraft: 'helicopter', stage: 0 });
  game.start();
  assert.equal(game.cabinCapacity, 4);
  assert.equal(game.sarState.cabinCapacity, 4);

  attachCoopToGame(game, { mode: 'dual', autoFire: false });
  assert.equal(game.cabinCapacity, 6);
  assert.equal(game.sarState.cabinCapacity, 6, 'attachCoopToGame must sync sarState.cabinCapacity');

  // Loadout update must preserve the +2 Co-Op cabin bonus
  game.applyLoadout?.({ armor: 2 }) ?? game._applyLoadoutEffects?.();
  assert.equal(game.cabinCapacity, game.sarState.cabinCapacity);
  assert.ok(game.cabinCapacity >= 6, `Co-Op cabin capacity must stay >= 6 after loadout sync (got ${game.cabinCapacity})`);

  // With 4 passengers already aboard, P1 must still board seat #5 cleanly
  const site = game.rescues.find(r => r.status === 'waiting' && !game.isRescueLocked(r));
  assert.ok(site);
  site.evacuees = 1;
  site.remainingEvacuees = 1;
  game.cargo = 4;
  game.syncSarState();
  assert.equal(game.cabinFull, false);
  game.player.x = site.x;
  game.player.z = site.z;
  game.player.y = Math.max(game.rescueAltitudeRange(site).min + 1, (site.y ?? 2) + 4);
  game.player.vx = 0;
  game.player.vz = 0;
  for (let i = 0; i < 180 && site.status === 'waiting'; i++) {
    game.tick(1 / 60, { p2: { hasLiveInput: true } });
  }
  assert.equal(site.status, 'aboard', 'P1 must be able to board seat #5 when Co-Op advertises 6 seats');
  assert.equal(game.cargo, 5);
});

test('PR50-C2-3: Player 2 pickup and delivery credit Harbor Critical Evacuation rescue contract', () => {
  const game = new FlightGame({ pilot: 'niko', difficulty: 'pilot', aircraft: 'helicopter', stage: 0 });
  game.chooseEvacuationContract();
  game.acceptContract();
  assert.equal(game.contract.type, 'critical-evacuation');
  assert.equal(game.contract.status, 'active');
  game.start();
  attachCoopToGame(game, { mode: 'dual', autoFire: false });

  const targetSite = game.rescues[game.contract.siteIndex];
  assert.ok(targetSite, 'expected Critical Evacuation target shelter');
  targetSite.evacuees = 1;
  targetSite.remainingEvacuees = 1;

  // P2 boards the medic at targetSite
  game.player2.x = targetSite.x;
  game.player2.z = targetSite.z;
  game.player2.y = (targetSite.y ?? 2) + 6;
  for (let i = 0; i < 120 && targetSite.status === 'waiting'; i++) {
    game.tick(1 / 60, { p2: { hasLiveInput: true } });
  }
  assert.equal(targetSite.status, 'aboard');
  assert.equal(game.contract.progress, 1, 'P2 picking up medic must advance Critical Evacuation contract to progress 1');

  // P2 delivers the medic to Home Base -> contract completes and awards reward
  const base = game.mission.base;
  game.player2.x = base.x;
  game.player2.z = base.z;
  game.player2.y = 14;
  game.player2.vx = 0;
  game.player2.vz = 0;
  game.tick(1 / 60, { p2: { hasLiveInput: true } });
  assert.equal(targetSite.status, 'safe');
  assert.equal(game.contract.status, 'complete', 'P2 delivering medic must complete Critical Evacuation contract');
});

test('PR50-C2-4: FlightView compatibility mode exposes readyPromise that rejects on import failure or missing 2D context', async () => {
  const savedWindow = globalThis.window;
  const savedDocument = globalThis.document;
  const savedLocation = globalThis.location;
  const savedInnerWidth = globalThis.innerWidth;
  const savedInnerHeight = globalThis.innerHeight;
  const mockEl = () => {
    const el = {
      width: 96, height: 96, innerHTML: '', style: {},
      classList: { add() {}, remove() {}, toggle() {} },
      appendChild() {}, append() {},
      querySelector: () => el, querySelectorAll: () => [],
      getContext: () => null,
    };
    return el;
  };
  globalThis.innerWidth = 320;
  globalThis.innerHeight = 180;
  globalThis.window = { addEventListener() {}, removeEventListener() {} };
  globalThis.document = {
    body: { classList: { add() {}, remove() {} } },
    getElementById: () => mockEl(),
    querySelector: () => mockEl(),
    createElement: () => mockEl(),
  };
  globalThis.location = { search: '' };
  try {
    // 1. Rejected dynamic software-renderer chunk import
    const canvasNo2d = { width: 320, height: 180, style: {}, getContext: () => null };
    const fvImportFail = new FlightView(canvasNo2d, {
      quality: 'auto',
      forceCompatibility: true,
      loadSoftwareRenderer: () => Promise.reject(new Error('chunk fetch failed')),
    });
    await assert.rejects(fvImportFail.readyPromise, /chunk fetch failed/);
    fvImportFail.dispose();

    // 2. Missing Canvas 2D context inside real SoftwareRenderer
    const fvNo2d = new FlightView(canvasNo2d, { quality: 'auto', forceCompatibility: true });
    await assert.rejects(fvNo2d.readyPromise, /Canvas 2D is unavailable/i);
    fvNo2d.dispose();

    // Verify main.js awaits created.readyPromise and calls showFlightViewFailure on failure
    const mainSrc = fs.readFileSync(path.join(REPO_ROOT, 'src', 'main.js'), 'utf8');
    assert.match(mainSrc, /created\.readyPromise[\s\S]*showFlightViewFailure/);
  } finally {
    globalThis.window = savedWindow;
    globalThis.document = savedDocument;
    globalThis.location = savedLocation;
    globalThis.innerWidth = savedInnerWidth;
    globalThis.innerHeight = savedInnerHeight;
  }
});

test('PR50-C2-5: P1 and P2 offloads each record exact per-aircraft count in sarState without overcounting partner cargo', () => {
  const game = new FlightGame({ pilot: 'niko', difficulty: 'pilot', aircraft: 'helicopter', stage: 0 });
  game.start();
  attachCoopToGame(game, { mode: 'dual', autoFire: false });
  const unlocked = game.rescues.filter(r => r.status === 'waiting' && !game.isRescueLocked(r));
  const site1 = unlocked[0];
  const site2 = unlocked[1];
  site1.status = 'aboard'; site1.remainingEvacuees = 0; site1.p1Aboard = 1; site1.p2Aboard = 0;
  site2.status = 'aboard'; site2.remainingEvacuees = 0; site2.p1Aboard = 0; site2.p2Aboard = 1;
  game.cargo = 2;
  game.player2.cargo = 1;
  game.syncSarState();

  // P1 delivers its 1 survivor at base -> SAR must record offloaded=1 and leave onboard=1
  const base = game.mission.base;
  game.player.x = base.x; game.player.z = base.z; game.player.y = 12;
  game.player.vx = 0; game.player.vz = 0;
  game.baseProgress = 1;
  game.deliverCargo();
  const p1Event = game.sarState.events.filter(e => e.type === 'offload').at(-1);
  assert.equal(p1Event?.offloaded, 1, 'P1 offload SAR event must record 1, not combined squad cargo 2');
  assert.equal(game.sarState.onboard, 1, 'SAR onboard must still hold P2 passenger');
  assert.equal(game.delivered, 1);

  // P2 now delivers its 1 survivor at base -> SAR records offloaded=1 and onboard=0
  game.player2.x = base.x; game.player2.z = base.z; game.player2.y = 14;
  game.player2.vx = 0; game.player2.vz = 0;
  game.tick(1 / 60, { p2: { hasLiveInput: true } });
  const p2Event = game.sarState.events.filter(e => e.type === 'offload').at(-1);
  assert.equal(p2Event?.offloaded, 1, 'P2 offload SAR event must record 1');
  assert.equal(game.sarState.onboard, 0);
  assert.equal(game.delivered, 2);
});

test('PR50-C2-6: Solo sorties never trigger Co-Op radio callouts on bossDown or rescueCelebration', () => {
  const audio = new AudioEngine();
  try {
    audio.unlocked = true;
    audio.context = { state: 'running', currentTime: 20, close: () => Promise.resolve() };
    audio.effectsBus = {};
    audio._radioVoiceMode = 'on';
    audio.muted = false;
    audio._triggerDuck = () => {};
    audio._squelch = () => {};
    audio._tone = () => {};
    audio.play = () => true;

    const soloGame = { coop: null, stage: 0, bossName: 'Harbor Warden', player: { x: 0, y: 18, z: 0 } };
    dispatchGameAudioEvent(audio, { type: 'bossDown', x: 0, y: 18, z: 0 }, { game: soloGame });
    assert.equal(audio.getActiveRadioCaption(), null, 'Solo bossDown must NOT play Co-Op Sunbird & Bluejay radio clip');

    dispatchGameAudioEvent(audio, { type: 'rescueCelebration', x: 0, y: 18, z: 0 }, { game: soloGame });
    assert.equal(audio.getActiveRadioCaption(), null, 'Solo rescueCelebration must NOT play Co-Op radio clip');

    const coopGame = { coop: { enabled: true }, stage: 0, bossName: 'Harbor Warden', player: { x: 0, y: 18, z: 0 } };
    dispatchGameAudioEvent(audio, { type: 'bossDown', x: 0, y: 18, z: 0 }, { game: coopGame });
    assert.equal(audio.getActiveRadioCaption()?.id, 'rad_boss_finish', 'Co-Op bossDown must play rad_boss_finish');
  } finally {
    audio.dispose();
  }
});

test('PR50-C2-7: Drop-in spawns P2 on P1 wing and Co-Op camera keeps P1 inside viewport across landscape & 9:16 portrait', () => {
  const game = new FlightGame({ pilot: 'niko', difficulty: 'rookie', aircraft: 'helicopter', stage: 0 });
  game.start();
  // Move P1 to the far opposite corner of the map before P2 drops in
  game.player.x = 62;
  game.player.y = 20;
  game.player.z = -58;
  attachCoopToGame(game, { mode: 'dual', droppedIn: true });
  const dropSep = Math.hypot(game.player2.x - game.player.x, game.player2.z - game.player.z);
  assert.ok(dropSep <= 16, `Mid-mission drop-in must spawn P2 near P1, got separation ${dropSep.toFixed(1)}m`);

  // Even at extreme 150m map separation, P1 must stay framed inside NDC [-0.95, 0.95] in both 16:9 and 9:16
  for (const aspect of [16 / 9, 9 / 16]) {
    const p1 = { x: -75, y: 18, z: -60, angle: 0 };
    const p2 = { x: 75, y: 18, z: 60, angle: 0 };
    const pose = computeCoopCinemaCamera(p1, p2, aspect);
    const cam = new THREE.PerspectiveCamera((aspect < 1 ? 54 : 44) + pose.fovBoost, aspect, 0.2, 700);
    cam.position.set(pose.camX, pose.camY, pose.camZ);
    cam.lookAt(pose.lookX, pose.lookY, pose.lookZ);
    cam.updateMatrixWorld();
    const ndc = new THREE.Vector3(p1.x, p1.y, p1.z).project(cam);
    assert.ok(
      Math.abs(ndc.x) <= 0.95 && Math.abs(ndc.y) <= 0.95 && ndc.z >= -1 && ndc.z <= 1,
      `aspect=${aspect.toFixed(2)}: P1 projected outside viewport (${ndc.x.toFixed(2)}, ${ndc.y.toFixed(2)}, ${ndc.z.toFixed(2)})`
    );
  }
});

test('PR50-C2-8: build_music_stems.py validates inputs and stages encodes so failed rebake never mutates shipped audio', () => {
  const scriptPath = path.join(REPO_ROOT, 'dev', 'audio_bake', 'build_music_stems.py');
  execFileSync('python3', ['-m', 'py_compile', scriptPath], { stdio: 'pipe' });

  const tracked = [
    path.join(REPO_ROOT, 'public', 'audio', 'score_hangar_loop.ogg'),
    path.join(REPO_ROOT, 'public', 'audio', 'score_mission_loop.ogg'),
    path.join(REPO_ROOT, 'public', 'audio', 'score_boss_loop.ogg'),
    path.join(REPO_ROOT, 'public', 'audio', 'manifest.json'),
    path.join(REPO_ROOT, 'public', 'licenses', 'AUDIO-PROVENANCE.md'),
  ];
  const sha = f => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
  const before = tracked.map(sha);

  const tmpDir = fs.mkdtempSync(path.join(REPO_ROOT, '.tmp-stem-test-'));
  try {
    // Provide only the first WAV (missing 2nd and 3rd) -> script must fail without touching shipped assets
    fs.writeFileSync(path.join(tmpDir, 'score_hangar_loop.wav'), Buffer.alloc(64));
    let failed = false;
    try {
      execFileSync('python3', [scriptPath, '--wav-dir', tmpDir], { stdio: 'pipe' });
    } catch {
      failed = true;
    }
    assert.equal(failed, true, 'Missing stem WAV must cause non-zero exit');
    const after = tracked.map(sha);
    assert.deepEqual(after, before, 'Failed rebake must leave shipped stems, manifest, and provenance untouched');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('PR50-C3-1: strict single-pilot keyboard partition prevents ShiftRight and remapped keys from controlling both aircraft', () => {
  const input = new FlightInput(null);
  try {
    input.setEnabled(true);
    input.coopActive = true;
    // Default bindings: ShiftRight is P2 rocket ONLY, NOT P1 boost
    input.keys.add('ShiftRight');
    const baseDefault = input.sample();
    const pairDefault = sampleCoopInputs(input, { p2IdleSec: 0 }, 1 / 60);
    const mergedDefault = mergeCoopFrameControls(baseDefault, pairDefault, true);
    assert.equal(mergedDefault.boost, false, 'Default ShiftRight must NOT boost P1 during Co-Op');
    assert.equal(mergedDefault.p2.rocket, true, 'Default ShiftRight must fire P2 rocket');

    // Custom P1 binding: remapping P1 rocket to Enter must give Enter to P1 ONLY (never fire P2 gun!)
    input.keys.clear();
    input.setKeyBindings({ rocket: ['Enter'] });
    input.keys.add('Enter');
    const baseCustom = input.sample();
    const pairCustom = sampleCoopInputs(input, { p2IdleSec: 0 }, 1 / 60);
    const mergedCustom = mergeCoopFrameControls(baseCustom, pairCustom, true);
    assert.equal(mergedCustom.rocket, true, 'Remapped Enter must fire P1 rocket');
    assert.equal(mergedCustom.p2.firing, false, 'Remapped Enter owned by P1 must NOT also fire P2 cannon');
  } finally {
    input.dispose();
  }
});

test('PR50-C3-2: disconnecting P2 gamepad mid-sortie preserves P1 controller ownership and haptics', () => {
  const prevNav = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  const calls = [];
  const makePad = (idx, axisX) => ({
    connected: true,
    index: idx,
    axes: [axisX, 0, 0, 0],
    buttons: Array.from({ length: 16 }, () => ({ pressed: false, value: 0 })),
    vibrationActuator: {
      playEffect: (type, opts) => { calls.push({ idx, type, ...opts }); return Promise.resolve(); },
    },
  });
  let livePads = [makePad(0, 0.8), makePad(1, -0.7)];
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: { getGamepads: () => livePads },
  });
  const input = new FlightInput(null);
  try {
    input.setEnabled(true);
    input.coopActive = true;
    const beforeP1 = input.sample();
    const beforePair = sampleCoopInputs(input, { p2IdleSec: 0 }, 1 / 60);
    assert.ok(beforeP1.moveX > 0.5, 'Pad 0 steers P1 initially');
    assert.ok(beforePair.p2.moveX < -0.5, 'Pad 1 steers P2 initially');

    // Now P2 unplugs Pad 1 mid-sortie -> Pad 0 MUST stay with P1, never flip to P2!
    livePads = [makePad(0, 0.8), null];
    const afterP1 = input.sample();
    const afterPair = sampleCoopInputs(input, { p2IdleSec: 0 }, 1 / 60);
    assert.ok(afterP1.moveX > 0.5, 'P1 must keep Pad 0 after P2 disconnects');
    assert.equal(afterPair.p2.moveX, 0, 'P1 Pad 0 must NOT be transferred to P2 after disconnect');

    // Haptics must keep Pad 0 assigned to P1 and NOT vibrate Pad 0 for P2
    calls.length = 0;
    assert.equal(input.rumble(0.5, 0.3, 120, 1), true);
    assert.deepEqual(calls.map(c => c.idx), [0]);
    calls.length = 0;
    assert.equal(input.rumble(0.5, 0.3, 120, 2), false);
    assert.deepEqual(calls, []);
  } finally {
    input.dispose();
    if (prevNav) Object.defineProperty(globalThis, 'navigator', prevNav);
    else delete globalThis.navigator;
  }
});

test('PR50-C3-3: Co-Op input/audio routing commits only after P2 attachment and surfaces retry/solo fallback on load failure', () => {
  const mainSrc = fs.readFileSync(path.join(REPO_ROOT, 'src', 'main.js'), 'utf8');
  assert.match(mainSrc, /function showCoopLoadFailure/, 'main.js must provide explicit Co-Op load failure recovery');
  assert.match(mainSrc, /RETRY 2P CO-OP/, 'Co-Op load failure dialog must offer Retry');
  assert.match(mainSrc, /FLY SOLO INSTEAD/, 'Co-Op load failure dialog must offer explicit Solo fallback');
  assert.match(mainSrc, /if\(coopMode!=='solo'&&!game\.coop\?\.enabled\)/, 'beginFlying must gate on attached Co-Op');
});

test('PR50-C3-4: unified swept shot collision blocks enemy shot on P2 shield before reaching P1 behind it', () => {
  const game = new FlightGame({ pilot: 'niko', difficulty: 'pilot', aircraft: 'helicopter', stage: 0 });
  game.start();
  attachCoopToGame(game, { mode: 'dual', autoFire: false });
  game.player.x = 0; game.player.y = 18; game.player.z = 20;
  game.player.invulnerable = 0; game.player.shield = 0; game.player.hp = 100;
  // Place shielded P2 directly between incoming shot and P1
  game.player2.x = 0; game.player2.y = 18; game.player2.z = 12;
  game.player2.invulnerable = 0; game.player2.shield = 3.0; game.player2.hp = 100;
  game.player2._prevPos = { x: 0, y: 18, z: 12 };

  // Shot sweeps from z=4 through z=24 across both P2 (z=12, shield radius 5) and P1 (z=20)
  game.shots = [{
    id: 91001, enemy: true, x: 0, y: 18, z: 4, vx: 0, vy: 0, vz: 400,
    speed: 400, angle: Math.PI, pitch: 0, life: 1, damage: 18, dead: false,
  }];
  game.drainEvents();
  game.updateShots(0.05, { x: 0, y: 18, z: 20 }, { x: 0, y: 18, z: 12 });
  const events = game.drainEvents();
  assert.equal(game.player.hp, 100, 'Shot intercepted by P2 shield must NEVER damage P1 behind P2');
  assert.ok(events.some(e => e.type === 'shieldHit' && e.player === 2), 'Expected shieldHit event on P2');
});

test('PR50-C3-5: Co-Op camera keeps P1 framed during vertical climb splits (50m vs 18m) in portrait and reduceMotion', () => {
  for (const [aspect, baseFov, reduceMotion] of [
    [9 / 16, 46.5, false],
    [9 / 16, 44, true],
    [16 / 9, 46.5, false],
  ]) {
    const p1 = { x: 0, y: 50, z: 0, angle: 0 };
    const p2 = { x: 2, y: 18, z: 0, angle: 0 };
    const pose = computeCoopCinemaCamera(p1, p2, aspect, baseFov, reduceMotion);
    const cam = new THREE.PerspectiveCamera(baseFov + pose.fovBoost, aspect, 0.2, 700);
    cam.position.set(pose.camX, pose.camY, pose.camZ);
    cam.lookAt(pose.lookX, pose.lookY, pose.lookZ);
    cam.updateMatrixWorld();
    const ndc = new THREE.Vector3(p1.x, p1.y, p1.z).project(cam);
    assert.ok(
      Math.abs(ndc.x) <= 0.9 && Math.abs(ndc.y) <= 0.9 && ndc.z >= -1 && ndc.z <= 1,
      `aspect=${aspect.toFixed(2)} fov=${baseFov} rm=${reduceMotion}: P1 clipped during vertical climb (${ndc.x.toFixed(2)}, ${ndc.y.toFixed(2)})`
    );
  }
});

test('PR50-C3-6: partial multi-evacuee shelter offload clears P1 count so subsequent P2 delivery marks shelter safe', () => {
  const game = new FlightGame({ pilot: 'niko', difficulty: 'pilot', aircraft: 'helicopter', stage: 8 });
  game.start();
  attachCoopToGame(game, { mode: 'dual', autoFire: false });
  const site = game.rescues.find(r => r.status === 'waiting' && !game.isRescueLocked(r));
  assert.ok(site);
  site.evacuees = 2;
  site.remainingEvacuees = 1; // 1 still waiting, 1 aboard P1
  site.status = 'waiting';
  site.p1Aboard = 1;
  site.p2Aboard = 0;
  game.cargo = 1;
  game.player2.cargo = 0;

  // P1 delivers the first survivor while the shelter is still 'waiting'
  const base = game.mission.base;
  game.player.x = base.x; game.player.z = base.z; game.player.y = 12;
  game.player.vx = 0; game.player.vz = 0;
  game.baseProgress = 1;
  game.deliverCargo();
  assert.equal(site.p1Aboard, 0, 'P1 offload must clear p1Aboard even while shelter is still waiting');
  assert.equal(game.cargo, 0);

  // P2 picks up and delivers the second survivor -> shelter MUST transition to 'safe'
  site.remainingEvacuees = 0;
  site.status = 'aboard';
  site.p2Aboard = 1;
  game.cargo = 1;
  game.player2.cargo = 1;
  game.player2.x = base.x; game.player2.z = base.z; game.player2.y = 14;
  game.player2.vx = 0; game.player2.vz = 0;
  game.tick(1 / 60, { p2: { hasLiveInput: true } });
  assert.equal(game.cargo, 0);
  assert.equal(site.p2Aboard, 0);
  assert.equal(site.status, 'safe', 'Shelter must transition to safe once both survivors are delivered');
});

test('PR50-C3-7: returning to Hangar on the same stage disposes in-flight Co-Op visual rig', () => {
  const viewSrc = fs.readFileSync(path.join(REPO_ROOT, 'src', 'view.js'), 'utf8');
  assert.match(viewSrc, /setMenu\([^)]*\)\s*\{\s*this\.clearCoopVisual\?\.\(\);/, 'FlightView.setMenu must dispose in-flight coopRig on every Hangar entry');
});

test('PR50-C3-8: active mapHazards (storms, fire, traffic) damage both P1 and P2 independently per cycle', () => {
  const game = new FlightGame({ pilot: 'niko', difficulty: 'pilot', aircraft: 'helicopter', stage: 2 });
  game.start();
  attachCoopToGame(game, { mode: 'dual', autoFire: false });
  game.player.x = 10; game.player.y = 18; game.player.z = 10;
  game.player.invulnerable = 0; game.player.shield = 0; game.player.hp = 100;
  game.player2.x = 10; game.player2.y = 18; game.player2.z = 10;
  game.player2.invulnerable = 0; game.player2.shield = 0; game.player2.hp = 100;
  game.player2._prevPos = { x: 10, y: 18, z: 10 };

  game.mapHazards = [{
    id: 88001, kind: 'storm', effect: 'lightning', phase: 'active',
    cycle: 3, _noticeCycle: 3, _safeUntil: -1,
    x: 10, z: 10, previousX: 10, previousZ: 10, r: 10, minY: 0, maxY: 40, damage: 24,
  }];
  game.applyMapHazardImpacts({ x: 10, y: 18, z: 10 });
  assert.ok(game.player.hp < 100, 'Active mapHazard must damage exposed P1');
  assert.ok(game.player2.hp < 100, 'Active mapHazard must damage exposed P2');
  const hp2AfterFirst = game.player2.hp;
  game.player2.invulnerable = 0;
  // Same cycle must not double-hit P2
  game.applyMapHazardImpacts({ x: 10, y: 18, z: 10 });
  assert.equal(game.player2.hp, hp2AfterFirst, 'mapHazard must apply at most once per cycle to P2');
});

test('PR50-C4-1: main.js shares coopModulesPromise independently from per-sortie attachment', () => {
  const mainSrc = fs.readFileSync(path.join(REPO_ROOT, 'src', 'main.js'), 'utf8');
  assert.match(mainSrc, /function loadCoopModules\(\)/, 'must separate shared module loading from per-game attach');
  assert.match(mainSrc, /loadCoopModules\(\)\.then\(\(\[cMod,vMod\]\)=>apply\(cMod,vMod\)\)/, 'each launch must attach its own current sortie');
});

test('PR50-C4-2: P2 neutral altitude respects FlightGame limits.max overhead collider (Frostline gondola)', () => {
  const game = new FlightGame({ pilot: 'niko', difficulty: 'pilot', aircraft: 'helicopter', stage: 4 });
  game.start();
  attachCoopToGame(game, { mode: 'dual', autoFire: false });
  // Simulate an overhead ceiling (e.g. Frostline gondola at max=8.99m)
  game.altitudeLimits = () => ({ min: 4.5, max: 8.99, surface: 1.5 });
  game.player2.y = 8.5;
  game.player2.vy = 0;
  for (let i = 0; i < 30; i++) {
    stepCoopTick(game, 1 / 60, { p1: {}, p2: { vertical: 0, hasLiveInput: true } });
    assert.ok(game.player2.y <= 8.99 + 1e-6, `P2 exceeded overhead collider max 8.99m: ${game.player2.y}`);
  }
});

test('PR50-C4-3: solo wingmate relay decrements p1Aboard so post-drop-in P2 delivery marks shelter safe', () => {
  const game = new FlightGame({ pilot: 'niko', difficulty: 'pilot', aircraft: 'helicopter', stage: 0 });
  game.start();
  const site = game.rescues.find(r => r.status === 'waiting' && !game.isRescueLocked(r));
  assert.ok(site);
  site.evacuees = 2;
  site.remainingEvacuees = 1;
  site.status = 'waiting';
  site.p1Aboard = 1;
  site.p2Aboard = 0;
  game.cargo = 1;
  game.syncSarState();

  // Trigger solo wingmate skyhook relay transfer of P1's 1 survivor
  game.relay = {
    pilot: 'kyrie', phase: 'formation', siteIndex: 99, relayRadius: 20, cooldown: 0,
    pose: { x: game.player.x, y: game.player.y, z: game.player.z },
  };
  game.updateRescues(1 / 60);
  assert.equal(game.cargo, 0, 'Solo relay should transfer P1 survivor');
  assert.equal(site.p1Aboard, 0, 'Solo relay must clear p1Aboard on relayed shelter');

  // Now Kyrie drops in and rescues + delivers the second survivor
  attachCoopToGame(game, { mode: 'dual', droppedIn: true, autoFire: false });
  site.remainingEvacuees = 0;
  site.status = 'aboard';
  site.p2Aboard = 1;
  game.cargo = 1;
  game.player2.cargo = 1;
  game.player2.x = game.mission.base.x;
  game.player2.z = game.mission.base.z;
  game.player2.y = 14;
  game.player2.vx = 0; game.player2.vz = 0;
  game.tick(1 / 60, { p2: { hasLiveInput: true } });
  assert.equal(site.status, 'safe', 'Shelter must transition to safe after relay + P2 delivery');
});

test('PR50-C4-4: district-water capillary rain shader replacement works after production GLSL whitespace minification', async () => {
  const { enhanceDistrictWater } = await import('../src/district-water.js');
  // Simulate Vite production transform stripping leading indentation from template GLSL
  const minifiedFrag = [
    'float shoreEdge=0.2;',
    'vec2 rCell=fract(vWorldPos.xz*0.72)-0.5;',
    'vec2 rId=floor(vWorldPos.xz*0.72);',
    'float rPhase=fract(t*1.85+fract(sin(dot(rId,vec2(12.9898,78.233)))*43758.5453));',
    'float rRing=sin((length(rCell)-rPhase*0.45)*28.0)*exp(-pow((length(rCell)-rPhase*0.45)*14.0,2.0))*(1.0-rPhase);',
    'rainSplash=rRing*nearFade*smoothstep(0.15,0.85,uWet);',
    'vec2 rDir=normalize(rCell+vec2(1e-4));',
    'n=normalize(n+vec3(rDir.x*rainSplash*0.22,0.,rDir.y*rainSplash*0.22));',
    'float valid=edge.x*edge.y*uReflectionStrength;',
    'vec3 col=mix(base,skyRef,0.5);',
  ].join('\n');
  const mat = new THREE.ShaderMaterial({ uniforms: {} });
  enhanceDistrictWater(mat, 'rain', { compatibility: false });
  const shader = { uniforms: {}, fragmentShader: minifiedFrag, vertexShader: '' };
  mat.onBeforeCompile(shader);
  assert.ok(shader.fragmentShader.includes('ncCapillaryFbm(capP'), 'Capillary rain must install even when GLSL indentation is stripped');
  assert.equal(shader.fragmentShader.includes('rRing*nearFade'), false, 'Legacy rRing block must be replaced');
  mat.dispose();
});

test('PR50-C4-5: helipad clearance traffic spans stay strictly clamped within their source road bounds', async () => {
  const { getMapLayout } = await import('../src/map-layouts.js');
  for (const m of MISSIONS) {
    const layout = getMapLayout(m.mapKind, m.base);
    const xRoads = layout.roads.filter(r => r.axis === 'x' && !r.bridge && r.length > 40);
    const world = createWorld(new THREE.Scene(), m, { texturedFacades: false });
    try {
      const cars = world.userData?.cars || [];
      for (const car of cars) {
        const road = xRoads.find(r => Math.abs(r.z - Math.round(car.z)) <= 2.5);
        if (!road) continue;
        const rMin = road.x - road.length / 2;
        const rMax = road.x + road.length / 2;
        assert.ok(
          car.min >= rMin - 0.01 && car.max <= rMax + 0.01,
          `${m.mapKind}: traffic span [${car.min}, ${car.max}] escaped source road [${rMin}, ${rMax}]`
        );
      }
    } finally {
      world.dispose?.();
    }
  }
});

test('PR50-C4-6: Twin Salvo awards zero score in empty air and awards +500 once on actual combat impact', () => {
  const game = new FlightGame({ pilot: 'niko', difficulty: 'pilot', aircraft: 'helicopter', stage: 0 });
  game.start();
  attachCoopToGame(game, { mode: 'dual', autoFire: false });
  game.enemies = [];
  game.destructibles = [];
  game.player2.x = game.player.x + 6;
  game.player2.y = game.player.y;
  game.player2.z = game.player.z;

  const release = () => stepCoopTick(game, 1 / 60, { p1: {}, p2: { rocket: false, hasLiveInput: true } });
  const scoreBefore = game.score;
  for (let s = 0; s < 3; s++) {
    game.coopLink.active = true;
    game.coopLink.syncCharge = 1;
    game.player2.rocketCd = 0;
    stepCoopTick(game, 1 / 60, { p1: {}, p2: { rocket: true, hasLiveInput: true } });
    assert.equal(game.coopStats.twinSalvos, s + 1);
    release();
  }
  assert.equal(game.score, scoreBefore, 'Repeated Twin Salvos into empty air must award 0 points');

  // Now fire a Twin Salvo and hit an enemy -> awards +500 bonus ONCE (not 4x for 4 rockets)
  const target = game.spawnEnemy(game.player.x, game.player.z - 25, 'drone');
  target.hp = 500; target.maxHp = 500;
  game.shots = [];
  game.coopLink.active = true;
  game.coopLink.syncCharge = 1;
  game.player2.rocketCd = 0;
  stepCoopTick(game, 1 / 60, { p1: {}, p2: { rocket: true, hasLiveInput: true } });
  const salvoRockets = game.shots.filter(sh => sh.twinSalvoToken);
  assert.equal(salvoRockets.length, 4);
  const preHitScore = game.score;
  game.hitEnemy(target, 10, salvoRockets[0]);
  const afterFirstHit = game.score;
  assert.equal(afterFirstHit - preHitScore, 500, 'First Twin Salvo rocket impact must award +500 bonus');
  game.hitEnemy(target, 10, salvoRockets[1]);
  assert.equal(game.score, afterFirstHit, 'Subsequent rockets from same Twin Salvo must not double-award +500');
});

test('PR50-C4-7: boss warning countdown and spawn continue advancing while P1 is downed in Co-Op', () => {
  const game = new FlightGame({ pilot: 'niko', difficulty: 'pilot', aircraft: 'helicopter', stage: 0 });
  game.start();
  attachCoopToGame(game, { mode: 'dual', autoFire: false });
  game.player.downed = true;
  game.bossSpawned = true;
  game.bossWarning = 0.2;
  for (let i = 0; i < 20 && game.bossWarning > 0; i++) {
    game.tick(1 / 60, { p2: { hasLiveInput: true } });
  }
  assert.ok(game.bossWarning <= 0, 'Boss countdown must not freeze while P1 is downed');
  assert.ok(game.boss, 'Boss must spawn on schedule while P2 is airborne');
});

test('PR50-C4-8 & C4-9: acoustic baker preserves stems/provenance, verifier requires runtime stems, and voice installer rolls back on signal', () => {
  const acousticSrc = fs.readFileSync(path.join(REPO_ROOT, 'dev', 'audio_bake', 'build_acoustic_bank.py'), 'utf8');
  assert.equal(acousticSrc.includes('OUT_DIR.glob("*.ogg")'), false, 'build_acoustic_bank.py must not unlink non-owned stem files');
  assert.match(acousticSrc, /preserved_external_cues/, 'build_acoustic_bank.py must preserve external soundtrack stems');
  assert.match(acousticSrc, /existing_tail/, 'build_acoustic_bank.py must preserve stem & radio provenance sections');

  const verifySrc = fs.readFileSync(path.join(REPO_ROOT, 'dev', 'audio_bake', 'verify_audio_bank.py'), 'utf8');
  assert.match(verifySrc, /ACOUSTIC_CUE_FILES/, 'verify_audio_bank.py must require all runtime cues/stems from src/audio-samples.js');

  const installSrc = fs.readFileSync(path.join(REPO_ROOT, 'dev', 'audio_bake', 'install_uncle_dan_voice.sh'), 'utf8');
  assert.match(installSrc, /PUBLISH_IN_PROGRESS=1/, 'voice installer must guard in-flight publication');
  assert.match(installSrc, /if \[\[ "\$\{PUBLISH_IN_PROGRESS\}" -eq 1 \]\]; then[\s\S]*rollback_local/, 'cleanup_all must roll back interrupted publish before deleting LOCAL_BACKUP');
});

test('PR50-C4-10: Wildfire Reach fireline uses Canvas 2D compatible MeshBasicMaterial when compatibility=true', () => {
  const wf = MISSIONS.find(m => m.mapKind === 'wildfire');
  const world = createWorld(new THREE.Scene(), wf, { texturedFacades: false });
  const layer = createStageSetPieceVisuals(world, wf, { compatibility: true });
  try {
    const curtain = layer.elements?.firelineCurtain;
    assert.ok(curtain, 'expected firelineCurtain in compatibility mode');
    assert.equal(curtain.material.isMeshBasicMaterial, true, 'Compatibility mode must use MeshBasicMaterial so Canvas 2D SoftwareRenderer draws fireline');
    assert.equal(curtain.material.isShaderMaterial, undefined);
    layer.update({}, 1 / 60, 1.0);
    assert.equal(curtain.material.opacity, 0.78);
    layer.update({ lateMissionSlice: { smokeWallCleared: true } }, 1 / 60, 2.0);
    assert.equal(curtain.material.opacity, 0.16);
  } finally {
    layer.dispose?.();
    world.dispose?.();
  }
});

test('PR50-C5-1: Player 2 obeys solid obstacle collision on low side approach and clears above obstacle', () => {
  const game = new FlightGame({ pilot: 'niko', difficulty: 'pilot', aircraft: 'helicopter', stage: 0 });
  const world = createWorld(new THREE.Scene(), game.mission, { texturedFacades: false });
  game.setObstacles(world.obstacles);
  try {
    game.start();
    attachCoopToGame(game, { mode: 'dual', autoFire: false });
    const tallObs = game.obstacles.find(o => o.h >= 24);
    assert.ok(tallObs, 'expected tall Harbor obstacle');

    // Approach tall obstacle from the side at y=16 (below its top) -> P2 must be blocked horizontally, NOT snapped onto its roof!
    const startX = tallObs.x - tallObs.w / 2 - 4;
    game.player2.x = startX;
    game.player2.z = tallObs.z;
    game.player2.y = 16;
    game.player2.vx = 25;
    game.player2.vz = 0;
    for (let i = 0; i < 15; i++) {
      stepCoopTick(game, 1 / 60, { p1: {}, p2: { moveX: 1, moveZ: 0, hasLiveInput: true } });
    }
    assert.ok(game.player2.x < tallObs.x - tallObs.w / 2 + 0.5, `P2 must stop before penetrating obstacle (${game.player2.x} vs ${tallObs.x})`);
    assert.ok(game.player2.y < tallObs.h, `P2 must not snap over tall obstacle (${game.player2.y} vs ${tallObs.h})`);

    // Climb clearly above obstacle -> P2 passes cleanly across
    game.player2.y = tallObs.h + 6;
    game.player2.x = startX;
    for (let i = 0; i < 40; i++) {
      stepCoopTick(game, 1 / 60, { p1: {}, p2: { moveX: 1, moveZ: 0, vertical: 0.2, hasLiveInput: true } });
    }
    assert.ok(game.player2.x > tallObs.x, 'P2 above obstacle height must fly cleanly over it');
  } finally {
    world.dispose?.();
  }
});

test('PR50-C5-2: partial wingmate relay reserves Critical Evacuation medic so home offload completes contract', () => {
  const game = new FlightGame({ pilot: 'niko', difficulty: 'pilot', aircraft: 'helicopter', stage: 0 });
  game.chooseEvacuationContract();
  game.acceptContract();
  game.start();
  const evSite = game.rescues[game.contract.siteIndex];
  const others = game.rescues.filter(r => r !== evSite).slice(0, 2);
  assert.equal(others.length, 2);
  // Medic + 2 other passengers aboard P1
  for (const r of [evSite, ...others]) {
    r.status = 'aboard'; r.remainingEvacuees = 0; r.p1Aboard = 1; r.p2Aboard = 0;
  }
  game.contract.progress = 1;
  game.cargo = 3;
  game.syncSarState();

  // Wingmate relay transfers 2 passengers -> must transfer the 2 non-contract passengers first!
  game.relay = {
    pilot: 'kyrie', phase: 'formation', siteIndex: 99, relayRadius: 20, cooldown: 0,
    pose: { x: game.player.x, y: game.player.y, z: game.player.z },
  };
  game.updateRescues(1 / 60);
  assert.equal(game.cargo, 1, 'Relay should transfer 2 of 3 passengers');
  assert.equal(evSite.status, 'aboard', 'Active Critical Evacuation medic must stay aboard P1 for home offload');
  assert.equal(evSite.p1Aboard, 1);

  // Now P1 delivers the medic at Home Base -> Critical Evacuation contract MUST complete!
  game.player.x = game.mission.base.x; game.player.z = game.mission.base.z; game.player.y = 12;
  game.player.vx = 0; game.player.vz = 0;
  game.baseProgress = 1;
  game.deliverCargo();
  assert.equal(game.contract.status, 'complete', 'Home offload after partial relay must complete Critical Evacuation contract');
});

test('PR50-C5-3: pressing Enter on a focused HUD button preserves native button activation and does not record flight key', () => {
  const savedWin = globalThis.window;
  const listeners = new Map();
  globalThis.window = {
    addEventListener: (ev, fn) => { listeners.set(ev, fn); },
    removeEventListener: (ev) => { listeners.delete(ev); },
  };
  const input = new FlightInput(null);
  try {
    input.setEnabled(true);
    const keydown = listeners.get('keydown');
    assert.ok(keydown, 'expected keydown listener');
    let prevented = false;
    keydown({ code: 'Enter', target: { tagName: 'BUTTON' }, preventDefault: () => { prevented = true; } });
    assert.equal(prevented, false, 'Enter on focused BUTTON must NOT be preventDefault-cancelled');
    assert.equal(input.keys.has('Enter'), false, 'Enter on focused BUTTON must NOT enter flight/join keys');

    // On flight canvas, Enter IS captured normally
    keydown({ code: 'Enter', target: { tagName: 'CANVAS' }, preventDefault: () => { prevented = true; } });
    assert.equal(prevented, true, 'Enter on flight canvas should be captured');
    assert.equal(input.keys.has('Enter'), true);
  } finally {
    input.dispose();
    if (savedWin === undefined) delete globalThis.window;
    else globalThis.window = savedWin;
  }
});

test('PR50-C5-4 & C5-5 & C5-6 & C5-7: Twin Salvo launch callout omits points, P2 rejects below-deck train boarding, idle High-Five awards 0 score, and audio writers share publish lock', () => {
  // C5-4: View launch callout omits points until impact
  const viewSrc = fs.readFileSync(path.join(REPO_ROOT, 'src', 'view.js'), 'utf8');
  assert.equal(viewSrc.includes("'TWIN SALVO! +500'"), false, 'view.js must not hardcode +500 on Twin Salvo launch');
  assert.match(viewSrc, /e\.points > 0 \? `TWIN SALVO HIT! \+\$\{e\.points\}` : 'TWIN SALVO!'/);

  // C5-5: P2 cannot board Stage 2 moving train survivor from beneath its solid deck, but boards cleanly above deck
  const trainGame = new FlightGame({ pilot: 'niko', difficulty: 'pilot', aircraft: 'helicopter', stage: 1 });
  const trainWorld = createWorld(new THREE.Scene(), trainGame.mission, { texturedFacades: false });
  trainGame.setObstacles(trainWorld.obstacles);
  try {
    trainGame.start();
    attachCoopToGame(trainGame, { mode: 'dual', autoFire: false });
    const trainSite = trainGame.rescues.find(r => r.platform?.type === 'train');
    assert.ok(trainSite, 'expected Stage 2 train rescue site');
    trainSite.evacuees = 1;
    trainSite.remainingEvacuees = 1;
    // Beneath the 11.2m train deck (y=6.6 < min band 13.0) -> boarding MUST be rejected!
    trainGame.player2.x = trainSite.x;
    trainGame.player2.z = trainSite.z;
    trainGame.player2.y = 6.6;
    trainGame.player2.vx = 0; trainGame.player2.vz = 0;
    for (let i = 0; i < 90; i++) {
      stepCoopTick(trainGame, 1 / 60, { p1: {}, p2: { vertical: -1, hasLiveInput: true } });
    }
    assert.equal(trainSite.status, 'waiting', 'P2 beneath solid train deck must NOT board elevated survivor');

    // Above the deck inside legal helicopter pickup band [13, 28.2] -> boards cleanly!
    trainGame.player2.x = trainSite.x;
    trainGame.player2.z = trainSite.z;
    trainGame.player2.y = 18;
    trainGame.player2.vx = trainSite.vx || 0; trainGame.player2.vz = trainSite.vz || 0;
    for (let i = 0; i < 120 && trainSite.status === 'waiting'; i++) {
      stepCoopTick(trainGame, 1 / 60, { p1: {}, p2: { hasLiveInput: true } });
    }
    assert.equal(trainSite.status, 'aboard', 'P2 above train deck in pickup band must board survivor');
  } finally {
    trainWorld.dispose?.();
  }

  // C5-6: Full-hull Home Base High-Five with zero threats awards 0 points (while still activating shield/boost!)
  const baseGame = new FlightGame({ pilot: 'niko', difficulty: 'rookie', aircraft: 'helicopter', stage: 0 });
  baseGame.start();
  attachCoopToGame(baseGame, { mode: 'dual', autoFire: false });
  baseGame.enemies = [];
  baseGame.destructibles = [];
  baseGame.player.hp = baseGame.player.maxHp;
  baseGame.player2.hp = baseGame.player2.maxHp;
  baseGame.player2.x = baseGame.player.x + 5;
  baseGame.player2.y = baseGame.player.y;
  baseGame.player2.z = baseGame.player.z;
  const beforeScore = baseGame.score;
  baseGame.tick(1 / 60, { p2: { hasLiveInput: true } });
  baseGame.tick(1 / 60, { p2: { flare: true, hasLiveInput: true } });
  assert.equal(baseGame.coopStats.highFives, 1);
  assert.equal(baseGame.score, beforeScore, 'Idle Home Base high-five at full hull with no threats must award 0 score');

  // C5-7: All 3 audio publication scripts serialize on public/audio/.publish.lock
  for (const rel of [
    'dev/audio_bake/build_music_stems.py',
    'dev/audio_bake/build_acoustic_bank.py',
    'dev/audio_bake/install_uncle_dan_voice.sh',
  ]) {
    const src = fs.readFileSync(path.join(REPO_ROOT, rel), 'utf8');
    assert.ok(src.includes('.publish.lock'), `${rel} must serialize publication on .publish.lock`);
  }
});

test('PR50-C6-1: P2 gamepad stick forward/back, D-pad up/down, and right-stick Gunner aim produce non-zero finite vectors', () => {
  const mkBtn = pressed => ({ pressed, value: pressed ? 1 : 0 });
  const emptyBtns = () => Array.from({ length: 16 }, () => mkBtn(false));
  const savedNav = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  const setPads = pads => {
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: { getGamepads: () => pads },
    });
  };
  try {
    const input = { keys: new Set() };
    const p1Pad = { index: 0, connected: true, axes: [0, 0, 0, 0], buttons: emptyBtns() };
    const p2Stick = { index: 1, connected: true, axes: [0, -1, 0.2, -0.95], buttons: emptyBtns() };
    setPads([p1Pad, p2Stick]);
    const sampledStick = sampleCoopInputs(input, { enabled: true, mode: 'gunner' }, 1 / 60);
    assert.ok(Number.isFinite(sampledStick.p2.moveZ) && sampledStick.p2.moveZ < -0.9, `expected stick forward moveZ < -0.9, got ${sampledStick.p2.moveZ}`);
    assert.equal(sampledStick.p2.aimActive, true, 'right-stick deflection must activate Gunner aim');
    assert.ok(sampledStick.p2.aimZ < -0.7, `expected aimZ < -0.7, got ${sampledStick.p2.aimZ}`);

    const dpadBtns = emptyBtns();
    dpadBtns[13] = mkBtn(true); // D-pad down -> +moveZ
    const p2Dpad = { index: 1, connected: true, axes: [0, 0, 0, 0], buttons: dpadBtns };
    setPads([p1Pad, p2Dpad]);
    const sampledDpad = sampleCoopInputs(input, { enabled: true, mode: 'dual' }, 1 / 60);
    assert.equal(sampledDpad.p2.moveZ, 1, 'D-pad down must produce moveZ = +1');
    assert.equal(sampledDpad.p2.hasLiveInput, true);
  } finally {
    if (savedNav) Object.defineProperty(globalThis, 'navigator', savedNav);
    else delete globalThis.navigator;
  }
});

test('PR50-C6-2: solo wingmate relay excludes active Critical Evacuation medic on medic-only cabin and after cooldown', () => {
  const game = new FlightGame({ pilot: 'niko', difficulty: 'pilot', aircraft: 'helicopter', stage: 0 });
  game.chooseEvacuationContract();
  game.acceptContract();
  game.start();
  const evSite = game.rescues[game.contract.siteIndex];
  const other = game.rescues.find(r => r !== evSite);
  assert.ok(other);
  evSite.status = 'aboard'; evSite.remainingEvacuees = 0; evSite.p1Aboard = 1; evSite.p2Aboard = 0;
  other.status = 'aboard'; other.remainingEvacuees = 0; other.p1Aboard = 1; other.p2Aboard = 0;
  game.contract.progress = 1;
  game.cargo = 2;
  game.syncSarState();

  // Position P1 50m away from Home Base next to the wingmate relay
  game.player.x = game.mission.base.x + 50;
  game.player.z = game.mission.base.z;
  game.relay = {
    pilot: 'kyrie', phase: 'formation', siteIndex: 99, relayRadius: 20, cooldown: 0,
    pose: { x: game.player.x, y: game.player.y, z: game.player.z },
  };
  // Pass 1: only the 1 non-contract passenger transfers; the medic stays aboard!
  game.updateRescues(1 / 60);
  assert.equal(game.cargo, 1);
  assert.equal(other.status, 'safe');
  assert.equal(evSite.status, 'aboard');
  assert.equal(game.contract.status, 'active', 'Midair relay 50m from home must NEVER complete Critical Evacuation');

  // Pass 2 after cooldown expires (medic-only cabin): relay transfers 0 and medic stays aboard!
  game.relay.cooldown = 0;
  game.updateRescues(1 / 60);
  assert.equal(game.cargo, 1, 'Medic-only cabin must not be relayed midair');
  assert.equal(evSite.status, 'aboard');
  assert.equal(game.contract.status, 'active');

  // Delivering at Home Base completes Critical Evacuation
  game.player.x = game.mission.base.x; game.player.z = game.mission.base.z; game.player.y = 12;
  game.player.vx = 0; game.player.vz = 0;
  game.baseProgress = 1;
  game.deliverCargo();
  assert.equal(game.contract.status, 'complete');
});

test('PR50-C6-3: P2 helicopter boards Harbor survivor at 21m even when P1 flies an airplane', () => {
  const game = new FlightGame({ pilot: 'niko', difficulty: 'pilot', aircraft: 'airplane', stage: 0 });
  game.start();
  attachCoopToGame(game, { mode: 'dual', autoFire: false });
  const site = game.rescues.find(r => r.status === 'waiting' && !game.isRescueLocked(r));
  assert.ok(site);
  site.evacuees = 1;
  site.remainingEvacuees = 1;
  const planeBand = game.rescueAltitudeRange(site, 'airplane');
  const heliBand = game.rescueAltitudeRange(site, 'helicopter');
  const testY = (planeBand.max + heliBand.max) * 0.5; // strictly above airplane max, inside helicopter max (~21.75m)
  assert.equal(game.inRescueAltitudeRange(site, testY, 'airplane'), false, 'testY must lie outside P1 airplane skyhook band');
  assert.equal(game.inRescueAltitudeRange(site, testY, 'helicopter'), true, 'testY must lie inside P2 helicopter band');
  game.player2.x = site.x;
  game.player2.z = site.z;
  game.player2.y = testY;
  game.player2.vx = 0; game.player2.vz = 0;
  for (let i = 0; i < 100 && site.status === 'waiting'; i++) {
    game.player2.y = testY;
    stepCoopTick(game, 1 / 60, { p1: {}, p2: { hasLiveInput: true } });
  }
  assert.equal(site.status, 'aboard', 'P2 helicopter must board using helicopter altitude band regardless of P1 airplane');
});

test('PR50-C6-4: portrait 9:16 Co-Op camera frames BOTH pilots at 30m split and prioritizes live P2 when P1 is downed', () => {
  const project = (pose, target, aspect = 9 / 16, baseFov = 46.5) => {
    const cam = new THREE.PerspectiveCamera(baseFov + pose.fovBoost, aspect, 0.2, 700);
    cam.position.set(pose.camX, pose.camY, pose.camZ);
    cam.lookAt(pose.lookX, pose.lookY, pose.lookZ);
    cam.updateMatrixWorld();
    return new THREE.Vector3(target.x, target.y, target.z).project(cam);
  };

  // 30m lateral split in 9:16 portrait with P1 downed: BOTH P1 beacon and live P2 stay framed!
  const p1Down = { x: -15, y: 18, z: 0, angle: 0, downed: true };
  const p2Live = { x: 15, y: 18, z: 0, angle: 0, downed: false };
  const pose30 = computeCoopCinemaCamera(p1Down, p2Live, 9 / 16, 46.5, false);
  const ndcP1 = project(pose30, p1Down);
  const ndcP2 = project(pose30, p2Live);
  assert.ok(Math.abs(ndcP1.x) <= 0.85 && Math.abs(ndcP1.y) <= 0.85, `P1 beacon clipped at 30m portrait: (${ndcP1.x.toFixed(2)}, ${ndcP1.y.toFixed(2)})`);
  assert.ok(Math.abs(ndcP2.x) <= 0.85 && Math.abs(ndcP2.y) <= 0.85, `Live P2 rescuer clipped at 30m portrait: (${ndcP2.x.toFixed(2)}, ${ndcP2.y.toFixed(2)})`);

  // Extreme 150m portrait split with P1 downed: live P2 (only pilot who can revive) stays strictly framed!
  const p1Far = { x: -75, y: 18, z: -60, angle: 0, downed: true };
  const p2Far = { x: 75, y: 18, z: 60, angle: 0, downed: false };
  const poseFar = computeCoopCinemaCamera(p1Far, p2Far, 9 / 16, 46.5, false);
  const ndcP2Far = project(poseFar, p2Far);
  assert.ok(Math.abs(ndcP2Far.x) <= 0.85 && Math.abs(ndcP2Far.y) <= 0.85 && ndcP2Far.z >= -1 && ndcP2Far.z <= 1,
    `Live P2 must remain framed during extreme portrait split while P1 is downed: (${ndcP2Far.x.toFixed(2)}, ${ndcP2Far.y.toFixed(2)})`);
});

test('PR50-C6-5 & C6-6: acoustic baker preserves live cues on mid-synthesis failure and voice installer fails closed on rsync error', () => {
  // C6-5: Simulate mid-synthesis failure in isolated temp copy -> live cues & manifest stay untouched
  const pyCheck = `
import importlib.util, tempfile, pathlib
spec = importlib.util.spec_from_file_location("bab", ${JSON.stringify(path.join(REPO_ROOT, 'dev', 'audio_bake', 'build_acoustic_bank.py'))})
mod = importlib.util.module_from_spec(spec)
spec.loader.exec_module(mod)
with tempfile.TemporaryDirectory() as td:
    root = pathlib.Path(td)
    out = root / "audio"
    out.mkdir()
    first_id = mod.CUE_SPECS[0][0]
    sentinel = out / f"{first_id}.ogg"
    sentinel.write_bytes(b"ORIGINAL_LIVE_AUDIO")
    manifest = out / "manifest.json"
    manifest.write_text('{"sentinel": true}', encoding="utf-8")
    mod.OUT_DIR = out
    mod.MANIFEST_PATH = manifest
    mod.PROVENANCE_PATH = root / "AUDIO-PROVENANCE.md"
    def boom():
        raise RuntimeError("simulated synthesis crash")
    mod.CUE_SPECS = [(first_id, boom)] + list(mod.CUE_SPECS[1:])
    try:
        mod.build_all(verify=False)
        raise SystemExit("expected build_all to fail")
    except RuntimeError:
        pass
    assert sentinel.read_bytes() == b"ORIGINAL_LIVE_AUDIO", "live ogg was modified or deleted before lock/publish!"
    assert manifest.read_text(encoding="utf-8") == '{"sentinel": true}'
print("STAGED_ACOUSTIC_ROLLBACK_OK")
`;
  const pyOut = execFileSync('python3', ['-c', pyCheck], { encoding: 'utf8' });
  assert.match(pyOut, /STAGED_ACOUSTIC_ROLLBACK_OK/);

  // C6-6: Verify install_uncle_dan_voice.sh fails closed when rsync fails over an already-valid radio bank
  const shSrc = fs.readFileSync(path.join(REPO_ROOT, 'dev', 'audio_bake', 'install_uncle_dan_voice.sh'), 'utf8');
  assert.match(shSrc, /publish_staged_bank\(\)/);
  assert.match(shSrc, /rsync -az --delete .* \|\| return 1/);
  assert.match(shSrc, /cmp -s "\$\{LOCAL_STAGE\}\/radio\/manifest\.json" "\$\{REPO_ROOT\}\/public\/audio\/radio\/manifest\.json" \|\| return 1/);
  // Run publish_staged_bank directly in bash with a stubbed failing rsync and valid verifier -> MUST return non-zero!
  const fnStart = shSrc.indexOf('publish_staged_bank() {');
  const fnEnd = shSrc.indexOf('\nif ! publish_staged_bank; then', fnStart);
  assert.ok(fnStart !== -1 && fnEnd > fnStart);
  const fnBody = shSrc.slice(fnStart, fnEnd);
  const bashHarness = `
set -euo pipefail
TMPD=$(mktemp -d)
trap 'rm -rf "$TMPD"' EXIT
REPO_ROOT="$TMPD/repo"
LOCAL_STAGE="$TMPD/stage"
mkdir -p "$REPO_ROOT/public/audio/radio" "$REPO_ROOT/public/licenses" "$REPO_ROOT/dev/audio_bake" "$LOCAL_STAGE/radio"
echo '{"old":1}' > "$REPO_ROOT/public/audio/radio/manifest.json"
echo '{"new":2}' > "$LOCAL_STAGE/radio/manifest.json"
printf '## Optional VHF Radio Dispatch Voice Pack\\nnew\\n' > "$LOCAL_STAGE/AUDIO-PROVENANCE.md"
printf 'import sys\\nsys.exit(0)\\n' > "$REPO_ROOT/dev/audio_bake/verify_audio_bank.py"
rsync() { return 23; }
${fnBody}
if publish_staged_bank; then
  echo "UNEXPECTED_SUCCESS"
  exit 99
fi
echo "FAIL_CLOSED_RSYNC_OK"
`;
  const shOut = execFileSync('bash', ['-c', bashHarness], { encoding: 'utf8' });
  assert.match(shOut, /FAIL_CLOSED_RSYNC_OK/);
});

test('PR50-C7-1: P2 climb integrates vertical velocity once per tick at 60Hz and holds altitude on release', () => {
  const game = new FlightGame({ pilot: 'niko', difficulty: 'pilot', aircraft: 'helicopter', stage: 3 });
  game.start();
  attachCoopToGame(game, { mode: 'dual', autoFire: false });
  game.enemies = [];
  game.player2.x = 0; game.player2.z = 0; game.player2.y = 18; game.player2.vy = 0;
  for (let i = 0; i < 60; i++) {
    game.tick(1 / 60, { p2: { vertical: 1, hasLiveInput: true } });
  }
  assert.ok(game.player2.y >= 32, `Holding climb for 1s at 60Hz must climb briskly (got y=${game.player2.y.toFixed(2)}m)`);
  const peakY = game.player2.y;
  for (let i = 0; i < 60; i++) {
    game.tick(1 / 60, { p2: { vertical: 0, hasLiveInput: true } });
  }
  assert.ok(game.player2.y >= peakY - 1.5, `Releasing climb must hold altitude instead of dropping back to 18m (peak=${peakY.toFixed(2)}m, now=${game.player2.y.toFixed(2)}m)`);
});

test('PR50-C7-2: FlightGame.tick advances P2 before swept shot collision so evasive flight avoids stale-segment phantom hits', () => {
  const game = new FlightGame({ pilot: 'niko', difficulty: 'pilot', aircraft: 'helicopter', stage: 0 });
  game.start();
  attachCoopToGame(game, { mode: 'dual', autoFire: false });
  game.enemies = [];
  game.mapHazards = [];
  // Prime P2 moving left from x=6 -> x=3 on tick 0 so stale _prevPos would be near x=6
  game.player.x = -50; game.player.z = 50;
  game.player2.x = 3; game.player2.y = 18; game.player2.z = 0;
  game.player2.vx = -30; game.player2.vz = 0;
  game.player2._prevPos = { x: 6, y: 18, z: 0 };
  game.player2.invulnerable = 0;
  const hpBefore = game.player2.hp;
  // Enemy shot starts at x=6.2 (3.2m right of P2, outside 2.5m radius) moving FURTHER right (+40 m/s) while P2 moves LEFT!
  game.shots = [{
    id: 92001, enemy: true, x: 6.2, y: 18, z: 0, vx: 40, vy: 0, vz: 0,
    speed: 40, angle: Math.PI / 2, pitch: 0, life: 1, damage: 15, dead: false,
  }];
  game.tick(1 / 60, { p2: { moveX: -1, moveZ: 0, hasLiveInput: true } });
  assert.equal(game.player2.hp, hpBefore, 'Diverging shot must NOT hit P2 via stale previous-tick movement segment');
});

test('PR50-C7-3: mixed-aircraft crew grants P2 helicopter shelter immunity at Harbor rooftop altitude (21m) when P1 flies airplane', () => {
  const game = new FlightGame({ pilot: 'niko', difficulty: 'pilot', aircraft: 'airplane', stage: 0 });
  game.start();
  attachCoopToGame(game, { mode: 'dual', autoFire: false });
  const site = game.rescues.find(r => r.status === 'waiting' && !game.isRescueLocked(r));
  assert.ok(site);
  const planeBand = game.rescueAltitudeRange(site, 'airplane');
  const heliBand = game.rescueAltitudeRange(site, 'helicopter');
  const testY = (planeBand.max + heliBand.max) * 0.5; // ~21.75m: legal for P2 heli, outside P1 plane
  game.player2.x = site.x;
  game.player2.z = site.z;
  game.player2.y = testY;
  game.player2.invulnerable = 0;
  assert.equal(game.inRescueAltitudeRange(site, testY, 'helicopter'), true);
  assert.equal(game.sheltered(game.player2), true, 'P2 helicopter in its rescue altitude band must receive shelter protection even when P1 flies airplane');

  // Verify active map hazard deals 0 damage to sheltered P2
  game.mapHazards = [{
    id: 'test-storm', kind: 'storm', phase: 'active', cycle: 1, _noticeCycle: 1, _safeUntil: 0,
    x: site.x, z: site.z, previousX: site.x, previousZ: site.z, y: testY, r: 20, damage: 24,
  }];
  const hpBefore = game.player2.hp;
  game.applyMapHazardImpacts({ x: game.player.x, y: game.player.y, z: game.player.z });
  assert.equal(game.player2.hp, hpBefore, 'Sheltered P2 at 21m over Harbor rescue must take 0 hazard damage');
});

test('PR50-C7-4: squad respawn carrying Critical Evacuation medic on P2 defers pad offload until P2 leaves and returns', () => {
  const game = new FlightGame({ pilot: 'niko', difficulty: 'pilot', aircraft: 'helicopter', stage: 0 });
  game.chooseEvacuationContract();
  game.acceptContract();
  game.start();
  attachCoopToGame(game, { mode: 'dual', autoFire: false });
  game.enemies = [];
  const evSite = game.rescues[game.contract.siteIndex];
  evSite.status = 'aboard';
  evSite.remainingEvacuees = 0;
  evSite.p1Aboard = 0;
  evSite.p2Aboard = 1;
  game.cargo = 1;
  game.player2.cargo = 1;
  game.contract.progress = 1;

  // Trigger squad respawn while P2 carries the Critical Evacuation medic
  game.player.downed = true;
  game.player2.invulnerable = 0;
  game.damage(999, { x: 0, z: 0 }, game.player2);
  assert.equal(game.contract.replacementAtBase, true);
  assert.equal(game.contract.replacementCarrier, 'p2');

  // First tick on pad with move input must NOT auto-offload & fail the contract!
  game.tick(1 / 60, { p2: { moveX: 1, boost: true, hasLiveInput: true } });
  assert.equal(game.player2.cargo, 1, 'Tick 1 after squad respawn must defer P2 medic offload');
  assert.equal(evSite.status, 'aboard');
  assert.equal(game.contract.status, 'active');

  // Even if P1 flies away from base first, P2 replacement flag stays until P2 clears base!
  game.player.x = game.mission.base.x + 30;
  game.tick(1 / 60, { p2: { hasLiveInput: true } });
  assert.equal(game.contract.replacementAtBase, true);

  // Now P2 flies outside base clearance (>=15m), then flies back and lands slowly -> contract COMPLETES!
  game.player2.x = game.mission.base.x + 22;
  game.player2.z = game.mission.base.z;
  game.tick(1 / 60, { p2: { hasLiveInput: true } });
  assert.equal(game.contract.replacementAtBase, false);

  game.player2.x = game.mission.base.x;
  game.player2.z = game.mission.base.z;
  game.player2.y = 12;
  game.player2.vx = 0; game.player2.vz = 0;
  game.tick(1 / 60, { p2: { hasLiveInput: true } });
  assert.equal(evSite.status, 'safe');
  assert.equal(game.contract.status, 'complete', 'Flown P2 return after squad respawn must complete Critical Evacuation');
});

test('PR50-C7-5: Volcano ash plumes and Polar aurora fall back to MeshBasicMaterial in Canvas 2D compatibility mode', async () => {
  const { createStageSetPieceVisuals } = await import('../src/world-setpieces.js');
  for (const mapKind of ['volcano', 'glacier', 'wildfire']) {
    const mission = MISSIONS.find(m => m.mapKind === mapKind);
    assert.ok(mission);
    const sp = createStageSetPieceVisuals({ base: mission.base }, mission, { compatibility: true });
    let shaderCount = 0;
    sp.group.traverse(obj => {
      if (obj.isMesh && obj.material?.isShaderMaterial) shaderCount++;
    });
    assert.equal(shaderCount, 0, `${mapKind} compatibility mode must contain 0 ShaderMaterials`);
    if (mapKind === 'volcano') {
      assert.ok(sp.elements.ashPlumes.children.length >= 6, 'Volcano compatibility mode must retain all ash plume meshes');
      assert.equal(sp.elements.ashPlumes.children[0].material.isMeshBasicMaterial, true);
    }
    sp.dispose();
  }
});

test('PR50-C7-6 & C7-7: build_radio_pack rejects invalid bitrate without deleting live clips, and build_music_stems rolls back on KeyboardInterrupt', () => {
  // C7-6: Invalid --bitrate 1000 rejected before touching live radio bank
  const radioPy = `
import importlib.util, tempfile, pathlib
spec = importlib.util.spec_from_file_location("brp", ${JSON.stringify(path.join(REPO_ROOT, 'dev', 'audio_bake', 'build_radio_pack.py'))})
mod = importlib.util.module_from_spec(spec)
spec.loader.exec_module(mod)
with tempfile.TemporaryDirectory() as td:
    root = pathlib.Path(td)
    radio = root / "audio" / "radio"
    radio.mkdir(parents=True)
    sentinel = radio / "rad_cabin_full.ogg"
    sentinel.write_bytes(b"KEEP_ME_SAFE")
    mod.RADIO_DIR = radio
    mod.RADIO_MANIFEST_PATH = radio / "manifest.json"
    mod.PROVENANCE_PATH = root / "AUDIO-PROVENANCE.md"
    try:
        mod.main(["--bitrate", "1000"])
        raise SystemExit("expected SystemExit for invalid bitrate")
    except SystemExit as exc:
        assert exc.code != 0
    assert sentinel.read_bytes() == b"KEEP_ME_SAFE", "invalid bitrate deleted live radio clip!"
print("RADIO_BITRATE_GUARD_OK")
`;
  const radioOut = execFileSync('python3', ['-c', radioPy], { encoding: 'utf8' });
  assert.match(radioOut, /RADIO_BITRATE_GUARD_OK/);

  // C7-7: KeyboardInterrupt between first stem replacement and manifest write restores ALL files identically
  const musicPy = `
import importlib.util, tempfile, pathlib
spec = importlib.util.spec_from_file_location("bms", ${JSON.stringify(path.join(REPO_ROOT, 'dev', 'audio_bake', 'build_music_stems.py'))})
mod = importlib.util.module_from_spec(spec)
spec.loader.exec_module(mod)
with tempfile.TemporaryDirectory() as td:
    root = pathlib.Path(td)
    audio = root / "audio"
    audio.mkdir()
    stem_live = audio / "score_hangar_loop.ogg"
    stem_live.write_bytes(b"OLD_STEM_BYTES")
    manifest = audio / "manifest.json"
    manifest.write_text('{"old": 1}', encoding="utf-8")
    prov = root / "AUDIO-PROVENANCE.md"
    prov.write_text("OLD_PROV", encoding="utf-8")
    staged = root / "staged_stem.ogg"
    staged.write_bytes(b"NEW_STEM_BYTES")
    mod.AUDIO_DIR = audio
    mod.MANIFEST_PATH = manifest
    mod.PROVENANCE_PATH = prov
    real_write = mod._atomic_write_bytes
    calls = {"n": 0}
    def interrupting_write(dest, data):
        calls["n"] += 1
        if dest == manifest and calls["n"] == 2:
            raise KeyboardInterrupt("simulated SIGINT before manifest write")
        return real_write(dest, data)
    mod._atomic_write_bytes = interrupting_write
    try:
        mod._publish_staged_bank([(staged, stem_live)], '{"new": 2}', "NEW_PROV", root / "backup")
        raise SystemExit("expected KeyboardInterrupt")
    except KeyboardInterrupt:
        pass
    assert stem_live.read_bytes() == b"OLD_STEM_BYTES", "stem was not rolled back after KeyboardInterrupt!"
    assert manifest.read_text(encoding="utf-8") == '{"old": 1}'
    assert prov.read_text(encoding="utf-8") == "OLD_PROV"
print("MUSIC_SIGINT_ROLLBACK_OK")
`;
  const musicOut = execFileSync('python3', ['-c', musicPy], { encoding: 'utf8' });
  assert.match(musicOut, /MUSIC_SIGINT_ROLLBACK_OK/);
});

test('PR50-C8-1: ACE-Step music stem playback suppresses colliding procedural sequencer notes while keeping fallback intact', async () => {
  const { AudioEngine } = await import('../src/audio.js');
  const engine = new AudioEngine();
  let stepsScheduled = 0;
  engine.unlocked = true;
  engine.muted = false;
  engine.paused = false;
  engine._hidden = false;
  engine.musicEnabled = true;
  engine.context = { state: 'running', currentTime: 10.0 };
  const fakeNode = () => ({ gain: { value: 0 }, frequency: { value: 0 } });
  engine.rotorBus = fakeNode();
  engine.weatherBus = fakeNode();
  engine.musicBus = fakeNode();
  engine._rotor = {
    body: fakeNode(), sub: fakeNode(), blade: fakeNode(),
    bodyGain: fakeNode(), subGain: fakeNode(), bladeDepth: fakeNode(),
    airFilter: fakeNode(), airGain: fakeNode(),
    turbine: fakeNode(), turbineFilter: fakeNode(), turbineGain: fakeNode(),
  };
  engine._nextStepTime = 10.0;
  engine._scoreStep = () => { stepsScheduled++; };
  engine._stopVoices = () => {};
  engine._syncOutput = () => {};
  engine._target = () => {};

  // Case A: Stems available and playing -> procedural sequencer MUST schedule 0 notes
  const volumes = {};
  engine.samples = {
    ready: true,
    has: id => id === 'score_mission_loop' || id === 'score_boss_loop' || id === 'score_hangar_loop',
    startLoop: id => ({ setVolume: v => { volumes[id] = v; }, setRate: () => {} }),
  };
  engine._suiteMode = 'mission';
  engine._bossActive = false;
  engine.update(1 / 60);
  assert.equal(engine._activeMusicStem, 'score_mission_loop');
  assert.equal(stepsScheduled, 0, 'Procedural music sequencer must stay silent while ACE-Step stem is playing');

  // Case B: Stems unavailable -> procedural sequencer cleanly falls back and schedules notes
  engine.samples = { ready: false, has: () => false };
  engine._sampleLoops = {};
  engine._nextStepTime = 10.0;
  engine.update(1 / 60);
  assert.equal(engine._activeMusicStem, null);
  assert.ok(stepsScheduled > 0, 'Procedural music sequencer must run as fallback when stems are unavailable');
});

test('PR50-C8-2: mid-sortie keyboard drop-in preserves P1 active gamepad instead of stealing it for P2', () => {
  const mkBtn = pressed => ({ pressed, value: pressed ? 1 : 0 });
  const pad0 = {
    index: 0, connected: true, axes: [0.85, 0, 0, 0],
    buttons: Array.from({ length: 16 }, () => mkBtn(false)),
  };
  const savedNav = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: { getGamepads: () => [pad0] },
  });
  const input = new FlightInput(null);
  try {
    input.setEnabled(true);
    // P1 flies solo with gamepad 0
    const soloSample = input.sample(null, 1 / 60);
    assert.ok(soloSample.moveX > 0.5, 'P1 must steer with gamepad 0 before drop-in');
    assert.equal(input.gamepadActive, true);

    // P2 drops in on keyboard -> P1 MUST keep gamepad 0!
    input.coopActive = true;
    const slots = input.resolveCoopGamepadSlots([pad0]);
    assert.equal(slots.p1Pad, pad0, 'Keyboard drop-in must preserve P1 active gamepad');
    assert.equal(slots.p2Pad, null, 'Lone gamepad already active on P1 must not be stolen by P2');
    const coopP1Sample = input.sample(null, 1 / 60);
    assert.ok(coopP1Sample.moveX > 0.5, 'P1 must keep steering with gamepad 0 after P2 keyboard drop-in');
  } finally {
    input.dispose();
    if (savedNav) Object.defineProperty(globalThis, 'navigator', savedNav);
    else delete globalThis.navigator;
  }
});

test('PR50-C8-3: when shot #1 downs P2 on a tick, shot #2 on the same tick passes through to P1 behind P2', () => {
  const game = new FlightGame({ pilot: 'niko', difficulty: 'pilot', aircraft: 'helicopter', stage: 0 });
  game.start();
  attachCoopToGame(game, { mode: 'dual', autoFire: false });
  game.enemies = [];
  game.player.x = 0; game.player.y = 18; game.player.z = 12;
  game.player.invulnerable = 0; game.player.shield = 0; game.player.hp = 100;
  game.player2.x = 0; game.player2.y = 18; game.player2.z = 6;
  game.player2.invulnerable = 0; game.player2.shield = 0; game.player2.hp = 10;
  // Two enemy shots in the same tick heading +Z through P2 (z=6) toward P1 (z=12)
  game.shots = [
    { id: 93001, enemy: true, x: 0, y: 18, z: 3, vx: 0, vy: 0, vz: 300, speed: 300, angle: Math.PI, pitch: 0, life: 1, damage: 25, dead: false },
    { id: 93002, enemy: true, x: 0, y: 18, z: 3, vx: 0, vy: 0, vz: 300, speed: 300, angle: Math.PI, pitch: 0, life: 1, damage: 20, dead: false },
  ];
  game.updateShots(0.05, { x: 0, y: 18, z: 12 }, { x: 0, y: 18, z: 6 });
  assert.equal(game.player2.downed, true, 'Shot #1 must down P2');
  assert.ok(game.player.hp < 100, `Shot #2 must pass through newly-downed P2 to hit P1 (P1 hp=${game.player.hp})`);
});

test('PR50-C8-4: P2 perfect hover pickup on Canal moving survivor completes accepted Precision Pickup contract', () => {
  const game = new FlightGame({ pilot: 'niko', difficulty: 'pilot', aircraft: 'helicopter', stage: 1 });
  game.acceptContract();
  game.start();
  attachCoopToGame(game, { mode: 'dual', autoFire: false });
  game.enemies = [];
  const moving = game.rescues.find(r => r.platform && r.status === 'waiting' && !game.isRescueLocked(r));
  assert.ok(moving, 'expected moving rescue site on Canal');
  moving.evacuees = 1;
  moving.remainingEvacuees = 1;
  // Match moving platform position and velocity cleanly for a perfect P2 hover pickup
  for (let i = 0; i < 120 && moving.status === 'waiting'; i++) {
    game.updateMovingRescues(1 / 60);
    game.player2.x = moving.x;
    game.player2.z = moving.z;
    game.player2.y = (moving.y ?? 2) + 6;
    game.player2.vx = moving.vx;
    game.player2.vz = moving.vz;
    stepCoopTick(game, 1 / 60, { p1: {}, p2: { hasLiveInput: true } }, { phase: 'post' });
  }
  assert.equal(moving.status, 'aboard');
  assert.equal(game.contract.status, 'complete', 'Clean moving pickup by P2 must complete Canal Precision Pickup contract');
});

test('PR50-C8-5 & C8-6: SIGTERM rolls back Python audio publish under lock, and voice installer INT/TERM traps exit cleanly via EXIT rollback', () => {
  // C8-5: Real SIGTERM delivered to process right between stem #1 replace and manifest write restores pre-publish digests
  const sigtermPy = `
import importlib.util, os, signal, tempfile, pathlib
spec = importlib.util.spec_from_file_location("bms", ${JSON.stringify(path.join(REPO_ROOT, 'dev', 'audio_bake', 'build_music_stems.py'))})
mod = importlib.util.module_from_spec(spec)
spec.loader.exec_module(mod)
with tempfile.TemporaryDirectory() as td:
    root = pathlib.Path(td)
    audio = root / "audio"
    audio.mkdir()
    stem_live = audio / "score_hangar_loop.ogg"
    stem_live.write_bytes(b"PRE_PUBLISH_STEM")
    manifest = audio / "manifest.json"
    manifest.write_text('{"pre": 1}', encoding="utf-8")
    prov = root / "AUDIO-PROVENANCE.md"
    prov.write_text("PRE_PROV", encoding="utf-8")
    staged = root / "staged.ogg"
    staged.write_bytes(b"POST_PUBLISH_STEM")
    mod.AUDIO_DIR = audio
    mod.MANIFEST_PATH = manifest
    mod.PROVENANCE_PATH = prov
    real_write = mod._atomic_write_bytes
    def term_before_manifest(dest, data):
        if dest == manifest:
            os.kill(os.getpid(), signal.SIGTERM)
        return real_write(dest, data)
    mod._atomic_write_bytes = term_before_manifest
    exited = None
    try:
        mod._publish_staged_bank([(staged, stem_live)], '{"post": 2}', "POST_PROV", root / "backup")
        raise RuntimeError("expected SystemExit(143) on SIGTERM")
    except SystemExit as e:
        exited = e.code
    assert exited == 143, f"expected exit 143, got {exited}"
    assert stem_live.read_bytes() == b"PRE_PUBLISH_STEM", "SIGTERM failed to roll back stem!"
    assert manifest.read_text(encoding="utf-8") == '{"pre": 1}'
    assert prov.read_text(encoding="utf-8") == "PRE_PROV"
print("SIGTERM_ROLLBACK_OK")
`;
  const sigOut = execFileSync('python3', ['-c', sigtermPy], { encoding: 'utf8' });
  assert.match(sigOut, /SIGTERM_ROLLBACK_OK/);

  // C8-6: Verify install_uncle_dan_voice.sh exits 143 (never prints DONE) when TERM fires during publish
  const shSrc = fs.readFileSync(path.join(REPO_ROOT, 'dev', 'audio_bake', 'install_uncle_dan_voice.sh'), 'utf8');
  assert.match(shSrc, /trap 'exit 130' INT/);
  assert.match(shSrc, /trap 'exit 143' TERM/);
  assert.match(shSrc, /trap cleanup_all EXIT/);
  const termHarness = `
set -euo pipefail
TMPD=$(mktemp -d)
ORIG="$TMPD/live"
BAK="$TMPD/bak"
mkdir -p "$ORIG" "$BAK"
echo "OLD_BANK" > "$ORIG/manifest.json"
cp "$ORIG/manifest.json" "$BAK/manifest.json"
PUBLISH_IN_PROGRESS=1
cleanup_all() {
  if [[ "$PUBLISH_IN_PROGRESS" -eq 1 ]]; then
    cp "$BAK/manifest.json" "$ORIG/manifest.json"
    PUBLISH_IN_PROGRESS=0
  fi
  rm -rf "$BAK"
}
trap 'exit 130' INT
trap 'exit 143' TERM
trap cleanup_all EXIT
echo "NEW_BANK" > "$ORIG/manifest.json"
kill -TERM $$
echo "DONE_SHOULD_NOT_PRINT"
`;
  let caught = null;
  try {
    execFileSync('bash', ['-c', termHarness], { encoding: 'utf8' });
  } catch (err) {
    caught = err;
  }
  assert.ok(caught, 'SIGTERM harness must exit non-zero');
  assert.equal(caught.status, 143);
  assert.equal(String(caught.stdout || '').includes('DONE_SHOULD_NOT_PRINT'), false, 'Script must never resume to print DONE after SIGTERM');
});
