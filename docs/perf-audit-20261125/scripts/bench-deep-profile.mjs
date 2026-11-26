import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import {
  DATA_DIR,
  WORKTREE,
  DIST_DIR,
  launchOwnedChrome,
  setupCdpTab,
  startStaticServer,
  summarizeRecording,
  summarizeSamples,
  wait,
} from './nc-perf-lib.mjs';

const CPU_OUT = path.join(DATA_DIR, 'cpu-profile-and-pacing.json');
const SOAK_OUT = path.join(DATA_DIR, 'lifecycle-soak.json');

function analyzeCpuProfile(profile, topN = 30) {
  const nodesById = new Map();
  for (const node of profile.nodes || []) nodesById.set(node.id, node);
  const sampleCounts = new Map();
  for (const id of profile.samples || []) sampleCounts.set(id, (sampleCounts.get(id) || 0) + 1);
  const totalSamples = (profile.samples || []).length || 1;
  const durationUs = (profile.timeDeltas || []).reduce((a, b) => a + b, 0) || (profile.endTime - profile.startTime);

  const aggByFn = new Map();
  for (const node of profile.nodes || []) {
    const cf = node.callFrame || {};
    const selfSamples = sampleCounts.get(node.id) || 0;
    if (!selfSamples) continue;
    const url = (cf.url || '(native)').replace(/^http:\/\/127\.0\.0\.1:\d+\//, '');
    const key = `${cf.functionName || '(anon)'} @ ${url}:${cf.lineNumber}`;
    aggByFn.set(key, (aggByFn.get(key) || 0) + selfSamples);
  }
  const topSelf = [...aggByFn.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, topN)
    .map(([fn, count]) => ({
      fn,
      samples: count,
      pctSelf: Number(((count / totalSamples) * 100).toFixed(2)),
      estMs: Number((((count / totalSamples) * durationUs) / 1000).toFixed(2)),
    }));
  return { totalSamples, durationMs: Number((durationUs / 1000).toFixed(2)), topSelf };
}

async function runDeepCpuAndPacing(browser, origin) {
  const deep = { capturedAt: new Date().toISOString(), scenarios: [], bossStressFixture: [], inputLatency: null };

  // 1. Capture CDP CPU Profile + frame-by-frame pacing series on Stage 1 (water reflector) and Stage 7 (rain + water + storm)
  for (const cfg of [
    { name: 'stage1-harbor-high-water-pacing', stage: 0, width: 1920, height: 1080 },
    { name: 'stage7-rain-high-heavy-fx-pacing', stage: 6, width: 1920, height: 1080 },
    { name: 'stage10-volcano-high-pacing', stage: 9, width: 1920, height: 1080 },
  ]) {
    const tab = await setupCdpTab(browser, { width: cfg.width, height: cfg.height, dpr: 1, qualityPref: 'high' });
    try {
      await tab.navigateAndWait(`${origin}/?stage=${cfg.stage}&aircraft=helicopter&pilot=niko&autostart=1`, 500);
      await wait(2500);
      await tab.call('Profiler.enable');
      await tab.call('Profiler.setSamplingInterval', { interval: 200 });
      await tab.evalJs(`document.getElementById('game-canvas')?.focus()`);
      await tab.dispatchKey('keyDown', 'Space', ' ');
      await tab.dispatchKey('keyDown', 'KeyW', 'w');
      await tab.call('Profiler.start');
      await tab.evalJs(`window.__ncPerfControl.startRecording()`);

      for (let i = 0; i < 16; i++) {
        await tab.dispatchKey(i % 2 === 0 ? 'keyDown' : 'keyUp', 'KeyD', 'd');
        await tab.dispatchKey('keyDown', 'KeyQ', 'q');
        await wait(50);
        await tab.dispatchKey('keyUp', 'KeyQ', 'q');
        await tab.mouseMove(Math.round(cfg.width * (0.35 + (i % 5) * 0.08)), Math.round(cfg.height * 0.45));
        await wait(450);
      }
      await tab.evalJs(`window.__ncPerfControl.capturePassBreakdownNextFrame()`);
      await wait(60);
      const { profile } = await tab.call('Profiler.stop');
      const snap = await tab.evalJs(`window.__ncPerfControl.stopRecording()`);
      await tab.dispatchKey('keyUp', 'Space', ' ');
      await tab.dispatchKey('keyUp', 'KeyW', 'w');
      await tab.dispatchKey('keyUp', 'KeyD', 'd');

      const frames = snap.frames || [];
      // Detect bimodal reflection spike pattern cleanly
      const offscreenHist = {};
      for (const f of frames) {
        const k = f.offscreenDraws;
        offscreenHist[k] = (offscreenHist[k] || 0) + 1;
      }

      deep.scenarios.push({
        name: cfg.name,
        summary: summarizeRecording(snap),
        cpuProfile: analyzeCpuProfile(profile, 35),
        frameSeriesSampleFirst120: frames.slice(0, 120),
        passBreakdownSample: snap.lastPassBreakdown,
      });
    } finally {
      await tab.close();
    }
  }

  // 2. Measure discrete input-to-render-submission latency on Stage 1
  const latTab = await setupCdpTab(browser, { width: 1920, height: 1080, dpr: 1, qualityPref: 'high' });
  try {
    await latTab.navigateAndWait(`${origin}/?stage=0&aircraft=helicopter&pilot=niko&autostart=1`, 500);
    await wait(2000);
    await latTab.evalJs(`document.getElementById('game-canvas')?.focus()`);
    for (let i = 0; i < 40; i++) {
      await latTab.dispatchKey('keyDown', 'KeyE', 'e');
      await wait(45);
      await latTab.dispatchKey('keyUp', 'KeyE', 'e');
      await wait(95);
    }
    const latSnap = await latTab.evalJs(`window.__ncPerfControl.snapshot()`);
    const latencies = (latSnap.inputEvents || []).map((e) => e.latencyToRenderEndMs);
    deep.inputLatency = {
      count: latencies.length,
      note: 'Measures trusted DOM keydown timestamp to end of WebGL rAF submission (excludes physical display scanout lag).',
      statsMs: summarizeSamples(latencies),
    };
  } finally {
    await latTab.close();
  }

  // 3. Deterministic All-10 Boss + Heavy Combat Fixture via dev/gpu-review.html (dev server on port 4196)
  const viteBin = path.join(WORKTREE, 'node_modules/.bin/vite');
  const viteProc = spawn(viteBin, ['--host', '127.0.0.1', '--port', '4196', '--strictPort'], { cwd: WORKTREE, stdio: ['ignore', 'pipe', 'pipe'] });
  try {
    const deadline = Date.now() + 20000;
    while (Date.now() < deadline) {
      try {
        const res = await fetch('http://127.0.0.1:4196/dev/gpu-review.html');
        if (res.ok) break;
      } catch {}
      await wait(250);
    }
    const tab = await setupCdpTab(browser, { width: 1920, height: 1080, dpr: 1, qualityPref: 'high', seedSave: false });
    try {
      await tab.navigateAndWait('http://127.0.0.1:4196/dev/gpu-review.html', 1500);
      const readyDeadline = Date.now() + 25000;
      while (Date.now() < readyDeadline) {
        if (await tab.evalJs(`Boolean(window.gpuReview?.configure)`)) break;
        await wait(200);
      }
      for (let s = 0; s < 10; s++) {
        const cfgStart = Date.now();
        await tab.evalJs(`window.gpuReview.configure(${JSON.stringify({ stage: s, quality: 'high', aircraft: 'helicopter', pilot: 'niko', reuse: s > 0 })})`);
        const configureMs = Date.now() - cfgStart;
        await tab.evalJs(`window.gpuReview.resume()`);
        await wait(1200);
        await tab.evalJs(`window.gpuReview.begin(); window.__ncPerfControl.startRecording();`);
        await wait(4000);
        const rec = await tab.evalJs(`(() => ({ dev: window.gpuReview.finish(), wrap: window.__ncPerfControl.stopRecording() }))()`);
        deep.bossStressFixture.push({
          stage: s + 1,
          map: rec.dev.map,
          configureMs,
          rendererInfoCalls: rec.dev.calls,
          rendererInfoTris: rec.dev.triangles,
          programs: rec.dev.programs,
          memory: rec.dev.memory,
          bossAssets: (rec.dev.bossAssets || []).map((a) => ({ bossModel: a.key, status: a.status })),
          devFrames: rec.dev.frames,
          devCpuMs: rec.dev.cpuMs,
          devGpuMs: rec.dev.gpuMs,
          fullFrameWrapSummary: summarizeRecording(rec.wrap),
        });
        console.log(`[BOSS-FIXTURE S${s + 1} ${rec.dev.map}] cfgMs=${configureMs} progs=${rec.dev.programs} devTris=${rec.dev.triangles} fullWrapTrisP50=${summarizeRecording(rec.wrap).tris?.p50} avgFps=${summarizeRecording(rec.wrap).avgFps}`);
      }
    } finally {
      await tab.close();
    }
  } finally {
    viteProc.kill('SIGTERM');
  }

  // 4. Software GL (llvmpipe & SwiftShader) real frame pacing + mobile portrait verification
  deep.softwareGlMeasurements = [];
  for (const swBackend of ['wsl_llvmpipe', 'wsl_swiftshader']) {
    const sw = await launchOwnedChrome({ backend: swBackend, port: swBackend === 'wsl_llvmpipe' ? 9237 : 9238, windowSize: '1280,720' });
    try {
      const tab = await setupCdpTab(sw, { width: 1280, height: 720, dpr: 1, qualityPref: 'auto' });
      await tab.evalJs(`window.__ncSwFrameTrack = true`);
      await tab.navigateAndWait(`${origin}/?stage=0&aircraft=helicopter&pilot=niko&autostart=1`, 800);
      for (let w = 0; w < 45; w++) {
        if (await tab.evalJs(`window.__ncPerf.totalProgramsLinked > 0 && !document.getElementById('hud')?.hidden`)) break;
        await wait(250);
      }
      await wait(1500);
      await tab.evalJs(`window.__ncSwFrameTrack = true; window.__ncPerfControl.startRecording()`);
      await wait(8000);
      const snap = await tab.evalJs(`window.__ncPerfControl.stopRecording()`);
      const sum = summarizeRecording(snap);
      deep.softwareGlMeasurements.push({ backend: swBackend, webglMeta: snap.webglMeta, ...sum });
      console.log(`[SOFTWARE GL ${swBackend}] frames=${sum.frameCount} avgFps=${sum.avgFps} medFps=${sum.medianFps} drawsP50=${sum.draws?.p50} trisP50=${sum.tris?.p50}`);
      await tab.close();
    } finally {
      await sw.close();
    }
  }

  return deep;
}

async function runLifecycleAndAudioSoak(browser, origin) {
  const soak = {
    testedAt: new Date().toISOString(),
    retry20x: [],
    campaignTransitionSweep: [],
    contextLoss5x: [],
    endurance150s: [],
    audioLifecycle: null,
  };

  async function sampleMemoryAndGl(tab, label) {
    await tab.call('HeapProfiler.collectGarbage');
    await wait(120);
    await tab.call('HeapProfiler.collectGarbage');
    const cdpMetrics = await tab.call('Performance.getMetrics');
    const metricMap = Object.fromEntries((cdpMetrics.metrics || []).map((m) => [m.name, m.value]));
    const snap = await tab.evalJs(`(() => {
      const s = window.__ncPerfControl.snapshot();
      return {
        glResources: s.glResources,
        memory: s.memory,
        totalCompileMs: s.totalCompileMs,
        domNodes: document.getElementsByTagName('*').length,
      };
    })()`);
    return {
      label,
      jsHeapUsedMB: Number(((snap.memory?.usedJSHeapSize || metricMap.JSHeapUsedSize || 0) / 1048576).toFixed(2)),
      cdpNodes: metricMap.Nodes ?? snap.domNodes,
      cdpListeners: metricMap.JSEventListeners ?? null,
      ...snap.glResources,
      totalCompileMs: Number((snap.totalCompileMs || 0).toFixed(1)),
    };
  }

  // Test A: 20x Consecutive Mission Retry (Stage 7 Storm Surge / Rain)
  {
    const tab = await setupCdpTab(browser, { width: 1280, height: 720, dpr: 1, qualityPref: 'high' });
    try {
      await tab.navigateAndWait(`${origin}/?stage=6&aircraft=helicopter&pilot=niko&autostart=1`, 800);
      await wait(2500);
      soak.retry20x.push(await sampleMemoryAndGl(tab, 'initial-stage7'));
      for (let i = 1; i <= 20; i++) {
        await tab.dispatchKey('keyDown', 'Escape', 'Escape');
        await wait(60);
        await tab.dispatchKey('keyUp', 'Escape', 'Escape');
        await wait(150);
        // Click Retry in pause menu (wait button text 'Retry' or #retry)
        await tab.evalJs(`(() => {
          const btns = [...document.querySelectorAll('#overlay button')];
          const r = btns.find(b => /retry|restart/i.test(b.textContent || ''));
          r?.click();
        })()`);
        await wait(450);
        await tab.evalJs(`(() => {
          const btns = [...document.querySelectorAll('#dialog-actions button')];
          btns[0]?.click();
        })()`);
        await wait(550);
        if ([1, 5, 10, 15, 20].includes(i)) {
          const row = await sampleMemoryAndGl(tab, `retry-${i}`);
          soak.retry20x.push(row);
          console.log(`[SOAK RETRY ${i}] heap=${row.jsHeapUsedMB}MB tex=${row.liveTextures} buf=${row.liveBuffers} progs=${row.programsEverCreated} listeners=${row.cdpListeners}`);
        }
      }
    } finally {
      await tab.close();
    }
  }

  // Test B: Full 10-stage Transition Sweep (Stage 1 -> 10 -> 1 via dev/gpu-review reuse:true OR pause->menu? Actually real dist menu->stage!)
  {
    const tab = await setupCdpTab(browser, { width: 1280, height: 720, dpr: 1, qualityPref: 'high' });
    try {
      await tab.navigateAndWait(`${origin}/`, 800);
      for (let waitDeck = 0; waitDeck < 40; waitDeck++) {
        if (await tab.evalJs(`document.getElementById('deck-readiness')?.dataset?.ready === 'ready'`)) break;
        await wait(200);
      }
      soak.campaignTransitionSweep.push(await sampleMemoryAndGl(tab, 'hangar-ready'));
      for (const s of [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 0]) {
        await tab.evalJs(`document.querySelector('button[data-mission="${s}"]')?.click()`);
        await wait(120);
        await tab.evalJs(`document.getElementById('launch')?.click()`);
        await wait(250);
        await tab.evalJs(`document.querySelector('#dialog-actions button')?.click()`);
        await wait(900);
        // Pause and return to menu
        await tab.dispatchKey('keyDown', 'Escape', 'Escape');
        await wait(50);
        await tab.dispatchKey('keyUp', 'Escape', 'Escape');
        await wait(150);
        await tab.evalJs(`(() => {
          const btns = [...document.querySelectorAll('#overlay button')];
          const hb = btns.find(b => /hangar|menu/i.test(b.textContent || ''));
          hb?.click();
        })()`);
        await wait(300);
        if ([0, 4, 9].includes(s) || soak.campaignTransitionSweep.length === 11) {
          const row = await sampleMemoryAndGl(tab, `after-stage-${s + 1}`);
          soak.campaignTransitionSweep.push(row);
          console.log(`[SOAK SWEEP S${s + 1}] heap=${row.jsHeapUsedMB}MB tex=${row.liveTextures} vramMB=${(row.estTotalVramBytes / 1048576).toFixed(1)} progs=${row.programsEverCreated}`);
        }
      }
      soak.campaignTransitionSweep.push(await sampleMemoryAndGl(tab, 'final-return-hangar'));
    } finally {
      await tab.close();
    }
  }

  // Test C: 5x WebGL Context Loss & Restore
  {
    const tab = await setupCdpTab(browser, { width: 1280, height: 720, dpr: 1, qualityPref: 'high' });
    try {
      await tab.navigateAndWait(`${origin}/?stage=0&aircraft=helicopter&pilot=niko&autostart=1`, 800);
      await wait(2500);
      soak.contextLoss5x.push({ cycle: 0, ...(await sampleMemoryAndGl(tab, 'pre-loss')) });
      for (let c = 1; c <= 5; c++) {
        await tab.evalJs(`(() => {
          const gl = document.getElementById('game-canvas').getContext('webgl2');
          const ext = gl.getExtension('WEBGL_lose_context');
          window.__ncLostExt = ext;
          ext.loseContext();
        })()`);
        await wait(400);
        await tab.evalJs(`window.__ncLostExt.restoreContext()`);
        await wait(900);
        // Resume from recovery pause if visible
        await tab.evalJs(`document.querySelector('#dialog-actions button')?.click()`);
        await wait(300);
        const state = await tab.evalJs(`(() => {
          const gl = document.getElementById('game-canvas').getContext('webgl2');
          return { lost: gl.isContextLost(), glError: gl.getError(), fatalHidden: document.getElementById('fatal')?.hidden };
        })()`);
        const mem = await sampleMemoryAndGl(tab, `restore-${c}`);
        soak.contextLoss5x.push({ cycle: c, ...state, ...mem, exceptionsCount: tab.errors.length });
        console.log(`[SOAK CTX-LOSS #${c}] lost=${state.lost} fatalHidden=${state.fatalHidden} glErr=${state.glError} heap=${mem.jsHeapUsedMB}MB`);
      }
    } finally {
      await tab.close();
    }
  }

  // Test D: Extended 120-second Continuous Combat & Storm Endurance Soak (Stage 7 Rain)
  {
    const tab = await setupCdpTab(browser, { width: 1920, height: 1080, dpr: 1, qualityPref: 'high' });
    try {
      await tab.navigateAndWait(`${origin}/?stage=6&aircraft=helicopter&pilot=niko&autostart=1`, 800);
      await wait(2000);
      await tab.evalJs(`document.getElementById('game-canvas')?.focus()`);
      await tab.dispatchKey('keyDown', 'Space', ' ');
      await tab.dispatchKey('keyDown', 'KeyW', 'w');

      for (let b = 0; b < 8; b++) {
        await tab.evalJs(`window.__ncPerfControl.startRecording()`);
        for (let k = 0; k < 15; k++) {
          if (k % 5 === 0) {
            await tab.evalJs(`(() => {
              const ov = document.getElementById('overlay');
              if (ov && !ov.hidden) {
                const btns = [...ov.querySelectorAll('button')];
                const retry = btns.find(btn => /retry|fly|restart|continue/i.test(btn.textContent || ''));
                retry?.click();
              }
            })()`);
          }
          await tab.dispatchKey(k % 2 === 0 ? 'keyDown' : 'keyUp', 'KeyD', 'd');
          await tab.dispatchKey('keyDown', 'KeyE', 'e');
          await wait(50);
          await tab.dispatchKey('keyUp', 'KeyE', 'e');
          await tab.mouseMove(Math.round(960 + 360 * Math.sin((b * 15 + k) * 0.7)), 480);
          await wait(950);
        }
        const snap = await tab.evalJs(`window.__ncPerfControl.stopRecording()`);
        const mem = await sampleMemoryAndGl(tab, `t=${(b + 1) * 15}s`);
        const sum = summarizeRecording(snap);
        soak.endurance150s.push({ bucket: b + 1, seconds: (b + 1) * 15, avgFps: sum.avgFps, low1PctFps: sum.low1PctFps, cpuP99: sum.cpuMs?.p99, gpuP95: sum.gpuMs?.p95, ...mem });
        console.log(`[ENDURANCE ${(b + 1) * 15}s] avgFps=${sum.avgFps} 1%=${sum.low1PctFps} heap=${mem.jsHeapUsedMB}MB tex=${mem.liveTextures} err=${tab.errors.length}`);
      }
      await tab.dispatchKey('keyUp', 'Space', ' ');
      await tab.dispatchKey('keyUp', 'KeyW', 'w');
      await tab.dispatchKey('keyUp', 'KeyD', 'd');
    } finally {
      await tab.close();
    }
  }

  // Test E: Audio Sample Bank Pre-Gesture / Post-Gesture Decode & One-Shot Lifecycle (unmuted)
  {
    const tab = await setupCdpTab(browser, { width: 1280, height: 720, dpr: 1, seedSave: false, clearStorage: true });
    try {
      await tab.navigateAndWait(`${origin}/`, 800);
      for (let w = 0; w < 30; w++) {
        if (await tab.evalJs(`document.getElementById('deck-readiness')?.dataset?.ready === 'ready'`)) break;
        await wait(200);
      }
      const preGestureOgg = await tab.evalJs(`performance.getEntriesByType('resource').filter(r => r.name.endsWith('.ogg')).length`);
      // Real user click on #launch triggers gesture audio unlock & mission load
      const tGesture = Date.now();
      await tab.call('Input.dispatchMouseEvent', { type: 'mousePressed', x: 900, y: 500, button: 'left', clickCount: 1 });
      await tab.call('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 900, y: 500, button: 'left', clickCount: 1 });
      await tab.evalJs(`document.getElementById('launch')?.click()`);
      await wait(1200);
      const postGestureOggs = await tab.evalJs(`performance.getEntriesByType('resource').filter(r => r.name.endsWith('.ogg')).map(r => ({
        file: r.name.split('/').pop(),
        durationMs: Number(r.duration.toFixed(2)),
        transferBytes: r.transferSize || r.encodedBodySize,
      }))`);
      soak.audioLifecycle = {
        preGestureOggRequests: preGestureOgg,
        postGestureOggCount: postGestureOggs.length,
        wallSinceClickMs: Date.now() - tGesture,
        oggResourceTimings: postGestureOggs,
      };
      console.log(`[AUDIO LIFECYCLE] preGestureOgg=${preGestureOgg} postGestureOgg=${postGestureOggs.length}`);
    } finally {
      await tab.close();
    }
  }

  return soak;
}

const server = await startStaticServer(DIST_DIR, 4197);
const rtx = await launchOwnedChrome({ backend: 'rtx5060ti', port: 9239, windowSize: '1920,1080' });
try {
  const cpuAndPacing = await runDeepCpuAndPacing(rtx, server.origin);
  await fs.writeFile(CPU_OUT, JSON.stringify(cpuAndPacing, null, 2));
  console.log('WROTE', CPU_OUT);

  const soak = await runLifecycleAndAudioSoak(rtx, server.origin);
  await fs.writeFile(SOAK_OUT, JSON.stringify(soak, null, 2));
  console.log('WROTE', SOAK_OUT);
} finally {
  await rtx.close();
  await server.close();
}
