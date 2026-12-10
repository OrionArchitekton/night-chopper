import { createSurvivor as createFlightSurvivor } from './rescue-crew.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { addEmberShoulder } from './ember-shoulder.js';
import { createBuildingFacades } from './building-facades.js';
import { getMapLayout } from './map-layouts.js';
import { buildRailCutCores } from './nc32-glacier-cut.js';
import { configureWorldTheme, themeBuildingColors, buildThemeLand, buildThemeScenery, getBiomeVisualIdentity } from './world-themes.js';
import { createSurfacePbrMaps } from './procedural-textures.js';
import { createBroadleafCanopyGeometry, createConiferCrownGeometry } from './vegetation-geometry.js';
import { sharedDepthUniforms } from './post-effects.js';
import { MAX_DYNAMIC_LIGHTS, attachMultiLightShader } from './multi-light.js';
import { upgradeWorldTrafficVehicles, upgradeHarborBoats, upgradeHarborContainers } from './living-world-props.js';
import { createFoundationPlinths } from './foundation-plinths.js';
import { enhanceDistrictWater, createVesselWakeQuads, updateWater } from './district-water.js';

// Every factory owns its resources. The city batches repeated parts into instanced meshes.
const TAU = Math.PI * 2;
const up = new THREE.Vector3(0, 1, 0);
const solid = (color, roughness = .7, metalness = .12) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
const glow = (color, intensity = 1.6) => new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: intensity, roughness: .45 });
function random(seed = 47) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function addMesh(group, geometry, material, position = [0, 0, 0], scale = [1, 1, 1], rotation = [0, 0, 0]) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(...position); mesh.scale.set(...scale); mesh.rotation.set(...rotation);
  mesh.castShadow = true; mesh.receiveShadow = true; group.add(mesh); return mesh;
}
function rod(group, a, b, radius, material, sides = 8) {
  const start = new THREE.Vector3(...a), end = new THREE.Vector3(...b), delta = end.clone().sub(start);
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, delta.length(), sides), material);
  mesh.position.copy(start.add(end).multiplyScalar(.5)); mesh.quaternion.setFromUnitVectors(up, delta.normalize());
  mesh.castShadow = true; group.add(mesh); return mesh;
}
function surface(group, points, material) {
  const geometry = new THREE.BufferGeometry();
  const vertices = [];
  for (let i = 1; i < points.length - 1; i++) vertices.push(...points[0], ...points[i], ...points[i + 1]);
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3)); geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, material); group.add(mesh); return mesh;
}
function disposeGroup(group, owned = []) {
  const geometries = new Set(owned.filter(r => r.isBufferGeometry)), materials = new Set(owned.filter(r => r.isMaterial)), textures = new Set();
  group.traverse(o => { if (o.isInstancedMesh) o.dispose(); if (o.geometry) geometries.add(o.geometry); const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : []; for (const m of mats) materials.add(m); });
  // Final owner release cancels late image callbacks. GPU context recovery
  // still calls material.dispose() directly and retains the CPU image data.
  for (const material of materials) {
    material.userData.releaseOwnedAssets?.();
    for (const value of Object.values(material)) if (value?.isTexture) textures.add(value);
    for (const [key, uniform] of Object.entries(material.uniforms || {})) {
      if (key !== 'uDepthTex' && key !== 'uReflectionMap' && uniform?.value?.isTexture) textures.add(uniform.value);
    }
  }
  geometries.forEach(g => g.dispose()); textures.forEach(t => t.dispose()); materials.forEach(m => m.dispose()); group.removeFromParent();
}

function bakeShorelineSdf(layout, kind) {
  const size = 384;
  const data = new Uint8Array(size * size * 4);
  const rects = [...layout.land];
  if (kind === 'harbor') rects.push({ x: 106, z: 26, w: 14, d: 54 }, { x: 38, z: 83, w: 72, d: 17 });
  const maxDist = 26;
  for (let py = 0; py < size; py++) {
    const z = -120 + (py + 0.5) / size * 240;
    for (let px = 0; px < size; px++) {
      const x = -140 + (px + 0.5) / size * 280;
      let minD = maxDist;
      for (let i = 0; i < rects.length; i++) {
        const r = rects[i];
        const dx = Math.max(0, Math.abs(x - r.x) - r.w * 0.5);
        const dz = Math.max(0, Math.abs(z - r.z) - r.d * 0.5);
        const d = Math.hypot(dx, dz);
        if (d < minD) minD = d;
        if (minD === 0) break;
      }
      const sdf = Math.round(Math.max(0, Math.min(1, minD / maxDist)) * 255);
      const bathy = Math.round(Math.max(0, Math.min(1, Math.sqrt(Math.min(1, minD / 18)))) * 255);
      const idx = (py * size + px) * 4;
      data[idx] = sdf; data[idx + 1] = bathy; data[idx + 2] = sdf; data[idx + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.name = 'shoreline-sdf';
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.minFilter = tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

export function createHelicopter(color = '#ff8754') {
  const group = new THREE.Group(); group.name = 'Afterlight rescue helicopter';
  const orange = solid(color, .38, .3), cream = solid('#f2e9d2', .43, .2), trim = solid('#114c57', .4, .35);
  orange.side = THREE.DoubleSide;
  const black = solid('#172331', .52, .48), metal = solid('#899fa4', .35, .7), glass = new THREE.MeshStandardMaterial({color:'#80d8e9',emissive:'#143846',emissiveIntensity:.5,metalness:.78,roughness:.16,side:THREE.DoubleSide});
  const box = new THREE.BoxGeometry(1,1,1), sphere = new THREE.SphereGeometry(1,12,8);
  // Faceted longitudinal hull: a broad cockpit, slim waist and tapered rear fairing.
  const rings = [[-2.6,.22,.34,-.2],[-2.1,.78,.7,-.06],[-1.15,1.02,.98,.02],[.6,.99,.95,.02],[1.6,.64,.65,.12],[2,.28,.32,.2]];
  const vertices = [], indices = [], count = 10;
  for (const [z,rx,ry,cy] of rings) for(let i=0;i<count;i++){const a=TAU*i/count;vertices.push(Math.sin(a)*rx,Math.cos(a)*ry+cy,z);}
  for(let r=0;r<rings.length-1;r++)for(let i=0;i<count;i++){const j=(i+1)%count,a=r*count+i,b=r*count+j,c=(r+1)*count+i,d=(r+1)*count+j;indices.push(a,c,b,b,c,d);}
  for(let i=1;i<count-1;i++)indices.push(0,i,i+1,(rings.length-1)*count,(rings.length-1)*count+i+1,(rings.length-1)*count+i);
  const hullGeometry=new THREE.BufferGeometry();hullGeometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));hullGeometry.setIndex(indices);hullGeometry.computeVertexNormals();
  addMesh(group,hullGeometry,orange);
  addMesh(group,sphere,cream,[0,-.47,-.2],[.91,.46,1.9]);
  // Wraparound cockpit glass, split down the windshield by the central frame.
  surface(group,[[-.08,.32,-2.49],[-.68,.32,-2.13],[-.7,.77,-1.35],[-.08,.91,-1.18]],glass);
  surface(group,[[.08,.32,-2.49],[.08,.91,-1.18],[.7,.77,-1.35],[.68,.32,-2.13]],glass);
  for(const side of [-1,1]){
    surface(group,[[side*.77,.25,-2.08],[side*.99,.21,-.57],[side*.94,.81,-.57],[side*.73,.79,-1.32]],glass);
    surface(group,[[side*1.006,.19,-.34],[side*1.008,.2,.58],[side*.945,.74,.58],[side*.986,.78,-.34]],glass);
    addMesh(group,box,trim,[side*1.005,-.08,.05],[.045,.14,2.5]);
    addMesh(group,box,cream,[side*1.015,-.13,1],[.055,.15,.62]);
    addMesh(group,box,cream,[side*1.02,-.12,1],[.055,.58,.15]);
    addMesh(group,box,black,[side*1.018,.09,.69],[.045,.08,.24]);
    // Cabin sliding door frame, hinges, running step and skids.
    rod(group,[side*1.018,-.45,-.42],[side*1.018,.79,-.42],.025,trim,6);
    rod(group,[side*.68,-.64,-1.15],[side*1.21,-1.39,-1.15],.075,metal);
    rod(group,[side*.66,-.55,1.02],[side*1.21,-1.39,1.02],.075,metal);
    rod(group,[side*1.21,-1.41,-1.85],[side*1.21,-1.41,1.78],.095,black);
    rod(group,[side*1.21,-1.41,-1.85],[side*1.21,-1.18,-2.17],.095,black);
    addMesh(group,box,trim,[side*1.06,-.73,.05],[.38,.085,1.34]);
    addMesh(group,new THREE.CylinderGeometry(.28,.28,1.35,10),orange,[side*.48,1.02,.32],[1,1,1],[Math.PI/2,0,0]);
    addMesh(group,new THREE.CylinderGeometry(.19,.22,.38,10),black,[side*.48,1.02,1.1],[1,1,1],[Math.PI/2,0,0]);
    addMesh(group,sphere,glow(side<0?'#ff5d62':'#69f7c7',3),[side*1.05,.18,.92],[.105,.09,.1]);
  }
  const tail = new THREE.Mesh(new THREE.CylinderGeometry(.16,.38,4.2,8),orange);tail.rotation.x=Math.PI/2;tail.position.set(0,.45,3.7);tail.castShadow=true;group.add(tail);
  addMesh(group,box,trim,[0,.63,4.53],[2.25,.1,.46]);
  surface(group,[[0,.55,4.5],[0,2.15,5.59],[0,2.12,6.02],[0,.52,5.83]],orange);
  surface(group,[[.02,1.48,5.38],[.02,1.8,5.6],[.02,1.78,5.97],[.02,1.44,5.9]],cream);
  rod(group,[0,1.02,.05],[0,1.77,.05],.11,metal);
  const rotor=new THREE.Group();rotor.position.set(0,1.79,.05);group.add(rotor);
  const bladeBlack=black.clone();bladeBlack.transparent=true;
  const bladeCream=cream.clone();bladeCream.transparent=true;
  addMesh(rotor,new THREE.CylinderGeometry(.24,.24,.13,10),black);
  for(let i=0;i<4;i++){const blade=new THREE.Group();blade.rotation.y=i*Math.PI/2;rotor.add(blade);addMesh(blade,box,bladeBlack,[2.3,.015,.08],[4.15,.045,.23],[0,-.025,0]);addMesh(blade,box,bladeCream,[4.2,.017,.08],[.35,.047,.23]);}
  const rotorBlurMat=new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,side:THREE.DoubleSide,
    uniforms:{uTime:{value:0},uBoost:{value:0},uColor:{value:new THREE.Color('#dff6fa')},uTip:{value:new THREE.Color('#f7e8bc')}},
    vertexShader:`varying vec2 vUv;void main(){vUv=uv*2.0-1.0;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
    fragmentShader:`
      uniform float uTime,uBoost;uniform vec3 uColor,uTip;varying vec2 vUv;
      void main(){
        float r=length(vUv);if(r>1.0||r<0.10)discard;
        float a=atan(vUv.y,vUv.x)+uTime*(16.0+uBoost*12.0);
        float streak=pow(0.5+0.5*cos(a*4.0),3.0);
        float body=smoothstep(0.10,0.28,r)*(1.0-smoothstep(0.84,1.0,r));
        float tip=smoothstep(0.86,0.92,r)*(1.0-smoothstep(0.95,1.0,r));
        vec3 col=mix(uColor,uTip,tip);
        float alpha=(body*(0.065+0.16*streak)+tip*(0.26+0.15*uBoost))*(1.0+0.38*uBoost);
        gl_FragColor=vec4(col,alpha);
      }`
  });
  const disc=addMesh(group,new THREE.CircleGeometry(4.38,48),rotorBlurMat,[0,1.79,.05],[1,1,1],[-Math.PI/2,0,0]);disc.castShadow=false;
  const tailRotor=new THREE.Group();tailRotor.position.set(.23,1.18,5.6);group.add(tailRotor);
  addMesh(tailRotor,new THREE.CylinderGeometry(.1,.1,.27,8),metal,[0,0,0],[1,1,1],[0,0,Math.PI/2]);
  for(let i=0;i<3;i++){const b=addMesh(tailRotor,box,black,[0,0,0],[.055,1.65,.13]);b.rotation.x=i*Math.PI/3;}
  addMesh(group,sphere,black,[0,-.68,-1.74],[.28,.21,.3]);
  addMesh(group,sphere,glow('#eafaff',3),[0,-.77,-1.8],[.15,.08,.15]);
  // Cheap visual pool supplements the one real searchlight. No per-window lights.
  const light=new THREE.SpotLight('#c6f3ff',30,38,.53,.7,1.3);light.position.set(0,-.7,-1.4);light.target.position.set(0,-20,-4);group.add(light,light.target);light.castShadow=false;
  addMesh(group,box,trim,[0,.98,-.83],[.08,.25,.36]);
  group.userData={rotor,tailRotor,light,rotorDisc:disc,bladeMaterials:[bladeBlack,bladeCream],forward:'-Z',dispose:()=>disposeGroup(group)};
  return group;
}

export function createDrone(kind='drone') {
  const group=new THREE.Group();group.name=kind==='boss'?'Heavy patrol gunship':'Patrol drone';
  const body=solid('#34405c',.42,.45),dark=solid('#101d30',.5,.5),accent=glow('#ff526c',2.1),edge=solid('#7c8a9f',.45,.5),box=new THREE.BoxGeometry(1,1,1);
  addMesh(group,new THREE.IcosahedronGeometry(1,0),body,[0,0,0],[1.2,.58,1.55]);
  addMesh(group,box,accent,[0,.04,-1.22],[.7,.15,.12]);
  const rotors=[];
  for(const sx of [-1,1])for(const sz of [-1,1]){
    rod(group,[sx*.42,0,sz*.6],[sx*1.65,.17,sz*1.45],.1,edge);
    const r=new THREE.Group();r.position.set(sx*1.65,.22,sz*1.45);group.add(r);rotors.push(r);
    addMesh(r,new THREE.TorusGeometry(.65,.065,5,16),dark,[0,0,0],[1,1,1],[Math.PI/2,0,0]);
    addMesh(r,box,dark,[0,.03,0],[1.19,.04,.13]);addMesh(r,box,dark,[0,.03,0],[.13,.04,1.19]);
    addMesh(r,new THREE.CylinderGeometry(.12,.12,.2,8),accent,[0,-.08,0]);
  }
  addMesh(group,new THREE.SphereGeometry(.28,8,6),dark,[0,-.49,-.7]);
  if(kind==='boss'||kind==='gunship'){
    group.scale.setScalar(1.9);addMesh(group,box,edge,[0,.55,.12],[.7,.2,1.5]);
    const warningMaterial=new THREE.MeshBasicMaterial({color:'#ff674b'});
    for(const s of [-1,1]){
      const lamp=addMesh(group,box,warningMaterial,[s*.58,.59,-.65],[.25,.12,.65]);
      lamp.userData.warningLight=true;
    }
    for(const s of [-1,1]){addMesh(group,box,body,[s*1.05,-.33,.1],[.48,.4,1.9]);for(const x of [-.12,.12])addMesh(group,new THREE.CylinderGeometry(.1,.1,.6,6),accent,[s*1.05+x,-.34,-1.05],[1,1,1],[Math.PI/2,0,0]);}
  }
  group.userData={rotors,rotor:rotors[0],forward:'-Z',dispose:()=>disposeGroup(group)};return group;
}

// Canvas2D uses material colors and a low-polygon silhouette for its CPU renderer.
export function createSurvivor(workingDeck=false, options={}){
  if (!options.compatibility) return createFlightSurvivor(workingDeck, options);
  const group=new THREE.Group();group.name='Rooftop survivor';const box=new THREE.BoxGeometry(1,1,1),pants=solid('#233c60'),vest=workingDeck?glow('#ff8a32',.5):solid('#ffd76e'),skin=solid('#dca57f'),shoe=solid('#0e2036');
  for(const s of [-1,1]){addMesh(group,box,pants,[s*.16,.34,0],[.23,.6,.25]);addMesh(group,box,shoe,[s*.16,.08,-.06],[.27,.14,.4]);}
  addMesh(group,box,vest,[0,.94,0],[.7,.7,.36]);addMesh(group,box,glow('#fff0b6',.4),[0,.93,-.188],[.63,.11,.025]);
  addMesh(group,new THREE.SphereGeometry(.25,8,6),skin,[0,1.57,0]);
  addMesh(group,new THREE.SphereGeometry(.26,8,6,0,TAU,0,Math.PI/2),solid('#263c4e'),[0,1.65,.015]);
  rod(group,[-.34,1.1,0],[-.55,.66,0],.13,skin);
  const arm=new THREE.Group();arm.position.set(.32,1.18,0);group.add(arm);rod(arm,[0,0,0],[.2,.55,0],.12,skin);addMesh(arm,new THREE.SphereGeometry(.13,6,4),skin,[.2,.61,0]);
  if(workingDeck){
    // Helmet, life jacket and raised signal mitt read from all chase angles.
    const tape=glow('#fff09b',.5);
    addMesh(group,box,tape,[0,.99,0],[.72,.14,.41]);
    addMesh(group,box,vest,[-.43,.94,0],[.24,.40,.34]);
    addMesh(group,box,vest,[.47,1.43,0],[.23,.46,.31]);
    addMesh(group,new THREE.SphereGeometry(.24,8,6),tape,[0,1.73,0],[1.18,.64,1.18]);
    addMesh(arm,box,tape,[.22,.64,0],[.28,.27,.22]);
    group.scale.setScalar(1.3);
  }
  group.userData={arm,dispose:()=>disposeGroup(group)};return group;
}

function mergeBeaconPlumeParts(parts) {
  const _m = new THREE.Matrix4();
  const _p = new THREE.Vector3();
  const _e = new THREE.Euler();
  const _q = new THREE.Quaternion();
  const _s = new THREE.Vector3(1, 1, 1);
  const geos = parts.map(({ geo, pos, rot = [0, 0, 0], alpha }) => {
    const owned = geo.index ? geo.toNonIndexed() : geo;
    if (owned !== geo) geo.dispose();
    for (const attrName of Object.keys(owned.attributes)) {
      if (attrName !== 'position' && attrName !== 'normal' && attrName !== 'uv') {
        owned.deleteAttribute(attrName);
      }
    }
    _p.set(...pos);
    _e.set(...rot);
    _q.setFromEuler(_e);
    _m.compose(_p, _q, _s);
    owned.applyMatrix4(_m);
    const count = owned.attributes.position.count;
    const rgba = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      const o = i * 4;
      rgba[o] = 1;
      rgba[o + 1] = 1;
      rgba[o + 2] = 1;
      rgba[o + 3] = alpha;
    }
    owned.setAttribute('color', new THREE.BufferAttribute(rgba, 4));
    return owned;
  });
  const merged = mergeGeometries(geos, false);
  for (const g of geos) g.dispose();
  if (!merged) throw new Error('Failed to merge beacon plume parts');
  return merged;
}

export function createBeacon(color='#7de9e9',radius=4){
  const group=new THREE.Group();group.name='Rescue locator';
  // Grounded flare canister + glowing flare core & smoke column merged with per-vertex alpha
  const potMat=new THREE.MeshStandardMaterial({color:'#233340',roughness:.55,metalness:.55});
  const pot=addMesh(group,new THREE.CylinderGeometry(.32,.44,.42,10),potMat,[0,.21,0]);
  const plumeMat=new THREE.MeshBasicMaterial({color,vertexColors:true,transparent:true,opacity:1,side:THREE.DoubleSide,depthWrite:false,forceSinglePass:true,toneMapped:false});
  const column=addMesh(group,mergeBeaconPlumeParts([
    {geo:new THREE.SphereGeometry(.26,10,8),pos:[0,.48,0],alpha:1},
    {geo:new THREE.RingGeometry(radius*.88,radius,48),pos:[0,.09,0],rot:[-Math.PI/2,0,0],alpha:.82},
    {geo:new THREE.CylinderGeometry(radius*.52,radius*.22,6.4,20,1,true),pos:[0,3.4,0],alpha:.095},
    {geo:new THREE.CylinderGeometry(radius*.26,radius*.10,5.2,16,1,true),pos:[0,2.75,0],alpha:.14}
  ]),plumeMat);
  const flareCore=column;
  const ring=column;
  const innerPlume=column;
  const diamond=addMesh(group,new THREE.OctahedronGeometry(.5),new THREE.MeshBasicMaterial({color}),[0,6.8,0]);
  group.traverse(o=>{o.castShadow=false;o.receiveShadow=false;});group.userData={ring,column,innerPlume,pot,flareCore,diamond,dispose:()=>disposeGroup(group)};return group;
}

const FARP_SPECS_BY_KIND = Object.freeze({
  harbor: Object.freeze({ id: 'farp', label: 'East Pier FARP', x: 30, y: 1.5, z: -60, radius: 10 }),
  canal: Object.freeze({ id: 'farp', label: 'East Canal FARP', x: 30, y: 1.5, z: 35, radius: 10 }),
  islands: Object.freeze({ id: 'farp', label: 'West Island FARP', x: -54, y: 1.5, z: -44, radius: 10 }),
  canyon: Object.freeze({ id: 'farp', label: 'East Terrace FARP', x: 67, y: 1.5, z: -2, radius: 10 }),
  snow: Object.freeze({ id: 'farp', label: 'Glacier Outpost FARP', x: 65, y: 1.5, z: 65, radius: 10 }),
  citadel: Object.freeze({ id: 'farp', label: 'Bastion Gate FARP', x: -20, y: 1.5, z: -52, radius: 10 }),
  rain: Object.freeze({ id: 'farp', label: 'Northeast Floodbank FARP', x: 58, y: 1.5, z: -34, radius: 10 }),
  wildfire: Object.freeze({ id: 'farp', label: 'North Timber FARP', x: -8, y: 1.5, z: -64, radius: 10 }),
  glacier: Object.freeze({ id: 'farp', label: 'North Shelf FARP', x: -2, y: 1.5, z: -70, radius: 10 }),
  volcano: Object.freeze({ id: 'farp', label: 'North Basalt FARP', x: -14, y: 1.5, z: -52, radius: 10 }),
});

const FORWARD_VESSEL_SPECS_BY_KIND = Object.freeze({
  harbor: Object.freeze({ id: 'forward-vessel', label: 'Coast Guard Cutter', kind: 'cutter', x: 92, y: 2.0, z: 54, radius: 11 }),
  canal: Object.freeze({ id: 'forward-vessel', label: 'Canal Command Launch', kind: 'cutter', x: 52, y: 1.8, z: 0, radius: 10 }),
  islands: Object.freeze({ id: 'forward-vessel', label: 'Afterlight Lifeboat Cutter', kind: 'lifeboat', x: 32, y: 1.8, z: -8, radius: 11 }),
  snow: Object.freeze({ id: 'forward-vessel', label: 'Fjord Support Cutter', kind: 'cutter', x: -20, y: 1.8, z: -10, radius: 10 }),
  rain: Object.freeze({ id: 'forward-vessel', label: 'Delta Response Barge', kind: 'cutter', x: -33, y: 1.8, z: -40, radius: 10 }),
});

const FORWARD_VESSEL_PROFILES = {
  harbor: { length: 23.2, beam: 7.0, ry: -0.15, hull: '#eef3f6', stripe: '#e45c2b', deck: '#324856', bridge: '#f5f8fa', trim: '#19354f', padGlow: '#5ff2dc' },
  canal: { length: 22.4, beam: 6.8, ry: Math.PI / 2, hull: '#1d354f', stripe: '#4de1d7', deck: '#2a4457', bridge: '#dbe6ec', trim: '#12263a', padGlow: '#61ded8' },
  islands: { length: 23.4, beam: 7.2, ry: 0.35, hull: '#17314b', stripe: '#ef6e2e', deck: '#2b4355', bridge: '#ef6e2e', trim: '#f4efe2', padGlow: '#ffd36b' },
  snow: { length: 23.0, beam: 7.0, ry: 0.0, hull: '#b63b2d', stripe: '#edf5f8', deck: '#364d59', bridge: '#e8f1f5', trim: '#233b4d', padGlow: '#7be6f2' },
  rain: { length: 22.6, beam: 6.8, ry: 0.0, hull: '#284351', stripe: '#df8c3b', deck: '#3e5660', bridge: '#dce4de', trim: '#1f343f', padGlow: '#9ef0d6' },
};

function bakeColoredStaticParts(entries) {
  const mat4 = new THREE.Matrix4();
  const posV = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  const euler = new THREE.Euler();
  const sclV = new THREE.Vector3();
  const col = new THREE.Color();
  const baked = entries.map(({ geo, color = '#ffffff', pos = [0, 0, 0], scale = [1, 1, 1], rot = [0, 0, 0] }) => {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    for (const k of Object.keys(g.attributes)) {
      if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    }
    posV.set(...pos);
    euler.set(...rot);
    quat.setFromEuler(euler);
    sclV.set(...scale);
    mat4.compose(posV, quat, sclV);
    g.applyMatrix4(mat4);
    col.set(color);
    const n = g.attributes.position.count;
    const rgb = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      rgb[i * 3] = col.r;
      rgb[i * 3 + 1] = col.g;
      rgb[i * 3 + 2] = col.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(rgb, 3));
    return g;
  });
  const merged = mergeGeometries(baked, false);
  for (const g of baked) g.dispose();
  return merged;
}

export function createFarpExtractionPad(farpSpec, { mapKind = 'harbor' } = {}) {
  if (!farpSpec || !Number.isFinite(farpSpec.x) || !Number.isFinite(farpSpec.z)) return null;
  const group = new THREE.Group();
  group.name = `FARP extraction pad (${farpSpec.label ?? farpSpec.id ?? 'farp'})`;
  const padY = Number.isFinite(farpSpec.y) ? farpSpec.y : 1.5;
  group.position.set(farpSpec.x, padY, farpSpec.z);

  const boxTmp = new THREE.BoxGeometry(1, 1, 1);
  const cylTmp = new THREE.CylinderGeometry(1, 1, 1, 16);
  const coneTmp = new THREE.ConeGeometry(1, 1, 14, 1, true);

  const padR = 5.4;
  const plinthColor = mapKind === 'snow' || mapKind === 'glacier' ? '#466173' : '#263946';
  const deckColor = '#1c2b36';
  const staticParts = [
    // Grounded octagonal apron + asphalt touchdown disc
    { geo: cylTmp, color: plinthColor, pos: [0, -0.22, 0], scale: [padR + 0.55, 0.44, padR + 0.55] },
    { geo: cylTmp, color: deckColor, pos: [0, 0.02, 0], scale: [padR, 0.06, padR] },
    // Crisp white [F] forward-arming & refueling pad marking
    { geo: boxTmp, color: '#f2f7fa', pos: [-1.15, 0.062, 0], scale: [0.46, 0.025, 3.3] },
    { geo: boxTmp, color: '#f2f7fa', pos: [0.22, 0.062, -1.42], scale: [2.35, 0.025, 0.46] },
    { geo: boxTmp, color: '#f2f7fa', pos: [0.02, 0.062, -0.08], scale: [1.85, 0.025, 0.42] },
    // Low-profile fuel & ordnance resupply pallet on pad shoulder (<= 1.65m local height)
    { geo: boxTmp, color: '#4c5c4b', pos: [padR - 0.85, 0.24, -2.35], scale: [1.45, 0.38, 1.15] },
    { geo: cylTmp, color: '#df6c34', pos: [padR - 0.85, 0.58, -2.35], scale: [0.34, 1.02, 0.34], rot: [0, 0, Math.PI / 2] },
    { geo: boxTmp, color: '#d8a441', pos: [padR - 0.85, 0.28, -0.85], scale: [1.18, 0.46, 0.92] },
    // Windsock mast kept low-profile (top at local y=1.58m -> world y=3.08m <= 3.6m)
    { geo: cylTmp, color: '#8ca0ab', pos: [-padR + 0.65, 0.78, -2.4], scale: [0.055, 1.56, 0.055] },
  ];
  const staticGeo = bakeColoredStaticParts(staticParts);
  const staticMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.64, metalness: 0.24 });
  const staticMesh = new THREE.Mesh(staticGeo, staticMat);
  staticMesh.name = 'farp-pad-apron';
  staticMesh.castShadow = true;
  staticMesh.receiveShadow = true;
  group.add(staticMesh);

  // Perimeter status ring + 8 corner beacons merged into 1 emissive mesh
  const ringTmp = new THREE.RingGeometry(padR * 0.84, padR * 0.93, 36);
  ringTmp.rotateX(-Math.PI / 2);
  const beaconParts = [{ geo: ringTmp, color: '#ffffff', pos: [0, 0.068, 0] }];
  for (let i = 0; i < 8; i++) {
    const a = (i * TAU) / 8;
    beaconParts.push({
      geo: cylTmp,
      color: '#ffffff',
      pos: [Math.cos(a) * (padR + 0.18), 0.10, Math.sin(a) * (padR + 0.18)],
      scale: [0.13, 0.16, 0.13],
    });
  }
  const statusGeo = bakeColoredStaticParts(beaconParts);
  ringTmp.dispose();
  const statusMat = new THREE.MeshStandardMaterial({
    color: '#ffb668',
    emissive: '#ffb668',
    emissiveIntensity: 1.85,
    roughness: 0.4,
    vertexColors: true,
    side: THREE.DoubleSide,
  });
  const statusMesh = new THREE.Mesh(statusGeo, statusMat);
  statusMesh.name = 'farp-pad-status-ring';
  statusMesh.castShadow = false;
  group.add(statusMesh);

  // Swaying windsock sleeve at mast head
  const sockGeo = bakeColoredStaticParts([
    { geo: coneTmp, color: '#f06a2b', pos: [0, 0, 0.42], scale: [0.18, 0.84, 0.18], rot: [Math.PI / 2, 0, 0] },
    { geo: cylTmp, color: '#f6fafc', pos: [0, 0, 0.34], scale: [0.145, 0.22, 0.145], rot: [Math.PI / 2, 0, 0] },
  ]);
  const sockMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, side: THREE.DoubleSide });
  const windsock = new THREE.Mesh(sockGeo, sockMat);
  windsock.name = 'farp-pad-windsock';
  windsock.position.set(-padR + 0.65, 1.48, -2.4);
  group.add(windsock);

  boxTmp.dispose();
  cylTmp.dispose();
  coneTmp.dispose();

  let captured = Boolean(farpSpec.captured);
  let farpDisposed = false;
  function syncCaptureColor() {
    const hex = captured ? '#6cf7c8' : '#ffb668';
    statusMat.color.set(hex);
    statusMat.emissive.set(hex);
  }
  syncCaptureColor();

  function dispose() {
    if (farpDisposed) return;
    farpDisposed = true;
    disposeGroup(group);
  }
  group.userData = { farpSpec: { ...farpSpec }, statusMesh, windsock, dispose };

  return {
    id: farpSpec.id ?? 'farp',
    label: farpSpec.label ?? 'FARP Pad',
    x: farpSpec.x,
    y: padY,
    z: farpSpec.z,
    radius: farpSpec.radius ?? 10,
    captured,
    group,
    statusMesh,
    windsock,
    setCaptured(nextCaptured) {
      const flag = Boolean(nextCaptured);
      if (flag !== captured) {
        captured = flag;
        syncCaptureColor();
      }
    },
    update(time = 0, reduceMotion = false) {
      if (farpDisposed) return;
      if (reduceMotion) {
        windsock.rotation.set(0, 0.35, 0);
        statusMat.emissiveIntensity = captured ? 2.1 : 1.75;
        return;
      }
      windsock.rotation.y = 0.35 + Math.sin(time * 2.1) * 0.24;
      windsock.rotation.x = Math.sin(time * 3.4) * 0.06;
      statusMat.emissiveIntensity = (captured ? 1.95 : 1.55) + 0.45 * (0.5 + 0.5 * Math.sin(time * 3.6));
    },
    dispose,
  };
}

export function createForwardExtractionVessel(vesselSpec, { mapKind = 'harbor', waterY = -0.75 } = {}) {
  if (!vesselSpec || !Number.isFinite(vesselSpec.x) || !Number.isFinite(vesselSpec.z)) return null;
  const profile = FORWARD_VESSEL_PROFILES[mapKind] ?? FORWARD_VESSEL_PROFILES.harbor;
  const length = vesselSpec.length ?? profile.length;
  const beam = vesselSpec.beam ?? profile.beam;
  const ry = vesselSpec.ry ?? profile.ry;
  const hw = beam * 0.5;
  const hl = length * 0.5;

  const group = new THREE.Group();
  group.name = `Forward extraction vessel (${vesselSpec.label ?? vesselSpec.id ?? 'cutter'})`;
  let currentWaterY = waterY;
  group.position.set(vesselSpec.x, currentWaterY, vesselSpec.z);
  group.rotation.y = ry;

  const padGlowMat = glow(profile.padGlow, 2.0);
  const lampGlowMat = glow('#fff3ce', 2.8);
  const glassMat = new THREE.MeshStandardMaterial({ color: '#7ad5e6', emissive: '#143846', emissiveIntensity: 0.55, metalness: 0.76, roughness: 0.16 });
  const hullBodyMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.48, metalness: 0.28 });
  const navGlowMat = new THREE.MeshStandardMaterial({ vertexColors: true, emissive: '#ffffff', emissiveIntensity: 0.35, roughness: 0.4 });
  const beamConeMat = new THREE.MeshBasicMaterial({ color: '#dff8ff', transparent: true, opacity: 0.14, depthWrite: false, side: THREE.DoubleSide });

  const boxTmp = new THREE.BoxGeometry(1, 1, 1);
  const cylTmp = new THREE.CylinderGeometry(1, 1, 1, 16);

  // Flared 1:1 ship hull with sharp raked bow (-Z) and broad squared stern flight deck (+Z)
  const hullPts = [
    [0, -hl],
    [hw * 0.62, -hl * 0.68],
    [hw * 0.96, -hl * 0.22],
    [hw, hl * 0.86],
    [hw * 0.88, hl],
    [-hw * 0.88, hl],
    [-hw, hl * 0.86],
    [-hw * 0.96, -hl * 0.22],
    [-hw * 0.62, -hl * 0.68],
  ];
  const hullShape = new THREE.Shape();
  hullShape.moveTo(hullPts[0][0], hullPts[0][1]);
  for (let i = 1; i < hullPts.length; i++) hullShape.lineTo(hullPts[i][0], hullPts[i][1]);
  hullShape.closePath();

  const hullGeo = new THREE.ExtrudeGeometry(hullShape, {
    depth: 2.35,
    bevelEnabled: true,
    bevelThickness: 0.18,
    bevelSize: 0.14,
    bevelSegments: 2,
  });
  hullGeo.rotateX(Math.PI / 2);

  const deckGeo = new THREE.ExtrudeGeometry(hullShape, { depth: 0.22, bevelEnabled: false });
  deckGeo.rotateX(Math.PI / 2);

  const bridgeZ = -hl * 0.28;
  const hullParts = [
    { geo: hullGeo, color: profile.hull, pos: [0, 1.72, 0] },
    { geo: deckGeo, color: profile.deck, pos: [0, 1.98, 0], scale: [0.95, 1, 0.96] },
    { geo: boxTmp, color: profile.bridge, pos: [0, 2.82, bridgeZ], scale: [beam * 0.62, 1.68, length * 0.24] },
    { geo: boxTmp, color: profile.trim, pos: [0, 3.74, bridgeZ - 0.15], scale: [beam * 0.66, 0.18, length * 0.26] },
    { geo: cylTmp, color: '#7a909b', pos: [0, 4.55, bridgeZ + 0.2], scale: [0.14, 1.55, 0.14] },
    { geo: cylTmp, color: profile.trim, pos: [0, 4.05, bridgeZ + length * 0.11], scale: [0.34, 1.25, 0.34] },
    { geo: cylTmp, color: profile.stripe, pos: [0, 4.48, bridgeZ + length * 0.11], scale: [0.36, 0.28, 0.36] },
  ];
  for (const side of [-1, 1]) {
    hullParts.push(
      { geo: boxTmp, color: profile.stripe, pos: [side * (hw * 0.97), 1.38, -hl * 0.08], scale: [0.14, 0.44, length * 0.56] },
      { geo: boxTmp, color: profile.trim, pos: [side * (hw * 0.92), 2.18, hl * 0.44], scale: [0.12, 0.36, length * 0.42] }
    );
  }
  const mergedHullGeo = bakeColoredStaticParts(hullParts);
  hullGeo.dispose();
  deckGeo.dispose();
  addMesh(group, mergedHullGeo, hullBodyMat);

  const glassGeo = bakeColoredStaticParts([
    { geo: boxTmp, color: '#ffffff', pos: [0, 3.12, bridgeZ - length * 0.122], scale: [beam * 0.54, 0.58, 0.1] },
    { geo: boxTmp, color: '#ffffff', pos: [-beam * 0.315, 3.12, bridgeZ - 0.2], scale: [0.08, 0.52, length * 0.15] },
    { geo: boxTmp, color: '#ffffff', pos: [beam * 0.315, 3.12, bridgeZ - 0.2], scale: [0.08, 0.52, length * 0.15] },
  ]);
  addMesh(group, glassGeo, glassMat);

  const navGeo = bakeColoredStaticParts([
    { geo: cylTmp, color: '#ff5b62', pos: [-beam * 0.34, 3.78, bridgeZ - 0.3], scale: [0.14, 0.18, 0.14] },
    { geo: cylTmp, color: '#63f5c4', pos: [beam * 0.34, 3.78, bridgeZ - 0.3], scale: [0.14, 0.18, 0.14] },
    { geo: boxTmp, color: profile.padGlow, pos: [0, 4.95, bridgeZ + 0.2], scale: [1.85, 0.12, 0.18] },
  ]);
  const navMesh = addMesh(group, navGeo, navGlowMat);
  navMesh.castShadow = false;

  // Stern [H] Extraction Helipad (+Z aft flight deck)
  const helipad = new THREE.Group();
  helipad.name = 'forward-vessel-helipad';
  const padZ = hl * 0.44;
  const padY = 2.08;
  const padR = Math.min(beam * 0.41, 2.85);
  helipad.position.set(0, padY, padZ);
  group.add(helipad);

  const padDeckGeo = bakeColoredStaticParts([
    { geo: cylTmp, color: '#1d2c36', pos: [0, 0.04, 0], scale: [padR, 0.08, padR] },
    { geo: boxTmp, color: '#f5fafc', pos: [-padR * 0.28, 0.098, 0], scale: [padR * 0.16, 0.03, padR * 0.82] },
    { geo: boxTmp, color: '#f5fafc', pos: [padR * 0.28, 0.098, 0], scale: [padR * 0.16, 0.03, padR * 0.82] },
    { geo: boxTmp, color: '#f5fafc', pos: [0, 0.098, 0], scale: [padR * 0.62, 0.03, padR * 0.16] },
  ]);
  addMesh(helipad, padDeckGeo, hullBodyMat);

  const padRingGeo = new THREE.RingGeometry(padR * 0.84, padR * 0.94, 36);
  padRingGeo.rotateX(-Math.PI / 2);
  const padGlowParts = [{ geo: padRingGeo, color: '#ffffff', pos: [0, 0.095, 0] }];
  for (let i = 0; i < 8; i++) {
    const a = (i * TAU) / 8;
    padGlowParts.push({
      geo: cylTmp,
      color: '#ffffff',
      pos: [Math.cos(a) * (padR + 0.22), 0.11, Math.sin(a) * (padR + 0.22)],
      scale: [0.11, 0.14, 0.11],
    });
  }
  const mergedPadGlowGeo = bakeColoredStaticParts(padGlowParts);
  padRingGeo.dispose();
  const padRing = addMesh(helipad, mergedPadGlowGeo, padGlowMat);
  padRing.castShadow = false;

  // Sequential stern approach lead-in deck beacons (1 InstancedMesh = 1 draw call)
  const approachGeo = new THREE.CylinderGeometry(0.14, 0.18, 0.18, 12);
  const approachMat = new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false });
  const approachBeacons = new THREE.InstancedMesh(approachGeo, approachMat, 6);
  approachBeacons.name = 'forward-vessel-approach-beacons';
  approachBeacons.castShadow = false;
  const beaconDummy = new THREE.Object3D();
  const beaconColor = new THREE.Color();
  const sternLeadCoords = [
    [-hw * 0.56, 2.08, hl * 0.94],
    [hw * 0.56, 2.08, hl * 0.94],
    [-hw * 0.44, 2.08, hl * 0.78],
    [hw * 0.44, 2.08, hl * 0.78],
    [-hw * 0.32, 2.08, hl * 0.62],
    [hw * 0.32, 2.08, hl * 0.62],
  ];
  sternLeadCoords.forEach((pt, idx) => {
    beaconDummy.position.set(...pt);
    beaconDummy.updateMatrix();
    approachBeacons.setMatrixAt(idx, beaconDummy.matrix);
    approachBeacons.setColorAt(idx, beaconColor.set(profile.padGlow));
  });
  approachBeacons.instanceMatrix.needsUpdate = true;
  if (approachBeacons.instanceColor) approachBeacons.instanceColor.needsUpdate = true;
  group.add(approachBeacons);

  // Animated bridge searchlight sweeping the extraction approach
  const searchlight = new THREE.Group();
  searchlight.name = 'forward-vessel-searchlight';
  searchlight.position.set(0, 5.38, bridgeZ + 0.2);
  group.add(searchlight);
  const lampHousingGeo = bakeColoredStaticParts([
    { geo: cylTmp, color: profile.trim, pos: [0, 0.12, 0], scale: [0.22, 0.28, 0.22], rot: [Math.PI / 2, 0, 0] },
  ]);
  addMesh(searchlight, lampHousingGeo, hullBodyMat);
  const lampLensGeo = bakeColoredStaticParts([
    { geo: cylTmp, color: '#ffffff', pos: [0, 0.12, -0.15], scale: [0.18, 0.06, 0.18], rot: [Math.PI / 2, 0, 0] },
  ]);
  addMesh(searchlight, lampLensGeo, lampGlowMat);
  const beamConeGeo = new THREE.ConeGeometry(1.75, 15.5, 16, 1, true);
  beamConeGeo.translate(0, -7.75, 0);
  beamConeGeo.rotateX(Math.PI * 0.42);
  const beamCone = new THREE.Mesh(beamConeGeo, beamConeMat);
  beamCone.name = 'forward-vessel-beam-cone';
  beamCone.position.set(0, 0.12, -0.2);
  beamCone.castShadow = false;
  beamCone.receiveShadow = false;
  searchlight.add(beamCone);

  boxTmp.dispose();
  cylTmp.dispose();

  const basePadColor = new THREE.Color(profile.padGlow);
  let vesselDisposed = false;
  function dispose() {
    if (vesselDisposed) return;
    vesselDisposed = true;
    disposeGroup(group);
  }
  group.userData = { vesselSpec: { ...vesselSpec }, helipad, searchlight, approachBeacons, dispose };

  return {
    id: vesselSpec.id ?? 'forward-vessel',
    label: vesselSpec.label ?? 'Forward Extraction Vessel',
    kind: vesselSpec.kind ?? 'cutter',
    x: vesselSpec.x,
    y: vesselSpec.y ?? 1.8,
    z: vesselSpec.z,
    radius: vesselSpec.radius ?? 10,
    length,
    beam,
    group,
    helipad,
    searchlight,
    approachBeacons,
    setWaterLevel(wy) {
      if (Number.isFinite(wy)) {
        currentWaterY = wy;
        group.position.y = currentWaterY;
      }
    },
    update(time, reduceMotion = false) {
      if (vesselDisposed) return;
      if (reduceMotion) {
        group.position.y = currentWaterY;
        group.rotation.z = 0;
        searchlight.rotation.y = 0.25;
        return;
      }
      group.position.y = currentWaterY + Math.sin(time * 0.78) * 0.065;
      group.rotation.z = Math.sin(time * 0.54) * 0.014;
      searchlight.rotation.y = Math.sin(time * 0.85) * 0.92;
      for (let idx = 0; idx < 6; idx++) {
        const pairIdx = Math.floor(idx / 2);
        const pulse = Math.pow(0.5 + 0.5 * Math.sin(time * 5.8 - pairIdx * 1.05), 3);
        beaconColor.copy(basePadColor).multiplyScalar(0.35 + pulse * 1.45);
        approachBeacons.setColorAt(idx, beaconColor);
      }
      if (approachBeacons.instanceColor) approachBeacons.instanceColor.needsUpdate = true;
    },
    dispose,
  };
}

export function createWorld(scene,mission,{texturedFacades=true,multiLightRig=null,propLoader=null}={}){
  const group=new THREE.Group();group.name=`Afterlight city ${mission.index??0}`;scene.add(group);
  const rand=random(mission.seed??47),obstacles=[],rescueSites=[],base={...(mission.base??{x:-68,z:52,y:1.5})};
  const sites=mission.sites??[],index=mission.index??0;
  const layout=getMapLayout(mission.mapKind??['harbor','canal','islands','canyon','snow','citadel','rain','wildfire','glacier','volcano'][index],base),kind=layout.kind;
  const radarLand=layout.land.map(({x,z,w,d})=>({x,z,w,d}));
  const roadRect=r=>({x:r.x,z:r.z,w:r.axis==='x'?r.length:r.width,d:r.axis==='z'?r.length:r.width});
  const inLand=(x,z,w=0,d=0,plantable=false)=>layout.land.some(r=>(!plantable||!['carrier','platform'].includes(r.style))&&Math.abs(x-r.x)+w/2<=r.w/2&&Math.abs(z-r.z)+d/2<=r.d/2);
  group.name=`${mission.name??'Afterlight'} / ${kind}`;
  const geom={box:new THREE.BoxGeometry(1,1,1),cylinder:new THREE.CylinderGeometry(1,1,1,24),cone:new THREE.ConeGeometry(1,1,24),sphere:new THREE.SphereGeometry(1,16,12)};
  if(kind==='volcano')geom.crater=new THREE.CylinderGeometry(.72,1,1,24,1,true);
  const mat={ground:solid('#243f4e'),edge:solid('#193344'),road:solid('#142937'),sidewalk:solid('#3a535c'),paint:solid('#84908c'),building:solid('#496375'),roof:solid('#334c5d'),utility:solid('#263f52'),glass:solid('#193f53',.22,.55),window:glow('#a5e7ed',.95),warm:glow('#ffcf8d',1.25),orange:solid('#dc8052'),teal:solid('#386c75'),navy:solid('#253c5a'),white:solid('#d8e5dd'),metal:solid('#5d7480',.44,.62),black:solid('#112b3c'),tree:solid('#2e6868'),trunk:solid('#345258'),neon:glow('#61ded8',2.1),red:glow('#ff5972',2.1),yellow:glow('#ffc881',1.8)};
  configureWorldTheme(kind,mat);
  const biomeIdentity=getBiomeVisualIdentity(kind);
  mat.tree.vertexColors=true;
  const treeUniforms={uTreeTime:{value:0},uTreeWash:{value:new THREE.Vector4(0,-999,0,0)}};
  if(texturedFacades){
    mat.tree.customProgramCacheKey=()=>'afterlight-tree-wind-v1';
    mat.tree.onBeforeCompile=shader=>{
      shader.uniforms.uTreeTime=treeUniforms.uTreeTime;
      shader.uniforms.uTreeWash=treeUniforms.uTreeWash;
      shader.vertexShader=`uniform float uTreeTime;\nuniform vec4 uTreeWash;\n${shader.vertexShader}`.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vec3 treeOrigin=vec3(0.0);
        #ifdef USE_INSTANCING
          treeOrigin=vec3(instanceMatrix[3][0],instanceMatrix[3][1],instanceMatrix[3][2]);
        #endif
        float crownLift=clamp(transformed.y+0.6,0.0,1.6);
        float swayPhase=uTreeTime*1.55+treeOrigin.x*0.23+treeOrigin.z*0.19;
        transformed.x+=sin(swayPhase)*0.075*crownLift;
        transformed.z+=cos(swayPhase*0.82)*0.055*crownLift;
        if(uTreeWash.w>0.01){
          vec2 toTree=treeOrigin.xz-uTreeWash.xz;
          float dWash=length(toTree);
          if(dWash>0.1&&dWash<19.0){
            float push=(1.0-smoothstep(2.0,19.0,dWash))*uTreeWash.w*0.28*crownLift;
            vec2 dir=toTree/dWash;
            transformed.x+=dir.x*push;
            transformed.z+=dir.y*push;
          }
        }`
      );
    };
  }
  const groundKind=['snow','glacier'].includes(kind)?'snow':['canyon','wildfire','volcano'].includes(kind)?'rock':kind==='citadel'?'stone':'plate';
  const groundPbr=createSurfacePbrMaps(groundKind,128,12);
  mat.ground.normalMap=groundPbr.normalMap;mat.ground.normalScale=new THREE.Vector2(.65,.65);
  mat.ground.roughnessMap=groundPbr.roughnessMap;
  const edgePbr=createSurfacePbrMaps(['canyon','wildfire','volcano','islands'].includes(kind)?'rock':'stone',128,8);
  mat.edge.normalMap=edgePbr.normalMap;mat.edge.normalScale=new THREE.Vector2(.7,.7);mat.edge.roughnessMap=edgePbr.roughnessMap;
  const roadPbr=createSurfacePbrMaps('asphalt',128,14);
  mat.road.normalMap=roadPbr.normalMap;mat.road.normalScale=new THREE.Vector2(.55,.55);mat.road.roughnessMap=roadPbr.roughnessMap;
  const roadTimeUniform={value:0};
  const baseRoadWet=biomeIdentity.waterAbsorption.wetBase;
  const roadWetUniform={value:baseRoadWet};
  const isSnowBiome=kind==='snow'||kind==='glacier';
  function attachSnowSparkleShader(material,cacheTag){
    if(!material)return;
    const prevCompile=typeof material.onBeforeCompile==='function'?material.onBeforeCompile:null;
    const prevKey=typeof material.customProgramCacheKey==='function'?material.customProgramCacheKey:null;
    material.customProgramCacheKey=function(){
      const base=prevKey?prevKey.call(this):'';
      return base?`${base}/afterlight-${cacheTag}-snow-v1`:`afterlight-${cacheTag}-snow-v1`;
    };
    material.onBeforeCompile=function(shader,renderer){
      if(prevCompile)prevCompile.call(this,shader,renderer);
      shader.vertexShader='varying vec3 vSnowWorld;\nvarying vec3 vSnowNormal;\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
        vec4 swp=vec4(transformed,1.0);
        vec3 swn=normal;
        #ifdef USE_INSTANCING
          swp=instanceMatrix*swp;
          swn=mat3(instanceMatrix)*swn;
        #endif
        vSnowWorld=(modelMatrix*swp).xyz;
        vSnowNormal=normalize(mat3(modelMatrix)*swn);`);
      shader.fragmentShader='varying vec3 vSnowWorld;\nvarying vec3 vSnowNormal;\n'+shader.fragmentShader
        .replace('#include <color_fragment>',`#include <color_fragment>
          float snowUp=smoothstep(0.45,0.85,vSnowNormal.y);
          vec2 sCell=floor(vSnowWorld.xz*7.5);
          float sh1=fract(sin(dot(sCell,vec2(127.1,311.7)))*43758.5453);
          float sh2=fract(sin(dot(sCell,vec2(269.5,183.3)))*28461.713);
          vec3 microN=normalize(vec3((sh1-0.5)*1.4,1.0,(sh2-0.5)*1.4));
          vec3 sV=normalize(cameraPosition-vSnowWorld);
          vec3 sH=normalize(sV+normalize(vec3(-0.45,0.72,0.52)));
          float sCamDist=length(cameraPosition-vSnowWorld);
          float sGlintFade=1.0-smoothstep(32.0,95.0,sCamDist);
          float snowSparkle=pow(max(0.0,dot(microN,sH)),64.0)*smoothstep(0.72,0.99,sh1)*sGlintFade*snowUp;
          diffuseColor.rgb+=vec3(0.70,0.90,1.0)*snowSparkle*0.52;`)
        .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
          roughnessFactor=clamp(roughnessFactor-snowSparkle*0.42,0.08,1.0);`)
        .replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
          totalEmissiveRadiance+=vec3(0.58,0.84,1.0)*snowSparkle*0.36;`);
    };
  }
  function attachWetSurfaceShader(material,cacheTag,puddleScale=0.095,minRough=0.04,darken=0.62,snowSparkle=false){
    const prevCompile=typeof material.onBeforeCompile==='function'?material.onBeforeCompile:null;
    const prevKey=typeof material.customProgramCacheKey==='function'?material.customProgramCacheKey:null;
    material.userData.uRoadTime=roadTimeUniform;
    material.userData.uRoadWet=roadWetUniform;
    material.userData.uWet=roadWetUniform;
    material.customProgramCacheKey=function(){
      const base=prevKey?prevKey.call(this):'';
      const tag=`afterlight-${cacheTag}-wet-v5-${kind}`;
      return base?`${base}/${tag}`:tag;
    };
    material.onBeforeCompile=function(shader,renderer){
      if(prevCompile)prevCompile.call(this,shader,renderer);
      shader.uniforms.uRoadTime=roadTimeUniform;
      shader.uniforms.uRoadWet=roadWetUniform;
      shader.uniforms.uWet=roadWetUniform;
      shader.vertexShader='varying vec3 vRoadWorld;\nvarying vec3 vRoadNormal;\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
        vec4 rwp=vec4(transformed,1.0);
        vec3 rwn=normal;
        #ifdef USE_INSTANCING
          rwp=instanceMatrix*rwp;
          rwn=mat3(instanceMatrix)*rwn;
        #endif
        vRoadWorld=(modelMatrix*rwp).xyz;
        vRoadNormal=normalize(mat3(modelMatrix)*rwn);`);
      shader.fragmentShader='uniform float uRoadTime,uRoadWet,uWet;\nvarying vec3 vRoadWorld;\nvarying vec3 vRoadNormal;\n'+shader.fragmentShader
        .replace('#include <color_fragment>',`#include <color_fragment>
          float roadUp=smoothstep(0.45,0.85,vRoadNormal.y);
          vec2 rp=vRoadWorld.xz*${puddleScale.toFixed(4)};
          float puddleMask=smoothstep(0.14,0.64,sin(rp.x*1.7+sin(rp.y*1.4))*cos(rp.y*1.9-rp.x*0.7)*0.5+0.5);
          vec2 basinUv=vRoadWorld.xz*${(puddleScale*0.42).toFixed(4)};
          float basinWave=sin(basinUv.x*1.35+cos(basinUv.y*1.15)*1.15)*cos(basinUv.y*1.55-sin(basinUv.x*0.95)*1.10)*0.5+0.5;
          float puddleBasin=(uWet>0.2?smoothstep(0.54,0.80,basinWave)*smoothstep(0.20,0.48,uWet):0.0)*roadUp;
          float rWet=max(puddleMask*uRoadWet,puddleBasin);
          vec2 dropCellA=fract(vRoadWorld.xz*0.85)-0.5;
          vec2 dropIdA=floor(vRoadWorld.xz*0.85);
          float dropPhaseA=fract(uRoadTime*1.65+fract(sin(dot(dropIdA,vec2(12.9898,78.233)))*43758.5453));
          float dropRadA=length(dropCellA);
          float dropArgA=(dropRadA-dropPhaseA*0.46)*18.0;
          float dropRingA=exp(-dropArgA*dropArgA)*(1.0-dropPhaseA);
          vec2 dropCellB=fract(vRoadWorld.xz*1.15+vec2(0.37,0.61))-0.5;
          vec2 dropIdB=floor(vRoadWorld.xz*1.15+vec2(0.37,0.61));
          float dropPhaseB=fract(uRoadTime*1.95+fract(sin(dot(dropIdB,vec2(39.346,11.135)))*28461.713));
          float dropRadB=length(dropCellB);
          float dropArgB=(dropRadB-dropPhaseB*0.44)*18.0;
          float dropRingB=exp(-dropArgB*dropArgB)*(1.0-dropPhaseB);
          float rippleMask=smoothstep(0.20,0.75,uRoadWet)*max(puddleMask,puddleBasin);
          float rainRipple=(dropRingA+dropRingB)*rippleMask;
          vec2 rippleGradXZ=((-2.0*dropArgA*18.0*0.85*dropRingA)*(dropCellA/max(dropRadA,0.001))+(-2.0*dropArgB*18.0*1.15*dropRingB)*(dropCellB/max(dropRadB,0.001)))*rippleMask;
          diffuseColor.rgb*=mix(1.0,${darken.toFixed(2)},rWet);
          diffuseColor.rgb*=1.0-puddleBasin*0.24;
          diffuseColor.rgb+=vec3(0.08,0.12,0.16)*rainRipple*0.42;
          vec2 rCloudUv=vRoadWorld.xz*0.017+vec2(uRoadTime*0.018,uRoadTime*0.011);
          float rCloud=sin(rCloudUv.x*2.1+sin(rCloudUv.y*1.7))*cos(rCloudUv.y*2.4-rCloudUv.x*0.9);
          diffuseColor.rgb*=1.0-smoothstep(0.15,0.8,rCloud*0.5+0.5)*0.15;
          float snowSparkle=0.0;
          ${snowSparkle?`
          {
            vec2 sCell=floor(vRoadWorld.xz*7.5);
            float sh1=fract(sin(dot(sCell,vec2(127.1,311.7)))*43758.5453);
            float sh2=fract(sin(dot(sCell,vec2(269.5,183.3)))*28461.713);
            vec3 microN=normalize(vec3((sh1-0.5)*1.4,1.0,(sh2-0.5)*1.4));
            vec3 sV=normalize(cameraPosition-vRoadWorld);
            vec3 sH=normalize(sV+normalize(vec3(-0.45,0.72,0.52)));
            float sCamDist=length(cameraPosition-vRoadWorld);
            float sGlintFade=1.0-smoothstep(32.0,95.0,sCamDist);
            snowSparkle=pow(max(0.0,dot(microN,sH)),64.0)*smoothstep(0.72,0.99,sh1)*sGlintFade*roadUp*(1.0-clamp(rWet,0.0,1.0));
            diffuseColor.rgb+=vec3(0.68,0.88,1.0)*snowSparkle*0.48;
          }`:''}`)
        .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
          roughnessFactor=mix(roughnessFactor,${minRough.toFixed(3)},clamp(rWet*1.18,0.0,1.0));
          roughnessFactor=mix(roughnessFactor,0.06,clamp(puddleBasin,0.0,1.0));
          roughnessFactor=clamp(roughnessFactor+rainRipple*0.16*(1.0-puddleBasin*0.45)${snowSparkle?'-snowSparkle*0.42':''},0.03,1.0);`)
        .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
          if(puddleBasin>0.02){
            vec3 flatUpView=normalize(viewMatrix[1].xyz);
            normal=normalize(mix(normal,flatUpView,puddleBasin*0.78));
          }
          if (rainRipple > 0.008) {
            vec3 rippleViewSlope=mat3(viewMatrix)*vec3(rippleGradXZ.x,0.0,rippleGradXZ.y);
            normal=normalize(normal-rippleViewSlope*0.022);
          }`)
        .replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
          if(puddleBasin>0.02){
            vec3 pV=normalize(cameraPosition-vRoadWorld);
            float pFres=pow(1.0-max(dot(pV,vec3(0.0,1.0,0.0)),0.0),2.2);
            totalEmissiveRadiance+=vec3(0.045,0.082,0.125)*puddleBasin*pFres;
          }${snowSparkle?'\n          totalEmissiveRadiance+=vec3(0.55,0.82,1.0)*snowSparkle*0.35;':''}`);
    };
  }
  if(texturedFacades){
    attachWetSurfaceShader(mat.road,'road-puddle',0.095,0.05,0.62,false);
  }
  if(texturedFacades&&kind==='volcano'&&mat.lava){
    const lavaTime={value:0};
    mat.lava.userData.uTime=lavaTime;
    mat.lava.customProgramCacheKey=()=>'afterlight-convective-lava-v1';
    mat.lava.onBeforeCompile=shader=>{
      shader.uniforms.uTime=lavaTime;
      shader.vertexShader='varying vec3 vLavaWorld;\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
        vec4 lwp=vec4(transformed,1.0);
        #ifdef USE_INSTANCING
          lwp=instanceMatrix*lwp;
        #endif
        vLavaWorld=(modelMatrix*lwp).xyz;`);
      shader.fragmentShader='uniform float uTime;\nvarying vec3 vLavaWorld;\n'+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
        vec2 lp=vLavaWorld.xz*0.075;
        float flow1=sin(lp.x*2.3+uTime*0.35+sin(lp.y*1.9-uTime*0.24)*1.4);
        float flow2=cos(lp.y*2.7-uTime*0.28+cos(lp.x*2.1+uTime*0.19)*1.3);
        float cell=abs(flow1+flow2)*0.5;
        float fissure=1.0-smoothstep(0.08,0.44,cell);
        float pulse=0.88+0.12*sin(uTime*1.9+lp.x*1.5+lp.y*1.2);
        vec3 crust=vec3(0.11,0.09,0.10);
        vec3 magma=mix(vec3(0.95,0.26,0.05),vec3(1.0,0.82,0.34),pow(fissure,1.8));
        diffuseColor.rgb=mix(crust,magma*pulse,smoothstep(0.05,0.75,fissure));`)
      .replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
        totalEmissiveRadiance*=smoothstep(0.08,0.78,fissure)*pulse*1.35;`);
    };
  }
  const walkPbr=createSurfacePbrMaps('stone',128,10);
  mat.sidewalk.normalMap=walkPbr.normalMap;mat.sidewalk.normalScale=new THREE.Vector2(.5,.5);mat.sidewalk.roughnessMap=walkPbr.roughnessMap;
  const platePbr=createSurfacePbrMaps('plate',128,6);
  mat.building.normalMap=platePbr.normalMap;mat.building.normalScale=new THREE.Vector2(.45,.45);
  mat.roof.normalMap=platePbr.normalMap;mat.roof.normalScale=new THREE.Vector2(.5,.5);mat.roof.roughnessMap=platePbr.roughnessMap;
  if(texturedFacades){
    attachWetSurfaceShader(mat.roof,'roof-puddle',0.125,0.08,0.68,isSnowBiome);
    attachWetSurfaceShader(mat.sidewalk,'sidewalk-puddle',0.11,0.09,0.66,isSnowBiome);
    if(isSnowBiome){
      attachSnowSparkleShader(mat.ground,'ground');
      attachSnowSparkleShader(mat.white,'white');
      if(mat.ice)attachSnowSparkleShader(mat.ice,'ice');
      if(mat.frozen)attachSnowSparkleShader(mat.frozen,'frozen');
    }
  }
  function createGlacierSeracGeometry(){
    const radialSegs=24,heightSegs=4;
    const g=new THREE.ConeGeometry(1,1,radialSegs,heightSegs);
    const pos=g.attributes.position;
    for(let i=0;i<pos.count;i++){
      const vx=pos.getX(i),vy=pos.getY(i),vz=pos.getZ(i);
      const r=Math.hypot(vx,vz);
      if(r>1e-4){
        const ang=Math.atan2(vz,vx);
        const ridge=0.72+0.34*Math.abs(Math.sin(ang*2.5+0.4))+0.18*Math.cos(ang*3.0-vy*2.1);
        pos.setXYZ(i,vx*ridge+(vy+0.5)*0.16,vy,vz*ridge-(vy+0.5)*0.11);
      } else if(vy>0.4){
        pos.setXYZ(i,0.18,vy,0.08);
      }
    }
    pos.needsUpdate=true;
    g.computeVertexNormals();
    return g;
  }
  const batches=new Map(),dummy=new THREE.Object3D();
  function part(type,material,x,y,z,w=1,h=1,d=1,ry=0,color=null){
    const key=type+':'+material;let batch=batches.get(key);if(!batch){
      const geometry=material==='tree'&&type==='sphere'?(geom.broadleaf??=createBroadleafCanopyGeometry())
        :material==='tree'&&type==='cone'?(geom.conifer??=createConiferCrownGeometry())
        :kind==='glacier'&&type==='cone'&&(material==='ice'||material==='white'||material==='deepIce')?(geom.glacierSerac??=createGlacierSeracGeometry())
        :type==='coniferSnow'?(geom.coniferSnow??=createConiferCrownGeometry({snow:true})):geom[type];
      batch={geometry,material:mat[material],items:[]};batches.set(key,batch);
    }
    batch.items.push({x,y,z,w,h,d,ry,color});return batch.items.length-1;
  }
  function box(material,x,y,z,w,h,d,ry=0,color=null){return part('box',material,x,y,z,w,h,d,ry,color);}
  function cylinder(material,x,y,z,r,h){return part('cylinder',material,x,y,z,r,h,r);}
  function line(a,b,r,material){const start=new THREE.Vector3(...a),end=new THREE.Vector3(...b),delta=end.clone().sub(start),center=start.add(end).multiplyScalar(.5);const id=cylinder(material,center.x,center.y,center.z,r,delta.length());batches.get('cylinder:'+material).items[id].q=new THREE.Quaternion().setFromUnitVectors(up,delta.normalize());}
  function rectOverlap(x,z,w,d,r,margin=2){return Math.abs(x-r.x)<w/2+r.w/2+margin&&Math.abs(z-r.z)<d/2+r.d/2+margin;}
  const reserved=[{x:base.x,z:base.z,w:32,d:28},{...roadRect(layout.runway),w:roadRect(layout.runway).w+5,d:roadRect(layout.runway).d+5},...sites.map(s=>({...s,w:20,d:20}))];
  // Moving rescue lanes must remain clear along their full route, including
  // pickup circles; reserving only their starting position strands later passes.
  for(const site of sites){
    const path=site.platform?.path;if(!path?.length)continue;
    const segments=site.platform.loop?path.length:path.length-1;
    for(let i=0;i<segments;i++){const a=path[i],b=path[(i+1)%path.length];reserved.push({x:(a.x+b.x)/2,z:(a.z+b.z)/2,w:Math.abs(a.x-b.x)+25,d:Math.abs(a.z-b.z)+25});}
  }
  for(const hazard of mission.mapHazards??[])if(hazard.kind==='cargo'){
    reserved.push({x:hazard.anchor.x,z:hazard.anchor.z,w:10,d:10});
    obstacles.push({x:hazard.anchor.x,z:hazard.anchor.z,w:3,d:3,h:28});
  }
  if(layout.rail)reserved.push({x:layout.rail.x,z:layout.rail.z,w:layout.rail.axis==='z'?10:layout.rail.length,d:layout.rail.axis==='z'?layout.rail.length:10});
  // Separate slabs are the physical map: waterways have no hidden ground beneath them.
  const slabInset=texturedFacades?2.8:0;
  for(const r of layout.land){
    if(r.style==='carrier'||buildThemeLand(r,{box},slabInset))continue;
    const sw=Math.max(4,r.w-slabInset),sd=Math.max(4,r.d-slabInset),dy=slabInset>0?-0.04:0;
    box('edge',r.x,-1.25+dy,r.z,sw,3.5,sd);box('ground',r.x,.35+dy,r.z,sw,1.4,sd);
    if(r.style==='city'&&!texturedFacades)for(const side of [-1,1]){box('metal',r.x,1.08,r.z+side*r.d/2,r.w,.18,.6);box('metal',r.x+side*r.w/2,1.08,r.z,.6,.18,r.d);}
    if(r.style==='island')for(let j=0;j<8;j++){const a=j*TAU/8;part('sphere','edge',r.x+Math.cos(a)*r.w*.48,-.15,r.z+Math.sin(a)*r.d*.48,2.1+rand()*1.5,1.1+rand(),2.3+rand(),a);}
  }
  const shoreTex=bakeShorelineSdf(layout,kind);
  const waterMaterial=new THREE.ShaderMaterial({
    uniforms:{
      uTime:{value:0},
      uWet:roadWetUniform,
      uDeep:{value:new THREE.Color(biomeIdentity.waterAbsorption.deepColor)},
      uLight:{value:new THREE.Color(biomeIdentity.waterAbsorption.shallowColor)},
      uBeerAbsorption:{value:new THREE.Vector3(...biomeIdentity.waterAbsorption.beerCoeffs)},
      uSunDir:{value:new THREE.Vector3(-.65,.55,.35).normalize()},
      uSunColor:{value:new THREE.Color('#ffd3a4')},
      uSkyColor:{value:new THREE.Color('#101c32')},
      uHorizonColor:{value:new THREE.Color('#3e526a')},
      uReflectionMap:{value:null},
      uReflectionMatrix:{value:new THREE.Matrix4()},
      uReflectionStrength:{value:0},
      uWashPos:{value:new THREE.Vector3(0,0,0)},
      uWashPos2:{value:new THREE.Vector3(0,0,0)},
      uImpactPos:{value:new THREE.Vector4(0,0,-999,0)},
      uShoreTex:{value:shoreTex},
      uBoatPos:{value:new THREE.Vector4(0,0,0,0)},
      uDepthTex:sharedDepthUniforms.uDepthTex,
      uInvRes:sharedDepthUniforms.uInvRes,
      uCamNear:sharedDepthUniforms.uCamNear,
      uCamFar:sharedDepthUniforms.uCamFar,
      uHasDepth:sharedDepthUniforms.uHasDepth,
      uDynLightPos:multiLightRig?.uniforms?.uDynLightPos??{value:Array.from({length:MAX_DYNAMIC_LIGHTS},()=>new THREE.Vector4())},
      uDynLightCol:multiLightRig?.uniforms?.uDynLightCol??{value:Array.from({length:MAX_DYNAMIC_LIGHTS},()=>new THREE.Vector4())},
      uDynLightCount:multiLightRig?.uniforms?.uDynLightCount??{value:0},
      uComposerLinear:{value:0}
    },
    vertexShader:`
      varying vec3 vPos;
      varying vec3 vWorldPos;
      varying float vWaveCrest;
      uniform float uTime;
      uniform sampler2D uShoreTex;
      uniform mat4 uReflectionMatrix;
      varying vec4 vReflectionCoord;
      void main(){
        vec3 pos=position;
        float distFade=1.0-smoothstep(140.0,360.0,length(pos.xy));
        vec2 vSuv=vec2((pos.x+140.0)/280.0,(-pos.y+120.0)/240.0);
        float vInMap=step(0.0,vSuv.x)*step(vSuv.x,1.0)*step(0.0,vSuv.y)*step(vSuv.y,1.0);
        float vShore=mix(1.0,texture2D(uShoreTex,clamp(vSuv,0.0,1.0)).r,vInMap);
        float shoreWaveScale=mix(0.28,1.0,smoothstep(0.02,0.28,vShore));
        float g1=sin(pos.x*0.095+pos.y*0.045+uTime*0.92);
        float g2=cos(pos.y*0.13-pos.x*0.065-uTime*0.78);
        float g3=sin((pos.x*0.72-pos.y*0.69)*0.22+uTime*1.38);
        float g4=cos((pos.x*0.41+pos.y*0.88)*0.34-uTime*1.74);
        float swell=(g1*0.20+g2*0.15+g3*0.09+g4*0.05)*distFade*shoreWaveScale;
        pos.z+=swell;
        vWaveCrest=clamp(swell*2.35+0.5,0.0,1.0);
        vPos=pos;
        vReflectionCoord=uReflectionMatrix*vec4(pos,1.);
        vec4 worldPos=modelMatrix*vec4(pos,1.);
        vWorldPos=worldPos.xyz;
        gl_Position=projectionMatrix*viewMatrix*worldPos;
      }`,
    fragmentShader:`
      uniform float uTime;
      uniform float uWet;
      uniform vec3 uDeep;
      uniform vec3 uLight;
      uniform vec3 uBeerAbsorption;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform vec3 uSkyColor;
      uniform vec3 uHorizonColor;
      uniform sampler2D uReflectionMap;
      uniform float uReflectionStrength;
      uniform vec3 uWashPos;
      uniform vec3 uWashPos2;
      uniform vec4 uImpactPos;
      uniform sampler2D uShoreTex;
      uniform vec4 uBoatPos;
      uniform sampler2D uDepthTex;
      uniform vec2 uInvRes;
      uniform float uCamNear;
      uniform float uCamFar;
      uniform float uHasDepth;
      uniform vec4 uDynLightPos[${MAX_DYNAMIC_LIGHTS}];
      uniform vec4 uDynLightCol[${MAX_DYNAMIC_LIGHTS}];
      uniform int uDynLightCount;
      uniform float uComposerLinear;
      varying vec3 vPos;
      varying vec3 vWorldPos;
      varying float vWaveCrest;
      varying vec4 vReflectionCoord;
      float waveH(vec2 p,float t){
        float w1=sin(p.x*.15+p.y*.06+t*.82+sin(p.y*.13-p.x*.05+t*.42)*1.3);
        float w2=sin(p.y*.22-p.x*.09-t*.71);
        float w3=sin((p.x*.8-p.y*.6)*.41+t*1.35)*.4;
        float w4=sin((p.x*.52+p.y*.85)*.82-t*1.85)*.14;
        float w5=cos((p.x*.74-p.y*.67)*1.45+t*2.2)*.07;
        float w6=sin((p.x*.91+p.y*.41)*2.35-t*2.7)*.036;
        float w7=cos((p.x*.37-p.y*.93)*4.10+t*3.3)*.018;
        return w1*.46+w2*.34+w3*.24+w4+w5+w6+w7;
      }
      float linearWaterSceneDepth(float rawD){
        float zNdc=rawD*2.0-1.0;
        return (2.0*uCamNear*uCamFar)/max(0.0001,uCamFar+uCamNear-zNdc*(uCamFar-uCamNear));
      }
      void main(){
        vec2 p=vPos.xy;
        float t=uTime;
        float e=.28;
        float h0=waveH(p,t);
        float hx=waveH(p+vec2(e,0.),t)-h0;
        float hy=waveH(p+vec2(0.,e),t)-h0;
        vec3 n=normalize(vec3(-hx*.75/e,1.,hy*.75/e));
        vec2 suv=vec2((vWorldPos.x+140.)/280.,(vWorldPos.z+120.)/240.);
        float inMap=step(0.,suv.x)*step(suv.x,1.)*step(0.,suv.y)*step(suv.y,1.);
        vec2 shoreSample=texture2D(uShoreTex,clamp(suv,0.,1.)).rg;
        float shore=mix(1.,shoreSample.r,inMap);
        float bathymetry=mix(1.,shoreSample.g,inMap);
        float shallow=1.-smoothstep(0.,.52,bathymetry);
        float rainSplash=0.;
        if(uWet>0.15){
          float camDist=length(cameraPosition.xz-vWorldPos.xz);
          float nearFade=1.0-smoothstep(35.0,115.0,camDist);
          if(nearFade>0.01){
            vec2 rCell=fract(vWorldPos.xz*0.72)-0.5;
            vec2 rId=floor(vWorldPos.xz*0.72);
            float rPhase=fract(t*1.85+fract(sin(dot(rId,vec2(12.9898,78.233)))*43758.5453));
            float rRing=sin((length(rCell)-rPhase*0.45)*28.0)*exp(-pow((length(rCell)-rPhase*0.45)*14.0,2.0))*(1.0-rPhase);
            rainSplash=rRing*nearFade*smoothstep(0.15,0.85,uWet);
            vec2 rDir=normalize(rCell+vec2(1e-4));
            n=normalize(n+vec3(rDir.x*rainSplash*0.22,0.,rDir.y*rainSplash*0.22));
          }
        }
        float boatWake=0.;
        if(uBoatPos.w>.5){
          vec2 d=vWorldPos.xz-uBoatPos.xy;
          vec2 fwd=vec2(sin(uBoatPos.z),-cos(uBoatPos.z));
          vec2 rt=vec2(cos(uBoatPos.z),sin(uBoatPos.z));
          float aft=-dot(d,fwd),side=dot(d,rt);
          if(aft>1.5&&aft<24.){
            float env=smoothstep(1.5,5.,aft)*(1.-smoothstep(12.,24.,aft));
            float absSide=abs(side);
            float arm=exp(-pow((absSide-aft*.34)*.85,2.));
            float churn=exp(-side*side*.4)*(1.-smoothstep(2.,13.,aft));
            float ripple=sin(aft*2.3-t*6.5);
            boatWake=(arm*.65+churn*.75)*env*(.72+.28*ripple);
            n=normalize(n+vec3(rt.x*sign(side)*arm*.28,0.,rt.y*sign(side)*arm*.28));
          }
        }
        float washD=length(vWorldPos.xz-uWashPos.xy);
        float washStr=clamp(uWashPos.z,0.0,1.35);
        float washRingR=4.8+washStr*1.4;
        float washAeration=0.0;
        if(uWashPos.z>.01&&washD<22.){
          float falloff=1.-smoothstep(2.,22.,washD);
          float ripple=sin(washD*2.3-t*14.)*falloff*uWashPos.z;
          float washCapillary=sin(washD*4.6-t*23.0)*0.34*falloff*washStr;
          washAeration=exp(-pow((washD-washRingR)*0.92,2.0));
          float ringSlope=(washD-washRingR)*washAeration*0.55*washStr;
          vec2 dir=(vWorldPos.xz-uWashPos.xy)/max(.1,washD);
          float radialSlope=(ripple*.45+washCapillary-ringSlope);
          n=normalize(n+vec3(dir.x*radialSlope,0.,dir.y*radialSlope));
        }
        if(uWashPos2.z>.01){
          float washD2=length(vWorldPos.xz-uWashPos2.xy);
          if(washD2<22.){
            float washStr2=clamp(uWashPos2.z,0.0,1.35);
            float washRingR2=4.8+washStr2*1.4;
            float falloff2=1.-smoothstep(2.,22.,washD2);
            float ripple2=sin(washD2*2.3-t*14.6)*falloff2*uWashPos2.z;
            float aer2=exp(-pow((washD2-washRingR2)*0.92,2.0));
            washAeration=max(washAeration,aer2);
            vec2 dir2=(vWorldPos.xz-uWashPos2.xy)/max(.1,washD2);
            float radial2=(ripple2*.45+sin(washD2*4.6-t*23.5)*0.32*falloff2*washStr2-(washD2-washRingR2)*aer2*0.55*washStr2);
            n=normalize(n+vec3(dir2.x*radial2,0.,dir2.y*radial2));
          }
        }
        float impAge=t-uImpactPos.z;
        if(uImpactPos.w>.01&&impAge>=0.&&impAge<2.6){
          float impD=length(vWorldPos.xz-uImpactPos.xy);
          float front=impAge*24.;
          float band=exp(-pow((impD-front)*.42,2.))*(1.-impAge/2.6)*uImpactPos.w;
          vec2 dir=(vWorldPos.xz-uImpactPos.xy)/max(.1,impD);
          n=normalize(n+vec3(dir.x*band*.65,0.,dir.y*band*.65));
        }
        vec3 V=normalize(cameraPosition-vWorldPos);
        float fresnel=.02+.98*pow(1.-clamp(dot(n,V),0.,1.),5.);
        vec3 R=reflect(-V,n);
        float skyGrad=smoothstep(-0.05,.55,R.y);
        vec3 skyRef=mix(uHorizonColor,uSkyColor,skyGrad);
        if(uReflectionStrength>.001&&vReflectionCoord.w>.001){
          vec2 reflectionUv=vReflectionCoord.xy/vReflectionCoord.w;
          vec2 bend=n.xz*.014/max(.35,abs(V.y));
          vec2 sampleUv=reflectionUv+bend;
          vec2 edge=smoothstep(vec2(.015),vec2(.075),sampleUv)
                   *(1.-smoothstep(vec2(.925),vec2(.985),sampleUv));
          float valid=edge.x*edge.y*uReflectionStrength;
          float colBlur=clamp(0.0045+length(n.xz)*0.016,0.0045,0.018);
          float hBlur=colBlur*0.7;
          vec3 refC=texture2D(uReflectionMap,clamp(sampleUv,.002,.998)).rgb*0.28;
          refC+=texture2D(uReflectionMap,clamp(sampleUv+vec2(bend.x*0.35+hBlur,colBlur),.002,.998)).rgb*0.18;
          refC+=texture2D(uReflectionMap,clamp(sampleUv+vec2(-bend.x*0.35-hBlur,-colBlur),.002,.998)).rgb*0.18;
          refC+=texture2D(uReflectionMap,clamp(sampleUv+vec2(-hBlur*0.8,colBlur*2.2),.002,.998)).rgb*0.18;
          refC+=texture2D(uReflectionMap,clamp(sampleUv+vec2(hBlur*0.8,-colBlur*2.2),.002,.998)).rgb*0.18;
          refC=min(refC,vec3(1.55));
          skyRef=mix(skyRef,refC,valid);
        }
        float wave=.5+.5*h0;
        float crest=smoothstep(.60,1.02,wave*0.75+vWaveCrest*0.35);
        float lane=sin(p.x*.019+p.y*.023)*.5+.5;
        vec3 shelfCol=mix(uLight,uDeep*1.45+vec3(.04,.16,.22),.34);
        float waterColumn=bathymetry*7.5;
        if(uHasDepth>0.5){
          float sceneRaw=texture2D(uDepthTex,clamp(gl_FragCoord.xy*uInvRes,0.001,0.999)).r;
          if(sceneRaw<0.9995){
            float sceneZ=linearWaterSceneDepth(sceneRaw);
            float fragZ=linearWaterSceneDepth(gl_FragCoord.z);
            float rayDepth=sceneZ-fragZ;
            if(rayDepth>0.02){
              waterColumn=min(waterColumn,rayDepth*max(0.25,abs(V.y)));
            }
          }
        }
        float depthShallow=1.0-smoothstep(0.15,3.8,waterColumn);
        float combinedShallow=max(shallow,depthShallow*0.9);
        vec3 beerScatter=exp(-waterColumn*uBeerAbsorption);
        vec3 base=mix(uDeep,shelfCol,clamp(beerScatter*vec3(0.55,0.78,0.88)+wave*0.09+lane*0.04,vec3(0.),vec3(1.)));
        vec2 causticP=p+n.xz*1.45;
        vec2 cRotA=mat2(0.848,-0.530,0.530,0.848)*causticP*0.42;
        vec2 cRotB=mat2(-0.469,0.883,-0.883,-0.469)*causticP*0.57;
        float cWaveA=sin(cRotA.x+t*1.4+sin(cRotA.y*1.3-t*0.9)*1.15);
        float cWaveB=sin(cRotB.x-t*1.2+sin(cRotB.y*1.1+t*1.05)*1.25);
        float cNet=pow(1.0-abs(cWaveA*0.55+cWaveB*0.45),4.0);
        base+=shelfCol*cNet*combinedShallow*.22;
        vec3 L=normalize(uSunDir);
        float sss=pow(max(dot(V,-L+n*0.45),0.),3.0)*crest*(0.55+combinedShallow*0.45);
        base+=uLight*(crest*(.06+combinedShallow*.09)+sss*.36);
        vec2 wCloudUv=vWorldPos.xz*0.017+vec2(t*0.018,t*0.011);
        float wCloud=sin(wCloudUv.x*2.1+sin(wCloudUv.y*1.7))*cos(wCloudUv.y*2.4-wCloudUv.x*0.9);
        float cloudFactor=1.0-smoothstep(0.15,0.82,wCloud*0.5+0.5)*0.16;
        vec3 col=mix(base,skyRef,clamp(.12+fresnel*.85,0.,.94))*cloudFactor;
        vec3 H=normalize(L+V);
        float spec=pow(max(dot(n,H),0.),520.)*1.25+pow(max(dot(n,H),0.),140.)*.32+pow(max(dot(n,H),0.),42.)*.09;
        col+=uSunColor*spec*cloudFactor;
        if(uDynLightCount>0){
          for(int i=0;i<${MAX_DYNAMIC_LIGHTS};i++){
            if(i>=uDynLightCount)break;
            vec4 dlp=uDynLightPos[i];
            vec4 dlc=uDynLightCol[i];
            vec3 toDl=dlp.xyz-vWorldPos;
            float dlDistSq=dot(toDl,toDl);
            float dlNormSq=dlDistSq*dlp.w*dlp.w;
            if(dlNormSq<1.0&&dlc.w>0.0001){
              vec3 dlDir=toDl*inversesqrt(max(dlDistSq,0.0001));
              float dlWin=1.0-dlNormSq;
              float dlAtten=(dlWin*dlWin)/(1.0+dlDistSq*0.018);
              vec3 dlH=normalize(dlDir+V);
              float dlNdH=max(dot(n,dlH),0.0);
              float dlSpec=pow(dlNdH,240.0)*1.65+pow(dlNdH,48.0)*0.24;
              float dlDiff=max(dot(n,dlDir),0.0)*0.08;
              col+=dlc.rgb*(dlc.w*dlAtten*(dlSpec+dlDiff));
            }
          }
        }
        vec2 fRotA=mat2(0.80,-0.60,0.60,0.80)*p*0.75;
        vec2 fRotB=mat2(-0.52,0.85,-0.85,-0.52)*p*1.28;
        float fOct1=sin(fRotA.x+t*0.95+sin(fRotA.y*0.85-t*0.7)*1.1)*0.5+0.5;
        float fOct2=sin(fRotB.x-t*1.15+cos(fRotB.y*0.92+t*0.85)*1.2)*0.5+0.5;
        float foamNoise=clamp(fOct1*0.62+fOct2*0.38,0.0,1.0);
        float whitecap=smoothstep(0.72,0.98,crest)*smoothstep(0.42,0.86,foamNoise);
        col=mix(col,mix(uLight,vec3(0.88,0.96,1.0),0.68),whitecap*0.26);
        if(abs(rainSplash)>0.01)col+=vec3(0.75,0.88,0.98)*max(0.0,rainSplash)*0.22;
        float shoreRipple=(1.-smoothstep(.015,.26,shore))*max(0.,sin(shore*38.-t*2.9+sin(p.x*.14+p.y*.14)*.9));
        float shoreSurfLace=(1.-smoothstep(.01,.18,shore))*pow(max(0.,sin(shore*54.-t*4.1+foamNoise*3.2)),2.0)*smoothstep(0.32,0.85,foamNoise);
        float shoreEdge=1.-smoothstep(.008,.085,shore);
        col=mix(col,mix(uLight,vec3(.88,.97,1.),.62),clamp(shoreEdge*.38+shoreRipple*.16+shoreSurfLace*.22,0.,.54));
        if(boatWake>.01)col=mix(col,vec3(.86,.97,1.),clamp(boatWake*.52,0.,.62));
        if(uWashPos.z>.01&&washD<20.){
          float washAng=atan(vWorldPos.z-uWashPos.y,vWorldPos.x-uWashPos.x);
          float washStreak=0.65+0.35*sin(washAng*14.0-t*8.5+sin(washD*1.7)*2.2);
          float aerationRing=washAeration*(0.72+0.28*cos(washD*4.5-t*18.0));
          float outerWaves=pow(max(0.,sin(washD*2.3-t*14.)),4.)*(1.-smoothstep(1.,18.,washD));
          float innerCalm=(1.0-smoothstep(1.5,washRingR*0.75,washD))*0.14*washStr;
          col*=1.0-innerCalm;
          float foamMask=clamp((aerationRing*0.72*washStreak+outerWaves*0.34)*washStr,0.0,0.85);
          col=mix(col,vec3(0.84,0.96,1.0),foamMask);
        }
        float farMist=smoothstep(105.,265.,length(cameraPosition.xz-vWorldPos.xz));
        col=mix(col,uHorizonColor,farMist*.9);
        gl_FragColor=vec4(col,1.);
        if(uComposerLinear<0.5){
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      }`,
    side:THREE.DoubleSide
  });
  const baseWaterY=layout.waterY??-.75;
  let activeWaterY=baseWaterY;
  const waterSegs=texturedFacades?160:1;
  const water=new THREE.Mesh(new THREE.PlaneGeometry(1000,1000,waterSegs,waterSegs),waterMaterial);water.rotation.x=-Math.PI/2;water.position.y=baseWaterY;water.name=['dry','lava'].includes(layout.terrain)?'Hidden water beneath terrain':'Animated open water';water.visible=!['dry','lava'].includes(layout.terrain);group.add(water);
  if(water.visible)enhanceDistrictWater(waterMaterial,kind,{quality:texturedFacades?'high':'low'});
  const roadXs=[...new Set(layout.roads.filter(r=>r.axis==='z').map(r=>r.x))],roadZs=[...new Set(layout.roads.filter(r=>r.axis==='x').map(r=>r.z))];
  function lamp(x,z,ry=0){cylinder('metal',x,3.55,z,.09,5);box('metal',x+Math.cos(ry)*.5,6.02,z+Math.sin(ry)*.5,1.1,.1,.13,ry);box(kind==='canal'?'neon':'warm',x+Math.cos(ry)*.96,5.99,z+Math.sin(ry)*.96,.42,.12,.31);}
  for(const r of layout.roads){
    const b=roadRect(r),y=r.y??1.2;
    box(r.bridge?'metal':'sidewalk',r.x,y-(r.bridge?.32:.12),r.z,b.w+(r.axis==='z'?1.4:0),r.bridge?.6:.12,b.d+(r.axis==='x'?1.4:0));
    box('road',r.x,y,r.z,b.w,.045,b.d);
    for(let t=-r.length/2+3;t<r.length/2-1;t+=7)box('paint',r.x+(r.axis==='x'?t:0),y+.04,r.z+(r.axis==='z'?t:0),r.axis==='x'?2.5:.13,.025,r.axis==='x'?.13:2.5);
    if(r.bridge){
      radarLand.push(b);const pt=(a,c,h)=>[r.x+(r.axis==='x'?a:c),h,r.z+(r.axis==='z'?a:c)];
      for(const side of [-1,1]){const edge=side*(r.width/2+.35);line(pt(-r.length/2,edge,y+.8),pt(r.length/2,edge,y+.8),.1,'neon');line(pt(-r.length/2+1,edge,y),pt(0,edge,y+4.5),.17,'teal');line(pt(0,edge,y+4.5),pt(r.length/2-1,edge,y),.17,'teal');for(let t=-r.length/2+2;t<r.length/2;t+=6)line(pt(t,edge,y),pt(t,edge,y+.9),.06,'metal');}
      for(const a of [-r.length*.3,r.length*.3]){const p=pt(a,0,.5);box('edge',p[0],p[1],p[2],1.4,4.6,1.4);obstacles.push({x:p[0],z:p[2],w:1.4,d:1.4,h:2.8});}
      obstacles.push({...b,bottom:y-.62,h:y+4.7});
    }else if(r.axis==='z')for(let t=-r.length/2+10;t<r.length/2;t+=29){const x=r.x+r.width/2+1.1,z=r.z+t;if(inLand(x,z)&&!reserved.some(q=>rectOverlap(x,z,1,1,q,0)))lamp(x,z);}
  }
  for(const a of layout.roads.filter(r=>r.axis==='x'&&!r.bridge))for(const b of layout.roads.filter(r=>r.axis==='z'&&!r.bridge)){
    if(Math.abs(b.x-a.x)>a.length/2||Math.abs(a.z-b.z)>b.length/2)continue;
    for(let j=-2;j<=2;j++)box('white',b.x+j*.7,1.25,a.z+a.width/2+1.1,.32,.025,1.5);
  }
  const palettes=themeBuildingColors(kind)??['#3e586b','#3c5765','#4c6475','#586e7b','#354c62','#446577'];
  const facades=texturedFacades?createBuildingFacades(kind,mission):null;
  function building(x,z,w,d,top,hero=false){
    const height=Math.max(1,top-1.05);box('building',x,1.05+height/2,z,w,height,d,0,palettes[Math.floor(rand()*palettes.length)]);
    box('roof',x,top-.08,z,w+.2,.2,d+.2);obstacles.push({x,z,w:w+.3,d:d+.3,h:top});
    const clad=facades?.add(x,z,w,d,top,hero)??0;
    // Legacy occupancy samples belong to the map seed. Consume them even on
    // elevations whose stock panes have been replaced by recessed openings.
    for(let y=2.45;y<top-1;y+=2.5){
      for(let xx=-w/2+1.25;xx<w/2-.6;xx+=2.05){
        if(rand()>.24){
          const material=rand()>.18?'window':'warm';
          if(!texturedFacades&&!(clad&4))box(material,x+xx,y,z-d/2-.025,.75,.8,.04);
        }
        if(rand()>.32 && !texturedFacades && !(clad&1))box('window',x+xx,y,z+d/2+.025,.75,.8,.04);
      }
      for(let zz=-d/2+1.3;zz<d/2-.7;zz+=2.1){
        if(rand()>.25 && !texturedFacades && !(clad&8))box('warm',x-w/2-.025,y,z+zz,.04,.75,.85);
        if(rand()>.29 && !texturedFacades && !(clad&2))box('window',x+w/2+.025,y,z+zz,.04,.75,.85);
      }
    }
    if(!hero){
      const mast=rand()>.58;
      if(clad)return;
      const ux=x+w*.19,uz=z+d*.16;
      box('utility',ux,top+.45,uz,w*.28,.9,d*.25);box('metal',ux,top+.94,uz,w*.29,.08,d*.26);
      for(let k=0;k<2;k++)cylinder('black',ux+(k-.5)*.9,top+1.02,uz,.32,.13);
      if(mast){cylinder('metal',x-w*.28,top+1.3,z-d*.2,.055,2.6);box('red',x-w*.28,top+2.66,z-d*.2,.14,.13,.14);}
    }
  }
  function nearPath(x,z,w,d,p){
    const dx=p.x2-p.x1,dz=p.z2-p.z1,t=Math.max(0,Math.min(1,((x-p.x1)*dx+(z-p.z1)*dz)/(dx*dx+dz*dz)));
    return Math.hypot(x-p.x1-t*dx,z-p.z1-t*dz)<Math.hypot(w,d)/2+p.width/2+.5;
  }
  function available(x,z,w,d,margin=2){return inLand(x,z,w,d)&&!reserved.some(r=>rectOverlap(x,z,w,d,r,margin))&&!layout.roads.some(r=>rectOverlap(x,z,w,d,roadRect(r),.6))&&!(layout.paths??[]).some(p=>nearPath(x,z,w,d,p))&&!obstacles.some(r=>rectOverlap(x,z,w,d,r,1));}
  const towerStrobes=[];
  // Tall landmarks are outside the 10 m airplane pickup circles, including aircraft width.
  for(const t of layout.towers)if(available(t[0],t[1],t[2],t[3],7)&&sites.every(s=>Math.hypot(Math.max(0,Math.abs(s.x-t[0])-t[2]/2),Math.max(0,Math.abs(s.z-t[1])-t[3]/2))>15)){
    building(...t);box('neon',t[0],t[4]-.45,t[1],t[2]+.2,.22,t[3]+.2);cylinder('metal',t[0],t[4]+2,t[1],.07,4);towerStrobes.push({id:box('red',t[0],t[4]+4,t[1],.26,.26,.26),phase:towerStrobes.length*1.1});
  }
  buildThemeScenery(kind,{box,part,cylinder,line,layout,base,sites,obstacles,available,inLand,rand});
  function addBiomeRoofCrown(b){
    if(kind==='harbor'){
      box('roof',b.x,b.h+.19,b.z,b.w*.72,.34,b.d*.46);
      box('glass',b.x,b.h+.38,b.z,b.w*.56,.07,b.d*.22);
    }else if(kind==='canal'){
      box('neon',b.x,b.h-.55,b.z+b.d/2+.05,b.w*.9,.18,.07);
      box('neon',b.x+b.w/2+.04,b.h/2,b.z-b.d*.3,.07,Math.min(8,b.h-2),.15);
      box('roof',b.x,b.h+.18,b.z,b.w*.65,.5,b.d*.68);
    }else if(kind==='islands'){
      box('roof',b.x,b.h+.22,b.z,b.w*.48,.42,b.d*.48);
      cylinder('metal',b.x,b.h+.58,b.z,.52,.32);
    }else if(kind==='canyon'){
      box('metal',b.x,b.h+.48,b.z,b.w*.84,.08,b.d*.84);
      for(const s of [-1,1])cylinder('metal',b.x+s*b.w*.34,b.h+.24,b.z,.08,.48);
    }else if(kind==='snow'){
      box('roof',b.x,b.h+.22,b.z,b.w*.78,.34,b.d*.56);
      box('roof',b.x,b.h+.48,b.z,b.w*.52,.26,b.d*.34);
      cylinder('orange',b.x+b.w*.22,b.h+.52,b.z,.2,.62);
    }else if(kind==='citadel'){
      for(const s of [-1,1]){
        box('stone',b.x,b.h+.2,b.z+s*b.d*.44,b.w*.92,.38,.34);
        box('stone',b.x+s*b.w*.44,b.h+.2,b.z,.34,.38,b.d*.82);
      }
    }else if(kind==='rain'){
      box('metal',b.x,b.h+.14,b.z,b.w+.55,.11,b.d+.55);
      box('teal',b.x,b.h+.32,b.z,b.w*.52,.26,b.d*.44);
    }else if(kind==='wildfire'){
      box('metal',b.x,b.h+.24,b.z,b.w*.74,.38,b.d*.5);
      box('orange',b.x,b.h+.48,b.z,b.w*.56,.11,b.d*.26);
    }else if(kind==='glacier'){
      cylinder('roof',b.x,b.h+.22,b.z,Math.min(b.w,b.d)*.34,.44);
      box('teal',b.x,b.h+.48,b.z,b.w*.42,.12,b.d*.42);
    }else if(kind==='volcano'){
      box('edge',b.x,b.h+.24,b.z,b.w*.8,.4,b.d*.7);
      cylinder('orange',b.x-b.w*.2,b.h+.58,b.z,.26,.42);
    }
  }
  for(const b of layout.blocks){
    if(!available(b.x,b.z,b.w,b.d))continue;building(b.x,b.z,b.w,b.d,b.h);
    addBiomeRoofCrown(b);
    if(kind==='harbor'&&rand()>.45&&available(b.x+10,b.z+8,5,6,1))building(b.x+10,b.z+8,5,6,3.5+rand()*3.5);
  }
  const yellowPadRings=[];
  function pad(x,z,y,r,material='neon'){
    cylinder('black',x,y-.12,z,r,.25);cylinder('roof',x,y+.015,z,r*.94,.045);
    if(material==='yellow'&&r===5){yellowPadRings.push({x,y:y+.05,z});}
    else{const ring=new THREE.Mesh(new THREE.RingGeometry(r*.83,r*.88,48),mat[material]);ring.rotation.x=-Math.PI/2;ring.position.set(x,y+.05,z);group.add(ring);}
    box('white',x-r*.24,y+.07,z,r*.12,.035,r*.77);box('white',x+r*.24,y+.07,z,r*.12,.035,r*.77);box('white',x,y+.07,z,r*.48,.035,r*.12);
    for(let i=0;i<8;i++){const a=i*TAU/8;cylinder(material,x+Math.cos(a)*(r+.45),y+.1,z+Math.sin(a)*(r+.45),.14,.18);}
    return {x,z,y,radius:r};
  }
  // Rescue building roofs are always exactly at the requested touchdown elevation.
  sites.forEach((s,i)=>{
    if(s.platform){rescueSites.push({...s,radius:5,number:i+1,buildingHeight:s.y});return;}
    building(s.x,s.z,13,13,s.y,true);
    if(kind==='islands'){const w=i===3?19:15;box('navy',s.x,s.y-.3,s.z,w,.6,w);for(const a of [-1,1])for(const b of [-1,1])cylinder('metal',s.x+a*(w/2-1),s.y/2,s.z+b*(w/2-1),.55,s.y);for(const a of [-1,1]){box('yellow',s.x+a*(w/2-.2),s.y+.25,s.z,.12,.15,w);box('yellow',s.x,s.y+.25,s.z+a*(w/2-.2),w,.15,.12);}obstacles.push({x:s.x,z:s.z,w,d:w,h:s.y});}
    if(kind==='harbor'&&i===1)obstacles.push({x:s.x+4.12,z:s.z+4.88,w:4.15,d:2.63,h:s.y+2.46});
    pad(s.x,s.z,s.y,5,'yellow');
    for(const side of [-1,1]){box('metal',s.x+side*6.35,s.y+.22,s.z,.16,.38,12.5);box('metal',s.x,s.y+.22,s.z+side*6.35,12.5,.38,.16);}
    box('utility',s.x-4.8,s.y+.7,s.z+4.8,1.5,1.4,1.5);box('red',s.x-4.8,s.y+1.44,s.z+4.8,.16,.08,.16);
    rescueSites.push({...s,radius:5,number:i+1,buildingHeight:s.y});
  });
  if(kind!=='islands'){
  box('sidewalk',base.x,1.2,base.z,30,.36,26);pad(base.x,base.z,base.y,8,'neon');
  box('building',base.x-17,4.25,base.z-(kind==='canal'?10:4),10,6.5,19);box('roof',base.x-17,7.55,base.z-(kind==='canal'?10:4),10.4,.25,19.4);box('black',base.x-11.95,3.5,base.z-(kind==='canal'?10:4),.08,4.7,12);
  for(let j=0;j<6;j++)box('metal',base.x-11.89,1.3+j*.75,base.z-(kind==='canal'?10:4),.1,.07,11.7);
  box('neon',base.x-11.85,6.8,base.z-(kind==='canal'?10:4),.07,.25,13);obstacles.push({x:base.x-17,z:base.z-(kind==='canal'?10:4),w:10,d:19,h:7.8});
  for(let i=0;i<5;i++){box('yellow',base.x+11,1.51,base.z-9+i*4,1,.05,1.8);}
  }else{
    const deck=layout.land.find(r=>r.style==='carrier'),y=base.y-.1;
    box('black',deck.x,-.65,deck.z,deck.w-5,3.2,deck.d-5);box('navy',deck.x,.55,deck.z,deck.w,1.5,deck.d);box('roof',deck.x,y-.08,deck.z,deck.w,.16,deck.d);
    for(const a of [-1,1]){box('white',deck.x+a*(deck.w/2-.7),y+.04,deck.z,.14,.035,deck.d-2);for(let z=5;z<77;z+=7)box('warm',deck.x+a*(deck.w/2-.2),y+.12,z,.2,.08,.4);}
    const tx=deck.x+11,tz=27;
    box('navy',tx,5,tz,6,7.2,16);box('white',tx,9.6,tz-1,5.7,2,10);box('glass',tx,10,tz-1,5.9,.75,10.2);box('roof',tx,10.8,tz-1,6.3,.3,10.8);cylinder('metal',tx,12,tz,.15,2.4);box('neon',tx,13.2,tz,2.7,.2,.2);obstacles.push({x:tx,z:tz,w:6.3,d:16,h:13.4});
    for(const z of [8,70]){part('sphere','white',deck.x+11,2.02,z,.62,.42,2.6);box('white',deck.x+11,2.03,z,6.4,.12,1.2);box('teal',deck.x+11,2.06,z+2,2.6,.1,.7);box('teal',deck.x+11,2.5,z+2,.12,1.05,.8);box('glass',deck.x+11,2.4,z-.7,.6,.25,.9);}
    pad(base.x,base.z,base.y,8,'neon');
  }
  // A lit airstrip connects the home pad to a clear fixed-wing approach.
  const runway=layout.runway,runwayY=kind==='islands'?base.y-.07:1.43,runwayBounds=roadRect(runway),horizontal=runway.axis==='x';
  box('black',runway.x,runwayY,runway.z,runwayBounds.w,.06,runwayBounds.d);
  function runwayMark(u,v,w,d,material='white'){box(material,runway.x+(horizontal?v:u),runwayY+.055,runway.z+(horizontal?u:v),horizontal?d:w,.03,horizontal?w:d);}
  for(const a of [-1,1]){runwayMark(a*(runway.width/2-.35),0,.13,runway.length-1);for(const u of [-2.3,-1.1,1.1,2.3])runwayMark(u,a*(runway.length/2-2.4),.38,2.7);for(let v=-runway.length/2;v<=runway.length/2;v+=6)cylinder('neon',runway.x+(horizontal?v:a*(runway.width/2+.5)),runwayY+.12,runway.z+(horizontal?a*(runway.width/2+.5):v),.12,.14);}
  for(let v=-runway.length/2+8;v<runway.length/2-7;v+=7)runwayMark(0,v,.2,2.6);
  const boatPartDummy=new THREE.Object3D();
  function addMooredBoat(x,z,ry,bw,bl,tug=true){
    const boat=new THREE.Group();boat.position.set(x,-.05,z);boat.rotation.y=ry;group.add(boat);
    const hw=bw*.5,hl=bl*.5;
    const hullPts=[[0,-hl],[hw*.92,-hl*.45],[hw,hl*.92],[hw*.75,hl],[-hw*.75,hl],[-hw,hl*.92],[-hw*.92,-hl*.45]];
    const hullShape=new THREE.Shape();hullShape.moveTo(hullPts[0][0],hullPts[0][1]);for(let i=1;i<hullPts.length;i++)hullShape.lineTo(hullPts[i][0],hullPts[i][1]);hullShape.closePath();
    const hullGeo=new THREE.ExtrudeGeometry(hullShape,{depth:1.35,bevelEnabled:true,bevelThickness:.14,bevelSize:.12,bevelSegments:2});
    hullGeo.rotateX(Math.PI/2);
    const deckGeo=new THREE.ExtrudeGeometry(hullShape,{depth:.22,bevelEnabled:false});deckGeo.rotateX(Math.PI/2);
    const partsByMat=new Map();
    const pushBoatPart=(material,srcGeo,position=[0,0,0],scale=[1,1,1],rotation=[0,0,0])=>{
      const g=srcGeo.index?srcGeo.toNonIndexed():srcGeo.clone();
      boatPartDummy.position.set(...position);boatPartDummy.scale.set(...scale);boatPartDummy.rotation.set(...rotation);boatPartDummy.updateMatrix();
      g.applyMatrix4(boatPartDummy.matrix);
      let list=partsByMat.get(material);if(!list){list=[];partsByMat.set(material,list);}
      list.push(g);
    };
    pushBoatPart(mat.navy,hullGeo,[0,.82,0]);hullGeo.dispose();
    pushBoatPart(mat.orange,deckGeo,[0,.98,0],[.94,1,.94]);deckGeo.dispose();
    pushBoatPart(mat.white,geom.box,[0,1.95,hl*.18],[bw*.54,1.65,bl*.28]);
    pushBoatPart(mat.roof,geom.box,[0,2.85,hl*.18],[bw*.58,.14,bl*.31]);
    pushBoatPart(mat.glass,geom.box,[0,2.15,hl*.18-bl*.142],[bw*.46,.56,.08]);
    for(const s of [-1,1])pushBoatPart(mat.glass,geom.box,[s*bw*.272,2.15,hl*.18],[.06,.5,.2*bl]);
    if(tug){
      pushBoatPart(mat.black,geom.cylinder,[0,3.5,hl*.42],[bw*.09,bw*.09,1.8]);
      pushBoatPart(mat.orange,geom.cylinder,[0,3.8,hl*.42],[bw*.095,bw*.095,.32]);
      pushBoatPart(mat.metal,geom.cylinder,[0,3.5,hl*.18],[.06,.06,1.4]);
      pushBoatPart(mat.warm,geom.box,[0,4.25,hl*.18],[bw*.22,.1,.1]);
      for(let i=-2;i<=2;i++)pushBoatPart(mat.black,geom.cylinder,[hw*.98,.5,i*bl*.16],[.22,.22,.45],[0,0,Math.PI/2]);
    }else{
      pushBoatPart(mat.teal,geom.box,[0,1.25,-hl*.25],[bw*.62,.6,bl*.36]);
    }
    for(const [material,geos] of partsByMat){
      let merged;
      if(geos.length===1){merged=geos[0];}
      else{merged=mergeGeometries(geos,false);for(const g of geos)g.dispose();}
      const mesh=new THREE.Mesh(merged,material);mesh.castShadow=true;mesh.receiveShadow=true;boat.add(mesh);
    }
    return boat;
  }
  const boats=[],boatRecords=[],containerSpecs=[];let railTrain=null;
  function registerBoat(x,z,ry,bw,bl,tug=true){const b=addMooredBoat(x,z,ry,bw,bl,tug);boats.push(b);boatRecords.push({group:b,bw,bl,tug});return b;}
  if(kind==='harbor'){
  // Harbor: container stacks, a pair of gantry cranes, piers and buoy lights.
  box('edge',106,.1,26,14,1.6,54);box('sidewalk',106,1,26,14,.3,54);
  for(let i=0;i<12;i++){const x=103+(i%2)*6.2,z=4+Math.floor(i/2)*8.3,bodyMat=i%3===0?'orange':i%3===1?'teal':'navy',bodyIndex=box(bodyMat,x,2.3,z,5.3,2.4,6.7),roofIndex=box('metal',x,3.52,z,5.3,.06,6.7),ribIndices=[];for(let k=0;k<5;k++)ribIndices.push(box('metal',x-2.68,2.35,z-2.6+k*1.3,.035,2.1,.07));containerSpecs.push({x,y:2.3,z,w:5.3,h:2.4,d:6.7,color:bodyMat==='orange'?'#e68a4d':bodyMat==='teal'?'#52abb0':'#3c6790',bodyMat,bodyIndex,roofIndex,ribIndices});}
  for(const z of [-5,58]){for(const x of [99,111])box('metal',x,6.7,z,.7,11.4,.7);box('orange',105,12.6,z,13.3,1,.9);box('orange',111,12.6,z-7,.8,.85,15);line([111,12.4,z-12],[111,5.2,z-12],.045,'metal');box('black',111,4.9,z-12,1,.6,.7);line([99,1,z],[111,11.9,z],.1,'metal');box('yellow',111,13.23,z-13,.22,.2,.22);}
  box('edge',38,-.05,83,72,1.5,17);box('sidewalk',38,.78,83,72,.22,17);
  for(let x=6;x<73;x+=9){cylinder('black',x,.9,90,.3,.35);box('warm',x,.97,90,.17,.05,.17);}
  // Moored harbor tug & escort workboat with flared extruded hulls
  registerBoat(39,100,0,7.8,17.2,true);
  registerBoat(14,98,-.35,4.2,10.5,false);
  for(const [x,z] of [[-116,-55],[-114,18],[118,-53],[127,24],[86,106],[-53,106]]){cylinder('orange',x,.05,z,.8,1.5);cylinder('metal',x,1.25,z,.12,1.3);part('sphere','red',x,2,z,.2,.2,.2);}
  radarLand.push({x:106,z:26,w:14,d:54},{x:38,z:83,w:72,d:17});
  }else if(kind==='canal'){
    for(const x of [-16,16])for(let z=-79;z<74;z+=10){if(layout.roads.some(r=>r.bridge&&rectOverlap(x,z,1,1,roadRect(r),1)))continue;cylinder('metal',x,1.55,z,.13,1.1);box('neon',x,2.15,z,.27,.16,.27);}
    for(const a of [-1,1]){box('teal',a*13.5,-.08,-5,2.7,.6,158);box('neon',a*14.1,.26,-5,.14,.05,157);}
    for(const [x,z,ry] of [[-4,-37,0],[5,59,Math.PI],[28,0,Math.PI/2]])registerBoat(x,z,ry,3.8,9.4,false);
    const rail=layout.rail;box('navy',rail.x,rail.y-.3,rail.z,rail.length,.6,3.3);for(const a of [-1,1])box('metal',rail.x,rail.y+.12,rail.z+a*1.08,rail.length,.13,.12);
    for(let x=-88;x<=88;x+=16){box('metal',x,4.5,rail.z,.75,8.8,1.9);box('navy',x,rail.y-.6,rail.z,3.2,.5,4);obstacles.push({x,z:rail.z,w:.75,d:1.9,h:rail.y});}for(let x=-89;x<92;x+=4)box('white',x,rail.y+.03,rail.z,.15,.1,2.7);
    for(const x of [-69,54]){box('roof',x,rail.y+.15,rail.z,17,.4,6.3);for(const a of [-1,1])for(const b of [-1,1])box('metal',x+a*6,10.65,rail.z+b*2.4,.2,3,.2);box('teal',x,12.2,rail.z,18,.3,6.8);box('neon',x,12.25,rail.z+3.45,15,.16,.09);
      obstacles.push({x,z:rail.z,w:18,d:6.8,bottom:rail.y-.05,h:12.4});
    }
    obstacles.push({x:rail.x,z:rail.z,w:rail.length,d:3.3,bottom:rail.y-.6,h:rail.y+.19});
    if(!sites.some(s=>s.platform?.type==='train')){
      railTrain=new THREE.Group();railTrain.position.set(-65,rail.y,rail.z);group.add(railTrain);
      for(let i=0;i<3;i++){addMesh(railTrain,geom.box,mat.white,[-i*8,1.05,0],[7.2,1.6,2.1]);addMesh(railTrain,geom.box,mat.glass,[-i*8,1.25,0],[6.7,.65,2.15]);addMesh(railTrain,geom.box,mat.teal,[-i*8,1.92,0],[7.1,.15,2.2]);}
    }
    for(const [x,z] of layout.buoys){cylinder('orange',x,.05,z,.55,1.5);box('neon',x,1,z,.18,.12,.18);}
  }else if(kind==='islands'){
    // Offshore research islands use low outposts, a lighthouse and rough open water.
    cylinder('white',29,6.3,56,1.65,10.5);cylinder('orange',29,8.8,56,1.69,1.5);cylinder('navy',29,11.7,56,2.25,.5);cylinder('window',29,12.45,56,1.5,1.1);cylinder('roof',29,13.08,56,2,.2);obstacles.push({x:29,z:56,w:4.5,d:4.5,h:13.2});
    for(const [x,z] of [[-80,-28],[64,-39],[-24,-65],[-7,54]])for(let j=0;j<3;j++){box('metal',x+j*2.4,1.7,z,.16,1.3,.16);box('glass',x+j*2.4,2.35,z,1.9,.12,3.3);box('neon',x+j*2.4,2.43,z,.03,.025,3.2);}
    for(const [x,z] of layout.buoys){cylinder('orange',x,.05,z,.65,1.5);cylinder('metal',x,1.25,z,.1,1.3);part('sphere','red',x,2,z,.17,.17,.17);}
  }
  // Ordinary geometry gives every renderer a readable water surface. These
  // sparse crests sit below boats and never participate in flight collisions.
  for(let i=0;i<(['dry','lava'].includes(layout.terrain)?0:kind==='islands'?90:65);i++){
    const x=-108+rand()*216,z=-88+rand()*171;
    if(layout.land.some(r=>rectOverlap(x,z,8,2,r,1)))continue;
    if(!texturedFacades)box('teal',x,layout.waterY!=null?layout.waterY+.07:-.68,z,3+rand()*5,.025,.09+rand()*.12,-.16);
    else{rand();rand();}
  }
  if(kind==='harbor'){
    // Lamps and fenders along the newly opened southeast boat inlet.
    for(let z=19;z<70;z+=10){cylinder('black',49.7,.95,z,.33,.5);box('warm',49.7,1.23,z,.19,.08,.19);}
    for(let x=59;x<96;x+=12){cylinder('black',x,.95,9.8,.33,.5);box('warm',x,1.23,9.8,.19,.08,.19);}
  }
  // Trees are compact instanced canopies; palms frame the base approach.
  if(['harbor','canal','islands'].includes(kind))for(let i=0;i<62;i++){const x=-95+rand()*188,z=-79+rand()*150;if(!inLand(x,z,4,4,true)||reserved.some(r=>rectOverlap(x,z,3,3,r,0))||roadXs.some(v=>Math.abs(v-x)<5)||roadZs.some(v=>Math.abs(v-z)<5)||obstacles.some(o=>rectOverlap(x,z,3,3,o,1)))continue;cylinder('trunk',x,2.3,z,.22,2.5);part('sphere','tree',x,4.3,z,1.65,2.25,1.65,rand()*TAU,'#'+new THREE.Color().setHSL(.45,.29,.19+rand()*.09).getHexString());}
  if(kind==='harbor')for(let z=-79;z<73;z+=14){box('black',-97,1.6,z,.4,1,.4);box('neon',-97,2.16,z,.25,.14,.25);}
  const carEntries=[];
  const trafficSpans=[];
  for(const r of layout.roads){
    if(r.axis!=='x'||r.bridge||r.length<=40)continue;
    const segMin=r.x-r.length/2+2,segMax=r.x+r.length/2-2;
    if(Math.abs(r.z-base.z)<17.5){
      const leftMax=Math.min(segMax,base.x-19),rightMin=Math.max(segMin,base.x+19);
      if(leftMax-segMin>=22)trafficSpans.push({z:r.z,min:segMin,max:leftMax});
      if(segMax-rightMin>=22)trafficSpans.push({z:r.z,min:rightMin,max:segMax});
    } else {
      trafficSpans.push({z:r.z,min:segMin,max:segMax});
    }
  }
  function carPart(slot,material,x,y,z,w,h,d,color=null){
    const key='car:'+slot;let batch=batches.get(key);
    if(!batch){batch={geometry:geom.box,material:mat[material],items:[]};batches.set(key,batch);}
    batch.items.push({x,y,z,w,h,d,ry:0,color});return batch.items.length-1;
  }
  const desiredTraffic=trafficSpans.length?(layout.trafficCount??(kind==='islands'?0:14)):0;
  for(let i=0;i<desiredTraffic;i++){
    const span=trafficSpans[i%trafficSpans.length];
    const x=span.min+rand()*(span.max-span.min),z=span.z+(i%2?1.5:-1.5),direction=i%2?1:-1,color=['#db926a','#78a6ac','#9ab7bb','#526e80'][i%4];
    const bodyIndex=carPart('body','white',x,1.76,z,2.7,.66,1.3,color);
    const cabinIndex=carPart('cabin','glass',x-.18*direction,2.18,z,1.32,.42,1.12);
    const lampIndex=carPart('lamp','warm',x+direction*1.38,1.72,z,.07,.14,1.04);
    const tailIndex=carPart('tail','red',x-direction*1.38,1.74,z,.07,.13,.98);
    carEntries.push({x,z,direction,speed:3+rand()*3,color,bodyIndex,cabinIndex,lampIndex,tailIndex,min:span.min,max:span.max});
  }
  if(kind==='canyon')addEmberShoulder(group,obstacles);
  if(kind==='glacier'){
    const train=sites.find(site=>site.platform?.type==='train');
    if(train)buildRailCutCores(box,obstacles,train.platform.path[0]);
  }
  facades?.attach(group);
  function setMultiLightRig(rig){
    if(!rig?.uniforms)return;
    waterMaterial.uniforms.uDynLightPos=rig.uniforms.uDynLightPos;
    waterMaterial.uniforms.uDynLightCol=rig.uniforms.uDynLightCol;
    waterMaterial.uniforms.uDynLightCount=rig.uniforms.uDynLightCount;
    const seen=new Set();
    group.traverse(o=>{
      if(!o.isMesh&&!o.isInstancedMesh)return;
      const mats=Array.isArray(o.material)?o.material:[o.material];
      for(const m of mats){
        if(!m||seen.has(m))continue;
        seen.add(m);
        if(m.isMeshStandardMaterial||m.isMeshPhysicalMaterial||m.isMeshLambertMaterial||m.isMeshPhongMaterial){
          attachMultiLightShader(m,rig);
        }
      }
    });
  }
  // Merge unqueried static solid instanced batches that share exact PBR shader config.
  const extraOwned=[];
  const mergeStaticBatches=(targetKey,geometry,sourceMatKeys)=>{
    const combined=[];
    for(const mk of sourceMatKeys){
      const key=`${targetKey.split(':')[0]}:${mk}`;
      const batch=batches.get(key);
      if(!batch)continue;
      const baseHex='#'+batch.material.color.getHexString();
      for(const it of batch.items)combined.push({...it,color:it.color??baseHex});
      batches.delete(key);
    }
    if(combined.length){
      const mergedMat=solid('#ffffff');
      extraOwned.push(mergedMat);
      batches.set(targetKey,{geometry,material:mergedMat,items:combined});
    }
  };
  mergeStaticBatches('box:static-solid',geom.box,kind==='harbor'?['paint','utility','black','orange','trunk']:['paint','utility','black','teal','orange','trunk']);
  mergeStaticBatches('cylinder:static-solid',geom.cylinder,['black','trunk','orange','roof','teal','navy','white','paint','utility','building','edge','ground','road','sidewalk']);
  mergeStaticBatches('sphere:static-solid',geom.sphere,['edge','white','navy','paint','utility','black','teal','orange','trunk','roof','building','sidewalk','ground','road']);
  if(yellowPadRings.length){
    const yellowPadRingGeo=new THREE.RingGeometry(5*.83,5*.88,48);yellowPadRingGeo.rotateX(-Math.PI/2);
    extraOwned.push(yellowPadRingGeo);
    const padInst=new THREE.InstancedMesh(yellowPadRingGeo,mat.yellow,yellowPadRings.length);
    padInst.name='pad-rings-yellow';padInst.castShadow=false;padInst.receiveShadow=true;
    yellowPadRings.forEach((p,i)=>{dummy.position.set(p.x,p.y,p.z);dummy.scale.set(1,1,1);dummy.rotation.set(0,0,0);dummy.updateMatrix();padInst.setMatrixAt(i,dummy.matrix);});
    padInst.instanceMatrix.needsUpdate=true;padInst.computeBoundingSphere();group.add(padInst);
  }
  // Freeze static matrices; keep car batches dynamic.
  const meshByKey=new Map();
  for(const [key,batch] of batches){const mesh=new THREE.InstancedMesh(batch.geometry,batch.material,batch.items.length);mesh.name=key;mesh.castShadow=!['warm','window','neon','red','yellow','ember','emberCore','lava','lavaCore','lamp','tail'].includes(key.split(':')[1]);mesh.receiveShadow=true;
    batch.items.forEach((v,i)=>{dummy.position.set(v.x,v.y,v.z);dummy.scale.set(v.w,v.h,v.d);dummy.rotation.set(0,v.ry,0);if(v.q)dummy.quaternion.copy(v.q);dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);mesh.setColorAt(i,new THREE.Color(v.color??'#ffffff'));});
    mesh.instanceMatrix.needsUpdate=true;if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;mesh.computeBoundingSphere();group.add(mesh);meshByKey.set(key,mesh);}
  const foundationPlinths=createFoundationPlinths({group,obstacles,mapKind:kind,base,rescueSites},mission,null,{texturedFacades});
  if(foundationPlinths?.group)group.add(foundationPlinths.group);
  const farpSpec=mission?.farp!==undefined?mission.farp:(mission?.extractionZones?.farp??FARP_SPECS_BY_KIND[kind]??null);
  const farpPad=farpSpec?createFarpExtractionPad(farpSpec,{mapKind:kind}):null;
  if(farpPad?.group)group.add(farpPad.group);
  const vesselSpec=mission?.forwardVessel!==undefined?mission.forwardVessel:(FORWARD_VESSEL_SPECS_BY_KIND[kind]??null);
  const forwardVessel=vesselSpec?createForwardExtractionVessel(vesselSpec,{mapKind:kind,waterY:baseWaterY}):null;
  if(forwardVessel?.group)group.add(forwardVessel.group);
  const boatWakes=(water.visible&&boatRecords.length)?createVesselWakeQuads(boatRecords,{waterY:baseWaterY+.04,opacity:.36}):null;
  if(boatWakes?.group)group.add(boatWakes.group);
  if(multiLightRig)setMultiLightRig(multiLightRig);
  const carMeshes={body:meshByKey.get('car:body'),cabin:meshByKey.get('car:cabin'),lamp:meshByKey.get('car:lamp'),tail:meshByKey.get('car:tail')};
  // Dedicated dynamic car batches keep static building/road batches frustum-culled.
  Object.values(carMeshes).filter(Boolean).forEach(m=>{m.frustumCulled=false;m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);});
  function updateCar(mesh,id,x,y,z,w,h,d){dummy.position.set(x,y,z);dummy.rotation.set(0,0,0);dummy.scale.set(w,h,d);dummy.updateMatrix();mesh.setMatrixAt(id,dummy.matrix);}
  const strobeMesh=meshByKey.get('box:red');
  const strobeColor=new THREE.Color();
  const roads={x:roadXs,z:roadZs,width:5.3,segments:layout.roads.map(r=>({x1:r.x-(r.axis==='x'?r.length/2:0),z1:r.z-(r.axis==='z'?r.length/2:0),x2:r.x+(r.axis==='x'?r.length/2:0),z2:r.z+(r.axis==='z'?r.length/2:0),width:r.width,bridge:!!r.bridge})).concat((layout.paths??[]).map(p=>({...p,bridge:false})))};
  group.userData={roads,radarLand,mapKind:kind,base,rescueSites,farpPad:farpSpec?{...farpSpec}:null,forwardVessel:vesselSpec?{...vesselSpec}:null,landBounds:{minX:-100,maxX:100,minZ:-85,maxZ:78},seed:mission.seed};
  let disposed=false;
  const propCleanups=[];
  let activeRig=multiLightRig||null;
  const attachPropMaterial=m=>{if(activeRig?.uniforms&&m?.isMeshStandardMaterial)attachMultiLightShader(m,activeRig);};
  const setMultiLightRigWrapped=rig=>{activeRig=rig||activeRig;setMultiLightRig(rig);};
  const propOpts={loader:propLoader,isDisposed:()=>disposed,onCleanup:fn=>propCleanups.push(fn),onAttachMaterial:attachPropMaterial};
  const trafficUpgrade=upgradeWorldTrafficVehicles(group,carEntries,carMeshes,propOpts);
  const boatsReady=upgradeHarborBoats(boatRecords,propOpts);
  const containersReady=upgradeHarborContainers(group,containerSpecs,meshByKey,propOpts);
  const livingWorldReady=Promise.all([trafficUpgrade.ready,boatsReady,containersReady]);
  return {group,obstacles,base,rescueSites,roads,radarLand,carEntries,mapKind:kind,biomeIdentity,terrain:layout.terrain??'coastal',runway:{...runway},foundationPlinths,farpPad,forwardVessel,boatWakes,livingWorldReady,setMultiLightRig:setMultiLightRigWrapped,setComposerHdrMode(enabled){const linear=Boolean(enabled);waterMaterial.toneMapped=!linear;waterMaterial.uniforms.uComposerLinear.value=linear?1:0;},setFloodCrest(floodCrestY,floodBaseY=1.5){if(!Number.isFinite(floodCrestY)||floodCrestY<=floodBaseY+1e-4){activeWaterY=baseWaterY;}else{const rise=floodCrestY-floodBaseY;const t=Math.min(1,Math.max(0,rise/1.2));activeWaterY=baseWaterY*(1-t)+(floodCrestY-.08)*t;}water.position.y=activeWaterY;if(boatWakes?.group)boatWakes.group.position.y=activeWaterY-baseWaterY;forwardVessel?.setWaterLevel(activeWaterY);},setTreeWash(x,y,z,strength=0){treeUniforms.uTreeWash.value.set(x,y,z,strength);},update(dt,time,frontWet=0){
    if(disposed)return;waterMaterial.uniforms.uTime.value=time*(kind==='islands'?1.7:1);updateWater(waterMaterial,time,{quality:texturedFacades?'high':'low'});boatWakes?.update(time);farpPad?.update(time);forwardVessel?.update(time);treeUniforms.uTreeTime.value=time;roadTimeUniform.value=time;roadWetUniform.value=Math.min(1,baseRoadWet+(Number.isFinite(frontWet)?Math.max(0,frontWet)*.65:0));
    if(strobeMesh&&towerStrobes.length){for(const s of towerStrobes){const pulse=Math.pow(.5+.5*Math.sin(time*4.2+s.phase),5);strobeColor.setRGB(.25+pulse*2.2,.08+pulse*.35,.1+pulse*.35);strobeMesh.setColorAt(s.id,strobeColor);}if(strobeMesh.instanceColor)strobeMesh.instanceColor.needsUpdate=true;}
    for(const boat of boats){boat.rotation.z=Math.sin(time*.6)*.018;boat.position.y=(activeWaterY-baseWaterY)-.05+Math.sin(time*.85)*.08;}if(railTrain)railTrain.position.x=-68+(time*5%138);
    let anyPrimitiveCar=false;
    for(const c of carEntries){c.x+=c.direction*c.speed*dt;if(c.x>c.max)c.x=c.min;if(c.x<c.min)c.x=c.max;if(c.upgraded)continue;anyPrimitiveCar=true;updateCar(carMeshes.body,c.bodyIndex,c.x,1.76,c.z,2.7,.66,1.3);updateCar(carMeshes.cabin,c.cabinIndex,c.x-.18*c.direction,2.18,c.z,1.32,.42,1.12);updateCar(carMeshes.lamp,c.lampIndex,c.x+c.direction*1.38,1.72,c.z,.07,.14,1.04);if(carMeshes.tail)updateCar(carMeshes.tail,c.tailIndex,c.x-c.direction*1.38,1.74,c.z,.07,.13,.98);}
    if(anyPrimitiveCar){Object.values(carMeshes).filter(Boolean).forEach(m=>{m.visible=true;m.instanceMatrix.needsUpdate=true;});}
    else if(carEntries.length>0){Object.values(carMeshes).filter(Boolean).forEach(m=>{m.visible=false;});}
    trafficUpgrade.update();
  },dispose(){if(disposed)return;disposed=true;for(const fn of propCleanups.splice(0)){try{fn();}catch{}}farpPad?.dispose();forwardVessel?.dispose();foundationPlinths?.dispose();boatWakes?.dispose();disposeGroup(group,[...Object.values(geom),...Object.values(mat),...extraOwned]);}};
}
