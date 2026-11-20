import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { AudioEngine } from '../src/audio.js';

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

  const makeNode = (kind, extra = {}) => {
    const node = {
      kind,
      connected: [],
      connect(target) {
        this.connected.push(target);
        return target;
      },
      disconnect() {},
      start() {},
      stop() {},
      ...extra
    };
    return node;
  };

  class MockAudioContext {
    constructor() {
      this.state = 'running';
      this.currentTime = 1.0;
      this.sampleRate = 22050;
      this.destination = makeNode('destination');
      this.oscillators = [];
      this.filters = [];
      this.analysers = [];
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
        threshold: param(-19),
        knee: param(12),
        ratio: param(5),
        attack: param(0.006),
        release: param(0.2)
      });
    }
    createBiquadFilter() {
      const f = makeNode('filter', {
        type: 'lowpass',
        frequency: param(1000),
        Q: param(1)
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
      return makeNode('bufferSource', { buffer: null, loop: false });
    }
    createBuffer(channels, length, sampleRate) {
      const chData = Array.from({ length: channels }, () => new Float32Array(length));
      return {
        numberOfChannels: channels,
        length,
        sampleRate,
        getChannelData(c) {
          return chData[c];
        }
      };
    }
    createStereoPanner() {
      return makeNode('panner', { pan: param(0) });
    }
    createAnalyser() {
      const a = makeNode('analyser', {
        fftSize: 64,
        smoothingTimeConstant: 0.7,
        getByteFrequencyData(arr) {
          for (let i = 0; i < arr.length; i++) arr[i] = 110;
        }
      });
      this.analysers.push(a);
      return a;
    }
  }

  return MockAudioContext;
}

test('Phase 2 Audio: physical BVI rotor slap telemetry & 16-band spectrum work even before Web Audio unlock', () => {
  const audio = new AudioEngine();
  audio.setRotor({
    speed: 0.4,
    boost: false,
    active: true,
    altitude: 22,
    climb: 0,
    bankRate: 0,
    surface: 'dust'
  });
  audio.update(0.032);
  const calmBvi = audio.getTelemetry().bviIntensity;

  // Descending through own rotor wake + hard banking triggers intense Blade-Vortex Interaction (BVI)
  audio.setRotor({
    speed: 0.75,
    boost: true,
    active: true,
    altitude: 9,
    climb: -6.5,
    bankRate: 4.8,
    surface: 'roof',
    winching: true,
    winchLoad: 0.8
  });
  audio.update(0.032);
  const loaded = audio.getTelemetry();
  assert.ok(loaded.bviIntensity > calmBvi + 0.35, `Expected BVI intensity to spike under wake descent & bank (${loaded.bviIntensity} vs ${calmBvi})`);
  assert.ok(loaded.subBass > 0.35, 'Expected sub-bass telemetry to be active');
  assert.ok(loaded.winchHum > 0.7, 'Expected winch cable load hum telemetry to reflect winchLoad');

  const spec = audio.getSpectrum();
  assert.equal(spec.length, 16);
  assert.ok(spec.some((v) => v > 0.15), 'Expected 16-band spectrum to contain non-zero energy during flight');
  audio.dispose();
});

test('Phase 2 Audio: directional visual-sound impulses classify blast, threat, and sonar bearings and decay cleanly', () => {
  const audio = new AudioEngine();
  // Headless play() still returns false before unlock, but records visual-sound impulses for HUD synesthesia
  const played = audio.play('explosion', { angle: 0.75, pan: 0.6, distance: 35, doppler: 1.15, intensity: 1 });
  assert.equal(played, false);
  audio.update(0.02);
  audio.recordImpulse('samLock', { angle: -1.1, pan: -0.8, distance: 42, doppler: 1.28, intensity: 0.9, force: true });
  audio.recordImpulse('beaconPing', { angle: 0.1, pan: 0.08, distance: 55, volume: 0.7, intensity: 0.6, force: true });

  const impulses = audio.getDirectionalImpulses();
  assert.equal(impulses.length, 3);
  assert.equal(impulses[0].kind, 'blast');
  assert.equal(impulses[1].kind, 'threat');
  assert.equal(impulses[2].kind, 'sonar');
  assert.ok(Math.abs(impulses[0].angle - 0.75) < 1e-5);
  assert.ok(Math.abs(impulses[1].doppler - 1.28) < 1e-5);

  // Advance past TTL and verify pruning
  for (let i = 0; i < 10; i++) audio.update(0.1);
  assert.equal(audio.getDirectionalImpulses().length, 0);
  audio.dispose();
});

test('Phase 2 Audio: Web Audio graph wires AnalyserNode, BVI slap modulator, tail-rotor harmonic, distance air-absorption low-pass, and Doppler shift', async () => {
  const prevAudioCtx = globalThis.AudioContext;
  globalThis.AudioContext = createMockAudioContext();
  try {
    const audio = new AudioEngine();
    const unlocked = await audio.unlock();
    assert.equal(unlocked, true);
    assert.ok(audio.analyser, 'Expected AnalyserNode to be created in audio graph');
    assert.ok(audio._rotor.bviOsc && audio._rotor.bviFilter && audio._rotor.bviGain, 'Expected continuous BVI vortex-slap nodes in rotor graph');
    assert.ok(audio._rotor.tailOsc && audio._rotor.tailFilter && audio._rotor.tailGain, 'Expected tail-rotor harmonic nodes in rotor graph');

    audio.setRotor({ speed: 0.8, boost: true, active: true, altitude: 8, climb: -5, bankRate: 4.5, surface: 'canyon', winching: true, winchLoad: 0.6 });
    audio.update(0.032);
    assert.ok(audio._rotor.bviGain.gain.value > 0.015, 'Expected BVI slap gain to open under steep descent and bank');
    assert.ok(audio._rotor.tailGain.gain.value > 0.015, 'Expected tail-rotor harmonic gain to respond to yaw/bank load');

    const oscCountBefore = audio.context.oscillators.length;
    const filterCountBefore = audio.context.filters.length;
    const ok = audio.play('samLock', { distance: 110, doppler: 1.3, urgency: 0.5, pan: 0.4 });
    assert.equal(ok, true);
    const newOscs = audio.context.oscillators.slice(oscCountBefore);
    const newFilters = audio.context.filters.slice(filterCountBefore);
    assert.ok(newOscs.length >= 2, 'Expected samLock to spawn tone oscillators');
    // Base freq for urgency=0.5 is 1080 + 0.5*740 = 1450 Hz; with doppler=1.3 it shifts to 1885 Hz
    assert.ok(Math.abs(newOscs[0].frequency.value - 1450 * 1.3) < 2, `Expected Doppler-shifted frequency ~1885 Hz, got ${newOscs[0].frequency.value}`);
    // Distance=110m attaches an air-absorption low-pass filter (< 5000 Hz)
    assert.ok(newFilters.some((f) => f.type === 'lowpass' && f.frequency.value < 5000), 'Expected distant sound to apply air-absorption low-pass cutoff');
    audio.dispose();
  } finally {
    globalThis.AudioContext = prevAudioCtx;
  }
});

test('Phase 2 HUD: index.html and flight-hud.css include cockpit acoustic equalizer and 360-degree polar waveform ring', () => {
  const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const css = fs.readFileSync(new URL('../src/flight-hud.css', import.meta.url), 'utf8');
  assert.ok(html.includes('id="acoustic-eq"'), 'Expected #acoustic-eq in index.html');
  assert.ok(html.includes('id="acoustic-eq-canvas"'), 'Expected #acoustic-eq-canvas in index.html');
  assert.ok(html.includes('id="acoustic-ring"'), 'Expected #acoustic-ring in index.html');
  assert.ok(css.includes('#hud .acoustic-eq'), 'Expected .acoustic-eq styling in flight-hud.css');
  assert.ok(css.includes('#hud #acoustic-ring'), 'Expected #acoustic-ring styling in flight-hud.css');
});
