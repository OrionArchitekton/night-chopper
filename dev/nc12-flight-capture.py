"""Scripted Harbor Lights flight through unmodified, locally served production files.

Requires Python Playwright and a Chromium binary. Run separately for the approved
and candidate dist directories. Select --video for the 10 fps High frame sequences.
"""
import argparse
import base64
import functools
import hashlib
import http.server
import json
import shutil
import threading
from pathlib import Path

from playwright.sync_api import sync_playwright

VIEWPORT = {"width": 1120, "height": 700}
PROBE = Path(__file__).with_name("nc12-flight-probe.js")
# The schedule and checkpoint names are shared by every build and graphics mode.
SEGMENTS = [(90, "d"), (142, "w"), (156, "wa"), (202, ""), (244, "d"),
            (273, "s"), (282, "sa"), (303, "s"), (312, "")]
VIEWS = {6: "launch", 38: "offices", 133: "crane", 172: "signal-house",
         274: "freight-yard", 298: "berth"}

STATUS = """() => {
  const id = value => document.getElementById(value);
  const gl = id('game-canvas').getContext('webgl2');
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const profile = JSON.parse(localStorage.getItem('night-chopper-afterlight-3d-v1'));
  const probe = window.nc12Probe;
  return {position: probe.position, viewMatrix: probe.viewMatrix, passes: probe.passes,
    crew: id('crew-count').textContent.trim(), health: id('health').textContent,
    clock: id('flight-timer').innerText, flightVisible: !id('hud').hidden,
    district: id('district-label').textContent, objective: id('objective').textContent,
    aircraft: profile.aircraft, quality: profile.settings.quality, reduced: profile.settings.reduceMotion,
    labels: Array.from(id('world-labels').children).filter(el => !el.hidden).map(el => el.innerText),
    focused: document.hasFocus(), visibility: document.visibilityState, glError: gl.getError(),
    buffer:[gl.drawingBufferWidth,gl.drawingBufferHeight], dpr: devicePixelRatio,
    renderer:info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)};
}"""


class Handler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def screenshot(cdp, path, fmt):
    options = {"format": fmt, "fromSurface": True, "optimizeForSpeed": True}
    if fmt == "jpeg":
        options["quality"] = 93
    image = cdp.send("Page.captureScreenshot", options)
    path.write_bytes(base64.b64decode(image["data"]))


def capture(page, context, args, url):
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("requestfailed", lambda request: errors.append(f"{request.failure}: {request.url}"))
    page.on("response", lambda res: errors.append(f"{res.status}: {res.url}") if res.status >= 400 else None)
    page.goto(url, wait_until="networkidle")
    page.wait_for_selector("#launch")
    page.evaluate("document.fonts.ready")
    page.locator("#launch").evaluate("(el) => el.click()")
    page.wait_for_selector("#dialog-actions button", state="attached")
    page.evaluate("nc12Probe.advance()")
    fly = page.locator("#dialog-actions button").first
    assert "FLY" in fly.text_content().upper()
    fly.evaluate("(el) => el.click()")
    page.wait_for_load_state("networkidle")
    cdp = context.new_cdp_session(page)
    positions, views, matrices = [], {}, []
    held = set()
    frames = args.output / "frames"
    if args.video:
        frames.mkdir(exist_ok=True)
    key_changes = {stop for stop, _ in SEGMENTS}
    last = SEGMENTS[-1][0]
    video_steps = set(range(2, last + 1, 2)) if args.video else set()
    requested = sorted(set(VIEWS) | key_changes | video_steps)
    previous = 0
    for step in requested:
        keys = set(next(keys for stop, keys in SEGMENTS if step <= stop))
        for key in sorted(held - keys):
            page.keyboard.up(key)
        for key in sorted(keys - held):
            page.keyboard.down(key)
        held = keys
        present = step in VIEWS or step in video_steps
        states = page.evaluate("""([count, present]) => {
          const states = [];
          for (let i = 1; i <= count; i++)
            states.push([nc12Probe.advance(present && i === count), nc12Probe.viewMatrix]);
          return states;
        }""", [step-previous, present])
        for position, matrix in states:
            assert position and matrix and len(matrix) == 16, (step, position, matrix)
            positions.append(position)
            matrices.append(matrix)
        previous = step
        if step in video_steps:
            screenshot(cdp, frames / f"{step:04d}.jpg", "jpeg")
        if step in VIEWS:
            status = page.evaluate(STATUS)
            assert status["flightVisible"] and status["focused"] and status["visibility"] == "visible", status
            assert status["quality"] == args.quality and status["reduced"] == args.reduced, status
            assert "HARBOR LIGHTS" in status["district"].upper() and status["aircraft"] == "helicopter", status
            assert status["glError"] == 0 and status["passes"]["canvas"]["triangles"] > 0, status
            name = VIEWS[step]
            image = args.output / (name + ".png")
            screenshot(cdp, image, "png")
            status.update(step=step, timeSeconds=step * .05, imageSha256=digest(image))
            views[name] = status
            print(f"{name} {step * .05:.2f}s {position} {status['passes']}", flush=True)
    assert not errors, errors
    return {"positions": positions, "viewMatrices": matrices, "views": views, "pageErrors": errors}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("dist", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--quality", choices=["high", "low"], required=True)
    parser.add_argument("--reduced", action="store_true")
    parser.add_argument("--video", action="store_true")
    parser.add_argument("--chromium", default=shutil.which("chromium"))
    args = parser.parse_args()
    assert (args.dist / "index.html").is_file(), args.dist
    args.output.mkdir(parents=True, exist_ok=True)
    handler = functools.partial(Handler, directory=str(args.dist.resolve()))
    profile = {"best": 0, "campaigns": {}, "pilot": "niko", "aircraft": "helicopter",
               "difficulty": "rookie", "settings": {"muted": True, "music": False, "coach": False,
               "quality": args.quality, "reduceMotion": args.reduced}}
    with http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler) as server, sync_playwright() as pw:
        threading.Thread(target=server.serve_forever, daemon=True).start()
        url = f"http://127.0.0.1:{server.server_port}/"
        browser = pw.chromium.launch(executable_path=args.chromium, args=[
            "--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--use-gl=angle", "--no-sandbox",
            "--single-process", "--no-zygote", "--in-process-gpu", "--disable-dev-shm-usage"])
        try:
            with browser.new_context(viewport=VIEWPORT, device_scale_factor=1,
                                     reduced_motion="reduce" if args.reduced else "no-preference") as ctx:
                ctx.add_init_script(path=PROBE)
                ctx.add_init_script("localStorage.setItem('night-chopper-afterlight-3d-v1',JSON.stringify("
                                    + json.dumps(profile) + "))")
                result = capture(ctx.new_page(), ctx, args, url)
                result.update(browser=browser.version, viewport=VIEWPORT, scriptedFrameMs=50, videoSampleMs=100 if args.video else None,
                              frameCount=len(result["positions"]), schedule=SEGMENTS,
                              buildFiles={p.relative_to(args.dist).as_posix(): digest(p)
                                          for p in sorted(args.dist.rglob("*")) if p.is_file()})
                (args.output / "receipt.json").write_text(json.dumps(result, separators=(",", ":")) + "\n")
        finally:
            browser.close()
            server.shutdown()


if __name__ == "__main__":
    main()
