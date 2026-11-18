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

test('ashlar and brick share neutral mineral ownership while fabric stays matte and image-free', async () => {
  let image,loads=0;
  const library=createLandmarkMaterialLibrary('citadel',{createImage:()=>{loads++;return image={};}});
  const fabric=library.get('fabric');
  assert.equal(loads,0);assert.equal(fabric.metalness,0);assert.ok(fabric.roughness>=.95);
  assert.equal(fabric.userData.landmarkFinish.status,'procedural');
  const masonry=library.get('masonry'),brick=library.get('brick');
  assert.equal(loads,1);assert.equal(masonry.userData.textureReady,brick.userData.textureReady);
  image.onload();assert.equal(await masonry.userData.textureReady,true);
  const concrete=library.get('concrete');
  assert.equal(masonry.map,brick.map);assert.equal(concrete.map,masonry.map);
  masonry.dispose();masonry.map.dispose();
  assert.equal(masonry.map,concrete.map,'context recovery must retain the shared CPU texture');
  let releases=0;masonry.map.addEventListener('dispose',()=>releases++);
  for(const [material,expected] of [[masonry,'vec2(1.10,.48)'],[brick,'vec2(.24,.085)']]){
    const shader={vertexShader:THREE.ShaderLib.standard.vertexShader,fragmentShader:THREE.ShaderLib.standard.fragmentShader};
    material.onBeforeCompile(shader);
    assert.equal(material.userData.landmarkFinish.shaderReady,true);
    assert.ok(shader.fragmentShader.includes(expected),'authored materials require distinct physical course sizes');
    assert.match(shader.fragmentShader,/lmPhotoLuma\/\.271342/,'image must use measured neutral luminance rather than recolor the architecture');
    assert.match(shader.fragmentShader,/lmJointFade/,'subpixel mortar must not alias into stripes');
  }
  library.dispose();library.dispose();
  assert.equal(releases,1);assert.equal(masonry.map,null);assert.equal(brick.map,null);
});

test('mineral image failures keep a settled procedural fallback across semantic materials', async () => {
  for(const outcome of ['error','throw']){
    let image;
    const library=createLandmarkMaterialLibrary('harbor',{createImage:()=>{
      if(outcome==='throw')throw Error('image factory unavailable');
      return image={};
    }});
    const masonry=library.get('masonry'),brick=library.get('brick');
    const late=image?.onload;
    if(outcome==='error')image.onerror();
    assert.equal(await masonry.userData.textureReady,false);
    assert.equal(await brick.userData.textureReady,false);
    late?.();
    assert.equal(masonry.map,null);assert.equal(brick.map,null);
    assert.equal(masonry.userData.landmarkFinish.status,'fallback');
    library.dispose();
  }
});
