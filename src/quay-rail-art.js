// Built into the two missions' existing material batches. The far berth is
// beyond the east flight boundary; the rail crossing has no overhead steel.
import { landmarkSurface } from './landmark-materials.js';
const iron = '#36444b';
const steel = '#526974';
const zinc = '#99a6a1';
const ivory = '#d5c5a4';
const ochre = '#bd8651';
const amberGlass = '#deb47a';

function freightShed(art) {
  const {box,quad,beam}=landmarkSurface(art,'painted-metal');
  // The low 10 × 13 m stock warehouse under the second approach gate.
  // Keep its textured walls, set a long overhang above the loading doors and
  // use recessed transom windows to let the double ridgeline read head-on.
  for (const x of [9.35, 14.65]) {
    const left = x - 2.68, right = x + 2.68;
    const front = 1.15, back = -13.1;
    quad('#758485', [left, 4.98, back], [x+.65, 6.48, back],
      [x+.65, 6.48, front], [left, 4.98, front]);
    quad('#465b60', [x+.65, 6.48, front], [right, 5.22, front],
      [right, 5.22, back], [x+.65, 6.48, back]);
    for (const end of [front, back]) {
      quad('#946b50', [left,4.52,end], [left,4.98,end], [x+.65,6.48,end], [x+.65,4.52,end]);
      quad('#755b4c', [x+.65,4.52,end], [x+.65,6.48,end], [right,5.22,end], [right,4.52,end]);
      box(iron, x, 4.61, end, 5.49, .23, .30);
    }
    for (const z of [-11.5,-8.5,-5.5,-2.5,.2]) {
      beam(zinc,[left,5.02,z],[x+.65,6.52,z],.095,'steel','high');
      beam(zinc,[x+.65,6.52,z],[right,5.26,z],.095,'steel','high');
    }
  }
  const z=1.43;
  box('#807f73',12,1.35,2.60,11.9,.58,3.05,'concrete');
  box('#374a4b',12,1.49,4.12,11.94,.27,.12);
  for (const x of [9.42,14.52]) {
    box(iron,x,2.87,z,4.32,2.54,.25);
    box('#a78f6e',x,3.82,z+.17,3.90,.51,.11);
    box('#d0a072',x,3.43,z+.20,3.31,.20,.10,'glow');
    for(const dx of [-1.25,-.04,1.23]) {
      box('#997d5d',x+dx,2.12,z+.42,.99,.97,.76,'timber');
      box('#554b43',x+dx+.24,2.13,z+.81,.11,.96,.045,'steel','high');
    }
    box('#b9a888',x,4.37,2.40,4.92,.21,2.65);
    box(amberGlass,x,4.24,3.42,2.45,.09,.20,'glow');
  }
  for (const x of [6.48,12,17.52]) {
    box(iron,x,2.97,3.60,.16,2.70,.16,'steel');
    beam(steel,[x,3.38,3.60],[x,4.24,2.67],.11,'steel');
  }
}

function luffingCrane(art) {
  const {box,beam}=landmarkSurface(art,'painted-metal');
  // Four wheel trucks support the tapering portal. The two boom chords diverge
  // at the heel and meet at the sheave, clear against the sky behind Rescue 02.
  const x=116.5, z=-60, p=(u,y,v)=>[x+u,y,z+v];
  box('#657379',107.5,.09,z,19.2,1.8,38,'concrete');
  box('#9b9989',107.5,1.12,z,19.3,.29,38.4,'concrete');
  for (const side of [-1,1]) {
    const v=side*5.1;
    box(steel,x-2.6,1.33,z+v,11,.13,.19,'steel');
    for (const u of [-7.1,-.5]) {
      box(iron,x+u,1.95,z+v,2.12,1.19,1.53);
      beam('#695c50',p(u,2.3,v),p(-3.5+(u+3.8)*.38,12.4,side*2.6),1.08);
    }
    beam(ochre,p(-6.8,2.9,v),p(-2.25,10.1,side*3.1),.40);
    beam(steel,p(-.8,2.9,v),p(-4.95,10.1,side*3.1),.40);
  }
  box(iron,x-3.7,12.48,z,7.2,.89,7.35);
  box('#986c4c',x-5.15,14.18,z+1.2,5.7,2.99,5.7);
  box(steel,x-5.0,15.77,z+1.15,6.05,.35,6.22);
  box('#94744f',x-1.10,14.1,z+3.03,3.02,2.1,2.66);
  box(amberGlass,x-1.10,15.18,z+3.03,3.06,1.20,2.72,'glow');
  box(iron,x-1.1,15.89,z+3.03,3.48,.25,3.04);
  for(const side of [-1,1]) {
    const at=(t, height)=>p(-2.4+23.2*t,14.2+16.0*t+(1-t)*height,-.7+11.4*t+side*(1.08-.67*t));
    beam(ochre,at(0,0),at(1,0),.58);
    beam('#d7a66a',at(0,2.4),at(1,0),.40);
    for(let i=0;i<8;i++)beam(ochre,at(i/8,i%2?2.4:0),at((i+1)/8,i%2?0:2.4),.28);
    const head=p(-7.1,22.7,side*1.2+3.7);
    beam(iron,p(-5.8,15.8,side*1.3+3.7),head,.42);
    beam(steel,head,at(.95,1),.18,'steel');
  }
  beam(iron,p(20.8,30.2,10.7),p(20.8,9.8,10.7),.16,'steel');
  box('#a1865a',x+20.8,9.6,z+10.7,1.10,.51,2.98);
  for(const v of [-14,-7,0,7,14]) {
    box(iron,117.3,.31,z+v,.55,1.65,.88);
    box(iron,116.8,1.56,z+v,.52,.62,.65);
  }
}

// A bulk carrier sits under the boom on the deep-water side of the pier.
// The forecastle, dark open holds and higher aft bridge show its orientation.
function bulkCarrier(art) {
  const {quad,tri,box,beam}=landmarkSurface(art,'painted-metal');
  const x=132, z=-59;
  const stations=[[-28,0,6.4],[-23,4.8,5.6],[-17,6.0,4.26],[14,6.0,4.26],[23,5.21,4.65],[25,3.6,4.8]];
  const rail=(s,side)=>[x+side*s[1],s[2],z+s[0]];
  for(let i=1;i<stations.length;i++){
    const a=stations[i-1], b=stations[i];
    const waterline=(s,side,y,inset)=>[x+side*s[1]*inset,y,z+s[0]*inset];
    for(const side of [-1,1]){
      quad('#8a5143',waterline(a,side,-.72,.96),waterline(b,side,-.72,.96),waterline(b,side,.90,1),waterline(a,side,.90,1));
      quad('#344e58',waterline(a,side,.90,1),waterline(b,side,.90,1),rail(b,side),rail(a,side));
      beam('#c5b292',rail(a,side),rail(b,side),.22);
    }
    if(!a[1])tri('#988571',rail(a,1),rail(b,1),rail(b,-1));
    else quad('#837a6d',rail(a,-1),rail(b,-1),rail(b,1),rail(a,1));
  }
  const stern=stations.at(-1);
  quad('#3c535b',[x-stern[1],-.4,z+stern[0]],[x+stern[1],-.4,z+stern[0]],rail(stern,1),rail(stern,-1));
  for(const v of [-13,-4,5]){
    box(iron,x,4.40,z+v,8.62,.22,7.55);
    box('#9d6d54',x+.95,4.85,z+v+1.07,6.47,.56,5.12);
    for(const u of [-1.65,.65,2.95])box('#c18967',x+u,5.17,z+v+1.07,.14,.13,5.04,'solid','high');
  }
  box(ivory,x,6.15,z+16.16,8.45,3.52,8.37);
  box('#a7a99b',x,8.74,z+16.61,7.35,1.89,6.08);
  box('#415e65',x,10.06,z+15.57,9.63,1.46,5.27);
  box('#c4c3ac',x,10.89,z+15.57,10.02,.25,5.52);
  for(const v of [13.76,15.27,16.82])box('#caab80',x-4.835,10.24,z+v,.05,.63,.84,'glow');
  box('#a15e43',x+1.38,8.88,z+21.02,2.10,7.32,2.57);
  box(iron,x+1.38,12.64,z+21.02,2.17,.65,2.64);
}

export function buildQuayFreight(art) {
  freightShed(art);
  luffingCrane(art);
  bulkCarrier(art);
}

function signalBox({box,tri,quad,beam}, railZ) {
  // Cab cantilevers over the west bank, 15 m north of the moving passenger.
  const x=-16.0, z=railZ-16.8;
  const face=z+4.4;
  box('#755e5b',x,3.87,z,4.65,6.03,7.92);
  box('#585b60',x,1.58,z,4.82,1.27,8.18);
  box('#d0ac89',x,6.56,z,5.72,.39,8.95);
  box('#365362',x,7.16,z,5.28,.85,8.52);
  box('#c29c71',x,8.62,z,5.14,2.36,8.47,'glow');
  for(const side of [-1,1]) {
    const wall=x+side*2.61;
    // Roll-down shades and recessed mullions break up the lit viewing gallery.
    for(const [dz,shade] of [[-3.1,'#887c69'],[-1.03,'#aa9380'],[1.05,'#806f62']]){
      box(shade,wall,9.34,z+dz,.095,.86,1.85);
    }
    box('#5a676c',wall,8.51,z,.12,.20,8.55);
    for(const dz of [-4.1,-2.08,0,2.08,4.1]) box(iron,wall,8.61,z+dz,.13,2.32,.16);
    box('#abaf9e',x+side*2.87,7.46,z,.57,.18,9.06);
    for(const dx of [-2.48,0,2.48]) box(iron,x+dx,8.60,z+side*4.27,.15,2.38,.12);
    const edge=x+side*3.18;
    quad(side<0?'#496471':'#728281',[edge,9.89,face+.37],[x,11.84,face+.37],
      [x,11.84,z-4.77],[edge,9.89,z-4.77]);
  }
  for(const end of [face+.35,z-4.75]) {
    beam(ivory,[x-3.18,9.88,end],[x,11.84,end],.24);
    beam(ivory,[x,11.84,end],[x+3.18,9.88,end],.24);
    tri('#73584e',[x-3.08,9.77,end],[x+3.08,9.77,end],[x,11.77,end]);
  }
  for(const y of [2.42,4.76,6.18])box('#a99078',x,y,z,4.77,.13,8.05);
  box('#a18e7d',x-2.37,3.74,z+3.43,.23,4.77,.23);
  box(iron,x-1.28,3.22,face-.32,1.64,4.23,.32);
  box('#9ab2a6',x-1.28,3.92,face-.12,1.01,1.28,.07);
  for(const dz of [-2.5,0,2.5]){
    box('#615253',x+2.36,4.05,z+dz,.10,2.32,1.31);
    box('#d3b694',x+2.43,4.22,z+dz,.07,1.48,.95,'glow');
  }
}

function girderCrossing({box,beam,quad},z,railY) {
  // Two low half-through girders on the existing masonry viaduct. No member
  // spans across the railway above the wheels or the open winch corridor.
  for(const side of [-1,1]) {
    const outer=z+side*3.44, y=railY+.35;
    const nodes=[[-19.1,.46],[-13.1,3.64],[-6.6,4.69],[0,4.72],[6.6,4.69],[13.1,3.64],[19.1,.46]];
    box(iron,0,y-.23,outer,38.8,.71,.64);
    box('#a79378',0,y+.16,outer,38.85,.14,.83);
    for(let j=1;j<nodes.length;j++){
      const [a,h]=nodes[j-1],[b,k]=nodes[j];
      beam('#536d79',[a,y+h,outer],[b,y+k,outer],.67);
      beam('#8c9d99',[a,y+h+.24,outer],[b,y+k+.24,outer],.15);
      beam('#82786e',[a,y+h-.12,outer],[b,y+.20,outer],.46);
      if(j!==nodes.length-1) box('#505861',b,y+k*.5,outer,.39,k,.47);
      for(const dx of [-.34,.34]) {
        const px=b+dx;
        quad('#736e64',[px-.08,y+.12,outer+side*.34],[px+.08,y+.12,outer+side*.34],
          [px+.08,y+.43,outer+side*.34],[px-.08,y+.43,outer+side*.34],'solid','high');
      }
    }
    for(const x of [-18.65,18.65]) {
      box('#a98e78',x,railY-1.25,z+side*3.18,2.47,2.65,2.42);
      box('#4d5960',x,railY+.12,outer,1.81,.29,1.32);
    }
  }
}

export function buildRailCrossing(art, railZ, railY) {
  girderCrossing(art,railZ,railY);
  signalBox(art,railZ);
}
