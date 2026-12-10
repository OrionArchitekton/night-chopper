#!/usr/bin/env python3
"""Deterministic VHF Radio Dispatch Pack Generator for Night Chopper (SND-027).

Default fast deterministic build (`--mode vhf-formant`, < 3s, zero GPU contention) synthesizes
16 terse NATO-brevity VHF aviation dispatch clips using syllable-prosody Rosenberg glottal
pulses + 3-formant vocal-tract resonators + unvoiced sibilant bursts + 380-2950 Hz VHF
bandpass + transistor saturation + PTT squelch open/close framing (`CC0-1.0`,
`containsSyntheticMedia: true`).

Also supports `--mode chatterbox` when dedicated GPU VRAM is free to render via locally cached
MIT `chatterbox-tts 0.1.7` (retaining Resemble `PerthNet Implicit` watermark).
"""

from __future__ import annotations

import argparse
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

import numpy as np

os.environ.setdefault("HF_HUB_OFFLINE", "1")
os.environ.setdefault("TRANSFORMERS_OFFLINE", "1")

SAMPLE_RATE = 48000
MAX_RADIO_BYTES = 240 * 1024
MAX_TRUE_PEAK_DBTP = -1.5

ROOT_DIR = Path(__file__).resolve().parents[2]
RADIO_DIR = ROOT_DIR / "public" / "audio" / "radio"
RADIO_MANIFEST_PATH = RADIO_DIR / "manifest.json"
PROVENANCE_PATH = ROOT_DIR / "public" / "licenses" / "AUDIO-PROVENANCE.md"

RADIO_SPECS = [
    ("rad_cabin_full", "critical", ["cabinFull"], "Cabin full. Return to base."),
    ("rad_all_aboard", "tactical", ["delivery", "offload"], "All survivors safe."),
    ("rad_radar_dark", "tactical", ["radarDestroyed", "earlyRadarSuppressed", "jammerDown"], "Radar dark. Airspace clear."),
    ("rad_sam_spike", "critical", ["samLaunch"], "Missile launch! Break!"),
    ("rad_blackout", "critical", ["blackoutSurge"], "Grid blackout! Watch altitude."),
    ("rad_boss_inbound", "critical", ["bossIncoming"], "Heavy contact inbound!"),
    ("rad_shield_down", "critical", ["bossVulnerability"], "Target shield down! Engage!"),
    ("rad_hot_exfil", "critical", ["hotExfil", "lateMissionHotExfilUnlocked"], "Hot extraction open. Move now!"),
    ("rad_wingmate", "tactical", ["wingmateJoined", "wingmateRelay"], "Wingmate on station."),
    ("rad_farp_ready", "tactical", ["farpCaptured"], "Forward pad secured."),
    ("rad_train_alert", "critical", ["runawayTrainWarning"], "Runaway express on the viaduct!"),
    ("rad_flood_surge", "critical", ["lateMissionFloodWarning", "lateMissionFloodCrest"], "Spillway surge rising!"),
    ("rad_fireline", "critical", ["firebreakWarn"], "Fireline advancing! Drop retardant."),
    ("rad_whiteout", "critical", ["frostlineWhiteout", "whiteoutPulse"], "Whiteout squall! Instruments only."),
    ("rad_emp_warn", "critical", ["lateMissionEmpTelegraph"], "EMP charge detected!"),
    ("rad_mission_win", "tactical", ["win", "campaignVictory"], "Sector clear. Good flying."),
    ("rad_p2_joined", "tactical", ["coopJoined"], "Bluejay on wing! Niko and Kyrie, clear the skies!"),
    ("rad_p2_down", "critical", ["playerDowned"], "Wingman down! Hover over the beacon to revive!"),
    ("rad_p2_revived", "tactical", ["playerRevived"], "Awesome save! Both choppers back in action!"),
    ("rad_wingman_highfive", "tactical", ["wingmanHighFive"], "Wingman high-five! Full shields and boost!"),
    ("rad_coop_save", "tactical", ["rescueCelebration"], "Great teamwork, pilots! Crew safe on deck!"),
    ("rad_boss_finish", "tactical", ["bossDown"], "Target down! Way to fly, Sunbird and Bluejay!"),
]

VOWEL_FORMANTS = {
    "a": (730.0, 1090.0, 2440.0),
    "e": (530.0, 1840.0, 2480.0),
    "i": (390.0, 1990.0, 2550.0),
    "o": (570.0, 840.0, 2410.0),
    "u": (440.0, 1020.0, 2240.0),
}


def _resonator_fft(sig: np.ndarray, f_center: float, bw: float) -> np.ndarray:
    freqs = np.fft.rfftfreq(len(sig), d=1.0 / SAMPLE_RATE)
    gain = (bw * 0.5) / np.sqrt((freqs - f_center) ** 2 + (bw * 0.5) ** 2)
    return np.fft.irfft(np.fft.rfft(sig) * gain, n=len(sig))


def _synthesize_formant_phrase(text: str, priority: str, seed: int) -> np.ndarray:
    """Synthesize crisp aviation-radio syllable prosody + 3-formant vocal tract cadence."""
    rng = np.random.default_rng(seed)
    words = [w.strip(".,!?").lower() for w in text.split() if w.strip(".,!?")]
    syllables: list[tuple[str, bool, float]] = []
    for w in words:
        chunks = re.findall(r"[^aeiouy]*[aeiouy]+[^aeiouy]*", w) or [w]
        for ch in chunks:
            vowel = next((c for c in ch if c in VOWEL_FORMANTS), "e")
            has_sib = any(s in ch for s in ("s", "z", "sh", "c", "f", "t", "k"))
            dur = float(np.clip(0.11 + 0.014 * len(ch), 0.11, 0.21))
            syllables.append((vowel, has_sib, dur))

    gap = 0.028
    total_sec = min(1.65, sum(d + gap for _, _, d in syllables) + 0.08)
    n = int(SAMPLE_RATE * total_sec)
    out = np.zeros(n, dtype=np.float64)

    base_f0 = 152.0 if priority == "critical" else 128.0
    cursor = int(0.02 * SAMPLE_RATE)
    for idx, (vowel, has_sib, dur) in enumerate(syllables):
        s_len = min(int(dur * SAMPLE_RATE), n - cursor)
        if s_len <= 64:
            break
        ts = np.arange(s_len) / SAMPLE_RATE
        # Prosody pitch contour per syllable (urgent rise-fall on critical alerts, calm descent on tactical)
        contour = (1.10 - 0.14 * (idx / max(1, len(syllables) - 1))) * (
            1.0 + (0.08 if priority == "critical" else 0.03) * np.sin(math.pi * ts / dur)
        )
        f0 = base_f0 * contour * (1.0 + 0.008 * np.sin(2.0 * math.pi * 5.5 * ts))
        phase = (np.cumsum(f0) / SAMPLE_RATE) % 1.0
        # Rosenberg-like glottal pulse source rich in harmonics
        glottal = np.where(phase < 0.42, 0.5 * (1.0 - np.cos(math.pi * phase / 0.42)), np.cos(math.pi * (phase - 0.42) / 1.16))
        glottal -= np.mean(glottal)

        f1, f2, f3 = VOWEL_FORMANTS[vowel]
        voiced = (
            1.0 * _resonator_fft(glottal, f1, 90.0)
            + 0.72 * _resonator_fft(glottal, f2, 130.0)
            + 0.34 * _resonator_fft(glottal, f3, 190.0)
        )
        env = np.sin(np.linspace(0.0, math.pi, s_len)) ** 0.65
        seg = voiced * env
        if has_sib:
            sib_len = min(s_len // 3, int(0.038 * SAMPLE_RATE))
            sib_noise = rng.standard_normal(sib_len)
            sib = _resonator_fft(sib_noise, 2450.0, 900.0) * np.hanning(sib_len) * 0.42
            seg[:sib_len] += sib

        out[cursor : cursor + s_len] += seg
        cursor += s_len + int(gap * SAMPLE_RATE)

    peak = float(np.max(np.abs(out))) or 1.0
    return out / peak


def _vhf_condition_stereo(mono_48k: np.ndarray, seed: int, neural: bool = False) -> np.ndarray:
    rng = np.random.default_rng(seed)
    ptt_pre = int(0.032 * SAMPLE_RATE)
    ptt_post = int(0.050 * SAMPLE_RATE)
    full_len = ptt_pre + len(mono_48k) + ptt_post
    t = np.arange(full_len) / SAMPLE_RATE

    buf = np.zeros(full_len, dtype=np.float64)
    buf[ptt_pre : ptt_pre + len(mono_48k)] = mono_48k / (float(np.max(np.abs(mono_48k))) or 1.0)

    freqs = np.fft.rfftfreq(full_len, d=1.0 / SAMPLE_RATE)
    safe_f = np.maximum(freqs, 1.0)
    hp_hz = 260.0 if neural else 410.0
    lp_hz = 3800.0 if neural else 2850.0
    hp = (safe_f / hp_hz) ** 3 / np.sqrt(1.0 + (safe_f / hp_hz) ** 6)
    lp = 1.0 / np.sqrt(1.0 + (safe_f / lp_hz) ** 6)
    presence = 1.0 + (0.28 if neural else 0.48) * np.exp(-((safe_f - 1650.0) / 620.0) ** 2)
    filt_mag = hp * lp * presence
    filt_mag[0] = 0.0
    voiced = np.fft.irfft(np.fft.rfft(buf) * filt_mag, n=full_len)
    voiced /= float(np.max(np.abs(voiced))) or 1.0

    carrier_noise = np.fft.irfft(
        filt_mag * np.exp(1j * rng.uniform(0.0, 2.0 * math.pi, size=len(freqs))),
        n=full_len,
    )
    carrier_noise /= float(np.max(np.abs(carrier_noise))) or 1.0

    ptt_open = np.sin(2.0 * math.pi * 1780.0 * t) * np.exp(-t * 165.0) * (0.16 if neural else 0.26)
    t_close = np.maximum(0.0, t - (full_len - ptt_post) / SAMPLE_RATE)
    m_close = (t >= (full_len - ptt_post) / SAMPLE_RATE).astype(np.float64)
    ptt_close = m_close * np.sin(2.0 * math.pi * 1380.0 * t_close) * np.exp(-t_close * 135.0) * (0.14 if neural else 0.24)

    drive = 1.15 if neural else 1.38
    noise_lvl = 0.014 if neural else 0.036
    mixed = np.tanh((voiced * (1.28 if neural else 1.55) + carrier_noise * noise_lvl) * drive) + ptt_open + ptt_close

    fade_in = min(full_len // 4, int(0.004 * SAMPLE_RATE))
    fade_out = min(full_len // 4, int(0.018 * SAMPLE_RATE))
    mixed[:fade_in] *= np.sin(np.linspace(0.0, math.pi * 0.5, fade_in)) ** 2
    mixed[-fade_out:] *= np.cos(np.linspace(0.0, math.pi * 0.5, fade_out)) ** 2
    return np.stack([mixed, mixed], axis=1)


def _write_wav(path: Path, stereo: np.ndarray, target_db: float) -> None:
    peak = float(np.max(np.abs(stereo))) or 1.0
    scaled = stereo * ((10.0 ** (target_db / 20.0)) / peak)
    pcm = np.clip(np.round(scaled * 32767.0), -32767, 32767).astype("<i2")
    with wave.open(str(path), "wb") as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SAMPLE_RATE)
        w.writeframes(pcm.tobytes())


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


def append_radio_provenance(radio_manifest: dict) -> None:
    base_text = PROVENANCE_PATH.read_text(encoding="utf-8")
    marker = "## Optional VHF Radio Dispatch Voice Pack"
    if marker in base_text:
        base_text = base_text.split(marker)[0].rstrip() + "\n\n"
    else:
        base_text = base_text.rstrip() + "\n\n"

    persona = radio_manifest.get("voicePersona", "Mission Control synthetic persona")
    bitrate = radio_manifest.get("bitrateKbps", 18)
    section = [
        marker + " (`public/audio/radio/*.ogg`, `SND-027`)",
        "",
        f"- **License**: `{radio_manifest['license']}` (100% original first-party Night Chopper tactical brevity script; persona: `{persona}`).",
        f"- **Synthesis & Synthetic Media Disclosure**: `containsSyntheticMedia: true`, `synthesisEngine: {radio_manifest['ttsEngine']}`, `watermarkPolicy: {radio_manifest['watermark']}`. When baked with `--mode chatterbox` (`chatterbox-tts 0.1.7` MIT), Resemble **PerTh (`PerthNet Implicit`)** neural watermarking is retained intact.",
        f"- **Payload & Mastering**: `{len(radio_manifest['clips'])}` clips totaling `{radio_manifest['totalBytes']}` bytes (`<= 245,760` bytes budget), VoIP-tuned `libopus` (`48000 Hz`, `{bitrate} kbps`), `maxTruePeakDbtp = {radio_manifest['maxTruePeakDbtp']} dBTP` (`<= -1.5 dBTP`). Lazy-loaded only when Radio Voice is `on` or `brief` (`0` fetches when `off`).",
        "",
        "| Clip ID | File | Priority | Duration (s) | Bytes | True Peak (dBTP) | Caption (1:1 HUD Sync) | SHA-256 |",
        "| --- | --- | --- | ---: | ---: | ---: | --- | --- |",
    ]
    for c in radio_manifest["clips"]:
        section.append(
            f"| `{c['id']}` | `{c['file']}` | `{c['priority']}` | `{c['durationSec']:.3f}` | `{c['bytes']}` | "
            f"`{c['truePeakDbtp']:.2f}` | {c['captionText']} | `{c['sha256']}` |"
        )
    section.append("")
    PROVENANCE_PATH.parent.mkdir(parents=True, exist_ok=True)
    tmp_prov = PROVENANCE_PATH.parent / f".{PROVENANCE_PATH.name}.tmp.{os.getpid()}"
    tmp_prov.write_text(base_text + "\n".join(section), encoding="utf-8")
    os.replace(tmp_prov, PROVENANCE_PATH)


def main(argv: list[str] | None = None) -> None:
    ap = argparse.ArgumentParser(description="Build Night Chopper VHF Mission Control radio pack.")
    ap.add_argument("--mode", default="vhf-formant", choices=["vhf-formant", "chatterbox"])
    ap.add_argument("--device", default="auto", choices=["auto", "cuda", "cpu"])
    ap.add_argument("--voice-prompt", default="", help="Optional WAV/audio reference clip for zero-shot voice cloning")
    ap.add_argument("--persona", default="", help="Human-readable voice persona label for provenance")
    ap.add_argument("--bitrate", type=int, default=16, help="VoIP libopus bitrate in kbps (6..510, default 16)")
    args = ap.parse_args(argv)

    if not (6 <= args.bitrate <= 510):
        ap.error(f"--bitrate must be between 6 and 510 kbps for libopus (got {args.bitrate})")

    use_chatterbox = args.mode == "chatterbox"
    voice_prompt = args.voice_prompt.strip()
    if voice_prompt and not Path(voice_prompt).is_file():
        raise FileNotFoundError(f"Voice reference file not found: {voice_prompt}")

    tts_model = None
    if use_chatterbox:
        import torch
        from chatterbox.tts import ChatterboxTTS

        device = args.device
        if device == "auto":
            device = "cuda" if torch.cuda.is_available() else "cpu"
        torch.manual_seed(20261125)
        tts_model = ChatterboxTTS.from_pretrained(device=device)

    clips_meta = []
    total_bytes = 0
    max_tp = -120.0

    with tempfile.TemporaryDirectory() as tmp_str:
        tmp_dir = Path(tmp_str)
        stage_dir = tmp_dir / "stage"
        backup_dir = tmp_dir / "backup"
        stage_dir.mkdir(parents=True, exist_ok=True)
        backup_dir.mkdir(parents=True, exist_ok=True)

        # Stage and validate every radio clip before acquiring lock or touching live public/audio/radio
        for idx, (cid, priority, events, text) in enumerate(RADIO_SPECS):
            if tts_model is not None:
                import torch

                torch.manual_seed(20261125 + idx)
                gen_kwargs = {"exaggeration": 0.45, "cfg_weight": 0.52}
                if voice_prompt:
                    gen_kwargs["audio_prompt_path"] = voice_prompt
                wav_t = tts_model.generate(text, **gen_kwargs)
                raw = wav_t.squeeze().detach().cpu().numpy().astype(np.float64)
                # Trim leading/trailing near-silence so callouts snap cleanly on cue
                nz = np.where(np.abs(raw) > (float(np.max(np.abs(raw))) * 0.015))[0]
                if len(nz) > 200:
                    pad = int(0.03 * int(tts_model.sr))
                    raw = raw[max(0, nz[0] - pad) : min(len(raw), nz[-1] + pad)]
                x_old = np.linspace(0.0, 1.0, len(raw), endpoint=False)
                x_new = np.linspace(0.0, 1.0, max(1, int(round(len(raw) * SAMPLE_RATE / int(tts_model.sr)))), endpoint=False)
                mono_48k = np.interp(x_new, x_old, raw)[: int(3.2 * SAMPLE_RATE)]
            else:
                mono_48k = _synthesize_formant_phrase(text, priority, 6000 + idx)

            stereo = _vhf_condition_stereo(mono_48k, 5000 + idx, neural=use_chatterbox)
            wav_path = tmp_dir / f"{cid}.wav"
            ogg_path = stage_dir / f"{cid}.ogg"
            target_db = -3.4
            lufs, tp_dbtp = None, 0.0
            for _ in range(5):
                _write_wav(wav_path, stereo, target_db)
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
                        "-ac",
                        "1",
                        "-c:a",
                        "libopus",
                        "-application",
                        "voip",
                        "-b:a",
                        f"{args.bitrate}k",
                        str(ogg_path),
                    ],
                    check=True,
                )
                lufs, tp_dbtp = _measure_ebur128(ogg_path)
                if tp_dbtp <= MAX_TRUE_PEAK_DBTP:
                    break
                target_db -= (tp_dbtp - (-2.0)) + 0.4
            if tp_dbtp > MAX_TRUE_PEAK_DBTP:
                raise AssertionError(f"{cid} true peak {tp_dbtp} > {MAX_TRUE_PEAK_DBTP}")

            raw_bytes = ogg_path.read_bytes()
            sha = hashlib.sha256(raw_bytes).hexdigest()
            dur_sec = round(len(stereo) / SAMPLE_RATE, 3)
            total_bytes += len(raw_bytes)
            max_tp = max(max_tp, tp_dbtp)

            clips_meta.append(
                {
                    "id": cid,
                    "file": ogg_path.name,
                    "priority": priority,
                    "eventTypes": events,
                    "captionText": text,
                    "durationSec": dur_sec,
                    "bytes": len(raw_bytes),
                    "integratedLufs": round(lufs, 2) if lufs is not None else None,
                    "truePeakDbtp": round(tp_dbtp, 3),
                    "sha256": sha,
                }
            )
            print(f"  [{idx + 1}/{len(RADIO_SPECS)}] {cid}: {len(raw_bytes)} B, {dur_sec:.2f}s, {tp_dbtp:.2f} dBTP", flush=True)

        if total_bytes > MAX_RADIO_BYTES:
            raise AssertionError(f"Radio pack {total_bytes} B exceeds 240 KiB cap ({MAX_RADIO_BYTES} B)")

        persona = args.persona.strip() or (
            "Uncle Dan Mission Control (first-party voice reference)"
            if voice_prompt
            else (
                "Mission Control Neural Voice (chatterbox-tts default persona)"
                if use_chatterbox
                else "Mission Control VHF Formant Synth"
            )
        )
        radio_manifest = {
            "schemaVersion": 1,
            "license": "MIT" if use_chatterbox else "CC0-1.0",
            "generator": "dev/audio_bake/build_radio_pack.py",
            "ttsEngine": (
                "chatterbox-tts 0.1.7 (MIT offline neural voice)"
                if use_chatterbox
                else "first-party Rosenberg-Klatt VHF formant dispatch synthesizer (--mode chatterbox supported)"
            ),
            "voicePersona": persona,
            "bitrateKbps": args.bitrate,
            "containsSyntheticMedia": True,
            "watermark": (
                "Resemble-PerTh-Implicit"
                if use_chatterbox
                else "procedural-vhf-formant (Resemble-PerTh-Implicit retained when baked with --mode chatterbox)"
            ),
            "sampleRate": SAMPLE_RATE,
            "codec": "libopus",
            "totalBytes": total_bytes,
            "maxTruePeakDbtp": round(max_tp, 3),
            "clips": clips_meta,
        }
        manifest_text = json.dumps(radio_manifest, indent=2) + "\n"

        RADIO_DIR.parent.mkdir(parents=True, exist_ok=True)
        lock_path = RADIO_DIR.parent / ".publish.lock"
        with open(lock_path, "w", encoding="utf-8") as lock_fh:
            fcntl.flock(lock_fh.fileno(), fcntl.LOCK_EX)
            try:
                RADIO_DIR.mkdir(parents=True, exist_ok=True)
                had_radio_files = {}
                for old in RADIO_DIR.glob("*.ogg"):
                    shutil.copy2(old, backup_dir / old.name)
                    had_radio_files[old.name] = backup_dir / old.name
                had_manifest = RADIO_MANIFEST_PATH.exists()
                if had_manifest:
                    shutil.copy2(RADIO_MANIFEST_PATH, backup_dir / "manifest.json")
                had_provenance = PROVENANCE_PATH.exists()
                if had_provenance:
                    shutil.copy2(PROVENANCE_PATH, backup_dir / "AUDIO-PROVENANCE.md")

                new_names = {c["file"] for c in clips_meta}

                def _raise_sigterm(signum, _frame):
                    raise SystemExit(128 + signum)

                prev_term_handler = signal.signal(signal.SIGTERM, _raise_sigterm)
                try:
                    for c in clips_meta:
                        fname = c["file"]
                        tmp_target = RADIO_DIR / f".{fname}.tmp.{os.getpid()}"
                        shutil.copy2(stage_dir / fname, tmp_target)
                        os.replace(tmp_target, RADIO_DIR / fname)
                    for old in list(RADIO_DIR.glob("*.ogg")):
                        if old.name not in new_names:
                            old.unlink()
                    tmp_manifest = RADIO_DIR / f".manifest.json.tmp.{os.getpid()}"
                    tmp_manifest.write_text(manifest_text, encoding="utf-8")
                    os.replace(tmp_manifest, RADIO_MANIFEST_PATH)
                    append_radio_provenance(radio_manifest)

                    for c in clips_meta:
                        installed = RADIO_DIR / c["file"]
                        if hashlib.sha256(installed.read_bytes()).hexdigest() != c["sha256"]:
                            raise AssertionError(f"Installed radio digest mismatch for {c['file']}")
                    verify_script = Path(__file__).with_name("verify_audio_bank.py")
                    if verify_script.exists() and (RADIO_DIR.parent / "manifest.json").exists() and RADIO_DIR.resolve() == (ROOT_DIR / "public" / "audio" / "radio").resolve():
                        subprocess.run([sys.executable, str(verify_script)], check=True)
                except BaseException:
                    signal.signal(signal.SIGTERM, signal.SIG_IGN)
                    prev_int = signal.signal(signal.SIGINT, signal.SIG_IGN)
                    try:
                        for tmp_left in RADIO_DIR.glob(".*.tmp.*"):
                            tmp_left.unlink(missing_ok=True)
                        for cur in list(RADIO_DIR.glob("*.ogg")):
                            if cur.name not in had_radio_files:
                                cur.unlink(missing_ok=True)
                        for fname, snap in had_radio_files.items():
                            shutil.copy2(snap, RADIO_DIR / fname)
                        if had_manifest:
                            shutil.copy2(backup_dir / "manifest.json", RADIO_MANIFEST_PATH)
                        elif RADIO_MANIFEST_PATH.exists():
                            RADIO_MANIFEST_PATH.unlink(missing_ok=True)
                        if had_provenance:
                            shutil.copy2(backup_dir / "AUDIO-PROVENANCE.md", PROVENANCE_PATH)
                        elif PROVENANCE_PATH.exists():
                            PROVENANCE_PATH.unlink(missing_ok=True)
                    finally:
                        signal.signal(signal.SIGINT, prev_int)
                    raise
                finally:
                    signal.signal(signal.SIGTERM, prev_term_handler)
            finally:
                fcntl.flock(lock_fh.fileno(), fcntl.LOCK_UN)
    print(f"Built {len(clips_meta)} VHF radio clips | totalBytes={total_bytes} B | maxTruePeakDbtp={max_tp:.2f} dBTP")


if __name__ == "__main__":
    main()
