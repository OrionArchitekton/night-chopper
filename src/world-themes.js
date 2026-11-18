import * as THREE from 'three';

const THEMES = {
  rain:{ground:'#637970',edge:'#395b61',road:'#243e4a',sidewalk:'#8b9c94',paint:'#c2d4bb',building:'#ffffff',roof:'#667f7e',utility:'#4b6571',glass:'#355c6f',window:'#b9e9dd',warm:'#ffd497',orange:'#c88d5c',teal:'#629a91',navy:'#435f72',white:'#d9e4da',metal:'#789491',black:'#253e4c',tree:'#477565',trunk:'#526858',neon:'#a5e5d3'},
  wildfire:{ground:'#6a6b56',edge:'#4a4941',road:'#50483f',sidewalk:'#9a8d72',paint:'#d9be8e',building:'#ffffff',roof:'#8d8f7b',utility:'#666e66',glass:'#496a70',window:'#b7d7c5',warm:'#f7d3a3',orange:'#c78755',teal:'#657d71',navy:'#5a6261',white:'#e5d9b5',metal:'#9a9c85',black:'#303c3e',tree:'#6e8261',trunk:'#3d4440',neon:'#b1e2c8'},
  glacier:{ground:'#e1edf1',edge:'#477f9a',road:'#547d92',sidewalk:'#b7d7e1',paint:'#f3fcff',building:'#ffffff',roof:'#e2eff0',utility:'#739da9',glass:'#3c7c99',window:'#aeeef1',warm:'#ffdda8',orange:'#d9956c',teal:'#8cced7',navy:'#5b86a4',white:'#f1faf9',metal:'#9ab7be',black:'#335771',tree:'#6a8c91',trunk:'#597681',neon:'#9cf0ed'},
  volcano:{ground:'#5c6670',edge:'#3d4654',road:'#303c49',sidewalk:'#879091',paint:'#dfc9a7',building:'#ffffff',roof:'#9a9d96',utility:'#626f7a',glass:'#426b7c',window:'#b6e2da',warm:'#ffd4a3',orange:'#d89668',teal:'#718d89',navy:'#5c6575',white:'#e4dfca',metal:'#a3aaa6',black:'#2e3948',tree:'#676a64',trunk:'#474c52',neon:'#c0e9d5'},
  canyon: {
    ground:'#bb7d55',edge:'#794c3c',road:'#5c4a43',sidewalk:'#c39168',paint:'#e7c196',building:'#ffffff',roof:'#c18c66',utility:'#775c50',glass:'#234653',window:'#9fd3d3',warm:'#f3c38b',orange:'#d49a5b',teal:'#577673',navy:'#69585a',white:'#f1d7a3',metal:'#a18c77',black:'#3e3737',tree:'#826f48',trunk:'#7b6545',neon:'#a9e7d0'
  },
  snow: {
    ground:'#cedde1',edge:'#80a8bb',road:'#4f6979',sidewalk:'#b4ccd5',paint:'#eff9ff',building:'#ffffff',roof:'#e2eef0',utility:'#6c8e9c',glass:'#2a687d',window:'#7bd4e7',warm:'#ffd4a0',orange:'#cf805c',teal:'#9bd4dc',navy:'#5d7e9e',white:'#f0f7f4',metal:'#839fa8',black:'#2c4a60',tree:'#397272',trunk:'#455f63',neon:'#67c9cc'
  },
  citadel: {
    ground:'#8e9e95',edge:'#607b79',road:'#59686a',sidewalk:'#a4b8ad',paint:'#efe0be',building:'#ffffff',roof:'#cbbfa4',utility:'#6c8b88',glass:'#3a787e',window:'#dbcf9b',warm:'#ffe2ab',orange:'#b97e5e',teal:'#59978d',navy:'#516e73',white:'#f1e5c7',metal:'#839f9c',black:'#2a484b',tree:'#4c8569',trunk:'#697552',neon:'#abe1ca'
  }
};
const COLORS = {
  rain:['#8a9f96','#9baea4','#78979a','#adbaaa','#7d9d9e'],
  wildfire:['#a9aa8b','#b9b19a','#939c89','#bbb79d','#a1a58b'],
  glacier:['#d8eaf0','#bdd7e2','#e2eef0','#a8cbda','#cde5e9'],
  volcano:['#a7aaa0','#a0acae','#bac0b2','#8c9ca9','#b2b5a7'],
  canyon:['#ba8c6a','#c6a17d','#a67a61','#b89979','#b2a086'],
  snow:['#ccdce0','#b1cbd3','#dbe4de','#9cb9c7','#d0dcd7'],
  citadel:['#c5b99b','#b5b69d','#d1c7ad','#a8b8a7','#bcba9e']
};
export const themeBuildingColors = kind => COLORS[kind];
export function configureWorldTheme(kind,materials){
  if(!THEMES[kind])return;
  for(const [key,color] of Object.entries(THEMES[kind])){const m=materials[key];if(!m)continue;m.color.set(color);if(m.emissive&&m.emissive.getHex()!==0)m.emissive.set(color);}
  const make=color=>new THREE.MeshStandardMaterial({color,roughness:.9,metalness:.03,flatShading:true});
  if(kind==='canyon'){materials.strata=make('#e3b183');materials.valley=make('#92674e');}
  if(kind==='snow')materials.ice=make('#a7d5de');
  if(kind==='citadel')materials.stone=make('#cfbea0');
  if(kind==='rain'){
    materials.flood=make('#355b68');materials.puddle=new THREE.MeshStandardMaterial({color:'#789e9e',metalness:.45,roughness:.16});
    materials.road.roughness=.22;materials.road.metalness=.35;
  }
  if(kind==='wildfire'){
    materials.strata=make('#a59a7a');materials.valley=make('#8a8171');materials.ember=new THREE.MeshBasicMaterial({color:'#ed9553'});materials.emberCore=new THREE.MeshBasicMaterial({color:'#ffd695'});
  }
  if(kind==='glacier'){
    materials.ice=make('#a8e0ef');materials.deepIce=make('#4b92b6');materials.frozen=new THREE.MeshStandardMaterial({color:'#7ec3d8',roughness:.32,metalness:.18});
  }
  if(kind==='volcano'){
    materials.strata=make('#8a665c');materials.basalt=make('#58616b');materials.basalt.side=THREE.DoubleSide;
    materials.lava=new THREE.MeshBasicMaterial({color:'#d85930'});materials.lavaCore=new THREE.MeshBasicMaterial({color:'#ffc66f'});materials.lavaCrust=make('#4c464b');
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
    for(let i=0;i<11;i++){
      const x=-235+i*46,z=-142-rand()*30,h=20+rand()*20,w=20+rand()*12,d=24+rand()*15;
      // These distant spurs sit behind the eroded face of the northern range.
      box('navy',x,h/2-6,z-135,w,h,d);box('edge',x,h-7,z-135,w*.72,3,d*.78);box('strata',x,h*.45,z-135,w+.1,.8,d+.1);
    }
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
    for(let i=0;i<12;i++){
      const x=-235+i*43,z=-145-rand()*25,h=29+rand()*25,w=16+rand()*12;
      part('cone','navy',x,h/2-3,z,w,h,w,.2);part('cone','white',x,h*.74-3,z,w*.52,h*.52,w*.52,.2);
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
      cylinder('stone',x,5.7,z,4.6,9.3);cylinder('roof',x,10.5,z,5,.4);cylinder('stone',x,11.2,z,4.1,1);
      for(let i=0;i<8;i++){const a=i*Math.PI/4;box('stone',x+Math.sin(a)*3.9,12.05,z+Math.cos(a)*3.9,1.3,1,1.3,a);}
      box('orange',x,8.1,z+4.65,1.6,3.6,.15);obstacles.push({x,z,w:10,d:10,h:12.6});
    }
    for(let i=0;i<52;i++){
      const x=-85+rand()*170,z=-72+rand()*141;if(!available(x,z,4,4,0))continue;
      cylinder('trunk',x,2.4,z,.24,2.6);part('sphere','tree',x,4.4,z,1.6,2.5,1.6);box('sidewalk',x,1.18,z,3.6,.25,3.6);
    }
    for(let i=0;i<16;i++){
      const x=-205+i*27,z=-145-rand()*25,h=10+rand()*20;
      box('navy',x,h/2-1,z,8+rand()*7,h,8+rand()*8);box('roof',x,h-.4,z,7,.9,7);if(i%3===0)part('cone','teal',x,h+3,z,3,6,3);
    }
    for(const [x,z] of layout.buoys){cylinder('stone',x,.15,z,.65,1.7);box('warm',x,1.1,z,.2,.2,.2);}
  }
}

function buildRainScenery(api){
  const {box,part,cylinder,line,layout,obstacles,available,rand}=api;
  // This ordinary surface remains visible in the compatibility renderer; the
  // animated water shader sits just above it in WebGL.
  box('flood',0,-.82,-5,800,.08,800);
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
  for(let i=0;i<13;i++){
    const x=-200+i*34,z=-143-rand()*20,h=10+rand()*19;
    box('navy',x,h/2-1,z,13,h,11);if(i%2===0){cylinder('metal',x+4,h+4,z,1,10);box('warm',x+4,h+9,z,.3,.3,.3);}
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
  for(let i=0;i<11;i++){
    const x=-218+i*43,z=-144-rand()*25,h=18+rand()*18;
    part('cone','navy',x,h/2-4,z,24+rand()*10,h,22+rand()*9,.2);
    for(let j=0;j<3;j++){const tx=x+(j-1)*6;cylinder('trunk',tx,h*.35,z-2,.5,7+rand()*3);}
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
    const x=-96+rand()*191,z=-79+rand()*151;if(!available(x,z,5,5,0))continue;
    const h=4+rand()*5;part('cone','ice',x,1.05+h/2,z,2.6,h,1.6,rand()*Math.PI);part('cone','white',x,1.05+h*.8,z,1.05,h*.4,.68);
  }
  for(const [x,z] of [[-52,24],[51,23],[-91,-14]]){
    if(!available(x,z,10,10,1))continue;
    box('navy',x,2.3,z,10,2.5,9);part('sphere','white',x,4.8,z,4.4,3.2,4.4);box('glass',x,3.6,z-4.55,7.5,.85,.15);box('orange',x+4.4,2.5,z+2.2,1.2,2.3,3);
    cylinder('metal',x-4,5.8,z+3,.12,9.4);box('neon',x-4,10.6,z+3,1.7,.18,.18);obstacles.push({x,z,w:10,d:10,h:10.8});
  }
  for(let i=0;i<13;i++){
    const x=-225+i*39,z=-145-rand()*25,h=34+rand()*24,w=18+rand()*12;
    part('cone','navy',x,h/2-5,z,w,h,w,.2);part('cone','ice',x,h*.72-5,z,w*.56,h*.56,w*.56,.2);part('cone','white',x,h*.88-5,z,w*.25,h*.25,w*.25,.2);
  }
  for(const [x,z] of [[-116,-35],[115,-7],[6,90]]){part('cone','ice',x,.8,z,7,10,6,.4);part('cone','white',x,3.4,z,3.7,4.8,3.2,.4);}
}

function buildVolcanoScenery(api){
  const {box,part,cylinder,line,obstacles,available,rand}=api;
  // Lava uses ordinary, unlit mesh materials so its warm surface is identical
  // in WebGL and the compatibility renderer. Ground slabs occlude it naturally.
  box('lava',0,-3.3,-5,800,.15,800);
  for(let i=0;i<26;i++){
    const x=-110+rand()*220,z=-93+rand()*184,len=7+rand()*14;
    box('lavaCore',x,-3.21,z,.25+rand()*.55,.025,len,rand()*Math.PI);
  }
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
  for(let i=0;i<10;i++){
    const x=-220+i*49,z=-150-rand()*24,h=24+rand()*24,w=21+rand()*11;
    part('crater','navy',x,h/2-4,z,w,h,w);cylinder('lava',x,h-4,z,w*.68,.18);cylinder('lavaCore',x,h-3.9,z,w*.44,.06);
  }
}
