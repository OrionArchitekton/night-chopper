# Deliverable 7: Proposed Professional Sound Direction

## 1. Overall Sonic Identity: *"Tactical Midnight Aviation: Cold Steel, Warm Rescue, High-Voltage Storm"*

Night Chopper: Afterlight 3D sits at the intersection of crisp nocturnal military SAR aviation and hopeful, high-stakes arcade heroism. Its soundscape must never sound like continuous white noise or generic 8-bit chiptunes; instead, every sound occupies a deliberate **frequency and spatial lane**:

| Spectral Lane | Band | Assigned Elements | Mix Rules |
|---|---|---|---|
| **Weight & Impact** | `35 - 110 Hz` | Explosion sub-boom, volcano rumble, boss horn body, music sub-bass | Duck sub-bass `-4 dB` during `explosion` / `chainBlast` so blasts punch cleanly |
| **Airframe Identity** | `110 - 320 Hz` | Main rotor thump (`70-180 Hz`), prop cylinder bark (`110-260 Hz`), distant thunder | **Upper-bass harmonic saturation ensures translation on laptop/phone speakers** |
| **Warmth & Space** | `320 - 650 Hz` | Music pads, canyon/citadel early reflections, hover airflow | Single clean `-3.5 dB` room dip on ambience only (never double-notched) |
| **Tactical Pocket** | `650 - 2600 Hz` | **Protected Zone:** RWR alerts, GPWS pull-up, radio squelch/voices, rescue chimes, cabin latch | Sidechain ducks Music (`-3.5 dB`) & Weather (`-6 dB`); **never** ducks player engine violently |
| **Transient & Air** | `2.6 - 12 kHz` | Niko 20mm shells, Kyrie rail snap, flare sizzle, canopy rain patter, sparks | Rolled off gently above `10 kHz` on background beds to prevent ear fatigue |

## 2. Aircraft & Vehicle Audio Architecture

### 2.1 Dedicated `aircraftBus` (Fix `SND-001` & `SND-009`)
Move `rotorBus` out of `ambienceBus` into a dedicated `aircraftBus` routed under `sfxBus` (respecting the **Effects** slider and remaining immune to `-5 dB` ambience ducking, with at most `-1.5 dB` gentle micro-duck during critical GPWS/RWR alerts).

### 2.2 NC-07 Helicopter (`prototypes/study_01_nc07_heli_layered_state.ogg`)
1. **Startup Spool & Shutdown (`briefing` -> `playing` -> `win`/`lose`):** `1.2 s` turboshaft N1 igniter whine + rotor blades catching air (`8 Hz -> 16.5 Hz`) on mission launch; clean blade-coastdown on landing/defeat.
2. **4-Layer State-Driven Synthesis + Opus Bank:**
   - **Main Rotor Aerodynamic Vortex:** Smooth circular-crossfaded `rotor_main_loop` (trimmed past 312-sample Opus padding) + `80-220 Hz` harmonic body so it reads on small speakers.
   - **BVI (Blade-Vortex Interaction) Bank/Descent Slap:** Modulated sharply by `bankRate` and negative `climb` (`R`/`F` descent), using filtered broadband aerodynamic snaps rather than raw sawtooth buzz.
   - **Turboshaft N1/N2 & Tail Rotor:** Pitch-tracks collective load (`winchLoad` + `climb`) and yaw (`absBankRate`).
   - **Ground-Effect Cushion & Surface Coupling (`altitude < 12 m`):** Warm low-shelf resonance over concrete/roofs vs subtle mist spray over water (`harbor`, `canal`, `rain`).
3. **Hull Damage & Rotor Stress State (`hp < 35%` or `rotorStress > 0.5`):** Subtle metallic bearing chatter + intermittent governor RPM sag (`-4%` pitch wobble) giving visceral physical warning before defeat.

### 2.3 SF-12 Airplane (`prototypes/study_02_sf12_skyhook_prop_flyby.ogg`)
- **Zero Helicopter Turbine Bleed:** Explicitly gate `rotorTurbine` gain to `heliWeight` (`1 - blend`), eliminating the `0.55` helicopter bleed in `src/audio.js:1079`.
- **Twin-Turboprop Identity:** Dual slightly detuned prop-harmonic oscillators (`68 Hz` & `68.7 Hz`) + prop-governor load shift during steep banks and `W`/`S` throttle sweeps + crisp airframe slipstream hiss + taut steel cable **Skyhook Snatch** on rescue passes.

### 2.4 Enemy, Ground & Maritime Vehicles
- **Enemy Interceptors (`interceptorNearMiss`):** Short high-Q bandpass jet/rotor Doppler whoosh (`2.4 kHz -> 380 Hz`) when diving past `<16 m`.
- **Heavy Gunships / Dropships (`dropshipInbound`):** Distinct `90 Hz` coaxial tiltrotor throb panned to approach bearing.
- **Ground Convoys, Trains & Maritime Boats:** Proximity-attenuated (`<45 m`) loop layers when hovering to rescue moving platforms: diesel truck idle (`Afterlight`, `Ember Ridge`, `Wildfire`, `Caldera`), steel rail clatter (`Neon Crossing`, `Frostline`, `Polar Crown`), and harbor tug/cutter diesel chug + hull wake lap (`Harbor Lights`, `Rainfall Basin`).

## 3. Combat, Pilot Arsenal & Tactical SAR Sound Design

### 3.1 Pilot & Keystone Weapon Differentiation (`prototypes/study_04_niko_vs_kyrie_combat_arsenal.ogg`)
- **Niko (`Sunbird`, `e.rail = false`):** Punchy `20mm` rotary autocannon (`190->68 Hz` mechanical punch + crisp `2.8 kHz` brass casing clink).
- **Kyrie (`Bluejay`, `e.rail = true`):** Tight sci-fi magnetic rail-pulse (`1.45 kHz -> 320 Hz` plasma transient + `4.2 kHz` capacitor discharge shimmer).
- **Specialist Keystones:** Distinct subtle layers for `Overclock Barrels` (higher cyclic ROF snap), `Ion-Arc Rounds` (`chainArc` electrical zap), `Thermobaric Warhead` (deep delayed secondary pressure wave), and `Micro-Salvo` (rapid triple micro-whistle).

### 3.2 Threat, Crash & SAR Payoff Loop (`prototypes/study_05_tactical_rwr_and_key_aware_sar.ogg`)
- **Mono-Safe RWR Cadence:** Replace Haas-inverted `sam_lock_alert.ogg` (`+7.54 dB` SM) with clean center/level-panned RWR search ping (`1.28 kHz`) -> escalating lock chirp (`1.64-1.91 kHz`) -> launch warble (`1.45 kHz +/- 420 Hz`).
- **`1.35s` Enemy Crash Spirals & `crashImpact`:** Add subtle descending airframe whistle during `1.35s` spiral and **wire `crashImpact` to `water_splash.ogg` over water (`harbor`, `canal`, `islands`, `rain`) vs heavy metallic ground impact crunch on land**.
- **Key-Aware SAR Boarding & Offload:** Split mechanical harness latch (`cabin_board_latch.ogg`, non-pitched) from runtime harmonic boarding chimes tuned dynamically to the current mission's root/scale (`D Dorian`, `C Minor`, `E Aeolian`, `A Minor`), rising per rescued seat (`1/4` -> `4/4`) and resolving cleanly on `delivery` / `wingmateRelay`.

## 4. Environmental Soundscapes & Boss Identities

- **Replace Sine-Ping Rain (`prototypes/study_03_maritime_rain_soundscape.ogg`):** Replace `rain_ambience_loop.ogg`'s 560 tonal sine droplets with stochastic velvet-noise bursts (`1.6-7.5 kHz`) + fuselage canopy patter + low ocean swell.
- **Give Every Non-Weather Map an Ambient Bed (`harbor`, `canal`, `islands`, `canyon`, `citadel`):** Subtle `~12-18 dB` below engine beds: harbor swell & distant buoy bell (S1), urban rail hum & canal lap (S2), coastal wind & substation 60 Hz hum that cuts to vacuum silence during Grid Blackout (S3), dry gorge wind whistle (S4), stone seawall wind (S6).
- **Ten Unique Boss Sonic Signatures:** Modulate `boss_horn` and add biome-specific boss signature timbres (`Harbor Warden` foghorn + searchlight hum; `Crosswind` turbine gust scream; `Blackout` high-voltage arc ring; `Ridgekeeper` heavy mortar thump; `Whiteout` ice-wind howl; `Daybreak` solar flare harmonic chime; `Downpour` hydro-storm crackle; `Firebrand` thermal roar; `Borealis` resonant EMP hum; `Tempest` sub-tectonic volcanic chord).

## 5. Voice, Radio & Narrative Audio Evaluation

| Consideration | Assessment & Recommendation |
|---|---|
| **Gameplay Value** | **High** for mission clarity (`CABIN FULL`, `RADAR CLEARED`, `FINAL RESCUE UNLOCKED`, `SPOTTED`, `BLACKOUT`), especially when eyes are locked on dodging flak/SAMs. |
| **Repetition & Fatigue Risk** | **High if verbose.** Full-sentence narration repeats annoyingly across replays. Limit to **terse 1-2 second NATO-brevity callouts** (`"Cabin full - RTB"`, `"Radar dark"`, `"Spike north"`, `"Blackout surge!"`, `"All aboard"`). |
| **Zero-Paid-Dependency Local Workflow** | Use Orion's already-installed **`chatterbox-tts 0.1.7` (MIT)** offline on Atlas/Astraeus to bake a curated set of `24-32` compressed Opus radio clips (`~220-280 KiB` total, bandpass `450-3000 Hz` + VHF compression + `radio_squelch.ogg` pre/post roll), toggled via a **Radio Voice (`On / Brief Only / Off`)** setting. Disclose PerTh watermark per estate policy. |
| **Mandatory Accessibility Parity** | Every spoken radio cue MUST map 1:1 to existing HUD `#toast` / `#flight-warning` / `#radio-order` text plus `#acoustic-ring` directional arcs so deaf/hard-of-hearing or muted players miss zero information. |

## 6. Interface Sound Standards & Disposition of Existing Assets

- **UI Sound Palette:** Replace identical `760->1050 Hz` `ui` sine sweeps with 4 distinct micro-cues (`ui_hover_tick` subtle `18 ms` click, `ui_select` warm avionics switch, `ui_launch_engage` turbine/radio confirm, `ui_back_cancel` soft downward detent), while fixing `endlessDraft` and `perkPicked` to play cleanly on an un-paused UI channel.
- **Asset Disposition Summary:** Preserve `radio_squelch.ogg` & `missile_launch.ogg` (dry); Wire + refine `water_splash.ogg`; Split `cabin_board` & `offload_chime` into non-pitched mechanical foley + key-aware runtime chimes; Redesign `rotor_main`, `rotor_turbine`, `prop_engine`, `winch_hoist`, `explosion_sub` (add mid punch), `boss_horn` (remove Haas delay); Replace `rain_ambience_loop.ogg` & `sam_lock_alert.ogg`.
