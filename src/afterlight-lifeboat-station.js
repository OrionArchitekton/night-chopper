// The rescue roof and collision edges belong to the mission. The boathouse sits
// below the slab, while the basalt headlands stay outside the flight boundary.
function boathouse(art, site) {
  const { x, y: roof, z } = site;
  const { box, quad, tri, beam } = art;
  const face = z + 7.05;
  const wall = '#4d5d66', iron = '#394855', brick = '#a46c55';
  box(wall, x, roof / 2, face, 14.75, roof - .28, .18);
  box('#b4ada0', x, 1.55, face + .10, 14.7, .7, .18);
  box('#bca88b', x, roof - .57, face + .1, 14.86, .62, .3);
  // Wide folding doors and their high transoms make the boat launch legible
  // at chase distance. The single open bay contains the bow of a rescue boat.
  for (const [index, dx] of [-4.65, 0, 4.65].entries()) {
    const cx = x + dx;
    box(iron, cx, 3.57, face + .13, 4.25, 4.21, .10);
    box(index === 1 ? '#f3d29a' : '#cfae84', cx, 6.26, face + .12, 4.2, 1.05, .10, 'glow');
    box(iron, cx, 6.26, face + .19, .10, 1.1, .09);
    for (const side of [-1, 1]) {
      box(brick, cx + side * 2.18, 4.32, face + .17, .27, 5.9, .21);
    }
    if (index !== 1) {
      box('#748184', cx, 3.48, face + .19, 3.69, 3.86, .10);
      for (const h of [2.16, 2.94, 3.72, 4.50]) {
        box('#47565c', cx, h, face + .26, 3.65, .08, .04, 'solid', 'high');
      }
    }
  }
  const prow = [x, 2.48, face + 1.03];
  const port = [x - 1.56, 3.03, face + .31], starboard = [x + 1.56, 3.03, face + .31];
  tri('#d98648', port, starboard, prow);
  tri('#5e3535', [x-1.56,2.5,face+.31],port,prow);
  tri('#9a5040', starboard,[x+1.56,2.5,face+.31],prow);
  box('#e4d8b2', x, 3.36, face + .32, 1.55, .65, .38);
  box('#88a9b5', x, 3.4, face + .53, 1.21, .34, .04);
  // A glazed wall facing the carrier and its sheltered
  // walkway along the west wall identify the same building during the turn.
  const west = x - 6.86;
  box('#91634f', west, 4.24, z, .21, 6.4, 13.1);
  box('#a5aaa4', west-.1, 2.04, z, .16, 1.55, 13.3);
  for (const dz of [-4.5, -1.55, 1.55, 4.5]) {
    box('#36494e', west-.17, 4.69, z+dz, .10, 1.9, 2.51);
    box('#dec695', west-.24, 4.69, z+dz, .08, 1.51, 2.18, 'glow');
  }
  quad('#757e7c',[west+.13,6.17,z-6.58],[west+.13,6.17,z+6.58],
    [west-.82,5.82,z+6.58],[west-.82,5.82,z-6.58]);
  for (const dz of [-5.8,-2.1,2.1,5.8]) {
    beam(iron,[west-.12,5.17,z+dz],[west-.74,5.82,z+dz],.11);
  }
}

function serviceDeck({ box, beam }, site) {
  const { x, y, z }=site;
  const face=z+8.72;
  box('#45575d',x,5.7,face,17.45,5.9,.32);
  box('#aca28d',x,8.97,face+.05,17.7,.58,.45);
  box('#74838a',x,2.84,face+.18,17.3,.80,.58);
  for(const dx of [-6.3,-2.1,2.1,6.3]){
    box('#3a414b',x+dx,6.40,face+.24,3.81,2.35,.14);
    box('#d1b28b',x+dx,6.42,face+.34,3.45,1.86,.12,'glow');
    box('#4a5d64',x+dx,6.42,face+.44,.19,2.11,.10);
  }
  for(const dx of [-7.88,-3.92,0,3.92,7.88]){
    box('#c09c78',x+dx,y-2.19,face+.29,.27,3.4,.36);
    beam('#697b7d',[x+dx,1.12,face+.17],[x+dx+1.38,3.04,face+.17],.21);
  }
}

function southernBreakwater({ quad, tri }, site) {
  const width=42, start=site.x-18, z=site.z+17.25;
  const dry=['#89939b','#a0a6a5','#7f8a90','#b5aaa0'];
  const sections=Array.from({length:19},(_,i)=>{
    const x=start+i*width/18, wave=Math.sin(i*2.41), end=i<2||i>16;
    const shoulder=z+(end?-2:0)+wave*.45;
    return [[x,.88,shoulder-1.6],[x,1.17+wave*.18,shoulder],
      [x+.41,.28,shoulder+1.62+wave*.42],[x,-.51,shoulder+2.53+wave*.5],
      [x,-1.22,shoulder+3.61]];
  });
  for(let i=1;i<sections.length;i++){
    const a=sections[i-1], b=sections[i];
    quad('#a6a298',a[0],b[0],b[1],a[1]);
    tri(dry[i%4],a[1],b[1],a[2]);tri(dry[(i+1)%4],b[1],b[2],a[2]);
    quad('#475d61',a[2],b[2],b[3],a[3]);
    quad(i%4===0?'#95b3ad':'#657e7f',a[3],b[3],b[4],a[4]);
  }
}

// Six long profiles with staggered faults form the shore, cliff face, pitched
// ridge and lee slope. Wind-cut notches and ochre seams end at each fault.
function headland({tri}, x, z, halfWidth, depth, height, phase, far) {
  const skyline=[0,.20,.25,.48,.54,.73,.71,.94,1,.74,.70,.76,.65,.43,.46,.25,.13,0];
  const palette=far?['#687a82','#677985','#798a91','#647682','#71838d']:
    ['#605f63','#67686b','#76767a','#5c6268','#71757b'];
  const warm=far?'#7b8587':'#9c8274';
  const profiles=skyline.map((v,i)=>{
    const u=i/(skyline.length-1);
    const profile=phase>1.9?skyline[skyline.length-1-i]:v;
    const crown=height*(.035+.95*profile+Math.sin(i*.95+phase)*.045);
    const fault=(i%5===0?.28:Math.sin(i*2.2+phase)*.14);
    const xx=x+halfWidth*(2*u-1),front=z+depth*(.71+.24*Math.sin(u*8+phase)+fault);
    return [
      [xx,-1.25,front+depth*.29],
      [xx+.4,crown*.12,front+depth*.09],
      [xx,crown*(.34+.09*Math.sin(i*.8+phase)),front+depth*.02],
      [xx+.4,crown*(.41+.09*Math.sin(i*.8+phase)),front-depth*.04],
      [xx-.3,crown*.74,front-depth*(.11+fault*.8)],
      [xx+.4,crown,front-depth*(.43+fault)],
      [xx-.35,crown*.75,front-depth*.95],
      [xx,-1.5,front-depth*1.75]
    ];
  });
  for(let i=1;i<profiles.length;i++){
    const a=profiles[i-1],b=profiles[i];
    for(let k=0;k<a.length-1;k++){
      const v=(i*3+Math.floor(i/3)+k)%palette.length;
      const color=k===0?'#4e6067':k===2&&i%7<5?warm:k===5?'#839294':palette[v];
      tri(color,a[k],b[k],a[k+1]);
      tri(k===2||k===5?color:palette[(v+1)%palette.length],b[k],b[k+1],a[k+1]);
    }
  }
}

export function buildAfterlightLifeboatStation(art, mission) {
  const service=mission.sites[3], boat=mission.sites[4];
  boathouse(art,boat);
  southernBreakwater(art,boat);
  serviceDeck(art,service);
  headland(art,-78,-141,48,22,32,.2,true);
  headland(art,9,-160,51,23,48,1.7,true);
  headland(art,75,-133,34,18,37,2.4,false);
  headland(art,126,-83,13,20,25,.6,false);
  headland(art,122,-39,9,13,15,1.8,false);
}
