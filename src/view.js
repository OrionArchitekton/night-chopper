import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { SMAAPass } from 'three/examples/jsm/postprocessing/SMAAPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { GP01Assets, bossVisual, bossStageModelKey, applyBossDamageStage } from './gp01-assets.js';
import { createSurfacePolish } from './surface-polish.js';
import { createProjectileMeshes } from './projectile-meshes.js';
import { framePortraitHangar } from './portrait-hangar.js';
import { SoftwareRenderer } from './software-renderer.js';
import { createWorld, createHelicopter, createSurvivor, createBeacon } from './world.js';
import { createAirplane } from './airplane.js';
import { createFrostlineCable } from './frostline-cable-visual.js';
import { createInterceptor, poseInterceptor, createInterceptorLabels, positionInterceptorLabels } from './interceptor-visual.js';
import { createWingmateVisual } from './wingmate-visual.js';
import { createAtmosphere } from './atmosphere.js';
import { createFlightEffects } from './flight-effects.js';
import { applyMissionLighting, buildBiomeEnvironment, MissionHdrProbe } from './mission-lighting.js';
import { HEIGHT_FOG_FACTOR_GLSL } from './mission-height-fog.js';
import { createMissionSkyMaterial } from './mission-sky.js';
import { MissionSkyBackdrop, applySkyBackdrop } from './sky-backdrop.js';
import { createWaterReflection, waterReflectionAllowed, REFLECTION_SKIP_LAYER } from './water-reflection.js';
import { getRenderQuality } from './render-quality.js';
import { createRescuePlatform, createRoleEnemy, createMapHazard, createBombWarning, createBossSignal } from './dynamic-models.js';
import { poseSurvivor, attachAtlasSurvivor } from './rescue-crew.js';
import { hasWorkingDeck } from './moving-rescue-vehicles.js';
import { positionRescueLabels } from './rescue-labels.js';
import { createVfxManager, createSearchlightCone } from './vfx.js';
import { DepthAoPass, ContactShadowPass, EnhancedFilmGradeShader, SceneDepthRenderPass, DEPTH_READER_LAYER, syncSharedDepth } from './post-effects.js';
import { createCsmRig } from './csm-shadows.js';
import { createMultiLightRig, attachMultiLightShader } from './multi-light.js';
import { createCloudDeck } from './cloud-deck.js';
import { upgradeDestructibleMesh } from './living-world-props.js';
import { applyBiomeBloom } from './bloom-tuning.js';
import { createWinchCable } from './winch-cable.js';
import { createWindsocks } from './windsocks.js';
import { computeSearchlightClip, rayAabbDistance } from './los-occlusion.js';
import { applyTacticalDioramaLighting, attachHeroFresnelRim, setGridBlackout } from './tactical-diorama-lighting.js';
import { updateWater, stabilizeWorldWaterClearance } from './district-water.js';
import { createStudioGraphicsRemaster, retrofitEnemyVisual } from './studio-graphics-remaster.js';
import { MISSIONS, PILOTS, clamp, lerp, dist } from './config.js';
import { getRegisteredAtlasRenderer, registerAtlasRenderer } from './atlas-pbr.js';
import { disposeSharedKtx2Loader } from './ktx2-loader.js';

let heightFogInstalled = false;
function installHeightFog() {
  if (heightFogInstalled) return;
  heightFogInstalled = true;
  THREE.ShaderChunk.fog_pars_vertex = `
#ifdef USE_FOG
\tvarying float vFogDepth;
\tvarying float vFogWorldY;
#endif
`;
  THREE.ShaderChunk.fog_vertex = `
#ifdef USE_FOG
\tvFogDepth = - mvPosition.z;
\tvFogWorldY = cameraPosition.y + dot( viewMatrix[ 1 ].xyz, mvPosition.xyz );
#endif
`;
  THREE.ShaderChunk.fog_pars_fragment = `
#ifdef USE_FOG
\tuniform vec3 fogColor;
\tvarying float vFogDepth;
\tvarying float vFogWorldY;
\t#ifdef FOG_EXP2
\t\tuniform float fogDensity;
\t#else
\t\tuniform float fogNear;
\t\tuniform float fogFar;
\t#endif
#endif
`;
  THREE.ShaderChunk.fog_fragment = `
#ifdef USE_FOG
\t#ifdef FOG_EXP2
${HEIGHT_FOG_FACTOR_GLSL}
\t#else
\t\tfloat fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
\t#endif
\tvec3 flightFogColor = fogColor;
\t#ifdef TONE_MAPPING
\t\t// Three r180 uploads fogColor in linear-sRGB. Tone-map and encode once
\t\t// on the direct-render path; inside EffectComposer TONE_MAPPING is off.
\t\tflightFogColor = linearToOutputTexel( vec4( toneMapping( fogColor ), 1.0 ) ).rgb;
\t#endif
\tgl_FragColor.rgb = mix( gl_FragColor.rgb, flightFogColor, fogFactor );
#endif
`;
}

const up=new THREE.Vector3(0,1,0),v=new THREE.Vector3(),sunProj=new THREE.Vector3(),camFwd=new THREE.Vector3(),dummy=new THREE.Object3D(),color=new THREE.Color(),_sparkDir=new THREE.Vector3(),_biomeCand={x:0,y:0,z:0,dist:0,color:'#ffbd76',intensity:0,flicker:false};
function createAircraftContactShadow() {
  // A soft local contact cue also works on Performance, where the sun's
  // depth-map pass is disabled. The old opaque-edged disk read as a decal.
  const size = 64, data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const dx = (x + .5) / size * 2 - 1, dy = (y + .5) / size * 2 - 1;
    const r2 = dx * dx + dy * dy;
    const opacity = Math.exp(-r2 * 2.4) * Math.pow(Math.max(0, 1 - r2), 1.2);
    const i = (y * size + x) * 4, a = Math.round(opacity * 255);
    data[i] = data[i + 1] = data[i + 2] = a; data[i + 3] = 255;
  }
  const alphaMap = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  alphaMap.minFilter = alphaMap.magFilter = THREE.LinearFilter;
  alphaMap.needsUpdate = true;
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(4.8, 32), new THREE.MeshBasicMaterial({
    color: '#020914', transparent: true, opacity: .3, alphaMap, depthWrite: false
  }));
  shadow.name = 'Soft aircraft contact shadow';
  shadow.rotation.x = -Math.PI / 2;
  return shadow;
}
function detectSoftwareRenderer(renderer){
  try{
    const gl=renderer?.getContext?.();if(!gl)return true;
    const ext=gl.getExtension?.('WEBGL_debug_renderer_info');
    const info=ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER);
    return /swiftshader|llvmpipe|software|mesa offscreen/i.test(String(info||''));
  }catch{return false;}
}
function hasHighEffectsQueryFlag() {
  try {
    const raw = globalThis.location?.search || '';
    return typeof URLSearchParams === 'function' && new URLSearchParams(raw).get('highEffects') === '1';
  } catch {
    return false;
  }
}
function reviewsHighEffects(view) {
  return Boolean(view.highEffectsReview || hasHighEffectsQueryFlag());
}
function usesBloom(view) {
  return Boolean(view.composer && view.bloomPass?.enabled && !view.compatibility && (!view.isSoftwareGl || reviewsHighEffects(view)));
}
function drawFlightFrame(view) {
  if (usesBloom(view)) {
    view.syncComposerDepthUniforms?.();
    view.contactShadowPass?.setSunDirection?.(view._sunOffset, view.camera);
    view.composer.render();
  } else {
    syncSharedDepth(null);
    view.camera?.layers?.enable?.(DEPTH_READER_LAYER);
    view.renderer?.render?.(view.scene, view.camera);
  }
}
function disposePostProcessing(view) {
  // EffectComposer owns its two targets and copy pass. The application owns
  // the passes it adds. Three r180 omits the luminosity material in bloom.dispose().
  syncSharedDepth(null);
  view.bloomPass?.materialHighPassFilter.dispose();
  view.bloomPass?.dispose();
  view.depthAoPass?.dispose?.();
  view.contactShadowPass?.dispose?.();
  view.mainDepthTexture?.dispose?.();
  view.smaaPass?.dispose?.();
  view.gradePass?.material?.dispose?.();
  view.gradePass?.dispose?.();
  view.outputPass?.dispose();
  view.renderPass?.dispose();
  view.composer?.dispose();
  view.renderPass = view.depthAoPass = view.contactShadowPass = view.mainDepthTexture = view.bloomPass = view.smaaPass = view.gradePass = view.outputPass = view.composer = null;
}
function mergeStaticMeshParts(parts, { keepVertexColors = false } = {}) {
  const _m = new THREE.Matrix4();
  const _p = new THREE.Vector3();
  const _e = new THREE.Euler();
  const _q = new THREE.Quaternion();
  const _s = new THREE.Vector3();
  const _c = new THREE.Color();
  const geos = parts.map(({ geo, pos, rot, scale, color = '#ffffff' }) => {
    const owned = geo.index ? geo.toNonIndexed() : geo;
    if (owned !== geo) geo.dispose();
    for (const attrName of Object.keys(owned.attributes)) {
      if (attrName !== 'position' && attrName !== 'normal' && attrName !== 'uv') {
        owned.deleteAttribute(attrName);
      }
    }
    _p.set(...(pos ?? [0, 0, 0]));
    _e.set(...(rot ?? [0, 0, 0]));
    _q.setFromEuler(_e);
    _s.set(...(scale ?? [1, 1, 1]));
    _m.compose(_p, _q, _s);
    owned.applyMatrix4(_m);
    if (keepVertexColors) {
      const count = owned.attributes.position.count;
      const rgb = new Float32Array(count * 3);
      _c.set(color);
      for (let i = 0; i < count; i++) _c.toArray(rgb, i * 3);
      owned.setAttribute('color', new THREE.BufferAttribute(rgb, 3));
    }
    return owned;
  });
  const merged = mergeGeometries(geos, false);
  for (const g of geos) g.dispose();
  if (!merged) throw new Error('Failed to merge static destructible mesh parts');
  return merged;
}
export function createDestructibleMesh(kind='fuel',opts={}){
  const group=new THREE.Group();
  const isCapacitor=kind==='capacitor',isCryo=kind==='cryo',isRadar=kind==='radar';
  const bodyColor=isRadar?'#2f3747':isCryo?'#287c96':isCapacitor?'#2b5d7a':'#c94b35';
  const trimColor=isRadar?'#8fa4bf':isCryo?'#8fd8e6':isCapacitor?'#6cb8d4':'#d99546';
  const tetherColor=isRadar?'#566378':isCryo?'#5a8d9e':isCapacitor?'#4e7f98':'#5c6d78';
  const bodyMat=new THREE.MeshStandardMaterial({color:'#ffffff',vertexColors:true,roughness:.36,metalness:.58});
  const trimMat=isRadar?new THREE.MeshStandardMaterial({color:trimColor,roughness:.38,metalness:.52}):null;
  const glowMat=new THREE.MeshBasicMaterial({color:isRadar?'#ff66d9':isCryo?'#aefaff':isCapacitor?'#79f6ff':'#ffba6b',toneMapped:false});
  const supportMat=new THREE.MeshStandardMaterial({color:'#ffffff',vertexColors:true,roughness:.46,metalness:.62});
  const markPrim=m=>{m.userData.primitiveSilo=true;return m;};
  // Pressurized industrial silo tank with domed ends and trim merged into one mesh
  const primParts=[
    {geo:new THREE.CylinderGeometry(1.14,1.14,2.45,14),color:bodyColor},
    {geo:new THREE.SphereGeometry(1.13,14,8,0,Math.PI*2,0,Math.PI/2),pos:[0,1.22,0],scale:[1,.52,1],color:'#1d2b38'},
    {geo:new THREE.SphereGeometry(1.13,14,8,0,Math.PI*2,Math.PI/2,Math.PI/2),pos:[0,-1.22,0],scale:[1,.48,1],color:'#1d2b38'},
    {geo:new THREE.TorusGeometry(1.2,.09,6,16),pos:[0,-.35,0],rot:[Math.PI/2,0,0],color:trimColor},
    {geo:new THREE.TorusGeometry(1.2,.09,6,16),pos:[0,1.05,0],rot:[Math.PI/2,0,0],color:trimColor}
  ];
  const band=markPrim(new THREE.Mesh(new THREE.CylinderGeometry(1.2,1.2,.36,14),glowMat));band.position.y=.42;
  // Kind-specific industrial fins / Tesla coils / pressure manifolds / radar dish
  if(isRadar){
    const dishGroup=new THREE.Group();
    dishGroup.position.y=2.05;
    const dish=new THREE.Mesh(new THREE.SphereGeometry(1.05,14,10,0,Math.PI*2,0,Math.PI*.42),trimMat);
    dish.rotation.x=Math.PI*.38;
    const feed=new THREE.Mesh(new THREE.CylinderGeometry(.08,.08,.95,6),glowMat);
    feed.rotation.x=Math.PI*.38;
    feed.position.set(0,.42,.38);
    dishGroup.add(dish,feed);
    group.add(dishGroup);
    group.userData.dish=dishGroup;
  }else if(isCapacitor){
    const coils=markPrim(new THREE.Mesh(mergeStaticMeshParts(
      [-.78,.02,.82].map(y=>({geo:new THREE.TorusGeometry(1.38,.08,6,16),pos:[0,y,0],rot:[Math.PI/2,0,0]}))
    ),glowMat));
    group.add(coils);
  }else if(isCryo){
    for(let i=0;i<4;i++){
      const a=i*Math.PI/2;
      primParts.push({geo:new THREE.BoxGeometry(.16,2.1,.42),pos:[Math.cos(a)*1.24,0,Math.sin(a)*1.24],rot:[0,-a,0],color:trimColor});
    }
  }else{
    for(const side of [-1,1]){
      primParts.push({geo:new THREE.CylinderGeometry(.14,.14,2.5,8),pos:[side*1.26,0,0],color:trimColor});
    }
  }
  const primBody=markPrim(new THREE.Mesh(mergeStaticMeshParts(primParts,{keepVertexColors:true}),bodyMat));
  // Spinning top hazard beacon + cage
  const beacon=new THREE.Group();beacon.position.y=isRadar?3.25:2.28;
  const beaconMesh=new THREE.Mesh(mergeStaticMeshParts([
    {geo:new THREE.OctahedronGeometry(.46,0)},
    {geo:new THREE.TorusGeometry(.72,.055,5,14),rot:[Math.PI/2,0,0]}
  ]),glowMat);
  beacon.add(beaconMesh);
  // Structural 3-leg industrial pylon tower + central cage + concrete footing
  const supportParts=[
    {geo:new THREE.CylinderGeometry(.26,.42,16.4,6),pos:[0,-9.5,0],color:tetherColor}
  ];
  for(let i=0;i<3;i++){
    const a=i*Math.PI*2/3;
    supportParts.push({
      geo:new THREE.CylinderGeometry(.11,.15,16.2,6),
      pos:[Math.cos(a)*.82,-9.5,Math.sin(a)*.82],
      rot:[-Math.sin(a)*.04,0,Math.cos(a)*.04],
      color:'#1d2b38'
    });
  }
  supportParts.push(
    {geo:new THREE.CylinderGeometry(.95,1.45,.9,8),pos:[0,-16.05,0],color:'#1d2b38'},
    {geo:new THREE.CylinderGeometry(1.6,1.75,.38,8),pos:[0,-16.65,0],color:'#1d2b38'},
    {geo:new THREE.CylinderGeometry(.76,.88,.45,8),pos:[0,-1.72,0],color:isRadar?'#ff66d9':isCryo?'#aefaff':isCapacitor?'#79f6ff':'#ffba6b'}
  );
  const supportMesh=new THREE.Mesh(mergeStaticMeshParts(supportParts,{keepVertexColors:true}),supportMat);
  group.add(primBody,band,beacon,supportMesh);
  let disposed=false;
  const cleanups=[];
  group.userData.beacon=beacon;
  group.userData.band=band;
  group.userData.glowMat=glowMat;
  group.userData.baseGlow=glowMat.color.clone();
  group.userData.atlasReady=upgradeDestructibleMesh(group,kind,{
    loader:opts.loader,
    isDisposed:()=>disposed,
    onCleanup:fn=>cleanups.push(fn),
  });
  group.userData.dispose=()=>{
    if(disposed)return;
    disposed=true;
    for(const fn of cleanups.splice(0)){try{fn();}catch{}}
    const geometries=new Set(),materials=new Set(),textures=new Set();
    group.traverse(o=>{if(o.isInstancedMesh)o.dispose();if(o.geometry)geometries.add(o.geometry);for(const m of Array.isArray(o.material)?o.material:o.material?[o.material]:[]){materials.add(m);for(const value of Object.values(m))if(value?.isTexture)textures.add(value);}});
    textures.forEach(t=>t.dispose());geometries.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());
    group.removeFromParent();
  };
  return group;
}
const disposeModel = group => {
  if(!group)return;if(group.userData?.dispose){group.userData.dispose();return;}
  const geometries=new Set(),materials=new Set(),textures=new Set();
  group.traverse(o=>{if(o.isInstancedMesh)o.dispose();if(o.geometry)geometries.add(o.geometry);for(const m of Array.isArray(o.material)?o.material:o.material?[o.material]:[]){materials.add(m);for(const value of Object.values(m))if(value?.isTexture)textures.add(value);}});
  textures.forEach(t=>t.dispose());geometries.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());group.removeFromParent();
};
const trackHeading=site=>{const path=site.platform?.path;if(!path||path.length<2)return 0;return Math.atan2(path[1].x-path[0].x,-(path[1].z-path[0].z));};
const initialHazard=d=>{
  const angle=d.kind==='cargo'?(d.fromAngle??0):d.path?.length>1?Math.atan2(d.path[1].x-d.path[0].x,-(d.path[1].z-d.path[0].z)):0;
  const p=d.kind==='cargo'?{x:d.anchor.x+Math.sin(angle)*d.arm,z:d.anchor.z-Math.cos(angle)*d.arm}:d.path?.[0]??d.center??{x:0,z:0};
  return {...d,...p,y:18,angle,phase:'idle',phaseProgress:0,vx:0,vz:0};
};
const createRescueLock=()=>{
  // Tactical holographic AA jammer beacon replacing flat cartoon padlock
  const group=new THREE.Group();
  const amber=new THREE.MeshBasicMaterial({color:'#ffba6b',transparent:true,opacity:.92,side:THREE.DoubleSide,depthWrite:false,forceSinglePass:true,toneMapped:false});
  const coreMat=new THREE.MeshBasicMaterial({color:'#ff7a48',transparent:true,opacity:.88,toneMapped:false});
  const outerRing=new THREE.Mesh(new THREE.RingGeometry(1.35,1.62,8),amber);
  const innerRing=new THREE.Mesh(new THREE.RingGeometry(.68,.84,8),coreMat);
  const core=new THREE.Mesh(new THREE.OctahedronGeometry(.42,0),coreMat);
  const spinner=new THREE.Group();
  for(let i=0;i<4;i++){
    const a=i*Math.PI/2+Math.PI/4;
    const bar=new THREE.Mesh(new THREE.BoxGeometry(.22,.72,.12),amber);
    bar.position.set(Math.cos(a)*1.95,Math.sin(a)*1.95,0);
    bar.rotation.z=a+Math.PI/2;
    spinner.add(bar);
  }
  group.add(outerRing,innerRing,core,spinner);
  group.userData.spinner=spinner;
  group.userData.core=core;
  group.visible=false;return group;
};

function createUpgradeRig() {
  const group = new THREE.Group();
  group.name = 'Aircraft upgrade rig';
  const armorMat = new THREE.MeshStandardMaterial({ color: '#465d70', roughness: .36, metalness: .68 });
  const gunMat = new THREE.MeshStandardMaterial({ color: '#293744', roughness: .32, metalness: .78 });
  const muzzleMat = new THREE.MeshBasicMaterial({ color: '#9fffe4', toneMapped: false });
  const exhaustMat = new THREE.MeshBasicMaterial({ color: '#ffae5a', transparent: true, opacity: .82, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const podMat = new THREE.MeshStandardMaterial({ color: '#69493b', roughness: .42, metalness: .52 });
  const aceMat = new THREE.MeshStandardMaterial({ color: '#ffd36b', emissive: '#a87216', emissiveIntensity: .38, roughness: .28, metalness: .74 });
  const navRedMat = new THREE.MeshBasicMaterial({ color: '#ff4a3d', transparent: true, opacity: .88, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const navGreenMat = new THREE.MeshBasicMaterial({ color: '#4af7a0', transparent: true, opacity: .88, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const navStrobeMat = new THREE.MeshBasicMaterial({ color: '#eefaff', transparent: true, opacity: .0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const navBeaconMat = new THREE.MeshBasicMaterial({ color: '#ff5244', transparent: true, opacity: .45, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });

  const boxGeo = new THREE.BoxGeometry(1, 1, 1);
  const cylGeo = new THREE.CylinderGeometry(.085, .095, 1.35, 8);
  cylGeo.rotateX(Math.PI / 2);
  const coneGeo = new THREE.ConeGeometry(.24, 1.05, 8);
  coneGeo.rotateX(Math.PI / 2);
  const podGeo = new THREE.CylinderGeometry(.22, .22, 1.25, 8);
  podGeo.rotateX(Math.PI / 2);
  const navGeo = new THREE.SphereGeometry(.14, 8, 6);

  const armorGroup = new THREE.Group();
  const cheekL = new THREE.Mesh(boxGeo, armorMat); cheekL.position.set(-.86, -.08, -.35); cheekL.scale.set(.18, .44, 1.85);
  const cheekR = new THREE.Mesh(boxGeo, armorMat); cheekR.position.set(.86, -.08, -.35); cheekR.scale.set(.18, .44, 1.85);
  const belly = new THREE.Mesh(boxGeo, armorMat); belly.position.set(0, -.58, -.1); belly.scale.set(1.05, .14, 2.2);
  armorGroup.add(cheekL, cheekR, belly);

  const gunsGroup = new THREE.Group();
  const gunL = new THREE.Mesh(cylGeo, gunMat); gunL.position.set(-.96, -.36, -.95);
  const gunR = new THREE.Mesh(cylGeo, gunMat); gunR.position.set(.96, -.36, -.95);
  const tipL = new THREE.Mesh(boxGeo, muzzleMat); tipL.position.set(-.96, -.36, -1.66); tipL.scale.set(.14, .14, .18);
  const tipR = new THREE.Mesh(boxGeo, muzzleMat); tipR.position.set(.96, -.36, -1.66); tipR.scale.set(.14, .14, .18);
  gunsGroup.add(gunL, gunR, tipL, tipR);

  const rotorGroup = new THREE.Group();
  const flameL = new THREE.Mesh(coneGeo, exhaustMat); flameL.position.set(-.44, .18, 2.05);
  const flameR = new THREE.Mesh(coneGeo, exhaustMat); flameR.position.set(.44, .18, 2.05);
  rotorGroup.add(flameL, flameR);

  const rocketsGroup = new THREE.Group();
  const podL = new THREE.Mesh(podGeo, podMat); podL.position.set(-1.32, -.28, -.15);
  const podR = new THREE.Mesh(podGeo, podMat); podR.position.set(1.32, -.28, -.15);
  rocketsGroup.add(podL, podR);

  const aceGroup = new THREE.Group();
  const stripeL = new THREE.Mesh(boxGeo, aceMat); stripeL.position.set(-.76, .34, -.2); stripeL.scale.set(.14, .09, 2.45);
  const stripeR = new THREE.Mesh(boxGeo, aceMat); stripeR.position.set(.76, .34, -.2); stripeR.scale.set(.14, .09, 2.45);
  const finCap = new THREE.Mesh(boxGeo, aceMat); finCap.position.set(0, .66, 2.55); finCap.scale.set(.14, .46, .72);
  aceGroup.add(stripeL, stripeR, finCap);

  const chinTurret = new THREE.Group();
  chinTurret.name = 'Helicopter chin turret';
  chinTurret.position.set(0, -.54, -1.78);
  const turretGeo = mergeStaticMeshParts([
    { geo: boxGeo.clone(), scale: [.32, .22, .38] },
    { geo: cylGeo.clone(), pos: [0, -.03, -.62], scale: [.75, .75, .82] }
  ]);
  const turretGun = new THREE.Mesh(turretGeo, gunMat);
  const turretTip = new THREE.Mesh(boxGeo, muzzleMat); turretTip.position.set(0, -.03, -1.16); turretTip.scale.set(.10, .10, .12);
  chinTurret.add(turretGun, turretTip);

  const navGroup = new THREE.Group();
  navGroup.name = 'Aviation navigation lights';
  const navPort = new THREE.Mesh(navGeo, navRedMat); navPort.position.set(-1.28, -.10, .18);
  const navStbd = new THREE.Mesh(navGeo, navGreenMat); navStbd.position.set(1.28, -.10, .18);
  const navStrobe = new THREE.Mesh(navGeo, navStrobeMat); navStrobe.position.set(0, 1.08, 4.35); navStrobe.scale.setScalar(1.35);
  const navBeacon = new THREE.Mesh(navGeo, navBeaconMat); navBeacon.position.set(0, -.58, 1.65); navBeacon.scale.setScalar(1.1);
  navGroup.add(navPort, navStbd, navStrobe, navBeacon);

  const cabinPipsGroup = new THREE.Group();
  cabinPipsGroup.name = 'Cabin occupancy pips';
  const pipGeo = new THREE.SphereGeometry(.11, 6, 5);
  const cabinPips = Array.from({ length: 6 }, (_, idx) => {
    const pipMat = new THREE.MeshBasicMaterial({ color: '#374f60', transparent: true, opacity: .34, toneMapped: false });
    const pip = new THREE.Mesh(pipGeo, pipMat);
    const side = idx % 2 === 0 ? -1 : 1;
    const row = Math.floor(idx / 2);
    pip.position.set(side * .72, -.18, -.36 + row * .42);
    pip.scale.setScalar(.68);
    pip.visible = false;
    cabinPipsGroup.add(pip);
    return pip;
  });
  cabinPipsGroup.visible = false;

  armorGroup.visible = gunsGroup.visible = rotorGroup.visible = rocketsGroup.visible = aceGroup.visible = false;
  group.add(armorGroup, gunsGroup, rotorGroup, rocketsGroup, aceGroup, chinTurret, navGroup, cabinPipsGroup);
  group.userData = {
    armorGroup, gunsGroup, rotorGroup, rocketsGroup, aceGroup, chinTurret, navGroup, navPort, navStbd, navStrobe, navBeacon,
    cabinPipsGroup, cabinPips,
    navRedMat, navGreenMat, navStrobeMat, navBeaconMat, exhaustMat,
    flameL, flameR, podL, podR, gunL, gunR, tipL, tipR, stripeL, stripeR,
    dispose() {
      for (const g of [boxGeo, cylGeo, coneGeo, podGeo, navGeo, pipGeo, turretGeo]) g.dispose();
      for (const pip of cabinPips) pip.material.dispose();
      for (const m of [armorMat, gunMat, muzzleMat, exhaustMat, podMat, aceMat, navRedMat, navGreenMat, navStrobeMat, navBeaconMat]) m.dispose();
      group.removeFromParent();
    }
  };
  return group;
}

function createPatrolSearchlight() {
  const group = new THREE.Group();
  group.name = 'Enemy patrol searchlight';
  const baseMat = new THREE.MeshStandardMaterial({ color: '#1b2734', roughness: .55, metalness: .55 });
  const bulbMat = new THREE.MeshBasicMaterial({ color: '#ffe5a8', toneMapped: false });
  const coneMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    forceSinglePass: true,
    toneMapped: false,
    uniforms: {
      uColor: { value: new THREE.Color('#ffe5a8') },
      uOpacity: { value: .14 }
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewDir;
      void main() {
        vUv = uv;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vViewDir = normalize(-mv.xyz);
        vNormalView = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uOpacity;
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewDir;
      void main() {
        float fromBulb = 1.0 - vUv.y;
        float apexFade = smoothstep(0.0, 0.12, fromBulb);
        float lengthFade = pow(clamp(vUv.y, 0.0, 1.0), 1.45) * smoothstep(0.0, 0.25, vUv.y);
        float fresnel = pow(abs(dot(normalize(vNormalView), normalize(vViewDir))), 1.45);
        float alpha = uOpacity * apexFade * lengthFade * fresnel;
        gl_FragColor = vec4(uColor * alpha, alpha);
      }
    `
  });
  const spotMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
    uniforms: {
      uColor: { value: new THREE.Color('#ffe5a8') },
      uOpacity: { value: .2 }
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uOpacity;
      varying vec2 vUv;
      void main() {
        float r = length(vUv - vec2(0.5)) * 2.0;
        float falloff = exp(-(r * r) * 4.2) * smoothstep(1.0, 0.18, r);
        float alpha = uOpacity * falloff;
        gl_FragColor = vec4(uColor * alpha, alpha);
      }
    `
  });
  const postGeo = new THREE.CylinderGeometry(.45, .75, 2.6, 10);
  const headGeo = new THREE.SphereGeometry(.55, 12, 8);
  const coneGeo = new THREE.ConeGeometry(7.2, 24, 24, 1, true);
  coneGeo.translate(0, -12, 0);
  coneGeo.rotateX(Math.PI / 2);
  const spotGeo = new THREE.CircleGeometry(6.8, 32);
  spotGeo.rotateX(-Math.PI / 2);

  const post = new THREE.Mesh(postGeo, baseMat); post.position.y = 1.3;
  const pivot = new THREE.Group(); pivot.position.y = 2.6;
  const bulb = new THREE.Mesh(headGeo, bulbMat);
  const cone = new THREE.Mesh(coneGeo, coneMat);
  cone.rotation.x = .24;
  pivot.add(bulb, cone);
  const spot = new THREE.Mesh(spotGeo, spotMat);
  spot.position.set(0, .22, -20);
  pivot.add(spot);
  group.add(post, pivot);
  group.visible = false;
  group.userData = {
    pivot, cone, spot, bulbMat, coneMat, spotMat,
    dispose() {
      for (const g of [postGeo, headGeo, coneGeo, spotGeo]) g.dispose();
      for (const m of [baseMat, bulbMat, coneMat, spotMat]) m.dispose();
      group.removeFromParent();
    }
  };
  return group;
}
function recordDecalBaseXZ(geo) {
  const pos = geo.getAttribute('position');
  const baseXZ = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    baseXZ[i * 2] = pos.getX(i);
    baseXZ[i * 2 + 1] = pos.getZ(i);
  }
  geo.userData.baseXZ = baseXZ;
  return geo;
}
function conformDecalMeshToTerrain(mesh, cx, cz, sx, sz, yaw, sampleY, clearance = 0.32) {
  const geo = mesh?.geometry;
  const baseXZ = geo?.userData?.baseXZ;
  if (!baseXZ || typeof sampleY !== 'function') return;
  const key = `${cx.toFixed(2)},${cz.toFixed(2)},${sx.toFixed(2)},${sz.toFixed(2)},${yaw.toFixed(3)},${clearance.toFixed(2)}`;
  mesh.position.set(cx, 0, cz);
  mesh.rotation.set(0, -yaw, 0);
  mesh.scale.set(1, 1, 1);
  if (mesh.userData._decalKey === key) return;
  mesh.userData._decalKey = key;
  const pos = geo.getAttribute('position');
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  for (let i = 0; i < pos.count; i++) {
    const lx = baseXZ[i * 2] * sx;
    const lz = baseXZ[i * 2 + 1] * sz;
    const wx = cx + lx * c - lz * s;
    const wz = cz + lx * s + lz * c;
    const gy = sampleY(wx, wz);
    pos.setXYZ(i, lx, (Number.isFinite(gy) ? gy : 0.5) + clearance, lz);
  }
  pos.needsUpdate = true;
  geo.computeBoundingSphere();
}
function createSoftRadialDecalTexture(size = 64) {
  const bytes = new Uint8Array(size * size * 4);
  for (let py = 0; py < size; py++) {
    const v = ((py + 0.5) / size) * 2 - 1;
    for (let px = 0; px < size; px++) {
      const u = ((px + 0.5) / size) * 2 - 1;
      const r = Math.hypot(u, v);
      const disc = r <= 1 ? Math.pow(Math.max(0, 1 - Math.max(0, (r - 0.72) / 0.28)), 1.4) * (0.55 + 0.45 * r) : 0;
      const idx = (py * size + px) * 4;
      const a = Math.round(Math.min(1, disc) * 255);
      bytes[idx] = bytes[idx + 1] = bytes[idx + 2] = a;
      bytes[idx + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(bytes, size, size, THREE.RGBAFormat);
  tex.minFilter = tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}
function createBossTelegraphVisual() {
  const group = new THREE.Group();
  group.name = 'Boss attack telegraph';
  const ringGeo = new THREE.RingGeometry(0.84, 1.0, 48, 3);
  ringGeo.rotateX(-Math.PI / 2);
  recordDecalBaseXZ(ringGeo);
  const fillGeo = new THREE.PlaneGeometry(2, 2, 16, 16);
  fillGeo.rotateX(-Math.PI / 2);
  recordDecalBaseXZ(fillGeo);
  const bandGeo = new THREE.PlaneGeometry(1, 1, 8, 16);
  bandGeo.rotateX(-Math.PI / 2);
  recordDecalBaseXZ(bandGeo);
  const fillAlpha = createSoftRadialDecalTexture(64);

  const matOpts = (opacity, alphaMap = null) => ({
    color: '#ff9d54',
    alphaMap,
    transparent: true,
    opacity,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    forceSinglePass: true,
    toneMapped: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2
  });
  const ringMat = new THREE.MeshBasicMaterial(matOpts(0.76));
  const fillMat = new THREE.MeshBasicMaterial(matOpts(0.18, fillAlpha));
  const bandMat = new THREE.MeshBasicMaterial(matOpts(0.32));

  const ring = new THREE.Mesh(ringGeo, ringMat);
  const fill = new THREE.Mesh(fillGeo, fillMat);
  const bandA = new THREE.Mesh(bandGeo, bandMat);
  const bandB = new THREE.Mesh(bandGeo.clone(), bandMat);
  recordDecalBaseXZ(bandB.geometry);
  ring.frustumCulled = fill.frustumCulled = bandA.frustumCulled = bandB.frustumCulled = false;
  group.add(ring, fill, bandA, bandB);
  group.visible = false;
  group.userData = {
    ring, fill, bandA, bandB, ringMat, fillMat, bandMat,
    dispose() {
      ringGeo.dispose();
      fillGeo.dispose();
      bandGeo.dispose();
      bandB.geometry.dispose();
      fillAlpha.dispose();
      ringMat.dispose();
      fillMat.dispose();
      bandMat.dispose();
      group.removeFromParent();
    }
  };
  return group;
}

const BIOME_LIGHT_PALETTES = {
  harbor: ['#ffbd76', '#72e3ff', '#ffd094', '#7fd8ff'],
  canal: ['#75f0ff', '#ff7ae2', '#82e8ff', '#ff98b5'],
  islands: ['#7effd0', '#ffd080', '#70e2ff', '#ffbe70'],
  canyon: ['#ff9c54', '#ff7038', '#ffc17c', '#ff8548'],
  snow: ['#8ce8ff', '#a8ffdf', '#9cd4ff', '#d4f6ff'],
  citadel: ['#ffd084', '#ff9c58', '#80e6ff', '#ffe29c'],
  rain: ['#7ce2ff', '#ffd182', '#64c8f0', '#96ffe0'],
  wildfire: ['#ff7d3b', '#ff5124', '#ffb15c', '#ff6b35'],
  glacier: ['#78ebff', '#8effd2', '#a8dfff', '#b5fff0'],
  volcano: ['#ff5e28', '#ff8f3a', '#ff441c', '#ffae54'],
};

export class FlightView {
  static installHeightFogForTest = installHeightFog;
  constructor(canvas,settings){
    this.canvas=canvas;this.settings=settings;this.highEffectsReview=Boolean(settings?.highEffectsReview||hasHighEffectsQueryFlag());this.qualityLevel='high';this.renderSettings={quality:'high',reduceMotion:!!settings.reduceMotion};this.cameraTarget=new THREE.Vector3();this.lookTarget=new THREE.Vector3();this.weatherCenter={x:0,z:0};this.time=0;this.game=null;this.menu=true;this.selectedPilot='niko';this.selectedAircraft='helicopter';this.shake=0;this.camRecoil=0;this.visor=false;this._empPulseTimer=0;this._downwashVfxTimer=0;
    try {
      const rawSearch=globalThis.location?.search||'';
      const rendererParam=typeof URLSearchParams==='function'?new URLSearchParams(rawSearch).get('renderer'):null;
      if(settings?.forceCompatibility||rendererParam==='2d'||rendererParam==='software'||rendererParam==='compatibility'){
        throw new Error('Compatibility 2D renderer requested');
      }
      const context=canvas.getContext('webgl2',{antialias:true,alpha:false,powerPreference:'high-performance'});
      if(!context)throw new Error('WebGL 2 unavailable');
      this.renderer=new THREE.WebGLRenderer({canvas,context,antialias:true,alpha:false,powerPreference:'high-performance'});
      if(this.renderer.debug)this.renderer.debug.checkShaderErrors=Boolean(import.meta.env?.DEV);
      this.compatibility=false;
      registerAtlasRenderer(this.renderer);
    } catch {
      this.renderer=new SoftwareRenderer(canvas);this.compatibility=true;
      document.body.classList.add('compatibility');
    }
    this.isSoftwareGl=!this.compatibility&&detectSoftwareRenderer(this.renderer);
    if(!this.compatibility)installHeightFog();
    this.baseLighting={sunIntensity:3.5,sunColor:new THREE.Color('#ffbe91'),glowStrength:0,fogDensity:.0038,cloudCover:.45};this.lightningFlash=0;this._frontLightningCd=0;
    this.renderer.outputColorSpace=THREE.SRGBColorSpace;this.renderer.toneMapping=THREE.AgXToneMapping;this.renderer.toneMappingExposure=1.24;
    this.renderer.shadowMap.enabled=true;this.renderer.shadowMap.type=THREE.PCFSoftShadowMap;
    this.scene=new THREE.Scene();this.scene.background=new THREE.Color('#132438');this.scene.fog=new THREE.FogExp2('#152d45',.0038);
    this.camera=new THREE.PerspectiveCamera(44,innerWidth/innerHeight,.2,700);
    this.camera.position.set(44,45,74);this.look=new THREE.Vector3(3,14,0);this.camera.lookAt(this.look);
    this.initEnvironment();
    const hemi=this.hemisphere=new THREE.HemisphereLight('#bddff7','#35425a',2.2);this.scene.add(hemi);
    this.sun=new THREE.DirectionalLight('#ffbe91',3.5);this.sun.position.set(-65,100,45);this._sunOffset=new THREE.Vector3(-65,100,45);this._shadowRadius=110;this.sun.castShadow=true;
    this.sun.shadow.mapSize.set(2048,2048);this.sun.shadow.camera.left=-110;this.sun.shadow.camera.right=110;this.sun.shadow.camera.top=110;this.sun.shadow.camera.bottom=-110;this.sun.shadow.camera.near=5;this.sun.shadow.camera.far=240;this.sun.shadow.bias=-.00055;this.sun.shadow.normalBias=.10;this.scene.add(this.sun,this.sun.target);
    const fill=this.fill=new THREE.DirectionalLight('#7acbff',1.2);fill.position.set(50,35,-50);this.scene.add(fill);
    this.csmRig=!this.compatibility?createCsmRig({camera:this.camera,scene:this.scene,shadowMapSize:2048,cascades:3,maxFar:280}):null;
    this.multiLightRig=!this.compatibility?createMultiLightRig():null;
    this._transientLights=[];
    this._recentSkyhookTime=-99;
    this.hazardGlowLight=this.compatibility?null:new THREE.PointLight('#ff8642',0,58,1.4);
    if(this.hazardGlowLight)this.scene.add(this.hazardGlowLight);
    this.biomeLights=this.compatibility?[]:Array.from({length:4},()=>{const l=new THREE.PointLight('#ffbe78',0,56,1.5);l.castShadow=false;this.scene.add(l);return {light:l,baseIntensity:0,phase:0,flicker:false};});
    this._biomeSlots=Array.from({length:4},()=>({x:0,y:6,z:0,dist:Infinity,color:'#ffbe78',intensity:0,flicker:false}));
    this.addSky();this.initSkyAsset();this.dynamic=new THREE.Group();this.scene.add(this.dynamic);this.enemyModels=new Map();this.pickupModels=new Map();this.mapHazardModels=new Map();this.bombModels=new Map();this.destructibleModels=new Map();this.hazardLabels=new Map();
    this.flightEffects=createFlightEffects();this.scene.add(this.flightEffects);
    this.vfx=createVfxManager(this.scene,{compatibility:this.compatibility});
    this.searchlightCone=this.compatibility?null:createSearchlightCone();
    this.searchlightSpot=this.compatibility?null:new THREE.Mesh(
      new THREE.CircleGeometry(6.2,32),
      new THREE.ShaderMaterial({
        transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
        uniforms:{uColor:{value:new THREE.Color('#c7f5ff')},uIntensity:{value:.42},uTime:{value:0},uWet:{value:0},uLocked:{value:0}},
        vertexShader:`varying vec2 vUv;void main(){vUv=uv*2.0-1.0;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
        fragmentShader:`
          uniform vec3 uColor;
          uniform float uIntensity,uTime,uWet,uLocked;
          varying vec2 vUv;
          void main(){
            float r=length(vUv);
            if(r>1.0)discard;
            float theta=atan(vUv.y,vUv.x);
            float core=pow(1.0-r,1.85);
            // Fresnel lens gobo concentric rings + subtle optical crosshair baffles
            float goboRing1=exp(-pow((r-0.84)*11.0,2.0))*0.32;
            float goboRing2=exp(-pow((r-0.52)*15.0,2.0))*0.18*(0.65+0.35*cos(theta*4.0+uTime*1.8));
            float baffle=1.0-0.14*exp(-pow(min(abs(vUv.x),abs(vUv.y))*26.0,2.0))*smoothstep(0.22,0.85,r);
            float caustic=uWet*(0.14*sin(vUv.x*14.0+uTime*4.8)*cos(vUv.y*14.0-uTime*4.2));
            float shimmer=0.92+0.08*sin(uTime*5.0+r*8.0)+caustic;
            vec3 spotCol=mix(uColor,vec3(0.72,1.0,0.88),uLocked*0.35);
            gl_FragColor=vec4(spotCol,(core+goboRing1+goboRing2)*baffle*uIntensity*shimmer);
          }`
      })
    );
    if(this.searchlightSpot){this.searchlightSpot.rotation.x=-Math.PI/2;this.searchlightSpot.visible=false;this.scene.add(this.searchlightSpot);}
    const initialQuality=this.highEffectsReview?'high':(settings.quality==='low'||(settings.quality==='auto'&&globalThis.matchMedia?.('(pointer:coarse)').matches)?'low':'high');
    this.assets=new GP01Assets();this.assets.setQualityTier(initialQuality);this.assets.preload();this.helicopter=this.assets.create('helicopter-niko',createHelicopter(PILOTS.niko.color));this.scene.add(this.helicopter);
    if(this.searchlightCone)this.helicopter.add(this.searchlightCone);
    this.rotorBlurDisc=this.compatibility?null:new THREE.Mesh(
      new THREE.CircleGeometry(1,32),
      new THREE.ShaderMaterial({
        transparent:true,depthWrite:false,side:THREE.DoubleSide,forceSinglePass:true,
        uniforms:{uTime:{value:0},uBoost:{value:0},uProp:{value:0},uColor:{value:new THREE.Color('#dff6fa')},uTip:{value:new THREE.Color('#f7e8bc')}},
        vertexShader:`varying vec2 vUv;void main(){vUv=uv*2.0-1.0;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
        fragmentShader:`
          uniform float uTime,uBoost,uProp;uniform vec3 uColor,uTip;varying vec2 vUv;
          void main(){
            float r=length(vUv);if(r>1.0||r<0.12)discard;
            float nBlades=mix(4.0,3.0,uProp);
            float sweep=r*0.26;
            float a=atan(vUv.y,vUv.x)-sweep+uTime*(mix(18.0,25.0,uProp)+uBoost*13.0);
            float sector=0.5+0.5*cos(a*nBlades);
            float streak=pow(sector,2.4)*0.82+pow(0.5+0.5*cos((a+0.42)*nBlades),5.0)*0.34;
            float body=smoothstep(0.12,0.28,r)*(1.0-smoothstep(0.86,1.0,r));
            float tip=smoothstep(0.87,0.925,r)*(1.0-smoothstep(0.955,1.0,r));
            float innerTip=smoothstep(0.81,0.84,r)*(1.0-smoothstep(0.85,0.875,r));
            vec3 col=mix(uColor,uTip,clamp(tip+innerTip*0.65,0.0,1.0));
            float alpha=(body*(0.085+0.21*streak)+tip*(0.34+0.16*uBoost)+innerTip*0.14)*(1.0+0.32*uBoost);
            gl_FragColor=vec4(col,alpha);
          }`
      })
    );
    if(this.rotorBlurDisc){this.rotorBlurDisc.castShadow=false;this.rotorBlurDisc.receiveShadow=false;this.rotorBlurDisc.visible=false;this.helicopter.add(this.rotorBlurDisc);}
    const shieldGeo=new THREE.SphereGeometry(4.55,28,18);
    const shieldMat=this.compatibility
      ?new THREE.MeshBasicMaterial({color:'#88e9ff',transparent:true,opacity:.14,wireframe:true,depthWrite:false,toneMapped:false})
      :new THREE.ShaderMaterial({
        transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.FrontSide,
        uniforms:{uColor:{value:new THREE.Color('#88e9ff')},uOpacity:{value:.42},uTime:{value:0}},
        vertexShader:`
          varying vec3 vNormalView,vViewDir,vLocalPos;
          void main(){
            vLocalPos=position;
            vec4 mv=modelViewMatrix*vec4(position,1.0);
            vViewDir=normalize(-mv.xyz);
            vNormalView=normalize(normalMatrix*normal);
            gl_Position=projectionMatrix*mv;
          }`,
        fragmentShader:`
          uniform vec3 uColor;uniform float uOpacity,uTime;
          varying vec3 vNormalView,vViewDir,vLocalPos;
          void main(){
            float ndotv=abs(dot(normalize(vNormalView),normalize(vViewDir)));
            float fresnel=pow(1.0-ndotv,3.8);
            float rimMask=smoothstep(0.18,0.86,1.0-ndotv);
            float sweep=0.5+0.5*sin(vLocalPos.y*2.8-uTime*6.2);
            float hex=0.5+0.5*cos(atan(vLocalPos.z,vLocalPos.x)*12.0)*cos(vLocalPos.y*5.2);
            float lattice=smoothstep(0.68,0.95,hex)*rimMask*0.42+0.08*sweep*rimMask;
            float alpha=min(0.92,(fresnel*0.92+lattice*0.26+0.015)*uOpacity);
            gl_FragColor=vec4(uColor*(0.92+0.38*sweep),alpha);
          }`
      });
    this.shield=new THREE.Mesh(shieldGeo,shieldMat);this.scene.add(this.shield);this.shield.visible=false;
    this.shadow=createAircraftContactShadow();this.scene.add(this.shadow);
    // One reusable progress arc surrounds the active deck without covering its survivor.
    this.winchArc = new THREE.Mesh(
      new THREE.RingGeometry(5.8, 6.5, 48, 1, Math.PI / 2),
      new THREE.MeshBasicMaterial({color: '#d3fff0', side: THREE.DoubleSide, depthWrite: false, forceSinglePass: true, toneMapped: false})
    );
    this.winchArc.rotation.x = -Math.PI / 2;
    this.winchArc.visible = false;
    this.scene.add(this.winchArc);
    this.winch=new THREE.Mesh(new THREE.CylinderGeometry(.085,.085,1,5),new THREE.MeshBasicMaterial({color:'#dae9cf'}));this.scene.add(this.winch);this.winch.visible=false;
    this.winchSegments=Array.from({length:4},()=>{
      const seg=new THREE.Mesh(new THREE.CylinderGeometry(.075,.075,1,6),this.winch.material);
      seg.visible=false;
      this.scene.add(seg);
      return seg;
    });
    this.winchBasket=new THREE.Group();
    const basketRing=new THREE.Mesh(new THREE.TorusGeometry(.92,.09,6,16),new THREE.MeshStandardMaterial({color:'#f29c4b',roughness:.45,metalness:.3}));
    basketRing.rotation.x=Math.PI/2;
    const basketBase=new THREE.Mesh(new THREE.CylinderGeometry(.82,.72,.28,12),new THREE.MeshStandardMaterial({color:'#263f4e',roughness:.6,metalness:.4}));
    basketBase.position.y=-.32;
    const basketGlowMat=new THREE.MeshBasicMaterial({color:'#9fffe0',toneMapped:false});
    const basketGlow=new THREE.Mesh(new THREE.TorusGeometry(.98,.04,4,16),basketGlowMat);
    basketGlow.rotation.x=Math.PI/2;basketGlow.position.y=.08;
    const basketLampMat=new THREE.MeshBasicMaterial({color:'#fff6c2',toneMapped:false});
    const basketLamp=new THREE.Mesh(new THREE.OctahedronGeometry(.22,0),basketLampMat);
    basketLamp.position.y=.42;
    const latchMat=new THREE.MeshStandardMaterial({color:'#d8e4ec',roughness:.38,metalness:.55});
    const latchGeo=new THREE.BoxGeometry(.16,.55,.16);
    const latchLeft=new THREE.Mesh(latchGeo,latchMat);latchLeft.position.set(-.92,.14,0);
    const latchRight=new THREE.Mesh(latchGeo,latchMat);latchRight.position.set(.92,.14,0);
    this.winchBasket.add(basketRing,basketBase,basketGlow,basketLamp,latchLeft,latchRight);
    this.winchBasket.userData={glowMat:basketGlowMat,lamp:basketLamp,lampMat:basketLampMat,latchLeft,latchRight};
    this.winchBasket.visible=false;
    this.scene.add(this.winchBasket);
    this.winchCable=this.compatibility?null:createWinchCable();
    if(this.winchCable)this.scene.add(this.winchCable.group);
    this.samLaser=new THREE.Mesh(new THREE.CylinderGeometry(.075,.14,1,6),new THREE.MeshBasicMaterial({color:'#ff4d4d',transparent:true,opacity:.68,blending:THREE.AdditiveBlending,depthWrite:false,toneMapped:false}));
    this.samLaser.visible=false;
    this.scene.add(this.samLaser);
    this.smokeTimer=0;this.flareSpawnTimer=0;this.hitStopTimer=0;
    this.activeUpgrades={armor:0,guns:0,rotor:0,rockets:0};this.activeLivery='stock';
    this.upgradeRig=null;this.ensureUpgradeRig();
    this.enemySearchlights=this.compatibility?[]:Array.from({length:4},()=>{const sl=createPatrolSearchlight();this.scene.add(sl);return sl;});
    this.projectiles = createProjectileMeshes(this.compatibility);
    this.scene.add(this.projectiles.group);
    const sparkGeo=new THREE.OctahedronGeometry(.28,0);
    sparkGeo.scale(.45,2.2,.45);
    const sparkMat=new THREE.MeshBasicMaterial({
      color:'#ffffff',
      transparent:!this.compatibility,
      opacity:.94,
      blending:this.compatibility?THREE.NormalBlending:THREE.AdditiveBlending,
      depthWrite:this.compatibility,
      toneMapped:false
    });
    this.particles=[];this.particleMesh=new THREE.InstancedMesh(sparkGeo,sparkMat,360);this.particleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);this.particleMesh.frustumCulled=false;this.particleMesh.count=0;this.particleMesh.visible=false;this.scene.add(this.particleMesh);
    this.raycaster=new THREE.Raycaster();this.aimPlane=new THREE.Plane(new THREE.Vector3(0,1,0),-18);this.screenPoint=new THREE.Vector2();
    this.radar=document.querySelector('#minimap');this.rctx=this.radar.getContext('2d');this.labelLayer=document.querySelector('#world-labels');
    this.initPostProcessing();
    this.loadWorld(MISSIONS[0]);this.setQuality(this.highEffectsReview?'high':(settings.quality==='low'||(settings.quality==='auto'&&globalThis.matchMedia?.('(pointer:coarse)').matches)?'low':'high'));this.resize();
    this.onResize=()=>this.resize();window.addEventListener('resize',this.onResize);
  }
  initEnvironment(){
    if(this.compatibility||!this.renderer?.capabilities||this.envMap)return;
    try{
      this.pmremGenerator??=new THREE.PMREMGenerator(this.renderer);
      this.updateBiomeEnvironment(this.mission?.mapKind||'harbor');
    }catch{this.envMap=null;}
  }
  initSkyAsset(loader = new THREE.TextureLoader()){
    if(this.skyReady)return this.skyReady;
    if(this.compatibility){this.skyAssetStatus='fallback';this.skyReady=Promise.resolve(false);return this.skyReady;}
    this.skyAssetStatus='loading';
    this.skyReady=new Promise(resolve=>{
      let requested;
      requested=loader.load(new URL('./textures/skies/harbor-low.webp',import.meta.url).href,texture=>{
        if(this.disposed){texture.dispose();resolve(false);return;}
        texture.name='Harbor coastal blue-hour sky (LDR)';
        texture.colorSpace=THREE.SRGBColorSpace;
        texture.wrapS=THREE.RepeatWrapping;
        texture.wrapT=THREE.ClampToEdgeWrapping;
        texture.minFilter=THREE.LinearMipmapLinearFilter;
        texture.magFilter=THREE.LinearFilter;
        texture.anisotropy=Math.min(4,this.renderer?.capabilities?.getMaxAnisotropy?.()??1);
        texture.needsUpdate=true;
        this.skyTexture=texture;
        this.skyMaterial.uniforms.skyPhoto.value=texture;
        this.skyAssetStatus='ready';
        // Keep the analytic sky/probe in place until the photograph is fully
        // decoded. Once ready, swap both representations in the same turn.
        if(this.mission?.mapKind==='harbor'&&!this.graphicsSuspended){
          this.envKind=null;
          applyMissionLighting(this,'harbor');
          this._sunOffset?.copy(this.sun.position).sub(this.sun.target.position);
        }
        resolve(true);
      },undefined,()=>{
        requested?.dispose();
        if(!this.disposed)this.skyAssetStatus='fallback';
        resolve(false);
      });
    });
    return this.skyReady;
  }
  initBackdropAsset(mapKind=this.mission?.mapKind||'harbor',loader){
    if(this.disposed)return Promise.resolve(false);
    if(this.compatibility){
      this.backdropKind=mapKind;this.backdropAssetStatus='fallback';
      this.backdropReady=Promise.resolve(false);return this.backdropReady;
    }
    this.backdropAssets??=new MissionSkyBackdrop({
      loader,
      maxAnisotropy:this.renderer?.capabilities?.getMaxAnisotropy?.()??1,
      onChange:(texture,spec,snapshot)=>{
        this.backdropKind=snapshot.kind;this.backdropAssetStatus=snapshot.status;
        this.backdropSnapshot=snapshot;
        // Retained CPU textures can upload into the restored context normally.
        // This callback never renders, builds PMREM, or changes mission lights.
        applySkyBackdrop(this.skyMaterial?.uniforms,texture,spec);
      }
    });
    this.backdropReady=this.backdropAssets.load(mapKind,this.qualityTier??'high');
    return this.backdropReady;
  }
  updateBiomeEnvironment(mapKind='harbor'){
    if(this.compatibility||!this.renderer?.capabilities)return;
    if(this.envKind===mapKind&&this.envMap)return;
    try{
      this.pmremGenerator??=new THREE.PMREMGenerator(this.renderer);
      const nextRT=buildBiomeEnvironment(this.pmremGenerator,mapKind,this.skyTexture??null);
      this.envRT?.dispose();
      this.envRT=nextRT;
      this.envKind=mapKind;
      this.envMap=nextRT.texture;
      this.scene.environment=this.envMap;
    }catch{
      if(!this.envMap){
        try{
          const envScene=new RoomEnvironment();
          this.envRT=this.pmremGenerator.fromScene(envScene,.04);
          envScene.dispose();
          this.envMap=this.envRT.texture;
          this.scene.environment=this.envMap;
        }catch{this.envMap=null;}
      }
    }
    const tier=this.qualityTier??this.qualityLevel??'high';
    const allowHdr=(!this.isSoftwareGl||reviewsHighEffects(this));
    if(tier==='high'&&allowHdr&&this.pmremGenerator&&(this.hdrProbe||this._hdrProbeLoader||(typeof Image!=='undefined'&&typeof fetch!=='undefined'))){
      this.hdrProbe??=new MissionHdrProbe({
        loader:this._hdrProbeLoader,
        maxAnisotropy:this.renderer?.capabilities?.getMaxAnisotropy?.()??1
      });
      const expectedKind=mapKind;
      const probe=this.hdrProbe;
      probe.load(expectedKind,this.pmremGenerator,{quality:tier}).then(ok=>{
        if(!ok||this.disposed||this.graphicsSuspended||this.hdrProbe!==probe)return;
        if(this.envKind!==expectedKind||!probe.currentRT?.texture)return;
        if((this.qualityTier??this.qualityLevel??'high')!=='high')return;
        this.envRT?.dispose();
        this.envRT=null;
        this.envMap=probe.currentRT.texture;
        this.scene.environment=this.envMap;
      });
    }
  }
  get hdrProbeStatus(){
    return this.hdrProbe?.status??null;
  }
  initPostProcessing(){
    if(this.compatibility||(this.isSoftwareGl&&!reviewsHighEffects(this))||this.composer||!this.renderer?.capabilities)return;
    let target,depthTex;
    try{
      const w=Math.max(1,innerWidth),h=Math.max(1,innerHeight);
      const pr=this.renderer.getPixelRatio?.()||1;
      const realGpu=typeof Image!=='undefined'&&!this.isSoftwareGl&&Number(this.renderer.capabilities.maxTextureSize)>0;
      const useAdvanced=realGpu||reviewsHighEffects(this);
      const budget=getRenderQuality(this.qualityTier??this.qualityLevel);
      const samples=realGpu?(budget.samples??4):0;
      const targetOpts={type:THREE.HalfFloatType,samples};
      if(useAdvanced){
        depthTex=new THREE.DepthTexture(w,h,THREE.UnsignedIntType);
        depthTex.format=THREE.DepthFormat;
        depthTex.minFilter=THREE.NearestFilter;
        depthTex.magFilter=THREE.NearestFilter;
        targetOpts.depthBuffer=true;
        targetOpts.depthTexture=depthTex;
        this.mainDepthTexture=depthTex;
      }
      target=new THREE.WebGLRenderTarget(w,h,targetOpts);
      this.composer=new EffectComposer(this.renderer,target);
      // Replace EffectComposer's cloned MSAA+depth renderTarget2 with a lightweight
      // 1x color-only ping-pong target (-223 MiB VRAM at 4K DPR 2).
      const clonedRt2=this.composer.renderTarget2;
      if(clonedRt2&&clonedRt2!==target){
        clonedRt2.depthTexture?.dispose?.();
        clonedRt2.dispose?.();
        const colorOnlyRt2=new THREE.WebGLRenderTarget(w,h,{
          type:THREE.HalfFloatType,
          samples:0,
          depthBuffer:false,
          stencilBuffer:false
        });
        colorOnlyRt2.texture.name='EffectComposer.rt2.colorOnly';
        this.composer.renderTarget2=colorOnlyRt2;
        this.composer.writeBuffer=colorOnlyRt2;
      }
      this.camera?.layers?.enable?.(DEPTH_READER_LAYER);
      this.tagDepthReaderObjects?.(this.scene);
      this.renderPass=useAdvanced
        ?new SceneDepthRenderPass(this.scene,this.camera,{
          composer:this.composer,
          mainDepthTexture:depthTex,
          width:w,
          height:h,
          pixelRatio:pr
        })
        :new RenderPass(this.scene,this.camera);
      this.bloomPass=new UnrealBloomPass(new THREE.Vector2(w,h),.38,.48,1.08);
      // A non-finite scene texel can spread across the entire view as the
      // bloom pyramid blurs and upsamples it. Reject it before extraction.
      const highPass=this.bloomPass.materialHighPassFilter;
      highPass.fragmentShader=highPass.fragmentShader.replace('float v = luminance( texel.xyz );', `
        uvec4 exponent = floatBitsToUint(texel) & uvec4(0x7f800000u);
        if (any(equal(exponent, uvec4(0x7f800000u)))) {
          gl_FragColor = vec4(defaultColor, defaultOpacity);
          return;
        }
        float v = luminance( texel.xyz );
      `);
      this.outputPass=new OutputPass();
      this.composer.addPass(this.renderPass);
      if(useAdvanced){
        const pw=Math.max(1,Math.round(w*pr)),ph=Math.max(1,Math.round(h*pr));
        this.depthAoPass=new DepthAoPass(this.camera,pw,ph);
        this.contactShadowPass=new ContactShadowPass(this.camera,pw,ph);
        this.gradePass=new ShaderPass(EnhancedFilmGradeShader);
        this.depthAoPass.gradePass=this.gradePass;
        this.contactShadowPass.gradePass=this.gradePass;
        this.composer.addPass(this.depthAoPass);
        this.composer.addPass(this.contactShadowPass);
        syncSharedDepth(depthTex,this.camera,w,h,pr);
      }
      this.composer.addPass(this.bloomPass);
      if(useAdvanced&&this.gradePass){
        this.composer.addPass(this.gradePass);
        if(realGpu&&samples===0){
          this.smaaPass=new SMAAPass(Math.max(1,Math.round(w*pr)),Math.max(1,Math.round(h*pr)));
          this.composer.addPass(this.smaaPass);
        }
      }
      this.composer.addPass(this.outputPass);
    }catch(error){
      if (!this.composer) {
        target?.dispose();
        depthTex?.dispose?.();
      }
      disposePostProcessing(this);
      if (this.restoreWithBloom) throw error;
    }
  }
  addSky(){
    const geo = new THREE.SphereGeometry(550, 32, 16);
    this.skyMaterial = createMissionSkyMaterial();
    const sky = new THREE.Mesh(geo, this.skyMaterial);
    sky.name = 'Distant sky and layered clouds';
    sky.frustumCulled = false;
    this.scene.add(sky);
    const moon=new THREE.Mesh(new THREE.SphereGeometry(7,20,16),new THREE.MeshBasicMaterial({color:'#ffd9a8',toneMapped:false}));moon.position.set(-130,120,-260);this.scene.add(moon);this.moon=moon;moon.visible=this.compatibility;
    const positions=[];for(let i=0;i<200;i++){const angle=i*2.399;const y=70+(i*31%230);positions.push(Math.cos(angle)*380,y,Math.sin(angle)*380);}const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));this.stars=new THREE.Points(g,new THREE.PointsMaterial({color:'#a6d4ec',size:.55,sizeAttenuation:true,transparent:true,opacity:.55}));this.scene.add(this.stars);
  }
  setQuality(level='high'){
    const resolvedTier=['low','reduced','medium','high'].includes(level)?level:'high';
    this.qualityTier=resolvedTier;
    this.qualityLevel=resolvedTier==='low'?'low':'high';
    this.assets?.setQualityTier?.(resolvedTier);
    const budget=getRenderQuality(resolvedTier);
    this.renderSettings.quality=this.qualityLevel;
    if(this.skyMaterial?.uniforms?.skyDetail)this.skyMaterial.uniforms.skyDetail.value=resolvedTier==='high'?1:0;
    this.renderer.setPixelRatio(this.compatibility?budget.compatibilityPixelRatio:this.isSoftwareGl?1:Math.min(globalThis.devicePixelRatio||1,budget.pixelRatio));
    const shadows=budget.shadows&&!this.compatibility&&(!this.isSoftwareGl||reviewsHighEffects(this));this.renderer.shadowMap.enabled=shadows;this.sun.castShadow=shadows;
    if(!shadows){this.sun.shadow.map?.dispose();this.sun.shadow.map=null;this.sun.shadow.mapPass?.dispose();this.sun.shadow.mapPass=null;}
    else{
      const sz=budget.shadowMapSize||2048;
      if(this.sun.shadow.mapSize&&(this.sun.shadow.mapSize.x!==sz||this.sun.shadow.mapSize.y!==sz)){
        this.sun.shadow.mapSize.set(sz,sz);
        this.sun.shadow.map?.dispose();this.sun.shadow.map=null;this.sun.shadow.mapPass?.dispose();this.sun.shadow.mapPass=null;
      }
      this.sun.shadow.needsUpdate=true;
    }
    this.csmRig?.sync(this.sun,this._sunOffset,shadows&&resolvedTier!=='low',budget.shadowMapSize);
    const realGpu=typeof Image!=='undefined'&&!this.isSoftwareGl&&Number(this.renderer?.capabilities?.maxTextureSize)>0;
    if(this.composer&&realGpu&&budget.samples!=null&&this.composer.renderTarget1?.samples!==budget.samples){
      disposePostProcessing(this);
      this.initPostProcessing();
    }
    if(this.helicopter?.userData.light){
      const spot=this.helicopter.userData.light;
      spot.visible=shadows;
      const spotShadow=shadows&&resolvedTier==='high';
      if(spot.shadow){
        spot.shadow.mapSize.set(512,512);
        spot.shadow.camera.near=1.5;spot.shadow.camera.far=48;
        spot.shadow.bias=-.0008;spot.shadow.normalBias=.08;spot.shadow.radius=2.5;
        if(!spotShadow){spot.shadow.map?.dispose();spot.shadow.map=null;}
      }
      spot.castShadow=spotShadow;
    }
    if(this.searchlightCone)this.searchlightCone.visible=budget.shadows&&!this.compatibility&&this.selectedAircraft==='helicopter';
    if(this.bloomPass)this.bloomPass.enabled=this.qualityLevel==='high'&&!this.compatibility&&(!this.isSoftwareGl||reviewsHighEffects(this));
    if(this.depthAoPass)this.depthAoPass.enabled=(resolvedTier==='high'||resolvedTier==='medium')&&!this.compatibility&&(!this.isSoftwareGl||reviewsHighEffects(this));
    if(this.contactShadowPass)this.contactShadowPass.enabled=Boolean(budget.contactShadows&&!this.compatibility&&(!this.isSoftwareGl||reviewsHighEffects(this)));
    if(this.smaaPass)this.smaaPass.enabled=this.qualityLevel==='high'&&!this.compatibility&&!this.isSoftwareGl;
    if(this.gradePass)this.gradePass.enabled=this.qualityLevel==='high'&&!this.compatibility&&(!this.isSoftwareGl||reviewsHighEffects(this));
    if(this.particles.length>budget.particleLimit)this.particles.splice(0,this.particles.length-budget.particleLimit);
    if(this.mission&&this.skyMaterial)this.initBackdropAsset?.(this.mission.mapKind);
    if(this.hdrProbe&&this.mission?.mapKind&&this.scene){
      if(resolvedTier!=='high'){
        const hadHdr=Boolean(this.hdrProbe.currentRT);
        this.hdrProbe.dispose();
        this.hdrProbe=null;
        if(hadHdr&&!this.compatibility&&!this.graphicsSuspended){
          this.envKind=null;
          this.envMap=null;
          this.updateBiomeEnvironment?.(this.mission.mapKind);
        }
      }else if(!this.compatibility&&(!this.isSoftwareGl||reviewsHighEffects(this))&&!this.graphicsSuspended&&(this.hdrProbe.kind!==this.mission.mapKind||this.hdrProbe.status!=='ready')){
        this.envKind=null;
        this.updateBiomeEnvironment?.(this.mission.mapKind);
      }
    }else if(resolvedTier==='high'&&!this.hdrProbe&&this.mission?.mapKind&&this.scene&&!this.compatibility&&(!this.isSoftwareGl||reviewsHighEffects(this))&&!this.graphicsSuspended&&this.pmremGenerator&&(this._hdrProbeLoader||(typeof Image!=='undefined'&&typeof fetch!=='undefined'))){
      this.envKind=null;
      this.updateBiomeEnvironment?.(this.mission.mapKind);
    }
    this.resize();this.updateWaterReflection();return this.qualityLevel;
  }
  updateWaterReflection(){
    const water=this.world?.group?.getObjectByName('Animated open water');
    const reviewSoftware=Boolean(this.waterReflectionReview||reviewsHighEffects(this));
    const enabled=water?.visible&&this.qualityTier&&waterReflectionAllowed({
      quality:this.qualityTier,compatibility:this.compatibility,softwareGL:this.isSoftwareGl,reviewSoftware
    });
    if(!enabled||this.waterReflection?.water!==water){this.waterReflection?.dispose();this.waterReflection=null;}
    if(enabled&&!this.waterReflection){
      const hz=this.isSoftwareGl?15:(getRenderQuality(this.qualityTier??this.qualityLevel).waterReflectionHz||30);
      const maxSize=(!this.isSoftwareGl&&typeof this.renderer?.getContext==='function')?1024:512;
      this.waterReflection=createWaterReflection(water,{maxSize,maxHz:hz});
      this.waterReflection?.resize(this.width||innerWidth,this.height||innerHeight);
    }
  }
  // Explicit review fixture for inspecting the reflection and post-stack on a
  // software renderer. Renderer classification (isSoftwareGl) stays untouched so
  // review receipts continue to report software WebGL accurately.
  setWaterReflectionReviewMode(enabled=false){
    if(this.compatibility)return false;
    this.waterReflectionReview=Boolean(enabled);this.updateWaterReflection();
    return Boolean(this.waterReflection);
  }
  setHighEffectsReviewMode(enabled=false){
    if(this.compatibility)return false;
    this.highEffectsReview=Boolean(enabled);
    if(this.highEffectsReview)this.initPostProcessing();
    this.setQuality(this.highEffectsReview?'high':(this.qualityTier??this.qualityLevel));
    return this.highEffectsReview;
  }
  resize(){
    this.width=innerWidth;this.height=innerHeight;this.camera.aspect=this.width/this.height;this.camera.updateProjectionMatrix();
    this.renderer.setSize(this.width,this.height,false);
    if(this.composer){
      const pr=this.renderer.getPixelRatio?.()||1;
      const pw=Math.max(1,Math.round(this.width*pr)),ph=Math.max(1,Math.round(this.height*pr));
      this.composer.setPixelRatio?.(pr);
      this.composer.setSize(this.width,this.height);
      this.renderPass?.setDepthMetrics?.(this.width,this.height,pr);
      this.renderPass?.setSize?.(pw,ph);
      this.depthAoPass?.setSize?.(pw,ph);
      this.contactShadowPass?.setSize?.(pw,ph);
      this.bloomPass?.resolution?.set(this.width,this.height);
      this.smaaPass?.setSize?.(pw,ph);
      if(this.mainDepthTexture)syncSharedDepth(this.mainDepthTexture,this.camera,this.width,this.height,pr);
    }
    this.waterReflection?.resize(this.width,this.height);
  }
  syncComposerDepthUniforms(){
    const pr=this.renderer?.getPixelRatio?.()||1;
    const w=this.width||innerWidth||1280,h=this.height||innerHeight||720;
    this.renderPass?.setDepthMetrics?.(w,h,pr);
    syncSharedDepth(this.mainDepthTexture??null,this.camera,w,h,pr);
  }
  tagDepthReaderObjects(root=this.scene){
    this.camera?.layers?.enable?.(DEPTH_READER_LAYER);
    this.camera?.layers?.enable?.(REFLECTION_SKIP_LAYER);
    if(this.stars)this.stars.layers.set(REFLECTION_SKIP_LAYER);
    if(this.particleMesh)this.particleMesh.layers.set(REFLECTION_SKIP_LAYER);
    this.atmosphere?.traverse?.(o=>{if(o.layers)o.layers.set(REFLECTION_SKIP_LAYER);});
    this.flightEffects?.traverse?.(o=>{if(o.layers)o.layers.set(REFLECTION_SKIP_LAYER);});
    if(!root)return;
    const water=root.getObjectByName?.('Animated open water')??this.world?.group?.getObjectByName?.('Animated open water');
    if(water)water.layers.set(DEPTH_READER_LAYER);
    if(this.searchlightCone)this.searchlightCone.layers.set(DEPTH_READER_LAYER);
    const vfxSoftGroups=[
      this.vfx?.group?.children?.[0],
      this.vfx?.group?.children?.[1],
      ...(this.vfx?.downwashGroup?.children??[]),
      ...(this.vfx?.flareGroup?.children??[])
    ];
    for(const m of vfxSoftGroups){
      if(m?.layers&&m.material?.uniforms?.uDepthTex)m.layers.set(DEPTH_READER_LAYER);
    }
  }
  clearMissionModels(){
    this.studioRemaster?.dispose?.();this.studioRemaster=null;
    this.waterReflection?.dispose();this.waterReflection=null;
    this.cloudDeck?.dispose();this.cloudDeck=null;
    this.windsocks?.dispose();this.windsocks=null;
    if(this._transientLights)this._transientLights.length=0;
    this.winchCable?.update(0,0,null);
    disposeModel(this.cableway);this.cableway=null;
    disposeModel(this.wingmate);this.wingmate=null;
    disposeModel(this.signalMarker);this.signalMarker=null;
    disposeModel(this.bossSignal);this.bossSignal=null;
    disposeModel(this.bossTelegraphGroup);this.bossTelegraphGroup=null;
    disposeModel(this.farpModel);this.farpModel=null;
    disposeModel(this.pdDomeMesh);this.pdDomeMesh=null;
    disposeModel(this.spotterGroup);this.spotterGroup=null;
    if(this.pylonTetherGroup){disposeModel(this.pylonTetherGroup);this.pylonTetherGroup=null;}
    this.surfacePolish?.userData.dispose();this.surfacePolish=null;disposeModel(this.atmosphere);this.atmosphere=null;this.flightEffects?.userData.reset();
    for(const map of [this.enemyModels,this.pickupModels,this.mapHazardModels,this.bombModels,this.destructibleModels,this.sensorBeaconModels,this.supplyCrateModels]){map?.forEach(disposeModel);map?.clear();}
    this.rescueModels?.forEach(m=>{disposeModel(m.beacon);disposeModel(m.person);disposeModel(m.skyhook);disposeModel(m.vehicle);disposeModel(m.lock);for(const crew of m.extraCrew??[])disposeModel(crew);m.extraCrew=[];});this.rescueModels=[];
    this.disposeCrashWrecks?.();
    disposeModel(this.baseBeacon);this.baseBeacon=null;this.hazardLabels?.clear();this.particles=[];
    if(this.particleMesh){this.particleMesh.count=0;this.particleMesh.visible=false;}this.projectiles?.clear();this.vfx?.clear();
  }
  loadWorld(mission){
    this.clearMissionModels();this.mission=mission;this._lastWarmShaderKey=null;
    const winter=mission.weather?.kind==='snow',rescueColor=winter?'#24765d':'#aaf6d0';
    this.world?.dispose();this.world=createWorld(this.scene,mission,{texturedFacades:!this.compatibility,multiLightRig:this.multiLightRig});
    if(!this.compatibility)stabilizeWorldWaterClearance(this.world,mission,{quality:this.qualityTier??this.qualityLevel??'high',compatibility:this.compatibility,softwareGl:this.isSoftwareGl});
    this.surfacePolish=createSurfacePolish(this.world,mission,{compatibility:this.compatibility});this.scene.add(this.surfacePolish);
    if(this.multiLightRig&&this.surfacePolish){
      const attached=new Set();
      this.surfacePolish.traverse(o=>{
        if(!o.isMesh&&!o.isInstancedMesh)return;
        const mats=Array.isArray(o.material)?o.material:[o.material];
        for(const m of mats){
          if(!m||attached.has(m))continue;
          attached.add(m);
          if(m.isMeshStandardMaterial||m.isMeshPhysicalMaterial||m.isMeshLambertMaterial||m.isMeshPhongMaterial)attachMultiLightShader(m,this.multiLightRig);
        }
      });
    }
    this.cloudDeck=createCloudDeck(mission,{compatibility:this.compatibility});
    if(this.cloudDeck?.group)this.scene.add(this.cloudDeck.group);
    this.windsocks=this.compatibility?null:createWindsocks(mission,mission.sites);
    if(this.windsocks?.group)this.scene.add(this.windsocks.group);
    this.currentMission=mission.index;this.flightEffects?.userData.setWorld(mission,this.world);
    this.atmosphere=createAtmosphere(mission,{compatibility:this.compatibility});this.scene.add(this.atmosphere);
    for(const m of this.enemyModels.values())disposeModel(m);for(const m of this.pickupModels.values())disposeModel(m);this.enemyModels.clear();this.pickupModels.clear();
    this.rescueModels?.forEach(m=>{disposeModel(m.beacon);disposeModel(m.person);disposeModel(m.skyhook);});
    this.deckCrew=null;
    this.deckCrewIndex=-1;
    const resolvedTier=this.qualityTier??(this.settings?.quality==='low'||(this.settings?.quality==='auto'&&globalThis.matchMedia?.('(pointer:coarse)').matches)?'low':this.qualityLevel??'high');
    const activeSites=mission.shelterGroups||mission.sites;
    this.rescueModels=activeSites.map((site,i)=>{
      const beacon=createBeacon(rescueColor,5.5);beacon.position.set(site.x,site.y+.2,site.z);this.dynamic.add(beacon);
      const workingDeck=hasWorkingDeck(site.platform?.type,mission.mapKind);
      const person=createSurvivor(workingDeck,{compatibility:this.compatibility,variant:mission.index+i,medic:mission.mapKind==='harbor'&&i===0});
      if(!this.compatibility&&resolvedTier!=='low'){
        attachAtlasSurvivor(person,workingDeck,{quality:resolvedTier});
      }
      person.traverse?.(o=>{if(o.isMesh&&o.material?.isMeshStandardMaterial&&!(o.material.emissive?.getHex?.()>0))attachHeroFresnelRim(o.material,{role:'evacuee',warmMix:.55,rimScale:1.18});});
      if(workingDeck){this.deckCrew=person;this.deckCrewIndex=i;}
      person.position.set(site.x,site.y+.3,site.z);this.dynamic.add(person);
      const vehicle=site.platform?createRescuePlatform(site.platform.type,mission.mapKind,{quality:resolvedTier,compatibility:this.compatibility}):null;
      if(vehicle){vehicle.position.set(site.x,site.y,site.z);vehicle.userData.trackAngle=trackHeading(site);vehicle.rotation.y=-vehicle.userData.trackAngle;this.dynamic.add(vehicle);}
      const skyhook=new THREE.Group();
      const ring=new THREE.Mesh(new THREE.TorusGeometry(8.4,winter?.17:.12,5,36),new THREE.MeshBasicMaterial({color:winter?'#1d755f':'#aff8d2'}));skyhook.add(ring);
      // 3D approach funnel gates lead toward the capture ring along local +Z (facing the player).
      const gates=[];
      for(let g=1;g<=3;g++){
        const gate=new THREE.Mesh(
          new THREE.TorusGeometry(8.4*(1-g*.14),winter?.09:.065,4,24),
          new THREE.MeshBasicMaterial({color:winter?'#258a71':'#8cecc0',transparent:true,opacity:.52-g*.11})
        );
        gate.position.z=g*6.5;
        skyhook.add(gate);
        gates.push(gate);
      }
      skyhook.userData.gates=gates;
      const mark=new THREE.Mesh(new THREE.OctahedronGeometry(.75,0),new THREE.MeshBasicMaterial({color:winter?'#1e624c':'#e1ffed'}));mark.position.y=10.5;skyhook.add(mark);skyhook.userData.mark=mark;
      const tether=new THREE.Mesh(new THREE.CylinderGeometry(.04,.04,1,4),new THREE.MeshBasicMaterial({color:winter?'#38967c':'#b7e5da',transparent:true,opacity:.6}));tether.position.y=-(18-site.y)/2;tether.scale.y=Math.max(1,18-site.y);skyhook.add(tether);skyhook.userData.tether=tether;
      skyhook.position.set(site.x,18,site.z);skyhook.visible=false;this.dynamic.add(skyhook);
      const lock=createRescueLock();this.dynamic.add(lock);
      const markerMaterials=[];for(const model of [beacon,skyhook])model.traverse(o=>{if(o.material?.color)markerMaterials.push({material:o.material,color:o.material.color.clone()});});
      return {beacon,person,extraCrew:[],skyhook,vehicle,lock,markerMaterials,locked:false,site,i};
    });
    if(this.baseBeacon)disposeModel(this.baseBeacon);this.baseBeacon=createBeacon(winter?'#3d6f9f':'#a9d9ff',7.5);this.baseBeacon.position.set(mission.base.x,mission.base.y+.2,mission.base.z);this.dynamic.add(this.baseBeacon);
    for(const [i,d] of (mission.mapHazards??[]).entries()){const id=d.id??`map-${mission.index}-${i}`,model=createMapHazard(d);model.userData.descriptor=d;model.userData.update(initialHazard(d),0,this.settings.reduceMotion);this.mapHazardModels.set(id,model);this.dynamic.add(model);}
    if(!this.compatibility){
      this.studioRemaster=createStudioGraphicsRemaster(this.world,mission,{
        quality:resolvedTier,
        compatibility:this.compatibility,
        mapHazardModels:this.mapHazardModels
      });
      this.scene.add(this.studioRemaster.group);
    }
    this.labelLayer.innerHTML=activeSites.map((_,i)=>`<div class="world-label" data-label="${i}"><b>＋</b> RESCUE ${String(i+1).padStart(2,'0')}</div>`).join('')+'<div class="world-label home" data-label="home"><b>H</b> HOME BASE</div>'+(mission.mapHazards??[]).map((d,i)=>`<div class="world-label" data-map-hazard="${d.id??`map-${mission.index}-${i}`}" style="color:#ffcc8d;border-color:#ffbd7560" hidden></div>`).join('');
    this.interceptorLabels = createInterceptorLabels(this.labelLayer);
    this._callouts = [];
    this._calloutPool = [];
    this.labels=[...this.labelLayer.querySelectorAll('[data-label]')];this.hazardLabels=new Map([...this.labelLayer.querySelectorAll('[data-map-hazard]')].map(label=>[label.dataset.mapHazard,label]));this.particles=[];
    this.sun.target?.position?.set(0,0,0);
    applyMissionLighting(this, mission.mapKind);
    this.configureBiomeLights?.(mission);
    this._sunOffset?.copy(this.sun.position);
    this.tagDepthReaderObjects?.(this.scene);
    this.vfx?.setLighting?.({
      sunDir: this._sunOffset,
      sunColor: this.sun.color,
      skyColor: this.hemisphere?.color,
      groundColor: this.hemisphere?.groundColor,
      groundY: mission.base?.y ?? 1.2
    });
    if(this.qualityTier)this.initBackdropAsset(mission.mapKind);
    this.updateWaterReflection();
  }
  configureBiomeLights(mission){
    if(!this.biomeLights?.length||!mission)return;
    const palette=BIOME_LIGHT_PALETTES[mission.mapKind]||BIOME_LIGHT_PALETTES.harbor;
    const flicker=['wildfire','volcano','canyon','citadel'].includes(mission.mapKind);
    const anchors=[
      {x:mission.base.x,y:(mission.base.y??2)+8,z:mission.base.z},
      ...(mission.sites??[]).slice(0,3).map(s=>({x:s.x,y:(s.y??2)+9,z:s.z}))
    ];
    for(let i=0;i<this.biomeLights.length;i++){
      const slot=this.biomeLights[i],pt=anchors[i]||mission.base;
      slot.light.color.set(palette[i%palette.length]);
      slot.light.position.set(pt.x,(pt.y??6)+6,pt.z);
      slot.baseIntensity=i===0?6.5:5.2;
      slot.phase=i*1.7;
      slot.flicker=flicker&&i>0;
      slot.light.intensity=0;
    }
  }
  setAircraft(aircraft=this.selectedAircraft,pilot=this.selectedPilot){
    if(this.selectedAircraft===aircraft&&this.selectedPilot===pilot)return;
    this.selectedAircraft=aircraft;this.selectedPilot=pilot;
    if(this.searchlightCone)this.searchlightCone.removeFromParent();
    if(this.rotorBlurDisc)this.rotorBlurDisc.removeFromParent();
    if(this.upgradeRig)this.upgradeRig.removeFromParent();
    disposeModel(this.helicopter);const fallback=aircraft==='airplane'?createAirplane(PILOTS[pilot].color):createHelicopter(PILOTS[pilot].color);this.helicopter=this.assets?this.assets.create(aircraft+'-'+pilot,fallback):fallback;this.scene.add(this.helicopter);this.flightEffects?.userData.reset();
    const resolvedTier=this.qualityTier??this.qualityLevel;
    const shadows=getRenderQuality(resolvedTier).shadows&&!this.compatibility&&(!this.isSoftwareGl||reviewsHighEffects(this));
    if(this.helicopter.userData.light){
      const spot=this.helicopter.userData.light;
      spot.visible=shadows;
      const spotShadow=shadows&&resolvedTier==='high';
      if(spot.shadow){
        spot.shadow.mapSize.set(512,512);
        spot.shadow.camera.near=1.5;spot.shadow.camera.far=48;
        spot.shadow.bias=-.0008;spot.shadow.normalBias=.08;spot.shadow.radius=2.5;
        if(!spotShadow){spot.shadow.map?.dispose();spot.shadow.map=null;}
      }
      spot.castShadow=spotShadow;
    }
    if(this.searchlightCone){this.helicopter.add(this.searchlightCone);this.searchlightCone.visible=getRenderQuality(resolvedTier).shadows&&!this.compatibility&&aircraft==='helicopter';}
    if(this.rotorBlurDisc){(this.helicopter.userData.visual||this.helicopter).add(this.rotorBlurDisc);this.rotorBlurDisc.visible=false;}
    if(this.upgradeRig){(this.helicopter.userData.visual||this.helicopter).add(this.upgradeRig);this.setUpgrades(this.activeUpgrades,this.activeLivery);}
    if(this.mission?.mapKind)applyTacticalDioramaLighting(this,this.mission,{syncFillLight:false});
  }
  setUpgrades(upgrades={},livery=this.activeLivery||'stock'){
    this.activeUpgrades={armor:upgrades?.armor||0,guns:upgrades?.guns||0,rotor:upgrades?.rotor||0,rockets:upgrades?.rockets||0};
    this.activeLivery=livery==='ace'?'ace':'stock';
    if(!this.upgradeRig)return;
    const u=this.activeUpgrades,d=this.upgradeRig.userData,plane=this.selectedAircraft==='airplane';
    const wide=plane?1.45:1;
    d.armorGroup.visible=u.armor>0;
    d.armorGroup.scale.set(plane?1.15:1,u.armor>=2?1.25:1,1);
    d.gunsGroup.visible=u.guns>0;
    d.gunL.position.x=-.96*wide;d.gunR.position.x=.96*wide;
    d.tipL.position.x=-.96*wide;d.tipR.position.x=.96*wide;
    d.gunsGroup.scale.set(1,1,u.guns>=2?1.24:1);
    d.rotorGroup.visible=u.rotor>0;
    d.flameL.position.set(plane?-.58:-.44,plane?.12:.18,plane?2.35:2.05);
    d.flameR.position.set(plane?.58:.44,plane?.12:.18,plane?2.35:2.05);
    d.flameL.scale.setScalar(u.rotor>=2?1.28:1);
    d.flameR.scale.setScalar(u.rotor>=2?1.28:1);
    d.rocketsGroup.visible=u.rockets>0;
    d.podL.position.x=-1.32*wide;d.podR.position.x=1.32*wide;
    d.podL.scale.setScalar(u.rockets>=2?1.25:1);
    d.podR.scale.setScalar(u.rockets>=2?1.25:1);
    d.aceGroup.visible=this.activeLivery==='ace';
    if(d.chinTurret)d.chinTurret.visible=!plane;
    if(d.navPort&&d.navStbd&&d.navStrobe&&d.navBeacon){
      d.navPort.position.set(plane?-3.82:-1.28,plane?-.04:-.10,plane?.24:.18);
      d.navStbd.position.set(plane?3.82:1.28,plane?-.04:-.10,plane?.24:.18);
      d.navStrobe.position.set(0,plane?.92:1.08,plane?2.75:4.35);
      d.navBeacon.position.set(0,plane?-.42:-.58,plane?.82:1.65);
    }
    d.stripeL.position.x=plane?-2.1:-.76;
    d.stripeR.position.x=plane?2.1:.76;
  }
  setPilot(pilot){this.setAircraft(this.selectedAircraft,pilot);}
  setVisor(enabled){this.visor=Boolean(enabled);return this.visor;}
  toggleVisor(){return this.setVisor(!this.visor);}
  setAcousticTelemetry(telemetry){this.acousticTelemetry=telemetry||null;}
  setGame(game){const isAutostart=typeof globalThis.location?.search==='string'&&/[?&]autostart=1(?:&|$)/.test(globalThis.location.search);const fromMenu=this.menu&&!isAutostart;disposeModel(this.wingmate);this.wingmate=null;this.flightEffects?.userData.reset();this.vfx?.clear();this.game=game;this.menu=false;if(this.currentMission!==game.stage)this.loadWorld(game.mission);this.setAircraft(game.aircraft,game.pilot);this.setUpgrades?.(game.upgrades,this.activeLivery);game.setObstacles(this.world.obstacles);this.helicopter.position.set(game.player.x,game.player.y,game.player.z);if(fromMenu&&!this.settings?.reduceMotion){this.camera.position.set(game.player.x,game.player.y+66,game.player.z+59);this.look.set(game.player.x,6,game.player.z-10);}else{const close=this.settings?.camera!=='overview',ang=game.player.angle||0,fx=Math.sin(ang),fz=-Math.cos(ang);if(close){this.camera.position.set(game.player.x-fx*21,game.player.y+6.8,game.player.z-fz*21);this.look.set(game.player.x+fx*14,game.player.y+0.6,game.player.z+fz*14);}else{this.camera.position.set(game.player.x,game.player.y+65,game.player.z+61);this.look.set(game.player.x,game.player.y-13,game.player.z-8);}this.camera.lookAt(this.look);}this.helicopter.scale.setScalar(1);this.helicopter.visible=true;this.shake=0;this.camRecoil=0;this.hitStopTimer=0;this._empPulseTimer=0;this.frozenTime=null;}
  setMenu(pilot,stage=0,aircraft=this.selectedAircraft){
    if (this.interceptorLabels) {
      this.interceptorLabels.warning.hidden = true;
      this.interceptorLabels.nearMiss.hidden = true;
    }
    if (this._callouts?.length) {
      for (const c of this._callouts) { if (c.el) c.el.hidden = true; }
      this._callouts.length = 0;
    }
    disposeModel(this.wingmate);this.wingmate=null;if(this.bossSignal)this.bossSignal.visible=false;if(this.samLaser)this.samLaser.visible=false;if(this.hazardGlowLight)this.hazardGlowLight.intensity=0;for(const sl of this.enemySearchlights??[])sl.visible=false;const threatPtr=document.querySelector('#threat-pointer');if(threatPtr)threatPtr.hidden=true;this.flightEffects?.userData.reset();this.vfx?.clear();this.menu=true;this.game=null;this.setAircraft(aircraft,pilot);if(this.currentMission!==stage)this.loadWorld(MISSIONS[stage]);this.helicopter.visible=true;this.enemyModels.forEach(m=>m.visible=false);this.pickupModels.forEach(m=>m.visible=false);this.destructibleModels?.forEach(m=>m.visible=false);this.sensorBeaconModels?.forEach(m=>m.visible=false);this.supplyCrateModels?.forEach(m=>m.visible=false);if(this.farpModel)this.farpModel.visible=false;if(this.pdDomeMesh)this.pdDomeMesh.visible=false;if(this.spotterGroup)this.spotterGroup.visible=false;this.bombModels.forEach(m=>m.visible=false);this.labels.forEach(l=>l.hidden=true);this.hazardLabels.forEach(l=>l.hidden=true);this.shield.visible=false;this.winch.visible=false;if(this.winchBasket)this.winchBasket.visible=false;this.winchCable?.update(0,0,null);this.winchArc.visible=false;if(this.searchlightSpot)this.searchlightSpot.visible=false;this.projectiles.clear();this.particles=[];if(this.particleMesh){this.particleMesh.count=0;this.particleMesh.visible=false;}this.shadow.visible=true;}
  async warmMissionShaders(game=this.game){
    if(this._shaderWarmInFlight){
      await this._shaderWarmInFlight.catch(()=>false);
    }
    const run=this._runWarmMissionShaders(game);
    this._shaderWarmInFlight=run;
    try{
      return await run;
    }finally{
      if(this._shaderWarmInFlight===run){
        this._shaderWarmInFlight=null;
      }
    }
  }
  async _runWarmMissionShaders(game=this.game){
    if(this.disposed||this.compatibility||this.graphicsSuspended)return false;
    const renderer=this.renderer,scene=this.scene,camera=this.camera;
    if(!renderer||(typeof renderer.compile!=='function'&&typeof renderer.compileAsync!=='function')||!scene||!camera)return false;
    void game;
    const candidates=new Set([
      this.shield,
      this.winch,
      this.winchBasket,
      this.winchArc,
      this.wingmate,
      this.pylonTetherGroup,
      this.farpModel,
      this.bossSignal,
      this.bossTelegraphGroup,
      this.spotterGroup,
      this.pdDomeMesh,
      this.samLaser,
      this.searchlightSpot,
      this.searchlightCone,
      this.rotorBlurDisc,
      this.baseBeacon,
      this.shadow,
      this.winchCable?.group,
      ...(this.winchSegments??[]),
      ...(this.enemySearchlights??[]),
      ...(this.enemyModels?.values?.()??[]),
      ...(this.pickupModels?.values?.()??[]),
      ...(this.destructibleModels?.values?.()??[]),
      ...(this.bombModels?.values?.()??[]),
      ...(this.sensorBeaconModels?.values?.()??[]),
      ...(this.supplyCrateModels?.values?.()??[]),
      ...(this.mapHazardModels?.values?.()??[]),
      this.particleMesh,
      ...(this.projectiles?.group?.children??[]),
      this.flightEffects,
      ...(this.flightEffects?.children??[]),
      ...(this.vfx?.group?.children??[]),
      ...(this.vfx?.heatGroup?.children??[]),
      ...(this.vfx?.decalGroup?.children??[]),
      ...(this.vfx?.wreckGroup?.children??[]),
      ...(this.vfx?.downwashGroup?.children??[]),
      ...(this.vfx?.flareGroup?.children??[])
    ]);
    const warmKey=`${this.currentMission??-1}:${Boolean(usesBloom(this))}:${this.selectedAircraft}`;
    const isRealSoftwareGl=Boolean(this.isSoftwareGl&&renderer instanceof THREE.WebGLRenderer);
    if(isRealSoftwareGl&&this._lastWarmShaderKey===warmKey)return true;
    const saved=[];
    const restoreVisibility=()=>{
      while(saved.length){
        const [obj,prev]=saved.pop();
        obj.visible=prev;
      }
    };
    if(!isRealSoftwareGl){
      for(const obj of candidates){
        if(!obj||typeof obj.visible!=='boolean')continue;
        saved.push([obj,obj.visible]);
        obj.visible=true;
      }
    }
    const prevCompileTarget=typeof renderer.getRenderTarget==='function'?renderer.getRenderTarget():null;
    const warmComposerTarget=usesBloom(this)&&this.composer?.renderTarget1?this.composer.renderTarget1:null;
    try{
      if(warmComposerTarget&&typeof renderer.setRenderTarget==='function'){
        renderer.setRenderTarget(warmComposerTarget);
      }
      if(typeof renderer.compile==='function'){
        const compiled=renderer.compile(scene,camera);
        this._lastWarmShaderKey=warmKey;
        if(warmComposerTarget&&typeof renderer.setRenderTarget==='function'){
          renderer.setRenderTarget(prevCompileTarget);
        }
        restoreVisibility();
        const supported=typeof renderer.getContext==='function'
          ? renderer.getContext()?.getSupportedExtensions?.()?.includes?.('KHR_parallel_shader_compile')
          : true;
        if(compiled&&typeof compiled.forEach==='function'&&renderer.properties?.get&&supported&&renderer.extensions?.get?.('KHR_parallel_shader_compile')){
          for(let tick=0;tick<25&&compiled.size>0;tick++){
            compiled.forEach(mat=>{
              const prog=renderer.properties.get(mat)?.currentProgram;
              if(this.disposed||this.graphicsSuspended||!prog||typeof prog.isReady!=='function'||prog.isReady()){
                compiled.delete(mat);
              }
            });
            if(compiled.size===0||this.disposed||this.graphicsSuspended)break;
            await new Promise(resolve=>setTimeout(resolve,10));
          }
        }
        return !this.disposed&&!this.graphicsSuspended;
      }else{
        await renderer.compileAsync(scene,camera);
      }
      return !this.disposed&&!this.graphicsSuspended;
    }catch{
      return false;
    }finally{
      if(warmComposerTarget&&typeof renderer.setRenderTarget==='function'&&renderer.getRenderTarget()===warmComposerTarget){
        renderer.setRenderTarget(prevCompileTarget);
      }
      restoreVisibility();
    }
  }
  aimAt(x,y){
    this.screenPoint.set(x/this.width*2-1,-y/this.height*2+1);
    this.raycaster.setFromCamera(this.screenPoint,this.camera);
    // Project the cursor onto the nearest aircraft silhouette at its own elevation.
    const ray=this.raycaster.ray;
    let target=null,nearest=Infinity;
    for(const enemy of this.game?.enemies??[]){
      if(enemy.dead)continue;
      v.set(enemy.x,enemy.y,enemy.z).sub(ray.origin);
      const depth=v.dot(ray.direction);
      if(depth<=0||depth>=nearest)continue;
      if(v.lengthSq()-depth*depth<=enemy.r*enemy.r){target=enemy;nearest=depth;}
    }
    if(target)return {id:target.id,x:target.x,y:target.y,z:target.z};
    this.aimPlane.constant=-(this.game?.player.y??18);
    const hit=ray.intersectPlane(this.aimPlane,v);
    if(hit&&hit.distanceToSquared(ray.origin)<=180*180)return {x:hit.x,z:hit.z};
    ray.at(90,v);
    return {x:v.x,z:v.z};
  }
  spawnCallout(x,y,z,text,kind='score'){
    if(!this.labelLayer||!text||!Number.isFinite(x)||!Number.isFinite(z))return;
    this._callouts??=[];this._calloutPool??=[];
    if(this._callouts.length>=14){
      const oldest=this._callouts.shift();
      if(oldest?.el){oldest.el.hidden=true;this._calloutPool.push(oldest.el);}
    }
    let el=this._calloutPool.pop();
    if(!el&&typeof document!=='undefined'){
      el=document.createElement('div');
      this.labelLayer.appendChild(el);
    }
    if(!el)return;
    el.className=`combat-callout ${kind}`;
    el.textContent=text;
    el.hidden=false;
    this._callouts.push({x,y:Number.isFinite(y)?y:18,z,life:.78,maxLife:.78,el});
  }
  updateCallouts(dt){
    if(!this._callouts?.length)return;
    const rise=this.settings?.reduceMotion?0:7.5;
    for(let i=this._callouts.length-1;i>=0;i--){
      const c=this._callouts[i];
      c.life-=dt;
      if(c.life<=0){
        c.el.hidden=true;
        this._calloutPool.push(c.el);
        this._callouts.splice(i,1);
        continue;
      }
      c.y+=rise*dt;
      const p=this.project(c.x,c.y,c.z);
      if(!p.visible||p.x<-40||p.x>this.width+40||p.y<-40||p.y>this.height+40){
        c.el.hidden=true;
        continue;
      }
      c.el.hidden=false;
      const alpha=clamp(c.life/(c.maxLife*.45),0,1);
      c.el.style.opacity=alpha.toFixed(2);
      c.el.style.transform=`translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px) translate(-50%,-50%)`;
    }
  }
  project(x,y,z){v.set(x,y,z).project(this.camera);return {x:(v.x*.5+.5)*this.width,y:(-.5*v.y+.5)*this.height,visible:v.z<1&&v.z>0};}
  updateTargetLock(aimTarget){
    if(typeof document==='undefined')return null;
    const el=this._targetLockEl??document.getElementById('target-lock');
    if(!el)return null;
    this._targetLockEl=el;
    const g=this.game;
    if(this.menu||!g||g.state!=='playing'){el.hidden=true;return null;}
    let enemy=aimTarget?.id!=null?g.enemies.find(e=>!e.dead&&e.id===aimTarget.id):null;
    const boss=g.boss;
    const coreOpen=Boolean(boss&&!boss.dead&&boss.bossTelegraph?.phase==='open');
    if(!enemy&&coreOpen)enemy=boss;
    if(!enemy){el.hidden=true;return null;}
    const p=this.project(enemy.x,enemy.y??18,enemy.z);
    if(!p.visible||p.x<-40||p.x>this.width+40||p.y<-40||p.y>this.height+40){el.hidden=true;return null;}
    const isBoss=enemy.type==='boss';
    const isCore=isBoss&&enemy.bossTelegraph?.phase==='open';
    el.hidden=false;
    el.classList.toggle('boss-target',isBoss);
    el.classList.toggle('core-open',isCore);
    el.style.transform=`translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px) translate(-50%,-50%)`;
    const tag=el.firstElementChild;
    if(tag)tag.textContent=isCore?'CORE OPEN':(isBoss?'BOSS LOCK':'LOCK');
    return {id:enemy.id,isBoss,isCore,x:p.x,y:p.y};
  }
  updateSalvoLocks(){
    if(typeof document==='undefined')return 0;
    const host=this._salvoLocksEl??document.getElementById('salvo-locks');
    if(!host)return 0;
    this._salvoLocksEl=host;
    const pips=host.children;
    const g=this.game;
    const locks=!this.menu&&g?.state==='playing'?(g.salvoLocks??[]):[];
    let shown=0;
    for(let i=0;i<pips.length;i++){
      const pip=pips[i];
      const lock=locks[i];
      if(!lock){pip.hidden=true;continue;}
      const p=this.project(lock.x,lock.y??18,lock.z);
      if(!p.visible||p.x<-40||p.x>this.width+40||p.y<-40||p.y>this.height+40){pip.hidden=true;continue;}
      // Offset stacked boss locks cleanly so multiple pips on one boss stay readable
      const stackShift=locks.slice(0,i).filter(o=>o.id===lock.id&&o.kind===lock.kind).length;
      const ox=stackShift?(stackShift===1?-16:16):0;
      const oy=stackShift?-12:0;
      pip.hidden=false;
      pip.style.transform=`translate(${(p.x+ox).toFixed(1)}px,${(p.y+oy).toFixed(1)}px) translate(-50%,-50%) rotate(45deg)`;
      const lbl=pip.firstElementChild;
      if(lbl)lbl.textContent=`L${lock.slot||i+1}`;
      shown++;
    }
    return shown;
  }
  burst({x,z,y=18,big=false},kind='explosion'){
    const budget=getRenderQuality(this.qualityLevel),baseCount=this.settings.reduceMotion?(kind==='rescue'?10:12):kind==='rescue'?30:big?65:28,count=Math.max(4,Math.round(baseCount*budget.burstScale));for(let i=0;i<count;i++){
      const a=Math.random()*Math.PI*2,speed=(big?18:10)*(.3+Math.random());const lifetime=.3+Math.random()*(big?1.3:.7);
      this.particles.push({x,y,z,vx:Math.cos(a)*speed,vy:kind==='rescue'?5+Math.random()*8:Math.random()*9-2,vz:Math.sin(a)*speed,life:lifetime,max:lifetime,size:kind==='rescue'?.18:.25+Math.random()*.6,color:kind==='rescue'?'#b0ffdb':kind==='hit'?'#ff654a':Math.random()>.4?'#ffbe63':'#ff7751'});
    }if(this.particles.length>budget.particleLimit)this.particles.splice(0,this.particles.length-budget.particleLimit);if(!this.settings.reduceMotion&&kind!=='rescue')this.shake=Math.max(this.shake,big?.65:.22);
  }
  event(e){
    const reduce=this.settings.reduceMotion;
    if(e.type==='bossDown' && e.unlocked && this.game){
      for(const rescue of this.game.rescues){
        if(rescue.status==='waiting'){
          const ry=this.game.pickupAltitude(rescue);
          this.burst({...rescue,y:ry},'rescue');
          this.vfx?.spawnExplosion(rescue.x,ry,rescue.z,false,'rescue',this.qualityLevel,reduce);
        }
      }
    }
    if(e.type==='explosion'||e.type==='chainBlast'){
      this.burst({...e,big:e.big||e.type==='chainBlast'},e.kind==='cryo'||e.kind==='capacitor'?'rescue':'explosion');
      this.vfx?.spawnExplosion(e.x,e.y??18,e.z,Boolean(e.big||e.type==='chainBlast'),e.kind==='cryo'||e.kind==='capacitor'?'rescue':'explosion',this.qualityLevel,reduce);
      const surf=this.game?.altitudeLimits(e.x,e.z,e.y??18,0).surface??0.5;
      if((e.y??18)<=surf+14||e.big){
        if(surf<1.05){
          this.vfx?.spawnWaterSpray(e.x,surf+0.1,e.z,Boolean(e.big||e.type==='chainBlast'));
        }else{
          this.vfx?.spawnDecal(e.x,surf,e.z,(e.big||e.type==='chainBlast')?6.8:4.2,e.kind==='cryo'?'#a8ecff':'#181412',14);
          this.vfx?.spawnScorchDecal?.(e.x,surf,e.z,(e.big||e.type==='chainBlast')?6.2:3.8,e.kind==='cryo'?'#284654':'#191412',28);
        }
      }
      if(this._transientLights){
        if(this._transientLights.length>=16)this._transientLights.shift();
        this._transientLights.push({x:e.x,y:(e.y??18)+1.5,z:e.z,color:e.kind==='cryo'?'#8cf4ff':'#ff8a3d',intensity:e.big?16:9,radius:e.big?42:28,life:e.big?.75:.42,maxLife:e.big?.75:.42});
      }
      if((e.big||e.type==='chainBlast'||e.kind==='radar')&&surf>=1.05){
        this.vfx?.spawnWreckage?.(e.x,surf,e.z,e.type==='chainBlast'?1.15:1.0,e.kind||'wreck');
      }
      const waterU=this.world?.group?.getObjectByName('Animated open water')?.material?.uniforms?.uImpactPos;
      if(waterU)waterU.value.set(e.x,e.z,this.world?.mapKind==='islands'?this.time*1.7:this.time,e.big?1.0:.7);
      if(!reduce){
        const waveCol=e.kind==='cryo'?'#8cf4ff':(e.big||e.type==='chainBlast')?'#ff9b52':'#ffbe70';
        this.vfx?.spawnShockwave?.(e.x,e.y??18,e.z,waveCol,(e.big||e.type==='chainBlast')?28:14);
        this.camRecoil=Math.max(this.camRecoil,e.big?1.1:.45);
      }
      if(e.points>0){
        const combo=this.game?.combo??0;
        const label=combo===6?`+${e.points} OVERDRIVE x6!`:(combo>=9&&combo%3===0?`+${e.points} ACE x${combo}!`:(combo>=3?`+${e.points} x${combo}`:`+${e.points}`));
        const kind=e.big||combo>=6?'boss':(combo>=3?'crit':'score');
        this.spawnCallout?.(e.x,(e.y??18)+2.4,e.z,label,kind);
      }
    }else if(e.type==='chainArc'){
      this.vfx?.spawnChainArc?.(e.x1,e.y1??18,e.z1,e.x2,e.y2??18,e.z2);
    }else if(e.type==='hit'){
      this.burst(e,'hit');
      this.vfx?.spawnExplosion(e.x,e.y??18,e.z,false,'hit',this.qualityLevel,reduce);
    }else if(e.type==='fire'){
      const muzzleCol=e.overdrive?'#fff08a':e.rail?'#7ef4ff':'#9fffe4';
      const fireAngle=(this.game?.aircraft!=='airplane'&&Number.isFinite(this.game?.player?.aimAngle))?this.game.player.aimAngle:(this.game?.player?.angle??0);
      const mx=e.x+Math.sin(fireAngle)*1.4,mz=e.z-Math.cos(fireAngle)*1.4;
      this.vfx?.spawnMuzzle(mx,e.y??18,mz,fireAngle,muzzleCol,false);
      if(this._transientLights){
        if(this._transientLights.length>=16)this._transientLights.shift();
        this._transientLights.push({x:mx,y:e.y??18,z:mz,color:muzzleCol,intensity:e.rail?7.5:5.5,radius:18,life:.065,maxLife:.065});
      }
    }else if(e.type==='rocket'){
      this.vfx?.spawnMuzzle(e.x,e.y??18,e.z,this.game?.player.angle??0,'#ffae60',true);
      if(this._transientLights){
        if(this._transientLights.length>=16)this._transientLights.shift();
        this._transientLights.push({x:e.x,y:e.y??18,z:e.z,color:'#ffb868',intensity:7,radius:22,life:.22,maxLife:.22});
      }
      if(!reduce)this.camRecoil=Math.max(this.camRecoil,.32);
    }else if(e.type==='scrape'){
      this.vfx?.spawnScrape(e.x,e.y??18,e.z,'#ffcf78');
    }else if(e.type==='evade'){
      this.vfx?.spawnEvade(e.x,e.y??18,e.z);
      if(!reduce)this.vfx?.spawnShockwave?.(e.x,e.y??18,e.z,'#7ef5ff',15);
      this.spawnCallout?.(e.x,(e.y??18)+2.6,e.z,e.text||'EVADE +100','rescue');
    }else if(e.type==='flare'){
      this.vfx?.spawnFlare(e.x??this.game?.player.x??0,e.y??this.game?.player.y??18,e.z??this.game?.player.z??0,this.game?.player.angle??0);
      if(e.emp){
        this.vfx?.spawnShockwave(e.x??this.game?.player.x??0,e.y??this.game?.player.y??18,e.z??this.game?.player.z??0,'#b88cff',34);
        this._empPulseTimer=Math.max(this._empPulseTimer||0,.4);
      }
      if(!reduce)this.camRecoil=Math.max(this.camRecoil,.26);
    }else if(e.type==='suppress'){
      this.vfx?.spawnRetardant(e.x??this.game?.player.x??0,e.y??this.game?.player.y??18,e.z??this.game?.player.z??0,e.radius??24);
      if(!reduce)this.camRecoil=Math.max(this.camRecoil,.2);
    }else if(e.type==='hardpointBreak'){
      this.burst({...e,big:true},'explosion');
      this.vfx?.spawnHardpointBreak(e.x??0,e.y??18,e.z??0);
      this.spawnCallout?.(e.x??0,(e.y??18)+2.8,e.z??0,'+400 BREAK','boss');
      if(!reduce){this.vfx?.spawnShockwave?.(e.x??0,e.y??18,e.z??0,'#ffae5c',22);this.camRecoil=Math.max(this.camRecoil,.85);this.hitStopTimer=.055;}
    }else if(e.type==='bossDown'){
      const surf=this.game?.altitudeLimits(e.x??0,e.z??0,18,0).surface??0.5;
      if(Number.isFinite(e.x)&&Number.isFinite(e.z)&&surf>=1.05){
        this.vfx?.spawnWreckage?.(e.x,surf,e.z,1.5,'boss');
      }
      this.spawnCallout?.(e.x??0,(e.y??18)+3.4,e.z??0,'BOSS DOWN!','boss');
      if(!reduce){this.vfx?.spawnShockwave?.(e.x??0,e.y??18,e.z??0,'#ffcf7a',44);this.hitStopTimer=.085;}
    }else if(e.type==='bossSignature'||e.type==='radarJam'){
      const col=e.kind==='cryo'?'#8ef5ff':(e.kind==='emp'||e.type==='radarJam')?'#b38cff':e.kind==='fire'?'#ff8b4a':'#ffe094';
      this.vfx?.spawnShockwave(e.x??0,e.y??18,e.z??0,col,e.type==='radarJam'?38:30);
      if(e.type==='radarJam'||e.kind==='emp')this._empPulseTimer=.65;
      if(!reduce)this.camRecoil=Math.max(this.camRecoil,.42);
    }else if(e.type==='samLaunch'){
      this.vfx?.spawnMuzzle(e.x??0,e.y??12,e.z??0,0,'#ff6654',true);
    }else if(e.type==='wingmateOrder'){
      this.vfx?.spawnWingmateOrder(e.x??this.game?.player.x??0,e.y??this.game?.player.y??18,e.z??this.game?.player.z??0);
    }else if(e.type==='crit'){
      this.vfx?.spawnRicochet(e.x,e.y??18,e.z,'#7ef8ff');
      this.spawnCallout?.(e.x,(e.y??18)+2.2,e.z,e.text||'CRIT!','crit');
      if(!reduce)this.camRecoil=Math.max(this.camRecoil,.16);
    }else if(e.type==='rescue'){
      this.spawnCallout?.(e.x,(e.y??18)+2.8,e.z,'RESCUED!','rescue');
      this.vfx?.spawnShockwave?.(e.x??0,e.y??18,e.z??0,'#8effcb',18);
    }else if(e.type==='missileIntercept'){
      this.burst({...e,y:e.y??18,big:false},'explosion');
      this.vfx?.spawnExplosion(e.x,e.y??18,e.z,false,'explosion',this.qualityLevel,reduce);
    }else if(e.type==='shieldBlock'){
      this.vfx?.spawnRicochet(e.x,e.y??18,e.z,'#8ed4ff');
    }else if(e.type==='zoneUnlocked'||e.type==='pylonsCleared'||e.type==='jammerDown'||e.type==='bossPhaseShift'||e.type==='bossHardpoint'||e.type==='bossPhaseBreak'||e.type==='bossCoreBreak'||e.type==='phaseBreak'){
      const isPhase=e.type==='bossPhaseShift'||e.type==='bossPhaseBreak'||e.type==='phaseBreak';
      const col=isPhase?'#ffae5c':e.type==='jammerDown'?'#c78dff':'#76f8ff';
      const bx=e.x??this.game?.boss?.x??0,by=e.y??this.game?.boss?.y??18,bz=e.z??this.game?.boss?.z??0;
      this.vfx?.spawnShockwave(bx,by,bz,col,isPhase?38:24);
      if(isPhase){
        this.burst({x:bx,y:by,z:bz,big:true},'explosion');
        this.spawnCallout?.(bx,by+3.8,bz,e.text||'PHASE SHIFT!','boss');
        if(!reduce)this.camRecoil=Math.max(this.camRecoil,.52);
      }
      if(!reduce&&e.type!=='zoneUnlocked'&&e.type!=='pylonsCleared'&&e.type!=='jammerDown'){
        this.hitStopTimer=Math.max(this.hitStopTimer||0,.042);
      }
    }else if(e.type==='crashImpact'){
      const ix=e.x??0,iz=e.z??0,iy=e.surfaceY??e.y??0.5;
      if(e.waterImpact){
        this.vfx?.spawnWaterSpray?.(ix,iy+0.1,iz,true);
        const waterU=this.world?.group?.getObjectByName?.('Animated open water')?.material?.uniforms?.uImpactPos;
        if(waterU)waterU.value.set(ix,iz,this.world?.mapKind==='islands'?this.time*1.7:this.time,0.9);
      }else{
        this.vfx?.spawnExplosion?.(ix,iy,iz,false,'explosion',this.qualityLevel,reduce);
        this.vfx?.spawnScorchDecal?.(ix,iy,iz,3.6,'#181412',24);
        this.vfx?.spawnWreckage?.(ix,iy,iz,0.85,e.enemyType||'wreck');
      }
      if(this.particles&&this.settings)this.burst({x:ix,y:iy,z:iz,big:Boolean(e.waterImpact)},e.waterImpact?'rescue':'explosion');
    }else if(e.type==='hitstop'){
      if(!reduce&&e.durationMs>0)this.hitStopTimer=Math.max(this.hitStopTimer||0,e.durationMs/1000);
    }
    if((e.type==='mapActive'&&e.kind==='storm'&&e.effect!=='snow'||(e.type==='weatherFront'&&e.phase==='active'&&e.lightning))&&!reduce){
      this.lightningFlash=1;
    }
    if(['shieldHit','rescue','pickup','delivery'].includes(e.type)){
      const y=e.y??this.game?.player.y??18;
      this.burst({...e,y},'rescue');
      this.vfx?.spawnExplosion(e.x??this.game?.player.x??0,y,e.z??this.game?.player.z??0,false,'rescue',this.qualityLevel,reduce);
      if(e.type==='rescue'||e.type==='pickup')this._recentSkyhookTime=this.time;
    }
  }
  update(dt,time){
    if(this.disposed)return;
    time=this.menu?time:(this.game?.time??0);
    if(this.hitStopTimer>0){this.hitStopTimer=Math.max(0,this.hitStopTimer-dt);}
    this._empPulseTimer=Math.max(0,(this._empPulseTimer||0)-dt);
    const visualHitstop=this.hitStopTimer>0||(!this.settings.reduceMotion&&(this.game?.hitstopTimer??0)>0);
    const hitStopScale=visualHitstop?.25:1;
    const simDt=(this.menu||this.game?.state==='playing'?dt:0)*hitStopScale;const cameraDt=this.menu||this.game?.state==='briefing'?dt:simDt;this.time=time;
    const wf=!this.menu?this.game?.weatherFront:null;
    const frontIntensity=wf?.intensity??0;
    this.renderSettings.windX=wf?.windX??0;this.renderSettings.windZ=wf?.windZ??0;
    this.world.update(simDt,time,wf?.kind==='squall'?frontIntensity:0);this.surfacePolish?.userData.update(time,this.renderSettings);if(this.skyMaterial?.uniforms?.uTime)this.skyMaterial.uniforms.uTime.value=this.settings.reduceMotion?0:time;
    this.cloudDeck?.update(time,wf?.windX??0,wf?.windZ??0,this._sunOffset,this.qualityTier??this.qualityLevel,this.settings.reduceMotion);
    this.windsocks?.update(time,wf?.windX??0,wf?.windZ??0,this.settings.reduceMotion);
    if(this.baseLighting&&this.scene?.fog){
      const fogBoost=wf?.kind==='whiteout'?.55:wf?.kind==='dust'?.42:.32;
      this.scene.fog.density=this.baseLighting.fogDensity*(1+frontIntensity*fogBoost);
      if(this.skyMaterial?.uniforms?.cloudCover){
        this.skyMaterial.uniforms.cloudCover.value=clamp((this.baseLighting.cloudCover??.45)+frontIntensity*.24,0,.96);
      }
    }
    if(wf?.phase==='active'&&wf.lightning&&!this.settings.reduceMotion&&simDt>0){
      this._frontLightningCd=(this._frontLightningCd??0)-simDt;
      if(this._frontLightningCd<=0){
        this._frontLightningCd=4.2+((Math.sin(time*17.3)*.5+.5)*3.6);
        this.lightningFlash=Math.max(this.lightningFlash,.82);
      }
    }else if(frontIntensity<=0.01){
      this._frontLightningCd=1.8;
    }
    if(this.lightningFlash>0&&this.baseLighting){
      this.lightningFlash=Math.max(0,this.lightningFlash-simDt*4.2);
      const pulse=this.lightningFlash*(0.65+0.35*Math.sin(time*48));
      this.sun.intensity=this.baseLighting.sunIntensity+pulse*2.6;
      this.sun.color.copy(this.baseLighting.sunColor).lerp(color.set('#d8efff'),pulse*.75);
      if(this.skyMaterial?.uniforms?.strength)this.skyMaterial.uniforms.strength.value=this.baseLighting.glowStrength+pulse*.55;
      if(this.lightningFlash===0){
        this.sun.intensity=this.baseLighting.sunIntensity;
        this.sun.color.copy(this.baseLighting.sunColor);
        if(this.skyMaterial?.uniforms?.strength)this.skyMaterial.uniforms.strength.value=this.baseLighting.glowStrength;
      }
    }
    const p=this.game?.player;
    this.studioRemaster?.update?.(time,this.settings);
    this.helicopter.userData.animate?.(time,this.settings.reduceMotion,p?.hitFlash||0,Boolean(p?.boosting));
    for(const bm of this.helicopter.userData.bladeMaterials||[])bm.opacity=this.settings.reduceMotion?1:(p?.boosting?.06:.085);
    const rigData=this.upgradeRig?.userData;
    if(rigData?.navStrobeMat&&rigData?.navBeaconMat){
      const reduce=Boolean(this.settings.reduceMotion);
      const navGain=this.mission&&['harbor','canal','islands','rain','volcano','wildfire'].includes(this.mission.mapKind)?1:.78;
      if(rigData.navRedMat)rigData.navRedMat.opacity=.88*navGain;
      if(rigData.navGreenMat)rigData.navGreenMat.opacity=.88*navGain;
      if(reduce){
        rigData.navStrobeMat.opacity=.32*navGain;
        rigData.navBeaconMat.opacity=.48*navGain;
        rigData.navStrobe.scale.setScalar(1.1);
      }else{
        const cycle=((time%1.4)+1.4)%1.4;
        const doublePulse=(cycle<.065||cycle>.145&&cycle<.21)?1:0;
        const beaconWave=.22+.78*Math.pow(.5+.5*Math.sin(time*4.2),2.6);
        rigData.navStrobeMat.opacity=doublePulse*navGain;
        rigData.navStrobe.scale.setScalar(doublePulse?1.65:.8);
        rigData.navBeaconMat.opacity=beaconWave*.9*navGain;
        rigData.navBeacon.scale.setScalar(.85+beaconWave*.45);
      }
    }
    if(rigData?.rotorGroup&&rigData?.exhaustMat){
      const rotorTier=this.activeUpgrades?.rotor||0;
      const boosting=Boolean(p?.boosting);
      const speed=p?Math.hypot(p.vx||0,p.vz||0):0;
      const thrustDrive=p?clamp((boosting?1:0)+Math.max(0,(p.throttle||1)-1)*1.4+Math.max(0,(speed-16)/26)*.65,0,1.4):0;
      const showPlume=rotorTier>0||thrustDrive>.12;
      rigData.rotorGroup.visible=showPlume;
      if(showPlume){
        const flicker=this.settings.reduceMotion?1:.88+.24*Math.sin(time*42);
        const baseScale=rotorTier>=2?1.24:(rotorTier>0?1.0:.72);
        const zStretch=(baseScale*(.75+thrustDrive*.85))*flicker;
        const xyScale=baseScale*(.82+thrustDrive*.26);
        rigData.flameL.scale.set(xyScale,xyScale,zStretch);
        rigData.flameR.scale.set(xyScale,xyScale,zStretch);
        rigData.exhaustMat.color.set(boosting?'#8ef4ff':(thrustDrive>.55?'#ffd27a':'#ff9d4a'));
        rigData.exhaustMat.opacity=clamp((.42+thrustDrive*.46)*flicker,.28,.95);
      }
    }
    const close=!this.menu&&p&&this.settings.camera!=='overview';
    if(this.menu){
      const wide=this.width/this.height>1.2;
      this.helicopter.position.set(wide?21:18,24+(this.settings.reduceMotion?0:Math.sin(time*1.2)*.35),9);
      if(this.helicopter.userData.visual)this.helicopter.userData.visual.rotation.set(0,0,0);this.helicopter.rotation.set(this.settings.reduceMotion?0:.035*Math.sin(time),-1.05+(this.settings.reduceMotion?0:Math.sin(time*.22)*.12),this.selectedAircraft==='airplane'?-.12:-.045);this.helicopter.scale.setScalar((wide?2.25:1.8)*(this.selectedAircraft==='airplane'?.9:1));
      if(this.width<=760&&this.width<this.height){
        this.hangarHeading??=document.querySelector('.game-title h1');
        this.hangarLoadout??=document.getElementById('flight-loadout');
        framePortraitHangar(this,this.hangarHeading,this.hangarLoadout);
      }else{
        this.camera.position.lerp(this.cameraTarget.set(wide?36:31,wide?42:49,wide?64:70),1-Math.exp(-dt*3));
        this.look.lerp(this.lookTarget.set(wide?-1:0,wide?13:8,0),1-Math.exp(-dt*3));
      }
      this.shadow.position.set(this.helicopter.position.x,1.08,this.helicopter.position.z);this.shadow.scale.setScalar(2);this.shadow.material.opacity=.3;this.updateRescueModels(null,time);this.mapHazardModels.forEach(m=>m.userData.update(initialHazard(m.userData.descriptor),0,true));this.baseBeacon.visible=false;
      if(this._shadowRadius!==110){this._shadowRadius=110;const cam=this.sun.shadow.camera;cam.left=cam.bottom=-110;cam.right=cam.top=110;cam.updateProjectionMatrix();}
      this.sun.target.position.set(0,0,0);this.sun.position.copy(this._sunOffset);
      this.world?.setTreeWash?.(0,-999,0,0);
      this.renderSettings.washX=0;this.renderSettings.washY=-999;this.renderSettings.washZ=0;this.renderSettings.washPower=0;
      if(this.hazardGlowLight)this.hazardGlowLight.intensity=0;
      this.winchCable?.update(0,time,null);
    }else if(p){
      const portrait=this.width<this.height;
      const focusR=close?54:74;
      if(this._shadowRadius!==focusR){this._shadowRadius=focusR;const cam=this.sun.shadow.camera;cam.left=cam.bottom=-focusR;cam.right=cam.top=focusR;cam.updateProjectionMatrix();}
      const texel=(focusR*2)/Math.max(512,this.sun.shadow.mapSize?.x||2048);
      const snapX=Math.round(p.x/texel)*texel,snapZ=Math.round(p.z/texel)*texel;
      this.sun.target.position.set(snapX,0,snapZ);
      this.sun.position.set(snapX+this._sunOffset.x,this._sunOffset.y,snapZ+this._sunOffset.z);
      const winchTarget=this.game.hoverTarget;
      if(close){
        const fx=Math.sin(p.angle),fz=-Math.cos(p.angle);
        const winchTilt=!this.settings.reduceMotion&&this.game.aircraft==='helicopter'&&winchTarget?1:0;
        const chaseDist=(portrait?26:21)-winchTilt*1.5,chaseHeight=(portrait?11.5:6.8)+winchTilt*4.2;
        const dx=p.x-fx*chaseDist+p.vx*.08,dz=p.z-fz*chaseDist+p.vz*.08;
        let dy=p.y+chaseHeight;
        for(const obstacle of this.world.obstacles){
          const minX=obstacle.x-obstacle.w*.5-2,maxX=obstacle.x+obstacle.w*.5+2,minZ=obstacle.z-obstacle.d*.5-2,maxZ=obstacle.z+obstacle.d*.5+2;
          const midX=(p.x+dx)*.5,midZ=(p.z+dz)*.5;
          const hitCam=dx>=minX&&dx<=maxX&&dz>=minZ&&dz<=maxZ,hitMid=midX>=minX&&midX<=maxX&&midZ>=minZ&&midZ<=maxZ;
          if((hitCam||hitMid)&&obstacle.h>p.y-1&&(obstacle.bottom??-Infinity)<dy)dy=Math.max(dy,Math.min(obstacle.h+3.5,p.y+chaseHeight+12));
        }
        this.cameraTarget.set(dx,dy,dz);
        const lookY=winchTilt?lerp(p.y+.6,winchTarget.y+1.0,.35):p.y+.6;
        this.lookTarget.set(p.x+fx*(14-winchTilt*4)+p.vx*.14,lookY,p.z+fz*(14-winchTilt*4)+p.vz*.14);
        if(portrait && this.deckCrew)this.frameMovingPickup(p,fx,fz);
      }else{
        const behind=61,height=portrait?80:65;
        this.cameraTarget.set(p.x+p.vx*.18,p.y+height,p.z+behind+p.vz*.1);
        this.lookTarget.set(p.x+p.vx*.24,p.y-13,p.z-8+p.vz*.1);
      }
      this.camera.position.lerp(this.cameraTarget,1-Math.exp(-cameraDt*(close?6.5:5)));
      this.look.lerp(this.lookTarget,1-Math.exp(-cameraDt*(close?8.5:7)));
      this.helicopter.position.set(p.x,p.y,p.z);
      const localForward=p.vx*Math.sin(p.angle)-p.vz*Math.cos(p.angle),localSide=p.vx*Math.cos(p.angle)+p.vz*Math.sin(p.angle);
      const plane=this.game.aircraft==='airplane';
      const visual=this.helicopter.userData.visual;const pitch=(p.pitch??0)+(plane?-.025+((p.throttle||1)-1)*-.06:clamp(-localForward*.007,-.25,.25)),bank=plane?-(p.bank||0):clamp(-localSide*.009-(p.bank||0)*.75,-.34,.34);
      if(visual){this.helicopter.rotation.set(0,-p.angle,0);visual.rotation.set(pitch,0,bank,'YXZ');}else this.helicopter.rotation.set(pitch,-p.angle,bank,'YXZ');this.helicopter.scale.setScalar(1);
      const rawAngleDelta=Number.isFinite(this.prevPlayerAngle)?Math.atan2(Math.sin(p.angle-this.prevPlayerAngle),Math.cos(p.angle-this.prevPlayerAngle)):0;
      this.prevPlayerAngle=p.angle;
      if(plane&&this.helicopter.userData?.setControlSurfaces){
        const yawRate=cameraDt>1e-4?clamp(rawAngleDelta/cameraDt,-2.5,2.5):(p.bank||0)*0.6;
        this.helicopter.userData.setControlSurfaces({
          bank:p.bank||0,
          pitch:p.pitch??pitch,
          yaw:Math.abs(yawRate)>0.01?yawRate:(p.bank||0)*0.55,
          reduced:Boolean(this.settings.reduceMotion)
        });
      }
      const chinTurret=this.upgradeRig?.userData?.chinTurret;
      if(chinTurret){
        chinTurret.visible=!plane;
        const aimDelta=!plane&&Number.isFinite(p.aimAngle)?Math.atan2(Math.sin(p.aimAngle-p.angle),Math.cos(p.aimAngle-p.angle)):0;
        const targetYaw=-aimDelta;
        const cur=chinTurret.rotation.y||0;
        chinTurret.rotation.y=cur+Math.atan2(Math.sin(targetYaw-cur),Math.cos(targetYaw-cur))*(1-Math.exp(-dt*18));
      }
      this.helicopter.visible=true;
      const surface=this.game.altitudeLimits(p.x,p.z,p.y,0).surface;
      const separation=Math.max(0,p.y-surface);
      this.shadow.position.set(p.x,surface+.12,p.z);
      this.shadow.scale.setScalar(clamp(1.2-separation*.009,.55,1.2));
      this.shadow.material.opacity=clamp(.4-separation*.005,.06,.4);
      const washPower=separation<22?clamp(1-separation/22,0,1)*(p.boosting?1.35:1):0;
      this.world?.setTreeWash?.(p.x,p.y,p.z,washPower);
      this.renderSettings.washX=p.x;this.renderSettings.washY=p.y;this.renderSettings.washZ=p.z;this.renderSettings.washPower=washPower;
      const waterU=this.world?.group?.getObjectByName('Animated open water')?.material?.uniforms?.uWashPos;
      const acousticPulse=1+(this.acousticTelemetry?.bladeSlapPulse??0)*.28+(this.acousticTelemetry?.subBass??0)*.16;
      if(waterU){const overWater=surface<1.05&&separation<26;waterU.value.set(p.x,p.z,overWater?clamp(1-separation/26,0,1)*(p.boosting?1.3:1)*acousticPulse:0);}
      if(!plane&&separation<14&&!this.settings.reduceMotion&&simDt>0){
        this._downwashVfxTimer=(this._downwashVfxTimer||0)-simDt;
        if(this._downwashVfxTimer<=0){
          this._downwashVfxTimer=.09;
          const surfState=this.flightEffects?.userData?.getSurfaceState?.();
          const surfKind=surfState?.kind||'dust';
          this.vfx?.spawnDownwashPuff?.(p.x,surfState?.y??surface,p.z,surfKind);
          this.vfx?.spawnDownwash?.(p.x,surfState?.y??surface,p.z,surfKind,washPower,wf?.windX??0,wf?.windZ??0);
        }
      }
      this.shield.visible=p.shield>0||p.invulnerable>0||(p.evadeTimer??0)>0||(p.flareActive??0)>0;
      this.shield.position.copy(this.helicopter.position);this.shield.rotation.y=this.settings.reduceMotion?0:time*.35;
      if(this.shield.material.uniforms){
        this.shield.material.uniforms.uTime.value=this.settings.reduceMotion?0:time;
        this.shield.material.uniforms.uOpacity.value=p.shield>0?.55:(p.evadeTimer??0)>0?.65:(p.flareActive??0)>0?.48:.24;
        this.shield.material.uniforms.uColor.value.set((p.flareActive??0)>0?'#ffe29b':(p.evadeTimer??0)>0?'#7eefff':'#88e9ff');
      }else{
        this.shield.material.opacity=p.shield>0?.14:(p.evadeTimer??0)>0?.18:.075;this.shield.material.color.set((p.evadeTimer??0)>0?'#7eefff':'#88e9ff');
      }
      const showLight=getRenderQuality(this.qualityLevel).shadows&&!this.compatibility&&!plane;
      const wetLevel=clamp((this.mission?.mapKind==='rain'?.88:(this.mission?.mapKind==='harbor'||this.mission?.mapKind==='canal')?.48:0)+(wf?.kind==='squall'?frontIntensity*.65:0),0,1);
      const trackSite=showLight?(winchTarget||this.game.rescues.find(r=>r.status==='waiting'&&dist(p,r)<38)):null;
      const rawAimDelta=!plane&&Number.isFinite(p.aimAngle)?Math.atan2(Math.sin(p.aimAngle-p.angle),Math.cos(p.aimAngle-p.angle)):0;
      const aimSweep=clamp(rawAimDelta,-.85,.85);
      const beamHeading=p.angle+aimSweep;
      const leadDist=clamp(7.5+separation*.22,6,18);
      const aimX=p.x+Math.sin(beamHeading)*leadDist,aimZ=p.z-Math.cos(beamHeading)*leadDist;
      const tx=trackSite?lerp(aimX,trackSite.x,.74):aimX;
      const tz=trackSite?lerp(aimZ,trackSite.z,.74):aimZ;
      const beamYawTarget=trackSite?clamp(Math.atan2(Math.sin(Math.atan2(tx-p.x,-(tz-p.z))-p.angle),Math.cos(Math.atan2(tx-p.x,-(tz-p.z))-p.angle)),-.95,.95):aimSweep;
      this._searchlightYaw=(this._searchlightYaw??0)+(beamYawTarget-(this._searchlightYaw??0))*(1-Math.exp(-dt*14));
      if(this.searchlightCone){
        this.searchlightCone.visible=showLight;
        if(showLight){
          this.searchlightCone.rotation.order='YXZ';
          this.searchlightCone.rotation.y=-this._searchlightYaw;
          this.searchlightCone.rotation.x=-clamp(.18+Math.hypot(tx-p.x,tz-p.z)/Math.max(10,separation)*.16,.16,.46);
        }
        const coneU=this.searchlightCone.material?.uniforms;
        if(coneU){
          coneU.uTime.value=this.settings.reduceMotion?0:time;
          coneU.uBoost.value=p.boosting?1:0;
          if(coneU.uClearance)coneU.uClearance.value=clamp(separation,1.8,45);
          if(coneU.uWet)coneU.uWet.value=wetLevel;
        }
      }
      if(this.searchlightSpot){
        this.searchlightSpot.visible=showLight;
        if(showLight){
          const spotSurface=this.game.altitudeLimits(tx,tz,p.y,0).surface;
          this.searchlightSpot.position.set(tx,spotSurface+.18,tz);
          const spread=clamp(.85+separation*.04,.75,2.1);
          const tiltStretch=1+clamp(Math.hypot(tx-p.x,tz-p.z)/Math.max(4,separation)*.22,0,.48);
          this.searchlightSpot.rotation.set(-Math.PI/2,0,-(p.angle+this._searchlightYaw));
          this.searchlightSpot.scale.set(spread,spread*tiltStretch,1);
          const spotU=this.searchlightSpot.material.uniforms;
          spotU.uIntensity.value=trackSite?.status==='waiting'?.54:.42;
          if(spotU.uTime)spotU.uTime.value=this.settings.reduceMotion?0:time;
          if(spotU.uWet)spotU.uWet.value=spotSurface<1.05?Math.max(.65,wetLevel):wetLevel;
          if(spotU.uLocked)spotU.uLocked.value=trackSite?.status==='waiting'?1:0;
          if(this.helicopter.userData.light){
            const dx=tx-p.x,dz=tz-p.z,c=Math.cos(p.angle),s=Math.sin(p.angle);
            this.helicopter.userData.light.target.position.set(dx*c+dz*s,spotSurface-p.y,-dx*s+dz*c);
          }
        }
      }
      const activeLift = !plane && (winchTarget?.progress > 0 ? winchTarget : this.game.rescues.find(r => r.status === 'waiting' && r.progress > 0));
      this.winchArc.visible = !!activeLift;
      if (activeLift) {
        const rising = activeLift === winchTarget && Math.hypot(p.vx - activeLift.vx, p.vz - activeLift.vz) < 8;
        this.winchArc.material.color.set(rising ? '#d3fff0' : '#ffb278');
        this.winchArc.position.set(activeLift.x, activeLift.y + .45, activeLift.z);
        this.winchArc.geometry.setDrawRange(0, Math.ceil(activeLift.progress * 48) * 6);
      }
      if(this.winchCable){
        this.winch.visible=false;
        if(this.winchBasket)this.winchBasket.visible=false;
        if(this.winchSegments)for(const seg of this.winchSegments)seg.visible=false;
        const rescueTarget=winchTarget||this.game.target;
        const recentSnatch=(time-(this._recentSkyhookTime??-99))<1.4;
        this.winchCable.update(simDt,time,{
          aircraft:this.game.aircraft,
          player:p,
          target:rescueTarget,
          active:Boolean(!plane&&winchTarget&&winchTarget.progress>0),
          winching:Boolean(!plane&&winchTarget&&winchTarget.progress>0),
          progress:winchTarget?.progress??0,
          skyhookActive:Boolean(plane&&!this.menu),
          pickupTriggered:recentSnatch,
          windX:wf?.windX??0,
          windZ:wf?.windZ??0,
          reduceMotion:this.settings.reduceMotion
        });
      }else{
        this.winch.visible=!!winchTarget&&winchTarget.progress>0;
        if(this.winchBasket)this.winchBasket.visible=this.winch.visible;
        if(this.winchSegments)for(const seg of this.winchSegments)seg.visible=this.winch.visible&&!this.compatibility;
        if(this.winch.visible){
          const q=winchTarget.progress,startY=this.helicopter.position.y-.7;
          const sway=this.settings.reduceMotion?0:(1-q*0.82);
          const pendX=(p.cableAngleX??0)*3.8,pendZ=(p.cableAngleZ??0)*3.8;
          const swayX=clamp(pendX-p.vx*.025+Math.sin(time*2.6)*.14,-1.25,1.25)*sway;
          const swayZ=clamp(pendZ-p.vz*.025+Math.cos(time*2.2)*.14,-1.25,1.25)*sway;
          const endX=lerp(winchTarget.x,p.x,q)+swayX,endZ=lerp(winchTarget.z,p.z,q)+swayZ;
          const endY=Math.min(startY-.1,winchTarget.y+1.7+q*(this.helicopter.position.y-winchTarget.y-2.5));
          v.set(endX-p.x,endY-startY,endZ-p.z);
          this.winch.position.set((p.x+endX)/2,(startY+endY)/2,(p.z+endZ)/2);
          this.winch.scale.y=v.length();
          this.winch.quaternion.setFromUnitVectors(up,v.normalize());
          if(this.winchSegments?.length&&!this.compatibility){
            const tension=clamp(p.cableTension??0.5,0.2,1);
            const sagScale=(1-tension*0.55)*(1-q*0.75);
            const bowX=swayX*0.55-(p.windX||0)*0.08*sagScale;
            const bowZ=swayZ*0.55-(p.windZ||0)*0.08*sagScale;
            const sagY=Math.max(0.12,(startY-endY)*0.08*sagScale);
            const nSeg=this.winchSegments.length;
            let prevX=p.x,prevY=startY,prevZ=p.z;
            for(let i=0;i<nSeg;i++){
              const t=(i+1)/nSeg;
              const parabola=4*t*(1-t);
              const curX=lerp(p.x,endX,t)+bowX*parabola;
              const curY=lerp(startY,endY,t)-sagY*parabola;
              const curZ=lerp(p.z,endZ,t)+bowZ*parabola;
              const seg=this.winchSegments[i];
              v.set(curX-prevX,curY-prevY,curZ-prevZ);
              const segLen=Math.max(0.05,v.length());
              seg.position.set((prevX+curX)*0.5,(prevY+curY)*0.5,(prevZ+curZ)*0.5);
              seg.scale.y=segLen;
              seg.quaternion.setFromUnitVectors(up,v.normalize());
              prevX=curX;prevY=curY;prevZ=curZ;
            }
          }
          if(this.winchBasket){
            this.winchBasket.position.set(endX,endY,endZ);
            const velTiltX=clamp((p.cableVelZ??0)*0.18+swayZ*0.42,-.38,.38);
            const velTiltZ=clamp(-(p.cableVelX??0)*0.18-swayX*0.42,-.38,.38);
            this.winchBasket.rotation.set(velTiltX,time*1.2,velTiltZ);
            if(this.winchBasket.userData.lamp){
              const rising=Math.hypot(p.vx-winchTarget.vx,p.vz-winchTarget.vz)<8;
              const strobe=this.settings.reduceMotion?1:.45+.55*Math.pow(.5+.5*Math.sin(time*8),3);
              this.winchBasket.userData.lamp.scale.setScalar(.8+strobe*.4);
              this.winchBasket.userData.lampMat.color.set(rising?'#fff6c2':'#ffab66').multiplyScalar(.7+strobe*.6);
              this.winchBasket.userData.glowMat.color.set(rising?'#9fffe0':'#ffb278');
            }
            if(this.winchBasket.userData.latchLeft&&this.winchBasket.userData.latchRight){
              const latchAngle=q>.12?.42:-.22;
              this.winchBasket.userData.latchLeft.rotation.z=-latchAngle;
              this.winchBasket.userData.latchRight.rotation.z=latchAngle;
            }
          }
        }
      }
      if(this.hazardGlowLight){
        let glowStrength=0,gx=p.x,gz=p.z,glowHex='#ff8642';
        for(const h of this.game.mapHazards??[]){
          if(h.kind==='fire'&&h.phase==='active'){
            const hd=dist(p,h),range=(h.r||12)+28;
            if(hd<range){
              const s=1-hd/range;
              if(s>glowStrength){glowStrength=s;gx=h.x;gz=h.z;glowHex='#ff8642';}
            }
          }
        }
        if(this.mission?.mapKind==='volcano'){
          const vd=Math.hypot(p.x,p.z);
          if(vd<42){const s=(1-vd/42)*.88;if(s>glowStrength){glowStrength=s;gx=0;gz=0;glowHex='#ff6638';}}
        }
        const bossRef=this.game.boss;
        if(bossRef&&!bossRef.dead&&bossRef.phase===1){
          const bd=dist(p,bossRef);
          if(bd<52){const s=(1-bd/52)*.82;if(s>glowStrength){glowStrength=s;gx=bossRef.x;gz=bossRef.z;glowHex='#ff763a';}}
        }
        if(glowStrength>0.02&&this.qualityLevel==='high'){
          const flicker=this.settings.reduceMotion?1:.84+.16*Math.sin(time*13);
          this.hazardGlowLight.position.set(lerp(p.x,gx,.35),Math.max(2,p.y-4.5),lerp(p.z,gz,.35));
          this.hazardGlowLight.color.set(glowHex);
          this.hazardGlowLight.intensity=glowStrength*6.5*flicker;
        }else this.hazardGlowLight.intensity=0;
      }
      if(this.samLaser){
        const src=this.game.samLockSource;
        const lockedOn=Boolean(src&&!src.dead&&(this.game.samLock??0)>.25);
        this.samLaser.visible=lockedOn;
        if(lockedOn){
          v.set(p.x-src.x,p.y-(src.y+.6),p.z-src.z);
          const fullLen=Math.max(.1,v.length());
          const dirX=v.x/fullLen,dirY=v.y/fullLen,dirZ=v.z/fullLen;
          const clippedLen=this.world?.obstacles?.length?rayAabbDistance(src.x,src.y+.6,src.z,dirX,dirY,dirZ,fullLen,this.world.obstacles):fullLen;
          const len=Math.max(.1,clippedLen);
          this.samLaser.position.set(src.x+dirX*len*.5,src.y+.6+dirY*len*.5,src.z+dirZ*len*.5);
          this.samLaser.scale.set(1,len,1);
          this.samLaser.quaternion.setFromUnitVectors(up,v.divideScalar(fullLen));
          const blink=this.settings.reduceMotion?.65:.35+.65*(.5+.5*Math.sin(time*(10+this.game.samLock*24)));
          this.samLaser.material.opacity=clamp(.25+this.game.samLock*.6,0,.9)*blink;
          this.samLaser.material.color.set(this.game.samLock>.72?'#ff3535':'#ff9944');
        }
      }
      this.updateWingmate(time);
      this.updateRescueModels(p,time);
      this.baseBeacon.visible=true;
      const exfilPulse=this.game?.hotExtractionActive?(.12*Math.sin(time*8)):0;
      this.baseBeacon.scale.setScalar(this.settings.reduceMotion?1:1+Math.sin(time*1.8)*.025+exfilPulse);
      this.updateEntities(simDt,time);
      if(simDt>0&&this.vfx){
        this.vfx.updateFlares?.(simDt,time,this.game.rescues??[],this.game.finalRescueLocked,wf?.windX??0,wf?.windZ??0,this.qualityLevel);
        for(const s of this.game.shots){
          if((s.rocket||s.sam)&&!s.dead){
            this.vfx.spawnRocketTrail(s.x,s.y,s.z,this.qualityLevel,Boolean(s.sam));
            if(this._transientLights&&this._transientLights.length<16){
              this._transientLights.push({x:s.x,y:s.y,z:s.z,color:s.sam?'#ff4d3d':'#ff9c4a',intensity:s.sam?5.5:6.5,radius:22,life:.05,maxLife:.05});
            }
          }
        }
        this.flareSpawnTimer=(this.flareSpawnTimer??0)-simDt;
        if(this.flareSpawnTimer<=0){
          this.flareSpawnTimer=.36;
          for(const r of this.game.rescues)if(r.status==='waiting')this.vfx.spawnRescueFlare(r.x,r.y,r.z,this.game.isRescueLocked(r));
        }
        this.smokeTimer=(this.smokeTimer??0)-simDt;
        if(this.smokeTimer<=0){
          const criticalPlayer=p.hp<p.maxHp*.35;
          const boss=this.game.boss;
          const criticalBoss=boss&&!boss.dead&&boss.hp<boss.maxHp*.4;
          this.smokeTimer=(criticalPlayer||criticalBoss)?.068:.12;
          if(p.hp<p.maxHp*.45)this.vfx.spawnDamageSmoke(p.x,p.y-.3,p.z,criticalPlayer?1.58:1.1-p.hp/p.maxHp);
          if(boss&&!boss.dead){
            if(boss.hp<boss.maxHp*.45)this.vfx.spawnDamageSmoke(boss.x,boss.y+.6,boss.z,criticalBoss?1.65:1.35);
            for(const part of boss.hardpoints??[]){
              if(part.broken){
                const cos=Math.cos(boss.angle),sin=Math.sin(boss.angle);
                this.vfx.spawnHardpointDamage(boss.x+part.ox*cos-part.oz*sin,boss.y+part.oy,boss.z+part.ox*sin+part.oz*cos);
              }
            }
          }
        }
        if(!this.settings.reduceMotion&&this.vfx.spawnHeatShimmer){
          this.heatShimmerTimer=(this.heatShimmerTimer??0)-simDt;
          if(this.heatShimmerTimer<=0){
            this.heatShimmerTimer=.14;
            if(p.boosting){
              this.vfx.spawnHeatShimmer(p.x-Math.sin(p.angle)*2.4,p.y-.1,p.z+Math.cos(p.angle)*2.4,2.1,.34);
            }
            for(const h of this.game.mapHazards??[]){
              if(h.kind==='fire'&&h.phase==='active'&&dist(p,h)<95){
                this.vfx.spawnHeatShimmer(h.x,(h.y??2)+1.4,h.z,3.6,.58);
              }
            }
            if(this.mission?.mapKind==='volcano'&&Math.hypot(p.x,p.z)<110){
              this.vfx.spawnHeatShimmer((Math.random()-.5)*14,4.2,(Math.random()-.5)*14,4.8,.72);
            }
          }
        }
      }
      if(this.enemySearchlights){
        const lights=this.game.searchlights??[];
        for(let i=0;i<this.enemySearchlights.length;i++){
          const sl=this.enemySearchlights[i],data=lights[i];
          sl.visible=Boolean(data);
          if(!data)continue;
          const groundY=Math.max(0,this.game.altitudeLimits(data.x,data.z,18,0).surface);
          sl.position.set(data.x,groundY,data.z);
          sl.userData.pivot.rotation.y=-data.angle;
          if(sl.userData.cone&&sl.userData.spot){
            const clip=this.world?.obstacles?.length?computeSearchlightClip(
              {x:data.x,y:groundY+2.6,z:data.z},
              {x:data.x+Math.sin(data.angle)*24,y:groundY+.22,z:data.z-Math.cos(data.angle)*24},
              this.world.obstacles
            ):24;
            const scaleRatio=clamp(clip/24,.08,1);
            sl.userData.cone.scale.z=scaleRatio;
            sl.userData.spot.position.z=-20*scaleRatio;
          }
          const tint=data.alert?'#ff4c4c':'#ffe5a8';
          sl.userData.bulbMat.color.set(tint);
          sl.userData.coneMat.uniforms.uColor.value.set(tint);
          sl.userData.spotMat.uniforms.uColor.value.set(tint);
          sl.userData.coneMat.uniforms.uOpacity.value=data.alert?.24:.14;
          sl.userData.spotMat.uniforms.uOpacity.value=data.alert?.32:.18;
        }
      }
    }
    const overdriveFov=(this.game?.combo??0)>=6?1.8:0;
    const targetFov=(!this.menu&&p&&!this.settings.reduceMotion)?(close?46.5:43.5)+(p.boosting?5.5:0)+overdriveFov+(visualHitstop?-2.2:0)+Math.max(0,clamp(Math.hypot(p.vx,p.vz)/Math.max(1,this.game.speed),0,1.6)-.9)*3:44;
    if(Math.abs(this.camera.fov-targetFov)>.04){this.camera.fov+=(targetFov-this.camera.fov)*(1-Math.exp(-dt*5));this.camera.updateProjectionMatrix();}
    this.updateCabinPips(time);
    this.updateCrashSpirals(simDt,time);
    if(this.bloomPass&&this.qualityLevel==='high'){
      const boss=this.game?.boss;
      const coreOpen=Boolean(boss?.encounter?.coreOpen||boss?.bossTelegraph?.phase==='open');
      applyBiomeBloom(this.bloomPass,this.mission?.mapKind,{
        overdrive:(this.game?.combo??0)>=6,
        coreOpen,
        boosting:Boolean(p?.boosting),
        reduceMotion:Boolean(this.settings.reduceMotion),
        blackoutLevel:this.gridBlackout??0,
      });
    }
    if(this.helicopter.userData.rotor)this.helicopter.userData.rotor.rotation.y=time*(p?.boosting?72:54);
    if(this.helicopter.userData.tailRotor)this.helicopter.userData.tailRotor.rotation.x=time*70;
    if(this.helicopter.userData.propeller)this.helicopter.userData.propeller.rotation.z=time*(p?.boosting?100:72);
    const rDiscU=this.helicopter.userData.rotorDisc?.material?.uniforms;
    if(rDiscU){rDiscU.uTime.value=time;rDiscU.uBoost.value=p?.boosting?1:0;}
    const pDiscU=this.helicopter.userData.propellerDisc?.material?.uniforms;
    if(pDiscU){pDiscU.uTime.value=time;pDiscU.uBoost.value=p?.boosting?1:0;}
    if(this.rotorBlurDisc){
      const mount=this.helicopter.userData.status==='ready'?this.helicopter.userData.blurMount:null;
      if(mount&&!this.settings.reduceMotion){
        const parent=this.helicopter.userData.visual||this.helicopter;
        if(this.rotorBlurDisc.parent!==parent)parent.add(this.rotorBlurDisc);
        this.rotorBlurDisc.visible=true;
        this.rotorBlurDisc.position.set(mount.pos[0],mount.pos[1],mount.pos[2]);
        this.rotorBlurDisc.rotation.set(mount.isProp?0:-Math.PI/2,0,0);
        this.rotorBlurDisc.scale.setScalar(mount.rad);
        this.rotorBlurDisc.material.uniforms.uTime.value=time;
        this.rotorBlurDisc.material.uniforms.uBoost.value=p?.boosting?1:0;
        this.rotorBlurDisc.material.uniforms.uProp.value=mount.isProp?1:0;
      }else this.rotorBlurDisc.visible=false;
    }
    this.shake=this.settings.reduceMotion?0:Math.max(0,this.shake-cameraDt*1.6);this.camRecoil=this.settings.reduceMotion?0:Math.max(0,this.camRecoil-cameraDt*3.4);
    if(this.gradePass?.uniforms?.uPulse){
      const hitPulse=p?.hitFlash>0?p.hitFlash*.7:0;
      const evadePulse=(p?.evadeTimer??0)>0?p.evadeTimer*.6:0;
      const bviOptical=(this.acousticTelemetry?.bladeSlapPulse??0)*(this.acousticTelemetry?.bviIntensity??0)*.14;
      this.gradePass.uniforms.uPulse.value=this.settings.reduceMotion?0:Math.max(hitPulse,evadePulse,this.camRecoil*.28,bviOptical);
      if(this.gradePass.uniforms.uTime)this.gradePass.uniforms.uTime.value=this.settings.reduceMotion?0:time;
      const mapKind=this.mission?.mapKind;
      const lowWaterSpray=p&&this.game&&this.game.altitudeLimits(p.x,p.z,p.y,0).surface<1.05&&p.y<13?clamp((13-p.y)/8,0,1):0;
      const frontWet=wf?.kind==='squall'?frontIntensity*.68:0;
      const frontHeat=wf?.kind==='ember'?frontIntensity*.45:0;
      const baseFrost=(mapKind==='snow'||mapKind==='glacier')?(mapKind==='glacier'?.56:.42):0;
      const frontFrost=wf?.kind==='whiteout'?frontIntensity*.55:0;
      if(this.gradePass.uniforms.uWet)this.gradePass.uniforms.uWet.value=this.settings.reduceMotion?0:clamp(Math.max(mapKind==='rain'?.85:mapKind==='harbor'?.25:0,lowWaterSpray*.75)+frontWet,0,1.2);
      if(this.gradePass.uniforms.uHeat)this.gradePass.uniforms.uHeat.value=this.settings.reduceMotion?0:clamp((mapKind==='volcano'?.85:mapKind==='wildfire'?.65:0)+frontHeat,0,1.2);
      const squallFrost=!this.menu&&this.game?.whiteoutState?.phase==='squall'?.52:0;
      if(this.gradePass.uniforms.uFrost)this.gradePass.uniforms.uFrost.value=this.settings.reduceMotion?0:clamp(baseFrost+frontFrost+squallFrost+(!this.menu?(p?.icing??0)*.95:0),0,1.15);
      if(this.gradePass.uniforms.uTexel)this.gradePass.uniforms.uTexel.value.set(1/Math.max(1,this.width),1/Math.max(1,this.height));
      if(this.gradePass.uniforms.uAoStrength)this.gradePass.uniforms.uAoStrength.value=this.qualityLevel==='high'?.24:.12;
      if(this.gradePass.uniforms.uGodRay&&this.gradePass.uniforms.uSunScreen&&this.gradePass.uniforms.uSunTint){
        const baseRay=mapKind==='canyon'||mapKind==='citadel'?.72:mapKind==='harbor'||mapKind==='wildfire'||mapKind==='glacier'?.56:mapKind==='islands'||mapKind==='snow'?.42:.28;
        const rayMod=wf?.kind==='squall'||wf?.kind==='whiteout'?1-frontIntensity*.55:wf?.kind==='dust'?1+frontIntensity*.25:1;
        this.gradePass.uniforms.uGodRay.value=this.settings.reduceMotion?0:baseRay*rayMod;
        this.gradePass.uniforms.uSunTint.value.copy(this.sun.color);
      }
      if(this.gradePass.uniforms.uBiomeTint){
        const biomeGrades={harbor:'#d8e8f8',canal:'#cfe0f6',islands:'#d2e2f6',canyon:'#ffe2c8',snow:'#e2f0fa',citadel:'#ffe8d4',rain:'#cde0e4',wildfire:'#ffd4be',glacier:'#dcf4ff',volcano:'#f6cfc4'};
        this.gradePass.uniforms.uBiomeTint.value.set(biomeGrades[mapKind]||'#ffffff');
      }
      if(this.gradePass.uniforms.uBoostStreak){
        this.gradePass.uniforms.uBoostStreak.value=!this.settings.reduceMotion&&p?.boosting?1:0;
      }
      if(this.gradePass.uniforms.uVelocityBlur){
        if(!this.settings.reduceMotion&&p?.boosting){
          const spd=Math.hypot(p.vx||0,p.vz||0);
          const bx=spd>.5?clamp(p.vx/spd,-.4,.4)*.008:0;
          const by=spd>.5?clamp(-p.vz/spd,-.4,.4)*.008:.006;
          this.gradePass.uniforms.uVelocityBlur.value.set(bx,by);
        }else{
          this.gradePass.uniforms.uVelocityBlur.value.set(0,0);
        }
      }
      if(this.gradePass.uniforms.uVisor){
        this.gradePass.uniforms.uVisor.value=!this.menu&&this.visor?1:0;
      }
      if(this.gradePass.uniforms.uEmpPulse){
        this.gradePass.uniforms.uEmpPulse.value=this.settings.reduceMotion?0:clamp(this._empPulseTimer*1.5,0,1);
      }
    }
    if(cameraDt>0){
      this.camera.lookAt(this.look);
      if(close&&p&&!this.settings.reduceMotion)this.camera.rotateZ(-clamp((p.bank||0)*.14,-.09,.09));
    }
    const windBuffet=(!this.menu&&p&&!this.settings.reduceMotion)?clamp(Math.hypot(p.windX||0,p.windZ||0)/14,0,.45)*.18:0;
    if(!this.menu&&p&&!this.settings.reduceMotion&&cameraDt>0){
      // Continuous 4-per-rev rotor harmonic micro-vibration + high-G bank/boost aerodynamic buffet + BVI acoustic coupling
      const rotorFreq=this.game?.aircraft==='airplane'?38:26;
      const gLoad=clamp(Math.abs(p.bank||0)*1.4+(p.boosting?.45:0),0,1.2);
      const bviBoost=1+(this.acousticTelemetry?.bviIntensity??0)*.75+(this.acousticTelemetry?.subBass??0)*.35;
      const harmonicAmp=(close?.018:.009)*(1+gLoad*.85)*bviBoost;
      this.camera.position.y+=Math.sin(time*rotorFreq)*harmonicAmp;
      this.camera.position.x+=Math.cos(time*rotorFreq*.5)*harmonicAmp*.65;
    }
    if((this.shake||this.camRecoil||windBuffet)&&cameraDt>0){const amp=this.shake+this.camRecoil*.45+windBuffet;this.camera.position.x+=(Math.random()-.5)*amp;this.camera.position.y+=(Math.random()-.5)*amp;}
    this.camera.updateMatrixWorld();
    if(this.gradePass?.uniforms?.uSunScreen){
      sunProj.copy(this._sunOffset).normalize();
      this.camera.getWorldDirection(camFwd);
      const facing=sunProj.dot(camFwd);
      if(facing>0.02){
        sunProj.multiplyScalar(360).add(this.camera.position).project(this.camera);
        const sx=sunProj.x*.5+.5,sy=sunProj.y*.5+.5;
        const edgeFade=clamp(1-Math.max(Math.abs(sx-.5)-.55,Math.abs(sy-.5)-.55)*1.8,0,1);
        this.gradePass.uniforms.uSunScreen.value.set(sx,sy,clamp((facing-.02)*2.6,0,1)*edgeFade);
      }else{
        this.gradePass.uniforms.uSunScreen.value.set(.5,.78,0);
      }
    }
    if(!this.menu&&p){this.sizeDeckCrew();this.projectiles.update(this.game.shots, this.camera, this.height);this.updateLabels();this.updateCallouts(simDt);this.drawRadar();}
    if(this.vfx?.setLighting){
      const surfY=(!this.menu&&p&&this.game)?this.game.altitudeLimits(p.x,p.z,p.y,0).surface:1.0;
      const isHotBiome=this.mission?.mapKind==='volcano'||this.mission?.mapKind==='wildfire';
      const underGlowColor=this.mission?.mapKind==='volcano'?'#ff5a28':'#ff8538';
      const underGlowIntensity=isHotBiome?0.72:0.18;
      this.vfx.setLighting({sunDir:this._sunOffset,sunColor:this.sun.color,skyColor:this.hemisphere?.color,groundColor:this.hemisphere?.groundColor,groundY:surfY,underGlowColor,underGlowIntensity});
    }
    this.updateParticles(simDt);this.vfx?.update(simDt,this.camera);
    if(this.multiLightRig){
      this.multiLightRig.beginFrame();
      const maxDyn=getRenderQuality(this.qualityTier??this.qualityLevel).multiLights??0;
      if(maxDyn>0&&!this.compatibility){
        let remaining=maxDyn;
        if(this._transientLights?.length){
          let write=0;
          for(let i=0;i<this._transientLights.length;i++){
            const tl=this._transientLights[i];
            tl.life-=dt;
            if(tl.life<=0)continue;
            this._transientLights[write++]=tl;
            if(remaining>0){
              const fade=clamp(tl.life/Math.max(.05,tl.maxLife),0,1);
              this.multiLightRig.addLight(tl.x,tl.y,tl.z,tl.color,tl.intensity*fade,tl.radius,100+tl.intensity*fade);
              remaining--;
            }
          }
          this._transientLights.length=write;
        }
        if(!this.menu&&this.game){
          if(this.searchlightSpot?.visible&&remaining>0){
            this.multiLightRig.addLight(this.searchlightSpot.position.x,this.searchlightSpot.position.y+1.4,this.searchlightSpot.position.z,'#b8eeff',3.8,24,75);
            remaining--;
          }
          if(this.mission?.mapKind==='volcano'&&remaining>0){
            const flick=this.settings.reduceMotion?1:.85+.15*Math.sin(time*11);
            this.multiLightRig.addLight(0,6.5,0,'#ff5822',9.5*flick,52,70);
            remaining--;
          }
          for(const h of this.game.mapHazards??[]){
            if(remaining<=0)break;
            if(h.kind==='fire'&&h.phase==='active'){
              const flick=this.settings.reduceMotion?1:.8+.2*Math.sin(time*9.5+h.x);
              this.multiLightRig.addLight(h.x,(h.y??2)+4.5,h.z,'#ff7636',7.8*flick,(h.r||12)*2.4,65);
              remaining--;
            }
          }
          const bossRef=this.game.boss;
          if(bossRef&&!bossRef.dead&&remaining>0){
            this.multiLightRig.addLight(bossRef.x,(bossRef.y??18)+1.5,bossRef.z,'#ff7a48',6.2,34,60);
            remaining--;
          }
          for(const r of this.game.rescues??[]){
            if(remaining<=0)break;
            if(r.status==='waiting'){
              const locked=this.game.isRescueLocked?.(r);
              this.multiLightRig.addLight(r.x,(r.y??2)+3.2,r.z,locked?'#ffb86c':'#74ffd0',4.6,22,45);
              remaining--;
            }
          }
          for(const d of this.game.destructibles??[]){
            if(remaining<=0)break;
            if(d.dead)continue;
            const dc=d.kind==='cryo'?'#96f7ff':d.kind==='capacitor'?'#75f0ff':d.kind==='radar'?'#ff72dc':'#ff9d54';
            this.multiLightRig.addLight(d.x,(d.y??2)+3,d.z,dc,3.8,20,35);
            remaining--;
          }
          const base=this.mission?.base;
          if(base&&remaining>0){
            const pal=BIOME_LIGHT_PALETTES[this.mission.mapKind]||BIOME_LIGHT_PALETTES.harbor;
            this.multiLightRig.addLight(base.x,(base.y??2)+5,base.z,pal[0],5.2,28,30);
            remaining--;
          }
        }
      }
      this.multiLightRig.commit();
    }
    if(this.biomeLights?.length){
      const activeHigh=!this.compatibility&&this.qualityLevel==='high';
      if(activeHigh&&!this.menu&&p&&this._biomeSlots){
        const slots=this._biomeSlots;
        for(let i=0;i<slots.length;i++){slots[i].dist=Infinity;slots[i].intensity=0;}
        const offer=(ox,oy,oz,col,intensity,flicker=false)=>{
          const d=Math.hypot(ox-p.x,oz-p.z);
          if(d>95)return;
          let worst=0;
          for(let i=1;i<slots.length;i++)if(slots[i].dist>slots[worst].dist)worst=i;
          if(d<slots[worst].dist){
            const s=slots[worst];s.x=ox;s.y=oy;s.z=oz;s.dist=d;s.color=col;s.intensity=intensity;s.flicker=flicker;
          }
        };
        for(const h of this.game?.mapHazards??[]){
          if(h.kind==='fire'&&h.phase==='active')offer(h.x,(h.y??2)+6,h.z,'#ff7a38',8.2,true);
        }
        if(this.mission?.mapKind==='volcano')offer(0,8,0,'#ff5a28',9.2,true);
        const bossRef=this.game?.boss;
        if(bossRef&&!bossRef.dead)offer(bossRef.x,(bossRef.y??18)+2,bossRef.z,'#ff784c',7.4,false);
        for(const r of this.game?.rescues??[]){
          if(r.status==='waiting')offer(r.x,(r.y??2)+5.5,r.z,this.game.isRescueLocked?.(r)?'#ffb86c':'#72ffc2',5.4,false);
        }
        for(const d of this.game?.destructibles??[]){
          if(d.dead)continue;
          const dc=d.kind==='cryo'?'#96f7ff':d.kind==='capacitor'?'#75f0ff':d.kind==='radar'?'#ff72dc':'#ff9d54';
          offer(d.x,(d.y??2)+5,d.z,dc,4.8,false);
        }
        const base=this.mission?.base;
        if(base)offer(base.x,(base.y??2)+6,base.z,(BIOME_LIGHT_PALETTES[this.mission.mapKind]||BIOME_LIGHT_PALETTES.harbor)[0],6.2,false);
        for(let i=0;i<this.biomeLights.length;i++){
          const target=slots[i],slot=this.biomeLights[i];
          if(target.intensity>0){
            slot.light.position.set(target.x,target.y,target.z);
            slot.light.color.set(target.color);
            slot.baseIntensity=target.intensity;
            slot.flicker=target.flicker;
          }
          const mod=this.settings.reduceMotion?1:(slot.flicker?(.78+.22*Math.sin(time*9.5+slot.phase)*Math.cos(time*5.1+slot.phase)):(.86+.14*Math.sin(time*1.8+slot.phase)));
          slot.light.intensity=(target.intensity>0?slot.baseIntensity:slot.baseIntensity*.35)*mod;
        }
      }else{
        for(const slot of this.biomeLights){
          if(activeHigh){
            const mod=this.settings.reduceMotion?1:(slot.flicker?(.78+.22*Math.sin(time*9.5+slot.phase)*Math.cos(time*5.1+slot.phase)):(.86+.14*Math.sin(time*1.8+slot.phase)));
            slot.light.intensity=slot.baseIntensity*mod;
          }else slot.light.intensity=0;
        }
      }
    }
    this.renderSettings.reduceMotion=!!this.settings.reduceMotion;this.renderSettings.frontIntensity=frontIntensity;this.renderSettings.windX=wf?.windX??0;this.renderSettings.windZ=wf?.windZ??0;this.flightEffects.userData.update(this.game,this.helicopter,time,simDt,this.renderSettings);this.atmosphere?.userData.update(time,this.menu?this.weatherCenter:p,this.renderSettings);
    const resolvedTier=this.qualityTier??this.qualityLevel;
    const csmEnabled=Boolean(this.renderer?.shadowMap?.enabled&&!this.compatibility&&resolvedTier!=='low'&&(!this.isSoftwareGl||reviewsHighEffects(this)));
    this.csmRig?.sync(this.sun,this._sunOffset,csmEnabled,getRenderQuality(resolvedTier).shadowMapSize);
    this.render(dt,time);
  }
  ensureUpgradeRig(){
    if(this.upgradeRig)return this.upgradeRig;
    this.upgradeRig=createUpgradeRig();
    const host=this.helicopter?.userData?.visual||this.helicopter||this.scene;
    host?.add?.(this.upgradeRig);
    return this.upgradeRig;
  }
  get cabinPips(){
    return this.upgradeRig?.userData?.cabinPips??[];
  }
  syncWater(time){
    const t=Number.isFinite(time)?time:(Number.isFinite(this.time)?this.time:0);
    this.world?.updateWater?.(t);
    const waterMesh=this.world?.group?.getObjectByName?.('Animated open water');
    if(waterMesh?.material){
      updateWater(waterMesh.material,t,{
        quality:(this.qualityLevel==='low'||this.compatibility)?'low':'high',
        reduceMotion:Boolean(this.settings?.reduceMotion)
      });
    }
  }
  syncBlackout(dt=0){
    const g=this.game;
    const explicit=g?.blackoutLevel??g?.gridBlackout;
    const derived=!this.menu&&g?clamp((g.mutator==='blackout_grid'?.55:0)+(g.blackoutRadarDim?.85:0),0,1):0;
    const target=!this.menu&&g?clamp(explicit??derived,0,1):0;
    const prev=this._smoothBlackout??target;
    const next=dt>0?prev+(target-prev)*(1-Math.exp(-dt*5)):target;
    this._smoothBlackout=next;
    setGridBlackout(this,next);
    return next;
  }
  updateCabinPips(time=0){
    const rig=this.upgradeRig?.userData;
    if(!rig?.cabinPipsGroup||!rig.cabinPips)return;
    const cap=Math.min(rig.cabinPips.length,Math.max(0,Math.floor(this.game?.cabinCapacity??0)));
    const cargo=Math.min(cap,Math.max(0,Math.floor(this.game?.cargo??0)));
    if(this.menu||!this.game||cap<=0){
      rig.cabinPipsGroup.visible=false;
      for(const pip of rig.cabinPips)pip.visible=false;
      return;
    }
    rig.cabinPipsGroup.visible=true;
    const plane=(this.game.aircraft??this.selectedAircraft)==='airplane';
    const reduce=Boolean(this.settings?.reduceMotion);
    for(let i=0;i<rig.cabinPips.length;i++){
      const pip=rig.cabinPips[i];
      const show=i<cap;
      pip.visible=show;
      if(!show)continue;
      const side=i%2===0?-1:1;
      const row=Math.floor(i/2);
      pip.position.set(side*(plane?.56:.72),plane?-.36:-.18,-.36+row*.42);
      const occupied=i<cargo;
      if(occupied){
        pip.material.color.set('#8effc8');
        pip.material.opacity=reduce?.95:.85+.15*Math.sin(time*4.5+i);
        pip.scale.setScalar(1.18);
      }else{
        pip.material.color.set('#374f60');
        pip.material.opacity=.34;
        pip.scale.setScalar(.68);
      }
    }
  }
  ensureCrashWreckAssets(){
    if(this._crashWreckAssets)return this._crashWreckAssets;
    const hullGeo=new THREE.BoxGeometry(1.15,.55,1.85);
    const wingGeo=new THREE.BoxGeometry(2.5,.12,.58);
    const tailGeo=new THREE.BoxGeometry(.22,.62,.48);
    const coreGeo=new THREE.SphereGeometry(.38,6,5);
    const hullMat=new THREE.MeshStandardMaterial({color:'#1d242c',roughness:.76,metalness:.38,emissive:'#461b0b',emissiveIntensity:.55});
    const emberMat=new THREE.MeshBasicMaterial({color:'#ff8e42',toneMapped:false});
    this._crashWreckAssets={hullGeo,wingGeo,tailGeo,coreGeo,hullMat,emberMat};
    if(!this.crashWreckGroup){
      this.crashWreckGroup=new THREE.Group();
      this.crashWreckGroup.name='Enemy crash spirals';
      this.dynamic?.add(this.crashWreckGroup);
    }
    this.crashWreckMeshes=this.crashWreckMeshes||[];
    return this._crashWreckAssets;
  }
  disposeCrashWrecks(){
    if(this.crashWreckGroup){
      this.crashWreckGroup.clear();
      this.crashWreckGroup.removeFromParent();
      this.crashWreckGroup=null;
    }
    this.crashWreckMeshes=[];
    const assets=this._crashWreckAssets;
    if(assets){
      this._crashWreckAssets=null;
      assets.hullGeo?.dispose();
      assets.wingGeo?.dispose();
      assets.tailGeo?.dispose();
      assets.coreGeo?.dispose();
      assets.hullMat?.dispose();
      assets.emberMat?.dispose();
    }
  }
  updateCrashSpirals(simDt=0,time=0){
    const slots=this.game?.crashPool?.slots;
    if(!slots||this.menu){
      for(const w of this.crashWreckMeshes??[])w.visible=false;
      return;
    }
    const maxSlots=Math.min(16,slots.length);
    let anyActive=false;
    for(let i=0;i<maxSlots;i++)if(slots[i]?.active){anyActive=true;break;}
    if(!anyActive){
      for(const w of this.crashWreckMeshes??[])w.visible=false;
      return;
    }
    const assets=this.ensureCrashWreckAssets();
    for(let i=0;i<maxSlots;i++){
      const slot=slots[i];
      let mesh=this.crashWreckMeshes[i];
      if(!slot?.active){
        if(mesh)mesh.visible=false;
        continue;
      }
      if(!mesh){
        mesh=new THREE.Group();
        const hull=new THREE.Mesh(assets.hullGeo,assets.hullMat);
        const wings=new THREE.Mesh(assets.wingGeo,assets.hullMat);
        const tail=new THREE.Mesh(assets.tailGeo,assets.hullMat);
        tail.position.set(0,.34,.75);
        const core=new THREE.Mesh(assets.coreGeo,assets.emberMat);
        core.position.set(0,.12,0);
        mesh.add(hull,wings,tail,core);
        mesh.userData.ember=core;
        mesh.rotation.order='YXZ';
        this.crashWreckMeshes[i]=mesh;
        this.crashWreckGroup.add(mesh);
      }
      const heavy=slot.enemyType==='gunboat'||slot.enemyType==='turret'||slot.enemyType==='heavy';
      mesh.scale.setScalar(heavy?1.28:(slot.enemyType==='interceptor'?1.12:.88));
      mesh.visible=true;
      mesh.position.set(slot.x,slot.y,slot.z);
      mesh.rotation.set(slot.pitch||0,-(slot.yaw||0),slot.roll||0);
      if(mesh.userData.ember){
        const flicker=this.settings?.reduceMotion?1:.78+.22*Math.sin(time*26+i*1.7);
        mesh.userData.ember.scale.setScalar(flicker);
      }
      if(slot.emitSmokeNow&&simDt>0){
        this.vfx?.spawnDamageSmoke?.(slot.x,slot.y,slot.z,1.15);
      }
    }
    for(let i=maxSlots;i<(this.crashWreckMeshes?.length??0);i++){
      if(this.crashWreckMeshes[i])this.crashWreckMeshes[i].visible=false;
    }
  }
  render(dt=0,time=this.time){
    if(this.disposed)return;
    const t=Number.isFinite(time)?time:(Number.isFinite(this.time)?this.time:0);
    this.syncWater(t);
    this.syncBlackout(dt);
    drawFlightFrame(this);
  }
  updateWingmate(time) {
    const relay = this.game?.relay;
    if (!relay?.pose) {
      disposeModel(this.wingmate);
      this.wingmate = null;
      return;
    }
    if (!this.wingmate) {
      this.wingmate = createWingmateVisual(this.assets, relay);
      this.dynamic.add(this.wingmate);
    }
    this.wingmate.userData.update(relay, time, this.settings.reduceMotion);
  }
  updateSignalMarker(){
    const game=this.game, contract=game?.contract;
    const gate=contract?.type==='rescue-approach'&&contract.status==='active'&&!game.finalRescueLocked?contract.gates[contract.progress]:null;
    const active=!this.menu&&(!!gate||contract?.type==='signal-sweep'&&contract.status==='active'&&!contract.progress);
    if(active&&!this.signalMarker){
      // Three stepped rings suggest a radio signal while leaving the center clear.
      const positions=[];
      for(const [radius,offset,width] of [[contract.radius,0,.52],[contract.radius-1.2,-1,.20],[contract.radius+1.2,1,.22]]){
        for(let i=0;i<60;i++){
          if(i%15>=11)continue;
          const a=i*Math.PI/30,b=(i+1)*Math.PI/30;
          const point=(angle,r)=>[Math.cos(angle)*r,offset,Math.sin(angle)*r];
          positions.push(...point(a,radius-width),...point(b,radius-width),...point(a,radius),
            ...point(a,radius),...point(b,radius-width),...point(b,radius));
        }
      }
      const geometry=new THREE.BufferGeometry();
      geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
      this.signalMarker=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({color:'#ffb650',side:THREE.DoubleSide,toneMapped:false}));
      this.signalMarker.name='signal-sweep-flight-marker';
      this.dynamic.add(this.signalMarker);
    }
    if(!this.signalMarker)return;
    this.signalMarker.visible=active;
    if(active){
      const site=gate||game.rescues[contract.siteIndex];
      this.signalMarker.position.set(site.x,gate?.y??contract.height,site.z);
    }
  }
  frameMovingPickup(p,fx,fz){
    const deck=this.game?.rescues?.[this.deckCrewIndex];
    if(!deck||deck.status!=='waiting' || this.game.isRescueLocked(deck))return;
    const dx=deck.x-p.x,dz=deck.z-p.z,range=Math.hypot(dx,dz);
    if(range>=52)return;
    if(this.game.contract.status==='active' && this.game.target!==deck && this.game.hoverTarget!==deck)return;
    // Ease the look point down the lane so the real deck stays above the touch
    // controls. Preserve the pilot's heading; never turn to follow a car behind.
    const ahead=clamp((dx*fx+dz*fz+12)/9,0,1);
    const weight=clamp((52-range)/27,0,1)*ahead;
    this.lookTarget.x+=weight*clamp(deck.x+fx*2+deck.vx*.36-this.lookTarget.x,-18,18);
    this.lookTarget.z+=weight*clamp(deck.z+fz*2+deck.vz*.36-this.lookTarget.z,-18,18);
    this.lookTarget.y+=weight*clamp(deck.y+1.2-this.lookTarget.y,-20,6);
  }
  sizeDeckCrew(){
    const person=this.deckCrew;
    if(!person?.visible)return;
    // GFX-010: Enforce true 1:1 metric human proportions (~1.80m); pickup readability
    // is carried by rescue strobes and smoke flares instead of 4.9m giant scaling.
    const {x,y,z}=person.position, foot=this.project(x,y,z), head=this.project(x,y+1.9,z);
    const height=Math.hypot(head.x-foot.x,head.y-foot.y);
    person.scale.setScalar(clamp(16/Math.max(height,.1),1.0,1.05));
  }
  updateRescueModels(player,time){
    this.updateSignalMarker();
    const cabin=this.game?.cableRescue;
    if(cabin){
      if(!this.cableway){this.cableway=createFrostlineCable();this.dynamic.add(this.cableway);}
      this.cableway.userData.cabin.position.set(cabin.x,cabin.y,cabin.z);
    }else if(this.cableway){
      disposeModel(this.cableway);this.cableway=null;
    }
    const plane=this.game?.aircraft==='airplane',reduced=this.settings.reduceMotion;
    const boatU=this.world?.group?.getObjectByName('Animated open water')?.material?.uniforms?.uBoatPos;
    let boatActive=false;
    this.rescueModels.forEach((m,i)=>{
      const r=this.game?.rescues[i]??m.site,waiting=!this.game||r.status==='waiting',locked=!!this.game?.isRescueLocked?.(r);
      if(m.locked!==locked){m.locked=locked;for(const entry of m.markerMaterials){if(locked)entry.material.color.set(this.mission.weather?.kind==='snow'?'#b36c24':'#ffc477');else entry.material.color.copy(entry.color);}}
      m.beacon.userData.diamond.visible=!locked;m.skyhook.userData.mark.visible=!locked;
      const ringY=this.game?.pickupAltitude(r)??18;
      m.lock.visible=!this.menu&&waiting&&locked;m.lock.position.set(r.x,plane?ringY:r.y+5.2,r.z);m.lock.quaternion.copy(this.camera.quaternion);m.lock.scale.setScalar(plane?1.05:0.84);
      if(m.lock.visible&&!reduced&&m.lock.userData.spinner){m.lock.userData.spinner.rotation.z=time*1.35;m.lock.userData.core.rotation.y=time*2.2;}
      const fixedTrack=m.site.platform?.type==='train'||(m.site.platform?.type==='convoy'&&!m.site.platform.loop),heading=fixedTrack?trackHeading(m.site):(r.angle??trackHeading(m.site));
      if(m.vehicle){m.vehicle.visible=true;m.vehicle.position.set(r.x,r.y,r.z);m.vehicle.rotation.y=-heading;m.vehicle.userData.update(r,time,reduced);if(m.site.platform?.type==='boat'&&boatU){boatU.value.set(r.x,r.z,heading,1);boatActive=true;}}
      m.beacon.position.set(r.x,r.y+.2,r.z);m.beacon.visible=!this.menu&&waiting;m.beacon.scale.setScalar(reduced?1:1+Math.sin(time*2+i)*.025);
      const rawRem=Number(r.remainingEvacuees??r.evacuees??1);
      const crewTotal=waiting?Math.max(0,Math.min(8,Math.floor(rawRem))):0;
      const q=player&&!plane&&waiting?(r.progress??0):0;
      m.person.position.set(player?lerp(r.x,player.x,q):r.x,r.y+.3+q*(this.helicopter.position.y-r.y-2.5),player?lerp(r.z,player.z,q):r.z);m.person.visible=waiting&&crewTotal>0;
      poseSurvivor(m.person,player,r,locked,reduced,time,i);
      const neededExtra=!this.menu&&waiting?Math.max(0,crewTotal-1):0;
      if(!m.extraCrew)m.extraCrew=[];
      const workingDeck=hasWorkingDeck(m.site?.platform?.type,this.mission?.mapKind);
      while(m.extraCrew.length<neededExtra){
        const k=m.extraCrew.length;
        const crew=createSurvivor(workingDeck,{compatibility:Boolean(this.compatibility),variant:(this.mission?.index??0)+i+k+1});
        crew.traverse?.(o=>{if(o.isMesh&&o.material?.isMeshStandardMaterial&&!(o.material.emissive?.getHex?.()>0))attachHeroFresnelRim(o.material,{role:'evacuee',warmMix:.55,rimScale:1.18});});
        this.dynamic?.add(crew);
        m.extraCrew.push(crew);
      }
      for(let k=0;k<m.extraCrew.length;k++){
        const crew=m.extraCrew[k];
        const showExtra=k<neededExtra;
        crew.visible=showExtra;
        if(!showExtra)continue;
        const ang=i*.65+((k+1)/(neededExtra+1))*Math.PI*1.35-.68;
        const distPad=1.75+(k%2)*.42;
        crew.position.set(r.x+Math.cos(ang)*distPad,r.y+.3,r.z+Math.sin(ang)*distPad);
        poseSurvivor(crew,player,r,locked,reduced,time,i+k+1);
      }
      m.skyhook.position.set(r.x,ringY,r.z);m.skyhook.visible=!this.menu&&plane&&waiting;
      if(m.skyhook.visible&&m.skyhook.userData.gates){
        const gates=m.skyhook.userData.gates;
        for(let g=0;g<gates.length;g++){
          const wave=reduced?.5:.5+.5*Math.sin(time*4.8-g*1.25);
          gates[g].material.opacity=(.28-g*.05)+wave*.32;
          gates[g].scale.setScalar(reduced?1:1+wave*.045);
        }
      }
      if(player&&m.skyhook.visible)m.skyhook.rotation.y=Math.atan2(player.x-r.x,player.z-r.z);
      const length=Math.max(.1,ringY-r.y);m.skyhook.userData.tether.scale.y=length;m.skyhook.userData.tether.position.y=-length/2;
    });
    if(boatU&&!boatActive)boatU.value.w=0;
  }
  updateEntities(dt,time){
    const g=this.game;const existing=new Set();
    for (const e of g.enemies) {
      if (e.dead) continue;
      existing.add(e.id);
      let mesh = this.enemyModels.get(e.id);
      if (mesh && mesh.userData.enemyType !== e.type) {
        disposeModel(mesh);
        mesh = null;
      }
      if (!mesh) {
        const resolvedTier=this.qualityTier??this.qualityLevel??'high';
        mesh = e.type === 'interceptor' ? createInterceptor(this.compatibility, { quality: resolvedTier }) : createRoleEnemy(e.type,this.compatibility,{quality:resolvedTier});
        if (e.type !== 'boss') {
          retrofitEnemyVisual(mesh, e.type, this.compatibility);
        }
        if (e.type === 'boss' && this.assets) {
          const stageKey = bossStageModelKey(g.stage);
          const loadKey = this.assets.templates.has(stageKey) || this.assets.lodTemplates?.has(stageKey) || !this.compatibility ? stageKey : ('boss-' + bossVisual(g.stage));
          mesh = this.assets.create(loadKey, mesh);
        }
        if (e.type === 'boss' && e.hardpoints?.length) {
          const pods = [];
          const podGeo = new THREE.OctahedronGeometry(.88, 1);
          const ringGeo = new THREE.TorusGeometry(1.15, .12, 6, 16);
          for (const part of e.hardpoints) {
            const podGroup = new THREE.Group();
            podGroup.position.set(part.ox, part.oy, part.oz);
            const podMat = new THREE.MeshBasicMaterial({ color: '#7ef6ff', toneMapped: false });
            const ringMat = new THREE.MeshBasicMaterial({ color: '#ffbd69', toneMapped: false });
            const pod = new THREE.Mesh(podGeo, podMat);
            const ring = new THREE.Mesh(ringGeo, ringMat);
            ring.rotation.x = Math.PI / 2;
            podGroup.add(pod, ring);
            mesh.add(podGroup);
            pods.push({ id: part.id, group: podGroup, podMat, ringMat });
          }
          mesh.userData.hardpointPods = pods;
          const prevDispose = mesh.userData.dispose;
          mesh.userData.dispose = () => {
            podGeo.dispose(); ringGeo.dispose();
            for (const p of pods) { p.podMat.dispose(); p.ringMat.dispose(); p.group.removeFromParent(); }
            prevDispose?.();
          };
        }
        mesh.userData.baseScale = mesh.scale.x;
        this.enemyModels.set(e.id, mesh);
        this.dynamic.add(mesh);
      }
      const staticGround=e.type==='sam'||e.type==='flak';
      const hoverBob=(this.settings.reduceMotion||staticGround)?0:Math.sin(time*2+e.id)*.16;
      mesh.visible=true;mesh.position.set(e.x,e.y+hoverBob,e.z);mesh.rotation.y=-e.angle;
      mesh.rotation.z=this.settings.reduceMotion||e.type==='shield'||staticGround?0:Math.sin(time+e.id)*.04;mesh.scale.setScalar(mesh.userData.baseScale*(e.flash>0&&e.type!=='shield'?1.05:1));
      if(dt>0&&this.vfx&&e.maxHp>0&&e.type!=='pylon'){
        const hpRatio=e.hp/Math.max(1,e.maxHp);
        if(hpRatio<0.48){
          e._smokeCd=(e._smokeCd??0)-dt;
          if(e._smokeCd<=0){
            e._smokeCd=hpRatio<0.25?.16:.28;
            this.vfx.spawnDamageSmoke?.(e.x,e.y+.4,e.z,clamp(1-hpRatio*1.6,.4,1.2));
            if(hpRatio<0.25&&!this.settings.reduceMotion)this.vfx.spawnScrape?.(e.x,e.y+.2,e.z,'#ffbe6b');
          }
        }
      }
      if (e.type === 'interceptor') poseInterceptor(mesh, e, this.settings.reduceMotion);
      if (e.type === 'boss') {
        applyBossDamageStage(mesh, e.hp / Math.max(1, e.maxHp || 1));
        if (mesh.userData.hardpointPods && e.hardpoints) {
          for (const pod of mesh.userData.hardpointPods) {
            const state = e.hardpoints.find(h => h.id === pod.id);
            if (!state) continue;
            pod.group.visible = !state.broken;
            if (!state.broken) {
              const ratio = clamp(state.hp / Math.max(1, state.maxHp), 0, 1);
              pod.podMat.color.set(ratio < .4 ? '#ff7c4d' : '#7ef6ff');
              pod.group.rotation.y = this.settings.reduceMotion ? 0 : time * 2.4;
            }
          }
        }
      }
      if(mesh.userData.rotor)mesh.userData.rotor.rotation.y=time*45;
      if(mesh.userData.rotors)mesh.userData.rotors.forEach((r,i)=>r.rotation.y=time*(i%2?-50:50));
      mesh.userData.update?.(e,time,this.settings.reduceMotion,g.hazards);mesh.userData.animate?.(time,this.settings.reduceMotion,e.flash);
      mesh.traverse(o=>{if(o.userData?.warningLight&&o.material)o.material.color.set(e.warning>0?'#fff5c7':'#ff674b');});
    }
    for(const [id,m]of this.enemyModels)if(!existing.has(id)){disposeModel(m);this.enemyModels.delete(id);}
    const boss = g.boss;
    const activePylons = boss && !boss.dead ? g.enemies.filter(e => !e.dead && e.type === 'pylon' && e.bossId === boss.id) : [];
    if (activePylons.length && !this.pylonTetherGroup) {
      this.pylonTetherGroup = new THREE.Group();
      this.pylonTetherGroup.name = 'Boss Pylon Tether Beams';
      const beamGeo = new THREE.CylinderGeometry(.22, .22, 1, 6);
      const beamMat = new THREE.MeshBasicMaterial({ color: '#78f8ff', transparent: true, opacity: .72, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
      const beams = [0, 1, 2].map(() => {
        const b = new THREE.Mesh(beamGeo, beamMat);
        b.visible = false;
        this.pylonTetherGroup.add(b);
        return b;
      });
      this.pylonTetherGroup.userData.beams = beams;
      this.pylonTetherGroup.userData.mat = beamMat;
      this.pylonTetherGroup.userData.dispose = () => { beamGeo.dispose(); beamMat.dispose(); this.pylonTetherGroup?.removeFromParent(); };
      this.dynamic.add(this.pylonTetherGroup);
    }
    if (this.pylonTetherGroup) {
      const beams = this.pylonTetherGroup.userData.beams;
      const bPos = boss ? new THREE.Vector3(boss.x, boss.y, boss.z) : null;
      this.pylonTetherGroup.visible = activePylons.length > 0 && Boolean(bPos);
      if (this.pylonTetherGroup.visible) {
        this.pylonTetherGroup.userData.mat.opacity = this.settings.reduceMotion ? .68 : .52 + .28 * Math.sin(time * 8);
        beams.forEach((beam, idx) => {
          const pylon = activePylons[idx];
          beam.visible = Boolean(pylon);
          if (!pylon) return;
          const pPos = new THREE.Vector3(pylon.x, pylon.y, pylon.z);
          const delta = bPos.clone().sub(pPos);
          const len = Math.max(.5, delta.length());
          beam.position.copy(pPos).addScaledVector(delta, .5);
          beam.scale.set(1, len, 1);
          beam.quaternion.setFromUnitVectors(up, delta.normalize());
        });
      }
    }
    if (boss?.encounter && !this.bossSignal) {
      this.bossSignal = createBossSignal();
      this.dynamic.add(this.bossSignal);
    }
    this.bossSignal?.userData.update(boss, time, this.settings.reduceMotion);
    const encounterLane = !this.menu && boss && !boss.dead && boss.encounter?.lane && (boss.encounter.phase === 'tell' || boss.encounter.phase === 'strike')
      ? {
          kind: 'corridor',
          phase: boss.encounter.phase === 'strike' ? 'open' : 'warn',
          x: boss.encounter.lane.x,
          z: boss.encounter.lane.z,
          angle: boss.encounter.lane.angle || 0,
          r: boss.encounter.lane.halfLength || 42,
          halfWidth: boss.encounter.lane.halfWidth || 8,
          remaining: boss.encounter.phase === 'strike' ? 0.1 : 0.6,
          duration: 1.2,
          color: boss.encounter.phase === 'strike' ? '#ff7159' : '#ffa548'
        }
      : null;
    const tele = !this.menu && boss && !boss.dead ? (boss.bossTelegraph || encounterLane) : null;
    if (tele && !this.bossTelegraphGroup) {
      this.bossTelegraphGroup = createBossTelegraphVisual();
      this.dynamic.add(this.bossTelegraphGroup);
    }
    if (this.bossTelegraphGroup) {
      this.bossTelegraphGroup.visible = Boolean(tele);
      if (tele) {
        const d = this.bossTelegraphGroup.userData;
        const prog = clamp(1 - (tele.remaining / Math.max(0.1, tele.duration || 1.2)), 0, 1);
        const sampleGroundY = (wx, wz) => Math.max(-0.6, this.game?.altitudeLimits(wx, wz, tele.y ?? 18, 0).surface ?? 0.5);
        d.ringMat.color.set(tele.color || '#ff9d54');
        d.fillMat.color.set(tele.color || '#ff9d54');
        d.bandMat.color.set(tele.color || '#ff9d54');
        const pulse = this.settings.reduceMotion ? 0.65 : (0.55 + 0.45 * Math.sin(time * 14));
        d.ringMat.opacity = tele.phase === 'open' ? 0.85 : 0.48 + 0.42 * prog;
        d.fillMat.opacity = (tele.phase === 'open' ? 0.22 : 0.10 + 0.14 * prog) * (0.7 + 0.3 * pulse);
        d.bandMat.opacity = 0.24 + 0.24 * prog;
        if (tele.kind === 'corridor' || tele.kind === 'thermal') {
          d.ring.visible = false; d.fill.visible = false; d.bandA.visible = true; d.bandB.visible = false;
          const len = (tele.r || 48) + 12, wid = (tele.halfWidth || 8) * 2;
          const ang = tele.angle || 0;
          const fx = Math.sin(ang), fz = -Math.cos(ang);
          conformDecalMeshToTerrain(d.bandA, tele.x + fx * len * 0.5, tele.z + fz * len * 0.5, wid, len, ang, sampleGroundY, 0.32);
        } else if (tele.kind === 'aurora') {
          d.ring.visible = true; d.fill.visible = false; d.bandA.visible = true; d.bandB.visible = false;
          const ang = tele.angle || 0;
          conformDecalMeshToTerrain(d.ring, boss.x, boss.z, 10, 10, 0, sampleGroundY, 0.32);
          conformDecalMeshToTerrain(d.bandA, boss.x, boss.z, 11, (tele.r || 58) * 2, ang, sampleGroundY, 0.38);
        } else if (tele.kind === 'lightning') {
          d.ring.visible = true; d.fill.visible = true; d.bandA.visible = true; d.bandB.visible = true;
          const ang = tele.angle || 0;
          const fillR = Math.max(1.5, 34 * prog);
          conformDecalMeshToTerrain(d.ring, tele.x, tele.z, 34, 34, 0, sampleGroundY, 0.32);
          conformDecalMeshToTerrain(d.fill, tele.x, tele.z, fillR, fillR, 0, sampleGroundY, 0.28);
          conformDecalMeshToTerrain(d.bandA, tele.x, tele.z, 12, 68, ang, sampleGroundY, 0.38);
          conformDecalMeshToTerrain(d.bandB, tele.x, tele.z, 12, 68, ang + Math.PI / 2, sampleGroundY, 0.38);
        } else {
          d.ring.visible = true; d.fill.visible = true; d.bandA.visible = false; d.bandB.visible = false;
          const rad = tele.r || 36;
          const fillR = tele.phase === 'open' ? rad : Math.max(1.5, rad * prog);
          conformDecalMeshToTerrain(d.ring, tele.x, tele.z, rad, rad, 0, sampleGroundY, 0.32);
          conformDecalMeshToTerrain(d.fill, tele.x, tele.z, fillR, fillR, 0, sampleGroundY, 0.28);
        }
      }
    }
    const itemIds=new Set();for(const item of g.pickups){itemIds.add(item.id);let m=this.pickupModels.get(item.id);if(!m){m=new THREE.Group();const gem=new THREE.Mesh(new THREE.OctahedronGeometry(1.3,0),new THREE.MeshStandardMaterial({color:item.kind==='repair'?'#a7f4d3':'#ffb175',emissive:item.kind==='repair'?'#50e5b0':'#ff8952',emissiveIntensity:.95,roughness:.25,toneMapped:false}));m.add(gem);const ring=new THREE.Mesh(new THREE.TorusGeometry(2.1,.045,4,24),new THREE.MeshBasicMaterial({color:item.kind==='repair'?'#a7f4d3':'#ffb175',toneMapped:false}));ring.rotation.x=Math.PI/2;m.add(ring);this.pickupModels.set(item.id,m);this.dynamic.add(m);}m.position.set(item.x,(item.y??18)+(this.settings.reduceMotion?0:Math.sin(time*3+item.id)*.35),item.z);m.rotation.y=this.settings.reduceMotion?0:time*1.1;m.visible=this.settings.reduceMotion||item.life>4||Math.sin(time*6)>0;}
    for(const [id,m]of this.pickupModels)if(!itemIds.has(id)){disposeModel(m);this.pickupModels.delete(id);}
    const destIds=new Set();
    for(const d of g.destructibles??[]){
      if(d.dead)continue;destIds.add(d.id);
      let m=this.destructibleModels.get(d.id);
      if(!m){m=createDestructibleMesh(d.kind);this.destructibleModels.set(d.id,m);this.dynamic.add(m);}
      m.visible=true;m.position.set(d.x,d.y,d.z);
      if(!this.settings.reduceMotion){
        const pulse=.5+.5*Math.sin(time*4.2+d.id*1.7);
        if(m.userData.beacon){
          m.userData.beacon.rotation.y=time*2.2;
          m.userData.beacon.scale.setScalar(.92+pulse*.18);
        }
        if(m.userData.dish)m.userData.dish.rotation.y=time*1.4;
        if(m.userData.band)m.userData.band.scale.set(1+.03*pulse,1,1+.03*pulse);
        if(m.userData.glowMat&&m.userData.baseGlow)m.userData.glowMat.color.copy(m.userData.baseGlow).multiplyScalar(.82+pulse*.36);
      }
    }
    for(const [id,m]of this.destructibleModels)if(!destIds.has(id)){disposeModel(m);this.destructibleModels.delete(id);}
    const bombIds=new Set();for(const [i,h] of (g.hazards??[]).entries()){const id=h.id??i;bombIds.add(id);let m=this.bombModels.get(id);if(!m){m=createBombWarning();this.bombModels.set(id,m);this.dynamic.add(m);}m.visible=true;m.userData.update(h,time,this.settings.reduceMotion);}
    for(const [id,m]of this.bombModels)if(!bombIds.has(id)){disposeModel(m);this.bombModels.delete(id);}
    for(const [i,h] of (g.mapHazards??[]).entries()){const id=h.id??`map-${g.stage}-${i}`;let m=this.mapHazardModels.get(id);if(!m){m=createMapHazard(h);m.userData.descriptor=h;this.mapHazardModels.set(id,m);this.dynamic.add(m);}m.userData.update(h,time,this.settings.reduceMotion);}
    if(g.farpPad){
      if(!this.farpModel){
        const fg=new THREE.Group();
        const padMat=new THREE.MeshStandardMaterial({color:'#1f3340',roughness:.55,metalness:.35});
        const pad=new THREE.Mesh(new THREE.CylinderGeometry(5.6,6.1,.45,8),padMat);
        const rimMat=new THREE.MeshBasicMaterial({color:'#ffb668',toneMapped:false});
        const rim=new THREE.Mesh(mergeStaticMeshParts([
          {geo:new THREE.TorusGeometry(5.8,.18,6,32),pos:[0,.25,0],rot:[Math.PI/2,0,0]},
          {geo:new THREE.BoxGeometry(1.1,.08,4.6),pos:[-1.3,.25,0]},
          {geo:new THREE.BoxGeometry(2.6,.08,1.0),pos:[-.55,.25,-1.7]},
          {geo:new THREE.BoxGeometry(2.1,.08,1.0),pos:[-.8,.25,0]}
        ]),rimMat);
        fg.add(pad,rim);fg.userData={rimMat,rim};
        this.farpModel=fg;this.dynamic.add(fg);
      }
      this.farpModel.visible=true;
      const farpSurf=Math.max(1.2,g.altitudeLimits(g.farpPad.x,g.farpPad.z,18,0).surface??1.2);
      this.farpModel.position.set(g.farpPad.x,farpSurf,g.farpPad.z);
      this.farpModel.userData.rimMat.color.set(g.farpPad.captured?'#72ffcf':'#ffb668');
      this.farpModel.userData.rim.scale.setScalar(this.settings.reduceMotion?1:1+.04*Math.sin(time*3.2));
    }else if(this.farpModel){this.farpModel.visible=false;}
    this.sensorBeaconModels??=new Map();
    const beaconIds=new Set();
    for(const b of g.sensorBeacons??[]){
      beaconIds.add(b.id);
      let m=this.sensorBeaconModels.get(b.id);
      if(!m){
        const bg=new THREE.Group();
        const mast=new THREE.Mesh(new THREE.CylinderGeometry(.22,.32,12,8),new THREE.MeshStandardMaterial({color:'#2c4154',roughness:.45,metalness:.55}));
        mast.position.y=6;
        const nodeMat=new THREE.MeshBasicMaterial({color:'#ffaa64',toneMapped:false});
        const node=new THREE.Mesh(new THREE.OctahedronGeometry(1.25,0),nodeMat);node.position.y=13;
        const ringMat=new THREE.MeshBasicMaterial({color:'#78f6ff',transparent:true,opacity:.85,toneMapped:false});
        const ring=new THREE.Mesh(new THREE.TorusGeometry(6.8,.14,5,32),ringMat);ring.rotation.x=Math.PI/2;ring.position.y=16;
        bg.add(mast,node,ring);bg.userData={node,nodeMat,ring,ringMat};
        this.sensorBeaconModels.set(b.id,bg);this.dynamic.add(bg);m=bg;
      }
      m.visible=true;
      const bSurf=Math.max(0.5,g.altitudeLimits(b.x,b.z,18,0).surface??0.5);
      m.position.set(b.x,bSurf,b.z);
      m.userData.nodeMat.color.set(b.hacked?'#79f6ff':'#ffb05c');
      m.userData.ringMat.color.set(b.hacked?'#72ffcf':'#78f6ff');
      m.userData.ringMat.opacity=b.hacked?.38:.82;
      m.userData.node.rotation.y=this.settings.reduceMotion?0:time*2.6;
      const sProg=b.hacked?1:(1-(b.progress||0)*.25);
      m.userData.ring.scale.setScalar(sProg);
    }
    for(const [id,m]of this.sensorBeaconModels)if(!beaconIds.has(id)){disposeModel(m);this.sensorBeaconModels.delete(id);}
    this.supplyCrateModels??=new Map();
    const crateIds=new Set();
    for(const c of g.supplyCrates??[]){
      if(c.collected)continue;
      crateIds.add(c.id);
      let m=this.supplyCrateModels.get(c.id);
      if(!m){
        const cg=new THREE.Group();
        const box=new THREE.Mesh(new THREE.BoxGeometry(2.2,1.6,2.2),new THREE.MeshStandardMaterial({color:'#d89648',emissive:'#ff9944',emissiveIntensity:.55,roughness:.35}));
        const ring=new THREE.Mesh(new THREE.TorusGeometry(2.8,.1,4,24),new THREE.MeshBasicMaterial({color:'#ffe085',toneMapped:false}));ring.rotation.x=Math.PI/2;
        cg.add(box,ring);
        this.supplyCrateModels.set(c.id,cg);this.dynamic.add(cg);m=cg;
      }
      m.visible=true;
      m.position.set(c.x,(c.y??16)+(this.settings.reduceMotion?0:Math.sin(time*2.8)*.4),c.z);
      m.rotation.y=this.settings.reduceMotion?0:time*1.4;
    }
    for(const [id,m]of this.supplyCrateModels)if(!crateIds.has(id)){disposeModel(m);this.supplyCrateModels.delete(id);}
    const bs=g.bonusSpotter;
    if(bs?.status==='waiting'){
      if(!this.spotterGroup){
        const sg=new THREE.Group();
        const beacon=createBeacon('#ffd86b',5.2);
        const person=createSurvivor(false,{compatibility:this.compatibility,variant:9,medic:true});
        const resolvedTier=this.qualityTier??this.qualityLevel??'high';
        if(!this.compatibility&&resolvedTier!=='low'){
          attachAtlasSurvivor(person,false,{quality:resolvedTier});
        }
        sg.add(beacon,person);
        sg.userData={
          beacon,
          person,
          dispose(){
            disposeModel(beacon);
            disposeModel(person);
            sg.removeFromParent();
          }
        };
        this.spotterGroup=sg;this.dynamic.add(sg);
      }
      this.spotterGroup.visible=true;
      const bsSurf=Math.max(1.0,g.altitudeLimits(bs.x,bs.z,18,0).surface??1.0);
      this.spotterGroup.position.set(bs.x,bsSurf,bs.z);
      this.spotterGroup.userData.beacon.scale.setScalar(this.settings.reduceMotion?1:1+Math.sin(time*3.2)*.05);
    }else if(this.spotterGroup){this.spotterGroup.visible=false;}
    const pdActive=!this.menu&&(g.relay?.pdShieldUntil??0)>g.time;
    if(pdActive){
      if(!this.pdDomeMesh){
        const mat=new THREE.MeshBasicMaterial({color:'#7cf6ff',wireframe:true,transparent:true,opacity:.26,depthWrite:false,toneMapped:false});
        this.pdDomeMesh=new THREE.Mesh(new THREE.SphereGeometry(18,16,10),mat);
        this.dynamic.add(this.pdDomeMesh);
      }
      this.pdDomeMesh.visible=true;
      this.pdDomeMesh.position.set(g.player.x,g.player.y,g.player.z);
      this.pdDomeMesh.rotation.y=this.settings.reduceMotion?0:time*.9;
    }else if(this.pdDomeMesh){this.pdDomeMesh.visible=false;}
  }

  updateParticles(dt){
    let count=0;for(let i=0;i<this.particles.length;i++){const p=this.particles[i];p.life-=dt;if(p.life<=0)continue;this.particles[count]=p;p.x+=p.vx*dt;p.y+=p.vy*dt;p.z+=p.vz*dt;p.vy-=dt*(p.gravity??6);dummy.position.set(p.x,p.y,p.z);_sparkDir.set(p.vx,p.vy,p.vz);const spdSq=_sparkDir.lengthSq();if(spdSq>0.04){_sparkDir.multiplyScalar(1/Math.sqrt(spdSq));dummy.quaternion.setFromUnitVectors(up,_sparkDir);}else{dummy.quaternion.setFromAxisAngle(up,p.life*3);}const s=p.size*Math.min(1,p.life*4),stretch=clamp(1+Math.sqrt(spdSq)*0.09,1,3.2);dummy.scale.set(s,s*stretch,s);dummy.updateMatrix();this.particleMesh.setMatrixAt(count,dummy.matrix);color.set(p.color).multiplyScalar(.65+.55*p.life/p.max);this.particleMesh.setColorAt(count,color);count++;}
    this.particles.length=count;this.particleMesh.count=count;this.particleMesh.visible=count>0;if(count){this.particleMesh.instanceMatrix.needsUpdate=true;if(this.particleMesh.instanceColor)this.particleMesh.instanceColor.needsUpdate=true;}
  }
  updateLabels(){
    const g=this.game,bossHud=document.querySelector('#boss-hud'),bossClearance=bossHud&&!bossHud.hidden?bossHud.getBoundingClientRect().bottom+12:0;
    const signal=g.contract.type==='signal-sweep'&&g.contract.status==='active'&&!g.contract.progress?g.contract:null;
    positionRescueLabels(this, signal, bossClearance);
    positionInterceptorLabels(this);
    this.hazardLabels.forEach(label=>label.hidden=true);
    for(const h of g.mapHazards??[]){const label=this.hazardLabels.get(h.id);if(!label||h.phase==='idle')continue;const point=this.project(h.x,(h.y??18)+(h.kind==='storm'?16:6),h.z);if(!point.visible||point.x<50||point.x>this.width-50||point.y<Math.max(170,bossClearance)||point.y>this.height-185)continue;const text=h.phase==='warning'?`${h.label} · ${Math.max(0,h.warningRemaining??0).toFixed(1)}s`:(h.activeLabel||(h.kind==='storm'?'LIGHTNING':h.label));if(label.textContent!==text)label.textContent=text;label.hidden=false;label.style.transform=`translate(${point.x}px,${point.y}px) translate(-50%,-100%)`;}
    const isNarrow=this.width<=760,isPortrait=isNarrow&&this.height>this.width;
    const mobileWarning=isNarrow&&document.querySelector('#hud')?.classList.contains('has-flight-warning'),toastVisible=document.querySelector('#toast')?.classList.contains('visible');
    const minSafeTop=isPortrait?(toastVisible||mobileWarning?252:198):110;
    const safeTop=Math.max(minSafeTop,Math.min(Math.max(bossClearance,mobileWarning?(toastVisible?272:215):155),this.height-190));
    const target=g.target;const targetY=signal&&target.index===signal.siteIndex?signal.height:target.status==='waiting'&&g.aircraft==='airplane'?g.pickupAltitude(target):target.y;const pos=this.project(target.x,targetY,target.z),pointer=document.querySelector('#target-pointer');
    const minimapClearance=this.width>760?278:(isPortrait?394:214);
    const outside=pos.x<80||pos.x>this.width-100||pos.y<safeTop+5||pos.y>this.height-(isNarrow?minimapClearance:185);
    pointer.classList.toggle('boss-target',target.type==='boss');pointer.classList.toggle('rescue-locked',g.isRescueLocked(target));
    pointer.hidden=!outside;if(outside){const x=clamp(pos.x,55,this.width-140),maxY=isNarrow?this.height-minimapClearance:(x>this.width-330?this.height-minimapClearance:this.height-185),y=clamp(pos.y,safeTop,Math.max(safeTop,maxY));pointer.style.left=`${x}px`;pointer.style.top=`${y}px`;const angle=Math.atan2(pos.y-this.height/2,pos.x-this.width/2)+Math.PI/2;pointer.firstElementChild.style.transform=`rotate(${angle}rad)`;pointer.lastElementChild.textContent=`${target.type==='boss'?(g.mission.bossName||'BOSS').toUpperCase():target===g.mission.base?'HOME':g.finalRescueLocked?'RESCUE LOCKED':signal&&target.index===signal.siteIndex?'SIGNAL '+signal.number:target.type==='approach-gate'?'GATE '+(g.contract.progress+1):g.aircraft==='airplane'?'SKYHOOK':'RESCUE'} · ${Math.round(dist(g.player,target))} M`;}
    const threatPtr=document.querySelector('#threat-pointer');
    if(threatPtr){
      let bestThreat=null,bestDist=Infinity,bestLabel='SAM';
      for(const s of g.shots){
        if(!s.enemy||!s.sam||s.dead)continue;
        const d=dist(g.player,s);
        if(d<bestDist){bestDist=d;bestThreat=s;bestLabel='SAM';}
      }
      if(!bestThreat){
        for(const e of g.enemies){
          if(e.dead||e.type!=='interceptor'||e.pass?.phase!=='commit')continue;
          const d=dist(g.player,e);
          if(d<bestDist){bestDist=d;bestThreat=e;bestLabel='INTERCEPTOR';}
        }
      }
      if(bestThreat){
        const proj=this.project(bestThreat.x,bestThreat.y??18,bestThreat.z);
        const offScreen=!proj.visible||proj.x<64||proj.x>this.width-64||proj.y<safeTop||proj.y>this.height-175;
        if(offScreen){
          v.set(bestThreat.x,bestThreat.y??18,bestThreat.z).applyMatrix4(this.camera.matrixWorldInverse);
          const dirAngle=Math.atan2(-v.y,v.x);
          const cx=this.width*.5+Math.cos(dirAngle)*(this.width*.42);
          const cy=this.height*.5+Math.sin(dirAngle)*(this.height*.38);
          const tx=clamp(cx,58,this.width-130);
          const maxTy=tx>this.width-330?this.height-minimapClearance:this.height-185;
          threatPtr.style.left=`${tx}px`;
          threatPtr.style.top=`${clamp(cy,safeTop,Math.max(safeTop,maxTy))}px`;
          threatPtr.firstElementChild.style.transform=`rotate(${dirAngle+Math.PI/2}rad)`;
          threatPtr.lastElementChild.textContent=`${bestLabel} · ${Math.round(bestDist)} M`;
          threatPtr.hidden=false;
        }else threatPtr.hidden=true;
      }else threatPtr.hidden=true;
    }
  }
  drawRadar(){
    const c=this.rctx,w=this.radar.width,h=this.radar.height,g=this.game;const X=x=>(x+113)/226*w,Z=z=>(z+95)/184*h;c.clearRect(0,0,w,h);c.fillStyle='#0d2535';
    const land=this.world.radarLand||[{x:0,z:-5,w:200,d:160}];for(const r of land)c.fillRect(X(r.x-r.w/2),Z(r.z-r.d/2),r.w/226*w,r.d/184*h);
    c.strokeStyle='#86c7d22c';c.lineWidth=1;
    for(const r of this.world.roads?.segments||[]){c.beginPath();c.moveTo(X(r.x1),Z(r.z1));c.lineTo(X(r.x2),Z(r.z2));c.stroke();}
    for(const b of this.world.obstacles){if(b.h>18){c.fillStyle='#a1bac43c';c.fillRect(X(b.x-b.w/2),Z(b.z-b.d/2),b.w/226*w,b.d/184*h);}}
    const p=g.player;
    c.save();
    c.strokeStyle='#6ec4d81c';c.lineWidth=1;
    for(const rad of [30,60]){c.beginPath();c.arc(X(p.x),Z(p.z),rad/226*w,0,Math.PI*2);c.stroke();}
    c.fillStyle='#8ac4d466';c.font='bold 7px monospace';c.textAlign='center';c.textBaseline='middle';
    c.fillText('N',w/2,7);c.fillText('S',w/2,h-7);c.fillText('W',7,h/2);c.fillText('E',w-7,h/2);
    if(g.weatherFront?.phase==='active'){
      const wf=g.weatherFront,wa=Math.atan2(wf.windX||0,-(wf.windZ||0));
      c.save();c.translate(18,18);c.rotate(wa);c.strokeStyle='#8adff8aa';c.lineWidth=1.4;
      c.beginPath();c.moveTo(0,7);c.lineTo(0,-7);c.moveTo(-3.5,-3.5);c.lineTo(0,-7);c.lineTo(3.5,-3.5);c.stroke();c.restore();
    }
    c.restore();
    for(const hazard of g.mapHazards??[]){if(hazard.phase==='idle')continue;c.save();c.strokeStyle=hazard.phase==='active'?'#ffad82':'#ffd38a';c.fillStyle=c.strokeStyle;c.lineWidth=1.3;if(hazard.kind==='traffic'&&hazard.path?.length>1){c.globalAlpha=.4;c.beginPath();c.moveTo(X(hazard.path[0].x),Z(hazard.path[0].z));c.lineTo(X(hazard.path[1].x),Z(hazard.path[1].z));c.stroke();}c.globalAlpha=.65;c.beginPath();c.arc(X(hazard.x),Z(hazard.z),Math.max(2,hazard.r/226*w),0,Math.PI*2);c.stroke();c.globalAlpha=.09;c.fill();c.restore();}
    const gate=g.contract.type==='rescue-approach'&&g.contract.status==='active'&&!g.finalRescueLocked?g.contract.gates[g.contract.progress]:null;
    if(gate){c.strokeStyle='#ffb650';c.lineWidth=2;c.beginPath();c.arc(X(gate.x),Z(gate.z),5,0,Math.PI*2);c.stroke();}
    const base=g.mission.base;c.strokeStyle='#a5d7ff';c.strokeRect(X(base.x)-4,Z(base.z)-4,8,8);
    if(g.farpPad){
      const fx=X(g.farpPad.x),fz=Z(g.farpPad.z);
      c.strokeStyle=g.farpPad.captured?'#72ffcf':'#ffb668';
      c.lineWidth=1.5;c.strokeRect(fx-4,fz-4,8,8);
      c.fillStyle=c.strokeStyle;c.font='bold 7px monospace';c.textAlign='center';c.textBaseline='middle';
      c.fillText('F',fx,fz);
    }
    for(const b of g.sensorBeacons??[]){
      const bx=X(b.x),bz=Z(b.z);
      c.fillStyle=b.hacked?'#72ffcf':'#79f6ff';
      c.beginPath();c.moveTo(bx,bz-3.2);c.lineTo(bx+3.2,bz);c.lineTo(bx,bz+3.2);c.lineTo(bx-3.2,bz);c.closePath();c.fill();
    }
    for(const sc of g.supplyCrates??[]){
      if(sc.collected)continue;
      c.fillStyle='#ffd269';c.fillRect(X(sc.x)-2.2,Z(sc.z)-2.2,4.4,4.4);
    }
    if(g.bonusSpotter?.status==='waiting'){
      const sx=X(g.bonusSpotter.x),sz=Z(g.bonusSpotter.z);
      c.strokeStyle='#ffd86b';c.lineWidth=1.8;
      c.beginPath();c.moveTo(sx-3.5,sz);c.lineTo(sx+3.5,sz);c.moveTo(sx,sz-3.5);c.lineTo(sx,sz+3.5);c.stroke();
    }
    if(g.escortDefense?.active){
      const edSite=g.rescues?.[g.escortDefense.siteIndex];
      if(edSite){
        c.strokeStyle='#ff8a4c';c.lineWidth=1.5;
        c.beginPath();c.arc(X(edSite.x),Z(edSite.z),7.5+(this.settings.reduceMotion?0:Math.sin(this.time*6)*1.5),0,Math.PI*2);c.stroke();
      }
    }
    for(const d of g.destructibles??[]){if(d.dead)continue;const dx=X(d.x),dz=Z(d.z);if(d.kind==='radar'){c.fillStyle='#ff66d9';c.beginPath();c.moveTo(dx,dz-3.5);c.lineTo(dx+3.5,dz);c.lineTo(dx,dz+3.5);c.lineTo(dx-3.5,dz);c.closePath();c.fill();}else{c.fillStyle=d.kind==='cryo'?'#9ffaff':d.kind==='capacitor'?'#79f6ff':'#ff9d4f';c.fillRect(dx-2,dz-2,4,4);}}
    for(const r of g.rescues)if(r.status==='waiting'){const locked=g.isRescueLocked(r);c.fillStyle=locked?'#ffc477':'#b0f9d0';if(locked){c.strokeStyle='#ffc477';c.lineWidth=1.2;c.strokeRect(X(r.x)-3,Z(r.z)-4.5,6,4);c.fillRect(X(r.x)-4,Z(r.z)-1,8,6);}else{c.beginPath();c.arc(X(r.x),Z(r.z),3.1,0,Math.PI*2);c.fill();}if(r===g.target){c.strokeStyle=locked?'#ffc47788':'#b0f9d055';c.beginPath();c.arc(X(r.x),Z(r.z),6+(this.settings.reduceMotion?0:Math.sin(this.time*3)),0,Math.PI*2);c.stroke();}}
    for(const e of g.enemies){if(e.dead)continue;const ex=X(e.x),ez=Z(e.z);if(e.type==='sam'){c.fillStyle='#ff5a5f';c.beginPath();c.moveTo(ex,ez-3.4);c.lineTo(ex+3.4,ez);c.lineTo(ex,ez+3.4);c.lineTo(ex-3.4,ez);c.closePath();c.fill();if((e.lockProgress??0)>.25){c.strokeStyle='#ff5a5f99';c.lineWidth=1.2;c.beginPath();c.arc(ex,ez,6.5,0,Math.PI*2);c.stroke();}continue;}if(e.type==='dropship'){c.fillStyle='#ff5f6d';c.beginPath();c.moveTo(ex,ez-4.2);c.lineTo(ex+4.2,ez);c.lineTo(ex,ez+4.2);c.lineTo(ex-4.2,ez);c.closePath();c.fill();c.strokeStyle='#ffd6a0';c.lineWidth=1;c.stroke();continue;}if(e.type==='jammer'){c.strokeStyle='#c78dff55';c.lineWidth=1;c.beginPath();c.arc(ex,ez,(e.jamRadius||34)/226*w,0,Math.PI*2);c.stroke();c.fillStyle='#c994ff';c.beginPath();c.moveTo(ex,ez-3.6);c.lineTo(ex+3.6,ez);c.lineTo(ex,ez+3.6);c.lineTo(ex-3.6,ez);c.closePath();c.fill();if(e===g.target){c.strokeStyle='#c994ff';c.beginPath();c.arc(ex,ez,7,0,Math.PI*2);c.stroke();}continue;}if(e.type==='flak'){c.fillStyle='#ff7c4d';c.fillRect(ex-2.8,ez-2.8,5.6,5.6);c.strokeStyle='#ffd4a0';c.lineWidth=1;c.strokeRect(ex-3.2,ez-3.2,6.4,6.4);if(e===g.target){c.strokeStyle='#ff7c4d';c.beginPath();c.arc(ex,ez,7,0,Math.PI*2);c.stroke();}continue;}if(e.type==='pylon'){const bRef=g.boss;if(bRef&&!bRef.dead){c.strokeStyle='#76f8ff88';c.lineWidth=1;c.beginPath();c.moveTo(ex,ez);c.lineTo(X(bRef.x),Z(bRef.z));c.stroke();}c.fillStyle='#76f8ff';c.beginPath();c.moveTo(ex,ez-3.6);c.lineTo(ex+3.4,ez+2.8);c.lineTo(ex-3.4,ez+2.8);c.closePath();c.fill();continue;}if(e.seekerPod){const pulse=this.settings.reduceMotion?0:Math.sin(this.time*8)*1.2;c.strokeStyle='#ff5a8aaa';c.lineWidth=1.1;c.beginPath();c.arc(ex,ez,5+pulse,0,Math.PI*2);c.stroke();c.fillStyle='#ff5a8a';c.beginPath();c.arc(ex,ez,2.6,0,Math.PI*2);c.fill();continue;}c.fillStyle=e.type==='boss'?'#ffb782':e.type==='shield'?'#96c9ff':e.type==='bomber'?'#f0c579':'#f68f72';c.beginPath();c.arc(ex,ez,e.type==='boss'?4:1.8,0,Math.PI*2);c.fill();if(e===g.target){c.strokeStyle='#ffb782';c.beginPath();c.arc(ex,ez,7,0,Math.PI*2);c.stroke();}}
    for(const l of g.searchlights??[]){
      const lx=X(l.x),lz=Z(l.z),rPx=l.range/226*w;
      c.save();c.fillStyle=l.alert?'rgba(255,76,76,0.28)':'rgba(255,229,168,0.18)';
      c.beginPath();c.moveTo(lx,lz);c.arc(lx,lz,rPx,l.angle-Math.PI/2-.34,l.angle-Math.PI/2+.34);c.closePath();c.fill();c.restore();
    }
    for(const s of g.shots){if(!s.enemy||!s.sam||s.dead)continue;const sx=X(s.x),sz=Z(s.z);c.save();c.translate(sx,sz);c.rotate(s.angle);c.fillStyle='#ff5244';c.beginPath();c.moveTo(0,-3.5);c.lineTo(2.2,2.8);c.lineTo(-2.2,2.8);c.closePath();c.fill();c.restore();}
    if(g.blackoutRadarDim){
      c.fillStyle='rgba(8, 12, 22, 0.72)';
      c.fillRect(0,0,w,h);
    }
    c.save();c.translate(X(p.x),Z(p.z));c.rotate(p.angle);c.fillStyle=(p.spotted??0)>0?'#ff7878':'#ffffff';c.beginPath();c.moveTo(0,-5);c.lineTo(-3.5,4);c.lineTo(0,2);c.lineTo(3.5,4);c.closePath();c.fill();c.restore();
    if((g.radarJammed??0)>0){
      c.save();
      for(let band=0;band<5;band++){
        const yPos=((this.time*95+band*23)%h);
        c.fillStyle='rgba(176,136,255,0.24)';
        c.fillRect(0,yPos,w,3);
      }
      c.fillStyle='rgba(205,176,255,0.85)';c.font='bold 9px monospace';c.textAlign='center';
      c.fillText('JAMMED',w/2,h/2);
      c.restore();
    }
  }
  // Release old-generation GPU handles while WebGL is still lost. Keep CPU
  // geometry/material data and scene identity for Three's normal re-upload.
  // Disposing after restoration asks the new context to delete stale handles.
  prepareGraphicsRecovery(){
    if(this.disposed||!this.renderer.getContext?.()?.isContextLost?.())return false;
    if(this.graphicsSuspended)return true;
    disposeSharedKtx2Loader(this.renderer);
    this.csmRig?.setEnabled(false);this.csmRig?.releaseShadowMaps();
    this.waterReflection?.dispose();this.waterReflection=null;
    const geometries=new Set(),materials=new Set(),textures=new Set();
    this.scene.traverse(o=>{
      if(o.isInstancedMesh)o.dispose();
      if(o.geometry)geometries.add(o.geometry);
      for(const m of Array.isArray(o.material)?o.material:o.material?[o.material]:[]){
        materials.add(m);
        for(const value of Object.values(m))if(value?.isTexture)textures.add(value);
        for(const uniform of Object.values(m.uniforms||{}))if(uniform?.value?.isTexture)textures.add(uniform.value);
      }
    });
    // GP01 keeps shared geometry after its last visible instance is removed.
    // Its old renderer listeners must also be released before restoration.
    this.assets?.templates.forEach(template => {
      template.traverse(node => {
        if (node.geometry) geometries.add(node.geometry);
      });
    });
    this.assets?.lodTemplates?.forEach(template => {
      template.traverse(node => {
        if (node.geometry) geometries.add(node.geometry);
      });
    });
    geometries.forEach(g=>g.dispose());textures.forEach(t=>t.dispose());materials.forEach(m=>m.dispose());
    this.restoreWithBloom ||= usesBloom(this);
    disposePostProcessing(this);
    this.hdrProbe?.dispose();this.hdrProbe=null;
    this.envRT?.dispose();this.envRT=null;this.envKind=null;this.envMap=null;if(this.scene.environment)this.scene.environment=null;
    this.pmremGenerator?.dispose();this.pmremGenerator=null;
    this.sun.shadow.map?.dispose();this.sun.shadow.map=null;
    this.sun.shadow.mapPass?.dispose();this.sun.shadow.mapPass=null;
    this.renderer.renderLists?.dispose();
    this.graphicsSuspended=true;return true;
  }
  // Three has installed this generation’s caches. The app stays suspended
  // until the retained scene actually submits a draw with those caches.
  restoreGraphics(){
    const gl=this.renderer.getContext?.();
    if(this.disposed||!gl||gl.isContextLost())return false;
    // Even a failed draw can allocate new handles that the next loss must release.
    this.graphicsSuspended=false;
    this.renderer.resetState();
    const supportedExts=new Set(gl.getSupportedExtensions?.()||[]);
    for(const extName of ['EXT_color_buffer_float','EXT_color_buffer_half_float','EXT_texture_compression_bptc','EXT_texture_compression_rgtc','WEBGL_compressed_texture_s3tc','WEBGL_compressed_texture_s3tc_srgb','WEBGL_compressed_texture_astc','WEBGL_compressed_texture_etc']){
      if(supportedExts.has(extName))this.renderer.extensions?.get?.(extName);
    }
    this.initEnvironment?.();
    this.initPostProcessing?.();
    // The new environment target and bloom pass need the active district's settings.
    if (this.mission?.mapKind) {
      this.sun.target?.position?.set(0,0,0);
      applyMissionLighting(this, this.mission.mapKind);
      this._sunOffset?.copy(this.sun.position);
    }
    this.setQuality(this.qualityTier ?? this.qualityLevel);
    const composed = usesBloom(this);
    if (this.restoreWithBloom && !composed) return false;
    const info = this.renderer.info, stats = info.render;
    const previousFrame = stats.frame;
    const previousCalls = info.autoReset === false ? stats.calls : 0;
    // On High the last draw belongs to OutputPass. Check the retained scene
    // before bloom draws its fullscreen quads, then let the output pass finish.
    const afterScene = this.scene.onAfterRender;
    let sceneFrame = 0;
    if (composed) {
      this.scene.onAfterRender = function (...args) {
        if (stats.calls > previousCalls) sceneFrame = stats.frame;
        afterScene.apply(this, args);
      };
    }
    try {
      drawFlightFrame(this);
    } finally {
      if (composed) this.scene.onAfterRender = afterScene;
    }
    const error=gl.getError();
    if(error!==gl.NO_ERROR)throw new Error(`First restored draw reported WebGL error 0x${error.toString(16)}`);
    const drawn = !gl.isContextLost() && stats.frame > previousFrame && stats.calls > previousCalls &&
      (!composed || (sceneFrame > previousFrame && stats.frame > sceneFrame));
    if (drawn) this.restoreWithBloom = false;
    return drawn;
  }
  dispose(){
    if(this.disposed)return;this.disposed=true;globalThis.window?.removeEventListener?.('resize',this.onResize);
    this.clearMissionModels();this.disposeCrashWrecks?.();this.vfx?.dispose();this.vfx=null;
    if(this.searchlightCone){this.searchlightCone.geometry.dispose();this.searchlightCone.material.dispose();this.searchlightCone.removeFromParent();this.searchlightCone=null;}
    if(this.rotorBlurDisc){this.rotorBlurDisc.geometry.dispose();this.rotorBlurDisc.material.dispose();this.rotorBlurDisc.removeFromParent();this.rotorBlurDisc=null;}
    if(this.searchlightSpot){this.searchlightSpot.geometry.dispose();this.searchlightSpot.material.dispose();this.searchlightSpot.removeFromParent();this.searchlightSpot=null;}
    if(this.winchBasket){disposeModel(this.winchBasket);this.winchBasket=null;}
    if(this.winchCable){this.winchCable.dispose();this.winchCable=null;}
    if(this.upgradeRig){this.upgradeRig.userData.dispose();this.upgradeRig=null;}
    for(const sl of this.enemySearchlights??[])sl.userData.dispose();
    this.enemySearchlights=[];
    if(this.samLaser){this.samLaser.geometry.dispose();this.samLaser.material.dispose();this.samLaser.removeFromParent();this.samLaser=null;}
    if(this.hazardGlowLight){this.hazardGlowLight.removeFromParent();this.hazardGlowLight.dispose?.();this.hazardGlowLight=null;}
    for(const slot of this.biomeLights??[]){slot.light.removeFromParent();slot.light.dispose?.();}
    this.biomeLights=[];
    this.multiLightRig?.dispose();this.multiLightRig=null;
    this.backdropAssets?.dispose();this.backdropAssets=null;
    this.hdrProbe?.dispose();this.hdrProbe=null;
    this.csmRig?.dispose();this.csmRig=null;
    disposePostProcessing(this);this.envRT?.dispose();this.envRT=null;this.pmremGenerator?.dispose();this.pmremGenerator=null;this.skyTexture?.dispose();this.skyTexture=null;
    this.world?.dispose();this.world=null;disposeModel(this.flightEffects);this.flightEffects=null;disposeModel(this.helicopter);this.assets?.dispose();
    if(this.scene){disposeModel(this.scene);this.scene.clear();}
    if(this.renderer){
      disposeSharedKtx2Loader(this.renderer);
      if(getRegisteredAtlasRenderer()===this.renderer)registerAtlasRenderer(null);
      this.renderer.dispose?.();
    }
    if(this.labelLayer)this.labelLayer.innerHTML='';
  }

}
