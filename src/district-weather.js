import * as THREE from 'three';
import { rng } from './config.js';

// These are the discharge mouths cut into the existing floodbank walls.
export const BASIN_OUTFALLS = [[-42,-24,1],[-42,-5,1],[48,-46,-1],[31,49,1]];
const TAU = 2 * Math.PI;
const fract = v => v - Math.floor(v);
const smooth = n => n*n*(3-2*n);
const mix = (a,b,t) => a+(b-a)*t;
let puffPixels;

function billowTexture() {
  // Bake one little backlit cloud from a seeded noise field. The texture is
  // mipmapped once per world. Its CPU bytes survive context loss.
  const size=96;
  if (!puffPixels) {
    const rand=rng(230137), noise=Float32Array.from({length:64*64},rand);
    function sample(x,y) {
      const i=Math.floor(x),j=Math.floor(y),u=smooth(fract(x)),v=smooth(fract(y));
      const at=(a,b)=>noise[(a&63)+64*(b&63)];
      return mix(mix(at(i,j),at(i+1,j),u),mix(at(i,j+1),at(i+1,j+1),u),v);
    }
    function density(x,y) {
      const field=.55*sample(x*3.4+15,y*3.4+7)+.29*sample(x*8.5-8,y*8.5+4)+.16*sample(x*21+3,y*21+1);
      return Math.max(0, .74 - Math.hypot(x,y) + (field-.5)*.85);
    }
    puffPixels=new Uint8Array(size*size*4);
    for(let y=0;y<size;y++)for(let x=0;x<size;x++){
      const u=(x+.5)*2/size-1,v=(y+.5)*2/size-1,n=density(u,v);
      const light=density(u-.085,v+.13)-n;
      const shade=Math.max(.28,Math.min(1,.77+light*.92+.24*v));
      const offset=(x+y*size)*4;
      puffPixels[offset]=puffPixels[offset+1]=puffPixels[offset+2]=Math.round(shade*255);
      puffPixels[offset+3]=Math.round(255*smooth(Math.min(1,n*2.7)));
    }
  }
  const tex=new THREE.DataTexture(puffPixels,size,size);
  tex.name='windborne-billow';tex.colorSpace=THREE.SRGBColorSpace;
  tex.magFilter=THREE.LinearFilter;tex.minFilter=THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps=true;tex.needsUpdate=true;
  return tex;
}

function billboardMaterial(texture) {
  const mat=new THREE.MeshBasicMaterial({map:texture,transparent:true,depthWrite:false,opacity:.65});
  // Billboards face the chosen flight camera in both views; depth is tested
  // against aircraft, buildings and terrain. The built-in material keeps fog.
  mat.customProgramCacheKey=()=>'nc23-weather-billboard';
  mat.onBeforeCompile=shader=>{
    shader.vertexShader=shader.vertexShader.replace('#include <project_vertex>',`
      vec4 mvPosition=modelViewMatrix * instanceMatrix[3];
      mvPosition.xy+=mat2(instanceMatrix[0].xy,instanceMatrix[1].xy) * position.xy;
      gl_Position=projectionMatrix*mvPosition;
    `);
  };
  return mat;
}

function batch(name,geo,material,capacity) {
  const mesh=new THREE.InstancedMesh(geo,material,capacity);
  mesh.name=name;mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled=false;
  return mesh;
}

const SMOKE_COLORS = ['#ffb26c','#bc825c','#7d6a65','#776c73','#908990'];
const MIST_COLORS = ['#ebfffb','#d4f3ee','#c2e7e7','#b6d8df','#a9cad2'];
const LOW_PUFFS = 4, HIGH_PUFFS = 9;

// Noninteractive scenery. The fire strength and hit timing still come from
// the mission's warning ring. Avoid putting bright moving rings near pickups.
export function createDistrictWeather(mission, compatibility=false) {
  const fire=mission.mapKind==='wildfire';
  if((!fire && mission.mapKind!=='rain') || compatibility || mission.weather?.intensity===0)return null;
  const sources=fire ? [
    ...mission.mapHazards.filter(h=>h.kind==='fire').map(h=>({
      x:h.center.x-1.8,y:1.16,z:h.center.z-1.9,rise:20,width:15,reach:12,groundFire:true
    })),
    ...[[-80,28],[-36,36],[47,35]].map(([x,rise])=>({x,y:-3.5,z:-102,rise,width:22,reach:24})),
    {x:-19,y:-3.8,z:12,rise:11,width:6.5,reach:7}
  ] : [
    ...BASIN_OUTFALLS.flatMap(([x,z,side])=>[-2.5,2.5].map(v=>({
      x:x+side*3.2,y:-.55,z:z+v,side,rise:3.1,reach:5.2,width:3.9
    }))),
    ...[-29,-1,27].map(x=>({x,y:-.55,z:-103.8,side:0,rise:5.6,reach:6,width:11}))
  ];
  const group=new THREE.Group(), texture=billowTexture(), cloudMat=billboardMaterial(texture);
  const clouds=batch(fire?'Leeward smoke':'Spillway mist',new THREE.PlaneGeometry(1,1),cloudMat,sources.length*HIGH_PUFFS);
  group.add(clouds);
  const palette=(fire?SMOKE_COLORS:MIST_COLORS).map(s=>new THREE.Color(s));
  const m=new THREE.Object3D(),color=new THREE.Color(), rand=rng(mission.seed+346);
  const phases=sources.map(()=>Array.from({length:HIGH_PUFFS},()=>({angle:rand()*TAU,time:rand()*.3})));
  const accentMaterial=new THREE.MeshBasicMaterial({color:fire?'#ffac55':'#e0f8f3',transparent:true,opacity:fire ? .82 : .53,depthWrite:false});
  const geo=fire?new THREE.OctahedronGeometry(1,0):new THREE.RingGeometry(.86,1,20,1,0,Math.PI*1.58);
  if(!fire)geo.rotateX(-Math.PI/2);
  const accents=batch(fire?'Thermal cinders':'Outfall breaking waves',geo,accentMaterial,sources.length*10);
  group.add(accents);
  const ashCool=new THREE.Color('#cb714e'),ashHot=new THREE.Color('#ffd486');
  let previousTime, previousQuality, previousReduced;
  function update(time,quality,reduced) {
    const t=reduced?0:time;
    if (previousTime===t && previousQuality===quality && previousReduced===reduced)return;
    previousTime=t;previousQuality=quality;previousReduced=reduced;
    const stride=quality==='low'?LOW_PUFFS:HIGH_PUFFS;
    const count=reduced?Math.min(stride,3):stride;
    cloudMat.opacity=fire ? (reduced ? .40 : .69) : (reduced ? .28 : .50);
    let n=0,a=0;
    for(let i=0;i<sources.length;i++){
      const s=sources[i];
      for(let k=0;k<count;k++){
        const seed=phases[i][k], u=fract((k+.5)/count+t*(fire?.082:.17)+seed.time/count);
        // Vanish at the emission and dissipation ends of the loop.
        const fade=Math.min(1,u*14,(1-u)*7), angle=seed.angle+t*(fire?.25:.43);
        const swish=Math.sin(angle+u*3.1),growth=s.width*(.18+u*.91)*fade;
        m.position.set(s.x+(fire?u*u*s.reach:s.side*s.reach*u+u*u*1.15)+swish*u*(fire?1.4:.55),
          s.y+s.rise*(fire?u:Math.sin(u*2.4))+.22,
          s.z-(fire?4.8:1.1)*u+Math.cos(angle)*u*(fire?1.65:1.15));
        m.rotation.set(0,0,swish*.19);
        m.scale.set(growth*(fire?1.35:1.82),growth*(fire?1.12:.86),1);
        m.updateMatrix();clouds.setMatrixAt(n,m.matrix);
        const tone=Math.min(3.999,u*4);
        color.copy(palette[Math.floor(tone)]).lerp(palette[Math.floor(tone)+1],fract(tone));
        clouds.setColorAt(n++,color);
      }
      if(reduced || (fire && !s.groundFire))continue;
      const items=quality==='low'?(fire?4:1):(fire?10:3);
      for(let k=0;k<items;k++){
        const u=fract((k+.23)/items+t*(fire?.24:.41)+i*.24), theta=(k*2.39996+i);
        if(fire){
          const drift=u*u*s.reach*.85;
          m.position.set(s.x+Math.sin(theta+u*2)*(1.4+2.3*u)+drift,s.y+.2+u*(6+k%4),s.z+Math.cos(theta)*1.5-u*2.2);
          const size=Math.sin(Math.PI*u)*.15;
          m.scale.set(size,size*(2+.8*u),size*.65);m.rotation.set(.05,0,-.21-.7*u);
          accents.setColorAt(a,color.copy(ashHot).lerp(ashCool,u));
        }else{
          // Open foamy scallops broaden and break in the discharge direction.
          m.position.set(s.x+s.side*(.7+u*s.reach),s.y+.12,s.z+.25*Math.sin(theta));
          const r=(.24+1.9*u)*Math.min(1,u*10,(1-u)*6);
          m.scale.set(r*.72,1,r*1.45);m.rotation.set(0,s.side>0?-.9:2.2,0);
        }
        m.updateMatrix();accents.setMatrixAt(a++,m.matrix);
      }
    }
    clouds.count=n;clouds.instanceMatrix.needsUpdate=true;clouds.instanceColor.needsUpdate=true;
    accents.count=a;accents.visible=a>0;accents.instanceMatrix.needsUpdate=true;
    if(accents.instanceColor)accents.instanceColor.needsUpdate=true;
  }
  function dispose(){
    for(const mesh of [clouds,accents]){mesh.dispose();mesh.geometry.dispose();mesh.material.dispose();}
    texture.dispose();group.removeFromParent();
  }
  return {group,update,dispose};
}
