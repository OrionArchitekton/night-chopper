// Production bundle smoke checks in an explicitly owned disposable browser.
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import { gzipSync } from 'node:zlib';
const ws=new WebSocket(process.env.NC_CDP);await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j;});
let id=0;const pending=new Map(),events=[],requests=[];
ws.onmessage=({data})=>{const m=JSON.parse(data);if(m.id){const p=pending.get(m.id);pending.delete(m.id);m.error?p.reject(Error(JSON.stringify(m.error))):p.resolve(m.result);}else if(m.method==='Network.responseReceived')requests.push({url:m.params.response.url,status:m.params.response.status});else if(['Runtime.exceptionThrown','Log.entryAdded'].includes(m.method))events.push(m);};
function send(method,params={},sessionId){return new Promise((resolve,reject)=>{const n=++id;pending.set(n,{resolve,reject});ws.send(JSON.stringify({id:n,method,params,sessionId}));});}
const {targetId}=await send('Target.createTarget',{url:'about:blank'});
const {sessionId}=await send('Target.attachToTarget',{targetId,flatten:true});
const call=(method,params={})=>send(method,params,sessionId),wait=ms=>new Promise(r=>setTimeout(r,ms));
async function evaluate(expression){const r=await call('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value;}
const out=new URL('../docs/verification-20261107/',import.meta.url),report={verifiedAt:new Date().toISOString(),checks:[],audio:{}};
async function shot(name){const r=await call('Page.captureScreenshot',{format:'png'});await fs.writeFile(new URL(name+'.png',out),Buffer.from(r.data,'base64'));}
async function click(selector){const p=await evaluate(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});if(!e)throw Error('Missing control');e.scrollIntoView({block:'center'});const r=e.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2}})()`);await call('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',clickCount:1,...p});await call('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',clickCount:1,...p});await wait(150);}
async function key(code,key,type='keyDown'){await call('Input.dispatchKeyEvent',{type,code,key,windowsVirtualKeyCode:key.length===1?key.toUpperCase().charCodeAt(0):code==='Escape'?27:32});}
async function tapKey(code,k){await key(code,k);await key(code,k,'keyUp');await wait(200);}
async function hud(){return evaluate(`Object.fromEntries(['flight-timer','shield-status','rockets','health','dialog-title'].map(id=>[id,document.getElementById(id).textContent]))`);}
async function measureAudio(){return evaluate(`new Promise(resolve=>{let rms=[];const read=()=>{for(const a of window.__ncAudio.analysers){const d=new Float32Array(a.fftSize);a.getFloatTimeDomainData(d);rms.push(Math.sqrt(d.reduce((s,x)=>s+x*x,0)/d.length));}};let n=0;const t=setInterval(()=>{read();if(++n===12){clearInterval(t);resolve({states:window.__ncAudio.contexts.map(c=>c.state),maxRms:Math.max(0,...rms),sampleRate:window.__ncAudio.contexts[0]?.sampleRate});}},50);})`);}
try{
 await call('Page.enable');await call('Runtime.enable');await call('Log.enable');await call('Network.enable');
 await call('Page.bringToFront');
 await call('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});
 await call('Page.addScriptToEvaluateOnNewDocument',{source:`
  window.__ncAudio={contexts:[],analysers:[]};
  const Original=window.AudioContext;window.AudioContext=new Proxy(Original,{construct(T,args){const c=new T(...args);window.__ncAudio.contexts.push(c);return c;}});
  const connect=AudioNode.prototype.connect;AudioNode.prototype.connect=function(...args){const r=connect.apply(this,args);if(args[0]===this.context.destination){const a=this.context.createAnalyser();a.fftSize=2048;connect.call(this,a);window.__ncAudio.analysers.push(a);}return r;};
 `});
 await call('Page.navigate',{url:'http://127.0.0.1:4187/'});await wait(2000);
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
 assert.equal(await evaluate('document.getElementById("fatal").hidden'),true);assert.equal(await evaluate('document.getElementById("overlay").hidden'),false);await click('#dialog-actions .primary');await wait(1000);await shot('production-context-restored');report.checks.push('actual WebGL context loss pauses; restore rebuilds scene and resumes');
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
 report.exceptions=events.filter(e=>e.method==='Runtime.exceptionThrown');assert.equal(report.exceptions.length,0);report.complete=true;
}catch(error){report.failure=error.stack;await shot('production-failure');process.exitCode=1;}
finally{
 report.events=events;await fs.writeFile(new URL('production-raw.json.gz',out),gzipSync(JSON.stringify(report,null,2)));
 const groups=new Map();for(const e of events){const text=e.params.entry?.text||e.method;if(!groups.has(text))groups.set(text,{text,count:0,example:e});groups.get(text).count++;}
 delete report.events;report.eventSummary=[...groups.values()];report.rawEvidence='production-raw.json.gz';
 await fs.writeFile(new URL('production.json',out),JSON.stringify(report,null,2));
 console.log(JSON.stringify({complete:report.complete,failure:report.failure,checks:report.checks,audio:report.audio,eventSummary:report.eventSummary.map(({text,count})=>({text,count}))},null,2));
 await send('Target.closeTarget',{targetId});ws.close();
}
