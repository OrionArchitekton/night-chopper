# Night Chopper: Afterlight 3D - Swarm Ownership & Merge Protocol

**Program Integration Branch**: `codex/nc-studio-transformation-20261125` (`/home/orion/.worktrees/codex/nc-studio-transformation-20261125`)
**Canonical Protected Checkout (DO NOT TOUCH)**: `/home/orion/src/play/night-chopper`
**Read-Only Audit Worktrees (DO NOT TOUCH)**:
- `/home/orion/.worktrees/codex/night-chopper-gameplay-audit-20261125-agy`
- `/home/orion/.worktrees/codex/night-chopper-graphics-audit-20261125`
- `/home/orion/.worktrees/codex/night-chopper-audio-audit-20261125`
- `/home/orion/.worktrees/codex/nc-perf-audit-20261125`

> [!CAUTION]
> Two agents editing the same file in the same wave without an agreed adapter boundary is the #1 cause of regression in multi-agent swarms. Every agent MUST stay strictly inside its assigned worktree and Wave write-scope below. Cross-boundary hooks in Wave 1 MUST be exposed as clean exports or documented in `docs/studio-transformation/evidence/wave0-*-verification.md` for Wave 2 integration.

---

## 1. Studio Roster & Worktree Registry

| Agent ID | Swarm Handle | Studio Role | Assigned Worktree & Branch | Audit Mandate |
| :---: | --- | --- | --- | --- |
| **01** | `gameplay-dir` | Gameplay & Game Design Director | `/home/orion/.worktrees/codex/nc-studio-gameplay` (`codex/nc-studio-gameplay`) | Primary owner of `GAME-01..GAME-26` core mechanics, flight feel, progression, Sortie Director, bosses |
| **02** | `graphics-dir` | Graphics & Rendering Director | `/home/orion/.worktrees/codex/nc-studio-graphics` (`codex/nc-studio-graphics`) | Primary owner of `GFX-001..GFX-042` WebGL2 pipeline, lighting, water, sky/IBL, shaders, VFX |
| **03** | `audio-dir` | Audio & Music Director | `/home/orion/.worktrees/codex/nc-studio-audio` (`codex/nc-studio-audio`) | Primary owner of `SND-001..SND-030` 4-bus Web Audio engine, Opus acoustic bank, adaptive score, radio |
| **04** | `perf-arch` | Performance & Engine Architect | `/home/orion/.worktrees/codex/nc-studio-perf` (`codex/nc-studio-perf`) | Primary owner of `PERF-001..PERF-026` frame-pacing, VRAM/heap lifecycle, 5-tier quality, spatial/worker ops |
| **05** | `ui-input` | UI, Input & Accessibility Specialist | `/home/orion/.worktrees/codex/nc-studio-ui-input` (`codex/nc-studio-ui-input`) | Primary owner of Touch/Gamepad/KB input, HUD notification queue, responsive layout, Hangar/Settings, Assist Mode |
| **06** | `tech-art` | Technical Artist & Asset Pipeline Engineer | `/home/orion/.worktrees/codex/nc-studio-tech-art` (`codex/nc-studio-tech-art`) | Primary owner of Blender/glTF/KTX2 UASTC+Meshopt pipeline, GP01/boss/prop PBR assets, LODs, asset provenance |
| **07** | `mission-world` | Mission & World Integration Specialist | `/home/orion/.worktrees/codex/nc-studio-missions` (`codex/nc-studio-missions`) | Primary owner of 10-stage world geometry, landmarks, district themes, stage slices, set-piece realization |
| **08** | `integration-arch` | Integration & Architecture Engineer | `/home/orion/.worktrees/codex/nc-studio-arch` (`codex/nc-studio-arch`) | System contracts, dependency DAG, ownership locks, shared-module merge choreography, `view.js` modularization |
| **09** | `qa-lead` | Independent QA & Verification Lead | `/home/orion/.worktrees/codex/nc-studio-qa` (`codex/nc-studio-qa`) | **Zero production `src/` edits.** Independent verification harnesses, smoke/visual/audio/perf gates, `ACCEPTANCE-MATRIX.md` |
| **10** | `release-ev` | Release & Evidence Engineer | `/home/orion/.worktrees/codex/nc-studio-transformation-20261125` (`codex/nc-studio-transformation-20261125`) | Program charter, `MASTER-FINDINGS.json` (124-row ledger), audit preservation, wave integration ledger, RC sign-off |

---

## 2. Exhaustive File & Module Ownership Matrix

Every path in the repository has **one Primary Owner** per wave and designated **Secondary Contributors** (who contribute only via modular helpers or scheduled Wave 2+ integration merges):

| File / Module Group | Concrete Paths | Primary Owner | Secondary (Wave 2+ / Adapter Only) | Strict Boundary Rule |
| --- | --- | --- | --- | --- |
| **Simulation Core & Flight** | `src/game.js`, `src/gameplay-state.js`, `src/air-combat.js`, `src/airplane.js`, `src/altitude.js`, `src/smart-flight.js`, `src/salvo-lock.js`, `src/enemy-crash.js`, `src/wingmate-relay.js`, `src/los-occlusion.js`, `src/interceptor-pass.js` | `gameplay-dir` | `perf-arch` (`PERF-015` spatial grid helper), `mission-world` (W2 slice hooks) | Zero Three.js or DOM imports. `perf-arch` builds standalone `src/spatial-grid.js` in W1 if needed, wired into `game.js` in W4 (`WP-21`). |
| **Progression, Contracts & Sortie Orchestration** | `src/config.js`, `src/progress.js`, `src/progression-tree.js`, `src/save-store.js`, `src/rescue-contract.js`, `src/rescue-approach.js`, `src/mission-dynamics.js`, `src/mission-overhaul.js`, `src/mission-expansion.js`, `src/sortie-director.js` *(new)* | `gameplay-dir` | `ui-input` (`GAME-25` settings keys in `save-store.js` W5; `GFX-035` dash check) | Preserve `SAVE_SCHEMA_VERSION = 7` forward/backward compatibility (`v3/v4/v6 -> v7`). |
| **Mission Slices & Boss Encounters** | `src/missions/registry.js`, `src/missions/afterlight-slice.js`, `src/missions/missions-early.js`, `src/missions/missions-late.js`, `src/boss-signatures.js`, `src/nc27-boss-encounters.js`, `src/frostline-cable.js` | `mission-world` & `gameplay-dir` *(W1: `gameplay-dir` owns `missions-late.js` `GAME-03`; `mission-world` owns `boss-signatures.js`; W2+: co-integrated via `integration-arch`)* | `audio-dir` (`musicFamily` read-only metadata in `registry.js`) | Standardize `earlyMissionSlice` / `lateMissionSlice` aliases and `getMissionSliceHudState(game)`. |
| **World Geometry, Biomes & Set-Piece Scenery** | `src/world.js`, `src/world-themes.js`, `src/world-remaster.js`, `src/map-layouts.js`, `src/terrain-mesh.js`, `src/horizon-landscape.js`, `src/horizon-perimeter.js`, `src/district-landmarks.js`, `src/environment-art.js`, `src/afterlight-lifeboat-station.js`, `src/blackout-ring.js`, `src/ember-*.js`, `src/frostline-cable-visual.js`, `src/citadel-crown-pass.js`, `src/wildfire-*.js`, `src/harbor-*.js`, `src/rainfall-spillway.js`, `src/nc03-*.js`, `src/nc14-*.js`, `src/nc17-*.js`, `src/nc18-*.js`, `src/nc26-*.js`, `src/nc32-*.js`, `src/quay-rail-art.js`, `src/carrier-pump-art.js`, `src/sandstone.js`, `src/alpine-surface.js` | `mission-world` | `graphics-dir` (`GFX-001`/`002`/`005`/`006`/`012`/`029` shader & water/tower fixes), `perf-arch` (`PERF-012`/`022` car batch & SDF cache in W2/W4) | **Wave 1 Split**: `mission-world` edits stage modules & `world-themes.js`/`world-remaster.js` layout; `graphics-dir` keeps `world.js` water/window shader patches isolated to lines `525-845` for clean Wave 1 merge. |
| **Core Renderer, Post, Lighting, Water & VFX** | `src/view.js`, `src/post-effects.js`, `src/csm-shadows.js`, `src/bloom-tuning.js`, `src/multi-light.js`, `src/atmosphere.js`, `src/cloud-deck.js`, `src/mission-lighting.js`, `src/mission-sky.js`, `src/mission-height-fog.js`, `src/sky-backdrop.js`, `src/tactical-diorama-lighting.js`, `src/water-reflection.js`, `src/district-water.js`, `src/district-weather.js`, `src/vfx.js`, `src/flight-effects.js`, `src/flight-glazing.js`, `src/winch-cable.js`, `src/windsocks.js`, `src/wingmate-visual.js`, `src/interceptor-visual.js`, `src/projectile-meshes.js`, `src/software-renderer.js` | `graphics-dir` | `perf-arch` (`PERF-001`..`003`, `PERF-005`, `PERF-010` minimal surgical patches), `integration-arch` (`PERF-023` W5 split) | Respect Audit D draw-call/VRAM budgets. In W1, `perf-arch` keeps `csm-shadows.js`/`view.js`/`water-reflection.js` diffs surgical (matching validated Exp A/B hunks) so `integration-arch` merges cleanly with `graphics-dir`. |
| **Surface Shaders, Foliage & Kitbash** | `src/building-facades.js`, `src/facade-surfaces.js`, `src/environment-surfaces.js`, `src/foundation-plinths.js`, `src/surface-polish.js`, `src/architectural-edges.js`, `src/landmark-materials.js`, `src/procedural-textures.js`, `src/foliage-cards.js`, `src/vegetation-geometry.js`, `src/rooftop-kitbash.js`, `src/living-world-props.js`, `src/moving-rescue-vehicles.js`, `src/rescue-crew.js` | `graphics-dir` (W1) -> `graphics-dir` + `tech-art` (W3 `WP-14`) | `perf-arch` (`PERF-005`/`012` layer & car visibility flags in `living-world-props.js`) | Zero runtime `toNonIndexed()`. |
| **3D Asset Loaders, Finishes, KTX2 & GLBs** | `src/atlas-pbr.js`, `src/gp01-assets.js`, `src/ktx2-loader.js`, `src/dynamic-models.js`, `src/ordinary-airframes.js`, `src/airframe-finishes.js`, `src/boss-finishes.js`, `src/batched-finish.js`, `public/atlas/**`, `public/gp01/**`, `public/ktx2/**`, `src/textures/**`, `dev/atlas_blender/**`, `dev/aircraft_art/**`, `dev/bake-ktx2-atlases.mjs`, `dev/validate-assets.mjs` *(new)* | `tech-art` | `perf-arch` (`PERF-006`/`007`/`017`/`020`/`022` KTX2/Meshopt/LRU hooks in W2/W4) | All `-normal` and `-orm` KTX2s MUST be `UASTC` + `NoColorSpace`. Preserve named scene rig nodes in GLBs. |
| **Input, HTML, CSS, HUD & Accessibility** | `src/input.js`, `index.html`, `src/style.css`, `src/hangar.css`, `src/portrait-hangar.js`, `src/sortie-dialog.css`, `src/flight-hud.css`, `src/flight-update.css`, `src/mobile-polish.css`, `src/flight-guide.js`, `src/rescue-feedback.js`, `src/rescue-labels.js`, `src/hud-notifications.js` *(new)*, `src/accessibility.js` *(new)* | `ui-input` | `gameplay-dir` (W2 copy/onboarding sync), `graphics-dir` (`GFX-032` label styling W4) | Zero Unicode long dashes (`U+2013`/`U+2014`/`U+2015`). Every interactive touch/HUD control `>= 44x44 px`. |
| **Top-Level App Loop & Event Router** | `src/main.js` | `integration-arch` *(arbitrator)*; W1 co-touched minimally by `ui-input`, `gameplay-dir`, `perf-arch` | `audio-dir` (W2 `EVENT_AUDIO_MAP` wired from exported adapter) | **High-contention lock** - see Section 3 Merge-Order Protocol! |
| **Audio Engine, Samples & Provenance** | `src/audio.js`, `src/audio-samples.js`, `public/audio/**`, `public/licenses/AUDIO-PROVENANCE.md`, `dev/audio_bake/**` | `audio-dir` | *None in W1* (`gameplay-dir` `GAME-23` ducking/motifs executed by `audio-dir` in `WP-16`) | Zero pre-gesture `AudioContext` or network fetch. `audio-dir` exports event-map adapter in W1 rather than editing `src/main.js`. |
| **Quality Tiers, Build Config & Perf Tooling** | `src/adaptive-quality.js`, `src/render-quality.js`, `src/perf-budget.js`, `vite.config.js`, `dev/perf-budget-gate.mjs` *(new)*, `dev/gpu-review.{html,js}` | `perf-arch` | `release-ev` (`package.json` validation scripts) | Never break `save-store.js` quality string compatibility (`'auto' \| 'high' \| 'low'`). |
| **Independent Test Suites & QA Harnesses** | `tests/**`, `docs/studio-transformation/ACCEPTANCE-MATRIX.md`, `docs/studio-transformation/evidence/wave*-qa*` | `qa-lead` *(plus domain unit tests authored by each specialist in dedicated `tests/<domain>-*.test.mjs` files)* | All specialists add new slice unit tests in **new** domain-named test files to avoid `tests/` merge collisions! | **`qa-lead` NEVER edits `src/` production files** and never approves unverified claims. |
| **Program Charter, Ledger & Release Docs** | `docs/studio-transformation/PROGRAM-CHARTER.md`, `SOURCE-AUDIT-REGISTER.md`, `MASTER-FINDINGS.json`, `IMPLEMENTATION-STATUS.md`, `dev/validate-master-findings.mjs`, `docs/studio-transformation/release/**` | `release-ev` | `integration-arch` (`SYSTEM-CONTRACTS.md`, `DEPENDENCY-GRAPH.md`, `SWARM-OWNERSHIP.md`, `MASTER-IMPLEMENTATION-PLAN.md`, `DECISION-LOG.md`) | `MASTER-FINDINGS.json` dispositions updated only when backed by commit SHA + verification receipt. |

---

## 3. High-Contention Merge-Order Protocol

Five shared modules (`src/game.js`, `src/main.js`, `src/view.js`, `src/config.js`, `src/input.js`) plus `src/world.js` and `index.html` sit on cross-discipline seams. Every wave merges onto `codex/nc-studio-transformation-20261125` in the exact deterministic sequence below, arbitrated by `integration-arch` and `coordinator`:

### 3.1 Wave 0 Merge Sequence (Docs & Harnesses Only - Zero `src/` Conflicts)
1. `release-ev` (`codex/nc-studio-transformation-20261125` base: preserved 4 audits + `PROGRAM-CHARTER.md` + `MASTER-FINDINGS.json` + `dev/validate-master-findings.mjs`)
2. `integration-arch` (`codex/nc-studio-arch`: `SYSTEM-CONTRACTS.md`, `DEPENDENCY-GRAPH.md`, `SWARM-OWNERSHIP.md`, `MASTER-IMPLEMENTATION-PLAN.md`, `DECISION-LOG.md`)
3. `qa-lead` (`codex/nc-studio-qa`: `ACCEPTANCE-MATRIX.md`, `tests/campaign-production-smoke.mjs`, `evidence/wave0-baseline-qa.*`)

### 3.2 Wave 1 Merge Sequence onto `codex/nc-studio-transformation-20261125`
Execute in strict order `Step 1 -> Step 7`, running `npm test && npm run build && node dev/validate-master-findings.mjs` after **each** step:

1. **Step 1 - `tech-art` (`codex/nc-studio-tech-art`)**:
   - Touches isolated asset pipeline files (`dev/validate-assets.mjs`, `dev/bake-ktx2-atlases.mjs`, `public/ktx2/*`, `src/atlas-pbr.js`, `src/airframe-finishes.js`, `src/boss-finishes.js`). Zero overlap with `game.js`/`main.js`/`view.js`.
2. **Step 2 - `audio-dir` (`codex/nc-studio-audio`)**:
   - Touches `src/audio.js`, `src/audio-samples.js`, `public/audio/*`, `dev/audio_bake/*`, and exports declarative audio dispatch table for Wave 2. Zero overlap with `game.js`/`view.js`/`input.js`.
3. **Step 3 - `ui-input` (`codex/nc-studio-ui-input`)**:
   - Primary writer on `src/input.js`, `index.html`, `src/*.css`, `src/hud-notifications.js`, plus long-dash scrub and minimal `toast()` -> `HudNotificationQueue` adapter in `src/main.js`.
4. **Step 4 - `gameplay-dir` (`codex/nc-studio-gameplay`)**:
   - Primary writer on `src/game.js`, `src/config.js`, `src/salvo-lock.js`, `src/progression-tree.js`, `src/gameplay-state.js`, `src/mission-expansion.js`, `src/missions/missions-late.js`, plus `startMission()` `specializations`/`stormSurge` args in `src/main.js` (lines `573-591`, disjoint from `ui-input`'s HUD/toast lines!).
   - *Conflict rule on `src/config.js`*: Keep `gameplay-dir`'s stat/config changes and ensure `NC-07` / `SF-12` ASCII hyphen scrub (`GAME-26`/`GFX-035`) is preserved on lines `37-38`.
5. **Step 5 - `mission-world` (`codex/nc-studio-missions`)**:
   - Primary writer on `MISSION-REALIZATION-MATRIX.md`, stage geometry modules, `src/boss-signatures.js`, `src/world-themes.js`, `src/world-remaster.js`, and layout sections of `src/world.js`.
6. **Step 6 - `graphics-dir` (`codex/nc-studio-graphics`)**:
   - Primary writer on `src/view.js`, `src/post-effects.js`, `src/water-reflection.js`, `src/district-water.js`, `src/vfx.js`, `src/horizon-perimeter.js`, and shader/window hunks of `src/world.js`.
   - *Conflict rule on `src/world.js`*: Combine `mission-world` scenery/layout edits with `graphics-dir` `waterMaterial` (lines `526-805`) and legacy window box removal (lines `831-842`).
7. **Step 7 - `perf-arch` (`codex/nc-studio-perf`)**:
   - Lands `src/adaptive-quality.js`, `src/render-quality.js`, `vite.config.js`, `dev/perf-budget-gate.mjs`, `src/csm-shadows.js` `'dispose'` listener (`PERF-002`), `src/main.js` single-tick discrete trigger clear (`PERF-008`, line `1569`), and surgical `src/view.js` hunks (`PERF-001` `checkShaderErrors`, `PERF-003` non-MSAA `renderTarget2`, `PERF-005` `REFLECTION_SKIP_LAYER`, `PERF-010` `_radarBg` cache).
   - *Conflict rule on `src/view.js`*: `graphics-dir`'s `GFX-036` `initPostProcessing` depth-copy pass and `perf-arch`'s `PERF-003` `composer.renderTarget2` replacement both touch `FlightView.initPostProcessing()` (`lines 879-944`). `integration-arch` merges both hunks together: `renderTarget1` keeps `4x MSAA` + opaque depth resolved into read-only `sceneDepthTex` (`GFX-036`), while `renderTarget2` uses `{ HalfFloatType, samples: 0, depthBuffer: false }` (`PERF-003`).

### 3.3 Per-File Rules for High-Contention Shared Modules (Waves 2-5)

1. **`src/game.js` (`gameplay-dir` Lock)**:
   - Only `gameplay-dir` (or `integration-arch` during Wave 2/4 integration) modifies `FlightGame` directly.
   - Stage set-piece rules stay modular inside `src/missions/*` and `src/sortie-director.js`; spatial-hash acceleration (`PERF-015`) lives in `src/spatial-grid.js` and hooks into `game.setObstacles()` via a 6-line adapter.
2. **`src/main.js` (`integration-arch` Arbitrated Lock)**:
   - New subsystems MUST NOT grow `src/main.js` inline:
     - Notification logic lives in `src/hud-notifications.js` (`ui-input`).
     - Event-to-audio mapping lives in `src/audio-event-map.js` or `src/audio.js` (`audio-dir`), invoked by a single `dispatchGameEventAudio(audio, event, cueContext)` call in `handleEvents()`.
     - Mission HUD card formatting lives in `getMissionSliceHudState(game)` (`mission-world`).
3. **`src/view.js` (`graphics-dir` Lock -> `integration-arch` Split in Wave 5 `PERF-023`)**:
   - New visual features in Waves 2-4 (Forward Extraction Vessels `GAME-13`, slung cargo pod `GAME-02`, 3D upgrade pods `GAME-24`, projected decals `GFX-025`) MUST be authored in dedicated helper modules (`src/forward-vessels-visual.js`, `src/sling-pod-visual.js`, `src/airframe-upgrades-visual.js`, `src/hazard-decals.js`) and mounted in `FlightView` via thin `create*`/`update*`/`dispose*` lifecycle calls.
   - In Wave 5 (`WP-23`), after Waves 1-4 stabilize `view.js`, `integration-arch` extracts `src/render/post-pipeline.js`, `src/render/scene-lifecycle.js`, `src/ui/radar-canvas.js`, and `src/ui/hud-locks.js` while keeping `FlightView`'s public API 100% intact.
4. **`src/config.js` (`gameplay-dir` Lock)**:
   - Treat `MISSIONS` indices `0..9`, `SHELTER_GROUP_SPECS` (`75` total evacuees), and exported progression symbols as frozen public contracts. Only additive pilot passive fields (`GAME-19`) and ASCII dash normalization (`GAME-26`/`GFX-035`) are permitted.
5. **`src/input.js` (`ui-input` Lock)**:
   - Owned exclusively by `ui-input` across all waves (`WP-02` Touch/Gamepad parity in Wave 1; `WP-22` custom `keyMap` rebinding in Wave 5). Other agents consume the normalized `FlightControls` object returned by `input.sample(aim, dt)`.

---

## 4. Branch Hygiene & Rebase Protocol Between Waves

1. At the close of each wave, `integration-arch` merges all verified specialist branches onto `codex/nc-studio-transformation-20261125` in the wave's merge order, resolves shared seams against `SYSTEM-CONTRACTS.md`, and runs:
   - `npm test`
   - `node tests/campaign-smoke.mjs` (both `missionOverhaul: true` and legacy stock modes)
   - `npm run build`
   - `node dev/validate-master-findings.mjs`
   - `rg -n '[\x{2013}\x{2014}\x{2015}]' index.html src/ public/ dev/ docs/studio-transformation/` (must return `0` matches)
2. `qa-lead` runs independent wave verification against `codex/nc-studio-transformation-20261125` and records receipts so `release-ev` advances `MASTER-FINDINGS.json` dispositions (`IMPLEMENTED_NOT_VERIFIED` -> `INTEGRATED_NOT_VERIFIED` -> `VERIFIED`).
3. Before starting the next wave, every active specialist fast-forwards or rebases its worktree branch onto the newly tagged wave integration commit on `codex/nc-studio-transformation-20261125` (never force-pushing shared branches).
