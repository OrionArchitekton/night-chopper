import * as THREE from 'three';

// Material names are authored at the structure, never inferred from a color.
// This leaves snow, foliage and unclassified geometry on their original path.
const profiles = Object.freeze({
  concrete: {roughness:.88,metalness:0,relief:.36,variation:.18},
  'painted-metal': {roughness:.43,metalness:.035,relief:.055,variation:.055},
  steel: {roughness:.32,metalness:.78,relief:.035,variation:.035},
  timber: {roughness:.86,metalness:0,relief:.18,variation:.14},
  stone: {roughness:.94,metalness:0,relief:.24,variation:.20}
});
export const isLandmarkSurface = style => Object.hasOwn(profiles,style);

/** Assign one explicit semantic default to a component's primitives. Existing
 * glow/mist/wet overrides and their quality tiers continue to pass through. */
export function landmarkSurface(art, style) {
  if(!isLandmarkSurface(style))throw new Error(`Unknown landmark material: ${style}`);
  const finish=value=>value==null||value==='solid'?style:value;
  return {
    box:(c,x,y,z,w,h,d,s,t,yaw)=>art.box(c,x,y,z,w,h,d,finish(s),t,yaw),
    beam:(c,a,b,w,s,t,depth)=>art.beam(c,a,b,w,finish(s),t,depth),
    quad:(c,a,b,d,e,s,t)=>art.quad(c,a,b,d,e,finish(s),t),
    tri:(c,a,b,d,s,t)=>art.tri(c,a,b,d,finish(s),t)
  };
}

function finishLandmark(material, style, wet) {
  const profile=profiles[style];
  material.customProgramCacheKey=()=>`landmark-surface-1/${style}/${wet?'wet':'dry'}`;
  material.onBeforeCompile=shader=>{
    const vertex='#include <begin_vertex>', color='#include <color_fragment>';
    const roughness='#include <roughnessmap_fragment>', normals='#include <normal_fragment_maps>';
    if(!shader.vertexShader.includes(vertex)||![color,roughness,normals].every(h=>shader.fragmentShader.includes(h)))return;
    shader.vertexShader=`varying vec3 vLandmarkP;\nvarying vec3 vLandmarkN;\n`+shader.vertexShader.replace(vertex,`${vertex}
      vLandmarkP=(modelMatrix*vec4(transformed,1.0)).xyz;
      vLandmarkN=normalize(mat3(modelMatrix)*normal);
    `);
    shader.fragmentShader=`
      varying vec3 vLandmarkP;
      varying vec3 vLandmarkN;
      float landmarkHash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
      float landmarkNoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(landmarkHash(i),landmarkHash(i+vec2(1,0)),f.x),mix(landmarkHash(i+vec2(0,1)),landmarkHash(i+vec2(1,1)),f.x),f.y);}
    `+shader.fragmentShader
      // The concrete image depicts a 4 m square. Triplanar projection avoids
      // stretching it from a thin quay cap across a tall wall or pitched face.
      .replace('#include <map_fragment>',`
        float landmarkRelief=0.;
        #ifdef USE_MAP
          vec3 lmWeights=pow(abs(normalize(vLandmarkN)),vec3(5.));
          lmWeights/=max(dot(lmWeights,vec3(1.)),.0001);
          vec3 lmConcrete=texture2D(map,vLandmarkP.zy*.25+vec2(.17,.37)).rgb*lmWeights.x
            +texture2D(map,vLandmarkP.xz*.25+vec2(.41,.13)).rgb*lmWeights.y
            +texture2D(map,vLandmarkP.xy*.25).rgb*lmWeights.z;
          float lmLuma=dot(lmConcrete,vec3(.2126,.7152,.0722));
          diffuseColor.rgb*=mix(vec3(1.),clamp(lmConcrete*3.15,vec3(.52),vec3(1.55)),.72);
          landmarkRelief=(lmLuma-.30)*.18;
        #endif
      `)
      .replace(color,`${color}
        vec3 lmN=abs(normalize(vLandmarkN));
        vec2 lmFace=lmN.y>.6?vLandmarkP.xz:lmN.x>lmN.z?vLandmarkP.zy:vLandmarkP.xy;
        float lmBroad=landmarkNoise(lmFace*.18);
        float lmFine=landmarkNoise(lmFace*2.3);
        float lmSurface=lmBroad*.7+lmFine*.3;
        ${style==='timber'?`
          float lmGrain=sin(lmFace.x*36.+landmarkNoise(vec2(lmFace.x*.6,lmFace.y*.09))*8.);
          float lmGrainFade=1.-smoothstep(.4,1.8,fwidth(lmFace.x*36.));
          lmSurface+=lmGrain*lmGrainFade*.17;
          landmarkRelief+=lmGrain*lmGrainFade*.012;
        `:style==='stone'?`
          float lmBed=sin(vLandmarkP.y*2.1+lmBroad*4.);
          lmSurface+=lmBed*.12;
          landmarkRelief+=lmBed*.012;
        `:''}
        diffuseColor.rgb*=1.+(lmSurface-.5)*${(profile.variation*2).toFixed(4)};
        landmarkRelief+=(lmFine-.5)*.018;
        ${wet?`
          float lmDamp=(1.-smoothstep(.35,2.0,vLandmarkP.y))*(.7+.3*lmBroad);
          diffuseColor.rgb*=1.-lmDamp*.12;
        `:''}
      `)
      .replace(roughness,`${roughness}
        roughnessFactor=clamp(roughnessFactor+(lmSurface-.5)*${style==='steel'?'.18':'.12'},.17,.98);
        ${wet?'roughnessFactor*=1.-lmDamp*.20;':''}
      `)
      .replace(normals,`${normals}
        vec3 lmDx=dFdx(-vViewPosition),lmDy=dFdy(-vViewPosition);
        vec3 lmSx=cross(lmDy,normal),lmSy=cross(normal,lmDx);
        float lmDet=dot(lmDx,lmSx);
        vec3 lmSlope=(lmSx*dFdx(landmarkRelief)+lmSy*dFdy(landmarkRelief))*sign(lmDet)/max(abs(lmDet),.00001);
        float lmStrength=${profile.relief.toFixed(4)}*(1.-smoothstep(55.,145.,length(vViewPosition)));
        normal=normalize(normal-lmSlope*lmStrength/max(1.,length(lmSlope)));
      `);
  };
}

/** One owner per mission. The image is optional: scalar PBR and procedural
 * variation are ready immediately, and a late load never reattaches a texture
 * to a mission whose materials have already been released. */
export function createLandmarkMaterialLibrary(mapKind, {createImage}={}) {
  const materials=new Map();
  const wet=mapKind==='rain';
  let image=null, texture=null, disposed=false, loaded=false, textureReady=null, resolveTexture=null;
  function loadConcrete() {
    if(textureReady)return textureReady;
    if(disposed||(!createImage&&typeof Image==='undefined'))return Promise.resolve(false);
    texture=new THREE.Texture();
    texture.colorSpace=THREE.SRGBColorSpace;
    texture.wrapS=texture.wrapT=THREE.RepeatWrapping;
    texture.anisotropy=4;
    texture.name='landmark / weathered concrete / 4 metre tile';
    image=createImage?createImage():new Image();
    textureReady=new Promise(resolve=>{resolveTexture=resolve;});
    image.onload=()=>{
      if(disposed)return;
      loaded=true;texture.image=image;texture.needsUpdate=true;
      const concrete=materials.get('concrete');
      if(concrete){concrete.map=texture;concrete.needsUpdate=true;}
      resolveTexture?.(true);resolveTexture=null;
    };
    image.onerror=()=>{if(!disposed)loaded=false;resolveTexture?.(false);resolveTexture=null;};
    image.src=new URL('./textures/weathered-concrete.webp',import.meta.url).href;
    return textureReady;
  }
  return {
    get(style) {
      if(disposed)throw new Error('Landmark materials are disposed');
      if(!isLandmarkSurface(style))return null;
      if(!materials.has(style)){
        const p=profiles[style];
        const roughness=wet?Math.max(.22,p.roughness*.76):p.roughness;
        const material=new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness,metalness:p.metalness});
        material.name=`Landmark ${style}`;
        material.userData.landmarkSurface=style;
        finishLandmark(material,style,wet);
        materials.set(style,material);
        if(style==='concrete'){material.userData.textureReady=loadConcrete();if(loaded)material.map=texture;}
      }
      return materials.get(style);
    },
    dispose() {
      if(disposed)return;
      disposed=true;
      resolveTexture?.(false);resolveTexture=null;
      if(image){image.onload=null;image.onerror=null;}
      for(const material of materials.values()){
        if(material.map===texture)material.map=null;
        material.dispose();
      }
      materials.clear();texture?.dispose();image=null;texture=null;
    }
  };
}
