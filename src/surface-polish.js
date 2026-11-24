import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createEnvironmentArt } from './environment-art.js';
import { createWorldRemaster } from './world-remaster.js';
import { bindAtlasSidecarPbr } from './atlas-pbr.js';

const ATLAS_ROOFTOP_KEYS = new Set(['roof-hvac', 'roof-tank', 'roof-penthouse', 'roof-dish']);

function extractPrimaryMesh(root) {
 let found = null;
 root?.traverse?.(o => { if (!found && o.isMesh && o.geometry) found = o; });
 return found;
}

function upgradeInstancedRooftopProp(mesh, propKey, { loader, isDisposed, onCleanup } = {}) {
 if (!mesh || !ATLAS_ROOFTOP_KEYS.has(propKey)) return Promise.resolve(false);
 if (!loader && typeof Image === 'undefined') return Promise.resolve(false);
 const url = `/atlas/props/${propKey}.glb`;
 let loadPromise;
 try {
  if (typeof loader === 'function') loadPromise = Promise.resolve(loader(url));
  else if (typeof loader?.loadAsync === 'function') loadPromise = Promise.resolve(loader.loadAsync(url));
  else if (typeof loader?.load === 'function') loadPromise = new Promise((res, rej) => loader.load(url, res, undefined, rej));
  else loadPromise = new GLTFLoader().loadAsync(url);
 } catch (err) {
  loadPromise = Promise.reject(err);
 }
 return loadPromise.then(gltf => {
  const scene = gltf?.scene || gltf;
  const srcMesh = extractPrimaryMesh(scene);
  if (!srcMesh || isDisposed?.()) {
   scene?.traverse?.(o => {
    o.geometry?.dispose?.();
    for (const m of Array.isArray(o.material) ? o.material : o.material ? [o.material] : []) m.dispose?.();
   });
   return false;
  }
  const clonedGeo = srcMesh.geometry.clone();
  const baseMat = Array.isArray(srcMesh.material) ? srcMesh.material[0] : srcMesh.material;
  const clonedMat = baseMat?.clone ? baseMat.clone() : null;
  scene.traverse(o => {
   o.geometry?.dispose?.();
   for (const m of Array.isArray(o.material) ? o.material : o.material ? [o.material] : []) m.dispose?.();
  });
  if (!clonedMat) {
   clonedGeo.dispose();
   return false;
  }
  const unbindPbr = clonedMat.userData?.atlasPbr ? bindAtlasSidecarPbr(clonedMat, isDisposed) : null;
  mesh.geometry = clonedGeo;
  mesh.material = clonedMat;
  mesh.userData = mesh.userData || {};
  mesh.userData.atlasPropKey = propKey;
  mesh.userData.atlasStatus = 'ready';
  onCleanup?.(() => {
   unbindPbr?.();
   clonedGeo.dispose();
   clonedMat.dispose();
  });
  return true;
 }).catch(() => false);
}

/** Cosmetic roof detail and wet-surface ripples; never contributes obstacles. */
export function createSurfacePolish(world,mission,{compatibility=false,loader}={}){
 const root=new THREE.Group();root.name='GP01 surface treatments';const snow=mission.weather?.kind==='snow',wet=mission.weather?.kind==='rain',hot=['wildfire','volcano'].includes(mission.mapKind);
 const touched=new Set();world.group.traverse(o=>{for(const m of Array.isArray(o.material)?o.material:o.material?[o.material]:[]){if(!m.isMeshStandardMaterial||touched.has(m))continue;touched.add(m);if(m.userData.authoredPhysicalFinish||m.roughnessMap||m.metalnessMap)continue;m.roughness=wet?Math.max(.25,m.roughness*.68):snow?Math.max(.72,m.roughness):Math.max(.4,m.roughness);m.metalness=Math.min(m.metalness??0,wet?.32:.5);}});
 const geo=new THREE.BoxGeometry(1,1,1),mat=new THREE.MeshStandardMaterial({color:snow?'#e1edf0':hot?'#514b48':'#8b9b9e',roughness:snow?.88:.58,metalness:.18});
 const roofs=new THREE.InstancedMesh(geo,mat,48);roofs.castShadow=true;roofs.receiveShadow=true;root.add(roofs);const dummy=new THREE.Object3D();let n=0;
 const roofBuildings=[];
 for(const b of world.obstacles){if(n>=48)break;if(b.surface==='rock'||b.w<6||b.d<6||b.h<4)continue;roofBuildings.push(b);dummy.position.set(b.x+b.w*.2,b.h+.24,b.z);dummy.scale.set(Math.min(2,b.w*.2),.45,Math.min(2.5,b.d*.3));dummy.updateMatrix();roofs.setMatrixAt(n++,dummy.matrix);}
 roofs.count=n;roofs.instanceMatrix.needsUpdate=true;
 const rings=new THREE.InstancedMesh(new THREE.RingGeometry(.8,1,20),new THREE.MeshBasicMaterial({color:'#a8d8df',transparent:true,opacity:.19,side:THREE.DoubleSide,depthWrite:false,forceSinglePass:true}),24);rings.frustumCulled=false;root.add(rings);
 // Compatibility keeps exact [roofs, rings] children layout.
 let tankMesh=null,tankGeo=null,tankMat=null,fanMesh=null,fanGeo=null,fanMat=null,beaconMesh=null,beaconGeo=null,beaconMat=null;
 let pentMesh=null,pentGeo=null,pentMat=null,dishMesh=null,dishGeo=null,dishMat=null,skyMesh=null,skyGeo=null,skyMat=null;
 let contactMesh=null,contactGeo=null,contactMat=null,contactAlphaTex=null;
 const fanPlacements=[],beaconPlacements=[],dishPlacements=[];
 const beaconColor=new THREE.Color();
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
  pentGeo=new THREE.BoxGeometry(1,1,1);
  pentMat=new THREE.MeshStandardMaterial({color:snow?'#cadbe2':hot?'#544845':'#5d707b',roughness:snow?.8:.58,metalness:.22});
  pentMesh=new THREE.InstancedMesh(pentGeo,pentMat,Math.min(24,roofBuildings.length));pentMesh.name='rooftop-penthouses';pentMesh.castShadow=true;pentMesh.receiveShadow=true;
  dishGeo=new THREE.ConeGeometry(.55,.32,10,1,true);
  dishMat=new THREE.MeshStandardMaterial({color:'#cfdbe2',roughness:.38,metalness:.48,side:THREE.DoubleSide});
  dishMesh=new THREE.InstancedMesh(dishGeo,dishMat,Math.min(20,roofBuildings.length));dishMesh.name='rooftop-comms-dishes';
  skyGeo=new THREE.BoxGeometry(1,.18,1);
  skyMat=new THREE.MeshStandardMaterial({color:wet?'#1e4254':hot?'#3a3842':'#28556c',roughness:.14,metalness:.68,emissive:hot?'#2a1812':'#0e2836',emissiveIntensity:.35});
  skyMesh=new THREE.InstancedMesh(skyGeo,skyMat,Math.min(24,roofBuildings.length));skyMesh.name='rooftop-skylights';skyMesh.receiveShadow=true;
  const aoSize=48,aoBytes=new Uint8Array(aoSize*aoSize*4);
  for(let y=0;y<aoSize;y++){
   const v=Math.abs(((y+.5)/aoSize)*2-1);
   for(let x=0;x<aoSize;x++){
    const u=Math.abs(((x+.5)/aoSize)*2-1);
    const edge=Math.max(u,v);
    const fade=Math.max(0,1-Math.max(0,(edge-.48)/.52));
    const radial=Math.max(0,1-Math.min(1,Math.hypot(u,v)*.88));
    const alpha=Math.round(Math.pow(fade*fade*(.45+.55*radial),.9)*255);
    const k=(y*aoSize+x)*4;
    aoBytes[k]=255;aoBytes[k+1]=255;aoBytes[k+2]=255;aoBytes[k+3]=alpha;
   }
  }
  contactAlphaTex=new THREE.DataTexture(aoBytes,aoSize,aoSize,THREE.RGBAFormat);
  contactAlphaTex.wrapS=THREE.ClampToEdgeWrapping;contactAlphaTex.wrapT=THREE.ClampToEdgeWrapping;
  contactAlphaTex.magFilter=THREE.LinearFilter;contactAlphaTex.minFilter=THREE.LinearFilter;contactAlphaTex.needsUpdate=true;
  contactGeo=new THREE.PlaneGeometry(1,1);contactGeo.rotateX(-Math.PI/2);
  contactMat=new THREE.MeshBasicMaterial({color:'#050d16',alphaMap:contactAlphaTex,transparent:true,opacity:snow?.15:.24,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
  contactMesh=new THREE.InstancedMesh(contactGeo,contactMat,roofBuildings.length);contactMesh.name='building-contact-ao';contactMesh.renderOrder=1;
  let tIdx=0,fIdx=0,bIdx=0,pIdx=0,dIdx=0,sIdx=0,cIdx=0;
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
    beaconPlacements.push({x:dummy.position.x,y:dummy.position.y,z:dummy.position.z,phase:i*.95});
    beaconMesh.setColorAt(bIdx,beaconColor.set('#ff6a45'));
    beaconMesh.setMatrixAt(bIdx++,dummy.matrix);
   }
   if(i%2===0&&pIdx<pentMesh.count&&b.w>=8&&b.d>=8){
    const pw=Math.min(3.2,b.w*.28),pd=Math.min(2.8,b.d*.26),ph=1.15+(i%3)*.32;
    dummy.position.set(b.x-b.w*.16,b.h+ph*.5,b.z-b.d*.14);dummy.rotation.set(0,0,0);dummy.scale.set(pw,ph,pd);dummy.updateMatrix();
    pentMesh.setMatrixAt(pIdx++,dummy.matrix);
   }
   if(i%2===1&&dIdx<dishMesh.count&&b.w>=7&&b.d>=7){
    const baseYaw=(i*1.3)%6.28,ds=.85+(i%3)*.18;
    dummy.position.set(b.x+b.w*.24,b.h+.62,b.z-b.d*.22);dummy.rotation.set(-.58,baseYaw,0);dummy.scale.setScalar(ds);dummy.updateMatrix();
    dishPlacements.push({x:dummy.position.x,y:dummy.position.y,z:dummy.position.z,yaw:baseYaw,s:ds,phase:i*.8});
    dishMesh.setMatrixAt(dIdx++,dummy.matrix);
   }
   if(i%2===1&&sIdx<skyMesh.count&&b.w>=9&&b.d>=9){
    dummy.position.set(b.x-b.w*.08,b.h+.14,b.z+b.d*.16);dummy.rotation.set(0,0,0);dummy.scale.set(Math.min(3.4,b.w*.3),1,Math.min(2.4,b.d*.24));dummy.updateMatrix();
    skyMesh.setMatrixAt(sIdx++,dummy.matrix);
   }
   if(b.h>=5&&(b.bottom??0)<=1.5){
    dummy.position.set(b.x,1.14,b.z);dummy.rotation.set(0,0,0);dummy.scale.set(b.w+1.8,1,b.d+1.8);dummy.updateMatrix();
    contactMesh.setMatrixAt(cIdx++,dummy.matrix);
   }
  }
  tankMesh.count=tIdx;tankMesh.instanceMatrix.needsUpdate=true;
  fanMesh.count=fIdx;fanMesh.instanceMatrix.needsUpdate=true;
  beaconMesh.count=bIdx;beaconMesh.instanceMatrix.needsUpdate=true;
  pentMesh.count=pIdx;pentMesh.instanceMatrix.needsUpdate=true;
  dishMesh.count=dIdx;dishMesh.instanceMatrix.needsUpdate=true;
  skyMesh.count=sIdx;skyMesh.instanceMatrix.needsUpdate=true;
  contactMesh.count=cIdx;contactMesh.instanceMatrix.needsUpdate=true;
  root.add(tankMesh,fanMesh,beaconMesh,pentMesh,dishMesh,skyMesh,contactMesh);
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
 const atlasCleanups=[];
 const rooftopUpgrades=[];
 if(!compatibility&&roofBuildings.length){
  const opts={loader,isDisposed:()=>disposed,onCleanup:fn=>atlasCleanups.push(fn)};
  rooftopUpgrades.push(
   upgradeInstancedRooftopProp(roofs,'roof-hvac',opts),
   upgradeInstancedRooftopProp(tankMesh,'roof-tank',opts),
   upgradeInstancedRooftopProp(pentMesh,'roof-penthouse',opts),
   upgradeInstancedRooftopProp(dishMesh,'roof-dish',opts)
  );
 }
 root.userData={rooftopReady:Promise.all(rooftopUpgrades),update(time,settings){environment?.userData.update(settings);remaster?.userData.update(time,settings);const low=settings.quality==='low';roofs.count=low?Math.min(n,16):n;
 if(tankMesh){tankMesh.visible=!low;}
 if(fanMesh){fanMesh.visible=!low;if(!low&&!settings.reduceMotion&&fanPlacements.length){for(let i=0;i<fanPlacements.length;i++){const fp=fanPlacements[i];dummy.position.set(fp.x,fp.y,fp.z);dummy.rotation.set(0,time*3.2+fp.phase,0);dummy.scale.setScalar(fp.s);dummy.updateMatrix();fanMesh.setMatrixAt(i,dummy.matrix);}fanMesh.instanceMatrix.needsUpdate=true;}}
  if(beaconMesh){beaconMesh.visible=!low&&beaconPlacements.length>0;if(beaconMesh.visible&&!settings.reduceMotion){for(let i=0;i<beaconPlacements.length;i++){const bp=beaconPlacements[i],flash=Math.pow(.5+.5*Math.sin(time*3.6+bp.phase),3);beaconColor.setRGB(.38+flash*.95,.12+flash*.36,.08+flash*.16);beaconMesh.setColorAt(i,beaconColor);dummy.position.set(bp.x,bp.y,bp.z);dummy.rotation.set(0,time*.9+bp.phase,0);dummy.scale.setScalar(.75+flash*.48);dummy.updateMatrix();beaconMesh.setMatrixAt(i,dummy.matrix);}beaconMesh.instanceMatrix.needsUpdate=true;if(beaconMesh.instanceColor)beaconMesh.instanceColor.needsUpdate=true;}}
  if(pentMesh){pentMesh.visible=!low;}
  if(dishMesh){dishMesh.visible=!low;if(!low&&!settings.reduceMotion&&dishPlacements.length){for(let i=0;i<dishPlacements.length;i++){const dp=dishPlacements[i];dummy.position.set(dp.x,dp.y,dp.z);dummy.rotation.set(-.58+.08*Math.sin(time*.55+dp.phase),dp.yaw+Math.sin(time*.42+dp.phase)*.45,0);dummy.scale.setScalar(dp.s);dummy.updateMatrix();dishMesh.setMatrixAt(i,dummy.matrix);}dishMesh.instanceMatrix.needsUpdate=true;}}
  if(skyMesh){skyMesh.visible=!low;}
 if(contactMesh){contactMesh.visible=!low;}
 rings.visible=wet&&!settings.reduceMotion&&!low;rings.count=rings.visible?roads.length:0;
 if(rings.visible){for(let i=0;i<roads.length;i++){const r=roads[i],t=(time*.65+i*.618)%1;dummy.position.set((r.x1+r.x2)/2,1.13,(r.z1+r.z2)/2);dummy.rotation.set(-Math.PI/2,0,0);dummy.scale.setScalar(.25+t*1.8);dummy.updateMatrix();rings.setMatrixAt(i,dummy.matrix);}rings.instanceMatrix.needsUpdate=true;}},dispose(){if(disposed)return;disposed=true;for(const fn of atlasCleanups)fn();atlasCleanups.length=0;remaster?.userData.dispose();environment?.userData.dispose();for(const m of [roofs,rings,tankMesh,fanMesh,beaconMesh,pentMesh,dishMesh,skyMesh,contactMesh])m?.dispose();for(const r of [geo,mat,rings.geometry,rings.material,tankGeo,tankMat,fanGeo,fanMat,beaconGeo,beaconMat,pentGeo,pentMat,dishGeo,dishMat,skyGeo,skyMat,contactGeo,contactMat,contactAlphaTex])r?.dispose();root.removeFromParent();root.clear();}};
 root.userData.update(0,{quality:'high'});return root;
}
