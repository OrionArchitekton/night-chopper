import { MISSIONS, PILOTS } from './config.js';
import { getLiverySpec, signaturePaintHexForPilot } from './hangar-paint-shop.js';

const CAMPAIGN_RESCUES = MISSIONS.reduce((total, mission) => total + (mission.evacueeTotal ?? mission.sites.length), 0);

const COOP_UI_STYLE_ID = 'coop-ui-styles';
const COOP_UI_CSS = `
#menu .coop-seat-grid { display: grid; gap: 6px; }
#menu .coop-seat-card {
  display: grid; gap: 4px; padding: 6px 8px;
  border: 1px solid #3c6578; border-left: 3px solid var(--seat-color, #7ef4ff);
  border-radius: 5px; background: rgb(10 26 40 / 88%);
  transition: border-color .12s, box-shadow .12s, background .12s;
}
#menu .coop-seat-card[data-active="true"] {
  border-color: #68ffba; background: rgb(14 42 52 / 94%);
  box-shadow: 0 0 12px rgb(104 255 186 / 30%);
}
#menu .coop-seat-head {
  display: flex; flex-wrap: wrap; align-items: center; gap: 6px;
  font: 700 11px/1.2 var(--mono); color: #eef9ff;
}
#menu .coop-seat-badge {
  display: inline-flex; align-items: center; gap: 4px;
  color: var(--seat-color, #7ef4ff); letter-spacing: .4px;
}
#menu .coop-seat-paint {
  display: inline-flex; align-items: center; gap: 4px;
  padding: 1px 6px; border-radius: 99px; border: 1px solid rgb(255 255 255 / 18%);
  background: rgb(6 18 28 / 72%); font: 700 10px/1.2 var(--ui); color: #d9f2fa;
}
#menu .coop-seat-swatch {
  width: 8px; height: 8px; border-radius: 50%; display: inline-block;
  background: var(--paint-swatch, #f09235); border: 1px solid rgb(255 255 255 / 55%);
}
#menu .coop-seat-device {
  margin-left: auto; padding: 1px 6px; border-radius: 3px;
  background: #143246; border: 1px solid #487992;
  font: 700 10px/1.2 var(--mono); color: #b7eaff;
}
#menu .coop-seat-keys {
  display: flex; flex-wrap: wrap; align-items: center; gap: 3px;
  font: 700 10px/1.15 var(--mono); color: #9fc5d6;
}
#menu .coop-seat-keys kbd {
  min-width: 22px; padding: 2px 5px; text-align: center;
  border: 1px solid #486c80; border-radius: 3px;
  background: #132838; color: #e6f6ff; font: 700 10px/1.15 var(--mono);
  transition: background .08s, border-color .08s, transform .08s;
}
#menu .coop-seat-keys kbd[data-pressed="true"] {
  background: #59f0c4; border-color: #c2ffea; color: #082026; transform: scale(1.08);
}
#menu .coop-seat-controls {
  display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between;
  gap: 6px; margin-top: 2px; padding-top: 4px; border-top: 1px solid rgb(120 185 210 / 18%);
}
#menu .coop-swap-btn {
  padding: 4px 9px; border-radius: 4px; border: 1px solid #59a8c8;
  background: #14364a; color: #e4f8ff; font: 700 11px/1.2 var(--mono); cursor: pointer;
}
#menu .coop-swap-btn:hover, #menu .coop-swap-btn:focus-visible {
  background: #1d4d68; border-color: #8eeaff;
}
#menu .coop-touch-note {
  margin: 0; padding: 5px 7px; border-radius: 4px;
  border: 1px solid #e6a856; background: rgb(52 33 14 / 84%);
  color: #ffe2b3; font: 600 11px/1.3 var(--ui);
}
#menu .coop-autofire-toggle {
  display: inline-flex; align-items: center; gap: 6px;
  color: #d3f2fc; font: 600 11px/1.25 var(--ui); cursor: pointer;
}
#menu .coop-seat-prompt {
  margin: 0; font: 600 11px/1.25 var(--ui); color: #9ee8ff; letter-spacing: .15px;
}
.coop-harbor-banner {
  display: grid; gap: 6px; padding: 9px 11px; margin: 6px 0 8px;
  border: 1px solid #68d6ff88; border-radius: 7px;
  background: linear-gradient(135deg, rgb(12 36 52 / 90%), rgb(28 24 44 / 88%));
}
.coop-harbor-banner[data-reduced="true"] { background: rgb(14 34 48 / 92%); }
.coop-harbor-banner > span { font: 700 10px/1.2 var(--mono); color: #ffe294; letter-spacing: .8px; }
.coop-harbor-banner > strong { font: 700 15px/1.2 var(--display); color: #fff8ea; }
.coop-harbor-crafts { display: flex; flex-wrap: wrap; gap: 6px; }
.coop-harbor-craft {
  display: inline-flex; align-items: center; gap: 6px; padding: 4px 8px;
  border-radius: 5px; border: 1px solid rgb(255 255 255 / 22%);
  border-left: 3px solid var(--craft-swatch, #ff8856);
  background: rgb(8 20 32 / 80%); font: 700 11px/1.2 var(--mono); color: #e8f8ff;
}
.coop-harbor-craft i {
  width: 9px; height: 9px; border-radius: 50%; display: inline-block;
  background: var(--craft-swatch, #ff8856); border: 1px solid #fff;
}
#hud[data-coop="true"] .hull-panel { width: 164px; flex: 0 0 164px; border-left: 4px solid var(--p1-color, #ff8856); }
#hud[data-coop="true"] .hull-panel > .field-label::before { content: "▲ "; color: var(--p1-color, #ff8856); font-size: 11px; }
#hud .p2-hud-panel {
  width: 184px; flex: 0 0 184px; padding: 6px 9px;
  border: 1px solid #4ca6c4; border-left: 4px solid var(--p2-color, #6ee8ff); border-radius: 5px;
  background: rgb(8 24 38 / 90%); color: #dff8ff;
}
#hud .p2-hud-panel[hidden] { display: none; }
#hud .p2-hud-panel .field-label b { font-size: 12px; color: inherit; }
#hud .p2-hud-panel[data-linked="true"] { border-color: #79ffce; box-shadow: 0 0 12px #5ef6ff44; }
#hud .p2-hud-panel[data-downed="true"] { border-color: #ffcf6b; background: rgb(42 26 14 / 92%); }
#hud .p2-hull-row { display: flex; align-items: baseline; gap: 5px; margin: 2px 0; }
#hud .p2-hull-row strong { font: 700 20px/1 var(--display); color: #f5fcff; }
#hud .p2-hull-row small { font: 700 11px/1 var(--mono); color: #9ad8ea; }
#hud .seat-cargo { font: 700 12px/1.1 var(--mono); color: #a8ffe2; padding: 1px 5px; border: 1px solid #59d6ad88; border-radius: 3px; background: #10332b; white-space: nowrap; }
#hud .seat-cargo[hidden] { display: none; }
#hud .p2-turret { font: 700 12px/1.15 var(--mono); color: #a7f4ff; letter-spacing: .3px; }
#hud .p2-turret[hidden] { display: none; }
#hud #p2-hull-fill { background: var(--p2-color, #6ee8ff); }
@media (max-width: 760px), (max-height: 500px) {
  #hud[data-coop="true"] .hull-panel { width: auto; min-width: 0; max-width: 164px; flex: 1 1 0; padding: 4px 6px; }
  #hud .p2-hud-panel { width: auto; min-width: 0; max-width: 184px; flex: 1.3 1 0; padding: 4px 6px; }
  #hud .p2-hull-row { flex-wrap: wrap; gap: 2px 4px; }
}
@media (max-width: 560px) {
  body:not(.touch) #hud[data-coop="true"] .hud-bottom { flex-wrap: wrap; }
  body:not(.touch) #hud[data-coop="true"] .weapon-readouts { flex: 1 0 100%; }
}
@media (orientation: portrait) and (max-width: 760px) {
  .touch #hud[data-coop="true"] #rescue-progress { bottom: calc(270px + var(--safe-bottom)); }
}
@media (prefers-reduced-motion: reduce) {
  #menu .coop-seat-card, #menu .coop-seat-keys kbd { transition: none; transform: none; }
}
`;

export function ensureCoopUiStyles() {
  const doc = globalThis.document;
  if (!doc?.head || doc.getElementById(COOP_UI_STYLE_ID)) return;
  const style = doc.createElement('style');
  style.id = COOP_UI_STYLE_ID;
  style.textContent = COOP_UI_CSS;
  doc.head.appendChild(style);
}

export function resolveSeatPaint(pilotId = 'niko', liveryId = 'stock') {
  const spec = getLiverySpec(liveryId || 'stock');
  const swatch = spec.id === 'stock' ? signaturePaintHexForPilot(pilotId) : spec.swatch;
  return { id: spec.id, label: spec.label, swatch };
}

// In the hangar the controls still run in solo mode, where the first controller
// belongs to P1. Ask for the seats that the co-op flight itself will use.
function previewCoopGamepadSlots(input) {
  if (typeof input?.resolveCoopGamepadSlots !== 'function') return { p1Pad: null, p2Pad: null, connected: [] };
  if (input.coopActive !== false) return input.resolveCoopGamepadSlots();
  input.coopActive = true;
  try {
    return input.resolveCoopGamepadSlots();
  } finally {
    input.coopActive = false;
  }
}

export function resolveCoopDeviceSummary(input, touch = false) {
  const slots = previewCoopGamepadSlots(input);
  const p1HasPad = Boolean(slots?.p1Pad?.connected);
  const p2HasPad = Boolean(slots?.p2Pad?.connected);
  const p1PadNum = p1HasPad ? (Number.isInteger(slots.p1Pad.index) ? slots.p1Pad.index + 1 : 1) : 0;
  const p2PadNum = p2HasPad ? (Number.isInteger(slots.p2Pad.index) ? slots.p2Pad.index + 1 : (p1HasPad ? 2 : 1)) : 0;
  if (touch) {
    return {
      p1: p1HasPad ? `Gamepad ${p1PadNum}` : 'Touch',
      p2: p2HasPad ? `Gamepad ${p2PadNum}` : 'Needs keyboard or controller',
      p1HasPad,
      p2HasPad,
      connectedCount: slots?.connected?.length || 0,
    };
  }
  return {
    p1: p1HasPad ? `Gamepad ${p1PadNum}` : 'WASD + Mouse',
    p2: p2HasPad ? `Gamepad ${p2PadNum}` : 'Arrows + Keys',
    p1HasPad,
    p2HasPad,
    connectedCount: slots?.connected?.length || 0,
  };
}

export function formatAutoFireLabel(autoFire = true, coopMode = 'dual') {
  if (autoFire) {
    return coopMode === 'gunner'
      ? 'Auto-Fire ON (pilot & chin turret auto-engage nearby drones)'
      : 'Auto-Fire ON (both craft fire automatically at nearby drones)';
  }
  return 'Auto-Fire OFF (manual fire: P1 Space/Click · P2 Enter)';
}

const P1_KEY_PILLS = [
  ['KeyW', 'W'], ['KeyA', 'A'], ['KeyS', 'S'], ['KeyD', 'D'],
  ['KeyR', 'R↑'], ['KeyF', 'F↓'], ['Space', 'SPC'], ['KeyE', 'E'],
  ['KeyQ', 'Q'], ['KeyX', 'X'], ['ShiftLeft', 'SHF'],
];

const P2_DUAL_KEY_PILLS = [
  ['ArrowUp', '↑'], ['ArrowLeft', '←'], ['ArrowDown', '↓'], ['ArrowRight', '→'],
  ['BracketRight', ']↑'], ['BracketLeft', '[↓'], ['Enter', 'ENT'], ['Period', '.'],
  ['Comma', ','], ['Quote', '\''], ['Semicolon', ';'],
];

const P2_GUNNER_KEY_PILLS = [
  ['ArrowUp', '↑'], ['ArrowLeft', '←'], ['ArrowDown', '↓'], ['ArrowRight', '→'],
  ['Enter', 'ENT'], ['Period', '.'], ['Quote', '\''],
];

const P1_KEY_SET = new Set(P1_KEY_PILLS.map(([code]) => code));
const P2_KEY_SET = new Set([
  ...P2_DUAL_KEY_PILLS.map(([code]) => code),
  'Slash', 'ShiftRight', 'PageUp', 'PageDown', 'Backslash',
  'Numpad0', 'Numpad1', 'Numpad2', 'Numpad3', 'Numpad5', 'Numpad8', 'NumpadEnter', 'NumpadAdd',
]);

export function buildCoopSeatPanelHtml({
  coopMode = 'dual',
  p1Pilot = 'niko',
  p2Pilot = p1Pilot === 'niko' ? 'kyrie' : 'niko',
  p1Livery = 'stock',
  p2Livery = 'stock',
  coopAutoFire = true,
  touch = false,
  devices = { p1: 'WASD + Mouse', p2: 'Arrows + Keys' },
} = {}) {
  const p1 = PILOTS[p1Pilot] || PILOTS.niko;
  const p2 = PILOTS[p2Pilot] || PILOTS.kyrie;
  const p1Paint = resolveSeatPaint(p1Pilot, p1Livery);
  const p2Paint = resolveSeatPaint(p2Pilot, p2Livery);
  const isGunner = coopMode === 'gunner';
  const renderPills = (list) => list.map(([code, label]) => `<kbd data-test-key="${code}">${label}</kbd>`).join('');
  const p1Role = isGunner ? 'PILOT' : 'LEAD';
  const p2Role = isGunner ? 'GUNNER' : 'WINGMAN';
  const p2Pills = isGunner ? P2_GUNNER_KEY_PILLS : P2_DUAL_KEY_PILLS;
  const p2Hint = isGunner
    ? 'Arrows aim 360 turret · ENT fire · . rocket · \' flare'
    : 'Arrows fly · ]/[ alt · ENT fire · . rkt · , shield · \' flare · ; boost';
  const p1Hint = 'WASD fly · R/F alt · SPC fire · E rkt · Q shield · X flare · SHF boost';
  const touchNote = touch
    ? `<p class="coop-touch-note" role="note">Touch screen detected: touch controls Player 1 only. Connect a keyboard or Bluetooth controller for Player 2 before flying together.</p>`
    : '';

  return `<div class="coop-seat-grid">
    ${touchNote}
    <p class="coop-seat-prompt">Press any key or move your stick to light up your seat!</p>
    <div class="coop-seat-card" data-seat="1" style="--seat-color:${p1.color}">
      <div class="coop-seat-head">
        <span class="coop-seat-badge">▲ P1 ${p1.name.toUpperCase()} · ${p1.callsign} (${p1Role})</span>
        <span class="coop-seat-paint"><i class="coop-seat-swatch" style="--paint-swatch:${p1Paint.swatch}"></i>${p1Paint.label}</span>
        <span class="coop-seat-device">${devices.p1 || 'WASD + Mouse'}</span>
      </div>
      <div class="coop-seat-keys" title="${p1Hint}">${renderPills(P1_KEY_PILLS)}</div>
    </div>
    <div class="coop-seat-card" data-seat="2" style="--seat-color:${p2.color}">
      <div class="coop-seat-head">
        <span class="coop-seat-badge">◆ P2 ${p2.name.toUpperCase()} · ${p2.callsign} (${p2Role})</span>
        <span class="coop-seat-paint"><i class="coop-seat-swatch" style="--paint-swatch:${p2Paint.swatch}"></i>${isGunner ? 'Shared Craft' : p2Paint.label}</span>
        <span class="coop-seat-device">${devices.p2 || 'Arrows + Keys'}</span>
      </div>
      <div class="coop-seat-keys" title="${p2Hint}">${renderPills(p2Pills)}</div>
    </div>
    <div class="coop-seat-controls">
      <label class="coop-autofire-toggle"><input id="coop-autofire" type="checkbox" ${coopAutoFire ? 'checked' : ''} /><span id="coop-autofire-label">${formatAutoFireLabel(coopAutoFire, coopMode)}</span></label>
      <button id="coop-swap-seats" type="button" class="coop-swap-btn" title="Swap Player 1 and Player 2 pilots and paint">⇄ Swap seats</button>
    </div>
  </div>`;
}

export function syncCoopSeatPanel(host, state, { onToggleAutoFire, onSwapSeats } = {}) {
  if (!host) return;
  ensureCoopUiStyles();
  const devices = state.devices || resolveCoopDeviceSummary(state.input, state.touch);
  host.innerHTML = buildCoopSeatPanelHtml({ ...state, devices });
  const autoBox = host.querySelector('#coop-autofire');
  const autoLbl = host.querySelector('#coop-autofire-label');
  if (autoBox) {
    autoBox.addEventListener('change', (e) => {
      const checked = Boolean(e.target.checked);
      if (autoLbl) autoLbl.textContent = formatAutoFireLabel(checked, state.coopMode);
      onToggleAutoFire?.(checked);
    });
  }
  const swapBtn = host.querySelector('#coop-swap-seats');
  if (swapBtn) {
    swapBtn.addEventListener('click', () => onSwapSeats?.());
  }
}

export function highlightCoopSeatKey(host, code, pressed) {
  if (!host) return;
  const on = Boolean(pressed);
  const pill = host.querySelector(`kbd[data-test-key="${code}"]`);
  if (pill) pill.dataset.pressed = String(on);
  const seatNum = P1_KEY_SET.has(code) ? 1 : P2_KEY_SET.has(code) ? 2 : 0;
  if (seatNum) {
    const card = host.querySelector(`.coop-seat-card[data-seat="${seatNum}"]`);
    if (card) {
      const anyPressed = on || Boolean(card.querySelector('kbd[data-pressed="true"]'));
      card.dataset.active = String(anyPressed);
    }
  }
}

export function pollCoopSeatGamepads(host, input) {
  if (!host || !input || typeof input.resolveCoopGamepadSlots !== 'function') return;
  const slots = previewCoopGamepadSlots(input);
  const padActive = (pad) => {
    if (!pad?.connected) return false;
    const axes = pad.axes || [];
    if (Math.hypot(axes[0] || 0, axes[1] || 0) > 0.24 || Math.hypot(axes[2] || 0, axes[3] || 0) > 0.24) return true;
    return Boolean((pad.buttons || []).some((b) => b && (b.pressed || b.value > 0.35)));
  };
  for (const [seatNum, pad] of [[1, slots.p1Pad], [2, slots.p2Pad]]) {
    const card = host.querySelector(`.coop-seat-card[data-seat="${seatNum}"]`);
    if (!card) continue;
    const keyOn = Boolean(card.querySelector('kbd[data-pressed="true"]'));
    card.dataset.active = String(keyOn || padActive(pad));
  }
}

export function syncCoopHud(game, { $, setText, clamp }) {
  const p = game?.player;
  const p2Hud = $('p2-hud');
  const isDualCoop = Boolean(game?.coop?.enabled && game.coop.mode === 'dual' && game.player2);
  const p2CargoCount = isDualCoop ? Math.min(game.cargo || 0, Math.max(0, Math.floor(game.player2?.cargo || 0))) : 0;
  const p1CargoCount = Math.max(0, Math.floor(game?.cargo || 0) - p2CargoCount);
  const p1CargoEl = $('p1-cargo');
  if (p1CargoEl) {
    p1CargoEl.hidden = !isDualCoop || Boolean(game?.endless);
    if (!p1CargoEl.hidden && p1CargoEl.firstElementChild) p1CargoEl.firstElementChild.textContent = String(p1CargoCount);
  }
  if (!p2Hud) return;
  const hasCoop = Boolean(game?.coop?.enabled && game.player2);
  if (hasCoop) ensureCoopUiStyles();
  p2Hud.hidden = !hasCoop;
  if (!hasCoop) return;
  const p2 = game.player2;
  const isGunner = game.coop.mode === 'gunner';
  const srcHull = isGunner ? p : p2;
  const pct = Math.ceil(clamp((srcHull.hp || 0) / Math.max(1, srcHull.maxHp || 100), 0, 1) * 100);
  const p2Meta = PILOTS[p2.pilot || game.coop.p2Pilot] || PILOTS.kyrie;
  const p2Accent = p2Meta.color || '#6ee8ff';
  p2Hud.dataset.mode = game.coop.mode;
  p2Hud.dataset.linked = String(Boolean(game.coopLink?.active));
  p2Hud.dataset.downed = String(Boolean(p2.downed || p.downed));
  p2Hud.style?.setProperty?.('--p2-color', p2Accent);
  p2Hud.setAttribute?.('aria-label', `Player 2 ${p2Meta.name} (${p2Meta.callsign}) ${isGunner ? 'gunner' : 'wingman'} status`);
  setText('p2-callsign', `◆ ${p2.callsign || p2Meta.callsign}`);
  setText('p2-badge', isGunner ? 'GUNNER' : p2.aiEscort ? 'AI' : 'P2');
  setText('p2-health', String(pct));
  setText('p2-rockets', String(isGunner ? (p.rockets ?? 0) : (p2.rockets ?? 0)).padStart(2, '0'));
  const turretEl = $('p2-turret');
  if (turretEl) {
    turretEl.hidden = !isGunner;
    if (isGunner) {
      const deg = ((Math.round(((p2.gunnerAngle ?? p.angle ?? 0) * 180) / Math.PI) % 360) + 360) % 360;
      const compass = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(deg / 45) % 8];
      turretEl.textContent = `TURRET ${compass} ${deg}°`;
    }
  }
  const p2CargoEl = $('p2-cargo');
  if (p2CargoEl) {
    p2CargoEl.hidden = !isDualCoop || Boolean(game.endless);
    if (!p2CargoEl.hidden && p2CargoEl.firstElementChild) p2CargoEl.firstElementChild.textContent = String(p2CargoCount);
  }
  const fillEl = $('p2-hull-fill');
  if (fillEl) {
    fillEl.style.width = `${pct}%`;
    fillEl.style.background = p2.downed ? '#ffcf6b' : pct < 30 ? '#ff885f' : p2Accent;
  }
  const syncReady = Boolean(game.coopLink?.active && (game.coopLink.syncCharge || 0) >= 1);
  const p2Note = p2.downed
    ? `REVIVE ${Math.round((p2.reviveProgress || 0) * 100)}%`
    : p.downed
      ? `REVIVE ${PILOTS[game.pilot]?.callsign || 'SUNBIRD'} ${Math.round((p.reviveProgress || 0) * 100)}%`
      : isGunner
        ? (game.coop.autoFire ? 'AUTO-FIRE · ENT/.' : 'ARROWS AIM · ENT/.')
        : syncReady
          ? 'TWIN SALVO [E/.]'
          : game.coopLink?.active
            ? `LINK ${Math.round((game.coopLink.syncCharge || 0) * 100)}%`
            : p2.aiEscort
              ? 'AI ESCORT'
              : (game.coop.autoFire ? 'AUTO-FIRE · ↑↓←→' : 'ARROWS · ENT/.');
  setText('p2-status', p2Note);
}

export function buildCoopHarborCelebrationHtml({
  stage = 0,
  p1Pilot = 'niko',
  p2Pilot = p1Pilot === 'niko' ? 'kyrie' : 'niko',
  p1Livery = 'stock',
  p2Livery = 'stock',
  bossSalvoHit = false,
  reduceMotion = false,
} = {}) {
  ensureCoopUiStyles();
  const p1 = PILOTS[p1Pilot] || PILOTS.niko;
  const p2 = PILOTS[p2Pilot] || PILOTS.kyrie;
  const p1Paint = resolveSeatPaint(p1Pilot, p1Livery);
  const p2Paint = resolveSeatPaint(p2Pilot, p2Livery);
  const kicker = stage === 0 ? 'HARBOR LIGHTS TEAM VICTORY' : 'SQUADRON SORTIE COMPLETE';
  const headline = bossSalvoHit
    ? `${p1.name} & ${p2.name} landed a Twin Salvo strike and brought everyone home!`
    : `${p1.name} & ${p2.name} brought every survivor home safe!`;
  return `<section class="coop-harbor-banner" data-reduced="${Boolean(reduceMotion)}" aria-label="Squadron paint celebration">
    <span>${kicker}</span>
    <strong>${headline}</strong>
    <div class="coop-harbor-crafts">
      <span class="coop-harbor-craft" style="--craft-swatch:${p1Paint.swatch}"><i></i>▲ P1 ${p1.name.toUpperCase()} (${p1.callsign}) · ${p1Paint.label}</span>
      <span class="coop-harbor-craft" style="--craft-swatch:${p2Paint.swatch}"><i></i>◆ P2 ${p2.name.toUpperCase()} (${p2.callsign}) · ${p2Paint.label}</span>
    </div>
  </section>`;
}

export function buildFlightSchoolHtml({
  plane = false,
  coopMode = 'solo',
  p1Pilot = 'niko',
  p2Pilot = 'kyrie',
  coopAutoFire = true,
  touch = false,
} = {}) {
  const p1 = PILOTS[p1Pilot] || PILOTS.niko;
  const p2 = PILOTS[p2Pilot] || PILOTS.kyrie;
  const isCoop = coopMode === 'dual' || coopMode === 'gunner';
  const isGunner = coopMode === 'gunner';
  const keyboard = plane
    ? [
        ['A / D' + (isCoop ? '' : ' · ← / →'), 'Bank left or right'],
        ['W / S' + (isCoop ? '' : ' · ↑ / ↓'), 'Speed up or slow down'],
        ['MOUSE + CLICK', 'Fire in the forward arc'],
        ['SPACE', 'Assisted fire at a drone ahead'],
      ]
    : [
        [isCoop ? 'W A S D' : 'WASD / ARROWS', 'Fly in any direction'],
        ['RELEASE MOVEMENT', 'Match the rescue and lower the winch'],
        ['MOUSE + CLICK', 'Aim and hold to fire'],
        ['SPACE', 'Assisted fire at a nearby drone'],
      ];
  keyboard.push(
    ['R / F', 'Climb / descend. Release to level out.'],
    ['E / RIGHT CLICK', 'Launch a guided rocket'],
    ['SHIFT', 'Boost (tap near shots to Evade)'],
    ['Q', 'Shield for 3 seconds'],
    ['X', 'Countermeasure flares (decoy incoming fire)'],
    ['V', 'Coolant purge (cool heat bursts & boost winch)'],
    ['G', 'Command active wingmate strike or drop'],
    ['B', 'Cycle wingmate doctrine (Escort / Breaker / Pathfinder)'],
    ['N', 'Toggle Thermal / Night-Vision visor'],
    ['C', 'Cycle camera view'],
    ['ESC / P', 'Pause the flight'],
    ['M', 'Toggle sound']
  );

  const p2Rows = isGunner
    ? [
        ['↑ ↓ ← → / PAD 2', `${p2.name} (${p2.callsign}) aims the 360 chin turret`],
        ['ENTER / / / NUM0', 'Fire turret cannon' + (coopAutoFire ? ' (Auto-Fire ON)' : '')],
        ['. / R-SHIFT / NUM1', 'Fire shared rocket'],
        ['\' / NUM3', 'Deploy shared countermeasure flares'],
      ]
    : [
        ['↑ ↓ ← → / PAD 2', `${p2.name} (${p2.callsign}) flies in any direction`],
        ['] / [ (PGUP / PGDN)', 'P2 climb / descend'],
        ['ENTER / / / NUM0', 'P2 fire cannon' + (coopAutoFire ? ' (Auto-Fire ON)' : '')],
        ['. / R-SHIFT / NUM1', 'P2 rocket (or spend full Twin Salvo)'],
        [', / NUM2', 'P2 shield (or Wingman High-Five when close)'],
        ['\' / NUM3', 'P2 countermeasure flares'],
        ['; / \\ / NUM+', 'P2 boost'],
      ];

  const touchItems = plane
    ? [
        ['LEFT / RIGHT', 'Bank with the left stick'],
        ['STICK UP / DOWN', 'Change speed with the left stick'],
      ]
    : [
        ['LEFT STICK', 'Fly in any direction'],
        ['LET GO', 'Match a rescue and lower the winch'],
      ];
  touchItems.push(
    ['▲ UP / ▼ DOWN', 'Hold to climb or descend. Release to level out.'],
    ['HOLD FIRE', plane ? 'Assisted shots in front of your plane' : 'Assisted shots toward nearby drones'],
    ['TAP ROCKET', 'Launch a guided rocket'],
    ['HOLD BOOST', 'Speed up; recharges when released'],
    ['TAP SHIELD', '3 seconds of protection'],
    ['TAP FLARE', 'Decoy incoming missiles and break spotlight lock'],
    ['TAP COOLANT', 'Purge icing/heat stress and boost winch speed'],
    ['TAP RELAY', 'Command active wingmate strike or supply drop'],
    ['Ⅱ BUTTON', 'Pause and open settings']
  );

  const rows = (items) => items.map(([key, label]) => `<div><kbd>${key}</kbd><span>${label}</span></div>`).join('');
  const coopSection = isCoop
    ? `<section class="boss-school coop-school" aria-label="Two-player controls"><span>${isGunner ? '2P PILOT + GUNNER' : '2P DUAL WINGMAN CO-OP'} · ${p1.name.toUpperCase()} (${p1.callsign}) + ${p2.name.toUpperCase()} (${p2.callsign})</span><strong>Fly close for Wingman Link &amp; Twin Salvo.</strong><div class="manual-grid">${rows(p2Rows)}</div><p>${touch ? 'On touch screens, connect a keyboard or Bluetooth controller for Player 2 before launching 2P flight.' : 'Stay within 16.5 m for 4 seconds to charge Twin Salvo, then either pilot taps Rocket (E or . / Right Shift) for a 4-rocket barrage. Hover over a downed partner beacon for 1.8 s to revive!'}</p></section>`
    : '';

  return (
    coopSection +
    '<div class="manual-grid keyboard-specific">' + rows(keyboard) + '</div>' +
    '<div class="manual-grid touch-specific">' + rows(touchItems) + '</div>' +
    '<p class="caption-note keyboard-specific">Controller: Left Stick flies · Right Stick aims · RB / D-Pad Up climb · LB / D-Pad Down descend · RT/A fire · LT/X rocket salvo · B shield · Y flare · R3 coolant · D-Pad Right wingmate relay · D-Pad Left / View doctrine (hold View visor, View+Y camera) · L3 boost · Menu pause.</p>' +
    '<p class="perfect-tip"><strong>✦ PERFECT RESCUE · +250</strong><span>' +
    (plane
      ? 'Avoid hits and fly through the center of a moving skyhook ring.'
      : 'Stay centered above a moving deck. Finish the winch without taking a hit.') +
    '</span></p>' +
    '<section class="patrol-school" aria-label="Enemy patrol guide"><h3>Know your patrols</h3><div class="patrol-guide"><article data-role="chaser"><span>KEEP MOVING</span><strong>Chaser &amp; Jammer</strong><p>Jammers scramble radar and harden nearby foes: drop them early.</p></article><article data-role="escort"><span>FLY AROUND IT</span><strong>Shield &amp; Flak AA</strong><p>Flak shells punish altitude &gt;24 m. Fly low under cover.</p></article><article data-role="bomber"><span>LEAVE THE RING</span><strong>Bomber &amp; Pylons</strong><p>Clear orange rings before blast. Break boss Relay Pylons first!</p></article></div></section>' +
    '<section class="boss-school"><span>CABIN CAPACITY &amp; BOSS PHASES</span><strong>Bring squads home. Break the boss relays.</strong><p>Your cabin holds 4-6 survivors at once: offload at the blue H to repair hull. Named bosses deploy Shield Relay Pylons at 60% and 30% HP; shatter the cyan crystals, then ' +
    (plane ? 'fly through the final ring' : 'lower the winch') +
    ' to finish.</p></section>' +
    '<div class="flight-record"><span>CHASE YOUR PERSONAL BEST</span><strong>Gold: under 3:10 and less than 45 damage.</strong><small>Silver: less than 160 damage. Every completed rescue mission earns wings. Your best time, score, and medal stay on the map card.</small></div>' +
    '<p class="manual-note"><strong>' + MISSIONS.length + ' maps. ' + CAMPAIGN_RESCUES + ' people to save.</strong> Snow, rain, fire and ash make each route different. Leave marked hazard rings before the warning ends. Boss defeated + everyone rescued = level complete.<br><br>Choose an upgrade between levels. After level ' + MISSIONS.length + ', the campaign ends until you choose to replay. ' +
    (plane ? 'Fly over the blue base to repair and reload.' : 'Hover above the blue H to repair and reload.') +
    '<br><br>Continue returns you to your current level with saved upgrades. It starts that mission fresh. Back up or restore progress in Settings.</p>'
  );
}
