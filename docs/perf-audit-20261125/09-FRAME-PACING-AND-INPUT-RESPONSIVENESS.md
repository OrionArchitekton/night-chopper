# Deliverable 10: Frame Pacing, Input, and Player Responsiveness Assessment

Night Chopper's steady-state input-to-render path is remarkably crisp on desktop GPUs (`p50 = 5.4 ms` from `keydown` to end of WebGL `requestAnimationFrame`), yet player feel suffers from **two severe defects**: multi-second shader compilation stalls that make `1% low FPS` plunge to `7.59 - 14.18 FPS` mid-flight, and an uninterpolated fixed-timestep loop (`1/60s`) paired with multi-tick input replay that induces `16.7 ms` micro-judder on high-refresh monitors and double-fires edge triggers during hitches.

---

## 1. End-to-End Input-to-Render Pipeline & Measured Latency

The runtime pipeline across [`src/input.js`](file:///home/orion/.worktrees/codex/nc-perf-audit-20261125/src/input.js), [`src/main.js`](file:///home/orion/.worktrees/codex/nc-perf-audit-20261125/src/main.js), [`src/game.js`](file:///home/orion/.worktrees/codex/nc-perf-audit-20261125/src/game.js), and [`src/view.js`](file:///home/orion/.worktrees/codex/nc-perf-audit-20261125/src/view.js) runs on a single browser thread:

1. **Input Acquisition (`src/input.js`)**:
   - Keyboard (`keydown`/`keyup`), Pointer/Mouse (`mousemove`, `pointerdown` buffered into `queued`/`mouseQueued`), Wheel (`wheel` altitude trim impulse), Touch (4-zone touch buttons with pointer ID tracking), and Gamepad (`_pollGamepad` polling `navigator.getGamepads()` with edge detection `_gpPrevButtons`).
   - Discrete actions (`rocket`, `shield`, `flare`, `suppress`, `wingmateCmd`, `radioChoice`) are queued edge-triggered events drained inside `input.sample(frameAim)`.
2. **Raycast Aim & Simulation Loop (`src/main.js:1558-1570`)**:
   - `view.aimAt(input.mouse.x, input.mouse.y)` computes world aim target once per render frame (`1559`).
   - `accumulator = Math.min(accumulator + dt, 0.12)` clamps to 120 ms (`7` ticks max).
   - **Multi-Tick Trigger Bug (`src/main.js:1560-1569`)**: `controls` is sampled ONCE (`const controls = accumulator >= 1/60 ? { ...input.sample(frameAim), ... } : {}`) OUTSIDE `while (accumulator >= 1/60 && game.state === 'playing')`. Whenever a frame drops below 60 Hz (`dt >= 33.4 ms`) or recovers from a stall (`120 ms` clamp = 7 ticks), the exact same `controls` object (including `rocket: true`, `flare: true`, `wingmateCmd: true`, `radioChoice`, `wheelTrimDelta`) replays `N` times!
3. **Simulation & Camera Coupling (`src/game.js`, `src/view.js`)**:
   - **Missing Render Pose Interpolation (`alpha`)**: After draining `accumulator`, `view.render(dt, time)` draws `game.player.x/y/z/angle`, enemies, and shots directly at the last integer `1/60s` tick state rather than interpolating `lerp(prevPose, currPose, accumulator * 60)` (even though `player` and enemies already store `previousPosition`!). On 120 Hz, 144 Hz, and 240 Hz displays, discrete 60 Hz sampling creates systematic `8.3 - 16.7 ms` phase beat judder in smooth camera tracking.
   - **Audio Dispatch**: `audio.setRotor`, `audio.setThreat`, and combat impulse triggers run synchronously right after the `while` loop (`main.js:1575-1600`).

### Measured Input-to-Render-End Latency (RTX 5060 Ti `1920x1080 High`, N=40)

From [`data/cpu-profile-and-pacing.json`](file:///home/orion/.worktrees/codex/nc-perf-audit-20261125/docs/perf-audit-20261125/data/cpu-profile-and-pacing.json):
- **`min`**: `4.10 ms`
- **`p50` (Median)**: `5.40 ms`
- **`mean`**: `5.92 ms` (`stdDev = 1.59 ms`)
- **`p95`**: `9.80 ms`
- **`p99` / `max`**: `10.80 ms`

*Note*: Directly measured in browser JS from DOM `keydown` dispatch timestamp to end of WebGL `requestAnimationFrame` callback. Physical scanout + compositor + USB HID polling delay (typically `+8 - 22 ms` at 60 Hz or `+3 - 8 ms` at 144 Hz) is external to Chromium JS instrumentation and not directly measured.

---

## 2. Frame Pacing Breakdown: Why Acceptable Averages Hide Severe Stutter

Across all 10 campaign stages on an RTX 5060 Ti (`1080p High`), **median FPS is `89.74 - 148.25 FPS`**, yet player perception encounters multi-hundred-millisecond and multi-second freezes:

| Anomaly Source | Measured Scope & Magnitude | Root Mechanism | Player Impact |
| --- | --- | --- | --- |
| **Shader Compile / `getProgramInfoLog` Freezes** | Stage 1 startup long tasks: `2,706 ms + 1,915 ms + 407 ms + 940 ms`; Stage 7 window `cpuMax = 6,615.9 ms` / `532.7 ms` `p99` | Three.js `renderer.debug.checkShaderErrors = true` calls `gl.getProgramInfoLog()` synchronously on ANGLE D3D11 during initial link AND mid-flight async GLB/PBR arrivals (`material.needsUpdate = true`) | Sudden 0.5s to 6.6s gameplay freeze (`7.59 FPS` 1% low on Stage 7) causing unfair damage/crashes |
| **Async Asset Program Re-compilation Waves** | `warmMissionShaders()` in `view.js` warms base scene only; later async `gp01` bosses, `living-world-props`, and `atlas-pbr` arrive at `t = 1.6s - 6.2s` | `csm-shadows.js:78` + `atlas-pbr.js` set `needsUpdate = true` without pre-warming or staging program variants prior to `#hud` reveal | Mid-flight hitch 2-6 seconds after pressing `#launch` |
| **Main-Thread `drawRadar` Canvas2D Re-baking** | `#1` application JS CPU consumer (`4.74%` Stage 10, `2.13%` Stage 7, `337 - 469 ms` total sampled window) | `view.js:2960` clears and re-strokes every `radarLand`, `roads.segments`, and tall `obstacles` rectangle on every frame alongside blips | Consumes `~0.5 - 1.2 ms/frame` of CPU pacing margin on slower CPUs and doubles layout/paint coupling |
| **Uninterpolated `1/60s` Stepping vs Variable Refresh** | `16.67 ms` discrete simulation beats against `8.33 ms` (120 Hz) / `6.94 ms` (144 Hz) `rAF` | No visual `alpha = accumulator / (1/60)` render interpolation on helicopter/aircraft/camera/projectiles | Subtle micro-stutter on high-Hz panels even at >120 FPS |
| **Software GL 80ms Timer Cap (`main.js`)** | `afterSoftwareDraw` `setTimeout(..., 80)` (`1.13 FPS` llvmpipe, `0.52 FPS` SwiftShader) | Intentional safety cap preventing infinite tight `rAF` spin in CPU software rasterizers; note Canvas2D compatibility (`5.40 FPS`) omits adequate LOD trimming | Correctly protects UI responsiveness under software GL; Canvas2D fallback itself remains CPU-bound (`150 ms/frame`) |
| **DOM Style Mutation Churn in `view.js` HUD** | `updateCallouts`, `updateTargetLock`, `updateSalvoLocks` write `style.transform` / `classList` with inline `toFixed(1)` strings every frame | Direct unbatched DOM style writes mixed before Canvas2D radar draw | Minor DOM style recalc cost (`<0.2 ms` desktop, avoidable by guarding on dirty `x,y` delta > 0.25 px) |

---

## 3. Target Smoothness & Responsiveness Bars

1. **Zero Mid-Flight Shader Freezes**: Zero frames > `50 ms` during `t > 0.5s` after level play begins; `0.1% low FPS >= 45 FPS` on `High` desktop (`RTX 5060 Ti` class) and `>= 25 FPS` on `Balanced` iGPU (`Intel DEV_7D67` class).
2. **Consistent 60 Hz / 120 Hz Motion Delivery**: Add `alpha = clamp(accumulator * 60, 0, 1)` visual interpolation for `helicopter`, `enemies`, `shots`, and chase camera target, plus clear one-shot triggers after sub-step 0 in `main.js`.
3. **Input Latency Envelope**: Preserve `p99 <= 12 ms` input-to-`rAF`-end across all combat waves and ensure multi-tick catch-up frames cannot duplicate finite consumables (`rocket`, `flare`, `shield`, `suppress`).
