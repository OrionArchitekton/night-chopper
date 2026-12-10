#!/usr/bin/env python3
"""Deterministic first-party CC0 Acoustic Sample Bank v2 generator for Night Chopper.

Upgrades v1 bank to eliminate every audited signal defect (SND-005, SND-006, SND-007,
SND-008, SND-011, SND-012, SND-015):
  - Zero-phase FFT filtering BEFORE circular loop seam alignment (decoded wrapStepDelta <= 0.015)
  - Zero baked sox reverb and zero double 520 Hz notches (clean dry transients for runtime ConvolverNode)
  - Mono-safe RWR sam_lock_alert & boss_horn (zero Haas np.roll phase cancellation; Side/Mid <= -6 dB)
  - Upper-bass & midrange harmonic translation (Spk180 >= -3.5 dB; boss_horn mid >= 15%)
  - Organic velvet-noise rain_ambience_loop (replaces 560 synthetic tonal sine chirps)
  - Unpitched mechanical cabin_board & offload_chime foley (enabling 100% key-locked runtime chimes)

Emits public/audio/*.ogg, public/audio/manifest.json (zero "key" fields), and updates
public/licenses/AUDIO-PROVENANCE.md with verified SHA-256 checksums.
"""

from __future__ import annotations

import contextlib
import fcntl
import hashlib
import json
import math
import os
import re
import shutil
import signal
import subprocess
import sys
import tempfile
import wave
from pathlib import Path
from typing import Callable

import numpy as np

SAMPLE_RATE = 48000
MAX_TOTAL_BYTES = int(1.6 * 1024 * 1024)
MAX_PEAK_DBFS = -1.0
MAX_TRUE_PEAK_DBTP = -1.0
MAX_LOOP_WRAP_DELTA = 0.015

ROOT_DIR = Path(__file__).resolve().parents[2]
OUT_DIR = ROOT_DIR / "public" / "audio"
MANIFEST_PATH = OUT_DIR / "manifest.json"
PROVENANCE_PATH = ROOT_DIR / "public" / "licenses" / "AUDIO-PROVENANCE.md"


def _band_noise_fft(
    length: int, rng: np.random.Generator, low_hz: float, high_hz: float, roll: float = 2.0
) -> np.ndarray:
    """Deterministic frequency-shaped noise with exact circular periodicity."""
    freqs = np.fft.rfftfreq(length, d=1.0 / SAMPLE_RATE)
    phases = rng.uniform(0.0, 2.0 * math.pi, size=len(freqs))
    mag = np.ones_like(freqs)
    safe_f = np.maximum(freqs, 1.0)
    if low_hz > 0:
        mag *= (safe_f / low_hz) ** roll / (1.0 + (safe_f / low_hz) ** roll)
    if high_hz > 0:
        mag *= 1.0 / (1.0 + (safe_f / high_hz) ** roll)
    mag[0] = 0.0
    sig = np.fft.irfft(mag * np.exp(1j * phases), n=length)
    peak = float(np.max(np.abs(sig))) or 1.0
    return sig / peak


def _zero_phase_filter(
    stereo: np.ndarray, highpass_hz: float = 28.0, lowpass_hz: float | None = None
) -> np.ndarray:
    """Apply zero-phase circular FFT highpass/lowpass filtering without phase-shift wrap clicks."""
    n = len(stereo)
    freqs = np.fft.rfftfreq(n, d=1.0 / SAMPLE_RATE)
    safe_f = np.maximum(freqs, 1e-6)
    mag = np.ones_like(freqs)
    if highpass_hz > 0:
        r_hp = safe_f / highpass_hz
        mag *= (r_hp**2) / np.sqrt(1.0 + r_hp**4)
    if lowpass_hz is not None and lowpass_hz > 0:
        r_lp = safe_f / lowpass_hz
        mag *= 1.0 / np.sqrt(1.0 + r_lp**4)
    mag[0] = 0.0
    out = np.empty_like(stereo, dtype=np.float64)
    for ch in range(stereo.shape[1]):
        spec = np.fft.rfft(stereo[:, ch])
        out[:, ch] = np.fft.irfft(spec * mag, n=n)
    return out


def _smooth_fade(sig: np.ndarray, fade_in_ms: float, fade_out_ms: float) -> np.ndarray:
    out = sig.copy()
    n_in = min(len(out) // 3, int(SAMPLE_RATE * fade_in_ms * 0.001))
    n_out = min(len(out) // 3, int(SAMPLE_RATE * fade_out_ms * 0.001))
    if n_in > 0:
        env_in = np.sin(np.linspace(0.0, math.pi * 0.5, n_in)) ** 2
        out[:n_in] *= env_in[:, None]
    if n_out > 0:
        env_out = np.cos(np.linspace(0.0, math.pi * 0.5, n_out)) ** 2
        out[-n_out:] *= env_out[:, None]
    return out


def _prepare_opus_seamless_loop(
    stereo: np.ndarray, highpass_hz: float = 28.0, fade_samples: int = 2400
) -> np.ndarray:
    """Zero-phase filter, equal-power crossfade, rotate to minimum-energy crossing, and micro-pin seam."""
    filtered = _zero_phase_filter(stereo, highpass_hz=highpass_hz)
    n = len(filtered)
    m = min(fade_samples, n // 6)
    if m >= 32:
        t = np.linspace(0.0, 1.0, m)
        w_tail = np.cos(t * math.pi * 0.5)[:, None]
        w_head = np.sin(t * math.pi * 0.5)[:, None]
        blended = filtered[:m] * w_head + filtered[-m:] * w_tail
        filtered[:m] = blended
        filtered[-m:] = blended

    # Rotate circularly so sample 0 lands on the lowest simultaneous stereo amplitude + slope point.
    next_s = np.roll(filtered, -1, axis=0)
    energy = np.sum(filtered**2, axis=1) + 4.0 * np.sum((next_s - filtered) ** 2, axis=1)
    best_idx = int(np.argmin(energy))
    rotated = np.roll(filtered, -best_idx, axis=0)

    # 32-sample (0.67 ms) raised-cosine micro-taper pins endpoints to 0.0 so Opus 312-sample
    # zero pre-skip produces zero MDCT step discontinuity on decode.
    pin = 32
    ramp = (np.sin(np.linspace(0.0, math.pi * 0.5, pin)) ** 2)[:, None]
    rotated[:pin] *= ramp
    rotated[-pin:] *= ramp[::-1]
    rotated[0] = 0.0
    rotated[-1] = 0.0
    return rotated


def _synth_rotor_main_loop() -> tuple[np.ndarray, bool, int, float]:
    dur = 4.0
    n = int(SAMPLE_RATE * dur)
    t = np.arange(n) / SAMPLE_RATE
    rng = np.random.default_rng(1001)

    # 16.25 Hz blade-passage rate -> 65 exact cycles in 4.0s
    blade_hz = 16.25
    phase = (t * blade_hz) % 1.0
    blade_pulse = np.exp(-((phase - 0.15) / 0.11) ** 2) + 0.42 * np.exp(-((phase - 0.40) / 0.15) ** 2)
    blade_mod = 0.72 + 0.28 * np.sin(2.0 * math.pi * (2.0 / dur) * t)

    # Balanced sub fundamental + strong 162-390 Hz upper-bass harmonics for laptop/phone speakers
    sub_thump = 0.34 * np.sin(2.0 * math.pi * (blade_hz * 2.0) * t) + 0.30 * np.sin(
        2.0 * math.pi * (blade_hz * 4.0) * t + 0.3
    )
    upper_harm = (
        0.44 * np.sin(2.0 * math.pi * (blade_hz * 12.0) * t + 0.2)
        + 0.36 * np.sin(2.0 * math.pi * (blade_hz * 16.0) * t + 0.7)
        + 0.26 * np.sin(2.0 * math.pi * (blade_hz * 22.0) * t + 1.1)
    )
    core = np.tanh((sub_thump * 0.72 + upper_harm * 0.95) * (0.45 + 0.75 * blade_pulse) * 1.35)

    air_mid_l = _band_noise_fft(n, rng, 210.0, 2100.0, roll=2.2)
    air_mid_r = _band_noise_fft(n, rng, 215.0, 2150.0, roll=2.2)
    whip_mid = _band_noise_fft(n, rng, 520.0, 2800.0, roll=2.4)

    l = core * 0.56 + (air_mid_l * 0.78 + whip_mid * 0.48) * (0.28 + 0.46 * blade_pulse * blade_mod)
    r = core * 0.56 + (air_mid_r * 0.78 + whip_mid * 0.48) * (0.28 + 0.46 * blade_pulse * (1.2 - 0.28 * blade_mod))
    stereo = _prepare_opus_seamless_loop(np.stack([l, r], axis=1), highpass_hz=28.0, fade_samples=2400)
    return stereo, True, 144, -2.6


def _synth_rotor_turbine_loop() -> tuple[np.ndarray, bool, int, float]:
    dur = 3.5
    n = int(SAMPLE_RATE * dur)
    t = np.arange(n) / SAMPLE_RATE
    rng = np.random.default_rng(1002)

    f0, f1, f2 = 204.0, 408.0, 816.0
    flutter = 1.0 + 0.005 * np.sin(2.0 * math.pi * (4.0 / dur) * t)
    core = (
        0.30 * np.sin(2.0 * math.pi * f0 * t * flutter)
        + 0.22 * np.sin(2.0 * math.pi * f1 * t + 0.3)
        + 0.12 * np.sin(2.0 * math.pi * f2 * t + 0.8)
    )
    wash_mid = _band_noise_fft(n, rng, 180.0, 2400.0, roll=2.1)
    wash_side = _band_noise_fft(n, rng, 260.0, 2800.0, roll=2.2) * 0.28
    breathe = 0.92 + 0.08 * np.sin(2.0 * math.pi * (2.0 / dur) * t)

    l = core * 0.44 + (wash_mid + wash_side) * 0.48 * breathe
    r = core * 0.44 + (wash_mid - wash_side) * 0.48 * breathe
    stereo = _prepare_opus_seamless_loop(np.stack([l, r], axis=1), highpass_hz=65.0, fade_samples=2200)
    return stereo, True, 128, -3.2


def _synth_prop_engine_loop() -> tuple[np.ndarray, bool, int, float]:
    dur = 3.2
    n = int(SAMPLE_RATE * dur)
    t = np.arange(n) / SAMPLE_RATE
    rng = np.random.default_rng(1003)

    # Twin-turboprop 65 Hz fundamental (208 exact cycles) + strong 195-520 Hz harmonics
    f_prop = 65.0
    beat = 0.5 + 0.5 * np.sin(2.0 * math.pi * (2.0 / dur) * t)
    growl = (
        0.28 * np.sin(2.0 * math.pi * f_prop * t)
        + 0.26 * np.sin(2.0 * math.pi * (f_prop * 2.0) * t + 0.3 * beat)
        + 0.38 * np.sin(2.0 * math.pi * (f_prop * 3.0) * t + 0.6)
        + 0.34 * np.sin(2.0 * math.pi * (f_prop * 4.0) * t + 1.1)
        + 0.24 * np.sin(2.0 * math.pi * (f_prop * 6.0) * t + 0.4)
        + 0.16 * np.sin(2.0 * math.pi * (f_prop * 8.0) * t + 0.9)
    )
    growl = np.tanh(growl * 1.45)
    slip_mid = _band_noise_fft(n, rng, 240.0, 2900.0, roll=2.0)
    slip_side = _band_noise_fft(n, rng, 320.0, 3100.0, roll=2.1) * 0.22

    l = growl * 0.60 + (slip_mid + slip_side) * 0.42
    r = growl * 0.60 + (slip_mid - slip_side) * 0.42
    stereo = _prepare_opus_seamless_loop(np.stack([l, r], axis=1), highpass_hz=42.0, fade_samples=2200)
    return stereo, True, 128, -2.8


def _synth_rain_ambience_loop() -> tuple[np.ndarray, bool, int, float]:
    """Organic velvet-noise storm downpour & canopy patter (zero synthetic tonal sine pings, SND-012)."""
    dur = 6.0
    n = int(SAMPLE_RATE * dur)
    t = np.arange(n) / SAMPLE_RATE
    rng = np.random.default_rng(1004)

    swell = _band_noise_fft(n, rng, 55.0, 340.0, roll=2.4) * (
        0.84 + 0.16 * np.sin(2.0 * math.pi * (1.0 / dur) * t)
    )
    sheet_mid = _band_noise_fft(n, rng, 680.0, 5800.0, roll=1.9)
    sheet_side = _band_noise_fft(n, rng, 900.0, 6200.0, roll=2.0) * 0.38

    # Stochastic broadband velvet-noise droplets (short noise bursts, never pure sine chirps)
    raw_velvet = _band_noise_fft(n, rng, 1500.0, 7200.0, roll=2.0)
    drops_l = np.zeros(n, dtype=np.float64)
    drops_r = np.zeros(n, dtype=np.float64)
    for _ in range(720):
        pos = int(rng.integers(0, n))
        d_len = int(rng.integers(40, 135))
        dt = np.arange(d_len) / SAMPLE_RATE
        env = np.exp(-dt * float(rng.uniform(130.0, 280.0))) * float(rng.uniform(0.14, 0.46))
        pan = float(rng.uniform(0.28, 0.72))
        idxs = (pos + np.arange(d_len)) % n
        seg = raw_velvet[idxs] * env
        drops_l[idxs] += seg * math.cos(pan * math.pi * 0.5)
        drops_r[idxs] += seg * math.sin(pan * math.pi * 0.5)

    l = swell * 0.38 + (sheet_mid + sheet_side) * 0.42 + drops_l * 0.34
    r = swell * 0.36 + (sheet_mid - sheet_side) * 0.42 + drops_r * 0.34
    stereo = _prepare_opus_seamless_loop(np.stack([l, r], axis=1), highpass_hz=48.0, fade_samples=2800)
    return stereo, True, 128, -3.4


def _synth_cannon_shot() -> tuple[np.ndarray, bool, int, float]:
    dur = 0.24
    n = int(SAMPLE_RATE * dur)
    t = np.arange(n) / SAMPLE_RATE
    rng = np.random.default_rng(1005)

    freq_sweep = 380.0 * np.exp(-t * 46.0) + 76.0
    phase = 2.0 * math.pi * np.cumsum(freq_sweep) / SAMPLE_RATE
    punch = (np.sin(phase) + 0.45 * np.sin(2.0 * phase)) * np.exp(-t * 28.0)
    bolt = (
        0.52 * np.sin(2.0 * math.pi * 1680.0 * t) + 0.34 * np.sin(2.0 * math.pi * 3120.0 * t)
    ) * np.exp(-t * 95.0)
    blast_mid = _band_noise_fft(n, rng, 320.0, 5400.0, roll=2.0) * np.exp(-t * 26.0)
    blast_side = _band_noise_fft(n, rng, 600.0, 5200.0, roll=2.0) * np.exp(-t * 30.0) * 0.16

    body = np.tanh((punch * 1.35 + blast_mid * 0.85) * 1.55)
    l = body * 0.68 + bolt * 0.30 + (blast_mid + blast_side) * 0.26
    r = body * 0.68 + bolt * 0.30 + (blast_mid - blast_side) * 0.26
    stereo = _zero_phase_filter(np.stack([l, r], axis=1), highpass_hz=45.0)
    return _smooth_fade(stereo, 0.5, 20.0), False, 112, -2.4


def _synth_missile_launch() -> tuple[np.ndarray, bool, int, float]:
    dur = 0.70
    n = int(SAMPLE_RATE * dur)
    t = np.arange(n) / SAMPLE_RATE
    rng = np.random.default_rng(1006)

    ign_freq = 195.0 * np.exp(-t * 16.0) + 58.0
    ign_phase = 2.0 * math.pi * np.cumsum(ign_freq) / SAMPLE_RATE
    ign = (np.sin(ign_phase) + 0.4 * np.sin(2.0 * ign_phase)) * np.exp(-t * 15.0)

    low_roar = _band_noise_fft(n, rng, 150.0, 950.0, roll=2.0)
    mid_whoosh = _band_noise_fft(n, rng, 680.0, 3600.0, roll=2.2)
    side_air = _band_noise_fft(n, rng, 1800.0, 6000.0, roll=2.0) * 0.24

    whoosh_env = (1.0 - np.exp(-t * 45.0)) * np.exp(-np.maximum(0.0, t - 0.08) * 4.0)
    flutter = 0.86 + 0.14 * np.sin(2.0 * math.pi * 38.0 * t)

    core = ign * 0.48 + (low_roar * 0.44 + mid_whoosh * 0.64) * whoosh_env * flutter
    l = core + side_air * whoosh_env
    r = core - side_air * whoosh_env
    stereo = _zero_phase_filter(np.stack([l, r], axis=1), highpass_hz=40.0)
    return _smooth_fade(stereo, 1.5, 45.0), False, 112, -2.5


def _synth_explosion_sub() -> tuple[np.ndarray, bool, int, float]:
    """Dual-band dry blast: controlled sub punch + crisp 200-3800 Hz shockwave crack & debris (SND-011, SND-016)."""
    dur = 1.05
    n = int(SAMPLE_RATE * dur)
    t = np.arange(n) / SAMPLE_RATE
    rng = np.random.default_rng(1007)

    sub_freq = 135.0 * np.exp(-t * 12.0) + 36.0
    sub_phase = 2.0 * math.pi * np.cumsum(sub_freq) / SAMPLE_RATE
    sub = (
        0.52 * np.sin(sub_phase) * np.exp(-t * 3.8)
        + 0.48 * np.sin(sub_phase * 2.5) * np.exp(-t * 5.0)
        + 0.34 * np.sin(sub_phase * 4.0) * np.exp(-t * 6.5)
    )

    crack = _band_noise_fft(n, rng, 480.0, 5400.0, roll=1.8) * np.exp(-t * 22.0)
    body_mid = _band_noise_fft(n, rng, 190.0, 1650.0, roll=2.1) * np.exp(-t * 4.4)
    debris_side = _band_noise_fft(n, rng, 420.0, 2800.0, roll=2.2) * np.exp(-t * 5.6) * 0.22

    mono_core = np.tanh((sub * 0.56 + crack * 0.92 + body_mid * 0.88) * 1.35)
    l = mono_core + debris_side
    r = mono_core - debris_side
    stereo = _zero_phase_filter(np.stack([l, r], axis=1), highpass_hz=28.0)
    return _smooth_fade(stereo, 1.0, 80.0), False, 128, -2.4


def _synth_water_splash() -> tuple[np.ndarray, bool, int, float]:
    dur = 0.80
    n = int(SAMPLE_RATE * dur)
    t = np.arange(n) / SAMPLE_RATE
    rng = np.random.default_rng(1008)

    cavity = (
        np.sin(2.0 * math.pi * np.cumsum(165.0 * np.exp(-t * 15.0) + 52.0) / SAMPLE_RATE)
        * np.exp(-t * 14.0)
    )
    spray_mid = _band_noise_fft(n, rng, 380.0, 4600.0, roll=2.0) * (1.0 - np.exp(-t * 55.0)) * np.exp(-t * 4.6)
    spray_side = _band_noise_fft(n, rng, 650.0, 5000.0, roll=2.0) * (1.0 - np.exp(-t * 45.0)) * np.exp(-t * 5.0) * 0.28
    foam = _band_noise_fft(n, rng, 950.0, 3400.0, roll=2.2) * np.exp(-np.maximum(0.0, t - 0.06) * 6.2) * 0.36

    l = cavity * 0.44 + spray_mid * 0.68 + foam + spray_side
    r = cavity * 0.44 + spray_mid * 0.68 + foam - spray_side
    stereo = _zero_phase_filter(np.stack([l, r], axis=1), highpass_hz=42.0)
    return _smooth_fade(stereo, 1.0, 60.0), False, 112, -2.5


def _synth_winch_hoist() -> tuple[np.ndarray, bool, int, float]:
    dur = 2.5
    n = int(SAMPLE_RATE * dur)
    t = np.arange(n) / SAMPLE_RATE
    rng = np.random.default_rng(1009)

    # Balanced -14.5 LUFS hoist motor + 8 Hz ratchet clicks (20 exact cycles in 2.5s)
    hum = (
        0.38 * np.sin(2.0 * math.pi * 164.0 * t)
        + 0.28 * np.sin(2.0 * math.pi * 328.0 * t + 0.2)
        + 0.16 * np.sin(2.0 * math.pi * 492.0 * t + 0.6)
    )
    click_phase = (t * 8.0) % 1.0
    click_env = np.exp(-click_phase * 58.0)
    click_tone = click_env * (
        0.52 * np.sin(2.0 * math.pi * 1120.0 * t) + 0.34 * np.sin(2.0 * math.pi * 2240.0 * t)
    )
    whir_mid = _band_noise_fft(n, rng, 340.0, 2100.0, roll=2.0) * 0.22
    whir_side = _band_noise_fft(n, rng, 500.0, 2200.0, roll=2.0) * 0.06

    l = hum * 0.44 + click_tone * 0.32 + whir_mid + whir_side
    r = hum * 0.44 + click_tone * 0.30 + whir_mid - whir_side
    stereo = _prepare_opus_seamless_loop(np.stack([l, r], axis=1), highpass_hz=80.0, fade_samples=2000)
    return stereo, True, 128, -4.6


def _synth_cabin_board() -> tuple[np.ndarray, bool, int, float]:
    """Pure tactile dual harness latch & cabin seal click (no hardcoded D5/A5 pitch, SND-006, SND-015)."""
    dur = 0.38
    n = int(SAMPLE_RATE * dur)
    t = np.arange(n) / SAMPLE_RATE
    rng = np.random.default_rng(1010)

    # Crisp mechanical dual-detent carabiner latch + soft fabric/door thud
    latch_1 = _band_noise_fft(n, rng, 1400.0, 5600.0, roll=2.4) * np.exp(-t * 95.0)
    ping_1 = np.sin(2.0 * math.pi * np.cumsum(2400.0 * np.exp(-t * 60.0) + 620.0) / SAMPLE_RATE) * np.exp(-t * 110.0)

    t2 = np.maximum(0.0, t - 0.052)
    m2 = (t >= 0.052).astype(np.float64)
    latch_2 = m2 * _band_noise_fft(n, rng, 1800.0, 6200.0, roll=2.4) * np.exp(-t2 * 85.0)
    ping_2 = m2 * np.sin(2.0 * math.pi * np.cumsum(2950.0 * np.exp(-t2 * 55.0) + 780.0) / SAMPLE_RATE) * np.exp(-t2 * 105.0)

    t3 = np.maximum(0.0, t - 0.095)
    m3 = (t >= 0.095).astype(np.float64)
    seal = m3 * _band_noise_fft(n, rng, 220.0, 1400.0, roll=2.2) * np.exp(-t3 * 22.0) * 0.45

    core = latch_1 * 0.55 + ping_1 * 0.35 + latch_2 * 0.62 + ping_2 * 0.38 + seal
    side = _band_noise_fft(n, rng, 900.0, 4200.0, roll=2.2) * np.exp(-t * 35.0) * 0.08
    stereo = _zero_phase_filter(np.stack([core + side, core - side], axis=1), highpass_hz=110.0)
    return _smooth_fade(stereo, 0.5, 25.0), False, 112, -2.8


def _synth_offload_chime() -> tuple[np.ndarray, bool, int, float]:
    """Warm skids touchdown thump + hydraulic cabin door unseal (runtime plays key-locked chimes, SND-006)."""
    dur = 0.55
    n = int(SAMPLE_RATE * dur)
    t = np.arange(n) / SAMPLE_RATE
    rng = np.random.default_rng(1011)

    skid_thud = (
        np.sin(2.0 * math.pi * np.cumsum(155.0 * np.exp(-t * 18.0) + 48.0) / SAMPLE_RATE)
        * np.exp(-t * 14.0)
    )
    door_latch = (
        (t >= 0.045).astype(np.float64)
        * _band_noise_fft(n, rng, 950.0, 4800.0, roll=2.2)
        * np.exp(-np.maximum(0.0, t - 0.045) * 42.0)
    )
    pneumatic = (
        (t >= 0.08).astype(np.float64)
        * _band_noise_fft(n, rng, 480.0, 2900.0, roll=2.0)
        * (1.0 - np.exp(-np.maximum(0.0, t - 0.08) * 55.0))
        * np.exp(-np.maximum(0.0, t - 0.08) * 8.5)
    )
    core = skid_thud * 0.52 + door_latch * 0.55 + pneumatic * 0.42
    side = _band_noise_fft(n, rng, 600.0, 3200.0, roll=2.2) * np.exp(-t * 12.0) * 0.08
    stereo = _zero_phase_filter(np.stack([core + side, core - side], axis=1), highpass_hz=42.0)
    return _smooth_fade(stereo, 1.0, 40.0), False, 112, -2.8


def _synth_radio_squelch() -> tuple[np.ndarray, bool, int, float]:
    dur = 0.20
    n = int(SAMPLE_RATE * dur)
    t = np.arange(n) / SAMPLE_RATE
    rng = np.random.default_rng(1012)

    vhf_mid = _band_noise_fft(n, rng, 650.0, 2900.0, roll=3.0)
    vhf_side = _band_noise_fft(n, rng, 800.0, 2800.0, roll=3.0) * 0.14
    ptt_open = np.sin(2.0 * math.pi * 1850.0 * t) * np.exp(-t * 140.0)
    t_close = np.maximum(0.0, t - 0.135)
    ptt_close = (t >= 0.135).astype(np.float64) * np.sin(2.0 * math.pi * 1420.0 * t_close) * np.exp(-t_close * 95.0)
    gate = (1.0 - np.exp(-t * 160.0)) * np.where(t < 0.145, 1.0, np.exp(-(t - 0.145) * 45.0))

    l = np.tanh(((vhf_mid + vhf_side) * 0.70 * gate + ptt_open * 0.55 + ptt_close * 0.45) * 1.35)
    r = np.tanh(((vhf_mid - vhf_side) * 0.70 * gate + ptt_open * 0.55 + ptt_close * 0.45) * 1.35)
    stereo = _zero_phase_filter(np.stack([l, r], axis=1), highpass_hz=420.0, lowpass_hz=3200.0)
    return _smooth_fade(stereo, 0.5, 15.0), False, 96, -2.5


def _synth_sam_lock_alert() -> tuple[np.ndarray, bool, int, float]:
    """Mono-safe military RWR dual-pulse lock warning (zero Haas phase inversion, SND-005)."""
    dur = 0.30
    n = int(SAMPLE_RATE * dur)
    t = np.arange(n) / SAMPLE_RATE
    rng = np.random.default_rng(1013)

    def rwr_pulse(start: float, f1: float, f2: float) -> np.ndarray:
        tp = np.maximum(0.0, t - start)
        m = ((t >= start) & (t < start + 0.09)).astype(np.float64)
        env = (1.0 - np.exp(-tp * 240.0)) * np.exp(-np.maximum(0.0, tp - 0.048) * 52.0)
        sweep = f1 + (f2 - f1) * np.minimum(1.0, tp / 0.085)
        phase = 2.0 * math.pi * np.cumsum(sweep) / SAMPLE_RATE
        return m * env * (0.64 * np.sin(phase) + 0.28 * np.sin(1.5 * phase) + 0.14 * np.sin(2.0 * phase))

    center = rwr_pulse(0.006, 1340.0, 1560.0) + rwr_pulse(0.118, 1580.0, 1880.0)
    # Subtle >4 kHz stereo air (< 8% amplitude, zero delay on mid alert fundamental)
    shimmer = _band_noise_fft(n, rng, 4200.0, 7200.0, roll=3.0) * np.abs(center) * 0.08
    l = center * 0.88 + shimmer
    r = center * 0.88 - shimmer
    stereo = _zero_phase_filter(np.stack([l, r], axis=1), highpass_hz=520.0)
    return _smooth_fade(stereo, 1.0, 18.0), False, 112, -2.6


def _synth_blackout_surge() -> tuple[np.ndarray, bool, int, float]:
    """Breaker arc + harmonic 60/180/300/420 Hz transformer power-down sweep (Spk180 >= -3.5 dB, SND-011)."""
    dur = 0.75
    n = int(SAMPLE_RATE * dur)
    t = np.arange(n) / SAMPLE_RATE
    rng = np.random.default_rng(1014)

    arc_mid = _band_noise_fft(n, rng, 850.0, 5600.0, roll=2.2) * np.exp(-t * 24.0)
    arc_side = _band_noise_fft(n, rng, 1200.0, 5800.0, roll=2.2) * np.exp(-t * 28.0) * 0.18
    f_hum = 165.0 * np.exp(-t * 2.0) + 38.0
    p_hum = 2.0 * math.pi * np.cumsum(f_hum) / SAMPLE_RATE
    hum = np.tanh(
        (
            0.35 * np.sin(p_hum * 0.5)
            + 0.42 * np.sin(p_hum)
            + 0.46 * np.sin(p_hum * 2.0)
            + 0.36 * np.sin(p_hum * 3.0)
            + 0.24 * np.sin(p_hum * 4.5)
        )
        * 1.55
    ) * np.exp(-t * 3.0)

    transformer_buzz = _band_noise_fft(n, rng, 260.0, 2200.0, roll=2.0) * np.exp(-t * 4.8) * 0.46
    core = hum * 0.58 + arc_mid * 0.62 + transformer_buzz
    stereo = _zero_phase_filter(np.stack([core + arc_side, core - arc_side], axis=1), highpass_hz=28.0)
    return _smooth_fade(stereo, 1.0, 55.0), False, 112, -2.5


def _synth_boss_horn() -> tuple[np.ndarray, bool, int, float]:
    """Mono-safe heavy brass/industrial foghorn with rich 500-2200 Hz formant bite (SND-011)."""
    dur = 1.20
    n = int(SAMPLE_RATE * dur)
    t = np.arange(n) / SAMPLE_RATE
    rng = np.random.default_rng(1015)

    env = (1.0 - np.exp(-t * 16.0)) * np.exp(-np.maximum(0.0, t - 0.58) * 3.2)
    freqs = [65.41, 98.00, 130.81, 196.00]
    weights = [0.34, 0.30, 0.36, 0.28]
    horn = np.zeros(n, dtype=np.float64)
    for f, w in zip(freqs, weights):
        for h in range(1, 13):
            # Boost brass formant region (500-1800 Hz) so boss arrival commands small speakers too
            hf = f * h
            formant = 1.65 if 500.0 <= hf <= 1850.0 else (0.55 if hf > 2200.0 else 1.0)
            horn += (w * formant / (h**0.92)) * np.sin(2.0 * math.pi * hf * t + h * 0.17)

    horn = np.tanh(horn * 1.35) * env
    air_side = _band_noise_fft(n, rng, 650.0, 2400.0, roll=2.4) * env * 0.08
    stereo = _zero_phase_filter(
        np.stack([horn * 0.85 + air_side, horn * 0.85 - air_side], axis=1),
        highpass_hz=30.0,
        lowpass_hz=2150.0,
    )
    return _smooth_fade(stereo, 6.0, 80.0), False, 128, -2.6


def _synth_amb_harbor_loop() -> tuple[np.ndarray, bool, int, float]:
    """Stage 1 Harbor Lights clear-weather bed: lapping quay swells, distant buoy bell, soft maritime night air (SND-019)."""
    dur = 4.0
    n = int(SAMPLE_RATE * dur)
    t = np.arange(n) / SAMPLE_RATE
    rng = np.random.default_rng(1020)

    swell = _band_noise_fft(n, rng, 45.0, 260.0, roll=2.4) * (0.72 + 0.28 * np.sin(2.0 * math.pi * (1.0 / dur) * t))
    lap_mid = _band_noise_fft(n, rng, 260.0, 920.0, roll=2.2) * (0.55 + 0.45 * np.sin(2.0 * math.pi * (2.0 / dur) * t + 0.6))
    air_side = _band_noise_fft(n, rng, 420.0, 1800.0, roll=2.4) * 0.18
    bt = np.maximum(0.0, t - 1.1)
    bm = (t >= 1.1).astype(np.float64)
    bell = bm * (0.14 * np.sin(2.0 * math.pi * 622.25 * bt) * np.exp(-bt * 3.0) + 0.06 * np.sin(2.0 * math.pi * 932.33 * bt) * np.exp(-bt * 4.5))

    l = swell * 0.56 + lap_mid * 0.34 + air_side + bell * 0.85
    r = swell * 0.52 + lap_mid * 0.34 - air_side + bell * 0.55
    stereo = _prepare_opus_seamless_loop(np.stack([l, r], axis=1), highpass_hz=38.0, fade_samples=2600)
    return stereo, True, 96, -4.2


def _synth_amb_canal_loop() -> tuple[np.ndarray, bool, int, float]:
    """Stage 2 Neon Crossing clear-weather bed: urban neon 120/240 Hz hum, distant viaduct rail, canal water lap (SND-019)."""
    dur = 4.0
    n = int(SAMPLE_RATE * dur)
    t = np.arange(n) / SAMPLE_RATE
    rng = np.random.default_rng(1021)

    hum = 0.24 * np.sin(2.0 * math.pi * 120.0 * t) + 0.14 * np.sin(2.0 * math.pi * 240.0 * t + 0.4)
    rail = _band_noise_fft(n, rng, 180.0, 780.0, roll=2.2) * (0.62 + 0.38 * np.sin(2.0 * math.pi * (2.0 / dur) * t))
    water_side = _band_noise_fft(n, rng, 340.0, 1500.0, roll=2.4) * 0.20
    l = hum * 0.45 + rail * 0.48 + water_side
    r = hum * 0.45 + rail * 0.46 - water_side
    stereo = _prepare_opus_seamless_loop(np.stack([l, r], axis=1), highpass_hz=42.0, fade_samples=2600)
    return stereo, True, 96, -4.2


def _synth_amb_islands_loop() -> tuple[np.ndarray, bool, int, float]:
    """Stage 3 Afterlight clear-weather bed: open island surf + 60/180 Hz substation grid hum (SND-019)."""
    dur = 4.0
    n = int(SAMPLE_RATE * dur)
    t = np.arange(n) / SAMPLE_RATE
    rng = np.random.default_rng(1022)

    grid = 0.26 * np.sin(2.0 * math.pi * 60.0 * t) + 0.18 * np.sin(2.0 * math.pi * 180.0 * t + 0.2)
    surf = _band_noise_fft(n, rng, 50.0, 420.0, roll=2.3) * (0.68 + 0.32 * np.sin(2.0 * math.pi * (1.0 / dur) * t + 0.4))
    breeze_side = _band_noise_fft(n, rng, 360.0, 1650.0, roll=2.4) * 0.18
    l = grid * 0.42 + surf * 0.54 + breeze_side
    r = grid * 0.42 + surf * 0.50 - breeze_side
    stereo = _prepare_opus_seamless_loop(np.stack([l, r], axis=1), highpass_hz=36.0, fade_samples=2600)
    return stereo, True, 96, -4.2


def _synth_amb_canyon_loop() -> tuple[np.ndarray, bool, int, float]:
    """Stage 4 Ember Ridge clear-weather bed: dry desert gorge wind & resonant cliff whistle (SND-019)."""
    dur = 3.8
    n = int(SAMPLE_RATE * dur)
    t = np.arange(n) / SAMPLE_RATE
    rng = np.random.default_rng(1023)

    gorge = _band_noise_fft(n, rng, 75.0, 520.0, roll=2.2) * (0.66 + 0.34 * np.sin(2.0 * math.pi * (1.0 / dur) * t))
    whistle = _band_noise_fft(n, rng, 460.0, 960.0, roll=3.2) * (0.45 + 0.55 * np.sin(2.0 * math.pi * (2.0 / dur) * t + 1.0))
    air_side = _band_noise_fft(n, rng, 380.0, 1750.0, roll=2.4) * 0.22
    l = gorge * 0.56 + whistle * 0.32 + air_side
    r = gorge * 0.54 + whistle * 0.28 - air_side
    stereo = _prepare_opus_seamless_loop(np.stack([l, r], axis=1), highpass_hz=45.0, fade_samples=2400)
    return stereo, True, 96, -4.2


def _synth_amb_citadel_loop() -> tuple[np.ndarray, bool, int, float]:
    """Stage 6 Dawn Citadel clear-weather bed: coastal cliff surf rollers & stone rampart sub-resonance (SND-019)."""
    dur = 4.0
    n = int(SAMPLE_RATE * dur)
    t = np.arange(n) / SAMPLE_RATE
    rng = np.random.default_rng(1024)

    rollers = _band_noise_fft(n, rng, 42.0, 320.0, roll=2.5) * (0.64 + 0.36 * np.sin(2.0 * math.pi * (1.0 / dur) * t))
    stone_air = _band_noise_fft(n, rng, 240.0, 880.0, roll=2.4) * 0.38
    drone = 0.18 * np.sin(2.0 * math.pi * 87.31 * t) + 0.10 * np.sin(2.0 * math.pi * 174.61 * t)
    side = _band_noise_fft(n, rng, 380.0, 1600.0, roll=2.4) * 0.20
    l = rollers * 0.54 + stone_air + drone * 0.35 + side
    r = rollers * 0.50 + stone_air + drone * 0.35 - side
    stereo = _prepare_opus_seamless_loop(np.stack([l, r], axis=1), highpass_hz=35.0, fade_samples=2600)
    return stereo, True, 96, -4.2


def _synth_mus_pad_coastal() -> tuple[np.ndarray, bool, int, float]:
    """Warm Juno/tape-chorus fifth/ninth synthwave pad grain rooted at D3 = 146.83 Hz (SND-024)."""
    dur = 8.0
    n = int(SAMPLE_RATE * dur)
    t = np.arange(n) / SAMPLE_RATE
    rng = np.random.default_rng(1030)

    # D3 (146.83), A3 (220.00), D4 (293.66), E4 (329.63) - neutral fifth+ninth modal voicing pitch-shiftable to any mode
    notes = [(146.83, 0.38), (220.00, 0.32), (293.66, 0.24), (329.63, 0.16)]
    l = np.zeros(n, dtype=np.float64)
    r = np.zeros(n, dtype=np.float64)
    swell = (1.0 - np.exp(-t * 1.8)) * np.exp(-np.maximum(0.0, t - 5.2) * 0.95)
    for idx, (f, amp) in enumerate(notes):
        chorus_l = 0.0025 * np.sin(2.0 * math.pi * (0.38 + idx * 0.09) * t)
        chorus_r = 0.0025 * np.cos(2.0 * math.pi * (0.41 + idx * 0.09) * t)
        p_l = 2.0 * math.pi * np.cumsum(f * (1.0 + chorus_l)) / SAMPLE_RATE
        p_r = 2.0 * math.pi * np.cumsum(f * (1.0 - chorus_r)) / SAMPLE_RATE
        voice_l = amp * (0.62 * np.sin(p_l) + 0.26 * np.sin(2.0 * p_l + 0.3) + 0.12 * np.sin(3.0 * p_l))
        voice_r = amp * (0.62 * np.sin(p_r) + 0.26 * np.sin(2.0 * p_r + 0.8) + 0.12 * np.sin(3.0 * p_r))
        l += voice_l * swell
        r += voice_r * swell
    tape_air = _band_noise_fft(n, rng, 420.0, 2200.0, roll=2.8) * swell * 0.045
    stereo = _zero_phase_filter(np.stack([l + tape_air, r - tape_air], axis=1), highpass_hz=55.0, lowpass_hz=2600.0)
    return _smooth_fade(stereo, 45.0, 180.0), False, 128, -3.0


def _synth_mus_pad_glacial() -> tuple[np.ndarray, bool, int, float]:
    """Crystalline bowed-glass & nocturnal shimmer pad rooted at E3 = 164.81 Hz for Hangar/Cold/Afterlight (SND-024)."""
    dur = 8.0
    n = int(SAMPLE_RATE * dur)
    t = np.arange(n) / SAMPLE_RATE
    rng = np.random.default_rng(1031)

    notes = [(164.81, 0.36), (246.94, 0.30), (329.63, 0.24), (493.88, 0.14)]
    l = np.zeros(n, dtype=np.float64)
    r = np.zeros(n, dtype=np.float64)
    swell = (1.0 - np.exp(-t * 1.4)) * np.exp(-np.maximum(0.0, t - 5.0) * 0.88)
    for idx, (f, amp) in enumerate(notes):
        vib = 1.0 + 0.0018 * np.sin(2.0 * math.pi * (0.29 + idx * 0.07) * t)
        p = 2.0 * math.pi * np.cumsum(f * vib) / SAMPLE_RATE
        shimmer = 0.5 + 0.5 * np.sin(2.0 * math.pi * (0.22 + idx * 0.11) * t + idx)
        sig = amp * (0.68 * np.sin(p) + 0.22 * shimmer * np.sin(2.0 * p) + 0.10 * np.sin(4.0 * p)) * swell
        pan = (idx - 1.5) * 0.26
        l += sig * (0.78 - 0.22 * pan)
        r += sig * (0.78 + 0.22 * pan)
    frost_air = _band_noise_fft(n, rng, 900.0, 3800.0, roll=2.8) * swell * 0.038
    stereo = _zero_phase_filter(np.stack([l + frost_air, r - frost_air], axis=1), highpass_hz=65.0, lowpass_hz=4200.0)
    return _smooth_fade(stereo, 55.0, 190.0), False, 128, -3.0


def _synth_mus_pad_inferno() -> tuple[np.ndarray, bool, int, float]:
    """Dark low-string & analog brass tension pad rooted at A2 = 110.00 Hz for Canyon/Inferno/Boss (SND-024)."""
    dur = 8.0
    n = int(SAMPLE_RATE * dur)
    t = np.arange(n) / SAMPLE_RATE
    rng = np.random.default_rng(1032)

    notes = [(110.00, 0.40), (164.81, 0.34), (220.00, 0.28), (329.63, 0.18)]
    l = np.zeros(n, dtype=np.float64)
    r = np.zeros(n, dtype=np.float64)
    swell = (1.0 - np.exp(-t * 2.1)) * np.exp(-np.maximum(0.0, t - 5.3) * 0.95)
    for idx, (f, amp) in enumerate(notes):
        det_l = f * (1.0 - 0.0022 * (idx + 1) * 0.4)
        det_r = f * (1.0 + 0.0022 * (idx + 1) * 0.4)
        voice_l = np.zeros(n, dtype=np.float64)
        voice_r = np.zeros(n, dtype=np.float64)
        for h in range(1, 7):
            voice_l += (amp / (h**1.15)) * np.sin(2.0 * math.pi * (det_l * h) * t + h * 0.2)
            voice_r += (amp / (h**1.15)) * np.sin(2.0 * math.pi * (det_r * h) * t + h * 0.5)
        l += np.tanh(voice_l * 1.2) * swell
        r += np.tanh(voice_r * 1.2) * swell
    bow_rosin = _band_noise_fft(n, rng, 300.0, 1900.0, roll=2.5) * swell * 0.048
    stereo = _zero_phase_filter(np.stack([l + bow_rosin, r - bow_rosin], axis=1), highpass_hz=42.0, lowpass_hz=2400.0)
    return _smooth_fade(stereo, 40.0, 180.0), False, 128, -2.8


def _synth_mus_bass_analog() -> tuple[np.ndarray, bool, int, float]:
    """2-velocity Moog/Prophet resonant analog bass multi-sample rooted at C2 = 65.41 Hz (0.0s warm, 1.8s driven) (SND-024)."""
    dur = 3.6
    n = int(SAMPLE_RATE * dur)
    t = np.arange(n) / SAMPLE_RATE
    f0 = 65.4064
    l = np.zeros(n, dtype=np.float64)
    r = np.zeros(n, dtype=np.float64)

    for start, drive, bright in [(0.0, 1.15, 4), (1.8, 1.85, 8)]:
        ts = np.maximum(0.0, t - start)
        m = ((t >= start) & (t < start + 1.65)).astype(np.float64)
        amp_env = m * (1.0 - np.exp(-ts * 220.0)) * np.exp(-ts * 3.4)
        filt_env = np.exp(-ts * 11.0)
        sig_l = np.zeros(n, dtype=np.float64)
        sig_r = np.zeros(n, dtype=np.float64)
        for h in range(1, bright + 1):
            w = (1.0 / (h**0.95)) * (0.25 + 0.75 * filt_env if h >= 3 else 1.0)
            sig_l += w * np.sin(2.0 * math.pi * (f0 * h * 0.999) * ts)
            sig_r += w * np.sin(2.0 * math.pi * (f0 * h * 1.001) * ts + 0.15 * (h - 1))
        l += np.tanh(sig_l * drive) * amp_env
        r += np.tanh(sig_r * drive) * amp_env

    stereo = _zero_phase_filter(np.stack([l, r], axis=1), highpass_hz=32.0, lowpass_hz=1850.0)
    return _smooth_fade(stereo, 2.0, 35.0), False, 128, -2.6


def _synth_mus_felt_piano() -> tuple[np.ndarray, bool, int, float]:
    """2-velocity warm felt-piano / Rhodes tine multi-sample rooted at C4 = 261.63 Hz (0.0s intimate, 2.2s bright) (SND-024)."""
    dur = 4.4
    n = int(SAMPLE_RATE * dur)
    t = np.arange(n) / SAMPLE_RATE
    rng = np.random.default_rng(1034)
    f0 = 261.6256
    l = np.zeros(n, dtype=np.float64)
    r = np.zeros(n, dtype=np.float64)

    hammer_noise = _band_noise_fft(n, rng, 380.0, 2600.0, roll=2.4)
    for start, vel, tine_amt in [(0.0, 0.72, 0.12), (2.2, 1.0, 0.28)]:
        ts = np.maximum(0.0, t - start)
        m = ((t >= start) & (t < start + 2.05)).astype(np.float64)
        felt_thud = m * hammer_noise * np.exp(-ts * 85.0) * 0.16 * vel
        body = m * (
            0.66 * np.sin(2.0 * math.pi * f0 * ts) * np.exp(-ts * 2.1)
            + 0.24 * np.sin(2.0 * math.pi * (f0 * 2.0) * ts + 0.2) * np.exp(-ts * 3.4)
            + tine_amt * np.sin(2.0 * math.pi * (f0 * 3.0) * ts + 0.5) * np.exp(-ts * 5.2)
            + (tine_amt * 0.45) * np.sin(2.0 * math.pi * (f0 * 5.0) * ts) * np.exp(-ts * 8.5)
        ) * (1.0 - np.exp(-ts * 190.0)) * vel
        l += body * 0.94 + felt_thud
        r += body * 1.02 + felt_thud * 0.9

    stereo = _zero_phase_filter(np.stack([l, r], axis=1), highpass_hz=90.0, lowpass_hz=4200.0)
    return _smooth_fade(stereo, 2.0, 50.0), False, 128, -2.8


def _synth_mus_brass_swell() -> tuple[np.ndarray, bool, int, float]:
    """2-articulation muted French horn & low-brass swell rooted at C3 = 130.81 Hz (0.0s staccato ostinato, 2.2s heroic swell) (SND-024)."""
    dur = 5.4
    n = int(SAMPLE_RATE * dur)
    t = np.arange(n) / SAMPLE_RATE
    rng = np.random.default_rng(1035)
    f0 = 130.8128
    l = np.zeros(n, dtype=np.float64)
    r = np.zeros(n, dtype=np.float64)
    breath = _band_noise_fft(n, rng, 500.0, 2400.0, roll=2.5)

    # Slice A (0.0..2.0s): punchy brass ostinato stab
    t_a = np.maximum(0.0, t)
    m_a = (t < 2.0).astype(np.float64)
    env_a = m_a * (1.0 - np.exp(-t_a * 48.0)) * np.exp(-t_a * 3.2)
    # Slice B (2.2..5.4s): warm crescendo horn fifth swell
    t_b = np.maximum(0.0, t - 2.2)
    m_b = (t >= 2.2).astype(np.float64)
    env_b = m_b * (1.0 - np.exp(-t_b * 2.8)) * np.exp(-np.maximum(0.0, t_b - 1.6) * 2.0)

    for h in range(1, 10):
        hf = f0 * h
        formant = 1.45 if 380.0 <= hf <= 1550.0 else (0.5 if hf > 2000.0 else 1.0)
        w = formant / (h**0.95)
        l += w * np.sin(2.0 * math.pi * (hf * 0.999) * t_a + h * 0.15) * env_a
        r += w * np.sin(2.0 * math.pi * (hf * 1.001) * t_a + h * 0.35) * env_a
        l += w * np.sin(2.0 * math.pi * (hf * 0.9985) * t_b + h * 0.2) * env_b * 0.92
        r += w * np.sin(2.0 * math.pi * (hf * 1.0015) * t_b + h * 0.5) * env_b * 0.92

    stereo = _zero_phase_filter(
        np.stack([np.tanh(l * 1.25) + breath * (env_a + env_b) * 0.05, np.tanh(r * 1.25) - breath * (env_a + env_b) * 0.05], axis=1),
        highpass_hz=55.0,
        lowpass_hz=2600.0,
    )
    return _smooth_fade(stereo, 4.0, 70.0), False, 144, -2.6


def _synth_mus_taiko_kit() -> tuple[np.ndarray, bool, int, float]:
    """3-articulation cinematic taiko percussion bank (0.0s deep o-daiko, 1.6s mid tom, 3.2s woody kashira rim) (SND-024)."""
    dur = 4.6
    n = int(SAMPLE_RATE * dur)
    t = np.arange(n) / SAMPLE_RATE
    rng = np.random.default_rng(1036)
    l = np.zeros(n, dtype=np.float64)
    r = np.zeros(n, dtype=np.float64)

    skin_noise = _band_noise_fft(n, rng, 180.0, 3200.0, roll=2.0)
    side_room = _band_noise_fft(n, rng, 260.0, 1800.0, roll=2.4) * 0.16

    for start, f_hi, f_lo, decay, rim_amt in [
        (0.0, 128.0, 46.0, 4.8, 0.32),
        (1.6, 168.0, 68.0, 6.2, 0.42),
        (3.2, 260.0, 118.0, 11.0, 0.78),
    ]:
        ts = np.maximum(0.0, t - start)
        m = ((t >= start) & (t < start + 1.38)).astype(np.float64)
        f_sweep = (f_hi - f_lo) * np.exp(-ts * 24.0) + f_lo
        p = 2.0 * math.pi * np.cumsum(f_sweep) / SAMPLE_RATE
        drum = m * (0.68 * np.sin(p) + 0.34 * np.sin(1.58 * p) + 0.22 * np.sin(2.14 * p)) * np.exp(-ts * decay)
        slap = m * skin_noise * np.exp(-ts * 38.0) * rim_amt
        hit = np.tanh((drum + slap) * 1.45)
        l += hit + m * side_room * np.exp(-ts * (decay * 1.2))
        r += hit - m * side_room * np.exp(-ts * (decay * 1.2))

    stereo = _zero_phase_filter(np.stack([l, r], axis=1), highpass_hz=34.0, lowpass_hz=4600.0)
    return _smooth_fade(stereo, 1.5, 45.0), False, 144, -2.5


def _synth_mus_snare_brush() -> tuple[np.ndarray, bool, int, float]:
    """2-articulation nocturnal percussion bank (0.0s soft brushed shaker, 2.0s crisp industrial snare) (SND-024)."""
    dur = 4.0
    n = int(SAMPLE_RATE * dur)
    t = np.arange(n) / SAMPLE_RATE
    rng = np.random.default_rng(1037)
    l = np.zeros(n, dtype=np.float64)
    r = np.zeros(n, dtype=np.float64)

    brush_mid = _band_noise_fft(n, rng, 1800.0, 8200.0, roll=2.0)
    brush_side = _band_noise_fft(n, rng, 2400.0, 8600.0, roll=2.2) * 0.24
    snare_wires = _band_noise_fft(n, rng, 950.0, 6800.0, roll=1.8)

    # Slice A (0.0..1.8s): brushed nocturnal groove pulse
    t_a = np.maximum(0.0, t)
    m_a = (t < 1.8).astype(np.float64)
    env_a = m_a * (1.0 - np.exp(-t_a * 95.0)) * np.exp(-t_a * 14.0)
    l += (brush_mid + brush_side) * env_a * 0.72
    r += (brush_mid - brush_side) * env_a * 0.72

    # Slice B (2.0..4.0s): punchy industrial snare (195 Hz body + crisp wires)
    t_b = np.maximum(0.0, t - 2.0)
    m_b = (t >= 2.0).astype(np.float64)
    shell = m_b * np.sin(2.0 * math.pi * np.cumsum(245.0 * np.exp(-t_b * 32.0) + 148.0) / SAMPLE_RATE) * np.exp(-t_b * 22.0)
    wires = m_b * snare_wires * np.exp(-t_b * 16.5)
    hit = np.tanh((shell * 0.65 + wires * 0.85) * 1.4)
    l += hit + m_b * brush_side * np.exp(-t_b * 20.0)
    r += hit - m_b * brush_side * np.exp(-t_b * 20.0)

    stereo = _zero_phase_filter(np.stack([l, r], axis=1), highpass_hz=110.0, lowpass_hz=8800.0)
    return _smooth_fade(stereo, 1.5, 40.0), False, 128, -2.6


CUE_SPECS: list[tuple[str, Callable[[], tuple[np.ndarray, bool, int, float]]]] = [
    ("rotor_main_loop", _synth_rotor_main_loop),
    ("rotor_turbine_loop", _synth_rotor_turbine_loop),
    ("prop_engine_loop", _synth_prop_engine_loop),
    ("rain_ambience_loop", _synth_rain_ambience_loop),
    ("amb_harbor_loop", _synth_amb_harbor_loop),
    ("amb_canal_loop", _synth_amb_canal_loop),
    ("amb_islands_loop", _synth_amb_islands_loop),
    ("amb_canyon_loop", _synth_amb_canyon_loop),
    ("amb_citadel_loop", _synth_amb_citadel_loop),
    ("cannon_shot", _synth_cannon_shot),
    ("missile_launch", _synth_missile_launch),
    ("explosion_sub", _synth_explosion_sub),
    ("water_splash", _synth_water_splash),
    ("winch_hoist", _synth_winch_hoist),
    ("cabin_board", _synth_cabin_board),
    ("offload_chime", _synth_offload_chime),
    ("radio_squelch", _synth_radio_squelch),
    ("sam_lock_alert", _synth_sam_lock_alert),
    ("blackout_surge", _synth_blackout_surge),
    ("boss_horn", _synth_boss_horn),
    ("mus_pad_coastal", _synth_mus_pad_coastal),
    ("mus_pad_glacial", _synth_mus_pad_glacial),
    ("mus_pad_inferno", _synth_mus_pad_inferno),
    ("mus_bass_analog", _synth_mus_bass_analog),
    ("mus_felt_piano", _synth_mus_felt_piano),
    ("mus_brass_swell", _synth_mus_brass_swell),
    ("mus_taiko_kit", _synth_mus_taiko_kit),
    ("mus_snare_brush", _synth_mus_snare_brush),
]


def _write_wav(path: Path, samples: np.ndarray, target_peak_dbfs: float) -> None:
    arr = np.asarray(samples, dtype=np.float64)
    if arr.ndim == 1:
        arr = arr[:, None]
    peak = float(np.max(np.abs(arr))) or 1.0
    linear_target = 10.0 ** (target_peak_dbfs / 20.0)
    arr = arr * (linear_target / peak)
    # Preserve exact 0.0 endpoints if loop was micro-pinned
    if float(np.max(np.abs(samples[0]))) == 0.0 and float(np.max(np.abs(samples[-1]))) == 0.0:
        arr[0] = 0.0
        arr[-1] = 0.0
    pcm = np.clip(np.round(arr * 32767.0), -32767, 32767).astype("<i2")
    with wave.open(str(path), "wb") as w:
        w.setnchannels(arr.shape[1])
        w.setsampwidth(2)
        w.setframerate(SAMPLE_RATE)
        w.writeframes(pcm.tobytes())


def _measure_ogg_astats(ogg_path: Path) -> tuple[float, float]:
    res = subprocess.run(
        ["ffmpeg", "-i", str(ogg_path), "-af", "astats=metadata=1", "-f", "null", "-"],
        capture_output=True,
        text=True,
        check=True,
    )
    peak_matches = re.findall(r"Peak level dB:\s*(-?[0-9.]+)", res.stderr)
    rms_matches = re.findall(r"RMS level dB:\s*(-?[0-9.]+)", res.stderr)
    peak_db = max(float(v) for v in peak_matches) if peak_matches else -99.0
    rms_db = max(float(v) for v in rms_matches) if rms_matches else -99.0
    return peak_db, rms_db


def _measure_ebur128(ogg_path: Path) -> tuple[float | None, float]:
    res = subprocess.run(
        ["ffmpeg", "-i", str(ogg_path), "-af", "ebur128=peak=true", "-f", "null", "-"],
        capture_output=True,
        text=True,
        check=True,
    )
    lufs_m = re.findall(r"I:\s*(-?[0-9.]+)\s+LUFS", res.stderr)
    tp_m = re.findall(r"Peak:\s*(-?[0-9.]+)\s+dBFS", res.stderr)
    return (float(lufs_m[-1]) if lufs_m else None), (float(tp_m[-1]) if tp_m else 0.0)


def _decode_metrics(ogg_path: Path) -> dict:
    res = subprocess.run(
        [
            "ffmpeg",
            "-v",
            "error",
            "-i",
            str(ogg_path),
            "-f",
            "f32le",
            "-acodec",
            "pcm_f32le",
            "-ar",
            str(SAMPLE_RATE),
            "-ac",
            "2",
            "pipe:1",
        ],
        capture_output=True,
        check=True,
    )
    stereo = np.frombuffer(res.stdout, dtype="<f4").astype(np.float64).reshape(-1, 2)
    l, r = stereo[:, 0], stereo[:, 1]
    mid = 0.5 * (l + r)
    side = 0.5 * (l - r)
    mid_rms = float(np.sqrt(np.mean(mid**2))) + 1e-12
    side_rms = float(np.sqrt(np.mean(side**2))) + 1e-12
    side_mid_db = 20.0 * math.log10(side_rms / mid_rms)
    wrap_delta = float(np.max(np.abs(stereo[0] - stereo[-1])))

    spec = np.abs(np.fft.rfft(mid))
    freqs = np.fft.rfftfreq(len(mid), d=1.0 / SAMPLE_RATE)
    ratio = np.maximum(freqs, 1e-6) / 180.0
    hpf_mag = (ratio**2) / np.sqrt(1.0 + ratio**4)
    hpf_mag[0] = 0.0
    hpf_sig = np.fft.irfft(np.fft.rfft(mid) * hpf_mag, n=len(mid))
    spk180_db = 20.0 * math.log10((float(np.sqrt(np.mean(hpf_sig**2))) + 1e-12) / mid_rms)
    return {
        "decodedDurationSec": round(len(stereo) / SAMPLE_RATE, 4),
        "wrapStepDelta": round(wrap_delta, 5),
        "sideMidDb": round(side_mid_db, 2),
        "spk180MonoDeltaDb": round(spk180_db, 2),
    }


def _probe_ogg(ogg_path: Path) -> tuple[float, int]:
    res = subprocess.run(
        [
            "ffprobe",
            "-v",
            "error",
            "-show_entries",
            "stream=channels,duration:format=duration",
            "-of",
            "json",
            str(ogg_path),
        ],
        capture_output=True,
        text=True,
        check=True,
    )
    info = json.loads(res.stdout)
    stream = (info.get("streams") or [{}])[0]
    channels = int(stream.get("channels") or 2)
    dur_raw = stream.get("duration") or (info.get("format") or {}).get("duration") or 0.0
    return float(dur_raw), channels


def _encode_with_safe_headroom(
    samples: np.ndarray, wav_path: Path, ogg_path: Path, bitrate_kbps: int, initial_target_db: float
) -> tuple[float, float, float | None, float]:
    target_db = initial_target_db
    for _ in range(5):
        _write_wav(wav_path, samples, target_db)
        subprocess.run(
            [
                "ffmpeg",
                "-y",
                "-v",
                "error",
                "-i",
                str(wav_path),
                "-map_metadata",
                "-1",
                "-fflags",
                "+bitexact",
                "-c:a",
                "libopus",
                "-b:a",
                f"{bitrate_kbps}k",
                str(ogg_path),
            ],
            check=True,
        )
        peak_db, rms_db = _measure_ogg_astats(ogg_path)
        lufs, tp_dbtp = _measure_ebur128(ogg_path)
        if peak_db < -1.2 and tp_dbtp <= -1.2:
            return peak_db, rms_db, lufs, tp_dbtp
        overshoot = max(peak_db - (-1.8), tp_dbtp - (-1.8), 0.3)
        target_db -= overshoot + 0.4
    raise RuntimeError(f"Failed to constrain peak/TP below -1.2 dB for {ogg_path.name}")


def _write_provenance(manifest: dict, owned_ids: set[str]) -> None:
    existing_tail = ""
    if PROVENANCE_PATH.exists():
        prev_text = PROVENANCE_PATH.read_text(encoding="utf-8")
        for marker in ("## Adaptive Soundtrack Loop Stems", "## Optional VHF Radio Dispatch Voice Pack"):
            idx = prev_text.find(marker)
            if idx != -1:
                existing_tail = "\n" + prev_text[idx:].rstrip() + "\n"
                break
    lines = [
        "# Acoustic Sample Bank v2 Provenance & Checksums",
        "",
        "All files in `public/audio/*.ogg` are 100% original, first-party physical-model procedural audio assets generated deterministically offline by `dev/audio_bake/build_acoustic_bank.py` for Night Chopper: Afterlight. No third-party samples, recordings, non-commercial AI models, or external network downloads were used.",
        "",
        "## License",
        "",
        "- **Dedication**: CC0 1.0 Universal (Public Domain Dedication) / MIT compatible first-party project asset.",
        "- **Origin**: Synthesized mathematically in Python (`numpy` + zero-phase FFT filtering + circular Opus seam alignment) and encoded deterministically with `ffmpeg` (`-fflags +bitexact -c:a libopus`) at `48000 Hz`.",
        "- **Signal Hygiene & Mastering Policy**: Every `.ogg` cue is decoded and verified by `dev/audio_bake/verify_audio_bank.py` to maintain `True Peak <= -1.0 dBTP`, `Peak level dB < -0.8 dBFS`, decoded loop `wrapStepDelta <= 0.015`, mono-safe alerts (`Side/Mid <= -6.0 dB`), and small-speaker translation (`Spk180 >= -3.5 dB`).",
        "",
        "## Toolchain Versions",
        "",
        "- `python3`: `Python 3.12.3` (`numpy 1.26.4`)",
        "- `sox`: `SoX v14.4.2`",
        "- `ffmpeg`: `6.1.1-3ubuntu5` (`libopus0 1.4-1build1`)",
        "- `ffprobe`: `6.1.1-3ubuntu5`",
        "",
        f"## Asset Manifest & Decoded Signal Validation (`totalBytes = {manifest['totalBytes']}`, `maxPeakDbfs = {manifest['maxPeakDbfs']} dBFS`, `maxTruePeakDbtp = {manifest['maxTruePeakDbtp']} dBTP`)",
        "",
        "| Cue | File | Loop | Duration (s) | Bitrate (kbps) | Size (bytes) | Peak (dBFS) | True Peak (dBTP) | Wrap Delta | Side/Mid (dB) | SHA-256 |",
        "| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |",
    ]
    for c in manifest["cues"]:
        if c["id"] not in owned_ids:
            continue
        lines.append(
            f"| `{c['id']}` | `{c['file']}` | `{str(c['loop']).lower()}` | `{c['durationSec']:.4f}` | "
            f"`{c['bitrateKbps']}` | `{c['bytes']}` | `{c['peakDbfs']:.3f}` | `{c['truePeakDbtp']:.2f}` | "
            f"`{c['wrapStepDelta']:.5f}` | `{c['sideMidDb']:.2f}` | `{c['sha256']}` |"
        )
    lines.extend(
        [
            "",
            "## Reproduction & Verification",
            "",
            "```bash",
            "python3 dev/audio_bake/build_acoustic_bank.py",
            "python3 dev/audio_bake/verify_audio_bank.py",
            "```",
            "",
        ]
    )
    PROVENANCE_PATH.parent.mkdir(parents=True, exist_ok=True)
    tmp_prov = PROVENANCE_PATH.parent / f".{PROVENANCE_PATH.name}.tmp.{os.getpid()}"
    tmp_prov.write_text("\n".join(lines) + existing_tail, encoding="utf-8")
    os.replace(tmp_prov, PROVENANCE_PATH)


def build_all(verify: bool = True) -> dict:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    owned_ids = {cue_id for cue_id, _ in CUE_SPECS}

    cues_meta = []
    total_bytes = 0
    max_peak_dbfs = -120.0
    max_tp_dbtp = -120.0

    with tempfile.TemporaryDirectory() as tmp_str:
        tmp_dir = Path(tmp_str)
        stage_dir = tmp_dir / "stage"
        backup_dir = tmp_dir / "backup"
        stage_dir.mkdir(parents=True, exist_ok=True)
        backup_dir.mkdir(parents=True, exist_ok=True)

        # Synthesize, encode, and validate all owned cues in staging before touching live public/audio
        for cue_id, synth_fn in CUE_SPECS:
            samples, is_loop, bitrate_kbps, target_db = synth_fn()
            wav_path = tmp_dir / f"{cue_id}.wav"
            ogg_path = stage_dir / f"{cue_id}.ogg"

            peak_db, rms_db, lufs, tp_dbtp = _encode_with_safe_headroom(
                samples, wav_path, ogg_path, bitrate_kbps, target_db
            )
            if peak_db >= MAX_PEAK_DBFS or tp_dbtp > MAX_TRUE_PEAK_DBTP:
                raise AssertionError(
                    f"{cue_id}.ogg peak {peak_db:.3f} dBFS / TP {tp_dbtp:.2f} dBTP exceeds ceiling"
                )

            dec = _decode_metrics(ogg_path)
            if is_loop and dec["wrapStepDelta"] > MAX_LOOP_WRAP_DELTA:
                raise AssertionError(
                    f"{cue_id}.ogg decoded wrapStepDelta {dec['wrapStepDelta']} > {MAX_LOOP_WRAP_DELTA}"
                )

            dur_sec, channels = _probe_ogg(ogg_path)
            raw_bytes = ogg_path.read_bytes()
            byte_len = len(raw_bytes)
            sha256 = hashlib.sha256(raw_bytes).hexdigest()

            total_bytes += byte_len
            max_peak_dbfs = max(max_peak_dbfs, peak_db)
            max_tp_dbtp = max(max_tp_dbtp, tp_dbtp)

            cues_meta.append(
                {
                    "id": cue_id,
                    "cue": cue_id,
                    "file": ogg_path.name,
                    "loop": bool(is_loop),
                    "channels": channels,
                    "durationSec": round(dur_sec, 4),
                    "bitrateKbps": bitrate_kbps,
                    "bytes": byte_len,
                    "peakDbfs": round(peak_db, 3),
                    "truePeakDbtp": round(tp_dbtp, 3),
                    "rmsDbfs": round(rms_db, 3),
                    "integratedLufs": round(lufs, 2) if lufs is not None else None,
                    "wrapStepDelta": dec["wrapStepDelta"],
                    "sideMidDb": dec["sideMidDb"],
                    "spk180MonoDeltaDb": dec["spk180MonoDeltaDb"],
                    "sha256": sha256,
                }
            )

        lock_path = OUT_DIR / ".publish.lock"
        with open(lock_path, "w", encoding="utf-8") as lock_fh:
            fcntl.flock(lock_fh.fileno(), fcntl.LOCK_EX)
            try:
                preserved_external_cues = []
                if MANIFEST_PATH.exists():
                    try:
                        prev_manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
                        for c in prev_manifest.get("cues", []):
                            if c.get("id") not in owned_ids and (OUT_DIR / str(c.get("file", ""))).exists():
                                preserved_external_cues.append(c)
                    except Exception:
                        preserved_external_cues = []
                for ext_cue in preserved_external_cues:
                    cues_meta.append(ext_cue)
                    total_bytes += int(ext_cue.get("bytes", 0))
                    max_peak_dbfs = max(max_peak_dbfs, float(ext_cue.get("peakDbfs", -120.0)))
                    max_tp_dbtp = max(max_tp_dbtp, float(ext_cue.get("truePeakDbtp", -120.0)))

                if total_bytes > MAX_TOTAL_BYTES:
                    raise AssertionError(f"Total Opus payload {total_bytes} exceeds cap {MAX_TOTAL_BYTES} bytes")

                manifest = {
                    "schemaVersion": 2,
                    "license": "CC0-1.0",
                    "generator": "dev/audio_bake/build_acoustic_bank.py",
                    "sampleRate": SAMPLE_RATE,
                    "codec": "libopus",
                    "totalBytes": total_bytes,
                    "maxPeakDbfs": round(max_peak_dbfs, 3),
                    "maxTruePeakDbtp": round(max_tp_dbtp, 3),
                    "cues": cues_meta,
                }

                # Back up live owned cues, manifest, and provenance so any failure rolls back cleanly
                backed_up_cues = set()
                for cue_id in owned_ids:
                    live_ogg = OUT_DIR / f"{cue_id}.ogg"
                    if live_ogg.exists():
                        shutil.copy2(live_ogg, backup_dir / f"{cue_id}.ogg")
                        backed_up_cues.add(cue_id)
                had_manifest = MANIFEST_PATH.exists()
                if had_manifest:
                    shutil.copy2(MANIFEST_PATH, backup_dir / "manifest.json")
                had_provenance = PROVENANCE_PATH.exists()
                if had_provenance:
                    shutil.copy2(PROVENANCE_PATH, backup_dir / "AUDIO-PROVENANCE.md")

                def _raise_sigterm(signum, _frame):
                    raise SystemExit(128 + signum)

                prev_term_handler = signal.signal(signal.SIGTERM, _raise_sigterm)
                try:
                    for cue_id in owned_ids:
                        tmp_target = OUT_DIR / f".{cue_id}.ogg.tmp.{os.getpid()}"
                        shutil.copy2(stage_dir / f"{cue_id}.ogg", tmp_target)
                        os.replace(tmp_target, OUT_DIR / f"{cue_id}.ogg")

                    tmp_manifest = OUT_DIR / f".manifest.json.tmp.{os.getpid()}"
                    tmp_manifest.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
                    os.replace(tmp_manifest, MANIFEST_PATH)

                    _write_provenance(manifest, owned_ids)

                    # Verify installed owned cues match staged digests before releasing lock
                    for c in cues_meta:
                        if c.get("id") in owned_ids:
                            installed = OUT_DIR / str(c["file"])
                            if hashlib.sha256(installed.read_bytes()).hexdigest() != c["sha256"]:
                                raise AssertionError(f"Installed digest mismatch for {c['file']}")
                    verify_script = Path(__file__).with_name("verify_audio_bank.py")
                    if verify and verify_script.exists() and OUT_DIR.resolve() == (ROOT_DIR / "public" / "audio").resolve():
                        subprocess.run([sys.executable, str(verify_script)], check=True)
                except BaseException:
                    signal.signal(signal.SIGTERM, signal.SIG_IGN)
                    prev_int = signal.signal(signal.SIGINT, signal.SIG_IGN)
                    try:
                        for cue_id in owned_ids:
                            tmp_target = OUT_DIR / f".{cue_id}.ogg.tmp.{os.getpid()}"
                            if tmp_target.exists():
                                tmp_target.unlink()
                            live_ogg = OUT_DIR / f"{cue_id}.ogg"
                            if cue_id in backed_up_cues:
                                shutil.copy2(backup_dir / f"{cue_id}.ogg", live_ogg)
                            elif live_ogg.exists():
                                live_ogg.unlink()
                        tmp_manifest = OUT_DIR / f".manifest.json.tmp.{os.getpid()}"
                        if tmp_manifest.exists():
                            tmp_manifest.unlink()
                        if had_manifest:
                            shutil.copy2(backup_dir / "manifest.json", MANIFEST_PATH)
                        elif MANIFEST_PATH.exists():
                            MANIFEST_PATH.unlink()
                        if had_provenance:
                            shutil.copy2(backup_dir / "AUDIO-PROVENANCE.md", PROVENANCE_PATH)
                        elif PROVENANCE_PATH.exists():
                            PROVENANCE_PATH.unlink()
                    finally:
                        signal.signal(signal.SIGINT, prev_int)
                    raise
                finally:
                    signal.signal(signal.SIGTERM, prev_term_handler)
            finally:
                fcntl.flock(lock_fh.fileno(), fcntl.LOCK_UN)
    return manifest


if __name__ == "__main__":
    result = build_all(verify=True)
    print(
        f"Built {len(result['cues'])} Opus v2 cues | totalBytes={result['totalBytes']} "
        f"| maxPeakDbfs={result['maxPeakDbfs']} | maxTruePeakDbtp={result['maxTruePeakDbtp']}"
    )
