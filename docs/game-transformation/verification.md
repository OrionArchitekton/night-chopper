# Verification Evidence Register

## Phase 0 Baseline (`7888eb61a77068c2a54c932ab8377a852d2f757c`)
- **Automated Node 22.22.0 (`npm test`)**: 494 / 494 pass (0 fail, 11,523.49 ms).
- **Automated Node 24.22.1 (`node --test tests/*.test.mjs`)**: 492 / 494 pass, 2 fail (`tests/citadel-landscape.test.mjs:21`, `tests/ember-horizon.test.mjs:14` SHA-256 golden hash drift).
- **Campaign Smoke (`node tests/campaign-smoke.mjs`)**: 20 / 20 runs pass (helicopter + airplane across all 10 stages, 75 rescues per aircraft).
- **Build (`npm run build`, Vite 7.3.7)**: 3.97s, 143 modules, `dist/` = 16,445,973 B (340 files), `index-C0DjVO8O.js` = 1,893,051 B raw / 626,268 B gzip (626.27 kB), `index-CReRoSrt.css` = 110,367 B raw / 23,582 B gzip (23.58 kB).
- **Physical Hardware GPU Browser (Windows Chrome `157.0.8103.80` @ `1280x720` High)**:
  - `UNMASKED_RENDERER_WEBGL`: `ANGLE (NVIDIA, NVIDIA GeForce RTX 5060 Ti (0x00002D04) Direct3D11 vs_5_0 ps_5_0, D3D11)` (`EXT_disjoint_timer_query_webgl2: true`, `compatibilityMode: false`).
  - Cold startup `#menu` visible at `20,760.6 ms` (~19.8s synchronous world/shader/PMREM stall).
  - Live Stage 1 Quiet Flight: `59.71 FPS`, P50/P95/P99 `17.2 / 21.2 / 22.2 ms`, GPU P50/P95 `2.71 / 4.71 ms`, `573` main calls (`733,243` tris).
  - Live Stage 1 Combat: `48.36 FPS`, P50/P95/P99 `17.1 / 21.5 / 46.2 ms` (`max 685.0 ms`), GPU P50/P95 `3.19 / 5.43 ms`.
  - Context-loss recovery (`PASS`), `localStorage` primary/backup recovery (`PASS`), Audio unlock/mute/pause RMS (`0.0923` active -> `0.0` muted/paused).
- **Baseline Artifacts**: `docs/game-transformation/evidence/baseline/BASELINE-SUMMARY.md`, `baseline-metrics.json`, and 8 PNGs (`hangar.png`, `stage-1-harbor.png`, `stage-3-afterlight.png`, `stage-4-ember.png`, `stage-5-frostline.png`, `stage-7-rain.png`, `stage-8-wildfire.png`, `stage-10-caldera.png`).

## Wave Verification Log
*(Updated continuously after each gate merge.)*
