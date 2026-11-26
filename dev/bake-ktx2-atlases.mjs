import fs from 'node:fs/promises';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import {
  expectedKtx2SpecForStem,
  parseKtx2Binary,
  parseWebpBinary,
} from './validate-assets.mjs';

const DEFAULT_ENCODER = process.env.KTX2_ENCODER_PATH
  || '/tmp/ktx2-tools/node_modules/ktx2-encoder/dist/node/index.js';

const SOURCE_ROOTS = [
  'public/atlas/tex',
  'public/atlas/props/tex',
  'public/gp01/tex',
  'src/textures',
];

async function walkWebps(dir) {
  let entries;
  try {
    entries = await fs.readdir(dir, { withFileTypes: true });
  } catch {
    return [];
  }
  const files = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await walkWebps(full)));
    } else if (entry.isFile() && entry.name.endsWith('.webp')) {
      files.push(full);
    }
  }
  return files.sort();
}

export async function discoverSourceWebps(rootDir = process.cwd()) {
  const root = path.resolve(rootDir);
  const all = [];
  for (const relRoot of SOURCE_ROOTS) {
    const absRoot = path.join(root, relRoot);
    const found = await walkWebps(absRoot);
    for (const abs of found) {
      const rel = path.relative(root, abs).replace(/\\/g, '/');
      const stem = path.basename(abs, '.webp');
      all.push({ abs, rel, stem });
    }
  }
  return all.sort((a, b) => a.stem.localeCompare(b.stem));
}

export function encodingProfileFor(relOrFilename) {
  const norm = String(relOrFilename || '').replace(/\\/g, '/');
  const stem = path.basename(norm).replace(/\.(webp|ktx2)$/i, '');
  const spec = expectedKtx2SpecForStem(stem);
  const isGltfSidecar =
    norm.startsWith('public/atlas/tex/') ||
    norm.startsWith('public/atlas/props/tex/') ||
    norm.startsWith('public/gp01/tex/') ||
    (!norm.includes('/') && !norm.startsWith('src/'));
  const isYFlip = norm.startsWith('src/textures/') ? true : !isGltfSidecar;
  const isSrgb = spec.colorSpace === 'srgb';
  const isOrm = stem.endsWith('-orm');

  if (spec.codec === 'UASTC') {
    return {
      mode: isSrgb ? 'uastc-srgb' : 'uastc-linear',
      isUASTC: true,
      needSupercompression: true,
      enableRDO: !isOrm,
      ...(isOrm ? {} : { rdoQualityLevel: 1.5 }),
      uastcLDRQualityLevel: 2,
      isSetKTX2SRGBTransferFunc: isSrgb,
      isPerceptual: isSrgb,
      isNormalMap: false,
      isYFlip,
    };
  }

  return {
    mode: isSrgb ? 'etc1s-srgb' : 'etc1s-linear',
    isUASTC: false,
    qualityLevel: 192,
    compressionLevel: 2,
    isSetKTX2SRGBTransferFunc: isSrgb,
    isPerceptual: isSrgb,
    isYFlip,
  };
}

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
    stdio: ['pipe', 'pipe', 'inherit'],
  });

  let buffer = Buffer.alloc(0);
  const waiters = [];

  proc.stdout.on('data', chunk => {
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

  proc.on('error', err => {
    while (waiters.length) waiters.shift().reject(err);
  });

  proc.on('exit', code => {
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
    },
  };
}

export async function isExistingKtx2Compliant(outPath, stem, srcWebpBuf, srcMtimeMs = null) {
  try {
    if (Number.isFinite(srcMtimeMs)) {
      const ktx2Stat = await fs.stat(outPath);
      if (srcMtimeMs > ktx2Stat.mtimeMs + 1) return false;
    }
    const existingBuf = await fs.readFile(outPath);
    const kInfo = parseKtx2Binary(existingBuf);
    if (!kInfo.valid) return false;
    const expected = expectedKtx2SpecForStem(stem);
    if (kInfo.codec !== expected.codec || kInfo.colorSpace !== expected.colorSpace) return false;
    if (Math.min(kInfo.width, kInfo.height) >= 4 && kInfo.levels < 2) return false;
    const wInfo = parseWebpBinary(srcWebpBuf);
    if (!wInfo.valid || wInfo.width !== kInfo.width || wInfo.height !== kInfo.height) return false;
    return { bytes: existingBuf.length };
  } catch {
    return false;
  }
}

export async function bakeAllKtx2Atlases({ rootDir = process.cwd(), force = false } = {}) {
  const root = path.resolve(rootDir);
  const outDir = path.join(root, 'public', 'ktx2');
  const { encodeToKTX2 } = await loadEncoder();
  await fs.mkdir(outDir, { recursive: true });

  const sources = await discoverSourceWebps(root);
  const decoder = createWebpDecoder();
  let encodedCount = 0;
  let skippedCount = 0;
  let totalWebp = 0;
  let totalKtx2 = 0;

  try {
    for (let i = 0; i < sources.length; i++) {
      const item = sources[i];
      const outPath = path.join(outDir, `${item.stem}.ktx2`);
      const [srcBuf, srcStat] = await Promise.all([
        fs.readFile(item.abs),
        fs.stat(item.abs),
      ]);
      totalWebp += srcBuf.byteLength;

      if (!force) {
        const compliant = await isExistingKtx2Compliant(outPath, item.stem, srcBuf, srcStat.mtimeMs);
        if (compliant) {
          skippedCount++;
          totalKtx2 += compliant.bytes;
          continue;
        }
      }

      const decoded = await decoder.decode(item.abs);
      const profile = encodingProfileFor(item.rel);
      const encoded = await encodeToKTX2(srcBuf, {
        ...profile,
        enableDebug: false,
        isKTX2File: true,
        generateMipmap: true,
        imageDecoder: async () => decoded,
      });
      await fs.writeFile(outPath, encoded);
      encodedCount++;
      totalKtx2 += encoded.byteLength;

      if (encodedCount % 25 === 0 || i + 1 === sources.length) {
        console.log(
          `[ktx2] ${i + 1}/${sources.length} processed (encoded=${encodedCount}, skipped=${skippedCount}, ktx2Total=${(totalKtx2 / (1024 * 1024)).toFixed(2)} MiB)`
        );
      }
    }
  } finally {
    decoder.close();
  }

  console.log(
    `Done: ${sources.length} total (${encodedCount} encoded, ${skippedCount} up-to-date). ` +
    `Source WebP: ${(totalWebp / (1024 * 1024)).toFixed(2)} MiB -> KTX2: ${(totalKtx2 / (1024 * 1024)).toFixed(2)} MiB`
  );
  return { total: sources.length, encodedCount, skippedCount, totalWebp, totalKtx2 };
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const force = process.argv.includes('--force');
  bakeAllKtx2Atlases({ force }).catch(err => {
    console.error(err);
    process.exitCode = 1;
  });
}
