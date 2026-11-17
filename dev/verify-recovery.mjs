import assert from 'node:assert/strict';

// Injected exclusively into a disposable target via CDP. Three's existing
// devtools observation hook gives us the real production renderer. Pause once
// at the flight scene to capture its owning FlightView without a game debug API.
export function installProbe() {
  const probe = window.__ncRecovery = {generation: 0, frames: 0, firstDraws: [], staleDeletes: [], deletes: {}, delayed: false};
  const fetchOriginal = window.fetch;
  const delayed = new Promise(resolve => {probe.releaseLoad = resolve;});
  window.fetch = async function(resource, options) {
    if (new URL(resource.url ?? resource, location.href).pathname.endsWith('/boss-storm.glb')) {
      probe.delayed = true;
      await delayed;
    }
    return fetchOriginal.call(this, resource, options);
  };
  window.__THREE_DEVTOOLS__ = new EventTarget();
  window.__THREE_DEVTOOLS__.addEventListener('observe', ({detail: renderer}) => {
    if (!renderer.isWebGLRenderer) return;
    probe.renderer = renderer;
    const gl = renderer.getContext();
    const extension = gl.getExtension('WEBGL_debug_renderer_info');
    probe.backend = extension ? gl.getParameter(extension.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
    const owners = new WeakMap();
    for (const kind of ['Buffer','VertexArray','Texture','Framebuffer','Renderbuffer','Program','Shader','Sampler','TransformFeedback','Query','Sync']) {
      const create = kind === 'Sync' ? 'fenceSync' : 'create' + kind;
      const destroy = 'delete' + kind;
      if (!gl[create] || !gl[destroy]) continue;
      const allocate = gl[create].bind(gl), release = gl[destroy].bind(gl);
      gl[create] = (...args) => {
        const object = allocate(...args);
        if (object) owners.set(object, probe.generation);
        return object;
      };
      gl[destroy] = object => {
        const owner = owners.get(object);
        if (owner !== undefined && owner !== probe.generation && !gl.isContextLost()) {
          probe.staleDeletes.push({kind, owner, generation: probe.generation, stack: new Error().stack});
        }
        probe.deletes[kind] = (probe.deletes[kind] || 0) + 1;
        return release(object);
      };
    }
    renderer.domElement.addEventListener('webglcontextrestored', () => {probe.generation++;}, true);
    const render = renderer.render;
    let lastGeneration = 0;
    renderer.render = function(scene, camera) {
      // PMREM renders RoomEnvironment before the hangar and on each restore.
      // The game scene has fog and a perspective camera; fullscreen passes
      // draw a mesh with an orthographic camera.
      if (!probe.view && scene.isScene && scene.fog && camera.isPerspectiveCamera) {
        probe.ownerScene = scene;
        debugger; // Capture from the owning stack frame in either output path.
        delete probe.ownerScene;
      }
      const view = probe.view;
      const retained = view && scene === view.scene && camera === view.camera;
      const first = retained && probe.generation !== lastGeneration;
      const overlayVisible = () => !document.getElementById('fatal').hidden;
      if (first) {
        lastGeneration = probe.generation;
        probe.firstDraws.push({ generation: probe.generation, overlayVisible: overlayVisible(),
          retainedScene: true, returned: false, outputReturned: false,
          composed: Boolean(view.composer && view.bloomPass?.enabled && !view.compatibility && !view.isSoftwareGl) });
      }
      const draw = probe.firstDraws.at(-1);
      const output = draw && draw.generation === probe.generation && !draw.outputReturned &&
        draw.composed && view?.outputPass && scene.material === view.outputPass.material && renderer.getRenderTarget() === null;
      const result = render.call(this, scene, camera);
      if (retained) probe.frames++;
      if (first) {
        draw.returned = true;
        draw.calls = renderer.info.render.calls;
      }
      if (output || (first && !draw.composed && renderer.getRenderTarget() === null)) {
        draw.outputReturned = true;
        draw.outputCalls = renderer.info.render.calls;
        draw.outputOverlayVisible = overlayVisible();
      }
      return result;
    };
  });
}

export async function runRecovery({call, evaluate, click, tapKey, wait, listeners, report, shot, url, measureAudio}) {
  const probe = 'window.__ncRecovery';
  const cycles = [];
  report.recovery = {cycles};
  async function until(expression, message) {
    const deadline = Date.now() + 60000;
    do {
      if (await evaluate(expression)) return;
      if (await evaluate("document.body?.classList.contains('compatibility')")) {
        throw new Error('The game selected Canvas compatibility; WebGL recovery was not exercised');
      }
      await wait(75);
    } while (Date.now() < deadline);
    throw new Error('Timed out: ' + message);
  }

  await call('Emulation.setDeviceMetricsOverride',{width:1000,height:700,deviceScaleFactor:1,mobile:false});
  await call('Emulation.setTouchEmulationEnabled',{enabled:false});
  await call('Page.addScriptToEvaluateOnNewDocument',{source:'('+installProbe.toString()+')()'});
  let captureError;
  listeners.set('Debugger.paused', async ({params}) => {
    try {
      let captured = false;
      // Direct draws and High's RenderPass have different caller depth.
      for (const frame of params.callFrames.slice(1)) {
        const result = await call('Debugger.evaluateOnCallFrame', {
          callFrameId: frame.callFrameId,
          expression: 'this?.renderer === window.__ncRecovery.renderer && this?.scene === window.__ncRecovery.ownerScene && this.assets?.templates instanceof Map && !!(window.__ncRecovery.view = this)',
          returnByValue: true
        });
        if (result.result.value === true) { captured = true; break; }
      }
      assert(captured, 'Could not identify the FlightView that owns the rendered game scene');
    } catch (error) {captureError = error;}
    finally {await call('Debugger.resume');}
  });
  await call('Debugger.enable');
  // A full navigation creates a new JS realm (and therefore a fresh probe).
  await call('Page.navigate',{url});
  try {
    await until(probe+'?.view && '+probe+".view.helicopter.userData.status === 'ready' && "+probe+'.frames >= 3', 'rendered helicopter and owning FlightView');
  } finally {
    await call('Debugger.disable');
    listeners.delete('Debugger.paused');
    if (captureError) throw captureError;
  }
  report.recovery.renderer = await evaluate(probe+'.backend');
  const expected = process.env.NC_EXPECT_RENDERER;
  if (expected) {
    assert(report.recovery.renderer.toLowerCase().includes(expected.toLowerCase()),
      'Expected renderer ' + expected + ', observed ' + report.recovery.renderer);
    report.recovery.expectedRenderer = expected;
  }
  async function chooseQuality(quality, paused = false) {
    if (paused) {
      await evaluate(`[...document.querySelectorAll('#dialog-actions button')].find(button => button.textContent.trim() === 'SETTINGS').click()`);
    } else {
      await click('#settings');
    }
    await evaluate(`{const q=document.getElementById('setting-quality');q.value=${JSON.stringify(quality)};q.dispatchEvent(new Event('change'));}`);
    // In paused Settings, Back to Flight is the explicit resume.
    if (!paused) await click('#dialog-actions .primary');
    assert.equal(await evaluate(probe+'.view.qualityLevel'),quality);
  }
  async function warmed() {
    const goal = (await evaluate(probe+'.frames')) + 5;
    await until(probe+'.frames >= '+goal, 'warmed draw count');
    const counts = await evaluate(`(() => {
      const p=${probe}, gl=p.renderer.getContext(); gl.finish();
      return {frames:p.frames, generation:p.generation, memory:{...p.renderer.info.memory},
        programs:p.renderer.info.programs.length, camera:p.view.camera.matrixWorld.toArray(), glError:gl.getError(), staleDeletes:p.staleDeletes.length};
    })()`);
    assert.equal(counts.glError,0,'GL error after warming the retained scene');
    assert.equal(counts.staleDeletes,0,'Stale delete before teardown');
    return counts;
  }
  function snapshot() {
    return evaluate(`(() => {
      const p=${probe}, v=p.view, g=v.game;
      return {generation:p.generation, map:v.currentMission+1, aircraft:v.selectedAircraft, quality:v.qualityLevel,
        composed: Boolean(v.composer && v.bloomPass?.enabled && !v.compatibility && !v.isSoftwareGl),
        hardwareEffects: typeof v.initPostProcessing === 'function' && !v.compatibility && !v.isSoftwareGl,
        state:g?.state || 'menu', time:g?.time, x:g?.player.x, z:g?.player.z, score:g?.score, rescued:g?.rescuedCount,
        focus:document.activeElement.id || document.activeElement.textContent.trim(), overlay:!document.getElementById('fatal').hidden,
        recoveryFocused:document.getElementById('fatal').contains(document.activeElement)};
    })()`);
  }
  function flightFields(snapshot) {
    const {time,x,z,score,rescued,map,aircraft} = snapshot;
    return {time,x,z,score,rescued,map,aircraft};
  }
  async function cycle(label, {releaseDelayed = false} = {}) {
    const record = {label, before: await snapshot(), beforeWarm: await warmed()};
    cycles.push(record);
    await evaluate(`(() => {
      const p=${probe}; p.beforeScene=p.view.scene;p.beforeGame=p.view.game;
      p.lose=p.renderer.getContext().getExtension('WEBGL_lose_context');p.lose.loseContext();
    })()`);
    await until("!document.getElementById('fatal').hidden", 'context loss modal');
    record.lost = await snapshot();
    assert.equal(record.lost.recoveryFocused,true);
    if (releaseDelayed) {
      assert.equal(await evaluate(probe+".delayed && !"+probe+".view.assets.templates.has('boss-storm')"),true);
      await evaluate(probe+'.releaseLoad()');
      await until(probe+".view.assets.templates.has('boss-storm')",'GLB loaded during loss');
      record.delayedAsset = 'boss-storm.glb';
    }
    // Dispatching a click directly additionally exercises the handler guard;
    // the actual trusted Enter is sent with recovery focus in place.
    await evaluate("document.querySelector('#dialog-actions .primary')?.click();document.getElementById('launch').click()");
    await tapKey('Enter','Enter');
    record.afterAttempt = await snapshot();
    assert.equal(record.afterAttempt.overlay,true);
    assert.deepEqual(flightFields(record.afterAttempt),flightFields(record.lost));
    if (record.lost.state!=='menu') assert.equal(record.afterAttempt.state,'paused');
    await shot('recovery-'+label+'-lost');
    // Give WEBGL_lose_context time to finish its dispatched loss event.
    await wait(350);
    await evaluate(probe+'.lose.restoreContext()');
    await until(probe+'.generation > '+record.lost.generation+" && document.getElementById('fatal').hidden", 'successful guarded restoration');
    record.draw = await evaluate(probe+'.firstDraws.at(-1)');
    assert.equal(record.draw.generation, record.lost.generation+1);
    assert(record.draw.returned && record.draw.calls>0 && record.draw.overlayVisible && record.draw.retainedScene,'retained-scene draw must return while overlay is visible');
    assert.equal(record.draw.composed, record.before.composed, 'first draw must use the pre-loss output path');
    if (record.before.quality === 'high' && record.before.hardwareEffects) {
      assert.equal(record.draw.composed, true, 'hardware High must exercise bloom and the final output pass');
    }
    assert(record.draw.outputReturned && record.draw.outputCalls > 0 && record.draw.outputOverlayVisible,
      'the first restored frame must reach the display while the recovery overlay is visible');
    record.afterWarm = await warmed();
    record.restored = await snapshot();
    assert.equal(await evaluate(probe+'.beforeGame === '+probe+'.view.game && '+probe+'.beforeScene === '+probe+'.view.scene'),true);
    assert.deepEqual(flightFields(record.restored),flightFields(record.lost));
    assert.equal(record.restored.state,record.lost.state);
    assert.equal(record.afterWarm.staleDeletes,0);
    assert.equal(record.afterWarm.glError,0);
    if (record.restored.state==='paused') {
      record.audioWhilePaused = await measureAudio();
      assert(record.audioWhilePaused.analysers > 0 && record.audioWhilePaused.maxRms < 0.00001);
      await until("document.querySelector('#overlay').contains(document.activeElement)",'pause focus after restoration');
    }
    await shot('recovery-'+label+'-restored');
    return record;
  }

  async function resumeRetainedFlight(record) {
    await click('#dialog-actions .primary');
    await until(probe+".view.game.state === 'playing' && "+probe+'.view.game.time > '+record.restored.time,
      'fresh explicit resume advances retained flight');
    return snapshot();
  }

  async function verifyAircraftDraw(craft) {
    await click('[data-aircraft='+craft+']');
    await until(probe+".view.helicopter.userData.status === 'ready' && "+probe+'.view.selectedAircraft === '+JSON.stringify(craft),'loaded '+craft);
    await evaluate(`(() => {
      const p=${probe}, visual=p.view.helicopter.userData; p.drawnAsset=null;
      visual.model.traverse(node=>{
        if(!node.isMesh)return;
        const original=node.onAfterRender;
        node.onAfterRender=function(...args){
          p.drawnAsset=visual.asset;
          this.onAfterRender=original;
          return original.apply(this,args);
        };
      });
    })()`);
    await until(probe+'.drawnAsset === '+JSON.stringify(craft+'-niko'), 'rendered GLB mesh for '+craft);
    report.recovery.drawnAircraft.push(await evaluate(probe+'.drawnAsset'));
  }

  await chooseQuality('high');
  await click('[data-pilot=niko]');
  report.recovery.drawnAircraft=[];
  await verifyAircraftDraw('helicopter');
  await verifyAircraftDraw('airplane');
  await cycle('menu-high',{releaseDelayed:true});
  // A locked map can still be previewed. Return to Harbor to start the flight.
  await click('[data-mission="1"]');
  await warmed();
  assert.equal(await evaluate(probe+'.view.currentMission'),1);
  await click('[data-mission="0"]');
  await click('#launch');await click('#dialog-actions .primary');
  await until(probe+".view.game?.state === 'playing' && "+probe+'.view.game.time > 0.1','flight started');
  report.recovery.audioBeforeLoss = await measureAudio();
  assert(report.recovery.audioBeforeLoss.maxRms > 0.0001,'The active audio probe must measure a live signal');
  const high = await cycle('active-high');
  assert.equal(high.before.state, 'playing');
  assert.equal(high.before.quality, 'high');
  await chooseQuality('low', true);
  report.recovery.resumeAfterHigh = await resumeRetainedFlight(high);
  await cycle('active-low');
  const first = await cycle('paused-low');
  const repeat = await cycle('paused-repeat-low');
  assert.deepEqual(first.beforeWarm.camera,first.afterWarm.camera,'camera stays fixed through paused restoration');
  assert.deepEqual(first.afterWarm.camera,repeat.afterWarm.camera,'camera stays fixed across repeated paused draws');
  assert.deepEqual(first.afterWarm.memory,repeat.afterWarm.memory,'warmed memory across repeated paused recovery');
  assert.equal(first.afterWarm.programs,repeat.afterWarm.programs,'warmed program count across repeated paused recovery');
  report.recovery.explicitResume = await resumeRetainedFlight(repeat);
  await tapKey('Escape','Escape');
  await until(probe+".view.game.state === 'paused'",'safe teardown of paused flight');
  report.recovery.teardown = await evaluate(`(() => {
    const p=${probe}, cache=p.view.assets, loaded=cache.templates.size, gl=p.renderer.getContext();
    p.view.dispose(); gl.finish();
    return {loaded,cacheDisposed:cache.disposed,remainingTemplates:cache.templates.size,staleDeletes:p.staleDeletes,
      deleted:p.deletes,glError:gl.getError(),firstDraws:p.firstDraws};
  })()`);
  const result=report.recovery.teardown;
  assert.equal(result.loaded,7); assert.equal(result.cacheDisposed,true); assert.equal(result.remainingTemplates,0);
  assert.equal(result.staleDeletes.length,0); assert.equal(result.glError,0);
  assert(result.deleted.Buffer>0 && result.deleted.VertexArray>0,'buffer and VAO deletion must be observed');
  report.checks.push('Five WebGL context generations across High menu and active flight, Performance active and repeated paused flight, and delayed load; retained first draws, map/aircraft changes, repeated warmed counts, explicit resume and cache teardown.');
}
