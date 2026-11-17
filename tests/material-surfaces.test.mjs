import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { MISSIONS } from '../src/config.js';
import { createFacadePbrMaps } from '../src/procedural-textures.js';
import { createWorld } from '../src/world.js';
import { createSurfacePolish } from '../src/surface-polish.js';

// Coordinates are the original atlas.py content pixels, measured top-down.
// These landmarks in the painted source must match the physical channels.
function pixel(texture, tile, x, y, channel = 0) {
  const px = (tile % 4) * 128 + 4 + x;
  const py = 511 - (Math.floor(tile / 4) * 128 + 4 + y);
  return texture.image.data[(py * 512 + px) * 4 + channel];
}

test('facade channels align with authored window rails and keep masonry nonmetallic', () => {
  const maps = createFacadePbrMaps('harbor');
  try {
    assert.equal(pixel(maps.emissiveMap, 9, 30, 86), 0, 'painted transverse rail must not glow');
    assert.ok(pixel(maps.emissiveMap, 9, 30, 65) > 150, 'uncovered lit pane emits');
    assert.equal(pixel(maps.emissiveMap, 8, 30, 65), 0, 'unlit glass reflects instead of glowing');
    assert.equal(pixel(maps.metalnessMap, 1, 12, 8), 0, 'brick is a dielectric');
    assert.equal(pixel(maps.metalnessMap, 8, 30, 65), 0, 'window glass is a dielectric');
    assert.ok(pixel(maps.metalnessMap, 4, 16, 65) > 75 && pixel(maps.metalnessMap, 4, 16, 65) < 128, 'oxidized zinc retains a subdued metallic response');
    assert.ok(pixel(maps.roughnessMap, 4, 16, 65) >= 165, 'weathered zinc spreads the highlight instead of producing polished glare');
    assert.ok(pixel(maps.roughnessMap, 1, 12, 8) > pixel(maps.roughnessMap, 8, 30, 65));
    assert.equal(maps.normalMap.colorSpace, THREE.NoColorSpace);
    assert.equal(maps.roughnessMap.colorSpace, THREE.NoColorSpace);
    assert.equal(maps.metalnessMap.colorSpace, THREE.NoColorSpace);
    assert.equal(maps.emissiveMap.colorSpace, THREE.SRGBColorSpace);
    assert.equal(pixel(maps.roughnessMap, 0, -3, 40), pixel(maps.roughnessMap, 0, 0, 40), 'the gutter extrudes its own tile');
  } finally {
    for (const texture of Object.values(maps)) texture.dispose();
  }
});

test('world polish preserves authored physical maps and world disposal owns every facade channel', () => {
  const world = createWorld(new THREE.Scene(), MISSIONS[6]);
  const facade = world.group.getObjectByName('Ordinary building facades').material;
  const maps = [facade.normalMap, facade.roughnessMap, facade.metalnessMap, facade.emissiveMap];
  const counts = new Map(maps.map(map => [map, 0]));
  for (const map of maps) map.addEventListener('dispose', () => counts.set(map, counts.get(map) + 1));
  const polish = createSurfacePolish(world, MISSIONS[6]);
  assert.equal(facade.roughness, 1, 'roughness data is not multiplied by another global wetness factor');
  assert.equal(facade.metalness, 1, 'the per-tile metalness channel retains its authored range');
  const ground = world.group.getObjectByName('box:ground').material;
  assert.equal(ground.metalness, 0);
  assert.equal(ground.roughness, 1);
  polish.userData.dispose();
  for (const count of counts.values()) assert.equal(count, 0, 'cosmetic group does not own world materials');
  world.dispose();
  world.dispose();
  for (const count of counts.values()) assert.equal(count, 1, 'world releases all four channels exactly once');
});
