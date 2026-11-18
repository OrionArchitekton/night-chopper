// Harbor Lights uses metres, +z towards the launch camera. These forms are
// baked into the waterfront's existing color and quality batches.
const iron = '#344957';
const cream = '#d5c9a6';
const cement = '#85938e';
const green = '#447475';
const brick = '#ac644a';
const zinc = '#829c9d';
const lit = '#cba271';

function panel(art, color, x, y, z, w, h, style = 'solid', tier = 'all') {
  art.quad(color, [x-w/2,y-h/2,z], [x+w/2,y-h/2,z],
    [x+w/2,y+h/2,z], [x-w/2,y+h/2,z], style, tier);
}

function streetApron(art, x, z, w, d) {
  art.box('#47595c', x, 1.08, z, w, .05, d);
  for (const edge of [-1, 1]) {
    art.box('#adb099', x+edge*(w/2-.19), 1.12, z, .20, .035, d-.4);
  }
}

// Short wheel guides break the apron into approach lanes. The rear of the
// refrigerated truck is against a shutter; its cab faces the street.
function bayGuides(art, x, z, width, depth) {
  for (const side of [-1,1]) {
    art.box('#aaa184',x+side*width/2,1.137,z,.16,.026,depth);
    art.box('#aaa184',x+side*(width/2-.38),1.138,z+depth/2,.88,.026,.16);
  }
}

function reeferTruck(art, x, z) {
  for (const side of [-1,1]) {
    for (const axle of [-1.46,1.66]) {
      art.box(iron,x+side*.91,1.52,z+axle,.35,.75,.80);
    }
  }
  art.box(iron,x,1.87,z,1.82,.40,5.0);
  art.box('#a2ada1',x,2.89,z-.83,2.13,1.92,3.63);
  art.box(cream,x,3.90,z-.83,2.22,.15,3.73);
  art.box('#b4a988',x,3.31,z+1.08,1.61,.77,.32);
  art.box('#ae7355',x,2.34,z+1.86,1.95,.86,1.67);
  art.box('#3f6167',x,3.04,z+1.71,1.93,.63,1.25,'wet');
  art.box(cream,x,3.43,z+1.71,2.03,.17,1.34);
  panel(art,iron,x,2.32,z+2.71,.87,.35);
}

function loadingBay(art, x, front, w, top) {
  // A roller shutter in its reveal, with a thick hood and rubber dock bumpers.
  panel(art, iron, x, (top+1.24)/2, front, w+.60, top-1.24);
  const shutterH = top-2.30;
  panel(art, '#94a197', x, 1.44+shutterH/2, front+.022, w-.35, shutterH);
  for (let y=2.05; y<top-.75; y+=.62) {
    panel(art, '#657675', x, y, front+.041, w-.35, .12, 'solid', 'high');
  }
  art.box(green, x, top-.08, front+.39, w+.98, .43, 1.05);
  panel(art, lit, x, top-.25, front+.92, w*.6, .10, 'glow', 'high');
  for (const side of [-1,1]) {
    art.box('#38444a', x+side*w*.47, 1.64, front+.25, .34, 1.08, .43);
  }
}

function clerestory(art, x, z, width, depth, baseY, rise) {
  // The northlight is steep on one side and a long metal slope on the other.
  const west=x-width/2, east=x+width/2, peak=west+width*.22, low=baseY, top=low+rise;
  const near=z+depth/2, far=z-depth/2;
  for (const end of [near,far]) {
    art.tri(cream,[west,low,end],[east,low,end],[peak,top,end]);
  }
  art.quad('#537878',[west,low,near],[peak,top,near],[peak,top,far],[west,low,far],'wet');
  art.quad('#97a5a0',[peak,top,near],[east,low,near],[east,low,far],[peak,top,far]);
  art.box(cream,peak,top,z,.16,.13,depth+.1);
  for (const station of [-.32,0,.32]) {
    const end=z+depth*station;
    art.beam(zinc,[west,low+.045,end],[peak,top+.045,end],.11,'solid','high');
  }
}

function ventilation(art, x, z, y, width) {
  art.box(iron,x,y+.34,z,width,.68,1.22);
  art.box(cement,x,y+.72,z,width+.26,.18,1.48);
  for (let u=-width/2+.29; u<width/2-.12; u+=.43) {
    panel(art,zinc,x+u,y+.35,z+.63,.14,.42,'solid','high');
  }
}

// The three originals are city shells on the same eastbound street. Cover
// their emissive grid with an industrial facade, keeping their roof decks,
// collision heights and separation from the road, launch pad and runway.
function dockOffice(art) {
  const x=-60,z=30,front=34.65;
  streetApron(art,x+1,39.4,17.3,7.2);
  for (const dx of [3.36,6.66]) bayGuides(art,x+dx,38.88,2.75,4.02);
  // This rain garden sits inside the street curb, beside the dispatch steps.
  art.box(cement,x-5.2,1.35,40.74,3.98,.50,2.12,'concrete');
  art.box('#47615b',x-5.2,1.65,40.74,3.57,.16,1.74);
  art.box('#9b7964',x,6.23,z,10.24,10.36,9.27,'masonry');
  art.box('#677c78',x,3.30,z,10.31,4.5,9.34,'concrete');
  art.box(cream,x,11.63,z,10.91,.34,9.94,'concrete');
  for (const floor of [6.56,9.12]) {
    panel(art,iron,x,floor,front+.04,9.72,1.91);
    for (let k=0;k<4;k++) {
      panel(art,[lit,'#779595','#628589','#b59c7b'][k],x-3.59+k*2.39,floor,
        front+.07,2.13,1.40,'glow');
    }
    art.box(cream,x,floor-.96,front+.21,10.54,.18,.58);
    for (const side of [-1,1]) {
      art.box('#61898b',x+side*5.15,floor,z,.12,1.38,8.23,'wet');
      art.box(cream,x+side*5.22,floor-.88,z,.29,.15,9.12);
    }
  }
  panel(art,iron,x-.8,3.23,front+.09,2.65,4.25);
  panel(art,'#8caaa0',x-.8,3.97,front+.12,2.06,1.89,'wet');
  panel(art,cream,x-.07,2.82,front+.14,.16,.66);
  art.box('#396b70',x-.78,5.39,front+.71,4.88,.35,1.73);
  art.box(cement,x-.78,1.28,front+1.12,4.31,.40,2.44,'concrete');
  // Stair tower and glazed dispatch lantern make this the street's vertical
  // landmark. Its height stays below normal cruise altitude.
  art.box(iron,x-2.15,12.61,z-.6,4.55,1.87,5.15,'painted-metal');
  panel(art,'#d0a879',x-2.15,12.81,z+2.00,4.10,.83,'glow');
  art.box(zinc,x-2.15,13.76,z-.6,5.22,.38,5.74,'steel');
  ventilation(art,x+2.38,z-2.34,11.66,2.4);
  // Single-storey dispatch wing and a lit public counter at the loading end.
  art.box(green,x+8.1,3.06,z+.8,5.86,4.0,7.45,'concrete');
  art.box(cream,x+8.1,5.19,z+.8,6.22,.29,7.85,'painted-metal');
  panel(art,iron,x+8.20,3.74,z+4.55,4.6,1.38);
  panel(art,lit,x+8.20,3.76,z+4.59,4.13,.88,'glow');
}

function coldStore(art) {
  const x=-24,z=30,front=35.20;
  streetApron(art,x,40.04,25.2,8.43);
  for (const dx of [-3.35,3.35,8.6]) bayGuides(art,x+dx,40.79,3.57,5.72);
  reeferTruck(art,x+3.35,40.4);
  // The main store and its lower extension share a raised loading dock, but
  // step down the roofline toward the street corner.
  art.box(brick,x,5.24,z,13.31,8.38,10.36,'brick');
  art.box('#874e3c',x+8.72,3.94,z+.75,4.25,5.78,8.76,'brick');
  art.box(cement,x+1.82,1.62,front+1.03,18.27,1.06,2.30,'concrete');
  art.box(cream,x+1.82,2.19,front+2.11,18.30,.14,.22);
  for (const dx of [-3.35,3.35,8.6]) loadingBay(art,x+dx,front+.035,dx===8.6?3.35:4.69,dx===8.6?5.54:6.41);
  panel(art,cream,x,8.21,front+.055,12.92,.67);
  art.box('#809798',x,9.61,z,13.76,.29,10.91,'painted-metal');
  art.box('#738783',x+8.72,6.95,z+.75,4.67,.32,9.14,'painted-metal');
  // Paired copper-edged cooling housings show clearly in the flight camera.
  for (const dx of [-3.4,2.7]) {
    art.box(iron,x+dx,10.19,z-.13,4.42,1.02,5.74,'painted-metal');
    art.box('#b7b9a6',x+dx,10.79,z-.13,4.68,.24,6.04,'painted-metal');
    for (const dz of [-1.39,1.23]) {
      const cx=x+dx, cz=z+dz;
      const points=Array.from({length:8},(_,k)=>[cx+1.36*Math.cos(k*Math.PI/4),10.925,cz+1.04*Math.sin(k*Math.PI/4)]);
      for (let k=0;k<8;k++) art.tri('#394c53',[cx,10.925,cz],points[(k+1)%8],points[k]);
      for (const u of [-.55,0,.55]) art.box(zinc,cx+u,10.96,cz,.09,.04,1.62,'solid','high');
    }
  }
  // A painted snow crystal identifies each end of the cold-store fascia.
  for (const dx of [-5.13,5.13]) {
    const cx=x+dx, y=7.41, f=front+.08;
    panel(art,zinc,cx,y,f,.16,1.24);
    for (const slope of [-.55,.55]) {
      art.beam(cream,[cx-.58,y-slope,f],[cx+.58,y+slope,f],.12);
    }
  }
}

function transitShed(art) {
  const x=12,z=30,front=35.80;
  streetApron(art,x+.78,40.59,24.0,7.97);
  bayGuides(art,x-2.82,40.32,3.70,6.25);
  // The mission already planted a street tree outside this shed. Edge its bed
  // and keep the pallet staging ground on the other side of the loading lane.
  art.box(cement,16.25,1.28,40.06,3.43,.33,3.54,'concrete');
  art.box('#43554b',16.25,1.47,40.06,3.04,.10,3.16);
  for (const [cx,cz,h] of [[4.28,40.47,1.48],[6.46,40.47,.98],[4.28,42.55,.80]]) {
    art.box('#7b6956',cx,1.27,cz,1.93,.28,1.76,'timber');
    art.box('#af8c63',cx,1.41+h/2,cz,1.76,h,1.59,'timber');
    art.box('#536265',cx,1.45+h/2,cz,.18,h+.11,1.62,'steel');
  }
  art.box(green,x,4.31,z,11.24,6.51,11.38,'painted-metal');
  art.box('#68857e',x-7.78,3.14,z-.02,4.42,4.16,11.27,'painted-metal');
  art.box(zinc,x-7.78,5.30,z-.02,4.76,.22,11.61,'steel');
  art.box('#c9c4a8',x,7.63,z,11.61,.31,11.91,'painted-metal');
  for (const dx of [-2.82,2.82]) {
    clerestory(art,x+dx,z,5.59,11.67,7.81,2.10);
    loadingBay(art,x+dx,front,3.77,5.16);
  }
  panel(art,cream,x,6.25,front,10.96,.35);
  panel(art,iron,x-7.82,2.69,front,1.76,3.26);
  panel(art,lit,x-7.82,3.28,front+.03,1.15,.70,'glow');
  // Numbered bays are already associated with rescues. The shed uses three
  // painted diagonal slashes instead, repeated on freight-yard stock.
  for (const dx of [-.77,0,.77]) {
    art.beam('#dcaa71',[x+dx-.17,5.48,front+.13],[x+dx+.17,6.0,front+.13],.19);
  }
}

export function buildHarborOffices(art) {
  dockOffice(art);
  coldStore(art);
  transitShed(art);
}

function track(art, points, crossingXs) {
  // A continuous ballast strip follows the turnout. At the road crossings
  // the running rails sit flush with inset timber panels in the asphalt.
  for (let i=1;i<points.length;i++) {
    const [ax,az]=points[i-1], [bx,bz]=points[i];
    const len=Math.hypot(bx-ax,bz-az), dx=(bx-ax)/len, dz=(bz-az)/len;
    const p=(s,u,h)=>[ax+dx*s-dz*u,h,az+dz*s+dx*u];
    const strip=(color,s0,s1,left,right,h, tier='all')=>
      art.quad(color,p(s0,left,h),p(s0,right,h),p(s1,right,h),p(s1,left,h),'solid',tier);
    for (const side of [-1,1]) {
      // Two ribbons per rail give a shaded web and a much lighter running surface.
      strip('#455356',0,len,side*.99-.18,side*.99+.18,1.269);
      strip('#c3c6b6',0,len,side*.99-.09,side*.99+.09,1.281);
    }
    // Keep ballast and sleepers off the existing road surface.
    for (let s=0;s<len;) {
      const end=Math.min(len,s+1.04);
      const mid=(s+end)/2, px=p(mid,0,0)[0];
      if (crossingXs.some(x=>Math.abs(x-px)<3.03)) {
        strip('#717b75',s,end,-1.44,1.44,1.252);
        strip('#465656',s,end,-.82,.82,1.259);
      } else {
        strip('#536264',s,end,-1.76,1.76,1.127);
        strip('#a18c72',s+.10*(end-s),s+.47*(end-s),-1.33,1.33,1.21);
      }
      s=end;
    }
  }
}

function bufferStop(art,x,z,direction) {
  for (const side of [-1,1]) {
    const at=z+side*.98;
    art.beam(iron,[x-direction*.65,1.25,at],[x,2.55,at],.24);
    art.beam(cement,[x+direction*.65,1.25,at],[x,2.55,at],.21);
  }
  art.box('#b38463',x,2.53,z,.45,.43,2.55);
}

function freightWagon(art,x,z,hopper) {
  for (const bogie of [-3.1,3.1]) {
    // The two wheel faces survive at Performance; their steel hubs are High only.
    art.box(iron,x+bogie,1.94,z,2.23,.85,2.23);
    for (const axle of [-.64,.64]) {
      for (const side of [-1,1]) {
        const cx=x+bogie+axle, face=z+side*1.18;
        for (let k=0;k<8;k++) {
          const rim=(n)=>[cx+.51*Math.cos(n*Math.PI/4),1.81+.51*Math.sin(n*Math.PI/4),face];
          art.tri('#465556',[cx,1.81,face],rim(k),rim(k+1));
        }
        art.box('#aaa897',cx,1.81,face+side*.035,.36,.34,.07,'solid','high');
      }
    }
  }
  art.box(iron,x,2.44,z,9.71,.50,2.76);
  art.box('#be9a73',x,2.78,z,9.38,.18,2.71);
  if (hopper) {
    // Sloped tub, coaming and a granular load leave a low, open silhouette.
    for (const side of [-1,1]) {
      const face=z+side*1.42;
      art.quad('#a55d46',[x-3.42,2.88,z+side*.75],[x+3.42,2.88,z+side*.75],
        [x+4.35,4.66,face],[x-4.35,4.66,face]);
      art.box(cream,x,4.69,face,8.81,.15,.19);
      for (const u of [-2.8,0,2.8]) art.beam('#c19071',[x+u*.80,2.92,z+side*.80],[x+u,4.60,face],.15);
    }
    for (const side of [-1,1]) {
      art.quad(brick,[x+side*3.42,2.88,z-.75],[x+side*3.42,2.88,z+.75],
        [x+side*4.35,4.66,z+1.42],[x+side*4.35,4.66,z-1.42]);
    }
    const corners = [[-4.26,-1.34],[4.26,-1.34],[4.26,1.34],[-4.26,1.34]];
    for (let i=0;i<4;i++) {
      const [a,b]=corners[i], [c,d]=corners[(i+1)%4];
      art.tri(i%2?'#64706b':'#737c71',[x+a,4.43,z+b],[x+c,4.43,z+d],[x-.47,5.08,z-.17]);
    }
  } else {
    art.box(green,x,3.93,z,8.78,2.12,2.69);
    art.box(zinc,x,5.09,z,8.99,.21,2.88);
    panel(art,iron,x,3.87,z+1.36,3.23,1.84);
    panel(art,'#82938a',x-.18,3.90,z+1.38,2.47,1.59);
    for (const dx of [-3.77,-2.88,2.85,3.75]) art.box(cement,x+dx,3.92,z,.13,2.17,2.73,'solid','high');
  }
  art.box(iron,x+4.99,2.47,z,.56,.23,.31);
}

function transferPlatform(art,x,z,length,covered) {
  art.box('#647470',x,1.64,z,length,1.13,2.37);
  art.box('#b8b39c',x,2.29,z,length+.25,.20,2.54);
  art.box('#c19869',x,2.39,z+1.18,length-.25,.08,.20);
  if (covered) {
    for (const dx of [-length*.41,0,length*.41]) {
      art.box(iron,x+dx,3.90,z-.69,.29,3.06,.29);
      art.beam(zinc,[x+dx,4.21,z-.67],[x+dx,5.15,z+.86],.17);
    }
    const w=length/2+.28;
    art.quad('#799794',[x-w,5.02,z+1.30],[x+w,5.02,z+1.30],
      [x+w,5.53,z-1.34],[x-w,5.53,z-1.34]);
    art.box(cream,x,5.01,z+1.32,length+.70,.20,.20);
  }
}

export function buildHarborFreightYard(art) {
  // This is a dock siding, independent of the train mechanics in other maps.
  // Both streets at x66 and x92 remain level crossings. Buffer stops end the
  // rails on solid land before either a road or the waterfront edge.
  const mainZ=-13.57, sidingZ=-17.85, crossings=[66,92];
  track(art,[[38,mainZ],[98,mainZ]],crossings);
  track(art,[[50.2,mainZ],[54.1,-14.21],[61.2,-17.25],[64,sidingZ],[98,sidingZ]],crossings);
  // Visible switch blades and a hand throw make the junction readable from above.
  art.beam('#b7bba8',[50.45,1.316,mainZ-.82],[56.17,1.316,-15.52],.16);
  art.box(iron,53.3,1.38,-16.63,1.15,.28,1.13);
  art.beam('#cfaa77',[53.3,1.43,-16.63],[53.72,2.29,-16.60],.15);
  bufferStop(art,38.6,mainZ,-1);
  bufferStop(art,97.25,mainZ,1);
  bufferStop(art,97.25,sidingZ,1);
  transferPlatform(art,47.2,-11.42,13.3,false);
  transferPlatform(art,79.3,-20.00,17.9,true);
  for (const x of [42,44.4]) {
    art.box('#a27b55',x,3.08,-11.34,2.04,1.35,1.39);
    art.box(iron,x,3.09,-11.33,.16,1.39,1.44,'solid','high');
  }
  freightWagon(art,73.48,sidingZ,true);
  freightWagon(art,83.67,sidingZ,false);
}

// Distant grain elevator behind the northern quay: bin heads, headhouse and
// the descending conveyor tie the new rail frontage into the existing skyline.
export function buildHarborElevator(art) {
  const z=-110.8, floor=.86, radius=2.82, top=15.4;
  for (const x of [81,87,93]) {
    for (let k=0;k<12;k++) {
      const point=(i,y)=>[x+radius*Math.cos(i*Math.PI/6),y,z+radius*Math.sin(i*Math.PI/6)];
      art.quad(k%3===0?'#8f9992':'#9ca49a',point(k,floor),point(k,top),point(k+1,top),point(k+1,floor));
      art.tri('#677e80',point(k,top),[x,top+1.47,z],point(k+1,top));
    }
  }
  art.box('#648184',76,11.64,z,5.73,21.56,6.7);
  art.box(cream,76,21.53,z,6.17,.53,7.12);
  panel(art,iron,76,19.72,z+3.37,4.62,1.63);
  for (const dx of [-1.53,0,1.53]) panel(art,'#b8a382',76+dx,19.76,z+3.40,1.10,1.04,'glow');
  art.box(iron,85.5,17.18,z,18.0,.62,1.53);
  art.beam('#a7a996',[94.37,16.99,z],[111,4.17,z+1.7],1.23);
  for (const x of [98,104,109]) {
    const y=16.99-(x-94.37)*.77;
    art.box(iron,x,(y+floor)/2,z+(x-94.37)*.10,.42,y-floor,.63);
  }
}
