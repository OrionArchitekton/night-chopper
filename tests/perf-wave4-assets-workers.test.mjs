import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { getMapLayout } from '../src/map-layouts.js';
import {
  computeShorelineSdfBuffer,
  getCachedShorelineSdfBuffer,
  clearShorelineSdfCache,
  createShorelineSdfWorkerPool,
} from '../src/engine/worker-sdf-pool.js';
import {
  pruneRedundantDistWebpAssets,
} from '../src/engine/dist-asset-dedup.js';

function referenceBakeShorelineSdfBytes(layout, kind, size = 64) {
  const data = new Uint8Array(size * size * 4);
  const rects = [...layout.land];
  if (kind === 'harbor') rects.push({ x: 106, z: 26, w: 14, d: 54 }, { x: 38, z: 83, w: 72, d: 17 });
  const maxDist = 26;
  for (let py = 0; py < size; py++) {
    const z = -120 + ((py + 0.5) / size) * 240;
    for (let px = 0; px < size; px++) {
      const x = -140 + ((px + 0.5) / size) * 280;
      let minD = maxDist;
      for (let i = 0; i < rects.length; i++) {
        const r = rects[i];
        const dx = Math.max(0, Math.abs(x - r.x) - r.w * 0.5);
        const dz = Math.max(0, Math.abs(z - r.z) - r.d * 0.5);
        const d = Math.hypot(dx, dz);
        if (d < minD) minD = d;
        if (minD === 0) break;
      }
      const sdf = Math.round(Math.max(0, Math.min(1, minD / maxDist)) * 255);
      const bathy = Math.round(Math.max(0, Math.min(1, Math.sqrt(Math.min(1, minD / 18)))) * 255);
      const idx = (py * size + px) * 4;
      data[idx] = sdf;
      data[idx + 1] = bathy;
      data[idx + 2] = sdf;
      data[idx + 3] = 255;
    }
  }
  return data;
}

test('PERF-022: shoreline SDF cache and worker pool match reference math bit-for-bit and eliminate repeat main-thread spikes', async () => {
  clearShorelineSdfCache();
  for (const kind of ['harbor', 'rain', 'islands']) {
    const layout = getMapLayout(kind);
    const expected = referenceBakeShorelineSdfBytes(layout, kind, 96);
    const actual = computeShorelineSdfBuffer(layout, kind, 96);
    assert.equal(Buffer.compare(Buffer.from(expected), Buffer.from(actual)), 0, `${kind} SDF matches reference bit-for-bit`);
  }

  const harborLayout = getMapLayout('harbor');
  const coldStart = performance.now();
  const first = getCachedShorelineSdfBuffer(harborLayout, 'harbor', 384);
  const coldMs = performance.now() - coldStart;
  assert.equal(first.byteLength, 384 * 384 * 4);

  // Mutating returned consumer copy must not corrupt cached canonical buffer
  const origByte0 = first[0];
  first[0] = (origByte0 + 77) & 0xff;

  let second = null;
  let warmMs = Infinity;
  for (let i = 0; i < 3; i++) {
    const warmStart = performance.now();
    second = getCachedShorelineSdfBuffer(harborLayout, 'harbor', 384);
    warmMs = Math.min(warmMs, performance.now() - warmStart);
  }
  assert.equal(second[0], origByte0, 'cached SDF returns isolated copy immune to consumer mutation');
  assert.ok(warmMs < 2.5 && warmMs <= coldMs, `warm cache hit (${warmMs.toFixed(3)}ms) avoids recomputation`);

  // Worker pool executes async compute with automatic Node fallback and bounded concurrency
  const pool = createShorelineSdfWorkerPool({ hardwareConcurrency: 12 });
  try {
    assert.equal(pool.maxWorkers, 4, 'worker pool caps concurrency at 4');
    const asyncBuf = await pool.bakeAsync(harborLayout, 'harbor', 64);
    const expected64 = referenceBakeShorelineSdfBytes(harborLayout, 'harbor', 64);
    assert.equal(Buffer.compare(Buffer.from(asyncBuf), Buffer.from(expected64)), 0);
  } finally {
    pool.dispose();
  }
});

test('PERF-017: pruneRedundantDistWebpAssets strips KTX2-backed dist WebPs while preserving uncovered WebPs and keepWebpFallback', () => {
  const tmpDist = fs.mkdtempSync(path.join(os.tmpdir(), 'nc-dedup-test-'));
  try {
    fs.mkdirSync(path.join(tmpDist, 'basis'), { recursive: true });
    fs.mkdirSync(path.join(tmpDist, 'ktx2'), { recursive: true });
    fs.mkdirSync(path.join(tmpDist, 'atlas', 'tex'), { recursive: true });
    fs.mkdirSync(path.join(tmpDist, 'gp01', 'tex'), { recursive: true });

    const ktx2Magic = Buffer.concat([
      Buffer.from([0xab, 0x4b, 0x54, 0x58, 0x20, 0x32, 0x30, 0xbb, 0x0d, 0x0a, 0x1a, 0x0a]),
      Buffer.alloc(64, 1),
    ]);
    fs.writeFileSync(path.join(tmpDist, 'basis', 'basis_transcoder.wasm'), Buffer.alloc(2048, 0x55));
    fs.writeFileSync(path.join(tmpDist, 'ktx2', 'harbor-hero-albedo.ktx2'), ktx2Magic);
    fs.writeFileSync(path.join(tmpDist, 'atlas', 'tex', 'harbor-hero-albedo.webp'), Buffer.alloc(4096, 0xaa));
    fs.writeFileSync(path.join(tmpDist, 'atlas', 'tex', 'uncovered-special.webp'), Buffer.alloc(2048, 0xbb));
    fs.writeFileSync(path.join(tmpDist, 'gp01', 'tex', 'helicopter-niko-albedo.webp'), Buffer.alloc(3072, 0xcc));

    // 1. keepWebpFallback=true leaves everything untouched
    const kept = pruneRedundantDistWebpAssets(tmpDist, { keepWebpFallback: true });
    assert.equal(kept.prunedCount, 0);
    assert.equal(fs.existsSync(path.join(tmpDist, 'atlas', 'tex', 'harbor-hero-albedo.webp')), true);

    // 2. Default production dedup prunes ONLY KTX2-backed WebPs when basis_transcoder.wasm is present
    const pruned = pruneRedundantDistWebpAssets(tmpDist, { keepWebpFallback: false });
    assert.equal(pruned.prunedCount, 1);
    assert.equal(pruned.savedBytes, 4096);
    assert.equal(fs.existsSync(path.join(tmpDist, 'atlas', 'tex', 'harbor-hero-albedo.webp')), false, 'redundant KTX2-backed WebP pruned');
    assert.equal(fs.existsSync(path.join(tmpDist, 'atlas', 'tex', 'uncovered-special.webp')), true, 'WebP without KTX2 sibling preserved');
    assert.equal(fs.existsSync(path.join(tmpDist, 'gp01', 'tex', 'helicopter-niko-albedo.webp')), true, 'gp01 WebP preserved when KTX2 sibling absent');
    assert.equal(fs.existsSync(path.join(tmpDist, 'ktx2', 'dedup-manifest.json')), true, 'writes dedup-manifest.json');
  } finally {
    fs.rmSync(tmpDist, { recursive: true, force: true });
  }
});
