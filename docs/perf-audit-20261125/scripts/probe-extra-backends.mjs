import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';

const WORKTREE = '/home/orion/.worktrees/codex/nc-perf-audit-20261125';
const HW_FILE = path.join(WORKTREE, 'docs/perf-audit-20261125/data/hardware-inventory.json');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const server = http.createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/html' });
  res.end('<!doctype html><html><body><canvas id="c" width="64" height="64"></canvas></body></html>');
});
await new Promise((r) => server.listen(4194, '127.0.0.1', r));

async function waitForJsonVersion(port, timeoutMs = 15000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/json/version`);
      if (res.ok) return await res.json();
    } catch {}
    await wait(200);
  }
  throw new Error(`CDP timed out on port ${port}`);
}

async function probe({ label, exe, args, port, userDataDirWin, userDataDirLinux, isWindows }) {
  const fullArgs = [
    `--remote-debugging-port=${port}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--enable-unsafe-webgpu',
    ...args,
    'http://127.0.0.1:4194/',
  ];
  let proc, winPid = null;
  if (isWindows) {
    const escapedArgs = fullArgs.map((a) => `'${a.replace(/'/g, "''")}'`).join(',');
    const psCmd = `New-Item -ItemType Directory -Force -Path '${userDataDirWin}' | Out-Null; $p = Start-Process -FilePath '${exe}' -ArgumentList @(${escapedArgs}) -PassThru -WindowStyle Hidden; $p.Id`;
    winPid = Number(execFileSync('powershell.exe', ['-NoProfile', '-InputFormat', 'None', '-Command', psCmd], { stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8' }).trim().split(/\s+/).pop());
  } else {
    await fs.mkdir(userDataDirLinux, { recursive: true });
    proc = spawn(exe, [...fullArgs, `--user-data-dir=${userDataDirLinux}`], { stdio: ['ignore', 'pipe', 'pipe'] });
  }
  let ws;
  try {
    const ver = await waitForJsonVersion(port, 15000);
    ws = new WebSocket(ver.webSocketDebuggerUrl);
    await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
    let next = 0; const pending = new Map();
    ws.onmessage = ({ data }) => {
      const m = JSON.parse(data);
      if (m.id && pending.has(m.id)) {
        const p = pending.get(m.id); pending.delete(m.id);
        m.error ? p.reject(new Error(JSON.stringify(m.error))) : p.resolve(m.result);
      }
    };
    const send = (method, params = {}, sessionId) => new Promise((res, rej) => {
      const id = ++next; pending.set(id, { resolve: res, reject: rej });
      ws.send(JSON.stringify({ id, method, params, sessionId }));
    });
    const targets = await send('Target.getTargets');
    const target = targets.targetInfos.find((t) => t.url.startsWith('http://127.0.0.1:4194')) || targets.targetInfos[0];
    const { sessionId } = await send('Target.attachToTarget', { targetId: target.targetId, flatten: true });
    await send('Runtime.enable', {}, sessionId);
    const expr = `(async () => {
      const gl = document.getElementById('c').getContext('webgl2', { powerPreference: 'high-performance' });
      let wgl = null;
      if (gl) {
        const dbg = gl.getExtension('WEBGL_debug_renderer_info');
        wgl = {
          vendor: dbg ? gl.getParameter(dbg.UNMASKED_VENDOR_WEBGL) : gl.getParameter(gl.VENDOR),
          renderer: dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
          timerQuery: Boolean(gl.getExtension('EXT_disjoint_timer_query_webgl2')),
          maxSamples: gl.getParameter(gl.MAX_SAMPLES),
          maxTextureSize: gl.getParameter(gl.MAX_TEXTURE_SIZE),
        };
      }
      let gpu = { isSecureContext: window.isSecureContext, hasNavigatorGpu: Boolean(navigator.gpu), adapter: null };
      if (navigator.gpu) {
        try {
          const a = await navigator.gpu.requestAdapter();
          if (a) gpu.adapter = { info: a.info, isFallback: a.isFallbackAdapter, features: [...a.features].sort(), maxTex2D: a.limits?.maxTextureDimension2D };
        } catch (e) { gpu.error = String(e); }
      }
      return { wgl, gpu };
    })()`;
    const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }, sessionId);
    return { label, ok: true, result: r.result?.value };
  } catch (e) {
    return { label, ok: false, error: e.message };
  } finally {
    try { ws?.close(); } catch {}
    if (isWindows && winPid) {
      try { execFileSync('powershell.exe', ['-NoProfile', '-InputFormat', 'None', '-Command', `Stop-Process -Id ${winPid} -Force -ErrorAction SilentlyContinue; Remove-Item -Recurse -Force '${userDataDirWin}' -ErrorAction SilentlyContinue`], { stdio: 'ignore' }); } catch {}
    }
    if (!isWindows && proc) {
      try { proc.kill('SIGKILL'); } catch {}
      try { await fs.rm(userDataDirLinux, { recursive: true, force: true }); } catch {}
    }
  }
}

const checks = [
  await probe({
    label: 'win_chrome_rtx5060ti_secure_ctx',
    exe: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    args: ['--headless=new', '--use-gl=angle', '--use-angle=d3d11', '--ignore-gpu-blocklist'],
    port: 9235, userDataDirWin: 'C:\\Temp\\nc-ex-9235', isWindows: true,
  }),
  await probe({
    label: 'win_chrome_intel_igpu_luid_dec',
    exe: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    args: ['--headless=new', '--use-gl=angle', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--use-adapter-luid=0,101316'],
    port: 9236, userDataDirWin: 'C:\\Temp\\nc-ex-9236', isWindows: true,
  }),
  await probe({
    label: 'wsl2_chrome_egl_no_swiftshader',
    exe: '/usr/bin/google-chrome',
    args: ['--headless=new', '--no-sandbox', '--enable-webgl', '--ignore-gpu-blocklist', '--use-gl=angle', '--use-angle=gl-egl'],
    port: 9237, userDataDirLinux: '/tmp/nc-ex-9237', isWindows: false,
  }),
  await probe({
    label: 'wsl2_chrome_vulkan_no_swiftshader',
    exe: '/usr/bin/google-chrome',
    args: ['--headless=new', '--no-sandbox', '--enable-webgl', '--ignore-gpu-blocklist', '--use-gl=angle', '--use-angle=vulkan', '--enable-features=Vulkan'],
    port: 9238, userDataDirLinux: '/tmp/nc-ex-9238', isWindows: false,
  }),
];

server.close();
const hw = JSON.parse(await fs.readFile(HW_FILE, 'utf8'));
hw.dxgiAdapters = [
  { description: 'NVIDIA GeForce RTX 5060 Ti', vendorId: 4318, vramMB: 7891, luidHigh: 0, luidLow: 83746 },
  { description: 'Intel(R) Graphics', vendorId: 32902, deviceId: 'DEV_7D67', vramMB: 128, luidHigh: 0, luidLow: 101316 },
  { description: 'Microsoft Basic Render Driver', vendorId: 5140, vramMB: 0, luidHigh: 0, luidLow: 101260 },
];
hw.secureContextAndBackendChecks = checks;
hw.atlas01HeadlessCheck = {
  reachable: true,
  gpu: 'NVIDIA GeForce RTX 3090 (24576 MiB, Driver 580.178.04)',
  chromiumHeadlessShellPresent: true,
  canRunHardwareWebGLToday: false,
  blockers: [
    'chrome-headless-shell fails on launch: libnspr4.so missing (playwright install-deps not installed)',
    'user orion lacks render/video supplementary groups required for /dev/dri/renderD128 and /dev/dri/card0 (crw-rw---- root:render / root:video)',
  ],
};
await fs.writeFile(HW_FILE, JSON.stringify(hw, null, 2));
for (const c of checks) {
  console.log(c.label, JSON.stringify(c.result || c.error));
}
