# Deliverable 2: Complete Audio Architecture Inventory

**Audited Commit SHA:** `4d15f5905ea6d9090221573881b4846c6dc89bc7` (`v7.0.0`)
**Primary Runtime Modules:** [`src/audio.js`](file:///home/orion/src/play/night-chopper/src/audio.js), [`src/audio-samples.js`](file:///home/orion/src/play/night-chopper/src/audio-samples.js), [`src/main.js`](file:///home/orion/src/play/night-chopper/src/main.js)
**Offline Generator:** [`dev/audio_bake/build_acoustic_bank.py`](file:///home/orion/src/play/night-chopper/dev/audio_bake/build_acoustic_bank.py)
**Legacy Reference (Untouched):** `dev/baseline/audio.js` (pre-transformation Web Audio archive)

## 1. Engines, Libraries & Runtime Dependencies

- **Runtime Audio API:** Native browser **Web Audio API** (`globalThis.AudioContext || globalThis.webkitAudioContext`) with `{ latencyHint: 'interactive' }` (`src/audio.js:122`). Zero third-party runtime audio libraries (zero Howler.js, Tone.js, or external CDNs; `package.json` runtime dependencies remain strictly `three`).
- **Offline Bake Toolchain:** Python `numpy` + stdlib `wave`, `sox v14.4.2` (`-D` no random dither), `ffmpeg 6.1.1` (`libopus 1.4`, `48000 Hz`, `-fflags +bitexact`).
- **Live Browser Context Observations (Headless Chromium):**
  - Default host sample rate observed: **`44100 Hz`** (`live_listening_telemetry.json`), forcing Web Audio to resample all `48000 Hz` decoded Opus buffers on playback.
  - Pre-gesture initialization: **`0` `AudioContext` instances** and **`0` `/audio/*.ogg` fetches** prior to user gesture (`probes.preGesture`).

## 2. Signal Routing & Gain Staging Architecture

```mermaid
flowchart LR
  subgraph Sources["Runtime Sound Sources"]
    OPUS_LOOP["Opus Loops (5 slots)\nrotor_main, rotor_turbine,\nprop_engine, winch_hoist,\nrain_ambience"]
    OPUS_SHOT["Opus One-Shots (10 cues)\ncannon, missile, explosion,\nsplash, board, offload,\nsquelch, sam, blackout, boss"]
    SYNTH_ROTOR["Procedural Rotor/Prop\nbody, sub, blade AM, air,\nturbine, bviOsc, tailOsc,\nboostNoise, winchOsc"]
    SYNTH_WEATHER["Procedural Weather\nwind, detail, crackle,\ngust LFO, canopyPatter"]
    SYNTH_SFX["Procedural SFX & Music\n_tone() / _noise()\n(+ samOsc continuous)"]
  end

  OPUS_LOOP -->|rotorBus / weatherBus| DEMASK
  SYNTH_ROTOR --> ROTOR_BUS["rotorBus (0..0.86)"]
  SYNTH_WEATHER --> WEATHER_BUS["weatherBus (0..0.95)"]
  ROTOR_BUS --> DEMASK["ambienceDeMaskFilter\nPeaking -5.5 dB @ 520 Hz, Q 1.35"]
  WEATHER_BUS --> DEMASK
  DEMASK --> AMB_DUCK["ambienceDuckGain\n(-5.0 dB on alerts/blasts)"]
  AMB_DUCK --> AMB_BUS["ambienceBus\n(Settings: Ambience Slider)"]

  OPUS_SHOT -->|effects or punch| PUNCH_OR_FX
  SYNTH_SFX -->|pan/HRTF| PUNCH_OR_FX["punchBus (0.92 -> 4x WaveShaper)\nor effectsBus (0.68)"]
  PUNCH_OR_FX --> EFFECTS_BUS["effectsBus (0.68)"]
  EFFECTS_BUS --> SFX_BUS["sfxBus\n(Settings: SFX Slider)"]
  EFFECTS_BUS -->|wet 0.14..0.21| REVERB["ConvolverNode\n(biome IR 1.1-1.85s)"] --> SFX_BUS
  EFFECTS_BUS -->|wet 0.16, fb 0.21| DELAY["DelayNode 170ms\n+ LPF 1450 Hz"] --> SFX_BUS

  SYNTH_SFX -->|music group| MUSIC_BUS["musicBus (0.18 or 0)"]
  MUSIC_BUS --> MUSIC_FILT["musicFilter\nLPF 18kHz (1350Hz lowCover/crit)"]
  MUSIC_FILT --> MUS_DUCK["musicDuckGain\n(-3.0 dB on alerts/blasts)"]
  MUS_DUCK --> MUS_BUS["musicVolumeBus\n(Settings: Music Slider)"]

  SFX_BUS --> MASTER["master Gain (0.64 * masterVol)"]
  AMB_BUS --> MASTER
  MUS_BUS --> MASTER
  MASTER --> ANALYSER["AnalyserNode (fftSize=64)"]
  ANALYSER --> COMP["DynamicsCompressorNode\nthresh -14 dB, knee 14, ratio 6:1,\natt 4ms, rel 160ms"]
  COMP --> DEST["ctx.destination"]
```

### Critical Architectural Findings in the Graph

1. **`rotorBus` Routed to `ambienceBus` Instead of `sfxBus` / `aircraftBus` (`src/audio.js:247-249`)**:
   - Contradicts `src/main.js:663` (`Effects bus: Weapons, engines and alerts`).
   - Causes `-5 dB` warning ducking to pump the player's own helicopter/airplane audio.
   - Confirmed in live capture `rec_13`: Ambience=0%, Music=0%, SFX=100% yields `-92.63 dBFS` total silence during active flight.
2. **Double / Triple Reverb & Delay Stacking**:
   - `build_acoustic_bank.py:499-509` bakes `sox reverb` directly into `cannon_shot`, `missile_launch`, `explosion_sub`, `water_splash`, `cabin_board`, `offload_chime`, `blackout_surge`, and `boss_horn`.
   - At runtime, `src/audio.js:281,299` sends `effectsBus` (which carries both dry samples and `punchBus` outputs) into BOTH `ConvolverNode` (`1.1-1.85s` stereo IR) AND a `170 ms` slapback `DelayNode` (`0.21` feedback).
3. **Asymmetric Spatialization (`src/audio.js:1741-1786` vs `src/audio-samples.js:178-186`)**:
   - Synth voices (`_tone`, `_noise`) spawn a full **`HRTF` `PannerNode`** (`refDistance=18`, `maxDistance=240`, `rolloffFactor=0.25`) whenever `pan !== 0` or spatial coords exist, including the player's own gunfire when `spatialCue(e)` passes `distance: 0` (`pan=0, angle=atan2(0,0)=0` -> `hasSpatial=true` -> spawns an `HRTF PannerNode` per shot!).
   - Opus one-shots via `AcousticSampleBank.playOneShot()` only attach a 2D `StereoPannerNode` (`opts.pan`) and air-absorption LPF (`opts.cutoff`), skipping `HRTF` 3D panning and `inverse` distance rolloff (relying instead on `distanceVolume()` in `main.js:1315`).
4. **Voice Pooling & Simultaneous Sound Limits**:
   - Synth `_voices` enforces FIFO stealing at **`24` music voices** and **`64` effects voices** (`src/audio.js:1791`), cleanly disconnecting nodes in `_releaseVoice()`.
   - **`AcousticSampleBank._oneShots` has NO voice cap** (`src/audio-samples.js:64,203`), so rapid multi-explosion chains or overlapping salvos create unbounded `AudioBufferSourceNode` + `BiquadFilterNode` + `StereoPannerNode` chains until `onended` fires.
   - Zero `AudioNode` pooling: every shot/note allocates fresh `GainNode`, `BiquadFilterNode`, and `PannerNode` instances.

## 3. Lifecycle, Loading, Volume Controls & Persistence

| Mechanism | Implementation | Verified Behavior |
|---|---|---|
| **Gesture Unlock** | `src/main.js:163`, `src/audio.js:116-148` | Creates `AudioContext`, plays 1-sample silent buffer (iOS Safari unlock), calls `ctx.resume()`, triggers `AcousticSampleBank.unlock(ctx)`. |
| **Asset Loading** | `src/audio-samples.js:94-132` | Parallel `fetch('./audio/' + fileName)` + `decodeAudioData()` post-gesture only. Individual 404/decode failures degrade silently per cue. |
| **Volume Sliders** | `src/main.js:68,660-681`, `src/audio.js:150-174` | `master`, `music`, `sfx`, `ambience` clamped `[0..1]`, persisted in `localStorage` (`night-chopper-afterlight-3d-v1`, `v7`). |
| **Pause / Visibility** | `src/audio.js:103-112,732-742`, `src/main.js:1818-1823` | `document.hidden`, `pagehide`, `paused`, and `muted` gate `_canPlay()`, ramp `master` to `0`, stop `_voices` and `samples.stopAll()`, and clear `_sampleLoops`. |
| **WebGL Recovery Hold** | `src/main.js:163-164,407,1819` | `recoveryAudioHold` pauses audio across `webglcontextlost` -> `webglcontextrestored`. |
| **Disposal** | `src/audio.js:1896-1950`, `src/audio-samples.js:334-343` | Removes `visibilitychange` listener, stops/disconnects all rotor/weather/FX/bus nodes, closes `AudioContext` (idempotent). |

## 4. Existing Audio Test Suite Inventory & Blind Spots

| Test File | Tests | What It Verifies | Blind Spots Revealed by Audit |
|---|---:|---|---|
| `tests/hybrid-audio.test.mjs` | `5` | Manifest integrity, SHA-256, `< 1.6 MiB` cap, peak `< -0.8 dBFS`, zero `"key"` props, zero Node `fetch()`, 4-bus node wiring, ducking dB, spatial LPF | Uses `MockAudioContext` (`22050`/`48000` mock); does not check `rotorBus` -> `sfxBus` vs `ambienceBus`, Opus 312-sample wrap clicks, Haas mono-sum cancellation, or `main.js` event coverage |
| `tests/audio-cleanup-pass3.test.mjs` | `2` | Noise/weather/canopy buffer peak (`<= 0.85`), DC offset, wrap jump, symmetric `4x` shaper, reverb tail HF damping, gust LFO bounds | Only tests in-JS `_noiseBuffer`/`_weatherBuffer`/`_canopyBuffer`, NOT decoded `.ogg` loop wrap jumps (`0.09..0.37`) |
| `tests/phase2-audio-synesthesia.test.mjs` | `4` | BVI telemetry, 16-band spectrum, directional impulse TTL, `AnalyserNode` + `bviOsc`/`tailOsc` wiring, Doppler + air LPF, `#acoustic-eq`/`#acoustic-ring` DOM | Does not verify live browser PCM loudness, LUFS, or whether `water_splash.ogg`, `blackoutRing`, `endlessDraft`, or `WP-10`/`WP-11` events ever reach `AudioEngine.play()` |
