# Deliverable 12: Comprehensive Implementation Roadmap

This roadmap sequences all `30` backlog items (`SND-001`..`SND-030`) into 5 vertical-slice TDD waves (`Wave A` through `Wave E`), preserving Night Chopper's zero-runtime-dependency architecture (`<= 2.0 MiB` core audio payload, `<= 2.4 MiB` with optional voice pack) and strict browser/Node test determinism.

```mermaid
flowchart LR
  WA["Wave A (P0)\nMixer Fixes, Routing,\nDead Cues & Key Sync"] --> WB["Wave B (P1)\nAcoustic Bank v2,\nAircraft & Vehicle Audio"]
  WB --> WC["Wave C (P1-P2)\n100% Mission Set-Pieces &\n10-Stage Soundscapes"]
  WC --> WD["Wave D (P2)\nHybrid Sampled Adaptive\nScore & 10 Boss Themes"]
  WD --> WE["Wave E (P3)\nOptional Radio Voices,\nCaptions & Human Sign-off"]
```

## Wave A: P0 Architecture, Routing, Bug Fixes & Limiter Safety
- **Scope (`SND-001`..`SND-008`):**
  1. Decouple `rotorBus` into `aircraftBus -> sfxBus` (bypassing `ambienceDuckGain` and `ambienceBus`) and fix Settings UI isolation (`SFX` controls engines+weapons; `Ambience` controls weather+world).
  2. Fix `endlessDraft` & `perkPicked` muted-while-paused bug (`src/main.js:608,620`) via explicit unpaused UI channel.
  3. Wire orphaned `water_splash.ogg` (`crashImpact` over water) and `blackoutRing` (`src/blackout-ring.js`), and add `1.5 s` ground-impact vs splash logic.
  4. Replace `sam_lock_alert.ogg` Haas phase-inverted stereo (`+7.54 dB` SM) with mono-safe RWR cue.
  5. Eliminate player self-fire `HRTF PannerNode` churn (`distance === 0` bypasses `createPanner()`), unify distance attenuation (`PannerNode` OR `distanceVolume`, never double), and enforce a `16`-voice cap on `AcousticSampleBank._oneShots`.
  6. Add post-compressor brickwall safety limiter (`threshold -1.5 dB, ratio 20:1, attack 1 ms`) and stop double-notching `520 Hz` (`-9.5` to `-13.5 dB` combined cut).
  7. Make `win`, `lose`, `rescue`, `perfectRescue`, and `delivery` stingers dynamically pitch-locked to the active mission scale.
- **TDD & Verification:** `tests/hybrid-audio.test.mjs` + new `tests/audio-coverage.test.mjs` + Chromium `rec_13` bus-isolation proof.

## Wave B: Acoustic Bank v2, Aircraft Differentiation & Vehicle Layering
- **Scope (`SND-009`..`SND-016`):**
  1. Upgrade `dev/audio_bake/build_acoustic_bank.py` to apply zero-phase `scipy` filtering, post-EQ circular loop crossfades aligned past Opus `312`-sample padding (`wrapDelta < 0.015`), dry impulse rendering (removing baked `sox reverb` collision with runtime `ConvolverNode`), and `120-260 Hz` upper-bass harmonics (`Spk180 >= -3.2 dB`).
  2. Fix `SF-12` Airplane `55%` helicopter turbine bleed (`src/audio.js:1079`), add startup spool/shutdown coastdown, hull-damage rotor stutter (`hp < 35%`), and Skyhook snatch.
  3. Replace tonal sine-ping `rain_ambience_loop.ogg` with velvet-noise rain + canopy patter (`prototypes/study_03`).
  4. Add Niko `20mm` rotary vs Kyrie twin rail-pulse (`e.rail`) + Keystone weapon layers + proximity loops for trains, convoys, cutters, and interceptor/dropship flybys.
- **Byte Budget Impact:** `412 KiB -> ~680 KiB` Opus bank.

## Wave C: 100% Mission Set-Piece & Environmental Soundscape Coverage
- **Scope (`SND-017`..`SND-022`):**
  1. Wire all `22` silent `WP-10` / `WP-11` mission events (`runawayTrainWarning`, `canyonRadarLock`, `frostlineWhiteout`, `lateMissionBreach`, `lateMissionFlood*`, `lateMissionEmp*`, `lateMissionCalderaPhase`, etc.) plus `wingmateRelay`, `flakCleared`, `barricadeCleared`, `shieldHit`, `chainArc`, `interceptorNearMiss`, `mapActive`, and `mapImpact`.
  2. Add subtle ambient beds for all 5 currently silent stages (`harbor`, `canal`, `islands`, `canyon`, `citadel`) + dynamic `Afterlight` blackout vacuum drop + stage-specific hazard audio.
  3. Differentiate UI micro-sounds (`hover`, `select`, `launch`, `back`, `cabinFull`, `radioChoice`).

## Wave D: Hybrid Adaptive Music Engine & 10 Boss Identities
- **Scope (`SND-023`..`SND-026`):**
  1. Activate dead `musicFamily` metadata in `src/missions/registry.js` and map 5 distinct harmonic suites (`76-126 BPM`) + Hangar Nocturne + Campaign Victory fanfare (`showVictory()`).
  2. Introduce `~750 KiB` of dry CC0/first-party Opus instrument & percussion multi-samples driven by the lookahead sequencer (warm pad grains, analog bass pluck, felt/bell transient, taiko/industrial kit), raising `LRA` to `5.5-9.0 LU`.
  3. Add intentional silence pockets (`1.2 s` Grid Blackout drop, `0.8 s` pre-boss eye-of-the-storm) and 10 per-boss sonic signatures (`boss_horn` + custom phase timbres).
- **Byte Budget Impact:** `~680 KiB SFX/Loops + ~750 KiB Music Stems = ~1.43 MiB` (still below the existing `1.6 MiB` target!).

## Wave E: Optional Offline MIT Radio Comms, Accessibility & Release Soak
- **Scope (`SND-027`..`SND-030`):**
  1. Pre-bake `24-32` terse (`<= 1.5 s`) VHF radio callouts offline using Orion's MIT-licensed `chatterbox-tts 0.1.7` (`~240 KiB` Opus, PerTh watermark disclosed) behind a `Radio Voice (On / Brief / Off)` Settings toggle, paired 1:1 with HUD captions/toasts.
  2. Add optional **Dynamic Range Preset** (`Full Theater` vs `Night Mode / Laptop Speakers`) and **Headphone Spatialization (`HRTF` vs `Clean Stereo`)** toggle in Settings.
  3. Run full Gate 1-4 verification (Node 22/24, Chromium live PCM LUFS/TP/CPU soak across all 10 stages, and **Dan & Elisabeth human listening sign-off**).
