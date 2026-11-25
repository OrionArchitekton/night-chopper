import * as THREE from 'three';
import { clamp } from './config.js';
import { getMapLayout } from './map-layouts.js';
import { terrainHeight } from './altitude.js';
import { getRenderQuality } from './render-quality.js';

const POINTS=24,TAU=Math.PI*2;
const Z_AXIS=new THREE.Vector3(0,0,1);
const TRAIL_COLOR=new THREE.Color('#d6f1ee'),BOOST_TRAIL_COLOR=new THREE.Color('#ffe8a6');
const VRS_BASE_COLOR=new THREE.Color('#d8f7ff'),VRS_WARN_COLOR=new THREE.Color('#ffb86e');
const SURFACE_COLORS={water:new THREE.Color('#b6e4ec'),snow:new THREE.Color('#b8d9e8'),dust:new THREE.Color('#c8b698'),canyon:new THREE.Color('#cf8e63'),ash:new THREE.Color('#c89c7c'),roof:new THREE.Color('#b8cccb')};
const WATER_SPRAY_COLOR=new THREE.Color('#d2f3f8'),SNOW_COLOR=new THREE.Color('#e0f3f8'),ASH_COLOR=new THREE.Color('#d89c68'),CANYON_COLOR=new THREE.Color('#d29368'),DUST_COLOR=new THREE.Color('#cbbfa6');
const contains=(r,x,z)=>Math.abs(x-r.x)<=r.w/2&&Math.abs(z-r.z)<=r.d/2;
const clearance=(r,x,z)=>Math.min(r.w/2-Math.abs(x-r.x),r.d/2-Math.abs(z-r.z));

function softMistTexture(size = 96) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const c = size / 2;
  const g = ctx.createRadialGradient(c, c, c * 0.08, c, c, c);
  g.addColorStop(0.0, 'rgba(255,255,255,0.82)');
  g.addColorStop(0.45, 'rgba(255,255,255,0.42)');
  g.addColorStop(0.8, 'rgba(255,255,255,0.10)');
  g.addColorStop(1.0, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** One fixed pool for each effect; only instance matrices change during flight.
 * These are cosmetic meshes and never participate in collisions or rescue logic. */
export function createFlightEffects(){
  const group=new THREE.Group();group.name='aircraft-airflow';
  const ribbonGeometry=new THREE.PlaneGeometry(1,1);ribbonGeometry.rotateX(-Math.PI/2);
  const arcGeometry=new THREE.RingGeometry(.94,1,5,1,0,Math.PI*.26);arcGeometry.rotateX(-Math.PI/2);
  const mistGeometry=new THREE.PlaneGeometry(2.2,2.2);mistGeometry.rotateX(-Math.PI/2);
  const mistTex=softMistTexture(96);
  const washUniforms={uTime:{value:0},uStrength:{value:0},uIsWater:{value:0},uVrs:{value:0},uIcing:{value:0}};
  const makeMaterial=(opacity,map=null)=>new THREE.MeshBasicMaterial({color:'#ffffff',map,transparent:true,opacity,depthWrite:false,side:THREE.DoubleSide,forceSinglePass:true});
  const trailsMat=makeMaterial(.24);
  trailsMat.customProgramCacheKey=()=>'afterlight-wingtip-vortex-v2';
  trailsMat.onBeforeCompile=shader=>{
    shader.uniforms.uTime=washUniforms.uTime;
    shader.vertexShader='varying vec2 vTrailUv;\n'+shader.vertexShader.replace('#include <uv_vertex>','#include <uv_vertex>\nvTrailUv=uv;');
    shader.fragmentShader='uniform float uTime;\nvarying vec2 vTrailUv;\n'+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      float core=1.0-abs(vTrailUv.x*2.0-1.0);
      float helical=0.82+0.18*sin(vTrailUv.y*24.0-uTime*16.0+vTrailUv.x*6.2831);
      float tipFade=smoothstep(0.0,0.14,vTrailUv.y)*smoothstep(1.0,0.78,vTrailUv.y);
      diffuseColor.rgb*=0.92+0.28*pow(core,2.2);
      diffuseColor.a*=pow(max(0.0,core),1.45)*helical*tipFade;`);
  };
  const washMat=makeMaterial(.17);
  washMat.customProgramCacheKey=()=>'afterlight-kelvin-helmholtz-wash-v2';
  washMat.onBeforeCompile=shader=>{
    shader.uniforms.uTime=washUniforms.uTime;
    shader.uniforms.uIsWater=washUniforms.uIsWater;
    shader.vertexShader='varying vec2 vWashUv;\n'+shader.vertexShader.replace('#include <uv_vertex>','#include <uv_vertex>\nvWashUv=uv;');
    shader.fragmentShader='uniform float uTime;\nuniform float uIsWater;\nvarying vec2 vWashUv;\n'+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      float radial=clamp(vWashUv.y,0.0,1.0);
      float theta=vWashUv.x*6.2831853;
      float khWave=0.72+0.28*sin(theta*5.0-uTime*11.0+sin(radial*9.4-uTime*7.5)*1.4);
      float doubleBand=smoothstep(0.0,0.28,radial)*(1.0-smoothstep(0.68,1.0,radial));
      float sprayRing=uIsWater*exp(-pow((radial-0.76)*8.5,2.0))*(0.65+0.35*khWave);
      float foamCrest=uIsWater*pow(max(0.0,sin(theta*7.0+uTime*9.0)),3.0)*0.36+sprayRing*0.42;
      diffuseColor.rgb+=vec3(0.26,0.36,0.40)*foamCrest;
      diffuseColor.a*=max(doubleBand*khWave,sprayRing*0.85);`);
  };
  const driftMat=makeMaterial(.3);
  driftMat.customProgramCacheKey=()=>'afterlight-downwash-drift-v2';
  driftMat.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 vDriftNormal;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvDriftNormal=normalMatrix*normal;');
    shader.fragmentShader='varying vec3 vDriftNormal;\n'+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      vec3 dn=normalize(vDriftNormal);
      float rim=0.68+0.32*clamp(dn.y*0.6+abs(dn.z)*0.4,0.0,1.0);
      diffuseColor.rgb*=rim;`);
  };
  const trails=new THREE.InstancedMesh(ribbonGeometry,trailsMat,2*(POINTS-1));
  const wash=new THREE.InstancedMesh(arcGeometry,washMat,12);
  const drift=new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1,0),driftMat,20);
  const mistMat=makeMaterial(.14,mistTex);
  mistMat.customProgramCacheKey=()=>'afterlight-volumetric-valley-mist-v1';
  mistMat.onBeforeCompile=shader=>{
    shader.uniforms.uTime=washUniforms.uTime;
    shader.vertexShader='varying vec2 vMistUv;\nvarying vec3 vMistWorld;\n'+shader.vertexShader.replace('#include <uv_vertex>',`#include <uv_vertex>
      vMistUv=uv;
      vec4 mwp=vec4(position,1.0);
      #ifdef USE_INSTANCING
        mwp=instanceMatrix*mwp;
      #endif
      vMistWorld=(modelMatrix*mwp).xyz;`);
    shader.fragmentShader='uniform float uTime;\nvarying vec2 vMistUv;\nvarying vec3 vMistWorld;\n'+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      vec2 mp=vMistWorld.xz*0.18+vec2(uTime*0.14,-uTime*0.09);
      float wispA=sin(mp.x*1.9+sin(mp.y*1.6+uTime*0.32))*0.5+0.5;
      float wispB=cos(mp.y*2.7-cos(mp.x*2.3-uTime*0.24))*0.5+0.5;
      float wisp=mix(wispA,wispB,0.45);
      float radialSoft=smoothstep(1.0,0.18,length(vMistUv*2.0-1.0));
      diffuseColor.rgb*=0.85+0.28*wisp;
      diffuseColor.a*=radialSoft*(0.45+0.78*wisp);`);
  };
  const mist=new THREE.InstancedMesh(mistGeometry,mistMat,18);
  trails.name='wingtip-ribbons';wash.name='rotor-surface-arcs';drift.name='rotor-surface-drift';mist.name='valley-mist';
  for(const mesh of [trails,wash,drift,mist]){mesh.count=0;mesh.visible=false;mesh.frustumCulled=false;mesh.castShadow=false;mesh.receiveShadow=false;mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);group.add(mesh);}

  const vrsGeo=new THREE.TorusGeometry(4.55,.34,10,36);vrsGeo.rotateX(Math.PI/2);
  const vrsMat=new THREE.MeshBasicMaterial({color:'#d8f7ff',transparent:true,opacity:0,depthWrite:false,side:THREE.DoubleSide,forceSinglePass:true,blending:THREE.AdditiveBlending,toneMapped:false});
  vrsMat.customProgramCacheKey=()=>'afterlight-vrs-halo-v1';
  vrsMat.onBeforeCompile=shader=>{
    shader.uniforms.uTime=washUniforms.uTime;
    shader.uniforms.uVrs=washUniforms.uVrs;
    shader.vertexShader='varying vec2 vVrsUv;\nvarying vec3 vVrsLocal;\n'+shader.vertexShader.replace('#include <uv_vertex>','#include <uv_vertex>\nvVrsUv=uv;\nvVrsLocal=position;');
    shader.fragmentShader='uniform float uTime;\nuniform float uVrs;\nvarying vec2 vVrsUv;\nvarying vec3 vVrsLocal;\n'+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      float spiral=0.55+0.45*sin(vVrsUv.x*25.1327-uTime*(8.0+uVrs*9.0)+sin(vVrsUv.y*12.5663-uTime*5.2)*1.5);
      float roll=0.65+0.35*cos(vVrsUv.y*12.5663+uTime*(7.0+uVrs*6.0));
      diffuseColor.rgb*=0.85+0.45*spiral;
      diffuseColor.a*=spiral*roll;`);
  };
  const vrsHalo=new THREE.Mesh(vrsGeo,vrsMat);
  vrsHalo.name='vrs-recirculation-halo';vrsHalo.visible=false;vrsHalo.frustumCulled=false;vrsHalo.castShadow=false;vrsHalo.receiveShadow=false;

  const icingGeo=new THREE.IcosahedronGeometry(1,1);
  const icingMat=new THREE.MeshBasicMaterial({color:'#cceeff',transparent:true,opacity:0,depthWrite:false,side:THREE.FrontSide,blending:THREE.AdditiveBlending,toneMapped:false});
  icingMat.customProgramCacheKey=()=>'afterlight-airframe-icing-v1';
  icingMat.onBeforeCompile=shader=>{
    shader.uniforms.uTime=washUniforms.uTime;
    shader.uniforms.uIcing=washUniforms.uIcing;
    shader.vertexShader='varying vec3 vIceNormal;\nvarying vec3 vIceView;\nvarying vec3 vIceLocal;\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      vIceLocal=position;
      vIceNormal=normalize(normalMatrix*normal);
      vIceView=normalize(-(modelViewMatrix*vec4(transformed,1.0)).xyz);`);
    shader.fragmentShader='uniform float uTime;\nuniform float uIcing;\nvarying vec3 vIceNormal;\nvarying vec3 vIceView;\nvarying vec3 vIceLocal;\n'+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      float fresnel=pow(1.0-clamp(abs(dot(normalize(vIceNormal),normalize(vIceView))),0.0,1.0),1.85);
      float glint=pow(max(0.0,sin(vIceLocal.x*13.0+vIceLocal.y*9.0)*cos(vIceLocal.z*13.0-uTime*2.2)),3.0);
      float frost=clamp(fresnel*0.85+glint*0.45,0.0,1.0);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(0.92,0.98,1.0),glint*0.6);
      diffuseColor.a*=frost*(0.45+0.55*uIcing);`);
  };
  const icingOverlay=new THREE.Mesh(icingGeo,icingMat);
  icingOverlay.name='airframe-icing-overlay';icingOverlay.visible=false;icingOverlay.frustumCulled=false;icingOverlay.castShadow=false;icingOverlay.receiveShadow=false;
  // Attached under mist so group.children preserves its 4-mesh InstancedMesh contract.
  mist.add(vrsHalo,icingOverlay);

  const points=new Float32Array(POINTS*6),times=new Float64Array(POINTS);
  const transform=new THREE.Object3D(),delta=new THREE.Vector3(),left=new THREE.Vector3(),right=new THREE.Vector3(),tint=new THREE.Color();
  const worldPos=new THREE.Vector3(),worldQuat=new THREE.Quaternion(),worldScale=new THREE.Vector3(),haloAnchor=new THREE.Vector3(),iceAnchor=new THREE.Vector3();
  const surface={kind:'dust',y:1.17,maxRadius:12};
  let world=null,mission=null,layout=null,mistAnchors=[],head=-1,count=0,lastSample=-Infinity,lastTime=NaN,lastX=NaN,lastZ=NaN,lastVrs=0,lastIcing=0,disposed=false;
  function reset(){head=-1;count=0;lastSample=-Infinity;lastTime=NaN;lastX=NaN;lastZ=NaN;lastVrs=0;lastIcing=0;trails.count=wash.count=drift.count=mist.count=0;trails.visible=wash.visible=drift.visible=mist.visible=false;vrsHalo.visible=false;icingOverlay.visible=false;washUniforms.uVrs.value=0;washUniforms.uIcing.value=0;}
  function setWorld(nextMission,nextWorld){
    mission=nextMission;world=nextWorld;layout=getMapLayout(mission.mapKind,mission.base);
    mistAnchors=[];
    const baseY=layout.terrain==='lava'?4:(layout.waterY??-.75)+1.9;
    const isHeat=mission.mapKind==='volcano'||mission.mapKind==='wildfire';
    const isSnow=mission.weather?.kind==='snow';
    mist.material.color.set(isHeat?'#ffd4b0':isSnow?'#d6ecf8':'#bcd8ea');
    mist.material.opacity=isHeat?.075:isSnow?.13:.105;
    for(let i=0;i<18;i++){
      const a=i*2.39996+(mission.index||0)*.7,rad=16+(i%6)*12;
      mistAnchors.push({x:Math.cos(a)*rad,z:Math.sin(a)*rad,y:baseY+(i%3)*.85,s:4.4+(i%4)*1.3,phase:i*.85});
    }
    reset();
  }
  function sampleSurface(x,z,aircraftY){
    surface.kind=mission.weather?.kind==='snow'?'snow':(mission.weather?.kind==='ash'||mission.weather?.kind==='embers')?'ash':mission.mapKind==='canyon'?'canyon':'dust';surface.y=1.17;surface.maxRadius=0;
    let land=false;
    for(const r of layout.land)if(contains(r,x,z)){land=true;surface.maxRadius=Math.max(surface.maxRadius,clearance(r,x,z));if(r.style==='carrier')surface.y=mission.base.y+.08;}
    if(!land){
      surface.maxRadius=12;
      if(layout.terrain==='lava'){surface.maxRadius=0;return;}
      if(layout.terrain==='dry')surface.y=terrainHeight(layout,mission.base,x,z)+.08;
      else {
        surface.kind='water';surface.y=(layout.waterY??-.75)+.08;
        if(layout.frozenLagoon&&contains(layout.frozenLagoon,x,z)){surface.kind='snow';surface.y=layout.frozenLagoon.y+.13;surface.maxRadius=clearance(layout.frozenLagoon,x,z);}
      }
    }
    const base=mission.base,homeDistance=Math.hypot(x-base.x,z-base.z);
    if(homeDistance<8){surface.kind='roof';surface.y=base.y+.1;surface.maxRadius=8-homeDistance;}
    for(const o of world.obstacles){
      if(o.h>aircraftY||o.h<surface.y||!contains(o,x,z))continue;
      // Tall masts, thin bridges and the hollow caldera have no broad flat roof.
      if(o.w<8||o.d<8||(o.w>40&&o.d>40)){surface.maxRadius=0;continue;}
      surface.y=o.h+.12;surface.kind=mission.weather?.kind==='snow'?'snow':'roof';surface.maxRadius=Math.max(0,clearance(o,x,z)-.25);
    }
  }
  function updateTrails(game,model,time,dt,budget){
    const p=game.player,plane=game.aircraft==='airplane',speed=Math.hypot(p.vx,p.vz),bank=Math.abs(p.bank||0),emitting=plane||p.boosting||bank>.12;
    const ratio=speed/Math.max(1,game.speed||31),strength=clamp(.15+(ratio-.7)*.55+bank*.55+(p.boosting?.28:0),.1,1);
    model.updateWorldMatrix(true,false);
    const span=plane?4.95:.65,y=plane?.93:.3,z=plane?.58:1.7;
    left.set(-span,y,z).applyMatrix4(model.matrixWorld);right.set(span,y,z).applyMatrix4(model.matrixWorld);
    const period=budget.trailSegments>10?.035:.065;
    if(emitting&&dt>0&&(time-lastSample>=period||!count)&&speed>3){
      head=(head+1)%POINTS;const at=head*6;points[at]=left.x;points[at+1]=left.y;points[at+2]=left.z;points[at+3]=right.x;points[at+4]=right.y;points[at+5]=right.z;times[head]=time;count=Math.min(POINTS,count+1);lastSample=time;
    }
    const maxLength=plane?clamp(8+speed*.12+(p.boosting?6:0),8,22):9;
    const lifetime=Math.min(plane?.9:.46,maxLength/Math.max(speed,12)+.12);
    trails.material.opacity=plane?.15+strength*.24:.18+bank*.2;
    let rendered=0;
    for(let side=0;side<2;side++){
      const tip=side?right:left;let ax=tip.x,ay=tip.y,az=tip.z,distance=0,segments=0;
      for(let j=0;j<count&&segments<budget.trailSegments;j++){
        const index=(head-j+POINTS)%POINTS,at=index*6+side*3,age=time-times[index];
        if(age>=lifetime)break;
        const bx=points[at],by=points[at+1],bz=points[at+2];delta.set(bx-ax,by-ay,bz-az);const length=delta.length();
        if(length>.025){
          const visibleLength=Math.min(length,maxLength-distance);if(visibleLength<=.025)break;
          const fraction=visibleLength/length,fade=Math.max(0,1-age/lifetime)*(1-(distance+visibleLength*.5)/maxLength);
          transform.position.set(ax+(bx-ax)*fraction*.5,ay+(by-ay)*fraction*.5,az+(bz-az)*fraction*.5);
          transform.quaternion.setFromUnitVectors(Z_AXIS,delta.multiplyScalar(1/length));transform.scale.set((plane?.18+strength*.16:.19)*fade,1,visibleLength+.035);transform.updateMatrix();
          tint.copy(TRAIL_COLOR);
          if(p.boosting)tint.lerp(BOOST_TRAIL_COLOR,.55);
          trails.setMatrixAt(rendered,transform.matrix);trails.setColorAt(rendered,tint.multiplyScalar(.6+.4*fade));rendered++;segments++;distance+=visibleLength;
          if(distance>=maxLength)break;
        }
        ax=bx;ay=by;az=bz;
      }
    }
    trails.count=rendered;trails.visible=rendered>0;if(rendered){trails.instanceMatrix.needsUpdate=true;trails.instanceColor.needsUpdate=true;}
  }
  function updateWash(game,model,time,budget){
    const p=game.player,plane=game.aircraft==='airplane';
    sampleSurface(p.x,p.z,model.position.y);
    const height=Math.max(0,model.position.y-surface.y),speed=Math.hypot(p.vx,p.vz);
    if(plane){
      const lowRatio=clamp(1-(height-3)/13,0,1)*clamp((speed-16)/22,0,1);
      if(lowRatio<.06||surface.maxRadius<1.6){wash.count=drift.count=0;wash.visible=drift.visible=false;return;}
      const water=surface.kind==='water',snow=surface.kind==='snow';
      const arcCount=Math.min(6,budget.washArcs);
      const radius=Math.min(4.2+height*.16,surface.maxRadius-.2);
      const phase=time*1.2,baseColor=SURFACE_COLORS[surface.kind];
      wash.material.opacity=(water?.22:snow?.14:.11)*lowRatio;
      let rendered=0;
      const fx=-Math.sin(p.angle),fz=Math.cos(p.angle);
      for(let i=0;i<arcCount;i++){
        const age=(phase+i/arcCount)%1,r=radius*(.5+age*.65),spread=(i%2?1:-1)*(.35+age*.55);
        transform.position.set(p.x+fx*(2+age*9)+Math.cos(p.angle)*spread,surface.y,p.z+fz*(2+age*9)+Math.sin(p.angle)*spread);
        transform.rotation.set(0,-p.angle+(i%2?.45:-.45),0);transform.scale.set(r,1,r);transform.updateMatrix();
        wash.setMatrixAt(rendered,transform.matrix);wash.setColorAt(rendered,tint.copy(baseColor).multiplyScalar(.7+.3*(1-age)));rendered++;
      }
      wash.count=rendered;wash.visible=rendered>0;wash.instanceMatrix.needsUpdate=true;wash.instanceColor.needsUpdate=true;
      const driftCount=Math.min(8,budget.driftCount);
      drift.material.color.copy(water?SURFACE_COLORS.water:snow?SNOW_COLOR:surface.kind==='ash'?ASH_COLOR:DUST_COLOR);
      drift.material.opacity=(water?.38:snow?.46:.24)*lowRatio;
      for(let i=0;i<driftCount;i++){
        const age=(time*1.35+i/driftCount)%1,side=(i%2?1:-1)*(1.2+age*3.4),lift=Math.sin(age*Math.PI)*(.6+height*.05);
        transform.position.set(p.x+fx*(1+age*10)+Math.cos(p.angle)*side,surface.y+lift,p.z+fz*(1+age*10)+Math.sin(p.angle)*side);
        transform.rotation.set(age*.3,p.angle,0);const sz=(water?.26:.20)*Math.sin(age*Math.PI);
        transform.scale.set(sz*1.3,sz*.55,sz*1.7);transform.updateMatrix();drift.setMatrixAt(i,transform.matrix);
      }
      drift.count=driftCount;drift.visible=driftCount>0;if(driftCount)drift.instanceMatrix.needsUpdate=true;
      return;
    }
    const strength=clamp(1-speed/37,0,1)*clamp(1-(height-5)/25,0,1);
    if(strength<.055||surface.maxRadius<1.8){wash.count=drift.count=0;wash.visible=drift.visible=false;return;}
    const water=surface.kind==='water',snow=surface.kind==='snow';
    const radius=Math.min(3.2+height*.12,surface.maxRadius-.2),arcCount=budget.washArcs;
    const phase=time*.68,spin=time*.22,baseColor=SURFACE_COLORS[surface.kind];
    wash.material.opacity=(water?.44:snow?.19:.15)*strength;
    let rendered=0;
    for(let i=0;i<arcCount;i++){
      const ring=i<6?0:1,age=(phase+ring*.5)%1,r=radius*(water?.58+age*.46:.6+age*.4),angle=(i%6)*TAU/6+spin+ring*.3;
      transform.position.set(p.x-p.vx*.018*age,surface.y,p.z-p.vz*.018*age);transform.rotation.set(0,angle,0);transform.scale.set(r,1,r);transform.updateMatrix();
      wash.setMatrixAt(rendered,transform.matrix);wash.setColorAt(rendered,tint.copy(baseColor).multiplyScalar((water?.78:.65)+.35*(1-age)));rendered++;
    }
    wash.count=rendered;wash.visible=rendered>0;wash.instanceMatrix.needsUpdate=true;wash.instanceColor.needsUpdate=true;
    const driftCount=water?0:budget.driftCount;
    drift.material.color.copy(snow?SNOW_COLOR:surface.kind==='ash'?ASH_COLOR:surface.kind==='canyon'?CANYON_COLOR:DUST_COLOR);
    drift.material.opacity=(snow?.52:surface.kind==='ash'?.34:.28)*strength;
    for(let i=0;i<driftCount;i++){
      const age=(time*.8+i/driftCount)%1,angle=i*2.399+time*.16,r=radius*(.42+age*.56),lift=Math.sin(age*Math.PI)*(.45+height*.045),fade=Math.sin(age*Math.PI);
      transform.position.set(p.x+Math.cos(angle)*r-p.vx*.025*age,surface.y+lift,p.z+Math.sin(angle)*r-p.vz*.025*age);transform.rotation.set(age*.25,angle,0);
      const size=(snow?.16:.23)*fade;transform.scale.set(size*1.65,size*.48,size*1.2);transform.updateMatrix();drift.setMatrixAt(i,transform.matrix);
    }
    drift.count=driftCount;drift.visible=driftCount>0;if(driftCount)drift.instanceMatrix.needsUpdate=true;
  }
  function updateMist(game,time,quality){
    const countLimit=quality==='low'?8:18;
    if(!mistAnchors.length){mist.count=0;mist.visible=false;return;}
    const p=game.player,downwashReach=18;
    const wf=game.weatherFront,windShiftX=(wf?.windX||0)*.6,windShiftZ=(wf?.windZ||0)*.6;
    for(let i=0;i<countLimit;i++){
      const a=mistAnchors[i];
      const wx=a.x+Math.sin(time*.12+a.phase)*4.5+Math.sin(time*.22+a.phase)*windShiftX*.35;
      const wz=a.z+Math.cos(time*.1+a.phase)*3.8+Math.cos(time*.2+a.phase)*windShiftZ*.35;
      const dx=wx-p.x,dz=wz-p.z,d=Math.hypot(dx,dz);
      const wash=d<downwashReach&&p.y<26?(1-d/downwashReach)*clamp(1-(p.y-4)/22,0,1):0;
      const push=wash*8;
      const px=d>.01?wx+dx/d*push:wx+push,pz=d>.01?wz+dz/d*push:wz;
      const scale=a.s*(1+wash*.35);
      transform.position.set(px,a.y+Math.sin(time*.4+a.phase)*.35-wash*.85,pz);
      transform.rotation.set(0,a.phase+time*.04,0);
      transform.scale.set(scale,1,scale*.86);
      transform.updateMatrix();
      mist.setMatrixAt(i,transform.matrix);
    }
    mist.count=countLimit;
    mist.visible=countLimit>0;
    mist.instanceMatrix.needsUpdate=true;
  }
  function updateAeroOverlays(game,model,time,vrsLevel,icingLevel){
    const plane=game.aircraft==='airplane';
    washUniforms.uVrs.value=vrsLevel;
    washUniforms.uIcing.value=icingLevel;
    const needVrs=!plane&&vrsLevel>0.04;
    const needIce=icingLevel>0.04;
    if(!needVrs&&!needIce){vrsHalo.visible=false;icingOverlay.visible=false;return;}
    model.updateWorldMatrix(true,false);
    model.matrixWorld.decompose(worldPos,worldQuat,worldScale);
    if(needVrs){
      vrsHalo.visible=true;
      haloAnchor.set(0,1.78,0.05).applyMatrix4(model.matrixWorld);
      vrsHalo.position.copy(haloAnchor);
      vrsHalo.quaternion.copy(worldQuat);
      const pulse=0.96+0.08*Math.sin(time*10.0)*vrsLevel;
      vrsHalo.scale.set(pulse,0.75+vrsLevel*0.45,pulse);
      vrsHalo.material.opacity=clamp(vrsLevel*0.54,0,0.58);
      vrsHalo.material.color.copy(VRS_BASE_COLOR).lerp(VRS_WARN_COLOR,clamp((vrsLevel-0.5)*1.4,0,0.75));
    }else{
      vrsHalo.visible=false;
    }
    if(needIce){
      icingOverlay.visible=true;
      iceAnchor.set(0,0.14,plane?-0.35:0.05).applyMatrix4(model.matrixWorld);
      icingOverlay.position.copy(iceAnchor);
      icingOverlay.quaternion.copy(worldQuat);
      icingOverlay.scale.set(plane?4.35:1.72,plane?0.88:1.24,plane?3.15:2.75);
      icingOverlay.material.opacity=clamp(icingLevel*0.34,0,0.38);
    }else{
      icingOverlay.visible=false;
    }
  }
  let lastQuality=null;
  function update(game,model,time,dt,options={}){
    if(disposed)return;
    const p=game?.player;
    if(p&&world)sampleSurface(p.x,p.z,model?.position?.y??p.y??18);
    if(!p||!model||!world||options.reduceMotion){group.visible=false;reset();return;}
    group.visible=true;
    time=Number.isFinite(time)?time:0;dt=Number.isFinite(dt)?Math.max(0,dt):0;
    washUniforms.uTime.value=time;
    washUniforms.uIsWater.value=surface.kind==='water'?1:0;
    const quality=options.quality==='low'?'low':'high';
    const vrsLevel=clamp(p.vrs??0,0,1),icingLevel=clamp(p.icing??0,0,1);
    if(time===lastTime&&dt===0&&quality===lastQuality&&p.x===lastX&&p.z===lastZ&&vrsLevel===lastVrs&&icingLevel===lastIcing)return;
    if(time<lastTime||Math.hypot(p.x-lastX,p.z-lastZ)>24)reset();
    const budget=getRenderQuality(quality);
    updateTrails(game,model,time,dt,budget);updateWash(game,model,time,budget);updateMist(game,time,quality);updateAeroOverlays(game,model,time,vrsLevel,icingLevel);
    lastTime=time;lastX=p.x;lastZ=p.z;lastQuality=quality;lastVrs=vrsLevel;lastIcing=icingLevel;
  }
  function dispose(){
    if(disposed)return;disposed=true;
    vrsHalo.geometry.dispose();vrsHalo.material.dispose();vrsHalo.removeFromParent();
    icingOverlay.geometry.dispose();icingOverlay.material.dispose();icingOverlay.removeFromParent();
    for(const mesh of [trails,wash,drift,mist]){mesh.dispose();mesh.geometry.dispose();mesh.material.dispose();}
    mistTex?.dispose();
    group.removeFromParent();world=mission=layout=null;mistAnchors=[];
  }
  group.userData={setWorld,reset,update,dispose,trails,wash,drift,mist,vrsHalo,icingOverlay,washUniforms,getSurfaceKind:()=>surface.kind,getSurfaceState:()=>({kind:surface.kind,y:surface.y,maxRadius:surface.maxRadius})};
  return group;
}
