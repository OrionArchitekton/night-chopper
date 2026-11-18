import * as THREE from 'three';
import { createEnvironmentArt } from './environment-art.js';
import { createWorldRemaster } from './world-remaster.js';
/** Cosmetic roof detail and wet-surface ripples; never contributes obstacles. */
export function createSurfacePolish(world,mission,{compatibility=false}={}){
 const root=new THREE.Group();root.name='GP01 surface treatments';const snow=mission.weather?.kind==='snow',wet=mission.weather?.kind==='rain',hot=['wildfire','volcano'].includes(mission.mapKind);
 const touched=new Set();world.group.traverse(o=>{for(const m of Array.isArray(o.material)?o.material:o.material?[o.material]:[]){if(!m.isMeshStandardMaterial||touched.has(m))continue;touched.add(m);if(m.userData.authoredPhysicalFinish||m.roughnessMap||m.metalnessMap)continue;m.roughness=wet?Math.max(.25,m.roughness*.68):snow?Math.max(.72,m.roughness):Math.max(.4,m.roughness);m.metalness=Math.min(m.metalness??0,wet?.32:.5);}});
 const geo=new THREE.BoxGeometry(1,1,1),mat=new THREE.MeshStandardMaterial({color:snow?'#e1edf0':hot?'#514b48':'#8b9b9e',roughness:snow?.88:.58,metalness:.18});
 const roofs=new THREE.InstancedMesh(geo,mat,48);roofs.castShadow=true;roofs.receiveShadow=true;root.add(roofs);const dummy=new THREE.Object3D();let n=0;
 for(const b of world.obstacles){if(n>=48)break;if(b.surface==='rock'||b.w<6||b.d<6||b.h<4)continue;dummy.position.set(b.x+b.w*.2,b.h+.24,b.z);dummy.scale.set(Math.min(2,b.w*.2),.45,Math.min(2.5,b.d*.3));dummy.updateMatrix();roofs.setMatrixAt(n++,dummy.matrix);}
 roofs.count=n;roofs.instanceMatrix.needsUpdate=true;
 const rings=new THREE.InstancedMesh(new THREE.RingGeometry(.8,1,20),new THREE.MeshBasicMaterial({color:'#a8d8df',transparent:true,opacity:.19,side:THREE.DoubleSide,depthWrite:false}),24);rings.frustumCulled=false;root.add(rings);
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
 root.userData={update(time,settings){environment?.userData.update(settings);remaster?.userData.update(time,settings);const low=settings.quality==='low';roofs.count=low?Math.min(n,16):n;rings.visible=wet&&!settings.reduceMotion&&!low;rings.count=rings.visible?roads.length:0;
 if(rings.visible){for(let i=0;i<roads.length;i++){const r=roads[i],t=(time*.65+i*.618)%1;dummy.position.set((r.x1+r.x2)/2,1.13,(r.z1+r.z2)/2);dummy.rotation.set(-Math.PI/2,0,0);dummy.scale.setScalar(.25+t*1.8);dummy.updateMatrix();rings.setMatrixAt(i,dummy.matrix);}rings.instanceMatrix.needsUpdate=true;}},dispose(){if(disposed)return;disposed=true;remaster?.userData.dispose();environment?.userData.dispose();roofs.dispose();rings.dispose();geo.dispose();mat.dispose();rings.geometry.dispose();rings.material.dispose();root.removeFromParent();root.clear();}};
 root.userData.update(0,{quality:'high'});return root;
}
