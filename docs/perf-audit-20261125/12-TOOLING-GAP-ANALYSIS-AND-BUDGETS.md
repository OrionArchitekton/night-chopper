# Deliverables 13 and 14: Performance Tooling Gap Analysis, Performance Budgets, and CI Gates

## Deliverable 13: Performance Tooling and Orion Infrastructure Audit

### 1. Verified Tool Availability Across Orion Estate

All binary probes ran on 2026-11-25 against **ASTRAEUS-01** (`WSL2` + Windows 11 host) and **ATLAS-01** (`data/hardware-inventory.json`):

| Tool / Capability | Status on Estate | Location / Version | License | Cost | Role & Assessment |
| --- | --- | --- | --- | --- | --- |
| **Node.js & `node:test`** | **Available** | `/home/orion/.nvm/versions/node/v22.22.0/bin/node` | MIT | Free | Runs all `604` headless unit tests (`11 - 17s`) |
| **Windows Chrome + CDP** | **Available (HW GPU)** | `Chrome 157.0.8103.80` (RTX 5060 Ti & Intel `DEV_7D67`) | Proprietary Freeware | Free | Authoritative hardware WebGL2 (`EXT_disjoint_timer_query_webgl2`), WebGPU, CDP `Profiler`, `HeapProfiler`, `LongTask` |
| **Playwright** | **Available** | `/home/orion/.local/bin/playwright` | Apache-2.0 | Free | Available for scripted Chromium harnesses (use Windows Chrome channel or headless-shell with GPU on desktop) |
| **Lighthouse CLI** | **Available (Win)** | `/mnt/c/Users/orion/AppData/Roaming/npm/lighthouse` | Apache-2.0 | Free | Bundle/PWA/FCP/LCP/TBT/transfer auditing against preview servers |
| **Blender LTS** | **Available (Win only)** | Windows `Blender 5.2.2 LTS` (`d13f752e3b9c`); Linux `MISSING` | GPL-3.0 | Free | Used by `dev/atlas_blender/` asset bake scripts; add CLI export/LOD validation hook |
| **FFmpeg** | **Available** | `/usr/bin/ffmpeg` | LGPL / GPL | Free | Can re-encode/verify `.ogg` Opus audio bitrates (`48 - 96 kbps`) & durations |
| **Gitleaks** | **Available** | `/home/orion/.local/bin/gitleaks` | MIT | Free | CI/local secret hygiene scanner |
| **Three.js Dev Overlay (`/dev/gpu-review.html`) & `src/perf-budget.js`** | **Available (In-Repo)** | `dev/gpu-review.html`, `src/perf-budget.js` | MIT (Three.js) | Free | Good hook structure, **BUG**: `renderer.info.render.triangles` reports `1` (final post-process quad) instead of full-frame `488k - 693k` tris |
| **`gltfpack` (`meshoptimizer`)** | **MISSING** | Install `npm i -D gltfpack` or OSS binary | MIT | Free | Needed to add `EXT_meshopt_compression`, merge redundant buffers, and eliminate `toNonIndexed()` bloat |
| **`ktx` / `toktx` (KTX-Software)** | **MISSING** | Khronos `KTX-Software` CLI release | Apache-2.0 | Free | Needed to encode `51` `gp01/tex/*.webp` and `59` `src/textures/*.webp` into mipmapped UASTC/ETC1S `.ktx2` |
| **Spector.js** | **MISSING** | `spectorjs` (`npm i -D` dev-only or Chrome Ext) | MIT | Free | Zero-cost WebGL2 draw-call / FBO state / uniform / texture visual inspector for shader & pass debugging |
| **RenderDoc** | **MISSING** | Linux/Win RenderDoc (`1.x`) | MIT | Free | GPU draw-level timing & bandwidth debugging on Windows D3D11 Chrome (`--disable-gpu-sandbox` dev flag only) |
| **ATLAS-01 RTX 3090 Headless Chrome** | **Blocked Today** | `chrome-headless-shell` present on `ATLAS-01` | Apache-2.0 | Free | Hardware GPU (`24 GiB` RTX 3090) sits unused for browser telemetry due to 2 missing OS prerequisites |

### 2. Actionable Remediation for Missing Estate Capabilities (Zero-Cost Only)

1. **Unblock `ATLAS-01` (`RTX 3090`, `24 GiB`) for Hardware-Accelerated Headless CI**:
   - Install Chromium shared libraries (`sudo npx playwright install-deps chromium` -> resolves `libnspr4.so` et al.).
   - Add service/operator user to DRI device groups (`sudo usermod -aG render,video orion`, re-login, verify `/dev/dri/renderD128` EGL/Vulkan probe returns NVIDIA RTX 3090 rather than `SwiftShader`/`llvmpipe`).
2. **Fix `/dev/gpu-review.html` Frame Telemetry**:
   - Wrap or sum `renderer.info.render` counters across every `EffectComposer` pass (`autoReset = false` + explicit `renderer.info.reset()` once at `rAF` start), AND surface `EXT_disjoint_timer_query_webgl2` per-pass GPU ms inside `/dev/gpu-review.html` rather than printing `devTris = 1`.
3. **Add Zero-Cost Build Tooling (`package.json` `devDependencies`)**:
   - `@gltf-transform/cli` + `meshoptimizer` (`gltfpack` MIT), `KTX-Software` (`ktx` Apache-2.0), `rollup-plugin-visualizer` (MIT, treemap chunk auditing), and `spectorjs` (MIT, dev-only inspection flag). Never introduce paid SaaS or API dependencies.

---

## Deliverable 14: Proposed Multi-Tier Performance Budgets, Creative Headroom, and CI Gates

### 1. Multi-Tier Runtime & Asset Performance Budgets

Baselines derive directly from verified desktop (`RTX 5060 Ti`) and integrated GPU (`Intel DEV_7D67`) hardware sweeps plus our Phase 4 Exp A & Exp B measurements. Mobile tiers (`Balanced Mobile` / `Low-Power`) are provisional targets pending physical device validation.

| Budget Metric | Ultra / Cinematic (Desktop Discrete, up to 1440p) | High (Mainstream Discrete, 1080p) | Balanced (Intel `DEV_7D67` / M1 / 780M iGPU, 720p-900p) | Performance / Mobile (Provisional Unverified Thermal) |
| --- | --- | --- | --- | --- |
| **Target Frame Rate** | `>= 90 FPS` (`1% low >= 60 FPS`) | `>= 90 FPS` (`1% low >= 60 FPS`) | **`>= 60 FPS`** (`1% low >= 45 FPS`) | `>= 45 - 60 FPS` (`1% low >= 30 FPS`) |
| **CPU Frame Budget (`p50` / `p95`)** | `<= 6.0 ms` / `<= 10.0 ms` | `<= 6.5 ms` / `<= 10.5 ms` | `<= 7.5 ms` / `<= 12.0 ms` | `<= 8.0 ms` / `<= 13.0 ms` |
| **Sim Tick Budget (`FlightGame.tick`)** | `<= 0.5 ms` (`<= 3%` of 16.6 ms) | `<= 0.5 ms` | `<= 0.7 ms` | `<= 0.9 ms` |
| **GPU Frame Budget (`p50` / `p95`)** | `<= 8.5 ms` / `<= 11.1 ms` | `<= 8.0 ms` / `<= 11.1 ms` | `<= 12.5 ms` / `<= 15.5 ms` | `<= 14.0 ms` / `<= 18.0 ms` |
| **Steady-State Compile Hitches (`t > 2s`)** | **`0` frames > 33.3 ms** (`checkShaderErrors=false` + `compileAsync`) | **`0` frames > 33.3 ms** | **`0` frames > 33.3 ms** | **`0` frames > 33.3 ms** |
| **Wrapped Draw Calls / Frame (`p50` / `p95`)** | `<= 450` / `<= 600` | `<= 400` / `<= 520` | `<= 250` / `<= 320` | `<= 150` / `<= 200` |
| **Full-Frame Triangles (`p50`)** | `<= 850k` | `<= 700k` | `<= 400k` | `<= 220k` |
| **Estimated WebGL VRAM Budget (Post-KTX2 All-Assets)** | `<= 550 MiB` (`1440p` capped!) | `<= 420 MiB` (`<= 1080p` DPR cap `1.2`) | `<= 260 MiB` | `<= 160 MiB` |
| **JS Heap Limit (Post-GC, End of 10-Stage Campaign)** | `<= 110 MiB` (`<= +20 MiB` drift across 10 maps) | `<= 110 MiB` | `<= 95 MiB` | `<= 80 MiB` |
| **Particle Budget (`vfx.js` active)** | `260` sprites / `150` smoke | `220` sprites / `120` smoke | `140` sprites / `80` smoke | `80` sprites / `45` smoke |
| **Audio Budget (`Web Audio`)** | `<= 12 MiB` decoded PCM (`<= 20` active voices) | `<= 12 MiB` (`<= 20` voices) | `<= 10 MiB` (`<= 16` voices) | `<= 8 MiB` (`<= 12` voices) |
| **Startup & Mission Load** | Menu `<= 50 ms`, Hangar GL `<= 500 ms` (remove `1200ms` delay), Launch-to-Play `<= 1,000 ms` | Same | Same | Launch-to-Play `<= 1,400 ms` |
| **Initial JS+WASM+CSS Network Transfer** | `<= 1.0 MiB` gzip (Menu+Play core, KTX2/GLBs streamed on demand) | Same | Same | Same |
| **Input-to-rAF-End Latency (`p95`)** | `<= 10 ms` | `<= 10 ms` | `<= 12 ms` | `<= 14 ms` |

---

### 2. Creative Headroom Unlocked by Proposed Optimizations (Evidence-Backed)

These optimizations expand creative capacity rather than cutting fidelity:

| Optimization Family | Resources Reclaimed (Verified / Est.) | Additional Creative Complexity Accommodated Safely |
| --- | --- | --- |
| **Exp A (`non-MSAA RT2` + Culled Layer Water Reflection + Cached Radar)** | **`-224.45 MiB`** VRAM at HiDPI, **`-18%` GPU time**, `-25+` draws/pass | Funds higher-res hero landmarks, rich rooftop neon/antennas (`+150k - 200k` tris on discrete High), and volumetric/emissive water sheen at zero net GPU cost |
| **Exp B (`checkShaderErrors=false` + CSM Dispose Listener + `compileAsync`)** | **`-132.37 MiB`** leaked heap, **`-78` listeners**, **`-53.5%` spike `cpuMax`** (`5s -> 0` mid-flight freezes) | Allows **multi-stage endless campaigns**, richer boss multi-phase shader transitions, and heavier dynamic prop upgrades without degradation or crashes |
| **All-Texture KTX2 UASTC + Remove `atlas/tex/*.webp` Duplication** | **`~250 - 300 MiB`** RGBA8 VRAM saved across `gp01` (`88 MiB`) + `src/` (`301 MiB`), **`-2.51 MiB`** dist payload | Lets Environment & Character artists ship **2K hero/boss PBR textures & crisp 6-way smoke/fire flipbooks** while cutting GPU memory footprint below current 1080p levels |
| **Spatial Grid (`N >= 24`) + Zero-Alloc Loop + Balanced iGPU Tier** | Cuts sim GC pauses, unlocks `40 ms -> <15 ms` iGPU frames | Enables **denser urban cityscapes (`100+` collidable blocks), larger enemy waves (`25+` concurrent units), and layered reactive Opus audio stems** seamlessly across laptops and desktops |

---

### 3. Automated Performance & Regression CI Gates

Enforce on every PR touching `src/`, `public/`, or `vite.config.js`:
1. **Asset Budget Gate (`node scripts/audit-assets.mjs --check`)**: Fail if raw JS > `2.4 MiB`, any new `gp01`/`src` texture > `512px` ships without `.ktx2`, any new GLB lacks `KHR_mesh_quantization`/`EXT_meshopt_compression`, or `public/atlas/tex/*.webp` duplicates persist post-migration.
2. **Unit & Contract Gate (`npm test`)**: Require `100%` pass (`604/604+`), including fixed-step trigger single-consumption test and `csm-shadows` material disposal verification.
3. **Browser Headless Benchmark & Lifecycle Gate (`ASTRAEUS-01` or `ATLAS-01` post-remediation)**:
   - Stage 1 & Stage 7 (`1080p High` DPR 1): assert `medianFps >= 90`, `1% low FPS >= 45` (rising to `>= 60` once `PERF-001` complete), `0` frames > `50 ms` after `t = 2s`.
   - 5-Stage Leak Sweep: assert post-GC JS heap delta `<= 35 MiB`, live WebGL texture delta `<= 15`, listener delta `<= 15` across stage returns, and `5/5` uninstrumented `WEBGL_lose_context` recovery.
