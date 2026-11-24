import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { FlightGame } from '../src/game.js';
import { FlightView } from '../src/view.js';

function sortie(aircraft='helicopter', stage=3, accepted=true) {
  const game = new FlightGame({aircraft,stage});
  game.chooseSignalContract();
  if(accepted)game.acceptContract();
  game.start();
  return game;
}

function flyAt(game, site, height) {
  Object.assign(game.player,{x:site.x,y:height,z:site.z,vx:0,vy:0,vz:0});
  game.updateRescues(1.8);
}

test('signal sweep remains optional alongside the established mission contracts',()=>{
  for(const aircraft of ['helicopter','airplane']){
    for(const [stage,siteIndex] of [[3,1],[4,0]]){
      const skipped=sortie(aircraft,stage,false),site=skipped.rescues[siteIndex];
      assert.equal(skipped.contract.status,'skipped');
      flyAt(skipped,site,44);flyAt(skipped,site,skipped.pickupAltitude(site));
      assert.equal(skipped.score,700);
      const standard=new FlightGame({aircraft,stage});standard.acceptContract();
      assert.equal(standard.contract.type,stage===3?'perfect-platform':'clean-pair');
    }
  }
  const other=sortie('helicopter',0);
  assert.equal(other.signalOffer,null);
  assert.equal(other.contract.type,'clean-pair');
});

test('only the nominated roof and altitude register; a different pickup cannot cash the signal',()=>{
  for(const aircraft of ['helicopter','airplane']){
    const game=sortie(aircraft),site=game.rescues[1],other=game.rescues[2];
    flyAt(game,other,44);
    for(const h of [31,52])flyAt(game,site,h);
    assert.equal(game.contract.progress,0);
    flyAt(game,site,44);flyAt(game,site,44);
    assert.equal(game.contract.progress,1);
    assert.equal(game.rescuedCount,0);
    flyAt(game,other,game.pickupAltitude(other));
    assert.equal(game.contract.progress,1);
    assert.equal(game.score,1400);
    flyAt(game,site,game.pickupAltitude(site));flyAt(game,site,game.pickupAltitude(site));
    const events=game.drainEvents();
    assert.equal(events.filter(e=>e.type==='signalAcquired').length,1);
    assert.equal(events.filter(e=>e.type==='contractComplete').length,1);
    assert.equal(game.score,2400);assert.equal(game.contract.status,'complete');
  }
});

test('an early pickup rescues the survivor, and a lost aircraft must reacquire an unpaid signal',()=>{
  const early=sortie(),roof=early.rescues[1];
  flyAt(early,roof,18);flyAt(early,roof,44);
  assert.equal(early.rescuedCount,1);assert.equal(early.score,700);
  assert.equal(early.contract.status,'incomplete');
  const game=sortie(),site=game.rescues[1];
  flyAt(game,site,44);game.pause();flyAt(game,site,18);game.resume();
  assert.equal(game.contract.progress,1);
  game.player.invulnerable=0;game.damage(2000);
  assert.equal(game.contract.progress,0);
  assert.equal(game.contract.status,'active');
  const restarted=sortie('helicopter',3,false);
  assert.equal(restarted.contract.progress,0);assert.equal(restarted.contract.status,'skipped');
});

test('an acquired signal never bypasses the named boss at the final survivor',()=>{
  for(const aircraft of ['helicopter','airplane']){
    const game=sortie(aircraft),site=game.rescues[1];
    flyAt(game,site,44);
    for(const r of game.rescues)if(r!==site){
      if(game.cabinFull)flyAt(game,game.mission.base,12);
      flyAt(game,r,game.pickupAltitude(r));
    }
    if(game.cabinFull)flyAt(game,game.mission.base,12);
    assert.ok(game.isRescueLocked(site));
    flyAt(game,site,18);
    assert.equal(site.status,'waiting');assert.equal(game.contract.progress,1);
    const boss=game.boss||game.spawnEnemy(30,30,'boss');game.hitEnemy(boss,boss.hp);
    flyAt(game,site,18);
    assert.equal(game.hotExtractionActive,true);
    flyAt(game,game.mission.base,12);
    assert.equal(game.state,'complete');assert.equal(game.contract.status,'complete');
    assert.equal(game.nextMission('armor').contract.status,'skipped');
  }
});

test('the amber marker is allocated once and retired with the mission',()=>{
  const game=sortie(),view={game,menu:false,dynamic:new THREE.Group()};
  const update=()=>FlightView.prototype.updateSignalMarker.call(view);
  update();const marker=view.signalMarker,site=game.rescues[1];
  assert.deepEqual(marker.position.toArray(),[site.x,44,site.z]);assert.equal(marker.visible,true);
  update();assert.equal(view.dynamic.children.length,1);
  flyAt(game,site,44);update();assert.equal(marker.visible,false);
  let count=0;for(const resource of [marker.geometry,marker.material])resource.addEventListener('dispose',()=>count++);
  FlightView.prototype.clearMissionModels.call(view);assert.equal(count,2);assert.equal(view.dynamic.children.length,0);
});
