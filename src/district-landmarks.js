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
  // Ribbed dark waterfront pier plinth + stepped promenade deck + illuminated bays
  box('#283744',cx,0.75,z,42,5.3,16.2);
  box('#3b4e5c',cx,3.85,z,41,1.3,15.2);
  box('#c7b8a3',cx,4.62,z,41.6,.36,15.82);
  box('#58e8e6',cx,4.42,z+7.95,39.4,.14,.12,'glow');
  for (let px = cx - 18; px <= cx + 18; px += 6) {
    box('#465a68',px,2.1,z+8.12,1.15,3.8,.32);
    if (Math.abs(px - cx) <= 12) {
      box('#ffd89c',px+3,2.35,z+8.02,3.4,1.15,.12,'glow');
    }
  }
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

function canyonLandmark({ box, beam, quad }) {
  // Suspended Ore-Conveyor Bridge & Crusher Silos across the north gorge rim (z <= -98).
  const z = -104, cx = -18;
  for (const side of [-1, 1]) {
    const px = cx + side * 28;
    box('#5b463d', px, 6.5, z, 7.5, 14, 7.5);
    box('#7c5a46', px, 14.2, z, 8.6, 1.4, 8.6);
    box('#3c4b56', px, 19.5, z, 3.2, 9.2, 3.2);
    box('#ffb46b', px, 24.4, z, .7, .6, .7, 'glow');
    beam('#91664c', [px, 14.5, z - 3.2], [cx, 25.5, z - 3.2], .52);
    beam('#91664c', [px, 14.5, z + 3.2], [cx, 25.5, z + 3.2], .52);
  }
  box('#6d584b', cx, 14.6, z, 62, 1.6, 5.8);
  quad('#46535b', [cx - 28, 15.5, z - 2.2], [cx + 28, 15.5, z - 2.2], [cx + 28, 15.5, z + 2.2], [cx - 28, 15.5, z + 2.2]);
  for (let x = cx - 22; x <= cx + 22; x += 11) {
    box('#b06c48', x, 16.4, z, 2.4, 1.5, 3.2);
    box('#ffc07a', x, 15.2, z + 2.95, 1.8, .35, .1, 'glow', 'high');
  }
}

function snowLandmark({ box, beam, quad, tri }) {
  // Polar Communications Array & Weather Mast anchored into deep concrete ridge plinth.
  const z = -102, cx = 24;
  // Deep stepped concrete foundation plinth extending down to y = -5.4m so no slope gap floats
  box('#394b59', cx, -2.7, z, 20.6, 5.4, 13.4);
  for (let px = cx - 8; px <= cx + 8; px += 4) {
    box('#2d3d4a', px, -2.5, z + 6.75, 1.3, 5.0, .65);
  }
  box('#4c6070', cx, 4.2, z, 18, 8.4, 11);
  box('#cfdce3', cx, 8.8, z, 18.8, .7, 11.6);
  box('#ffb870', cx - 6, 6.2, z + 5.6, 4.2, 1.3, .14, 'glow');
  box('#8ad8ef', cx + 4, 6.2, z + 5.6, 5.6, 1.3, .14, 'glow');
  for (const s of [-1, 1]) {
    beam('#8ba2b0', [cx + s * 4.5, 9.0, z - 1.2], [cx, 27.5, z], .55);
    beam('#8ba2b0', [cx + s * 3.8, 9.0, z + 3.2], [cx, 27.5, z], .42);
    beam('#6d8594', [cx + s * 2.2, 19.6, z + 0.6], [cx + s * 1.3, 21.8, z + 2.3], .28);
  }
  // Structural steel collar + 16-segment concave parabolic radar dish & feedhorn
  const dy = 21.8, dz = z + 2.55, outerR = 3.15, innerR = 1.35, segs = 16;
  box('#5d7483', cx, dy, z + 1.45, 2.6, 2.2, 1.9);
  beam('#7b92a1', [cx, 20.2, z + 0.3], [cx, dy, dz - 0.3], .44);
  for (let i = 0; i < segs; i++) {
    const a0 = (i * Math.PI * 2) / segs;
    const a1 = ((i + 1) * Math.PI * 2) / segs;
    const c0 = Math.cos(a0), s0 = Math.sin(a0);
    const c1 = Math.cos(a1), s1 = Math.sin(a1);
    const apex = [cx, dy, dz - 0.35];
    const mid0 = [cx + c0 * innerR, dy + s0 * innerR, dz + 0.12];
    const mid1 = [cx + c1 * innerR, dy + s1 * innerR, dz + 0.12];
    const rim0 = [cx + c0 * outerR, dy + s0 * outerR, dz + 0.92];
    const rim1 = [cx + c1 * outerR, dy + s1 * outerR, dz + 0.92];
    const dishShade = i % 2 === 0 ? '#dce8ee' : '#c8d8e2';
    tri(dishShade, apex, mid0, mid1);
    quad(dishShade, mid0, rim0, rim1, mid1);
    if (i % 4 === 0) {
      beam('#89a0ae', rim0, [cx, dy, dz + 2.35], .11, 'solid', 'high');
    }
  }
  beam('#4a6170', [cx, dy, dz - 0.3], [cx, dy, dz + 2.45], .22);
  box('#8ef0ff', cx, dy, dz + 2.55, .52, .52, .36, 'glow');
  box('#ff7158', cx, 28.4, z, .65, .75, .65, 'glow', 'high');
}

function rainLandmark({ box, beam, quad }) {
  // Hydroelectric Spillway Weir & Surge Floodgates across the northern channel.
  const z = -102, cx = 12;
  box('#3c5261', cx, 5.2, z, 68, 11.2, 10.5);
  box('#657b88', cx, 11.2, z, 69, .9, 11.2);
  for (let i = -2; i <= 2; i++) {
    const gx = cx + i * 12;
    box('#283c4b', gx, 8.4, z + 4.4, 4.4, 13.5, 2.8);
    box('#91f0dc', gx, 11.8, z + 5.85, 1.6, .45, .14, 'glow');
    if (i < 2) {
      quad('#5da8c4', [gx + 2.4, 9.2, z + 5.3], [gx + 9.6, 9.2, z + 5.3], [gx + 10.2, .2, z + 11.5], [gx + 1.8, .2, z + 11.5], 'wet', 'motion');
    }
  }
  beam('#7b909c', [cx - 32, 14.5, z], [cx + 32, 14.5, z], .45);
}

function wildfireLandmark({ box, beam, quad, tri }) {
  // Elevated Fire-Watch Lookout Tower & Cylindrical Retardant Tanker Silos on the northern bluff.
  const z = -103, cx = -28;
  box('#524842', cx - 12.5, 0.85, z, 15.6, 1.1, 7.6);
  const segs = 16;
  for (const dx of [-16, -9]) {
    const sx = cx + dx;
    const r = 2.65;
    const baseY = 1.35;
    const bandLo = 8.45;
    const bandHi = 9.95;
    const topY = 11.95;
    const apex = [sx, 13.15, z];
    for (let i = 0; i < segs; i++) {
      const a0 = (i * Math.PI * 2) / segs;
      const a1 = ((i + 1) * Math.PI * 2) / segs;
      const x0 = sx + Math.cos(a0) * r, z0 = z + Math.sin(a0) * r;
      const x1 = sx + Math.cos(a1) * r, z1 = z + Math.sin(a1) * r;
      const bx0 = sx + Math.cos(a0) * (r + 0.08), bz0 = z + Math.sin(a0) * (r + 0.08);
      const bx1 = sx + Math.cos(a1) * (r + 0.08), bz1 = z + Math.sin(a1) * (r + 0.08);
      const redTone = i % 2 === 0 ? '#a63e2d' : '#943526';
      quad(redTone, [x0, baseY, z0], [x1, baseY, z1], [x1, bandLo, z1], [x0, bandLo, z0]);
      quad('#e5dac2', [bx0, bandLo, bz0], [bx1, bandLo, bz1], [bx1, bandHi, bz1], [bx0, bandHi, bz0]);
      quad(redTone, [x0, bandHi, z0], [x1, bandHi, z1], [x1, topY, z1], [x0, topY, z0]);
      tri(i % 2 === 0 ? '#b64a36' : '#9e3c2c', apex, [x1, topY, z1], [x0, topY, z0]);
    }
    box('#3d3835', sx, 13.3, z, .75, .38, .75);
  }
  beam('#d2c6ae', [cx - 16, 12.1, z], [cx - 9, 12.1, z], .32);
  beam('#7a8488', [cx - 16, 3.2, z + 2.55], [cx - 9, 3.2, z + 2.55], .28);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    beam('#7c5c48', [cx + sx * 4.4, 1, z + sz * 4.4], [cx + sx * 2.4, 21, z + sz * 2.4], .48);
  }
  box('#463834', cx, 21.6, z, 8.2, 1.1, 8.2);
  box('#c76e42', cx, 23.6, z, 6.6, 3.0, 6.6);
  box('#ffe09e', cx, 23.8, z + 3.35, 5.2, 1.2, .12, 'glow');
  box('#784c3c', cx, 25.6, z, 8.6, .8, 8.6);
  box('#ff6b44', cx, 27.1, z, .55, .65, .55, 'glow', 'high');
}

function glacierLandmark({ box, beam, quad, tri }) {
  // Deep-Core Cryo Research Derrick & Faceted Geodesic Cryo Vault along the northern shelf.
  const z = -103, cx = 22;
  const vx = cx - 14;
  box('#46697a', vx, 4.8, z, 17.6, 9.6, 14.2);
  box('#8ef6ff', vx, 6.4, z + 7.15, 11.4, 1.4, .16, 'glow');
  // 16-segment faceted geodesic cryo dome replacing flat placeholder box (GFX-005 / Section 9)
  const segs = 16;
  const baseR = 6.6;
  const midR = 4.8;
  const baseY = 9.65;
  const midY = 12.65;
  const apex = [vx, 14.45, z];
  for (let i = 0; i < segs; i++) {
    const a0 = (i * Math.PI * 2) / segs;
    const a1 = ((i + 1) * Math.PI * 2) / segs;
    const c0 = Math.cos(a0), s0 = Math.sin(a0);
    const c1 = Math.cos(a1), s1 = Math.sin(a1);
    const b0 = [vx + c0 * baseR, baseY, z + s0 * baseR];
    const b1 = [vx + c1 * baseR, baseY, z + s1 * baseR];
    const m0 = [vx + c0 * midR, midY, z + s0 * midR];
    const m1 = [vx + c1 * midR, midY, z + s1 * midR];
    const domeTone = i % 2 === 0 ? '#a2cbd9' : '#8fbac9';
    quad(domeTone, b0, b1, m1, m0);
    tri(i % 2 === 0 ? '#b2d6e2' : '#9bc5d4', apex, m0, m1);
    if (i % 4 === 0) {
      beam('#597f91', b0, m0, .18);
    }
  }
  const dx = cx + 11;
  box('#395665', dx, 2.8, z, 13, 5.6, 13);
  for (const s of [-1, 1]) {
    beam('#9bbdcf', [dx + s * 3.8, 5.6, z - 3.6], [dx, 26.5, z], .44);
    beam('#9bbdcf', [dx + s * 3.8, 5.6, z + 3.6], [dx, 26.5, z], .44);
  }
  box('#6feaff', dx, 16.5, z, 2.2, 16, 2.2, 'glow', 'high');
  box('#e6fbff', dx, 27.2, z, .75, .8, .75, 'glow');
}

function volcanoLandmark({ box, beam, quad }) {
  // Geothermal Turbine Hall & Hyperboloid Magma Cooling Towers on the outer caldera bench.
  const z = -105, cx = -22;
  box('#2b292e', cx, 4.8, z, 36, 9.6, 13);
  box('#584a48', cx, 10.1, z, 37, .9, 13.6);
  const rings = [
    [10.4, 2.85],
    [13.4, 2.32],
    [16.8, 1.92],
    [19.8, 1.84],
    [22.6, 2.22],
  ];
  const segs = 16;
  for (let t = -1; t <= 1; t++) {
    const sx = cx + t * 10;
    const sz = z - 1.5;
    for (let i = 0; i < segs; i++) {
      const a0 = (i * Math.PI * 2) / segs;
      const a1 = ((i + 1) * Math.PI * 2) / segs;
      const c0 = Math.cos(a0), s0 = Math.sin(a0);
      const c1 = Math.cos(a1), s1 = Math.sin(a1);
      if (i % 2 === 0) {
        beam('#5a5154', [sx + c0 * 3.05, 9.6, sz + s0 * 3.05], [sx + c1 * 2.85, 10.55, sz + s1 * 2.85], .18, 'solid', 'high');
      }
      for (let rIdx = 0; rIdx < rings.length - 1; rIdx++) {
        const [y0, rad0] = rings[rIdx];
        const [y1, rad1] = rings[rIdx + 1];
        const p00 = [sx + c0 * rad0, y0, sz + s0 * rad0];
        const p10 = [sx + c1 * rad0, y0, sz + s1 * rad0];
        const p11 = [sx + c1 * rad1, y1, sz + s1 * rad1];
        const p01 = [sx + c0 * rad1, y1, sz + s0 * rad1];
        const shade = (i + rIdx) % 2 === 0 ? '#433d43' : '#383339';
        quad(shade, p00, p10, p11, p01);
      }
      const [topY, topR] = rings[rings.length - 1];
      const innerR = topR * 0.78;
      quad(
        '#ff853d',
        [sx + c0 * innerR, topY - 0.12, sz + s0 * innerR],
        [sx + c1 * innerR, topY - 0.12, sz + s1 * innerR],
        [sx + c1 * topR, topY + 0.08, sz + s1 * topR],
        [sx + c0 * topR, topY + 0.08, sz + s0 * topR],
        'glow'
      );
    }
    quad('#907a72', [sx - 1.6, 22.8, sz], [sx + 1.6, 22.8, sz], [sx + 3.2, 31.5, sz], [sx - 3.2, 31.5, sz], 'mist', 'motion');
  }
  beam('#9c6850', [cx - 18, 7.2, z + 6.6], [cx + 18, 7.2, z + 6.6], .42);
  box('#ffaa55', cx, 5.8, z + 6.6, 24, .75, .14, 'glow');
}

export function buildDistrictLandmarks(art, world, mission) {
  switch(mission.mapKind){
    case 'harbor': harbor(art,mission); break;
    case 'canal': neon(art); break;
    case 'islands': afterlight(art); break;
    case 'citadel': dawn(art); break;
    case 'canyon': canyonLandmark(art); break;
    case 'snow': snowLandmark(art); break;
    case 'rain': rainLandmark(art); break;
    case 'wildfire': wildfireLandmark(art); break;
    case 'glacier': glacierLandmark(art); break;
    case 'volcano': volcanoLandmark(art); break;
  }
}
