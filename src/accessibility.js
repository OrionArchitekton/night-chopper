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
