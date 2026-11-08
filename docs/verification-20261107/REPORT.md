# GP01 hardware WebGL verification — November 7, 2026

**Result: hardware WebGL rendering verified on one workstation; release acceptance remains open.** Production controls, emulated touch and generated audio passed bounded checks. Context recovery produced WebGL resource errors. Normal foreground frame pacing, physical controls, audible sound and long-session device comfort remain unverified. The player Bomb Bay upgrade is absent.

## Exact candidate and boundary

- Reviewed draft [PR #1](https://github.com/OrionArchitekton/night-chopper/pull/1), head `5908f3d64ff9845830af61f3ca8f4adf2386d603`, tree `b38ffa97059681bf557e02d039cb86ee410f6816`.
- Main remains `1b031612f8db84674b36a89bac7f2c45b507071f`. No merge, deployment, live-site access change or campaign/save mutation was performed.
- `src/`, `public/`, `index.html`, dependency manifests and production configuration are unchanged. Added files are development-only verification tools and evidence.
- Separate disposable Windows profiles and loopback-only local servers were used. No personal browser profile or campaign save was read or cleared.

## Findings

1. **Context recovery is not clean.** After `WEBGL_lose_context.loseContext()` the production build pauses and shows its recovery screen. `restoreContext()` restores visible rendering; resume advances flight. During restoration, Chrome logged 171 invalid-resource deletion errors, 85 invalid-vertex-array deletion errors, then suppressed further errors. All were emitted within about 4 ms. This is a real candidate finding despite zero JavaScript exceptions. Investigate the resource lifetime around `FlightView.restoreGraphics()` before claiming clean graphics recovery. No claim is made that GP01 introduced it. Raw stack traces are in `production.json`; screenshots show loss and visible recovery.
2. **Frame pacing needs foreground/device validation.** Headless GPU timers are comfortably below a 16.7 ms rendering budget, but GP01 runs have about 32–37 measured frames/s versus 55 in the short baseline run. Different run lengths, scheduling and combat density prevent attributing that difference to GP01. The native Windows browser remained hidden/unfocused even after activation; its attempted rotor-motion assertion is an invalid sample, not a game regression. No stable foreground FPS claim is justified. Do not mark the performance gate green on these results alone.
3. **The requested Bomb Bay is missing from v6.** The player upgrade list is armor, cannons, engine and rockets. No player bomb control or building-demolition upgrade exists here. Enemy bombers are a separate feature. Q and the touch SHIELD control do work.
4. **Physical controls and listening remain open.** The available phone tools are emulators. Browser-driven keyboard/mouse and emulated simultaneous touch are not physical-device acceptance. Audio signal analysis is not a listening test.

## Hardware rendering and visual coverage

Windows Chrome 157, ANGLE Direct3D11, NVIDIA GeForce RTX 5060 Ti, driver 610.88; WebGL2 hardware renderer, not SwiftShader or Canvas compatibility. Shared Linux Chrome returned no WebGL2 context and was released without using it as GPU evidence.

Sixteen 1440×900 captures cover Harbor Lights, Frostline, Rainfall Basin and Stormbreak Caldera, High/Performance quality, helicopter and airplane. Niko helicopter and Kyrie airplane are pictured across those environments; the other two pilot/craft models were separately checked at level 2. All seven models loaded, including the three boss silhouettes, without asset failures. Screenshots visibly show cockpit materials, shadows and environment treatments; visual acceptance remains Dan's.

Helicopter main/tail rotor quaternions change during active simulation and freeze on pause. The airplane propeller also changes orientation during the Fire stress run; its pause behavior was not separately asserted. Developer scene fixtures deliberately place aircraft and spawn bosses; these images are not evidence of normal campaign progress. The sustained stress fixture anchors an invulnerable player and preserves boss health so combat continues. No fixture reads or writes saves.

## Sustained measurements

All values below are from **headless hardware WebGL**, at 1440×900 CSS pixels, DPR 1. High draws at 1440×900; Performance draws at 1296×810. A two-second warmup precedes each run. GPU samples use `EXT_disjoint_timer_query_webgl2` every 30 frames; frame interval and CPU work are recorded each frame. Elapsed time is actual browser time, not requested sleep duration. p95 means the 95th percentile.

| Scene | Seconds | Mean frames/s | Frame p95 ms | CPU p95 ms | GPU p95 ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| baseline-harbor-high | 64.5 | 55.0 | 18.80 | 1.70 | 4.74 |
| gp01-harbor-high | 128.9 | 36.9 | 31.50 | 1.70 | 4.09 |
| gp01-fire-high | 129.0 | 31.9 | 31.70 | 2.50 | 4.81 |
| gp01-rain-low | 129.0 | 32.0 | 31.60 | 1.60 | 3.79 |

No context loss occurred during these runs. They are bounded workstation observations, not a ten-minute thermal soak, mobile qualification, gameplay latency measurement or isolated GPU benchmark. No application-specific GPU memory byte count was available.

After each of four identical map cycles on one retained renderer, returning to Harbor produced exactly **113 geometries, 1 texture and 22 shader programs**. This establishes stable resource counts for those cycles; it does not prove unlimited-session leak freedom or VRAM stability.

## Actual production bundle checks

- Menu loads with hardware WebGL; all seven GLB URLs return HTTP 200.
- CDP keyboard/mouse events exercise movement, fire, Q shield and E rocket. Shield HUD reports ACTIVE and rocket count decreases.
- Pause freezes the flight timer; resume advances it. Actual WebGL loss/recovery is exercised with the findings above.
- Pilot and aircraft preferences survive a real reload at the disposable local origin.
- 390×844 touch emulation exercises airplane steering and FIRE simultaneously, joystick release reset, SHIELD and ROCKET. Portrait screenshots are included. Physical simultaneous touch, device rotation, Safari and Firefox were not tested.
- No AudioContext before a gesture. Playback creates a running 44.1 kHz context; output analyser peak sampled RMS is about 0.129 playing, zero muted, 0.127 unmuted and zero paused. The analyser taps the production output graph without replacing it. Speaker routing, fidelity, loudness, clipping perception and interruption behavior on a real device remain unverified.
- No JavaScript exceptions. The context-restoration WebGL errors are explicitly retained, not dismissed by the successful assertions.

## Supporting checks and delivery

104/104 unit tests pass. Production build passes, with the existing large-bundle warning (818.62 kB JavaScript, 232.85 kB gzip). The deterministic controller completes ten missions in each aircraft: 75 rescues and ten bosses each, ending in victory. This rerun is simulation evidence, not physical play.

Evidence: `tests.txt`, `build.txt`, `campaign-smoke.json`, `webgl.json`, `webgl-run.txt`, `webgl-foreground.json`, `webgl-foreground-run.txt`, `production.json`, `production-run.txt`, and PNG captures in this directory.

A ZIP of the exact production build is at `/home/orion/Downloads/night-chopper-gp01-review-20261107/night-chopper-gp01-review-build.zip`. Its SHA-256 and per-file hashes are recorded in `build-manifest.json`. It includes [the physical play checklist](DEVICE-CHECK.md). The ZIP does not contain the development fixtures.

## Repeat and stop

1. In the review checkout, run `npm ci --ignore-scripts --no-audit --no-fund`, `npm test`, `node tests/campaign-smoke.mjs`, and `npm run build`.
2. Serve production with `python3 -m http.server 4187 --bind 127.0.0.1 --directory dist`. Serve fixtures with `./node_modules/.bin/vite --host 127.0.0.1 --port 4188 --strictPort`.
3. Use an isolated browser profile with an explicitly owned CDP endpoint. Open `http://127.0.0.1:4188/dev/gpu-review.html`. Run `NC_CDP=<owned-endpoint> node dev/verify-webgl.mjs`. For the foreground comparison, use `NC_FOREGROUND=1`; the script refuses a hidden page. Do not substitute focus emulation for a visible display test.
4. Navigate the fixture tab to about:blank before running `NC_CDP=<owned-endpoint> node dev/verify-production.mjs`; that script opens and closes its own production tab. Measurements are sequential so two game render loops do not contend.
5. Close only the owned browser and stop both local servers. No installed service, timer, host setting or production deployment is changed.

Output paths intentionally identify this review and overwrite its local receipts on rerun; copy them first if preserving this run. To remove the review tooling, discard this separate review branch. The candidate and imported baseline remain intact. Future changes to the recovery path or bomb feature require a new candidate and targeted re-verification; these receipts apply only to the SHA above.
