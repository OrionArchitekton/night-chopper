import fs from 'node:fs/promises';
import path from 'node:path';
import {
  DATA_DIR,
  DIST_DIR,
  launchOwnedChrome,
  setupCdpTab,
  startStaticServer,
  summarizeRecording,
  summarizeSamples,
  wait,
} from './nc-perf-lib.mjs';

const OUT_FILE = path.join(DATA_DIR, 'baseline-benchmarks.json');

async function driveFlightCombatWindow(tab, durationMs = 6000, width = 1920, height = 1080) {
  await tab.evalJs(`document.getElementById('game-canvas')?.focus()`);
  await tab.dispatchKey('keyDown', 'Space', ' ');
  await tab.dispatchKey('keyDown', 'KeyW', 'w');
  await tab.evalJs(`window.__ncPerfControl.startRecording()`);

  const steps = Math.max(4, Math.floor(durationMs / 400));
  for (let i = 0; i < steps; i++) {
    // Alternate strafe/turn so aircraft sweeps arena smoothly rather than flying out of bounds
    if (i % 4 === 0) {
      await tab.dispatchKey('keyUp', 'KeyA', 'a');
      await tab.dispatchKey('keyDown', 'KeyD', 'd');
    } else if (i % 4 === 2) {
      await tab.dispatchKey('keyUp', 'KeyD', 'd');
      await tab.dispatchKey('keyDown', 'KeyA', 'a');
    }
    if (i % 3 === 1) {
      await tab.dispatchKey('keyDown', 'KeyQ', 'q');
      await wait(40);
      await tab.dispatchKey('keyUp', 'KeyQ', 'q');
    }
    if (i % 5 === 0) {
      await tab.dispatchKey('keyDown', 'KeyE', 'e');
      await wait(40);
      await tab.dispatchKey('keyUp', 'KeyE', 'e');
    }
    const cx = Math.round(width * (0.5 + 0.25 * Math.sin(i * 0.9)));
    const cy = Math.round(height * (0.45 + 0.15 * Math.cos(i * 1.1)));
    await tab.mouseMove(cx, cy);
    await wait(360);
  }

  await tab.evalJs(`window.__ncPerfControl.capturePassBreakdownNextFrame()`);
  await wait(80);
  await tab.dispatchKey('keyUp', 'Space', ' ');
  await tab.dispatchKey('keyUp', 'KeyW', 'w');
  await tab.dispatchKey('keyUp', 'KeyA', 'a');
  await tab.dispatchKey('keyUp', 'KeyD', 'd');

  const snap = await tab.evalJs(`window.__ncPerfControl.stopRecording()`);
  return { snap, summary: summarizeRecording(snap) };
}

async function runAutostartScenario(browser, origin, {
  label,
  stage = 0,
  aircraft = 'helicopter',
  pilot = 'niko',
  width = 1920,
  height = 1080,
  dpr = 1,
  mobile = false,
  qualityPref = 'high',
  renderer2d = false,
  repeats = 3,
  warmupMs = 2200,
  sampleMs = 5500,
}) {
  const runs = [];
  let webglMeta = null;
  let loadPerf = null;
  const allErrors = [];
  const allFailed = [];

  for (let r = 0; r < repeats; r++) {
    const tab = await setupCdpTab(browser, { width, height, dpr, mobile, qualityPref, seedSave: true });
    try {
      const qs = new URLSearchParams({
        stage: String(stage),
        aircraft,
        pilot,
        autostart: '1',
      });
      if (renderer2d) qs.set('renderer', '2d');
      const tNav0 = Date.now();
      await tab.navigateAndWait(`${origin}/?${qs.toString()}`, 400);

      // Wait until #hud visible and GL has linked at least 1 program (or 2D canvas ready)
      const readyDeadline = Date.now() + 25000;
      while (Date.now() < readyDeadline) {
        const ready = await tab.evalJs(`Boolean(
          document.getElementById('hud') && !document.getElementById('hud').hidden &&
          document.getElementById('loading')?.hidden &&
          window.__ncPerf &&
          (${renderer2d} || window.__ncPerf.totalProgramsLinked > 0)
        )`);
        if (ready) break;
        await wait(150);
      }
      const wallToPlayingMs = Date.now() - tNav0;

      // Wait warmup so initial frame compile settles separately
      await wait(warmupMs);

      const { snap, summary } = await driveFlightCombatWindow(tab, sampleMs, width, height);
      if (!webglMeta && snap.webglMeta) webglMeta = snap.webglMeta;
      if (r === 0) {
        const navTiming = await tab.evalJs(`(() => {
          const nav = performance.getEntriesByType('navigation')[0];
          const res = performance.getEntriesByType('resource');
          const totalTransfer = res.reduce((a, b) => a + (b.transferSize || b.encodedBodySize || 0), 0);
          return {
            domContentLoadedMs: nav ? Number(nav.domContentLoadedEventEnd.toFixed(1)) : null,
            loadEventEndMs: nav ? Number(nav.loadEventEnd.toFixed(1)) : null,
            resourceCount: res.length,
            totalTransferBytes: totalTransfer,
          };
        })()`);
        loadPerf = {
          wallToPlayingMs,
          firstGlContextMs: snap.firstGlContextMs ? Number(snap.firstGlContextMs.toFixed(1)) : null,
          totalCompileMsAtLoad: Number((snap.totalCompileMs || 0).toFixed(1)),
          compileHitches: (snap.shaderCompiles || []).slice(0, 10),
          ...navTiming,
        };
      }
      runs.push({
        run: r + 1,
        wallToPlayingMs,
        ...summary,
      });
      if (tab.errors.length) allErrors.push(...tab.errors);
      if (tab.failedRequests.length) allFailed.push(...tab.failedRequests);
    } finally {
      await tab.close();
    }
  }

  const agg = {
    avgFpsMean: summarizeSamples(runs.map((x) => x.avgFps)),
    medianFpsMean: summarizeSamples(runs.map((x) => x.medianFps)),
    low1PctFps: summarizeSamples(runs.map((x) => x.low1PctFps)),
    low01PctFps: summarizeSamples(runs.map((x) => x.low01PctFps)),
    cpuP50: summarizeSamples(runs.map((x) => x.cpuMs?.p50)),
    cpuP99: summarizeSamples(runs.map((x) => x.cpuMs?.p99)),
    gpuP50: summarizeSamples(runs.map((x) => x.gpuMs?.p50)),
    gpuP95: summarizeSamples(runs.map((x) => x.gpuMs?.p95)),
    gpuP99: summarizeSamples(runs.map((x) => x.gpuMs?.p99)),
    drawsP50: runs[0]?.draws?.p50 ?? null,
    drawsP95: runs[0]?.draws?.p95 ?? null,
    trisP50: runs[0]?.tris?.p50 ?? null,
    trisP95: runs[0]?.tris?.p95 ?? null,
    fboSwitchesP50: runs[0]?.fboSwitches?.p50 ?? null,
    programsCreated: runs[0]?.glResources?.programsEverCreated ?? null,
    estTextureMiB: runs[0]?.glResources ? Number((runs[0].glResources.estTextureBytes / 1048576).toFixed(2)) : null,
    estTotalVramMiB: runs[0]?.glResources ? Number((runs[0].glResources.estTotalVramBytes / 1048576).toFixed(2)) : null,
    heapUsedMiB: runs[0]?.memory ? Number((runs[0].memory.usedJSHeapSize / 1048576).toFixed(2)) : null,
    lastPassBreakdown: runs[0]?.lastPassBreakdown || null,
  };

  console.log(`[${label}] avgFps=${agg.avgFpsMean?.mean} med=${agg.medianFpsMean?.mean} 1%=${agg.low1PctFps?.mean} 0.1%=${agg.low01PctFps?.mean} cpuP50=${agg.cpuP50?.mean}ms gpuP50=${agg.gpuP50?.mean}ms gpuP95=${agg.gpuP95?.mean}ms draws=${agg.drawsP50}/${agg.drawsP95} tris=${agg.trisP50}/${agg.trisP95}`);
  return { label, stage: stage + 1, aircraft, width, height, dpr, mobile, qualityPref, renderer2d, webglMeta, loadPerf, aggregate: agg, runs, errors: allErrors, failedRequests: allFailed };
}

async function runStartupBenchmarks(browser, origin, { width = 1280, height = 720, runsCount = 5 }) {
  const coldRuns = [];
  const warmRuns = [];

  for (let i = 0; i < runsCount; i++) {
    const tab = await setupCdpTab(browser, { width, height, dpr: 1, clearStorage: true });
    try {
      // Clear browser cache for true cold simulation
      await tab.call('Network.clearBrowserCache');
      await tab.navigateAndWait(`${origin}/`, 200);
      const deadline = Date.now() + 30000;
      let snap = null;
      while (Date.now() < deadline) {
        snap = await tab.evalJs(`window.__ncPerfControl.snapshot()`);
        if (snap.menuVisibleMs !== null && snap.deckReadyMs !== null) break;
        await wait(150);
      }
      // Measure click #launch -> Mission 1 HUD active -> first compile settle
      const launchStart = Date.now();
      await tab.evalJs(`document.getElementById('launch')?.click()`);
      await wait(300);
      await tab.evalJs(`document.querySelector('#dialog-actions button')?.click()`);
      const hudDeadline = Date.now() + 25000;
      while (Date.now() < hudDeadline) {
        const hudUp = await tab.evalJs(`!document.getElementById('hud')?.hidden`);
        if (hudUp) break;
        await wait(100);
      }
      const launchToPlayMs = Date.now() - launchStart;
      await wait(600);
      const afterSnap = await tab.evalJs(`window.__ncPerfControl.snapshot()`);
      const nav = await tab.evalJs(`(() => {
        const n = performance.getEntriesByType('navigation')[0];
        const res = performance.getEntriesByType('resource');
        return {
          dclMs: Number((n?.domContentLoadedEventEnd || 0).toFixed(1)),
          loadMs: Number((n?.loadEventEnd || 0).toFixed(1)),
          resourceCount: res.length,
          transferBytes: res.reduce((a, b) => a + (b.transferSize || b.encodedBodySize || 0), 0),
        };
      })()`);
      coldRuns.push({
        run: i + 1,
        menuVisibleMs: Number((snap.menuVisibleMs || 0).toFixed(1)),
        firstGlContextMs: Number((snap.firstGlContextMs || 0).toFixed(1)),
        deckReadyMs: Number((snap.deckReadyMs || 0).toFixed(1)),
        launchToPlayMs,
        totalCompileMs: Number((afterSnap.totalCompileMs || 0).toFixed(1)),
        programsLinked: afterSnap.glResources.totalProgramsLinked,
        ...nav,
      });

      // Warm reload in same tab (browser HTTP cache warm)
      await tab.call('Page.reload', { ignoreCache: false });
      const wDeadline = Date.now() + 25000;
      let wSnap = null;
      while (Date.now() < wDeadline) {
        wSnap = await tab.evalJs(`window.__ncPerfControl.snapshot()`);
        if (wSnap.menuVisibleMs !== null && wSnap.deckReadyMs !== null) break;
        await wait(150);
      }
      warmRuns.push({
        run: i + 1,
        menuVisibleMs: Number((wSnap.menuVisibleMs || 0).toFixed(1)),
        firstGlContextMs: Number((wSnap.firstGlContextMs || 0).toFixed(1)),
        deckReadyMs: Number((wSnap.deckReadyMs || 0).toFixed(1)),
        totalCompileMs: Number((wSnap.totalCompileMs || 0).toFixed(1)),
      });
    } finally {
      await tab.close();
    }
  }

  console.log(`[STARTUP COLD ${width}x${height}] menu=${summarizeSamples(coldRuns.map((x) => x.menuVisibleMs))?.p50}ms deckReady=${summarizeSamples(coldRuns.map((x) => x.deckReadyMs))?.p50}ms launchToPlay=${summarizeSamples(coldRuns.map((x) => x.launchToPlayMs))?.p50}ms compile=${summarizeSamples(coldRuns.map((x) => x.totalCompileMs))?.p50}ms`);
  console.log(`[STARTUP WARM ${width}x${height}] menu=${summarizeSamples(warmRuns.map((x) => x.menuVisibleMs))?.p50}ms deckReady=${summarizeSamples(warmRuns.map((x) => x.deckReadyMs))?.p50}ms compile=${summarizeSamples(warmRuns.map((x) => x.totalCompileMs))?.p50}ms`);
  return { width, height, coldRuns, warmRuns };
}

const server = await startStaticServer(DIST_DIR, 4195);
const results = {
  benchmarkedAt: new Date().toISOString(),
  commitSha: '4d15f5905ea6d9090221573881b4846c6dc89bc7',
  targetUrl: server.origin,
  rtx5060ti: { startup: [], stages1080p: [], stages720p: [], matrix: [] },
  intelIgpu: { runs: [] },
  softwareBackends: { runs: [] },
};

try {
  // 1. Primary Physical GPU: NVIDIA RTX 5060 Ti (Windows Chrome 157 D3D11 ANGLE)
  const rtx = await launchOwnedChrome({ backend: 'rtx5060ti', port: 9235, windowSize: '2560,1440' });
  try {
    results.rtx5060ti.startup.push(await runStartupBenchmarks(rtx, server.origin, { width: 1280, height: 720, runsCount: 4 }));
    await fs.writeFile(OUT_FILE, JSON.stringify(results, null, 2));

    // All 10 accessible stages at 1920x1080 High (N=3 runs each)
    for (let s = 0; s < 10; s++) {
      results.rtx5060ti.stages1080p.push(await runAutostartScenario(rtx, server.origin, {
        label: `rtx5060ti-1080p-high-stage${s + 1}-heli`,
        stage: s, width: 1920, height: 1080, dpr: 1, qualityPref: 'high', repeats: 3, warmupMs: 1800, sampleMs: 4800,
      }));
      await fs.writeFile(OUT_FILE, JSON.stringify(results, null, 2));
    }

    // All 10 accessible stages at 1280x720 High (N=2 runs for direct WP-14 parity check)
    for (let s = 0; s < 10; s++) {
      results.rtx5060ti.stages720p.push(await runAutostartScenario(rtx, server.origin, {
        label: `rtx5060ti-720p-high-stage${s + 1}-heli`,
        stage: s, width: 1280, height: 720, dpr: 1, qualityPref: 'high', repeats: 2, warmupMs: 1600, sampleMs: 4200,
      }));
      await fs.writeFile(OUT_FILE, JSON.stringify(results, null, 2));
    }

    // Matrix: Aircraft (Airplane), Quality tiers, High DPR, QHD, Emulated Mobile Viewports, Canvas2D
    const matrixSpecs = [
      { label: 'rtx5060ti-1080p-high-stage1-airplane', stage: 0, aircraft: 'airplane', pilot: 'kyrie', width: 1920, height: 1080, dpr: 1, qualityPref: 'high', repeats: 3 },
      { label: 'rtx5060ti-1080p-high-stage7-airplane', stage: 6, aircraft: 'airplane', pilot: 'kyrie', width: 1920, height: 1080, dpr: 1, qualityPref: 'high', repeats: 3 },
      { label: 'rtx5060ti-1080p-high-stage10-airplane', stage: 9, aircraft: 'airplane', pilot: 'kyrie', width: 1920, height: 1080, dpr: 1, qualityPref: 'high', repeats: 3 },
      { label: 'rtx5060ti-1080p-low-stage1-heli', stage: 0, width: 1920, height: 1080, dpr: 1, qualityPref: 'low', repeats: 2 },
      { label: 'rtx5060ti-1080p-low-stage7-heli', stage: 6, width: 1920, height: 1080, dpr: 1, qualityPref: 'low', repeats: 2 },
      { label: 'rtx5060ti-1080p-dpr1.7-high-stage7-heli', stage: 6, width: 1920, height: 1080, dpr: 1.7, qualityPref: 'high', repeats: 2 },
      { label: 'rtx5060ti-1440p-high-stage1-heli', stage: 0, width: 2560, height: 1440, dpr: 1, qualityPref: 'high', repeats: 2 },
      { label: 'rtx5060ti-1440p-high-stage7-heli', stage: 6, width: 2560, height: 1440, dpr: 1, qualityPref: 'high', repeats: 2 },
      { label: 'rtx5060ti-1440p-dpr1.7-high-stage7-heli', stage: 6, width: 2560, height: 1440, dpr: 1.7, qualityPref: 'high', repeats: 2 },
      { label: 'rtx5060ti-emulated-mobile-portrait-auto-stage1', stage: 0, width: 390, height: 844, dpr: 3, mobile: true, qualityPref: 'auto', repeats: 2 },
      { label: 'rtx5060ti-emulated-mobile-portrait-forced-high-stage7', stage: 6, width: 390, height: 844, dpr: 3, mobile: true, qualityPref: 'high', repeats: 2 },
      { label: 'rtx5060ti-emulated-mobile-landscape-auto-stage7', stage: 6, width: 844, height: 390, dpr: 2, mobile: true, qualityPref: 'auto', repeats: 2 },
      { label: 'rtx5060ti-canvas2d-1080p-stage1', stage: 0, width: 1920, height: 1080, dpr: 1, qualityPref: 'low', renderer2d: true, repeats: 2 },
    ];
    for (const spec of matrixSpecs) {
      results.rtx5060ti.matrix.push(await runAutostartScenario(rtx, server.origin, { warmupMs: 1600, sampleMs: 4200, ...spec }));
      await fs.writeFile(OUT_FILE, JSON.stringify(results, null, 2));
    }
  } finally {
    await rtx.close();
  }

  // 2. Physical Integrated GPU: Intel(R) Graphics DEV_7D67 (Windows Chrome 157 --use-adapter-luid)
  const igpu = await launchOwnedChrome({ backend: 'intel_igpu', port: 9236, windowSize: '1920,1080' });
  try {
    const igpuSpecs = [
      { label: 'intel-igpu-720p-high-stage1', stage: 0, width: 1280, height: 720, dpr: 1, qualityPref: 'high', repeats: 3 },
      { label: 'intel-igpu-720p-low-stage1', stage: 0, width: 1280, height: 720, dpr: 1, qualityPref: 'low', repeats: 2 },
      { label: 'intel-igpu-1080p-high-stage1', stage: 0, width: 1920, height: 1080, dpr: 1, qualityPref: 'high', repeats: 2 },
      { label: 'intel-igpu-720p-high-stage3-islands', stage: 2, width: 1280, height: 720, dpr: 1, qualityPref: 'high', repeats: 2 },
      { label: 'intel-igpu-720p-high-stage7-rain', stage: 6, width: 1280, height: 720, dpr: 1, qualityPref: 'high', repeats: 3 },
      { label: 'intel-igpu-720p-low-stage7-rain', stage: 6, width: 1280, height: 720, dpr: 1, qualityPref: 'low', repeats: 2 },
      { label: 'intel-igpu-1080p-high-stage7-rain', stage: 6, width: 1920, height: 1080, dpr: 1, qualityPref: 'high', repeats: 2 },
      { label: 'intel-igpu-720p-high-stage10-volcano', stage: 9, width: 1280, height: 720, dpr: 1, qualityPref: 'high', repeats: 2 },
    ];
    for (const spec of igpuSpecs) {
      results.intelIgpu.runs.push(await runAutostartScenario(igpu, server.origin, { warmupMs: 1800, sampleMs: 4200, ...spec }));
      await fs.writeFile(OUT_FILE, JSON.stringify(results, null, 2));
    }
  } finally {
    await igpu.close();
  }

  // 3. WSL2 Software Rasterizer Reference (llvmpipe vs SwiftShader)
  for (const swBackend of ['wsl_llvmpipe', 'wsl_swiftshader']) {
    const sw = await launchOwnedChrome({ backend: swBackend, port: swBackend === 'wsl_llvmpipe' ? 9237 : 9238, windowSize: '1280,720' });
    try {
      results.softwareBackends.runs.push(await runAutostartScenario(sw, server.origin, {
        label: `${swBackend}-720p-auto-stage1`,
        stage: 0, width: 1280, height: 720, dpr: 1, qualityPref: 'auto', repeats: 1, warmupMs: 2500, sampleMs: 4000,
      }));
      await fs.writeFile(OUT_FILE, JSON.stringify(results, null, 2));
    } finally {
      await sw.close();
    }
  }
} finally {
  await server.close();
}

await fs.writeFile(OUT_FILE, JSON.stringify(results, null, 2));
console.log('COMPLETED CORE BENCHMARKS:', OUT_FILE);
