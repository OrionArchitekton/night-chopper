# Deliverable 6: Audio Quality & Mixing Analysis

**Measurement Sources:** `docs/audio-audit-20261125/measurements/asset_signal_metrics.json`, `docs/audio-audit-20261125/measurements/live_listening_telemetry.json`

## 1. Master Gain Structure & Dynamic Range Analysis

Live Chromium Web Audio captures across all 10 stages (`stage_01`..`stage_10`, `rec_12`) show:

- **Integrated Loudness:** `-15.0` to `-16.9 LUFS` (remarkably consistent stage-to-stage, sitting close to the `-16 LUFS` web/mobile game target).
- **True Peak Headroom:** `-2.6` to `-3.8 dBTP` under standard flight + gunfire + rocket combat (no clipping observed at baseline, aided by `master.gain = 0.64` (`-3.88 dB`) feeding `DynamicsCompressorNode`).
- **Loudness Range (`LRA`) Collapse:** **`0.9` to `2.6 LU`** across all active stages (`stage_07_rainfall_basin_heli` hits `0.9 LU`!). Professional interactive action games target **`6-10 LU`** between quiet traversal and peak combat/bosses. The collapse happens because:
  1. Continuous loops (`rotorMain`, `rotorTurbine`, synth rotor oscillators, `rainAmbience`, procedural weather, and continuous 8th-note music) fill almost `100%` of the timeline with zero silence gaps.
  2. `DynamicsCompressorNode` (`threshold: -14 dB`, `knee: 14 dB`, `ratio: 6:1`, `attack: 4 ms`, `release: 160 ms`) triggers heavy continuous gain reduction whenever `effectsBus` (`0.68`) + `rotorBus` (`0.68-0.86`) + `musicBus` (`0.18`) sum above `-14 dB`, flattening transient punch and lacking a downstream brickwall `0 dBTP` / `-1.0 dBTP` safety limiter against simultaneous multi-explosion spikes.

## 2. Critical Signal-Chain Defects

### 2.1 Bus Misrouting & Sidechain Pumping (`rotorBus` on `ambienceDuckGain`)
- **Code:** `src/audio.js:247-249` wires both `rotorBus` and `weatherBus` into `ambienceDeMaskFilter -> ambienceDuckGain -> ambienceBus`.
- **Empirical Proof (`rec_13`):** Active flight measured `-22.11 dBFS`; pausing dropped to `-82.21 dBFS`; resuming with `Ambience = 0%`, `Music = 0%`, and `SFX = 100%` dropped to **`-92.63 dBFS`** (total silence).
- **Mixing Consequence:** Every `samLock`, `warning`, `explosion`, `bossIncoming`, or `_squelch` applies `-5.0 dB` gain reduction to `ambienceDuckGain`, violently pumping the player's own engine/rotor up and down during combat. Meanwhile, players who turn down "Ambience" to hear combat better accidentally mute their own aircraft!

### 2.2 Spectral Tilt & Small-Speaker Collapse (`-4.71` to `-5.59 dB` Loss)
- Every active stage capture concentrates **`49.4% - 59.2%`** of total signal energy in `20-120 Hz` while leaving only **`2.9% - 4.3%`** in the `500-2200 Hz` clarity pocket (`live_listening_telemetry.json`).
- Why? `rotor_main_loop.ogg` (`89.8%` `<80 Hz`), `explosion_sub.ogg` (`95.7%` `<80 Hz`), `boss_horn.ogg` (`74.6%` `<80 Hz`), and `blackout_surge.ogg` (`69.1%` `<80 Hz`) dominate the sub-bass, while `ambienceDeMaskFilter` notches `-5.5 dB` at `520 Hz` on top of `-4` to `-8 dB` notches already baked into `public/audio/*.ogg` by `sox equalizer 520 1.2q` (`build_acoustic_bank.py:495-503`)! That **double-notches `520 Hz` by `-9.5` to `-13.5 dB`**!
- Simulating small laptop/phone speakers (`180 Hz` 2-pole Butterworth HPF + mono fold) loses **`-5.08` to `-5.59 dB`** across Stages 1-10, making explosions and engines sound hollow while exposing raw synth arpeggios.

### 2.3 Double Reverb, Comb Delay & Phase Cancellation
1. **Triple Space Stacking:** Offline cues bake `sox reverb` (`build_acoustic_bank.py:499-509`), runtime sends `effectsBus` to `ConvolverNode` (`1.1-1.85 s`) AND to a fixed **`170 ms` slapback `DelayNode`** (`0.21` feedback, `0.16` wet, `src/audio.js:289-306`). Crisp transients (`cannon_shot`, `cabin_board`, `ui`) pick up metallic `170 ms` comb echoes even indoors/in-cockpit.
2. **Haas Comb-Filtering in `sam_lock_alert.ogg` & `boss_horn.ogg`:** `np.roll(sig, 18)` (`0.375 ms` shift) gives `sam_lock_alert.ogg` **`Side/Mid = +7.54 dB`**. Summing L+R to mono causes destructive cancellation around `1.33 kHz`, landing directly on the `1320 / 1480 Hz` alert fundamentals!
3. **`rain_ambience_loop.ogg` Decorrelation (`Side/Mid = -0.59 dB`):** Excessively wide uncorrelated high-frequency pings pull listener focus outward and cause headphone fatigue.

### 2.4 Spatialization Asymmetry, Double Distance Attenuation & `HRTF` Churn
- **Double Attenuation:** `main.js:1315` computes `distanceVolume(e) = clamp(1 - d/120, 0.14, 1)` and passes it as `opts.volume`, while `audio.js:1753-1760` ALSO attaches an `inverse` `PannerNode` (`refDistance=18, rolloff=0.25`) AND `airCutoff` LPF (`15000 * exp(-d/82)`). Meanwhile, `AcousticSampleBank.playOneShot()` (`audio-samples.js:178`) uses `StereoPannerNode` without `PannerNode`, creating inconsistent distance loudness curves between sampled and synthesized layers of the exact same explosion!
- **Player Self-Fire `HRTF` Churn:** `spatialCue(player)` passes `{ distance: 0, angle: 0, pan: 0 }` -> `hasSpatial = true` -> `_createDirectionalPanner()` allocates a brand new `HRTF` `PannerNode` for *every single player cannon bullet* (`~18` `HRTF` convolvers/sec during rapid fire!).

### 2.5 Decoded Opus Loop Seams & Runtime Sample Rate Resampling
- All 5 `.ogg` loop files show non-zero wrap steps after Opus `312`-sample pre-skip decode (`prop_engine_loop = 0.3706`, `rotor_main_loop = 0.2906`, `rotor_turbine_loop = 0.2051`, `winch_hoist = 0.1518`, `rain_ambience_loop = 0.0923`) because `sox highpass/equalizer` was applied *after* `_crossfade_loop()`.
- Host Chromium opened `AudioContext` at **`44100 Hz`** (`live_listening_telemetry.json`), forcing continuous real-time `48000 -> 44100 Hz` resampling across all 5 active `AudioBufferSourceNode` loops and every one-shot.

## 3. Lifecycle, Voice Budgeting & Mobile Stability

- **Good:** `unlock()`, `visibilitychange`, `pagehide`, `ctx.onstatechange`, and WebGL recovery holds work reliably with `0` leaked nodes in `MockAudioContext` and clean pause silence (`-82.21 dBFS`).
- **Gap 1:** `AcousticSampleBank._oneShots` has **no voice limit** (`src/audio-samples.js:203`), risking mobile CPU spikes during `chainBlast` + `salvoFire` + `cannon_shot` bursts.
- **Gap 2:** `src/main.js:608` (`endlessDraft`) and `620` (`perkPicked`) play while `audio.paused === true`, making Night-Shift perk drafting silent.
- **Gap 3:** `audio.js` checks `ctx.baseLatency`/`outputLatency` nowhere and hardcodes a `160 ms` lookahead (`now + 0.16`) which can miss or clump notes if a frame drops >160 ms on low-end mobile devices.

## 4. Measurable Technical Acceptance Targets (v8.0 Audio Standard)

| Metric | Baseline (`4d15f59`) | Target Acceptance Bar |
|---|---:|---|
| **Active Gameplay Integrated Loudness** | `-15.0` to `-16.9 LUFS` | **`-16.5 LUFS` (+/- 1.5 LU)** |
| **Loudness Range (`LRA`)** | `0.9 - 2.6 LU` | **`5.5 - 9.0 LU`** (clear traversal vs combat/boss contrast) |
| **Max True Peak (Heavy Stress)** | `-2.6 dBTP` (no ceiling limiter) | **`<= -1.0 dBTP`** enforced by post-compressor brickwall limiter (`ratio 20:1, threshold -1.5 dB`) |
| **Small-Speaker (`180 Hz` HPF + Mono) Loss** | `-4.71` to `-5.59 dB` | **`>= -3.2 dB`** (upper-bass harmonics `120-300 Hz` carry engines & explosions) |
| **Mono Compatibility (`Side/Mid` for Alerts/Boss)** | `+7.54 dB` (`sam_lock_alert`) | **`<= -6.0 dB`** (`corr >= +0.85`, zero Haas phase cancellation) |
| **Loop Seam Wrap Delta (Decoded `.ogg`)** | `0.0923 - 0.3706` | **`< 0.015`** (post-EQ circular crossfade + loopStart/loopEnd sample trimming) |
| **Max Simultaneous Active Audio Voices** | `64` synth + **unbounded** sample | **`<= 40` total** (`20` SFX + `8` sample + `12` music) with priority protection for alerts/player |
| **Pre-Gesture Network / Contexts** | `0` / `0` | **`0` / `0`** (hard invariant preserved) |
