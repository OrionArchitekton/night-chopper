#!/usr/bin/env python3
"""Measure Night Chopper baseline public/audio/*.ogg signals and cross-audit event wiring.

Outputs:
  docs/audio-audit-20261125/measurements/asset_signal_metrics.json
  docs/audio-audit-20261125/measurements/event_coverage_matrix.json
"""

from __future__ import annotations

import hashlib
import json
import math
import re
import subprocess
from pathlib import Path

import numpy as np
import pyloudnorm as pyln
import soundfile as sf

REPO_ROOT = Path(__file__).resolve().parents[3]
AUDIO_DIR = REPO_ROOT / "public" / "audio"
MANIFEST_PATH = AUDIO_DIR / "manifest.json"
OUT_DIR = REPO_ROOT / "docs" / "audio-audit-20261125" / "measurements"

BANDS = [
    ("sub_20_80", 20.0, 80.0),
    ("low_80_250", 80.0, 250.0),
    ("low_mid_250_500", 250.0, 500.0),
    ("mid_pocket_500_2200", 500.0, 2200.0),
    ("presence_2200_6000", 2200.0, 6000.0),
    ("air_6000_20000", 6000.0, 20000.0),
]


def measure_ffmpeg_ebur128(ogg_path: Path) -> dict:
    res = subprocess.run(
        ["ffmpeg", "-i", str(ogg_path), "-af", "ebur128=peak=true", "-f", "null", "-"],
        capture_output=True,
        text=True,
        check=True,
    )
    txt = res.stderr
    def _find(pat: str):
        m = re.findall(pat, txt)
        return float(m[-1]) if m else None

    return {
        "integratedLufs": _find(r"I:\s*(-?[0-9.]+)\s+LUFS"),
        "lraLu": _find(r"LRA:\s*(-?[0-9.]+)\s+LU"),
        "truePeakDbtp": _find(r"Peak:\s*(-?[0-9.]+)\s+dBFS"),
    }


def measure_ffmpeg_astats(ogg_path: Path) -> dict:
    res = subprocess.run(
        ["ffmpeg", "-i", str(ogg_path), "-af", "astats=metadata=1", "-f", "null", "-"],
        capture_output=True,
        text=True,
        check=True,
    )
    txt = res.stderr
    peaks = [float(x) for x in re.findall(r"Peak level dB:\s*(-?[0-9.]+)", txt)]
    rms = [float(x) for x in re.findall(r"RMS level dB:\s*(-?[0-9.]+)", txt)]
    dc = [float(x) for x in re.findall(r"DC offset:\s*(-?[0-9.eE+-]+)", txt)]
    return {
        "astatsPeakDbfs": round(max(peaks), 3) if peaks else None,
        "astatsRmsDbfs": round(max(rms), 3) if rms else None,
        "dcOffsetMaxAbs": round(max(abs(v) for v in dc), 6) if dc else None,
    }


def analyze_pcm(ogg_path: Path, is_loop: bool) -> dict:
    # Decode with ffmpeg to 48 kHz float32 wav in memory via pipe or temp
    probe = json.loads(
        subprocess.check_output(
            ["ffprobe", "-v", "error", "-show_format", "-show_streams", "-of", "json", str(ogg_path)],
            text=True,
        )
    )
    stream = probe["streams"][0]
    tmp_wav = Path(f"/tmp/nc_audit_{ogg_path.stem}.wav")
    subprocess.run(
        ["ffmpeg", "-y", "-v", "error", "-i", str(ogg_path), "-acodec", "pcm_f32le", str(tmp_wav)],
        check=True,
    )
    data, sr = sf.read(tmp_wav, dtype="float64", always_2d=True)
    tmp_wav.unlink(missing_ok=True)

    mono = np.mean(data, axis=1)
    peak = float(np.max(np.abs(data)))
    rms = float(np.sqrt(np.mean(data**2)))
    peak_dbfs = 20.0 * math.log10(max(peak, 1e-12))
    rms_dbfs = 20.0 * math.log10(max(rms, 1e-12))
    crest_db = peak_dbfs - rms_dbfs

    # Stereo Mid/Side & correlation
    if data.shape[1] >= 2:
        l, r = data[:, 0], data[:, 1]
        mid = 0.5 * (l + r)
        side = 0.5 * (l - r)
        mid_rms = float(np.sqrt(np.mean(mid**2)))
        side_rms = float(np.sqrt(np.mean(side**2)))
        side_mid_db = 20.0 * math.log10(max(side_rms, 1e-12) / max(mid_rms, 1e-12))
        denom = float(np.sqrt(np.sum(l**2) * np.sum(r**2)))
        corr = float(np.sum(l * r) / denom) if denom > 1e-12 else 1.0
    else:
        side_mid_db = -120.0
        corr = 1.0

    # Pyloudnorm (for short clips, pad with trailing silence to 0.5s if needed only for comparison, keep raw flag)
    meter = pyln.Meter(sr)
    pyln_lufs = None
    if len(mono) / sr >= 0.4:
        try:
            pyln_lufs = round(float(meter.integrated_loudness(data)), 2)
        except Exception:
            pyln_lufs = None

    # Spectral bands & centroid
    win = np.hanning(len(mono))
    spec = np.abs(np.fft.rfft(mono * win)) ** 2
    freqs = np.fft.rfftfreq(len(mono), d=1.0 / sr)
    total_energy = float(np.sum(spec)) + 1e-18
    band_pct = {}
    for bname, f_lo, f_hi in BANDS:
        mask = (freqs >= f_lo) & (freqs < f_hi)
        band_pct[bname] = round(100.0 * float(np.sum(spec[mask])) / total_energy, 2)

    centroid = float(np.sum(freqs * np.sqrt(spec)) / (np.sum(np.sqrt(spec)) + 1e-18))
    geom_mean = float(np.exp(np.mean(np.log(np.maximum(spec[1:], 1e-24)))))
    arith_mean = float(np.mean(spec[1:])) + 1e-24
    flatness = float(geom_mean / arith_mean)

    # Loop boundary discontinuity check on decoded Opus waveform
    loop_wrap_jump = float(np.max(np.abs(data[0] - data[-1])))
    loop_tail_rms_db = 20.0 * math.log10(max(float(np.sqrt(np.mean(data[-480:] ** 2))), 1e-12))
    loop_head_rms_db = 20.0 * math.log10(max(float(np.sqrt(np.mean(data[:480] ** 2))), 1e-12))

    return {
        "codec": stream.get("codec_name"),
        "sampleRate": int(stream.get("sample_rate", sr)),
        "channels": int(stream.get("channels", data.shape[1])),
        "initialPadding": int(stream.get("initial_padding", 0)),
        "decodedSamples": int(len(data)),
        "decodedDurationSec": round(len(data) / sr, 4),
        "pcmPeakDbfs": round(peak_dbfs, 3),
        "pcmRmsDbfs": round(rms_dbfs, 3),
        "crestFactorDb": round(crest_db, 2),
        "pyloudnormLufs": pyln_lufs,
        "sideMidRatioDb": round(side_mid_db, 2),
        "stereoCorrelation": round(corr, 4),
        "spectralCentroidHz": round(centroid, 1),
        "spectralFlatness": round(flatness, 5),
        "bandEnergyPct": band_pct,
        "loopBoundaryCheck": {
            "isLoop": is_loop,
            "wrapStepDelta": round(loop_wrap_jump, 5),
            "head10msRmsDbfs": round(loop_head_rms_db, 2),
            "tail10msRmsDbfs": round(loop_tail_rms_db, 2),
        },
    }


def audit_event_wiring() -> dict:
    src_dir = REPO_ROOT / "src"
    emit_sites: dict[str, list[str]] = {}
    for js_file in sorted(src_dir.rglob("*.js")):
        rel = str(js_file.relative_to(REPO_ROOT))
        for lineno, line in enumerate(js_file.read_text(encoding="utf-8").splitlines(), 1):
            for m in re.finditer(r"(?:\bthis|\bgame)\.emit\??\.\s*\(\s*['\"]([^'\"]+)['\"]", line):
                emit_sites.setdefault(m.group(1), []).append(f"{rel}:{lineno}")
            # Also catch emit('name' or game.emit('name'
            for m in re.finditer(r"\bemit\??\.\s*\(\s*['\"]([^'\"]+)['\"]|\bemit\s*\(\s*['\"]([^'\"]+)['\"]", line):
                ev = m.group(1) or m.group(2)
                if ev:
                    loc = f"{rel}:{lineno}"
                    if loc not in emit_sites.get(ev, []):
                        emit_sites.setdefault(ev, []).append(loc)

    main_txt = (src_dir / "main.js").read_text(encoding="utf-8")
    audio_txt = (src_dir / "audio.js").read_text(encoding="utf-8")

    # Collect audio.play('...') calls in main.js
    main_play_calls: dict[str, list[int]] = {}
    for lineno, line in enumerate(main_txt.splitlines(), 1):
        for m in re.finditer(r"audio\.play\s*\(\s*['\"]([^'\"]+)['\"]", line):
            main_play_calls.setdefault(m.group(1), []).append(lineno)

    # Collect switch cases in audio.js play()
    audio_cases = sorted(set(re.findall(r"case\s+['\"]([^'\"]+)['\"]\s*:", audio_txt)))
    # Collect playSample('...') calls in audio.js
    sample_refs: dict[str, list[int]] = {}
    for lineno, line in enumerate(audio_txt.splitlines(), 1):
        for m in re.finditer(r"playSample\(\s*['\"]([^'\"]+)['\"]|ensureLoop\(\s*['\"][^'\"]+['\"]\s*,\s*['\"]([^'\"]+)['\"]", line):
            cid = m.group(1) or m.group(2)
            sample_refs.setdefault(cid, []).append(lineno)

    return {
        "totalUniqueEmittedEvents": len(emit_sites),
        "emittedEvents": {k: emit_sites[k] for k in sorted(emit_sites)},
        "mainLiteralAudioPlayCalls": {k: main_play_calls[k] for k in sorted(main_play_calls)},
        "audioJsPlaySwitchCases": audio_cases,
        "audioJsSampleCueReferences": {k: sample_refs[k] for k in sorted(sample_refs)},
    }


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
    assets_report = []
    for entry in manifest["cues"]:
        ogg_path = AUDIO_DIR / entry["file"]
        actual_sha = hashlib.sha256(ogg_path.read_bytes()).hexdigest()
        ebur = measure_ffmpeg_ebur128(ogg_path)
        astats = measure_ffmpeg_astats(ogg_path)
        pcm = analyze_pcm(ogg_path, bool(entry["loop"]))
        assets_report.append(
            {
                "id": entry["id"],
                "file": entry["file"],
                "loop": bool(entry["loop"]),
                "bytes": ogg_path.stat().st_size,
                "manifestBytesMatch": ogg_path.stat().st_size == entry["bytes"],
                "sha256": actual_sha,
                "manifestShaMatch": actual_sha == entry["sha256"],
                "manifestPeakDbfs": entry["peakDbfs"],
                "manifestRmsDbfs": entry["rmsDbfs"],
                "ebur128": ebur,
                "astats": astats,
                "pcmAnalysis": pcm,
            }
        )

    asset_summary = {
        "schemaVersion": 1,
        "auditedCommitSha": "4d15f5905ea6d9090221573881b4846c6dc89bc7",
        "totalAssets": len(assets_report),
        "totalBytes": sum(a["bytes"] for a in assets_report),
        "assets": assets_report,
    }
    (OUT_DIR / "asset_signal_metrics.json").write_text(
        json.dumps(asset_summary, indent=2) + "\n", encoding="utf-8"
    )

    wiring = audit_event_wiring()
    (OUT_DIR / "event_coverage_matrix.json").write_text(
        json.dumps(wiring, indent=2) + "\n", encoding="utf-8"
    )
    print(f"Measured {len(assets_report)} assets ({asset_summary['totalBytes']} B); found {wiring['totalUniqueEmittedEvents']} unique emitted events, {len(wiring['audioJsPlaySwitchCases'])} AudioEngine.play cases.")


if __name__ == "__main__":
    main()
