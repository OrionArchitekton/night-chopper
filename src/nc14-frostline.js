import { getMapLayout } from './map-layouts.js';

// Frostline is a working railway through a mica-schist cut. All geometry is
// static and goes into the environment's existing vertex-colour batches.
function railBed(art, x, from, to, y) {
  // Leave the existing steel heads and white ties exposed above the ballast.
  const shoulder = 2.22, crown = 1.72;
  art.quad('#655e61', [x-crown,y+.018,from], [x-crown,y+.018,to],
    [x+crown,y+.018,to], [x+crown,y+.018,from]);
  for (const side of [-1, 1]) {
    const a = x + side * crown, b = x + side * shoulder;
    art.quad('#454851', [a,y+.018,from], [b,y-.18,from], [b,y-.18,to], [a,y+.018,to]);
    // The original ties are four metres apart. Recess the dark sleepers
    // below the rail head and use the same continuous gauge through stations.
    for (let z = from + 4; z < to - .5; z += 4) {
      art.quad('#3e4147', [x,y+.036,z-.15], [x,y+.036,z+.15],
        [a,y+.036,z+.15], [a,y+.036,z-.15]);
    }
  }
}

function plateGirder(art, x, crossing, deck) {
  // Two underslung girders span the road. There is no crossbar above the
  // moving passenger and no new support in either the road or the train lane.
  const start = crossing - 10.5, end = crossing + 10.5;
  for (const side of [-1, 1]) {
    const sx = x + side * 2.2;
    art.box('#425462', sx, deck - 1.06, crossing, .32, 1.55, end - start);
    art.box('#8c564a', sx, deck - 1.92, crossing, .55, .18, end - start + .3);
    art.box('#c9875e', sx, deck - .34, crossing, .54, .13, end - start + .3);
    const face = sx + side * .20;
    for (let z = start; z < end - .5; z += 3.5) {
      art.beam('#81959a', [face,deck-1.77,z], [face,deck-.43,z+3.46], .16);
      art.box('#344d5c', face, deck-1.08, z+.08, .15, 1.58, .20);
    }
    for (const z of [start, end]) {
      art.box('#bc8f65', sx, deck - .93, z, .51, .81, 1.4);
      art.box('#3f4a50', sx + side * .27, deck - .93, z, .035, .76, .32);
    }
  }
}

// Field instruments on the two edges of the existing road bridge. Their
// feet and tops stay in the bridge collider and the track stays open above.
function samplingBay(art, x, crossing, roadY) {
  const near = crossing + 2.4, far = crossing - 2.5;
  const base = roadY + .18;
  // A red enclosed logging booth and a pale survey boom face one another.
  // The narrowed waist leaves daylight under the boom at pickup height.
  const booth = x + 13;
  art.box('#343e48',booth,base+.20,near,7.6,.40,1.55);
  art.box('#ab3b31',booth,base+1.36,near,6.8,1.95,1.38);
  art.box('#f4e8d0',booth,base+2.42,near,7.4,.22,1.62);
  for(const z of [near-.70,near+.70]){
    art.box('#37474d',booth-.35,base+1.59,z,4.95,.93,.09);
    for(const dx of [-1.91,-.33,1.25])
      art.box('#efbc7d',booth+dx,base+1.60,z+Math.sign(z-near)*.06,1.36,.67,.07,'glow');
  }
  for(const dx of [9,17.2]) {
    art.box('#354453',x+dx,base+.24,far,2.4,.48,1.37);
    art.beam('#a34d39',[x+dx-.85,base+.48,far],[x+dx,base+3.56,far],.34);
    art.beam('#dba763',[x+dx+.85,base+.48,far],[x+dx,base+3.56,far],.36);
  }
  art.box('#435562',x+13,base+3.61,far,10.8,.36,.47);
  art.box('#e6bb70',x+15.3,base+3.50,far,1.5,.75,.82);
  art.beam('#48515a',[x+15.3,base+3.12,far],[x+15.3,base+.89,far],.12);
  art.box('#72969d',x+15.3,base+.69,far,.88,.4,.8);
}

function instrumentDome(art, x, z) {
  const base = 7.05, radius = 3.25;
  art.box('#355568', x, base-.50, z, 6.45, .96, 6.4);
  const rings = [[0,1],[1.5,.86],[2.52,.53]].map(([h,r], row) =>
    Array.from({length:10}, (_, i) => {
      const angle = -(i + (row % 2) * .5) * Math.PI / 5;
      return [x + Math.cos(angle)*radius*r, base+h, z + Math.sin(angle)*radius*r];
    }));
  const enamel = ['#d1e1df','#eceddf','#b7cbd2','#f6f2de','#d6e2e1'];
  for (let i = 0; i < 10; i++) {
    const j = (i+1) % 10;
    for (let band = 0; band < 2; band++) {
      const lower = rings[band], upper = rings[band+1];
      // Stagger the triangular panels, as on a weather radome.
      const k = band === 0 ? i : j;
      art.tri(enamel[(i+band)%5], lower[i], lower[j], upper[k]);
      art.tri(enamel[(i+3+band)%5], lower[band === 0 ? j : i], upper[j], upper[i]);
      art.beam('#79939a', lower[i], upper[k], .036, 'solid', 'high');
    }
    art.tri(enamel[i%5], rings[2][i], rings[2][j], [x,base+3.07,z]);
  }
}

function fieldLaboratory(art, railX, z) {
  const x = railX + 16;
  // The lab is anchored between the quay and the east station gallery.
  // Its roof, instruments and gantry stay beneath the flight deck.
  art.box('#425767', x, 3.65, z, 18, .72, 12.5);
  for (const dx of [-7.7, .8, 7.7]) for (const dz of [-4.9, 4.9]) {
    art.box('#42505b', x+dx, 1.24, z+dz, .75, 4.1, .75);
    art.box('#8a979c', x+dx, -.13, z+dz, 1.32, .86, 1.32);
  }
  for (const dz of [-4.9,4.9]) {
    art.beam('#607581',[x-7.7,-.25,z+dz],[x+.8,3.39,z+dz],.37);
    art.beam('#607581',[x+.8,3.39,z+dz],[x+7.7,-.25,z+dz],.37);
  }
  // Occupied longhouse, two offset gables, a glass observation band and a
  // snow-free solar array. Rust red and warm light distinguish it from the ice.
  const labX = x - 3.1;
  art.box('#ad5545', labX, 6.0, z, 10.3, 4.08, 8.75);
  art.box('#87483e', labX, 4.47, z, 10.42, .92, 8.90);
  const ridge = [labX-1.35, 9.66];
  for (const side of [-1,1]) {
    const end = labX+side*5.54;
    const roof = side < 0 ? '#e1e8e4' : '#bd6551';
    art.quad(roof, [ridge[0],ridge[1],z-4.76], [end,8.18,z-4.76],
      [end,8.18,z+4.76], [ridge[0],ridge[1],z+4.76]);
    art.box('#d9dad1', end, 8.13, z, .19, .27, 9.52);
  }
  for (const dz of [-4.38,4.38]) {
    art.tri('#a65549',[ridge[0],9.63,z+dz],[labX-5.15,8.01,z+dz],[labX+5.15,8.01,z+dz]);
  }
  for (let i=0;i<4;i++) {
    const front = labX-3.75+i*2.16;
    art.box('#513f3c',front,6.52,z+4.40,1.91,1.56,.10);
    art.box(i===3?'#a1c1c2':'#f1c294',front,6.54,z+4.48,1.52,1.17,.05,'glow');
    art.box('#b7c3bd',labX-5.18,6.48,z-3.28+i*2.11,.11,1.49,1.65);
    art.box('#81a7ad',labX-5.25,6.50,z-3.28+i*2.11,.06,1.13,1.31,'wet');
  }
  // The far half houses the instrument drum. A short glazed passage
  // physically joins it to the longhouse.
  art.box('#507582',x+3.08,5.10,z,2.50,2.20,2.83);
  art.box('#9f5146',x+5.65,5.27,z,6.15,2.52,6.15);
  instrumentDome(art,x+5.65,z);
  const roofY = u => 9.66 - (u + 1.35) * 1.48 / 6.89 + .047;
  for (const dz of [-1.55,1.55]) {
    for (const dx of [1.10,3.35]) {
      const u = dx-.96, v=dx+.96;
      art.quad('#304c60',[labX+u,roofY(u),z+dz-1.35],[labX+v,roofY(v),z+dz-1.35],
        [labX+v,roofY(v),z+dz+1.35],[labX+u,roofY(u),z+dz+1.35],'wet');
    }
  }
  // The enclosed stair descends out from the existing elevated gallery.
  const gallery = railX+5.9, low = labX-5.14;
  art.beam('#536d75',[gallery,9.11,z],[low,5.18,z],.48,'solid','all',2.65);
  for (let i=0; i<8; i++) {
    const t = i/7;
    art.box('#a4aaa4',gallery+(low-gallery)*t, 9.14-3.88*t,z, .42,.16,2.73);
  }
  for (const side of [-1,1]) {
    const sz = z+side*1.33;
    art.beam('#cfab7a',[gallery,10.07,sz],[low,6.16,sz],.12);
  }
  art.box('#536069',low-.07,5.95,z,.12,2.74,1.91);
}

// One continuous slope, with shelves and a snow cornice inferred from the same
// survey sections. Near faces stay steep to give the rail its excavated profile.
function cutting(art, x, side, sections) {
  const face = sections.map(([z,offset,h,width],i) => {
    const at = (dx,y,dz=0) => [x+side*(offset+dx),y,z+dz];
    return {
      toe:at(0,-1), seam:at(.67,h*.31), ice:at(.85,h*.43),
      brow:at(1.47,h*.74), rim:at(1.69,h*.83),
      crest:at(3.8+(i%3)*.6,h), apron:at(width,-1)
    };
  });
  const stone=['#486375','#617580','#465968','#576d78','#788992'];
  for (let i=0;i<face.length-1;i++) {
    const a=face[i], b=face[i+1];
    art.quad(stone[(i+2)%5],a.toe,b.toe,b.seam,a.seam);
    art.quad('#6e96a3',a.seam,b.seam,b.ice,a.ice,'wet');
    art.tri(stone[i%5],a.ice,b.ice,a.brow);
    art.tri(stone[(i+1)%5],a.brow,b.ice,b.brow);
    art.quad('#9cbfc8',a.brow,b.brow,b.rim,a.rim);
    art.quad(i%2?'#e0e7e3':'#c8d9db',a.rim,b.rim,b.crest,a.crest);
    art.tri('#acbec7',a.crest,b.crest,a.apron);
    art.tri(i%2?'#899fae':'#9bafba',b.crest,b.apron,a.apron);
    if(i%3===1) art.tri('#c2dbdf',a.brow,b.rim,b.seam,'wet','high');
  }
}

function foothills(art, x) {
  // A lower ridge in front of the existing high peaks. The offset folded
  // spurs cast broad alternating light and dark faces down to the valley.
  const heights = [19,32,25,34,21,27,19,34,24,17,28,22,42,31,25,34,28,19,29];
  const sections = heights.map((h,i) => {
    const u=x-163+i*17.4;
    const near = -93 - (i*5%8);
    const high = [u,h,near-20-(i*3%7)];
    const spur = [u-3+(i%3)*2,h*(.38+.1*(i%3)),near-5];
    const foot = [u+5,-2,near+3.7];
    return {high,spur,foot,back:[u,0,near-40]};
  });
  for (let i=0; i<sections.length-1; i++) {
    const a=sections[i], b=sections[i+1];
    art.quad('#829aa9',a.high,b.high,b.back,a.back);
    art.tri('#73909f',a.foot,b.foot,a.spur);
    art.tri('#566f81',a.spur,b.foot,b.spur);
    art.tri(i%2?'#b0c4ce':'#c4d5db',a.spur,b.spur,b.high);
    const snowline = a.spur.map((n,axis) => n*.52 + a.high[axis]*.48);
    art.tri(i%3?'#98aebb':'#c4d4d9',a.spur,b.high,snowline);
    art.tri('#d5e1e1',snowline,b.high,a.high);
  }
}

export function buildFrostlineRail(art, world, mission, rail) {
  const train = mission.sites.find(site => site.platform?.type === 'train');
  const [start, end] = train.platform.path;
  const x = (start.x + end.x) / 2;
  const south = Math.max(start.z,end.z), north = Math.min(start.z,end.z);
  // Extend the passenger's route to both ends of the existing station deck.
  railBed(art,x,rail.z-rail.length/2,rail.z+rail.length/2,rail.y);
  const bridge = getMapLayout(mission.mapKind,mission.base).roads.find(road => road.bridge
    && road.axis==='x' && Math.abs(x-road.x)<=road.length/2);
  if (bridge) {
    plateGirder(art,x,bridge.z,rail.y);
    samplingBay(art,x,bridge.z,bridge.y);
  }
  fieldLaboratory(art,x,Math.max(...rail.stations));
  cutting(art,x,1,[
    [north-3,8.8,1.8,6.5], [north+5,8.3,7.4,6.9], [north+11,6.7,10.3,8.4],
    [north+18,6.3,8.2,18], [north+24,7.1,12.5,15], [north+31,6.8,9.8,14],
    [north+37,8.1,11.2,13], [north+44,8.4,6.7,17], [north+51,10,7.0,13],
    [north+59,11.7,4.1,11], [south-43,15.5,1.0,6]
  ]);
  cutting(art,x,-1,[
    [north+3,8.6,1.1,5],[north+9,7.7,5.9,8],[north+16,7.6,6.7,7],
    [north+22,8.1,4.3,6],[north+29,8.5,6.5,7],[north+35,9.1,3.6,8],[north+44,10.5,1.1,7]
  ]);
  foothills(art,x);
}
