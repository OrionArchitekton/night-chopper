import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..', '..', '..');
const runnerPy = path.join(__dirname, 'capture_runner.py');

function startVite() {
  return new Promise((resolve, reject) => {
    const viteBin = path.join(repoRoot, 'node_modules', '.bin', 'vite');
    const proc = spawn(viteBin, ['--host', '127.0.0.1', '--port', '0', '--strictPort'], {
      cwd: repoRoot,
      detached: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let buffer = '';
    let settled = false;
    const timer = setTimeout(() => {
      try { process.kill(-proc.pid, 'SIGKILL'); } catch {}
      if (!settled) { settled = true; reject(new Error('Timed out waiting for Vite server URL')); }
    }, 20000);

    const checkChunk = (chunk) => {
      const text = chunk.toString('utf8');
      buffer += text;
      const clean = buffer.replace(/\x1b\[[0-9;]*m/g, '');
      const m = clean.match(/http:\/\/127\.0\.0\.1:(\d+)/);
      if (m && !settled) {
        settled = true;
        clearTimeout(timer);
        resolve({ proc, url: `http://127.0.0.1:${m[1]}` });
      }
    };
    proc.stdout.on('data', checkChunk);
    proc.stderr.on('data', checkChunk);
    proc.on('exit', (code) => {
      clearTimeout(timer);
      if (!settled) { settled = true; reject(new Error(`Vite exited early with code ${code}: ${buffer}`)); }
    });
  });
}

function runPython(url) {
  return new Promise((resolve, reject) => {
    const py = spawn('python3', [runnerPy, url], {
      cwd: repoRoot,
      stdio: 'inherit',
    });
    py.on('exit', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`capture_runner.py exited with code ${code}`));
    });
    py.on('error', reject);
  });
}

async function main() {
  const { proc, url } = await startVite();
  console.log(`Audit Vite server listening at ${url}`);
  try {
    await runPython(url);
  } finally {
    try { process.kill(-proc.pid, 'SIGKILL'); } catch {}
  }
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
