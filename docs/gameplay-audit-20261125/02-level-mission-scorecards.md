# Deliverable 4: Individual Level & Mission Scorecards (Stages 1 to 10)

Every level in **Night Chopper: Afterlight 3D** was evaluated against live source data (`src/config.js`, `src/missions/registry.js`, `src/missions/{afterlight-slice,missions-early,missions-late}.js`, `src/mission-overhaul.js`, `src/mission-expansion.js`), real-campaign telemetry ([campaign-overhaul-sim.json](./evidence/campaign-overhaul-sim.json)), and hands-on browser playthroughs.

---

## Cross-Campaign Pacing & Experience Matrix

| Stage | Mission Name | Biome (`mapKind`) | Rescues (`Sites`) | Moving Platform | Forward Vessel / FARP | Boss (`Base HP`) | Scripted Set-Piece Status | Uniqueness (`1-10`) | Fun (`1-10`) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `01` | Harbor Lights | `harbor` | `3` (`3`) | Boat (`Tugboat`) | **Invisible** Cutter (`92,54`) + No FARP | Harbor Warden (`320`) | Blocked Hot Launch + 3.5s toast pileup; boss telegraph bypassed (`nc27`) | `6.0` | `7.2` |
| `02` | Neon Crossing | `canal` | `4` (`4`) | Train (`Skytrain`) | **Invisible** Launch (`52,0`) + No FARP | Crosswind (`400`) | Frame-1 Sling collision; train `1.45x` speed ignored | `6.5` | `6.8` |
| `03` | Afterlight | `islands` | `5` (`5`) | Convoy (`North Shore`) | **Invisible** Lifeboat (`32,-8`) + FARP | Blackout (`480`) | Best working slice (`Blackout` shader + capacitors), marred by frame-1 sling + crisis soup | `7.8` | `7.5` |
| `04` | Ember Ridge | `canyon` | `6` (`5`) | Convoy (`Ore Convoy`) | FARP only | Ridgekeeper (`560`) | Canyon SAM lock overwritten to `0` on same tick; Airplane cramped | `5.8` | `6.0` |
| `05` | Frostline | `snow` | `7` (`6`) | Train / Opt-In Gondola | **Invisible** Icebreaker Launch (`58,4`) + FARP | Whiteout (`640`) | Cable car OFF unless checkbox checked; `pendulumOffset` dead | `6.2` | `6.4` |
| `06` | Dawn Citadel | `citadel` | `8` (`6`) | Convoy (`Supply`) | FARP only | Daybreak (`720`) | Breach barricade works, but HUD getter unused; `nc27` bypasses ground telegraphs | `6.0` | `6.5` |
| `07` | Rainfall Basin | `rain` | `9` (`6`) | Loop Boat (`Delta`) | **Invisible** Rescue Barge (`-8,-14`) + FARP | Downpour (`800`) | Flood Crest locks dry 9 m roofs while 3D water stays at `-0.75 m` | `5.2` | `5.8` |
| `08` | Wildfire Reach | `wildfire` | `10` (`6`) | Convoy (`Fire Tender`) | FARP only | Firebrand (`880`) | Tender crossing works structurally; Coolant key missing on Touch/Gamepad | `6.8` | `6.6` |
| `09` | Polar Crown | `glacier` | `11` (`6`) | Train (`Arctic Train`) | FARP only | Borealis (`960`) | Broken `>27 m` EMP prompt sends player directly into `>23 m` icing + `>24 m` flak | `4.8` | `5.0` |
| `10` | Stormbreak Caldera | `volcano` | `12` (`7`) | Convoy (`Evac`) | FARP only | Tempest (`1040`) | Grand volcano biome & heat telegraphs, but `nc27` skips ground telegraphs and alert overload peaks | `6.5` | `6.9` |

*(Campaign Total: `75` rescues preserved cleanly across `10` distinct biomes.)*

---

## Stage 01: Harbor Lights (`harbor`, Boss: `Harbor Warden`)

- **Intended Player Experience**: An effortless, confidence-building *"Hot Launch"* night-harbor rescue tutorial: lift off South Quay, snatch two stranded clinic/rooftop survivors, brave a swinging harbor crane to rescue a moving tugboat, duel a searchlight gunship boss (`Harbor Warden`), and sprint to an offshore Coast Guard Cutter.
- **Actual Player Experience**: Launching Stage 1 hits a **1,349-character blocking briefing modal** (`02-stage01-briefing-gate.png`), followed inside the first 3.5 seconds of flight by a boss toast plus 3 wall-clock tutorial prompts (`0.42s`, `1.82s`, `3.52s`) overwriting each other (`evidence/campaign-overhaul-sim.json:4-24`). Once flying, the harbor lighting, swaying crane hazard, and tugboat pickup genuinely shine (`03-stage01`), though the offshore `Coast Guard Cutter` (`92, 54`) is completely invisible (`GAME-13`) and `Harbor Warden` skips 3D ground telegraph projection (`GAME-15`).
- **Unique Gameplay Identity**: First urban-harbor rescue sandbox combining a vertical rooftop winch, swinging gantry crane sweep, moving tugboat, and `Harbor Interceptor` scripted pass (`interceptor-pass.js`).
- **Objective Structure**: `Rescue 3 (Clinic 1 + Signal Roof 1 + Tugboat 1) -> Defeat Harbor Warden -> Rescue Locked Final Survivor -> 50s Hot Exfil`. Optional `Critical Evacuation` medic Mara Vale adds a fun early detour (`main.js:557`).
- **Enemy Composition**: Scripted `Harbor Interceptor`, Drones, Chaser, Shield drone (`4` base threats). Gentle and well-calibrated for newcomers.
- **Encounter Pacing (*Kishotenketsu* Audit)**:
  - *Ki (Intro)*: Rushed by overlapping 3.5s tutorial toasts + modal overload.
  - *Sho (Development)*: Smooth Clinic -> Signal Roof hover buildup.
  - *Ten (Twist)*: Swinging crane + tugboat pickup + Interceptor flyby work well!
  - *Ketsu (Conclusion)*: `Harbor Warden` duel feels tense if boss searchlight cone hits, though lacks 3D ground telegraph.
- **Environmental Interaction**: Swinging Dock Crane (`harbor-crane`, sweeps `z` corridor), low water reflections, destructible fuel tanks / relay towers (`radar`/`capacitor`).
- **Rescue Placement**: South Quay (`1`), Signal House (`1`), Harbor Tugboat (`1`). Well-spaced in an intuitive clockwise arc around the harbor.
- **Boss Design**: `Harbor Warden` (`320` HP, `nc27-boss-encounters.js`): spotlight sweep + core open states (`phase`), good beginner HP pool, suffers from `bossTelegraph = null` (`GAME-15`) and copy-pasted Zone 2/Pylon scaffolding when close to Stage 2.
- **Difficulty**: Rookie `3/10`, Pilot `4/10`, Ace `6/10`. Appropriate entry ramp.
- **Repetition**: Uses generic `Hot Extraction` + final-rescue boss lock right on Stage 1 before players even internalize base refueling.
- **Memorable Scripted / Emergent Opportunities**: Make Stage 1's opening helicopter launch direct (`autoStart`), illuminate the offshore `Coast Guard Cutter` with searchlights + deck crew + green `H`, and stage `Harbor Warden` spotlighting the Tugboat in dramatic rescue-under-fire framing.
- **Recommended Redesigns**:
  1. Remove blocking modal on first campaign boot & convert 3.5s prompt cascade to spatial milestone cues (`GAME-12`).
  2. Render visible 3D Coast Guard Cutter offshore (`GAME-13`).
  3. Enable `bossTelegraph` 3D sweep cone on Harbor Warden (`GAME-15`).

---

## Stage 02: Neon Crossing (`canal`, Boss: `Crosswind`)

- **Intended Player Experience**: A cinematic elevated-rail interception mission across neon canals: destroy a rail blockade, chase and stabilize an accelerating *Runaway Express* Skytrain before collision, weave between East/West crossing air traffic lanes, and defeat `Crosswind`.
- **Actual Player Experience**: On frame `1` (`t = 0.016s`), **`SLING POD LOADED (GENERATOR)`** hijacks the screen and overwrites the level title toast before the player touches a key (`04-stage02-frame1-sling-collision.png`). Flying to the elevated train reveals the train tracks at steady constant `6 m/s` (`sampleEvery5s` in `evidence/campaign-overhaul-sim.json:170-241`), pausing calmly at `x = 27` (`t = 35..40s`) because `slice.trainSpeedMult = 1.45` is ignored (`GAME-09`). `Canal Command Launch` (`52, 0`) has no 3D vessel model (`GAME-13`). Around `t = 20s`, `Golden Hour R01`, `Convoy Ambush`, `Radio Dispatch`, and `Crossing Traffic` begin piling up (`GAME-06`).
- **Unique Gameplay Identity**: Multi-span canal bridges + linear elevated Skytrain platform + horizontal crossing air traffic corridors (`y` lanes).
- **Objective Structure**: `Rescue 4 (1 Lockhouse, 1 Moving Skytrain, 1 Viaduct, 1 Canal Terminal) -> Rail Barricade Breach -> Crosswind + 2 Pylons -> Final Pickup -> Exfil`.
- **Enemy Composition**: Chaser, Shield, SAM (`1`), Bomber (`2`), Interceptor (`5` total). Nice step up introducing SAM missile locks (`[X]` Flares teach).
- **Encounter Pacing (*Kishotenketsu* Audit)**:
  - *Ki*: Broken immediately by Frame-1 Sling Load collision (`GAME-02`).
  - *Sho*: Crossing Canal Bridges + North/South air traffic lanes teaches lateral timing (`lowCover < 13.5m` stealth bonus works!).
  - *Ten*: Intended Skytrain `1.45x` acceleration / barricade showdown fails to materialize mechanically (`GAME-09`).
  - *Ketsu*: `Crosswind` corridor wind-gust telegraphs work nicely (`bossTelegraphActivatedAfter15sCombat: true`)!
- **Environmental Interaction**: Low-cover stealth over canal water (`< 13.5 m` drops SAM tracking), track barricade destructible, air traffic hazard lanes.
- **Rescue Placement**: Lockhouse (`1`), Skytrain (`1`), Viaduct (`1`), Terminal (`1`). Well positioned across quadrants, though Skytrain wait-at-end feels anticlimactic.
- **Boss Design**: `Crosswind` (`400` HP): wind corridor telegraph (`boss-signatures.js`) actually draws 3D danger bands and rewards Coolant/Boost positioning, though 2-pylon immunity phase interrupts flow (`GAME-15`, `GAME-20`).
- **Difficulty**: Rookie `4/10`, Pilot `5.5/10`, Ace `7/10`.
- **Repetition**: First appearance of Frame-1 Sling Load + Zone Lock + Escort Ambush + Pylons stacking simultaneously.
- **Memorable Scripted / Emergent Opportunities**: Wire `trainSpeedMult = 1.45` to real train travel speed (`GAME-09`), add blazing brake sparks + warning klaxon as the Skytrain approaches the East barricade, and convert Stage 2 into a "Stop the Barricade -> Save the Train -> Down Crosswind" dramatic race (*Rescue-First template*).
- **Recommended Redesigns**: Fix `GAME-02`, `GAME-09`, `GAME-13`, and throttle side crisis overlap (`GAME-06`).

---

## Stage 03: Afterlight (`islands`, Boss: `Blackout`)

- **Intended Player Experience**: Moody offshore power-grid rescue across illuminated island domes: the city grid collapses into darkness (`Blackout`), forcing players to either use `NVG [N]` / restore Island Capacitors or guide survivors stealthily toward the offshore `Lifeboat Station`.
- **Actual Player Experience**: **Stage 03 (`Afterlight`) is the strongest implemented mission slice in v7.0.0**, aside from inheriting Frame-1 Sling-Load (`05-stage03-blackout-nvg.png`: `SLING POD LOADED` visible at takeoff) and an invisible offshore `Afterlight Lifeboat Cutter` (`GAME-13`). The `Grid Blackout` lighting dim (`view.setGridBlackout`), capacitor restoration (`afterlightPowerRestored`), NVG visor (`NVG ON [N]`), and `blackoutRing` expanding EMP shockwave (`blackout-ring.js` + `drawBlackoutCue` in `main.js:1638`) work together cohesively and reward tactical awareness!
- **Unique Gameplay Identity**: Darkness & power-restoration warfare: balancing thermal/NVG visibility, capacitor defense, searchlight evasion, and expanding ring EMP pulses.
- **Objective Structure**: `Rescue 5 (Convoy 1 + Watchtower 1 + East Beacon 1 + Generating Deck 1 + Lifeboat Pier 1) -> Capacitor Blackout Surge -> Defeat Blackout -> Final Extraction`.
- **Enemy Composition**: `6` base patrols including Jammer introduction/emphasis + Searchlights + Convoy escort ambush (`escortDefense`).
- **Encounter Pacing (*Kishotenketsu* Audit)**:
  - *Ki*: Frame-1 sling collision spoils opening title, then Convoy interception kicks off nicely.
  - *Sho*: Island-hopping through storm cells teaches weather dodging.
  - *Ten*: Grid drops dark (`afterlight-slice.js`) and Capacitor objectives light up genuinely shifting mood & visibility!
  - *Ketsu*: `Blackout` boss expanding EMP ring (`advanceBlackoutRing`) + radar jam + capacitor weakens boss creates authentic Stage 3 climax!
- **Environmental Interaction**: High synergy: functional `uGridBlackout` shader modulation, Capacitor power restoration nodes, Island storm cells (`wind: 3.5`), offshore Lifeboat distance math (lacks 3D vessel!).
- **Rescue Placement**: `5` sites nicely distributed across outer islands (`1` moving shore convoy + `4` island decks).
- **Boss Design**: `Blackout` (`480` HP): arguably the best mid-early boss due to custom `blackoutRing` ring-jump/flare dodge + Capacitor synergy (`capacitorWeakenedBoss`), though still saddles players with generic Pylons.
- **Difficulty**: Rookie `5/10`, Pilot `6.5/10`, Ace `7.5/10`.
- **Repetition**: Frame-1 Sling Pod + mid-map Escort + Golden Hour still stack onto `Grid Blackout`.
- **Memorable Scripted / Emergent Opportunities**: Restore power dynamically illuminating island floodlights on Lifeboat Cutter when rescued; let Kyrie/Niko comment over dark radio during Blackout blackout surge (`GAME-19`).
- **Recommended Redesigns**: Fix `GAME-02`, `GAME-13`, and remove redundant `2-Pylon` immunity so `Blackout`'s own Capacitor mechanic serves as the shield break (`GAME-20`).

---

## Stage 04: Ember Ridge (`canyon`, Boss: `Ridgekeeper`)

- **Intended Player Experience**: Canyon-hugging *"Top Gun" ravine flight*: stay below `22 m` copper canyon walls to evade deadly top-side Radar SAM locks (`canyonRadarLock`), weave beneath swinging quarry cranes and air traffic, escort a dusty Ore Convoy, and topple `Ridgekeeper`.
- **Actual Player Experience**: Flying high (`y = 24-25 m`) inside the canyon triggers zero HUD SAM lock (`game.samLock` stays **`0.000`** every frame because `updateEnemies()` overwrites `earlySlice.radarLockProgress` 6 lines later on every tick: `evidence/campaign-overhaul-sim.json:244-319`). Fixed-wing Airplane mode (`06-stage04-airplane-ember-ridge.png`) hits the `220 m` canyon perimeter every few seconds because `computeArenaSoftBank` is dead code (`GAME-18`). The map's actual threat ends up feeling like generic drone/bomber skirmishes plus a copy-pasted FARP capture (`farpPad`).
- **Unique Gameplay Identity**: Low-altitude copper canyon ravine cover vs high-altitude SAM ceiling (`< 22 m` stealth vs `> 22 m` lock).
- **Objective Structure**: `Rescue 6 across 5 shelters (Ore Convoy 1, West Outpost 1, Copper Ridge 2, East Terrace 1, South Camp 1) -> Ridgekeeper + 2 Pylons -> Final Evac`. Introduces first multi-evacuee (`2`) shelter!
- **Enemy Composition**: `7` enemies + FARP guards (`Flak/SAM + Chaser`) + `Sling` + `Escort`. Enemy density ramps sharply if player doesn't clear FARP/Jammers early.
- **Encounter Pacing (*Kishotenketsu* Audit)**:
  - *Ki*: Introduces `Copper Ridge` (`2` evacuees) partial boarding concept cleanly.
  - *Sho*: Quarry cargo crane + ravine air traffic bisect the center cleanly.
  - *Ten*: Signature **Canyon SAM Ceiling** twist is completely dead in player feedback due to `GAME-08`!
  - *Ketsu*: `Ridgekeeper` boss fight feels very similar to `Crosswind` with added thermal/crossfire telegraphs.
- **Environmental Interaction**: Deep `-14.9 m` canyon terrain floor (`altitude.js:15`), `lowCover` below `11.5 m`, quarry crane, broken `canyonRadarLock`, non-signaled Radar destructible synergy.
- **Rescue Placement**: Well placed (`5` sites holding `6` people), forcing one full cabin trip or two rapid drops (`Copper Ridge` holds `2`!).
- **Boss Design**: `Ridgekeeper` (`560` HP): seismic/ground telegraph works (`bossTelegraphActivatedAfter15sCombat: true`), but sits over tall canyon ridges where elevation parallax hurts mouse aiming (`GAME-17`).
- **Difficulty**: Rookie `5/10`, Pilot `6.5/10`, Ace `8/10`.
- **Repetition**: First mission where `Zone Lock + FARP + Frame-1 Sling + Convoy Ambush + 2 Pylons` feels noticeably formulaic.
- **Memorable Scripted / Emergent Opportunities**: Fix `GAME-08` immediately (`Math.max(maxSamLock, slice.radarLockProgress)`) and turn radar tower destruction into a triumphant **"CANYON AIRSPACE CLEARED - CLIMB FREELY!"** fanfare, paired with low-pass Airplane touch-and-go Skyhook passes (`GAME-18`).
- **Recommended Redesigns**: Fix `GAME-08`, `GAME-18`, wire `getEarlyMissionHudState` ceiling bar (`GAME-11`), and swap generic 2-pylon boss break for Ridgekeeper Seismic Turrets.

---

## Stage 05: Frostline (`snow`, Boss: `Whiteout`)

- **Intended Player Experience**: Treacherous alpine fjord rescue balancing a swaying suspended cable-car gondola across glacier cliffs (`FROSTLINE_CAR`), blinding whiteout gust cells, rotor icing (`[V]` Coolant purge), and ice gunship `Whiteout`.
- **Actual Player Experience**: Unless a player actively notices and checks `#cable-route` (`checkbox`, `unchecked` by default!) buried inside the Stage 5 briefing modal (`src/main.js:417, 442`), **the signature cable gondola never spawns at all** (`campaign-overhaul-sim.json`: `defaultGondolaActive: false`)! Even when opted in, `missions-early.js:359` `pendulumOffset` and `windForce` are never read by physics (`GAME-10`). Meanwhile, Mobile/Gamepad players facing `Whiteout`'s `>23 m` wing icing **cannot press Coolant `[V]`** (`GAME-05`) and the offshore `Fjord Icebreaker Launch` (`58, 4`) is invisible (`GAME-13`).
- **Unique Gameplay Identity**: First snowy biome introducing wing icing (`icing`), cryogenic barrels (`cryo`), and suspended vertical cable gondola rescue.
- **Objective Structure**: `Rescue 7 across 6 sites (Stations + Research Train + North Ridge 2 + [Optional Gondola]) -> Whiteout + Pylons -> Final Pickup -> Exfil`.
- **Enemy Composition**: `8` enemies + Cryo barrels + Flak (`flakCeiling = 24m`) + FARP guards (`Flak + Chaser`).
- **Encounter Pacing (*Kishotenketsu* Audit)**:
  - *Ki*: Snowfall particles + blue ice fjord atmosphere set a great mood immediately.
  - *Sho*: Visiting `North Ridge` (`2` evacuees) + `Fjord Research Train` teaches moving multi-deck navigation.
  - *Ten*: The advertised Gondola twist is missing by default (`GAME-10`)!
  - *Ketsu*: `Whiteout` Phase 2 introduces `>23 m` freezing (`mission-expansion.js:614`), teaching Coolant `[V]` cleanly *if* on desktop keyboard (`GAME-05`).
- **Environmental Interaction**: Frozen lagoon slab (`terrainHeight` = lagoon floor), `Whiteout` blizzard gust rings, `cryo` barrels, broken `pendulumOffset` cable dynamics, invisible forward vessel.
- **Rescue Placement**: `7` survivors over `6` sites; clean spread, though `Fjord Train` (`x = 6`) crosses vertically near center air traffic (`x = -19`).
- **Boss Design**: `Whiteout` (`640` HP): cryogenic sweep telegraphs (`bossTelegraph: true`) + Phase 2 high-altitude icing (`>23 m`) makes altitude & Coolant central!
- **Difficulty**: Rookie `5.5/10`, Pilot `7/10`, Ace `8.5/10` (unfair on Touch/Gamepad due to missing Coolant button).
- **Repetition**: Shares icy train + snow storm profile closely with Stage 9 (`Polar Crown`), blurring identity unless Stage 5 owns *the Gondola Gorge*.
- **Memorable Scripted / Emergent Opportunities**: Make the Cable Gondola mandatory by default with swinging 3D tower pylons, and add an emergency thaw flare mechanic when rescuing frostbitten engineers.
- **Recommended Redesigns**: Fix `GAME-10`, `GAME-05`, `GAME-13`, and differentiate Stage 5's vertical cliff cable car clearly from Stage 9's flat ice-shelf convoy.

---

## Stage 06: Dawn Citadel (`citadel`, Boss: `Daybreak`)

- **Intended Player Experience**: Golden-hour fortress assault: breach an outer fortified barricade, pierce radial avenues guarded by heavy shields/cap-boosted drones, destroy outer Shield Capacitors to weaken the inner bastion, and confront `Daybreak` over the Inner Keep Heliport.
- **Actual Player Experience**: Geometrically distinct dawn-lit fortress walls look great, and destroying the `barricade` triggers `missions-late.js` `breachGateOpen` (`armorPylonsRestored`). However, `getLateMissionHudState` is dead (`0` callers in `main.js`, `GAME-11`), leaving `GATE SEALED` / `Pylon Restore` timers invisible on HUD; `Daybreak` runs `nc27-boss-encounters.js` (`usesNc27Encounter: true`), bypassing 3D ground danger polygons (`bossTelegraph = null`, `GAME-15`), and Frame-1 Sling + FARP + Escort + Armor-Restoring Pylons feel heavily stacked (`GAME-06`).
- **Unique Gameplay Identity**: Stepped fortified radial island with physical Inner Keep walls, gate barricade breach, and capacitor-powered shields.
- **Objective Structure**: `Rescue 8 across 6 sites (West Gatehouse 1, North Bastion 2, East Rampart 2, South Terrace 1, Supply Convoy 1, Inner Keep 1) -> Breach Gate -> Daybreak (restoring armor pylons!) -> Exfil`.
- **Enemy Composition**: `9` threats (`bomber`, `sam`, `flak`, `shield`, `interceptor`) + FARP guards + Pylon Restores (`missions-late.js:979`).
- **Encounter Pacing (*Kishotenketsu* Audit)**:
  - *Ki*: Warm dawn palette immediately resets visual tone after Frostline's cold blue.
  - *Sho*: Outer gatehouse -> Bastion (`2`) -> Rampart (`2`) + Citadel cargo/traffic/storm 3-hazard mix raises spatial pressure.
  - *Ten*: Inner Bastion Gate breach & capacitor-shield link feel tactical once spotted, though under-signaled without HUD card (`GAME-11`).
  - *Ketsu*: `Daybreak` (`720` HP) suffers from restoring pylons *plus* generic overhaul pylons *plus* no 3D ground telegraph (`GAME-15`).
- **Environmental Interaction**: Tall radial citadel blocks (`obstacle` collisions + low cover stealth corridors), Gate Cargo Crane + Citadel Air Traffic + Dawn Storm Cell (`3` simultaneous map hazards).
- **Rescue Placement**: `8` survivors across `6` shelters (`4-6` cabin seats force 2 clean trips!).
- **Boss Design**: `Daybreak` (`720` HP): clean `nc27` Core Open phase logic, undermined by missing 3D ground telegraph shapes and pylon fatigue.
- **Difficulty**: Rookie `6/10`, Pilot `7.5/10`, Ace `8.5/10`.
- **Repetition**: Heavily overlaps Stage 2-4 overhaul loops (`Frame-1 Sling`, `Zone Locks`, `2-Pylons`, `Exfil`).
- **Memorable Scripted / Emergent Opportunities**: Make Stage 6 a crisp 2-stage siege: break outer East/West Power Capacitors to visibly lower laser/steel fortress gates around Inner Keep, then face `Daybreak` inside the sunlit courtyard without repeating roaming pylons.
- **Recommended Redesigns**: Fix `GAME-11`, `GAME-15`, `GAME-06`, and remove redundant double pylon restoration overlap between `missions-late.js` and `mission-overhaul.js`.

---

## Stage 07: Rainfall Basin (`rain`, Boss: `Downpour`)

- **Intended Player Experience**: Urgent monsoon disaster evacuation across submerged hydro works: watch rising floodwater climb floor by floor, race to evacuate low `8-9 m` roofs before they submerge, blow open the Spillway Floodgate to drain the basin, and take out `Downpour` alongside an offshore `Delta Rescue Boat` and `Basin Rescue Barge`.
- **Actual Player Experience**: **Largest gap between brilliant concept and live delivery (`5.2/10`)**. As verified in `evidence/campaign-overhaul-sim.json` and `07-stage07-rainfall-basin.png`, `missions-late.js` advances `floodCrestY` up to `9.5 m` and marks low `8-9 m` shelters as `SUBMERGED LZ` (`unrescuable` until Floodgate breaks), **while rendered 3D water in `view.js` stays completely frozen down at `y = -0.75 m`**, HUD Flood Crest gauge is invisible (`GAME-11`), and the `Basin Rescue Barge` (`-8, -14`) does not exist visually (`GAME-13`)! Players hover over totally dry concrete rooftops wondering why the game refuses to lower the winch.
- **Unique Gameplay Identity**: Dynamic flood level changing accessible rooftops over time, mitigated by destroying a Floodgate destructible to drain the sector.
- **Objective Structure**: `Rescue 9 across 6 sites (incl. Central Lockhouse y=8, NW Floodgate y=9, loop Delta Rescue Boat y=2.3) -> Flood Surge / Floodgate Breach -> Downpour -> Final Evac`.
- **Enemy Composition**: `10` threats + Delta Storm Cell + Basin Air Traffic + FARP + Boat Escort Raiders (`escortDefense`).
- **Encounter Pacing (*Kishotenketsu* Audit)**:
  - *Ki*: Heavy rain streaks look atmospheric (`07-stage07`).
  - *Sho*: Looping Delta Boat is a great mobile rescue platform (`loop: true`, `4`-corner patrol!).
  - *Ten*: Rising Flood Crest (`SUBMERGED LZ`) feels frustrating & broken without rising 3D water (`GAME-07`) or Flood HUD meter (`GAME-11`).
  - *Ketsu*: `Downpour` (`800` HP) ground thunder telegraphs work cleanly (`bossTelegraph: true`), though water-dousing counterplay isn't obvious.
- **Environmental Interaction**: Monsoon rain, lightning storm cells, low-cover bonus `< 13.5 m`, broken Flood Y animation.
- **Rescue Placement**: `9` evacuees (`2+2+1+1+2+1`), creating strong multi-trip triage pressure once floodwater visibly rises!
- **Boss Design**: `Downpour` (`800` HP): strong storm ground-telegraph danger zones (`boss-signatures.js`) and Coolant stagger interaction (broken for Touch/Gamepad due to `GAME-05`).
- **Difficulty**: Rookie `6.5/10`, Pilot `8/10`, Ace `9/10` (artificial difficulty spikes from invisible Flood locks).
- **Repetition**: Still forces Pylon immunity + Frame-1 Sling + Convoy Ambush on top of Flood Surge.
- **Memorable Scripted / Emergent Opportunities**: Raising translucent 3D floodwater with lapping rooftop foam and warning sirens turns Stage 7 instantly into a campaign highlight (*"Save Central Lockhouse BEFORE the surge hits 8 m!"*).
- **Recommended Redesigns**: Fix `GAME-07` (`view.waterMesh.position.y = floodCrestY`), `GAME-11`, `GAME-13`, and let `Downpour` spawn cleanly once Floodgate breaks (retiring generic Relay Pylons on Stage 7).

---

## Stage 08: Wildfire Reach (`wildfire`, Boss: `Firebrand`)

- **Intended Player Experience**: Heroic aerial firefighting & forest evacuation: escort the East-Road Fire Tender (`wildfire-tender-crossing.js`) across burning timber trails, deploy Coolant `[V]` to save overheating lookout towers before `firebreakStates` timers burn down, surf rising thermal updrafts for free boost energy, and douse `Firebrand`.
- **Actual Player Experience**: Conceptually rich and thermally distinct (`0.55` embers, warm orange haze, functional tender crossing + thermal updraft boost regen at `game.js:1761-1769`!). However, `Firebreak` timers run in parallel with `Golden Hour`, `Sling Load (Retardant)`, `Escort Ambush`, `Radio Orders`, `FARP Guards`, and `Alt-Weather Shift` (`low_haze` vs fire rings), creating extreme alert noise (`GAME-06`), `getLateMissionHudState` Tender `%` card is absent (`GAME-11`), and Mobile/Gamepad players lack **any Coolant `[V]` input (`GAME-05`)** on the single stage designed around Coolant!
- **Unique Gameplay Identity**: Active wildfire suppression (`[V]` Coolant extinguishes firebreaks + staggers `Firebrand`), moving Fire Tender escort unlocking a shielded refuge, and thermal energy updrafts.
- **Objective Structure**: `Rescue 10 across 6 shelters (Timber/Lookout Towers holding 2 each + East-Road Tender) -> Escort Tender & Cool Firebreaks -> Firebrand -> Final Rescue -> Exfil`.
- **Enemy Composition**: `11` enemies + FARP + Firebreak defense + `Firebrand` (`880` HP).
- **Encounter Pacing (*Kishotenketsu* Audit)**:
  - *Ki*: Frame-1 `Retardant` Sling hijack steals focus from the crucial instruction to escort the East-Road Tender early.
  - *Sho*: Escorting the moving Fire Tender + surfing thermal updrafts near active fire rings feels genuinely unique (`risk/reward` for energy regen).
  - *Ten*: Juggling `firebreakStates` countdowns (`FIREBREAK R01`) simultaneously with Golden Hour + Escort Raiders overwhelms attention (`GAME-06`).
  - *Ketsu*: `Firebrand` (`880` HP) ground heat rings (`bossTelegraph: true`) + Coolant douse vulnerability is very thematic when inputs exist (`GAME-05`).
- **Environmental Interaction**: Thermal updraft boost charge (`game.js:1765`), radial thermal outflow wind (`417`), firebreak timers, Coolant `[V]` synergy.
- **Rescue Placement**: `10` survivors grouped sensibly in `2`-person lookout towers + Tender (`1`), promoting 2-stop full-cabin runs (`4` or `5` seats).
- **Boss Design**: `Firebrand` (`880` HP): heat burst telegraphs + Coolant stagger (`applyCoolantExpansion` in `mission-expansion.js`) work mechanically, making `GAME-05` critical to fix.
- **Difficulty**: Rookie `6.5/10`, Pilot `8/10`, Ace `9/10`.
- **Repetition**: `Sling Retardant` feels redundant alongside `Coolant [V]` and `Fire Tender`.
- **Memorable Scripted / Emergent Opportunities**: Unify Tender + Retardant drop (`Slung Retardant Tanker`) into one clear *Escort & Firebreak* Sortie Director arc with dynamic smoke clearing when firebreaks cool.
- **Recommended Redesigns**: Fix `GAME-05`, `GAME-06`, `GAME-11`, and merge `sling` + `tender` into a cohesive wildfire narrative.

---

## Stage 09: Polar Crown (`glacier`, Boss: `Borealis`)

- **Intended Player Experience**: Extreme high-arctic endurance sortie across deep ice shelves and an Icebreaker Convoy: protect the Arctic Research Train convoy, balance wing icing (`[V]` Coolant), dodge blizzard cells, and counter `Borealis`'s rhythmic high-voltage EMP storm waves.
- **Actual Player Experience**: **Most broken rule-conflict in the campaign (`4.8/10`, `GAME-03`)**. In Borealis Phase 2+, `missions-late.js:735` explicitly instructs the player: **`BOREALIS EMP WAVE CHARGING - SHIELD [Q], FLARE [X], OR CLIMB >27 M`**. Yet above `23 m`, `mission-expansion.js:614` freezes player wings (`0.51` icing in 6s in `evidence/supplement-sim.json`), AND above `24 m`, `game.js:990` fires `HIGH-ALT FLAK BURST` (`4` bursts in 6s, killing an unprotected Pilot twice in `campaign-overhaul-sim.json`!). Meanwhile, Stage 9 also dumps Frame-1 Cryo Sling (`08-stage09-polar-crown-ace.png`), hides Icebreaker Integrity % (`GAME-11`), and blocks Coolant on Touch/Gamepad (`GAME-05`).
- **Unique Gameplay Identity**: Harsh arctic endurance (heavy snowfall `0.75`, Icebreaker integrity bar, periodic boss EMP pulses).
- **Objective Structure**: `Rescue 11 across 6 shelters (five 2-person ice bases + Arctic Research Train 1) -> Protect Convoy -> Borealis + EMP Waves + Pylons -> Final Pickup -> Exfil`.
- **Enemy Composition**: `12` enemies (`flak`, `sam`, `bomber`, `jammer`, `shield`, `interceptor`) + FARP + Icebreaker Raiders.
- **Encounter Pacing (*Kishotenketsu* Audit)**:
  - *Ki*: Visually crisp snow shelves and lagoon (`08-stage09`), immediately undercut by Frame-1 Cryo Sling toast.
  - *Sho*: `11` rescues in 2-person clusters keep cabin logistics brisk.
  - *Ten*: Borealis EMP wave arrives as a climax twist, only to **betray the player with lethal flak + icing when climbing >27 m** (`GAME-03`)!
  - *Ketsu*: Becomes a war of attrition on Ace (`maxHp` + 2-pylon immunity + flak + EMP) rather than skillful dodging.
- **Environmental Interaction**: Frozen lagoon deck, blizzard gust rings, Cryo barrels, contradictory ceiling hazards (`>23m` icing vs `>24m` flak vs `>27m` EMP dodge).
- **Rescue Placement**: `11` evacuees (`2x5 + 1` train) well spread, though shares train concept with Stage 2 and Stage 5.
- **Boss Design**: `Borealis` (`960` HP): great 3-counter design on paper (`Shield`, `Flare`, `Altitude` -> `+150` bonus) completely undermined by `GAME-03` and `GAME-05`.
- **Difficulty**: Rookie `7/10`, Pilot `8.5/10`, Ace `9.5/10` (unfair spike on Phase 2 climb).
- **Repetition**: Third snow/rail map (`Stage 2 Train`, `Stage 5 Train + Snow`, `Stage 9 Train + Snow`).
- **Memorable Scripted / Emergent Opportunities**: Fix `GAME-03` by changing Borealis EMP counter-altitude to **low lagoon hug (`< 13 m` under ice-shelf shelter)** OR cleanly muting flak/icing during EMP wave windows, plus visibly arcing aurora lightning before pulse detonation.
- **Recommended Redesigns**: Fix `GAME-03`, `GAME-05`, `GAME-11`, `GAME-06`, and turn Stage 9's Icebreaker Convoy HUD into the centerpiece mechanic.

---

## Stage 10: Stormbreak Caldera (`volcano`, Boss: `Tempest`)

- **Intended Player Experience**: An epic all-biome synthesis finale inside an erupting volcanic caldera: navigate basalt ridges, lava vents, volcanic thermals, and ash storm cells to evacuate 12 desperate caldera researchers (`7` shelters incl. `3` at `Caldera Intake Core`), break `Tempest`'s multi-phase storm/thermal assault, and trigger Campaign Victory + unlock Storm Surge NG+.
- **Actual Player Experience**: Visually striking (`09-stage10-stormbreak-caldera.png`: ominous caldera sky, glowing intake core, thermal/ash variety, `12` evacuees pacing well up to `Caldera Intake Core`'s `3`-person hoist!). However, as a finale it suffers from three structural letdowns: (1) `Tempest` (`1,040` HP) runs `nc27-boss-encounters.js`, **skipping 3D ground telegraph shapes** (`GAME-15`), (2) `getLateMissionHudState` `CALDERA PHASE` telemetry is never shown (`GAME-11`), (3) Frame-1 Sling + `3` active map hazards + `Dropship` + `Alt-Weather Shift` + `Radio` creates maximum visual/toast fatigue (`GAME-06`), and beating Stage 10 unlocks a `Storm Surge` NG+ mode that was **already unlocked at Stage 1 with dead HP multipliers** (`GAME-14`)!
- **Unique Gameplay Identity**: All-biome final test combining volcanic `fire` thermals, `ash` storm cells, a `3`-survivor `Caldera Intake Core`, and `Tempest`.
- **Objective Structure**: `Rescue 12 across 7 shelters -> Tempest (spawns at 11/12 rescued!) -> Break Hardpoints/Pylons -> Final Evacuation -> Exfil`.
- **Enemy Composition**: `13` heavy enemies + Volcanic hazards (`3` overlapping map hazards: `caldera-fire`, `caldera-vent`, `caldera-storm`) + FARP + Twin Escorts.
- **Encounter Pacing (*Kishotenketsu* Audit)**:
  - *Ki*: Strong moody caldera vista (`09-stage10`); let down by same Stage 2-9 Frame-1 Retardant Sling interruption.
  - *Sho*: `3`-person `Caldera Intake Core` hoist builds satisfying tension around crater thermals (`p.energy` refill from heat rims is subtle skill expression!).
  - *Ten*: `Tempest` spawns at `11/12` rescues (`game.js:1716`), creating a focused climax timing.
  - *Ketsu*: Missing 3D ground telegraphs on `Tempest` (`GAME-15`) and a modest victory reward modal (`GAME-14`, `GAME-24`) under-deliver after 10 stages.
- **Environmental Interaction**: Lava crater thermals (`energy` charge), volcanic ash cloud, `barricade` + `radar` + `capacitor` props.
- **Rescue Placement**: `12` evacuees (`2+2+2+3+1+1+1`) across `7` shelters; strong multi-trip cabin cadence cleanly showcasing `Evac Bulkhead` (`5-6` seats) once `GAME-04` is fixed!
- **Boss Design**: `Tempest` (`1,040` HP, `nc27-boss-encounters.js`): `Core Open` damage burst works, but lacks unique multi-stage spectacle compared to `Blackout` or `Borealis` and projects zero 3D ground telegraphs (`GAME-15`).
- **Difficulty**: Rookie `7/10`, Pilot `8.5/10`, Ace `9.5/10`.
- **Repetition**: Final Exfil repeats standard `50s` sprint to Base (`farpPad` locked during `hotExtractionActive`), whereas a collapsing crater escape run should feel unforgettable!
- **Memorable Scripted / Emergent Opportunities**: Give `Tempest` full 3D ground telegraphs cycling Fire + Lightning + Wind bursts (`GAME-15`), showcase Niko & Kyrie flying wing-to-wing through a dramatic collapsing-caldera `Hot Extraction` corridor with erupting magma geysers, and gate true NG+ `Storm Surge` behind Stage 10 Victory (`GAME-14`).
- **Recommended Redesigns**: Fix `GAME-02`, `GAME-04`, `GAME-06`, `GAME-11`, `GAME-14`, `GAME-15`, and add bespoke Stage 10 victory debrief + Hangar Ace Gold celebration (`GAME-24`).
