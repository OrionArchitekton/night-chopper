import { fitFloodBoat } from './carrier-pump-art.js';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { hasWorkingDeck, buildWorkingVehicle } from './moving-rescue-vehicles.js';
import { createOrdinaryAirframe } from './ordinary-airframes.js';
import { finishes } from './batched-finish.js';
import { createDrone } from './world.js';
import { bindAtlasSidecarPbr } from './atlas-pbr.js';
const TAU=Math.PI*2,UP=new THREE.Vector3(0,1,0);
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
let sharedWispyCloudTex = null;
function getWispyCloudTexture() {
 if (sharedWispyCloudTex) return sharedWispyCloudTex;
 const size = 64;
 const data = new Uint8Array(size * size * 4);
 const hash = (x, y) => {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
 };
 const vnoise = (x, y) => {
  const ix = Math.floor(x), iy = Math.floor(y);
  const fx = x - ix, fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
  const a = hash(ix, iy), b = hash(ix + 1, iy), c = hash(ix, iy + 1), d = hash(ix + 1, iy + 1);
  return (a + (b - a) * ux) * (1 - uy) + (c + (d - c) * ux) * uy;
 };
 for (let y = 0; y < size; y++) {
  for (let x = 0; x < size; x++) {
   const u = (x / (size - 1)) * 2 - 1;
   const v = (y / (size - 1)) * 2 - 1;
   const r = Math.hypot(u * 0.92, v * 1.12);
   const fbm = vnoise(u * 2.4 + 4.1, v * 2.4 + 2.7) * 0.56
    + vnoise(u * 4.9 + 9.3, v * 4.9 + 6.2) * 0.30
    + vnoise(u * 9.5 + 1.8, v * 9.5 + 8.4) * 0.14;
   const radial = Math.max(0, 1 - r);
   const mask = Math.max(0, Math.min(1, (radial * radial * (3 - 2 * radial)) * (0.58 + fbm * 0.85) - 0.08));
   const shade = Math.round((0.76 + 0.24 * (0.5 - v * 0.5) * (0.65 + fbm * 0.35)) * 255);
   const idx = (y * size + x) * 4;
   data[idx] = shade;
   data[idx + 1] = shade;
   data[idx + 2] = Math.min(255, shade + 6);
   data[idx + 3] = Math.round(mask * 255);
  }
 }
 const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
 tex.colorSpace = THREE.SRGBColorSpace;
 tex.needsUpdate = true;
 sharedWispyCloudTex = tex;
 return tex;
}

const ATLAS_FLEET_KEYS = new Set(['fleet-cutter', 'fleet-train', 'fleet-tender', 'fleet-telar']);
const ATLAS_ENEMY_KEYS = new Set(['enemy-interceptor', 'enemy-gunship', 'enemy-drone', 'enemy-flak', 'enemy-jammer', 'enemy-dropship', 'enemy-pylon']);
export const FLEET_METRIC_SPECS = Object.freeze({
 'fleet-cutter': Object.freeze({ targetLengthM: 24.0 }),
 'fleet-train': Object.freeze({ targetLengthM: 18.0 }),
 'fleet-tender': Object.freeze({ targetLengthM: 11.5 }),
 'fleet-telar': Object.freeze({ targetLengthM: 9.2 }),
});
const DEFAULT_FLEET_CACHE = new Map();
const CUSTOM_FLEET_CACHES = new WeakMap();
let sharedMeshoptLoader = null;

export function getSharedMeshoptGltfLoader() {
 if (!sharedMeshoptLoader) {
  sharedMeshoptLoader = new GLTFLoader();
  if (MeshoptDecoder) {
   sharedMeshoptLoader.setMeshoptDecoder(MeshoptDecoder);
  }
 }
 return sharedMeshoptLoader;
}

function getFleetCache(loader) {
 if (!loader) return DEFAULT_FLEET_CACHE;
 let cache = CUSTOM_FLEET_CACHES.get(loader);
 if (!cache) {
  cache = new Map();
  CUSTOM_FLEET_CACHES.set(loader, cache);
 }
 return cache;
}

function disposeFleetTree(root) {
 if (!root) return;
 const geometries = new Set();
 const materials = new Set();
 const textures = new Set();
 root.traverse(o => {
  if (o.isInstancedMesh) o.dispose();
  if (o.geometry) geometries.add(o.geometry);
  for (const m of Array.isArray(o.material) ? o.material : o.material ? [o.material] : []) {
   materials.add(m);
   for (const val of Object.values(m)) if (val?.isTexture) textures.add(val);
  }
 });
 textures.forEach(t => t.dispose());
 geometries.forEach(g => g.dispose());
 materials.forEach(m => m.dispose());
}

export function attachAtlasFleetModel(group, fleetKey, { loader, quality = 'high', preserve = [], basePath = '/atlas/fleet', metricScale = false } = {}) {
 const validKey = basePath === '/atlas/enemies' ? ATLAS_ENEMY_KEYS.has(fleetKey) : ATLAS_FLEET_KEYS.has(fleetKey);
 if (!group || !validKey || quality === 'low') {
  return Promise.resolve(false);
 }
 if (!loader && typeof Image === 'undefined') {
  return Promise.resolve(false);
 }

 const preserveSet = new Set(preserve);
 const proceduralChildren = [...group.children].filter(c => !preserveSet.has(c) && !c.userData?.isAtlasModel);
 const cache = getFleetCache(loader);
 let entry = cache.get(fleetKey);
 if (!entry) {
  const url = `${basePath}/${fleetKey}.glb`;
  const newEntry = { refs: 0, template: null, settled: false, promise: null };
  const invokeLoad = () => {
   try {
    if (typeof loader === 'function') return Promise.resolve(loader(url));
    if (typeof loader?.loadAsync === 'function') return Promise.resolve(loader.loadAsync(url));
    if (typeof loader?.load === 'function') return new Promise((resolve, reject) => loader.load(url, resolve, undefined, reject));
    return getSharedMeshoptGltfLoader().loadAsync(url);
   } catch (err) {
    return Promise.reject(err);
   }
  };
  newEntry.promise = invokeLoad()
   .then(gltf => {
    newEntry.settled = true;
    if (!gltf?.scene) {
     if (cache.get(fleetKey) === newEntry) cache.delete(fleetKey);
     return null;
    }
    if (newEntry.refs <= 0) {
     disposeFleetTree(gltf.scene);
     if (cache.get(fleetKey) === newEntry) cache.delete(fleetKey);
     return null;
    }
    newEntry.template = gltf.scene;
    return newEntry.template;
   })
   .catch(() => {
    newEntry.settled = true;
    if (cache.get(fleetKey) === newEntry) cache.delete(fleetKey);
    return null;
   });
  entry = newEntry;
  cache.set(fleetKey, entry);
 }
 entry.refs++;

 let dead = false;
 let released = false;
 let mountedModel = null;
 let clonedMaterials = [];
 let pbrUnbinders = [];
 let savedVisibility = null;
 const prevDispose = group.userData?.dispose;
 group.userData = group.userData || {};
 group.userData.atlasKey = fleetKey;
 group.userData.atlasStatus = 'loading';

 const releaseRef = () => {
  if (released) return;
  released = true;
  entry.refs = Math.max(0, entry.refs - 1);
  if (entry.refs === 0 && entry.settled) {
   if (entry.template) {
    disposeFleetTree(entry.template);
    entry.template = null;
   }
   if (cache.get(fleetKey) === entry) cache.delete(fleetKey);
  }
 };

 group.userData.dispose = () => {
  if (dead) return;
  dead = true;
  if (mountedModel) {
   mountedModel.removeFromParent();
   mountedModel = null;
  }
  for (const unbind of pbrUnbinders) unbind?.();
  pbrUnbinders = [];
  for (const m of clonedMaterials) m.dispose();
  clonedMaterials = [];
  releaseRef();
  prevDispose?.();
 };

 return entry.promise.then(template => {
  if (dead || !template) {
   if (!dead) group.userData.atlasStatus = 'fallback';
   releaseRef();
   return false;
  }
  try {
   const model = template.clone(true);
   model.name = 'atlas-' + fleetKey;
   model.userData.isAtlasModel = true;
   const matClones = new Map();
   model.traverse(o => {
    if (!o.isMesh) return;
    o.castShadow = true;
    o.receiveShadow = true;
    const cloneMat = m => {
     if (!m) return m;
     if (!matClones.has(m)) matClones.set(m, m.clone());
     return matClones.get(m);
    };
    if (Array.isArray(o.material)) o.material = o.material.map(cloneMat);
    else if (o.material) o.material = cloneMat(o.material);
   });
   clonedMaterials = [...matClones.values()];
   for (const mat of clonedMaterials) {
    if (mat.userData?.atlasPbr) {
     const unbind = bindAtlasSidecarPbr(mat, () => dead);
     if (unbind) pbrUnbinders.push(unbind);
    }
   }
   savedVisibility = proceduralChildren.map(c => [c, c.visible]);
   for (const [child] of savedVisibility) child.visible = false;
   if (metricScale && FLEET_METRIC_SPECS[fleetKey]) {
    model.updateMatrixWorld(true);
    const rawSize = new THREE.Box3().setFromObject(model).getSize(new THREE.Vector3());
    const rawLen = Math.max(rawSize.x, rawSize.z);
    if (rawLen > 0.05) {
     model.scale.multiplyScalar(FLEET_METRIC_SPECS[fleetKey].targetLengthM / rawLen);
    }
   }
   group.add(model);
   mountedModel = model;
   group.userData.atlasModel = model;
   group.userData.atlasStatus = 'ready';
   const radarNode = model.getObjectByName('sam-radar') || model.getObjectByName('radar');
   if (radarNode) group.userData.atlasRadar = radarNode;
   return true;
  } catch {
   if (savedVisibility) {
    for (const [child, vis] of savedVisibility) child.visible = vis;
    savedVisibility = null;
   }
   for (const unbind of pbrUnbinders) unbind?.();
   pbrUnbinders = [];
   for (const m of clonedMaterials) m.dispose();
   clonedMaterials = [];
   if (!dead) group.userData.atlasStatus = 'fallback';
   releaseRef();
   return false;
  }
 });
}

export function attachAtlasEnemyModel(group, enemyKey, options = {}) {
 return attachAtlasFleetModel(group, enemyKey, { ...options, basePath: '/atlas/enemies' });
}

// Each factory owns its resources. Repeated static parts are instanced.
function kit(name){
 const root=new THREE.Group();root.name=name;
 const geometries=new Set(),materials=new Set(),cache=new Map();
 const geometry=(key,make)=>{if(!cache.has(key))cache.set(key,make());return cache.get(key);};
 const paint=(color,emissive=0,[roughness,metalness]=[.5,.2])=>{const m=new THREE.MeshStandardMaterial({color,roughness,metalness,flatShading:true,...(emissive?{emissive:color,emissiveIntensity:emissive}:{})});materials.add(m);return m;};
 const light=(color,opacity=1)=>{const m=new THREE.MeshBasicMaterial({color,transparent:opacity<1,opacity,side:THREE.DoubleSide,depthWrite:opacity===1,forceSinglePass:true});materials.add(m);return m;};
 function mesh(g,m,p=[0,0,0],s=[1,1,1],r=[0,0,0],parent=root){const o=new THREE.Mesh(g,m);o.position.set(...p);o.scale.set(...s);o.rotation.set(...r);o.castShadow=!m.transparent;o.receiveShadow=true;parent.add(o);geometries.add(g);materials.add(m);return o;}
 const box=(m,p,s,r,parent)=>mesh(geometry('box',()=>new THREE.BoxGeometry(1,1,1)),m,p,s,r,parent);
 const cyl=(m,p,s,r,parent)=>mesh(geometry('cylinder',()=>new THREE.CylinderGeometry(1,1,1,8)),m,p,s,r,parent);
 const ball=(m,p,s,r,parent)=>mesh(geometry('sphere',()=>new THREE.SphereGeometry(1,8,5)),m,p,s,r,parent);
 function beam(m,from,to,radius,parent=root){const a=new THREE.Vector3(...from),b=new THREE.Vector3(...to),delta=b.clone().sub(a);const o=cyl(m,a.add(b).multiplyScalar(.5).toArray(),[radius,delta.length(),radius],[0,0,0],parent);o.quaternion.setFromUnitVectors(UP,delta.normalize());return o;}
 function freezeGroup(target, { mergePaint = false } = {}) {
  const buckets = new Map();
  for (const o of [...target.children]) {
   if (!o.isMesh || o.userData.dynamic || o.userData.warningLight || !o.geometry || !o.material || Array.isArray(o.material)) continue;
   const m = o.material;
   let key;
   let useVertexColors = false;
   if (mergePaint && m.isMeshStandardMaterial && !m.map && !m.normalMap && !m.roughnessMap && !m.transparent && !(m.emissive?.getHex() > 0)) {
    key = `paint:${m.roughness}:${m.metalness}:${m.flatShading ? 1 : 0}:${m.side}`;
    useVertexColors = true;
   } else {
    key = `mat:${m.uuid}`;
   }
   if (!buckets.has(key)) buckets.set(key, { list: [], useVertexColors });
   buckets.get(key).list.push(o);
  }
  const c = new THREE.Color();
  for (const { list, useVertexColors } of buckets.values()) {
   if (list.length <= 1) continue;
   const first = list[0];
   const allIndexed = list.every(o => Boolean(o.geometry?.index));
   const parts = [];
   for (const o of list) {
    o.updateMatrix();
    const owned = (!allIndexed && o.geometry.index) ? o.geometry.toNonIndexed() : o.geometry.clone();
    for (const attrName of Object.keys(owned.attributes)) {
     if (attrName !== 'position' && attrName !== 'normal' && attrName !== 'uv') {
      owned.deleteAttribute(attrName);
     }
    }
    if (!owned.getAttribute('normal')) owned.computeVertexNormals();
    if (!owned.getAttribute('uv')) {
     const vCount = owned.getAttribute('position').count;
     owned.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(vCount * 2), 2));
    }
    owned.applyMatrix4(o.matrix);
    if (useVertexColors) {
     const vCount = owned.getAttribute('position').count;
     const rgb = new Float32Array(vCount * 3);
     c.copy(o.material.color);
     for (let i = 0; i < vCount; i++) c.toArray(rgb, i * 3);
     owned.setAttribute('color', new THREE.BufferAttribute(rgb, 3));
    }
    parts.push(owned);
    o.removeFromParent();
   }
   const mergedGeo = mergeGeometries(parts, false);
   for (const g of parts) g.dispose();
   if (!mergedGeo) continue;
   mergedGeo.computeBoundingSphere();
   geometries.add(mergedGeo);
   let mergedMat = first.material;
   if (useVertexColors) {
    mergedMat = new THREE.MeshStandardMaterial({
     color: '#ffffff',
     vertexColors: true,
     roughness: first.material.roughness,
     metalness: first.material.metalness,
     flatShading: first.material.flatShading,
     side: first.material.side
    });
    materials.add(mergedMat);
   }
   const merged = new THREE.Mesh(mergedGeo, mergedMat);
   merged.name = `${name} batch`;
   merged.castShadow = first.castShadow;
   merged.receiveShadow = first.receiveShadow;
   target.add(merged);
  }
 }
 function finish(update=()=>{}){
  freezeGroup(root, { mergePaint: false });
  const batches=new Map();for(const o of [...root.children]){if(!o.isMesh||o.userData.dynamic||o.userData.warningLight)continue;const key=o.geometry.uuid+':'+o.material.uuid;if(!batches.has(key))batches.set(key,[]);batches.get(key).push(o);}
  for(const objects of batches.values())if(objects.length>1){const first=objects[0],batch=new THREE.InstancedMesh(first.geometry,first.material,objects.length);batch.name=name+' details';batch.castShadow=first.castShadow;batch.receiveShadow=true;objects.forEach((o,i)=>{o.updateMatrix();batch.setMatrixAt(i,o.matrix);o.removeFromParent();});batch.instanceMatrix.needsUpdate=true;batch.computeBoundingSphere();root.add(batch);}
  let disposed=false;Object.assign(root.userData,{forward:'-Z',update,dispose(){if(disposed)return;disposed=true;root.traverse(o=>{if(o.isInstancedMesh)o.dispose();});geometries.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());geometries.clear();materials.clear();root.removeFromParent();}});return root;
 }
 return {root,paint,light,mesh,box,cyl,ball,beam,geometry,freezeGroup,finish};
}
function prism(outline,bottom,top){
 const vertices=[bottom,top].flatMap(y=>outline.map(([x,z])=>new THREE.Vector3(x,y,z))),n=outline.length;
 const faces=[Array.from({length:n},(_,i)=>i),Array.from({length:n},(_,i)=>i+n)];for(let i=0;i<n;i++)faces.push([i,(i+1)%n,(i+1)%n+n,i+n]);
 const center=vertices.reduce((sum,p)=>sum.add(p),new THREE.Vector3()).multiplyScalar(1/vertices.length),positions=[];
 for(const face of faces){const normal=vertices[face[1]].clone().sub(vertices[face[0]]).cross(vertices[face[2]].clone().sub(vertices[face[0]]));const outward=face.reduce((sum,i)=>sum.add(vertices[i]),new THREE.Vector3()).multiplyScalar(1/face.length).sub(center);if(normal.dot(outward)<0)face.reverse();for(let i=1;i<face.length-1;i++)for(const id of [face[0],face[i],face[i+1]])positions.push(...vertices[id].toArray());}
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));g.computeVertexNormals();return g;
}
function arcBand(radius,width,from,to,segments=28){
 const positions=[];for(let i=0;i<segments;i++){const a=from+(to-from)*i/segments,b=from+(to-from)*(i+1)/segments,point=(angle,r)=>[Math.sin(angle)*r,0,-Math.cos(angle)*r];const p=[point(a,radius-width/2),point(a,radius+width/2),point(b,radius-width/2),point(b,radius+width/2)];positions.push(...p[0],...p[2],...p[1],...p[1],...p[2],...p[3]);}const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));g.computeVertexNormals();return g;
}
function rescueMark(k,green,white,width,z=0){k.box(green,[0,.02,z],[width,.035,width]);k.box(white,[0,.045,z],[width*.7,.025,width*.2]);k.box(white,[0,.06,z],[width*.2,.025,width*.7]);}

function loftSections(stations){
 const positions=[],rings=stations.length,pts=stations[0].length;
 for(let r=0;r<rings-1;r++){
  for(let i=0;i<pts;i++){
   const j=(i+1)%pts,a=stations[r][i],b=stations[r][j],c=stations[r+1][i],d=stations[r+1][j];
   positions.push(...a,...b,...d,...a,...d,...c);
  }
 }
 // Cap bottom and top rings
 const cap=(ring,flip)=>{
  const cx=ring.reduce((s,p)=>s+p[0],0)/pts,cy=ring.reduce((s,p)=>s+p[1],0)/pts,cz=ring.reduce((s,p)=>s+p[2],0)/pts;
  for(let i=0;i<pts;i++){
   const a=ring[i],b=ring[(i+1)%pts];
   if(flip)positions.push(cx,cy,cz,...b,...a);else positions.push(cx,cy,cz,...a,...b);
  }
 };
 cap(stations[0],true);cap(stations[rings-1],false);
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));g.computeVertexNormals();return g;
}

/** Origin is the live pickup's roof/deck datum. */
export function createRescuePlatform(type='boat',mapKind,options={}){
 const k=kit('Moving rescue '+type),root=k.root;
 const navy=k.paint('#274459',0,finishes.enamel), hullDark=k.paint('#182935',0,finishes.graphite);
 const cream=k.paint('#e5e6d6',0,finishes.enamel), green=k.paint('#398a74',0,finishes.enamel);
 const glass=k.paint('#467d91',.10,finishes.glass), black=k.paint('#18282e',0,finishes.rubber);
 const metal=k.paint('#abc2c0',0,finishes.alloy), orange=k.paint('#de8750',0,finishes.enamel);
 const glow=k.light('#a5f7cf'), amber=k.light('#ffd07a');
 navy.flatShading=false; cream.flatShading=false;
 orange.flatShading=false; green.flatShading=false; hullDark.flatShading=false;

 if(hasWorkingDeck(type,mapKind)){
  Object.assign(root.userData,{platformType:type,deckY:0});
  const baseUpdate=buildWorkingVehicle(k,type,mapKind);
  let arcSpark=null,lightRotorL=null,lightRotorR=null,roofTurret=null,manualWaterJet=false;
  const monitorJet=root.getObjectByName('Monitor water jet');

  if(type==='train'){
   const arctic=mapKind==='snow'||mapKind==='glacier';
   const snowBlade=k.paint('#d9683b',0,finishes.enamel);
   const insulator=k.paint('#cadce2',0,finishes.ceramic);
   if(arctic){
    // Armored wedge snowplow prow at lead nose & rear push-pull bumper (strictly inside lateral/rail bounds)
    k.mesh(prism([[-1.48,14.28],[1.48,14.28],[.88,14.92],[0,15.05],[-.88,14.92]],-1.94,-.52),snowBlade);
    k.mesh(prism([[-1.40,14.32],[1.40,14.32],[.82,14.88],[-.82,14.88]],-.52,-.15),hullDark);
    k.mesh(prism([[-1.42,-2.52],[1.42,-2.52],[.82,-2.95],[-.82,-2.95]],-1.94,-.65),snowBlade);
   }
   // Bogie truck sideframes, axleboxes & roof HVAC pods
   for(const cz of [0,6.05,12.06]){
    for(const side of [-1,1]){
     k.box(hullDark,[side*1.36,-1.68,cz],[.14,.22,3.85]);
     k.box(metal,[side*1.41,-1.76,cz],[.12,.14,1.1]);
    }
    if(cz>0){
     const podY=cz===12.06?1.30:(mapKind==='glacier'?.42:1.12);
     k.box(metal,[0,podY,cz-.5],[1.32,.14,1.15]);
    }
   }
   // Overhead diamond pantograph + flickering arc spark (added as Mesh so board remains first Group child)
   const pz=12.05, py=1.24;
   for(const sx of [-.42,.42])k.cyl(insulator,[sx,py+.06,pz],[.08,.12,.08]);
   k.beam(metal,[-.42,py+.10,pz],[0,py+.66,pz+.42],.032);
   k.beam(metal,[.42,py+.10,pz],[0,py+.66,pz+.42],.032);
   k.beam(metal,[0,py+.66,pz+.42],[-.45,py+1.14,pz],.028);
   k.beam(metal,[0,py+.66,pz+.42],[.45,py+1.14,pz],.028);
   k.box(hullDark,[0,py+1.16,pz],[1.18,.05,.16]);
   arcSpark=k.ball(k.light('#9cf4ff',.95),[0,py+1.24,pz],[.12,.12,.12]);
   arcSpark.userData.dynamic=true;
  }else if(type==='convoy'){
   const crimson=k.paint('#c44133',0,finishes.enamel);
   const strobeRed=k.light('#ff5342'),strobeCyan=k.light('#72efff');
   // 6x6 flared wheel arches & hub guards + front armored cab brow & wiper mullions
   for(const side of [-1,1]){
    for(const z of [-1.73,1.30,2.0,5.25,7.45]){
     k.box(hullDark,[side*1.38,-.82,z],[.32,.16,.98]);
     k.cyl(metal,[side*1.46,-1.41,z],[.18,.07,.18],[0,0,Math.PI/2]);
    }
   }
   k.box(hullDark,[0,.92,-2.66],[2.62,.10,.16]);
   k.box(hullDark,[0,.57,-2.66],[.07,.70,.05]);
   // Rotating emergency lightbar on cab roof
   k.box(metal,[0,1.20,-2.01],[1.65,.08,.34]);
   lightRotorL=k.box(strobeRed,[-.52,1.28,-2.01],[.38,.12,.20]);lightRotorL.userData.dynamic=true;
   lightRotorR=k.box(strobeCyan,[.52,1.28,-2.01],[.38,.12,.20]);lightRotorR.userData.dynamic=true;
   // Working roof water-cannon turret over cab/pump bulkhead (strictly inside truck bounds)
   roofTurret=new THREE.Group();roofTurret.name='Roof water-cannon turret';roofTurret.position.set(0,1.22,-1.35);root.add(roofTurret);
   k.box(crimson,[0,0,0],[.38,.24,.56],[0,0,0],roofTurret);
   k.cyl(metal,[0,.06,.30],[.10,.46,.10],[Math.PI/2-.24,0,0],roofTurret);
   k.cyl(hullDark,[0,.11,.52],[.13,.08,.13],[Math.PI/2-.24,0,0],roofTurret);
  }

  root.userData.setWaterJet=active=>{
   manualWaterJet=Boolean(active);
   if(monitorJet)monitorJet.visible=manualWaterJet;
  };
  const finished=k.finish((state,time=0,reduced=false)=>{
   const safeState=(state&&typeof state==='object')?state:{};
   baseUpdate(safeState,time,reduced);
   if(monitorJet&&manualWaterJet&&!safeState.sprayTarget){
    monitorJet.visible=true;
   }
   if(monitorJet&&monitorJet.visible&&!reduced){
    const pulse=1+.06*Math.sin(time*18);
    monitorJet.scale.set(pulse,1+.04*Math.cos(time*14),monitorJet.scale.z||1);
   }else if(monitorJet){
    monitorJet.scale.x=1;monitorJet.scale.y=1;
   }
   if(roofTurret&&monitorJet?.parent){
    roofTurret.rotation.y=monitorJet.parent.rotation.y;
   }
   if(lightRotorL&&lightRotorR){
    if(reduced){
     lightRotorL.rotation.y=0;lightRotorR.rotation.y=0;
    }else{
     lightRotorL.rotation.y=time*9.5;
     lightRotorR.rotation.y=-time*9.5;
    }
   }
   if(arcSpark){
    if(reduced){
     arcSpark.visible=true;arcSpark.scale.setScalar(.65);
    }else{
     const f=Math.sin(time*27)*Math.cos(time*19.3);
     arcSpark.visible=f>.38;
     arcSpark.scale.setScalar(.8+Math.max(0,f)*1.3);
    }
   }
  });
  const fleetKey=type==='train'?'fleet-train':type==='convoy'?'fleet-tender':null;
  if(!options.compatibility&&fleetKey){
   const steam=root.getObjectByName('Cooled crossing steam');
   const preserve=[];
   if(monitorJet?.parent)preserve.push(monitorJet.parent);
   if(steam)preserve.push(steam);
   attachAtlasFleetModel(finished,fleetKey,{loader:options.loader,quality:options.quality??'high',preserve});
  }
  return finished;
 }

 let wake=null,reverseMaterial=null,strobeA=null,strobeB=null;
 let lightRotorL=null,lightRotorR=null,arcSpark=null;
 const radarSpinner=new THREE.Group();radarSpinner.position.set(0,3.98,-3.2);
 let spinRadar=false;

 if(type==='boat'){
  spinRadar=true;
  // Coast Guard cutter flared V-hull with tapered bow sheer (strictly inside [-3.19..3.19] x [-7.4..6.15])
  const hullStations=[
   [[0,-7.0],[1.68,-4.2],[2.05,5.9],[-2.05,5.9],[-1.68,-4.2]].map(([x,z])=>[x,-3.25,z]),
   [[0,-7.25],[2.62,-4.3],[2.95,6.05],[-2.95,6.05],[-2.62,-4.3]].map(([x,z])=>[x,-1.65,z]),
   [[0,-7.38],[3.14,-4.5],[3.14,6.14],[-3.14,6.14],[-3.14,-4.5]].map(([x,z])=>[x,-.18,z]),
   [[0,-7.40],[3.16,-4.5],[3.16,6.15],[-3.16,6.15],[-3.16,-4.5]].map(([x,z])=>[x,z<-3.0?.42:.06,z])
  ];
  k.mesh(loftSections(hullStations),navy);
  // Bow sheer raised bulwark coaming & Coast Guard orange-and-white racing stripes
  const belt=[[0,-7.4],[3.19,-4.5],[3.19,6.15],[-3.19,6.15],[-3.19,-4.5]];
  k.mesh(prism(belt,-.34,-.08),orange);
  k.mesh(prism([[0,-7.36],[2.86,-4.65],[2.64,-4.65],[0,-7.06],[-2.64,-4.65],[-2.86,-4.65]],.06,.56),cream);
  k.mesh(prism([[0,-7.05],[2.92,-4.35],[2.92,5.95],[-2.92,5.95],[-2.92,-4.35]],-.02,.04),k.paint('#657974',0,finishes.nonskid));
  for(const side of [-1,1]){
   k.box(orange,[side*3.14,-.02,-2.2],[.08,.56,1.35],[0,0,side*.08]);
   k.box(cream,[side*3.14,-.02,-1.1],[.08,.56,.48],[0,0,side*.08]);
   // Stern wake vents / exhaust ports recessed on transom
   k.cyl(hullDark,[side*1.35,-.22,6.12],[.26,.26,.14],[Math.PI/2,0,0]);
   k.box(metal,[side*1.35,-.22,6.14],[.42,.18,.06]);
  }
  // Sculpted forward pilothouse + brow visor + aft observation deck
  k.mesh(prism([[-2.05,-5.15],[2.05,-5.15],[2.2,-2.15],[-2.2,-2.15]],.04,1.35),cream);
  k.mesh(prism([[-1.78,-4.92],[1.78,-4.92],[1.92,-2.35],[-1.92,-2.35]],1.35,2.05),cream);
  k.box(green,[0,2.14,-3.6],[4.15,.16,3.0]);
  k.box(orange,[0,2.24,-3.6],[3.6,.07,2.4]);
  // Canted/angled bridge windows with glare mullions
  k.box(glass,[0,1.64,-4.96],[3.22,.54,.08],[-.22,0,0]);
  k.box(glass,[0,.82,-5.18],[3.68,.48,.07],[-.12,0,0]);
  for(const mx of [-1.08,0,1.08])k.box(hullDark,[mx,1.64,-5.00],[.08,.56,.08],[-.22,0,0]);
  k.cyl(metal,[0,.24,-5.95],[.38,.36,.38]);
  k.cyl(hullDark,[0,.46,-5.95],[.22,.14,.22]);
  // Aft hydraulic deck davit crane (starboard) + rescue RIB tender (port)
  k.cyl(orange,[2.15,.55,4.25],[.26,1.05,.26]);
  k.beam(orange,[2.15,1.02,4.25],[1.65,2.15,5.15],.13);
  k.beam(metal,[1.65,2.15,5.15],[1.22,1.98,5.42],.09);
  k.cyl(hullDark,[1.22,1.52,5.42],[.035,.88,.035]);
  k.box(amber,[1.22,1.05,5.42],[.18,.22,.18]);
  k.box(orange,[-2.1,.28,4.05],[.98,.38,2.28]);
  k.box(hullDark,[-2.1,.46,4.05],[.58,.14,1.65]);
  // Twin funnel stacks, liferaft canisters, bridge searchlight housings, orange life rings & rails
  for(const side of [-1,1]){
   k.cyl(hullDark,[side*1.35,1.25,-1.9],[.22,1.65,.28],[.08,0,0]);
   k.cyl(cream,[side*2.18,.42,-2.95],[.26,.78,.26],[Math.PI/2,0,0]);
   // Bridge searchlight drum housings + glowing beams
   k.cyl(metal,[side*1.72,2.44,-4.55],[.18,.32,.18],[Math.PI/2,0,0]);
   k.cyl(hullDark,[side*1.72,2.28,-4.52],[.07,.24,.07]);
   k.ball(amber,[side*1.72,2.44,-4.74],[.13,.13,.09]);
   k.box(glass,[side*2.1,.95,-3.65],[.07,.62,2.4]);
   k.box(orange,[side*3.14,-.25,1.1],[.11,.3,9.2]);
   k.beam(metal,[side*2.92,.62,-1.6],[side*2.92,.62,5.65],.065);
   k.beam(metal,[side*2.92,.32,-1.6],[side*2.92,.32,5.65],.045);
   for(const z of [-1.5,1.0,3.4,5.6])k.beam(metal,[side*2.92,0,z],[side*2.92,.64,z],.05);
   // Prominent orange life rings mounted midships and near bridge wings
   k.mesh(k.geometry('lifebuoy',()=>new THREE.TorusGeometry(.44,.12,6,14)),orange,[side*3.04,.28,2.8],[1,1,1],[0,Math.PI/2,0]);
   k.mesh(k.geometry('lifebuoy',()=>new THREE.TorusGeometry(.44,.12,6,14)),orange,[side*2.24,1.38,-3.1],[.85,.85,.85],[0,Math.PI/2,0]);
   k.ball(k.light(side<0?'#ff5e62':'#5df7bc'),[side*2.18,1.88,-3.9],[.13,.13,.13]);
   k.ball(glow,[side*2.72,.2,-4.45],[.14,.12,.14]);
  }
  k.beam(metal,[0,2.2,-3.2],[-.95,3.25,-3.2],.06);k.beam(metal,[0,2.2,-3.2],[.95,3.25,-3.2],.06);
  k.box(cream,[0,3.28,-3.2],[2.1,.12,.28]);
  k.cyl(metal,[0,3.62,-3.2],[.055,.65,.055]);
  root.add(radarSpinner);
  const rBar=k.box(glow,[0,0,0],[1.42,.14,.20],[0,0,0],radarSpinner);rBar.userData.dynamic=true;
  k.box(metal,[0,.10,0],[.34,.09,.28],[0,0,0],radarSpinner).userData.dynamic=true;
  k.ball(amber,[0,4.16,-3.2],[.14,.14,.14]);
  if(mapKind==='rain')fitFloodBoat(k,{orange,cream,metal,black});
  rescueMark(k,green,glow,3.7,1.9);
  wake=new THREE.Group();root.add(wake);
  const foam=k.light('#b7e6ee',.42),crest=k.light('#e6fcff',.32),propWash=k.light('#ffffff',.28);
  for(const side of [-1,1]){
   for(const [z0,z1,w0,w1,w2,matRef,h] of [[5.6,19.4,2.1,6.6,4.1,foam,0],[6.0,15.8,1.0,3.8,2.1,crest,.02],[6.4,12.2,.4,1.9,.95,crest,.03],[5.9,9.6,.12,.85,.35,propWash,.04]]){
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute([side*w0,h,z0,side*w1,h,z1,side*w2,h,z1-1.6],3));
    g.computeVertexNormals();k.mesh(g,matRef,[0,0,0],[1,1,1],[0,0,0],wake);
   }
  }
 }else if(type==='train'){
  const arctic=mapKind==='snow'||mapKind==='glacier';
  const bayLight=k.light('#fff0b5');
  const insulator=k.paint('#cadce2',0,finishes.ceramic);
  for(let carriage=0;carriage<3;carriage++){
   const z=carriage*6.1;
   k.box(cream,[0,-1.04,z],[3.48,1.98,5.42]);
   k.box(hullDark,[0,-1.84,z],[3.56,.34,5.44]);
   k.box(green,[0,-.02,z],[3.58,.18,5.48]);
   k.box(orange,[0,-1.62,z],[3.54,.14,5.46]);
   // Roof HVAC pods on every carriage
   k.box(metal,[0,.16,z-.95],[1.72,.20,1.55]);
   k.box(hullDark,[0,.27,z-.95],[1.22,.05,1.15]);
   k.box(metal,[0,.15,z+1.25],[1.42,.18,1.18]);
   if(carriage===0){
    k.mesh(prism([[-1.62,-2.71],[1.62,-2.71],[1.2,-3.48],[-1.2,-3.48]],-1.92,-.04),navy);
    k.mesh(prism([[-1.58,-2.74],[1.58,-2.74],[1.02,-3.46],[-1.02,-3.46]],-2.06,-1.62),arctic?k.paint('#d9683b',0,finishes.enamel):orange);
    k.box(glass,[0,-.65,-3.12],[2.15,.68,.12],[-.28,0,0]);
    k.box(amber,[0,-.22,-2.95],[.82,.14,.12]);
    k.cyl(hullDark,[-.45,.18,z+.2],[.18,.24,.18]);
    k.cyl(hullDark,[.45,.18,z+.2],[.18,.24,.18]);
    for(const side of [-1,1])k.ball(amber,[side*1.05,-1.38,-3.45],[.18,.18,.12]);
   }else if(carriage===1){
    // Overhead diamond pantograph + flickering arc spark above middle coach
    const pz=z-1.6, py=.12;
    for(const sx of [-.48,.48])k.cyl(insulator,[sx,py+.05,pz],[.08,.10,.08]);
    k.beam(metal,[-.48,py+.08,pz],[0,py+.64,pz-.38],.04);
    k.beam(metal,[.48,py+.08,pz],[0,py+.64,pz-.38],.04);
    k.beam(metal,[0,py+.64,pz-.38],[-.52,py+1.16,pz],.034);
    k.beam(metal,[0,py+.64,pz-.38],[.52,py+1.16,pz],.034);
    k.box(hullDark,[0,py+1.18,pz],[1.38,.06,.16]);
    arcSpark=k.ball(k.light('#9cf4ff',.95),[0,py+1.26,pz],[.13,.13,.13]);
    arcSpark.userData.dynamic=true;
   }
   for(const side of [-1,1]){
    k.box(glow,[side*1.76,-1.50,z],[.045,.11,4.95]);
    // Glowing passenger window bays with recessed mullions
    for(const o of [-1.75,-.88,0,.88,1.75]){
     k.box(hullDark,[side*1.75,-.75,z+o],[.05,.86,.74]);
     k.box(bayLight,[side*1.765,-.75,z+o],[.03,.66,.54]);
     k.box(glass,[side*1.778,-.75,z+o],[.03,.72,.60]);
    }
    k.box(navy,[side*1.78,-1.02,z+2.18],[.06,1.78,.52]);
    // Bogie wheel trucks (sideframe beam, bolster springs, axleboxes + steel wheels at min.y = -2.26)
    for(const bz of [-1.40,1.40]){
     k.box(hullDark,[side*1.64,-1.80,z+bz],[.20,.20,1.25]);
     k.cyl(metal,[side*1.66,-1.68,z+bz],[.12,.16,.12]);
    }
    k.cyl(metal,[side*1.42,-1.92,z],[.16,.72,.16],[Math.PI/2,0,0]);
    for(const o of [-1.68,-1.12,1.12,1.68]){
     k.cyl(black,[side*1.75,-1.84,z+o],[.42,.24,.42],[0,0,Math.PI/2]);
     k.cyl(metal,[side*1.89,-1.84,z+o],[.16,.04,.16],[0,0,Math.PI/2]);
    }
   }
   if(carriage<2){
    k.box(hullDark,[0,-1.44,z+3.05],[1.18,.52,.88]);
    k.box(black,[0,-.96,z+3.05],[2.15,1.52,.64]);
   }
  }
  k.box(glass,[0,-.7,14.95],[2.6,.75,.06]);
  for(const side of [-1,1])k.box(k.light('#ff645b'),[side*1.12,-1.38,14.96],[.32,.18,.08]);
  rescueMark(k,green,glow,2.7,6.1);
 }else{
  reverseMaterial=k.light('#e67d65');
  strobeA=k.light('#ff5f4c');
  strobeB=k.light('#76e8ff');
  for(let truck=0;truck<2;truck++){
   const z=truck*6.4;
   // 6x6 armored rescue tender chassis, wheel-arch hubs & cab
   k.box(hullDark,[0,-1.28,z],[2.48,.32,4.95]);
   k.box(cream,[0,-.46,z+.62],[2.92,1.12,3.62]);
   k.box(green,[0,.14,z+.62],[2.96,.10,3.68]);
   k.box(orange,[0,-.88,z+.62],[2.95,.14,3.65]);
   k.box(cream,[0,-.26,z-1.76],[2.88,1.76,1.65]);
   k.box(hullDark,[0,-.94,z-2.55],[2.72,.38,.36]);
   k.box(metal,[0,-.76,z-2.62],[1.85,.28,.12]);
   k.box(green,[0,.68,z-1.76],[2.98,.16,1.75]);
   // Armored windshield visor + central mullion
   k.box(glass,[0,.16,z-2.58],[2.42,.62,.08],[-.12,0,0]);
   k.box(hullDark,[0,.16,z-2.61],[.08,.64,.06],[-.12,0,0]);
   k.box(hullDark,[0,.50,z-2.62],[2.52,.10,.16]);
   // Dual-tone rotating emergency lightbar on lead & trailing cab roofs
   k.box(metal,[0,.80,z-1.65],[1.65,.08,.32]);
   const barL=k.box(strobeA,[-.52,.88,z-1.65],[.58,.14,.24]);barL.userData.dynamic=true;
   const barR=k.box(strobeB,[.52,.88,z-1.65],[.58,.14,.24]);barR.userData.dynamic=true;
   if(truck===0){lightRotorL=barL;lightRotorR=barR;}
   if(truck===1){
    k.box(metal,[-.82,.26,z+.62],[.14,.14,3.25]);
    k.box(metal,[.82,.26,z+.62],[.14,.14,3.25]);
    for(const rz of [-.65,0,.65,1.3,1.95])k.box(metal,[0,.28,z+rz],[1.68,.07,.10]);
   }
   for(const side of [-1,1]){
    k.box(glass,[side*1.46,.14,z-1.76],[.05,.62,1.12]);
    k.box(amber,[side*1.12,-.52,z-2.66],[.38,.22,.08]);
    k.cyl(metal,[side*1.36,.22,z-.84],[.08,1.38,.08]);
    k.box(hullDark,[side*1.47,-.46,z+.62],[.04,.82,2.85]);
    k.box(glow,[side*1.48,-.24,z+.62],[.05,.12,3.25]);
    k.box(hullDark,[side*1.48,-.98,z+1.55],[.14,.42,1.5]);
    // 6x6 3-axle wheels with flared armored wheel arches & bolted alloy hubs
    for(const o of [-1.72,.35,1.88]){
     k.box(hullDark,[side*1.40,-.84,z+o],[.36,.18,1.02]);
     k.cyl(black,[side*1.46,-1.43,z+o],[.66,.36,.66],[0,0,Math.PI/2]);
     k.cyl(metal,[side*1.66,-1.43,z+o],[.30,.06,.30],[0,0,Math.PI/2]);
    }
    k.box(reverseMaterial,[side*1.12,-.52,z+2.47],[.34,.18,.07]);
   }
  }
  rescueMark(k,green,glow,2.45,0);
 }
 Object.assign(root.userData,{platformType:type,wake,deckY:0});
 const finished=k.finish((state,time=0,reducedMotion=false)=>{
  const safeState=(state&&typeof state==='object')?state:{};
  if(spinRadar)radarSpinner.rotation.y=reducedMotion?.35:time*2.6;
  if(root.userData.atlasRadar)root.userData.atlasRadar.rotation.y=reducedMotion?.35:time*2.6;
  if(wake){wake.position.y=-.69-(safeState.y??2.3);wake.visible=Math.hypot(safeState.vx??0,safeState.vz??0)>.1;const pulse=reducedMotion?1:1+Math.sin(time*2.6)*.05;wake.scale.set(pulse,1,reducedMotion?1:1+Math.cos(time*2.1)*.045);}
  if(strobeA&&strobeB){
   const flip=reducedMotion?true:Math.sin(time*9.5)>=0;
   strobeA.color.set(flip?'#ff5f4c':'#5e2b27');
   strobeB.color.set(flip?'#285566':'#7ef0ff');
  }
  if(lightRotorL&&lightRotorR){
   if(reducedMotion){lightRotorL.rotation.y=0;lightRotorR.rotation.y=0;}
   else{lightRotorL.rotation.y=time*9.0;lightRotorR.rotation.y=-time*9.0;}
  }
  if(arcSpark){
   if(reducedMotion){arcSpark.visible=true;arcSpark.scale.setScalar(.65);}
   else{const f=Math.sin(time*27)*Math.cos(time*19.3);arcSpark.visible=f>.38;arcSpark.scale.setScalar(.8+Math.max(0,f)*1.3);}
  }
  if(reverseMaterial){const a=root.userData.trackAngle??safeState.angle??0,reversing=(safeState.vx??0)*Math.sin(a)-(safeState.vz??0)*Math.cos(a)<-.1;if(root.userData.reversing!==reversing){reverseMaterial.color.set(reversing?'#fff0c9':'#e67d65');root.userData.reversing=reversing;}}
 });
 const fleetKey=type==='boat'?'fleet-cutter':type==='train'?'fleet-train':type==='convoy'?'fleet-tender':null;
 if(!options.compatibility&&fleetKey){
  const preserve=type==='boat'&&wake?[wake]:[];
  attachAtlasFleetModel(finished,fleetKey,{loader:options.loader,quality:options.quality??'high',preserve});
 }
 return finished;
}

export function createRoleEnemy(type,compatibility=false,options={}){
 if(type==='sam'){
  const k=kit('AA SAM Battery'),root=k.root;
  const armor=k.paint('#3d4e5c',0,finishes.enamel);
  const dark=k.paint('#1d2a34',0,finishes.graphite);
  const trim=k.paint('#c87642',0,finishes.enamel);
  const metal=k.paint('#9ab0ba',0,finishes.alloy);
  const lockMat=k.light('#ffaa55',.92);
  const tubeTip=k.light('#ff5b4d',.95);
  // Tracked TELAR armored chassis + armored side sponsons + 6 road wheels per track
  k.mesh(prism([[-1.55,-2.35],[1.55,-2.35],[1.65,2.25],[-1.65,2.25]],-1.22,-.42),armor);
  k.box(dark,[0,-.45,-2.05],[2.4,.52,.78],[-.22,0,0]);
  k.box(metal,[0,-.42,1.55],[2.2,.24,.95]);
  for(const side of [-1,1]){
   k.box(dark,[side*1.58,-1.05,0],[.58,.72,4.45]);
   k.box(armor,[side*1.65,-.74,0],[.64,.24,4.58]);
   for(let w=-1.65;w<=1.65;w+=.66){
    k.cyl(metal,[side*1.76,-1.20,w],[.26,.22,.26],[0,0,Math.PI/2]);
    k.cyl(dark,[side*1.86,-1.20,w],[.12,.06,.12],[0,0,Math.PI/2]);
   }
   k.box(trim,[side*1.68,-1.26,-2.18],[.42,.28,.45]);
   k.box(trim,[side*1.68,-1.26,2.18],[.42,.28,.45]);
  }
  // Rotating twin-pod missile launch turret
  const turret=new THREE.Group();turret.name='sam-turret';turret.position.set(0,-.22,0);root.add(turret);
  k.cyl(armor,[0,0,0],[1.26,.54,1.26],[0,0,0],turret);
  k.box(dark,[0,.42,.22],[1.48,.62,1.72],[0,0,0],turret);
  for(const side of [-1,1]){
   const pod=new THREE.Group();pod.position.set(side*1.28,.76,-.14);pod.rotation.x=.38;turret.add(pod);
   k.box(armor,[0,0,0],[.76,.76,2.35],[0,0,0],pod);
   k.box(trim,[0,.42,0],[.64,.08,1.95],[0,0,0],pod);
   // Twin angled missile launch tubes per pod
   for(const ox of [-.18,.18]){
    k.cyl(metal,[ox,.04,-.05],[.17,2.48,.17],[Math.PI/2,0,0],pod);
    k.cyl(dark,[ox,.04,-1.24],[.15,.16,.15],[Math.PI/2,0,0],pod);
    k.ball(tubeTip,[ox,.04,-1.32],[.11,.11,.13],[0,0,0],pod);
   }
  }
  const lockCore=k.ball(lockMat,[0,.58,-.92],[.26,.26,.26],[0,0,0],turret);lockCore.userData.dynamic=true;
  // Spinning search radar mast
  const radar=new THREE.Group();radar.name='sam-radar';radar.position.set(0,1.32,.36);turret.add(radar);
  k.cyl(metal,[0,-.24,0],[.12,.48,.12],[0,0,0],radar);
  k.box(metal,[0,.14,0],[1.78,.56,.14],[.18,0,0],radar);
  k.box(trim,[0,.14,-.12],[1.28,.09,.08],[0,0,0],radar);
  const beacon=k.ball(lockMat,[0,.54,0],[.15,.15,.15],[0,0,0],radar);beacon.userData.dynamic=true;
  root.userData.enemyType='sam';
  root.userData.turret=turret;
  root.userData.radar=radar;
  const finished=k.finish((e,time,reduced)=>{
   const lock=clamp(e?.lockProgress??0,0,1);
   turret.rotation.y=0;
   radar.rotation.y=reduced?.4:time*(2.8+lock*5.5);
   if(root.userData.atlasRadar)root.userData.atlasRadar.rotation.y=reduced?.4:time*(2.8+lock*5.5);
   const pulse=reduced?1:.75+.25*Math.sin(time*(5+lock*14));
   lockMat.color.set(lock>.55?'#ff3b3b':lock>.15?'#ff9848':'#ffd17a');
   lockCore.scale.setScalar((.85+lock*.75)*pulse);
  });
  if(!compatibility){
   attachAtlasFleetModel(finished,'fleet-telar',{loader:options.loader,quality:options.quality??'high'});
  }
  return finished;
 }
 if(type==='jammer'){
  const k=kit('EW Jammer AWACS'),root=k.root;
  const hull=k.paint('#2d334c',0,finishes.enamel),dark=k.paint('#181c2b',0,finishes.graphite),trim=k.paint('#8f69d8',0,finishes.alloy);
  const violet=k.light('#c994ff',.92),auraMat=k.light('#a86eff',.32);
  // Central fuselage + tilt-rotor wing booms + twin nacelles
  k.mesh(prism([[0,-2.65],[1.05,-1.1],[1.18,1.9],[0,2.55],[-1.18,1.9],[-1.05,-1.1]],-.48,.52),hull);
  k.box(dark,[0,.08,-.3],[1.4,.52,2.8]);
  const rotors=[];
  for(const side of [-1,1]){
   k.mesh(prism([[side*.9,-.85],[side*3.3,.25],[side*3.15,1.25],[side*.9,.9]],-.14,.14),trim);
   k.cyl(dark,[side*2.15,-.32,.45],[.26,1.35,.26],[Math.PI/2,0,0]);
   // Tilt-rotor nacelle pod + rotor blades
   k.cyl(hull,[side*3.12,.38,.52],[.34,.82,.34],[.22,0,0]);
   k.ball(violet,[side*3.22,.02,.72],[.18,.18,.18]);
   const rHub=new THREE.Group();rHub.position.set(side*3.12,.84,.44);root.add(rHub);
   k.box(dark,[0,0,0],[2.35,.04,.14],[0,0,0],rHub);
   k.box(dark,[0,0,0],[.14,.04,2.35],[0,0,0],rHub);
   rotors.push(rHub);
  }
  // Dorsal Erieye-style rectangular phased-array AESA balance-beam radar pod
  const radome=new THREE.Group();radome.position.set(0,1.18,.1);root.add(radome);
  k.box(dark,[-.32,-.42,0],[.14,.56,.22],[0,0,0],radome);
  k.box(dark,[.32,-.42,0],[.14,.56,.22],[0,0,0],radome);
  k.box(hull,[0,0,0],[.58,.36,2.85],[0,0,0],radome);
  k.box(trim,[0,.20,0],[.46,.08,2.65],[0,0,0],radome);
  k.box(violet,[-.31,0,0],[.05,.20,2.35],[0,0,0],radome);
  k.box(violet,[.31,0,0],[.05,.20,2.35],[0,0,0],radome);
  // Spinning ventral radome dish beneath fuselage
  const ventralRadome=new THREE.Group();ventralRadome.position.set(0,-.74,-.15);root.add(ventralRadome);
  k.cyl(dark,[0,.20,0],[.14,.32,.14],[0,0,0],ventralRadome);
  k.cyl(trim,[0,-.05,0],[.88,.22,.32],[0,0,0],ventralRadome);
  k.box(violet,[0,-.18,0],[1.45,.09,.16],[0,0,0],ventralRadome);
  // Pulsing EW interference field ring & holographic hexagonal dome around airframe
  const domeUniforms=compatibility?null:{uTime:{value:0},uOpacity:{value:0.34}};
  const domeMat=compatibility
   ? k.light('#b17aff',.08)
   : new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,side:THREE.FrontSide,blending:THREE.AdditiveBlending,
    uniforms:domeUniforms,
    vertexShader:`varying vec2 vUv; varying vec3 vViewPos; varying vec3 vNormalDir;
     void main(){
      vUv=uv;
      vec4 mv=modelViewMatrix*vec4(position,1.0);
      vViewPos=-mv.xyz;
      vNormalDir=normalize(normalMatrix*normal);
      gl_Position=projectionMatrix*mv;
     }`,
    fragmentShader:`uniform float uTime; uniform float uOpacity;
     varying vec2 vUv; varying vec3 vViewPos; varying vec3 vNormalDir;
     void main(){
      vec3 V=normalize(vViewPos);
      vec3 N=normalize(vNormalDir);
      float fresnel=pow(1.0-abs(dot(N,V)),2.2);
      vec2 g=vec2(vUv.x*20.0,vUv.y*10.0);
      vec2 h1=abs(fract(g)-0.5);
      vec2 h2=abs(fract(g+vec2(0.5,0.5))-0.5);
      float hex=min(max(h1.x,h1.y),max(h2.x,h2.y));
      float lattice=smoothstep(0.41,0.49,hex);
      float scan=0.55+0.45*sin(vUv.y*18.85-uTime*4.6);
      vec3 col=mix(vec3(0.56,0.32,0.98),vec3(0.88,0.74,1.0),fresnel*0.65+lattice*0.45);
      float alpha=(0.03+fresnel*0.36+lattice*0.18*scan)*uOpacity;
      gl_FragColor=vec4(col,clamp(alpha,0.0,0.62));
     }`
   });
  const dome=k.mesh(k.geometry('jamDome',()=>new THREE.SphereGeometry(6.8,22,16)),domeMat,[0,-.2,0]);
  dome.userData.dynamic=true;dome.castShadow=false;dome.receiveShadow=false;
  const aura=k.mesh(k.geometry('jamAura',()=>new THREE.TorusGeometry(6.8,.14,6,32)),auraMat,[0,-.65,0],[1,1,1],[Math.PI/2,0,0]);
  aura.userData.dynamic=true;
  root.userData.enemyType='jammer';
  root.userData.radome=radome;
  root.userData.ventralRadome=ventralRadome;
  root.userData.rotors=rotors;
  root.userData.aura=aura;
  root.userData.dome=dome;
  const finished=k.finish((e,time,reduced)=>{
   radome.rotation.y=reduced?.3:time*3.2;
   ventralRadome.rotation.y=reduced?-.3:-time*4.1;
   if(reduced)rotors.forEach((r,i)=>{r.rotation.y=i*.4;});
   const pulse=reduced?1:.92+.14*Math.sin(time*4.5);
   aura.scale.setScalar(pulse);
   auraMat.opacity=reduced?.28:.22+.16*Math.sin(time*5.2);
   dome.scale.setScalar(reduced?1:.96+.06*Math.sin(time*3.6));
   if(domeUniforms){
    domeUniforms.uTime.value=reduced?0:time;
    domeUniforms.uOpacity.value=reduced?.65:.62+.26*Math.sin(time*4.2);
   }else{
    domeMat.opacity=reduced?.07:.05+.05*Math.sin(time*4.2);
   }
  });
  if(!compatibility){
   attachAtlasEnemyModel(finished,'enemy-jammer',{loader:options.loader,quality:options.quality??'high',preserve:[aura,dome]});
  }
  return finished;
 }
 if(type==='flak'){
  const k=kit('High-Altitude Flak Battery'),root=k.root;
  const armor=k.paint('#46423d',0,finishes.enamel),dark=k.paint('#23201d',0,finishes.graphite),brass=k.paint('#d98448',0,finishes.alloy);
  const metal=k.paint('#909ca3',0,finishes.alloy),black=k.paint('#181c1e',0,finishes.rubber);
  const muzzleMat=k.light('#ff7145',.95),sensorMat=k.light('#ffd67a',.9);
  // 8x8 armored SPAAG chassis + 4 axles of rugged wheels with hubs
  k.mesh(prism([[-1.45,-2.35],[1.45,-2.35],[1.52,2.25],[-1.52,2.25]],-1.15,-.38),armor);
  k.box(dark,[0,-.42,-2.1],[2.3,.46,.72],[-.24,0,0]);
  k.box(metal,[0,-.36,1.65],[2.1,.18,.88]);
  for(const side of [-1,1]){
   k.box(dark,[side*1.50,-.58,0],[.34,.22,4.25]);
   for(const wz of [-1.62,-.54,.54,1.62]){
    k.cyl(black,[side*1.56,-1.18,wz],[.42,.26,.42],[0,0,Math.PI/2]);
    k.cyl(metal,[side*1.70,-1.18,wz],[.19,.06,.19],[0,0,Math.PI/2]);
   }
  }
  const gunHead=new THREE.Group();gunHead.position.set(0,-.20,0);root.add(gunHead);
  k.cyl(armor,[0,0,0],[1.24,.56,1.24],[0,0,0],gunHead);
  k.box(dark,[0,.44,.15],[1.58,.72,1.76],[0,0,0],gunHead);
  for(const side of [-1,1])k.box(brass,[side*.94,.42,.22],[.32,.48,1.15],[0,0,0],gunHead);
  // Twin elevated high-angle autocannon barrels with perforated cooling jackets & muzzle brakes
  const barrels=new THREE.Group();barrels.position.set(0,.62,-.35);barrels.rotation.x=-.68;gunHead.add(barrels);
  for(const side of [-1,1]){
   k.box(armor,[side*.48,0,.22],[.34,.36,.95],[0,0,0],barrels);
   k.cyl(metal,[side*.48,0,-.52],[.17,.95,.17],[Math.PI/2,0,0],barrels);
   k.cyl(brass,[side*.48,0,-1.28],[.12,2.25,.12],[Math.PI/2,0,0],barrels);
   k.cyl(dark,[side*.48,0,-2.35],[.16,.24,.16],[Math.PI/2,0,0],barrels);
   const muzzle=k.ball(muzzleMat,[side*.48,0,-2.52],[.15,.15,.15],[0,0,0],barrels);
   muzzle.userData.dynamic=true;
  }
  const scanner=new THREE.Group();scanner.position.set(0,1.24,.45);gunHead.add(scanner);
  k.box(brass,[0,0,0],[1.32,.28,.22],[0,0,0],scanner);
  k.ball(sensorMat,[0,.24,0],[.18,.18,.18],[0,0,0],scanner);
  root.userData.enemyType='flak';
  root.userData.turret=gunHead;
  root.userData.radar=scanner;
  const finished=k.finish((e,time,reduced)=>{
   scanner.rotation.y=reduced?.25:Math.sin(time*2.2)*.95;
   const lock=clamp(e?.lockProgress??0,0,1);
   muzzleMat.color.set(lock>.55?'#ff4036':'#ff8b4a');
   barrels.rotation.x=-.68-(reduced?0:Math.sin(time*2.5)*.08);
  });
  if(!compatibility){
   attachAtlasEnemyModel(finished,'enemy-flak',{loader:options.loader,quality:options.quality??'high'});
  }
  return finished;
 }
 if(type==='pylon'){
  const k=kit('Boss Shield Relay Pylon'),root=k.root;
  const alloy=k.paint('#354652',0,finishes.alloy),dark=k.paint('#1a232b',0,finishes.graphite),trim=k.paint('#c8683a',0,finishes.enamel);
  const coreMat=k.light('#ff9c4a',.94),ringMat=k.light('#ffd07a',.88);
  // Grounded armored tactical relay mast + radiator fins + warm strobe emitter
  k.cyl(dark,[0,-1.10,0],[1.05,.52,1.25]);
  k.cyl(alloy,[0,0,0],[.48,2.35,.38]);
  const core=k.box(coreMat,[0,.25,0],[.68,.95,.68]);
  core.userData.dynamic=true;
  for(let i=0;i<3;i++){
   const a=i*TAU/3;
   k.box(alloy,[Math.cos(a)*1.32,0,Math.sin(a)*1.32],[.26,2.10,.54],[0,-a,0]);
   k.box(trim,[Math.cos(a)*1.46,.72,Math.sin(a)*1.46],[.18,.44,.34],[0,-a,0]);
  }
  const ringA=k.mesh(k.geometry('pylonRingA',()=>new THREE.TorusGeometry(1.95,.10,6,22)),ringMat,[0,0,0],[1,1,1],[Math.PI/2,0,0]);
  const ringB=k.mesh(k.geometry('pylonRingB',()=>new THREE.TorusGeometry(2.35,.08,6,22)),coreMat,[0,0,0],[1,1,1],[Math.PI/3,0,0]);
  ringA.userData.dynamic=true;ringB.userData.dynamic=true;
  root.userData.enemyType='pylon';
  const finished=k.finish((e,time,reduced)=>{
   if(!reduced){
    core.rotation.y=time*2.8;
    core.scale.setScalar(.94+.12*Math.sin(time*6));
    ringA.rotation.z=time*2.1;
    ringB.rotation.y=-time*2.6;
    ringB.rotation.x=Math.PI/3+Math.sin(time*1.8)*.35;
   }
  });
  if(!compatibility){
   attachAtlasEnemyModel(finished,'enemy-pylon',{loader:options.loader,quality:options.quality??'high',preserve:[ringA,ringB]});
  }
  return finished;
 }
 if(type==='dropship'){
  const k=kit('Armored Assault Dropship'),root=k.root;
  const armor=k.paint('#303b48',0,finishes.enamel),dark=k.paint('#17202b',0,finishes.graphite),trim=k.paint('#d96846',0,finishes.enamel);
  const glass=k.paint('#5bb4cf',.15,finishes.glass),amber=k.light('#ffb962',.92),bayGlow=k.light('#ff5f4b',.86);
  // Twin-nacelle VTOL military transport + wing stubs + ventral ramp hatch
  k.mesh(prism([[0,-3.55],[1.32,-1.85],[1.58,2.45],[0,3.25],[-1.58,2.45],[-1.32,-1.85]],-.82,.96),armor);
  k.box(dark,[0,.25,-.4],[1.82,1.12,3.65]);
  k.box(glass,[0,.18,-2.95],[1.68,.68,1.08],[-.24,0,0]);
  k.cyl(dark,[0,-.78,-2.85],[.24,.26,.24]);
  // Hinged ventral troop ramp hatch + illuminated bay opening
  const rampHatch=k.box(trim,[0,-.92,2.25],[1.95,.20,1.75],[.32,0,0]);
  rampHatch.userData.dynamic=true;
  const bayLamp=k.box(bayGlow,[0,-.72,2.78],[1.42,.22,.16]);
  bayLamp.userData.dynamic=true;
  const rotors=[];
  for(const side of [-1,1]){
   // Wing stubs + V-tail vertical stabilizers + side troop sponson bays
   k.mesh(prism([[side*1.45,-.35],[side*2.95,-.05],[side*2.85,.62],[side*1.45,.78]],.18,.48),armor);
   k.box(trim,[side*1.58,-.38,.6],[.55,.48,2.45]);
   k.box(armor,[side*1.25,1.15,2.45],[.14,.92,1.05],[0,0,side*-.28]);
   // Twin VTOL engine nacelles + shrouded rotor rings
   k.cyl(dark,[side*2.88,.55,-.1],[.46,.76,.46]);
   k.ball(amber,[side*2.88,.94,-.1],[.17,.17,.17]);
   k.mesh(k.geometry('vtolShroud',()=>new THREE.TorusGeometry(1.92,.09,6,20)),dark,[side*2.88,1.02,-.1],[1,1,1],[Math.PI/2,0,0]);
   const hub=new THREE.Group();hub.position.set(side*2.88,1.02,-.1);root.add(hub);
   k.box(dark,[0,0,0],[3.55,.05,.18],[0,0,0],hub);
   k.box(dark,[0,0,0],[.18,.05,3.55],[0,0,0],hub);
   rotors.push(hub);
  }
  root.userData.enemyType='dropship';
  root.userData.rotors=rotors;
  root.userData.rampHatch=rampHatch;
  const finished=k.finish((e,time,reduced)=>{
   if(reduced){
    rotors.forEach((r,i)=>{r.rotation.y=i*.5;});
   }
   bayGlow.color.set(!reduced&&Math.sin(time*8)>0?'#ff7c5b':'#ff4638');
   rampHatch.rotation.x=reduced?.32:.30+.05*Math.sin(time*3.2);
  });
  if(!compatibility){
   attachAtlasEnemyModel(finished,'enemy-dropship',{loader:options.loader,quality:options.quality??'high',preserve:rotors});
  }
  return finished;
 }
 if (!['drone','chaser','shield','bomber'].includes(type)) {
  const model=createDrone(type);model.userData.enemyType=type;return model;
 }
 const model=createOrdinaryAirframe(type,compatibility);
 if(type!=='shield'){
  if(!compatibility){
   const enemyKey=type==='bomber'?'enemy-gunship':'enemy-drone';
   attachAtlasEnemyModel(model,enemyKey,{loader:options.loader,quality:options.quality??'high'});
  }
  return model;
 }
 const k=kit('Escort shield field'),shield=k.root;
 const shieldUniforms=compatibility?null:{
  uTime:{value:0},
  uFlash:{value:0},
  uCharge:{value:1}
 };
 const barrier=compatibility
  ? k.light('#83c0ff',.11)
  : new THREE.ShaderMaterial({
   transparent:true,
   depthWrite:false,
   side:THREE.DoubleSide,
   forceSinglePass:true,
   blending:THREE.AdditiveBlending,
   uniforms:shieldUniforms,
   vertexShader:`varying vec2 vUv; varying vec3 vViewPos; varying vec3 vNormalDir;
    void main(){
     vUv=uv;
     vec4 mv=modelViewMatrix*vec4(position,1.0);
     vViewPos=-mv.xyz;
     vNormalDir=normalize(normalMatrix*normal);
     gl_Position=projectionMatrix*mv;
    }`,
   fragmentShader:`uniform float uTime; uniform float uFlash; uniform float uCharge;
    varying vec2 vUv; varying vec3 vViewPos; varying vec3 vNormalDir;
    void main(){
     vec3 V=normalize(vViewPos);
     vec3 N=normalize(vNormalDir);
     float fresnel=pow(1.0-abs(dot(N,V)),2.1);
     vec2 g=vec2(vUv.x*18.0,vUv.y*5.2);
     vec2 h1=abs(fract(g)-0.5);
     vec2 h2=abs(fract(g+vec2(0.5,0.5))-0.5);
     float hex=min(max(h1.x,h1.y),max(h2.x,h2.y));
     float lattice=smoothstep(0.41,0.49,hex);
     float scan=0.5+0.5*sin(vUv.y*12.566-uTime*4.2+vUv.x*6.283);
     float pulse=mix(0.45,1.0,scan)*clamp(uCharge,0.2,1.0);
     vec3 baseTint=mix(vec3(1.0,0.52,0.24),vec3(0.32,0.72,1.0),smoothstep(0.15,0.45,uCharge));
     vec3 col=mix(baseTint,vec3(0.88,0.97,1.0),uFlash*0.75+lattice*0.45);
     float alpha=(0.06+fresnel*0.26+lattice*0.18*pulse+uFlash*0.22)*smoothstep(0.0,0.12,vUv.x)*(1.0-smoothstep(0.88,1.0,vUv.x));
     gl_FragColor=vec4(col,clamp(alpha,0.0,0.78));
    }`
  });
 const rim=k.light('#96c9ff',.74);
 k.mesh(new THREE.CylinderGeometry(12,12,3.4,26,1,true,Math.PI-1.05,2.1),barrier);
 for(const y of [-1.7,1.7])k.mesh(arcBand(12,.13,-1.05,1.05,24),rim,[0,y,0]);
 for(const a of [-1.05,0,1.05])k.beam(rim,[Math.sin(a)*12,-1.7,-Math.cos(a)*12],[Math.sin(a)*12,1.7,-Math.cos(a)*12],.055);
 k.finish();shield.visible=false;model.add(shield);
 const updateHull=model.userData.update,disposeHull=model.userData.dispose;
 model.userData.shield=shield;
 model.userData.update=(e,time,reduced)=>{
  updateHull(e,time,reduced);
  shield.visible=!!e.shieldActive;shield.rotation.y=-((e.shieldAngle??e.angle)-e.angle);shield.scale.setScalar((e.shieldRadius??12)/12);
  const flash=(e.shieldFlash??0)>0;
  if(shieldUniforms){
   shieldUniforms.uTime.value=reduced?0:time;
   shieldUniforms.uFlash.value=flash?1:0;
   shieldUniforms.uCharge.value=e.shieldCharge??1;
  }else{
   barrier.opacity=flash?.22:.09+.05*(e.shieldCharge??1);
  }
  rim.opacity=flash?.95:.7;rim.color.set(flash?'#eef7ff':'#96c9ff');
 };
 model.userData.dispose=()=>{shield.userData.dispose();disposeHull();};
 if(!compatibility){
  attachAtlasEnemyModel(model,'enemy-gunship',{loader:options.loader,quality:options.quality??'high',preserve:[shield]});
 }
 return model;
}

/** Environmental warnings are meshes, including arcs and flight lanes. */
export function createMapHazard(descriptor){
 const k=kit('Environmental '+descriptor.kind),root=k.root;
 const metal=k.paint('#708b96'),dark=k.paint('#263b4e'),amber=k.paint('#d69960'),cream=k.paint('#e7ddc7'),glass=k.paint('#4f8c9d');
 const warning=k.light('#ffd086',.68),soft=k.light('#ffc779',.08),boltMaterial=k.light('#dcd4ff',.7);
 let update=()=>{};
 if(descriptor.kind==='cargo'){
  const anchor=descriptor.anchor,arm=descriptor.arm??16;
  for(const x of [-1.12,1.12])for(const z of [-1.12,1.12])k.box(metal,[anchor.x+x,14,anchor.z+z],[.3,28,.3]);
  for(let y=2;y<28;y+=4){k.box(dark,[anchor.x,y,anchor.z],[2.8,.16,2.8]);for(const s of [-1,1])k.beam(metal,[anchor.x-1.1,y,anchor.z+s*1.1],[anchor.x+1.1,y+3.5,anchor.z+s*1.1],.07);}
  k.box(amber,[anchor.x,24.2,anchor.z],[2.6,2.6,2.6]);k.box(glass,[anchor.x,24.5,anchor.z-1.33],[2.2,.8,.04]);
  const boom=new THREE.Group();boom.position.set(anchor.x,28,anchor.z);root.add(boom);
  k.box(amber,[0,0,(5-arm)/2],[1.05,.5,arm+5],[0,0,0],boom);k.box(dark,[0,-.6,4],[2.2,1.1,2.2],[0,0,0],boom);
  k.beam(metal,[0,2.1,0],[0,.2,-arm],.08,boom);k.beam(metal,[0,2.1,0],[0,.2,5],.08,boom);
  const load=new THREE.Group();root.add(load);k.box(amber,[0,0,0],[5.6,3.8,4.6],[0,0,0],load);
  for(const s of [-1,1]){k.box(dark,[s*2.84,0,0],[.1,3.9,4.7],[0,0,0],load);k.box(warning,[s*1.7,0,-2.34],[.24,3.8,.06],[0,0,0],load);k.box(warning,[s*1.7,1.94,0],[.24,.06,4.6],[0,0,0],load);}
  const rope=k.cyl(metal,[anchor.x,24,anchor.z],[.06,8,.06]);rope.userData.dynamic=true;
  const path=new THREE.Group();path.position.set(anchor.x,18,anchor.z);root.add(path);
  const from=descriptor.fromAngle??-.9,to=descriptor.toAngle??1.05,r=descriptor.r??4.4;
  k.mesh(arcBand(arm,2*r,from,to,28),soft,[0,0,0],[1,1,1],[0,0,0],path);
  for(const radius of [arm-r,arm+r])k.mesh(arcBand(radius,.12,from,to,28),warning,[0,.03,0],[1,1,1],[0,0,0],path);
  k.freezeGroup(boom,{mergePaint:true});
  k.freezeGroup(load,{mergePaint:true});
  k.freezeGroup(path);
  k.freezeGroup(root,{mergePaint:true});
  const boundary=k.mesh(arcBand(r,.14,0,TAU,32),warning);boundary.userData.dynamic=true;root.userData.boundary=boundary;root.userData.load=load;
  update=h=>{load.position.set(h.x,h.y??18,h.z);load.rotation.y=-(h.angle??0);boom.rotation.y=-Math.atan2(h.x-anchor.x,-(h.z-anchor.z));const top=(h.y??18)+1.9;rope.position.set(h.x,(28+top)/2,h.z);rope.scale.y=Math.max(.1,28-top);boundary.position.set(h.x,h.y??18,h.z);path.visible=h.phase!=='idle';boundary.visible=h.phase!=='idle';};
 }else if(descriptor.kind==='traffic'){
  const [a,b]=descriptor.path,length=Math.hypot(b.x-a.x,b.z-a.z),heading=Math.atan2(b.x-a.x,-(b.z-a.z)),radius=descriptor.r??4.3;
  const lane=new THREE.Group();lane.position.set(a.x,18,a.z);lane.rotation.y=-heading;root.add(lane);
  for(const s of [-1,1])k.beam(warning,[s*radius,0,0],[s*radius,0,-length],.065,lane);
  for(let d=8;d<length;d+=17)for(const s of [-1,1])k.beam(warning,[s*.8,0,-d+.7],[0,0,-d-.7],.065,lane);
  const aircraft=new THREE.Group();root.add(aircraft);
  k.mesh(prism([[0,-4],[.68,-2.7],[.58,2.8],[0,3.8],[-.58,2.8],[-.68,-2.7]],-.38,.38),cream,[0,0,0],[1,1,1],[0,0,0],aircraft);
  k.mesh(prism([[-4,.1],[-2.7,-.8],[2.7,-.8],[4,.1],[3.5,.8],[-3.5,.8]],-.08,.08),dark,[0,0,0],[1,1,1],[0,0,0],aircraft);
  k.box(glass,[0,.44,-1.85],[.85,.25,1.15],[0,0,0],aircraft);k.box(dark,[0,.35,2.8],[2.7,.12,.6],[0,0,0],aircraft);k.box(amber,[0,.8,2.8],[.14,1,.75],[0,0,0],aircraft);
  for(const s of [-1,1]){k.cyl(amber,[s*2,-.22,-.3],[.34,1.7,.34],[Math.PI/2,0,0],aircraft);k.ball(warning,[s*3.8,.12,.15],[.14,.1,.18],[0,0,0],aircraft);}
  k.freezeGroup(lane);
  k.freezeGroup(aircraft,{mergePaint:true});
  const boundary=k.mesh(arcBand(radius,.12,0,TAU,32),warning);boundary.userData.dynamic=true;root.userData.boundary=boundary;root.userData.aircraft=aircraft;
  update=h=>{lane.visible=h.phase!=='idle';aircraft.visible=h.phase==='active';aircraft.position.set(h.x,h.y??18,h.z);aircraft.rotation.y=-(h.angle??heading);boundary.visible=h.phase==='active';boundary.position.copy(aircraft.position);};
 }else if(descriptor.kind==='fire'){
  const radius=descriptor.r??12,ground=1.4-18;
  const flames=new THREE.Group(),smoke=new THREE.Group(),embers=new THREE.Group();
  flames.name='Heat-burst flames';flames.position.y=ground;smoke.name='Rising smoke';embers.name='Heat-ring embers';root.add(flames,smoke,embers);
  const coal=k.paint('#342729'),flame=k.light('#ff7038'),core=k.light('#ffd990'),emberMaterial=k.light('#ffc778');
  const smokeMaterial=k.light('#5e5256',.28);
  smokeMaterial.map=getWispyCloudTexture();
  smokeMaterial.depthWrite=false;
  const cone=k.geometry('flame',()=>new THREE.ConeGeometry(1,1,16)),emberGeometry=k.geometry('ember',()=>new THREE.OctahedronGeometry(1,0));
  const smokeCardGeo=k.geometry('smokeCard',()=>new THREE.PlaneGeometry(1,1));
  k.cyl(coal,[0,ground,0],[radius*.72,.16,radius*.72]);
  const glow=k.cyl(soft,[0,ground+.14,0],[radius*.85,.035,radius*.85]);glow.userData.dynamic=true;
  const boundary=k.mesh(arcBand(radius,.22,0,TAU,40),warning);boundary.userData.dynamic=true;
  const fillDisc=k.mesh(new THREE.CircleGeometry(radius,32),soft,[0,.05,0],[1,1,1],[-Math.PI/2,0,0]);fillDisc.userData.dynamic=true;
  const heatRing=k.mesh(arcBand(radius*.78,.16,0,TAU,36),warning,[0,.12,0]);heatRing.userData.dynamic=true;
  for(let i=0;i<7;i++){
   const angle=i*TAU/6,spread=i===6?0:radius*.4,x=Math.sin(angle)*spread,z=-Math.cos(angle)*spread;
   const height=i===6?24:18+(i%3)*1.6,width=i===6?radius*.21:radius*.17;
   k.mesh(cone,flame,[x,height/2,z],[width,height,width],[0,angle,(i%2?1:-1)*.05],flames);
   k.mesh(cone,core,[x,height*.34,z],[width*.56,height*.68,width*.56],[0,angle,0],flames);
  }
  const clouds=[];
  for(let i=0;i<6;i++){
   const x=(i%2?1:-1)*(1+i*.65),y=6.5+i*2.1,z=Math.sin(i*1.8)*2;
   const w=radius*(.55+i*.08),h=radius*(.44+i*.06);
   const puff=k.mesh(smokeCardGeo,smokeMaterial,[x,y,z],[w,h,1],[-Math.PI*.36+(i%3)*.16,(i*.9),0],smoke);
   puff.userData.dynamic=true;
   clouds.push({puff,x,y,z});
  }
  const sparks=[];
  for(let i=0;i<10;i++){
   const angle=i*2.399963,spread=radius*(.18+.055*(i%6));
   const spark=k.mesh(emberGeometry,emberMaterial,[Math.sin(angle)*spread,ground+2+i*2,-Math.cos(angle)*spread],[.16,.4,.16],[0,angle,.3],embers);
   sparks.push({spark,x:spark.position.x,y:spark.position.y,z:spark.position.z});
  }
  k.freezeGroup(flames);
  Object.assign(root.userData,{boundary,heatRing,flames,smoke,embers});
  update=(h,time,reduced)=>{
   root.position.set(h.x,h.y??18,h.z);const active=h.phase==='active',visible=h.phase!=='idle';
   boundary.visible=visible;fillDisc.visible=visible;heatRing.visible=active;flames.visible=active;embers.visible=visible;
   fillDisc.scale.setScalar(active?1:.15+.85*clamp(h.phaseProgress??0,0,1));
   glow.visible=visible;smokeMaterial.opacity=active?.34:visible?.22:.10;
   // Steady materials and fixed reduced-motion silhouettes avoid strobes.
   flames.scale.y=reduced?1:.96+Math.sin(time*1.7)*.035;
   heatRing.scale.setScalar(reduced?1:.8+.2*clamp(h.phaseProgress??0,0,1));
   for(const {puff,x,y,z} of clouds)puff.position.set(x+(reduced?0:Math.sin(time*.35+y)*.7),y,z+(reduced?0:Math.sin(time*.25+x)*.5));
   for(const {spark,x,y,z} of sparks)spark.position.set(x+(reduced?0:Math.sin(time*.8+y)*.35),y+(reduced?0:Math.sin(time*.6+x)*1.1),z);
  };
 }else{
  const snowy=descriptor.effect==='snow',radius=descriptor.r??14,cloud=new THREE.Group(),bolt=new THREE.Group(),gust=new THREE.Group();root.add(cloud,bolt,gust);
  cloud.name='Wispy storm cloud deck';
  const cloudTex=getWispyCloudTexture();
  const cloudCanopyMat=k.light(snowy?'#b8d4e3':'#5e738c',snowy?.42:.50);
  const cloudBellyMat=k.light(snowy?'#7c9bad':'#2e3c52',snowy?.34:.44);
  cloudCanopyMat.map=cloudTex;cloudCanopyMat.depthWrite=false;
  cloudBellyMat.map=cloudTex;cloudBellyMat.depthWrite=false;
  const cloudCardGeo=k.geometry('cloudCard',()=>new THREE.PlaneGeometry(1,1));
  // Soft layered radial-FBM cloud cards replace blocky polygonal spheres from every chase/overview angle.
  const puffs=[
   [-.58,13.6,-.28,1.15,.85,-.22,0,true],[-.18,14.5,-.10,1.35,.95,-.16,.35,true],
   [.24,14.2,-.34,1.25,.88,-.20,-.42,true],[.60,13.3,-.18,1.08,.78,-.24,.25,true],
   [-.36,12.5,-.22,1.18,.82,-.46,.15,false],[.08,12.4,-.24,1.32,.86,-.42,-.28,false],
   [.44,12.6,-.26,1.06,.76,-.48,.48,false],[0,13.8,-.22,1.55,1.25,-Math.PI*.5,0,true]
  ];
  for(const [ox,oy,oz,sw,sh,rx,ry,upper] of puffs){
   k.mesh(cloudCardGeo,upper?cloudCanopyMat:cloudBellyMat,[ox*radius,oy,oz*radius],[radius*sw,radius*sh,1],[rx,ry,0],cloud);
  }
  const boundary=k.mesh(arcBand(radius,.18,0,TAU,40),warning);boundary.userData.dynamic=true;root.userData.boundary=boundary;
  const stormFill=k.mesh(new THREE.CircleGeometry(radius,32),soft,[0,.05,0],[1,1,1],[-Math.PI/2,0,0]);stormFill.userData.dynamic=true;
  const segments=[[[-1,13,0],[1,9,-.5]],[[1,9,-.5],[-1.5,5,.3]],[[-1.5,5,.3],[.4,.2,0]]];
  if(!snowy)for(const [a,b] of segments)k.beam(boltMaterial,a,b,.13,bolt);
  if(snowy){
   const snow=k.light('#d5f0ff',.75);
   for(let i=0;i<3;i++)k.mesh(arcBand(radius*(.56+i*.12),.14,-1.1+i*.7,1.2+i*.7,18),snow,[0,i*.65,0],[1,1,1],[0,0,0],gust);
   for(let i=0;i<5;i++){
    const angle=i*2.4,x=Math.sin(angle)*radius*.48,z=-Math.cos(angle)*radius*.48,y=1+i*.85;
    for(const a of [0,Math.PI/3,Math.PI*2/3])k.beam(snow,[x+Math.cos(a)*.5,y,z+Math.sin(a)*.5],[x-Math.cos(a)*.5,y,z-Math.sin(a)*.5],.055,gust);
   }
  }
  for(let i=0;i<3;i++)k.mesh(arcBand(radius*.72,.09,i*TAU/3,i*TAU/3+.72,8),soft,[0,.3,0]);
  k.freezeGroup(cloud);
  k.freezeGroup(bolt);
  k.freezeGroup(gust);
  Object.assign(root.userData,{bolt,gust,cloud,effect:descriptor.effect});
  update=(h,time,reduced)=>{root.position.set(h.x,h.y??18,h.z);boundary.visible=h.phase!=='idle';stormFill.visible=h.phase!=='idle';stormFill.scale.setScalar(h.phase==='active'?1:.15+.85*clamp(h.phaseProgress??0,0,1));cloud.rotation.y=reduced?0:Math.sin(time*.12)*.035;bolt.visible=!snowy&&h.phase==='active';gust.visible=snowy&&h.phase==='active';gust.rotation.y=-(h.angle??0)+(reduced?0:Math.sin(time*.4)*.12);boltMaterial.opacity=reduced?.6:.2+.6*Math.sin(Math.PI*clamp(h.phaseProgress??0,0,1));};
 }
 root.userData.hazardKind=descriptor.kind;
 return k.finish((h,time,reducedMotion=false)=>{
  update(h,time,reducedMotion);
  if(root.userData.phase!==h.phase){
   root.userData.phase=h.phase;const active=h.phase==='active',snow=descriptor.effect==='snow';
   warning.color.set(snow?(active?'#a94d29':'#ad6e22'):(active?'#ffae81':'#ffd086'));
   warning.opacity=snow?(active?.96:.9):(active?.72:.6);
  }
  root.visible=descriptor.kind!=='traffic'||h.phase!=='idle';
 });
}

export function createBombWarning(){
 const k=kit('Bomb impact warning'),root=k.root,outerMaterial=k.light('#ff8a61',.82),innerMaterial=k.light('#ffd2a2',.72),fillMaterial=k.light('#ff7442',.18);
 const outer=k.mesh(arcBand(1,.055,0,TAU,32),outerMaterial),inner=k.mesh(arcBand(1,.035,0,TAU,28),innerMaterial);inner.userData.dynamic=true;outer.userData.dynamic=true;
 const fillDisc=k.mesh(new THREE.CircleGeometry(1,28),fillMaterial,[0,.01,0],[1,1,1],[-Math.PI/2,0,0]);fillDisc.userData.dynamic=true;
 const airCross=new THREE.Group();root.add(airCross);
 k.box(outerMaterial,[0,0,0],[1.9,.035,.045],[0,0,0],airCross);
 k.box(outerMaterial,[0,0,0],[.045,1.9,.035],[0,0,0],airCross);
 k.freezeGroup(airCross);
 k.box(innerMaterial,[0,.02,0],[.5,.025,.06],[0,Math.PI/4,0]);k.box(innerMaterial,[0,.02,0],[.06,.025,.5],[0,Math.PI/4,0]);
 return k.finish((h,time,reduced=false)=>{root.position.set(h.x,h.y??18,h.z);root.scale.setScalar(h.r??10);const progress=clamp(h.age/Math.max(.1,h.delay),0,1);inner.scale.setScalar(reduced?.62:1-progress*.85);fillDisc.scale.setScalar(reduced?.5:Math.max(.05,progress));const isFlak=h.kind==='flak',isBarrage=h.kind==='barrage';airCross.visible=isFlak||isBarrage;fillMaterial.color.set(isBarrage?'#ff2e55':isFlak?'#ff4f38':'#ff7442');fillMaterial.opacity=h.hit?.06:(isBarrage?.16:isFlak?.14:.10)+.14*progress;outerMaterial.color.set(isBarrage?'#ff355e':isFlak?'#ff5740':h.kind==='bomb'?'#ff8a61':'#ff785b');outerMaterial.opacity=h.hit?.24:.86;innerMaterial.opacity=h.hit?.2:.76;});
}

// Local X spans the escape lane, local Z follows the attack, and Y bounds the
// altitude occupied by the pulse. All three extents come from the live cue.
export function createBossSignal() {
  const k = kit('Boss signal');
  const rails = k.light('#ffa548', .74);
  const band = k.light('#ff733c', .15);
  const route = k.light('#b5f7ff', .97);
  const lane = k.root;
  for (const side of [-1, 1]) {
    for (const height of [-1, 1]) {
      k.box(rails, [side, height, 0], [.037, .055, 2]);
      k.box(rails, [0, height, side], [2, .055, .009]);
    }
    for (const station of [-1, 0, 1]) {
      k.box(rails, [side, 0, station], [.032, 2, .007]);
    }
  }
  // A translucent cross-section keeps aircraft and projectiles visible inside.
  const slice = k.mesh(new THREE.PlaneGeometry(2, 2), band, [0, 0, 0], [1, 1, 1], [-Math.PI / 2, 0, 0]);
  slice.userData.dynamic = true;

  // Four solid chevrons point away from the marked height band. They remain
  // readable as shapes in reduced motion and in the canvas fallback.
  const arrowVertices = [];
  for (const side of [-1, 1]) {
    for (const station of [-.5, .5]) {
      const point = (x, y) => [side + x, y, station];
      const left = point(-.28, 1.12), top = point(0, 1.92), right = point(.28, 1.12);
      const inner = point(0, 1.51);
      arrowVertices.push(...left, ...inner, ...top, ...top, ...inner, ...right);
    }
  }
  const arrows = new THREE.BufferGeometry();
  arrows.setAttribute('position', new THREE.Float32BufferAttribute(arrowVertices, 3));
  const escapeMarks = k.mesh(arrows, route);
  escapeMarks.userData.dynamic = true;

  // A broken mint reticle follows the actual boss during its recovery opening.
  const core = new THREE.Group();
  const aperture = k.light('#9dffe5', .98);
  const bracket = arcBand(6.6, .66, -.48, .48, 10);
  for (let i = 0; i < 4; i++) k.mesh(bracket, aperture, [0, 0, 0], [1, 1, 1], [0, i * Math.PI / 2, 0], core);
  k.freezeGroup(core);

  const root = new THREE.Group();
  k.finish();
  root.add(lane, core);
  // Shared geometry/material lifetime is owned by the kit.
  root.userData.dispose = () => { lane.userData.dispose(); root.removeFromParent(); };
  root.userData.update = (boss, time = 0, reduced = false) => {
    const encounter = boss?.encounter;
    const cue = encounter?.lane;
    lane.visible = !!cue && (encounter.phase === 'tell' || encounter.phase === 'strike');
    core.visible = !!encounter?.coreOpen;
    root.visible = lane.visible || core.visible;
    if (core.visible) {
      core.position.set(boss.x, boss.y + 2, boss.z);
      core.rotation.y = reduced ? 0 : time * 1.1;
    }
    if (!lane.visible) return;
    lane.position.set(cue.x, cue.y, cue.z);
    lane.rotation.y = -cue.angle;
    lane.scale.set(cue.halfWidth, cue.halfHeight, cue.halfLength);
    escapeMarks.scale.y = cue.escape === 'down' ? -1 : 1;
    const striking = encounter.phase === 'strike';
    const pulse = reduced ? 1 : 0.72 + 0.28 * Math.sin(time * 9);
    rails.color.set(striking ? '#ff7159' : '#ffa548');
    rails.opacity = striking ? 0.92 : 0.65 * pulse;
    band.opacity = striking ? .45 : .14 + .06 * pulse;
  };
  root.visible = false;
  return root;
}
