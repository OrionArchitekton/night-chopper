// Development-only review entry. Renders the real game with its stock Close
// chase camera; fixtures are explicitly distinguished from tick-driven flights.
import * as THREE from 'three';
import { FlightGame } from '../src/game.js';
import { FlightView } from '../src/view.js';
import { snapshotMissionLighting } from '../src/mission-lighting.js';
import { MISSIONS, clamp } from '../src/config.js';
import { captureMissionBatch } from './review-capture-batch.js';

if (!import.meta.env.DEV) throw new Error('Lifelike review is development only.');

const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
const settings = {camera: 'close', quality: params.get('quality') === 'low' ? 'low' : 'high', reduceMotion: params.get('reduced') === '1'};
const stageParam = Number(params.get('stage') || 0);
const stage = Number.isInteger(stageParam) ? clamp(stageParam, 0, MISSIONS.length - 1) : 0;
const buildLabel = params.get('label') || 'candidate';
const compiledSource = typeof __NC_REVIEW_BUILD__ === 'undefined' ? null : __NC_REVIEW_BUILD__;
const requestedSource = params.get('source');
const source = compiledSource?.gitHead || requestedSource || 'working-tree';
const sourceProvenance = compiledSource ? {...compiledSource,
  requestedSource, requestedSourceMatches:!requestedSource || requestedSource===compiledSource.gitHead} : null;
const forceHighEffects = params.get('effects') === '1';
const localCapture = params.get('capture') === '1';
const canvas = $('game-canvas');
const status = $('review-status');
const controls = [...document.querySelectorAll('#review-tools button, #review-tools select, #review-tools input')];
MISSIONS.forEach((mission, index) => $('review-mission').add(new Option(`${String(index + 1).padStart(2,'0')} ${mission.name}`, String(index))));
$('review-mission').value = String(stage);
$('review-quality').value = settings.quality;
$('review-aircraft').value = params.get('aircraft') === 'airplane' ? 'airplane' : 'helicopter';
$('review-pose').value = ['departure','pickup'].includes(params.get('pose')) ? params.get('pose') : 'approach';
$('review-reduced').checked = settings.reduceMotion;
$('review-label').textContent = buildLabel.toUpperCase();
document.body.classList.toggle('hide-hud', params.get('hud') === '0');
$('review-hud').checked = params.get('hud') !== '0';
document.body.classList.toggle('clean', params.get('clean') === '1');

let view, game, running = false, flight = false, busy = false, mode = 'fixture', serial = 0;
let simTicks = 0, accumulator = 0, previousTime = 0, wallStart = null, flightWall = 0;
let events = [], samples = [], frameTimes = [], lastCosts = null, lastStatus = 0;
let recording = null, recordingChunks = [], recordingStream = null, note = '';
let needsRender = false, renderedFrames = 0, batch = null;
// Physical device detection is captured before any development-only override.
// Receipts and labels always use this immutable observation, never a quality gate.
let physicalRenderer = null, baselineEffectsOverride = false;
function capturePhysicalRenderer() {
  let name = 'Canvas fallback';
  const gl = view.renderer.getContext?.();
  if (gl) {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    name = String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  }
  return Object.freeze({name, compatibility:!!view.compatibility,
    softwareGL:!!view.isSoftwareGl || /swiftshader|llvmpipe|software|mesa offscreen/i.test(name)});
}
function applyReviewEffects() {
  const enabled = forceHighEffects && settings.quality === 'high' && !physicalRenderer.compatibility;
  if (view.setHighEffectsReviewMode) view.setHighEffectsReviewMode(enabled);
  else if (physicalRenderer.softwareGL) {
    // Untouched historical FlightView has no explicit review mode. This local
    // fixture can bypass its quality guard without changing source detection,
    // UI identity, receipt identity, or eligibility as performance evidence.
    baselineEffectsOverride = enabled;
    view.isSoftwareGl = enabled ? false : physicalRenderer.softwareGL;
    if (enabled) view.initPostProcessing?.();
  }
  view.setQuality(settings.quality);
  if (physicalRenderer.softwareGL && enabled) {
    view.renderer.setPixelRatio(1);
    view.resize();
  }
}

const errors = [];
// Track real completion events, including legacy manual Image loaders that do
// not use Three's LoadingManager. This instrumentation is confined to the
// review entry and always returns the original native image object.
const nativeImage = window.Image;
const pendingImages = new Set(), pendingLoads = new Map(), assetFailures = [];
let completedImages = 0, completedLoads = 0;
window.Image = new Proxy(nativeImage, {
  construct(target, args) {
    const image = Reflect.construct(target, args, target);
    pendingImages.add(image);
    image.addEventListener('load', () => { pendingImages.delete(image); completedImages++; }, {once:true});
    image.addEventListener('error', () => { pendingImages.delete(image); assetFailures.push(image.currentSrc || image.src || 'unresolved image'); }, {once:true});
    return image;
  }
});
const manager = THREE.DefaultLoadingManager;
const managerStart = manager.itemStart, managerEnd = manager.itemEnd, managerError = manager.itemError;
manager.itemStart = function(url) { pendingLoads.set(url,(pendingLoads.get(url)||0)+1);return managerStart.call(this,url); };
manager.itemEnd = function(url) { const n=(pendingLoads.get(url)||1)-1;if(n)pendingLoads.set(url,n);else pendingLoads.delete(url);completedLoads++;return managerEnd.call(this,url); };
manager.itemError = function(url) { assetFailures.push(String(url));return managerError.call(this,url); };
let assetReadiness = {ready:false,pendingImages:0,pendingLoads:0,pendingTextures:0,failed:[],settledAt:null};
const ASSET_TIMEOUT_MS = 60000;
// A hidden tab can stop delivering animation frames. The timer keeps the
// readiness deadline bounded; capture itself still requires a visible tab.
function reviewFrame() {
  return new Promise(resolve => {
    let frame, timer;
    const done=()=>{cancelAnimationFrame(frame);clearTimeout(timer);resolve();};
    frame=requestAnimationFrame(done);timer=setTimeout(done,250);
  });
}
const texturePromises = new WeakMap();
function pendingSceneTextures() {
  const textures = new Set(), promises = new Set();
  view.scene.traverse(object => {
    for (const material of Array.isArray(object.material) ? object.material : object.material ? [object.material] : []) {
      for (const value of Object.values(material)) if (value?.isTexture) textures.add(value);
      for (const uniform of Object.values(material.uniforms || {})) if (uniform?.value?.isTexture) textures.add(uniform.value);
      if (material.userData.textureReady?.then) promises.add(material.userData.textureReady);
    }
  });
  let pending = 0;
  for (const promise of promises) {
    if (!texturePromises.has(promise)) {
      texturePromises.set(promise,'pending');
      promise.then(ok => {texturePromises.set(promise,ok?'ready':'failed');if(!ok)assetFailures.push('Material texture did not load');}, error => {texturePromises.set(promise,'failed');assetFailures.push(String(error));});
    }
    if (texturePromises.get(promise)==='pending') pending++;
  }
  for (const texture of textures) {
    if (texture.isRenderTargetTexture) continue;
    const images = Array.isArray(texture.image) ? texture.image : [texture.image];
    for (const image of images) {
      if (!image) {pending++;continue;}
      if (image instanceof HTMLImageElement) {
        if (!image.complete) pending++;
        else if (!image.naturalWidth && !assetFailures.includes(image.currentSrc || image.src)) assetFailures.push(image.currentSrc || image.src || texture.name);
      }
    }
  }
  return pending;
}
async function waitForReadyDependencies(token, failureStart, deadline) {
  const dependencies=[['aircraft',view.helicopter.userData.ready],['models',view.assets?.preload()],
    ['sky',view.skyReady],['backdrop',view.backdropReady]];
  let timer;
  const result=await Promise.race([
    Promise.allSettled(dependencies.map(([,promise])=>promise)),
    new Promise(resolve=>{timer=setTimeout(()=>resolve(null),Math.max(0,deadline-performance.now()));})
  ]);
  clearTimeout(timer);
  if(token!==serial)return;
  if(!result)assetFailures.push('Timed out waiting for aircraft, sky or backdrop readiness after 60 seconds');
  else for(const [index,state] of result.entries()) {
    if(state.status==='rejected')assetFailures.push(`${dependencies[index][0]} readiness rejected: ${state.reason}`);
    else if(state.value===false&&!view.compatibility)assetFailures.push(`${dependencies[index][0]} readiness failed`);
  }
  assetReadiness.failed=assetFailures.slice(failureStart);
}
async function waitForSceneAssets(token, failureStart, deadline) {
  let stableFrames=0;
  while (token===serial && performance.now()<deadline) {
    const pendingTextures=pendingSceneTextures();
    const pendingSky=view.skyAssetStatus==='loading'||view.backdropAssetStatus==='loading';
    assetReadiness={ready:false,pendingImages:pendingImages.size,pendingLoads:pendingLoads.size,pendingTextures,pendingSky,
      completedImages,completedLoads,failed:assetFailures.slice(failureStart),settledAt:null};
    if (!pendingImages.size&&!pendingLoads.size&&!pendingTextures&&!pendingSky) stableFrames++;else stableFrames=0;
    note=`Loading scene assets: ${pendingImages.size} images / ${pendingLoads.size} loader requests / ${pendingTextures} texture waits.`;
    renderStatus();
    if(stableFrames>=2){
      assetReadiness.ready=assetReadiness.failed.length===0;
      assetReadiness.settledAt=new Date().toISOString();
      return;
    }
    await reviewFrame();
  }
  if(token===serial)assetReadiness.failed.push('Timed out waiting for scene textures after 60 seconds');
}
const DT = 1 / 60;
const SOURCE_BASELINE = params.get('baseline') || '4e67d81db5dbd122dcdf2f4b5a34ef1655453feb';

window.addEventListener('error', event => { errors.push(String(event.message)); });
window.addEventListener('unhandledrejection', event => { errors.push(String(event.reason)); });
function setBusy(value) {
  busy = value;
  for (const control of controls) control.disabled = value || !!batch?.active;
  $('review-pause').disabled = value || !!batch?.active || !flight;
  $('review-batch-stop').disabled = !batch?.active || !!batch.stopRequested;
}
function describeError(error) {
  note = `Error: ${error.message || error}`;
  errors.push(note);
  setBusy(false);
  if (!view || !game) status.textContent = note;
  else renderStatus();
}
function renderStatus() {
  if (!view || !game) return;
  const p = game.player;
  const costs = lastCosts || {};
  const renderer = physicalRenderer.compatibility ? 'Canvas fallback'
    : physicalRenderer.softwareGL ? forceHighEffects && settings.quality === 'high'
      ? 'software WebGL, forced High effects for shader review' : 'software WebGL'
    : 'hardware WebGL';
  status.replaceChildren();
  const heading = document.createElement('b');
  heading.textContent = `${game.mission.name} · ${buildLabel} · ${settings.quality === 'low' ? 'Performance' : 'High'} · ${assetReadiness.ready ? 'READY' : assetReadiness.failed.length ? 'ASSET ERROR' : 'LOADING'}`;
  status.append(heading, document.createElement('br'));
  status.append(`${mode === 'fixture' ? 'Frozen fixture' : running ? 'Tick-driven flight' : 'Paused flight'} · ${renderer} · t=${game.time.toFixed(2)} s`, document.createElement('br'));
  status.append(`${costs.calls ?? '—'} draws / ${Number(costs.triangles || 0).toLocaleString()} triangles · ${canvas.width} × ${canvas.height}`, document.createElement('br'));
  if (physicalRenderer.softwareGL || physicalRenderer.compatibility) {
    const warning = document.createElement('span'); warning.className = 'warning';
    warning.textContent = 'Software renderer: visual review only; no hardware performance claim.';
    status.append(warning, document.createElement('br'));
  }
  if (errors.length) {
    const warning=document.createElement('span'); warning.className='warning';
    warning.textContent=`${errors.length} captured error(s): ${errors.at(-1).slice(0,180)}`;
    status.append(warning,document.createElement('br'));
  }
  if(batch){
    const progress=document.createElement('b');
    progress.textContent=batch.active
      ? `BATCH ${Math.min(batch.stage+1,MISSIONS.length)} / ${MISSIONS.length} · ${batch.phase}${batch.stopRequested?' · stopping after the current operation':''}`
      : batch.summary;
    status.append(progress,document.createElement('br'));
  }
  if (note) status.append(note);
  const label = mode === 'fixture' ? `FROZEN · ${$('review-pose').selectedOptions[0].text}` : `APPROACH · ${game.contract.title}`;
  $('review-flight').textContent = `${label}   |   ALT ${p.y.toFixed(1)} m   |   HULL ${Math.round(p.hp)}   |   RESCUED ${game.rescuedCount} / ${game.totalRescues}`;
}
function render(dt = 0) {
  if (!view || !game) return;
  needsRender = false;
  // Aggregate every draw in this frame, including composer passes. Three's
  // default counter otherwise reports only the final full-screen output pass.
  view.renderer.info?.reset?.();
  if (view.renderer.info) view.renderer.info.autoReset = false;
  view.update(dt, game.time);
  renderedFrames++;
  const info = view.renderer.info;
  lastCosts = info ? {calls: info.render.calls, triangles: info.render.triangles,
    points: info.render.points, lines: info.render.lines,
    geometries: info.memory?.geometries ?? null, textures: info.memory?.textures ?? null,
    programs: info.programs?.length ?? null} : null;
}
function round(n) { return Number(Number(n).toFixed(5)); }
function pose() {
  const p = game.player;
  return {time: round(game.time), ticks: simTicks, player: [p.x,p.y,p.z].map(round),
    velocity: [p.vx,p.vy || 0,p.vz].map(round), heading: round(p.angle),
    camera: view.camera.position.toArray().map(round), look: view.look.toArray().map(round),
    fov: round(view.camera.fov), rescued: game.rescuedCount, contract: game.contract.status,
    progress: game.contract.progress};
}
function drain() {
  for (const event of game.drainEvents()) {
    view.event(event);
    if (['approachGate','rescue','contractComplete','damage','complete','gameOver'].includes(event.type)) {
      events.push({type:event.type,time:round(game.time),gate:event.gate ?? null,siteIndex:event.siteIndex ?? null,reward:event.reward ?? null});
    }
  }
}
function settleCamera() {
  // Let FlightView calculate its own camera target and damping. Briefing state
  // advances the camera but not cars, effects or simulation. No camera formula
  // is copied into this fixture, so both builds use the production camera.
  const savedState = game.state;
  const renderScene = view.renderer.render;
  game.state = 'briefing';
  view.renderer.render = () => {};
  try { for (let i = 0; i < 120; i++) view.update(DT, game.time); }
  finally { view.renderer.render = renderScene; game.state = savedState; }
  render();
}
async function reset({startFlight = false} = {}) {
  const token = ++serial;
  const failureStart=assetFailures.length;
  const assetDeadline=performance.now()+ASSET_TIMEOUT_MS;
  assetReadiness={ready:false,pendingImages:0,pendingLoads:0,pendingTextures:0,failed:[],settledAt:null};
  if (recording) stopRecording();
  running = false;
  setBusy(true);
  note = 'Loading scene…'; renderStatus();
  settings.quality = $('review-quality').value;
  settings.reduceMotion = $('review-reduced').checked;
  if (!view) {
    view = new FlightView(canvas, settings);
    physicalRenderer = capturePhysicalRenderer();
  }
  if (view.renderer.debug && !view.renderer.debug.onShaderError) {
    view.renderer.debug.onShaderError = (gl,program,vertex,fragment) => {
      errors.push(['Shader error',gl.getProgramInfoLog(program),gl.getShaderInfoLog(vertex),gl.getShaderInfoLog(fragment)].filter(Boolean).join('\n'));
      renderStatus();
    };
  }
  applyReviewEffects();
  game = new FlightGame({stage: Number($('review-mission').value), aircraft: $('review-aircraft').value, difficulty: 'rookie'});
  game.chooseApproachContract(); game.acceptContract(); game.start();
  view.setGame(game);
  simTicks = 0; accumulator = 0; events = []; samples = []; frameTimes = [];
  flightWall = 0; wallStart = null; flight = startFlight;
  mode = startFlight ? 'flight' : 'fixture';
  if (!startFlight) {
    game.time = 12;
    game.updateMovingRescues(); game.updateMapHazards();
    const target = game.rescues[game.contract.siteIndex];
    const [first, second] = game.contract.gates;
    const selectedPose = $('review-pose').value;
    let position = selectedPose === 'departure' ? first : second;
    const dx = target.x - second.x, dz = target.z - second.z;
    const length = Math.hypot(dx,dz) || 1;
    if (selectedPose === 'pickup') position = {x:target.x-dx/length*14,z:target.z-dz/length*14,y:game.pickupAltitude(target)};
    const aim = selectedPose === 'departure' ? second : target;
    Object.assign(game.player, {x:position.x,y:position.y,z:position.z,vx:0,vy:0,vz:0,
      angle:Math.atan2(aim.x-position.x,-(aim.z-position.z)),invulnerable:0});
    game.enemies = []; game.shots = [];
    game.pause();
    // Fixture time is not elapsed gameplay and is recorded as such.
    game.drainEvents();
  }
  await waitForReadyDependencies(token,failureStart,assetDeadline);
  if (token !== serial) return;
  await waitForSceneAssets(token,failureStart,assetDeadline);
  if (token !== serial) return;
  settleCamera();
  await reviewFrame();
  render(0);
  note = assetReadiness.ready
    ? startFlight ? 'Assets ready. Real 60 Hz game inputs; camera and geometry are unchanged.' : 'Assets ready. Actual game render at a fixed pose; this is not a completed flight.'
    : `Asset readiness failed: ${assetReadiness.failed.join('; ')}`;
  samples.push(pose());
  setBusy(false);
  renderStatus();
  updateUrl();
  if(assetReadiness.ready)window.dispatchEvent(new Event('nc-review-ready'));
  if (startFlight) { running = true; previousTime = 0; wallStart = performance.now(); }
}
function controller() {
  const target = game.target, p = game.player, plane = game.aircraft === 'airplane';
  if (!target) return {};
  const range = Math.hypot(target.x-p.x,target.z-p.z), lead = Math.min(1.7,range/23);
  const dx = target.x+(target.vx||0)*lead-p.x, dz = target.z+(target.vz||0)*lead-p.z;
  const desired = Math.atan2(dx,-dz), turn = Math.atan2(Math.sin(desired-p.angle),Math.cos(desired-p.angle));
  const gate = target.type === 'approach-gate';
  const altitude = gate ? target.y : game.pickupAltitude(target);
  const release = !plane && !gate && range < game.rescueRadius-1;
  const nearest = game.nearestEnemy(68,plane);
  return {moveX:plane?clamp(turn*3,-1,1):release?0:clamp(dx/7,-1,1),
    moveZ:plane?1:release?0:clamp(dz/7,-1,1),vertical:clamp((altitude-p.y)/2,-1,1),
    firing:true,autoAim:plane,aimX:nearest?.x,aimZ:nearest?.z,aimActive:!!nearest,
    shield:p.shieldCd<=0,rocket:!!nearest&&Math.hypot(nearest.x-p.x,nearest.z-p.z)<55};
}
function tick() {
  if (game.state !== 'playing') return;
  game.tick(DT,controller()); simTicks++; drain();
  if (simTicks%60===0) samples.push(pose());
  if (game.contract.status === 'complete' || game.state !== 'playing' || game.time >= 120) {
    running = false;
    game.pause();
    note = game.contract.status === 'complete' ? 'Approach completed through a real successful pickup.' : `Flight stopped: ${game.state} / ${game.contract.status}.`;
    if (recording) stopRecording();
  }
}
function updateUrl() {
  const url = new URL(location.href);
  for (const [key,value] of Object.entries({stage:$('review-mission').value,aircraft:$('review-aircraft').value,
    quality:settings.quality,pose:$('review-pose').value,reduced:settings.reduceMotion?'1':'0',hud:$('review-hud').checked?'1':'0'})) url.searchParams.set(key,value);
  history.replaceState(null,'',url);
}
function viewport() {
  return {width:innerWidth,height:innerHeight,dpr:devicePixelRatio,canvasWidth:canvas.width,canvasHeight:canvas.height};
}
function atmosphereMetadata() {
  const image=view.skyTexture?.image;
  const terrainSurfaces=[],worldSurfaces=[],seenTerrainMaterials=new Set(),seenWorldMaterials=new Set();
  view.scene.traverse(object=>{
    for(const material of Array.isArray(object.material)?object.material:[object.material]){
      if(material&&!seenWorldMaterials.has(material)){
        seenWorldMaterials.add(material);
        const finish=material.userData.facadeSurface??material.userData.landmarkFinish??material.userData.terrainTransitions;
        if(finish){
          const texture=material.map,image=texture?.image;
          worldSurfaces.push({material:material.name||object.name,kind:material.userData.facadeSurface?'facade':material.userData.landmarkFinish?'landmark':'terrain',
            ...finish,textureName:texture?.name??null,width:image?.naturalWidth??image?.width??0,height:image?.naturalHeight??image?.height??0});
        }
      }
      if(!material?.userData?.alpineSurface||seenTerrainMaterials.has(material))continue;
      seenTerrainMaterials.add(material);
      const texture=material.map,image=texture?.image;
      terrainSurfaces.push({...material.userData.alpineSurface,textureName:texture?.name??null,
        width:image?.naturalWidth??image?.width??0,height:image?.naturalHeight??image?.height??0});
    }
  });
  const landscape=['remaster-mountain-0','remaster-mountain-1'].map(name=>{
    const mesh=view.scene.getObjectByName(name);
    return mesh?{name,visible:mesh.visible,profile:mesh.userData.landscapeProfile??null}:null;
  }).filter(Boolean);
  return {
    mapKind:game.mission.mapKind, environmentKind:view.envKind??null,
    sky:view.skyAssetSnapshot?{...view.skyAssetSnapshot}:{kind:view.skyAssetKind??null,
      status:view.skyAssetStatus??'baseline-analytic',textureName:view.skyTexture?.name??null,
      width:image?.naturalWidth??image?.width??null,height:image?.naturalHeight??image?.height??null,
      photoMix:view.skyMaterial?.uniforms.skyPhotoMix?.value??null},
    backdrop:view.backdropSnapshot?{...view.backdropSnapshot}:view.backdropAssetStatus?
      {kind:view.backdropKind??null,status:view.backdropAssetStatus}:null,
    landscape,terrainSurfaces,worldSurfaces,lighting:snapshotMissionLighting(view)
  };
}
function receipt() {
  const gpu = physicalRenderer.name;
  const ordered = [...frameTimes].sort((a,b)=>a-b);
  const percentile = p => ordered.length ? round(ordered[Math.min(ordered.length-1,Math.floor(ordered.length*p))]) : null;
  return {schema:'night-chopper-lifelike-review/v1',capturedAt:new Date().toISOString(),buildLabel,source,
    sourceProvenance,renderedFrame:renderedFrames,
    batch:batch?.active?{id:batch.id,index:batch.stage,total:MISSIONS.length}:null,
    comparisonBaseline:SOURCE_BASELINE,mode,mission:game.mission.name,mapKind:game.mission.mapKind,stage:game.stage,aircraft:game.aircraft,
    fixture:mode==='fixture'?{name:$('review-pose').value,time:12,settlingSteps:120}:null,
    settings:{...settings},viewport:viewport(),atmosphere:atmosphereMetadata(),
    renderer:{name:gpu,compatibility:physicalRenderer.compatibility,softwareGL:physicalRenderer.softwareGL,
      forcedHighEffectsForShaderReview:forceHighEffects && settings.quality === 'high' && !physicalRenderer.compatibility,
      baselineQualityGuardOverride:baselineEffectsOverride,
      skyAsset:view.skyAssetStatus??'baseline-analytic',
      shadowMapEnabled:view.renderer.shadowMap?.enabled,bloomEnabled:!!view.bloomPass?.enabled,
      waterReflection:view.waterReflection?{...view.waterReflection.stats}:null,
      memoryAndTotalFrameDraws:lastCosts},assetReadiness:{...assetReadiness},pose:pose(),events,samples,
    timing:{wallSeconds:round(flightWall),simulationSeconds:round(simTicks*DT),frames:frameTimes.length,
      p50Ms:percentile(.5),p95Ms:percentile(.95),p99Ms:percentile(.99),
      hardwarePerformanceEvidence:assetReadiness.ready&&!errors.length&&mode==='flight'&&!forceHighEffects&&!physicalRenderer.compatibility&&!physicalRenderer.softwareGL&&document.visibilityState==='visible'&&document.hasFocus(),
      note:'Render-cost totals include shadow/composer passes; timing is observed wall time, not a benchmark. Fixtures never claim gameplay completion.'},
    visible:document.visibilityState==='visible',focused:document.hasFocus(),errors:[...errors],
    approach:{status:game.contract.status,gateCount:events.filter(e=>e.type==='approachGate').length,
      successfulPickup:events.some(e=>e.type==='rescue'&&e.siteIndex===game.contract.siteIndex)}};
}
async function postCapture(blob,name) {
  const response=await fetch('/__review_capture?name='+encodeURIComponent(name),{
    method:'POST',headers:{'Content-Type':blob.type||'application/octet-stream','X-Night-Chopper-Review':'1'},body:blob,
    signal:AbortSignal.timeout(30000)
  });
  if(!response.ok)throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0,160)}`);
  const confirmation=await response.json();
  if(confirmation.saved!==name||confirmation.bytes!==blob.size)throw new Error(`The evidence server did not confirm the complete ${name}.`);
  return true;
}
async function download(blob,name) {
  if (localCapture) {
    note=`Saving ${name} to the local evidence server…`;renderStatus();
    try {
      await postCapture(blob,name);
      note=`Saved ${name} to the local evidence folder (${blob.size.toLocaleString()} bytes).`;renderStatus();
      return true;
    } catch(error) {
      note=`Local evidence save failed: ${error.message||error}. Trying a browser download.`;renderStatus();
    }
  }
  const url=URL.createObjectURL(blob),link=document.createElement('a');
  link.href=url;link.download=name;link.hidden=true;document.body.append(link);link.click();link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
  if(!localCapture){note=`Browser download requested: ${name}. Check Downloads to verify the saved file.`;renderStatus();}
  return false;
}
function filename(extension) {
  const captureMode=mode==='fixture'?`fixture-${$('review-pose').value}`:mode;
  return `night-chopper-${buildLabel}-${game.stage+1}-${settings.quality}-${game.aircraft}-${captureMode}-${round(game.time)}.${extension}`;
}
async function saveRender() {
  render(0);
  const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
  if(!blob)throw new Error('The game canvas did not produce a PNG.');
  await download(blob,filename('png'));
}
async function saveReceipt() {
  await download(new Blob([JSON.stringify(receipt(),null,2)],{type:'application/json'}),filename('json'));
}
async function captureFramePair() {
  render(0);
  // Freeze the matching metadata before yielding to PNG encoding or uploads.
  // The scene stays paused, and batch guards reject any intervening resize.
  const metadata=receipt(), imageName=filename('png'), receiptName=filename('json');
  const image=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
  if(!image)throw new Error('The game canvas did not produce a PNG.');
  return {image,imageName,receiptName,receipt:metadata};
}
async function beginMissionBatch() {
  if(batch?.active||busy)return;
  if(!localCapture)throw new Error('Open the compiled local review with capture=1 to save a ten-mission batch.');
  if(!/^[A-Za-z0-9_.-]+$/.test(buildLabel))throw new Error('The review label must use letters, numbers, dots, hyphens or underscores.');
  if(!sourceProvenance?.productionInputHash)throw new Error('Build the standalone review before capturing a batch; source metadata is required.');
  if(!sourceProvenance.requestedSourceMatches)throw new Error('The source query does not match the compiled Git revision.');
  if(recording)throw new Error('Stop the flight recording before starting a mission batch.');
  running=false;
  game.pause();
  const session={id:crypto.randomUUID(),buildLabel,source,sourceProvenance,
    productionInputHash:sourceProvenance.productionInputHash,comparisonBaseline:SOURCE_BASELINE,
    fixture:$('review-pose').value,fixtureTime:12,camera:'close',aircraft:$('review-aircraft').value,
    quality:$('review-quality').value,reduceMotion:$('review-reduced').checked,
    viewport:viewport(),renderer:{...physicalRenderer},
    forcedHighEffectsForShaderReview:forceHighEffects,
    note:'Actual game-canvas fixtures, captured sequentially from the visible authored review UI. No gameplay completion or hardware performance claim.'};
  batch={active:true,id:session.id,stage:0,phase:'preparing',stopRequested:false,summary:''};
  setBusy(false);
  const guard=()=>{
    if(document.visibilityState!=='visible')throw new Error('The review tab was hidden. Keep it visible and start a new matched batch.');
    if(JSON.stringify(viewport())!==JSON.stringify(session.viewport))throw new Error('The viewport changed during capture. Restore the desired dimensions and start a new batch.');
    if(errors.length)throw new Error(`Runtime errors prevent batch acceptance: ${errors.at(-1)}`);
  };
  let manifest;
  try {
    manifest=await captureMissionBatch({missions:MISSIONS,session,guard,
      isStopped:()=>batch.stopRequested,
      prepare:async stage=>{
        $('review-mission').value=String(stage);
        // Paint visible progress before the next real scene is constructed.
        await reviewFrame();
        await reset();
      },
      capture:captureFramePair,
      save:postCapture,
      onProgress:({stage,mission,phase})=>{
        batch.stage=stage;batch.phase=phase;
        note=`${mission.name}: ${phase}. The selected stock Close camera, time, quality and dimensions stay fixed.`;
        renderStatus();
      }
    });
    batch.phase='saving manifest';renderStatus();
    const manifestName=`night-chopper-${buildLabel}-ten-missions-${session.quality}-${session.aircraft}-fixture-${session.fixture}-12-batch.json`;
    try {
      await postCapture(new Blob([JSON.stringify(manifest,null,2)],{type:'application/json'}),manifestName);
      batch.summary=`BATCH ${manifest.status.toUpperCase()} · ${manifest.completed} / ${MISSIONS.length} PNG + receipt pairs saved`;
      note=manifest.failure?`${manifest.failure.message} Manifest: ${manifestName}.`:`Manifest saved: ${manifestName}.`;
    } catch(error) {
      batch.summary=`BATCH SAVE ERROR · ${manifest.completed} / ${MISSIONS.length} pairs confirmed before manifest upload`;
      note=`Manifest was not saved: ${error.message||error}. The batch is not accepted as complete.`;
    }
  } finally {
    batch.active=false;
    setBusy(false);
    renderStatus();
  }
}
function stopRecording() { if (recording?.state === 'recording') recording.stop(); }
async function beginRecording() {
  if (recording) { stopRecording(); return; }
  if (!canvas.captureStream || !window.MediaRecorder) { note='This browser does not support canvas recording.';renderStatus();return; }
  await reset({startFlight:true});
  recordingChunks=[];recordingStream=canvas.captureStream(30);
  const mime=['video/webm;codecs=vp9','video/webm;codecs=vp8','video/webm'].find(t=>MediaRecorder.isTypeSupported(t));
  recording=new MediaRecorder(recordingStream,{...(mime?{mimeType:mime}:{}),videoBitsPerSecond:8000000});
  recording.ondataavailable=e=>{if(e.data.size)recordingChunks.push(e.data);};
  recording.onstop=async()=>{
    // Snapshot both artifacts before yielding to uploads so a later scene reset
    // cannot attach a different mission's metadata to the captured flight.
    const videoBlob=new Blob(recordingChunks,{type:recording.mimeType}),videoName=filename('webm');
    const receiptBlob=new Blob([JSON.stringify(receipt(),null,2)],{type:'application/json'}),receiptName=filename('json');
    recordingStream.getTracks().forEach(t=>t.stop());recording=null;recordingStream=null;recordingChunks=[];
    $('review-record').textContent='Record flight';
    const videoSaved=await download(videoBlob,videoName);
    const receiptSaved=await download(receiptBlob,receiptName);
    note=videoSaved&&receiptSaved?'Saved actual game-canvas flight and matching receipt to the local evidence folder. DOM HUD is not encoded.':'Requested browser downloads of the actual flight and receipt; verify both in Downloads. DOM HUD is not encoded.';renderStatus();
  };
  recording.start(1000);$('review-record').textContent='Stop recording';
  note='Recording real canvas at wall-clock speed; no DOM HUD or audio.';renderStatus();
}
function frame(now) {
  requestAnimationFrame(frame);
  if (!view || !game || busy) { previousTime=now;return; }
  const elapsed=previousTime?(now-previousTime)/1000:DT;previousTime=now;
  if (running) {
    // Paused/background time is excluded. Slow software rendering is reported,
    // never presented as evidence for a 60 fps target.
    if (document.visibilityState!=='visible') { running=false;game.pause();note='Paused because the review tab was hidden.';renderStatus();return; }
    const delta=Math.min(elapsed,1);accumulator+=delta;flightWall+=elapsed;
    frameTimes.push(elapsed*1000);
    while(accumulator>=DT&&running){tick();accumulator-=DT;}
    render(delta);
  } else if (needsRender) {
    // READY fixtures have already awaited and rendered every scene texture.
    // Keep their composited canvas still; do not saturate a software renderer
    // with identical frames while the reviewer is trying to use the controls.
    render(0);
  }
  if(now-lastStatus>250){lastStatus=now;renderStatus();}
}

for(const id of ['review-mission','review-pose','review-aircraft','review-quality','review-reduced']) $(id).addEventListener('change',()=>reset().catch(describeError));
$('review-hud').onchange=()=>{document.body.classList.toggle('hide-hud',!$('review-hud').checked);updateUrl();};
$('review-reset').onclick=()=>reset().catch(describeError);
$('review-run').onclick=()=>reset({startFlight:true}).catch(describeError);
$('review-pause').onclick=()=>{
  if(!flight)return;
  running=!running;if(running){game.state='playing';previousTime=0;}else game.pause();
  needsRender = !running;
  $('review-pause').textContent=running?'Pause':'Resume';renderStatus();
};
$('review-step').onclick=async()=>{
  try {
    if(!flight)await reset({startFlight:true});
    running=false;game.state='playing';
    for(let i=0;i<60&&game.state==='playing';i++){tick();render(DT);}
    game.pause();running=false;renderStatus();
  }catch(error){describeError(error);}
};
$('review-png').onclick=()=>saveRender().catch(describeError);
$('review-png').title='Save the actual game canvas as PNG (P). With capture=1, save to the local evidence server.';
$('review-receipt').onclick=()=>saveReceipt().catch(describeError);
$('review-receipt').title='Save the matching render receipt as JSON (J). With capture=1, save to the local evidence server.';
$('review-batch').onclick=()=>beginMissionBatch().catch(describeError);
$('review-batch-stop').onclick=()=>{
  if(!batch?.active)return;
  batch.stopRequested=true;
  setBusy(busy);
  renderStatus();
};
$('review-record').onclick=()=>beginRecording().catch(describeError);
$('review-clean').onclick=()=>document.body.classList.add('clean');
$('show-tools').onclick=()=>document.body.classList.remove('clean');
window.addEventListener('keydown',event=>{
  if(event.key==='Escape')document.body.classList.remove('clean');
  if(event.repeat||event.ctrlKey||event.altKey||event.metaKey||busy||batch?.active||!view||!game)return;
  if(event.target?.closest?.('input,select,textarea,[contenteditable="true"]'))return;
  const key=event.key.toLowerCase();
  if(key==='p'){event.preventDefault();saveRender().catch(describeError);}
  if(key==='j'){event.preventDefault();saveReceipt().catch(describeError);}
});
window.addEventListener('resize',()=>{needsRender=true;});
canvas.addEventListener('webglcontextrestored',()=>{needsRender=true;});
window.addEventListener('beforeunload',()=>{stopRecording();view?.dispose();window.Image=nativeImage;manager.itemStart=managerStart;manager.itemEnd=managerEnd;manager.itemError=managerError;});
requestAnimationFrame(frame);
reset().catch(describeError);
