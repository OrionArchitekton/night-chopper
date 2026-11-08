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

test('quality tiers preserve Auto preference and release disabled shadow buffers',()=>{
  const settings={quality:'auto',reduceMotion:true},ratios=[],released=[];
  const view={settings,qualityLevel:'high',renderSettings:{quality:'high',reduceMotion:true},compatibility:false,
    renderer:{setPixelRatio:r=>ratios.push(r),shadowMap:{}},sun:{castShadow:true,shadow:{map:{dispose:()=>released.push('map')},mapPass:{dispose:()=>released.push('pass')}}},
    helicopter:{userData:{light:{visible:true}}},particles:Array.from({length:300},()=>({})),resize(){}};
  assert.equal(FlightView.prototype.setQuality.call(view,'low'),'low');
  assert.equal(settings.quality,'auto');assert.equal(view.qualityLevel,'low');assert.equal(view.renderSettings.quality,'low');
  assert.equal(view.renderer.shadowMap.enabled,false);assert.equal(view.helicopter.userData.light.visible,false);assert.equal(view.particles.length,128);
  FlightView.prototype.setQuality.call(view,'low');assert.deepEqual(released,['map','pass'],'repeated Performance selection must not dispose old maps twice');
  FlightView.prototype.setQuality.call(view,'high');assert.equal(settings.quality,'auto');assert.ok(ratios.at(-1)>ratios[0]);assert.equal(view.renderer.shadowMap.enabled,true);assert.equal(view.sun.shadow.needsUpdate,true);
  assert.equal(view.helicopter.userData.light.visible,true);
});

test('graphics recovery waits for the context and reattaches the same paused game',()=>{
  const game={state:'paused',player:{hp:71},rescuedCount:3},calls=[],mission={index:4};let lost=true;
  const view={game,menu:false,mission,qualityLevel:'low',settings:{quality:'auto'},sun:{shadow:{}},
    renderer:{getContext:()=>({isContextLost:()=>lost}),resetState:()=>calls.push('reset')},
    loadWorld:m=>{assert.equal(m,mission);calls.push('world');},setQuality:q=>{assert.equal(q,'low');calls.push('quality');},
    setGame:g=>{assert.equal(g,game);calls.push('game');},setMenu(){throw Error('recovery must keep the active mission');}};
  assert.equal(FlightView.prototype.restoreGraphics.call(view),false);assert.deepEqual(calls,[]);
  lost=false;assert.equal(FlightView.prototype.restoreGraphics.call(view),true);assert.deepEqual(calls,['reset','world','quality','game']);
  assert.equal(game.state,'paused');assert.equal(game.player.hp,71);assert.equal(game.rescuedCount,3);assert.equal(view.settings.quality,'auto');
});
