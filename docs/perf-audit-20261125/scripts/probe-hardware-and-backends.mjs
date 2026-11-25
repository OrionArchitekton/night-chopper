import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';

const WORKTREE = '/home/orion/.worktrees/codex/nc-perf-audit-20261125';
const OUT_FILE = path.join(WORKTREE, 'docs/perf-audit-20261125/data/hardware-inventory.json');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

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

async function probeChromeCdp({ label, exe, args, port, userDataDirWin, userDataDirLinux, isWindows }) {
  const fullArgs = [
    `--remote-debugging-port=${port}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
    '--disable-backgrounding-occluded-windows',
    '--enable-unsafe-webgpu',
    ...args,
    'about:blank',
  ];

  let proc;
  let winPid = null;
  if (isWindows) {
    // Launch detached Windows Chrome via PowerShell Start-Process -PassThru so we get exact PID and clean kill
    const escapedArgs = fullArgs.map((a) => `'${a.replace(/'/g, "''")}'`).join(',');
    const psCmd = `
      New-Item -ItemType Directory -Force -Path '${userDataDirWin}' | Out-Null;
      $p = Start-Process -FilePath '${exe}' -ArgumentList @(${escapedArgs}) -PassThru -WindowStyle Hidden;
      $p.Id
    `;
    const pidOut = execFileSync('powershell.exe', ['-NoProfile', '-Command', psCmd], { encoding: 'utf8' }).trim();
    winPid = Number(pidOut.split(/\s+/).pop());
  } else {
    await fs.mkdir(userDataDirLinux, { recursive: true });
    proc = spawn(exe, fullArgs, { stdio: ['ignore', 'pipe', 'pipe'] });
  }

  let ws;
  try {
    const ver = await waitForJsonVersion(port, 18000);
    const wsUrl = ver.webSocketDebuggerUrl;
    ws = new WebSocket(wsUrl);
    await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
    let next = 0;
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
      const id = ++next;
      pending.set(id, { resolve, reject });
      ws.send(JSON.stringify({ id, method, params, sessionId }));
    });

    const browserVersion = await send('Browser.getVersion');
    let systemInfo = null;
    try { systemInfo = await send('SystemInfo.getInfo'); } catch (e) { systemInfo = { error: e.message }; }

    const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    await send('Runtime.enable', {}, sessionId);

    const probeExpr = `(async () => {
      const canvas = document.createElement('canvas');
      canvas.width = 64; canvas.height = 64;
      const gl = canvas.getContext('webgl2', { powerPreference: 'high-performance', antialias: false });
      let webgl2 = null;
      if (gl) {
        const dbg = gl.getExtension('WEBGL_debug_renderer_info');
        const exts = gl.getSupportedExtensions() || [];
        webgl2 = {
          vendor: dbg ? gl.getParameter(dbg.UNMASKED_VENDOR_WEBGL) : gl.getParameter(gl.VENDOR),
          renderer: dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
          version: gl.getParameter(gl.VERSION),
          shadingLanguageVersion: gl.getParameter(gl.SHADING_LANGUAGE_VERSION),
          maxTextureSize: gl.getParameter(gl.MAX_TEXTURE_SIZE),
          maxCubeMapTextureSize: gl.getParameter(gl.MAX_CUBE_MAP_TEXTURE_SIZE),
          maxRenderbufferSize: gl.getParameter(gl.MAX_RENDERBUFFER_SIZE),
          maxSamples: gl.getParameter(gl.MAX_SAMPLES),
          maxVertexTextureImageUnits: gl.getParameter(gl.MAX_VERTEX_TEXTURE_IMAGE_UNITS),
          maxTextureImageUnits: gl.getParameter(gl.MAX_TEXTURE_IMAGE_UNITS),
          maxAnisotropy: (() => {
            const e = gl.getExtension('EXT_texture_filter_anisotropic');
            return e ? gl.getParameter(e.MAX_TEXTURE_MAX_ANISOTROPY_EXT) : null;
          })(),
          extensions: {
            timerQuery: exts.includes('EXT_disjoint_timer_query_webgl2'),
            parallelShaderCompile: exts.includes('KHR_parallel_shader_compile'),
            s3tc: exts.includes('WEBGL_compressed_texture_s3tc'),
            s3tcSrgb: exts.includes('WEBGL_compressed_texture_s3tc_srgb'),
            bptc: exts.includes('EXT_texture_compression_bptc'),
            rgtc: exts.includes('EXT_texture_compression_rgtc'),
            etc: exts.includes('WEBGL_compressed_texture_etc'),
            astc: exts.includes('WEBGL_compressed_texture_astc'),
            pvrtc: exts.includes('WEBGL_compressed_texture_pvrtc'),
            colorBufferFloat: exts.includes('EXT_color_buffer_float'),
            colorBufferHalfFloat: exts.includes('EXT_color_buffer_half_float'),
            loseContext: exts.includes('WEBGL_lose_context'),
          },
        };
      }
      let webgpu = { supported: Boolean(navigator.gpu), adapter: null };
      if (navigator.gpu) {
        try {
          const adapter = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' });
          if (adapter) {
            const info = adapter.info || (adapter.requestAdapterInfo ? await adapter.requestAdapterInfo() : {});
            webgpu.adapter = {
              vendor: info.vendor || null,
              architecture: info.architecture || null,
              device: info.device || null,
              description: info.description || null,
              isFallbackAdapter: Boolean(adapter.isFallbackAdapter),
              features: [...adapter.features].sort(),
              limits: {
                maxTextureDimension2D: adapter.limits?.maxTextureDimension2D,
                maxBufferSize: adapter.limits?.maxBufferSize,
                maxComputeWorkgroupSizeX: adapter.limits?.maxComputeWorkgroupSizeX,
                maxColorAttachments: adapter.limits?.maxColorAttachments,
              },
            };
          }
        } catch (err) {
          webgpu.error = String(err);
        }
      }
      return {
        userAgent: navigator.userAgent,
        hardwareConcurrency: navigator.hardwareConcurrency,
        deviceMemory: navigator.deviceMemory ?? null,
        webgl2,
        webgpu,
      };
    })()`;

    const evalRes = await send('Runtime.evaluate', { expression: probeExpr, awaitPromise: true, returnByValue: true }, sessionId);
    const gpuData = evalRes.result?.value || { error: evalRes.exceptionDetails };
    return { label, ok: true, browserVersion, systemInfo, gpuData };
  } catch (err) {
    return { label, ok: false, error: err.message };
  } finally {
    try { ws?.close(); } catch {}
    if (isWindows && winPid) {
      try {
        execFileSync('powershell.exe', ['-NoProfile', '-Command', `Stop-Process -Id ${winPid} -Force -ErrorAction SilentlyContinue; Remove-Item -Recurse -Force '${userDataDirWin}' -ErrorAction SilentlyContinue`], { stdio: 'ignore' });
      } catch {}
    }
    if (!isWindows && proc) {
      try { proc.kill('SIGKILL'); } catch {}
      try { await fs.rm(userDataDirLinux, { recursive: true, force: true }); } catch {}
    }
  }
}

function execText(cmd, args) {
  try { return execFileSync(cmd, args, { encoding: 'utf8', timeout: 10000 }).trim(); } catch (e) { return `ERR: ${e.message}`; }
}

const results = {
  probedAt: new Date().toISOString(),
  nodes: {
    astraeus01: {
      uname: execText('uname', ['-a']),
      osRelease: execText('cat', ['/etc/os-release']),
      cpuInfo: execText('lscpu', []),
      memInfo: execText('free', ['-b']),
      windowsGpuPs: execText('powershell.exe', ['-NoProfile', '-Command', 'Get-CimInstance Win32_VideoController | Select-Object Name,DriverVersion,AdapterRAM,VideoProcessor | ConvertTo-Json -Compress']),
      nvidiaSmiWin: execText('/mnt/c/Windows/System32/nvidia-smi.exe', ['--query-gpu=name,driver_version,memory.total,pcie.link.gen.max,pcie.link.width.max,clocks.max.graphics,clocks.max.memory', '--format=csv,noheader,nounits']),
      blenderWin: execText('/mnt/c/Program Files/Blender Foundation/Blender 5.2/blender.exe', ['--version']),
    },
    atlas01: {
      uname: execText('ssh', ['-o', 'BatchMode=yes', '-o', 'ConnectTimeout=5', 'atlas-01', 'uname -a && id && nvidia-smi --query-gpu=name,driver_version,memory.total --format=csv,noheader']),
      lscpu: execText('ssh', ['-o', 'BatchMode=yes', '-o', 'ConnectTimeout=5', 'atlas-01', 'lscpu | grep -E "Model name|CPU\\(s\\):|Thread|Core"']),
      mem: execText('ssh', ['-o', 'BatchMode=yes', '-o', 'ConnectTimeout=5', 'atlas-01', 'free -b']),
    },
    hermes01: {
      summary: execText('ssh', ['-o', 'BatchMode=yes', '-o', 'ConnectTimeout=5', 'hermes-01', 'uname -a && lscpu | grep -E "Model name|CPU\\(s\\):" && free -b | head -n 2 && lspci | grep -iE "vga|3d|display"']),
    },
    edge01: {
      summary: execText('ssh', ['-o', 'BatchMode=yes', '-o', 'ConnectTimeout=5', 'edge-01', 'uname -a && lscpu | grep -E "Model name|CPU\\(s\\):" && free -b | head -n 2 && lspci | grep -iE "vga|3d|display"']),
      note: 'Read-only spec lookup only. edge-01 hosts ats-v3-live control plane and is strictly hands-off for benchmarks.',
    },
  },
  browsers: [],
};

// 1. Probe Windows Chrome default (RTX 5060 Ti D3D11)
const winD3d11 = await probeChromeCdp({
  label: 'astraeus01_win_chrome_default_d3d11',
  exe: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  args: ['--headless=new', '--use-gl=angle', '--use-angle=d3d11', '--ignore-gpu-blocklist'],
  port: 9235,
  userDataDirWin: 'C:\\Temp\\nc-probe-9235',
  isWindows: true,
});
results.browsers.push(winD3d11);

// 2. Inspect LUIDs from SystemInfo.getInfo and probe Intel(R) Graphics adapter if exposed!
const devices = winD3d11.systemInfo?.gpu?.devices || [];
for (const dev of devices) {
  // Windows vendor 0x8086 = Intel
  if (dev.vendorId === 0x8086 && (dev.luidHigh != null || dev.luidLow != null)) {
    const luidArg = `--use-adapter-luid=${dev.luidHigh},${dev.luidLow}`;
    const winIntel = await probeChromeCdp({
      label: 'astraeus01_win_chrome_intel_igpu_d3d11',
      exe: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
      args: ['--headless=new', '--use-gl=angle', '--use-angle=d3d11', '--ignore-gpu-blocklist', luidArg],
      port: 9236,
      userDataDirWin: 'C:\\Temp\\nc-probe-9236',
      isWindows: true,
    });
    results.browsers.push(winIntel);
  }
}

// 3. Probe WSL2 Linux Chrome (default & egl)
results.browsers.push(await probeChromeCdp({
  label: 'astraeus01_wsl2_chrome_default',
  exe: '/usr/bin/google-chrome',
  args: ['--headless=new', '--no-sandbox', '--enable-webgl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', '--user-data-dir=/tmp/nc-probe-wsl-9237'],
  port: 9237,
  userDataDirLinux: '/tmp/nc-probe-wsl-9237',
  isWindows: false,
}));

// 4. Probe Atlas-01 headless shell EGL + Vulkan + SwiftShader using base64-encoded python + WSL node WebSocket over SSH tunnel?
// Even simpler: check atlas-01 Chrome/headless_shell launch + check glxinfo/eglinfo/permissions on renderD128!
const atlasPy = `
import json, subprocess, time, urllib.request, shutil, tempfile

shell = "/home/orion/.cache/ms-playwright/chromium_headless_shell-1223/chrome-headless-shell-linux64/chrome-headless-shell"
out = []
for name, extra in [
    ("atlas01_headless_angle_egl", ["--use-gl=angle", "--use-angle=gl-egl", "--enable-webgl", "--ignore-gpu-blocklist"]),
    ("atlas01_headless_vulkan", ["--use-gl=angle", "--use-angle=vulkan", "--enable-features=Vulkan", "--enable-webgl", "--ignore-gpu-blocklist"]),
    ("atlas01_headless_swiftshader", ["--use-gl=angle", "--use-angle=swiftshader-webgl", "--enable-webgl", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]),
]:
    tmp = tempfile.mkdtemp(prefix="nc-atlas-probe-")
    p = subprocess.Popen([shell, "--headless", "--no-sandbox", "--remote-debugging-port=9238", f"--user-data-dir={tmp}", *extra, "about:blank"], stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)
    res = {"label": name}
    try:
        for _ in range(40):
            try:
                ver = json.loads(urllib.request.urlopen("http://127.0.0.1:9238/json/version", timeout=1).read())
                res["browserVersion"] = ver
                break
            except Exception:
                time.sleep(0.15)
        tabs = json.loads(urllib.request.urlopen("http://127.0.0.1:9238/json/list", timeout=2).read())
        res["tabs"] = len(tabs)
    except Exception as e:
        res["error"] = str(e)
    finally:
        p.kill()
        p.wait(timeout=3)
        res["stderrHead"] = p.stderr.read(2000).decode("utf8", "ignore")[:1000]
        shutil.rmtree(tmp, ignore_errors=True)
    out.append(res)
print(json.dumps(out))
`;
const b64 = Buffer.from(atlasPy, 'utf8').toString('base64');
results.atlas01QuickCheck = execText('ssh', ['-o', 'BatchMode=yes', '-o', 'ConnectTimeout=15', 'atlas-01', `echo ${b64} | base64 -d | python3`]);

await fs.writeFile(OUT_FILE, JSON.stringify(results, null, 2));
console.log(`WROTE ${OUT_FILE}`);
for (const b of results.browsers) {
  console.log(b.label, 'ok=' + b.ok, 'renderer=' + (b.gpuData?.webgl2?.renderer || b.error), 'webgpu=' + (b.gpuData?.webgpu?.adapter?.device || b.gpuData?.webgpu?.adapter?.description || 'none'), 'timerQuery=' + b.gpuData?.webgl2?.extensions?.timerQuery);
}
console.log('ATLAS_QUICK:', results.atlas01QuickCheck);
