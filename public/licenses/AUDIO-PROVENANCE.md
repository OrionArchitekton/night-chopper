# Acoustic Sample Bank v2 Provenance & Checksums

All files in `public/audio/*.ogg` are 100% original, first-party physical-model procedural audio assets generated deterministically offline by `dev/audio_bake/build_acoustic_bank.py` for Night Chopper: Afterlight. No third-party samples, recordings, non-commercial AI models, or external network downloads were used.

## License

- **Dedication**: CC0 1.0 Universal (Public Domain Dedication) / MIT compatible first-party project asset.
- **Origin**: Synthesized mathematically in Python (`numpy` + zero-phase FFT filtering + circular Opus seam alignment) and encoded deterministically with `ffmpeg` (`-fflags +bitexact -c:a libopus`) at `48000 Hz`.
- **Signal Hygiene & Mastering Policy**: Every `.ogg` cue is decoded and verified by `dev/audio_bake/verify_audio_bank.py` to maintain `True Peak <= -1.0 dBTP`, `Peak level dB < -0.8 dBFS`, decoded loop `wrapStepDelta <= 0.015`, mono-safe alerts (`Side/Mid <= -6.0 dB`), and small-speaker translation (`Spk180 >= -3.5 dB`).

## Toolchain Versions

- `python3`: `Python 3.12.3` (`numpy 1.26.4`)
- `sox`: `SoX v14.4.2`
- `ffmpeg`: `6.1.1-3ubuntu5` (`libopus0 1.4-1build1`)
- `ffprobe`: `6.1.1-3ubuntu5`

## Asset Manifest & Decoded Signal Validation (`totalBytes = 355287`, `maxPeakDbfs = -2.278 dBFS`, `maxTruePeakDbtp = -2.2 dBTP`)

| Cue | File | Loop | Duration (s) | Bitrate (kbps) | Size (bytes) | Peak (dBFS) | True Peak (dBTP) | Wrap Delta | Side/Mid (dB) | SHA-256 |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| `rotor_main_loop` | `rotor_main_loop.ogg` | `true` | `4.0065` | `144` | `66885` | `-2.635` | `-2.60` | `0.00629` | `-12.83` | `620708067887f5df1c0c8fe7b63ca184c4647a6d26c6a5221a91da00fbe84ead` |
| `rotor_turbine_loop` | `rotor_turbine_loop.ogg` | `true` | `3.5065` | `128` | `48390` | `-3.283` | `-3.20` | `0.00714` | `-15.01` | `a7bf69b2f3ce218ca7c001a6c6b6d43ba1274a3c814ac5ab4fbba4cbb8105419` |
| `prop_engine_loop` | `prop_engine_loop.ogg` | `true` | `3.2065` | `128` | `40691` | `-2.474` | `-2.50` | `0.00742` | `-24.84` | `1ddaadfde0f2dcd87152328e2595c8b79669956495570e3da0043ca031a5ac90` |
| `rain_ambience_loop` | `rain_ambience_loop.ogg` | `true` | `6.0065` | `128` | `83424` | `-3.234` | `-3.20` | `0.01417` | `-10.81` | `bdff660d02fe41d5390607be35b64a31c50264bad1352302c70cdd94f8626ab4` |
| `cannon_shot` | `cannon_shot.ogg` | `false` | `0.2465` | `112` | `2981` | `-2.326` | `-2.30` | `0.00962` | `-40.58` | `a3ffd598bc3beaf5418ce77273df9e55b71a25743fe683aef2fa2ec8e8142ef8` |
| `missile_launch` | `missile_launch.ogg` | `false` | `0.7065` | `112` | `8753` | `-2.488` | `-2.40` | `0.00220` | `-13.97` | `d9b7777e389b75eb3a05135bfaf4687b018c58730578d2c93d1c30f4c66d2102` |
| `explosion_sub` | `explosion_sub.ogg` | `false` | `1.0565` | `128` | `10385` | `-2.391` | `-2.40` | `0.01765` | `-22.81` | `3e1bd229a0cf38949f367ecdad8b4280673c852db67342e5751fa3d13c6ecc86` |
| `water_splash` | `water_splash.ogg` | `false` | `0.8065` | `112` | `8403` | `-2.975` | `-2.90` | `0.00766` | `-14.82` | `ac73da6446c890b3486036aeef71ebb03084640af1df1c55fbed37d36f6ac5e5` |
| `winch_hoist` | `winch_hoist.ogg` | `true` | `2.5065` | `128` | `34858` | `-4.522` | `-4.50` | `0.00497` | `-21.67` | `bfeebc43daf98e1134085b7f6e575d6cf88e0dee90d4ffbe2281a96de090c816` |
| `cabin_board` | `cabin_board.ogg` | `false` | `0.3865` | `112` | `4656` | `-2.903` | `-2.70` | `0.00799` | `-22.59` | `4a0d761f50bfa050eb01e86d0742e16dcad59056e38ea3d2562daf9eeab1d0dc` |
| `offload_chime` | `offload_chime.ogg` | `false` | `0.5565` | `112` | `6121` | `-2.821` | `-2.80` | `0.00558` | `-25.39` | `29bd50cebbfc218e63d648acac1b1f3543aae6d06b362258caa1bcdfce4e1a5a` |
| `radio_squelch` | `radio_squelch.ogg` | `false` | `0.2065` | `96` | `2687` | `-2.278` | `-2.20` | `0.01572` | `-22.13` | `a9eebf51658d2abccb3e24191e762ceb743dcc660e3b20352c48b3ba697206fb` |
| `sam_lock_alert` | `sam_lock_alert.ogg` | `false` | `0.3065` | `112` | `4468` | `-2.624` | `-2.60` | `0.00000` | `-33.44` | `5d4cdfb2aee0ebc7d29f82d26e737a754a9cac056561f0452e3012ad20c96ee0` |
| `blackout_surge` | `blackout_surge.ogg` | `false` | `0.7565` | `112` | `6418` | `-2.455` | `-2.30` | `0.02629` | `-30.01` | `2c908e2b68327d8c007425ca97808f670f22484b19fd6e293b7b8784c2712bd1` |
| `boss_horn` | `boss_horn.ogg` | `false` | `1.2065` | `128` | `26167` | `-2.432` | `-2.40` | `0.00012` | `-31.10` | `2665d7df4714a040fe1820ef9549c7991f06b230fcd566c7614854db08e558e7` |

## Reproduction & Verification

```bash
python3 dev/audio_bake/build_acoustic_bank.py
python3 dev/audio_bake/verify_audio_bank.py
```
