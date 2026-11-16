// The truck runs north/south on x = 67. The escarpment borders its eastern shoulder.
// All rock above deck height starts outside the flyable rectangle (x <= 107, z >= -91).
const shoulder = [
  // z, foot x, crest height, crest setback, highlight along the bedding
  [-105,114,20,15,0], [-88,112,26,13,2], [-76,117,22,13,1],
  [-61,120,16,15,-1], [-47,113,19,12,1], [-33,110,29,14,2],
  [-19,109,32,12,0], [-9,111,24,11,-2], [4,116,16,16,-1],
  [17,122,11,16,0], [31,117,14,12,2], [45,111,24,14,1],
  [57,109,29,13,-1], [73,114,20,15,0], [89,118,14,17,-2]
];

function stratifiedWall(art) {
  const bands = [
    [0,0,'#514447'], [.23,.36,'#765347'], [.41,.45,'#9a6650'],
    [.46,.54,'#bd8b64'], [.59,.56,'#805744'], [.78,.71,'#ac7050'],
    [.84,.82,'#614b43'], [1,1,'#c09065']
  ];
  const stations = [];
  for (let j=1; j<shoulder.length; j++) {
    const start=shoulder[j-1], end=shoulder[j];
    const count=Math.ceil((end[0]-start[0])/2.8);
    for (let k=0;k<count;k++) {
      const t=k/count;
      stations.push(start.map((v,i)=>v+(end[i]-v)*t));
    }
  }
  stations.push(shoulder.at(-1));
  const rings = stations.map(([z, x, height, setback, fold]) =>
    bands.map(([rise, shift], i) => {
      const joints=Math.sin(z*.33+rise*2.3)*.9+Math.sin(z*.72-rise*1.8)*.34;
      const gully=Math.cos(z*.19+rise*2.4);
      return [x + shift*setback + joints + Math.max(0,gully)*3.4*Math.sin(Math.PI*rise),
        -3+(height+3)*rise + (i>0? fold*Math.sin(Math.PI*rise)+joints*.65+gully*1.2:0),z];
    })
  );
  for (let s=1; s<rings.length; s++) {
    const left=rings[s-1], right=rings[s];
    for (let i=1;i<bands.length;i++) {
      art.quad(bands[i][2],left[i-1],left[i],right[i],right[i-1],'sandstone');
    }
    const top=left.at(-1), next=right.at(-1);
    art.quad('#a98263', top,[top[0]+14,top[1]+1,top[2]],
      [next[0]+14,next[1]+1,next[2]],next);
    // Wedge-shaped rockfalls break the long bands. The shared toe leaves the truck lane clear.
    if (s%4!==1) continue;
    const z=(top[2]+next[2])*.5;
    const toe=[Math.min(left[0][0],right[0][0])-.6,-2,z+2];
    const spur=[(left[4][0]+right[4][0])*.5-1.3,(left[4][1]+right[4][1])*.5,z];
    art.tri('#936b55',toe,left[2],spur,'sandstone');
    art.tri('#664b42',toe,spur,right[2],'sandstone');
    art.tri('#6e554b',left[2],right[2],spur,'sandstone','high');
  }
}

function ridge(art, points, depth, face, cap) {
  // Incised gullies open toward the truck; broad stepped shoulders alternate with narrow ridges.
  const rows=[];
  const bands=[0,.12,.27,.36,.52,.66,.73,.88,1];
  for(let j=1;j<points.length;j++){
    const a=points[j-1],b=points[j];
    const slices=Math.ceil((b[0]-a[0])/4);
    for(let k=0;k<slices+(j===points.length-1?1:0);k++){
      const t=k/slices,x=a[0]+(b[0]-a[0])*t;
      const relief=1.7*Math.sin(x*.36)+2.9*Math.sin(x*.101+depth);
      const crest=a[1]+(b[1]-a[1])*t+relief;
      const back=a[2]+(b[2]-a[2])*t-1.8*Math.sin(x*.21);
      rows.push(bands.map(f=>{
        const taper=Math.sin(Math.PI*f);
        const rib=Math.sin(x*.137+f*2.5)+.49*Math.cos(x*.259-f*3);
        return [x+(Math.sin(x*.27+f)*.9)*taper, -4+(crest+4)*Math.pow(f,.80)+2.9*rib*taper,
          back+depth*(1-f)+(rib*4.1+(f===.66?2.1:0))*taper];
      }));
    }
  }
  for(let j=1;j<rows.length;j++){
    const a=rows[j-1],b=rows[j];
    for(let k=1;k<bands.length;k++){
      const col=(k===4||k===7||a[k][1]-b[k][1]>1.8)?cap:face;
      art.quad(col,a[k-1],a[k],b[k],b[k-1],'sandstone');
    }
  }
}

function serviceCut(art) {
  // An excavated access road doubles back into the gap between the north and south spurs.
  const road=[[110,1,31],[113,2,21],[115,4,11],[116,6,2],[118,7,-2],
    [120,8,1],[122,9,12],[125,10,20],[129,10,21]];
  for (let i=1;i<road.length;i++) {
    const a=road[i-1], b=road[i], dx=b[0]-a[0], dz=b[2]-a[2], len=Math.hypot(dx,dz);
    const edge=(p,k)=>[p[0]-k*dz/len,p[1],p[2]+k*dx/len];
    const l=edge(a,-1.75), r=edge(b,-1.75), s=edge(b,1.75), t=edge(a,1.75);
    art.quad('#ad9270',l,r,s,t);
    for(const [p,q] of [[r,l],[t,s]]) {
      art.quad('#71574b',p,q,[q[0],q[1]-2.3,q[2]],[p[0],p[1]-2.3,p[2]]);
    }
  }
  // The lookout is a scaled timber fire station with an open observation deck.
  const x=127,z=20;
  // A weathered masonry abutment carries the stairs and road head down to the talus.
  art.box('#715948',x,2.65,z,10,12.1,6);
  for(let step=0;step<8;step++){
    art.box('#a48561',x-5.4-step*.48,8.6-step*.41,z+1.8, .55,.48,1.6);
  }
  art.box('#695545',x,8.95,z,10,2.3,5);
  for(const dx of [-2.3,2.3])for(const dz of [-1.8,1.8]){
    art.beam('#80614b',[x+dx,10,z+dz],[x+dx*.74,19.0,z+dz*.74],.45);
    art.beam('#624c44',[x+dx,11,z+dz],[x-dx*.74,17.7,z+dz*.74],.22);
  }
  art.box('#55463f',x,18.6,z,7,.45,5.5);
  art.box('#c8aa84',x,19.6,z,4.9,1.75,3.5);
  art.box('#4f5957',x,20.85,z,4.84,1.1,3.45);
  art.box('#f0bc77',x-2.46,20.83,z, .09,.74,2.84,'glow');
  for(const dz of [-1.3,0,1.3])art.box('#463e39',x-2.54,20.85,z+dz,.13,1.1,.12);
  const roof=(dx,y,dz)=>[x+dx,y,z+dz];
  art.quad('#a05d42',roof(-3,21.25,-2.35),roof(0,23,-2.35),roof(0,23,2.35),roof(-3,21.25,2.35));
  art.quad('#c77e56',roof(0,23,-2.35),roof(3,21.25,-2.35),roof(3,21.25,2.35),roof(0,23,2.35));
  art.beam('#594a40',[x+2,21.3,z],[x+2,25.2,z],.13,'solid','high');
}

export function buildWildfireCanyon(art) {
  ridge(art,[[-200,45,-166],[-143,57,-158],[-98,43,-169],[-59,72,-160],
    [-32,61,-170],[0,80,-168],[34,52,-162],[71,69,-171],[110,51,-160],
    [154,76,-162],[197,49,-169]],33,'#5c6470','#7c7a7d');
  ridge(art,[[-153,11,-126],[-92,24,-134],[-63,16,-126],[-36,34,-134],
    [-8,24,-131],[15,29,-124],[34,19,-128],[59,42,-134],[93,30,-132],
    [115,45,-126],[151,29,-129],[180,33,-132]],22,'#745e59','#8a7468');
  stratifiedWall(art);
  serviceCut(art);
}
