// Section 10 Audio Signal, Bus-Topology, Voice-Cap, and Event-Coverage Probe.
import fs from 'node:fs';
import path from 'node:path';
import { AudioEngine } from '../../src/audio.js';
import { ACOUSTIC_CUE_FILES } from '../../src/audio-samples.js';

function walkJsFiles(dir) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) out.push(...walkJsFiles(p));
    else if (ent.isFile() && p.endsWith('.js')) out.push(p);
  }
  return out.sort();
}

function createAudioParam(initial = 0) {
  return {
    value: initial,
    setValueAtTime(v) {
      this.value = v;
      return this;
    },
    linearRampToValueAtTime(v) {
      this.value = v;
      return this;
    },
    exponentialRampToValueAtTime(v) {
      this.value = v;
      return this;
    },
    setTargetAtTime(v) {
      this.value = v;
      return this;
    },
    cancelScheduledValues() {
      return this;
    },
    cancelAndHoldAtTime() {
      return this;
    },
  };
}

class MockAudioNode {
  constructor(ctx, kind, label = '') {
    this.context = ctx;
    this.kind = kind;
    this.label = label;
    this.connections = [];
  }
  connect(dest) {
    this.connections.push(dest);
    this.context.edges.push({ from: this, to: dest });
    return dest;
  }
  disconnect() {
    this.connections.length = 0;
  }
}

export class MockAudioContext {
  constructor() {
    this.state = 'running';
    this.currentTime = 0;
    this.sampleRate = 48000;
    this.edges = [];
    this.nodes = [];
    this.destination = new MockAudioNode(this, 'destination', 'destination');
    this.listener = {
      positionX: createAudioParam(0),
      positionY: createAudioParam(0),
      positionZ: createAudioParam(0),
      forwardX: createAudioParam(0),
      forwardY: createAudioParam(0),
      forwardZ: createAudioParam(-1),
      upX: createAudioParam(0),
      upY: createAudioParam(1),
      upZ: createAudioParam(0),
      setPosition() {},
      setOrientation() {},
    };
  }
  _track(node) {
    this.nodes.push(node);
    return node;
  }
  resume() {
    this.state = 'running';
    return Promise.resolve();
  }
  suspend() {
    this.state = 'suspended';
    return Promise.resolve();
  }
  close() {
    this.state = 'closed';
    return Promise.resolve();
  }
  createGain() {
    const n = new MockAudioNode(this, 'GainNode');
    n.gain = createAudioParam(1);
    return this._track(n);
  }
  createOscillator() {
    const n = new MockAudioNode(this, 'OscillatorNode');
    n.type = 'sine';
    n.frequency = createAudioParam(440);
    n.detune = createAudioParam(0);
    n.started = false;
    n.stopped = false;
    n.start = () => {
      n.started = true;
    };
    n.stop = () => {
      n.stopped = true;
      setTimeout(() => n.onended?.(), 0);
    };
    return this._track(n);
  }
  createBuffer(channels, length, sampleRate) {
    const chData = Array.from({ length: channels }, () => new Float32Array(length));
    return {
      numberOfChannels: channels,
      length,
      sampleRate,
      duration: length / sampleRate,
      getChannelData: (c) => chData[c] || chData[0],
    };
  }
  createBufferSource() {
    const n = new MockAudioNode(this, 'AudioBufferSourceNode');
    n.buffer = null;
    n.loop = false;
    n.playbackRate = createAudioParam(1);
    n.detune = createAudioParam(0);
    n.started = false;
    n.start = () => {
      n.started = true;
    };
    n.stop = () => {
      n.stopped = true;
      setTimeout(() => n.onended?.(), 0);
    };
    return this._track(n);
  }
  createBiquadFilter() {
    const n = new MockAudioNode(this, 'BiquadFilterNode');
    n.type = 'lowpass';
    n.frequency = createAudioParam(1000);
    n.Q = createAudioParam(1);
    n.gain = createAudioParam(0);
    return this._track(n);
  }
  createStereoPanner() {
    const n = new MockAudioNode(this, 'StereoPannerNode');
    n.pan = createAudioParam(0);
    return this._track(n);
  }
  createPanner() {
    const n = new MockAudioNode(this, 'PannerNode');
    n.panningModel = 'equalpower';
    n.distanceModel = 'inverse';
    n.refDistance = 1;
    n.maxDistance = 10000;
    n.rolloffFactor = 1;
    n.positionX = createAudioParam(0);
    n.positionY = createAudioParam(0);
    n.positionZ = createAudioParam(0);
    n.setPosition = (x, y, z) => {
      n.positionX.value = x;
      n.positionY.value = y;
      n.positionZ.value = z;
    };
    return this._track(n);
  }
  createDynamicsCompressor() {
    const n = new MockAudioNode(this, 'DynamicsCompressorNode');
    n.threshold = createAudioParam(-24);
    n.knee = createAudioParam(30);
    n.ratio = createAudioParam(12);
    n.attack = createAudioParam(0.003);
    n.release = createAudioParam(0.25);
    n.reduction = 0;
    return this._track(n);
  }
  createWaveShaper() {
    const n = new MockAudioNode(this, 'WaveShaperNode');
    n.curve = null;
    n.oversample = 'none';
    return this._track(n);
  }
  createDelay() {
    const n = new MockAudioNode(this, 'DelayNode');
    n.delayTime = createAudioParam(0);
    return this._track(n);
  }
  createConvolver() {
    const n = new MockAudioNode(this, 'ConvolverNode');
    n.buffer = null;
    n.normalize = true;
    return this._track(n);
  }
  createAnalyser() {
    const n = new MockAudioNode(this, 'AnalyserNode');
    n.fftSize = 2048;
    n.frequencyBinCount = 1024;
    n.getByteFrequencyData = (arr) => arr.fill(0);
    n.getFloatTimeDomainData = (arr) => arr.fill(0);
    return this._track(n);
  }
  decodeAudioData() {
    return Promise.resolve(this.createBuffer(1, 4800, 48000));
  }
}

function canReach(startNode, targetNode, maxDepth = 10) {
  if (!startNode || !targetNode) return false;
  const visited = new Set();
  const queue = [{ node: startNode, depth: 0 }];
  while (queue.length > 0) {
    const { node, depth } = queue.shift();
    if (node === targetNode) return true;
    if (depth >= maxDepth || visited.has(node)) continue;
    visited.add(node);
    for (const next of node.connections || []) {
      queue.push({ node: next, depth: depth + 1 });
    }
  }
  return false;
}

export async function runAudioAcceptanceProbe(repoRoot) {
  const defects = [];
  const srcDir = path.join(repoRoot, 'src');
  const mainSrc = fs.readFileSync(path.join(srcDir, 'main.js'), 'utf8');
  const audioSrc = fs.readFileSync(path.join(srcDir, 'audio.js'), 'utf8');

  // 1. Complete Event-to-Audio Coverage Scan across src/**/*.js
  const emittedByFile = new Map();
  for (const file of walkJsFiles(srcDir)) {
    const txt = fs.readFileSync(file, 'utf8');
    for (const m of txt.matchAll(/\bemit\??\.\s*\(\s*['"]([^'"]+)['"]|\bemit\s*\(\s*['"]([^'"]+)['"]/g)) {
      const ev = m[1] || m[2];
      if (!ev) continue;
      if (!emittedByFile.has(ev)) emittedByFile.set(ev, []);
      const rel = path.relative(repoRoot, file);
      if (!emittedByFile.get(ev).includes(rel)) emittedByFile.get(ev).push(rel);
    }
  }

  // Extract handleEvents() block or check main.js + declarative event map
  const allEvents = [...emittedByFile.keys()].sort();
  const wiredToAudio = [];
  const visualOnlyInMain = [];
  const unhandledInMain = [];

  // Check if a declarative EVENT_AUDIO_MAP exists in src/
  const nonAudioCombined = walkJsFiles(srcDir)
    .filter((f) => !f.endsWith('audio.js'))
    .map((f) => fs.readFileSync(f, 'utf8'))
    .join('\n');

  const usesDeclarativeAudioDispatch =
    /dispatchGameAudioEvent/.test(mainSrc) && /AUDIO_EVENT_CONTRACT/.test(audioSrc);

  for (const ev of allEvents) {
    const inMain = new RegExp(`['"]${ev}['"]`).test(mainSrc);
    const inDeclarativeAudioMap =
      new RegExp(`EVENT_AUDIO_MAP[\\s\\S]{0,4000}['"]?${ev}['"]?\\s*:`).test(nonAudioCombined) ||
      (usesDeclarativeAudioDispatch && new RegExp(`\\b${ev}\\s*:`).test(audioSrc));
    if (!inMain && !inDeclarativeAudioMap) {
      unhandledInMain.push(ev);
      continue;
    }
    let triggersAudio = inDeclarativeAudioMap;
    for (const m of mainSrc.matchAll(new RegExp(`['"]${ev}['"][\\s\\S]{0,260}`, 'g'))) {
      if (/\baudio\.(?:play|playUi|set|trigger)/.test(m[0])) {
        triggersAudio = true;
        break;
      }
    }
    if (triggersAudio) wiredToAudio.push(ev);
    else visualOnlyInMain.push(ev);
  }

  if (unhandledInMain.length > 0) {
    defects.push(`SND-002:unhandled_emitted_events_in_main(${unhandledInMain.length}/${allEvents.length})`);
  }

  // Check acoustic sample files reachability
  const unreachableSampleCues = [];
  for (const cueId of Object.keys(ACOUSTIC_CUE_FILES)) {
    const usedInAudio = new RegExp(`['"]${cueId}['"]`).test(audioSrc);
    if (!usedInAudio) {
      unreachableSampleCues.push(cueId);
    } else if (cueId === 'water_splash' && !/\b(?:waterSplash|splash)\b/.test(nonAudioCombined)) {
      unreachableSampleCues.push('water_splash(never_dispatched_outside_audio_js)');
    }
  }
  if (unreachableSampleCues.length > 0) {
    defects.push(`SND-004:unreachable_sample_cues([${unreachableSampleCues.join(',')}])`);
  }

  // 2. Runtime MockAudioContext Graph & Behavioral Probe on live AudioEngine
  const prevAC = globalThis.AudioContext;
  const prevFetch = globalThis.fetch;
  let mockCtx = null;
  let preUnlockContextNull = false;
  let rotorReachesAmbienceBus = false;
  let rotorReachesSfxOrAircraftBus = false;
  let hasBrickwallLimiterBeforeDestination = false;
  let pausedUiCueGeneratedNodes = 0;
  let nearFieldUses3dPannerUnder2m = false;

  try {
    globalThis.AudioContext = class extends MockAudioContext {
      constructor() {
        super();
        mockCtx = this;
      }
    };
    globalThis.fetch = async () => ({
      ok: true,
      arrayBuffer: async () => new ArrayBuffer(64),
    });

    const engine = new AudioEngine();
    preUnlockContextNull = engine.context == null;
    if (!preUnlockContextNull) {
      defects.push('SND-PREGESTURE:AudioEngine_created_AudioContext_in_constructor_before_unlock');
    }

    await engine.unlock();
    engine.setMuted(false);

    if (mockCtx) {
      const ambienceTarget = engine.ambienceBus || engine.ambienceGain;
      const sfxTarget = engine.aircraftBus || engine.sfxBus || engine.sfxGain;
      rotorReachesAmbienceBus = canReach(engine.rotorBus, ambienceTarget, 4);
      rotorReachesSfxOrAircraftBus = canReach(engine.rotorBus, sfxTarget, 4);
      if (rotorReachesAmbienceBus) {
        defects.push('SND-001:runtime_graph_rotorBus_connected_into_ambienceBus');
      }

      const compressors = mockCtx.nodes.filter((n) => n.kind === 'DynamicsCompressorNode');
      hasBrickwallLimiterBeforeDestination = compressors.some(
        (c) => c.ratio.value >= 12 && c.threshold.value >= -6 && canReach(c, mockCtx.destination, 3)
      );
      if (!hasBrickwallLimiterBeforeDestination) {
        defects.push('SND-008:missing_master_brickwall_limiter_before_destination');
      }

      // Test SND-003: pause engine and fire UI draft cue
      engine.setPaused(true);
      const nodesBeforePausedCue = mockCtx.nodes.length;
      if (typeof engine.playUi === 'function') engine.playUi('endlessDraft');
      else engine.play('endlessDraft');
      pausedUiCueGeneratedNodes = mockCtx.nodes.length - nodesBeforePausedCue;
      if (pausedUiCueGeneratedNodes === 0) {
        defects.push('SND-003:runtime_paused_endlessDraft_cue_produced_zero_audio_nodes');
      }

      // Test SND-007: near-field (<2m) spatial cue creating 3D PannerNode instead of bypassing to StereoPanner/direct
      engine.setPaused(false);
      mockCtx.currentTime += 2.0;
      const pannersBefore = mockCtx.nodes.filter((n) => n.kind === 'PannerNode').length;
      engine.setListener?.({ x: 0, y: 18, z: 0, angle: 0 });
      engine.play('explosion', { distance: 0.5, angle: 0.4, pan: 0.25, power: 1 });
      const pannersAfter = mockCtx.nodes.filter((n) => n.kind === 'PannerNode').length;
      nearFieldUses3dPannerUnder2m = pannersAfter > pannersBefore;
      if (nearFieldUses3dPannerUnder2m) {
        defects.push('SND-007:near_field_sub_2m_cue_routes_through_3d_PannerNode_without_bypass');
      }
    }

    engine.dispose?.();
  } finally {
    if (prevAC === undefined) delete globalThis.AudioContext;
    else globalThis.AudioContext = prevAC;
    if (prevFetch === undefined) delete globalThis.fetch;
    else globalThis.fetch = prevFetch;
  }

  return {
    pass: defects.length === 0,
    eventCoverage: {
      totalEmittedEvents: allEvents.length,
      wiredToAudioCount: wiredToAudio.length,
      visualOnlyCount: visualOnlyInMain.length,
      unhandledCount: unhandledInMain.length,
      wiredToAudio,
      visualOnlyInMain,
      unhandledInMain,
      unreachableSampleCues,
    },
    runtimeGraphChecks: {
      preUnlockContextNull,
      rotorReachesAmbienceBus,
      rotorReachesSfxOrAircraftBus,
      hasBrickwallLimiterBeforeDestination,
      pausedUiCueGeneratedNodes,
      nearFieldUses3dPannerUnder2m,
    },
    defects,
  };
}
