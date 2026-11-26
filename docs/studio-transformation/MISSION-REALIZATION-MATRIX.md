# Night Chopper: Afterlight 3D - 10-Stage Mission Realization Matrix

**Baseline:** `v7.0.0` @ `4d15f5905ea6d9090221573881b4846c6dc89bc7`  
**Owner:** Agent 07 (`mission-world`)  
**Scope:** Complete 10-stage cross-discipline realization specification reconciling Gameplay (`GAME-01..26`), Graphics (`GFX-001..042`), Audio (`SND-001..030`), and Performance (`PERF-001..026`) into unified playable stages (`75` total rescues preserved across `10` distinct biomes).

---

## 1. Campaign-Wide Realization Overview & Structural Templates

Across `v7.0.0`, all 10 campaign maps share a rigid victory skeleton (`Clear Zone Locks -> Spawn Boss -> Destroy 2 Identical Cyan Relay Pylons -> Rescue Final Locked Evacuee -> 50s Hot Exfil`), while four concurrent simulation layers (`game.js`, `mission-overhaul.js`, `mission-expansion.js`, and stage slices) overwrite a single `#toast` slot and leave headline environmental set-pieces visually or mechanically disconnected.

To eliminate structural repetition (`GAME-20`) and alert overload (`GAME-06`) while keeping `sum(evacuees) === 75`, the campaign is organized into **4 Distinct Structural Mission Templates**, governed by a single **Sortie Director (`maxConcurrentCrises = 1`)**:

| Stage | Mission (`mapKind`) | Rescues (`Sites`) | Structural Template (`GAME-20`) | Forward Extraction & FARP | Boss (`Base HP`) & Bespoke Shield Break (`GAME-15`) | Safe Altitude Corridor Invariant (`GAME-03`) | Music Suite & Ambient Bed (`SND-019..026`) |
| :--- | :--- | :---: | :--- | :--- | :--- | :--- | :--- |
| `01` | **Harbor Lights** (`harbor`) | `3` (`3`) | **T1: Direct Launch & Maritime Triage** (0 external boss pylons) | Visible **Coast Guard Cutter** (`92, 54`) + East Pier FARP (`30, -60`) | **Harbor Warden** (`320` HP): `spotlight_sweep` 3D cone; Flare `[X]` dazzle or spotlight turret break | `[4.0m .. 42.0m]` (no flak ceiling; crane mast `< 28m` local) | `harbor` (`D Dorian`, 94 BPM) + harbor water lap, buoy bell, crane hydraulics |
| `02` | **Neon Crossing** (`canal`) | `4` (`4`) | **T2: Rescue-First Disaster Race** (Stop Runaway Express before barricade) | Visible **Canal Command Launch** (`52, 0`) + East Canal FARP (`30, 35`) | **Crosswind** (`400` HP): `corridor` 3D wind lane (twin in Ph3); Viaduct Turbine / Barricade link | `[3.5m .. 23.5m]` (`< 13.5m` canal SAM stealth; `24m` flak ceiling) | `urban` (`A Aeolian`, 98 BPM) + electric skytrain Doppler, transformer hum |
| `03` | **Afterlight** (`islands`) | `5` (`5`) | **T3: Blackout & Stealth Power Grid** (Capacitors strip boss directly; 0 generic pylons) | Visible **Afterlight Lifeboat Cutter** (`32, -8`) + West Island FARP (`-54, -44`) | **Blackout** (`480` HP): `emp` 3D ring + `blackoutRing` rocket interrupt; Grid Capacitor shield strip | `[4.0m .. 23.5m]` (`< 13.5m` sea-skimming radar mask; `24m` flak ceiling) | `blackout` (`F# Phrygian/Minor`, 96 BPM) + surf crash -> blackout vacuum drop |
| `04` | **Ember Ridge** (`canyon`) | `6` (`5`) | **T3: Ravine Ceiling Stealth & Radar Strike** (`< 22m` canyon mask -> destroy Radar Dome) | East Terrace FARP (`67, -2`) (`forwardVessel: null`) | **Ridgekeeper** (`560` HP): `mortar` multi-ring 3D targets; Coolant `[V]` mortar douse + Radar suppression | `[3.5m .. 21.5m]` pre-radar (`22m` SAM lock ceiling); `[3.5m .. 42.0m]` post-radar | `canyon` (`C Dorian`, 96 BPM) + desert ravine wind whistle, conveyor rumble |
| `05` | **Frostline** (`snow`) | `7` (`6`) | **T4: Alpine Gorge Pendulum & Cryo Purge** (Mandatory swaying Gondola) | Visible **Fjord Support Cutter** (`-20, -10`) + Glacier FARP (`65, 65`) | **Whiteout** (`640` HP): `frost` 3D cryo ring; Coolant `[V]` shatter + Cryo barrel chain blast | `[4.0m .. 22.5m]` during Ph2+ icing (`> 23m` icing, `> 24m` flak; Gondola `13..36m` exempt window) | `cold` (`E Aeolian`, 94 BPM) + sub-zero wind howl, steel cableway pulley creak |
| `06` | **Dawn Citadel** (`citadel`) | `8` (`6`) | **T4: Fortress Siege & Bastion Breach** (Outer Gate breach -> courtyard duel; single armor core) | Bastion Gate FARP (`-20, -52`) (`forwardVessel: null`) | **Daybreak** (`720` HP): `armor_shift` 3D locked altitude/beam lane; Outer Capacitor + Dorsal Core | `[4.0m .. 23.5m]` (`< 21m` radial gate underflight or `> 25m` overflight once flak cleared) | `citadel` (`G Mixolydian/Minor`, 100 BPM) + cliff wind, stone bastion reflections, breach klaxon |
| `07` | **Rainfall Basin** (`rain`) | `9` (`6`) | **T2: Rising Flood Triage Race** (Dynamic 3D floodwater `1.5m -> 9.5m` -> breach Spillway) | Visible **Delta Response Barge** (`-33, -40`) + NE Floodbank FARP (`58, -34`) | **Downpour** (`800` HP): `lightning` 2-to-3 crossing 3D arc lanes; Spillway Capacitor drain + Evade | `[floodY + 2.2m .. 23.5m]` (`11.7m .. 23.5m` at `9.5m` crest = `11.8m` safe band!) | `storm` (`D Aeolian`, 98 BPM) + velvet-noise downpour, canopy patter, sluice roar |
| `08` | **Wildfire Reach** (`wildfire`) | `10` (`6`) | **T4: Fire Tender Escort & Thermal Suppression** (Unified Tender + Coolant firebreak arc) | North Timber FARP (`-8, -64`) (`forwardVessel: null`) | **Firebrand** (`880` HP): `thermal` 3D magma corridor (twin in Ph3); Foam Tender steam + Coolant `[V]` breach | `[4.0m .. 23.5m]` (thermal updrafts recharge boost; `low_haze` suppressed near active firebreaks) | `hot` (`A Phrygian Dominant`, 104 BPM) + crackling timber firefront, foam hiss, tender horn |
| `09` | **Polar Crown** (`glacier`) | `11` (`6`) | **T4: Icebreaker Endurance & Low-Shelf EMP Evasion** (Low lagoon `< 16.5m` EMP pocket) | North Shelf FARP (`-2, -70`) (`forwardVessel: null`) | **Borealis** (`960` HP): `aurora` 2-to-3 rotating 3D beams + EMP wave; Low Shelf `< 16.5m` / Shield / Flare counter | **`[5.0m .. 22.5m]` normal; `[5.0m .. 16.5m]` EMP safe low pocket** (zero `>23m` icing / `>24m` flak trap!) | `polar` (`B Locrian/Aeolian`, 106 BPM) + glacial ice groan, icebreaker hull crunch, capacitor whine |
| `10` | **Stormbreak Caldera** (`volcano`) | `12` (`7`) | **T4: 3-Phase Caldera Finale & Eruption Exfil** (Outer Net -> Conduits -> Tempest -> Crater Escape) | North Basalt FARP (`-14, -52`) (`forwardVessel: null`) | **Tempest** (`1040` HP): `caldera_multi` 3D sweep + thermal rings; Conduit Vent strip + Coolant `[V]` | `[4.5m .. 23.5m]` Phase 1; `[4.5m .. 40.0m]` after Outer Flak Net shattered | `finale` (`D Minor -> D Major Victory`, 120 BPM) + tectonic magma rumble, steam vents, brass fanfare |

---

## 2. Cross-Audit Global Defects Touching All Stages

Before examining stage-specific wiring, the following cross-stage findings apply campaign-wide and must hold across every stage `01..10`:

- **Simulation & Progression Integrity (`gameplay-dir`)**:
  - `GAME-01` (`P0`): `tests/campaign-smoke.mjs` / `tests/campaign-production-smoke.mjs` must test `missionOverhaul: true, urgentRescues: true, hotExtraction: true, fromInputController: true`.
  - `GAME-02` (`P0`): Suppress Frame-1 Sling-Load auto-pickup at spawn (`dist(p, base) === 0` on Stages 2-10); require intentional cargo pad pickup (`t >= 12s` or leaving spawn radius first) and render a visible 3D slung pod on `winchCable` (`view.js`).
  - `GAME-04` (`P0`): Pass `specializations` and `stormSurge` into `new FlightGame(...)` at construction and apply `rocketDamageMult` / `rocketSplashMult` inside `salvo-lock.js` and `game.js`; unify `cabinCapacity` authority (`Evac Bulkhead` strictly `+1` seat over `Reactive Hull`).
  - `GAME-06` (`P0`): Single Sortie Director (`maxConcurrentCrises = 1`), pausing `altWeatherShift` and random `Dropship` spawns during active boss phases.
  - `GAME-14` (`P1`): Lock Hangar `Storm Surge` button behind Stage 10 campaign victory (`isStormSurgeUnlocked`) and wire `1.25x` enemy/boss HP, `1.2x` fire rate, and `1.4x` wind into `FlightGame`.
  - `GAME-16`, `GAME-17`, `GAME-18`, `GAME-19`, `GAME-21`: Animated rooftop survivor count matching `remainingEvacuees`, ascending rescue basket, 3D aim-assist elevation halo, wired `computeArenaSoftBank` + Airplane low-pass FARP/Sling credit, asymmetric Niko/Kyrie passives + co-pilot radio partner, and visible 3D Wingmate `[G]` intercept beam/dome.
- **Rendering, Technical Art & World Architecture (`graphics-dir`, `tech-art`, `mission-world`)**:
  - `GFX-001` (`P0`): Enforce `>= 0.55m` vertical seabed/flood clearance below max ocean wave trough (`-1.24m`), subdivide open water mesh (`160x160`), and damp shoreline wave troughs at seawalls.
  - `GFX-002` (`P0`): Preserve indexed `BufferGeometry` in `world-remaster.js` (`bakeStaticGeoParts` + smooth creased rock/cliff geometry) and retire coarse 8-to-12-sided prisms/cones.
  - `GFX-003`, `GFX-006`, `GFX-036` (`P0`): Remove repeating polka-dot water rings (`district-water.js`), disable forward double tone-mapping (`world.js` / `view.js`), and decouple `EffectComposer` `DepthTexture` read/write feedback loop (`view.js` / `post-effects.js`).
  - `GFX-005`, `GFX-012`, `GFX-029` (`P0`): Retire smooth `CylinderGeometry` castle towers, flat red box fuel tanks, legacy flat `BoxGeometry` window overlays on textured facades, and flat unshaded magma cones.
  - `GFX-004`, `GFX-007..011`, `GFX-013..028`, `GFX-038..042`: Matched sky/PMREM HDR probes, GP01 multi-material split, 1:1 vessel/survivor proportions, `applyAlbedo: true` + triplanar cliff UVs, unified wind-animated foliage cards, UASTC `-orm.ktx2` re-encode, full KTX2 coverage, AgX snow contrast rebalance (`Frostline` / `Polar Crown`), swept rotor blur cross-fade, Fresnel shield rim, projected terrain danger decals, and deterministic asset validation (`dev/validate-assets.mjs`).
- **Audio & Music Architecture (`audio-dir`)**:
  - `SND-001..006` (`P0`): Dedicated `aircraftBus -> sfxBus`, wire all `37` silent gameplay/set-piece events (`SND-002`, `SND-017`, `SND-018`), ungate `endlessDraft`/`perkPicked` while paused (`SND-003`), wire `waterSplash` on `crashImpact` and `blackoutRing` (`SND-004`), fix `sam_lock_alert.ogg` Haas phase defect (`SND-005`), and pitch-lock `win`/`lose`/`cabinBoard`/`offloadChime` to active mission harmonic center (`SND-006`).
  - `SND-007..030` (`P1..P3`): Single distance attenuation/reverb path, `-1.5 dBFS` true-peak limiter, zero helicopter turbine bleed on `SF-12` Airplane (`SND-009`), Niko 20mm vs Kyrie twin-rail audio split (`SND-013`), vehicle Doppler (`SND-014`), 5 new spatial ambient beds (`SND-019`), upgraded weather beds (`SND-020`), 5 harmonic music suites + Victory fanfare (`SND-023..026`), and optional VHF captions (`SND-027`).
- **Engine Performance & UI/Input (`perf-arch`, `ui-input`)**:
  - `PERF-001..003` (`P0`): Disable production `checkShaderErrors` + `compileAsync()` prewarm (`PERF-001`), fix CSM material/texture retention across stage transitions (`PERF-002`, `PERF-009`), non-MSAA `renderTarget2` + HiDPI pixel cap (`PERF-003`).
  - `PERF-004..025`: 5-tier `AdaptiveQuality` with `Balanced` iGPU preset (`PERF-004`), `30 Hz` layered water reflection (`PERF-005`), single-consume multi-tick discrete inputs (`PERF-008`), cached `_radarBg` offscreen canvas (`PERF-010`), immediate Hangar WebGL boot (`PERF-011`), decoupled dynamic `carMeshes` (`PERF-012`), sub-2m shadow cull (`PERF-013`), and `alpha` render pose interpolation (`PERF-014`).
  - `GAME-05`, `GAME-11`, `GAME-12`, `GAME-22`, `GAME-25`, `GAME-26`, `GFX-030..035`: Add `#touch-suppress` (`>= 44x44px`) + Gamepad `climb`/`descend`/`suppress`, wire single-slot **Mission Mechanic Card** (`getEarlyMissionHudState` / `getLateMissionHudState`), priority-tiered HUD Notification Queue (`src/hud-notifications.js`), condense `#rescue-strip` (`<= 6` core readouts, zero `390x844` overflow), Co-Pilot Assist drawer, and zero Unicode long dashes (`U+2013..U+2015`).

---

## 3. Stage-by-Stage Realization Specifications (Stages 01 to 10)

### Stage 01: Harbor Lights (`harbor` | Boss: `Harbor Warden` | `3` Evacuees)

- **Mapped Audit Findings**:
  - *Gameplay*: `GAME-01`, `GAME-12` (1,349-char modal + 3 prompts in 3.5s + stale `"2-4"`/`"0/2"` copy), `GAME-13` (invisible Coast Guard Cutter at `92, 54`), `GAME-15` (`nc27` skips 3D ground telegraph; premature 2-pylon scaffolding), `GAME-16`, `GAME-26`.
  - *Graphics*: `GFX-001` (South Quay seawall wave Z-clipping), `GFX-010` (`7.9m` cutter smaller than `7.95m` heli), `GFX-013`, `GFX-018` (UFO shield drones), `GFX-023`, `GFX-036`.
  - *Audio*: `SND-002`, `SND-014` (tug/cutter/interceptor Doppler), `SND-018` (`earlyFlightPrompt`, `earlyHotLaunchReady`, `earlyBossPhaseChanged` silent; `cargo-0` crane silent), `SND-019` (no harbor ambient bed).
  - *Performance*: `PERF-001` (`19.58s` cold boss shader configure; `71.22%` CPU in `getProgramInfoLog`), `PERF-005` (`60 Hz` 512px harbor reflector), `PERF-011` (`1200ms` Hangar timer), `PERF-012` (dynamic `carMeshes` coupled to static city boxes).
- **Disconnected / Cosmetic-Only vs. Real Experience in `v7.0.0`**:
  - `earlyHotLaunchReady` fires at `1.8s`, yet first-time players hit a blocking 1,349-char modal (`autoStart = false`) and then 4 overlapping toasts (`bossIncoming` + `hover_launch` at `0.42s` + `winch_rescue` at `1.82s` + `cutter_exfil` at `3.52s`) before flying 5 metres.
  - `extractionZones.forwardVessel` (`Coast Guard Cutter` at `92, 54`) offloads survivors mathematically in `game.js:214`, but renders zero 3D ship, beacon, or minimap icon (`view.js`), while `world-remaster.js` places an ungrounded lighthouse tower at `(92, 58)` right inside the cutter's offshore channel.
  - `Harbor Warden` runs `nc27-boss-encounters.js`, leaving `boss.bossTelegraph === null` (`0` 3D ground warning cones).
- **Target Integrated Realization Spec**:
  - **Simulation**: First-boot `Fly level 1` enters `autoStart = true` hover directly over South Quay (`-68, 52`). Gate the 3 tutorial prompts on real milestones: (1) moved `> 8m` from pad -> Winch cue, (2) 1st survivor boarded -> Cutter/Base offload cue, (3) `Harbor Warden` spawn -> Spotlight & Flare `[X]` cue. Remove generic 2-pylon boss lock on Stage 1 (`BOSS_SHIELD_BREAK_PROFILES['Harbor Warden'].pylonCount = 0`).
  - **Visual & World**: Render 23.2m 1:1 metric `Coast Guard Cutter` (`world.forwardVessel` at `92, 54`) with illuminated cyan/emerald `[H]` flight deck, mast radar, and sweeping searchlight; relocate harbor lighthouse beacon onto the south breakwater pier head `(70, 83)` (`35.8m` clear of the cutter berth); damp shallow seawall wave troughs (`GFX-001`).
  - **Audio**: Add `harbor` spatial ambient bed (gentle dock water lap, sparse distant buoy bell, diesel tug/cutter rumble), hydraulic crane groan on `cargo-0` swing, supersonic jet whip on `interceptorNearMiss`, and `D Dorian` warm synth rescue motif.
  - **HUD & Boss**: Bind `syncBossEncounterTelegraph(boss, game)` so `Harbor Warden` projects a sweeping amber 3D spotlight corridor on harbor water/docks; popping Flare `[X]` during tell triggers `SPOTLIGHT DAZZLED · +60% DMG` core window.

---

### Stage 02: Neon Crossing (`canal` | Boss: `Crosswind` | `4` Evacuees)

- **Mapped Audit Findings**:
  - *Gameplay*: `GAME-02` (Frame-1 `SLING POD LOADED (GENERATOR)` hijack), `GAME-06` (6 overlapping crisis alerts in 45s), `GAME-09` (`trainSpeedMult = 1.45` ignored; Skytrain parks silently at `x = 27`), `GAME-13` (invisible `Canal Command Launch` at `52, 0`), `GAME-15`, `GAME-20`.
  - *Graphics*: `GFX-003` (repeating circular polka-dot ripples across canal floor; 512px diagonal reflector tear), `GFX-009`, `GFX-010` (miniature train width vs heli), `GFX-018`, `GFX-021` (`180deg` sky repeat).
  - *Audio*: `SND-002`, `SND-014` (elevated rail clatter + commuter air-traffic whoosh), `SND-017` (`barricadeCleared` silent), `SND-018` (`runawayTrainWarning`, `earlyShortcutUnlocked` silent), `SND-019` (no canal ambient bed).
  - *Performance*: `PERF-001` (mid-flight compile hitching drops `1% low` to `11.12 FPS`), `PERF-005`, `PERF-012` (`tris p95 = 985,247`, highest campaign geometry peak).
- **Disconnected / Cosmetic-Only vs. Real Experience in `v7.0.0`**:
  - `missions-early.js:228` sets `slice.trainSpeedMult = 1.45` and emits `runawayTrainWarning`, but `game.js:323` (`samplePlatform(r.platform, this.time)`) ignores `trainSpeedMult` completely, so the "Runaway Express" cruises calmly at `6 m/s` and stops without drama.
  - `Canal Command Launch` (`52, 0`) is invisible, and a static moored canal boat at `(48, 0)` crowds its berth.
- **Target Integrated Realization Spec**:
  - **Simulation**: Integrate `game.trainVirtualTime += dt * (game.earlyMissionSlice?.trainSpeedMult ?? 1)` in `updateMovingRescues()` so the Skytrain genuinely accelerates `1.45x` toward the East Viaduct Barricade; destroying the `barricade` destructible awards `+250` `VIADUCT CLEAR`, restores normal shuttle speed, and weakens `Crosswind` turbine ducts (`GAME-09`, `GAME-20` Rescue-First template).
  - **Visual & World**: Spawn 22.4m `Canal Command Launch` aligned East-West (`ry = Math.PI / 2`) in the central shipping canal at `(52, 0)` (shifting moored workboat from `48, 0` to `28, 0`); replace polka-dot canal shader rings with directional FBM ripples + `1024px` 30 Hz layered planar reflection (`GFX-003`, `PERF-005`).
  - **Audio**: Add `canal` nocturnal urban bed (canal water trickle, sodium-transformer 120 Hz hum), rhythmic electric rail Doppler + brake squeal klaxon on `runawayTrainWarning`, steel collapse crunch on `barricadeCleared`, and jet flyby whoosh on `traffic-0/1`.
  - **HUD & Boss**: Mission Mechanic Card displays `EXPRESS 1.45X / BARRICADE ACTIVE` -> `VIADUCT CLEAR`; `Crosswind` renders single 3D wind lane in Phases 1-2 and **twin diverging 3D wind corridors** in Phase 3 (`buildBossTelegraphDescriptors`).

---

### Stage 03: Afterlight (`islands` | Boss: `Blackout` | `5` Evacuees)

- **Mapped Audit Findings**:
  - *Gameplay*: `GAME-02` (Frame-1 Sling hijack spoils blackout mood), `GAME-06` (Golden Hour + Escort + Sling stack onto Grid Blackout), `GAME-13` (invisible `Afterlight Lifeboat Cutter` at `32, -8`), `GAME-15` / `GAME-20` (redundant generic 2-pylon immunity atop Capacitor mechanic).
  - *Graphics*: `GFX-001` (open-bay water checkerboard patches), `GFX-002` (faceted mountain triangles & flat pancake shore rocks), `GFX-015`, `GFX-021` (polyhedral grey cloud balls), `GFX-027` (hard searchlight intersections).
  - *Audio*: `SND-004` (`blackoutRing` handler in `audio.js:1630` orphaned because `main.js` never dispatches it!), `SND-019` (no offshore surf/substation bed), `SND-021` (missing post-blackout vacuum drop & substation hum spin-up on `afterlightPowerRestored`).
  - *Performance*: `PERF-001` (`310` shader programs), `PERF-004` (`38.57 FPS` on Intel iGPU 720p High -> `>= 60 FPS` via `Balanced` tier).
- **Disconnected / Cosmetic-Only vs. Real Experience in `v7.0.0`**:
  - Best vertical slice in `v7.0.0`, yet `blackout-ring.js` emits `blackoutRing` only at ring end (not charge start) without world coordinates and `main.js` drops it silently (`SND-004`).
  - `Afterlight Lifeboat Cutter` (`32, -8`) grants stealth flare restock + `+250` (`afterlightLifeboat`) over empty ocean water with no 3D lifeboat cutter!
- **Target Integrated Realization Spec**:
  - **Simulation**: Gate Sling pickup off spawn (`GAME-02`); make Island Capacitor restore/destroy the sole shield-breaker for `Blackout` (`0` copy-pasted overhaul pylons on Stage 3, `GAME-20`).
  - **Visual & World**: Render hi-vis orange/navy `Afterlight Lifeboat Cutter` (`kind: 'lifeboat'`, `23.4m` hull) at `(32, -8)` with warm cabin glow and stealth strobe ring; index smooth coastal boulders (`GFX-002`) and enforce bay bathymetry clearance (`GFX-001`).
  - **Audio**: Enrich `bossTell` (`beat: 'ring'`) on charge start and `blackoutRing` (`phase: 'released' | 'interrupted'`) on completion with spatial `{ bossId, bossName, x, y, z, radius: 36, bossPhase }` from `src/blackout-ring.js` (`SND-004`); cut 60/120 Hz substation arc hum to eerie offshore wind vacuum on `blackoutSurge`, then spin transformer chord back up on `afterlightPowerRestored` (`SND-021`).
  - **HUD & Boss**: `Blackout` combines screen-space `drawBlackoutCue` gap reticle with 3D `emp` ground ring (`r = 36m`); direct rocket during `0.75s` charge triggers `RING INTERRUPTED` + `1.8s` `+60% DMG` core window and `42ms` hitstop.

---

### Stage 04: Ember Ridge (`canyon` | Boss: `Ridgekeeper` | `6` Evacuees across `5` Shelters)

- **Mapped Audit Findings**:
  - *Gameplay*: `GAME-08` (`game.samLock` overwritten to `0` on the same tick `6` lines after `updateEarlyMissionSlice` sets it!), `GAME-11` (`getEarlyMissionHudState` ceiling bar unwired), `GAME-17` (elevation parallax aiming at ridge drones), `GAME-18` (Airplane cramped in `214m` canyon with dead `computeArenaSoftBank`), `GAME-20`.
  - *Graphics*: `GFX-002` (faceted buttes), `GFX-014` (`applyAlbedo: false` washes canyon into flat tan, `DR 2.42x`), `GFX-017` (90-degree trench walls with vertical UV stretching), `GFX-022`.
  - *Audio*: `SND-002`, `SND-018` (`canyonRadarLock` and `earlyRadarSuppressed` completely silent; `ridge-cargo` crane silent), `SND-019` (no desert canyon wind/conveyor bed).
  - *Performance*: `PERF-001` (`1% low = 14.18 FPS` from mid-flight shader stalls), `PERF-015` (canyon terrain ray clipping & obstacle checks).
- **Disconnected / Cosmetic-Only vs. Real Experience in `v7.0.0`**:
  - Stage 4's signature *"Top Gun" `< 22m` ravine flight* is **100% non-functional in live play**: `updateEarlyMissionSlice` computes `radarLockProgress -> 1.0`, sets `game.samLock`, and then `updateEnemies()` (`src/game.js:1135`) immediately overwrites `this.samLock = maxSamLock` (`0.000`), so no RWR lock tone plays, no HUD lock arrow appears, and no canyon SAM fires!
- **Target Integrated Realization Spec**:
  - **Simulation**: Preserve `this.samLock = Math.max(maxSamLock, this.earlyMissionSlice?.radarLockProgress ?? 0)` in `game.js:1135` and launch a physical ridge SAM missile when `canyonRadarLock` completes (`GAME-08`); wire `computeArenaSoftBank` (`GAME-18`) and suppress `altWeatherShift` (`low_haze > 18m`) while Canyon SAM ceiling (`22m`) is active (`computeStageAltitudeEnvelope` guarantees `[3.5m .. 21.5m]` = `18.0m` safe ravine corridor!).
  - **Visual & World**: Enable `applyAlbedo: true` (`GFX-014`) + world-space triplanar sandstone strata (`GFX-017`); render **all 2-to-4 individual mortar impact rings** (`buildBossTelegraphDescriptors` `mortar` zones) for `Ridgekeeper` instead of a single center ring; scrub `U+2013` en-dash in `ember-settlement.js`.
  - **Audio**: Add dry desert canyon wind + ore-conveyor rumble bed (`SND-019`), rising RWR chirp on `radarLockProgress` -> `canyonRadarLock`, and triumphant radar power-down sweep on `earlyRadarSuppressed` (`SND-018`).
  - **HUD & Boss**: Mission Mechanic Card shows `RAVINE MASK <22M` / `RADAR LOCK 74%` / `AIRSPACE SUPPRESSED 45S` (`GAME-11`); `Ridgekeeper` mortars doused by Coolant `[V]` open `MORTARS RELOADING · +60% DMG`.

---

### Stage 05: Frostline (`snow` | Boss: `Whiteout` | `7` Evacuees across `6` Sites)

- **Mapped Audit Findings**:
  - *Gameplay*: `GAME-05` (Touch/Gamepad missing Coolant `[V]` to clear `Whiteout` `>23m` icing!), `GAME-10` (Swinging Gondola hidden behind unchecked `#cable-route` modal checkbox; `pendulumOffset` & `windForce` have zero consumers), `GAME-11`, `GAME-13` (invisible `Fjord Support Cutter` at `-20, -10`).
  - *Graphics*: `GFX-001` (bay water checkerboard behind rail bridge), `GFX-002` (faceted mountain walls), `GFX-011` / Scorecard (`floating radar dish` over north ridge at `district-landmarks.js:216`), `GFX-022` (**worst dynamic range in campaign: `1.92x`** chalk whiteout), `GFX-028` (`*` wireframe snowflakes).
  - *Audio*: `SND-006` (`win` D-major stinger clashes chromatically with `E-minor` `cold` music!), `SND-018` (`frostlineWhiteout` & gondola pulley silent), `SND-020` (`LRA = 1.3 LU` flat wind bed).
  - *Performance*: `PERF-001` (`cpu p99 max = 644.1 ms`, `avg = 59.49 FPS` 1080p, drops below 60 FPS target!).
- **Disconnected / Cosmetic-Only vs. Real Experience in `v7.0.0`**:
  - Default campaign players **never see the Frostline Cable Gondola** because `#cable-route` defaults to `checked = false` (`main.js:417`). Even when checked, `missions-early.js:359` computes `pendulumAngle` and `pendulumOffset` every tick while `game.js` and `view.js` ignore them, and `createFrostlineCable()` has no `update()` sway or `dispose()` cleanup!
  - `snowLandmark` (`district-landmarks.js:216`) places a `4.6x4.6m` box `1.8m` in front of the mast with no structural mount over sloped terrain.
- **Target Integrated Realization Spec**:
  - **Simulation**: Enable `game.enableCableRescue()` by default on Stage 5 Campaign (`GAME-10`, keeping steady-cable option in Co-Pilot Assist) and add `slice.pendulumOffset` to `cableRescue` world pose; expose `#touch-suppress` and Gamepad Coolant `[V]` (`GAME-05`). Safe altitude corridor `[4.0m .. 22.5m]` (`18.5m` wide) stays below `23m` icing and `24m` flak, while upper Gondola station (`36m`) temporarily suppresses flak/icing within `18m` of the upper terminal (`computeStageAltitudeEnvelope`).
  - **Visual & World**: Upgrade `createFrostlineCable()` (`src/frostline-cable-visual.js`) with live pendulum roll (`pendulumAngle`), lateral sway offset, illuminated amber roof beacon, and clean geometry/material `dispose()`; ground `snowLandmark` (`src/district-landmarks.js`) onto a deep concrete ridge bunker plinth with a 4-strut collared parabolic radar dish; spawn 23.2m ice-strengthened `Fjord Support Cutter` at `(-20, -10)`; rebalance Hemisphere fill to `0.50` (`GFX-022`).
  - **Audio**: Pitch-lock `win`/`rescue`/`offload` stingers to `E Aeolian` (`SND-006`), wire `frostlineWhiteout` gale swell + steel cableway pulley creak (`SND-018`, `SND-020`).
  - **HUD & Boss**: Mission Mechanic Card displays `GONDOLA SWAY / WHITEOUT SQUALL`; `Whiteout` `frost` 3D ring (`r = 38m`) shatters on Coolant `[V]` into `FROST SHATTERED · +60% DMG`.

---

### Stage 06: Dawn Citadel (`citadel` | Boss: `Daybreak` | `8` Evacuees across `6` Sites)

- **Mapped Audit Findings**:
  - *Gameplay*: `GAME-02`, `GAME-06` (8 crisis alerts in 45s; double pylon systems from `missions-late.js` + `mission-overhaul.js`), `GAME-11` (`getLateMissionHudState` `GATE SEALED` / `ARMOR PYLONS` never rendered), `GAME-15` (`Daybreak` runs `nc27`, projecting `0` 3D ground telegraphs), `GAME-20`.
  - *Graphics*: `GFX-005` (`P0`: smooth untextured `CylinderGeometry(4.6, 4.6, 9.3)` castle corner towers at `world-themes.js:180`), `GFX-012` (`P0`: legacy cream `BoxGeometry` window squares pasted straight over Gothic arch facades!), `GFX-011`, `GFX-013`, `GFX-018`.
  - *Audio*: `SND-017` (`barricadeCleared` silent), `SND-018` (`lateMissionBreach` and `lateMissionPylonsRestored` silent), `SND-019` (no coastal cliff/stone bastion ambient bed; reuses Stage 4 `canyon` music).
  - *Performance*: `PERF-001`, `PERF-013` (**highest steady-state GPU frame time in campaign: `gpuP50 = 10.42 ms`, `gpuP95 = 19.35 ms`, `draws p95 = 778`** from 3-cascade CSM shadow overdraw on dense fortress masonry).
- **Disconnected / Cosmetic-Only vs. Real Experience in `v7.0.0`**:
  - Breaching the outer `barricade`/`capacitor` unlocks the Inner Bastion in `missions-late.js`, but `getLateMissionHudState` has `0` callers in `main.js`.
  - `Daybreak` spawns generic `mission-overhaul.js` pylons AND regenerating `missions-late.js` armor pylons while drawing zero 3D ground danger zones (`bossTelegraph = null`).
  - Four smooth primitive `CylinderGeometry` towers and floating beige window rectangles break the medieval-industrial dawn aesthetic.
- **Target Integrated Realization Spec**:
  - **Simulation**: Deduplicate `Daybreak` shield mechanics so breaching the Outer Citadel Gate weakens `Daybreak` and caps armor pylon regeneration to a single Bastion Core (`BOSS_SHIELD_BREAK_PROFILES.Daybreak`), throttled under `Sortie Director` (`GAME-06`, `GAME-15`, `GAME-20`).
  - **Visual & World**: Replace `world-themes.js:180` smooth `CylinderGeometry` corner towers with stepped chamfered ashlar stone bastion keeps (`box:stone` PBR masonry + buttresses + machicolations + crenellations, preserving exact `10x10x12.6m` obstacle footprints); suppress legacy `world.js:835-841` flat `window`/`warm` `BoxGeometry` overlays when `texturedFacades` is active (`GFX-012`); exclude sub-2m peripheral clutter from CSM shadow casting (`PERF-013`).
  - **Audio**: Author `citadel` dawn brass/synth harmonic suite (`G Mixolydian/Minor`) + coastal stone cliff wind bed (`SND-019`, `SND-023`); wire fortress horn klaxon on `lateMissionBreach` and armor-lock chime on `lateMissionPylonsRestored` (`SND-018`).
  - **HUD & Boss**: Mission Mechanic Card shows `GATE SEALED -> BASTION OPEN`; `syncBossEncounterTelegraph` projects `Daybreak`'s `armor_shift` 3D beam corridor + altitude escape cue (`climb/dive`).

---

### Stage 07: Rainfall Basin (`rain` | Boss: `Downpour` | `9` Evacuees across `6` Sites)

- **Mapped Audit Findings**:
  - *Gameplay*: `GAME-05` (no Touch/Gamepad Coolant), `GAME-07` (`P1 BLOCKING`: `floodCrestY` rises to `9.5m` locking `8-9m` roofs as `SUBMERGED LZ` while 3D water stays frozen at `-0.75m`!), `GAME-11` (`CREST 9.5M` HUD card unwired), `GAME-13` (invisible `Delta Response Barge` at `-33, -40`).
  - *Graphics*: `GFX-001` (`P0 BLOCKING`: **worst visual score `4.0/10`** - `flood` slab at `y = -0.78m` Z-clips ocean troughs at `-1.24m` into giant black/blue checkerboards; flooded streets lack retaining curbs), `GFX-003` (polka-dot rain rings), `GFX-006`, `GFX-028`.
  - *Audio*: `SND-012` (**tightest LRA in campaign `0.9 LU`** from fatiguing tonal sine-ping `rain_ambience_loop.ogg`), `SND-018` (`lateMissionFloodWarning`, `Crest`, `Receding`, `Cleared` all 100% silent!).
  - *Performance*: `PERF-001`, `PERF-003` (`1,037 MiB` VRAM at 1080p DPR 1.7), `PERF-004` (`27.84 FPS` Intel iGPU), `PERF-005`, `PERF-013` (**heaviest overall stage: `56.73 FPS` avg, `7.59 FPS` 1% low, `618` p50 draws, `817k` p50 tris, `341` programs**).
- **Disconnected / Cosmetic-Only vs. Real Experience in `v7.0.0`**:
  - Largest simulation-to-world disconnect in the game: `missions-late.js` runs a full 4-phase hydro flood cycle (`low -> rising -> crest 9.5m -> receding`), locking Central Lockhouse (`y = 8m`) and NW Floodgate (`y = 9m`), while 3D water sits `10.25m` lower at `-0.75m`, `flood` seabed clips through wave troughs, the Flood HUD meter is unwired, and all 4 flood events emit zero audio!
- **Target Integrated Realization Spec**:
  - **Simulation**: `computeStageAltitudeEnvelope` dynamically shifts `safeMinY` with `floodCrestY` (`[11.7m .. 23.5m]` at `9.5m` crest = `11.8m` safe corridor); destroying Spillway `capacitor`/`radar` permanently drains the basin (`floodgateCleared = true`, `+200`) and weakens `Downpour`.
  - **Visual & World**: Lower `buildRainScenery` seabed (`box:flood`) from `-0.82m` to `-1.90m` (`+0.60m` clearance below `-1.24m` max wave trough, eliminating checkerboard Z-fighting, `GFX-001`) and add concrete floodwall embankments at channel edges; expose `world.setFloodCrest(floodCrestY, floodBaseY)` in `src/world.js` so rendered 3D water & vessel wakes rise smoothly to `9.35m` during `rising`/`crest` and drain on `floodgateCleared` (`GAME-07`); spawn 22.8m `Delta Response Barge` oriented N-S in the northwest channel at `(-33, -40)` (`GAME-13`).
  - **Audio**: Replace tonal sine-ping rain loop with broadband velvet-noise downpour + fuselage canopy patter (`SND-012`); wire hydro-sluice siren (`lateMissionFloodWarning`), surging water roar (`Crest`), and turbine drain relief (`Cleared`) (`SND-018`).
  - **HUD & Boss**: Mission Mechanic Card displays `FLOOD RISING 5S / CREST 9.5M` -> `DRAINED`; `Downpour` projects 2 crossing 3D lightning lanes in Phases 1-2 and **3 radial 60-degree arc lanes** in Phase 3 (`buildBossTelegraphDescriptors`).

---

### Stage 08: Wildfire Reach (`wildfire` | Boss: `Firebrand` | `10` Evacuees across `6` Sites)

- **Mapped Audit Findings**:
  - *Gameplay*: `GAME-02` (Frame-1 `Retardant` Sling steals focus from East-Road Fire Tender), `GAME-05` (`P0 BLOCKING`: Touch/Gamepad omit Coolant `[V]` on the Coolant showcase stage!), `GAME-06` (Firebreak timers + Sling + Golden Hour + Escort + `low_haze` alert soup), `GAME-11` (`TENDER %` HUD card unwired), `GAME-20`.
  - *Graphics*: `GFX-002` (corrugated slope stripes), `GFX-005` (`P0`: two flat red `BoxGeometry` fuel tanks in `district-landmarks.js:240`), `GFX-006` (double tone-mapping clips ember bloom), `GFX-015` (stick trees), `GFX-029` (unshaded orange `ember` cones in `world-themes.js:231`).
  - *Audio*: `SND-011` (`-15.0 LUFS` loudest stage, `58.6%` sub-120 Hz rumble loses `-5.55 dB` on small speakers), `SND-017` (`tenderCrossing` silent; `firebreakWarn` uses generic beep), `SND-018` (`lateMissionSmokeCleared` silent), `SND-020`.
  - *Performance*: `PERF-001` (`142.44 FPS` median dragged to `8.07 FPS` 1% low by async compile stalls).
- **Disconnected / Cosmetic-Only vs. Real Experience in `v7.0.0`**:
  - Mobile and controller players cannot press Coolant `[V]` to cool `firebreakStates`, boost the Tender, or stagger `Firebrand` (`GAME-05`).
  - `wildfire-tender-crossing.js` cools the eastern thermal hazard cleanly, and `missions-late.js` tracks `tenderProgress` (`0..100%`) to unlock the Shielded Refuge, yet neither `TENDER %` HUD state (`GAME-11`) nor `tenderCrossing` / `lateMissionSmokeCleared` audio (`SND-017`, `SND-018`) is wired!
- **Target Integrated Realization Spec**:
  - **Simulation**: Wire Touch `#touch-suppress` and Gamepad Coolant `[V]` (`GAME-05`); unify East-Road Tender escort + Firebreak cooling under `Sortie Director` (`maxConcurrentCrises = 1`, suppressing `low_haze` altitude clamp while fighting ground firebreaks, `GAME-03`, `GAME-06`).
  - **Visual & World**: Replace the two flat red `5.2x11.5x5.2m` box tanks in `wildfireLandmark` (`src/district-landmarks.js`) with 16-sided cylindrical steel retardant silos, ring manifolds, and catwalks (`GFX-005`); replace unshaded `MeshBasicMaterial` ember cones in `world-themes.js` with PBR emissive cinder mounds (`GFX-029`); export `getTenderCrossingHudState` from `src/wildfire-tender-crossing.js`.
  - **Audio**: High-pass excess sub-90 Hz rumble (`SND-011`), add timber-crackling firefront pan-tracked to active firebreaks, pressurized foam hiss on `[V]` Coolant + `tenderCrossing` (`spray`/`open`), and diesel air-horn fanfare on `lateMissionSmokeCleared` (`SND-017`, `SND-018`).
  - **HUD & Boss**: Mission Mechanic Card shows `TENDER 64% / PUMP PRIMED` -> `REFUGE OPEN`; `Firebrand` projects single (`Ph1-2`) and twin (`Ph3`) 3D magma corridors (`buildBossTelegraphDescriptors`) interruptible by Coolant `[V]` (`COOLANT BREACH · +60% DMG`).

---

### Stage 09: Polar Crown (`glacier` | Boss: `Borealis` | `11` Evacuees across `6` Sites)

- **Mapped Audit Findings**:
  - *Gameplay*: **`GAME-03` (`P0 BLOCKING`: worst rule-conflict in campaign - `4.8/10` score)**: `Borealis` EMP wave instructs `CLIMB >27 M` (`empSafeCeilingY = 27`) straight into `>23m` wing icing (`+51%` ice in 6s) AND `>24m` flak ceiling (`4` bursts in 6s, killing Pilot twice!), `GAME-02`, `GAME-05` (no Touch/Gamepad Coolant for icing), `GAME-06`, `GAME-11` (`ICEBREAKER %` & `EMP 3.0s` HUD card unwired).
  - *Graphics*: `GFX-002` (`P0`: 8-to-12-sided prismatic icebergs; grey untextured ice cones piercing through rooftop edges at `world-themes.js:268`!), `GFX-007`, `GFX-017` (mirrored mountain UV seam), `GFX-022` (**brightest & most clipped stage: `meanLum 0.644`, `2.87%` clipped whites**).
  - *Audio*: `SND-018` (`lateMissionEmpTelegraph`, `Countered`, `Pulse`, `Disrupted`, and `lateMissionConvoyLost` all 100% silent!), `SND-020` / `SND-023` (reuses Stage 5 `snow` wind + `cold` music despite EMP/aurora identity).
  - *Performance*: `PERF-001` (`57.54 FPS` avg / `6.40 FPS` 1% low in 720p run due to compile stall), `PERF-012`.
- **Disconnected / Cosmetic-Only vs. Real Experience in `v7.0.0`**:
  - Obeying the on-screen Stage 9 boss prompt (`CLIMB >27 M`) is fatal due to three uncoordinated altitude checks (`missions-late.js:735` `>=27m` vs `mission-expansion.js:614` `>23m` icing vs `game.js:990` `>24m` flak), compounded by `boss-signatures.js:187` also suggesting `climb/dive clear`.
  - In `world-themes.js:267`, glacier ice cones spawn with `available(x, z, 5, 5, 0)` (`margin = 0`), allowing `5.2m`-wide cones to intersect building walls and poke grey spikes through rescue/block rooftops!
- **Target Integrated Realization Spec**:
  - **Simulation**: Invert Stage 9 EMP altitude counter to **low glacial lagoon / ice-shelf cover (`<= 16.5m`, e.g. `DIVE <16 M, SHIELD [Q], OR FLARE [X]`)** OR suppress icing/flak during `empCycle !== 'idle'`, enforced by `computeStageAltitudeEnvelope(8, state)` in `src/boss-signatures.js` (`safeMinY = 5.0m`, `safeMaxY = 16.5m` during EMP wave -> **`11.5m` completely hazard-free safe band**, zero icing, zero flak!). Update `Borealis` `boss-signatures.js` instruction to `'Weave between aurora beams or dive below 16 m shelf cover'`.
  - **Visual & World**: Increase glacier ice formation clearance in `buildGlacierScenery` (`available(x, z, 6.5, 6.5, 2.5)`) and replace raw 12-sided cones with smooth 24-segment stepped tabular glacier seracs so zero spikes ever pierce rooftops (`GFX-002`); rebalance snow/glacier exposure & hemisphere fill so `meanLum <= 0.46` and clipped whites `< 0.8%` (`GFX-022`).
  - **Audio**: Author distinct `polar` aurora/EMP soundscape (glacial shelf creak, Arctic train/icebreaker crunch, rising harmonic capacitor whine on `lateMissionEmpTelegraph`, crisp magnetic discharge snap on `Pulse`, breaker chime on `Countered`, `SND-018`, `SND-020`).
  - **HUD & Boss**: Mission Mechanic Card displays `ICEBREAKER 94%` -> `EMP 2.8S: DIVE <16M / [Q] / [X]`; `Borealis` projects 2 (`Ph1-2`) to 3 (`Ph3`) rotating 3D aurora beams across the lagoon (`buildBossTelegraphDescriptors`).

---

### Stage 10: Stormbreak Caldera (`volcano` | Boss: `Tempest` | `12` Evacuees across `7` Shelters)

- **Mapped Audit Findings**:
  - *Gameplay*: `GAME-02`, `GAME-04` (`Evac Bulkhead` & `Thermobaric` keystones broken on the 12-evacuee finale!), `GAME-05`, `GAME-06` (maximum alert fatigue: 3 map hazards + Dropship + Alt-Weather + Sling + Radio), `GAME-11` (`CALDERA PHASE` 1/2/3 HUD card unwired), `GAME-14` (`Storm Surge` already unlocked at Stage 1 with dead multipliers), `GAME-15` (`Tempest` runs `nc27`, projecting **`0` 3D ground telegraphs** in the campaign finale!), `GAME-24`.
  - *Graphics*: `GFX-029` (`P0 BLOCKING`: flat cardboard magma spikes / unlit lava floor), `GFX-006` (`P0`: forward double tone-mapping clips `#ff5a22` caldera lava bloom), `GFX-005` (`P0`: polygonal cooling tower stacks & industrial cylinders), `GFX-012` (`P0`: flat beige window plates on volcano buildings), `GFX-002`, `GFX-025`.
  - *Audio*: `SND-011` (`-5.59 dB` worst small-speaker drop), `SND-018` (`lateMissionCalderaPhase` and `lateMissionHotExfilUnlocked` silent; `caldera-fire/vent` activations silent), `SND-023` / `SND-026` (shares Stage 8 `hot` 94 BPM loop; `showVictory()` dialog is completely silent!).
  - *Performance*: `PERF-010` (`drawRadar()` consumes `4.74%` self CPU time redrawing caldera segments every frame), `PERF-001` (`329` shader programs).
- **Disconnected / Cosmetic-Only vs. Real Experience in `v7.0.0`**:
  - `Tempest` (`1,040` HP final boss) uses `nc27-boss-encounters.js`, leaving `boss.bossTelegraph === null` throughout the entire climax battle (`0` 3D ground danger shapes!).
  - `missions-late.js` tracks a 3-phase finale (`outer_flak_net -> conduit_vent_run -> tempest_dreadnought -> hotExtractionUnlocked`), yet `main.js` renders none of it on HUD (`GAME-11`) and plays zero phase/exfil audio (`SND-018`), ending on a silent `showVictory()` modal (`SND-023`).
- **Target Integrated Realization Spec**:
  - **Simulation**: Fix Rank-3 Specialist Keystones (`GAME-04`), gate `Storm Surge` (`1.25x` boss/enemy HP, `1.4x` caldera winds) as the true Stage 10 victory unlock (`GAME-14`), pause ambient crisis spawns once `Tempest` engages at `11/12` rescued (`GAME-06`), and link Phase 2 Conduit Vent destruction directly to stripping `Tempest` hardpoints (`35%`).
  - **Visual & World**: Upgrade caldera magma crust shader (`world-themes.js` / `world.js` linear HDR emission, `GFX-006`, `GFX-029`), replace square cooling stacks in `volcanoLandmark` (`src/district-landmarks.js`) with sculpted 16-segment hyperboloid geothermal cooling towers (`GFX-005`), purge legacy flat window boxes (`GFX-012`), and cache `_radarBg` (`PERF-010`).
  - **Audio**: Author 120 BPM 3-phase `finale` orchestral-synth escalation + tectonic magma rumble & sulfurous steam-vent hiss (`SND-018`, `SND-020`), plus a dedicated triumphant **Afterlight Campaign Victory** fanfare in `showVictory()` (`SND-023`, `SND-026`).
  - **HUD & Boss**: Mission Mechanic Card tracks `PHASE 1: OUTER NET` -> `PHASE 2: CONDUITS` -> `PHASE 3: TEMPEST` -> `HOT EXFIL`; `syncBossEncounterTelegraph` + `buildBossTelegraphDescriptors` project `Tempest`'s sweeping 3D caldera beam lane + paired volcanic hazard rings + `CALDERA CORE VENTING · +60% DMG` punish window (`GAME-15`).

---

## 4. Wave 2 Cross-Discipline Wiring Manifest (Exact Hooks for Shared Modules)

Per Wave 1 file-boundary governance, `mission-world` implemented all world-side factories, geometry fixes, boss-telegraph state/geometry descriptors, blackout-ring spatial payloads, Frostline pendulum visuals, Wildfire tender HUD state, and 10-stage altitude envelope validators inside `mission-world`-owned modules without touching `src/game.js`, `src/view.js`, `src/main.js`, or `src/audio.js`.

Wave 2 integration (`integration-arch`, `gameplay-dir`, `graphics-dir`, `audio-dir`, `ui-input`) wires these ready-made contracts via the exact call sites below:

### 4.1 `src/game.js` Wiring Hooks (`gameplay-dir` / `integration-arch`)
1. **Unify All-10 Boss 3D Telegraphs (`GAME-15`)**:
   - Import `syncBossEncounterTelegraph, computeStageAltitudeEnvelope` from `./boss-signatures.js`.
   - At `src/game.js:1040`, immediately after `updateBossEncounter(this, e, dt);`, call:
     ```js
     syncBossEncounterTelegraph(e, this);
     ```
     This populates `e.bossTelegraph` on Stages 1 (`Harbor Warden`), 6 (`Daybreak`), and 10 (`Tempest`) during both `tell` and `recovery`/`vulnerable` (`coreOpen`) windows without altering `nc27` hit/height physics.
2. **Stage 9 Polar Crown & Campaign Altitude Envelope Guard (`GAME-03`)**:
   - Query `const env = computeStageAltitudeEnvelope(this.stage, { phase: this.lateMissionSlice?.empCycle && this.lateMissionSlice.empCycle !== 'idle' ? 'emp_wave' : (this.lateMissionSlice?.floodPhase === 'crest' ? 'flood_crest' : 'patrol'), radarSuppressed: (this.samSuppressedTimer ?? 0) > 0, floodgateCleared: Boolean(this.lateMissionSlice?.floodgateCleared) });`
   - In `missions-late.js:735,749`, use `env.safeMaxY` (`16.5m` low lagoon cover during `emp_wave`: `p.y <= env.safeMaxY`) instead of `>= 27m` climb (`validateAllStageAltitudeEnvelopes()` guarantees `bandHeight >= 5.0m` across all 10 stages and phases).
3. **Stage 4 SAM Lock (`GAME-08`), Stage 2 Train Speed (`GAME-09`), Stage 5 Default Gondola (`GAME-10`)**:
   - `src/game.js:1135`: `this.samLock = Math.max(maxSamLock, this.earlyMissionSlice?.radarLockProgress ?? 0);`
   - `src/game.js:323`: Advance Stage 2 train sample clock by `dt * (this.earlyMissionSlice?.trainSpeedMult ?? 1)`.
   - `src/game.js` / `src/main.js`: Enable `enableCableRescue()` by default on Stage 5 (`stage === 4`) unless disabled by Assist settings, and add `this.earlyMissionSlice?.pendulumOffset` to `cableRescue` `x/z`.

### 4.2 `src/view.js` Wiring Hooks (`graphics-dir` / `integration-arch`)
1. **Stage 7 Dynamic 3D Flood Surge (`GAME-07`)**:
   - In `FlightView.update()` (`src/view.js:2332`), pass Stage 7 flood height into `world`:
     ```js
     if (this.game?.lateMissionSlice?.stage === 6) {
       this.world?.setFloodCrest?.(this.game.lateMissionSlice.floodCrestY, this.game.lateMissionSlice.floodBaseY);
     }
     ```
2. **Forward Extraction Vessel Radar & World Label (`GAME-13`)**:
   - `createWorld()` now automatically constructs and animates `world.forwardVessel` (`22.8m-24.6m` 3D cutter/lifeboat/barge with glowing `[H]` pad and searchlight) on Stages 1, 2, 3, 5, and 7!
   - In `src/view.js:drawRadar()` (around line `2982` alongside `farpPad`), draw a cyan square blip at `this.game.extractionZones?.forwardVessel` (or `this.world?.forwardVessel`) and add a floating `[H] CUTTER` / `BARGE` badge in `updateLabels()`.
3. **Multi-Lane / Multi-Mortar Boss 3D Ground Telegraphs (`GAME-15`)**:
   - Import `buildBossTelegraphDescriptors` from `./boss-signatures.js` in `src/view.js:2736` to render Phase 3 twin corridors (`Crosswind`, `Firebrand`), 2-to-4 individual mortar circles (`Ridgekeeper`), 3-beam/lane patterns (`Downpour`, `Borealis`), and directional sweep bands (`Harbor Warden`, `Daybreak`, `Tempest`).
4. **Stage 5 Frostline Cable Pendulum Sway (`GAME-10`)**:
   - At `src/view.js:2548`, replace `this.cableway.userData.cabin.position.set(...)` with:
     ```js
     this.cableway.userData.update(cabin, this.game?.earlyMissionSlice, time, this.settings.reduceMotion);
     ```
5. **Forward Pass HDR Linear Output (`GFX-006`)**:
   - Call `this.world?.setComposerHdrMode?.(Boolean(this.composer))` when post-processing initializes or toggles so `waterMaterial` skips double forward tone-mapping when `OutputPass` owns AgX tone-mapping.
6. **Rescue Fantasy 3D Staging & All-10 Live Set-Piece Visuals (`GAME-02`, `GAME-13`, `GAME-16/17`, `GFX-010`, `GFX-026`)**:
   - Import `createRescueVisuals` from `./rescue-visuals.js` and `createStageSetPieceVisuals` from `./world-setpieces.js` inside `src/view.js`:
     ```js
     this.rescueVisuals = createRescueVisuals(this.game.missionDef || this.game.mission);
     this.scene.add(this.rescueVisuals.group);
     this.setPieceVisuals = createStageSetPieceVisuals(this.world, this.game.missionDef || this.game.mission);
     this.scene.add(this.setPieceVisuals.group);
     ```
     Update both each frame with `update(this.game, dt, time, { reduceMotion: this.settings.reduceMotion })` and call `.dispose()` inside `FlightView.dispose()`.
   - `this.world.farpPad` is automatically built across all 10 stages; sync `this.world?.farpPad?.setCaptured(Boolean(this.game?.farpPad?.captured || this.game?.farpState?.captured))`.

### 4.3 `src/main.js` & `src/audio.js` Wiring Hooks (`ui-input` / `audio-dir` / `integration-arch`)
1. **Single-Slot Mission Mechanic Card (`GAME-11`)**:
   - Import `getMissionSliceHudState` from `./missions/stage-hud-state.js` into `src/main.js:updateHUD()` to populate `#mission-mechanic-card` uniformly across all 10 stages (`0..9`), automatically reconciling `earlyMissionSlice`/`earlySlice`, `afterlightSlice`/`afterlight`, `lateMissionSlice`/`lateSlice`, and Stage 8 `getTenderCrossingHudState`.
2. **Blackout Ring & Set-Piece Audio Dispatch (`SND-002`, `SND-004`, `SND-017`, `SND-018`)**:
   - `src/blackout-ring.js` now emits spatial `{ bossId, bossName, phase: 'released' | 'interrupted', x, y, z, radius: 36, openWindow, bossPhase }` on `blackoutRing` and `{ bossName, bossId, beat: 'ring', x, y, z, radius: 36, chargeSeconds, bossPhase }` on `bossTell`. In `src/main.js:handleEvents()`, route `case 'blackoutRing': audio.play('blackoutRing', e); break;` and route the `5` `early*` events, `3` Stage 2/4/5 hazard events, `14` `lateMission*` events, and `tenderCrossing` to their dedicated `audio.js` handlers.

---

## 5. Wave 1 + Wave 2 + Wave 3 Shipped Module Exports (`codex/nc-studio-missions`)

| Owned Module | New / Upgraded Exports & Contracts | Audit Findings Addressed |
| :--- | :--- | :--- |
| `src/world.js` | `createFarpExtractionPad(spec, opts)`, `world.farpPad` (all 10 stages), `createForwardExtractionVessel(spec, opts)` (merged by material + `forward-vessel-approach-beacons`), `world.forwardVessel` (Stages 1, 2, 3, 5, 7), `world.biomeIdentity`, per-biome `uBeerAbsorption` water absorption, biome-distinct architectural roof crowns (`GFX-009`), analytical radial wet-roof/road rain ripple normals (`GFX-028`), `world.setFloodCrest(crestY, baseY)`, `world.setComposerHdrMode(enabled)`, `160x160` open-water mesh + `uShoreTex` vertex trough damping, WebGL procedural window sticker suppression, `24`-seg cylinder/cone primitives, dedicated `car:*` dynamic instanced batches | `GAME-07`, `GAME-13`, `GFX-001`, `GFX-002`, `GFX-006`, `GFX-009`, `GFX-010`, `GFX-012`, `GFX-028`, `PERF-012` |
| `src/rescue-visuals.js` | `createRescueVisuals(mission, opts)`: 1:1 metric (`1.80m`) animated multi-survivor staging clusters (`1..3+` figures scaled to `remainingEvacuees`), 4-segment airspeed/wind-damped hoist cable & ascending SAR rescue basket, visible 3D `slingMission` pod (staged -> carried -> delivered) + target drop-ring, fixed-wing Fulton Skyhook rig, dynamic FARP/vessel beacons, idempotent `dispose()` | `GAME-02`, `GAME-13`, `GAME-16`, `GAME-17`, `GFX-010`, `GFX-026` |
| `src/world-setpieces.js` | `createStageSetPieceVisuals(world, mission)`: bespoke 3D live set-piece rigs across Stages `1..10` (Stage 2 Runaway Express beams & East Viaduct barricade; Stage 4 `y=22m` radar ceiling laser grid & convoy; Stage 5 swinging Frostline gondola & whiteout tower beacons; Stage 7 advancing flood crest & submerged shelter warning beacons; Stage 8 canyon fireline, `[V]` coolant drop plume & steam corridor; Stage 9 `[5.0m, 16.5m]` safe low lagoon pocket, violet EMP boundary ring & icebreaker cut; Stage 10 3-phase volcanic escalation & hot-exfil pad beacons) | `GAME-03`, `GAME-07`, `GAME-08`, `GAME-09`, `GAME-10`, `GAME-11`, `GFX-024`, `GFX-029` |
| `src/missions/stage-hud-state.js` | `getMissionSliceHudState(game)`: unified 10-stage Mission Mechanic HUD state selector reconciling `earlyMissionSlice`/`earlySlice`, `afterlightSlice`/`afterlight`, `lateMissionSlice`/`lateSlice`, Stage 8 `getTenderCrossingHudState`, and Stage 9 `<=16.5m` safe pocket copy | `GAME-03`, `GAME-11` |
| `src/world-themes.js` | `WORLD_BIOME_IDENTITY` & `getBiomeVisualIdentity(kind)` (`10/10` unique roof crown archetypes, Beer-Lambert water absorption vectors, surface roughness), anti-whiteout snow/glacier albedo calibration (`<= 0.62` linear luminance, `GFX-022`), Stage 7 `-1.92m` flood seabed, Stage 6 chamfered ashlar bastion keeps, Stage 8/10 emissive PBR `ember`/`lava`, Stage 9 rooftop-safe tabular glacier seracs | `GFX-001`, `GFX-002`, `GFX-005`, `GFX-009`, `GFX-022`, `GFX-029` |
| `src/world-remaster.js` | Index-preserving `bakeStaticGeoParts`, `SphereGeometry(1, 16, 12)` welded smooth-normal `createSculptedRockGeometry` (`4.78x` index/vertex sharing), `castShadow = false` on `remaster-lamp-posts` & `remaster-yard-props`, Stage 1 lighthouse moved to south breakwater pier `(70, 83)` clear of Coast Guard Cutter `(92, 54)` | `GFX-002`, `GAME-13`, `PERF-013` |
| `src/district-landmarks.js` | Stage 5 `snowLandmark` deep concrete mountain plinth (`y = -5.4m`) + collared 16-seg parabolic radar dish; Stage 8 `wildfireLandmark` 16-seg cylindrical retardant silos; Stage 9 `glacierLandmark` 16-seg faceted geodesic cryo vault dome; Stage 10 `volcanoLandmark` 16-seg hyperboloid geothermal cooling towers | `GFX-005`, `GFX-009`, `GFX-011` |
| `src/boss-signatures.js` | `syncBossEncounterTelegraph(boss, game)` (Stages 1, 6, 10 `nc27` bridge), `buildBossTelegraphDescriptors(boss)` (all-10 multi-phase 3D bands & rings), `BOSS_SHIELD_BREAK_PROFILES` (`10` distinct shield-break archetypes), `computeStageAltitudeEnvelope(stage, state)`, `validateAllStageAltitudeEnvelopes()` (`>= 5.0m` safe band across all stages/phases; Stage 9 `<= 16.5m` low lagoon safe pocket) | `GAME-03`, `GAME-15`, `GAME-20` |
| `src/blackout-ring.js` | Spatial `{ x, y, z, radius: 36, bossPhase }` coordinates on `bossTell` (`beat: 'ring'`) and `blackoutRing` (`released` / `interrupted`) | `SND-004`, `GAME-15` |
| `src/frostline-cable-visual.js` | Baked rescue roof strobe (preserving 2-mesh budget), `userData.update(pose, sway, time, reduceMotion)` pendulum sway/roll, idempotent `userData.dispose()` | `GAME-10` |
| `src/wildfire-tender-crossing.js` | `getTenderCrossingHudState(hazard, tender, time)` structured live HUD/audio state (`standby -> armed -> spray -> open -> spent`) | `GAME-11`, `SND-017` |
| `src/ember-settlement.js` | Scrubbed raw `U+2013` en-dash (`GAME-26`) | `GAME-26` |

