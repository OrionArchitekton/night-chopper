import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { alpinePass } from '../src/citadel-crown-pass.js';

function collect() {
  const triangles=[],boxes=[],untouched=[],terrain=[];
  const art={
    tri(color,a,b,c,style='solid',tier='all',surface){
      const triangle={color,style,tier,vertices:[a,b,c]};triangles.push(triangle);
      if(surface)terrain.push({...triangle,surface});else untouched.push(triangle);
    },
    quad(color,a,b,c,d,style,tier){this.tri(color,a,b,c,style,tier);this.tri(color,a,c,d,style,tier);},
    box(...args){boxes.push(args);untouched.push({box:args});}
  };
  alpinePass(art);
  return {triangles,boxes,untouched,terrain};
}
const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');

test('Citadel finishes preserve every accepted shape, color and quality tier while classifying only the shelter',()=>{
  const {triangles,boxes,untouched,terrain}=collect();
  assert.equal(triangles.length,5199);
  assert.equal(terrain.length,4720);
  // Independently recorded from published 4e67d81. Normalize optional box
  // arguments, but retain color, winding, placement, dimensions, yaw and tier.
  // The world pass intentionally changes shelter material semantics only.
  const triangleShape=({color,tier,vertices})=>({color,tier,vertices});
  const boxShape=a=>({color:a[0],position:a.slice(1,4),size:a.slice(4,7),tier:a[8]??'all',yaw:a[9]??0});
  assert.equal(hash(triangles.map(triangleShape)),
    '7f495ef7164af6e49347ff79cacb8befb39b1e28b4555c9066cde9c3bd438969');
  assert.equal(hash(boxes.map(boxShape)),
    '2d84e4aaf502c29b84d3c259130578e7435b04ae110627385c0752130a0d27da');
  assert.equal(hash(untouched.map(t=>t.box?{box:boxShape(t.box)}:triangleShape(t))),
    '60380b40ed569796995e496d52d8219377bbda952cd080353e294af74c0c0a23');
  // Natural terrain retains its complete material and surface attributes (consolidated at 5d91c27).
  assert.equal(hash(terrain),'ec041f87a0af49bcf8615ce54170059fd1f7d712b56e752bfc047e7d7cb84a71');
  const counts=triangles.reduce((out,t)=>(out[t.style]=(out[t.style]||0)+1,out),{});
  assert.deepEqual(counts,{solid:5065,masonry:130,'painted-metal':4});
  assert.equal(boxes.length,16);
  assert.ok(boxes.every(a=>a[7]==='masonry'));
});

test('Citadel shared shading stays continuous and snow settles on high gentle ground instead of coloring alternating triangles',()=>{
  const {terrain}=collect(),shared=new Map(),gentle=[],steep=[],colors=new Set();
  let smoothTriangles=0;
  for(const {vertices,surface} of terrain){
    const [a,b,c]=vertices,ab=b.map((v,k)=>v-a[k]),ac=c.map((v,k)=>v-a[k]);
    const face=[ab[1]*ac[2]-ab[2]*ac[1],ab[2]*ac[0]-ab[0]*ac[2],ab[0]*ac[1]-ab[1]*ac[0]];
    const alignment=surface.normals.reduce((sum,n)=>sum+n.reduce((dot,v,k)=>dot+v*face[k],0),0);
    assert.ok(alignment>=0,'normal orientation must respect original front/back winding');
    if(JSON.stringify(surface.normals[0])!==JSON.stringify(surface.normals[1]))smoothTriangles++;
    for(let i=0;i<3;i++){
      const p=vertices[i],n=surface.normals[i],color=surface.colors[i];
      assert.ok(n.every(Number.isFinite)&&Math.abs(Math.hypot(...n)-1)<1e-8);
      assert.ok(color.every(v=>Number.isFinite(v)&&v>=0&&v<=1));
      const canonical=n.map(v=>v*(n[1]<0?-1:1));
      const key=p.join(','),attributes=JSON.stringify([canonical,color]);
      if(shared.has(key))assert.equal(attributes,shared.get(key),'shared vertices must not carry face-color or normal seams');
      shared.set(key,attributes);colors.add(color.map(v=>v.toFixed(4)).join(','));
      if(p[1]>50){
        const luminance=color[0]*.2126+color[1]*.7152+color[2]*.0722;
        if(Math.abs(n[1])>.75)gentle.push(luminance);
        if(Math.abs(n[1])<.4)steep.push(luminance);
      }
    }
  }
  assert.ok(smoothTriangles>terrain.length*.95,'the natural surfaces must interpolate normals');
  assert.ok(colors.size>1000,'terrain needs a continuous color field instead of a small repeating face palette');
  const mean=a=>a.reduce((sum,v)=>sum+v,0)/a.length;
  assert.ok(gentle.length>30&&steep.length>100);
  assert.ok(mean(gentle)>mean(steep)*1.4,'high gentle snowfields must differ from steep exposed rock');
});
