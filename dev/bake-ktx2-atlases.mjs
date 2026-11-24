import fs from 'node:fs/promises';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const ROOT = process.cwd();
const SRC_DIR = path.join(ROOT, 'public', 'atlas', 'tex');
const OUT_DIR = path.join(ROOT, 'public', 'ktx2');
const DEFAULT_ENCODER = process.env.KTX2_ENCODER_PATH
  || '/tmp/ktx2-tools/node_modules/ktx2-encoder/dist/node/index.js';

async function loadEncoder() {
  try {
    return await import(pathToFileURL(DEFAULT_ENCODER).href);
  } catch (err) {
    throw new Error(
      `Missing external ktx2-encoder at ${DEFAULT_ENCODER}. Install it into /tmp/ktx2-tools (never in the app package.json) or set KTX2_ENCODER_PATH.`,
      { cause: err }
    );
  }
}

function createWebpDecoder() {
  const pyCode = [
    'import sys, json',
    'from PIL import Image',
    'out = sys.stdout.buffer',
    'for line in sys.stdin:',
    '    p = line.rstrip("\\r\\n")',
    '    if not p: continue',
    '    im = Image.open(p).convert("RGBA")',
    '    raw = im.tobytes()',
    '    hdr = json.dumps({"w": im.width, "h": im.height, "len": len(raw)}).encode("utf-8") + b"\\n"',
    '    out.write(hdr)',
    '    out.write(raw)',
    '    out.flush()',
  ].join('\n');

  const proc = spawn('python3', ['-u', '-c', pyCode], {
    stdio: ['pipe', 'pipe', 'inherit']
  });

  let buffer = Buffer.alloc(0);
  const waiters = [];

  proc.stdout.on('data', (chunk) => {
    buffer = buffer.length ? Buffer.concat([buffer, chunk]) : chunk;
    while (waiters.length) {
      const current = waiters[0];
      if (!current.meta) {
        const nl = buffer.indexOf(10);
        if (nl === -1) break;
        current.meta = JSON.parse(buffer.subarray(0, nl).toString('utf8'));
        buffer = buffer.subarray(nl + 1);
      }
      if (buffer.length < current.meta.len) break;
      const raw = Uint8Array.from(buffer.subarray(0, current.meta.len));
      buffer = buffer.subarray(current.meta.len);
      waiters.shift();
      current.resolve({ width: current.meta.w, height: current.meta.h, data: raw });
    }
  });

  proc.on('error', (err) => {
    while (waiters.length) waiters.shift().reject(err);
  });

  proc.on('exit', (code) => {
    if (code !== 0 && waiters.length) {
      const err = new Error(`python3 webp decoder exited with code ${code}`);
      while (waiters.length) waiters.shift().reject(err);
    }
  });

  return {
    decode(filePath) {
      return new Promise((resolve, reject) => {
        waiters.push({ meta: null, resolve, reject });
        proc.stdin.write(`${filePath}\n`);
      });
    },
    close() {
      proc.stdin.end();
    }
  };
}

function encodingProfileFor(filename) {
  const isNormal = filename.endsWith('-normal.webp');
  const isOrm = filename.endsWith('-orm.webp');
  const isSrgb = !isNormal && !isOrm;
  if (isNormal) {
    return {
      mode: 'uastc',
      isUASTC: true,
      needSupercompression: true,
      enableRDO: true,
      rdoQualityLevel: 3.0,
      uastcLDRQualityLevel: 1,
      isSetKTX2SRGBTransferFunc: false,
      isPerceptual: false,
      isNormalMap: false
    };
  }
  if (isOrm) {
    return {
      mode: 'etc1s-linear',
      isUASTC: false,
      qualityLevel: 210,
      compressionLevel: 2,
      isSetKTX2SRGBTransferFunc: false,
      isPerceptual: false
    };
  }
  return {
    mode: 'etc1s-srgb',
    isUASTC: false,
    qualityLevel: 160,
    compressionLevel: 2,
    isSetKTX2SRGBTransferFunc: isSrgb,
    isPerceptual: isSrgb
  };
}

async function main() {
  const { encodeToKTX2 } = await loadEncoder();
  await fs.mkdir(OUT_DIR, { recursive: true });
  const files = (await fs.readdir(SRC_DIR))
    .filter((f) => f.endsWith('.webp'))
    .sort();

  const decoder = createWebpDecoder();
  let totalWebp = 0;
  let totalKtx2 = 0;
  try {
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const srcPath = path.join(SRC_DIR, file);
      const outName = file.replace(/\.webp$/, '.ktx2');
      const outPath = path.join(OUT_DIR, outName);
      const srcBuf = await fs.readFile(srcPath);
      const decoded = await decoder.decode(srcPath);
      const profile = encodingProfileFor(file);
      const encoded = await encodeToKTX2(srcBuf, {
        ...profile,
        enableDebug: false,
        isKTX2File: true,
        generateMipmap: true,
        isYFlip: false,
        imageDecoder: async () => decoded
      });
      await fs.writeFile(outPath, encoded);
      totalWebp += srcBuf.byteLength;
      totalKtx2 += encoded.byteLength;
      if ((i + 1) % 25 === 0 || i + 1 === files.length) {
        console.log(`[ktx2] ${i + 1}/${files.length} baked (running ktx2 total ${(totalKtx2 / (1024 * 1024)).toFixed(2)} MiB)`);
      }
    }
  } finally {
    decoder.close();
  }
  console.log(`Done: ${files.length} files. Source WebP: ${(totalWebp / (1024 * 1024)).toFixed(2)} MiB -> KTX2: ${(totalKtx2 / (1024 * 1024)).toFixed(2)} MiB`);
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
