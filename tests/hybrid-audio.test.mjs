import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { AudioEngine, computeSpatialCue, getHarmonicContext } from '../src/audio.js';
import { AcousticSampleBank, ACOUSTIC_CUE_FILES } from '../src/audio-samples.js';

const REPO_ROOT = path.resolve(import.meta.dirname, '..');
const AUDIO_DIR = path.join(REPO_ROOT, 'public', 'audio');
const MANIFEST_PATH = path.join(AUDIO_DIR, 'manifest.json');
const PROVENANCE_PATH = path.join(REPO_ROOT, 'public', 'licenses', 'AUDIO-PROVENANCE.md');

function createRichMockAudioContext({ withDecode = false, initialState = 'running' } = {}) {
  const param = (initial = 0) => ({
    value: initial,
    setCalls: [],
    cancelScheduledValues() {},
    setTargetAtTime(val, time, tc) {
      this.value = val;
      this.setCalls.push({ fn: 'setTargetAtTime', val, time, tc });
    },
    setValueAtTime(val, time) {
      this.value = val;
      this.setCalls.push({ fn: 'setValueAtTime', val, time });
    },
    linearRampToValueAtTime(val, time) {
      this.value = val;
      this.setCalls.push({ fn: 'linearRampToValueAtTime', val, time });
    },
    exponentialRampToValueAtTime(val, time) {
      this.value = val;
      this.setCalls.push({ fn: 'exponentialRampToValueAtTime', val, time });
    }
  });

  const makeNode = (kind, extra = {}) => ({
    kind,
    connected: [],
    stopped: false,
    started: false,
    connect(target) {
      this.connected.push(target);
      return target;
    },
    disconnect() {},
    start() {
      this.started = true;
    },
    stop() {
      this.stopped = true;
    },
    ...extra
  });

  class MockAudioContext {
    constructor() {
      this.state = initialState;
      this.currentTime = 1.0;
      this.sampleRate = 48000;
      this.destination = makeNode('destination');
      this.bufferSources = [];
      this.filters = [];
      this.panners = [];
      this.decodeCalls = 0;
    }
    resume() {
      this.state = 'running';
      return Promise.resolve();
    }
    close() {
      this.state = 'closed';
      return Promise.resolve();
    }
    createGain() {
      return makeNode('gain', { gain: param(1) });
    }
    createDynamicsCompressor() {
      return makeNode('compressor', {
        threshold: param(-14),
        knee: param(14),
        ratio: param(6),
        attack: param(0.004),
        release: param(0.16)
      });
    }
    createBiquadFilter() {
      const f = makeNode('filter', {
        type: 'lowpass',
        frequency: param(1000),
        Q: param(1),
        gain: param(0)
      });
      this.filters.push(f);
      return f;
    }
    createOscillator() {
      return makeNode('oscillator', {
        type: 'sine',
        frequency: param(440),
        detune: param(0)
      });
    }
    createBufferSource() {
      const s = makeNode('bufferSource', {
        buffer: null,
        loop: false,
        playbackRate: param(1)
      });
      this.bufferSources.push(s);
      return s;
    }
    createBuffer(channels, length, sampleRate) {
      const chData = Array.from({ length: channels }, () => new Float32Array(length));
      return {
        numberOfChannels: channels,
        length,
        sampleRate,
        duration: length / sampleRate,
        getChannelData(c) {
          return chData[c];
        }
      };
    }
    createStereoPanner() {
      const p = makeNode('panner', { pan: param(0) });
      this.panners.push(p);
      return p;
    }
    createWaveShaper() {
      return makeNode('waveShaper', { curve: null, oversample: 'none' });
    }
    createConvolver() {
      return makeNode('convolver', { buffer: null });
    }
    createDelay() {
      return makeNode('delay', { delayTime: param(0) });
    }
    createAnalyser() {
      return makeNode('analyser', {
        fftSize: 64,
        smoothingTimeConstant: 0.72,
        getByteFrequencyData(arr) {
          for (let i = 0; i < arr.length; i++) arr[i] = 64;
        }
      });
    }
  }

  if (withDecode) {
    MockAudioContext.prototype.decodeAudioData = function decodeAudioData(ab) {
      this.decodeCalls++;
      return Promise.resolve(this.createBuffer(2, Math.max(256, ab.byteLength || 256), this.sampleRate));
    };
  }

  return MockAudioContext;
}

function collectObjectKeys(node, found = []) {
  if (!node || typeof node !== 'object') return found;
  if (Array.isArray(node)) {
    for (const item of node) collectObjectKeys(item, found);
    return found;
  }
  for (const [prop, val] of Object.entries(node)) {
    found.push(prop);
    collectObjectKeys(val, found);
  }
  return found;
}

test('Hybrid Audio manifest, Ogg Opus bank, SHA-256 checksums, size budget, peak headroom, and provenance validate', () => {
  assert.ok(fs.existsSync(MANIFEST_PATH), 'public/audio/manifest.json must exist');
  assert.ok(fs.existsSync(PROVENANCE_PATH), 'public/licenses/AUDIO-PROVENANCE.md must exist');

  const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
  const allJsonProps = collectObjectKeys(manifest);
  assert.equal(allJsonProps.includes('key'), false, 'manifest.json must NEVER contain a "key" property (gitleaks false-positive guard)');
  assert.ok(Array.isArray(manifest.cues) && manifest.cues.length >= 12, 'expected >= 12 cues in manifest');

  const diskOggs = fs.readdirSync(AUDIO_DIR).filter((name) => name.endsWith('.ogg')).sort();
  const manifestFiles = manifest.cues.map((c) => c.file).sort();
  assert.deepEqual(diskOggs, manifestFiles, 'disk .ogg files must match manifest cues 1:1');

  for (const cueFile of Object.values(ACOUSTIC_CUE_FILES)) {
    assert.ok(diskOggs.includes(cueFile), `expected ${cueFile} on disk`);
  }

  const provenance = fs.readFileSync(PROVENANCE_PATH, 'utf8');
  assert.match(provenance, /CC0/i);
  assert.match(provenance, /dev\/audio_bake\/build_acoustic_bank\.py/);

  let sumBytes = 0;
  for (const entry of manifest.cues) {
    assert.ok(entry.id && entry.cue, 'each cue entry must use id/cue fields');
    assert.equal(Object.hasOwn(entry, 'key'), false);
    const fullPath = path.join(AUDIO_DIR, entry.file);
    const buf = fs.readFileSync(fullPath);
    assert.ok(buf.length > 0, `${entry.file} must be non-empty`);
    assert.equal(buf.subarray(0, 4).toString('ascii'), 'OggS', `${entry.file} must start with OggS container magic`);
    assert.equal(buf.length, entry.bytes, `${entry.file} byte count mismatch`);
    const actualSha = crypto.createHash('sha256').update(buf).digest('hex');
    assert.equal(actualSha, entry.sha256, `${entry.file} SHA-256 mismatch`);
    assert.ok(typeof entry.peakDbfs === 'number' && entry.peakDbfs < -0.8, `${entry.file} peak ${entry.peakDbfs} dBFS must be < -0.8 dBFS`);
    assert.ok(provenance.includes(entry.sha256), `AUDIO-PROVENANCE.md must include checksum for ${entry.file}`);
    sumBytes += buf.length;
  }

  assert.equal(sumBytes, manifest.totalBytes, 'manifest.totalBytes must equal exact byte sum on disk');
  assert.ok(sumBytes <= 1.6 * 1024 * 1024, `total public/audio bytes ${sumBytes} exceeds 1.6 MiB`);
  assert.ok(manifest.maxPeakDbfs < -0.8, `manifest maxPeakDbfs ${manifest.maxPeakDbfs} must be < -0.8 dBFS`);

  // Verify zero banned long dashes across all audio modules, scripts, manifests, tests, and Wave 0/1 evidence
  const wp07Files = [
    'dev/audio_bake/build_acoustic_bank.py',
    'dev/audio_bake/build_radio_pack.py',
    'dev/audio_bake/verify_audio_bank.py',
    'dev/audio_bake/verify_live_mix.py',
    'docs/studio-transformation/evidence/wave0-audio-verification.md',
    'public/audio/manifest.json',
    'public/licenses/AUDIO-PROVENANCE.md',
    'src/audio-samples.js',
    'src/audio.js',
    'tests/audio-bank-quality.test.mjs',
    'tests/audio-coverage.test.mjs',
    'tests/audio-wave2-wave3.test.mjs',
    'tests/hybrid-audio.test.mjs'
  ];
  for (const rel of wp07Files) {
    const content = fs.readFileSync(path.join(REPO_ROOT, rel), 'utf8');
    assert.equal(/[\u2013\u2014\u2015]/.test(content), false, `banned long dash found in ${rel}`);
  }
});

test('Hybrid Audio makes ZERO network fetches in Node before or during unlock()', async () => {
  const prevFetch = globalThis.fetch;
  const prevAC = globalThis.AudioContext;
  let fetchCalls = 0;
  globalThis.fetch = async () => {
    fetchCalls++;
    throw new Error('fetch must never be called offline in Node');
  };
  globalThis.AudioContext = createRichMockAudioContext({ withDecode: true });

  try {
    const bank = new AcousticSampleBank();
    assert.equal(fetchCalls, 0);
    const MockAC = globalThis.AudioContext;
    const rawCtx = new MockAC();
    const bankUnlocked = await bank.unlock(rawCtx);
    assert.equal(bankUnlocked, false);
    assert.equal(fetchCalls, 0);

    const audio = new AudioEngine();
    audio.setRotor({ speed: 0.7, active: true, winching: true, winchLoad: 0.5 });
    audio.setWeather({ kind: 'rain', intensity: 0.8 }, true);
    audio.update(0.032);
    audio.play('explosion', { intensity: 1, distance: 40 });
    assert.equal(fetchCalls, 0);

    const ok = await audio.unlock();
    assert.equal(ok, true);
    await audio._sampleUnlockPromise;
    assert.equal(fetchCalls, 0, 'Node without window must trigger zero fetch() calls even after unlock()');

    audio.update(0.032);
    assert.equal(audio.play('waterSplash', { pan: -0.4, distance: 120 }), true);
    assert.equal(audio.play('blackoutSurge', { intensity: 1 }), true);
    assert.equal(audio.play('bossHorn', { intensity: 1 }), true);
    assert.equal(audio.play('cabinBoard'), true);
    assert.equal(audio.play('offloadChime'), true);

    bank.dispose();
    audio.dispose();
  } finally {
    globalThis.fetch = prevFetch;
    globalThis.AudioContext = prevAC;
  }
});

test('AcousticSampleBank only fetches after live browser gesture unlock(), supports jitter/loops, and handles decode failures', async () => {
  const prevWindow = globalThis.window;
  const prevFetch = globalThis.fetch;
  const fetchedUrls = [];

  globalThis.window = globalThis;
  globalThis.fetch = async (url) => {
    fetchedUrls.push(url);
    if (url.endsWith('boss_horn.ogg')) {
      return { ok: false, status: 404, async arrayBuffer() { return new ArrayBuffer(0); } };
    }
    return {
      ok: true,
      status: 200,
      async arrayBuffer() {
        return new Uint8Array(512).buffer;
      }
    };
  };

  try {
    const MockAC = createRichMockAudioContext({ withDecode: true, initialState: 'suspended' });
    const ctx = new MockAC();
    const bank = new AcousticSampleBank();

    // Suspended context must NOT fetch
    assert.equal(await bank.unlock(ctx), false);
    assert.equal(fetchedUrls.length, 0);

    // Live running context after gesture resume fetches ./audio/*.ogg
    await ctx.resume();
    const ok = await bank.unlock(ctx);
    assert.equal(ok, true);
    assert.equal(fetchedUrls.length, Object.keys(ACOUSTIC_CUE_FILES).length);
    assert.ok(fetchedUrls.every((u) => u.startsWith('./audio/') && u.endsWith('.ogg')));
    assert.equal(bank.has('rotor_main_loop'), true);
    assert.equal(bank.has('boss_horn'), false, 'failed 404 cue must degrade cleanly without rejecting unlock');

    const dest = ctx.createGain();
    const voice = bank.playOneShot('cannon_shot', dest, {
      volume: 0.5,
      playbackRate: 1.1,
      pitchJitter: 0.05,
      pan: 0.3,
      cutoff: 3200
    });
    assert.ok(voice && voice.source.started);
    assert.ok(voice.source.playbackRate.value >= 1.0 && voice.source.playbackRate.value <= 1.2);

    const loop = bank.startLoop('rotor_main_loop', dest, { volume: 0.4, rate: 1.05 });
    assert.ok(loop && loop.source.loop === true && loop.source.started === true);
    loop.setVolume(0.25);
    loop.setRate(1.18);
    assert.equal(loop.source.playbackRate.value, 1.18);

    bank.dispose();
    assert.equal(loop.disposed, true);
    assert.equal(loop.source.stopped, true);
    assert.equal(bank.loadedCount, 0);
  } finally {
    if (prevWindow === undefined) delete globalThis.window;
    else globalThis.window = prevWindow;
    globalThis.fetch = prevFetch;
  }
});

test('AudioEngine 4-bus mixer clamps & routes sfx/ambience/music/master, applies ~520Hz de-masking notch, and ducks smoothly', async () => {
  const prevAC = globalThis.AudioContext;
  globalThis.AudioContext = createRichMockAudioContext({ withDecode: false });

  try {
    const audio = new AudioEngine();
    assert.deepEqual(audio.getBusVolumes(), { master: 1, music: 1, sfx: 1, ambience: 1 });

    // Clamping & partial update safety before unlock
    const clamped = audio.setBusVolumes({ master: 2.5, music: -1, sfx: 0.65, ambience: NaN });
    assert.deepEqual(clamped, { master: 1, music: 0, sfx: 0.65, ambience: 1 });
    assert.notEqual(audio.getBusVolumes(), clamped, 'getBusVolumes() must return a fresh copy');

    audio.setBusVolumes({ master: 0.8, music: 0.9, sfx: 0.7, ambience: 0.5 });
    await audio.unlock();

    // Verify 4-bus node wiring
    assert.ok(audio.sfxBus.connected.includes(audio.master));
    assert.ok(audio.ambienceBus.connected.includes(audio.master));
    assert.ok(audio.musicVolumeBus.connected.includes(audio.master));
    assert.ok(audio.effectsBus.connected.includes(audio.sfxBus));
    assert.ok(audio.punchShaper.connected.includes(audio.effectsBus));
    assert.ok(audio.musicFilter.connected.includes(audio.musicDuckGain));
    assert.ok(audio.musicDuckGain.connected.includes(audio.musicVolumeBus));

    // Verify midrange de-masking parametric notch (~520 Hz, single gentle -2.5..-4.0 dB pocket) on weather bed ONLY,
    // while rotorBus routes through dedicated aircraftDuckGain -> aircraftBus -> sfxBus (SND-001, SND-008)
    assert.ok(audio.aircraftBus, 'expected dedicated aircraftBus node');
    assert.ok(audio.aircraftDuckGain, 'expected dedicated aircraftDuckGain node');
    assert.ok(audio.rotorBus.connected.includes(audio.aircraftDuckGain), 'rotorBus must feed aircraftDuckGain');
    assert.ok(audio.aircraftDuckGain.connected.includes(audio.aircraftBus), 'aircraftDuckGain must feed aircraftBus');
    assert.ok(audio.aircraftBus.connected.includes(audio.sfxBus), 'aircraftBus must feed sfxBus (Effects slider), NOT ambienceBus');
    assert.equal(audio.rotorBus.connected.includes(audio.ambienceDeMaskFilter), false, 'rotorBus must NOT feed ambienceDeMaskFilter');

    assert.ok(audio.ambienceDeMaskFilter, 'expected midrange de-masking filter');
    assert.equal(audio.ambienceDeMaskFilter.type, 'peaking');
    assert.ok(Math.abs(audio.ambienceDeMaskFilter.frequency.value - 520) <= 25);
    assert.ok(audio.ambienceDeMaskFilter.Q.value > 0.5);
    assert.ok(audio.ambienceDeMaskFilter.gain.value <= -2.0 && audio.ambienceDeMaskFilter.gain.value >= -4.0, 'expected single gentle -2.0..-4.0 dB cut on ~520 Hz notch');
    assert.ok(audio.weatherBus.connected.includes(audio.ambienceDeMaskFilter));
    assert.ok(audio.ambienceDeMaskFilter.connected.includes(audio.ambienceDuckGain));
    assert.ok(audio.ambienceDuckGain.connected.includes(audio.ambienceBus));

    // Verify post-compressor brickwall safety limiter (-1.5 dBFS, ratio >= 20, attack <= 1.5ms) (SND-008)
    assert.ok(audio.limiter, 'expected post-compressor brickwall safety limiter');
    assert.ok(audio.compressor.connected.includes(audio.limiter), 'compressor must feed brickwall limiter');
    assert.ok(audio.limiter.connected.includes(audio.context.destination), 'limiter must feed ctx.destination');
    assert.ok(Math.abs(audio.limiter.threshold.value - (-1.5)) < 0.01, `expected limiter threshold -1.5 dB, got ${audio.limiter.threshold.value}`);
    assert.ok(audio.limiter.ratio.value >= 20, `expected brickwall ratio >= 20, got ${audio.limiter.ratio.value}`);
    assert.ok(audio.limiter.attack.value <= 0.0015, `expected fast brickwall attack <= 1.5ms, got ${audio.limiter.attack.value}`);

    // Bus volume setters reflect directly onto Web Audio gains
    assert.ok(Math.abs(audio.sfxBus.gain.value - 0.7) < 1e-5);
    assert.ok(Math.abs(audio.ambienceBus.gain.value - 0.5) < 1e-5);
    assert.ok(Math.abs(audio.musicVolumeBus.gain.value - 0.9) < 1e-5);
    assert.ok(Math.abs(audio.master.gain.value - 0.64 * 0.8) < 1e-5);

    audio.setBusVolumes({ sfx: 0.25, music: 0.4 });
    assert.ok(Math.abs(audio.sfxBus.gain.value - 0.25) < 1e-5);
    assert.ok(Math.abs(audio.musicVolumeBus.gain.value - 0.4) < 1e-5);

    // Sidechain ducking on boss/warning/squelch/impact cues: music ~ -3 dB, ambience ~ -5 dB
    assert.equal(audio.play('bossIncoming', { intensity: 1 }), true);
    const ducked = audio.getDuckState();
    assert.equal(ducked.active, true);
    assert.ok(ducked.musicDb <= -2.8 && ducked.musicDb >= -3.5, `expected music duck ~ -3 dB, got ${ducked.musicDb}`);
    assert.ok(ducked.ambienceDb <= -4.8 && ducked.ambienceDb >= -5.5, `expected ambience duck ~ -5 dB, got ${ducked.ambienceDb}`);
    assert.ok(audio.musicDuckGain.gain.value < 0.75);
    assert.ok(audio.ambienceDuckGain.gain.value < 0.62);
    // User bus sliders must remain unchanged during ducking
    assert.equal(audio.getBusVolumes().music, 0.4);
    assert.equal(audio.getBusVolumes().ambience, 0.5);

    // Smooth recovery over update(dt) without stalling MockAudioContext
    for (let i = 0; i < 20; i++) audio.update(0.1);
    const recovered = audio.getDuckState();
    assert.equal(recovered.active, false, 'duck envelope must settle back to inactive after release');
    assert.ok(Math.abs(audio.musicDuckGain.gain.value - 1) < 0.02);
    assert.ok(Math.abs(audio.ambienceDuckGain.gain.value - 1) < 0.02);

    // Verify distance lowpass (< 5000 Hz) + stereo panner fallback on spatial cues
    const filterCount = audio.context.filters.length;
    const panCount = audio.context.panners.length;
    assert.equal(audio.play('waterSplash', { distance: 115, pan: -0.65 }), true);
    const splashFilters = audio.context.filters.slice(filterCount);
    const splashPanners = audio.context.panners.slice(panCount);
    assert.ok(splashFilters.some((f) => f.type === 'lowpass' && f.frequency.value < 5000));
    assert.ok(splashPanners.some((p) => Math.abs(p.pan.value + 0.65) < 1e-5));

    audio.dispose();
    audio.dispose(); // idempotent
  } finally {
    globalThis.AudioContext = prevAC;
  }
});

test('AudioEngine integrates decoded AcousticSampleBank loops & one-shots in simulated browser mode', async () => {
  const prevWindow = globalThis.window;
  const prevFetch = globalThis.fetch;
  const prevAC = globalThis.AudioContext;

  globalThis.window = globalThis;
  globalThis.fetch = async () => ({
    ok: true,
    status: 200,
    async arrayBuffer() {
      return new Uint8Array(256).buffer;
    }
  });
  globalThis.AudioContext = createRichMockAudioContext({ withDecode: true });

  try {
    const audio = new AudioEngine();
    await audio.unlock();
    await audio._sampleUnlockPromise;
    assert.equal(audio.samples.ready, true);

    audio.setWeather({ kind: 'rain', intensity: 0.9 }, true);
    audio.setRotor({ speed: 0.85, boost: true, active: true, winching: true, winchLoad: 0.7 });
    audio.update(0.032);

    assert.ok(audio._sampleLoops.rotorMain, 'expected rotor_main_loop sample loop to start');
    assert.ok(audio._sampleLoops.rotorTurbine, 'expected rotor_turbine_loop sample loop to start');
    assert.ok(audio._sampleLoops.rainAmbience, 'expected rain_ambience_loop sample loop to start');
    assert.ok(audio._sampleLoops.winchHoist, 'expected winch_hoist sample loop to start');

    const srcBefore = audio.context.bufferSources.length;
    assert.equal(audio.play('explosion', { intensity: 1, distance: 95, pan: 0.5 }), true);
    const newSources = audio.context.bufferSources.slice(srcBefore);
    assert.ok(
      newSources.some((s) => s.buffer === audio.samples.getBuffer('explosion_sub')),
      'expected explosion to layer explosion_sub Opus buffer'
    );

    // SND-009: Switching to SF-12 airplane eliminates 100% of helicopter rotorMain and rotorTurbine bleed
    audio.setAircraft('airplane');
    for (let i = 0; i < 40; i++) audio.update(0.05);
    assert.equal(audio._sampleLoops.rotorMain.gainNode.gain.value, 0, 'airplane must have 0 rotorMain gain');
    assert.equal(audio._sampleLoops.rotorTurbine.gainNode.gain.value, 0, 'airplane must have 0 helicopter rotorTurbine bleed');
    assert.ok(audio._sampleLoops.propEngine.gainNode.gain.value > 0.2, 'airplane must drive propEngine loop');

    // SND-010: Startup spool, hull-damage stutter (< 35% HP), and shutdown coastdown
    audio.setAircraft('helicopter');
    audio.triggerStartupSpool();
    assert.ok(audio._engineSpool < 0.5, 'startup spool starts from low RPM envelope');
    for (let i = 0; i < 30; i++) audio.update(0.08);
    assert.ok(audio._engineSpool > 0.9, 'startup spool ramps cleanly toward full flight RPM');

    audio.setRotor({ speed: 0.6, active: true, hpRatio: 0.2 });
    audio.update(0.032);
    assert.ok(audio.getTelemetry().engineDamageFlutter > 0.3, 'hull HP < 35% engages mechanical rotor stutter telemetry');

    audio.triggerShutdownCoastdown();
    audio.update(0.25);
    assert.ok(audio._engineCoastdown > 0, 'shutdown coastdown engages deceleration state');

    audio.dispose();
  } finally {
    if (prevWindow === undefined) delete globalThis.window;
    else globalThis.window = prevWindow;
    globalThis.fetch = prevFetch;
    globalThis.AudioContext = prevAC;
  }
});

test('Slice 2 (SND-003, SND-022, SND-028): Pause-safe uiBus plays endlessDraft, perkPicked, UI micro-cues, and slider previews while muting world audio', async () => {
  const prevAC = globalThis.AudioContext;
  const BaseMock = createRichMockAudioContext({ withDecode: false });
  class TrackingMockAC extends BaseMock {
    constructor() {
      super();
      this.oscillators = [];
    }
    createOscillator() {
      const o = super.createOscillator();
      this.oscillators.push(o);
      return o;
    }
  }
  globalThis.AudioContext = TrackingMockAC;

  try {
    const audio = new AudioEngine();
    await audio.unlock();
    assert.ok(audio.uiBus, 'expected dedicated uiBus node');
    assert.ok(audio.uiBus.connected.includes(audio.sfxBus), 'uiBus must route into sfxBus');

    // Enter pause (simulating Endless perk draft modal at src/main.js:608)
    audio.setPaused(true);
    assert.equal(audio.effectsBus.gain.value, 0, 'world effectsBus must ramp to 0 while paused');
    assert.equal(audio.rotorBus.gain.value, 0, 'world rotorBus must ramp to 0 while paused');
    assert.equal(audio.musicBus.gain.value, 0, 'world musicBus must ramp to 0 while paused');
    assert.ok(audio.master.gain.value > 0, 'master gain must stay active while unmuted so uiBus is audible');
    assert.ok(audio.uiBus.gain.value > 0, 'uiBus must stay active while paused');

    // World combat cues must remain strictly blocked during pause
    const oscBeforeWorld = audio.context.oscillators.length;
    assert.equal(audio.play('explosion', { intensity: 1 }), false, 'world explosion must be blocked when paused');
    assert.equal(audio.context.oscillators.length, oscBeforeWorld);

    // SND-003: endlessDraft and perkPicked play cleanly while paused === true
    audio.context.currentTime = 2.0;
    assert.equal(audio.play('endlessDraft'), true, 'endlessDraft must play while paused');
    assert.ok(audio.context.oscillators.length > oscBeforeWorld, 'endlessDraft must schedule oscillator voices onto uiBus');

    audio.context.currentTime = 3.0;
    const oscBeforePerk = audio.context.oscillators.length;
    assert.equal(audio.play('perkPicked'), true, 'perkPicked must play while paused');
    assert.ok(audio.context.oscillators.length > oscBeforePerk, 'perkPicked must schedule oscillator voices onto uiBus');

    // SND-022: Tactile UI micro-cues & bus-accurate Settings slider preview
    audio.context.currentTime = 4.0;
    assert.equal(audio.playUi('uiHover'), true);
    audio.context.currentTime = 4.2;
    assert.equal(audio.playUi('uiSelect'), true);
    audio.context.currentTime = 4.4;
    assert.equal(audio.playUi('uiBack'), true);
    audio.context.currentTime = 4.6;
    assert.equal(audio.playUi('uiLaunch'), true);
    audio.context.currentTime = 5.0;
    assert.equal(audio.playSliderPreview('music'), true);

    // Muting silences even UI sounds
    audio.setMuted(true);
    assert.equal(audio.master.gain.value, 0);
    audio.context.currentTime = 6.0;
    assert.equal(audio.playUi('uiSelect'), false);
    audio.setMuted(false);
    audio.setPaused(false);
    assert.ok(audio.effectsBus.gain.value > 0.5, 'resuming restores world effectsBus');

    // SND-028: Dynamic Range ('theater' | 'night') and Spatialization ('hrtf' | 'stereo') presets preserve user volumes
    audio.setBusVolumes({ master: 0.75, music: 0.6, sfx: 0.85, ambience: 0.5 });
    assert.equal(audio.setDynamicRangeMode('night'), 'night');
    assert.ok(audio.compressor.threshold.value < -12, 'night/laptop preset tightens dynamic range threshold');
    assert.deepEqual(audio.getBusVolumes(), { master: 0.75, music: 0.6, sfx: 0.85, ambience: 0.5 });
    assert.equal(audio.setDynamicRangeMode('theater'), 'theater');
    assert.equal(audio.setSpatialMode('stereo'), 'stereo');
    assert.equal(audio.getSpatialMode(), 'stereo');
    assert.equal(audio.setSpatialMode('hrtf'), 'hrtf');

    audio.dispose();
  } finally {
    globalThis.AudioContext = prevAC;
  }
});

test('Slice 3 (SND-007): Player self-fire allocates 0 PannerNodes, HRTF avoids double rolloff, Clean Stereo disables HRTF, and _oneShots caps at 16 with alert priority', async () => {
  const prevWindow = globalThis.window;
  const prevFetch = globalThis.fetch;
  const prevAC = globalThis.AudioContext;

  globalThis.window = globalThis;
  globalThis.fetch = async () => ({
    ok: true,
    status: 200,
    async arrayBuffer() { return new Uint8Array(256).buffer; }
  });

  const BaseMock = createRichMockAudioContext({ withDecode: true });
  class SpatialMockAC extends BaseMock {
    constructor() {
      super();
      this.hrtfPanners = [];
    }
    createPanner() {
      const p = {
        kind: 'hrtfPanner',
        panningModel: 'equalpower',
        distanceModel: 'inverse',
        refDistance: 1,
        maxDistance: 10000,
        rolloffFactor: 1,
        connected: [],
        disconnected: false,
        setPosition(x, y, z) { this.pos = [x, y, z]; },
        connect(t) { this.connected.push(t); return t; },
        disconnect() { this.disconnected = true; }
      };
      this.hrtfPanners.push(p);
      return p;
    }
  }
  globalThis.AudioContext = SpatialMockAC;

  try {
    const audio = new AudioEngine();
    await audio.unlock();
    await audio._sampleUnlockPromise;

    // 1. Player self-fire at distance=0 must allocate ZERO HRTF PannerNodes and ZERO StereoPannerNodes
    const hrtfBeforeSelf = audio.context.hrtfPanners.length;
    const stereoBeforeSelf = audio.context.panners.length;
    for (let i = 0; i < 8; i++) {
      audio.context.currentTime = 1.0 + i * 0.1;
      assert.equal(audio.play('fire', { distance: 0, angle: 0, pan: 0 }), true);
    }
    assert.equal(audio.context.hrtfPanners.length, hrtfBeforeSelf, 'player self-fire (distance < 2m) must allocate 0 HRTF PannerNodes');
    assert.equal(audio.context.panners.length, stereoBeforeSelf, 'centered player self-fire must allocate 0 StereoPannerNodes');

    // 2. Distant spatial threat in HRTF mode allocates directional PannerNode with rolloffFactor === 0 (single distance curve, no double attenuation)
    audio.context.currentTime = 3.0;
    const cue = computeSpatialCue({ x: 0, y: 18, z: 0, vx: 0, vz: 0 }, { x: 35, y: 18, z: -25, vx: -10, vz: 5 });
    assert.ok(cue.distance > 40 && cue.volume > 0.14 && cue.volume < 1, 'computeSpatialCue must compute single-curve distance volume');
    assert.equal(audio.play('enemyFire', cue), true);
    assert.ok(audio.context.hrtfPanners.length > hrtfBeforeSelf, 'distant spatial threat in HRTF mode uses PannerNode');
    const lastHrtf = audio.context.hrtfPanners[audio.context.hrtfPanners.length - 1];
    assert.equal(lastHrtf.rolloffFactor, 0, 'HRTF PannerNode must use rolloffFactor=0 so distance attenuation is applied once, matching sample layers');

    // 3. Clean Stereo mode eliminates HRTF PannerNodes globally while preserving StereoPannerNode
    audio.setSpatialMode('stereo');
    const hrtfBeforeStereo = audio.context.hrtfPanners.length;
    const stereoBeforeMode = audio.context.panners.length;
    audio.context.currentTime = 4.0;
    assert.equal(audio.play('enemyFire', cue), true);
    assert.equal(audio.context.hrtfPanners.length, hrtfBeforeStereo, 'Clean Stereo mode must allocate 0 HRTF PannerNodes');
    assert.ok(audio.context.panners.length > stereoBeforeMode, 'Clean Stereo mode must preserve StereoPannerNode panning');

    // 4. AcousticSampleBank._oneShots enforces 16-voice ceiling and protects priority>=2 survival alerts (sam_lock_alert, boss_horn)
    const dest = audio.context.createGain();
    const alertVoice = audio.samples.playOneShot('sam_lock_alert', dest, { volume: 0.8, priority: 2 });
    const bossVoice = audio.samples.playOneShot('boss_horn', dest, { volume: 0.85, priority: 2 });
    assert.ok(alertVoice && bossVoice);
    for (let i = 0; i < 25; i++) {
      audio.samples.playOneShot('cannon_shot', dest, { volume: 0.3, priority: 0 });
    }
    assert.ok(audio.samples._oneShots.size <= 16, `expected _oneShots.size <= 16, got ${audio.samples._oneShots.size}`);
    assert.equal(alertVoice.stopped, false, 'high-priority sam_lock_alert must NOT be stolen by low-priority cannon bursts');
    assert.equal(bossVoice.stopped, false, 'high-priority boss_horn must NOT be stolen by low-priority cannon bursts');

    audio.dispose();
  } finally {
    if (prevWindow === undefined) delete globalThis.window;
    else globalThis.window = prevWindow;
    globalThis.fetch = prevFetch;
    globalThis.AudioContext = prevAC;
  }
});

test('Slice 4 (SND-006, SND-021, SND-023, SND-025): Stingers pitch-lock 100% to mission scale, musicFamily drives 76-126 BPM suites + Hangar/Victory, and silence pockets enforce <=1.8s cap', async () => {
  const prevAC = globalThis.AudioContext;
  const BaseMock = createRichMockAudioContext({ withDecode: false });
  class PitchTrackingAC extends BaseMock {
    constructor() {
      super();
      this.oscillators = [];
    }
    createOscillator() {
      const o = super.createOscillator();
      this.oscillators.push(o);
      return o;
    }
  }
  globalThis.AudioContext = PitchTrackingAC;

  const freqToPitchClass = (hz) => ((Math.round(69 + 12 * Math.log2(hz / 440)) % 12) + 12) % 12;

  try {
    const audio = new AudioEngine();
    await audio.unlock();

    // 1. SND-006: Verify 100% of tonal stinger oscillator pitches belong to active biome pitch-class set
    const biomeCases = [
      { biome: 'harbor', stage: 0, expectedRootPc: 2 },     // D Dorian
      { biome: 'islands', stage: 2, expectedRootPc: 0 },    // C Minor (Afterlight)
      { biome: 'canyon', stage: 3, expectedRootPc: 5 },     // F Minor (Ember Ridge)
      { biome: 'snow', stage: 4, expectedRootPc: 4 },       // E Aeolian (Frostline)
      { biome: 'wildfire', stage: 7, expectedRootPc: 9 },   // A Minor (Wildfire Reach)
      { biome: 'volcano', stage: 9, expectedRootPc: 9 }     // A Minor (Stormbreak Caldera)
    ];
    const tonalCues = ['win', 'lose', 'cabinBoard', 'offloadChime', 'rescue', 'perfectRescue', 'campaignVictory'];

    let clock = 2.0;
    for (const bc of biomeCases) {
      audio.setMissionAudioProfile({ stage: bc.stage, biome: bc.biome });
      const harmony = getHarmonicContext(bc.biome, bc.stage);
      assert.equal(harmony.rootMidi % 12, bc.expectedRootPc, `expected root pitch class ${bc.expectedRootPc} for ${bc.biome}`);
      for (const cueName of tonalCues) {
        clock += 2.0;
        audio.context.currentTime = clock;
        const before = audio.context.oscillators.length;
        assert.equal(audio.play(cueName), true, `${cueName} should play on ${bc.biome}`);
        const spawned = audio.context.oscillators.slice(before);
        assert.ok(spawned.length > 0, `expected ${cueName} to spawn tonal oscillators`);
        for (const osc of spawned) {
          const pc = freqToPitchClass(osc.frequency.value);
          assert.ok(
            harmony.pitchClasses.has(pc),
            `${cueName} on ${bc.biome} spawned pitch class ${pc} (${osc.frequency.value.toFixed(2)} Hz) outside scale [${[...harmony.pitchClasses]}]`
          );
        }
      }
    }

    // 2. SND-023: Verify distinct BPM suites across Hangar (76 BPM), Glacial (78-86 BPM), Coastal (96 BPM), Afterlight (104 BPM), Canyon (110 BPM), and Caldera Finale (126 BPM)
    audio.setMissionAudioProfile({ mode: 'hangar' });
    const hangarBpm = audio.getActiveTempoBpm();
    audio.setMissionAudioProfile({ stage: 4, biome: 'snow' });
    const coldBpm = audio.getActiveTempoBpm();
    audio.setMissionAudioProfile({ stage: 0, biome: 'harbor' });
    const coastalBpm = audio.getActiveTempoBpm();
    audio.setMissionAudioProfile({ stage: 2, biome: 'islands' });
    const afterlightBpm = audio.getActiveTempoBpm();
    audio.setMissionAudioProfile({ stage: 3, biome: 'canyon' });
    const canyonBpm = audio.getActiveTempoBpm();
    audio.setMissionAudioProfile({ stage: 9, biome: 'volcano' });
    const finaleBpm = audio.getActiveTempoBpm();

    assert.equal(hangarBpm, 76);
    assert.ok(coldBpm >= 76 && coldBpm <= 88, `expected cold BPM 76..88, got ${coldBpm}`);
    assert.ok(coastalBpm > coldBpm && afterlightBpm > coastalBpm && canyonBpm > afterlightBpm && finaleBpm >= 124,
      `expected progressive tempo separation: cold=${coldBpm}, coastal=${coastalBpm}, afterlight=${afterlightBpm}, canyon=${canyonBpm}, finale=${finaleBpm}`);

    // 3. SND-021 & SND-025: Blackout surge triggers >=12 dB vacuum drop for ~1.2s; max hold hard-clamped <= 1.8s
    audio.context.currentTime = clock + 5.0;
    assert.equal(audio.play('blackoutSurge'), true);
    const blackoutDuck = audio.getDuckState();
    assert.ok(blackoutDuck.musicDb <= -12, `blackoutSurge must drop music >= 12 dB, got ${blackoutDuck.musicDb}`);
    assert.ok(blackoutDuck.ambienceDb <= -12, `blackoutSurge must drop ambience >= 12 dB, got ${blackoutDuck.ambienceDb}`);
    assert.ok(blackoutDuck.hold >= 1.0 && blackoutDuck.hold <= 1.8, `blackout hold must be 1.0..1.8s, got ${blackoutDuck.hold}`);

    // Guard against runaway silence pocket > 1.8s
    audio.triggerSilencePocket({ duration: 9.5, musicDb: -18, ambienceDb: -18 });
    assert.ok(audio.getDuckState().hold <= 1.8, 'silence pocket hold must never exceed 1.8s safety ceiling');

    audio.dispose();
  } finally {
    globalThis.AudioContext = prevAC;
  }
});
