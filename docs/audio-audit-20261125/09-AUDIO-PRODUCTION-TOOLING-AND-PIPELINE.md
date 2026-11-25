# Deliverable 9: Audio Production Tooling & Pipeline Recommendations

## 1. Survey of Installed Orion Estate Audio Capabilities & Hardware

| Component / Surface | Location & Observed Version | License | Current Status & Role for Night Chopper |
|---|---|---|---|
| **Astraeus-01 GPU & OS** | WSL2 Linux, NVIDIA RTX 5060 Ti (`8151 MiB` VRAM) | n/a | Primary dev workstation; runs Playwright Chromium Web Audio PCM verification and offline synthesis. |
| **FFmpeg + libopus** | `/usr/bin/ffmpeg` (`6.1.1-3ubuntu5`, `libopus0 1.4-1build1`), `ffprobe` | LGPL/GPL CLI (outputs unencumbered) | Core deterministic encoder (`-fflags +bitexact -c:a libopus`), EBU R128 loudness (`ebur128=peak=true`), `astats`, HPF speaker simulation. |
| **SoX** | `/usr/bin/sox` (`SoX v14.4.2`) | GPLv2 CLI (outputs unencumbered) | Deterministic zero-dither (`-D`) filtering, EQ, reverb shaping, and headroom gain normalization. |
| **Python DSP & Loudness Stack** | `/home/orion/.local/share/talking-plants-tts/venv` (`scipy 1.17.1`, `librosa 0.11.0`, `soundfile 0.14.0`, `pyloudnorm 0.2.0`, `soxr 1.1.0`, `numpy 1.26.4`, `torchaudio 2.7.1`) | BSD / MIT / ISC | **Ready but unused by `build_acoustic_bank.py`.** Enables ITU-R BS.1770 LUFS gating, STFT spectral analysis, true-peak oversampled measurement, and `scipy.signal` zero-phase IIR filtering. |
| **Chatterbox TTS (Local Voice)** | `chatterbox-tts 0.1.7` (`resemble-perth 1.0.1`) in `talking-plants-tts/venv` + Atlas RTX 3090 (`24 GB`) | **MIT** (code & HF weights) | Proven in `orion-awakens/pipeline/render_tts.py` (`RTF ~0.34`). Zero-cost offline radio callout generation; embeds PerTh watermark (retain as AI-disclosure feature, never strip). |
| **ACE-Step Music Models** | Atlas RTX 3090 (`orion-awakens` / `orion-house-lab`) | **Apache-2.0** (`v1-3.5B`, receipted) / **MIT** (`1.5`, needs receipt) | Viable offline stem/loop generator for atmospheric pads/percussion beds if edited & crossfaded deterministically. |
| **Video Production Kit (`videokit`)** | `/home/orion/src/orion-estate/personal-brand/dan-mercede/video/video-production-kit` | Private first-party | Provides proven 2-pass EBU R128 finishing & **Kenney CC0-1.0 SFX catalog** (`catalog/shared-sfx/`: `impact-sounds`, `interface-sounds`, `rpg-audio`, `ui-audio`, `credit_required: false`). |
| **espeak-ng** | `/usr/bin/espeak-ng` | GPLv3 | Available for rough robotic/synthetic placeholder beep/vocoder tests only (insufficient natural voice quality for final radio comms). |

## 2. Missing Open-Source Capabilities Worth Adding (Commercial-Safe)

| Tool / Package | License | Installation Benefit | Commercial Output Safety |
|---|---|---|---|
| **Audacity** (`>=3.4`) or **Tenacity** | GPLv3 / GPLv2 | Visual waveform seam inspection, multi-track mix auditioning, manual click/pop repair | **Safe** (GPL covers editor binary; exported WAV/Opus assets have zero license taint) |
| **Ardour** (`8.x`) | GPLv2+ | Full multi-bus stem DAW for arranging adaptive music stems and sidechain test mixes | **Safe** |
| **FluidSynth + CC0/MIT SoundFonts** (e.g., GeneralUser GS / MuseScore General MIT) | LGPL-2.1 (synth) + permissive SF2 | Deterministic MIDI-to-WAV rendering of brass, felt piano, taiko, and bass stems for adaptive music | **Verify exact `.sf2` license receipt before commercial use** |
| **opus-tools (`opusenc`, `opusinfo`)** | BSD-3-Clause | Exposes granular Opus loop-padding inspection and bitrate/framesize tuning beyond `ffmpeg` defaults | **Safe** |
| **pydub / pedalboard** (optional Python) | MIT / GPLv3 | Rapid VST3/AU/filter chain auditioning in Python offline bake scripts (`scipy` + `sox` already cover 95% cleanly) | **Safe for asset outputs** |

## 3. Gaps in the Current `dev/audio_bake/` Pipeline

1. **Pre-Filter Crossfade Bug:** `build_acoustic_bank.py` runs `_crossfade_loop()` *before* `sox highpass/equalizer`, allowing IIR phase shift to re-introduce wrap discontinuities up to `0.3706` after Opus `312`-sample pre-skip decoding.
2. **No Post-Decode Loop Verification:** `build_acoustic_bank.py` checks `ffmpeg astats` peak only, never decoding the final `.ogg` back to PCM to assert wrap discontinuity `< 0.015` or mono-sum correlation `>= +0.70` (which would have caught `sam_lock_alert.ogg`'s `+7.54 dB` Haas defect immediately).
3. **Baked Reverb Conflict:** `CUE_SPECS` bakes `sox reverb` directly into dry impacts (`cannon_shot`, `explosion_sub`, `cabin_board`), creating mud when `src/audio.js` feeds them into runtime `ConvolverNode` + `170ms DelayNode`.
4. **No Loudness Normalization (`ebur128`):** Only peak normalization (`gain -n -2.4`) is run, causing `winch_hoist.ogg` (`-10.2 LUFS`) and `offload_chime.ogg` (`-10.5 LUFS`) to sit `6.7 dB` hotter than `blackout_surge.ogg` (`-16.9 LUFS`).

## 4. Recommended Repeatable Audio Production Workflow (`audio_bake` v2)

```mermaid
flowchart LR
  SRC["1. Authoring\nPython DSP / CC0 Kenney /\nChatterbox (MIT) / ACE-Step"] --> NORM["2. Dry Pre-Master\nscipy zero-phase HPF + LUFS target\n+ mono-correlation check"]
  NORM --> LOOP["3. Circular Loop Trim\nPost-EQ 40ms equal-power wrap\n+ Opus 312-sample pre-skip align"]
  LOOP --> ENC["4. Deterministic Encode\nffmpeg -fflags +bitexact -c:a libopus\n48kHz / metadata stripped"]
  ENC --> QC["5. Post-Decode Gate\nebur128 TP <= -1.0 dBTP,\nwrapDelta < 0.015, corr >= 0.70,\n0 'key' JSON fields"]
  QC --> PROV["6. Provenance & Test\nSHA-256 manifest + AUDIO-PROVENANCE.md\n+ headless Chromium PCM CI check"]
```
