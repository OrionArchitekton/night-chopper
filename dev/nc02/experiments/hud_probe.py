"""Measure DOM replacements on three steady HUD labels while the actual game's HUD updates.

Optional development test. Needs Python and a desktop Chromium executable. Pass GP01 dist,
then an experimental dist built from GP01 after applying hud-labels.patch.
The test uses a disposable Canvas compatibility context; no hardware timings are measured.
"""
import argparse
import hashlib
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import secrets
import subprocess
import tempfile
import time



OBSERVE = """(ticks) => new Promise((resolve, reject) => {
  const ids = ['hud-model','hud-callsign','district-label'];
  const timer = document.getElementById('flight-timer');
  const labels = ids.map(id => document.getElementById(id));
  const rows = [];
  let primed = false;
  const timeout = setTimeout(() => { observer.disconnect(); reject(new Error('HUD did not advance')); }, 30000);
  const observer = new MutationObserver(records => {
    if (!records.some(m => m.target === timer)) return;
    if (primed) {
      const count = labels.map(label => records.filter(m => m.target === label).length);
      rows.push({tick: rows.length+1, count, text: labels.map(e => e.textContent)});
    }
    primed = true;
    if (rows.length === ticks) {
      observer.disconnect(); clearTimeout(timeout);
      resolve({ids, rows, canvasCompatibility: document.body.classList.contains('compatibility'),
               active: document.body.classList.contains('playing')});
    }
  });
  for (const node of [timer, ...labels]) observer.observe(node, {childList:true});
})"""


class QuietFiles(SimpleHTTPRequestHandler):
    def log_message(self, format, *args):
        pass

    def do_GET(self):
        server = self.server
        if server.index >= len(server.variants):
            self.send_error(410)
            return
        _, dist = server.variants[server.index]
        self.directory = str(dist)
        if self.path == '/':
            document = (dist/'index.html').read_text().replace('</body>', '<script>' + server.script + '</script></body>')
            data = document.encode()
            self.send_response(200)
            self.send_header('Cache-Control', 'no-store')
            self.send_header('Content-Type', 'text/html; charset=utf-8')
            self.send_header('Content-Length', str(len(data)))
            self.end_headers()
            self.wfile.write(data)
        else:
            super().do_GET()

    def do_POST(self):
        svr = self.server
        if self.path != '/receipt/' + svr.token or self.headers.get('Origin') != svr.origin:
            return self.send_error(403)
        count = int(self.headers.get('Content-Length', 0))
        if not 0 < count < 200000 or svr.index >= 4:
            return self.send_error(400)
        result = json.loads(self.rfile.read(count))
        variant, dist = svr.variants[svr.index]
        entry, = (dist/'assets').glob('*.js')
        result.update(variant=variant, bundleSha256=hashlib.sha256(entry.read_bytes()).hexdigest())
        svr.runs.append(result)
        svr.index += 1
        self.send_response(200)
        self.send_header('Content-Type', 'text/plain')
        self.end_headers()
        self.wfile.write(b'done' if svr.index == 4 or 'error' in result else b'next')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('gp01', type=Path)
    parser.add_argument('experiment', type=Path)
    parser.add_argument('--chrome', required=True)
    parser.add_argument('--out', required=True, type=Path)
    args = parser.parse_args()
    with ThreadingHTTPServer(('127.0.0.1', 0), QuietFiles) as server:
        server.index, server.runs = 0, []
        server.variants = [('stock',args.gp01.resolve()),('guard',args.experiment.resolve()),
                           ('guard',args.experiment.resolve()),('stock',args.gp01.resolve())]
        server.token = secrets.token_urlsafe(16)
        server.origin = 'http://127.0.0.1:' + str(server.server_port)
        server.script = 'const collect=' + OBSERVE + ';' + """
          const startup=setInterval(async () => {
            if (document.getElementById('menu')?.hidden !== false || !document.getElementById('loading')?.hidden) return;
            clearInterval(startup);
            let result;
            try {
              document.getElementById('launch').click();
              document.querySelector('#dialog-actions button.primary').click();
              result = await collect(24);
              result.browser=navigator.userAgent;
            } catch (e) { result={error:String(e)}; }
            const response=await fetch('/receipt/TOKEN', {method:'POST', body:JSON.stringify(result)});
            if (await response.text()==='next') location.replace('/');
          }, 100);
        """.replace('TOKEN',server.token)
        server.timeout = 1
        with tempfile.TemporaryDirectory(prefix='nc02-hud-') as profile:
            command = [args.chrome, '--user-data-dir=' + profile, '--disable-webgl', '--headless',
                       '--disable-dev-shm-usage', '--no-first-run', '--no-default-browser-check', server.origin]
            proc = subprocess.Popen(command, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            try:
                deadline = time.monotonic() + 120
                while server.index < 4 and not any('error' in r for r in server.runs):
                    if time.monotonic() > deadline or proc.poll() is not None:
                        raise RuntimeError('Experimental Chromium stopped or timed out')
                    server.handle_request()
            finally:
                proc.terminate()
                try:proc.wait(timeout=8)
                except subprocess.TimeoutExpired:
                    proc.kill()
                    proc.wait()
        result = {'scope':'Headless Canvas compatibility, active GP01 Harbor flight. Counts only.',
                  'units':'childList mutation records on three actual HUD elements per update of flight-timer',
                  'runs':server.runs}
        args.out.write_text(json.dumps(result, indent=2) + '\n')
        assert len(server.runs)==4 and all('error' not in run for run in server.runs), result
        labels = server.runs[0]['rows'][0]['text']
        for run in server.runs:
            assert run['active'] and run['canvasCompatibility'] and len(run['rows'])==24
            assert all(frame['text'] == labels for frame in run['rows'])
            print(run['variant'], [sum(frame['count'][i] for frame in run['rows']) for i in range(3)])


if __name__ == '__main__':
    main()
