// The stock slab and its corner columns carry the rescue pad. The two sheds
// open west to the carrier, with the larger boat bay facing the launch rails.
import { Color } from 'three';
import { landmarkSurface } from './landmark-materials.js';
function boathouse(art, site) {
  const { x, y: roof, z } = site;
  const { box, quad, tri, beam } = landmarkSurface(art,'painted-metal');
  const rear = x - 7.14;
  const nose = x - 10.12;
  const floor = 1.34;
  const steel = '#304351', timber = '#a27c5c';
  const north = z - 8.3, divide = z - 1.50, south = z + 8.68;
  const slip = z + 3.53;

  // The opaque stock building starts behind this wall. Nothing spans the
  // mouths between the footings and the eaves, on either graphics preset.
  box('#63544a', rear, 3.88, z, .18, 5.63, 14.64,'timber');
  box('#ada294', (rear+nose)/2, 1.20, z, rear-nose+.54, .28, 16.94,'concrete');
  for (const [lo, hi, paint] of [[north, divide, '#ae895e'], [divide, south, '#d1a476']]) {
    const mid = (lo+hi)/2;
    box('#3e4648', rear-.12, 4.18, mid, .12, 3.22, hi-lo-.71);
    box(paint, rear-.20, 4.51, mid, .09, 2.12, hi-lo-1.18, 'glow');
    box('#5a514a', rear-.28, 4.51, mid+.85, .12, 2.16, .21,'timber');
    box('#756250', rear-.17, 2.43, mid, .12, 1.00, hi-lo-.82,'timber');
  }

  // A low zinc lean-to ends against the taller, red gable. The gable has
  // open sky under its pitched lip instead of a triangular painted face.
  const sheds = [
    { mouth: nose+.60, lo: north-.29, hi: divide+.17, eave: 4.48, crest: 5.94,
      peak: divide+.17, colors: ['#758b91'] },
    { mouth: nose-.22, lo: divide-.19, hi: south+.34, eave: 4.92, crest: roof-.69,
      peak: slip+.37, colors: ['#b9674b', '#854b40'] }
  ];
  for (const { mouth, lo, hi, eave, crest, peak, colors } of sheds) {
    const ridge = [mouth-.36, crest, peak];
    const outerEdges = [[lo, colors[0]]];
    if (peak < hi) outerEdges.push([hi, colors[1]]);
    for (const [edge, color] of outerEdges) {
      const lip = [mouth, eave, edge], heel = [rear+.8, eave+.04, edge];
      quad(color, lip, heel, [rear+.8, crest+.04, peak], ridge);
      beam('#d9b89a', lip, ridge, .25,'timber');
      beam(steel, lip, heel, .25,'steel');
    }
    beam(steel, ridge, [rear+.80, crest+.04, peak], .28,'steel');
  }

  for (const [edge, top] of [[north, 4.51], [divide, 5.64], [south, 4.91]]) {
    const post = edge === north ? nose+.93 : nose+.12;
    box('#83796a', post, 1.48, edge, 1.03, .74, 1.08,'concrete');
    box(steel, post, (top+floor)/2, edge, .73, top-floor, .77,'steel');
    box('#53616a', (rear+post)/2, top-.11, edge, rear-post+.26, .39, .58,'steel');
    beam(steel,[post,top-1.06,edge],[post+1.1,top-.06,edge],.28,'steel');
  }
  // The collar tie is behind the lip, so a moving pilot sees the dark frame
  // cross the warm inner wall. The bow and keel sit in this open volume.
  box(steel, nose+.38, 4.92, slip, .33, .32, south-divide,'steel');
  beam(timber,[nose+.4,4.98,slip],[nose+.4,6.97,slip+.37],.23,'timber');
  for (const side of [-1,1])
    beam(steel,[nose+.35,4.11,slip+side*4.64],[nose+.35,4.94,slip+side*3.65],.30,'steel');

  // A hauled-out lifeboat with a rising stem, hard chine and cream gunwale.
  const stations = [[nose-.38,.06,2.72], [nose+.38,.83,2.56],
    [nose+1.52,1.16,2.49], [rear-.39,1.12,2.46]];
  for (let i=1;i<stations.length;i++) {
    const [a,wa,ya]=stations[i-1], [b,wb,yb]=stations[i];
    for (const side of [-1,1]) {
      const pa=(h,w)=>[a,h,slip+side*w], pb=(h,w)=>[b,h,slip+side*w];
      quad('#713e36',pa(1.67,wa*.40),pb(1.67,wb*.40),pb(yb-.29,wb),pa(ya-.29,wa));
      quad('#d2764c',pa(ya-.29,wa),pb(yb-.29,wb),pb(yb,wb),pa(ya,wa));
      quad('#dfcaa8',pa(ya,wa),pb(yb,wb),pb(yb,wb*.81),pa(ya,wa*.81));
      quad('#6d716c',pa(ya,wa*.81),pb(yb,wb*.81),pb(yb,0),pa(ya,0));
    }
  }
  box('#c1b9a1', rear-1.02, 2.85, slip, .88, .77, 1.35);
  box('#465764', rear-1.48, 2.90, slip, .07, .43, 1.13);

  // Quieter return elevations wrap around the south corner under the pad.
  // The power district omits its stock six-window gallery on this site.
  const face = z+7.07;
  box('#8a6d5b', x, 4.10, face, 14.84, 5.98, .18,'timber');
  box('#65706e', x, 1.63, face+.12, 14.9, .99, .19,'concrete');
  for (const offset of [-4.8,-1.35,2.1]) {
    box(steel, x+offset, 4.76, face+.14, 2.88, 2.02, .15);
    box('#b69d7e', x+offset, 4.76, face+.23, 2.43, 1.59, .06, 'glow');
  }
  box('#b3a58e',x,6.24,face+.19,14.96,.29,.62);
}

function serviceDeck(art, site) {
  const {box,beam}=landmarkSurface(art,'concrete');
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
    beam('#697b7d',[x+dx,1.12,face+.17],[x+dx+1.38,3.04,face+.17],.21,'steel');
  }
}

function southernBreakwater(art, site) {
  const {quad,tri}=landmarkSurface(art,'stone');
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

// Sculpted coastal basalt headlands with smooth averaged normals and nocturnal stone strata.
function headland(art, x, z, halfWidth, depth, height, phase, far) {
  const skyline=[0,.20,.25,.48,.54,.73,.71,.94,1,.74,.70,.76,.65,.43,.46,.25,.13,0];
  const rawProfiles=skyline.map((v,i)=>{
    const u=i/(skyline.length-1);
    const profile=phase>1.9?skyline[skyline.length-1-i]:v;
    const crown=height*(.035+.95*profile+Math.sin(i*.95+phase)*.045);
    const fault=(i%5===0?.24:Math.sin(i*2.2+phase)*.12);
    const xx=x+halfWidth*(2*u-1),front=z+depth*(.71+.22*Math.sin(u*8+phase)+fault);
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
  const profiles=[];
  for(let i=0;i<rawProfiles.length-1;i++){
    const a=rawProfiles[i],b=rawProfiles[i+1];
    for(let s=0;s<2;s++){
      const t=s*.5;
      profiles.push(a.map((pa,k)=>[pa[0]+(b[k][0]-pa[0])*t,pa[1]+(b[k][1]-pa[1])*t,pa[2]+(b[k][2]-pa[2])*t]));
    }
  }
  profiles.push(rawProfiles[rawProfiles.length-1]);
  const rCount=profiles.length,cCount=profiles[0].length;
  const normals=Array.from({length:rCount},()=>Array.from({length:cCount},()=>[0,0,0]));
  const addN=(ra,ca,rb,cb,rc,cc)=>{
    const a=profiles[ra][ca],b=profiles[rb][cb],c=profiles[rc][cc];
    const ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2];
    const vx=c[0]-a[0],vy=c[1]-a[1],vz=c[2]-a[2];
    let nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx;
    if(ny<0){nx=-nx;ny=-ny;nz=-nz;}
    for(const [r,col] of [[ra,ca],[rb,cb],[rc,cc]]){
      normals[r][col][0]+=nx;normals[r][col][1]+=ny;normals[r][col][2]+=nz;
    }
  };
  for(let i=0;i<rCount-1;i++)for(let k=0;k<cCount-1;k++){
    addN(i,k,i+1,k,i,k+1);
    addN(i+1,k,i+1,k+1,i,k+1);
  }
  for(let i=0;i<rCount;i++)for(let k=0;k<cCount;k++){
    const v=normals[i][k],l=Math.hypot(v[0],v[1],v[2])||1;
    v[0]/=l;v[1]/=l;v[2]/=l;
  }
  const bandHex=far
    ? ['#344956','#3c505d','#4b5c67','#475a66','#536671','#61747e','#4e616c','#354754']
    : ['#364652','#434f59','#5e5859','#4c5761','#55606a','#657078','#4f5b65','#38444e'];
  const bandCol=bandHex.map(h=>new Color(h).toArray());
  const cols=profiles.map((row,i)=>row.map((_,k)=>{
    const g=.90+.18*(.5+.5*Math.sin(i*.65+phase+k*.8));
    return bandCol[k].map(ch=>Math.min(1,ch*g));
  }));
  const emitSmooth=(col,a,b,c,nrms,vCols)=>
    art.smoothTri?art.smoothTri(col,a,b,c,'solid','all',nrms,vCols):art.tri(col,a,b,c);
  for(let i=0;i<rCount-1;i++){
    for(let k=0;k<cCount-1;k++){
      emitSmooth('#55656f',profiles[i][k],profiles[i+1][k],profiles[i][k+1],
        [normals[i][k],normals[i+1][k],normals[i][k+1]],
        [cols[i][k],cols[i+1][k],cols[i][k+1]]);
      emitSmooth('#55656f',profiles[i+1][k],profiles[i+1][k+1],profiles[i][k+1],
        [normals[i+1][k],normals[i+1][k+1],normals[i][k+1]],
        [cols[i+1][k],cols[i+1][k+1],cols[i][k+1]]);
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
