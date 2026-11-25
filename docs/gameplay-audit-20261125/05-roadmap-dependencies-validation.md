# Deliverables 9, 10, 11 & 12: Prioritized Backlog, Dependencies, Validation Strategy & Roadmap

## Deliverable 9: Prioritized Implementation Backlog Summary

Machine-readable orchestrator specification lives in **[backlog.json](./backlog.json)** (26 items, `GAME-01` to `GAME-26`, strictly dependency-ordered).

### Classification Split: Quick Wins (`17` items) vs Foundational Redesigns (`9` items)

| Priority & Severity | Quick Wins (Localized Surgical Fixes) | Foundational Redesigns (Architectural & Cross-System) |
| --- | --- | --- |
| **`P0` (`BLOCKING`)** | `GAME-01` (Real-campaign `campaign-smoke.mjs`), `GAME-02` (Delay Sling-Load off spawn + 3D crate mesh), `GAME-03` (Resolve Stage 9 EMP/Flak/Icing + `altWeatherShift` trap), `GAME-04` (Pass `specializations` to `FlightGame` + `rocketDamageMult` in `salvo-lock.js` + cabin unification), `GAME-05` (Add `#touch-suppress` Coolant & Gamepad climb/descend/coolant) | `GAME-06` (Replace triple-stacked mechanic soup with unified Single Sortie Director & `maxConcurrentCrises = 1`) |
| **`P1` (`BLOCKING` / `WARNING`)** | `GAME-07` (`BLOCKING`: Animate Stage 7 3D floodwater Y with `floodCrestY`), `GAME-08` (Stop overwriting Stage 4 `samLock` + launch missile), `GAME-09` (Wire Stage 2 `trainSpeedMult = 1.45` & barricade impact), `GAME-10` (Make Stage 5 Cable Gondola default ON + pendulum physics), `GAME-11` (Wire `getEarly/LateMissionHudState` to single HUD card), `GAME-12` (Stage 1 true `autoStart` + milestone cues + fix `2-4`/`0/2` copy), `GAME-13` (Render 3D Forward Extraction Vessels & radar icons), `GAME-14` (Gate Storm Surge behind Stage 10 Victory + apply `1.25x` / `1.4x` multipliers) | `GAME-15` (Unify `nc27` + `boss-signatures` so all 10 bosses project 3D ground telegraphs & distinct breaks), `GAME-16` (Animated waving survivors, ascending hoist basket & warm offload barks), `GAME-17` (Mouse 3D target magnetism halo, hit crunch differentiation & smarter patrol lanes) |
| **`P2` (`WARNING` / `INFO`)** | `GAME-21` (Wingmate `[G]/[B]` arrival clarity + 3D tracer/shield visual), `GAME-22` (Declutter `#rescue-strip` from 18 badges to 6 + fix `390px` portrait bottom clip) | `GAME-18` (Wire `computeArenaSoftBank` + Airplane low-pass FARP/Sling touch-and-go), `GAME-19` (Sibling co-pilot inverse pairing `Niko <-> Kyrie` + passive identity), `GAME-20` (4 distinct 10-stage mission structure templates), `GAME-23` (Audio alert priority ducking & boss motifs), `GAME-24` (Visual Hangar 3D upgrade pods & debrief progress) |
| **`P3` (`INFO`)** | `GAME-25` (Dignified *Celeste*-style Co-Pilot Assist toggles + keybinds), `GAME-26` (Scrub `U+2013`/`U+2014` in `index.html`, `config.js`, `main.js`) | *None* |

---

## Deliverable 10: Cross-Discipline Dependency Register

### Execution Dependency Graph

```mermaid
flowchart TD
  G01["GAME-01: Real-Campaign Smoke Suite (P0)"] --> G02["GAME-02: Sling-Load Trigger + 3D Crate (P0)"]
  G01 --> G03["GAME-03: Altitude Envelope Invariant (P0)"]
  G01 --> G04["GAME-04: Rank-3 Keystones + Salvo Mult (P0)"]
  G01 --> G08["GAME-08: Stage 4 SAM Lock Fix (P1)"]
  G01 --> G14["GAME-14: Storm Surge Gating + Scaling (P1)"]

  G05["GAME-05: Touch + Gamepad Controls (P0)"] --> G22["GAME-22: HUD Strip + 390px Layout (P2)"]
  G05 --> G25["GAME-25: Family Assist + Keybinds (P3)"]

  G02 --> G12["GAME-12: Stage 1 Frictionless Hot Launch (P1)"]
  G02 --> G06["GAME-06: Single Sortie Director (P0)"]

  G11["GAME-11: Wire Early/Late HUD Helpers (P1)"] --> G06
  G11 --> G07["GAME-07: Stage 7 Live 3D Flood Crest (P1)"]
  G11 --> G09["GAME-09: Stage 2 Train 1.45x + Barricade (P1)"]
  G11 --> G10["GAME-10: Stage 5 Default Cable Gondola (P1)"]

  G06 --> G12
  G06 --> G15["GAME-15: Unified 10-Boss Telegraph Engine (P1)"]
  G06 --> G16["GAME-16: Tactile Survivor Hoist Drama (P1)"]
  G06 --> G18["GAME-18: Airplane Soft-Bank + Low-Pass Ops (P2)"]
  G06 --> G19["GAME-19: Niko/Kyrie Co-Pilot Synergy (P2)"]
  G06 --> G22
  G06 --> G23["GAME-23: Audio Priority Ducking + Motifs (P2)"]

  G13["GAME-13: 3D Forward Extraction Vessels (P1)"] --> G16
  G13 --> G18

  G15 --> G17["GAME-17: 3D Aim Magnetism + Patrol Depth (P1)"]
  G15 --> G20["GAME-20: 4 Mission Templates Across 10 Maps (P2)"]
  G07 --> G20
  G08 --> G20
  G09 --> G20
  G10 --> G20

  G19 --> G21["GAME-21: Wingmate [G]/[B] Visibility (P2)"]
  G04 --> G24["GAME-24: Hangar 3D Upgrade Kits + Debrief (P2)"]
```

### Parallel Multi-Agent File-Ownership Locks
When feeding **[backlog.json](./backlog.json)** into a parallel implementation orchestrator, serialize or isolate branches along these shared write surfaces:
- **Simulation Core Lock (`src/game.js`, `src/mission-overhaul.js`, `src/mission-expansion.js`)**: Assign sequential worktrees or Wave gating between `GAME-02`, `GAME-03`, `GAME-06`, `GAME-14`, and `GAME-20` so `FlightGame.tick` edits do not collide.
- **Orchestrator & HUD Lock (`src/main.js`, `index.html`, `src/*.css`)**: Group `GAME-05` (`touch` button), `GAME-11`, `GAME-12`, `GAME-22`, and `GAME-26` into coordinated CSS/DOM waves; validate layout geometry after every CSS change.
- **3D Diorama View Lock (`src/view.js`, `src/district-water.js`)**: Coordinate `GAME-02` (slung pod), `GAME-07` (water Y animation), `GAME-13` (cutter mesh), `GAME-15` (telegraph meshes), `GAME-16` (survivors/basket), and `GAME-24` (airframe hardpoints).
- **Mission Slice & Progression Silos (`src/missions/*`, `src/salvo-lock.js`, `src/progression-tree.js`, `src/input.js`, `src/audio.js`)**: Cleanly parallelizable in Wave 1/2 once `GAME-01` test interfaces stabilize.

---

## Deliverable 11: Recommended Validation & Playtesting Strategy

Previous verification (`604/604` unit tests + `60/60` stock smoke) missed critical defects because unit tests verified isolated helper functions while integration smoke tested `missionOverhaul: false` and telemetry captured only seconds `0..3.7`. Replace that blind spot with a **5-layer verification pyramid**:

### 1. Real-Campaign Automated Smoke Gate (`tests/campaign-smoke.mjs` Upgrade)
- Always run 10 stages x 2 aircraft x Rookie & Ace with **`missionOverhaul: true, urgentRescues: true, hotExtraction: true, fromInputController: true`**.
- **Invariant Assertions per Tick**:
  - Frame-1 Sling Check (`stage >= 1`): `slingMission.carrying === false` for idle spawn ticks `t < 2s`.
  - Altitude Corridor Invariant (`GAME-03`): At every tick `t`, compute `blockedIntervals` (`icing >23m`, `flak >24m`, `sam >22m`, `altWeatherShift low_haze <18m`, `thermal/flood floors`) and assert an uninterrupted >= `5.0 m` safe flying corridor exists inside `[limits.min, limits.max]` whenever an urgent prompt demands altitude evasion!
  - Director Budget Invariant (`GAME-06`): After `SortieDirector` lands, assert active timed crises never exceed `1` outside Hot Exfil.

### 2. Progression & Ordnance Parity Matrix (`tests/progression-tree.test.mjs`)
- Construct `FlightGame` through the exact `startMission` / `nextMission` / `attachProgressionState` path used by `src/main.js` for **all 8 Rank-3 Keystones**, verifying `player.maxHp`, `player.rockets`, `cabinCapacity`, and `stepSalvoSystem()` projectile `damage` & splash match `resolveLoadoutEffects()`.
- Verify fresh saves disable `storm_surge` and active Storm Surge scales enemy/boss HP (`1.25x`), fire rate (`1.2x`), and storm wind (`1.4x`).

### 3. Automated Playwright E2E Gameplay & Layout Sweep
- Extend headless Chromium (`--use-angle=swiftshader` + `?renderer=2d`) checks beyond boot timings:
  - Fly each map for >= `30s` active input, asserting zero uncaught errors, zero `NaN` transforms, `toast` dwell >= `2.0s` without overwrites, `forwardVesselGroup` presence on Stages 1/2/3/5/7, and `view.waterMesh.position.y > 4.0` during Stage 7 flood peak.
  - Assert HUD non-overlap & horizontal overflow `<= 0 px` at `1280x800`, `768x1024`, and `390x844` (including visible `#touch-controls` showing `#touch-suppress` Coolant `>= 44x44 px`), plus Orion `orion-web-capture` + `web-render-reviewer` inspection for UI polish waves.

### 4. Gamepad & Input Regression Gate (`tests/input.test.mjs`)
- Inject mock `navigator.getGamepads()` fixtures testing full flight coverage: `moveX`, `moveZ`, `aimX`, `aimZ`, `climb`, `descend`, `suppress` (Coolant), `firing`, `rocketHold`, `shield`, `flare`, `boost`, `wingmateCmd`.

### 5. Structured Human Playtest Protocol (Kids + Experienced Players)
1. **Family Playtest (`Niko & Kyrie` cohort, ages 7-12, untouched save)**: Measure unassisted time-to-first-rescue on Stage 1 (Target: `< 45s`, `0` verbal explanations needed from adult), frustration points in Stages 4-7, and spontaneous desire to press `"Next Level"` after Stage 1 & Stage 3.
2. **Arcade Veteran Session (`Pilot / Ace / Storm Surge`)**: 30-minute timed playthrough focusing on Airplane Mode (`Stage 4/6`), Salvo targeting feel, Boss telegraph fairness (`Stage 1, 6, 9, 10`), Forward Vessel tactical offloads, and post-victory Storm Surge replay motivation.

---

## Deliverable 12: Comprehensive Implementation Roadmap

### Wave 1: Truth, Trust & P0 Quick Wins (Days 1-3 | Low Risk, Highest Immediate ROI)
- **Items**: `GAME-01`, `GAME-02`, `GAME-03`, `GAME-04`, `GAME-05`, `GAME-26`.
- **Outcome**: Real-campaign smoke suite (`missionOverhaul: true`) guards the tree; Stages 2-10 stop hijacking frame 1; Stage 9 no longer traps obeying players in flak+icing; Rank-3 Keystones + `Thermobaric` apply full live stats; Mobile & Gamepad gain Coolant & vertical controls; HTML/config free of banned long dashes.
- **Exit Gate**: Updated `npm test` + real-campaign `campaign-smoke.mjs` 100% pass; Playwright checks confirm `#touch-suppress` and Stage 9 safe envelope.

### Wave 2: Wire Every Promised Set-Piece & Clear First-Impression Friction (Days 4-8 | Stage Completeness)
- **Items**: `GAME-07`, `GAME-08`, `GAME-09`, `GAME-10`, `GAME-11`, `GAME-12`, `GAME-13`, `GAME-14`.
- **Outcome**: All 10 stage set-pieces actually work cleanly on screen (`Stage 1` instant launch + milestone tips, `Stage 2` fast train + barricade, `Stage 4` live canyon SAM lock, `Stage 5` default-on cable car, `Stage 7` rising 3D floodwater, `Stages 1/2/3/5/7` visible 3D Extraction Cutters, `Storm Surge` properly gated & `1.25x` scaled, live Stage HUD state card active).
- **Exit Gate**: Every Stage 1-10 manual & Playwright playthrough confirms visual set-piece parity between simulation and 3D render.

### Wave 3: Single Sortie Director, Tactile Rescue & Boss Unification (Days 9-18 | Core Experience Transformation)
- **Items**: `GAME-06`, `GAME-15`, `GAME-16`, `GAME-17`, `GAME-22`, `GAME-23`.
- **Outcome**: Overlapping alert soup replaced by calm, rhythmic `SortieDirector` (`max 1` active crisis); all 10 bosses project unified 3D ground telegraphs with distinct shield breaks; roofs feature animated waving survivors + ascending rescue baskets; crisp 3D cannon cursor magnetism + impact sparks; `#rescue-strip` slimmed cleanly (`0` mobile portrait clipping); audio priority ducking.
- **Exit Gate**: 30s mid-sortie telemetry shows <= `2` crises/min and `0` toast overwrites; `web-render-reviewer` confirms `0` mobile HUD overlaps; veteran + kid playtest confirms major flow & combat jump.

### Wave 4: Fixed-Wing Mastery, Co-Pilot Soul, Mission Variety & Family Assist (Days 19-28 | Studio Finish)
- **Items**: `GAME-18`, `GAME-19`, `GAME-20`, `GAME-21`, `GAME-24`, `GAME-25`.
- **Outcome**: `Airplane` gets `computeArenaSoftBank` & low-pass touch-and-go FARP/Sling ops; choosing `Niko` or `Kyrie` puts the sibling on wing with distinct co-pilot dialogue & `[G]/[B]` visual clarity; 10 stages diversify into 4 distinct win-condition templates; Hangar 3D aircraft displays installed rank upgrades; Settings provides dignified *Celeste*-style **Co-Pilot Assist** & custom keybinds.
- **Exit Gate**: Full 10-stage playthroughs across Helicopter, Airplane, Kid Assist, and Ace Storm Surge meet every acceptance criterion cleanly (`Target Overall Score: 8.8+ / 10`).
