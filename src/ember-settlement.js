// Modules here sit on the north terraces beyond the playable boundary or
// dress the existing conveyor footprint. Neither introduces new collision.
const tau = Math.PI * 2;

function arch(art,x,y,z,r,depth,wall) {
  // An open arch. A dark return on each curved soffit reads from a moving camera.
  const thick=.29, segments=7;
  function curve(i,radius,offset){
    const a=i*Math.PI/segments;
    return [x+Math.cos(a)*radius,y+Math.sin(a)*radius,z+offset];
  }
  for(let i=0;i<segments;i++){
    const j=i+1;
    art.quad(i===3?'#d3b18a':wall,curve(i,r,0),curve(i,r+thick,0),curve(j,r+thick,0),curve(j,r,0));
    art.quad('#856f5a',curve(i,r,-depth),curve(i,r,0),curve(j,r,0),curve(j,r,-depth));
  }
  for(const side of [-1,1])art.box(wall,x+side*(r+thick/2),y-.87,z-depth/2,thick,1.74,depth);
}

function roofDome(art,x,y,z,r){
  const stages=[[r,0],[r, .28],[r*.89,.74],[r*.62,1.24],[r*.21,1.68],[0,1.87]];
  const count=12;
  for(let i=0;i<count;i++){
    const a=tau*i/count,b=tau*(i+1)/count;
    for(let j=1;j<stages.length;j++){
      const [r0,h0]=stages[j-1],[r1,h1]=stages[j];
      const corner=(angle,rad,elev)=>[x+Math.cos(angle)*rad,y+elev,z+Math.sin(angle)*rad];
      art.quad(i%4===0?'#426c65':'#587f73',corner(a,r0,h0),corner(b,r0,h0),corner(b,r1,h1),corner(a,r1,h1));
    }
  }
}
export function terraceDetails(art,x,z,y,width) {
  const front=z+4.9, tone='#a28062';
  // Worn courses, splayed feet and stairs tie the town to the rock instead
  // of resting rows of boxes on the hillside.
  for (const side of [-1,1]){
    const outside=x+side*width;
    art.quad('#a17c59',[outside-side*1.6,y-.12,front],[outside,y-.12,front],
      [outside+side*2.1,y-8.4,front+2.8],[outside-side*2.8,y-8.4,front+2.8],'sandstone');
  }
  for(let k=0;k<7;k++){
    const xx=x-width+2.1+k*(2*width-4.2)/6;
    art.quad(tone,[xx-.7,y-8.0,front+1.9],[xx+.7,y-8.0,front+1.9],
      [xx+.42,y-.48,front+.01],[xx-.42,y-.48,front+.01],'sandstone');
  }
  for(let i=0;i<13;i++){
    const xx=x+width-3.1-i*.47, h=y-.42-i*.26;
    art.box(i%2?'#a88969':'#ad9575',xx,h-1.75,front+1,.5,3.5,1.9);
  }
  art.box('#7b6956',x-1.5,y-1.8,front+.01,8.8,2.6,.18);
  for(const dx of [-4.35,-2.45,-.55,1.35])arch(art,x+dx,y-2.0,front+.22,.73,.45,'#d4b68f');
}

export function northernLookout(art){
  const x=-64,z=-119,base=14;
  const tower='#b48c63',trim='#d4bd98',dark='#51473c';
  art.box(tower,x,base+8.5,z,5.7,17.0,5.9,'sandstone');
  // The inset upper loggia is open on four sides with a projecting cornice.
  for (const h of [4.5,13.8,17.0])art.box(trim,x,base+h,z,6.12,.42,6.3);
  const top=base+17.25;
  for(const dx of [-2.2,2.2])for(const dz of [-2.15,2.15])
    art.box('#b49472',x+dx,top+1.76,z+dz,.68,3.5,.68);
  art.box(dark,x,top+3.75,z,5.7,.35,5.8);
  art.box(trim,x,top+4.04,z,6.35,.34,6.45);
  roofDome(art,x,top+4.23,z,2.8);
  art.beam('#b38a47',[x,top+5.97,z],[x,top+7,z],.17);
  for(const dx of [-1.20,1.20]){
    art.box(dark,x+dx,base+11.0,z+3.00,.83,2.05,.13);
    art.box(trim,x+dx,base+12.14,z+3.1,1.20,.2,.40);
  }
}

export function oreSpan(art) {
  // This siding fits inside the deck's measured 5.6-7 m envelope. Three
  // piers are visible through the open webs below the travelling belt.
  const x0=-37,x1=45,z=-16;
  for(const side of [-1,1]){
    const zz=z+side*1.74;
    for(const h of [5.65,6.81])art.box('#955f43',4,h,zz,x1-x0,.18,.17);
    const lower=5.70,upper=6.72,count=27,span=(x1-x0)/count;
    for(let i=0;i<count;i++){
      const x=x0+i*span;
      art.beam('#a67b58',[x,lower,zz],[x+span/2,upper,zz],.14);
      art.beam('#845d4a',[x+span/2,upper,zz],[x+span,lower,zz],.14);
      if(i%3===0)art.box('#534e46',x,6.18,zz,0.24,1.16,.23);
    }
  }
  for(const x of [-34,-6,22,44]){
    art.box('#72594a',x,-.1,z,.85,11.4,2.6);
    art.box('#856f5c',x,4.9,z,1.02,1.22,2.8);
  }
}

export function faceMonuments(art,obstacles) {
  // Clad both existing towers inside their authored 24/23 m silhouettes.
  // The foil-faced top reads as the station landmark even high above the rim.
  for(const [x,z,w,d,h] of [[-91,-72,10,11,24],[45,-76,10,10,23]]){
    if(!obstacles.some(s=>s.x===x && s.z===z && s.h===h))continue;
    const baseColor='#ab8d68',cap='#cfb68f',glass='#486368';
    const crown=h-2.55;
    for(const side of [-1,1]){
      art.box(baseColor,x+side*(w/2-.38),h/2+.5,z+d/2+.05,.74,h-1,.47);
      art.box(baseColor,x+w/2+.05,h/2+.5,z+side*(d/2-.38),.48,h-1,.74);
    }
    for(const floor of [4.6,8.3,12.0,15.7,crown]){
      const recessed=floor===crown;
      const windowWidth=recessed?1.9:.83;
      for(const dx of [-2.65,0,2.65]){
        art.box(recessed?glass:'#514b40',x+dx,floor,z+d/2+.10,windowWidth,recessed?2.45:1.65,.15);
        art.box(cap,x+dx,floor-.91,z+d/2+.22,windowWidth+.35,.17,.56);
      }
      art.box('#7a705d',x+w/2+.08,floor,z, .19,recessed?2.45:1.2,d*.66);
    }
    art.box(cap,x,h-.35,z,w+.23,.38,d+.23);
    art.box('#826e53',x,h-.62,z,w+.13,.15,d+.13);
  }
}

export function spanRailings(art, roads) {
  for(const route of roads.segments.filter(s=>s.bridge)){
    const dx=route.x2-route.x1, dz=route.z2-route.z1, length=Math.hypot(dx,dz);
    const at=(t,offset,h)=>[route.x1+dx*t/length-dz*offset/length,h,route.z1+dz*t/length+dx*offset/length];
    const count=Math.ceil(length/3.5);
    for (const side of [-1,1]){
      const offset=side*route.width*.5;
      const top=t=>3.45+3.65*(1-Math.abs(2*t/length-1));
      for (let j=0;j<count;j++){
        const t=j*length/count, next=(j+1)*length/count;
        art.beam('#946f53',at(t,offset,top(t)),at(next,offset,top(next)),.22);
        art.beam('#9b7b5f',at(t,offset,3.44),at(t,offset,top(t)+.02),.16);
        if(j>0 && j<count-1)art.beam('#766657',at(t,offset,3.49),at(next,offset,top(next)),.13);
      }
    }
  }
}
