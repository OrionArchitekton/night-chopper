import { buildEscarpment, buildHeadlands } from './ember-escarpment.js';
import { buildCliffTown, buildDryingTerraces } from './ember-cliff-town.js';
import { terraceDetails, northernLookout, oreSpan, faceMonuments, spanRailings } from './ember-settlement.js';
// The playable roads, rescue heights and collision footprints belong to the
// mission. The eroded faces below those mesas and the ridges beyond them are art.
const tau = Math.PI * 2;
function cliffEdge(art, r, side) {
  const dx = side % 2 === 0 ? r.w : 0, dz = side % 2 ? r.d : 0;
  const nx = [0,1,0,-1][side], nz = [-1,0,1,0][side];
  const count = Math.ceil((dx+dz)/2.8);
  const rows = [];
  for (let i=0;i<=count;i++) {
    const t=i/count, x=r.x+nx*r.w/2+(t-.5)*dx, z=r.z+nz*r.d/2+(t-.5)*dz;
    const wave = .5 + .5*Math.sin(x*1.73 + z*.81) * Math.cos(z*.21+x*.4);
    rows.push([ [x+nx*.11,1.00,z+nz*.11], [x+nx*(.6+wave),-1.9,z+nz*(.6+wave)],
      [x+nx*(1.9+wave),-6.6+wave,z+nz*(1.9+wave)],
      [x+nx*(1.6+wave),-8.4,z+nz*(1.6+wave)],
      [x+nx*(4.6+wave*3),-14-wave,z+nz*(4.6+wave*3)] ]);
  }
  for(let i=1;i<rows.length;i++) for(let j=0;j<4;j++)
    art.quad(['#c59870','#a37959','#c3966b','#806c5d'][j],rows[i-1][j],rows[i][j],rows[i][j+1],rows[i-1][j+1],'sandstone');
}

function village(art, centerX, centerZ, baseY, n) {
  for(let i=0;i<n;i++){
    const row=Math.floor(i/5), col=i%5;
    const x=centerX+(col-2)*6.5+(row%2)*2, z=centerZ-row*6.6;
    const h=3.25+1.6*(.5+.5*Math.sin(i*4.6)), w=4.4+.6*Math.sin(i), d=4.7;
    const wall=['#c5aa82','#ab8464','#cbbc9e','#ad8265'][i%4];
    art.box(wall,x,baseY+h/2,z,w,h,d,'sandstone');
    art.box('#e0c59b',x,baseY+h,z,w+.25,.24,d+.25);
    if(i%3===0) art.box(wall,x-.6,baseY+h+.65,z-.52,w*.5,1.3,d*.56);
    for(const edge of [-1,1]) art.box('#b99d77',x+edge*w/2,baseY+h+.18,z,.18,.42,d);
    art.box('#674939',x,baseY+.91,z+d/2+.03,.94,1.82,.09);
    for(const side of [-1,1]){
      art.box('#534b44',x+side*w*.31,baseY+h*.65,z+d/2+.035,.64,.88,.08);
      art.box('#c4b28e',x+side*w*.31,baseY+h*.65-.47,z+d/2+.1,.87,.12,.24,'solid','high');
    }
    // Fabric awnings and drying racks distinguish individual homes on the terrace.
    const canvas=['#a36c4e','#617b76','#c1a073','#c19b71'][i%4];
    art.quad(canvas,[x-.38,baseY+2.28,z+2.34],[x+2.3,baseY+2.28,z+2.34],
      [x+2.3,baseY+1.96,z+3.5],[x-.38,baseY+1.96,z+3.5]);
    if(i%3===1){
      art.box('#846a4f',x-.64,baseY+h+.45,z-.55,1.8,.12,1.1);
      for(const s of [-1,1])art.box('#705a46',x-.64+s*.8,baseY+h+.24,z-.55,.09,.5,1.15,'solid','high');
    }
    art.box('#6f5a48',x+1.9,baseY+1,z+3.52,.12,2,.12,'solid','high');
  }
}

// Give the foreground outposts the same architectural language as the cliff
// village. Copings and window surrounds follow the original collision shells.
function dressOutposts(art, world) {
  const shells = world.group.getObjectByName('box:building');
  if (!shells) return;
  const m = shells.instanceMatrix.array;
  for (let i = 0; i < shells.count; i++) {
    const k = 16*i, w = m[k], h = m[k+5], d = m[k+10];
    const x = m[k+12], y = m[k+13], z = m[k+14], top = y+h/2;
    if (h < 3.2 || d < 5 || w < 5 || h > 16) continue;
    const roof = z+d/2, wall=['#ac8f69','#bfac8d','#ba9f7e'][i%3];
    art.box(wall,x,top-.30,roof+.07,w+.24,.48,.27);
    art.box('#d2bfa2',x,top-.07,z,w+.38,.16,d+.38);
    for (const side of [-1,1]) {
      art.box(wall,x+side*(w/2-.19),top+.19,z,.38,.41,d+.14);
      art.box('#a48664',x+side*(w/2-.30),y,roof+.075,.48,h,.25);
    }
    const doorX = x-w*.21;
    art.box('#5b5149',doorX,2.26,roof+.065,1.37,2.44,.18);
    art.box('#cbac7e',doorX,3.52,roof+.19,1.78,.22,.50);
    art.box('#9b7b56',doorX,2.99,roof+1.02,2.63,.16,2.16);
    for (const side of [-1,1]) art.box('#796847',doorX+side*1.15,2.03,roof+1.91,.12,1.95,.12,'solid','high');
    // A shaded balcony faces the route. Its doors, columns and woven canopy
    // give the otherwise repeating floor plates a readable human scale.
    if (top>6 && w>7) {
      const floorY=top-3.0, length=Math.min(w*.72,7.9), balconyX=x+w*.035;
      const railZ=roof+1.30;
      art.box('#b49673',balconyX,floorY-.09,roof+.68,length,.19,1.33);
      art.box('#6e5946',balconyX,floorY+.56,railZ,length,.11,.12);
      for(let dx=-length/2;dx<=length/2+.02;dx+=length/6)
        art.box('#92714f',balconyX+dx,floorY+.26,railZ,.12,.54,.13);
      for(const side of [-1,1]){
        art.box('#534c42',balconyX+side*length*.26,floorY+.94,roof+.07,1.04,1.86,.13);
        art.box('#977451',balconyX+side*length*.48,floorY+1.0,railZ,.15,2.0,.15);
      }
      const canvas=['#536f68','#a76c51','#788077','#927855'][i%4];
      art.quad(canvas,[balconyX-length*.53,floorY+2.65,roof+.12],[balconyX+length*.53,floorY+2.65,roof+.12],
        [balconyX+length*.53,floorY+2.03,railZ+.09],[balconyX-length*.53,floorY+2.03,railZ+.09]);
    }
    for(let floor=2.45;floor<top-1;floor+=2.5){
      for(let dx=-w/2+1.25;dx<w/2-.6;dx+=2.05){
        if(Math.abs(x+dx-doorX)<1 && floor<4)continue;
        if(top>6 && w>7 && floor>top-3.9 && Math.abs(dx)<w*.37)continue;
        art.box('#816849',x+dx,floor-.46,roof+.15,1.17,.13,.35);
      }
    }
  }
}

function palm(art,x,z,ground,scale,angle) {
  const top=[x+.65*scale,ground+6.0*scale,z-.28*scale];
  art.beam('#80674a',[x,ground,z],top,.36*scale);
  for(let k=0;k<9;k++){
    const a=angle+k*tau/9, d=(2.8+.6*Math.sin(k*1.7))*scale;
    const along=(l,w,h)=>[top[0]+Math.cos(a)*l-Math.sin(a)*w,top[1]+h,top[2]+Math.sin(a)*l+Math.cos(a)*w];
    const mid=along(d*.47,0,.92*scale), end=along(d,0,-.62*scale);
    const c=['#687354','#6a8059','#829267','#506348'][k%4];
    art.quad(c,top,along(d*.52,.31*scale,.51*scale),end,mid);
    art.quad(c,top,mid,end,along(d*.52,-.33*scale,.46*scale));
  }
}

export function buildEmberBasin(art,world) {
  // These ridgelines have separate silhouettes. The northern flight boundary
  // ends at z=-91, well in front of the talus of either range.
  buildEscarpment(art,true);
  buildEscarpment(art,false);
  buildHeadlands(art);
  dressOutposts(art,world);
  const mesas=world.radarLand.slice(0,4);
  for(const r of mesas) for(let side=0;side<4;side++) cliffEdge(art,r,side);

  // Outside the flight corridor, a terraced settlement rises up the near wall.
  for(const [x,z,y,n] of [[-66,-104,5,9],[-76,-118,13,10],[37,-100,3.6,7]]){
    art.box('#b58c64',x,y-5,z-2.7,34,9.8,15,'sandstone');
    terraceDetails(art,x,z,y,16.9);
    village(art,x,z,y,n);
  }
  northernLookout(art);
  buildCliffTown(art);
  buildDryingTerraces(art);
  oreSpan(art);
  faceMonuments(art,world.obstacles);
  spanRailings(art,world.roads);
  for(const [x,z,y,s,a] of [[-73,-98,5,1.1,0],[-50,-100,5,.9,.3],[-76,-113,13,.86,.7],
    [27,-96,3.6,1.04,1],[42,-97,3.6,.9,.3],[-72,38,1,1.05,.2],[-88,49,1,.8,1.4],
    [-80,-19,1,.9,.7],[-44,-52,1,.76,2],[81,-18,1,.92,1.8]]) palm(art,x,z,y,s,a);

  // A dry stream follows the floor below the ore conveyor.
  let prev=null;
  for(let i=0;i<=70;i++){
    const z=-108+i*3.1, x=7+12*Math.sin(z*.039)+3*Math.sin(z*.105);
    const section=[-3.5,-1.5,1.7,3.9].map((u,j)=>[x+u*Math.sin(i*.81)*.29+u,-14.8+j*.015,z]);
    if(prev)for(let j=0;j<3;j++)art.quad(['#a7987b','#958c75','#b1a082'][j],prev[j],prev[j+1],section[j+1],section[j],'sandstone');
    prev=section;
  }

  // Subtle perimeter talus aprons outside playable canyon bounds tie the flat
  // dry floor smoothly toward the surrounding canyon foothills.
  for (let i = 0; i < 16; i++) {
    const t0 = i / 16;
    const t1 = (i + 1) / 16;
    const x0 = -108 + t0 * 216;
    const x1 = -108 + t1 * 216;
    const y0 = -14.85 + Math.sin(x0 * 0.045) * 0.25;
    const y1 = -14.85 + Math.sin(x1 * 0.045) * 0.25;
    art.quad(
      i % 2 === 0 ? '#9c7859' : '#ad8968',
      [x0, y0, 92],
      [x1, y1, 92],
      [x1, -12.6 + Math.cos(x1 * 0.05) * 0.4, 134],
      [x0, -12.6 + Math.cos(x0 * 0.05) * 0.4, 134],
      'sandstone'
    );
  }
}
