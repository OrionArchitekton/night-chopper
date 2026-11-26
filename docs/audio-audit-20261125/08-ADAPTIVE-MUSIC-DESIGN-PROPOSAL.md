# Deliverable 8: Adaptive Music Design Proposal

## 1. Critique of Current Musical Identity (`src/audio.js:1252-1315`)

- **What Works:** The lookahead step sequencer (`NOTE_STEP = 60/94/2 = 0.319s`), 6 vertical stems (Pad, Bass, Arp, Percussion, Overdrive Shimmer, Boss Phase 2/3 Ostinato), and tempo acceleration (`0.96 -> 0.91 -> 0.86`) respond smoothly to gameplay without stalling frame rates.
- **Musical & Emotional Weaknesses:**
  1. **Single Tempo & Groove Across All Contexts:** Every state (Hangar menu, Briefing, Patrol, Rescue, all 10 missions) runs at `94 BPM` (`NOTE_STEP`) using the same 4-bar chord loop and raw `sine`/`triangle`/`sawtooth` oscillators.
  2. **Dead `musicFamily` Metadata (`src/missions/registry.js`):** Each mission defines `musicFamily`, yet `audio.js` ignores it and re-derives 4 coarse families (`cold`, `hot`, `canyon`, `base`), giving Stage 1 Harbor, Stage 2 Canal, Stage 3 Afterlight, and Stage 7 Rainfall identical chord progressions (`Dm - Bb - F - C`).
  3. **Hangar & Briefing Silence/Monotony:** The Hangar menu plays no dedicated nocturnal title theme (just `intensity = 0.05` idle drone if unlocked).
  4. **Chromatic Key Clashes on Stingers:** `win`, `lose`, `levelUp`, `rescue`, `cabinBoard`, and `offloadChime` are hardcoded in **D minor / D major**, while `cold` (Stages 5, 9) is in **E minor**, `canyon` (Stages 4, 6) is in **C minor**, and `hot` (Stages 8, 10) is in **A minor / Bb Phrygian**. Winning Stage 5 plays a D-major arpeggio directly over an E-minor pad!
  5. **Zero Intentional Silence:** Nothing ever breathes; even Grid Blackout (`Afterlight`) or pre-boss buildup never drops the beat for dramatic tension.

## 2. Proposed Hybrid Adaptive Score Architecture

Keep the exact zero-drift Web Audio lookahead clock (`AudioEngine`), **upgraded with key-aware harmonic tables + ~`750 KiB` of compact CC0/first-party Opus instrument one-shots & percussion loops** (warm analog synth bass pluck, felt/electric piano transient, muted brass swell, clean industrial taiko kick/snare/shaker, and atmospheric pad grains) so the score gains real acoustic weight inside a `<= 2.0 MiB` total game audio budget.

```mermaid
stateDiagram-v2
  [*] --> HangarNocturne: "Gesture Unlock (Beatless Pad + Soft Pulse)"
  HangarNocturne --> BriefingTension: "Launch Click (Sub Drone + Telemetry Sonar)"
  BriefingTension --> ExplorationLayer: "Takeoff (Stems 1+2: Pad + Quiet Bass)"
  ExplorationLayer --> RescueFocus: "Winching / Hover (High-Cut Gentle + Warm Mid)"
  ExplorationLayer --> CombatEscalation: "Threat > 0.4 / SAM / Hot Exfil (Stem 3+4 Drums)"
  CombatEscalation --> IntentionalSilence: "Grid Blackout / Pre-Boss Eye (1.2s Drop)"
  IntentionalSilence --> BossAssault: "Boss Horn (Stem 5+6 Brass Ostinato + Tempo +8%)"
  BossAssault --> KeyLockedStinger: "Boss Down / Victory / Defeat"
```

## 3. Suite & Mode Musical Direction (Original & Commercially Clear)

| Context / Stages | Musical Key & Scale | Base BPM | Sonic Palette & Motif Identity | Adaptive Escalation Behavior |
|---|---|---|---|---|
| **Hangar Nocturne & Briefing** | `D Dorian` | `76 BPM` (rubato pad) | Warm Juno-style detuned pad, soft Rhodes/felt ping every 2 bars, distant VHF telemetry shimmer | Briefing adds subtle `76 BPM` sub pulse; **zero harsh drums before takeoff**. |
| **Suite I: Coastal Night** (S1 Harbor, S2 Canal) | `D Dorian` (`D-E-F-G-A-B-C`) | `96 -> 104 BPM` | Heroic midnight synthwave: warm analog bass, clean arpeggiated fifths, restrained snare | Stage 1 adds maritime bell motif; Stage 2 adds driving 16th hi-hat rail pulse. |
| **Suite II: Afterlight Blackout** (S3 Islands) | `C Minor` (`C-D-Eb-F-G-Ab-Bb`) | `104 -> 114 BPM` | Signature *Afterlight* theme: deep sub-pulse, sonar pluck, tense minor-9th pad | **Intentional Silence:** `1.2 s` vacuum drop-out on `blackoutSurge` before low sub-pulse re-enters. |
| **Suite III: Stone & Gorge** (S4 Canyon, S6 Citadel) | `F Minor / Phrygian` | `110 -> 118 BPM` | Dry percussive rim/tom patterns, brassy fifth swells, wide canyon delay tail | S4 uses dusty acoustic bass pluck; S6 adds heroic dawn horn motif in Phase 2/3. |
| **Suite IV: Sub-Zero Frontier** (S5 Frostline, S9 Polar) | `E Aeolian` (`E-F#-G-A-B-C-D`) | `100 -> 110 BPM` | Crystalline glass bells, airy cold pad, crisp brushed percussion | S9 adds pulsing EMP synth bass ostinato distinct from S5's sparse alpine chimes. |
| **Suite V: Inferno Finale** (S7 Rain, S8 Wildfire, S10 Caldera) | `A Minor / Phrygian` | `114 -> 126 BPM` | Driving industrial taiko drums, urgent low brass ostinato, soaring octave lead on Overdrive | S10 *Tempest* Phase 3 unlocks full tempo (`126 BPM`) + double-kick climax -> resolves to **Campaign Victory Fanfare**. |

## 4. Key-Locked Contextual Stingers, Ducking & Intentional Silence

1. **Key-Aware Stinger Engine:** Pass current suite root MIDI note (`D=62`, `C=60`, `F=65`, `E=64`, `A=69`) and mode intervals into `rescue`, `perfectRescue`, `delivery`, `win`, `lose`, and `bossDown`. Every harmonic chime resolves cleanly inside the active level's chord progression, eliminating 100% of cross-key semitone clashes.
2. **Vertical Reorchestration (4 Continuous Stems + 2 Overlay Stems):** Smoothly crossfade stem gains (`setTargetAtTime`, `tc = 0.35s`) rather than hard-switching oscillator steps; filter `musicFilter` down to `1.1 kHz` during `winching` or `lowCover` stealth so player focus locks onto cable tension and enemy searchlights.
3. **Intentional Negative Space:**
   - Mute percussion + arp for `1.2 s` on `blackoutSurge` (`Afterlight`) and for `0.8 s` right as a Boss enters (`bossIncoming`) so `boss_horn` hits in clean space.
   - Mute music completely for `1.5 s` on player `hit` fatal blow before `lose` elegy enters.
4. **Commercial Licensing Compliance:** All procedural synthesis, custom Opus multi-samples (baked via `numpy`/`sox`/`ffmpeg`), and any optional offline `ACE-Step v1-3.5B` (Apache-2.0) / `ACE-Step 1.5` (MIT, receipted) stems remain 100% original and commercially clear. No third-party protected melodies or `CC-BY-NC` models (`MusicGen`, `YuE2`) are permitted.
