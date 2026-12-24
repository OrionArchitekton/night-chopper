export const JOYSTICK_DEAD_ZONE = 0.12;
export const GP_DEAD_ZONE = 0.15;
export const GP_TRIGGER_THRESHOLD = 0.35;

export const DEFAULT_KEY_BINDINGS = Object.freeze({
  climb: ['KeyR'],
  descend: ['KeyF'],
  rocket: ['KeyE'],
  shield: ['KeyQ'],
  flare: ['KeyX'],
  suppress: ['KeyV'],
  wingmateCmd: ['KeyG'],
  wingmateDoctrine: ['KeyB'],
  visor: ['KeyN'],
  camera: ['KeyC'],
  sound: ['KeyM'],
  pause: ['Escape', 'KeyP'],
  fire: ['Space'],
  boost: ['ShiftLeft', 'ShiftRight'],
});

export const DEFAULT_GAMEPAD_BINDINGS = Object.freeze({
  fire: [7, 0],
  rocket: [6, 2],
  climb: [5, 12],
  descend: [4, 13],
  shield: [1],
  flare: [3],
  suppress: [11],
  boost: [10],
  wingmateCmd: [15],
  wingmateDoctrine: [8, 14],
  visor: [],
  camera: [],
  pause: [9],
});

const actionNames = [
  'fire',
  'rocket',
  'boost',
  'shield',
  'climb',
  'descend',
  'flare',
  'suppress',
  'wingmateCmd',
];
const emptyQueue = () => ({
  fire: false,
  rocket: false,
  shield: false,
  flare: false,
  suppress: false,
  wingmateCmd: false,
  wingmateDoctrine: false,
});
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

export function applyRadialDeadZone(rawX, rawZ, deadZone = GP_DEAD_ZONE) {
  const x = Number(rawX) || 0;
  const z = Number(rawZ) || 0;
  const dz = clamp(Number.isFinite(deadZone) ? deadZone : GP_DEAD_ZONE, 0, 0.9);
  const length = Math.hypot(x, z);
  if (length <= dz || length === 0) return { x: 0, z: 0, magnitude: 0 };
  const clamped = Math.min(1, length);
  const t = (clamped - dz) / (1 - dz);
  const strength = t * t * (3 - 2 * t);
  const scale = strength / length;
  return { x: x * scale, z: z * scale, magnitude: strength };
}

export function consumeEdgeControls(controls) {
  if (!controls || typeof controls !== 'object') return controls;
  controls.rocket = false;
  controls.shield = false;
  controls.flare = false;
  controls.suppress = false;
  controls.wingmateCmd = false;
  controls.wingmateDoctrine = false;
  controls.radioChoice = null;
  controls.wheelTrimDelta = 0;
  return controls;
}

function normalizeBindingList(list, fallback) {
  if (Array.isArray(list)) return [...list];
  if (list !== undefined && list !== null) return [list];
  return [...fallback];
}

function mergeBindings(defaults, overrides) {
  const out = {};
  const src = overrides && typeof overrides === 'object' ? overrides : {};
  for (const key of Object.keys(defaults)) {
    out[key] = normalizeBindingList(src[key], defaults[key]);
  }
  return out;
}
const acquireCapture = (element, id) => {
  if (id == null) return;
  try {
    element?.setPointerCapture?.(id);
  } catch {
    /* Synthetic or rapidly cancelled pointers may lack an active hardware capture slot. */
  }
};
const releaseCapture = (element, id) => {
  if (id == null) return;
  try {
    if (element?.hasPointerCapture?.(id)) element.releasePointerCapture(id);
  } catch {
    /* A cancelled pointer may already have lost capture. */
  }
};

/** Pointer ownership prevents stuck or stolen controls across device changes. */
export class FlightInput {
  constructor(
    canvas,
    {
      onPause,
      onSound,
      onCamera,
      onVisor,
      onDoctrine,
      onInteraction,
      onModeChange,
      keyBindings,
      gamepadBindings,
      gamepadDeadZone = GP_DEAD_ZONE,
    } = {}
  ) {
    const win = globalThis.window;
    const doc = globalThis.document;
    const width = Number.isFinite(globalThis.innerWidth) ? globalThis.innerWidth : 1280;
    const height = Number.isFinite(globalThis.innerHeight) ? globalThis.innerHeight : 720;

    this.canvas = canvas;
    this.keys = new Set();
    // Keys that went down since the second seat was last sampled.
    this.newKeys = new Set();
    this.queued = emptyQueue();
    this.mouseQueued = emptyQueue();
    this.mouse = { x: width * 0.65, y: height * 0.45, active: false, fire: false, rocket: false };
    this.touch = {
      x: 0,
      z: 0,
      fire: false,
      rocket: false,
      shield: false,
      boost: false,
      climb: false,
      descend: false,
      flare: false,
      suppress: false,
      wingmateCmd: false,
    };
    this.enabled = false;
    this._coopActive = false;
    this._coopPadSlots = null;
    this.disposed = false;
    this.coarse = false;
    this.onInteraction = onInteraction;
    this.onModeChange = onModeChange;
    this._onPause = onPause;
    this._onSound = onSound;
    this._onCamera = onCamera;
    this._onVisor = onVisor;
    this._onDoctrine = onDoctrine;
    this._gpPrevButtons = new Set();
    this._activeGamepadIndex = -1;
    this._gpSelectHoldSec = 0;
    this._gpSelectVisorFired = false;
    this._gpSelectChordUsed = false;
    this.gamepadActive = false;
    this.gamepadDeadZone = clamp(Number.isFinite(gamepadDeadZone) ? gamepadDeadZone : GP_DEAD_ZONE, 0.02, 0.5);
    this.keyBindings = mergeBindings(DEFAULT_KEY_BINDINGS, keyBindings);
    this.gamepadBindings = mergeBindings(DEFAULT_GAMEPAD_BINDINGS, gamepadBindings);
    this._cleanups = [];
    this.wheelTrimDelta = 0;
    this.wheelTrimOffset = 0;
    this._wheelPulseTimer = 0;

    this.stickId = null;
    this.mousePointerId = null;
    this.actionPointers = new Map(actionNames.map(key => [key, new Set()]));
    this.actionButtons = new Map();
    this.queuedRadioChoice = null;
    this.touchQueued = new Map(
      ['fire', 'rocket', 'shield', 'flare', 'suppress', 'wingmateCmd'].map(key => [key, new Set()])
    );
    this.modeInitialized = false;
    this.modeNotificationPending = false;

    const listen = (target, type, handler, options) => {
      if (!target?.addEventListener) return;
      target.addEventListener(type, handler, options);
      this._cleanups.push(() => target.removeEventListener?.(type, handler, options));
    };

    const blocked = new Set([
      'KeyW',
      'KeyA',
      'KeyS',
      'KeyD',
      'ArrowUp',
      'ArrowDown',
      'ArrowLeft',
      'ArrowRight',
      'Space',
      'ShiftLeft',
      'ShiftRight',
      'KeyQ',
      'KeyE',
      'KeyR',
      'KeyF',
      'KeyX',
      'KeyV',
      'KeyG',
      'KeyN',
      'KeyB',
      'Digit1',
      'Digit2',
      'Enter',
      'Slash',
      'Period',
      'Comma',
      'Quote',
      'BracketLeft',
      'BracketRight',
      'Semicolon',
      'Backslash',
      'PageUp',
      'PageDown',
      'Numpad0',
      'Numpad1',
      'Numpad2',
      'Numpad3',
      'Numpad5',
      'Numpad8',
      'NumpadEnter',
      'NumpadAdd',
    ]);

    const matchesKey = (action, code) => this.keyBindings[action]?.includes(code);

    listen(win, 'keydown', e => {
      const tag = e.target?.tagName;
      if (['INPUT', 'SELECT', 'TEXTAREA'].includes(tag)) return;
      const isControl = tag === 'BUTTON' || tag === 'A' || e.target?.getAttribute?.('role') === 'button';
      if (isControl && (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space')) return;
      this.setTouch(false);
      if (matchesKey('pause', e.code)) {
        if (!e.repeat) onPause?.();
        e.preventDefault?.();
        return;
      }
      if (matchesKey('sound', e.code) && !e.repeat) onSound?.();
      if (matchesKey('camera', e.code) && !e.repeat) onCamera?.();
      if (!this.enabled) return;
      if (blocked.has(e.code) || Object.values(this.keyBindings).some(list => list.includes(e.code))) e.preventDefault?.();
      if (!e.repeat) {
        if (matchesKey('rocket', e.code)) this.queued.rocket = true;
        if (matchesKey('shield', e.code)) this.queued.shield = true;
        if (matchesKey('flare', e.code)) this.queued.flare = true;
        if (matchesKey('suppress', e.code)) this.queued.suppress = true;
        if (matchesKey('wingmateCmd', e.code)) this.queued.wingmateCmd = true;
        if (matchesKey('visor', e.code)) onVisor?.();
        if (matchesKey('wingmateDoctrine', e.code)) {
          this.queued.wingmateDoctrine = true;
          onDoctrine?.();
        }
        if (matchesKey('fire', e.code)) this.queued.fire = true;
        if (e.code === 'Digit1') this.queuedRadioChoice = 0;
        if (e.code === 'Digit2') this.queuedRadioChoice = 1;
        this.keys.add(e.code);
        this.newKeys.add(e.code);
      }
    });
    listen(win, 'keyup', e => this.keys.delete(e.code));
    listen(win, 'blur', () => this.reset());
    listen(win, 'gamepaddisconnected', e => {
      if (e?.gamepad?.index === undefined || e.gamepad.index === this._activeGamepadIndex) {
        this._gpPrevButtons.clear();
        this._activeGamepadIndex = -1;
        this._gpSelectHoldSec = 0;
        this._gpSelectVisorFired = false;
        this._gpSelectChordUsed = false;
        this.gamepadActive = false;
      }
    });
    listen(win, 'pointerdown', e => {
      if (e.pointerType) this.setTouch(e.pointerType === 'touch');
    });
    listen(win, 'pointermove', e => {
      if (e.pointerType === 'mouse' || e.pointerType === 'pen') this.setTouch(false);
    });

    const mouseButtons = e => {
      const fire = this.enabled && !!(e.buttons & 1);
      const rocket = this.enabled && !!(e.buttons & 2);
      // Additional mouse buttons may arrive as pointermove, without pointerdown.
      if (fire && !this.mouse.fire) this.mouseQueued.fire = true;
      if (rocket && !this.mouse.rocket) this.mouseQueued.rocket = true;
      this.mouse.fire = fire;
      this.mouse.rocket = rocket;
      if (!e.buttons) this.mousePointerId = null;
    };
    const mousePress = e => {
      if (!this.enabled || e.sourceCapabilities?.firesTouchEvents) return;
      this.setTouch(false);
      this.mouse.x = e.clientX;
      this.mouse.y = e.clientY;
      this.mouse.active = true;
      mouseButtons(e);
      if (e.button === 0) this.mouseQueued.fire = true;
      if (e.button === 2) this.mouseQueued.rocket = true;
    };

    listen(canvas, 'pointermove', e => {
      if (e.pointerType === 'touch') return;
      this.setTouch(false);
      this.mouse.x = e.clientX;
      this.mouse.y = e.clientY;
      this.mouse.active = true;
      if (this.enabled) mouseButtons(e);
    });
    listen(canvas, 'pointerdown', e => {
      if (!this.enabled) return;
      onInteraction?.();
      e.preventDefault?.();
      if (e.pointerType === 'touch') {
        this.setTouch(true);
        return;
      }
      this.mousePointerId = e.pointerId;
      acquireCapture(canvas, e.pointerId);
      mousePress(e);
    });
    listen(win, 'pointerup', e => {
      if (e.pointerType !== 'touch') mouseButtons(e);
    });
    listen(canvas, 'mousedown', mousePress);
    listen(win, 'mouseup', e => {
      if (!e.sourceCapabilities?.firesTouchEvents) mouseButtons(e);
    });

    const cancelMouse = e => {
      if (e.pointerType === 'touch' || e.pointerId !== this.mousePointerId) return;
      this.mousePointerId = null;
      this.mouse.fire = this.mouse.rocket = false;
      this.mouseQueued = emptyQueue();
      releaseCapture(canvas, e.pointerId);
    };
    listen(canvas, 'pointercancel', cancelMouse);
    listen(canvas, 'lostpointercapture', cancelMouse);
    listen(canvas, 'contextmenu', e => e.preventDefault?.());

    // Mouse-wheel altitude trim: passive:false allows clean preventDefault() while playing.
    listen(
      canvas,
      'wheel',
      e => {
        if (!this.enabled || this.disposed) return;
        e.preventDefault?.();
        const rawDelta = Number(e.deltaY);
        if (!Number.isFinite(rawDelta) || rawDelta === 0) return;
        const modeScale = e.deltaMode === 1 ? 36 : e.deltaMode === 2 ? 240 : 1;
        const step = clamp((-rawDelta * modeScale) / 100, -1, 1);
        this.setTouch(false);
        this.onInteraction?.();
        this.wheelTrimDelta = clamp(this.wheelTrimDelta + step, -1, 1);
        this.wheelTrimOffset = clamp(this.wheelTrimOffset + step, -1, 1);
        this._wheelPulseTimer = Math.max(this._wheelPulseTimer, 0.22);
      },
      { passive: false }
    );

    const coarseMedia = typeof globalThis.matchMedia === 'function' ? globalThis.matchMedia('(pointer:coarse)') : null;
    this.setTouch(Boolean(coarseMedia?.matches));

    const stick = doc?.querySelector?.('#touch-stick') ?? null;
    const knob = stick?.firstElementChild ?? null;
    this.stick = stick;
    this.knob = knob;
    if (stick) {
      const move = e => {
        const r = stick.getBoundingClientRect();
        const radius = Math.max(1, r.width * 0.36);
        let x = (e.clientX - r.left - r.width / 2) / radius;
        let z = (e.clientY - r.top - (r.height ?? r.width) / 2) / radius;
        const length = Math.hypot(x, z);
        const t = Math.max(0, (Math.min(1, length) - JOYSTICK_DEAD_ZONE) / (1 - JOYSTICK_DEAD_ZONE));
        const strength = t * t * (3 - 2 * t);
        const scale = length ? strength / length : 0;
        x *= scale;
        z *= scale;
        this.touch.x = x;
        this.touch.z = z;
        if (knob?.style) knob.style.transform = `translate(${x * radius}px,${z * radius}px)`;
      };
      listen(stick, 'pointerdown', e => {
        if (!this.enabled) return;
        e.preventDefault?.();
        if (this.stickId !== null) return;
        onInteraction?.();
        this.setTouch(true);
        this.stickId = e.pointerId;
        acquireCapture(stick, e.pointerId);
        move(e);
      });
      listen(stick, 'pointermove', e => {
        if (this.enabled && e.pointerId === this.stickId) {
          this.setTouch(true);
          move(e);
        }
      });
      const stop = e => {
        if (e.pointerId !== this.stickId) return;
        this.stickId = null;
        this.touch.x = this.touch.z = 0;
        if (knob?.style) knob.style.transform = '';
        releaseCapture(stick, e.pointerId);
      };
      for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) listen(stick, event, stop);
    }

    for (const key of actionNames) {
      const b = doc?.querySelector?.(`#touch-${key}`) ?? null;
      if (!b) continue;
      const pointers = this.actionPointers.get(key);
      this.actionButtons.set(key, b);
      listen(b, 'pointerdown', e => {
        if (!this.enabled) return;
        e.preventDefault?.();
        onInteraction?.();
        this.setTouch(true);
        pointers.add(e.pointerId);
        this.touch[key] = true;
        this.touchQueued.get(key)?.add(e.pointerId);
        acquireCapture(b, e.pointerId);
      });
      const release = e => {
        if (!pointers.delete(e.pointerId)) return;
        // Normal taps survive until sampled. A cancellation removes only its
        // own pending tap, never another finger or a keyboard/mouse command.
        if (e.type !== 'pointerup') this.touchQueued.get(key)?.delete(e.pointerId);
        this.touch[key] = pointers.size > 0;
        releaseCapture(b, e.pointerId);
      };
      for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) listen(b, event, release);
    }
  }

  setTouch(value) {
    value = !!value;
    if (this.modeInitialized && this.coarse === value) return;
    this.modeInitialized = true;
    this.coarse = value;
    globalThis.document?.body?.classList?.toggle('touch', value);
    if (this.modeNotificationPending) return;
    this.modeNotificationPending = true;
    // Never notify the owner before its constructor assignment has finished.
    queueMicrotask(() => {
      this.modeNotificationPending = false;
      if (!this.disposed) this.onModeChange?.(this.coarse);
    });
  }

  reset() {
    const captures = [
      [this.canvas, this.mousePointerId],
      [this.stick, this.stickId],
    ];
    for (const [key, pointers] of this.actionPointers) {
      for (const id of pointers) captures.push([this.actionButtons.get(key), id]);
      pointers.clear();
    }
    this.queued = emptyQueue();
    this.mouseQueued = emptyQueue();
    this.queuedRadioChoice = null;
    for (const pointers of this.touchQueued.values()) pointers.clear();
    this.stickId = this.mousePointerId = null;
    this.keys.clear();
    this.newKeys.clear();
    this.mouse.fire = this.mouse.rocket = false;
    this._gpPrevButtons.clear();
    this._gpSelectHoldSec = 0;
    this._gpSelectVisorFired = false;
    this._gpSelectChordUsed = false;
    this.gamepadActive = false;
    this.wheelTrimDelta = 0;
    this.wheelTrimOffset = 0;
    this._wheelPulseTimer = 0;
    Object.assign(this.touch, {
      x: 0,
      z: 0,
      fire: false,
      rocket: false,
      shield: false,
      boost: false,
      climb: false,
      descend: false,
      flare: false,
      suppress: false,
      wingmateCmd: false,
    });
    if (this.knob?.style) this.knob.style.transform = '';
    // Invalidate owners before release: lostpointercapture may fire immediately.
    for (const [element, id] of captures) releaseCapture(element, id);
  }

  setEnabled(value) {
    if (this.disposed) {
      this.enabled = false;
      return;
    }
    this.enabled = value;
    if (!value) this.reset();
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.enabled = false;
    this.reset();
    for (const cleanup of this._cleanups) cleanup();
    this._cleanups.length = 0;
    this.actionButtons.clear();
    this.actionPointers.clear();
    this.touchQueued.clear();
  }

  get coopActive() {
    return this._coopActive;
  }

  set coopActive(value) {
    const next = Boolean(value);
    if (next === this._coopActive) return;
    const preserveP1Pad = next && (this.gamepadActive || this.mode === 'gamepad') && this._activeGamepadIndex >= 0
      ? this._activeGamepadIndex
      : null;
    this._coopActive = next;
    this._coopPadSlots = null;
    if (next) this.resolveCoopGamepadSlots(globalThis.navigator?.getGamepads?.(), preserveP1Pad);
  }

  getActiveP1KeySet() {
    const out = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD']);
    const b = this.keyBindings || {};
    for (const [action, list] of Object.entries(b)) {
      if (!Array.isArray(list)) continue;
      for (const code of list) {
        if (this._coopActive && action === 'boost' && code === 'ShiftRight' && list.includes('ShiftLeft')) continue;
        out.add(code);
      }
    }
    return out;
  }

  resolveCoopGamepadSlots(pads = globalThis.navigator?.getGamepads?.(), preserveP1Id = null) {
    const connected = [];
    if (pads) {
      for (let idx = 0; idx < pads.length; idx++) {
        const pad = pads[idx];
        if (pad?.connected) connected.push({ pad, id: pad.index ?? idx });
      }
    }
    if (!this._coopActive) {
      return {
        p1Pad: connected[0]?.pad || null,
        p2Pad: connected[1]?.pad || null,
        connected: connected.map(c => c.pad),
      };
    }
    if (!this._coopPadSlots) {
      if (connected.length >= 2) {
        if (preserveP1Id != null && connected.some(c => c.id === preserveP1Id)) {
          const other = connected.find(c => c.id !== preserveP1Id);
          this._coopPadSlots = { p1Id: preserveP1Id, p2Id: other ? other.id : null };
        } else {
          this._coopPadSlots = { p1Id: connected[0].id, p2Id: connected[1].id };
        }
      } else if (connected.length === 1) {
        const keepOnP1 = preserveP1Id != null && connected[0].id === preserveP1Id;
        this._coopPadSlots = keepOnP1
          ? { p1Id: connected[0].id, p2Id: null }
          : { p1Id: null, p2Id: connected[0].id };
      }
    } else {
      if (this._coopPadSlots.p1Id == null) {
        const extra = connected.find(c => c.id !== this._coopPadSlots.p2Id);
        if (extra) this._coopPadSlots.p1Id = extra.id;
      }
      if (this._coopPadSlots.p2Id == null) {
        const extra = connected.find(c => c.id !== this._coopPadSlots.p1Id);
        if (extra) this._coopPadSlots.p2Id = extra.id;
      }
    }
    const byId = id => (id == null ? null : (connected.find(c => c.id === id)?.pad || null));
    return {
      p1Pad: byId(this._coopPadSlots?.p1Id),
      p2Pad: byId(this._coopPadSlots?.p2Id),
      connected: connected.map(c => c.pad),
    };
  }

  rumble(strong = 0.35, weak = 0.25, durationMs = 120, padTarget = 'all') {
    try {
      const pads = globalThis.navigator?.getGamepads?.();
      if (!pads) return false;
      const slots = this.resolveCoopGamepadSlots(pads);
      if (!slots.connected.length) return false;
      let targets;
      if (padTarget === 1) {
        targets = slots.p1Pad ? [slots.p1Pad] : [];
      } else if (padTarget === 2) {
        targets = slots.p2Pad ? [slots.p2Pad] : [];
      } else {
        targets = slots.connected;
      }
      let fired = false;
      for (const pad of targets) {
        if (!pad?.vibrationActuator || typeof pad.vibrationActuator.playEffect !== 'function') continue;
        pad.vibrationActuator
          .playEffect('dual-rumble', {
            startDelay: 0,
            duration: Math.max(20, Math.round(durationMs)),
            weakMagnitude: Math.max(0, Math.min(1, weak)),
            strongMagnitude: Math.max(0, Math.min(1, strong)),
          })
          .catch?.(() => {});
        fired = true;
      }
      return fired;
    } catch {
      /* Gamepad haptics optional. */
    }
    return false;
  }

  setKeyBindings(overrides) {
    this.keyBindings = mergeBindings(DEFAULT_KEY_BINDINGS, overrides);
  }

  setGamepadBindings(overrides) {
    this.gamepadBindings = mergeBindings(DEFAULT_GAMEPAD_BINDINGS, overrides);
  }

  _pollGamepad(dt = 1 / 60) {
    const out = {
      moveX: 0,
      moveZ: 0,
      aimX: 0,
      aimZ: 0,
      aimActive: false,
      firing: false,
      rocket: false,
      rocketHold: false,
      shield: false,
      flare: false,
      suppress: false,
      boost: false,
      climb: false,
      descend: false,
      wingmateCmd: false,
      wingmateDoctrine: false,
    };
    const pads = globalThis.navigator?.getGamepads?.();
    if (!pads) {
      this._gpPrevButtons.clear();
      this._activeGamepadIndex = -1;
      this._gpSelectHoldSec = 0;
      this._gpSelectVisorFired = false;
      this._gpSelectChordUsed = false;
      this.gamepadActive = false;
      return out;
    }
    const deadZone = this.gamepadDeadZone;
    const isPadButtonPressed = (pad, i) =>
      Boolean(pad?.buttons?.[i]?.pressed || (pad?.buttons?.[i]?.value ?? 0) > GP_TRIGGER_THRESHOLD);
    const hasPadActivity = pad => {
      if (!pad?.connected) return false;
      if (Math.hypot(Number(pad.axes?.[0]) || 0, Number(pad.axes?.[1]) || 0) > deadZone) return true;
      if (Math.hypot(Number(pad.axes?.[2]) || 0, Number(pad.axes?.[3]) || 0) > deadZone) return true;
      const len = pad.buttons?.length ?? 0;
      for (let i = 0; i < len; i++) if (isPadButtonPressed(pad, i)) return true;
      return false;
    };

    let activePad = null;
    let chosenIndex = -1;
    if (this._coopActive) {
      const slots = this.resolveCoopGamepadSlots(pads);
      if (slots.p1Pad) {
        activePad = slots.p1Pad;
        chosenIndex = activePad.index ?? 0;
      }
    } else {
      for (let idx = 0; idx < pads.length; idx++) {
        const pad = pads[idx];
        if (hasPadActivity(pad)) {
          activePad = pad;
          chosenIndex = pad.index ?? idx;
          break;
        }
      }
      if (!activePad && this._activeGamepadIndex >= 0) {
        for (let idx = 0; idx < pads.length; idx++) {
          const pad = pads[idx];
          if (pad?.connected && (pad.index ?? idx) === this._activeGamepadIndex) {
            activePad = pad;
            chosenIndex = this._activeGamepadIndex;
            break;
          }
        }
      }
      if (!activePad) {
        for (let idx = 0; idx < pads.length; idx++) {
          const pad = pads[idx];
          if (pad?.connected) {
            activePad = pad;
            chosenIndex = pad.index ?? idx;
            break;
          }
        }
      }
    }
    if (!activePad) {
      this._gpPrevButtons.clear();
      this._activeGamepadIndex = -1;
      this._gpSelectHoldSec = 0;
      this._gpSelectVisorFired = false;
      this._gpSelectChordUsed = false;
      this.gamepadActive = false;
      return out;
    }
    if (chosenIndex !== this._activeGamepadIndex) {
      this._gpPrevButtons.clear();
      this._activeGamepadIndex = chosenIndex;
      this._gpSelectHoldSec = 0;
      this._gpSelectVisorFired = false;
      this._gpSelectChordUsed = false;
    }

    const leftStick = applyRadialDeadZone(activePad.axes?.[0], activePad.axes?.[1], deadZone);
    out.moveX = leftStick.x;
    out.moveZ = leftStick.z;
    const rightStick = applyRadialDeadZone(activePad.axes?.[2], activePad.axes?.[3], deadZone);
    if (rightStick.magnitude > 0) {
      out.aimX = rightStick.x;
      out.aimZ = rightStick.z;
      out.aimActive = true;
    }

    const pressed = i => isPadButtonPressed(activePad, i);
    const edge = i => pressed(i) && !this._gpPrevButtons.has(i);
    const anyPressed = list => list.some(pressed);
    const anyEdge = list => list.some(edge);
    const b = this.gamepadBindings;
    const stepDt = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.5) : 1 / 60;

    // Select/View held modifier + Y (3) chord cycles camera cleanly without spending a flare
    const selectHeldPrior = b.wingmateDoctrine.some(i => pressed(i) && this._gpPrevButtons.has(i));
    const cameraChord = selectHeldPrior && b.flare.some(edge);

    const fireEdge = anyEdge(b.fire);
    out.firing = anyPressed(b.fire) || fireEdge;
    out.rocket = anyEdge(b.rocket);
    out.rocketHold = anyPressed(b.rocket);
    out.shield = anyEdge(b.shield);
    out.flare = cameraChord ? false : anyEdge(b.flare);
    out.suppress = anyEdge(b.suppress);
    out.wingmateCmd = anyEdge(b.wingmateCmd);
    out.boost = anyPressed(b.boost);
    out.climb = anyPressed(b.climb);
    out.descend = anyPressed(b.descend);

    if (cameraChord) {
      this._gpSelectChordUsed = true;
      this._onCamera?.();
    }

    if (anyEdge(b.wingmateDoctrine)) {
      this._gpSelectHoldSec = 0;
      this._gpSelectVisorFired = false;
      this._gpSelectChordUsed = false;
      out.wingmateDoctrine = true;
      this._onDoctrine?.();
    }
    if (anyPressed(b.wingmateDoctrine)) {
      this._gpSelectHoldSec += stepDt;
      if (this._gpSelectHoldSec >= 0.4 && !this._gpSelectVisorFired && !this._gpSelectChordUsed) {
        this._gpSelectVisorFired = true;
        this._onVisor?.();
      }
    } else {
      this._gpSelectHoldSec = 0;
      this._gpSelectVisorFired = false;
      this._gpSelectChordUsed = false;
    }

    if (anyEdge(b.visor)) this._onVisor?.();
    if (anyEdge(b.camera)) this._onCamera?.();
    if (anyEdge(b.pause)) this._onPause?.();

    const len = activePad.buttons?.length ?? 0;
    let anyButtonNow = false;
    let anyRisingEdge = false;
    for (let i = 0; i < len; i++) {
      if (pressed(i)) {
        anyButtonNow = true;
        if (!this._gpPrevButtons.has(i)) anyRisingEdge = true;
      }
    }
    this._gpPrevButtons.clear();
    for (let i = 0; i < len; i++) if (pressed(i)) this._gpPrevButtons.add(i);

    const activeNow = leftStick.magnitude > 0 || rightStick.magnitude > 0 || anyButtonNow;
    if (activeNow) {
      const wasActive = this.gamepadActive;
      this.gamepadActive = true;
      this.setTouch(false);
      if (!wasActive || anyRisingEdge) this.onInteraction?.();
    } else {
      this.gamepadActive = false;
    }
    return out;
  }

  sample(aim, dt = 1 / 60) {
    if (!this.enabled || this.disposed) return {};
    const k = this.keys;
    const hasBoundKey = action => this.keyBindings[action]?.some(code => {
      if (this._coopActive && action === 'boost' && code === 'ShiftRight' && this.keyBindings[action].includes('ShiftLeft')) {
        return false;
      }
      return k.has(code);
    });
    const q = this.queued;
    const stepDt = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.5) : 1 / 60;
    const gp = this._pollGamepad(stepDt);
    for (const key of Object.keys(q)) {
      q[key] = q[key] || this.mouseQueued[key] || Boolean(this.touchQueued.get(key)?.size);
    }
    const radioChoice = this.queuedRadioChoice;
    this.queued = emptyQueue();
    this.mouseQueued = emptyQueue();
    this.queuedRadioChoice = null;
    for (const pointers of this.touchQueued.values()) pointers.clear();

    const wheelTrimDelta = this.wheelTrimDelta;
    const wheelTrimOffset = this.wheelTrimOffset;
    const manualVertical =
      Number(hasBoundKey('climb') || this.touch.climb || gp.climb) -
      Number(hasBoundKey('descend') || this.touch.descend || gp.descend);
    if (manualVertical !== 0) {
      this.wheelTrimOffset = 0;
      this._wheelPulseTimer = 0;
    }
    const wheelImpulse =
      manualVertical === 0 && (this._wheelPulseTimer > 0 || Math.abs(wheelTrimOffset) > 1e-4)
        ? clamp(wheelTrimOffset, -1, 1)
        : 0;
    const vertical = clamp(manualVertical + wheelImpulse, -1, 1);

    this.wheelTrimDelta = 0;
    const trimDt = Math.min(stepDt, 0.25);
    this._wheelPulseTimer = Math.max(0, this._wheelPulseTimer - trimDt);
    this.wheelTrimOffset *= Math.exp(-7.5 * trimDt);
    if (Math.abs(this.wheelTrimOffset) < 0.015) this.wheelTrimOffset = 0;

    const allowArrows = !this.coopActive;
    return {
      moveX: clamp(
        (k.has('KeyD') || (allowArrows && k.has('ArrowRight')) ? 1 : 0) -
          (k.has('KeyA') || (allowArrows && k.has('ArrowLeft')) ? 1 : 0) +
          this.touch.x +
          gp.moveX,
        -1,
        1
      ),
      moveZ: clamp(
        (k.has('KeyS') || (allowArrows && k.has('ArrowDown')) ? 1 : 0) -
          (k.has('KeyW') || (allowArrows && k.has('ArrowUp')) ? 1 : 0) +
          this.touch.z +
          gp.moveZ,
        -1,
        1
      ),
      vertical,
      altitude: vertical,
      wheelTrimDelta,
      wheelTrimOffset,
      firing: q.fire || this.mouse.fire || hasBoundKey('fire') || this.touch.fire || gp.firing,
      rocket: q.rocket || this.mouse.rocket || hasBoundKey('rocket') || this.touch.rocket || gp.rocket,
      rocketHold: Boolean(this.mouse.rocket || hasBoundKey('rocket') || this.touch.rocket || gp.rocketHold),
      rocketPress: q.rocket,
      shield: q.shield || hasBoundKey('shield') || this.touch.shield || gp.shield,
      flare: q.flare || hasBoundKey('flare') || this.touch.flare || gp.flare,
      suppress: q.suppress || hasBoundKey('suppress') || this.touch.suppress || gp.suppress,
      wingmateCmd: q.wingmateCmd || hasBoundKey('wingmateCmd') || this.touch.wingmateCmd || gp.wingmateCmd,
      wingmateDoctrine: q.wingmateDoctrine || gp.wingmateDoctrine,
      radioChoice,
      boost: hasBoundKey('boost') || this.touch.boost || gp.boost,
      aimX: this.mouse.active && !this.coarse ? aim?.x : undefined,
      aimId: this.mouse.active && !this.coarse ? aim?.id : undefined,
      aimY: this.mouse.active && !this.coarse ? aim?.y : undefined,
      aimZ: this.mouse.active && !this.coarse ? aim?.z : undefined,
      aimActive: this.mouse.active && !this.coarse,
      autoAim: hasBoundKey('fire') || this.coarse || gp.aimActive,
      gpAimX: gp.aimX,
      gpAimZ: gp.aimZ,
      gpAimActive: gp.aimActive,
      fromInputController: true,
    };
  }

  readInput(aim, dt = 1 / 60) {
    return this.sample(aim, dt);
  }
}
