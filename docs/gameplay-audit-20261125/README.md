# Night Chopper: Afterlight 3D - Independent Gameplay, Game Design & Creative Direction Audit

## Provenance & Scope

- **Subject**: `Night Chopper: Afterlight 3D` (`OrionArchitekton/night-chopper`, Version `7.0.0`)
- **Authoritative Canonical Source**: `/home/orion/src/play/night-chopper` (`main` / `origin/main`)
- **Audited Commit SHA**: `4d15f5905ea6d9090221573881b4846c6dc89bc7` (`Merge pull request #48 from OrionArchitekton/codex/nc-wp14-qa-release`, merged `2026-11-24T17:28:14Z`)
- **Audit Branch & Worktree**: `codex/night-chopper-gameplay-audit-20261125-agy` at `/home/orion/.worktrees/codex/night-chopper-gameplay-audit-20261125-agy`
- **Repository Instructions / Hosting State**: No repo-local `AGENTS.md` (governed by global Orion Estate `AGENTS.md` and `GEMINI.md`); `0` open PRs, `0` open issues, `0` git tags, `0` GitHub deployments. Static hosting metadata (`.openai/hosting.json`) targets `project_id: appgprj_6aee8e63ce088191b9c70de53a51687c` serving `dist/`.
- **Methodology**:
  1. Complete source inspection across `src/game.js` (`2,007` lines), `src/main.js` (`1,860` lines), `src/view.js`, `src/config.js`, `src/input.js`, `src/altitude.js`, `src/salvo-lock.js`, `src/progression-tree.js`, `src/mission-overhaul.js`, `src/mission-expansion.js`, `src/missions/*`, `src/boss-signatures.js`, `src/nc27-boss-encounters.js`, and `tests/*`.
  2. Automated test suite (`npm test` -> `604/604` pass), stock campaign runner (`node tests/campaign-smoke.mjs` -> `60/60` pass under `missionOverhaul: false`), and production Vite build (`npm run build` -> `2.94s`).
  3. Dedicated real-campaign simulation (`evidence/campaign-overhaul-sim.json` & `evidence/supplement-sim.json`) running all 10 stages with `missionOverhaul: true`, `urgentRescues: true`, `hotExtraction: true`, Rank-3 keystones, and Storm Surge active.
  4. Hands-on browser playtesting against Vite preview (`http://127.0.0.1:44173`) in Chromium (`WebGL2` SwiftShader + `?renderer=2d` Canvas2D fallback + `390x844` mobile touch), generating `13` live screenshots and `evidence/playtest-telemetry.json` (`0` console/page errors).

## Package Directory

1. **[README.md](./README.md)**: Executive Gameplay Assessment (Deliverable 1) and Current-State Inventory & Prior-Audit Verification (Deliverable 2).
2. **[01-findings-catalog.md](./01-findings-catalog.md)**: Evidence-Backed Findings `GAME-01` through `GAME-26` (Deliverable 3).
3. **[02-level-mission-scorecards.md](./02-level-mission-scorecards.md)**: Cross-Campaign Pacing Matrix & Individual Level Scorecards for Stages 1 to 10 (Deliverable 4).
4. **[03-mechanics-and-engagement.md](./03-mechanics-and-engagement.md)**: Complete Gameplay Mechanic Assessment (Deliverable 5) & Dual-Audience Player Engagement Analysis (Deliverable 6).
5. **[04-research-and-creative-vision.md](./04-research-and-creative-vision.md)**: Competitive & Academic Design Research (Deliverable 7) & "Afterlight Director's Cut" Creative Reimagining (Deliverable 8).
6. **[05-roadmap-dependencies-validation.md](./05-roadmap-dependencies-validation.md)**: Prioritized Backlog Summary (Deliverable 9), Cross-Discipline Dependency Register (Deliverable 10), Validation & Playtesting Strategy (Deliverable 11), and Implementation Roadmap (Deliverable 12).
7. **[backlog.json](./backlog.json)**: Machine-readable multi-agent implementation backlog covering all 26 `GAME-*` findings.
8. **[evidence/](./evidence/)**: Playtest screenshots (`01` to `13`), raw test/build logs, browser DOM telemetry (`playtest-telemetry.json`, `supplement-browser.json`), and real-campaign probes (`campaign-overhaul-sim.json`, `supplement-sim.json`).

---

## Deliverable 1: Executive Gameplay Assessment

### Independent Studio Verdict: **6.6 / 10** (Promising Arcade Core Buried Under Unorchestrated Feature Layering)

Between PR `#32` (`6.1 / 10` pre-transformation audit at commit `7888eb6`) and PR `#48` (`4d15f59`, v7.0.0), Night Chopper gained substantial visual, acoustic, and systems ambition: Three.js WebGL2 diorama lighting, procedural BVI rotor audio with directional polar rings, multi-lock salvo rockets, multi-survivor shelter boarding, Rank-3 Specialist Keystones, and per-stage mission slice scripts (`WP-01..WP-14`). The v7.0.0 internal release report (`docs/game-transformation/release-report.md`) claimed **27 of 28 prior audit items implemented and verified** and rated live gameplay **8.5 to 9.5 / 10**.

Hands-on playtesting and source-level verification tell a sharper, more honest story: **Night Chopper has a genuinely fun 45-second core loop, wrapped inside conflicting rules, half-wired stage scripts, broken endgame stats, and severe UI attention overload.** Because `tests/campaign-smoke.mjs` runs with `missionOverhaul: false` and `WP-14` profiled only the opening 0 to 3.7 seconds per map (`after-metrics.json`), major real-campaign regressions slipped straight into v7.0.0 undetected.

| Evaluation Pillar | Independent Score | WP-14 Claimed Score | Primary Diagnosis |
| --- | --- | --- | --- |
| Core Flight & Handling (`Helicopter`) | 7.8 / 10 | 9.0+ | Responsive horizontal inertia, hover-to-winch release, and smart collective assist feel immediately natural; VRS/ETL add subtle texture without blocking kids. |
| Core Flight (`Airplane` & Vertical) | 5.6 / 10 | 8.5+ | `computeArenaSoftBank` (`smart-flight.js:284`) is dead code; 31 to 54 m/s jets cross the 220m arena in ~4s and fight hover-centric FARP/sling objectives. |
| Combat & Boss Encounters | 6.3 / 10 | 9.0+ | Multi-lock salvo burst and hitstop crunch feel great, but 3 bosses (Stages 1, 6, 10) bypass 3D ground telegraphs (`GAME-15`), relay pylons repeat across maps, and `Thermobaric` rocket damage (`+30%`) never fires (`GAME-04`). |
| Rescue Fantasy & Staging | 5.9 / 10 | 9.0+ | Partial boarding + Forward Extraction (`FARP` / `Cutter`) are smart mechanics, but survivors lack human presence/animation (`GAME-16`) and Forward Vessels are invisible in 3D and on radar (`GAME-13`). |
| Level & Set-Piece Identity | 5.5 / 10 | 9.0+ | Stage-specific slices are "theatre state machines": Stage 2 train speed is ignored, Stage 4 SAM lock is clobbered to `0` on the same tick, Stage 5 gondola defaults OFF, Stage 7 flood is invisible, Stage 9 traps players in flak+icing when obeying its EMP prompt (`GAME-03, 07..11`). |
| Onboarding, Clarity & HUD | 5.2 / 10 | 8.5+ | Stage 1 still blocks launch behind a 1,349-char briefing modal (`GAME-12`); Stage 2-10 overwrite the mission intro toast on Frame 1 (`t=0.016s`) with `SLING POD LOADED` (`GAME-02`); 18+ strip badges crowd desktop and clip on 390px mobile (`GAME-22`). |
| Progression, Modes & Replayability | 5.8 / 10 | 9.0+ | Three Rank-3 Keystones fail to initialize live stats (`GAME-04`), Storm Surge unlocks on Stage 1 with dead HP/boss multipliers (`GAME-14`), and Niko vs Kyrie are purely cosmetic (`GAME-19`). |
| Input Parity & Stability | 6.8 / 10 | 9.0+ | Desktop KB+Mouse runs with `0` console errors and crisp fallback safety, but Touch lacks Coolant `[V]` (`GAME-05`) and Gamepad cannot climb, descend, or deploy Coolant (`GAME-05`). |
| **Overall Game Quality** | **6.6 / 10** | **8.5 - 9.5** | **Strong arcade-rescue bones held back by integration debt and unorchestrated stacked timers.** |

### What Is Genuinely Enjoyable Today
1. **Effortless Helicopter Pickup Rhythm**: Flying with `WASD`, releasing the stick over a glowing shelter ring, and feeling smart collective + hover assist smoothly drop the winch (`03-stage01-active-flight-and-combat.png`) creates an instant, toy-like tactile reward for younger and veteran players alike.
2. **Multi-Lock Salvo Spectacle**: Holding `E` / `RMB` to paint up to 3 curving seeker locks (`src/salvo-lock.js`) and unleashing an arcing swarm delivers classic *Strike* / *Ace Combat* dopamine.
3. **Resilient Family-First Stakes**: Rookie mode's `Auto-Guard` emergency shield and carrying onboard survivors safely across respawns prevent crushing kids' progress while Ace mode rewards precision evades (`+1 rocket` on threat boost evade).
4. **Cohesive Visual & Acoustic Mood**: Each of the 10 biomes has distinct lighting, water/terrain treatment, weather particles, and live WebAudio rotor BVI feedback that makes the 3D world feel alive without external asset fetches.

### What Prevents Night Chopper From Feeling Professionally Designed
1. **Three Uncoordinated Rule Layers ("Mechanic Soup")**: `FlightGame` base logic (`game.js`), `mission-overhaul.js`, `mission-expansion.js`, and `missions-{early,late}.js` each inject independent timers (`urgentRescues`, `escortDefense`, `radioDispatch`, `weatherFront`, `altWeatherShift`, `gridBlackout`, `slice` timers) into a single `#toast` element (`main.js:972`) and multiplexed `#expansion-status` badge (`main.js:1137`).
2. **Broken Promises Between UI & Simulation**: Players are told to climb `>27 m` in Stage 9 while `>23 m` freezes them and `>24 m` shoots flak (`GAME-03`), fly through a Flood Crest on dry `9 m` Stage 7 rooftops while water never rises (`GAME-07`), deliver to an invisible `Coast Guard Cutter` (`GAME-13`), shoot cannons in Stage 4 to stop an overheating SAM lock that resets to `0` every tick (`GAME-08`), and unlock Rank-3 Keystones that silently withhold their hull/rocket/damage bonuses (`GAME-04`).
3. **False Verification Green Lights**: The primary campaign integration test (`tests/campaign-smoke.mjs`) plays a stripped-down version of the game (`missionOverhaul: false`), missing nearly every v7.0 overhaul interaction.

### Top 7 Highest-Leverage Transformations
1. **Fix `P0` Live Integrity Bugs Immediately (`GAME-01..GAME-05`)**: Wire real `missionOverhaul: true` into `campaign-smoke.mjs`, add cooldown/arm distance before Sling-Load activation, resolve conflicting Stage 9 / global altitude ceilings, pass `specializations` into `FlightGame` + apply `rocketDamageMult` in `salvo-lock.js`, and add Touch + Gamepad `Coolant` & Gamepad altitude controls.
2. **Replace Overlapping Timers With a Single Sortie Director (`GAME-06`, `GAME-20`)**: Give each stage one clean 4-act *Kishotenketsu* arc with an active-crisis budget (`max 1` concurrent side event) and differentiated mission victory rules rather than repeating `Zones -> 2 Pylons -> Exfil` 10 times.
3. **Wire Every Promised Set-Piece to Real 3D & Physics (`GAME-07..GAME-11`, `GAME-13`)**: Raise live Stage 7 3D water mesh with `floodCrestY`, hook Stage 2 `trainSpeedMult` + Stage 4 `samLock` + Stage 5 default-on gondola sway, call `getEarlyMissionHudState`/`getLateMissionHudState`, and render visible 3D Forward Extraction Vessels on ocean/radar.
4. **Deliver a True Frictionless `<2s` First Launch (`GAME-12`)**: Bypass the 1,349-character briefing wall on first play, collapse advanced hangar loadout rows for new players, stagger Stage 1 tutorial cues on **player milestones** instead of a 3.5s clock, and fix stale `"2-4"`/`"0/2"` copy.
5. **Unify All 10 Boss Encounters With Clear 3D Ground Telegraphs (`GAME-15`)**: Merge `nc27-boss-encounters.js` and `boss-signatures.js` so Stages 1, 6, and 10 render ground danger zones too, and vary boss shields beyond identical dual cyan pylons.
6. **Humanize the Rescue Fantasy (`GAME-16`, `GAME-19`)**: Animate waving rooftop survivor squads boarding rising hoist baskets, draw visible slung cargo pods and Fulton Skyhook lines, add warm sibling co-pilot radio dialogue (`Niko` vs `Kyrie`), and give each pilot a meaningful wingmate signature.
7. **Tailor Fixed-Wing Objectives & Family Assist Options (`GAME-18`, `GAME-25`)**: Wire `computeArenaSoftBank`, convert stationary `3.2s` FARP/sling hovers into airplane low-pass touch-and-go rings, and add granular *Celeste*-style Assist Mode toggles for kids alongside real Storm Surge difficulty scaling (`GAME-14`).

---

## Deliverable 2: Current-State Inventory

### Gameplay Architecture Map

| Subsystem | Authoritative Files | Responsibilities & Key Observations |
| --- | --- | --- |
| Simulation Core | `src/game.js` (2,007 L), `src/altitude.js`, `src/air-combat.js` | Fixed-step `60 Hz` loop (`FlightGame.tick`), movement, combat, rescues, pickups, searchlights, weather fronts, map hazards, hitstop triggers. Calls overhaul, expansion, and slice updaters sequentially without conflict arbitration. |
| Orchestration & UI | `src/main.js` (1,860 L), `index.html`, `src/*.css` | Hangar menu, `FlightView` lazy boot, input polling (`60 Hz` accumulator capped `0.12s`), HUD updates (`~13 Hz`), event-to-toast/audio router, pause/transition/defeat/victory dialogs. |
| 3D / 2D View | `src/view.js`, `src/world*.js`, `src/district-water.js`, `src/vfx.js` | Three.js WebGL2 diorama + `SoftwareRenderer` (`?renderer=2d`) fallback, lighting rigs, winch line, KTX2/procedural textures, shader warm-up. Renders `farpPad` rings cleanly (`view.js:2800`) but lacks `forwardVessel`, slung pods, Flood Y animation, and `nc27` boss ground telegraphs. |
| Mission Data & Slices | `src/config.js`, `src/missions/{registry,afterlight-slice,missions-early,missions-late}.js` | Declarative campaign definitions (`10` maps, `75` total rescues) plus stage-specific set-piece state machines. Early/Late HUD state getters (`missions-early.js:540`, `missions-late.js:965`) are never imported in `main.js`. |
| Overhaul & Expansion | `src/mission-overhaul.js`, `src/mission-expansion.js` | Zone locks, 2-pylon boss shields, urgent rescues, radio orders `[1]/[2]`, FARP pad capture, reverse sling-load, escort raiders, sensor beacons, altitude weather shifts, seeker pods, dropships. Unaware of each other or base hazards. |
| Flight & Weapons | `src/smart-flight.js`, `src/salvo-lock.js`, `src/airplane.js`, `src/wingmate-relay.js` | Smart collective targeting (`fromInputController: true`), multi-lock curved rocket salvo (`salvo-lock.js` omits `rocketDamageMult`), wingmate relay/doctrines (`G`/`B`). `computeArenaSoftBank` (`smart-flight.js:284`) is unreferenced. |
| Progression & Input | `src/progression-tree.js`, `src/progress.js`, `src/save-store.js`, `src/input.js` | 4x3 tracks + 8 Rank-3 Specialist Keystones (`reactive_shield`, `rescue_bulkhead`, etc.), `STORM_SURGE_CONFIG` (unapplied multipliers), KB/Mouse/Wheel/Touch/Gamepad polling (`_pollGamepad` omits vertical & coolant; Touch omits Coolant). |

### Four-Layer Reality Check: Source vs Automated Tests vs Static Bundle vs Live Play

| Capability | Source Implementation | Automated Tests (`npm test` + Smoke) | Built Static Bundle (`dist/`) | Actual Live Player Experience (`main.js` Campaign) |
| --- | --- | --- | --- | --- |
| Campaign Simulation Flag | Dual code paths (`missionOverhaul` branch throughout `game.js`) | `tests/campaign-smoke.mjs:49` tests **`missionOverhaul: false`**, `60/60` pass | Serves `main.js` path (`missionOverhaul: true`) | Players get overhaul + expansion + slices stacked together: vastly noisier than what smoke tests validate (`GAME-01`). |
| Stage 1 Launch & Onboarding | `missions-early.js:151` "Hot Launch" prompts at `0.4/2.0/3.5s` | Unit test steps `game.tick()` in isolation (`missions-early.test.mjs`) | Initial JS bundle loads fast (`91-119 ms` menu, lazy `view.js`) | Clicking `Fly level 1` still blocks behind 1,349-char briefing dialog; toast timers collide before takeoff completes (`GAME-12`). |
| Stages 2-10 Sling Mission | `mission-expansion.js:372` loads at `base` (`dist < 12`, `y <= 24`) | Unit tests test sling logic starting away from base | Bundled live | Triggers on Tick 1 (`t = 0.016s`) at spawn on all 9 stages, overwriting intro toast with invisible cargo pod (`GAME-02`). |
| Rank-3 Specialist Keystones | `progression-tree.js:223` (`resolveLoadoutEffects` computes stats) | `tests/progression-tree.test.mjs` asserts resolver return values only | Menu renders keystone toggles when rank >= 3 | Initial sortie `FlightGame` runs BEFORE `attachProgressionState`; rockets ignore `rocketDamageMult` (`GAME-04`). |
| Stage 4, 5, 7, 9 Set-Pieces | Slice state machines compute train speed, SAM lock, gondola sway, flood, EMP | `missions-{early,late}.test.mjs` assert internal slice fields directly | HUD getters unbundled/tree-shaken (`0` callers in `main.js`) | Train doesn't accelerate, Canyon `samLock` stays `0`, Gondola hidden behind checkbox, Flood water stays dry, Stage 9 traps player (`GAME-03, 07..11`). |
| Touch & Gamepad Controls | `input.js` supports `vertical` + `suppress` on KB only | Unit tests call `FlightInput` keyboard/mouse hooks | 8 touch buttons rendered (`index.html:166`) | Mobile has ZERO Coolant button while facing icing/firebreaks; Gamepad cannot climb, descend, or deploy Coolant (`GAME-05`). |

### Prior Audit (`WP-01..WP-14`) Disposition Reality Audit (`TOP-01..TOP-20` & `SEC-01..SEC-08`)

Cross-referencing `docs/game-transformation/recommendation-coverage.md` against commit `4d15f59` reveals **12 items marked `Implemented and verified` that are partially unwired, shadowed, or contradictory in live play**:

| Prior ID | Recommendation | WP-14 Claim | Independent Audit Status (Commit `4d15f59`) | Evidence & Gap |
| --- | --- | --- | --- | --- |
| `TOP-01` | Hot LZ cabin extraction & skyhook relay | Implemented & verified | **Mostly Verified (Gap in Vessels)** | Cabin boarding/chain/FARP work in live play; Forward Vessels lack 3D/minimap visuals (`GAME-13`). |
| `TOP-02` | Smart collective & input ergonomics | Implemented & verified | **Partial (Touch/Gamepad Gaps)** | KB+Mouse smart flight feels great; `computeArenaSoftBank` unwired (`GAME-18`); Touch lacks Coolant & Gamepad lacks climb/descend/Coolant (`GAME-05`). |
| `TOP-03` | Hybrid acoustic audio & dynamic mixing | Implemented & verified | **Mostly Verified (Mix Overload)** | `.ogg` bank & BVI analyzer work cleanly; lacks priority ducking during simultaneous crises (`GAME-23`). |
| `TOP-04` | Foundation plinths & contact AO (`G-01`) | Implemented & verified | **Verified in Live Play** | Visual plinths/skirts visible in WebGL screenshots `03` to `09`. |
| `TOP-05` | Tactical Diorama lighting (`G-03`) | Implemented & verified | **Verified in Live Play** | Clean silhouette contrast in screenshots `03..09`; Compatibility `2d` helicopter renders near-white (`11-canvas2d-fallback.png`). |
| `TOP-06` | Multi-survivor shelter groups (`75` rescues) | Implemented & verified | **Verified in Numbers, Weak in Visuals** | Totals `75` rescues cleanly; survivors are near-invisible tiny primitives without boarding/rescue drama (`GAME-16`). |
| `TOP-07` | HUD decluttering & diegetic avionics | Implemented & verified | **Regressed / Overloaded** | Top `#rescue-strip` grows to `10-13` items across `2` rows (`18+` HTML slots) and clips on `390px` portrait (`GAME-22`). |
| `TOP-08` | Interactive multi-phase boss encounters (all 10) | Implemented & verified | **Partial (3/10 Bypass Telegraphs)** | `nc27` bosses (Stages 1, 6, 10) skip `updateBiomeBossTelegraph`, leaving `bossTelegraph = null` (`GAME-15`). |
| `TOP-09` | Interlocking radar, SAM & power targets | Implemented & verified | **Partial (Stage 4 Clobbered + Soup)** | Destructibles work on Stage 3/6; Stage 4 Canyon SAM lock resets to `0` (`GAME-08`); triple-stacked lock + expansion systems clash (`GAME-06`). |
| `TOP-10` | Branching specialist hangar upgrades | Implemented & verified | **Partial / Broken on Launch** | `Reactive Hull` (`+35 HP`), `Twin-Seeker Salvo` (`+2 rockets`), `Thermobaric Warhead` (`+30%` damage), and `Evac Bulkhead` fail live checks (`GAME-04`). |
| `TOP-11` | Shader prewarming (`compile()` / polling) | Implemented (alternative) | **Verified in Live Play** | No runtime shader exceptions in Chromium (`0` console/page errors). |
| `TOP-12` | Stage code-splitting (`<= 350 kB` gz initial) | Implemented & verified | **Verified in Build** | Main chunk `135.78 kB` gz (`view` `117.60 kB` gz, `three` `236.96 kB` gz); cold spin-up still waits if clicked before deck readies (`GAME-12`). |
| `TOP-13` | GPU texture compression (`KTX2`) | Implemented & verified | **Verified in Build & Live** | Assets serve cleanly with `0` console failures. |
| `TOP-14` | Stochastic terrain blending & horizons | Implemented & verified | **Verified in Live Play** | Distinct horizons & terrain bands confirmed across biomes in screenshots `03..09`. |
| `TOP-15` | Shoreline surf & shallow-water rendering | Implemented & verified | **Partial (Static Flood Y)** | Static shoreline surf looks good on Stages 1/3; Stage 7 flood surge never raises 3D water mesh (`GAME-07`). |
| `TOP-16` | Enemy crash sequences & armor-break | Implemented & verified | **Verified in Live Play** | Hitstop (`42ms`) and crash spirals work reliably without console errors. |
| `TOP-17` | Harbor Lights interactive Hot Launch | Implemented & verified | **Unwired / Contradicted** | `main.js:599` leaves `autoStart=false` behind full briefing modal; 3 prompts collide within `3.52s` (`GAME-12`). |
| `TOP-18` | Signature mission-specific dynamic set-pieces | Implemented & verified | **Partial / Unwired Theatre** | Stage 2 train speed, Stage 4 SAM lock, Stage 5 gondola physics, Stage 7 water crest, Stage 9 safe altitude, and all HUD helpers broken/unwired (`GAME-03, 07..11`). |
| `TOP-19` | Static district batching & consolidation | Implemented & verified | **Verified in Live Play** | Smooth rendering even under SwiftShader software WebGL2. |
| `TOP-20` | Post-campaign Storm Surge & replay | Implemented & verified | **Unfinished / Misgated** | Clickable at Stage 1 on new save; `1.25x` enemy/boss HP, `1.2x` fire rate, `1.4x` wind unimplemented (`GAME-14`). |
| `SEC-01` | Fix Node 24 geometry tests with invariants | Implemented & verified | **Verified** | `604/604` tests pass on Node `v24.22.1`. |
| `SEC-02` | Consolidate fragmented `ember-*` scripts | Implemented & verified | **Verified in Render, Bugged in Logic** | Canyon geometry unified, but canyon SAM lock logic is clobbered (`GAME-08`). |
| `SEC-03` | Activate Frostline swinging gondola | Implemented & verified | **Regressed / Opt-In Only** | Hidden behind unchecked `#cable-route` checkbox (`main.js:417`); `pendulumOffset` unwired (`GAME-10`). |
| `SEC-04` | Differentiate Stage 9 from Stage 5 | Implemented & verified | **Partial (Contradictory Boss Trap)** | Scenery differs visually, but Polar Crown triggers high-alt flak + icing simultaneously when obeying Borealis prompt (`GAME-03`). |
| `SEC-05` | Tactical subsystem destruction | Implemented (alternative) | **Mostly Verified** | Destructibles (`radar`, `capacitor`, `barricade`, `cryo`, `fuel`) integrate well on ground, needing clearer tactical payoff on Stage 4/8. |
| `SEC-06` | Accessibility (colorblind shapes, touch, 4-bus) | Implemented & verified | **Partial (Touch & Portrait Bugs)** | `.cb-shape` icons and audio sliders work; touch misses Coolant (`GAME-05`) and portrait `390px` clips bottom HUD (`GAME-22`). |
| `SEC-07` | Foliage wind & callout declutter | Implemented & verified | **Partial (Toast/HUD Clutter Remains)** | Foliage renders nicely; callouts/toasts still collide heavily in live `missionOverhaul: true` missions (`GAME-06`). |
| `SEC-08` | Unmerged `plane-game` UFO concept | Rejected | **Accepted Rejection** | Preserving Sunbird/Bluejay rescue focus aligns with audit mandate. |
