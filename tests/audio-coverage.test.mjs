import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  AudioEngine,
  AUDIO_EVENT_CONTRACT,
  SILENT_BY_DESIGN_EVENTS,
  dispatchGameAudioEvent
} from '../src/audio.js';
import { ACOUSTIC_CUE_FILES } from '../src/audio-samples.js';

const REPO_ROOT = path.resolve(import.meta.dirname, '..');
const SRC_DIR = path.join(REPO_ROOT, 'src');

function walkJsFiles(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkJsFiles(full, out);
    else if (entry.name.endsWith('.js')) out.push(full);
  }
  return out;
}

function collectEmittedEvents() {
  const events = new Map();
  const emitRe = /\bemit\??\.\s*\(\s*['"]([^'"]+)['"]|\bemit\s*\(\s*['"]([^'"]+)['"]/g;
  for (const file of walkJsFiles(SRC_DIR)) {
    const rel = path.relative(REPO_ROOT, file);
    const lines = fs.readFileSync(file, 'utf8').split('\n');
    lines.forEach((line, idx) => {
      for (const m of line.matchAll(emitRe)) {
        const name = m[1] || m[2];
        if (!name) continue;
        if (!events.has(name)) events.set(name, []);
        events.get(name).push(`${rel}:${idx + 1}`);
      }
    });
  }
  return events;
}

function createTrackingAudioContext() {
  const param = (initial = 0) => ({
    value: initial,
    cancelScheduledValues() {},
    setTargetAtTime(val) { this.value = val; },
    setValueAtTime(val) { this.value = val; },
    linearRampToValueAtTime(val) { this.value = val; },
    exponentialRampToValueAtTime(val) { this.value = val; }
  });
  const makeNode = (kind, extra = {}) => ({
    kind,
    connected: [],
    connect(t) { this.connected.push(t); return t; },
    disconnect() {},
    start() { this.started = true; },
    stop() { this.stopped = true; },
    ...extra
  });

  return class TrackingAudioContext {
    constructor() {
      this.state = 'running';
      this.currentTime = 1.0;
      this.sampleRate = 48000;
      this.destination = makeNode('destination');
      this.oscillators = [];
      this.bufferSources = [];
      this.filters = [];
    }
    resume() { this.state = 'running'; return Promise.resolve(); }
    close() { this.state = 'closed'; return Promise.resolve(); }
    createGain() { return makeNode('gain', { gain: param(1) }); }
    createDynamicsCompressor() {
      return makeNode('compressor', {
        threshold: param(-12), knee: param(10), ratio: param(4), attack: param(0.004), release: param(0.16)
      });
    }
    createBiquadFilter() {
      const f = makeNode('filter', { type: 'lowpass', frequency: param(1000), Q: param(1), gain: param(0) });
      this.filters.push(f);
      return f;
    }
    createOscillator() {
      const o = makeNode('oscillator', { type: 'sine', frequency: param(440), detune: param(0) });
      this.oscillators.push(o);
      return o;
    }
    createBufferSource() {
      const s = makeNode('bufferSource', { buffer: null, loop: false, playbackRate: param(1) });
      this.bufferSources.push(s);
      return s;
    }
    createBuffer(channels, length, sampleRate) {
      const ch = Array.from({ length: channels }, () => new Float32Array(length));
      return { numberOfChannels: channels, length, sampleRate, duration: length / sampleRate, getChannelData: (c) => ch[c] };
    }
    createStereoPanner() { return makeNode('stereoPanner', { pan: param(0) }); }
    createPanner() {
      return makeNode('panner', {
        panningModel: 'HRTF', distanceModel: 'linear', refDistance: 1, maxDistance: 10000, rolloffFactor: 0,
        setPosition() {}
      });
    }
    createWaveShaper() { return makeNode('waveShaper', { curve: null, oversample: 'none' }); }
    createConvolver() { return makeNode('convolver', { buffer: null }); }
    createDelay() { return makeNode('delay', { delayTime: param(0) }); }
    createAnalyser() { return makeNode('analyser', { fftSize: 64, smoothingTimeConstant: 0.7, getByteFrequencyData() {} }); }
    decodeAudioData(ab) { return Promise.resolve(this.createBuffer(2, Math.max(256, ab.byteLength || 256), this.sampleRate)); }
  };
}

test('Gate 2 Static Coverage (SND-002, SND-004, SND-017, SND-018, SND-029): 100% of emitted gameplay events and ACOUSTIC_CUE_FILES are wired with zero dead cues', async () => {
  const emitted = collectEmittedEvents();
  assert.ok(emitted.size >= 120, `expected >= 120 unique emitted events across src/, found ${emitted.size}`);

  const unmapped = [];
  for (const [evName, sites] of emitted.entries()) {
    const inContract = Object.hasOwn(AUDIO_EVENT_CONTRACT, evName);
    const inSilent = Object.hasOwn(SILENT_BY_DESIGN_EVENTS, evName);
    if (!inContract && !inSilent) {
      unmapped.push(`${evName} (${sites[0]})`);
    }
    assert.equal(
      inContract && inSilent,
      false,
      `${evName} cannot be in both AUDIO_EVENT_CONTRACT and SILENT_BY_DESIGN_EVENTS`
    );
  }
  assert.deepEqual(unmapped, [], `Unmapped silent gameplay events detected: ${unmapped.join(', ')}`);

  // Every silent-by-design event must document a non-empty justification string
  for (const [evName, reason] of Object.entries(SILENT_BY_DESIGN_EVENTS)) {
    assert.ok(typeof reason === 'string' && reason.length >= 12, `SILENT_BY_DESIGN_EVENTS.${evName} must document justification`);
  }

  // Zero orphaned Opus assets in ACOUSTIC_CUE_FILES
  const audioSrc = fs.readFileSync(path.join(SRC_DIR, 'audio.js'), 'utf8');
  for (const cueId of Object.keys(ACOUSTIC_CUE_FILES)) {
    assert.ok(
      audioSrc.includes(`'${cueId}'`),
      `ACOUSTIC_CUE_FILES.${cueId} has zero references in src/audio.js`
    );
  }

  // Every literal audio.play('...') in src/main.js must resolve cleanly in AudioEngine.play()
  const mainSrc = fs.readFileSync(path.join(SRC_DIR, 'main.js'), 'utf8');
  const literalCalls = new Set([...mainSrc.matchAll(/audio\.play\(\s*['"]([^'"]+)['"]/g)].map((m) => m[1]));
  const prevAC = globalThis.AudioContext;
  globalThis.AudioContext = createTrackingAudioContext();
  try {
    const audio = new AudioEngine();
    await audio.unlock();
    let t = 2.0;
    for (const literal of literalCalls) {
      t += 2.0;
      audio.context.currentTime = t;
      assert.equal(audio.play(literal), true, `src/main.js literal audio.play('${literal}') returned false`);
    }
    audio.dispose();
  } finally {
    globalThis.AudioContext = prevAC;
  }
});

test('Gate 2 Runtime Dispatch (SND-002, SND-004, SND-013, SND-016, SND-017, SND-018, SND-026): dispatchGameAudioEvent voices all contracted events, pilot weapons, water splash, shield contrast, and 10 boss signatures', async () => {
  const prevWindow = globalThis.window;
  const prevFetch = globalThis.fetch;
  const prevAC = globalThis.AudioContext;

  globalThis.window = globalThis;
  globalThis.fetch = async () => ({
    ok: true,
    status: 200,
    async arrayBuffer() { return new Uint8Array(256).buffer; }
  });
  globalThis.AudioContext = createTrackingAudioContext();

  try {
    const audio = new AudioEngine();
    await audio.unlock();
    await audio._sampleUnlockPromise;

    const player = { x: 0, y: 18, z: 0, vx: 0, vz: 0, angle: 0 };
    const game = { stage: 0, samLock: 0.65, player, mission: { mapKind: 'harbor' } };

    // 1. Every single event in AUDIO_EVENT_CONTRACT dispatches cleanly and schedules Web Audio nodes
    let clock = 5.0;
    for (const evName of Object.keys(AUDIO_EVENT_CONTRACT)) {
      clock += 3.0;
      audio.context.currentTime = clock;
      const oscBefore = audio.context.oscillators.length;
      const srcBefore = audio.context.bufferSources.length;
      const ok = dispatchGameAudioEvent(
        audio,
        { type: evName, x: 18, y: 16, z: -22, kind: 'cargo', phase: 'active', lightning: true, waterImpact: true },
        { game, player }
      );
      assert.equal(ok, true, `dispatchGameAudioEvent failed for '${evName}'`);
      const nodesAdded = (audio.context.oscillators.length - oscBefore) + (audio.context.bufferSources.length - srcBefore);
      assert.ok(nodesAdded > 0, `expected '${evName}' to spawn >= 1 oscillator or bufferSource`);
    }

    // 2. SND-004: crashImpact over water triggers water_splash.ogg with 1.5s splash cooldown; land plays dry crunch
    clock += 5.0;
    audio.context.currentTime = clock;
    const srcBeforeWater = audio.context.bufferSources.length;
    assert.equal(dispatchGameAudioEvent(audio, { type: 'crashImpact', x: 12, y: 0, z: -10, waterImpact: true }, { game, player }), true);
    const waterSrcs = audio.context.bufferSources.slice(srcBeforeWater);
    assert.ok(
      waterSrcs.some((s) => s.buffer === audio.samples.getBuffer('water_splash')),
      'crashImpact with waterImpact=true must trigger water_splash.ogg'
    );
    // Immediate repeat within 1.5s is throttled to prevent water-skimming spam
    audio.context.currentTime = clock + 0.4;
    assert.equal(dispatchGameAudioEvent(audio, { type: 'crashImpact', x: 12, y: 0, z: -10, waterImpact: true }, { game, player }), false);
    // Land crashImpact plays without water_splash.ogg
    clock += 3.0;
    audio.context.currentTime = clock;
    const srcBeforeLand = audio.context.bufferSources.length;
    assert.equal(dispatchGameAudioEvent(audio, { type: 'crashImpact', x: 12, y: 4, z: -10, waterImpact: false }, { game, player }), true);
    const landSrcs = audio.context.bufferSources.slice(srcBeforeLand);
    assert.equal(
      landSrcs.some((s) => s.buffer === audio.samples.getBuffer('water_splash')),
      false,
      'land crashImpact must not play water_splash.ogg'
    );

    // 3. SND-013: Niko 20mm rotary (rail=false) vs Kyrie twin rail-pulse (rail=true) timbre differentiation
    clock += 3.0;
    audio.context.currentTime = clock;
    const oscBeforeNiko = audio.context.oscillators.length;
    dispatchGameAudioEvent(audio, { type: 'fire', x: 0, y: 18, z: 0, rail: false }, { game, player });
    const nikoOscs = audio.context.oscillators.slice(oscBeforeNiko);
    const nikoMaxHz = Math.max(...nikoOscs.map((o) => o.frequency.value));

    clock += 1.0;
    audio.context.currentTime = clock;
    const oscBeforeKyrie = audio.context.oscillators.length;
    dispatchGameAudioEvent(audio, { type: 'fire', x: 0, y: 18, z: 0, rail: true }, { game, player });
    const kyrieOscs = audio.context.oscillators.slice(oscBeforeKyrie);
    const kyrieMaxHz = Math.max(...kyrieOscs.map((o) => o.frequency.value));
    assert.ok(kyrieMaxHz > nikoMaxHz + 700, `Kyrie railgun (${kyrieMaxHz} Hz) must exhibit high-voltage transient separation above Niko 20mm (${nikoMaxHz} Hz)`);

    // 4. SND-016: shieldHit vs player hull hit exhibit >= 1.5 kHz spectral separation
    clock += 2.0;
    audio.context.currentTime = clock;
    const oscBeforeHull = audio.context.oscillators.length;
    dispatchGameAudioEvent(audio, { type: 'hit', x: 0, y: 18, z: 0, sourceX: 20, sourceZ: -15 }, { game, player });
    const hullOscs = audio.context.oscillators.slice(oscBeforeHull);
    const hullAvgHz = hullOscs.reduce((s, o) => s + o.frequency.value, 0) / hullOscs.length;

    clock += 2.0;
    audio.context.currentTime = clock;
    const oscBeforeShield = audio.context.oscillators.length;
    dispatchGameAudioEvent(audio, { type: 'shieldHit', x: 0, y: 18, z: 0 }, { game, player });
    const shieldOscs = audio.context.oscillators.slice(oscBeforeShield);
    const shieldAvgHz = shieldOscs.reduce((s, o) => s + o.frequency.value, 0) / shieldOscs.length;
    assert.ok(shieldAvgHz - hullAvgHz >= 1500, `shieldHit (${shieldAvgHz.toFixed(0)} Hz) vs hull hit (${hullAvgHz.toFixed(0)} Hz) must separate by >= 1500 Hz`);

    // 5. SND-017: mapActive enforces >= 300ms debounce
    clock += 3.0;
    audio.context.currentTime = clock;
    assert.equal(dispatchGameAudioEvent(audio, { type: 'mapActive', kind: 'fire', x: 10, z: 10 }, { game, player }), true);
    audio.context.currentTime = clock + 0.15;
    assert.equal(dispatchGameAudioEvent(audio, { type: 'mapActive', kind: 'fire', x: 10, z: 10 }, { game, player }), false);
    audio.context.currentTime = clock + 0.35;
    assert.equal(dispatchGameAudioEvent(audio, { type: 'mapActive', kind: 'fire', x: 10, z: 10 }, { game, player }), true);

    // 6. SND-026: All 10 campaign stage bosses produce distinct bossIncoming motif frequencies
    const bossFingerprints = new Set();
    for (let stageIdx = 0; stageIdx < 10; stageIdx++) {
      clock += 3.0;
      audio.context.currentTime = clock;
      audio.setMissionAudioProfile({ stage: stageIdx });
      const before = audio.context.oscillators.length;
      assert.equal(dispatchGameAudioEvent(audio, { type: 'bossIncoming', stage: stageIdx }, { game: { ...game, stage: stageIdx }, player }), true);
      const oscs = audio.context.oscillators.slice(before);
      const fp = oscs.map((o) => `${o.type}:${Math.round(o.frequency.value)}`).join('|');
      bossFingerprints.add(fp);
    }
    assert.equal(bossFingerprints.size, 10, `expected 10 distinct boss arrival audio signatures across Stages 1-10, got ${bossFingerprints.size}`);

    audio.dispose();
  } finally {
    if (prevWindow === undefined) delete globalThis.window;
    else globalThis.window = prevWindow;
    globalThis.fetch = prevFetch;
    globalThis.AudioContext = prevAC;
  }
});
