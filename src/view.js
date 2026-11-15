import * as THREE from 'three';
import { GP01Assets, bossVisual } from './gp01-assets.js';
import { createSurfacePolish } from './surface-polish.js';
import { SoftwareRenderer } from './software-renderer.js';
import { createWorld, createHelicopter, createSurvivor, createBeacon } from './world.js';
import { createAirplane } from './airplane.js';
import { createWingmateVisual } from './wingmate-visual.js';
import { createAtmosphere } from './atmosphere.js';
import { createFlightEffects } from './flight-effects.js';
import { getRenderQuality } from './render-quality.js';
import { createRescuePlatform, createRoleEnemy, createMapHazard, createBombWarning, createBossSignal } from './dynamic-models.js';
import { MISSIONS, PILOTS, clamp, lerp, dist } from './config.js';

const up=new THREE.Vector3(0,1,0),v=new THREE.Vector3(),dummy=new THREE.Object3D(),color=new THREE.Color();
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
  const group=new THREE.Group(),gold=new THREE.MeshBasicMaterial({color:'#ffc477'}),ink=new THREE.MeshBasicMaterial({color:'#45322c'});
  const body=new THREE.Mesh(new THREE.BoxGeometry(1.9,1.4,.25),gold);group.add(body);
  const shackle=new THREE.Mesh(new THREE.TorusGeometry(.62,.14,5,16,Math.PI),gold);shackle.position.y=.65;group.add(shackle);
  const keyhole=new THREE.Mesh(new THREE.CircleGeometry(.15,10),ink);keyhole.position.set(0,.12,.14);group.add(keyhole);
  const stem=new THREE.Mesh(new THREE.PlaneGeometry(.12,.33),ink);stem.position.set(0,-.11,.14);group.add(stem);
  group.visible=false;return group;
};
export class FlightView {
  constructor(canvas,settings){
    this.canvas=canvas;this.settings=settings;this.qualityLevel='high';this.renderSettings={quality:'high',reduceMotion:!!settings.reduceMotion};this.cameraTarget=new THREE.Vector3();this.lookTarget=new THREE.Vector3();this.weatherCenter={x:0,z:0};this.time=0;this.game=null;this.menu=true;this.selectedPilot='niko';this.selectedAircraft='helicopter';this.shake=0;
    try {
      const context=canvas.getContext('webgl2',{antialias:true,alpha:false,powerPreference:'high-performance'});
      if(!context)throw new Error('WebGL 2 unavailable');
      this.renderer=new THREE.WebGLRenderer({canvas,context,antialias:true,alpha:false,powerPreference:'high-performance'});
      this.compatibility=false;
    } catch {
      this.renderer=new SoftwareRenderer(canvas);this.compatibility=true;
      document.body.classList.add('compatibility');
    }
    this.renderer.outputColorSpace=THREE.SRGBColorSpace;this.renderer.toneMapping=THREE.ACESFilmicToneMapping;this.renderer.toneMappingExposure=1.24;
    this.renderer.shadowMap.enabled=true;this.renderer.shadowMap.type=THREE.PCFSoftShadowMap;
    this.scene=new THREE.Scene();this.scene.background=new THREE.Color('#132438');this.scene.fog=new THREE.FogExp2('#152d45',.0038);
    this.camera=new THREE.PerspectiveCamera(47,innerWidth/innerHeight,.2,700);
    this.camera.position.set(44,45,74);this.look=new THREE.Vector3(3,14,0);this.camera.lookAt(this.look);
    const hemi=this.hemisphere=new THREE.HemisphereLight('#bddff7','#35425a',2.2);this.scene.add(hemi);
    this.sun=new THREE.DirectionalLight('#ffbe91',3.5);this.sun.position.set(-65,100,45);this.sun.castShadow=true;
    this.sun.shadow.mapSize.set(2048,2048);this.sun.shadow.camera.left=-110;this.sun.shadow.camera.right=110;this.sun.shadow.camera.top=110;this.sun.shadow.camera.bottom=-110;this.sun.shadow.camera.near=5;this.sun.shadow.camera.far=240;this.sun.shadow.bias=-.0006;this.sun.shadow.normalBias=.12;this.scene.add(this.sun);
    const fill=this.fill=new THREE.DirectionalLight('#7acbff',1.2);fill.position.set(50,35,-50);this.scene.add(fill);
    this.addSky();this.dynamic=new THREE.Group();this.scene.add(this.dynamic);this.enemyModels=new Map();this.pickupModels=new Map();this.mapHazardModels=new Map();this.bombModels=new Map();this.hazardLabels=new Map();
    this.flightEffects=createFlightEffects();this.scene.add(this.flightEffects);
    this.assets=new GP01Assets();this.assets.preload();this.helicopter=this.assets.create('helicopter-niko',createHelicopter(PILOTS.niko.color));this.scene.add(this.helicopter);
    const shieldGeo=new THREE.SphereGeometry(4.4,24,14);this.shield=new THREE.Mesh(shieldGeo,new THREE.MeshBasicMaterial({color:'#88e9ff',transparent:true,opacity:.12,wireframe:true,depthWrite:false}));this.scene.add(this.shield);this.shield.visible=false;
    this.shadow=new THREE.Mesh(new THREE.CircleGeometry(4.8,32),new THREE.MeshBasicMaterial({color:'#020914',transparent:true,opacity:.3,depthWrite:false}));this.shadow.rotation.x=-Math.PI/2;this.scene.add(this.shadow);
    // One reusable progress arc surrounds the active deck without covering its survivor.
    this.winchArc = new THREE.Mesh(
      new THREE.RingGeometry(5.8, 6.5, 48, 1, Math.PI / 2),
      new THREE.MeshBasicMaterial({color: '#d3fff0', side: THREE.DoubleSide, depthWrite: false})
    );
    this.winchArc.rotation.x = -Math.PI / 2;
    this.winchArc.visible = false;
    this.scene.add(this.winchArc);
    this.winch=new THREE.Mesh(new THREE.CylinderGeometry(.085,.085,1,5),new THREE.MeshBasicMaterial({color:'#dae9cf'}));this.scene.add(this.winch);this.winch.visible=false;
    this.bulletMesh=new THREE.InstancedMesh(new THREE.BoxGeometry(.2,.2,1),new THREE.MeshBasicMaterial({color:'#ffffff'}),260);this.bulletMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);this.bulletMesh.frustumCulled=false;this.bulletMesh.count=0;this.scene.add(this.bulletMesh);
    this.particles=[];this.particleMesh=new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1,0),new THREE.MeshBasicMaterial({color:'#ffffff'}),360);this.particleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);this.particleMesh.frustumCulled=false;this.particleMesh.count=0;this.scene.add(this.particleMesh);
    this.raycaster=new THREE.Raycaster();this.aimPlane=new THREE.Plane(new THREE.Vector3(0,1,0),-18);this.screenPoint=new THREE.Vector2();
    this.radar=document.querySelector('#minimap');this.rctx=this.radar.getContext('2d');this.labelLayer=document.querySelector('#world-labels');
    this.loadWorld(MISSIONS[0]);this.setQuality(settings.quality==='low'||(settings.quality==='auto'&&globalThis.matchMedia?.('(pointer:coarse)').matches)?'low':'high');this.resize();
    this.onResize=()=>this.resize();window.addEventListener('resize',this.onResize);
  }
  addSky(){
    const geo=new THREE.SphereGeometry(550,24,12);const mat=new THREE.ShaderMaterial({side:THREE.BackSide,depthWrite:false,uniforms:{top:{value:new THREE.Color('#07111e')},bottom:{value:new THREE.Color('#294762')}},vertexShader:'varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'varying vec3 p;uniform vec3 top;uniform vec3 bottom;void main(){float h=clamp(normalize(p).y*1.8,0.,1.);gl_FragColor=vec4(mix(bottom,top,h),1.);}'});this.scene.add(new THREE.Mesh(geo,mat));
    this.skyMaterial=mat;
    const moon=new THREE.Mesh(new THREE.SphereGeometry(7,20,16),new THREE.MeshBasicMaterial({color:'#ffd9a8'}));moon.position.set(-130,120,-260);this.scene.add(moon);this.moon=moon;
    const positions=[];for(let i=0;i<200;i++){const angle=i*2.399;const y=70+(i*31%230);positions.push(Math.cos(angle)*380,y,Math.sin(angle)*380);}const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));this.stars=new THREE.Points(g,new THREE.PointsMaterial({color:'#a6d4ec',size:.55,sizeAttenuation:true,transparent:true,opacity:.55}));this.scene.add(this.stars);
  }
  setQuality(level='high'){
    this.qualityLevel=level==='low'?'low':'high';const budget=getRenderQuality(this.qualityLevel);
    this.renderSettings.quality=this.qualityLevel;
    this.renderer.setPixelRatio(this.compatibility?budget.compatibilityPixelRatio:Math.min(globalThis.devicePixelRatio||1,budget.pixelRatio));
    const shadows=budget.shadows&&!this.compatibility;this.renderer.shadowMap.enabled=shadows;this.sun.castShadow=shadows;
    if(!shadows){this.sun.shadow.map?.dispose();this.sun.shadow.map=null;this.sun.shadow.mapPass?.dispose();this.sun.shadow.mapPass=null;}else this.sun.shadow.needsUpdate=true;
    if(this.helicopter?.userData.light)this.helicopter.userData.light.visible=shadows;
    if(this.particles.length>budget.particleLimit)this.particles.splice(0,this.particles.length-budget.particleLimit);
    this.resize();return this.qualityLevel;
  }
  resize(){this.width=innerWidth;this.height=innerHeight;this.camera.aspect=this.width/this.height;this.camera.updateProjectionMatrix();this.renderer.setSize(this.width,this.height,false);}
  clearMissionModels(){
    disposeModel(this.wingmate);this.wingmate=null;
    disposeModel(this.signalMarker);this.signalMarker=null;
    disposeModel(this.bossSignal);this.bossSignal=null;
    this.surfacePolish?.userData.dispose();this.surfacePolish=null;disposeModel(this.atmosphere);this.atmosphere=null;this.flightEffects?.userData.reset();
    for(const map of [this.enemyModels,this.pickupModels,this.mapHazardModels,this.bombModels]){map?.forEach(disposeModel);map?.clear();}
    this.rescueModels?.forEach(m=>{disposeModel(m.beacon);disposeModel(m.person);disposeModel(m.skyhook);disposeModel(m.vehicle);disposeModel(m.lock);});this.rescueModels=[];
    disposeModel(this.baseBeacon);this.baseBeacon=null;this.hazardLabels?.clear();this.particles=[];
    if(this.particleMesh)this.particleMesh.count=0;if(this.bulletMesh)this.bulletMesh.count=0;
  }
  loadWorld(mission){
    this.clearMissionModels();this.mission=mission;
    const winter=mission.weather?.kind==='snow',rescueColor=winter?'#24765d':'#aaf6d0';
    this.world?.dispose();this.world=createWorld(this.scene,mission);this.surfacePolish=createSurfacePolish(this.world,mission,{compatibility:this.compatibility});this.scene.add(this.surfacePolish);this.currentMission=mission.index;this.flightEffects?.userData.setWorld(mission,this.world);
    this.atmosphere=createAtmosphere(mission,{compatibility:this.compatibility});this.scene.add(this.atmosphere);
    for(const m of this.enemyModels.values())disposeModel(m);for(const m of this.pickupModels.values())disposeModel(m);this.enemyModels.clear();this.pickupModels.clear();
    this.rescueModels?.forEach(m=>{disposeModel(m.beacon);disposeModel(m.person);disposeModel(m.skyhook);});
    this.rescueModels=mission.sites.map((site,i)=>{
      const beacon=createBeacon(rescueColor,5.5);beacon.position.set(site.x,site.y+.2,site.z);this.dynamic.add(beacon);
      const person=createSurvivor();person.position.set(site.x,site.y+.3,site.z);this.dynamic.add(person);
      const vehicle=site.platform?createRescuePlatform(site.platform.type):null;
      if(vehicle){vehicle.position.set(site.x,site.y,site.z);vehicle.userData.trackAngle=trackHeading(site);vehicle.rotation.y=-vehicle.userData.trackAngle;this.dynamic.add(vehicle);}
      const skyhook=new THREE.Group();
      const ring=new THREE.Mesh(new THREE.TorusGeometry(8.4,winter?.17:.12,5,36),new THREE.MeshBasicMaterial({color:winter?'#1d755f':'#aff8d2'}));skyhook.add(ring);
      const mark=new THREE.Mesh(new THREE.OctahedronGeometry(.75,0),new THREE.MeshBasicMaterial({color:winter?'#1e624c':'#e1ffed'}));mark.position.y=10.5;skyhook.add(mark);skyhook.userData.mark=mark;
      const tether=new THREE.Mesh(new THREE.CylinderGeometry(.04,.04,1,4),new THREE.MeshBasicMaterial({color:winter?'#38967c':'#b7e5da',transparent:true,opacity:.6}));tether.position.y=-(18-site.y)/2;tether.scale.y=Math.max(1,18-site.y);skyhook.add(tether);skyhook.userData.tether=tether;
      skyhook.position.set(site.x,18,site.z);skyhook.visible=false;this.dynamic.add(skyhook);
      const lock=createRescueLock();this.dynamic.add(lock);
      const markerMaterials=[];for(const model of [beacon,skyhook])model.traverse(o=>{if(o.material?.color)markerMaterials.push({material:o.material,color:o.material.color.clone()});});
      return {beacon,person,skyhook,vehicle,lock,markerMaterials,locked:false,site,i};
    });
    if(this.baseBeacon)disposeModel(this.baseBeacon);this.baseBeacon=createBeacon(winter?'#3d6f9f':'#a9d9ff',7.5);this.baseBeacon.position.set(mission.base.x,mission.base.y+.2,mission.base.z);this.dynamic.add(this.baseBeacon);
    for(const [i,d] of (mission.mapHazards??[]).entries()){const id=d.id??`map-${mission.index}-${i}`,model=createMapHazard(d);model.userData.descriptor=d;model.userData.update(initialHazard(d),0,this.settings.reduceMotion);this.mapHazardModels.set(id,model);this.dynamic.add(model);}
    this.labelLayer.innerHTML=mission.sites.map((_,i)=>`<div class="world-label" data-label="${i}"><b>＋</b> RESCUE ${String(i+1).padStart(2,'0')}</div>`).join('')+'<div class="world-label home" data-label="home"><b>H</b> HOME BASE</div>'+(mission.mapHazards??[]).map((d,i)=>`<div class="world-label" data-map-hazard="${d.id??`map-${mission.index}-${i}`}" style="color:#ffcc8d;border-color:#ffbd7560" hidden></div>`).join('');
    this.labels=[...this.labelLayer.querySelectorAll('[data-label]')];this.hazardLabels=new Map([...this.labelLayer.querySelectorAll('[data-map-hazard]')].map(label=>[label.dataset.mapHazard,label]));this.particles=[];
    const palettes={harbor:['#101c31','#273a55','#ffbf91',1.04],canal:['#101e35','#14283e','#afc6ff',1.28],islands:['#182439','#1b3045','#c5b8ea',1.25],canyon:['#849fa7','#a5a4a0','#ffdeae',1.15],snow:['#23394c','#8095a7','#dceaff',1.07],citadel:['#374650','#7d8585','#ffe1b2',1.3],rain:['#152b38','#4c6975','#bdd7e1',1.02],wildfire:['#302430','#825c51','#ffbe91',1.07],glacier:['#203b51','#7891a1','#e1f6ff',1.16],volcano:['#281c2c','#62413e','#ffb795',1.15]};
    const [background,fog,sun,exposure]=palettes[mission.mapKind]||palettes.harbor;this.scene.background.set(background);this.scene.fog.color.set(fog);this.sun.color.set(sun);this.renderer.toneMappingExposure=exposure;
    const canyon=mission.mapKind==='canyon';
    this.hemisphere.intensity=canyon?1.55:2.2;
    this.fill.intensity=canyon?.80:1.2;
    this.sun.position.set(canyon?-103:-65,canyon?67:100,canyon?30:45);
    const sky={harbor:['#0b1428','#354358',.4],canyon:['#5d879b','#d0bfa7',0],snow:['#21394e','#97b3bf',.08],citadel:['#27374f','#b89985',.08],rain:['#172738','#536b76',0],wildfire:['#342a39','#99624b',0],glacier:['#17334c','#9bb8c5',.05],volcano:['#201528','#9b523d',0]}[mission.mapKind]||['#07111e','#294762',.55];
    this.scene.fog.density=mission.mapKind==='canyon'?.0045:mission.weather?.kind==='snow'?.0047:mission.weather?.kind==='rain'?.0046:.0038;
    this.scene.userData.backgroundPalette={skyTop:sky[0],skyBottom:sky[1],waterTop:mission.mapKind==='rain'?'#153342':'#102b40',waterBottom:mission.mapKind==='rain'?'#234a53':'#163b4b'};
    this.skyMaterial.uniforms.top.value.set(sky[0]);this.skyMaterial.uniforms.bottom.value.set(sky[1]);this.stars.material.opacity=sky[2];this.moon.material.color.set(mission.mapKind==='citadel'?'#ffe6b8':'#ffd9a8');
  }
  setAircraft(aircraft=this.selectedAircraft,pilot=this.selectedPilot){
    if(this.selectedAircraft===aircraft&&this.selectedPilot===pilot)return;
    this.selectedAircraft=aircraft;this.selectedPilot=pilot;disposeModel(this.helicopter);const fallback=aircraft==='airplane'?createAirplane(PILOTS[pilot].color):createHelicopter(PILOTS[pilot].color);this.helicopter=this.assets?this.assets.create(aircraft+'-'+pilot,fallback):fallback;this.scene.add(this.helicopter);this.flightEffects?.userData.reset();if(this.helicopter.userData.light)this.helicopter.userData.light.visible=getRenderQuality(this.qualityLevel).shadows&&!this.compatibility;
  }
  setPilot(pilot){this.setAircraft(this.selectedAircraft,pilot);}
  setGame(game){disposeModel(this.wingmate);this.wingmate=null;this.flightEffects?.userData.reset();this.game=game;this.menu=false;if(this.currentMission!==game.stage)this.loadWorld(game.mission);this.setAircraft(game.aircraft,game.pilot);game.setObstacles(this.world.obstacles);this.helicopter.position.set(game.player.x,game.player.y,game.player.z);this.camera.position.set(game.player.x,game.player.y+66,game.player.z+59);this.look.set(game.player.x,6,game.player.z-10);this.helicopter.scale.setScalar(1);this.helicopter.visible=true;this.shake=0;this.frozenTime=null;}
  setMenu(pilot,stage=0,aircraft=this.selectedAircraft){disposeModel(this.wingmate);this.wingmate=null;if(this.bossSignal)this.bossSignal.visible=false;this.flightEffects?.userData.reset();this.menu=true;this.game=null;this.setAircraft(aircraft,pilot);if(this.currentMission!==stage)this.loadWorld(MISSIONS[stage]);this.helicopter.visible=true;this.enemyModels.forEach(m=>m.visible=false);this.pickupModels.forEach(m=>m.visible=false);this.bombModels.forEach(m=>m.visible=false);this.labels.forEach(l=>l.hidden=true);this.hazardLabels.forEach(l=>l.hidden=true);this.shield.visible=false;this.winch.visible=false;this.winchArc.visible=false;this.bulletMesh.count=0;this.particles=[];this.shadow.visible=true;}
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
    return hit?{x:hit.x,z:hit.z}:null;
  }
  project(x,y,z){v.set(x,y,z).project(this.camera);return {x:(v.x*.5+.5)*this.width,y:(-.5*v.y+.5)*this.height,visible:v.z<1&&v.z>0};}
  burst({x,z,y=18,big=false},kind='explosion'){
    const budget=getRenderQuality(this.qualityLevel),baseCount=this.settings.reduceMotion?(kind==='rescue'?10:12):kind==='rescue'?30:big?65:28,count=Math.max(4,Math.round(baseCount*budget.burstScale));for(let i=0;i<count;i++){
      const a=Math.random()*Math.PI*2,speed=(big?18:10)*(.3+Math.random());const lifetime=.3+Math.random()*(big?1.3:.7);
      this.particles.push({x,y,z,vx:Math.cos(a)*speed,vy:kind==='rescue'?5+Math.random()*8:Math.random()*9-2,vz:Math.sin(a)*speed,life:lifetime,max:lifetime,size:kind==='rescue'?.18:.25+Math.random()*.6,color:kind==='rescue'?'#b0ffdb':kind==='hit'?'#ff654a':Math.random()>.4?'#ffbe63':'#ff7751'});
    }if(this.particles.length>budget.particleLimit)this.particles.splice(0,this.particles.length-budget.particleLimit);if(!this.settings.reduceMotion&&kind!=='rescue')this.shake=Math.max(this.shake,big?.65:.22);
  }
  event(e){
    if(e.type==='bossDown' && e.unlocked && this.game){
      for(const rescue of this.game.rescues){
        if(rescue.status==='waiting')this.burst({...rescue,y:this.game.pickupAltitude(rescue)},'rescue');
      }
    }
    if(e.type==='explosion'||e.type==='hit')this.burst(e,e.type);
    if(['shieldHit','rescue','pickup'].includes(e.type))this.burst({...e,y:e.y??this.game?.player.y??18},'rescue');
  }
  update(dt,time){
    if(this.disposed)return;
    time=this.menu?time:(this.game?.time??0);const simDt=this.menu||this.game?.state==='playing'?dt:0;const cameraDt=this.menu||this.game?.state==='briefing'?dt:simDt;this.time=time;this.world.update(simDt,time);this.surfacePolish?.userData.update(time,this.renderSettings);this.helicopter.userData.animate?.(time,this.settings.reduceMotion,this.game?.player.hitFlash||0);const p=this.game?.player;
    if(this.menu){
      const wide=this.width/this.height>1.2;const target=this.cameraTarget.set(wide?36:31,wide?42:49,wide?64:70);
      this.camera.position.lerp(target,1-Math.exp(-dt*3));this.look.lerp(this.lookTarget.set(wide?-1:0,wide?13:8,0),1-Math.exp(-dt*3));
      this.helicopter.position.set(wide?21:18,24+(this.settings.reduceMotion?0:Math.sin(time*1.2)*.35),9);
      if(this.helicopter.userData.visual)this.helicopter.userData.visual.rotation.set(0,0,0);this.helicopter.rotation.set(this.settings.reduceMotion?0:.035*Math.sin(time),-1.05+(this.settings.reduceMotion?0:Math.sin(time*.22)*.12),this.selectedAircraft==='airplane'?-.12:-.045);this.helicopter.scale.setScalar((wide?2.25:1.8)*(this.selectedAircraft==='airplane'?.9:1));
      this.shadow.position.set(this.helicopter.position.x,1.08,this.helicopter.position.z);this.shadow.scale.setScalar(2);this.shadow.material.opacity=.3;this.updateRescueModels(null,time);this.mapHazardModels.forEach(m=>m.userData.update(initialHazard(m.userData.descriptor),0,true));this.baseBeacon.visible=false;
    }else if(p){
      const portrait=this.width<this.height;
      const close=this.settings.camera==='close'||(this.settings.camera!=='overview'&&this.mission.mapKind==='canyon');
      const behind=close?(portrait?29:24):61, height=close?(portrait?14:7):(portrait?80:65);
      this.cameraTarget.set(p.x+p.vx*.18+(close?4.5:0),p.y+height,p.z+behind+p.vz*.1);
      this.lookTarget.set(p.x+p.vx*.24,p.y-(close ? .5 : 13),p.z-(close?13:8)+p.vz*.1);
      // Stay above any tall building between the aircraft and the chase camera.
      if(close)for(const obstacle of this.world.obstacles){
        const dz=obstacle.z-p.z;
        if(dz+obstacle.d*.5<0||dz-obstacle.d*.5>behind||Math.abs(obstacle.x-p.x)>obstacle.w*.5+3)continue;
        const fraction=Math.max(.2,Math.min(1,(dz-obstacle.d*.5)/behind));
        if(obstacle.h>p.y-1 && (obstacle.bottom??-Infinity)<this.cameraTarget.y)this.cameraTarget.y=Math.max(this.cameraTarget.y,p.y+(obstacle.h+2-p.y)/fraction);
      }
      this.camera.position.lerp(this.cameraTarget,1-Math.exp(-cameraDt*5));
      this.look.lerp(this.lookTarget,1-Math.exp(-cameraDt*7));
      const winchTarget=this.game.hoverTarget;
      this.helicopter.position.set(p.x,p.y,p.z);
      const localForward=p.vx*Math.sin(p.angle)-p.vz*Math.cos(p.angle),localSide=p.vx*Math.cos(p.angle)+p.vz*Math.sin(p.angle);
      const plane=this.game.aircraft==='airplane';
      const visual=this.helicopter.userData.visual;const pitch=(p.pitch??0)+(plane?-.025+((p.throttle||1)-1)*-.06:clamp(-localForward*.007,-.25,.25)),bank=plane?-(p.bank||0):clamp(-localSide*.009,-.3,.3);
      if(visual){this.helicopter.rotation.set(0,-p.angle,0);visual.rotation.set(pitch,0,bank,'YXZ');}else this.helicopter.rotation.set(pitch,-p.angle,bank,'YXZ');this.helicopter.scale.setScalar(1);
      this.helicopter.visible=true;
      const surface=this.game.altitudeLimits(p.x,p.z,p.y,0).surface;
      const separation=Math.max(0,p.y-surface);
      this.shadow.position.set(p.x,surface+.12,p.z);
      this.shadow.scale.setScalar(clamp(1.2-separation*.009,.55,1.2));
      this.shadow.material.opacity=clamp(.4-separation*.005,.06,.4);
      this.shield.visible=p.shield>0||p.invulnerable>0;this.shield.position.copy(this.helicopter.position);this.shield.rotation.y=this.settings.reduceMotion?0:time*.25;this.shield.material.opacity=p.shield>0?.1:.075;
      const activeLift = !plane && (winchTarget?.progress > 0 ? winchTarget : this.game.rescues.find(r => r.status === 'waiting' && r.progress > 0));
      this.winchArc.visible = !!activeLift;
      if (activeLift) {
        const rising = activeLift === winchTarget && Math.hypot(p.vx - activeLift.vx, p.vz - activeLift.vz) < 8;
        this.winchArc.material.color.set(rising ? '#d3fff0' : '#ffb278');
        this.winchArc.position.set(activeLift.x, activeLift.y + .45, activeLift.z);
        this.winchArc.geometry.setDrawRange(0, Math.ceil(activeLift.progress * 48) * 6);
      }
      this.winch.visible=!!winchTarget&&winchTarget.progress>0;
      if(this.winch.visible){const q=winchTarget.progress,startY=this.helicopter.position.y-.7,endX=lerp(winchTarget.x,p.x,q),endZ=lerp(winchTarget.z,p.z,q),endY=Math.min(startY-.1,winchTarget.y+1.7+q*(this.helicopter.position.y-winchTarget.y-2.5));v.set(endX-p.x,endY-startY,endZ-p.z);this.winch.position.set((p.x+endX)/2,(startY+endY)/2,(p.z+endZ)/2);this.winch.scale.y=v.length();this.winch.quaternion.setFromUnitVectors(up,v.normalize());}
      this.updateWingmate(time);
      this.updateRescueModels(p,time);
      this.baseBeacon.visible=true;this.baseBeacon.scale.setScalar(this.settings.reduceMotion?1:1+Math.sin(time*1.8)*.025);
      this.updateEntities(simDt,time);
    }
    if(this.helicopter.userData.rotor)this.helicopter.userData.rotor.rotation.y=time*(p?.boosting?72:54);
    if(this.helicopter.userData.tailRotor)this.helicopter.userData.tailRotor.rotation.x=time*70;
    if(this.helicopter.userData.propeller)this.helicopter.userData.propeller.rotation.z=time*(p?.boosting?100:72);
    this.shake=this.settings.reduceMotion?0:Math.max(0,this.shake-cameraDt*1.6);if(cameraDt>0)this.camera.lookAt(this.look);if(this.shake&&cameraDt>0){this.camera.position.x+=(Math.random()-.5)*this.shake;this.camera.position.y+=(Math.random()-.5)*this.shake;}
    this.camera.updateMatrixWorld();if(!this.menu&&p){this.updateLabels();this.drawRadar();}this.updateParticles(simDt);this.renderSettings.reduceMotion=!!this.settings.reduceMotion;this.flightEffects.userData.update(this.game,this.helicopter,time,simDt,this.renderSettings);this.atmosphere?.userData.update(time,this.menu?this.weatherCenter:p,this.renderSettings);this.renderer.render(this.scene,this.camera);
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
    const active=!this.menu&&contract?.type==='signal-sweep'&&contract.status==='active'&&!contract.progress;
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
      const site=game.rescues[contract.siteIndex];
      this.signalMarker.position.set(site.x,contract.height,site.z);
    }
  }
  updateRescueModels(player,time){
    this.updateSignalMarker();
    const plane=this.game?.aircraft==='airplane',reduced=this.settings.reduceMotion;
    this.rescueModels.forEach((m,i)=>{
      const r=this.game?.rescues[i]??m.site,waiting=!this.game||r.status==='waiting',locked=!!this.game?.isRescueLocked?.(r);
      if(m.locked!==locked){m.locked=locked;for(const entry of m.markerMaterials){if(locked)entry.material.color.set(this.mission.weather?.kind==='snow'?'#b36c24':'#ffc477');else entry.material.color.copy(entry.color);}}
      m.beacon.userData.diamond.visible=!locked;m.skyhook.userData.mark.visible=!locked;
      const ringY=this.game?.pickupAltitude(r)??18;
      m.lock.visible=!this.menu&&waiting&&locked;m.lock.position.set(r.x,plane?ringY:r.y+6.4,r.z);m.lock.quaternion.copy(this.camera.quaternion);m.lock.scale.setScalar(plane?1.5:1.2);
      const fixedTrack=m.site.platform?.type==='train'||(m.site.platform?.type==='convoy'&&!m.site.platform.loop),heading=fixedTrack?trackHeading(m.site):(r.angle??trackHeading(m.site));
      if(m.vehicle){m.vehicle.visible=true;m.vehicle.position.set(r.x,r.y,r.z);m.vehicle.rotation.y=-heading;m.vehicle.userData.update(r,time,reduced);}
      m.beacon.position.set(r.x,r.y+.2,r.z);m.beacon.visible=!this.menu&&waiting;m.beacon.scale.setScalar(reduced?1:1+Math.sin(time*2+i)*.025);
      const q=player&&!plane&&waiting?(r.progress??0):0;
      m.person.position.set(player?lerp(r.x,player.x,q):r.x,r.y+.3+q*(this.helicopter.position.y-r.y-2.5),player?lerp(r.z,player.z,q):r.z);m.person.visible=waiting;
      if(m.person.userData.arm)m.person.userData.arm.rotation.z=reduced?0:Math.sin(time*4+i)*.16;
      m.skyhook.position.set(r.x,ringY,r.z);m.skyhook.visible=!this.menu&&plane&&waiting;
      if(player&&m.skyhook.visible)m.skyhook.rotation.y=Math.atan2(player.x-r.x,player.z-r.z);
      const length=Math.max(.1,ringY-r.y);m.skyhook.userData.tether.scale.y=length;m.skyhook.userData.tether.position.y=-length/2;
    });
  }
  updateEntities(dt,time){
    const g=this.game;const existing=new Set();
    for(const e of g.enemies){if(e.dead)continue;existing.add(e.id);let mesh=this.enemyModels.get(e.id);if(mesh&&mesh.userData.enemyType!==e.type){disposeModel(mesh);mesh=null;}if(!mesh){mesh=e.type==='boss'&&this.assets?this.assets.create('boss-'+bossVisual(g.stage),createRoleEnemy(e.type)):createRoleEnemy(e.type);mesh.userData.baseScale=mesh.scale.x;this.enemyModels.set(e.id,mesh);this.dynamic.add(mesh);}
      mesh.visible=true;mesh.position.set(e.x,e.y+(this.settings.reduceMotion?0:Math.sin(time*2+e.id)*.16),e.z);mesh.rotation.y=-e.angle;
      mesh.rotation.z=this.settings.reduceMotion||e.type==='shield'?0:Math.sin(time+e.id)*.04;mesh.scale.setScalar(mesh.userData.baseScale*(e.flash>0&&e.type!=='shield'?1.05:1));
      if(mesh.userData.rotor)mesh.userData.rotor.rotation.y=time*45;
      if(mesh.userData.rotors)mesh.userData.rotors.forEach((r,i)=>r.rotation.y=time*(i%2?-50:50));
      mesh.userData.update?.(e,time,this.settings.reduceMotion);mesh.userData.animate?.(time,this.settings.reduceMotion,e.flash);
      mesh.traverse(o=>{if(o.userData?.warningLight&&o.material)o.material.color.set(e.warning>0?'#fff5c7':'#ff674b');});
    }
    for(const [id,m]of this.enemyModels)if(!existing.has(id)){disposeModel(m);this.enemyModels.delete(id);}
    const boss = g.boss;
    if (boss?.encounter && !this.bossSignal) {
      this.bossSignal = createBossSignal();
      this.dynamic.add(this.bossSignal);
    }
    this.bossSignal?.userData.update(boss);
    const itemIds=new Set();for(const item of g.pickups){itemIds.add(item.id);let m=this.pickupModels.get(item.id);if(!m){m=new THREE.Group();const gem=new THREE.Mesh(new THREE.OctahedronGeometry(1.3,0),new THREE.MeshStandardMaterial({color:item.kind==='repair'?'#a7f4d3':'#ffb175',emissive:item.kind==='repair'?'#50e5b0':'#ff8952',emissiveIntensity:.75,roughness:.3}));m.add(gem);const ring=new THREE.Mesh(new THREE.TorusGeometry(2.1,.035,4,24),new THREE.MeshBasicMaterial({color:item.kind==='repair'?'#a7f4d3':'#ffb175'}));ring.rotation.x=Math.PI/2;m.add(ring);this.pickupModels.set(item.id,m);this.dynamic.add(m);}m.position.set(item.x,(item.y??18)+(this.settings.reduceMotion?0:Math.sin(time*3+item.id)*.35),item.z);m.rotation.y=this.settings.reduceMotion?0:time*1.1;m.visible=this.settings.reduceMotion||item.life>4||Math.sin(time*6)>0;}
    for(const [id,m]of this.pickupModels)if(!itemIds.has(id)){disposeModel(m);this.pickupModels.delete(id);}
    let count=0;for(const s of g.shots){if(count>=260)break;dummy.position.set(s.x,s.y,s.z);dummy.rotation.set(s.pitch??0,-s.angle,0,'YXZ');dummy.scale.set(s.rocket?3:s.enemy?2.2:1,s.rocket?3:s.enemy?2:1,s.rocket?2.8:s.enemy?1.9:3.2);dummy.updateMatrix();this.bulletMesh.setMatrixAt(count,dummy.matrix);this.bulletMesh.setColorAt(count,color.set(s.enemy?'#ff9469':s.rocket?'#ffd49c':'#c9fff1'));count++;}
    this.bulletMesh.count=count;this.bulletMesh.instanceMatrix.needsUpdate=true;if(this.bulletMesh.instanceColor)this.bulletMesh.instanceColor.needsUpdate=true;
    const bombIds=new Set();for(const [i,h] of (g.hazards??[]).entries()){const id=h.id??i;bombIds.add(id);let m=this.bombModels.get(id);if(!m){m=createBombWarning();this.bombModels.set(id,m);this.dynamic.add(m);}m.visible=true;m.userData.update(h,time,this.settings.reduceMotion);}
    for(const [id,m]of this.bombModels)if(!bombIds.has(id)){disposeModel(m);this.bombModels.delete(id);}
    for(const [i,h] of (g.mapHazards??[]).entries()){const id=h.id??`map-${g.stage}-${i}`;let m=this.mapHazardModels.get(id);if(!m){m=createMapHazard(h);m.userData.descriptor=h;this.mapHazardModels.set(id,m);this.dynamic.add(m);}m.userData.update(h,time,this.settings.reduceMotion);}
  }

  updateParticles(dt){
    let count=0;for(let i=0;i<this.particles.length;i++){const p=this.particles[i];p.life-=dt;if(p.life<=0)continue;this.particles[count]=p;p.x+=p.vx*dt;p.y+=p.vy*dt;p.z+=p.vz*dt;p.vy-=dt*(p.gravity??6);dummy.position.set(p.x,p.y,p.z);dummy.rotation.set(p.life*3,p.x,p.z);dummy.scale.setScalar(p.size*Math.min(1,p.life*4));dummy.updateMatrix();this.particleMesh.setMatrixAt(count,dummy.matrix);color.set(p.color).multiplyScalar(.55+.45*p.life/p.max);this.particleMesh.setColorAt(count,color);count++;}
    this.particles.length=count;this.particleMesh.count=count;this.particleMesh.instanceMatrix.needsUpdate=true;if(this.particleMesh.instanceColor)this.particleMesh.instanceColor.needsUpdate=true;
  }
  updateLabels(){
    const g=this.game,bossHud=document.querySelector('#boss-hud'),bossClearance=bossHud&&!bossHud.hidden?bossHud.getBoundingClientRect().bottom+12:0;
    const signal=g.contract.type==='signal-sweep'&&g.contract.status==='active'&&!g.contract.progress?g.contract:null;
    this.labels.forEach((label,i)=>{const scanning=signal?.siteIndex===i;const home=i===g.rescues.length,r=home?g.mission.base:g.rescues[i];const pp=this.project(r.x,scanning?signal.height+2:home?(r.y||1)+4:g.aircraft==='airplane'?g.pickupAltitude(r)+11:(r.y||1)+4,r.z);const show=(home||r.status==='waiting')&&pp.visible&&pp.x>45&&pp.x<this.width-45&&pp.y>Math.max(145,bossClearance)&&pp.y<this.height-180;
      const locked=!home&&g.isRescueLocked(r),mode=g.aircraft+':'+(r.platform?.type??'roof')+':'+locked+':'+scanning;
      if(!home&&label.dataset.mode!==mode){label.dataset.mode=mode;label.classList.toggle('rescue-locked',locked);label.innerHTML=scanning&&!locked?`<b>⌁</b> SIGNAL ${signal.number} · ${signal.height} M`:locked?'<b>▣</b> LOCKED · DEFEAT BOSS':`<b>${g.aircraft==='airplane'?'◎':'＋'}</b> ${g.aircraft==='airplane'?'SKYHOOK':'RESCUE'} ${String(i+1).padStart(2,'0')}${r.platform?' · '+r.platform.type.toUpperCase():''}`;}
      label.hidden=!show;if(show)label.style.transform=`translate(${pp.x}px,${pp.y}px) translate(-50%,-100%)`;
    });
    this.hazardLabels.forEach(label=>label.hidden=true);
    for(const h of g.mapHazards??[]){const label=this.hazardLabels.get(h.id);if(!label||h.phase==='idle')continue;const point=this.project(h.x,(h.y??18)+(h.kind==='storm'?16:6),h.z);if(!point.visible||point.x<50||point.x>this.width-50||point.y<Math.max(170,bossClearance)||point.y>this.height-185)continue;const text=h.phase==='warning'?`${h.label} · ${Math.max(0,h.warningRemaining??0).toFixed(1)}s`:(h.activeLabel||(h.kind==='storm'?'LIGHTNING':h.label));if(label.textContent!==text)label.textContent=text;label.hidden=false;label.style.transform=`translate(${point.x}px,${point.y}px) translate(-50%,-100%)`;}
    const mobileWarning=this.width<=700&&document.querySelector('#hud')?.classList.contains('has-flight-warning'),toastVisible=document.querySelector('#toast')?.classList.contains('visible');
    const safeTop=Math.max(110,Math.min(Math.max(bossClearance,mobileWarning?(toastVisible?250:190):155),this.height-190));
    const target=g.target;const targetY=signal&&target.index===signal.siteIndex?signal.height:target.status==='waiting'&&g.aircraft==='airplane'?g.pickupAltitude(target):target.y;const pos=this.project(target.x,targetY,target.z),pointer=document.querySelector('#target-pointer');
    const outside=pos.x<80||pos.x>this.width-100||pos.y<safeTop+5||pos.y>this.height-185;
    pointer.classList.toggle('boss-target',target.type==='boss');pointer.classList.toggle('rescue-locked',g.isRescueLocked(target));
    pointer.hidden=!outside;if(outside){const x=clamp(pos.x,55,this.width-140),y=clamp(pos.y,safeTop,this.height-185);pointer.style.left=`${x}px`;pointer.style.top=`${y}px`;const angle=Math.atan2(pos.y-this.height/2,pos.x-this.width/2)+Math.PI/2;pointer.firstElementChild.style.transform=`rotate(${angle}rad)`;pointer.lastElementChild.textContent=`${target.type==='boss'?(g.mission.bossName||'BOSS').toUpperCase():g.finalRescueLocked?'RESCUE LOCKED':signal&&target.index===signal.siteIndex?'SIGNAL '+signal.number:g.rescuedCount===g.totalRescues?'HOME':g.aircraft==='airplane'?'SKYHOOK':'RESCUE'} · ${Math.round(dist(g.player,target))} M`;}
  }
  drawRadar(){
    const c=this.rctx,w=this.radar.width,h=this.radar.height,g=this.game;const X=x=>(x+113)/226*w,Z=z=>(z+95)/184*h;c.clearRect(0,0,w,h);c.fillStyle='#0d2535';
    const land=this.world.radarLand||[{x:0,z:-5,w:200,d:160}];for(const r of land)c.fillRect(X(r.x-r.w/2),Z(r.z-r.d/2),r.w/226*w,r.d/184*h);
    c.strokeStyle='#86c7d22c';c.lineWidth=1;
    for(const r of this.world.roads?.segments||[]){c.beginPath();c.moveTo(X(r.x1),Z(r.z1));c.lineTo(X(r.x2),Z(r.z2));c.stroke();}
    for(const b of this.world.obstacles){if(b.h>18){c.fillStyle='#a1bac43c';c.fillRect(X(b.x-b.w/2),Z(b.z-b.d/2),b.w/226*w,b.d/184*h);}}
    for(const hazard of g.mapHazards??[]){if(hazard.phase==='idle')continue;c.save();c.strokeStyle=hazard.phase==='active'?'#ffad82':'#ffd38a';c.fillStyle=c.strokeStyle;c.lineWidth=1.3;if(hazard.kind==='traffic'&&hazard.path?.length>1){c.globalAlpha=.4;c.beginPath();c.moveTo(X(hazard.path[0].x),Z(hazard.path[0].z));c.lineTo(X(hazard.path[1].x),Z(hazard.path[1].z));c.stroke();}c.globalAlpha=.65;c.beginPath();c.arc(X(hazard.x),Z(hazard.z),Math.max(2,hazard.r/226*w),0,Math.PI*2);c.stroke();c.globalAlpha=.09;c.fill();c.restore();}
    const base=g.mission.base;c.strokeStyle='#a5d7ff';c.strokeRect(X(base.x)-4,Z(base.z)-4,8,8);
    for(const r of g.rescues)if(r.status==='waiting'){const locked=g.isRescueLocked(r);c.fillStyle=locked?'#ffc477':'#b0f9d0';if(locked){c.strokeStyle='#ffc477';c.lineWidth=1.2;c.strokeRect(X(r.x)-3,Z(r.z)-4.5,6,4);c.fillRect(X(r.x)-4,Z(r.z)-1,8,6);}else{c.beginPath();c.arc(X(r.x),Z(r.z),3.1,0,Math.PI*2);c.fill();}if(r===g.target){c.strokeStyle=locked?'#ffc47788':'#b0f9d055';c.beginPath();c.arc(X(r.x),Z(r.z),6+(this.settings.reduceMotion?0:Math.sin(this.time*3)),0,Math.PI*2);c.stroke();}}
    for(const e of g.enemies){if(e.dead)continue;c.fillStyle=e.type==='boss'?'#ffb782':e.type==='shield'?'#96c9ff':e.type==='bomber'?'#f0c579':'#f68f72';c.beginPath();c.arc(X(e.x),Z(e.z),e.type==='boss'?4:1.8,0,Math.PI*2);c.fill();if(e===g.target){c.strokeStyle='#ffb782';c.beginPath();c.arc(X(e.x),Z(e.z),7,0,Math.PI*2);c.stroke();}}
    const p=g.player;c.save();c.translate(X(p.x),Z(p.z));c.rotate(p.angle);c.fillStyle='#ffffff';c.beginPath();c.moveTo(0,-5);c.lineTo(-3.5,4);c.lineTo(0,2);c.lineTo(3.5,4);c.closePath();c.fill();c.restore();
  }
  // Release old-generation GPU handles while WebGL is still lost. Keep CPU
  // geometry/material data and scene identity for Three's normal re-upload.
  // Disposing after restoration asks the new context to delete stale handles.
  prepareGraphicsRecovery(){
    if(this.disposed||!this.renderer.getContext?.()?.isContextLost?.())return false;
    if(this.graphicsSuspended)return true;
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
    geometries.forEach(g=>g.dispose());textures.forEach(t=>t.dispose());materials.forEach(m=>m.dispose());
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
    this.setQuality(this.qualityLevel);
    const stats=this.renderer.info.render,previousFrame=stats.frame;
    this.renderer.render(this.scene,this.camera);
    const error=gl.getError();
    if(error!==gl.NO_ERROR)throw new Error(`First restored draw reported WebGL error 0x${error.toString(16)}`);
    return !gl.isContextLost()&&stats.frame>previousFrame&&stats.calls>0;
  }
  dispose(){
    if(this.disposed)return;this.disposed=true;window.removeEventListener('resize',this.onResize);
    this.clearMissionModels();this.world?.dispose();this.world=null;disposeModel(this.flightEffects);this.flightEffects=null;disposeModel(this.helicopter);this.assets?.dispose();disposeModel(this.scene);this.scene.clear();this.renderer.dispose();this.labelLayer.innerHTML='';
  }

}
