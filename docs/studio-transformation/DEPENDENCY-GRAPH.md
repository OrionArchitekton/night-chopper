# Night Chopper: Afterlight 3D - Consolidated Dependency Graph

**Baseline Commit**: `4d15f5905ea6d9090221573881b4846c6dc89bc7` (`v7.0.0`)
**Total Audited Findings**: `124` (`26 GAME + 42 GFX + 30 SND + 26 PERF`)
**Consolidated Work Packages**: `24` (`WP-01` through `WP-24`) across **Waves 1-6** (seeded by Wave 0 governance)

---

## 1. Studio Wave & Work-Package DAG (Waves 0-6)

```mermaid
flowchart TD
  W0["Wave 0: Charter, Ledger, Contracts, Acceptance & Stage Matrices"]

  W0 --> WP01["WP-01 (W1): Smoke Gate & Sim P0 Integrity"]
  W0 --> WP02["WP-02 (W1): Input Parity, HUD Queue & Dash Scrub"]
  W0 --> WP03["WP-03 (W1): FBO Depth Copy, Linear HDR & Water Z"]
  W0 --> WP04["WP-04 (W1): Indexed Geometry & Primitive Purge"]
  W0 --> WP05["WP-05 (W1): Audio Buses, Limiter & Mono Safety"]
  W0 --> WP06["WP-06 (W1): Shader Stall, Leak Fixes & Perf Gate"]
  W0 --> WP07["WP-07 (W1): Asset Pipeline & UASTC ORM Rebake"]

  WP01 --> WP08["WP-08 (W2): 10-Stage Set-Pieces & Mission HUD Card"]
  WP02 --> WP08
  WP03 --> WP08

  WP01 --> WP09["WP-09 (W2): Stage 1 Hot Launch, Vessels & Storm Surge"]
  WP02 --> WP09

  WP05 --> WP10["WP-10 (W2): 100% Gameplay & Set-Piece Audio Wiring"]
  WP08 --> WP10

  WP05 --> WP11["WP-11 (W2): Acoustic Bank v2, Craft & Doppler Audio"]

  WP06 --> WP12["WP-12 (W2): 5-Tier Quality, Fast Boot & Full KTX2/Meshopt"]
  WP07 --> WP12
  WP04 --> WP12

  WP08 --> WP13["WP-13 (W3): Sortie Director, 10-Boss Telegraphs & Rescue Drama"]
  WP09 --> WP13
  WP02 --> WP13

  WP04 --> WP14["WP-14 (W3): 1:1 Metric Scale, Hero PBR & Biome Surfaces"]
  WP12 --> WP14

  WP03 --> WP15["WP-15 (W3): 360 Skies, Matched PMREM IBL & Snow Contrast"]
  WP12 --> WP15

  WP10 --> WP16["WP-16 (W3): Biome Ambience, Weather LRA, Blackout & UI Audio"]
  WP11 --> WP16
  WP13 --> WP16

  WP13 --> WP17["WP-17 (W4): Fixed-Wing Parity, Co-Pilot Soul & 4 Templates"]
  WP14 --> WP17

  WP16 --> WP18["WP-18 (W4): Hybrid Sampled Adaptive Score & 10 Boss Themes"]
  WP13 --> WP18

  WP03 --> WP19["WP-19 (W4): Terrain Decals, Soft VFX, Sprites & Camera Snap"]
  WP14 --> WP19
  WP15 --> WP19

  WP02 --> WP20["WP-20 (W4): Streamlined Desktop & Mobile HUD Architecture"]
  WP08 --> WP20
  WP13 --> WP20

  WP06 --> WP21["WP-21 (W4): Pose Alpha, Spatial Hash, Shadow/Light & LRU/Workers"]
  WP12 --> WP21

  WP02 --> WP22["WP-22 (W5): Family Assist, Keybinds, MIT Radio Voice & Presets"]
  WP18 --> WP22
  WP20 --> WP22

  WP07 --> WP23["WP-23 (W5): Visual/Audio/Perf CI Gates, View/Shader Split & WebGPU R&D"]
  WP19 --> WP23
  WP21 --> WP23

  WP17 --> WP24["WP-24 (W6): Full-Campaign Soak, Cross-Device QA & Human Sign-Off"]
  WP22 --> WP24
  WP23 --> WP24
```

---

## 2. Consolidated Work Package Definitions (`WP-01` .. `WP-24`)

| WP ID | Wave | Title | Primary Owner | Supporting Specialists | Prerequisites | Primary Finding IDs (`Count`) |
| --- | :---: | --- | --- | --- | --- | --- |
| **WP-01** | W1 | Production Campaign Smoke Gate & Simulation P0 Integrity | `gameplay-dir` | `qa-lead`, `mission-world` | Wave 0 | `GAME-01`, `GAME-02`, `GAME-03`, `GAME-04` (`4`) |
| **WP-02** | W1 | Input Parity, Priority Notification Queue & Typography Hygiene | `ui-input` | `gameplay-dir`, `perf-arch` | Wave 0 | `GAME-05`, `GAME-26`, `GFX-033`, `GFX-035`, `PERF-008` (`5`) |
| **WP-03** | W1 | Render Pipeline Correctness, FBO Depth Copy & Water Clearance | `graphics-dir` | `perf-arch`, `mission-world` | Wave 0 | `GFX-001`, `GFX-003`, `GFX-006`, `GFX-029`, `GFX-036` (`5`) |
| **WP-04** | W1 | Geometric Indexing & Legacy Primitive Purge | `graphics-dir` | `mission-world`, `tech-art` | Wave 0 | `GFX-002`, `GFX-005`, `GFX-012`, `GFX-018` (`4`) |
| **WP-05** | W1 | Audio Bus Isolation, Limiter Safety, Mono Alerts & Core Routing | `audio-dir` | `ui-input` | Wave 0 | `SND-001`, `SND-003`, `SND-004`, `SND-005`, `SND-006`, `SND-007`, `SND-008` (`7`) |
| **WP-06** | W1 | Shader Stall Elimination, Cross-Stage Leak Fixes & Budget Gate | `perf-arch` | `graphics-dir`, `qa-lead` | Wave 0 | `PERF-001`, `PERF-002`, `PERF-003`, `PERF-005`, `PERF-010` (`5`) |
| **WP-07** | W1 | Deterministic Asset Pipeline, UASTC ORM Rebake & Binary Gates | `tech-art` | `perf-arch`, `qa-lead` | Wave 0 | `GFX-019`, `GFX-039`, `GFX-040` (`3`) |
| **WP-08** | W2 | 10-Stage Set-Piece Realization, Rising Floodwater & Mission HUD Card | `mission-world` | `gameplay-dir`, `graphics-dir`, `ui-input` | `WP-01`, `WP-02`, `WP-03` | `GAME-07`, `GAME-08`, `GAME-09`, `GAME-10`, `GAME-11` (`5`) |
| **WP-09** | W2 | Frictionless Stage 1 Hot Launch, Forward Vessels & Storm Surge | `gameplay-dir` | `ui-input`, `graphics-dir`, `mission-world` | `WP-01`, `WP-02` | `GAME-12`, `GAME-13`, `GAME-14` (`3`) *(+ `GAME-02` 3D pod mesh)* |
| **WP-10** | W2 | 100% Gameplay & Set-Piece Audio Event Wiring | `audio-dir` | `integration-arch`, `mission-world` | `WP-05`, `WP-08` | `SND-002`, `SND-017`, `SND-018` (`3`) |
| **WP-11** | W2 | Acoustic Bank v2, Fixed-Wing/Rotor Identity, Weapons & Doppler | `audio-dir` | `gameplay-dir` | `WP-05` | `SND-009`, `SND-010`, `SND-011`, `SND-012`, `SND-013`, `SND-014`, `SND-015`, `SND-016` (`8`) |
| **WP-12** | W2 | 5-Tier Adaptive Quality, Fast Boot, Retry Hygiene & Full KTX2/Meshopt | `perf-arch` | `tech-art`, `graphics-dir`, `ui-input` | `WP-04`, `WP-06`, `WP-07` | `GFX-020`, `PERF-004`, `PERF-006`, `PERF-007`, `PERF-009`, `PERF-011`, `PERF-012`, `PERF-021` (`8`) |
| **WP-13** | W3 | Single Sortie Director, Unified 10-Boss Telegraphs & Rescue Drama | `gameplay-dir` | `mission-world`, `graphics-dir`, `ui-input` | `WP-02`, `WP-08`, `WP-09` | `GAME-06`, `GAME-15`, `GAME-16`, `GAME-17` (`4`) |
| **WP-14** | W3 | 1:1 Metric World Scale, Hero Airframe PBR & Biome Surface/Foliage | `tech-art` | `graphics-dir`, `mission-world` | `WP-04`, `WP-12` | `GFX-008`, `GFX-009`, `GFX-010`, `GFX-011`, `GFX-013`, `GFX-014`, `GFX-015`, `GFX-016`, `GFX-017`, `GFX-023`, `GFX-024`, `GFX-038` (`12`) |
| **WP-15** | W3 | 360-Degree Skies, Matched PMREM IBL & Snow/Glacier Contrast | `graphics-dir` | `tech-art` | `WP-03`, `WP-12` | `GFX-004`, `GFX-007`, `GFX-021`, `GFX-022` (`4`) |
| **WP-16** | W3 | 10-Stage Biome Soundscapes, Dynamic Weather, Blackout & UI Audio | `audio-dir` | `ui-input`, `gameplay-dir` | `WP-10`, `WP-11`, `WP-13` | `GAME-23`, `SND-019`, `SND-020`, `SND-021`, `SND-022` (`5`) |
| **WP-17** | W4 | Fixed-Wing Mastery, Co-Pilot Synergy, 4 Templates & 3D Upgrade Kits | `gameplay-dir` | `mission-world`, `graphics-dir`, `ui-input` | `WP-13`, `WP-14` | `GAME-18`, `GAME-19`, `GAME-20`, `GAME-21`, `GAME-24` (`5`) |
| **WP-18** | W4 | Hybrid Sampled Adaptive Score, Silence Pockets & 10 Boss Themes | `audio-dir` | `mission-world` | `WP-13`, `WP-16` | `SND-023`, `SND-024`, `SND-025`, `SND-026` (`4`) |
| **WP-19** | W4 | Terrain Decals, Depth-Softened VFX, Weather Sprites & Camera Snap | `graphics-dir` | `tech-art` | `WP-03`, `WP-14`, `WP-15` | `GFX-025`, `GFX-026`, `GFX-027`, `GFX-028`, `GFX-037`, `GFX-042` (`6`) |
| **WP-20** | W4 | Streamlined Desktop & Mobile HUD Architecture | `ui-input` | `graphics-dir`, `gameplay-dir` | `WP-02`, `WP-08`, `WP-13` | `GAME-22`, `GFX-030`, `GFX-031`, `GFX-032`, `GFX-034` (`5`) |
| **WP-21** | W4 | Pose Interpolation, Spatial Hash, Shadow/Light Scaling & LRU/Workers | `perf-arch` | `graphics-dir`, `tech-art`, `gameplay-dir` | `WP-06`, `WP-12` | `PERF-013`, `PERF-014`, `PERF-015`, `PERF-017`, `PERF-019`, `PERF-020`, `PERF-022` (`7`) |
| **WP-22** | W5 | Family Co-Pilot Assist, Keybinds, MIT Radio Voice & Audio Presets | `ui-input` | `audio-dir`, `gameplay-dir` | `WP-02`, `WP-18`, `WP-20` | `GAME-25`, `SND-027`, `SND-028` (`3`) |
| **WP-23** | W5 | Dev Telemetry, Golden Visual/Audio/Perf CI, View/Shader Split & WebGPU | `perf-arch` | `qa-lead`, `graphics-dir`, `audio-dir`, `integration-arch` | `WP-07`, `WP-19`, `WP-21` | `GFX-041`, `SND-029`, `PERF-016`, `PERF-018`, `PERF-023`, `PERF-024`, `PERF-025`, `PERF-026` (`8`) |
| **WP-24** | W6 | Full-Campaign Soak, Cross-Device QA, Human Listening & Release Sign-Off | `release-ev` | `qa-lead`, `integration-arch`, `audio-dir`, `gameplay-dir`, `graphics-dir`, `perf-arch` | `WP-17`..`WP-23` | `SND-030` (`1` + final `124/124` `VERIFIED` closure) |

**Partition Check**: `4 + 5 + 5 + 4 + 7 + 5 + 3 + 5 + 3 + 3 + 8 + 8 + 4 + 12 + 4 + 5 + 5 + 4 + 6 + 5 + 7 + 3 + 8 + 1 = 124` exact findings.

---

## 3. Cross-Audit Overlap Reconciliation Clusters

| Cluster ID | Shared Subsystem | Overlapping Audit Findings | Reconciled Engineering Contract |
| --- | --- | --- | --- |
| **OVL-01** | HUD Notification Queue, Strip & Captions | `GAME-06`, `GAME-11`, `GAME-12`, `GAME-22`, `GFX-030`, `GFX-031`, `GFX-032`, `GFX-034`, `SND-027`, `PERF-023` | `WP-02` builds `src/hud-notifications.js` (4-tier priority queue); `WP-08` binds `getMissionSliceHudState` to `#mission-mechanic-card`; `WP-13` enforces `maxConcurrentCrises = 1` in `SortieDirector`; `WP-20` condenses `#rescue-strip` (`<= 16%` desktop, `<= 28%` mobile); `WP-22` syncs 1:1 `#radio-caption`. |
| **OVL-02** | Water Mesh, Flood Crest, Depth Copy & Reflector | `GAME-07`, `GFX-001`, `GFX-003`, `GFX-036`, `PERF-005` | `WP-03` copies opaque depth to `sceneDepthTex` (`GFX-036`), enforces `>= 0.50 m` seabed clearance (`GFX-001`), and upgrades ripples/1024px High reflector (`GFX-003`); `WP-06` throttles Reflector to `30 Hz` + `REFLECTION_SKIP_LAYER` (`PERF-005`); `WP-08` drives Stage 7 `water.position.y` from `floodCrestY` (`GAME-07`). |
| **OVL-03** | KTX2 Compression, ORM Fidelity, GLB Indexing & LRU | `GFX-002`, `GFX-019`, `GFX-020`, `GFX-038`, `GFX-039`, `GFX-040`, `PERF-006`, `PERF-007`, `PERF-017`, `PERF-020`, `PERF-022` | `WP-04` fixes procedural `toNonIndexed()`; `WP-07` installs `toktx`/`@gltf-transform` validator and re-encodes 36 `-orm.ktx2` in UASTC; `WP-12` converts all remaining 113 WebPs to KTX2 and adds `EXT_meshopt_compression` to 70 GLBs; `WP-21` strips duplicate `.webp`s (`-2.51 MiB`) and enables bounded 48-entry LRU cache. |
| **OVL-04** | Post-Chain, Shadows, Shader Warmup & Quality Tiers | `GFX-006`, `GFX-007`, `GFX-022`, `GFX-036`, `PERF-001`, `PERF-002`, `PERF-003`, `PERF-004`, `PERF-013`, `PERF-019`, `PERF-024`, `PERF-025` | `WP-03` + `WP-06` eliminate double tone-mapping, MSAA `renderTarget2` (`-224 MiB`), `checkShaderErrors` stalls, and CSM material leaks (`-132 MiB`); `WP-12` introduces 5-tier presets (`Balanced` >= 60 FPS on Intel iGPU) + bidirectional `AdaptiveQuality`; `WP-21`/`WP-23` stagger Cascade 2, scale lights, and unify shader hooks. |
| **OVL-05** | Audio Buses, Ducking, Event Coverage & Opus Budget | `GAME-23`, `SND-001`..`SND-008`, `SND-017`, `SND-018`, `SND-023`..`SND-028` | `WP-05` routes `rotorBus -> aircraftBus -> sfxBus` and adds `-1.5 dBTP` brickwall limiter + 16-voice cap; `WP-10` maps all 37 silent events via `EVENT_AUDIO_MAP`; `WP-16` adds crisis priority ducking (`GAME-23`) without pumping engines; `WP-18` keeps SFX + sampled stems `<= 1.60 MiB`. |
| **OVL-06** | Metric Scale, Survivors, Extraction Vessels & Winch | `GAME-02`, `GAME-13`, `GAME-16`, `GFX-009`, `GFX-010`, `GFX-011`, `GFX-026`, `GFX-032`, `SND-015` | `WP-09` spawns 3D Forward Extraction Vessels & slung cargo pods; `WP-13` animates waving survivors + hoist basket + `?renderer=2d` tether; `WP-14` normalizes `1 WU = 1.0 m` (`22-28 m` cutters, `18-32 m` blocks, `1.80 m` humans, retiring `4.9 m` `sizeDeckCrew` stretch); `WP-19` adds damped cable lag. |
| **OVL-07** | Unicode Long-Dash Scrub & House Style | `GAME-26`, `GFX-035`, `SND-029` | Consolidated in `WP-02` (`ui-input` + `gameplay-dir`) replacing all `U+2013`, `U+2014`, `U+2015` across `index.html`, `src/config.js`, `src/main.js`, and slices with ASCII `-` / `:`, locked by CI regex check. |

---

## 4. Complete 124-Finding Traceability Matrix

### 4.1 Gameplay Audit (`GAME-01` .. `GAME-26`)

| Finding ID | Priority | Wave | Primary WP | Secondary WP | Primary Owner | Item Prerequisites | Overlap / Reconciliation Note |
| --- | :---: | :---: | :---: | --- | --- | --- | --- |
| `GAME-01` | P0 | W1 | `WP-01` | `WP-24` | `gameplay-dir` | Wave 0 | Co-verified by `qa-lead` in `tests/campaign-smoke.mjs` (`missionOverhaul: true`) |
| `GAME-02` | P0 | W1 | `WP-01` | `WP-09` | `gameplay-dir` | `GAME-01` | Sim spawn arming in W1 (`WP-01`); 3D slung pod mesh in W2 (`WP-09`, `OVL-06`) |
| `GAME-03` | P0 | W1 | `WP-01` | - | `gameplay-dir` | `GAME-01` | Enforces `>= 5.0 m` safe altitude corridor invariant across all 10 stages |
| `GAME-04` | P0 | W1 | `WP-01` | - | `gameplay-dir` | `GAME-01` | Constructor `specializations` + `salvo-lock.js` `rocketDamageMult` + cabin parity |
| `GAME-05` | P0 | W1 | `WP-02` | - | `ui-input` | Wave 0 | `#touch-suppress` Coolant (`>= 44px`) + Gamepad climb/descend/Coolant |
| `GAME-06` | P0 | W3 | `WP-13` | `WP-02` | `gameplay-dir` | `WP-01`, `WP-02`, `WP-08` | Consumes `WP-02` `HudNotificationQueue` (`OVL-01`); implements `src/sortie-director.js` |
| `GAME-07` | P1 | W2 | `WP-08` | `WP-03` | `mission-world` | `WP-03`, `GAME-11` | Animates Stage 7 3D water Y with `floodCrestY` atop `GFX-001`/`GFX-036` (`OVL-02`) |
| `GAME-08` | P1 | W2 | `WP-08` | - | `mission-world` | `GAME-01` | Preserves Stage 4 `samLock` in `game.js` + launches canyon homing missile |
| `GAME-09` | P1 | W2 | `WP-08` | - | `mission-world` | `GAME-11` | Wires `trainSpeedMult = 1.45` virtual train clock + barricade breach bonus |
| `GAME-10` | P1 | W2 | `WP-08` | - | `mission-world` | `GAME-11` | Enables Stage 5 Cable Gondola by default + couples pendulum sway physics |
| `GAME-11` | P1 | W2 | `WP-08` | `WP-20` | `ui-input` | `WP-02` | Fixes `earlyMissionSlice`/`lateMissionSlice` alias + wires `#mission-mechanic-card` (`OVL-01`) |
| `GAME-12` | P1 | W2 | `WP-09` | - | `gameplay-dir` | `WP-01`, `WP-02` | Stage 1 `autoStart=true` fresh launch + milestone cues + `4-6` cabin copy |
| `GAME-13` | P1 | W2 | `WP-09` | `WP-14` | `mission-world` | `WP-03` | Spawns 3D Forward Extraction Vessels + radar squares on Stages 1, 2, 3, 5, 7 (`OVL-06`) |
| `GAME-14` | P1 | W2 | `WP-09` | - | `gameplay-dir` | `GAME-01` | Gates `storm_surge` behind Stage 10 clear + wires `1.25x`/`1.2x`/`1.4x` multipliers |
| `GAME-15` | P1 | W3 | `WP-13` | `WP-19` | `gameplay-dir` | `WP-08`, `GAME-06` | Unifies `nc27-boss-encounters` + `boss-signatures` 3D ground telegraphs across all 10 bosses |
| `GAME-16` | P1 | W3 | `WP-13` | `WP-14` | `graphics-dir` | `GAME-06`, `GAME-13` | Animated waving roof survivors + hoist basket + `?renderer=2d` winch line (`OVL-06`) |
| `GAME-17` | P1 | W3 | `WP-13` | `WP-11` | `gameplay-dir` | `GAME-15` | Screen-space 18px 3D cursor aim-lock halo + impact crunch + patrol dive pairs |
| `GAME-18` | P2 | W4 | `WP-17` | - | `gameplay-dir` | `GAME-06`, `GAME-13` | Wires `computeArenaSoftBank` + Airplane low-pass FARP/Sling touch-and-go |
| `GAME-19` | P2 | W4 | `WP-17` | - | `gameplay-dir` | `GAME-06`, `GAME-21` | Inverse sibling wingmate pairing (`Niko <-> Kyrie`) + `<= 10%` passive signatures |
| `GAME-20` | P2 | W4 | `WP-17` | - | `mission-world` | `WP-08`, `GAME-06`, `GAME-15` | 4 structural mission win-condition templates preserving 75 total survivors |
| `GAME-21` | P2 | W4 | `WP-17` | - | `graphics-dir` | `GAME-19` | Clear first-join `[G]/[B]` prompt + visible 3D wingmate beam & PD dome |
| `GAME-22` | P2 | W4 | `WP-20` | `WP-02` | `ui-input` | `GAME-05`, `GAME-06`, `GAME-11` | Consolidates `#rescue-strip` to 6 indicators + fixes `390x844` clipping (`OVL-01`) |
| `GAME-23` | P2 | W3 | `WP-16` | `WP-18` | `audio-dir` | `WP-05`, `GAME-06` | Crisis priority ducking (`-4 dB` bed attenuation) + boss motif hooks (`OVL-05`) |
| `GAME-24` | P2 | W4 | `WP-17` | `WP-14` | `tech-art` | `GAME-04`, `WP-14` | Toggleable 3D rank upgrade pods on aircraft + visual debrief progress bars |
| `GAME-25` | P3 | W5 | `WP-22` | - | `ui-input` | `GAME-05` | Co-Pilot Assist switches (`Infinite Lives`, `Calm Hazards`, `Winch Lock`) + keybinds |
| `GAME-26` | P3 | W1 | `WP-02` | - | `ui-input` | Wave 0 | Merged with `GFX-035`: scrubs `U+2013`/`U+2014`/`U+2015` across HTML/JS/CSS (`OVL-07`) |

### 4.2 Graphics Audit (`GFX-001` .. `GFX-042`)

| Finding ID | Priority | Wave | Primary WP | Secondary WP | Primary Owner | Item Prerequisites | Overlap / Reconciliation Note |
| --- | :---: | :---: | :---: | --- | --- | --- | --- |
| `GFX-001` | P0 | W1 | `WP-03` | `WP-08` | `graphics-dir` | `GFX-036` | `seaY - maxTrough >= floorTop + 0.50 m` + subdivided shoreline foam (`OVL-02`) |
| `GFX-002` | P0 | W1 | `WP-04` | - | `graphics-dir` | Wave 0 | Preserves indexed `BufferGeometry` (`>= 85%` sharing) + `>= 24`-sided cliffs/icebergs (`OVL-03`) |
| `GFX-003` | P0 | W1 | `WP-03` | `WP-06` | `graphics-dir` | `GFX-001` | FBM canal ripples + `1024px` High Reflector capped at `30 Hz` via `PERF-005` (`OVL-02`) |
| `GFX-004` | P1 | W3 | `WP-15` | - | `graphics-dir` | `GFX-007`, `GFX-021` | Aligns visible 360deg sky dome with `PMREMGenerator` environment reflections |
| `GFX-005` | P0 | W1 | `WP-04` | `WP-14` | `graphics-dir` | Wave 0 | Retires untextured `CylinderGeometry` fortress towers & raw box fuel tanks |
| `GFX-006` | P0 | W1 | `WP-03` | - | `graphics-dir` | Wave 0 | Single linear HDR -> `AgXToneMapping` in `OutputPass` (`OVL-04`) |
| `GFX-007` | P1 | W3 | `WP-15` | - | `graphics-dir` | Wave 0 | Enables `MissionHdrProbe` under `reviewsHighEffects(this)` software validation |
| `GFX-008` | P1 | W3 | `WP-14` | - | `tech-art` | `WP-12` | Splits GP01 hero airframes into 3-4 semantic PBR slots (clearcoat, metal, glass) |
| `GFX-009` | P1 | W3 | `WP-14` | - | `mission-world` | `GFX-010` | Expands urban footprints (`18-32 m`) and varied `14-42 m` story hierarchy (`OVL-06`) |
| `GFX-010` | P1 | W3 | `WP-14` | `WP-09` | `tech-art` | Wave 0 | `1:1` metric scale (`22-28 m` cutters, `4.5-9.5 m` vehicles, `1.80 m` survivors; `OVL-06`) |
| `GFX-011` | P2 | W3 | `WP-14` | - | `tech-art` | `GFX-038` | Elevates 10 hero landmarks to `6k-14k` tris (`24-45 m` tall) with plinth aprons |
| `GFX-012` | P0 | W1 | `WP-04` | - | `graphics-dir` | Wave 0 | Purges legacy flat beige `BoxGeometry` window squares over Gothic/PBR facades |
| `GFX-013` | P2 | W3 | `WP-14` | - | `tech-art` | `WP-04` | Replaces untextured cyan rooftop AC boxes with instanced `roof-*.glb` kitbash |
| `GFX-014` | P1 | W3 | `WP-14` | `WP-15` | `graphics-dir` | `GFX-022` | Enables `applyAlbedo: true` with luminance-normalized vertex blend in `environment-surfaces.js` |
| `GFX-015` | P1 | W3 | `WP-14` | - | `tech-art` | `GFX-020` | Unifies trees onto `foliage-cards.js` and retires polyhedral blob trees |
| `GFX-016` | P2 | W3 | `WP-14` | - | `graphics-dir` | `GFX-015` | Per-instance scale/yaw/tint jitter + world-up snow frosting on foliage cards |
| `GFX-017` | P1 | W3 | `WP-14` | - | `graphics-dir` | `GFX-014` | World-space triplanar cliff strata (`abs(vNormal.y) < 0.65`) + canyon seam removal |
| `GFX-018` | P1 | W1 | `WP-04` | `WP-14` | `tech-art` | Wave 0 | Replaces UFO saucer shield drones & raw cyan cones with military-SAR UAVs |
| `GFX-019` | P1 | W1 | `WP-07` | - | `tech-art` | `GFX-039` | Re-encodes all 36 `-orm.ktx2` maps from lossy ETC1S to lossless-channel UASTC (`OVL-03`) |
| `GFX-020` | P1 | W2 | `WP-12` | `WP-07` | `tech-art` | `GFX-019` | Paired with `PERF-006`: KTX2 coverage for all 113 remaining `>128px` WebPs (`OVL-03`) |
| `GFX-021` | P2 | W3 | `WP-15` | - | `tech-art` | `GFX-004` | Seamless 2:1 `360deg` equirectangular skies + translucent billboard cloud deck |
| `GFX-022` | P1 | W3 | `WP-15` | - | `graphics-dir` | `GFX-006` | Rebalances Hemisphere (`0.45-0.75`) / Sun (`3.5:1`) / Fog (`DR >= 9.0x` on S05/S09) |
| `GFX-023` | P1 | W3 | `WP-14` | - | `graphics-dir` | Wave 0 | Cross-fades `0.74` opaque rotor blades (`<= 0.10` at flight RPM) into radial blur disc |
| `GFX-024` | P2 | W3 | `WP-14` | - | `graphics-dir` | Wave 0 | Steep `pow(..., 3.8)` Fresnel hex rim shield (`center alpha <= 0.04`) |
| `GFX-025` | P2 | W4 | `WP-19` | `WP-13` | `graphics-dir` | `GFX-036`, `GAME-15` | Terrain-conforming projected ground hazard & boss telegraph decals |
| `GFX-026` | P3 | W4 | `WP-19` | - | `graphics-dir` | Wave 0 | Damped 4-segment hoist cable drag lag + `SF-12` elevon/rudder deflections (`OVL-06`) |
| `GFX-027` | P2 | W4 | `WP-19` | - | `graphics-dir` | `GFX-036` | Depth-softened searchlight ground intersection + low-hover water spray rings |
| `GFX-028` | P2 | W4 | `WP-19` | - | `graphics-dir` | `GFX-003` | Replaces `*` asterisk snow sprites with soft bokeh flakes + Rain rooftop puddles |
| `GFX-029` | P0 | W1 | `WP-03` | - | `graphics-dir` | `GFX-006`, `GFX-036` | Replaces Stage 10 flat orange triangle spikes with cracked lava shader + soft plumes |
| `GFX-030` | P2 | W4 | `WP-20` | - | `ui-input` | `WP-02`, `WP-13` | Condenses desktop HUD to `<= 16%` viewport area (`< 48px` top glass strip, `OVL-01`) |
| `GFX-031` | P2 | W4 | `WP-20` | - | `ui-input` | `GFX-030` | Auto-fades `.flight-shortcuts` after `8 s` + compacts weapon cards (`<= 88px` bottom) |
| `GFX-032` | P2 | W4 | `WP-20` | `WP-14` | `ui-input` | `GFX-010` | Translucent reticle-edge ticks + SAR smoke markers replacing bulky 3D cones (`OVL-01`) |
| `GFX-033` | P1 | W1 | `WP-02` | - | `ui-input` | Wave 0 | Fixes Settings modal `.sortie-scroll` bottom padding clipping `Visual quality` at `720p` |
| `GFX-034` | P2 | W4 | `WP-20` | - | `ui-input` | `GFX-030` | Condenses mobile HUD + touch controls to `<= 28%` viewport + auto-dismisses tutorial card |
| `GFX-035` | P2 | W1 | `WP-02` | - | `ui-input` | Wave 0 | Merged with `GAME-26`: scrubs `U+2013`/`U+2014` in `config.js`, `main.js`, `index.html` (`OVL-07`) |
| `GFX-036` | P0 | W1 | `WP-03` | - | `graphics-dir` | Wave 0 | Copies opaque depth to read-only `sceneDepthTex`, fixing `?highEffects=1` banding (`OVL-02`) |
| `GFX-037` | P2 | W4 | `WP-19` | - | `graphics-dir` | Wave 0 | Snaps `?autostart=1` chase camera immediately + guards initial spawn `hitFlash === 0` |
| `GFX-038` | P2 | W3 | `WP-14` | - | `tech-art` | `GFX-039` | Exports `TEXCOORD_1` lightmap UVs + 2-tier `LOD0/LOD1` (`<= 40%` tris) on landmarks |
| `GFX-039` | P1 | W1 | `WP-07` | - | `tech-art` | Wave 0 | Standardizes `@gltf-transform/cli` + `meshoptimizer` + `toktx` + `gltf_validator` (`OVL-03`) |
| `GFX-040` | P2 | W1 | `WP-07` | - | `tech-art` | `GFX-019` | Fast Node CI binary header audit (`dev/validate-assets.mjs` + unit tests) |
| `GFX-041` | P2 | W5 | `WP-23` | - | `qa-lead` | `GFX-036`, `GFX-040` | Deterministic Playwright multi-angle `CAM-*` golden visual & Rec.709 DR gate |
| `GFX-042` | P3 | W4 | `WP-19` | - | `graphics-dir` | `GFX-001`, `GFX-014` | Height-based `0-1.2 m` damp tidal quay darkening + helipad exhaust scorch decals |

### 4.3 Audio Audit (`SND-001` .. `SND-030`)

| Finding ID | Priority | Wave | Primary WP | Secondary WP | Primary Owner | Item Prerequisites | Overlap / Reconciliation Note |
| --- | :---: | :---: | :---: | --- | --- | --- | --- |
| `SND-001` | P0 | W1 | `WP-05` | - | `audio-dir` | Wave 0 | Routes `rotorBus -> aircraftBus -> sfxBus`, isolating aircraft from `ambienceDuckGain` (`OVL-05`) |
| `SND-002` | P0 | W2 | `WP-10` | `WP-05` | `audio-dir` | `WP-05`, `WP-08` | Declarative `EVENT_AUDIO_MAP` in `main.js` + `tests/audio-coverage.test.mjs` (`OVL-05`) |
| `SND-003` | P0 | W1 | `WP-05` | `WP-10` | `audio-dir` | Wave 0 | Unpaused `playUi()` channel fixing muted `endlessDraft` and `perkPicked` |
| `SND-004` | P0 | W1 | `WP-05` | `WP-10` | `audio-dir` | Wave 0 | Wires orphaned `water_splash.ogg` (`1.5 s` cooldown) and `blackoutRing` |
| `SND-005` | P0 | W1 | `WP-05` | - | `audio-dir` | Wave 0 | Fixes `sam_lock_alert.ogg` Haas phase inversion (`Side/Mid <= -4.0 dB` mono-safe) |
| `SND-006` | P0 | W1 | `WP-05` | - | `audio-dir` | Wave 0 | Pitch-locks `win`, `lose`, `cabinBoard`, `offloadChime`, `perfectRescue` to mission scale |
| `SND-007` | P1 | W1 | `WP-05` | - | `audio-dir` | Wave 0 | Bypasses `PannerNode` at `distance < 2 m`, single attenuation law, `16`-voice `_oneShots` cap |
| `SND-008` | P1 | W1 | `WP-05` | - | `audio-dir` | Wave 0 | Opus post-EQ loop wrap (`<= 0.015`), `-1.5 dBTP` brickwall limiter, single `-2.5 dB` 520 Hz EQ |
| `SND-009` | P1 | W2 | `WP-11` | - | `audio-dir` | `WP-05` | Eliminates `SF-12` 55% helicopter turbine bleed; authors jet/turboprop airflow sweep |
| `SND-010` | P1 | W2 | `WP-11` | - | `audio-dir` | `WP-05` | Adds `1.8 s` startup spool, `2.2 s` shutdown coastdown, and `< 35%` HP rotor stutter |
| `SND-011` | P1 | W2 | `WP-11` | - | `audio-dir` | `SND-008` | Upper-bass/midrange harmonic exciter (`Spk180 >= -3.2 dB`) + mono-safe brass `boss_horn.ogg` |
| `SND-012` | P1 | W2 | `WP-11` | - | `audio-dir` | `SND-008` | Replaces tonal sine-ping `rain_ambience_loop.ogg` with organic velvet-noise rain + patter |
| `SND-013` | P1 | W2 | `WP-11` | - | `audio-dir` | `WP-05`, `GAME-04` | Differentiates Niko `20mm` rotary, Kyrie `e.rail` pulse, and Keystone ordnance layers |
| `SND-014` | P1 | W2 | `WP-11` | - | `audio-dir` | `SND-007` | Pools `<= 2` ambient vehicle proximity emitters + velocity Doppler on interceptor flybys |
| `SND-015` | P1 | W2 | `WP-11` | - | `audio-dir` | `SND-006`, `SND-008` | Seamless `winch_hoist.ogg`, tension-ramped hoist pitch, and Skyhook magnetic latch snap |
| `SND-016` | P1 | W2 | `WP-11` | - | `audio-dir` | `SND-007`, `SND-008` | Dry transient crack + sub separation on explosions + crystalline `shieldHit` ping |
| `SND-017` | P1 | W2 | `WP-10` | - | `audio-dir` | `SND-002` | Wires 12 core silent tactical/hazard events (`wingmateRelay`, `chainArc`, `flakCleared`, etc.) |
| `SND-018` | P1 | W2 | `WP-10` | - | `audio-dir` | `SND-002`, `WP-08` | Wires all 22 silent `WP-10`/`WP-11` set-piece mission events across Stages 1-10 |
| `SND-019` | P2 | W3 | `WP-16` | - | `audio-dir` | `WP-11` | Authors subtle altitude-responsive spatial ambient beds for the 5 silent missions |
| `SND-020` | P2 | W3 | `WP-16` | - | `audio-dir` | `SND-012` | Modulates storm/snow/ash weather beds by altitude & gusts (`LRA >= 3.0 LU`) |
| `SND-021` | P2 | W3 | `WP-16` | - | `audio-dir` | `SND-004` | `1.2 s` Afterlight blackout transformer slump + `250 ms` vacuum drop + distant `<1.6 kHz` sirens |
| `SND-022` | P2 | W3 | `WP-16` | - | `audio-dir` | `SND-003` | Avionics UI micro-sounds (`hover`, `select`, `launch`, `back`) + Settings slider bus preview |
| `SND-023` | P2 | W4 | `WP-18` | - | `audio-dir` | `WP-16` | Activates `mission.musicFamily` across 5 tempo/groove suites (`76-126 BPM`) + Hangar + Victory |
| `SND-024` | P2 | W4 | `WP-18` | - | `audio-dir` | `SND-023` | Adds `~750 KiB` CC0/Apache-2.0 Opus multi-sampled stems (`<= 1.6 MiB` total, `LRA 5.5-9.0 LU`) |
| `SND-025` | P2 | W4 | `WP-18` | - | `audio-dir` | `SND-023`, `GAME-06` | Bar-quantized `0.8 s` pre-boss silence drop + post-evac solo pad exhale (`max 1.8 s` hold guard) |
| `SND-026` | P2 | W4 | `WP-18` | - | `audio-dir` | `SND-011`, `GAME-15` | 10 distinct per-boss sonic signatures, sub-motifs, and 50%-HP phase-shift stingers |
| `SND-027` | P3 | W5 | `WP-22` | - | `audio-dir` | `WP-18`, `WP-20` | Optional offline MIT `chatterbox-tts` VHF radio pack (`~240 KiB`) + 1:1 HUD captions (`OVL-01`) |
| `SND-028` | P3 | W5 | `WP-22` | - | `audio-dir` | `WP-05`, `WP-20` | Settings toggles for Dynamic Range (`Theater` vs `Night/Laptop`) & `HRTF` vs `Clean Stereo` |
| `SND-029` | P3 | W5 | `WP-23` | - | `qa-lead` | `WP-10`, `WP-18` | 4-Gate deterministic CI audio suite (Node coverage, decoded wrap/SM, Chromium LUFS/TP, lint) |
| `SND-030` | P3 | W6 | `WP-24` | - | `release-ev` | `WP-17`..`WP-23` | Full 10-stage audio soak + **Dan & Elisabeth physical headphone/laptop listening sign-off** |

### 4.4 Performance Audit (`PERF-001` .. `PERF-026`)

| Finding ID | Priority | Wave | Primary WP | Secondary WP | Primary Owner | Item Prerequisites | Overlap / Reconciliation Note |
| --- | :---: | :---: | :---: | --- | --- | --- | --- |
| `PERF-001` | P0 | W1 | `WP-06` | `WP-23` | `perf-arch` | Wave 0 | `checkShaderErrors = Boolean(import.meta.env?.DEV)` + `compileAsync` prewarm (`OVL-04`) |
| `PERF-002` | P0 | W1 | `WP-06` | - | `perf-arch` | Wave 0 | `csm-shadows.js` `'dispose'` cleanup (`-132 MiB` heap) + secondary texture disposal (`OVL-04`) |
| `PERF-003` | P0 | W1 | `WP-06` | - | `perf-arch` | Wave 0 | Non-MSAA `composer.renderTarget2` (`-224 MiB` VRAM) + HiDPI internal pixel cap (`OVL-04`) |
| `PERF-004` | P1 | W2 | `WP-12` | - | `perf-arch` | `PERF-001` | 5-tier presets (`Balanced` >= 60 FPS on Intel iGPU), `pointer:coarse && hover:none`, bidirectional AQ |
| `PERF-005` | P1 | W1 | `WP-06` | `WP-03` | `perf-arch` | Wave 0 | `30 Hz` Reflector throttle + `REFLECTION_SKIP_LAYER` O(1) cull paired with `GFX-003` (`OVL-02`) |
| `PERF-006` | P1 | W2 | `WP-12` | `WP-07` | `tech-art` | `WP-07` | Paired with `GFX-020`: converts 51 `gp01/tex` + 59 `src/textures` WebPs to UASTC+Zstd KTX2 (`OVL-03`) |
| `PERF-007` | P1 | W2 | `WP-12` | `WP-04` | `tech-art` | `WP-07` | Drops `gp01-assets.js` `toNonIndexed()` + adds `EXT_meshopt_compression` to all 70 GLBs (`OVL-03`) |
| `PERF-008` | P1 | W1 | `WP-02` | - | `perf-arch` | Wave 0 | Clears discrete one-shot control fields after sub-step 0 in `main.js` catch-up loop |
| `PERF-009` | P1 | W2 | `WP-12` | - | `perf-arch` | `PERF-002` | Per-sortie `AbortController` fixing `+2` listeners/retry + closes `+117` texture retention |
| `PERF-010` | P1 | W1 | `WP-06` | - | `perf-arch` | Wave 0 | Caches `drawRadar()` static map/roads/buildings onto offscreen `_radarBg` canvas |
| `PERF-011` | P1 | W2 | `WP-12` | - | `perf-arch` | `PERF-001` | Removes hardcoded `1200 ms` `setTimeout` Hangar WebGL boot delay (`deckReadyMs <= 650 ms`) |
| `PERF-012` | P1 | W2 | `WP-12` | - | `perf-arch` | Wave 0 | Splits dynamic `carMeshes` from static `box:*` batches, restoring `frustumCulled = true` |
| `PERF-013` | P2 | W4 | `WP-21` | - | `perf-arch` | `PERF-002` | Updates CSM Cascade 2 at `30 Hz` + removes per-frame `bindScene` traverse + clutter cull |
| `PERF-014` | P2 | W4 | `WP-21` | - | `perf-arch` | `PERF-008` | Sub-tick `alpha` render pose interpolation for smooth `120/144/240 Hz` motion |
| `PERF-015` | P2 | W4 | `WP-21` | - | `perf-arch` | Wave 0 | `N >= 24` 2D uniform obstacle spatial grid in `setObstacles()` + zero-alloc `game.target` |
| `PERF-016` | P2 | W5 | `WP-23` | - | `perf-arch` | Wave 0 | Fixes `/dev/gpu-review.html` `devTris = 1` (`autoReset = false`) + `EXT_disjoint_timer_query_webgl2` |
| `PERF-017` | P2 | W4 | `WP-21` | - | `tech-art` | `PERF-006` | Excludes 138 duplicated `public/atlas/tex/*.webp` (`-2.51 MiB`) + runs `validate-assets` in CI |
| `PERF-018` | P2 | W5 | `WP-23` | `WP-24` | `perf-arch` | Operator sudo gate | `ATLAS-01` RTX 3090 Playwright OS-lib/DRI setup script + CI perf/lifecycle workflow |
| `PERF-019` | P2 | W4 | `WP-21` | - | `perf-arch` | `PERF-004`, `PERF-006` | Scales dynamic light loop (`32/16/8/0`) by tier + 3-tap single-frame distant VFX flipbooks |
| `PERF-020` | P2 | W4 | `WP-21` | - | `perf-arch` | `PERF-002`, `PERF-009` | Replaces eager `refs === 0` eviction in `atlas-pbr.js` with `<= 48`-entry bounded LRU cache |
| `PERF-021` | P2 | W2 | `WP-12` | `WP-20` | `perf-arch` | Wave 0 | Fixes `390x844 DPR 3` mobile portrait startup exceptions and `300x150` fallback backing size |
| `PERF-022` | P2 | W4 | `WP-21` | - | `perf-arch` | `PERF-006` | Per-mapkind cache / Worker offload for `bakeShorelineSdf()` + KTX2 worker pool sizing |
| `PERF-023` | P3 | W5 | `WP-23` | - | `integration-arch` | `WP-06`, `WP-19`, `WP-20` | Splits `src/view.js` (`3,156 LOC`) into `src/render/*` and `src/ui/*` (`< 1,200 LOC` core) |
| `PERF-024` | P3 | W5 | `WP-23` | - | `graphics-dir` | `PERF-001`, `PERF-002` | Unifies `heightFog`, `csm-shadows`, and `multi-light` `onBeforeCompile` (`<= 160` programs) |
| `PERF-025` | P3 | W5 | `WP-23` | - | `perf-arch` | `PERF-003`, `PERF-004` | Dynamic `0.70x-1.0x` WebGL render-target viewport scaling without FBO reallocation or HUD blur |
| `PERF-026` | P3 | W5 | `WP-23` | - | `perf-arch` | `WP-06`, `WP-12`, `WP-21` | Opt-in `?renderer=webgpu` Three.js `WebGPURenderer` + TSL benchmark prototype (WebGL2 primary) |
