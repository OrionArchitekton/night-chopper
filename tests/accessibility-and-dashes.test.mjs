import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  containsLongDash,
  sanitizeUiText,
  auditShellAccessibility,
  trapDialogFocus,
} from '../src/accessibility.js';
import { flightGuide } from '../src/flight-guide.js';
import { createSignalContract } from '../src/rescue-contract.js';
import { rescueCue } from '../src/rescue-feedback.js';
import { FlightGame } from '../src/game.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const LONG_DASH_RE = /[\u2013\u2014\u2015]/;

test('sanitizeUiText and containsLongDash detect and scrub U+2013, U+2014, and U+2015 without altering clean text', () => {
  assert.equal(containsLongDash('NC\u201307'), true);
  assert.equal(containsLongDash('HARBOR \u2014 WARDEN'), true);
  assert.equal(containsLongDash('QUOTE \u2015 BAR'), true);
  assert.equal(containsLongDash('NC-07 · Sunbird'), false);

  assert.equal(sanitizeUiText('NC\u201307'), 'NC-07');
  assert.equal(sanitizeUiText('SF\u201312'), 'SF-12');
  assert.equal(sanitizeUiText('40\u201348 m \u2014 climb'), '40-48 m - climb');
});

test('all UI, input, HUD, CSS, HTML, contract, feedback, and studio-transformation docs contain zero Unicode long dashes', () => {
  const ownedFiles = [
    'index.html',
    'src/input.js',
    'src/main.js',
    'src/flight-guide.js',
    'src/rescue-contract.js',
    'src/rescue-feedback.js',
    'src/hud-notifications.js',
    'src/hud-stage-mechanics.js',
    'src/accessibility.js',
    'src/style.css',
    'src/flight-hud.css',
    'src/flight-update.css',
    'src/mobile-polish.css',
    'src/hangar.css',
    'src/sortie-dialog.css',
    'docs/studio-transformation/evidence/wave0-ui-input-verification.md',
  ];

  for (const rel of ownedFiles) {
    const content = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    const match = LONG_DASH_RE.exec(content);
    assert.equal(
      match,
      null,
      `expected zero Unicode long dashes in ${rel}, found U+${match ? match[0].codePointAt(0).toString(16).toUpperCase() : ''}`
    );
  }
});

test('index.html passes semantic shell accessibility audit, updated cabin copy, and touch control labels', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const mainSrc = fs.readFileSync(path.join(ROOT, 'src/main.js'), 'utf8');
  const report = auditShellAccessibility(html);
  assert.equal(report.ok, true, `shell audit errors: ${report.errors.join('; ')}`);

  assert.match(html, /id="hud-model">NC-07</);
  assert.match(html, /id="cabin-value">0\/4</);
  assert.doesNotMatch(mainSrc, /2[\u2013-]4 survivors/);
  assert.match(mainSrc, /4-6 survivors/);
});

test('flightGuide, rescueContract, and rescueCue emit zero long dashes and advertise touch COOLANT', () => {
  const game = new FlightGame({ stage: 3, aircraft: 'helicopter' });
  game.start();

  // Icing guide on touch advertises COOLANT
  game.player.icing = 0.8;
  const icingTouch = flightGuide(game, { touch: true });
  assert.match(icingTouch.text, /COOLANT/i);
  assert.equal(containsLongDash(icingTouch.text), false);

  // Thermal haze guide has zero long dashes
  game.player.icing = 0;
  game.player.y = 14;
  game.altWeatherShift = { mode: 'active', hazard: 'low_haze', remaining: 9 };
  const hazeGuide = flightGuide(game, { touch: false });
  assert.equal(containsLongDash(hazeGuide.title), false);
  assert.equal(containsLongDash(hazeGuide.text), false);

  // Signal contract and rescue altitude cue have zero long dashes
  const sig = createSignalContract(game.mission, 'helicopter');
  assert.ok(sig);
  assert.equal(containsLongDash(sig.description), false);

  const roof = game.rescues.find(site => !site.platform);
  const { max } = game.rescueAltitudeRange(roof);
  Object.assign(game.player, { x: roof.x, z: roof.z, y: max + 6 });
  const cue = rescueCue(game, null, false);
  assert.equal(containsLongDash(cue.detail), false);
});

test('trapDialogFocus cycles forward and backward cleanly across focusable modal controls', () => {
  let focused = null;
  const makeBtn = id => ({
    id,
    disabled: false,
    hidden: false,
    focus() {
      focused = this;
    },
  });
  const b1 = makeBtn('first');
  const b2 = makeBtn('middle');
  const b3 = makeBtn('last');
  const container = {
    querySelectorAll() {
      return [b1, b2, b3];
    },
  };

  let prevented = false;
  trapDialogFocus(
    container,
    {
      key: 'Tab',
      shiftKey: false,
      preventDefault() {
        prevented = true;
      },
    },
    b3
  );
  assert.equal(prevented, true);
  assert.equal(focused, b1);

  prevented = false;
  trapDialogFocus(
    container,
    {
      key: 'Tab',
      shiftKey: true,
      preventDefault() {
        prevented = true;
      },
    },
    b1
  );
  assert.equal(prevented, true);
  assert.equal(focused, b3);
});
