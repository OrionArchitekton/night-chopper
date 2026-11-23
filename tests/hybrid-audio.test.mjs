import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { AudioEngine } from '../src/audio.js';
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

  // Verify zero banned long dashes across all WP-07 files
  const wp07Files = [
    'dev/audio_bake/build_acoustic_bank.py',
    'public/audio/manifest.json',
    'public/licenses/AUDIO-PROVENANCE.md',
    'src/audio-samples.js',
    'src/audio.js',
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

    // Verify midrange de-masking parametric notch (~520 Hz, negative Q gain) on rotor/weather bed
    assert.ok(audio.ambienceDeMaskFilter, 'expected midrange de-masking filter');
    assert.equal(audio.ambienceDeMaskFilter.type, 'peaking');
    assert.ok(Math.abs(audio.ambienceDeMaskFilter.frequency.value - 520) <= 25);
    assert.ok(audio.ambienceDeMaskFilter.Q.value > 0.5);
    assert.ok(audio.ambienceDeMaskFilter.gain.value < -2.0, 'expected negative dB gain cut on ~520 Hz notch');
    assert.ok(audio.rotorBus.connected.includes(audio.ambienceDeMaskFilter));
    assert.ok(audio.weatherBus.connected.includes(audio.ambienceDeMaskFilter));
    assert.ok(audio.ambienceDeMaskFilter.connected.includes(audio.ambienceDuckGain));
    assert.ok(audio.ambienceDuckGain.connected.includes(audio.ambienceBus));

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

    audio.dispose();
  } finally {
    if (prevWindow === undefined) delete globalThis.window;
    else globalThis.window = prevWindow;
    globalThis.fetch = prevFetch;
    globalThis.AudioContext = prevAC;
  }
});
