# Night Chopper: Afterlight 3D

A browser rescue-action game built for Niko and Kyrie. The original Night Chopper concept is rebuilt as a modular 3D game with original procedural environments, two aircraft, synthesized sound, and a ten-level campaign with 75 survivors. The route crosses rain, wildfire, heavy snow and a volcanic caldera. Every map has a named boss guarding the final rescue.

Version 6 refines the web game with clearer Continue behavior, recoverable browser saves and portable backups, personal flight records, contextual guidance, larger phone controls, adaptive graphics settings, and aircraft airflow effects. The ten-level campaign and its final ending remain intact.

## Play

Choose Niko / Sunbird or Kyrie / Bluejay, a helicopter or airplane, and Rookie, Pilot, or Ace. In the helicopter, fly above a green beacon and release movement to lower the rescue winch. Above a moving rescue vehicle, winch assist matches its speed. In the airplane, bank through a green skyhook ring without stopping; rings follow their moving passengers.

**Defeat the map’s boss to unlock the final survivor, then make that pickup to complete the level.** The boss HUD names the gunship and shows its inbound countdown or health. An amber lock marks the final rescue until the boss falls; it then turns green for a normal winch or skyhook pickup. Base visits remain optional.

After each of the first nine levels, the next level starts automatically after seven seconds in the same aircraft and difficulty, fully repaired and rearmed. A free upgrade is selected by default, starting with armor while it is available. Choose another upgrade, fly immediately, or hold the countdown to take a break. Once all four systems reach their two-level upgrade caps, the results screen shows **Fully upgraded** and both automatic and manual takeoff still work.

**Optional rescue contracts pay +300 once per flight.** Check the offer in the briefing or on the next-level countdown to accept. Leave it unchecked to skip. Odd-numbered levels offer Clean pair. Pick up two survivors in succession without taking hull damage between them. Even-numbered levels offer Precision pickup on a supported moving route. Use the helicopter winch or airplane skyhook to earn the normal perfect pickup. A route without an eligible moving pickup falls back to Clean pair.

An accepted contract appears in the flight HUD. The debrief shows the outcome and points earned. Each rescue still earns 700, a perfect pickup adds 250, and enemy combos score separately. Completing the mission earns progression and an available upgrade with any contract outcome. Pause preserves contract progress. Retry and Continue start a fresh offer with that mission’s entry loadout.

**The campaign ends after level 10, Stormbreak Caldera.** Its victory screen celebrates all **75 campaign survivors**, with current-run totals and the final map’s 12 rescues shown separately. There is no level 11 or automatic replay. Return to the hangar or choose **Replay from level 1** when ready.

| Level | Map | Survivors | Required boss | Environment and challenge |
| --- | --- | --- | --- | --- |
| 1 | Harbor Lights | 3 | Harbor Warden | Dock rooftops and a moving rescue boat; swinging crane cargo. |
| 2 | Neon Crossing | 4 | Crosswind | Canal banks and an elevated rescue train; crossing air traffic. |
| 3 | Afterlight | 5 | Blackout | Island outposts and a truck convoy; storm cells, lightning and wind. |
| 4 | Ember Ridge | 6 | Ridgekeeper | Copper terraces, dry ravines and an industrial convoy; quarry cargo and crossing aircraft. |
| 5 | Frostline | 7 | Whiteout | Falling snow, research stations and a north–south train over an ice fjord; gusts and air traffic. |
| 6 | Dawn Citadel | 8 | Daybreak | A fortified island, stepped rooftops and a convoy; cargo, traffic and storms. |
| 7 | Rainfall Basin | 9 | Downpour | Rain-soaked factories, flood channels and a rescue boat; storm cells and crossing aircraft. |
| 8 | Wildfire Reach | 10 | Firebrand | Charred forest, cinder terraces and a convoy; warned fire and thermal bursts. |
| 9 | Polar Crown | 11 | Borealis | Heavy snow, research outposts and an arctic train; blizzard gusts above the ice shelves. |
| 10 | Stormbreak Caldera | 12 | Tempest | Basalt, glowing lava channels, ash and a convoy; heat bursts and an ash storm cell. |

Enemy health increases by 12% of its initial value per level, damage by 10%, and firing intervals shorten by dividing the starting interval by `1 + 0.1 × stage`. The selected difficulty still applies. Both aircraft follow this progression.

## New challenges

Environmental hazards show a marked warning before becoming dangerous. The HUD counts down the warning and shows **NOW** while a hazard is active. Rookie gives more warning time and lower pressure. Home and active rescue beacons have protected space from environmental damage and wind, so cargo, traffic, and weather cannot make a pickup impossible. Bombers separately mark a danger circle before their attack lands: move out of the circle or use the emergency shield.

Snow, rain, drifting embers and ash give the later maps distinct weather. Blizzard gusts and fire cells use marked warning rings: leave them before the gust or thermal burst. The shield blocks a fire burst’s damage; its outward wind still requires steering. Snow gust warnings use wind ambience rather than a thunder cue.

Moving passengers never expire or leave the map. Boats follow a loop; the train and convoy repeat their routes. A clean moving pickup earns a **+250 perfect rescue bonus**, a distinct sound, and celebratory feedback. Their vehicles, passengers, green beacons, skyhook rings, radar markers, and labels follow the same simulation coordinates. Pausing freezes the moving rescue and hazard simulation.

| Enemy | Read the situation | Response |
| --- | --- | --- |
| Chaser | Fast, narrow red craft that leads your movement | Keep moving, turn, and use boost to create space |
| Shield escort | Blue forward shield protecting nearby squadmates | Attack from a flank or during its recharge; frontal hits still do reduced damage |
| Bomber | Broad amber craft and a marked blast circle | Leave the circle before the countdown ends |

Each map requires its named boss to be defeated. Other patrols can remain in the air when the final survivor is rescued. Early bosses have less health; later maps bring stronger gunships and heavier squadrons.

| Control | Action |
| --- | --- |
| WASD / arrow keys — helicopter | Move in any direction; release to hover |
| A / D or left / right — airplane | Bank and turn |
| W / S or up / down — airplane | Speed up / slow down; forward flight continues |
| R / F — both aircraft | Hold to climb or descend. Release to level off at the new altitude. |
| Mouse | Aim; airplane fire stays within ±31.5° of its nose |
| Left mouse button | Hold to fire |
| Space | Fire with automatic targeting |
| E / right mouse button | Guided rocket |
| Shift | Boost |
| Q | Emergency shield |
| Escape / P | Pause |
| M | Mute / unmute |

Touch controls are available on touch-first devices. The left stick flies the helicopter or banks and changes the airplane's speed. Hold UP or DOWN to change altitude independently of the stick. Hold FIRE for assisted shots, hold BOOST to accelerate, and tap ROCKET or SHIELD. The stick has a 12% dead zone and gradual response to make small adjustments easier. Shield cooldown and boost charge are visible on the buttons. Flight School and briefings switch to the current input mode, and moving a mouse restores keyboard/mouse help.

Phone controls and menus account for display cutouts and the home indicator. Touch actions have larger hit areas, dialogs remain scrollable, and landscape puts the boss and hazard warning on separate sides of the HUD. Portrait play remains available with a nonblocking suggestion to rotate for a wider view. The top-right fullscreen control expands the game when supported.

Optional **Flight guidance** gives a short next action for first-flight controls, low hull, empty rockets, moving rescues, and the locked final survivor. Urgent hazard warnings and active pickup feedback take priority. Turn guidance off in Settings when it is no longer needed.

The first launch gesture unlocks audio. Sound effects and music can be controlled in Settings. Airplane mode has its own propeller and wind timbre, with warning signals, perfect-rescue tones, shield-impact feedback, and low rolling thunder. Quiet procedural ambience adds rain hiss, soft snowy wind, ember crackle and low ash-filled gusts. Weather follows the mission during flight and fades out in briefings, results and the hangar; pause, hidden tabs and mute silence it. Turning the soundtrack off leaves weather effects available. No external audio assets are loaded. Reduce motion keeps the camera steady and softens warning and weather effects.

## Progress and backups

Completed levels, medals, personal best times, perfect rescues, and upgrade loadouts are saved separately for each aircraft/difficulty combination. The hangar remembers that mode's current level. **Continue starts the mission fresh with saved upgrades**; it does not restore an aircraft halfway through a flight. Completed maps stay cleared. When previewing another map, a separate Continue action returns to the saved campaign. Maps can be previewed before unlocking them; flying them requires completing the preceding level.

The route shows cleared maps and earned wings out of 30. Briefings and map previews show the best saved medal, score, and time, or the goal for gold: finish in under 3:10 with less than 45 damage. Every completed mission earns wings, and replaying can improve the personal record.

Browser storage keeps a primary save and a recovery copy. The menu reports recovered or unavailable storage rather than silently promising that progress was saved. **Back up progress** in Settings downloads a JSON file; **Restore a backup** validates it and asks for confirmation before replacing the current save. Restore is available from the hangar, not during a paused flight. A downloaded backup can move a campaign to another browser. Saves stay on the device unless the player exports them; there is no account or cloud-sync service.

A completed three-map campaign from version 3 opens Ember Ridge; a completed six-map campaign from version 4 opens Rainfall Basin, each in the same mode. Unfinished campaigns keep their current unlocked map, and new maps inherit the nearest earlier saved loadout when they do not have their own. Existing records, best score, pilot, aircraft, and preferences remain compatible with the browser save. There are no accounts inside the game, analytics, in-app purchases, or external runtime asset requests.

## Graphics and interruptions

Settings offers **Auto**, **High**, and **Performance**. Auto starts with a lighter rendering budget on touch devices or the compatibility renderer and can lower the budget if flight stays slow. Explicit High and Performance choices remain under the player's control. These settings adjust rendering resolution, shadows, particles, and visual effects without changing the simulation or difficulty.

Airplanes leave short wingtip trails; helicopter downwash responds to nearby water, snow, ground, and roofs. These cosmetic effects use reusable mesh pools. Performance reduces their detail, and Reduce motion disables the airflow effects while also steadying the camera and softening weather effects.

Losing the graphics context pauses the flight and clears held controls. When graphics recover, an active mission remains paused until the player resumes. If recovery fails, the recovery panel offers a reload; the current mission starts fresh while previously saved maps and upgrades remain available.

## Development

Node.js 20.19+ or 22.12+ is needed for the Vite 7 toolchain.

```sh
npm ci
npm run dev
npm test
npm run build
```

Deploy the contents of `dist/` with any static HTTPS server. `index.html` is the entry shell; the game is implemented in separate source modules and bundled locally, including its rendering dependency. The Sites deployment metadata lives in `.openai/hosting.json`.

## Structure

- `src/game.js`: rendering-independent simulation, movement, combat, rescue/delivery, boss phases, progression.
- `src/mission-dynamics.js`: deterministic vehicle routes, hazard phases, and warning corridors.
- `src/config.js`: missions, difficulty, pilots, aircraft, and upgrade definitions.
- `src/world.js`, `src/world-themes.js`, and `src/map-layouts.js`: original map geometry, land footprints, roads, all ten region themes, helicopter, drones, survivors, and environment.
- `src/airplane.js`: original fixed-wing rescue aircraft with animated propeller.
- `src/dynamic-models.js`: rescue vehicles, enemy roles, cranes, crossing aircraft, storms, and blast warnings.
- `src/view.js`: camera, renderer, scene management, effects, radar and projected indicators.
- `src/atmosphere.js`: rain, snow, ember and ash particles, reduced-motion/quality settings, and weather resource cleanup.
- `src/flight-effects.js`: pooled wingtip trails, rotor downwash, and surface drift.
- `src/render-quality.js` and `src/adaptive-quality.js`: rendering budgets and the Auto quality fallback.
- `src/audio.js`: original Web Audio music, effects and weather synthesis, gesture unlock and lifecycle.
- `src/input.js`: keyboard, simultaneous mouse-button input, touch pointer ownership.
- `src/main.js`: menus, HUD, automatic level transitions, fixed-step simulation, and application state.
- `src/flight-guide.js`: contextual next-action hints for the current aircraft and control mode.
- `src/progress.js`: validated save migration, personal records, and separate aircraft/difficulty campaigns.
- `src/save-store.js`: primary/backup browser storage and validated JSON backup transfer.
- `src/style.css`, `src/flight-update.css`, and `src/mobile-polish.css`: responsive flight deck, phone controls, safe areas, and HUD.
- `src/software-renderer.js`: a Canvas2D compatibility renderer for the same Three.js geometry when WebGL 2 is unavailable.
- `dev/scene-review.html`: development-only visual fixtures using the real scene renderer; excluded from the production build.
- `dev/responsive-review.html`: development-only portrait, landscape, and desktop iframe fixtures; checks layout without claiming physical touch or safe-area emulation.

## Design choices

Both aircraft start at 18 metres. The helicopter can climb or descend in a stationary hover. The airplane pitches with vertical input, and its climb rate varies with airspeed. The altimeter shows height relative to the world's datum. Terrain, rooftops, and overhead spans limit travel. The chase camera follows your height. Enemy patrols change altitude and their shots can pass above or below you. Descend into the indicated winch range or cross a skyhook ring at its height to collect a survivor. The airplane has continuous forward flight and soft boundary steering, while the helicopter can stop and move sideways. Space provides assisted fire, and Rookie uses gentler damage and enemy health. Survivor locations can be visited in any order.

The helicopter can hover at home for repairs and gradual rocket resupply. Each airplane supply pass restores up to 30 hull, 25 boost energy, and two rockets; leave the base radius before another pass. Early passenger drop-offs remain optional. Enemy reinforcements are capped and never spawn directly over the player. The required gunship arrives once partway through each map, with an inbound warning followed by announced volleys and area attacks. The last survivor stays locked in both aircraft until the boss is defeated; the unlocked final pickup completes the level immediately. Pause, focus loss, visibility changes, and pointer cancellation clear held controls. The next-level countdown pauses while the tab is hidden or unfocused. Terminal screens follow simulation state as well as events, so a missed notification cannot hide completion.

A GPU-backed Three.js renderer supplies lighting, animated water and shadows. A compatibility renderer is available when a browser cannot create WebGL 2. No GPU configuration or security setting is changed by the game.

## Third-party components

Three.js is distributed under the MIT License. Open Sans font files are distributed under Apache 2.0. Full notices are included in `public/licenses/`. All game geometry, interface, simulation code, music patterns and sound synthesis are original to this build.

## Verification for this build

Version 6 passes **100 automated tests**. The added coverage includes simultaneous touch ownership and cancellation, joystick response, resume state, portable backup validation, blocked storage, non-coercible save values, actual application startup/restore, flight guidance, adaptive quality, pooled airflow effects, and graphics recovery routing.

The Node suite covers aircraft flight, required boss arrival and final-pickup gating, once-only completion, campaign progression and upgrade carryover, difficulty scaling, damage, pause, projectile targeting, and input cancellation. Save tests cover version 3 and version 4 completion migration, independent aircraft/difficulty campaigns, malformed-record rejection, inherited and explicit loadouts, and the level-ten save boundary. Dynamics checks cover looping moving rescues, speed matching, perfect bonuses, swept airplane pickups, hazard warnings and protected areas, escort shields, bombers and chasers. Fire checks cover advance warnings, reaction grace, bounded thermal wind, shield protection, safe rescue/base areas, and anchored flame geometry. World and atmosphere checks cover route and rooftop support, pickup clearance, weather behavior, and resource disposal. The view-state regression checks that switching aircraft initializes its visible altitude before a briefing or paused frame.

Prior campaign validation completed all four later maps in control-driven Rookie simulations with both aircraft, normal health, earned upgrades, weapons, steering and final collision geometry. Every run rescued all passengers, defeated exactly one required boss, and retained all three lives. Only level ten produced campaign victory. These checks establish reachability and completion; player feedback remains the guide for fine difficulty tuning.

Campaign UI checks with the actual simulation cover ten map cards, all 20 map/aircraft boss HUD combinations, level six continuing to seven, fully upgraded automatic and manual takeoff from nine to ten, and a final victory screen that waits for an explicit replay or hangar choice. A bounded mocked AudioContext check verifies gesture-only creation, 1,000 updates without loop-node growth, interruption cleanup, recovery after a refused resume, pause/mute/visibility gating, weather exit, and idempotent disposal. Stylesheet parsing and manifest metadata/icon-path checks are separate from visual browser review.

Browser QA verified desktop launch, active flight, pause/settings/resume, progress download, confirmed legacy backup restoration, reload persistence, and Continue from a locked-map preview. Portrait 390 × 844 and landscape 844 × 390 layout fixtures verified menu scrolling, briefing fit, touch-control placement, and simultaneous boss/hazard HUD spacing. The fixtures validate CSS layout, not physical touch input or display cutouts. The cloud test browser does not expose WebGL, so interactive checks use the compatibility renderer. GPU-specific lighting/shadows, native hardware performance, and physical-device audio listening have not been verified on the player's hardware.
