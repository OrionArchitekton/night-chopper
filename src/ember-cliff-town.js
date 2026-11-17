// The tower and the switchback sit on the village's outer terraces, beyond
// the north flight boundary (z = -91). All elevations are world metres.
const stone = '#bdac90', coping = '#e2d4b5', shade = '#625c53';
const timber = '#6a5540';

function belfry(art, x, z, ground) {
  const base = ground + 12.5;
  art.box(stone, x, ground + 6.25, z, 4.8, 12.5, 4.7, 'sandstone');
  for (const height of [4.1, 8.5, 12.5]) {
    art.box('#a39277', x, ground + height - .18, z, 4.94, .32, 4.88);
    art.box(coping, x, ground + height + .05, z, 5.16, .18, 5.08);
  }
  // Open arches catch the sky, so the belfry still reads when backlit.
  for (const side of [-1, 1]) {
    for (const rear of [-1, 1]) {
      art.box(stone, x + 1.8 * side, base + 1.5, z + 1.76 * rear, .77, 3, .83);
    }
    for (let k = 0; k < 9; k++) {
      const segment = angle => [x + Math.cos(angle) * 1.55, base + 1.18 + Math.sin(angle) * 1.47];
      const a = segment(k * Math.PI / 9), b = segment((k + 1) * Math.PI / 9);
      const front = z + side * 2.17, back = front - side * .66;
      art.quad(coping, [...a,front], [...b,front], [b[0],base+3,front], [a[0],base+3,front]);
      art.quad(shade, [...a,front], [...a,back], [...b,back], [...b,front]);
    }
  }
  const roof = base + 3.1;
  art.box(coping, x, roof, z, 5.25, .32, 5.08);
  const cap = [x, roof+1.9, z];
  const corners = [[-2.19,-2.1],[2.19,-2.1],[2.19,2.1],[-2.19,2.1]];
  for (let i = 0; i < corners.length; i++) {
    const [dx,dz] = corners[i], [bx,bz] = corners[(i+1)%4];
    art.tri('#927154', [x+dx,roof+.19,z+dz], [x+bx,roof+.19,z+bz], cap);
  }
}

function olive(art, x, y, z, scale) {
  const crown = (dx, dy, dz, radius, height, phase) => {
    const ring = [], belt = [], leaf = ['#61715c','#7f8968','#778367','#8c9270','#637561','#7a896c'];
    for (let i = 0; i < 8; i++) {
      const a = phase + i * Math.PI / 4;
      const r = radius * (1 + .14*Math.cos(a*3 + phase));
      ring.push([x+(dx+r*Math.cos(a))*scale,y+(dy+.12*Math.sin(a*2))*scale,z+(dz+r*Math.sin(a)) *scale]);
      belt.push([x+(dx+.67*r*Math.cos(a+.24))*scale,y+(dy+height*.61)*scale,z+(dz+.67*r*Math.sin(a+.24))*scale]);
    }
    const top = [x+dx*scale,y+(dy+height)*scale,z+dz*scale], bottom=[x+dx*scale,y+(dy-.65*height)*scale,z+dz*scale];
    for (let i = 0; i < 8; i++) {
      const j=(i+1)%8;
      art.tri('#495944', bottom, ring[j], ring[i]);
      art.quad(leaf[i%6], ring[i], ring[j], belt[j], belt[i]);
      art.tri(leaf[(i+2)%6], belt[i], belt[j], top);
    }
  };
  art.beam(timber,[x,y,z],[x+.18*scale,y+2.55*scale,z],.31*scale);
  art.beam(timber,[x,y+1.15*scale,z],[x-1.0*scale,y+2.8*scale,z+.34*scale],.20*scale);
  crown(.55,2.85,-.21,1.54,1.01,x);
  crown(-.88,2.65,.31,1.21,.81,z);
}

// Broken courses below each level tie the flat inhabited terraces into the
// rock. The closest toe is clipped to the far side of the playable valley.
function terraceFoot(art, x, y, z, width, depth) {
  const front = z + depth * .5;
  const courses = [[0,0],[.9,-1.1],[.7,-1.5],[1.8,-3.7],[2.3,-4.1],[3.4,-6.8],[5.1,-10.5],[8,-18]];
  const tones = ['#b09b80','#9e8e77','#b09d85','#827c72','#aa9780','#9a8772','#8d8175'];
  const cuts = 13;
  let previous;
  for (let i=0; i<=cuts; i++) {
    const u = i/cuts, xx = x + (u-.5)*width;
    const feather = Math.sin(Math.PI * u);
    const fracture = 0.5 + 0.5 * Math.sin(xx*.8 + z*.31);
    const row = courses.map(([offset,h],k) => [
      xx + (u-.5)*offset*.45,
      y + h + (k===0 ? -.19 : .26 * fracture),
      Math.min(-92.0, front + .08 + offset*(.62+.38*fracture)*feather)
    ]);
    if (previous) {
      for(let k=0;k<tones.length;k++)
        art.quad(tones[k],previous[k],row[k],row[k+1],previous[k+1],'sandstone');
    }
    previous=row;
  }
}

export function buildCliffTown(art) {
  // A fieldstone retaining wall follows the dogleg above the lower rooftops.
  const rise = 5.9, low = [5,3.6,-98], mid = [22,6.4,-104], high = [11,9.5,-115];
  for (const [start,end] of [[low,mid],[mid,high]]) {
    const dx=end[0]-start[0], dz=end[2]-start[2], length=Math.hypot(dx,dz);
    const nx=-dz/length*1.72, nz=dx/length*1.72;
    const side = (p,sign) => [p[0]+sign*nx,p[1],p[2]+sign*nz];
    const floor = p=>[p[0],p[1]-rise,p[2]];
    const a=side(start,1), b=side(end,1), c=side(end,-1), e=side(start,-1);
    art.quad('#b8a080',a,b,c,e,'sandstone');
    art.quad('#88735b',a,floor(a),floor(b),b,'sandstone');
    art.quad('#9d8465',c,floor(c),floor(e),e,'sandstone');
    for (let i=0;i<7;i++) {
      const t=i/7, x=a[0]+(b[0]-a[0])*t, y=a[1]+(b[1]-a[1])*t, z=a[2]+(b[2]-a[2])*t;
      art.box(coping,x,y+.36,z,.38,.74,.46);
    }
  }
  art.box('#a08b72',9,2.5,-117,18,14,12,'sandstone');
  art.box(coping,9,9.45,-117,18.2,.35,12.2);
  for (const [x,y,z,width,depth] of [[9,9.6,-117,18.4,12.3],[-66,5,-106.7,34.3,15.1],[-76,13,-120.7,34.3,15.1],[37,3.6,-102.7,34.3,15.1]]) {
    terraceFoot(art,x,y,z,width,depth);
  }
  belfry(art,11,-118,9.6);
  for (const [x,y,z,s] of [[2,9.6,-115,.95],[5,9.6,-120,1.1],[-80,13,-117,.91],[-60,5,-99,.93],
    [-53,5,-101,1.16],[49,3.6,-98,1.03],[47,3.6,-99,.80],[40,3.6,-104,.91]]) olive(art,x,y,z,s);
}

// The drying terraces step up from the lip behind Rescue 03. Open galleries
// reveal their depth while the belfry and the aqueduct stay visible either side.
export function buildDryingTerraces(art) {
  for (const [x, z, floor, width] of [[-17,-98,5.2,13],[-11,-107,10.5,15],[-18,-117,16,11]]) {
    const front = z + 3.6;
    const roof = floor + 3.4;
    art.box('#a98265',x,floor/2-1,z,width+2,floor+2,9,'sandstone');
    terraceFoot(art,x,floor,z,width+2,9);
    art.box('#c4a88b',x,floor+1.6,z-.7,width,3.2,4.5);
    art.box('#d6be98',x,roof+.10,z-.6,width+.45,.4,5.1);
    const rim = width/2-.45;
    for (const side of [-1,1]) {
      art.box('#af8e72',x+side*rim,roof+.48,z-.6,.34,.5,4.8);
      art.box('#544c41',x+side*width*.27,floor+1.13,z+1.61,1.05,2.24,.15);
    }
    // A shaded veranda in front of a solid upper storey. Timber rail and the
    // alternating lengths of sun-bleached cloth show individual dwelling scale.
    art.box('#9b8064',x,floor+.16,front-.82,width+.9,.32,3.55);
    art.box('#715d4a',x,roof-.48,front+.39,width+.5,.25,.28);
    for(const u of [-rim,0,rim]) art.box('#715849',x+u,floor+1.62,front+.33,.22,2.93,.22);
    for(const side of [-1,1]){
      const xa=x+(side<0?-rim-.25:.09), xb=x+(side<0?-.12:rim+.25);
      const lip=front+.47+(side<0?.22:0);
      art.quad(side<0?'#a46148':'#cfb88e',[xa,roof+.09,z+1.64],[xb,roof+.09,z+1.64],
        [xb,roof-.30,lip],[xa,roof-.30,lip]);
      art.box('#b69c78',(xa+xb)*.5,floor+.90,lip-.12,xb-xa,.13,.14);
    }
  }
}
