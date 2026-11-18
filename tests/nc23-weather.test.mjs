import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createWorld } from '../src/world.js';
import { createSurfacePolish } from '../src/surface-polish.js';
import { MISSIONS } from '../src/config.js';
import { createDistrictWeather, BASIN_OUTFALLS } from '../src/district-weather.js';

for (const stage of [6,7]) {
  const mission=MISSIONS[stage];
  test(mission.name+' keeps a fixed weather pool and restores its authored still view',()=>{
    const weather=createDistrictWeather(mission);
    const [clouds,accents]=weather.group.children;
    const original=structuredClone(mission);
    weather.update(5,'high',false);
    const high=clouds.count;
    const shape=clouds.instanceMatrix.array.slice();
    weather.update(6,'high',false);
    assert.notDeepEqual(shape,clouds.instanceMatrix.array);
    weather.update(5,'high',false);
    assert.deepEqual(shape,clouds.instanceMatrix.array);
    weather.update(7,'low',false);
    assert.ok(clouds.count<high/2);
    assert.equal(clouds.instanceMatrix.count,high);
    assert.equal(clouds.material.depthWrite,false);
    assert.equal(clouds.castShadow,false);
    weather.update(15,'high',true);
    const still=clouds.instanceMatrix.array.slice();
    assert.equal(accents.visible,false);
    const version=clouds.instanceMatrix.version;
    weather.update(30,'high',true);
    assert.equal(clouds.instanceMatrix.version,version);
    assert.deepEqual(still,clouds.instanceMatrix.array);
    const resources=[clouds,accents,clouds.material,accents.material,clouds.geometry,accents.geometry,clouds.material.map];
    let releases=0;
    for (const item of resources)item.addEventListener('dispose',()=>releases++);
    weather.dispose();
    assert.equal(releases,resources.length);
    assert.deepEqual(original,mission);
    assert.equal(createDistrictWeather(mission,true),null);
  });
}

test('spray and ember sources follow the real mouths and thermal fields',()=>{
  for (const stage of [6,7]) {
    const mission=MISSIONS[stage];
    const origins=stage===6 ? BASIN_OUTFALLS.flatMap(([x,z,side])=>[-2.5,2.5].map(v=>[x+3.2*side,z+v])) :
      mission.mapHazards.filter(h=>h.kind==='fire').map(h=>[h.center.x-1.8,h.center.z-1.9]);
    const weather=createDistrictWeather(mission);
    weather.update(0,'high',false);
    const [clouds]=weather.group.children;
    const mat=new THREE.Matrix4();
    for (let i=0;i<origins.length;i++){
      clouds.getMatrixAt(i*9,mat);
      assert.ok(Math.hypot(mat.elements[12]-origins[i][0],mat.elements[14]-origins[i][1])<1);
    }
    weather.dispose();
  }
  assert.equal(createDistrictWeather(MISSIONS[0]),null);
});

test('Rainfall augments the shared reflected water and freezes its common animation clock',()=>{
  const mission=MISSIONS[6];
  const world=createWorld(new THREE.Scene(),mission);
  const polish=createSurfacePolish(world,mission);
  const mat=world.group.getObjectByName('Animated open water').material;
  try {
    // Three passes the existing ShaderMaterial source to this hook. An empty
    // fixture would conceal an accidental replacement of the shared shader.
    const shader={fragmentShader:mat.fragmentShader,vertexShader:mat.vertexShader,uniforms:mat.uniforms};
    mat.onBeforeCompile(shader);
    assert.match(shader.fragmentShader,/float t\s*=\s*uTime\s*\*\s*uRainMotion\s*;/);
    assert.equal((shader.fragmentShader.match(/\buTime\b/g)||[]).length,2,
      'all water animation must use the gated clock, not a separate live time');
    assert.match(shader.fragmentShader,/rainSlope/,'rain contributes surface normals');
    const sharedFeatures={
      reflection:/texture2D\(uReflectionMap,/,
      viewDependentFresnel:/float fresnel=.*dot\(n,V\)/,
      boatWake:/boatWake=.*arm.*churn/,
      rotorWash:/uWashPos\.z/,
      impact:/uImpactPos\.w/,
      shoreline:/texture2D\(uShoreTex,/,
      toneMapping:/#include <tonemapping_fragment>/,
      outputColor:/#include <colorspace_fragment>/
    };
    for(const [feature,pattern] of Object.entries(sharedFeatures))
      assert.match(shader.fragmentShader,pattern,`rain must retain shared ${feature}`);
    assert.equal((shader.fragmentShader.match(/#include <tonemapping_fragment>/g)||[]).length,1);
    assert.equal(shader.vertexShader,mat.vertexShader,'rain keeps the reflection projection');
    for(const reduceMotion of [false,true,false]){
      const clock=[];
      for(const time of [5,11,30]){
        world.update(0,time);
        polish.userData.update(time,{quality:'high',reduceMotion});
        assert.equal(mat.uniforms.uRainMotion.value,reduceMotion?0:1);
        clock.push(mat.uniforms.uTime.value*mat.uniforms.uRainMotion.value);
      }
      assert.deepEqual(clock,reduceMotion?[0,0,0]:[5,11,30],
        'reduced motion freezes the authored view and disabling it resumes the live clock');
    }
  } finally {
    polish.userData.dispose();
    world.dispose();
  }
});
