import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { createRescuePlatform } from '../src/dynamic-models.js';

test('tender jet follows the moving nozzle, and steam stays over the cooled ground', () => {
  const tender = createRescuePlatform('convoy','wildfire');
  const jet = tender.getObjectByName('Monitor water jet');
  const steam = tender.getObjectByName('Cooled crossing steam');
  assert.equal(jet.visible,false);
  assert.equal(steam.visible,false);
  try {
    for (const [time,z,target] of [[26,4,{x:42,z:24}],[28,13.2,{x:41.4,z:25}]]) {
      tender.position.set(67,3.3,z);
      tender.userData.update({vx:0,vz:4.6,sprayTarget:target,steamTarget:target},time,false);
      const touchdown = jet.localToWorld(new Vector3(0,-3,30));
      const vapor = steam.getWorldPosition(new Vector3());
      for (const point of [touchdown,vapor]) {
        assert.ok(Math.hypot(point.x-target.x,point.z-target.z)<.01);
        assert.ok(point.y>1 && point.y<2);
      }
      assert.ok(jet.visible && steam.visible);
    }
    tender.userData.update({vx:0,vz:4.6,steamTarget:{x:41,z:25}},29,true);
    assert.ok(!jet.visible && steam.visible);
    // Retry reuses the vehicle, sometimes even before its first motion update.
    tender.userData.update({},0,true);
    assert.ok(!jet.visible && !steam.visible);
  } finally {
    tender.userData.dispose();
  }
});
