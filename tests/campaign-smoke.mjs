import * as THREE from 'three';
import { FlightGame } from '../src/game.js';
import { MISSIONS, WORLD, dist, clamp } from '../src/config.js';
import { createWorld } from '../src/world.js';

const DT=1/60,angleDelta=(a,b)=>Math.atan2(Math.sin(b-a),Math.cos(b-a));
let selectedAircraft=null,selectedDifficulty='all',startStage=0,stageCount=null;
const args=process.argv.slice(2),upgradePath=['armor','guns','armor','guns','rockets','rockets','rotor','rotor','armor'];
for(let i=0;i<args.length;i++){
  const [flag,inline]=args[i].split('=');
  if(['helicopter','airplane'].includes(flag)&&inline===undefined){selectedAircraft=flag;continue;}
  if(['rookie','pilot','ace','all'].includes(flag)&&inline===undefined){selectedDifficulty=flag;continue;}
  if(flag==='--difficulty'){
    const val=inline??args[++i];
    if(!['rookie','pilot','ace','all'].includes(val))throw new Error(`Unknown difficulty: ${val}`);
    selectedDifficulty=val;continue;
  }
  if(!['--start-stage','--startStage','--stage-count','--stageCount'].includes(flag))throw new Error(`Unknown argument: ${args[i]}`);
  const value=Number(inline??args[++i]);
  if(!Number.isInteger(value))throw new Error(`Expected an integer for ${flag}`);
  if(flag==='--start-stage'||flag==='--startStage')startStage=value;else stageCount=value;
}
stageCount??=MISSIONS.length-startStage;
if(startStage<0||stageCount<1||startStage+stageCount>MISSIONS.length)throw new Error('Stage range must fit the campaign; start-stage is zero-based.');
const endStage=startStage+stageCount,aircraftOptions=selectedAircraft?[selectedAircraft]:['helicopter','airplane'];
const difficultyOptions=selectedDifficulty==='all'?['rookie','pilot','ace']:[selectedDifficulty];
function navigation(game,goal,plane){
  const p=game.player,r=plane?7:4,obstacles=game.obstacles.filter(o=>o.h>16.2);
  const clear=(a,b)=>{const n=Math.max(1,Math.ceil(dist(a,b)/3));for(let i=1;i<=n;i++){const x=a.x+(b.x-a.x)*i/n,z=a.z+(b.z-a.z)*i/n;if(obstacles.some(o=>Math.abs(x-o.x)<o.w/2+r&&Math.abs(z-o.z)<o.d/2+r))return false;}return true;};
  if(clear(p,goal))return goal;
  const nodes=[p,goal];
  for(const o of obstacles)for(const sx of [-1,1])for(const sz of [-1,1]){
    const point={x:o.x+sx*(o.w/2+r+2),z:o.z+sz*(o.d/2+r+2)};
    if(point.x>WORLD.minX+4&&point.x<WORLD.maxX-4&&point.z>WORLD.minZ+4&&point.z<WORLD.maxZ-4&&!game.isBlocked(point.x,point.z,r))nodes.push(point);
  }
  const costs=nodes.map(()=>Infinity),previous=[],visited=new Set();costs[0]=0;
  for(let count=0;count<nodes.length;count++){
    let at=-1,best=Infinity;for(let i=0;i<nodes.length;i++)if(!visited.has(i)&&costs[i]<best){best=costs[i];at=i;}
    if(at<0)break;if(at===1){let next=1;while(previous[next]>0)next=previous[next];return nodes[next];}
    visited.add(at);
    for(let i=0;i<nodes.length;i++)if(!visited.has(i)&&clear(nodes[at],nodes[i])){const cost=costs[at]+dist(nodes[at],nodes[i]);if(cost<costs[i]){costs[i]=cost;previous[i]=at;}}
  }
  return goal;
}
const report=[];
for(const difficulty of difficultyOptions){
  for(const aircraft of aircraftOptions){
    const upgrades={};for(const upgrade of upgradePath.slice(0,startStage))if(upgrade)upgrades[upgrade]=(upgrades[upgrade]||0)+1;
    let game=new FlightGame({aircraft,difficulty,stage:startStage,upgrades});
    for(let stage=startStage;stage<endStage;stage++){
      const scene=new THREE.Scene(),world=createWorld(scene,game.mission);game.setObstacles(world.obstacles);game.start();
      let target=null,waypoint=null,nextPathAt=0,minHull=game.player.hp,bossKills=0,warnings=0;
      const expectedSliceActive=Boolean(game.earlySlice?.active||game.afterlightSlice?.active||game.lateSlice?.active);
      for(let frame=0;frame<300/DT&&game.state==='playing';frame++){
        const p=game.player,plane=aircraft==='airplane',boss=game.finalRescueLocked?game.boss:null;
        if(!target||target.status!=='waiting'||game.isRescueLocked(target)){
          const waiting=game.rescues.filter(r=>r.status==='waiting');
          const unlocked=waiting.filter(r=>!game.isRescueLocked(r));
          target=(unlocked.length?unlocked:waiting).sort((a,b)=>dist(p,a)-dist(p,b))[0];
        }
        const offloading=game.hotExtractionActive||game.cabinFull||(game.cargo>0&&!target);
        let goal=boss||(offloading?game.mission.base:target)||game.mission.base;
        if(boss&&!plane){const a=Math.atan2(p.z-boss.z,p.x-boss.x)+.42;goal={x:boss.x+Math.cos(a)*32,z:boss.z+Math.sin(a)*32};}
        else if(plane&&!boss&&!offloading&&target){const lead=Math.min(1.2,dist(p,target)/game.speed*.5);goal={x:target.x+target.vx*lead,z:target.z+target.vz*lead};}
        if(game.time>=nextPathAt||!waypoint||dist(p,waypoint)<6){waypoint=navigation(game,goal,plane);nextPathAt=game.time+.5;}
        const dx=waypoint.x-p.x,dz=waypoint.z-p.z,desired=Math.atan2(dx,-dz);
        let moveX=plane?clamp(angleDelta(p.angle,desired)*2.6,-1,1):clamp(dx/8,-1,1),moveZ=plane?1:clamp(dz/8,-1,1);
        if(!plane&&!boss&&(offloading?dist(p,game.mission.base)<5:target&&dist(p,target)<6))moveX=moveZ=0;
        const nearest=game.nearestEnemy(68,plane),aim=boss&&!plane?boss:nearest;
        let vertical=0;
        if(offloading){if(p.y>20)vertical=-1;else if(p.y<6)vertical=1;}
        else if(!boss&&target){const r=game.rescueAltitudeRange(target);if(p.y>r.max-1)vertical=-1;else if(p.y<r.min+1)vertical=1;}
        else if(p.y<16)vertical=1;else if(p.y>24)vertical=-1;
        game.tick(DT,{moveX,moveZ,vertical,firing:true,autoAim:plane,aimX:aim?.x,aimZ:aim?.z,aimActive:!!aim,rocket:!!nearest&&dist(p,nearest)<55,shield:p.shieldCd<=0});
        for(const event of game.drainEvents()){if(event.type==='bossDown')bossKills++;if(event.type==='mapWarning')warnings++;}
        minHull=Math.min(minHull,game.player.hp);
      }
      report.push({difficulty,aircraft,stage:stage+1,map:game.mission.name,state:game.state,sliceActive:expectedSliceActive,rescues:game.rescuedCount,delivered:game.delivered,cargo:game.cargo,total:game.totalRescues,bossKills,bossDefeated:game.bossDefeated,seconds:Math.round(game.time*10)/10,lives:game.lives,minHull:Math.round(minHull),damage:Math.round(game.damageTaken),warnings});
      world.dispose();
      if(!['complete','victory'].includes(game.state))break;
      if(stage<endStage-1)game=game.nextMission(upgradePath[stage]);
    }
  }
}
console.log(JSON.stringify(report,null,2));
if(report.length!==difficultyOptions.length*aircraftOptions.length*stageCount||report.some(r=>!['complete','victory'].includes(r.state)||!r.sliceActive||r.bossKills!==1||r.rescues!==r.total||r.delivered!==r.total||r.cargo!==0))process.exitCode=1;
