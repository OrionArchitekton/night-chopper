# Deliverable 10: Prioritized Audio Implementation Backlog (`SND-001`..`SND-030`)

This document is the human-readable companion to [backlog.json](file:///home/orion/.worktrees/codex/night-chopper-audio-audit-20261125/docs/audio-audit-20261125/backlog.json). Every recommendation carries a unique `SND-` identifier, priority (`P0`-`P3`), implementation wave (`Wave A`-`Wave E`), and all 12 required audit attributes against audited commit `4d15f5905ea6d9090221573881b4846c6dc89bc7` (`v7.0.0`).

| Priority | Count | IDs | Wave Target |
| :--- | :---: | :--- | :--- |
| **P0** (Critical Bugs & Broken Contracts) | `6` | `SND-001`..`SND-006` | Wave A |
| **P1** (Core Mix, Spatial, Aircraft & Combat) | `12` | `SND-007`..`SND-018` | Waves A, B, C |
| **P2** (Soundscapes, Adaptive Score & Bosses) | `8` | `SND-019`..`SND-026` | Waves C, D |
| **P3** (Optional Radio Comms, Presets & QA Gates) | `4` | `SND-027`..`SND-030` | Wave E |
| **Total** | **`30`** | `SND-001`..`SND-030` | Waves A-E |

---

## P0: Critical Bugs & Broken Contracts (`SND-001`..`SND-006`)

### `SND-001` (P0 / Wave A): Decouple `rotorBus` into dedicated `aircraftBus` routed to `sfxBus`
- **Current Behavior**: `src/audio.js:247-249` connects `rotorBus` and `weatherBus` into `ambienceDeMaskFilter -> ambienceDuckGain -> ambienceBus`.
- **Supporting Evidence**: Live Chromium capture `rec_13_pause_and_ambience_bus_isolation.ogg` dropped active flight audio from `-22.11 dBFS` to `-92.63 dBFS` when Ambience=0% and Effects=100%, contradicting Settings UI `"Effects bus: Weapons, engines and alerts"`.
- **Limitation**: Mutually breaks Settings sliders and pumps the player's own helicopter engine by `-5 dB` on every warning squelch via `ambienceDuckGain`.
- **Proposed Improvement**: Create a dedicated `aircraftBus` (`gain 1.0`) wired directly to `sfxBus`, removing `rotorBus` from `ambienceDeMaskFilter` and `ambienceDuckGain`.
- **Expected Player Impact**: Independent weather attenuation without muting engines; steady engine tone during combat alerts.
- **Implementation Complexity**: S (1-2 hours).
- **Required Assets or Dependencies**: None (pure Web Audio graph edit in `src/audio.js`).
- **Licensing Considerations**: First-party repo code; zero new assets.
- **Performance Implications**: Neutral (reuses existing node count; removes one filter feed).
- **Acceptance Criteria**: Music=0%, Ambience=0%, Effects=100% active flight stays `>= -35 dBFS`; Effects=0%, Ambience=100% isolates weather/world only; alerts do not duck `aircraftBus`.
- **Regression Risks**: Unmasked rotor fundamental competing with alerts if aircraft trim exceeds `0.78`.
- **Validation Method**: `tests/hybrid-audio.test.mjs` graph routing check + live Chromium `rec_13` bus-isolation re-capture.

### `SND-002` (P0 / Wave A): Wire 37 silent gameplay, `WP-10`, and `WP-11` set-piece audio events
- **Current Behavior**: `event_coverage_matrix.json` records `128` unique `emit()` events vs `81` `AudioEngine.play` cases vs `29` literal `src/main.js` dispatch calls, leaving `37` emitted events 100% silent.
- **Supporting Evidence**: All `22` `WP-10`/`WP-11` scripted events plus `wingmateRelay` (`[G]`), `crashImpact`, `flakCleared`, `barricadeCleared`, `shieldHit`, `chainArc`, `interceptorNearMiss`, `mapImpact`, and non-storm `mapActive` have zero `play()` handlers.
- **Limitation**: Players lose urgent danger telegraphs (canyon radar lock, frostline whiteout, runaway train, caldera phases) and tactile confirmation for `[G]` wingmate commands.
- **Proposed Improvement**: Build a declarative event-to-audio dispatch table covering Wave A core fixes immediately and full 37-event parity through Wave C.
- **Expected Player Impact**: Every mechanic, tactical command, and scripted stage beat gives immediate sonic clarity.
- **Implementation Complexity**: M (1-2 days).
- **Required Assets or Dependencies**: Dispatch table in `src/main.js` + Web Audio / hybrid cues in `src/audio.js`.
- **Licensing Considerations**: First-party code + CC0-1.0 Opus shots.
- **Performance Implications**: Low (`< 0.2 ms/frame` lookup + per-event cooldown throttling).
- **Acceptance Criteria**: 100% of gameplay-visible `emit()` names resolve to an active cue or explicit silent-design allowlist; pressing `[G]` sounds within `40 ms`.
- **Regression Risks**: Unthrottled rapid triggers (`chainArc`, `mapActive`) could clip `effectsBus`; enforce `150-500 ms` debounce.
- **Validation Method**: Automated `tests/audio-coverage.test.mjs` static parity check.

### `SND-003` (P0 / Wave A): Fix `endlessDraft` and `perkPicked` muted by `paused=true` gate
- **Current Behavior**: `src/main.js:608` invokes `audio.setPaused(true)` *before* `audio.play('endlessDraft')`, and line `620` calls `audio.play('perkPicked')` *before* `resume()`; `AudioEngine._canPlay()` (`!this.paused`) silently discards both cues.
- **Supporting Evidence**: Direct trace of `src/main.js:608,620` and `AudioEngine._canPlay()` in `src/audio.js`.
- **Limitation**: Opening and picking perks inside Endless Draft are completely silent.
- **Proposed Improvement**: Introduce an explicit unpaused UI channel (`playUi()` or `bypassPause` flag restricted to UI cues) while keeping rotor and world audio paused.
- **Expected Player Impact**: Tactile responsiveness in Endless Draft, Hangar, Pause, and Settings screens.
- **Implementation Complexity**: S (1 hour).
- **Required Assets or Dependencies**: None.
- **Licensing Considerations**: First-party code only.
- **Performance Implications**: Zero overhead.
- **Acceptance Criteria**: Calling `playUi('endlessDraft')` / `playUi('perkPicked')` while `paused === true` schedules nodes cleanly without leaking rotor/music.
- **Regression Risks**: Restrict `bypassPause` strictly to UI allowlist so world projectiles never leak while paused.
- **Validation Method**: Unit test in `tests/hybrid-audio.test.mjs` calling paused UI cues with `MockAudioContext`.

### `SND-004` (P0 / Wave A): Wire orphaned `water_splash.ogg` and dropped `blackoutRing` handler
- **Current Behavior**: `public/audio/water_splash.ogg` (`10,523 B`) is fetched and decoded at startup (`src/audio-samples.js:20`) with `0` callers anywhere in `src/`, and `blackoutRing` (`src/audio.js:1630`) is never dispatched from `src/main.js`.
- **Supporting Evidence**: `event_coverage_matrix.json` proves zero call sites for both cues; `src/blackout-ring.js:14` runs silently.
- **Limitation**: Wastes `10.5 KiB` startup network/decode cost and leaves water crashes and power-grid collapse shockwaves silent.
- **Proposed Improvement**: Trigger `water_splash.ogg` on water-surface `crashImpact` / low rotor wash with `1.5 s` cooldown, and wire `blackoutRing` to grid blackout triggers.
- **Expected Player Impact**: Zero orphaned assets in `public/audio/` and visceral kinetic feedback on maritime impacts and citywide blackouts.
- **Implementation Complexity**: S (2 hours).
- **Required Assets or Dependencies**: Existing `water_splash.ogg` + `AudioEngine.play('blackoutRing')`.
- **Licensing Considerations**: Existing CC0-1.0 provenance documented in `public/licenses/AUDIO-PROVENANCE.md`.
- **Performance Implications**: Negligible; eliminates unused asset decode.
- **Acceptance Criteria**: 100% of `ACOUSTIC_CUE_FILES` have active callers; `blackoutRing` fires within `20 ms` of visual shockwave.
- **Regression Risks**: Low-hover water skimming spam; prevent with `1,500 ms` debounce.
- **Validation Method**: Static reference check across `ACOUSTIC_CUE_FILES` + Chromium blackout event trigger capture.

### `SND-005` (P0 / Wave A): Fix `sam_lock_alert.ogg` Haas phase-inversion (`Side/Mid = +7.54 dB`)
- **Current Behavior**: `dev/audio_bake/build_acoustic_bank.py:443` applies `np.roll(sig, 18)` (`0.375 ms` channel offset at `48 kHz`) on a `1.32-2.22 kHz` alert sweep.
- **Supporting Evidence**: `asset_signal_metrics.json` measures `sam_lock_alert.ogg` at `Side/Mid = +7.54 dB`.
- **Limitation**: Collapses catastrophically via comb-filtering when summed to mono on phone/laptop speakers, muting the most urgent survival alarm.
- **Proposed Improvement**: Remove fixed sample channel lag; render mono-centered RWR alert (`Side/Mid <= -4.0 dB`) with optional micro-width strictly above `4 kHz`.
- **Expected Player Impact**: Missile-lock warnings slice clearly through combat beds on both headphones and mono/laptop speakers.
- **Implementation Complexity**: S (1 hour).
- **Required Assets or Dependencies**: Edit `_synth_sam_lock_alert` in `dev/audio_bake/build_acoustic_bank.py` and re-bake Opus.
- **Licensing Considerations**: CC0-1.0 self-authored synthesis.
- **Performance Implications**: Zero runtime impact.
- **Acceptance Criteria**: `sam_lock_alert.ogg` `Side/Mid <= -4.0 dB`; mono downmix LUFS within `1.5 dB` of stereo LUFS.
- **Regression Risks**: Update SHA-256 checksums in `public/licenses/AUDIO-PROVENANCE.md`.
- **Validation Method**: Re-run `analyze_baseline_assets.py` to confirm `Side/Mid` and mono delta.

### `SND-006` (P0 / Wave A): Pitch-lock `win`, `lose`, `cabinBoard`, and `offloadChime` stingers to active biome harmonic center
- **Current Behavior**: `src/audio.js:1600-1608` hardcodes `win` (`[62,65,69,74,77,81,86]`) and `lose` (`[69,65,62,57]`) in D, plus fixed D-centric rescue arpeggios across all stages.
- **Supporting Evidence**: `cold` stages (`E` minor) and `hot` stages (`A` minor/Phrygian) clash chromatically (`F#`/`Bb` minor-second collisions) against hardcoded D stingers.
- **Limitation**: Victory, defeat, boarding, and rescue completions sound out of tune on 6 of 10 campaign missions.
- **Proposed Improvement**: Compute stinger MIDI pitches dynamically as scale degrees from active `BIOME_SCALES` tonic/mode.
- **Expected Player Impact**: Harmonically unified, emotionally resonant stingers on every stage.
- **Implementation Complexity**: S (2 hours).
- **Required Assets or Dependencies**: Scale-degree transpose helper in `src/audio.js`.
- **Licensing Considerations**: First-party procedural audio.
- **Performance Implications**: Negligible.
- **Acceptance Criteria**: 100% of tonal stinger frequencies belong to the active mission's biome pitch-class set (tested on `D`, `C`, `E`, `A`).
- **Regression Risks**: Ensure graceful default scale (`D` minor) when triggered outside an active mission.
- **Validation Method**: Unit test verifying generated note frequencies per biome in `tests/hybrid-audio.test.mjs`.

---

## P1: Core Mix, Spatialization, Aircraft & Combat (`SND-007`..`SND-018`)

### `SND-007` (P1 / Wave A): Fix double distance attenuation, double reverb, player `HRTF` churn, and 16-voice cap
- **Current Behavior**: Synth voices receive BOTH JS `distanceVolume()` + `PannerNode` `inverse` rolloff + `airCutoff`; player fire spawns `~18` `HRTF PannerNodes/sec` at `distance=0`; `sox` baked reverb collides with runtime `ConvolverNode` + `170 ms` delay; `_oneShots` has no limit.
- **Supporting Evidence**: `src/audio.js:1755`, `src/main.js`, and unbounded `Set` in `src/audio-samples.js`.
- **Limitation**: Distant audio over-attenuates (`~1/r^2`), heavy combat blurs into muddy double reverb, and centered self-fire wastes HRTF CPU.
- **Proposed Improvement**: Bypass `createPanner()` when `distance < 2.0`, enforce single distance attenuation law, rebake dry Opus shots for runtime `ConvolverNode`, and cap `_oneShots` at `16` voices (preserving P0 alerts).
- **Expected Player Impact**: Punchy weapons, clean spatial positioning, and rock-solid browser/mobile framerate under swarm waves.
- **Implementation Complexity**: M (1 day).
- **Required Assets or Dependencies**: Voice pool cap in `src/audio-samples.js` + `src/audio.js` spatial helper refactor.
- **Licensing Considerations**: First-party code.
- **Performance Implications**: Cuts peak combat `AudioNode` allocation by `~40-60%`.
- **Acceptance Criteria**: Player self-fire creates `0` `PannerNodes`; active `_oneShots <= 16`; single attenuation formula applied.
- **Regression Risks**: Voice stealing must prioritize `sam_lock_alert` and `boss_horn` above weapon tail decay.
- **Validation Method**: Node count assertion + 25-voice burst test in `tests/hybrid-audio.test.mjs`.

### `SND-008` (P1 / Wave A): Fix Opus loop wrap discontinuities, add `-1.5 dBFS` brickwall limiter, remove double `520 Hz` notch
- **Current Behavior**: Post-crossfade `sox` filtering + Opus `312`-sample padding causes loop wrap discontinuities up to `0.3706` (`prop_engine_loop`), `0.2906` (`rotor_main_loop`), and `0.2051` (`rotor_turbine_loop`); `520 Hz` receives dual cuts up to `-13.5 dB`; master lacks a post-compressor brickwall ceiling.
- **Supporting Evidence**: `asset_signal_metrics.json` decoded wrap telemetry + `src/audio.js` EQ/compressor chain inspection.
- **Limitation**: Audible ticks on sustained cruise seams, scooped low-mid punch, and overshoot risk under stacked boss explosions.
- **Proposed Improvement**: Apply zero-phase `scipy` filtering BEFORE circular post-padding crossfade aligned to `960`-sample Opus frames (`wrapDelta <= 0.015`), limit `520 Hz` notch to a single `-2.5 dB` carve, and insert a `-1.5 dBFS` (`ratio 20:1`, `attack 1 ms`) safety limiter.
- **Expected Player Impact**: Click-free continuous loops, richer midrange authority, and zero clipping under peak chaos.
- **Implementation Complexity**: M (1 day).
- **Required Assets or Dependencies**: `dev/audio_bake/build_acoustic_bank.py` pipeline update + 1 safety `DynamicsCompressorNode`.
- **Licensing Considerations**: CC0-1.0 pipeline.
- **Performance Implications**: Negligible.
- **Acceptance Criteria**: All 5 loop `.ogg` assets achieve `wrapJump <= 0.015`; master peak stays `<= -1.5 dBTP`; cumulative `520 Hz` cut `<= 3.5 dB`.
- **Regression Risks**: Maintain exact sample loop metadata alignment with Web Audio `loopStart` if pre-skip offset shifts.
- **Validation Method**: Python decode discontinuity verifier + Chromium explosion burst peak test.

### `SND-009` (P1 / Wave B): Eliminate `SF-12` Airplane `55%` helicopter turbine bleed and author jet/turboprop physics
- **Current Behavior**: `src/audio.js:1079` feeds `rotorTurbine` at `0.55` gain during `SF-12` airplane flight.
- **Supporting Evidence**: `rec_12_airplane_kyrie_ace_storm_surge.ogg` exhibits persistent helicopter whine over fixed-wing flight.
- **Limitation**: Blurs acoustic contrast between helicopter hover platforms and high-speed airplane interceptors.
- **Proposed Improvement**: Mute helicopter `rotorMain` and `rotorTurbine` completely when `aircraftType === 'airplane'`; build dynamic twin-shaft jet/turboprop sweep, high-G bank airframe shear, and afterburner howl.
- **Expected Player Impact**: Flying `SF-12` feels legitimately fast, aerodynamic, and distinct.
- **Implementation Complexity**: M (1 day).
- **Required Assets or Dependencies**: Fixed-wing airflow/prop synthesis curve in `src/audio.js`.
- **Licensing Considerations**: CC0-1.0 first-party synthesis.
- **Performance Implications**: Saves one active rotor loop node on `SF-12`.
- **Acceptance Criteria**: `rotorMainGain === 0` and `rotorTurbineGain === 0` on `SF-12`; speed range produces `>= 6 dB` aerodynamic pitch/filter dynamics.
- **Regression Risks**: Hangar craft switch must cleanly tear down previous craft engine loop state.
- **Validation Method**: Unit check on airplane hull + live Chromium `rec_12` re-capture.

### `SND-010` (P1 / Wave B): Add engine startup spool, shutdown coastdown, and hull-damage rotor stutter
- **Current Behavior**: Flight loops cut straight to steady-state cruise without startup/shutdown envelopes or low-HP mechanical distress cues.
- **Supporting Evidence**: `src/audio.js` `updateRotor()` inspection; validated concept in `prototypes/study_01_nc07_heli_layered_state.ogg`.
- **Limitation**: Misses tactical physicality on deployment/landing and audible emergency cueing when hull drops critically low.
- **Proposed Improvement**: Implement `1.8 s` startup spool-up, `2.2 s` mission-end turbine coastdown, velocity-linked blade slap (BVI), and rhythmic oil-pump whine / rotor stutter below `35%` HP.
- **Expected Player Impact**: Helicopters feel heavy, mechanical, and communicative even without eyes on the health bar.
- **Implementation Complexity**: M (1.5 days).
- **Required Assets or Dependencies**: Rotor envelope & damage state controller in `src/audio.js`.
- **Licensing Considerations**: CC0-1.0 DSP.
- **Performance Implications**: Low (`< 0.15 ms/frame`).
- **Acceptance Criteria**: Deployment renders `1.5-2.0 s` pitch/filter spool; `hp < 35%` induces distinct periodic flutter.
- **Regression Risks**: Keep startup ramp `<= -12 LUFS` so Stage 1 intro dialog stays unobstructed.
- **Validation Method**: Telemetry sweep across `100%`, `30%`, `10%` HP + listening comparison vs `study_01`.

### `SND-011` (P1 / Wave B): Re-balance sub/mid spectral energy (`Spk180`) and repair `boss_horn.ogg` midrange presence
- **Current Behavior**: Live mixes concentrate `48.2-59.2%` of energy below `120 Hz` and drop `-4.71` to `-5.59 dB` under `180 Hz` HPF; `boss_horn.ogg` puts `74.6%` `< 80 Hz`, only `0.5%` in `500-2200 Hz`, and shifts channels via `np.roll(horn, 110)`.
- **Supporting Evidence**: `asset_signal_metrics.json` and `live_listening_telemetry.json`.
- **Limitation**: Mixes vanish on laptop/phone speakers and lose punch on midrange speakers; boss horn goes nearly silent on mobile speakers.
- **Proposed Improvement**: Apply upper-bass (`120-260 Hz`) and low-mid (`700-1800 Hz`) harmonic saturation at bake time (as demonstrated in `study_02` and `study_04`), add clean `28 Hz` rumble rolloff, and re-center `boss_horn.ogg` brass formants.
- **Expected Player Impact**: Thunderous authority on headphones and crisp audibility on every laptop/phone speaker.
- **Implementation Complexity**: M (1 day).
- **Required Assets or Dependencies**: `dev/audio_bake/build_acoustic_bank.py` harmonic shaping + rebaked bank.
- **Licensing Considerations**: CC0-1.0 pipeline.
- **Performance Implications**: Zero runtime CPU overhead.
- **Acceptance Criteria**: `Spk180` small-speaker drop improves to `>= -3.2 dB` across all 10 stages; `boss_horn.ogg` carries `>= 15%` energy in `500-2200 Hz` with `Side/Mid <= -4.0 dB`.
- **Regression Risks**: Avoid over-brightening `2.2-2.6 kHz` where alerts live.
- **Validation Method**: Automated `180 Hz` HPF drop check on rebaked assets + Chromium full-stage captures.

### `SND-012` (P1 / Wave B): Replace tonal sine-ping `rain_ambience_loop.ogg` with velvet-noise rain and canopy patter
- **Current Behavior**: `build_acoustic_bank.py` places `560` sinusoidal chirps (`1,400-5,200 Hz`) inside `rain_ambience_loop.ogg` (`98,291 B`).
- **Supporting Evidence**: Listening evaluation of `rain_ambience_loop.ogg` and Stage 2/3/5/7/10 recordings; validated fix in `study_03_velvet_rain_canopy.ogg`.
- **Limitation**: Audible synthetic ping repetition fatigues ears during sustained rainy stages.
- **Proposed Improvement**: Replace sinusoidal pings with shaped pink/velvet-noise rain sheet + subtle fuselage canopy patter and gust swells (`study_03`).
- **Expected Player Impact**: Smooth, hypnotic, realistic cockpit rain immersion.
- **Implementation Complexity**: S (3 hours).
- **Required Assets or Dependencies**: Port `study_03` rain generator into `build_acoustic_bank.py`.
- **Licensing Considerations**: CC0-1.0 self-authored synthesis.
- **Performance Implications**: Reduces Opus size (`~65 KiB` vs `98 KiB`) with zero runtime change.
- **Acceptance Criteria**: Spectral inspection confirms zero periodic tonal spikes `> 1.2 kHz`; `wrapJump <= 0.015`.
- **Regression Risks**: Maintain crisp dynamic separation for thunder crack triggers above rain floor.
- **Validation Method**: Spectral flatness analysis + multimodal check vs `study_03`.

### `SND-013` (P1 / Wave B): Differentiate pilot weapon acoustics (Niko `20mm` rotary, Kyrie `e.rail`, Keystone heavy ordnance)
- **Current Behavior**: Weapon cues ignore `e.rail` and `e.ordnance` metadata, producing uniform synthesized bursts across pilots.
- **Supporting Evidence**: `src/audio.js` inspection + `event_coverage_matrix.json` metadata gaps + `study_04_weapon_differentiation.ogg`.
- **Limitation**: Loadout choice carries weak sonic identity.
- **Proposed Improvement**: Wire `e.rail` and `e.ordnance` flags to distinct transient/tail designs: tight mechanical rotary bark (Niko), railgun electromagnetic crack + capacitor whine (Kyrie), and heavy twin-pod cannon punch (Keystone), with `+-4%` pitch micro-jitter.
- **Expected Player Impact**: Pulling the trigger immediately reinforces chosen pilot fantasy.
- **Implementation Complexity**: M (1 day).
- **Required Assets or Dependencies**: 3 dry weapon transient profiles + pitch-jitter Web Audio layer.
- **Licensing Considerations**: CC0-1.0 baked transients + first-party DSP.
- **Performance Implications**: Bounded within `16`-voice `_oneShots` cap.
- **Acceptance Criteria**: `e.rail === true` selects distinct electromagnetic spectrum verified in Node tests; zero machine-gunning periodicity.
- **Regression Risks**: Cap continuous auto-fire rms below `-14 LUFS` on `sfxBus`.
- **Validation Method**: Unit payload test + live Chromium combat capture comparison against `study_04`.

### `SND-014` (P1 / Wave B): Add proximity & Doppler flyby audio for trains, convoys, cutters, interceptors, and dropships
- **Current Behavior**: Ambient ground/maritime traffic is completely silent, and fast enemy interceptor/dropship passes lack velocity Doppler pitch/filter curves.
- **Supporting Evidence**: `src/audio.js` entity loop inspection + Stage 3/4/6 live captures.
- **Limitation**: Moving vehicles feel disconnected from acoustics; missed high-speed threat awareness.
- **Proposed Improvement**: Pool up to `2` nearest ground/sea vehicle emitters (freight train clack, armored diesel track, cutter wake) plus dynamic closing-velocity Doppler pass on interceptors and dropships.
- **Expected Player Impact**: Rich, living world below the rotors and palpable dread as enemy jets scream past.
- **Implementation Complexity**: M (1.5 days).
- **Required Assets or Dependencies**: Nearest-2 vehicle emitter manager in `src/main.js` + lightweight Web Audio loops.
- **Licensing Considerations**: First-party DSP + CC0-1.0 transients.
- **Performance Implications**: Strictly bounded `<= 2` active emitters (`< 0.2 ms/frame`).
- **Acceptance Criteria**: `interceptorNearMiss` closing velocity produces smooth Doppler downshift; max active vehicle emitters `<= 2`.
- **Regression Risks**: Keep ambient vehicles `<= -24 LUFS` to preserve tactical cue clarity.
- **Validation Method**: Stage 4 bridgehead train pass + Stage 6 canyon jet pass captures.

### `SND-015` (P1 / Wave B): Layer Skyhook snatch, seamless rescue winch, and harmonically coherent boarding/offload cues
- **Current Behavior**: `winch_hoist.ogg` exhibits `0.1518` seam jump; Skyhook catch lacks distinct mechanical snap; `cabinBoard`/`offloadChime` play hardcoded D intervals regardless of mission biome.
- **Supporting Evidence**: `asset_signal_metrics.json` + `stage_01_harbor_heli.ogg` + `study_05`.
- **Limitation**: Core rescue fantasy sounds slightly glitchy at loop boundaries and occasionally out-of-key.
- **Proposed Improvement**: Re-bake seamless `winch_hoist.ogg` (`wrapJump <= 0.015`), ramp hoist tension pitch upward toward lock, add magnetic Skyhook latch clack, and lock boarding/offload warmth to active mission scale.
- **Expected Player Impact**: Every survivor extraction delivers crisp mechanical tactility and emotional payoff.
- **Implementation Complexity**: M (1 day).
- **Required Assets or Dependencies**: Re-baked `winch_hoist.ogg` + Skyhook transient + modal rescue synthesis.
- **Licensing Considerations**: CC0-1.0 self-authored assets.
- **Performance Implications**: Neutral.
- **Acceptance Criteria**: `winch_hoist.ogg` `wrapJump <= 0.015`; rescue cues match mission scale across all 10 stages.
- **Regression Risks**: Keep gentle `-2 dB` hover music ducking without choking nearby AA gunfire telemetry.
- **Validation Method**: `tests/hybrid-audio.test.mjs` scale compliance check + Stage 1 live rescue capture.

### `SND-016` (P1 / Wave B): Refine impact differentiation, shield deflection, and explosion sub/crack separation
- **Current Behavior**: `explosion_sub.ogg` holds `95.7%` energy `< 80 Hz` (`1.1%` mid); `shieldHit` is silent; impact/explosion cues lack mid-band punch.
- **Supporting Evidence**: `asset_signal_metrics.json` + `event_coverage_matrix.json`.
- **Limitation**: Explosions lose impact on small speakers and players cannot distinguish shield absorb from hull damage by ear.
- **Proposed Improvement**: Layer crisp dry `1-4 kHz` transient crack over controlled `45-140 Hz` punch (`study_04`), add bright metallic-crystalline `shieldHit` deflection, and reserve distinct low-frequency thump + alarm for unshielded hull hits.
- **Expected Player Impact**: High-clarity damage telemetry during intense flak/missile storms.
- **Implementation Complexity**: M (1 day).
- **Required Assets or Dependencies**: Re-baked dry explosion layers + shield synth envelope.
- **Licensing Considerations**: CC0-1.0 synthesis.
- **Performance Implications**: Neutral.
- **Acceptance Criteria**: `shieldHit` spectral centroid exceeds `playerDamage` by `>= 1.5 kHz`; explosion crack survives `180 Hz` HPF cleanly.
- **Regression Risks**: Wave A `-1.5 dB` limiter prevents multi-explosion clipping.
- **Validation Method**: Dual-cue centroid test + multi-explosion Chromium stress check.

### `SND-017` (P1 / Wave C): Wire 12 critical non-WP10 silent events (`wingmateRelay`, `chainArc`, `shieldHit`, hazards, clears)
- **Current Behavior**: `wingmateRelay`, `flakCleared`, `barricadeCleared`, `shieldHit`, `chainArc`, `interceptorNearMiss`, `crashImpact`, `mapImpact`, and non-storm `mapActive` produce no sound.
- **Supporting Evidence**: `event_coverage_matrix.json`.
- **Limitation**: Players receive zero audio feedback on key wingmate commands, obstacle clears, chain lightning, and thermal/EMP/flood hazards.
- **Proposed Improvement**: Author and connect responsive cues for all 12 events with smart `150-400 ms` per-event cooldowns.
- **Expected Player Impact**: Complete feedback loop across tactical abilities and dynamic map hazards.
- **Implementation Complexity**: M (1.5 days).
- **Required Assets or Dependencies**: Modular event handlers in `src/audio.js` + `src/main.js`.
- **Licensing Considerations**: First-party code + CC0-1.0.
- **Performance Implications**: Debounced execution minimizes CPU load.
- **Acceptance Criteria**: All 12 events emit verifiable audio node graphs in Chromium injection test.
- **Regression Risks**: Ensure hazard loops tear down reliably on mission win/abort.
- **Validation Method**: `tests/audio-coverage.test.mjs` + scripted Chromium event-injection run.

### `SND-018` (P1 / Wave C): Wire all 22 silent `WP-10` and `WP-11` scripted mission set-piece events
- **Current Behavior**: All `22` signature `WP-10` and `WP-11` events (`runawayTrainWarning`, `canyonRadarLock`, `frostlineWhiteout`, `lateMissionBreach`, `lateMissionFlood*`, `lateMissionEmp*`, `lateMissionCalderaPhase`, etc.) are unmapped.
- **Supporting Evidence**: `event_coverage_matrix.json`.
- **Limitation**: Major set-piece developments across Stages 3-10 lack signature dramatic audio cues.
- **Proposed Improvement**: Map all 22 set-pieces to 4-5 reusable modular Opus accents + stage-specific Web Audio sweeps (train horn + rail groan, canyon radar sweep, whiteout gale howl, dam breach rush, EMP pulse drop, caldera surge).
- **Expected Player Impact**: Scripted campaign set-pieces land with cinematic authority.
- **Implementation Complexity**: L (2 days).
- **Required Assets or Dependencies**: 22 wired dispatch cases + `<= 100 KiB` modular Opus accents.
- **Licensing Considerations**: CC0-1.0 / first-party synthesis.
- **Performance Implications**: Low (low-frequency narrative event density).
- **Acceptance Criteria**: Zero unmapped `WP-10`/`WP-11` events remain; alerts gently duck music `-3 dB` without affecting `aircraftBus`.
- **Regression Risks**: Keep total set-piece Opus payload compact (`<= 100 KiB`).
- **Validation Method**: Automated trigger matrix across Stages 3-10 set-piece emitters.

---

## P2: Environmental Soundscapes, Adaptive Score & Boss Identities (`SND-019`..`SND-026`)

### `SND-019` (P2 / Wave C): Author distinctive spatial ambient beds for the 5 currently silent missions
- **Current Behavior**: Stages 1 (`harbor`), 3 (`canal`), 4 (`bridgehead`), 6 (`canyon`), and 9 (`citadel`) have no weather/biome ambience track (`mission.weather` null).
- **Supporting Evidence**: `live_listening_telemetry.json` + `src/world-themes.js`.
- **Limitation**: Clear-sky stages sound clinically dry compared to weather missions.
- **Proposed Improvement**: Add subtle (`-26 to -22 LUFS`) altitude-reactive spatial biome beds and sparse landmark textures (Harbor foghorn/waves, Canal barge machinery, Bridgehead distant thuds, Canyon wind shear, Citadel substation hum).
- **Expected Player Impact**: Unmistakable acoustic sense of place on all 10 stages.
- **Implementation Complexity**: M (1.5 days).
- **Required Assets or Dependencies**: 5 compact dry spatial bed loops (`~35-45 KiB` Opus each).
- **Licensing Considerations**: CC0-1.0 self-authored synthesis.
- **Performance Implications**: Only 1 mission ambience stream runs per stage.
- **Acceptance Criteria**: Ambience=100% / Effects=0% / Music=0% produces `-28 to -21 LUFS` distinct biome signatures on Stages 1, 3, 4, 6, 9.
- **Regression Risks**: Dip `1-4 kHz` by `-6 dB` so UI/RWR alerts stay foregrounded.
- **Validation Method**: Live Chromium isolated `ambienceBus` captures across Stages 1, 3, 4, 6, 9.

### `SND-020` (P2 / Wave C): Upgrade storm/snow/ash beds on 5 weather missions with gust & altitude dynamics
- **Current Behavior**: Stages 2, 5, 7, 8, and 10 loop weather tracks statically without altitude or squall reactivity (`stage_07 LRA = 0.9 LU`).
- **Supporting Evidence**: `live_listening_telemetry.json` and Stage 5/7/10 listening notes.
- **Limitation**: Static beds fatigue listeners and squash macro dynamic contrast.
- **Proposed Improvement**: Bind wind filter cutoff and gust LFO amplitude to helicopter altitude, forward speed, and scripted storm waves, separating crisp Frostline ice sleet from Foundry volcanic ash crackle and Stormbreak open-ocean gusts.
- **Expected Player Impact**: Dynamic environmental tension that responds directly to player flight envelope.
- **Implementation Complexity**: M (1 day).
- **Required Assets or Dependencies**: Dynamic altitude/gust parameter modulation in `src/audio.js`.
- **Licensing Considerations**: First-party DSP + CC0-1.0 textures.
- **Performance Implications**: Minimal (`2` smooth param updates/frame).
- **Acceptance Criteria**: Weather beds achieve dynamic `LRA >= 3.0 LU` across simulated squall and altitude sweeps.
- **Regression Risks**: Clamp peak thunder crack gain safely below `-2.0 dBTP`.
- **Validation Method**: Chromium isolated ambience-bus measurement across gust sweep.

### `SND-021` (P2 / Wave C): Implement `Afterlight` blackout vacuum drop and distant spatial emergency sirens
- **Current Behavior**: Power grid failures lack dramatic pre-collapse suck-out, and industrial/urban zones lack distant civil-defense texture.
- **Supporting Evidence**: `src/blackout-ring.js` audit + Stage 1/4/7/10 captures.
- **Limitation**: Title theme ("Afterlight") under-delivers acoustically during sector blackouts.
- **Proposed Improvement**: Trigger a `1.2 s` blackout power-down cascade (sub-transformer slump -> `250 ms` vacuum drop -> `blackoutRing` breaker boom) plus sparse `<= 1.6 kHz` low-passed distant city sirens post-outage.
- **Expected Player Impact**: Iconic signature audio moment whenever city grids go dark.
- **Implementation Complexity**: M (1 day).
- **Required Assets or Dependencies**: Transformer spin-down envelope + distant LPF siren cue.
- **Licensing Considerations**: CC0-1.0 / first-party DSP.
- **Performance Implications**: Neutral.
- **Acceptance Criteria**: Blackout drops music+ambience `>= 12 dB` cleanly for `1.0-1.2 s`; distant sirens stay `<= 1.6 kHz` LPF and `<= -26 LUFS` so never confused with SAM alerts.
- **Regression Risks**: Strictly prohibit siren center frequencies inside `1.3-2.4 kHz` RWR alert window.
- **Validation Method**: Triggered blackout waveform envelope verification + spectral comparison against `sam_lock_alert.ogg`.

### `SND-022` (P2 / Wave C): Differentiate Hangar/HUD micro-interactions and add Settings slider audition chirp
- **Current Behavior**: Settings sliders provide no real-time audio audition while dragged/released, Hangar tabs/switches share generic synth pops, and `cabinFull` lacks clear distinction.
- **Supporting Evidence**: `rec_01_hangar_ui_and_settings.ogg` waveform and modal listening review.
- **Limitation**: Calibrating audio volumes requires entering flight first; menus lack aviation switchgear tactility.
- **Proposed Improvement**: Define a unified military-avionics UI family (focus tick, select switch, launch canopy lock, cancel thud, cabinFull chime, and debounced `250 ms` bus-accurate test chirp on Settings slider release).
- **Expected Player Impact**: Polished AAA menu feel and effortless volume tuning.
- **Implementation Complexity**: S (4 hours).
- **Required Assets or Dependencies**: Procedural UI family routed via `playUi()` in `src/audio.js`.
- **Licensing Considerations**: First-party code.
- **Performance Implications**: Zero ongoing overhead.
- **Acceptance Criteria**: Adjusting any slider emits an audition cue routed strictly through its own bus (`effectsBus`, `ambienceBus`, `musicBus`).
- **Regression Risks**: Keep hover ticks `<= -26 LUFS` so keyboard/mouse scanning stays gentle.
- **Validation Method**: Live Chromium `rec_01` UI/Settings capture verification.

### `SND-023` (P2 / Wave D): Activate `mission.musicFamily` across 5 harmonic suites, Hangar Nocturne, and Victory Finale
- **Current Behavior**: `src/missions/registry.js` declares distinct `musicFamily` strings, yet `src/audio.js` locks every stage to `94 BPM` (`NOTE_STEP = 60/94/2`) and leaves Hangar and `showVictory()` silent.
- **Supporting Evidence**: `src/audio.js` sequencer code + `rec_01` Hangar capture.
- **Limitation**: Campaign progression feels sonically static across vastly different biomes and dramatic stakes.
- **Proposed Improvement**: Wire `mission.musicFamily` to 5 tailored tempo/groove suites (`76-126 BPM`) plus gentle `72 BPM` Hangar Nocturne pad and uplifting Campaign Victory theme on `showVictory()`.
- **Expected Player Impact**: Each campaign chapter carries memorable musical pacing and emotional closure at victory.
- **Implementation Complexity**: L (2-3 days).
- **Required Assets or Dependencies**: 5 arrangement patterns + Hangar/Victory chart definitions in `src/audio.js`.
- **Licensing Considerations**: 100% original first-party composition.
- **Performance Implications**: Uses existing lookahead scheduler (`<= 0.1 ms/tick`).
- **Acceptance Criteria**: Sequencer BPM and chord progressions track `mission.musicFamily` (`76` through `126 BPM`); Hangar and Victory states trigger dedicated musical cues.
- **Regression Risks**: Instant clean reset on quick mission Retry without overlapping phrases.
- **Validation Method**: Sequencer unit tests across all `musicFamily` strings + live Chromium captures.

### `SND-024` (P2 / Wave D): Introduce hybrid sampled Opus instrument stems (`~750 KiB`) and vertical intensity layers
- **Current Behavior**: Music engine outputs pure triangle/sawtooth/square Web Audio oscillators (`LRA = 0.9-2.6 LU`).
- **Supporting Evidence**: `live_listening_telemetry.json` LRA telemetry + `stage_01..10` listening review + `study_06_afterlight_adaptive_score_vertical.ogg`.
- **Limitation**: Raw oscillators cause rapid listener fatigue and feel thin relative to the 3D Afterlight visuals.
- **Proposed Improvement**: Bake `~750 KiB` of dry CC0-1.0 / Apache-2.0 (`ACE-Step v1-3.5B` offline stems) multi-sampled pads, analog bass plucks, felt/bell mallets, and taiko/industrial percussion (`4` vertical intensity tiers: Recon, Rescue, Combat, Boss), keeping total SFX+Music bundle `~1.43 MiB <= 1.6 MiB`.
- **Expected Player Impact**: Studio-grade neo-noir aerial soundtrack with broad `5.5-9.0 LU` dynamic motion and zero runtime bloat.
- **Implementation Complexity**: L (3-4 days).
- **Required Assets or Dependencies**: `~750 KiB` Opus stem/multi-sample instrument bank baked offline.
- **Licensing Considerations**: Apache-2.0 (`ACE-Step v1-3.5B`), MIT (`1.5`), or CC0-1.0 ONLY; `YuE2` and `MusicGen` strictly excluded due to `CC-BY-NC` non-commercial clauses.
- **Performance Implications**: Total audio bundle `~1.43 MiB`; peak `4` active stereo stem players.
- **Acceptance Criteria**: Total SFX+Music Opus payload `<= 1.6 MiB`; live mix LRA reaches `5.5-9.0 LU`; oscillator fallback passes in Node tests.
- **Regression Risks**: Ensure pre-load race never produces half-mute music if stems finish decoding mid-mission (crossfade smoothly).
- **Validation Method**: `study_06` listening benchmark + Chromium 10-stage LRA audit + `AUDIO-PROVENANCE.md` SHA-256 verification.

### `SND-025` (P2 / Wave D): Design intentional silence pockets and vertical tension/release transitions
- **Current Behavior**: Musical percussion and bass loop continuously without breathers before boss entrances or after rescue completions.
- **Supporting Evidence**: `live_listening_telemetry.json` (`stage_07 LRA = 0.9 LU`).
- **Limitation**: Continuous rhythmic drive blunts emotional contrast during pivotal boss or rescue moments.
- **Proposed Improvement**: Add bar-quantized negative-space transitions: `0.8 s` eye-of-the-storm pause prior to Boss Theme drop, warm acoustic exhale after rescue offload, and `1.2 s` blackout drop (`SND-021`).
- **Expected Player Impact**: Contrast turns boss drops and survivor rescues into genuine emotional peaks.
- **Implementation Complexity**: M (1 day).
- **Required Assets or Dependencies**: Adaptive state transition scheduler in `src/audio.js`.
- **Licensing Considerations**: First-party code.
- **Performance Implications**: Neutral.
- **Acceptance Criteria**: Boss spawn triggers clean `0.6-0.9 s` rhythm mute prior to boss downbeat; timeout safeguard prevents permanent ducking (`max 1.8 s`).
- **Regression Risks**: Fast death during transition must immediately restore normal menu/lose stinger routing.
- **Validation Method**: Phase transition unit test + Stage 10 pre-boss Chromium capture.

### `SND-026` (P2 / Wave D): Author 10 distinct boss encounter audio identities and 50%-HP phase escalations
- **Current Behavior**: Every campaign boss shares the same low-heavy `boss_horn` and generic escalated oscillator pattern.
- **Supporting Evidence**: `src/audio.js` boss cue logic + `stage_01..10` inspection.
- **Limitation**: Repeated bosses blur together audibly rather than crowning each unique stage biome.
- **Proposed Improvement**: Combine repaired mid-present `boss_horn.ogg` with `10` bespoke boss motif signatures, distinct engine/reactor beds, armor-break shatter cues, and dynamic `50%` HP half-time-to-double-time phase stingers.
- **Expected Player Impact**: Every stage finale commands distinct theatrical tension.
- **Implementation Complexity**: L (2-3 days).
- **Required Assets or Dependencies**: 10 boss motif definitions + 3-4 compact heavy-mechanical Opus accents.
- **Licensing Considerations**: CC0-1.0 / first-party synthesis.
- **Performance Implications**: Strictly 1 boss signature active at once.
- **Acceptance Criteria**: Stages 1-10 yield 10 measurably distinct boss spectral/melodic signatures; phase transitions never exceed `-1.5 dBTP`.
- **Regression Risks**: Keep boss signature bed attenuated below RWR SAM alerts.
- **Validation Method**: Scripted boss-spawn sweep across Stages 1, 5, 7, 10.

---

## P3: Optional Radio Comms, Listener Presets & Regression Gates (`SND-027`..`SND-030`)

### `SND-027` (P3 / Wave E): Add optional offline MIT `chatterbox-tts` VHF radio callouts paired 1:1 with captions
- **Current Behavior**: Game contains zero spoken voice audio; radio alerts appear only as short text banners or generic radio static.
- **Supporting Evidence**: HUD inspection + Orion research vault audit confirming `chatterbox-tts 0.1.7` MIT commercial rights.
- **Limitation**: Players engrossed in intense dogfights frequently miss silent corner text notifications.
- **Proposed Improvement**: Pre-bake `24-32` concise (`<= 1.5 s`) synthetic VHF tactical radio lines offline via MIT `chatterbox-tts 0.1.7` (`~240 KiB` Opus, `350-2900 Hz` bandpass + radio click), add `Radio Voice (On / Brief / Off)` setting, mirror 1:1 with captions, and document embedded PerTh watermark.
- **Expected Player Impact**: Authentic tactical cockpit comms boost immersion and situational responsiveness with full subtitle accessibility.
- **Implementation Complexity**: L (3 days offline bake + caption queue + toggle).
- **Required Assets or Dependencies**: Offline `chatterbox-tts 0.1.7` pipeline + `~240 KiB` optional voice pack (no runtime inference).
- **Licensing Considerations**: MIT-licensed model; synthetic original persona only (no unauthorized person cloning); disclose PerTh watermark in `AUDIO-PROVENANCE.md`.
- **Performance Implications**: Optional `~240 KiB` fetch skipped completely when `Radio Voice = Off`.
- **Acceptance Criteria**: 1:1 caption parity; single-channel priority queue prevents overlapping speech (`>= 4 s` cooldown on non-urgent lines); `Off` performs zero voice network fetches.
- **Regression Risks**: Repetitive banter in Endless mode; mitigated cleanly via `Brief` setting.
- **Validation Method**: Voice queue priority unit test + caption parity harness + `AUDIO-PROVENANCE.md` watermark check.

### `SND-028` (P3 / Wave E): Expose Dynamic Range (`Full Theater` vs `Night / Laptop`) & Spatialization (`HRTF` vs `Clean Stereo`) toggles
- **Current Behavior**: Compressor and HRTF panning settings are fixed globally regardless of output device or listening environment.
- **Supporting Evidence**: `live_listening_telemetry.json` showing up to `-5.59 dB` drop on `<180 Hz` small speakers vs headphone headroom.
- **Limitation**: One-size-fits-all mastering compromises either laptop intelligibility or open-back headphone punch.
- **Proposed Improvement**: Expose Settings toggles for Dynamic Range Preset (`Full Theater` vs `Night / Laptop Speakers`) and Spatialization (`HRTF` vs `Clean Stereo`) stored in `localStorage`.
- **Expected Player Impact**: Seamless hardware adaptation from late-night laptop sessions to immersive headphone play.
- **Implementation Complexity**: M (1 day).
- **Required Assets or Dependencies**: Dual EQ/compressor presets + stereo spatial fallback in `src/audio.js`.
- **Licensing Considerations**: First-party code.
- **Performance Implications**: `Clean Stereo` lowers mobile/low-end CPU utilization.
- **Acceptance Criteria**: `Night / Laptop` preset achieves `Spk180 >= -2.5 dB`; `Clean Stereo` creates `0` `HRTF` `PannerNodes`.
- **Regression Risks**: Preset switching must preserve current Effects/Ambience/Music slider gains.
- **Validation Method**: Settings persistence test + live Chromium `Spk180` preset comparison.

### `SND-029` (P3 / Wave E): Deploy automated 4-Gate audio CI & pre-release acceptance suite
- **Current Behavior**: Current tests inspect MockAudioContext basics and static flags while allowing bus misrouting (`SND-001`), `37` silent events (`SND-002`), `+7.54 dB` phase inversion (`SND-005`), and `0.3706` loop ticks (`SND-008`) to pass `604/604`.
- **Supporting Evidence**: Existing unit tests `tests/hybrid-audio.test.mjs`, `tests/audio-cleanup-pass3.test.mjs`, and `tests/phase2-audio-synesthesia.test.mjs`.
- **Limitation**: No automated safety net protects audio quality against silent gameplay regressions.
- **Proposed Improvement**: Implement Deliverable 11's 4-Gate framework: Gate 1 Node coverage & routing contract, Gate 2 Offline asset wrap/LUFS/mono check, Gate 3 Chromium live PCM telemetry soak, Gate 4 Static `key`-property & long-dash guard.
- **Expected Player Impact**: Sustains studio audio quality permanently as features evolve.
- **Implementation Complexity**: M (1.5 days).
- **Required Assets or Dependencies**: CI & pre-release scripts reusing audit harness.
- **Licensing Considerations**: First-party repo test code.
- **Performance Implications**: Gate 1+4 run `< 5 s` in standard `npm test`.
- **Acceptance Criteria**: Intentional fault-injection canaries for silent events, bus leaks, loop jumps, and phase inversions reliably fail closed.
- **Regression Risks**: Isolate Chromium/FFmpeg Gate 2-3 checks cleanly from pure Node `npm test` so lightweight CI runners stay fast.
- **Validation Method**: Negative canary testing across Gates 1-4.

### `SND-030` (P3 / Wave E): Execute full Release Audio Soak and Dan & Elisabeth physical listening sign-off
- **Current Behavior**: WSLg PulseAudio refused connection during this audit; evaluation used live Chromium stereo Web Audio PCM captures + multimodal `.ogg` listening + EBU R128 telemetry rather than analog speakers/headphones.
- **Supporting Evidence**: Hardware boundary verified during Step 3 capture phase and documented in Deliverables 01, 04, and 11.
- **Limitation**: Automated signals and AI multimodal evaluation cannot substitute for physical human ear fatigue, analog transducer behavior, and final artistic judgment.
- **Proposed Improvement**: Execute full Gate 1-3 regression across all 10 stages post-Wave D, followed by a structured 30-minute physical listening review on both reference headphones and bare laptop speakers with Dan and Elisabeth.
- **Expected Player Impact**: Verified ship-ready emotional craft and comfort across real player setups.
- **Implementation Complexity**: S (2-3 hours execution + structured human review).
- **Required Assets or Dependencies**: Final release candidate + Deliverable 11 acceptance checklist.
- **Licensing Considerations**: N/A.
- **Performance Implications**: Confirms `0` audio glitches/dropouts over 15-minute sustained combat/rescue soak.
- **Acceptance Criteria**: Automated targets pass (`-16 to -14 LUFS`, `<= -1.5 dBTP`, `LRA 5.5-9.0 LU`, `Spk180 >= -3.2 dB`) AND Dan & Elisabeth grant final listening approval on headphones and speakers.
- **Regression Risks**: Never generalize green CI telemetry into subjective completion without human sign-off.
- **Validation Method**: Signed Release Listening Checklist on real desktop/laptop speakers and headphones.
