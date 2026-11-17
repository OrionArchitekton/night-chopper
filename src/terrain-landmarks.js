// North-facing approaches end at the world boundary, but the chase camera can
// see well beyond it. Build the large silhouettes on the far bank of that
// boundary. Every primitive joins an existing mission-owned solid batch.
import { buildBurnScar, buildIcefall } from './terrain-landforms.js';

const tau = Math.PI * 2;

// Concentric horizontal sections with independently coloured faces and a real
// open throat. The caller can turn inward and continue down the inside wall.
function shell(art, x, z, sections, faces, sides = 16) {
  function ringPoint(radius, height, angle) {
    return [x + radius * Math.cos(angle), height, z + radius * Math.sin(angle)];
  }
  for (let j = 1; j < sections.length; j++) {
    const [lo, r0] = sections[j - 1], [hi, r1] = sections[j];
    for (let i = 0; i < sides; i++) {
      const a = tau * i / sides, b = tau * (i + 1) / sides;
      const colors = faces[j - 1];
      art.quad(colors[i % colors.length], ringPoint(r0, lo, a), ringPoint(r1, hi, a),
        ringPoint(r1, hi, b), ringPoint(r0, lo, b));
    }
  }
}

// A masonry flume across the copper ravine. Each arch has an open intrados,
// a separate stone ring on both elevations, and a continuous channel overhead.
function buildAqueduct(art) {
  const left = -79, bays = 5, pitch = 10, radius = 3.92, spring = 9.5, crown = 16.8;
  const z = -98.4, depth = 4.4, top = 18.15;
  const front = z + depth / 2, rear = z - depth / 2;
  const sandstone = ['#bc9673', '#ae8768', '#c8a47e', '#b99679', '#b99776'];
  for (let i = 0; i <= bays; i++) {
    const x = left + i * pitch;
    art.box('#99775d', x, (spring-3)/2, z, pitch-radius*2, spring+3, depth);
    art.box('#be9b75', x, spring-.38, z, 2.9, .52, depth+.38);
    for (const sign of [-1, 1]) {
      const face = z + sign * (depth/2 + .03);
      art.quad('#ac8565', [x-1.38,-3,face+sign*1.2], [x+1.38,-3,face+sign*1.2],
        [x+.96,spring-1.2,face+.12*sign], [x-.96,spring-1.2,face+.12*sign]);
    }
  }
  for (let i = 0; i < bays; i++) {
    const x = left + (i+.5) * pitch, steps = 11;
    const arch = (angle, extra, d) =>
      [x + Math.cos(angle) * (radius+extra), spring + Math.sin(angle) * (5.0+extra), d];
    for (let s = 0; s < steps; s++) {
      const a = Math.PI*s/steps, b = Math.PI*(s+1)/steps;
      art.quad('#856b57',arch(a,0,front),arch(b,0,front),arch(b,0,rear),arch(a,0,rear));
      for (const [d, offset] of [[front,.065],[rear,-.065]]) {
        const l = arch(a,.82,d), r = arch(b,.82,d);
        art.quad('#a8896d',l,r,[r[0],crown,d],[l[0],crown,d]);
        art.quad(sandstone[(s+2*i)%sandstone.length],
          arch(a,0,d+offset),arch(b,0,d+offset),arch(b,.82,d+offset),arch(a,.82,d+offset));
      }
    }
    for (const sign of [-1,1]) {
      const d = z+sign*depth/2;
      for (const side of [-1,1]) {
        const start=x+side*(radius+.82), end=x+side*(pitch/2);
        art.quad('#af8b6b',[start,spring,d],[end,spring,d],[end,crown,d],[start,crown,d]);
      }
    }
  }
  const middle=left+pitch*bays/2, length=pitch*bays+2;
  art.box('#d3b58c',middle,crown+.2,z,length,.48,depth+.3);
  for (const sign of [-1,1]) {
    art.box('#ad8f71',middle,(top+crown)/2,z+sign*(depth/2-.18),length,top-crown,.48);
    art.box('#e0c398',middle,top,z+sign*(depth/2-.18),length+.18,.22,.74);
  }
}

// The tilted bowl and its three stays face across the research railway.
function buildSurveyDish(art) {
  const x=-51, z=-105, point=(u,v,h)=>[x+u,h,z+v];
  art.box('#58636b',x,2.65,z,13,11.3,10.8);
  art.box('#b1bdc0',x,8.56,z,14.1,.63,11.6);
  art.box('#eceee7',x,8.97,z,13.8,.28,11.45);
  art.box('#9d563f',x,5.5,z+5.45,12.6,2.1,.2);
  art.box('#354f5b',x+2.0,6.55,z+5.59,6.3,1.55,.15);
  for (const u of [-3.8,3.8]) {
    art.beam('#7c8890',point(u,2.9,9),point(0,0,18.5),.78);
    art.beam('#465669',point(u,-2.6,9),point(0,0,18.5),1.04);
  }
  const tilt=.58, az=-.39;
  const axis=[Math.sin(az)*Math.cos(tilt),Math.sin(tilt),Math.cos(az)*Math.cos(tilt)];
  const right=[Math.cos(az),0,-Math.sin(az)];
  const up=[-Math.sin(az)*Math.sin(tilt), Math.cos(tilt), -Math.cos(az)*Math.sin(tilt)];
  const p = (radius,angle,depth) => [0,1,2].map(k =>
    [x,18.8,z][k] + radius*(Math.cos(angle)*right[k]+Math.sin(angle)*up[k])+depth*axis[k]);
  const rim=8.9, sectors=16;
  for (let s=0;s<sectors;s++) {
    const a=tau*s/sectors, b=tau*(s+1)/sectors;
    art.tri('#b4c1c6',p(0,0,0),p(rim*.5,a,.87),p(rim*.5,b,.87));
    art.quad(s%4===0?'#cad3d1':'#dce0db',p(rim*.5,a,.87),p(rim,a,3.48),
      p(rim,b,3.48),p(rim*.5,b,.87));
    art.beam('#586b78',p(rim,a,3.4),p(rim,b,3.4),.27);
    art.beam('#8799a3',p(rim*.15,a,-.85),p(rim,a,3.29),.25,'solid','high');
  }
  for (const angle of [.58,2.65,4.7]) art.beam('#647079',p(rim,angle,3.45),p(0,0,7.2),.24);
  art.beam('#be744f',p(0,0,6.74),p(0,0,7.75),.74);
}

// The wet works share a pump gallery. Circular surge vessels carry a pale
// waterline and dark water staining below their overhanging access decks.
function buildSurgeTanks(art) {
  const z=-99.7;
  art.box('#465253',-28,4,z,28,14,8.3);
  art.box('#99aaa0',-28,11.1,z,28.7,.54,8.7);
  for (const x of [-35.5,-20]) {
    const rings=[
      [10.8,4.45],[11.8,4.45],[12,3.85],[12.6,3.8],[19,3.8],
      [20.6,3.8],[22.1,3.8],[22.4,4.2],[23,4.2],[23.16,3.93],[23.36,.52]
    ];
    shell(art,x,z,rings,[['#576868'],['#98aaa0'],['#677e76'],['#63746b','#6d8076','#596f68'],
      ['#b4c1af'],['#608280','#728984','#68908a'],['#b4baab'],['#526860'],
      ['#b9c6b5'],['#a6b3a8','#b1bcae']]);
    art.box('#697e76',x,23.56,z,1.02,.49,1.02);
    for (const u of [-.72,.72]) art.beam('#c59b63',[x+u,11.3,z+3.91],[x+u,22.35,z+3.91],.12,'solid','high');
    for (let i=0;i<12;i++) art.beam('#b9a47d',[x-.72,11.8+i*.87,z+3.95],
      [x+.72,11.8+i*.87,z+3.95],.11,'solid','high');
  }
  // Elevated transfer pipe and the roofed, recessed access doors below it.
  art.beam('#8d7562',[-42,16.6,z],[-14,16.6,z],1.05);
  for (let i=0;i<5;i++) {
    const x=-39+i*5.1;
    art.box('#1f353b',x,5.6,z+4.2,3.9,5.65,.11);
    art.box('#afb7a3',x,7.6,z+4.28,3.55,.64,.13);
    art.box('#79948d',x,4.8,z+4.33,3.4,2.4,.13);
  }
  art.box('#a8aa98',-28,8.68,z+4.7,26.8,.38,1.26);
}

function buildCoolingWorks(art) {
  for (const [x,z,scale] of [[-47,-104,1],[-27,-102,.77]]) {
    const rings=[[6.6,8],[8,7.75],[13.8,5.95],[18.6,5.17],[23,5.0],
      [27.2,5.35],[30.7,6.03],[31.05,6.38],[31.65,6.38],[31.65,5.91],[29.1,5.45],[26.8,5.15]];
    const concrete=['#aa9d90','#b5a898','#ad9f90','#b9ab98','#a6988d'];
    const stain=['#ac9f91','#b7a99a','#a7988d','#b5a897','#a09388'];
    const throat=['#504d51','#595456'];
    shell(art,x,z,rings.map(([height,r])=>[height*scale,r*scale]),[
      ['#8c8179'],concrete,stain,concrete,stain,concrete,['#a99a87'],
      ['#d1bc9e'],['#dec5a6'],throat,['#3e4046']],20);
    for (let j=0;j<14;j++) {
      const a=tau*j/14, b=tau*(j+.53)/14;
      const foot=[x+8.95*scale*Math.cos(a),-1,z+8.95*scale*Math.sin(a)];
      const upper=[x+7.83*scale*Math.cos(b),6.95*scale,z+7.83*scale*Math.sin(b)];
      art.beam('#988a7b',foot,upper,.64*scale);
    }
    art.box('#534f51',x,1.8*scale,z,8*scale,7.2*scale,8*scale);
  }
  // Return gallery follows the two towers with an ochre weathered fluid line.
  art.box('#68696a',-38,2.12,-111,35,6.4,3.7);
  art.box('#aaa08c',-38,5.46,-111,35.4,.42,4.15);
  art.beam('#af7754',[-55,6.25,-110.5],[-20.8,6.25,-110.5],.73);
}

const landmarks={
  canyon:buildAqueduct,
  snow:buildSurveyDish,
  rain:buildSurgeTanks,
  wildfire:buildBurnScar,
  glacier:buildIcefall,
  volcano:buildCoolingWorks
};

export function buildTerrainLandmarks(art, world, mission) {
  landmarks[mission.mapKind]?.(art, world, mission);
}
