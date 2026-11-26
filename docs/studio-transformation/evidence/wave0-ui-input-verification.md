# Wave 0 UI, Input, HUD, and Accessibility Verification (`4d15f59`)

- **Specialist**: Agent 05 (`ui-input` - UI, Input and Accessibility Specialist)
- **Worktree / Branch**: `/home/orion/.worktrees/codex/nc-studio-ui-input` (`codex/nc-studio-ui-input`)
- **Audited Baseline**: `4d15f5905ea6d9090221573881b4846c6dc89bc7` (`v7.0.0`, `604/604` unit tests passing)
- **Source Audits Reconciled**:
  - Gameplay (`GAME-01..GAME-26`, commit `c8ff9eb`)
  - Graphics (`GFX-001..GFX-042`, commit `18b2924`)
  - Audio (`SND-001..SND-030`, commit `a7cc749`)
  - Performance (`PERF-001..PERF-026`, commit `b0a4a54`)

---

## 1. Executive Summary of Verified Baseline State

Direct inspection of `index.html`, `src/input.js`, `src/main.js`, `src/flight-guide.js`, `src/rescue-contract.js`, `src/rescue-feedback.js`, and all six CSS stylesheets (`style.css`, `flight-update.css`, `mobile-polish.css`, `hangar.css`, `flight-hud.css`, `sortie-dialog.css`) on commit `4d15f59` confirms **23 cross-audit findings** owned or co-owned by `ui-input`:

1. **Input Parity Blockers (`GAME-05`, `PERF-008`)**:
   - `index.html:166` renders 8 touch buttons across 3 right-hand sub-zones (`altitude`, `tactical`, `primary`) plus `#touch-stick`, omitting `#touch-suppress` (Coolant / Supply Drop `[V]`). Although `src/input.js:11,56,80` lists `'suppress'` in `actionNames`, mobile players have zero DOM trigger or cooldown readout (`src/main.js:1247-1262`).
   - `src/input.js:408-479` (`_pollGamepad()`) initializes `climb: false`, `descend: false`, and `suppress: false` and never assigns any of them across buttons `0..15`. Furthermore, `_pollGamepad()` uses per-axis axial deadzones (`dz(axes[0])`, `dz(axes[1])`) instead of smooth radial deadzones, causing cardinal cross-snapping on thumbsticks.
   - `src/main.js:1560-1569` samples `controls` once outside `while (accumulator >= 1/60)`, replaying discrete edge actions (`rocket`, `shield`, `flare`, `suppress`, `wingmateCmd`, `radioChoice`, `wheelTrimDelta`) multiple times during catch-up frames (`dt >= 33.4 ms`).
2. **HUD Notification Collisions & DOM Churn (`GAME-06`, `GAME-12`, `PERF-023`, `SND-027`)**:
   - `src/main.js:196` (`toast(text, duration, tone)`) unconditionally mutates `#toast.textContent` and resets `toastUntil`. Low-priority chatter (`crit`, `flare`, `weatherFront`, frame-1 `slingLoaded`) immediately overwrites critical hazard, altitude-ceiling, boss, hot-extraction, and mission intro alerts (`src/main.js:462, 1465-1519`), while `frame()` checks `toastUntil` inline every animation frame (`src/main.js:1646`).
3. **Mobile & Desktop Layout / Clipping Defects (`GAME-22`, `GFX-030`, `GFX-031`, `GFX-033`, `GFX-034`, `PERF-021`)**:
   - At `390x844` portrait without `body.touch` active, `.weapon-readouts` uses desktop flex spacing (`gap: 19px`) and clips horizontally past `window.innerWidth`, while `.flight-alerts` (`top: 107px` in `src/flight-hud.css:342`) overlaps wrapped rows of `#rescue-strip`.
   - At `1280x720` desktop, `#overlay .sortie-scroll` (`src/sortie-dialog.css:41-48`) lacks `flex: 1 1 auto` and adequate bottom scroll padding, slicing the `'Visual quality'` selector row behind the sticky `#dialog-actions` footer (`GFX-033`).
4. **Typography & Accessibility Hygiene (`GAME-26`, `GFX-035`, `GAME-12`, `GAME-25`)**:
   - Raw Unicode `U+2013` (en-dash) and `U+2014` (em-dash) appear in 17 source locations across `index.html:101`, `src/flight-guide.js:41`, `src/main.js` (7 lines), `src/rescue-contract.js:45`, `src/rescue-feedback.js:44`, `tests/altitude-controls.test.mjs:17`, plus shared simulation/world files (`src/config.js:37-38`, `src/game.js:885`, `src/ember-settlement.js:74`).
   - Stale cabin capacity text remains in `index.html:113` (`0/2`) and `src/main.js:653` (`2-4 survivors`) despite live base capacity being `4` (`4-6` with upgrades).
   - Landmark structure has `<main id="menu">`, `<section id="hud">`, `<div id="overlay"><section role="dialog">`, and `<div id="fatal" role="alertdialog">`; `#hud` alert live regions (`#flight-warning` and `#toast`) both default to `aria-live="polite"` even during urgent survival warnings, and Flight School omits touch `FLARE` / `COOLANT` / `RELAY` and Gamepad mappings.

---

## 2. Complete Cross-Audit Finding Reconciliation Matrix

| Finding ID | Source Audit | Priority / Severity | Role | Current-State Verification on `4d15f59` | Target Wave & Work Package |
| --- | --- | --- | --- | --- | --- |
| `GAME-05` | Gameplay | `P0` / `BLOCKING` | **Primary** (`ui-input`) | Confirmed: `index.html:166` has 8 touch buttons and zero `#touch-suppress`; `src/input.js:408-478` leaves `gp.climb`, `gp.descend`, `gp.suppress` permanently `false`. | **Wave 1** (`#touch-suppress` >=44x44px in 4-zone layout + standard Gamepad climb/descend/coolant + radial deadzone) |
| `GAME-06` | Gameplay | `P0` / `BLOCKING` | **Co-Owner** (`ui-input` + `gameplay-dir`) | Confirmed: `src/main.js:196, 1465-1519` routes 40+ event types into one unqueued `#toast` node with zero priority protection or dwell spacing. | **Wave 1** (`src/hud-notifications.js` 4-tier priority queue + >=2.5s dwell + zero per-frame DOM thrash); **Wave 2/3** (`sortie-director.js` crisis pacing with `gameplay-dir`) |
| `GAME-11` | Gameplay | `P1` / `WARNING` | **Co-Owner** (`ui-input` + `gameplay-dir`) | Confirmed: `getEarlyMissionHudState` (`missions-early.js:540`) and `getLateMissionHudState` (`missions-late.js:965`) have `0` callers in `src/main.js`. | **Wave 2** (Wire dedicated Mission Mechanic HUD card once Wave 1 slice contracts merge) |
| `GAME-12` | Gameplay | `P1` / `WARNING` | **Co-Owner** (`ui-input` + `gameplay-dir`) | Confirmed: `src/main.js:599` sets `autoStart=false` on fresh Stage 1; `index.html:113` shows `0/2` (note: `tests/afterlight-slice.test.mjs:580` tests `cabinCapacity: 2` explicitly via `updateHUD()`); `src/main.js:653` says `2-4 survivors`. | **Wave 1** (Fix stale `4-6` Flight School copy, `0/4` default HTML badge, and queue Stage 1 colliding prompts via `HudNotificationQueue`); **Wave 2** (Fresh Stage 1 hot-launch `autoStart` + Hangar progressive disclosure) |
| `GAME-21` | Gameplay | `P2` / `WARNING` | **Supporting** (`gameplay-dir`, `graphics-dir`, `ui-input`) | Confirmed: `#doctrine-status` (`index.html:120`) and `#wingmate-readout` (`index.html:165`) appear without first-join tactical prompt. | **Wave 2/4** (First-join HUD callout + Doctrine badge polish paired with 3D strike beam) |
| `GAME-22` | Gameplay | `P2` / `WARNING` | **Primary** (`ui-input`) | Confirmed: `#rescue-strip` (`index.html:111-133`) has 21 child elements; `.weapon-readouts` overflows `390x844` when `.touch` is unset; `.flight-alerts` (`top: 107px`) collides with wrapped `#rescue-strip`. | **Wave 1** (Fix `390x844` & `844x390` responsive clipping and alert-strip vertical clearance + 4-zone touch safe-area geometry); **Wave 2/3** (Consolidate `#rescue-strip` to 6 core indicators) |
| `GAME-24` | Gameplay | `P2` / `INFO` | **Co-Owner** (`ui-input` + `graphics-dir`) | Confirmed: `src/main.js:750-860` renders dense numeric debrief grids without visual next-medal progress bars. | **Wave 2/4** (Visual medal target bars in `sortie-dialog.css` + Hangar 3D upgrade pods with `graphics-dir`) |
| `GAME-25` | Gameplay | `P3` / `INFO` | **Primary** (`ui-input` + `gameplay-dir`) | Confirmed: No Co-Pilot Assist toggles in `showSettings()` (`src/main.js:656`) and hardcoded key codes in `src/input.js:91-143`. | **Wave 1** (`src/accessibility.js` foundations + configurable key/gamepad binding maps in `src/input.js`); **Wave 2/4** (Settings UI Co-Pilot Assist drawer + key-remapping UI + `FlightGame` assist hooks) |
| `GAME-26` | Gameplay | `P3` / `INFO` | **Primary** (`ui-input` + `gameplay-dir`) | Confirmed: 17 occurrences of `U+2013` / `U+2014` across `index.html`, `src/`, and `tests/`. | **Wave 1** (Scrub all `ui-input` files + `sanitizeUiText()` DOM boundary guard + regression test; hand off 3 remaining non-UI module lines to `gameplay-dir`/`mission-world`) |
| `GFX-030` | Graphics | `P2` / `WARNING` | **Primary** (`ui-input`) | Confirmed: Desktop HUD (`hud-top` + `rescue-strip` + `hud-bottom`) covers >35% viewport area at `1280x720`. | **Wave 2/3** (Condense `#rescue-strip` and contextualize BVI/subsystem chips with `GAME-22`) |
| `GFX-031` | Graphics | `P2` / `WARNING` | **Primary** (`ui-input`) | Confirmed: `.flight-shortcuts` (`index.html:165`) stays permanently visible on desktop and weapon cards use tall `30px` READY labels. | **Wave 2/3** (Auto-fade `.flight-shortcuts` after active flight input + slim weapon pills) |
| `GFX-032` | Graphics | `P2` / `WARNING` | **Supporting** (`graphics-dir` + `ui-input`) | Confirmed: `.world-label` and `#target-pointer` (`src/flight-hud.css:255-261`) use high-opacity pills. | **Wave 3** (Coordinate translucent reticle-edge ticks and `.cb-shape` preservation with `graphics-dir`) |
| `GFX-033` | Graphics | `P1` / `WARNING` | **Primary** (`ui-input`) | Confirmed: `#overlay .sortie-scroll` (`src/sortie-dialog.css:41-48`) clips bottom `'Visual quality'` / settings controls behind sticky `#dialog-actions` at `1280x720`. | **Wave 1** (Fix `.sortie-scroll` flex sizing, `scroll-padding-bottom`, and compact `.setting-row` vertical rhythm) |
| `GFX-034` | Graphics | `P2` / `WARNING` | **Primary** (`ui-input`) | Confirmed: Mobile `390x844` and `844x390` touch layouts crowd central reticle when tutorial/alerts stack. | **Wave 1** (Ergonomic 4-zone safe-area touch layout with 2x2 tactical cluster + zero overlap); **Wave 2/3** (Auto-dismiss tutorial card on stick input + slim perimeter arcs) |
| `GFX-035` | Graphics | `P2` / `WARNING` | **Primary** (`ui-input` + `gameplay-dir`) | Confirmed: Live HUD renders `NC[U+2013]07`, `SF[U+2013]12`, and `LEVEL 1 ... [U+2014] HARBOR WARDEN`. | **Wave 1** (Resolved in `ui-input` files + `sanitizeUiText()` runtime boundary normalization, paired with `GAME-26`) |
| `SND-001` | Audio | `P0` / `BLOCKING` | **Supporting** (`audio-dir` primary) | Confirmed: `src/main.js:663` describes Ambience bus as `'Wind, rotor wash and weather'` while Effects says `'Weapons, engines and alerts'`. | **Wave 1/2** (Update Settings Ambience bus hint to `'Wind, weather and environment'` matching `aircraftBus -> sfxBus` routing) |
| `SND-003` | Audio | `P0` / `BLOCKING` | **Supporting** (`audio-dir` + `ui-input`) | Confirmed: `src/main.js:608, 620` calls `audio.setPaused(true)` before `audio.play('endlessDraft')` and `'perkPicked'`. | **Wave 2** (Wire `audio.playUi()` once `audio-dir` lands unpaused UI bus in `src/audio.js`) |
| `SND-022` | Audio | `P2` / `WARNING` | **Co-Owner** (`audio-dir` + `ui-input`) | Confirmed: `src/main.js:669-681` volume sliders emit no preview ping on release; Hangar buttons share single `'ui'` cue. | **Wave 2/3** (Wire `ui_hover_tick`, `ui_select`, `ui_launch_engage`, `ui_back_cancel`, and debounced slider preview) |
| `SND-027` | Audio | `P3` / `INFO` | **Co-Owner** (`audio-dir` + `ui-input`) | Confirmed: Zero spoken VHF callouts; HUD text alerts lack a deterministic 1:1 caption/voice synchronization contract. | **Wave 1** (`HudNotificationQueue` structured `{ id, category, priority, text }` caption state + ARIA live urgency); **Wave 3/4** (`Radio Voice: On / Brief / Off` setting + 1:1 VHF sync) |
| `SND-028` | Audio | `P3` / `INFO` | **Co-Owner** (`audio-dir` + `ui-input`) | Confirmed: `showSettings()` has no Dynamic Range (`Full Theater` / `Night`) or Spatialization (`HRTF` / `Clean Stereo`) controls. | **Wave 2/4** (Add Settings selectors persisted in `saveStore` once `audio-dir` exposes preset API) |
| `PERF-004` | Performance | `P1` / `WARNING` | **Supporting** (`perf-arch` + `ui-input`) | Confirmed: `src/main.js:666` exposes 3 quality options (`auto`, `high`, `low`) and `main.js:1769` forces `touch` straight to `'low'` via `AdaptiveQuality`. | **Wave 2** (Expose 5-tier selector `Ultra / High / Balanced / Performance / Low-Power` + hover-aware pointer check with `perf-arch`) |
| `PERF-008` | Performance | `P1` / `WARNING` | **Co-Owner** (`ui-input` + `perf-arch`) | Confirmed: `src/main.js:1560-1569` passes identical edge-trigger booleans across all sub-steps in a multi-tick frame. | **Wave 1** (`consumeEdgeControls()` helper in `src/input.js` + post-tick-0 clear in `src/main.js` so catch-up frames never double-fire consumables) |
| `PERF-009` | Performance | `P1` / `WARNING` | **Supporting** (`perf-arch` + `ui-input`) | Confirmed: `FlightInput.dispose()` cleans `_cleanups` (`src/input.js:372-382`); `src/main.js:793` queries `document.querySelectorAll('[data-upgrade]')` globally rather than `#dialog-content`. | **Wave 1/2** (Scope dialog listeners cleanly to `#dialog-content` and keep `HudNotificationQueue` zero-listener) |
| `PERF-011` | Performance | `P1` / `WARNING` | **Supporting** (`perf-arch` + `integration-arch`) | Confirmed: `src/main.js:1844` defers `initFlightView()` by hardcoded `1200ms` `setTimeout`. | **Wave 2** (Coordinate `requestIdleCallback` / `rAF` boot with `perf-arch` after `PERF-001` async shader prewarm lands) |
| `PERF-021` | Performance | `P2` / `WARNING` | **Supporting** (`perf-arch` + `graphics-dir` + `ui-input`) | Confirmed in audit data: `390x844` DPR 3 portrait mobile emulation needs verified non-zero canvas backing store and clean HUD geometry. | **Wave 1** (Verify `390x844` portrait & `844x390` landscape rendering and bounding boxes in headless Chromium) |
| `PERF-023` | Performance | `P3` / `INFO` | **Supporting** (`perf-arch` + `graphics-dir` + `ui-input`) | Confirmed: `main.js:1646` and `updateHUD()` touch DOM inline; `view.js` mutates lock/callout transforms every frame. | **Wave 1** (Dirty-checked `HudNotificationQueue` with zero per-frame DOM reads/writes when unchanged); **Wave 3** (`view.js` submodule split) |

---

## 3. Exact Unicode Long-Dash Audit on `4d15f59`

Full repository scan for `U+2013`, `U+2014`, and `U+2015` across `index.html`, `src/`, and `tests/` identified **17 lines**:

### Owned and Scrubbed in Wave 1 by `ui-input` (13 lines):
1. `index.html:101` (`U+2013`): `<small id="hud-model">NC-07</small>`
2. `src/flight-guide.js:41` (`U+2014`): `'Dense ground haze drains boost energy - climb cleanly above 18 m!'`
3. `src/main.js:462` (`U+2014`): ``toast(`LEVEL ${game.stage+1} · ${game.mission.name.toUpperCase()} : ${hint}`, 4800)``
4. `src/main.js:651` (`U+2014`): `['HOLD BOOST', 'Speed up; recharges when released']`
5. `src/main.js:653` (`U+2013` and `U+2014`): `'Jammers scramble radar and harden nearby foes: drop them early.'` and `'Your cabin holds 4-6 survivors at once: offload at the blue H to repair hull.'`
6. `src/main.js:1172` (`U+2013`): `` `Rescue ${contract.number} · Amber ring 40-48 m` ``
7. `src/main.js:1173` (`U+2013`): `` `Rescue ${contract.number} · ${plane?'Skyhook':'Winch'} ${Math.ceil(band.min)}-${Math.floor(band.max)} m` ``
8. `src/main.js:1176` (`U+2013`): `` `Gate ${contract.progress+1}/2 · ${gate.y-contract.tolerance}-${gate.y+contract.tolerance} m` ``
9. `src/main.js:1237` (`U+2013`): `` `Rescue ${game.contract.number} · ${low}-${high} m on the altimeter` ``
10. `src/rescue-contract.js:45` (`U+2013`): `` `Climb to 40-48 m on the altimeter...` ``
11. `src/rescue-feedback.js:44` (`U+2013`): `'Hold ' + control + ' to reach ' + Math.ceil(min) + '-' + Math.floor(max) + ' m'`
12. `tests/altitude-controls.test.mjs:17` (`U+2013`): Updated assertion matching `'Hold F to reach ' + Math.ceil(min) + '-' + Math.floor(max) + ' m'`.

### Runtime Boundary Guard + Cross-Agent Handoff (4 lines outside `ui-input` Wave 1 write scope):
- `src/config.js:37-38` (`NC[U+2013]07`, `SF[U+2013]12` - owned by `gameplay-dir`)
- `src/game.js:885` (`bossDown` event text `U+2014` - owned by `gameplay-dir`)
- `src/ember-settlement.js:74` (comment `U+2013` - owned by `mission-world`)
- **Defense-in-depth in Wave 1**: `sanitizeUiText()` in `src/accessibility.js` normalizes `[\u2013\u2014\u2015]` to ASCII `'-'` at the DOM rendering boundary (`setText`, `dialog`, `HudNotificationQueue`), guaranteeing **zero Unicode long dashes in live rendered DOM** even before `gameplay-dir` and `mission-world` branches merge.

---

## 4. Wave 1 Vertical TDD Execution Plan (`RED -> GREEN`)

1. **Slice 1 - Touch Coolant / Supply Drop & Ergonomic 4-Zone Mobile Layout (`GAME-05`, `GAME-22`, `GFX-034`, `GFX-033`)**:
   - Add `#touch-suppress` (`COOLANT`, `aria-label="Deploy coolant purge"`) inside `.touch-zone-tactical` (`data-touch-zone="tactical"`), preserving `data-touch-zones="4"`.
   - Format `.touch-zone-tactical` as a balanced 2x2 cluster (`FLARE`, `COOLANT`, `SHIELD`, `RELAY`) with `>= 44x44px` hit targets across portrait (`390x844`, `360x740`) and landscape (`844x390`), updating landscape `.hud-bottom` horizontal inset, non-touch narrow `.weapon-readouts` grid wrapping, `.flight-alerts` vertical clearance below `#rescue-strip`, and `.sortie-scroll` flex/scroll-padding (`GFX-033`).
   - Wire `#touch-suppress` readiness/cooldown display in `src/main.js:updateHUD()` and touch Flight School controls (`src/main.js:showManual()`).
2. **Slice 2 - Gamepad Altitude, Coolant / Supply Drop, Radial Deadzones & Edge Consumption (`GAME-05`, `PERF-008`, `GAME-25` foundation)**:
   - Upgrade `FlightInput._pollGamepad()` (`src/input.js`) per `SYSTEM-CONTRACTS.md` Section 5.2 with smooth radial deadzones (`GP_DEAD_ZONE = 0.15`) on Left Stick (`moveX`, `moveZ`) and Right Stick (`aimX`, `aimZ`), full W3C Standard Gamepad bindings including `climb` (`RB` `buttons[5]` / `D-Pad Up` `buttons[12]`), `descend` (`LB` `buttons[4]` / `D-Pad Down` `buttons[13]`), `suppress` (`R3` `buttons[11]`), `wingmateCmd` (`D-Pad Right` `buttons[15]`), `firing` (`RT` `buttons[7]` / `A` `buttons[0]` + edge tap retention), `rocket` + `rocketHold` (`LT` `buttons[6]` / `X` `buttons[2]`), `shield` (`B` `buttons[1]`), `flare` (`Y` `buttons[3]`), `boost` (`L3` `buttons[10]`), `wingmateDoctrine` (`Select/View` `buttons[8]` / `D-Pad Left` `buttons[14]`; hold `Select/View > 400ms` toggles NVG Visor; `Select/View + Y` chord cycles Camera), and `pause` (`Menu/Start` `buttons[9]`), plus customizable `keyBindings` / `gamepadBindings` support and `gamepaddisconnected` state reset.
   - Export `consumeEdgeControls(controls)` from `src/input.js` and invoke after tick 0 in `src/main.js` (`PERF-008`).
3. **Slice 3 - Priority-Tiered HUD Notification Queue (`GAME-06`, `GAME-12`, `PERF-023`, `SND-027` foundation)**:
   - Create `src/hud-notifications.js` implementing 4 priority tiers (`P0_SURVIVAL` / `CRITICAL = 4`, `P1_MISSION_CRITICAL` / `MISSION = 3`, `P2_TACTICAL_REWARD` / `TACTICAL = 2`, `P3_AMBIENT_CHATTER` / `AMBIENT = 1`), preemption of lower tiers by survival hazards, non-overwrite protection for active higher-tier alerts, `>= 2500ms` minimum dwell between queued priority alerts, duplicate `key` / `cooldownKey` coalescing, `showRadioCaption()` (`SND-027`), stale-TTL eviction, urgent ARIA `assertive` vs `polite` mapping, and dirty-checked `syncDom()` with zero per-frame DOM reads/writes.
   - Wire `src/main.js` `toast()` and `frame()` cleanly through `HudNotificationQueue` (preserving VM harness compatibility for `recovery-ui.test.mjs` and `save-integration.test.mjs`).
4. **Slice 4 - Long-Dash Scrub & Semantic / Focus Accessibility Foundations (`GAME-26`, `GFX-035`, `GAME-25` foundation)**:
   - Create `src/accessibility.js` (`sanitizeUiText`, `containsLongDash`, landmark/focus validation helpers).
   - Scrub all 13 `ui-input`-owned long-dash sites, update `#cabin-value` default copy (`0/4`) and Flight School cabin copy (`4-6`), verify single `<main>`, `<header>`, `<footer>`, `<h1>`, sequential headings, dialog focus restoration, and `prefers-reduced-motion` compliance, and add automated regression tests guarding zero long dashes across all owned files and rendered UI strings.
