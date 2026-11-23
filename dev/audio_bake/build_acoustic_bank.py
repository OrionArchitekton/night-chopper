#!/usr/bin/env python3
"""Deterministic first-party CC0 acoustic sample bank generator for Night Chopper.

Synthesizes 15 physical-model WAV cues with numpy + wave, shapes and normalizes
them with sox (-D, zero random dither), and encodes deterministic Opus .ogg files
with ffmpeg (-fflags +bitexact -c:a libopus) into public/audio/.

Also validates every generated .ogg via ffmpeg astats (Peak level dB < -0.8 dBFS)
and ffprobe, and emits public/audio/manifest.json without any "key" fields.
"""

from __future__ import annotations

import hashlib
import json
import math
import os
import re
import subprocess
import tempfile
import wave
from pathlib import Path
from typing import Callable

import numpy as np

SAMPLE_RATE = 48000
MAX_TOTAL_BYTES = int(1.6 * 1024 * 1024)
MAX_PEAK_DBFS = -0.8

ROOT_DIR = Path(__file__).resolve().parents[2]
OUT_DIR = ROOT_DIR / "public" / "audio"
MANIFEST_PATH = OUT_DIR / "manifest.json"


def _one_pole_lowpass(x: np.ndarray, cutoff_hz: float, sr: int = SAMPLE_RATE) -> np.ndarray:
    alpha = math.exp(-2.0 * math.pi * min(cutoff_hz, sr * 0.45) / sr)
    b = 1.0 - alpha
    y = np.empty_like(x, dtype=np.float64)
    prev = 0.0
    for i in range(len(x)):
        prev = b * float(x[i]) + alpha * prev
        y[i] = prev
    return y


def _seamless_noise(length: int, rng: np.random.Generator, color: str = "pink") -> np.ndarray:
    """Generate deterministic zero-mean seamless noise via FFT spectral shaping."""
    freqs = np.fft.rfftfreq(length, d=1.0 / SAMPLE_RATE)
    phases = rng.uniform(0.0, 2.0 * math.pi, size=len(freqs))
    mag = np.ones_like(freqs)
    safe_f = np.maximum(freqs, 18.0)
    if color == "pink":
        mag = 1.0 / np.sqrt(safe_f / 100.0)
    elif color == "brown":
        mag = 1.0 / (safe_f / 60.0)
    elif color == "band":
        mag = np.exp(-0.5 * ((np.log2(safe_f / 900.0)) / 1.4) ** 2)
    mag[0] = 0.0
    spec = mag * np.exp(1j * phases)
    sig = np.fft.irfft(spec, n=length)
    peak = np.max(np.abs(sig)) or 1.0
    return sig / peak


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
    peak = np.max(np.abs(sig)) or 1.0
    return sig / peak


def _smooth_fade(sig: np.ndarray, fade_in_ms: float, fade_out_ms: float) -> np.ndarray:
    out = sig.copy()
    n_in = min(len(out) // 2, int(SAMPLE_RATE * fade_in_ms * 0.001))
    n_out = min(len(out) // 2, int(SAMPLE_RATE * fade_out_ms * 0.001))
    if n_in > 0:
        env_in = np.sin(np.linspace(0.0, math.pi * 0.5, n_in)) ** 2
        if out.ndim == 2:
            out[:n_in] *= env_in[:, None]
        else:
            out[:n_in] *= env_in
    if n_out > 0:
        env_out = np.cos(np.linspace(0.0, math.pi * 0.5, n_out)) ** 2
        if out.ndim == 2:
            out[-n_out:] *= env_out[:, None]
        else:
            out[-n_out:] *= env_out
    return out


def _crossfade_loop(sig: np.ndarray, fade_samples: int = 2400) -> np.ndarray:
    """Apply equal-power loop seam smoothing for stereo or mono arrays."""
    out = sig.copy()
    n = min(fade_samples, len(out) // 6)
    if n < 16:
        return out
    t = np.linspace(0.0, 1.0, n)
    w_a = np.cos(t * math.pi * 0.5)
    w_b = np.sin(t * math.pi * 0.5)
    head = out[:n].copy()
    tail = out[-n:].copy()
    blended = head * (w_b[:, None] if out.ndim == 2 else w_b) + tail * (
        w_a[:, None] if out.ndim == 2 else w_a
    )
    out[:n] = blended
    out[-n:] = blended
    return out


def _synth_rotor_main_loop() -> tuple[np.ndarray, bool, int]:
    dur = 4.0
    n = int(SAMPLE_RATE * dur)
    t = np.arange(n) / SAMPLE_RATE
    rng = np.random.default_rng(1001)

    # 16.25 Hz blade-passage rate -> exactly 65 cycles in 4.0s
    blade_hz = 16.25
    phase = (t * blade_hz) % 1.0
    # Asymmetric 4-blade impulse envelope + sub-fundamental pressure wave
    blade_pulse = np.exp(-((phase - 0.16) / 0.13) ** 2) + 0.35 * np.exp(-((phase - 0.42) / 0.19) ** 2)
    blade_mod = 0.55 + 0.45 * np.sin(2.0 * math.pi * (2.0 / dur) * t)
    sub_thump = (
        0.58 * np.sin(2.0 * math.pi * blade_hz * 2.0 * t)
        + 0.42 * np.sin(2.0 * math.pi * blade_hz * 4.0 * t + 0.4)
        + 0.22 * np.sin(2.0 * math.pi * blade_hz * 1.0 * t)
    )
    slap_core = np.tanh((sub_thump * (0.42 + 0.72 * blade_pulse)) * 1.35)

    # BVI aerodynamic slap bursts (220-1900 Hz) gated by blade pulse
    air_l = _band_noise_fft(n, rng, 150.0, 1750.0, roll=2.2)
    air_r = _band_noise_fft(n, rng, 160.0, 1850.0, roll=2.2)
    whip_l = _band_noise_fft(n, rng, 650.0, 2600.0, roll=2.5)
    whip_r = _band_noise_fft(n, rng, 680.0, 2650.0, roll=2.5)

    l = slap_core * 0.58 + air_l * (0.24 + 0.36 * blade_pulse * blade_mod) + whip_l * (0.22 * blade_pulse**1.8)
    r = slap_core * 0.58 + air_r * (0.24 + 0.36 * blade_pulse * (1.1 - 0.2 * blade_mod)) + whip_r * (0.22 * blade_pulse**1.8)
    stereo = np.stack([l, r], axis=1)
    return _crossfade_loop(stereo, 1920), True, 144


def _synth_rotor_turbine_loop() -> tuple[np.ndarray, bool, int]:
    dur = 3.5
    n = int(SAMPLE_RATE * dur)
    t = np.arange(n) / SAMPLE_RATE
    rng = np.random.default_rng(1002)

    # Exact integer cycles in 3.5s
    f0 = 204.0  # 714 cycles
    f1 = 408.0  # 1428 cycles
    f2 = 1224.0  # 4284 cycles
    f3 = 2448.0  # 8568 cycles
    flutter = 1.0 + 0.008 * np.sin(2.0 * math.pi * (4.0 / dur) * t)

    core = (
        0.38 * np.sin(2.0 * math.pi * f0 * t * flutter)
        + 0.24 * np.sin(2.0 * math.pi * f1 * t + 0.3)
        + 0.14 * np.sin(2.0 * math.pi * f2 * t + 0.9)
        + 0.09 * np.sin(2.0 * math.pi * f3 * t + 1.4)
    )
    wash_l = _band_noise_fft(n, rng, 120.0, 2200.0, roll=2.0)
    wash_r = _band_noise_fft(n, rng, 130.0, 2250.0, roll=2.0)
    hiss_l = _band_noise_fft(n, rng, 1600.0, 5200.0, roll=2.2)
    hiss_r = _band_noise_fft(n, rng, 1650.0, 5250.0, roll=2.2)

    breathe = 0.9 + 0.1 * np.sin(2.0 * math.pi * (2.0 / dur) * t)
    l = core * 0.42 + wash_l * 0.46 * breathe + hiss_l * 0.18
    r = core * 0.42 + wash_r * 0.46 * breathe + hiss_r * 0.18
    return _crossfade_loop(np.stack([l, r], axis=1), 1920), True, 128


def _synth_prop_engine_loop() -> tuple[np.ndarray, bool, int]:
    dur = 3.2
    n = int(SAMPLE_RATE * dur)
    t = np.arange(n) / SAMPLE_RATE
    rng = np.random.default_rng(1003)

    # Exact integer cycles in 3.2s: 55 Hz * 3.2 = 176 cycles
    f_prop = 55.0
    beat = 0.5 + 0.5 * np.sin(2.0 * math.pi * (2.0 / dur) * t)
    growl = (
        0.48 * np.sin(2.0 * math.pi * f_prop * t)
        + 0.34 * np.sin(2.0 * math.pi * (f_prop * 2.0) * t + 0.4 * beat)
        + 0.22 * np.sin(2.0 * math.pi * (f_prop * 3.0) * t + 0.8)
        + 0.14 * np.sin(2.0 * math.pi * (f_prop * 4.0) * t)
    )
    growl = np.tanh(growl * 1.4)
    slip_l = _band_noise_fft(n, rng, 180.0, 2800.0, roll=2.0)
    slip_r = _band_noise_fft(n, rng, 185.0, 2900.0, roll=2.0)
    l = growl * 0.6 + slip_l * 0.35
    r = growl * 0.6 + slip_r * 0.35
    return _crossfade_loop(np.stack([l, r], axis=1), 1920), True, 128


def _synth_rain_ambience_loop() -> tuple[np.ndarray, bool, int]:
    dur = 6.0
    n = int(SAMPLE_RATE * dur)
    t = np.arange(n) / SAMPLE_RATE
    rng = np.random.default_rng(1004)

    wind_l = _band_noise_fft(n, rng, 55.0, 420.0, roll=2.4)
    wind_r = _band_noise_fft(n, rng, 55.0, 420.0, roll=2.4)
    swirl = 0.8 + 0.2 * np.sin(2.0 * math.pi * (1.0 / dur) * t)

    # High-density raindrop sheen + discrete resonant water droplets
    sheen_l = _band_noise_fft(n, rng, 1200.0, 6800.0, roll=2.0)
    sheen_r = _band_noise_fft(n, rng, 1250.0, 7000.0, roll=2.0)
    drops_l = np.zeros(n, dtype=np.float64)
    drops_r = np.zeros(n, dtype=np.float64)
    drop_count = 560
    drop_times = rng.integers(0, n, size=drop_count)
    for idx in drop_times:
        d_len = int(rng.integers(140, 420))
        freq = float(rng.uniform(1400.0, 5200.0))
        amp = float(rng.uniform(0.15, 0.55))
        pan = float(rng.uniform(0.15, 0.85))
        dt = np.arange(d_len) / SAMPLE_RATE
        burst = amp * np.exp(-dt * rng.uniform(55.0, 140.0)) * np.sin(2.0 * math.pi * freq * dt)
        idxs = (idx + np.arange(d_len)) % n
        drops_l[idxs] += burst * (1.0 - pan * 0.5)
        drops_r[idxs] += burst * (0.5 + pan * 0.5)

    l = wind_l * 0.45 * swirl + sheen_l * 0.34 + drops_l * 0.28
    r = wind_r * 0.45 * (1.6 - 0.6 * swirl) + sheen_r * 0.34 + drops_r * 0.28
    return _crossfade_loop(np.stack([l, r], axis=1), 2400), True, 144


def _synth_cannon_shot() -> tuple[np.ndarray, bool, int]:
    dur = 0.24
    n = int(SAMPLE_RATE * dur)
    t = np.arange(n) / SAMPLE_RATE
    rng = np.random.default_rng(1005)

    # Pitch drop transient + bolt click + supersonic crack
    freq_sweep = 420.0 * np.exp(-t * 48.0) + 64.0
    phase = 2.0 * math.pi * np.cumsum(freq_sweep) / SAMPLE_RATE
    punch = np.sin(phase) * np.exp(-t * 28.0)
    bolt = (
        0.55 * np.sin(2.0 * math.pi * 1640.0 * t) + 0.35 * np.sin(2.0 * math.pi * 3180.0 * t)
    ) * np.exp(-t * 95.0)
    blast_l = _band_noise_fft(n, rng, 280.0, 5200.0, roll=2.0) * np.exp(-t * 24.0)
    blast_r = _band_noise_fft(n, rng, 290.0, 5100.0, roll=2.0) * np.exp(-t * 24.0)

    crack = np.tanh((punch * 1.45 + blast_l * 0.9) * 1.6)
    l = crack * 0.68 + bolt * 0.32 + blast_l * 0.28
    r = np.tanh((punch * 1.45 + blast_r * 0.9) * 1.6) * 0.68 + bolt * 0.32 + blast_r * 0.28
    return _smooth_fade(np.stack([l, r], axis=1), 0.5, 18.0), False, 112


def _synth_missile_launch() -> tuple[np.ndarray, bool, int]:
    dur = 0.70
    n = int(SAMPLE_RATE * dur)
    t = np.arange(n) / SAMPLE_RATE
    rng = np.random.default_rng(1006)

    # Tube ignition thump + sweeping rocket thrust plume
    ign_freq = 175.0 * np.exp(-t * 16.0) + 46.0
    ign_phase = 2.0 * math.pi * np.cumsum(ign_freq) / SAMPLE_RATE
    ign = np.sin(ign_phase) * np.exp(-t * 14.0)

    low_roar = _band_noise_fft(n, rng, 120.0, 900.0, roll=2.0)
    mid_whoosh = _band_noise_fft(n, rng, 650.0, 3400.0, roll=2.2)
    air_sizzle = _band_noise_fft(n, rng, 2100.0, 6200.0, roll=2.0)

    whoosh_env = (1.0 - np.exp(-t * 45.0)) * np.exp(-np.maximum(0.0, t - 0.09) * 3.8)
    sizzle_env = (1.0 - np.exp(-t * 32.0)) * np.exp(-np.maximum(0.0, t - 0.12) * 5.2)
    flutter = 0.85 + 0.15 * np.sin(2.0 * math.pi * 38.0 * t)

    l = ign * 0.52 + (low_roar * 0.45 + mid_whoosh * 0.62) * whoosh_env * flutter + air_sizzle * 0.30 * sizzle_env
    r = ign * 0.52 + (low_roar * 0.45 + np.roll(mid_whoosh, 140) * 0.62) * whoosh_env * flutter + np.roll(air_sizzle, 90) * 0.30 * sizzle_env
    return _smooth_fade(np.stack([l, r], axis=1), 2.0, 45.0), False, 112


def _synth_explosion_sub() -> tuple[np.ndarray, bool, int]:
    dur = 1.05
    n = int(SAMPLE_RATE * dur)
    t = np.arange(n) / SAMPLE_RATE
    rng = np.random.default_rng(1007)

    # Fast transient shockwave + deep descending sub bass + dark rumble
    sub_freq = 115.0 * np.exp(-t * 11.0) + 25.0
    sub_phase = 2.0 * math.pi * np.cumsum(sub_freq) / SAMPLE_RATE
    sub = np.sin(sub_phase) * np.exp(-t * 3.2) + 0.35 * np.sin(sub_phase * 2.0) * np.exp(-t * 6.5)

    snap = _band_noise_fft(n, rng, 350.0, 4800.0, roll=1.8) * np.exp(-t * 34.0)
    fireball_l = _band_noise_fft(n, rng, 55.0, 620.0, roll=2.5) * np.exp(-t * 3.0)
    fireball_r = _band_noise_fft(n, rng, 55.0, 620.0, roll=2.5) * np.exp(-t * 3.0)
    debris_l = _band_noise_fft(n, rng, 280.0, 1800.0, roll=2.2) * np.exp(-t * 5.8)
    debris_r = _band_noise_fft(n, rng, 290.0, 1850.0, roll=2.2) * np.exp(-t * 5.8)

    l = np.tanh((sub * 0.85 + snap * 0.72 + fireball_l * 0.65 + debris_l * 0.36) * 1.15)
    r = np.tanh((sub * 0.85 + snap * 0.72 + fireball_r * 0.65 + debris_r * 0.36) * 1.15)
    return _smooth_fade(np.stack([l, r], axis=1), 1.0, 80.0), False, 128


def _synth_water_splash() -> tuple[np.ndarray, bool, int]:
    dur = 0.80
    n = int(SAMPLE_RATE * dur)
    t = np.arange(n) / SAMPLE_RATE
    rng = np.random.default_rng(1008)

    # Hydrodynamic thump + wide spray plume + foam bubble decay
    plume_thump = np.sin(2.0 * math.pi * (145.0 * np.exp(-t * 14.0) + 42.0) * t) * np.exp(-t * 15.0)
    spray_l = _band_noise_fft(n, rng, 420.0, 4200.0, roll=2.0) * (1.0 - np.exp(-t * 50.0)) * np.exp(-t * 4.5)
    spray_r = _band_noise_fft(n, rng, 450.0, 4300.0, roll=2.0) * (1.0 - np.exp(-t * 50.0)) * np.exp(-t * 4.5)

    bubbles_l = np.zeros(n, dtype=np.float64)
    bubbles_r = np.zeros(n, dtype=np.float64)
    for _ in range(95):
        pos = int(rng.integers(int(0.03 * SAMPLE_RATE), n - 400))
        b_len = int(rng.integers(180, 500))
        f_start = float(rng.uniform(480.0, 1750.0))
        bt = np.arange(b_len) / SAMPLE_RATE
        # Upward bubble pitch chirp characteristic of water entrainment
        b_freq = f_start * (1.0 + bt * 18.0)
        b_sig = np.sin(2.0 * math.pi * b_freq * bt) * np.exp(-bt * 45.0) * float(rng.uniform(0.1, 0.35))
        pan = float(rng.uniform(0.0, 1.0))
        bubbles_l[pos : pos + b_len] += b_sig * (1.0 - 0.5 * pan)
        bubbles_r[pos : pos + b_len] += b_sig * (0.5 + 0.5 * pan)

    l = plume_thump * 0.48 + spray_l * 0.62 + bubbles_l * 0.45
    r = plume_thump * 0.48 + spray_r * 0.62 + bubbles_r * 0.45
    return _smooth_fade(np.stack([l, r], axis=1), 1.5, 60.0), False, 112


def _synth_winch_hoist() -> tuple[np.ndarray, bool, int]:
    dur = 2.5
    n = int(SAMPLE_RATE * dur)
    t = np.arange(n) / SAMPLE_RATE
    rng = np.random.default_rng(1009)

    # Electric hoist drum hum + 8 Hz ratchet pawl ticks (20 exact cycles in 2.5s)
    hum = (
        0.42 * np.sin(2.0 * math.pi * 164.0 * t)
        + 0.25 * np.sin(2.0 * math.pi * 328.0 * t + 0.2)
        + 0.14 * np.sin(2.0 * math.pi * 492.0 * t + 0.6)
    )
    click_phase = (t * 8.0) % 1.0
    click_env = np.exp(-click_phase * 58.0)
    click_tone = click_env * (
        0.55 * np.sin(2.0 * math.pi * 1120.0 * t) + 0.35 * np.sin(2.0 * math.pi * 2240.0 * t)
    )
    whir_l = _band_noise_fft(n, rng, 340.0, 1900.0, roll=2.0) * 0.22
    whir_r = _band_noise_fft(n, rng, 360.0, 1950.0, roll=2.0) * 0.22

    l = hum * 0.48 + click_tone * 0.34 + whir_l
    r = hum * 0.48 + click_tone * 0.30 + whir_r
    return _crossfade_loop(np.stack([l, r], axis=1), 1600), True, 128


def _synth_cabin_board() -> tuple[np.ndarray, bool, int]:
    dur = 0.45
    n = int(SAMPLE_RATE * dur)
    t = np.arange(n) / SAMPLE_RATE

    # Dual mechanical harness latch clicks at 0ms and 44ms
    latch_a = (np.sin(2.0 * math.pi * 2150.0 * t) + 0.6 * np.sin(2.0 * math.pi * 4300.0 * t)) * np.exp(-t * 130.0)
    t_b = np.maximum(0.0, t - 0.044)
    mask_b = (t >= 0.044).astype(np.float64)
    latch_b = mask_b * (np.sin(2.0 * math.pi * 2680.0 * t_b) + 0.5 * np.sin(2.0 * math.pi * 5120.0 * t_b)) * np.exp(-t_b * 150.0)

    # Warm confirmation chime D5 -> A5
    t_c1 = np.maximum(0.0, t - 0.065)
    m_c1 = (t >= 0.065).astype(np.float64)
    c1 = m_c1 * (np.sin(2.0 * math.pi * 587.33 * t_c1) + 0.22 * np.sin(2.0 * math.pi * 1174.66 * t_c1)) * np.exp(-t_c1 * 12.0)

    t_c2 = np.maximum(0.0, t - 0.145)
    m_c2 = (t >= 0.145).astype(np.float64)
    c2 = m_c2 * (np.sin(2.0 * math.pi * 880.0 * t_c2) + 0.22 * np.sin(2.0 * math.pi * 1760.0 * t_c2)) * np.exp(-t_c2 * 9.5)

    l = latch_a * 0.42 + latch_b * 0.48 + c1 * 0.42 + c2 * 0.45
    r = latch_a * 0.38 + latch_b * 0.52 + c1 * 0.36 + c2 * 0.50
    return _smooth_fade(np.stack([l, r], axis=1), 0.5, 25.0), False, 112


def _synth_offload_chime() -> tuple[np.ndarray, bool, int]:
    dur = 0.85
    n = int(SAMPLE_RATE * dur)
    t = np.arange(n) / SAMPLE_RATE

    # Touchdown pulse + ascending SAR extraction triad D5 - A5 - D6
    thud = np.sin(2.0 * math.pi * (86.0 * np.exp(-t * 14.0) + 40.0) * t) * np.exp(-t * 12.0)
    notes = [(0.04, 587.33, -0.25), (0.13, 880.00, 0.0), (0.23, 1174.66, 0.25)]
    l = thud * 0.35
    r = thud * 0.35
    for start, freq, pan in notes:
        tn = np.maximum(0.0, t - start)
        m = (t >= start).astype(np.float64)
        tone = m * (
            np.sin(2.0 * math.pi * freq * tn)
            + 0.28 * np.sin(2.0 * math.pi * freq * 2.0 * tn) * np.exp(-tn * 8.0)
            + 0.12 * np.sin(2.0 * math.pi * freq * 3.0 * tn) * np.exp(-tn * 14.0)
        ) * (1.0 - np.exp(-tn * 120.0)) * np.exp(-tn * 4.8)
        gl = math.cos((pan + 1.0) * math.pi * 0.25)
        gr = math.sin((pan + 1.0) * math.pi * 0.25)
        l += tone * 0.48 * gl
        r += tone * 0.48 * gr
    return _smooth_fade(np.stack([l, r], axis=1), 1.0, 50.0), False, 112


def _synth_radio_squelch() -> tuple[np.ndarray, bool, int]:
    dur = 0.20
    n = int(SAMPLE_RATE * dur)
    t = np.arange(n) / SAMPLE_RATE
    rng = np.random.default_rng(1012)

    vhf_l = _band_noise_fft(n, rng, 650.0, 2900.0, roll=3.0)
    vhf_r = _band_noise_fft(n, rng, 670.0, 2920.0, roll=3.0)
    ptt_open = np.sin(2.0 * math.pi * 1850.0 * t) * np.exp(-t * 140.0)
    t_close = np.maximum(0.0, t - 0.135)
    ptt_close = (t >= 0.135).astype(np.float64) * np.sin(2.0 * math.pi * 1420.0 * t_close) * np.exp(-t_close * 95.0)
    gate = (1.0 - np.exp(-t * 160.0)) * np.where(t < 0.145, 1.0, np.exp(-(t - 0.145) * 45.0))

    l = np.tanh((vhf_l * 0.72 * gate + ptt_open * 0.55 + ptt_close * 0.45) * 1.4)
    r = np.tanh((vhf_r * 0.72 * gate + ptt_open * 0.55 + ptt_close * 0.45) * 1.4)
    return _smooth_fade(np.stack([l, r], axis=1), 0.5, 15.0), False, 96


def _synth_sam_lock_alert() -> tuple[np.ndarray, bool, int]:
    dur = 0.30
    n = int(SAMPLE_RATE * dur)
    t = np.arange(n) / SAMPLE_RATE

    def pulse(start: float, f1: float, f2: float) -> np.ndarray:
        tp = np.maximum(0.0, t - start)
        m = ((t >= start) & (t < start + 0.085)).astype(np.float64)
        env = (1.0 - np.exp(-tp * 220.0)) * np.exp(-np.maximum(0.0, tp - 0.045) * 55.0)
        return m * env * (0.65 * np.sin(2.0 * math.pi * f1 * tp) + 0.35 * np.sin(2.0 * math.pi * f2 * tp))

    sig = pulse(0.005, 1320.0, 1980.0) + pulse(0.115, 1480.0, 2220.0)
    l = sig * 0.85
    r = np.roll(sig, 18) * 0.85
    return _smooth_fade(np.stack([l, r], axis=1), 1.0, 18.0), False, 112


def _synth_blackout_surge() -> tuple[np.ndarray, bool, int]:
    dur = 0.75
    n = int(SAMPLE_RATE * dur)
    t = np.arange(n) / SAMPLE_RATE
    rng = np.random.default_rng(1014)

    # Breaker arc snap + heavy 60/120/180Hz transformer power-down sweep
    arc = _band_noise_fft(n, rng, 1100.0, 5600.0, roll=2.2) * np.exp(-t * 36.0)
    f_hum = 120.0 * np.exp(-t * 2.1) + 24.0
    p_hum = 2.0 * math.pi * np.cumsum(f_hum) / SAMPLE_RATE
    hum = np.tanh(
        (
            0.55 * np.sin(p_hum * 0.5)
            + 0.45 * np.sin(p_hum)
            + 0.32 * np.sin(p_hum * 1.5)
            + 0.22 * np.sin(p_hum * 2.5)
        )
        * 1.6
    ) * np.exp(-t * 3.1)

    sparkle = _band_noise_fft(n, rng, 420.0, 2400.0, roll=2.0) * np.exp(-t * 6.5) * 0.25
    l = hum * 0.65 + arc * 0.52 + sparkle
    r = hum * 0.65 + np.roll(arc, 45) * 0.52 + np.roll(sparkle, 30)
    return _smooth_fade(np.stack([l, r], axis=1), 1.0, 55.0), False, 112


def _synth_boss_horn() -> tuple[np.ndarray, bool, int]:
    dur = 1.20
    n = int(SAMPLE_RATE * dur)
    t = np.arange(n) / SAMPLE_RATE

    # Heavy industrial dual foghorn (C2 65.4Hz + G2 98Hz + detuned 68.2Hz)
    env = (1.0 - np.exp(-t * 14.0)) * np.exp(-np.maximum(0.0, t - 0.55) * 3.4)
    freqs = [65.41, 68.10, 98.00, 130.81]
    weights = [0.46, 0.36, 0.32, 0.22]
    horn = np.zeros(n, dtype=np.float64)
    for f, w in zip(freqs, weights):
        # Rich saw-brass harmonic stack up to 6th harmonic
        for h in range(1, 7):
            horn += (w / (h**1.15)) * np.sin(2.0 * math.pi * (f * h) * t + h * 0.2)
    horn = np.tanh(horn * 1.5) * env
    horn = _one_pole_lowpass(horn, 780.0)
    l = horn * 0.82
    r = np.roll(horn, 110) * 0.82
    return _smooth_fade(np.stack([l, r], axis=1), 8.0, 80.0), False, 128


CUE_SPECS: list[tuple[str, Callable[[], tuple[np.ndarray, bool, int]], list[str]]] = [
    ("rotor_main_loop", _synth_rotor_main_loop, ["highpass", "22", "equalizer", "520", "1.2q", "-6"]),
    ("rotor_turbine_loop", _synth_rotor_turbine_loop, ["highpass", "60", "equalizer", "520", "1.2q", "-5"]),
    ("prop_engine_loop", _synth_prop_engine_loop, ["highpass", "38", "equalizer", "520", "1.2q", "-5"]),
    ("rain_ambience_loop", _synth_rain_ambience_loop, ["highpass", "45", "equalizer", "520", "1.1q", "-8"]),
    ("cannon_shot", _synth_cannon_shot, ["highpass", "45", "reverb", "18", "45", "65"]),
    ("missile_launch", _synth_missile_launch, ["highpass", "36", "reverb", "24", "50", "70"]),
    ("explosion_sub", _synth_explosion_sub, ["highpass", "24", "reverb", "28", "55", "75"]),
    ("water_splash", _synth_water_splash, ["highpass", "38", "reverb", "26", "50", "72"]),
    ("winch_hoist", _synth_winch_hoist, ["highpass", "75", "equalizer", "520", "1.2q", "-4"]),
    ("cabin_board", _synth_cabin_board, ["highpass", "120", "reverb", "16", "40", "65"]),
    ("offload_chime", _synth_offload_chime, ["highpass", "40", "reverb", "28", "50", "78"]),
    ("radio_squelch", _synth_radio_squelch, ["highpass", "420", "lowpass", "3200"]),
    ("sam_lock_alert", _synth_sam_lock_alert, ["highpass", "500"]),
    ("blackout_surge", _synth_blackout_surge, ["highpass", "22", "reverb", "24", "50", "72"]),
    ("boss_horn", _synth_boss_horn, ["highpass", "28", "reverb", "36", "58", "80"]),
]


def _write_wav(path: Path, samples: np.ndarray) -> None:
    arr = np.asarray(samples, dtype=np.float64)
    if arr.ndim == 1:
        arr = arr[:, None]
    peak = float(np.max(np.abs(arr))) or 1.0
    # Leave ~7.5 dB headroom so downstream sox filters/reverb never clip internally.
    arr = arr * (0.42 / peak)
    pcm = np.round(arr * 32767.0).astype("<i2")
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
    if not peak_matches:
        raise RuntimeError(f"Unable to parse Peak level dB from ffmpeg astats for {ogg_path}")
    peak_db = max(float(v) for v in peak_matches)
    rms_db = max(float(v) for v in rms_matches) if rms_matches else -99.0
    return peak_db, rms_db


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
    raw_wav: Path, shaped_wav: Path, ogg_path: Path, sox_effects: list[str], bitrate_kbps: int
) -> tuple[float, float]:
    target_db = -2.4
    for _ in range(4):
        subprocess.run(
            ["sox", "-D", str(raw_wav), str(shaped_wav), *sox_effects, "gain", "-n", f"{target_db:.2f}"],
            check=True,
        )
        subprocess.run(
            [
                "ffmpeg",
                "-y",
                "-v",
                "error",
                "-i",
                str(shaped_wav),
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
        if peak_db < -1.1:
            return peak_db, rms_db
        target_db -= (peak_db - (-2.0)) + 0.4
    raise RuntimeError(f"Failed to constrain peak below -1.1 dBFS for {ogg_path.name}: {peak_db:.3f} dBFS")


def build_all() -> dict:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    for existing in OUT_DIR.glob("*.ogg"):
        existing.unlink()

    cues_meta = []
    total_bytes = 0
    max_peak_dbfs = -120.0

    with tempfile.TemporaryDirectory() as tmp_str:
        tmp_dir = Path(tmp_str)
        for cue_id, synth_fn, sox_effects in CUE_SPECS:
            samples, is_loop, bitrate_kbps = synth_fn()
            raw_wav = tmp_dir / f"{cue_id}_raw.wav"
            shaped_wav = tmp_dir / f"{cue_id}_shaped.wav"
            ogg_path = OUT_DIR / f"{cue_id}.ogg"

            _write_wav(raw_wav, samples)
            peak_db, rms_db = _encode_with_safe_headroom(
                raw_wav, shaped_wav, ogg_path, sox_effects, bitrate_kbps
            )
            if peak_db >= MAX_PEAK_DBFS:
                raise AssertionError(f"{cue_id}.ogg peak {peak_db:.3f} dBFS exceeds {MAX_PEAK_DBFS} dBFS")

            dur_sec, channels = _probe_ogg(ogg_path)
            raw_bytes = ogg_path.read_bytes()
            byte_len = len(raw_bytes)
            sha256 = hashlib.sha256(raw_bytes).hexdigest()

            total_bytes += byte_len
            max_peak_dbfs = max(max_peak_dbfs, peak_db)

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
                    "rmsDbfs": round(rms_db, 3),
                    "sha256": sha256,
                }
            )

    if total_bytes > MAX_TOTAL_BYTES:
        raise AssertionError(f"Total Opus payload {total_bytes} exceeds cap {MAX_TOTAL_BYTES} bytes")

    manifest = {
        "schemaVersion": 1,
        "license": "CC0-1.0",
        "generator": "dev/audio_bake/build_acoustic_bank.py",
        "sampleRate": SAMPLE_RATE,
        "codec": "libopus",
        "totalBytes": total_bytes,
        "maxPeakDbfs": round(max_peak_dbfs, 3),
        "cues": cues_meta,
    }
    MANIFEST_PATH.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    return manifest


if __name__ == "__main__":
    result = build_all()
    print(
        f"Built {len(result['cues'])} Opus cues | totalBytes={result['totalBytes']} "
        f"| maxPeakDbfs={result['maxPeakDbfs']}"
    )
