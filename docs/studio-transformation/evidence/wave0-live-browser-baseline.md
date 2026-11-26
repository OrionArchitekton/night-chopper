# Wave 0 Layer 3 & Layer 4 Built-Artifact and Live Browser Baseline Evidence

## Provenance & GPU Backend Separation (Section 11)

- **Game Version / Commit**: `v7.0.0` @ `3f323822adf29182e476543bd861e0d04cedd88d` (`codex/nc-studio-qa`)
- **Node Runtime**: `v22.22.0`
- **Built `dist/` Footprint**: `501` files, `23.67 MiB` total (`JS gzip: 696.3 KiB`, `CSS gzip: 24.27 KiB`, `KTX2: 6.77 MiB`, `WebP: 7.02 MiB`, `GLB: 6.12 MiB`, `Audio: 0.39 MiB`)
- **Hardware Discrete GPU Backend**: `hardware_discrete_gpu` - `ANGLE (NVIDIA, NVIDIA GeForce RTX 5060 Ti (0x00002D04) Direct3D11 vs_5_0 ps_5_0, D3D11)` (`N/A`)
- **Software WebGL Backend (Never Conflated with Hardware GPU)**: `software_webgl_swiftshader` - `ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)` (`N/A`)
- **Canvas2D Compatibility Fallback (`?renderer=2d`)**: `canvas2d_fallback` (`pass=true`, `webglContexts=0`, `pctNonBlack=100%`, `timer: 00:00 -> 00:01`)
- **Overall Gate Status on Unpatched Baseline**: **FAIL (EXPECTED ON UNPATCHED BASELINE)** (`15` live-browser/artifact/audio defects reproduced)

---

## 1. 10-Stage Live Hardware-GPU Baseline Captures (`1280x720`, `dist/`, `RTX 5060 Ti`)

- **Hangar Cold Boot**: `menuVisibleMs=110.4 ms`, `deckReadyMs=2390.2 ms` (reproduces `PERF-011` hardcoded `1200 ms` `setTimeout`)
- **WebGL Exceptions / Errors Across 10 Stages**: `0`

| Stage | Mission | Biome | p50 Frame | p95 Frame | Mean Lum | p95/p05 DR | Clipped White | Crushed Black | `dHash64` |
| :---: | :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| `1` | Harbor Lights | `harbor` | `187.7 ms` | `1593.6 ms` | `0.2758` | `4.52x` | `0%` | `0%` | `3993b676a3832737` |
| `2` | Neon Crossing | `canal` | `62 ms` | `1281.6 ms` | `0.3225` | `5.58x` | `0%` | `0.65%` | `39338f0f0f078717` |
| `3` | Afterlight | `islands` | `31.6 ms` | `2500 ms` | `0.2566` | `4.67x` | `0%` | `0%` | `39898953bd3b9f16` |
| `4` | Ember Ridge | `canyon` | `31.4 ms` | `1344.2 ms` | `0.3769` | `5.84x` | `0%` | `0%` | `39039a3d130b1716` |
| `5` | Frostline | `snow` | `93.9 ms` | `2094 ms` | `0.4669` | `5.81x` | `0%` | `0%` | `21930f0f0f0f1f16` |
| `6` | Dawn Citadel | `citadel` | `31.6 ms` | `593.7 ms` | `0.4379` | `5.72x` | `0%` | `0%` | `3113030b11031b16` |
| `7` | Rainfall Basin | `rain` | `98.1 ms` | `1640.3 ms` | `0.3854` | `5.13x` | `0%` | `0%` | `29130f0f0f0f1f16` |
| `8` | Wildfire Reach | `wildfire` | `33.7 ms` | `360.9 ms` | `0.3268` | `4.9x` | `0%` | `0%` | `393b3e294f1b1b97` |
| `9` | Polar Crown | `glacier` | `747.4 ms` | `971.4 ms` | `0.5039` | `6.1x` | `0%` | `0%` | `21130f0f0f0f1f16` |
| `10` | Stormbreak Caldera | `volcano` | `18.7 ms` | `2840 ms` | `0.3425` | `5.59x` | `0%` | `0%` | `39339723290b7776` |

---

## 2. Section 9 `?highEffects=1` Post-Processing & SwiftShader Artifact Reproduction

- **Built `dist/?highEffects=1` Gate Check**: `import.meta.env.DEV` strips `?highEffects=1` in production builds (`highEffectsGatedToDevOnly=true`, `dist` dHash distance=`30`, `GFX-042`).
- **SwiftShader `?highEffects=1` Active Post-Stack (`GFX-036`)**: dHash Hamming distance=`11/64`, scanline row-oscillation multiplier=`3.24x`, clipped white=`0% -> 0%`.

---

## 3. HUD Occupancy, Safe-Area & Mobile Touch Hit-Targets (`>= 44x44 px`)

- **Desktop `1280x720` HUD Union Occupancy**: `32.35%` (budget `<= 16.0%`, `8` visible HUD cards)
- **`mobile_landscape_844x390`**: HUD+Touch union=`57.41%` (budget `<= 28.0%`), missing=`[touch-suppress]`, undersized(<44px)=`[visor-toggle(54.6x16.8)]`, out-of-viewport=`[]`, overlaps=`[]`
- **`mobile_portrait_390x844`**: HUD+Touch union=`51.49%` (budget `<= 28.0%`), missing=`[touch-suppress]`, undersized(<44px)=`[visor-toggle(54.6x16.8)]`, out-of-viewport=`[]`, overlaps=`[]`

---

## 4. Section 10 Live WebAudio PCM & 68-Event Coverage Telemetry

- **Pre-Gesture Invariant**: `audioContexts=0`, `preGestureAudioFetches=0`
- **Active Stage 1 Combat Burst PCM**: `sampleRate=44100 Hz`, `rms=-17.53 dBFS`, `peak=-5.69 dBFS`, `clippedSamples=0`, `dcOffset=(0.000843, 0.000351)`, `compressorsCreated=1`
- **Mute / Unmute / Pause RMS**: muted=`-120 dBFS`, unmuted=`-22.02 dBFS`, paused=`-120 dBFS`
- **Emitted Gameplay Event Coverage**: `45/128` wired to audio in `main.js`, `41` visual-only, `42` completely unhandled (`SND-002`)
- **Mock-WebAudio Runtime Graph Probe**: `rotorBus -> ambienceBus`=`true` (`SND-001`), master brickwall limiter=`false` (`SND-008`), paused `endlessDraft` nodes=`0` (`SND-003`), near-field `<2m` uses 3D `PannerNode`=`true` (`SND-007`)

---

## Exact Live-Browser & Audio Defect Signatures Reproduced

1. `GAME-05:mobile_landscape_844x390_missing_touch_suppress_button_in_live_dom`
2. `GAME-05:mobile_portrait_390x844_missing_touch_suppress_button_in_live_dom`
3. `GFX-025/GAME-06:desktop_1280x720_hud_occupancy_exceeds_16pct(measured=32.35%)`
4. `GFX-025/GAME-06:mobile_landscape_844x390_hud_occupancy_exceeds_28pct(measured=57.41%)`
5. `GFX-025/GAME-06:mobile_portrait_390x844_hud_occupancy_exceeds_28pct(measured=51.49%)`
6. `GFX-036:swiftshader_highEffects_post_stack_artifact(dHashDist=11,rowOscRatio=3.24x,clippedWhite=0%->0%)`
7. `GFX-042:highEffects_query_param_stripped_in_prod_dist_by_import_meta_env_DEV`
8. `PERF-011:live_hangar_deck_ready_delayed_by_setTimeout(deckReadyMs=2390.2ms)`
9. `SND-001:runtime_graph_rotorBus_connected_into_ambienceBus`
10. `SND-002:unhandled_emitted_events_in_main(42/128)`
11. `SND-003:runtime_paused_endlessDraft_cue_produced_zero_audio_nodes`
12. `SND-007:near_field_sub_2m_cue_routes_through_3d_PannerNode_without_bypass`
13. `SND-008:missing_master_brickwall_limiter_before_destination`
14. `UI-HIT-TARGET:mobile_landscape_844x390_controls_below_44px([visor-toggle(54.6x16.8)])`
15. `UI-HIT-TARGET:mobile_portrait_390x844_controls_below_44px([visor-toggle(54.6x16.8)])`
