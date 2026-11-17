import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { applyObjectLighting } from '../../src/mission-lighting.js';
import { GP01Assets } from '../../src/gp01-assets.js';
import { createOrdinaryAirframe } from '../../src/ordinary-airframes.js';
import { createSurvivor, poseSurvivor } from '../../src/rescue-crew.js';

// These factories and the three GLBs are also used by the playable build.
const subjects = [
  ['shield','Shield escort','The broad saucer carries the shield emitters around its rim.'],
  ['drone','Lens scout','The smaller scout has a recessed sensor, a raised canopy and a rotating vent ring.'],
  ['chaser','Pursuit dart','A narrow airframe distinguishes the chaser on approach.'],
  ['bomber','Release carrier','The carrier lowers its bay during its bomb warning.'],
  ['interceptor','Fork-tail interceptor','Its lamps brighten as it warns and commits to a pass.'],
  ['boss-gunship','Gunship bosses','Harbor Warden, Ridgekeeper and Firebrand share this airframe.'],
  ['boss-interceptor','Interceptor bosses','Crosswind, Daybreak and Tempest share this airframe.'],
  ['boss-storm','Storm bosses','Blackout, Whiteout, Downpour and Borealis share this airframe.'],
  ['medic','Mara Vale','The Harbor medic wears a teal uniform and a marked vest.'],
  ['deck','Moving-deck passenger','The deck passenger uses a high-visibility life vest, helmet and signal glove.'],
  ['roof','Rooftop survivor','The survivor faces the incoming aircraft and braces during a winch pickup.']
];
const select = document.querySelector('#models');
const status = document.querySelector('#status');
for (const [id,label] of subjects) select.add(new Option(label,id));
const lighting = document.querySelector('#lighting');
const params = new URLSearchParams(location.search);
if (subjects.some(([id]) => id === params.get('model'))) select.value = params.get('model');
if ([...lighting.options].some(option => option.value === params.get('light'))) lighting.value = params.get('light');
async function start() {
  const canvas = document.querySelector('canvas');
  const renderer = new THREE.WebGLRenderer({canvas,antialias:true,alpha:true});
  renderer.setPixelRatio(Math.min(devicePixelRatio,2));
  renderer.setClearColor(0,0);
  renderer.toneMapping=THREE.ACESFilmicToneMapping;
  const scene=new THREE.Scene(), camera=new THREE.PerspectiveCamera(37,1,.01,250);
  const room=new RoomEnvironment(), prefilter=new THREE.PMREMGenerator(renderer);
  const reflection=prefilter.fromScene(room,.04);
  scene.environment=reflection.texture;
  room.dispose();prefilter.dispose();
  const hemisphere = new THREE.HemisphereLight(), sun = new THREE.DirectionalLight(), fill = new THREE.DirectionalLight();
  scene.add(hemisphere, sun, fill);
  const controls=new OrbitControls(camera,canvas);
  controls.enablePan=false;
  const cache = new GP01Assets();
  let current, key, detail=false, serial=0;
  const bounds=new THREE.Box3(), center=new THREE.Vector3(), size=new THREE.Vector3();
  function paint(){renderer.render(scene,camera);}
  const rig = {scene, renderer, hemisphere, sun, fill, assets: cache};
  function changeLight() {
    const profile = applyObjectLighting(rig, lighting.value);
    canvas.closest('.stage').style.background = `radial-gradient(ellipse at center, ${profile.haze}, ${profile.sky || '#233341'})`;
    canvas.dataset.light = lighting.value;
    paint();
  }
  lighting.addEventListener('change', changeLight);
  changeLight();
  controls.addEventListener('change',paint);
  function frame() {
    if(!current)return;
    renderer.setSize(canvas.clientWidth,canvas.clientHeight,false);
    camera.aspect=canvas.clientWidth/canvas.clientHeight;camera.updateProjectionMatrix();
    bounds.setFromObject(current);bounds.getCenter(center);bounds.getSize(size);
    const human=['medic','deck','roof'].includes(key);
    const span=Math.max(size.y,Math.max(size.z,size.x)/Math.min(camera.aspect,1));
    const distance=span*(human?1.75:1.57)/(detail?(human?2.5:1.55):1);
    if(detail&&human) center.y=bounds.min.y+size.y*.79;
    controls.target.copy(center);
    const direction=human?new THREE.Vector3(.33,.10,-1):new THREE.Vector3(.8,.65,-1);
    camera.position.copy(center).addScaledVector(direction.normalize(),distance);
    controls.minDistance=size.length()*.10;controls.maxDistance=size.length()*5;
    controls.update();paint();
  }
  function toggleDetail(value) {
    detail=value; document.querySelector('#zoom').textContent=detail?'Whole model':'Detail view';
    frame();
  }
  async function show() {
    const token=++serial;
    key=select.value;
    status.textContent='Loading model…';
    current?.userData.dispose();current=null;
    let model;
    if(key.startsWith('boss-')){
      model=cache.create(key,new THREE.Group());
      const loaded=await model.userData.ready;
      if(token!==serial){model.userData.dispose();return;}
      if(!loaded){model.userData.dispose();throw Error('Boss model could not load.');}
      model.userData.animate(.24,true);
    }else if(['medic','roof','deck'].includes(key)){
      model=createSurvivor(key==='deck',{medic:key==='medic',variant:key==='medic'?0:key==='deck'?2:1});
      poseSurvivor(model,null,{x:0,z:0,progress:0},false,true,0,0);
    }else{
      model=createOrdinaryAirframe(key);
      model.userData.update({id:1},.4,true,[]);
    }
    scene.add(model);current=model;
    document.querySelector('#caption').textContent=subjects.find(([id])=>id===key)[2];
    status.textContent='';
    toggleDetail(false);
    canvas.dataset.model=key;
  }
  function report(error){status.textContent=error.message;}
  select.addEventListener('change',()=>show().catch(report));
  document.querySelector('#reset').onclick=()=>toggleDetail(false);
  document.querySelector('#zoom').onclick=()=>toggleDetail(!detail);
  document.querySelector('#rotate').onclick=()=>{
    camera.position.sub(controls.target).applyAxisAngle(new THREE.Vector3(0,1,0),Math.PI/6).add(controls.target);
    controls.update();paint();
  };
  new ResizeObserver(frame).observe(canvas);
  await show();
}
start().catch(()=>{status.textContent='A WebGL 2 browser is required to inspect the models. The playable game also offers a Canvas fallback.';});
