import * as THREE from 'three';

// Material names are authored at the structure, never inferred from a color.
// This leaves snow, foliage and unclassified geometry on their original path.
const profiles = Object.freeze({
  concrete: {roughness:.88,metalness:0,relief:.006,variation:.055},
  'painted-metal': {roughness:.51,metalness:.035,relief:.0002,variation:.030},
  steel: {roughness:.38,metalness:.78,relief:.0004,variation:.025},
  timber: {roughness:.86,metalness:0,relief:.0018,variation:.100},
  stone: {roughness:.94,metalness:0,relief:.003,variation:.120},
  masonry: {roughness:.90,metalness:0,relief:.007,variation:.050},
  brick: {roughness:.90,metalness:0,relief:.004,variation:.060},
  fabric: {roughness:.98,metalness:0,relief:.00005,variation:.022}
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
  const state=material.userData.landmarkFinish;
  material.customProgramCacheKey=()=>`landmark-surface-2/${style}/${wet?'wet':'dry'}`;
  material.onBeforeCompile=shader=>{
    const vertex='#include <begin_vertex>', color='#include <color_fragment>';
    const roughness='#include <roughnessmap_fragment>', normals='#include <normal_fragment_maps>';
    if(!shader.vertexShader.includes(vertex)||!['#include <map_fragment>',color,roughness,normals].every(h=>shader.fragmentShader.includes(h))){
      state.shaderReady=false;state.shaderFallback=true;return;
    }
    state.shaderReady=true;state.shaderFallback=false;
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
        float lmPhotoLuma=.271342;
        #ifdef USE_MAP
          vec3 lmWeights=pow(abs(normalize(vLandmarkN)),vec3(5.));
          lmWeights/=max(dot(lmWeights,vec3(1.)),.0001);
          vec3 lmConcrete=texture2D(map,vLandmarkP.zy*.25+vec2(.17,.37)).rgb*lmWeights.x
            +texture2D(map,vLandmarkP.xz*.25+vec2(.41,.13)).rgb*lmWeights.y
            +texture2D(map,vLandmarkP.xy*.25).rgb*lmWeights.z;
          lmPhotoLuma=dot(lmConcrete,vec3(.2126,.7152,.0722));
          // Measured linear luminance retains the structure's authored palette.
          diffuseColor.rgb*=mix(1.,clamp(lmPhotoLuma/.271342,.62,1.48),.68);
          landmarkRelief=(lmPhotoLuma-.271342)*${profile.relief.toFixed(5)};
        #endif
      `)
      .replace(color,`${color}
        vec3 lmN=abs(normalize(vLandmarkN));
        vec2 lmFace=lmN.y>.6?vLandmarkP.xz:lmN.x>lmN.z?vLandmarkP.zy:vLandmarkP.xy;
        float lmBroad=landmarkNoise(lmFace*.11);
        float lmFine=landmarkNoise(lmFace*2.3);
        float lmSurface=lmBroad*.85+lmFine*.15;
        float lmMortar=0.;
        float lmContact=0.;
        float lmDamp=0.;
        ${style==='timber'?`
          float lmGrain=sin(lmFace.x*220.+landmarkNoise(vec2(lmFace.x*.6,lmFace.y*.09))*8.);
          float lmGrainFade=1.-smoothstep(.4,1.8,fwidth(lmFace.x*220.));
          lmSurface+=lmGrain*lmGrainFade*.12;
          landmarkRelief+=lmGrain*lmGrainFade*.0004;
        `:style==='masonry'||style==='brick'?`
          // Metre-scale ashlar or brick courses; mortar is band-limited.
          vec2 lmUnit=${style==='brick'?'vec2(.24,.085)':'vec2(1.10,.48)'};
          float lmJointWidth=${style==='brick'?'.006':'.012'};
          vec2 lmBrick=lmFace/lmUnit;
          lmBrick.x+=.5*mod(floor(lmBrick.y),2.);
          vec2 lmCell=min(fract(lmBrick),1.-fract(lmBrick));
          vec2 lmAa=max(fwidth(lmBrick),vec2(.0001));
          vec2 lmJoint=1.-smoothstep(lmJointWidth*.5/lmUnit,
            lmJointWidth/lmUnit+lmAa,lmCell);
          float lmJointFade=1.-smoothstep(.08,.45,max(lmAa.x,lmAa.y));
          lmMortar=max(lmJoint.x,lmJoint.y)*lmJointFade;
          float lmBlock=landmarkHash(floor(lmBrick));
          diffuseColor.rgb*=1.-lmMortar*.19+(lmBlock-.5)*.035*lmJointFade;
          landmarkRelief-=lmMortar*${style==='brick'?'.003':'.007'};
        `:style==='fabric'?`
          vec2 lmThread=lmFace*760.;
          float lmWeave=sin(lmThread.x)*sin(lmThread.y);
          float lmWeaveFade=1.-smoothstep(.6,2.2,max(fwidth(lmThread.x),fwidth(lmThread.y)));
          lmSurface+=lmWeave*lmWeaveFade*.08;
          landmarkRelief+=lmWeave*lmWeaveFade*.00005;
        `:''}
        diffuseColor.rgb*=1.+(lmSurface-.5)*${(profile.variation*2).toFixed(4)};
        landmarkRelief+=(lmFine-.5)*${(profile.relief*.15).toFixed(6)};
        ${style!=='fabric'?`
          float lmWall=1.-smoothstep(.35,.8,lmN.y);
          lmContact=(1.-smoothstep(.08,1.65,max(0.,vLandmarkP.y-1.05)))*lmWall;
          diffuseColor.rgb*=1.-lmContact*.12;
          lmDamp=lmContact*(.65+.35*lmBroad);
          ${wet?'diffuseColor.rgb*=1.-lmDamp*.08;':''}
        `:''}
      `)
      .replace(roughness,`${roughness}
        roughnessFactor=clamp(roughnessFactor+(lmSurface-.5)*.065+lmMortar*.06,.24,.99);
        ${wet&&style!=='fabric'?'roughnessFactor*=1.-lmDamp*.12;':''}
      `)
      .replace(normals,`${normals}
        vec3 lmDx=dFdx(-vViewPosition),lmDy=dFdy(-vViewPosition);
        vec3 lmSx=cross(lmDy,normal),lmSy=cross(normal,lmDx);
        float lmDet=dot(lmDx,lmSx);
        vec3 lmSlope=(lmSx*dFdx(landmarkRelief)+lmSy*dFdy(landmarkRelief))*sign(lmDet)/max(abs(lmDet),.00001);
        // Relief is already in metres; a second arbitrary strength would
        // turn millimetre surface detail into centimetre embossing.
        float lmStrength=1.-smoothstep(45.,120.,length(vViewPosition));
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
  let imageState='fallback';
  const usesImage=style=>style==='concrete'||style==='masonry'||style==='brick';
  function setImageState(state){
    imageState=state;
    for(const [style,material] of materials)if(usesImage(style))material.userData.landmarkFinish.status=state;
  }
  function loadConcrete() {
    if(textureReady)return textureReady;
    if(disposed||(!createImage&&typeof Image==='undefined'))return textureReady=Promise.resolve(false);
    textureReady=new Promise(resolve=>{resolveTexture=resolve;});
    try {
      image=createImage?createImage():new Image();
      texture=new THREE.Texture();
      texture.colorSpace=THREE.SRGBColorSpace;
      texture.wrapS=texture.wrapT=THREE.RepeatWrapping;
      texture.anisotropy=4;texture.generateMipmaps=true;
      texture.minFilter=THREE.LinearMipmapLinearFilter;texture.magFilter=THREE.LinearFilter;
      texture.name='landmark / neutral mineral concrete / 4 metre tile';
      setImageState('loading');
      image.onload=()=>{
        if(disposed||imageState!=='loading')return;
        loaded=true;texture.image=image;texture.needsUpdate=true;
        for(const [style,material] of materials)if(usesImage(style)){
          material.map=texture;material.needsUpdate=true;
        }
        setImageState('ready');resolveTexture?.(true);resolveTexture=null;
      };
      image.onerror=()=>{
        if(disposed||imageState!=='loading')return;
        loaded=false;setImageState('fallback');resolveTexture?.(false);resolveTexture=null;
      };
      image.src=new URL('./textures/weathered-concrete.webp',import.meta.url).href;
    }catch{
      setImageState('fallback');resolveTexture?.(false);resolveTexture=null;
    }
    return textureReady;
  }
  return {
    get(style) {
      if(disposed)throw new Error('Landmark materials are disposed');
      if(!isLandmarkSurface(style))return null;
      if(!materials.has(style)){
        const p=profiles[style];
        const roughness=wet&&style!=='fabric'?Math.max(.30,p.roughness*.86):p.roughness;
        const material=new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness,metalness:p.metalness});
        material.name=`Landmark ${style}`;
        material.userData.landmarkSurface=style;
        material.userData.authoredPhysicalFinish=true;
        material.userData.landmarkFinish={style,status:usesImage(style)?imageState:'procedural',
          shaderReady:false,shaderFallback:false,imageRequired:usesImage(style),imageTileMetres:4,
          textureWidth:usesImage(style)?1254:0,textureHeight:usesImage(style)?1254:0};
        finishLandmark(material,style,wet);
        materials.set(style,material);
        if(usesImage(style)){
          material.userData.textureReady=loadConcrete();
          material.userData.landmarkFinish.status=imageState;
          if(loaded)material.map=texture;
        }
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
        material.userData.landmarkFinish.status='disposed';
        material.dispose();
      }
      materials.clear();texture?.dispose();image=null;texture=null;
    }
  };
}
