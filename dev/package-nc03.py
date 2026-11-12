"""Build a clean, local-only Night Chopper review ZIP. Run after npm ci."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

REPO = Path(__file__).resolve().parents[1]
INPUTS = ['src', 'public', 'index.html', 'vite.config.js', 'package.json', 'package-lock.json']

LAUNCHER = '''"""Serve the packaged production build on this computer only."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import argparse
from pathlib import Path
import webbrowser

ENTRY = b"""<!doctype html><html lang="en"><meta charset="utf-8"><title>Night Chopper review</title>
<p id="status">Opening the local review game...</p>
<script>
let existing = false;
try {
  existing = ['night-chopper-afterlight-3d-v1','night-chopper-afterlight-3d-v1-backup']
    .some(key => localStorage.getItem(key) !== null);
} catch { /* The game supports browsers with unavailable storage. */ }
if (existing) document.getElementById('status').textContent =
  "This local address already has a Night Chopper save. Open the printed review URL in a fresh private window, or restart the launcher for a new address.";
else location.replace('/');
</script></html>"""


class ReviewHandler(SimpleHTTPRequestHandler):
    def do_GET(self):
        if self.path == '/review-start':
            self.send_response(200)
            self.send_header('Content-Type', 'text/html; charset=utf-8')
            self.send_header('Content-Length', str(len(ENTRY)))
            self.end_headers()
            self.wfile.write(ENTRY)
        else:
            super().do_GET()

    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()

    def log_message(self, *args):
        pass


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--no-browser', action='store_true')
    args = parser.parse_args()
    game = Path(__file__).resolve().with_name('game')
    if not (game / 'index.html').is_file():
        raise SystemExit('Extract the complete NC-03 ZIP before starting the launcher.')
    handler = partial(ReviewHandler, directory=str(game))
    with ThreadingHTTPServer(('127.0.0.1', 0), handler) as server:
        url = 'http://127.0.0.1:{}/review-start'.format(server.server_port)
        print(url, flush=True)
        print('Keep this window open while flying. Press Ctrl+C to stop.', flush=True)
        if not args.no_browser:
            webbrowser.open(url)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
'''

WINDOWS = """@echo off
setlocal
cd /d "%~dp0"
where py >nul 2>nul
if errorlevel 1 goto plainpython
py -3 play.py
goto done
:plainpython
where python >nul 2>nul
if errorlevel 1 goto missing
python play.py
goto done
:missing
echo Python 3 is required for this local launcher.
:done
if errorlevel 1 pause
"""

README = """Night Chopper — Afterlight 3D | NC-03 playable review

1. Extract the entire ZIP to a folder. On Windows, double-click Start-NC03.cmd
   with Python 3 installed. On macOS or Linux, run python3 play.py in that folder.
2. The launcher opens the game in your browser. If a tab does not open, paste
   the printed 127.0.0.1 review URL into your browser. Keep the launcher open
   during play, then press Ctrl+C in its window to stop it. Each launch chooses
   a local port. A private browser window can discard local review progress.
3. Harbor Lights (01) is available immediately. To jump to the other scenes,
   use Settings in the local hangar > Restore a Backup > REVIEW-LEVELS.json,
   then confirm Restore Progress and return to the hangar. The review backup
   opens all ten Rookie missions for helicopter and airplane with zero medals,
   scores and upgrades. Import it only in this isolated review session.
4. Select Frostline (05), Rainfall Basin (07), or Wildfire Reach (08), then fly.
   In Settings, select High or Performance (Low) and try Reduce motion. The
   built-in Control Manual lists the bindings for your aircraft.

The game/ directory contains the Vite production output. Screenshot fixtures
are separate from this playable bundle. BUILD.json records source and build
identities and the SHA-256 digest of each game file.
"""

def digest(data):
    return hashlib.sha256(data).hexdigest()


def snapshot():
    hashes = {}
    for name in INPUTS:
        path = REPO / name
        for f in sorted(path.rglob('*')) if path.is_dir() else [path]:
            if f.is_file():
                hashes[f.relative_to(REPO).as_posix()] = digest(f.read_bytes())
    return digest(json.dumps(hashes, sort_keys=True, separators=(',', ':')).encode())


def encode_json(value):
    return (json.dumps(value, ensure_ascii=False, indent=2, sort_keys=True) + '\n').encode()


def build(output):
    with tempfile.TemporaryDirectory(prefix='nc03-production-') as tmp:
        dist = Path(tmp) / 'game'
        source_digest = snapshot()
        subprocess.run([shutil.which('npm') or 'npm', 'run', 'build', '--', '--outDir', str(dist), '--emptyOutDir'],
                       cwd=REPO, check=True)
        if snapshot() != source_digest:
            raise RuntimeError('Game inputs changed during build. Rerun the packager.')
        if not (dist / 'index.html').is_file() or not list((dist / 'assets').glob('*.js')):
            raise RuntimeError('Incomplete Vite output.')
        game_files = {p.relative_to(dist).as_posix(): p.read_bytes()
                      for p in sorted(dist.rglob('*')) if p.is_file()}
        git = lambda *args: subprocess.check_output(['git', *args], cwd=REPO, text=True).strip()
        clean_inputs = not git('status', '--porcelain', '--', *INPUTS)
        metadata = {'project': 'Night Chopper — Afterlight 3D', 'review': 'NC-03',
                    'baseCommit': '5908f3d64ff9845830af61f3ca8f4adf2386d603',
                    'checkedOutCommit': git('rev-parse', 'HEAD'), 'gameInputsMatchCommit': clean_inputs,
                    'gameInputsSha256': source_digest,
                    'files': {name: digest(data) for name, data in game_files.items()}}
        backup = {'format': 'night-chopper-save', 'version': 1, 'save': {'best': 0,
                  'pilot': 'niko', 'aircraft': 'helicopter', 'difficulty': 'rookie',
                  'campaigns': {aircraft + ':rookie': {'unlocked': 9, 'resumeStage': 0,
                                 'inProgress': False, 'records': {}, 'loadouts': {}}
                                for aircraft in ['helicopter', 'airplane']}}}
        files = {'BUILD.json': encode_json(metadata), 'REVIEW-LEVELS.json': encode_json(backup),
                 'play.py': LAUNCHER.encode(), 'Start-NC03.cmd': WINDOWS.replace('\n', '\r\n').encode(),
                 'START-HERE.txt': README.encode()}
        files.update({'game/' + name: data for name, data in game_files.items()})
        output.parent.mkdir(exist_ok=True, parents=True)
        with tempfile.NamedTemporaryFile(dir=output.parent, suffix='.zip', delete=False) as handle:
            temporary = Path(handle.name)
        try:
            with ZipFile(temporary, 'w', compression=ZIP_DEFLATED) as archive:
                for path, data in sorted(files.items()):
                    # Fixed metadata permits byte-for-byte repackaging of the same revision.
                    info = ZipInfo('NC-03-Playable/' + path, (2026, 1, 1, 0, 0, 0))
                    info.create_system = 3
                    info.external_attr = 0o100644 << 16
                    archive.writestr(info, data, compress_type=ZIP_DEFLATED)
            with ZipFile(temporary) as archive:
                if archive.testzip() is not None or len(archive.namelist()) != len(files):
                    raise RuntimeError('Archive integrity check failed.')
            os.replace(temporary, output)
        finally:
            temporary.unlink(missing_ok=True)
        print(f'{output}  {digest(output.read_bytes())}')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output', type=Path)
    build(parser.parse_args().output.resolve())
