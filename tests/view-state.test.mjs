import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { FlightGame } from '../src/game.js';
import { FlightView } from '../src/view.js';

test('changing aircraft initializes its visible altitude before a paused or briefing frame', () => {
  for (const aircraft of ['airplane', 'helicopter']) {
    const game = new FlightGame({ aircraft, stage: 1, pilot: 'kyrie' });
    const old = new THREE.Group(), scene = new THREE.Scene(); scene.add(old);
    const view = {
      currentMission: 1, selectedAircraft: aircraft === 'airplane' ? 'helicopter' : 'airplane', selectedPilot: 'niko',
      helicopter: old, scene, world: { obstacles: [] }, camera: new THREE.PerspectiveCamera(), look: new THREE.Vector3(),
      setAircraft: FlightView.prototype.setAircraft
    };
    FlightView.prototype.setGame.call(view, game);
    assert.equal(game.state, 'briefing', 'the regression happens before the simulation starts');
    assert.notEqual(view.helicopter, old);
    assert.deepEqual(view.helicopter.position.toArray(), [game.player.x, game.player.y, game.player.z]);
    assert.equal(view.helicopter.visible, true);
    assert.equal(view.helicopter.scale.x, 1);
    assert.equal(scene.children.length, 1);
    view.helicopter.userData.dispose();
    assert.equal(scene.children.length, 0);
  }
});

test('quality tiers preserve Auto preference and release disabled shadow and reflection targets',()=>{
  const settings={quality:'auto',reduceMotion:true},ratios=[],released=[];
  const water=new THREE.Mesh(new THREE.PlaneGeometry(100,100),new THREE.ShaderMaterial({uniforms:{
    uReflectionMap:{value:null},uReflectionMatrix:{value:new THREE.Matrix4()},uReflectionStrength:{value:0}
  }}));
  water.name='Animated open water';
  const group=new THREE.Group();group.add(water);
  const view={settings,qualityLevel:'high',qualityTier:'high',renderSettings:{quality:'high',reduceMotion:true},compatibility:false,isSoftwareGl:false,
    world:{group},width:1440,height:900,updateWaterReflection:FlightView.prototype.updateWaterReflection,
    renderer:{setPixelRatio:r=>ratios.push(r),shadowMap:{}},sun:{castShadow:true,shadow:{map:{dispose:()=>released.push('map')},mapPass:{dispose:()=>released.push('pass')}}},
    helicopter:{userData:{light:{visible:true}}},particles:Array.from({length:300},()=>({})),resize(){}};
  view.updateWaterReflection();
  const initialReflection=view.waterReflection;
  let reflectionReleases=0;
  initialReflection.target.addEventListener('dispose',()=>reflectionReleases++);
  assert.equal(FlightView.prototype.setQuality.call(view,'low'),'low');
  assert.equal(settings.quality,'auto');assert.equal(view.qualityLevel,'low');assert.equal(view.renderSettings.quality,'low');
  assert.equal(view.renderer.shadowMap.enabled,false);assert.equal(view.helicopter.userData.light.visible,false);assert.equal(view.particles.length,128);
  assert.equal(view.waterReflection,null);assert.equal(water.material.uniforms.uReflectionMap.value,null);
  assert.equal(reflectionReleases,1,'Performance releases the extra reflected-scene target');
  FlightView.prototype.setQuality.call(view,'low');assert.deepEqual(released,['map','pass'],'repeated Performance selection must not dispose old maps twice');
  assert.equal(reflectionReleases,1,'repeated Performance selection does not release the target twice');
  FlightView.prototype.setQuality.call(view,'high');assert.equal(settings.quality,'auto');assert.ok(ratios.at(-1)>ratios[0]);assert.equal(view.renderer.shadowMap.enabled,true);assert.equal(view.sun.shadow.needsUpdate,true);
  assert.equal(view.helicopter.userData.light.visible,true);
  assert.ok(view.waterReflection);assert.notEqual(view.waterReflection,initialReflection);
  assert.equal(view.waterReflection.target.width,512);assert.equal(view.waterReflection.target.height,320);
  assert.equal(water.material.uniforms.uReflectionMap.value,view.waterReflection.target.texture);
  for(const tier of ['medium','reduced']){
    FlightView.prototype.setQuality.call(view,tier);
    assert.equal(view.waterReflection,null,`${tier} drops the reflected scene before falling all the way to Performance`);
    assert.equal(settings.quality,'auto');assert.equal(view.qualityTier,tier);
    FlightView.prototype.setQuality.call(view,'high');assert.ok(view.waterReflection);
  }
  view.waterReflection.dispose();water.geometry.dispose();water.material.dispose();
});

// Minimal renderer contract for the first real draw after a context reset.
function recoveryRenderer(isContextLost, draw=()=>{}){
  const gl={isContextLost,NO_ERROR:0,getError:()=>0},stats={frame:0,calls:0};
  return {getContext:()=>gl,resetState(){},info:{render:stats},
    render(scene,camera){draw(scene,camera);stats.frame++;stats.calls=1;}};
}

test('graphics recovery waits for the context and retains the same paused game and scene',()=>{
  const game={state:'paused',player:{hp:71},rescuedCount:3},calls=[],mission={index:4};let lost=true;
  const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera();
  const renderer=recoveryRenderer(()=>lost,(s,c)=>{assert.equal(s,scene);assert.equal(c,camera);calls.push('draw');});
  renderer.resetState=()=>calls.push('reset');
  const view={game,scene,camera,renderer,menu:false,mission,qualityLevel:'low',settings:{quality:'auto'},sun:{shadow:{}},
    loadWorld(){throw Error('restoration must not dispose old-generation handles or rebuild the scene');},setQuality:q=>{assert.equal(q,'low');calls.push('quality');},
    setGame(){throw Error('recovery must retain the live game');},setMenu(){throw Error('recovery must keep the active mission');}};
  assert.equal(FlightView.prototype.restoreGraphics.call(view),false);assert.deepEqual(calls,[]);
  lost=false;assert.equal(FlightView.prototype.restoreGraphics.call(view),true);assert.deepEqual(calls,['reset','quality','draw']);assert.equal(view.game,game);assert.equal(view.mission,mission);
  assert.equal(game.state,'paused');assert.equal(game.player.hp,71);assert.equal(game.rescuedCount,3);assert.equal(view.settings.quality,'auto');
});

test('lost-context cleanup releases each shared GPU allocation before restoration without removing CPU scene data',()=>{
  const scene=new THREE.Scene(),geometry=new THREE.BoxGeometry(),texture=new THREE.Texture();
  const material=new THREE.MeshStandardMaterial({map:texture});
  const mesh=new THREE.Mesh(geometry,material),instances=new THREE.InstancedMesh(geometry,material,2);
  const shader=new THREE.ShaderMaterial({uniforms:{shared:{value:texture}}});
  const shaderMesh=new THREE.Mesh(geometry,shader);scene.add(mesh,instances,shaderMesh);
  const game={state:'paused',player:{hp:62},rescuedCount:2};let lost=false,generation=1;
  const releases=[],shadow={map:{dispose(){assert.ok(lost);releases.push('shadow');}},mapPass:null};
  const view={scene,game,sun:{shadow},qualityLevel:'high',
    renderer:{...recoveryRenderer(()=>lost),renderLists:{dispose(){assert.ok(lost);releases.push('lists');}}},
    setQuality(){assert.equal(shadow.map,null);},loadWorld(){throw Error('must retain scene');}};
  function allocate(object,name){const allocated=generation;function release(){
    assert.ok(lost||generation===allocated,'deleting a handle from a previous context is invalid');
    releases.push(name);object.removeEventListener('dispose',release);
  }object.addEventListener('dispose',release);}
  for(const [o,name]of [[geometry,'geometry'],[material,'material'],[shader,'shader'],[texture,'texture'],[instances,'instances']])allocate(o,name);
  assert.equal(FlightView.prototype.prepareGraphicsRecovery.call(view),false);assert.deepEqual(releases,[]);
  lost=true;assert.equal(FlightView.prototype.prepareGraphicsRecovery.call(view),true);
  const count=releases.length;assert.equal(count,7);assert.equal(new Set(releases).size,7);
  assert.equal(FlightView.prototype.prepareGraphicsRecovery.call(view),true);assert.equal(releases.length,count);
  lost=false;generation++;
  assert.equal(FlightView.prototype.restoreGraphics.call(view),true);assert.equal(releases.length,count);
  assert.deepEqual(scene.children,[mesh,instances,shaderMesh]);assert.equal(mesh.geometry,geometry);assert.equal(material.map,texture);
  assert.equal(view.game,game);assert.equal(game.state,'paused');assert.equal(game.player.hp,62);assert.equal(game.rescuedCount,2);
  // A later upload registers only current-generation handles; a second cycle is safe.
  allocate(geometry,'geometry-2');lost=true;FlightView.prototype.prepareGraphicsRecovery.call(view);
  assert.equal(releases.filter(x=>x==='geometry-2').length,1);
  lost=false;generation++;FlightView.prototype.restoreGraphics.call(view);geometry.dispose();
});

test('cursor aiming picks the nearer aircraft along a 3D sightline and otherwise follows pilot height', () => {
  const camera = new THREE.PerspectiveCamera(47, 1, .2, 700);
  camera.position.set(0, 60, 60);
  camera.lookAt(0, 30, 0);
  camera.updateMatrixWorld();
  const far = { id: 1, x: 0, y: 25, z: -10, r: 2 };
  const near = { id: 2, x: 0, y: 35, z: 10, r: 2 };
  const view = {
    camera, width: 800, height: 800, screenPoint: new THREE.Vector2(),
    raycaster: new THREE.Raycaster(), aimPlane: new THREE.Plane(new THREE.Vector3(0, 1, 0)),
    game: { player: { y: 20 }, enemies: [far, near] }
  };
  const aim = () => FlightView.prototype.aimAt.call(view, 400, 400);
  assert.deepEqual(aim(), { id: 2, x: 0, y: 35, z: 10 });
  near.dead = true;
  assert.equal(aim().id, 1);
  far.dead = true;
  assert.ok(Math.abs(aim().z + 20) < .001);
  view.game.player.y = 40;
  assert.ok(Math.abs(aim().z - 20) < .001);
});
