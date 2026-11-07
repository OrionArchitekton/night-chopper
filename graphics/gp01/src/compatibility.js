// Readable geometry-based fallback for browsers without WebGL. No GPU effects.
import {GEOMETRY} from './geometry.js';
import {multiply,lookAt,ortho,point,normalize,dot,clamp} from './math.js';
export class CompatibilityRenderer {
 constructor(canvas){this.canvas=canvas;this.ctx=canvas.getContext('2d',{alpha:false});if(!this.ctx)throw Error('Neither WebGL nor Canvas is available.');this.quality='balanced';this.backend='COMPATIBILITY';this.staticObjects=[];this.dirty=true;this.resize();}
 resize(){this.width=this.canvas.clientWidth||innerWidth;this.height=this.canvas.clientHeight||innerHeight;this.canvas.width=Math.round(this.width);this.canvas.height=Math.round(this.height);this.scale=Math.min(this.width/120,this.height/78);}
 setQuality(q){this.quality=q;this.resize();}
 setWorld(objects){this.staticObjects=objects;this.dirty=true;}
 project(p){const v=point(this.vp,p);return {x:(v[0]*.5+.5)*this.width,y:(.5-v[1]*.5)*this.height,visible:Math.abs(v[0])<1&&Math.abs(v[1])<1};}
 triangles(objects,view,scale,cx,cy,theme){const faces=[],sun=normalize(theme.sunDirection||[-.5,1,.5]);
  for(const o of objects){const g=GEOMETRY[o.g],mv=multiply(view,o.m),world=o.m,vertices=[];for(let i=0;i<g.positions.length;i+=3){const v=point(mv,g.positions.slice(i,i+3));vertices.push([cx+v[0]*scale,cy-v[1]*scale,v[2]]);}
   const lens=[0,1,2].map(k=>world[k*4]**2+world[k*4+1]**2+world[k*4+2]**2);
   for(let i=0;i<g.indices.length;i+=3){const ai=g.indices[i],bi=g.indices[i+1],ci=g.indices[i+2],a=vertices[ai],b=vertices[bi],c=vertices[ci];if((b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])>=0)continue;
    const n=g.normals.slice(ai*3,ai*3+3).map((v,k)=>v/Math.max(.0001,lens[k]));const wn=normalize([world[0]*n[0]+world[4]*n[1]+world[8]*n[2],world[1]*n[0]+world[5]*n[1]+world[9]*n[2],world[2]*n[0]+world[6]*n[1]+world[10]*n[2]]);
    const d=Math.max(0,dot(wn,sun)),strength=theme.weather==='rain'?.56:1,illum=.24+d*.65;const rgb=o.c.map((v,k)=>Math.round(clamp(v*(illum*strength+(o.emit||0)*.52)+theme.skyLight[k]*.045,0,1)*255));
    const flat=o.g==='box'&&Math.hypot(world[4],world[5],world[6])<2.5&&Math.hypot(world[0],world[1],world[2])>4&&Math.hypot(world[8],world[9],world[10])>4;faces.push({a,b,c,band:flat?0:1,ground:world[13]+wn[1]*.0001,depth:(a[2]+b[2]+c[2])/3,col:`rgb(${rgb.join(',')})`});
   }
  }faces.sort((a,b)=>a.band-b.band||(a.band===0?a.ground-b.ground:0)||a.depth-b.depth);return faces;
 }
 paint(ctx,faces){for(const f of faces){ctx.fillStyle=f.col;ctx.beginPath();ctx.moveTo(f.a[0],f.a[1]);ctx.lineTo(f.b[0],f.b[1]);ctx.lineTo(f.c[0],f.c[1]);ctx.closePath();ctx.fill();}}
 render({objects=[],particles=[],target=[0,0,0],theme={}}){const c=this.ctx,w=this.width,h=this.height,view0=lookAt([24,35,46],[0,0,0]);
  if(this.dirty){this.cache=document.createElement('canvas');this.cache.width=3600;this.cache.height=3200;this.cacheView=view0;this.paint(this.cache.getContext('2d'),this.triangles(this.staticObjects,view0,12,1800,1600,theme));this.dirty=false;}
  const center=point(view0,target);const view=lookAt([target[0]+24,target[1]+35,target[2]+46],target);this.vp=multiply(ortho(-w/2/this.scale,w/2/this.scale,-h/2/this.scale,h/2/this.scale,.1,500),view);
  const grad=c.createLinearGradient(0,0,0,h);grad.addColorStop(0,`rgb(${theme.sky.map(v=>Math.round(v*255)).join(',')})`);grad.addColorStop(1,`rgb(${theme.horizon.map(v=>Math.round(v*255)).join(',')})`);c.fillStyle=grad;c.fillRect(0,0,w,h);
  const ratio=this.scale/12;c.drawImage(this.cache,w/2-(1800+center[0]*12)*ratio,h/2-(1600-center[1]*12)*ratio,3600*ratio,3200*ratio);
  this.paint(c,this.triangles(objects,view,this.scale,w/2,h/2,theme));
  for(const p of particles){const s=this.project(p.p),r=clamp(p.size*this.scale*.35,.6,45);if(!s.visible)continue;c.fillStyle=`rgba(${p.c.slice(0,3).map(v=>Math.round(v*255)).join(',')},${p.c[3]})`;c.beginPath();c.ellipse(s.x,s.y,p.kind===1?r*.12:r,p.kind===1?r*2:r,0,0,Math.PI*2);c.fill();}
  this.drawCalls=2+objects.length;
 }
 dispose(){this.cache=null;this.staticObjects=[];}
}
