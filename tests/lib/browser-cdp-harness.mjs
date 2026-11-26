// Disposable Chromium CDP + Loopback Dist/Vite Server Harness for Layer 3 & Layer 4 QA.
// Strictly separates Hardware Discrete/Integrated GPU from SwiftShader Software WebGL and Canvas2D.
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';

export const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.wasm': 'application/wasm',
  '.glb': 'model/gltf-binary',
  '.ktx2': 'image/ktx2',
  '.hdr': 'application/octet-stream',
  '.ogg': 'audio/ogg',
  '.opus': 'audio/ogg',
};

export function classifyGpuBackend({ compatibility, vendor = '', renderer = '' } = {}) {
  if (compatibility) return 'canvas2d_fallback';
  const combined = `${vendor} ${renderer}`.toLowerCase();
  if (!renderer) return 'webgl_unavailable';
  if (/swiftshader/i.test(combined)) return 'software_webgl_swiftshader';
  if (/llvmpipe|softpipe|software|mesa offscreen|basic render driver/i.test(combined)) {
    return 'software_webgl_other';
  }
  if (/nvidia|geforce|rtx|quadro|radeon rx|radeon pro/i.test(combined)) {
    return 'hardware_discrete_gpu';
  }
  if (/intel|iris|uhd|arc|apple m\d|radeon.*graphics/i.test(combined)) {
    return 'hardware_integrated_gpu';
  }
  return 'hardware_unknown_gpu';
}

export async function startDistServer(distDir, preferredPort = 0) {
  const server = http.createServer(async (req, res) => {
    try {
      const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
      const safeRel = path.posix.normalize(urlPath).replace(/^(\.\.(\/|\\|$))+/, '');
      let filePath = path.join(distDir, safeRel === '/' ? 'index.html' : safeRel);
      let stat = await fsp.stat(filePath).catch(() => null);
      if (stat && stat.isDirectory()) {
        filePath = path.join(filePath, 'index.html');
        stat = await fsp.stat(filePath).catch(() => null);
      }
      if (!stat) {
        res.writeHead(404);
        res.end('Not found');
        return;
      }
      const ext = path.extname(filePath).toLowerCase();
      const data = await fsp.readFile(filePath);
      res.writeHead(200, {
        'Content-Type': MIME[ext] || 'application/octet-stream',
        'Content-Length': data.byteLength,
        'Cache-Control': 'public, max-age=3600',
      });
      res.end(data);
    } catch (err) {
      res.writeHead(500);
      res.end(String(err));
    }
  });
  await new Promise((resolve) => server.listen(preferredPort, '127.0.0.1', resolve));
  const actualPort = server.address().port;
  return {
    port: actualPort,
    origin: `http://127.0.0.1:${actualPort}`,
    close: () => new Promise((resolve) => server.close(() => resolve())),
  };
}

export async function startViteDevServer(repoRoot) {
  return new Promise((resolve, reject) => {
    const viteBin = path.join(repoRoot, 'node_modules', '.bin', 'vite');
    const proc = spawn(viteBin, ['--host', '127.0.0.1', '--port', '0', '--strictPort'], {
      cwd: repoRoot,
      detached: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let buf = '';
    let settled = false;
    const timer = setTimeout(() => {
      try {
        process.kill(-proc.pid, 'SIGKILL');
      } catch {}
      if (!settled) {
        settled = true;
        reject(new Error('Timed out starting Vite dev server'));
      }
    }, 20000);

    const onChunk = (chunk) => {
      buf += chunk.toString('utf8');
      const clean = buf.replace(/\x1b\[[0-9;]*m/g, '');
      const m = clean.match(/http:\/\/127\.0\.0\.1:(\d+)/);
      if (m && !settled) {
        settled = true;
        clearTimeout(timer);
        resolve({
          origin: `http://127.0.0.1:${m[1]}`,
          close: async () => {
            try {
              process.kill(-proc.pid, 'SIGKILL');
            } catch {}
          },
        });
      }
    };
    proc.stdout.on('data', onChunk);
    proc.stderr.on('data', onChunk);
    proc.on('exit', (code) => {
      clearTimeout(timer);
      if (!settled) {
        settled = true;
        reject(new Error(`Vite exited early (${code}): ${buf}`));
      }
    });
  });
}

function findLinuxChromiumExecutable() {
  const candidates = [
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/home/orion/.cache/ms-playwright/chromium-1208/chrome-linux64/chrome',
    '/home/orion/.cache/ms-playwright/chromium-1134/chrome-linux/chrome',
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  throw new Error('No local Chromium/Chrome executable found');
}

function hasWindowsChromeOnWsl() {
  return fs.existsSync('/mnt/c/Program Files/Google/Chrome/Application/chrome.exe');
}

export async function launchDisposableBrowser({
  mode = 'swiftshader', // 'hardware_gpu' | 'intel_igpu' | 'swiftshader'
  port = 9242,
  windowSize = '1280,720',
} = {}) {
  const useWinHardware = (mode === 'hardware_gpu' || mode === 'intel_igpu') && hasWindowsChromeOnWsl();
  const winExe = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
  const linExe = !useWinHardware ? findLinuxChromiumExecutable() : null;
  const userDataWin = `C:\\Temp\\nc-qa-cdp-${port}`;
  const userDataLin = `/tmp/nc-qa-cdp-${port}`;

  const args = [
    `--remote-debugging-port=${port}`,
    `--window-size=${windowSize}`,
    '--headless=new',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
    '--disable-backgrounding-occluded-windows',
    '--enable-webgl',
    '--ignore-gpu-blocklist',
    '--autoplay-policy=no-user-gesture-required',
  ];

  if (useWinHardware && mode === 'intel_igpu') {
    args.push(
      '--use-gl=angle',
      '--use-angle=d3d11',
      '--use-adapter-luid=0,101316',
      `--user-data-dir=${userDataWin}`
    );
  } else if (useWinHardware) {
    args.push('--use-gl=angle', '--use-angle=d3d11', `--user-data-dir=${userDataWin}`);
  } else if (mode === 'hardware_gpu') {
    args.push('--no-sandbox', '--use-gl=egl', `--user-data-dir=${userDataLin}`);
  } else {
    args.push('--no-sandbox', '--enable-unsafe-swiftshader', `--user-data-dir=${userDataLin}`);
  }
  args.push('about:blank');

  let proc = null;
  let winPid = null;

  if (useWinHardware) {
    const escaped = args.map((a) => `'${a.replace(/'/g, "''")}'`).join(',');
    const psCmd = `New-Item -ItemType Directory -Force -Path '${userDataWin}' | Out-Null; $p = Start-Process -FilePath '${winExe}' -ArgumentList @(${escaped}) -PassThru -WindowStyle Hidden; $p.Id`;
    const out = execFileSync('powershell.exe', ['-NoProfile', '-InputFormat', 'None', '-Command', psCmd], {
      stdio: ['ignore', 'pipe', 'pipe'],
      encoding: 'utf8',
    }).trim();
    winPid = Number(out.split(/\s+/).pop());
  } else {
    await fsp.mkdir(userDataLin, { recursive: true });
    proc = spawn(linExe, args, { stdio: ['ignore', 'pipe', 'pipe'] });
  }

  let versionInfo = null;
  const deadline = Date.now() + 20000;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/json/version`);
      if (res.ok) {
        versionInfo = await res.json();
        break;
      }
    } catch {}
    await wait(200);
  }

  let ws = null;
  async function close() {
    try {
      ws?.close();
    } catch {}
    if (useWinHardware && winPid) {
      try {
        execFileSync(
          'powershell.exe',
          [
            '-NoProfile',
            '-InputFormat',
            'None',
            '-Command',
            `Stop-Process -Id ${winPid} -Force -ErrorAction SilentlyContinue; Remove-Item -Recurse -Force '${userDataWin}' -ErrorAction SilentlyContinue`,
          ],
          { stdio: 'ignore', timeout: 10000 }
        );
      } catch {}
      winPid = null;
    }
    if (!useWinHardware && proc) {
      try {
        proc.kill('SIGKILL');
      } catch {}
      try {
        await fsp.rm(userDataLin, { recursive: true, force: true });
      } catch {}
      proc = null;
    }
  }

  if (!versionInfo) {
    await close();
    throw new Error(`Timed out waiting for Chrome CDP on port ${port} (mode=${mode})`);
  }

  ws = new WebSocket(versionInfo.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.onopen = resolve;
    ws.onerror = reject;
  });

  let nextId = 0;
  const pending = new Map();
  const sessionListeners = new Map();

  ws.onmessage = ({ data }) => {
    const msg = JSON.parse(data);
    if (msg.id) {
      const entry = pending.get(msg.id);
      if (!entry) return;
      pending.delete(msg.id);
      clearTimeout(entry.timer);
      if (msg.error) entry.reject(new Error(JSON.stringify(msg.error)));
      else entry.resolve(msg.result);
    } else if (msg.sessionId && sessionListeners.has(msg.sessionId)) {
      for (const fn of sessionListeners.get(msg.sessionId)) fn(msg);
    }
  };

  function send(method, params = {}, sessionId = undefined, timeoutMs = 65000) {
    return new Promise((resolve, reject) => {
      if (ws.readyState !== WebSocket.OPEN) {
        reject(new Error('CDP WebSocket closed'));
        return;
      }
      const id = ++nextId;
      const timer = setTimeout(() => {
        pending.delete(id);
        reject(new Error(`CDP timeout on ${method}`));
      }, timeoutMs);
      pending.set(id, { resolve, reject, timer });
      ws.send(JSON.stringify({ id, method, params, sessionId }));
    });
  }

  function onSessionEvent(sessionId, fn) {
    if (!sessionListeners.has(sessionId)) sessionListeners.set(sessionId, new Set());
    sessionListeners.get(sessionId).add(fn);
    return () => sessionListeners.get(sessionId)?.delete(fn);
  }

  let systemInfo = null;
  try {
    systemInfo = await send('SystemInfo.getInfo');
  } catch {}

  return {
    mode,
    launchedViaWindowsHost: useWinHardware,
    browserVersion: versionInfo,
    systemInfo,
    send,
    onSessionEvent,
    close,
  };
}

export const QA_PAGE_PRELOAD_JS = `(() => {
  if (window.__ncQaProbe) return;
  const probe = {
    navStartMs: performance.now(),
    menuVisibleMs: null,
    deckReadyMs: null,
    webglContextsCreated: 0,
    canvas2dContextsCreated: 0,
    webglInfo: null,
    frameDeltasMs: [],
    longTasksMs: [],
    lastRafMs: 0,
    recordingFrames: false,
    preGestureAudioFetches: 0,
    audioContexts: [],
    audioNodes: { oscillator: 0, bufferSource: 0, panner: 0, stereoPanner: 0, compressor: 0 },
    pcmRecording: false,
    pcmL: [],
    pcmR: [],
    startFrameCapture() {
      this.frameDeltasMs = [];
      this.lastRafMs = 0;
      this.recordingFrames = true;
    },
    stopFrameCapture() {
      this.recordingFrames = false;
      const sorted = [...this.frameDeltasMs].sort((a, b) => a - b);
      const pick = (q) => sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * q))] : null;
      const mean = sorted.length ? sorted.reduce((s, x) => s + x, 0) / sorted.length : null;
      return {
        sampleCount: sorted.length,
        meanMs: mean != null ? Number(mean.toFixed(2)) : null,
        p50Ms: pick(0.5) != null ? Number(pick(0.5).toFixed(2)) : null,
        p95Ms: pick(0.95) != null ? Number(pick(0.95).toFixed(2)) : null,
        p99Ms: pick(0.99) != null ? Number(pick(0.99).toFixed(2)) : null,
        approxFps: mean && mean > 0 ? Number((1000 / mean).toFixed(1)) : null,
        longTaskCount: this.longTasksMs.length,
        maxLongTaskMs: this.longTasksMs.length ? Number(Math.max(...this.longTasksMs).toFixed(2)) : 0,
      };
    },
    startPcmCapture() {
      this.pcmL = [];
      this.pcmR = [];
      this.pcmRecording = true;
    },
    stopPcmCapture() {
      this.pcmRecording = false;
      const total = this.pcmL.reduce((a, b) => a + b.length, 0);
      if (total === 0) {
        return {
          sampleCount: 0,
          sampleRate: this.audioContexts[0]?.sampleRate || null,
          rms: 0,
          rmsDbfs: -120,
          peak: 0,
          peakDbfs: -120,
          clippedSamples: 0,
          dcOffsetL: 0,
          dcOffsetR: 0,
          lrCorrelation: 0,
        };
      }
      let sumSq = 0;
      let peak = 0;
      let clipped = 0;
      let sumL = 0;
      let sumR = 0;
      let dotLR = 0;
      let sumSqL = 0;
      let sumSqR = 0;
      for (let c = 0; c < this.pcmL.length; c++) {
        const lArr = this.pcmL[c];
        const rArr = this.pcmR[c];
        for (let i = 0; i < lArr.length; i++) {
          const l = lArr[i];
          const r = rArr[i];
          const al = Math.abs(l);
          const ar = Math.abs(r);
          if (al > peak) peak = al;
          if (ar > peak) peak = ar;
          if (al >= 0.999) clipped++;
          if (ar >= 0.999) clipped++;
          sumL += l;
          sumR += r;
          sumSqL += l * l;
          sumSqR += r * r;
          dotLR += l * r;
          sumSq += 0.5 * (l * l + r * r);
        }
      }
      this.pcmL = [];
      this.pcmR = [];
      const rms = Math.sqrt(sumSq / total);
      const toDb = (v) => (v > 1e-6 ? Number((20 * Math.log10(v)).toFixed(2)) : -120);
      const denom = Math.sqrt(sumSqL * sumSqR);
      return {
        sampleCount: total,
        sampleRate: this.audioContexts[0]?.sampleRate || 48000,
        rms: Number(rms.toFixed(6)),
        rmsDbfs: toDb(rms),
        peak: Number(peak.toFixed(6)),
        peakDbfs: toDb(peak),
        clippedSamples: clipped,
        dcOffsetL: Number((sumL / total).toFixed(6)),
        dcOffsetR: Number((sumR / total).toFixed(6)),
        lrCorrelation: denom > 1e-9 ? Number((dotLR / denom).toFixed(4)) : 0,
      };
    },
  };
  window.__ncQaProbe = probe;

  try {
    const po = new PerformanceObserver((list) => {
      for (const e of list.getEntries()) {
        if (probe.longTasksMs.length < 300) probe.longTasksMs.push(e.duration);
      }
    });
    po.observe({ entryTypes: ['longtask'] });
  } catch {}

  const origGetContext = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function(type, attrs) {
    if (this.id === 'game-canvas' && (type === 'webgl2' || type === 'webgl')) {
      attrs = { ...(attrs || {}), preserveDrawingBuffer: true };
    }
    const ctx = origGetContext.call(this, type, attrs);
    if (ctx && (type === 'webgl2' || type === 'webgl')) {
      if (this.id === 'game-canvas' || !probe.webglInfo) {
        probe.webglContextsCreated++;
        try {
          const dbg = ctx.getExtension('WEBGL_debug_renderer_info');
          const exts = ctx.getSupportedExtensions() || [];
          probe.webglInfo = {
            vendor: dbg ? ctx.getParameter(dbg.UNMASKED_VENDOR_WEBGL) : ctx.getParameter(ctx.VENDOR),
            renderer: dbg ? ctx.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : ctx.getParameter(ctx.RENDERER),
            version: ctx.getParameter(ctx.VERSION),
            shadingLanguageVersion: ctx.getParameter(ctx.SHADING_LANGUAGE_VERSION),
            maxSamples: ctx.getParameter(ctx.MAX_SAMPLES),
            maxTextureSize: ctx.getParameter(ctx.MAX_TEXTURE_SIZE),
            extensions: {
              bptc: exts.includes('EXT_texture_compression_bptc'),
              rgtc: exts.includes('EXT_texture_compression_rgtc'),
              s3tc: exts.includes('WEBGL_compressed_texture_s3tc'),
              s3tcSrgb: exts.includes('WEBGL_compressed_texture_s3tc_srgb'),
              etc2: exts.includes('WEBGL_compressed_texture_etc'),
              astc: exts.includes('WEBGL_compressed_texture_astc'),
              parallelShaderCompile: exts.includes('KHR_parallel_shader_compile'),
              timerQuery: exts.includes('EXT_disjoint_timer_query_webgl2'),
              colorBufferFloat: exts.includes('EXT_color_buffer_float'),
            },
          };
        } catch {}
      }
    } else if (ctx && type === '2d' && this.id === 'game-canvas') {
      probe.canvas2dContextsCreated++;
    }
    return ctx;
  };

  const origFetch = window.fetch;
  window.fetch = function(input, init) {
    const url = typeof input === 'string' ? input : (input && input.url) || '';
    if (url.includes('/audio/') && probe.audioContexts.length === 0) {
      probe.preGestureAudioFetches++;
    }
    return origFetch.call(this, input, init);
  };

  const OrigAC = window.AudioContext || window.webkitAudioContext;
  if (OrigAC) {
    const wrapNode = (fn, key) => {
      const orig = OrigAC.prototype[fn];
      if (!orig) return;
      OrigAC.prototype[fn] = function(...args) {
        probe.audioNodes[key]++;
        return orig.apply(this, args);
      };
    };
    wrapNode('createOscillator', 'oscillator');
    wrapNode('createBufferSource', 'bufferSource');
    wrapNode('createPanner', 'panner');
    wrapNode('createStereoPanner', 'stereoPanner');
    wrapNode('createDynamicsCompressor', 'compressor');

    window.AudioContext = new Proxy(OrigAC, {
      construct(Target, args) {
        const ctx = new Target(...args);
        probe.audioContexts.push(ctx);
        return ctx;
      },
    });

    const origConnect = AudioNode.prototype.connect;
    AudioNode.prototype.connect = function(dest, ...rest) {
      const result = origConnect.call(this, dest, ...rest);
      try {
        if (dest && this.context && dest === this.context.destination && !this.__qaTapped) {
          this.__qaTapped = true;
          const sp = this.context.createScriptProcessor(2048, 2, 2);
          const muteGain = this.context.createGain();
          muteGain.gain.value = 0;
          sp.onaudioprocess = (ev) => {
            if (probe.pcmRecording) {
              probe.pcmL.push(new Float32Array(ev.inputBuffer.getChannelData(0)));
              probe.pcmR.push(new Float32Array(ev.inputBuffer.getChannelData(1)));
            }
          };
          origConnect.call(this, sp);
          origConnect.call(sp, muteGain);
          origConnect.call(muteGain, this.context.destination);
        }
      } catch {}
      return result;
    };
  }

  const tickProbe = (ts) => {
    const m = document.getElementById('menu');
    if (m && !m.hidden && probe.menuVisibleMs === null) {
      probe.menuVisibleMs = Number((performance.now() - probe.navStartMs).toFixed(2));
    }
    const dr = document.getElementById('deck-readiness');
    if (dr && dr.dataset.ready === 'ready' && probe.deckReadyMs === null) {
      probe.deckReadyMs = Number((performance.now() - probe.navStartMs).toFixed(2));
    }
    if (probe.recordingFrames) {
      if (probe.lastRafMs > 0) {
        probe.frameDeltasMs.push(ts - probe.lastRafMs);
      }
      probe.lastRafMs = ts;
    }
    requestAnimationFrame(tickProbe);
  };
  requestAnimationFrame(tickProbe);
})();`;

export async function createInstrumentedPage(
  browser,
  { width = 1280, height = 720, deviceScaleFactor = 1, mobile = false, touch = false } = {}
) {
  const { browserContextId } = await browser.send('Target.createBrowserContext');
  const { targetId } = await browser.send('Target.createTarget', {
    url: 'about:blank',
    browserContextId,
  });
  const { sessionId } = await browser.send('Target.attachToTarget', { targetId, flatten: true });
  const events = [];
  const networkResponses = [];

  const unsub = browser.onSessionEvent(sessionId, (msg) => {
    if (
      [
        'Runtime.exceptionThrown',
        'Runtime.consoleAPICalled',
        'Log.entryAdded',
        'Inspector.targetCrashed',
      ].includes(msg.method)
    ) {
      events.push(msg);
    } else if (msg.method === 'Network.responseReceived') {
      networkResponses.push({
        url: msg.params.response.url,
        status: msg.params.response.status,
      });
    }
  });

  const call = (method, params = {}) => browser.send(method, params, sessionId);

  await call('Inspector.enable');
  await call('Page.enable');
  await call('Runtime.enable');
  await call('Log.enable');
  await call('Network.enable');
  await call('Page.bringToFront');
  await call('Emulation.setDeviceMetricsOverride', {
    width,
    height,
    deviceScaleFactor,
    mobile,
  });
  if (touch) {
    await call('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  }
  await call('Page.addScriptToEvaluateOnNewDocument', { source: QA_PAGE_PRELOAD_JS });

  async function evaluate(expression) {
    const r = await call('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (r.exceptionDetails) {
      throw new Error(`Page eval failed: ${JSON.stringify(r.exceptionDetails)}`);
    }
    return r.result?.value;
  }

  async function navigate(url) {
    events.length = 0;
    networkResponses.length = 0;
    await call('Page.navigate', { url });
  }

  async function screenshotBuffer() {
    if (!browser.launchedViaWindowsHost) {
      await call('Page.bringToFront').catch(() => {});
      try {
        const r = await browser.send(
          'Page.captureScreenshot',
          { format: 'png', optimizeForSpeed: true },
          sessionId,
          45000
        );
        if (r?.data) return Buffer.from(r.data, 'base64');
      } catch {}
    }
    // On Windows host headless Chrome over RDP/WSL2, Page.captureScreenshot blocks the
    // DevTools session queue waiting on occluded DWM CopyOutputRequest. Read the live
    // hardware D3D11 WebGL2 drawingBuffer + HUD banner directly in <50ms.
    const dataUrl = await evaluate(`(() => {
      const src = document.getElementById('game-canvas');
      const vw = window.innerWidth || src?.width || 1280;
      const vh = window.innerHeight || src?.height || 720;
      const out = document.createElement('canvas');
      out.width = vw;
      out.height = vh;
      const ctx = out.getContext('2d');
      ctx.fillStyle = '#09131f';
      ctx.fillRect(0, 0, vw, vh);
      if (src && src.width > 0 && src.height > 0) {
        ctx.drawImage(src, 0, 0, vw, vh);
      }
      const hud = document.getElementById('hud');
      if (hud && !hud.hidden) {
        const minimap = document.getElementById('minimap');
        if (minimap && minimap.width > 0) {
          const mr = minimap.getBoundingClientRect();
          if (mr.width > 0 && mr.height > 0) ctx.drawImage(minimap, mr.left, mr.top, mr.width, mr.height);
        }
        ctx.fillStyle = 'rgba(7, 16, 28, 0.78)';
        ctx.strokeStyle = 'rgba(122, 203, 255, 0.45)';
        ctx.lineWidth = 1;
        ctx.fillRect(14, 12, 430, 30);
        ctx.strokeRect(14, 12, 430, 30);
        ctx.fillStyle = '#e8f6ff';
        ctx.font = '600 12px system-ui, sans-serif';
        const distTxt = document.getElementById('district-label')?.textContent?.trim() || 'NIGHT CHOPPER';
        const timerTxt = document.getElementById('flight-timer')?.textContent?.trim() || '00:00';
        const cabinTxt = document.getElementById('cabin-value')?.textContent?.trim() || '0/4';
        ctx.fillText(distTxt + '  |  T ' + timerTxt + '  |  CABIN ' + cabinTxt, 24, 31);
      }
      return out.toDataURL('image/png');
    })()`);
    return Buffer.from(String(dataUrl).split(',')[1], 'base64');
  }

  async function clickSelector(selector) {
    const pt = await evaluate(`(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      if (!el) throw new Error('Missing selector: ' + ${JSON.stringify(selector)});
      el.scrollIntoView({ block: 'center' });
      const r = el.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    })()`);
    await call('Input.dispatchMouseEvent', {
      type: 'mousePressed',
      button: 'left',
      clickCount: 1,
      ...pt,
    });
    await call('Input.dispatchMouseEvent', {
      type: 'mouseReleased',
      button: 'left',
      clickCount: 1,
      ...pt,
    });
  }

  async function keyDown(code, key) {
    const vk =
      key.length === 1
        ? key.toUpperCase().charCodeAt(0)
        : code === 'Escape'
          ? 27
          : code === 'Enter'
            ? 13
            : code === 'Space'
              ? 32
              : 0;
    await call('Input.dispatchKeyEvent', {
      type: 'keyDown',
      code,
      key,
      windowsVirtualKeyCode: vk,
    });
  }

  async function keyUp(code, key) {
    const vk =
      key.length === 1
        ? key.toUpperCase().charCodeAt(0)
        : code === 'Escape'
          ? 27
          : code === 'Enter'
            ? 13
            : code === 'Space'
              ? 32
              : 0;
    await call('Input.dispatchKeyEvent', {
      type: 'keyUp',
      code,
      key,
      windowsVirtualKeyCode: vk,
    });
  }

  async function tapKey(code, key, holdMs = 80) {
    await keyDown(code, key);
    await wait(holdMs);
    await keyUp(code, key);
  }

  async function waitForCondition(expr, timeoutMs = 15000) {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      const ok = await evaluate(`Boolean(${expr})`).catch(() => false);
      if (ok) return true;
      await wait(120);
    }
    throw new Error(`Timed out waiting for condition: ${expr}`);
  }

  async function close() {
    unsub();
    try {
      await browser.send('Target.disposeBrowserContext', { browserContextId });
    } catch {}
  }

  return {
    call,
    evaluate,
    navigate,
    screenshotBuffer,
    clickSelector,
    keyDown,
    keyUp,
    tapKey,
    waitForCondition,
    events,
    networkResponses,
    close,
  };
}
