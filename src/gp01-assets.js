import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { finishFlightGlass, makeFlightReflection } from './flight-glazing.js';
import { finishBossMaterial } from './boss-finishes.js';
import { finishAirframePaint } from './airframe-finishes.js';
export const MODEL_KEYS=['helicopter-niko','helicopter-kyrie','airplane-niko','airplane-kyrie','boss-gunship','boss-storm','boss-interceptor'];
export const bossVisual=stage=>['gunship','interceptor','storm','gunship','storm','interceptor','storm','gunship','storm','interceptor'][stage]||'gunship';
const axis=new THREE.Vector3(0,1,0),spin=new THREE.Quaternion(),hitColor=new THREE.Color('#ffac78');
function disposeTree(root){const g=new Set(),m=new Set();root.traverse(o=>{if(o.geometry)g.add(o.geometry);for(const a of Array.isArray(o.material)?o.material:o.material?[o.material]:[])m.add(a);});g.forEach(x=>x.dispose());m.forEach(x=>x.dispose());}
/** Cache owns geometry/template materials. Each live visual owns only cloned materials. */
export class GP01Assets {
 constructor(load=url=>new GLTFLoader().loadAsync(url)){this.reflection=makeFlightReflection();this.load=load;this.pending=new Map();this.templates=new Map();this.disposed=false;this.failures=new Set();}
 get(key){if(!MODEL_KEYS.includes(key))return Promise.reject(new Error('Unknown GP01 model'));if(!this.pending.has(key))this.pending.set(key,this.load('/gp01/'+key+'.glb').then(g=>{if(this.disposed){disposeTree(g.scene);throw Error('Disposed GP01 cache');}this.templates.set(key,g.scene);return g.scene;}).catch(e=>{this.failures.add(key);return null;}));return this.pending.get(key);}
 preload(){return Promise.all(MODEL_KEYS.map(k=>this.get(k)));}
 create(key,fallback){
  const root=new THREE.Group(),visual=new THREE.Group();root.name='GP01 visual adapter';root.add(visual);visual.add(fallback);
  let dead=false,loaded=false,materials=[],rotors=[];const saved=[],bladeMats=[];
  root.userData={enemyType:key.startsWith('boss')?'boss':undefined,asset:key,status:'loading',visual,
   animate(time,reduced=false,damage=0,boost=false){
    if(!loaded){
      if(fallback.userData.rotor)fallback.userData.rotor.rotation.y=time*(boost?72:54);
      if(fallback.userData.tailRotor)fallback.userData.tailRotor.rotation.x=time*70;
      if(fallback.userData.propeller)fallback.userData.propeller.rotation.z=time*(boost?96:65);
      for(const bm of fallback.userData.bladeMaterials||[])bm.opacity=reduced?1:(boost?.42:.74);
      return;
    }
    for(const r of rotors){spin.setFromAxisAngle(axis,time*(reduced?12:r.speed*(boost?1.25:1)));r.node.quaternion.copy(r.rest).multiply(spin);}
    for(const bm of bladeMats)bm.opacity=reduced?1:(boost?.44:.78);
    for(let i=0;i<materials.length;i++){const m=materials[i];if(m.emissive){m.emissive.copy(saved[i]);if(damage>0)m.emissive.lerp(hitColor,.35);}}
   },
   dispose(){if(dead)return;dead=true;if(!loaded)fallback.userData.dispose?.();materials.forEach(m=>m.dispose());root.removeFromParent();visual.clear();root.clear();}
  };
  root.userData.ready=this.get(key).then(template=>{
   if(dead||!template){if(!dead)root.userData.status='fallback';return false;}
   const model=template.clone(true),clones=new Map();
   model.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;const convert=m=>{if(!clones.has(m)){const isGlass=m.userData?.previewSurfaceKind===5||/glass/i.test(m.name);const isPaint=!key.startsWith('boss')&&!isGlass&&m.isMeshStandardMaterial&&!m.isMeshPhysicalMaterial&&m.metalness<.55&&!(m.emissive?.getHex()>0);let n;if(isPaint){n=new THREE.MeshPhysicalMaterial({color:m.color,map:m.map,normalMap:m.normalMap,normalScale:m.normalScale,roughnessMap:m.roughnessMap,metalnessMap:m.metalnessMap,aoMap:m.aoMap,aoMapIntensity:m.aoMapIntensity,emissive:m.emissive,emissiveIntensity:m.emissiveIntensity,roughness:Math.max(.18,m.roughness),metalness:Math.min(.7,m.metalness),transparent:m.transparent,opacity:m.opacity,side:m.side,vertexColors:m.vertexColors,clearcoat:.68,clearcoatRoughness:.16,ior:1.5,reflectivity:.65});n.name=m.name;n.userData={...m.userData};}else{n=m.clone();n.roughness=Math.max(.18,n.roughness);n.metalness=Math.min(.7,n.metalness);}if(key.startsWith('boss'))finishBossMaterial(n,key,this.reflection);else if(n.userData.previewSurfaceKind===5||/glass/i.test(n.name)){n.roughness=.16;n.metalness=.35;finishFlightGlass(n,this.reflection);}else finishAirframePaint(n);clones.set(m,n);}return clones.get(m);};o.material=Array.isArray(o.material)?o.material.map(convert):convert(o.material);}
    if(/^(main-rotor|tail-rotor|propeller|boss-rotor)/.test(o.name))rotors.push({node:o,rest:o.quaternion.clone(),speed:/main|boss/.test(o.name)?48:65});
   });
   materials=[...clones.values()];materials.forEach(m=>saved.push(m.emissive?.clone()));
   // Art-only scale; root remains under the existing view transform and never enters simulation.
   const bounds=new THREE.Box3().setFromObject(model),size=bounds.getSize(new THREE.Vector3());
   model.scale.setScalar((key.startsWith('boss')?11:key.startsWith('airplane')?9:8.8)/Math.max(size.x,size.z));
   model.updateMatrixWorld(true);
   if(!key.startsWith('boss')){
     const wp=new THREE.Vector3();
     for(const r of rotors){
       if(!/^(main-rotor|propeller)/.test(r.node.name))continue;
       const isProp=r.node.name.startsWith('propeller');
       r.node.traverse(child=>{
         if(!child.isMesh)return;
         for(const mat of Array.isArray(child.material)?child.material:[child.material]){
           if(mat&&!bladeMats.includes(mat)){mat.transparent=true;bladeMats.push(mat);}
         }
       });
       if(!root.userData.blurMount){
         const box=new THREE.Box3().setFromObject(r.node),sz=box.getSize(new THREE.Vector3());
         const rad=Math.max(.35,Math.min(isProp?1.35:3.9,Math.max(sz.x,sz.z)*.48));
         r.node.getWorldPosition(wp);
         visual.worldToLocal(wp);
         root.userData.blurMount={pos:[wp.x,wp.y,wp.z],rad,isProp};
       }
     }
   }
   fallback.userData.dispose?.();visual.remove(fallback);visual.add(model);loaded=true;root.userData.status='ready';root.userData.model=model;root.userData.rotorNodes=rotors;return true;
  });return root;
 }
 dispose(){if(this.disposed)return;this.disposed=true;this.templates.forEach(disposeTree);this.templates.clear();this.pending.clear();}
}
