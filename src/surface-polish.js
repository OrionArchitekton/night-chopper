import * as THREE from 'three';
import { createEnvironmentArt } from './environment-art.js';
import { createWorldRemaster } from './world-remaster.js';
/** Cosmetic roof detail and wet-surface ripples; never contributes obstacles. */
export function createSurfacePolish(world,mission,{compatibility=false}={}){
 const root=new THREE.Group();root.name='GP01 surface treatments';const snow=mission.weather?.kind==='snow',wet=mission.weather?.kind==='rain',hot=['wildfire','volcano'].includes(mission.mapKind);
 const touched=new Set();world.group.traverse(o=>{for(const m of Array.isArray(o.material)?o.material:o.material?[o.material]:[]){if(!m.isMeshStandardMaterial||touched.has(m))continue;touched.add(m);if(m.userData.authoredPhysicalFinish||m.roughnessMap||m.metalnessMap)continue;m.roughness=wet?Math.max(.25,m.roughness*.68):snow?Math.max(.72,m.roughness):Math.max(.4,m.roughness);m.metalness=Math.min(m.metalness??0,wet?.32:.5);}});
 const geo=new THREE.BoxGeometry(1,1,1),mat=new THREE.MeshStandardMaterial({color:snow?'#e1edf0':hot?'#514b48':'#8b9b9e',roughness:snow?.88:.58,metalness:.18});
 const roofs=new THREE.InstancedMesh(geo,mat,48);roofs.castShadow=true;roofs.receiveShadow=true;root.add(roofs);const dummy=new THREE.Object3D();let n=0;
 const roofBuildings=[];
 for(const b of world.obstacles){if(n>=48)break;if(b.surface==='rock'||b.w<6||b.d<6||b.h<4)continue;roofBuildings.push(b);dummy.position.set(b.x+b.w*.2,b.h+.24,b.z);dummy.scale.set(Math.min(2,b.w*.2),.45,Math.min(2.5,b.d*.3));dummy.updateMatrix();roofs.setMatrixAt(n++,dummy.matrix);}
 roofs.count=n;roofs.instanceMatrix.needsUpdate=true;
 const rings=new THREE.InstancedMesh(new THREE.RingGeometry(.8,1,20),new THREE.MeshBasicMaterial({color:'#a8d8df',transparent:true,opacity:.19,side:THREE.DoubleSide,depthWrite:false}),24);rings.frustumCulled=false;root.add(rings);
 // Compatibility keeps exact [roofs, rings] children layout.
 let tankMesh=null,tankGeo=null,tankMat=null,fanMesh=null,fanGeo=null,fanMat=null,beaconMesh=null,beaconGeo=null,beaconMat=null;
 const fanPlacements=[];
 if(!compatibility&&roofBuildings.length){
  const tankCap=Math.min(18,roofBuildings.length);
  tankGeo=new THREE.CylinderGeometry(.68,.72,1.15,10);
  tankMat=new THREE.MeshStandardMaterial({color:snow?'#b8ccd4':hot?'#5e4d45':'#6b7e88',roughness:snow?.82:.52,metalness:.35});
  tankMesh=new THREE.InstancedMesh(tankGeo,tankMat,tankCap);tankMesh.name='rooftop-water-tanks';tankMesh.castShadow=true;tankMesh.receiveShadow=true;
  fanGeo=new THREE.CylinderGeometry(.62,.62,.16,8);
  fanMat=new THREE.MeshStandardMaterial({color:'#2c3d49',roughness:.45,metalness:.55});
  fanMesh=new THREE.InstancedMesh(fanGeo,fanMat,48);fanMesh.name='rooftop-hvac-fans';fanMesh.receiveShadow=true;
  beaconGeo=new THREE.OctahedronGeometry(.22,0);
  beaconMat=new THREE.MeshBasicMaterial({color:'#ff7652',toneMapped:false});
  beaconMesh=new THREE.InstancedMesh(beaconGeo,beaconMat,Math.min(16,roofBuildings.length));beaconMesh.name='rooftop-warning-spires';
  let tIdx=0,fIdx=0,bIdx=0;
  for(let i=0;i<roofBuildings.length;i++){
   const b=roofBuildings[i];
   dummy.position.set(b.x+b.w*.2,b.h+.52,b.z);dummy.rotation.set(0,0,0);dummy.scale.setScalar(Math.min(1.1,Math.min(b.w,b.d)*.11));dummy.updateMatrix();
   fanPlacements.push({x:dummy.position.x,y:dummy.position.y,z:dummy.position.z,s:dummy.scale.x,phase:i*.7});
   fanMesh.setMatrixAt(fIdx++,dummy.matrix);
   if(i%3===0&&tIdx<tankCap&&b.w>=8&&b.d>=8){
    dummy.position.set(b.x-b.w*.22,b.h+.65,b.z+b.d*.18);dummy.rotation.set(0,0,0);dummy.scale.setScalar(1);dummy.updateMatrix();
    tankMesh.setMatrixAt(tIdx++,dummy.matrix);
   }
   if(b.h>14&&bIdx<beaconMesh.count){
    dummy.position.set(b.x-b.w*.26,b.h+.85,b.z-b.d*.22);dummy.rotation.set(0,0,0);dummy.scale.setScalar(1);dummy.updateMatrix();
    beaconMesh.setMatrixAt(bIdx++,dummy.matrix);
   }
  }
  tankMesh.count=tIdx;tankMesh.instanceMatrix.needsUpdate=true;
  fanMesh.count=fIdx;fanMesh.instanceMatrix.needsUpdate=true;
  beaconMesh.count=bIdx;beaconMesh.instanceMatrix.needsUpdate=true;
  root.add(tankMesh,fanMesh,beaconMesh);
 }
 // Canvas2D lacks vertex-color shading. Keep its established GP01 scene intact.
 const environment=compatibility?null:createEnvironmentArt(world,mission);
 if(environment)root.add(environment);
 // The alpine material owns the optional mineral image. Foreground terrain
 // may borrow its ready map within this mission rather than load a second GPU
 // copy. Release borrowers before their owner when the mission is replaced.
 const mineralSource=environment?.children.map(mesh=>mesh.material).find(material=>material?.userData.alpineSurface);
 const remaster=compatibility?null:createWorldRemaster(world,mission,{mineralSource});
 if(remaster)root.add(remaster);
 const roads=(world.roads?.segments||[]).slice(0,24);let disposed=false;
 root.userData={update(time,settings){environment?.userData.update(settings);remaster?.userData.update(time,settings);const low=settings.quality==='low';roofs.count=low?Math.min(n,16):n;
 if(tankMesh){tankMesh.visible=!low;}
 if(fanMesh){fanMesh.visible=!low;if(!low&&!settings.reduceMotion&&fanPlacements.length){for(let i=0;i<fanPlacements.length;i++){const fp=fanPlacements[i];dummy.position.set(fp.x,fp.y,fp.z);dummy.rotation.set(0,time*3.2+fp.phase,0);dummy.scale.setScalar(fp.s);dummy.updateMatrix();fanMesh.setMatrixAt(i,dummy.matrix);}fanMesh.instanceMatrix.needsUpdate=true;}}
 if(beaconMesh){beaconMesh.visible=!low;}
 rings.visible=wet&&!settings.reduceMotion&&!low;rings.count=rings.visible?roads.length:0;
 if(rings.visible){for(let i=0;i<roads.length;i++){const r=roads[i],t=(time*.65+i*.618)%1;dummy.position.set((r.x1+r.x2)/2,1.13,(r.z1+r.z2)/2);dummy.rotation.set(-Math.PI/2,0,0);dummy.scale.setScalar(.25+t*1.8);dummy.updateMatrix();rings.setMatrixAt(i,dummy.matrix);}rings.instanceMatrix.needsUpdate=true;}},dispose(){if(disposed)return;disposed=true;remaster?.userData.dispose();environment?.userData.dispose();for(const m of [roofs,rings,tankMesh,fanMesh,beaconMesh])m?.dispose();for(const r of [geo,mat,rings.geometry,rings.material,tankGeo,tankMat,fanGeo,fanMat,beaconGeo,beaconMat])r?.dispose();root.removeFromParent();root.clear();}};
 root.userData.update(0,{quality:'high'});return root;
}
