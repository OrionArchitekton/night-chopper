import {GEOMETRY} from './geometry.js';
import {multiply,lookAt,perspective,ortho,normalize,point,clamp} from './math.js';
const VERT=`#version 300 es
precision highp float;
layout(location=0) in vec3 position;layout(location=1) in vec3 normal;
layout(location=2) in mat4 instanceMatrix;layout(location=6) in vec3 instanceColor;layout(location=7) in vec4 instanceMaterial;
uniform mat4 viewProjection;uniform mat4 lightMatrix;
out vec3 vWorld;out vec3 vNormal;out vec3 vColor;out vec4 vMat;out vec4 vShadow;
void main(){vec4 w=instanceMatrix*vec4(position,1.);vWorld=w.xyz;
vec3 s=vec3(dot(instanceMatrix[0].xyz,instanceMatrix[0].xyz),dot(instanceMatrix[1].xyz,instanceMatrix[1].xyz),dot(instanceMatrix[2].xyz,instanceMatrix[2].xyz));
vNormal=normalize(mat3(instanceMatrix)*(normal/max(s,vec3(.000001))));vColor=instanceColor;vMat=instanceMaterial;vShadow=lightMatrix*w;gl_Position=viewProjection*w;}`;
const FRAG=`#version 300 es
precision highp float;
in vec3 vWorld;in vec3 vNormal;in vec3 vColor;in vec4 vMat;in vec4 vShadow;out vec4 outColor;
uniform sampler2D shadowMap;uniform vec3 camera;uniform vec3 sunDirection;uniform vec3 sunColor;uniform vec3 skyColor;uniform vec3 fogColor;uniform float time;uniform float exposure;uniform float shadowOn;uniform float wetness;
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
float shadows(vec3 n){if(shadowOn<.5)return 1.;vec3 p=vShadow.xyz/vShadow.w*.5+.5;if(p.x<0.||p.x>1.||p.y<0.||p.y>1.||p.z>1.)return 1.;float b=max(.0016*(1.-dot(n,sunDirection)),.0005),v=0.;vec2 d=1./vec2(textureSize(shadowMap,0));for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++){float z=texture(shadowMap,p.xy+vec2(x,y)*d).r;v+=p.z-b>z?.36:1.;}return v/9.;}
vec3 aces(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
void main(){vec3 n=normalize(vNormal),base=pow(vColor,vec3(2.2));float rough=vMat.x,metal=vMat.y,em=vMat.z,kind=vMat.w;
vec3 v=normalize(camera-vWorld);float grain=noise(vWorld.xz*8.);
if(kind>.5&&kind<1.5){base*=.84+grain*.22;float puddle=smoothstep(.57,.67,noise(vWorld.xz*.24))*wetness;rough=mix(rough,.10,puddle);base=mix(base,base*.68,puddle);}
if(kind>1.5&&kind<2.5){float a=vWorld.x*.73+vWorld.z*.32+time*.85+noise(vWorld.xz*.2)*2.1,b=vWorld.z*1.35-time*.65;
n=normalize(vec3(cos(a)*.035,1.,cos(b)*.045));rough=.25;metal=.1;float fres=pow(1.-max(dot(n,v),0.),3.);base=mix(base,skyColor*.32,fres*.38);base+=vec3(.018,.065,.070)*pow(max(sin(a)*sin(b),0.),9.);}
if(kind>2.5&&kind<3.5){float a=noise(vWorld.xz*1.8+vec2(time*.09,time*.04));float cracks=smoothstep(.45,.57,a);base=mix(vec3(.055,.014,.009),vec3(1.5,.33,.015),cracks);em=.6+cracks*1.1;rough=.43;}
if(kind>3.5&&kind<4.5){base*=.94+grain*.08;rough=.85;}
if(kind>4.5&&kind<5.5){float fres=pow(1.-max(dot(n,v),0.),2.);base=mix(base,skyColor*.85,fres);rough=.08;}
if(kind>5.5&&kind<6.5){base*=.91+noise(vWorld.xz*2.7)*.13;vec2 seam=fract(vWorld.xz*.25);float grout=step(.012,min(min(seam.x,1.-seam.x),min(seam.y,1.-seam.y)));base*=.84+.16*grout;}
float diffuse=max(dot(n,sunDirection),0.),vis=shadows(n);vec3 h=normalize(sunDirection+v);float spec=pow(max(dot(n,h),0.),mix(90.,4.,rough));vec3 f0=mix(vec3(.04),base,metal);
vec3 ambient=base*(vec3(.15,.18,.20)+skyColor*(.22+.34*max(n.y,0.)));
vec3 result=ambient+base*sunColor*diffuse*vis*(1.-metal*.35)+f0*sunColor*spec*vis*(1.5-rough)+base*em;
float distanceFog=1.-exp(-length(camera-vWorld)*.0025);result=mix(result,fogColor,distanceFog*.35);
result=pow(aces(result*exposure),vec3(1./2.2));outColor=vec4(result,1.);}`;
const DEPTH_VERT=`#version 300 es
precision highp float;layout(location=0) in vec3 position;layout(location=2) in mat4 instanceMatrix;uniform mat4 lightMatrix;void main(){gl_Position=lightMatrix*instanceMatrix*vec4(position,1.);}`;
const DEPTH_FRAG=`#version 300 es
precision highp float;out vec4 outColor;void main(){outColor=vec4(1.);}`;
const SKY_VERT=`#version 300 es
precision highp float;const vec2 p[3]=vec2[3](vec2(-1,-1),vec2(3,-1),vec2(-1,3));out vec2 uv;void main(){uv=p[gl_VertexID]*.5+.5;gl_Position=vec4(p[gl_VertexID],.99999,1.);}`;
const SKY_FRAG=`#version 300 es
precision highp float;in vec2 uv;out vec4 outColor;uniform vec3 topColor;uniform vec3 bottomColor;void main(){vec3 c=mix(bottomColor,topColor,smoothstep(0.,1.,uv.y));float vign=1.-.16*distance(uv,vec2(.5));outColor=vec4(c*vign,1.);}`;
const P_VERT=`#version 300 es
precision highp float;layout(location=0) in vec3 p;layout(location=1) in vec4 c;layout(location=2) in vec2 info;uniform mat4 vp;uniform float resolution;out vec4 col;out float kind;void main(){vec4 clip=vp*vec4(p,1.);gl_Position=clip;gl_PointSize=clamp(info.x*resolution/max(1.,clip.w),1.,180.);col=c;kind=info.y;}`;
const P_FRAG=`#version 300 es
precision highp float;in vec4 col;in float kind;out vec4 outColor;void main(){vec2 p=gl_PointCoord-.5;float d=length(p);float a=smoothstep(.5,.08,d);if(kind>.5&&kind<1.5)a=smoothstep(.13,.0,abs(p.x))*smoothstep(.5,.1,abs(p.y));if(a<.01)discard;outColor=vec4(col.rgb,col.a*a);}`;
function program(gl,vs,fs){const p=gl.createProgram();for(const [type,src] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]){const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));gl.attachShader(p,s);gl.deleteShader(s);}gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));return p;}
export class Renderer{
 constructor(canvas){this.canvas=canvas;const gl=this.gl=canvas.getContext('webgl2',{antialias:true,alpha:false,powerPreference:'high-performance'});if(!gl)throw Error('WebGL 2 is unavailable. Enable browser graphics acceleration or try a supported browser.');
 this.main=program(gl,VERT,FRAG);this.depth=program(gl,DEPTH_VERT,DEPTH_FRAG);this.sky=program(gl,SKY_VERT,SKY_FRAG);this.particleProgram=program(gl,P_VERT,P_FRAG);this.geometry={};this.uniformCache=new Map();this.quality='balanced';this.width=0;this.height=0;this.drawCalls=0;
 for(const [name,g] of Object.entries(GEOMETRY)){const data=new Float32Array(g.positions.length*2);for(let i=0;i<g.positions.length/3;i++){data.set(g.positions.slice(i*3,i*3+3),i*6);data.set(g.normals.slice(i*3,i*3+3),i*6+3);}const vertex=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,vertex);gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW);const index=gl.createBuffer();gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,index);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(g.indices),gl.STATIC_DRAW);this.geometry[name]={vertex,index,count:g.indices.length};}
 this.staticBatches={};this.dynamicBatches={};this.particleVAO=gl.createVertexArray();gl.bindVertexArray(this.particleVAO);this.particleBuffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,this.particleBuffer);for(const [loc,n,off] of [[0,3,0],[1,4,12],[2,2,28]]){gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,n,gl.FLOAT,false,36,off);}gl.bindVertexArray(null);
 this.shadowSize=1536;this.shadowTexture=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,this.shadowTexture);gl.texImage2D(gl.TEXTURE_2D,0,gl.DEPTH_COMPONENT24,this.shadowSize,this.shadowSize,0,gl.DEPTH_COMPONENT,gl.UNSIGNED_INT,null);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
 this.shadowFramebuffer=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,this.shadowFramebuffer);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,this.shadowTexture,0);gl.drawBuffers([gl.NONE]);gl.readBuffer(gl.NONE);if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Shadow framebuffer unavailable');gl.bindFramebuffer(gl.FRAMEBUFFER,null);this.resize();
 }
 uniform(p,name,type,v){const gl=this.gl,key=name+':'+[this.main,this.depth,this.sky,this.particleProgram].indexOf(p);let loc=this.uniformCache.get(key);if(loc===undefined){loc=gl.getUniformLocation(p,name);this.uniformCache.set(key,loc);}if(type==='m')gl.uniformMatrix4fv(loc,false,v);else if(type==='3')gl.uniform3fv(loc,v);else if(type==='i')gl.uniform1i(loc,v);else gl.uniform1f(loc,v);}
 setQuality(q){this.quality=q;this.resize();}
 resize(){const dpr=Math.min(devicePixelRatio||1,this.quality==='high'?1.7:this.quality==='performance'?1:1.25);this.width=this.canvas.clientWidth||innerWidth;this.height=this.canvas.clientHeight||innerHeight;this.canvas.width=Math.max(1,Math.round(this.width*dpr));this.canvas.height=Math.max(1,Math.round(this.height*dpr));}
 batches(objects,store){const gl=this.gl,groups={};for(const x of objects)(groups[x.g]??=[]).push(x);for(const key of Object.keys(store))store[key].instances=0;
 for(const [name,list] of Object.entries(groups)){let b=store[name];if(!b){const g=this.geometry[name];if(!g)throw Error('Unknown geometry '+name);const vao=gl.createVertexArray();gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,g.vertex);gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,3,gl.FLOAT,false,24,0);gl.enableVertexAttribArray(1);gl.vertexAttribPointer(1,3,gl.FLOAT,false,24,12);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,g.index);const buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);for(let k=0;k<4;k++){gl.enableVertexAttribArray(2+k);gl.vertexAttribPointer(2+k,4,gl.FLOAT,false,92,k*16);gl.vertexAttribDivisor(2+k,1);}for(const [loc,count,off] of [[6,3,64],[7,4,76]]){gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,count,gl.FLOAT,false,92,off);gl.vertexAttribDivisor(loc,1);}b=store[name]={vao,buffer,count:g.count,instances:0};}
 const data=new Float32Array(list.length*23);for(let i=0;i<list.length;i++){const o=list[i],off=i*23;data.set(o.m,off);data.set(o.c,off+16);data.set([o.rough??.7,o.metal??0,o.emit??0,o.kind??0],off+19);}gl.bindBuffer(gl.ARRAY_BUFFER,b.buffer);gl.bufferData(gl.ARRAY_BUFFER,data,store===this.staticBatches?gl.STATIC_DRAW:gl.DYNAMIC_DRAW);b.instances=list.length;}
 gl.bindVertexArray(null);
 }
 setWorld(objects){this.batches(objects,this.staticBatches);}
 drawBatches(){const gl=this.gl;for(const store of [this.staticBatches,this.dynamicBatches])for(const b of Object.values(store))if(b.instances){gl.bindVertexArray(b.vao);gl.drawElementsInstanced(gl.TRIANGLES,b.count,gl.UNSIGNED_SHORT,0,b.instances);this.drawCalls++;}gl.bindVertexArray(null);}
 project(p){if(!this.vp)return {x:0,y:0,visible:false};const q=point(this.vp,p);return {x:(q[0]*.5+.5)*this.width,y:(-.5*q[1]+.5)*this.height,visible:q[2]>-1&&q[2]<1&&Math.abs(q[0])<1&&Math.abs(q[1])<1};}
 render({objects=[],particles=[],target=[0,0,0],eye=[30,38,44],time=0,theme={}}){const gl=this.gl;this.drawCalls=0;this.batches(objects,this.dynamicBatches);
 const aspect=this.canvas.width/this.canvas.height;this.vp=multiply(perspective(.76,aspect,.2,500),lookAt(eye,target));const lightDir=normalize(theme.sunDirection||[-.5,1,.55]);const lightAt=[target[0],0,target[2]];const lightEye=lightAt.map((v,i)=>v+lightDir[i]*90);this.lightMatrix=multiply(ortho(-65,65,-65,65,.1,220),lookAt(lightEye,lightAt));
 gl.enable(gl.DEPTH_TEST);gl.depthMask(true);gl.disable(gl.BLEND);gl.disable(gl.CULL_FACE);
 if(this.quality!=='performance'){gl.bindFramebuffer(gl.FRAMEBUFFER,this.shadowFramebuffer);gl.viewport(0,0,this.shadowSize,this.shadowSize);gl.clear(gl.DEPTH_BUFFER_BIT);gl.useProgram(this.depth);this.uniform(this.depth,'lightMatrix','m',this.lightMatrix);gl.enable(gl.POLYGON_OFFSET_FILL);gl.polygonOffset(1.5,3);this.drawBatches();gl.disable(gl.POLYGON_OFFSET_FILL);}
 gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,this.canvas.width,this.canvas.height);gl.clearColor(.04,.07,.1,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.disable(gl.DEPTH_TEST);gl.useProgram(this.sky);this.uniform(this.sky,'topColor','3',theme.sky||[.09,.19,.26]);this.uniform(this.sky,'bottomColor','3',theme.horizon||[.40,.55,.56]);gl.drawArrays(gl.TRIANGLES,0,3);this.drawCalls++;
 gl.enable(gl.DEPTH_TEST);gl.useProgram(this.main);for(const [key,val] of [['viewProjection',this.vp],['lightMatrix',this.lightMatrix]])this.uniform(this.main,key,'m',val);for(const [key,val] of [['camera',eye],['sunDirection',lightDir],['sunColor',theme.sun||[2.4,1.95,1.40]],['skyColor',theme.skyLight||[.3,.6,.75]],['fogColor',theme.fog||[.1,.19,.23]]])this.uniform(this.main,key,'3',val);this.uniform(this.main,'time','f',time);this.uniform(this.main,'exposure','f',theme.exposure||1.12);this.uniform(this.main,'wetness','f',theme.wet||0);this.uniform(this.main,'shadowOn','f',this.quality==='performance'?0:1);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,this.shadowTexture);this.uniform(this.main,'shadowMap','i',0);this.drawBatches();
 if(particles.length){const data=new Float32Array(particles.length*9);particles.forEach((p,i)=>{data.set([...p.p,...p.c,p.size,p.kind||0],i*9);});gl.useProgram(this.particleProgram);this.uniform(this.particleProgram,'vp','m',this.vp);this.uniform(this.particleProgram,'resolution','f',this.canvas.height);gl.bindVertexArray(this.particleVAO);gl.bindBuffer(gl.ARRAY_BUFFER,this.particleBuffer);gl.bufferData(gl.ARRAY_BUFFER,data,gl.DYNAMIC_DRAW);gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);gl.drawArrays(gl.POINTS,0,particles.length);gl.depthMask(true);gl.disable(gl.BLEND);gl.bindVertexArray(null);this.drawCalls++;}
 if(this.checkErrors){const err=gl.getError();if(err!==gl.NO_ERROR)throw Error('WebGL render error '+err);}
 }
 dispose(){const gl=this.gl;for(const b of Object.values(this.geometry)){gl.deleteBuffer(b.vertex);gl.deleteBuffer(b.index);}for(const store of [this.staticBatches,this.dynamicBatches])for(const b of Object.values(store)){gl.deleteBuffer(b.buffer);gl.deleteVertexArray(b.vao);}gl.deleteBuffer(this.particleBuffer);gl.deleteVertexArray(this.particleVAO);gl.deleteFramebuffer(this.shadowFramebuffer);gl.deleteTexture(this.shadowTexture);for(const p of [this.main,this.depth,this.sky,this.particleProgram])gl.deleteProgram(p);}
}
export const SHADERS={VERT,FRAG,DEPTH_VERT,DEPTH_FRAG,SKY_VERT,SKY_FRAG,P_VERT,P_FRAG};
