import test from 'node:test';
import assert from 'node:assert/strict';
import {createRoleEnemy} from '../src/dynamic-models.js';
import {createInterceptor, poseInterceptor} from '../src/interceptor-visual.js';

test('ordinary flyable silhouettes retain forward orientation and independently owned shadow geometry',()=>{
 for(const type of ['drone','shield','chaser','bomber','interceptor']){
  const make=compat=>type==='interceptor'?createInterceptor(compat):createRoleEnemy(type,compat);
  const a=make(),b=make(),hull=a.getObjectByName('hull'),other=b.getObjectByName('hull');
  assert.equal(a.userData.forward,'-Z');assert.equal(a.userData.enemyType,type);
  assert.ok(hull.castShadow);assert.equal(a.getObjectByName('lamps').castShadow,false);
  assert.notEqual(hull.geometry,other.geometry);assert.notEqual(hull.material,other.material);
  const count=hull.geometry.attributes.position.count;assert.ok(count>100&&count<15000);
  hull.geometry.computeBoundingBox();const bounds=hull.geometry.boundingBox;
  assert.ok(bounds.min.x<-1.5&&bounds.max.x>1.5&&bounds.min.z<-.9&&bounds.max.z>1.3);
  let disposed=0;hull.geometry.addEventListener('dispose',()=>disposed++);a.userData.dispose();a.userData.dispose();
  assert.equal(disposed,1);b.userData.dispose();
  const canvas=make(true);assert.notEqual(canvas.getObjectByName('hull').material.color.getHex(),0xffffff);canvas.userData.dispose();
 }
});

test('shield arc stays aligned to the physical field and optional movement freezes under reduced motion',()=>{
 const model=createRoleEnemy('shield'),field=model.userData.shield;
 const state={angle:.5,shieldAngle:.9,shieldActive:true,shieldRadius:9,shieldFlash:.2};
 model.userData.update(state,1,false);assert.ok(Math.abs(field.rotation.y+.4)<1e-8);assert.equal(field.scale.x,.75);
 assert.equal(field.visible,true);assert.notEqual(model.getObjectByName('moving').rotation.y,0);
 model.userData.update({...state,shieldActive:false},2,true);
 assert.equal(field.visible,false);assert.equal(model.getObjectByName('moving').rotation.y,0);model.userData.dispose();
});

test('bomber bay responds to the real source, and interceptor warning follows pass state',()=>{
 const plane=createRoleEnemy('bomber'),doors=plane.getObjectByName('moving'),state={id:12};
 const warning={kind:'bomb',sourceId:12,hit:false,age:.5,delay:2.6};
 plane.userData.update(state,1,true,[{...warning,sourceId:99}]);assert.equal(doors.position.y,0);
 plane.userData.update(state,1,true,[warning]);assert.ok(doors.position.y<0);
 plane.userData.update(state,1,true,[{...warning,age:2.6}]);assert.equal(doors.position.y,0);
 const interceptor=createInterceptor(),lamp=interceptor.getObjectByName('lamps').material;
 const pass={phase:'tell',direction:-1,bank:.3},enemy={angle:1,vy:-3,pass};
 interceptor.userData.update(enemy,0,true);assert.equal(lamp.color.getHex(),0xffffff);
 poseInterceptor(interceptor,enemy,true);assert.equal(interceptor.rotation.z,.3*.65);
 interceptor.userData.update({...enemy,pass:{...pass,phase:'disengage'}},0,true);assert.notEqual(lamp.color.getHex(),0xffffff);
 plane.userData.dispose();interceptor.userData.dispose();
});
