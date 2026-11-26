# Wave 0 Gameplay Verification & Execution Plan (`GAME-01..GAME-26`)

- **Agent**: `gameplay-dir` (Agent 01: Gameplay & Game Design Director)
- **Worktree**: `/home/orion/.worktrees/codex/nc-studio-gameplay` (branch `codex/nc-studio-gameplay`)
- **Audited Baseline Commit**: `4d15f5905ea6d9090221573881b4846c6dc89bc7`
- **Baseline Test Verification**: `npm test` -> `604/604` unit tests passing; stock `node tests/campaign-smoke.mjs helicopter rookie --start-stage=0 --stage-count=2` passing (`missionOverhaul` disabled by default).
- **Source of Truth Consumed**: All documents and evidence artifacts under `docs/gameplay-audit-20261125/` (`README.md`, `01-findings-catalog.md`, `02-level-mission-scorecards.md`, `03-mechanics-and-engagement.md`, `04-research-and-creative-vision.md`, `05-roadmap-dependencies-validation.md`, `backlog.json`, `evidence/campaign-overhaul-sim.json`, `evidence/supplement-sim.json`, `evidence/playtest-telemetry.json`, `evidence/supplement-browser.json`).

---

## 1. Current-State Verification of All 26 Gameplay Findings (`4d15f59`)

Every finding (`GAME-01` through `GAME-26`) was re-probed directly against live source code and tests on `4d15f59`:

| ID | Priority | Verification Status on `4d15f59` | Reproduced Root Cause & Exact File/Line Evidence | Wave Assignment |
|---|---|---|---|---|
| `GAME-01` | P0 | **CONFIRMED** | `tests/campaign-smoke.mjs:238-246` instantiates `new FlightGame({ stage, difficulty, craftType, seed })` with defaults (`missionOverhaul = false`, `urgentRescues = false`, `hotExtraction = false`, `fromInputController = false`, no Keystones, no `stormSurge`), while live `src/main.js:1866-1878` enables all overhaul systems. | **Wave 1 (Slice 7)** |
| `GAME-02` | P0 | **CONFIRMED** | `src/mission-expansion.js:51-77` (`updateSlingLoad`) checks `dist(p, pickup) <= 18 && p.y <= 22` with `sling.cooldown = 0`. `FlightGame` spawns at `(base.x, base.z, y = 18)`, so Frame 1 (`t = 0.017s`) auto-loads the heavy crate across Stages 2-10 (`stage >= 1`), clamping speed by `0.78x` and inertia by `1.32x` immediately. Also lacks `sling.podPose` for 3D slung cargo rendering. | **Wave 1 (Slice 2)** |
| `GAME-03` | P0 | **CONFIRMED** | Stage 9 (`Borealis`) `src/missions/missions-late.js:230-295` requires `y >= 27 m` to avoid `2.8s` EMP control loss, while `src/game.js:990` fires high-altitude flak at `y > 26 m` and `src/mission-expansion.js:614` applies Phase 2+ frost drag at `y >= 24 m` (`icingCeiling: 24`). In addition, `altWeatherShift` (`src/mission-expansion.js:173-204`) runs even during boss phases and can compress safe altitude corridors below `5 m`. | **Wave 1 (Slice 3)** |
| `GAME-04` | P0 | **CONFIRMED** | `FlightGame` constructor (`src/game.js:85-100,137`) omits `specializations` and resolves `loadoutEffects` with `specializations: {}`. `src/main.js:283-299` mutates `flightGame.specializations` and `flightGame.loadoutEffects` after construction, leaving `player.maxHp`, `player.hp`, `player.rockets`, and `sarState.cabinCapacity` stale. `src/salvo-lock.js:228-236` and `src/game.js:1265` ignore `loadoutEffects.rocketDamageMult`. Cabin capacity formulas diverge across `src/progression-tree.js:291`, `src/mission-overhaul.js:33-38`, and `src/gameplay-state.js:65-67`. | **Wave 1 (Slice 4)** |
| `GAME-05` | P0 | **CONFIRMED** | `src/input.js` binds Coolant (`suppress`) only to keyboard `KeyQ` and altitude (`climb`/`descend`) only to `KeyR/KeyF/KeyE/KeyC`, with zero mobile touch buttons or gamepad buttons. On the simulation side, `FlightGame.updateFlight` (`src/game.js:1749`) reads `input?.vertical` directly when `allowSmartDrive` is false instead of normalizing `{ climb, descend, altitude }`, does not accept `{ coolant }` / `triggerCoolant()`, and exposes no structured `game.actionState` for HUD touch/gamepad indicators. | **Wave 1 Sim (Slice 6)** + `ui-input` Wave 1 DOM/Input |
| `GAME-06` | P1 (Mandate 8.1/8.2) | **CONFIRMED** | Independent timers fire in sequence at `t = 20s` (`escortDefense` in `src/mission-expansion.js:95`), `t = 22s` (`radioChoice` in `src/mission-overhaul.js:252`), `t = 24s` (`triggerDynamicUrgentCall` in `src/mission-overhaul.js:186`, stacking a second urgent timer even while the initial `55s` Golden Hour is active), and `t = 28s` (`altWeatherShift` in `src/mission-expansion.js:184`). Stage 1 (`src/missions/missions-early.js:88-112`) emits 3 onboarding prompts within `3.2s` while hovering at spawn. `FlightGame.emit()` (`src/game.js:522`) pushes flat events with no priority tiers, dwell protection, or `notificationQueue`. | **Wave 1 (Slice 5)** |
| `GAME-07` | P1 | **CONFIRMED** | Stage 7 (`Floodwall`) computes `lateMissionSlice.floodCrestY` (`-0.2` rising to `5.8`) in `src/missions/missions-late.js:76-128`, drowning rooftop survivors, but `FlightGame` never exposes unified `game.floodLevelY` for `src/view.js` to elevate the 3D district water plane. | **Wave 1 Sim (Slice 6)** + `graphics-dir` Wave 2 Mesh Bind |
| `GAME-08` | P1 | **CONFIRMED** | Stage 4 (`Canyon`) `src/missions/missions-early.js:311` writes `game.samLock = Math.max(game.samLock ?? 0, slice.radarLockProgress)` inside `updateStageOverhaul`, then `src/game.js:1135` executes `this.samLock = maxSamLock`, unconditionally overwriting `samLock` back to `0` when no SAM ground vehicle is locked, and `slice.radarLocked` fires no ridge SAM missile. | **Wave 1 (Slice 6)** |
| `GAME-09` | P1 | **CONFIRMED** | Stage 2 (`Skyway`) sets `slice.trainSpeedMult = 1.45` in `src/missions/missions-early.js:186`, but `FlightGame.updateMovingRescues()` (`src/game.js:316`) advances train rescues from raw `this.time` (`r.platform.speed * this.time`) without integrating `trainSpeedMult`. | **Wave 1 (Slice 6)** |
| `GAME-10` | P1 | **CONFIRMED** | Stage 5 (`Frostline`) computes `slice.pendulumOffset` in `src/missions/missions-early.js:383` with zero readers, and `enableCableRescue(this)` (`src/frostline-cable.js:27`) is never auto-enabled when `missionOverhaul === true`. | **Wave 1 (Slice 6)** |
| `GAME-11` | P1 | **CONFIRMED** | `getEarlyMissionHudState(game)` (`src/missions/missions-early.js:433`) and `getLateMissionHudState(game)` (`src/missions/missions-late.js:312`) are exported and unit-tested in isolation, but have zero callers in `src/game.js` or `src/main.js`. | **Wave 1 Sim (`game.missionMechanicHud`, Slice 6)** + `ui-input` Wave 2 HUD Render |
| `GAME-12` | P1 | **CONFIRMED** | Stage 8 (`Blackout`) `src/blackout-ring.js` places 4 static perimeter generator meshes around the district without registering gameplay objective/destructible nodes or coupling destruction to blackout spotlight suppression and city restoration. | **Wave 2** (`gameplay-dir` + `mission-world`) |
| `GAME-13` | P1 | **CONFIRMED** | Stage 6 (`Wildfire`) `src/wildfire-tender-crossing.js` animates cosmetic bridge tenders on a loop disconnected from `lateMissionSlice.firebreakSaved`, enemy fire, or bridge escort bonuses. | **Wave 2** (`gameplay-dir` + `mission-world`) |
| `GAME-14` | P1 | **CONFIRMED** | `stormSurge` (`src/game.js:138`, `src/main.js:285`) sets `scoreMult *= 1.35` when assigned via `main.js` (and `1.0x` when passed directly to `new FlightGame({ stormSurge: true })`), while never scaling `rules.enemyHealth`, `rules.enemyFire`, boss HP, or `rules.windForceMult`. | **Wave 1 (Slice 4)** |
| `GAME-15` | P1 | **CONFIRMED** | Stages 1, 6, and 10 (`Harbor Warden`, `Daybreak`, `Tempest`) run `stepNc27BossEncounter` (`src/nc27-boss-encounters.js:116-198`), updating `boss.encounter` without populating `boss.bossTelegraph`. As a result, `src/view.js:2729` (`updateBossTelegraph`) hides the 3D ground telegraph ring/corridor (`group.visible = false`) on flagship bosses. | **Wave 1 Sim (Slice 6)** + `graphics-dir` Wave 2 Polish |
| `GAME-16` | P1 | **CONFIRMED** | Stage 1 (`Harbor`) spawns ~18 defensive threats + 9 survivors (forcing 2 cabin trips on Mission 1) + boss + hot extraction (~160s Rookie clear), while late stages (`7-10`) spike lethality (`0` Rookie deaths in Stages 1-6 vs `8` deaths in Stages 7-10 in `playtest-telemetry.json`). | **Wave 2** |
| `GAME-17` | P2 | **CONFIRMED** | Stage 3 (`Refinery`) `convoy_corridor` (`src/missions/missions-early.js:209-256`) advances an abstract `convoyProgress` float rather than spawning physical armored fuel trucks along the refinery causeway with individual HP bars. | **Wave 2** |
| `GAME-18` | P2 | **CONFIRMED** | Stages 9 (`Borealis`) and 10 (`Citadel`) (`src/mission-overhaul.js:90-108`) share near-identical 3-step `lockType: 'zone'` objective recipes (`comms -> aa_grid -> command`), diluting finale variety. | **Wave 2** |
| `GAME-19` | P2 (Mandate 8.7) | **CONFIRMED** | `computeArenaSoftBank` (`src/smart-flight.js:284`) is exported and unit-tested but never wired into `FlightGame.updateFlight` (`src/game.js:1810-1820`), and hover-centric overhaul objectives (`zone` locks, `sensorBeacons`, forward offload) penalize fixed-wing speed unless given low-pass / fly-through alternatives. | **Wave 1 Sim (`computeArenaSoftBank` + low-pass hooks, Slice 6)** + Wave 2 Polish |
| `GAME-20` | P2 | **CONFIRMED** | `src/smart-flight.js:58-77` (`computeSmartAltitude`) gently auto-centers altitude unless manual vertical keys are held (`manualHoldTimer`), reducing low-altitude terrain-masking urgency. | **Wave 2** |
| `GAME-21` | P2 | **CONFIRMED** | Rank-3 Keystones (`src/progression-tree.js:68-140`) only modify passive stat numbers rather than granting signature tactical procs/cooldowns (e.g., `reactive_shield` burst, `flare_winch` SAM spoof on winch, `micro_salvo` multi-paint). | **Wave 2** |
| `GAME-22` | P2 | **CONFIRMED** | Combat kills, armor breaks, boss phase transitions, and cabin full extractions (`src/game.js`) emit events without micro-hitstop / impact impulse state hooks for camera/VFX/audio punch. | **Wave 2** (`gameplay-dir` + `graphics-dir` + `audio-dir`) |
| `GAME-23` | P2 | **CONFIRMED** | Enemy jets (`src/air-combat.js:85-160`) execute simple circular pursuit turns without lead-intercept vectors, break-off dives when damaged, or distinct missile-lock warning stages. | **Wave 2** |
| `GAME-24` | P2 | **CONFIRMED** | Sortie rewards (`src/game.js`, `src/progression-tree.js`) award flat salvage from score/rescues without speed-chain multipliers, zero-casualty bonuses, or set-piece mastery medals (`Bronze/Silver/Gold`). | **Wave 2** |
| `GAME-25` | P2 | **CONFIRMED** | Wind drift (`src/game.js:760-835`) applies uniform global X/Z drift without localized updraft/downdraft pockets or pre-gust warning vectors. | **Wave 2** |
| `GAME-26` | P3 (Hard Rule) | **CONFIRMED** | Unicode long dashes (`U+2013`, `U+2014`) verified in `src/config.js:37-38`, `src/game.js:885`, `src/rescue-contract.js:45`, `src/rescue-feedback.js:44` (owned by `gameplay-dir`), plus `index.html`, `src/main.js`, `src/flight-guide.js` (`ui-input`) and `src/ember-settlement.js` (`mission-world`). | **Wave 1 Owned Files (Slice 1)** + Peer Sweeps |

---

## 2. Cross-Agent State & Integration Contracts Exposed in Wave 1

To maintain strict file boundaries in Wave 1 (zero edits to `src/input.js`, `index.html`, HUD CSS, `src/main.js`, `src/view.js`, `src/audio.js`, or `src/world*.js`), `FlightGame` exposes clean, backwards-compatible state fields and methods:

### 2.1 Contracts for `ui-input` (`src/input.js`, `index.html`, `src/main.js`, HUD CSS)
1. **Priority Notification Queue (`game.activeNotification`, `game.notificationQueue`, enriched `game.events`)**:
   - Every emitted gameplay event in `game.events` continues to include `{ type, payload, time }` AND is now enriched with `{ priority, priorityLabel, channel, minDwellMs, message }`:
     - `0` (`P0_CRITICAL`): Boss phase/telegraph, EMP pulse, SAM lock, flood surge drown risk, low-HP warning, mission intro. `minDwellMs = 3200`.
     - `1` (`P1_MISSION`): Primary objective step clear, boss spawn/defeat, Golden Hour start/expire, hot extraction ready, radio choice prompt. `minDwellMs = 2600`.
     - `2` (`P2_TACTICAL`): Sling load/deliver, FARP captured, weather shift, escort wave, thermal/coolant status. `minDwellMs = 1800`.
     - `3` (`P3_CHATTER`): Routine wingmate chatter, individual pickup/salvo minor callouts. `minDwellMs = 1100`.
   - `game.activeNotification`: `{ id, type, payload, message, priority, priorityLabel, channel, startedAt, expiresAt, minDwellUntil } | null` - guaranteed never to be clobbered by a numerically lower-importance (`priority > current.priority`) event before `minDwellUntil`. Displaced or deferred important alerts wait in `game.notificationQueue` (bounded, deduplicated by `channel`/`type`, expired stale items pruned).
2. **Coolant & Altitude Action Hooks (`game.actionState`, `game.triggerCoolant()`, normalized `input`)**:
   - `FlightGame` accepts `{ suppress: true }` OR `{ coolant: true }` in `step(dt, input)` AND exposes imperative `game.triggerCoolant()` (returns `boolean` whether coolant dump activated) so mobile touch buttons or gamepad bindings can either set input flags or invoke `triggerCoolant()`.
   - `FlightGame.updateFlight` normalizes `{ vertical }`, `{ altitude }`, and `{ climb, descend }` consistently regardless of `fromInputController`, so virtual touch climb/descend buttons and gamepad triggers/bumpers work identically in manual and smart-flight modes.
   - `game.actionState` updated every tick:
     ```js
     {
       coolantAvailable: boolean, // stage thermal hazard active & coolant ready
       coolantReady: boolean,     // cooldown <= 0
       coolantCooldown: number,   // seconds remaining (0..18)
       coolantActive: boolean,    // active suppression window
       altitudeMeters: number,    // rounded current player.y
       safeAltitudeMin: number,   // current safe corridor floor
       safeAltitudeMax: number,   // current safe corridor ceiling
       climbAvailable: boolean,   // player.y < MAX_FLIGHT_ALTITUDE - 0.5
       descendAvailable: boolean, // player.y > MIN_SAFE_FLOOR
     }
     ```
3. **Unified Stage Set-Piece HUD State (`game.missionMechanicHud`)**:
   - Updated every tick on `FlightGame`: returns `{ label, status, detail, meter, urgent, stageKey } | null` bridging `getEarlyMissionHudState(this)` (Stages 1-5) and `getLateMissionHudState(this)` (Stages 6-10) so `ui-input` can render stage-unique set-piece telemetry in a single HUD slot without importing mission internals.
4. **Zero-Edit `main.js` Progression & Storm Surge Sync**:
   - Reactive setters on `FlightGame` (`specializations`, `loadoutEffects`, `stormSurge`) plus `game.applyProgressionState({ upgrades, specializations, tacticalMod, stormSurge })` ensure `main.js:attachProgressionState` automatically updates player HP, rockets, cabin capacity, enemy/boss HP, fire rate, and wind multipliers during `'briefing'` with zero changes required in `src/main.js`.

### 2.2 Contracts for `graphics-dir` (`src/view.js`)
1. **Slung Cargo 3D Pose (`game.slingMission.podPose`)**:
   - `{ active: boolean, kind: string | null, x: number, y: number, z: number, angleX: number, angleZ: number, cableLength: number }` updated every tick from helicopter position + pendulum sway (`player.cableAngleX/Z`) so `view.js` can bind a 3D slung crate/pod + taut cable under the fuselage.
2. **Dynamic Floodwater Level (`game.floodLevelY`)**:
   - Live scalar water elevation in meters: tracks `lateMissionSlice.floodCrestY` (`-0.2` -> `5.8`) on Stage 7 (`Floodwall`) and `layout.waterY ?? -0.75` on other stages so `view.js` can drive water plane Y directly from `game.floodLevelY`.
3. **Unified Boss 3D Ground Telegraphs (`game.boss.bossTelegraph`)**:
   - `nc27` bosses on Stages 1 (`Harbor Warden`), 6 (`Daybreak`), and 10 (`Tempest`) now populate `boss.bossTelegraph` (`{ kind, phase, progress, x, z, radius, angle, width, length }`) matching the exact schema already consumed by `src/view.js:2729` (`updateBossTelegraph`) and `src/view.js:1431` (`CORE OPEN` lock ring), without altering `boss.encounter`.

### 2.3 Contracts for `mission-world` (`src/world*.js`, `src/blackout-ring.js`, `src/wildfire-tender-crossing.js`)
- Safe altitude corridor query `game.getSafeAltitudeBand()` (`{ minY, maxY, width, activeHazards }`) guarantees `width >= 5.0 m` at all times for obstacle/props clearance checks.
- Wave 2 hooks reserved for Stage 8 generator nodes (`GAME-12`) and Stage 6 tender escort (`GAME-13`).

### 2.4 Contracts for `audio-dir` (`src/audio.js`)
- Priority tags (`priority`, `channel`) on `game.events` allow audio ducking / priority cue routing (`P0_CRITICAL` cues never dropped by `P3_CHATTER`), and new `canyonSamFired` / `empSafeWindow` / `coolantDumped` cues carry spatial `{ x, z }` coordinates.

---

## 3. Exact Vertical TDD Slice Plan (`GAME-01..GAME-26`)

### Wave 1 Execution Slices (Implemented & Verified Now on `codex/nc-studio-gameplay`)
Each slice follows strict `RED -> GREEN` vertical TDD (write failing test -> run & observe failure -> implement minimal production code -> run & observe pass):

1. **Slice 1 - `GAME-26` (Gameplay-Owned Typography Hygiene)**:
   - Add failing test scanning all gameplay-owned `src/` modules for `U+2013`, `U+2014`, `U+2015`.
   - Scrub long dashes in `src/config.js`, `src/game.js`, `src/rescue-contract.js`, `src/rescue-feedback.js`, and align `tests/altitude-controls.test.mjs`.
2. **Slice 2 - `GAME-02` (Sling-Load Frame-1 Auto-Attach Fix & 3D Pod Pose)**:
   - Require intentional descent (`y <= 16.5 m`, below `CRUISE_ALTITUDE = 18 m`) before initial base departure (`departedBase`), while preserving `y <= 22 m` pickup on return trips and captured FARP pads. Expose live `slingMission.podPose`.
3. **Slice 3 - `GAME-03` (Stage 9 Altitude Conflict Resolution & `>= 5 m` Safe Corridor Invariant)**:
   - Suppress high-altitude flak (`> 26 m`), Phase 2+ frost drag (`>= 24 m`), and `high_lightning` weather shifts during `Borealis` EMP `telegraph`/`pulse` plus a `4.0s` post-pulse descent grace window (`empSafeUntil`), and honor low-altitude glacial cover (`y <= 13.5 m` or `lowCover`) as a second valid EMP counter. Pause `altWeatherShift` during boss fights and enforce `getSafeAltitudeBand().width >= 5.0 m` across all 10 stages.
4. **Slice 4 - `GAME-04` + `GAME-14` (Rank-3 Keystones, Rocket Damage Mult, Cabin Unification & Storm Surge Combat Scaling)**:
   - Accept `specializations` and `stormSurge` in `FlightGame` constructor AND reactive post-construction setters/`applyProgressionState`.
   - Propagate `loadoutEffects.rocketDamageMult` in `src/salvo-lock.js` (`stepSalvoSystem`) and splash damage in `src/game.js`.
   - Unify cabin capacity across `progression-tree.js`, `mission-overhaul.js`, and `FlightGame` (`rescue_bulkhead` grants `+1` seat up to cap `6`).
   - Make `stormSurge: true` scale enemy HP (`1.25x`), boss HP (`1.25x`), enemy fire rate (`1.2x`), wind force (`1.4x`), and score (`1.35x`, idempotent).
5. **Slice 5 - `GAME-06` + Mandate 8.2 (`SortieDirector` Crisis Budget & Priority Notification Queue)**:
   - Create `src/sortie-director.js` managing `activeNotification`, `notificationQueue`, event priority/dwell tagging, and `maxConcurrentCrises = 1` spacing across optional timed crises (`escortDefense`, `midSortieUrgent`, unresolved `radioChoice`), preventing double Golden Hour stacking and spacing Stage 1's onboarding prompts cleanly.
6. **Slice 6 - `GAME-05` (Sim), `GAME-07` (Sim), `GAME-08`, `GAME-09`, `GAME-10`, `GAME-11` (Sim), `GAME-15` (Sim)**:
   - Normalize `{ climb, descend, altitude, coolant }` inputs, add `game.triggerCoolant()` and `game.actionState` (`GAME-05` sim).
   - Expose `game.floodLevelY` (`GAME-07` sim) and `game.missionMechanicHud` (`GAME-11` sim).
   - Preserve Stage 4 `samLock` in `src/game.js` and launch ridge homing SAM on lock (`GAME-08`).
   - Integrate Stage 2 `trainSpeedMult` into `FlightGame.updateMovingRescues()` (`GAME-09`).
   - Auto-enable Stage 5 `cableRescue` with `pendulumOffset` sway when `missionOverhaul: true` (`GAME-10`).
   - Populate `boss.bossTelegraph` in `src/nc27-boss-encounters.js` (`Harbor Warden`, `Daybreak`, `Tempest`) (`GAME-15` sim).
7. **Slice 7 - `GAME-01` (Production-Parity Campaign Smoke Suite)**:
   - Upgrade `tests/campaign-smoke.mjs` to validate `missionOverhaul: true` (`urgentRescues: true`, `hotExtraction: true`, `fromInputController: true`), zone-lock objectives, relay pylons, Rank-3 Keystones, and Storm Surge across all 10 stages (Helicopter & Airplane, Rookie & Ace), enforcing per-tick invariants (`no frame-1 sling load`, `safeAltitudeBand.width >= 5 m`, `concurrentCrises <= 1`).

### Wave 2 Queued Gameplay Slices (Post-Wave-1 Integration)
- **Wave 2A (Set-Piece World Coupling & Campaign Pacing)**: `GAME-12` (Stage 8 destructible blackout generator ring with `mission-world`), `GAME-13` (Stage 6 wildfire tender escort with `mission-world`), `GAME-16` (Stage 1 onboarding pacing & Stages 7-10 lethality curve smoothing), `GAME-17` (Stage 3 physical fuel convoy trucks), `GAME-18` (Stage 9 vs Stage 10 distinct objective architecture).
- **Wave 2B (Craft Identity, Combat AI, Keystones & Mastery)**: `GAME-19` (Airplane Fulton/airdrop & strafing identity), `GAME-20` (Smart-Flight terrain-contour opt-in tuning), `GAME-21` (Keystone active tactical procs), `GAME-22` (Hitstop & armor-break game-feel hooks with `graphics-dir` & `audio-dir`), `GAME-23` (Dogfight lead-pursuit & missile-lock AI), `GAME-24` (Mastery medals & speed-rescue chain economy), `GAME-25` (Localized wind gusts, updrafts & pre-gust telemetry).

---

## 4. Wave 2 Complete Gameplay & Campaign Realization (`26/26` `GAME-01..GAME-26` Shipped)

In Wave 2 on `codex/nc-studio-gameplay` (stacked cleanly above Wave 1 commit `e5af011`), all remaining simulation, progression, save-migration, AI, set-piece, and game-feel items were implemented across 6 `RED -> GREEN` vertical TDD slices in `tests/wave2-gameplay-complete.test.mjs`:

1. **Wave 2 Slice 1 - Legitimate Storm Surge Unlock, v3-v7 Save Compatibility, & Co-Pilot Assist Mode (`GAME-14`, `GAME-25`, Section 8.8)**:
   - Fixed `isStormSurgeUnlocked(progress)` (`src/progression-tree.js`) and `recordMission` (`src/progress.js`) so earning S-rank on Stage 1 unlocks Ace difficulty (`aceUnlocked = true`) without prematurely unlocking post-campaign Storm Surge (`campaignVictory === true` or Stage 10 record required when `campaigns` exists).
   - Verified lossless `v3`, `v4`, `v6`, and `v7` save normalization and `encodeBackup`/`decodeBackup` round-trips preserving `assist` (`infiniteLives`, `calmHazards`, `autoGuard`, `steadyCable`, `winchAssist`).
   - Wired `assist` into `FlightGame` (`src/game.js`) so `infiniteLives` restores hull without losing lives or triggering defeat, `calmHazards` halves hazard/wind intensity and extends hazard warning grace `+1.2s`, `autoGuard` engages emergency shield on lethal damage, and `steadyCable` zeroes Stage 5 gondola pendulum sway.
2. **Wave 2 Slice 2 - 4 Structural Campaign Templates, Non-Consecutive Boss Defenses, Stage 2 Barricade Spark, & Pacing (`GAME-06`, `GAME-09`, `GAME-12`, `GAME-15`, `GAME-20`)**:
   - Shipped 4 structural campaign templates (`T1_FIRST_RESPONSE`, `T2_DISASTER_RACE`, `T3_BLACKOUT_INFILTRATION`, `T4_FORTRESS_SIEGE`) on `sortieDirector.templateId` while preserving exact `75` campaign evacuees across Stages 1-10, and raised `minCrisisSpacingSeconds` to `18s` (`>= 18s`).
   - Diversified Phase 2 boss defenses (`BOSS_DEFENSE_BY_STAGE` in `src/mission-overhaul.js`: `relay_pylons`, `wing_escort`, `ew_jammer_node`, `cryo_vent_armor`, `citadel_bastion`, `thermal_overcharge`, `caldera_seeker_wing`) so zero two consecutive stages repeat dual `relay_pylons`, differentiated Stage 9 vs Stage 10 primary lock recipes, smoothed Rookie incoming damage ramp (`<= 1.35x` at Stage 10), and added Stage 2 `trainBarricadeImpact` spark/stall cue (`src/missions/missions-early.js`).
3. **Wave 2 Slice 3 - Interactive Set-Piece Simulation (`blackoutGenerators`, `tenderEscort`, `convoyVehicles`)**:
   - Registered 4 destructible perimeter `blackoutGenerators` on blackout stages (`src/mission-expansion.js`, `src/game.js`), dimming spotlight sweep range per node destroyed (`+200`), awarding `+300` `blackoutGridCleared` bonus and opening boss core window when all 4 drop.
   - Coupled Stage 8 `updateTenderCrossing` to `tenderEscort` (`+350` `tenderBridgeSaved` bonus + `18s` firebreak cooling).
   - Spawned 2 physical moving `convoyVehicles` along convoy routes taking real raider damage and awarding `+250` per intact truck at mission completion.
4. **Wave 2 Slice 4 - Sibling Pilot Asymmetry & Vocal Wingmate Agency (`GAME-19`, `GAME-21`)**:
   - Enriched `PILOTS` (`src/config.js`) and `FlightGame.pilotTraits`: Niko (`SUNBIRD`, wingmate `BLUEJAY`) grants `+10%` winch hoist speed, extra hover stability grace, and tighter cable damping; Kyrie (`BLUEJAY`, wingmate `SUNBIRD`) grants `+10%` boost energy recharge and `+12%` faster salvo lock painting (`src/salvo-lock.js`).
   - Added first-join `[G]`/`[B]` `wingmatePrompt`, warm `P3_CHATTER` inverse `siblingCallout` banter on join/clean offload, and `2.0s` `game.wingmateAction` (`>= 1.8s` 3D beam/dome origin & target coordinates + `wingmateOrder` spatial payload in both stock and `missionOverhaul` modes).
5. **Wave 2 Slice 5 - Fixed-Wing Mastery, Terrain-Contour Smart-Flight, & Dogfight Lead/Parallax (`GAME-17`, `GAME-18`)**:
   - Enabled `>= 25 m/s` fixed-wing FARP flyover capture (`<= 2` passes without slowing below `18 m/s`), single-pass sling snatch/drop, and `skyhookSnatch` / `player.skyhookActiveUntil`.
   - Added `terrain_contour` mode in `computeSmartAltitudeCommand` (`src/smart-flight.js`) preserving nap-of-the-earth `lowCover` stealth (`<= 13.2 m`) while still climbing immediately ahead of rising obstacles.
   - Fixed 3D ground-raycast cursor elevation aim-lock parallax (`src/game.js` `weapons()`) for airborne targets (`y = 4..36 m`), and added interceptor lead-pursuit shooting plus `evasiveBreakUntil` high-bank break-turns when dogfighters drop below `55%` HP.
6. **Wave 2 Slice 6 - All 8 Active Rank-3 Keystones, Survivor Staging & Hoist Basket, Upgrade Pod Profile, Mastery Medals, & Wind Columns (`GAME-04`, `GAME-16`, `GAME-17`, `GAME-22`, `GAME-24`, `GAME-25`)**:
   - Shipped active tactical procs across all 8 Rank-3 Specialist Keystones (`reactive_shield` shockwave pulse, `rescue_bulkhead` full-cabin shield guard, `overclock_barrels` 6th-volley overdrive crit, `ion_arc_rounds` chain arc & shield drain, `vectored_thrusters` `0.46s` evade + energy refund, `acoustic_hover` `0.65x` hover stealth, `micro_salvo` `6`-lock salvo & `-20%` paint interval, `thermobaric_warhead` shield-cracking concussion stagger).
   - Added step-by-step `r.visibleSurvivors` on shelters, ascending `game.hoistState` (`renderer2dReady: true` cable/basket coordinates), `shieldDeflect` / `armorBreak` (with `reduceMotion`-safe micro-hitstop) / `rescueCelebration` cues, `getUpgradeVisualProfile` (`game.upgradeVisuals`), `stats.masteryMedal` (`gold`/`silver`/`bronze`), `speedChainBonus`, `zeroCasualtyBonus`, `stats.aeroFlags`, and `game.windTelemetry` (pre-gust `gustWarningSeconds`, volcanic/fire `inUpdraft`, and storm-cell `inDowndraft`).
