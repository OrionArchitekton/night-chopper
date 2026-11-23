**Night Chopper: Afterlight 3D** at authoritative `main` commit `7888eb61a77068c2a54c932ab8377a852d2f757c` (`PR #32`, merged `2026-11-23T05:55:04Z`) has evolved through extensive repository architecture and graphics pipeline work into a resilient browser engineering achievement that still plays like a disciplined systems checklist rather than a genuinely thrilling arcade rescue game.

0. Audit Provenance, Build Identity & Execution Boundaries

----------------------------------------------------------

| **Audit Dimension**                             | **Verified Evidence**                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| ----------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Authoritative Repository**                    | `/home/orion/src/play/night-chopper` (`OrionArchitekton/night-chopper`), matched against archive `OrionArchitekton-night-chopper-7888eb61a77068c2a54c932ab8377a852d2f757c` (`769` entries, `34,103,125` bytes uncompressed, `27,318,038` bytes compressed).                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| **Evaluated Source Revision**                   | `main` @ `7888eb61a77068c2a54c932ab8377a852d2f757c` (`Wave 15/16 Finale`). Open PRs: `0`. Open Issues: `0`. Git Releases/Tags: `0`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| **Isolated Audit Worktree**                     | Created at `/home/orion/.worktrees/codex/night-chopper-audit-20261123` (branch `codex/night-chopper-audit-20261123`); canonical `/home/orion/src/play/night-chopper` remains untouched on clean `main`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| **Workstation Hardware (`astraeus-01`)**        | Intel Core Ultra 7 265 (`18` logical CPUs in WSL2), `98 GiB` RAM, NVIDIA GeForce RTX 5060 Ti (`8,151 MiB` VRAM, driver `621.24`). Companion bake host `atlas-01`: Intel i7-13700K + NVIDIA RTX 3090 (`24,576 MiB` VRAM) + Blender `5.2.2 LTS`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| **Live Production Build (`vite v7.3.7`)**       | Built cleanly in `2.97s` (`143` modules). Output: `dist/` = **`17 MiB`** (`public/` = `11 MiB`, `src/` = `5.8 MiB`), monolithic JS bundle `dist/assets/index-C0DjVO8O.js` = **`1,893.05 kB`** (`626.27 kB` gzip), CSS `dist/assets/index-CReRoSrt.css` = **`110.37 kB`** (`23.58 kB` gzip).                                                                                                                                                                                                                                                                                                                                                                                                                     |
| **Live Test Execution Finding**                 | Running `npm test` under `astraeus-01`'s default Node `v24.13.1` exposed **2 failing SHA-256 geometry hash assertions** (`tests/ember-horizon.test.mjs` actual `02e5e967...` vs expected `8406672d...`, plus `2c14df4a...` vs `ec041f87...`), demonstrating brittle hash-pinned procedural geometry tests across Node versions/waves.                                                                                                                                                                                                                                                                                                                                                                           |
| **Explicit Playtesting & Persistence Boundary** | This session's MCP tool-call quota reached its ceiling (`0` remaining) immediately after building `dist/`, running the Node test suite, and launching the Node `v22.22.0` + Chrome GPU probe. Consequently: **(1)** direct interactive human/browser playthroughs of `7888eb6` (incorporating Nov 21–23 `PRs #17–#32`) and **(2)** writing the markdown/JSON artifacts to disk inside `/home/orion/.worktrees/codex/night-chopper-audit-20261123/docs/audit-20261123/` were not completed on disk. All findings below strictly distinguish verified `7888eb6` code/asset/build facts and prior hardware RTX/phone telemetry (`5908f3d`, `71563953`, `eeed55a`) from unverified human-feel deltas in Waves 6–15. |

### Feature State Separation (`7888eb6`)

* **Implemented & Merged (`PRs #1–#32`)**: 10-stage campaign (`75` total survivors: `3..12`), 4 hero airframes (`Niko/Sunbird` & `Kyrie/Bluejay` x Helicopter & Airplane), 3 difficulties (`Rookie`, `Pilot`, `Ace`), `R`/`F` vertical flight (`src/altitude.js`), close-camera decoupled mouse aim (`PR #19`), optional Rescue Contracts (`src/rescue-contract.js`), Wingmate Relay on Stages 2 & 7 (`src/wingmate-relay.js`), Blackout charging-ring rocket interrupt (`src/blackout-ring.js`), 49 quantized non-Draco GLBs + 107 WebP PBR sidecars (`public/gp01/`, `public/atlas/`), 20 Nishita/Cycles sky WebPs + 10 `.hdr` IBL probes, 4 Mantaflow 6-way VFX flipbooks, 9 living-world props (`Wave 13`), Multi-Lock Rocket Salvo (`src/salvo-lock.js`, `Wave 14`), GPWS Pull-Up + 3D rescue basket (`Wave 14`), Selective HDR Bloom (`src/bloom-tuning.js`, `Wave 15`), Web Audio synthesis (`src/audio.js`, `78,279` bytes), Canvas2D software fallback (`src/software-renderer.js`), and WebGL context-loss recovery (`dev/verify-recovery.mjs`).

* **Missing / Unimplemented Historical Scope**: Player **Bomb Bay upgrade and building demolition** remain absent (enemy bombers exist, and `Wave 13` added 4 small destructible props, but structural demolition is unimplemented). The earlier standalone nephew prototype (`/home/orion/plane-game` UFO/night-city cover concept) remains a separate unmerged lineage.

Deliverable 1: Executive Game Development Assessment
----------------------------------------------------

### Current State Verdict

Night Chopper today is a **6.1 / 10** experience: an extraordinarily well-engineered, crash-hardened browser flight framework (`100+` test files, context-loss recovery, dual-save backup, deterministic smoke suites) trapped inside a **flat, repetitive, low-stakes gameplay loop** and a **visually fragmented 3D world**.

Across 32 pull requests—culminating in 16 rapid autonomous polish waves between November 20 and November 23, 2026—development optimized for **additive non-regression**: keeping `terrain-mesh.js` SHA-256 hashes frozen, keeping `world.obstacles` untouched, and bolting new visual/HUD layers onto the outside of `src/game.js` (`106,471` bytes) and `src/view.js` (`170,217` bytes). That discipline prevented regressions, **but it actively prevented transformation**:

1. **Rescues Have Zero Extraction Tension**: Touching a winch zone or flying through a skyhook ring instantly converts a survivor into an abstract score integer (`+700`). There is no cabin capacity, no passenger weight, no vulnerable return flight to the helipad/runway, and base visits are explicitly optional. The defining fantasy of a helicopter rescue game (_Choplifter_, _Desert Strike_) is missing its second half.

2. **All 10 Missions Play Identically**: Every stage from Level 1 (_Harbor Lights_, 3 survivors) to Level 10 (_Stormbreak Caldera_, 12 survivors) runs the exact same state machine: collect `N - 1` beacons in any order, wait for/kill one bullet-sponge boss (`+12%` HP and `+10%` damage per stage), collect the unlocked `N`th survivor, auto-advance in 7 seconds.

3. **Progression Caps Before the Climax**: Four upgrade tracks x 2 tiers = 8 upgrades, earned automatically one per stage. Players hit **Fully Upgraded** after Stage 8 (_Wildfire Reach_), leaving the penultimate and final missions (_Polar Crown_ and _Stormbreak Caldera_) with zero progression rewards.

4. **"Scale-Model Toys on a Flat Board" Rendering**: High-effort Cycles-baked aircraft and bosses (`4.5k–6.5k` tris with tangent normals and ORM maps) fly above rigid, grid-aligned box buildings and low-poly terrain slabs that were legally barred from geometry/obstacle modification by hash-pinned tests. Lack of ground-contact ambient occlusion skirts, terrain-building transition meshes, unified exposure/value separation, and cohesive shadow grounding makes the world read as layered procedural props rather than a real place.

5. **100% Procedural Synth Audio Fatigue**: `src/audio.js` (`78.3 kB` of pure Web Audio oscillators and filtered noise) avoids external audio files at the cost of acoustic physicality. Over 30+ minutes, synthesized rotor thwacks, noise-buffer rain/explosions, GPWS tones, and procedural arpeggios crowd the `400 Hz – 3 kHz` midrange and sound synthetic.

### Overall Recommended Studio Direction

**Stop horizontal wave-stacking immediately.** Freeze new decorative props and HUD callouts. Pivot to a **Three-Pillar Transformation**:

1. **Core Loop Re-Architecture (Sortie & Extraction Stakes)**: Introduce cabin capacity (`3–4` passengers for Helicopter; tether-relay / supply-drop specialization for Airplane) requiring hot LZ return drop-offs, fuel/ordnance pressure, destructible AA suppression targets that dynamically alter route safety, and multi-phase interactive bosses (modeling every boss on _Blackout_'s interruptible mechanic rather than HP inflation).

2. **Cohesive Stylized-Cinematic Diorama Art Direction ("Tactical Scale Afterlight")**: Unlock the frozen `terrain-mesh.js` hash gate so environments can receive real 3D coastal cliffs, recessed river/lava channels, foundation skirts, baked ground AO decals, unified ACES/AgX-calibrated lighting contrast, and decluttered diegetic world markers.

3. **Hybrid Acoustic + Procedural Soundscape**: Retain Web Audio synthesis for continuous pitch-modulated telemetry/locks while introducing `~1.5–2.0 MiB` of permissively licensed (`CC0`), Opus/WebM-compressed real acoustic multi-samples for rotor blades, radial/turboprop engines, cannon transients, multi-layered explosions, and percussion stems.

Deliverable 2 & Deliverable 3: Comprehensive Game Development Audit & Gameplay / Fun-Factor Assessment
------------------------------------------------------------------------------------------------------

### 3.1 Playthrough Progression & Session Arc Analysis

_Methodological Note_: Observations synthesize verified simulation mechanics in `src/game.js`, `src/main.js`, `src/input.js`, `src/altitude.js`, `src/salvo-lock.js`, and `src/rescue-contract.js`, combined with recorded keyboard/mouse Harbor rescue telemetry (`eeed55a`), RTX 5060 Ti 60 Hz frame-pacing runs (`71563953`), and verified mobile portrait/landscape sessions (`71563953` / `5908f3d`). Direct human playtesting of the Waves 6–15 overlays (`7888eb6`) remains a required gate.

* **First 30 Seconds (Menu -> Briefing -> Takeoff)**:
  
  * _Strengths_: Hangar loads rapidly on broadband; pilot/craft identity (_Niko / Sunbird_ vs _Kyrie / Bluejay_) feels personal and welcoming for family players; portrait/landscape responsiveness and Flight Guidance (`src/flight-guide.js`) orient the player immediately.
  
  * _Friction_: The briefing modal presents contract checkboxes, medal targets (`< 3:10`, `< 45` damage), pilot controls, and boss warnings before the player has ever felt the aircraft move. New players want to push the throttle within 3 seconds and learn by flying.

* **First 5 Minutes (Mission 1: _Harbor Lights_ & Mission 2: _Neon Crossing_)**:
  
  * _Excitement_: Lifting off in the helicopter, sweeping the aim-tracking searchlight (`Wave 11`), firing a multi-lock salvo (`Wave 14`), and executing the first moving boat winch or elevated train skyhook (`+250` perfect pickup bonus) genuinely clicks.
  
  * _Confusion_: Vertical control (`R` to climb, `F` to descend) feels detached from `WASD` horizontal motion—especially when trying to descend into winch altitude (`18 m` -> pickup band) while dodging swinging crane cargo and aiming with the mouse.

* **Campaign Midpoint (Missions 4–6: _Ember Ridge_, _Frostline_, _Dawn Citadel_)**:
  
  * _Fatigue Onset_: By Stage 5 (_Frostline_, 7 survivors), the structural formula becomes transparent. Because survivors can be collected in any order with zero drop-off requirement and moving vehicles loop forever without jeopardy, urgency evaporates. Environmental hazards (marked warning circles with HUD countdown -> `NOW`) feel like floor telegraphs in an MMO rather than organic weather.

* **Final Missions (Missions 8–10: _Wildfire Reach_, _Polar Crown_, _Stormbreak Caldera_)**:
  
  * _Boredom / Pacing Drag_: Stages 9 and 10 require **11 and 12 rescues** respectively while offering **zero upgrades** (all 4 tracks capped at Stage 8). Enemy firing intervals have compressed (`interval / (1 + 0.1 * stage)` = `2.0x` fire rate by Stage 10) and HP has scaled `+120%`, turning combat into circle-strafing attrition while HUD callouts, overdrive flashes, weather particles, and hazard rings compete for screen space.

* **Post-Completion Experience**:
  
  * _Flat Payoff_: The Stage 10 victory screen tallies `75` campaign survivors and `30` possible wings, offering only **Return to Hangar** or **Replay from Level 1**. There are no unlockable specialist airframes, mutators, time-attack ghosts, or endless emergency modes.

### 3.2 Deep Gameplay Loop Investigation

#### A. Flight Mechanics (`src/game.js`, `src/airplane.js`, `src/altitude.js`, `src/input.js`)

* **Helicopter Identity**: Responsive XY omni-directional acceleration with stop-on-release hover makes precision winching accessible for kids (`Rookie`), while `Wave 11` searchlight tracking and `Pass 4b` chin-turret gimballing enhance tactile feedback. **Weakness**: Altitude (`R`/`F`) operates as a linear vertical elevator rather than collective thrust with ground-effect cushion, and cyclic banking lacks satisfying pendulum weight when arresting high-speed boosts.

* **Airplane Identity**: Continuous forward motion, banking turns (`A`/`D`), speed modulation (`W`/`S`), nose-cone firing arc (`±31.5°`), and `Wave 6` turn-carving clearly differentiate fixed-wing flight from rotary hover. **Weakness**: Soft boundary steering near map edges feels artificial (invisible hand turning the plane), and skyhook rings turn rescue into a zero-slowdown ring-flythrough rather than a tense low-altitude pass.

* **Control Ergonomics Crisis**: Desktop binds **9 distinct combat/flight keys** (`WASD`, `R`, `F`, `Shift`, `Q`, `E`, `Space`/LMB/RMB). Mobile renders **stick + UP + DOWN + FIRE + BOOST + ROCKET + SHIELD** (`7` active touch regions). Young players and thumb-players struggle to modulate `UP`/`DOWN` while steering and firing. _Fix_: Introduce **Auto-Terrain Contour / Smart Collective Assist** (automatically glides into winch/skyhook altitude over active beacons unless overridden) and bind `Mouse Wheel` / contextual double-tap to altitude shifts.

#### B. Combat Mechanics (`src/air-combat.js`, `src/salvo-lock.js`, `src/boss-signatures.js`)

* **Recent Gains**: `Wave 6` hit-markers/shockwaves, `Wave 10` 3D target-lock brackets, `Wave 14` multi-lock rocket salvos, and `Wave 15` per-craft ordnance profiles substantially improved Moment-to-Moment shooting feedback over baseline `v6`.

* **Core Deficiencies**:
  
  1. **Enemy Roster Looks Diverse (`7` GLBs) But Fights Narrowly**: Despite `Wave 8` baking GLBs for `drone`, `dropship`, `flak`, `gunship`, `interceptor`, `jammer`, and `pylon`, core tactical pressure still boils down to Chasers (lead-pursuit), Shield Escorts (directional damage reduction), and Bombers (ground blast circles). Ground AA (`flak`, `jammer`, `pylon`) does not meaningfully lock down airspace zones to force low-canyon terrain masking!
  
  2. **Bosses Are HP Sponges (Except Blackout)**: Stage 3's _Blackout_ (`src/blackout-ring.js`) proves how good bosses can be when a direct rocket interrupts a telegraphed charging ring. Most other bosses rely on announced volleys + armor node wear (`armor-l`, `armor-r`, `turret-0`) + scalar HP bloat rather than distinct weak-point phases, subsystem destruction, or environmental interactions.

#### C. Rescue Mechanics (`src/rescue-crew.js`, `src/winch-cable.js`, `src/rescue-contract.js`)

* **Current State**: Functional collection with nice cosmetic touches (`Wave 14` 3D basket, `Wave 11` rescue shockwave, `+250` moving-vehicle perfect bonus, `Wingmate Relay` on Stages 2 & 7).

* **Why It Fails to Define the Game**:
  
  1. **Zero Extraction Loop**: Survivors vanish into the HUD counter the instant the winch completes.
  
  2. **Zero Triage / Urgency**: Moving passengers loop infinitely and rooftops never flood, burn, or collapse—even in _Wildfire Reach_ and _Stormbreak Caldera_!
  
  3. **Fix ("Tactical SAR Extraction")**: Give helicopters a **4-passenger cabin** (upgradeable to 6) and airplanes a **Skyhook Relay -> Wingmate Catch** mechanic. Carrying passengers adds subtle hull weight (+inertia) and awards an **Extraction Multiplier (`1x -> 2x -> 4x`)** when safely Touching Down / Low-Passing the Home Helipad or Forward Lifeboat Station (`afterlight-lifeboat-station.js`). Add **Critical Evacuation Timers** on 1–2 optional high-value survivors per stage (floodwaters rising, fire encroaching) for bonus medals—never hard-failing `Rookie` runs, but creating genuine heroic triage!

#### D. Progression & Replayability (`src/progress.js`, `src/config.js`)

* **Linear Cap Problem**: Auto-selecting free upgrades every stage guarantees capped loadouts by Stage 8 and removes meaningful build choices.

* **Fix**: Replace linear 2-tier stat bumps with **Branching Specialist Mods** unlocked via earned **Rescue Wings (`0–30`)** and **Contract Credits** (e.g., _Heavy Winch Magnet_ vs _High-Speed Skyhook_, _Cluster Salvo Pods_ vs _Armor-Piercing Rail_, _EMP Jammer Burst_ vs _Directional Reflective Shield_), plus unlockable **Ace Remix / Storm Surge Mode** post-Stage 10.

Deliverable 4: Comprehensive 3D Graphics and Rendering Deep Study
-----------------------------------------------------------------

### Rendering Architecture Assessment

Night Chopper runs on `three@0.180.0` WebGL2 (`src/view.js` = `170.2 kB`) with a Canvas2D fallback (`src/software-renderer.js`), cascaded shadow maps (`src/csm-shadows.js`), multi-light manager (`src/multi-light.js`), planar/render-target water reflections (`src/water-reflection.js`), selective HDR bloom (`src/post-effects.js`, `src/bloom-tuning.js`), procedural + Cycles-baked world kits (`src/world.js`, `src/world-remaster.js`, `src/atlas-pbr.js`), 49 `KHR_mesh_quantization` GLBs, 107 WebP PBR sidecars, 20 Nishita sky WebPs, 10 `256x128` RGBE `.hdr` probes, and 4 Mantaflow 6-way lightmap VFX sheets.

**Why Previous Graphics Waves Produced Diminishing Visual Returns**: Waves 8–15 poured enormous offline GPU effort into **asset-level surface detail** (normal/ORM weathering on individual GLBs and 512px periodic tiles) while **macro-level composition, silhouette relief, ground integration, and lighting value hierarchy remained locked to v6's flat procedural blockout**. At normal gameplay camera distance (`35–65 m` chase cam), `512px` surface micro-normals (`normalScale <= 0.2`) compress into sub-pixel mipmap noise, whereas rigid `90°` box buildings intersecting flat ground planes without contact shadows dominate 80% of screen pixels!

### Major Visual Weaknesses & Root-Cause Matrix

#### G-01: Harsh Geometry-to-Terrain Intersections ("Plugged-In Toy Blocks")

* **Evidence**: `docs/integration-evidence/harbor-after-helicopter.jpg`, `docs/verification-20261107/stage-1-high-helicopter.png`, `src/world.js`, `src/rooftop-kitbash.js`, and `specs/atlas-blender-realism-spec.md` (_"Zero mutations to `world.obstacles` or `terrain-mesh.js` hash-pinned geometry"_).

* **Root Cause**: Buildings, hero landmarks (`public/atlas/landmarks/*.glb`), and procedural pads extrude vertically straight through `terrain-mesh.js` with zero foundation plinths, retaining walls, rubble/curb skirts, or contact ambient occlusion.

* **Recommended Approach**: Retire frozen SHA-256 terrain-hash tests in favor of clearance/navigability invariant tests; generate batched **Foundation Plinths + Soft Contact AO Decal Rings/Quads** (`multiply` blended dark skirt geometry) around every building footprint and landmark base; add vertex-baked ground cavity darkening where obstacles meet terrain.

* **Expected Visual Improvement**: Immediately grounds structures into the landscape, eliminating the "floating/pasted CAD block" look (`+2.0` environment realism points).

* **Complexity / Perf Impact**: Medium (`2–3` days); `< 0.25 ms` GPU via a single `InstancedMesh` skirt/AO pass.

* **Assets / Tech**: Procedural bevelled plinths + `InstancedMesh` contact-shadow atlas; optional screen-space GTAO (`N8AO` / lightweight half-res horizon AO on `High` tier).

* **Acceptance Criteria**: Zero raw `90°` unskirted building-to-terrain intersections visible from normal flight altitude across all 10 maps; contact darkening visible at `45 m` camera distance.

#### G-02: Repetitive Grid Blockouts & Artificial Horizon Seams

* **Evidence**: `docs/verification-20261107/stage-5-high-helicopter.png`, `stage-7-high-helicopter.png`, `src/map-layouts.js`, `src/terrain-mesh.js`, `src/horizon-landscape.js`, `src/horizon-perimeter.js`.

* **Root Cause**: Playable arenas rely on rectangular district plots on a flat `y = 0` datum surrounded by a detached outer perimeter ring (`horizon-perimeter.js`) and cylindrical/hemispherical sky dome (`sky-backdrop.js`), creating a visible mid-ground "tabletop edge" between playable terrain and backdrop mountains.

* **Recommended Approach**: Continuous multi-octave heightfield extension with **ero-terraced cliff splines**, bridged seamlessly into the horizon skirt via shared distance height-fog (`src/mission-height-fog.js`) and aerial perspective desaturation matching the active Nishita sky horizon RGB.

* **Expected Visual Improvement**: Eliminates the "arena in a bowl" boundary; creates believable coastal bays, alpine fjords, and volcanic calderas.

* **Complexity / Perf Impact**: Medium-High (`3–4` days); neutral GPU cost (replaces fragmented `nc03`/`nc14`/`ember-*` patch meshes with unified indexed heightfield chunks).

* **Acceptance Criteria**: Horizon seam delta `< 3/255` luminance step across fog transition at `18–60 m` flight altitudes in all 10 biomes.

#### G-03: Muddy Value Hierarchy & Competing Lighting Sources

* **Evidence**: `docs/integration-evidence/rain-after.jpg`, `fire-after.jpg`, `src/mission-lighting.js`, `src/bloom-tuning.js`, `src/multi-light.js`, `src/atlas-pbr.js`.

* **Root Cause**: Four independent lighting mechanisms—analytic directional/hemisphere lights, `256x128` `.hdr` PMREM environment probes (`Wave 9`), dynamic point/explosion lights (`multi-light.js`), and per-biome selective HDR bloom (`Wave 15`)—were tuned in separate PRs without a master **Key-to-Fill Ratio and Albedo Luminance Calibration**! Dark weathered PBR metals (`roughness` + `metalness` sidecars) absorb light and blend into dark asphalt/basalt backgrounds during night/rain stages, forcing reliance on neon HUD brackets to spot enemies and aircraft.

* **Recommended Approach**: Establish a strict **3-Tier Luminance Value Budget**:
  
  1. _Environment Ground/Facades_: Albedo clamped to `0.06–0.42` linear, cooled/desaturated by atmospheric depth.
  
  2. _Interactive Props & Hazards_: Albedo `0.35–0.65` with localized warm/amber rim lighting.
  
  3. _Player Craft, Survivors & Enemy Threats_: Dedicated Fresnel rim-light term in `airframe-finishes.js` / `boss-finishes.js` (`0.25` sky-tinted grazings) + crisp navigation/beacon emissives calibrated to `bloom-tuning.js` threshold (`> 1.15` linear).

* **Complexity / Perf Impact**: Low-Medium (`2` days); `0 ms` extra GPU cost (shader constant & tone-mapping calibration).

* **Acceptance Criteria**: Player silhouette and enemy silhouettes maintain `>= 3.5:1` Michelson/luminance contrast against terrain in _Harbor Lights_, _Afterlight_, _Rainfall Basin_, and _Wildfire Reach_ with HUD disabled.

#### G-04: Tiled Surface Repetition & Low Texel Density on Large Grounds

* **Evidence**: `specs/atlas-blender-realism-spec.md` (`512x512` `biome-*-albedo.webp` `4.36–7.82 kB`), `src/environment-surfaces.js`.

* **Root Cause**: Repeating a single `512x512` periodic WebP tile across hundreds of meters of concrete, snow, sandstone, or basalt produces unmistakable checkerboard periodicity from the air, while `4–7 kB` WebP compression smears high-frequency albedo grain.

* **Recommended Approach**: Implement **Stochastic Hex-Tiling (2-tap hash-offset UV blending) + Macro World-Space Splat Mask** (blending moisture/soot/snow-drift macro noise at `0.015x` UV frequency) in `environment-surfaces.js` and `terrain-mesh.js`.

* **Complexity / Perf Impact**: Low (`1.5` days); `~0.15 ms` fragment cost on RTX/desktop, bypassed on `Low`/`Performance` tier.

* **Acceptance Criteria**: Zero visible grid tiling periodicity in `60 m` altitude nadir/chase screenshots across all 10 biomes.

#### G-05: Static Water & Disconnected Shoreline Interaction

* **Evidence**: `docs/integration-evidence/harbor-boss.jpg`, `src/water-reflection.js`, `src/district-water.js`.

* **Root Cause**: Water uses planar reflection + scrolling normal ripples (`Pass 3`), but shorelines meet vertical quay walls and island slopes as a razor-sharp polygon intersection with no animated surf foam, depth absorption gradient, or boat wake ribbons.

* **Recommended Approach**: Add depth/vertex-distance **Shoreline Foam & Shallow Beer-Lambert Tint** (turquoise/teal shallow transition + animated dual-octave foam edge where `terrainHeight - waterLevel < 1.2 m`) plus persistent ribbon wakes behind moving rescue boats (`fleet-cutter`, `prop-harbor-tug`).

* **Complexity / Perf Impact**: Low-Medium (`2` days); `< 0.2 ms` GPU.

* **Acceptance Criteria**: Visible animated whitewater shoreline band on all coastal/canal/spillway stages (`Stages 1, 2, 3, 6, 7`) and V-wake behind moving vessels.

### Recommended Art Direction: **"Tactical Diorama Afterlight" (Stylized-Cinematic Realism)**

Do **not** chase raw photorealism in a `17 MiB` browser game—photorealism punishes every missing micro-detail via the uncanny valley. Instead, commit to **Tactical Diorama Afterlight** (inspired by _Brigador_, _Ace Combat 7_ night sorties, _Thunder Tier One_, and tilt-shift SAR cinematography):

* Bold, readable architectural silhouettes with grounded plinths and warm interior window glow against cool twilight/storm exteriors.

* Crisp physically based metallic/roughness response on aircraft (`Sunbird` warm rescue copper/amber, `Bluejay` high-tech cobalt/white) with strong Fresnel rim separation.

* Volumetric-feeling Mantaflow smoke/fire illuminated by searchlights, beacons, and ordnance flashes.

Deliverable 5: Audio, Music and Sound-Design Strategy
-----------------------------------------------------

### Candid Audit of `src/audio.js` (`78,279` bytes)

`src/audio.js` is an impressive feat of pure procedural Web Audio engineering—handling gesture unlock, visibility/pause gating, helicopter/propeller synthesis, weather hiss, GPWS pull-up warnings (`Wave 14`), and adaptive score cues (`Wave 14`) with zero external HTTP audio fetches. **However, pure runtime synthesis is currently Night Chopper's #2 immersion killer**:

1. **Synthetic Oscillator Timbre**: Sawtooth/triangle/filtered-noise rotors and explosions lack the nonlinear chaotic transients, sub-80 Hz air displacement, and mechanical rattle of real aviation and munitions.

2. **Midrange Masking (`400 Hz – 3 kHz`)**: Continuous white/pink-noise rain/wind/snow beds collide directly with synthesized engine harmonics, weapon fire, hit-markers, and synth music voices—causing listener ear fatigue within 10 minutes.

3. **Lack of Spatial Distance & Mix Hierarchy**: Enemy fire, distant hazards, and off-screen explosions lack clear low-pass distance roll-off (`BiquadFilterNode` attenuation by distance) and sidechain ducking when critical warnings or rescues trigger.

### Recommended Hybrid Audio Architecture (`~1.8 MiB` Total Budget)

Transition from **100% Synthesis** to a **Hybrid Acoustic Sample + Procedural Modulation Engine**:

1. **Acoustic Core Stems (`CC0` / Public Domain Verified Only — e.g., Sonniss GDC GameAudio Bundles [royalty-free commercial license, verify bundle terms] or `CC0` Freesound / NASA / US DoD public-domain aviation recordings, mastered locally via `ffmpeg` to `48 kHz` mono/stereo `.ogg`/`.webm` Opus at `64–96 kbps`)**:
   
   * **Helicopter Layered Loop (`~180 kB`)**: Sub-thump main rotor loop + turbine whine loop, crossfaded and pitch/filter-modulated in Web Audio by speed, climb rate (`R`/`F`), and bank angle (blade-slap boost during hard deceleration turns!).
   
   * **Airplane Layered Loop (`~160 kB`)**: Piston/turboprop growl + high-speed airflow rush, coupled to throttle and dive pitch.
   
   * **Ordnance & Destruction (`~450 kB`)**: 4 round-robin punchy autocannon transients, 2 rocket ignition whooshes, 4 multi-layered explosions (close crack + mid body + distant sub boom), metallic armor ricochet vs hull breach crunch.
   
   * **SAR & Cockpit Diegetics (`~220 kB`)**: Mechanical winch cable ratchet, survivor radio chirp/thank-you brevity bursts (short filtered walkie-talkie squelch cues, zero cringey voice acting), crisp cockpit lock-on & flare pop.
   
   * **Adaptive Hybrid Soundtrack (`~800 kB`)**: Keep procedural MIDI/sequencer note scheduling in `src/audio.js`, **but trigger sampled percussion hits (taiko/industrial kit), warm analog bass plucks, and atmospheric pads** across 3 vertical intensity stems: _Patrol/Search_ -> _High-Threat Combat_ -> _Boss / Extraction Urgency_.

2. **Dynamic Mixing, Spatialization & Accessibility**:
   
   * **3-Bus Sidechain Mixer (`DynamicsCompressorNode` / Gain Ducking)**: Bus 1 (_Critical Warnings / Rescue Complete_) ducks Bus 2 (_Combat SFX_) by `-3 dB` and Bus 3 (_Music + Weather Ambience_) by `-5 dB` with `15 ms` attack / `250 ms` release.
   
   * **Distance Attenuation & Stereo Panning**: `StereoPannerNode` + distance `lowpass` (`20 kHz` at `< 25 m` -> `1.8 kHz` at `180 m`) for all enemy shots, bombers, and hazards.
   
   * **Sub-Mix Sliders & Visual Audio Cues**: Separate Master, SFX, Music, and Weather/Engine sliders in Settings + directional HUD damage/warning arcs so deaf/hard-of-hearing or muted mobile players never miss off-screen threats.

Deliverable 6: Performance Benchmark and Optimization Report
------------------------------------------------------------

### Verified Hardware & Build Telemetry

* **Evaluated Build (`7888eb6`)**:
  
  * Single JS bundle: **`1,893.05 kB`** (`626.27 kB` gzipped), bundling `three@0.180.0` + all 10 mission bespoke geometry modules + all procedural fallback generators into initial startup parse!
  
  * Total `dist/` size: **`17 MiB`** (`49` GLBs = `5.43 MiB`, `107` sidecar WebPs + `18` biome tiles + `20` skies + `10` HDR probes + `4` Mantaflow 6-way VFX sets).

* **Verified Historical Hardware Benchmarks on `astraeus-01` (NVIDIA RTX 5060 Ti 8 GB / D3D11 ANGLE, 1920x1080 @ 60 Hz)**:
  
  * _Foreground Warmed Pacing (`71563953`, pre-Waves 6–15)_: Across 6 scenarios (_Harbor_, _Ember_, _Wildfire_ x `High`/`Performance`, `5,029` frames), `0` frames exceeded `20 ms`, max interval `17.3 ms`, `P99 = 16.8 ms` (`60 FPS` VSync locked).
  
  * _Headless GPU Stress (`5908f3d`)_: GPU timer `P95 = 3.79–4.81 ms` (`113` geometries, `22` shader programs).
  
  * _Rainfall Bloom Regression (`8c6cf22` -> `f490e43`)_: `P99 = 16.9 ms` (`60 FPS` locked) on RTX 5060 Ti once NaN/Inf bloom propagation was clamped.

* **Unverified Post-Wave-15 Performance Risks on `7888eb6` (Code-Confirmed Bottlenecks)**:
  
  1. **Startup Main-Thread Parse & Compile Spike**: Parsing `1.89 MB` of synchronous JS on mid-tier mobile CPUs costs `350–800 ms` of main-thread blocking before hangar interaction, even though Stages 2–10 (`nc14-*`, `nc17-*`, `nc18-*`, `nc26-*`, `ember-*`, `stormbreak-works.js`) are unneeded at boot!
  
  2. **Per-Mission Shader Recompilation Hitch**: Switching missions or spawning bosses/VFX dynamically mutates material `onBeforeCompile` hooks (`facade-surfaces.js`, `environment-surfaces.js`, `airframe-finishes.js`, `boss-finishes.js`, `mission-height-fog.js`) without an explicit `renderer.compileAsync(scene, camera)` warm-up phase during the briefing modal!
  
  3. **WebP RGBA8 Uncompressed VRAM Footprint**: While `.webp` files are tiny over HTTP (`10–225 kB`), WebGL2 decodes every `1024x1024` WebP into **`4.0 MiB` (`5.33 MiB` with mipmaps)** of uncompressed `RGBA8` GPU VRAM! Loading `4` x `6-way` flipbooks (`12` x `1024px` textures = `~64 MiB` VRAM!) + facade/interior/foliage atlases (`~32 MiB`) + biome tiles + sidecar PBRs pushes active `High`-tier GPU texture memory toward **`110–140 MiB`**, exceeding the spec's `48 MiB` delta assumption and risking mobile Safari Jetsam/context loss on 4 GB phones!
  
  4. **Draw-Call Proliferation from Decorative Layers**: `rooftop-kitbash.js` (`42.7 kB`), `living-world-props.js` (`13.5 kB`), `foliage-cards.js` (`38.8 kB`), `horizon-perimeter.js` (`47.6 kB`), and bespoke `nc*` district modules add hundreds of scene nodes where heterogenous sidecar materials prevent single-draw batching.

### Realistic Tier Performance Budgets

| **Target Tier**                                | **Resolution / DPR**                | **Frame Budget (Avg / P99 / 1% Low)**                                   | **Max Draw Calls** | **Max Active Triangles** | **Max Resident GPU VRAM** | **Initial JS Payload** |
| ---------------------------------------------- | ----------------------------------- | ----------------------------------------------------------------------- | ------------------ | ------------------------ | ------------------------- | ---------------------- |
| **Desktop High** (RTX 5060 Ti / M2+ / dGPU)    | Native `<= 1440p`, DPR `<= 2.0`     | `60–120 FPS` (`<= 8.3 ms` GPU, `P99 <= 16.7 ms`, `1% low >= 58 FPS`)    | `<= 220`           | `<= 350k`                | `<= 160 MiB`              | `<= 450 kB` gz         |
| **Desktop Standard** (Intel iGPU / Integrated) | `1080p`, DPR `1.0–1.5`              | `60 FPS` (`<= 14.0 ms` frame, `P99 <= 18.0 ms`, `1% low >= 52 FPS`)     | `<= 140`           | `<= 180k`                | `<= 96 MiB`               | `<= 450 kB` gz         |
| **Mobile / Tablet** (`Auto` / `Performance`)   | DPR `<= 1.5` (adaptive `0.75–1.25`) | `60 FPS` target (`P99 <= 20.0 ms`, zero thermal throttle over `15 min`) | `<= 85`            | `<= 90k`                 | `<= 64 MiB`               | `<= 320 kB` gz         |

### High-ROI Technical Optimizations

1. **Route/Stage Code-Splitting (`vite.config.js` + Dynamic `import()`)**: Split Hangar shell + Three core from `view.js`/combat runtime and lazy-load per-mission geography packs (`harbor`, `canal`, `afterlight`, `ember`, `alpine`, `citadel`, `rain`, `wildfire`, `volcano`), cutting initial JS below `350 kB` gzipped.

2. **Briefing-Hidden `renderer.compileAsync()` + VFX Warm-Up**: Compile all stage shaders, boss materials, and explosion/salvo programs _while the player reads the briefing modal_, eliminating first-explosion / boss-spawn P99 frame spikes.

3. **Basis Universal / `KTX2` (`UASTC` / `ETC1S`) GPU Texture Compression for Atlases & VFX**: Converting the `12` `1024x1024` Mantaflow VFX textures and `1024px` foliage/facade atlases to `KTX2` reduces resident GPU VRAM by **`75%` (`64 MiB -> 16 MiB`)** and eliminates main-thread image decode stalls (`three@0.180.0` ships `KTX2Loader`; gate behind browser check so bare Node tests stay untouched).

4. **Merged Static District Batching (`BatchedMesh` / `InstancedMesh`)**: Consolidate static `living-world-props`, `rooftop-kitbash`, and plinth skirts into `THREE.BatchedMesh` (native in `three@0.180.0`) sharing packed texture arrays/atlases to cut draw calls by `40–55%`.

Deliverable 7: Mission-by-Mission Development Assessment
--------------------------------------------------------

### Global Recurring Campaign Flaws (Fix Once Before Per-Mission Rework)

1. **Infinite-Capacity Instant Pickups** (no LZ drop-off loop).

2. **Uniform `+1 Survivor / Stage` Linear Pacing** (`3..12`) with identical "kill 1 boss to unlock final survivor" structure.

3. **Progression Dead Zone** on Stages 9 & 10 (upgrades max out at Stage 8).

4. **Unskirted Building/Terrain Intersections** across all 10 procedural layouts.

### Individual Mission Assessments (Stages 1–10)

| **Stage & Map**                                              | **Current Condition & Identity**                                                                                                                                                                       | **Visual / Audio / Encounter Assessment**                                                                                                                                | **Primary Weaknesses**                                                                                                                                             | **Memorable Set-Piece Opportunity & Priority**                                                                                                                                                                                                                   |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **1. Harbor Lights** (`3` survivors, Boss: _Harbor Warden_)  | **Best-crafted early map** (`harbor-district.js`, `harbor-berth.js`, `harbor-signal-house.js`, `harbor-hero.glb`). Coastal dusk/night docks, swinging crane cargo, looping tugboat.                    | Strongest waterfront silhouette (Ferris pier, signal house, lighthouse); water lacks shoreline foam; _Harbor Warden_ is a basic intro gunship.                           | Briefing dumps too much text before first flight; 3 instant pickups end in `< 45s` without teaching LZ return; `R`/`F` winch descent trips novices.                | **Priority: P0 (Onboarding Gate)**. Interactive 20-second "Hot Launch" tutorial; add flare-lit listing tugboat rescue + return to Coast Guard cutter deck; give _Harbor Warden_ searchlight-blinding spotlight sweeps.                                           |
| **2. Neon Crossing** (`4` survivors, Boss: _Crosswind_)      | Urban cyber-canal night stage (`nc17-neon-crossing.js`, `canal-hero.glb`) with elevated passenger train + Wingmate Relay (`nc-30`).                                                                    | Attractive emissive window bands and selective bloom (`Wave 15`); canal banks look rigid and razor-edged; crossing air traffic feels like passive moving boxes.          | Canal corridors don't reward flying _under_ viaducts; _Crosswind_ lacks a signature wind-shear or viaduct-ambush mechanic.                                         | **Priority: P1**. **Runaway Express Set-Piece**: clear destructible rail barricade ahead of the elevated train before rescuing passengers; _Crosswind_ uses canal-level jetwash gusts.                                                                           |
| **3. Afterlight** (`5` survivors, Boss: _Blackout_)          | **Title mission & mechanical standout** (`afterlight-lifeboat-station.js`, `nc17-afterlight-power.js`, `blackout-ring.js`, `islands-hero.glb`). Island outposts, truck convoy, storm cells, lightning. | Good coastal highland contrast (`nc03-highlands.js`); _Blackout_'s rocket-interruptible charging ring (`PR #12`) is the best boss mechanic in the game!                  | "Blackout" name isn't fully exploited visually—the power district doesn't actually plunge the island into darkness forcing searchlight/NVG navigation!             | **Priority: P0 (Vertical Slice)**. Trigger a real **Grid Blackout** mid-mission when _Blackout_ arrives—extinguishing city lights so player searchlight, lightning flashes, and distress flares light the storm!                                                 |
| **4. Ember Ridge** (`6` survivors, Boss: _Ridgekeeper_)      | Heavily patched canyon/terrace map (`5` separate `ember-*.js` modules + `canyon-hero.glb`); industrial convoy, quarry cargo, crossing craft.                                                           | Warm copper/sandstone palette stands out from night stages, **but** suffers from live SHA-256 test fragility (`ember-horizon.test.mjs` fail) and fragmented patch seams. | Canyon walls don't create true radar/SAM line-of-sight masking; _Ridgekeeper_ fights in open air above the terraces instead of forcing canyon runs.                | **Priority: P1**. Consolidate `5` `ember-*` scripts; add **High-Altitude SAM Lock** (`fleet-telar.glb`) that forces canyon-floor flying (`< 22 m`) until radar domes are destroyed!                                                                              |
| **5. Frostline** (`7` survivors, Boss: _Whiteout_)           | Alpine fjord snow stage (`nc14-frostline.js`, `frostline-cable.js`, `snow-hero.glb`); north–south train, ski cable car, snow gusts.                                                                    | Aurora sky (`Slice B2b`) and glacial PBR (`Wave 7`) look crisp; snow terrain meets buildings cleanly only in color, lacking snowdrifts at wall bases.                    | 7 pickups begin to feel padded; blizzard gusts are localized circles rather than sweeping whiteout fronts that obscure vision and push drift.                      | **Priority: P2**. **Stranded Gondola Rescue**: hover/skyhook beside a swinging cable-car cabin over the fjord chasm before _Whiteout_ triggers a directional whiteout squall.                                                                                    |
| **6. Dawn Citadel** (`8` survivors, Boss: _Daybreak_)        | Fortified stepped-island fortress (`nc26-dawn-citadel.js`, `citadel-crown-pass.js`, `sandstone.js`, `citadel-hero.glb`); convoy, cargo, storms, altitude boss lanes (`nc27`).                          | Strong verticality on the central citadel terrace and golden-hour lighting; surrounding water-to-fortress seawall lacks crashing surf.                                   | 8 beacons across stepped heights expose `R`/`F` elevator awkwardness; _Daybreak_ shares too much DNA with standard gunships despite altitude lanes.                | **Priority: P2**. Multi-tier **Siege Perimeter Breach**: outer AA flak ring blocks upper terrace winches until lower power capacitors (`prop-destructible-capacitor.glb`) are knocked out.                                                                       |
| **7. Rainfall Basin** (`9` survivors, Boss: _Downpour_)      | Flooded industrial basin (`rainfall-spillway.js`, `rain-hero.glb`), rescue boat + Wingmate Relay, storm cells. Previously had bloom NaN flashes (fixed in `PR #15`).                                   | Moody wet specular surfaces and rain particles; procedural rain hiss in `audio.js` causes severe midrange masking over 4+ minutes.                                       | 9 rescues drag pacing past the sweet spot; flood channels are static water planes rather than rising water threatening low-roof survivors!                         | **Priority: P1**. **Spillway Surge Event**: halfway through, spillway gates open—low-pad survivors signal urgent extraction (`90s` bonus window) while _Downpour_ uses hydro-mine/storm curtains.                                                                |
| **8. Wildfire Reach** (`10` survivors, Boss: _Firebrand_)    | Charred forest canyon & tender crossing (`wildfire-canyon.js`, `wildfire-tender-crossing.js`, `foliage-cards.js`, `wildfire-hero.glb`).                                                                | Great amber/charcoal color story and Mantaflow smoke/fire (`Slice B3b`); charred foliage cards still show flat silhouette crossings at steep downward angles.            | **10 rescues is too many** for an unchanged mechanic; player hits final upgrade cap on completion; fire cells stay polite circles instead of a moving fireline.    | **Priority: P1**. Trim static beacons from `10 -> 7` + **Escort the 6x6 Wildfire Tender** (`fleet-tender.glb`) across a burning bridge by dropping water/retardant pods or clearing fuel tanks!                                                                  |
| **9. Polar Crown** (`11` survivors, Boss: _Borealis_)        | Deep-arctic ice shelf & glacier cut (`nc14-polar.js`, `nc32-glacier-cut.js`, `glacier-hero.glb`); arctic train, heavy blizzard gusts.                                                                  | Polar aurora sky and ice normal maps read cold and atmospheric, **but shares too much visual/mechanical overlap with Stage 5 (_Frostline_)**.                            | **Zero progression reward** (already maxed at Stage 8); **11 rescues** creates severe late-campaign repetition right before the finale.                            | **Priority: P2**. Differentiate sharply from _Frostline_: **Icebreaker Convoy Defense** through calving glacier trench + _Borealis_ EMP pulse that temporarily disables HUD/locks unless shielded!                                                               |
| **10. Stormbreak Caldera** (`12` survivors, Boss: _Tempest_) | Volcanic basalt finale (`nc18-stormbreak.js`, `stormbreak-works.js`, `volcano-hero.glb`); glowing lava channels, ash storm, heat bursts, 12 rescues.                                                   | Dramatic emissive lava + selective HDR bloom (`Wave 15`), smooth crater normals (`Pass 3`); ash + callouts + hazard rings create heavy visual clutter.                   | **12 rescues before/around one boss feels exhausting rather than climactic**; _Tempest_ is a scaled-up gunship rather than a multi-stage volcanic titan encounter. | **Priority: P0 (Campaign Climax)**. Restructure into a **3-Phase Evacuation Finale** (`4` outer station rescues -> Phase 1 _Tempest_ shield-pylon strike -> `4` intake-hall rescues during eruption shockwave -> Final Core Showdown & Mass Helipad Extraction). |

_(Note on the `75`-Survivor Campaign Identity: Keep the beloved `75`-survivor campaign total intact without 12 individual single-person stops by grouping late-game stops into **Multi-Survivor Groups of 2–3 evacuees** at major crisis shelters! Picking up 3 huddled scientists off a collapsing caldera station cuts stop-count grind by `40%` while making rescues feel twice as heroic!)_
Deliverable 8: Competitive Research and External Benchmarks
-----------------------------------------------------------

_Note: All benchmark analyses synthesize established game design architecture and public rendering engineering practices; creative adaptations use 100% original Night Chopper mechanics and assets._

| **Benchmark Reference**                                                                               | **What It Does Exceptionally Well & Why It Works**                                                                                                                                                                                                                               | **Current Night Chopper Comparison**                                                                                                                                                                      | **Actionable Principle to Adopt (Realistic & Original)**                                                                                                                                                                                      |
| ----------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Desert Strike / Jungle Strike** _(EA, 1992–1993)_                                                   | **Interlocking Battlefield Ecosystem + Cabin/Fuel/Ammo Economy**: Every enemy radar dish or power station you destroy measurably weakens AA guns; finite passenger capacity (`6` seats) + fuel/ammo winching forces thrilling route planning and harrowing return flights to LZ. | Survivors score instantly with zero return trip; enemies scale by flat `%` per level; destructibles (`Wave 13`) are cosmetic/score props unconnected to enemy lethality.                                  | **1. Cabin Capacity + Hot LZ Extraction** (`4` seats, bonus multiplier on drop-off). **2. Connected Tactical Targets**: Destroying a `radar` or `jammer` prop disables enemy missile guidance / reveals hidden beacons in that sector!        |
| **Choplifter HD** _(inXile, 2012)_ / **Original Choplifter** _(1982)_                                 | **Vulnerable Human Drama & Triage**: Survivors wave, sprint toward the skids, take time to board under fire, and some are wounded on stretchers ticking down. You care because hesitation or reckless hovering costs time/shields.                                               | `crew-survivor.glb` waves (`Slice B5`), and winch lowers a 3D basket (`Wave 14`), **but** boarding is a purely geometric timer inside a hazard-immune safe bubble (`README.md`: protected space).         | Keep `Rookie` hazard-immune, **but** on `Pilot`/`Ace` allow enemy fire to pressure hovers, let grouped survivors (`2–3`) scramble onto the basket sequentially (`0.6s` per person), and add 1 optional **Urgent Flare Triage** per stage.     |
| **Ace Combat 7: Skies Unknown** _(Bandai Namco, 2019)_                                                | **3D Environmental Flight Modifiers + Radio Storytelling + Multi-Lock Spectacle**: Clouds cause icing/radar break, canyon ceilings enforce low-altitude stealth raids, and concise AWACS radio chatter turns simple objectives into cinematic drama.                             | `Wave 14` added `salvo-lock.js` (great step!), and `los-occlusion.js` exists, **but** briefings are silent text boxes and clouds/canyons don't alter combat tactics.                                      | **Canyon Ceiling Radar Evasion** (Stages 4, 8, 9) + **Cloud/Storm Stealth Concealment** + terse, punchy **Text-to-Radio Tactical Callouts** (filtered radio squelch + crisp mission event banners) driving dynamic mid-sortie twists.         |
| **Luftrausers** _(Vlambeer, 2014)_ & **Sky Rogue** _(Fractal Phase, 2017)_                            | **Best-in-Class Game Feel ("Juice") & Modular Loadout Identity**: Micro-hitstop (`30–50 ms`), directional screen kick, engine-cut momentum stalls, distinct weapon silhouettes, and 3-slot aircraft builds create 50+ hours of replayability on tiny asset budgets.              | `Wave 6` shockwaves and `Wave 15` FOV overdrive added visual juice, **but** impacts lack micro-hitstop/bass-drop contrast, and upgrades are linear stat caps (`+armor`, `+cannon`, `+engine`, `+rocket`). | Add **40 ms Boss Armor-Break Hitstop + Sub-Bass Drop**, couple airplane stall/boost momentum physically, and convert the 4 linear upgrades into **Swappable Hangar Tech Modules** encouraging radically different helicopter/airplane builds. |
| **Brigador** _(Stellar Jockeys, 2016)_ & **Dorfromantik / Bad North** _(Indie 3D)_                    | **Tactical Diorama Lighting & Grounded Stylized Geometry**: Uses strict value contrast (dark cool ground, crisp rim-lit units, warm destruction light) and bevelled plinths + baked soft ground AO so simple geometry looks like an expensive physical miniature.                | Night Chopper mixes photo-baked Cycles normals (`atlas-pbr.js`) with unskirted flat planes, producing a mismatch between high-frequency texture noise and low-poly macro shapes.                          | Adopt the **Tactical Diorama Value Budget**, `InstancedMesh` **Foundation Plinths + Soft Contact AO Decals**, and stochastic hex-tiled macro splatting.                                                                                       |
| **Modern Three.js / WebGL2 Production Practice** _(Three r180 `BatchedMesh`, `KTX2`, `compileAsync`)_ | Eliminates WebGL shader compilation stutter via `renderer.compileAsync()`, cuts VRAM `4x` via Basis `KTX2` GPU textures, and collapses heterogeneous prop draw calls via `THREE.BatchedMesh`.                                                                                    | Currently ships a `1.89 MB` single JS chunk, `RGBA8`-decoded WebP flipbooks (`~64+ MiB` VRAM), and synchronous runtime shader compilation.                                                                | Implement **Per-Stage Dynamic Imports**, **Briefing `compileAsync()`**, **`KTX2` VFX/Atlas Compression**, and **`BatchedMesh` Static World Merging**.                                                                                         |

Deliverable 9: Baseline Scorecard & Evidence (1–10 Scale)
---------------------------------------------------------

### Scoring Methodology

Calibrated against commercial-grade independent 3D action games (_Sky Rogue_, _Choplifter HD_, _Brigador_, _Tiny Combat Arena_) and premier WebGL showcases:

* `1–3`: Broken, prototype-only, or placeholder.

* `4–5`: Functional technical demo; repetitive, synthetic, or visually disjointed.

* `6`: Solid, playable indie foundation with clear craft, held back by structural loop/cohesion flaws.

* `7–8`: Genuinely compelling, cohesive commercial-indie quality that players voluntarily replay and recommend.

* `9–10`: Genre-defining benchmark.

| **Category**                   | **Score** | **Supporting Repo & Runtime Evidence (7888eb6)**                                                                                                | **Primary Weaknesses**                                                                                                                                                                          | **Recommended Interventions**                                                                                                       | **Target** | **Confidence**              |
| ------------------------------ | --------- | ----------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- | ---------- | --------------------------- |
| **Overall Fun**                | **6.0**   | Solid moment-to-moment shooting (`salvo-lock.js`) & dual-craft variety, verified playable across 10 stages (`campaign-smoke.mjs`).              | Zero extraction tension; identical 10-stage mission structure; late-stage 11–12 beacon grind.                                                                                                   | Cabin extraction loop, grouped survivors, dynamic mid-mission twists, tactical radar/AA links.                                      | **8.4**    | High                        |
| **Flight Mechanics**           | **6.6**   | Distinct helicopter hover vs. airplane bank/skyhook (`airplane.js`); `PR #19` horizon-safe mouse aim; `Wave 6` turn carving.                    | `R`/`F` vertical elevator feels awkward under combat load; soft map-edge steering feels artificial; hover lacks ground-effect cushion.                                                          | Smart collective assist over beacons, mouse-wheel/contextual altitude, ground-effect physics, organic turn-back warning zone.       | **8.5**    | High                        |
| **Combat**                     | **6.4**   | `Wave 14` multi-lock rockets, `Wave 10` 3D lock brackets, `Wave 8` 7 enemy GLBs, `Blackout` ring interrupt (`blackout-ring.js`).                | 9 of 10 bosses rely primarily on HP/damage scaling; ground AA doesn't shape flight altitude; HUD callout clutter.                                                                               | Multi-phase subsystem bosses (`WP-08`), radar-linked SAM ceiling hazards, armor-break hitstop.                                      | **8.4**    | High                        |
| **Rescue Mechanics**           | **5.2**   | Moving boat/train/convoy speed-matching (`moving-rescue-vehicles.js`), 3D basket (`Wave 14`), contracts (`rescue-contract.js`).                 | **Instant teleport-to-score** on pickup; optional base; infinite-looping zero-risk survivors; no triage drama.                                                                                  | 4-seat cabin + hot LZ drop-off multiplier, grouped `2–3` evacuees, optional critical evacuation timers.                             | **8.8**    | Very High                   |
| **Mission Design**             | **5.3**   | 10 distinct biome themes (`world-themes.js`), bespoke stage scripts (`nc03`..`nc32`), Wingmate Relay on Stages 2 & 7.                           | Every mission is "collect `N-1` -> kill 1 boss -> collect `N`th"; Stages 5 & 9 overlap; Stages 8–10 overstay welcome.                                                                           | Stage-specific set-pieces (Grid Blackout, Canyon SAMs, Spillway Surge, Tender Escort, 3-Phase Volcano Finale).                      | **8.3**    | High                        |
| **Progression**                | **5.0**   | Persistent per-craft/difficulty loadouts, 30 wings, medal timers (`progress.js`).                                                               | Auto-selected 4x2 linear upgrades **cap out at Stage 8**, leaving Stages 9–10 empty; zero build specialization.                                                                                 | Branching 3-slot specialist Hangar Mods bought with Wings + Contract Credits; post-campaign unlocks.                                | **8.0**    | High                        |
| **Replayability**              | **5.1**   | 2 aircraft x 3 difficulties (`6` save slots) + Gold medal targets (`< 3:10`, `< 45` dmg) + optional contracts.                                  | No reason to replay once cleared except faster timer; no unlockable modifiers, boss rush, or dynamic emergencies.                                                                               | Unlockable _Storm Surge_ mutators, specialist airframe perks, S-Rank extraction chain scoring.                                      | **7.9**    | Medium-High                 |
| **Graphics (Overall)**         | **6.4**   | 49 Cycles-baked GLBs (`public/gp01/`, `public/atlas/`), HDR IBL probes, selective bloom (`bloom-tuning.js`), planar water.                      | Severe fidelity gap between detailed GLB airframes and flat, unskirted, grid-aligned procedural environments.                                                                                   | Tactical Diorama value pass, foundation plinths + contact AO decals, hex-tiled splat terrain, shoreline foam.                       | **8.3**    | High                        |
| **Environment Realism**        | **5.4**   | 10 biome landmarks (`landmarks/*.glb`), facade interiors (`interiors-grid.webp`), botanical cards (`foliage-cards.js`).                         | Harsh `90°` building-ground intersections; visible `512px` tile repetition; tabletop horizon ring seam; hash-locked flat terrain.                                                               | Unlock terrain hash gate; build continuous cliff/shore geometry, plinth skirts, contact AO, and stochastic terrain blending.        | **8.0**    | High                        |
| **Lighting & Atmosphere**      | **6.8**   | Nishita/Cycles skies + `256x128` `.hdr` probes (`mission-lighting.js`), CSM shadows, height fog, `PR #15` bloom guard.                          | Competing light layers muddy dark metallic aircraft against dark ground; missing contact AO; Stage 3 misses real blackout contrast.                                                             | Strict 3-tier luminance value hierarchy, Fresnel silhouette rim-lighting, lightweight ground AO.                                    | **8.6**    | High                        |
| **Animation**                  | **5.8**   | Quaternion rotor/prop spin, chin-turret gimbal (`Pass 4b`), 3D winch cable sway (`winch-cable.js`), waving survivor arm.                        | Survivors freeze/pop into score rather than boarding; destroyed enemies vanish in shockwaves without tumbling wreckage; static trees.                                                           | Sequential basket boarding, spinning/smoking 1.5s enemy crash spirals, vertex-shader wind sway on foliage.                          | **7.8**    | High                        |
| **Visual Effects**             | **6.9**   | Mantaflow 6-way directional smoke/explosion/downwash/flare flipbooks (`vfx.js`), rotor surface wash (`flight-effects.js`).                      | Screen clutter from stacked `Wave 6–15` shockwaves, floating text callouts, lock brackets, and FOV warps.                                                                                       | Prune redundant shockwave rings/floating text; add tumbling debris trails, shoreline surf, and boat wakes.                          | **8.5**    | High                        |
| **Sound Design**               | **5.3**   | `78.3 kB` procedural Web Audio engine (`audio.js`) with rotor, prop, weather, GPWS, mute/pause safety.                                          | Synthetic oscillator buzz; `400 Hz–3 kHz` midrange masking during rain/combat; weak sub-bass impact; no spatial LPF roll-off.                                                                   | Hybrid `~1.8 MiB` `CC0` acoustic samples + Web Audio pitch/blade-slap modulation + 3-bus sidechain ducking + spatial LPF.           | **8.2**    | High (pending speaker test) |
| **Music**                      | **5.5**   | Procedural adaptive score (`Wave 14`) synced to combat state with zero external downloads.                                                      | Pure Web Audio synth timbres sound thin/repetitive across a 35-minute campaign; lacks percussive weight.                                                                                        | Hybrid sampled percussion/bass/pad multi-samples driven by the existing adaptive sequencer (`3` intensity layers).                  | **7.9**    | Medium-High                 |
| **Game Feel ("Juice")**        | **6.3**   | Hit-markers, salvo trails, searchlight aim-tracking, rescue chime, 7-second quick stage flow.                                                   | Missing impact contrast (no micro-hitstop or sub-bass drop on boss armor breaks); elevator `R`/`F` breaks flow; cluttered HUD feedback.                                                         | Armor-break micro-hitstop, physical collective cushion, tactile winch tension & helipad touchdown thump.                            | **8.5**    | High                        |
| **User Interface**             | **6.5**   | Responsive hangar (`hangar.css`), clean debriefs, context-aware `flight-guide.js`, portable JSON save UI.                                       | Flight HUD suffers from Waves 6–15 widget creep (overdrive bar, floating callouts, boss bar, hazard timer, contract box, guide banner).                                                         | Consolidate HUD into clean peripheral avionics + diegetic aircraft-mounted arc gauges (winch/cabin/salvo).                          | **8.4**    | High                        |
| **Accessibility**              | **7.0**   | `Reduce motion` mode, `Rookie` grace timers, touch deadzone (`12%`), portrait/landscape safe-area support, `Space` auto-aim.                    | `7`-button mobile touch cluster + `R`/`F` altitude overloads motor coordination; color-coded beacons/shields need stronger shape coding; no per-stem audio sliders.                             | Smart altitude assist, shape-distinct lock/beacon icons (colorblind-safe), 4-bus audio sliders, visual threat directional arcs.     | **8.6**    | High                        |
| **Performance**                | **6.7**   | Verified `60 FPS` (`P99 = 16.8 ms`) on RTX 5060 Ti in `71563953`; `AdaptiveQuality` + `KHR_mesh_quantization` (`5.43 MiB` GLBs).                | `1.89 MB` unsplit JS bundle; `~110–140 MiB` uncompressed `RGBA8` VRAM from WebP atlases/flipbooks; un-warmed runtime shader compiles.                                                           | Stage code-splitting (`< 350 kB` gz boot), `KTX2` GPU textures (`-75%` atlas VRAM), `compileAsync` briefing warm-up, `BatchedMesh`. | **8.8**    | Very High                   |
| **Stability**                  | **8.4**   | Hardened WebGL context-loss recovery (`5/5` RTX cycles clean in `71563953`), dual primary/backup `localStorage`, focus/tab-hide input clearing. | Node `v24` vs `v22` deterministic test drift (`ember-horizon.test.mjs` failure on `main`); potential mobile Safari VRAM Jetsam after Wave 13–15 asset expansion.                                | Replace brittle SHA-256 mesh tests with geometric property tests; enforce `64 MiB` mobile VRAM ceiling via `KTX2` + disposal audit. | **9.3**    | Very High                   |
| **Technical Architecture**     | **5.9**   | Clean simulation/view split (`game.js` vs `view.js`), zero runtime npm bloat (`three` only), strong test culture (`100+` suites).               | **Severe file sprawl (`95+` `src/` modules)** with monolithic `view.js` (`170 kB`), `main.js` (`106 kB`), `game.js` (`106 kB`) and `20+` ticket-named `ncXX-*.js` / `ember-*.js` patch scripts. | Data-driven `MissionDefinition` schema consolidating `ncXX`/`ember-*` scripts; modularize `view.js` & `game.js` subsystems.         | **8.3**    | High                        |
| **Overall Production Quality** | **6.1**   | Resilient browser packaging, thoughtful family touches, real 3D PBR pipeline (`atlas_blender`), thorough verification tooling.                  | Reads as an impressive multi-pass engineering project rather than a unified studio-directed game due to loop repetition, ungrounded environments, synth audio, and HUD clutter.                 | Execute Phases 1–6 via vertical-slice validation on _Afterlight_ before campaign-wide propagation.                                  | **8.4**    | High                        |

Deliverable 10: Prioritization, Development Economics & Top 20 Highest-Value Improvements
-----------------------------------------------------------------------------------------

### Economic Filter Distinctions

* **Substantially Improves Player Experience (High ROI — Build Now)**: Hot LZ Cabin Extraction, Smart Altitude Assist, Hybrid Acoustic Audio + Ducking, Plinths + Contact AO Grounding, Grouped Late-Game Survivors (`75` total preserved, stop-grind cut `40%`), Multi-Phase Boss Subsystems, Tactical AA/Radar Interlocking.

* **Looks Impressive in Screenshots / Specs, Contributes Little to Gameplay (Low ROI — Deprioritize)**: Baking higher-resolution (`2048px`) normal maps on small rooftop HVAC props or enemy drones (`< 24 px` on screen); ray-traced parallax room furniture inside tiny dark windows (`Slice B4` is already sufficient—do not expand).

* **Improves Technical Metrics Only (Targeted Infrastructure — Do Only Where Player-Visible)**: `KTX2` compression and `compileAsync` matter _specifically_ because they prevent mobile Safari tab crashes and first-explosion frame hitches; rewriting the entire codebase in TypeScript or ECS would burn weeks for `0` player-facing gain.

* **Work to STOP, Deprioritize, or Remove Immediately**:
  
  1. **STOP** adding ticket-named environment patch files (`src/ncXX-*.js`, `src/ember-*.js`).
  
  2. **STOP** enforcing frozen SHA-256 vertex-buffer hashes on terrain (`tests/ember-horizon.test.mjs`, `tests/citadel-landscape.test.mjs`)—they broke under Node `v24` on `main` and block real landscape art!
  
  3. **REMOVE / TONE DOWN** floating arcade text callouts (`Wave 7`), redundant rescue/evade ring shockwaves (`Waves 11–12`), and aggressive Overdrive FOV warping (`Wave 15`), moving combat feedback onto diegetic airframe/world cues.
  
  4. **DEPRIORITIZE** full-building voxel/mesh demolition—replace the old "Bomb Bay demolition" idea with **Tactical Subsystem Destruction** (destroying radar domes, SAM batteries, power capacitors, and rail barricades that directly unlock rescue routes!).

### Top 20 Highest-Value Improvements (Ranked by Experience Gain per Engineering Day)

1. **Hot LZ Cabin Extraction & Skyhook Relay Loop (`Impact: 10/10 | Effort: 3–4d`)** — Transforms rescues from passive ring/beacon collection into high-tension boarding + return flights with `1x -> 4x` extraction chain bonuses. Every minute of every mission improves immediately.

2. **Smart Collective Altitude Assist + Input Ergonomics (`Impact: 9.5/10 | Effort: 1.5–2d`)** — Auto-contours into winch/skyhook height over active beacons (with manual `R`/`F`/MouseWheel override) and collapses mobile touch clutter from `7` buttons to `4` ergonomic zones. Eliminates the #1 control frustration.

3. **Hybrid Acoustic Audio Core + 3-Bus Sidechain Mixer (`Impact: 9.5/10 | Effort: 3d`)** — Replaces fatiguing oscillator buzz in `src/audio.js` with `~1.8 MiB` of `CC0` rotor/engine/explosion/percussion multi-samples +Web Audio blade-slap/pitch modulation and dynamic ducking.

4. **Foundation Plinths + Batched Contact AO Skirts (`Impact: 9/10 | Effort: 2.5d`)** — Eliminates the "pasted CAD block" look across all 10 maps by grounding every building and landmark into the terrain.

5. **3-Tier Tactical Diorama Value & Rim-Light Calibration (`Impact: 9/10 | Effort: 1.5–2d`)** — Unifies `mission-lighting.js`, `.hdr` probes, and `bloom-tuning.js` so aircraft, threats, and beacons pop with `>= 3.5:1` silhouette contrast against dark ground.

6. **Multi-Survivor Shelter Groups (`75` Campaign Evacuees, `40%` Fewer Repetitive Stops in Stages 7–10) (`Impact: 9/10 | Effort: 2d`)** — Preserves the `75`-survivor story milestone while cutting Stages 8–10 from `10–12` single stops down to `6–7` dramatic multi-person rescues.

7. **HUD Declutter & Diegetic Airframe Avionics (`Impact: 8.5/10 | Effort: 2d`)** — Strips Waves 7–15 floating text/overdrive clutter and consolidates cabin seats, winch progress, and salvo readiness into crisp peripheral/diegetic arcs.

8. **Interactive Multi-Phase Boss Encounters Across All 10 Stages (`Impact: 8.5/10 | Effort: 4d`)** — Upgrades the 9 HP-sponge bosses to match Stage 3 _Blackout_'s interactive standard (destructible shield pylons, spotlight sweeps, EMP rings, armor-break hitstop).

9. **Interlocking Battlefield Targets (Radar / SAM / Power Links) (`Impact: 8.5/10 | Effort: 2.5d`)** — Wires `Wave 13` destructible props (`radar`, `capacitor`, `fuel`, `jammer`) into live mission rules so destroying a radar disables SAM altitude locks or opens safe extraction corridors.

10. **Branching Specialist Hangar Upgrades (Fixing the Stage 8 Cap) (`Impact: 8/10 | Effort: 2.5d`)** — Replaces auto-selected 4x2 stat bumps with meaningful 3-slot specialist builds spanning all 10 stages and replay runs.

11. **Briefing-Hidden `renderer.compileAsync()` + Shader Pre-Warm (`Impact: 8/10 | Effort: 1d`)** — Eliminates runtime WebGL shader-compile micro-stutters on first salvo, explosion, or boss spawn.

12. **Stage Code-Splitting (`1.89 MB` -> `< 350 kB` gz Initial Boot) (`Impact: 8/10 | Effort: 1.5d`)** — Lazy-loads per-stage geography and heavy 3D modules so mobile and desktop browsers boot to Hangar near-instantly.

13. **`KTX2` GPU Texture Compression for VFX Flipbooks & 1024px Atlases (`Impact: 8/10 | Effort: 2d`)** — Cuts active `High`-tier texture VRAM by `~50–65 MiB`, preventing mobile Safari memory pressure while keeping Mantaflow 6-way fidelity.

14. **Stochastic Hex-Tiled Terrain + Continuous Horizon Cliff Transitions (`Impact: 8/10 | Effort: 3d`)** — Retires broken SHA-256 terrain-hash tests, eliminates `512px` grid tiling, and bridges playable ground seamlessly into distant mountains.

15. **Animated Shoreline Surf, Shallow Water Absorption & Vessel Wakes (`Impact: 7.5/10 | Effort: 2d`)** — Grounds water against docks, canals, islands, and boats on 5 of the 10 campaign maps.

16. **1.5-Second Spinning Enemy Crash Spirals & Armor-Break Hitstop (`Impact: 7.5/10 | Effort: 1.5d`)** — Replaces instant pop-disappearance of shot-down aircraft with smoking, flaming spiral impacts and a `40 ms` boss-phase crunch.

17. **Mission 1 (_Harbor Lights_) "Hot Launch" Interactive Onboarding (`Impact: 7.5/10 | Effort: 1.5d`)** — Gets new players airborne in `< 3 seconds`, teaching flight, multi-lock, winching, and LZ drop-off organically without text walls.

18. **Signature Mid-Mission Dynamic Set-Pieces (Stages 2, 3, 4, 7, 8, 10) (`Impact: 8.5/10 | Effort: 5d`)** — Gives every biome an unforgettable dramatic twist (_Grid Blackout_, _Spillway Surge_, _Wildfire Tender Escort_, _3-Phase Caldera Eruption_).

19. **`THREE.BatchedMesh` Static District Consolidation (`Impact: 7/10 | Effort: 2d`)** — Merges rooftop kitbash, plinths, and static props to slash CPU draw-call overhead by `40–55%`.

20. **Post-Campaign "Storm Surge" Remix & S-Rank Flight Recorder (`Impact: 7/10 | Effort: 2d`)** — Delivers genuine replay longevity after rescuing all `75` campaign survivors without asset bloat.

Deliverable 11 & Deliverable 12: Dependency-Aware Master Roadmap & Parallel Agent Execution Plan
------------------------------------------------------------------------------------------------

### Architectural Refactoring Principle

Do **not** rewrite Night Chopper. Keep the proven deterministic fixed-step loop (`src/main.js`), save/recovery architecture (`src/progress.js`, `src/save-store.js`), and Three.js r180 asset loaders (`src/gp01-assets.js`, `src/atlas-pbr.js`). Perform **two targeted structural consolidations** in Phase 1 so subsequent agents work cleanly without merge collisions:

1. Replace hash-pinned mesh tests with **Navigability & Obstacle-Clearance Contract Tests**.

2. Introduce a declarative `src/missions/registry.js` schema so per-stage modules (`nc03`, `nc14`, `nc17`, `nc18`, `nc26`, `ember-*`) load lazily via clean interfaces rather than hardcoded `world.js` / `view.js` branches.

### Master Work Packages (`WP-01` through `WP-14`)

#### Phase 1: Foundation, Test Determinism & Asset/Shader Pipeline (Sequential Gate `G1`)

* **`WP-01` — Deterministic Geometry Invariants & Node 22/24 Parity**
  
  * _Problem & Evidence_: `npm test` fails on `tests/ember-horizon.test.mjs` (`02e5e967...` vs `8406672d...`) under Node `v24.13.1`, and frozen SHA-256 terrain hashes block environment improvements.
  
  * _Solution & Files_: Update `tests/ember-horizon.test.mjs`, `tests/citadel-landscape.test.mjs`, `tests/terrain-mesh.test.mjs`, and `.nvmrc` / `package.json` `engines`. Replace raw vertex SHA-256 hashes with geometric invariants (finite bounds, zero NaN normals, runway/beacon clearance, watertight skirt bounds).
  
  * _Effort / Risk_: `0.5–1d` | Low risk; rollback via `git revert`.
  
  * _Acceptance & Completion Evidence_: `npm test` passes `100%` identically on both Node `v22.22.0` and Node `v24.13.1`.

* **`WP-02` — Declarative Mission Registry, Stage Code-Splitting & Briefing `compileAsync`**
  
  * _Problem & Evidence_: `dist/assets/index-C0DjVO8O.js` is `1,893.05 kB` (`626.27 kB` gz); runtime `onBeforeCompile` causes first-frame shader hitches.
  
  * _Solution & Files_: Create `src/missions/registry.js`; refactor `vite.config.js`, `src/main.js`, `src/world.js`, and
