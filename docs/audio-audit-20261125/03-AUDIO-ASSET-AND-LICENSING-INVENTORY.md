# Deliverable 3: Audio Asset & Licensing Inventory

**Audited Commit SHA:** `4d15f5905ea6d9090221573881b4846c6dc89bc7`
**Asset Directory:** `public/audio/` (`15` files, **`412,144` bytes** / `402.5 KiB` total)
**Manifest:** `public/audio/manifest.json` (`schemaVersion: 1`, `sampleRate: 48000`, `codec: libopus`)
**Provenance Record:** `public/licenses/AUDIO-PROVENANCE.md`
**Measurement Tool:** [`docs/audio-audit-20261125/tools/analyze_baseline_assets.py`](file:///home/orion/.worktrees/codex/night-chopper-audio-audit-20261125/docs/audio-audit-20261125/tools/analyze_baseline_assets.py) (`asset_signal_metrics.json`)

## 1. Signal, Psychoacoustic & Runtime Usage Inventory (All 15 Assets)

All 15 files match `manifest.json` byte counts and SHA-256 checksums `100%`, carry `CC0-1.0` first-party dedication, and stay below the `-0.8 dBFS` peak ceiling (`max True Peak = -2.0 dBTP` on `rain_ambience_loop.ogg`). All 15 Opus streams contain `initial_padding = 312` samples (`6.5 ms`) at `48000 Hz` stereo.

| Cue ID | Bytes | Dur (s) | I (LUFS) | True Peak (dBTP) | RMS (dBFS) | Sub 20-80Hz | Mid 500-2.2k | Side/Mid (dB) | Loop Wrap Jump | Runtime Status | Perceptual & Technical Critique | Disposition |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|---|---|
| `rotor_main_loop` | `67,694` | `4.0000` | `-13.8` | `-2.2` | `-12.35` | `89.8%` | `3.4%` | `-12.91` | **`0.2906`** | **ACTIVE** (`rotorBus`, heli) | Heavy sub-bass thump (`89.8%`), thin upper-bass/mid slap (`3.4%`), static `tanh` periodicity, `0.29` loop seam step | **REDESIGN** |
| `rotor_turbine_loop` | `54,626` | `3.5000` | `-11.0` | `-2.4` | `-14.51` | `0.0%` | `19.1%` | `-6.44` | **`0.2051`** | **ACTIVE** (`rotorBus`, heli + **55% bleed to airplane**) | Steady `204/408/1224 Hz` whine fatigues ears; bleeds onto `SF-12` airplane (`src/audio.js:1079`) | **REDESIGN + FIX BLEED** |
| `prop_engine_loop` | `47,984` | `3.2000` | `-12.1` | `-2.7` | `-12.86` | `57.1%` | `1.7%` | `-14.83` | **`0.3706`** | **ACTIVE** (`rotorBus`, plane) | Smooth `55 Hz` growl lacks cylinder/prop governor transients; `1.7%` mid pocket vanishes on phones; worst loop jump (`0.37`) | **REDESIGN** |
| `rain_ambience_loop` | `98,291` | `6.0000` | `-12.1` | `-2.0` | `-16.52` | `2.9%` | `11.0%` | **`-0.59`** | **`0.0923`** | **ACTIVE** (`weatherBus`, rain/fronts) | 560 discrete sine-chirp "droplets" sound synthetic/chiptune; nearly uncorrelated L/R; largest single file (`98 KB`) | **REPLACE** |
| `cannon_shot` | `3,687` | `0.2400` | `n/a*` | `-2.2` | `-15.76` | `39.1%` | `3.0%` | `-12.86` | `0.0046` | **ACTIVE** (`fire`) | Decent punchy transient, but baked `sox reverb` stacks onto runtime reverb + `170ms` delay; shared identically by Niko & Kyrie | **REFINE (DRY) + LAYER** |
| `missile_launch` | `8,802` | `0.7000` | `-16.4` | `-2.4` | `-18.93` | `4.5%` | `46.8%` | `-6.16` | `0.0066` | **ACTIVE** (`rocket`, `salvoFire`, `samLaunch`) | Good ignition + whoosh; identical asset shared by player rockets, multi-lock salvo, and enemy SAM launches | **PRESERVE (DRY)** |
| `explosion_sub` | `13,962` | `1.0500` | `-16.0` | `-2.2` | `-14.64` | **`95.7%`** | `1.1%` | `-14.54` | `0.0111` | **ACTIVE** (`explosion`, `chainBlast`, `hardpointBreak`, `bossDown`, `radarDestroyed`, `dropshipIntercepted`) | Huge sub drop (`95.7%` `<80Hz`) that disappears on small speakers; lacks debris/crack mid texture | **AUGMENT (MID/DEBRIS)** |
| `water_splash` | `10,523` | `0.8000` | `-16.5` | `-2.4` | `-18.28` | `2.4%` | `78.8%` | `-7.18` | `0.0080` | **ORPHANED (`0` runtime calls)** | Decoded every session for nothing; upward bubble chirps (`1 + bt*18`) are slightly cartoonish; wire to `crashImpact` over water & boat drops | **WIRE + REFINE** |
| `winch_hoist` | `38,573` | `2.5000` | `-10.2` | `-2.2` | `-12.55` | `0.0%` | `3.3%` | **`-13.63`** | **`0.1518`** | **ACTIVE** (`rotorBus`, `winching`) | Loudest integrated loop (`-10.2 LUFS`) with mechanical 8 Hz ratchet clicks; high loop jump (`0.1518`) | **REFINE LOOP + MOVE BUS** |
| `cabin_board` | `9,086` | `0.4500` | `-12.6` | `-2.4` | `-16.30` | `0.0%` | `99.6%` | `-14.36` | `0.0049` | **ACTIVE** (`winchLatch`, `rescue`, `perfectRescue`, `pickup`) | Crisp dual mechanical latch + `D5->A5` chime; `99.6%` in mid pocket; hardcoded D5/A5 clashes with non-D missions | **PRESERVE LATCH + KEY-ADAPT** |
| `offload_chime` | `18,421` | `0.8500` | `-10.5` | `-2.4` | `-13.98` | `0.2%` | `98.8%` | `-12.80` | `0.0063` | **ACTIVE** (`delivery`, `hotExfilComplete`, `perfectRescue`, `win`) | Warm touchdown thud + `D5-A5-D6` bell; clashes with E-minor/A-minor stages when baked in D | **SPLIT THUD + RUNTIME CHIME** |
| `radio_squelch` | `3,277` | `0.2000` | `n/a*` | `-2.2` | `-13.10` | `0.0%` | `80.7%` | `-1.44` | `0.0302` | **ACTIVE** (`_squelch()`) | Authentic VHF PTT open/close burst (`420-3200 Hz`); very well tuned | **PRESERVE** |
| `sam_lock_alert` | `5,366` | `0.3000` | `n/a*` | `-2.3` | `-13.00` | `0.0%` | `14.3%` | **`+7.54`** | `0.0002` | **ACTIVE** (`samLock`, `samLaunch`) | **CRITICAL DEFECT:** `np.roll(sig, 18)` creates `+7.54 dB` Side>Mid phase inversion; comb-filters in mono | **REPLACE (MONO-SAFE RWR)** |
| `blackout_surge` | `8,872` | `0.7500` | `-16.9` | `-2.3` | `-16.90` | `69.1%` | `0.2%` | `-18.01` | `0.0151` | **ACTIVE** (`blackoutSurge`; `blackoutRing` unwired) | Strong arc snap + 120->24Hz power-down sweep; needs mid-harmonic grit to translate on speakers | **PRESERVE + MID LAYER** |
| `boss_horn` | `22,980` | `1.2000` | `-12.7` | `-2.4` | `-14.18` | `74.6%` | `0.5%` | `-2.81` | `0.0213` | **ACTIVE** (`bossIncoming`, `bossPhaseShift`; `bossHorn` alias uncalled) | Heavy industrial foghorn (`C2+G2`), great for Harbor/Canal, `np.roll(110)` smears mono (`-2.81 dB` SM); needs distinct per-boss variants | **REFINE + SPECIALIZE** |

*\*Note: `ebur128` integrated gating returns `-70.0 LUFS` on clips `< 400 ms` (`cannon_shot`, `radio_squelch`, `sam_lock_alert`); their RMS (`-15.76` to `-13.00 dBFS`) confirms full loudness.*

## 2. Licensing & Estate Provenance Audit

| Source / Library | License | Commercial Rights Verified? | Notes & Constraints |
|---|---|---|---|
| **Night Chopper `public/audio/*.ogg`** | **CC0-1.0** | **Yes** | 100% first-party deterministic synthesis (`dev/audio_bake/build_acoustic_bank.py`), zero third-party samples. |
| **Night Chopper `src/audio.js` procedural synth** | **First-party MIT/Private** | **Yes** | Zero external runtime audio dependencies; Three.js (`MIT`), Open Sans (`Apache-2.0`), Basis (`Apache-2.0`) verified in `public/licenses/`. |
| **Estate `video-production-kit/catalog/shared-sfx/`** | **CC0-1.0** (Kenney packs: `impact-sounds`, `interface-sounds`, `rpg-audio`, `ui-audio`) | **Yes** | Verified locally in `library.manifest.json` + `catalog/shared-sfx/licences/*-License.txt` (`credit_required: false`, CC0). Directly usable for UI clicks, metallic latches, and impact foley if desired. |
| **Orion `chatterbox-tts 0.1.7` (Talking Plants venv)** | **MIT** (code + weights) | **Yes** (with PerTh watermark disclosure) | Verified in `2026-08-20-local-tts-engine-selection-3090-pilot.md`; suitable for offline pre-baked radio voice lines if kept outside live runtime dependencies. |
| **Orion `ACE-Step v1-3.5B` / `1.5`** (Atlas lab) | **Apache-2.0** (`v1`) / **MIT** (`1.5`) | **Yes** (`v1` receipted; `1.5` needs receipt before monetized use) | Verified in `2026-09-13-yue-music-generation-benchmark.md`. |
| **Rejected Models / Libraries** | **CC-BY-NC / Gated** | **No** | `YuE2`, `F5-TTS`, `MusicGen`, `Higgs v3` excluded for commercial/non-commercial ambiguity; `MiniMax Music 3` conditional attribution. |
