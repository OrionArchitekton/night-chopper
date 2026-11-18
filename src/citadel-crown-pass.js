import { Color } from 'three';
import { landmarkSurface } from './landmark-materials.js';

// Two signal lanterns flank the crest. Their eaves and roof slopes fit inside
// the existing stepped gate colliders. From below, the gallery is open all
// the way through; from above, the copper seams lead up to the ridge finial.
export function gateLantern(art, x, z, west) {
  art=landmarkSurface(art,'painted-metal');
  const crown = west ? 29.7 : 27.2;
  const corners = [[-1,-.62],[-.62,-1],[.62,-1],[1,-.62],[1,.62],[.62,1],[-.62,1],[-1,.62]];
  const ring = (width, depth, y) => corners.map(([u,v]) => [x+u*width/2,y,z+v*depth/2]);
  const skirt = (low, high, colors) => {
    for (let i=0;i<8;i++) {
      const j=(i+1)%8;
      art.quad(colors[i%colors.length],low[i],high[i],high[j],low[j]);
    }
  };

  const sill=ring(6.35,5.95,22.42), posts=ring(5.9,5.5,22.64);
  skirt(sill,posts,['#677c79','#475f60']);
  const lintel=ring(5.9,5.5,25.29), eave=ring(7.02,6.72,25.54);
  skirt(lintel,eave,['#283b45','#394e54']);
  for(const [i,start] of posts.entries()){
    const end=lintel[i];
    art.beam('#394c50',start,end,.34);
    const next=posts[(i+1)%8];
    const midpoint=start.map((v,k)=>(v+next[k])*.5);
    art.beam('#adb9ab',start,next,.13);
    if(i%2===1){
      art.beam('#655449',midpoint,[midpoint[0],25.1,midpoint[2]],.15);
      art.box('#ffcc83',midpoint[0],23.85,midpoint[2],.39,.53,.39,'glow');
    }
  }
  for(const sign of [-1,1]) {
    const face=x+sign*3.32;
    const flag=(u,h)=>[face,h,z+u];
    art.quad('#385c67',flag(-.63,20.85),flag(.63,20.85),flag(.63,13.48),flag(-.63,12.91),'fabric');
    art.quad('#8eacaa',flag(-.46,20.85),flag(-.32,20.85),flag(-.32,13.06),flag(-.46,13.01),'fabric');
    art.box('#c7a575',face,20.95,z,.14,.17,1.62);
  }
  // A dark stone core gives the openings on both faces a readable recess.
  art.box('#3c4650',x,23.93,z,2.15,3.0,1.95,'masonry');
  const shoulder=ring(4.64,4.51,25.88);
  skirt(eave,shoulder,['#688c85','#64847f','#809a89','#415f62']);
  const top=ring(1.65,1.5,crown+.24);
  skirt(shoulder,top,['#365d63','#526e70','#77928a','#547775']);
  for(let i=0;i<8;i++)art.beam('#96a093',shoulder[i],top[i],.085,'solid','high');
  skirt(top,ring(.38,.38,crown+1.22),['#526b70','#8c8b77']);
  if(west){
    art.box('#b4895b',x,crown+1.65,z,.2,1.18,.2);
    art.box('#deb981',x,crown+1.67,z,.74,.13,.13);
  }
}

// The return to the infirmary faces west across the water. This broken
// rock spur is beyond the flight boundary. The low saddle lines up with
// the western winch, keeping sky and water between its marker and the peaks.
export function alpinePass(art) {
  const clamp=(v)=>Math.max(0,Math.min(1,v));
  const smooth=(a,b,v)=>{const t=clamp((v-a)/(b-a));return t*t*(3-2*t);};
  const palette={scree:new Color('#707b68'),grass:new Color('#50684f'),rock:new Color('#75818a'),
    limestone:new Color('#a4aaa3'),snow:new Color('#dde3de')};
  function terrainEmitter(triangles) {
    const vertices=new Map(),key=p=>p.join(',');
    for(const [a,b,c] of triangles){
      const ab=b.map((v,k)=>v-a[k]),ac=c.map((v,k)=>v-a[k]);
      const face=[ab[1]*ac[2]-ab[2]*ac[1],ab[2]*ac[0]-ab[0]*ac[2],ab[0]*ac[1]-ab[1]*ac[0]];
      for(const p of [a,b,c]){
        const k=key(p);let vertex=vertices.get(k);
        if(!vertex){vertex={p,normal:[0,0,0]};vertices.set(k,vertex);}
        for(let axis=0;axis<3;axis++)vertex.normal[axis]+=face[axis];
      }
    }
    for(const vertex of vertices.values()){
      const {p,normal}=vertex,length=Math.hypot(...normal)||1;
      for(let axis=0;axis<3;axis++)normal[axis]/=length;
      // Keep the original winding: the north and west strips face opposite
      // ways. Double-sided shading flips their shared normals consistently.
      const slope=1-Math.abs(normal[1]);
      const patch=clamp(.5+.25*Math.sin(p[0]*.045+p[2]*.018)+.2*Math.cos(p[2]*.061-p[0]*.023));
      const rock=smooth(.12,.58,slope),tint=palette.scree.clone().lerp(palette.rock,rock);
      tint.lerp(palette.grass,(1-rock)*(1-smooth(16,38,p[1]))*(.20+patch*.30));
      tint.lerp(palette.limestone,rock*(.23+patch*.32));
      const snow=smooth(40,63,p[1]+(patch-.5)*8)*(1-smooth(.24,.67,slope)*.86);
      tint.lerp(palette.snow,snow).multiplyScalar(.97+patch*.06);
      vertex.color=tint.toArray();vertex.snow=snow;
    }
    return (a,b,c)=>{
      const surface=[a,b,c].map(p=>vertices.get(key(p)));
      const ab=b.map((v,k)=>v-a[k]),ac=c.map((v,k)=>v-a[k]);
      const face=[ab[1]*ac[2]-ab[2]*ac[1],ab[2]*ac[0]-ab[0]*ac[2],ab[0]*ac[1]-ab[1]*ac[0]];
      const alignment=surface.reduce((sum,v)=>sum+face.reduce((dot,n,k)=>dot+n*v.normal[k],0),0);
      // A few small authored folds have reversed local winding. Preserve
      // their triangles and orient the normal for Three's back-face flip.
      const sign=alignment<0?-1:1;
      art.tri('#ffffff',a,b,c,'solid','all',{
        normals:surface.map(v=>v.normal.map(n=>n*sign)),colors:surface.map(v=>v.color),
        // Only these natural faces receive photographic mineral detail.
        // Continuous snow coverage keeps the existing shelter, trees and
        // pale accumulated snow free of the rock texture's mineral contrast.
        terrain:true,snow:surface.map(v=>v.snow)
      });
    };
  }
  function ridge(points, direction) {
    const along=(s, y, d)=>direction==='west'?[-d,y,s]:[s,y,-d];
    const toe=direction==='west'?114:133;
    // A second, more distant divide closes the sightline over the saddle.
    // Its long, quiet shoulders move much more slowly than the close towers.
    const divide=[[-180,38],[-153,42],[-134,55],[-116,48],[-91,65],[-70,52],
      [-45,69],[-23,53],[-7,45],[14,52],[32,47],[53,61],[76,54],[93,68],
      [117,49],[142,55],[167,44],[186,38]];
    const distantFaces=[];
    for(let i=1;i<divide.length;i++){
      const [a,ha]=divide[i-1],[b,hb]=divide[i], d=213;
      const nearA=along(a-3,ha*.54,d-19),nearB=along(b-3,hb*.54,d-19);
      const topA=along(a,ha,d),topB=along(b,hb,d);
      const toeA=along(a,-4,d-28),toeB=along(b,-4,d-28);
      distantFaces.push([toeA,nearA,nearB],[toeA,nearB,toeB],
        [nearA,topA,topB],[nearA,topB,nearB]);
    }
    const emitDistant=terrainEmitter(distantFaces);
    for(const face of distantFaces)emitDistant(...face);
    const rows=[];
    // Split the ramp at the talus, cliff band and upper neve. Uneven buttresses
    // break the facets into ribs and gullies while sharing welded row positions.
    const depths=[0,.11,.25,.41,.53,.60,.70,.81,.89,.95,1,1.13,1.50];
    const heights=[0,.06,.13,.24,.33,.43,.62,.74,.80,.91,1,.87,0];
    for(let i=0;i<points.length-1;i++){
      const [left,low,near]=points[i], [right,high,far]=points[i+1];
      const divisions=Math.max(2,Math.ceil((right-left)/3.25));
      const last=i===points.length-2?divisions:divisions-1;
      for(let j=0;j<=last;j++){
        const t=j/divisions, s=left+(right-left)*t, h=low+(high-low)*t, d=near+(far-near)*t;
        const pointsAtS=depths.map((f,k)=>{
          const g=heights[k], crest=Math.sin(s*.65)+.55*Math.sin(s*1.71);
          const rib=Math.sin(s*.26+f*4.1)+.36*Math.sin(s*.87-f*3.3);
          const rough=Math.min(1,f*5);
          const y=-3+g*(h+3)+rough*(crest*.73+Math.sin(s*1.3+k*2.6)*.85);
          return along(s+Math.sin(f*3.5+s*.13)*1.45,y,toe+f*(d-toe)+rib*rough*3.0);
        });
        rows.push(pointsAtS);
      }
    }
    const mountainFaces=[];
    for(let i=0;i<rows.length-1;i++){
      const a=rows[i],b=rows[i+1];
      for(let j=0;j<depths.length-1;j++)mountainFaces.push([a[j],a[j+1],b[j]],[b[j],a[j+1],b[j+1]]);
    }
    const emitMountain=terrainEmitter(mountainFaces);
    for(let i=0;i<rows.length-1;i++){
      const a=rows[i],b=rows[i+1];
      for(let j=0;j<depths.length-1;j++){
        emitMountain(a[j],a[j+1],b[j]);
        emitMountain(b[j],a[j+1],b[j+1]);
      }
      // Sparse alpine firs on the broken toes supply familiar scale. Cluster
      // the groups in gullies; several frames of clear saddle remain at center.
      if(direction==='west' && i%3!==1 && Math.sin(i*.32)+Math.cos(i*.14)>.34){
        const j=1+i%3;
        const [x,y,z]=a[j], height=3.1+1.65*Math.sin(i*2.78)+1.20*(i%2);
        const radii=[.25,.19,.115];
        for(let k=0;k<radii.length;k++){
          const radius=height*radii[k], base=y+height*(.2+k*.23);
          const branch=(n)=>[x+radius*Math.cos(n*2*Math.PI/5),base+(n%2)*.17,z+radius*Math.sin(n*2*Math.PI/5)];
          for(let n=0;n<5;n++)art.tri(n%2?'#394b48':'#4b5a54',branch(n),[x,base+height*(.45-k*.04),z],branch(n+1));
        }
      }
    }
  }
  ridge([[-137,12,165],[-116,29,169],[-103,33,163],[-97,42,159],[-88,30,165],[-75,47,161],
    [-60,56,163],[-52,50,157],[-46,67,160],[-41,57,158],[-27,39,152],[-17,23,150],
    [-9,29,153],[7,19,150],[22,25,155],[31,34,156],[38,31,152],[49,45,155],
    [55,41,155],[73,60,162],[81,48,160],[90,54,168],[105,30,174],[133,14,172]],'west');
  ridge([[-161,20,166],[-135,37,171],[-118,33,166],[-99,49,172],[-92,44,169],
    [-77,69,170],[-70,59,165],[-62,64,163],[-53,43,166],[-39,35,164],[-22,49,169],
    [-13,46,168],[3,67,171],[12,53,169],[26,39,172],[40,41,166],[62,28,171],
    [81,46,173],[98,29,174],[131,14,173]],'north');

  // A small fortified shelter and split ramp on the far shore pick out the
  // metre scale during the descending turn. The central saddle stays bare.
  const masonry=landmarkSurface(art,'masonry');
  const x=-123,z=43;
  masonry.box('#686c70',x,3.9,z,11,9,24);
  masonry.box('#b6ad9e',x,8.58,z,11.5,.55,24.5);
  for(let i=0;i<3;i++){
    masonry.box('#90867e',x+1.2,9.8+i*.47,z-13-i*1.35,8.5,2+i*.94,1.37);
  }
  // Deep, round-headed service doors divide the ramp face into bays.
  // The jambs and archivolts project just enough to catch the morning light.
  for(let i=-2;i<=2;i++){
    const center=z+i*4.35, face=x+5.54;
    const at=(u,h)=>[face,h,center+u];
    masonry.quad('#50565a',at(-1.19,1.98),at(1.19,1.98),at(1.19,5.73),at(-1.19,5.73));
    for(let k=0;k<8;k++){
      const a=k*Math.PI/8,b=(k+1)*Math.PI/8;
      const arc=(t,r)=>at(r*Math.cos(t),5.73+r*Math.sin(t));
      masonry.tri('#50565a',at(0,5.73),arc(a,1.19),arc(b,1.19));
      masonry.quad(k%2?'#baab98':'#a89d91',arc(a,1.19),arc(a,1.58),arc(b,1.58),arc(b,1.19));
    }
    if(i<2)masonry.box('#817f7b',face+.16,4.25,center+2.13,.52,7.85,.62);
  }
  masonry.box('#807e80',x,12.55,z+5,8.2,7.4,6.6);
  for(const side of [-1,1])masonry.box('#4e5860',x+4.13,13.1,z+5+side*1.73,.08,2.2,.88);
  const sill=16.25,roof=20.4;
  for(const k of [-1,1])for(const j of [-1,1])
    masonry.box('#737675',x+k*3.22,(sill+roof)/2,z+5+j*2.75,.67,roof-sill,.67);
  const corners=[[-4.8,-3.83],[4.8,-3.83],[4.8,3.83],[-4.8,3.83]].map(([u,v])=>[x+u,roof,z+v+5]);
  for(let i=0;i<4;i++)masonry.tri(i%2?'#587477':'#798b88',corners[i],corners[(i+1)%4],[x,roof+3.75,z+5],'painted-metal');
}

// The original bridge clearance is 21 m. The sentry walk keeps the same
// solid deck and coping, with seven small vaulted openings above the deck.
export function sentryWalk(art, center, z) {
  art=landmarkSurface(art,'masonry');
  const bottom=21, sill=21.65, coping=24.25, top=23.94;
  art.box('#918677',center,(bottom+sill)/2,z,29.6,sill-bottom,3);
  art.box('#b5a995',center,(coping+top)/2,z,29.6,coping-top,3);
  const left=-45.2, width=23.05/7;
  for(let bay=0;bay<7;bay++){
    const x=left+(bay+.5)*width, spring=22.72, radius=width*.386;
    const profile=[[-width/2,sill],[-radius,sill],[-radius,spring]];
    for(let k=1;k<=8;k++){
      const angle=Math.PI*(1-k/8);
      profile.push([radius*Math.cos(angle),spring+1.02*Math.sin(angle)]);
    }
    profile.push([radius,sill],[width/2,sill]);
    for(let k=0;k<profile.length-1;k++){
      const [ax,ay]=profile[k], [bx,by]=profile[k+1];
      if(ax!==bx)for(const sign of [-1,1]){
        const face=z+sign*1.5;
        art.quad(bay%2?'#b3a28c':'#beab91',[x+ax,ay,face],[x+bx,by,face],[x+bx,top,face],[x+ax,top,face]);
      }
      if(k>0 && k<profile.length-2)
        art.quad('#6e6b68',[x+ax,ay,z-1.5],[x+bx,by,z-1.5],[x+bx,by,z+1.5],[x+ax,ay,z+1.5]);
    }
  }
}
