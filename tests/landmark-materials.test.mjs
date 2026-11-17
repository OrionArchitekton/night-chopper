import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createLandmarkMaterialLibrary, landmarkSurface } from '../src/landmark-materials.js';

test('landmark texture releases once and a late image cannot revive a disposed mission', async () => {
  let image;
  const library=createLandmarkMaterialLibrary('harbor',{createImage:()=>image={}});
  const concrete=library.get('concrete');
  let materialDisposals=0;
  concrete.addEventListener('dispose',()=>materialDisposals++);
  const lateLoad=image.onload;
  assert.match(image.src,/weathered-concrete/);
  assert.equal(concrete.map,null,'the renderer must keep a complete fallback before the image arrives');
  library.dispose();library.dispose();
  assert.equal(await concrete.userData.textureReady,false,'cancelled missions must not leave review readiness pending');
  lateLoad();
  assert.equal(concrete.map,null,'late asynchronous image may not attach to released material');
  assert.equal(materialDisposals,1);
  assert.equal(image.onload,null);
  assert.equal(image.onerror,null);
});

test('loaded concrete is shared by the mission, owns sRGB data and cleans up its texture', async () => {
  let image,loads=0;
  const library=createLandmarkMaterialLibrary('rain',{createImage:()=>{loads++;return image={};}});
  const steel=library.get('steel'),paint=library.get('painted-metal');
  assert.equal(loads,0,'steel and paint must not load a concrete image');
  assert.ok(steel.metalness>.7&&paint.metalness<.1,'paint is a dielectric coating, exposed steel is metallic');
  const first=library.get('concrete'),second=library.get('concrete');
  assert.equal(first,second);assert.equal(loads,1);
  image.onload();
  assert.equal(await first.userData.textureReady,true);
  const texture=first.map;
  assert.ok(texture.isTexture);
  assert.equal(texture.colorSpace,THREE.SRGBColorSpace);
  assert.equal(texture.wrapS,THREE.RepeatWrapping);
  assert.equal(texture.wrapT,THREE.RepeatWrapping);
  let textureDisposals=0;
  texture.addEventListener('dispose',()=>textureDisposals++);
  library.dispose();library.dispose();
  assert.equal(textureDisposals,1);
  assert.equal(first.map,null);
});

test('semantic structure wrappers preserve light effects and quality tiers', () => {
  const calls=[];
  const art=Object.fromEntries(['box','beam','quad','tri'].map(name=>[name,(...args)=>calls.push({name,args})]));
  const surface=landmarkSurface(art,'timber');
  surface.box('#fff',1,2,3,4,5,6);
  surface.box('#fff',1,2,3,4,5,6,'glow','high');
  surface.beam('#fff',[0,0,0],[1,1,1],.2,'steel','high',.3);
  assert.equal(calls[0].args[7],'timber');
  assert.deepEqual(calls[1].args.slice(7,9),['glow','high']);
  assert.deepEqual(calls[2].args.slice(4),['steel','high',.3]);
  assert.throws(()=>landmarkSurface(art,'snow'),/Unknown landmark material/);
});
