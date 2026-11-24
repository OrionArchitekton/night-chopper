import test from 'node:test';
import assert from 'node:assert/strict';
import { FlightGame } from '../src/game.js';
import { cablePose, CABLE_PYLONS, FROSTLINE_CAR as car } from '../src/frostline-cable.js';
import { createFrostlineCable } from '../src/frostline-cable-visual.js';
import { crossesRescueWindow, rescueAltitudeRange } from '../src/altitude.js';

const setup = aircraft => {
  const game = new FlightGame({ aircraft, stage: 4 });
  game.enableCableRescue();
  return game;
};

test('Frostline offers one optional cabin, with unchanged stock roof, research train and contracts on a fresh sortie', () => {
  const stock = new FlightGame({stage:4});
  const custom = setup('helicopter');
  assert.equal(custom.totalRescues,7);
  assert.equal(custom.cableRescue.index,2);
  assert.equal(custom.rescues[1].platform.type,'train');
  assert.equal(stock.rescues[2].platform,undefined);
  assert.deepEqual(stock.rescues.filter(r=>r.index!==2),custom.rescues.filter(r=>r.index!==2));
  assert.deepEqual(stock.contract,custom.contract);
  assert.deepEqual(stock.signalOffer,custom.signalOffer);
  stock.start();stock.enableCableRescue();
  assert.equal(stock.cableRescue,undefined);
  custom.enableCableRescue();custom.setObstacles(custom.obstacles);
  assert.equal(custom.obstacles.filter(o=>CABLE_PYLONS.includes(o)).length,2);
  const harbor=new FlightGame();harbor.enableCableRescue();assert.equal(harbor.cableRescue,undefined);
});

test('the car dwells at each station, climbs and descends smoothly, and follows simulation time through pause', () => {
  assert.equal(cablePose(3).y,13);
  const mid=cablePose(14);assert.equal(mid.y,24.5);assert.ok(mid.vy>0&&mid.vz<0);
  assert.equal(cablePose(25).y,36);
  assert.ok(cablePose(36).vy<0&&cablePose(36).vz>0);
  assert.deepEqual(cablePose(44),cablePose(0));
  const g=setup('helicopter');g.start();for(let i=0;i<158;i++)g.tick(.05,{});
  const before={...g.cableRescue};g.pause();g.tick(.05,{});assert.deepEqual(g.cableRescue,before);
  g.resume();g.tick(.05,{});assert.ok(g.cableRescue.y>before.y);
  const model=createFrostlineCable();assert.equal(model.children.length,2);
  assert.ok(model.userData.cabin.geometry.attributes.position.count>0);
});

test('at each height the aircraft can occupy the space below and above the cabin, and the swept window follows its roof',()=>{
  const g=setup('airplane');const s=g.cableRescue;
  for(const time of [0,10,15,25,32]){
    g.time=time;g.updateMovingRescues();
    assert.equal(g.isBlocked(s.x,s.z,1,s.y-1),true);
    assert.equal(g.isBlocked(s.x,s.z,1,s.y-car.depth-3),false);
    assert.equal(g.isBlocked(s.x,s.z,1,s.y+3),false);
    for(const p of CABLE_PYLONS)assert.equal(g.isBlocked(p.x,p.z,1,p.h-1),true);
  }
  Object.assign(s,{previousY:20,y:29,previousZ:s.z,previousX:s.x});
  const range=rescueAltitudeRange(s,true),start={x:s.x-8,z:s.z,y:28};
  assert.ok(crossesRescueWindow(start,{x:s.x+8,z:s.z,y:37},s,range,4));
  assert.equal(crossesRescueWindow({...start,y:10},{x:s.x+8,z:s.z,y:12},s,range,4),false);
});

test('the final cabin rider stays locked, then uses ordinary winch or skyhook and completes the mission exactly once',()=>{
  for(const craft of ['helicopter','airplane']){
    const g=setup(craft),s=g.cableRescue;g.start();g.time=23;g.updateMovingRescues();
    for(const r of g.rescues)if(r!==s)r.status='aboard';
    Object.assign(g.player,{x:s.x,z:s.z,y:g.pickupAltitude(s),vx:0,vy:0,vz:0});
    for(let i=0;i<150;i++)g.updateRescues(1/60);
    assert.equal(s.status,'waiting');assert.equal(s.progress,0);
    assert.ok(g.finalRescueLocked);
    g.bossDefeated=true;
    for(let i=0;i<200;i++)g.updateRescues(1/60);
    if(g.state==='playing'){
      Object.assign(g.player,{x:g.mission.base.x,y:12,z:g.mission.base.z,vx:0,vy:0,vz:0});
      for(let i=0;i<150&&g.state==='playing';i++)g.updateRescues(1/60);
    }
    const events=g.drainEvents();
    assert.equal(g.state,'complete');assert.equal(g.rescuedCount,7);
    assert.equal(events.filter(e=>e.type==='rescue').length,1);
    assert.equal(events.filter(e=>e.type==='complete').length,1);
  }
});
