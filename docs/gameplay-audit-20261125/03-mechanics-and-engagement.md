# Deliverables 5 & 6: Gameplay Mechanic Assessment & Player Engagement Analysis

## Deliverable 5: Complete Gameplay Mechanic Assessment

### 1. Flight Physics & Camera Behavior
- **Helicopter (`NC-07 Sunbird / Bluejay`)**:
  - *Implementation (`src/game.js:1821-1845`, `src/altitude.js`)*: Cruise speed `26 m/s` (boost `1.8x`), smooth horizontal damping, auto-platform velocity matching (`platform.vx` + proportional centering within `rescueRadius`) on release (`n <= 0.1`), 2D spring-damper winch pendulum math (`cableAngleX/Z`), Effective Translational Lift (`ETL`), Vortex Ring State (`VRS`) sink warning, and ground-effect cushion near pads/water.
  - *Player Experience*: Immediately intuitive for kids (`WASD + release to hover`) while rewarding micro-mastery (ground-effect energy bonus, escaping VRS via cyclic forward tilt). Camera presets (`[C]`: `close` follow-rotate vs `mission` angled tactical vs `overview`) offer flexibility, though `close` camera significantly shifts `WASD` from world-cardinal to heading-relative (`game.js:1827-1836`), which lacks an in-flight indicator when switching.
- **Fixed-Wing Airplane (`AF-12`)**:
  - *Implementation (`src/game.js:1803-1820`)*: Forward speed `31-54 m/s`, banking roll turns (`A/D`), throttle control (`W/S`), dive-energy speed bonus (`diveBonus`), `10-12 m` Skyhook fly-through radius, and perimeter edge turn-assist.
  - *Diagnosis*: `computeArenaSoftBank` (`src/smart-flight.js:284`) is completely unwired dead code (`GAME-18`). Inside a ~210 m span arena, `31-54 m/s` leaves only ~4 seconds between edges, and stationary expansion mechanics (`farpPad` capture radius, tight rooftop `Zone Locks`, `Sling Drops`) clash against continuous forward motion.
- **Smart Collective (`smartAltitude`)**:
  - *Implementation (`src/smart-flight.js:180-269`)*: Automatically clears ahead rooftops (`terrainCruiseFloor`), lowers neatly into shelter pickup bands on approach, and honors `FLAK_CEILING_SAFE_Y` unless overridden with `[R]/[F]` (`manualVertical`).
  - *Diagnosis*: Works very well for Helicopter flow once `fromInputController: true` is active (`tests/campaign-smoke.mjs` omitted it: `GAME-01`), though fights conflicting altitude directives in `Stage 9` & `altWeatherShift` (`GAME-03`).

### 2. Weapons, Targeting & Salvo Systems
- **Primary Cannon (`Space` / `Mouse Click`)**:
  - *Implementation (`src/game.js:610-650`)*: Auto-assisted `Space` fires at `nearestEnemy(72m)` in forward arc (`airplane`) or 360 deg (`helicopter`). Mouse raycast (`view.aimAt`) enables precision crits (`Ace` `directTarget` crit) and Kyrie railgun beam styling.
  - *Diagnosis*: Aiming elevated threats (`y = 18-24 m`) via ground-plane ray projection suffers parallax offset unless mouse passes tightly inside `e.r + 0.5` (`GAME-17`). Rapid burst feel could use sharper hitstop/spark differentiation against armored vs shielded hulls.
- **Multi-Lock Rocket Salvo (`Hold E / Right Mouse Button`)**:
  - *Implementation (`src/salvo-lock.js`)*: Tap fires quick seeker (`95` dmg helicopter / `125` plane); hold paints up to `3` arcing salvo locks (`salvoQueue` staggered curving flight, stacking onto Bosses).
  - *Diagnosis*: One of the best tactile hooks in the game (`GAME-17` strength), currently broken on Rank-3 **`Thermobaric Warhead`** because `salvo-lock.js:116, 167` omits `game.loadoutEffects.rocketDamageMult` (`95` damage instead of `123.5`: `GAME-04`).

### 3. Rescue Mechanics, Cabin Logistics & Set-Piece Objectives
- **Pickup & Partial Boarding (`src/gameplay-state.js:60-125`)**:
  - Rookie enables instant multi-survivor boarding; Pilot/Ace board sequentially (~2s per evacuee with `Coolant [V]` Winch Boost acceleration). When cabin reaches capacity (`4-6` seats), remaining evacuees stay safely at the shelter while the player exfiltrates (`PARTIAL BOARDING`).
  - *Diagnosis*: Mechanically rock-solid! Visually undercut by missing human boarding animations / ascending rescue basket (`GAME-16`).
- **Home Base, Forward FARP & Forward Extraction Vessels**:
  - *Implementation (`src/game.js:208-220`)*: Home Base repairs `+35 HP` (`+25%` with `Evac Bulkhead`) + refills rockets; capturable FARPs (`Stage >= 3`) unlock mid-map offloading after clearing 2 guards; `Forward Vessels` exist on Stages 1, 2, 3, 5, 7.
  - *Diagnosis*: Forward Vessels have **zero 3D visual model or minimap blip** (`GAME-13`), wasting one of the smartest tactical shortcuts in the game! Meanwhile, `Reverse Sling-Load` (`Stage >= 2`) falsely fires on **Frame 1** (`t = 0.016s`) at Base (`GAME-02`) with no 3D suspended crate.

### 4. Defensive Toolset (`Shield [Q]`, `Flares [X]`, `Coolant [V]`, `Boost Evade [Shift]`)
- **`Shield [Q]`**: 3.4s energy barrier (`16s` cooldown). Crisp cyan 3D dome visible in `03-stage01`; blocks burst rings & Borealis EMP.
- **`Flares [X]`**: Decoys homing SAMs (`s.homing = null`), breaks spotlight lock, and with `EMP Flares` tactical mod shocks nearby pursuers. Very satisfying counterplay.
- **`Coolant [V]`**: Cools wildfire firebreaks, clears `rotorStress` / `avionicsGlitch` / `icing`, boosts winch speed (`winchBoost`), and staggers heat/storm bosses. **Inaccessible on Touch (`0` button) and Gamepad (`0` mapping)** (`GAME-05`).
- **`Boost Evade [Shift]`**: Triggering Boost within 22m of incoming fire awards `0.28s` i-frames, `+100` score, and `+1 rocket` on `Ace` difficulty (`game.js:1788-1797`), providing a crisp high-skill reward.

### 5. Progression, Keystones, Wingmate & Game Modes
- **Upgrades (`armor`, `guns`, `rotor`, `rockets` x 3 Ranks) + Keystones**:
  - Rank-3 unlocks 2 branching keystones per track (`src/progression-tree.js`).
  - **Broken Live Integration (`GAME-04`)**: `main.js:590` attaches progression *after* `FlightGame` constructor freezes initial HP, Rockets, and Cabin seats; `Thermobaric Warhead` omits `rocketDamageMult`; `armor >= 2/3` cabin bonus (`gameplay-state.js`) collides with `rescue_bulkhead` (`progression-tree.js`).
- **Wingmate Relay (`[G]` Strike/Supply, `[B]` Doctrine)**: Under-taught, faint 3D visual presence (`GAME-21`).
- **Modes (`Campaign`, `Night-Shift`, `Daily`, `Storm Surge`)**:
  - *Night-Shift Endless*: Wave scaling + Wave-3 perk draft (`ENDLESS_PERKS` like `chain_cannons` and `wingman_escort`) plays cleanly as an arcade endurance loop.
  - *Daily*: Deterministic seeded mutator (`Glass Cannon`, `Blackout Grid`, `Dense Blizzard`, `Twin Boss`) gives great quick variety.
  - *Storm Surge*: Mis-gated open at Stage 1 with dead HP/fire-rate/wind multipliers (`GAME-14`).

### 6. Multi-Modal Control & Compatibility Summary
- **Keyboard + Mouse**: Complete feature coverage (`WASD`, `Mouse/Click`, `Space`, `R/F`, `E/RMB`, `Shift`, `Q`, `X`, `V`, `G`, `B`, `N`, `C`, `1/2`, `Esc`), marred only by HUD shortcut visual density.
- **Touch (`390x844` / Coarse)**: Good virtual stick + `>= 44px` right clusters, missing **Coolant (`#touch-suppress`)** (`GAME-05`), plus portrait bottom bar horizontal clipping when coarse isn't yet locked (`GAME-22`).
- **Gamepad**: Movement, fire, rocket/salvo, shield, flare, boost, visor, camera, pause, and relay work, **but `climb`, `descend`, and `suppress` have zero bindings (`input.js:408-478`: `GAME-05`)**.
- **`?renderer=2d` Compatibility**: Runs at `0` console errors (`11-canvas2d-fallback.png`), drops 3D `winchCable`, and washes helicopter livery out into flat near-white shading.

---

## Deliverable 6: Player Experience & Engagement Analysis

### Dual-Audience Lens: Younger / Family Players (`Niko & Kyrie`, ages 7-12) vs Experienced Arcade Players

| Experience Dimension | Younger / Family Player Verdict | Experienced Action Gamer Verdict | Root Design Driver |
| --- | --- | --- | --- |
| **1. Immediate Satisfaction** | Held back by 20s Hangar + 1,349-char Stage 1 modal before moving stick; once flying, green hover ring -> winch feels effortless (`7.5/10`). | Good rocket salvo burst (`salvo-lock.js`), hampered by frame-1 Sling interrupt (`GAME-02`) and low-parallax cannon feel (`GAME-17`). | Modal gate (`GAME-12`) + Frame-1 toast hijack (`GAME-02`). |
| **2. Moment-to-Moment Decisions** | *"Which green ring next?"* is clear; Zone Locks + Radio `[1]/[2]` 7.5s timers feel rushed and confusing (`4.5/10`). | Multi-target prioritization (Jammer -> Shield -> Turret -> Forward Vessel offload vs streak) has real depth when readable (`7/10`). | Simultaneous alert soup blurs decision hierarchy (`GAME-06`). |
| **3. Risk vs Reward** | Cargo persists across life loss (huge stress reliever!), and Rookie Auto-Guard saves panic moments (`8/10`). | Extraction Chain (`1.0x -> 2.0x`), High-Stakes Carry Streak (`full cabin without damage`), and Ace Boost Evade (`+1 rocket`) are great systems hidden behind noisy HUD (`7/10`). | Smart systems under-celebrated; invisible Forward Vessels weaken offload risk choices (`GAME-13`). |
| **4. Player Agency** | Optional `#cable-route` checkbox is easy to miss (`GAME-10`); Stage 9 EMP advice breaks trust (`GAME-03`). | Broken Rank-3 Keystones (`GAME-04`) weaken buildcrafting agency; Airplane cannot play FARP/canyon fluently (`GAME-18`). | Unwired promises (`GAME-03, 04, 18`). |
| **5. Skill Expression** | Ground-cushion hover + Boost sprint + Shield timing feel natural without punishing mistakes. | Low-cover stealth (`<13.5 m`), flanking behind `Shield` cones (`1.75x` crit), hazard enemy takedowns (`+200`), and Ace Boost Evades (`GAME-17`) reward mastery well. | Strong mechanical ceiling buried under visual clutter (`GAME-22`). |
| **6. Difficulty Progression** | Gentle Stages 1-3 jump steeply at Stage 6+ (`4-6` hazards + restoring pylons + Stage 9 trap); needs *Celeste*-style Co-Pilot Assist (`GAME-25`). | `Ace` speed/accuracy feels crisp, except `Storm Surge` fails to apply `1.25x` enemy/boss scaling (`GAME-14`). | Set-piece spikes & missing NG+ scaling. |
| **7. Flow State** | Repeated mid-screen toast overwrites and `Radio Choice [1]/[2]` urgency break flow. | Interruptions every 10-20s fragment flow (`6-11` crisis alerts in first 45s across Stages 2-10: `campaign-overhaul-sim.json`). | `3`-layer uncoordinated timer stacking (`GAME-06`). |
| **8. Combat Satisfaction** | Guided rockets + explosive spirals feel empowering for kids; 3 bosses (`1, 6, 10`) lack ground danger cones (`GAME-15`). | Multi-lock rockets + `42 ms` hitstop crits satisfy; mouse elevation parallax + thin cannon impact hold sustained gunplay back (`GAME-17`). | Boss telegraph split (`GAME-15`) & raycast parallax (`GAME-17`). |
| **9. Rescue Satisfaction** | Counter incrementing `0/3 -> 3/3` is clear, but tiny abstract rooftops lack human connection (`5.5/10`). | Partial shelter evac & chain multipliers are tactically clever, though offshore Cutter offload literally lands on empty water tiles (`GAME-13`). | Missing animated survivors, basket, & 3D cutters (`GAME-16`, `13`). |
| **10. Reward Anticipation** | Earning Stars + Unlocking new biomes motivates progression cleanly. | Rank-3 Keystones (`+35 HP`, `+30% rocket dmg`, `+1 seat`) silently failing to activate kills late-game upgrade excitement (`GAME-04`). | Post-constructor attachment bug (`GAME-04`). |
| **11. Environmental Storytelling** | Visual diorama shifts (Harbor -> Canal -> Blackout Island -> Copper Canyon -> Ice Fjord -> Citadel -> Flooded Delta -> Wildfire -> Arctic -> Caldera) are stellar (`8.5/10` art)! | Dynamic Flood (`Stage 7`) not raising water and Grid Blackout being the only shader-reactive map waste environmental storytelling potential (`GAME-07`). | Art diorama leads; simulation-to-view binding lags (`GAME-07, 10`). |
| **12. Mission Variety** | Biomes look very different; objectives start repeating around Stage 4 (`Clear zones -> Break 2 Pylons -> Exfil`). | Structural uniformity across 10 levels causes fatigue by Dawn Citadel / Polar Crown (`GAME-20`). | Single shared overhaul progression loop (`GAME-20`). |
| **13. Emotional Stakes** | Saving survivors as `Niko & Kyrie` has strong family premise, underused because pilots have zero dialogue together (`GAME-19`). | `Hot Extraction` (`50s` sprint home) raises pulse cleanly; `Golden Hour` overlaps too often with unrelated alerts to feel personal. | Silent pilots & alert inflation (`GAME-06, 19`). |
| **14. Unexpected Events** | Swinging cranes, interceptor dives, and lightning flashes surprise delightfully on first sight (`Stage 1-3`). | Predictable timed spawn cadence (`12s` dropship, `28s` alt-weather) becomes mechanical noise (`GAME-06`). | Scripted randomness without pacing rhythm. |
| **15. Memorable Encounters** | `Stage 3 Afterlight` capacitor blackout & expanding pulse ring stand out clearly (`05-stage03`). | `Stage 7 Flood`, `Stage 2 Runaway Express`, `Stage 5 Gondola`, and `Stage 9 Borealis` miss their signature moments due to wiring gaps (`GAME-03, 07..10`). | Theatre slice architecture (`GAME-07..11`). |
| **16. Recovery & Continuation Hook** | `Rookie Auto-Guard` + cargo persistence on respawn + instant `Try Again` keep kids smiling cleanly (`8.5/10`). | Campaign transition upgrade picker pulls players forward ("try Twin Barrels on Stage 3!"), weakened on Ranks 3/Stage 10 due to `GAME-04` and premature `Storm Surge` (`GAME-14`). | Good loop cadence; weak endgame reward truth. |

### Post-Mission Continuation Verdict: *Does Night Chopper make players crave "One More Mission"?*
- **Stages 1 to 3**: **Yes** (`Strong Hook`). New biomes, Rank 1->2 tangible upgrades (Twin Barrels, Speed, Rocket Bay), and Stage 3's blackout drama reward curiosity cleanly.
- **Stages 4 to 9**: **Declining Engagement**. Repeated `Frame-1 Sling -> Zone Locks -> 2 Cyan Pylons -> Exfil` combined with unwired set-pieces (`Ember SAM`, `Opt-in Gondola`, `Phantom Flood`, `Stage 9 Trap`) creates friction and confusion rather than escalation.
- **Stage 10 & Endgame**: **Under-Delivers**. Final boss lacks 3D ground telegraphs (`GAME-15`), Rank-3 Keystones misfire (`GAME-04`), and Storm Surge was already accessible from minute 1 with unscaled enemies (`GAME-14`).
