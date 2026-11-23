# Night Chopper: Afterlight - Phase 0 Baseline Summary

- **Revision**: `7888eb61a77068c2a54c932ab8377a852d2f757c`
- **Worktree**: `/home/orion/.worktrees/codex/nc-wp00-persistence-baseline`
- **Machine-readable ledger**: [`baseline-metrics.json`](./baseline-metrics.json)
- **Viewport**: `1280×720` (`deviceScaleFactor: 1`)

---

## 1. Production Build (`npm run build`)

- **Vite**: `v7.3.7` (`143` modules transformed)
- **Vite build duration**: `3.97s` (wall `4.74s`)
- **Total `dist/` size**: `16,445,973` bytes (`340` files)
- **Bundle assets** (`> 800 kB` chunk warning triggered):
  - `dist/assets/index-C0DjVO8O.js`: `1,893,051` bytes raw · `626,268` bytes gzip (`zlib.gzipSync` default / Vite `626.27 kB`; `gzip -c`: `623,826` bytes)
  - `dist/assets/index-CReRoSrt.css`: `110,367` bytes raw · `23,582` bytes gzip (`zlib.gzipSync` default / Vite `23.58 kB`; `gzip -c`: `23,651` bytes)
  - `dist/index.html`: `19,583` bytes raw (`6.05 kB` gzip)

## 2. Automated Tests

| Suite | Runtime | Result | Notes |
| --- | --- | --- | --- |
| `npm test` | Node `v22.22.0` | **494 / 494 pass** (`0` fail, `11,523.49 ms`) | Green baseline on target Node 22 |
| `node --test tests/*.test.mjs` | Node `v24.22.1` | **492 / 494 pass**, **2 fail** (`11,407.04 ms`) | Fails SHA-256 golden hash checks in `tests/citadel-landscape.test.mjs:21` and `tests/ember-horizon.test.mjs:14` under Node 24 |
| `node tests/campaign-smoke.mjs` | Node `v22.22.0` | **20 / 20 runs pass** (exit `0`) | Helicopter + Airplane across all 10 stages (`75` rescues & `1` boss kill per stage; `lives: 3`) |

## 3. Live Browser & Hardware GPU Baseline

- **Hardware WebGL2 (Windows Chrome `157.0.8103.80` headless via isolated `--user-data-dir`)**:
  - `UNMASKED_VENDOR_WEBGL`: `Google Inc. (NVIDIA)`
  - `UNMASKED_RENDERER_WEBGL`: `ANGLE (NVIDIA, NVIDIA GeForce RTX 5060 Ti (0x00002D04) Direct3D11 vs_5_0 ps_5_0, D3D11)`
  - `EXT_disjoint_timer_query_webgl2`: `true` · Compatibility fallback: `false`
- **Linux Chrome (`156.0.8078.47` with `--use-gl=angle --use-angle=vulkan`)**:
  - `UNMASKED_RENDERER_WEBGL`: `ANGLE (Mesa, Vulkan 1.4.318 (llvmpipe (LLVM 20.1.2 256 bits) (0x00000000)), llvmpipe)` (software fallback; physical GPU unreachable from WSL Linux Chrome)

## 4. Startup Timing & Runtime Profiling

> **Note on `renderer.info`**: With `EffectComposer` active (`autoReset = true`), `renderer.info.render` resets on each pass, so a bare post-frame snapshot reads only `OutputPass` (`1` call). Tables below report both the **main perspective `RenderPass`** (`mainCalls` / `mainTriangles`, including shadow passes) and **all `EffectComposer` passes summed** (`totalCalls`).

- **Cold Load (`http://127.0.0.1:4173/`, un-instrumented)**:
  - `domInteractive`: `31.8 ms` · `domContentLoaded`: `899.1 ms`
  - Network fetch for `index-C0DjVO8O.js` (`626.57 kB` transfer): `145.6 ms` (`59` resources total, all fetches `<= 145.6 ms`)
  - **`#menu` visible**: `20,760.6 ms` (`loadEventEnd`: `20,887.0 ms`): ~19.8s synchronous main-thread Harbor world build, PMREM generation, postprocessing setup, and D3D11 shader compilation before menu becomes interactive.
- **Hangar (`1280×720`)**: `484` main calls (`503` total across `21` passes), `729,246` main triangles, `158` programs, `149` geometries, `123` textures.
  - Layout observation at `1280×720`: `#launch` ("FLY LEVEL 1") and mission card bottom sit below the fold with a right-side scrollbar.

### Scenario Profiling (Windows Chrome · RTX 5060 Ti · `1280×720` High)

| Scenario | Source | FPS | Frame P50 / P95 / P99 (ms) | Render CPU P50 / P95 (ms) | GPU P50 / P95 (ms) | Main Calls P50 / P95 | Main Tris P50 | Programs / Geo / Tex |
| --- | --- | ---: | --- | --- | --- | --- | ---: | --- |
| **Quiet Flight (Stage 1)** | Live prod (`8.01s`, `478` frames) | `59.71` | `17.2 / 21.2 / 22.2` | `8.0 / 12.2` | `2.71 / 4.71` | `573 / 576` | `733,243` | `177 / 266 / 134` |
| **Live Combat (Stage 1)** | Live prod (`8.75s`, `423` frames) | `48.36` | `17.1 / 21.5 / 46.2` (`max 685.0`) | `6.8 / 15.1` (`max 1349.7`) | `3.19 / 5.43` | `404 / 922` | `705,454` | `187 / 277 / 154` |
| **Boss Stress (Stage 1)** | `dev/gpu-review.html` | `0.1` *(crashed)* | `16.6` (`1` frame) | `9019.2` (`1` frame) | N/A | `566` | `746,077` | `152 / 358 / 185` |
| **Boss Stress (Stage 8)** | `dev/gpu-review.html` (`10.02s`, `511` frames) | `50.97` | `16.7 / 16.8 / 16.8` (`max 10,483.2`) | `8.8 / 10.5` | `6.79 / 601.05*` | `233 / 259` | `213,984` | `176 / 415 / 198` |
| **Boss Stress (Stage 10)** | `dev/gpu-review.html` (`10.01s`, `557` frames) | `55.62` | `16.7 / 16.8 / 16.8` (`max 2,799.9`) | `8.3 / 10.5` | `5.94 / 8.31` | `229 / 274` | `197,468` | `179 / 521 / 234` |

*\*Stage 8 GPU P95 includes one `601.05 ms` initial shader/asset compile query.*

### Per-Stage Live Mission Captures (`1280×720` High, `0` Exceptions)

| Capture | Stage | Main Calls (Total) | Main Triangles | Programs | Geometries | Textures |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| `hangar.png` | Menu / Harbor | `484` (`503`) | `729,246` | `158` | `149` | `123` |
| `stage-1-harbor.png` | 1 · Harbor Lights | `607` (`626`) | `587,602` | `223` | `307` | `154` |
| `stage-3-afterlight.png` | 3 · Afterlight | `239` (`258`) | `199,745` | `130` | `264` | `133` |
| `stage-4-ember.png` | 4 · Ember Ridge | `197` (`216`) | `205,564` | `127` | `242` | `139` |
| `stage-5-frostline.png` | 5 · Frostline | `605` (`624`) | `755,003` | `133` | `273` | `154` |
| `stage-7-rain.png` | 7 · Rainfall Basin | `660` (`679`) | `701,977` | `137` | `315` | `154` |
| `stage-8-wildfire.png` | 8 · Wildfire Reach | `222` (`241`) | `217,202` | `131` | `294` | `143` |
| `stage-10-caldera.png` | 10 · Stormbreak Caldera | `227` (`246`) | `195,005` | `134` | `325` | `143` |

## 5. Subsystems & Baseline Defects Found

1. **WebGL Context-Loss Recovery (`PASS`)**: On an un-instrumented production page, `WEBGL_lose_context.loseContext()` shows `#fatal` ("Graphics paused.") and drops audio RMS to `0`; `restoreContext()` hides `#fatal`, shows the paused mission dialog (`Harbor Lights`), emits **`0` WebGL/browser log errors** and **`0` console errors**, and resuming advances flight. *(Note: external telemetry hooks holding pre-loss timer-query handles across loss trigger `0x502` on first restored draw.)*
2. **`localStorage` Save/Restore & Backup Recovery (`PASS`)**: Writes `night-chopper-afterlight-3d-v1` (`1,063` bytes) and `night-chopper-afterlight-3d-v1-backup` (`1,065` bytes). `kyrie` + `airplane` survived page reload (`aria-pressed="true"`). Corrupting the primary key before startup recovered from `-backup` and surfaced `#storage-note[data-state="recovered"]` (`"Your last good save was recovered. Back up progress in Settings."`).
3. **Audio Unlock & Analyser (`PASS`)**: `0` `AudioContext` instances before gesture; unlocks to `1` running `48 kHz` context on `#launch` → fly (`RMS: 0.092275`), drops to `0` on mute (`M`), restores to `0.094447` on unmute (`M`), and drops to `0` on pause (`Escape`) and context loss.
4. **Baseline Defects Documented (not modified in Phase 0)**:
   - **`dev/gpu-review.html` missing `.flight-alerts`**: `src/interceptor-visual.js:54` calls `alerts.getBoundingClientRect()` where `alerts` is `null` in `dev/gpu-review.html`, throwing `154` uncaught `TypeError`s and stalling Stage 1 boss stress (`0.1 FPS`).
   - **Cold startup main-thread stall**: ~`19.8s` synchronous block between `domContentLoaded` (`899.1 ms`) and `#menu` visible (`20.76s`).
   - **Shader/VFX first-use hitches**: Combat `max` frame time spiked to `685.0 ms` (`P99: 46.2 ms`); `dev/gpu-review.html` Stage 8/10 hit `10.48s` / `2.80s` max compile pauses; reused `gpuReview.configure` cycles grew `memory.geometries` (`200 → 328 → 521`).
   - `OBJECTIVE`: `Hover above the rescue beacon` -> HUD top strip (`#rescue-strip`) crowds 6+ pills across `1280x720`.
  - **`dev/gpu-review.html` Stage 1 crash (`0.1 FPS`, `154` TypeErrors)**: `src/interceptor-visual.js:54` assumes `.flight-alerts` exists (`dev/gpu-review.html` omits it).
  - **1280x720 Hangar fold**: Primary `#launch` button sits below the fold (`y > 720px`) requiring scroll.
   - **Node 24 determinism drift**: `tests/citadel-landscape.test.mjs` and `tests/ember-horizon.test.mjs` fail SHA-256 golden checks under Node `v24.22.1`.
