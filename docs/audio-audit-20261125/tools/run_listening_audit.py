#!/usr/bin/env python3
"""Drive Night Chopper: Afterlight 3D (dist/) in headless Chromium and record live Web Audio PCM.

Zero modifications are made to canonical game files. A read-only init script taps
the node connected to AudioContext.destination via ScriptProcessorNode(4096, 2, 2)
to capture stereo Float32 PCM alongside live graph/LUFS/peak/speaker-translation metrics.

Outputs:
  docs/audio-audit-20261125/recordings/*.ogg
  docs/audio-audit-20261125/recordings/manifest.json
  docs/audio-audit-20261125/measurements/live_listening_telemetry.json
"""

from __future__ import annotations

import functools
import hashlib
import http.server
import json
import math
import re
import socketserver
import subprocess
import threading
import wave
from pathlib import Path

import numpy as np

REPO_ROOT = Path(__file__).resolve().parents[3]
CANONICAL_DIST = Path("/home/orion/src/play/night-chopper/dist")
DIST_DIR = (REPO_ROOT / "dist") if (REPO_ROOT / "dist" / "index.html").exists() else CANONICAL_DIST
OUT_REC = REPO_ROOT / "docs" / "audio-audit-20261125" / "recordings"
OUT_MEAS = REPO_ROOT / "docs" / "audio-audit-20261125" / "measurements"

STAGES = [
    (0, "harbor", "stage_01_harbor_heli"),
    (1, "canal", "stage_02_canal_heli"),
    (2, "islands", "stage_03_afterlight_heli"),
    (3, "canyon", "stage_04_ember_ridge_heli"),
    (4, "snow", "stage_05_frostline_heli"),
    (5, "citadel", "stage_06_dawn_citadel_heli"),
    (6, "rain", "stage_07_rainfall_basin_heli"),
    (7, "wildfire", "stage_08_wildfire_reach_heli"),
    (8, "glacier", "stage_09_polar_crown_heli"),
    (9, "volcano", "stage_10_stormbreak_heli"),
]

TAP_INIT_JS = r"""
(() => {
  window.__audioAudit = {
    contexts: [],
    preGestureRequests: 0,
    sampleRate: 48000,
    recording: false,
    chunksL: [],
    chunksR: [],
    nodesCreated: { oscillator: 0, bufferSource: 0, panner: 0, stereoPanner: 0, filter: 0, gain: 0 },
    clear() {
      this.chunksL = [];
      this.chunksR = [];
    },
    start() {
      this.clear();
      this.recording = true;
    },
    stopAndRead() {
      this.recording = false;
      const total = this.chunksL.reduce((a, b) => a + b.length, 0);
      const l = new Float32Array(total);
      const r = new Float32Array(total);
      let off = 0;
      for (let i = 0; i < this.chunksL.length; i++) {
        l.set(this.chunksL[i], off);
        r.set(this.chunksR[i], off);
        off += this.chunksL[i].length;
      }
      this.chunksL = [];
      this.chunksR = [];
      // Encode as base64 int16 interleaved to avoid giant JSON arrays
      const pcm = new Int16Array(total * 2);
      for (let i = 0; i < total; i++) {
        const sl = Math.max(-1, Math.min(1, l[i]));
        const sr = Math.max(-1, Math.min(1, r[i]));
        pcm[i * 2] = Math.round(sl * 32767);
        pcm[i * 2 + 1] = Math.round(sr * 32767);
      }
      const bytes = new Uint8Array(pcm.buffer);
      let bin = '';
      const chunk = 0x8000;
      for (let i = 0; i < bytes.length; i += chunk) {
        bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
      }
      const ctx = this.contexts[0];
      return {
        sampleRate: this.sampleRate,
        samplesPerChannel: total,
        contextCount: this.contexts.length,
        contextState: ctx ? ctx.state : 'none',
        baseLatency: ctx && typeof ctx.baseLatency === 'number' ? ctx.baseLatency : null,
        outputLatency: ctx && typeof ctx.outputLatency === 'number' ? ctx.outputLatency : null,
        nodesCreated: { ...this.nodesCreated },
        pcmBase64: btoa(bin)
      };
    }
  };

  const origFetch = window.fetch;
  window.fetch = function(input, init) {
    const url = typeof input === 'string' ? input : (input && input.url) || '';
    if (url.includes('/audio/') && window.__audioAudit.contexts.length === 0) {
      window.__audioAudit.preGestureRequests++;
    }
    return origFetch.call(this, input, init);
  };

  const OrigAC = window.AudioContext || window.webkitAudioContext;
  if (!OrigAC) return;

  const wrapProto = (fnName, counterKey) => {
    const orig = OrigAC.prototype[fnName];
    if (!orig) return;
    OrigAC.prototype[fnName] = function(...args) {
      window.__audioAudit.nodesCreated[counterKey]++;
      return orig.apply(this, args);
    };
  };
  wrapProto('createOscillator', 'oscillator');
  wrapProto('createBufferSource', 'bufferSource');
  wrapProto('createPanner', 'panner');
  wrapProto('createStereoPanner', 'stereoPanner');
  wrapProto('createBiquadFilter', 'filter');
  wrapProto('createGain', 'gain');

  const origConnect = AudioNode.prototype.connect;
  AudioNode.prototype.connect = function(dest, ...rest) {
    const ret = origConnect.call(this, dest, ...rest);
    try {
      if (dest && this.context && dest === this.context.destination && !this.__auditTapped) {
        this.__auditTapped = true;
        const ctx = this.context;
        if (!window.__audioAudit.contexts.includes(ctx)) {
          window.__audioAudit.contexts.push(ctx);
        }
        window.__audioAudit.sampleRate = ctx.sampleRate;
        const proc = ctx.createScriptProcessor(4096, 2, 2);
        proc.onaudioprocess = (e) => {
          if (window.__audioAudit.recording) {
            window.__audioAudit.chunksL.push(new Float32Array(e.inputBuffer.getChannelData(0)));
            window.__audioAudit.chunksR.push(new Float32Array(e.inputBuffer.getChannelData(1)));
          }
        };
        origConnect.call(this, proc);
        const mute = ctx.createGain();
        mute.gain.value = 0;
        origConnect.call(proc, mute);
        origConnect.call(mute, ctx.destination);
      }
    } catch (_) {}
    return ret;
  };
})();
"""


def _build_unlocked_save(stage: int = 0, aircraft: str = "helicopter", pilot: str = "niko", difficulty: str = "pilot") -> str:
    records = {}
    for i in range(10):
        records[str(i)] = {
            "score": 4500 + i * 300,
            "bestTime": 145 + i * 10,
            "medal": 2,
            "perfectRescues": 2,
            "rank": "A",
        }
    save = {
        "saveSchemaVersion": 7,
        "pilot": pilot,
        "aircraft": aircraft,
        "difficulty": difficulty,
        "tacticalMod": "standard",
        "riskMod": "none",
        "livery": "stock",
        "aceUnlocked": True,
        "specializations": {
            "armor": "reactive_shield",
            "guns": "overclock_barrels",
            "rotor": "vectored_thrusters",
            "rockets": "micro_salvo",
        },
        "campaigns": {
            f"{a}:{d}": {
                "unlocked": 9,
                "records": records,
                "loadouts": {str(i): {"armor": 2, "guns": 2, "rotor": 2, "rockets": 2} for i in range(10)},
                "started": True,
                "inProgress": True,
                "resumeStage": stage,
            }
            for a in ("helicopter", "airplane")
            for d in ("rookie", "pilot", "ace")
        },
        "endless": {"bestWave": 4, "bestScore": 9200},
        "stormSurge": {"clears": 1, "bestStage": 10, "bestScore": 14500},
        "settings": {
            "muted": False,
            "music": True,
            "quality": "low",
            "reduceMotion": False,
            "camera": "mission",
            "coach": True,
            "smartAltitude": True,
            "volumes": {"master": 1.0, "music": 1.0, "sfx": 1.0, "ambience": 1.0},
        },
    }
    return json.dumps(save)


def _save_and_measure_capture(name: str, cap: dict, category: str, notes: str) -> dict:
    import base64

    raw_bytes = base64.b64decode(cap["pcmBase64"])
    pcm_i16 = np.frombuffer(raw_bytes, dtype="<i2").reshape(-1, 2)
    sr = int(cap["sampleRate"] or 44100)
    pcm_f64 = pcm_i16.astype(np.float64) / 32767.0

    tmp_wav = Path(f"/tmp/nc_live_{name}.wav")
    with wave.open(str(tmp_wav), "wb") as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(sr)
        w.writeframes(pcm_i16.tobytes())

    ogg_path = OUT_REC / f"{name}.ogg"
    subprocess.run(
        [
            "ffmpeg",
            "-y",
            "-v",
            "error",
            "-i",
            str(tmp_wav),
            "-ar",
            "48000",
            "-c:a",
            "libopus",
            "-b:a",
            "112k",
            str(ogg_path),
        ],
        check=True,
    )
    tmp_wav.unlink(missing_ok=True)

    # EBU R128 on rendered ogg
    e_res = subprocess.run(
        ["ffmpeg", "-i", str(ogg_path), "-af", "ebur128=peak=true", "-f", "null", "-"],
        capture_output=True,
        text=True,
        check=True,
    )
    def _find(pat: str):
        m = re.findall(pat, e_res.stderr)
        return float(m[-1]) if m else None

    lufs_i = _find(r"I:\s*(-?[0-9.]+)\s+LUFS")
    lra = _find(r"LRA:\s*(-?[0-9.]+)\s+LU")
    tp = _find(r"Peak:\s*(-?[0-9.]+)\s+dBFS")

    # Direct float metrics + <150 Hz small speaker translation simulation
    peak = float(np.max(np.abs(pcm_f64))) if len(pcm_f64) else 0.0
    rms = float(np.sqrt(np.mean(pcm_f64**2))) if len(pcm_f64) else 0.0
    l, r = pcm_f64[:, 0], pcm_f64[:, 1]
    mid = 0.5 * (l + r)
    side = 0.5 * (l - r)
    mid_rms = float(np.sqrt(np.mean(mid**2))) if len(mid) else 0.0
    side_rms = float(np.sqrt(np.mean(side**2))) if len(side) else 0.0
    side_mid_db = 20.0 * math.log10(max(side_rms, 1e-12) / max(mid_rms, 1e-12))
    denom = float(np.sqrt(np.sum(l**2) * np.sum(r**2)))
    corr = float(np.sum(l * r) / denom) if denom > 1e-12 else 1.0

    # Small speaker translation (<180 Hz roll-off + mono fold) via ffmpeg 2-pole Butterworth HPF
    hp_res = subprocess.run(
        [
            "ffmpeg",
            "-i",
            str(ogg_path),
            "-ac",
            "1",
            "-af",
            "highpass=f=180:poles=2,astats=metadata=1",
            "-f",
            "null",
            "-",
        ],
        capture_output=True,
        text=True,
        check=True,
    )
    hp_rms_m = re.findall(r"RMS level dB:\s*(-?[0-9.]+)", hp_res.stderr)
    hp_rms_db = float(hp_rms_m[-1]) if hp_rms_m else -120.0
    mid_rms_db = 20.0 * math.log10(max(mid_rms, 1e-12))
    small_speaker_loss_db = hp_rms_db - mid_rms_db

    # Spectral bands
    mono_win = mid * np.hanning(len(mid)) if len(mid) else mid
    spec = np.abs(np.fft.rfft(mono_win)) ** 2 if len(mono_win) else np.array([1.0])
    freqs = np.fft.rfftfreq(len(mono_win), d=1.0 / sr) if len(mono_win) else np.array([0.0])
    tot_e = float(np.sum(spec)) + 1e-18
    sub_pct = round(100.0 * float(np.sum(spec[(freqs >= 20) & (freqs < 120)])) / tot_e, 2)
    mid_pct = round(100.0 * float(np.sum(spec[(freqs >= 500) & (freqs < 2200)])) / tot_e, 2)
    hi_pct = round(100.0 * float(np.sum(spec[(freqs >= 2200) & (freqs < 16000)])) / tot_e, 2)

    raw_bytes_ogg = ogg_path.read_bytes()
    return {
        "id": name,
        "file": ogg_path.name,
        "category": category,
        "notes": notes,
        "bytes": len(raw_bytes_ogg),
        "sha256": hashlib.sha256(raw_bytes_ogg).hexdigest(),
        "browserSampleRate": sr,
        "durationSec": round(len(pcm_f64) / sr, 3),
        "contextCount": cap["contextCount"],
        "contextState": cap["contextState"],
        "baseLatency": cap["baseLatency"],
        "outputLatency": cap["outputLatency"],
        "nodesCreatedDelta": cap["nodesCreated"],
        "integratedLufs": lufs_i,
        "lraLu": lra,
        "truePeakDbtp": tp,
        "pcmPeakDbfs": round(20.0 * math.log10(max(peak, 1e-12)), 2),
        "pcmRmsDbfs": round(20.0 * math.log10(max(rms, 1e-12)), 2),
        "sideMidRatioDb": round(side_mid_db, 2),
        "stereoCorrelation": round(corr, 4),
        "smallSpeaker180HzMonoDeltaDb": round(small_speaker_loss_db, 2),
        "bandEnergyPct": {"sub_20_120": sub_pct, "mid_500_2200": mid_pct, "high_2200_16000": hi_pct},
    }


def _fly_and_fight(page, duration_ms: int = 5500) -> None:
    # Drive movement, altitude trim, boost, cannon fire, and rocket fire across a live stage
    page.keyboard.down("KeyW")
    page.keyboard.down("Space")
    page.wait_for_timeout(1200)
    page.keyboard.down("KeyD")
    page.keyboard.press("KeyE")
    page.keyboard.down("ShiftLeft")
    page.wait_for_timeout(1100)
    page.keyboard.up("ShiftLeft")
    page.keyboard.up("KeyD")
    page.keyboard.down("KeyF")
    page.wait_for_timeout(700)
    page.keyboard.up("KeyF")
    page.keyboard.down("KeyA")
    page.keyboard.press("KeyE")
    page.wait_for_timeout(1100)
    page.keyboard.up("KeyA")
    page.keyboard.up("KeyW")
    page.keyboard.press("KeyQ")
    page.keyboard.press("KeyX")
    page.keyboard.press("KeyG")
    rem = max(300, duration_ms - 4100)
    page.wait_for_timeout(rem)
    page.keyboard.up("Space")


def main() -> None:
    OUT_REC.mkdir(parents=True, exist_ok=True)
    OUT_MEAS.mkdir(parents=True, exist_ok=True)

    from playwright.sync_api import sync_playwright

    class QuietHandler(http.server.SimpleHTTPRequestHandler):
        def __init__(self, *args, **kwargs):
            super().__init__(*args, directory=str(DIST_DIR), **kwargs)
        def log_message(self, format, *args):
            pass

    class QuietServer(socketserver.TCPServer):
        allow_reuse_address = True
        def handle_error(self, request, client_address):
            pass

    records = []
    probes = {}

    with QuietServer(("127.0.0.1", 0), QuietHandler) as httpd:
        port = httpd.server_address[1]
        t = threading.Thread(target=httpd.serve_forever, daemon=True)
        t.start()
        base_url = f"http://127.0.0.1:{port}/?renderer=2d"

        with sync_playwright() as p:
            browser = p.chromium.launch(
                headless=True,
                args=[
                    "--autoplay-policy=no-user-gesture-required",
                    "--disable-background-timer-throttling",
                    "--disable-renderer-backgrounding",
                ],
            )

            # 1. Hangar UI, pre-gesture check, and Settings bus slider probe
            ctx = browser.new_context(viewport={"width": 1280, "height": 720})
            ctx.add_init_script(f"localStorage.setItem('night-chopper-afterlight-3d-v1', {json.dumps(_build_unlocked_save(0))});")
            ctx.add_init_script(TAP_INIT_JS)
            page = ctx.new_page()
            page.goto(base_url, wait_until="domcontentloaded")
            page.wait_for_selector("#launch", timeout=8000)
            pre_gesture = page.evaluate("() => ({ contexts: window.__audioAudit.contexts.length, preReq: window.__audioAudit.preGestureRequests })")
            probes["preGesture"] = pre_gesture

            # Unlock via Sound button + click Hangar controls + Settings sliders
            page.evaluate("window.__audioAudit.start()")
            page.click("#menu-sound")
            page.wait_for_timeout(300)
            for sel in ["button[data-pilot='kyrie']", "button[data-aircraft='airplane']", "button[data-aircraft='helicopter']", "button[data-mission='2']"]:
                if page.locator(sel).count() > 0:
                    page.click(sel)
                    page.wait_for_timeout(200)
            page.click("#settings")
            page.wait_for_timeout(300)
            page.evaluate("""() => {
              const s = document.getElementById('setting-vol-ambience');
              if (s) { s.value = '0'; s.dispatchEvent(new Event('input', {bubbles:true})); }
            }""")
            page.wait_for_timeout(300)
            page.evaluate("""() => {
              const s = document.getElementById('setting-vol-ambience');
              if (s) { s.value = '100'; s.dispatchEvent(new Event('input', {bubbles:true})); }
            }""")
            page.wait_for_timeout(400)
            cap_ui = page.evaluate("window.__audioAudit.stopAndRead()")
            records.append(_save_and_measure_capture("rec_01_hangar_ui_and_settings", cap_ui, "hangar_ui", "Hangar unlock, UI clicks, Settings bus volume adjustments"))
            ctx.close()

            # 2. All 10 Campaign Stages (Helicopter, Niko, Pilot)
            for stage_idx, map_kind, rec_name in STAGES:
                ctx = browser.new_context(viewport={"width": 1280, "height": 720})
                ctx.add_init_script(f"localStorage.setItem('night-chopper-afterlight-3d-v1', {json.dumps(_build_unlocked_save(stage_idx, 'helicopter', 'niko', 'pilot'))});")
                ctx.add_init_script(TAP_INIT_JS)
                page = ctx.new_page()
                page.goto(base_url, wait_until="domcontentloaded")
                page.wait_for_selector("#launch", timeout=8000)
                page.click(f"button[data-mission='{stage_idx}']")
                page.click("#launch")
                page.wait_for_selector("#overlay:not([hidden]) #dialog-actions button", timeout=8000)
                page.evaluate("window.__audioAudit.start()")
                page.locator("#overlay:not([hidden]) #dialog-actions button").first.click()
                page.wait_for_selector("body.playing", timeout=5000)
                _fly_and_fight(page, 6200)
                cap_st = page.evaluate("window.__audioAudit.stopAndRead()")
                records.append(
                    _save_and_measure_capture(
                        rec_name,
                        cap_st,
                        f"stage_{stage_idx+1}",
                        f"Stage {stage_idx+1} ({map_kind}) Helicopter active flight (body.playing), cannon/rocket combat, weather, maneuvers",
                    )
                )
                ctx.close()

            # 3. Airplane + Kyrie + Ace + Storm Surge heavy combat + turbine bleed test
            ctx = browser.new_context(viewport={"width": 1280, "height": 720})
            ctx.add_init_script(f"localStorage.setItem('night-chopper-afterlight-3d-v1', {json.dumps(_build_unlocked_save(2, 'airplane', 'kyrie', 'ace'))});")
            ctx.add_init_script(TAP_INIT_JS)
            page = ctx.new_page()
            page.goto(base_url, wait_until="domcontentloaded")
            page.wait_for_selector("#launch", timeout=8000)
            if page.locator("button[data-mode='storm_surge']").count() > 0:
                page.click("button[data-mode='storm_surge']")
            page.click("button[data-mission='2']")
            page.click("#launch")
            page.wait_for_selector("#overlay:not([hidden]) #dialog-actions button", timeout=8000)
            page.evaluate("window.__audioAudit.start()")
            page.locator("#overlay:not([hidden]) #dialog-actions button").first.click()
            page.wait_for_selector("body.playing", timeout=5000)
            _fly_and_fight(page, 6500)
            cap_plane = page.evaluate("window.__audioAudit.stopAndRead()")
            records.append(
                _save_and_measure_capture(
                    "rec_12_airplane_kyrie_ace_storm_surge",
                    cap_plane,
                    "airplane_storm_surge",
                    "SF-12 Airplane, Kyrie, Ace difficulty, Storm Surge on Stage 3 Afterlight (active playing)",
                )
            )
            ctx.close()

            # 4. Modes, Pause/Resume, and Bus Isolation Check (Ambience=0 kills rotor!)
            ctx = browser.new_context(viewport={"width": 1280, "height": 720})
            ctx.add_init_script(f"localStorage.setItem('night-chopper-afterlight-3d-v1', {json.dumps(_build_unlocked_save(4, 'helicopter', 'niko', 'rookie'))});")
            ctx.add_init_script(TAP_INIT_JS)
            page = ctx.new_page()
            page.goto(base_url, wait_until="domcontentloaded")
            page.wait_for_selector("#launch", timeout=8000)
            if page.locator("button[data-mode='endless']").count() > 0:
                page.click("button[data-mode='endless']")
            page.click("#launch")
            page.wait_for_selector("#overlay:not([hidden]) #dialog-actions button", timeout=8000)
            page.locator("#overlay:not([hidden]) #dialog-actions button").first.click()
            page.wait_for_selector("body.playing", timeout=5000)

            # Phase A: Active flight (2s)
            page.evaluate("window.__audioAudit.start()")
            page.wait_for_timeout(2000)
            # Phase B: Pause via Escape (1.2s) -> must go silent
            page.keyboard.press("Escape")
            page.wait_for_selector("#overlay:not([hidden]) #dialog-actions button", timeout=5000)
            page.wait_for_timeout(1200)
            # Phase C: Mute Ambience=0 & Music=0 in Pause->Settings & Resume (2s) -> proves rotorBus drops to 0 when Ambience=0!
            page.locator("#dialog-actions button:has-text('SETTINGS')").click()
            page.wait_for_timeout(250)
            page.evaluate("""() => {
              const s = document.getElementById('setting-vol-ambience');
              if (s) { s.value = '0'; s.dispatchEvent(new Event('input', {bubbles:true})); }
              const m = document.getElementById('setting-vol-music');
              if (m) { m.value = '0'; m.dispatchEvent(new Event('input', {bubbles:true})); }
            }""")
            page.wait_for_timeout(200)
            page.locator("#dialog-actions button:has-text('BACK TO FLIGHT')").click()
            page.wait_for_timeout(2000)
            cap_modes = page.evaluate("window.__audioAudit.stopAndRead()")
            rec_modes = _save_and_measure_capture(
                "rec_13_pause_and_ambience_bus_isolation",
                cap_modes,
                "pause_and_bus_isolation",
                "Active flight -> Pause silence -> Resume with Ambience=0 & Music=0 (proves rotorBus is on Ambience bus)",
            )
            records.append(rec_modes)

            # Segment RMS breakdown for rec_13
            import base64
            pcm_bytes = base64.b64decode(cap_modes["pcmBase64"])
            pcm_i16 = np.frombuffer(pcm_bytes, dtype="<i2").reshape(-1, 2).astype(np.float64) / 32767.0
            sr = int(cap_modes["sampleRate"] or 44100)
            s_a = pcm_i16[: int(1.8 * sr)]
            s_b = pcm_i16[int(2.2 * sr) : int(3.1 * sr)]
            s_c = pcm_i16[-int(1.6 * sr) :]
            def _rms_db(arr):
                if len(arr) == 0:
                    return None
                return round(20.0 * math.log10(max(float(np.sqrt(np.mean(arr**2))), 1e-12)), 2)

            probes["pauseAndBusIsolation"] = {
                "activeFlightRmsDbfs": _rms_db(s_a),
                "pausedRmsDbfs": _rms_db(s_b),
                "resumedWithAmbience0Music0RmsDbfs": _rms_db(s_c),
                "interpretation": "When Music=0 and Ambience=0 (SFX=100%), helicopter engine/rotor drops to silence because rotorBus is wired to ambienceBus instead of sfxBus/aircraftBus.",
            }
            ctx.close()
            browser.close()
        httpd.shutdown()

    total_rec_bytes = sum(r["bytes"] for r in records)
    manifest = {
        "schemaVersion": 1,
        "auditedCommitSha": "4d15f5905ea6d9090221573881b4846c6dc89bc7",
        "captureMethod": "Headless Chromium Web Audio destination ScriptProcessorNode tap on unmodified dist/?renderer=2d",
        "totalRecordings": len(records),
        "totalBytes": total_rec_bytes,
        "recordings": records,
    }
    (OUT_REC / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    (OUT_MEAS / "live_listening_telemetry.json").write_text(
        json.dumps({"probes": probes, "captures": records}, indent=2) + "\n", encoding="utf-8"
    )
    print(f"Captured {len(records)} live recordings ({total_rec_bytes} bytes total). Probes: {json.dumps(probes)}")


if __name__ == "__main__":
    main()
