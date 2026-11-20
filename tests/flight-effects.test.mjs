import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { MISSIONS } from '../src/config.js';
import { createFlightEffects } from '../src/flight-effects.js';
import { SoftwareRenderer } from '../src/software-renderer.js';

function fixture(stage=0,aircraft='airplane'){
  const mission=MISSIONS[stage],world={obstacles:mission.sites.filter(s=>!s.platform).map(s=>({x:s.x,z:s.z,w:13.3,d:13.3,h:s.y}))};
  const game={aircraft,speed:31,player:{x:0,y:18,z:0,vx:0,vz:-31,angle:0,bank:.4,boosting:false}};
  const model=new THREE.Group();model.position.set(0,18,0);model.rotation.set(0,0,-.4,'YXZ');
  const group=createFlightEffects();group.userData.setWorld(mission,world);
  return {group,game,model,world};
}
function advance(f,time,quality='high'){
  const p=f.game.player;p.x+=p.vx/60;p.z+=p.vz/60;f.model.position.set(p.x,p.y,p.z);
  f.group.userData.update(f.game,f.model,time,1/60,{quality});
}
function matrices(mesh){return Array.from(mesh.instanceMatrix.array);}
function finite(group){group.traverse(m=>{if(m.instanceMatrix)assert.ok(matrices(m).every(Number.isFinite));});}

test('wingtip ribbons follow banked flight, strengthen with boost, and use a fixed bounded pool',()=>{
  const f=fixture(),{trails}=f.group.userData,array=trails.instanceMatrix.array;
  for(let i=0;i<180;i++)advance(f,i/60);
  assert.ok(trails.count>10&&trails.count<=44);
  const matrix=new THREE.Matrix4(),heights=[];
  for(let i=0;i<trails.count;i++){trails.getMatrixAt(i,matrix);heights.push(matrix.elements[13]);assert.ok(Math.hypot(matrix.elements[12]-f.game.player.x,matrix.elements[14]-f.game.player.z)<28);}
  assert.ok(Math.max(...heights)-Math.min(...heights)>2,'banking separates the visible wingtip trails vertically');
  const opacity=trails.material.opacity;f.game.player.boosting=true;advance(f,3.1);
  assert.ok(trails.material.opacity>opacity,'boost gives a visible, restrained airflow cue');
  for(let i=190;i<390;i++)advance(f,i/60,'low');
  assert.ok(trails.count<=20,'Performance lowers the ribbon segment budget');
  assert.equal(trails.instanceMatrix.array,array,'quality changes reuse the original GPU buffer');
  assert.equal(f.group.children.length,4);finite(f.group);f.group.userData.dispose();
});

test('airflow freezes when paused, resets across teleports, and switches off for Reduce motion',()=>{
  const f=fixture(),api=f.group.userData;
  for(let i=0;i<120;i++)advance(f,i/60);
  const frozen=matrices(api.trails),version=api.trails.instanceMatrix.version;
  api.update(f.game,f.model,119/60,0,{quality:'high'});
  assert.deepEqual(matrices(api.trails),frozen);assert.equal(api.trails.instanceMatrix.version,version,'pause does not upload unchanged effects');
  f.game.player.x+=80;f.model.position.x=f.game.player.x;api.update(f.game,f.model,2.1,1/60,{quality:'high'});
  assert.equal(api.trails.count,0,'respawning must not draw a ribbon across the map');
  api.update(f.game,f.model,2.2,1/60,{quality:'high',reduceMotion:true});
  assert.equal(f.group.visible,false);assert.equal(api.trails.count+api.wash.count+api.drift.count,0);
  api.dispose();
});

test('helicopter downwash changes from water ripples to rooftop snow and stays inside the surface',()=>{
  const water=fixture(0,'helicopter'),p=water.game.player;
  Object.assign(p,{x:70,z:44,vx:0,vz:0,bank:0});water.model.position.set(p.x,18,p.z);
  water.group.userData.update(water.game,water.model,10,1/60,{quality:'high'});
  assert.equal(water.group.userData.wash.count,12);assert.equal(water.group.userData.drift.count,0);
  water.group.userData.update(water.game,water.model,10,0,{quality:'low'});assert.equal(water.group.userData.wash.count,6);finite(water.group);water.group.userData.dispose();
  const snow=fixture(4,'helicopter'),q=snow.game.player,api=snow.group.userData;
  Object.assign(q,{x:-69,z:-49,vx:0,vz:0,bank:0});snow.model.position.set(q.x,18,q.z);
  api.update(snow.game,snow.model,10,1/60,{quality:'high'});assert.equal(api.drift.count,20);
  const matrix=new THREE.Matrix4();
  for(let i=0;i<api.drift.count;i++){api.drift.getMatrixAt(i,matrix);assert.ok(matrix.elements[13]>=9.1,'snow lifts from the rescue roof');assert.ok(Math.abs(matrix.elements[12]-q.x)<6.4&&Math.abs(matrix.elements[14]-q.z)<6.4);}
  api.update(snow.game,snow.model,10,0,{quality:'low'});assert.equal(api.drift.count,6);
  q.x+=6.3;snow.model.position.x=q.x;api.update(snow.game,snow.model,10.1,1/60,{quality:'high'});
  assert.equal(api.wash.count+api.drift.count,0,'roof-edge effects must not float beyond the building');finite(snow.group);api.dispose();
});

test('pooled effects render through the compatibility path and release every owned resource once',()=>{
  const f=fixture();for(let i=0;i<120;i++)advance(f,i/60);
  const draw=(...values)=>assert.ok(values.every(Number.isFinite));
  const context={setTransform:draw,fillRect:draw,moveTo:draw,lineTo:draw,beginPath(){},closePath(){},fill(){},stroke(){},createLinearGradient(...values){draw(...values);return {addColorStop(){}};}};
  const canvas={width:800,height:600,clientWidth:800,clientHeight:600,style:{},getContext:()=>context};
  const renderer=new SoftwareRenderer(canvas),scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(47,4/3,.2,700),unrelated=new THREE.Group();
  scene.background=new THREE.Color('#132438');scene.add(f.group,unrelated);camera.position.set(f.game.player.x+15,68,f.game.player.z+44);camera.lookAt(f.game.player.x,18,f.game.player.z+6);
  renderer.render(scene,camera);assert.ok(renderer.info.render.triangles>0,'ribbons remain ordinary visible mesh geometry in compatibility rendering');
  const resources=[];f.group.traverse(m=>{if(m.isInstancedMesh)resources.push(m,m.geometry,m.material);});
  const counts=new Map(resources.map(r=>[r,0]));for(const r of resources)r.addEventListener('dispose',()=>counts.set(r,counts.get(r)+1));
  f.group.userData.dispose();f.group.userData.dispose();f.group.userData.update(f.game,f.model,4,1/60,{});
  assert.ok([...counts.values()].every(n=>n===1));assert.equal(scene.children.length,1);assert.equal(scene.children[0],unrelated);renderer.dispose();
});
