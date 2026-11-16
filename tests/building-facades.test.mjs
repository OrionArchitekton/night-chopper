import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { MISSIONS } from '../src/config.js';
import { createWorld } from '../src/world.js';
import { createBuildingFacades } from '../src/building-facades.js';

test('texturing buildings preserves the map, moving rescues and seeded traffic in every mission', () => {
  for (const mission of MISSIONS) {
    const legacy = createWorld(new THREE.Scene(), mission, { texturedFacades: false });
    const candidate = createWorld(new THREE.Scene(), mission);
    try {
      for (const field of ['obstacles', 'rescueSites', 'base', 'runway', 'radarLand', 'roads']) {
        assert.deepEqual(candidate[field], legacy[field], mission.name + ' / ' + field);
      }
      for (const world of [legacy, candidate]) world.update(3.5, 3.5);
      for (const name of ['box:white', 'box:navy', 'sphere:tree']) {
        const transforms = world => world.group.getObjectByName(name)?.instanceMatrix.array;
        assert.deepEqual(transforms(candidate), transforms(legacy), mission.name + ' / ' + name);
      }
      assert.equal(legacy.group.getObjectByName('Ordinary building facades'), undefined);
      const shell = candidate.group.getObjectByName('Ordinary building facades');
      const geometry = shell.geometry;
      assert.ok(geometry.index.count > 0);
      assert.equal(geometry.attributes.position.count, geometry.attributes.uv.count);
      assert.ok(geometry.attributes.position.array.every(Number.isFinite));
      assert.ok(geometry.attributes.uv.array.every(v => v > 0 && v < 1));
    } finally {
      legacy.dispose();
      candidate.dispose();
    }
  }
});

test('hand-clad landmarks keep their walls and fixed rescues keep their roof free', () => {
  const harbor = createBuildingFacades('harbor', MISSIONS[0]);
  assert.equal(harbor.add(36,-28,13,13,10,true), 0);
  for (const x of [-60,-24,12]) assert.equal(harbor.add(x,30,10,9,10,false), 0);
  const citadel = createBuildingFacades('citadel', MISSIONS[5]);
  assert.equal(citadel.add(0,-30,10,10,26,false), 0);
  for (const i of [0,7]) {
    const { x, y, z } = MISSIONS[5].sites[i];
    assert.equal(citadel.add(x,z,13,13,y,true), 0);
  }
  assert.equal(harbor.add(-44,8,13,13,7,true), 14, 'the medic bay owns the street-facing wall');
  const group = new THREE.Group();
  harbor.attach(group);
  const { geometry, material } = group.children[0];
  assert.ok(geometry.boundingSphere);
  geometry.computeBoundingBox();
  assert.ok(geometry.boundingBox.max.y < 7, 'all rescue cladding belongs below the touchdown surface');
  geometry.dispose();
  material.dispose();
});
