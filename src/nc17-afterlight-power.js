import { buildCarrierWaterfront } from './carrier-pump-art.js';
import { buildAfterlightLifeboatStation } from './afterlight-lifeboat-station.js';

// An offshore generating station ties the separate rescue platforms together.
// Cable profiles, transformers and machine halls are static, batched scenery.
function taper(art, x, z, levels, sides, colors, tier='all') {
  for(let i=1;i<levels.length;i++){
    const ring=(j,k)=>{
      const [y,r]=levels[k], angle=j*Math.PI*2/sides;
      return [x+r*Math.cos(angle),y,z+r*Math.sin(angle)];
    };
    for(let j=0;j<sides;j++){
      art.quad(colors[(i-1)%colors.length],ring(j,i-1),ring(j+1,i-1),ring(j+1,i),ring(j,i),'solid',tier);
    }
  }
}

function gantry(art, x, z) {
  const { box, beam }=art;
  const levels=[[1.1,2.75],[5.3,1.9],[9.4,1.04],[12.55,.63]];
  for(const sx of [-1,1])for(const sz of [-1,1]){
    box('#77655e',x+sx*2.75,1.15,z+sz*2.75,1.46,1.46,1.46);
    for(let i=1;i<levels.length;i++){
      const [lo,r0]=levels[i-1], [hi,r1]=levels[i];
      const a=[x+sx*r0,lo,z+sz*r0],b=[x+sx*r1,hi,z+sz*r1];
      beam('#b29078',a,b,.29);
      beam('#765c5e',a,[x-sx*r1,hi,z+sz*r1],.23);
      beam('#765c5e',a,[x+sx*r1,hi,z-sz*r1],.23);
    }
    beam('#c4a48a',[x+sx*.63,12.55,z+sz*.63],[x+sx*3.15,12.86,z+sz*.66],.3);
    beam('#886f6b',[x+sx*1.04,9.4,z+sz*1.04],[x+sx*3.15,12.86,z+sz*.66],.22);
  }
  for(const dx of [-2.85,0,2.85]){
    taper(art,x+dx,z,[[12.8,.2],[13.03,.55],[13.24,.23],[13.46,.52],[13.81,.17]],6,['#748e91','#c7d6bf']);
  }
}

function feeder(art, towers) {
  for (const [x,z] of towers)gantry(art,x,z);
  for (let pair=1;pair<towers.length;pair++){
    const [a,b]=towers[pair-1], [c,d]=towers[pair];
    for(const dx of [-2.85,0,2.85]){
      const at=t=>[a+(c-a)*t+dx,13.8-11.2*t*(1-t),b+(d-b)*t];
      for(let i=0;i<8;i++)art.beam('#46515c',at(i/8),at((i+1)/8),.12);
    }
  }
}

function turbineHall({ box, quad, tri }, x,z,w,d) {
  box('#7d5149',x,3.77,z,w,5.55,d);
  box('#536069',x,1.6,z,w+.24,1.17,d+.24);
  const left=x-w/2, front=z+d/2+.06, back=z-d/2-.10, bay=w/3;
  for(let i=0;i<3;i++){
    const a=left+i*bay, peak=a+.30, b=a+bay;
    const diagA=[peak,8.22,front], diagB=[b,6.58,front];
    quad('#81949a',diagA,diagB,[b,6.58,back],[peak,8.22,back]);
    quad('#a5d5cb',[a,6.60,front],diagA,[peak,8.22,back],[a,6.60,back],'glow');
    tri('#bd8063',[a,6.52,front],diagA,diagB);
    box('#d0a988',peak,8.2,z,.16,.16,d+.29);
    for(let k=0;k<3;k++){
      const cx=a+(k+.5)*bay/3;
      box('#514244',cx,4.34,front,.92,2.7,.22);
      box(k===1?'#aaced0':'#f4bf83',cx,4.39,front+.14,.71,2.18,.07,'glow');
      box('#916e5c',cx,4.18,front+.20,.79,.15,.10,'solid','high');
    }
    box('#bf9380',a+.10,3.87,front,.44,5.62,.48);
  }
  box('#493e42',x,2.54,front+.2,3.2,2.96,.26);
  box('#aa7d63',x,4.12,front+.48,3.7,.25,1.1);
}

function transformer(art,x,z) {
  const {box,beam}=art;
  box('#9f9792',x,1.32,z,5.9,.49,4.6);
  box('#506768',x,2.88,z,4.28,2.68,2.8);
  for(let j=0;j<9;j++){
    const dx=x-1.85+j*.46;
    for(const dz of [-1.52,1.52])box('#68837d',dx,2.77,z+dz,.15,2.15,.61);
  }
  box('#889992',x,4.29,z,4.65,.3,3.25);
  for(const dx of [-1.35,0,1.35]){
    taper(art,x+dx,z,[[4.4,.2],[4.72,.52],[5,.25],[5.20,.46],[5.42,.2],[5.59,.37],[5.91,.14]],7,['#b9d7ca','#628584']);
  }
  beam('#a77e5d',[x-1.35,5.9,z],[x-1.6,6.2,z+1.9],.15,'solid','high');
}

// Broken riprap falls away from the retaining wall. Its stepped faces
// and submerged apron replace the sheer rectangular shoreline silhouette.
function armoredShore({ quad, tri, box }, x0,x1,z) {
  const sections=[];
  const count=Math.ceil((x1-x0)/2.5);
  for(let i=0;i<=count;i++){
    const x=x0+(x1-x0)*i/count;
    const k=((i*37+11)%17)/17;
    sections.push({
      coping:[x,1.25,z-.24],wall:[x,.36,z+.48],
      block:[x+(k-.5)*.7,.36+.28*k,z+1.72+k*1.31],
      toe:[x-.58*k,-.32+.16*k,z+3.35+k*2.4],end:[x,-1.4,z+4+k*2.8]
    });
  }
  const face=['#695b66','#806d70','#777575','#636773','#8c7c77'];
  for(let i=1;i<sections.length;i++){
    const a=sections[i-1], b=sections[i];
    quad('#9f8d80',a.coping,b.coping,b.wall,a.wall);
    tri(face[i%5],a.wall,b.wall,b.block);
    tri(face[(i+1)%5],a.wall,b.block,a.block);
    tri(face[(i+2)%5],a.block,b.block,a.toe);
    tri(face[(i+3)%5],a.toe,b.block,b.toe);
    quad('#4e5a64',a.toe,b.toe,b.end,a.end);
    if(i%4===1)box('#c9a57d',a.coping[0],1.56,z-.40,.38,.85,.41);
  }
}

function pipeRun({ box, beam }, x0, x1, z) {
  for(const offset of [-.48,.48]) {
    beam('#9a735a',[x0,3.72,z+offset],[x1,3.72,z+offset],.48);
    for(let x=x0+.55;x<x1;x+=2.35)
      box('#cab185',x,3.72,z+offset,.20,.56,.56,'solid','high');
  }
  for(let x=x0+1;x<x1;x+=4.7){
    box('#485461',x,2.43,z,.41,2.36,.46);
    box('#697277',x,3.48,z,.46,.23,1.56);
  }
}

function facade({ box }, site) {
  // The lit gallery hangs under the original roof slab. It never encroaches
  // on the pickup surface, the approach or the survivor silhouette.
  const x=site.x, z=site.z+6.65, h=site.y;
  box('#86594c',x,h*.50,z,12.72,h-.65,.26);
  box('#453e46',x,h*.48,z+.17,11.7,2.52,.17);
  for(let i=0;i<6;i++){
    const cx=x-4.91+i*1.96;
    box(i===2?'#77949a':'#f1c294',cx,h*.49,z+.29,1.42,1.62,.09,'glow');
    box('#ad806b',cx+.84,h*.51,z+.21,.22,h-.95,.33);
  }
  box('#55666a',x,h*.48+1.54,z+.54,12.63,.27,1.19);
}

export function buildAfterlightPower(art, world, mission) {
  buildCarrierWaterfront(art, world, mission);
  buildAfterlightLifeboatStation(art, mission);
  // The feeder follows the southern island shores. It leaves the northern
  // convoy lane and each rooftop's winch/skyhook cylinder clear.
  feeder(art,[[-50,-30],[-5,-45],[33,-38]]);
  turbineHall(art,-68,-34.5,18.4,9);
  turbineHall(art,54,-39.2,13.1,6.3);
  armoredShore(art,-87.8,-46,-24.45);
  armoredShore(art,-31.5,1.5,-34);
  armoredShore(art,28.5,75.5,-32);
  pipeRun(art,-84,-59,-46.8);
  pipeRun(art,36,50,-57.5);
  transformer(art,-81,-44);
  transformer(art,-72.5,-44);
  transformer(art,-63.8,-44);
  for (const site of mission.sites) {
    if (!site.platform && site !== mission.sites[4]) facade(art, site);
  }
  // Repeating warm enamel bands distinguish the paired exhaust stacks from
  // the stock lighthouse. Their profile stays below cruise altitude.
  for(const [x,z] of [[-57.6,-35],[-57.6,-39.4]]){
    taper(art,x,z,[[1,1.29],[3.1,1.29],[8.3,.94],[10.45,.87],[12.4,.79],[13.55,.76],[14.85,.7]],
      12,['#5e5153','#a56854','#c69d83','#a56854','#dbc2a3','#99614c']);
    taper(art,x,z,[[14.87,.76],[14.94,.56],[14.34,.51]],12,['#9f9387','#333943']);
  }
}
