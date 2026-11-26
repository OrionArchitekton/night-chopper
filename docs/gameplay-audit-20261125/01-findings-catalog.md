# Deliverable 3: Evidence-Backed Gameplay Findings Catalog (`GAME-01` to `GAME-26`)

All findings below are audited against canonical commit `4d15f5905ea6d9090221573881b4846c6dc89bc7` (`v7.0.0`) using direct source inspection, automated test execution, real-campaign simulation ([campaign-overhaul-sim.json](./evidence/campaign-overhaul-sim.json), [supplement-sim.json](./evidence/supplement-sim.json)), and hands-on browser playtesting ([playtest-telemetry.json](./evidence/playtest-telemetry.json), [supplement-browser.json](./evidence/supplement-browser.json)).

Each item carries Orion release severity (`BLOCKING`, `WARNING`, `INFO`), triage priority (`P0`, `P1`, `P2`, `P3`), classification (`Quick Win` vs `Foundational Redesign`), and all execution fields required for multi-agent backlog orchestration ([backlog.json](./backlog.json)).

---

## Summary Index

| ID | Severity | Priority | Classification | Complexity | Title |
| --- | --- | --- | --- | --- | --- |
| `GAME-01` | `BLOCKING` | `P0` | Quick Win | `S` | Campaign smoke suite tests `missionOverhaul: false` instead of the shipped game |
| `GAME-02` | `BLOCKING` | `P0` | Quick Win | `S` | Frame-1 Sling-Load auto-triggers at spawn on Stages 2-10 with zero 3D pod visual |
| `GAME-03` | `BLOCKING` | `P0` | Quick Win | `S` | Contradictory altitude envelopes trap Stage 9 players between EMP, flak, and icing |
| `GAME-04` | `BLOCKING` | `P0` | Quick Win | `S` | Rank-3 Specialist Keystones fail to apply live hull, rocket, and damage bonuses |
| `GAME-05` | `BLOCKING` | `P0` | Quick Win | `S` | Touch and Gamepad inputs omit Coolant and Gamepad omits vertical climb/descend |
| `GAME-06` | `BLOCKING` | `P0` | Foundational Redesign | `L` | Triple-stacked mechanic soup floods one toast slot and causes cognitive overload |
| `GAME-07` | `BLOCKING` | `P1` | Quick Win | `M` | Stage 7 Flood Surge locks dry 9 m rooftops while 3D water remains static at -0.75 m |
| `GAME-08` | `WARNING` | `P1` | Quick Win | `S` | Stage 4 Canyon SAM lock progress is overwritten to 0 on the same simulation tick |
| `GAME-09` | `WARNING` | `P1` | Quick Win | `S` | Stage 2 Runaway Express speed multiplier is ignored and train simply parks |
| `GAME-10` | `WARNING` | `P1` | Quick Win | `M` | Stage 5 Swinging Gondola is hidden behind an unchecked opt-in modal box |
| `GAME-11` | `WARNING` | `P1` | Quick Win | `S` | Exported Early/Late Mission HUD state helpers have zero callers in `src/main.js` |
| `GAME-12` | `WARNING` | `P1` | Quick Win | `M` | Stage 1 Hot Launch is still gated by a 1,349-char modal and collides 3 prompts in 3.5s |
| `GAME-13` | `WARNING` | `P1` | Quick Win | `M` | Forward Extraction Vessels exist in math only with zero 3D mesh or radar icon |
| `GAME-14` | `WARNING` | `P1` | Quick Win | `S` | Storm Surge NG+ mode unlocks at Stage 1 and ignores configured combat/wind multipliers |
| `GAME-15` | `WARNING` | `P1` | Foundational Redesign | `L` | Split boss engine bypasses 3D ground telegraphs on Stages 1, 6, and 10 and repeats 2 pylons |
| `GAME-16` | `WARNING` | `P1` | Foundational Redesign | `L` | Rescue experience lacks human survivor animation, hoist basket drama, and radio warmth |
| `GAME-17` | `WARNING` | `P1` | Foundational Redesign | `L` | Combat aiming parallax, flat patrol AI, and thin cannon impact feel limit depth |
| `GAME-18` | `WARNING` | `P2` | Foundational Redesign | `L` | Airplane flight fights small arena scale, dead soft-bank code, and stationary FARP hovers |
| `GAME-19` | `WARNING` | `P2` | Foundational Redesign | `M` | Pilot choice (`Niko` vs `Kyrie`) lacks gameplay identity, dialogue, or co-pilot synergy |
| `GAME-20` | `WARNING` | `P2` | Foundational Redesign | `XL` | Uniform 10-stage win loop (`Clear Zones -> 2 Pylons -> Boss -> Exfil`) flattens variety |
| `GAME-21` | `WARNING` | `P2` | Quick Win | `M` | Wingmate Relay (`G`) and Doctrine (`B`) arrive unceremoniously with faint 3D agency |
| `GAME-22` | `WARNING` | `P2` | Quick Win | `M` | Top status strip packs 18+ competing badges and portrait mobile clips bottom HUD panels |
| `GAME-23` | `INFO` | `P2` | Foundational Redesign | `M` | Audio mix lacks crisis priority ducking, boss musical motifs, and human voice-radio cues |
| `GAME-24` | `INFO` | `P2` | Foundational Redesign | `M` | Mission transitions are text-heavy dialogs with static Hangar aircraft presentation |
| `GAME-25` | `INFO` | `P3` | Quick Win | `M` | Family accessibility lacks modular Assist Mode toggles and custom keybindings |
| `GAME-26` | `INFO` | `P3` | Quick Win | `S` | Shipped HTML/config contains raw `U+2013` en-dashes (`NC-07` mark) against house rule |

---

## P0 Findings (`BLOCKING` Integrity, Broken Promises & Controls)

### `GAME-01`: Campaign smoke suite tests `missionOverhaul: false` instead of the shipped game
- **Severity**: `BLOCKING` | **Priority**: `P0` | **Classification**: `Quick Win` | **Complexity**: `S`
- **Current Behavior & Supporting Evidence**:
  - `tests/campaign-smoke.mjs:49` instantiates `new FlightGame({ aircraft, difficulty, stage, upgrades })` using constructor defaults `missionOverhaul = false` (`src/game.js:41`), `urgentRescues = false`, and omits `fromInputController: true` in scripted inputs (`tests/campaign-smoke.mjs`).
  - Live Campaign in `src/main.js:590` always launches with `missionOverhaul: true, urgentRescues: true, hotExtraction: true` and `input.sample()` sets `fromInputController: true`.
  - Consequently, `60/60` smoke completion (`evidence/campaign-smoke.log`) never exercises zone locks, relay pylons, FARP capture, reverse sling-load, escort raiders, sensor beacons, altitude weather shifts, Stage 2-10 slice hazards, or smart collective drive, allowing `GAME-02`, `GAME-03`, `GAME-04`, `GAME-07`, `GAME-08`, and `GAME-09` to ship undetected.
- **Proposed Improvement**: Update `tests/campaign-smoke.mjs` to run an overhaul-enabled smoke sweep (`missionOverhaul: true, urgentRescues: true, hotExtraction: true, fromInputController: true`) alongside assertions covering zero frame-1 unwanted sling triggering, reachable safe altitude bands, Rank-3 keystone parity, and Storm Surge gating.
- **Expected Player Impact**: Prevents silent regressions between unit-tested subsystems and the game real players actually launch.
- **Affected Systems & Files**: Automated regression harness (`tests/campaign-smoke.mjs`, `package.json`).
- **Dependencies**: `None` (prerequisite gate for validating `GAME-02` through `GAME-14`).
- **Measurable Acceptance Criteria**:
  1. `node tests/campaign-smoke.mjs` executes both stock and `missionOverhaul: true` 10-stage sweeps for helicopter and airplane across Rookie and Ace with 100% completion (`0` timeouts, `0` unwinnable locks).
  2. Test fails if any mission completes with unhandled `NaN`, stuck cargo, or zero `safeAltitudeBand` width.
- **Regression Risks**: Scripted autopilot in `campaign-smoke.mjs` will need logic to break zone-lock guards and relay pylons when `missionOverhaul: true` is active.
- **Validation Method**:
  - *Automated*: Run `node tests/campaign-smoke.mjs` verifying real-campaign completion in <15s.
  - *Manual*: Confirm a regression injected into `mission-overhaul.js` or `mission-expansion.js` fails `campaign-smoke.mjs`.

### `GAME-02`: Frame-1 Sling-Load auto-triggers at spawn on Stages 2-10 with zero 3D pod visual
- **Severity**: `BLOCKING` | **Priority**: `P0` | **Classification**: `Quick Win` | **Complexity**: `S`
- **Current Behavior & Supporting Evidence**:
  - In `src/mission-expansion.js:372-382`, `updateExpansion()` checks `nearLoadZone = dist(p, game.mission.base) < 12 || ...` and `!sling.carrying && nearLoadZone && p.y <= 24`.
  - Every stage spawns the player at `...this.mission.base` (`src/game.js:141`, `dist = 0`) at `y = CRUISE_ALTITUDE = 18` (`<= 24`).
  - Therefore, on the very first simulation frame (`t = 0.016s`) of Stages 2 through 10 (`stage >= 1`), `slingMission.carrying` flips `true` and emits `slingLoaded` (`evidence/campaign-overhaul-sim.json`: confirmed across stages `2,3,4,5,6,7,8,9,10`).
  - In browser playtesting (`evidence/playtest-telemetry.json:770`, screenshots `05-stage03-blackout-nvg.png` and `08-stage09-polar-crown-ace.png`), `SLING POD LOADED (...)` immediately overwrites the 4.8s level introduction toast (`main.js:462`), switches `#flight-objective`, and attaches phantom cargo with **no 3D sling pod or tether** rendered under the aircraft (`src/view.js`).
- **Proposed Improvement**:
  1. Require the player to either opt into Sling-Load during the sortie, leave the spawn pad radius (`> 22 m`) and return intentionally for pickup, OR enforce a `missionElapsed >= 12s` and distinct pickup pad / visual cradle trigger.
  2. Add a lightweight 3D slung crate/pod mesh attached to the bottom of `winchCable` whenever `game.slingMission?.carrying` is active (`src/view.js`).
- **Expected Player Impact**: Eliminates frame-1 confusion, preserves mission intro readability, and makes sling supply runs visually legible and intentional.
- **Affected Systems & Files**: `src/mission-expansion.js`, `src/view.js`, `src/main.js`.
- **Dependencies**: `GAME-01`.
- **Measurable Acceptance Criteria**:
  1. For `t <= 5s` on Stages 2-10 when hovering untouched at spawn, `game.slingMission.carrying === false` and zero `slingLoaded` toast overwrites the mission intro toast.
  2. When carrying a sling pod (`slingMission.carrying === true`), a 3D crate/pod group tracks below player world coordinates in WebGL2 view.
- **Regression Risks**: Moving the sling pickup off spawn slightly lengthens optional sling completion time; preserve generous `400` point + hull + rocket reward.
- **Validation Method**:
  - *Automated*: Add assertion to real-campaign smoke/unit test verifying `slingLoaded` does not fire at `t = 0..2s` after takeoff.
  - *Manual*: Play Stage 2 and Stage 3 in browser, confirm intro toast survives 4s+ cleanly and visible sling crate hangs underneath when picked up.

### `GAME-03`: Contradictory altitude envelopes trap Stage 9 players between EMP, flak, and icing
- **Severity**: `BLOCKING` | **Priority**: `P0` | **Classification**: `Quick Win` | **Complexity**: `S`
- **Current Behavior & Supporting Evidence**:
  - In Stage 9 (`Polar Crown`), `src/missions/missions-late.js:735` emits `BOREALIS EMP WAVE CHARGING - SHIELD [Q], FLARE [X], OR CLIMB >27 M` (`empSafeCeilingY = 27`).
  - Simultaneously, `src/mission-expansion.js:614-616` applies heavy wing icing whenever `Borealis` is at `phase >= 1` and `p.y > 23` (`p.icing += dt * 0.085`), while `src/game.js:989-1000` fires `HIGH-ALT FLAK BURST · DROP BELOW 24 M` whenever `p.y > 24`.
  - In our verified Stage 9 test (`evidence/supplement-sim.json`), obeying the HUD prompt at `28 m` for `6s` produced **`0.51` (`51%`) wing icing** AND **`4` high-alt flak bursts**, killing an unprotected Pilot helicopter **twice in 6 seconds** (`lives: 3 -> 1`, `evidence/campaign-overhaul-sim.json`).
  - Separately, `altWeatherShift` (`src/mission-expansion.js:505-532`) triggers `LOW-DECK THERMAL HAZE · CLIMB ABOVE 18 M!` on all stages, conflicting directly with low-cover stealth missions (Stage 3/4/7 `p.y < 13.5 m`) and flak ceilings (`<= 24 m`).
- **Proposed Improvement**:
  1. Invert Borealis EMP dodge altitude or coordinate layers cleanly: either move Stage 9 EMP safe pocket **low** (`BELOW 13 M` glacial canyon floor hug) OR temporarily suppress Borealis icing + high-alt flak during the 3.5s EMP climb telegraph (`empCycle === 'telegraph' || 'pulse'`).
  2. Make `altWeatherShift` terrain- and mission-aware (disable `low_haze >18m` while low rooftop winching or flak/radar ceiling hazards are active; replace with visible storm corridors rather than flat altitude clamps).
- **Expected Player Impact**: Restores player trust: obeying an urgent boss counter-prompt always rewards evasion rather than punishing with stacked fatal hazards.
- **Affected Systems & Files**: `src/missions/missions-late.js`, `src/mission-expansion.js`, `src/game.js`, `src/smart-flight.js`.
- **Dependencies**: `GAME-01`.
- **Measurable Acceptance Criteria**:
  1. Static/runtime invariant across all 10 stages and all boss phases: at every second of gameplay there exists at least a `5 m` continuous altitude corridor `[safeMinY, safeMaxY]` receiving zero altitude-punishment hazards (icing, flak, thermal haze, or SAM ceiling lock).
  2. Following `Borealis` counter-instruction for 6s incurs `0` flak warnings and `0` icing accumulation.
- **Regression Risks**: Changing Stage 9 safe ceiling must update `missions-late.test.mjs` expectations and `getLateMissionHudState` copy consistently.
- **Validation Method**:
  - *Automated*: Add an altitude-corridor invariant test across Stages 1-10 in all active boss/weather phases.
  - *Manual*: Reach Borealis Phase 2 in browser (`Stage 9`), follow HUD prompt cleanly, and verify zero flak/icing overlap.

### `GAME-04`: Rank-3 Specialist Keystones fail to apply live hull, rocket, and damage bonuses
- **Severity**: `BLOCKING` | **Priority**: `P0` | **Classification**: `Quick Win` | **Complexity**: `S`
- **Current Behavior & Supporting Evidence**:
  - `src/main.js:590` (`580`, `585`) calls `attachProgressionState(new FlightGame({..., upgrades}), stageUpgrades)`. `FlightGame`'s constructor (`src/game.js:93-142`) receives the default `specializations = {}`, computes `this.loadoutEffects`, and permanently initializes `player.maxHp` (`140`), `player.hp`, `player.rockets` (`142`), and `sarState.cabinCapacity` (`103-113`) **before** `attachProgressionState()` (`src/main.js:292`) mutates `flightGame.loadoutEffects` after construction!
  - Furthermore, `src/salvo-lock.js:116` and `167` hardcode rocket damage as `ord.damage * glassScale`, ignoring `game.loadoutEffects?.rocketDamageMult`.
  - Additionally, `src/gameplay-state.js:32-34` awards `+1/+2` cabin seats for `upgrades.armor >= 2 / >= 3` while `src/progression-tree.js:291` calculates `cabinCapacity = Math.min(6, 4 + mod + bulkhead)`, creating a two-source-of-truth discrepancy where `rescue_bulkhead` grants `+0` effective seats once `armor` hits Rank 3 (`sarCabinCapacity: 6` either way).
  - Live probe proof (`evidence/campaign-overhaul-sim.json`): With `armor/guns/rotor/rockets = 3`, `reactive_shield` expected `255` maxHp -> live initialized **`220`** (-35 HP missing); `micro_salvo` expected `20` rockets -> live initialized **`18`** (-2 rockets missing); `thermobaric_warhead` expected `123.5` rocket damage (`95 * 1.3`) -> live `stepSalvoSystem` fired **`95`** (-30% damage missing).
- **Proposed Improvement**:
  1. Pass `specializations: progress.specializations` and `stormSurge` directly into `new FlightGame({...})` inside `src/main.js:580, 585, 590`.
  2. Multiply `ord.damage * glassScale * (game.loadoutEffects?.rocketDamageMult ?? 1)` in `src/salvo-lock.js:116, 167` (and verify `rocketSplashMult` applies identically in `game.js` rocket splash explosion radius!).
  3. Unify cabin capacity authority into `resolveLoadoutEffects` (raise max cap to `7` or shift Rank-3 `armor` bonus vs `rescue_bulkhead` so choosing `Evac Bulkhead` always gives a tangible `+1` or `+2` seat gain over `Reactive Hull`).
- **Expected Player Impact**: Late-campaign and replay builds feel dramatically rewarding; Rank-3 specialist choices genuinely change survival, alpha strike, and cabin logistics.
- **Affected Systems & Files**: `src/main.js`, `src/game.js`, `src/salvo-lock.js`, `src/progression-tree.js`, `src/gameplay-state.js`.
- **Dependencies**: `GAME-01`.
- **Measurable Acceptance Criteria**:
  1. Live `FlightGame` created via `startMission()` matches `resolveLoadoutEffects()` 100% on `player.maxHp`, `player.hp`, `player.rockets`, `cabinCapacity`, and fired rocket `damage` & splash radius.
  2. Selecting `Evac Bulkhead` yields strictly `+1` cabin seat compared to `Reactive Hull` at identical upgrade ranks.
- **Regression Risks**: Check existing `tests/progression-tree.test.mjs` and `tests/sar-extraction.test.mjs` cabin assertions when unifying cap logic.
- **Validation Method**:
  - *Automated*: Add `startMission()` + `stepSalvoSystem()` integration assertions for all 8 Rank-3 Keystones.
  - *Manual*: Equip `Thermobaric Warhead` + `Reactive Hull` in Hangar, launch Stage 1, and inspect HUD hull (`255 HP` scaled) and rocket one-shot thresholds.

### `GAME-05`: Touch and Gamepad inputs omit Coolant and Gamepad omits vertical climb/descend
- **Severity**: `BLOCKING` | **Priority**: `P0` | **Classification**: `Quick Win` | **Complexity**: `S`
- **Current Behavior & Supporting Evidence**:
  - `index.html:166` defines `8` touch buttons (`#touch-climb`, `#touch-descend`, `#touch-flare`, `#touch-shield`, `#touch-wingmateCmd`, `#touch-boost`, `#touch-rocket`, `#touch-fire`). There is **no `#touch-suppress` button** (`evidence/playtest-telemetry.json:800-813`, confirmed visually in `12-mobile-touch-controls-active.png` even while `#coolant-status` displays `READY` directly above the controls!). Mobile players cannot clear `rotorStress` / `icing`, cool Stage 8 `firebreaks`, stagger `Firebrand`/`Downpour`/`Tempest`, or trigger `Coolant Winch Boost`.
  - In `src/input.js:408-478`, `_pollGamepad()` initializes `suppress: false`, `climb: false`, `descend: false` and never sets any of them across all `0..15` button mappings (`firing`, `rocket`, `shield`, `flare`, `boost`, `wingmateCmd`, `wingmateDoctrine`, `visor`, `camera`, `pause`). Controller players cannot climb (`>24m`), descend (`<12m` low cover or rooftop landings), or deploy Coolant.
- **Proposed Improvement**:
  1. Add `#touch-suppress` (`COOLANT`) button into the `touch-zone-tactical` cluster in `index.html:166` (keeping `>= 44px` tap targets) and wire its cooldown readout in `main.js:updateHUD()`.
  2. Map standard gamepad controls cleanly in `src/input.js:_pollGamepad()` (for instance: D-pad Up/Down `buttons[12]/buttons[13]` or Left/Right shoulder sticks for Climb/Descend, `L3`/`B`/`Y` chord or spare bumper/menu mapping for Coolant, shifting camera/relay to dedicated face/dpad chord with clear Settings legend).
- **Expected Player Impact**: Gives mobile and controller players full mechanical parity, eliminating unfair Stage 5/8/9/10 blocks and boss counter lockouts.
- **Affected Systems & Files**: `index.html`, `src/input.js`, `src/main.js`, `src/mobile-polish.css`.
- **Dependencies**: `None`.
- **Measurable Acceptance Criteria**:
  1. `#touch-controls` exposes an interactive `#touch-suppress` button (`>= 44x44px` hit box) that triggers `input.suppress` and decrements `#coolant-status`.
  2. `_pollGamepad()` drives `climb`, `descend`, and `suppress` to `true` under synthetic standard-gamepad button presses, verified by unit tests.
- **Regression Risks**: Adding a 4th button in `touch-zone-tactical` at `390x844` must respect spacing rules so buttons do not overlap `#touch-boost`/`#touch-rocket`.
- **Validation Method**:
  - *Automated*: Extend `tests/input.test.mjs` with synthetic Gamepad `climb`/`descend`/`suppress` tests and DOM check for `#touch-suppress`.
  - *Manual*: Tap `COOLANT` on `390x844` mobile layout and verify Borealis/Firebrand icing purge.

### `GAME-06`: Triple-stacked mechanic soup floods one toast slot and causes cognitive overload
- **Severity**: `BLOCKING` | **Priority**: `P0` | **Classification**: `Foundational Redesign` | **Complexity**: `L`
- **Current Behavior & Supporting Evidence**:
  - Four separate simulation engines update simultaneously in `FlightGame.tick` (`src/game.js:1973-1975`): base hazards/weather (`game.js`), stage overhaul (`mission-overhaul.js`: zone locks, urgent rescues, radio dispatches with 7.5s expiry, seeker pods, relay pylons), stage expansion (`mission-expansion.js`: FARP, sling-load, escort ambush, sensor beacons, dropships, alt-weather shifts, bonus spotters), and biome slices (`afterlight-slice`, `missions-early`, `missions-late`).
  - Live `campaign-overhaul-sim.json` shows stages emitting **6 to 11 distinct interrupt text alerts within the first 45s** (`Stage 2: 6`, `Stage 6: 8`, `Stage 9: 8`), all funneling through `toast(text, ms)` in `src/main.js` which unconditionally overwrites `#toast` (`main.js:1465-1518`) while `#expansion-status` (`main.js:1137-1161`) uses an `if / else if` cascade that hides active objectives behind higher-priority ones.
- **Proposed Improvement**:
  - Architect a **Single Sortie Director (`src/sortie-director.js`)** governing every stage with:
    1. **Active Crisis Budget (`maxConcurrentCrises = 1`)**: Never launch an `Escort Ambush`, `Dropship`, `Urgent Rescue`, and `Radio Choice` inside the same 15-second window; queue secondary beats cleanly after the active beat resolves.
    2. **Three-Channel HUD Separation**: Reserve `#toast` for immediate micro-confirmations (`+250 PERFECT`), place **one** active side mission card in the right-hand slot, and move Radio Comms `[1]/[2]` into a persistent non-expiring (or paused-decay when in combat) tactical strip.
    3. **Pause `altWeatherShift` & random `Dropship` spawns during Boss Phases** so the climactic duel stays focused on the boss and final extraction.
- **Expected Player Impact**: Transforms frantic alert spam into crisp, legible hero moments where players always know *why* a siren is sounding and *what* one decision matters right now.
- **Affected Systems & Files**: `src/game.js`, `src/mission-overhaul.js`, `src/mission-expansion.js`, `src/main.js`, new `src/sortie-director.js`.
- **Dependencies**: `GAME-01`, `GAME-02`, `GAME-11`.
- **Measurable Acceptance Criteria**:
  1. Across a 60s simulated sortie on any stage (`missionOverhaul: true`), two interrupting crisis notifications never overwrite the same `#toast` container within `< 2.5s` of each other.
  2. Peak concurrent timed sub-objectives never exceed `1` outside explicit final Exfil.
- **Regression Risks**: Care needed not to starve optional score opportunities (e.g., radio orders or streak bonuses) needed for Ace S-rank pacing.
- **Validation Method**:
  - *Automated*: Add a `maxConcurrentCrises <= 1` and minimum toast dwell invariant check to `campaign-smoke.mjs`.
  - *Manual*: Play Stage 6 & Stage 9 start-to-finish and verify human players can read every alert without pausing.

---

## P1 Findings (Unwired Set-Pieces, Boss Clarity, Combat & Rescue Fantasy)

### `GAME-07`: Stage 7 Flood Surge locks dry 9 m rooftops while 3D water remains static at -0.75 m
- **Severity**: `BLOCKING` | **Priority**: `P1` | **Classification**: `Quick Win` | **Complexity**: `M`
- **Current Behavior & Supporting Evidence**:
  - In `src/missions/missions-late.js:518-550`, Stage 7 (`Rainfall Basin`) raises `slice.floodCrestY` up to `9.5 m`, marking low sites (`y <= 9 m`) as `submerged` (`evidence/campaign-overhaul-sim.json`: at `t=50s`, `floodCrestY` freezes pickups).
  - However, `src/view.js` and `src/district-water.js` keep rendered 3D basin water flat at `y = -0.75 m` (`07-stage07-rainfall-basin.png`), and `getLateMissionHudState(game)` (`missions-late.js:998`) has `0` callers in `src/main.js`. Players therefore see dry rooftops above dry streets mysteriously refusing winch pickup with no rising water level or crest meter.
- **Proposed Improvement**: Bind `view.js` water plane Y-position and shoreline foam meshes to `game.lateMissionSlice.floodCrestY` (clamped smoothly to `0..9.2 m` with translucent flood shader over streets/low slabs) and display a single clean Flood Crest gauge via `getLateMissionHudState`.
- **Expected Player Impact**: Turns Rainfall Basin's headline disaster mechanic from an invisible arbitrary lock into an unforgettable race against rising dark floodwaters.
- **Affected Systems & Files**: `src/missions/missions-late.js`, `src/view.js`, `src/district-water.js`, `src/main.js`.
- **Dependencies**: `GAME-11`.
- **Measurable Acceptance Criteria**: When `floodCrestY` reaches `9.5 m`, rendered 3D water plane Y tracks `floodCrestY` within `+-0.2 m`, submerging streets visually, and flooding recedes immediately when the floodgate destructible clears.
- **Regression Risks**: Rising water mesh must not Z-fight with `foundation-plinths` or occlude underwater rescue indicators (`elevationOffset`).
- **Validation Method**:
  - *Automated*: Assert `view.waterMesh.position.y` increases monotonically during Stage 7 `rising` phase.
  - *Manual*: Screenshot Stage 7 at `t = 5s` vs `t = 48s` showing visibly flooded avenues.

### `GAME-08`: Stage 4 Canyon SAM lock progress is overwritten to 0 on the same simulation tick
- **Severity**: `WARNING` | **Priority**: `P1` | **Classification**: `Quick Win` | **Complexity**: `S`
- **Current Behavior & Supporting Evidence**:
  - `FlightGame.tick()` calls `updateEarlyMissionSlice(this, dt)` at `src/game.js:1973`, which computes `slice.radarLockProgress` (climbing `0 -> 1.0` above `22 m` in Ember Ridge) and assigns `game.samLock = slice.radarLockProgress`.
  - Just 6 lines later (`src/game.js:1979`), `this.updateEnemies()` executes `this.samLock = maxSamLock` (`src/game.js:1135`), overwriting `game.samLock` back to `0` whenever no ground SAM battery is actively locking.
  - Verified live in `evidence/campaign-overhaul-sim.json`: while climbing above `22 m` on Stage 4 (`y = 24.06 m`), `sliceLock` hits `1.000` by `t = 3s`, yet `game.samLock` stays **`0.000` across all 15 seconds**, suppressing the HUD threat pointer, radar lock sonar pitch (`main.js:1581`), and physical missile launch!
- **Proposed Improvement**: Combine `this.samLock = Math.max(maxSamLock, this.earlySlice?.radarLockProgress || 0)` at `src/game.js:1135`, spawn a real homing canyon missile from the northern ridge anchor when `canyonRadarLock` triggers, and tie clearing it cleanly to `radar` / `capacitor` destruction or Flare `[X]`.
- **Expected Player Impact**: Gives Ember Ridge real low-level canyon-hugging tension instead of fake cosmetic telemetry.
- **Affected Systems & Files**: `src/game.js`, `src/missions/missions-early.js`.
- **Dependencies**: `GAME-01`.
- **Measurable Acceptance Criteria**: Hovering at `y = 24 m` in Stage 4 produces `game.samLock >= 0.7` within 3s and launches a physical `sam` projectile on lock completion unless suppressed or below `21 m`.
- **Regression Risks**: Ensure Stage 4 spawn/cruise smart altitude (`smart-flight.js`) keeps bots/beginners safely below the `22 m` threshold so the missile doesn't ambush first-time players blindly.
- **Validation Method**:
  - *Automated*: Add lock + missile spawn test in `tests/missions-early.test.mjs`.
  - *Manual*: Fly above canyon rim (`25 m`) on Stage 4 and confirm audio tone, red threat pointer, and flare decoy interaction.

### `GAME-09`: Stage 2 Runaway Express speed multiplier is ignored and train simply parks
- **Severity**: `WARNING` | **Priority**: `P1` | **Classification**: `Quick Win` | **Complexity**: `S`
- **Current Behavior & Supporting Evidence**:
  - `missions-early.js` transitions Stage 2 (`Neon Crossing`) into `train_intercept` and sets `slice.trainSpeedMult = 1.45` (`evidence/campaign-overhaul-sim.json:204`).
  - `FlightGame.updateMovingRescues()` (`src/game.js:323`) updates platform positions exclusively with `samplePlatform(r.platform, this.time)`, ignoring `earlySlice.trainSpeedMult`, and `config.js:59` defines `speed: 6, loop: false`.
  - In our probe (`campaign-overhaul-sim.json:170-241`), the train moves at linear `6 m/s` from `x = -76 -> +74 -> 27`, then sits completely motionless at `x = 27` (`t = 35..40s`) with zero barricade impact, derailment flash, or urgency.
- **Proposed Improvement**: Integrate accumulated virtual train distance `trainClock += dt * (this.earlySlice?.trainSpeedMult || 1)` in `updateMovingRescues()` for Stage 2, tie `barricadeBlocksRoute` destructible physically to the track end/viaduct crossing so failing to shoot the barricade triggers a visible sparks/halt impact (with temporary rescue stall rather than softlock), and reward early interception with `+300` bonus.
- **Expected Player Impact**: Turns the Elevated Skytrain from a slow shuttle into a thrilling action set-piece (*"shoot the barricade before the train hits!"*).
- **Affected Systems & Files**: `src/game.js`, `src/missions/missions-early.js`, `src/view.js`.
- **Dependencies**: `GAME-11`.
- **Measurable Acceptance Criteria**: When `trainSpeedMult === 1.45`, measured train displacement rate increases by `1.45x` vs `1.0x`, and destroying the track barricade clears the stall condition cleanly.
- **Regression Risks**: Increased train speed must keep Helicopter auto-match velocity (`platform.vx` in `game.js:1842`) capped inside achievable player boost envelope (`<= 14 m/s`).
- **Validation Method**:
  - *Automated*: Unit test checking Stage 2 train `dx/dt` before vs after `train_intercept`.
  - *Manual*: Play Stage 2 cleanly both breaking the barricade early and letting the train strike it.

### `GAME-10`: Stage 5 Swinging Gondola is hidden behind an unchecked opt-in modal box
- **Severity**: `WARNING` | **Priority**: `P1` | **Classification**: `Quick Win` | **Complexity**: `M`
- **Current Behavior & Supporting Evidence**:
  - Despite `recommendation-coverage.md` (`SEC-03`: `"Activate Frostline swinging gondola in main campaign"`), `src/main.js:417, 442` renders `#cable-route` as an optional, unchecked checkbox (`hasCableCheckbox: true, cableChecked: false` verified in `playtest-telemetry.json`) inside the Stage 5 briefing dialog.
  - Meanwhile, `missions-early.js:359` updates `slice.pendulumOffset` and `slice.windForce`, which have zero consumers in `src/game.js` (`updateMovingRescues` calls uncoupled `cablePose(this.time)`) or `src/view.js`. Default players playing Stage 5 never experience the swinging gondola!
- **Proposed Improvement**: Make the Frostline cable gondola active by default in Campaign Stage 5 (retaining an Assist toggle for steady-mode accessibility if needed), wire `pendulumOffset` lateral sway cleanly to gondola pose & aircraft gust drift inside the gorge, and highlight the cableway pylons visually.
- **Expected Player Impact**: Restores Frostline's unique vertical/pendulum rescue identity (`hovering beside a swaying suspended cable car over an ice gorge`) for 100% of players.
- **Affected Systems & Files**: `src/main.js`, `src/game.js`, `src/frostline-cable.js`, `src/missions/missions-early.js`.
- **Dependencies**: `GAME-11`.
- **Measurable Acceptance Criteria**: Starting Stage 5 without touching optional checkboxes spawns `game.cableRescue` actively oscillating in 3D, with lateral pendulum sway observable across both simulation and WebGL camera.
- **Regression Risks**: Keep Helicopter winch-assist envelope generous around the gondola so slight sway feels exciting rather than unfair to Rookie players.
- **Validation Method**:
  - *Automated*: Assert `Boolean(game.cableRescue) === true` on default Stage 5 launch; verify `tests/frostline-cable.test.mjs`.
  - *Manual*: Launch Stage 5 without toggling modal checkboxes and hoist survivor directly off moving gondola.

### `GAME-11`: Exported Early/Late Mission HUD state helpers have zero callers in `src/main.js`
- **Severity**: `WARNING` | **Priority**: `P1` | **Classification**: `Quick Win` | **Complexity**: `S`
- **Current Behavior & Supporting Evidence**:
  - `src/missions/missions-early.js:540` (`getEarlyMissionHudState`) and `src/missions/missions-late.js:965` (`getLateMissionHudState`) build polished HUD state contracts (`GATE SEALED`, `CREST 9.5M`, `TENDER %`, `ICEBREAKER %`, `EMP 3.2s`, `CALDERA PHASE`).
  - Searching all of `src/` shows **0 imports and 0 callers** for both helpers outside `tests/missions-early.test.mjs` and `tests/missions-late.test.mjs`.
- **Proposed Improvement**: Import both helpers in `src/main.js` inside a dedicated single-slot **Mission Mechanic Card** (distinct from `#toast` and `#rescue-strip`) displaying Stage 1-10's primary set-piece meter (Crest Height, Tender Escort %, Icebreaker Armor, Breach Gate, etc.).
- **Expected Player Impact**: Players immediately see stage-specific progress without guessing why a gate, rooftop, or boss phase changed.
- **Affected Systems & Files**: `src/main.js`, `index.html`, `src/flight-hud.css`.
- **Dependencies**: `GAME-06`, `GAME-22`.
- **Measurable Acceptance Criteria**: Launching Stages 6, 7, 8, 9, or 10 displays live stage-slice state text matching `getLateMissionHudState(game)` in HUD DOM within 0.2s of state change.
- **Regression Risks**: Must share compact layout budget (`<= 2` HUD card slots) so HUD doesn't worsen portrait/laptop clutter (`GAME-22`).
- **Validation Method**:
  - *Automated*: Add Playwright assertion checking DOM card reflects `getLateMissionHudState(game).badge` on Stage 7 & 8.
  - *Manual*: Visually verify card legibility at `1280x800` and `390x844`.

### `GAME-12`: Stage 1 Hot Launch is still gated by a 1,349-char modal and collides 3 prompts in 3.5s
- **Severity**: `WARNING` | **Priority**: `P1` | **Classification**: `Quick Win` | **Complexity**: `M`
- **Current Behavior & Supporting Evidence**:
  - `startMission()` (`src/main.js:599`) invokes `enterMission(nextGame)` with `autoStart = false`, forcing brand-new players past:
    1. A dense Hangar with `8` configuration blocks open (`flight-loadout[open]` verified in `playtest-telemetry.json:10-70`, including premature `Storm Surge`),
    2. Up to `18.5 s` shader spin-up wait if clicked immediately (`after-metrics.json:28`, `SPINNING UP 3D DECK...`),
    3. A **1,349-character, 5-block blocking briefing dialog** (`02-stage01-briefing-gate.png`), AND
    4. Once airborne, `missions-early.js:183-195` triggers 3 tutorial prompts at hardcoded wall-clock instants (`0.42s`, `1.82s`, `3.52s` in `evidence/campaign-overhaul-sim.json`), plus `beginFlying()` (`main.js:462`) fires a 4.8s boss toast, leaving only the final toast visible before the player reaches Beacon 01!
  - Separately, Flight School (`src/main.js:653`) still states `"Your cabin holds 2-4 survivors"` and `index.html:113` hardcodes initial `#cabin-value` `"0/2"`, whereas actual capacity is `4-6` (`evidence/playtest-telemetry.json:71, 73`).
- **Proposed Improvement**:
  1. For Stage 1 first-time flight (when `progress` has `0` clears and not replaying), enable `autoStart = true` (skip modal straight into hover above South Quay), fold `Mod / Risk / Presets / Mode` behind a single compact `"Loadout & Modes"` accordion, and warm basic Stage 1 shaders lazily in background on Hangar focus.
  2. Trigger the 3 onboarding cues on **actual player actions** (1st: moved `> 8 m` -> pickup cue; 1st pickup -> Coast Guard Cutter offload cue; Boss spawn -> combat cue).
  3. Update Flight School and `index.html:113` text to `"4-6 survivors"` / `"0/4"`.
- **Expected Player Impact**: Cuts time-to-joy from ~20+ seconds of reading walls of text to <3 seconds of exhilarating flying, dramatically improving first-impression retention for kids and adults.
- **Affected Systems & Files**: `src/main.js`, `src/missions/missions-early.js`, `index.html`.
- **Dependencies**: `GAME-02`, `GAME-06`.
- **Measurable Acceptance Criteria**:
  1. Clicking `Fly level 1` on a fresh save enters active `playing` state cleanly without a 1,300-character modal barrier.
  2. Idle at spawn for 6s triggers at most `1` onboarding prompt until movement >8m occurs.
  3. Zero stale `"2-4"` or `"0/2"` cabin strings in `index.html` or `src/main.js`.
- **Regression Risks**: Keep Optional Contract selection accessible on Stage 1 replays (`records[0]` present) or inside a quick Hangar toggle.
- **Validation Method**:
  - *Automated*: Playwright first-boot test asserting `click(#launch) -> HUD playing` without `#overlay` blocking, and `0` stale `"2-4"` strings.
  - *Manual*: Watch a new player launch Stage 1 cold and time until first rescue hoist.

### `GAME-13`: Forward Extraction Vessels exist in math only with zero 3D mesh or radar icon
- **Severity**: `WARNING` | **Priority**: `P1` | **Classification**: `Quick Win` | **Complexity**: `M`
- **Current Behavior & Supporting Evidence**:
  - `src/missions/registry.js` and `src/rescue-contract.js:118` award extraction/offload on forward maritime vessels on **5 stages**: Stage 1 (`Coast Guard Cutter` at `92, 54`), Stage 2 (`Canal Command Launch` at `52, 0`), Stage 3 (`Afterlight Lifeboat Cutter` at `32, -8`), Stage 5 (`Fjord Icebreaker Launch` at `58, 4`), and Stage 7 (`Basin Rescue Barge` at `-8, -14`).
  - `src/game.js:214` (`activeServiceZoneKind()`) checks `dist(p, this.extractionZones.forwardVessel)` and works mathematically.
  - **Yet `src/view.js` contains zero rendering logic for `forwardVessel`** (whereas `farpPad` renders a glowing 3D pad + minimap square at `view.js:2800, 2982`)! Players told to offload at the Coast Guard Cutter literally fly toward empty dark ocean tiles with zero floating label, green/blue helipad deck, or radar marker!
- **Proposed Improvement**: Add a procedural 3D Cutter / Barge vessel group with a glowing cyan/blue `[H]` extraction pad ring, animated searchlight sweep, floating `CUTTER H` world label, and square radar blip whenever `game.extractionZones?.forwardVessel` exists (`src/view.js`, `src/main.js`).
- **Expected Player Impact**: Unlocks high-tension tactical triage (*"Do I sprint back across the map to Home Base or offload fast at the offshore Coast Guard Cutter mid-battle?"*).
- **Affected Systems & Files**: `src/view.js`, `src/main.js`, `src/world.js`.
- **Dependencies**: `None`.
- **Measurable Acceptance Criteria**: On Stages 1, 2, 3, 5, and 7, `view.forwardVesselGroup` renders non-null at exact `extractionZones.forwardVessel` world coordinates with visible beacon ring and minimap square icon.
- **Regression Risks**: Verify forward vessel `x, z` coordinates sit clear of terrain colliders (`navigability` test) and remain usable for Airplane low-pass offloading (`radius >= 12`).
- **Validation Method**:
  - *Automated*: Extend `tests/campaign-render.test.mjs` to assert `forwardVessel` mesh creation & radar projection on stages `0,1,2,4,6`.
  - *Manual*: Visually fly to `(92, 54)` in Stage 1 and offload onto the visible Cutter deck.

### `GAME-14`: Storm Surge NG+ mode unlocks at Stage 1 and ignores configured combat/wind multipliers
- **Severity**: `WARNING` | **Priority**: `P1` | **Classification**: `Quick Win` | **Complexity**: `S`
- **Current Behavior & Supporting Evidence**:
  - `STORM_SURGE_CONFIG` (`src/progression-tree.js:118-130`) declares `unlockCondition: 'campaign_victory'`, `scoreMult: 1.35`, `enemyHealthMult: 1.25`, `enemyFireRateMult: 1.2`, `windForceMult: 1.4`, and `bossHealthMult: 1.25`.
  - However, `src/main.js:241-249` injects the `Storm Surge` mode button unconditionally and leaves it enabled from `t = 0` on a brand-new save (`evidence/playtest-telemetry.json:28-31`, `stormSurgePrematureEntry` launched directly onto Level 1 on a locked save!).
  - Furthermore, `enemyHealthMult`, `enemyFireRateMult`, `windForceMult`, and `bossHealthMult` have **0 references in `src/game.js`**. Live simulation (`evidence/campaign-overhaul-sim.json`) confirmed Stage 1 Boss HP = **`320`** and Drone HP = **`64`** in both Pilot and Storm Surge (`1.0x`, not `1.25x`).
- **Proposed Improvement**:
  1. Gate the `Storm Surge` mode button (`disabled` with `"Clear Campaign to Unlock"` tooltip) behind `isStormSurgeUnlocked(progress)` while keeping Daily mode open as the taste-test preview.
  2. Wire `STORM_SURGE_CONFIG` multipliers (`enemyHealthMult`, `bossHealthMult`, `enemyFireRateMult`, `windForceMult`) cleanly into `FlightGame` constructor / `rules` and `windAt()` when `this.stormSurge === true`.
- **Expected Player Impact**: Makes beating Stage 10 earn a real, high-intensity replay tier worthy of its `+35% score` prestige badge.
- **Affected Systems & Files**: `src/main.js`, `src/game.js`, `src/progression-tree.js`.
- **Dependencies**: `GAME-01`.
- **Measurable Acceptance Criteria**:
  1. Fresh save (`aceUnlocked: false`, no Stage 10 record) disables `#mode-options [data-mode="storm_surge"]`.
  2. Active Storm Surge sortie spawns bosses at `Math.round(base * 1.25)` HP, enemies at `1.25x` HP, `1.2x` faster firing, and `1.4x` storm winds.
- **Regression Risks**: Update `after-metrics` / QA scripts that might launch Storm Surge without an unlocked save (seed unlocked save in tests).
- **Validation Method**:
  - *Automated*: Add Storm Surge multiplier & lock-gate tests in `tests/progression-tree.test.mjs`.
  - *Manual*: Confirm fresh Hangar greys out Storm Surge; unlocked save launches noticeably faster, stormier Storm Surge.

### `GAME-15`: Split boss engine bypasses 3D ground telegraphs on Stages 1, 6, and 10 and repeats 2 pylons
- **Severity**: `WARNING` | **Priority**: `P1` | **Classification**: `Foundational Redesign` | **Complexity**: `L`
- **Current Behavior & Supporting Evidence**:
  - `src/game.js:478` assigns both `e.encounter = createBossEncounter(e.name)` AND `e.signature = getBossSignatureConfig(e.name)`.
  - At `src/game.js:1039-1055`, `if (e.encounter) { updateBossEncounter(this, e, dt); } else { ... updateBiomeBossTelegraph(this, e, dt, signatureInRange); }`.
  - Verified live (`evidence/campaign-overhaul-sim.json`): Stages **1 (`Harbor Warden`), 6 (`Daybreak`), and 10 (`Tempest`)** take the `nc27-boss-encounters` branch (`usesNc27Encounter: true`), leaving `boss.bossTelegraph` permanently **`null`**, so `src/view.js:2729` draws zero 3D ground danger polygons for the opening, midpoint, and grand finale bosses! Conversely, Stages 2-5 and 7-9 lack `nc27`'s cleaner HUD phase label (`Core open · 3.2s`).
  - Meanwhile, `mission-overhaul.js` (`initStageOverhaul`) spawns the exact same **two cyan Relay Pylons** at 60% and 30% boss HP on nearly every boss, turning climax pacing repetitive.
- **Proposed Improvement**:
  - Unify `nc27-boss-encounters.js` and `boss-signatures.js` into one coherent Boss State Machine where **every boss (1-10)** projects clear 3D ground danger shapes (`view.js`), displays structured Core Open stagger windows (`main.js`), and differentiates Shield Breaking beyond identical dual pylons (e.g., Harbor Warden uses Harbor Crane Searchlight weakpoints; Crosswind uses Canal Lock Turbines; Tempest uses Dual Caldera Cooling Vents + Mobile Escort).
- **Expected Player Impact**: Gives every climax clear spatial dodge reads, dramatic 1.7x burst damage reward windows, and memorable spectacle from Stage 1 through Stage 10.
- **Affected Systems & Files**: `src/game.js`, `src/boss-signatures.js`, `src/nc27-boss-encounters.js`, `src/mission-overhaul.js`, `src/view.js`, `src/main.js`.
- **Dependencies**: `GAME-06`, `GAME-17`.
- **Measurable Acceptance Criteria**:
  1. All 10 bosses emit `bossTelegraph` 3D geometry during charge phases AND enter a distinct `coreOpen` punish state when weakpoints/counters break.
  2. No two consecutive bosses rely on the identical dual-crystal relay pylon shield break.
- **Regression Risks**: Must preserve `boss-encounters-all10.test.mjs` counterplay contracts (`flare`, `coolant`, `boost`, `coreOpen`).
- **Validation Method**:
  - *Automated*: Extend `tests/boss-encounters-all10.test.mjs` checking `boss.bossTelegraph` non-null across Stages 1-10.
  - *Manual*: Fight Harbor Warden, Blackout, Whiteout, and Tempest to confirm ground telegraph readability and varied shield-break pacing.

### `GAME-16`: Rescue experience lacks human survivor animation, hoist basket drama, and radio warmth
- **Severity**: `WARNING` | **Priority**: `P1` | **Classification**: `Foundational Redesign` | **Complexity**: `L`
- **Current Behavior & Supporting Evidence**:
  - Live screenshots (`03-stage01-active-flight-and-combat.png`, `07-stage07-rainfall-basin.png`, `08-stage09-polar-crown-ace.png`) show rescue zones dominated by cyan/green ground circles while survivors are tiny static figures; helicopter winch (`src/view.js:749`) lowers a thin line without an animated rescue basket/harness ascending toward the cabin door, and `?renderer=2d` drops `winchCable` altogether (`view.js:749`).
  - Partial shelter boarding (`stepShelterBoarding`) increments numeric `CABIN 1/4 -> 2/4` with minimal human callouts: players never hear *"Two kids aboard, one more engineer left on the east parapet!"*.
- **Proposed Improvement**:
  1. Render brighter animated survivor silhouettes waving glowsticks/signal flares until picked up, visually disappearing into an ascending animated hoist harness/basket along `winchCable` (or snappy Fulton Skyhook tether for Airplane!).
  2. Add subtle weight-and-relief juice on full offload at Base/Vessel (green deck flare burst + short warm co-pilot/medic thank-you line on `#toast` priority queue).
- **Expected Player Impact**: Re-centers the emotional soul of *Night Chopper*: you aren't collecting rotating geometry rings, you are pulling scared people off burning/flooded roofs to safety.
- **Affected Systems & Files**: `src/view.js`, `src/world*.js`, `src/rescue-feedback.js`, `src/main.js`.
- **Dependencies**: `GAME-06`, `GAME-13`.
- **Measurable Acceptance Criteria**: Rescuing each evacuee decrements visible 3D rooftop figure count in real time and renders hoist basket ascent from roof `y` to aircraft `y`.
- **Regression Risks**: Keep vertex/instanced count strictly within `>= 60 FPS` draw-call budget (`<= 250` calls).
- **Validation Method**:
  - *Automated*: Assert `survivorMeshGroup.children.filter(c => c.visible).length === site.remainingEvacuees` in render tests.
  - *Manual*: Capture close-camera hoist sequence on Stage 1 and Stage 3.

### `GAME-17`: Combat aiming parallax, flat patrol AI, and thin cannon impact feel limit depth
- **Severity**: `WARNING` | **Priority**: `P1` | **Classification**: `Foundational Redesign` | **Complexity**: `L`
- **Current Behavior & Supporting Evidence**:
  - `view.aimAt()` projects mouse pointer onto ground/flight reference planes; elevated air drones, jammers, and flying interceptors at `18-24 m` create 3D perspective parallax unless exact ray hitbox or `Space` auto-aim fires (`src/game.js:618-624`).
  - Non-boss patrol AI (`src/game.js:1072-1113`) orbits blindly toward player once `< 60-78 m` without telegraphed strafe lanes (except Stage 1 Harbor Interceptor) or coordinated Shield + Chaser escort formations beyond initial spawn proximity.
  - Multi-lock salvo (`salvo-lock.js`) dominates fights so heavily that cannons often feel secondary except when tapping `Space` to melt shields.
- **Proposed Improvement**:
  1. Add subtle 3D cylinder/sphere cursor aim-assist halo (`aimId` snap indicator around nearest enemy within 18px screen radius of mouse) so manual mouse aiming over elevated drones feels crisp and responsive in angled 3D view.
  2. Enhance visual hit confirmation (`floating sparks`, brief directional recoil kick on enemy fuselage, subtle metallic clink vs armor-break burst audio differentiation).
  3. Give Chasers/Interceptors brief laser-line dive tells and reward precision cannon bursts with small Rocket Ammo / Energy ticks (`Ace` skill loop).
- **Expected Player Impact**: Makes gunfighting feel snappy, readable, and satisfying even between Rocket Salvo cooldowns.
- **Affected Systems & Files**: `src/view.js`, `src/game.js`, `src/main.js`, `src/audio.js`.
- **Dependencies**: `GAME-15`.
- **Measurable Acceptance Criteria**: Screen-space raycast snapping selects enemies cleanly at any altitude `6-32 m`; armor-hit vs shield-block cues differ visually and acoustically in HUD/3D.
- **Regression Risks**: Guard `aimId` assist strength on `Ace` difficulty so precision shots still reward leading moving interceptors.
- **Validation Method**:
  - *Automated*: Add `view.aimAt` 3D altitude-parallax regression tests across `6 m` SAM and `24 m` Dropship targets.
  - *Manual*: Play Stage 2 and Stage 4 using Mouse + Click only (no `Space`) and measure hit accuracy vs current baseline.

---

## P2 Findings (Fixed-Wing Fit, Variety, HUD Polish, Audio & Co-Pilot Identity)

### `GAME-18`: Airplane flight fights small arena scale, dead soft-bank code, and stationary FARP hovers
- **Severity**: `WARNING` | **Priority**: `P2` | **Classification**: `Foundational Redesign` | **Complexity**: `L`
- **Current Behavior & Supporting Evidence**:
  - Arena bounds (`WORLD`: roughly `-105..+105 x -90..+90`) give only `~210 m` span, while Airplane (`src/game.js:158, 1807`) cruises `31 m/s` (`~112 km/h`) and boosts `~48+ m/s`, crossing edge-to-edge in ~4.3 seconds.
  - `computeArenaSoftBank` in `src/smart-flight.js:284` was authored in `WP-04` to handle smooth perimeter turn-back without trapping or fighting inputs, **yet has 0 imports/callers in `src/game.js`** (`game.js:1810` still uses older raw clamp/edge interpolation).
  - Worse, fixed-wing mode shares hover-tuned objectives (`capture FARP by staying inside 12m radius for 3.2s` at `mission-expansion.js:355`, `sling drops`, narrow canyon turns on Stage 4 `Ember Ridge`!).
- **Proposed Improvement**:
  1. Wire `computeArenaSoftBank` into `src/game.js:updateFlight()` and slightly expand Airplane outer turnbuffer margins (`+25 m` over water perimeter) so jets carve sweeping banking arcs naturally.
  2. Adapt Airplane objectives cleanly: Skyhook passes through FARP/Base/Sling zones trigger instant **"Low-Pass Touch-and-Go"** credit (`1 pass = 50-100% progress`) or auto-paradropped supply pods instead of impossible hover requirements.
- **Expected Player Impact**: Transforms `Airplane` from a cramped novelty mode into a thrilling *After Burner* / *Luftrausers* fast-strike playstyle across all 10 maps.
- **Affected Systems & Files**: `src/game.js`, `src/smart-flight.js`, `src/mission-expansion.js`, `src/gameplay-state.js`.
- **Dependencies**: `GAME-06`, `GAME-13`.
- **Measurable Acceptance Criteria**: Airplane completes FARP capture and Sling delivery via continuous `>= 25 m/s` flybys in <= 2 passes; `computeArenaSoftBank` active in `updateFlight()`.
- **Regression Risks**: Keep Helicopter hover precision unchanged; test both aircraft on Stages 4 & 9 canyon/glacier corridors.
- **Validation Method**:
  - *Automated*: Run `campaign-smoke.mjs` Airplane full-10-stage sweep verifying FARP + Sling completion without decelerating below `18 m/s`.
  - *Manual*: Play Stage 4 (`Ember Ridge`) and Stage 6 (`Dawn Citadel`) end-to-end as `Airplane`.

### `GAME-19`: Pilot choice (`Niko` vs `Kyrie`) lacks gameplay identity, dialogue, or co-pilot synergy
- **Severity**: `WARNING` | **Priority**: `P2` | **Classification**: `Foundational Redesign` | **Complexity**: `M`
- **Current Behavior & Supporting Evidence**:
  - Picking `Niko (Sunbird)` vs `Kyrie (Bluejay)` swaps colors, railgun laser tint on Kyrie's cannon (`game.js:630, 644`), and pilot badge labels (`03-stage01` vs `05-stage03`).
  - Neither pilot has distinct passive rescue/flight flavor, distinct wingmate personality when whichever sibling flies AI wingmate (`relay`), or warm mid-sortie banter ("Nice sweep, Kyrie!" / "Keeping scanners clean, Niko!").
- **Proposed Improvement**: Give Niko and Kyrie light asymmetric specializations + co-pilot identity: whichever sibling you pick flies Lead (`Sunbird`: +10% Winch Stability & Golden Hour grace; `Bluejay`: +10% Boost Recharge & Salvo lock speed), while **the unpicked sibling ALWAYS rides as your radio/wingmate partner** with 1-line celebratory micro-barks (strictly off critical toast channel).
- **Expected Player Impact**: Builds genuine warmth for younger players (`Niko & Kyrie` team up together every mission!) and doubles replay motivation for all 10 levels.
- **Affected Systems & Files**: `src/config.js`, `src/wingmate-relay.js`, `src/game.js`, `src/main.js`.
- **Dependencies**: `GAME-06`, `GAME-21`.
- **Measurable Acceptance Criteria**: Selecting `Niko` spawns `Kyrie (Bluejay)` wingmate voice/livery cues and subtle Sunbird signature passive, and vice versa.
- **Regression Risks**: Keep passive stat delta within `<= 10%` so neither sibling is mandatory or invalidates speedrun leaderboards unfairly.
- **Validation Method**:
  - *Automated*: Unit test verifying pilot switch toggles both active passive modifier and inverse co-pilot callsign.
  - *Manual*: Play Stage 1 as Niko then Kyrie and compare feel/dialogue.

### `GAME-20`: Uniform 10-stage win loop (`Clear Zones -> 2 Pylons -> Boss -> Exfil`) flattens variety
- **Severity**: `WARNING` | **Priority**: `P2` | **Classification**: `Foundational Redesign` | **Complexity**: `XL`
- **Current Behavior & Supporting Evidence**:
  - Across all 10 campaign maps, victory requires the exact same skeleton: rescue `(N-1)` evacuees (with identical zone-lock mechanics) -> boss spawns -> break 2 identical cyan Relay Pylons at `60%` & `30%` HP -> rescue 1 locked final survivor -> 50s Hot Exfil sprint (`src/game.js:1713-1721`, `src/mission-overhaul.js`).
  - As detailed in [02-level-mission-scorecards.md](./02-level-mission-scorecards.md), environmental set-pieces feel like overlays atop one template rather than 10 distinct missions.
- **Proposed Improvement**: Introduce 4 structural mission templates across the 10-stage arc while preserving `75` total rescues:
  1. **Rescue-First Disaster Race** (e.g., Stage 2 Skytrain, Stage 7 Flood Surge): Beat rising disaster/train collision; mini-boss pursues dynamically rather than locking the final pad behind 2 crystals.
  2. **Stealth & Blackout Extraction** (Stage 3 Afterlight, Stage 4 Canyon): Power Grid / Radar suppression meaningfully opens safe corridors without mandatory 2-pylon grind.
  3. **Convoy / Escort Bastion** (Stage 6 Dawn Citadel, Stage 8 Wildfire): Escort Tender/Convoy physically clears a blockade/wall to open inner survivors.
  4. **Climactic Multi-Stage Boss Confrontations** (Stage 5, 9, 10): Full boss showcase with unique environmental interactions.
- **Expected Player Impact**: Eliminates mid-campaign fatigue ("Stages 4, 6, 8 blur together") and makes every map launch feel genuinely fresh.
- **Affected Systems & Files**: `src/missions/*`, `src/mission-overhaul.js`, `src/game.js`, `src/sortie-director.js`.
- **Dependencies**: `GAME-06`, `GAME-07`, `GAME-08`, `GAME-09`, `GAME-10`, `GAME-15`.
- **Measurable Acceptance Criteria**: At least 3 distinct structural objective progressions exist across the 10 stages while maintaining `sum(evacuees) === 75` and `<= 3 min` median sortie duration.
- **Regression Risks**: Update Hangar dispatch chart badges and Pause/Briefing instructions cleanly per template.
- **Validation Method**:
  - *Automated*: Campaign invariant test verifying `totalRescues === 75` across all difficulty runs.
  - *Manual*: Full 10-stage sequential playthrough scoring structural novelty.

### `GAME-21`: Wingmate Relay (`G`) and Doctrine (`B`) arrive unceremoniously with faint 3D agency
- **Severity**: `WARNING` | **Priority**: `P2` | **Classification**: `Quick Win` | **Complexity**: `M`
- **Current Behavior & Supporting Evidence**:
  - Wingmate relay/support unlocks silently once active (`src/game.js:765, 1985`), represented in HUD by tiny `DOC: ESCORT [B]` pill and `WINGMATE READY [G]` box (`03-stage01`).
  - Outside Stage 1-3's relay pickup, players rarely notice what switching between `Escort`, `Breaker`, and `Pathfinder` (`B`) or pressing `G` actually changed in 3D space.
- **Proposed Improvement**: Give Wingmate (`[G]`) a snappy 3D formation dive beam / point-defense dome ring visual in `view.js` + clear one-line tactical prompt on first join (`"KYRIE JOINED ON WING - PRESS [G] TO INTERCEPT OR [B] TO SHIFT ORDERS"`), and show active Doctrine icon clearly next to the Wingmate badge.
- **Expected Player Impact**: Turns `[G]` and `[B]` from hidden hotkeys into rewarding tactical teamplay.
- **Affected Systems & Files**: `src/view.js`, `src/wingmate-relay.js`, `src/main.js`.
- **Dependencies**: `GAME-19`.
- **Measurable Acceptance Criteria**: Triggering `[G]` renders a visible 3D Wingmate action trail (strike tracer or cyan defense dome) for >= 1.5s toward target or player.
- **Regression Risks**: Keep wingmate damage/shield numbers balanced so solo Ace mode isn't trivialized.
- **Validation Method**:
  - *Automated*: Assert `wingmateOrder` event emits valid target coordinates & cooldown reset.
  - *Manual*: Press `[G]` and `[B]` across combat waves in Stage 3 and observe 3D wingmate visual response.

### `GAME-22`: Top status strip packs 18+ competing badges and portrait mobile clips bottom HUD panels
- **Severity**: `WARNING` | **Priority**: `P2` | **Classification**: `Quick Win` | **Complexity**: `M`
- **Current Behavior & Supporting Evidence**:
  - `#rescue-strip` (`index.html:111-133`) holds 18 separate status nodes (`crew-count`, `cabin-status`, `target-bearing`, `flight-altitude`, `flight-timer`, `split-delta`, `aircraft-status`, `visor-toggle`, `doctrine-status`, `perks-strip`, `perfect-count`, `stealth-status`, `aero-status`, `subsystem-status`, `spotted-status`, `jammed-status`, `urgent-status`, `alert-status`, `streak-status`, `expansion-status`, `acoustic-eq`).
  - Live telemetry recorded **10 to 13 simultaneously visible items** overflowing across **2 tall rows** (`04-stage02`, `07-stage07`, `09-stage10`), while bottom keyboard hints overlap visual space near `AIRCRAFT INTEGRITY`.
  - On `390x844` mobile portrait (`10-mobile-touch-portrait-390x844.png`, `12-mobile-touch-controls-active.png`), the `toast` overlaps row 2 of `#rescue-strip` in `10-mobile` (`y ~ 115px`), and bottom `.weapon-readouts` clips `FLARES` horizontally off the right viewport edge when touch isn't yet triggered.
- **Proposed Improvement**:
  1. Condense `#rescue-strip` into **max 6 essential persistent readouts** (`Rescued`, `Cabin`, `Bearing`, `Altitude`, `Time`, `NVG/Mode`) and move situational chips (`ETL`, `GROUND CUSHION`, `LOW COVER`) either onto tiny aircraft-adjacent diegetic tags or dismissible micro-indicators.
  2. Fix `390px` responsive layout in `src/mobile-polish.css` / `src/flight-hud.css` so zero `.weapon-readouts` overflow viewport width and `#toast` sits cleanly below `#rescue-strip` height dynamically.
- **Expected Player Impact**: Frees ~15% vertical screen real estate for the 3D playfield and eliminates mobile clipping/overlap completely.
- **Affected Systems & Files**: `index.html`, `src/flight-hud.css`, `src/mobile-polish.css`, `src/main.js`.
- **Dependencies**: `GAME-05`, `GAME-06`, `GAME-11`.
- **Measurable Acceptance Criteria**:
  1. At `1280x800` and `390x844`, bounding-box intersection between `#toast`, `#rescue-strip`, `#flight-objective`, and `.hud-bottom` equals `0 px^2`.
  2. Zero HUD child elements extend beyond `window.innerWidth` at `390x844` portrait.
- **Regression Risks**: Preserve `.cb-shape` colorblind glyphs on every remaining objective/radar indicator.
- **Validation Method**:
  - *Automated*: Playwright bounding-box overlap & `right <= innerWidth` assertions at `1280x800`, `768x1024`, and `390x844`.
  - *Manual*: Visually inspect screenshots across desktop and mobile portrait.

---

## P2 / P3 Polish, Audio, Transitions, Accessibility & Typography

### `GAME-23`: Audio mix lacks crisis priority ducking, boss musical motifs, and human voice-radio cues
- **Severity**: `INFO` | **Priority**: `P2` | **Classification**: `Foundational Redesign` | **Complexity**: `M`
- **Current Behavior & Supporting Evidence**:
  - `src/audio.js` synthesizes dynamic rotor BVI, weather wind, and boss intensity cleanly without network audio fetches.
  - However, overlapping events (`samLaunch` + `weatherFront` + `radarJam` + `radioOrder` + `urgentCall`) trigger un-ducked simultaneous alarms (`src/main.js:1452-1519`), fatiguing the ear, and all 10 boss battles share largely uniform tension timbre without distinct melodic/rhythmic motifs or warm synthesized/Morse-accented rescue celebration chimes.
- **Proposed Improvement**: Add a 3-tier SFX priority gate + short ambient/music ducking envelope (`-4 dB` during critical SAM/Boss tells and rescue completion chime) in `src/audio.js`, plus distinct harmonic intervals for early vs mid vs Stage 10 boss phases.
- **Expected Player Impact**: High-stakes warnings cut sharply through rotor noise while rescues sound emotionally uplifting.
- **Affected Systems & Files**: `src/audio.js`, `src/main.js`.
- **Dependencies**: `GAME-06`.
- **Measurable Acceptance Criteria**: `tests/hybrid-audio.test.mjs` verifies critical alert triggers active bus attenuation ducking and respects `settings.muted` + 4 audio sliders cleanly.
- **Regression Risks**: Keep WebAudio gain automation artifact-free (`exponentialRamp` safe floor > 0.0001).
- **Validation Method**:
  - *Automated*: Extend `tests/hybrid-audio.test.mjs` testing concurrent alarm throttling & gain ducking.
  - *Manual*: Play Stage 6 boss phase with headphones and verify alert separation.

### `GAME-24`: Mission transitions are text-heavy dialogs with static Hangar aircraft presentation
- **Severity**: `INFO` | **Priority**: `P2` | **Classification**: `Foundational Redesign` | **Complexity**: `M`
- **Current Behavior & Supporting Evidence**:
  - Between sorties (`src/main.js:750-860`), the player receives a modal checklist of numbers (`Time`, `Score`, `Kills`, `Accuracy`, `Upgrade Track Cards`), while the Hangar aircraft in the 3D background ignores installed upgrade tiers (Armour plating, Twin barrels, Rocket pods).
  - Also, Gold/Silver/Bronze medal thresholds (`under 3:10 and <45 damage`) aren't graphed visually beside personal best deltas.
- **Proposed Improvement**: Enhance the Post-Mission Debrief with crisp visual badge unlocks (Ribbon progress + `"Next Medal Goal: -8s faster"`) and attach visible modular 3D upgrade pods (extra wing rocket tubes at Rockets >= 1, twin nose barrels at Guns >= 1, cheek armor plates at Armor >= 2) onto the Hangar & in-flight airframe (`src/view.js`).
- **Expected Player Impact**: Makes Hangar upgrades visibly tangible ("my chopper actually looks armored up now!") and gives clear one-more-try goals.
- **Affected Systems & Files**: `src/main.js`, `src/view.js`, `src/sortie-dialog.css`.
- **Dependencies**: `GAME-04`.
- **Measurable Acceptance Criteria**: Calling `view.setUpgrades({armor:3,guns:3,rockets:3})` toggles distinct visible pod/barrel/armor child meshes on the player aircraft group.
- **Regression Risks**: Keep triangle budget small (`< 1,500` extra tris) to preserve 200+ FPS / mobile performance.
- **Validation Method**:
  - *Automated*: Render test asserting upgrade mesh visibility toggles between Rank 0 and Rank 3.
  - *Manual*: Upgrade Tracks 1->3 across Hangar transitions and inspect 3D silhouette growth.

### `GAME-25`: Family accessibility lacks modular Assist Mode toggles and custom keybindings
- **Severity**: `INFO` | **Priority**: `P3` | **Classification**: `Quick Win` | **Complexity**: `M`
- **Current Behavior & Supporting Evidence**:
  - Night Chopper has strong accessibility foundations (`.cb-shape` colorblind icons, 4 audio bus sliders, `reduceMotion`, `Rookie Auto-Guard`).
  - However, younger players (ages 6-9) struggling with Stage 7-10 combat intensity have no *Celeste*-style Assist options (e.g., `Auto-Hover Assist`, `Hazard Slowdown 75%`, `Extra Rescue Buffer / Invulnerable Hoist`) without dropping into a completely separate mode or stalling progression, and desktop players cannot rebind `[R/F]`/`[V]`/`[G]`/`[B]` keys in Settings.
- **Proposed Improvement**: Add a dignified **"Co-Pilot Assist"** drawer in Settings (`Infinite Lives`, `Calm Hazards (-35% boss/hazard speed)`, `Auto-Stabilized Winch Hover` toggleable anytime without blocking Story Campaign completion, marked gently on records) and single-pass primary action key-remapping saved in `settings`.
- **Expected Player Impact**: Guarantees younger family members can finish the entire 10-stage rescue adventure together while preserving unassisted Ace/Storm Surge bragging rights.
- **Affected Systems & Files**: `src/main.js`, `src/input.js`, `src/game.js`, `src/save-store.js`.
- **Dependencies**: `GAME-05`.
- **Measurable Acceptance Criteria**: Toggling Co-Pilot Assist options in Settings persists via `saveStore` and modifies game damage/winch/life rules without throwing validation errors.
- **Regression Risks**: Keep unassisted leaderboard/Storm Surge flags strictly separated if competitive Daily parity is desired.
- **Validation Method**:
  - *Automated*: Unit tests for Assist Mode settings round-trip + Infinite Lives respawn preservation.
  - *Manual*: Enable Co-Pilot Assist in Settings, take lethal damage on Stage 10, and verify smooth recovery.

### `GAME-26`: Shipped HTML/config contains raw `U+2013` en-dashes (`NC-07` mark) against house rule
- **Severity**: `INFO` | **Priority**: `P3` | **Classification**: `Quick Win` | **Complexity**: `S`
- **Current Behavior & Supporting Evidence**:
  - Inspecting `index.html:101` (`hud-model` containing `NC[U+2013]07`) and several strings across `src/main.js:653` (`2[U+2013]4`, `[U+2014]`), `src/main.js:462` (`[U+2014]`), and `src/config.js` reveals raw Unicode `U+2013` (en-dash) and `U+2014` (em-dash) characters rendered in built DOM strings (also serialized as `\u2014` in `playtest-telemetry.json:83`).
  - Orion Web Quality Bar and House Rules forbid Unicode long dashes (`U+2013`, `U+2014`, `U+2015`) in code, copy, `<title>`, and build output.
- **Proposed Improvement**: Replace all raw `U+2013`/`U+2014`/`U+2015` occurrences across `index.html`, `src/*.js`, and `src/*.css` with standard ASCII hyphens (`NC-07`, `4-6`), colons, or middot separators (`·`), and add a fast grep check to CI.
- **Expected Player Impact**: Brings UI copy and build output into 100% house-style and typographic compliance.
- **Affected Systems & Files**: `index.html`, `src/config.js`, `src/main.js`, `src/missions/*`.
- **Dependencies**: `None`.
- **Measurable Acceptance Criteria**: `rg -n -P "[\x{2013}\x{2014}\x{2015}]" index.html src/ public/` returns `0` matches.
- **Regression Risks**: Update any brittle snapshot/text tests that previously matched literal em-dash/en-dash characters.
- **Validation Method**:
  - *Automated*: Run `rg -P "[\x{2013}\x{2014}\x{2015}]"` in CI / `npm test`.
  - *Manual*: Visually verify HUD badge reads `NC-07` cleanly.
