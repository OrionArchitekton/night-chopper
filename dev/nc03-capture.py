"""Render the integrated game in an isolated review build. Requires npm ci, Python
Playwright and Chromium. Example: python dev/nc03-capture.py . /tmp/nc03 after"""
import argparse
import contextlib
import functools
import hashlib
import http.server
import json
from pathlib import Path
import shutil
import subprocess
import tempfile
import threading

from playwright.sync_api import sync_playwright


# Fixed world poses use the game's normal flight camera. No manual play involved.
SHOTS = [
    (0, 'harbor', 71, 28, 435),
    (4, 'frostline', -10, 34, 435),
    (6, 'rainfall', -34, 10, 435),
    (7, 'wildfire', -40, -18, 435),
    (0, 'harbor-skyline', -28, -66, 435),
]
SEED_SCRIPT = """let s=171103;
Math.random=() => ((s=(Math.imul(s,1664525)+1013904223)>>>0)/4294967296);"""


class Handler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


@contextlib.contextmanager
def local_site(directory):
    handler = functools.partial(Handler, directory=str(directory))
    with http.server.ThreadingHTTPServer(('127.0.0.1', 0), handler) as server:
        threading.Thread(target=server.serve_forever, daemon=True).start()
        try:
            yield f'http://127.0.0.1:{server.server_port}'
        finally:
            server.shutdown()


def file_sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def review_build(source, stage_dir, output):
    # Never patch the checkout. Rebuild the actual index + main, with only a
    # review-local control hook and the autonomous animation loop stopped.
    for name in ('src', 'public'):
        shutil.copytree(source / name, stage_dir / name)
    for name in ('index.html', 'package.json', 'package-lock.json', 'vite.config.js'):
        shutil.copy2(source / name, stage_dir / name)
    (stage_dir / 'node_modules').symlink_to(source / 'node_modules', target_is_directory=True)
    entry = stage_dir / 'src/main.js'
    original = entry.read_text()
    anchor = "$('menu').hidden=false;requestAnimationFrame(frame);"
    if original.count(anchor) != 1:
        raise RuntimeError('Verify the production startup entry before capturing')
    hook = Path(__file__).with_name('nc03-capture-hook.js').read_text()
    entry.write_text(original.replace(anchor, "$('menu').hidden=false;") + '\n' + hook)
    build = subprocess.run(['npm', 'run', 'build'], cwd=stage_dir, stdout=subprocess.PIPE,
                           stderr=subprocess.STDOUT, text=True)
    (output / 'capture-build.log').write_text(build.stdout)
    build.check_returncode()
    items = [*sorted((source / 'src').rglob('*')), source / 'index.html', source / 'package-lock.json',
             *sorted((source / 'public').rglob('*'))]
    return {str(p.relative_to(source)): file_sha(p) for p in items if p.is_file()}


def capture(browser, url, output, args):
    rows = []
    for stage, tag, x, z, ticks in SHOTS:
        for quality in ('high', 'low'):
            reduced = args.reduced
            key = f'{tag}-{quality}' + ('-reduced' if reduced else '')
            with browser.new_context(viewport={'width': 1360, 'height': 820},
                                     device_scale_factor=1) as context:
                context.add_init_script(SEED_SCRIPT)
                page = context.new_page()
                errors = []
                page.on('pageerror', lambda error: errors.append(str(error)))
                page.on('console', lambda msg: errors.append(msg.text) if msg.type == 'error' else None)
                page.goto(url, wait_until='load')
                page.wait_for_function("typeof window.captureEnvironment === 'function'")
                row = page.evaluate("cfg => window.captureEnvironment(cfg)", {
                    'stage': stage, 'quality': quality, 'reduced': reduced, 'x': x, 'z': z, 'ticks': ticks})
                if not row['playerInFrame'] or row['quality'] != quality or errors:
                    raise RuntimeError(f'{key}: invalid capture: {errors} {row}')
                if tag == 'wildfire':
                    has_warning = any(h['phase'] == 'warning' for h in row['hazardsInFrame'])
                    if not has_warning or 'HEAT WARNING' not in (row['hudWarning'] or ''):
                        raise RuntimeError(f'{key}: missing heat warning')
                    if not row['enemyShotsInFrame'] or not row['labels']:
                        raise RuntimeError(f'{key}: missing action or rescue cues')
                png = output / (key + '.png')
                page.screenshot(path=png, animations='disabled')
                row.update(file=png.name, sha256=file_sha(png), errors=errors)
                rows.append(row)
                print(f"{key}: {row['withShadowPass']}; {row['enemyShotsInFrame']} enemy shots in frame", flush=True)
    return rows


def verify_pairs(before, after):
    """Camera, simulation and HUD anchors must match exactly for A/B review."""
    fields = ('file', 'stage', 'ticks', 'simTime', 'quality', 'reducedMotion',
              'aircraft', 'pilot', 'aircraftAsset', 'devicePixelRatio', 'canvas',
              'camera', 'lookAt', 'player', 'target', 'kills', 'rescues', 'enemies',
              'shots', 'enemyShotsInFrame', 'hazardsInFrame', 'hudWarning', 'labels')
    for a, b in zip(before, after, strict=True):
        for field in fields:
            if a[field] != b[field]:
                raise ValueError(f"{b['file']}: mismatched {field}")
        if a['sha256'] == b['sha256']:
            raise ValueError(f"{b['file']}: identical image")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('checkout', type=Path)
    parser.add_argument('output', type=Path)
    parser.add_argument('label', choices=['before', 'after'])
    parser.add_argument('--chromium', default=shutil.which('chromium'))
    parser.add_argument('--reduced', action='store_true')
    args = parser.parse_args()
    source = args.checkout.resolve()
    output = args.output.resolve() / (args.label + ('-reduced' if args.reduced else ''))
    output.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix='nc03-fixture-') as tmp:
        tree = Path(tmp)
        inputs = review_build(source, tree, output)
        with local_site(tree / 'dist') as url, sync_playwright() as playwright:
            browser = playwright.chromium.launch(executable_path=args.chromium, args=[
                '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'])
            try:
                rows = capture(browser, url, output, args)
                reference = args.output.resolve() / ('before-reduced' if args.reduced else 'before') / 'measurements.json'
                paired = args.label == 'after' and reference.is_file()
                if paired:
                    verify_pairs(json.loads(reference.read_text())['rows'], rows)
                receipt = dict(matchedBaseline=paired, evidence='Simulation fixture / full game / software WebGL / no manual play',
                               chromium=browser.version, buildInputsSha256=inputs,
                               capturedRevision=args.label, rows=rows)
                (output / 'measurements.json').write_text(json.dumps(receipt, indent=2) + '\n')
            finally:
                browser.close()


if __name__ == '__main__':
    main()
