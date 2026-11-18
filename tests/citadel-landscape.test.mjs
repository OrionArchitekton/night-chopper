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

test('Citadel backdrop shading preserves every accepted triangle position, material tier and nonterrain object',()=>{
  const {triangles,boxes,untouched,terrain}=collect();
  assert.equal(triangles.length,5199);
  assert.equal(terrain.length,4720);
  // Exact ordered emission from8c6cf22: includes winding and every ridge,
  // shelter, tower and fir vertex. This revision changes shading attributes.
  assert.equal(hash(triangles.map(({style,tier,vertices})=>({style,tier,vertices}))),
    '7ede44a6abe1e500872107bed82901f7bfd034d54031cf809d234af9557e3491');
  assert.equal(hash(boxes),'3ad7ff318e8e1cad33010785e523d8708e084b53475f82528119e38a795e29b9');
  assert.equal(hash(untouched),'3bc65b83e5819d0ea1e5caba2391a87a3c3ae10839509e1edb4b056efb50afc9');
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
