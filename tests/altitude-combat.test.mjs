import assert from 'node:assert/strict';
import test from 'node:test';
import { FlightGame } from '../src/game.js';

function flight(options) {
  const game = new FlightGame(options);
  game.enemies = [];
  game.start();
  Object.assign(game.player, { x: 0, y: 18, z: 0, invulnerable: 0 });
  return game;
}

function flyShots(game, seconds) {
  for (let i=0; i<Math.ceil(seconds*60); i++) game.updateShots(1/60);
}

test('a level shot can pass above and below aircraft in the same projected firing lane', () => {
  const g=flight();
  const low=g.spawnEnemy(0,-9), high=g.spawnEnemy(0,-14), aligned=g.spawnEnemy(0,-24);
  low.y=8; high.y=31;
  g.shoot(g.player,0);
  flyShots(g,.3);
  assert.equal(low.hp,low.maxHp);assert.equal(high.hp,high.maxHp);
  assert.equal(aligned.hp,aligned.maxHp-14);
});

test('manual pointing distinguishes overlapping targets by altitude, for guns and rockets', () => {
  for(const aircraft of ['helicopter','airplane']){
    const g=flight({aircraft});
    const lower=g.spawnEnemy(0,-26), upper=g.spawnEnemy(0,-30);
    upper.y=34;
    g.weapons(1/60,{firing:true,rocket:true,aimX:upper.x,aimY:upper.y,aimZ:upper.z});
    assert.ok(g.shots.every(s=>s.vy>0));
    assert.equal(g.shots.find(s=>s.rocket).homing,upper.id);
    flyShots(g,.7);
    assert.equal(lower.hp,lower.maxHp);assert.equal(upper.dead,true);
  }
});

test('vertical pursuit is rate limited and changes direction when an aircraft descends', () => {
  for(const stage of [0,4,9]){
    const g=flight({stage}), e=g.spawnEnemy(0,-29,'interceptor');
    g.player.y=50;
    for(let i=0;i<240;i++)g.updateEnemies(1/60);
    const top=e.y;
    assert.ok(top>37, `interceptor only reached ${top}`);
    g.player.y=8;
    g.updateEnemies(1/60);
    assert.ok(Math.abs(e.y-top)<.2);
    for(let i=0;i<240;i++)g.updateEnemies(1/60);
    assert.ok(e.y<top-16, `interceptor at ${e.y} after following the descent`);
  }
});

test('enemy fire tracks the player at elevation, then passes over a descending target', () => {
  for(const dodge of [false,true]){
    const g=flight({stage:1});g.player.z=30;g.player.y=40;
    const e=g.spawnEnemy(0,0,'interceptor');
    e.cd=0;
    g.updateEnemies(1/60);
    const shot=g.shots[0];assert.ok(shot.vy>0);
    if(dodge)g.player.y=16;
    flyShots(g,1.4);
    assert.equal(g.player.hp===g.player.maxHp,dodge);
  }
});

test('3D sweeps detect aircraft crossing a shot between simulation steps', () => {
  const g=flight();g.player.y=27;
  const previous={x:0,y:9,z:0};
  const enemy=g.spawnEnemy(0,-8.2);
  g.shoot(enemy,Math.PI,{enemy:true,speed:200,damage:10});
  g.updateShots(.05,previous);
  assert.ok(g.player.hp<g.player.maxHp);
});

test('rocket splash, contact, item collection and delayed warning spheres respect height', () => {
  const g=flight({stage:1}), center=g.spawnEnemy(0,-15), high=g.spawnEnemy(0,-15);
  high.y=39;
  g.shoot(g.player,0,{rocket:true,damage:95});
  flyShots(g,.2);
  assert.equal(center.dead,true);assert.equal(high.hp,high.maxHp);
  g.enemies=[high];Object.assign(high,{x:0,z:0});
  g.updateEnemies(1/60);
  assert.equal(g.player.hp,g.player.maxHp);
  g.pickups=[{x:0,y:39,z:0,kind:'rocket',life:20}];
  g.updatePickups(1/60);assert.equal(g.pickups.length,1);
  g.hazards=[{x:0,y:18,z:0,r:9,age:0,delay:1,life:2,kind:'boss',damage:28}];
  g.player.y=39;
  g.updateShots(1.1);assert.equal(g.player.hp,g.player.maxHp);
  g.updatePickups(1/60);assert.equal(g.pickups.length,0);
});

test('projectiles use the Ember Ridge canyon floor and the solid tops and undersides', () => {
  const g=flight({stage:3});
  g.player.y=-6;
  const e=g.spawnEnemy(0,-17);e.y=-6;
  g.shoot(g.player,0);flyShots(g,.2);
  assert.equal(e.hp,e.maxHp-14,'firing below sea level in the canyon');
  g.setObstacles([{x:0,z:-10,w:9,d:2,h:15,bottom:12}]);
  g.player.y=e.y=13;const hp=e.hp;
  g.shoot(g.player,0);flyShots(g,.2);assert.equal(e.hp,hp,'bridge deck blocks the shot');
  g.player.y=e.y=8;
  g.shoot(g.player,0);flyShots(g,.2);assert.equal(e.hp,hp-14,'shot passes under the bridge');
  g.setObstacles([]);g.player.y=e.y=-10;g.player.x=0;g.player.z=-23;e.z=-47;
  g.shoot(g.player,0);flyShots(g,.4);assert.equal(e.hp,hp-14,'far mesa wall stops a level shot');
});

test('one pointer sample tracks the selected moving aircraft while ticks catch up and drops an expired ID', () => {
  const g=flight({aircraft:'airplane'}), selected=g.spawnEnemy(0,-27), overlap=g.spawnEnemy(0,-27);
  selected.y=overlap.y=30;
  const input={rocket:true,firing:true,aimX:0,aimY:30,aimZ:-27,aimId:selected.id};
  selected.x=4;selected.y=36;
  g.weapons(1/60,input);
  const aimed=g.shots.find(s=>s.rocket);
  assert.equal(aimed.homing,selected.id);
  assert.ok(aimed.vx>0);assert.ok(aimed.pitch>.55);
  selected.dead=true;
  g.player.rocketCd=0;
  g.weapons(1/60,input);
  assert.equal(g.shots.at(-1).homing,null,'an expired ID cannot silently switch lock to an overlapping aircraft');
});
