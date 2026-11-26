# Deliverable 11: Audio Regression & Acceptance Framework

All audio modifications implementing this audit must pass four independent automated verification gates plus the final human perceptual listening sign-off before merging to `main`.

## Gate 1: Offline Asset Signal & Provenance Gates (Node + Python CI)

Every `.ogg` asset in `public/audio/` must be decoded back from its compressed Opus stream and verified against:

| Check | Threshold / Invariant | Verification Command / Method |
|---|---|---|
| **Sample True Peak Ceiling** | `True Peak <= -1.0 dBTP` across all assets | `ffmpeg -i <file>.ogg -af ebur128=peak=true -f null -` |
| **Integrated Loudness Consistency** | Loops `-18.0` to `-13.0 LUFS`; One-shots (`>= 0.4s`) `-18.0` to `-12.0 LUFS` | `ebur128` + `pyloudnorm` |
| **Decoded Loop Continuity** | `max(|pcm[0] - pcm[-1]|) < 0.015` after Opus `312`-sample decode | `analyze_baseline_assets.py` loop wrap check |
| **Mono-Sum Compatibility** | Alerts, UI, & Boss horns: `Side/Mid <= -6.0 dB` (`corr >= +0.85`); max `180 Hz` HPF mono loss `<= 3.5 dB` for engines/explosions | Mid/Side RMS + `ffmpeg highpass=f=180` |
| **DC Offset & Finite Samples** | `|mean| < 0.005`, `0` NaN/Inf samples | Python/Node PCM buffer check |
| **Payload Size Budget** | `<= 2.0 MiB` (`2,097,152 B`) total `public/audio/` (with optional radio voice pack `<= 2.4 MiB`) | `tests/hybrid-audio.test.mjs` |
| **IP & Secret Hygiene** | `100%` SHA-256 match, `CC0-1.0`/`MIT`/`Apache-2.0` receipt in `AUDIO-PROVENANCE.md`, `0` `"key"` JSON properties, `0` long dashes (`U+2013..2015`) | `tests/hybrid-audio.test.mjs` + `gitleaks` |

## Gate 2: Static Event-Wiring & Dead-Asset Invariant Tests (`tests/`)

Add a deterministic Node invariant test (`tests/audio-coverage.test.mjs`) that parses `src/*.js` and `src/missions/*.js` AST/regexes and fails CI if:
1. Any `emit('<event>')` lacks either a concrete `audio.play(...)` mapping in `src/main.js` OR an explicit entry in a documented `SILENT_BY_DESIGN_EVENTS` allowlist (preventing future `WP-10`/`WP-11` silent drift).
2. Any cue in `ACOUSTIC_CUE_FILES` (`src/audio-samples.js`) has `0` call sites in `src/audio.js` (preventing future `water_splash.ogg` dead loads).
3. Any `audio.play('<name>')` call from `src/main.js` hits `default: return false` in `AudioEngine.play()`.
4. `AudioEngine` routes `rotorBus` into `ambienceBus` or `ambienceDuckGain` (assert `audio.rotorBus` feeds `aircraftBus -> sfxBus`, never `ambienceBus`).

## Gate 3: Headless Chromium Live Mix & Lifecycle Gates

Extend `docs/audio-audit-20261125/tools/run_listening_audit.py` into a deterministic browser regression check:
1. **Zero Pre-Gesture Activity:** `preGesture.contexts === 0` and `preGesture.preReq === 0`.
2. **Bus Isolation Proof:**
   - Setting `Ambience = 0%`, `Music = 0%`, `SFX = 100%` during flight keeps aircraft engine/rotor active (`RMS > -38 dBFS`, NOT `-92.63 dBFS`).
   - Setting `SFX = 0%`, `Ambience = 100%`, `Music = 0%` isolates environmental weather/world beds cleanly.
3. **Pause / Visibility / Context Loss Safety:** Entering Pause (`Esc`), `document.hidden = true`, or `WEBGL_lose_context` drops output `RMS <= -70 dBFS` within `150 ms`; `endlessDraft` UI preview chime plays cleanly even while simulation is paused.
4. **Heavy Combat Mix Integrity (Boss + Salvo + 5 Explosions + Rain):**
   - Integrated loudness `-18.0` to `-14.0 LUFS`
   - Loudness Range (`LRA`) `5.0 - 9.5 LU` across quiet-to-combat window
   - True Peak **`<= -1.0 dBTP`** (brickwall limiter active)
   - Total simultaneous active nodes `<= 40`; `audio.update()` CPU p95 `< 0.35 ms`; `0` console/AudioContext errors.

## Gate 4: Human Perceptual Acceptance Checklist (Dan & Elisabeth)

Because automated metrics cannot certify musical emotion or subjective annoyance, final sign-off requires human listening across three playback targets:
1. **Studio Headphones:** Verify stereo pan clarity without Haas phase dizziness, absence of `500-2200 Hz` harsh fatigue over a full 15-minute session, and smooth Hangar -> Stage 3 -> Stage 10 musical transitions.
2. **Desktop / Studio Monitors:** Confirm bass weight vs midrange clarity (`boss_horn`, `explosion_sub`, `rotor_main`) and that RWR/GPWS alerts cut through heavy combat cleanly.
3. **Laptop / Mobile Phone Speakers (`<180 Hz` roll-off):** Confirm helicopter/airplane engines, cannon fire, RWR alerts, and rescue chimes remain clearly audible and musical without hollow thinness or speaker rattle.
