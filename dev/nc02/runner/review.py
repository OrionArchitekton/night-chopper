"""Measure three scenarios on one physical workstation. Python 3.9+."""
import argparse
import base64
import re
import datetime as dt
import hashlib
import html
import json
import mimetypes
import os
from pathlib import Path
import secrets
import shutil
import subprocess
import sys
import tempfile
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from threading import Lock
from urllib.parse import urlsplit

from protocol import PROTOCOL, ROOT, identities, plan


def timestamp():
    return dt.datetime.now(dt.timezone.utc).isoformat()


def write_json(path, obj):
    tmp = path.with_suffix('.tmp')
    tmp.write_text(json.dumps(obj, ensure_ascii=False, allow_nan=False), encoding='utf-8')
    tmp.replace(path)


def validate_builds(candidate):
    assets = {}
    for build, identity in identities(candidate).items():
        base = ROOT / 'builds' / build
        expected = identity['productionFiles']
        files = {p.relative_to(base).as_posix(): p for p in base.rglob('*') if p.is_file()}
        if set(expected) != set(files):
            raise ValueError(f'{build}: production file list differs from manifest')
        for name, path in files.items():
            if hashlib.sha256(path.read_bytes()).hexdigest() != expected[name]:
                raise ValueError(f'{build}: SHA-256 mismatch for {name}')
            if name == 'index.html':
                continue
            url = '/' + name
            if url in assets and assets[url][0] != expected[name]:
                raise ValueError(f'Conflicting asset path {url}')
            assets[url] = (expected[name], path)
        commit = identity.get('sitesCommit') or identity['githubCommit']
        print(f'{build}: {len(expected)} files verified | {commit}')
    return {url: path for url, (_, path) in assets.items()}


def chrome_path(explicit):
    if explicit:
        candidate = Path(explicit).expanduser()
        if candidate.is_file():
            return str(candidate)
        raise ValueError('Cannot find specified Chrome executable')
    locations = [shutil.which(cmd) for cmd in ('google-chrome', 'chromium', 'chromium-browser')]
    for variable in ('PROGRAMFILES', 'PROGRAMFILES(X86)', 'LOCALAPPDATA'):
        if os.environ.get(variable):
            locations.append(Path(os.environ[variable]) / 'Google/Chrome/Application/chrome.exe')
    locations.append('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome')
    return next((str(path) for path in locations if path and Path(path).is_file()), None)


def ask(prompt):
    value = input(prompt + ': ').strip()
    if not value:
        raise ValueError('Please enter the actual equipment details for this series')
    return value


def operator_metadata(candidate, mode):
    metadata = dict(protocol=PROTOCOL, candidate=candidate, mode=mode, createdUtc=timestamp())
    if mode == 'smoke':
        return metadata
    print('Use one local physical display with hardware acceleration and a fixed refresh throughout.')
    print('Close any other game windows and keep this review window frontmost. Enter the actual setup.')
    for key, label in [('device','Workstation model or identifier'),('gpu','Active GPU model'),
                       ('driver','Active GPU driver version'),('monitor','Display name and resolution'),
                       ('refreshHz','Fixed display refresh rate in Hz'),('power','Power mode / AC status'),
                       ('os','Operating system and version'),('browser','Chrome/Chromium version')]:
        metadata[key] = ask(label)
    metadata['refreshHz'] = float(metadata['refreshHz'])
    if not 0 < metadata['refreshHz'] < 2000:
        raise ValueError('Enter the actual fixed refresh rate')
    if ask('Type YES to attest this is a locally visible physical display, hardware acceleration is on, and other game loops are closed').upper() != 'YES':
        raise ValueError('Physical foreground verification is required for a comparison')
    metadata['environmentConfirmed'] = True
    return metadata


class CaptureServer(ThreadingHTTPServer):
    def __init__(self, directory, session, assets):
        self.directory, self.session, self.assets = directory, session, assets
        self.plan = plan(session['candidate'], session['mode'])
        self.next_index = 0
        self.receipt_lock = Lock()
        self.nonce = secrets.token_urlsafe(24)
        super().__init__(('127.0.0.1', 0), Handler)
        self.origin = 'http://127.0.0.1:' + str(self.server_port)

    def config(self, index):
        return self.plan[index]

    def game(self, index):
        cfg = self.config(index)
        page = (ROOT / 'builds' / cfg['build'] / 'index.html').read_text(encoding='utf-8')
        # Keep both original distributions immutable. Launch the module only after
        # acquiring the browser's same-origin lock for the lifetime of this tab.
        page, count = re.subn(r'<script type="module" crossorigin src="([^"]+)"></script>',
                              r'<script type="application/json" data-game-entry="\1"></script>', page)
        if count != 1:
            raise ValueError('Expected exactly one production module entry')
        head = ('<script>window.NC_PACING_CONFIG=' + json.dumps(cfg) + ';'
                'window.NC_REVIEW_TOKEN=' + json.dumps(self.nonce) + ';</script>'
                '<script src="/_review/instrument.js"></script><script src="/_review/lock.js"></script>'
                '<script defer src="/_review/control.js"></script>')
        return page.replace('<head>', '<head>' + head, 1)


class Handler(BaseHTTPRequestHandler):
    def log_message(self, fmt, *args):
        pass

    def reply(self, data, kind='text/plain; charset=utf-8', status=200):
        if isinstance(data, str):
            data = data.encode('utf-8')
        self.send_response(status)
        self.send_header('Content-Type', kind)
        self.send_header('Content-Length', str(len(data)))
        self.send_header('Cache-Control', 'no-store')
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        server = self.server
        if self.headers.get('Host') != server.origin.split('//',1)[1]:
            return self.reply('Unexpected host', status=403)
        path = urlsplit(self.path).path
        if path == '/':
            if server.next_index < len(server.plan):
                return self.reply(server.game(server.next_index), 'text/html; charset=utf-8')
            return self.show_summary()
        if path == '/_review/summary':
            return self.show_summary()
        if path in ('/_review/instrument.js', '/_review/control.js', '/_review/lock.js'):
            directory = ROOT / ('probe' if path.endswith('/instrument.js') else 'runner')
            return self.reply((directory / path.rsplit('/',1)[1]).read_bytes(), 'text/javascript')
        asset = server.assets.get(path)
        if asset:
            mime = {'.js':'text/javascript','.glb':'model/gltf-binary'}.get(asset.suffix) or mimetypes.guess_type(str(asset))[0] or 'application/octet-stream'
            return self.reply(asset.read_bytes(), mime)
        self.reply('No such asset', status=404)

    def show_summary(self):
        from analyze import analyze_session
        with self.server.receipt_lock:
            analyze_session(self.server.directory)
            view = html.escape((self.server.directory / 'summary.md').read_text(encoding='utf-8'))
        self.reply('<!doctype html><meta charset=utf-8><title>Night Chopper | capture results</title>'
                   '<h1>Night Chopper pacing results</h1><pre style="white-space:pre-wrap">' + view + '</pre>',
                   'text/html; charset=utf-8')

    def do_POST(self):
        server = self.server
        if (self.path != '/_review/trace' or self.headers.get('Origin') != server.origin or
                self.headers.get('X-Review-Token') != server.nonce):
            return self.reply('Invalid review session', status=403)
        try:
            n = int(self.headers.get('Content-Length', -1))
            if not 0 < n <= 24_000_000:
                return self.reply('Invalid trace length', status=413)
            trace = json.loads(self.rfile.read(n))
            cfg = trace['config']
            index = next(i for i in range(len(server.plan)) if server.config(i) == cfg)
            with server.receipt_lock:
                png = trace.pop('canvasPng', None)
                if png and png.startswith('data:image/png;base64,'):
                    pixels = base64.b64decode(png.split(',', 1)[1], validate=True)
                    if not pixels.startswith(b'\x89PNG\r\n\x1a\n'):
                        raise ValueError('Bad canvas screenshot')
                    image_path = server.directory / (cfg['runId'] + '.png')
                    trace['screenshot'] = dict(file=image_path.name, sha256=hashlib.sha256(pixels).hexdigest())
                else:
                    pixels = None
                path = server.directory / (cfg['runId'] + '.json')
                if path.exists():
                    if json.loads(path.read_text(encoding='utf-8')) != trace:
                        return self.reply('Conflicting trace already saved', status=409)
                elif index == server.next_index:
                    if pixels is not None:
                        image_path.write_bytes(pixels)
                    write_json(path, trace)
                    server.next_index += 1
                else:
                    return self.reply('Out of order', status=409)
                from analyze import analyze_session
                result = analyze_session(server.directory)
            print(f"Saved {path.name} | {result['decision']}", flush=True)
            return self.reply(json.dumps({'saved': path.name,'done':server.next_index == len(server.plan),
                                          'decision':result['decision']}), 'application/json')
        except (ValueError, TypeError, KeyError, StopIteration, AttributeError) as exc:
            return self.reply('Invalid trace: ' + str(exc), status=400)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true', help='verify all packaged production files')
    parser.add_argument('--chrome', help='explicit Chrome executable path')
    parser.add_argument('--analyze', metavar='SESSION', help='regenerate a decision from existing traces')
    parser.add_argument('--candidate', choices=['gp01','pr3'], default='gp01')
    parser.add_argument('--smoke', action='store_true', help='short nonqualifying instrumentation exercise')
    args = parser.parse_args()
    if not args.analyze:
        assets = validate_builds(args.candidate)
    if args.check:
        return
    from analyze import analyze_session
    if args.analyze:
        print(analyze_session(Path(args.analyze).resolve())['decision'])
        return
    executable = chrome_path(args.chrome)
    if not executable:
        raise ValueError('Chrome not found. Supply --chrome with its executable path.')
    metadata = operator_metadata(args.candidate, 'smoke' if args.smoke else 'physical')
    session_id = dt.datetime.now().strftime('%Y%m%d-%H%M%S') + '-' + secrets.token_hex(3)
    directory = ROOT / 'results' / session_id
    directory.mkdir(parents=True)
    write_json(directory / 'session.json', metadata)
    analyze_session(directory)
    with CaptureServer(directory, metadata, assets) as server:
        profile = tempfile.mkdtemp(prefix='night-chopper-pacing-')
        print(f'\nResults: {directory}\nDisposable browser profile: {profile}\nReview: {server.origin}/')
        print('Leave this terminal open. Stop with Ctrl+C after the twelfth receipt is saved.')
        subprocess.Popen([executable, '--user-data-dir=' + profile, '--no-first-run', '--disable-extensions',
                          '--no-default-browser-check', '--new-window', server.origin + '/'])
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            print('\nStopped. Existing receipts are retained.')
        finally:
            print('Close the review Chrome window. You may then remove its disposable profile.')


if __name__ == '__main__':
    try:
        main()
    except (OSError, ValueError, EOFError) as exc:
        sys.exit(str(exc))
