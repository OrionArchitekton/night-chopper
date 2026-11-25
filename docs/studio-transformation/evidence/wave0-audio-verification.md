# Wave 0 Audio Verification, Tooling Inventory, and SND-001..SND-030 Execution Plan

- **Program:** Night Chopper: Afterlight 3D - Complete Studio Transformation
- **Specialist Lane:** Agent 03 - Audio and Music Director (`audio-dir`)
- **Worktree & Branch:** `/home/orion/.worktrees/codex/nc-studio-audio` (`codex/nc-studio-audio`)
- **Verified Baseline Commit:** `4d15f5905ea6d9090221573881b4846c6dc89bc7` (`v7.0.0`)
- **Baseline Test Suite:** `604 / 604` passing (`node --test tests/*.test.mjs` on Node `v22.22.0`)
- **Source Audit References:**
  - `/home/orion/.worktrees/codex/night-chopper-audio-audit-20261125/docs/audio-audit-20261125/` (`00`..`12`, `backlog.json`, `measurements/`, `prototypes/`, `recordings/`, `tools/`)
  - `/home/orion/src/orion-estate/knowledge-vault/research/2026-11-25-night-chopper-afterlight-audio-audit.md`

---

## 1. Local Audio Production & Analysis Tooling Probe (Astraeus-01)

Live CLI and Python/Node environment verification executed on `2026-11-25`:

| Tool / Runtime | Path & Observed Version | Status | License & Commercial Output Gate | Role in Transformation |
|---|---|---|---|---|
| **Node.js + Test Runner** | `/home/orion/.nvm/versions/node/v22.22.0/bin/node` (`v22.22.0`, `npm 10.9.4`) | **READY** | MIT | Offline DSP buffer checks, `MockAudioContext` routing/voice/spatial tests, static AST/regex event-coverage gates, Vite build (`vite 7.1.0`). |
| **FFmpeg + FFprobe (`libopus`)** | `/usr/bin/ffmpeg` & `/usr/bin/ffprobe` (`6.1.1-3ubuntu5`, `libopus 1.4`) | **READY** | LGPL/GPL CLI (encoded `.ogg` outputs unencumbered) | Deterministic bitexact Opus encoding (`-fflags +bitexact -c:a libopus` at `48000 Hz`), ITU-R BS.1770 `ebur128=peak=true` loudness/True-Peak metering, `astats`, `180 Hz` HPF small-speaker simulation. |
| **SoX** | `/usr/bin/sox` (`SoX v14.4.2`) | **READY** | GPLv2 CLI (processed audio outputs unencumbered) | Deterministic zero-dither (`-D`) gain staging and auxiliary offline shaping where needed. |
| **System Python + NumPy** | `/usr/bin/python3` (`Python 3.12.3`, `numpy 1.26.4`, stdlib `wave`) | **READY** | PSF / BSD-3-Clause | Zero-dependency deterministic physical-model synthesis, FFT zero-phase EQ/HPF, circular loop crossfading, and WAV/Opus verification. |
| **Audio DSP Python Venv** | `/home/orion/.venvs/media-factory-audio-cpu/bin/python3` (`numpy 2.5.5`, `scipy 1.18.1`, `soundfile 0.14.0`, `torchaudio 2.8.0+cpu`) | **READY** | BSD / MIT | Zero-phase `scipy.signal` filtering, direct floating-point Ogg Opus decode via `libsndfile`, oversampled peak & spectral flatness verification. |
| **Loudness & Offline TTS Venv** | `/home/orion/.local/share/talking-plants-tts/venv/bin/python3` (`scipy 1.17.1`, `librosa 0.11.0`, `soundfile 0.14.0`, `pyloudnorm 0.2.0`, `soxr 1.1.0`, `chatterbox-tts 0.1.7`) | **READY** | MIT (`chatterbox-tts` code + weights) | ITU-R BS.1770 `pyloudnorm` verification and Wave 3 (`SND-027`) offline pre-baked VHF radio callouts (`<= 240 KiB` optional pack; synthetic non-cloning voice persona; mandatory PerTh neural watermark disclosure in `AUDIO-PROVENANCE.md`). |
| **Standalone `opusenc` / `fluidsynth`** | Not installed in `$PATH` (`NOT FOUND`) | **COVERED** | n/a | Fully covered by `ffmpeg -c:a libopus -fflags +bitexact` + `ffprobe` (`initial_padding=312` inspection) and Python physical-model / FM / modal / waveguide multi-sample synthesis. |
| **Estate Shared CC0 SFX Library** | `/home/orion/src/orion-estate/personal-brand/dan-mercede/video/video-production-kit/catalog/shared-sfx/` | **VERIFIED** | `CC0-1.0` (`credit_required: false`, Kenney packs) | Optional commercial-safe mechanical/UI transient source; all primary Night Chopper assets remain 100% deterministic first-party `CC0-1.0`. |
| **Music Generation Models** | Atlas lab (`ACE-Step v1-3.5B` Apache-2.0 / `1.5` MIT) vs `YuE2` / `MusicGen` | **GATED** | `ACE-Step v1-3.5B` commercial-safe; **`YuE2` & `MusicGen` BARRED (`CC-BY-NC`)** | Never use `YuE2` or `MusicGen`. All Wave 1-3 Night Chopper score stems use 100% first-party procedural + deterministic `CC0-1.0` synthesized Opus multi-samples (or receipted `ACE-Step v1-3.5B` Apache-2.0 stems). |

---

## 2. Baseline Verification Against `src/audio.js`, `src/audio-samples.js`, and `public/audio/`

All `30` findings (`SND-001`..`SND-030`) were re-probed directly against the clean `4d15f59` checkout on `codex/nc-studio-audio`:

### 2.1 Verified Code-Level Root Causes
1. **Bus Misrouting (`SND-001`):** `src/audio.js:247-249` wires `this.rotorBus.connect(this.ambienceDeMaskFilter)` alongside `this.weatherBus`, feeding `ambienceDuckGain -> ambienceBus`. Setting `Ambience = 0%` with `SFX = 100%` silences the player's helicopter/airplane (`-22.11 dBFS -> -92.63 dBFS` in `rec_13`), contradicting `src/main.js:663` (`"Effects bus: Weapons, engines and alerts"`), while every `_triggerDuck()` pumps the player's engine by `-5.0 dB`. Notably, `tests/hybrid-audio.test.mjs:372` previously asserted `rotorBus -> ambienceDeMaskFilter`, masking the bug in CI.
2. **Event Coverage Gap (`SND-002`, `SND-017`, `SND-018`):** Across `src/**/*.js`, `128` unique `emit()` event types exist, `src/audio.js` defines `81` switch cases, and `src/main.js` dispatches only `29` literal `audio.play()` names plus partial pass-through arrays. Exactly `37` gameplay/mission events (`wingmateRelay`, `wingmateJoined`, `crashImpact`, `flakCleared`, `barricadeCleared`, `shieldHit`, `chainArc`, `interceptorNearMiss`, `mapImpact`, non-storm `mapActive`, `contractComplete`, `contractReset`, `signalAcquired`, `respawn`, `pickupDrop`, `tenderCrossing`, `radioDrop`, `dropshipDeployed`, plus all `5` `WP-10` early set-piece events and all `14` `WP-11` late set-piece events) have zero audio triggers.
3. **Paused UI Gate Bug (`SND-003`):** `src/main.js:608` calls `audio.setPaused(true)` immediately before `audio.play('endlessDraft')`, and `src/main.js:620` calls `audio.play('perkPicked')` before `resume()`. In `src/audio.js:1104`, `_canPlay()` requires `!this.paused`, AND `src/audio.js:1003` ramps `this.master.gain` to `0` while paused, dropping both cues completely.
4. **Orphaned Asset & Handler (`SND-004`):** `public/audio/water_splash.ogg` (`10,523 B`) is fetched and decoded on every gesture unlock (`src/audio-samples.js:20`) and wired to `case 'waterSplash'` (`src/audio.js:1431`), yet has `0` callers in `src/main.js` (`crashImpact` at `src/game.js:1991` is unwired). Likewise, `src/blackout-ring.js:14` emits `blackoutRing`, and `src/audio.js:1630` defines `case 'blackoutRing'`, but `src/main.js` never dispatches it.
5. **Haas Phase Inversion (`SND-005`):** `dev/audio_bake/build_acoustic_bank.py:443` applies `r = np.roll(sig, 18) * 0.85` (`0.375 ms` delay at `48 kHz`) to `1320-2220 Hz` tones. Decoded measurement confirms `Side/Mid = +7.54 dB` and `stereoCorrelation = -0.7003`, causing severe mono-sum comb cancellation right on the missile-lock fundamental.
6. **Chromatic Stinger Clashes & Dead `musicFamily` (`SND-006`, `SND-023`):** `src/audio.js:1556-1608` hardcodes D-minor/D-major MIDI notes (`[62,65,69,74,77,81,86]`, `[69,65,62,57]`, plus baked D5-A5 in `cabin_board.ogg` and `offload_chime.ogg`) across `cold` (E minor), `canyon` (C minor), and `hot` (A minor/Phrygian) missions. Meanwhile, `audioProfile.musicFamily` and `tempoBpm` in `src/missions/registry.js` are never consumed by `AudioEngine` (`NOTE_STEP = 60/94/2` fixed).
7. **Spatialization Churn, Double Rolloff/Reverb, & Uncapped Sample Voices (`SND-007`):** `src/audio.js:1744-1775` allocates an `HRTF` `PannerNode` whenever `spatial.distance` is finite - including `distance: 0` on player cannon fire (`~18` `HRTF` nodes/sec). Synth voices stack `distanceVolume()` (`1 - d/120`) + `PannerNode` `inverse` rolloff + `airCutoff` LPF, while `AcousticSampleBank.playOneShot` (`src/audio-samples.js:64,203`) uses `StereoPannerNode` only and has no voice cap on `_oneShots`. Offline `CUE_SPECS` (`build_acoustic_bank.py:499-509`) bakes `sox reverb` into dry impacts before runtime `ConvolverNode` + `170 ms` `DelayNode`.
8. **Loop Seam Clicks, Double 520 Hz Cut, Missing Brickwall Limiter, & Sub-Bass Tilt (`SND-008`, `SND-009`, `SND-011`, `SND-012`):**
   - `build_acoustic_bank.py` runs `_crossfade_loop()` *before* `sox highpass ... equalizer 520`, yielding decoded Opus loop wrap jumps of `0.37059` (`prop_engine_loop`), `0.29064` (`rotor_main_loop`), `0.20515` (`rotor_turbine_loop`), `0.15180` (`winch_hoist`), and `0.09230` (`rain_ambience_loop`).
   - `520 Hz` is cut `-4` to `-8 dB` in `CUE_SPECS` and another `-5.5 dB` in `ambienceDeMaskFilter` (`-9.5` to `-13.5 dB` total).
   - `this.compressor` (`6:1` @ `-14 dB`) connects straight to `ctx.destination` with no brickwall safety limiter (`-1.5 dB`, `20:1`, `1 ms`).
   - `src/audio.js:1079` sets `rotorTurbine` volume with `(0.55 + 0.45 * heliWeight)`, bleeding `55%` helicopter turboshaft whine onto `SF-12` fixed-wing flight (`SND-009`).
   - `rain_ambience_loop.ogg` (`98,291 B`) synthesizes `560` discrete sine-chirp droplets (`Side/Mid = -0.59 dB`, `corr = 0.0688`).
   - `boss_horn.ogg` has `74.64%` energy `<80 Hz`, `0.52%` in `500-2200 Hz`, and `np.roll(horn, 110)` (`Side/Mid = -2.81 dB`); `explosion_sub.ogg` has `95.67%` `<80 Hz` and `1.12%` in `500-2200 Hz`.

### 2.2 Baseline Acoustic Summary Table (`4d15f59`)

| Metric | Baseline Value (`4d15f59`) | Target Studio Bar |
|---|---|---|
| Total Opus Asset Payload (`public/audio/`) | `15` files, `412,144 B` (`402.5 KiB`) | `<= 1.6 MiB` core (`<= 2.0 MiB` hard cap) |
| Pre-Gesture `AudioContext` / Network Fetches | `0` contexts / `0` fetches | `0` contexts / `0` fetches (preserved) |
| Flight Level (`Ambience=0%, Music=0%, SFX=100%`) | `-92.63 dBFS` (**BROKEN: muted**) | `>= -35.0 dBFS` (active aircraft isolated on `sfxBus`) |
| `sam_lock_alert.ogg` `Side/Mid` & Correlation | `+7.54 dB` / `-0.7003` (**PHASE INVERTED**) | `<= -6.0 dB` / `>= +0.85` |
| `boss_horn.ogg` Midrange (`500-2200 Hz`) & `Side/Mid` | `0.52%` / `-2.81 dB` | `>= 15.0%` / `<= -6.0 dB` |
| Decoded Loop Seam `wrapStepDelta` (5 loops) | `0.09230` to `0.37059` | `<= 0.01500` across all loops |
| Master Ceiling Limiter | None (`6:1` soft-knee compressor only) | Post-compressor brickwall limiter (`-1.5 dB`, `20:1`, `1 ms` attack) |
| Emitted Gameplay Event Audio Coverage | `91 / 128` (`37` silent + `2` pause-dropped) | `128 / 128` accounted (`100%` voiced or explicit meta allowlist) |
| Live Stage Loudness / `LRA` / `Spk180` | `-15.0..-16.9 LUFS` / `0.9..2.6 LU` / `-4.71..-5.59 dB` | `-16.5 +/- 1.5 LUFS` / `5.5..9.0 LU` / `>= -3.2 dB` |

---

## 3. Master Execution Plan for All 30 Audio Findings (`SND-001`..`SND-030`)

Every single `SND-*` finding from Audit C (`backlog.json`) is assigned below with zero silent deferrals:

| ID | Pri | Audit Title | Program Wave | Execution Package & Owned Files | Verification Gate |
|---|---|---|---|---|---|
| `SND-001` | P0 | Decouple `rotorBus` into dedicated `aircraftBus -> sfxBus` | **Wave 1 (Implemented)** | `src/audio.js`: route `rotorBus -> aircraftDuckGain (-1.2 dB max) -> aircraftBus -> sfxBus`; keep `weatherBus` isolated on `ambienceDeMaskFilter -> ambienceDuckGain -> ambienceBus`. | `tests/hybrid-audio.test.mjs` + bus isolation check |
| `SND-002` | P0 | Wire 37 silent gameplay, `WP-10`, and `WP-11` set-piece events | **Wave 1 Contract + Wave 2 Wiring** | **Wave 1:** Implement all 37 handlers + `AUDIO_EVENT_CONTRACT` + `dispatchGameAudioEvent()` in `src/audio.js` + `tests/audio-coverage.test.mjs`. **Wave 2:** 1-call hookup in `src/main.js:handleEvents()`. | `tests/audio-coverage.test.mjs` (`128/128` events) |
| `SND-003` | P0 | Fix `endlessDraft` and `perkPicked` muted by `paused=true` gate | **Wave 1 (Implemented)** | `src/audio.js`: add dedicated `uiBus -> sfxBus` bypassing world pause gate while respecting `muted`/`_hidden`/`master`/`sfx` sliders; allowlist `endlessDraft`, `perkPicked`, `ui*`, `visorToggle`, plus `playUi()`. | `tests/hybrid-audio.test.mjs` (`paused=true` UI test) |
| `SND-004` | P0 | Wire orphaned `water_splash.ogg` and dropped `blackoutRing` handler | **Wave 1 Contract + Wave 2 Wiring** | **Wave 1:** Add `crashImpact` (`water_splash.ogg` over water w/ `1.5s` cooldown vs ground crunch on land) & 3-phase `blackoutRing` (`charging`/`interrupted`/`released`) in `src/audio.js` + `dispatchGameAudioEvent()`. **Wave 2:** `src/main.js` dispatch + `src/game.js:1991` `overWater` flag. | `tests/audio-coverage.test.mjs` + unit tests |
| `SND-005` | P0 | Fix `sam_lock_alert.ogg` Haas phase-inversion (`+7.54 dB` Side/Mid) | **Wave 1 (Implemented)** | `dev/audio_bake/build_acoustic_bank.py`: remove `np.roll(sig, 18)`, author mono-centered military RWR dual-sweep (`Side/Mid <= -12 dB`, `corr >= 0.95`), rebake `public/audio/sam_lock_alert.ogg`. | `dev/audio_bake/verify_audio_bank.py` + `tests/hybrid-audio.test.mjs` |
| `SND-006` | P0 | Pitch-lock `win`, `lose`, `cabinBoard`, and `offloadChime` stingers to mission key | **Wave 1 (Implemented)** | `src/audio.js` + `build_acoustic_bank.py`: split mechanical `cabin_board`/`offload_chime` foley from runtime modal scale-degree synthesizer (`getHarmonicContext`, `degreeToMidi`) across all biome keys (`D`, `C`, `F`, `E`, `A`). | `tests/hybrid-audio.test.mjs` pitch-class set assertions |
| `SND-007` | P1 | Fix double distance attenuation, double reverb, player `HRTF` churn, and `16`-voice cap | **Wave 1 (Implemented)** | `src/audio.js`: bypass `createPanner()` when `distance < 2.0` or `spatialMode === 'stereo'`; set `PannerNode` directional-only so attenuation applies once (`computeSpatialCue`); strip baked `sox reverb` from `CUE_SPECS`; `src/audio-samples.js`: `maxOneShots = 16` with priority-aware voice stealing. | `tests/hybrid-audio.test.mjs` PannerNode=0 & 25-voice steal test |
| `SND-008` | P1 | Fix Opus loop wrap discontinuities, add `-1.5 dBFS` brickwall limiter, remove double `520 Hz` notch | **Wave 1 (Implemented)** | `build_acoustic_bank.py`: zero-phase FFT EQ before circular crossfade + Opus seam alignment (`wrapStepDelta <= 0.015`), remove baked `520 Hz` cuts; `src/audio.js`: single `-3.2 dB` `520 Hz` ambience pocket + post-compressor brickwall `limiter` (`-1.5 dB`, `20:1`, `1 ms`). | `dev/audio_bake/verify_audio_bank.py` + `tests/hybrid-audio.test.mjs` |
| `SND-009` | P1 | Eliminate `SF-12` Airplane `55%` helicopter turbine bleed & author fixed-wing identity | **Wave 1 Core + Wave 2 Tuning** | **Wave 1:** Fix `rotorTurbine` gain (`* heliWeight` -> `0.0` on airplane) and enhance twin-turboprop slipstream/bank response in `src/audio.js` + rebake mid-rich `prop_engine_loop.ogg`. **Wave 2:** Live flight pass tuning with `gameplay-dir`. | Unit test (`airplane` -> `rotorMain=0, rotorTurbine=0`) |
| `SND-010` | P1 | Add engine startup spool, shutdown coastdown, and hull-damage rotor stutter | **Wave 1 Core + Wave 2 Hook** | **Wave 1:** Add spool envelope (`triggerStartupSpool`, `triggerShutdownCoastdown`) + `hpRatio < 0.35` mechanical rotor stutter/governor wobble in `src/audio.js`. **Wave 2:** Pass `hpRatio` from `src/main.js` & call spool on launch/land. | Unit test on spool & `<35%` HP modulation |
| `SND-011` | P1 | Re-balance sub/mid spectral energy and repair `boss_horn.ogg` phase/midrange | **Wave 1 (Implemented)** | `build_acoustic_bank.py`: remove `np.roll(horn, 110)`, add `120-350 Hz` & `700-1800 Hz` brass/body harmonics to `boss_horn`, `rotor_main_loop`, `prop_engine_loop`, `explosion_sub`, and `blackout_surge` (`boss_horn` mid `>= 15%`, `Side/Mid <= -6 dB`). | `dev/audio_bake/verify_audio_bank.py` (`Spk180` & band check) |
| `SND-012` | P1 | Replace tonal sine-ping `rain_ambience_loop.ogg` with velvet-noise rain | **Wave 1 (Implemented)** | `build_acoustic_bank.py`: replace 560 sine chirps with stochastic broadband velvet-noise droplets + ocean/rain sheet (`Side/Mid <= -3 dB`, `wrapStepDelta <= 0.015`). | `dev/audio_bake/verify_audio_bank.py` |
| `SND-013` | P1 | Differentiate pilot weapon signatures (Niko 20mm, Kyrie twin rail, Keystone ordnance) | **Wave 1 Core + Wave 2 Wiring** | **Wave 1:** Implement `opts.rail` (Kyrie electromagnetic snap + capacitor shimmer vs Niko 20mm bark) & `opts.ordnance` (`thermobaric`, `micro`, `salvo`) in `src/audio.js` + `dispatchGameAudioEvent()`. **Wave 2:** Forward `e.rail` & `e.ordnance` in `src/main.js`. | `tests/hybrid-audio.test.mjs` weapon payload branch test |
| `SND-014` | P1 | Add proximity and Doppler flyby audio for trains, convoys, cutters, interceptors, dropships | **Wave 2** | Add 2-slot pooled proximity vehicle emitter (`setProximityVehicles()`) in `src/audio.js` + nearest-entity sorter in `src/main.js` + velocity-mapped Doppler on `interceptorNearMiss`. | Wave 2 Stage 2/4/6 Chromium capture |
| `SND-015` | P1 | Upgrade rescue winch kinematics, Skyhook snatch, and boarding/offload clarity | **Wave 1 Core + Wave 2 Hook** | **Wave 1:** Seamless `winch_hoist.ogg` (`wrapStepDelta <= 0.015`), unpitched `cabin_board`/`offload_chime` foley + modal seat-count rising chimes + `skyhookSnatch` cue in `src/audio.js`. **Wave 2:** Trigger `skyhookSnatch` on airplane rescue pass in `src/main.js`. | `dev/audio_bake/verify_audio_bank.py` + unit test |
| `SND-016` | P1 | Refine impact, deflection, explosion sub/crack separation, and damage feedback | **Wave 1 (Implemented)** | Dry mid-enriched `explosion_sub.ogg`, distinct crystalline `shieldHit` / `shieldBlock` (`broken` shatter) vs lower-centroid metallic `hit` hull crunch (`>= 1.5 kHz` spectral separation) in `src/audio.js`. | `tests/audio-coverage.test.mjs` + `verify_audio_bank.py` |
| `SND-017` | P1 | Wire 12 critical non-WP10 silent events (`wingmateRelay`, `chainArc`, hazards, clears) | **Wave 1 Handlers + Wave 2 Wiring** | **Wave 1:** Voiced handlers + cooldowns (`>= 300 ms` on `mapActive`) in `src/audio.js` + `dispatchGameAudioEvent()`. **Wave 2:** `src/main.js:handleEvents()` integration. | `tests/audio-coverage.test.mjs` |
| `SND-018` | P1 | Wire all 22 silent `WP-10` and `WP-11` scripted mission set-piece events | **Wave 1 Handlers + Wave 2 Wiring** | **Wave 1:** Voiced set-piece stingers/warnings (train horn, canyon radar, whiteout swell, seawall breach, flood surge stages, EMP telegraph/pulse/counter, caldera phases) in `src/audio.js` + adapter. **Wave 2:** `src/main.js` integration. | `tests/audio-coverage.test.mjs` |
| `SND-019` | P2 | Author distinctive spatial ambient beds for the 5 silent missions (`harbor`, `canal`, `islands`, `canyon`, `citadel`) | **Wave 2 / Wave 3** | Procedural + compact Opus biome ambient layer (`_syncBiomeAmbience` for clear-weather districts, altitude-attenuated at `-26..-22 LUFS`) wired to `setBiome()` / `setMissionAudioProfile()`. | Stage 1, 2, 3, 4, 6 Ambience isolation captures |
| `SND-020` | P2 | Upgrade storm/snow/ash weather beds on 5 weather missions with gust and altitude dynamics | **Wave 2 / Wave 3** | Dynamic gust LFO + altitude wind-shear modulation in `src/audio.js` expanding ambient `LRA >= 3.0 LU` on Stages 5, 7, 8, 9, 10. | Stage 5, 7, 10 Ambience LRA check |
| `SND-021` | P2 | Implement Afterlight blackout vacuum drop and spatial emergency sirens | **Wave 1 Vacuum + Wave 3 Sirens** | **Wave 1:** `1.2 s` silence/duck vacuum pocket on `blackoutSurge` (`triggerSilencePocket`). **Wave 3:** Distant low-passed (`<= 1.6 kHz`) post-blackout city sirens distinct from RWR locks. | Blackout envelope test + Stage 3 capture |
| `SND-022` | P2 | Differentiate Hangar and HUD UI micro-sounds and add Settings slider preview | **Wave 1 Cues + Wave 2 DOM Binding** | **Wave 1:** Add `uiHover`, `uiSelect`, `uiBack`, `uiLaunch`, `cabinFull`, `radioChoice`, and bus-specific `sliderPreview` cues on `uiBus` in `src/audio.js`. **Wave 2:** Bind Hangar buttons & Settings slider release in `src/main.js`. | `tests/hybrid-audio.test.mjs` + Hangar capture |
| `SND-023` | P2 | Activate `mission.musicFamily` across 5 harmonic suites, Hangar Nocturne, and Campaign Victory | **Wave 1 Scaffolding + Wave 3 Polish** | **Wave 1:** Implement 5 harmonic/BPM suites (`76-126 BPM`: `coastal`, `afterlight`, `canyon`, `cold`, `inferno`) + `hangar` Nocturne (`76 BPM`) + `campaignVictory` fanfare in `src/audio.js` (`setMissionAudioProfile`). **Wave 2/3:** Wire mission registry & `showVictory()` in `src/main.js`. | Suite BPM & scale unit tests |
| `SND-024` | P2 | Introduce hybrid sampled Opus music multi-samples (`~750 KiB`) for pads, bass, felt mallet, taiko | **Wave 3** | Bake `CC0-1.0` first-party instrument multi-samples (`public/audio/music_*.ogg`, total core bundle `<= 1.6 MiB`) integrated with lookahead step sequencer + oscillator fallback, expanding live `LRA` to `5.5-9.0 LU`. | Bundle budget gate + Stage 1/5/10 `LRA` capture |
| `SND-025` | P2 | Design intentional silence pockets and vertical intensity tension/release transitions | **Wave 1 Core + Wave 3 Tuning** | **Wave 1:** Implement `triggerSilencePocket()` (`0.8 s` pre-boss drop on `bossIncoming`, `1.2 s` drop on `blackoutSurge`, hard `<= 1.8 s` timeout guard). **Wave 3:** Bar-quantized post-offload 2-bar pad exhale tuning. | Silence pocket timeout & duck unit test |
| `SND-026` | P2 | Author 10 distinct boss encounter audio identities and phase-shift escalation | **Wave 3** | Specialize `bossIncoming`, `bossTell`, `bossSignature`, and `bossPhaseShift` across all 10 `bossProfile.signatureKind` motifs (`spotlight_sweep`, `corridor`, `emp`, `mortar`, `frost`, `armor_shift`, `lightning`, `thermal`, `aurora`, `caldera_multi`). | 10-boss spawn signature sweep test |
| `SND-027` | P3 | Add optional offline MIT `chatterbox-tts` VHF radio callouts paired 1:1 with HUD captions | **Wave 3** | Pre-bake `24-32` terse (`<= 1.5 s`) VHF clips via local `chatterbox-tts 0.1.7` (`~240 KiB` lazy pack), `Radio Voice (On / Brief / Off)` setting, `max 1` voice queue, 1:1 caption sync with `ui-input`, PerTh watermark disclosed in `AUDIO-PROVENANCE.md`. | Voice queue + caption parity + license gate |
| `SND-028` | P3 | Expose Dynamic Range Preset (`Full Theater` vs `Night/Laptop`) and Spatialization (`HRTF` vs `Clean Stereo`) toggles | **Wave 1 Engine API + Wave 2/3 UI** | **Wave 1:** Implement `setDynamicRangeMode('theater' | 'night')` and `setSpatialMode('hrtf' | 'stereo')` in `src/audio.js`. **Wave 2/3:** Wire Settings UI controls & `save-store.js` persistence with `ui-input`. | `tests/hybrid-audio.test.mjs` preset & `HRTF=0` tests |
| `SND-029` | P3 | Establish deterministic CI audio acceptance gates (coverage, loop wrap, LUFS/TP/Spk180, lint) | **Wave 1 Gates 1-2 + Wave 3 Gate 3** | **Wave 1:** `tests/audio-coverage.test.mjs` (Gate 2) + `dev/audio_bake/verify_audio_bank.py` (Gate 1). **Wave 3:** Headless Chromium live mix soak (`Gate 3`) with `qa-lead`. | Fail-closed canary verification |
| `SND-030` | P3 | Execute full Release Audio Soak and Dan & Elisabeth physical headphone/speaker listening sign-off | **Wave 5 / Wave 6 Release Gate** | Full 10-stage automated Gate 1-3 pass followed by structured 30-minute physical hardware listening review by Dan and Elisabeth on studio headphones and bare laptop speakers. | Human acceptance sign-off (`HUMAN_REQUIRED`) |

---

## 4. Exact Wave 2 Cross-Module Integration Contract (`src/main.js` & `src/game.js`)

Per Wave 1 file-ownership boundaries, `src/game.js`, `src/view.js`, and `src/main.js` are untouched in Wave 1. All new capabilities are exported cleanly from `src/audio.js` for drop-in Wave 2 wiring:

1. **`src/main.js` - Replace manual `handleEvents()` audio branches with `dispatchGameAudioEvent`:**
   ```js
   import { AudioEngine, dispatchGameAudioEvent } from './audio.js';
   // Inside handleEvents() loop over game.drainEvents():
   dispatchGameAudioEvent(audio, e, { game, player: game?.player });
   ```
   - Automatically routes all `128` emitted event types (including `e.rail`, `e.ordnance`, `crashImpact`, `blackoutRing`, `wingmateRelay`, `chainArc`, `shieldHit`, `flakCleared`, `barricadeCleared`, `interceptorNearMiss`, `mapActive`, `mapImpact`, and all `22` `WP-10`/`WP-11` mission events) with unified single-curve spatialization (`computeSpatialCue`) and zero duplicate plays.
2. **`src/main.js` - Mission Suite, Spool, & Damage Telemetry Sync:**
   - On `enterMission(nextGame)`: call `audio.setMissionAudioProfile({ stage: nextGame.stage, biome: nextGame.mission.mapKind })` and `audio.triggerStartupSpool()`.
   - On `goMenu()`: call `audio.setMissionAudioProfile({ mode: 'hangar' })`.
   - On `showVictory()`: call `audio.play('campaignVictory')`.
   - In `frame()` `audio.setRotor({...})`: pass `hpRatio: game.player.hp / Math.max(1, game.player.maxHp)` to engage `<35%` hull-damage mechanical stutter (`SND-010`).
3. **`src/main.js` - UI Micro-Cues & Settings Presets (`ui-input` coordination):**
   - Hangar buttons: `audio.playUi('uiSelect')`, launch button: `audio.playUi('uiLaunch')`, back/cancel: `audio.playUi('uiBack')`, slider `onchange`: `audio.playSliderPreview(bus)`.
   - Settings toggles: bind `audio.setDynamicRangeMode(mode)` (`'theater'` | `'night'`) and `audio.setSpatialMode(mode)` (`'hrtf'` | `'stereo'`).
4. **`src/game.js` (`gameplay-dir` coordination, optional enrichment at line `1991`):**
   - Note: `src/enemy-crash.js:294` already emits `waterImpact: Boolean(...)` on every `crashImpact` payload (`stepCrashSpirals`), which `dispatchGameAudioEvent()` consumes directly to trigger `water_splash.ogg` (`1.5 s` splash cooldown) vs dry metallic ground crunch on land.

---

## 5. Wave 1 Executed Implementation & Empirical Before/After Evidence

All 6 Wave 1 vertical TDD slices (`RED -> GREEN`) have been implemented and verified on `codex/nc-studio-audio`:

### 5.1 Before vs. After Empirical Measurements

| Metric / Probe | Baseline (`4d15f59`) | Wave 1 Verified (`codex/nc-studio-audio`) | Target Bar | Status |
|---|---:|---:|---:|---|
| **Opus Bank Payload (`public/audio/`, 15 files)** | `412,144 B` (`402.5 KiB`) | **`355,287 B` (`347.0 KiB`)** | `<= 1,677,721 B` | **PASS (`-56.8 KiB`)** |
| **Pre-Gesture Contexts / Audio Fetches** | `0` / `0` | **`0` / `0`** | `0` / `0` | **PASS** |
| **Live Bus Isolation (`SFX=100%, Amb=0%, Mus=0%`)** | `-92.63 dBFS` (muted bug) | **`-21.49 dBFS`** (active aircraft) | `>= -35.0 dBFS` | **PASS (`+71.1 dB` fix)** |
| **Live Ambience Isolation (`Amb=100%, SFX=0%, Mus=0%`)** | Unverified | **`-35.32 dBFS`** (pure rain bed) | `< -22, >= -45 dBFS` | **PASS** |
| **Live Paused World Silence (`Escape`)** | `-82.21 dBFS` | **`-116.76 dBFS`** (`uiBus` remains live) | `<= -70.0 dBFS` | **PASS** |
| **`sam_lock_alert.ogg` `Side/Mid` & Correlation** | `+7.54 dB` / `-0.7003` | **`-33.44 dB` / `+0.9991`** | `<= -6.0 dB` / `>= +0.85` | **PASS** |
| **`boss_horn.ogg` `500-2200 Hz` Share & `Side/Mid`** | `0.52%` / `-2.81 dB` | **`20.32%` / `-31.10 dB`** | `>= 15.0%` / `<= -6.0 dB` | **PASS** |
| **Decoded Loop `wrapStepDelta` (Max of 5 Loops)** | `0.37059` (`prop_engine`) | **`0.01417`** (`rotor_main = 0.00629`) | `<= 0.01500` | **PASS** |
| **`rain_ambience_loop.ogg` `Side/Mid` & Correlation** | `-0.59 dB` / `+0.0688` | **`-10.81 dB` / `+0.8471`** (velvet noise) | `<= -3.0 dB` / `>= +0.35` | **PASS** |
| **Live Stage 3 Heli Combat `LUFS` / `TP` / `Spk180`** | `-16.1` / `-3.0` / `-5.23 dB` | **`-16.1 LUFS` / `-3.4 dBTP` / `-2.59 dB`** | `<= -1.0 dBTP`, `Spk180 >= -3.2 dB` | **PASS (`+2.64 dB` Spk180)** |
| **Live Stage 3 Airplane Combat `LUFS` / `TP` / `Spk180`** | `-16.7` / `-3.6` / `-4.71 dB` | **`-15.5 LUFS` / `-3.5 dBTP` / `-2.12 dB`** | `<= -1.0 dBTP`, `Spk180 >= -3.2 dB` | **PASS (`+2.59 dB` Spk180)** |
| **Live Stage 3 `HRTF PannerNode` Allocations** | `270` (`~34.2 / sec`) | **`21` (`~4.6 / sec`)** | `0` on player self-fire | **PASS (`-87%` rate)** |
| **Emitted Gameplay Event Coverage (`src/**/*.js`)** | `91 / 128` (`37` silent) | **`128 / 128`** (`125` voiced + `3` documented meta) | `128 / 128` | **PASS** |
| **Automated Repository Test Suite** | `604 / 604` | **`610 / 610`** (`17` audio test cases) | `100%` pass | **PASS** |

### 5.2 Runnable Verification Recipes

```bash
export PATH="/home/orion/.nvm/versions/node/v22.22.0/bin:/home/orion/.local/bin:$PATH"
cd /home/orion/.worktrees/codex/nc-studio-audio

# 1. Deterministic Acoustic Bank v2 rebuild + Gate 1 decoded Opus signal & provenance verification
python3 dev/audio_bake/build_acoustic_bank.py
python3 dev/audio_bake/verify_audio_bank.py

# 2. Full Node unit, contract, coverage, and static hygiene test suite (610 tests) + production Vite build
npm test
npm run build

# 3. Gate 3 Headless Chromium live Web Audio PCM capture, bus isolation, Spk180, and True Peak check
/home/orion/.local/bin/python3 dev/audio_bake/verify_live_mix.py
```

*Physical Hardware Listening Note (`SND-030`): All measurements above come from offline decoded Opus DSP analysis and headless Chromium stereo Web Audio PCM destination capture (`44100 Hz`); WSLg PulseAudio analog output is unavailable in this headless environment, so physical headphone and laptop speaker acceptance listening remains gated on Dan and Elisabeth in Wave 5/6.*

---

## 6. Wave 2 + Wave 3 Audio & Adaptive Music Completion (`SND-014`, `SND-019..021`, `SND-023..029`)

Executed in 6 additional `RED -> GREEN` vertical TDD slices (`tests/audio-wave2-wave3.test.mjs`) stacked cleanly above Wave 1 (`ed5ad83`):

1. **`SND-014` (2-Slot Vehicle Proximity & Velocity Doppler Sorter):**
   - Exported `VEHICLE_EMITTER_PROFILES`, `selectNearestVehicleEmitters(listener, candidates, opts)`, `audio.updateAmbientVehicles(...)`, `audio.getActiveVehicleEmitterCount()`, and `audio.getVehicleEmitters()` across all 5 world archetypes (`train`, `cutter`, `tender`, `convoy`, `gondola`).
   - Strictly bounded to `<= 2` pre-allocated pooled stereo-panned slots (`gain <= 0.058`, `<= -24 LUFS`, `0` per-frame node allocations); enriched `computeSpatialCue` with `closingSpeed` and mapped `closingSpeed >= 35` on `interceptorNearMiss` / `flyby` to steep Doppler down-shifts (`startHz / endHz >= 4.2`).
2. **`SND-019`, `SND-020`, `SND-021` (5 Clear-Weather District Beds, Storm Gust LRA, & Distant Sirens):**
   - Baked 5 seamless circular-crossfaded clear-weather district Opus loops (`amb_harbor_loop`, `amb_canal_loop`, `amb_islands_loop`, `amb_canyon_loop`, `amb_citadel_loop`) + `DISTRICT_AMBIENCE_PROFILES` + sparse world accents (buoy bell, rail hum, substation 60/180 Hz hum, gorge whistle, coastal surf, and polar ice-shelf creaks on `snow`/`glacier`).
   - Added altitude attenuation (`> 20 m`) paired with rising wind-shear filter cutoff + multi-rate storm squall LRA modulation (`>= 3.5 dB` dynamic cycle swing) + `<= 1380 Hz` low-passed post-blackout `distantSiren` (`1.32 s` after `blackoutSurge` / `blackoutRing`, acoustically distinct from `1340-1880 Hz` RWR locks).
3. **`SND-024`, `SND-023`, `SND-025` (`~750 KiB` Hybrid Opus Music Multi-Samples & `5.5-9.0 LU` Vertical LRA):**
   - Baked 8 first-party `CC0-1.0` multi-velocity/round-robin Opus instrument & stem files (`mus_pad_coastal`, `mus_pad_glacial`, `mus_pad_inferno`, `mus_bass_analog`, `mus_felt_piano`, `mus_brass_swell`, `mus_taiko_kit`, `mus_snare_brush` = `798,055 B` / `779.4 KiB`; total 28-cue core bank = **`1,380,000 B` / `1.316 MiB <= 1.60 MiB`**, `maxTruePeakDbtp = -2.2 dBTP`).
   - Wired pitch-tracked sample stems + oscillator fallback across all 5 harmonic suites (`78-126 BPM`), beatless `76 BPM` Hangar Nocturne, Campaign Victory coda, and `triggerRescueExhale()` (`estimateSuiteVerticalLraLu` verified `7.2 - 8.2 LU` across all 5 suites).
4. **`SND-026` (10 Multi-Phase Boss Encounter Beds & Shield-Break Vulnerability Cues):**
   - Exported `BOSS_AUDIO_IDENTITIES` (`10` distinct stage boss beds & motifs), pre-allocated `_bossBed` scaling pitch, pulse rate, and filter cutoff across Phases `1..3`, strictly ducked `>= 8 dB` (`0.25x`) under `samLock >= 0.35`, and voiced `bossVulnerability` + broken `shieldBlock` weakpoint windows.
5. **`SND-027` (Optional VHF Radio Dispatch Pack `<= 240 KiB` & 1:1 `#radio-caption` Sync):**
   - Authored `dev/audio_bake/build_radio_pack.py` (deterministic Rosenberg-Klatt VHF formant cadence default + `--mode chatterbox` MIT `chatterbox-tts 0.1.7` support), producing `16` VoIP-tuned Opus clips in `public/audio/radio/` totaling **`59,211 B` (`57.8 KiB <= 240 KiB`)**, `maxTruePeakDbtp = -1.90 dBTP`, `containsSyntheticMedia: true`, and full SHA-256 provenance in `public/licenses/AUDIO-PROVENANCE.md`.
   - Exported `RADIO_CALLOUT_CATALOG`, `setRadioVoiceMode('on'|'brief'|'off')` (`'off'` skips fetching `./audio/radio/*` completely), `max 1` active voice queue, `>= 4.0 s` tactical cooldown, `'brief'` per-sortie repeat cap, and `onRadioCaption()` / `getActiveRadioCaption()`.
6. **`SND-029` (10-Stage Profile Verification & Fail-Closed Canary Gates):**
   - Upgraded `dev/audio_bake/verify_audio_bank.py` (`--self-test` canary verification catching bad loop seams, `> -1.5 dBTP` peaks, Haas phase inversion, `"key"` properties, long dashes, and missing synthetic-media disclosures), `dev/audio_bake/verify_live_mix.py` (10-stage harness), `tests/audio-bank-quality.test.mjs`, and `tests/audio-wave2-wave3.test.mjs`.


