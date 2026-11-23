import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { FlightView } from '../src/view.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('Wave 12: explosion callouts escalate on combo milestones and evade emits cyan slipstream shockwave', () => {
  const calls = [];
  const mockView = {
    settings: { reduceMotion: false },
    qualityLevel: 'high',
    time: 12,
    camRecoil: 0,
    game: { combo: 6, altitudeLimits: () => ({ surface: 0.5 }) },
    vfx: {
      spawnExplosion: () => {},
      spawnWaterSpray: () => {},
      spawnShockwave: (...args) => calls.push(['shockwave', ...args]),
      spawnEvade: (...args) => calls.push(['evade', ...args])
    },
    burst: () => {},
    spawnCallout: (...args) => calls.push(['callout', ...args])
  };

  FlightView.prototype.event.call(mockView, { type: 'explosion', x: 5, y: 18, z: -10, points: 250 });
  assert.ok(calls.some(c => c[0] === 'callout' && c[4] === '+250 OVERDRIVE x6!' && c[5] === 'boss'));

  mockView.game.combo = 9;
  FlightView.prototype.event.call(mockView, { type: 'explosion', x: 5, y: 18, z: -10, points: 400 });
  assert.ok(calls.some(c => c[0] === 'callout' && c[4] === '+400 ACE x9!' && c[5] === 'boss'));

  FlightView.prototype.event.call(mockView, { type: 'evade', x: 0, y: 18, z: 0, text: 'ACE EVADE · +100' });
  assert.ok(calls.some(c => c[0] === 'shockwave' && c[4] === '#7ef5ff' && c[5] === 15));
  assert.ok(calls.some(c => c[0] === 'callout' && c[4] === 'ACE EVADE · +100' && c[5] === 'rescue'));
});

test('Wave 12: overdrive crosshair and Cycles 3D facade atlas baker are wired cleanly', () => {
  const mainSrc = fs.readFileSync(path.join(ROOT, 'src/main.js'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(ROOT, 'src/flight-hud.css'), 'utf8');
  const facadesPy = fs.readFileSync(path.join(ROOT, 'dev/atlas_blender/bake_facades_atlas.py'), 'utf8');
  const runPy = fs.readFileSync(path.join(ROOT, 'dev/atlas_blender/run_atlas.py'), 'utf8');
  const webp = fs.readFileSync(path.join(ROOT, 'src/textures/building-facades.webp'));

  assert.match(mainSrc, /classList\.toggle\('overdrive'/);
  assert.match(cssSrc, /#crosshair\.overdrive/);
  assert.match(facadesPy, /ATLAS_SIZE = 1024/);
  assert.match(facadesPy, /_tile_13_fan/);
  assert.match(runPy, /"b7_facades"/);
  assert.equal(webp.subarray(0, 4).toString('ascii'), 'RIFF');
  assert.equal(webp.subarray(8, 12).toString('ascii'), 'WEBP');
});
