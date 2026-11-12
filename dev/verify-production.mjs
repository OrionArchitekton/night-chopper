// Production bundle smoke checks in an explicitly owned disposable browser.
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import { gzipSync } from 'node:zlib';
import {resolve, join} from 'node:path';
import {createHash} from 'node:crypto';
import {diagnosticText, graphicsDiagnostics, requireCleanDiagnostics} from './verification-diagnostics.mjs';
import {runRecovery} from './verify-recovery.mjs';

// NC_CDP must point to a disposable Chromium browser endpoint (not a page).
// Serve the candidate dist on loopback. --recovery skips unrelated smoke checks.
if (!process.env.NC_CDP) throw new Error('Set NC_CDP to the disposable browser WebSocket URL');
const url = new URL(process.env.NC_URL || 'http://127.0.0.1:4187/');
if (url.protocol !== 'http:' || !['127.0.0.1','localhost','[::1]'].includes(url.hostname)) {
  throw new Error('Verification requires an isolated loopback build');
}
const out = process.env.NC_EVIDENCE_DIR ? resolve(process.env.NC_EVIDENCE_DIR) : await fs.mkdtemp(resolve('nc-verification-'));
await fs.mkdir(out, {recursive:true});
const recoveryOnly=process.argv.includes('--recovery');
const ws=new WebSocket(process.env.NC_CDP);await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j;});
let id=0;const pending=new Map(),events=[],requests=[];
const listeners = new Map();
ws.onmessage=({data})=>{
  const message=JSON.parse(data);
  if(message.id){
    const response=pending.get(message.id);
    if(!response)return;
    pending.delete(message.id);
    clearTimeout(response.timeout);
    if(message.error)response.reject(Error(JSON.stringify(message.error)));
    else response.resolve(message.result);
  }else if(listeners.has(message.method)){
    listeners.get(message.method)(message);
  }else if(message.method==='Network.responseReceived'){
    const {requestId,response}=message.params;
    requests.push({id:requestId,url:response.url,status:response.status});
  }else if(['Runtime.exceptionThrown','Runtime.consoleAPICalled','Log.entryAdded','Inspector.targetCrashed'].includes(message.method)){
    events.push(message);
  }
};
ws.onclose=()=>{
  for(const response of pending.values()){
    clearTimeout(response.timeout);
    response.reject(Error('CDP browser disconnected'));
  }
  pending.clear();
};
function send(method,params={},sessionId){
  return new Promise((resolve,reject)=>{
    if(ws.readyState!==WebSocket.OPEN)throw new Error('CDP browser disconnected');
    const n=++id;
    const timeout=setTimeout(()=>{pending.delete(n);reject(Error('CDP timed out: '+method));},30000);
    pending.set(n,{resolve,reject,timeout});
    ws.send(JSON.stringify({id:n,method,params,sessionId}));
  });
}
const {browserContextId}=await send('Target.createBrowserContext');
const {targetId}=await send('Target.createTarget',{url:'about:blank',browserContextId});
const {sessionId}=await send('Target.attachToTarget',{targetId,flatten:true});
const call=(method,params={})=>send(method,params,sessionId),wait=ms=>new Promise(r=>setTimeout(r,ms));
async function evaluate(expression){const r=await call('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value;}
const report={verifiedAt:new Date().toISOString(),scope:recoveryOnly?'graphics recovery':'production smoke and graphics recovery',complete:false,checks:[],audio:{}};
async function shot(name){const r=await call('Page.captureScreenshot',{format:'png'});await fs.writeFile(join(out,name+'.png'),Buffer.from(r.data,'base64'));}
async function click(selector){const p=await evaluate(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});if(!e)throw Error('Missing control');e.scrollIntoView({block:'center'});const r=e.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2}})()`);await call('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',clickCount:1,...p});await call('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',clickCount:1,...p});await wait(150);}
async function key(code,key,type='keyDown'){await call('Input.dispatchKeyEvent',{type,code,key,windowsVirtualKeyCode:key.length===1?key.toUpperCase().charCodeAt(0):code==='Escape'?27:code==='Enter'?13:32});}
async function tapKey(code,k){await key(code,k);await key(code,k,'keyUp');await wait(200);}
async function hud(){return evaluate(`Object.fromEntries(['flight-timer','shield-status','rockets','health','dialog-title'].map(id=>[id,document.getElementById(id).textContent]))`);}
async function measureAudio(){return evaluate(`new Promise(resolve=>{let rms=[];const read=()=>{for(const a of window.__ncAudio.analysers){const d=new Float32Array(a.fftSize);a.getFloatTimeDomainData(d);rms.push(Math.sqrt(d.reduce((s,x)=>s+x*x,0)/d.length));}};let n=0;const t=setInterval(()=>{read();if(++n===12){clearInterval(t);resolve({analysers:window.__ncAudio.analysers.length,states:window.__ncAudio.contexts.map(c=>c.state),maxRms:Math.max(0,...rms),sampleRate:window.__ncAudio.contexts[0]?.sampleRate});}},50);})`);}
try{
 report.browser=await send('Browser.getVersion');
 await call('Inspector.enable');await call('Page.enable');await call('Runtime.enable');await call('Log.enable');await call('Network.enable');
 await call('Page.bringToFront');
 await call('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});
 await call('Page.addScriptToEvaluateOnNewDocument',{source:`
  window.__ncAudio={contexts:[],analysers:[]};
  const Original=window.AudioContext;window.AudioContext=new Proxy(Original,{construct(T,args){const c=new T(...args);window.__ncAudio.contexts.push(c);return c;}});
  const connect=AudioNode.prototype.connect;AudioNode.prototype.connect=function(...args){const r=connect.apply(this,args);if(args[0]===this.context.destination){const a=this.context.createAnalyser();a.fftSize=2048;connect.call(this,a);window.__ncAudio.analysers.push(a);}return r;};
 `});
 if(!recoveryOnly){
 await call('Page.navigate',{url:url.href});await wait(2000);
 assert.equal(await evaluate('document.getElementById("menu").hidden'),false);
 assert.equal(await evaluate('document.body.classList.contains("compatibility")'),false);
 report.audio.beforeGesture=await measureAudio();assert.equal(report.audio.beforeGesture.states.length,0);
 await shot('production-menu');await click('#launch');await click('#dialog-actions .primary');await wait(1000);
 await key('KeyW','w');await key('Space',' ');await wait(1200);await key('KeyW','w','keyUp');await key('Space',' ','keyUp');
 await tapKey('KeyQ','q');report.shield=await hud();assert.notEqual(report.shield['shield-status'],'READY');
 const beforeRocket=Number((await hud()).rockets);await tapKey('KeyE','e');assert(Number((await hud()).rockets)<beforeRocket);
 await call('Input.dispatchMouseEvent',{type:'mouseMoved',x:800,y:400});await call('Input.dispatchMouseEvent',{type:'mousePressed',x:800,y:400,button:'left',clickCount:1});await wait(500);await call('Input.dispatchMouseEvent',{type:'mouseReleased',x:800,y:400,button:'left',clickCount:1});
 await shot('production-shield-flight');report.checks.push('production WebGL, keyboard movement/fire, mouse fire, Q shield and E rocket');
 report.audio.playing=await measureAudio();assert(report.audio.playing.maxRms>0.0001);assert(report.audio.playing.states.includes('running'));
 await tapKey('KeyM','m');await wait(350);report.audio.muted=await measureAudio();assert(report.audio.muted.maxRms<0.00001);
 await tapKey('KeyM','m');await wait(350);report.audio.unmuted=await measureAudio();assert(report.audio.unmuted.maxRms>0.0001);
 await tapKey('Escape','Escape');const paused=(await hud())['flight-timer'];await wait(1100);assert.equal((await hud())['flight-timer'],paused);report.audio.paused=await measureAudio();assert(report.audio.paused.maxRms<0.00001);
 await click('#dialog-actions .primary');await wait(1200);assert.notEqual((await hud())['flight-timer'],paused);report.checks.push('pause freezes flight and audio; resume advances flight');
 await evaluate('window.__ncLoss=document.getElementById("game-canvas").getContext("webgl2").getExtension("WEBGL_lose_context");window.__ncLoss.loseContext()');await wait(400);
 assert.equal(await evaluate('document.getElementById("fatal").hidden'),false);await shot('production-context-lost');
 await evaluate('window.__ncLoss.restoreContext()');await wait(1800);
 assert.equal(await evaluate('document.getElementById("fatal").hidden'),true);assert.equal(await evaluate('document.getElementById("overlay").hidden'),false);await click('#dialog-actions .primary');await wait(1000);await shot('production-context-restored');report.checks.push('actual WebGL context loss pauses; restoration leaves flight paused until explicit resume');
 // Only this disposable local origin's preferences are exercised.
 await call('Page.reload');await wait(1800);await click('[data-pilot="kyrie"]');await click('[data-aircraft="airplane"]');await call('Page.reload');await wait(1800);
 assert.equal(await evaluate('document.querySelector("[data-pilot=kyrie]").getAttribute("aria-pressed")'),'true');assert.equal(await evaluate('document.querySelector("[data-aircraft=airplane]").getAttribute("aria-pressed")'),'true');report.checks.push('pilot and aircraft preferences survive production reload');
 await call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});await call('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5});
 await call('Page.reload');await wait(1600);await shot('production-mobile-menu');await click('#launch');await click('#dialog-actions .primary');await wait(300);
 await call('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:195,y:420,id:9}]});await call('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await wait(100);
 async function point(selector,dx=0,dy=0){return evaluate(`(()=>{const r=document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();return{x:r.x+r.width/2+${dx},y:r.y+r.height/2+${dy},radiusX:4,radiusY:4,force:1}})()`);}
 const stick={...await point('#touch-stick',-20,-10),id:1},fire={...await point('#touch-fire'),id:2};
 await call('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[stick,fire]});await wait(1000);
 assert.notEqual(await evaluate('document.querySelector("#touch-stick div").style.transform'),'');
 report.multitouch={joystick:await evaluate('document.querySelector("#touch-stick div").style.transform'),active:await evaluate('document.body.classList.contains("touch")')};assert.equal(report.multitouch.active,true);await shot('production-mobile-multitouch');
 await call('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await wait(100);
 assert.equal(await evaluate('document.querySelector("#touch-stick div").style.transform'),'');
 const touchShield={...await point('#touch-shield'),id:3};await call('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[touchShield]});await call('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await wait(200);assert.notEqual((await hud())['shield-status'],'READY');
 const rockets=Number((await hud()).rockets),touchRocket={...await point('#touch-rocket'),id:4};await call('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[touchRocket]});await call('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await wait(200);assert(Number((await hud()).rockets)<rockets);await shot('production-mobile-shield');
 report.checks.push('390x844 emulated multitouch steering plus fire, release reset, shield and rocket');
 report.glbResponses=requests.filter(r=>r.url.endsWith('.glb'));assert(new Set(report.glbResponses.filter(r=>r.status===200).map(r=>r.url)).size===7);
 }
 if(!recoveryOnly)await call('Storage.clearDataForOrigin',{origin:url.origin,storageTypes:'all'});
 await runRecovery({call, evaluate, click, tapKey, wait, listeners, report, shot, url: url.href, measureAudio});
 report.build={};
 for(const request of requests.filter(r=>r.url===url.href || r.url.startsWith(url.origin+'/assets/')).reverse()){
   const path=new URL(request.url).pathname;
   if(Object.hasOwn(report.build,path))continue;
   assert.equal(request.status,200);
   const {body,base64Encoded}=await call('Network.getResponseBody',{requestId:request.id});
   report.build[path]=createHash('sha256').update(Buffer.from(body,base64Encoded?'base64':'utf8')).digest('hex');
 }
 assert(Object.keys(report.build).some(path=>path.endsWith('.js')), 'Missing production bundle identity');
 // finish() in runRecovery synchronized teardown with the driver. Drain the
 // page's diagnostics before evaluating the acceptance predicate.
 await wait(350); await call('Runtime.evaluate',{expression:'void 0'});
 requireCleanDiagnostics(events);
 report.complete=true;
}catch(error){
 report.failure=error.stack;process.exitCode=1;
 try {
   report.probeAtFailure=await evaluate(`(() => {const p=window.__ncRecovery;if(!p)return null;
     return {renderer:p.backend,frames:p.frames,generation:p.generation,firstDraws:p.firstDraws,
       staleDeletes:p.staleDeletes,deletes:p.deletes,message:document.getElementById('fatal-message')?.textContent};})()`);
 } catch { /* A crashed target may no longer answer. Keep its raw diagnostics. */ }
 try {await shot('production-failure');} catch(screenshotError){report.screenshotError=String(screenshotError);}
}finally{
 try {await send('Target.disposeBrowserContext',{browserContextId});}
 catch(error){report.complete=false;report.cleanupError=String(error);process.exitCode=1;}
 ws.close();
 report.diagnostics=graphicsDiagnostics(events);
 // Include events delivered during target close. Never upgrade a failed run.
 if(Object.values(report.diagnostics).some(count=>count>0)){report.complete=false;process.exitCode=1;}
 report.events=events;
 await fs.writeFile(join(out,'production-raw.json.gz'),gzipSync(JSON.stringify(report,null,2)));
 const groups=new Map();
 for(const event of events){const text=diagnosticText(event);groups.set(text,(groups.get(text)||0)+1);}
 delete report.events;report.eventSummary=[...groups].map(([text,count])=>({text,count}));report.rawEvidence='production-raw.json.gz';
 await fs.writeFile(join(out,'production.json'),JSON.stringify(report,null,2));
 console.log(JSON.stringify({complete:report.complete,failure:report.failure,diagnostics:report.diagnostics,checks:report.checks,out},null,2));
}
