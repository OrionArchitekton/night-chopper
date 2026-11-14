import assert from 'node:assert/strict';
import test from 'node:test';
import { Scene } from 'three';
import { MISSIONS } from '../src/config.js';
import { createWorld } from '../src/world.js';
import { createEnvironmentArt } from '../src/environment-art.js';

// Sample geometry from the live batched scene: an omitted district or High-only
// landmark must fail on the actual flight route, even if its builder exists.
function surfaceRange(art, { minX, maxX, minZ, maxZ }) {
  let low = Infinity, high = -Infinity, triangles = 0;
  for (const mesh of art.children) {
    if (!mesh.visible) continue;
    const points = mesh.geometry.attributes.position;
    for (let i = 0; i < points.count; i += 3) {
      const centerX = (points.getX(i) + points.getX(i + 1) + points.getX(i + 2)) / 3;
      const centerZ = (points.getZ(i) + points.getZ(i + 1) + points.getZ(i + 2)) / 3;
      if (centerX < minX || centerX > maxX || centerZ < minZ || centerZ > maxZ) continue;
      low = Math.min(low, points.getY(i), points.getY(i + 1), points.getY(i + 2));
      high = Math.max(high, points.getY(i), points.getY(i + 1), points.getY(i + 2));
      triangles++;
    }
  }
  return { triangles, height: high - low };
}

test('the Harbor route retains its offices, ship berth and freight yard in every quality/motion combination', () => {
  const mission = MISSIONS.find(item => item.mapKind === 'harbor');
  const world = createWorld(new Scene(), mission);
  const art = createEnvironmentArt(world, mission);
  const places = [
    { name:'western office', minX:-69, maxX:-51, minZ:23, maxZ:37, height:2 },
    { name:'central warehouse', minX:-33, maxX:-15, minZ:23, maxZ:37, height:2 },
    { name:'eastern loading bay', minX:3, maxX:21, minZ:23, maxZ:37, height:2 },
    { name:'ship berth', minX:75, maxX:89, minZ:7, maxZ:25, height:3 },
    { name:'quay bollards and jetty', minX:67, maxX:73, minZ:8, maxZ:12, height:1 },
    { name:'siding switch', minX:51, maxX:55, minZ:-17, maxZ:-14, height:0.4 },
    { name:'covered rail platform', minX:71.2, maxX:87.1, minZ:-21.3, maxZ:-19.1, height:3 },
    { name:'track-end buffers', minX:93, maxX:98, minZ:-18.85, maxZ:-12.5, height:1 }
  ];
  try {
    for (const quality of ['high','low']) {
      for (const reduceMotion of [false,true]) {
        art.userData.update({ quality, reduceMotion });
        for (const place of places) {
          const { triangles, height } = surfaceRange(art, place);
          const label = [place.name, quality, reduceMotion ? 'reduced' : 'full motion'].join(' / ');
          assert.ok(triangles > 0, label + ' absent from batched art');
          assert.ok(height > place.height, label + ' lost its vertical profile');
        }
      }
    }
  } finally {
    art.userData.dispose();
    world.dispose();
  }
});
