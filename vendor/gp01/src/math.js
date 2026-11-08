export const TAU=Math.PI*2;
export const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
export const lerp=(a,b,t)=>a+(b-a)*t;
export function rng(seed=7391){return()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296;};}
export const color=h=>{if(Array.isArray(h))return h;return [1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255);};
export function identity(){return new Float32Array([1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]);}
export function multiply(a,b){let c=new Float32Array(16);for(let j=0;j<4;j++)for(let i=0;i<4;i++)for(let k=0;k<4;k++)c[j*4+i]+=a[k*4+i]*b[j*4+k];return c;}
export function transform(p=[0,0,0],r=[0,0,0],s=[1,1,1]){
 const [x,y,z]=r,cx=Math.cos(x),sx=Math.sin(x),cy=Math.cos(y),sy=Math.sin(y),cz=Math.cos(z),sz=Math.sin(z);
 const a=identity();a[0]=cy*cz*s[0];a[1]=(sx*sy*cz+cx*sz)*s[0];a[2]=(-cx*sy*cz+sx*sz)*s[0];
 a[4]=-cy*sz*s[1];a[5]=(-sx*sy*sz+cx*cz)*s[1];a[6]=(cx*sy*sz+sx*cz)*s[1];
 a[8]=sy*s[2];a[9]=-sx*cy*s[2];a[10]=cx*cy*s[2];a[12]=p[0];a[13]=p[1];a[14]=p[2];return a;
}
export function vec3(a,b){return [a[0]-b[0],a[1]-b[1],a[2]-b[2]];}
export function normalize(a){const d=Math.hypot(...a)||1;return a.map(v=>v/d);}
export function cross(a,b){return [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];}
export function dot(a,b){return a.reduce((s,v,i)=>s+v*b[i],0);}
export function lookAt(eye,at,up=[0,1,0]){const z=normalize(vec3(eye,at)),x=normalize(cross(up,z)),y=cross(z,x);return new Float32Array([x[0],y[0],z[0],0,x[1],y[1],z[1],0,x[2],y[2],z[2],0,-dot(x,eye),-dot(y,eye),-dot(z,eye),1]);}
export function ortho(l,r,b,t,n,f){return new Float32Array([2/(r-l),0,0,0,0,2/(t-b),0,0,0,0,-2/(f-n),0,-(r+l)/(r-l),-(t+b)/(t-b),-(f+n)/(f-n),1]);}
export function perspective(fov,aspect,n,f){const q=1/Math.tan(fov/2);return new Float32Array([q/aspect,0,0,0,0,q,0,0,0,0,(f+n)/(n-f),-1,0,0,2*f*n/(n-f),0]);}
export function point(m,p){const w=m[3]*p[0]+m[7]*p[1]+m[11]*p[2]+m[15];return [(m[0]*p[0]+m[4]*p[1]+m[8]*p[2]+m[12])/w,(m[1]*p[0]+m[5]*p[1]+m[9]*p[2]+m[13])/w,(m[2]*p[0]+m[6]*p[1]+m[10]*p[2]+m[14])/w];}
export function beamTransform(a,b,r=.1){const d=vec3(b,a),len=Math.hypot(...d),y=normalize(d),x=normalize(cross(Math.abs(y[1])>.98?[1,0,0]:[0,1,0],y)),z=cross(x,y);return new Float32Array([x[0]*r,x[1]*r,x[2]*r,0,y[0]*len,y[1]*len,y[2]*len,0,z[0]*r,z[1]*r,z[2]*r,0,(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2,1]);}
export function inverse(m){const a=Array.from({length:4},(_,r)=>[...Array.from({length:4},(_,c)=>m[c*4+r]),...Array.from({length:4},(_,c)=>r===c?1:0)]);for(let k=0;k<4;k++){let best=k;for(let r=k+1;r<4;r++)if(Math.abs(a[r][k])>Math.abs(a[best][k]))best=r;if(Math.abs(a[best][k])<1e-12)throw Error('Singular matrix');[a[k],a[best]]=[a[best],a[k]];const d=a[k][k];a[k]=a[k].map(v=>v/d);for(let r=0;r<4;r++)if(r!==k){const f=a[r][k];a[r]=a[r].map((v,c)=>v-f*a[k][c]);}}return new Float32Array(Array.from({length:16},(_,i)=>a[i%4][4+Math.floor(i/4)]));}
