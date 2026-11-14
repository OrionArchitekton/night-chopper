import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createAtmosphere } from '../src/atmosphere.js';

test('weather freezes with simulation time, stays bounded and reduces motion without hiding objectives', () => {
  for (const kind of ['rain', 'snow', 'embers', 'ash']) {
    const group = createAtmosphere({ seed: 19, weather: { kind, intensity: .75 } }, { compatibility: true });
    const { particles, update } = group.userData, center = { x: 80, z: -54 };
    update(14, center, { quality: 'high' });
    const count = particles.count, frozen = [...particles.instanceMatrix.array];
    assert.ok(count > 30 && count <= 245, 'the compatibility particle budget stays small');
    update(14, center, { quality: 'high' });
    assert.deepEqual([...particles.instanceMatrix.array], frozen, 'pause does not let weather drift');
    update(15, center, { quality: 'high' });
    assert.notDeepEqual([...particles.instanceMatrix.array], frozen, 'weather moves while time advances');
    update(1e6, center, { quality: 'low', reduceMotion: true });
    assert.ok(particles.count < count / 3, 'reduced motion thins the weather');
    const matrix = new THREE.Matrix4(), point = new THREE.Vector3();
    for (let i = 0; i < particles.count; i++) {
      particles.getMatrixAt(i, matrix);
      assert.ok(matrix.elements.every(Number.isFinite));
      point.setFromMatrixPosition(matrix);
      assert.ok(Math.abs(point.x - center.x) < 87 && Math.abs(point.z - center.z) < 74);
      assert.ok(point.y >= 2 && point.y <= 51);
    }
    group.userData.dispose();
  }
});

test('changing weather disposes only its own buffers once, including instanced resources', () => {
  const scene = new THREE.Scene(), unrelated = new THREE.Group(); scene.add(unrelated);
  for (const kind of ['rain', 'snow', 'embers', 'ash']) {
    const group = createAtmosphere({ seed: 5, weather: { kind } }); scene.add(group);
    const particles = group.userData.particles, calls = [0, 0, 0];
    [particles, particles.geometry, particles.material].forEach((r, i) => r.addEventListener('dispose', () => calls[i]++));
    group.userData.dispose(); group.userData.dispose();
    assert.deepEqual(calls, [1, 1, 1]);
    assert.equal(scene.children.length, 1); assert.equal(scene.children[0], unrelated);
  }
  const clear = createAtmosphere({}); scene.add(clear); clear.userData.update(99); clear.userData.dispose();
  assert.equal(scene.children.length, 1);
});

test('Performance reduces weather draw and upload budgets while zero intensity stays clear',()=>{
  const group=createAtmosphere({seed:12,weather:{kind:'rain',intensity:1}}),api=group.userData,center={x:0,z:0};
  api.update(2.01,center,{quality:'high'});const high=api.particles.count,buffer=api.particles.instanceMatrix.array;
  api.update(2.01,center,{quality:'low'});assert.ok(api.particles.count<=high*.36);
  const version=api.particles.instanceMatrix.version;
  api.update(2.02,center,{quality:'low'});assert.equal(api.particles.instanceMatrix.version,version,'low quality avoids redundant matrix uploads between weather ticks');
  api.update(2.05,center,{quality:'low'});assert.ok(api.particles.instanceMatrix.version>version);assert.equal(api.particles.instanceMatrix.array,buffer);
  api.dispose();
  const clear=createAtmosphere({weather:{kind:'snow',intensity:0}});clear.userData.update(500,center,{quality:'high'});assert.equal(clear.userData.particles.count,0);clear.userData.dispose();
});
