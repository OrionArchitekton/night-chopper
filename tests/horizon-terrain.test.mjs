import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { MISSIONS } from '../src/config.js';
import { createWorld } from '../src/world.js';
import { createWorldRemaster } from '../src/world-remaster.js';

test('horizon detail remains outside gameplay, faces upward and stays within both quality budgets', () => {
  const mission = MISSIONS[0];
  const world = createWorld(new THREE.Scene(), mission);
  const obstacles = structuredClone(world.obstacles);
  const remaster = createWorldRemaster(world, mission);
  try {
    const mountains = remaster.children.filter(m => m.name.startsWith('remaster-mountain-'));
    assert.equal(mountains.length, 2, 'additional shape detail must not create extra terrain draws');
    for (const mesh of mountains) {
      const pos = mesh.geometry.getAttribute('position');
      const normal = mesh.geometry.getAttribute('normal');
      const seam = new Map();
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
        assert.ok(Math.hypot(x, z) >= 149.999, 'horizon must not enter the playable map');
        assert.ok(Math.hypot(x, z) <= 350.001, 'background bounds remain finite');
        assert.ok(normal.getY(i) > 0, 'terrain tops must not rely on inverted back-face lighting');
        if (Math.abs(z) < .00001 && x > 0) {
          const key = `${x.toFixed(4)},${y.toFixed(4)}`;
          const n = [normal.getX(i), normal.getY(i), normal.getZ(i)];
          if (seam.has(key)) assert.deepEqual(n, seam.get(key), 'angular seam must have continuous normals');
          else seam.set(key, n);
        }
      }
    }
    for (const [quality, budget, draws] of [['high', 20000, 2], ['low', 10000, 1]]) {
      remaster.userData.update(12, { quality, reduceMotion: true });
      const visible = mountains.filter(m => m.visible);
      assert.equal(visible.length, draws);
      assert.ok(visible.reduce((sum, m) => sum + m.geometry.index.count / 3, 0) <= budget);
    }
    assert.deepEqual(world.obstacles, obstacles, 'background art must not change flight obstacles');
  } finally {
    remaster.userData.dispose();
    world.dispose();
  }
});
