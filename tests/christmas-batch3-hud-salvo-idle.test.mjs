import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { FlightGame } from '../src/game.js';
import { FlightInput } from '../src/input.js';
import {
  attachCoopToGame,
  sampleCoopInputs,
  mergeCoopFrameControls,
  stepCoopTick,
  computeCoopMvpAwards,
} from '../src/coop.js';

const REPO_ROOT = path.resolve(import.meta.dirname, '..');
const DT = 1 / 60;

function launchCoop({ mode = 'dual', pilot = 'niko', autoFire = false, stage = 0 } = {}) {
  const g = new FlightGame({
    pilot,
    aircraft: 'helicopter',
    difficulty: 'rookie',
    stage,
    missionOverhaul: true,
    urgentRescues: true,
    hotExtraction: true,
  });
  g.start();
  attachCoopToGame(g, { mode, autoFire });
  g.player.invulnerable = 0;
  g.player.shield = 0;
  if (g.player2) {
    g.player2.invulnerable = 0;
    g.player2.shield = 0;
  }
  return g;
}

test('Batch 3A: Pilot/Gunner keeps shared hull strictly truthful and single-hull in HUD', () => {
  const g = launchCoop({ mode: 'gunner' });
  const pct = (p) => Math.ceil((100 * p.hp) / p.maxHp);

  g.damage(50, null, g.player);
  assert.equal(pct(g.player2), pct(g.player), 'Gunner hull must match aircraft hull immediately on damage');
  assert.equal(g.player2.hp, g.player.hp);
  assert.equal(g.player2.maxHp, g.player.maxHp);

  stepCoopTick(g, DT, {});
  assert.equal(pct(g.player2), pct(g.player), 'Gunner hull must stay synced after stepCoopTick');

  // Verify HUD hides duplicate P2 hull bar in gunner mode and exposes turret readout
  const html = fs.readFileSync(path.join(REPO_ROOT, 'index.html'), 'utf8');
  const hudCss = fs.readFileSync(path.join(REPO_ROOT, 'src', 'flight-hud.css'), 'utf8');
  assert.match(html, /id="p2-turret"/, 'HUD must include a turret indicator element for Gunner mode');
  assert.match(hudCss, /data-mode="gunner"/, 'HUD CSS must style gunner mode to hide duplicate P2 hull');
});

test('Batch 3B: Seat names, paint, devices, Auto-Fire label, touch notice, and >=12px P2 legibility', async () => {
  // 1. Kyrie-first seat assignments propagate to player2, awards, assist recovery, and Twin Salvo text
  const g = launchCoop({ mode: 'dual', pilot: 'kyrie' });
  assert.equal(g.coop.p1Pilot, 'kyrie');
  assert.equal(g.coop.p2Pilot, 'niko');
  assert.equal(g.player2.pilot, 'niko');
  assert.equal(g.player2.callsign, 'SUNBIRD');

  const events = [];
  const origEmit = g.emit.bind(g);
  g.emit = (type, data) => {
    events.push({ type, ...data });
    return origEmit(type, data);
  };

  Object.assign(g.player, { x: 0, z: 0, y: 18 });
  Object.assign(g.player2, { x: 6, z: 0, y: 18 });
  Object.assign(g.coopLink, { active: true, syncCharge: 1 });
  g.tick(DT, mergeCoopFrameControls({ rocket: true, rocketHold: true, fromInputController: true }, { p2: { hasLiveInput: true } }, true));
  const salvoEvt = events.find((e) => e.type === 'salvoFire' && e.twin);
  assert.ok(salvoEvt, 'Expected twin salvoFire event');
  assert.match(salvoEvt.text, /BLUEJAY.*SUNBIRD/i, `Twin salvo callout should lead with P1 BLUEJAY then P2 SUNBIRD, got: ${salvoEvt.text}`);

  const awards = computeCoopMvpAwards(g);
  assert.equal(awards[0].name, 'Kyrie');
  assert.equal(awards[0].callsign, 'BLUEJAY');
  assert.equal(awards[0].color, '#7cd9e9', 'P1 award color must match Kyrie color when Kyrie is P1');
  assert.equal(awards[1].name, 'Niko');
  assert.equal(awards[1].callsign, 'SUNBIRD');
  assert.equal(awards[1].color, '#ff8856', 'P2 award color must match Niko color when Niko is P2');

  // 2. Lazy coop-ui renders dynamic seat state: names, paint, devices, P2 full controls, Auto-Fire toggle, touch notice
  const coopUi = await import('../src/coop-ui.js');
  assert.equal(typeof coopUi.buildCoopSeatPanelHtml, 'function', 'coop-ui must export buildCoopSeatPanelHtml');
  assert.equal(typeof coopUi.resolveCoopDeviceSummary, 'function', 'coop-ui must export resolveCoopDeviceSummary');

  const kyrieFirstHtml = coopUi.buildCoopSeatPanelHtml({
    coopMode: 'dual',
    p1Pilot: 'kyrie',
    p2Pilot: 'niko',
    p1Livery: 'emerald',
    p2Livery: 'crimson',
    coopAutoFire: true,
    touch: false,
    devices: { p1: 'WASD + Mouse', p2: 'Arrows + Keys' },
  });
  assert.match(kyrieFirstHtml, /P1.*KYRIE.*BLUEJAY/i);
  assert.match(kyrieFirstHtml, /P2.*NIKO.*SUNBIRD/i);
  assert.match(kyrieFirstHtml, /Alpine/i, 'Must display P1 paint finish name');
  assert.match(kyrieFirstHtml, /Firehawk/i, 'Must display P2 paint finish name');
  assert.match(kyrieFirstHtml, /Auto-Fire ON/i);
  // Full P2 keys must be present (climb/descend/boost/flare/shield/rocket/fire)
  for (const code of ['BracketRight', 'BracketLeft', 'Semicolon', 'Quote', 'Comma', 'Period', 'Enter']) {
    assert.ok(kyrieFirstHtml.includes(`data-test-key="${code}"`), `Seat panel must show P2 key ${code}`);
  }

  const autoFireOffHtml = coopUi.buildCoopSeatPanelHtml({
    coopMode: 'dual',
    p1Pilot: 'niko',
    p2Pilot: 'kyrie',
    coopAutoFire: false,
    touch: false,
    devices: { p1: 'Gamepad 1', p2: 'Gamepad 2' },
  });
  assert.match(autoFireOffHtml, /Auto-Fire OFF/i, 'Auto-Fire label must update truthfully when disabled');
  assert.match(autoFireOffHtml, /Gamepad 1/i);
  assert.match(autoFireOffHtml, /Gamepad 2/i);

  const touchHtml = coopUi.buildCoopSeatPanelHtml({
    coopMode: 'dual',
    p1Pilot: 'niko',
    p2Pilot: 'kyrie',
    coopAutoFire: true,
    touch: true,
    devices: { p1: 'Touch', p2: 'Needs keyboard or controller' },
  });
  assert.match(touchHtml, /keyboard or Bluetooth controller/i, 'Touch mode must explain second-device requirement');

  // Device detection reflects 0, 1, and 2 connected gamepads cleanly
  const mockInput = (p1Pad, p2Pad) => ({
    resolveCoopGamepadSlots: () => ({ p1Pad, p2Pad, connected: [p1Pad, p2Pad].filter(Boolean) }),
  });
  const dev0 = coopUi.resolveCoopDeviceSummary(mockInput(null, null), false);
  assert.equal(dev0.p1, 'WASD + Mouse');
  assert.equal(dev0.p2, 'Arrows + Keys');
  const dev1 = coopUi.resolveCoopDeviceSummary(mockInput(null, { index: 0, connected: true }), false);
  assert.equal(dev1.p1, 'WASD + Mouse');
  assert.equal(dev1.p2, 'Gamepad 1');
  const dev2 = coopUi.resolveCoopDeviceSummary(mockInput({ index: 0, connected: true }, { index: 1, connected: true }), false);
  assert.equal(dev2.p1, 'Gamepad 1');
  assert.equal(dev2.p2, 'Gamepad 2');

  // 3. CSS legibility check: P2 actionable HUD font sizes >= 12px
  const hudCss = fs.readFileSync(path.join(REPO_ROOT, 'src', 'flight-hud.css'), 'utf8');
  const extractPx = (selectorRegex) => {
    const m = hudCss.match(selectorRegex);
    assert.ok(m, `Expected CSS rule matching ${selectorRegex}`);
    const px = m[0].match(/font(?:-size)?:\s*[^;]*?(\d+(?:\.\d+)?)px/);
    assert.ok(px, `Expected px size in ${m[0]}`);
    return Number(px[1]);
  };
  assert.ok(extractPx(/#hud\s+\.p2-status\s*\{[^}]+\}/) >= 12, '#hud .p2-status must be >= 12px');
  assert.ok(extractPx(/#hud\s+\.p2-hud-panel\s+\.field-label\s*\{[^}]+\}/) >= 12, '#hud .p2-hud-panel .field-label must be >= 12px');
  assert.ok(extractPx(/#hud\s+\.p2-rockets\s*\{[^}]+\}/) >= 12, '#hud .p2-rockets must be >= 12px');
  assert.ok(extractPx(/#hud\s+#p2-pointer\s*>\s*small\s*\{[^}]+\}/) >= 12, '#hud #p2-pointer > small must be >= 12px');
});

test('Batch 3C: Twin Salvo consumes exactly once from either seat across tap, hold, release, and simultaneous triggers', () => {
  const runScenario = (patternFn, { p1AmmoStart = 6, p2AmmoStart = 6 } = {}) => {
    const g = launchCoop({ mode: 'dual', autoFire: false });
    Object.assign(g.player, { x: 0, z: 0, y: 18, vx: 0, vy: 0, vz: 0, rockets: p1AmmoStart, rocketCd: 0 });
    Object.assign(g.player2, { x: 7, z: 0, y: 18, vx: 0, vy: 0, vz: 0, rockets: p2AmmoStart, rocketCd: 0 });
    Object.assign(g.coopLink, { active: true, syncCharge: 1 });
    const fired = [];
    const shoot = g.shoot.bind(g);
    g.shoot = (actor, angle, opts) => {
      if (opts.rocket) fired.push({ kind: opts.twinSalvoToken ? 'twin' : 'regular', shooter: opts.shooter || 'p1' });
      return shoot(actor, angle, opts);
    };
    patternFn(g);
    return {
      fired: fired.map((f) => f.kind),
      p1Ammo: g.player.rockets,
      p2Ammo: g.player2.rockets,
      twinSalvos: g.coopStats.twinSalvos,
      syncCharge: g.coopLink.syncCharge,
    };
  };

  // 1. One tap from P1 vs one tap from P2 -> exact same 4 twin rockets, 0 ammo spent
  const p1Tap = runScenario((g) => {
    for (const held of [true, false, false]) {
      g.tick(DT, mergeCoopFrameControls({ rocket: held, rocketHold: held, fromInputController: true }, { p2: { hasLiveInput: true } }, true));
    }
  });
  const p2Tap = runScenario((g) => {
    for (const held of [true, false, false]) {
      g.tick(DT, mergeCoopFrameControls({ rocket: false, rocketHold: false, fromInputController: true }, { p2: { rocket: held, hasLiveInput: true } }, true));
    }
  });
  assert.deepEqual(p1Tap.fired, ['twin', 'twin', 'twin', 'twin']);
  assert.deepEqual(p2Tap.fired, ['twin', 'twin', 'twin', 'twin']);
  assert.equal(p1Tap.p1Ammo, 6);
  assert.equal(p1Tap.p2Ammo, 6);
  assert.deepEqual(p1Tap, p2Tap);

  // 2. Sustained hold from P1 (5 ticks held, then released) -> still ONLY 4 twin rockets, no release regular rocket!
  const p1Hold = runScenario((g) => {
    for (let i = 0; i < 5; i++) {
      g.tick(DT, mergeCoopFrameControls({ rocket: i === 0, rocketHold: true, fromInputController: true }, { p2: { hasLiveInput: true } }, true));
    }
    for (let i = 0; i < 3; i++) {
      g.tick(DT, mergeCoopFrameControls({ rocket: false, rocketHold: false, fromInputController: true }, { p2: { hasLiveInput: true } }, true));
    }
  });
  assert.deepEqual(p1Hold.fired, ['twin', 'twin', 'twin', 'twin']);
  assert.equal(p1Hold.p1Ammo, 6);
  assert.equal(p1Hold.twinSalvos, 1);

  // 3. Simultaneous P1 + P2 press -> ONLY 4 twin rockets, 0 ammo spent from either seat!
  const bothTap = runScenario((g) => {
    g.tick(DT, mergeCoopFrameControls({ rocket: true, rocketHold: true, fromInputController: true }, { p2: { rocket: true, hasLiveInput: true } }, true));
    g.tick(DT, mergeCoopFrameControls({ rocket: false, rocketHold: false, fromInputController: true }, { p2: { rocket: false, hasLiveInput: true } }, true));
  });
  assert.deepEqual(bothTap.fired, ['twin', 'twin', 'twin', 'twin']);
  assert.equal(bothTap.p1Ammo, 6);
  assert.equal(bothTap.p2Ammo, 6);
  assert.equal(bothTap.twinSalvos, 1);

  // 4. Works even when P1 has 0 regular rockets left
  const zeroAmmo = runScenario((g) => {
    g.tick(DT, mergeCoopFrameControls({ rocket: true, rocketHold: true, fromInputController: true }, { p2: { hasLiveInput: true } }, true));
    g.tick(DT, mergeCoopFrameControls({ rocket: false, rocketHold: false, fromInputController: true }, { p2: { hasLiveInput: true } }, true));
  }, { p1AmmoStart: 0, p2AmmoStart: 0 });
  assert.deepEqual(zeroAmmo.fired, ['twin', 'twin', 'twin', 'twin']);
  assert.equal(zeroAmmo.p1Ammo, 0);
  assert.equal(zeroAmmo.p2Ammo, 0);

  // 5. Ordinary solo rocket tap and hold-release still work untouched
  const solo = new FlightGame({ pilot: 'niko', aircraft: 'helicopter', difficulty: 'rookie', stage: 0 });
  solo.start();
  const soloFired = [];
  const soloShoot = solo.shoot.bind(solo);
  solo.shoot = (actor, angle, opts) => {
    if (opts.rocket) soloFired.push('regular');
    return soloShoot(actor, angle, opts);
  };
  solo.tick(DT, { rocket: true, rocketHold: true, fromInputController: true });
  solo.tick(DT, { rocket: false, rocketHold: false, fromInputController: true });
  assert.deepEqual(soloFired, ['regular']);
  assert.equal(solo.player.rockets, solo.maxRockets - 1);
});

test('Batch 3D: Idle escort timer uses active simulation time (~20s at 60/90/120/144 Hz, resets on input, suspends in pause)', () => {
  const inputStub = { keys: new Set(), resolveCoopGamepadSlots: () => ({}) };

  // Production-loop simulation at 60, 90, 120, and 144 Hz
  for (const hz of [60, 90, 120, 144]) {
    const g = launchCoop({ mode: 'dual', autoFire: false });
    g.player.invulnerable = 999;
    g.player2.invulnerable = 999;
    let acc = 0;
    let elapsed = 0;
    const frameDt = 1 / hz;
    while (!g.player2.aiEscort && elapsed < 35) {
      elapsed += frameDt;
      acc = Math.min(acc + frameDt, 0.12);
      let controls = {};
      if (acc >= DT) {
        const pair = sampleCoopInputs(inputStub, g.coop, frameDt);
        controls = mergeCoopFrameControls({ fromInputController: true }, pair, false);
      }
      while (acc >= DT && g.state === 'playing') {
        g.tick(DT, controls);
        acc -= DT;
      }
    }
    assert.equal(g.player2.aiEscort, true, `Expected aiEscort at ${hz}Hz`);
    assert.ok(
      Math.abs(elapsed - 20) < 0.12,
      `Expected ~20.0s idle onset at ${hz}Hz, got ${elapsed.toFixed(3)}s (p2IdleSec=${g.coop.p2IdleSec.toFixed(3)})`,
    );
  }

  // Resets immediately on deliberate P2 input and suspends during pause
  const g = launchCoop({ mode: 'dual', autoFire: false });
  g.player.invulnerable = 999;
  g.player2.invulnerable = 999;
  for (let i = 0; i < 900; i++) {
    // 15 seconds idle
    g.tick(DT, mergeCoopFrameControls({}, { p2: { hasLiveInput: false } }, false));
  }
  assert.ok(g.coop.p2IdleSec >= 14.9 && g.coop.p2IdleSec <= 15.1);
  assert.equal(g.player2.aiEscort, false);

  // Pause for 30 simulated seconds -> game.tick is a no-op while paused!
  g.pause();
  for (let i = 0; i < 1800; i++) {
    g.tick(DT, mergeCoopFrameControls({}, { p2: { hasLiveInput: false } }, false));
  }
  assert.ok(g.coop.p2IdleSec >= 14.9 && g.coop.p2IdleSec <= 15.1, `Idle timer must suspend in pause, got ${g.coop.p2IdleSec}`);
  assert.equal(g.player2.aiEscort, false);

  // Resume -> 5 more seconds triggers aiEscort
  g.resume();
  for (let i = 0; i < 305; i++) {
    g.tick(DT, mergeCoopFrameControls({}, { p2: { hasLiveInput: false } }, false));
  }
  assert.equal(g.player2.aiEscort, true);

  // Deliberate input resets idle timer and exits aiEscort immediately
  g.tick(DT, mergeCoopFrameControls({}, { p2: { moveX: 1, hasLiveInput: true } }, false));
  assert.equal(g.coop.p2IdleSec, 0);
  assert.equal(g.player2.aiEscort, false);
});
