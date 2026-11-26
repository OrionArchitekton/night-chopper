import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { FlightInput, GP_DEAD_ZONE, consumeEdgeControls } from '../src/input.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

class MockElement extends EventTarget {
  constructor() {
    super();
    this.style = {};
    this.firstElementChild = { style: {} };
    this.captures = new Set();
  }
  setPointerCapture(id) {
    this.captures.add(id);
  }
  hasPointerCapture(id) {
    return this.captures.has(id);
  }
  releasePointerCapture(id) {
    if (!this.captures.delete(id)) return;
    const e = new Event('lostpointercapture');
    Object.assign(e, { pointerId: id });
    this.dispatchEvent(e);
  }
  getBoundingClientRect() {
    return { left: 0, top: 0, width: 112, height: 112 };
  }
}

function createInputRig({ coarse = true, ...callbacks } = {}) {
  const win = new EventTarget();
  const canvas = new MockElement();
  const nodes = new Map();
  for (const name of [
    '#touch-stick',
    '#touch-fire',
    '#touch-rocket',
    '#touch-boost',
    '#touch-shield',
    '#touch-flare',
    '#touch-suppress',
    '#touch-wingmateCmd',
    '#touch-climb',
    '#touch-descend',
  ]) {
    nodes.set(name, new MockElement());
  }
  globalThis.window = win;
  globalThis.innerWidth = 390;
  globalThis.innerHeight = 844;
  globalThis.matchMedia = () => ({ matches: coarse });
  globalThis.document = {
    body: { classList: { toggle() {} } },
    querySelector: (sel) => nodes.get(sel) ?? null,
  };
  const input = new FlightInput(canvas, callbacks);
  input.setEnabled(true);
  const dispatch = (target, type, props = {}) => {
    const e = new Event(type, { cancelable: true });
    Object.assign(e, {
      pointerType: 'touch',
      button: 0,
      buttons: 0,
      pointerId: 1,
      clientX: 24,
      clientY: 24,
      ...props,
    });
    target.dispatchEvent(e);
    return e;
  };
  return { input, win, canvas, nodes, dispatch };
}

test('Slice 1: index.html, CSS, and main.js wire #touch-suppress Coolant control in 4-zone >=44px mobile layout', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const hudCss = fs.readFileSync(path.join(ROOT, 'src/flight-hud.css'), 'utf8');
  const mobileCss = fs.readFileSync(path.join(ROOT, 'src/mobile-polish.css'), 'utf8');
  const dialogCss = fs.readFileSync(path.join(ROOT, 'src/sortie-dialog.css'), 'utf8');
  const mainSrc = fs.readFileSync(path.join(ROOT, 'src/main.js'), 'utf8');

  assert.match(html, /id="touch-controls"[^>]*data-touch-zones="4"/);
  assert.match(
    html,
    /class="touch-zone touch-zone-tactical"[^>]*data-touch-zone="tactical"[\s\S]*?id="touch-suppress"[^>]*aria-label="[^"]*coolant[^"]*"/i,
    'expected #touch-suppress button inside data-touch-zone="tactical"'
  );

  // Ready/cooldown styling + 2x2 tactical layout + >=44px hit targets + dialog scroll headroom
  assert.match(mobileCss, /#touch-suppress\[data-ready=false\]/);
  assert.match(hudCss, /\.touch\s+\.touch-zone-tactical/);
  assert.match(dialogCss, /#overlay\s+\.sortie-scroll[\s\S]*?flex:\s*1\s+1\s+auto/);

  // main.js updates #touch-suppress readiness/cooldown and documents touch coolant in Flight School
  assert.match(mainSrc, /touch-suppress/);
  assert.match(mainSrc, /COOLANT/);

  // FlightInput delivers touch Coolant quick taps, multi-finger hold, and cancel hygiene
  const { input, nodes, dispatch } = createInputRig();
  const suppressBtn = nodes.get('#touch-suppress');
  dispatch(suppressBtn, 'pointerdown', { pointerId: 7 });
  dispatch(suppressBtn, 'pointerup', { pointerId: 7 });
  assert.equal(input.sample().suppress, true, 'quick touch tap on #touch-suppress must trigger suppress');
  assert.equal(input.sample().suppress, false, 'next frame clears unsustained tap');

  dispatch(suppressBtn, 'pointerdown', { pointerId: 8 });
  dispatch(suppressBtn, 'pointercancel', { pointerId: 8 });
  assert.equal(input.sample().suppress, false, 'cancelled touch on #touch-suppress must not fire');

  // Guard against Chromium NotFoundError on setPointerCapture (synthetic/assistive or OS-cancelled touch)
  suppressBtn.setPointerCapture = () => {
    throw new Error("Failed to execute 'setPointerCapture' on 'Element': No active pointer with the given id is found.");
  };
  dispatch(suppressBtn, 'pointerdown', { pointerId: 9 });
  dispatch(suppressBtn, 'pointerup', { pointerId: 9 });
  assert.equal(input.sample().suppress, true, 'touch Coolant still activates cleanly if setPointerCapture throws');
  input.dispose();
});

function makeGamepad({ axes = [0, 0, 0, 0], pressed = [], values = {}, index = 0, connected = true } = {}) {
  const buttons = Array.from({ length: 16 }, (_, i) => ({
    pressed: pressed.includes(i),
    value: values[i] ?? (pressed.includes(i) ? 1 : 0),
  }));
  return { index, connected, mapping: 'standard', axes, buttons };
}

test('Slice 2: Gamepad maps climb, descend, Coolant suppress, full W3C actions, radial deadzones, and disconnect cleanup', () => {
  const prevNav = globalThis.navigator;
  let pads = [];
  const calls = { pause: 0, camera: 0, visor: 0, doctrine: 0, interact: 0 };
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: { getGamepads: () => pads },
  });

  try {
    const { input, win } = createInputRig({
      coarse: true,
      onPause: () => calls.pause++,
      onCamera: () => calls.camera++,
      onVisor: () => calls.visor++,
      onDoctrine: () => calls.doctrine++,
      onInteraction: () => calls.interact++,
    });

    assert.equal(typeof GP_DEAD_ZONE, 'number');
    assert.ok(GP_DEAD_ZONE > 0 && GP_DEAD_ZONE < 0.3);

    // 1. Sub-deadzone stick jitter stays strictly zero; radial diagonals clamp cleanly to unit circle
    pads = [makeGamepad({ axes: [0.09, -0.08, 0.07, 0.06] })];
    let s = input.sample();
    assert.equal(s.moveX, 0);
    assert.equal(s.moveZ, 0);
    assert.equal(s.gpAimActive, false);

    pads = [makeGamepad({ axes: [1, 1, -1, 1] })];
    s = input.sample();
    assert.ok(Math.abs(Math.hypot(s.moveX, s.moveZ) - 1) < 1e-6, 'left stick diagonal normalized');
    assert.equal(s.gpAimActive, true);
    assert.ok(Math.abs(Math.hypot(s.gpAimX, s.gpAimZ) - 1) < 1e-6, 'right stick aim normalized');
    assert.equal(input.coarse, false, 'active gamepad exits touch mode');
    assert.ok(calls.interact >= 1, 'active gamepad triggers interaction unlock');

    // 2. D-pad Up (12) or RB (5) climbs (+1); D-pad Down (13) or LB (4) descends (-1); simultaneous cancels (0)
    for (const climbBtn of [12, 5]) {
      pads = [makeGamepad({ pressed: [climbBtn] })];
      s = input.sample();
      assert.equal(s.vertical, 1, `button ${climbBtn} climbs`);
      assert.equal(s.altitude, 1);
    }

    for (const descendBtn of [13, 4]) {
      pads = [makeGamepad({ pressed: [descendBtn] })];
      s = input.sample();
      assert.equal(s.vertical, -1, `button ${descendBtn} descends`);
      assert.equal(s.altitude, -1);
    }

    pads = [makeGamepad({ pressed: [12, 13] })];
    s = input.sample();
    assert.equal(s.vertical, 0);

    // 3. R3 (11) triggers Coolant suppress on rising edge; D-Pad Right (15) triggers wingmateCmd; D-Pad Left (14) triggers wingmateDoctrine
    pads = [makeGamepad({ pressed: [11, 15] })];
    s = input.sample();
    assert.equal(s.suppress, true, 'R3 (11) triggers Coolant suppress on press');
    assert.equal(s.wingmateCmd, true, 'D-Pad Right (15) triggers wingmateCmd on press');
    s = input.sample();
    assert.equal(s.suppress, false, 'holding R3 does not re-trigger suppress edge');
    assert.equal(s.wingmateCmd, false, 'holding D-Pad Right does not re-trigger wingmateCmd edge');

    pads = [makeGamepad({ pressed: [14] })];
    s = input.sample();
    assert.equal(s.wingmateDoctrine, true, 'D-Pad Left (14) triggers wingmateDoctrine edge');
    calls.doctrine = 0;

    // 4. Triggers/Face/System buttons per SYSTEM-CONTRACTS.md Section 5.2:
    // RT(7) fire, LT(6) rocket+rocketHold, B(1) shield, Y(3) flare, L3(10) boost, Select/View(8) doctrine, Start/Menu(9) pause
    pads = [makeGamepad({ pressed: [1, 3, 8, 9, 10], values: { 6: 0.75, 7: 0.8 } })];
    s = input.sample(undefined, 0.1);
    assert.equal(s.firing, true);
    assert.equal(s.rocket, true);
    assert.equal(s.rocketHold, true);
    assert.equal(s.shield, true);
    assert.equal(s.flare, true);
    assert.equal(s.boost, true);
    assert.equal(s.wingmateDoctrine, true);
    assert.equal(calls.pause, 1);
    assert.equal(calls.doctrine, 1);
    assert.equal(calls.visor, 0, 'short press on Select/View does not toggle visor yet');

    // Holding Select/View (8) past 400ms toggles NVG Visor once without re-firing doctrine
    s = input.sample(undefined, 0.2);
    s = input.sample(undefined, 0.25);
    assert.equal(s.firing, true);
    assert.equal(s.rocketHold, true);
    assert.equal(s.boost, true);
    assert.equal(s.rocket, false);
    assert.equal(s.shield, false);
    assert.equal(s.flare, false);
    assert.equal(s.wingmateDoctrine, false);
    assert.equal(calls.visor, 1, 'holding Select/View >400ms toggles NVG visor');

    // Chord Select/View (8) + Y (3) cycles camera without firing a flare
    pads = [makeGamepad({ pressed: [8] })];
    input.sample(undefined, 0.05);
    pads = [makeGamepad({ pressed: [8, 3] })];
    s = input.sample(undefined, 0.05);
    assert.equal(calls.camera, 1, 'Select/View + Y chord cycles camera');
    assert.equal(s.flare, false, 'camera chord suppresses accidental flare');

    // 5. Secondary pad selection when slot 0 is idle and slot 1 is active
    pads = [makeGamepad({ index: 0, pressed: [] }), makeGamepad({ index: 1, pressed: [11, 5] })];
    s = input.sample();
    assert.equal(s.suppress, true, 'active second controller slot is polled');
    assert.equal(s.vertical, 1);

    // 6. Disconnect clears edge state so reconnecting with held button does not stick
    pads = [];
    win.dispatchEvent(new Event('gamepaddisconnected'));
    s = input.sample();
    assert.equal(s.vertical, 0);
    assert.equal(s.firing, false);

    input.dispose();
  } finally {
    Object.defineProperty(globalThis, 'navigator', { configurable: true, value: prevNav });
  }
});

test('Slice 2: consumeEdgeControls clears one-shot triggers after tick 0 without dropping continuous holds', () => {
  const controls = {
    moveX: 0.6,
    moveZ: -0.4,
    vertical: 1,
    altitude: 1,
    firing: true,
    rocket: true,
    rocketHold: true,
    shield: true,
    flare: true,
    suppress: true,
    wingmateCmd: true,
    wingmateDoctrine: true,
    radioChoice: 1,
    wheelTrimDelta: 0.5,
    wheelTrimOffset: 0.45,
    boost: true,
  };
  consumeEdgeControls(controls);
  assert.equal(controls.rocket, false);
  assert.equal(controls.shield, false);
  assert.equal(controls.flare, false);
  assert.equal(controls.suppress, false);
  assert.equal(controls.wingmateCmd, false);
  assert.equal(controls.wingmateDoctrine, false);
  assert.equal(controls.radioChoice, null);
  assert.equal(controls.wheelTrimDelta, 0);
  // Continuous holds survive across sub-ticks
  assert.equal(controls.firing, true);
  assert.equal(controls.rocketHold, true);
  assert.equal(controls.boost, true);
  assert.equal(controls.vertical, 1);
  assert.equal(controls.wheelTrimOffset, 0.45);
});

