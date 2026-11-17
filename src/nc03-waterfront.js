import { buildQuayFreight } from './quay-rail-art.js';
import { finishBasinWater } from './district-water.js';
import { buildRainfallSpillway } from './rainfall-spillway.js';
import { BASIN_OUTFALLS } from './district-weather.js';
import { buildHarborBerth } from './harbor-berth.js';
import { buildHarborOffices, buildHarborFreightYard, buildHarborElevator } from './harbor-district.js';
import { buildHarborSignalHouse } from './harbor-signal-house.js';

// All positions are cosmetic, in the same axes as the mission map. The tall
// structures sit beyond the flight boundary. Inside it, detail follows an
// existing roof, road or bank, or sits well below the flight corridor.
const INK = '#273b49';
const STEEL = '#536c70';
const QUAY = '#627579';
const AMBER = '#ce8753';
const IVORY = '#bdc2ae';

// Broken, tapering pieces of reflected light directly beneath the source.
// Flat irregular quads avoid extra lighting passes and remain readable on Low.
function reflection(art, x, z, length, width, color, angle = 0) {
  const cs = Math.cos(angle), sn = Math.sin(angle);
  const point = (u, v) => [x + cs*u - sn*v, -.61, z + sn*u + cs*v];
  for (let i = 0; i < 8; i++) {
    const t = i / 8, v = length * t;
    const u = Math.sin(i * 2.9) * width * .13;
    const w = width * (1 - t) * (.62 + .25 * Math.cos(i * 4.1));
    const d = (.055 + .025 * (1 - t)) * length;
    art.quad(color, point(u-w,v), point(u-w*.64,v+d), point(u+w,v+d*.8), point(u+w*.84,v-d*.08), 'wet', i % 2 ? 'high' : 'all');
  }
}

function portCrane(art, x, z, side) {
  const p = (u, y, v) => [x + side*u, y, z + v];
  const box = (c,u,y,v,w,h,d) => art.box(c,...p(u,y,v),w,h,d);
  const beam = (c,a,b,w,tier='all') => art.beam(c, p(...a), p(...b), w, 'solid', tier);

  box(QUAY, 0, -.25, 0, 12, 1.7, 24);
  for (const v of [-5,5]) {
    for (const u of [-3.8,3.8]) {
      box(INK,u,1,v,2.25,1.5,3.3);
      beam('#4c7e81',[u,.9,v],[u*.46,13.5,v],.9);
    }
    beam(IVORY,[-1.6,13.3,v],[-.4,19.3,v],.57);
    beam(IVORY,[1.6,13.3,v],[-.4,19.3,v],.57);
    beam(STEEL,[-2.9,4.6,v],[2.3,11.9,v],.29,'high');
    beam(STEEL,[2.9,4.6,v],[-2.3,11.9,v],.29,'high');
    beam(AMBER,[-5,12.6,v],[16,12.6,v],.64);
    beam(AMBER,[-5,13.9,v],[16,13.9,v],.43);
    for (let u = -5; u < 16; u += 3) {
      beam(AMBER,[u,12.65,v],[u+1.5,13.85,v],.22);
      beam(AMBER,[u+1.5,13.85,v],[u+3,12.65,v],.22,'high');
    }
    beam(INK,[-.4,19.15,v],[15.8,13.9,v],.17);
    beam(INK,[-.4,19.15,v],[-4.9,13.9,v],.2);
  }
  for (const u of [-4.8,3,15.8]) beam(AMBER,[u,12.65,-5],[u,12.65,5],.52);
  box('#647f81',-2.7,13.9,0,4.4,3.5,6.8);
  box(IVORY,-2.7,15.78,0,4.8,.3,7.1);
  box('#274a57',-2.7,14.7,3.43,3.5,.9,.13);
  box(INK,11.5,12.3,0,2,1,8.2);
  for (const v of [-2.6,2.6]) beam('#37444d',[11.5,12,v],[11.5,6.5,v],.1);
  box(AMBER,11.5,6.3,0,1.5,.6,6.3);
}

function feederShip(art, x, z) {
  const hull = [[-4.5,16],[-5,-9],[-3.6,-15],[0,-20],[3.6,-15],[5,-9],[4.5,16]];
  const p = ([u,v],y,scale=1) => [x+u*scale,y,z+v*scale];
  for (let i=0;i<hull.length;i++) {
    const a=hull[i], b=hull[(i+1)%hull.length];
    art.quad('#6e5955',p(a,-.72,.9),p(a,.14),p(b,.14),p(b,-.72,.9));
    art.quad('#304c5a',p(a,.14),p(a,1.65),p(b,1.65),p(b,.14));
    art.tri('#596b70',[x,1.66,z],p(b,1.66),p(a,1.66));
  }
  const colors=['#9b684d','#617e7a','#485f70','#a29168'];
  for (let row=0;row<4;row++) for (let side=0;side<2;side++) {
    const cx=x+(side-.5)*3.65, cz=z-10+row*5.2, h=(row===1 || (!side && row===2))?3.6:1.9;
    art.box(colors[(row*3+side)%4],cx,1.67+h/2,cz,3.25,h,4.8);
    for (let i=-1;i<=1;i++) art.box('#949282',cx+i*.85,1.7+h,cz,.13,.08,4.5,'solid','high');
  }
  art.box(IVORY,x,3.32,z+10.4,7.2,3.3,6);
  art.box('#426976',x,5.02,z+10,7.4,.65,5.5,'wet');
  art.box('#d0ccae',x,5.49,z+10,7.8,.28,6.2);
  art.box(AMBER,x+2,5.05,z+14,1.6,3.25,1.9);
  art.box(INK,x+2,6.73,z+14,1.65,.4,1.95);
}

// This terminal faces the existing southeast boat inlet. The west apron is
// a clear rectangle of the original city slab (top 1.05); the east pier's
// existing deck is slightly higher (1.15). Nothing spans the boat channel.
function loadingApron(art) {
  const deckY = 1.075;
  const apron = (x,z,w,d,color) => art.box(color,x,deckY,z,w,.035,d);
  apron(41,30,14.6,29,'#4d595d');
  for (const x of [34.35,44.9]) art.box('#baaa79',x,1.108,30,.16,.03,27.5);
  for (const z of [16.5,26.6,37]) art.box('#aa9d74',39.6,1.109,z,10.6,.03,.17);
  for (let z=16.5;z<44;z+=2.6) {
    art.box('#b2a77c',47,1.109,z,.22,.03,2.1,'solid','all',.58);
  }
  // Container twist locks, door seals and corrugations stay subordinate to
  // rescue markings. The tallest stack tops out under six metres.
  for (const [x,z,levels,color] of [[36.2,21,2,'#9c6d54'],[40.1,21,1,'#467174'],[36.2,31.6,1,'#697f7d']]) {
    for (let j=0;j<levels;j++) {
      const bottom=1.105+j*2.35;
      art.box(j?'#5a707b':color,x,bottom+1.16,z,3.18,2.32,7.3);
      art.box('#455962',x,bottom+2.345,z,3.2,.07,7.32);
      art.box('#313f49',x,bottom+1.1,z+3.67,.07,2.05,.06);
      for (const dx of [-.86,.86]) art.box('#a99c85',x+dx,bottom+1.08,z+3.71,.11,1.83,.07);
      for (let dz=-2.8;dz<=2.8;dz+=1.1) {
        art.box('#88918a',x,bottom+2.4,z+dz,2.76,.04,.08,'solid','high');
      }
    }
  }
  for (const x of [49.8,99]) {
    const landSide = x<60?-1:1, quayTop=x<60?1.05:1.15;
    const face=x-landSide*.28;
    for (const z of [17.8,29.5,41.2]) {
      art.box('#344149',face,.34,z+.7,.46,1.5,.8);
      art.box('#44525a',face,.34,z-.7,.46,1.5,.8);
      art.box('#40515a',x+landSide*.54,quayTop+.20,z,1.02,.38,.60);
      art.box('#9a927b',x+landSide*.54,quayTop+.47,z,1.37,.19,.43);
    }
  }
}

function harbor(art, world) {
  // Terminal rails and ship frames flank the existing boat inlet. Neither
  // the playable gantry hazard nor its anchored cargo appears in these meshes.
  loadingApron(art);
  buildHarborOffices(art);
  buildHarborBerth(art);
  buildHarborFreightYard(art);
  buildHarborElevator(art);
  buildQuayFreight(art);
  const signalHouse = world.rescueSites.find(site => site.number === 2 && !site.platform);
  if (signalHouse) buildHarborSignalHouse(art, signalHouse);
  portCrane(art,116,14,1);
  portCrane(art,-121,9,-1);
  feederShip(art,129,23);
  for (const [x,z,side] of [[103,0,-1],[-119,-16,1]]) {
    for (let i=0;i<4;i++) {
      art.box(INK,x,1.35,z+i*8,1,1.2,1.3);
      art.box('#e4b483',x,2.03,z+i*8,.65,.16,.8,'glow');
      reflection(art,x+side*1.2,z+i*8,7+i%2,1.15,'#695c45',-side*Math.PI/2);
    }
  }
  // Continuous filled quay under both rows of skyline. Its coping, pilasters
  // and damp tidal face follow the same shoreline; the nearest face is at
  // z=-100, beyond the north flight limit of -91. The central harbor is open.
  const shore = [[-250,-115],[-159,-110],[-101,-102],[-61,-103],[-19,-107],
    [32,-105],[77,-100],[127,-105],[208,-113],[226,-116]];
  for (let i=1;i<shore.length;i++) {
    const [ax,az]=shore[i-1], [bx,bz]=shore[i];
    art.quad('#384a57',[ax,.83,az],[bx,.83,bz],[bx,.83,-209],[ax,.83,-209]);
    art.quad('#4a5d62',[ax,-1.5,az],[bx,-1.5,bz],[bx,.86,bz],[ax,.86,az]);
    art.beam('#738181',[ax,.99,az],[bx,.99,bz],.35);
    const span=Math.hypot(bx-ax,bz-az), piles=Math.ceil(span/13);
    for (let j=0;j<piles;j++) {
      const t=j/piles, px=ax+(bx-ax)*t, pz=az+(bz-az)*t;
      art.box('#343f4a',px,.02,pz+.22,.72,1.75,.68);
    }
  }
  // Stacked setbacks and lit cornices break up the old row
  // of rectangular blocks behind the north end of town.
  for (const [x,z,w,h] of [[-91,-111,12,19],[-45,-122,16,27],[-23,-118,12,32],[34,-117,17,20],[61,-122,11,29]]) {
    art.box('#304459',x,h*.38,z,w,h*.76,9);
    art.box('#42556a',x-1,h*.85,z,w*.69,h*.22,7.5);
    art.box('#536573',x-1,h*.99,z,w*.48,h*.13,5.5);
    art.box('#ad927b',x,h*.72,z+4.55,w*.73,.23,.17,'glow');
    for (let y=4;y<h*.69;y+=4.1) art.box('#828f91',x,y,z+4.58,w*.67,.35,.15,'glow','high');
  }
  // Painted fascia follows existing building shells, below the top of each
  // roof. Rescue buildings retain their original beacon and touchdown deck.
  const buildings = world.group.getObjectByName('box:building');
  if (buildings) {
    const m = buildings.instanceMatrix.array;
    for (let i=0;i<buildings.count;i+=3) {
      const n=i*16,x=m[n+12],y=m[n+13],z=m[n+14],w=m[n],h=m[n+5],d=m[n+10];
      if (h<3 || w<6) continue;
      art.box('#48747a',x,y+h*.30,z+d/2+.045,w*.96,.45,.11);
      art.box('#a59c83',x-w*.24,y+h*.33,z+d/2+.11,w*.39,.11,.06,'glow','high');
    }
  }
  // The GP01 animated plane continues to own time, pause and disposal.
  const water = world.group.getObjectByName('Animated open water')?.material.uniforms;
  water?.uDeep.value.set('#092337');
  water?.uLight.value.set('#287180');
}

function settlingTank(art,x,z,r) {
  const sides=16, p=(i,radius,y)=>{
    const a=i*2*Math.PI/sides;
    return [x+Math.cos(a)*radius,y,z+Math.sin(a)*radius];
  };
  for (let i=0;i<sides;i++) {
    art.quad(i%2?'#697e76':'#70857e',p(i,r,1.04),p(i,r,2.65),p(i+1,r,2.65),p(i+1,r,1.04));
    art.quad('#afbaab',p(i,r,2.66),p(i,r-.42,2.66),p(i+1,r-.42,2.66),p(i+1,r,2.66));
    art.tri('#315b60',[x,2.22,z],p(i+1,r-.38,2.22),p(i,r-.38,2.22),'wet');
    if (i%2===0) art.box(STEEL,...p(i,r-.19,3),.14,.85,.14,'solid','high');
    art.beam(STEEL,p(i,r-.18,3.43),p(i+1,r-.18,3.43),.105,'solid','high');
  }
  art.beam('#8b9b8a',[x-r,2.89,z],[x+r,2.89,z],.67);
  art.box('#4e7477',x,3.55,z,2.05,1.3,2.15);
  art.box('#d1c6a6',x,4.23,z,2.35,.17,2.45);
  art.beam('#85988f',[x,2.35,z],[x+r*.52,2.35,z+r*.67],.32,'wet');
}

function outfall(art,x,z,side) {
  // Short concrete intake bays attached to a real bank. The lip is flush
  // with the existing slab and sits below the rescue boat's pickup plane.
  const pos=(u,y,v)=>[x+side*u,y,z+v];
  art.box('#647a78',...pos(.4,.12,0),1.45,2.24,10.6);
  art.box('#9ca99b',...pos(.65,1.29,0),2.2,.27,11.1);
  for (const v of [-2.5,2.5]) {
    art.box('#263e45',...pos(1.17,.12,v),.15,1.5,3.6);
    for (const k of [-1,0,1]) art.box('#7c8e87',...pos(1.28,.14,v+k*.94),.19,1.5,.14);
    const sheet = [pos(1.3,.4,v-1.7),pos(3.3,-.62,v-1.4),pos(3.6,-.62,v+1.55),pos(1.3,.4,v+1.7)];
    art.quad('#719e9b',...(side > 0 ? sheet.reverse() : sheet),'wet');
    for (const k of [-.83,0,.86]) art.beam('#9bb5ac',pos(1.4,.37,v+k),pos(3.3,-.56,v+k*.94),.085,'wet','high');
    reflection(art,x+side*3.7,z+v,3.6,1.35,'#66888a',-side*Math.PI/2);
    // The falling sheet strikes the basin in a small wind-blown fan.
    // Its top edge is lobed and its foot follows the dark channel surface.
    // The optional veil is removed at Low or with reduced motion.
    for (let layer=0;layer<2;layer++) {
      const baseU=3.1+layer*.8, reach=1.65-layer*.35;
      const ridge = [
        pos(baseU+.15,-.50,v-1.48), pos(baseU+reach*.72,.46,v-.8),
        pos(baseU+reach,1.22-layer*.35,v+.15), pos(baseU+reach*.65,.57,v+1.02),
        pos(baseU+.25,-.49,v+1.65)
      ];
      for (let i=0;i<ridge.length-1;i++) {
        art.tri('#91b7bc',pos(baseU-.20,-.58,v),ridge[i],ridge[i+1],'mist','motion');
      }
    }
  }
}

function wetStreets(art,world) {
  for (const road of world.roads.segments) {
    if (road.bridge) continue;
    const dx=road.x2-road.x1, dz=road.z2-road.z1, len=Math.hypot(dx,dz);
    if (len<15) continue;
    const px=-dz/len,pz=dx/len;
    for (let j=6;j<len-4;j+=13) {
      const x=road.x1+dx*j/len,z=road.z1+dz*j/len;
      const sign=(Math.floor(j/13)%2)?-1:1;
      const pt=(u,v)=>[x+dx*u/len+px*v*sign,1.239,z+dz*u/len+pz*v*sign];
      const patch = [pt(-2.6,.68),pt(-1.7,1.86),pt(3.6,1.58),pt(2.1,.62)];
      const glint = [pt(-1.65,1.64),pt(-1.4,1.77),pt(1.55,1.58),pt(.7,1.52)];
      art.quad('#536d73',...(sign < 0 ? patch.reverse() : patch),'wet');
      art.quad('#92a7a3',...(sign < 0 ? glint.reverse() : glint),'wet','high');
    }
  }
}

function rainBasin(art,world) {
  // The paired clarifiers occupy the open strip between the west floodbank's
  // road and its channel wall, outside rescue roofs and boat waypoints.
  settlingTank(art,-68,-29,7.1);
  settlingTank(art,-51,-14,6.3);
  art.box('#7f918c',-59.2,1.64,-21.15,2,.55,10.2,'solid','all',Math.atan2(17,15));
  art.beam(STEEL,[-62.1,2.2,-24.9],[-54.55,2.2,-18.24],.16);
  // Outlet pipes return to the floodwall, independent of either road lane.
  art.beam('#7d958c',[-61,1.46,-28.4],[-44,1.46,-24],.49);
  art.beam('#7d958c',[-45.1,1.44,-11.7],[-43.3,1.44,-5],.43);
  for (const [x,z,side] of BASIN_OUTFALLS) outfall(art,x,z,side);
  wetStreets(art,world);
  // A stepped low dam in the far north sits beyond the flyable rectangle.
  art.box('#4c6570',1,2.3,-113,91,6,8);
  for (let x=-39;x<42;x+=14) {
    art.box('#8c9d99',x,4.3,-112,3.6,9.9,9);
    art.box(STEEL,x+7,6.1,-112,10.4,1.3,4);
    art.box('#bdad83',x,8.85,-107.5,1.8,.42,.2,'glow');
    art.quad('#88a8a4',[x+2,-.55,-104.3],[x+12,-.55,-104.2],[x+11,4.4,-109],[x+3,4.4,-109],'wet');
  }
  buildRainfallSpillway(art);
  const material=world.group.getObjectByName('Animated open water')?.material;
  if (material){
    material.uniforms.uDeep.value.set('#183642');
    material.uniforms.uLight.value.set('#608183');
    finishBasinWater(material);
  }
}

export function buildWaterfrontArt(art,world,mission) {
  if (mission.mapKind==='harbor') harbor(art,world);
  if (mission.mapKind==='rain') rainBasin(art,world);
}
