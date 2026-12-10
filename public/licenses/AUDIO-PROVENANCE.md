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

## Asset Manifest & Decoded Signal Validation (`totalBytes = 1649902`, `maxPeakDbfs = -2.221 dBFS`, `maxTruePeakDbtp = -2.2 dBTP`)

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

## Adaptive Soundtrack Loop Stems (`ACE-Step 1.5`, MIT License)

- **License**: `MIT` (original first-party Night Chopper instrumental themes rendered offline via locally cached `ACE-Step 1.5` `acestep-v15-turbo` with cosine equal-power loop crossfades and Gate 1 decoded Opus verification).

| Cue | File | Loop | Duration (s) | Bitrate (kbps) | Size (bytes) | Peak (dBFS) | True Peak (dBTP) | Wrap Delta | Side/Mid (dB) | SHA-256 |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| `score_hangar_loop` | `score_hangar_loop.ogg` | `true` | `18.0000` | `28` | `76980` | `-3.557` | `-3.60` | `0.00652` | `-6.07` | `933aed4adcfdda0dbd127685ad87bbdcda71af8bb6da2c5d11fd3bdda0a64614` |
| `score_mission_loop` | `score_mission_loop.ogg` | `true` | `20.0000` | `32` | `109033` | `-2.969` | `-2.80` | `0.00155` | `-8.40` | `888828fb91b5a4dfcc39b298c5439b50c757a68df925e88fdaf8aaa92a13d4a7` |
| `score_boss_loop` | `score_boss_loop.ogg` | `true` | `18.0000` | `32` | `83889` | `-2.455` | `-2.30` | `0.00097` | `-9.75` | `511e6ee046794c7dec93a89d586f504b021d7695254c110ce5b60a05d724afca` |

## Optional VHF Radio Dispatch Voice Pack (`public/audio/radio/*.ogg`, `SND-027`)

- **License**: `MIT` (100% original first-party Night Chopper tactical brevity script; persona: `Mission Control Neural Voice (Uncle Dan Drop-In Ready)`).
- **Synthesis & Synthetic Media Disclosure**: `containsSyntheticMedia: true`, `synthesisEngine: chatterbox-tts 0.1.7 (MIT offline neural voice)`, `watermarkPolicy: Resemble-PerTh-Implicit`. When baked with `--mode chatterbox` (`chatterbox-tts 0.1.7` MIT), Resemble **PerTh (`PerthNet Implicit`)** neural watermarking is retained intact.
- **Payload & Mastering**: `22` clips totaling `97554` bytes (`<= 245,760` bytes budget), VoIP-tuned `libopus` (`48000 Hz`, `16 kbps`), `maxTruePeakDbtp = -1.5 dBTP` (`<= -1.5 dBTP`). Lazy-loaded only when Radio Voice is `on` or `brief` (`0` fetches when `off`).

| Clip ID | File | Priority | Duration (s) | Bytes | True Peak (dBTP) | Caption (1:1 HUD Sync) | SHA-256 |
| --- | --- | --- | ---: | ---: | ---: | --- | --- |
| `rad_cabin_full` | `rad_cabin_full.ogg` | `critical` | `1.640` | `3555` | `-2.70` | Cabin full. Return to base. | `877be2f23101bf3ed63c348a90525d7c1f74d8af09181509898ee1f9326ec80f` |
| `rad_all_aboard` | `rad_all_aboard.ogg` | `tactical` | `1.610` | `3482` | `-2.80` | All survivors safe. | `87609c5390017a62978bc8b734d46961576c2eb09659fa92735fa2fefc984399` |
| `rad_radar_dark` | `rad_radar_dark.ogg` | `tactical` | `1.793` | `3889` | `-2.40` | Radar dark. Airspace clear. | `72f794edcc86341dfb865c706b2b807f50fb98938eb35326c62ffabae9ea76d4` |
| `rad_sam_spike` | `rad_sam_spike.ogg` | `critical` | `1.720` | `3714` | `-2.10` | Missile launch! Break! | `f1efa4ee3a01d47365a90a2ad9bdbc98abdab509700f58635a059bceb93f27a9` |
| `rad_blackout` | `rad_blackout.ogg` | `critical` | `2.340` | `4957` | `-2.80` | Grid blackout! Watch altitude. | `b1dee679c20bc52c4769bf463b1186e338aa75ba79eab336c354d3bcce94753c` |
| `rad_boss_inbound` | `rad_boss_inbound.ogg` | `critical` | `1.336` | `2951` | `-1.80` | Heavy contact inbound! | `1fa8658e5c012fce0ee7626c0b5c9e3a03cc0e211927dbb09362f7b76ca56f72` |
| `rad_shield_down` | `rad_shield_down.ogg` | `critical` | `1.950` | `4210` | `-2.00` | Target shield down! Engage! | `d34c42c63f87bae61d3074afca22deaaeaf4a180b1b71b712a17e9e51f74918d` |
| `rad_hot_exfil` | `rad_hot_exfil.ogg` | `critical` | `2.364` | `5075` | `-2.70` | Hot extraction open. Move now! | `4d1b867e04d95c2cd108352fcf2a05a2890da5b027b0dfb8876b66b17ab56ff0` |
| `rad_wingmate` | `rad_wingmate.ogg` | `tactical` | `1.164` | `2617` | `-2.60` | Wingmate on station. | `ed8f531dfb0640249356652ae85122691a8a89ab674908a6c5ec4b3cf85d9718` |
| `rad_farp_ready` | `rad_farp_ready.ogg` | `tactical` | `1.352` | `2989` | `-3.20` | Forward pad secured. | `aa190f5c86a7c086951b9e2e602dd42da473c310d2ef9bad83d6b58e186e63df` |
| `rad_train_alert` | `rad_train_alert.ogg` | `critical` | `1.825` | `4025` | `-2.40` | Runaway express on the viaduct! | `54261ded7176a561ad26a2b98db1e8394aea9633b2d47146e8005391dce2911f` |
| `rad_flood_surge` | `rad_flood_surge.ogg` | `critical` | `1.586` | `3457` | `-2.30` | Spillway surge rising! | `6eca70c7dcd9c8964826f2cd6be3a7f536869a77f824528f3f4dda4170c74bd9` |
| `rad_fireline` | `rad_fireline.ogg` | `critical` | `2.309` | `4863` | `-2.00` | Fireline advancing! Drop retardant. | `8779f9536d13784730a45afca4ff89a3692e82ab429d133972b383c2f1ede6fb` |
| `rad_whiteout` | `rad_whiteout.ogg` | `critical` | `2.141` | `4716` | `-2.70` | Whiteout squall! Instruments only. | `4b85cb8f03158cc6f22d556451ae588c4ca3e1ffc5329920c6165aab877ff980` |
| `rad_emp_warn` | `rad_emp_warn.ogg` | `critical` | `1.516` | `3353` | `-2.30` | EMP charge detected! | `600e503132aa8c6d36bb8d8f086e9d0fe5846c8ea7866d8f40ff27cb97b3147e` |
| `rad_mission_win` | `rad_mission_win.ogg` | `tactical` | `1.582` | `3441` | `-3.30` | Sector clear. Good flying. | `18d8e513571eb0c9a8a242d9aad024be606168c132efa95ced294a08aabab86a` |
| `rad_p2_joined` | `rad_p2_joined.ogg` | `tactical` | `3.282` | `6960` | `-1.50` | Bluejay on wing! Niko and Kyrie, clear the skies! | `1a4709d115f7f3f8e0d73400060be6658ed2620ce13f7d4f459992c42f81388e` |
| `rad_p2_down` | `rad_p2_down.ogg` | `critical` | `2.651` | `5583` | `-2.40` | Wingman down! Hover over the beacon to revive! | `4bc811ecfa6d5f4d48fb11478740df633cb863495cfc6d11a3c4e42a0520e8b8` |
| `rad_p2_revived` | `rad_p2_revived.ogg` | `tactical` | `2.483` | `5266` | `-3.10` | Awesome save! Both choppers back in action! | `3669c4df9fadfae18f49353824077eae7a90d284d8343bba2e3fdd7928b01f5c` |
| `rad_wingman_highfive` | `rad_wingman_highfive.ogg` | `tactical` | `3.145` | `6714` | `-2.40` | Wingman high-five! Full shields and boost! | `52a00623465b7e879ffa75443e19354b4f0f7cba49ae3a3a7babe175c77912ef` |
| `rad_coop_save` | `rad_coop_save.ogg` | `tactical` | `2.516` | `5373` | `-3.80` | Great teamwork, pilots! Crew safe on deck! | `13c1ba308db13db4938abc9ad34430cb502f580ff7c63f36c456ef03a5b55f12` |
| `rad_boss_finish` | `rad_boss_finish.ogg` | `tactical` | `2.993` | `6364` | `-2.00` | Target down! Way to fly, Sunbird and Bluejay! | `a58c07e2d95b327f3efe5f4a4410360fe0ba1da6c9c2819f095f1641cc63e38e` |
