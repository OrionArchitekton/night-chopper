// These landmarks reuse each district's existing opaque/emissive batches. The
// silhouettes sit beyond the north flight limit. The near details fit inside
// the stock rescue building's collider (13.3 m square).
function medicBay({ box, quad }, site) {
  const { x, y, z } = site;
  const face = z + 6.53;
  // Granite piers divide two ambulance doors from the glazed triage entrance.
  for (const [index, dx] of [-4.25, 0, 4.25].entries()) {
    const cx = x + dx;
    box('#603e36', cx, 3.50, face, 3.92, 4.6, .04);
    box(index === 2 ? '#628e98' : '#c9bb9b', cx, 3.30, face+.035, 3.52, 3.88, .025);
    box('#a6d0ca', cx, 4.08, face+.055, 3.19, .93, .018, 'glow');
    box('#4c6468', cx, 3.38, face+.071, .11, 3.66, .014);
    box('#d2a88a', cx, 5.81, face+.032, 4.18, .27, .06);
  }
  // A blue medical plaque reads from above while the painted center of the
  // rescue roof stays free for the game's live beacon and winch.
  const at = (a,b) => [x+4.52+a, y+.047, z+4.52+b];
  quad('#254f70',at(-1.42,-1.42),at(1.42,-1.42),at(1.42,1.42),at(-1.42,1.42));
  const p=(a,b)=>[x+4.52+a,y+.058,z+4.52+b];
  quad('#eadfbe',p(-.21,-.8),p(.21,-.8),p(.21,.8),p(-.21,.8));
  for (const sign of [-1,1]) quad('#eadfbe',p(sign*.21,-.21),p(sign*.8,-.21),p(sign*.8,.21),p(sign*.21,.21));
}

function harbor(art, mission) {
  const { box, beam, quad } = art;
  medicBay(art, mission.sites[0]);
  // Each leaf has an open triangular truss and a suspended counterweight.
  // The open shipping channel extends between the two concrete approaches.
  const z = -98, center = -37;
  for (const side of [-1, 1]) {
    const hinge = center + side * 26, outer = hinge + side * 19;
    const point = (distance,height,edge) => [hinge - side*distance, height, z+edge];
    box('#889995', (outer+hinge)/2, 1.25, z, 22, 7.2, 10.2);
    box('#9eaaa0', (outer+hinge)/2, 5, z, 22.4, .55, 10.55);
    box('#404b52', (outer+hinge)/2, 5.34, z, 21.8, .17, 7.85);
    for (const d of [3,8,13,18]) box('#c1aa74', hinge+side*d, 5.45, z, 2.1,.025,.26);
    quad('#5d6362',point(0,5.56,-3.8),point(12.8,26.3,-3.8),point(12.8,26.3,3.8),point(0,5.56,3.8));
    for (const edge of [-4.12,4.12]) {
      const p=(d,h)=>point(d,h,edge);
      beam('#a85d46',p(-5,5.4),p(-5,18.8),1.35);
      beam('#da805a',p(-9,6.4),p(-5,18.8),.86);
      beam('#b76249',p(-5,18.8),p(12.8,26.9),.83);
      beam('#c77956',p(0,5.6),p(12.8,26.4),.9);
      for (let i=0;i<4;i++){
        const a=i/4, b=(i+1)/4;
        beam('#a95c43',p(12.8*a,5.65+20.7*a),p(-5+17.8*b,18.8+8.1*b),.46);
      }
      box('#544e49', hinge+side*7.4,13.3,z+edge,5.2,5.8,1.74);
      box('#dfc394', hinge+side*7.45,15.1,z+edge,5.24,.64,1.76);
      box('#f0bb7b', hinge,5.91,z+edge,.36,.52,.39,'glow');
    }
    for (const t of [.27,.56,.83]) beam('#8e5747',point(12.8*t,5.40+20.7*t,-4),point(12.8*t,5.40+20.7*t,4),.46);
  }
}

function neon({ box, beam }) {
  const cx=-15, cy=23, z=-101, r=17.2, n=24;
  const circle=(a,rad,depth)=>[cx+Math.cos(a)*rad,cy+Math.sin(a)*rad,z+depth];
  box('#6e6974',cx,1.25,z,41,6.3,15.6);
  box('#ac9e90',cx,4.55,z,41.4,.43,15.82);
  // Rim faces, spokes and hanging cars make the silhouette recognizable
  // against the tower blocks from the west station and canal approaches.
  for(const edge of [-2.8,2.8]){
    for(const sign of [-1,1]){
      beam('#c4b4a5',[cx+sign*9.8,4.73,z+edge*1.65],[cx,cy,z+edge],1.03);
    }
    for(let j=0;j<n;j++){
      const a=j*Math.PI*2/n,b=(j+1)*Math.PI*2/n;
      beam('#bfaaa2',circle(a,r,edge),circle(b,r,edge),.38);
      if(j%2===0){
        beam('#7c939f',circle(a,1,edge),circle(a,r-.3,edge),.19);
        beam('#d9927e',circle(a,r,edge),circle(b,r,edge),.20,'glow','high');
      }
    }
  }
  beam('#d4ac79',[cx,cy,z-3.5],[cx,cy,z+3.5],2.18);
  for (let j=0;j<n;j+=2){
    const a=j*Math.PI*2/n, [x,y]=circle(a,r,0);
    beam('#78949e',circle(a,r,-2.8),circle(a,r,2.8),.35);
    box('#aeb2ad',x,y-.56,z,.19,1.1,.19);
    box('#5c737d',x,y-1.81,z,2.42,1.63,3.10);
    box(j%4?'#deab79':'#92bdb9',x,y-1.51,z,2.51,.66,3.16,'glow');
    box('#c5b2a6',x,y-1.07,z,2.78,.19,3.38);
  }

}

function observatory({ quad, beam, box }, cx, z, radius, yaw) {
  const neck=5.5+radius*.58, n=24;
  const point=(r,y,a)=>[cx+r*Math.cos(a+yaw),y,z+r*Math.sin(a+yaw)];
  const dome=(v,a,scale=1)=>point(radius*Math.cos(v)*scale,neck+radius*Math.sin(v)*scale,a);
  // The two rounded sides end at the open, meridional shutter. The telescope
  // and shadowed interior remain visible through the real slot at high angles.
  for(let i=0;i<n;i++){
    const a=i*2*Math.PI/n,b=(i+1)*2*Math.PI/n;
    const cladding=i%3?'#a7b0ba':'#b6b8b9';
    quad(cladding,point(radius*.89,3,a),point(radius*.89,3,b),point(radius*.89,neck,b),point(radius*.89,neck,a));
    quad('#52616d',point(radius*.92,neck-.45,a),point(radius*.92,neck-.45,b),point(radius*.92,neck,b),point(radius*.92,neck,a));
    if(i===5||i===6||i===17||i===18)continue;
    for(let j=0;j<7;j++){
      const v=j*Math.PI/14, w=(j+1)*Math.PI/14;
      quad(i%5===0?'#8d9eaa':'#cfcebf',dome(v,a),dome(v,b),dome(w,b),dome(w,a));
      if([4,7,16,19].includes(i))beam('#475c71',dome(v,i===4||i===16?b:a),dome(w,i===4||i===16?b:a),.22);
    }
  }
  const barrelStart=point(radius*.15,neck+.3,Math.PI*1.5);
  const barrelEnd=point(radius*.70,neck+radius*.88,Math.PI*.5);
  beam('#3b485a',barrelStart,barrelEnd,radius*.27);
  box('#677a8b',cx,neck-.04,z,radius*.67,.98,radius*.67);
}

function afterlight(art) {
  const { quad,box }=art;
  const stations=[[-83,-110,10.6,-.32],[-54,-105,7.7,.31]];
  const rim=[[-104,-106],[-87,-97],[-72,-100],[-59,-95],[-42,-98],[-29,-108],[-42,-122],[-79,-125],[-100,-118]];
  const top=rim.map(([x,z])=>[x,2.9+(Math.sin(x)*.36),z]);
  const center=[-65,3.24,-109];
  for(let i=0;i<top.length;i++){
    const a=top[i], b=top[(i+1)%top.length], under=p=>[p[0]+(p[0]-center[0])*.08,-2.9,p[2]+(p[2]-center[2])*.08];
    quad(i%2?'#554e59':'#626367',a,b,under(b),under(a));
    art.tri(i%3?'#767976':'#6e7376',center,b,a);
  }
  for(const [x,z,r,angle] of stations)observatory(art,x,z,r,angle);
  box('#556777',-68,4.25,-105,13,3.3,4.2);
  box('#939da1',-68,5.99,-105,13.7,.29,4.63);
  for(const dx of [-4.4,-2.1,.2,2.5,4.8]){
    box('#e4b985',-68+dx,4.77,-102.86,1.20,.82,.08,'glow');
  }
}

function dawn({ box, quad, tri, beam }) {
  // The theater sits at the foot of the western curtain. Horseshoe tiers
  // follow the hillside and wrap the ochre orchestra and its covered stage.
  const x=-59,z=-96, angle=(i)=>Math.PI+(i/20)*Math.PI;
  const point=(r,h,a)=>[x+r*Math.cos(a),h,z+r*Math.sin(a)*.72];
  const stone=['#c4a185','#ab8872','#cfad8a','#b69276'];
  for(let i=0;i<20;i++){
    const a=angle(i), b=angle(i+1), c=(a+b)/2;
    tri('#bda58a',[x,1.96,z],point(12.5,1.96,a),point(12.5,1.96,b));
    for(let row=0;row<9;row++){
      const front=12.5+row*1.78,back=front+1.78,base=2+row*1.1,top=base+1.1;
      const aisle=i%5===2;
      quad(stone[(i+row)%4],point(front,base,a),point(front,base,b),point(front,top,b),point(front,top,a));
      quad(aisle?'#a58370':'#dbb897',point(front,top,a),point(front,top,b),point(back,top,b),point(back,top,a));
      if(aisle)quad('#b89a7e',point(front,top+.03,c-.022),point(front,top+.03,c+.022),point(back,top+.03,c+.022),point(back,top+.03,c-.022));
    }
    const outer=28.52;
    quad('#978370',point(outer,1.9,a),point(outer,1.9,b),point(outer,12.45,b),point(outer,12.45,a));
    if(i%2===0){
      const [ox,,oz]=point(27.9,12,c);
      box('#b79e81',ox,14.6,oz,.86,5.2,1);
      box('#dfc39c',ox,17.28,oz,1.31,.4,1.45);
    }
    beam('#cbb092',point(27.9,17.66,a),point(27.9,17.66,b),.67);
  }
  for(const a of [angle(0),angle(20)]){
    for(let row=0;row<9;row++){
      const front=12.5+row*1.78, back=front+1.78, h=3.10+row*1.10;
      quad('#b4977a',point(front,.6,a),point(back,.6,a),point(back,h,a),point(front,h,a));
    }
  }
  box('#b29479',x,1.58,z+.45,28,2.12,5);
  for(const pos of [-10.5,-6.2,6.2,10.5]){
    box('#c1a383',x+pos,5.60,z-.4,.92,6.28,.95);
    box('#d9bd96',x+pos,8.78,z-.4,1.42,.42,1.48);
  }
  // Split the stage canopy to keep the rising seats visible down the center.
  for(const side of [-1,1]){
    const ax=x+side*8.4;
    box('#aa8d72',ax,9.08,z-.48,7.2,.48,2.06);
    quad('#a65d49',[ax-3.8,9.3,z-1.8],[ax+3.8,9.3,z-1.8],[ax+3.8,8.66,z+2.3],[ax-3.8,8.66,z+2.3]);
  }
}

export function buildDistrictLandmarks(art, world, mission) {
  switch(mission.mapKind){
    case 'harbor': harbor(art,mission); break;
    case 'canal': neon(art); break;
    case 'islands': afterlight(art); break;
    case 'citadel': dawn(art); break;
  }
}
