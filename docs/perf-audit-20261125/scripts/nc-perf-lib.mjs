import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';

export const WORKTREE = '/home/orion/.worktrees/codex/nc-perf-audit-20261125';
export const DIST_DIR = path.join(WORKTREE, 'dist');
export const DATA_DIR = path.join(WORKTREE, 'docs/perf-audit-20261125/data');
export const CHROME_WIN = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
export const CHROME_WSL = '/usr/bin/google-chrome';
export const INTEL_IGPU_LUID = '0,101316';
export const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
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
  '.md': 'text/markdown; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
};

export async function startStaticServer(rootDir = DIST_DIR, port = 4195) {
  const server = http.createServer(async (req, res) => {
    try {
      const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
      const safeRel = path.posix.normalize(urlPath).replace(/^(\.\.(\/|\\|$))+/, '');
      let filePath = path.join(rootDir, safeRel === '/' ? 'index.html' : safeRel);
      let stat;
      try {
        stat = await fs.stat(filePath);
        if (stat.isDirectory()) {
          filePath = path.join(filePath, 'index.html');
          stat = await fs.stat(filePath);
        }
      } catch {
        res.writeHead(404);
        res.end('Not found');
        return;
      }
      const ext = path.extname(filePath).toLowerCase();
      const data = await fs.readFile(filePath);
      res.writeHead(200, {
        'Content-Type': MIME[ext] || 'application/octet-stream',
        'Content-Length': data.byteLength,
        'Cache-Control': 'no-store',
      });
      res.end(data);
    } catch (err) {
      res.writeHead(500);
      res.end(String(err));
    }
  });
  await new Promise((resolve) => server.listen(port, '127.0.0.1', resolve));
  return {
    port,
    origin: `http://127.0.0.1:${port}`,
    close: () => new Promise((resolve) => server.close(() => resolve())),
  };
}

export async function launchOwnedChrome({
  backend = 'rtx5060ti', // 'rtx5060ti' | 'intel_igpu' | 'wsl_swiftshader' | 'wsl_llvmpipe'
  port = 9235,
  windowSize = '1920,1080',
  extraArgs = [],
} = {}) {
  const isWindows = backend === 'rtx5060ti' || backend === 'intel_igpu';
  const exe = isWindows ? CHROME_WIN : CHROME_WSL;
  const userDataWin = `C:\\Temp\\nc-bench-${port}`;
  const userDataLin = `/tmp/nc-bench-${port}`;
  const args = [
    `--remote-debugging-port=${port}`,
    `--window-size=${windowSize}`,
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
  if (backend === 'rtx5060ti') {
    args.push('--use-gl=angle', '--use-angle=d3d11');
  } else if (backend === 'intel_igpu') {
    args.push('--use-gl=angle', '--use-angle=d3d11', `--use-adapter-luid=${INTEL_IGPU_LUID}`);
  } else if (backend === 'wsl_llvmpipe') {
    args.push('--no-sandbox', '--use-gl=angle', '--use-angle=vulkan', '--enable-features=Vulkan', `--user-data-dir=${userDataLin}`);
  } else {
    args.push('--no-sandbox', '--enable-unsafe-swiftshader', `--user-data-dir=${userDataLin}`);
  }
  args.push(...extraArgs, 'about:blank');

  let proc = null;
  let winPid = null;
  if (isWindows) {
    const escapedArgs = args.map((a) => `'${a.replace(/'/g, "''")}'`).join(',');
    const psCmd = `New-Item -ItemType Directory -Force -Path '${userDataWin}' | Out-Null; $p = Start-Process -FilePath '${exe}' -ArgumentList @(${escapedArgs}) -PassThru -WindowStyle Hidden; $p.Id`;
    winPid = Number(execFileSync('powershell.exe', ['-NoProfile', '-InputFormat', 'None', '-Command', psCmd], {
      stdio: ['ignore', 'pipe', 'pipe'],
      encoding: 'utf8',
    }).trim().split(/\s+/).pop());
  } else {
    await fs.mkdir(userDataLin, { recursive: true });
    proc = spawn(exe, args, { stdio: ['ignore', 'pipe', 'pipe'] });
  }

  let ver = null;
  const deadline = Date.now() + 20000;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/json/version`);
      if (res.ok) {
        ver = await res.json();
        break;
      }
    } catch {}
    await wait(200);
  }
  if (!ver) {
    await closeChrome();
    throw new Error(`Timed out waiting for Chrome CDP on port ${port} (${backend})`);
  }

  const ws = new WebSocket(ver.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.onopen = resolve;
    ws.onerror = reject;
  });
  let nextId = 0;
  const pending = new Map();
  const listeners = new Map();
  ws.onmessage = ({ data }) => {
    const msg = JSON.parse(data);
    if (msg.id && pending.has(msg.id)) {
      const p = pending.get(msg.id);
      pending.delete(msg.id);
      msg.error ? p.reject(new Error(JSON.stringify(msg.error))) : p.resolve(msg.result);
    } else if (msg.method && listeners.has(msg.method)) {
      for (const fn of listeners.get(msg.method)) fn(msg);
    }
  };
  const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
    const id = ++nextId;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params, sessionId }));
  });
  const on = (method, fn) => {
    if (!listeners.has(method)) listeners.set(method, new Set());
    listeners.get(method).add(fn);
    return () => listeners.get(method)?.delete(fn);
  };

  async function closeChrome() {
    try { ws?.close(); } catch {}
    if (isWindows && winPid) {
      try {
        execFileSync('powershell.exe', [
          '-NoProfile', '-InputFormat', 'None', '-Command',
          `Stop-Process -Id ${winPid} -Force -ErrorAction SilentlyContinue; Remove-Item -Recurse -Force '${userDataWin}' -ErrorAction SilentlyContinue`,
        ], { stdio: 'ignore', timeout: 10000 });
      } catch {}
      winPid = null;
    }
    if (!isWindows && proc) {
      try { proc.kill('SIGKILL'); } catch {}
      try { await fs.rm(userDataLin, { recursive: true, force: true }); } catch {}
      proc = null;
    }
  }

  return { backend, port, browserVersion: ver, send, on, close: closeChrome };
}

export const INSTRUMENTATION_PRELOAD_SCRIPT = `(() => {
  if (window.__ncPerfInstalled) return;
  window.__ncPerfInstalled = true;

  const MAX_SAMPLES = 4500;
  const state = {
    pageStartMs: performance.now(),
    menuVisibleMs: null,
    deckReadyMs: null,
    firstGlContextMs: null,
    webglMeta: null,
    recording: false,
    frames: [],
    lastRafTs: 0,
    shaderCompiles: [],
    totalCompileMs: 0,
    totalProgramsLinked: 0,
    programsEverCreated: 0,
    texturesCreated: 0,
    texturesDeleted: 0,
    buffersCreated: 0,
    buffersDeleted: 0,
    framebuffersCreated: 0,
    framebuffersDeleted: 0,
    renderbuffersCreated: 0,
    renderbuffersDeleted: 0,
    textureBytesMap: new WeakMap(),
    renderbufferBytesMap: new WeakMap(),
    bufferBytesMap: new WeakMap(),
    estTextureBytes: 0,
    estRenderbufferBytes: 0,
    estBufferBytes: 0,
    longTasks: [],
    inputEvents: [],
    pendingKeyDownTs: null,
    lastFrameEndTs: null,
    capturePassBreakdown: false,
    lastPassBreakdown: null,
  };
  window.__ncPerf = state;

  try {
    const po = new PerformanceObserver((list) => {
      for (const e of list.getEntries()) {
        if (state.longTasks.length < 400) {
          state.longTasks.push({ start: e.startTime, duration: e.duration, name: e.name });
        }
      }
    });
    po.observe({ entryTypes: ['longtask'] });
  } catch {}

  // Track DOM milestones (#menu visible, #deck-readiness[data-ready="ready"])
  const checkDom = () => {
    const m = document.getElementById('menu');
    if (m && !m.hidden && state.menuVisibleMs === null) {
      state.menuVisibleMs = performance.now();
    }
    const dr = document.getElementById('deck-readiness');
    if (dr && dr.dataset.ready === 'ready' && state.deckReadyMs === null) {
      state.deckReadyMs = performance.now();
    }
  };
  const mo = new MutationObserver(checkDom);
  window.addEventListener('DOMContentLoaded', () => {
    checkDom();
    mo.observe(document.documentElement, { subtree: true, attributes: true, attributeFilter: ['hidden', 'data-ready'] });
  });

  // Track input timestamp -> frame completion latency
  window.addEventListener('keydown', (e) => {
    if (e.isTrusted && !e.repeat) {
      state.pendingKeyDownTs = { code: e.code, t: performance.now() };
    }
  }, true);

  // Per-frame WebGL counters
  let activeGl = null;
  let extTimer = null;
  const pendingGpuQueries = [];
  const gpuMsWindow = [];
  const fboIds = new WeakMap();
  let nextFboId = 1;
  let boundFbo = null;
  let frameCounters = {
    draws: 0,
    tris: 0,
    instancedDraws: 0,
    totalInstances: 0,
    fboSwitches: 0,
    mainDraws: 0,
    offscreenDraws: 0,
    passes: new Map(),
    compileMsInFrame: 0,
  };

  function getFboKey(fb) {
    if (!fb) return 'default(0)';
    let id = fboIds.get(fb);
    if (!id) { id = nextFboId++; fboIds.set(fb, id); }
    return 'fbo(' + id + ')';
  }

  function bytesPerPixelAndBlock(internalFormat, format, type) {
    // Handles common WebGL2 + compressed formats cleanly for deterministic VRAM calculation
    switch (internalFormat) {
      // Compressed BC / ETC / ASTC formats (byte sizes handled directly in compressedTexImage2D anyway)
      case 0x9274: case 0x9278: return 1; // ETC2 RGBA8
      case 0x8E8C: case 0x8E8D: return 1; // BPTC BC7
      case 0x83F0: case 0x83F1: return 0.5;
      case 0x83F2: case 0x83F3: return 1;
      case 0x8814: return 16; // RGBA32F
      case 0x881A: return 8;  // RGBA16F
      case 0x881B: return 6;  // RGB16F
      case 0x8C3A: return 4;  // R11F_G11F_B10F
      case 0x8058: case 0x8C43: case 0x8059: return 4; // RGBA8 / SRGB8_ALPHA8
      case 0x8051: case 0x8C41: return 4; // RGB8 padded to 4B/texel typically on GPU
      case 0x8229: case 0x822D: return 1; // R8 / R16F
      case 0x822B: return 2; // RG8
      case 0x81A6: case 0x8CAC: case 0x88F0: return 4; // DEPTH24 / DEPTH32F / DEPTH24_STENCIL8
      default: {
        // Unsized legacy WebGL formats
        if (type === 0x1406) return format === 0x1908 ? 16 : 12; // FLOAT
        if (type === 0x140B) return format === 0x1908 ? 8 : 6;   // HALF_FLOAT
        if (format === 0x1903 || format === 0x1909) return 1;    // RED / LUMINANCE
        if (format === 0x8227) return 2; // RG
        return 4;
      }
    }
  }

  function installWebGL2Wrapper(gl) {
    if (!gl || gl.__ncWrapped) return;
    gl.__ncWrapped = true;
    activeGl = gl;
    if (state.firstGlContextMs === null) state.firstGlContextMs = performance.now();
    extTimer = gl.getExtension('EXT_disjoint_timer_query_webgl2');
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    state.webglMeta = {
      vendor: dbg ? gl.getParameter(dbg.UNMASKED_VENDOR_WEBGL) : gl.getParameter(gl.VENDOR),
      renderer: dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
      timerQuery: Boolean(extTimer),
      maxTextureSize: gl.getParameter(gl.MAX_TEXTURE_SIZE),
      maxSamples: gl.getParameter(gl.MAX_SAMPLES),
      drawingBufferWidth: gl.drawingBufferWidth,
      drawingBufferHeight: gl.drawingBufferHeight,
    };

    const origBindFbo = gl.bindFramebuffer.bind(gl);
    gl.bindFramebuffer = function (target, fb) {
      if (target === gl.FRAMEBUFFER || target === gl.DRAW_FRAMEBUFFER) {
        if (fb !== boundFbo) {
          frameCounters.fboSwitches++;
          boundFbo = fb || null;
        }
      }
      return origBindFbo(target, fb);
    };

    function recordDraw(mode, count, instances = 1, isInstanced = false) {
      frameCounters.draws++;
      if (isInstanced) {
        frameCounters.instancedDraws++;
        frameCounters.totalInstances += instances;
      }
      let primTris = 0;
      if (mode === gl.TRIANGLES) primTris = (count / 3) | 0;
      else if (mode === gl.TRIANGLE_STRIP || mode === gl.TRIANGLE_FAN) primTris = Math.max(0, count - 2);
      const triTotal = primTris * Math.max(1, instances);
      frameCounters.tris += triTotal;
      if (boundFbo === null) frameCounters.mainDraws++;
      else frameCounters.offscreenDraws++;
      if (state.capturePassBreakdown) {
        const key = getFboKey(boundFbo);
        let p = frameCounters.passes.get(key);
        if (!p) { p = { fbo: key, draws: 0, tris: 0, instanced: 0 }; frameCounters.passes.set(key, p); }
        p.draws++;
        p.tris += triTotal;
        if (isInstanced) p.instanced++;
      }
    }

    const origDrawElements = gl.drawElements.bind(gl);
    gl.drawElements = function (mode, count, type, offset) {
      recordDraw(mode, count, 1, false);
      const t0 = performance.now();
      const res = origDrawElements(mode, count, type, offset);
      const ms = performance.now() - t0;
      if (ms > 10 && state.shaderCompiles.length < 300) {
        state.totalCompileMs += ms;
        frameCounters.compileMsInFrame += ms;
        state.shaderCompiles.push({ t: performance.now(), ms, phase: 'drawElements_stall(progs=' + state.totalProgramsLinked + ',cnt=' + count + ')' });
      }
      return res;
    };
    const origDrawArrays = gl.drawArrays.bind(gl);
    gl.drawArrays = function (mode, first, count) {
      recordDraw(mode, count, 1, false);
      const t0 = performance.now();
      const res = origDrawArrays(mode, first, count);
      const ms = performance.now() - t0;
      if (ms > 10 && state.shaderCompiles.length < 300) {
        state.totalCompileMs += ms;
        frameCounters.compileMsInFrame += ms;
        state.shaderCompiles.push({ t: performance.now(), ms, phase: 'drawArrays_stall(progs=' + state.totalProgramsLinked + ',cnt=' + count + ')' });
      }
      return res;
    };
    const origDrawElementsInstanced = gl.drawElementsInstanced.bind(gl);
    gl.drawElementsInstanced = function (mode, count, type, offset, instanceCount) {
      recordDraw(mode, count, instanceCount, true);
      const t0 = performance.now();
      const res = origDrawElementsInstanced(mode, count, type, offset, instanceCount);
      const ms = performance.now() - t0;
      if (ms > 10 && state.shaderCompiles.length < 300) {
        state.totalCompileMs += ms;
        frameCounters.compileMsInFrame += ms;
        state.shaderCompiles.push({ t: performance.now(), ms, phase: 'drawElementsInstanced_stall(progs=' + state.totalProgramsLinked + ',inst=' + instanceCount + ')' });
      }
      return res;
    };
    const origDrawArraysInstanced = gl.drawArraysInstanced.bind(gl);
    gl.drawArraysInstanced = function (mode, first, count, instanceCount) {
      recordDraw(mode, count, instanceCount, true);
      const t0 = performance.now();
      const res = origDrawArraysInstanced(mode, first, count, instanceCount);
      const ms = performance.now() - t0;
      if (ms > 10 && state.shaderCompiles.length < 300) {
        state.totalCompileMs += ms;
        frameCounters.compileMsInFrame += ms;
        state.shaderCompiles.push({ t: performance.now(), ms, phase: 'drawArraysInstanced_stall(progs=' + state.totalProgramsLinked + ',inst=' + instanceCount + ')' });
      }
      return res;
    };

    const origCreateTex = gl.createTexture.bind(gl);
    gl.createTexture = function () { state.texturesCreated++; return origCreateTex(); };
    const origDeleteTex = gl.deleteTexture.bind(gl);
    gl.deleteTexture = function (tex) {
      if (tex) {
        state.texturesDeleted++;
        const prev = state.textureBytesMap.get(tex) || 0;
        if (prev) { state.estTextureBytes = Math.max(0, state.estTextureBytes - prev); state.textureBytesMap.delete(tex); }
      }
      return origDeleteTex(tex);
    };
    function updateTexBytes(target, bytes) {
      try {
        const isCubeFace = target >= gl.TEXTURE_CUBE_MAP_POSITIVE_X && target <= gl.TEXTURE_CUBE_MAP_NEGATIVE_Z;
        const bindingPname = (target === gl.TEXTURE_CUBE_MAP || isCubeFace)
          ? gl.TEXTURE_BINDING_CUBE_MAP
          : (target === gl.TEXTURE_2D_ARRAY ? gl.TEXTURE_BINDING_2D_ARRAY : gl.TEXTURE_BINDING_2D);
        const tex = origGetParam ? origGetParam(bindingPname) : gl.getParameter(bindingPname);
        if (!tex) return;
        const prev = state.textureBytesMap.get(tex) || 0;
        state.estTextureBytes = Math.max(0, state.estTextureBytes - prev) + bytes;
        state.textureBytesMap.set(tex, bytes);
      } catch {}
    }
    const origGetParam = gl.getParameter.bind(gl);
    const origTexImage2D = gl.texImage2D.bind(gl);
    gl.texImage2D = function (...args) {
      if (args.length >= 6 && typeof args[3] === 'number' && typeof args[4] === 'number') {
        const [target, level, internalFormat, w, h, , format, type] = args;
        if (level === 0) {
          const faces = (target >= gl.TEXTURE_CUBE_MAP_POSITIVE_X && target <= gl.TEXTURE_CUBE_MAP_NEGATIVE_Z) ? 6 : 1;
          const bpp = bytesPerPixelAndBlock(internalFormat, format, type);
          updateTexBytes(faces === 6 ? gl.TEXTURE_CUBE_MAP : target, Math.round(w * h * bpp * faces));
        }
      }
      const t0 = performance.now();
      const res = origTexImage2D(...args);
      const ms = performance.now() - t0;
      if (ms > 10 && state.shaderCompiles.length < 300) {
        state.shaderCompiles.push({ t: performance.now(), ms, phase: 'texImage2D_stall' });
      }
      return res;
    };
    const origTexStorage2D = gl.texStorage2D.bind(gl);
    gl.texStorage2D = function (target, levels, internalFormat, w, h) {
      const bpp = bytesPerPixelAndBlock(internalFormat, 0, 0);
      const mipMult = levels > 1 ? 1.3333333 : 1.0;
      const faces = target === gl.TEXTURE_CUBE_MAP ? 6 : 1;
      updateTexBytes(target, Math.round(w * h * bpp * mipMult * faces));
      return origTexStorage2D(target, levels, internalFormat, w, h);
    };
    const origCompTex2D = gl.compressedTexImage2D.bind(gl);
    gl.compressedTexImage2D = function (target, level, internalFormat, w, h, border, data) {
      if (level === 0 && data && data.byteLength) {
        // Mipmaps upload separately or pre-allocate ~1.33x
        updateTexBytes(target, Math.round(data.byteLength * 1.3333));
      }
      return origCompTex2D(target, level, internalFormat, w, h, border, data);
    };

    const origCreateRb = gl.createRenderbuffer.bind(gl);
    gl.createRenderbuffer = function () { state.renderbuffersCreated++; return origCreateRb(); };
    const origDeleteRb = gl.deleteRenderbuffer.bind(gl);
    gl.deleteRenderbuffer = function (rb) {
      if (rb) {
        state.renderbuffersDeleted++;
        const prev = state.renderbufferBytesMap.get(rb) || 0;
        if (prev) { state.estRenderbufferBytes = Math.max(0, state.estRenderbufferBytes - prev); state.renderbufferBytesMap.delete(rb); }
      }
      return origDeleteRb(rb);
    };
    const origRbStorage = gl.renderbufferStorage.bind(gl);
    gl.renderbufferStorage = function (target, internalFormat, w, h) {
      const rb = gl.getParameter(gl.RENDERBUFFER_BINDING);
      const bytes = Math.round(w * h * bytesPerPixelAndBlock(internalFormat, 0, 0));
      if (rb) {
        const prev = state.renderbufferBytesMap.get(rb) || 0;
        state.estRenderbufferBytes = Math.max(0, state.estRenderbufferBytes - prev) + bytes;
        state.renderbufferBytesMap.set(rb, bytes);
      }
      return origRbStorage(target, internalFormat, w, h);
    };
    const origRbStorageMS = gl.renderbufferStorageMultisample.bind(gl);
    gl.renderbufferStorageMultisample = function (target, samples, internalFormat, w, h) {
      const rb = gl.getParameter(gl.RENDERBUFFER_BINDING);
      const bytes = Math.round(w * h * Math.max(1, samples) * bytesPerPixelAndBlock(internalFormat, 0, 0));
      if (rb) {
        const prev = state.renderbufferBytesMap.get(rb) || 0;
        state.estRenderbufferBytes = Math.max(0, state.estRenderbufferBytes - prev) + bytes;
        state.renderbufferBytesMap.set(rb, bytes);
      }
      return origRbStorageMS(target, samples, internalFormat, w, h);
    };

    const origCreateBuf = gl.createBuffer.bind(gl);
    gl.createBuffer = function () { state.buffersCreated++; return origCreateBuf(); };
    const origDeleteBuf = gl.deleteBuffer.bind(gl);
    gl.deleteBuffer = function (b) {
      if (b) {
        state.buffersDeleted++;
        const prev = state.bufferBytesMap.get(b) || 0;
        if (prev) { state.estBufferBytes = Math.max(0, state.estBufferBytes - prev); state.bufferBytesMap.delete(b); }
      }
      return origDeleteBuf(b);
    };
    const origBufferData = gl.bufferData.bind(gl);
    gl.bufferData = function (target, sizeOrData, usage) {
      const b = gl.getParameter(target === gl.ELEMENT_ARRAY_BUFFER ? gl.ELEMENT_ARRAY_BUFFER_BINDING : gl.ARRAY_BUFFER_BINDING);
      const bytes = typeof sizeOrData === 'number' ? sizeOrData : (sizeOrData?.byteLength || 0);
      if (b) {
        const prev = state.bufferBytesMap.get(b) || 0;
        state.estBufferBytes = Math.max(0, state.estBufferBytes - prev) + bytes;
        state.bufferBytesMap.set(b, bytes);
      }
      return origBufferData(target, sizeOrData, usage);
    };

    const origCreateFbo = gl.createFramebuffer.bind(gl);
    gl.createFramebuffer = function () { state.framebuffersCreated++; return origCreateFbo(); };
    const origDeleteFbo = gl.deleteFramebuffer.bind(gl);
    gl.deleteFramebuffer = function (fb) { if (fb) state.framebuffersDeleted++; return origDeleteFbo(fb); };

    const origCreateProg = gl.createProgram.bind(gl);
    gl.createProgram = function () { state.programsEverCreated++; return origCreateProg(); };

    const origCompileShader = gl.compileShader.bind(gl);
    gl.compileShader = function (shader) {
      const t0 = performance.now();
      const r = origCompileShader(shader);
      const ms = performance.now() - t0;
      frameCounters.compileMsInFrame += ms;
      state.totalCompileMs += ms;
      return r;
    };
    const origLinkProgram = gl.linkProgram.bind(gl);
    gl.linkProgram = function (program) {
      const t0 = performance.now();
      const r = origLinkProgram(program);
      const ms = performance.now() - t0;
      frameCounters.compileMsInFrame += ms;
      state.totalCompileMs += ms;
      state.totalProgramsLinked++;
      if (ms > 8 && state.shaderCompiles.length < 300) {
        state.shaderCompiles.push({ t: performance.now(), ms, phase: 'linkProgram' });
      }
      return r;
    };
    const origGetProgParam = gl.getProgramParameter.bind(gl);
    gl.getProgramParameter = function (program, pname) {
      const t0 = performance.now();
      const r = origGetProgParam(program, pname);
      const ms = performance.now() - t0;
      if (ms > 4) {
        frameCounters.compileMsInFrame += ms;
        state.totalCompileMs += ms;
        if (state.shaderCompiles.length < 300) {
          state.shaderCompiles.push({ t: performance.now(), ms, phase: 'getProgramParameter(' + pname + ')' });
        }
      }
      return r;
    };
    const origGetUniformLoc = gl.getUniformLocation.bind(gl);
    gl.getUniformLocation = function (program, name) {
      const t0 = performance.now();
      const r = origGetUniformLoc(program, name);
      const ms = performance.now() - t0;
      if (ms > 4) {
        frameCounters.compileMsInFrame += ms;
        state.totalCompileMs += ms;
        if (state.shaderCompiles.length < 300) {
          state.shaderCompiles.push({ t: performance.now(), ms, phase: 'getUniformLocation(' + name + ')' });
        }
      }
      return r;
    };
    const origFenceSync = gl.fenceSync?.bind(gl);
    let lastSwTs = 0;
    if (origFenceSync) {
      gl.fenceSync = function (condition, flags) {
        const now = performance.now();
        if (state.recording && lastSwTs > 0 && window.__ncSwFrameTrack) {
          const dt = now - lastSwTs;
          state.frames.push({
            t: now,
            intervalMs: dt,
            cpuMs: null,
            gpuMs: null,
            draws: frameCounters.draws,
            mainDraws: frameCounters.mainDraws,
            offscreenDraws: frameCounters.offscreenDraws,
            tris: frameCounters.tris,
            instancedDraws: frameCounters.instancedDraws,
            totalInstances: frameCounters.totalInstances,
            fboSwitches: frameCounters.fboSwitches,
            compileMs: frameCounters.compileMsInFrame,
          });
          frameCounters.draws = frameCounters.tris = frameCounters.instancedDraws = frameCounters.totalInstances = frameCounters.fboSwitches = frameCounters.mainDraws = frameCounters.offscreenDraws = frameCounters.compileMsInFrame = 0;
        }
        lastSwTs = now;
        return origFenceSync(condition, flags);
      };
    }
    const origUseProgram = gl.useProgram.bind(gl);
    gl.useProgram = function (program) {
      const t0 = performance.now();
      const r = origUseProgram(program);
      const ms = performance.now() - t0;
      if (ms > 4) {
        frameCounters.compileMsInFrame += ms;
        state.totalCompileMs += ms;
        if (state.shaderCompiles.length < 300) {
          state.shaderCompiles.push({ t: performance.now(), ms, phase: 'useProgram' });
        }
      }
      return r;
    };
  }

  const origGetContext = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, attrs) {
    const ctx = origGetContext.call(this, type, attrs);
    if (ctx && (type === 'webgl2' || type === 'webgl' || type === 'experimental-webgl')) {
      installWebGL2Wrapper(ctx);
    }
    return ctx;
  };

  // Wrap requestAnimationFrame to wrap the main loop callback cleanly
  const origRaf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = function (cb) {
    return origRaf(function wrappedRaf(ts) {
      const now0 = performance.now();
      const intervalMs = state.lastRafTs ? (now0 - state.lastRafTs) : 0;
      state.lastRafTs = now0;

      // Reset frame counters before app executes this rAF
      frameCounters.draws = 0;
      frameCounters.tris = 0;
      frameCounters.instancedDraws = 0;
      frameCounters.totalInstances = 0;
      frameCounters.fboSwitches = 0;
      frameCounters.mainDraws = 0;
      frameCounters.offscreenDraws = 0;
      frameCounters.compileMsInFrame = 0;
      if (state.capturePassBreakdown) frameCounters.passes.clear();

      let query = null;
      const canQuery = activeGl && !activeGl.isContextLost() && extTimer && pendingGpuQueries.length < 4 && (state.recording || (state.frames.length % 4 === 0));
      if (canQuery) {
        try {
          query = activeGl.createQuery();
          activeGl.beginQuery(extTimer.TIME_ELAPSED_EXT, query);
        } catch { query = null; }
      }

      try {
        cb(ts);
      } finally {
        if (query && activeGl && !activeGl.isContextLost()) {
          try {
            activeGl.endQuery(extTimer.TIME_ELAPSED_EXT);
            pendingGpuQueries.push({ query, frameIdx: state.frames.length });
          } catch {}
        }
        const cpuMs = performance.now() - now0;
        state.lastFrameEndTs = performance.now();

        if (state.pendingKeyDownTs) {
          const latMs = state.lastFrameEndTs - state.pendingKeyDownTs.t;
          if (state.inputEvents.length < 300) {
            state.inputEvents.push({ code: state.pendingKeyDownTs.code, latencyToRenderEndMs: latMs, t: state.lastFrameEndTs });
          }
          state.pendingKeyDownTs = null;
        }

        // Harvest completed GPU timer queries
        if (activeGl && !activeGl.isContextLost() && extTimer && pendingGpuQueries.length) {
          const disjoint = activeGl.getParameter(extTimer.GPU_DISJOINT_EXT);
          for (let i = pendingGpuQueries.length - 1; i >= 0; i--) {
            const item = pendingGpuQueries[i];
            if (activeGl.getQueryParameter(item.query, activeGl.QUERY_RESULT_AVAILABLE)) {
              const ns = activeGl.getQueryParameter(item.query, activeGl.QUERY_RESULT);
              activeGl.deleteQuery(item.query);
              pendingGpuQueries.splice(i, 1);
              if (!disjoint && ns > 0) {
                const gpuMs = ns / 1e6;
                if (state.recording && item.frameIdx < state.frames.length) {
                  state.frames[item.frameIdx].gpuMs = gpuMs;
                }
                gpuMsWindow.push(gpuMs);
                if (gpuMsWindow.length > MAX_SAMPLES) gpuMsWindow.shift();
              }
            }
          }
        }

        if (state.capturePassBreakdown && frameCounters.draws > 0) {
          state.lastPassBreakdown = [...frameCounters.passes.values()];
          state.capturePassBreakdown = false;
        }

        if (state.recording && intervalMs > 0) {
          state.frames.push({
            t: now0,
            intervalMs,
            cpuMs,
            gpuMs: null,
            draws: frameCounters.draws,
            mainDraws: frameCounters.mainDraws,
            offscreenDraws: frameCounters.offscreenDraws,
            tris: frameCounters.tris,
            instancedDraws: frameCounters.instancedDraws,
            totalInstances: frameCounters.totalInstances,
            fboSwitches: frameCounters.fboSwitches,
            compileMs: frameCounters.compileMsInFrame,
          });
          if (state.frames.length > MAX_SAMPLES) state.frames.shift();
        }
      }
    });
  };

  window.__ncPerfControl = {
    startRecording() {
      state.frames = [];
      gpuMsWindow.length = 0;
      state.longTasks = [];
      state.shaderCompiles = [];
      state.recording = true;
    },
    stopRecording() {
      state.recording = false;
      return window.__ncPerfControl.snapshot();
    },
    capturePassBreakdownNextFrame() {
      state.capturePassBreakdown = true;
    },
    snapshot() {
      const mem = performance.memory ? {
        usedJSHeapSize: performance.memory.usedJSHeapSize,
        totalJSHeapSize: performance.memory.totalJSHeapSize,
        jsHeapSizeLimit: performance.memory.jsHeapSizeLimit,
      } : null;
      return {
        menuVisibleMs: state.menuVisibleMs ? state.menuVisibleMs - state.pageStartMs : null,
        deckReadyMs: state.deckReadyMs ? state.deckReadyMs - state.pageStartMs : null,
        firstGlContextMs: state.firstGlContextMs ? state.firstGlContextMs - state.pageStartMs : null,
        webglMeta: state.webglMeta,
        glResources: {
          liveTextures: state.texturesCreated - state.texturesDeleted,
          texturesCreated: state.texturesCreated,
          texturesDeleted: state.texturesDeleted,
          liveBuffers: state.buffersCreated - state.buffersDeleted,
          liveFramebuffers: state.framebuffersCreated - state.framebuffersDeleted,
          liveRenderbuffers: state.renderbuffersCreated - state.renderbuffersDeleted,
          programsEverCreated: state.programsEverCreated,
          totalProgramsLinked: state.totalProgramsLinked,
          estTextureBytes: state.estTextureBytes,
          estRenderbufferBytes: state.estRenderbufferBytes,
          estBufferBytes: state.estBufferBytes,
          estTotalVramBytes: state.estTextureBytes + state.estRenderbufferBytes + state.estBufferBytes,
        },
        totalCompileMs: state.totalCompileMs,
        shaderCompiles: state.shaderCompiles,
        longTasksCount: state.longTasks.length,
        longTasks: state.longTasks,
        memory: mem,
        frames: state.frames,
        lastPassBreakdown: state.lastPassBreakdown,
        inputEvents: state.inputEvents,
      };
    },
  };
})();`;

export function summarizeSamples(values) {
  const arr = values.filter((v) => typeof v === 'number' && Number.isFinite(v)).slice().sort((a, b) => a - b);
  if (!arr.length) return null;
  const n = arr.length;
  const sum = arr.reduce((a, b) => a + b, 0);
  const mean = sum / n;
  const variance = arr.reduce((a, b) => a + (b - mean) ** 2, 0) / n;
  const pct = (p) => arr[Math.min(n - 1, Math.floor(n * p))];
  return {
    count: n,
    min: Number(arr[0].toFixed(3)),
    p50: Number(pct(0.5).toFixed(3)),
    mean: Number(mean.toFixed(3)),
    p95: Number(pct(0.95).toFixed(3)),
    p99: Number(pct(0.99).toFixed(3)),
    p999: Number(pct(0.999).toFixed(3)),
    max: Number(arr[n - 1].toFixed(3)),
    stdDev: Number(Math.sqrt(variance).toFixed(3)),
  };
}

export function summarizeRecording(snap) {
  const frames = snap.frames || [];
  const intervals = frames.map((f) => f.intervalMs);
  const fpsSamples = intervals.filter((ms) => ms > 0).map((ms) => 1000 / ms);
  const intervalStats = summarizeSamples(intervals);
  // 1% low FPS = 1000 / p99(intervalMs); 0.1% low FPS = 1000 / p999(intervalMs)
  const avgFps = intervalStats ? Number((1000 / intervalStats.mean).toFixed(2)) : null;
  const medianFps = intervalStats ? Number((1000 / intervalStats.p50).toFixed(2)) : null;
  const low1PctFps = intervalStats ? Number((1000 / intervalStats.p99).toFixed(2)) : null;
  const low01PctFps = intervalStats ? Number((1000 / intervalStats.p999).toFixed(2)) : null;

  return {
    frameCount: frames.length,
    avgFps,
    medianFps,
    low1PctFps,
    low01PctFps,
    intervalMs: intervalStats,
    cpuMs: summarizeSamples(frames.map((f) => f.cpuMs)),
    gpuMs: summarizeSamples(frames.map((f) => f.gpuMs).filter((v) => v != null)),
    draws: summarizeSamples(frames.map((f) => f.draws)),
    mainDraws: summarizeSamples(frames.map((f) => f.mainDraws)),
    offscreenDraws: summarizeSamples(frames.map((f) => f.offscreenDraws)),
    tris: summarizeSamples(frames.map((f) => f.tris)),
    instancedDraws: summarizeSamples(frames.map((f) => f.instancedDraws)),
    totalInstances: summarizeSamples(frames.map((f) => f.totalInstances)),
    fboSwitches: summarizeSamples(frames.map((f) => f.fboSwitches)),
    compileMsInWindow: Number(frames.reduce((a, b) => a + (b.compileMs || 0), 0).toFixed(2)),
    jankOver16_7ms: intervals.filter((v) => v > 16.7).length,
    jankOver33_3ms: intervals.filter((v) => v > 33.34).length,
    jankOver50ms: intervals.filter((v) => v > 50).length,
    glResources: snap.glResources,
    memory: snap.memory,
    totalCompileMsSinceLoad: Number((snap.totalCompileMs || 0).toFixed(2)),
    shaderCompileHitches: snap.shaderCompiles,
    longTasksCount: snap.longTasksCount,
    lastPassBreakdown: snap.lastPassBreakdown,
  };
}

export async function setupCdpTab(browser, { width = 1920, height = 1080, dpr = 1, mobile = false, seedSave = true, qualityPref = 'high', clearStorage = false } = {}) {
  const { targetId } = await browser.send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await browser.send('Target.attachToTarget', { targetId, flatten: true });
  const call = (method, params = {}) => browser.send(method, params, sessionId);

  await call('Page.enable');
  await call('Runtime.enable');
  await call('Network.enable');
  await call('Performance.enable');
  await call('HeapProfiler.enable');

  await call('Emulation.setDeviceMetricsOverride', {
    width,
    height,
    deviceScaleFactor: dpr,
    mobile,
    screenWidth: width,
    screenHeight: height,
  });
  if (mobile) {
    await call('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  }

  await call('Page.addScriptToEvaluateOnNewDocument', { source: INSTRUMENTATION_PRELOAD_SCRIPT });
  if (clearStorage) {
    await call('Page.addScriptToEvaluateOnNewDocument', { source: `(() => { try { localStorage.clear(); } catch {} })();` });
  } else if (seedSave) {
    const saveSeedScript = `(() => {
      try {
        const key = 'night-chopper-afterlight-3d-v1';
        if (!localStorage.getItem('__ncKeepExistingSave')) {
          const allRecords = {};
          for (let i = 0; i < 10; i++) allRecords[i] = { medal: 2, score: 5000, bestTime: 90 };
          const mkCamp = () => ({ unlocked: 9, records: allRecords, loadouts: {}, started: true, inProgress: false, resumeStage: 9 });
          const payload = {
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
            settings: { muted: true, music: false, quality: ${JSON.stringify(qualityPref)}, reduceMotion: false, camera: 'mission', coach: false },
          };
          localStorage.setItem(key, JSON.stringify(payload));
        }
      } catch {}
    })();`;
    await call('Page.addScriptToEvaluateOnNewDocument', { source: saveSeedScript });
  }

  const errors = [];
  const failedRequests = [];
  const offErr1 = browser.on('Runtime.exceptionThrown', (msg) => {
    if (msg.sessionId === sessionId) errors.push(msg.params?.exceptionDetails?.text || 'exception');
  });
  const offErr2 = browser.on('Network.loadingFailed', (msg) => {
    if (msg.sessionId === sessionId) failedRequests.push({ url: msg.params?.url, err: msg.params?.errorText });
  });

  const evalJs = async (expression) => {
    const r = await call('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails));
    return r.result?.value;
  };

  const navigateAndWait = async (url, waitMs = 300) => {
    await call('Page.navigate', { url });
    await wait(waitMs);
  };

  const dispatchKey = async (type, code, key) => {
    await call('Input.dispatchKeyEvent', { type, code, key: key || code });
  };

  const mouseMove = async (x, y) => {
    await call('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
  };

  const close = async () => {
    offErr1();
    offErr2();
    try { await browser.send('Target.closeTarget', { targetId }); } catch {}
  };

  return { targetId, sessionId, call, evalJs, navigateAndWait, dispatchKey, mouseMove, errors, failedRequests, close };
}
