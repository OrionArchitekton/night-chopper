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

## Asset Manifest & Decoded Signal Validation (`totalBytes = 1380000`, `maxPeakDbfs = -2.221 dBFS`, `maxTruePeakDbtp = -2.2 dBTP`)

| Cue | File | Loop | Duration (s) | Bitrate (kbps) | Size (bytes) | Peak (dBFS) | True Peak (dBTP) | Wrap Delta | Side/Mid (dB) | SHA-256 |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| `rotor_main_loop` | `rotor_main_loop.ogg` | `true` | `4.0065` | `144` | `66885` | `-2.635` | `-2.60` | `0.00629` | `-12.83` | `620708067887f5df1c0c8fe7b63ca184c4647a6d26c6a5221a91da00fbe84ead` |
| `rotor_turbine_loop` | `rotor_turbine_loop.ogg` | `true` | `3.5065` | `128` | `48390` | `-3.283` | `-3.20` | `0.00714` | `-15.01` | `a7bf69b2f3ce218ca7c001a6c6b6d43ba1274a3c814ac5ab4fbba4cbb8105419` |
| `prop_engine_loop` | `prop_engine_loop.ogg` | `true` | `3.2065` | `128` | `40691` | `-2.474` | `-2.50` | `0.00742` | `-24.84` | `1ddaadfde0f2dcd87152328e2595c8b79669956495570e3da0043ca031a5ac90` |
| `rain_ambience_loop` | `rain_ambience_loop.ogg` | `true` | `6.0065` | `128` | `83424` | `-3.234` | `-3.20` | `0.01417` | `-10.81` | `bdff660d02fe41d5390607be35b64a31c50264bad1352302c70cdd94f8626ab4` |
| `amb_harbor_loop` | `amb_harbor_loop.ogg` | `true` | `4.0065` | `96` | `43212` | `-4.358` | `-4.40` | `0.00152` | `-10.21` | `e7a5806a0ed24bfcdda6f3f28e1b37998be6a9abeb68a8d2460231576b35dbdc` |
| `amb_canal_loop` | `amb_canal_loop.ogg` | `true` | `4.0065` | `96` | `42756` | `-4.100` | `-4.10` | `0.00132` | `-7.83` | `d2a894032ea05364a29df947942bff09e9071f2d5130edaa535256f68626e881` |
| `amb_islands_loop` | `amb_islands_loop.ogg` | `true` | `4.0065` | `96` | `42662` | `-3.960` | `-4.00` | `0.00420` | `-9.93` | `e3682f57819aa8c94f397a06b4a68ba073386d251318936260a8aeca49da8cd5` |
| `amb_canyon_loop` | `amb_canyon_loop.ogg` | `true` | `3.8065` | `96` | `39579` | `-4.478` | `-4.50` | `0.00475` | `-5.03` | `c69147a2c2de4dbfe6e4f037ed58857e36874009bd290cb560cee15d532f6578` |
| `amb_citadel_loop` | `amb_citadel_loop.ogg` | `true` | `4.0065` | `96` | `43441` | `-4.366` | `-4.40` | `0.00224` | `-9.54` | `5a069fe46259edbc9aa6022dce01ad96ad1c3eb5b0f32838807947280a38c955` |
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
| `mus_pad_coastal` | `mus_pad_coastal.ogg` | `false` | `8.0065` | `128` | `144849` | `-2.993` | `-3.00` | `0.00000` | `-2.27` | `0584c132d7bc42495faa187245ea18cd84655eab87bfea8d35827606be9fb5d8` |
| `mus_pad_glacial` | `mus_pad_glacial.ogg` | `false` | `8.0065` | `128` | `156056` | `-2.952` | `-3.00` | `0.00000` | `-20.93` | `fc2000aff95a393d652cc115e1167521b42992754bd3244af200a80d6189c1e9` |
| `mus_pad_inferno` | `mus_pad_inferno.ogg` | `false` | `8.0065` | `128` | `150122` | `-2.629` | `-2.60` | `0.00000` | `0.03` | `c4227c5b03e7517a89f39e7a4be201dd680e52d40e02249138c44db777dc86f8` |
| `mus_bass_analog` | `mus_bass_analog.ogg` | `false` | `3.6065` | `128` | `67363` | `-2.221` | `-2.20` | `0.00115` | `-15.58` | `a15b61537ecad26f3ec86497c2913aec5e46a54757731364ca1b6916ff278c46` |
| `mus_felt_piano` | `mus_felt_piano.ogg` | `false` | `4.4065` | `128` | `75466` | `-2.918` | `-2.90` | `0.00082` | `-27.76` | `c53e9c52ab54bd8da16729ca48f1696edda517e3f85de298c46d8e9284c0f666` |
| `mus_brass_swell` | `mus_brass_swell.ogg` | `false` | `5.4065` | `144` | `135818` | `-2.358` | `-2.40` | `0.00217` | `1.61` | `f3cd861b479ba18e96e3cc5af23d65f11f987a9ff24c1d1accd692832cf24377` |
| `mus_taiko_kit` | `mus_taiko_kit.ogg` | `false` | `4.6065` | `144` | `66502` | `-2.501` | `-2.50` | `0.00389` | `-25.37` | `90970d331cac836438f44da97d980464c91311e1e7451eacd61f707a0be6f114` |
| `mus_snare_brush` | `mus_snare_brush.ogg` | `false` | `4.0065` | `128` | `16887` | `-2.492` | `-2.50` | `0.00186` | `-22.05` | `e8f3180cabc5a1becf41e8e53034e4b4ccd1ee6d3e541dd7c86300d749e60cde` |

## Reproduction & Verification

```bash
python3 dev/audio_bake/build_acoustic_bank.py
python3 dev/audio_bake/verify_audio_bank.py
```

## Optional VHF Radio Dispatch Voice Pack (`public/audio/radio/*.ogg`, `SND-027`)

- **License**: `CC0-1.0` (100% original first-party Night Chopper tactical brevity script; zero third-party samples or real-person voice cloning).
- **Synthesis & Synthetic Media Disclosure**: `containsSyntheticMedia: true`, `synthesisEngine: first-party Rosenberg-Klatt VHF formant dispatch synthesizer (--mode chatterbox supported)`, `watermarkPolicy: procedural-vhf-formant (Resemble-PerTh-Implicit retained when baked with --mode chatterbox)`. When re-baked with `--mode chatterbox` (`chatterbox-tts 0.1.7` MIT), Resemble **PerTh (`PerthNet Implicit`)** neural watermarking is retained intact.
- **Payload & Mastering**: `16` clips totaling `59211` bytes (`<= 245,760` bytes budget), VoIP-tuned `libopus` (`48000 Hz`, `20 kbps`), `maxTruePeakDbtp = -1.9 dBTP` (`<= -1.5 dBTP`). Lazy-loaded only when Radio Voice is `on` or `brief` (`0` fetches when `off`).

| Clip ID | File | Priority | Duration (s) | Bytes | True Peak (dBTP) | Caption (1:1 HUD Sync) | SHA-256 |
| --- | --- | --- | ---: | ---: | ---: | --- | --- |
| `rad_cabin_full` | `rad_cabin_full.ogg` | `critical` | `1.568` | `4070` | `-3.30` | Cabin full. Return to base. | `b3f9c5d010c2190979d11f9a7eafd853cc0499d1163f920fb322a79a25b86ccd` |
| `rad_all_aboard` | `rad_all_aboard.ogg` | `tactical` | `1.222` | `3115` | `-3.20` | All survivors safe. | `57af9d8edd0b00260b299b5ad393d15048735cc9cee2d51fae7a3d808e29c886` |
| `rad_radar_dark` | `rad_radar_dark.ogg` | `tactical` | `1.444` | `3576` | `-4.30` | Radar dark. Airspace clear. | `94d512dcb497073058e7aa45816a68b13e029c07b4c5ca54c8f6e5bb7b9b6768` |
| `rad_sam_spike` | `rad_sam_spike.ogg` | `critical` | `1.112` | `2894` | `-3.90` | Missile launch! Break! | `bb96cb2fadba96fe6272ae86d88bdfac78631e40eb3cd6ffd2520a5237dc653b` |
| `rad_blackout` | `rad_blackout.ogg` | `critical` | `1.624` | `4230` | `-3.00` | Grid blackout! Watch altitude. | `dd6a65f1ad0a03b520720952d69f88fa8cc31d60cdfbc8a7abefb2149bd4a6f4` |
| `rad_boss_inbound` | `rad_boss_inbound.ogg` | `critical` | `1.264` | `3323` | `-3.10` | Heavy contact inbound! | `4d7fac97ae799ca350beaf9aca059b2b48df7bfa3de1260326b69c02761b1057` |
| `rad_shield_down` | `rad_shield_down.ogg` | `critical` | `1.444` | `3752` | `-2.40` | Target shield down! Engage! | `3b28a91cb78a9e872965c4f4ea3630ca079ee44f5678dc30f83dca9e3069eb37` |
| `rad_hot_exfil` | `rad_hot_exfil.ogg` | `critical` | `1.740` | `4523` | `-3.50` | Hot extraction open. Move now! | `fa226937303ee709978097a4a47902bb68e9e0e4b5de510e3abed44182d0e5d1` |
| `rad_wingmate` | `rad_wingmate.ogg` | `tactical` | `1.236` | `3233` | `-2.30` | Wingmate on station. | `30c1a0f435c43bd2f42290c00541e1625a0eeff16345ced62838185ebce04965` |
| `rad_farp_ready` | `rad_farp_ready.ogg` | `tactical` | `1.236` | `3218` | `-1.90` | Forward pad secured. | `15a3e1cb8c455c05ca936bba1eb9f4ffee72381fd746735bbf55f7c229d19db5` |
| `rad_train_alert` | `rad_train_alert.ogg` | `critical` | `1.740` | `4576` | `-2.60` | Runaway express on the viaduct! | `5c4024275b923994ec210cc4188fe05a96a8d467568279801d8945122ce60e9b` |
| `rad_flood_surge` | `rad_flood_surge.ogg` | `critical` | `1.264` | `3386` | `-2.50` | Spillway surge rising! | `21e039751722fbc573589395c0da69c9b26927cb76f761f9d82bc6fb1e53f611` |
| `rad_fireline` | `rad_fireline.ogg` | `critical` | `1.740` | `4559` | `-2.20` | Fireline advancing! Drop retardant. | `664a7b741ed04317dab6e3132b9712348ead7d2baef5e8c9abf715904fea717c` |
| `rad_whiteout` | `rad_whiteout.ogg` | `critical` | `1.680` | `4437` | `-2.80` | Whiteout squall! Instruments only. | `975ddde43600f51330afa96d012bd20b4d773e080b98f590e9ddc320a1c5cefc` |
| `rad_emp_warn` | `rad_emp_warn.ogg` | `critical` | `1.236` | `3256` | `-2.00` | EMP charge detected! | `9af9fc785b06789c74cebe2231b0909dce839d384e8812ddcb96aa89d11096a9` |
| `rad_mission_win` | `rad_mission_win.ogg` | `tactical` | `1.154` | `3063` | `-2.50` | Sector clear. Good flying. | `cdc12316744a7bc2e5297e4f497577cfb2721c62aa406876040bb36a33004997` |
