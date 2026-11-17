import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { finishAirframePaint } from '../src/airframe-finishes.js';

test('rescue paint becomes dielectric without changing livery, glass, hardware, or warning lights', () => {
  const paint=new THREE.MeshStandardMaterial({color:'#f0a12a',roughness:.34,metalness:.25});
  const color=paint.color.clone();
  assert.equal(finishAirframePaint(paint),true);
  assert.ok(paint.color.equals(color)); assert.equal(paint.metalness,.02); assert.equal(paint.roughness,.48);
  for (const options of [{name:'Smoked glass',metalness:.35},{metalness:.7},
    {emissive:'#ff4d2a',emissiveIntensity:2.6}]) {
    const special=new THREE.MeshStandardMaterial(options),before=special.clone();
    assert.equal(finishAirframePaint(special),false);
    assert.equal(special.roughness,before.roughness);assert.equal(special.metalness,before.metalness);
    assert.ok(special.emissive.equals(before.emissive));special.dispose();before.dispose();
  }
  const shader={vertexShader:THREE.ShaderLib.standard.vertexShader,fragmentShader:THREE.ShaderLib.standard.fragmentShader};
  paint.onBeforeCompile(shader);
  assert.match(shader.vertexShader,/ncPaintPosition = position/);
  assert.match(shader.fragmentShader,/#include <normal_fragment_maps>/);
  assert.match(shader.fragmentShader,/#include <tonemapping_fragment>/);
  assert.match(shader.fragmentShader,/#include <lights_fragment_begin>/);
  assert.equal((shader.fragmentShader.match(/uniform sampler2D/g)||[]).length,
    (THREE.ShaderLib.standard.fragmentShader.match(/uniform sampler2D/g)||[]).length);
  paint.dispose();
});
