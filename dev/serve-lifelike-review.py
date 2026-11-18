#!/usr/bin/env python3
"""Serve two compiled review roots on loopback; optionally save UI captures.

python3 dev/serve-lifelike-review.py --baseline ../evidence/baseline-web \
  --candidate ../evidence/candidate-web --captures ../evidence/renders

This is a local development helper. The normal production build contains no
review entry, forced software quality switch, or file-write endpoint.
"""
import argparse
import json
import re
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from urllib.parse import parse_qs, urlparse


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--baseline', required=True, type=Path)
    parser.add_argument('--candidate', required=True, type=Path)
    parser.add_argument('--captures', type=Path, default=Path('render-captures'))
    parser.add_argument('--port', type=int, default=3200)
    args = parser.parse_args()
    for folder in (args.baseline, args.candidate):
        if not (folder / 'dev/lifelike-review.html').is_file():
            parser.error(f'{folder} has no compiled review entry')
    args.captures.mkdir(parents=True, exist_ok=True)

    class ReviewHandler(SimpleHTTPRequestHandler):
        def do_POST(self):
            parsed = urlparse(self.path)
            origin = f'http://127.0.0.1:{self.server.server_port}'
            if (parsed.path != '/__review_capture' or
                    self.headers.get('Origin') != origin or
                    self.headers.get('X-Night-Chopper-Review') != '1'):
                self.send_error(403)
                return
            name = parse_qs(parsed.query).get('name', [''])[0]
            try:
                size = int(self.headers.get('Content-Length', '0'))
            except ValueError:
                self.send_error(400)
                return
            if (not re.fullmatch(r'night-chopper-[A-Za-z0-9_.-]+\.(png|json|webm)', name)
                    or not 0 < size <= 104857600):
                self.send_error(400)
                return
            data = self.rfile.read(size)
            if len(data) != size:
                self.send_error(400)
                return
            destination = args.captures / name
            destination.write_bytes(data)
            result = json.dumps({'saved': name, 'bytes': len(data)}).encode()
            self.send_response(201)
            self.send_header('Content-Type', 'application/json')
            self.send_header('Content-Length', str(len(result)))
            self.end_headers()
            self.wfile.write(result)
            print(f'Saved {destination} ({len(data):,} bytes)', flush=True)

    servers = [ThreadingHTTPServer(('127.0.0.1', args.port + offset),
               partial(ReviewHandler, directory=str(folder.resolve())))
               for offset, folder in enumerate((args.baseline, args.candidate))]
    Thread(target=servers[1].serve_forever, daemon=True).start()
    print(f'Baseline: http://127.0.0.1:{args.port}/dev/lifelike-review.html?label=baseline&capture=1')
    print(f'Candidate: http://127.0.0.1:{args.port + 1}/dev/lifelike-review.html?label=candidate&capture=1')
    try:
        servers[0].serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        servers[1].shutdown()
        for server in servers:
            server.server_close()


if __name__ == '__main__':
    main()
