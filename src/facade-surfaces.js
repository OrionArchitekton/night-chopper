import * as THREE from 'three';
import { createFacadePbrMaps } from './procedural-textures.js';

// The atlas describes materials, not a fixed number of features per building.
// A tile contains 12 siding ribs, 3.5 x 8 bricks, two sheet-metal panels or five
// standing roof seams. Opening-specific tiles retain their authored proportions.
export const FACADE_TILE_METRES = Object.freeze({
  0: [1.8, 3.2], 1: [.84, .60], 2: [2.4, 3.0],
  3: [4, 4], 4: [1.65, 3.2], 5: [3.6, 3.6], 6: [0, .96]
});

// Linear-light means measured from the existing atlas's 120px content areas.
// Features converge to their own material mean before their mip footprint can
// reach a neighbouring atlas tile. No distant brick/roof aliasing or tile bleed.
const average = [
  [.4757,.5011,.4200], [.4557,.3103,.2251], [.4747,.5101,.4676], [.4988,.4524,.3370],
  [.3135,.3809,.3789], [.1888,.2259,.2295], [.2161,.2684,.2547], [.3213,.2074,.0868],
  [.0943,.2147,.2428], [.3878,.2449,.1157], [.6597,.6342,.5102], [.1262,.1664,.1622],
  [.1557,.2345,.2304], [.2014,.2450,.2239], [.2436,.2869,.2544], [.2175,.2272,.1756]
];

function finishFacade(material, kind) {
  const state = material.userData.facadeSurface;
  const required = ['map_fragment','color_fragment','roughnessmap_fragment',
    'metalnessmap_fragment','normal_fragment_begin','normal_fragment_maps','emissivemap_fragment'];
  material.customProgramCacheKey = () => `metric-architectural-facade-2/${kind}`;
  material.onBeforeCompile = shader => {
    if (!shader.vertexShader.includes('#include <begin_vertex>') ||
      !required.every(name => shader.fragmentShader.includes(`#include <${name}>`))) {
      state.shaderReady = false;
      state.shaderFallback = true;
      return; // Complete original atlas/PBR path if Three's integration changes.
    }
    state.shaderReady = true;
    state.shaderFallback = false;
    shader.vertexShader = `
      attribute vec4 facadeMetric;
      varying vec4 vFacadeMetric;
      varying vec2 vFacadeSourceUv;
      varying vec3 vFacadeWorld;
      varying vec3 vFacadeFaceNormal;
    ` + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vFacadeMetric = facadeMetric;
      vFacadeSourceUv = uv;
      vFacadeWorld = (modelMatrix * vec4(transformed, 1.)).xyz;
      vFacadeFaceNormal = normalize(mat3(modelMatrix) * normal);
    `);
    shader.fragmentShader = `
      varying vec4 vFacadeMetric;
      varying vec2 vFacadeSourceUv;
      varying vec3 vFacadeWorld;
      varying vec3 vFacadeFaceNormal;
      float facadeHash(vec2 p) {
        vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33);
        return fract((q.x+q.y)*q.z);
      }
      vec3 facadeAverage(float id) {
        ${average.map((rgb,i)=>`if (id < ${(i+.5).toFixed(1)}) return vec3(${rgb.map(x=>x.toFixed(4)).join(',')});`).join('\n')}
        return vec3(.3);
      }
      float facadeRect(vec2 p, vec2 lo, vec2 hi, vec2 aa) {
        vec2 lower=smoothstep(lo-aa,lo+aa,p);
        vec2 upper=1.-smoothstep(hi-aa,hi+aa,p);
        return lower.x*lower.y*upper.x*upper.y;
      }
    ` + shader.fragmentShader;

    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `
      float facadeId=floor(vFacadeMetric.z+.5);
      vec2 facadeOrigin=vec2(mod(facadeId,4.),3.-floor(facadeId/4.))*.25;
      const float facadeInset=4.5/512.;
      const float facadeSpan=.25-2.*facadeInset;
      vec2 facadeLocal=(vFacadeSourceUv-facadeOrigin-vec2(facadeInset))/facadeSpan;
      vec2 facadeFrameUv=facadeLocal;
      ${Object.entries(FACADE_TILE_METRES).map(([id,[u,v]])=>`if(abs(facadeId-${id}.)<.25) facadeFrameUv=vec2(${u ? `vFacadeMetric.x/${u.toFixed(3)}` : 'facadeLocal.x'},vFacadeMetric.y/${v.toFixed(3)});`).join('\n')}
      bool facadeRepeated=facadeId<6.5;
      vec2 facadeAtlasUv=facadeOrigin+vec2(facadeInset)+
        (facadeRepeated?fract(facadeFrameUv):clamp(facadeLocal,0.,1.))*facadeSpan;
      vec2 facadeDx=dFdx(facadeFrameUv)*facadeSpan;
      vec2 facadeDy=dFdy(facadeFrameUv)*facadeSpan;
      float facadeFootprint=max(length(facadeDx),length(facadeDy))*512.;
      float facadeDetail=1.-smoothstep(2.,8.,facadeFootprint);
      float facadeGradientCap=4.;
      if(facadeId<.5||abs(facadeId-4.)<.25) {
        // Siding/standing seams run along tile Y. Compression along their
        // length must not erase a cross-seam pattern that is still resolved.
        float facadeAcrossSeams=length(vec2(dFdx(facadeFrameUv.x),
          dFdy(facadeFrameUv.x)))*facadeSpan*512.;
        // Roof ribs repeat every 24 source texels, siding every 10. Preserve
        // the roof's useful two-pixel seam spacing before fading to its mean.
        facadeDetail=1.-smoothstep(facadeId<.5?2.:6.,facadeId<.5?8.:18.,facadeAcrossSeams);
        facadeGradientCap=8.;
      }else if(abs(facadeId-5.)<.25){
        // Roofing-felt joints have a substantially coarser feature scale.
        facadeDetail=1.-smoothstep(8.,24.,facadeFootprint);
        facadeGradientCap=8.;
      }
      // Cap sampling at the protected mip levels. The above blend supplies
      // the correct material average when a surface becomes subpixel. Mip 3
      // texel centers stay inside the existing 4.5px extruded atlas inset.
      facadeDx*=min(1.,facadeGradientCap/max(length(facadeDx)*512.,.0001));
      facadeDy*=min(1.,facadeGradientCap/max(length(facadeDy)*512.,.0001));
      float facadePane=0.;
      float facadeRoomLight=1.;
      vec3 facadeInterior=vec3(.10,.13,.14);
      if(facadeId>7.5&&facadeId<9.5) {
        vec2 aa=max(fwidth(facadeLocal),vec2(.001));
        facadePane=max(facadeRect(facadeLocal,vec2(4./120.,6./120.),vec2(56./120.,116./120.),aa),
          facadeRect(facadeLocal,vec2(62./120.,6./120.),vec2(115./120.,116./120.),aa));
        // The atlas source is top-down; the low cross-rail occupies y=31..35.
        facadePane*=1.-facadeRect(facadeLocal,vec2(0.,31./120.),vec2(1.,35./120.),aa);
        float paneLeft=facadeLocal.x<.5?4./120.:62./120.;
        float paneRight=facadeLocal.x<.5?56./120.:115./120.;
        vec2 roomUv=clamp(vec2((facadeLocal.x-paneLeft)/(paneRight-paneLeft),
          (facadeLocal.y-6./120.)/(110./120.)),.001,.999);
        vec3 faceNormal=normalize(vFacadeFaceNormal);
        vec3 tangent=normalize(cross(vec3(0.,1.,0.),faceNormal)+vec3(.00001,0.,0.));
        vec3 ray=normalize(vFacadeWorld-cameraPosition);
        vec3 roomRay=vec3(dot(ray,tangent)*1.20,ray.y,min(-.08,dot(ray,faceNormal))*2.15);
        vec3 safeRay=sign(roomRay+vec3(.000001))*max(abs(roomRay),vec3(.001));
        vec3 roomStart=vec3(roomUv*2.-1.,1.);
        vec3 intersections=(sign(safeRay)-roomStart)/safeRay;
        float depth=max(0.,min(intersections.x,min(intersections.y,intersections.z)));
        vec3 roomHit=clamp(roomStart+roomRay*depth,-1.,1.);
        float roomHitHash=facadeHash(floor(vec2(vFacadeWorld.x+vFacadeWorld.z,vFacadeWorld.y)/3.2));
        float occupied=step(.28,roomHitHash);
        float roomTone=facadeHash(floor(vec2(vFacadeWorld.x*1.3-vFacadeWorld.z,vFacadeWorld.y*.7)/2.8));
        float roomFurniture=facadeHash(floor(vec2(vFacadeWorld.x*2.1+vFacadeWorld.z*1.7,vFacadeWorld.y*1.4)/2.4));
        float backWall=1.-smoothstep(.92,.995,max(abs(roomHit.x),abs(roomHit.y)));
        float ceiling=smoothstep(.90,.995,roomHit.y);
        float floorShade=smoothstep(.90,.995,-roomHit.y);
        float pillar=1.-smoothstep(.04,.16,abs(roomHit.x-(roomTone-.5)*1.1))*step(.2,backWall);
        // Multi-tiered office desk, chair & shelf silhouettes near the back wall
        float deskBand=smoothstep(-.92,-.32,roomHit.y)*(1.-smoothstep(-.26,-.12,roomHit.y))*step(.32,roomFurniture)*step(.2,backWall);
        float shelfSilhouette=smoothstep(-.88,.35,roomHit.y)*step(.66,abs(roomHit.x-(roomTone-.5)*.9))*step(.42,roomFurniture)*step(.22,backWall);
        float curtain=step(.55,roomFurniture)*(1.-smoothstep(.12,.26,min(roomUv.x,1.-roomUv.x)))*.58;
        float ceilingStrips=ceiling*smoothstep(.35,.72,sin(roomHit.x*11.+roomTone*6.28)*.5+.5)*step(.15,1.-abs(roomHit.z))*(.48+.52*occupied);
        float fixture=ceiling*smoothstep(.42,.74,1.-abs(roomHit.x))*step(.15,1.-abs(roomHit.z))*(.45+.55*occupied);
        float blinds=step(.48,roomTone)*smoothstep(.15,.85,roomUv.y)*pow(.5+.5*sin(roomUv.y*36.),3.)*.45;
        vec3 warmWall=mix(vec3(.30,.21,.13),mix(vec3(.13,.22,.26),vec3(.26,.25,.20),step(.78,roomTone)),step(.52,roomTone));
        vec3 roomBase=mix(vec3(.036,.050,.064),warmWall,occupied*(.48+.52*backWall));
        roomBase*=(1.-ceiling*.24+floorShade*.12)*(1.-.32*pillar)*(1.-deskBand*.38-shelfSilhouette*.28)*(1.-curtain*.42)*(1.-blinds);
        vec3 ceilingGlow=mix(vec3(.34,.27,.18),vec3(.22,.32,.36),step(.62,roomTone));
        // Subtle glass Fresnel exterior sky glaze on window panes
        float glassFresnel=pow(1.-abs(dot(faceNormal,-ray)),3.0);
        vec3 glassTint=${kind==='canyon'||kind==='citadel'?'vec3(.38,.34,.29)':kind==='wildfire'||kind==='volcano'?'vec3(.36,.23,.18)':'vec3(.20,.31,.40)'};
        facadeRoomLight=clamp((.35+.65*backWall-.18*ceiling+.10*floorShade+fixture*.44+ceilingStrips*.24)*(1.-blinds*.52)*(1.-curtain*.35)*mix(.42,1.18,occupied),.18,1.28);
        facadeInterior=mix(roomBase+ceilingGlow*(fixture+ceilingStrips*.55),glassTint,glassFresnel*.44);
      }
      #ifdef USE_MAP
        vec4 facadeTexel=textureGrad(map,facadeAtlasUv,facadeDx,facadeDy);
        if(facadeRepeated)facadeTexel.rgb=mix(facadeAverage(facadeId),facadeTexel.rgb,facadeDetail);
        // Glass keeps the frame and mullions. Only the pane loses its painted
        // diagonal highlight; the PBR environment now provides the reflection.
        facadeTexel.rgb=mix(facadeTexel.rgb,facadeInterior,facadePane);
        diffuseColor*=facadeTexel;
      #endif
    `);
    shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      float facadeWall=1.-smoothstep(.35,.70,abs(vFacadeFaceNormal.y));
      float facadeHeight=max(0.,vFacadeWorld.y-1.05);
      float facadeContact=(1.-smoothstep(.08,1.8,facadeHeight))*facadeWall;
      float facadeCavity=clamp(vFacadeMetric.w,0.,1.);
      diffuseColor.rgb*=1.-.22*facadeContact;
      diffuseColor.rgb*=1.-.24*facadeCavity;
      float facadeGrime=0.;
      if(facadeId<3.5) {
        // Accumulation follows the foundation and the existing panel seams;
        // it is not a freestanding checker or all-over dirt overlay.
        float column=facadeHash(vec2(floor(vFacadeMetric.x/.42),floor(vFacadeMetric.z)));
        float streak=pow(.5+.5*sin(vFacadeMetric.x*15.+column*3.),4.);
        float fade=1.-smoothstep(.8,3.,facadeHeight);
        facadeGrime=facadeWall*fade*(.35+.65*streak);
        diffuseColor.rgb*=1.-facadeGrime*${kind==='rain'?'.13':'.065'};
      }
    `);
    shader.fragmentShader = shader.fragmentShader.replace('#include <roughnessmap_fragment>', `
      float roughnessFactor=roughness;
      #ifdef USE_ROUGHNESSMAP
        float facadeRough=textureGrad(roughnessMap,facadeAtlasUv,facadeDx,facadeDy).g;
        if(facadeRepeated)facadeRough=mix(facadeId<.5?.60:facadeId<1.5?.86:
          facadeId<2.5?.64:facadeId<3.5?.91:facadeId<4.5?.68:facadeId<5.5?.94:.56,facadeRough,facadeDetail);
        roughnessFactor*=facadeRough;
      #endif
      roughnessFactor=mix(roughnessFactor,.12,facadePane);
      roughnessFactor=clamp(roughnessFactor+facadeCavity*.08${kind==='rain'?'-facadeGrime*.20-.08':kind==='harbor'||kind==='canal'?'-facadeContact*.08':''},.10,.98);
    `);
    shader.fragmentShader = shader.fragmentShader.replace('#include <metalnessmap_fragment>', `
      float metalnessFactor=metalness;
      #ifdef USE_METALNESSMAP
        float facadeMetal=textureGrad(metalnessMap,facadeAtlasUv,facadeDx,facadeDy).b;
        if(facadeRepeated)facadeMetal=mix(facadeId<.5?.04:facadeId<1.5?0.:
          facadeId<2.5?.03:facadeId<3.5?0.:facadeId<4.5?.38:facadeId<5.5?0.:.04,facadeMetal,facadeDetail);
        metalnessFactor*=facadeMetal;
      #endif
      metalnessFactor*=1.-facadePane;
    `);
    shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>',
      THREE.ShaderChunk.normal_fragment_begin.replaceAll('vNormalMapUv','facadeFrameUv'));
    shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_maps>',
      THREE.ShaderChunk.normal_fragment_maps
        .replaceAll('texture2D( normalMap, vNormalMapUv )','textureGrad(normalMap,facadeAtlasUv,facadeDx,facadeDy)')
        .replace('mapN.xy *= normalScale;', 'mapN.xy *= normalScale * mix(1.,facadeDetail,float(facadeRepeated));'));
    shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', `
      #ifdef USE_EMISSIVEMAP
        vec3 facadeEmission=textureGrad(emissiveMap,facadeAtlasUv,facadeDx,facadeDy).rgb;
        totalEmissiveRadiance*=facadeEmission*mix(1.,facadeRoomLight,facadePane);
      #endif
    `);
  };
}

/** One map-owned atlas. Final release is explicit; GPU/context disposal keeps
 * the decoded image and the same material.map available for restoration. */
export function createFacadeSurfaceMaterial(kind='harbor', {createImage}={}) {
  const maps=createFacadePbrMaps(kind);
  const night=['harbor','canal','islands'].includes(kind);
  const dusk=['snow','rain','volcano','wildfire'].includes(kind);
  const material=new THREE.MeshStandardMaterial({vertexColors:true,roughness:1,metalness:1,
    ...maps,normalScale:new THREE.Vector2(.45,.45),emissive:new THREE.Color('#ffffff'),
    emissiveIntensity:night?1.18:dusk?.78:.46});
  material.name='Metre-scaled architectural facades';
  material.userData.authoredPhysicalFinish=true;
  const state=material.userData.facadeSurface={status:'fallback',shaderReady:false,
    shaderFallback:false,samplingVersion:2,metricAttributeBytesPerVertex:16,atlasWidth:512,atlasHeight:512};
  finishFacade(material,kind);
  let image=null,texture=null,released=false,settle=null;
  material.userData.textureReady=new Promise(resolve=>{settle=resolve;});
  function resolve(value){settle?.(value);settle=null;}
  material.userData.releaseOwnedAssets=()=>{
    if(released)return;released=true;
    resolve(false);
    if(image){image.onload=null;image.onerror=null;}
    if(material.map===texture)material.map=null;
    texture?.dispose();texture=null;image=null;
    state.status='disposed';
  };
  if(!createImage&&typeof Image==='undefined'){resolve(false);return material;}
  try {
    image=createImage?createImage():new Image();
    texture=new THREE.Texture();texture.colorSpace=THREE.SRGBColorSpace;
    texture.anisotropy=4;texture.generateMipmaps=true;
    texture.minFilter=THREE.LinearMipmapLinearFilter;texture.magFilter=THREE.LinearFilter;
    texture.name='Owned facade atlas / metre-scale materials';
    state.status='loading';
    image.onload=()=>{
      if(released||state.status!=='loading')return;
      texture.image=image;texture.needsUpdate=true;
      material.map=texture;material.needsUpdate=true;
      state.status='ready';resolve(true);
    };
    image.onerror=()=>{
      if(released||state.status!=='loading')return;
      state.status='fallback';resolve(false);
    };
    image.src=new URL('./textures/building-facades.webp',import.meta.url).href;
  } catch {
    state.status='fallback';resolve(false);
  }
  return material;
}
