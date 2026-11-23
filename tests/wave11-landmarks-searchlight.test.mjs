import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { FlightView } from '../src/view.js';
import { createSearchlightCone } from '../src/vfx.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('Wave 11: searchlight cone uses YXZ gimbal rotation order and view.js sweeps cone + ground spot toward aimAngle', () => {
  const cone = createSearchlightCone();
  assert.equal(cone.rotation.order, 'YXZ');
  cone.geometry.dispose();
  cone.material.dispose();

  const viewSrc = fs.readFileSync(path.join(ROOT, 'src/view.js'), 'utf8');
  assert.match(viewSrc, /const beamHeading=p\.angle\+aimSweep/);
  assert.match(viewSrc, /this\._searchlightYaw=/);
  assert.match(viewSrc, /this\.searchlightCone\.rotation\.y=-this\._searchlightYaw/);
  assert.match(viewSrc, /this\.searchlightSpot\.rotation\.set\(-Math\.PI\/2,0,-\(p\.angle\+this\._searchlightYaw\)\)/);
});

test('Wave 11: rescue completion emits emerald-gold shockwave alongside RESCUED callout', () => {
  const calls = [];
  const mockView = {
    settings: { reduceMotion: false },
    qualityLevel: 'high',
    time: 10,
    vfx: {
      spawnShockwave: (...args) => calls.push(['shockwave', ...args]),
      spawnExplosion: (...args) => calls.push(['explosion', ...args])
    },
    burst: (...args) => calls.push(['burst', ...args]),
    spawnCallout: (...args) => calls.push(['callout', ...args])
  };
  FlightView.prototype.event.call(mockView, { type: 'rescue', x: 12, y: 18, z: -24 });
  assert.ok(calls.some(c => c[0] === 'callout' && c[4] === 'RESCUED!' && c[5] === 'rescue'));
  assert.ok(calls.some(c => c[0] === 'shockwave' && c[1] === 12 && c[4] === '#8effcb' && c[5] === 18));
});

test('Wave 11: Atlas landmark baker includes architectural ground wear, pointiness edge wear, tightened cage extrusion, and b5_landmarks slice', () => {
  const lmPy = fs.readFileSync(path.join(ROOT, 'dev/atlas_blender/bake_landmarks_crew.py'), 'utf8');
  const runPy = fs.readFileSync(path.join(ROOT, 'dev/atlas_blender/run_atlas.py'), 'utf8');
  assert.match(lmPy, /ShaderNodeTexVoronoi/);
  assert.match(lmPy, /base_wear = nt\.nodes\.new\('ShaderNodeMapRange'\)/);
  assert.match(lmPy, /cage_extrusion=0\.032/);
  assert.match(lmPy, /'--only'/);
  assert.match(runPy, /"b5_landmarks"/);
});
