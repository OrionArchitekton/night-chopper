#!/usr/bin/env node
// Layer 3 + Layer 4 Built-Artifact & Live Browser Acceptance Harness
// Night Chopper: Afterlight 3D Studio Transformation Independent QA Gate.
//
// Executes against built `dist/` (plus controlled Vite dev probe strictly to verify
// whether `?highEffects=1` works in production vs `import.meta.env.DEV` and to reproduce
// the Section 9 SwiftShader `?highEffects=1` post-stack artifact `GFX-036`).
//
// Usage:
//   node tests/live-browser-acceptance.mjs \
//     --capture-dir=/home/orion/.gemini/antigravity/brain/cf1bf2e0-de55-4992-9b23-fbae736d4078/scratch/baseline-captures \
//     --out=docs/studio-transformation/evidence/wave0-live-browser-baseline.json \
//     --md-out=docs/studio-transformation/evidence/wave0-live-browser-baseline.md

import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

import { VERSION, MISSIONS } from '../src/config.js';
import { graphicsDiagnostics } from '../dev/verification-diagnostics.mjs';
import { computeImageMetrics, hammingDistanceHex64 } from './lib/png-metrics.mjs';
import {
  wait,
  classifyGpuBackend,
  startDistServer,
  startViteDevServer,
  launchDisposableBrowser,
  createInstrumentedPage,
} from './lib/browser-cdp-harness.mjs';
import { runAudioAcceptanceProbe } from './lib/audio-acceptance-probe.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const DIST_DIR = path.join(REPO_ROOT, 'dist');

function parseArgs(argv) {
  const opts = {
    captureDir: path.join(REPO_ROOT, '.tmp-qa-captures'),
    jsonOut: null,
    mdOut: null,
    copyRepresentativeDir: null,
    stages: Array.from({ length: MISSIONS.length }, (_, i) => i + 1),
    suite: 'all', // 'all' | 'gpu' | 'swiftshader'
    merge: false,
  };
  for (const arg of argv) {
    if (arg.startsWith('--capture-dir=')) opts.captureDir = path.resolve(arg.slice(14));
    else if (arg.startsWith('--out=')) opts.jsonOut = path.resolve(REPO_ROOT, arg.slice(6));
    else if (arg.startsWith('--md-out=')) opts.mdOut = path.resolve(REPO_ROOT, arg.slice(9));
    else if (arg.startsWith('--copy-rep-dir=')) opts.copyRepresentativeDir = path.resolve(arg.slice(15));
    else if (arg.startsWith('--stages=')) {
      opts.stages = arg
        .slice(9)
        .split(',')
        .map((x) => Number(x.trim()))
        .filter((n) => Number.isInteger(n) && n >= 1 && n <= MISSIONS.length);
    } else if (arg.startsWith('--suite=')) opts.suite = arg.slice(8).trim();
    else if (arg === '--merge') opts.merge = true;
  }
  return opts;
}

function getGitSha() {
  try {
    return execFileSync('git', ['rev-parse', 'HEAD'], { cwd: REPO_ROOT, encoding: 'utf8' }).trim();
  } catch {
    return 'unknown';
  }
}

function getGitBranch() {
  try {
    return execFileSync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], {
      cwd: REPO_ROOT,
      encoding: 'utf8',
    }).trim();
  } catch {
    return 'unknown';
  }
}

function walkFiles(dir) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) out.push(...walkFiles(p));
    else if (ent.isFile()) out.push(p);
  }
  return out.sort();
}

function auditBuiltDistDirectory() {
  if (!fs.existsSync(path.join(DIST_DIR, 'index.html'))) {
    throw new Error('Built dist/index.html missing; run `npm run build` before live-browser-acceptance.mjs');
  }
  const allFiles = walkFiles(DIST_DIR);
  let totalBytes = 0;
  let jsRawBytes = 0;
  let jsGzipBytes = 0;
  let cssRawBytes = 0;
  let cssGzipBytes = 0;
  let ktx2Bytes = 0;
  let glbBytes = 0;
  let webpBytes = 0;
  let audioBytes = 0;
  const bundles = [];

  for (const f of allFiles) {
    const rel = path.relative(DIST_DIR, f);
    const buf = fs.readFileSync(f);
    totalBytes += buf.byteLength;
    if (rel.startsWith('assets/') && (rel.endsWith('.js') || rel.endsWith('.css'))) {
      const gz = gzipSync(buf).byteLength;
      if (rel.endsWith('.js')) {
        jsRawBytes += buf.byteLength;
        jsGzipBytes += gz;
      } else {
        cssRawBytes += buf.byteLength;
        cssGzipBytes += gz;
      }
      bundles.push({
        file: rel,
        rawBytes: buf.byteLength,
        gzipBytes: gz,
        sha256: createHash('sha256').update(buf).digest('hex').slice(0, 16),
      });
    } else if (rel.endsWith('.ktx2')) ktx2Bytes += buf.byteLength;
    else if (rel.endsWith('.glb')) glbBytes += buf.byteLength;
    else if (rel.endsWith('.webp')) webpBytes += buf.byteLength;
    else if (rel.endsWith('.ogg') || rel.endsWith('.opus')) audioBytes += buf.byteLength;
  }

  return {
    totalFiles: allFiles.length,
    totalBytes,
    totalMiB: Number((totalBytes / (1024 * 1024)).toFixed(2)),
    jsRawBytes,
    jsGzipKiB: Number((jsGzipBytes / 1024).toFixed(2)),
    cssRawBytes,
    cssGzipKiB: Number((cssGzipBytes / 1024).toFixed(2)),
    ktx2MiB: Number((ktx2Bytes / (1024 * 1024)).toFixed(2)),
    glbMiB: Number((glbBytes / (1024 * 1024)).toFixed(2)),
    webpMiB: Number((webpBytes / (1024 * 1024)).toFixed(2)),
    audioMiB: Number((audioBytes / (1024 * 1024)).toFixed(2)),
    bundles,
  };
}

const HUD_AND_TOUCH_INSPECT_EXPR = `(() => {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const viewportArea = Math.max(1, vw * vh);
  const isVisible = (el) => {
    if (!el || el.hidden) return false;
    const st = getComputedStyle(el);
    if (st.display === 'none' || st.visibility === 'hidden' || Number(st.opacity) === 0) return false;
    const r = el.getBoundingClientRect();
    return r.width > 1 && r.height > 1;
  };

  // Rasterize persistent opaque HUD + 4-zone touch button bounding boxes onto a 160x90 grid (SYSTEM-CONTRACTS.md Section 4.2)
  const gxN = 160;
  const gyN = 90;
  const occGrid = new Uint8Array(gxN * gyN);
  const transientGrid = new Uint8Array(gxN * gyN);
  const persistentOpaqueSelectors = [
    '#hud .hud-top',
    '#rescue-strip',
    '#mission-mechanic-card',
    '#hud .hull-panel',
    '#hud .weapon-readouts',
    '#hud .minimap-wrap',
    '#touch-stick',
    '#touch-controls button',
  ];
  const transientSelectors = [
    '#flight-objective',
    '#exfil-banner',
    '#flight-warning',
    '#boss-hud',
    '#contract-progress',
    '#radio-order',
    '#toast',
    '#combo',
    '#rescue-progress',
    '#hud .flight-shortcuts',
    '#gpws-alert',
  ];
  const visiblePanels = [];
  const markRect = (grid, r) => {
    const x0 = Math.max(0, Math.floor((r.left / vw) * gxN));
    const x1 = Math.min(gxN, Math.ceil((r.right / vw) * gxN));
    const y0 = Math.max(0, Math.floor((r.top / vh) * gyN));
    const y1 = Math.min(gyN, Math.ceil((r.bottom / vh) * gyN));
    for (let gy = y0; gy < y1; gy++) {
      for (let gx = x0; gx < x1; gx++) grid[gy * gxN + gx] = 1;
    }
  };
  for (const sel of persistentOpaqueSelectors) {
    for (const el of document.querySelectorAll(sel)) {
      if (!isVisible(el)) continue;
      const r = el.getBoundingClientRect();
      visiblePanels.push({
        selector: el.id ? '#' + el.id : sel,
        persistent: true,
        x: Math.round(r.left),
        y: Math.round(r.top),
        w: Math.round(r.width),
        h: Math.round(r.height),
      });
      markRect(occGrid, r);
      markRect(transientGrid, r);
    }
  }
  for (const sel of transientSelectors) {
    for (const el of document.querySelectorAll(sel)) {
      if (!isVisible(el)) continue;
      if (el.id === 'toast' && !el.textContent.trim()) continue;
      const r = el.getBoundingClientRect();
      visiblePanels.push({
        selector: el.id ? '#' + el.id : sel,
        persistent: false,
        x: Math.round(r.left),
        y: Math.round(r.top),
        w: Math.round(r.width),
        h: Math.round(r.height),
      });
      markRect(transientGrid, r);
    }
  }
  let occupiedCells = 0;
  let transientCells = 0;
  for (let i = 0; i < occGrid.length; i++) {
    occupiedCells += occGrid[i];
    transientCells += transientGrid[i];
  }
  const hudUnionPct = Number(((occupiedCells / occGrid.length) * 100).toFixed(2));
  const transientInclusiveHudPct = Number(((transientCells / transientGrid.length) * 100).toFixed(2));
  const rawPanelSumPct = Number(
    ((visiblePanels.filter((p) => p.persistent).reduce((s, p) => s + p.w * p.h, 0) / viewportArea) * 100).toFixed(2)
  );

  // Inspect touch & HUD interactive buttons
  const requiredTouchIds = [
    'touch-stick',
    'touch-climb',
    'touch-descend',
    'touch-flare',
    'touch-shield',
    'touch-wingmateCmd',
    'touch-boost',
    'touch-rocket',
    'touch-fire',
    'touch-suppress',
    'visor-toggle',
    'game-sound',
    'pause',
  ];
  const controls = [];
  const missingIds = [];
  const undersizedIds = [];
  const outOfViewportIds = [];
  for (const id of requiredTouchIds) {
    const el = document.getElementById(id);
    if (!el) {
      missingIds.push(id);
      continue;
    }
    const vis = isVisible(el);
    const r = el.getBoundingClientRect();
    const rec = {
      id,
      visible: vis,
      x: Number(r.left.toFixed(1)),
      y: Number(r.top.toFixed(1)),
      w: Number(r.width.toFixed(1)),
      h: Number(r.height.toFixed(1)),
    };
    controls.push(rec);
    if (vis) {
      if (r.width < 44 || r.height < 44) undersizedIds.push(\`\${id}(\${rec.w}x\${rec.h})\`);
      if (r.left < -0.5 || r.top < -0.5 || r.right > vw + 0.5 || r.bottom > vh + 0.5) {
        outOfViewportIds.push(\`\${id}(\${rec.x},\${rec.y},\${rec.w}x\${rec.h})\`);
      }
    }
  }

  const overlappingPairs = [];
  const visControls = controls.filter((c) => c.visible);
  for (let i = 0; i < visControls.length; i++) {
    for (let j = i + 1; j < visControls.length; j++) {
      const a = visControls[i];
      const b = visControls[j];
      const ix = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x));
      const iy = Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
      if (ix * iy > 4) {
        overlappingPairs.push(\`\${a.id}<->\${b.id}\`);
      }
    }
  }

  return {
    viewport: [vw, vh],
    touchModeActive: document.body.classList.contains('touch'),
    compatibilityClass: document.body.classList.contains('compatibility'),
    hudUnionPct,
    rawPanelSumPct,
    visiblePanelCount: visiblePanels.length,
    visiblePanels,
    controls,
    missingIds,
    undersizedIds,
    outOfViewportIds,
    overlappingPairs,
  };
})()`;

async function saveCapture(captureDir, filename, buf) {
  await fsp.mkdir(captureDir, { recursive: true });
  const fullPath = path.join(captureDir, filename);
  await fsp.writeFile(fullPath, buf);
  return {
    filename,
    metrics: computeImageMetrics(buf),
  };
}

async function runHardwareGpu10StageAndBootSuite(
  distOrigin,
  captureDir,
  defects,
  selectedStages = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
  includeHangarBoot = true
) {
  let browser;
  try {
    browser = await launchDisposableBrowser({
      mode: 'hardware_gpu',
      port: 9283,
      windowSize: '1280,720',
    });
  } catch (err) {
    return {
      available: false,
      error: err.message,
    };
  }

  try {
    const page = await createInstrumentedPage(browser, { width: 1280, height: 720 });
    try {
      let hangarProbe = null;
      let hangarShot = null;
      let backendClass = 'unknown';

      if (includeHangarBoot) {
        await page.navigate(`${distOrigin}/?stage=0`);
        await page.waitForCondition("document.getElementById('menu') && !document.getElementById('menu').hidden", 15000);
        await wait(1400); // Allow the 1200ms Hangar setTimeout (PERF-011) to fire and warm shaders
        await page.waitForCondition("document.getElementById('deck-readiness')?.dataset?.ready === 'ready'", 15000);

        hangarProbe = await page.evaluate(`(() => {
          const p = window.__ncQaProbe;
          return {
            menuVisibleMs: p.menuVisibleMs,
            deckReadyMs: p.deckReadyMs,
            webglContextsCreated: p.webglContextsCreated,
            webglInfo: p.webglInfo,
            preGestureAudioContexts: p.audioContexts.length,
            preGestureAudioFetches: p.preGestureAudioFetches,
          };
        })()`);

        backendClass = classifyGpuBackend({
          compatibility: false,
          vendor: hangarProbe.webglInfo?.vendor,
          renderer: hangarProbe.webglInfo?.renderer,
        });

        const mainSrcForBoot = fs.readFileSync(path.join(REPO_ROOT, 'src/main.js'), 'utf8');
        const hasHardcoded1200ms = /setTimeout\s*\([^)]*,\s*1200\s*\)/.test(mainSrcForBoot);
        if (hasHardcoded1200ms || (hangarProbe.deckReadyMs != null && hangarProbe.deckReadyMs > 3800)) {
          defects.push(
            `PERF-011:live_hangar_deck_ready_delayed_by_setTimeout(deckReadyMs=${hangarProbe.deckReadyMs}ms)`
          );
        }

        hangarShot = await saveCapture(
          captureDir,
          'hangar-desktop-rtx5060ti.png',
          await page.screenshotBuffer()
        );
      } else {
        await page.navigate(`${distOrigin}/?autostart=1&stage=${(selectedStages[0] || 1) - 1}`);
        await page.waitForCondition("document.getElementById('deck-readiness')?.dataset?.ready === 'ready'", 15000);
        const wInfo = await page.evaluate('window.__ncQaProbe.webglInfo');
        hangarProbe = { webglInfo: wInfo };
        backendClass = classifyGpuBackend({
          compatibility: false,
          vendor: wInfo?.vendor,
          renderer: wInfo?.renderer,
        });
      }

      // Force High graphics quality in saved settings so stages run full post-processing composer on hardware GPU
      await page.evaluate(`(() => {
        try {
          const raw = localStorage.getItem('night-chopper-save-v1');
          const parsed = raw ? JSON.parse(raw) : {};
          parsed.settings = { ...(parsed.settings || {}), quality: 'high' };
          localStorage.setItem('night-chopper-save-v1', JSON.stringify(parsed));
        } catch {}
      })()`);

      // Capture selected stages on built dist/ via real gameplay path (`/?autostart=1&stage=N`)
      const stages = [];
      let totalDiagErrors = 0;
      let desktopHud = null;
      for (const stageNum of selectedStages) {
        const s = stageNum - 1;
        await page.navigate(`${distOrigin}/?autostart=1&stage=${s}&hotExtraction=1`);
        await page.waitForCondition(
          "document.getElementById('hud') && !document.getElementById('hud').hidden && document.getElementById('deck-readiness')?.dataset?.ready === 'ready'",
          15000
        );
        await page.evaluate('window.__ncQaProbe.startFrameCapture()');
        await page.keyDown('KeyW', 'w');
        await wait(650);
        await page.keyUp('KeyW', 'w');
        const frameStats = await page.evaluate('window.__ncQaProbe.stopFrameCapture()');
        if (!desktopHud) {
          desktopHud = await page.evaluate(HUD_AND_TOUCH_INSPECT_EXPR);
        }
        const pngBuf = await page.screenshotBuffer();
        const fname = `stage-${String(s + 1).padStart(2, '0')}-${MISSIONS[s].mapKind}-dist-gpu.png`;
        const cap = await saveCapture(captureDir, fname, pngBuf);
        const diag = graphicsDiagnostics(page.events);
        const diagSum = Object.values(diag).reduce((a, b) => a + b, 0);
        totalDiagErrors += diagSum;

        const hudSnap = await page.evaluate(`({
          district: document.getElementById('district-label')?.textContent,
          cabinValue: document.getElementById('cabin-value')?.textContent,
          flightTimer: document.getElementById('flight-timer')?.textContent,
          toastText: document.getElementById('toast')?.textContent,
        })`);

        stages.push({
          stage: s + 1,
          name: MISSIONS[s].name,
          mapKind: MISSIONS[s].mapKind,
          backendClass,
          frameStats,
          hudSnap,
          diagnostics: diag,
          image: cap.metrics,
          captureFile: fname,
        });
      }

      if (desktopHud && desktopHud.hudUnionPct > 16.0) {
        defects.push(
          `GFX-025/GAME-06:desktop_1280x720_hud_occupancy_exceeds_16pct(measured=${desktopHud.hudUnionPct}%)`
        );
      }

      return {
        available: true,
        launchedViaWindowsHost: browser.launchedViaWindowsHost,
        browserProduct: browser.browserVersion?.product,
        backendClass,
        isHardwareGpu: backendClass === 'hardware_discrete_gpu' || backendClass === 'hardware_integrated_gpu',
        webglInfo: hangarProbe.webglInfo,
        hangarBoot: hangarShot
          ? {
              menuVisibleMs: hangarProbe.menuVisibleMs,
              deckReadyMs: hangarProbe.deckReadyMs,
              preGestureAudioContexts: hangarProbe.preGestureAudioContexts,
              preGestureAudioFetches: hangarProbe.preGestureAudioFetches,
              hangarImage: hangarShot.metrics,
            }
          : null,
        desktopHud1280x720: desktopHud,
        totalDiagnosticErrorsAcross10Stages: totalDiagErrors,
        stages,
      };
    } finally {
      await page.close();
    }
  } finally {
    await browser.close();
  }
}

async function runSwiftShaderHighEffectsAndFallbackSuite(distOrigin, captureDir, defects) {
  const browser = await launchDisposableBrowser({
    mode: 'swiftshader',
    port: 9284,
    windowSize: '1280,720',
  });

  try {
    // 1. Probe SwiftShader backend & check whether `?highEffects=1` works on built `dist/`
    const page = await createInstrumentedPage(browser, { width: 1280, height: 720 });
    let swiftBackendClass = 'unknown';
    let swiftWebglInfo = null;
    let distHighEffectsShot = null;
    let distStandardShot = null;
    let viteDevHighEffectsComparison = null;

    try {
      await page.navigate(`${distOrigin}/?autostart=1&stage=0`);
      await page.waitForCondition("document.getElementById('hud') && !document.getElementById('hud').hidden", 45000);
      await wait(1400);
      swiftWebglInfo = await page.evaluate('window.__ncQaProbe.webglInfo');
      swiftBackendClass = classifyGpuBackend({
        compatibility: false,
        vendor: swiftWebglInfo?.vendor,
        renderer: swiftWebglInfo?.renderer,
      });
      distStandardShot = await saveCapture(
        captureDir,
        'stage-01-dist-swiftshader-standard.png',
        await page.screenshotBuffer()
      );

      await page.navigate(`${distOrigin}/?highEffects=1&autostart=1&stage=0`);
      await page.waitForCondition("document.getElementById('hud') && !document.getElementById('hud').hidden", 65000);
      await wait(1400);
      distHighEffectsShot = await saveCapture(
        captureDir,
        'stage-01-dist-swiftshader-highEffects-param.png',
        await page.screenshotBuffer()
      );

      // Check whether `?highEffects=1` is honored directly in built `dist/` or gated to DEV
      const distDHashDist = hammingDistanceHex64(
        distStandardShot.metrics.dHash64,
        distHighEffectsShot.metrics.dHash64
      );
      const mainSrc = fs.readFileSync(path.join(REPO_ROOT, 'src/main.js'), 'utf8');
      const highEffectsGatedToDevOnly = /import\.meta\.env\.DEV\s*&&\s*params\.get\(\s*['"]highEffects['"]\s*\)/.test(
        mainSrc
      );
      if (highEffectsGatedToDevOnly) {
        defects.push('GFX-042:highEffects_query_param_stripped_in_prod_dist_by_import_meta_env_DEV');
      }

      if (!highEffectsGatedToDevOnly) {
        // Evaluate `?highEffects=1` directly on built `dist/` under SwiftShader (`meanRowOscillation <= 1.35`, `glError === 0`)
        const hiDiag = graphicsDiagnostics(page.events);
        const glErrors = Object.values(hiDiag).reduce((a, b) => a + b, 0);
        const stripeRatioDelta = Number(
          (
            distHighEffectsShot.metrics.stripeRowToColGradRatio -
            distStandardShot.metrics.stripeRowToColGradRatio
          ).toFixed(3)
        );
        const rowOscRatio = Number(
          (
            distHighEffectsShot.metrics.meanRowOscillation /
            Math.max(distStandardShot.metrics.meanRowOscillation, 1e-5)
          ).toFixed(2)
        );
        if (
          rowOscRatio > 1.35 ||
          distHighEffectsShot.metrics.pctClippedWhite >
            distStandardShot.metrics.pctClippedWhite + 2.5 ||
          glErrors > 0
        ) {
          defects.push(
            `GFX-036:swiftshader_highEffects_post_stack_artifact(dHashDist=${distDHashDist},rowOscRatio=${rowOscRatio}x,glErrors=${glErrors},clippedWhite=${distStandardShot.metrics.pctClippedWhite}%->${distHighEffectsShot.metrics.pctClippedWhite}%)`
          );
        }
        viteDevHighEffectsComparison = {
          evaluatedOnBuiltDist: true,
          distHighEffectsDHashDistance: distDHashDist,
          highEffectsGatedToDevOnly,
          devStandard: distStandardShot.metrics,
          devHighEffects: distHighEffectsShot.metrics,
          devDHashDistance: distDHashDist,
          stripeRatioDelta,
          rowOscillationMultiplier: rowOscRatio,
          glErrors,
        };
      } else {
        // 2. Boot Vite dev server specifically when `?highEffects=1` was stripped in prod
        const vite = await startViteDevServer(REPO_ROOT);
        try {
          await page.navigate(`${vite.origin}/?autostart=1&stage=0`);
          await page.waitForCondition("document.getElementById('hud') && !document.getElementById('hud').hidden", 18000);
          await wait(1800);
          const devStd = await saveCapture(
            captureDir,
            'stage-01-dev-swiftshader-standard.png',
            await page.screenshotBuffer()
          );

          await page.navigate(`${vite.origin}/?highEffects=1&autostart=1&stage=0`);
          await page.waitForCondition("document.getElementById('hud') && !document.getElementById('hud').hidden", 18000);
          await wait(1800);
          const devHi = await saveCapture(
            captureDir,
            'stage-01-dev-swiftshader-highEffects-artifact.png',
            await page.screenshotBuffer()
          );

          const devDHashDist = hammingDistanceHex64(devStd.metrics.dHash64, devHi.metrics.dHash64);
          const stripeRatioDelta = Number(
            (devHi.metrics.stripeRowToColGradRatio - devStd.metrics.stripeRowToColGradRatio).toFixed(3)
          );
          const rowOscRatio = Number(
            (
              devHi.metrics.meanRowOscillation / Math.max(devStd.metrics.meanRowOscillation, 1e-5)
            ).toFixed(2)
          );

          if (rowOscRatio > 1.35 || devHi.metrics.pctClippedWhite > devStd.metrics.pctClippedWhite + 2.5) {
            defects.push(
              `GFX-036:swiftshader_highEffects_post_stack_artifact(dHashDist=${devDHashDist},rowOscRatio=${rowOscRatio}x,clippedWhite=${devStd.metrics.pctClippedWhite}%->${devHi.metrics.pctClippedWhite}%)`
            );
          }

          viteDevHighEffectsComparison = {
            evaluatedOnBuiltDist: false,
            distHighEffectsDHashDistance: distDHashDist,
            highEffectsGatedToDevOnly,
            devStandard: devStd.metrics,
            devHighEffects: devHi.metrics,
            devDHashDistance: devDHashDist,
            stripeRatioDelta,
            rowOscillationMultiplier: rowOscRatio,
          };
        } finally {
          await vite.close();
        }
      }
    } finally {
      await page.close();
    }

    // 3. Canvas2D Fallback (`?renderer=2d`) on built `dist/`
    const c2dPage = await createInstrumentedPage(browser, { width: 1280, height: 720 });
    let canvas2dResult;
    try {
      await c2dPage.navigate(`${distOrigin}/?renderer=2d&autostart=1&stage=0`);
      await c2dPage.waitForCondition(
        "document.body.classList.contains('compatibility') && !document.getElementById('hud').hidden",
        15000
      );
      const timerStart = await c2dPage.evaluate("document.getElementById('flight-timer')?.textContent");
      const bearingStart = await c2dPage.evaluate("document.getElementById('bearing-value')?.textContent");
      await c2dPage.keyDown('KeyW', 'w');
      await wait(2200);
      await c2dPage.keyUp('KeyW', 'w');
      const timerAfter = await c2dPage.evaluate("document.getElementById('flight-timer')?.textContent");
      const bearingAfter = await c2dPage.evaluate("document.getElementById('bearing-value')?.textContent");
      const c2dProbe = await c2dPage.evaluate(`({
        compatibility: document.body.classList.contains('compatibility'),
        webglContextsCreated: window.__ncQaProbe.webglContextsCreated,
        canvas2dContextsCreated: window.__ncQaProbe.canvas2dContextsCreated,
        fatalHidden: document.getElementById('fatal')?.hidden,
      })`);
      const c2dShot = await saveCapture(
        captureDir,
        'stage-01-dist-canvas2d-fallback.png',
        await c2dPage.screenshotBuffer()
      );
      const c2dDiag = graphicsDiagnostics(c2dPage.events);
      const c2dPass =
        c2dProbe.compatibility === true &&
        c2dProbe.webglContextsCreated === 0 &&
        c2dProbe.fatalHidden === true &&
        c2dShot.metrics.pctNonBlack > 5.0 &&
        (timerAfter !== timerStart || bearingAfter !== bearingStart) &&
        Object.values(c2dDiag).every((v) => v === 0);

      if (!c2dPass) {
        defects.push('CANVAS2D:fallback_renderer_2d_failed_smoke_invariants');
      }

      canvas2dResult = {
        pass: c2dPass,
        backendClass: classifyGpuBackend({ compatibility: c2dProbe.compatibility }),
        ...c2dProbe,
        timerStart,
        timerAfter,
        bearingStart,
        bearingAfter,
        diagnostics: c2dDiag,
        image: c2dShot.metrics,
      };
    } finally {
      await c2dPage.close();
    }

    // 4. Mobile Safe-Area, Touch Hit-Targets (`>=44x44px`), and Mobile HUD Occupancy (`844x390` landscape & `390x844` portrait)
    const mobileViewports = [
      { label: 'mobile_landscape_844x390', width: 844, height: 390 },
      { label: 'mobile_portrait_390x844', width: 390, height: 844 },
    ];
    const mobileChecks = {};
    for (const vp of mobileViewports) {
      const mPage = await createInstrumentedPage(browser, {
        width: vp.width,
        height: vp.height,
        deviceScaleFactor: 2,
        mobile: true,
        touch: true,
      });
      try {
        await mPage.navigate(`${distOrigin}/?autostart=1&stage=0&hotExtraction=1`);
        await mPage.waitForCondition("document.getElementById('hud') && !document.getElementById('hud').hidden", 15000);
        // Dispatch a synthetic touch so body.touch activates just as on real mobile devices
        await mPage.call('Input.dispatchTouchEvent', {
          type: 'touchStart',
          touchPoints: [{ x: Math.round(vp.width * 0.5), y: Math.round(vp.height * 0.5), id: 1 }],
        });
        await mPage.call('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        await wait(600);

        const mInspect = await mPage.evaluate(HUD_AND_TOUCH_INSPECT_EXPR);
        const mShot = await saveCapture(
          captureDir,
          `ui-${vp.label}-dist.png`,
          await mPage.screenshotBuffer()
        );

        if (mInspect.missingIds.includes('touch-suppress')) {
          defects.push(`GAME-05:${vp.label}_missing_touch_suppress_button_in_live_dom`);
        }
        if (mInspect.undersizedIds.length > 0) {
          defects.push(
            `UI-HIT-TARGET:${vp.label}_controls_below_44px([${mInspect.undersizedIds.join(',')}])`
          );
        }
        if (mInspect.outOfViewportIds.length > 0) {
          defects.push(
            `UI-SAFE-AREA:${vp.label}_controls_outside_viewport([${mInspect.outOfViewportIds.join(',')}])`
          );
        }
        if (mInspect.overlappingPairs.length > 0) {
          defects.push(
            `UI-OVERLAP:${vp.label}_overlapping_controls([${mInspect.overlappingPairs.join(',')}])`
          );
        }
        if (mInspect.hudUnionPct > 28.0) {
          defects.push(
            `GFX-025/GAME-06:${vp.label}_hud_occupancy_exceeds_28pct(measured=${mInspect.hudUnionPct}%)`
          );
        }

        mobileChecks[vp.label] = {
          ...mInspect,
          image: mShot.metrics,
        };
      } finally {
        await mPage.close();
      }
    }

    // 5. Live Browser WebAudio Signal, Pre-Gesture, Mute, and Pause Telemetry on built `dist/`
    const aPage = await createInstrumentedPage(browser, { width: 1280, height: 720 });
    let liveWebAudioTelemetry;
    try {
      await aPage.navigate(`${distOrigin}/?renderer=2d&stage=0`); // Fast deterministic deck boot for pure WebAudio PCM probe
      await aPage.waitForCondition(
        "document.getElementById('menu') && !document.getElementById('menu').hidden && !document.getElementById('launch')?.disabled",
        15000
      );
      await wait(900);

      const preGesture = await aPage.evaluate(`({
        audioContextsCount: window.__ncQaProbe.audioContexts.length,
        audioContextStates: window.__ncQaProbe.audioContexts.map((c) => c.state),
        preGestureAudioFetches: window.__ncQaProbe.preGestureAudioFetches,
      })`);
      if (preGesture.audioContextsCount > 0 || preGesture.preGestureAudioFetches > 0) {
        defects.push('SND-PREGESTURE:live_browser_created_AudioContext_or_fetched_audio_before_gesture');
      }

      // Real user gesture: click #launch (Stage 1 Hot Launch enters #hud directly; non-hot-launch opens #overlay)
      await aPage.clickSelector('#launch');
      await aPage.waitForCondition(
        "(document.getElementById('hud') && !document.getElementById('hud').hidden) || (document.getElementById('overlay') && !document.getElementById('overlay').hidden)",
        15000
      );
      const hasBriefingModal = await aPage.evaluate(
        "Boolean(document.getElementById('overlay') && !document.getElementById('overlay').hidden)"
      );
      if (hasBriefingModal) {
        await wait(250);
        await aPage.clickSelector('#dialog-actions .primary');
      }
      await aPage.waitForCondition("document.getElementById('hud') && !document.getElementById('hud').hidden", 15000);
      await wait(500);

      // Record 2.0s of active flight + gun + rocket + shield combat PCM
      await aPage.evaluate('window.__ncQaProbe.startPcmCapture()');
      await aPage.keyDown('KeyW', 'w');
      await aPage.keyDown('Space', ' ');
      await wait(700);
      await aPage.tapKey('KeyE', 'e');
      await wait(400);
      await aPage.tapKey('KeyQ', 'q');
      await wait(900);
      await aPage.keyUp('KeyW', 'w');
      await aPage.keyUp('Space', ' ');
      const activePcm = await aPage.evaluate('window.__ncQaProbe.stopPcmCapture()');
      const activeNodes = await aPage.evaluate('({ ...window.__ncQaProbe.audioNodes })');

      if (activePcm.clippedSamples > 0 || activePcm.peak > 0.98) {
        defects.push(
          `SND-008:live_webaudio_peak_or_clipping_excess(peakDbfs=${activePcm.peakDbfs},clipped=${activePcm.clippedSamples})`
        );
      }
      if (Math.abs(activePcm.dcOffsetL) > 0.002 || Math.abs(activePcm.dcOffsetR) > 0.002) {
        defects.push(
          `SND-DC-OFFSET:live_webaudio_dc_offset_exceeds_0_002(L=${activePcm.dcOffsetL},R=${activePcm.dcOffsetR})`
        );
      }

      // Test Mute (`KeyM`)
      await aPage.tapKey('KeyM', 'm');
      await wait(350);
      await aPage.evaluate('window.__ncQaProbe.startPcmCapture()');
      await wait(600);
      const mutedPcm = await aPage.evaluate('window.__ncQaProbe.stopPcmCapture()');

      // Test Unmute (`KeyM`)
      await aPage.tapKey('KeyM', 'm');
      await wait(350);
      await aPage.evaluate('window.__ncQaProbe.startPcmCapture()');
      await wait(600);
      const unmutedPcm = await aPage.evaluate('window.__ncQaProbe.stopPcmCapture()');

      // Test Pause (`Escape`)
      await aPage.tapKey('Escape', 'Escape');
      await wait(350);
      await aPage.evaluate('window.__ncQaProbe.startPcmCapture()');
      await wait(600);
      const pausedPcm = await aPage.evaluate('window.__ncQaProbe.stopPcmCapture()');

      liveWebAudioTelemetry = {
        preGesture,
        activeCombatBurst: activePcm,
        mutedWindow: mutedPcm,
        unmutedWindow: unmutedPcm,
        pausedWindow: pausedPcm,
        audioNodesCreated: activeNodes,
      };
    } finally {
      await aPage.close();
    }

    return {
      browserProduct: browser.browserVersion?.product,
      backendClass: swiftBackendClass,
      webglInfo: swiftWebglInfo,
      distStandardImage: distStandardShot?.metrics,
      distHighEffectsImage: distHighEffectsShot?.metrics,
      viteDevHighEffectsComparison,
      canvas2dFallback: canvas2dResult,
      mobileChecks,
      liveWebAudioTelemetry,
    };
  } finally {
    await browser.close();
  }
}

function renderMarkdownReport(report, isWave6Target = false) {
  const hw = report.hardwareGpuSuite;
  const igpu = report.intelIgpuSuite;
  const sw = report.swiftShaderAndFallbackSuite;
  const aud = report.audioStaticAndGraphSuite;
  const isWave6 = isWave6Target || report.overallPass;

  const igpuLines = igpu?.available
    ? [
        '',
        '### 1B. Physical Integrated GPU Spot-Check (`1280x720`, `dist/`, `Intel(R) Graphics 0x7D67` via `--use-adapter-luid=0,101316`)',
        '',
        `- **Hardware Integrated GPU Backend**: \`${igpu.backendClass}\` - \`${igpu.webglInfo?.renderer || 'N/A'}\` (vendor: \`${igpu.webglInfo?.vendor || 'N/A'}\`)`,
        `- **WebGL Exceptions / Errors**: \`${igpu.totalDiagnosticErrors}\``,
        '',
        '| Stage | Mission | Biome | p50 Frame | p95 Frame | Mean Lum | p95/p05 DR | `dHash64` |',
        '| :---: | :--- | :--- | :---: | :---: | :---: | :---: | :--- |',
        ...(igpu.stages || []).map(
          (s) =>
            `| \`${s.stage}\` | ${s.name} | \`${s.mapKind}\` | \`${s.frameStats.p50Ms} ms\` | \`${s.frameStats.p95Ms} ms\` | \`${s.image.meanLum}\` | \`${s.image.dynamicRangeP95P05}x\` | \`${s.image.dHash64}\` |`
        ),
      ]
    : [];

  const lines = [
    isWave6
      ? '# Wave 6 Final Layer 3 & Layer 4 Built-Artifact and Live Browser Acceptance Evidence'
      : '# Wave 0 Layer 3 & Layer 4 Built-Artifact and Live Browser Baseline Evidence',
    '',
    '## Provenance & GPU Backend Separation (Section 11)',
    '',
    `- **Game Version / Commit**: \`v${report.version}\` @ \`${report.commitSha}\` (\`${report.branch}\`)`,
    `- **Node Runtime**: \`${report.nodeVersion}\``,
    `- **Built \`dist/\` Footprint**: \`${report.distAudit.totalFiles}\` files, \`${report.distAudit.totalMiB} MiB\` total (\`JS gzip: ${report.distAudit.jsGzipKiB} KiB\`, \`CSS gzip: ${report.distAudit.cssGzipKiB} KiB\`, \`KTX2: ${report.distAudit.ktx2MiB} MiB\`, \`WebP: ${report.distAudit.webpMiB} MiB\`, \`GLB: ${report.distAudit.glbMiB} MiB\`, \`Audio: ${report.distAudit.audioMiB} MiB\`)`,
    `- **Hardware Discrete GPU Backend**: \`${hw.available ? hw.backendClass : 'unavailable'}\` - \`${hw.webglInfo?.renderer || 'N/A'}\` (\`${hw.browserProduct || 'N/A'}\`)`,
    ...(igpu?.available
      ? [
          `- **Hardware Integrated GPU Backend**: \`${igpu.backendClass}\` - \`${igpu.webglInfo?.renderer || 'N/A'}\``,
        ]
      : []),
    `- **Software WebGL Backend (Never Conflated with Hardware GPU)**: \`${sw.backendClass}\` - \`${sw.webglInfo?.renderer || 'N/A'}\` (\`${sw.browserProduct || 'N/A'}\`)`,
    `- **Canvas2D Compatibility Fallback (\`?renderer=2d\`)**: \`${sw.canvas2dFallback.backendClass}\` (\`pass=${sw.canvas2dFallback.pass}\`, \`webglContexts=${sw.canvas2dFallback.webglContextsCreated}\`, \`pctNonBlack=${sw.canvas2dFallback.image.pctNonBlack}%\`, \`timer: ${sw.canvas2dFallback.timerStart} -> ${sw.canvas2dFallback.timerAfter}\`)`,
    `- **Overall Gate Status**: **${report.overallPass ? 'PASS' : isWave6 ? 'FAIL (BLOCKED ON SRC/MAIN.JS:1883 NEGATIVE-DT LAUNCH REGRESSION)' : 'FAIL (EXPECTED ON UNPATCHED BASELINE)'}** (\`${report.totalDefectsReproduced}\` live-browser/artifact/audio defects remaining)`,
    '',
    '---',
    '',
    '## 1. 10-Stage Live Hardware-GPU Captures (`1280x720`, `dist/`, `RTX 5060 Ti`)',
    '',
    `- **Hangar Boot**: \`menuVisibleMs=${hw.hangarBoot?.menuVisibleMs} ms\`, \`deckReadyMs=${hw.hangarBoot?.deckReadyMs} ms\``,
    `- **WebGL Exceptions / Errors Across 10 Stages**: \`${hw.totalDiagnosticErrorsAcross10Stages}\``,
    '',
    '| Stage | Mission | Biome | p50 Frame | p95 Frame | Mean Lum | p95/p05 DR | Clipped White | Crushed Black | `dHash64` |',
    '| :---: | :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :--- |',
    ...(hw.stages || []).map(
      (s) =>
        `| \`${s.stage}\` | ${s.name} | \`${s.mapKind}\` | \`${s.frameStats.p50Ms} ms\` | \`${s.frameStats.p95Ms} ms\` | \`${s.image.meanLum}\` | \`${s.image.dynamicRangeP95P05}x\` | \`${s.image.pctClippedWhite}%\` | \`${s.image.pctCrushedBlack}%\` | \`${s.image.dHash64}\` |`
    ),
    ...igpuLines,
    '',
    '---',
    '',
    '## 2. Section 9 `?highEffects=1` Post-Processing & SwiftShader Verification',
    '',
    `- **Built \`dist/?highEffects=1\` Gate Check**: \`evaluatedOnBuiltDist=${sw.viteDevHighEffectsComparison.evaluatedOnBuiltDist}\`, \`highEffectsGatedToDevOnly=${sw.viteDevHighEffectsComparison.highEffectsGatedToDevOnly}\`, \`dist\` dHash distance=\`${sw.viteDevHighEffectsComparison.distHighEffectsDHashDistance}\` (\`GFX-042\`).`,
    `- **SwiftShader \`?highEffects=1\` Active Post-Stack (\`GFX-036\`)**: dHash Hamming distance=\`${sw.viteDevHighEffectsComparison.devDHashDistance}/64\`, scanline row-oscillation multiplier=\`${sw.viteDevHighEffectsComparison.rowOscillationMultiplier}x\` (gate \`<= 1.35x\`), \`glErrors=${sw.viteDevHighEffectsComparison.glErrors ?? 0}\`, clipped white=\`${sw.viteDevHighEffectsComparison.devStandard.pctClippedWhite}% -> ${sw.viteDevHighEffectsComparison.devHighEffects.pctClippedWhite}%\`.`,
    '',
    '---',
    '',
    '## 3. HUD Occupancy, Safe-Area & Mobile Touch Hit-Targets (`>= 44x44 px`)',
    '',
    `- **Desktop \`1280x720\` HUD Union Occupancy**: \`${hw.desktopHud1280x720?.hudUnionPct}%\` (budget \`<= 16.0%\`, \`${hw.desktopHud1280x720?.visiblePanelCount}\` visible HUD cards)`,
    ...Object.entries(sw.mobileChecks).map(
      ([k, v]) =>
        `- **\`${k}\`**: HUD+Touch union=\`${v.hudUnionPct}%\` (budget \`<= 28.0%\`), missing=\`[${v.missingIds.join(', ')}]\`, undersized(<44px)=\`[${v.undersizedIds.join(', ')}]\`, out-of-viewport=\`[${v.outOfViewportIds.join(', ')}]\`, overlaps=\`[${v.overlappingPairs.join(', ')}]\``
    ),
    '',
    '---',
    '',
    '## 4. Section 10 Live WebAudio PCM & Event Coverage Telemetry',
    '',
    `- **Pre-Gesture Invariant**: \`audioContexts=${sw.liveWebAudioTelemetry.preGesture.audioContextsCount}\`, \`preGestureAudioFetches=${sw.liveWebAudioTelemetry.preGesture.preGestureAudioFetches}\``,
    `- **Active Stage 1 Combat Burst PCM**: \`sampleRate=${sw.liveWebAudioTelemetry.activeCombatBurst.sampleRate} Hz\`, \`rms=${sw.liveWebAudioTelemetry.activeCombatBurst.rmsDbfs} dBFS\`, \`peak=${sw.liveWebAudioTelemetry.activeCombatBurst.peakDbfs} dBFS\`, \`clippedSamples=${sw.liveWebAudioTelemetry.activeCombatBurst.clippedSamples}\`, \`dcOffset=(${sw.liveWebAudioTelemetry.activeCombatBurst.dcOffsetL}, ${sw.liveWebAudioTelemetry.activeCombatBurst.dcOffsetR})\`, \`compressorsCreated=${sw.liveWebAudioTelemetry.audioNodesCreated.compressor}\``,
    `- **Mute / Unmute / Pause RMS**: muted=\`${sw.liveWebAudioTelemetry.mutedWindow.rmsDbfs} dBFS\`, unmuted=\`${sw.liveWebAudioTelemetry.unmutedWindow.rmsDbfs} dBFS\`, paused=\`${sw.liveWebAudioTelemetry.pausedWindow.rmsDbfs} dBFS\``,
    `- **Emitted Gameplay Event Coverage**: \`${aud.eventCoverage.wiredToAudioCount}/${aud.eventCoverage.totalEmittedEvents}\` wired to audio, \`${aud.eventCoverage.visualOnlyCount}\` documented visual-only, \`${aud.eventCoverage.unhandledCount}\` unhandled (\`SND-002\`)`,
    `- **Mock-WebAudio Runtime Graph Probe**: \`rotorBus -> ambienceBus\`=\`${aud.runtimeGraphChecks.rotorReachesAmbienceBus}\` (\`SND-001\`), master brickwall limiter=\`${aud.runtimeGraphChecks.hasBrickwallLimiterBeforeDestination}\` (\`SND-008\`), paused \`endlessDraft\` nodes=\`${aud.runtimeGraphChecks.pausedUiCueGeneratedNodes}\` (\`SND-003\`), near-field \`<2m\` uses 3D \`PannerNode\`=\`${aud.runtimeGraphChecks.nearFieldUses3dPannerUnder2m}\` (\`SND-007\`)`,
    '',
    '---',
    '',
    '## Remaining Live-Browser & Audio Defect Signatures',
    '',
    ...(report.allDefectsReproduced.length > 0
      ? report.allDefectsReproduced.map((d, i) => `${i + 1}. \`${d}\``)
      : ['- `0` defects remaining (`0 / 15` Wave 0 live-browser/artifact/audio baseline defects reproduced on integrated candidate).']),
    '',
  ];
  return lines.join('\n');
}

async function runIntelIgpuSuite(distOrigin, captureDir, defects, selectedStages = [1, 5, 9]) {
  let browser;
  try {
    browser = await launchDisposableBrowser({
      mode: 'intel_igpu',
      port: 9285,
      windowSize: '1280,720',
    });
  } catch (err) {
    return { available: false, error: err.message };
  }

  try {
    const page = await createInstrumentedPage(browser, { width: 1280, height: 720 });
    try {
      const stages = [];
      let webglInfo = null;
      let backendClass = 'unknown';
      let totalDiagErrors = 0;

      for (const stageNum of selectedStages) {
        const s = stageNum - 1;
        await page.navigate(`${distOrigin}/?autostart=1&stage=${s}&hotExtraction=1`);
        await page.waitForCondition(
          "document.getElementById('hud') && !document.getElementById('hud').hidden && document.getElementById('deck-readiness')?.dataset?.ready === 'ready'",
          18000
        );
        if (!webglInfo) {
          webglInfo = await page.evaluate('window.__ncQaProbe.webglInfo');
          backendClass = classifyGpuBackend({
            compatibility: false,
            vendor: webglInfo?.vendor,
            renderer: webglInfo?.renderer,
          });
        }
        await page.evaluate('window.__ncQaProbe.startFrameCapture()');
        await page.keyDown('KeyW', 'w');
        await wait(650);
        await page.keyUp('KeyW', 'w');
        const frameStats = await page.evaluate('window.__ncQaProbe.stopFrameCapture()');
        const fname = `stage-${String(s + 1).padStart(2, '0')}-${MISSIONS[s].mapKind}-dist-intel-igpu.png`;
        const cap = await saveCapture(captureDir, fname, await page.screenshotBuffer());
        const diag = graphicsDiagnostics(page.events);
        const diagSum = Object.values(diag).reduce((a, b) => a + b, 0);
        totalDiagErrors += diagSum;
        stages.push({
          stage: s + 1,
          name: MISSIONS[s].name,
          mapKind: MISSIONS[s].mapKind,
          backendClass,
          frameStats,
          diagnostics: diag,
          image: cap.metrics,
          captureFile: fname,
        });
      }

      if (totalDiagErrors > 0) {
        defects.push(`INTEL-IGPU:webgl_diagnostic_errors(count=${totalDiagErrors})`);
      }

      return {
        available: true,
        backendClass,
        webglInfo,
        totalDiagnosticErrors: totalDiagErrors,
        stages,
      };
    } finally {
      await page.close();
    }
  } finally {
    await browser.close();
  }
}

const opts = parseArgs(process.argv.slice(2));
const startedAt = Date.now();
const defects = [];

let priorReport = null;
if (opts.merge && opts.jsonOut && fs.existsSync(opts.jsonOut)) {
  priorReport = JSON.parse(fs.readFileSync(opts.jsonOut, 'utf8'));
  for (const d of priorReport.allDefectsReproduced || []) {
    if (opts.suite === 'swiftshader' && !/^(?:PERF-011|GFX-025\/GAME-06:desktop|INTEL-IGPU)/.test(d)) continue;
    defects.push(d);
  }
}

const distAudit = auditBuiltDistDirectory();
const distServer = await startDistServer(DIST_DIR, 0);

let hardwareGpuSuite = priorReport?.hardwareGpuSuite || { available: false, stages: [] };
let intelIgpuSuite = priorReport?.intelIgpuSuite || null;
let swiftShaderAndFallbackSuite = priorReport?.swiftShaderAndFallbackSuite || null;
let audioStaticAndGraphSuite = priorReport?.audioStaticAndGraphSuite || null;

try {
  if (opts.suite === 'all' || opts.suite === 'gpu') {
    const includeHangar = !opts.merge || !priorReport?.hardwareGpuSuite?.hangarBoot;
    const freshGpu = await runHardwareGpu10StageAndBootSuite(
      distServer.origin,
      opts.captureDir,
      defects,
      opts.stages,
      includeHangar
    );
    if (opts.merge && priorReport?.hardwareGpuSuite?.available && freshGpu.available) {
      const stageMap = new Map();
      for (const st of priorReport.hardwareGpuSuite.stages || []) stageMap.set(st.stage, st);
      for (const st of freshGpu.stages || []) stageMap.set(st.stage, st);
      const mergedStages = [...stageMap.values()].sort((a, b) => a.stage - b.stage);
      hardwareGpuSuite = {
        ...priorReport.hardwareGpuSuite,
        ...freshGpu,
        hangarBoot: freshGpu.hangarBoot || priorReport.hardwareGpuSuite.hangarBoot,
        desktopHud1280x720:
          priorReport.hardwareGpuSuite.desktopHud1280x720 || freshGpu.desktopHud1280x720,
        totalDiagnosticErrorsAcross10Stages: mergedStages.reduce(
          (sum, st) => sum + Object.values(st.diagnostics || {}).reduce((a, b) => a + b, 0),
          0
        ),
        stages: mergedStages,
      };
    } else {
      hardwareGpuSuite = freshGpu;
    }
  }
  if (opts.suite === 'all' || opts.suite === 'intel_igpu') {
    intelIgpuSuite = await runIntelIgpuSuite(
      distServer.origin,
      opts.captureDir,
      defects,
      opts.suite === 'intel_igpu' && opts.stages.length < 10 ? opts.stages : [1, 5, 9]
    );
  }
  if (opts.suite === 'all' || opts.suite === 'swiftshader') {
    swiftShaderAndFallbackSuite = await runSwiftShaderHighEffectsAndFallbackSuite(
      distServer.origin,
      opts.captureDir,
      defects
    );
  }
  if (hardwareGpuSuite?.stages?.length) {
    const scanlineStages = hardwareGpuSuite.stages.filter(
      (st) => st.image?.stripeRowToColGradRatio > 2.15 && st.image?.meanRowOscillation > 0.0062
    );
    if (scanlineStages.length > 0) {
      const maxRatio = Math.max(...scanlineStages.map((st) => st.image.stripeRowToColGradRatio));
      defects.push(
        `PERF-NEG-DT:hardware_gpu_launch_negative_dt_emp_scanlines(stages=${scanlineStages.map((st) => st.stage).join(',')},maxStripeRatio=${maxRatio})`
      );
    }
  }
  audioStaticAndGraphSuite = await runAudioAcceptanceProbe(REPO_ROOT);
  for (const d of audioStaticAndGraphSuite.defects) defects.push(d);
} finally {
  await distServer.close();
}

if (opts.copyRepresentativeDir) {
  await fsp.mkdir(opts.copyRepresentativeDir, { recursive: true });
  for (const rep of [
    'hangar-desktop-rtx5060ti.png',
    'stage-01-harbor-dist-gpu.png',
    'stage-03-islands-dist-gpu.png',
    'stage-09-glacier-dist-gpu.png',
    'stage-10-volcano-dist-gpu.png',
    'stage-01-dist-swiftshader-highEffects-param.png',
    'stage-01-dist-canvas2d-fallback.png',
    'ui-mobile_landscape_844x390-dist.png',
  ]) {
    const src = path.join(opts.captureDir, rep);
    if (fs.existsSync(src)) {
      await fsp.copyFile(src, path.join(opts.copyRepresentativeDir, 'final-' + rep));
    }
  }
}

const allDefectsReproduced = [...new Set(defects)].sort();
const overallPass = allDefectsReproduced.length === 0;

const report = {
  schemaVersion: 1,
  version: VERSION,
  commitSha: getGitSha(),
  branch: getGitBranch(),
  nodeVersion: process.version,
  executedAt: new Date().toISOString(),
  durationMs: (priorReport?.durationMs || 0) + (Date.now() - startedAt),
  rawCapturesDirectory: opts.captureDir,
  overallPass,
  totalDefectsReproduced: allDefectsReproduced.length,
  allDefectsReproduced,
  distAudit,
  hardwareGpuSuite,
  intelIgpuSuite,
  swiftShaderAndFallbackSuite,
  audioStaticAndGraphSuite,
};

if (opts.jsonOut) {
  await fsp.mkdir(path.dirname(opts.jsonOut), { recursive: true });
  const safeJson = JSON.stringify(report, null, 2).replace(
    /[\u2013\u2014\u2015]/g,
    (ch) => '\\u' + ch.charCodeAt(0).toString(16).padStart(4, '0')
  );
  await fsp.writeFile(opts.jsonOut, safeJson + '\n', 'utf8');
}
if (opts.mdOut && hardwareGpuSuite && swiftShaderAndFallbackSuite && audioStaticAndGraphSuite) {
  await fsp.mkdir(path.dirname(opts.mdOut), { recursive: true });
  const isWave6Target = /wave6/i.test(String(opts.jsonOut || opts.mdOut || ''));
  const safeMd = renderMarkdownReport(report, isWave6Target).replace(/[\u2013\u2014\u2015]/g, '-');
  await fsp.writeFile(opts.mdOut, safeMd, 'utf8');
}

console.log(
  JSON.stringify(
    {
      overallPass,
      shardDurationMs: Date.now() - startedAt,
      stagesRecorded: (hardwareGpuSuite?.stages || []).map((s) => s.stage),
      hardwareBackend: hardwareGpuSuite?.backendClass,
      hardwareRenderer: hardwareGpuSuite?.webglInfo?.renderer,
      swiftShaderBackend: swiftShaderAndFallbackSuite?.backendClass || null,
      canvas2dPass: swiftShaderAndFallbackSuite?.canvas2dFallback?.pass ?? null,
      desktopHudPct: hardwareGpuSuite?.desktopHud1280x720?.hudUnionPct ?? null,
      mobileLandscapeHudPct:
        swiftShaderAndFallbackSuite?.mobileChecks?.mobile_landscape_844x390?.hudUnionPct ?? null,
      totalDefectsReproduced: allDefectsReproduced.length,
      allDefectsReproduced,
    },
    null,
    2
  )
);

if (!overallPass) {
  process.exitCode = 1;
}
