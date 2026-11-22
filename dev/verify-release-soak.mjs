import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { chromium } from '/home/orion/.claude/gstack-reference/node_modules/playwright/index.mjs';

const REPO_ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const VITE_BIN = path.join(REPO_ROOT, 'node_modules/.bin/vite');
const PORT = Number(process.env.SOAK_PORT || 4184);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitForHttp(url, timeoutMs = 25000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {}
    await wait(200);
  }
  throw new Error(`Timed out waiting for ${url}`);
}

const STAGES = Array.from({ length: 10 }, (_, stage) => ({
  stage,
  aircraft: stage % 2 === 0 ? 'helicopter' : 'airplane',
  pilot: stage % 2 === 0 ? 'niko' : 'kyrie',
  quality: 'high',
}));

const devProc = spawn(VITE_BIN, ['--host', '127.0.0.1', '--port', String(PORT), '--strictPort'], {
  cwd: REPO_ROOT,
  stdio: ['ignore', 'pipe', 'pipe'],
});

const consoleErrors = [];
const httpErrors = [];
const loadedAssets = new Set();
let browser;

try {
  await waitForHttp(`http://127.0.0.1:${PORT}/dev/gpu-review.html`);
  browser = await chromium.launch({
    executablePath: '/usr/bin/google-chrome',
    headless: true,
    args: [
      '--no-sandbox', '--enable-webgl', '--ignore-gpu-blocklist',
      '--use-gl=angle', '--use-angle=vulkan', '--enable-features=Vulkan', '--enable-unsafe-swiftshader',
    ],
  });
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  page.on('console', (msg) => { if (msg.type() === 'error') consoleErrors.push(msg.text()); });
  page.on('pageerror', (err) => consoleErrors.push(String(err)));
  page.on('requestfailed', (req) => httpErrors.push(`${req.url()}: ${req.failure()?.errorText || 'failed'}`));
  page.on('response', (res) => {
    const url = res.url();
    if (res.status() >= 400) {
      httpErrors.push(`${url}: HTTP ${res.status()}`);
    } else if (/\.(glb|webp|hdr)(\?|$)/i.test(url)) {
      loadedAssets.add(new URL(url).pathname);
    }
  });

  await page.goto(`http://127.0.0.1:${PORT}/dev/gpu-review.html`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => Boolean(window.gpuReview?.configure), null, { timeout: 30000 });

  const rows = [];
  for (const cfg of STAGES) {
    const snap = await page.evaluate(async (c) => {
      await window.gpuReview.configure(c);
      await new Promise((r) => setTimeout(r, 900));
      const frameTimes = [];
      let prev = performance.now();
      for (let i = 0; i < 12; i++) {
        await new Promise((r) => requestAnimationFrame(r));
        const now = performance.now();
        frameTimes.push(now - prev);
        prev = now;
      }
      const avgFrameMs = frameTimes.reduce((a, b) => a + b, 0) / frameTimes.length;
      const s = window.gpuReview.snapshot();
      return { ...s, avgFrameMs: Number(avgFrameMs.toFixed(1)) };
    }, cfg);

    rows.push({
      stage: cfg.stage + 1,
      aircraft: cfg.aircraft,
      compat: snap.compatibility,
      asset: snap.asset,
      failures: snap.failures?.length ?? 0,
      calls: snap.calls,
      tris: snap.triangles,
      geometries: snap.geometries ?? null,
      textures: snap.textures ?? null,
      avgFrameMs: snap.avgFrameMs,
    });
    console.log(
      `Stage ${String(cfg.stage + 1).padStart(2, '0')} (${cfg.aircraft.padEnd(10)}): ` +
      `compat=${snap.compatibility} asset=${snap.asset} fail=${snap.failures?.length ?? 0} ` +
      `calls=${snap.calls} tris=${snap.triangles} frame=${snap.avgFrameMs}ms`
    );
  }

  // Verify returning to Stage 1 doesn't bloat GPU resource counts
  const returnSnap = await page.evaluate(async () => {
    await window.gpuReview.configure({ stage: 0, aircraft: 'helicopter', pilot: 'niko', quality: 'high' });
    await new Promise((r) => setTimeout(r, 700));
    return window.gpuReview.snapshot();
  });

  const report = {
    stagesVerified: rows.length,
    loadedAssetCount: loadedAssets.size,
    loadedAssets: [...loadedAssets].sort(),
    consoleErrors,
    httpErrors,
    rows,
    stage1ReturnCalls: returnSnap.calls,
    stage1ReturnTris: returnSnap.triangles,
  };
  if (process.env.SOAK_OUT) {
    await fs.writeFile(process.env.SOAK_OUT, JSON.stringify(report, null, 2));
  }
  console.log(`LOADED_ASSETS=${loadedAssets.size} CONSOLE_ERRORS=${consoleErrors.length} HTTP_ERRORS=${httpErrors.length}`);
  console.log(`STAGE1_RETURN calls=${returnSnap.calls} tris=${returnSnap.triangles} (initial calls=${rows[0].calls} tris=${rows[0].tris})`);

  const badStage = rows.find((r) => r.compat !== false || r.asset !== 'ready' || r.failures > 0);
  if (badStage || consoleErrors.length || httpErrors.length) {
    console.error('SOAK_FAILED', { badStage, consoleErrors, httpErrors });
    process.exitCode = 1;
  }
} catch (err) {
  console.error('SOAK_ERR:', err?.message || err);
  console.error('CONSOLE_ERRORS:', consoleErrors);
  console.error('HTTP_ERRORS:', httpErrors);
  process.exitCode = 1;
} finally {
  if (browser) await browser.close();
  devProc.kill('SIGTERM');
}
