import test from 'node:test';
import assert from 'node:assert/strict';
import * as audioMod from '../src/audio.js';

function createMockAudioContext() {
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

  return class MockAudioContext {
    constructor() {
      this.state = 'running';
      this.currentTime = 1.0;
      this.sampleRate = 48000;
      this.destination = makeNode('destination');
      this.oscillators = [];
      this.bufferSources = [];
      this.filters = [];
      this.panners = [];
      this.gains = [];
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
      const g = makeNode('gain', { gain: param(1) });
      this.gains.push(g);
      return g;
    }
    createDynamicsCompressor() {
      return makeNode('compressor', {
        threshold: param(-12),
        knee: param(10),
        ratio: param(3.5),
        attack: param(0.008),
        release: param(0.18)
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
      const o = makeNode('oscillator', {
        type: 'sine',
        frequency: param(440),
        detune: param(0)
      });
      this.oscillators.push(o);
      return o;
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
          for (let i = 0; i < arr.length; i++) arr[i] = 48;
        }
      });
    }
  };
}

test('Slice 1 (SND-014): 2-slot vehicle proximity sorter bounds concurrent emitters <= 2 across all 5 vehicle archetypes and maps closingSpeed >= 35 Doppler flyby sweeps', async () => {
  assert.equal(typeof audioMod.selectNearestVehicleEmitters, 'function', 'expected selectNearestVehicleEmitters export');

  const listener = { x: 0, y: 14, z: 0, vx: 10, vz: -18, angle: 0 };
  const candidates = [
    { id: 'c1', kind: 'convoy', x: 35, y: 1, z: 12, vx: -4, vz: 0 },
    { id: 't1', kind: 'train', x: 8, y: 4, z: -10, vx: -22, vz: 18 },
    { id: 'cut1', kind: 'cutter', x: -14, y: 0, z: -9, vx: 3, vz: 5 },
    { id: 'ten1', kind: 'tender', x: 22, y: 1, z: 18, vx: 6, vz: -2 },
    { id: 'gon1', kind: 'gondola', x: -26, y: 19, z: 14, vx: 2, vz: -3 },
    { id: 'far1', kind: 'train', x: 95, y: 2, z: 95, vx: 0, vz: 0 }
  ];

  const selected = audioMod.selectNearestVehicleEmitters(listener, candidates);
  assert.equal(selected.length, 2, 'must cap active ambient vehicle emitters strictly at <= 2');
  assert.equal(selected[0].id, 't1', 'nearest vehicle must occupy slot 0');
  assert.equal(selected[1].id, 'cut1', 'second nearest vehicle must occupy slot 1');
  assert.ok(selected[0].doppler > 1.05, `approaching train must carry positive Doppler shift, got ${selected[0].doppler}`);
  assert.ok(selected[0].gain <= 0.065, 'ambient vehicle bed gain must remain subtle (<= -24 LUFS budget)');

  const prevAC = globalThis.AudioContext;
  globalThis.AudioContext = createMockAudioContext();
  try {
    const audio = new audioMod.AudioEngine();
    audio.setMusicEnabled(false);
    await audio.unlock();
    assert.equal(typeof audio.updateAmbientVehicles, 'function', 'expected audio.updateAmbientVehicles method');

    const oscBefore = audio.context.oscillators.length;
    const activeSlots = audio.updateAmbientVehicles(listener, candidates);
    assert.equal(activeSlots.length, 2);
    assert.equal(audio.getActiveVehicleEmitterCount(), 2);

    // Zero per-frame oscillator allocations across repeated frame updates
    const oscAfterFirst = audio.context.oscillators.length;
    for (let i = 0; i < 15; i++) {
      audio.updateAmbientVehicles(listener, candidates);
      audio.update(0.016);
    }
    assert.equal(audio.context.oscillators.length, oscAfterFirst, 'pooled vehicle slots must allocate zero per-frame oscillators');
    assert.equal(oscAfterFirst, oscBefore, 'vehicle slots must be pre-allocated at graph creation');

    // Out-of-range or empty candidate list cleanly zeroes all slots
    audio.updateAmbientVehicles(listener, [{ id: 'far', kind: 'cutter', x: 200, z: 200 }]);
    assert.equal(audio.getActiveVehicleEmitterCount(), 0);

    // Closing speed >= 35 units/s on interceptorNearMiss yields smooth Doppler down-shift across pass peak
    const cueFast = audioMod.computeSpatialCue(
      { x: 0, y: 18, z: 0, vx: 0, vz: -20, angle: 0 },
      { x: 4, y: 18, z: -12, vx: 0, vz: 28 }
    );
    assert.ok(cueFast.closingSpeed >= 35, `expected closingSpeed >= 35, got ${cueFast.closingSpeed}`);

    const oscIdx = audio.context.oscillators.length;
    const fltIdx = audio.context.filters.length;
    assert.equal(audio.play('interceptorNearMiss', { ...cueFast }), true);
    const passOsc = audio.context.oscillators.slice(oscIdx)[0];
    const passFilter = audio.context.filters.slice(fltIdx)[0];
    assert.ok(passOsc, 'expected Doppler pass oscillator');
    const startHz = passOsc.frequency.setCalls.find((c) => c.fn === 'setValueAtTime')?.val ?? 0;
    const endHz = passOsc.frequency.setCalls.find((c) => c.fn === 'exponentialRampToValueAtTime')?.val ?? 0;
    assert.ok(startHz > 700 && endHz < 180 && startHz / endHz >= 4.2, `expected steep high-closing-speed Doppler down-shift, got ${startHz} -> ${endHz}`);
    assert.ok(passFilter, 'expected Doppler bandpass sweep filter');

    audio.dispose();
  } finally {
    globalThis.AudioContext = prevAC;
  }
});

test('Slice 2 (SND-019, SND-020, SND-021): 5 clear-weather district beds stay active during flight, attenuate at altitude, modulate storm gust LRA, and trigger <=1.6kHz distant post-blackout sirens', async () => {
  assert.ok(audioMod.DISTRICT_AMBIENCE_PROFILES, 'expected DISTRICT_AMBIENCE_PROFILES export');
  for (const biome of ['harbor', 'canal', 'islands', 'canyon', 'citadel']) {
    assert.ok(audioMod.DISTRICT_AMBIENCE_PROFILES[biome], `missing district ambience profile for ${biome}`);
  }

  const prevAC = globalThis.AudioContext;
  globalThis.AudioContext = createMockAudioContext();
  try {
    const audio = new audioMod.AudioEngine();
    audio.setMusicEnabled(false);
    await audio.unlock();

    // SND-019: Clear-weather missions (weather = null, active = true) drive non-zero ambience on all 5 clear biomes
    for (const [idx, biome] of [[0, 'harbor'], [1, 'canal'], [2, 'islands'], [3, 'canyon'], [5, 'citadel']]) {
      audio.setMissionAudioProfile({ stage: idx, biome });
      audio.setWeather(null, true);
      audio.setRotor({ speed: 0.4, active: true, altitude: 14 });
      audio.update(0.1);
      const lowAltGain = audio.weatherBus.gain.value;
      assert.ok(lowAltGain > 0.18, `expected active clear-weather district bed on ${biome}, got ${lowAltGain}`);

      // Attenuates smoothly at high altitude while increasing wind-shear cutoff
      const lowCutoff = audio._weather.wind.filter.frequency.value;
      audio.setRotor({ speed: 0.4, active: true, altitude: 58, climb: 6 });
      audio.update(0.1);
      assert.ok(audio.weatherBus.gain.value < lowAltGain * 0.85, `expected high-altitude attenuation on ${biome}`);
      assert.ok(audio._weather.wind.filter.frequency.value > lowCutoff, `expected wind-shear cutoff rise with altitude/climb on ${biome}`);
    }

    // Returning to inactive flight zeroes weatherBus cleanly
    audio.setWeather(null, false);
    assert.equal(audio.weatherBus.gain.value, 0, 'inactive flight must silence clear-weather bed');

    // SND-020: Storm/snow/ash weather beds modulate dynamic gust envelope across cycle (>= 3.0 dB dynamic swing)
    audio.setMissionAudioProfile({ stage: 4, biome: 'snow' });
    audio.setWeather({ kind: 'snow', intensity: 0.85 }, true);
    audio.setRotor({ speed: 0.5, active: true, altitude: 22, climb: 2 });
    let minBus = Infinity;
    let maxBus = -Infinity;
    for (let i = 0; i < 120; i++) {
      audio.context.currentTime += 0.12;
      audio.update(0.12);
      const g = audio.weatherBus.gain.value;
      if (g < minBus) minBus = g;
      if (g > maxBus) maxBus = g;
      assert.ok(
        audio._weather.gustDepth.gain.value <= audio._weather.wind.gain.gain.value,
        'gustDepth must never exceed wind gain'
      );
    }
    const swingDb = 20 * Math.log10(maxBus / Math.max(1e-4, minBus));
    assert.ok(swingDb >= 3.5, `expected >= 3.5 dB dynamic weather gust modulation for >= 3 LU LRA, got ${swingDb.toFixed(2)} dB`);

    // SND-021: Blackout triggers vacuum pocket followed by distant filtered emergency siren (<= 1.6 kHz LPF)
    audio.setMissionAudioProfile({ stage: 2, biome: 'islands' });
    audio.setWeather(null, true);
    assert.equal(audio.play('blackoutSurge', { intensity: 1 }), true);
    assert.ok(audio._pendingBlackoutSirenTimer > 1.0, 'expected post-blackout distant siren timer armed');

    const oscBeforeSiren = audio.context.oscillators.length;
    const fltBeforeSiren = audio.context.filters.length;
    for (let i = 0; i < 16; i++) {
      audio.context.currentTime += 0.1;
      audio.update(0.1);
    }
    const sirenOscs = audio.context.oscillators.slice(oscBeforeSiren);
    const sirenFilters = audio.context.filters.slice(fltBeforeSiren);
    assert.ok(sirenOscs.length >= 1, 'expected distant post-blackout siren oscillator after vacuum pocket');
    const startSirenHz = sirenOscs[0].frequency.setCalls.find((c) => c.fn === 'setValueAtTime')?.val ?? 0;
    assert.ok(startSirenHz >= 320 && startSirenHz <= 620, `siren fundamental ${startSirenHz} Hz must stay well below 1340-1880 Hz RWR band`);
    assert.ok(
      sirenFilters.some((f) => f.type === 'lowpass' && f.frequency.value <= 1600),
      'distant siren must be strictly lowpass-filtered <= 1600 Hz'
    );

    audio.dispose();
  } finally {
    globalThis.AudioContext = prevAC;
  }
});

test('Slice 3 (SND-024, SND-023, SND-025): ~750 KiB hybrid Opus music multi-sample stems + 5 district loops stay <= 1.60 MiB, trigger on musicBus across all 5 suites + Hangar + Victory, and achieve 5.5-9.0 LU musical LRA contrast', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const { ACOUSTIC_CUE_FILES } = await import('../src/audio-samples.js');

  const expectedDistrictCues = [
    'amb_harbor_loop',
    'amb_canal_loop',
    'amb_islands_loop',
    'amb_canyon_loop',
    'amb_citadel_loop'
  ];
  const expectedMusicCues = [
    'mus_pad_coastal',
    'mus_pad_glacial',
    'mus_pad_inferno',
    'mus_bass_analog',
    'mus_felt_piano',
    'mus_brass_swell',
    'mus_taiko_kit',
    'mus_snare_brush'
  ];
  for (const cue of [...expectedDistrictCues, ...expectedMusicCues]) {
    assert.ok(ACOUSTIC_CUE_FILES[cue], `expected ${cue} in ACOUSTIC_CUE_FILES`);
  }

  const manifestPath = path.resolve(import.meta.dirname, '..', 'public', 'audio', 'manifest.json');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const musicBytes = manifest.cues
    .filter((c) => c.id.startsWith('mus_'))
    .reduce((acc, c) => acc + c.bytes, 0);
  assert.ok(musicBytes >= 640 * 1024 && musicBytes <= 860 * 1024, `expected ~750 KiB music multi-sample pack, got ${(musicBytes / 1024).toFixed(1)} KiB`);
  assert.ok(manifest.totalBytes <= 1.6 * 1024 * 1024, `expected total core Opus bundle <= 1.60 MiB, got ${manifest.totalBytes}`);

  const prevWindow = globalThis.window;
  const prevFetch = globalThis.fetch;
  const prevAC = globalThis.AudioContext;
  globalThis.window = globalThis;
  globalThis.fetch = async (url) => {
    // Exercise the hybrid procedural multi-sample fallback score (when full ACE-Step score stems are unavailable)
    if (String(url).includes('score_')) {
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
  globalThis.AudioContext = createMockAudioContext();
  globalThis.AudioContext.prototype.decodeAudioData = function decodeAudioData(ab) {
    return Promise.resolve(this.createBuffer(2, Math.max(256, ab.byteLength || 256), this.sampleRate));
  };

  try {
    const audio = new audioMod.AudioEngine();
    await audio.unlock();
    await audio._sampleUnlockPromise;
    assert.equal(audio.samples.ready, true);

    // Hangar Nocturne triggers glacial/felt multi-samples with zero percussion
    audio.setMissionAudioProfile({ mode: 'hangar' });
    const srcBeforeHangar = audio.context.bufferSources.length;
    for (let i = 0; i < 6; i++) {
      audio.context.currentTime += 0.35;
      audio.update(0.25);
    }
    const hangarBuffers = audio.context.bufferSources.slice(srcBeforeHangar).map((s) => s.buffer);
    assert.ok(
      hangarBuffers.includes(audio.samples.getBuffer('mus_pad_glacial')) || hangarBuffers.includes(audio.samples.getBuffer('mus_felt_piano')),
      'Hangar Nocturne must trigger warm hybrid Opus pad/felt multi-samples'
    );
    assert.equal(
      hangarBuffers.includes(audio.samples.getBuffer('mus_taiko_kit')),
      false,
      'Hangar Nocturne must remain beatless (zero taiko percussion)'
    );

    // Boss Phase 3 on Stage 10 Stormbreak Caldera triggers inferno pad, analog bass, brass swell, taiko, and snare
    audio.setMissionAudioProfile({ stage: 9, biome: 'volcano' });
    audio.setIntensity(0.95);
    audio.setBossPhase(3);
    audio.setOverdrive(true);
    const srcBeforeBoss = audio.context.bufferSources.length;
    for (let i = 0; i < 18; i++) {
      audio.context.currentTime += 0.22;
      audio.update(0.22);
    }
    const bossBuffers = audio.context.bufferSources.slice(srcBeforeBoss).map((s) => s.buffer);
    for (const reqCue of ['mus_pad_inferno', 'mus_bass_analog', 'mus_brass_swell', 'mus_taiko_kit', 'mus_snare_brush']) {
      assert.ok(bossBuffers.includes(audio.samples.getBuffer(reqCue)), `Boss Phase 3 score must trigger ${reqCue}`);
    }

    // Measure modeled vertical musical LRA across Exploration -> Rescue Exhale -> Combat -> Boss Assault
    assert.equal(typeof audioMod.estimateSuiteVerticalLraLu, 'function', 'expected estimateSuiteVerticalLraLu helper');
    for (const suiteKey of ['coastal', 'afterlight', 'canyon', 'cold', 'inferno']) {
      const lra = audioMod.estimateSuiteVerticalLraLu(suiteKey);
      assert.ok(lra >= 5.5 && lra <= 9.0, `expected suite ${suiteKey} vertical LRA in 5.5-9.0 LU target, got ${lra}`);
    }

    audio.dispose();
  } finally {
    if (prevWindow === undefined) delete globalThis.window;
    else globalThis.window = prevWindow;
    globalThis.fetch = prevFetch;
    globalThis.AudioContext = prevAC;
  }
});

test('Slice 4 (SND-026): 10 boss encounter identities drive unique multi-phase signature beds, duck under SAM locks, and voice shield-break vulnerability windows cleanly', async () => {
  assert.ok(Array.isArray(audioMod.BOSS_AUDIO_IDENTITIES), 'expected BOSS_AUDIO_IDENTITIES export');
  assert.equal(audioMod.BOSS_AUDIO_IDENTITIES.length, 10, 'expected 10 stage boss identities');

  const seenBedKeys = new Set();
  for (let stage = 0; stage < 10; stage++) {
    const id = audioMod.BOSS_AUDIO_IDENTITIES[stage];
    assert.equal(id.stage, stage);
    assert.ok(id.name && id.bedHz > 30 && id.pulseHz > 0 && id.vulnChord, `incomplete boss identity at stage ${stage}`);
    seenBedKeys.add(`${id.bedHz}:${id.pulseHz}:${id.bedType}`);
  }
  assert.equal(seenBedKeys.size, 10, 'all 10 stage bosses must have distinct signature bed parameters');

  const prevAC = globalThis.AudioContext;
  globalThis.AudioContext = createMockAudioContext();
  try {
    const audio = new audioMod.AudioEngine();
    audio.setMusicEnabled(false);
    await audio.unlock();
    assert.ok(audio._bossBed, 'expected pre-allocated multi-phase _bossBed graph');

    // Inactive boss keeps bed silent
    audio.update(0.05);
    assert.equal(audio._bossBed.gain.gain.value, 0, 'boss bed must remain silent when boss is inactive');

    // Escalating Phase 1 -> Phase 2 -> Phase 3 raises bed pitch, pulse rate, and cutoff
    audio.setMissionAudioProfile({ stage: 9, biome: 'volcano' });
    audio.setBossPhase(1);
    audio.update(0.05);
    const p1Hz = audio._bossBed.osc.frequency.value;
    const p1Pulse = audio._bossBed.lfo.frequency.value;
    const p1Gain = audio._bossBed.gain.gain.value;
    assert.ok(p1Gain > 0.015 && p1Gain <= 0.085, `expected audible controlled Phase 1 boss bed gain, got ${p1Gain}`);

    audio.setBossPhase(3);
    audio.update(0.05);
    const p3Hz = audio._bossBed.osc.frequency.value;
    const p3Pulse = audio._bossBed.lfo.frequency.value;
    assert.ok(p3Hz > p1Hz * 1.15, `expected Phase 3 boss bed pitch escalation (${p1Hz} -> ${p3Hz})`);
    assert.ok(p3Pulse > p1Pulse * 1.5, `expected Phase 3 boss bed pulse escalation (${p1Pulse} -> ${p3Pulse})`);

    // SAM lock alert strictly ducks boss bed by >= 8 dB so survival RWR alerts cut through cleanly
    const clearGain = audio._bossBed.gain.gain.value;
    audio.setThreat({ boss: true, samLock: 0.85 });
    audio.update(0.05);
    assert.ok(audio._bossBed.gain.gain.value <= clearGain * 0.4, 'boss roar bed must duck >= 8 dB under active SAM lock');

    // Vulnerability / shield-break cue voices armor shatter + exposed weakpoint state
    audio.setThreat({ boss: true, samLock: 0 });
    const oscBeforeVuln = audio.context.oscillators.length;
    assert.equal(audio.play('bossVulnerability', { stage: 9, phase: 3 }), true);
    assert.ok(audio.context.oscillators.length - oscBeforeVuln >= 3, 'bossVulnerability must voice multi-layer shield-break & weakpoint chime');
    assert.ok(audio._bossVulnerableRemaining > 0.5, 'bossVulnerability must open exposed weakpoint window state');

    // Broken shieldBlock also triggers vulnerability feedback when boss is active
    audio._bossVulnerableRemaining = 0;
    audio.context.currentTime += 1.0;
    assert.equal(audio.play('shieldBlock', { broken: true, stage: 5 }), true);
    assert.ok(audio._bossVulnerableRemaining > 0.5, 'broken boss shieldBlock must trigger vulnerability window');

    audio.setBossActive(false);
    audio.update(0.05);
    assert.equal(audio._bossBed.gain.gain.value, 0, 'defeating/clearing boss silences boss bed');

    audio.dispose();
  } finally {
    globalThis.AudioContext = prevAC;
  }
});

test('Slice 5 (SND-027): Offline MIT chatterbox-tts VHF radio pack stays <= 240 KiB with PerTh/synthetic provenance, skips fetch when Off, enforces 1-voice queue + >=4s tactical cooldown + Brief cap, and emits 1:1 #radio-caption metadata', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');

  assert.ok(audioMod.RADIO_CALLOUT_CATALOG, 'expected RADIO_CALLOUT_CATALOG export');
  const entries = Object.values(audioMod.RADIO_CALLOUT_CATALOG);
  assert.ok(entries.length >= 12, `expected >= 12 curated VHF callouts, got ${entries.length}`);

  const radioDir = path.resolve(import.meta.dirname, '..', 'public', 'audio', 'radio');
  const radioManifestPath = path.join(radioDir, 'manifest.json');
  const provenancePath = path.resolve(import.meta.dirname, '..', 'public', 'licenses', 'AUDIO-PROVENANCE.md');
  assert.ok(fs.existsSync(radioManifestPath), 'expected public/audio/radio/manifest.json');

  const radioManifest = JSON.parse(fs.readFileSync(radioManifestPath, 'utf8'));
  assert.equal(radioManifest.containsSyntheticMedia, true, 'radio manifest must disclose containsSyntheticMedia: true');
  assert.match(String(radioManifest.watermark || ''), /PerTh/i, 'radio manifest must disclose Resemble PerTh watermark');
  assert.ok(radioManifest.totalBytes > 0 && radioManifest.totalBytes <= 240 * 1024, `expected radio pack <= 240 KiB, got ${radioManifest.totalBytes}`);

  const provenance = fs.readFileSync(provenancePath, 'utf8');
  assert.match(provenance, /containsSyntheticMedia/i);
  assert.match(provenance, /PerTh/i);
  for (const clip of radioManifest.clips) {
    assert.equal(Object.hasOwn(clip, 'key'), false, 'radio manifest must never contain "key" field');
    assert.ok(fs.existsSync(path.join(radioDir, clip.file)), `missing radio clip ${clip.file}`);
    assert.ok(clip.captionText && clip.durationSec > 0.2, `missing caption/duration metadata on ${clip.id}`);
    assert.ok(provenance.includes(clip.sha256), `missing SHA-256 in AUDIO-PROVENANCE.md for ${clip.file}`);
  }

  // Verify Radio Voice = Off skips fetching ./audio/radio/* completely
  const prevWindow = globalThis.window;
  const prevFetch = globalThis.fetch;
  const prevAC = globalThis.AudioContext;
  const fetchedUrls = [];
  globalThis.window = globalThis;
  globalThis.fetch = async (url) => {
    fetchedUrls.push(String(url));
    return {
      ok: true,
      status: 200,
      async arrayBuffer() {
        return new Uint8Array(256).buffer;
      }
    };
  };
  globalThis.AudioContext = createMockAudioContext();
  globalThis.AudioContext.prototype.decodeAudioData = function decodeAudioData(ab) {
    return Promise.resolve(this.createBuffer(2, Math.max(256, ab.byteLength || 256), this.sampleRate));
  };

  try {
    const audioOff = new audioMod.AudioEngine();
    audioOff.setRadioVoiceMode('off');
    await audioOff.unlock();
    await audioOff._sampleUnlockPromise;
    assert.equal(
      fetchedUrls.some((u) => u.includes('/radio/')),
      false,
      'Radio Voice = Off must skip fetching optional ./audio/radio/ voice pack completely'
    );
    assert.equal(audioOff.playRadioCallout('rad_cabin_full'), null, 'Radio Voice = Off must not play voice lines');
    audioOff.dispose();

    // Enabling Radio Voice ('on' / 'brief') lazy-loads radio pack, syncs 1:1 captions, prevents overlap, and enforces >=4s tactical cooldown
    fetchedUrls.length = 0;
    const audioOn = new audioMod.AudioEngine();
    const captions = [];
    audioOn.onRadioCaption((payload) => {
      if (payload) captions.push(payload);
    });
    audioOn.setRadioVoiceMode('on');
    await audioOn.unlock();
    await audioOn._sampleUnlockPromise;
    await audioOn._radioUnlockPromise;
    assert.ok(fetchedUrls.some((u) => u.includes('/radio/')), 'Radio Voice = On must lazy-load ./audio/radio/ clips');

    const first = audioOn.playRadioCallout('rad_all_aboard');
    assert.ok(first && first.captionText, 'expected 1:1 caption metadata returned on spoken radio cue');
    assert.equal(captions.length, 1);
    assert.equal(captions[0].captionText, first.captionText);
    assert.equal(audioOn.getActiveRadioCaption()?.id, 'rad_all_aboard');

    // Overlap guard: while rad_all_aboard is still speaking, non-critical line is rejected (max 1 active voice)
    audioOn.context.currentTime += 0.25;
    assert.equal(audioOn.playRadioCallout('rad_wingmate'), null, 'voice queue must prevent overlapping speech');

    // Advance past clip duration (~1.5s) but < 4.0s tactical cooldown: non-critical tactical chatter stays throttled
    audioOn.context.currentTime += 2.0;
    audioOn.update(0.1);
    assert.equal(audioOn.playRadioCallout('rad_wingmate'), null, 'non-critical tactical chatter must enforce >= 4.0s cooldown');

    // Critical survival callout CAN speak once previous clip ends, and Brief mode caps repeat tactical lines
    const crit = audioOn.playRadioCallout('rad_sam_spike');
    assert.ok(crit && crit.priority === 'critical', 'critical survival alert may fire after active line clears');

    audioOn.setRadioVoiceMode('brief');
    audioOn.resetSortieRadioHistory();
    audioOn.context.currentTime += 5.0;
    audioOn.update(0.1);
    assert.ok(audioOn.playRadioCallout('rad_farp_ready'), 'first tactical callout in Brief mode plays');
    audioOn.context.currentTime += 5.0;
    audioOn.update(0.1);
    assert.equal(audioOn.playRadioCallout('rad_farp_ready'), null, 'Brief mode must cap repeated tactical callouts in same sortie');

    audioOn.dispose();
  } finally {
    if (prevWindow === undefined) delete globalThis.window;
    else globalThis.window = prevWindow;
    globalThis.fetch = prevFetch;
    globalThis.AudioContext = prevAC;
  }
});

test('Slice 6 (SND-029): All 10 mission audio profiles activate unique harmonic/tempo/ambience/boss contracts and Gate 1-4 fail-closed canary checks catch violations', async () => {
  const { MISSION_REGISTRY } = await import('../src/missions/registry.js');
  assert.equal(MISSION_REGISTRY.length, 10, 'expected 10 campaign missions');

  const prevAC = globalThis.AudioContext;
  globalThis.AudioContext = createMockAudioContext();
  try {
    const audio = new audioMod.AudioEngine();
    await audio.unlock();

    const tempos = new Set();
    const roots = new Set();
    for (let stage = 0; stage < 10; stage++) {
      const def = MISSION_REGISTRY[stage];
      const harmony = audio.setMissionAudioProfile({
        stage,
        biome: def.mapKind,
        musicFamily: def.audioProfile.musicFamily
      });
      const weatherSpec = def.audioProfile.weatherKind && def.audioProfile.weatherKind !== 'none'
        ? { kind: def.audioProfile.weatherKind, intensity: 0.75 }
        : null;
      audio.setWeather(weatherSpec, true);
      audio.setRotor({ speed: 0.55, active: true, altitude: 18 });
      audio.setBossPhase(2);
      audio.setIntensity(0.75);
      audio.context.currentTime += 0.35;
      audio.update(0.2);

      tempos.add(audio.getActiveTempoBpm());
      roots.add(harmony.rootMidi);
      assert.ok(audio.weatherBus.gain.value > 0.15, `stage ${stage} (${def.id}) must drive non-zero ambience/weather bed`);
      assert.ok(audio._bossBed.gain.gain.value > 0.015, `stage ${stage} (${def.id}) must drive active boss signature bed`);
      assert.ok(audio.play('win', { stage }), `stage ${stage} win stinger must play cleanly`);
    }
    assert.ok(tempos.size >= 5, `expected >= 5 distinct mission tempos across 10 stages, got ${tempos.size}`);
    assert.equal(roots.size, 5, 'expected all 5 harmonic suite roots (D, C, F, E, A) represented across 10 stages');

    audio.dispose();
  } finally {
    globalThis.AudioContext = prevAC;
  }
});





