import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { syncCoopHud } from '../src/coop-ui.js';

// The co-op sheet is added to the page after the flight HUD sheet, so on equal
// specificity its rules win. This reads both in that order.
function coopSheet() {
  const added = [];
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'document');
  Object.defineProperty(globalThis, 'document', { configurable: true, value: {
    getElementById: (id) => added.find((style) => style.id === id) ?? null,
    createElement: () => ({}),
    head: { appendChild: (style) => added.push(style) },
  } });
  try {
    const p2Hud = { dataset: {}, hidden: true };
    const game = { player: { hp: 100, maxHp: 100 }, player2: { hp: 100, maxHp: 100, pilot: 'kyrie' }, coop: { enabled: true, mode: 'dual' } };
    const view = { $: (id) => (id === 'p2-hud' ? p2Hud : null), setText() {}, clamp: (value, low, high) => Math.min(high, Math.max(low, value)) };
    syncCoopHud(game, view);
    syncCoopHud(game, view);
    assert.equal(p2Hud.hidden, false);
  } finally {
    if (previous) Object.defineProperty(globalThis, 'document', previous);
    else delete globalThis.document;
  }
  assert.equal(added.length, 1, 'the flight display brings its own sheet, once');
  return added[0].textContent;
}

function block(css, query) {
  const start = css.indexOf(`@media ${query} {`);
  assert.notEqual(start, -1, `missing @media ${query}`);
  let depth = 0;
  for (let i = css.indexOf('{', start); i < css.length; i++) {
    if (css[i] === '{') depth++;
    if (css[i] === '}' && --depth === 0) return css.slice(start, i);
  }
  return assert.fail('unbalanced sheet');
}

test('both co-op seat panels shrink with a narrow screen instead of running off its edge', () => {
  const css = coopSheet();
  const narrow = block(css, '(max-width: 760px), (max-height: 500px)');
  for (const panel of [/#hud\[data-coop="true"\] \.hull-panel\s*\{([^}]+)\}/, /#hud \.p2-hud-panel\s*\{([^}]+)\}/]) {
    const rule = narrow.match(panel)?.[1] ?? assert.fail(`no narrow rule for ${panel}`);
    assert.match(rule, /flex: [\d.]+ 1 0;/, 'the panel takes a share of the row, not a fixed width');
    assert.match(rule, /min-width: 0;/);
    assert.match(rule, /width: auto;/);
  }
  const phone = block(css, '(max-width: 560px)');
  assert.match(phone, /body:not\(\.touch\) #hud\[data-coop="true"\] \.hud-bottom\s*\{[^}]*flex-wrap: wrap;/);
  assert.match(phone, /body:not\(\.touch\) #hud\[data-coop="true"\] \.weapon-readouts\s*\{[^}]*flex: 1 0 100%;/, 'the weapon readouts move to their own row');
});

test('the narrow co-op layout never shrinks the player 2 text below 12 px', () => {
  const css = coopSheet() + readFileSync(new URL('../src/flight-hud.css', import.meta.url), 'utf8');
  const sizes = [...css.matchAll(/([^{}]*(?:\.p2-(?:status|rockets|turret|hud-panel \.field-label)|\.seat-cargo)[^{}]*)\{([^}]*)\}/g)]
    .map(([, selector, body]) => [selector.trim(), body.match(/font(?:-size)?:[^;]*?([\d.]+)px/)?.[1]])
    .filter(([, size]) => size);
  assert.ok(sizes.length >= 5);
  for (const [selector, size] of sizes) assert.ok(Number(size) >= 12, `${selector} is ${size}px`);
});
