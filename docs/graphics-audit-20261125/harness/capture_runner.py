#!/usr/bin/env python3
"""Playwright multi-angle visual capture and telemetry suite for Night Chopper v7.0.0."""

import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from playwright.sync_api import sync_playwright

AUDIT_DIR = Path(__file__).resolve().parents[1]
RAW_DIR = AUDIT_DIR / "evidence" / "raw"
TELEMETRY_PATH = AUDIT_DIR / "telemetry" / "live-render-metrics.json"

CHROME_ARGS = [
    "--headless=new",
    "--ignore-gpu-blocklist",
    "--enable-webgl",
    "--enable-gpu-rasterization",
    "--disable-background-timer-throttling",
    "--disable-renderer-backgrounding",
]


def image_stats(png_path: Path):
    with Image.open(png_path) as im:
        rgb = np.asarray(im.convert("RGB"), dtype=np.float32) / 255.0
    lum = 0.2126 * rgb[:, :, 0] + 0.7152 * rgb[:, :, 1] + 0.0722 * rgb[:, :, 2]
    p5, p50, p95, p99 = [float(np.percentile(lum, p)) for p in (5, 50, 95, 99)]
    sat = np.max(rgb, axis=2) - np.min(rgb, axis=2)
    return {
        "width": int(rgb.shape[1]),
        "height": int(rgb.shape[0]),
        "bytes": png_path.stat().st_size,
        "meanLum": round(float(lum.mean()), 4),
        "p05Lum": round(p5, 4),
        "p50Lum": round(p50, 4),
        "p95Lum": round(p95, 4),
        "p99Lum": round(p99, 4),
        "dynamicRangeP95P05": round(p95 / max(p5, 0.004), 2),
        "pctClippedWhite": round(float((lum > 0.96).mean() * 100.0), 2),
        "pctCrushedBlack": round(float((lum < 0.03).mean() * 100.0), 2),
        "meanChromaRange": round(float(sat.mean()), 4),
    }


def capture_ui_screens(browser, base_url: str):
    results = {}
    errors = []

    ctx = browser.new_context(viewport={"width": 1280, "height": 720}, device_scale_factor=1)
    page = ctx.new_page()
    page.on("pageerror", lambda err: errors.append(f"ui:pageerror:{err}"))
    page.on("console", lambda msg: errors.append(f"ui:console:{msg.text}") if msg.type == "error" else None)

    hangar_path = RAW_DIR / "ui-hangar-desktop.png"
    settings_path = RAW_DIR / "ui-settings-modal.png"
    brief_path = RAW_DIR / "ui-briefing-modal.png"
    need_menu = any((not p.exists() or p.stat().st_size < 10000) for p in (hangar_path, settings_path, brief_path))

    if need_menu:
        page.goto(f"{base_url}/?highEffects=1", wait_until="networkidle")
        page.wait_for_selector("#menu:not([hidden])", timeout=15000)
        page.wait_for_function("() => document.querySelector('#launch') && !document.querySelector('#launch').disabled", timeout=15000)
        page.wait_for_timeout(1600)

        if not hangar_path.exists() or hangar_path.stat().st_size < 10000:
            page.screenshot(path=str(hangar_path))
        if not settings_path.exists() or settings_path.stat().st_size < 10000:
            page.evaluate("""() => {
                const btn = document.querySelector('#specialization-toggle, [data-action="toggle-specializations"], .spec-toggle');
                if (btn) btn.click();
            }""")
            page.wait_for_timeout(350)
            page.click("#settings")
            page.wait_for_timeout(400)
            page.screenshot(path=str(settings_path))
            page.keyboard.press("Escape")
            page.wait_for_timeout(250)
        if not brief_path.exists() or brief_path.stat().st_size < 10000:
            page.click("#launch", force=True)
            page.wait_for_selector("#overlay:not([hidden])", timeout=10000)
            page.wait_for_timeout(450)
            page.screenshot(path=str(brief_path))

    results["ui-hangar-desktop"] = image_stats(hangar_path)
    results["ui-settings-modal"] = image_stats(settings_path)
    results["ui-briefing-modal"] = image_stats(brief_path)

    # Measure Stage 1 HUD layout directly on /?autostart=1&stage=0
    page.goto(f"{base_url}/?autostart=1&stage=0", wait_until="networkidle")
    page.wait_for_timeout(1200)
    hud_metrics = page.evaluate("""() => {
        const hud = document.querySelector('#hud');
        const panels = [...document.querySelectorAll('#hud > div, #hud > header, #hud section, .hud-card, .flight-alerts > *, .world-label:not([hidden])')];
        const vw = window.innerWidth, vh = window.innerHeight;
        let area = 0;
        const boxes = [];
        for (const el of panels) {
            const st = getComputedStyle(el);
            if (st.display === 'none' || st.visibility === 'hidden' || el.hidden) continue;
            const r = el.getBoundingClientRect();
            if (r.width <= 0 || r.height <= 0) continue;
            // Only count leaf-ish visible cards
            if (el.id === 'hud') continue;
            area += r.width * r.height;
            boxes.push({ id: el.id || el.className, w: Math.round(r.width), h: Math.round(r.height), x: Math.round(r.left), y: Math.round(r.top) });
        }
        return { viewport: [vw, vh], panelCount: boxes.length, approxHudAreaPct: Number(((area / (vw * vh)) * 100).toFixed(2)), boxes: boxes.slice(0, 20) };
    }""")
    results["desktop_hud_layout"] = hud_metrics

    # Toggle NVG visor on Stage 3 via autostart (standard path without SwiftShader highEffects stripe smear)
    visor_path = RAW_DIR / "ui-visor-nvg.png"
    if not visor_path.exists() or visor_path.stat().st_size < 10000:
        page.goto(f"{base_url}/?autostart=1&stage=2", wait_until="networkidle")
        page.wait_for_timeout(1200)
        page.keyboard.press("n")
        page.wait_for_timeout(450)
        page.screenshot(path=str(visor_path))
    results["ui-visor-nvg"] = image_stats(visor_path)
    ctx.close()

    # Mobile portrait & landscape captures
    for label, vw, vh in [("ui-mobile-portrait-390x844", 390, 844), ("ui-mobile-landscape-844x390", 844, 390)]:
        out = RAW_DIR / f"{label}.png"
        if not out.exists() or out.stat().st_size < 10000:
            mctx = browser.new_context(viewport={"width": vw, "height": vh}, has_touch=True, is_mobile=True, device_scale_factor=2)
            mpage = mctx.new_page()
            mpage.on("pageerror", lambda err: errors.append(f"{label}:pageerror:{err}"))
            mpage.goto(f"{base_url}/?autostart=1&stage=0", wait_until="networkidle")
            mpage.wait_for_timeout(1400)
            mpage.screenshot(path=str(out))
            mctx.close()
        results[label] = image_stats(out)

    return results, errors


def capture_stages_and_assets(browser, base_url: str):
    errors = []
    stage_records = []
    asset_records = {}

    # Gameplay HUD captures on real /?autostart=1&stage=N
    ctx = browser.new_context(viewport={"width": 1280, "height": 720}, device_scale_factor=1)
    page = ctx.new_page()
    page.on("pageerror", lambda err: errors.append(f"gameplay:pageerror:{err}"))
    page.on("console", lambda msg: errors.append(f"gameplay:console:{msg.text}") if msg.type == "error" else None)

    gameplay_stats = {}
    for stage in range(10):
        out = RAW_DIR / f"stage-{stage + 1:02d}-gameplay-hud.png"
        if not out.exists() or out.stat().st_size < 10000:
            page.goto(f"{base_url}/?autostart=1&stage={stage}", wait_until="networkidle")
            page.wait_for_timeout(2000)
            page.screenshot(path=str(out))
        gameplay_stats[stage] = image_stats(out)

    # Now load deterministic audit-harness.html for clean-vista, low-hover closeup, boss+VFX, and hero aircraft
    harness_url = f"{base_url}/docs/graphics-audit-20261125/harness/audit-harness.html"
    page.goto(harness_url, wait_until="networkidle")
    page.wait_for_function("() => window.__ncAuditReady === true", timeout=20000)

    for stage in range(10):
        rec = {"stage": stage + 1, "gameplayHudStats": gameplay_stats[stage], "modes": {}}
        for mode, fname in [
            ("vista", f"stage-{stage + 1:02d}-clean-vista.png"),
            ("closeup", f"stage-{stage + 1:02d}-low-hover-closeup.png"),
            ("boss", f"stage-{stage + 1:02d}-boss-and-vfx.png"),
        ]:
            tel = page.evaluate("args => window.__ncAudit.configureScene(args)", {"stage": stage, "mode": mode, "aircraft": "helicopter", "pilot": "niko", "time": 10.5})
            page.wait_for_timeout(150)
            out = RAW_DIR / fname
            page.screenshot(path=str(out))
            rec["modes"][mode] = {"telemetry": tel, "imageStats": image_stats(out), "file": f"evidence/raw/{fname}"}
        stage_records.append(rec)

    # Close-up hero aircraft & shield/rotor diagnostics
    for label, args in [
        ("asset-heli-niko-closeup", {"stage": 0, "mode": "aircraft_closeup", "aircraft": "helicopter", "pilot": "niko", "time": 8.0}),
        ("asset-plane-kyrie-closeup", {"stage": 3, "mode": "aircraft_closeup", "aircraft": "airplane", "pilot": "kyrie", "time": 8.0}),
        ("asset-heli-shield-and-rotors", {"stage": 2, "mode": "shield_closeup", "aircraft": "helicopter", "pilot": "niko", "time": 8.0}),
    ]:
        tel = page.evaluate("args => window.__ncAudit.configureScene(args)", args)
        page.wait_for_timeout(150)
        out = RAW_DIR / f"{label}.png"
        page.screenshot(path=str(out))
        asset_records[label] = {"telemetry": tel, "imageStats": image_stats(out), "file": f"evidence/raw/{label}.png"}

    ctx.close()
    return stage_records, asset_records, errors


def main():
    if len(sys.argv) < 2:
        print("Usage: capture_runner.py <base_url>", file=sys.stderr)
        sys.exit(2)
    base_url = sys.argv[1].rstrip("/")
    RAW_DIR.mkdir(parents=True, exist_ok=True)
    TELEMETRY_PATH.parent.mkdir(parents=True, exist_ok=True)

    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path="/usr/bin/google-chrome", headless=True, args=CHROME_ARGS)
        try:
            ui_results, ui_errors = capture_ui_screens(browser, base_url)
            stage_records, asset_records, stage_errors = capture_stages_and_assets(browser, base_url)
        finally:
            browser.close()

    report = {
        "baseUrl": base_url,
        "ui": ui_results,
        "stages": stage_records,
        "heroAssets": asset_records,
        "errors": ui_errors + stage_errors,
    }
    TELEMETRY_PATH.write_text(json.dumps(report, indent=2), encoding="utf-8")
    print(f"Captured {len(ui_results)} UI metrics, {len(stage_records)} stages x 4 views, {len(asset_records)} asset closeups. Errors: {len(report['errors'])}")


if __name__ == "__main__":
    main()
