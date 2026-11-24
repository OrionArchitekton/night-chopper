# Verification Evidence Register

## Phase 0 Baseline (`7888eb61a77068c2a54c932ab8377a852d2f757c` / PR `#32`)

- **Automated Node `v22.22.0` (`npm test`)**: `494 / 494` pass (`0` fail, `11,523.49 ms`).
- **Automated Node `v24.22.1`**: `492 / 494` pass, `2` fail (`tests/citadel-landscape.test.mjs:21`, `tests/ember-horizon.test.mjs:14` SHA-256 vertex hash drift).
- **Campaign Smoke (`node tests/campaign-smoke.mjs`)**: `20 / 20` runs pass (helicopter + airplane across 10 stages, Rookie).
- **Production Build (`npm run build`)**: `3.97s`, `143` modules, `dist/` = `16,445,973` B (`340` files), initial `index-C0DjVO8O.js` = `1,893,051` B raw / `626,268` B gzip (`626.27 kB`, chunk warning triggered).
- **Physical Hardware GPU Browser (Windows Chrome `157.0.8103.80`, NVIDIA GeForce RTX 5060 Ti, `1280x720` High)**:
  - Cold startup `#menu` visible at `20,760.6 ms` (~19.8s main-thread stall), `#launch` below `720px` fold.
  - Stage 1 Quiet Flight: `59.71 FPS`, frame P50/P95/P99 `17.2 / 21.2 / 22.2 ms`, GPU P50/P95 `2.71 / 4.71 ms`, `573` main calls (`733,243` tris).
  - Stage 1 Live Combat: `48.36 FPS`, P99 `46.2 ms` (`max 685.0 ms`), `404 / 922` main calls.
  - Baseline artifacts: `docs/game-transformation/evidence/baseline/{BASELINE-SUMMARY.md,baseline-metrics.json,*.png}`.

## Final Integrated Candidate (`WP-14` / `codex/nc-wp14-qa-release`, PR `#48`)

- **Source Audit Preservation Check**: `cmp -s source-audit.md <uploaded-audit>` exited `0` (byte-for-byte identical).
- **Automated Tests (`node --test tests/*.test.mjs`, `115` test files)**:
  - **Node `v22.22.0`**: **`604 / 604` pass (`0` fail)**.
  - **Node `v24.22.1`**: **`604 / 604` pass (`0` fail)**.
- **Full-Campaign Smoke (`node tests/campaign-smoke.mjs`)**: **`60 / 60` runs pass (`allOk: true`)** across `rookie`, `pilot`, and `ace` x `helicopter` and `airplane` x all `10` stages (`75` evacuees per aircraft/difficulty, `1` boss kill per stage, Rank-3 keystones active).
- **Production Build (`npm run build`, Vite `v7.3.7`)**: `2.90s`, `160` modules, `dist/` = `24,819,631` B (`501` files including `138` KTX2 textures + `15` Opus audio files + Basis WASM transcoder). Initial Hangar JS bundle (`index` + `game-shared`) = `448,419` B raw / **`147,650` B gzip** (`<= 350,000` B budget; `-76.4%` vs `626,268` B baseline).
- **Audio Assets (`ffmpeg astats`)**: All `15` files under `public/audio/*.ogg` total `412,144` B (`<= 1.6 MiB`) with max true peak `-2.1736 dBFS` (`< -0.8 dBFS`).
- **Live RTX 5060 Ti Browser QA (`docs/game-transformation/evidence/after/after-metrics.json` + 13 PNGs)**:
  - **Cold Hangar (`1280x720`)**: `#menu` visible at `91.7 ms`, interactive `#launch` click at `222 ms` (`< 1,000 ms` PASS), `#launch` bottom `274.1 <= 720` (`viewportOverflowY: false`), `0` pre-gesture audio requests or `AudioContext`s, Storm Surge + 8 Rank-3 Keystone buttons + 4-bus Settings sliders persisted.
  - **All 10 Campaign Stages (`1280x720` High, Helicopter + Stage 3 Blackout + Stage 1 re-run)**:
    - Stage 1 Harbor Lights: `138.97 FPS`, main calls P50 `200`, `279,798` tris, GPU P50 `7.022 ms`.
    - Stage 2 Neon Crossing: `167.91 FPS`, main calls P50 `172`, `298,893` tris, GPU P50 `4.594 ms`.
    - Stage 3 Afterlight (`power_on` / `grid_blackout`): `175.02 FPS` / `218.08 FPS`, main calls P50 `107` / `90`, `uGridBlackout: 0.9933`.
    - Stage 4 Ember Ridge: `207.87 FPS`, main calls P50 `107`, `192,270` tris, GPU P50 `4.075 ms`.
    - Stage 5 Frostline: `159.50 FPS`, main calls P50 `127`, `249,459` tris, GPU P50 `4.948 ms`.
    - Stage 6 Dawn Citadel: `172.01 FPS`, main calls P50 `124`, `208,698` tris, GPU P50 `5.390 ms`.
    - Stage 7 Rainfall Basin: `140.05 FPS`, main calls P50 `128`, `233,241` tris, GPU P50 `6.331 ms`.
    - Stage 8 Wildfire Reach: `163.15 FPS`, main calls P50 `118`, `205,288` tris, GPU P50 `5.324 ms`.
    - Stage 9 Polar Crown: `124.42 FPS`, main calls P50 `120`, `206,565` tris, GPU P50 `7.131 ms`.
    - Stage 10 Stormbreak Caldera: `159.76 FPS`, main calls P50 `148`, `191,624` tris, GPU P50 `5.455 ms`.
    - Diagnostics after final fixes: **`0` exceptions, `0` console errors, `0` console warnings** (`X4000`: `0`, `RGBELoader`: `0`).
  - **Assets**: `765` HTTP `200` KTX2 responses across `129` unique `.ktx2` files + `basis_transcoder.wasm` loaded, `0` failed asset fetches.
  - **Live Web Audio Telemetry**: `0` pre-gesture `.ogg` requests, `15/15` post-gesture loads, active `AnalyserNode` RMS `0.16749` -> `0.0` muted -> `0.089548` unmuted -> `0.0` paused.
  - **`5x` `WEBGL_lose_context -> restoreContext()` Recovery**: `allRestoredCleanly: true` (`5/5` cycles showed pause recovery overlay, restored cleanly to `fatalHidden: true`, `glError: 0`, `contextLost: false`, `"BACK TO THE SKY"` clickable).
  - **Canvas2D Compatibility Mode**: Both `?renderer=2d` on GPU Chrome (`flightTimer: 00:01`) and `--disable-webgl --disable-3d-apis` (`flightTimerAfter: 00:02`) rendered non-black Canvas2D frames, advanced flight time, and reported `0` exceptions/errors.
  - **Mobile Viewports (`390x844` Portrait & `844x390` Landscape)**: `touchZonesAttr: "4"`, `allButtonsMeet44px: true`, `noRightClip: true`, `hudTouchOverlaps: []`, `toastOverlapsRescueStrip: false`, `pointerOverlapsTouchButtons: false`, `horizontalOverflow: false`.
  - **Save Migrations**: Live Chrome verified `v3 -> v7`, `v4 -> v7` (including `cannon->guns` and `bay->rockets` Rank-3 aliases), and `v6` backup import restoring Rank-3 keystones + Storm Surge records.
