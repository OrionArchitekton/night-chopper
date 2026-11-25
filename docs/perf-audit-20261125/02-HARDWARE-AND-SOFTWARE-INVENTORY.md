# Deliverable 2: Verified Orion Estate Hardware and Software Inventory

This inventory documents the verified physical hardware, operating systems, graphics drivers, browser builds, WebGL2/WebGPU capabilities, and software rasterizers measured across the Orion estate on 2026-11-25. Raw probe receipts live in [`data/hardware-inventory.json`](file:///home/orion/.worktrees/codex/nc-perf-audit-20261125/docs/perf-audit-20261125/data/hardware-inventory.json).

## 1. Classification Matrix: Hardware-Accelerated vs Emulated/Software vs Untested

| Node | Environment / Adapter | Classification | Verified Today? | GPU / Driver / Browser | WebGL2 Timer Query | Parallel Shader Compile | WebGPU Support (Secure Context) | Role in This Audit |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **ASTRAEUS-01** | Windows 11 Chrome 157 (`--use-gl=angle --use-angle=d3d11`) | **Physical Discrete GPU** | **Yes** | `NVIDIA GeForce RTX 5060 Ti` (`8151 MiB` VRAM, DXGI `7891 MiB` dedicated, NV driver `621.24` / WDDM `32.0.16.2124`, Chrome `157.0.8103.80`) | Yes (`true`) | Yes (`true`) | Yes (26 features incl. `shader-f16`, `subgroups`, `timestamp-query`, `texture-compression-bc`, `rg11b10ufloat-renderable`) | Primary desktop GPU baseline, CPU profiling, soak tests, A/B experiments |
| **ASTRAEUS-01** | Windows 11 Chrome 157 (`--use-adapter-luid=0,101316`) | **Physical Integrated GPU** | **Yes** | `Intel(R) Graphics` (`DEV_7D67`, `128 MiB` dedicated + shared sysmem, driver `32.0.101.9033`, Chrome `157.0.8103.80`) | Yes (`true`) | Yes (ANGLE D3D11) | Yes (25 features incl. `shader-f16`, `subgroups`, `timestamp-query`, `texture-compression-bc`, `rg11b10ufloat-renderable`) | Representative integrated GPU / mid-to-low laptop tier |
| **ASTRAEUS-01** | WSL2 Ubuntu 24.04 Chrome 156 (`--use-gl=angle --use-angle=vulkan`) | **CPU Software Vulkan Rasterizer** | **Yes** | `ANGLE (Mesa, Vulkan 1.4.318 (llvmpipe (LLVM 20.1.2 256 bits)))`, Chrome `156.0.8078.47` | Yes (`true` in Mesa) | Reported by driver (CPU threads) | Yes (`llvmpipe` Vulkan CPU adapter) | Verified Linux headless fallback behavior (`1.13 FPS` Stage 1) |
| **ASTRAEUS-01** | WSL2 Ubuntu 24.04 Chrome 156 (`--enable-unsafe-swiftshader`) | **CPU Software GL Rasterizer** | **Yes** | `ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) 0xC0DE), driver 5.0.0)`, Chrome `156.0.8078.47` | **No** (`false`) | **No** (`false`) | Unavailable (software) | Verified fallback detection (`isSoftwareGl = true`, `0.52 FPS` Stage 1) |
| **ASTRAEUS-01** | WSL2 Ubuntu 24.04 Chrome 156 (`--use-angle=gl-egl`) | **Failed / Unavailable** | **Yes** (failed) | `wgl: null`, `gpu.adapter: null` | No | No | No | Confirms WSL2 Linux Chrome cannot expose native RTX 5060 Ti without Windows Chrome or D3D12 Vulkan interop |
| **ASTRAEUS-01** | Windows 11 Chrome Emulated Mobile (`390x844 DPR 3`, `844x390 DPR 2`, `mobile:true`) | **Viewport / Touch Emulation on Desktop GPU** | **Yes** | Executed on `RTX 5060 Ti` with `Emulation.setDeviceMetricsOverride` + touch enabled | Yes | Yes | Yes | Responsive/HUD/coarse-pointer behavior only; NOT physical mobile thermal or TBDR fill-rate telemetry |
| **ASTRAEUS-01** | Forced 2D Compatibility (`?renderer=2d`) | **Software Canvas2D Fallback** | **Yes** | Custom `SoftwareRenderer` painter-sort (`src/view.js`) | N/A | N/A | N/A | Last-resort non-WebGL fallback (`5.40 FPS` at 1080p) |
| **ATLAS-01** | Ubuntu 24.04 (`6.8.0-149-generic`, `i7-13700K`, `RTX 3090`) | **Physical Workstation GPU (Headless Browser Blocked)** | Hardware verified; browser **Blocked** | `NVIDIA GeForce RTX 3090` (`24576 MiB`, driver `580.178.04`), Playwright `chrome-headless-shell` present | Blocked today | Blocked today | Blocked today | Missing `libnspr4.so` and missing `render`/`video` supplementary groups for user `orion` on `/dev/dri/renderD128` |
| **HERMES-01** | Ubuntu 24.04 (`Ryzen 7 7840HS / Radeon 780M`, `25 GiB` RAM) | **Read-only Spec Inventory** | Specs read only | `AMD Phoenix1` integrated RDNA3 (`16` cores) | Not probed | Not probed | Not probed | Reserved pipeline/runtime node |
| **EDGE-01** | Ubuntu 24.04 (`Ryzen 9 7940HS / Radeon 780M`, `60 GiB` RAM) | **Read-only Spec Inventory (Hands-Off)** | Specs read only | `AMD Phoenix1` integrated RDNA3 (`16` cores) | Not probed | Not probed | Not probed | Hosts `ats-v3-live` control plane; strictly untouched for stress benchmarks |

## 2. Detailed Node Specifications

### 2.1 ASTRAEUS-01 (Primary Test Workstation)

- **Host CPU**: `Intel(R) Core(TM) Ultra 7 265` (`x86_64`, `18` vCPUs exposed in WSL2 with `54 MiB` L2, `30 MiB` L3; `hardwareConcurrency = 20` reported to Windows Chrome).
- **WSL2 Kernel / OS**: `Linux astraeus-01 6.18.58.1-microsoft-standard-WSL2`, `Ubuntu 24.04.4 LTS`, `98.2 GiB` RAM (`105,476,493,312 B`), `32 GiB` swap.
- **Node Toolchain**: `Node.js v22.22.0` (used for Vite build and Playwright/node test runner), `Vite v7.3.7`, `Three.js 0.170.0` (from bundle lock), `Blender 5.2.2 LTS` on Windows (`d13f752e3b9c`, build date `2026-09-15`).
- **Windows Host Display Adapters (DXGI + Chrome SystemInfo)**:
  1. `NVIDIA GeForce RTX 5060 Ti`: PCI Vendor `0x10DE` (`4318`), Device `0x2D04` (`11524`), `8151 MiB` total VRAM (`7891 MiB` DXGI usable), clocks sampled idle at `3090 MHz` graphics / `14001 MHz` memory / `5%` util (`16%` memory) via `nvidia-smi.exe`, `maxTextureSize = 16384`, `maxCubeMapTextureSize = 16384`, `maxRenderbufferSize = 16384`, `maxSamples = 8`, `maxTextureImageUnits = 16`, `maxVertexTextureImageUnits = 16`, `maxAnisotropy = 16`. Compressed formats supported: `WEBGL_compressed_texture_s3tc`, `s3tc_srgb`, `EXT_texture_compression_bptc` (BC7/BC6H used by KTX2!), `EXT_texture_compression_rgtc`. Not supported: ETC/ASTC/PVRTC (KTX2 transcodes UASTC to BC7 via `basis_transcoder.wasm`).
  2. `Intel(R) Graphics` (`DEV_7D67`, PCI Vendor `0x8086`, Device `0x7D67`, driver `32.0.101.9033`): `128 MiB` DXGI dedicated VRAM (`4 GiB` shared aperture), LUID `0,101316`, `maxTextureSize = 16384`, `maxSamples = 8`, full ANGLE D3D11 WebGL2 (`timerQuery = true`, `BC7`/`S3TC` hardware compression).
  3. `Microsoft Basic Render Driver` (`0x1414:0x008C`): CPU fallback adapter (`0 MiB`).

### 2.2 WSL2 vs Windows ANGLE Driver Notes (Important Methodology Finding)

- **ANGLE D3D11 (`vs_5_0 ps_5_0`) on Windows 11** routes WebGL2 `gl.linkProgram` and `gl.getProgramInfoLog` through Direct3D HLSL bytecode translation (FXC/D3DCompile). When Three.js leaves `renderer.debug.checkShaderErrors = true` (default), `gl.getProgramInfoLog()` forces synchronous worker/GPU-process completion on every newly compiled material variant. On D3D11 ANGLE, that costs `48.66%` to `71.22%` of total startup/compile CPU time and creates multi-second stalls even when `KHR_parallel_shader_compile` is advertised.
- **ANGLE Vulkan (`llvmpipe` / `SwiftShader`) on WSL2** has two hazards:
  1. `SwiftShader` disables `EXT_disjoint_timer_query_webgl2` and `KHR_parallel_shader_compile`, rendering at `0.52 FPS` even in `'low'` tier.
  2. Default WSL2 headless Chrome launches fallback rasterizers silently when Chromium flags omit Windows interop. Any Linux CI job targeting headless Chromium must distinguish software GL (`detectSoftwareRenderer`) rather than mistakenly asserting hardware GPU frame times.

### 2.3 ATLAS-01 GPU Compute Node (Verified Hardware + Exact Headless Blocker)

- **Specs verified over SSH**: `Intel Core i7-13700K` (`24` threads), `62.5 GiB` RAM, `NVIDIA GeForce RTX 3090` (`24576 MiB` VRAM, driver `580.178.04`, Ubuntu `24.04` kernel `6.8.0-149-generic`).
- **Why ATLAS-01 cannot run Chromium WebGL benchmarks today (2 verified blockers)**:
  1. `chrome-headless-shell` fails to load `libnspr4.so` (Chromium OS shared-library runtime deps via `playwright install-deps chromium` were never installed on ATLAS-01).
  2. User `orion` (`uid=1000`) lacks `render` and `video` supplementary groups (`groups=1000(orion),4(adm),...,113(docker),1001(evidence)`), which are required to open `/dev/dri/renderD128` (`crw-rw---- root:render`) for headless Vulkan/EGL acceleration.

### 2.4 Missing Physical Hardware Coverage (Explicitly Unverified)

- **Physical Mobile Devices (iOS Safari/Metal, Android Chrome/Mali or Adreno)**: NOT available in the estate during this audit. All mobile metrics on RTX 5060 Ti are **viewport/DPR/touch emulation only** and do NOT predict smartphone thermal throttling, tile-based deferred rendering (TBDR) MSAA resolve costs, or ETC2/ASTC KTX2 transcoding latency.
- **Physical Apple Silicon (macOS Metal / Unified Memory)**: NOT present in the estate.
- **Physical Mid-Range Desktop / AMD Discrete / NVIDIA RTX 3090 Linux EGL**: RTX 3090 headless browser execution on `ATLAS-01` is blocked as documented in Section 2.3; Intel `DEV_7D67` iGPU on `ASTRAEUS-01` serves as the sole verified non-discrete hardware GPU target.
