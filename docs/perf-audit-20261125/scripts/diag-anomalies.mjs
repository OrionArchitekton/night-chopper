import { DATA_DIR, DIST_DIR, launchOwnedChrome, setupCdpTab, startStaticServer, wait } from './nc-perf-lib.mjs';
import path from 'node:path';
import fs from 'node:fs/promises';

const server = await startStaticServer(DIST_DIR, 4198);
const out = {};
try {
  const rtx = await launchOwnedChrome({ backend: 'rtx5060ti', port: 9235, windowSize: '2560,1440' });
  try {
    // 1. Check Stage 1 low draws=24 cause
    {
      const tab = await setupCdpTab(rtx, { width: 1920, height: 1080, dpr: 1, qualityPref: 'low' });
      await tab.navigateAndWait(`${server.origin}/?stage=0&aircraft=helicopter&pilot=niko&autostart=1`, 800);
      await wait(2500);
      const s1Before = await tab.evalJs(`({
        hudHidden: document.getElementById('hud')?.hidden,
        overlayHidden: document.getElementById('overlay')?.hidden,
        overlayTitle: document.getElementById('dialog-title')?.textContent,
        objective: document.getElementById('objective')?.textContent,
        progs: window.__ncPerf.totalProgramsLinked,
        drawsNow: (() => { window.__ncPerfControl.startRecording(); return null; })(),
      })`);
      await wait(1000);
      const s1Snap = await tab.evalJs(`window.__ncPerfControl.stopRecording()`);
      out.stage1LowCheck = { s1Before, frames: s1Snap.frames.length, draws0: s1Snap.frames[0]?.draws, tris0: s1Snap.frames[0]?.tris, compileHitches: s1Snap.shaderCompiles };
      await tab.close();
    }

    // 2. Check Stage 7 High after load (check our new drawStall instrumentation!)
    {
      const tab = await setupCdpTab(rtx, { width: 1920, height: 1080, dpr: 1, qualityPref: 'high' });
      await tab.navigateAndWait(`${server.origin}/?stage=6&aircraft=helicopter&pilot=niko&autostart=1`, 400);
      await wait(6000);
      const s7Snap = await tab.evalJs(`window.__ncPerfControl.snapshot()`);
      out.stage7HighStalls = {
        totalCompileMs: s7Snap.totalCompileMs,
        shaderCompiles: s7Snap.shaderCompiles,
        longTasks: s7Snap.longTasks,
        progs: s7Snap.glResources.totalProgramsLinked,
      };
      await tab.close();
    }

    // 3. Check 390x844 mobile portrait
    {
      const tab = await setupCdpTab(rtx, { width: 390, height: 844, dpr: 3, mobile: true, qualityPref: 'auto' });
      await tab.navigateAndWait(`${server.origin}/?stage=0&aircraft=helicopter&pilot=niko&autostart=1`, 2000);
      await wait(2000);
      const mob = await tab.evalJs(`({
        hudHidden: document.getElementById('hud')?.hidden,
        loadingHidden: document.getElementById('loading')?.hidden,
        menuHidden: document.getElementById('menu')?.hidden,
        overlayHidden: document.getElementById('overlay')?.hidden,
        fatalHidden: document.getElementById('fatal')?.hidden,
        webglMeta: window.__ncPerf.webglMeta,
        progs: window.__ncPerf.totalProgramsLinked,
        framesLen: window.__ncPerf.frames.length,
        errors: window.__ncPerf.longTasks.length,
      })`);
      out.mobilePortraitCheck = mob;
      await tab.close();
    }
  } finally {
    await rtx.close();
  }

  // 4. Quick WSL2 SwiftShader & llvmpipe actual frame time test (12s sample)
  for (const swBackend of ['wsl_llvmpipe', 'wsl_swiftshader']) {
    const sw = await launchOwnedChrome({ backend: swBackend, port: 9237, windowSize: '1280,720' });
    try {
      const tab = await setupCdpTab(sw, { width: 1280, height: 720, dpr: 1, qualityPref: 'auto' });
      await tab.navigateAndWait(`${server.origin}/?stage=0&aircraft=helicopter&pilot=niko&autostart=1`, 1000);
      for (let i = 0; i < 40; i++) {
        if (await tab.evalJs(`window.__ncPerf.totalProgramsLinked > 0`)) break;
        await wait(250);
      }
      await wait(1500);
      await tab.evalJs(`window.__ncPerfControl.startRecording()`);
      await wait(10000);
      const snap = await tab.evalJs(`window.__ncPerfControl.stopRecording()`);
      out[swBackend] = {
        webglMeta: snap.webglMeta,
        framesRecorded: snap.frames.length,
        avgIntervalMs: snap.frames.length ? Number((snap.frames.reduce((a, b) => a + b.intervalMs, 0) / snap.frames.length).toFixed(1)) : null,
        avgCpuMs: snap.frames.length ? Number((snap.frames.reduce((a, b) => a + b.cpuMs, 0) / snap.frames.length).toFixed(1)) : null,
        draws0: snap.frames[0]?.draws ?? null,
        shaderCompiles: snap.shaderCompiles.slice(0, 10),
      };
      await tab.close();
    } finally {
      await sw.close();
    }
  }
} finally {
  await server.close();
}

const diagPath = path.join(DATA_DIR, 'diagnostics-anomalies.json');
await fs.writeFile(diagPath, JSON.stringify(out, null, 2));
console.log(JSON.stringify(out, null, 2));
