import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { GP01Assets } from '../src/gp01-assets.js';
import { FlightView } from '../src/view.js';

function flightWithRelay(assets, aircraft, pilot) {
  const dynamic = new THREE.Group(), scene = new THREE.Scene();
  scene.add(dynamic);
  return Object.assign(Object.create(FlightView.prototype), {
    dynamic, scene, assets, settings: {reduceMotion:false}, sun: {shadow:{}},
    game: {relay:{
      aircraft, pilot, phase:'rendezvous', pose:{x:3,y:22,z:5,angle:.2,bank:.15},
      rendezvous:{x:2,y:19,z:4}, marker:null
    }}
  });
}

test('missing wingmate model retains animated pilot-colored fallback, deck mark and clean mission switch', async () => {
  const assets = new GP01Assets(async () => {throw Error('missing model');});
  const view = flightWithRelay(assets, 'airplane', 'niko');
  view.updateWingmate(1);
  const [craft, mark] = view.wingmate.children;
  assert.equal(await craft.userData.ready, false);
  assert.equal(craft.userData.asset, 'airplane-niko');
  assert.equal(craft.userData.status, 'fallback');
  const prop = craft.userData.visual.children[0].userData.propeller;
  const stoppedAt = prop.rotation.z;
  view.updateWingmate(1);
  assert.equal(prop.rotation.z, stoppedAt);
  view.updateWingmate(2);
  assert.notEqual(prop.rotation.z, stoppedAt);
  assert.deepEqual(craft.position.toArray(), [3,22,5]);
  assert.deepEqual(mark.position.toArray(), [2,19.65,4]);
  view.game.relay.phase = 'mark';
  view.game.relay.marker = {x:17,y:4,z:8};
  view.updateWingmate(3);
  assert.deepEqual(mark.position.toArray(), [17,4.65,8]);
  const freed = [];
  mark.geometry.addEventListener('dispose', () => freed.push('mark geometry'));
  mark.material.addEventListener('dispose', () => freed.push('mark paint'));
  view.clearMissionModels();
  view.clearMissionModels();
  assert.deepEqual(freed, ['mark geometry','mark paint']);
  assert.equal(view.dynamic.children.length, 0);
  assets.dispose();
});

test('active wingmate survives a lost-context sweep and restored draw then releases only its instance', async () => {
  const assets = new GP01Assets(async url => {
    const bytes = await readFile(new URL('../public' + url, import.meta.url));
    return new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
  });
  const view = flightWithRelay(assets, 'helicopter', 'kyrie');
  view.updateWingmate(3);
  const original = view.wingmate, [craft, mark] = original.children;
  assert.equal(await craft.userData.ready, true);
  assert.equal(craft.userData.asset, 'helicopter-kyrie');
  const geometry = craft.userData.model.getObjectByProperty('isMesh', true).geometry;
  let lost = true, released = 0;
  geometry.addEventListener('dispose', () => released++);
  const stats = {frame:0,calls:0};
  view.setQuality = () => {};
  view.renderer = {
    getContext: () => ({isContextLost:()=>lost,getError:()=>0,NO_ERROR:0}),
    resetState() {}, info:{render:stats},
    render(scene) {assert.ok(scene.getObjectById(craft.id)); stats.frame++; stats.calls = 1;}
  };
  assert.ok(view.prepareGraphicsRecovery());
  assert.equal(released, 1);
  lost = false;
  assert.ok(view.restoreGraphics());
  view.updateWingmate(3);
  assert.equal(view.wingmate, original);
  assert.ok(mark.visible);
  view.game.relay.pose = null;
  view.updateWingmate(4);
  assert.equal(view.dynamic.children.length, 0);
  assert.equal(released, 1);
  assets.dispose();
  assert.equal(released, 2);
});
