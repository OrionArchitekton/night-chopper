import test from 'node:test';
import assert from 'node:assert/strict';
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

  const makeNode = (kind, extra = {}) => ({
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
  });

  return class MockAudioContext {
    constructor() {
      this.state = 'running';
      this.currentTime = 1.0;
      this.sampleRate = 22050;
      this.destination = makeNode('destination');
    }
    resume() { this.state = 'running'; return Promise.resolve(); }
    close() { this.state = 'closed'; return Promise.resolve(); }
    createGain() { return makeNode('gain', { gain: param(1) }); }
    createDynamicsCompressor() {
      return makeNode('compressor', {
        threshold: param(-14),
        knee: param(14),
        ratio: param(6),
        attack: param(0.004),
        release: param(0.16)
      });
    }
    createBiquadFilter() { return makeNode('filter', { type: 'lowpass', frequency: param(1000), Q: param(1) }); }
    createOscillator() { return makeNode('oscillator', { type: 'sine', frequency: param(440), detune: param(0) }); }
    createBufferSource() { return makeNode('bufferSource', { buffer: null, loop: false }); }
    createStereoPanner() { return makeNode('panner', { pan: param(0) }); }
    createWaveShaper() { return makeNode('waveShaper', { curve: null, oversample: 'none' }); }
    createConvolver() { return makeNode('convolver', { buffer: null }); }
    createDelay() { return makeNode('delay', { delayTime: param(0) }); }
    createAnalyser() { return makeNode('analyser', { fftSize: 64, smoothingTimeConstant: 0.7, getByteFrequencyData() {} }); }
    createBuffer(channels, length, sampleRate) {
      const chData = Array.from({ length: channels }, () => new Float32Array(length));
      return {
        numberOfChannels: channels,
        length,
        sampleRate,
        getChannelData(c) { return chData[c]; }
      };
    }
  };
}

function bufferMetrics(arr) {
  let maxAbs = 0;
  let sum = 0;
  let diffSq = 0;
  let sq = 0;
  for (let i = 0; i < arr.length; i++) {
    const v = arr[i];
    assert.ok(Number.isFinite(v), `non-finite audio sample at ${i}`);
    const a = Math.abs(v);
    if (a > maxAbs) maxAbs = a;
    sum += v;
    sq += v * v;
    if (i > 0) {
      const d = v - arr[i - 1];
      diffSq += d * d;
    }
  }
  const rms = Math.sqrt(sq / Math.max(1, arr.length));
  const hfRatio = Math.sqrt(diffSq / Math.max(1, arr.length - 1)) / Math.max(1e-6, rms);
  const wrapJump = Math.abs(arr[0] - arr[arr.length - 1]);
  return { maxAbs, mean: sum / arr.length, rms, hfRatio, wrapJump };
}

test('Pass 3 Audio: noise, weather, and canopy buffers are peak-safe, DC-free, seamless, and pink-weighted', () => {
  const PrevAC = globalThis.AudioContext;
  globalThis.AudioContext = createMockAudioContext();
  try {
    const audio = new AudioEngine();
    audio.unlock();

    const noise = bufferMetrics(audio._noiseBuffer.getChannelData(0));
    assert.ok(noise.maxAbs <= 0.85, `noise buffer peak ${noise.maxAbs} exceeds 0.85`);
    assert.ok(Math.abs(noise.mean) < 0.02, `noise buffer DC offset ${noise.mean} too large`);
    assert.ok(noise.wrapJump < 0.08, `noise buffer loop click jump ${noise.wrapJump} >= 0.08`);
    assert.ok(noise.hfRatio < 0.95, `noise buffer too hissy (HF ratio ${noise.hfRatio} >= 0.95)`);

    const weather = bufferMetrics(audio._weatherBuffer.getChannelData(0));
    assert.ok(weather.maxAbs <= 0.85, `weather buffer peak ${weather.maxAbs} exceeds 0.85`);
    assert.ok(weather.wrapJump < 0.05, `weather buffer loop jump ${weather.wrapJump} >= 0.05`);

    const canopy = bufferMetrics(audio._canopyBuffer.getChannelData(0));
    assert.ok(canopy.maxAbs <= 0.85, `canopy buffer peak ${canopy.maxAbs} exceeds 0.85`);
    assert.ok(canopy.wrapJump < 0.05, `canopy buffer loop jump ${canopy.wrapJump} >= 0.05`);

    audio.dispose();
  } finally {
    globalThis.AudioContext = PrevAC;
  }
});

test('Pass 3 Audio: reverb IR is low-pass damped, shaper is odd symmetric 4x, biome reverb ramps smoothly, and gust LFO stays non-negative', () => {
  const PrevAC = globalThis.AudioContext;
  globalThis.AudioContext = createMockAudioContext();
  try {
    const audio = new AudioEngine();
    audio.unlock();

    // 1. Symmetric odd-length high-res soft-clipper
    const curve = audio.punchShaper.curve;
    assert.ok(curve && curve.length >= 1025 && curve.length % 2 === 1, `expected odd shaper length >=1025, got ${curve?.length}`);
    const mid = (curve.length - 1) / 2;
    assert.ok(Math.abs(curve[mid]) < 1e-6, `shaper midpoint ${curve[mid]} must be 0`);
    for (let i = 0; i < mid; i += 37) {
      assert.ok(Math.abs(curve[i] + curve[curve.length - 1 - i]) < 1e-5, `shaper asymmetric at ${i}`);
    }
    assert.equal(audio.punchShaper.oversample, '4x');

    // 2. Progressive low-pass damped reverb IR (late tail has lower HF ratio than early reflections)
    const ir = audio._createReverbIR(1.4, 2.5);
    const left = ir.getChannelData(0);
    const early = bufferMetrics(left.subarray(256, Math.floor(left.length * 0.25)));
    const late = bufferMetrics(left.subarray(Math.floor(left.length * 0.45), Math.floor(left.length * 0.85)));
    assert.ok(early.maxAbs <= 0.5, `reverb IR peak ${early.maxAbs} exceeds 0.5`);
    assert.ok(late.hfRatio < early.hfRatio * 0.85, `reverb tail not damped: early=${early.hfRatio.toFixed(3)} late=${late.hfRatio.toFixed(3)}`);

    // 3. Biome reverb ramps smoothly via setTargetAtTime and skips redundant rebuilds
    const prevBuf = audio.reverbNode.buffer;
    audio.setBiome('harbor');
    assert.equal(audio.reverbNode.buffer, prevBuf, 'same biome should not rebuild reverb IR');
    audio.reverbGain.gain.setCalls.length = 0;
    audio.setBiome('canyon');
    assert.ok(audio.reverbGain.gain.setCalls.some(c => c.fn === 'setTargetAtTime'), 'biome reverb gain must ramp via setTargetAtTime');

    // 4. Gust LFO depth never exceeds active wind gain
    audio.setWeather({ kind: 'snow', intensity: 1.0, active: true });
    audio.setWeatherFront(1.0);
    assert.ok(
      audio._weather.gustDepth.gain.value <= audio._weather.wind.gain.gain.value,
      `gustDepth ${audio._weather.gustDepth.gain.value} exceeds wind gain ${audio._weather.wind.gain.gain.value}`
    );

    audio.dispose();
  } finally {
    globalThis.AudioContext = PrevAC;
  }
});
