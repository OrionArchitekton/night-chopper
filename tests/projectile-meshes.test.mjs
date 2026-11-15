import assert from 'node:assert/strict';
import test from 'node:test';
import { Color, Matrix4, PerspectiveCamera, Vector3 } from 'three';
import { createProjectileMeshes } from '../src/projectile-meshes.js';

const shot = Object.freeze({ x: 0, y: 0, z: -50, angle: Math.PI / 2, pitch: 0, enemy: true });

test('hostile shot width stays at six CSS pixels at each chase depth, viewport and camera attitude', () => {
  const { group, update } = createProjectileMeshes();
  const hostile = group.getObjectByName('Hostile tracers');
  for (const [w, h] of [[1440,900],[390,844]]) {
    const camera = new PerspectiveCamera(47, w/h, .2, 700);
    camera.position.set(25, 80, 55);
    camera.lookAt(12, 2, -10);
    camera.updateMatrixWorld();
    for (const depth of [25, 60, 115]) {
      const p = new Vector3(-2, 3, -depth).applyMatrix4(camera.matrixWorld);
      update([{ ...shot, x:p.x, y:p.y, z:p.z }], camera, h);
      const m = new Matrix4();
      hostile.getMatrixAt(0, m);
      const edge = sign => new Vector3(0, sign*.5, 0).applyMatrix4(m).project(camera);
      const a = edge(-1), b = edge(1);
      assert.ok(Math.abs(Math.hypot((a.x-b.x)*w/2, (a.y-b.y)*h/2)-6)<.0001);
      assert.ok(Math.abs(a.z-b.z)<.000001);
      assert.ok(new Vector3().setFromMatrixPosition(m).distanceTo(p)<.00001);
    }
  }
  assert.equal(hostile.material.depthTest, true);
  assert.equal(hostile.material.depthWrite, true);
  assert.equal(hostile.material.transparent, false);
});

test('Canvas shares opaque face geometry with distinct core and rim; off-camera and stale instances clear', () => {
  const { group, update, clear } = createProjectileMeshes(true);
  const hostile = group.getObjectByName('Hostile tracers'), player = group.getObjectByName('Player shots');
  const camera = new PerspectiveCamera(47, 1, .2, 700);
  camera.updateMatrixWorld();
  update([shot,{...shot, enemy:false},{...shot, enemy:false, rocket:true},{...shot,z:1}], camera, 900);
  assert.equal(hostile.count, 1);
  assert.equal(player.count, 2);
  assert.equal(hostile.geometry.index.count/3, 16);
  assert.deepEqual(hostile.geometry.groups.map(g=>g.materialIndex), [0,1]);
  const [rim, core] = hostile.material;
  assert.ok(rim.isMeshBasicMaterial && core.isMeshBasicMaterial && !rim.color.equals(core.color));
  const tint = new Color();
  player.getColorAt(1,tint);
  assert.equal(tint.getHex(), new Color('#ffd49c').getHex());
  clear();
  assert.equal(hostile.count + player.count, 0);
  update(Array(275).fill(shot), camera, 900);
  assert.equal(hostile.count, 260);
});
