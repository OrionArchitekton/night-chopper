# Wave 0 Independent Baseline QA Verification Evidence

## Provenance and Execution Environment

- **Game Version**: `7.0.0`
- **Audited Baseline Commit**: `4d15f5905ea6d9090221573881b4846c6dc89bc7`
- **QA Worktree Branch**: `codex/nc-studio-qa` (`/home/orion/.worktrees/codex/nc-studio-qa`)
- **Node Runtime**: `v22.22.0` (Note: `package.json` requires `node >= 22.0.0`; default system `/usr/bin/node` `v18.19.1` fails 11 unit tests and `vite build` due to `import.meta.dirname` and `crypto.hash`)
- **Executed At**: `2026-11-25T19:42:51.340Z`
- **Overall Production Gate Status on Baseline `4d15f59`**: **FAIL (EXPECTED ON UNPATCHED BASELINE)** (`53` distinct defect signatures reproduced)

---

## 1. Mandate 8.1 Proof: Legacy (`missionOverhaul: false`) vs Production (`missionOverhaul: true`) Campaign Smoke

| Mode | Flags | Expected Sorties | Completed Sorties | Gate-Passing Sorties | Gate Verdict |
| :--- | :--- | :---: | :---: | :---: | :--- |
| **Legacy Smoke (`GAME-01`)** | `missionOverhaul: false, urgentRescues: false` | `60` | `60` | `60` | `PASS (False Green Light)` |
| **Production Smoke (Primary)** | `missionOverhaul: true, urgentRescues: true, hotExtraction: true, fromInputController: true` | `60` | `60` | `0` | `FAIL` |

### Production 60-Sortie Invariant Breakdown (`10 Stages x 2 Aircraft x 3 Difficulties`)

- **Sorties Completed**: `60 / 60`
- **Sorties Triggering Frame-1 Spawn Sling-Load (`GAME-02`)**: `54 / 60` (Stages 2..10 across all 6 aircraft/difficulty combinations = `54/60`)
- **Sorties Violating Safe Altitude Corridor (`GAME-03`)**: `4 / 60`
- **Sorties Exceeding Single Active Crisis Budget (`maxConcurrentCrises > 1`, `GAME-06`)**: `60 / 60` (peak concurrent crises observed: `3`)
- **Sorties Missing 3D Boss Ground Telegraphs (`GAME-15`)**: `20 / 60` (Stages 1, 6, and 10 via `nc27-boss-encounters.js`)
- **Total Toast Overwrite Collisions (<2.5s dwell, `GAME-06`/`GAME-12`)**: `5498`
- **Urgent Calls Emitted / Rescued Urgent**: `96` / `150`
- **Hot Extractions Triggered / Completed**: `60` / `60`

---

## 2. Storm Surge Post-Unlock & Multiplier Audit (`GAME-14`)

- **Mode Button Disabled on Fresh Save (`src/main.js`)**: `false`
- **Fresh Save Allows Launching Stage 1 Storm Surge**: `true`
- **Enemy HP Multiplier**: configured `1.25x` vs measured `1x`
- **Boss HP Multiplier**: configured `1.25x` vs measured `1x`
- **Enemy Fire Rate Multiplier**: configured `1.2x` vs measured `1x`
- **Storm Wind Multiplier**: configured `1.4x` vs measured `1x`
- **Post-Unlock 20-Sortie Sweep (`10 Stages x 2 Aircraft`)**: `20/20` completed, `0/20` gate-passing

---

## 3. Rank-3 Specialist Keystones Live Parity Matrix (`GAME-04`)

| Track | Keystone | Expected Max HP | Live `main.js` Max HP | Expected Rockets | Live Starting Rockets | Expected Rocket Dmg | Live Salvo Dmg | Status |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| `armor` | `reactive_shield` (Reactive Hull) | `255` | `220` | `18` | `18` | `-` | `-` | `FAIL` |
| `armor` | `rescue_bulkhead` (Evac Bulkhead) | `220` | `220` | `18` | `18` | `-` | `-` | `PASS` |
| `guns` | `overclock_barrels` (Hyper-Cycle Barrels) | `220` | `220` | `18` | `18` | `-` | `-` | `PASS` |
| `guns` | `ion_arc_rounds` (Ion Disruptor Rounds) | `220` | `220` | `18` | `18` | `-` | `-` | `PASS` |
| `rotor` | `vectored_thrusters` (Vectored Thrusters) | `220` | `220` | `18` | `18` | `-` | `-` | `PASS` |
| `rotor` | `acoustic_hover` (Whisper Stabilizer) | `220` | `220` | `18` | `18` | `-` | `-` | `PASS` |
| `rockets` | `micro_salvo` (Twin-Seeker Salvo) | `220` | `220` | `20` | `18` | `95` | `95` | `FAIL` |
| `rockets` | `thermobaric_warhead` (Thermobaric Warhead) | `220` | `220` | `18` | `18` | `123.5` | `95` | `FAIL` |

- **Evac Bulkhead Seat Gain vs Reactive Hull at Rank-3 Armor**: `+0` seats (both cap at `6` seats due to duplicate `gameplay-state.js` armor bonus)

---

## 4. Stage Slices, Set-Pieces, Bosses & Weather Realization Summary

- **Stage 1 (`Harbor Lights`)**: `3` prompts emitted in first 5s while stationary (`0.42s`, `1.82s`, `3.52s`); stale `2-4` copy=`true`, stale `0/2` HTML=`true` (`GAME-12`).
- **Stages 2..10 Sling-Load**: Frame-1 auto-trigger on stages `[2, 3, 4, 5, 6, 7, 8, 9, 10]`; 3D sling pod rendered in `view.js`=`false` (`GAME-02`).
- **Stage 2 (`Neon Crossing`)**: `trainSpeedMult=1.45`, measured train speed ratio=`1x` (`6 m/s` -> `6 m/s`, `GAME-09`).
- **Stage 4 (`Ember Ridge`)**: `earlySlice.radarLockProgress=1` while `game.samLock=0` (`GAME-08`).
- **Stage 5 (`Frostline`)**: default `game.cableRescue` active=`false`; `pendulumOffset` coupled in `game.js`=`false` (`GAME-10`).
- **Stage 7 (`Rainfall Basin`)**: `floodCrestY` reaches `9.5 m` (locking `3` pads) while 3D water reads `floodCrestY`=`false` (`GAME-07`); `main.js` calls Early/Late HUD helpers=`false`/`false` (`GAME-11`).
- **Stage 9 (`Polar Crown`)**: Obeying Borealis `CLIMB >27 M` prompt at `28 m` for `6s` causes `0.51` wing icing and `4` flak bursts (`GAME-03`).
- **Forward Extraction Vessels (`Stages 1, 2, 3, 5, 7`)**: 3D/radar renderer in `view.js`=`false` (`GAME-13`).
- **10-Boss Telegraph Split (`GAME-15`)**: `7/10` bosses emit `bossTelegraph`; missing on `S1 Harbor Warden, S6 Daybreak, S10 Tempest`.
- **10-Biome Weather Fronts**: `10/10` biomes transition `calm -> warning -> active` cleanly.

---

## 5. Cross-Discipline Static & Runtime Gate Findings Reproduced

- **UI / Input Parity (`GAME-05`, `PERF-008`)**: `#touch-suppress` button=`false`; Gamepad `climb/descend/suppress`=`false/false/false`; multi-tick edge-trigger replay bug=`true`.
- **Graphics & Technical Art (`GFX-002, 014, 019`, `PERF-001, 002, 007, 011, 016, 017`)**: `36/36` `-orm.ktx2` files use lossy `ETC1S`; `applyAlbedo: false`=`true`; `toNonIndexed()` in `horizon-perimeter.js`/`gp01-assets.js`=`true/true`; `checkShaderErrors=false` set=`false`; CSM material dispose listener=`false`; 1200ms Hangar delay=`false`; `gpu-review.js` post-composer triangle bug=`true`; duplicated `public/atlas/tex/*.webp`=`138`.
- **Audio Architecture & Coverage (`SND-001..004`)**: `rotorBus -> ambienceBus` bug=`true`; `endlessDraft` muted while paused=`true`; orphaned/unreachable sample cues=`[]`; `blackoutRing` routed to AudioEngine=`false`; unhandled `emit()` events in `main.js`=`42/128`.
- **House Style Cleanliness (`GAME-26` / `GFX-035`)**: `17` banned Unicode long dashes (`U+2013..U+2015`) across `8` shipped source/HTML files.

---

## Complete List of Exact Baseline Defect Signatures Reproduced

1. `GAME-01:legacy_campaign_smoke_passes_60_of_60_while_hiding_production_defects`
2. `GAME-02:frame1_sling_auto_triggered_at_spawn`
3. `GAME-02:frame1_sling_triggered_on_stages([2,3,4,5,6,7,8,9,10])`
4. `GAME-02:missing_3d_sling_pod_mesh_in_view_js`
5. `GAME-03:stage9_emp_climb_trap(icing=0.51,flakWarnings=4,conflict=borealis_emp_safe_ceiling(>=27m) overlaps [boss_freeze_ceiling, flak_ceiling])`
6. `GAME-03:unsafe_altitude_corridor(minSpan=1.8m,conflicts=0)`
7. `GAME-03:unsafe_altitude_corridor(minSpan=7.1m,conflicts=33)`
8. `GAME-03:unsafe_altitude_corridor(minSpan=7.95m,conflicts=69)`
9. `GAME-03:unsafe_altitude_corridor(minSpan=8.2m,conflicts=90)`
10. `GAME-04:micro_salvo:startingRockets_mismatch(expected=20,actual=18)`
11. `GAME-04:reactive_shield:maxHp_mismatch(expected=255,actual=220)`
12. `GAME-04:rescue_bulkhead_zero_seat_gain_at_rank3_armor(reactive=6,bulkhead=6)`
13. `GAME-04:thermobaric_warhead:salvoDamage_mismatch(expected=123.5,actual=95)`
14. `GAME-05:gamepad_missing_controls(climb=false,descend=false,suppress=false)`
15. `GAME-05:missing_touch_suppress_coolant_button_in_index_html`
16. `GAME-06:concurrent_crisis_overload(max=2)`
17. `GAME-06:concurrent_crisis_overload(max=3)`
18. `GAME-07:stage7_3d_water_ignores_floodCrestY(peakCrestY=9.5m,submergedSites=3)`
19. `GAME-08:stage4_canyon_samLock_clobbered_to_zero(sliceLock=1.00,gameSamLock=0.00)`
20. `GAME-09:stage2_trainSpeedMult_ignored(sliceMult=1.45,measuredRatio=1)`
21. `GAME-10:stage5_cable_gondola_disabled_by_default`
22. `GAME-10:stage5_pendulumOffset_uncoupled_from_cableRescue`
23. `GAME-11:mission_slice_hud_helpers_unwired_in_main_js(early=false,late=false)`
24. `GAME-12:stage1_idle_prompt_collision(3_prompts_in_5s)`
25. `GAME-12:stale_cabin_copy(flightSchool2to4=true,html0of2=true)`
26. `GAME-13:forwardVessel_invisible_in_3d_and_radar(stages=[1,2,3,5,7])`
27. `GAME-14:storm_surge_bossHealthMult_unapplied(expected=1.25,actual=1)`
28. `GAME-14:storm_surge_enemyFireRateMult_unapplied(expected=1.2,actual=1)`
29. `GAME-14:storm_surge_enemyHealthMult_unapplied(expected=1.25,actual=1)`
30. `GAME-14:storm_surge_unlocked_at_stage1_on_fresh_save`
31. `GAME-14:storm_surge_windForceMult_unapplied(expected=1.4,actual=1)`
32. `GAME-15:boss_telegraph_missing(Blackout)`
33. `GAME-15:boss_telegraph_missing(Daybreak)`
34. `GAME-15:boss_telegraph_missing(Harbor Warden)`
35. `GAME-15:boss_telegraph_missing(Ridgekeeper)`
36. `GAME-15:boss_telegraph_missing(Tempest)`
37. `GAME-15:stage10_Tempest_bossTelegraph_never_emitted`
38. `GAME-15:stage1_Harbor Warden_bossTelegraph_never_emitted`
39. `GAME-15:stage6_Daybreak_bossTelegraph_never_emitted`
40. `GAME-26/GFX-035:unicode_long_dashes_in_shipped_sources(17_in_8_files)`
41. `GFX-002:horizon_perimeter_calls_toNonIndexed`
42. `GFX-014:biome_albedo_disabled_in_environment_surfaces`
43. `GFX-019:orm_ktx2_encoded_as_lossy_ETC1S(36/36)`
44. `PERF-001:renderer_debug_checkShaderErrors_enabled_in_production`
45. `PERF-002:csm_shadows_retains_disposed_materials_across_stages`
46. `PERF-007:gp01_assets_calls_toNonIndexed`
47. `PERF-008:multi_tick_accumulator_replays_edge_triggered_controls`
48. `PERF-016:dev_gpu_review_reads_post_composer_quad_triangles_only`
49. `PERF-017:duplicated_atlas_tex_webps_in_public(138)`
50. `SND-001:rotorBus_routed_to_ambienceBus_instead_of_aircraft_sfxBus`
51. `SND-002:emitted_events_unhandled_in_main_js(42)`
52. `SND-003:endlessDraft_and_perk_ui_cues_muted_when_paused`
53. `SND-004:blackoutRing_event_never_routed_to_AudioEngine`
