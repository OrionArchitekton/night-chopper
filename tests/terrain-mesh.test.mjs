import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { MISSIONS } from '../src/config.js';
import { createWorld } from '../src/world.js';
import { createTerrainSampler, createSculptedTerrain } from '../src/terrain-mesh.js';

test('createTerrainSampler keeps roads/pads flush at y=1.065, bevels offshore water, and bowls volcano crater', () => {
  for (const mission of MISSIONS) {
    const world = createWorld(new THREE.Scene(), mission);
    try {
      const { sample, layout } = createTerrainSampler(mission, world.obstacles);
      const baseOnCarrier = layout.land.some(r => r.style === 'carrier');
      if (!baseOnCarrier) {
        const baseSample = sample(mission.base.x, mission.base.z);
        assert.ok(Math.abs(baseSample.y - 1.065) < 0.05, `${mission.name}: base pad should sit flush at ~1.065, got ${baseSample.y}`);
      }
      for (const site of mission.sites.filter(s => !s.platform)) {
        const onPlatform = layout.land.some(r => r.style === 'platform' && Math.abs(site.x - r.x) <= r.w * 0.5 && Math.abs(site.z - r.z) <= r.d * 0.5);
        if (onPlatform) continue;
        const siteSample = sample(site.x, site.z);
        assert.ok(Math.abs(siteSample.y - 1.065) < 0.05, `${mission.name}: rescue pad should lock to ~1.065`);
      }
      if (mission.mapKind === 'islands' || mission.mapKind === 'harbor') {
        const offshore = sample(0, 92);
        assert.ok(offshore.y <= 0.5, `${mission.name}: deep outer water should drop well below land slab height`);
      }
      if (mission.mapKind === 'volcano') {
        const crater = sample(0, 0);
        assert.ok(crater.y < 0, `Stormbreak Caldera center bowl should depress below ground plane, got ${crater.y}`);
      }
    } finally {
      world.dispose();
    }
  }
});

test('createSculptedTerrain produces finite lit geometry with PBR maps and disposes cleanly once across all 10 missions', t => {
  const attempts = [];
  const rejectRequest = url => { attempts.push(String(url)); throw new Error('unexpected network request'); };
  t.mock.method(globalThis, 'fetch', rejectRequest);
  t.mock.method(THREE.DefaultLoadingManager, 'itemStart', rejectRequest);

  for (const mission of MISSIONS) {
    const world = createWorld(new THREE.Scene(), mission);
    try {
      const terrain = createSculptedTerrain(world, mission);
      const mesh = terrain.mesh;
      assert.equal(mesh.name, 'remaster-sculpted-terrain');
      const { position, normal, color, uv } = mesh.geometry.attributes;
      assert.ok(position.count > 1000);
      assert.equal(normal.count, position.count);
      assert.equal(color.count, position.count);
      assert.equal(uv.count, position.count);
      assert.ok(position.array.every(Number.isFinite));
      assert.ok(normal.array.every(Number.isFinite));
      assert.ok(color.array.every(v => Number.isFinite(v) && v >= 0 && v <= 1));
      assert.ok(mesh.material.normalMap?.isTexture);
      assert.ok(mesh.material.roughnessMap?.isTexture);

      const tracked = [mesh.geometry, mesh.material, mesh.material.normalMap, mesh.material.roughnessMap];
      const counts = new Map();
      tracked.forEach(r => r.addEventListener('dispose', () => counts.set(r, (counts.get(r) || 0) + 1)));

      terrain.dispose();
      terrain.dispose();
      for (const r of tracked) assert.equal(counts.get(r), 1, `${mission.name}: terrain resource not disposed exactly once`);
    } finally {
      world.dispose();
    }
  }
  assert.deepEqual(attempts, []);
});
