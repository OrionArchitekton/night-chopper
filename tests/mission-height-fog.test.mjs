import test from 'node:test';
import assert from 'node:assert/strict';
import { heightFogFactor } from '../src/mission-height-fog.js';

test('clear air and a zero-length ray add no ground veil at any flight height', () => {
  for (const cameraHeight of [-30, 0, 24, 80, 300]) {
    for (const surfaceHeight of [-20, 0, 12, 90, 350]) {
      assert.equal(heightFogFactor({ density: 0, depth: 150, cameraHeight, surfaceHeight }), 0);
      assert.equal(heightFogFactor({ density: .008, depth: 0, cameraHeight, surfaceHeight }), 0);
    }
  }
});

test('height integration agrees with a numerical density integral and is independent of ray direction', () => {
  for (const [cameraHeight, surfaceHeight] of [[26, 0], [32, 31.9999], [70, -6], [15, 110], [0, 0]]) {
    const steps = 20000;
    let average = 0;
    for (let i = 0; i < steps; i++) {
      const y = cameraHeight + (surfaceHeight - cameraHeight) * (i + .5) / steps;
      average += .45 + .55 * Math.exp(-y / 32);
    }
    average /= steps;
    const density = .006, depth = 120;
    const expected = 1 - Math.exp(-Math.pow(density * depth * average, 2));
    const actual = heightFogFactor({ density, depth, cameraHeight, surfaceHeight });
    assert.ok(Math.abs(actual - expected) < 1e-8, `integrated ray ${cameraHeight} to ${surfaceHeight}`);
    assert.ok(Math.abs(actual - heightFogFactor({ density, depth, cameraHeight: surfaceHeight, surfaceHeight: cameraHeight })) < 1e-12);
  }
});

test('more path length or density adds haze while altitude attenuates it without disappearing', () => {
  const sample = (density, depth, cameraHeight = 28, surfaceHeight = 0) => heightFogFactor({ density, depth, cameraHeight, surfaceHeight });
  assert.ok(sample(.006, 100) > sample(.003, 100));
  assert.ok(sample(.006, 200) > sample(.006, 100));
  assert.ok(sample(.006, 100, 85, 65) < sample(.006, 100));
  assert.ok(sample(.006, 100, 300, 300) > 0);
  assert.ok(sample(.0054, 45) < .06, 'nearby dry ground stays readable');
  assert.ok(sample(.0083, 200) > .8, 'a long storm ray retains substantial haze');
});

test('extreme or invalid reference inputs remain finite and bounded', () => {
  for (const density of [-1, 0, .006, 1e20, NaN, Infinity]) {
    for (const depth of [-10, 0, 100, 1e20, NaN]) {
      const factor = heightFogFactor({ density, depth, cameraHeight: -1e9, surfaceHeight: 1e9 });
      assert.ok(Number.isFinite(factor) && factor >= 0 && factor <= 1);
    }
  }
});
