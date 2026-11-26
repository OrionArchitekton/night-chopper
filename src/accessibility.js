const LONG_DASH_GLOBAL_RE = /[\u2013\u2014\u2015]/g;
const LONG_DASH_TEST_RE = /[\u2013\u2014\u2015]/;

export const FOCUSABLE_DIALOG_SELECTOR =
  '#sortie-scroll[tabindex="0"],button:not(:disabled):not([hidden]),input:not(:disabled):not([hidden]),select:not(:disabled):not([hidden]),[tabindex]:not([tabindex="-1"]):not(:disabled):not([hidden])';

export function containsLongDash(value) {
  return LONG_DASH_TEST_RE.test(String(value ?? ''));
}

export function sanitizeUiText(value) {
  return String(value ?? '').replace(LONG_DASH_GLOBAL_RE, '-');
}

export function trapDialogFocus(container, event, activeElement = globalThis.document?.activeElement) {
  if (!container || event?.key !== 'Tab') return false;
  const raw = container.querySelectorAll?.(FOCUSABLE_DIALOG_SELECTOR) ?? [];
  const focusable = [...raw].filter(el => el && !el.disabled && !el.hidden && !el.inert);
  if (focusable.length === 0) return false;
  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  if (focusable.length === 1) {
    event.preventDefault?.();
    first.focus?.({ preventScroll: true });
    return true;
  }
  if (event.shiftKey && (activeElement === first || !focusable.includes(activeElement))) {
    event.preventDefault?.();
    last.focus?.({ preventScroll: true });
    return true;
  }
  if (!event.shiftKey && activeElement === last) {
    event.preventDefault?.();
    first.focus?.({ preventScroll: true });
    return true;
  }
  return false;
}

export function auditShellAccessibility(html) {
  const src = String(html ?? '');
  const errors = [];

  if (!/<html[^>]*\blang="en"/i.test(src)) {
    errors.push('Missing lang="en" on <html>');
  }
  if (containsLongDash(src)) {
    errors.push('HTML contains banned Unicode long dash (U+2013/U+2014/U+2015)');
  }

  const mainMatches = src.match(/<main\b/gi) || [];
  if (mainMatches.length !== 1) {
    errors.push(`Expected exactly 1 <main> landmark, found ${mainMatches.length}`);
  }
  const h1Matches = src.match(/<h1\b/gi) || [];
  if (h1Matches.length !== 1) {
    errors.push(`Expected exactly 1 <h1> heading, found ${h1Matches.length}`);
  }
  if (!/<nav\b[^>]*\baria-label="[^"]+"/i.test(src)) {
    errors.push('Missing labeled <nav> landmark');
  }
  if (!/<footer\b/i.test(src)) {
    errors.push('Missing <footer> landmark');
  }
  if (!/<section\b[^>]*\bid="hud"[^>]*\baria-label="[^"]+"/i.test(src)) {
    errors.push('Missing labeled #hud section');
  }
  if (!/role="dialog"[^>]*aria-modal="true"/i.test(src)) {
    errors.push('Missing modal dialog role/aria-modal attributes');
  }
  if (!/id="fatal"[^>]*role="alertdialog"[^>]*aria-modal="true"/i.test(src)) {
    errors.push('Missing #fatal alertdialog attributes');
  }
  if (!/id="toast"[^>]*role="status"[^>]*aria-live=/i.test(src)) {
    errors.push('Missing #toast live status region');
  }

  const requiredTouchIds = [
    'touch-stick',
    'touch-climb',
    'touch-descend',
    'touch-flare',
    'touch-suppress',
    'touch-shield',
    'touch-wingmateCmd',
    'touch-boost',
    'touch-rocket',
    'touch-fire',
  ];
  for (const id of requiredTouchIds) {
    const tagRe = new RegExp(`id="${id}"[^>]*aria-label="[^"]+"`, 'i');
    if (!tagRe.test(src)) {
      errors.push(`Touch control #${id} is missing or lacks aria-label`);
    }
  }

  return { ok: errors.length === 0, errors };
}

export const DEFAULT_ASSIST_MODE = Object.freeze({
  infiniteLives: false,
  calmHazards: false,
  autoCountermeasures: false,
  aimBankAssist: false,
  steadyGondola: false,
});

export const REBINDABLE_ACTIONS = Object.freeze([
  { id: 'climb', label: 'Climb altitude' },
  { id: 'descend', label: 'Descend altitude' },
  { id: 'fire', label: 'Assisted cannon' },
  { id: 'rocket', label: 'Rocket / Salvo' },
  { id: 'boost', label: 'Afterburn boost' },
  { id: 'shield', label: 'Emergency shield' },
  { id: 'flare', label: 'Decoy flares' },
  { id: 'suppress', label: 'Coolant purge' },
  { id: 'wingmateCmd', label: 'Wingmate relay' },
  { id: 'wingmateDoctrine', label: 'Wingmate doctrine' },
  { id: 'visor', label: 'NVG / Thermal visor' },
  { id: 'camera', label: 'Cycle camera' },
]);

const ALLOWED_ACTION_SET = new Set(REBINDABLE_ACTIONS.map(a => a.id));
const KEY_CODE_RE = /^(Key[A-Z]|Digit[0-9]|Space|ShiftLeft|ShiftRight|ControlLeft|ControlRight|AltLeft|AltRight|Tab|Enter|Backspace|Comma|Period|Slash|Semicolon|Quote|BracketLeft|BracketRight|Backslash|Minus|Equal|Backquote|ArrowUp|ArrowDown|ArrowLeft|ArrowRight)$/;

export function normalizeAssistMode(raw) {
  const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  return {
    infiniteLives: src.infiniteLives === true,
    calmHazards: src.calmHazards === true,
    autoCountermeasures: src.autoCountermeasures === true || src.autoGuard === true,
    aimBankAssist: src.aimBankAssist === true || src.winchAssist === true,
    steadyGondola: src.steadyGondola === true || src.steadyCable === true,
  };
}

export function normalizeKeyMap(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const action of ALLOWED_ACTION_SET) {
    if (!Object.hasOwn(raw, action)) continue;
    const val = Array.isArray(raw[action]) ? raw[action][0] : raw[action];
    if (typeof val === 'string' && KEY_CODE_RE.test(val)) {
      out[action] = val;
    }
  }
  return out;
}

export function normalizeGamepadMap(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const action of ALLOWED_ACTION_SET) {
    if (!Object.hasOwn(raw, action)) continue;
    const val = Array.isArray(raw[action]) ? raw[action][0] : raw[action];
    if (Number.isInteger(val) && val >= 0 && val <= 15) {
      out[action] = val;
    }
  }
  return out;
}

export function assignKeyBinding(currentMap, action, newCode, defaults = {}) {
  const next = normalizeKeyMap(currentMap);
  if (!ALLOWED_ACTION_SET.has(action) || typeof newCode !== 'string' || !KEY_CODE_RE.test(newCode)) {
    return next;
  }
  const prevForAction = next[action] || (Array.isArray(defaults[action]) ? defaults[action][0] : defaults[action]);
  for (const other of Object.keys({ ...defaults, ...next })) {
    if (other === action || !ALLOWED_ACTION_SET.has(other)) continue;
    const otherCode = next[other] || (Array.isArray(defaults[other]) ? defaults[other][0] : defaults[other]);
    if (otherCode === newCode && prevForAction) {
      next[other] = prevForAction;
    }
  }
  next[action] = newCode;
  return next;
}

export function assignGamepadBinding(currentMap, action, newBtnIndex, defaults = {}) {
  const next = normalizeGamepadMap(currentMap);
  if (!ALLOWED_ACTION_SET.has(action) || !Number.isInteger(newBtnIndex) || newBtnIndex < 0 || newBtnIndex > 15) {
    return next;
  }
  const prevForAction =
    next[action] !== undefined
      ? next[action]
      : Array.isArray(defaults[action])
        ? defaults[action][0]
        : defaults[action];
  for (const other of Object.keys({ ...defaults, ...next })) {
    if (other === action || !ALLOWED_ACTION_SET.has(other)) continue;
    const otherBtn =
      next[other] !== undefined
        ? next[other]
        : Array.isArray(defaults[other])
          ? defaults[other][0]
          : defaults[other];
    if (otherBtn === newBtnIndex && Number.isInteger(prevForAction)) {
      next[other] = prevForAction;
    }
  }
  next[action] = newBtnIndex;
  return next;
}

export function formatKeyCodeLabel(code) {
  const c = Array.isArray(code) ? code[0] : code;
  if (!c) return 'UNBOUND';
  if (c.startsWith('Key')) return c.slice(3);
  if (c.startsWith('Digit')) return c.slice(5);
  if (c === 'ShiftLeft' || c === 'ShiftRight') return 'SHIFT';
  if (c === 'Space') return 'SPACE';
  if (c.startsWith('Arrow')) return c.slice(5).toUpperCase();
  return c.toUpperCase();
}

const GP_BUTTON_NAMES = Object.freeze({
  0: 'A',
  1: 'B',
  2: 'X',
  3: 'Y',
  4: 'LB',
  5: 'RB',
  6: 'LT',
  7: 'RT',
  8: 'VIEW',
  9: 'MENU',
  10: 'L3',
  11: 'R3',
  12: 'D-UP',
  13: 'D-DOWN',
  14: 'D-LEFT',
  15: 'D-RIGHT',
});

export function formatGamepadButtonLabel(btn) {
  const idx = Array.isArray(btn) ? btn[0] : btn;
  if (!Number.isInteger(idx)) return 'CHORD';
  return GP_BUTTON_NAMES[idx] || `BTN ${idx}`;
}

export function applyCoPilotAssistTick(game, controls, assistMode) {
  if (!game || game.state !== 'playing' || !assistMode) return controls;
  const anyActive = Boolean(
    assistMode.infiniteLives ||
      assistMode.calmHazards ||
      assistMode.autoCountermeasures ||
      assistMode.aimBankAssist ||
      assistMode.steadyGondola
  );
  if (anyActive) {
    game.assistedRun = true;
    game.assistMode = { ...assistMode };
    game.assist = {
      ...(game.assist || {}),
      infiniteLives: Boolean(assistMode.infiniteLives),
      calmHazards: Boolean(assistMode.calmHazards),
      autoGuard: Boolean(assistMode.autoCountermeasures),
      steadyCable: Boolean(assistMode.steadyGondola),
      winchAssist: Boolean(assistMode.aimBankAssist),
    };
  }

  if (assistMode.infiniteLives && Number.isFinite(game.lives)) {
    game.lives = Math.max(game.lives, 2);
  }

  if (game.rules) {
    if (assistMode.calmHazards && !game._assistCalmApplied) {
      game._assistCalmApplied = true;
      game._baseAssistDamage = game.rules.damage;
      game._baseAssistFire = game.rules.enemyFire;
      game.rules.damage *= 0.7;
      game.rules.enemyFire /= 0.7;
    } else if (!assistMode.calmHazards && game._assistCalmApplied) {
      game._assistCalmApplied = false;
      if (Number.isFinite(game._baseAssistDamage)) game.rules.damage = game._baseAssistDamage;
      if (Number.isFinite(game._baseAssistFire)) game.rules.enemyFire = game._baseAssistFire;
    }
  }

  const p = game.player;
  if (assistMode.autoCountermeasures && p && controls) {
    const missileThreat = (game.samLock ?? 0) >= 0.8 || (p.spotted ?? 0) > 0.6;
    if (missileThreat && (p.flareCd ?? 0) <= 0 && (p.flareActive ?? 0) <= 0) {
      controls.flare = true;
    }
    const hullCriticalHit = p.hp < p.maxHp * 0.42 && (p.hitFlash ?? 0) > 0;
    if (hullCriticalHit && (p.shieldCd ?? 0) <= 0 && (p.shield ?? 0) <= 0) {
      controls.shield = true;
    }
  }

  if (assistMode.aimBankAssist && p && controls) {
    if (controls.firing) controls.autoAim = true;
    const stickMag = Math.hypot(controls.moveX || 0, controls.moveZ || 0);
    if (game.aircraft === 'helicopter' && stickMag < 0.08 && game.target) {
      const d = Math.hypot((p.x || 0) - (game.target.x || 0), (p.z || 0) - (game.target.z || 0));
      if (d < 14) {
        p.vx = (p.vx || 0) * 0.92;
        p.vz = (p.vz || 0) * 0.92;
      }
    }
  }

  if (assistMode.steadyGondola) {
    const early = game.earlyMissionSlice || game.earlySlice;
    if (early?.pendulumOffset) {
      early.pendulumOffset.x = 0;
      early.pendulumOffset.z = 0;
    }
  }

  return controls;
}

