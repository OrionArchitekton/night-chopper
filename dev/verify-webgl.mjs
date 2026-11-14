// Run against an explicitly owned CDP browser, never auto-discover personal tabs.
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
const endpoint=process.env.NC_CDP;
const foreground=process.env.NC_FOREGROUND==='1';
if(!endpoint)throw Error('NC_CDP must name the isolated verification browser');
const out=new URL('../docs/verification-20261107/',import.meta.url);
await fs.mkdir(out,{recursive:true});
const ws=new WebSocket(endpoint);await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j;});
let next=0;const pending=new Map(),events=[];
ws.onmessage=({data})=>{const m=JSON.parse(data);if(m.id){const p=pending.get(m.id);pending.delete(m.id);m.error?p.reject(Error(JSON.stringify(m.error))):p.resolve(m.result);}else if(['Runtime.exceptionThrown','Log.entryAdded'].includes(m.method))events.push(m);};
function send(method,params={},sessionId){return new Promise((resolve,reject)=>{const id=++next;pending.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params,sessionId}));});}
const targets=await send('Target.getTargets');const target=targets.targetInfos.find(t=>t.url.includes('/dev/gpu-review.html'));
assert(target,'Open the owned gpu-review tab first');
const {sessionId}=await send('Target.attachToTarget',{targetId:target.targetId,flatten:true});
const call=(method,params={})=>send(method,params,sessionId);
await call('Runtime.enable');await call('Log.enable');
async function evaluate(expression){const result=await call('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(result.exceptionDetails)throw Error(JSON.stringify(result.exceptionDetails));return result.result.value;}
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const report={verifiedAt:new Date().toISOString(),candidate:'5908f3d64ff9845830af61f3ca8f4adf2386d603',browser:await send('Browser.getVersion'),gpu:await send('SystemInfo.getInfo'),method:`${foreground?'Foreground':'Headless'} Windows Chrome; hardware WebGL2. Deterministic dev fixture, no saves. Stress runs anchor the player and keep actors alive; not a playthrough.`,matrix:[],runs:[],reloads:[]};
async function save(){report.events=events;await fs.writeFile(new URL(foreground?'webgl-foreground.json':'webgl.json',out),JSON.stringify(report,null,2));}
try{
 report.visibility=await evaluate('({hidden:document.hidden,focus:document.hasFocus(),state:document.visibilityState})');
 if(foreground&&report.visibility.hidden){report.blockedReason='Native Windows page remains hidden; foreground frame pacing cannot be measured in this desktop session.';throw Error(report.blockedReason);}
 for(const stage of foreground?[]:[0,4,6,9])for(const quality of ['high','low'])for(const aircraft of ['helicopter','airplane']){
  const pilot=aircraft==='helicopter'?'niko':'kyrie';
  await evaluate(`gpuReview.configure(${JSON.stringify({stage,quality,aircraft,pilot})})`);await wait(600);
  const snap=await evaluate('gpuReview.snapshot()');assert.equal(snap.compatibility,false);assert.equal(snap.asset,'ready');assert.equal(snap.failures.length,0);assert(snap.bossAssets.every(b=>b.status==='ready'));
  const name=`stage-${stage+1}-${quality}-${aircraft}`;
  const shot=await call('Page.captureScreenshot',{format:'png'});await fs.writeFile(new URL(name+'.png',out),Buffer.from(shot.data,'base64'));
  report.matrix.push({...snap,screenshot:name+'.png'});console.log('capture',name);await save();
 }
 // Exercise the other two pilot/craft models and the interceptor silhouette.
 for(const [aircraft,pilot]of [['helicopter','kyrie'],['airplane','niko']]){
  await evaluate(`gpuReview.configure(${JSON.stringify({stage:1,aircraft,pilot})})`);await wait(500);const snap=await evaluate('gpuReview.snapshot()');assert.equal(snap.asset,'ready');report.matrix.push(snap);
 }
 // Quaternions must change in motion and freeze with simulation pause.
 await evaluate('gpuReview.configure({stage:0})');const start=await evaluate('gpuReview.snapshot().rotors');await evaluate('gpuReview.resume()');await wait(400);await evaluate('gpuReview.pause()');await wait(100);const paused=await evaluate('gpuReview.snapshot().rotors');await wait(300);const frozen=await evaluate('gpuReview.snapshot().rotors');assert.notDeepEqual(start,paused);assert.deepEqual(paused,frozen);report.rotorMotionAndPause=true;
 const configs=foreground?[{name:'gp01-harbor-high-1',stage:0,quality:'high',seconds:30},{name:'baseline-harbor-high-1',stage:0,quality:'high',baseline:true,seconds:30},{name:'gp01-harbor-high-2',stage:0,quality:'high',seconds:30},{name:'baseline-harbor-high-2',stage:0,quality:'high',baseline:true,seconds:30}]:[{name:'baseline-harbor-high',stage:0,quality:'high',baseline:true,seconds:60},{name:'gp01-harbor-high',stage:0,quality:'high',seconds:120},{name:'gp01-fire-high',stage:9,quality:'high',aircraft:'airplane',pilot:'kyrie',seconds:120},{name:'gp01-rain-low',stage:6,quality:'low',seconds:120}];
 for(const config of configs){
  await evaluate(`gpuReview.configure(${JSON.stringify(config)})`);await evaluate('gpuReview.resume()');await wait(2000);await evaluate('gpuReview.begin()');
  for(let seconds=0;seconds<config.seconds;seconds+=10){await wait(10000);console.log('sampling',config.name,seconds+10);}
  const result=await evaluate('gpuReview.finish()');report.runs.push({name:config.name,...result});await save();console.log('result',config.name,JSON.stringify({frame:result.frames,cpu:result.cpuMs,gpu:result.gpuMs,memory:result.memory}));
  if(foreground){const shot=await call('Page.captureScreenshot',{format:'png'});await fs.writeFile(new URL(config.name+'-foreground.png',out),Buffer.from(shot.data,'base64'));}
 }
 // Revisit the same scene after traversing all maps, on one retained renderer.
 await evaluate('gpuReview.configure({stage:0,quality:"high"})');
 for(let cycle=0;cycle<(foreground?0:4);cycle++){
  for(const stage of [4,6,9,1,0]){await evaluate(`gpuReview.configure({stage:${stage},quality:"high",reuse:true})`);await wait(100);}
  report.reloads.push(await evaluate('gpuReview.snapshot()'));console.log('resource cycle',cycle+1,report.reloads.at(-1).memory);await save();
 }
 report.complete=true;await save();
}finally{await save();ws.close();}
