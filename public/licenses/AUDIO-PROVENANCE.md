# Acoustic Sample Bank Provenance & Checksums

All files in `public/audio/*.ogg` are 100% original, first-party physical-model procedural audio assets generated deterministically offline by `dev/audio_bake/build_acoustic_bank.py` for Night Chopper: Afterlight. No third-party samples, recordings, or external network downloads were used.

## License

- **Dedication**: CC0 1.0 Universal (Public Domain Dedication) / MIT compatible first-party project asset.
- **Origin**: Synthesized mathematically in Python (`numpy` + `wave`), shaped with `sox -D` (zero random dither), and encoded with `ffmpeg` (`-fflags +bitexact -c:a libopus`) at `48000 Hz`.
- **Peak Headroom Policy**: Every `.ogg` cue is validated with `ffmpeg -i <file>.ogg -af astats=metadata=1 -f null -` and guaranteed to maintain `Peak level dB < -0.8 dBFS` (zero clipping).

## Toolchain Versions

- `python3`: `Python 3.11.14` (`numpy 2.4.6`, also verified byte-identical on system `/usr/bin/python3` `3.12.3` + `numpy 1.26.4`)
- `sox`: `SoX v14.4.2` (`sox 14.4.2+git20190427-4build4`)
- `ffmpeg`: `6.1.1-3ubuntu5` (`libopus0 1.4-1build1`)
- `ffprobe`: `6.1.1-3ubuntu5`

## Asset Manifest & Peak Validation (`totalBytes = 412144`, `maxPeakDbfs = -2.174 dBFS`)

| Cue | File | Loop | Duration (s) | Bitrate (kbps) | Size (bytes) | Peak (dBFS) | RMS (dBFS) | SHA-256 |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | --- |
| `rotor_main_loop` | `rotor_main_loop.ogg` | `true` | `4.0065` | `144` | `67694` | `-2.174` | `-12.189` | `102009e22adca42f6fabf9bb341cdda560d7c8688227ead8e276edbf87d508ae` |
| `rotor_turbine_loop` | `rotor_turbine_loop.ogg` | `true` | `3.5065` | `128` | `54626` | `-2.520` | `-14.452` | `2c2e5c47de16d37d7a3a3970892ee1c634784c673692621ec7c1f284e3685521` |
| `prop_engine_loop` | `prop_engine_loop.ogg` | `true` | `3.2065` | `128` | `47984` | `-2.669` | `-12.849` | `4fa04c3d29b90977ce20dcc986b4150c3d50fa41e9226d2f0115639c4659730c` |
| `rain_ambience_loop` | `rain_ambience_loop.ogg` | `true` | `6.0065` | `144` | `98291` | `-2.188` | `-15.868` | `34a91606e4a777d1eb7a30ebd61150fccb9c6518a14cc6494d4bcb4df404dbf7` |
| `cannon_shot` | `cannon_shot.ogg` | `false` | `0.2465` | `112` | `3687` | `-2.193` | `-15.737` | `23e5529be565bec5c5cb89fdbf4a14a3e9b5d35c499b0b91c3cc6a642dcc88f2` |
| `missile_launch` | `missile_launch.ogg` | `false` | `0.7065` | `112` | `8802` | `-2.452` | `-18.905` | `f0fb024a14ac007df041bf9ab24a6e938faf759077e514ebabed12f857b39fc2` |
| `explosion_sub` | `explosion_sub.ogg` | `false` | `1.0565` | `128` | `13962` | `-2.229` | `-14.580` | `448caa776a63d33a1fb339139fbbb4c6eceab6589286df56b172a5bd71a80266` |
| `water_splash` | `water_splash.ogg` | `false` | `0.8065` | `112` | `10523` | `-2.460` | `-18.251` | `6aa39ac9de49b28408febdba37454ec5a22548773576554af044a7db9b79aef6` |
| `winch_hoist` | `winch_hoist.ogg` | `true` | `2.5065` | `128` | `38573` | `-2.237` | `-12.522` | `fe19b3e44552478cc066eb8dc1f17c132c4d82031d004878d009097ea23d238e` |
| `cabin_board` | `cabin_board.ogg` | `false` | `0.4565` | `112` | `9086` | `-2.422` | `-16.019` | `0406d793e8985c67cd8af6af0c909bae59aa7294544ce07904c49e0eb4fc0af6` |
| `offload_chime` | `offload_chime.ogg` | `false` | `0.8565` | `112` | `18421` | `-2.434` | `-13.977` | `a1bab739899c12dbd4f148dc652f6312147d27838f2388f5306da612679a5833` |
| `radio_squelch` | `radio_squelch.ogg` | `false` | `0.2065` | `96` | `3277` | `-2.209` | `-12.671` | `94aaf414f38d53f89f4d3ebd73fe68a104b21e990c3611af85837f92631d9560` |
| `sam_lock_alert` | `sam_lock_alert.ogg` | `false` | `0.3065` | `112` | `5366` | `-2.314` | `-12.996` | `05218805f02950605a7286b383e7c0572e3c56263f29d50c3a2033f3797abfcd` |
| `blackout_surge` | `blackout_surge.ogg` | `false` | `0.7565` | `112` | `8872` | `-2.406` | `-16.842` | `e4e78c3462e42a0fffd23fe550b4224c0abf9e35ddd0cdb05a93d586bb42118f` |
| `boss_horn` | `boss_horn.ogg` | `false` | `1.2065` | `128` | `22980` | `-2.437` | `-14.048` | `ec55ab470e0b486eabf93db00aeae5fa884c88d35594a14d9683aa71e9a047a7` |

## Reproduction

```bash
python3 dev/audio_bake/build_acoustic_bank.py
```
