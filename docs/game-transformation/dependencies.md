# Work Package Dependency Graph & Integration Gates

```mermaid
flowchart TD
  WP00["WP-00: Persistence & Phase 0 Baseline (Gate G0)"]
  WP01["WP-01: Geometry Invariants & Node 22/24"]
  WP02["WP-02: Mission Registry & SAR Contracts"]
  G1(("Gate G1: Foundations Merged"))
  WP03["WP-03: Tactical SAR Extraction & 75-Survivor Loop"]
  WP04["WP-04: Smart Collective & Flight Ergonomics"]
  WP05["WP-05: 10 Multi-Phase Bosses & Crash Spirals"]
  WP06["WP-06: Tactical Diorama World (G-01,02,04,05)"]
  WP07["WP-07: Hybrid Acoustic Audio & 4-Bus Mixer"]
  G2(("Gate G2: Core Systems Merged"))
  WP08["WP-08: 3-Tier Lighting & View Wiring (G-03)"]
  WP09["WP-09: Stage 3 Afterlight Slice & HUD Declutter"]
  G3(("Gate G3: Vertical Slice Playtest Gate"))
  WP10["WP-10: Missions 1, 2, 4, 5 & Hot Launch"]
  WP11["WP-11: Missions 6, 7, 8, 9, 10 & Finale"]
  WP12["WP-12: Rank-3 Upgrades & Storm Surge Replay"]
  G4(("Gate G4: Campaign & Progression Merged"))
  WP13["WP-13: Code-Splitting, compileAsync, KTX2, Batching"]
  G5(("Gate G5: Perf & VRAM Verified"))
  WP14["WP-14: Final E2E QA, Docs, Scorecard & Release"]

  WP00 --> WP01
  WP00 --> WP02
  WP01 --> G1
  WP02 --> G1
  G1 --> WP03
  G1 --> WP04
  G1 --> WP05
  G1 --> WP06
  WP00 --> WP07
  WP03 --> G2
  WP04 --> G2
  WP05 --> G2
  WP06 --> G2
  WP07 --> G2
  G2 --> WP08
  WP08 --> WP09
  G2 --> WP09
  WP09 --> G3
  G3 --> WP10
  G3 --> WP11
  G3 --> WP12
  WP10 --> G4
  WP11 --> G4
  WP12 --> G4
  G4 --> WP13
  WP13 --> G5
  G5 --> WP14
```

## Shared-File Lock Serialization Rules

1. **Wave 1**: `WP-01` touches only geometry invariant test seams + `package.json`/`.nvmrc`; `WP-02` creates only brand-new contract modules (`src/missions/registry.js`, `src/gameplay-state.js`, `src/perf-budget.js`). Zero overlap.
2. **Wave 2**:
   - `WP-03` owns `src/game.js`, `src/config.js`, `src/mission-overhaul.js`, `src/mission-expansion.js`, `src/wingmate-relay.js`.
   - `WP-04` owns `src/smart-flight.js`, `src/altitude.js`, `src/input.js`, `src/airplane.js`.
   - `WP-05` owns `src/boss-signatures.js`, `src/nc27-boss-encounters.js`, `src/blackout-ring.js`, `src/enemy-crash.js`.
   - `WP-06` owns `src/foundation-plinths.js`, `src/terrain-*`, `src/environment-surfaces.js`, `src/horizon-*`, `src/district-water.js`, `src/foliage-cards.js`, `src/world.js`, `src/world-remaster.js`.
   - `WP-07` owns `src/audio.js`, `src/audio-samples.js`, `public/audio/*`, `dev/audio_bake/*`.
   All 5 Wave 2 lanes have 100% disjoint file ownership!
3. **Wave 3**: `WP-08` integrates rendering/lighting into `src/view.js` & shader modules; `WP-09` owns `src/missions/afterlight-slice.js`, `index.html`, HUD CSS, and `src/main.js`.
4. **Wave 4**: `WP-10` owns M1/M2/M4/M5 modules, `WP-11` owns M6/M7/M8/M9/M10 modules, and `WP-12` owns progression/save/`src/main.js` Hangar/Victory modals & wires `registry.js`.
5. **Wave 5**: `WP-13` exclusively executes bundler splitting, `KTX2Loader`, `compileAsync`, and static batching across `vite.config.js` and loaders.
6. **Wave 6**: `WP-14` exclusively executes final E2E QA, doc/report reconciliation, and release cleanup.
