# Night Chopper: Afterlight 3D - System Contracts

**Baseline Commit**: `4d15f5905ea6d9090221573881b4846c6dc89bc7` (`v7.0.0`)
**Program Branch**: `codex/nc-studio-transformation-20261125`
**Architecture Owner**: `integration-arch` (Agent 08)

> [!IMPORTANT]
> Every cross-discipline integration across Waves 1-6 MUST bind against the contracts in this specification. No module outside `src/game.js` and its pure simulation helpers may mutate authoritative gameplay state directly during a tick; presentation layers (`src/view.js`, `src/audio.js`, `src/hud-notifications.js`, DOM HUD) consume read-only simulation snapshots and drained event payloads.

---

## 1. Architectural Plane Separation & Frame Execution Contract

### 1.1 Four Runtime Planes
1. **Simulation Plane (`src/game.js`, `src/missions/*`, `src/sortie-director.js`, `src/mission-overhaul.js`, `src/mission-expansion.js`, `src/salvo-lock.js`, `src/altitude.js`, `src/air-combat.js`, `src/smart-flight.js`, `src/progression-tree.js`)**:
   - Strictly deterministic, zero DOM references, zero Three.js imports, zero Web Audio calls.
   - Advances in fixed `dt = 1 / 60` (`0.0166667 s`) steps via `FlightGame.tick(1 / 60, controls)`.
   - Must execute in `<= 0.50 ms` p50 (`<= 0.90 ms` on mobile/low-power tiers) with zero per-tick `.filter()`/`.sort()` array allocations in hot loops (`PERF-015`).
2. **Input Plane (`src/input.js`)**:
   - Samples keyboard, mouse, mouse-wheel altitude trim, 4-zone touch controls, and standard Gamepad state into a normalized `FlightControls` packet once per `requestAnimationFrame` (`rAF`).
3. **Presentation Plane (`src/view.js`, `src/world.js`, `src/vfx.js`, `src/post-effects.js`, `src/csm-shadows.js`, `src/water-reflection.js`, `src/software-renderer.js`)**:
   - Renders either WebGL2 (`FlightView` + `EffectComposer`) or Canvas2D compatibility fallback (`?renderer=2d` / `SoftwareRenderer`), optionally receiving sub-tick pose interpolation `alpha` (`PERF-014`).
4. **Audio & Orchestration Plane (`src/main.js`, `src/audio.js`, `src/audio-samples.js`, `src/hud-notifications.js`)**:
   - `src/main.js` steps the fixed-time accumulator, drains `game.drainEvents()` once per frame, routes events to `view.event(e)`, `audio.play(name, cue)`, and `hudNotifications.push(entry)`, updates throttled DOM HUD (`~13.3 Hz` / `75 ms` + dirty checks), and drives `AdaptiveQuality`.

### 1.2 Fixed-Step Catch-Up & Sub-Tick Interpolation Contract (`PERF-008`, `PERF-014`)
Inside `src/main.js` `frame(now)`:
```js
const STEP = 1 / 60;
const EDGE_TRIGGERS = [
  'rocket',
  'shield',
  'flare',
  'suppress',
  'wingmateCmd',
  'wingmateDoctrine',
  'radioChoice',
  'wheelTrimDelta'
];

accumulator = Math.min(accumulator + dt, 0.12);
const controls = accumulator >= STEP
  ? { ...input.sample(frameAim, dt), closeCamera: settings.camera !== 'overview' }
  : null;

let stepIndex = 0;
while (accumulator >= STEP && game.state === 'playing') {
  game.tick(STEP, controls);
  if (stepIndex === 0 && controls) {
    for (const key of EDGE_TRIGGERS) {
      controls[key] = key === 'radioChoice' ? null : (key === 'wheelTrimDelta' ? 0 : false);
    }
  }
  stepIndex += 1;
  accumulator -= STEP;
}

const alpha = game.hitstopTimer > 0 || game.state !== 'playing'
  ? 1.0
  : Math.min(1, Math.max(0, accumulator * 60));
view.update(hitstopActive ? 0 : dt, now / 1000, alpha);
```
- **Continuous holds** (`moveX`, `moveZ`, `vertical`, `firing`, `rocketHold`, `boost`, `aimX`, `aimY`, `aimZ`, `aimActive`, `autoAim`) persist across all sub-steps in a catch-up frame.
- **Discrete one-shot triggers** (`EDGE_TRIGGERS`) MUST be cleared immediately after sub-step `0` so a `50 ms` frame (`3` ticks) fires at most `1` rocket, `1` flare, `1` shield, or `1` coolant drop (`PERF-008`).
- **Teleport/Respawn Guard (`PERF-014`)**: Whenever `player` respawns, starts a mission, retries, or enters hitstop, `player.previousPosition` MUST snap to `{ x: player.x, y: player.y, z: player.z }` so `alpha` interpolation never streaks across the arena.

---

## 2. Simulation-to-View / Audio / HUD Event Contract

### 2.1 Canonical Event Envelope
Every call to `game.emit(type, payload)` pushes an event object with schema:
```ts
interface GameEvent {
  type: string;                 // Canonical camelCase event identifier
  x?: number;                   // World X (meters) for 3D VFX & spatial audio
  y?: number;                   // World Y (meters; defaults to player.y or 18m if omitted)
  z?: number;                   // World Z (meters)
  vx?: number;                  // Emitter velocity X (m/s) for Doppler shift (SND-014)
  vz?: number;                  // Emitter velocity Z (m/s) for Doppler shift (SND-014)
  sourceX?: number;             // Threat origin X for directional damage arcs (hit/shieldHit)
  sourceZ?: number;             // Threat origin Z for directional damage arcs
  text?: string;                // Optional player-facing alert copy (ASCII hyphens only!)
  priority?: 0 | 1 | 2 | 3;     // Notification priority override (defaults by event table)
  tone?: 'boss' | 'perfect' | 'warning' | 'neutral';
  big?: boolean;                // Heavy explosion / major structural break
  rail?: boolean;               // True when Kyrie / rail cannon fires (SND-013)
  ordnance?: 'standard' | 'cluster' | 'thermobaric' | 'cryo' | 'twin_seeker'; // (SND-013, GAME-04)
  overdrive?: boolean;          // Combo >= 6 weapon state
  surface?: 'water' | 'ground' | 'roof' | 'ice' | 'lava'; // Crash/impact surface (SND-004)
  cooldownKey?: string;         // Optional dedupe/throttle key for audio & HUD
}
```

### 2.2 Spatial & Pause Bypass Rules (`SND-003`, `SND-007`, `SND-014`)
1. **Self-Centered Player Events (`distance < 2.0 m`)**:
   - `fire`, `rocket`, `salvoLock`, `salvoFire`, `dryFire`, `shield`, `flare`, `suppress`, `visorToggle`, `gpwsPullUp`, and HUD/UI events MUST NOT allocate a Web Audio `HRTF` `PannerNode`. `AudioEngine._createDirectionalPanner` bypasses 3D panner creation whenever `spatial == null || spatial.distance < 2.0` (`SND-007`).
2. **Single Distance Attenuation Law (`SND-007`)**:
   - World events (`distance >= 2.0 m`) use **either** Web Audio `PannerNode` (`refDistance = 18`, `maxDistance = 240`, `rolloffFactor = 0.35`) **or** `StereoPannerNode` + `distanceVolume(d)` for 2D/Clean-Stereo mode (`SND-028`), NEVER both multiplied together.
3. **Unpaused UI Channel (`SND-003`, `SND-022`)**:
   - `AudioEngine.playUi(cueName, opts)` routes directly to `sfxBus` (or `uiSubBus -> sfxBus`), bypassing `!this.paused` while still respecting `this.muted`, `this._hidden`, and `recoveryAudioHold`.
   - Mandatory callers: `endlessDraft`, `perkPicked`, `uiHover`, `uiSelect`, `uiBack`, `uiLaunch`, `sliderPreview`.

### 2.3 Complete 37-Silent-Event Remediation Table (`SND-002`, `SND-004`, `SND-017`, `SND-018`)
`src/main.js` MUST replace ad-hoc `if/else` chains with a declarative `EVENT_AUDIO_MAP` so 100% of gameplay-visible `emit()` types resolve to either a concrete `AudioEngine` cue (with per-cue debounce `minIntervalMs`) or an explicit `SILENT_DESIGN_ALLOWLIST` (`start`, `complete`, `contractReset`, `hitstop` - handled via state transitions), verified by `tests/audio-coverage.test.mjs`:

| Event Category | Event `type` Identifiers | Audio Cue / Handler | Min Cooldown | HUD Tier |
| --- | --- | --- | --- | --- |
| **Core Tactical & Combat (`SND-004`, `SND-017`)** | `wingmateRelay`, `flakCleared`, `barricadeCleared`, `shieldHit`, `chainArc`, `interceptorNearMiss`, `crashImpact` (`surface: 'water'` -> `waterSplash`, else `crashImpact`), `mapImpact`, `mapActive` (`storm`/`fire`/`snow`/`cargo`/`traffic`), `blackoutRing`, `signalAcquired`, `tenderCrossing` | Dedicated hybrid cues in `src/audio.js`; `crashImpact` over water triggers `water_splash.ogg` | `150-1500 ms` (`1500 ms` on `waterSplash`, `300 ms` on `mapActive`/`chainArc`) | `P2` (`P1` for `mapImpact`/`blackoutRing`) |
| **Early Mission Slices (`WP-10` / `missions-early.js`, `SND-018`)** | `hotLaunchPrompt`, `hotLaunchComplete`, `runawayTrainWarning`, `runawayTrainAccelerating`, `runawayTrainSaved`, `canyonRadarLock`, `canyonRadarCleared`, `frostlineWhiteout`, `frostlineGondolaSway`, `earlyMissionPhase` | Set-piece stingers + radio squelch bursts | `400 ms` | `P1` |
| **Afterlight & Late Mission Slices (`WP-11` / `afterlight-slice.js`, `missions-late.js`, `SND-018`)** | `lateMissionBreach`, `lateMissionPylonRestore`, `lateMissionFloodWarning`, `lateMissionFloodCrest`, `lateMissionFloodDrained`, `lateMissionFirelineAdvance`, `lateMissionTenderSaved`, `lateMissionCoolantDrop`, `lateMissionEmpWarning`, `lateMissionEmpDischarge`, `lateMissionIcebreakerSaved`, `lateMissionCalderaPhase`, `lateMissionVentBurst` | Biome-keyed set-piece cues (`train_horn`, `radar_sweep`, `glacier_crack`, `flood_roar`, `emp_arc`, `caldera_swell`) | `400 ms` | `P1` (`P0` for `EmpWarning` / `FloodWarning`) |

---

## 3. Mission State & Simulation Contracts

### 3.1 Canonical Campaign Flags (`GAME-01`, `GAME-04`, `GAME-14`)
When constructing `FlightGame` for Campaign, Daily, or Storm Surge sorties (`src/main.js` and `tests/campaign-smoke.mjs` production sweep):
```js
const flight = new FlightGame({
  pilot,
  aircraft,
  difficulty,
  tacticalMod,
  riskMod,
  stage,
  upgrades: stageUpgrades,
  specializations: cleanSpecializations(progress.specializations), // MUST pass at construction (GAME-04)
  stormSurge: patrolMode === 'storm_surge',                        // MUST pass at construction (GAME-04, GAME-14)
  missionOverhaul: patrolMode !== 'endless',                       // Canonical campaign mode = true (GAME-01)
  hotExtraction: patrolMode === 'campaign' || patrolMode === 'daily' || patrolMode === 'storm_surge',
  urgentRescues: patrolMode !== 'endless',
  assistMode: settings.assistMode,                                 // Wave 5 family assist (GAME-25)
  reduceMotion: settings.reduceMotion,
  smartAltitude: settings.smartAltitude
});
```
- **Keystone & Ordnance Parity (`GAME-04`)**:
  - `FlightGame` constructor computes `this.loadoutEffects = resolveLoadoutEffects({ upgrades, specializations, tacticalMod, aircraft })` ONCE up front and applies `maxHp`, `maxRockets`, `cabinCapacity` (single source of truth in `resolveLoadoutEffects`, capped at `6`), `rocketDamageMult`, and `rocketSplashMult` (consumed in BOTH `game.js` direct rockets AND `src/salvo-lock.js` `stepSalvoSystem()`).
- **Storm Surge Gating & Multipliers (`GAME-14`)**:
  - Hangar `storm_surge` mode button is disabled until `isStormSurgeUnlocked(progress) === true` (Stage 10 Campaign cleared at least once).
  - When `this.stormSurge === true`, `FlightGame` multiplies enemy & boss `maxHp` by `STORM_SURGE_CONFIG.enemyHpMult` (`1.25`), enemy fire rate by `1.20` (`enemyFire /= 1.20`), and `windAt()` magnitude by `1.40`.

### 3.2 Slice Aliasing & Unified Mission Mechanic HUD State (`GAME-07..GAME-11`)
- **Property Aliasing Fix**: `FlightGame` constructor MUST assign:
  - `this.earlySlice = this.earlyMissionSlice = initEarlyMissionSlice(this);`
  - `this.lateSlice = this.lateMissionSlice = initLateMissionSlice(this);`
  - `this.afterlightSlice = initAfterlightSlice(this);`
- **Unified HUD Selector (`src/missions/registry.js` or `src/sortie-director.js`)**:
  ```ts
  interface MissionMechanicHudState {
    active: boolean;
    stage: number;            // 0..9
    id: string;               // e.g. 'rainfall-flood', 'wildfire-tender', 'runaway-express'
    badge: string;            // Short uppercase status pill, <= 22 chars, ASCII only
    label: string;            // Primary metric, e.g. 'CREST 6.4M' or 'TENDER 82%'
    detail: string;           // Actionable counterplay hint, <= 44 chars
    progress?: number;        // Optional normalized [0..1] bar fill
    alertLevel: 'clear' | 'caution' | 'critical';
    shapeHint: 'circle' | 'square' | 'diamond' | 'triangle'; // Colorblind parity
  }
  ```
  `src/main.js` calls `getMissionSliceHudState(game)` inside `updateHUD()` and binds it to `#mission-mechanic-card`.
- **Stage 7 Floodwater Binding (`GAME-07`)**:
  - On `mapKind === 'rain'`, `game.lateMissionSlice.floodCrestY` (baseline `-0.75 m` rising to `9.5 m`, draining back on floodgate destruction) is read each frame by `FlightView` to smoothly drive `world.water.position.y` and the planar `waterReflection` clip plane (`+-0.2 m` tracking accuracy).
- **Stage 2, 4, 5 Slice Bindings (`GAME-08`, `GAME-09`, `GAME-10`)**:
  - Stage 2 (`canal`): `updateMovingRescues()` advances `this.trainClock += dt * (this.earlyMissionSlice?.trainSpeedMult ?? 1)` (`1.45x` during `train_intercept`).
  - Stage 4 (`canyon`): `updateEnemies()` preserves `this.samLock = Math.max(maxSamLock, this.earlyMissionSlice?.radarLockProgress ?? 0)` and fires a real ridge homing missile when `radarLockProgress >= 1.0`.
  - Stage 5 (`snow`): `FlightGame` enables `enableCableRescue()` by default on Stage 5 launch (unless `assistMode.steadyGondola` is checked) and adds `earlyMissionSlice.pendulumOffset` to `cablePose`.

### 3.3 Sling-Load Arming & Forward Extraction Zones (`GAME-02`, `GAME-13`, `GAME-18`)
- **Sling-Load Spawn Protection (`GAME-02`)**:
  - `game.slingMission` initializes with `armed: false, carrying: false`.
  - `slingMission.armed` transitions to `true` ONLY after `dist(player, mission.base) > 22` OR `game.time >= 12.0`, preventing Tick-1 (`t = 0.016 s`) auto-pickup at spawn on Stages 2-10.
  - When `slingMission.carrying === true`, `FlightView` attaches a visible slung crate mesh beneath the player craft driven by `player.cableAngleX` / `cableAngleZ`.
- **Forward Extraction Vessels (`GAME-13`)**:
  - Whenever `game.extractionZones?.forwardVessel` is non-null (Stages 1, 2, 3, 5, 7), `FlightView` instantiates a `22-28 m` 3D Cutter/Lifeboat/Barge (`GFX-010`) with a glowing `[H]` deck pad, world label, and cyan square minimap icon.
- **Fixed-Wing Low-Pass Capture (`GAME-18`)**:
  - When `game.aircraft === 'airplane'`, `computeArenaSoftBank` (`src/smart-flight.js`) steers gentle boundary return turns, and FARP / Sling-Load / Forward-Vessel zones credit pass-through progress on low-altitude (`y <= zone.y + 14 m`) flybys without requiring stationary hover.

### 3.4 Safe Altitude Corridor Invariant (`GAME-03`)
Across EVERY simulation tick `t` on Stages 1-10, let `[limits.min, limits.max]` be `game.altitudeLimits(p.x, p.z, p.y)` and let `blockedBands` be the union of active lethal/penalizing altitude intervals:
- High-altitude flak (`[flakCeilingMeters, Infinity)` when flak units are alive and unsuppressed)
- High-altitude wing icing (`[icingFloorY, Infinity)` when icing is active and Coolant `winchBoost <= 0`)
- Stage 4 canyon radar ceiling (`[22, Infinity)` while canyon radar is alive)
- `altWeatherShift` (`[22, Infinity)` for `high_lightning`; `[0, 18]` for `low_haze`)
- Stage 9 Borealis EMP / blackout vertical hazard bands
- Rising floodwater (`[0, floodCrestY + 1.5]`)

**Hard Invariant**: The complement `[limits.min, limits.max] \ blockedBands` MUST contain at least one contiguous safe altitude interval of height **`>= 5.0 meters`** at all times, and any boss/HUD altitude instruction (`Climb > X` or `Drop < Y`) MUST point strictly inside that safe interval (`0` flak bursts and `0` icing buildup while obeying the prompt).

### 3.5 Single Sortie Director & Unified 10-Boss Telegraph Contract (`GAME-06`, `GAME-15`, `GAME-20`)
- **Sortie Director (`src/sortie-director.js`, Wave 3)**:
  - Arbitrates `mission-overhaul`, `mission-expansion`, and `missions-{early,afterlight,late}` under `maxConcurrentCrises = 1` (outside Hot Extraction), `>= 18 s` minimum spacing between optional side crises, and automatic suppression of `altWeatherShift` while `game.boss` is active.
  - Supports 4 mission win-condition templates (`standard_boss_gate`, `disaster_race`, `stealth_blackout_exfil`, `fortress_convoy_siege`) while preserving **exact campaign survivor sum = `75`**.
- **Unified Boss Telegraph (`game.boss.bossTelegraph`, Wave 3)**:
  - Both `nc27-boss-encounters.js` (Stages 1, 6, 10) and `boss-signatures.js` (Stages 2, 3, 4, 5, 7, 8, 9) MUST populate a non-null `boss.bossTelegraph` during `tell`, `strike`, and `open` phases:
  ```ts
  interface BossTelegraphState {
    kind: 'spotlight_sweep' | 'corridor' | 'emp' | 'canyon_lock' | 'whiteout' | 'bastion_lance' | 'lightning' | 'thermal' | 'aurora' | 'caldera_tempest';
    phase: 'tell' | 'strike' | 'open';
    x: number;
    y: number;
    z: number;
    r: number;
    halfWidth?: number;
    halfHeight?: number;
    angle: number;
    remaining: number;
    duration: number;
    coreOpen: boolean;
    escapeHint: string; // Concise ASCII counterplay text
    color: string;
  }
  ```

---

## 4. HUD Notification Priority & Layout Contract (`GAME-06`, `GAME-22`, `GFX-030..034`, `SND-027`)

### 4.1 `HudNotificationQueue` (`src/hud-notifications.js`)
Replaces direct `toast(...)` DOM clobbering with a deterministic 4-tier priority scheduler:

| Priority Tier | Enum | Examples | Min Dwell | Max TTL | Preemption Rule |
| --- | --- | --- | --- | --- | --- |
| **`0` (Highest)** | `P0_SURVIVAL` | `gpwsPullUp`, `samLaunch`, `lateMissionEmpWarning`, `lateMissionFloodWarning`, `rookieGuard` | `2.5 s` | `3.6 s` | Immediately preempts `P1..P3`; coalesces identical `cooldownKey` |
| **`1`** | `P1_MISSION_CRITICAL` | Mission start banner, `bossIncoming`, `bossDown`, `hotExfil`, set-piece phase shifts, `cabinFull` | `2.8 s` | `4.5 s` | Preempts `P2..P3`; queued behind active `P0` (max queue depth `2`, drops stale >`6 s`) |
| **`2`** | `P2_TACTICAL_REWARD` | `perfectRescue`, `farpCaptured`, `radarDestroyed`, `pylonsCleared`, `slingLoaded`, `slingDelivered` | `2.0 s` | `2.8 s` | Never overwrites active `P0`/`P1`; routes secondary points to micro-feed |
| **`3` (Lowest)** | `P3_AMBIENT_CHATTER` | Sibling banter (`Niko`/`Kyrie`), `weatherFront`, routine `evade`/`crit`, doctrine confirm | `1.8 s` | `2.4 s` | Dropped if `P0`/`P1` active or queue non-empty (`>= 4.0 s` cooldown) |

### 4.2 Viewport Occupancy & Zero-Overlap Contract
1. **Desktop (`1280x720`, `1280x800`, `1920x1080`)**:
   - Combined opaque HUD bounding-box area `<= 16%` of viewport (`GFX-030`).
   - `#rescue-strip` capped at `<= 6` persistent pills; `.flight-shortcuts` auto-fades after `8 s` of active flight input (`GFX-031`).
2. **Mobile Touch (`390x844` portrait, `844x390` landscape, `768x1024` tablet)**:
   - Combined HUD + 4-zone touch controls `<= 28%` of viewport (`GFX-034`).
   - Zero bounding-box intersection among `#rescue-strip`, `#mission-mechanic-card`, `#toast`, `#flight-warning`, `.hud-bottom`, and `#touch-controls`, and `0 px` horizontal overflow (`GAME-22`).
3. **1:1 Radio Caption Sync (`SND-027`)**:
   - Every spoken VHF callout MUST pass `{ captionId, speaker, text, durationMs }` into `HudNotificationQueue.showRadioCaption(...)` so deaf/hard-of-hearing and muted players receive identical tactical information.

---

## 5. Input Action Contract (`GAME-05`, `GAME-25`, `PERF-008`)

### 5.1 Canonical `FlightControls` Output (`FlightInput.sample(aim, dt)`)
| Field | Type | Mode | Keyboard / Mouse | Touch (`>= 44x44 px` targets) | Standard Gamepad (`mapping: 'standard'`) |
| --- | --- | --- | --- | --- | --- |
| `moveX`, `moveZ` | `number [-1..1]` | Continuous | `WASD` / Arrows | `#touch-stick` (zone 1, left) | Left Stick `axes[0]`, `axes[1]` (`deadzone = 0.15`) |
| `vertical` (`altitude`) | `number [-1..1]` | Continuous | `R` (`+1`), `F` (`-1`), Wheel trim | `#touch-climb` (`+1`), `#touch-descend` (`-1`) (zone 2) | **D-Pad Up `buttons[12]` / Right Bumper `buttons[5]` (`+1`)**, **D-Pad Down `buttons[13]` / Left Bumper `buttons[4]` (`-1`)** *(see 5.2)* |
| `firing` | `boolean` | Hold + Edge | `LMB` / `Space` | `#touch-fire` (zone 4, right) | `RT` `buttons[7]` or `A` `buttons[0]` |
| `rocket` / `rocketHold` | `boolean` | Edge / Hold | `RMB` / `KeyE` | `#touch-rocket` (zone 4, right) | `LT` `buttons[6]` or `X` `buttons[2]` |
| `boost` | `boolean` | Hold | `ShiftLeft` / `ShiftRight` | `#touch-boost` (zone 4, right) | `L3` `buttons[10]` |
| `shield` | `boolean` | Edge | `KeyQ` | `#touch-shield` (zone 3, tactical) | `B` `buttons[1]` |
| `flare` | `boolean` | Edge | `KeyX` | `#touch-flare` (zone 3, tactical) | `Y` `buttons[3]` |
| `suppress` (Coolant) | `boolean` | Edge | `KeyV` | **`#touch-suppress` (zone 3, tactical, `>= 44x44 px`)** | **`R3` `buttons[11]` (or D-Pad Left `buttons[14]` tap)** |
| `wingmateCmd` | `boolean` | Edge | `KeyG` | `#touch-wingmateCmd` (zone 3, tactical) | D-Pad Right `buttons[15]` |
| `wingmateDoctrine` | `boolean` | Edge | `KeyB` | HUD `#doctrine-status` tap (`>= 44px`) | `Back/Select` `buttons[8]` |
| `radioChoice` | `0 \| 1 \| null` | Edge | `Digit1` / `Digit2` | `.radio-branch` tap (`>= 44px`) | Hold `LB` + `X`/`Y` or tap `.radio-branch` |
| `pause` / `camera` / `visor` | Callback | Edge | `Esc`/`P`, `C`, `N` | Top HUD buttons (`>= 44px`) | `Start` `buttons[9]` (Pause), Hold/Chord or HUD |

### 5.2 Standard Gamepad Button Allocation (`GAME-05`)
To eliminate the conflict in baseline `src/input.js:461-474` (where D-Pad buttons `12..15` were bound to camera/wingmate/doctrine/visor while leaving `climb`, `descend`, and `suppress` permanently `false`):
- `buttons[7]` (`RT`) / `buttons[0]` (`A`): Primary Cannon Fire (`firing`)
- `buttons[6]` (`LT`) / `buttons[2]` (`X`): Guided Rocket / Salvo (`rocket` edge + `rocketHold` hold)
- `buttons[5]` (`RB`) or `buttons[12]` (`D-Pad Up`): **Climb (`gp.climb = true`)**
- `buttons[4]` (`LB`) or `buttons[13]` (`D-Pad Down`): **Descend (`gp.descend = true`)**
- `buttons[1]` (`B`): Emergency Shield (`gp.shield`)
- `buttons[3]` (`Y`): Countermeasure Flares (`gp.flare`)
- `buttons[11]` (`R3`) or `buttons[14]` (`D-Pad Left`): **Coolant / Retardant Drop (`gp.suppress`)**
- `buttons[10]` (`L3`): Afterburn Boost (`gp.boost`)
- `buttons[15]` (`D-Pad Right`): Wingmate Relay Command (`gp.wingmateCmd`)
- `buttons[8]` (`Select/View`): Cycle Wingmate Doctrine (`wingmateDoctrine`; short hold `> 400 ms` toggles NVG Visor, or camera via Settings/chord, documented in Pause/Settings legend)
- `buttons[9]` (`Start/Menu`): Pause (`_onPause`)

### 5.3 Custom Keybindings & Co-Pilot Assist Schema (`GAME-25`, Wave 5)
Persisted under `saveData().settings` (`SAVE_SCHEMA_VERSION = 7`, backward-compatible optional keys):
```ts
interface ExtendedSettings {
  assistMode?: {
    infiniteLives: boolean;      // Default false; tags clear as 'assisted'
    calmHazards: boolean;        // -35% hazard/enemy projectile speed
    autoHoverWinchLock: boolean; // Assisted hover station-keeping over beacons
    steadyGondola: boolean;      // Optional steady Frostline cableway
  };
  keyMap?: Partial<Record<'climb' | 'descend' | 'fire' | 'rocket' | 'boost' | 'shield' | 'flare' | 'suppress' | 'wingmateCmd' | 'wingmateDoctrine' | 'visor' | 'camera', string>>;
  radioVoice?: 'on' | 'brief' | 'off';       // SND-027 (default 'on')
  audioPreset?: 'theater' | 'night_laptop';  // SND-028 (default 'theater')
  spatialAudio?: 'hrtf' | 'stereo';          // SND-028 (default 'hrtf')
}
```

---

## 6. Resource Lifecycle, Shader, Asset & Disposal Contracts

### 6.1 Scene & GPU Disposal Rules (`PERF-002`, `PERF-009`, `PERF-020`)
1. **CSM Material Disposal (`src/csm-shadows.js`)**:
   - Every `setupMaterial(material)` call MUST attach a one-time `material.addEventListener('dispose', onMaterialDispose)` handler that removes `material` from `bound`, `csm.shaders`, and `savedHooks`.
2. **Mission Teardown (`view.clearMissionModels()` & `world.dispose()`)**:
   - Must dispose all mission-scoped `DataTexture`s (`shoreTex` unless cached in static map registry), `PMREM` intermediate render targets (`envRT`), dynamic `InstancedMesh` buffers, and unreferenced KTX2 intermediates.
   - Net post-GC drift across a full `Stage 1 -> 10 -> 1` sweep MUST remain **`<= +25 MiB` JS heap**, **`<= +15` live WebGL textures**, and **`<= +15` event listeners**.
3. **Per-Sortie DOM Listener Scope (`PERF-009`)**:
   - Any event listener registered during mission briefing, radio branch rendering, pause, or retry MUST pass `{ signal: sortieAbortController.signal }` and abort cleanly on retry/teardown (`20x` retry listener delta `=== 0`).
4. **Bounded LRU Asset Cache (`src/atlas-pbr.js`, `PERF-020`, Wave 4)**:
   - Only enabled AFTER `PERF-002` and `PERF-009` zero-leak baselines pass. Capped strictly at `<= 48` unused texture sets (`<= 96 MiB` estimated VRAM) and flushed 100% inside `prepareGraphicsRecovery()`.

### 6.2 FBO, Depth Copy & Render Layer Contract (`GFX-006`, `GFX-036`, `PERF-003`, `PERF-005`)
1. **No Depth Read/Write Feedback Loop (`GFX-036`)**:
   - `mainDepthTexture` attached to `EffectComposer.renderTarget1` MUST NEVER be bound to `sharedDepthUniforms.uDepthTex` while `renderTarget1` is the active FBO write target.
   - Opaque geometry renders first; depth is resolved/copied into a dedicated read-only `sceneDepthTex` before transparent water (`waterMaterial`), soft particles (`vfx.js`), searchlight cones (`GFX-027`), `DepthAoPass`, and `ContactShadowPass` sample `uDepthTex`.
2. **Single Linear HDR -> AgX Tone Mapping (`GFX-006`)**:
   - Forward materials (`waterMaterial`, `installHeightFog`, custom shaders) MUST NOT invoke `#include <tonemapping_fragment>` or `#include <colorspace_fragment>` when `EffectComposer` + `OutputPass` is active. `AgXToneMapping` + `SRGBColorSpace` executes once in `OutputPass`.
3. **Non-MSAA Ping-Pong Target (`PERF-003`)**:
   - `composer.renderTarget2` MUST be replaced with `{ type: THREE.HalfFloatType, samples: 0, depthBuffer: false }`.
4. **Three.js Render Layers (`PERF-005`)**:
   - Layer `0`: Default reflective world (terrain, sky, buildings, landmarks, large vessels, aircraft).
   - Layer `2` (`REFLECTION_SKIP_LAYER`): Non-reflective micro-objects (`vfx` particles, `stars`, `carMeshes` / street traffic, ground pad rings). `reflector.camera.layers.disable(2)` culls them in `O(1)` with zero `scene.traverse()`.

### 6.3 Asset Compression, GLB & Audio Bank Contract (`GFX-019`, `GFX-020`, `PERF-006`, `PERF-007`, `SND-008`, `SND-024`)
- **Textures**:
  - `-albedo`, `skies/*`, UI textures: `SRGBColorSpace` (`ETC1S` or `UASTC` + Zstd `.ktx2`).
  - `-normal`, `-orm`, and 6-way VFX basis maps (`-pos`, `-neg`): **`NoColorSpace` (Linear)** and **mandatory `UASTC` + Zstd** (`0` ETC1S `-orm.ktx2` permitted, enforced by `dev/validate-assets.mjs`).
- **3D Meshes (`.glb`)**:
  - Indexed triangle buffers (`0` runtime `toNonIndexed()` calls), MikkTSpace tangents where normal-mapped, `KHR_mesh_quantization` + `EXT_meshopt_compression`, preserving named articulated nodes (`rotor`, `tailRotor`, `rotors`, `turret`, `cabin`).
- **Audio Assets (`public/audio/*.ogg`)**:
  - `0` pre-gesture `AudioContext`s and `0` pre-gesture network fetches.
  - All looping `.ogg` files must pass decoded `wrapJump <= 0.015`; alerts must pass `Side/Mid <= -4.0 dB`; master chain ends with a brickwall safety limiter (`threshold: -1.5 dBFS`, `ratio: 20:1`, `attack: 1 ms`).
  - Core SFX + Adaptive Music Opus payload `<= 1.60 MiB` (`<= 2.00 MiB` including optional lazy-loaded MIT `chatterbox-tts` radio voice bank).
  - 100% CC0-1.0 / MIT / Apache-2.0 / first-party commercial-safe provenance recorded with SHA-256 hashes in `public/licenses/`.

---

## 7. Adaptive Quality & Multi-Tier Budget Contract (`PERF-001`, `PERF-004`, `PERF-025`)

### 7.1 Canonical 5-Tier `render-quality.js` Schema
Legacy saved preferences (`'auto'`, `'high'`, `'low'`) map cleanly without breaking `save-store.js`: `'high' -> 'high'`, `'low' -> 'low_power'`, and `'auto'` selects initial tier via `(pointer:coarse && hover:none)` + WebGL `UNMASKED_RENDERER_WEBGL` heuristic (never locking touchscreen RTX laptops into `'low'`).

| Tier Key | Internal Pixel Cap | MSAA / AA | CSM Shadows | GTAO / Contact Shadows | Water Reflector | Dynamic Lights | Particle Cap | Target Hardware & FPS |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `ultra` | `3.69M px` (`1440p` 1.0x) | `4x MSAA` | `3x 2048` (`30Hz` C2) | Half-res GTAO + Contact | `1024px @ 30 Hz` | `32` | `360` | Desktop Discrete (`>= 90 FPS`, `1% >= 60`) |
| `high` | `2.60M px` (`1080p` ~1.25x) | `4x MSAA` | `3x 2048` (`30Hz` C2) | Half-res GTAO + Contact | `1024px @ 30 Hz` | `32` | `300` | Mainstream Discrete (`>= 90 FPS`, `1% >= 60`) |
| `balanced` | `1.44M px` (`900p` 1.0x) | `0x + SMAA` | `2x 1024` | Off | `256px @ 15 Hz` | `16` | `200` | Intel `DEV_7D67` / M1 / 780M iGPU (`>= 60 FPS`, `1% >= 45`) |
| `performance` | `1.05M px` (`720p` 1.0x) | `0x` | `1x 1024` | Off | `0 Hz` (Fresnel env) | `8` | `140` | Mid-range Mobile / Low Laptop (`>= 60 FPS`, `1% >= 35`) |
| `low_power` | `0.75M px` (`0.85x`) | `0x` | Off (blob contact) | Off | `0 Hz` | `0` | `80` | Budget Phone / Software / Battery (`>= 45 FPS`, `1% >= 30`) |

### 7.2 Bidirectional `AdaptiveQuality` Hysteresis Contract (`src/adaptive-quality.js`)
- `observe(frameMs, active, { renderMs, compiling })` MUST ignore frames where `compiling === true` (shader warmup / async asset link) or `!active` or `frameMs > 250` (tab backgrounding).
- **Downgrade**: Sustained `emaFrameMs > 22.5 ms` (`< 44 FPS`) for `>= 1.5 s` steps down 1 tier (`high -> balanced -> performance -> low_power`) with a `3.0 s` cooldown.
- **Upgrade**: Sustained `emaFrameMs < 11.5 ms` (`> 87 FPS`) AND `renderMs < 8.5 ms` for `>= 6.0 s` steps up 1 tier (never exceeding the initial hardware ceiling tier) with a `>= 6.0 ms` deadband so tiers never oscillate.
- **Hard Per-Tier CI Budget Ceilings (`dev/perf-budget-gate.mjs`)**:
  - Steady-state (`t > 2.0 s`) frames `> 50 ms` (`PERF-001` Phase 1) -> tightening to `> 33.3 ms`: **`0` frames**.
  - Wrapped Draw Calls (`p50` / `p95`): `High <= 400 / 520`, `Balanced <= 250 / 320`, `Performance <= 150 / 200`.
  - Full-Frame Triangles (`p50`): `Ultra <= 850k`, `High <= 700k`, `Balanced <= 400k`, `Performance <= 220k`.
  - Estimated WebGL VRAM: `Ultra <= 550 MiB`, `High <= 420 MiB`, `Balanced <= 260 MiB`, `Performance <= 160 MiB`.
  - Initial Hangar JS+CSS+WASM transfer: `<= 1.0 MiB` gzip (`menuVisibleMs <= 50 ms`, warm `deckReadyMs <= 650 ms`).

---

## 8. Cross-Discipline Visual, Audio & Quality-Tier Parity Contracts (Master Directive Section 12)

### 8.1 Visual State Realization Contract
Every simulation mechanic MUST produce an observable, synchronized visual state in `FlightView` (WebGL2) and, for gameplay-critical markers, `SoftwareRenderer` (`?renderer=2d`):

| Authoritative Simulation State | Required 3D / 2D Visual Realization | Reset / Retry Invariant |
| --- | --- | --- |
| `lateMissionSlice.floodCrestY` (Stage 7) | Smoothly raises/drains `world.water.position.y` and planar reflection clip plane (`+-0.2 m`); visibly submerges low rescue pads below crest (`GAME-07`) | Resets cleanly to `-0.75 m` on Retry or stage switch |
| `extractionZones.forwardVessel` (Stages 1, 2, 3, 5, 7) | Illuminated `22-28 m` 3D Cutter/Lifeboat/Barge mesh, `[H]` extraction pad ring, floating world label, and cyan square minimap blip (`GAME-13`, `GFX-010`) | Disposed via `clearMissionModels()` on stage exit |
| `slingMission.carrying === true` (Stages 2-10) | Visible 3D slung crate/pod suspended under player aircraft, pitched by `player.cableAngleX`/`cableAngleZ` (`GAME-02`) | Hidden immediately upon delivery, death, or retry |
| `boss.bossTelegraph` (Stages 1-10) | Terrain-conforming danger zone decal/mesh + `Core Open` vulnerability indicator across ALL 10 bosses (`GAME-15`, `GFX-025`) | Cleared on `bossDown` or mission teardown |
| `rescues[i].remainingEvacuees` & `hoverTarget` | `1.80 m` waving roof survivors decrementing 1-by-1 on partial boarding, ascending hoist basket along damped 4-segment cable, plus `?renderer=2d` visible winch tether (`GAME-16`, `GFX-010`, `GFX-026`) | Restores full shelter evacuee count on Retry |
| Stage Machinery (`earlyMissionSlice` / `lateMissionSlice` / `afterlightSlice`) | Stage 2 `1.45x` accelerated Skytrain + barricade sparks; Stage 3 blackout emissive drop + expanding `blackoutRing`; Stage 5 default-on swinging gondola; Stage 10 convective cracked lava + phase vents (`GAME-07..10`, `GFX-029`) | Deterministic seed + clean reset on Retry |

### 8.2 Audio State Authority Contract
To prevent competing systems from triggering contradictory sound or music transitions:
1. **Single Music & Intensity Controller**: Only `src/main.js` syncs continuous frame state (`setBiome`, `setMusicFamily`, `setIntensity`, `setBossActive`, `setBossPhase`, `setHotExfil`, `setThreat`, `setWeather`, `setRotor`) into `AudioEngine` once per frame. Individual mission slices NEVER mutate `AudioEngine` nodes directly; they emit typed events consumed through `EVENT_AUDIO_MAP`.
2. **Bounded Ducking & Silence Pockets**: `AudioEngine._duck` and bar-quantized pre-boss/blackout silence drops (`SND-021`, `SND-025`) enforce a hard maximum hold timeout (`<= 1.8 s`) and reset immediately on `pause`, `retry`, `goMenu`, `complete`, or `defeat` so music can never remain stuck attenuated.
3. **Hardware vs Virtual Capture Attribution**: Automated Chromium PCM captures (`LUFS`, `dBTP`, `LRA`, `Spk180`, `Side/Mid`) validate signal engineering (Layers 2-4), while physical headphone and laptop-speaker listening (`SND-030`) remains a distinct Layer 5 human gate.

### 8.3 Quality-Tier Gameplay Telegraph Preservation Invariant
Scaling down from `ultra`/`high` to `balanced`, `performance`, `low_power`, or `?renderer=2d` may reduce shadow cascades, MSAA, planar reflection frequency, GTAO, contact shadows, foliage density, and ambient particle counts, **but MUST NEVER hide or disable**:
- Boss ground danger telegraphs (`bossTelegraphGroup` / decals) and `Core Open` cues,
- Map hazard warning/active rings (`storm`, `fire`, `cargo`, `traffic`, `blackoutRing`),
- Rescue shelter beacons, Skyhook approach rings, FARP rings, and Forward Extraction Vessel `[H]` markers,
- Incoming SAM missiles, SAM lock lines, and offscreen threat pointers,
- Colorblind shape indicators (`.cb-shape`) and 1:1 synchronized radio/threat captions.

### 8.4 Executable Subsystem Contract Suite (`tests/system-contracts.test.mjs`)
Shared contracts in Sections 1-8 are guarded continuously by `tests/system-contracts.test.mjs` (executed automatically by `npm test`), verifying mission survivor totals (`75`), `FlightGame` event envelope & `drainEvents()` semantics, `FlightInput.sample()` schema completeness, `AudioEngine` pre-gesture silence & 4-bus volume clamping, `AdaptiveQuality`/`getRenderQuality` safety, and Wave 0 124-finding control-plane integrity.

