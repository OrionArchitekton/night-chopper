import test from 'node:test';
import assert from 'node:assert/strict';
import { Box3, Vector3 } from 'three';
import { createSurvivor, poseSurvivor } from '../src/rescue-crew.js';

test('each passenger has two independently owned meshes and a hand above the head', () => {
  for (const options of [{variant:1},{variant:2, medic:true}]) {
    const person = createSurvivor(false, options);
    const meshes = [];
    person.traverse(node => { if (node.isMesh) meshes.push(node); });
    assert.equal(meshes.length, 2);
    assert.equal(meshes[0].material, meshes[1].material);
    const head = new Box3().setFromObject(meshes[0]);
    person.updateMatrixWorld();
    const hand = new Box3().setFromObject(meshes[1]);
    assert.ok(hand.max.y > head.max.y + .06);
    assert.equal(person.scale.x, 1);
    person.userData.dispose();
  }
  const deck = createSurvivor(true, {variant:3});
  assert.equal(deck.scale.x,1.3);
  deck.userData.dispose();
});

test('gesture follows the final rescue lock, active lift and reduced motion', () => {
  const person = createSurvivor();
  const arm = person.userData.arm, rescue = {x:1,z:3,progress:0};
  const player = {x:8,z:10};
  function pose(locked,time,reduced=false) {
    poseSurvivor(person,player,rescue,locked,reduced,time,0);
    return arm.rotation.z;
  }
  const locked = pose(true,0);
  const waiting = pose(false,0,true);
  assert.ok(locked < waiting - 1);
  assert.equal(pose(false,1,true), waiting);
  assert.notEqual(pose(false,.4), waiting);
  rescue.progress=.5;
  const braced=pose(false,.1);
  assert.equal(pose(false,2), braced);
  assert.notEqual(braced,waiting);
  const facing = new Vector3(0,0,-1).applyQuaternion(person.quaternion);
  assert.ok(facing.dot(new Vector3(1,0,1).normalize())>.999);
  const yaw=person.rotation.y;
  poseSurvivor(person,{x:1,z:3},rescue,false,false,2,0);
  assert.equal(person.rotation.y,yaw);
  person.userData.dispose();
});
