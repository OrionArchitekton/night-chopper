// The west gate straddles the existing southwest radial. All playable masonry
// is stepped in rectangular courses so its collision and visible roofs agree.
const stone = {
  plinth: '#766e6b', field: '#b39b85', honey: '#d8b08a', ledge: '#e7ca9f',
  shade: '#776b68', recess: '#303641', bronze: '#486667', patina: '#68918d',
  roof: '#665859', cloth: '#ae563f', light: '#f7c889'
};
const weathering = ['#beaa91', '#c1ac93', '#a99784', '#cbb396', '#b9a791', '#af9e8c'];
const worldSolids = new WeakMap();

function register(world, solids) {
  let record = worldSolids.get(world);
  if (!record) {
    record = { solids: new Set(solids), uses: 0, restore: finishTown(world) };
    world.obstacles.push(...solids);
    worldSolids.set(world, record);
  }
  record.uses++;
  let released = false;
  return () => {
    if (released) return;
    released = true;
    if (--record.uses) return;
    for (let i = world.obstacles.length - 1; i >= 0; i--)
      if (record.solids.has(world.obstacles[i])) world.obstacles.splice(i, 1);
    record.restore();
    worldSolids.delete(world);
  };
}

// A carved opening projects only nine centimetres from the front skin.
// Splayed stone reveals, a dark intrados and offset pane give depth in both
// chase cameras. The opening does not puncture an aircraft-sized solid.
function lancet(art, x, sill, z, width, height, lit, tier = 'all', facing = 1) {
  const p = (u,y,offset) => [x+u, sill+y, z+offset*facing];
  const face = (color, corners, style='solid') =>
    art.quad(color,...corners.map(([u,y,v])=>p(u,y,v)),style,tier);
  const w=width/2, shoulder=height*.69, jamb=Math.min(.32,width*.18);
  face(stone.recess,[[-w,0,.055],[w,0,.055],[w,shoulder,.055],[-w,shoulder,.055]]);
  art.tri(stone.recess,p(-w,shoulder,.055),p(w,shoulder,.055),p(0,height,.055),'solid',tier);
  const inner=w-jamb;
  face(stone.honey,[[-w,0,.09],[-inner,jamb,.06],[-inner,shoulder-.08,.06],[-w,shoulder,.09]]);
  face(stone.shade,[[inner,jamb,.06],[w,0,.09],[w,shoulder,.09],[inner,shoulder-.08,.06]]);
  face(stone.ledge,[[-w,0,.09],[w,0,.09],[inner,jamb,.06],[-inner,jamb,.06]]);
  for(const side of [-1,1]){
    face(side===-1?stone.honey:stone.plinth,[[w*side,shoulder,.09],[0,height,.09],[0,height-jamb,.065],[inner*side,shoulder-.08,.065]]);
  }
  if(lit) face(stone.light,[[-inner*.60,height*.32,.066],[inner*.62,height*.32,.066],[inner*.62,height*.56,.066],[-inner*.60,height*.56,.066]],'glow');
}

// Ashlar faces in irregular, staggered courses. The exposed base between
// blocks supplies mortar. Use faces instead of separate boxes for every stone.
function ashlar(art,x,z,w,d,bottom,top) {
  const courses=Math.max(2,Math.round((top-bottom)/1.4));
  const course=(top-bottom)/courses;
  for(const side of [-1,1]) {
    for(let row=0;row<courses;row++){
      const y=bottom+row*course+.075;
      for(const axis of ['x','z']){
        const span=axis==='x'?w:d, bricks=Math.max(2,Math.round(span/2.1));
        const step=span/bricks, shift=(row%2)*step*.49;
        for(let col=-1;col<bricks;col++){
          const start=Math.max(-span/2,-span/2+col*step+shift)+.055;
          const end=Math.min(span/2,-span/2+(col+1)*step+shift)-.055;
          if(end-start<.16)continue;
          const tint=weathering[(row*7+(col+2)*3+(side+1)+Math.round(w))%weathering.length];
          const point=(u,v)=>axis==='x'?[x+u,v,z+side*(d/2+.016)]:[x+side*(w/2+.016),v,z+u];
          art.quad(tint,point(start,y),point(end,y),point(end,y+course-.14),point(start,y+course-.14),'solid','high');
        }
      }
    }
  }
}

function gatehouse(art, block) {
  const center=-32.8, z=23.4;
  const westX=center-15.6, eastX=center+14;
  const westZ=z+1.25; // Staggered abutment clears the infirmary steps and radial.
  for(const [x,west] of [[westX,true],[eastX,false]]){
    const towerZ=west?westZ:z;
    block('gate-foot',stone.plinth,x,towerZ,7.4,7,1.05,3);
    block('gate-pier',stone.field,x,towerZ,6.6,6.2,3,22);
    ashlar(art,x,towerZ,6.6,6.2,3,21.7);
    block('gate-cornice',stone.ledge,x,towerZ,7.2,6.8,21.6,22.4);
    block('gate-upper',stone.bronze,x,towerZ,6.4,6.0,22.4,25.4);
    block('gate-coping',stone.ledge,x,towerZ,7.1,6.8,25.4,25.9);
    block('gate-lantern',stone.roof,x,towerZ,4.7,4.6,25.9,west?29.7:27.2);
    const crown=west?29.7:27.2;
    block('gate-copper-roof',stone.patina,x,towerZ,5.3,5.1,crown,crown+.5);
    block('gate-cap',stone.bronze,x,towerZ,3.2,3.4,crown+.5,crown+1.25);
    if(west)block('gate-finial',stone.honey,x,towerZ,1.1,1.1,crown+1.25,crown+2.3);
    for(const sign of [-1,1]){
      for(const dx of [-1.45,1.45]) {
        lancet(art,x+dx,14.0,towerZ+sign*3.1,1.65,4.5,dx<0,'all',sign);
        lancet(art,x+dx,22.7,towerZ+sign*3.0,1.25,2.32,true,'all',sign);
      }
      lancet(art,x,3.18,towerZ+sign*3.1,3.45,5.55,false,'all',sign);
      if(west)lancet(art,x,26.2,towerZ+sign*2.3,2.3,3.05,true,'all',sign);
      // Pomegranate-red split banners are narrow against the gate's stone.
      for(const dx of [-2.4,2.4]){
        const bz=towerZ+sign*3.19;
        art.quad(stone.cloth,[x+dx-.37,12.5,bz],[x+dx+.37,12.5,bz],[x+dx+.37,9.6,bz],[x+dx-.37,10.24,bz]);
      }
    }
  }
  block('gate-bridge',stone.honey,center-.8,z,29.6,3,21,24.25);
  for(const side of [-1,1]){
    const face=z+side*1.5;
    for(let i=-4;i<=4;i++)lancet(art,-32.8+i*2.23,21.3,face,1.7,2.37,false,'all',side);
    art.box(stone.ledge,center-.8,24.04,face+side*.035,29.4,.34,.08);
  }
  for(const sign of [-1,1]){
    block('gate-corbel',stone.plinth,-32.8+sign*9.9,z,2.1,3,19.2,21);
    block('gate-corbel',stone.field,-32.8+sign*8.58,z,1.04,3,20.2,21);
  }
}

function rescueTerrace(art, block, site, final) {
  const {x,z,y}=site;
  // East-facing stairs keep both the convoy road and central radial open.
  // Top tread stops below the stock 13 m roof, beacon and railing.
  const stairZ=final?z:z-.6;
  const stairDepth=final?9.3:7.7;
  for(let i=0;i<4;i++){
    const top=1.05+(y-1.4)*(4-i)/5, cx=x+7.35+i*1.72;
    block('terrace-step',i%2?stone.honey:stone.field,cx,stairZ,1.72,stairDepth,1.05,top);
    art.box(stone.ledge,cx,top-.12,stairZ,1.73,.24,stairDepth+.01);
  }
  ashlar(art,x,z,13.01,13.04,1.12,y-.25);
  for(const sign of [-1,1]){
    const face=z+sign*6.51;
    art.quad(stone.field,[x-6.45,1.12,face],[x+6.45,1.12,face],[x+6.45,y-.23,face],[x-6.45,y-.23,face]);
    art.box(stone.ledge,x,y-.55,face+sign*.045,13.12,.52,.09);
    for(let i=-2;i<=2;i++)lancet(art,x+i*2.38,y*.32,face+sign*.05,1.9,y*.50,(i+(final?1:0))%2===0,'all',sign);
  }
}

function laneHouse(art,block,x,z,w,d,top,cloth,front=1) {
  const face=z+front*d/2;
  block('house-foundation',stone.plinth,x,z,w+.4,d+.4,1.05,1.8);
  block('house-wall',stone.field,x,z,w,d,1.8,top);
  ashlar(art,x,z,w,d,1.8,top);
  block('house-cornice',stone.ledge,x,z,w+.46,d+.46,top,top+.38);
  block('house-roof',stone.roof,x,z,w-.5,d-.45,top+.38,top+.73);
  const upperX=x+w*.17;
  block('roof-room',stone.honey,upperX,z-.3,w*.43,d*.56,top+.73,top+2.15);
  block('roof-room-cap',cloth,upperX,z-.3,w*.45,d*.60,top+2.15,top+2.48);
  if(cloth===stone.bronze){
    for(let level=0;level<3;level++){
      const roofW=w*(.43-level*.089), roofD=d*(.58-level*.085);
      block('copper-ridge',level%2?stone.patina:stone.bronze,upperX,z-.3,roofW,roofD,
        top+2.48+level*.48,top+2.96+level*.48);
    }
  }
  // High, shaded recesses and alternating open/boarded shutters form a
  // readable band beneath the roof. The lower shopfront has its own awning.
  for (const dx of [-.32,0,.32]) {
    lancet(art,x+w*dx,top*.59,face,w*.19,top*.30,dx!==0,'all',front);
    lancet(art,x+w*dx,1.8,face,w*.22,top*.34,dx===0,'all',front);
  }
  const aw=w*.72,az=face+front*.59;
  block('awning',cloth,x,az,aw,1.2,top*.52,top*.52+.16);
  for(let i=0;i<5;i++) {
    const xx=x-aw/2+i*aw/5;
    art.quad(i%2?cloth:'#cdae87',[xx,top*.52+.18,az-.59],[xx+aw/5,top*.52+.18,az-.59],
      [xx+aw/5,top*.52+.18,az+.59],[xx,top*.52+.18,az+.59],'solid','high');
  }
  art.box(stone.recess,upperX,top+1.49,z-.3+front*(d*.28+.024),w*.28,.54,.06);
}

// Paired guide stones run exactly along the two edges of the paved radial.
// These are surface inlays just above the stock y=1.2 street.
function paving(art,mission) {
  const dx=56,dz=-40,length=Math.hypot(dx,dz),ux=dx/length,uz=dz/length;
  const edge=(s,t,y)=>[-56+ux*s-uz*t,y,40+uz*s+ux*t];
  for(const side of [-1,1]){
    for(let s=1;s<length-3;s+=3.4){
      const fill=Math.floor(s/3.4)%4===1?'#a37453':'#c4a582';
      art.quad(fill,edge(s,side*2.68,1.247),edge(s+3.25,side*2.68,1.247),
        edge(s+3.25,side*2.37,1.247),edge(s,side*2.37,1.247));
    }
  }
  const [a,b]=mission.sites.find(s=>s.platform?.type==='convoy').platform.path;
  for(let x=a.x-1;x<=b.x;x+=5.1)for(const side of [-1,1]){
    art.box('#be9e78',x,1.249,a.z+side*2.86,4.85,.028,.32);
    art.box(stone.shade,x,1.247,a.z+side*3.0,.46,.025,.25,'solid','high');
  }
}

function keep(art) {
  // Work within the original high tower and lower rectangular keep envelope.
  // Deep red silk and patinated shutters remain well below the central mast.
  for(const front of [-1,1]){
    const z=-30+front*5.055;
    art.box(stone.roof,0,23.6,z,10,.95,.12);
    for(const x of [-3,0,3])lancet(art,x,15.6,z+front*.055,2.48,6.3,x===0,'all',front);
    for(const x of [-3.75,3.75])art.box(stone.cloth,x,12.9,z+front*.07,.88,3.8,.10);
  }
  const face=-20.34;
  for(const x of [-9.4,-4.8,0,4.8,9.4])lancet(art,x,3.0,face,3.5,5.85,Math.abs(x)<5);
  // Three wide stairs fill the unused front of the stock 36 x 27 bastion.
  for(let i=0;i<3;i++)
    art.box(i===0?stone.honey:stone.field,0,1.05+(2.8-i*.69)/2,-19.8+i*1.45,20.4+i*1.8,2.8-i*.69,1.46);
}

// The north curtain is outside the flight boundary. The town's lit lower
// arcades, copper roofs and asymmetric bell towers read against the dawn sky
// as one ridge instead of a row of isolated primitives.
function farCurtain(art) {
  const line=[[-123,-113,3],[-95,-107,7],[-72,-114,10],[-49,-108,7],
    [-25,-118,13],[1,-112,16],[26,-115,10],[51,-105,7],[78,-112,12],[107,-117,6],[133,-110,3]];
  const ridge=[];
  for(let i=0;i<line.length;i++){
    const [x,z,y]=line[i];
    ridge.push([[x,-2.9,z+6],[x,y*.48,z+4],[x+1,y,z],[x,y+1,z-7],[x,-3,z-15]]);
  }
  for(let i=0;i<ridge.length-1;i++)for(let j=0;j<4;j++){
    const a=ridge[i],b=ridge[i+1];
    art.quad(['#625e68','#887e7d','#b09986','#716e77'][j],a[j],a[j+1],b[j+1],b[j]);
  }
  for(let i=1;i<line.length-1;i++){
    const [x,z,y]=line[i],[nx,nz,ny]=line[i+1];
    const mid=(x+nx)/2,cz=(z+nz)/2,level=(y+ny)/2;
    art.box('#918581',mid,level+2,cz,nx-x+1,6.7,6.1);
    art.box('#c4a98c',mid,level+5.47,cz,nx-x+1.1,.55,6.5);
    for(let j=0;j<6;j++)art.box('#a79a87',x+j*(nx-x)/6,level+6.26,cz+2.9,1.9,1.13,.65);
    const h=(i===2?19:i===6?23:9)+(i%3)*1.1;
    art.box('#a69284',x,y+h/2-1,z,8.3,h,8.5);
    art.box('#d3b799',x,y+h-1,z,9,.85,9.1);
    const top=y+h-.58;
    for(const ax of [-1,1])for(const az of [-1,1])
      art.box('#8b7c76',x+ax*2.87,top+1.85,z+az*2.87,1.1,3.70,1.1);
    const r=4.8,lip=top+3.83,peak=lip+(i===2||i===6?10.1:5.35);
    const corners=[[-r,-r],[-r,r],[r,r],[r,-r]].map(([u,v])=>[x+u,lip,z+v]);
    for(let j=0;j<4;j++)art.tri(['#405e67','#879898','#658387','#526670'][j],corners[j],corners[(j+1)%4],[x,peak,z]);
  }
}

function finishTown(world) {
  const original=new Map();
  const remember=material=>{
    if(!original.has(material))original.set(material,{
      tint:material.color.clone(), hook:material.onBeforeCompile, key:material.customProgramCacheKey
    });
  };
  for (const [batch, tint] of [['box:ground','#bea58a'],['box:stone','#c4ac93'],['box:road','#6b6766'],['box:roof','#b6a28e']]) {
    const material=world.group.getObjectByName(batch)?.material;
    if(material){remember(material);material.color.set(tint);}
  }
  // Use the stock masonry across the entire island so the authored street and
  // existing ramparts share courses. World-owned materials die with the map.
  const finished=new Set();
  for(const batch of ['box:stone','cylinder:stone','box:building','box:ground','box:road']){
    const material=world.group.getObjectByName(batch)?.material;
    if(!material||finished.has(material))continue;
    finished.add(material);
    remember(material);
    const floor=batch==='box:ground'||batch==='box:road';
    material.customProgramCacheKey=()=>floor?'nc26-paving-v1':'nc26-ashlar-v1';
    material.onBeforeCompile=shader=>{
      const begin='#include <begin_vertex>',color='#include <color_fragment>';
      if(!shader.vertexShader.includes(begin)||!shader.fragmentShader.includes(color))return;
      shader.vertexShader='varying vec3 citadelPosition;\n'+shader.vertexShader.replace(begin,begin+`
        vec4 citadelLocal = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          citadelLocal = instanceMatrix * citadelLocal;
        #endif
        citadelPosition = (modelMatrix * citadelLocal).xyz;`);
      shader.fragmentShader='varying vec3 citadelPosition;\n'+shader.fragmentShader.replace(color,color+`
        vec3 cp = citadelPosition;
        vec2 uv = `+(floor?'cp.xz * vec2(.37,.63)':'vec2((cp.x + cp.z)*.48,cp.y*.86)')+`;
        uv.x += .5 * mod(floor(uv.y), 2.);
        vec2 nearest = .5 - abs(fract(uv) - .5);
        vec2 aa = max(fwidth(uv),vec2(.002));
        vec2 face = smoothstep(.012-aa*.33, .035+aa, nearest);
        float wear = sin(cp.x*.28 + cp.y*.58 + sin(cp.z*.37))*.043;
        float variation = fract(sin(dot(floor(uv),vec2(29.7,16.1))) * 4195.);
        float detail = 1.-smoothstep(.20,.78,max(aa.x,aa.y));
        diffuseColor.rgb *= (1. + wear) * mix(1., .77 + min(face.x,face.y)*(.17 + .12*variation),detail);
        // A warm rake on west-facing vertical surfaces and a cool return on
        // east-facing ones. The mission sun continues to shade the live actors.
        vec3 n = normalize(cross(dFdx(cp),dFdy(cp)));
        float rake = dot(n,normalize(vec3(-.88,.22,.43)));
        diffuseColor.rgb *= mix(vec3(.90,.94,1.02),vec3(1.075,1.015,.91),smoothstep(-.45,.75,rake));
      `);
    };
    material.needsUpdate=true;
  }
  return ()=>{
    for(const [material,{tint,hook,key}] of original){
      material.color.copy(tint);
      material.onBeforeCompile=hook;
      material.customProgramCacheKey=key;
      material.needsUpdate=true;
    }
  };
}

export function buildDawnCitadel(art, world, mission) {
  const solids=[];
  const block=(nc26,color,x,z,w,d,bottom,h)=>{
    art.box(color,x,(bottom+h)/2,z,w,h-bottom,d);
    solids.push({nc26,x,z,w,d,bottom,h});
  };
  gatehouse(art,block);
  rescueTerrace(art,block,world.rescueSites[0],false);
  rescueTerrace(art,block,world.rescueSites[7],true);
  // The merchants face the convoy from beyond its 25 m reserved strip.
  // A shorter row links the gate to the existing infirmary (#1).
  for(const [x,z,w,d,h,cloth,front] of [
    [-53,-17,7.5,6.3,7.1,stone.cloth,1],[-44,-33.6,8.2,5.9,8.35,stone.bronze,1],
    [-32,-28.5,7.2,6.3,6.65,stone.cloth,1],[39.5,-32.3,7.8,6.3,7.7,stone.bronze,1],
    [49.8,-17.5,8.8,6.2,8.45,stone.cloth,1],[-20.5,32,7,6.65,6.25,stone.cloth,-1],
    [-11.7,32.2,8.2,6.35,7.45,stone.bronze,-1],[-69.5,17.3,6.25,7,6.2,stone.bronze,1],
    [-69.7,26.2,6.6,7.5,7.05,stone.cloth,1]
  ])laneHouse(art,block,x,z,w,d,h,cloth,front);
  paving(art,mission);
  keep(art);
  farCurtain(art);
  return register(world,solids);
}
