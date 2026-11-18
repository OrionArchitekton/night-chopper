// Hand-built waterfront structures share the district's static vertex-color batches.
// The working piers and intake shelves stay below the aircraft's water clearance.
import { landmarkSurface } from './landmark-materials.js';
const steel = '#465765';
const amber = '#efc18a';
const dark = '#253642';

function carrier(art, base) {
  const { box, quad, beam, tri } = landmarkSurface(art,'painted-metal');
  const cx = base.x - 2;
  // Tapered forecastle, open hawse and overhanging flight deck ahead of the
  // square deck. The stock landing marks, aircraft and island remain in place.
  const bow = [[-16,0],[-13,-5],[-6,-10],[0,-12],[6,-10],[13,-5],[16,0]];
  for (let i = 1; i < bow.length; i++) {
    const [u,z] = bow[i-1], [v,w] = bow[i];
    const a = [cx+u,1.39,z], b = [cx+v,1.39,w];
    tri('#58616b',[cx,1.39,1],b,a,'steel');
    quad('#737b80',a,b,[cx+v*.86,.17,w+1],[cx+u*.86,.17,z+1]);
    quad('#38464e',[cx+u*.86,.17,z+1],[cx+v*.86,.17,w+1],
      [cx+v*.69,-1.65,w+2.4],[cx+u*.69,-1.65,z+2.4]);
  }
  const tx = cx+11;
  // Canted bridge glazing and its bridge wings wrap the existing island.
  box('#8d9390',tx,8.52,26,6.18,.50,11.6);
  box(dark,tx,9.64,26,6.12,1.70,10.54);
  for (const edge of [-1,1]) {
    for (let i=0; i<5; i++) {
      const z=21.13+i*2.05;
      quad(i===1 || i===4 ? '#c0b292':'#85a0ab',
        [tx+edge*3.09,9.00,z],[tx+edge*3.09,9.00,z+1.79],
        [tx+edge*3.21,10.36,z+1.79],[tx+edge*3.21,10.36,z],'glow');
    }
    box('#4c606f',tx+edge*3.15,8.72,24.8,.9,.22,5.4);
    beam('#848f95',[tx+edge*2.77,7.47,23],[tx+edge*3.59,8.6,23],.22,'steel');
  }
  box('#a2aaa8',tx,10.67,26,6.58,.35,11.15);
  for (const z of [17,35,47,59]) {
    // A sponson, folded knee brace and a sodium work lamp under the lip.
    const x = cx+16;
    box(steel,x+.49,.86,z,1.23,.28,7.0);
    for(const v of [-2.52,2.52]) {
      beam('#78868a',[x-.65,-.41,z+v],[x+1.03,.73,z+v],.39,'steel');
    }
    box('#d7b28c',x+1.09,.79,z,.12,.22,1.04,'glow');
    box('#394b52',x-.64,1.48,z,1.28,.07,5.7);
  }
  // Flush deck elevator alongside the tower, including recessed stops.
  box('#788183',tx,1.46,45.6,7.95,.065,11.4,'steel');
  box('#4d5862',tx,1.51,45.6,7.56,.045,11.0,'steel');
  for (const dx of [-3,3]) for(const dz of [-4.4,4.4]) {
    box('#c8b695',tx+dx,1.55,45.6+dz,.85,.025,.19);
  }
}

const quayOffset = -26.25;
const quayLamps = [-3.7, 6.5];

function wharf(art, site) {
  const { box, quad, beam } = landmarkSurface(art,'concrete');
  const { x, z } = site;
  // A low tidal quay at the west end of the original boathouse island.
  // Its material changes from salt-darkened footing to precast coping.
  const pier=x+quayOffset;
  for(let i=0;i<7;i++) {
    // The two missing coping blocks are the mouth of the launch slip.
    if (i === 3 || i === 4) continue;
    const a=z-5.5+i*2.58;
    box(i%3 ? '#717b7e':'#88908d',pier,.11,a,1.31,2.05,2.53);
    box('#a8a697',pier,1.21,a,1.47,.24,2.56);
    if(i%2===0) {
      box('#293541',pier-.73,.16,a,.24,1.91,.48,'timber');
      box('#866c5b',pier-.87,.58,a,.12,.20,.5,'steel');
    }
  }
  // The cradle rails lead out of the large boat bay and down through the
  // break in the coping. Their seaward end disappears below the waterline.
  const slip = z+3.53, toe = pier-5.35, crest = pier+.48, station = x-8.02;
  const width = 2.53;
  quad('#858a84',[station,1.37,slip-width],[station,1.37,slip+width],
    [crest,1.26,slip+width],[crest,1.26,slip-width]);
  quad('#5f7475',[crest,1.26,slip-width],[crest,1.26,slip+width],
    [toe,-1.02,slip+width],[toe,-1.02,slip-width]);
  for (const side of [-1,1]) {
    const v = slip + side * .92;
    beam('#525951',[station,1.45,v],[crest,1.34,v],.16,'steel');
    beam('#737b74',[crest,1.34,v],[toe,-.94,v],.16,'steel');
  }
  for (const offset of quayLamps) {
    const v = z+offset;
    beam(steel,[pier+.52,1.25,v],[pier+.52,3.45,v],.16,'steel');
    box('#8a918c',pier+.52,3.46,v,1.04,.25,1.16,'painted-metal');
    box(amber,pier+.52,3.33,v,.77,.12,.88,'glow');
  }
  // The island lighthouse's existing 4.5 m footprint carries a glassed
  // harbor office. Its lantern and original height are visible above it.
  const lx=29,lz=56;
  box('#667580',lx,4.48,lz,4.36,6.51,4.36);
  box('#ac9c82',lx,7.82,lz,4.49,.32,4.48);
  for(const e of [-1,1]) {
    for(const u of [-1.05,1.03]) {
      box('#cda578',lx+e*2.19,6.64,lz+u,.07,1.65,1.70,'glow');
      box('#baa280',lx+u,6.64,lz+e*2.19,1.70,1.65,.07,'glow');
    }
  }
  // A cantilevered landing with a short ramp at the foot of the lighthouse.
  quad('#747c7c',[lx-2.2,1.9,lz-1.7],[lx-2.2,1.9,lz+1.7],
    [lx-4.5,1.15,lz+1.7],[lx-4.5,1.15,lz-1.7]);
}

// Painted bay designations use short stencil bars. A face projects them onto
// the wall in metres; there are no extra textures or HUD labels.
function wallMark(art, digits, point, height) {
  const bars = [[.08,.86,.61,1],[.53,.50,.67,.90],[.53,.08,.67,.50],
    [.08,0,.61,.14],[0,.08,.14,.50],[0,.50,.14,.90],[.08,.43,.61,.57]];
  const strokes = {'0':[0,1,2,3,4,5],'5':[0,5,6,2,3],'P':[0,1,6,4,5],'2':[0,1,6,4,3]};
  [...digits].forEach((digit,i) => {
    for(const bar of strokes[digit]){
      const [l,b,r,t]=bars[bar], offset=i*.83;
      const at=(u,y)=>point((u+offset)*height,y*height);
      art.quad('#d1c3a5',at(l,b),at(r,b),at(r,t),at(l,t));
    }
  });
}

function eastShore(art) {
  const {quad,tri}=art;
  const {box}=landmarkSurface(art,'concrete');
  // In the stock rescue-05 approach the camera faces east. Two staggered
  // headlands run across that sightline beyond the +X flight boundary.
  function coast(start,end,front,depth,heights,far) {
    let prev;
    for(let i=0;i<heights.length;i++) {
      const z=start+(end-start)*i/(heights.length-1);
      const x=front+Math.sin(i*1.77)*2.4, h=heights[i];
      const row=[[x-3.5,-1.3,z],[x,.84,z],[x+2.5,h*.24,z-.5],
        [x+depth*.55,h*.65,z+.7],[x+depth,h,z],[x+depth*1.75,1.1,z+1.5]];
      if(prev) for(let j=0;j<row.length-1;j++) {
        const color=far?['#435568','#485d70','#4c6073','#536477','#485d70']:
          ['#384a54','#52636a','#5a6970','#646e73','#525e66'];
        tri(color[j],prev[j],row[j],prev[j+1]);
        tri(color[j===0?0:Math.max(1,j-(i%2))],row[j],row[j+1],prev[j+1]);
      }
      prev=row;
    }
  }
  coast(-97,117,148,17,[4,13,17,28,21,24,32,35,25,21,30,22,27,14,18,9,4],true);
  coast(-42,103,119,13,[2,7,10,16,11,8,12,10,7,8,13,17,13,11,6,3],false);
  // The freight buildings on the opposite shore frame the working harbor.
  for(const [z,length,height] of [[-12,14,6],[5,13,8],[23,17,12.7],[48,14,5],[71,10,4.3]]) {
    const x=115.9;
    box('#626969',x,1.20,z,9.9,3.4,length+3.8);
    box('#46525c',x+1,height/2+2.58,z,7.9,height,length,'painted-metal');
    box('#849096',x+1,height+2.62,z,8.35,.43,length+.62,'painted-metal');
    if(z===23) {
      box('#586773',x+1,height+4.02,z,6.89,2.74,length-2);
      box('#8c9697',x+.77,height+5.47,z,7.71,.35,length-1.25);
    }
    const y=z===23?height+4.15:height+1.14;
    const face=x+(z===23?-2.48:-3.0);
    for(let v=-length/2+1.6;v<length/2-.5;v+=2.59) {
      box(v<0? '#c6aa82':'#d6b588',face,y,z+v,.15,1.07,1.96,'glow');
    }
    // Deep freight doors and a sheltered hoist project from the west wall
    // facing the rescue. Offset bays keep the large station asymmetric.
    const wall=x-3.04;
    for(const v of [-length*.31,length*.28]){
      const bayLength=z===23?4.6:3.8, top=z===23?7.88:6.22;
      box('#2d3945',wall, (top+2.75)/2,z+v,.34,top-2.75,bayLength);
      box('#98765c',wall-.22,top-.36,z+v,.13,.59,bayLength-.34);
      box('#bca584',wall-.46,top+.24,z+v,.94,.26,bayLength+.58);
      for(let row=0;row<3;row++)
        box('#566368',wall-.21,3.32+row*.74,z+v,.16,.20,bayLength-.52);
      box('#d7af79',wall-.38,top-.19,z+v,.14,.19,bayLength*.53,'glow');
      box('#8b8175',x-4.98,2.5,z+v,.24,.5,1.82);
      box('#dcc293',x-5.12,2.59,z+v,.14,.19,1.61,'glow');
    }
    if(z===23){
      for(const v of [-length*.49,0,length*.49]) {
        art.beam('#83908e',[wall-.04,2.68,z+v],[wall-.87,11.92,z+v],.39,'steel');
        box('#a6a391',wall-.84,12.18,z+v,.98,.38,.84);
      }
      box('#9a795c',wall-.18,12.08,z, .18,1.01,length-.9);
    } else if(z===48 || z===5) {
      const eave=height+2.87, peak=eave+1.64;
      const roof=(dx,h,v)=>[x+1+dx,h,z+v];
      for(const v of [-length/2,length/2]){
        tri('#8f8070',roof(-4.14,eave,v),roof(4.14,eave,v),roof(.73,peak,v));
      }
      for(const dx of [-4.14,4.14]){
        quad(dx<0?'#788386':'#606c76',roof(dx,eave,-length/2),roof(dx,eave,length/2),
          roof(.73,peak,length/2),roof(.73,peak,-length/2),'painted-metal');
      }
    }
  }
}

export function buildCarrierWaterfront(art, world, mission) {
  carrier(art,mission.base);
  wharf(art,mission.sites[4]);
  eastShore(art);
  const water=world.group.getObjectByName('Animated open water')?.material;
  if (!water) return;
  // Each existing quay lamp breaks into a short, widening reflection to
  // seaward. Both highlights follow the same animated normal as the carrier.
  const site = mission.sites[4];
  const quayX = (site.x+quayOffset+.52).toFixed(2);
  const [northLamp, southLamp] = quayLamps.map(dz=>(site.z+dz).toFixed(2));
  water.fragmentShader=water.fragmentShader.replace('gl_FragColor=vec4(col,1.);',`
    vec2 shipOffset=vWorldPos.xz-vec2(-61.9,34.0);
    float shipPool=exp(-dot(shipOffset,shipOffset*vec2(.006,.00065)));
    float ripple=smoothstep(.06,.31,abs(n.x*.9+n.z*.33));
    col+=vec3(.38,.20,.085)*ripple*(.59*shipPool);
    float offshore=${quayX}-vWorldPos.x;
    float shoreFade=1.-smoothstep(2.,15.,offshore);
    float width=1.25+.18*max(0.,offshore);
    float across=min(abs(vWorldPos.z-${northLamp}),abs(vWorldPos.z-${southLamp}));
    float lampPool=(1.-smoothstep(.15,width,across))*shoreFade*step(0.,offshore);
    col+=vec3(.48,.27,.105)*lampPool*ripple;
    gl_FragColor=vec4(col,1.);
  `);
}

// An eight-sided swept pipe with real flanged joints; each station is a ring
// perpendicular to its tangent in the XY plane. No new materials or objects.
function discharge(art,x,z) {
  const profile=[[0,.06,.94],[0,1.75,.94],[0,2.08,1.08],[0,2.37,1.08],
    [0,2.40,.94],[-.17,3.30,.94],[-.67,4.02,.94],[-1.40,4.52,.94],
    [-2.31,4.68,.94],[-3.88,4.68,.94],[-3.91,4.68,1.08],[-4.2,4.68,1.08],
    [-4.24,4.68,.94],[-6.8,4.68,.94]];
  const ring=profile.map(([u,y,r],i)=>{
    const a=profile[Math.max(0,i-1)],b=profile[Math.min(i+1,profile.length-1)];
    const tx=b[0]-a[0],ty=b[1]-a[1],length=Math.hypot(tx,ty);
    return Array.from({length:10},(_,j)=>{
      const angle=j*Math.PI/5;
      return [x+u+ty/length*Math.cos(angle)*r,y-tx/length*Math.cos(angle)*r,z+Math.sin(angle)*r];
    });
  });
  for(let i=1;i<ring.length;i++) for(let j=0;j<10;j++) {
    const next=(j+1)%10,flange=profile[i][2]>1 || profile[i-1][2]>1;
    const color=flange?'#a08866':j===7||j===8?'#547378':'#748b88';
    art.quad(color,ring[i-1][j],ring[i-1][next],ring[i][next],ring[i][j],flange?'steel':'painted-metal');
  }
}

export function buildBasinIntakes(art) {
  const {box,beam,quad}=landmarkSurface(art,'concrete');
  // Northbound on the live boat's x=-31 leg, pumpworks stay on the west
  // floodwall. Branches turn into the existing round clarifier on dry land.
  for (const z of [-19.9,-14.35]) {
    discharge(art,-43.18,z);
    box('#526967',-44.75,1.36,z,4.05,.41,3.8);
  }
  // Retaining wall with drowned intake mouths, wet streaks and gauge ladder.
  for (let i=0;i<5;i++) {
    const z=-26.5+i*5;
    box('#7d8982',-42.01,.31,z,.65,2.43,4.96);
    box('#b6b7a2',-42.02,1.58,z,.98,.22,4.97);
    box(dark,-41.66,.31,z,.10,1.52,3.95,'painted-metal');
    for (let j=-1.5;j<=1.5;j+=.75)
      box('#75817b',-41.55,.30,z+j,.18,1.54,.14,'steel');
    if(i%2===0) {
      box('#736c58',-42.2,2.24,z,.24,1.28,.23,'steel');
      box('#d5a154',-42.2,2.91,z+1.25,.17,.14,2.73,'painted-metal');
    }
  }
  // Large dry engine hall in the standing pump block (-54,-53), with the
  // east-side gallery facing the boat. Its roof fits the original obstacle.
  box('#536b6d',-53.6,5.77,-53,12.25,6.55,12.85);
  box('#bebaa2',-53.5,9.16,-53,12.57,.40,13.22);
  for(const z of [-57.66,-54.52,-51.38,-48.24]) {
    box('#31484e',-47.41,6.88,z,.18,2.93,2.76);
    box('#bea783',-47.30,7.15,z,.11,1.41,2.43,'glow');
    box('#526462',-47.22,7.15,z,.08,1.43,.15,'painted-metal');
  }
  // The south parapet has a blind service door and high clerestory; a dark
  // weather skirt and two sloped ribs separate it from the slab underneath.
  box('#8a9285',-53.6,4.87,-46.48,12.0,4.60,.21);
  box('#477070',-53.6,5.07,-46.36,11.97,.56,.1,'painted-metal');
  for(const x of [-58.7,-49.1]) {
    beam('#8e998d',[x,2.0,-46.33],[x,7.36,-46.69],.43);
    box(amber,x,7.31,-46.25,.83,.26,.19,'glow');
  }
  box('#314b4f',-53.1,5.36,-46.28,5.72,2.54,.18,'painted-metal');
  wallMark(art,'P2',(u,y)=>[-55.48+u,4.4+y,-46.16],2.05);
  for(const x of [-57.52,-49.56]){
    box('#334a50',x,6.35,-46.27,1.45,1.76,.17,'painted-metal');
    for(const dy of [-.5,0,.5])box('#667d7a',x,6.35+dy,-46.12,1.31,.18,.11,'steel');
  }
  // Across the channel the matching control gallery fits under the existing
  // rescue-06 roof. The real boat and passenger stay alone in the open water.
  const face=-1.64;
  box('#576c6c',face,4.52,-4,.29,6.28,13.08);
  box('#9a9e8d',face-.17,5.75,-4,.21,1.49,13.16);
  for(const z of [-8.7,-5.57,-2.44,.69]) {
    box('#344a4d',face-.32,5.51,z,.16,2.57,2.64);
    box('#c3ac82',face-.42,5.86,z,.08,1.26,2.34,'glow');
    box('#577273',face-.46,5.89,z,.08,1.31,.16,'painted-metal');
    box('#7b8377',face-.37,3.1,z,.15,1.20,2.28);
    for(let j=-1;j<=1;j++)
      box('#435858',face-.47,3.1+j*.25,z,.09,.11,2.21,'steel','high');
  }
  // Static work light under the gallery brow and wet coping are one metre
  // apart in height, so the two lines stay distinct when viewed from above.
  box('#d4c4a2',face-.27,7.33,-4,.55,.33,13.23);
  quad('#78948f',[face-.42,1.21,-10.57],[face-1.8,1.21,-10.2],
    [face-1.8,1.21,2.20],[face-.42,1.21,2.57],'concrete');
}

export function fitFloodBoat(k, { orange,cream,metal,black }) {
  // A workboat has orange sponsons, a dark aft working deck and fenders.
  // All fittings hug the original hull, outside the passenger and winch mark.
  for(const side of [-1,1]) {
    k.box(orange,[side*2.84,.20,1.14],[.52,.32,8.20]);
    k.box(cream,[side*3.12,-.52,1.45],[.06,.19,7.7]);
    for(const z of [-2.04,1.54,4.92]) {
      k.cyl(black,[side*3.09,-.25,z],[.095,.75,.21],[.11,0,0]);
      k.box(metal,[side*2.94,.38,z],[.20,.13,.37]);
    }
    k.box(black,[side*2.30,.075,1.64],[.53,.046,6.63]);
  }
  k.box(orange,[0,2.21,-3.66],[4.07,.12,3.14]);
}
