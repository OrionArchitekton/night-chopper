# Deliverable 6: CPU and Game Simulation Audit

All CPU findings below combine Chrome DevTools Protocol (`CDP`) 250us CPU sampling (`data/cpu-profile-and-pacing.json`), `PerformanceObserver` long-task traces (`data/diagnostics-anomalies.json`), source code analysis (`src/main.js`, `src/game.js`, `src/view.js`, `src/world.js`, `src/altitude.js`, `src/los-occlusion.js`, `src/air-combat.js`, `src/csm-shadows.js`), and our 5,000-tick Node simulation + Chrome A/B tests (`experiments/ab-results.json`).

---

## 1. Where CPU Time Actually Goes (Measured Profile)

| Scenario (RTX 5060 Ti `1920x1080 High`) | Top CPU Hotspot #1 (% / ms) | Top Application JS Hotspot (% / ms) | Key Takeaway |
| --- | --- | --- | --- |
| **Stage 1 (`Harbor Lights`)** | `getProgramInfoLog @ native`: **`71.22%` (`18,406.7 ms`)** | `drawRadar @ view.js`: `1.11%` (`286.6 ms`) | Driver shader link/log validation completely dwarfs gameplay & rendering JS |
| **Stage 7 (`Rainfall Basin`)** | `getProgramInfoLog @ native`: **`48.66%` (`7,708.4 ms`)** | `drawRadar @ view.js`: `2.13%` (`337.3 ms`) | Async rain/prop/PBR shader compilation takes nearly half of sampled CPU time |
| **Stage 10 (`Stormbreak Caldera`)** | `getProgramInfoLog @ native`: **`12.42%` (`1,227.5 ms`)** | `drawRadar @ view.js`: **`4.74%` (`468.6 ms`)** | Once fewer shaders compile, Canvas2D `drawRadar` becomes #1 application JS consumer, followed by Three.js uniform/render submission (`setValue` `2.49%`, `renderBufferDirect` `2.09%`) |
| **Exp B Startup (`checkShaderErrors=false`)** | `gl.getProgramParameter @ native`: **`73.92%` (`4,883.0 ms`)** | `ue @ vendor-three`: `3.54%` (`233.8 ms`) | Disabling `checkShaderErrors` eliminates `getProgramInfoLog` mid-flight freezes (`cpuMax` `-53.5%`), proving synchronous `LINK_STATUS` checks are the remaining compile block |

*Long-Task Distribution (`Stage 7 High`, `diagnostics-anomalies.json`)*: `2,706 ms + 1,915 ms + 407 ms + 940 ms + 236 ms` = **`6,204 ms` of main-thread stalls inside the first 6.5 seconds** of launching a mission.

---

## 2. Game Loop, Fixed vs Variable Timestep, and Simulation Profiling

### 2.1 Bare Simulation Cost (`FlightGame.tick`), Directly Measured (`ab-results.json`)

Running **5,000 seeded active-combat fixed ticks** (`Stage 7`, `missionOverhaul: true`, 12+ active enemies, homing salvos, cannons) in Node v22.22 (`warmup = 300 ticks`):
- **Control Baseline**: `total = 294.48 ms` for 5,000 ticks -> **`mean = 58.90 us/tick`** (`0.059 ms`), **`p50 = 45.85 us`**, `p95 = 139.75 us`, `p99 = 315.01 us`, `max = 1,787.67 us`, heap delta `+3.594 MiB`.
- **Empirical Conclusion**: Headless `FlightGame` simulation consumes **~0.36% of a 16.67 ms (60 Hz) frame budget** on desktop CPUs.

### 2.2 Identified Simulation & Loop Inefficiencies (Verified from Source)

1. **`main.js:1560-1569` Multi-Tick `controls` Replay & Missing Interpolation**:
   - `controls` is cloned once before `while (accumulator >= 1/60 && game.state === 'playing')`. Any catch-up frame (`dt >= 33.4 ms`, up to `120 ms` clamp = 7 ticks) passes `rocket: true`, `flare: true`, `shield: true`, `wingmateCmd: true`, `wheelTrimDelta`, `radioChoice` across every tick in the batch.
   - Render loop passes integer tick poses to Three.js rather than interpolating with `alpha = accumulator * 60`.
2. **`game.js` Linear Scans & Per-Tick Array Allocations**:
   - **Projectiles (`game.js:1187-1206`)**: `worldEntry(start, s, this)` in `src/air-combat.js:85` iterates EVERY box in `game.obstacles` for every shot per tick AND sorts a temporary `cuts` array inside `terrainEntry` for low shots (`< 1.05m` Y). Plus `shots.find(m => ...)` checks player shots vs all `shots` linearly for SAM intercepts (`O(S_player * S_total)`).
   - **Obstacles (`src/altitude.js`, `src/los-occlusion.js`)**: `altitudeLimits()`, `isBlocked()`, and `rayAabbDistance()` scan `game.obstacles` linearly even when `world.js` supplies `40 - 150` city buildings.
   - **Allocation Churn**: Per-tick array replacement `this.enemies = this.enemies.filter(...)` (`1136`), `this.shots = this.shots.filter(...)` (`1252`), `this.hazards = this.hazards.filter(...)` (`1261`), `this.pickups = this.pickups.filter(...)` (`1741`), plus `game.target` (`229-247`) calling `this.rescues.filter(...).sort(...)` on every read (HUD arrow, sonar timer, compass, wingmate relay).
3. **`view.js` Per-Frame Non-Rendering CPU Work**:
   - **`drawRadar()` (`view.js:2960-3035`)**: Re-draws static background polygons (`radarLand`), all road segments (`this.world.roads.segments`), and tall building footprints (`this.world.obstacles`) using Canvas2D `beginPath()/stroke()/fillRect()` every rendered frame (measured as **`1.11% - 4.74%`** of total CPU).
   - **`csm-shadows.js:81-88` Per-Frame `scene.traverse()`**: `sync()` invokes `bindScene()` every single frame, traversing every `Object3D` in the entire Three.js scene graph even when zero new meshes were added.
   - **`vfx.js` & `world.js` Array Shift & Matrix Dirtying**: Ring/pool arrays use `Array.prototype.shift()`, and `living-world-props.js` sets `carMeshes.*.instanceMatrix.needsUpdate = true` without caching upgrade completion cleanly across static-shared batches.
   - **CPU Terrain Distance Bake (`world.js:80` `bakeShorelineSdf`)**: Runs synchronous `384x384` nested CPU loops (`147,456` cells x polygon tests) on mission transitions (`~15-40 ms` startup block depending on polygon count).

---

## 3. Experimental Validation of Spatial Hashing & Compaction (`Exp C` Lesson)

In `Exp C`, we applied a `WeakMap`-backed 2D uniform spatial hash (`cellSize = 24`) across `altitude.js`, `air-combat.js`, and `los-occlusion.js`, replaced `.filter()` calls with `compactInPlace()`, eliminated `get target()`'s `.filter().sort()`, and consumed one-shot triggers after tick 0 in `main.js`.

- **Result**: `604/604` unit tests passed (`tests/boss.test.mjs` verified why `get target()` must stay live without stale time-based caching), Stage 7 GPU check stayed nominal (`gpuP50 = 5.41 ms`), AND the 5,000-tick Node micro-benchmark revealed **`58.90 us` (Control) -> `65.73 us` (Exp C)** (`+6.83 us/tick`) when `FlightGame` has `obstaclesCount = 5` (bare unit-test/menu state before `world.js` adds city blocks)!
- **Engineering Conclusion**:
  - Keeping zero-alloc `get target()`, `compactInPlace()`, and `main.js` trigger-consume is strictly positive (`-allocs`, bug fix), whereas **2D spatial hashing on `obstacles` should carry a higher activation threshold (`obstacles.length >= 24`, matching dense `world.js` maps like Harbor, Neon, and Citadel, using inline array loops rather than `WeakMap` lookup overhead inside hot inner functions)**.
  - **Web Workers for Simulation / ECS Rewrite / Heavy TypedArray Overhaul**: **Not warranted** given `< 0.07 ms/tick` sim time. Conversely, **offloading `drawRadar()` static background caching (`Exp A` verified)** and **moving `KTX2`/`Meshopt` decode + `bakeShorelineSdf` to Web Workers (`P2`)** deliver direct frame-time and startup wins without adding sim-thread synchronization bugs.
