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
