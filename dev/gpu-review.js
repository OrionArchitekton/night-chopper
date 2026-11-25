// Local verification fixture only. Never imported by the production entrypoint.
import '../src/style.css';
import '../src/flight-update.css';
import '../src/mobile-polish.css';
import { FlightView } from '../src/view.js';
import { FlightGame } from '../src/game.js';
import { captureComposedRenderInfo } from '../src/engine/gpu-lifecycle.js';

const $ = id => document.getElementById(id);
$('loading').hidden = true;
$('menu').hidden = true;
$('hud').hidden = false;
let view, game, settings, running = false, busy = false, last = 0, measurements = null;
let pending = [], ext, gl, frame = 0, anchor;
const percentile = (values, p) => values.length ? [...values].sort((a,b)=>a-b)[Math.min(values.length-1, Math.floor(values.length*p))] : null;
const stats = values => ({count:values.length,p50:percentile(values,.5),p95:percentile(values,.95),p99:percentile(values,.99),max:values.length?Math.max(...values):null});
function snapshot() {
  const debug = gl?.getExtension('WEBGL_debug_renderer_info');
  return {stage:game.stage+1,map:game.mission.name,aircraft:game.aircraft,pilot:game.pilot,quality:view.qualityLevel,
    renderer:debug?gl.getParameter(debug.UNMASKED_RENDERER_WEBGL):'unavailable',compatibility:view.compatibility,
    viewport:[innerWidth,innerHeight],drawingBuffer:[gl?.drawingBufferWidth,gl?.drawingBufferHeight],
    calls:view.renderer.info.render.calls,triangles:view.renderer.info.render.triangles,memory:{...view.renderer.info.memory},programs:view.renderer.info.programs?.length,
    asset:view.helicopter.userData.status,bossAssets:[...view.enemyModels.values()].filter(m=>m.userData.asset?.startsWith('boss')).map(m=>({key:m.userData.asset,status:m.userData.status})),
    failures:[...view.assets?.failures||[]],timerQuery:!!ext,contextLost:gl?.isContextLost(),
    rotors:view.helicopter.userData.rotorNodes?.map(r=>({name:r.node.name,quaternion:r.node.quaternion.toArray(),rest:r.rest.toArray()}))};
}
async function configure({stage=0,aircraft='helicopter',pilot='niko',quality='high',baseline=false,reuse=false}={}) {
  busy=true;running=false;measurements=null;
  if(gl)for(const q of pending)gl.deleteQuery(q);pending=[];
  if(!reuse||!view){view?.dispose();settings={quality,reduceMotion:false};const View=baseline?(await import('./baseline/view.js')).FlightView:FlightView;view=new View($('game-canvas'),settings);}
  view.setQuality(quality);
  game=new FlightGame({stage,aircraft,pilot,difficulty:'rookie'});
  anchor={x:game.rescues[0].x,z:game.rescues[0].z+22};
  Object.assign(game.player,anchor);view.setGame(game);game.start();
  game.spawnEnemy(game.player.x+10,game.player.z-15,'boss');game.pause();
  await view.assets?.preload();await view.helicopter.userData.ready;
  captureComposedRenderInfo(view.renderer,()=>view.update(1/60,0));await Promise.all([...view.enemyModels.values()].map(m=>m.userData.ready));
  gl=view.renderer.getContext?.();ext=gl?.getExtension('EXT_disjoint_timer_query_webgl2');
  $('district-label').textContent=`${game.stage+1} / ${game.mission.name} / ${baseline?'BASELINE':'GP01'} / ${quality.toUpperCase()}`;
  $('objective').textContent='GRAPHICS REVIEW FIXTURE - scripted placement, no saves';
  $('aircraft-status').textContent=`${pilot.toUpperCase()} / ${aircraft.toUpperCase()}`;
  busy=false;last=0;return snapshot();
}
function begin() {measurements={started:performance.now(),intervals:[],cpu:[],gpu:[],resources:[],disjoint:0};running=true;game.resume();return snapshot();}
function finish() {const m=measurements;measurements=null;running=false;game.pause();return {...snapshot(),elapsedMs:performance.now()-m.started,frames:stats(m.intervals),cpuMs:stats(m.cpu),gpuMs:stats(m.gpu),over33ms:m.intervals.filter(v=>v>33.34).length,over50ms:m.intervals.filter(v=>v>50).length,disjoint:m.disjoint,resources:m.resources};}
function tick(t) {
  requestAnimationFrame(tick);if(busy||!view)return;
  const elapsed=last?t-last:0,dt=Math.min(elapsed/1000||1/60,.05);last=t;const start=performance.now();
  if(running){
    // Stress fixture: fixed camera location and immortal actors keep combat active.
    Object.assign(game.player,anchor,{hp:100,invulnerable:10});
    for(const enemy of game.enemies)if(enemy.type==='boss')enemy.hp=100000;
    if(game.state!=='playing')game.state='playing';
    game.tick(dt,{firing:true,autoAim:true,shield:true,rocket:true});
    for(const event of game.drainEvents())view.event(event);
  }
  let query;
  if(measurements&&ext&&frame%30===0){query=gl.createQuery();gl.beginQuery(ext.TIME_ELAPSED_EXT,query);}
  captureComposedRenderInfo(view.renderer,()=>view.update(dt,t/1000));
  if(query){gl.endQuery(ext.TIME_ELAPSED_EXT);pending.push(query);}
  if(measurements){
    if(elapsed)measurements.intervals.push(elapsed);measurements.cpu.push(performance.now()-start);
    if(frame%60===0)measurements.resources.push({seconds:(performance.now()-measurements.started)/1000,...view.renderer.info.memory,programs:view.renderer.info.programs?.length,calls:view.renderer.info.render.calls});
    const disjoint=ext&&gl.getParameter(ext.GPU_DISJOINT_EXT);
    for(const q of [...pending])if(gl.getQueryParameter(q,gl.QUERY_RESULT_AVAILABLE)){
      if(disjoint)measurements.disjoint++;else measurements.gpu.push(gl.getQueryParameter(q,gl.QUERY_RESULT)/1e6);
      gl.deleteQuery(q);pending.splice(pending.indexOf(q),1);
    }
  }
  frame++;
}
window.gpuReview={configure,snapshot,begin,finish,pause:()=>{running=false;game.pause();},resume:()=>{running=true;game.resume();}};
await configure();requestAnimationFrame(tick);
