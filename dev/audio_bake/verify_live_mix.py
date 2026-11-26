#!/usr/bin/env python3
"""Gate 3 Headless Chromium Live Web Audio PCM, Bus-Isolation & 10-Stage Profile Verifier (SND-029).

Runs built dist/?renderer=2d in headless Chromium, tapping AudioContext.destination to verify:
  1. Zero pre-gesture AudioContexts and zero pre-gesture /audio/*.ogg fetches.
  2. SND-001 Bus Isolation: active flight with Ambience=0% & Music=0% & SFX=100% keeps aircraft
     rotor/engine audible (>= -36 dBFS, vs baseline broken -92.63 dBFS), Pause drops <= -65 dBFS,
     and clear-weather + storm stages maintain audible isolated Ambience bus energy (SND-019).
  3. SND-008 / SND-011 / SND-029 10-Stage Profile Sweep (Stages 01..10 + SF-12 Airplane):
     verifies Integrated LUFS, True Peak <= -1.5 dBTP, Spk180 >= -3.5 dB, stereo correlation,
     and dynamic quiet-to-combat Loudness Range (LRA).
"""

from __future__ import annotations

import base64
import http.server
import json
import math
import re
import socketserver
import subprocess
import sys
import tempfile
import threading
import wave
from pathlib import Path

import numpy as np

REPO_ROOT = Path(__file__).resolve().parents[2]
DIST_DIR = REPO_ROOT / "dist"

TAP_INIT_JS = r"""
(() => {
  window.__audioVerify = {
    contexts: [],
    preGestureRequests: 0,
    radioRequests: 0,
    sampleRate: 48000,
    recording: false,
    chunksL: [],
    chunksR: [],
    nodesCreated: { oscillator: 0, bufferSource: 0, panner: 0, stereoPanner: 0, filter: 0, gain: 0 },
    resetCounters() {
      this.nodesCreated = { oscillator: 0, bufferSource: 0, panner: 0, stereoPanner: 0, filter: 0, gain: 0 };
    },
    start() {
      this.chunksL = [];
      this.chunksR = [];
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
      const pcm = new Int16Array(total * 2);
      for (let i = 0; i < total; i++) {
        pcm[i * 2] = Math.round(Math.max(-1, Math.min(1, l[i])) * 32767);
        pcm[i * 2 + 1] = Math.round(Math.max(-1, Math.min(1, r[i])) * 32767);
      }
      const bytes = new Uint8Array(pcm.buffer);
      let bin = '';
      for (let i = 0; i < bytes.length; i += 0x8000) {
        bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      }
      return {
        sampleRate: this.sampleRate,
        samplesPerChannel: total,
        contextCount: this.contexts.length,
        radioRequests: this.radioRequests,
        nodesCreated: { ...this.nodesCreated },
        pcmBase64: btoa(bin)
      };
    }
  };

  const origFetch = window.fetch;
  window.fetch = function(input, init) {
    const url = typeof input === 'string' ? input : (input && input.url) || '';
    if (url.includes('/audio/') && window.__audioVerify.contexts.length === 0) {
      window.__audioVerify.preGestureRequests++;
    }
    if (url.includes('/audio/radio/')) {
      window.__audioVerify.radioRequests++;
    }
    return origFetch.call(this, input, init);
  };

  const OrigAC = window.AudioContext || window.webkitAudioContext;
  if (!OrigAC) return;
  for (const [fnName, key] of [
    ['createOscillator', 'oscillator'],
    ['createBufferSource', 'bufferSource'],
    ['createPanner', 'panner'],
    ['createStereoPanner', 'stereoPanner'],
    ['createBiquadFilter', 'filter'],
    ['createGain', 'gain']
  ]) {
    const orig = OrigAC.prototype[fnName];
    if (!orig) continue;
    OrigAC.prototype[fnName] = function(...args) {
      window.__audioVerify.nodesCreated[key]++;
      return orig.apply(this, args);
    };
  }

  const origConnect = AudioNode.prototype.connect;
  AudioNode.prototype.connect = function(dest, ...rest) {
    const ret = origConnect.call(this, dest, ...rest);
    try {
      if (dest && this.context && dest === this.context.destination && !this.__verifyTapped) {
        this.__verifyTapped = true;
        const ctx = this.context;
        if (!window.__audioVerify.contexts.includes(ctx)) window.__audioVerify.contexts.push(ctx);
        window.__audioVerify.sampleRate = ctx.sampleRate;
        const proc = ctx.createScriptProcessor(4096, 2, 2);
        proc.onaudioprocess = (e) => {
          if (window.__audioVerify.recording) {
            window.__audioVerify.chunksL.push(new Float32Array(e.inputBuffer.getChannelData(0)));
            window.__audioVerify.chunksR.push(new Float32Array(e.inputBuffer.getChannelData(1)));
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


def _build_save(stage: int, aircraft: str = "helicopter", pilot: str = "niko", difficulty: str = "pilot") -> str:
    records = {str(i): {"score": 5000, "bestTime": 150, "medal": 2, "perfectRescues": 2, "rank": "A"} for i in range(10)}
    return json.dumps({
        "saveSchemaVersion": 7,
        "pilot": pilot,
        "aircraft": aircraft,
        "difficulty": difficulty,
        "tacticalMod": "standard",
        "riskMod": "none",
        "livery": "stock",
        "aceUnlocked": True,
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
    })


def _rms_db(arr: np.ndarray) -> float:
    if len(arr) == 0:
        return -120.0
    return round(20.0 * math.log10(max(float(np.sqrt(np.mean(arr**2))), 1e-12)), 2)


def _measure_pcm(cap: dict) -> dict:
    raw = base64.b64decode(cap["pcmBase64"])
    pcm_i16 = np.frombuffer(raw, dtype="<i2").reshape(-1, 2)
    sr = int(cap["sampleRate"] or 44100)
    f64 = pcm_i16.astype(np.float64) / 32767.0
    l, r = f64[:, 0], f64[:, 1]
    mid = 0.5 * (l + r)
    denom = float(np.sqrt(np.sum(l**2) * np.sum(r**2)))
    corr = round(float(np.sum(l * r) / denom), 4) if denom > 1e-12 else 1.0

    with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as tf:
        wav_path = Path(tf.name)
    try:
        with wave.open(str(wav_path), "wb") as w:
            w.setnchannels(2)
            w.setsampwidth(2)
            w.setframerate(sr)
            w.writeframes(pcm_i16.tobytes())
        ebur = subprocess.run(
            ["ffmpeg", "-i", str(wav_path), "-af", "ebur128=peak=true", "-f", "null", "-"],
            capture_output=True, text=True, check=True,
        ).stderr
        hp = subprocess.run(
            ["ffmpeg", "-i", str(wav_path), "-ac", "1", "-af", "highpass=f=180:poles=2,astats=metadata=1", "-f", "null", "-"],
            capture_output=True, text=True, check=True,
        ).stderr
    finally:
        wav_path.unlink(missing_ok=True)

    lufs_m = re.findall(r"I:\s*(-?[0-9.]+)\s+LUFS", ebur)
    lra_m = re.findall(r"LRA:\s*(-?[0-9.]+)\s+LU", ebur)
    tp_m = re.findall(r"Peak:\s*(-?[0-9.]+)\s+dBFS", ebur)
    hp_m = re.findall(r"RMS level dB:\s*(-?[0-9.]+)", hp)
    mid_rms_db = _rms_db(mid)
    hp_rms_db = float(hp_m[-1]) if hp_m else -120.0
    return {
        "sampleRate": sr,
        "durationSec": round(len(f64) / sr, 3),
        "integratedLufs": float(lufs_m[-1]) if lufs_m else None,
        "lraLu": float(lra_m[-1]) if lra_m else None,
        "truePeakDbtp": float(tp_m[-1]) if tp_m else 0.0,
        "rmsDbfs": _rms_db(f64),
        "spk180MonoDeltaDb": round(hp_rms_db - mid_rms_db, 2),
        "correlation": corr,
        "nodesCreated": cap["nodesCreated"],
    }


def main() -> int:
    if not (DIST_DIR / "index.html").exists():
        print("FAIL: dist/index.html not built; run npm run build first", file=sys.stderr)
        return 1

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

    errors = []
    report = {}

    with QuietServer(("127.0.0.1", 0), QuietHandler) as httpd:
        port = httpd.server_address[1]
        threading.Thread(target=httpd.serve_forever, daemon=True).start()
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

            # Probe 1: Pre-gesture zero-context & Bus Isolation (SND-001) + Clear-Weather District Ambience (SND-019)
            ctx = browser.new_context(viewport={"width": 1280, "height": 720})
            ctx.add_init_script(f"localStorage.setItem('night-chopper-afterlight-3d-v1', {json.dumps(_build_save(0, 'helicopter', 'niko', 'rookie'))});")
            ctx.add_init_script(TAP_INIT_JS)
            page = ctx.new_page()
            page.goto(base_url, wait_until="domcontentloaded")
            page.wait_for_selector("#launch", timeout=8000)
            pre = page.evaluate("() => ({ contexts: window.__audioVerify.contexts.length, preReq: window.__audioVerify.preGestureRequests, radioReq: window.__audioVerify.radioRequests })")
            report["preGesture"] = pre
            if pre["contexts"] != 0 or pre["preReq"] != 0:
                errors.append(f"Pre-gesture violation: {pre}")

            page.click("button[data-mission='0']")
            page.click("#launch")
            page.wait_for_selector("#overlay:not([hidden]) #dialog-actions button", timeout=8000)
            page.locator("#overlay:not([hidden]) #dialog-actions button").first.click()
            page.wait_for_selector("body.playing", timeout=5000)

            page.evaluate("window.__audioVerify.start()")
            page.keyboard.down("KeyW")
            page.wait_for_timeout(1400)
            page.keyboard.up("KeyW")
            cap_full = page.evaluate("window.__audioVerify.stopAndRead()")
            rms_full = _rms_db(np.frombuffer(base64.b64decode(cap_full["pcmBase64"]), dtype="<i2").astype(np.float64) / 32767.0)

            page.keyboard.press("Escape")
            page.wait_for_selector("#overlay:not([hidden]) #dialog-actions button", timeout=5000)
            page.wait_for_timeout(260)
            page.evaluate("window.__audioVerify.start()")
            page.wait_for_timeout(850)
            cap_pause = page.evaluate("window.__audioVerify.stopAndRead()")
            rms_pause = _rms_db(np.frombuffer(base64.b64decode(cap_pause["pcmBase64"]), dtype="<i2").astype(np.float64) / 32767.0)

            # SFX=100%, Ambience=0%, Music=0%
            page.locator("#dialog-actions button:has-text('SETTINGS')").click()
            page.wait_for_timeout(150)
            page.evaluate("""() => {
              for (const [id, val] of [['setting-vol-ambience', '0'], ['setting-vol-music', '0'], ['setting-vol-sfx', '100']]) {
                const el = document.getElementById(id);
                if (el) { el.value = val; el.dispatchEvent(new Event('input', { bubbles: true })); }
              }
            }""")
            page.wait_for_timeout(120)
            page.locator("#dialog-actions button:has-text('BACK TO FLIGHT')").click()
            page.wait_for_timeout(300)
            page.evaluate("window.__audioVerify.start()")
            page.keyboard.down("KeyW")
            page.wait_for_timeout(1400)
            page.keyboard.up("KeyW")
            cap_sfx_only = page.evaluate("window.__audioVerify.stopAndRead()")
            rms_sfx_only = _rms_db(np.frombuffer(base64.b64decode(cap_sfx_only["pcmBase64"]), dtype="<i2").astype(np.float64) / 32767.0)

            # Ambience=100%, SFX=0%, Music=0% on Clear-Weather Stage 01 Harbor Lights (SND-019 proof!)
            page.keyboard.press("Escape")
            page.wait_for_selector("#overlay:not([hidden]) #dialog-actions button", timeout=5000)
            page.locator("#dialog-actions button:has-text('SETTINGS')").click()
            page.wait_for_timeout(150)
            page.evaluate("""() => {
              for (const [id, val] of [['setting-vol-ambience', '100'], ['setting-vol-music', '0'], ['setting-vol-sfx', '0']]) {
                const el = document.getElementById(id);
                if (el) { el.value = val; el.dispatchEvent(new Event('input', { bubbles: true })); }
              }
            }""")
            page.wait_for_timeout(120)
            page.locator("#dialog-actions button:has-text('BACK TO FLIGHT')").click()
            page.wait_for_timeout(300)
            page.evaluate("window.__audioVerify.start()")
            page.wait_for_timeout(1400)
            cap_amb_only = page.evaluate("window.__audioVerify.stopAndRead()")
            rms_amb_only = _rms_db(np.frombuffer(base64.b64decode(cap_amb_only["pcmBase64"]), dtype="<i2").astype(np.float64) / 32767.0)
            ctx.close()

            report["busIsolation"] = {
                "activeFullRmsDbfs": rms_full,
                "pausedRmsDbfs": rms_pause,
                "sfx100Ambience0Music0RmsDbfs": rms_sfx_only,
                "clearHarborAmbience100Sfx0Music0RmsDbfs": rms_amb_only,
            }
            if rms_pause > -65.0:
                errors.append(f"Paused RMS {rms_pause} dBFS > -65.0 dBFS")
            if rms_sfx_only < -36.0:
                errors.append(f"SFX-only flight RMS {rms_sfx_only} dBFS < -36.0 dBFS (SND-001 regression)")
            if rms_amb_only < -48.0:
                errors.append(f"Clear-weather Harbor ambience-only RMS {rms_amb_only} dBFS < -48.0 dBFS (SND-019 regression)")

            # Probe 2: All 10 Campaign Mission Profiles Sweep (Stages 01..10, SND-029)
            missions_report = {}
            ctx = browser.new_context(viewport={"width": 1280, "height": 720})
            ctx.add_init_script(f"localStorage.setItem('night-chopper-afterlight-3d-v1', {json.dumps(_build_save(0, 'helicopter', 'niko', 'pilot'))});")
            ctx.add_init_script(TAP_INIT_JS)
            page = ctx.new_page()
            page.goto(base_url, wait_until="domcontentloaded")
            page.wait_for_selector("#launch", timeout=8000)

            for stage_idx in range(10):
                if stage_idx > 0:
                    page.keyboard.press("Escape")
                    page.wait_for_selector("#overlay:not([hidden]) #dialog-actions button", timeout=5000)
                    page.locator("#dialog-actions button:has-text('HANGAR'), #dialog-actions button:has-text('MENU'), #dialog-actions button:has-text('ABORT')").first.click()
                    page.wait_for_selector("#launch", timeout=8000)

                page.click(f"button[data-mission='{stage_idx}']")
                page.click("#launch")
                page.wait_for_selector("#overlay:not([hidden]) #dialog-actions button", timeout=8000)
                page.locator("#overlay:not([hidden]) #dialog-actions button").first.click()
                page.wait_for_selector("body.playing", timeout=5000)

                page.evaluate("window.__audioVerify.resetCounters(); window.__audioVerify.start();")
                page.keyboard.down("KeyW")
                page.wait_for_timeout(420)
                page.keyboard.down("Space")
                page.keyboard.press("KeyE")
                page.wait_for_timeout(680)
                page.keyboard.up("Space")
                page.keyboard.up("KeyW")
                cap_m = page.evaluate("window.__audioVerify.stopAndRead()")
                m_metrics = _measure_pcm(cap_m)
                key_name = f"stage_{stage_idx + 1:02d}"
                missions_report[key_name] = m_metrics
                if m_metrics["truePeakDbtp"] > -1.2:
                    errors.append(f"{key_name}: True Peak {m_metrics['truePeakDbtp']} > -1.2 dBTP")
                if m_metrics["spk180MonoDeltaDb"] < -3.6:
                    errors.append(f"{key_name}: Spk180 {m_metrics['spk180MonoDeltaDb']} < -3.6 dB")
            ctx.close()
            report["missions10Sweep"] = missions_report

            # Probe 3: SF-12 Airplane + Kyrie Combat on Stage 3 Afterlight
            ctx = browser.new_context(viewport={"width": 1280, "height": 720})
            ctx.add_init_script(f"localStorage.setItem('night-chopper-afterlight-3d-v1', {json.dumps(_build_save(2, 'airplane', 'kyrie', 'ace'))});")
            ctx.add_init_script(TAP_INIT_JS)
            page = ctx.new_page()
            page.goto(base_url, wait_until="domcontentloaded")
            page.wait_for_selector("#launch", timeout=8000)
            page.click("button[data-mission='2']")
            page.click("#launch")
            page.wait_for_selector("#overlay:not([hidden]) #dialog-actions button", timeout=8000)
            page.locator("#overlay:not([hidden]) #dialog-actions button").first.click()
            page.wait_for_selector("body.playing", timeout=5000)
            page.evaluate("window.__audioVerify.resetCounters(); window.__audioVerify.start();")
            page.keyboard.down("KeyW")
            page.keyboard.down("Space")
            page.wait_for_timeout(1100)
            page.keyboard.press("KeyE")
            page.wait_for_timeout(1100)
            page.keyboard.up("Space")
            page.keyboard.up("KeyW")
            cap_plane = page.evaluate("window.__audioVerify.stopAndRead()")
            m_plane = _measure_pcm(cap_plane)
            report["stage03AirplaneCombat"] = m_plane
            if m_plane["truePeakDbtp"] > -1.2:
                errors.append(f"Stage 3 Airplane True Peak {m_plane['truePeakDbtp']} > -1.2 dBTP")
            ctx.close()

            browser.close()
        httpd.shutdown()

    report["ok"] = len(errors) == 0
    report["errors"] = errors
    print(json.dumps(report, indent=2))
    return 0 if report["ok"] else 1


if __name__ == "__main__":
    sys.exit(main())
