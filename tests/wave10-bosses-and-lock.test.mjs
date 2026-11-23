import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { FlightView } from '../src/view.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('Wave 10: FlightView.updateTargetLock projects aimed enemies and prioritizes open boss core windows', () => {
  const classes = new Set();
  const tag = { textContent: '' };
  const lockEl = {
    hidden: true,
    style: { transform: '' },
    firstElementChild: tag,
    classList: {
      toggle(name, force) {
        if (force) classes.add(name);
        else classes.delete(name);
      }
    }
  };
  const prevDoc = globalThis.document;
  globalThis.document = { getElementById: (id) => (id === 'target-lock' ? lockEl : null) };
  try {
    const boss = { id: 99, type: 'boss', x: 10, y: 20, z: -30, dead: false, bossTelegraph: null };
    const drone = { id: 7, type: 'drone', x: 4, y: 18, z: -12, dead: false };
    const mockView = {
      menu: false,
      width: 1280,
      height: 720,
      game: { state: 'playing', enemies: [drone, boss], boss },
      project: () => ({ x: 640, y: 360, visible: true })
    };

    const lockedDrone = FlightView.prototype.updateTargetLock.call(mockView, { id: 7 });
    assert.equal(lockedDrone?.id, 7);
    assert.equal(lockEl.hidden, false);
    assert.equal(tag.textContent, 'LOCK');
    assert.equal(classes.has('boss-target'), false);

    // Boss core open takes priority even when pointer is not directly over the boss
    boss.bossTelegraph = { phase: 'open' };
    const lockedCore = FlightView.prototype.updateTargetLock.call(mockView, null);
    assert.equal(lockedCore?.id, 99);
    assert.equal(lockedCore?.isCore, true);
    assert.equal(tag.textContent, 'CORE OPEN');
    assert.equal(classes.has('boss-target'), true);
    assert.equal(classes.has('core-open'), true);

    // Hides cleanly on menu
    mockView.menu = true;
    const hidden = FlightView.prototype.updateTargetLock.call(mockView, { id: 7 });
    assert.equal(hidden, null);
    assert.equal(lockEl.hidden, true);
  } finally {
    globalThis.document = prevDoc;
  }
});

test('Wave 10: bossPhaseShift triggers shockwave, burst, boss callout, and dedicated audio klaxon', () => {
  const events = [];
  const mockView = {
    settings: { reduceMotion: false },
    qualityLevel: 'high',
    camRecoil: 0,
    game: { boss: { x: 15, y: 24, z: -18 } },
    vfx: { spawnShockwave: (...args) => events.push(['shockwave', ...args]) },
    burst: (...args) => events.push(['burst', ...args]),
    spawnCallout: (...args) => events.push(['callout', ...args])
  };
  FlightView.prototype.event.call(mockView, { type: 'bossPhaseShift', text: 'PHASE 2!' });
  assert.ok(events.some(e => e[0] === 'shockwave' && e[1] === 15 && e[5] === 38));
  assert.ok(events.some(e => e[0] === 'burst'));
  assert.ok(events.some(e => e[0] === 'callout' && e[4] === 'PHASE 2!' && e[5] === 'boss'));
  assert.ok(mockView.camRecoil >= 0.5);

  const audioSrc = fs.readFileSync(path.join(ROOT, 'src/audio.js'), 'utf8');
  const mainSrc = fs.readFileSync(path.join(ROOT, 'src/main.js'), 'utf8');
  const htmlSrc = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(ROOT, 'src/flight-hud.css'), 'utf8');
  assert.match(audioSrc, /case 'bossPhaseShift':/);
  assert.match(mainSrc, /'bossPhaseShift'/);
  assert.match(htmlSrc, /id="target-lock"/);
  assert.match(cssSrc, /#target-lock\.core-open/);
});

test('Wave 10: Atlas Blender pipeline enables heavy-metal weathering for all bosses and hero fleet', () => {
  const aircraftPy = fs.readFileSync(path.join(ROOT, 'dev/atlas_blender/bake_aircraft_bosses.py'), 'utf8');
  const runAtlasPy = fs.readFileSync(path.join(ROOT, 'dev/atlas_blender/run_atlas.py'), 'utf8');
  assert.equal((aircraftPy.match(/aerospace_weathering=True/g) || []).length >= 4, true);
  assert.match(runAtlasPy, /"b1_bosses"/);
});
