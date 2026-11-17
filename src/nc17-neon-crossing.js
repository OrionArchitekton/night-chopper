import { buildRailCrossing } from './quay-rail-art.js';
// All structures share the mission's shaded/illuminated vertex batches.
// The viaduct stays below the train deck, the station roofs outside its path.
function canalSpan({ box, quad, beam }, z, railY) {
  const spring = railY - 7.8;
  for (const side of [-1, 1]) {
    const face = z + side * 1.93;
    const outer = face + side * .65;
    for (let i = 0; i < 16; i++) {
      const section = n => {
        const angle = n * Math.PI / 16;
        return [18 * Math.cos(angle), spring + 5.8 * Math.sin(angle)];
      };
      const [x1, y1] = section(i), [x2, y2] = section(i+1);
      quad('#ad725c',[x1,y1,outer],[x2,y2,outer],[x2,railY-.38,outer],[x1,railY-.38,outer]);
      quad('#644b50',[x1,y1,outer],[x1,y1,face],[x2,y2,face],[x2,y2,outer]);
      beam('#e3ae7f',[x1,y1+.15,outer],[x2,y2+.15,outer],.34);
      beam('#9a725e',[x1,y1+.46,outer],[x1+(x1/18)*.18,y1+.91,outer],.14,'solid','high');
    }
    box('#d19e78',0,railY-.35,outer,36.7,.47,.87);
    for (const x of [-17.8,17.8]) {
      box('#9e7162',x,3.65,outer,2.7,9.4,2.1);
      box('#e4b98d',x,7.35,outer,3.2,1,2.6);
      box('#4b555b',x,1,outer,3.9,3.6,2.85);
    }
    for (const dir of [-1, 1]) {
      const from = 20 * dir, to = 88 * dir;
      box('#9c6758',(from+to)/2,railY-1.3,face,Math.abs(to-from),1.9,.32);
      box('#d7aa80',(from+to)/2,railY-2.3,face,Math.abs(to-from),.25,.52);
      for(let x=21;x<=86;x+=5) {
        box('#6a5555',x*dir,railY-1.25,face+side*.23,.25,1.9,.22);
      }
    }
  }
}

// The two shelters lean away from the existing passenger corridor. Large
// panes, narrow metal ribs and an enclosed ticket hall read from above.
function station(art, x, z, y, long) {
  const { box, quad, beam } = art;
  const width = long ? 29 : 20;
  const roof = '#2e5664', rib = '#eac595', pane = '#65a9b3';
  for (const side of [-1,1]) {
    const hall = z+side*6.6;
    box('#b88a70',x,y-.25,hall,width+2,.9,6.3);
    box('#cdb481',x,y+.22,z+side*3.62,width+1,.09,.25,'glow');
    for (const dx of [-.39,-.13,.13,.39]) {
      const cx=x+width*dx;
      box('#784e4b',cx,y-3.3,hall,1.15,5.8,2.6);
      box('#cfa277',cx,y-1.23,hall,2.65,.9,3.5);
      beam('#5e6570',[cx,y+.2,z+side*5.1],[cx,y+3.27,z+side*6.42],.27);
    }
    const offsets = [3.8,5.35,7.05,9.55], heights = [2.63,4.05,4.3,3.52];
    for (let i=0;i<3;i++) {
      const at=(dx,j)=>[x+dx,y+heights[j],z+side*offsets[j]];
      quad(i===1?pane:roof,at(-width/2,i),at(width/2,i),at(width/2,i+1),at(-width/2,i+1));
      for(let dx=-width/2;dx<=width/2+.01;dx+=width/8) {
        beam(rib,at(dx,i),at(dx,i+1),.18);
      }
      beam(i===0?'#eead78':rib,at(-width/2,i),at(width/2,i),.15);
    }
    box('#f3b678',x,y+3.49,z+side*9.55,width,.22,.23,'glow');
    if(side < 0)continue;
    const wall=z+9.77;
    box('#a75e50',x,y-3.68,wall,width-1,7.15,1.25);
    for(let i=0;i<6;i++) {
      const cx=x-width*.39+i*width*.156;
      box('#50464b',cx,y-3.98,wall+.65,2.53,3.75,.16);
      box('#e5ae76',cx,y-3.65,wall+.75,1.87,2.1,.06,'glow');
      box('#69534e',cx,y-3.65,wall+.83,.14,2.16,.095);
      box('#bd9374',cx,y-2.36,wall+.80,2.52,.35,.25);
    }
    // Tapered, covered staircase from street level onto the south platform.
    const footX=x+width*.5+5.6, headX=x+width*.5-5.4;
    for(let step=0;step<14;step++) {
      const t=step/13;
      box('#b6a395',footX+(headX-footX)*t,1.55+(y-1.5)*t,wall+2.7,.91,.32,2.6);
    }
    for(const edge of [-1,1]) {
      const sz=wall+2.7+edge*1.25;
      beam('#ce9d75',[footX,2.48,sz],[headX,y+.96,sz],.17);
      beam('#594e50',[footX,1.36,sz],[headX,y-.18,sz],.39);
    }
  }
}

// A passenger forecourt occupies the empty block between the west station
// and its avenue. Warm brick and a copper clock cap break the blue roofline.
function stationApproach({ box, quad, tri, beam }, x, z) {
  // z is the centre of the elevated railway. The entry faces the avenue.
  const entry = z + 24.4;
  box('#af8a70',x,1.18,z+20.1,20.1,.62,13.5);
  box('#8e564e',x,3.7,z+19.4,15.8,4.72,9.3);
  box('#deae83',x,6.05,z+19.4,16.5,.48,9.9);
  for(const side of [-1,1]){
    const e=x+side*8.17;
    quad(side<0?'#45676b':'#688b8b',[e,6.35,entry],[x,8.55,entry],
      [x,8.55,entry-9.8],[e,6.35,entry-9.8]);
    tri('#c28365',[e,6.28,entry],[x,8.47,entry],[x,6.28,entry]);
    for(let j=0;j<4;j++){
      const sz=entry-1.1-j*2.3;
      beam('#8ca49b',[e,6.38,sz],[x,8.58,sz],.12,'solid','high');
    }
  }
  for(let i=-2;i<=2;i++){
    const cx=x+i*2.86;
    box('#473e46',cx,3.6,entry-.22,2.34,3.25,.42);
    box(i===0?'#779691':'#e4b77e',cx,3.68,entry+.04,1.91,2.62,.10,'glow');
    box('#6e584d',cx,3.66,entry+.13,.17,2.7,.12);
    box('#bb8165',cx+1.40,3.61,entry+.02,.31,4.72,.45);
  }
  const cx=x-5.18, cz=entry-3.5;
  box('#956454',cx,8.85,cz,3.68,5.78,3.72);
  box('#d7b890',cx,10.92,cz,4.15,.44,4.2);
  for(const side of [-1,1]){
    const ez=cz+side*2.02;
    quad('#54817f',[cx-2.13,11.24,ez],[cx+2.13,11.24,ez],
      [cx+.68,13.52,cz+side*.65],[cx-.68,13.52,cz+side*.65]);
    const ex=cx+side*2.12;
    quad('#48646a',[ex,11.24,cz-2.02],[ex,11.24,cz+2.02],
      [cx+side*.68,13.52,cz+.65],[cx+side*.68,13.52,cz-.65]);
  }
  box('#bda27b',cx,13.57,cz,1.42,.23,1.38);
  for(let n=0;n<12;n++){
    const circle=j=>[cx+Math.cos(j*Math.PI/6)*1.27,9.07+Math.sin(j*Math.PI/6)*1.27,cz+1.9];
    tri('#efce9a',[cx,9.07,cz+1.9],circle(n),circle(n+1),'glow');
  }
  beam('#47434c',[cx,9.07,cz+1.97],[cx+.65,9.64,cz+1.97],.14);
  beam('#47434c',[cx,9.07,cz+1.97],[cx-.67,9.1,cz+1.97],.15);
}

function avenue({ box, quad }, world) {
  // Clad three existing stock buildings along the approach from the base.
  // Their original footprint, roof height and collision envelope still apply.
  for (const [index,x] of [-69,-57,-36].entries()) {
    const b=world.obstacles.find(o=>o.x===x && o.z===23);
    if(!b)continue;
    const z=b.z+b.d/2+.08, w=b.w+.04;
    box('#814f50',x,b.h*.47,z,w,b.h*.81,.19);
    for (const row of [0,1]) for (const col of [-1,0,1]) {
      const cx=x+col*w*.30, cy=2.75+row*b.h*.39;
      box('#424757',cx,cy,z+.13,w*.236,1.83,.12);
      box((col+index+row)%3?'#efc39c':'#86aeb8',cx,cy,z+.215,w*.184,1.32,.065,'glow');
      box('#b3846b',cx,cy-.88,z+.19,w*.26,.23,.28,'solid','high');
    }
    box('#dfb092',x,b.h-.8,z,w+.3,.46,.52);
    const front = z+.12, edge=z+1.83;
    for (let j=0;j<9;j++) {
      const l=x-w/2+j*w/9, r=l+w/9;
      quad(j%2?'#d19b7a':'#6a4550',[l,4.18,front],[r,4.18,front],[r,3.77,edge],[l,3.77,edge]);
    }
    box('#e6c39c',x,3.77,edge,w,.16,.14);
  }
}

export function buildNeonCrossing(art, world, mission) {
  const train = mission.sites.find(site => site.platform?.type === 'train');
  const z=train.platform.path[0].z, railY=train.y-2.2;
  canalSpan(art,z,railY);
  buildRailCrossing(art,z,railY);
  station(art,-69,z,railY,true);
  station(art,54,z,railY,false);
  stationApproach(art,-66,z);
  avenue(art,world);
}
