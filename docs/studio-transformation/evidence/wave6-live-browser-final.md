# Wave 6 Final Layer 3 & Layer 4 Built-Artifact and Live Browser Acceptance Evidence

## Provenance & GPU Backend Separation (Section 11)

- **Game Version / Commit**: `v7.0.0` @ `0258846ac66e99744bfd1e28c2559ba22fa3fd70` (`codex/nc-studio-qa`)
- **Node Runtime**: `v22.22.0`
- **Built `dist/` Footprint**: `494` files, `54.96 MiB` total (`JS gzip: 824.29 KiB`, `CSS gzip: 26.06 KiB`, `KTX2: 36.82 MiB`, `WebP: 2.96 MiB`, `GLB: 9.97 MiB`, `Audio: 1.37 MiB`)
- **Hardware Discrete GPU Backend**: `hardware_discrete_gpu` - `ANGLE (NVIDIA, NVIDIA GeForce RTX 5060 Ti (0x00002D04) Direct3D11 vs_5_0 ps_5_0, D3D11)` (`N/A`)
- **Hardware Integrated GPU Backend**: `hardware_integrated_gpu` - `ANGLE (Intel, Intel(R) Graphics (0x00007D67) Direct3D11 vs_5_0 ps_5_0, D3D11)`
- **Software WebGL Backend (Never Conflated with Hardware GPU)**: `software_webgl_swiftshader` - `ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)` (`N/A`)
- **Canvas2D Compatibility Fallback (`?renderer=2d`)**: `canvas2d_fallback` (`pass=true`, `webglContexts=0`, `pctNonBlack=100%`, `timer: 00:00 -> 00:02`)
- **Overall Gate Status**: **FAIL (BLOCKED ON SRC/MAIN.JS:1883 NEGATIVE-DT LAUNCH REGRESSION)** (`2` live-browser/artifact/audio defects remaining)

---

## 1. 10-Stage Live Hardware-GPU Captures (`1280x720`, `dist/`, `RTX 5060 Ti`)

- **Hangar Boot**: `menuVisibleMs=207.2 ms`, `deckReadyMs=2349.8 ms`
- **WebGL Exceptions / Errors Across 10 Stages**: `0`

| Stage | Mission | Biome | p50 Frame | p95 Frame | Mean Lum | p95/p05 DR | Clipped White | Crushed Black | `dHash64` |
| :---: | :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| `1` | Harbor Lights | `harbor` | `624.6 ms` | `1561.8 ms` | `0.3969` | `3.2x` | `0%` | `0%` | `c8696d51d1cbc7c5` |
| `2` | Neon Crossing | `canal` | `31 ms` | `31 ms` | `0.461` | `3.54x` | `0.04%` | `0%` | `0f6565e6e3e38399` |
| `3` | Afterlight | `islands` | `3874.9 ms` | `23750.3 ms` | `0.4182` | `5.59x` | `0%` | `2.15%` | `cce9699386f66deb` |
| `4` | Ember Ridge | `canyon` | `3624.2 ms` | `13975.2 ms` | `0.5026` | `3.88x` | `0%` | `0.29%` | `c5cf4ecffdc561c1` |
| `5` | Frostline | `snow` | `4845 ms` | `11750.8 ms` | `0.4562` | `4.76x` | `0%` | `2.19%` | `c8d2ccae8e27f3d1` |
| `6` | Dawn Citadel | `citadel` | `500 ms` | `1812.2 ms` | `0.5195` | `2.27x` | `0.01%` | `0.18%` | `c5f7e567eded6571` |
| `7` | Rainfall Basin | `rain` | `2781.5 ms` | `11502 ms` | `0.4472` | `3.93x` | `0%` | `2%` | `cdd5c747175fd71f` |
| `8` | Wildfire Reach | `wildfire` | `500.1 ms` | `10593.9 ms` | `0.5041` | `2.09x` | `0%` | `0%` | `4d1902064c0c5f5f` |
| `9` | Polar Crown | `glacier` | `188.1 ms` | `11968.9 ms` | `0.6058` | `1.99x` | `0%` | `0%` | `c5f5bcf5daa46f4f` |
| `10` | Stormbreak Caldera | `volcano` | `3530.8 ms` | `10435.4 ms` | `0.4883` | `2.37x` | `0%` | `0%` | `c04010111d347bf9` |

### 1B. Physical Integrated GPU Spot-Check (`1280x720`, `dist/`, `Intel(R) Graphics 0x7D67` via `--use-adapter-luid=0,101316`)

- **Hardware Integrated GPU Backend**: `hardware_integrated_gpu` - `ANGLE (Intel, Intel(R) Graphics (0x00007D67) Direct3D11 vs_5_0 ps_5_0, D3D11)` (vendor: `Google Inc. (Intel)`)
- **WebGL Exceptions / Errors**: `0`

| Stage | Mission | Biome | p50 Frame | p95 Frame | Mean Lum | p95/p05 DR | `dHash64` |
| :---: | :--- | :--- | :---: | :---: | :---: | :---: | :--- |
| `1` | Harbor Lights | `harbor` | `31.6 ms` | `21062.7 ms` | `0.445` | `4.71x` | `4c4447563e7ce7f1` |
| `5` | Frostline | `snow` | `9844.6 ms` | `9844.6 ms` | `0.517` | `2.22x` | `490bc85add2edde5` |
| `9` | Polar Crown | `glacier` | `4469 ms` | `5530.9 ms` | `0.5803` | `2.72x` | `435637feeee4c393` |

---

## 2. Section 9 `?highEffects=1` Post-Processing & SwiftShader Verification

- **Built `dist/?highEffects=1` Gate Check**: `evaluatedOnBuiltDist=true`, `highEffectsGatedToDevOnly=false`, `dist` dHash distance=`27` (`GFX-042`).
- **SwiftShader `?highEffects=1` Active Post-Stack (`GFX-036`)**: dHash Hamming distance=`27/64`, scanline row-oscillation multiplier=`4.9x` (gate `<= 1.35x`), `glErrors=0`, clipped white=`0% -> 0%`.

---

## 3. HUD Occupancy, Safe-Area & Mobile Touch Hit-Targets (`>= 44x44 px`)

- **Desktop `1280x720` HUD Union Occupancy**: `15.35%` (budget `<= 16.0%`, `9` visible HUD cards)
- **`mobile_landscape_844x390`**: HUD+Touch union=`27.09%` (budget `<= 28.0%`), missing=`[]`, undersized(<44px)=`[]`, out-of-viewport=`[]`, overlaps=`[]`
- **`mobile_portrait_390x844`**: HUD+Touch union=`24.76%` (budget `<= 28.0%`), missing=`[]`, undersized(<44px)=`[]`, out-of-viewport=`[]`, overlaps=`[]`

---

## 4. Section 10 Live WebAudio PCM & Event Coverage Telemetry

- **Pre-Gesture Invariant**: `audioContexts=0`, `preGestureAudioFetches=0`
- **Active Stage 1 Combat Burst PCM**: `sampleRate=44100 Hz`, `rms=-23.48 dBFS`, `peak=-6.13 dBFS`, `clippedSamples=0`, `dcOffset=(-0.001861, -0.001951)`, `compressorsCreated=2`
- **Mute / Unmute / Pause RMS**: muted=`-120 dBFS`, unmuted=`-25.24 dBFS`, paused=`-116.86 dBFS`
- **Emitted Gameplay Event Coverage**: `145/145` wired to audio, `0` documented visual-only, `0` unhandled (`SND-002`)
- **Mock-WebAudio Runtime Graph Probe**: `rotorBus -> ambienceBus`=`false` (`SND-001`), master brickwall limiter=`true` (`SND-008`), paused `endlessDraft` nodes=`8` (`SND-003`), near-field `<2m` uses 3D `PannerNode`=`false` (`SND-007`)

---

## Remaining Live-Browser & Audio Defect Signatures

1. `GFX-036:swiftshader_highEffects_post_stack_artifact(dHashDist=27,rowOscRatio=4.9x,glErrors=0,clippedWhite=0%->0%)`
2. `PERF-NEG-DT:hardware_gpu_launch_negative_dt_emp_scanlines(stages=1,2,3,4,5,6,7,8,9,10,maxStripeRatio=4.525)`
