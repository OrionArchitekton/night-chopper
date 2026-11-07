import {Renderer} from './renderer.js';
import {CompatibilityRenderer} from './compatibility.js';
import {buildWorld,THEMES,rescueMarker} from './world.js';
import {buildAircraft,buildBoss,flatten,node,part,M} from './models.js';
import {transform,multiply,beamTransform,clamp,lerp,TAU,rng,color,inverse,point} from './math.js';
const $=id=>document.getElementById(id),canvas=$('world');
const diagnostics={errors:[],frames:0,webgl:false,sceneChanges:0,particlePeak:0};
let renderer;
try{renderer=new Renderer(canvas);renderer.backend='WEBGL 2';diagnostics.webgl=true;}catch(e){try{renderer=new CompatibilityRenderer(canvas);diagnostics.fallbackReason=String(e.message||e);}catch(fallbackError){fail(fallbackError);}}
function fail(e){diagnostics.errors.push(String(e.message||e));$('error').hidden=false;$('error-message').textContent=String(e.message||e);}
if(renderer){
const random=rng(22341),state={theme:'harbor',craft:'helicopter',pilot:'Niko',flying:false,paused:false,reduced:matchMedia('(prefers-reduced-motion: reduce)').matches,boss:'none',time:0,toastTime:0,shotCD:0,rocketCD:0,shield:0,shieldCD:0,energy:100,recovered:new Set(),hover:0};
let world=buildWorld(),model=buildAircraft(),bossModel=buildBoss(),shots=[],fx=[],trails=[],last=performance.now(),fpsStart=last,fpsFrames=0,fps=0;
const player={x:4,y:5.1,z:12,yaw:-.35,vx:0,vz:0,bank:0,pitch:0,speed:0};
const cam={x:4,z:12};
const keys=new Set(),pointers=new Map(),mouse={active:false,x:0,y:0,fire:false,rocket:false};
renderer.setWorld(world.objects);
const weather=Array.from({length:420},()=>({x:(random()-.5)*130,y:random()*45,z:(random()-.5)*130,r:.5+random(),p:random()*TAU}));
let practice={x:10,y:8,z:-12,hp:30,max:30,down:0};
const particles=[];
function toast(message){$('toast').textContent=message;$('toast').classList.add('visible');state.toastTime=3.3;}
function resetInput(){keys.clear();pointers.clear();mouse.fire=mouse.rocket=false;}
function selectTheme(key){if(!THEMES[key])return;state.theme=key;state.recovered.clear();state.hover=0;world=buildWorld(key);renderer.setWorld(world.objects);diagnostics.sceneChanges++;resetPlayer();resetInput();shots=[];fx=[];trails=[];syncUI();}
function resetPlayer(){Object.assign(player,{x:4,y:5.1,z:12,yaw:-.35,vx:0,vz:0,bank:0,pitch:0,speed:0});cam.x=4;cam.z=12;practice={x:10,y:8,z:-12,hp:30,max:30,down:0};}
function syncUI(){for(const e of document.querySelectorAll('[data-theme]'))e.setAttribute('aria-pressed',String(e.dataset.theme===state.theme));for(const e of document.querySelectorAll('[data-craft]'))e.setAttribute('aria-pressed',String(e.dataset.craft===state.craft));for(const e of document.querySelectorAll('[data-pilot]'))e.setAttribute('aria-pressed',String(e.dataset.pilot===state.pilot));$('scene-kicker').textContent=world.theme.label;$('scene-name').textContent=world.theme.name;$('scene-desc').textContent=world.theme.desc;$('motion').setAttribute('aria-pressed',String(state.reduced));$('intro').hidden=state.flying;$('flight-hud').hidden=!state.flying;document.body.classList.toggle('flying',state.flying);$('touch-controls').hidden=!(state.flying&&matchMedia('(pointer: coarse)').matches);$('control-hint').textContent=state.flying?(state.craft==='helicopter'?'WASD MOVE · MOUSE AIM · CLICK/SPACE FIRE · E ROCKET · Q SHIELD · SHIFT BOOST':'A/D TURN · W/S SPEED · CLICK/SPACE FIRE · E ROCKET · Q SHIELD · SHIFT BOOST'):'CHANGE SCENE · CHANGE AIRCRAFT · FLY THE PREVIEW';}
function setCraft(craft){state.craft=craft;model=buildAircraft(state.craft,state.pilot);trails=[];resetPlayer();resetInput();syncUI();}
function setFlying(on){state.flying=on;state.paused=false;resetPlayer();resetInput();state.recovered.clear();state.hover=0;syncUI();$('pause').textContent='Ⅱ PAUSE';if(on){canvas.focus({preventScroll:true});toast('FLIGHT TEST — no campaign progress or saves are changed.');}}
function togglePause(){if(!state.flying)return;state.paused=!state.paused;resetInput();$('pause').textContent=state.paused?'▶ RESUME':'Ⅱ PAUSE';}
for(const e of document.querySelectorAll('[data-theme]'))e.addEventListener('click',()=>selectTheme(e.dataset.theme));
for(const e of document.querySelectorAll('[data-craft]'))e.addEventListener('click',()=>setCraft(e.dataset.craft));
for(const e of document.querySelectorAll('[data-pilot]'))e.addEventListener('click',()=>{state.pilot=e.dataset.pilot;model=buildAircraft(state.craft,state.pilot);syncUI();});
$('fly').addEventListener('click',()=>setFlying(true));$('showcase').addEventListener('click',()=>setFlying(false));$('pause').addEventListener('click',togglePause);
$('quality').addEventListener('change',()=>renderer.setQuality($('quality').value));$('motion').addEventListener('click',()=>{state.reduced=!state.reduced;syncUI();});
$('boss-select').addEventListener('change',()=>{state.boss=$('boss-select').value;bossModel=buildBoss(state.boss==='none'?'gunship':state.boss);practice.hp=practice.max;practice.down=0;toast(state.boss==='none'?'Boss showcase off.':'Boss preview active. Fly to test shield hits and explosions.');});
$('fullscreen').addEventListener('click',()=>{const p=document.fullscreenElement?document.exitFullscreen?.():document.documentElement.requestFullscreen?.();p?.catch(()=>toast('Fullscreen is not supported in this browser.'));});
window.addEventListener('keydown',e=>{if(['SELECT','INPUT','BUTTON'].includes(e.target?.tagName)&&!['Escape','KeyP'].includes(e.code))return;if(e.code==='Escape'||e.code==='KeyP'){e.preventDefault();if(!e.repeat)togglePause();return;}if(!state.flying||state.paused)return;if(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code))e.preventDefault();keys.add(e.code);});
window.addEventListener('keyup',e=>keys.delete(e.code));
canvas.addEventListener('pointermove',e=>{if(e.pointerType==='touch')return;mouse.active=true;mouse.x=e.clientX;mouse.y=e.clientY;$('reticle').style.left=e.clientX+'px';$('reticle').style.top=e.clientY+'px';});
canvas.addEventListener('pointerdown',e=>{if(e.pointerType==='touch'||!state.flying||state.paused)return;canvas.focus({preventScroll:true});canvas.setPointerCapture(e.pointerId);mouse.fire=!!(e.buttons&1);mouse.rocket=!!(e.buttons&2);});
canvas.addEventListener('pointermove',e=>{if(e.pointerType!=='touch'&&e.buttons){mouse.fire=!!(e.buttons&1);mouse.rocket=!!(e.buttons&2);}});
window.addEventListener('pointerup',e=>{if(e.pointerType!=='touch'){mouse.fire=!!(e.buttons&1);mouse.rocket=!!(e.buttons&2);}});
canvas.addEventListener('pointercancel',()=>{mouse.fire=mouse.rocket=false;});canvas.addEventListener('lostpointercapture',()=>{mouse.fire=mouse.rocket=false;});canvas.addEventListener('contextmenu',e=>e.preventDefault());
for(const b of document.querySelectorAll('[data-action]')){b.addEventListener('pointerdown',e=>{if(!state.flying||state.paused)return;e.preventDefault();pointers.set(e.pointerId,b.dataset.action);b.setPointerCapture(e.pointerId);});for(const evt of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(evt,e=>pointers.delete(e.pointerId));}
window.addEventListener('blur',()=>{resetInput();if(state.flying&&!state.paused)togglePause();});document.addEventListener('visibilitychange',()=>{if(document.hidden){resetInput();if(state.flying&&!state.paused)togglePause();}});
window.addEventListener('resize',()=>renderer.resize());
function held(action,...codes){return [...pointers.values()].includes(action)||codes.some(c=>keys.has(c));}
function aimWorld(){if(!mouse.active||!renderer.vp)return null;const inv=inverse(renderer.vp),x=mouse.x/renderer.width*2-1,y=1-mouse.y/renderer.height*2,a=point(inv,[x,y,-1]),b=point(inv,[x,y,1]),t=(player.y-a[1])/(b[1]-a[1]);return {x:lerp(a[0],b[0],t),z:lerp(a[2],b[2],t)};}
function burst(x,y,z,count=26,large=false){for(let i=0;i<count;i++){const a=random()*TAU,s=2+random()*(large?12:6),life=.4+random()*1.2;fx.push({x,y,z,vx:Math.cos(a)*s,vy:random()*6,vz:Math.sin(a)*s,life,max:life,size:.1+random()*.4,smoke:i%4===0});}if(fx.length>500)fx.splice(0,fx.length-500);}
function flightStep(dt){const dx=Number(held('right','KeyD','ArrowRight'))-Number(held('left','KeyA','ArrowLeft')),dz=Number(held('down','KeyS','ArrowDown'))-Number(held('up','KeyW','ArrowUp')),boost=held('boost','ShiftLeft','ShiftRight')&&state.energy>2;
 state.energy=clamp(state.energy+(boost?-25:17)*dt,0,100);const blend=1-Math.exp(-5*dt),prevYaw=player.yaw;
 if(state.craft==='helicopter'){const k=Math.max(1,Math.hypot(dx,dz)),speed=boost?23:13;player.vx=lerp(player.vx,(dx*.84+dz*.54)*speed/k,blend);player.vz=lerp(player.vz,(-dx*.54+dz*.84)*speed/k,blend);const aim=aimWorld();let want=aim?Math.atan2(aim.x-player.x,-(aim.z-player.z)):Math.hypot(player.vx,player.vz)>.5?Math.atan2(player.vx,-player.vz):player.yaw;player.yaw+=Math.atan2(Math.sin(want-player.yaw),Math.cos(want-player.yaw))*blend;player.pitch=lerp(player.pitch,-Math.hypot(player.vx,player.vz)*.009,blend);player.bank=lerp(player.bank,-dx*.16,blend);
 }else{player.yaw+=dx*dt*1.32;player.speed=clamp(player.speed-dz*dt*9,9,23);let speed=player.speed*(boost?1.4:1);player.vx=Math.sin(player.yaw)*speed;player.vz=-Math.cos(player.yaw)*speed;player.bank=lerp(player.bank,dx*.42,blend);player.pitch=lerp(player.pitch,-dz*.06,blend);}
 player.x=clamp(player.x+player.vx*dt,-84,84);player.z=clamp(player.z+player.vz*dt,-83,83);if(Math.abs(player.x)>=83.9||Math.abs(player.z)>=82.9){if(state.craft==='airplane')player.yaw+=dt*2;}
 state.shotCD=Math.max(0,state.shotCD-dt);state.rocketCD=Math.max(0,state.rocketCD-dt);state.shield=Math.max(0,state.shield-dt);state.shieldCD=Math.max(0,state.shieldCD-dt);
 if(held('shield','KeyQ')&&state.shieldCD<=0){state.shield=2.5;state.shieldCD=6;toast('SHIELD ONLINE');}
 const fire=held('fire','Space')||mouse.fire,rocket=held('rocket','KeyE')||mouse.rocket;
 if(fire&&state.shotCD<=0||rocket&&state.rocketCD<=0){const isRocket=rocket&&state.rocketCD<=0;state.shotCD=.115;if(isRocket)state.rocketCD=.65;let yaw=player.yaw;if(keys.has('Space')&&state.boss!=='none'&&practice.hp>0)yaw=Math.atan2(practice.x-player.x,-(practice.z-player.z));const dx=Math.sin(yaw),dz=-Math.cos(yaw);shots.push({x:player.x+dx*2.0,y:player.y-.3,z:player.z+dz*2.0,vx:dx*(isRocket?32:69),vz:dz*(isRocket?32:69),life:2,rocket:isRocket});}
 for(const s of shots){s.life-=dt;const oldX=s.x,oldZ=s.z;s.x+=s.vx*dt;s.z+=s.vz*dt;if(state.boss!=='none'&&practice.hp>0){const vx=s.x-oldX,vz=s.z-oldZ,t=clamp(((practice.x-oldX)*vx+(practice.z-oldZ)*vz)/(vx*vx+vz*vz||1),0,1),d=Math.hypot(oldX+vx*t-practice.x,oldZ+vz*t-practice.z);if(d<3.4){s.life=0;practice.hp-=s.rocket?6:1;burst(practice.x,practice.y,practice.z,s.rocket?18:4);if(practice.hp<=0){practice.down=4;burst(practice.x,practice.y,practice.z,80,true);toast('BOSS EFFECT TEST — TARGET DESTROYED');}}}}
 shots=shots.filter(s=>s.life>0);
 let near=-1;world.beacons.forEach((b,i)=>{if(!state.recovered.has(i)&&Math.hypot(player.x-b[0],player.z-b[2])<3.1)near=i;});
 if(near>=0&&(state.craft==='airplane'||Math.hypot(player.vx,player.vz)<3)){state.hover+=dt;if(state.hover>(state.craft==='airplane'?.12:1.4)){state.recovered.add(near);state.hover=0;toast('RESCUE EFFECT TEST — SURVIVOR SECURED');burst(player.x,player.y-.5,player.z,12);}}
 else state.hover=Math.max(0,state.hover-dt*2);
 if(practice.down>0){practice.down-=dt;if(practice.down<=0)practice.hp=practice.max;}
}
function instance(g,m,c,rough=.7,metal=0,emit=0,kind=0){return {g,m,c:color(c),rough,metal,emit,kind};}
function frame(now){try{
 const raw=(now-last)/1000,dt=Math.min(.05,Math.max(.001,raw));last=now;diagnostics.frames++;fpsFrames++;if(now-fpsStart>750){fps=Math.round(fpsFrames*1000/(now-fpsStart));fpsStart=now;fpsFrames=0;}
 if(!state.paused&&!document.hidden)state.time+=dt;const t=state.time;
 if(state.flying&&!state.paused)flightStep(dt);
 if(!state.flying){player.x=4;player.z=12;player.y=5.2+(state.reduced?0:Math.sin(t*.95)*.12);player.yaw=-.55+(state.reduced?0:Math.sin(t*.22)*.21);player.bank=state.reduced?0:Math.sin(t*.75)*.025;player.pitch=0;}
 cam.x=lerp(cam.x,player.x+player.vx*.28,1-Math.exp(-3*dt));cam.z=lerp(cam.z,player.z+player.vz*.28,1-Math.exp(-3*dt));
 // The framing deliberately leaves the left third clear for the showcase text.
 const portrait=renderer.width/renderer.height<1,lookOffset=!state.flying?(portrait?3: -10):0;
 const target=[cam.x+lookOffset,2.0,cam.z-3],eye=[cam.x+24+lookOffset,portrait?47:37,cam.z+43];
 const root=transform([player.x,player.y,player.z],[player.pitch,player.yaw,player.bank],[1.25,1.25,1.25]);let objects=flatten(model,root,t,true);
 if(state.boss!=='none'&&practice.hp>0){practice.x=18+Math.sin(t*.38)*8;practice.z=-14+Math.cos(t*.29)*4;const heading=Math.atan2(player.x-practice.x,-(player.z-practice.z));objects.push(...flatten(bossModel,transform([practice.x,practice.y,practice.z],[.02,heading,Math.sin(t)*.035],[1.1,1.1,1.1]),t));}
 for(let i=0;i<world.beacons.length;i++)if(!state.recovered.has(i)){const b=world.beacons[i];objects.push(...rescueMarker(b[0],b[2],t));}
 if(state.hover>0){const m=beamTransform([player.x+1,player.y-.4,player.z],[player.x+1,.3+state.hover*2.5,player.z],.025);objects.push(instance('cylinder',m,'#d6e6db',.4,.7));}
 if(state.shield>0){for(let i=0;i<3;i++)objects.push(instance('ring',transform([player.x,player.y,player.z],[i*Math.PI/3,t*.3,0],[4.5,4.5,4.5]),'#71dce9',.2,.1,1.4));}
 if(state.craft==='helicopter'&&!state.reduced){for(let i=0;i<3;i++){const phase=(t*.55+i/3)%1,scale=2.3+phase*3.1;objects.push(instance('ring',transform([player.x,.16,player.z],[0,t*.1,0],[scale,.08,scale]),state.theme==='snow'?'#d4ebef':'#749393',.8,0,.04));}}
 for(const s of shots){objects.push(instance('cylinder',beamTransform([s.x-s.vx*.018,s.y,s.z-s.vz*.018],[s.x,s.y,s.z],s.rocket?.07:.025),s.rocket?'#ffb97b':'#d4f8e7',.3,0,2.4));}
 particles.length=0;
 const maxFX=renderer.quality==='performance'?70:renderer.quality==='high'?350:210;
 if(!state.reduced){
  const weatherType=world.theme.weather;
  if(weatherType==='snow'||weatherType==='rain')for(let i=0;i<maxFX;i++){const w=weather[i],speed=weatherType==='rain'?25:2.2;const x=cam.x+((w.x+t*(weatherType==='rain'?3:1.3)+65)%130+130)%130-65,z=cam.z+w.z,y=(w.y-t*speed*w.r)%45;particles.push({p:[x,(y+45)%45,z],c:weatherType==='rain'?[.65,.83,.92,.45]:[.94,.98,1,.78],size:weatherType==='rain'?1.05:.15+w.r*.13,kind:weatherType==='rain'?1:0});}
  if(weatherType==='fire'){
   const sites=world.fires.slice(0,renderer.quality==='performance'?6:14);
   sites.forEach((p,j)=>{for(let i=0;i<8;i++){const ph=(t*(.33+i*.013)+i*.13+j*.07)%1;particles.push({p:[p[0]+Math.sin(i*2+j)*.55+ph*.8,ph*4.8+.4,p[2]+Math.cos(i*1.7)*.5],c:[1, .38+ph*.2,.08,(1-ph)*.75],size:1.05*(1-ph)+.15});}for(let i=0;i<5;i++){const ph=(t*.09+i*.2+j*.07)%1;particles.push({p:[p[0]+ph*4,2+ph*13,p[2]+ph*2],c:[.18,.16,.19,(1-ph)*.28],size:2+ph*5});}});
   for(let i=0;i<Math.min(maxFX,110);i++){const w=weather[i];particles.push({p:[cam.x+w.x,((w.y+t*1.8)%35),cam.z+w.z],c:[1,.55,.24,.65],size:.10+w.r*.07});}
  }
 }
 for(const f of fx){if(!state.paused){f.life-=dt;f.x+=f.vx*dt;f.y+=f.vy*dt;f.z+=f.vz*dt;f.vy-=dt*4;}const a=clamp(f.life/f.max,0,1);particles.push({p:[f.x,f.y,f.z],c:f.smoke?[.26,.28,.30,a*.40]:[1,.58,.20,a],size:f.smoke?1.5+(1-a)*2:f.size});}fx=fx.filter(f=>f.life>0);
 if(state.craft==='airplane'&&state.flying&&Math.hypot(player.vx,player.vz)>10&&!state.reduced){const c=Math.cos(player.yaw),s=Math.sin(player.yaw);trails.push({p:[player.x+c*4.4,player.y-.05,player.z+s*4.4],born:t},{p:[player.x-c*4.4,player.y-.05,player.z-s*4.4],born:t});}trails=trails.filter(p=>t-p.born<1.0).slice(-100);for(const p of trails)particles.push({p:p.p,c:[.77,.90,.94,.34*(1-(t-p.born))],size:.16+(t-p.born)*.20});
 // Sort soft smoke back-to-front; particle count is bounded independently of flight duration.
 particles.sort((a,b)=>Math.hypot(...b.p.map((v,i)=>v-eye[i]))-Math.hypot(...a.p.map((v,i)=>v-eye[i])));
 diagnostics.particlePeak=Math.max(diagnostics.particlePeak,particles.length);
 renderer.render({objects,particles,target,eye,time:t,theme:world.theme});
 if(state.toastTime>0){state.toastTime-=dt;if(state.toastTime<=0)$('toast').classList.remove('visible');}
 $('reticle').hidden=!(state.flying&&mouse.active&&!state.paused);
 $('speed').innerHTML=String(Math.round(Math.hypot(player.vx,player.vz)*8)).padStart(3,'0')+' <span>KM/H</span>';$('fuel').style.width=state.energy+'%';$('flight-status').textContent=state.paused?'FLIGHT PAUSED':state.hover>0?'WINCH LOWERING — HOLD POSITION':`${state.recovered.size} / 3 TEST RESCUES · ${state.shield>0?'SHIELD ACTIVE':'FREE FLIGHT'}`;
 $('telemetry').textContent=`${renderer.backend} · ${renderer.quality.toUpperCase()} · ${fps} FPS · ${renderer.drawCalls} DRAWS`;
 requestAnimationFrame(frame);
 }catch(e){fail(e);console.error(e);}}
syncUI();
if(!diagnostics.webgl)toast('COMPATIBILITY VIEW — GPU lighting, animated surfaces and shadows are unavailable.');
window.NCGraphics=Object.freeze({snapshot:()=>({build:'GP01',...diagnostics,theme:state.theme,craft:state.craft,pilot:state.pilot,flying:state.flying,paused:state.paused,quality:renderer.quality,reduced:state.reduced,position:{x:player.x,y:player.y,z:player.z},rescued:state.recovered.size,shots:shots.length,particles:particles.length,staticObjects:world.objects.length,drawCalls:renderer.drawCalls,fps,boss:state.boss}),project:p=>renderer.project(p)});
requestAnimationFrame(frame);
}
