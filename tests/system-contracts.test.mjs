import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { MISSIONS } from '../src/config.js';
import { FlightGame } from '../src/game.js';
import { FlightInput } from '../src/input.js';
import { AudioEngine } from '../src/audio.js';
import { AdaptiveQuality } from '../src/adaptive-quality.js';
import { getRenderQuality } from '../src/render-quality.js';
import { getMissionDefinition } from '../src/missions/registry.js';

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const STUDIO_DOCS_DIR = path.join(ROOT_DIR, 'docs', 'studio-transformation');
const LONG_DASH_RE = /[\u2013\u2014\u2015]/;

test('Section 12 Mission State Contract: 10 stages preserve 75 total campaign survivors and valid extraction metadata', () => {
  assert.equal(MISSIONS.length, 10);
  let totalEvacuees = 0;
  for (let stage = 0; stage < MISSIONS.length; stage += 1) {
    const def = getMissionDefinition(stage);
    assert.ok(def, `stage ${stage} definition exists`);
    const game = new FlightGame({
      stage,
      aircraft: 'helicopter',
      difficulty: 'pilot',
      missionOverhaul: true,
      urgentRescues: true,
      hotExtraction: true,
    });
    assert.equal(game.stage, stage);
    assert.equal(game.missionOverhaul, true);
    assert.ok(game.totalRescues >= 3, `stage ${stage} has rescues`);
    assert.ok(game.extractionZones?.home, `stage ${stage} defines home extraction zone`);
    totalEvacuees += game.totalRescues;
  }
  assert.equal(totalEvacuees, 75);
});

test('Section 12 Gameplay Event Contract: emit and drainEvents produce typed event envelopes idempotently', () => {
  const game = new FlightGame({
    stage: 0,
    aircraft: 'helicopter',
    difficulty: 'rookie',
    missionOverhaul: true,
  });
  game.start();
  const initialEvents = game.drainEvents();
  assert.ok(initialEvents.some((ev) => ev.type === 'start'));
  assert.deepEqual(game.drainEvents(), [], 'drainEvents clears queue after consumption');

  game.tick(1 / 60, {
    moveX: 0,
    moveZ: 0,
    vertical: 0,
    firing: true,
    fromInputController: true,
  });
  const stepEvents = game.drainEvents();
  const fireEvent = stepEvents.find((ev) => ev.type === 'fire');
  assert.ok(fireEvent, 'firing control emits canonical fire event');
  assert.equal(typeof fireEvent.type, 'string');
});

test('Section 12 Input Action Contract: FlightInput.sample returns normalized FlightControls schema', () => {
  const listeners = new Map();
  const mockCanvas = {
    addEventListener(type, fn) {
      listeners.set(type, fn);
    },
    removeEventListener(type) {
      listeners.delete(type);
    },
  };
  const input = new FlightInput(mockCanvas, {});
  input.setEnabled(true);
  const packet = input.sample({ x: 10, y: 18, z: -12, id: 1 }, 1 / 60);

  const requiredKeys = [
    'moveX',
    'moveZ',
    'vertical',
    'altitude',
    'wheelTrimDelta',
    'wheelTrimOffset',
    'firing',
    'rocket',
    'rocketHold',
    'shield',
    'flare',
    'suppress',
    'wingmateCmd',
    'wingmateDoctrine',
    'radioChoice',
    'boost',
    'fromInputController',
  ];
  for (const key of requiredKeys) {
    assert.ok(Object.hasOwn(packet, key), `FlightControls includes ${key}`);
  }
  assert.equal(packet.fromInputController, true);
  input.dispose();
  assert.equal(input.disposed, true);
});

test('Section 12 Audio & Lifecycle Contract: AudioEngine creates zero pre-gesture AudioContext and clamps 4 bus volumes', () => {
  const audio = new AudioEngine();
  assert.equal(audio.context, null);
  assert.equal(audio.unlocked, false);

  const clamped = audio.setBusVolumes({
    master: 1.5,
    music: -0.25,
    sfx: 0.75,
    ambience: 0.4,
  });
  assert.deepEqual(clamped, {
    master: 1,
    music: 0,
    sfx: 0.75,
    ambience: 0.4,
  });

  audio.dispose();
  audio.dispose();
  assert.equal(audio._disposed, true);
});

test('Section 12 Quality-Tier Contract: AdaptiveQuality honors explicit player preference and render-quality exposes required budget keys', () => {
  const highLocked = new AdaptiveQuality('high', { touch: true, compatibility: false });
  assert.equal(highLocked.level, 'high');
  assert.equal(highLocked.observe(45, true, 30), null, 'explicit high preference never auto-downgrades');

  for (const tier of ['high', 'medium', 'reduced', 'low']) {
    const budget = getRenderQuality(tier);
    for (const key of ['pixelRatio', 'shadows', 'shadowMapSize', 'samples', 'particleLimit', 'waterReflectionHz', 'multiLights']) {
      assert.ok(Object.hasOwn(budget, key), `tier ${tier} exposes ${key}`);
    }
  }
});

test('Wave 0 Control-Plane Contract: architecture documents cover all 124 canonical IDs with zero Unicode long dashes', () => {
  const requiredDocs = [
    'SYSTEM-CONTRACTS.md',
    'DEPENDENCY-GRAPH.md',
    'SWARM-OWNERSHIP.md',
    'MASTER-IMPLEMENTATION-PLAN.md',
    'DECISION-LOG.md',
  ];
  for (const docName of requiredDocs) {
    const fullPath = path.join(STUDIO_DOCS_DIR, docName);
    assert.ok(fs.existsSync(fullPath), `${docName} exists`);
    const content = fs.readFileSync(fullPath, 'utf8');
    assert.equal(LONG_DASH_RE.test(content), false, `${docName} contains zero Unicode long dashes`);
  }

  const expectedIds = [
    ...Array.from({ length: 26 }, (_, i) => `GAME-${String(i + 1).padStart(2, '0')}`),
    ...Array.from({ length: 42 }, (_, i) => `GFX-${String(i + 1).padStart(3, '0')}`),
    ...Array.from({ length: 30 }, (_, i) => `SND-${String(i + 1).padStart(3, '0')}`),
    ...Array.from({ length: 26 }, (_, i) => `PERF-${String(i + 1).padStart(3, '0')}`),
  ];
  assert.equal(expectedIds.length, 124);

  const depGraph = fs.readFileSync(path.join(STUDIO_DOCS_DIR, 'DEPENDENCY-GRAPH.md'), 'utf8');
  const masterPlan = fs.readFileSync(path.join(STUDIO_DOCS_DIR, 'MASTER-IMPLEMENTATION-PLAN.md'), 'utf8');
  for (const id of expectedIds) {
    assert.ok(depGraph.includes(id), `DEPENDENCY-GRAPH.md maps ${id}`);
    assert.ok(masterPlan.includes(id), `MASTER-IMPLEMENTATION-PLAN.md schedules ${id}`);
  }
});

test('Wave 1->2 Integration Seams: SortieDirector priorityLabel maps 1-to-1 into HudNotificationQueue and main.js wires dispatchGameAudioEvent', async () => {
  const { createHudNotificationQueue, NOTIFICATION_PRIORITY } = await import('../src/hud-notifications.js');
  const { AUDIO_EVENT_CONTRACT, dispatchGameAudioEvent } = await import('../src/audio.js');

  const game = new FlightGame({ stage: 3, aircraft: 'helicopter', difficulty: 'pilot', missionOverhaul: true });
  game.start();
  game.drainEvents();

  game.emit('bossIncoming', { bossName: game.bossName, text: 'CRITICAL BOSS INBOUND' });
  game.emit('pickupDrop', { text: 'BLUEJAY: Supply drop near shelter!' });
  game.emit('farpCaptured', { text: 'FORWARD FARP CAPTURED' });

  const drained = game.drainEvents();
  const q = createHudNotificationQueue();
  for (const ev of drained) {
    if (ev.text) {
      q.push({
        text: ev.text,
        duration: Math.max(3000, ev.minDwellMs || 0),
        category: ev.type,
        tier: ev.priorityLabel,
        key: `${ev.channel}:${ev.type}`,
        now: 1000,
      });
    }
  }
  assert.equal(q.active?.priority, NOTIFICATION_PRIORITY.CRITICAL, 'P0_CRITICAL maps to CRITICAL (4)');
  assert.equal(q.active?.category, 'bossIncoming', 'P0 alert is not overwritten by P2/P3 chatter');
  assert.equal(q.queue.length, 1, 'P2 tactical alert queued while P3 chatter dropped');
  assert.equal(q.queue[0].priority, NOTIFICATION_PRIORITY.TACTICAL);

  assert.ok(Object.hasOwn(AUDIO_EVENT_CONTRACT, 'canyonSamFired'), 'canyonSamFired mapped in AUDIO_EVENT_CONTRACT');
  assert.ok(Object.hasOwn(AUDIO_EVENT_CONTRACT, 'blackoutRing'), 'blackoutRing mapped in AUDIO_EVENT_CONTRACT');

  const played = [];
  const mockAudio = { play(name, opts) { played.push({ name, opts }); return true; } };
  dispatchGameAudioEvent(mockAudio, { type: 'canyonSamFired', x: 10, y: 20, z: -15 }, { game });
  assert.equal(played[0]?.name, 'samLaunch');

  const mainSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'main.js'), 'utf8');
  assert.match(mainSrc, /\bdispatchGameAudioEvent\b/, 'main.js wires dispatchGameAudioEvent');
  assert.match(mainSrc, /\bsetMissionAudioProfile\b/, 'main.js wires setMissionAudioProfile');
  assert.match(mainSrc, /\btriggerStartupSpool\b/, 'main.js wires triggerStartupSpool');
  assert.match(mainSrc, /\bhpRatio\b/, 'main.js passes hpRatio into setRotor');
});

test('PERF-023 and Wave 5 View Seams: src/view.js stays < 1200 LOC and mounts rescue, set-piece, sling, floodCrest, and forwardVessel hooks cleanly', async () => {
  const viewPath = path.join(ROOT_DIR, 'src', 'view.js');
  const viewLines = fs.readFileSync(viewPath, 'utf8').split('\n').length - 1;
  assert.ok(viewLines < 1200, `expected src/view.js < 1200 lines (PERF-023), got ${viewLines}`);

  const { loadViewWorld, clearViewMissionModels, syncViewSlingAndSetPieces } = await import('../src/view-entities.js');
  const { createMissionSkyMaterial } = await import('../src/mission-sky.js');
  const { MISSIONS } = await import('../src/config.js');
  const THREE = await import('three');

  const makeStubEl = () => ({
    innerHTML: '',
    className: '',
    textContent: '',
    hidden: false,
    style: {},
    dataset: {},
    classList: { add() {}, remove() {}, toggle() {} },
    setAttribute() {},
    remove() {},
    append() {},
    appendChild() {},
    querySelector: () => makeStubEl(),
    querySelectorAll: () => [],
  });
  const prevDoc = globalThis.document;
  if (!globalThis.document) {
    globalThis.document = {
      ...makeStubEl(),
      body: makeStubEl(),
      createElement: () => makeStubEl(),
      getElementById: () => makeStubEl(),
    };
  }
  const fakeLabelLayer = makeStubEl();
  try {
    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2('#102030', 0.002);
    scene.background = new THREE.Color('#102030');
    const mockView = {
      compatibility: true,
      isSoftwareGl: true,
      qualityTier: 'low',
      qualityLevel: 'low',
      menu: false,
      disposed: false,
      settings: { quality: 'low', reduceMotion: true },
      renderer: { toneMappingExposure: 1, shadowMap: { enabled: false } },
      scene,
      dynamic: new THREE.Group(),
      camera: new THREE.PerspectiveCamera(45, 1.6, 1, 500),
      sun: new THREE.DirectionalLight(0xffffff, 1),
      fill: new THREE.DirectionalLight(0xffffff, 0.5),
      hemisphere: new THREE.HemisphereLight(0xffffff, 0x222222, 1),
      skyMaterial: createMissionSkyMaterial(),
      moon: { position: new THREE.Vector3(), material: { color: new THREE.Color() } },
      stars: { material: { opacity: 0 } },
      _sunOffset: new THREE.Vector3(20, 40, 20),
      labelLayer: fakeLabelLayer,
      enemyModels: new Map(),
      pickupModels: new Map(),
      mapHazardModels: new Map(),
      bombModels: new Map(),
      destructibleModels: new Map(),
      sensorBeaconModels: new Map(),
      supplyCrateModels: new Map(),
      rescueModels: [],
      initBackdropAsset() {},
      updateWaterReflection() {},
      clearMissionModels() { clearViewMissionModels(this); },
    };
    mockView.scene.add(mockView.dynamic);

    // Stage 6 (Rainfall Basin) exercises set-pieces, rescue visuals, floodCrest, and sling pod
    loadViewWorld(mockView, MISSIONS[6]);
    await mockView._stageExtrasReady;
    assert.ok(mockView.setPieceVisuals?.group?.isGroup, 'mounts Stage 7 setPieceVisuals group');
    assert.ok(mockView.rescueVisuals?.group?.isGroup, 'mounts Stage 7 rescueVisuals group');

    mockView.helicopter = new THREE.Group();
    mockView.dynamic.add(mockView.helicopter);
    mockView.game = {
      aircraft: 'helicopter',
      player: { x: -10, y: 18, z: 12, vx: 0, vy: 0, vz: 0 },
      rescues: MISSIONS[6].sites.map((s, i) => ({ ...s, index: i, status: 'waiting', survivorCount: 2, survivorsRemaining: 2 })),
      slingMission: { active: true, carrying: true, delivered: false, kind: 'pump', pickup: { x: 0, y: 2, z: 0 }, dropoff: { x: 10, y: 2, z: 10 } },
      lateMissionSlice: { floodCrestY: 8.5, submergedSiteIndices: [0] },
    };
    syncViewSlingAndSetPieces(mockView, mockView.game, mockView.game.slingMission, 1 / 60, 4.0);
    assert.ok(mockView.carriedSlingPod?.visible, 'mounts single authoritative carriedSlingPod when carrying');
    assert.equal(mockView.setPieceVisuals.state.floodCrestY, 8.5, 'propagates floodCrestY to setPieceVisuals');

    clearViewMissionModels(mockView);
    mockView.carriedSlingPod?.userData?.dispose?.();
    mockView.skyMaterial.dispose();
    mockView.world?.dispose?.();
    assert.equal(mockView.setPieceVisuals, null, 'disposes setPieceVisuals cleanly');
    assert.equal(mockView.rescueVisuals, null, 'disposes rescueVisuals cleanly');
  } finally {
    if (prevDoc === undefined) delete globalThis.document;
    else globalThis.document = prevDoc;
  }
});

test('PERF-NEG-DT regression: launch-frame negative rawFrameMs (now < lastFrame) keeps dt=0, accumulator>=0, and FlightView._empPulseTimer/camRecoil/shake at 0', async () => {
  const mainSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'main.js'), 'utf8');
  const dtMatch = mainSrc.match(/rawFrameMs=now-lastFrame;const dt=([^;]+);lastFrame=([^;]+);/);
  const accMatch = mainSrc.match(/accumulator=(Math\.max\(0,Math\.min\(accumulator\+dt,\.12\)\));/);
  assert.ok(dtMatch, 'main.js defines guarded dt and monotonic lastFrame');
  assert.ok(accMatch, 'main.js floors accumulator at >= 0');

  const stepClock = new Function(
    'now',
    'lastFrame',
    'accumulator',
    `const rawFrameMs=now-lastFrame;const dt=${dtMatch[1]};lastFrame=${dtMatch[2]};accumulator=${accMatch[1]};return { rawFrameMs, dt, lastFrame, accumulator };`
  );

  const negFrame = stepClock(1200, 49000, 0);
  assert.equal(negFrame.dt, 0, 'now < lastFrame clamps dt to 0');
  assert.equal(negFrame.lastFrame, 49000, 'lastFrame stays monotonic when rAF timestamp precedes performance.now()');
  assert.equal(negFrame.accumulator, 0, 'accumulator never goes negative');

  const nextFrame = stepClock(49016, negFrame.lastFrame, negFrame.accumulator);
  assert.ok(Math.abs(nextFrame.dt - 0.016) < 1e-9, 'subsequent frame advances cleanly by 16ms');
  assert.equal(nextFrame.lastFrame, 49016);
  assert.ok(Math.abs(nextFrame.accumulator - 0.016) < 1e-9);

  const { FlightView } = await import('../src/view.js');
  const THREE = await import('three');
  const gradeUniforms = {
    uEmpPulse: { value: 0 },
    uPulse: { value: 0 },
    uDamage: { value: 0 },
    uBoost: { value: 0 },
    uOverdrive: { value: 0 },
    uBlackout: { value: 0 },
    uVisor: { value: 0 },
    uHeat: { value: 0 },
    uFrost: { value: 0 },
    uStorm: { value: 0 },
    uSunScreen: { value: new THREE.Vector3() },
  };
  const viewStub = Object.assign(Object.create(FlightView.prototype), {
    disposed: false,
    menu: false,
    compatibility: true,
    isSoftwareGl: true,
    qualityTier: 'low',
    qualityLevel: 'low',
    settings: { reduceMotion: false, quality: 'low' },
    game: { state: 'briefing', time: 0 },
    _empPulseTimer: 0,
    hitStopTimer: 0,
    shake: 0,
    camRecoil: 0,
    renderSettings: {},
    world: { update() {} },
    helicopter: { userData: {} },
    camera: new THREE.PerspectiveCamera(45, 1.6, 1, 500),
    look: new THREE.Vector3(),
    gradePass: { material: { uniforms: gradeUniforms } },
    flightEffects: { userData: { update() {} } },
    updateCabinPips() {},
    updateCrashSpirals() {},
    updateParticles() {},
    render() {},
  });

  FlightView.prototype.update.call(viewStub, -24.5, 0);
  assert.equal(viewStub._empPulseTimer, 0, 'FlightView.update clamps negative dt so _empPulseTimer stays 0');
  assert.equal(viewStub.hitStopTimer, 0, 'hitStopTimer stays 0 on negative dt');
  assert.equal(viewStub.shake, 0, 'shake stays 0 on negative dt');
  assert.equal(viewStub.camRecoil, 0, 'camRecoil stays 0 on negative dt');
  assert.equal(gradeUniforms.uEmpPulse.value, 0, 'gradePass uEmpPulse stays 0 on launch frame');
});
