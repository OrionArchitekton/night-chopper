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
  assert.match(script, /trap cleanup_all EXIT INT TERM/);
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
