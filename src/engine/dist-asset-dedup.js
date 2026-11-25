/**
 * Build-time dist/ duplicate WebP-vs-KTX2 deduplication helper and Vite plugin (PERF-017).
 *
 * Keeps 100% of source public/atlas/tex/*.webp and public/gp01/tex/*.webp untouched for
 * source validators and offline bakes, and prunes redundant WebPs inside built dist/ ONLY
 * when BOTH dist/basis/basis_transcoder.wasm AND a valid dist/ktx2/<stem>.ktx2 sibling
 * exist (unless NC_KEEP_DIST_WEBP_FALLBACK=1 is set). Any WebP without a KTX2 sibling
 * (such as gp01/tex before KTX2 bake merge) is automatically preserved in dist/.
 */

import fs from 'node:fs';
import path from 'node:path';

const KTX2_MAGIC = Buffer.from([0xab, 0x4b, 0x54, 0x58, 0x20, 0x32, 0x30, 0xbb, 0x0d, 0x0a, 0x1a, 0x0a]);

function hasValidKtx2File(ktx2Path) {
  try {
    const stat = fs.statSync(ktx2Path);
    if (!stat.isFile() || stat.size < 64) return false;
    const fd = fs.openSync(ktx2Path, 'r');
    const hdr = Buffer.alloc(12);
    try {
      fs.readSync(fd, hdr, 0, 12, 0);
    } finally {
      fs.closeSync(fd);
    }
    return hdr.equals(KTX2_MAGIC);
  } catch {
    return false;
  }
}

export function pruneRedundantDistWebpAssets(
  distDir,
  {
    keepWebpFallback = false,
    dedupeSubdirs = ['atlas/tex'],
  } = {}
) {
  const basisWasm = path.join(distDir, 'basis', 'basis_transcoder.wasm');
  const ktx2Dir = path.join(distDir, 'ktx2');
  const basisTranscoderPresent = fs.existsSync(basisWasm) && fs.statSync(basisWasm).size > 512;

  const prunedFiles = [];
  let savedBytes = 0;
  let preservedCount = 0;

  if (!keepWebpFallback && basisTranscoderPresent && fs.existsSync(ktx2Dir)) {
    for (const relSubdir of dedupeSubdirs) {
      const targetDir = path.join(distDir, relSubdir);
      if (!fs.existsSync(targetDir)) continue;
      const entries = fs.readdirSync(targetDir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
      for (const entry of entries) {
        if (!entry.isFile() || !entry.name.endsWith('.webp')) continue;
        const stem = entry.name.slice(0, -5);
        const ktx2Sibling = path.join(ktx2Dir, `${stem}.ktx2`);
        const fullWebp = path.join(targetDir, entry.name);
        if (hasValidKtx2File(ktx2Sibling)) {
          const size = fs.statSync(fullWebp).size;
          fs.unlinkSync(fullWebp);
          savedBytes += size;
          prunedFiles.push(`${relSubdir}/${entry.name}`);
        } else {
          preservedCount++;
        }
      }
    }
  }

  const manifest = {
    schemaVersion: 1,
    keepWebpFallback: Boolean(keepWebpFallback),
    basisTranscoderPresent,
    prunedCount: prunedFiles.length,
    preservedCount,
    savedBytes,
    prunedFiles,
  };

  if (fs.existsSync(ktx2Dir)) {
    fs.writeFileSync(path.join(ktx2Dir, 'dedup-manifest.json'), JSON.stringify(manifest, null, 2), 'utf8');
  }

  return manifest;
}

export function createDistKtx2DedupPlugin({
  outDir = 'dist',
  keepWebpFallback = process.env.NC_KEEP_DIST_WEBP_FALLBACK === '1',
  dedupeSubdirs = ['atlas/tex'],
} = {}) {
  let resolvedRoot = process.cwd();
  let resolvedOutDir = outDir;
  let writeEnabled = true;

  return {
    name: 'nc-dedupe-dist-ktx2-webp',
    apply: 'build',
    configResolved(config) {
      resolvedRoot = config.root || process.cwd();
      resolvedOutDir = config.build?.outDir || outDir;
      writeEnabled = config.build?.write !== false;
    },
    closeBundle() {
      if (!writeEnabled) return;
      const absDist = path.resolve(resolvedRoot, resolvedOutDir);
      if (!fs.existsSync(absDist)) return;
      pruneRedundantDistWebpAssets(absDist, { keepWebpFallback, dedupeSubdirs });
    },
  };
}
