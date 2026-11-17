import test from 'node:test';
import assert from 'node:assert/strict';
import { Matrix4, Scene, Vector3 } from 'three';
import { createWorld } from '../src/world.js';
import { MISSIONS } from '../src/config.js';

test('Polar ice cutting matches its solid cores and leaves the railway and rescue sites open', () => {
  const mission = MISSIONS.find(m => m.mapKind === 'glacier');
  const rail = mission.sites.find(s => s.platform?.type === 'train').platform.path;
  const world = createWorld(new Scene(), mission);
  try {
    const cores = world.group.getObjectByName('box:ice');
    const solids = world.obstacles.filter(o => o.kind === 'rail-cut');
    assert.ok(solids.some(o => o.z < rail[0].z && o.h > 10), 'tall cut on the far side');
    assert.ok(solids.some(o => o.z > rail[0].z && o.h > 6), 'near lip before the open span');

    const matrix = new Matrix4();
    const position = new Vector3(), size = new Vector3();
    const shapes = [];
    for (let i = 0; i < cores.count; i++) {
      cores.getMatrixAt(i, matrix);
      position.setFromMatrixPosition(matrix);
      size.setFromMatrixScale(matrix);
      shapes.push({ x: position.x, z: position.z, top: position.y + size.y / 2, w: size.x, d: size.z });
    }
    for (const o of solids) {
      assert.ok(shapes.some(s => Math.max(Math.abs(s.x - o.x), Math.abs(s.z - o.z),
        Math.abs(s.top - o.h), Math.abs(s.w - o.w), Math.abs(s.d - o.d)) < .001),
        'aircraft collision matches visible ice on all renderers');
      assert.ok(Math.abs(o.z - rail[0].z) - o.d / 2 >= 12.5, 'full moving rescue lane open');
      for (const site of mission.sites.filter(s => !s.platform)) {
        const dx = Math.max(0, Math.abs(o.x - site.x) - o.w / 2);
        const dz = Math.max(0, Math.abs(o.z - site.z) - o.d / 2);
        assert.ok(Math.hypot(dx, dz) >= 10, 'stationary pickup circle open');
      }
    }
  } finally {
    world.dispose();
  }
});
