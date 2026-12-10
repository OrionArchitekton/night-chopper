/**
 * Lazy, offline-safe Opus sample bank for Night Chopper: Afterlight.
 *
 * Performs zero network activity at import or construction and zero fetches in
 * headless Node (when `window` is undefined). Audio files under `./audio/` are
 * fetched and decoded asynchronously only after `unlock(ctx)` is invoked with a
 * live running AudioContext during a browser user gesture.
 */

const clamp = (value, min = 0, max = 1) => Math.min(max, Math.max(min, Number.isFinite(value) ? value : min));

export const DEFAULT_MAX_ONE_SHOTS = 16;

export const CUE_PRIORITY = Object.freeze({
  sam_lock_alert: 2,
  boss_horn: 2,
  blackout_surge: 2,
  cabin_board: 1,
  offload_chime: 1,
  radio_squelch: 1,
  missile_launch: 1,
  water_splash: 1
});

export const ACOUSTIC_CUE_FILES = Object.freeze({
  rotor_main_loop: 'rotor_main_loop.ogg',
  rotor_turbine_loop: 'rotor_turbine_loop.ogg',
  prop_engine_loop: 'prop_engine_loop.ogg',
  rain_ambience_loop: 'rain_ambience_loop.ogg',
  amb_harbor_loop: 'amb_harbor_loop.ogg',
  amb_canal_loop: 'amb_canal_loop.ogg',
  amb_islands_loop: 'amb_islands_loop.ogg',
  amb_canyon_loop: 'amb_canyon_loop.ogg',
  amb_citadel_loop: 'amb_citadel_loop.ogg',
  cannon_shot: 'cannon_shot.ogg',
  missile_launch: 'missile_launch.ogg',
  explosion_sub: 'explosion_sub.ogg',
  water_splash: 'water_splash.ogg',
  winch_hoist: 'winch_hoist.ogg',
  cabin_board: 'cabin_board.ogg',
  offload_chime: 'offload_chime.ogg',
  radio_squelch: 'radio_squelch.ogg',
  sam_lock_alert: 'sam_lock_alert.ogg',
  blackout_surge: 'blackout_surge.ogg',
  boss_horn: 'boss_horn.ogg',
  mus_pad_coastal: 'mus_pad_coastal.ogg',
  mus_pad_glacial: 'mus_pad_glacial.ogg',
  mus_pad_inferno: 'mus_pad_inferno.ogg',
  mus_bass_analog: 'mus_bass_analog.ogg',
  mus_felt_piano: 'mus_felt_piano.ogg',
  mus_brass_swell: 'mus_brass_swell.ogg',
  mus_taiko_kit: 'mus_taiko_kit.ogg',
  mus_snare_brush: 'mus_snare_brush.ogg',
  score_hangar_loop: 'score_hangar_loop.ogg',
  score_mission_loop: 'score_mission_loop.ogg',
  score_boss_loop: 'score_boss_loop.ogg'
});

export const RADIO_VOICE_FILES = Object.freeze({
  rad_cabin_full: 'rad_cabin_full.ogg',
  rad_all_aboard: 'rad_all_aboard.ogg',
  rad_radar_dark: 'rad_radar_dark.ogg',
  rad_sam_spike: 'rad_sam_spike.ogg',
  rad_blackout: 'rad_blackout.ogg',
  rad_boss_inbound: 'rad_boss_inbound.ogg',
  rad_shield_down: 'rad_shield_down.ogg',
  rad_hot_exfil: 'rad_hot_exfil.ogg',
  rad_wingmate: 'rad_wingmate.ogg',
  rad_farp_ready: 'rad_farp_ready.ogg',
  rad_train_alert: 'rad_train_alert.ogg',
  rad_flood_surge: 'rad_flood_surge.ogg',
  rad_fireline: 'rad_fireline.ogg',
  rad_whiteout: 'rad_whiteout.ogg',
  rad_emp_warn: 'rad_emp_warn.ogg',
  rad_mission_win: 'rad_mission_win.ogg',
  rad_p2_joined: 'rad_p2_joined.ogg',
  rad_p2_down: 'rad_p2_down.ogg',
  rad_p2_revived: 'rad_p2_revived.ogg',
  rad_wingman_highfive: 'rad_wingman_highfive.ogg',
  rad_coop_save: 'rad_coop_save.ogg',
  rad_boss_finish: 'rad_boss_finish.ogg'
});

function decodeAudioBuffer(ctx, arrayBuffer) {
  return new Promise((resolve, reject) => {
    try {
      let settled = false;
      const onOk = (decoded) => {
        if (!settled) {
          settled = true;
          resolve(decoded);
        }
      };
      const onErr = (err) => {
        if (!settled) {
          settled = true;
          reject(err || new Error('decodeAudioData failed'));
        }
      };
      const maybePromise = ctx.decodeAudioData(arrayBuffer, onOk, onErr);
      if (maybePromise && typeof maybePromise.then === 'function') {
        maybePromise.then(onOk, onErr);
      }
    } catch (err) {
      reject(err);
    }
  });
}

export class AcousticSampleBank {
  constructor({ baseUrl = './audio', cues = ACOUSTIC_CUE_FILES, maxOneShots = DEFAULT_MAX_ONE_SHOTS } = {}) {
    this.baseUrl = String(baseUrl || './audio').replace(/\/+$/, '');
    this.cues = { ...cues };
    this.maxOneShots = clamp(Math.floor(Number.isFinite(maxOneShots) ? maxOneShots : DEFAULT_MAX_ONE_SHOTS), 4, 64);
    this.context = null;
    this.buffers = new Map();
    this.failed = new Set();
    this._loops = new Map();
    this._oneShots = new Set();
    this._voiceSeq = 0;
    this._unlockPromise = null;
    this._disposed = false;
    this.ready = false;
  }

  get loadedCount() {
    return this.buffers.size;
  }

  has(cueId) {
    return !this._disposed && this.buffers.has(cueId);
  }

  getBuffer(cueId) {
    return this._disposed ? null : (this.buffers.get(cueId) || null);
  }

  _canFetchInBrowser(ctx) {
    return (
      !this._disposed &&
      typeof window !== 'undefined' &&
      typeof fetch === 'function' &&
      Boolean(ctx) &&
      ctx.state === 'running' &&
      typeof ctx.decodeAudioData === 'function' &&
      typeof ctx.createBufferSource === 'function'
    );
  }

  async unlock(ctx) {
    if (this._disposed || !this._canFetchInBrowser(ctx)) {
      return false;
    }
    if (this._unlockPromise && this.context === ctx) {
      return this._unlockPromise;
    }
    this.context = ctx;
    const entries = Object.entries(this.cues);
    this._unlockPromise = (async () => {
      const results = await Promise.all(
        entries.map(async ([cueId, fileName]) => {
          if (this._disposed || ctx.state === 'closed') return false;
          if (this.buffers.has(cueId)) return true;
          const url = `${this.baseUrl}/${fileName}`;
          try {
            const response = await fetch(url);
            if (!response || !response.ok) {
              this.failed.add(cueId);
              return false;
            }
            const arrayBuffer = await response.arrayBuffer();
            if (this._disposed || ctx.state === 'closed') return false;
            const decoded = await decodeAudioBuffer(ctx, arrayBuffer);
            if (this._disposed || ctx.state === 'closed' || !decoded) return false;
            this.buffers.set(cueId, decoded);
            this.failed.delete(cueId);
            return true;
          } catch {
            this.failed.add(cueId);
            return false;
          }
        })
      );
      this.ready = !this._disposed && this.buffers.size > 0;
      return results.some(Boolean);
    })();
    return this._unlockPromise;
  }

  _stealOneShotIfNeeded(incomingPriority) {
    if (this._oneShots.size < this.maxOneShots) return true;
    let victim = null;
    for (const active of this._oneShots) {
      if (active.priority > incomingPriority) continue;
      if (
        !victim
        || active.priority < victim.priority
        || (active.priority === victim.priority && active.seq < victim.seq)
      ) {
        victim = active;
      }
    }
    if (!victim) return false;
    victim.stopped = true;
    this._oneShots.delete(victim);
    try { victim.source.stop(); } catch { /* Already stopped. */ }
    for (const node of victim.nodes) {
      try { node.disconnect(); } catch { /* Already disconnected. */ }
    }
    return true;
  }

  playOneShot(cueId, targetNode, opts = {}) {
    if (this._disposed || !targetNode) return null;
    const ctx = this.context;
    const buffer = this.buffers.get(cueId);
    if (!ctx || ctx.state !== 'running' || !buffer || typeof ctx.createBufferSource !== 'function') {
      return null;
    }
    const priority = Number.isFinite(opts.priority) ? opts.priority : (CUE_PRIORITY[cueId] ?? 0);
    if (!this._stealOneShotIfNeeded(priority)) {
      return null;
    }
    try {
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      const baseRate = Number.isFinite(opts.playbackRate)
        ? opts.playbackRate
        : (Number.isFinite(opts.rate) ? opts.rate : 1);
      const jitterAmt = clamp(opts.pitchJitter ?? opts.jitter ?? 0.03, 0, 0.25);
      const jitterOffset = jitterAmt > 0 ? (Math.random() * 2 - 1) * jitterAmt : 0;
      const rate = clamp(baseRate * (1 + jitterOffset), 0.45, 2.2);
      if (source.playbackRate && typeof source.playbackRate.value === 'number') {
        source.playbackRate.value = rate;
      }

      const gainNode = ctx.createGain();
      const volume = clamp(opts.volume ?? 0.45, 0, 1.5);
      const startTime = Number.isFinite(opts.time) ? opts.time : (ctx.currentTime || 0);
      const attack = clamp(opts.attack ?? 0.002, 0, 0.2);
      if (attack > 0.001 && typeof gainNode.gain.setValueAtTime === 'function' && typeof gainNode.gain.linearRampToValueAtTime === 'function') {
        gainNode.gain.setValueAtTime(0.0001, startTime);
        gainNode.gain.linearRampToValueAtTime(Math.max(0.0001, volume), startTime + attack);
      } else {
        gainNode.gain.value = volume;
      }

      const nodes = [source, gainNode];
      let head = source;
      if (Number.isFinite(opts.cutoff) && typeof ctx.createBiquadFilter === 'function') {
        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = clamp(opts.cutoff, 160, 20000);
        filter.Q.value = 0.6;
        head.connect(filter);
        head = filter;
        nodes.push(filter);
      }
      head.connect(gainNode);

      if (Number.isFinite(opts.pan) && Math.abs(opts.pan) > 0.005 && typeof ctx.createStereoPanner === 'function') {
        const panner = ctx.createStereoPanner();
        panner.pan.value = clamp(opts.pan, -1, 1);
        gainNode.connect(panner);
        panner.connect(targetNode);
        nodes.push(panner);
      } else {
        gainNode.connect(targetNode);
      }

      const voice = {
        cueId,
        priority,
        volume,
        seq: ++this._voiceSeq,
        source,
        gainNode,
        nodes,
        stopped: false
      };
      const cleanup = () => {
        if (voice.stopped) return;
        voice.stopped = true;
        this._oneShots.delete(voice);
        for (const node of voice.nodes) {
          try { node.disconnect(); } catch { /* Already disconnected. */ }
        }
      };
      this._oneShots.add(voice);
      source.onended = cleanup;
      const offset = Math.max(0, Number.isFinite(opts.offset) ? opts.offset : 0);
      if (Number.isFinite(opts.duration) && opts.duration > 0) {
        source.start(startTime, offset, opts.duration);
      } else {
        source.start(startTime, offset);
      }
      return voice;
    } catch {
      return null;
    }
  }

  startLoop(cueId, targetNode, opts = {}) {
    if (this._disposed || !targetNode) return null;
    const ctx = this.context;
    const buffer = this.buffers.get(cueId);
    if (!ctx || ctx.state !== 'running' || !buffer || typeof ctx.createBufferSource !== 'function') {
      return null;
    }
    const loopSlot = opts.slot || cueId;
    if (this._loops.has(loopSlot)) {
      return this._loops.get(loopSlot);
    }
    try {
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      const rate = clamp(opts.playbackRate ?? opts.rate ?? 1, 0.4, 2.4);
      if (source.playbackRate && typeof source.playbackRate.value === 'number') {
        source.playbackRate.value = rate;
      }

      const gainNode = ctx.createGain();
      const targetVol = clamp(opts.volume ?? 0, 0, 1.5);
      const now = ctx.currentTime || 0;
      const fadeIn = clamp(opts.fadeIn ?? 0.08, 0.005, 1.5);
      gainNode.gain.value = 0;
      if (typeof gainNode.gain.setTargetAtTime === 'function') {
        gainNode.gain.setTargetAtTime(targetVol, now, fadeIn);
      } else {
        gainNode.gain.value = targetVol;
      }

      const nodes = [source, gainNode];
      source.connect(gainNode);
      gainNode.connect(targetNode);

      const offset = Number.isFinite(opts.offset) ? Math.max(0, opts.offset) : 0;
      source.start(now, offset);

      const handle = {
        cueId,
        slot: loopSlot,
        source,
        gainNode,
        nodes,
        disposed: false,
        setVolume: (vol, tc = 0.08) => {
          if (handle.disposed || this._disposed || ctx.state === 'closed') return;
          const next = clamp(vol, 0, 1.5);
          const t = ctx.currentTime || 0;
          if (typeof gainNode.gain.cancelScheduledValues === 'function') {
            gainNode.gain.cancelScheduledValues(t);
          }
          if (typeof gainNode.gain.setTargetAtTime === 'function') {
            gainNode.gain.setTargetAtTime(next, t, Math.max(0.005, tc));
          } else {
            gainNode.gain.value = next;
          }
        },
        setRate: (nextRate, tc = 0.1) => {
          if (handle.disposed || this._disposed || ctx.state === 'closed') return;
          if (!source.playbackRate) return;
          const clampedRate = clamp(nextRate, 0.45, 2.2);
          const t = ctx.currentTime || 0;
          if (typeof source.playbackRate.setTargetAtTime === 'function') {
            source.playbackRate.setTargetAtTime(clampedRate, t, Math.max(0.01, tc));
          } else {
            source.playbackRate.value = clampedRate;
          }
        },
        stop: (fadeSec = 0.04) => {
          if (handle.disposed) return;
          handle.disposed = true;
          this._loops.delete(loopSlot);
          try {
            if (fadeSec > 0 && typeof gainNode.gain.setTargetAtTime === 'function' && ctx.state === 'running') {
              gainNode.gain.setTargetAtTime(0, ctx.currentTime || 0, fadeSec * 0.3);
            }
          } catch { /* Ignore teardown ramp errors. */ }
          try { source.stop(); } catch { /* Already stopped. */ }
          for (const node of nodes) {
            try { node.disconnect(); } catch { /* Already disconnected. */ }
          }
        }
      };
      this._loops.set(loopSlot, handle);
      return handle;
    } catch {
      return null;
    }
  }

  stopLoop(slotOrHandle, fadeSec = 0.04) {
    if (!slotOrHandle) return;
    if (typeof slotOrHandle === 'string') {
      const handle = this._loops.get(slotOrHandle);
      handle?.stop(fadeSec);
    } else if (typeof slotOrHandle.stop === 'function') {
      slotOrHandle.stop(fadeSec);
    }
  }

  stopAll() {
    for (const handle of [...this._loops.values()]) {
      handle.stop(0.01);
    }
    this._loops.clear();
    for (const voice of [...this._oneShots]) {
      if (voice.stopped) continue;
      voice.stopped = true;
      try { voice.source.stop(); } catch { /* Already ended. */ }
      for (const node of voice.nodes) {
        try { node.disconnect(); } catch { /* Already disconnected. */ }
      }
    }
    this._oneShots.clear();
  }

  dispose() {
    if (this._disposed) return;
    this._disposed = true;
    this.ready = false;
    this.stopAll();
    this.buffers.clear();
    this.failed.clear();
    this.context = null;
    this._unlockPromise = null;
  }
}
