# Deliverable 11: Cross-Device Scalability Proposal

Night Chopper currently ships 4 named presets in [`src/render-quality.js`](file:///home/orion/.worktrees/codex/nc-perf-audit-20261125/src/render-quality.js) (`high`, `medium`, `reduced`, `low`), yet runtime auto-selection suffers from binary extremes and coarse-pointer misclassification. This document synthesizes verified multi-device scaling data into an improved **5-tier scalability architecture** plus **bidirectional adaptive scaling** that preserves the game's atmospheric identity on every hardware class.

---

## 1. Empirical Hardware & Resolution Scaling Observations

All values below are directly measured (`RTX 5060 Ti` discrete, `Intel DEV_7D67` physical integrated GPU, and `ASTRAEUS` WSL2 software backends); emulated mobile Chrome viewports on RTX 5060 Ti are explicitly marked as **Emulated** (not physical phone GPU/thermal data).

| Hardware / Config | Verification Class | Stage 1 FPS (Avg / 1% Low) | Stage 7 FPS (Avg / 1% Low) | Stage 7 GPU p50 / p95 (ms) | Stage 7 Est VRAM (MiB) | Bottleneck Classification |
| --- | --- | --- | --- | --- | --- | --- |
| **RTX 5060 Ti (`1080p High`, DPR 1)** | **Physical Desktop Discrete** | `116.23 / 41.96` | `56.73 / 7.59` | `8.29 / 15.71` | `519.3` | Shader compile spikes (`getProgramInfoLog`) + CPU draw submission (`618` draws) |
| **RTX 5060 Ti (`1080p Low`, DPR 1)** | **Physical Desktop Discrete** | `115.09 / 34.33` | `157.06 / 70.12` | `4.06 / 6.45` | `139.5` | Very light load (`288` draws, no CSM/MSAA/post) |
| **RTX 5060 Ti (`1080p DPR 1.7`, `High`)** | **Physical HiDPI Discrete** | N/A | `64.96 / 3.88` | `7.91 / 118.95` | **`1,021.1`** | MSAA 4x dual `HalfFloat` `EffectComposer` + depth renderbuffers exceed `1 GiB` |
| **RTX 5060 Ti (`1440p High`, DPR 1)** | **Physical QHD Discrete** | `73.59 / 7.02` | `118.75 / 45.68` | `6.73 / 12.37` | `726.1` | Comfortable GPU fill rate when DPR is clamped to 1.0 |
| **RTX 5060 Ti (`1440p DPR 1.7`, `High`)** | **Physical HiDPI Collapse** | N/A | **`6.42 / 2.34`** | **`1,220.1 / 1,220.1`** | Collapse (`8 GiB` thrash) | **`4352x2448` x 4x MSAA RGBA16F + depth** saturates `8 GiB` VRAM & memory bandwidth |
| **Intel `DEV_7D67` (`720p High`)** | **Physical Integrated GPU** | `26.14 / 2.50` | `27.84 / 3.44` | `26.27 / 83.09` | `372.9` | Memory bandwidth & fill-rate bound (`MSAA 4x + half-res GTAO + 3x2048 CSM + 60Hz water`) |
| **Intel `DEV_7D67` (`1080p High`)** | **Physical Integrated GPU** | **`22.08 / 2.08`** | **`24.25 / 1.69`** | `39.53 / 176.73` | `536.3` | Unplayable in `High` (~40 ms/frame GPU time) |
| **Intel `DEV_7D67` (`720p Low`)** | **Physical Integrated GPU** | `78.68 / 6.68` | **`86.43 / 12.32`** | `3.66 / 29.19` | `139.7` | Easily hits `>80 FPS` once MSAA/shadows/post are trimmed |
| **Emulated Mobile Landscape (`844x390 DPR 2`, `Auto->Low`)** | **Emulated (on RTX 5060 Ti)** | N/A | `135.58 / 73.47` | `2.74 / 5.31` | `139.6` | Layout/HUD/input verification only; NOT real phone thermal/TBDR throughput |
| **Emulated Mobile Portrait (`390x844 DPR 3`, `Auto`)** | **Emulated (on RTX 5060 Ti)** | `16.33 / 5.47` (`draws=0`, 7 errs) | `27.70 / 3.02` (`High` forced) | N/A | N/A | Portrait init + headless canvas resize bug (`diag-anomalies.json`) |
| **WSL2 `llvmpipe` / `SwiftShader` (`720p`)** | **Software CPU Rasterizer** | `1.13` / `0.52` | N/A | N/A | `125 - 173` | CPU software triangle/fragment rasterization |
| **Canvas2D `?renderer=2d` (`1080p`)** | **Software 2D Painter** | **`5.40 / 2.83`** | N/A | N/A | `0` (`heap 46.8`) | Main-thread Canvas2D polygon fill (`150 ms` CPU p50) |

---

## 2. Critical Defects in Current Tier Detection & `AdaptiveQuality`

1. **`(pointer:coarse)` Penalty (`src/view.js:774`)**: `settings.quality === 'auto' && matchMedia('(pointer:coarse)').matches` hard-forces every coarse-pointer device straight to `'low'`, stripping shadows, bloom, multi-lights, PBR AO, and reflections even on touchscreen Windows/Mac laptops (`Surface`, touchscreen ultrabooks) or flagship iPads with Apple M-series GPUs. **Fix**: check `(pointer:coarse) && (hover:none)` PLUS WebGL `WEBGL_debug_renderer_info` / screen DPR-pixel heuristic or start at `Balanced`/`Performance` and let measured frame time decide.
2. **One-Way Ratchet Lock-In (`src/adaptive-quality.js:1-26`)**: `AdaptiveQuality` ONLY steps downward (`high -> medium -> reduced -> low`) and **never upgrades back up**. Worse, it treats transient async shader compilation spikes (`t = 2 - 6s`) as sustained GPU slowness, permanently downgrading an RTX 5060 Ti user into `reduced`/`low` for the remainder of the session! **Fix**: Ignore frames with shader compiles/long startup windows (`t < 4s` or `compileCount > 0`), sample rolling `p75` frame time over `120` frames, and allow step-back-up with 10s upgrade hysteresis + hard user-override lock.
3. **Unsafe `pixelRatio: 1.7` on QHD/4K Displays**: Multiplying `2560x1440` by `dpr = 1.7` (`4352x2448` internal buffers with MSAA 4x RGBA16F) destroys an 8 GiB desktop GPU (`6.42 FPS`). Internal scene pixel budget must enforce a **total internal pixel cap** (`<= 2.5M - 3.7M` pixels, e.g., `~2560x1440` max internal resolution regardless of OS scale factor `1.5x / 1.75x / 2.0x`), keeping crisp native-DPR HTML HUD typography!

---

## 3. Proposed 5-Tier Scalability Matrix (Preserving Visual Identity)

Unlike the binary cliff between today's `HIGH` (`40 ms` iGPU, unplayable) and `LOW` (`3.7 ms` iGPU, flat lighting/no reflections), the proposed 5-tier structure uses modern cheap replacements (SMAA instead of MSAA 4x, baked planar/reduced-Hz reflections, half-res shadow/water budgets, and dynamic render scale):

| Tier | Target Hardware Class | Target FPS & Pacing | Max Internal Pixels / Scale | Anti-Aliasing | Shadows (`CSM`) | Water Reflection | Post-Processing (`DepthAo` / `Contact` / `Bloom`) | Multi-Lights & Particles |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **1. Cinematic / Ultra** | Discrete RTX 4060+ / M2 Pro+ / QHD+ | `>= 90 FPS` (`1% >= 60`) | Up to `3.69M` px (`1440p` cap, DPR <= `1.35`) | `MSAA 4x` on `RT1` ONLY (`RT2` `samples=0`) | `3` cascades @ `2048` | `512px @ 30 Hz` (culled pass) | `Half-res` GTAO + ContactShadow + Bloom + Grade | `32` dynamic lights, `100%` particles |
| **2. High** | Mid/Mainstream Discrete (RTX 3060/5060 Ti @ 1080p) | `>= 90 FPS` (`1% >= 60`) | Up to `2.07M` px (`1080p` cap, DPR <= `1.2`) | `SMAA` (or `MSAA 2x` `RT1`) | `3` cascades @ `1536` or `2048` | `512px @ 30 Hz` (culled pass) | `Half-res` GTAO (8-tap) + Contact + Bloom + Grade | `32` lights, `100%` particles |
| **3. Balanced** *(Replaces iGPU wall)* | Intel Arc/Iris `DEV_7D67`, AMD `780M`, Apple M1/M2 Air | **`>= 60 FPS`** (`720p-1080p`) | Up to `1.38M` px (`900p` cap, dynamic `0.75-1.0x`) | `SMAA` (`samples = 0`) | `2` cascades @ `1024` | `256px @ 15 Hz` (env sky+buildings only) | `Bloom` + `FilmGrade` (skip half-res GTAO pass!) | `16` lights, `75%` particles |
| **4. Performance** | Entry laptops, Flagship Mobile (`Unverified thermal`) | `>= 45-60 FPS` (`720p`) | Up to `0.92M` px (`720p` cap, DPR `<= 1.0`) | Native FXAA / off (`samples = 0`) | Single directional `1024` shadow (no CSM) | Procedural sky/Fresnel shader (0 offscreen draws) | Lightweight `FilmGrade` + additive emissive glow (no bloom pyramid) | `8` lights, `50%` particles (`3-tap` static VFX frame) |
| **5. Low-Power / Mobile** | Budget Mobile (`Unverified`), Thermal Throttled, Battery Saver | `>= 30-45 FPS` | Dynamic `0.65 - 0.85x` (`<= 720p`) | Off | Baked / blob drop shadow (`sun.castShadow = false`) | Procedural sky fallback | Direct `WebGLRenderer` output (no `EffectComposer`, ACES/AgX inline) | `4` lights, `35%` particles |

*Calibration Note*: Tiers `1 - 3` sit on verified RTX 5060 Ti (`5.6 - 10.4 ms`) and Intel `DEV_7D67` (`3.7 - 26.3 ms`) hardware numbers; Tiers `4 - 5` mobile thermal targets (`>= 30-60 FPS`) remain **Calculated Hypotheses until tested on physical iOS/Android hardware**.
