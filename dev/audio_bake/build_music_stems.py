#!/usr/bin/env python3
"""Original Adaptive Music Loop Stem Baker via ACE-Step 1.5 (MIT License).

Generates 3 compact, seamlessly looping stereo Opus soundtrack beds for
Night Chopper: Afterlight (Hangar Nocturne, Mission Pulse, Boss Showdown)
fitting inside the 1.60 MiB core audio bundle alongside the 28 acoustic SFX
and instrument cues, while enforcing Gate 1 invariants:
  - True Peak <= -1.5 dBTP (target <= -2.2 dBTP)
  - Decoded loop seam wrapStepDelta <= 0.015 (target <= 0.008 via cosine crossfade)
  - Zero DC offset, zero NaNs, deterministic libopus 48 kHz stereo
  - Exact byte + SHA-256 sync with public/audio/manifest.json & AUDIO-PROVENANCE.md
"""

from __future__ import annotations

import argparse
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
import time
import wave
from pathlib import Path

import numpy as np

SAMPLE_RATE = 48000
MAX_TOTAL_BYTES = int(1.6 * 1024 * 1024)
MAX_TRUE_PEAK_DBTP = -1.5
MAX_LOOP_WRAP_DELTA = 0.015

ROOT_DIR = Path(__file__).resolve().parents[2]
AUDIO_DIR = ROOT_DIR / "public" / "audio"
MANIFEST_PATH = AUDIO_DIR / "manifest.json"
PROVENANCE_PATH = ROOT_DIR / "public" / "licenses" / "AUDIO-PROVENANCE.md"

ACE_ROOT = Path(os.environ.get("ACE_STEP_ROOT", "/home/orion/src/orion-house-lab/ACE-Step-1.5"))

STEM_SPECS = [
    {
        "id": "score_hangar_loop",
        "file": "score_hangar_loop.ogg",
        "loopSec": 18.0,
        "genSec": 23.0,
        "trimStartSec": 1.2,
        "crossfadeSec": 1.8,
        "bitrateKbps": 28,
        "bpm": 76,
        "keyscale": "D minor",
        "seed": 9041,
        "caption": (
            "warm nocturnal aviation hangar briefing soundtrack, lush analog synth pads, "
            "soft electric piano arpeggios, mellow French horn glow, hopeful heroic dusk "
            "atmosphere, smooth steady tempo, instrumental only, no vocals, no heavy drums"
        ),
    },
    {
        "id": "score_mission_loop",
        "file": "score_mission_loop.ogg",
        "loopSec": 20.0,
        "genSec": 25.0,
        "trimStartSec": 1.2,
        "crossfadeSec": 1.8,
        "bitrateKbps": 32,
        "bpm": 96,
        "keyscale": "D minor",
        "seed": 9042,
        "caption": (
            "heroic arcade rescue helicopter synthwave soundtrack, driving analog bassline, "
            "bright brass chords, crisp punchy electronic drums, soaring adventurous melody, "
            "energetic uplifting retro-modern action game loop, instrumental only, no vocals"
        ),
    },
    {
        "id": "score_boss_loop",
        "file": "score_boss_loop.ogg",
        "loopSec": 18.0,
        "genSec": 23.0,
        "trimStartSec": 1.2,
        "crossfadeSec": 1.6,
        "bitrateKbps": 32,
        "bpm": 118,
        "keyscale": "A minor",
        "seed": 9043,
        "caption": (
            "intense heroic action game boss battle synth orchestral soundtrack, urgent "
            "cinematic brass stabs, fast driving taiko and electronic percussion, pulsing "
            "analog synth ostinato, dramatic thrilling climax loop, instrumental only, no vocals"
        ),
    },
]


def _decode_to_f32_stereo(path: Path) -> np.ndarray:
    res = subprocess.run(
        [
            "ffmpeg",
            "-v",
            "error",
            "-i",
            str(path),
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
    return np.frombuffer(res.stdout, dtype="<f4").astype(np.float64).reshape(-1, 2)


def _write_wav_stereo(path: Path, stereo: np.ndarray, target_db: float) -> None:
    peak = float(np.max(np.abs(stereo))) or 1.0
    scaled = stereo * ((10.0 ** (target_db / 20.0)) / peak)
    pcm = np.clip(np.round(scaled * 32767.0), -32767, 32767).astype("<i2")
    with wave.open(str(path), "wb") as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SAMPLE_RATE)
        w.writeframes(pcm.tobytes())


def _make_seamless_loop(stereo: np.ndarray, trim_start_sec: float, loop_sec: float, xfade_sec: float) -> np.ndarray:
    start = int(round(trim_start_sec * SAMPLE_RATE))
    loop_n = int(round(loop_sec * SAMPLE_RATE))
    xfade_n = int(round(xfade_sec * SAMPLE_RATE))
    needed = start + loop_n + xfade_n
    if len(stereo) < needed:
        start = max(0, len(stereo) - (loop_n + xfade_n))
    if len(stereo) < loop_n + xfade_n:
        loop_n = max(SAMPLE_RATE * 6, len(stereo) - xfade_n)

    body = stereo[start : start + loop_n].copy()
    tail = stereo[start + loop_n : start + loop_n + xfade_n].copy()
    # Equal-power cosine crossfade of tail onto head for click-free loop wrap
    phase = np.linspace(0.0, math.pi * 0.5, xfade_n)[:, None]
    body[:xfade_n] = body[:xfade_n] * np.sin(phase) + tail * np.cos(phase)

    # Remove any residual DC offset
    body -= np.mean(body, axis=0, keepdims=True)

    # Micro edge ramp (6ms) at boundary so Opus encoder pre-skip still wraps cleanly (< 0.006 delta)
    edge = min(int(0.006 * SAMPLE_RATE), loop_n // 20)
    ramp = np.sin(np.linspace(0.0, math.pi * 0.5, edge))[:, None] ** 2
    body[:edge] *= ramp
    body[-edge:] *= ramp[::-1]
    return body


def _measure_ogg(ogg_path: Path) -> dict:
    stereo = _decode_to_f32_stereo(ogg_path)
    l, r = stereo[:, 0], stereo[:, 1]
    mono = 0.5 * (l + r)
    side = 0.5 * (l - r)
    peak = float(np.max(np.abs(stereo))) + 1e-12
    rms = float(np.sqrt(np.mean(mono**2))) + 1e-12
    mid_rms = rms
    side_rms = float(np.sqrt(np.mean(side**2))) + 1e-12
    side_mid_db = 20.0 * math.log10(side_rms / mid_rms)
    wrap_delta = float(np.max(np.abs(stereo[0] - stereo[-1])))

    spec = np.fft.rfft(mono)
    freqs = np.fft.rfftfreq(len(mono), d=1.0 / SAMPLE_RATE)
    ratio = np.maximum(freqs, 1e-6) / 180.0
    hpf_mag = (ratio**2) / np.sqrt(1.0 + ratio**4)
    hpf_mag[0] = 0.0
    hpf = np.fft.irfft(spec * hpf_mag, n=len(mono))
    hpf_rms = float(np.sqrt(np.mean(hpf**2))) + 1e-12
    spk180 = 20.0 * math.log10(hpf_rms / rms)

    res = subprocess.run(
        ["ffmpeg", "-i", str(ogg_path), "-af", "ebur128=peak=true", "-f", "null", "-"],
        capture_output=True,
        text=True,
        check=True,
    )
    lufs_m = re.findall(r"I:\s*(-?[0-9.]+)\s+LUFS", res.stderr)
    tp_m = re.findall(r"Peak:\s*(-?[0-9.]+)\s+dBFS", res.stderr)
    lufs = float(lufs_m[-1]) if lufs_m else -16.0
    tp = float(tp_m[-1]) if tp_m else 0.0

    return {
        "durationSec": round(len(stereo) / SAMPLE_RATE, 4),
        "peakDbfs": round(20.0 * math.log10(peak), 3),
        "truePeakDbtp": round(tp, 2),
        "rmsDbfs": round(20.0 * math.log10(rms), 3),
        "integratedLufs": round(lufs, 2),
        "wrapStepDelta": round(wrap_delta, 5),
        "sideMidDb": round(side_mid_db, 2),
        "spk180MonoDeltaDb": round(spk180, 2),
    }


def _encode_stem_opus(wav_src: Path, spec: dict, tmp_dir: Path, stage_dir: Path) -> tuple[dict, Path]:
    raw = _decode_to_f32_stereo(wav_src)
    loop_pcm = _make_seamless_loop(raw, spec["trimStartSec"], spec["loopSec"], spec["crossfadeSec"])
    wav_path = tmp_dir / f"{spec['id']}.wav"
    ogg_path = stage_dir / spec["file"]

    target_db = -3.2
    metrics = None
    for _ in range(6):
        _write_wav_stereo(wav_path, loop_pcm, target_db)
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
                "2",
                "-ar",
                str(SAMPLE_RATE),
                "-c:a",
                "libopus",
                "-application",
                "audio",
                "-b:a",
                f"{spec['bitrateKbps']}k",
                str(ogg_path),
            ],
            check=True,
        )
        metrics = _measure_ogg(ogg_path)
        if metrics["truePeakDbtp"] <= MAX_TRUE_PEAK_DBTP and metrics["wrapStepDelta"] <= MAX_LOOP_WRAP_DELTA:
            break
        if metrics["truePeakDbtp"] > MAX_TRUE_PEAK_DBTP:
            target_db -= (metrics["truePeakDbtp"] - (-2.4)) + 0.4
        elif metrics["wrapStepDelta"] > MAX_LOOP_WRAP_DELTA:
            edge = int(0.014 * SAMPLE_RATE)
            ramp = np.sin(np.linspace(0.0, math.pi * 0.5, edge))[:, None] ** 2
            loop_pcm[:edge] *= ramp
            loop_pcm[-edge:] *= ramp[::-1]

    if metrics["truePeakDbtp"] > MAX_TRUE_PEAK_DBTP:
        raise AssertionError(f"{spec['id']} truePeakDbtp {metrics['truePeakDbtp']} > {MAX_TRUE_PEAK_DBTP}")
    if metrics["wrapStepDelta"] > MAX_LOOP_WRAP_DELTA:
        raise AssertionError(f"{spec['id']} wrapStepDelta {metrics['wrapStepDelta']} > {MAX_LOOP_WRAP_DELTA}")

    raw_bytes = ogg_path.read_bytes()
    entry = {
        "id": spec["id"],
        "cue": spec["id"],
        "file": spec["file"],
        "loop": True,
        "channels": 2,
        "durationSec": metrics["durationSec"],
        "bitrateKbps": spec["bitrateKbps"],
        "bytes": len(raw_bytes),
        "peakDbfs": metrics["peakDbfs"],
        "truePeakDbtp": metrics["truePeakDbtp"],
        "rmsDbfs": metrics["rmsDbfs"],
        "integratedLufs": metrics["integratedLufs"],
        "wrapStepDelta": metrics["wrapStepDelta"],
        "sideMidDb": metrics["sideMidDb"],
        "spk180MonoDeltaDb": metrics["spk180MonoDeltaDb"],
        "sha256": hashlib.sha256(raw_bytes).hexdigest(),
    }
    return entry, ogg_path


def _prepare_manifest_and_provenance(new_entries: list[dict]) -> tuple[str, str]:
    manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
    new_ids = {e["id"] for e in new_entries}
    cues = [c for c in manifest.get("cues", []) if c["id"] not in new_ids]
    cues.extend(new_entries)

    total_bytes = sum(int(c["bytes"]) for c in cues)
    if total_bytes > MAX_TOTAL_BYTES:
        raise AssertionError(f"Core audio totalBytes {total_bytes} > {MAX_TOTAL_BYTES}")

    manifest["cues"] = cues
    manifest["totalBytes"] = total_bytes
    manifest["maxPeakDbfs"] = max(float(c["peakDbfs"]) for c in cues)
    manifest["maxTruePeakDbtp"] = max(float(c["truePeakDbtp"]) for c in cues)
    manifest_text = json.dumps(manifest, indent=2) + "\n"

    prov = PROVENANCE_PATH.read_text(encoding="utf-8")
    # Update core header summary totals
    prov = re.sub(
        r"## Asset Manifest & Decoded Signal Validation \([^\n]+\)",
        (
            f"## Asset Manifest & Decoded Signal Validation "
            f"(`totalBytes = {total_bytes}`, `maxPeakDbfs = {manifest['maxPeakDbfs']:.3f} dBFS`, "
            f"`maxTruePeakDbtp = {manifest['maxTruePeakDbtp']:.1f} dBTP`)"
        ),
        prov,
        count=1,
    )

    marker = "## Adaptive Soundtrack Loop Stems"
    radio_marker = "## Optional VHF Radio Dispatch Voice Pack"
    stem_section = [
        marker + " (`ACE-Step 1.5`, MIT License)",
        "",
        "- **License**: `MIT` (original first-party Night Chopper instrumental themes rendered offline via locally cached `ACE-Step 1.5` `acestep-v15-turbo` with cosine equal-power loop crossfades and Gate 1 decoded Opus verification).",
        "",
        "| Cue | File | Loop | Duration (s) | Bitrate (kbps) | Size (bytes) | Peak (dBFS) | True Peak (dBTP) | Wrap Delta | Side/Mid (dB) | SHA-256 |",
        "| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |",
    ]
    for e in new_entries:
        stem_section.append(
            f"| `{e['id']}` | `{e['file']}` | `true` | `{e['durationSec']:.4f}` | `{e['bitrateKbps']}` | "
            f"`{e['bytes']}` | `{e['peakDbfs']:.3f}` | `{e['truePeakDbtp']:.2f}` | `{e['wrapStepDelta']:.5f}` | "
            f"`{e['sideMidDb']:.2f}` | `{e['sha256']}` |"
        )
    stem_section.append("")
    stem_block = "\n".join(stem_section) + "\n"

    if marker in prov:
        before, rest = prov.split(marker, 1)
        if radio_marker in rest:
            _, after = rest.split(radio_marker, 1)
            prov = before.rstrip() + "\n\n" + stem_block + radio_marker + after
        else:
            prov = before.rstrip() + "\n\n" + stem_block
    elif radio_marker in prov:
        before, after = prov.split(radio_marker, 1)
        prov = before.rstrip() + "\n\n" + stem_block + radio_marker + after
    else:
        prov = prov.rstrip() + "\n\n" + stem_block

    return manifest_text, prov


def _atomic_write_bytes(dest: Path, data: bytes) -> None:
    dest.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp_name = tempfile.mkstemp(prefix=f".{dest.name}.", suffix=".tmp", dir=str(dest.parent))
    tmp_path = Path(tmp_name)
    try:
        with os.fdopen(fd, "wb") as handle:
            handle.write(data)
            handle.flush()
            os.fsync(handle.fileno())
        os.replace(tmp_path, dest)
    except BaseException:
        if tmp_path.exists():
            tmp_path.unlink(missing_ok=True)
        raise


@contextlib.contextmanager
def _sigterm_to_exit():
    def _handle(signum, _frame):
        raise SystemExit(128 + signum)
    prev = signal.getsignal(signal.SIGTERM)
    signal.signal(signal.SIGTERM, _handle)
    try:
        yield
    finally:
        signal.signal(signal.SIGTERM, prev)


def _publish_staged_bank(staged_files: list[tuple[Path, Path]], manifest_text: str, prov_text: str, backup_dir: Path) -> None:
    targets: list[tuple[Path, bytes]] = [(dest, src.read_bytes()) for src, dest in staged_files]
    targets.append((MANIFEST_PATH, manifest_text.encode("utf-8")))
    targets.append((PROVENANCE_PATH, prov_text.encode("utf-8")))

    backups: list[tuple[Path, Path | None]] = []
    backup_dir.mkdir(parents=True, exist_ok=True)
    for idx, (dest, _) in enumerate(targets):
        if dest.exists():
            snap = backup_dir / f"{idx:02d}-{dest.name}"
            shutil.copy2(dest, snap)
            backups.append((dest, snap))
        else:
            backups.append((dest, None))

    with _sigterm_to_exit():
        try:
            for dest, payload in targets:
                _atomic_write_bytes(dest, payload)
        except BaseException:
            prev_term = signal.signal(signal.SIGTERM, signal.SIG_IGN)
            prev_int = signal.signal(signal.SIGINT, signal.SIG_IGN)
            try:
                for dest, snap in reversed(backups):
                    try:
                        if snap is not None and snap.exists():
                            _atomic_write_bytes(dest, snap.read_bytes())
                        elif dest.exists():
                            dest.unlink(missing_ok=True)
                    except BaseException:
                        pass
            finally:
                signal.signal(signal.SIGTERM, prev_term)
                signal.signal(signal.SIGINT, prev_int)
            raise


def main() -> None:
    ap = argparse.ArgumentParser(description="Bake 3 ACE-Step 1.5 looping music stems into public/audio/.")
    ap.add_argument("--device", default="cpu", choices=["cpu", "cuda"], help="Inference device for ACE-Step 1.5")
    ap.add_argument("--steps", type=int, default=8, help="Diffusion steps (8 for acestep-v15-turbo)")
    ap.add_argument("--wav-dir", default="", help="Optional directory containing pre-rendered <id>.wav stems")
    args = ap.parse_args()

    AUDIO_DIR.mkdir(parents=True, exist_ok=True)
    new_entries: list[dict] = []
    staged_files: list[tuple[Path, Path]] = []

    if args.wav_dir:
        missing = [
            str(Path(args.wav_dir) / f"{spec['id']}.wav")
            for spec in STEM_SPECS
            if not (Path(args.wav_dir) / f"{spec['id']}.wav").exists()
        ]
        if missing:
            raise FileNotFoundError(f"Missing pre-rendered stem(s): {', '.join(missing)}")

    with tempfile.TemporaryDirectory() as tmp_str:
        tmp_dir = Path(tmp_str)
        stage_dir = tmp_dir / "staged"
        backup_dir = tmp_dir / "backup"
        stage_dir.mkdir(parents=True, exist_ok=True)
        dit = None
        if not args.wav_dir:
            sys.path.insert(0, str(ACE_ROOT))
            from acestep.handler import AceStepHandler
            from acestep.inference import generate_music, GenerationConfig, GenerationParams

            t0 = time.time()
            dit = AceStepHandler()
            status, ok = dit.initialize_service(
                project_root=str(ACE_ROOT),
                config_path="acestep-v15-turbo",
                device=args.device,
                use_flash_attention=False,
                compile_model=False,
                offload_to_cpu=False,
                offload_dit_to_cpu=False,
            )
            print(f"ACESTEP_INIT device={args.device} ok={ok} elapsed={time.time()-t0:.2f}s status={status}")
            if not ok:
                raise RuntimeError(f"ACE-Step init failed: {status}")

        for spec in STEM_SPECS:
            if args.wav_dir:
                wav_src = Path(args.wav_dir) / f"{spec['id']}.wav"
            else:
                from acestep.inference import generate_music, GenerationConfig, GenerationParams

                stem_dir = tmp_dir / spec["id"]
                stem_dir.mkdir(parents=True, exist_ok=True)
                t1 = time.time()
                params = GenerationParams(
                    task_type="text2music",
                    caption=spec["caption"],
                    lyrics="[Instrumental]",
                    instrumental=True,
                    bpm=spec["bpm"],
                    keyscale=spec["keyscale"],
                    duration=spec["genSec"],
                    inference_steps=args.steps,
                    seed=spec["seed"],
                    guidance_scale=7.0,
                    thinking=False,
                    use_cot_metas=False,
                    use_cot_caption=False,
                    use_cot_language=False,
                )
                gen_cfg = GenerationConfig(
                    batch_size=1,
                    use_random_seed=False,
                    seeds=[spec["seed"]],
                    audio_format="wav",
                )
                res = generate_music(dit, None, params, gen_cfg, save_dir=str(stem_dir))
                audios = res.audios if hasattr(res, "audios") else []
                wav_path = audios[0]["path"] if audios and isinstance(audios[0], dict) else (str(audios[0]) if audios else "")
                if not wav_path or not Path(wav_path).exists():
                    raise RuntimeError(f"ACE-Step did not produce wav for {spec['id']}: {res}")
                wav_src = Path(wav_path)
                print(f"ACESTEP_RENDER id={spec['id']} elapsed={time.time()-t1:.2f}s wav={wav_src.name}")

            entry, staged_ogg = _encode_stem_opus(wav_src, spec, tmp_dir, stage_dir)
            new_entries.append(entry)
            staged_files.append((staged_ogg, AUDIO_DIR / spec["file"]))
            print(
                f"STEM_ENCODED id={entry['id']} bytes={entry['bytes']} dur={entry['durationSec']}s "
                f"tp={entry['truePeakDbtp']}dBTP wrap={entry['wrapStepDelta']}"
            )

        lock_path = AUDIO_DIR / ".publish.lock"
        with open(lock_path, "w", encoding="utf-8") as lock_fh:
            fcntl.flock(lock_fh.fileno(), fcntl.LOCK_EX)
            try:
                manifest_text, prov_text = _prepare_manifest_and_provenance(new_entries)
                _publish_staged_bank(staged_files, manifest_text, prov_text, backup_dir)
            finally:
                fcntl.flock(lock_fh.fileno(), fcntl.LOCK_UN)
    print(f"Updated manifest.json & AUDIO-PROVENANCE.md with {len(new_entries)} ACE-Step 1.5 music stems.")


if __name__ == "__main__":
    main()
