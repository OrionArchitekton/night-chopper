#!/usr/bin/env python3
"""Build 6 isolated creative audio reimagining studies (CC0-1.0 first-party) for Night Chopper.

Synthesized deterministically with numpy + sox (-D, zero random dither) + ffmpeg (libopus 48 kHz)
inside docs/audio-audit-20261125/prototypes/ without touching canonical game assets.
"""

from __future__ import annotations

import hashlib
import json
import math
import re
import subprocess
import tempfile
import wave
from pathlib import Path

import numpy as np

SAMPLE_RATE = 48000
MAX_PEAK_DBFS = -1.0

REPO_ROOT = Path(__file__).resolve().parents[3]
OUT_DIR = REPO_ROOT / "docs" / "audio-audit-20261125" / "prototypes"
MANIFEST_PATH = OUT_DIR / "manifest.json"


def _band_noise(n: int, rng: np.random.Generator, low_hz: float, high_hz: float, roll: float = 2.0) -> np.ndarray:
    freqs = np.fft.rfftfreq(n, d=1.0 / SAMPLE_RATE)
    phases = rng.uniform(0.0, 2.0 * math.pi, size=len(freqs))
    mag = np.ones_like(freqs)
    safe_f = np.maximum(freqs, 1.0)
    if low_hz > 0:
        mag *= (safe_f / low_hz) ** roll / (1.0 + (safe_f / low_hz) ** roll)
    if high_hz > 0:
        mag *= 1.0 / (1.0 + (safe_f / high_hz) ** roll)
    mag[0] = 0.0
    sig = np.fft.irfft(mag * np.exp(1j * phases), n=n)
    return sig / (np.max(np.abs(sig)) or 1.0)


def _fade(sig: np.ndarray, in_ms: float = 12.0, out_ms: float = 40.0) -> np.ndarray:
    out = sig.copy()
    n_in = min(len(out) // 3, int(SAMPLE_RATE * in_ms * 0.001))
    n_out = min(len(out) // 3, int(SAMPLE_RATE * out_ms * 0.001))
    if n_in > 0:
        env = np.sin(np.linspace(0.0, math.pi * 0.5, n_in)) ** 2
        out[:n_in] *= env[:, None] if out.ndim == 2 else env
    if n_out > 0:
        env = np.cos(np.linspace(0.0, math.pi * 0.5, n_out)) ** 2
        out[-n_out:] *= env[:, None] if out.ndim == 2 else env
    return out


def _study_01_nc07_heli_layered_state() -> tuple[np.ndarray, str]:
    """8.0s NC-07 Helicopter: Turbine spool -> Hover -> Cyclic BVI bank slap -> Ground-effect cushion."""
    dur = 8.0
    n = int(SAMPLE_RATE * dur)
    t = np.arange(n) / SAMPLE_RATE
    rng = np.random.default_rng(2001)

    # RPM ramp 0..1.5s spool up, steady hover 1.5..3.5s, cyclic bank/descent 3.5..6.0s, ground-effect cushion 6.0..8.0s
    rpm = np.where(t < 1.5, 0.35 + 0.65 * (1.0 - np.exp(-t * 2.4)), 1.0)
    bank = np.exp(-((t - 4.7) / 0.95) ** 2)
    ground = 1.0 / (1.0 + np.exp(-(t - 6.0) * 5.0))

    blade_hz = 16.5 * rpm + 1.8 * bank
    phase = np.cumsum(blade_hz) / SAMPLE_RATE
    frac = phase % 1.0

    # Organic aerodynamic blade pulse + soft sub fundamental + harmonic overtones for small speakers
    pulse = np.exp(-((frac - 0.14) / 0.11) ** 2) + 0.45 * bank * np.exp(-((frac - 0.31) / 0.08) ** 2)
    sub = 0.55 * np.sin(2.0 * math.pi * (phase * 2.0)) + 0.35 * np.sin(2.0 * math.pi * (phase * 3.0) + 0.3)
    warm_body = 0.28 * np.sin(2.0 * math.pi * (phase * 5.0)) + 0.16 * np.sin(2.0 * math.pi * (phase * 7.0))

    # Separate aerodynamic rotor wash + sharper BVI crackle during bank + tail-rotor 115 Hz hum
    wash_l = _band_noise(n, rng, 110.0, 1400.0, roll=2.2)
    wash_r = _band_noise(n, rng, 115.0, 1450.0, roll=2.2)
    bvi_l = _band_noise(n, rng, 420.0, 2600.0, roll=2.2)
    bvi_r = _band_noise(n, rng, 440.0, 2650.0, roll=2.2)

    n1_freq = 420.0 + 380.0 * rpm + 95.0 * bank
    n1_phase = 2.0 * math.pi * np.cumsum(n1_freq) / SAMPLE_RATE
    turbine = 0.10 * np.sin(n1_phase) + 0.05 * np.sin(2.0 * n1_phase + 0.5)
    tail = 0.12 * np.sin(2.0 * math.pi * np.cumsum(112.0 * rpm + 28.0 * bank) / SAMPLE_RATE)

    ge_boost = 1.0 + 0.32 * ground
    l = (sub * 0.44 + warm_body * 0.25) * (0.45 + 0.55 * pulse) * ge_boost
    r = (sub * 0.44 + warm_body * 0.25) * (0.45 + 0.55 * pulse) * ge_boost
    l += wash_l * (0.28 + 0.28 * pulse) * ge_boost + bvi_l * (0.38 * bank * pulse**1.6) + turbine + tail * 0.85
    r += wash_r * (0.28 + 0.28 * pulse) * ge_boost + bvi_r * (0.38 * bank * pulse**1.6) + turbine * 0.9 + tail * 1.05
    return _fade(np.stack([l, r], axis=1), 15.0, 120.0), "NC-07 helicopter startup spool, hover, cyclic BVI slap, and ground-effect cushion"


def _study_02_sf12_skyhook_prop_flyby() -> tuple[np.ndarray, str]:
    """7.0s SF-12 Airplane: twin-turboprop governor purr -> high-speed bank -> Skyhook snatch."""
    dur = 7.0
    n = int(SAMPLE_RATE * dur)
    t = np.arange(n) / SAMPLE_RATE
    rng = np.random.default_rng(2002)

    throttle = 0.72 + 0.28 * np.sin(2.0 * math.pi * (t / 7.0)) ** 2
    bank = np.exp(-((t - 3.0) / 0.8) ** 2)
    f_prop = 68.0 + 36.0 * throttle
    p_prop = 2.0 * math.pi * np.cumsum(f_prop) / SAMPLE_RATE

    # Twin-prop subtle phase beating (68 Hz vs 68.7 Hz) - zero helicopter turbine whine
    prop_l = 0.42 * np.sin(p_prop) + 0.28 * np.sin(2.0 * p_prop + 0.3) + 0.18 * np.sin(3.0 * p_prop) + 0.10 * np.sin(4.0 * p_prop)
    prop_r = 0.42 * np.sin(p_prop * 1.012) + 0.28 * np.sin(2.0 * p_prop * 1.012 + 0.7) + 0.18 * np.sin(3.0 * p_prop * 1.012)
    air_l = _band_noise(n, rng, 280.0, 3200.0, roll=2.0) * (0.22 + 0.22 * throttle + 0.24 * bank)
    air_r = _band_noise(n, rng, 290.0, 3300.0, roll=2.0) * (0.22 + 0.22 * throttle + 0.24 * bank)

    # Skyhook cable catch at t=4.9s: taut steel cable whip + mechanical hook lock + warm triad D5-A5
    snatch_t = np.maximum(0.0, t - 4.9)
    snatch_m = (t >= 4.9).astype(np.float64)
    whip = snatch_m * _band_noise(n, rng, 1100.0, 4800.0, roll=2.0) * np.exp(-snatch_t * 18.0) * 0.65
    latch = snatch_m * (np.sin(2.0 * math.pi * 1680.0 * snatch_t) + 0.5 * np.sin(2.0 * math.pi * 2520.0 * snatch_t)) * np.exp(-snatch_t * 65.0) * 0.55

    l = np.tanh(prop_l * 1.1) * 0.48 + air_l + whip + latch * 0.9
    r = np.tanh(prop_r * 1.1) * 0.48 + air_r + np.roll(whip, 35) + latch * 1.05
    return _fade(np.stack([l, r], axis=1), 20.0, 120.0), "SF-12 twin-turboprop beat, banked airframe rush, and Skyhook snatch cue"


def _study_03_maritime_rain_soundscape() -> tuple[np.ndarray, str]:
    """8.0s Natural maritime storm bed: low ocean swell, velvet rain patter (no sine pings), distant fog bell, distant thunder."""
    dur = 8.0
    n = int(SAMPLE_RATE * dur)
    t = np.arange(n) / SAMPLE_RATE
    rng = np.random.default_rng(2003)

    swell = _band_noise(n, rng, 40.0, 260.0, roll=2.4) * (0.38 + 0.24 * np.sin(2.0 * math.pi * 0.18 * t))
    sheet_l = _band_noise(n, rng, 700.0, 6200.0, roll=1.8) * 0.26
    sheet_r = _band_noise(n, rng, 720.0, 6300.0, roll=1.8) * 0.26

    # Broadband impulse velvet droplets (short noise bursts, NOT pure tonal sine pings)
    drops_l = np.zeros(n, dtype=np.float64)
    drops_r = np.zeros(n, dtype=np.float64)
    raw_burst = _band_noise(n, rng, 1600.0, 7500.0, roll=2.0)
    for _ in range(900):
        pos = int(rng.integers(0, n - 180))
        d_len = int(rng.integers(35, 130))
        dt = np.arange(d_len) / SAMPLE_RATE
        env = np.exp(-dt * rng.uniform(120.0, 280.0)) * float(rng.uniform(0.12, 0.48))
        pan = float(rng.uniform(0.1, 0.9))
        seg = raw_burst[pos : pos + d_len] * env
        drops_l[pos : pos + d_len] += seg * math.cos(pan * math.pi * 0.5)
        drops_r[pos : pos + d_len] += seg * math.sin(pan * math.pi * 0.5)

    # Distant harbor buoy bell at t=1.6s and 5.4s (filtered, recessed in stereo space)
    bell = np.zeros(n, dtype=np.float64)
    for bt0 in (1.6, 5.4):
        bt = np.maximum(0.0, t - bt0)
        bm = (t >= bt0).astype(np.float64)
        bell += bm * (0.28 * np.sin(2.0 * math.pi * 622.25 * bt) * np.exp(-bt * 2.4) + 0.16 * np.sin(2.0 * math.pi * 1244.5 * bt) * np.exp(-bt * 4.5))

    # Rolling thunder swell at t=3.8s
    th_t = np.maximum(0.0, t - 3.6)
    th_m = (t >= 3.6).astype(np.float64)
    thunder_env = th_m * (1.0 - np.exp(-th_t * 6.0)) * np.exp(-th_t * 0.9)
    thunder = _band_noise(n, rng, 28.0, 240.0, roll=2.6) * thunder_env * 0.95

    l = swell + sheet_l + drops_l * 0.42 + bell * 0.35 + thunder
    r = swell * 0.92 + sheet_r + drops_r * 0.42 + bell * 0.18 + np.roll(thunder, 120)
    return _fade(np.stack([l, r], axis=1), 35.0, 150.0), "Organic velvet-noise rain, ocean swell, distant harbor buoy bell, and rolling thunder"


def _study_04_niko_vs_kyrie_combat_arsenal() -> tuple[np.ndarray, str]:
    """7.0s Combat comparison: Niko 20mm rotary burst (0-2s) -> Kyrie twin rail-pulse (2.4-4.2s) -> Rocket + Dry tight blast (4.8-7s)."""
    dur = 7.0
    n = int(SAMPLE_RATE * dur)
    t = np.arange(n) / SAMPLE_RATE
    rng = np.random.default_rng(2004)
    l = np.zeros(n, dtype=np.float64)
    r = np.zeros(n, dtype=np.float64)

    # Niko 20mm rotary cannon burst (punchy mechanical mid-low thump + brass clink)
    for k in range(8):
        t0 = 0.25 + k * 0.14
        dt = np.maximum(0.0, t - t0)
        m = ((t >= t0) & (t < t0 + 0.14)).astype(np.float64)
        f = 240.0 * np.exp(-dt * 45.0) + 78.0
        p = 2.0 * math.pi * np.cumsum(f) / SAMPLE_RATE
        shot = m * (np.tanh(np.sin(p) * 2.1) * np.exp(-dt * 30.0) * 0.55 + _band_noise(n, rng, 650.0, 4800.0) * np.exp(-dt * 38.0) * 0.45)
        l += shot
        r += shot

    # Kyrie twin rail-pulse (crisp high-tech plasma snap + harmonic shimmer)
    for k in range(6):
        t0 = 2.4 + k * 0.19
        dt = np.maximum(0.0, t - t0)
        m = ((t >= t0) & (t < t0 + 0.18)).astype(np.float64)
        f = 1480.0 * np.exp(-dt * 28.0) + 320.0
        p = 2.0 * math.pi * np.cumsum(f) / SAMPLE_RATE
        rail = m * (0.5 * np.sin(p) * np.exp(-dt * 22.0) + 0.26 * np.sin(2.5 * p) * np.exp(-dt * 32.0) + _band_noise(n, rng, 2200.0, 8200.0) * np.exp(-dt * 45.0) * 0.35)
        l += rail * 0.92
        r += rail * 1.05

    # Rocket ignition + tight dry-transient explosion (ready for runtime biome ConvolverNode)
    rt = np.maximum(0.0, t - 4.5)
    rm = (t >= 4.5).astype(np.float64)
    rock = rm * _band_noise(n, rng, 340.0, 4200.0) * (1.0 - np.exp(-rt * 60.0)) * np.exp(-rt * 5.2) * 0.65
    et = np.maximum(0.0, t - 5.25)
    em = (t >= 5.25).astype(np.float64)
    exp_sub = em * np.sin(2.0 * math.pi * np.cumsum(140.0 * np.exp(-et * 14.0) + 38.0) / SAMPLE_RATE) * np.exp(-et * 4.2) * 0.72
    exp_snap = em * _band_noise(n, rng, 400.0, 5600.0) * np.exp(-et * 28.0) * 0.62
    exp_body = em * _band_noise(n, rng, 95.0, 680.0) * np.exp(-et * 3.6) * 0.55
    l += rock + exp_sub + exp_snap + exp_body
    r += np.roll(rock, 50) + exp_sub + np.roll(exp_snap, 22) + np.roll(exp_body, 35)
    return _fade(np.stack([l, r], axis=1), 10.0, 80.0), "Niko 20mm rotary cannon vs Kyrie rail-pulse, rocket tear, and dry-transient explosion"


def _study_05_tactical_rwr_and_key_aware_sar() -> tuple[np.ndarray, str]:
    """7.0s Mono-safe military RWR radar search/lock/launch + key-aware E-minor SAR boarding & offload."""
    dur = 7.0
    n = int(SAMPLE_RATE * dur)
    t = np.arange(n) / SAMPLE_RATE
    rng = np.random.default_rng(2005)
    l = np.zeros(n, dtype=np.float64)
    r = np.zeros(n, dtype=np.float64)

    # RWR Search ping (0.2s) -> Lock rapid chirp (1.1..1.8s) -> Launch warble (2.2..3.0s) - clean mono-safe pan (no Haas comb!)
    for idx, t0 in enumerate((0.2, 1.0, 1.25, 1.48, 1.70)):
        dt = np.maximum(0.0, t - t0)
        m = ((t >= t0) & (t < t0 + 0.08)).astype(np.float64)
        freq = 1280.0 if idx == 0 else 1640.0 + idx * 90.0
        beep = m * (0.45 * np.sin(2.0 * math.pi * freq * dt) + 0.18 * np.sin(2.0 * math.pi * freq * 1.5 * dt)) * np.exp(-dt * 25.0)
        l += beep * 0.85
        r += beep * 0.55  # gentle level pan only, zero phase delay

    lt = np.maximum(0.0, t - 2.2)
    lm = ((t >= 2.2) & (t < 3.0)).astype(np.float64)
    warble = 1450.0 + 420.0 * np.sin(2.0 * math.pi * 14.0 * lt)
    rwr_launch = lm * 0.45 * np.sin(2.0 * math.pi * np.cumsum(warble) / SAMPLE_RATE) * np.exp(-np.maximum(0.0, lt - 0.6) * 12.0)
    l += rwr_launch * 0.9
    r += rwr_launch * 0.9

    # Key-locked E-minor SAR boarding steps (E5 -> G5 -> B5) & resolved offload E5-B5-E6 (no clash with Frostline E minor!)
    for idx, (t0, f_hz) in enumerate([(3.6, 659.25), (4.05, 783.99), (4.50, 987.77)]):
        dt = np.maximum(0.0, t - t0)
        m = (t >= t0).astype(np.float64)
        click = m * _band_noise(n, rng, 1800.0, 4800.0) * np.exp(-dt * 110.0) * 0.3
        tone = m * (0.42 * np.sin(2.0 * math.pi * f_hz * dt) + 0.14 * np.sin(2.0 * math.pi * f_hz * 2.0 * dt)) * np.exp(-dt * 7.5)
        l += click + tone * 0.9
        r += click + tone * 1.05

    for idx, (t0, f_hz, pan) in enumerate([(5.3, 659.25, -0.25), (5.45, 987.77, 0.0), (5.60, 1318.51, 0.25)]):
        dt = np.maximum(0.0, t - t0)
        m = (t >= t0).astype(np.float64)
        bell = m * (0.45 * np.sin(2.0 * math.pi * f_hz * dt) + 0.16 * np.sin(2.0 * math.pi * f_hz * 2.0 * dt)) * (1.0 - np.exp(-dt * 90.0)) * np.exp(-dt * 3.8)
        l += bell * math.cos((pan + 1.0) * math.pi * 0.25)
        r += bell * math.sin((pan + 1.0) * math.pi * 0.25)

    return _fade(np.stack([l, r], axis=1), 10.0, 120.0), "Mono-safe RWR radar search/lock/launch + E-minor key-aware SAR boarding and offload triad"


def _study_06_afterlight_adaptive_score_vertical() -> tuple[np.ndarray, str]:
    """12.0s Adaptive score study (C minor, 106 BPM): Patrol Nocturne (0-4s) -> Blackout Sub-Pulse (4-8s) -> Boss Assault & Resolved Stinger (8-12s)."""
    dur = 12.0
    n = int(SAMPLE_RATE * dur)
    t = np.arange(n) / SAMPLE_RATE
    rng = np.random.default_rng(2006)
    l = np.zeros(n, dtype=np.float64)
    r = np.zeros(n, dtype=np.float64)

    # C minor dark synthwave-orchestral progression: Cm9 -> Abmaj7 -> Fm9 -> G7sus4
    chords = [
        [48, 55, 60, 62, 63, 67],
        [44, 51, 56, 60, 63, 67],
        [41, 48, 53, 55, 56, 60],
        [43, 50, 55, 60, 62, 67],
    ]
    midi = lambda m: 440.0 * 2.0 ** ((m - 69) / 12.0)
    beat_sec = 60.0 / 106.0
    step_sec = beat_sec / 2.0  # 8th notes (~0.283s)
    total_steps = int(dur / step_sec)

    for s in range(total_steps):
        t0 = s * step_sec
        chord = chords[(s // 8) % len(chords)]
        section = 0 if t0 < 4.0 else (1 if t0 < 8.0 else 2)

        # Stem 1: Warm stereo analog pad every bar
        if s % 8 == 0:
            dt = np.maximum(0.0, t - t0)
            m = ((t >= t0) & (t < t0 + step_sec * 8.2)).astype(np.float64)
            env = m * (1.0 - np.exp(-dt * 3.2)) * np.exp(-np.maximum(0.0, dt - step_sec * 7.0) * 2.5)
            pad_cutoff = 1.0 if section != 1 else 0.45  # Blackout dims pad gently
            for idx, note in enumerate(chord[2:]):
                f = midi(note)
                pan = (idx - 1.5) * 0.25
                sig = (0.14 * np.sin(2.0 * math.pi * f * dt) + 0.07 * np.sin(2.0 * math.pi * f * 1.003 * dt)) * env * pad_cutoff
                l += sig * (0.75 - 0.25 * pan)
                r += sig * (0.75 + 0.25 * pan)

        # Stem 2: Driving 8th-note sub-bass pulse in sections 1 & 2 (quarter-note pulse in section 0)
        if section >= 1 or s % 2 == 0:
            dt = np.maximum(0.0, t - t0)
            m = ((t >= t0) & (t < t0 + 0.26)).astype(np.float64)
            f_bass = midi(chord[0] - 12)
            harm = 0.35 if section == 2 else (0.18 if section == 1 else 0.10)
            bass = m * (0.36 * np.sin(2.0 * math.pi * f_bass * dt) + harm * np.sin(2.0 * math.pi * f_bass * 2.0 * dt)) * np.exp(-dt * 7.5)
            l += bass
            r += bass

        # Stem 3: Sparse nocturnal motif (0-4s), suspended sonar shimmer in Blackout (4-8s), urgent octave lead (8-11.2s)
        if t0 < 11.1:
            if (section == 0 and s % 2 == 0) or (section == 1 and s % 4 == 2) or (section == 2):
                dt = np.maximum(0.0, t - t0)
                m = ((t >= t0) & (t < t0 + 0.35)).astype(np.float64)
                pat = [2, 4, 5, 3, 4, 5, 2, 4]
                note = chord[pat[s % len(pat)]] + (12 if section == 2 else 0)
                f = midi(note)
                arp = m * (0.18 * np.sin(2.0 * math.pi * f * dt) + 0.06 * np.sin(2.0 * math.pi * f * 2.0 * dt)) * np.exp(-dt * 8.5)
                pan = -0.32 if s % 2 == 0 else 0.32
                l += arp * (0.8 - 0.35 * pan)
                r += arp * (0.8 + 0.35 * pan)

        # Stem 4: Hybrid punch percussion in Boss Assault (8-11s)
        if section == 2 and t0 < 11.1:
            if s % 2 == 0:
                dt = np.maximum(0.0, t - t0)
                m = ((t >= t0) & (t < t0 + 0.16)).astype(np.float64)
                kf = 115.0 * np.exp(-dt * 24.0) + 42.0
                kick = m * 0.55 * np.sin(2.0 * math.pi * np.cumsum(kf) / SAMPLE_RATE) * np.exp(-dt * 12.0)
                l += kick
                r += kick
            if s % 4 == 2:
                dt = np.maximum(0.0, t - t0)
                m = ((t >= t0) & (t < t0 + 0.14)).astype(np.float64)
                snare = m * _band_noise(n, rng, 950.0, 5800.0) * np.exp(-dt * 24.0) * 0.34
                l += snare
                r += snare

    # Resolved heroic C-minor-add9 stinger at t=11.15s
    st_t = np.maximum(0.0, t - 11.15)
    st_m = (t >= 11.15).astype(np.float64)
    for note, amp in [(48, 0.35), (60, 0.22), (67, 0.20), (74, 0.16)]:
        st = st_m * np.sin(2.0 * math.pi * midi(note) * st_t) * (1.0 - np.exp(-st_t * 45.0)) * np.exp(-st_t * 2.8) * amp
        l += st
        r += st

    return _fade(np.stack([l, r], axis=1), 15.0, 120.0), "Afterlight C-minor 106 BPM adaptive vertical score: Patrol -> Blackout -> Boss Assault -> Resolved Coda"


STUDIES = [
    ("study_01_nc07_heli_layered_state", _study_01_nc07_heli_layered_state),
    ("study_02_sf12_skyhook_prop_flyby", _study_02_sf12_skyhook_prop_flyby),
    ("study_03_maritime_rain_soundscape", _study_03_maritime_rain_soundscape),
    ("study_04_niko_vs_kyrie_combat_arsenal", _study_04_niko_vs_kyrie_combat_arsenal),
    ("study_05_tactical_rwr_and_key_aware_sar", _study_05_tactical_rwr_and_key_aware_sar),
    ("study_06_afterlight_adaptive_score_vertical", _study_06_afterlight_adaptive_score_vertical),
]


def _write_wav(path: Path, samples: np.ndarray) -> None:
    arr = np.asarray(samples, dtype=np.float64)
    peak = float(np.max(np.abs(arr))) or 1.0
    arr = arr * (0.48 / peak)
    pcm = np.round(arr * 32767.0).astype("<i2")
    with wave.open(str(path), "wb") as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SAMPLE_RATE)
        w.writeframes(pcm.tobytes())


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    meta = []
    with tempfile.TemporaryDirectory() as tmp:
        tmp_dir = Path(tmp)
        for sid, fn in STUDIES:
            samples, desc = fn()
            raw_wav = tmp_dir / f"{sid}_raw.wav"
            shaped_wav = tmp_dir / f"{sid}_shaped.wav"
            ogg_path = OUT_DIR / f"{sid}.ogg"
            _write_wav(raw_wav, samples)
            subprocess.run(
                ["sox", "-D", str(raw_wav), str(shaped_wav), "highpass", "24", "gain", "-n", "-2.2"],
                check=True,
            )
            subprocess.run(
                ["ffmpeg", "-y", "-v", "error", "-i", str(shaped_wav), "-map_metadata", "-1", "-fflags", "+bitexact", "-c:a", "libopus", "-b:a", "128k", str(ogg_path)],
                check=True,
            )
            ebur = subprocess.run(["ffmpeg", "-i", str(ogg_path), "-af", "ebur128=peak=true", "-f", "null", "-"], capture_output=True, text=True, check=True).stderr
            lufs = float(re.findall(r"I:\s*(-?[0-9.]+)\s+LUFS", ebur)[-1])
            tp = float(re.findall(r"Peak:\s*(-?[0-9.]+)\s+dBFS", ebur)[-1])
            if tp >= MAX_PEAK_DBFS:
                raise AssertionError(f"{sid} true peak {tp} exceeds {MAX_PEAK_DBFS}")
            raw_bytes = ogg_path.read_bytes()
            meta.append(
                {
                    "id": sid,
                    "file": ogg_path.name,
                    "description": desc,
                    "license": "CC0-1.0",
                    "bytes": len(raw_bytes),
                    "sha256": hashlib.sha256(raw_bytes).hexdigest(),
                    "integratedLufs": lufs,
                    "truePeakDbtp": tp,
                }
            )
    manifest = {
        "schemaVersion": 1,
        "license": "CC0-1.0",
        "generator": "docs/audio-audit-20261125/tools/build_audio_studies.py",
        "totalStudies": len(meta),
        "totalBytes": sum(m["bytes"] for m in meta),
        "studies": meta,
    }
    MANIFEST_PATH.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    print(f"Built {len(meta)} prototype audio studies ({manifest['totalBytes']} bytes total)")


if __name__ == "__main__":
    main()
