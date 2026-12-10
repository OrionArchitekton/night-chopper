import * as THREE from 'three';

export const WORLD_BIOME_IDENTITY = Object.freeze({
  harbor: Object.freeze({
    crownArchetype: 'maritime_gable',
    waterAbsorption: Object.freeze({ deepColor: '#122f42', shallowColor: '#4a98a3', beerCoeffs: Object.freeze([0.46, 0.17, 0.095]), waveTimeScale: 1.0, wetBase: 0.48 }),
    surfaceRoughness: Object.freeze({ ground: 0.72, roof: 0.66, road: 0.44 }),
  }),
  canal: Object.freeze({
    crownArchetype: 'setback_neon',
    waterAbsorption: Object.freeze({ deepColor: '#0e2338', shallowColor: '#3d8b9e', beerCoeffs: Object.freeze([0.54, 0.21, 0.11]), waveTimeScale: 0.88, wetBase: 0.52 }),
    surfaceRoughness: Object.freeze({ ground: 0.64, roof: 0.58, road: 0.36 }),
  }),
  islands: Object.freeze({
    crownArchetype: 'storm_cupola',
    waterAbsorption: Object.freeze({ deepColor: '#091b2e', shallowColor: '#3b8394', beerCoeffs: Object.freeze([0.58, 0.24, 0.12]), waveTimeScale: 1.7, wetBase: 0.62 }),
    surfaceRoughness: Object.freeze({ ground: 0.76, roof: 0.62, road: 0.42 }),
  }),
  canyon: Object.freeze({
    crownArchetype: 'mesa_sunshade',
    waterAbsorption: Object.freeze({ deepColor: '#2d3a3f', shallowColor: '#6d827c', beerCoeffs: Object.freeze([0.62, 0.36, 0.28]), waveTimeScale: 0.75, wetBase: 0.0 }),
    surfaceRoughness: Object.freeze({ ground: 0.88, roof: 0.82, road: 0.76 }),
  }),
  snow: Object.freeze({
    crownArchetype: 'alpine_aframe',
    waterAbsorption: Object.freeze({ deepColor: '#1d3f52', shallowColor: '#6999a8', beerCoeffs: Object.freeze([0.38, 0.15, 0.08]), waveTimeScale: 0.92, wetBase: 0.12 }),
    surfaceRoughness: Object.freeze({ ground: 0.68, roof: 0.64, road: 0.52 }),
  }),
  citadel: Object.freeze({
    crownArchetype: 'ashlar_crenel',
    waterAbsorption: Object.freeze({ deepColor: '#1e3a44', shallowColor: '#5c9189', beerCoeffs: Object.freeze([0.42, 0.19, 0.13]), waveTimeScale: 0.84, wetBase: 0.08 }),
    surfaceRoughness: Object.freeze({ ground: 0.80, roof: 0.76, road: 0.68 }),
  }),
  rain: Object.freeze({
    crownArchetype: 'monsoon_eave',
    waterAbsorption: Object.freeze({ deepColor: '#1c3440', shallowColor: '#4d797c', beerCoeffs: Object.freeze([0.64, 0.31, 0.22]), waveTimeScale: 1.0, wetBase: 0.88 }),
    surfaceRoughness: Object.freeze({ ground: 0.46, roof: 0.38, road: 0.22 }),
  }),
  wildfire: Object.freeze({
    crownArchetype: 'ember_baffle',
    waterAbsorption: Object.freeze({ deepColor: '#2c2d29', shallowColor: '#65695b', beerCoeffs: Object.freeze([0.72, 0.48, 0.38]), waveTimeScale: 0.8, wetBase: 0.0 }),
    surfaceRoughness: Object.freeze({ ground: 0.90, roof: 0.84, road: 0.78 }),
  }),
  glacier: Object.freeze({
    crownArchetype: 'cryo_vault',
    waterAbsorption: Object.freeze({ deepColor: '#153b54', shallowColor: '#72bed1', beerCoeffs: Object.freeze([0.31, 0.11, 0.055]), waveTimeScale: 0.78, wetBase: 0.08 }),
    surfaceRoughness: Object.freeze({ ground: 0.58, roof: 0.54, road: 0.46 }),
  }),
  volcano: Object.freeze({
    crownArchetype: 'basalt_blast_cap',
    waterAbsorption: Object.freeze({ deepColor: '#241c1d', shallowColor: '#7a4532', beerCoeffs: Object.freeze([0.78, 0.56, 0.44]), waveTimeScale: 0.9, wetBase: 0.0 }),
    surfaceRoughness: Object.freeze({ ground: 0.92, roof: 0.86, road: 0.80 }),
  }),
});

export function getBiomeVisualIdentity(kind = 'harbor') {
  return WORLD_BIOME_IDENTITY[kind] ?? WORLD_BIOME_IDENTITY.harbor;
}

const THEMES = {
  rain:{ground:'#5d746b',edge:'#35565c',road:'#223a46',sidewalk:'#85978f',paint:'#c2d4bb',building:'#ffffff',roof:'#5f7877',utility:'#47606c',glass:'#355c6f',window:'#b9e9dd',warm:'#ffd497',orange:'#c88d5c',teal:'#629a91',navy:'#435f72',white:'#d4dfd5',metal:'#789491',black:'#253e4c',tree:'#477565',trunk:'#526858',neon:'#a5e5d3'},
  wildfire:{ground:'#68654f',edge:'#48453c',road:'#4c443b',sidewalk:'#95876c',paint:'#d9be8e',building:'#ffffff',roof:'#888672',utility:'#636860',glass:'#496a70',window:'#b7d7c5',warm:'#f7d3a3',orange:'#c78755',teal:'#657d71',navy:'#5a6261',white:'#dfd2ae',metal:'#969881',black:'#303c3e',tree:'#6e8261',trunk:'#3d4440',neon:'#b1e2c8'},
  glacier:{ground:'#9ec4d4',edge:'#437994',road:'#4f768b',sidewalk:'#99c0cf',paint:'#d4edf5',building:'#ffffff',roof:'#a6cad9',utility:'#6c96a3',glass:'#387693',window:'#aeeef1',warm:'#ffdda8',orange:'#d9956c',teal:'#84c6d0',navy:'#55809e',white:'#b5d4e0',metal:'#92b0b8',black:'#30536d',tree:'#65878c',trunk:'#54717c',neon:'#9cf0ed'},
  volcano:{ground:'#555f69',edge:'#38414f',road:'#2c3744',sidewalk:'#7f8889',paint:'#dac4a2',building:'#ffffff',roof:'#8f928b',utility:'#5d6a75',glass:'#426b7c',window:'#b6e2da',warm:'#ffd4a3',orange:'#d89668',teal:'#718d89',navy:'#5c6575',white:'#dcd7c2',metal:'#9da4a0',black:'#2a3544',tree:'#62655f',trunk:'#44494f',neon:'#c0e9d5'},
  canyon: {
    ground:'#b97a52',edge:'#764939',road:'#594740',sidewalk:'#bf8d64',paint:'#e4be93',building:'#ffffff',roof:'#bc8761',utility:'#74594d',glass:'#234653',window:'#9fd3d3',warm:'#f3c38b',orange:'#d49a5b',teal:'#577673',navy:'#69585a',white:'#ebd09c',metal:'#9e8974',black:'#3e3737',tree:'#826f48',trunk:'#7b6545',neon:'#a9e7d0'
  },
  snow: {
    ground:'#a9bec8',edge:'#769eb1',road:'#4a6474',sidewalk:'#9eb8c3',paint:'#d3e4ec',building:'#ffffff',roof:'#b2c5ce',utility:'#668896',glass:'#2a687d',window:'#7bd4e7',warm:'#ffd4a0',orange:'#cf805c',teal:'#93ccd4',navy:'#587999',white:'#becfd6',metal:'#7e9aa3',black:'#2a475d',tree:'#397272',trunk:'#455f63',neon:'#67c9cc'
  },
  citadel: {
    ground:'#8b9b92',edge:'#5d7876',road:'#566567',sidewalk:'#9fb3a8',paint:'#eadbb9',building:'#ffffff',roof:'#c5b99e',utility:'#698885',glass:'#3a787e',window:'#dbcf9b',warm:'#ffe2ab',orange:'#b97e5e',teal:'#59978d',navy:'#516e73',white:'#ebe0c2',metal:'#809c99',black:'#2a484b',tree:'#4c8569',trunk:'#697552',neon:'#abe1ca'
  }
};
const COLORS = {
  rain:['#849990','#95a89e','#749295','#a6b3a4','#789899'],
  wildfire:['#a3a485','#b3ab94','#8d9683','#b5b197','#9b9f85'],
  glacier:['#9fc5d4','#8fb8c8','#a8cdd9','#83aec0','#96bfd0'],
  volcano:['#9fa298','#98a4a6','#b0b6a8','#8696a3','#aaada0'],
  canyon:['#b68866','#c29d79','#a2765d','#b49575','#ae9c82'],
  snow:['#abbfc7','#9ab5bf','#b5c4c0','#8ca9b7','#aebdc0'],
  citadel:['#c1b597','#b1b299','#ccc2a8','#a4b4a3','#b8b69a']
};
export const themeBuildingColors = kind => COLORS[kind];
export function configureWorldTheme(kind,materials){
  const identity = getBiomeVisualIdentity(kind);
  if (THEMES[kind]) {
    for(const [key,color] of Object.entries(THEMES[kind])){const m=materials[key];if(!m)continue;m.color.set(color);if(m.emissive&&m.emissive.getHex()!==0)m.emissive.set(color);}
  }
  if (materials.ground) materials.ground.roughness = identity.surfaceRoughness.ground;
  if (materials.roof) materials.roof.roughness = identity.surfaceRoughness.roof;
  if (materials.road) materials.road.roughness = identity.surfaceRoughness.road;
  const make=color=>new THREE.MeshStandardMaterial({color,roughness:.9,metalness:.03,flatShading:false});
  const makeIce=(color,emissive,roughness=.24,emissiveIntensity=.18)=>new THREE.MeshStandardMaterial({color,roughness,metalness:.15,emissive,emissiveIntensity,flatShading:false});
  if(kind==='canyon'){materials.strata=make('#e3b183');materials.valley=make('#92674e');}
  if(kind==='snow')materials.ice=makeIce('#a7d5de','#1d566d',.26,.16);
  if(kind==='citadel')materials.stone=make('#cfbea0');
  if(kind==='rain'){
    materials.flood=make('#355b68');materials.puddle=new THREE.MeshStandardMaterial({color:'#789e9e',metalness:.45,roughness:.16});
    materials.road.roughness=.22;materials.road.metalness=.35;
  }
  if(kind==='wildfire'){
    materials.strata=make('#a59a7a');materials.valley=make('#8a8171');
    materials.ember=new THREE.MeshStandardMaterial({color:'#4a2116',emissive:'#eb6a2a',emissiveIntensity:1.55,roughness:.82,metalness:.05});
    materials.emberCore=new THREE.MeshStandardMaterial({color:'#ffd996',emissive:'#ffaa44',emissiveIntensity:2.35,roughness:.45,metalness:.02});
  }
  if(kind==='glacier'){
    materials.ice=makeIce('#b4ecfa','#2889ab',.16,.34);materials.ice.metalness=.22;
    materials.deepIce=makeIce('#4da3cc','#175b7c',.22,.32);materials.deepIce.metalness=.24;
    materials.frozen=new THREE.MeshStandardMaterial({color:'#82cce2',roughness:.24,metalness:.24,emissive:'#185872',emissiveIntensity:.2});
  }
  if(kind==='volcano'){
    materials.strata=make('#8a665c');materials.basalt=make('#58616b');materials.basalt.side=THREE.DoubleSide;
    materials.lava=new THREE.MeshStandardMaterial({color:'#c84b24',emissive:'#e25822',emissiveIntensity:1.45,roughness:.62,metalness:.08});
    materials.lavaCore=new THREE.MeshStandardMaterial({color:'#ffcf75',emissive:'#ff9d3b',emissiveIntensity:2.25,roughness:.38,metalness:.04});
    materials.lavaCrust=make('#4c464b');
  }

}

// The playable terraces remain at y1.05. Extra depth reveals cliffs without
// raising the pickup floor into the y18 flight corridor.
export function buildThemeLand(r,{box},inset=0){
  const w=Math.max(4,r.w-inset),d=Math.max(4,r.d-inset),dy=inset>0?-0.04:0;
  if(r.style==='floodbank'){
    box('edge',r.x,-1.15+dy,r.z,w,4.4,d);box('ground',r.x,.97+dy,r.z,w,.16,d);
    if(!inset)for(const side of [-1,1]){box('sidewalk',r.x,1.16,r.z+side*r.d/2,r.w,.25,.5);box('sidewalk',r.x+side*r.w/2,1.16,r.z,.5,.25,r.d);}
    return true;
  }
  if(r.style==='cinder'||r.style==='basalt'){
    box('edge',r.x,-1.85+dy,r.z,w,5.8,d);box('strata',r.x,-2.7+dy,r.z,w+.08,.28,d+.08);box('ground',r.x,.96+dy,r.z,w,.18,d);return true;
  }
  if(r.style==='glacier'){
    box('edge',r.x,-2.5+dy,r.z,w,7.1,d);box('deepIce',r.x,-3.5+dy,r.z,w+.12,.5,d+.12);box('ice',r.x,-.7+dy,r.z,w+.08,1.1,d+.08);box('ground',r.x,.96+dy,r.z,w,.18,d);return true;
  }
  if(r.style==='mesa'){
    box('edge',r.x,-3.1+dy,r.z,w,8,d);
    box('strata',r.x,-4.6+dy,r.z,w+.12,.38,d+.12);box('strata',r.x,-2.1+dy,r.z,w+.1,.28,d+.1);
    box('ground',r.x,.98+dy,r.z,w,.14,d);return true;
  }
  if(r.style==='snow'){
    box('edge',r.x,-1.5+dy,r.z,w,4.8,d);box('ice',r.x,-.3+dy,r.z,w+.15,.65,d+.15);box('ground',r.x,.97+dy,r.z,w,.16,d);return true;
  }
  if(r.style==='fortress'){
    box('edge',r.x,-1.25+dy,r.z,w,3.5,d);box('stone',r.x,.45+dy,r.z,w+.15,.8,d+.15);box('ground',r.x,.98+dy,r.z,w,.14,d);return true;
  }
  return false;
}

export function buildThemeScenery(kind,api){
  if(!THEMES[kind])return;
  const {box,part,cylinder,line,layout,obstacles,available,inLand,rand}=api;
  const extension={rain:buildRainScenery,wildfire:buildWildfireScenery,glacier:buildGlacierScenery,volcano:buildVolcanoScenery}[kind];
  if(extension){extension(api);return;}
  for(const m of layout.monuments??[]){
    if(!available(m.x,m.z,m.w,m.d,2))continue;
    if(kind==='snow'){
      const h=m.h-1.05;
      part('cone','navy',m.x,1.05+h/2,m.z,m.w/2,h,m.d/2,.18);
      part('cone','white',m.x,m.h-h*.27,m.z,m.w*.29,h*.54,m.d*.29,.18);
    }else{
      box('edge',m.x,(m.h+1.05)/2,m.z,m.w,m.h-1.05,m.d);
      for(const y of [m.h*.35,m.h*.64])box('strata',m.x,y,m.z,m.w+.2,.45,m.d+.2);
      box('ground',m.x,m.h-.5,m.z,m.w*.84,1,m.d*.84);
    }
    obstacles.push({x:m.x,z:m.z,w:m.w+.3,d:m.d+.3,h:m.h});
  }
  if(kind==='canyon'){
    box('valley',0,-15,-5,800,.2,800);
    for(const [x,z] of [[-65,-8],[60,-76],[57,46]]){
      if(!available(x,z,16,12,1))continue;
      box('sidewalk',x,1.22,z,16,.32,12);
      for(const dx of [-5,0,5]){cylinder('metal',x+dx,3.5,z,1.65,4.7);cylinder('white',x+dx,5.9,z,1.7,.17);box('orange',x+dx,3.6,z-1.68,.32,3.6,.07);}
      line([x-7,1.8,z+3],[x+7,1.8,z+3],.17,'teal');cylinder('edge',x+6,5.6,z+4.1,.65,9);cylinder('orange',x+6,9.5,z+4.1,.68,.7);
      obstacles.push({x,z,w:16,d:12,h:10.1});
    }
    // The ore conveyor crosses the ravine below the flight corridor.
    box('metal',4,6,-16,84,.8,3.5);box('black',4,6.45,-16,82,.1,2.5);
    for(const x of [-34,-6,22,44]){box('metal',x,0,-16,.7,12,2.5);box('orange',x,6.7,-16,1,.5,3.8);obstacles.push({x,z:-16,w:.7,d:2.5,h:6});}
    for(let x=-34;x<45;x+=5)box('yellow',x,6.53,-16,.15,.03,2.5);
    obstacles.push({x:4,z:-16,w:84,d:3.5,bottom:5.6,h:7});
    for(let i=0;i<38;i++){
      const x=-96+rand()*191,z=-79+rand()*151;if(!available(x,z,3,3,0))continue;
      cylinder('tree',x,2.5,z,.24,2.9);
      for(const side of [-1,1]){line([x,2.7,z],[x+side*.65,2.7,z],.15,'tree');cylinder('tree',x+side*.65,3.1,z,.15,.9);}
    }
  }else if(kind==='snow'){
    const rail=layout.rail;
    box('navy',rail.x,rail.y-.3,rail.z,rail.width,.6,rail.length);
    for(const a of [-1,1])box('metal',rail.x+a*1.08,rail.y+.12,rail.z,.13,.13,rail.length);
    for(let z=rail.z-rail.length/2+2;z<rail.z+rail.length/2;z+=4)box('white',rail.x,rail.y+.03,z,3.5,.1,.16);
    for(let z=-75;z<=69;z+=18){box('metal',rail.x,4,z,1.4,10,1.4);box('teal',rail.x,8.35,z,6.8,.6,1.6);obstacles.push({x:rail.x,z,w:1.4,d:1.4,h:rail.y});}
    for(const z of rail.stations){
      box('navy',rail.x,8.5,z,11.8,.6,14);
      obstacles.push({x:rail.x,z,w:11.8,d:14,bottom:8.2,h:9.3});
      for(const side of [-1,1]){
        obstacles.push({x:rail.x+side*4.2,z,w:3.3,d:13,bottom:9.3,h:12.25});
        box('sidewalk',rail.x+side*3.9,9.15,z,2.2,.3,14);box('teal',rail.x+side*4.2,12.05,z,3.3,.3,13);box('neon',rail.x+side*5.9,12.04,z,.08,.15,12);
        for(const dz of [-4,4])box('metal',rail.x+side*5.5,10.5,z+dz,.2,2.8,.2);
      }
    }
    obstacles.push({x:rail.x,z:rail.z,w:rail.width,d:rail.length,bottom:rail.y-.6,h:rail.y+.19});
    for(const [x,z] of [[-91,-34],[28,-51],[83,-47],[-94,25]]){
      if(!available(x,z,12,12,1))continue;
      box('sidewalk',x,1.2,z,12,.3,12);cylinder('navy',x,2.35,z,4.6,2.6);cylinder('glass',x,3.35,z,4.65,.8);part('sphere','white',x,4,z,4.4,3.3,4.4);
      box('orange',x+4,2.1,z+3,3,2.1,2);cylinder('metal',x-3.5,5,z+3.5,.1,7.8);box('neon',x-3.5,8.9,z+3.5,.25,.2,.25);
      obstacles.push({x,z,w:12,d:12,h:9.1});
    }
    for(let i=0;i<62;i++){
      const x=-96+rand()*191,z=-79+rand()*151;if(!available(x,z,3,3,0))continue;
      cylinder('trunk',x,2.1,z,.22,2.1);part('cone','tree',x,4.1,z,1.7,4.6,1.7);
      // Snow rests on the same branch whorls, inside the existing tree's
      // envelope. Other white cones remain their authored rock/ice geometry.
      part('coniferSnow','white',x,4.1,z,1.7,4.6,1.7);
    }
    for(let i=0;i<24;i++){
      const x=-103+rand()*206,z=-85+rand()*166;if(layout.land.some(r=>Math.abs(x-r.x)<r.w/2+7&&Math.abs(z-r.z)<r.d/2+5)||Math.abs(x-rail.x)<7)continue;
      part('cylinder','ice',x,-.53,z,3+rand()*4,.28,2+rand()*3,rand()*Math.PI);part('cylinder','white',x,-.37,z,2+rand()*3,.08,1.5+rand()*2);
    }
    for(const [x,z] of layout.buoys){cylinder('orange',x,.05,z,.6,1.5);cylinder('metal',x,1.25,z,.1,1.3);box('neon',x,1.95,z,.2,.2,.2);}
  }else if(kind==='citadel'){
    for(const p of layout.paths){
      const dx=p.x2-p.x1,dz=p.z2-p.z1,length=Math.hypot(dx,dz),angle=Math.atan2(dx,dz),x=(p.x1+p.x2)/2,z=(p.z1+p.z2)/2;
      box('sidewalk',x,1.08,z,p.width+1.2,.12,length,angle);box('road',x,p.y,z,p.width,.045,length,angle);
      for(let t=4;t<length-2;t+=7)box('paint',p.x1+dx*t/length,p.y+.045,p.z1+dz*t/length,.15,.025,2.5,angle);
    }
    // Broad terraces establish the fortress silhouette; only its central tower
    // reaches the flight corridor, well clear of pickup circles and the convoy.
    box('stone',0,1.6,-29,36,1.1,27);box('sidewalk',0,2.5,-29,32,.8,23);box('building',0,6.6,-29,26,7.4,17,0,'#c6baa0');
    box('roof',0,10.7,-29,28,.8,19);box('stone',0,11.35,-29,22,.6,15);box('teal',0,11.85,-29,18,.4,12);
    for(const x of [-10,-5,5,10]){box('glass',x,6.2,-20.42,1.3,4.8,.12);box('white',x,5.4,-19.8,.45,6.6,.45);box('warm',x,9.3,-20.2,1.1,.3,.15);}
    for(const side of [-1,1]){box('orange',side*12.1,7.6,-20.2,1.8,3.2,.14);box('yellow',side*12.1,8.8,-20.1,.3,.6,.1);}
    obstacles.push({x:0,z:-29,w:36,d:27,h:12.1});
    const blocked=(x,z)=>Math.abs(x-api.base.x)<19&&Math.abs(z-api.base.z)<17||api.sites.some(s=>Math.abs(x-s.x)<9&&Math.abs(z-s.z)<9);
    for(const z of [-63,55])for(let x=-55;x<=55;x+=5){
      if(Math.abs(x)<8||blocked(x,z))continue;
      box('stone',x,4.1,z,5,6.1,2.5);box('roof',x,7.25,z,5.2,.3,2.7);
      for(const dx of [-1.5,1.5])box('stone',x+dx,7.95,z,1.25,1.15,2.7);
      obstacles.push({x,z,w:5.2,d:2.7,h:8.55});
    }
    for(const x of [-58,58])for(let z=-56;z<=49;z+=5){
      if(Math.abs(z)<9||blocked(x,z))continue;
      box('stone',x,4.1,z,2.5,6.1,5);box('roof',x,7.25,z,2.7,.3,5.2);
      for(const dz of [-1.5,1.5])box('stone',x,7.95,z+dz,2.7,1.15,1.25);
      obstacles.push({x,z,w:2.7,d:5.2,h:8.55});
    }
    for(const [x,z] of [[-69,-54],[69,-54],[69,47],[-62,39]]){
      // Stepped chamfered ashlar bastion keep replacing raw cylinder cans
      box('stone',x,2.15,z,9.4,2.2,9.4);
      box('stone',x,2.15,z,8.8,2.2,8.8,Math.PI/4);
      box('stone',x,6.25,z,7.8,6.2,7.8);
      box('stone',x,6.25,z,7.5,6.2,7.5,Math.PI/4);
      for(const sx of [-1,1])for(const sz of [-1,1]){
        box('stone',x+sx*3.65,5.65,z+sz*3.65,1.45,7.4,1.45);
        box('roof',x+sx*3.65,9.5,z+sz*3.65,1.65,.32,1.65);
      }
      for(const a of [0,Math.PI/2,Math.PI,Math.PI*1.5]){
        box('black',x+Math.sin(a)*3.96,6.8,z+Math.cos(a)*3.96,.34,2.15,.16,a);
        box('warm',x+Math.sin(a)*3.92,6.8,z+Math.cos(a)*3.92,.18,1.55,.12,a);
      }
      box('roof',x,9.65,z,8.9,.42,8.9);
      box('roof',x,9.65,z,8.5,.42,8.5,Math.PI/4);
      box('stone',x,10.65,z,8.2,1.55,8.2);
      box('stone',x,10.65,z,7.9,1.55,7.9,Math.PI/4);
      for(let i=0;i<8;i++){const a=i*Math.PI/4;box('stone',x+Math.sin(a)*3.9,11.95,z+Math.cos(a)*3.9,1.45,1.15,1.1,a);box('roof',x+Math.sin(a)*3.9,12.56,z+Math.cos(a)*3.9,1.55,.12,1.2,a);}
      box('orange',x,8.1,z+4.12,1.5,3.4,.14);obstacles.push({x,z,w:10,d:10,h:12.6});
    }
    for(let i=0;i<52;i++){
      const x=-85+rand()*170,z=-72+rand()*141;if(!available(x,z,4,4,0))continue;
      cylinder('trunk',x,2.4,z,.24,2.6);part('sphere','tree',x,4.4,z,1.6,2.5,1.6);box('sidewalk',x,1.18,z,3.6,.25,3.6);
    }
    for(const [x,z] of layout.buoys){cylinder('stone',x,.15,z,.65,1.7);box('warm',x,1.1,z,.2,.2,.2);}
  }
}

function buildRainScenery(api){
  const {box,part,cylinder,line,layout,obstacles,available,rand}=api;
  // This ordinary surface remains visible in the compatibility renderer; the
  // animated water shader sits well above it in WebGL so deep storm troughs never Z-clip.
  box('flood',0,-1.92,-5,800,.12,800);
  for(const r of layout.land){
    for(const side of [-1,1]){
      for(let x=r.x-r.w/2+3;x<r.x+r.w/2;x+=13)box('metal',x,.35,r.z+side*r.d/2,.65,1.6,.7);
      for(let z=r.z-r.d/2+4;z<r.z+r.d/2;z+=13)box('metal',r.x+side*r.w/2,.35,z,.7,1.6,.65);
    }
  }
  for(const [x,z,w,d] of [[-54,-53,14,14],[54,-66,12,14],[-13,46,12,12],[56,45,10,10]]){
    if(!available(x,z,w,d,1))continue;
    box('sidewalk',x,1.2,z,w,.3,d);box('building',x,4.05,z,w*.8,5.6,d*.57,0,'#91a49a');box('roof',x,7.02,z,w*.85,.45,d*.62);
    for(const dx of [-w*.23,w*.23]){cylinder('metal',x+dx,8.2,z-1,.52,2.2);cylinder('black',x+dx,9.34,z-1,.55,.16);box('window',x+dx,4.7,z-d*.29-.05,1.8,1.2,.1);}
    cylinder('teal',x+w*.34,3.2,z+d*.31,1.35,4.2);cylinder('white',x+w*.34,5.32,z+d*.31,1.4,.17);
    line([x-w*.4,2.3,z+d*.34],[x+w*.35,2.3,z+d*.34],.2,'orange');obstacles.push({x,z,w,d,h:9.45});
  }
  for(const r of layout.roads.filter(r=>!r.bridge))for(let t=-r.length/2+8;t<r.length/2-3;t+=21){
    const x=r.x+(r.axis==='x'?t:.8),z=r.z+(r.axis==='z'?t:.8);
    part('cylinder','puddle',x,r.y+.032,z,1.5,.009,.62,rand()*Math.PI);
  }
  box('metal',-10,1.9,5,7,1.1,.6);box('metal',19,1.85,8,5,1,.6);
  for(let i=0;i<32;i++){
    const x=-96+rand()*191,z=-79+rand()*151;if(!available(x,z,3,3,0))continue;
    cylinder('trunk',x,2.4,z,.2,2.7);part('sphere','tree',x,4.1,z,1.5,1.7,1.5);
  }
  for(const [x,z] of layout.buoys){cylinder('orange',x,.12,z,.55,1.7);cylinder('metal',x,1.4,z,.09,1.2);box('neon',x,2.05,z,.18,.17,.18);}
}

function buildWildfireScenery(api){
  const {box,part,cylinder,line,obstacles,available,rand}=api;
  box('valley',0,-4.15,-5,800,.12,800);
  for(let i=0;i<112;i++){
    const x=-96+rand()*191,z=-79+rand()*151;if(!available(x,z,4,4,0))continue;
    const h=4+rand()*3.5,lean=(rand()-.5)*.7;
    line([x,1.05,z],[x+lean,1.05+h,z],.23,'trunk');
    for(const side of [-1,1])line([x+lean*.6,1.05+h*.6,z],[x+side*1.1,1.05+h*.83,z+side*.6],.12,'trunk');
    if(i%4===0)part('cone','tree',x+lean,2+h*.65,z,1.9,h*.7,1.9);
    else if(i%5===0){line([x-1.8,1.37,z+1.2],[x+1.8,1.37,z+2.1],.32,'black');part('cone','ember',x+.6,1.75,z+1.9,.4,1.2,.35);part('cone','emberCore',x+.6,1.56,z+1.9,.18,.7,.18);}
    else part('sphere','edge',x,1.25,z,1.15,.2,1.15);
  }
  for(const [x,z] of [[-52,-11],[89,25],[14,-74]]){
    if(!available(x,z,8,8,1))continue;
    for(const a of [-1,1])for(const b of [-1,1])box('trunk',x+a*2.6,5.7,z+b*2.6,.45,9.2,.45);
    box('metal',x,10.4,z,6.4,.55,6.4);box('teal',x,11.4,z,5.5,1.5,5.5);box('glass',x,11.6,z,5.6,.7,5.6);box('roof',x,12.25,z,6.3,.25,6.3);
    for(const a of [-1,1])line([x+a*2.6,1.1,z-2.6],[x-a*2.6,10,z-2.6],.13,'metal');
    obstacles.push({x,z,w:8,d:8,h:12.4});
  }
}

function buildGlacierScenery(api){
  const {box,part,cylinder,line,layout,obstacles,available,rand}=api;
  box('deepIce',0,-4.49,-5,800,.08,800);
  const lagoon=layout.frozenLagoon;box('frozen',lagoon.x,lagoon.y,lagoon.z,lagoon.w,.15,lagoon.d);
  for(let i=0;i<16;i++){
    const x=-36+rand()*70,z=-35+rand()*78,len=5+rand()*9,angle=rand()*Math.PI;
    box('deepIce',x,lagoon.y+.083,z,.14,.015,len,angle);
  }
  const rail=layout.rail;
  box('navy',rail.x,rail.y-.3,rail.z,rail.length,.6,rail.width);
  for(const side of [-1,1])box('metal',rail.x,rail.y+.12,rail.z+side*1.08,rail.length,.13,.13);
  for(let x=-90;x<92;x+=4)box('white',x,rail.y+.03,rail.z,.16,.1,3.5);
  for(let x=-88;x<=88;x+=16){box('metal',x,2.1,rail.z,1.5,13.2,1.5);box('teal',x,8.35,rail.z,1.6,.6,6.8);obstacles.push({x,z:rail.z,w:1.5,d:1.5,h:rail.y});}
  for(const x of rail.stations){
    box('navy',x,8.5,rail.z,14,.6,11.8);
    obstacles.push({x,z:rail.z,w:14,d:11.8,bottom:8.2,h:9.3});
    for(const side of [-1,1]){
      obstacles.push({x,z:rail.z+side*4.2,w:13,d:3.3,bottom:9.3,h:12.25});
      box('sidewalk',x,9.15,rail.z+side*3.9,14,.3,2.2);box('white',x,12.05,rail.z+side*4.2,13,.3,3.3);box('neon',x,12.04,rail.z+side*5.9,12,.15,.08);
      for(const dx of [-4,4])box('metal',x+dx,10.5,rail.z+side*5.5,.2,2.8,.2);
    }
  }
  obstacles.push({x:rail.x,z:rail.z,w:rail.length,d:rail.width,bottom:rail.y-.6,h:rail.y+.19});
  for(let i=0;i<55;i++){
    const x=-96+rand()*191,z=-79+rand()*151;
    const clearOfBlocks=!layout.blocks.some(b=>Math.abs(x-b.x)<b.w*.5+3.0&&Math.abs(z-b.z)<b.d*.5+3.0);
    const clearOfRoads=!layout.roads.some(r=>{
      const halfW=(r.axis==='x'?r.length/2:(r.width??5.3)/2)+3.2;
      const halfD=(r.axis==='z'?r.length/2:(r.width??5.3)/2)+3.2;
      return Math.abs(x-r.x)<halfW&&Math.abs(z-r.z)<halfD;
    });
    if(!clearOfBlocks||!clearOfRoads||!available(x,z,5.4,5.4,1.6))continue;
    const h=3.2+rand()*3.8,yaw=rand()*Math.PI;
    part('cylinder','deepIce',x,1.28,z,2.3,.46,1.8,yaw);
    part('cone','ice',x,1.05+h/2,z,2.1,h,1.55,yaw);
    part('cone','white',x,1.05+h*.76,z,.95,h*.38,.68,yaw+.45);
  }
  for(const [x,z] of [[-52,24],[51,23],[-91,-14]]){
    if(!available(x,z,10,10,1))continue;
    box('navy',x,2.3,z,10,2.5,9);part('sphere','white',x,4.8,z,4.4,3.2,4.4);box('glass',x,3.6,z-4.55,7.5,.85,.15);box('orange',x+4.4,2.5,z+2.2,1.2,2.3,3);
    cylinder('metal',x-4,5.8,z+3,.12,9.4);box('neon',x-4,10.6,z+3,1.7,.18,.18);obstacles.push({x,z,w:10,d:10,h:10.8});
  }
}

function buildVolcanoScenery(api){
  const {box,part,cylinder,line,obstacles,available,rand}=api;
  // Lava uses ordinary, unlit mesh materials so its warm surface is identical
  // in WebGL and the compatibility renderer. Ground slabs occlude it naturally.
  box('lava',0,-3.3,-5,800,.15,800);
  part('crater','basalt',0,5.2,-8,30,8.3,30);
  cylinder('lava',0,1.18,-8,21.3,.14);cylinder('lavaCore',0,1.265,-8,14,.025);
  for(let i=0;i<18;i++){
    const a=i*Math.PI*2/18,x=Math.sin(a)*22,z=-8+Math.cos(a)*22;
    box('edge',x,9.4,z,6.5,1.1,2.5,a);box('strata',x,9.97,z,4.1,.14,1.9,a);
    if(i%3===0)line([Math.sin(a)*17,1.31,-8+Math.cos(a)*17],[Math.sin(a)*19,1.31,-8+Math.cos(a)*19],.22,'lavaCrust');
  }
  obstacles.push({x:0,z:-8,w:61,d:61,h:10.1});
  // Pipes and heat exchangers define a geothermal works around the caldera.
  for(const [x,z] of [[-52,-31],[55,-13],[50,58]]){
    if(!available(x,z,11,10,1))continue;
    box('sidewalk',x,1.2,z,11,.3,10);
    for(const dx of [-3.2,0,3.2]){cylinder('metal',x+dx,4,z,1.25,5.9);cylinder('orange',x+dx,6.98,z,1.3,.17);box('glass',x+dx,3.9,z-1.28,.8,2.4,.08);}
    line([x-4.5,2,z+3],[x+4.5,2,z+3],.3,'teal');obstacles.push({x,z,w:11,d:10,h:7.2});
  }
  for(let i=0;i<48;i++){
    const x=-96+rand()*191,z=-79+rand()*151;if(!available(x,z,4,4,0))continue;
    const h=2.1+rand()*3.4;part('cylinder','edge',x,1.05+h/2,z,1.6,h,1.7,rand()*Math.PI);part('cylinder','strata',x,1.05+h,z,1.55,.16,1.65);
  }
}
