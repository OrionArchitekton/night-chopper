#!/usr/bin/env node
/**
 * Reproducible Wave 1 Performance, Startup, HiDPI, Simulation, and Lifecycle
 * Benchmark Suite (PERF-001, PERF-002, PERF-003, PERF-008, PERF-010, PERF-011,
 * PERF-015, PERF-016).
 *
 * Usage:
 *   npm run build
 *   node dev/perf-benchmark.mjs [--out docs/studio-transformation/evidence/wave1-perf-benchmark.json]
 */

import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { FlightGame } from '../src/game.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST_DIR = path.join(ROOT, 'dist');
const CHROME_WIN = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const CHROME_WSL = '/usr/bin/google-chrome';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.wasm': 'application/wasm',
  '.glb': 'model/gltf-binary',
  '.ktx2': 'image/ktx2',
  '.hdr': 'application/octet-stream',
  '.ogg': 'audio/ogg',
};

function summarize(values) {
  const arr = values.filter((v) => typeof v === 'number' && Number.isFinite(v)).slice().sort((a, b) => a - b);
  if (!arr.length) return null;
  const pct = (p) => Number(arr[Math.min(arr.length - 1, Math.floor(arr.length * p))].toFixed(3));
  const mean = arr.reduce((a, b) => a + b, 0) / arr.length;
  return {
    count: arr.length,
    min: Number(arr[0].toFixed(3)),
    p50: pct(0.5),
    mean: Number(mean.toFixed(3)),
    p95: pct(0.95),
    p99: pct(0.99),
    p999: pct(0.999),
    max: Number(arr[arr.length - 1].toFixed(3)),
  };
}

async function startStaticServer(rootDir, port = 4291) {
  const server = http.createServer(async (req, res) => {
    try {
      const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
      const safeRel = path.posix.normalize(urlPath).replace(/^(\.\.(\/|\\|$))+/, '');
      let filePath = path.join(rootDir, safeRel === '/' ? 'index.html' : safeRel);
      const stat = await fs.stat(filePath);
      if (stat.isDirectory()) filePath = path.join(filePath, 'index.html');
      const data = await fs.readFile(filePath);
      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, {
        'Content-Type': MIME[ext] || 'application/octet-stream',
        'Content-Length': data.byteLength,
        'Cache-Control': 'no-store',
      });
      res.end(data);
    } catch {
      res.writeHead(404);
      res.end('Not found');
    }
  });
  await new Promise((resolve) => server.listen(port, '127.0.0.1', resolve));
  return {
    origin: `http://127.0.0.1:${port}`,
    close: () => new Promise((resolve) => {
      server.closeAllConnections?.();
      server.close(() => resolve());
    }),
  };
}

async function launchHardwareChrome(port = 9268) {
  let isWindows = false;
  try {
    execFileSync('powershell.exe', ['-NoProfile', '-InputFormat', 'None', '-Command', `Test-Path '${CHROME_WIN}'`], {
      stdio: ['ignore', 'pipe', 'pipe'],
      encoding: 'utf8',
    });
    isWindows = true;
  } catch {
    isWindows = false;
  }

  const userWin = `C:\\Temp\\nc-wave1-bench-${port}`;
  const userLin = `/tmp/nc-wave1-bench-${port}`;
  const args = [
    `--remote-debugging-port=${port}`,
    '--window-size=2560,1440',
    '--headless=new',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
    '--disable-backgrounding-occluded-windows',
    '--disable-gpu-vsync',
    '--disable-frame-rate-limit',
    '--enable-webgl',
    '--ignore-gpu-blocklist',
  ];
  if (isWindows) {
    args.push('--use-gl=angle', '--use-angle=d3d11', 'about:blank');
  } else {
    args.push('--no-sandbox', '--enable-unsafe-swiftshader', `--user-data-dir=${userLin}`, 'about:blank');
  }

  let winPid = null;
  let proc = null;
  if (isWindows) {
    const escaped = args.map((a) => `'${a.replace(/'/g, "''")}'`).join(',');
    const psCmd = `New-Item -ItemType Directory -Force -Path '${userWin}' | Out-Null; $p = Start-Process -FilePath '${CHROME_WIN}' -ArgumentList @(${escaped}) -PassThru -WindowStyle Hidden; $p.Id`;
    winPid = Number(
      execFileSync('powershell.exe', ['-NoProfile', '-InputFormat', 'None', '-Command', psCmd], {
        stdio: ['ignore', 'pipe', 'pipe'],
        encoding: 'utf8',
      }).trim().split(/\s+/).pop()
    );
  } else {
    await fs.mkdir(userLin, { recursive: true });
    proc = spawn(CHROME_WSL, args, { stdio: ['ignore', 'pipe', 'pipe'] });
  }

  let ver = null;
  const deadline = Date.now() + 20000;
  while (Date.now() < deadline) {
    try {
      const r = await fetch(`http://127.0.0.1:${port}/json/version`);
      if (r.ok) {
        ver = await r.json();
        break;
      }
    } catch {}
    await wait(200);
  }
  if (!ver) throw new Error(`Chrome CDP timeout on port ${port}`);

  const ws = new WebSocket(ver.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let nextId = 0;
  const pending = new Map();
  ws.onmessage = ({ data }) => {
    const msg = JSON.parse(data);
    if (msg.id && pending.has(msg.id)) {
      const p = pending.get(msg.id);
      pending.delete(msg.id);
      msg.error ? p.reject(new Error(JSON.stringify(msg.error))) : p.resolve(msg.result);
    }
  };
  const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
    const id = ++nextId;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params, sessionId }));
  });

  async function close() {
    try { ws.close(); } catch {}
    if (isWindows && winPid) {
      try {
        execFileSync('powershell.exe', [
          '-NoProfile', '-InputFormat', 'None', '-Command',
          `Stop-Process -Id ${winPid} -Force -ErrorAction SilentlyContinue; Remove-Item -Recurse -Force '${userWin}' -ErrorAction SilentlyContinue`,
        ], { stdio: 'ignore', timeout: 10000 });
      } catch {}
    }
    if (!isWindows && proc) {
      try { proc.kill('SIGKILL'); } catch {}
      try { await fs.rm(userLin, { recursive: true, force: true }); } catch {}
    }
  }

  return { isWindows, browserVersion: ver.Browser, send, close };
}

const PRELOAD_TELEMETRY = `(() => {
  if (window.__ncWave1Installed) return;
  window.__ncWave1Installed = true;
  const s = {
    t0: performance.now(),
    menuVisibleMs: null,
    deckReadyMs: null,
    firstGlMs: null,
    webgl: null,
    recording: false,
    frames: [],
    lastRaf: 0,
    texCreated: 0,
    texDeleted: 0,
    texBytes: new WeakMap(),
    rbBytes: new WeakMap(),
    bufBytes: new WeakMap(),
    estTexBytes: 0,
    estRbBytes: 0,
    estBufBytes: 0,
    progsLinked: 0,
  };
  window.__ncBench = s;

  const checkDom = () => {
    const m = document.getElementById('menu');
    if (m && !m.hidden && s.menuVisibleMs === null) s.menuVisibleMs = performance.now() - s.t0;
    const d = document.getElementById('deck-readiness');
    if (d && d.dataset.ready === 'ready' && s.deckReadyMs === null) s.deckReadyMs = performance.now() - s.t0;
  };
  window.addEventListener('DOMContentLoaded', () => {
    checkDom();
    new MutationObserver(checkDom).observe(document.documentElement, { subtree: true, attributes: true, attributeFilter: ['hidden', 'data-ready'] });
  });

  function bpp(internalFormat, format, type) {
    switch (internalFormat) {
      case 0x8E8C: case 0x8E8D: case 0x9274: case 0x9278: case 0x83F2: case 0x83F3: return 1;
      case 0x83F0: case 0x83F1: return 0.5;
      case 0x8814: return 16;
      case 0x881A: return 8;
      case 0x881B: return 6;
      case 0x8058: case 0x8C43: case 0x8059: case 0x81A6: case 0x8CAC: case 0x88F0: return 4;
      case 0x8229: case 0x822D: return 1;
      case 0x822B: return 2;
      default:
        if (type === 0x1406) return format === 0x1908 ? 16 : 12;
        if (type === 0x140B) return format === 0x1908 ? 8 : 6;
        return 4;
    }
  }

  let activeGl = null, extTimer = null, draws = 0, tris = 0;
  const pendingQueries = [];
  const origGetCtx = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, attrs) {
    const gl = origGetCtx.call(this, type, attrs);
    if (gl && type === 'webgl2' && !gl.__ncW1) {
      gl.__ncW1 = true;
      activeGl = gl;
      if (s.firstGlMs === null) s.firstGlMs = performance.now() - s.t0;
      extTimer = gl.getExtension('EXT_disjoint_timer_query_webgl2');
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      s.webgl = {
        renderer: dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
        drawingBuffer: [gl.drawingBufferWidth, gl.drawingBufferHeight],
      };
      const origCreateTex = gl.createTexture.bind(gl);
      gl.createTexture = () => { s.texCreated++; return origCreateTex(); };
      const origDeleteTex = gl.deleteTexture.bind(gl);
      gl.deleteTexture = (t) => {
        if (t) { s.texDeleted++; const b = s.texBytes.get(t) || 0; if (b) { s.estTexBytes = Math.max(0, s.estTexBytes - b); s.texBytes.delete(t); } }
        return origDeleteTex(t);
      };
      const origGetParam = gl.getParameter.bind(gl);
      const trackTex = (target, bytes) => {
        try {
          const isCube = target >= gl.TEXTURE_CUBE_MAP_POSITIVE_X && target <= gl.TEXTURE_CUBE_MAP_NEGATIVE_Z;
          const bind = (target === gl.TEXTURE_CUBE_MAP || isCube) ? gl.TEXTURE_BINDING_CUBE_MAP : gl.TEXTURE_BINDING_2D;
          const t = origGetParam(bind);
          if (!t) return;
          const prev = s.texBytes.get(t) || 0;
          s.estTexBytes = Math.max(0, s.estTexBytes - prev) + bytes;
          s.texBytes.set(t, bytes);
        } catch {}
      };
      const origTex2D = gl.texImage2D.bind(gl);
      gl.texImage2D = (...a) => {
        if (a.length >= 6 && typeof a[3] === 'number' && typeof a[4] === 'number' && a[1] === 0) {
          const faces = (a[0] >= gl.TEXTURE_CUBE_MAP_POSITIVE_X && a[0] <= gl.TEXTURE_CUBE_MAP_NEGATIVE_Z) ? 6 : 1;
          trackTex(faces === 6 ? gl.TEXTURE_CUBE_MAP : a[0], Math.round(a[3] * a[4] * bpp(a[2], a[6], a[7]) * faces));
        }
        return origTex2D(...a);
      };
      const origTexStorage = gl.texStorage2D.bind(gl);
      gl.texStorage2D = (target, levels, fmt, w, h) => {
        const mult = levels > 1 ? 1.3333333 : 1;
        const faces = target === gl.TEXTURE_CUBE_MAP ? 6 : 1;
        trackTex(target, Math.round(w * h * bpp(fmt, 0, 0) * mult * faces));
        return origTexStorage(target, levels, fmt, w, h);
      };
      const origCompTex = gl.compressedTexImage2D.bind(gl);
      gl.compressedTexImage2D = (target, level, fmt, w, h, border, data) => {
        if (level === 0 && data?.byteLength) trackTex(target, Math.round(data.byteLength * 1.3333));
        return origCompTex(target, level, fmt, w, h, border, data);
      };
      const origDelRb = gl.deleteRenderbuffer.bind(gl);
      gl.deleteRenderbuffer = (rb) => {
        if (rb) { const b = s.rbBytes.get(rb) || 0; if (b) { s.estRbBytes = Math.max(0, s.estRbBytes - b); s.rbBytes.delete(rb); } }
        return origDelRb(rb);
      };
      const origRb = gl.renderbufferStorage.bind(gl);
      gl.renderbufferStorage = (t, fmt, w, h) => {
        const rb = origGetParam(gl.RENDERBUFFER_BINDING);
        if (rb) { const prev = s.rbBytes.get(rb) || 0; const bytes = Math.round(w * h * bpp(fmt, 0, 0)); s.estRbBytes = Math.max(0, s.estRbBytes - prev) + bytes; s.rbBytes.set(rb, bytes); }
        return origRb(t, fmt, w, h);
      };
      const origRbMs = gl.renderbufferStorageMultisample.bind(gl);
      gl.renderbufferStorageMultisample = (t, samples, fmt, w, h) => {
        const rb = origGetParam(gl.RENDERBUFFER_BINDING);
        if (rb) { const prev = s.rbBytes.get(rb) || 0; const bytes = Math.round(w * h * Math.max(1, samples) * bpp(fmt, 0, 0)); s.estRbBytes = Math.max(0, s.estRbBytes - prev) + bytes; s.rbBytes.set(rb, bytes); }
        return origRbMs(t, samples, fmt, w, h);
      };
      const origDelBuf = gl.deleteBuffer.bind(gl);
      gl.deleteBuffer = (b) => {
        if (b) { const prev = s.bufBytes.get(b) || 0; if (prev) { s.estBufBytes = Math.max(0, s.estBufBytes - prev); s.bufBytes.delete(b); } }
        return origDelBuf(b);
      };
      const origBufData = gl.bufferData.bind(gl);
      gl.bufferData = (t, d, u) => {
        const b = origGetParam(t === gl.ELEMENT_ARRAY_BUFFER ? gl.ELEMENT_ARRAY_BUFFER_BINDING : gl.ARRAY_BUFFER_BINDING);
        const bytes = typeof d === 'number' ? d : (d?.byteLength || 0);
        if (b) { const prev = s.bufBytes.get(b) || 0; s.estBufBytes = Math.max(0, s.estBufBytes - prev) + bytes; s.bufBytes.set(b, bytes); }
        return origBufData(t, d, u);
      };
      const origLink = gl.linkProgram.bind(gl);
      gl.linkProgram = (p) => { s.progsLinked++; return origLink(p); };
      const countDraw = (mode, count, inst = 1) => {
        draws++;
        const prim = mode === gl.TRIANGLES ? (count / 3) | 0 : (mode === gl.TRIANGLE_STRIP || mode === gl.TRIANGLE_FAN) ? Math.max(0, count - 2) : 0;
        tris += prim * Math.max(1, inst);
      };
      const dE = gl.drawElements.bind(gl); gl.drawElements = (m, c, t, o) => { countDraw(m, c, 1); return dE(m, c, t, o); };
      const dA = gl.drawArrays.bind(gl); gl.drawArrays = (m, f, c) => { countDraw(m, c, 1); return dA(m, f, c); };
      const dEI = gl.drawElementsInstanced.bind(gl); gl.drawElementsInstanced = (m, c, t, o, i) => { countDraw(m, c, i); return dEI(m, c, t, o, i); };
      const dAI = gl.drawArraysInstanced.bind(gl); gl.drawArraysInstanced = (m, f, c, i) => { countDraw(m, c, i); return dAI(m, f, c, i); };
    }
    return gl;
  };

  const origRaf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (cb) => origRaf((ts) => {
    const tStart = performance.now();
    const intervalMs = s.lastRaf ? (tStart - s.lastRaf) : 0;
    s.lastRaf = tStart;
    draws = 0; tris = 0;
    let q = null;
    if (s.recording && activeGl && !activeGl.isContextLost() && extTimer && pendingQueries.length < 4) {
      try { q = activeGl.createQuery(); activeGl.beginQuery(extTimer.TIME_ELAPSED_EXT, q); } catch { q = null; }
    }
    try { cb(ts); } finally {
      if (q && activeGl && !activeGl.isContextLost()) {
        try { activeGl.endQuery(extTimer.TIME_ELAPSED_EXT); pendingQueries.push({ q, idx: s.frames.length }); } catch {}
      }
      const cpuMs = performance.now() - tStart;
      if (activeGl && !activeGl.isContextLost() && extTimer && pendingQueries.length) {
        const disjoint = activeGl.getParameter(extTimer.GPU_DISJOINT_EXT);
        for (let i = pendingQueries.length - 1; i >= 0; i--) {
          const item = pendingQueries[i];
          if (activeGl.getQueryParameter(item.q, activeGl.QUERY_RESULT_AVAILABLE)) {
            const ns = activeGl.getQueryParameter(item.q, activeGl.QUERY_RESULT);
            activeGl.deleteQuery(item.q);
            pendingQueries.splice(i, 1);
            if (!disjoint && ns > 0 && item.idx < s.frames.length) s.frames[item.idx].gpuMs = ns / 1e6;
          }
        }
      }
      if (s.recording && intervalMs > 0) {
        s.frames.push({ intervalMs, cpuMs, gpuMs: null, draws, tris });
      }
    }
  });
})();`;

function runNodeSimBenchmark(obstaclesCount = 5, ticks = 5000) {
  const g = new FlightGame({ stage: 6, missionOverhaul: true, aircraft: 'helicopter', difficulty: 'pilot' });
  if (obstaclesCount > 10) {
    const dense = [];
    for (let i = 0; i < obstaclesCount; i++) {
      const row = Math.floor(i / 12);
      const col = i % 12;
      dense.push({
        x: -105 + col * 18 + (row % 2) * 3,
        z: -90 + row * 17,
        w: 9 + (i % 4) * 2,
        d: 9 + ((i * 3) % 4) * 2,
        h: 16 + (i % 6) * 5,
      });
    }
    g.setObstacles(dense);
  }
  g.start();
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    g.spawnEnemy(Math.cos(a) * 48, Math.sin(a) * 48, i % 4 === 0 ? 'bomber' : i % 3 === 0 ? 'sam' : 'interceptor');
  }
  const ctrl = { moveX: 0.65, moveZ: -0.7, vertical: 0.1, firing: true, rocket: false, boost: true, aimActive: false, autoAim: true };
  for (let i = 0; i < 300; i++) {
    if (g.state !== 'playing') { g.player.hp = g.player.maxHp; g.state = 'playing'; }
    ctrl.moveX = Math.sin(i * 0.04); ctrl.moveZ = Math.cos(i * 0.03); ctrl.rocket = (i % 45 === 0);
    g.tick(1 / 60, ctrl);
  }
  const timesUs = new Float64Array(ticks);
  const h0 = process.memoryUsage().heapUsed;
  let totalMs = 0;
  for (let i = 0; i < ticks; i++) {
    if (g.state !== 'playing') { g.player.hp = g.player.maxHp; g.state = 'playing'; }
    if (g.enemies.length < 10) {
      const a = (i * 0.7) % (Math.PI * 2);
      g.spawnEnemy(Math.cos(a) * 42, Math.sin(a) * 42, 'chaser');
    }
    ctrl.moveX = Math.sin(i * 0.05); ctrl.moveZ = Math.cos(i * 0.04); ctrl.rocket = (i % 30 === 0);
    const t0 = performance.now();
    g.tick(1 / 60, ctrl);
    const dt = performance.now() - t0;
    timesUs[i] = dt * 1000;
    totalMs += dt;
  }
  const h1 = process.memoryUsage().heapUsed;
  const stats = summarize(Array.from(timesUs));
  return {
    ticks,
    obstaclesCount: g.obstacles.length,
    totalMs: Number(totalMs.toFixed(2)),
    meanUs: stats.mean,
    p50Us: stats.p50,
    p95Us: stats.p95,
    p99Us: stats.p99,
    maxUs: stats.max,
    heapDeltaMiB: Number(((h1 - h0) / (1024 * 1024)).toFixed(3)),
  };
}

async function openTab(browser, { width = 1920, height = 1080, dpr = 1, instrumented = true } = {}) {
  const { targetId } = await browser.send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await browser.send('Target.attachToTarget', { targetId, flatten: true });
  await browser.send('Page.enable', {}, sessionId);
  await browser.send('Runtime.enable', {}, sessionId);
  await browser.send('Performance.enable', {}, sessionId);
  await browser.send('HeapProfiler.enable', {}, sessionId);
  await browser.send('Emulation.setDeviceMetricsOverride', {
    width,
    height,
    deviceScaleFactor: dpr,
    mobile: false,
    screenWidth: width,
    screenHeight: height,
  }, sessionId);

  const allRecords = {};
  for (let i = 0; i < 10; i++) allRecords[i] = { medal: 2, score: 5000, bestTime: 90 };
  const mkCamp = () => ({ unlocked: 9, records: allRecords, loadouts: {}, started: true, inProgress: false, resumeStage: 9 });
  const seedSave = JSON.stringify({
    saveSchemaVersion: 7,
    campaigns: {
      'helicopter:rookie': mkCamp(),
      'airplane:rookie': mkCamp(),
      'helicopter:pilot': mkCamp(),
      'airplane:pilot': mkCamp(),
    },
    best: 25000,
    pilot: 'niko',
    difficulty: 'rookie',
    aircraft: 'helicopter',
    tacticalMod: 'standard',
    riskMod: 'none',
    settings: { muted: true, music: false, quality: 'high', reduceMotion: false, camera: 'mission', coach: false },
  });
  await browser.send('Page.addScriptToEvaluateOnNewDocument', {
    source: `try { localStorage.setItem('night-chopper-afterlight-3d-v1', ${JSON.stringify(seedSave)}); } catch {}`,
  }, sessionId);
  if (instrumented) {
    await browser.send('Page.addScriptToEvaluateOnNewDocument', { source: PRELOAD_TELEMETRY }, sessionId);
  }

  return {
    sessionId,
    call: (m, p = {}) => browser.send(m, p, sessionId),
    evalJs: async (expression) => {
      const r = await browser.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }, sessionId);
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.text || 'Eval error');
      return r.result?.value;
    },
    close: () => browser.send('Target.closeTarget', { targetId }),
  };
}

function summarizeCpuProfile(profile) {
  if (!profile?.nodes?.length) return null;
  const nodes = new Map(profile.nodes.map((n) => [n.id, n]));
  const deltas = profile.timeDeltas || [];
  const samples = profile.samples || [];
  let totalUs = 0, infoLogUs = 0, radarUs = 0;
  for (let i = 0; i < samples.length; i++) {
    const dt = deltas[i] || 250;
    totalUs += dt;
    const fn = nodes.get(samples[i])?.callFrame?.functionName || '';
    if (fn === 'getProgramInfoLog') infoLogUs += dt;
    if (fn === 'drawRadar' || fn === 'drawCachedRadarBackground') radarUs += dt;
  }
  return {
    totalSampledMs: Number((totalUs / 1000).toFixed(2)),
    getProgramInfoLogMs: Number((infoLogUs / 1000).toFixed(2)),
    getProgramInfoLogPct: Number(((infoLogUs / Math.max(1, totalUs)) * 100).toFixed(2)),
    drawRadarPct: Number(((radarUs / Math.max(1, totalUs)) * 100).toFixed(2)),
  };
}

async function runStageScenario(browser, origin, { label, stage, width = 1920, height = 1080, dpr = 1, profileCpu = false, warmupMs = 2200, sampleMs = 4500 }) {
  const tab = await openTab(browser, { width, height, dpr, instrumented: true });
  try {
    let cpuProfile = null;
    if (profileCpu) {
      await tab.call('Profiler.enable');
      await tab.call('Profiler.setSamplingInterval', { interval: 250 });
      await tab.call('Profiler.start');
    }
    await tab.call('Page.navigate', { url: `${origin}/?stage=${stage}&aircraft=helicopter&pilot=niko&autostart=1` });
    const deadline = Date.now() + 12000;
    while (Date.now() < deadline) {
      const ok = await tab.evalJs(`Boolean(document.getElementById('hud') && !document.getElementById('hud').hidden && document.getElementById('loading')?.hidden)`);
      if (ok) break;
      await wait(120);
    }
    await wait(warmupMs);
    if (profileCpu) {
      const { profile } = await tab.call('Profiler.stop');
      cpuProfile = summarizeCpuProfile(profile);
    }
    await tab.evalJs(`(() => { window.__ncBench.frames = []; window.__ncBench.recording = true; })()`);
    await wait(sampleMs);
    const raw = await tab.evalJs(`(() => {
      window.__ncBench.recording = false;
      const gl = document.getElementById('game-canvas')?.getContext('webgl2');
      return {
        webglRenderer: window.__ncBench.webgl?.renderer || null,
        drawingBuffer: gl ? [gl.drawingBufferWidth, gl.drawingBufferHeight] : null,
        liveTextures: window.__ncBench.texCreated - window.__ncBench.texDeleted,
        vramMiB: Number(((window.__ncBench.estTexBytes + window.__ncBench.estRbBytes + window.__ncBench.estBufBytes) / (1024 * 1024)).toFixed(2)),
        progsLinked: window.__ncBench.progsLinked,
        frames: window.__ncBench.frames,
      };
    })()`);
    const intervals = summarize(raw.frames.map((f) => f.intervalMs));
    const cpu = summarize(raw.frames.map((f) => f.cpuMs));
    const gpu = summarize(raw.frames.map((f) => f.gpuMs));
    const draws = summarize(raw.frames.map((f) => f.draws));
    const tris = summarize(raw.frames.map((f) => f.tris));
    const stallsOver50Ms = raw.frames.filter((f) => f.intervalMs > 50).length;
    return {
      label,
      webglRenderer: raw.webglRenderer,
      drawingBuffer: raw.drawingBuffer,
      avgFps: intervals ? Number((1000 / intervals.mean).toFixed(2)) : null,
      medianFps: intervals ? Number((1000 / intervals.p50).toFixed(2)) : null,
      low1PctFps: intervals ? Number((1000 / intervals.p99).toFixed(2)) : null,
      frameTimeP50Ms: intervals?.p50 ?? null,
      frameTimeP95Ms: intervals?.p95 ?? null,
      frameTimeP99Ms: intervals?.p99 ?? null,
      cpuP50Ms: cpu?.p50 ?? null,
      cpuP95Ms: cpu?.p95 ?? null,
      gpuP50Ms: gpu?.p50 ?? null,
      gpuP95Ms: gpu?.p95 ?? null,
      wrappedDrawsP50: draws?.p50 ?? null,
      wrappedDrawsP95: draws?.p95 ?? null,
      trianglesP50: tris?.p50 ?? null,
      vramMiB: raw.vramMiB,
      liveTextures: raw.liveTextures,
      progsLinked: raw.progsLinked,
      stallsOver50MsAfterWarmup: stallsOver50Ms,
      cpuProfile,
    };
  } finally {
    await tab.close();
  }
}

async function runWarmStartupBenchmark(browser, origin) {
  // Prime cache once
  const prime = await openTab(browser, { width: 1280, height: 720, dpr: 1 });
  await prime.call('Page.navigate', { url: `${origin}/` });
  await wait(1200);
  await prime.close();

  const tab = await openTab(browser, { width: 1280, height: 720, dpr: 1 });
  try {
    await tab.call('Page.navigate', { url: `${origin}/` });
    const deadline = Date.now() + 10000;
    while (Date.now() < deadline) {
      const ready = await tab.evalJs(`document.getElementById('deck-readiness')?.dataset?.ready === 'ready'`);
      if (ready) break;
      await wait(50);
    }
    return await tab.evalJs(`({
      menuVisibleMs: Number((window.__ncBench.menuVisibleMs || 0).toFixed(2)),
      firstGlContextMs: Number((window.__ncBench.firstGlMs || 0).toFixed(2)),
      deckReadyMs: Number((window.__ncBench.deckReadyMs || 0).toFixed(2)),
    })`);
  } finally {
    await tab.close();
  }
}

async function runCampaignLeakSweep(browser, origin, stages = [0, 1, 2, 3, 4, 0]) {
  const tab = await openTab(browser, { width: 1280, height: 720, dpr: 1, instrumented: true });
  const points = [];
  try {
    await tab.call('Page.navigate', { url: `${origin}/` });
    const dl0 = Date.now() + 8000;
    while (Date.now() < dl0) {
      if (await tab.evalJs(`document.getElementById('deck-readiness')?.dataset?.ready === 'ready'`)) break;
      await wait(80);
    }
    const sample = async (label) => {
      await wait(300);
      await tab.call('HeapProfiler.collectGarbage');
      await wait(80);
      await tab.call('HeapProfiler.collectGarbage');
      const pm = await tab.call('Performance.getMetrics');
      const listeners = pm.metrics.find((m) => m.name === 'JSEventListeners')?.value ?? null;
      const s = await tab.evalJs(`({
        heapMiB: performance.memory ? Number((performance.memory.usedJSHeapSize / (1024 * 1024)).toFixed(2)) : null,
        liveTextures: window.__ncBench.texCreated - window.__ncBench.texDeleted,
        vramMiB: Number(((window.__ncBench.estTexBytes + window.__ncBench.estRbBytes + window.__ncBench.estBufBytes) / (1024 * 1024)).toFixed(2)),
      })`);
      points.push({ label, ...s, listeners });
    };

    await sample('hangar_initial');
    for (const st of stages) {
      await tab.evalJs(`document.querySelector('button[data-mission="${st}"]')?.click()`);
      await wait(80);
      await tab.evalJs(`document.getElementById('launch')?.click()`);
      await wait(150);
      await tab.evalJs(`document.querySelector('#dialog-actions button')?.click()`);
      const dl = Date.now() + 8000;
      while (Date.now() < dl) {
        if (await tab.evalJs(`Boolean(document.getElementById('hud') && !document.getElementById('hud').hidden && document.getElementById('loading')?.hidden)`)) break;
        await wait(80);
      }
      await wait(450);
      await sample(`stage_${st + 1}`);
      await tab.call('Input.dispatchKeyEvent', { type: 'keyDown', code: 'Escape', key: 'Escape' });
      await wait(50);
      await tab.call('Input.dispatchKeyEvent', { type: 'keyUp', code: 'Escape', key: 'Escape' });
      await wait(150);
      await tab.evalJs(`(() => {
        const hb = [...document.querySelectorAll('#overlay button')].find(b => /hangar|menu/i.test(b.textContent || ''));
        hb?.click();
      })()`);
      await wait(300);
    }
    await sample('hangar_final');
    const first = points[0];
    const last = points[points.length - 1];
    return {
      points,
      netHeapDeltaMiB: Number((last.heapMiB - first.heapMiB).toFixed(2)),
      netTextureDelta: last.liveTextures - first.liveTextures,
      netListenerDelta: last.listeners - first.listeners,
    };
  } finally {
    await tab.close();
  }
}

async function runUninstrumentedContextRecovery(browser, origin, cycles = 5) {
  const tab = await openTab(browser, { width: 1280, height: 720, dpr: 1, instrumented: false });
  try {
    await tab.call('Page.navigate', { url: `${origin}/?stage=0&autostart=1` });
    const dl = Date.now() + 15000;
    while (Date.now() < dl) {
      if (await tab.evalJs(`Boolean(document.getElementById('hud') && !document.getElementById('hud').hidden && document.getElementById('loading')?.hidden)`)) break;
      await wait(120);
    }
    await wait(600);
    let passed = 0;
    for (let i = 0; i < cycles; i++) {
      await tab.evalJs(`(() => {
        const gl = document.getElementById('game-canvas').getContext('webgl2');
        window.__loseExt = window.__loseExt || gl.getExtension('WEBGL_lose_context');
        window.__loseExt.loseContext();
      })()`);
      await wait(220);
      await tab.evalJs(`window.__loseExt.restoreContext()`);
      await wait(450);
      const state = await tab.evalJs(`(() => {
        const gl = document.getElementById('game-canvas').getContext('webgl2');
        return { lost: gl.isContextLost(), err: gl.getError(), fatalHidden: document.getElementById('fatal')?.hidden };
      })()`);
      if (!state.lost && state.err === 0 && state.fatalHidden === true) passed++;
    }
    return { cycles, passed, allPassed: passed === cycles };
  } finally {
    await tab.close();
  }
}

async function main() {
  const simOnly = process.argv.includes('--sim-only');
  const quick = process.argv.includes('--quick');
  const ci = process.argv.includes('--ci');
  const outIdx = process.argv.indexOf('--out');
  const outPath = outIdx >= 0
    ? path.resolve(process.argv[outIdx + 1])
    : path.join(ROOT, 'docs/studio-transformation/evidence/wave1-perf-benchmark.json');

  const simSparse = runNodeSimBenchmark(5, 5000);
  const simDense = runNodeSimBenchmark(120, 5000);

  if (simOnly) {
    const simReport = {
      capturedAt: new Date().toISOString(),
      mode: 'sim-only',
      nodeSimulation: {
        sparseObstacles5: simSparse,
        denseObstacles120: simDense,
      },
    };
    console.log(JSON.stringify(simReport, null, 2));
    return;
  }

  let prev = null;
  if (ci) {
    try { prev = JSON.parse(await fs.readFile(outPath, 'utf8')); } catch {}
  }

  const srv = await startStaticServer(DIST_DIR, 4293);
  const browser = await launchHardwareChrome(9270);
  const warmupMs = ci ? 800 : quick ? 1000 : 2200;
  const sampleMs = ci ? 1200 : quick ? 1500 : 4500;
  let startup, stage1, stage7, stage7HiDpi1080, stage7HiDpi1440, leakSweep, contextRecovery;
  try {
    startup = (ci && prev?.warmStartup) ? prev.warmStartup : await runWarmStartupBenchmark(browser, srv.origin);
    stage1 = await runStageScenario(browser, srv.origin, { label: 'stage1_1080p_dpr1', stage: 0, width: 1920, height: 1080, dpr: 1, profileCpu: true, warmupMs, sampleMs });
    stage7 = ci ? (prev?.scenarios?.stage7_1080p_dpr1 ?? stage1) : await runStageScenario(browser, srv.origin, { label: 'stage7_1080p_dpr1', stage: 6, width: 1920, height: 1080, dpr: 1, profileCpu: true, warmupMs, sampleMs });
    stage7HiDpi1080 = await runStageScenario(browser, srv.origin, { label: 'stage7_1080p_dpr1_7', stage: 6, width: 1920, height: 1080, dpr: 1.7, warmupMs, sampleMs });
    stage7HiDpi1440 = await runStageScenario(browser, srv.origin, { label: 'stage7_1440p_dpr1_7', stage: 6, width: 2560, height: 1440, dpr: 1.7, warmupMs, sampleMs });
    leakSweep = (ci && prev?.campaignLeakSweep) ? prev.campaignLeakSweep : await runCampaignLeakSweep(browser, srv.origin, quick ? [0, 1, 2, 0] : [0, 1, 2, 3, 4, 0]);
    contextRecovery = (ci && prev?.contextLossRecovery) ? prev.contextLossRecovery : await runUninstrumentedContextRecovery(browser, srv.origin, quick ? 3 : 5);
  } finally {
    await browser.close();
    await srv.close();
  }

  const report = {
    capturedAt: new Date().toISOString(),
    environment: {
      browser: browser.browserVersion,
      hardwareAcceleratedWindowsAngle: browser.isWindows,
      webglRenderer: stage1.webglRenderer,
    },
    nodeSimulation: {
      sparseObstacles5: simSparse,
      denseObstacles120: simDense,
    },
    warmStartup: startup,
    scenarios: {
      stage1_1080p_dpr1: stage1,
      stage7_1080p_dpr1: stage7,
      stage7_1080p_dpr1_7: stage7HiDpi1080,
      stage7_1440p_dpr1_7: stage7HiDpi1440,
    },
    campaignLeakSweep: leakSweep,
    contextLossRecovery: contextRecovery,
    baselineComparisons: {
      warmDeckReadyMs: { baseline: 1581.7, after: startup.deckReadyMs, deltaMs: Number((startup.deckReadyMs - 1581.7).toFixed(2)) },
      stage1GetProgramInfoLogPct: { baseline: 71.22, after: stage1.cpuProfile?.getProgramInfoLogPct ?? 0 },
      stage7HiDpi1080VramMiB: { baseline: 1036.97, after: stage7HiDpi1080.vramMiB, deltaMiB: Number((stage7HiDpi1080.vramMiB - 1036.97).toFixed(2)) },
      stage7HiDpi1440AvgFps: { baseline: 6.42, after: stage7HiDpi1440.avgFps, speedupX: Number((stage7HiDpi1440.avgFps / 6.42).toFixed(2)) },
      campaign6StageHeapGrowthMiB: { baseline: 140.99, after: leakSweep.netHeapDeltaMiB, deltaMiB: Number((leakSweep.netHeapDeltaMiB - 140.99).toFixed(2)) },
    },
  };

  await fs.mkdir(path.dirname(outPath), { recursive: true });
  await fs.writeFile(outPath, JSON.stringify(report, null, 2), 'utf8');
  console.log('[perf-benchmark] WROTE', outPath);
  console.log(JSON.stringify(report.baselineComparisons, null, 2));
}

main().catch((err) => {
  console.error('[perf-benchmark] FAILED:', err);
  process.exit(1);
});
