/* Load synchronously before the game module on the two isolated review builds. */
(() => {
  'use strict';
  const config = Object.freeze({...window.NC_PACING_CONFIG});
  const presets = {
    'harbor-high': {stage:0, mission:'Harbor Lights', quality:'high'},
    'fire-high': {stage:7, mission:'Wildfire Reach', quality:'high'},
    'rain-low': {stage:6, mission:'Rainfall Basin', quality:'low'}
  };
  const preset = presets[config.scenario];
  // Three dispatches this event at construction in the actual production bundles.
  // Ignore Scenes produced by GLTFLoader; capture the scene actually passed to render.
  const devtools = window.__THREE_DEVTOOLS__ || (window.__THREE_DEVTOOLS__ = new EventTarget());
  let renderer = null, renderedScene = null, rendererCount = 0;
  let originalAutoReset, gl, timerExt, previousRandom;
  let gpuRequested = 0;
  const pending = [];
  const gpu = {supported:false, cadenceFrames:8, attempted:0, completed:0, disjoint:0,
    lostOrUnready:0, skippedBusy:0, scope:'Commands issued by the game rAF callback'};
  devtools.addEventListener('observe', ({detail:object}) => {
    if (!object?.isWebGLRenderer || object.domElement?.id !== 'game-canvas') return;
    renderer = object;
    rendererCount++;
    const render = object.render;
    object.render = function(scene, camera) {
      renderedScene = scene;
      return render.call(this, scene, camera);
    };
  });
  function startVisualRandom() {
    // Real flight simulation has a per-stage RNG. Normalize visual burst/shake draws
    // starting at mission entry. Only the disposable document is affected.
    previousRandom = Math.random;
    let state = 0x4e4302;
    Math.random = () => {
      state = (Math.imul(1664525, state) + 1013904223) >>> 0;
      return state / 4294967296;
    };
  }
  function checkFlightScene() {
    const craft = renderedScene?.children?.filter(o => o.userData?.asset === 'helicopter-niko') || [];
    const matched = config.build === 'v6' ? craft.length === 0 :
      craft.length === 1 && craft[0].visible && craft[0].userData.status === 'ready' && !!craft[0].userData.model;
    modelAssetReceipt.activeAircraft = {adapterCount:craft.length, status:craft[0]?.userData.status || null};
    if (!renderedScene || !matched) return 'Selected aircraft model missing, unparsed or fallback';
    if (renderer.shadowMap.enabled !== (preset.quality === 'high')) return 'Effective shadow tier mismatch';
    const ratio = Math.min(devicePixelRatio || 1, preset.quality === 'high' ? 1.7 : .9);
    if (renderer.getPixelRatio() !== ratio) return 'Effective renderer pixel ratio mismatch';
    setup.renderEffects = {shadows:renderer.shadowMap.enabled, pixelRatio:renderer.getPixelRatio(),
      antialias:gl.getContextAttributes().antialias, visualRandomSeed:0x4e4302};
    return null;
  }
  function finishPending(discard = false) {
    if (!timerExt) return;
    const disjoint = gl.getParameter(timerExt.GPU_DISJOINT_EXT);
    for (let i = pending.length - 1; i >= 0; i--) {
      const item = pending[i];
      const ready = !disjoint && gl.getQueryParameter(item.query, gl.QUERY_RESULT_AVAILABLE);
      if (!ready && !disjoint && !discard) continue;
      if (ready) {
        const ns = gl.getQueryParameter(item.query, gl.QUERY_RESULT);
        if (Number.isFinite(ns) && ns > 0) {
          item.row.gpuMs = ns / 1e6;
          gpu.completed++;
        } else gpu.lostOrUnready++;
      } else if (disjoint) gpu.disjoint++;
      else gpu.lostOrUnready++;
      gl.deleteQuery(item.query);
      pending.splice(i, 1);
    }
  }
  function beginGpu() {
    if (!timerExt || gpuRequested++ % gpu.cadenceFrames) return null;
    finishPending();
    if (pending.length >= 8 || gl.getQuery(timerExt.TIME_ELAPSED_EXT, gl.CURRENT_QUERY)) {
      gpu.skippedBusy++;
      return null;
    }
    const q = gl.createQuery();
    if (q) {
      gl.beginQuery(timerExt.TIME_ELAPSED_EXT, q);
      gpu.attempted++;
    }
    return q;
  }
  const $ = id => document.getElementById(id);
  const events = [], frames = [], longTasks = [], errors = new Set();
  const nativeRaf = window.requestAnimationFrame.bind(window);
  const callbacks = new WeakMap(), renderCallbacks = new Set();
  let current = null, phase = 'idle', firstWarm = null, firstFrame = null, prev = null;
  let setup, environment, startSize, result = null, longObserver = null, actionIndex = 0;
  let modelAssetReceipt = null;
  let captureStartClock = null;
  let lastScene = null, registeredContexts = false, scheduledGameCallbacks = 0;
  let browserHasLongTasks = false, deadlineTimer = null, lastSampledState = 0;
  let expectedGameRequests = 0, gameCallbacksObserved = 0;
  const scriptActions = [
    [4000, 'keydown', 'Space'], [9000, 'keyup', 'Space'],
    [11000, 'keydown', 'KeyQ'], [11150, 'keyup', 'KeyQ'],
    [14000, 'keydown', 'KeyE'], [14150, 'keyup', 'KeyE']
  ];
  const phaseActive = () => phase === 'warmup' || phase === 'capture';
  const visibility = () => ({ visible: document.visibilityState === 'visible', focused: document.hasFocus() });
  const enter = (type, data = {}) => events.push({ t: performance.now(), type, phase, ...data });
  function invalid(reason) {
    if (!errors.has(reason)) { errors.add(reason); enter('invalid', {reason}); }
  }
  function viewport() {
    const canvas = $('game-canvas');
    return {width: innerWidth, height: innerHeight, dpr: devicePixelRatio,
      canvasWidth: canvas.width, canvasHeight: canvas.height,
      visualScale: window.visualViewport?.scale ?? 1,
      screenWidth: screen.width, screenHeight: screen.height, colorDepth: screen.colorDepth};
  }
  function recordFocus(event) {
    const state = visibility();
    enter(event.type, state);
    if (phaseActive() && (!state.focused || !state.visible || ['blur', 'pagehide','freeze'].includes(event.type))) {
      stop('Focus, visibility, or page lifecycle interrupted');
    }
  }
  enter('installed', visibility());
  for (const name of ['focus','blur','pageshow','pagehide']) window.addEventListener(name, recordFocus);
  for (const name of ['visibilitychange','freeze','resume']) document.addEventListener(name, recordFocus);
  window.addEventListener('resize', () => {
    if (phaseActive()) { enter('resize', viewport()); invalid('Window resized'); }
  });
  for (const name of ['keydown','keyup','pointerdown','pointermove','wheel','touchstart']) {
    window.addEventListener(name, e => {
      if (phaseActive() && e.isTrusted) invalid('Unscripted operator input: ' + name);
    }, {capture:true, passive:true});
  }
  window.addEventListener('error', event => {
    if (phaseActive()) { enter('error', {message: event.message || 'Resource/error event'}); invalid('Game or resource error'); }
  }, true);
  window.addEventListener('unhandledrejection', event => {
    if (phaseActive()) { enter('error', {message:String(event.reason)}); invalid('Unhandled rejection'); }
  });

  function appendLongTasks(entries) {
    for (const entry of entries) longTasks.push({t:entry.startTime, duration:entry.duration, name:entry.name});
  }
  if (window.PerformanceObserver?.supportedEntryTypes.includes('longtask')) {
    longObserver = new PerformanceObserver(list => appendLongTasks(list.getEntries()));
    longObserver.observe({type:'longtask', buffered:true});
    browserHasLongTasks = true;
  }
  function registerContextEvents(canvas) {
    if (registeredContexts) return;
    registeredContexts = true;
    for (const name of ['webglcontextlost','webglcontextrestored']) {
      canvas.addEventListener(name, () => { enter(name); if (phaseActive()) invalid(name); });
    }
  }
  function getEnvironment() {
    const canvas = $('game-canvas');
    registerContextEvents(canvas);
    // The game has already initialized this canvas; requesting the same established
    // context returns it. A Canvas fallback is rejected before making a GL request.
    const compat = document.body.classList.contains('compatibility');
    const gl = !compat && canvas.getContext('webgl2');
    const ext = gl && gl.getExtension('WEBGL_debug_renderer_info');
    const renderer = gl && (ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
    return { userAgent:navigator.userAgent, platform:navigator.platform, timeOrigin:performance.timeOrigin,
      webdriver:navigator.webdriver, viewport:viewport(), language:navigator.language,
      renderer:renderer || null, vendor:gl && (ext ? gl.getParameter(ext.UNMASKED_VENDOR_WEBGL) : gl.getParameter(gl.VENDOR)) || null,
      unmaskedRenderer:!!ext, webgl2:!!gl, compatibility:compat,
      glVersion:gl && gl.getParameter(gl.VERSION) || null,
      contextAttributes:gl && gl.getContextAttributes() || null,
      coarsePointer:matchMedia('(pointer:coarse)').matches, longTaskObserver:browserHasLongTasks,
      page:location.pathname, bundle:[...document.querySelectorAll('script[type=module][src]')].map(s=>new URL(s.src).pathname)
    };
  }
  function checkSurface() {
    const state = visibility();
    if (!state.focused || !state.visible) invalid('Game frame not visible and focused');
    if (!document.body.classList.contains('playing') || !$('overlay').hidden || !$('fatal').hidden) invalid('Nonplaying game state');
    if (document.body.classList.contains('compatibility')) invalid('Canvas compatibility renderer');
    if (startSize && (startSize.dpr !== devicePixelRatio || startSize.width !== innerWidth || startSize.height !== innerHeight ||
        startSize.canvasWidth !== $('game-canvas').width || startSize.canvasHeight !== $('game-canvas').height ||
        startSize.visualScale !== (window.visualViewport?.scale ?? 1))) invalid('Viewport, DPR, or drawing buffer changed');
    return state;
  }
  function scene(t) {
    const text = id => $(id).textContent;
    const state = {mission:text('district-label'), aircraft:text('aircraft-status'), crew:text('crew-count'),
      boss:$('boss-hud').hidden?'':text('boss-name'), hazard:$('flight-warning').hidden?'':text('warning-label'),
      toast:$('toast').classList.contains('visible')?text('toast'):'', shield:text('shield-status')==='ACTIVE',
      simulatorClock:text('flight-timer'), health:text('health')};
    // Log transitions and the in-game clock at 4 Hz. The game itself refreshes its HUD about every 75 ms.
    if (JSON.stringify(lastScene) !== JSON.stringify(state)) { events.push({t, type:'hud', phase, ...state}); lastScene = state; }
  }
  function runActions(t, elapsed) {
    while (true) {
      const [offset, type, code] = scriptActions[actionIndex % scriptActions.length];
      const due = Math.floor(actionIndex / scriptActions.length) * 20000 + offset;
      if (elapsed < due || due >= config.captureMs) break;
      window.dispatchEvent(new KeyboardEvent(type, {code, bubbles:true, cancelable:true}));
      events.push({t:performance.now(), rafTime:t, type:'scripted-key', phase, code, action:type, dueMs:due});
      actionIndex++;
    }
  }
  function stop(reason) {
    if (result) return result;
    if (reason) invalid(reason);
    const finalPhase = phase;
    if (originalAutoReset !== undefined) renderer.info.autoReset = originalAutoReset;
    if (previousRandom) Math.random = previousRandom;
    finishPending(true);
    phase = 'done';
    if (deadlineTimer) clearTimeout(deadlineTimer);
    if (longObserver) {
      appendLongTasks(longObserver.takeRecords());
      longObserver.disconnect();
    }
    const endT = performance.now();
    enter('finished', {previousPhase:finalPhase, ...visibility()});
    result = { schema:2, config, setup:setup || null, environment:environment || null,
      startUtc:new Date(performance.timeOrigin + (firstWarm ?? endT)).toISOString(),
      warmupStartT:firstWarm, captureStartT:firstFrame, captureEndT:frames.at(-1)?.t ?? null,
      endT, gpu, elapsedCaptureMs:firstFrame===null?null:(frames.at(-1)?.t ?? firstFrame)-firstFrame,
      physicalEligible:config.mode==='physical' && errors.size===0 && finalPhase==='capture',
      gameClock:{captureStart:captureStartClock, captureEnd:$('flight-timer')?.textContent || null},
      phase:'done', invalidReasons:[...errors], frames, events, longTasks, modelAssetReceipt,
      loop:{matchingCallbacks:renderCallbacks.size, capturedCallbacks:gameCallbacksObserved,
        expectedGameSchedulingPerFrame:1, intervals:frames.length},
      viewportEnd:$('game-canvas')?viewport():null };
    if (!errors.size && finalPhase==='capture') {
      try { result.canvasPng = $('game-canvas').toDataURL('image/png'); }
      catch (ex) { result.screenshotError = String(ex); }
    }
    window.dispatchEvent(new CustomEvent('nc-pacing-complete', {detail:result}));
    return result;
  }

  // Exact byte lengths in the GP01 manifest and isolated dist tree. These receipts
  // establish completed HTTP payloads; they do not establish model parsing or GPU use.
  const gp01Bytes = {
    'helicopter-niko':33860, 'helicopter-kyrie':33864, 'airplane-niko':25964,
    'airplane-kyrie':25968, 'boss-gunship':26040, 'boss-storm':24272, 'boss-interceptor':28724
  };
  function verifyModelReceipts() {
    const entries = [];
    for (const resource of performance.getEntriesByType('resource')) {
      const url = new URL(resource.name, location.href);
      if (!url.pathname.startsWith('/gp01/') || !url.pathname.endsWith('.glb')) continue;
      entries.push({path:url.pathname, sameOrigin:url.origin===location.origin, status:resource.responseStatus??null,
        decodedBytes:resource.decodedBodySize, responseEnd:resource.responseEnd,
        startTime:resource.startTime, initiatorType:resource.initiatorType});
    }
    modelAssetReceipt = {atT:performance.now(), entries};
    if (config.build==='v6') return entries.length===0 ? null : 'Baseline requested GP01 models';
    if (!['gp01','pr3'].includes(config.build)) return 'Unknown build for model verification';
    const expected = new Map(Object.entries(gp01Bytes).map(([k, bytes])=>['/gp01/'+k+'.glb',bytes]));
    const seen = new Set();
    for (const r of entries) {
      if (!expected.has(r.path) || !r.sameOrigin || !Number.isInteger(r.status) || r.status<200 || r.status>=300 ||
          r.decodedBytes!==expected.get(r.path) || !(r.startTime>=0 && r.responseEnd>0 &&
            r.startTime<=r.responseEnd && r.responseEnd<=modelAssetReceipt.atT)) return 'Invalid GP01 asset timing or byte receipt for '+r.path;
      seen.add(r.path);
    }
    const missing = [...expected.keys()].filter(path=>!seen.has(path));
    return missing.length ? 'Missing GP01 model receipt: '+missing.join(', ') : null;
  }
  function sampleBefore(t) {
    if (!phaseActive()) return null;
    if (firstWarm === null) { firstWarm = t; enter('warmup-start', {rafTime:t, ...visibility()}); }
    const state = checkSurface();
    if (errors.size) {stop(); return null;}
    if (phase === 'warmup' && t - firstWarm >= config.warmupMs && modelAssetReceipt===null) {
      const issue=verifyModelReceipts() || checkFlightScene();
      if (issue) { stop(issue); return null; }
      // Leave this boundary callback in warm-up so enumerating timings cannot inflate the first measured interval.
    } else if (phase === 'warmup' && modelAssetReceipt!==null) {
      phase = 'capture'; firstFrame = t; prev = null; captureStartClock=$('flight-timer').textContent; enter('capture-start', {rafTime:t, ...state});
    }
    if (phase === 'capture') runActions(t, t - firstFrame);
    renderer.info.reset(); // Manual frame boundary includes shadow-map draws in High.
    const renderFrameBefore = renderer.info.render.frame;
    const query = phase==='capture' && prev!==null ? beginGpu() : null;
    return {t, ...state, query, renderFrameBefore, callbackStart:performance.now()};
  }
  function sampleAfter(sample, endOfCallback) {
    if (!sample || !phaseActive()) return;
    const {t, callbackStart, focused, visible, query, renderFrameBefore} = sample;
    if (query) gl.endQuery(timerExt.TIME_ELAPSED_EXT);
    if (rendererCount!==1 || renderer.info.render.frame!==renderFrameBefore+1) invalid('Expected one scene render per game frame');
    gameCallbacksObserved++;
    if (scheduledGameCallbacks !== 1 || expectedGameRequests !== 1) invalid('Game callback was not uniquely self-scheduled');
    if (phase === 'capture' && prev !== null) {
      const dt = t - prev;
      if (!(dt > 0)) invalid('Duplicate or nonmonotonic game frame timestamp');
      const info = renderer.info;
      const row = {t, dt, cpu:endOfCallback-callbackStart, callbackStart, focused, visible, gpuMs:null,
        drawCalls:info.render.calls, triangles:info.render.triangles, geometries:info.memory.geometries,
        textures:info.memory.textures, programs:info.programs.length};
      if (!row.drawCalls || !row.triangles) invalid('No Three.js geometry drawn');
      frames.push(row);
      if (query) pending.push({query,row});
    }
    prev = t;
    if (t - lastSampledState >= 250) {
      if ($('district-label').textContent!==('LEVEL '+(preset.stage+1)+' / '+preset.mission.toUpperCase()) ||
        !$('aircraft-status').textContent.startsWith('HELICOPTER')) invalid('Flight mission or aircraft changed');
      scene(t); lastSampledState=t; }
    if (phase === 'capture' && t - firstFrame >= config.captureMs) stop();
  }

  // Both exact bundles' frame(now) callbacks contain these game-specific HUD operations.
  // Reuse one wrapper per callback. Native scheduling IDs and cancellation semantics are preserved.
  // No profiler animation loop is created.
  window.requestAnimationFrame = function(callback) {
    if (typeof callback !== 'function') return nativeRaf(callback);
    let entry = callbacks.get(callback);
    if (!entry) {
      const code = Function.prototype.toString.call(callback);
      const isGame = ['requestAnimationFrame','damage-vignette','crosshair'].every(s=>code.includes(s));
      entry = { isGame, run:null };
      if (isGame) { renderCallbacks.add(callback); if (phaseActive() && renderCallbacks.size !== 1) invalid('Multiple game callback identities'); }
      entry.run = function(t) {
        if (entry.isGame) {
          expectedGameRequests--;
          scheduledGameCallbacks=0;
        }
        const sample = entry.isGame ? sampleBefore(t) : null;
        const outer = current; current=callback;
        try { return callback.call(this,t); }
        finally { const end=performance.now(); current=outer; if (entry.isGame) sampleAfter(sample,end); }
      };
      callbacks.set(callback,entry);
    }
    if (entry.isGame) { expectedGameRequests++; if (current===callback) scheduledGameCallbacks++; }
    else if (phaseActive() && current===callback) invalid('Additional self-scheduling animation callback');
    return nativeRaf(entry.run);
  };
  function setCheck(id, value) {
    const el=$(id);
    if (el.checked!==value) { el.checked=value; el.dispatchEvent(new Event('change',{bubbles:true})); }
    if (el.checked!==value) throw new Error('Cannot set ' + id);
  }
  function start() {
    if (phase !== 'idle') throw new Error('Reload the review page for a new run');
    try {
      if (!preset || !['physical','smoke'].includes(config.mode) || preset.quality!==config.quality) throw new Error('Unknown review preset or mode');
      if (!config.runId || !config.commit || !Number.isFinite(config.warmupMs) || config.warmupMs<=0 ||
          !Number.isFinite(config.captureMs) || config.captureMs<=0) throw new Error('Invalid NC_PACING_CONFIG');
      if (!document.hasFocus() || document.visibilityState!=='visible') throw new Error('Focus the game window first');
      if (!$('menu') || $('menu').hidden || !$('loading').hidden || renderCallbacks.size!==1 || expectedGameRequests!==1) {
        throw new Error('Wait for the loaded game hangar and exactly one game animation loop');
      }
      document.querySelector('[data-pilot="niko"]').click();
      document.querySelector('[data-difficulty="rookie"]').click();
      document.querySelector('[data-aircraft="helicopter"]').click();
      document.querySelector('[data-mission="'+preset.stage+'"]').click();
      $('settings').click();
      setCheck('setting-sound',false); setCheck('setting-music',false);
      setCheck('setting-motion',false); setCheck('setting-coach',true);
      const quality = $('setting-quality'); quality.value=preset.quality; quality.dispatchEvent(new Event('change',{bubbles:true}));
      if (quality.value!==preset.quality) throw new Error('Could not set requested quality');
      document.querySelector('#dialog-actions button.primary').click();
      const saveData=JSON.parse(localStorage.getItem('night-chopper-afterlight-3d-v1'));
      const campaign=saveData.campaigns['helicopter:rookie'];
      const existing = Object.entries(campaign.loadouts || {}).filter(([i])=>Number(i)<=preset.stage);
      const loadout=existing.sort(([i],[j])=>Number(j)-Number(i))[0]?.[1] || {};
      if (Object.values(loadout).some(level=>level!==0)) throw new Error('Use a fresh review profile with the default level-1 loadout');
      const mission=$('selected-map-title').textContent;
      if (mission!==preset.mission) throw new Error('Could not select '+preset.mission);
      setup={mission,pilot:'niko',aircraft:'helicopter',difficulty:'rookie',loadout,
        settings:saveData.settings,scenario:'Home pad hover, cycle assisted fire 4–9 s, shield 11 s, rocket 14 s, repeat every 20 s'};
      if (saveData.pilot!=='niko' || saveData.aircraft!=='helicopter' || saveData.difficulty!=='rookie' ||
        setup.settings.quality!==preset.quality || setup.settings.music!==false || setup.settings.muted!==true ||
        setup.settings.reduceMotion!==false || setup.settings.coach!==true) throw new Error('Game settings preflight mismatch');
      environment=getEnvironment();
      if (!environment.webgl2 || environment.compatibility) throw new Error('WebGL2 hardware renderer required');
      if (config.mode==='physical' && (!environment.unmaskedRenderer || /swiftshader|llvmpipe|software|warp|basic render|lavapipe|softpipe|virtualbox|virgl/i.test(environment.renderer))) throw new Error('Hardware renderer identity unavailable or software renderer active');
      if (config.mode==='physical' && (/HeadlessChrome/i.test(navigator.userAgent) || navigator.webdriver)) throw new Error('Headless browser');
      if (rendererCount!==1 || !renderer?.isWebGLRenderer) throw new Error('Could not locate exactly one Three.js renderer');
      gl=renderer.getContext();
      timerExt=gl.getExtension('EXT_disjoint_timer_query_webgl2');
      gpu.supported=!!timerExt;
      originalAutoReset=renderer.info.autoReset;
      renderer.info.autoReset=false;
      startVisualRandom();
      $('launch').click();
      if ($('overlay').dataset.screen !== 'briefing') throw new Error('Mission did not reach briefing');
      document.querySelector('#dialog-actions button.primary').click();
      if (!document.body.classList.contains('playing')) throw new Error('Mission did not enter gameplay');
      // FlightInput.reset() retains mouse.active and its last position. Normalize both
      // through the same pointer handler so the operator's cursor does not change aiming.
      const aim = {clientX:Math.round(innerWidth * 0.65), clientY:Math.round(innerHeight * 0.45)};
      $('game-canvas').dispatchEvent(new PointerEvent('pointermove', {bubbles:true, pointerType:'mouse', ...aim}));
      setup.aim = aim;
      phase='warmup'; startSize=viewport();
      enter('armed',{...visibility(), viewport:startSize});
      deadlineTimer=setTimeout(()=>{if(phaseActive()) stop('Capture timeout');},config.warmupMs+config.captureMs+20000);
      return true;
    } catch (e) { stop(e.message); throw e; }
  }
  window.NCPacing = Object.freeze({start, status:()=>({phase, frames:frames.length, invalidReasons:[...errors],
    ready:phase==='idle' && !!$('menu') && !$('menu').hidden && renderCallbacks.size===1 && expectedGameRequests===1,
    elapsedMs:phase==='capture'?performance.now()-firstFrame : (firstWarm===null?0:performance.now()-firstWarm)}),
    result:()=>result, abort:()=>stop('Operator aborted')});
})();
