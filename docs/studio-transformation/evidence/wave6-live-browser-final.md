# Wave 6 Final Layer 3 & Layer 4 Built-Artifact and Live Browser Acceptance Evidence

## Provenance & GPU Backend Separation (Section 11)

- **Game Version / Commit**: `v7.0.0` @ `d40d5de3b2b57e6a7e9820a11c4c639fdfdf9c02` (`codex/nc-studio-qa`)
- **Node Runtime**: `v22.22.0`
- **Built `dist/` Footprint**: `494` files, `54.96 MiB` total (`JS gzip: 824.31 KiB`, `CSS gzip: 26.06 KiB`, `KTX2: 36.82 MiB`, `WebP: 2.96 MiB`, `GLB: 9.97 MiB`, `Audio: 1.37 MiB`)
- **Hardware Discrete GPU Backend**: `hardware_discrete_gpu` - `ANGLE (NVIDIA, NVIDIA GeForce RTX 5060 Ti (0x00002D04) Direct3D11 vs_5_0 ps_5_0, D3D11)` (`N/A`)
- **Hardware Integrated GPU Backend**: `hardware_integrated_gpu` - `ANGLE (Intel, Intel(R) Graphics (0x00007D67) Direct3D11 vs_5_0 ps_5_0, D3D11)`
- **Software WebGL Backend (Never Conflated with Hardware GPU)**: `software_webgl_swiftshader` - `ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)` (`N/A`)
- **Canvas2D Compatibility Fallback (`?renderer=2d`)**: `canvas2d_fallback` (`pass=true`, `webglContexts=0`, `pctNonBlack=100%`, `timer: 00:00 -> 00:02`)
- **Overall Gate Status**: **PASS** (`0` live-browser/artifact/audio defects remaining)

---

## 1. 10-Stage Live Hardware-GPU Captures (`1280x720`, `dist/`, `RTX 5060 Ti`)

- **Hangar Boot**: `menuVisibleMs=90.9 ms`, `deckReadyMs=1466.8 ms`
- **WebGL Exceptions / Errors Across 10 Stages**: `0`

| Stage | Mission | Biome | p50 Frame | p95 Frame | Mean Lum | p95/p05 DR | Clipped White | Crushed Black | `dHash64` |
| :---: | :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| `1` | Harbor Lights | `harbor` | `906.3 ms` | `906.3 ms` | `0.3563` | `3.7x` | `0%` | `0.03%` | `c3683911434367e5` |
| `2` | Neon Crossing | `canal` | `32 ms` | `32 ms` | `0.3287` | `4.08x` | `0%` | `0%` | `c332220935cea666` |
| `3` | Afterlight | `islands` | `3843.5 ms` | `7781.3 ms` | `0.2839` | `67x` | `0%` | `10.76%` | `47e0495d312a6969` |
| `4` | Ember Ridge | `canyon` | `5124.1 ms` | `9719 ms` | `0.4283` | `3.57x` | `0%` | `0%` | `c7b91818192d2b27` |
| `5` | Frostline | `snow` | `3156.4 ms` | `3156.4 ms` | `0.448` | `2.83x` | `0.01%` | `0%` | `caead505b2ec5fe6` |
| `6` | Dawn Citadel | `citadel` | `1000.3 ms` | `1000.3 ms` | `0.4341` | `5.3x` | `0%` | `1.07%` | `c7cef6eeeaeafbed` |
| `7` | Rainfall Basin | `rain` | `1124.8 ms` | `8590.6 ms` | `0.3556` | `126.34x` | `0%` | `7.51%` | `4fb4051e296c54ee` |
| `8` | Wildfire Reach | `wildfire` | `4340.8 ms` | `8875 ms` | `0.445` | `2.05x` | `0%` | `0%` | `4d1d1206c686efef` |
| `9` | Polar Crown | `glacier` | `9468.6 ms` | `9468.6 ms` | `0.5454` | `2.33x` | `0%` | `0%` | `c6752daed296874b` |
| `10` | Stormbreak Caldera | `volcano` | `4218.7 ms` | `4218.7 ms` | `0.4766` | `2.3x` | `0%` | `0%` | `86aca2ae27ceb7eb` |

### 1B. Physical Integrated GPU Spot-Check (`1280x720`, `dist/`, `Intel(R) Graphics 0x7D67` via `--use-adapter-luid=0,101316`)

- **Hardware Integrated GPU Backend**: `hardware_integrated_gpu` - `ANGLE (Intel, Intel(R) Graphics (0x00007D67) Direct3D11 vs_5_0 ps_5_0, D3D11)` (vendor: `Google Inc. (Intel)`)
- **WebGL Exceptions / Errors**: `0`

| Stage | Mission | Biome | p50 Frame | p95 Frame | Mean Lum | p95/p05 DR | `dHash64` |
| :---: | :--- | :--- | :---: | :---: | :---: | :---: | :--- |
| `1` | Harbor Lights | `harbor` | `31.3 ms` | `3750.4 ms` | `0.3422` | `4.33x` | `c368391151cbc7cf` |
| `5` | Frostline | `snow` | `3687.6 ms` | `3687.6 ms` | `0.4481` | `2.83x` | `caead505b2ec5fe6` |
| `9` | Polar Crown | `glacier` | `4652.6 ms` | `4652.6 ms` | `0.5453` | `2.34x` | `c6752daed296874b` |

---

## 2. Section 9 `?highEffects=1` Post-Processing & SwiftShader Verification

- **Built `dist/?highEffects=1` Gate Check**: `evaluatedOnBuiltDist=true`, `highEffectsGatedToDevOnly=false`, `dist` dHash distance=`14` (`GFX-042`).
- **SwiftShader `?highEffects=1` Active Post-Stack (`GFX-036`)**: dHash Hamming distance=`14/64`, scanline row-oscillation multiplier=`0.97x` (gate `<= 1.35x`), `glErrors=0`, clipped white=`0.02% -> 0%`.

---

## 3. HUD Occupancy, Safe-Area & Mobile Touch Hit-Targets (`>= 44x44 px`)

- **Desktop `1280x720` HUD Union Occupancy**: `15.35%` (budget `<= 16.0%`, `8` visible HUD cards)
- **`mobile_landscape_844x390`**: HUD+Touch union=`27.09%` (budget `<= 28.0%`), missing=`[]`, undersized(<44px)=`[]`, out-of-viewport=`[]`, overlaps=`[]`
- **`mobile_portrait_390x844`**: HUD+Touch union=`24.76%` (budget `<= 28.0%`), missing=`[]`, undersized(<44px)=`[]`, out-of-viewport=`[]`, overlaps=`[]`

---

## 4. Section 10 Live WebAudio PCM & Event Coverage Telemetry

- **Pre-Gesture Invariant**: `audioContexts=0`, `preGestureAudioFetches=0`
- **Active Stage 1 Combat Burst PCM**: `sampleRate=44100 Hz`, `rms=-18.21 dBFS`, `peak=-3.21 dBFS`, `clippedSamples=0`, `dcOffset=(-0.001509, -0.001074)`, `compressorsCreated=2`
- **Mute / Unmute / Pause RMS**: muted=`-120 dBFS`, unmuted=`-24.98 dBFS`, paused=`-91.58 dBFS`
- **Emitted Gameplay Event Coverage**: `145/145` wired to audio, `0` documented visual-only, `0` unhandled (`SND-002`)
- **Mock-WebAudio Runtime Graph Probe**: `rotorBus -> ambienceBus`=`false` (`SND-001`), master brickwall limiter=`true` (`SND-008`), paused `endlessDraft` nodes=`8` (`SND-003`), near-field `<2m` uses 3D `PannerNode`=`false` (`SND-007`)

---

## Remaining Live-Browser & Audio Defect Signatures

- `0` defects remaining (`0 / 15` Wave 0 live-browser/artifact/audio baseline defects reproduced on integrated candidate).
