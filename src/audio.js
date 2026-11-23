/**
 * Original hybrid procedural + Opus acoustic audio engine for Night Chopper: Afterlight.
 *
 * No samples, network requests, timers, or sound are started by the constructor.
 * Call unlock() directly in a pointer/key gesture; update() advances a short audio
 * lookahead while the game is visible. Every one-shot owns and cleans its nodes.
 */
import { AcousticSampleBank } from './audio-samples.js';

const clamp = (value, min = 0, max = 1) => Math.min(max, Math.max(min, Number.isFinite(value) ? value : min));
const midi = (note) => 440 * 2 ** ((note - 69) / 12);
const dbToGain = (db) => Math.pow(10, db / 20);
const EPSILON = 0.0001;
const NOTE_STEP = 60 / 94 / 2;
// Quiet effects-layer textures. Snow is mostly soft wind; fire adds sparse,
// filtered crackles. These fixed profiles never schedule per-frame one-shots.
const WEATHER_PROFILES = {
  rain: { wind: 0.11, cutoff: 700, detail: 0.12, detailHz: 3600, crackle: 0, gust: 0.015, rate: 0.13 },
  snow: { wind: 0.20, cutoff: 480, detail: 0.018, detailHz: 1200, crackle: 0, gust: 0.034, rate: 0.065 },
  embers: { wind: 0.15, cutoff: 260, detail: 0.01, detailHz: 1400, crackle: 0.17, gust: 0.02, rate: 0.1 },
  ash: { wind: 0.18, cutoff: 330, detail: 0.045, detailHz: 1550, crackle: 0.06, gust: 0.032, rate: 0.085 }
};

export class AudioEngine {
  constructor() {
    this.context = null;
    this.unlocked = false;
    this.muted = false;
    this.musicEnabled = true;
    this.paused = false;
    this.aircraft = 'helicopter';
    this._aircraftBlend = 0;
    this.intensity = 0;
    this._intensity = 0;
    this._biome = 'harbor';
    this._bossActive = false;
    this._bossPhase = 0;
    this._overdrive = false;
    this._hotExfil = false;
    this._threat = { boss: false, samLock: 0, criticalHull: false, spotted: false, missileDist: Infinity };
    this._disposed = false;
    this._hidden = typeof document !== 'undefined' && document.hidden;
    this._rotorState = { speed: 0, boost: false, active: true, altitude: 18, climb: 0, bankRate: 0, lowCover: false, surface: 'dust', winching: false, winchLoad: 0 };
    this._rotorNodes = [];
    this._bladeSlapTimer = 0;
    this._bviPhase = 0;
    this.analyser = null;
    this._fftBytes = new Uint8Array(32);
    this._spectrum = new Float32Array(16);
    this._transientEnergy = { subBass: 0, midAlert: 0, highTransient: 0, sonarPing: 0 };
    this._telemetry = {
      subBass: 0,
      rotorBand: 0,
      midAlert: 0,
      highTransient: 0,
      bladeSlapPulse: 0,
      bviIntensity: 0,
      samDoppler: 0,
      winchHum: 0
    };
    this._impulses = [];
    this._lastImpulseTime = new Map();
    this._clock = 0;
    this._weatherState = { kind: 'none', intensity: 0, active: false };
    this._frontIntensity = 0;
    this._weatherNodes = [];
    this._fxNodes = [];
    this._weatherBuffer = null;
    this._canopyBuffer = null;
    this.reverbNode = null;
    this.reverbGain = null;
    this.musicFilter = null;
    this.punchBus = null;
    this.punchShaper = null;
    this._busVolumes = { master: 1, music: 1, sfx: 1, ambience: 1 };
    this.sfxBus = null;
    this.ambienceBus = null;
    this.musicVolumeBus = null;
    this.musicDuckGain = null;
    this.ambienceDuckGain = null;
    this.ambienceDeMaskFilter = null;
    this.buses = { master: null, music: null, sfx: null, ambience: null };
    this._duck = {
      active: false,
      hold: 0,
      musicTarget: 1,
      ambienceTarget: 1,
      musicCurrent: 1,
      ambienceCurrent: 1,
      attackSec: 0.015,
      releaseSec: 0.25
    };
    this.samples = new AcousticSampleBank();
    this._sampleUnlockPromise = null;
    this._sampleLoops = {};
    this._voices = new Set();
    this._lastSound = new Map();
    this._nextStepTime = 0;
    this._step = 0;
    this._resumeAttempt = null;
    this._resumeAfter = 0;
    this._noiseBuffer = null;
    this._visibilityHandler = () => {
      this._hidden = document.hidden;
      this._syncOutput();
      if (this._hidden) this._stopVoices();
      else {
        this._resetMusicClock();
        this._resumeIfAllowed();
      }
    };
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', this._visibilityHandler);
  }

  /** Call directly inside the original gesture, not from a delayed callback. */
  async unlock() {
    if (this._disposed) return false;
    try {
      if (!this.context) {
        const AudioContextClass = globalThis.AudioContext || globalThis.webkitAudioContext;
        if (!AudioContextClass) return false;
        this.context = new AudioContextClass({ latencyHint: 'interactive' });
        this._createGraph();
      }
      const ctx = this.context;
      // Calling resume before the first await retains Safari's gesture grant.
      const resume = ctx.state !== 'running' ? ctx.resume() : Promise.resolve();
      // A tiny silent buffer also unlocks older iOS Web Audio implementations.
      const source = ctx.createBufferSource();
      source.buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
      source.connect(this.master);
      source.onended = () => source.disconnect();
      source.start();
      await resume;
      if (this._disposed || ctx.state === 'closed') return false;
      this.unlocked = ctx.state === 'running';
      if (this.unlocked) {
        this._sampleUnlockPromise = this.samples.unlock(ctx);
        this._sampleUnlockPromise.catch(() => false);
      }
      this._resetMusicClock();
      this._syncOutput();
      return this.unlocked;
    } catch {
      // Playback remains optional on devices that refuse an audio context.
      return false;
    }
  }

  setBusVolumes(volumes = {}) {
    if (!volumes || typeof volumes !== 'object') return this.getBusVolumes();
    for (const bus of ['master', 'music', 'sfx', 'ambience']) {
      if (Object.hasOwn(volumes, bus) && volumes[bus] !== undefined && volumes[bus] !== null) {
        const numeric = Number(volumes[bus]);
        if (Number.isFinite(numeric)) {
          this._busVolumes[bus] = clamp(numeric, 0, 1);
        }
      }
    }
    this._syncBusVolumes();
    this._syncOutput();
    return this.getBusVolumes();
  }

  getBusVolumes() {
    return { ...this._busVolumes };
  }

  _syncBusVolumes() {
    if (!this.context || this._disposed || this.context.state === 'closed') return;
    if (this.sfxBus) this._target(this.sfxBus.gain, this._busVolumes.sfx, 0.035);
    if (this.ambienceBus) this._target(this.ambienceBus.gain, this._busVolumes.ambience, 0.035);
    if (this.musicVolumeBus) this._target(this.musicVolumeBus.gain, this._busVolumes.music, 0.035);
  }

  getDuckState() {
    return {
      active: this._duck.active,
      hold: this._duck.hold,
      musicGain: this._duck.musicCurrent,
      ambienceGain: this._duck.ambienceCurrent,
      musicDb: 20 * Math.log10(Math.max(1e-4, this._duck.musicCurrent)),
      ambienceDb: 20 * Math.log10(Math.max(1e-4, this._duck.ambienceCurrent))
    };
  }

  _createGraph() {
    const ctx = this.context;
    this.master = ctx.createGain();
    this.master.gain.value = 0;
    this.compressor = ctx.createDynamicsCompressor();
    this.compressor.threshold.value = -14;
    this.compressor.knee.value = 14;
    this.compressor.ratio.value = 6;
    this.compressor.attack.value = 0.004;
    this.compressor.release.value = 0.16;

    // 4-bus architecture: sfx, ambience, and music feed master; ducking sits upstream of user volume sliders.
    this.sfxBus = ctx.createGain();
    this.sfxBus.gain.value = this._busVolumes.sfx;
    this.ambienceBus = ctx.createGain();
    this.ambienceBus.gain.value = this._busVolumes.ambience;
    this.musicVolumeBus = ctx.createGain();
    this.musicVolumeBus.gain.value = this._busVolumes.music;
    this.buses = {
      master: this.master,
      music: this.musicVolumeBus,
      sfx: this.sfxBus,
      ambience: this.ambienceBus
    };
    this.sfxBus.connect(this.master);
    this.ambienceBus.connect(this.master);
    this.musicVolumeBus.connect(this.master);

    this.musicDuckGain = ctx.createGain();
    this.musicDuckGain.gain.value = this._duck.musicCurrent;
    this.ambienceDuckGain = ctx.createGain();
    this.ambienceDuckGain.gain.value = this._duck.ambienceCurrent;
    this.musicDuckGain.connect(this.musicVolumeBus);
    this.ambienceDuckGain.connect(this.ambienceBus);

    this.effectsBus = ctx.createGain();
    this.effectsBus.gain.value = 0.68;
    this.musicBus = ctx.createGain();
    this.musicBus.gain.value = this.musicEnabled ? 0.18 : 0;
    this.rotorBus = ctx.createGain();
    this.rotorBus.gain.value = 0;
    this.weatherBus = ctx.createGain();
    this.weatherBus.gain.value = 0;
    this.effectsBus.connect(this.sfxBus);
    if (typeof ctx.createBiquadFilter === 'function') {
      this.musicFilter = ctx.createBiquadFilter();
      this.musicFilter.type = 'lowpass';
      this.musicFilter.frequency.value = 18000;
      this.musicFilter.Q.value = 0.5;
      this.musicBus.connect(this.musicFilter).connect(this.musicDuckGain);
      this._fxNodes.push(this.musicFilter);

      // Midrange de-masking parametric notch (~520 Hz) across continuous rotor/weather beds.
      this.ambienceDeMaskFilter = ctx.createBiquadFilter();
      this.ambienceDeMaskFilter.type = 'peaking';
      this.ambienceDeMaskFilter.frequency.value = 520;
      this.ambienceDeMaskFilter.Q.value = 1.35;
      if (this.ambienceDeMaskFilter.gain && typeof this.ambienceDeMaskFilter.gain.value === 'number') {
        this.ambienceDeMaskFilter.gain.value = -5.5;
      }
      this.rotorBus.connect(this.ambienceDeMaskFilter);
      this.weatherBus.connect(this.ambienceDeMaskFilter);
      this.ambienceDeMaskFilter.connect(this.ambienceDuckGain);
      this._fxNodes.push(this.ambienceDeMaskFilter);
    } else {
      this.musicBus.connect(this.musicDuckGain);
      this.rotorBus.connect(this.ambienceDuckGain);
      this.weatherBus.connect(this.ambienceDuckGain);
    }
    if (typeof ctx.createWaveShaper === 'function') {
      this.punchBus = ctx.createGain();
      this.punchBus.gain.value = 0.92;
      this.punchShaper = ctx.createWaveShaper();
      const shaperLen = 2049;
      const shaperMid = (shaperLen - 1) / 2;
      const shaperNorm = Math.tanh(1.45);
      const curve = new Float32Array(shaperLen);
      for (let i = 0; i < shaperLen; i++) {
        const x = (i - shaperMid) / shaperMid;
        curve[i] = Math.tanh(x * 1.45) / shaperNorm;
      }
      this.punchShaper.curve = curve;
      this.punchShaper.oversample = '4x';
      this.punchBus.connect(this.punchShaper).connect(this.effectsBus);
      this._fxNodes.push(this.punchBus, this.punchShaper);
    } else {
      this.punchBus = this.effectsBus;
    }
    if (typeof ctx.createConvolver === 'function') {
      try {
        this.reverbNode = ctx.createConvolver();
        this.reverbGain = ctx.createGain();
        this.reverbGain.gain.value = 0.16;
        this._updateReverbBiome(this._biome);
        this.effectsBus.connect(this.reverbNode);
        this.reverbNode.connect(this.reverbGain).connect(this.sfxBus);
        this._fxNodes.push(this.reverbNode, this.reverbGain);
      } catch {
        this.reverbNode = null;
        this.reverbGain = null;
      }
    }
    if (typeof ctx.createDelay === 'function') {
      const delay = ctx.createDelay(0.5);
      delay.delayTime.value = 0.17;
      const toneFilter = ctx.createBiquadFilter();
      toneFilter.type = 'lowpass';
      toneFilter.frequency.value = 1450;
      const fb = ctx.createGain();
      fb.gain.value = 0.21;
      const wet = ctx.createGain();
      wet.gain.value = 0.16;
      this.effectsBus.connect(delay);
      delay.connect(toneFilter);
      toneFilter.connect(fb);
      fb.connect(delay);
      toneFilter.connect(wet);
      wet.connect(this.sfxBus);
      this._fxNodes.push(delay, toneFilter, fb, wet);
    }
    if (typeof ctx.createAnalyser === 'function') {
      try {
        this.analyser = ctx.createAnalyser();
        this.analyser.fftSize = 64;
        this.analyser.smoothingTimeConstant = 0.72;
        this.master.connect(this.analyser);
        this.analyser.connect(this.compressor);
        this._fxNodes.push(this.analyser);
      } catch {
        this.analyser = null;
        this.master.connect(this.compressor);
      }
    } else {
      this.master.connect(this.compressor);
    }
    this.compressor.connect(ctx.destination);

    // One reusable, seamless pink/brown aerodynamic noise buffer. No allocations per frame.
    const length = Math.max(4096, Math.floor(ctx.sampleRate * 4));
    const fadeLen = Math.min(4096, Math.floor(length / 8));
    const totalLen = length + fadeLen;
    const raw = new Float32Array(totalLen);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, brown = 0;
    for (let i = 0; i < totalLen; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      const pink = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
      b6 = white * 0.115926;
      brown = (brown + 0.028 * white) / 1.028;
      raw[i] = pink * 0.45 + brown * 1.15;
    }
    this._noiseBuffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const channel = this._noiseBuffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      let s = raw[i];
      if (i < fadeLen) {
        const t = i / fadeLen;
        const wIn = Math.sin(t * Math.PI * 0.5);
        const wOut = Math.cos(t * Math.PI * 0.5);
        s = raw[i] * wIn + raw[length + i] * wOut;
      }
      channel[i] = s;
    }
    // Gentle circular 1-pole air-damping pass guarantees zero wrap click and removes harsh static sizzle.
    let lp = channel[length - 1];
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < length; i++) {
        lp += (channel[i] - lp) * 0.28;
        channel[i] = lp;
      }
    }
    const seamDelta = channel[0] - channel[length - 1];
    const seamSpan = Math.min(256, length - 1);
    for (let k = 0; k < seamSpan; k++) {
      const w = 0.5 * (1 + Math.cos((k / seamSpan) * Math.PI));
      channel[length - 1 - k] += seamDelta * w;
    }
    let sum = 0;
    for (let i = 0; i < length; i++) sum += channel[i];
    const mean = sum / length;
    let peak = 1e-6;
    for (let i = 0; i < length; i++) {
      channel[i] -= mean;
      const a = Math.abs(channel[i]);
      if (a > peak) peak = a;
    }
    const norm = 0.78 / peak;
    for (let i = 0; i < length; i++) channel[i] *= norm;
    this._createRotor();
    this._createWeather();
    ctx.onstatechange = () => {
      if (this._disposed) return;
      if (ctx.state === 'running') {
        this._resetMusicClock();
        this._syncOutput();
      } else {
        // An interrupted iOS context may preserve scheduled nodes. Discard them
        // so a resumed device never plays a delayed burst of old game sounds.
        this._stopVoices();
        this._resetMusicClock();
      }
    };
  }

  _createRotor() {
    const ctx = this.context;
    const body = ctx.createOscillator();
    body.type = 'triangle';
    body.frequency.value = 48;
    const sub = ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.value = 24;
    const bodyGain = ctx.createGain();
    bodyGain.gain.value = 0.13;
    const subGain = ctx.createGain();
    subGain.gain.value = 0.12;
    const blade = ctx.createOscillator();
    blade.type = 'sine';
    blade.frequency.value = 16;
    const bladeDepth = ctx.createGain();
    bladeDepth.gain.value = 0.065;
    blade.connect(bladeDepth);
    bladeDepth.connect(bodyGain.gain);
    body.connect(bodyGain).connect(this.rotorBus);
    sub.connect(subGain).connect(this.rotorBus);
    const air = ctx.createBufferSource();
    air.buffer = this._noiseBuffer;
    air.loop = true;
    const airFilter = ctx.createBiquadFilter();
    airFilter.type = 'lowpass';
    airFilter.frequency.value = 460;
    airFilter.Q.value = 0.5;
    const airGain = ctx.createGain();
    airGain.gain.value = 0.035;
    air.connect(airFilter).connect(airGain).connect(this.rotorBus);
    const turbine = ctx.createOscillator();
    turbine.type = 'sawtooth';
    turbine.frequency.value = 210;
    const turbineFilter = ctx.createBiquadFilter();
    turbineFilter.type = 'bandpass';
    turbineFilter.frequency.value = 540;
    turbineFilter.Q.value = 1.6;
    const turbineGain = ctx.createGain();
    turbineGain.gain.value = 0.012;
    turbine.connect(turbineFilter).connect(turbineGain).connect(this.rotorBus);

    // Continuous BVI (Blade-Vortex Interaction) slap modulator + tail-rotor overtone
    const bviOsc = ctx.createOscillator();
    bviOsc.type = 'sawtooth';
    bviOsc.frequency.value = 116;
    const bviFilter = ctx.createBiquadFilter();
    bviFilter.type = 'bandpass';
    bviFilter.frequency.value = 380;
    bviFilter.Q.value = 1.85;
    const bviGain = ctx.createGain();
    bviGain.gain.value = 0;
    const bviPulseDepth = ctx.createGain();
    bviPulseDepth.gain.value = 0;
    blade.connect(bviPulseDepth);
    bviPulseDepth.connect(bviGain.gain);
    bviOsc.connect(bviFilter).connect(bviGain).connect(this.rotorBus);

    const tailOsc = ctx.createOscillator();
    tailOsc.type = 'triangle';
    tailOsc.frequency.value = 192;
    const tailFilter = ctx.createBiquadFilter();
    tailFilter.type = 'bandpass';
    tailFilter.frequency.value = 620;
    tailFilter.Q.value = 1.4;
    const tailGain = ctx.createGain();
    tailGain.gain.value = 0.014;
    tailOsc.connect(tailFilter).connect(tailGain).connect(this.rotorBus);

    // Afterburner boost noise swell + mechanical hoist hum + incoming SAM Doppler tone
    const boostNoise = ctx.createBufferSource();
    boostNoise.buffer = this._noiseBuffer;
    boostNoise.loop = true;
    const boostFilter = ctx.createBiquadFilter();
    boostFilter.type = 'bandpass';
    boostFilter.frequency.value = 780;
    boostFilter.Q.value = 0.7;
    const boostGain = ctx.createGain();
    boostGain.gain.value = 0;
    boostNoise.connect(boostFilter).connect(boostGain).connect(this.rotorBus);

    const winchOsc = ctx.createOscillator();
    winchOsc.type = 'sawtooth';
    winchOsc.frequency.value = 165;
    const winchFilter = ctx.createBiquadFilter();
    winchFilter.type = 'bandpass';
    winchFilter.frequency.value = 460;
    winchFilter.Q.value = 2.0;
    const winchGain = ctx.createGain();
    winchGain.gain.value = 0;
    winchOsc.connect(winchFilter).connect(winchGain).connect(this.rotorBus);

    const samOsc = ctx.createOscillator();
    samOsc.type = 'triangle';
    samOsc.frequency.value = 880;
    const samGain = ctx.createGain();
    samGain.gain.value = 0;
    samOsc.connect(samGain).connect(this.effectsBus);

    body.start();
    sub.start();
    blade.start();
    air.start();
    turbine.start();
    bviOsc.start();
    tailOsc.start();
    boostNoise.start(0, 0.4);
    winchOsc.start();
    samOsc.start();
    this._rotor = {
      body, sub, bodyGain, subGain, blade, bladeDepth, air, airFilter, airGain,
      turbine, turbineFilter, turbineGain, bviOsc, bviFilter, bviGain, bviPulseDepth,
      tailOsc, tailFilter, tailGain, boostFilter, boostGain, winchOsc, winchFilter, winchGain, samOsc, samGain
    };
    this._rotorNodes = [
      body, sub, bodyGain, subGain, blade, bladeDepth, air, airFilter, airGain,
      turbine, turbineFilter, turbineGain, bviOsc, bviFilter, bviGain, bviPulseDepth,
      tailOsc, tailFilter, tailGain, boostNoise, boostFilter, boostGain, winchOsc, winchFilter, winchGain, samOsc, samGain
    ];
  }

  _createReverbIR(seconds = 1.2, decay = 2.8) {
    const ctx = this.context;
    const len = Math.max(1, Math.floor(ctx.sampleRate * seconds));
    const ir = ctx.createBuffer(2, len, ctx.sampleRate);
    const fadeIn = Math.max(1, Math.floor(ctx.sampleRate * 0.004));
    for (let ch = 0; ch < 2; ch++) {
      const data = ir.getChannelData(ch);
      let lp = 0;
      let peak = 1e-6;
      for (let i = 0; i < len; i++) {
        const frac = i / len;
        const white = Math.random() * 2 - 1;
        // Progressive high-frequency air absorption along the reverb tail eliminates static hiss.
        const alpha = 0.42 * (1 - 0.84 * frac);
        lp += (white - lp) * alpha;
        const env = Math.pow(1 - frac, decay) * (i < fadeIn ? Math.sin((i / fadeIn) * Math.PI * 0.5) : 1);
        const v = lp * env;
        data[i] = v;
        const a = Math.abs(v);
        if (a > peak) peak = a;
      }
      const norm = 0.34 / peak;
      for (let i = 0; i < len; i++) data[i] *= norm;
    }
    return ir;
  }

  _updateReverbBiome(kind) {
    if (!this.reverbNode || !this.context || this._disposed) return;
    const profiles = {
      canyon: [1.85, 2.2, 0.21],
      citadel: [1.75, 2.3, 0.2],
      snow: [1.45, 2.7, 0.16],
      glacier: [1.55, 2.5, 0.18],
      wildfire: [1.15, 3.0, 0.15],
      volcano: [1.3, 2.9, 0.17],
    };
    const key = profiles[kind] ? kind : 'default';
    const [sec, dec, wet] = profiles[kind] || [1.1, 3.2, 0.14];
    if (this._reverbBiomeKey !== key) {
      this._reverbBiomeKey = key;
      this.reverbNode.buffer = this._createReverbIR(sec, dec);
    }
    if (this.reverbGain) this._target(this.reverbGain.gain, wet, 0.08);
  }

  _createWeather() {
    const ctx = this.context, nodes = this._weatherNodes;
    // A bounded six-second texture is created once, only after gesture unlock.
    // Its softened edges and low output level avoid sharp looping clicks.
    const length = Math.floor(ctx.sampleRate * 6);
    this._weatherBuffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const samples = this._weatherBuffer.getChannelData(0);
    const decay = Math.exp(-1 / (ctx.sampleRate * 0.012));
    let envelope = 0, smooth = 0, wPeak = 1e-6;
    for (let i = 0; i < length; i++) {
      if (Math.random() < 7 / ctx.sampleRate) envelope = Math.min(1, envelope + 0.2 + Math.random() * 0.55);
      envelope *= decay;
      const white = Math.random() * 2 - 1;
      smooth = smooth * 0.88 + white * 0.12;
      const edge = Math.min(1, i / 512, (length - 1 - i) / 512);
      const s = (white * 0.24 + smooth * 0.76) * envelope * edge;
      samples[i] = s;
      const a = Math.abs(s);
      if (a > wPeak) wPeak = a;
    }
    const wNorm = Math.min(1, 0.72 / wPeak);
    for (let i = 0; i < length; i++) samples[i] *= wNorm;
    const layer = (buffer, type, frequency, pan, offset = 0) => {
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = type;
      filter.frequency.value = frequency;
      filter.Q.value = 0.55;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      source.connect(filter).connect(gain);
      nodes.push(source, filter, gain);
      if (pan && typeof ctx.createStereoPanner === 'function') {
        const panner = ctx.createStereoPanner();
        panner.pan.value = pan;
        gain.connect(panner).connect(this.weatherBus);
        nodes.push(panner);
      } else gain.connect(this.weatherBus);
      source.start(0, offset);
      return { source, filter, gain };
    };
    const wind = layer(this._noiseBuffer, 'lowpass', 480, 0);
    const detail = layer(this._noiseBuffer, 'bandpass', 1200, 0.25, 0.63);
    const crackle = layer(this._weatherBuffer, 'lowpass', 2400, -0.18);
    const gust = ctx.createOscillator();
    gust.type = 'sine';
    gust.frequency.value = 0.065;
    const gustDepth = ctx.createGain();
    gustDepth.gain.value = 0;
    gust.connect(gustDepth).connect(wind.gain.gain);
    gust.start();
    nodes.push(gust, gustDepth);

    // Pre-allocated canopy rain/hail patter loop routed into weatherBus (zero per-frame nodes).
    const canopyLen = Math.max(1, Math.floor(ctx.sampleRate * 4));
    this._canopyBuffer = ctx.createBuffer(1, canopyLen, ctx.sampleRate);
    const canopySamples = this._canopyBuffer.getChannelData(0);
    const dropDecay = Math.exp(-1 / (ctx.sampleRate * 0.0045));
    let dropEnv = 0, dropSmooth = 0, cPeak = 1e-6;
    for (let i = 0; i < canopyLen; i++) {
      if (Math.random() < 26 / ctx.sampleRate) dropEnv = Math.min(1, dropEnv + 0.35 + Math.random() * 0.65);
      dropEnv *= dropDecay;
      const white = Math.random() * 2 - 1;
      dropSmooth = dropSmooth * 0.62 + white * 0.38;
      const edge = Math.min(1, i / 384, (canopyLen - 1 - i) / 384);
      const s = dropSmooth * (0.04 + dropEnv * 0.96) * edge;
      canopySamples[i] = s;
      const a = Math.abs(s);
      if (a > cPeak) cPeak = a;
    }
    const cNorm = Math.min(1, 0.72 / cPeak);
    for (let i = 0; i < canopyLen; i++) canopySamples[i] *= cNorm;
    const patterSource = ctx.createBufferSource();
    patterSource.buffer = this._canopyBuffer;
    patterSource.loop = true;
    const patterHp = ctx.createBiquadFilter();
    patterHp.type = 'highpass';
    patterHp.frequency.value = 1250;
    patterHp.Q.value = 0.65;
    const patterBp = ctx.createBiquadFilter();
    patterBp.type = 'bandpass';
    patterBp.frequency.value = 3300;
    patterBp.Q.value = 0.95;
    const patterGain = ctx.createGain();
    patterGain.gain.value = 0;
    patterSource.connect(patterHp).connect(patterBp).connect(patterGain).connect(this.weatherBus);
    patterSource.start(0, 0.25);
    nodes.push(patterSource, patterHp, patterBp, patterGain);

    this._weather = {
      wind,
      detail,
      crackle,
      gust,
      gustDepth,
      canopyPatter: { source: patterSource, highpass: patterHp, bandpass: patterBp, gain: patterGain }
    };
  }

  /**
   * Pass mission.weather and whether a flight is active. null clears ambience.
   * Weather is an effect: music-off leaves it on, while mute/pause/hidden gates
   * silence it. Setting a profile never unlocks or creates an audio context.
   */
  setWeather(weather = null, active = true) {
    const kind = Object.hasOwn(WEATHER_PROFILES, weather?.kind) ? weather.kind : 'none';
    const intensity = kind === 'none' ? 0 : clamp(weather?.intensity ?? 0.65);
    const enabled = Boolean(active) && kind !== 'none' && intensity > 0;
    const previous = this._weatherState;
    if (previous.kind === kind && previous.intensity === intensity && previous.active === enabled) return;
    this._weatherState = { kind, intensity, active: enabled };
    this._syncWeather();
  }

  setWeatherFront(intensity = 0) {
    const next = clamp(intensity, 0, 1);
    if (Math.abs(next - this._frontIntensity) < 0.015) return;
    this._frontIntensity = next;
    this._syncWeather();
  }

  _syncWeather() {
    if (!this._weather || this._disposed || this.context.state === 'closed') return;
    const state = this._weatherState, profile = WEATHER_PROFILES[state.kind] || WEATHER_PROFILES.snow;
    const front = this._frontIntensity || 0;
    const audible = this._canPlay() && (state.active || front > 0.02);
    const baseGain = state.active ? state.intensity * 0.65 : 0;
    const frontGain = front * (state.active ? 0.28 : 0.36);
    // This bus sits below the effects/master/compressor chain. Slow arrivals
    // and quick exits keep a mission change or pause from producing a surge.
    this._target(this.weatherBus.gain, audible ? clamp(baseGain + frontGain, 0, 0.95) : 0, audible ? 0.7 : 0.035);
    this._target(this._weather.wind.filter.frequency, profile.cutoff * (1 + front * 0.35), 0.55);
    const windTarget = profile.wind * (1 + front * 0.45);
    this._target(this._weather.wind.gain.gain, windTarget, 0.55);
    this._target(this._weather.detail.filter.frequency, profile.detailHz, 0.55);
    this._target(this._weather.detail.gain.gain, profile.detail * (1 + front * 0.35), 0.55);
    this._target(this._weather.crackle.gain.gain, profile.crackle * (1 + front * 0.3), 0.55);
    this._target(this._weather.gust.frequency, profile.rate * (1 + front * 0.5), 0.6);
    this._target(this._weather.gustDepth.gain, Math.min(profile.gust * (1 + front * 0.85), windTarget * 0.82), 0.55);
    if (this._weather.canopyPatter) {
      const rainActive = state.active && state.kind === 'rain' ? state.intensity : 0;
      const hailScale = state.active && state.kind === 'snow' ? 0.65 : 1.0;
      const patterTarget = audible && (rainActive > 0 || front > 0.05)
        ? clamp(rainActive * 0.14 + front * 0.18 * hailScale, 0, 0.26)
        : 0;
      this._target(this._weather.canopyPatter.gain.gain, patterTarget, audible ? 0.45 : 0.035);
      this._target(this._weather.canopyPatter.bandpass.frequency, 2850 + front * 1650 + rainActive * 650, 0.5);
    }
  }

  setMuted(value) {
    this.muted = Boolean(value);
    this._syncOutput();
    if (this.muted) this._stopVoices();
    else {
      this._resetMusicClock();
      this._resumeIfAllowed();
    }
  }

  setMusicEnabled(value) {
    this.musicEnabled = Boolean(value);
    if (this.context) this._target(this.musicBus.gain, this.musicEnabled ? 0.18 : 0, 0.08);
    if (!this.musicEnabled) this._stopVoices('music');
    this._resetMusicClock();
  }

  setPaused(value) {
    const changed = this.paused !== Boolean(value);
    this.paused = Boolean(value);
    if (!changed) return;
    this._syncOutput();
    if (this.paused) this._stopVoices();
    else {
      this._resetMusicClock();
      this._resumeIfAllowed();
    }
  }

  setIntensity(value) {
    this.intensity = clamp(value);
  }

  setBiome(kind = 'harbor') {
    const next = String(kind || 'harbor');
    if (this._biome === next) return;
    this._biome = next;
    this._updateReverbBiome(next);
  }

  setBossActive(active = false) {
    this._bossActive = Boolean(active);
    if (!this._bossActive) this._bossPhase = 0;
  }

  setBossPhase(phase = 0) {
    const n = Number.isFinite(phase) ? Math.max(0, Math.min(3, Math.floor(phase))) : 0;
    this._bossPhase = n;
    if (n > 0) this._bossActive = true;
  }

  setOverdrive(active = false) {
    this._overdrive = Boolean(active);
  }

  _currentNoteStep() {
    if (this._bossPhase >= 3) return NOTE_STEP * 0.86;
    if (this._bossPhase === 2) return NOTE_STEP * 0.91;
    if (this._overdrive) return NOTE_STEP * 0.93;
    if (this._bossPhase === 1) return NOTE_STEP * 0.96;
    return NOTE_STEP;
  }

  setHotExfil(active = false) {
    this._hotExfil = Boolean(active);
  }

  setThreat({ boss = false, samLock = 0, criticalHull = false, spotted = false, missileDist = Infinity } = {}) {
    this._threat = {
      boss: Boolean(boss),
      samLock: clamp(samLock),
      criticalHull: Boolean(criticalHull),
      spotted: Boolean(spotted),
      missileDist: Number.isFinite(missileDist) ? missileDist : Infinity
    };
  }

  /** Select the engine voice without adding sources or changing the music mix. */
  setAircraft(mode = 'helicopter') {
    this.aircraft = mode === 'airplane' ? 'airplane' : 'helicopter';
    // A selection made before the first gesture starts directly in its chosen
    // voice. Switching an audible aircraft instead morphs smoothly in update().
    if (!this.context) this._aircraftBlend = this.aircraft === 'airplane' ? 1 : 0;
  }

  // Kept for both aircraft so existing callers retain the same speed/boost API.
  setRotor({ speed = 0, boost = false, active = true, altitude = 18, climb = 0, bankRate = 0, lowCover = false, surface = 'dust', winching = false, winchLoad = 0 } = {}) {
    this._rotorState = {
      speed: clamp(speed),
      boost: Boolean(boost),
      active: Boolean(active),
      altitude: Number.isFinite(altitude) ? altitude : 18,
      climb: Number.isFinite(climb) ? climb : 0,
      bankRate: Number.isFinite(bankRate) ? clamp(bankRate, -10, 10) : 0,
      lowCover: Boolean(lowCover),
      surface: String(surface || 'dust'),
      winching: Boolean(winching),
      winchLoad: clamp(winchLoad, 0, 1)
    };
  }

  recordImpulse(name, opts = {}) {
    if (this._disposed) return false;
    const KIND_MAP = {
      enemyFire: 'threat', samLock: 'threat', samLaunch: 'threat', bossIncoming: 'threat',
      spotted: 'threat', hit: 'threat', warning: 'threat', hazardWarning: 'threat', gpws: 'threat',
      radarJam: 'threat', scrape: 'threat', dropshipInbound: 'threat', alertLockdown: 'threat',
      escortStarted: 'threat', escortStalled: 'threat', altWeatherShift: 'threat',
      blackoutSurge: 'threat', blackoutRing: 'threat', bossHorn: 'threat',
      explosion: 'blast', chainBlast: 'blast', hardpointBreak: 'blast', radarDestroyed: 'blast',
      rocket: 'blast', salvoFire: 'blast', fire: 'blast', missileIntercept: 'blast', thunder: 'blast',
      dropshipIntercepted: 'blast', waterSplash: 'blast', splash: 'blast',
      rescue: 'sonar', perfectRescue: 'sonar', delivery: 'sonar', winchLatch: 'sonar', salvoLock: 'sonar',
      winchTick: 'sonar', approachGate: 'sonar', pickup: 'sonar', beaconPing: 'sonar',
      shield: 'sonar', shieldBlock: 'sonar', evade: 'sonar', wingmateOrder: 'sonar',
      farpCaptured: 'sonar', beaconHacked: 'sonar', wingmateActive: 'sonar', slingLoaded: 'sonar',
      slingDelivered: 'sonar', escortCleared: 'sonar', supplyCrate: 'sonar', streakBonus: 'sonar',
      spotterSaved: 'sonar', cabinBoard: 'sonar', offload: 'sonar', offloadChime: 'sonar',
      radioSquelch: 'sonar'
    };
    const kind = opts.kind || KIND_MAP[name];
    if (!kind) return false;
    const minGap = name === 'fire' || name === 'enemyFire' ? 0.05 : 0.04;
    const last = this._lastImpulseTime.get(name) ?? -Infinity;
    if (this._clock - last < minGap && !opts.force) return false;
    this._lastImpulseTime.set(name, this._clock);

    const volume = clamp(opts.volume ?? 1, 0.05, 1.25);
    const power = clamp(opts.intensity ?? opts.urgency ?? 1, 0.1, 1.4);
    const pan = clamp(opts.pan ?? 0, -1, 1);
    const angle = Number.isFinite(opts.angle) ? opts.angle : pan * (Math.PI * 0.48);
    const distance = Number.isFinite(opts.distance) ? Math.max(0, opts.distance) : 24;
    const doppler = clamp(opts.doppler ?? 1, 0.65, 1.45);
    const energy = clamp(volume * (0.52 + 0.48 * power), 0.14, 1.25);

    if (kind === 'blast') {
      this._transientEnergy.subBass = clamp(this._transientEnergy.subBass + 0.55 * energy, 0, 1);
      this._transientEnergy.highTransient = clamp(this._transientEnergy.highTransient + 0.35 * energy, 0, 1);
    } else if (kind === 'threat') {
      this._transientEnergy.midAlert = clamp(this._transientEnergy.midAlert + 0.52 * energy, 0, 1);
      this._transientEnergy.highTransient = clamp(this._transientEnergy.highTransient + 0.42 * energy, 0, 1);
    } else {
      this._transientEnergy.sonarPing = clamp(this._transientEnergy.sonarPing + 0.48 * energy, 0, 1);
    }

    const ttl = kind === 'blast' ? 0.68 : (kind === 'threat' ? 0.56 : 0.74);
    this._impulses.push({
      name,
      kind,
      angle,
      pan: clamp(Number.isFinite(opts.pan) ? opts.pan : Math.sin(angle), -1, 1),
      energy,
      distance,
      doppler,
      age: 0,
      ttl
    });
    if (this._impulses.length > 16) {
      this._impulses.splice(0, this._impulses.length - 16);
    }
    return true;
  }

  _updateAcousticTelemetry(delta) {
    this._clock += delta;
    const decayFast = Math.exp(-delta * 6.5);
    const decayMed = Math.exp(-delta * 4.4);
    this._transientEnergy.subBass *= decayMed;
    this._transientEnergy.midAlert *= decayMed;
    this._transientEnergy.highTransient *= decayFast;
    this._transientEnergy.sonarPing *= decayMed;

    for (let i = this._impulses.length - 1; i >= 0; i--) {
      const imp = this._impulses[i];
      imp.age += delta;
      if (imp.age >= imp.ttl) {
        this._impulses.splice(i, 1);
      }
    }

    const { speed, boost, active, altitude = 18, climb = 0, bankRate = 0, surface = 'dust', winching = false, winchLoad = 0 } = this._rotorState;
    const absBank = Math.abs(bankRate);
    const bankLoad = clamp(absBank / 5.5, 0, 1);
    const wakeDescent = climb < -0.8 ? clamp((-climb - 0.8) / 8.5, 0, 1) : 0;
    const groundWarmth = clamp((13 - altitude) / 7, 0, 1);
    const solidSurface = (surface === 'roof' || surface === 'canyon' || surface === 'dust') ? 1 : 0.45;
    const isHeli = this.aircraft !== 'airplane';
    const bviIntensity = active && isHeli
      ? clamp(bankLoad * 0.58 + wakeDescent * 0.66 + groundWarmth * solidSurface * 0.28, 0, 1)
      : (active ? clamp(bankLoad * 0.28, 0, 0.5) : 0);

    const bladeHz = isHeli ? (14.5 + speed * 5.8 + (boost ? 2.4 : 0)) : (26 + speed * 11);
    this._bviPhase = (this._bviPhase + delta * bladeHz * Math.PI * 2) % (Math.PI * 2);
    const rawWave = 0.5 + 0.5 * Math.sin(this._bviPhase);
    const sharpenedWave = Math.pow(rawWave, 2.2);
    const bladeSlapPulse = active ? clamp(sharpenedWave * (0.26 + 0.74 * bviIntensity), 0, 1) : 0;

    const mDist = this._threat?.missileDist ?? Infinity;
    const prox = mDist < 65 ? clamp(1 - mDist / 65, 0, 1) : 0;
    const samLock = clamp(this._threat?.samLock ?? 0, 0, 1);
    const samDoppler = active ? clamp(Math.max(prox, samLock * 0.78), 0, 1) : 0;
    const winchHum = active && winching ? clamp(0.45 + winchLoad * 0.55, 0, 1) : 0;

    const subBass = clamp(
      (active ? 0.28 + speed * 0.24 + groundWarmth * 0.18 + bviIntensity * 0.26 : 0.04) + this._transientEnergy.subBass * 0.65,
      0,
      1
    );
    const rotorBand = clamp(
      (active ? 0.32 + speed * 0.28 + bviIntensity * 0.38 + (boost ? 0.16 : 0) : 0.03) + bladeSlapPulse * 0.22,
      0,
      1
    );
    const midAlert = clamp(
      (active ? 0.16 + speed * 0.2 + winchHum * 0.28 : 0.02) + this._transientEnergy.midAlert * 0.68 + this._transientEnergy.sonarPing * 0.45 + samDoppler * 0.42,
      0,
      1
    );
    const highTransient = clamp(
      (active ? 0.12 + speed * 0.22 + (boost ? 0.25 : 0) : 0.01) + this._transientEnergy.highTransient * 0.75 + samDoppler * 0.55,
      0,
      1
    );

    this._telemetry.subBass = subBass;
    this._telemetry.rotorBand = rotorBand;
    this._telemetry.midAlert = midAlert;
    this._telemetry.highTransient = highTransient;
    this._telemetry.bladeSlapPulse = bladeSlapPulse;
    this._telemetry.bviIntensity = bviIntensity;
    this._telemetry.samDoppler = samDoppler;
    this._telemetry.winchHum = winchHum;

    let hasLiveFft = false;
    if (this.analyser && this._canPlay()) {
      try {
        this.analyser.getByteFrequencyData(this._fftBytes);
        let sum = 0;
        for (let i = 0; i < 16; i++) sum += this._fftBytes[i];
        hasLiveFft = sum > 0;
      } catch {
        hasLiveFft = false;
      }
    }

    for (let i = 0; i < 16; i++) {
      const norm = i / 15;
      let synth = 0;
      if (i < 4) {
        synth = subBass * (0.82 + 0.18 * Math.sin(this._bviPhase + i * 0.7));
      } else if (i < 8) {
        synth = rotorBand * (0.76 + 0.24 * Math.cos(this._bviPhase * 2 + i));
      } else if (i < 12) {
        synth = midAlert * (0.78 + 0.22 * Math.sin(this._clock * 9 + i * 1.1));
      } else {
        synth = highTransient * (0.74 + 0.26 * Math.cos(this._clock * 13 + i * 1.4));
      }
      const fftVal = hasLiveFft ? (this._fftBytes[i] / 255) : 0;
      const targetVal = clamp(hasLiveFft ? Math.max(fftVal, synth * 0.72) : synth, 0, 1);
      this._spectrum[i] += (targetVal - this._spectrum[i]) * clamp(delta * 18, 0.15, 1);
    }
  }

  getSpectrum(target = this._spectrum) {
    if (target && target !== this._spectrum && typeof target.length === 'number') {
      const len = Math.min(target.length, this._spectrum.length);
      for (let i = 0; i < len; i++) target[i] = this._spectrum[i];
      return target;
    }
    return this._spectrum;
  }

  getTelemetry() {
    return this._telemetry;
  }

  getDirectionalImpulses() {
    return this._impulses;
  }

  _target(param, value, time = 0.06) {
    const now = this.context.currentTime;
    param.cancelScheduledValues(now);
    param.setTargetAtTime(value, now, time);
  }

  _syncOutput() {
    if (!this.context || this._disposed || this.context.state === 'closed') return;
    this._target(this.master.gain, this._canPlay() ? 0.64 * this._busVolumes.master : 0, 0.035);
    this._syncBusVolumes();
    if (!this._canPlay()) {
      this._target(this.rotorBus.gain, 0, 0.025);
      for (const handle of Object.values(this._sampleLoops)) {
        handle?.setVolume?.(0, 0.025);
      }
    }
    this._syncWeather();
  }

  _triggerDuck({ hold = 0.28, musicDb = -3.0, ambienceDb = -5.0, attack = 0.015, release = 0.25 } = {}) {
    if (!this.context || this._disposed || this.context.state === 'closed') return;
    const mTarget = clamp(dbToGain(musicDb), 0.15, 1);
    const aTarget = clamp(dbToGain(ambienceDb), 0.12, 1);
    const d = this._duck;
    d.active = true;
    d.hold = Math.max(d.hold, hold);
    d.attackSec = Math.max(0.004, attack);
    d.releaseSec = Math.max(0.05, release);
    d.musicTarget = Math.min(d.musicTarget, mTarget);
    d.ambienceTarget = Math.min(d.ambienceTarget, aTarget);
    d.musicCurrent = Math.min(d.musicCurrent, d.musicTarget);
    d.ambienceCurrent = Math.min(d.ambienceCurrent, d.ambienceTarget);
    if (this.context.state === 'running') {
      if (this.musicDuckGain) this._target(this.musicDuckGain.gain, d.musicCurrent, d.attackSec);
      if (this.ambienceDuckGain) this._target(this.ambienceDuckGain.gain, d.ambienceCurrent, d.attackSec);
    }
  }

  _updateDucking(delta) {
    const d = this._duck;
    if (!d.active) return;
    if (d.hold > 0) {
      d.hold = Math.max(0, d.hold - delta);
      const atkCoeff = 1 - Math.exp(-delta / d.attackSec);
      d.musicCurrent += (d.musicTarget - d.musicCurrent) * atkCoeff;
      d.ambienceCurrent += (d.ambienceTarget - d.ambienceCurrent) * atkCoeff;
    } else {
      d.musicTarget = 1;
      d.ambienceTarget = 1;
      const relCoeff = 1 - Math.exp(-delta / d.releaseSec);
      d.musicCurrent += (1 - d.musicCurrent) * relCoeff;
      d.ambienceCurrent += (1 - d.ambienceCurrent) * relCoeff;
      if (Math.abs(1 - d.musicCurrent) < 0.004 && Math.abs(1 - d.ambienceCurrent) < 0.004) {
        d.musicCurrent = 1;
        d.ambienceCurrent = 1;
        d.active = false;
      }
    }
    if (this.context && this.context.state === 'running') {
      if (this.musicDuckGain) this._target(this.musicDuckGain.gain, d.musicCurrent, d.hold > 0 ? d.attackSec : 0.05);
      if (this.ambienceDuckGain) this._target(this.ambienceDuckGain.gain, d.ambienceCurrent, d.hold > 0 ? d.attackSec : 0.05);
    }
  }

  _syncSampleLoops({ active, blend, speed, boost, climbFactor, bankLoad, groundWarmth, stealthDamp, winching, winchLoad }) {
    if (!this.samples || !this.samples.ready || !this._canPlay()) return;
    const ensureLoop = (slot, cueId, targetBus) => {
      if (!this._sampleLoops[slot] && this.samples.has(cueId)) {
        const handle = this.samples.startLoop(cueId, targetBus, { slot, volume: 0, rate: 1 });
        if (handle) this._sampleLoops[slot] = handle;
      }
      return this._sampleLoops[slot] || null;
    };

    const heliWeight = 1 - blend;
    const planeWeight = blend;
    const rotorMain = ensureLoop('rotorMain', 'rotor_main_loop', this.rotorBus);
    if (rotorMain) {
      const vol = active ? heliWeight * (0.34 + speed * 0.16 + groundWarmth * 0.08 + this._telemetry.bviIntensity * 0.12) * stealthDamp : 0;
      rotorMain.setVolume(vol, 0.14);
      rotorMain.setRate(clamp(0.86 + speed * 0.28 + (boost ? 0.1 : 0) + climbFactor * 0.7 + bankLoad * 0.08, 0.72, 1.45), 0.14);
    }
    const rotorTurbine = ensureLoop('rotorTurbine', 'rotor_turbine_loop', this.rotorBus);
    if (rotorTurbine) {
      const vol = active ? (0.18 + speed * 0.14 + (boost ? 0.12 : 0)) * (0.55 + 0.45 * heliWeight) * stealthDamp : 0;
      rotorTurbine.setVolume(vol, 0.14);
      rotorTurbine.setRate(clamp(0.88 + speed * 0.3 + (boost ? 0.14 : 0), 0.75, 1.5), 0.14);
    }
    const propEngine = ensureLoop('propEngine', 'prop_engine_loop', this.rotorBus);
    if (propEngine) {
      const vol = active ? planeWeight * (0.32 + speed * 0.16 + (boost ? 0.08 : 0)) * stealthDamp : 0;
      propEngine.setVolume(vol, 0.14);
      propEngine.setRate(clamp(0.84 + speed * 0.34 + (boost ? 0.14 : 0) + climbFactor, 0.72, 1.5), 0.14);
    }
    const winchHoist = ensureLoop('winchHoist', 'winch_hoist', this.rotorBus);
    if (winchHoist) {
      winchHoist.setVolume(active && winching ? clamp(0.22 + winchLoad * 0.16, 0, 0.42) : 0, 0.1);
      winchHoist.setRate(clamp(0.92 + winchLoad * 0.24, 0.8, 1.3), 0.1);
    }
    const rainAmbience = ensureLoop('rainAmbience', 'rain_ambience_loop', this.weatherBus);
    if (rainAmbience) {
      const wState = this._weatherState;
      const front = this._frontIntensity || 0;
      const rainGain = wState.active && wState.kind === 'rain' ? 0.48 : (front > 0.05 ? 0.28 : 0);
      rainAmbience.setVolume(rainGain, 0.4);
    }
  }

  _canPlay() {
    return this.unlocked && !this._disposed && !this.muted && !this.paused && !this._hidden && this.context?.state === 'running';
  }

  _resetMusicClock() {
    if (this.context) this._nextStepTime = this.context.currentTime + 0.06;
  }

  _resumeIfAllowed() {
    const ctx = this.context;
    if (!ctx || !this.unlocked || this._disposed || this.paused || this.muted || this._hidden || ctx.state === 'closed' || ctx.state === 'running') return;
    // A gesture may be required after a phone call. Rejections are harmless;
    // unlock() can be called on every subsequent user gesture to retry.
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (this._resumeAttempt || now < this._resumeAfter) return;
    this._resumeAfter = now + 2000;
    try {
      this._resumeAttempt = Promise.resolve(ctx.resume()).catch(() => {}).finally(() => { this._resumeAttempt = null; });
    } catch {
      this._resumeAttempt = null;
    }
  }

  /** Advance from the render loop. Audio never accumulates an offscreen backlog. */
  update(dt = 0.016) {
    if (this._disposed) return;
    const delta = clamp(dt, 0, 0.25);
    this._updateAcousticTelemetry(delta);
    if (!this.context) return;
    if (this.context.state !== 'running') {
      this._resumeIfAllowed();
      return;
    }
    if (!this._canPlay()) return;
    this._updateDucking(delta);
    this._intensity += (this.intensity - this._intensity) * (1 - Math.exp(-delta * 2.5));
    this._aircraftBlend += ((this.aircraft === 'airplane' ? 1 : 0) - this._aircraftBlend) * (1 - Math.exp(-delta * 6));
    const blend = this._aircraftBlend;
    const mix = (helicopter, airplane) => helicopter + (airplane - helicopter) * blend;
    const { speed, boost, active, altitude = 18, climb = 0, bankRate = 0, lowCover = false, surface = 'dust', winching = false, winchLoad = 0 } = this._rotorState;
    const absBankRate = Math.abs(bankRate);
    const bankLoad = clamp(absBankRate / 6, 0, 1);
    const wakeDescent = climb < -0.8 ? clamp((-climb - 0.8) / 8.5, 0, 1) : 0;
    const climbFactor = clamp(climb / 18, -0.35, 0.45) * 0.14;
    const altWind = clamp((altitude - 14) / 28, 0, 1);
    const highAltBuffet = clamp((altitude - 38) / 14, 0, 1);
    const stealthDamp = lowCover ? 0.72 : 1;
    const rotorSpeed = 0.8 + speed * 0.3 + (boost ? 0.12 : 0) + climbFactor + bankLoad * 0.08 + winchLoad * 0.04;
    const propSpeed = 0.82 + speed * 0.34 + (boost ? 0.14 : 0) + climbFactor * 1.15 + bankLoad * 0.08;
    // The same fixed graph becomes a faster, smoother piston/propeller whirr.
    // Its tonal gains fall as wind brightens, keeping the louder midrange from
    // producing a level jump. AM depth always stays below the body gain.
    const groundWarmth = clamp((13 - altitude) / 7, 0, 1);
    const waterSpray = surface === 'water' ? groundWarmth : 0;
    const solidSlap = (surface === 'roof' || surface === 'canyon' || surface === 'dust') ? groundWarmth : 0;
    this._syncSampleLoops({
      active,
      blend,
      speed,
      boost,
      climbFactor,
      bankLoad,
      groundWarmth,
      stealthDamp,
      winching,
      winchLoad
    });
    const hasSampleRotor = Boolean(this._sampleLoops.rotorMain || this._sampleLoops.propEngine);
    const synthRotorScale = hasSampleRotor ? 0.65 : 1;
    this._target(this.rotorBus.gain, active ? mix(0.68 + speed * 0.18 + groundWarmth * 0.08, 0.64 + speed * 0.14) * (lowCover ? 0.86 : 1) : 0, 0.15);
    this._target(this._rotor.body.frequency, mix(48 * rotorSpeed, 96 * propSpeed), 0.15);
    this._target(this._rotor.sub.frequency, mix(24 * rotorSpeed, 47 * propSpeed), 0.15);
    this._target(this._rotor.blade.frequency, mix(15.5 * rotorSpeed, 49 * propSpeed), 0.14);
    this._target(this._rotor.bodyGain.gain, mix(0.13 + groundWarmth * 0.025 + solidSlap * 0.015, 0.085) * synthRotorScale, 0.15);
    this._target(this._rotor.subGain.gain, mix(0.12 + groundWarmth * 0.035 + solidSlap * 0.02, 0.07) * synthRotorScale, 0.15);
    this._target(this._rotor.bladeDepth.gain, mix(0.065 + groundWarmth * 0.015 + bankLoad * 0.018 + wakeDescent * 0.022, 0.024) * synthRotorScale, 0.15);
    this._target(this._rotor.airFilter.frequency, mix(440 + speed * 330 + (boost ? 320 : 0) + altWind * 240 + highAltBuffet * 220 + waterSpray * 240 + bankLoad * 280, 900 + speed * 900 + (boost ? 440 : 0) + altWind * 350 + highAltBuffet * 220 + waterSpray * 220 + bankLoad * 240) * stealthDamp, 0.18);
    this._target(this._rotor.airGain.gain, mix(0.035 + speed * 0.035 + (boost ? 0.02 : 0) + altWind * 0.014 + highAltBuffet * 0.015 + waterSpray * 0.018 + bankLoad * 0.016, 0.05 + speed * 0.04 + (boost ? 0.012 : 0) + altWind * 0.018 + highAltBuffet * 0.015 + waterSpray * 0.014 + bankLoad * 0.012) * synthRotorScale, 0.15);
    this._target(this._rotor.turbine.frequency, mix(210 * rotorSpeed, 145 * propSpeed), 0.16);
    this._target(this._rotor.turbineFilter.frequency, mix(520 + speed * 320 + (boost ? 280 : 0) + winchLoad * 120, 680 + speed * 480 + (boost ? 360 : 0)) * stealthDamp, 0.18);
    this._target(this._rotor.turbineGain.gain, mix(0.01 + speed * 0.012 + (boost ? 0.01 : 0) + winchLoad * 0.006, 0.016 + speed * 0.016 + (boost ? 0.012 : 0)) * (lowCover ? 0.55 : 1) * synthRotorScale, 0.15);

    // Continuous Blade-Vortex Interaction (BVI) slap & tail-rotor yaw harmonic
    if (this._rotor.bviGain) {
      const bviLevel = this._telemetry.bviIntensity;
      this._target(this._rotor.bviOsc.frequency, mix(112 * rotorSpeed + bankLoad * 28, 165 * propSpeed), 0.12);
      this._target(this._rotor.bviFilter.frequency, (340 + bviLevel * 360 + solidSlap * 110) * stealthDamp, 0.12);
      this._target(this._rotor.bviGain.gain, (active ? mix(0.008 + bviLevel * 0.052, 0.004 + bankLoad * 0.012) : 0) * synthRotorScale, 0.1);
      this._target(this._rotor.bviPulseDepth.gain, (active ? mix(0.006 + bviLevel * 0.044, 0.002) : 0) * synthRotorScale, 0.1);
    }
    if (this._rotor.tailGain) {
      this._target(this._rotor.tailOsc.frequency, mix(188 * rotorSpeed + absBankRate * 8.5, 240 * propSpeed), 0.12);
      this._target(this._rotor.tailFilter.frequency, (580 + bankLoad * 290 + speed * 160) * stealthDamp, 0.14);
      this._target(this._rotor.tailGain.gain, (active ? mix(0.012 + bankLoad * 0.022, 0.008) * (lowCover ? 0.65 : 1) : 0) * synthRotorScale, 0.12);
    }

    if (active && this.aircraft === 'helicopter' && (absBankRate > 1.6 || climb < -3.2 || Math.abs(climb) > 7)) {
      this._bladeSlapTimer = (this._bladeSlapTimer || 0) - delta;
      if (this._bladeSlapTimer <= 0) {
        const slapUrgency = Math.max(bankLoad, wakeDescent);
        this._bladeSlapTimer = clamp(0.18 - slapUrgency * 0.075, 0.085, 0.22);
        this._noise({
          time: this.context.currentTime,
          duration: 0.055,
          gain: 0.03 + slapUrgency * 0.032,
          frequency: 340 + slapUrgency * 310,
          filterType: 'bandpass',
          q: 1.65,
          attack: 0.002,
          release: 0.042
        });
      }
    } else {
      this._bladeSlapTimer = 0;
    }

    if (this._rotor.boostGain) {
      this._target(this._rotor.boostGain.gain, active && boost ? 0.075 : 0, 0.12);
      this._target(this._rotor.boostFilter.frequency, boost ? 1150 + speed * 450 : 720, 0.14);
    }
    if (this._rotor.winchGain) {
      this._target(this._rotor.winchGain.gain, active && winching ? 0.034 + winchLoad * 0.018 : 0, 0.1);
      this._target(this._rotor.winchOsc.frequency, winching ? 172 + speed * 22 + winchLoad * 38 : 155, 0.12);
    }
    if (this._rotor.samGain) {
      const mDist = this._threat?.missileDist ?? Infinity;
      const prox = mDist < 65 ? clamp(1 - mDist / 65, 0, 1) : 0;
      const samGate = active && (prox > 0.08 || (this._threat?.samLock ?? 0) > 0.45);
      const pulseWave = 0.55 + 0.45 * Math.sin((this.context.currentTime || 0) * (10 + prox * 22));
      this._target(this._rotor.samGain.gain, samGate ? (0.018 + prox * 0.032) * pulseWave : 0, 0.05);
      this._target(this._rotor.samOsc.frequency, 840 + prox * 620, 0.06);
    }
    if (this.musicFilter) {
      const duckCutoff = (lowCover || this._threat?.criticalHull) ? 1350 : 18000;
      this._target(this.musicFilter.frequency, duckCutoff, 0.25);
    }

    if (!this.musicEnabled) return;
    const now = this.context.currentTime;
    // Long frames resume at the next note rather than scheduling missed beats.
    if (this._nextStepTime < now - 0.2) this._nextStepTime = now + 0.03;
    let scheduled = 0;
    const stepDur = this._currentNoteStep();
    while (this._nextStepTime < now + 0.16 && scheduled++ < 3) {
      this._scoreStep(this._step++, this._nextStepTime);
      this._nextStepTime += stepDur;
    }
  }

  _scoreStep(step, time) {
    const progressions = {
      cold: [[52, 59, 64, 67, 71], [48, 55, 60, 64, 67], [45, 52, 57, 60, 64], [47, 54, 59, 62, 66]],
      hot: [[45, 52, 57, 58, 64], [46, 53, 58, 61, 65], [43, 50, 55, 58, 62], [45, 52, 57, 60, 64]],
      canyon: [[48, 55, 60, 62, 67], [46, 53, 58, 60, 65], [43, 50, 55, 58, 62], [41, 48, 53, 57, 60]],
      base: [[50, 57, 62, 65, 69], [46, 53, 58, 62, 65], [41, 48, 53, 57, 60], [48, 55, 60, 64, 67]]
    };
    const family = ['snow', 'glacier'].includes(this._biome) ? 'cold'
      : ['wildfire', 'volcano'].includes(this._biome) ? 'hot'
      : ['canyon', 'citadel'].includes(this._biome) ? 'canyon' : 'base';
    const progression = progressions[family];
    const chord = progression[Math.floor(step / 16) % progression.length];
    const beat = step % 16;
    const threat = this._threat || {};
    const tension = clamp((threat.samLock || 0) * 0.6 + (threat.criticalHull ? 0.5 : 0) + (threat.spotted ? 0.35 : 0));
    const exfilBoost = this._hotExfil ? 0.28 : 0;
    const bossOrThreat = this._bossActive || threat.boss || this._hotExfil;
    const intensity = clamp(this._intensity + (bossOrThreat ? 0.22 : 0) + tension * 0.2 + exfilBoost);
    // Stem 1: Pad
    if (beat === 0) {
      for (let i = 1; i < 5; i++) {
        this._tone({ time, duration: NOTE_STEP * 15.7, frequency: midi(chord[i]), type: family === 'cold' ? 'sine' : 'triangle', gain: 0.036, attack: 0.45, release: 0.75, cutoff: 780 + intensity * 650 + tension * 260, pan: (i - 2.5) * 0.3, group: 'music', detune: i % 2 ? -4 : 4 });
      }
    }
    // Stem 2: Bass
    if (beat % 4 === 0 || (intensity > 0.5 && beat % 4 === 2) || ((bossOrThreat || tension > 0.45) && beat % 2 === 0)) {
      this._tone({ time, duration: bossOrThreat || tension > 0.45 ? 0.26 : 0.46, frequency: midi(chord[0] - 12), type: bossOrThreat || tension > 0.55 ? 'sawtooth' : 'triangle', gain: bossOrThreat ? 0.13 : 0.15, attack: 0.012, release: 0.22, cutoff: 340 + intensity * 320 + tension * 220, group: 'music' });
    }
    // Stem 3: Arp/Lead
    if (beat % 2 === 0 || intensity > 0.6 || this._hotExfil) {
      const pattern = [1, 3, 2, 4, 3, 2, 4, 2];
      const note = chord[pattern[Math.floor(beat / (intensity > 0.6 || this._hotExfil ? 1 : 2)) % pattern.length]] + 12;
      this._tone({ time, duration: 0.5, frequency: midi(note), type: family === 'cold' ? 'triangle' : 'sine', gain: 0.073 + intensity * 0.025, attack: 0.008, release: 0.38, pan: beat % 4 ? 0.36 : -0.36, group: 'music' });
    }
    if (family === 'cold' && (beat === 6 || beat === 14)) {
      this._tone({ time, duration: 0.42, frequency: midi(chord[4] + 24), type: 'sine', gain: 0.032, attack: 0.004, release: 0.36, pan: beat === 6 ? -0.45 : 0.45, group: 'music' });
    }
    if ((tension > 0.25 || bossOrThreat) && beat % 4 === 2) {
      this._tone({ time, duration: 0.16, frequency: midi(chord[2] + 12), type: 'triangle', gain: 0.032 + tension * 0.036, attack: 0.004, release: 0.12, cutoff: 1450 + tension * 900, pan: beat % 8 === 2 ? -0.45 : 0.45, group: 'music' });
    }
    // Stem 4: Percussion
    if (threat.criticalHull && step % 8 === 0) {
      this._tone({ time, duration: 0.11, frequency: 66, endFrequency: 38, gain: 0.11, attack: 0.004, release: 0.09, group: 'music' });
      this._tone({ time: time + 0.13, duration: 0.1, frequency: 60, endFrequency: 34, gain: 0.085, attack: 0.004, release: 0.08, group: 'music' });
    }
    if (intensity > 0.23 && (beat % 4 === 0 || (bossOrThreat && beat === 14) || (family === 'hot' && beat % 4 === 3))) {
      this._tone({ time, duration: 0.14, frequency: family === 'hot' ? 104 : 94, endFrequency: 42, gain: 0.17 * intensity, attack: 0.002, release: 0.115, group: 'music' });
    }
    if (intensity > 0.4 && (beat % 2 === 1 || bossOrThreat)) {
      this._noise({ time, duration: 0.055, gain: 0.026 * intensity, frequency: bossOrThreat ? 5400 : 6500, filterType: 'highpass', attack: 0.001, release: 0.04, pan: beat % 2 ? 0.2 : -0.2, group: 'music' });
    }
    // Wave 14 Adaptive Stem 5: Overdrive octave shimmer lead (combo >= 6)
    if (this._overdrive && (beat % 2 === 1 || beat === 0 || beat === 6 || beat === 12)) {
      const leadNote = chord[(beat % 4) + 1] + 24;
      this._tone({ time, duration: 0.22, frequency: midi(leadNote), type: 'triangle', gain: 0.044, attack: 0.005, release: 0.17, cutoff: 3200, pan: beat % 4 < 2 ? -0.32 : 0.32, group: 'music' });
    }
    // Wave 14 Adaptive Stem 6: Boss Phase 2/3 syncopated low brass ostinato
    if (this._bossPhase >= 2 && (beat === 0 || beat === 3 || beat === 6 || beat === 10 || beat === 12 || beat === 14)) {
      this._tone({ time, duration: 0.19, frequency: midi(chord[0] - 12), type: 'sawtooth', gain: this._bossPhase >= 3 ? 0.105 : 0.082, attack: 0.006, release: 0.14, cutoff: this._bossPhase >= 3 ? 980 : 720, group: 'music' });
      if (this._bossPhase >= 3 && (beat === 6 || beat === 10)) {
        this._tone({ time, duration: 0.12, frequency: 112, endFrequency: 40, gain: 0.14, attack: 0.002, release: 0.095, group: 'music' });
      }
    }
  }

  /**
   * opts: volume (0..1, default 1), pan (-1..1), intensity (0..1, default 1),
   * distance (world meters, optional), doppler (0.65..1.45, optional), angle (radians, optional).
   * Unknown effect names are deliberately ignored.
   */
  play(name, opts = {}) {
    this.recordImpulse(name, opts);
    if (!this._canPlay()) return false;
    const time = this.context.currentTime;
    const intervals = { fire: 0.055, enemyFire: 0.075, rocket: 0.06, salvoLock: 0.06, salvoFire: 0.25, gpws: 0.6, dryFire: 0.28, explosion: 0.045, chainBlast: 0.06, hit: 0.08, scrape: 0.24, evade: 0.4, flare: 0.25, suppress: 0.35, samLock: 0.36, samLaunch: 0.4, hardpointBreak: 0.2, wingmateOrder: 0.35, crit: 0.12, missileIntercept: 0.08, ambushKill: 0.25, flyby: 0.35, winchLatch: 0.25, bossIncoming: 0.8, bossPhaseShift: 0.7, bossDown: 0.8, winchTick: 0.32, approachGate: 0.25, warning: 0.7, hazardWarning: 0.8, thunder: 1.1, shieldBlock: 0.12, perfectRescue: 0.2, boost: 0.45, ui: 0.05, levelUp: 0.45, spotted: 0.9, radarJam: 0.9, hotZone: 0.35, endlessWave: 0.8, hotExfil: 1.0, hotExfilComplete: 1.0, rookieGuard: 0.6, radioComms: 0.5, wingmateDoctrine: 0.25, endlessDraft: 0.6, perkPicked: 0.35, visorToggle: 0.18, radarDestroyed: 0.4, farpCaptured: 0.5, beaconHacked: 0.4, dropshipInbound: 0.7, dropshipIntercepted: 0.4, alertLockdown: 0.7, wingmateActive: 0.3, slingLoaded: 0.4, slingDelivered: 0.4, escortStarted: 0.6, escortCleared: 0.5, escortStalled: 0.5, supplyCrate: 0.4, altWeatherShift: 0.6, streakBonus: 0.4, spotterSaved: 0.5, waterSplash: 0.2, splash: 0.2, cabinBoard: 0.18, offload: 0.3, offloadChime: 0.3, radioSquelch: 0.25, blackoutSurge: 0.5, blackoutRing: 0.5, bossHorn: 0.7 };
    if (time - (this._lastSound.get(name) ?? -Infinity) < (intervals[name] || 0.025)) return false;
    this._lastSound.set(name, time);
    const volume = clamp(opts.volume ?? 1);
    const power = clamp(opts.intensity ?? 1);
    const pan = clamp(opts.pan ?? 0, -1, 1);
    const doppler = clamp(opts.doppler ?? 1, 0.65, 1.45);
    const spatial = (Number.isFinite(opts.angle) || Number.isFinite(opts.distance) || Number.isFinite(opts.x) || Number.isFinite(opts.z))
      ? { angle: opts.angle, distance: opts.distance, x: opts.x, y: opts.y, z: opts.z }
      : null;
    const airCutoff = Number.isFinite(opts.distance) && opts.distance > 10
      ? clamp(15000 * Math.exp(-opts.distance / 82), 520, 16000)
      : null;
    const jitter = 0.94 + Math.random() * 0.12;
    const tone = (settings) => {
      const baseCutoff = settings.cutoff;
      const mergedCutoff = airCutoff != null
        ? (baseCutoff != null ? Math.min(baseCutoff, airCutoff) : airCutoff)
        : baseCutoff;
      this._tone({
        time,
        pan,
        spatial,
        ...settings,
        frequency: (settings.frequency ?? 440) * doppler,
        endFrequency: settings.endFrequency != null ? settings.endFrequency * doppler : undefined,
        cutoff: mergedCutoff,
        gain: (settings.gain ?? 0.15) * volume
      });
    };
    const noise = (settings) => {
      const rawFreq = (settings.frequency ?? 1000) * (0.35 + 0.65 * doppler);
      const rawEnd = settings.endFrequency != null ? settings.endFrequency * (0.35 + 0.65 * doppler) : undefined;
      this._noise({
        time,
        pan,
        spatial,
        ...settings,
        frequency: airCutoff != null ? Math.min(rawFreq, airCutoff) : rawFreq,
        endFrequency: rawEnd != null ? (airCutoff != null ? Math.min(rawEnd, airCutoff) : rawEnd) : undefined,
        gain: (settings.gain ?? 0.15) * volume
      });
    };
    const playSample = (cueId, { gain = 0.36, rate = doppler, pitchJitter = 0.04, group = 'effects' } = {}) => {
      if (!this.samples?.has(cueId)) return null;
      const targetBus = group === 'punch' && this.punchBus ? this.punchBus : this.effectsBus;
      return this.samples.playOneShot(cueId, targetBus, {
        time,
        volume: gain * volume,
        playbackRate: rate,
        pitchJitter,
        pan,
        cutoff: airCutoff
      });
    };
    const melody = (notes, spacing, duration, gain, type = 'sine') => notes.forEach((note, i) => tone({ time: time + i * spacing, frequency: midi(note), duration, gain, type, attack: 0.008, release: duration * 0.75 }));

    switch (name) {
      case 'fire':
        playSample('cannon_shot', { gain: opts.overdrive ? 0.42 : 0.34, pitchJitter: 0.07, group: 'effects' });
        tone({ frequency: (opts.overdrive ? 260 : 195) * jitter, endFrequency: 64 * jitter, duration: 0.085, gain: 0.15, type: opts.overdrive ? 'sawtooth' : 'triangle', cutoff: opts.overdrive ? 2600 : 1800, attack: 0.002, release: 0.065 });
        noise({ frequency: (opts.overdrive ? 2600 : 2100) * jitter, endFrequency: 680, duration: 0.06, gain: 0.11, filterType: 'bandpass', q: 0.75, attack: 0.001, release: 0.05 });
        if (opts.overdrive) tone({ frequency: 980 * jitter, endFrequency: 440, duration: 0.055, gain: 0.045, type: 'sine', attack: 0.001, release: 0.045 });
        break;
      case 'enemyFire':
        tone({ frequency: 340 * jitter, endFrequency: 115 * jitter, duration: 0.065, gain: 0.085, type: 'sawtooth', cutoff: 1450, attack: 0.001, release: 0.048 });
        noise({ frequency: 1750 * jitter, endFrequency: 740, duration: 0.045, gain: 0.05, filterType: 'bandpass', q: 1.1, attack: 0.001, release: 0.036 });
        break;
      case 'rocket':
        playSample('missile_launch', { gain: 0.34, pitchJitter: 0.05, group: 'punch' });
        noise({ frequency: 720, endFrequency: 2800, duration: 0.4, gain: 0.2, filterType: 'bandpass', q: 0.65, attack: 0.014, release: 0.26, group: 'punch' });
        tone({ frequency: 195, endFrequency: 52, duration: 0.32, gain: 0.16, type: 'sawtooth', cutoff: 740, attack: 0.006, release: 0.24, group: 'punch' });
        break;
      case 'salvoLock': {
        const slot = clamp(opts.slot ?? 1, 1, 3);
        const f = 880 + (slot - 1) * 260;
        tone({ frequency: f, endFrequency: f * 1.14, duration: 0.095, gain: 0.12, type: 'triangle', attack: 0.002, release: 0.075 });
        tone({ time: time + 0.03, frequency: f * 1.5, duration: 0.065, gain: 0.075, type: 'sine', attack: 0.002, release: 0.05 });
        break;
      }
      case 'salvoFire':
        playSample('missile_launch', { gain: 0.44, pitchJitter: 0.05, group: 'punch' });
        this._triggerDuck({ hold: 0.22, musicDb: -3.0, ambienceDb: -5.0 });
        noise({ frequency: 920, endFrequency: 3600, duration: 0.48, gain: 0.24, filterType: 'bandpass', q: 0.6, attack: 0.01, release: 0.32, group: 'punch' });
        tone({ frequency: 230, endFrequency: 48, duration: 0.38, gain: 0.2, type: 'sawtooth', cutoff: 980, attack: 0.005, release: 0.28, group: 'punch' });
        break;
      case 'gpws':
        this._triggerDuck({ hold: 0.32, musicDb: -3.0, ambienceDb: -5.0 });
        [0, 0.14].forEach((d) => {
          tone({ time: time + d, frequency: 640, endFrequency: 1180, duration: 0.11, gain: 0.14, type: 'sawtooth', cutoff: 2100, attack: 0.004, release: 0.08 });
        });
        break;
      case 'explosion':
        playSample('explosion_sub', { gain: 0.38 + power * 0.1, rate: clamp(doppler * (1.04 - power * 0.12), 0.72, 1.3), pitchJitter: 0.06, group: 'punch' });
        if (power >= 0.75) this._triggerDuck({ hold: 0.28, musicDb: -3.0, ambienceDb: -5.0 });
        noise({ frequency: (2100 + power * 1500) * jitter, endFrequency: 95, duration: 0.5 + power * 0.36, gain: 0.24 + power * 0.12, filterType: 'lowpass', attack: 0.002, release: 0.46 + power * 0.26, group: 'punch' });
        tone({ frequency: (120 + power * 40) * jitter, endFrequency: 28, duration: 0.4 + power * 0.22, gain: 0.29, type: 'sine', attack: 0.002, release: 0.35 + power * 0.18, group: 'punch' });
        break;
      case 'chainBlast':
        playSample('explosion_sub', { gain: 0.48, rate: clamp(doppler * 0.88, 0.72, 1.2), pitchJitter: 0.05, group: 'punch' });
        this._triggerDuck({ hold: 0.35, musicDb: -3.0, ambienceDb: -5.0 });
        noise({ frequency: 2600, endFrequency: 80, duration: 0.75, gain: 0.28, filterType: 'lowpass', attack: 0.002, release: 0.65, group: 'punch' });
        tone({ frequency: 145, endFrequency: 26, duration: 0.62, gain: 0.32, type: 'sine', attack: 0.002, release: 0.55, group: 'punch' });
        tone({ time: time + 0.05, frequency: 320, endFrequency: 72, duration: 0.26, gain: 0.13, type: 'sawtooth', cutoff: 920, attack: 0.003, release: 0.2, group: 'punch' });
        break;
      case 'waterSplash':
      case 'splash':
        playSample('water_splash', { gain: 0.44, pitchJitter: 0.06, group: 'effects' });
        noise({ frequency: 2200, endFrequency: 380, duration: 0.48, gain: 0.18, filterType: 'bandpass', q: 0.9, attack: 0.008, release: 0.38 });
        tone({ frequency: 135, endFrequency: 42, duration: 0.18, gain: 0.12, type: 'sine', attack: 0.002, release: 0.14 });
        break;
      case 'hit':
        tone({ frequency: 170 * jitter, endFrequency: 65, duration: 0.18, gain: 0.2, type: 'triangle', attack: 0.001, release: 0.16 });
        noise({ frequency: 900 * jitter, duration: 0.13, gain: 0.13, filterType: 'bandpass', q: 1.5, attack: 0.002, release: 0.11 });
        break;
      case 'scrape':
        noise({ frequency: 2900, endFrequency: 1100, duration: 0.15, gain: 0.11, filterType: 'bandpass', q: 1.9, attack: 0.003, release: 0.12 });
        tone({ frequency: 420, endFrequency: 260, duration: 0.12, gain: 0.065, type: 'sawtooth', cutoff: 1400, attack: 0.003, release: 0.09 });
        break;
      case 'evade':
        tone({ frequency: 420, endFrequency: 1260, duration: 0.24, gain: 0.13, type: 'sine', attack: 0.008, release: 0.18 });
        melody([81, 88], 0.045, 0.18, 0.09, 'triangle');
        noise({ frequency: 1600, endFrequency: 3600, duration: 0.22, gain: 0.075, filterType: 'bandpass', q: 0.9, attack: 0.01, release: 0.16 });
        break;
      case 'flare':
        tone({ frequency: 340, endFrequency: 110, duration: 0.14, gain: 0.13, type: 'triangle', attack: 0.002, release: 0.1 });
        noise({ frequency: 3800, endFrequency: 1400, duration: 0.42, gain: 0.16, filterType: 'bandpass', q: 1.1, attack: 0.004, release: 0.32 });
        break;
      case 'suppress':
        noise({ frequency: 3200, endFrequency: 650, duration: 0.58, gain: 0.21, filterType: 'bandpass', q: 0.7, attack: 0.012, release: 0.46 });
        tone({ frequency: 520, endFrequency: 210, duration: 0.36, gain: 0.11, type: 'sine', attack: 0.015, release: 0.28 });
        break;
      case 'samLock': {
        const urgency = clamp(opts.urgency ?? opts.intensity ?? 0.5);
        const freq = 1080 + urgency * 740;
        const delays = urgency > 0.72 ? [0, 0.07, 0.14] : [0, 0.1];
        delays.forEach((delay) => tone({ time: time + delay, frequency: freq, duration: 0.055, gain: 0.085 + urgency * 0.035, type: 'triangle', attack: 0.002, release: 0.04 }));
        playSample('sam_lock_alert', { gain: 0.32, rate: doppler, pitchJitter: 0.02, group: 'effects' });
        this._triggerDuck({ hold: 0.24, musicDb: -3.0, ambienceDb: -5.0 });
        break;
      }
      case 'samLaunch':
        playSample('sam_lock_alert', { gain: 0.34, rate: doppler, pitchJitter: 0.03, group: 'effects' });
        playSample('missile_launch', { gain: 0.28, rate: doppler, pitchJitter: 0.05, group: 'punch' });
        this._triggerDuck({ hold: 0.32, musicDb: -3.0, ambienceDb: -5.0 });
        noise({ frequency: 1100, endFrequency: 3400, duration: 0.44, gain: 0.18, filterType: 'bandpass', q: 0.8, attack: 0.01, release: 0.32 });
        [0, 0.09, 0.18].forEach((delay) => tone({ time: time + delay, frequency: 1480, duration: 0.055, gain: 0.1, type: 'sawtooth', cutoff: 2600, attack: 0.002, release: 0.04 }));
        break;
      case 'hardpointBreak':
        playSample('explosion_sub', { gain: 0.42, pitchJitter: 0.05, group: 'punch' });
        this._triggerDuck({ hold: 0.30, musicDb: -3.0, ambienceDb: -5.0 });
        noise({ frequency: 2800, endFrequency: 120, duration: 0.62, gain: 0.26, filterType: 'lowpass', attack: 0.002, release: 0.52, group: 'punch' });
        tone({ frequency: 185, endFrequency: 42, duration: 0.48, gain: 0.26, type: 'sine', attack: 0.002, release: 0.4, group: 'punch' });
        melody([86, 91], 0.055, 0.22, 0.11, 'triangle');
        break;
      case 'wingmateOrder':
        this._squelch(time, pan, volume, spatial, airCutoff);
        melody([79, 86, 91], 0.045, 0.14, 0.09, 'triangle');
        noise({ frequency: 1200, endFrequency: 2800, duration: 0.26, gain: 0.08, filterType: 'bandpass', q: 0.85, attack: 0.015, release: 0.18 });
        break;
      case 'enemyHit':
        tone({ frequency: 640 * jitter, endFrequency: 420 * jitter, duration: 0.042, gain: 0.065, type: 'triangle', attack: 0.001, release: 0.034 });
        break;
      case 'crit':
        tone({ frequency: 880, endFrequency: 1320, duration: 0.12, gain: 0.11, type: 'triangle', attack: 0.002, release: 0.09 });
        tone({ time: time + 0.03, frequency: 1560, endFrequency: 1180, duration: 0.1, gain: 0.07, type: 'sine', attack: 0.002, release: 0.08 });
        break;
      case 'missileIntercept':
        noise({ frequency: 2800, endFrequency: 950, duration: 0.16, gain: 0.14, filterType: 'bandpass', q: 1.1, attack: 0.002, release: 0.12 });
        melody([84, 91], 0.035, 0.12, 0.085, 'triangle');
        break;
      case 'ambushKill':
        melody([78, 85], 0.045, 0.15, 0.075, 'sine');
        break;
      case 'flyby':
        noise({ frequency: 2100, endFrequency: 310, duration: 0.3, gain: 0.13, filterType: 'bandpass', q: 1.3, attack: 0.03, release: 0.22 });
        tone({ frequency: 580, endFrequency: 145, duration: 0.28, gain: 0.09, type: 'sawtooth', cutoff: 1650, attack: 0.025, release: 0.2 });
        break;
      case 'winchLatch':
        playSample('cabin_board', { gain: 0.30, pitchJitter: 0.03 });
        tone({ frequency: 640, endFrequency: 920, duration: 0.09, gain: 0.085, type: 'triangle', attack: 0.002, release: 0.07 });
        noise({ frequency: 1800, duration: 0.06, gain: 0.045, filterType: 'bandpass', q: 2.0, attack: 0.002, release: 0.045 });
        break;
      case 'cabinBoard':
        playSample('cabin_board', { gain: 0.42, pitchJitter: 0.03 });
        tone({ frequency: 1420, endFrequency: 980, duration: 0.045, gain: 0.075, type: 'triangle', attack: 0.001, release: 0.032 });
        melody([74, 81], 0.06, 0.16, 0.095, 'sine');
        break;
      case 'bossIncoming':
        this._squelch(time, pan, volume, spatial, airCutoff);
        playSample('boss_horn', { gain: 0.42, pitchJitter: 0.02, group: 'punch' });
        this._triggerDuck({ hold: 0.50, musicDb: -3.0, ambienceDb: -5.0 });
        [0, 0.16].forEach((delay) => tone({ time: time + delay, frequency: 680, duration: 0.1, gain: 0.11, type: 'triangle', attack: 0.005, release: 0.075 }));
        break;
      case 'bossPhaseShift':
        this._squelch(time, pan, volume, spatial, airCutoff);
        playSample('boss_horn', { gain: 0.46, pitchJitter: 0.02, group: 'punch' });
        this._triggerDuck({ hold: 0.55, musicDb: -3.0, ambienceDb: -5.0 });
        tone({ frequency: 92, endFrequency: 34, duration: 0.34, gain: 0.22, type: 'sine', attack: 0.004, release: 0.28, group: 'punch' });
        tone({ time: time + 0.02, frequency: 540, endFrequency: 410, duration: 0.14, gain: 0.11, type: 'sawtooth', cutoff: 1700, attack: 0.004, release: 0.10 });
        tone({ time: time + 0.18, frequency: 720, endFrequency: 540, duration: 0.16, gain: 0.11, type: 'sawtooth', cutoff: 2100, attack: 0.004, release: 0.12 });
        break;
      case 'bossHorn':
        playSample('boss_horn', { gain: 0.48, pitchJitter: 0.02, group: 'punch' });
        this._triggerDuck({ hold: 0.55, musicDb: -3.0, ambienceDb: -5.0 });
        tone({ frequency: 65.4, endFrequency: 62, duration: 0.72, gain: 0.18, type: 'sawtooth', cutoff: 640, attack: 0.02, release: 0.42, group: 'punch' });
        tone({ frequency: 98, endFrequency: 94, duration: 0.68, gain: 0.12, type: 'triangle', cutoff: 760, attack: 0.025, release: 0.4, group: 'punch' });
        break;
      case 'bossDown':
        this._squelch(time, pan, volume, spatial, airCutoff);
        playSample('explosion_sub', { gain: 0.44, rate: 0.85, pitchJitter: 0.03, group: 'punch' });
        this._triggerDuck({ hold: 0.55, musicDb: -3.0, ambienceDb: -5.0 });
        tone({ frequency: 78, endFrequency: 26, duration: 0.38, gain: 0.24, type: 'sine', attack: 0.003, release: 0.32, group: 'punch' });
        melody([74, 81, 86], 0.07, 0.24, 0.1, 'triangle');
        break;
      case 'hotExfil':
        this._squelch(time, pan, volume, spatial, airCutoff);
        this._triggerDuck({ hold: 0.36, musicDb: -3.0, ambienceDb: -5.0 });
        [0, 0.14].forEach((delay) => tone({ time: time + delay, frequency: 740, endFrequency: 980, duration: 0.11, gain: 0.12, type: 'sawtooth', cutoff: 1900, attack: 0.004, release: 0.08 }));
        melody([74, 81, 86], 0.08, 0.22, 0.09, 'triangle');
        break;
      case 'hotExfilComplete':
        playSample('offload_chime', { gain: 0.42, pitchJitter: 0.01 });
        this._triggerDuck({ hold: 0.36, musicDb: -3.0, ambienceDb: -5.0 });
        melody([74, 81, 86, 93], 0.065, 0.38, 0.13, 'triangle');
        break;
      case 'rookieGuard':
        tone({ frequency: 520, endFrequency: 1460, duration: 0.26, gain: 0.14, type: 'sine', attack: 0.005, release: 0.2 });
        melody([79, 86], 0.05, 0.22, 0.1, 'triangle');
        break;
      case 'rescue':
        playSample('cabin_board', { gain: 0.36, pitchJitter: 0.03 });
        melody([74, 77, 81], 0.075, 0.32, 0.16);
        tone({ frequency: midi(62), duration: 0.45, gain: 0.08, attack: 0.012, release: 0.36, type: 'triangle' });
        break;
      case 'perfectRescue':
        playSample('cabin_board', { gain: 0.38, pitchJitter: 0.02 });
        playSample('offload_chime', { gain: 0.24, pitchJitter: 0.01 });
        this._triggerDuck({ hold: 0.28, musicDb: -3.0, ambienceDb: -5.0 });
        melody([74, 81, 86, 89], 0.075, 0.42, 0.14);
        [62, 69].forEach(note => tone({ time: time + 0.16, frequency: midi(note), duration: 0.6, gain: 0.06, type: 'triangle', attack: 0.018, release: 0.48 }));
        noise({ time: time + 0.12, frequency: 4200, duration: 0.3, gain: 0.025, filterType: 'highpass', attack: 0.02, release: 0.24 });
        break;
      case 'delivery':
      case 'offload':
      case 'offloadChime':
        playSample('offload_chime', { gain: 0.42, pitchJitter: 0.01 });
        this._triggerDuck({ hold: 0.34, musicDb: -3.0, ambienceDb: -5.0 });
        tone({ frequency: 78, endFrequency: 34, duration: 0.16, gain: 0.14, type: 'sine', attack: 0.003, release: 0.13 });
        melody([62, 69, 74, 77, 81], 0.09, 0.5, 0.16);
        noise({ time: time + 0.03, frequency: 4200, duration: 0.28, gain: 0.034, filterType: 'highpass', attack: 0.02, release: 0.22 });
        break;
      case 'shield':
        tone({ frequency: 330, endFrequency: 1320, duration: 0.42, gain: 0.13, type: 'sine', attack: 0.02, release: 0.28 });
        tone({ frequency: 495, endFrequency: 1980, duration: 0.45, gain: 0.07, type: 'triangle', attack: 0.03, release: 0.3, cutoff: 2400 });
        noise({ frequency: 2000, endFrequency: 4000, duration: 0.22, gain: 0.045, filterType: 'bandpass', attack: 0.02, release: 0.17 });
        break;
      case 'boost':
        noise({ frequency: 400, endFrequency: 2200, duration: 0.55, gain: 0.12, filterType: 'bandpass', q: 0.6, attack: 0.08, release: 0.32 });
        tone({ frequency: 65, endFrequency: 145, duration: 0.45, gain: 0.085, type: 'triangle', attack: 0.035, release: 0.25 });
        break;
      case 'pickup':
        playSample('cabin_board', { gain: 0.28, pitchJitter: 0.04 });
        melody([81, 86], 0.06, 0.25, 0.14);
        break;
      case 'levelUp':
        melody([74, 77, 81, 86], 0.07, 0.42, 0.115, 'triangle');
        tone({ time: time + 0.2, frequency: midi(62), duration: 0.58, gain: 0.065, attack: 0.02, release: 0.45 });
        noise({ time: time + 0.04, frequency: 4400, duration: 0.18, gain: 0.018, filterType: 'highpass', attack: 0.012, release: 0.14 });
        break;
      case 'ui':
        tone({ frequency: 760, endFrequency: 1050, duration: 0.075, gain: 0.11, attack: 0.003, release: 0.055 });
        break;
      case 'win':
        playSample('offload_chime', { gain: 0.42, pitchJitter: 0.01 });
        this._triggerDuck({ hold: 0.42, musicDb: -3.0, ambienceDb: -5.0 });
        melody([62, 65, 69, 74, 77, 81, 86], 0.13, 0.65, 0.16, 'triangle');
        [62, 69, 74].forEach((note) => tone({ time: time + 0.95, frequency: midi(note), duration: 1.25, gain: 0.075, attack: 0.06, release: 0.95, type: 'sine' }));
        break;
      case 'lose':
        this._triggerDuck({ hold: 0.38, musicDb: -3.0, ambienceDb: -5.0 });
        melody([69, 65, 62, 57], 0.17, 0.55, 0.13, 'triangle');
        break;
      case 'warning':
        this._triggerDuck({ hold: 0.28, musicDb: -3.0, ambienceDb: -5.0 });
        [0, 0.16].forEach((delay) => tone({ time: time + delay, frequency: 660, duration: 0.095, gain: 0.11, type: 'triangle', attack: 0.006, release: 0.07 }));
        break;
      case 'hazardWarning':
        this._triggerDuck({ hold: 0.30, musicDb: -3.0, ambienceDb: -5.0 });
        // A measured two-note beacon is distinct from gunship warnings.
        [520, 780].forEach((frequency, i) => tone({ time: time + i * 0.18, frequency, duration: 0.14, gain: 0.1, type: 'triangle', attack: 0.012, release: 0.1 }));
        break;
      case 'shieldBlock':
        tone({ frequency: 760, endFrequency: 1580, duration: 0.12, gain: 0.08, type: 'sine', attack: 0.003, release: 0.1 });
        tone({ frequency: 1320, endFrequency: 2180, duration: 0.14, gain: 0.055, type: 'triangle', attack: 0.001, release: 0.11 });
        noise({ frequency: 3100, endFrequency: 1450, duration: 0.085, gain: 0.05, filterType: 'bandpass', q: 2.2, attack: 0.002, release: 0.065 });
        break;
      case 'spotted':
        this._triggerDuck({ hold: 0.26, musicDb: -3.0, ambienceDb: -5.0 });
        tone({ frequency: 1140, endFrequency: 1520, duration: 0.14, gain: 0.11, type: 'triangle', attack: 0.003, release: 0.11 });
        tone({ time: time + 0.09, frequency: 1380, endFrequency: 1760, duration: 0.12, gain: 0.08, type: 'sine', attack: 0.003, release: 0.09 });
        break;
      case 'radarJam':
      case 'blackoutSurge':
      case 'blackoutRing':
        playSample('blackout_surge', { gain: 0.42, pitchJitter: 0.03, group: 'punch' });
        this._triggerDuck({ hold: 0.40, musicDb: -3.0, ambienceDb: -5.0 });
        tone({ frequency: name === 'radarJam' ? 440 : 124, endFrequency: name === 'radarJam' ? 85 : 28, duration: 0.42, gain: 0.14, type: 'sawtooth', cutoff: 1400, attack: 0.008, release: 0.34 });
        noise({ frequency: 3400, endFrequency: 420, duration: 0.38, gain: 0.12, filterType: 'bandpass', q: 1.4, attack: 0.01, release: 0.3 });
        break;
      case 'hotZone':
        melody([81, 86, 93], 0.055, 0.24, 0.095, 'triangle');
        break;
      case 'endlessWave':
        this._squelch(time, pan, volume, spatial, airCutoff);
        melody([69, 76, 81, 88], 0.075, 0.38, 0.11, 'triangle');
        break;
      case 'thunder':
        this._triggerDuck({ hold: 0.38, musicDb: -3.0, ambienceDb: -5.0 });
        // Low, rolling weather texture, without a sharp full-volume crack.
        noise({ frequency: 850, endFrequency: 130, duration: 1.15, gain: 0.18, filterType: 'lowpass', attack: 0.065, release: 0.95 });
        tone({ frequency: 58, endFrequency: 30, duration: 0.95, gain: 0.13, type: 'sine', attack: 0.04, release: 0.82 });
        break;
      case 'weatherFront':
        noise({ frequency: 320, endFrequency: 980, duration: 0.85, gain: 0.12, filterType: 'bandpass', q: 1.1, attack: 0.18, release: 0.58 });
        tone({ frequency: 112, endFrequency: 78, duration: 0.65, gain: 0.06, type: 'triangle', attack: 0.09, release: 0.5 });
        break;
      case 'winchTick': {
        const pitch = 520 + clamp(opts.progress ?? 0) * 440;
        tone({ frequency: pitch, endFrequency: pitch * 1.12, duration: 0.055, gain: 0.065, type: 'triangle', attack: 0.002, release: 0.042 });
        break;
      }
      case 'dryFire':
        tone({ frequency: 240, endFrequency: 140, duration: 0.05, gain: 0.08, type: 'square', cutoff: 900, attack: 0.001, release: 0.038 });
        break;
      case 'approachGate':
        melody([74, 81], 0.05, 0.18, 0.09, 'triangle');
        break;
      case 'radioSquelch':
        this._squelch(time, pan, volume, spatial, airCutoff);
        break;
      case 'radioComms':
        this._squelch(time, pan, volume, spatial, airCutoff);
        melody([76, 83], 0.04, 0.12, 0.075, 'triangle');
        break;
      case 'wingmateDoctrine':
        this._squelch(time, pan, volume, spatial, airCutoff);
        melody([74, 81, 86], 0.04, 0.14, 0.085, 'triangle');
        break;
      case 'endlessDraft':
        melody([69, 76, 81, 88], 0.06, 0.28, 0.1, 'triangle');
        break;
      case 'perkPicked':
        melody([74, 81, 86, 93], 0.05, 0.26, 0.11, 'sine');
        break;
      case 'visorToggle':
        tone({ frequency: opts.active ? 540 : 1240, endFrequency: opts.active ? 1480 : 480, duration: 0.14, gain: 0.09, type: 'sine', attack: 0.005, release: 0.1 });
        break;
      case 'radarDestroyed':
        this._squelch(time, pan, volume, spatial, airCutoff);
        playSample('explosion_sub', { gain: 0.36, pitchJitter: 0.05, group: 'punch' });
        noise({ frequency: 2400, endFrequency: 140, duration: 0.5, gain: 0.22, filterType: 'lowpass', attack: 0.003, release: 0.42, group: 'punch' });
        melody([86, 81, 74], 0.055, 0.18, 0.09, 'triangle');
        break;
      case 'farpCaptured':
      case 'slingDelivered':
      case 'escortCleared':
      case 'spotterSaved':
        this._squelch(time, pan, volume, spatial, airCutoff);
        melody([74, 81, 86, 93], 0.055, 0.26, 0.11, 'triangle');
        break;
      case 'beaconHacked':
      case 'slingLoaded':
      case 'supplyCrate':
      case 'streakBonus':
        melody([78, 85, 90], 0.045, 0.2, 0.1, 'sine');
        break;
      case 'wingmateActive':
        this._squelch(time, pan, volume, spatial, airCutoff);
        melody([79, 86, 91, 95], 0.04, 0.16, 0.095, 'triangle');
        break;
      case 'dropshipInbound':
      case 'alertLockdown':
      case 'escortStarted':
      case 'escortStalled':
      case 'altWeatherShift':
        this._squelch(time, pan, volume, spatial, airCutoff);
        [0, 0.14].forEach((delay) => tone({ time: time + delay, frequency: 620, endFrequency: 820, duration: 0.1, gain: 0.11, type: 'sawtooth', cutoff: 1850, attack: 0.004, release: 0.08 }));
        break;
      case 'dropshipIntercepted':
        playSample('explosion_sub', { gain: 0.40, pitchJitter: 0.05, group: 'punch' });
        this._triggerDuck({ hold: 0.30, musicDb: -3.0, ambienceDb: -5.0 });
        noise({ frequency: 2600, endFrequency: 120, duration: 0.58, gain: 0.24, filterType: 'lowpass', attack: 0.002, release: 0.48, group: 'punch' });
        melody([81, 88, 93], 0.05, 0.2, 0.1, 'triangle');
        break;
      default:
        return false;
    }
    return true;
  }

  _squelch(time, pan = 0, volume = 1, spatial = null, airCutoff = null) {
    this._triggerDuck({ hold: 0.24, musicDb: -3.0, ambienceDb: -5.0 });
    if (this.samples?.has('radio_squelch')) {
      this.samples.playOneShot('radio_squelch', this.effectsBus, {
        time,
        volume: 0.34 * volume,
        pitchJitter: 0.04,
        pan,
        cutoff: airCutoff
      });
    }
    this._noise({ time, pan, spatial, duration: 0.045, frequency: 2100, gain: 0.05 * volume, filterType: 'bandpass', q: 2.2, attack: 0.002, release: 0.032 });
  }

  _createDirectionalPanner(pan = 0, spatial = null) {
    const ctx = this.context;
    if (!ctx) return null;
    const hasSpatial = Boolean(
      spatial && (
        Number.isFinite(spatial.angle) ||
        Number.isFinite(spatial.distance) ||
        Number.isFinite(spatial.x) ||
        Number.isFinite(spatial.z)
      )
    );
    const directional = pan !== 0 || hasSpatial;
    if (directional && typeof ctx.createPanner === 'function') {
      try {
        const panner = ctx.createPanner();
        panner.panningModel = 'HRTF';
        panner.distanceModel = 'inverse';
        panner.refDistance = 18;
        panner.maxDistance = 240;
        panner.rolloffFactor = 0.25;
        const distMeters = clamp(Number.isFinite(spatial?.distance) ? spatial.distance : 14, 1, 140);
        const az = Number.isFinite(spatial?.angle) ? spatial.angle : clamp(pan, -1, 1) * (Math.PI * 0.48);
        const px = Number.isFinite(spatial?.x) ? spatial.x : Math.sin(az) * distMeters;
        const py = Number.isFinite(spatial?.y) ? spatial.y : 0;
        const pz = Number.isFinite(spatial?.z) ? spatial.z : -Math.cos(az) * distMeters;
        const now = ctx.currentTime || 0;
        if (panner.positionX && typeof panner.positionX.setValueAtTime === 'function') {
          panner.positionX.setValueAtTime(px, now);
          panner.positionY.setValueAtTime(py, now);
          panner.positionZ.setValueAtTime(pz, now);
        } else if (typeof panner.setPosition === 'function') {
          panner.setPosition(px, py, pz);
        }
        return panner;
      } catch {
        // Fall back to stereo panner if 3D PannerNode is unsupported.
      }
    }
    const effectivePan = pan !== 0 ? pan : (Number.isFinite(spatial?.angle) ? clamp(Math.sin(spatial.angle), -1, 1) : 0);
    if (typeof ctx.createStereoPanner === 'function' && effectivePan !== 0) {
      const panner = ctx.createStereoPanner();
      panner.pan.value = clamp(effectivePan, -1, 1);
      return panner;
    }
    return null;
  }

  _makeVoice(time, duration, group, pan, spatial = null) {
    const ctx = this.context;
    // A fixed voice ceiling protects weak mobile devices during dense combat.
    const capacity = group === 'music' ? 24 : 64;
    const sameGroup = [...this._voices].filter((voice) => voice.group === group);
    if (sameGroup.length >= capacity) this._releaseVoice(sameGroup[0]);
    const envelope = ctx.createGain();
    const nodes = [envelope];
    let tail = envelope;
    let panner = null;
    if (group === 'music') {
      if (typeof ctx.createStereoPanner === 'function' && pan !== 0) {
        panner = ctx.createStereoPanner();
        panner.pan.value = clamp(pan, -1, 1);
      }
    } else {
      panner = this._createDirectionalPanner(pan, spatial);
    }
    if (panner) {
      envelope.connect(panner);
      tail = panner;
      nodes.push(panner);
    }
    const targetBus = group === 'music' ? this.musicBus : (group === 'punch' && this.punchBus ? this.punchBus : this.effectsBus);
    tail.connect(targetBus);
    const voice = { group, nodes, sources: [], envelope, end: time + duration, released: false };
    this._voices.add(voice);
    return voice;
  }

  _envelope(param, time, duration, gain, attack, release) {
    const safeAttack = clamp(attack, 0.001, duration * 0.45);
    const safeRelease = clamp(release, 0.005, duration - safeAttack);
    param.setValueAtTime(EPSILON, time);
    param.linearRampToValueAtTime(Math.max(EPSILON, gain), time + safeAttack);
    param.setValueAtTime(Math.max(EPSILON, gain), time + Math.max(safeAttack, duration - safeRelease));
    param.exponentialRampToValueAtTime(EPSILON, time + duration);
  }

  _tone({ time, duration = 0.2, frequency = 440, endFrequency, type = 'sine', gain = 0.1, attack = 0.005, release = 0.14, cutoff, pan = 0, spatial = null, group = 'effects', detune = 0 }) {
    if (!this._canPlay()) return;
    const ctx = this.context;
    const voice = this._makeVoice(time, duration, group, pan, spatial);
    const oscillator = ctx.createOscillator();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(Math.max(20, frequency), time);
    if (endFrequency != null) oscillator.frequency.exponentialRampToValueAtTime(Math.max(20, endFrequency), time + duration);
    oscillator.detune.value = detune;
    if (cutoff) {
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = cutoff;
      filter.Q.value = 0.6;
      oscillator.connect(filter).connect(voice.envelope);
      voice.nodes.push(filter);
    } else oscillator.connect(voice.envelope);
    this._envelope(voice.envelope.gain, time, duration, gain, attack, release);
    voice.sources.push(oscillator);
    voice.nodes.push(oscillator);
    oscillator.onended = () => this._releaseVoice(voice, false);
    oscillator.start(time);
    oscillator.stop(time + duration + 0.015);
  }

  _noise({ time, duration = 0.2, frequency = 1000, endFrequency, gain = 0.1, attack = 0.003, release = 0.16, filterType = 'lowpass', q = 0.7, pan = 0, spatial = null, group = 'effects' }) {
    if (!this._canPlay()) return;
    const ctx = this.context;
    const voice = this._makeVoice(time, duration, group, pan, spatial);
    const source = ctx.createBufferSource();
    source.buffer = this._noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.Q.value = q;
    filter.frequency.setValueAtTime(frequency, time);
    if (endFrequency != null) filter.frequency.exponentialRampToValueAtTime(endFrequency, time + duration);
    source.connect(filter).connect(voice.envelope);
    this._envelope(voice.envelope.gain, time, duration, gain, attack, release);
    voice.sources.push(source);
    voice.nodes.push(source, filter);
    source.onended = () => this._releaseVoice(voice, false);
    source.start(time, Math.random() * 0.7);
    source.stop(time + duration + 0.015);
  }

  _releaseVoice(voice, stop = true) {
    if (voice.released) return;
    voice.released = true;
    if (stop) {
      for (const source of voice.sources) {
        try { source.stop(); } catch { /* Already ended. */ }
      }
    }
    for (const node of voice.nodes) {
      try { node.disconnect(); } catch { /* Disposal is idempotent. */ }
    }
    this._voices.delete(voice);
  }

  _stopVoices(group) {
    for (const voice of [...this._voices]) {
      if (!group || voice.group === group) this._releaseVoice(voice);
    }
    if (!group && this.samples) {
      this.samples.stopAll();
      this._sampleLoops = {};
    }
  }

  dispose() {
    if (this._disposed) return;
    this._disposed = true;
    if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', this._visibilityHandler);
    this._stopVoices();
    this.samples?.dispose();
    this._sampleLoops = {};
    for (const node of [...this._rotorNodes, ...this._weatherNodes, ...this._fxNodes]) {
      try { if (typeof node.stop === 'function') node.stop(); } catch { /* Already stopped. */ }
      try { node.disconnect(); } catch { /* Already disconnected. */ }
    }
    this._rotorNodes = [];
    this._weatherNodes = [];
    this._fxNodes = [];
    this._weather = null;
    this.analyser = null;
    this.reverbNode = null;
    this.reverbGain = null;
    this.musicFilter = null;
    this.punchBus = null;
    this.punchShaper = null;
    this.ambienceDeMaskFilter = null;
    if (this.context) {
      this.context.onstatechange = null;
      for (const node of [
        this.effectsBus,
        this.musicBus,
        this.rotorBus,
        this.weatherBus,
        this.musicDuckGain,
        this.ambienceDuckGain,
        this.sfxBus,
        this.ambienceBus,
        this.musicVolumeBus,
        this.master,
        this.compressor
      ]) {
        try { node?.disconnect(); } catch { /* Already disconnected. */ }
      }
      if (this.context.state !== 'closed') this.context.close().catch(() => {});
    }
    this.sfxBus = null;
    this.ambienceBus = null;
    this.musicVolumeBus = null;
    this.musicDuckGain = null;
    this.ambienceDuckGain = null;
    this.buses = { master: null, music: null, sfx: null, ambience: null };
    this.unlocked = false;
    this._noiseBuffer = null;
    this._weatherBuffer = null;
    this._canopyBuffer = null;
    this._lastSound.clear();
    this._lastImpulseTime.clear();
    this._impulses = [];
  }
}
