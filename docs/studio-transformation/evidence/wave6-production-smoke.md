# Wave 6 Final Production Smoke Verification Evidence

## Provenance and Execution Environment

- **Game Version**: `7.0.0`
- **Audited Candidate Commit**: `0258846ac66e99744bfd1e28c2559ba22fa3fd70`
- **QA Worktree Branch**: `codex/nc-studio-qa` (`/home/orion/.worktrees/codex/nc-studio-qa`)
- **Node Runtime**: `v22.22.0` (Note: `package.json` requires `node >= 22.0.0`)
- **Executed At**: `2026-11-26T00:14:20.968Z`
- **Overall Production Gate Status on `0258846`**: **PASS** (`0` distinct defect signatures remaining; `0 / 53` Wave 0 baseline defects remaining)

---

## 1. Mandate 8.1 Proof: Legacy (`missionOverhaul: false`) vs Production (`missionOverhaul: true`) Campaign Smoke

| Mode | Flags | Expected Sorties | Completed Sorties | Gate-Passing Sorties | Gate Verdict |
| :--- | :--- | :---: | :---: | :---: | :--- |
| **Legacy Compatibility Smoke (`GAME-01`)** | `missionOverhaul: false, urgentRescues: false` | `60` | `60` | `60` | `PASS` |
| **Production Smoke (Primary Gate)** | `missionOverhaul: true, urgentRescues: true, hotExtraction: true, fromInputController: true` | `60` | `60` | `60` | `PASS` |

### Production 60-Sortie Invariant Breakdown (`10 Stages x 2 Aircraft x 3 Difficulties`)

- **Sorties Completed**: `60 / 60`
- **Sorties Triggering Frame-1 Spawn Sling-Load (`GAME-02`)**: `0 / 60`
- **Sorties Violating Safe Altitude Corridor (`GAME-03`)**: `0 / 60`
- **Sorties Exceeding Single Active Crisis Budget (`maxConcurrentCrises > 1`, `GAME-06`)**: `0 / 60` (peak concurrent crises observed: `1`)
- **Sorties Missing 3D Boss Ground Telegraphs (`GAME-15`)**: `0 / 60`
- **Total Toast Overwrite Collisions (<2.5s dwell, `GAME-06`/`GAME-12`)**: `0`
- **Urgent Calls Emitted / Rescued Urgent**: `54` / `91`
- **Hot Extractions Triggered / Completed**: `60` / `60`

---

## 2. Storm Surge Post-Unlock & Multiplier Audit (`GAME-14`)

- **Mode Button Disabled on Fresh Save (`src/main.js`)**: `true`
- **Fresh Save Allows Launching Stage 1 Storm Surge**: `false`
- **Enemy HP Multiplier**: configured `1.25x` vs measured `1.25x`
- **Boss HP Multiplier**: configured `1.25x` vs measured `1.25x`
- **Enemy Fire Rate Multiplier**: configured `1.2x` vs measured `1.2x`
- **Storm Wind Multiplier**: configured `1.4x` vs measured `1.4x`
- **Post-Unlock 20-Sortie Sweep (`10 Stages x 2 Aircraft`)**: `20/20` completed, `20/20` gate-passing

---

## 3. Rank-3 Specialist Keystones Live Parity Matrix (`GAME-04`)

| Track | Keystone | Expected Max HP | Live `main.js` Max HP | Expected Rockets | Live Starting Rockets | Expected Rocket Dmg | Live Salvo Dmg | Status |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| `armor` | `reactive_shield` (Reactive Hull) | `255` | `255` | `18` | `18` | `-` | `-` | `PASS` |
| `armor` | `rescue_bulkhead` (Evac Bulkhead) | `220` | `220` | `18` | `18` | `-` | `-` | `PASS` |
| `guns` | `overclock_barrels` (Hyper-Cycle Barrels) | `220` | `220` | `18` | `18` | `-` | `-` | `PASS` |
| `guns` | `ion_arc_rounds` (Ion Disruptor Rounds) | `220` | `220` | `18` | `18` | `-` | `-` | `PASS` |
| `rotor` | `vectored_thrusters` (Vectored Thrusters) | `220` | `220` | `18` | `18` | `-` | `-` | `PASS` |
| `rotor` | `acoustic_hover` (Whisper Stabilizer) | `220` | `220` | `18` | `18` | `-` | `-` | `PASS` |
| `rockets` | `micro_salvo` (Twin-Seeker Salvo) | `220` | `220` | `20` | `20` | `95` | `95` | `PASS` |
| `rockets` | `thermobaric_warhead` (Thermobaric Warhead) | `220` | `220` | `18` | `18` | `123.5` | `123.5` | `PASS` |

- **Evac Bulkhead Seat Gain vs Reactive Hull at Rank-3 Armor**: `+1` seat(s) (verified distinct Evac Bulkhead capacity advantage)

---

## 4. Stage Slices, Set-Pieces, Bosses & Weather Realization Summary

- **Stage 1 (`Harbor Lights`)**: `1` prompt(s) emitted in first 5s while stationary (`0.42s`); stale `2-4` copy=`false`, stale `0/2` HTML=`false` (`GAME-12`).
- **Stages 2..10 Sling-Load**: Frame-1 auto-trigger on stages `[]`; 3D sling pod rendered in `view` modules=`true` (`GAME-02`).
- **Stage 2 (`Neon Crossing`)**: `trainSpeedMult=1.45`, measured train speed ratio=`1.45x` (`6 m/s` -> `8.7 m/s`, `GAME-09`).
- **Stage 4 (`Ember Ridge`)**: `earlySlice.radarLockProgress=1` while `game.samLock=1` (`GAME-08`).
- **Stage 5 (`Frostline`)**: default `game.cableRescue` active=`true`; `pendulumOffset` coupled in `game.js`=`true` (`GAME-10`).
- **Stage 7 (`Rainfall Basin`)**: `floodCrestY` reaches `9.5 m` (locking `3` pads) while 3D water reads `floodCrestY`=`true` (`GAME-07`); `main.js` calls Early/Late HUD helpers=`true`/`true` (`GAME-11`).
- **Stage 9 (`Polar Crown`)**: Obeying Borealis `CLIMB >27 M` prompt at `28 m` for `6s` causes `0` wing icing and `0` flak bursts (`GAME-03`).
- **Forward Extraction Vessels (`Stages 1, 2, 3, 5, 7`)**: 3D/radar renderer in `view` modules=`true` (`GAME-13`).
- **10-Boss Telegraph Coverage (`GAME-15`)**: `10/10` bosses emit `bossTelegraph`; missing on `none`.
- **10-Biome Weather Fronts**: `10/10` biomes transition `calm -> warning -> active` cleanly.

---

## 5. Cross-Discipline Static & Runtime Gate Verification

- **UI / Input Parity (`GAME-05`, `PERF-008`)**: `#touch-suppress` button=`true`; Gamepad `climb/descend/suppress`=`true/true/true`; multi-tick edge-trigger replay bug=`false`.
- **Graphics & Technical Art (`GFX-002, 014, 019`, `PERF-001, 002, 007, 011, 016, 017`)**: `0/67` `-orm.ktx2` files use lossy `ETC1S`; `applyAlbedo: false`=`false`; `toNonIndexed()` in `horizon-perimeter.js`/`gp01-assets.js`=`false/false`; `checkShaderErrors=false` set=`true`; CSM material dispose listener=`true`; 1200ms Hangar delay=`false`; `gpu-review.js` post-composer triangle bug=`false`; duplicated `dist/atlas/tex/*.webp`=`0`.
- **Audio Architecture & Coverage (`SND-001..004`)**: `rotorBus -> ambienceBus` bug=`false`; `endlessDraft` muted while paused=`false`; orphaned/unreachable sample cues=`[]`; `blackoutRing` routed to AudioEngine=`true`; unhandled `emit()` events in `main.js`=`0/145`.
- **House Style Cleanliness (`GAME-26` / `GFX-035`)**: `0` banned Unicode long dashes (`U+2013..U+2015`) across `0` shipped source/HTML files.

---

## Remaining Defect Signatures

- `0` defects remaining (`0 / 53` Wave 0 baseline defects reproduced on integrated candidate).
