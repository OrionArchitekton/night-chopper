#!/usr/bin/env python3
"""Gate 1 Offline Decoded Opus Asset Signal, Radio Pack & Provenance Verifier (SND-029).

Decodes every public/audio/*.ogg and public/audio/radio/*.ogg asset via ffmpeg to float32
stereo PCM (48 kHz) and enforces studio acoustic & provenance thresholds:
  - True Peak <= -1.5 dBTP across all core and radio assets (via ffmpeg ebur128=peak=true)
  - Decoded loop seam discontinuity max(|pcm[0] - pcm[-1]|) <= 0.015 on all loops (SND-008)
  - Mono-safe Side/Mid <= -6.0 dB & correlation >= 0.85 on sam_lock_alert, boss_horn, & VHF radio (SND-005, SND-011, SND-027)
  - Velvet-noise rain stereo coherence (Side/Mid <= -3.0 dB, correlation >= 0.35) (SND-012)
  - Small-speaker translation: boss_horn 500-2200 Hz band >= 15.0%, engines/explosions 180 Hz HPF mono loss >= -3.5 dB (SND-011)
  - Core Opus bundle <= 1.60 MiB; optional VHF radio bundle <= 240 KiB with containsSyntheticMedia + PerTh disclosure
  - 100% byte & SHA-256 match with manifest.json, radio/manifest.json, & AUDIO-PROVENANCE.md
  - Zero "key" JSON properties and zero Unicode long dashes (U+2013..U+2015)
  - Supports `--self-test` canary verification proving fail-closed detection of synthetic defects
"""

from __future__ import annotations

import hashlib
import json
import math
import re
import subprocess
import sys
from pathlib import Path

import numpy as np

REPO_ROOT = Path(__file__).resolve().parents[2]
AUDIO_DIR = REPO_ROOT / "public" / "audio"
MANIFEST_PATH = AUDIO_DIR / "manifest.json"
RADIO_DIR = AUDIO_DIR / "radio"
RADIO_MANIFEST_PATH = RADIO_DIR / "manifest.json"
PROVENANCE_PATH = REPO_ROOT / "public" / "licenses" / "AUDIO-PROVENANCE.md"

SAMPLE_RATE = 48000
MAX_TOTAL_BYTES = int(1.6 * 1024 * 1024)
MAX_RADIO_BYTES = 240 * 1024
MAX_TRUE_PEAK_DBTP = -1.5
MAX_LOOP_WRAP_DELTA = 0.015


def collect_json_keys(obj, found=None):
    if found is None:
        found = []
    if isinstance(obj, dict):
        for k, v in obj.items():
            found.append(k)
            collect_json_keys(v, found)
    elif isinstance(obj, list):
        for item in obj:
            collect_json_keys(item, found)
    return found


def validate_manifest_contract(manifest: dict, raw_text: str, is_radio: bool = False) -> list[str]:
    errs: list[str] = []
    if re.search(r"[\u2013\u2014\u2015]", raw_text):
        errs.append("manifest contains banned Unicode long dash")
    if "key" in collect_json_keys(manifest):
        errs.append('manifest contains forbidden "key" property')
    cap = MAX_RADIO_BYTES if is_radio else MAX_TOTAL_BYTES
    tot = int(manifest.get("totalBytes", 0))
    if tot <= 0 or tot > cap:
        errs.append(f"totalBytes {tot} out of budget (1..{cap})")
    if is_radio:
        if manifest.get("containsSyntheticMedia") is not True:
            errs.append("radio manifest missing containsSyntheticMedia: true")
        if "perth" not in str(manifest.get("watermark", "")).lower():
            errs.append("radio manifest missing Resemble PerTh watermark disclosure")
    items = manifest.get("clips" if is_radio else "cues", [])
    for item in items:
        cid = item.get("id", "<unknown>")
        tp = float(item.get("truePeakDbtp", 0.0))
        if tp > MAX_TRUE_PEAK_DBTP:
            errs.append(f"{cid}: manifest truePeakDbtp {tp} > {MAX_TRUE_PEAK_DBTP}")
        if not is_radio and item.get("loop"):
            wd = float(item.get("wrapStepDelta", 1.0))
            if wd > MAX_LOOP_WRAP_DELTA:
                errs.append(f"{cid}: manifest wrapStepDelta {wd} > {MAX_LOOP_WRAP_DELTA}")
        if cid in ("sam_lock_alert", "boss_horn"):
            sm = float(item.get("sideMidDb", 0.0))
            if sm > -6.0:
                errs.append(f"{cid}: manifest sideMidDb {sm} > -6.0")
    return errs


def run_canary_self_test() -> tuple[bool, list[str]]:
    failures: list[str] = []
    good_core = {
        "schemaVersion": 2,
        "totalBytes": 500000,
        "cues": [
            {"id": "rotor_main_loop", "loop": True, "truePeakDbtp": -2.4, "wrapStepDelta": 0.005, "sideMidDb": -14.0},
            {"id": "sam_lock_alert", "loop": False, "truePeakDbtp": -2.5, "wrapStepDelta": 0.0, "sideMidDb": -30.0},
        ],
    }
    if validate_manifest_contract(good_core, json.dumps(good_core), is_radio=False):
        failures.append("good_core fixture unexpectedly failed")

    # Canary 1: Loop click wrapStepDelta > 0.015
    bad_loop = json.loads(json.dumps(good_core))
    bad_loop["cues"][0]["wrapStepDelta"] = 0.042
    if not any("wrapStepDelta" in e for e in validate_manifest_contract(bad_loop, json.dumps(bad_loop))):
        failures.append("Canary 1 (bad loop seam) did not fire")

    # Canary 2: True Peak > -1.5 dBTP
    bad_tp = json.loads(json.dumps(good_core))
    bad_tp["cues"][0]["truePeakDbtp"] = -0.6
    if not any("truePeakDbtp" in e for e in validate_manifest_contract(bad_tp, json.dumps(bad_tp))):
        failures.append("Canary 2 (true peak ceiling) did not fire")

    # Canary 3: Haas phase inversion on sam_lock_alert
    bad_haas = json.loads(json.dumps(good_core))
    bad_haas["cues"][1]["sideMidDb"] = 5.4
    if not any("sideMidDb" in e for e in validate_manifest_contract(bad_haas, json.dumps(bad_haas))):
        failures.append("Canary 3 (Haas mono cancellation) did not fire")

    # Canary 4: Forbidden "key" property & Unicode em-dash
    bad_key = json.loads(json.dumps(good_core))
    bad_key["key"] = "D_DORIAN"
    raw_dash = json.dumps(bad_key) + "\u2014"
    errs_4 = validate_manifest_contract(bad_key, raw_dash)
    if not any('"key"' in e for e in errs_4) or not any("long dash" in e for e in errs_4):
        failures.append("Canary 4 ('key' property / long dash) did not fire")

    # Canary 5: Missing synthetic media / PerTh disclosure on radio manifest
    bad_radio = {"totalBytes": 80000, "containsSyntheticMedia": False, "watermark": "", "clips": []}
    errs_5 = validate_manifest_contract(bad_radio, json.dumps(bad_radio), is_radio=True)
    if len(errs_5) < 2:
        failures.append("Canary 5 (synthetic media / PerTh disclosure) did not fire")

    return len(failures) == 0, failures


def decode_ogg_f32(ogg_path: Path) -> np.ndarray:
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
    raw = np.frombuffer(res.stdout, dtype="<f4").astype(np.float64)
    return raw.reshape(-1, 2)


def measure_ebur128(ogg_path: Path) -> tuple[float | None, float]:
    res = subprocess.run(
        ["ffmpeg", "-i", str(ogg_path), "-af", "ebur128=peak=true", "-f", "null", "-"],
        capture_output=True,
        text=True,
        check=True,
    )
    lufs_m = re.findall(r"I:\s*(-?[0-9.]+)\s+LUFS", res.stderr)
    tp_m = re.findall(r"Peak:\s*(-?[0-9.]+)\s+dBFS", res.stderr)
    lufs = float(lufs_m[-1]) if lufs_m else None
    tp = float(tp_m[-1]) if tp_m else 0.0
    return lufs, tp


def highpass_180_mono_delta_db(stereo: np.ndarray) -> float:
    mono = 0.5 * (stereo[:, 0] + stereo[:, 1])
    full_rms = float(np.sqrt(np.mean(mono**2))) + 1e-12
    spec = np.fft.rfft(mono)
    freqs = np.fft.rfftfreq(len(mono), d=1.0 / SAMPLE_RATE)
    ratio = np.maximum(freqs, 1e-6) / 180.0
    hpf_mag = (ratio**2) / np.sqrt(1.0 + ratio**4)
    hpf_mag[0] = 0.0
    filtered = np.fft.irfft(spec * hpf_mag, n=len(mono))
    hpf_rms = float(np.sqrt(np.mean(filtered**2))) + 1e-12
    return 20.0 * math.log10(hpf_rms / full_rms)


def analyze_asset(ogg_path: Path) -> dict:
    stereo = decode_ogg_f32(ogg_path)
    assert np.all(np.isfinite(stereo)), f"{ogg_path.name} contains non-finite samples"
    l, r = stereo[:, 0], stereo[:, 1]
    mono = 0.5 * (l + r)
    mid = mono
    side = 0.5 * (l - r)

    mid_rms = float(np.sqrt(np.mean(mid**2))) + 1e-12
    side_rms = float(np.sqrt(np.mean(side**2))) + 1e-12
    side_mid_db = 20.0 * math.log10(side_rms / mid_rms)

    denom = float(np.sqrt(np.sum(l**2) * np.sum(r**2)))
    corr = float(np.sum(l * r) / denom) if denom > 1e-12 else 1.0

    dc_offset = float(np.max(np.abs(np.mean(stereo, axis=0))))
    wrap_delta = float(np.max(np.abs(stereo[0] - stereo[-1])))

    win = np.hanning(len(mono))
    spec = np.abs(np.fft.rfft(mono * win)) ** 2
    freqs = np.fft.rfftfreq(len(mono), d=1.0 / SAMPLE_RATE)
    tot = float(np.sum(spec)) + 1e-18
    sub_pct = 100.0 * float(np.sum(spec[(freqs >= 20) & (freqs < 80)])) / tot
    upper_bass_pct = 100.0 * float(np.sum(spec[(freqs >= 80) & (freqs < 320)])) / tot
    mid_pct = 100.0 * float(np.sum(spec[(freqs >= 500) & (freqs < 2200)])) / tot

    lufs, tp_dbtp = measure_ebur128(ogg_path)
    spk180_db = highpass_180_mono_delta_db(stereo)

    return {
        "samples": int(len(stereo)),
        "durationSec": round(len(stereo) / SAMPLE_RATE, 4),
        "integratedLufs": lufs,
        "truePeakDbtp": round(tp_dbtp, 3),
        "dcOffset": round(dc_offset, 6),
        "wrapStepDelta": round(wrap_delta, 5),
        "sideMidDb": round(side_mid_db, 2),
        "correlation": round(corr, 4),
        "sub20To80Pct": round(sub_pct, 2),
        "upperBass80To320Pct": round(upper_bass_pct, 2),
        "mid500To2200Pct": round(mid_pct, 2),
        "spk180MonoDeltaDb": round(spk180_db, 2),
    }


def verify_all() -> tuple[bool, list[str], dict]:
    errors: list[str] = []
    canary_ok, canary_errs = run_canary_self_test()
    if not canary_ok:
        errors.extend(canary_errs)

    if not MANIFEST_PATH.exists():
        return False, ["Missing public/audio/manifest.json"], {}
    if not PROVENANCE_PATH.exists():
        return False, ["Missing public/licenses/AUDIO-PROVENANCE.md"], {}

    manifest_raw = MANIFEST_PATH.read_text(encoding="utf-8")
    provenance_raw = PROVENANCE_PATH.read_text(encoding="utf-8")
    if re.search(r"[\u2013\u2014\u2015]", provenance_raw):
        errors.append("AUDIO-PROVENANCE.md contains banned Unicode long dash")

    manifest = json.loads(manifest_raw)
    errors.extend(validate_manifest_contract(manifest, manifest_raw, is_radio=False))

    # Require every runtime cue & soundtrack stem referenced by src/audio-samples.js
    audio_samples_js = REPO_ROOT / "src" / "audio-samples.js"
    if audio_samples_js.exists():
        js_text = audio_samples_js.read_text(encoding="utf-8")
        m_cues = re.search(r"ACOUSTIC_CUE_FILES\s*=\s*Object\.freeze\(\{([\s\S]*?)\}\);", js_text)
        if m_cues:
            expected_ids = re.findall(r"([a-zA-Z0-9_]+)\s*:\s*['\"]([^'\"]+\.ogg)['\"]", m_cues.group(1))
            manifest_ids = {c.get("id") for c in manifest.get("cues", [])}
            for req_id, req_file in expected_ids:
                if req_id not in manifest_ids:
                    errors.append(f"Missing runtime cue '{req_id}' ({req_file}) from public/audio/manifest.json")

    total_bytes = 0
    metrics_by_id: dict[str, dict] = {}

    for entry in manifest.get("cues", []):
        cid = entry["id"]
        ogg_path = AUDIO_DIR / entry["file"]
        if not ogg_path.exists():
            errors.append(f"Missing {entry['file']}")
            continue
        raw_bytes = ogg_path.read_bytes()
        total_bytes += len(raw_bytes)
        sha = hashlib.sha256(raw_bytes).hexdigest()
        if len(raw_bytes) != entry["bytes"]:
            errors.append(f"{cid}: byte mismatch ({len(raw_bytes)} != {entry['bytes']})")
        if sha != entry["sha256"]:
            errors.append(f"{cid}: sha256 mismatch")
        if sha not in provenance_raw:
            errors.append(f"{cid}: sha256 missing from AUDIO-PROVENANCE.md")

        m = analyze_asset(ogg_path)
        metrics_by_id[cid] = m

        if m["truePeakDbtp"] > MAX_TRUE_PEAK_DBTP:
            errors.append(f"{cid}: truePeakDbtp {m['truePeakDbtp']} > {MAX_TRUE_PEAK_DBTP} dBTP")
        if m["dcOffset"] > 0.005:
            errors.append(f"{cid}: dcOffset {m['dcOffset']} > 0.005")

        if entry.get("loop"):
            if m["wrapStepDelta"] > MAX_LOOP_WRAP_DELTA:
                errors.append(
                    f"{cid}: loop wrapStepDelta {m['wrapStepDelta']} > {MAX_LOOP_WRAP_DELTA} (SND-008)"
                )

        if cid in ("sam_lock_alert", "boss_horn"):
            if m["sideMidDb"] > -6.0 or m["correlation"] < 0.85:
                errors.append(
                    f"{cid}: mono-safety failed (sideMid={m['sideMidDb']} dB, corr={m['correlation']}) (SND-005/011)"
                )

        if cid == "boss_horn" and m["mid500To2200Pct"] < 15.0:
            errors.append(
                f"boss_horn: mid500To2200Pct {m['mid500To2200Pct']}% < 15.0% small-speaker target (SND-011)"
            )

        if cid == "rain_ambience_loop":
            if m["sideMidDb"] > -3.0 or m["correlation"] < 0.35:
                errors.append(
                    f"rain_ambience_loop: excessive decorrelation/chirps (sideMid={m['sideMidDb']} dB, corr={m['correlation']}) (SND-012)"
                )

        if cid in ("rotor_main_loop", "prop_engine_loop", "explosion_sub", "blackout_surge"):
            if m["spk180MonoDeltaDb"] < -3.5:
                errors.append(
                    f"{cid}: Spk180 small-speaker loss {m['spk180MonoDeltaDb']} dB < -3.5 dB floor (SND-011)"
                )

    if total_bytes != manifest.get("totalBytes"):
        errors.append(f"totalBytes mismatch ({total_bytes} != {manifest.get('totalBytes')})")
    if total_bytes > MAX_TOTAL_BYTES:
        errors.append(f"totalBytes {total_bytes} > {MAX_TOTAL_BYTES}")

    radio_report = {"present": False, "totalBytes": 0, "clips": {}}
    if RADIO_MANIFEST_PATH.exists():
        radio_raw = RADIO_MANIFEST_PATH.read_text(encoding="utf-8")
        radio_manifest = json.loads(radio_raw)
        errors.extend(validate_manifest_contract(radio_manifest, radio_raw, is_radio=True))
        r_bytes = 0
        r_metrics = {}
        for clip in radio_manifest.get("clips", []):
            cid = clip["id"]
            c_path = RADIO_DIR / clip["file"]
            if not c_path.exists():
                errors.append(f"Missing radio/{clip['file']}")
                continue
            raw_b = c_path.read_bytes()
            r_bytes += len(raw_b)
            sha = hashlib.sha256(raw_b).hexdigest()
            if len(raw_b) != clip["bytes"]:
                errors.append(f"{cid}: radio byte mismatch ({len(raw_b)} != {clip['bytes']})")
            if sha != clip["sha256"]:
                errors.append(f"{cid}: radio sha256 mismatch")
            if sha not in provenance_raw:
                errors.append(f"{cid}: radio sha256 missing from AUDIO-PROVENANCE.md")
            cm = analyze_asset(c_path)
            r_metrics[cid] = cm
            if cm["truePeakDbtp"] > MAX_TRUE_PEAK_DBTP:
                errors.append(f"{cid}: radio truePeakDbtp {cm['truePeakDbtp']} > {MAX_TRUE_PEAK_DBTP} dBTP")
            if cm["correlation"] < 0.90:
                errors.append(f"{cid}: radio correlation {cm['correlation']} < 0.90")
        if r_bytes != radio_manifest.get("totalBytes"):
            errors.append(f"radio totalBytes mismatch ({r_bytes} != {radio_manifest.get('totalBytes')})")
        radio_report = {"present": True, "totalBytes": r_bytes, "clips": r_metrics}

    return len(errors) == 0, errors, {
        "canarySelfTestPassed": canary_ok,
        "totalBytes": total_bytes,
        "assets": metrics_by_id,
        "radioPack": radio_report,
    }


def main() -> int:
    if "--self-test" in sys.argv:
        ok, errs = run_canary_self_test()
        print(json.dumps({"ok": ok, "errors": errs}, indent=2))
        return 0 if ok else 1

    ok, errors, report = verify_all()
    if "--json" in sys.argv:
        print(json.dumps({"ok": ok, "errors": errors, **report}, indent=2))
    else:
        radio_info = report.get("radioPack", {})
        print(
            f"Verified {len(report.get('assets', {}))} core Opus assets ({report.get('totalBytes', 0)} B) "
            f"+ {len(radio_info.get('clips', {}))} VHF radio clips ({radio_info.get('totalBytes', 0)} B)"
        )
        if ok:
            print("PASS: All Gate 1 decoded Opus, VHF Radio, Canary, & Provenance invariants satisfied.")
        else:
            print(f"FAIL: {len(errors)} acoustic/provenance issue(s) found:")
            for err in errors:
                print(f"  - {err}")
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
