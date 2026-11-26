import fs from 'node:fs/promises';
import path from 'node:path';
import zlib from 'node:zlib';
import { execFileSync } from 'node:child_process';

const WORKTREE = '/home/orion/.worktrees/codex/nc-perf-audit-20261125';
const OUT_FILE = path.join(WORKTREE, 'docs/perf-audit-20261125/data/asset-census.json');

async function walk(dir) {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  const files = [];
  for (const e of entries) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) files.push(...await walk(p));
    else if (e.isFile()) files.push(p);
  }
  return files.sort();
}

function compressSizes(buf) {
  const gz = zlib.gzipSync(buf, { level: 9 }).byteLength;
  const br = zlib.brotliCompressSync(buf, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 6 } }).byteLength;
  return { rawBytes: buf.byteLength, gzipBytes: gz, brotliBytes: br };
}

function parseGlb(buf) {
  if (buf.byteLength < 20 || buf.toString('ascii', 0, 4) !== 'glTF') return { error: 'Not GLB' };
  const version = buf.readUInt32LE(4);
  const totalLen = buf.readUInt32LE(8);
  let offset = 12;
  let json = null;
  let binBytes = 0;
  while (offset + 8 <= buf.byteLength) {
    const chunkLen = buf.readUInt32LE(offset);
    const chunkType = buf.readUInt32LE(offset + 4);
    const dataStart = offset + 8;
    if (chunkType === 0x4E4F534A) { // JSON
      json = JSON.parse(buf.subarray(dataStart, dataStart + chunkLen).toString('utf8'));
    } else if (chunkType === 0x004E4942) { // BIN
      binBytes = chunkLen;
    }
    offset = dataStart + chunkLen;
  }
  if (!json) return { error: 'Missing JSON chunk' };
  const accessors = json.accessors || [];
  let triangles = 0;
  let vertices = 0;
  let primitives = 0;
  let usesQuantization = (json.extensionsUsed || []).includes('KHR_mesh_quantization');
  let usesMeshopt = (json.extensionsUsed || []).includes('EXT_meshopt_compression');
  let usesDraco = (json.extensionsUsed || []).includes('KHR_draco_mesh_compression');
  for (const mesh of json.meshes || []) {
    for (const prim of mesh.primitives || []) {
      primitives++;
      const posIdx = prim.attributes?.POSITION;
      if (posIdx != null && accessors[posIdx]) vertices += accessors[posIdx].count || 0;
      if (prim.indices != null && accessors[prim.indices]) {
        triangles += Math.floor((accessors[prim.indices].count || 0) / 3);
      } else if (posIdx != null && accessors[posIdx]) {
        triangles += Math.floor((accessors[posIdx].count || 0) / 3);
      }
    }
  }
  const mats = (json.materials || []).map((m) => ({
    name: m.name || '',
    hasClearcoat: Boolean(m.extensions?.KHR_materials_clearcoat),
    hasTransmission: Boolean(m.extensions?.KHR_materials_transmission),
    alphaMode: m.alphaMode || 'OPAQUE',
    doubleSided: Boolean(m.doubleSided),
  }));
  return {
    version,
    totalLen,
    binBytes,
    meshes: (json.meshes || []).length,
    primitives,
    vertices,
    triangles,
    images: (json.images || []).length,
    embeddedImages: (json.images || []).filter((img) => img.bufferView != null || String(img.uri || '').startsWith('data:')).length,
    materials: mats.length,
    clearcoatMaterials: mats.filter((m) => m.hasClearcoat).length,
    extensionsUsed: json.extensionsUsed || [],
    extensionsRequired: json.extensionsRequired || [],
    usesQuantization,
    usesMeshopt,
    usesDraco,
  };
}

function parseKtx2Header(buf) {
  const magic = [0xAB, 0x4B, 0x54, 0x58, 0x20, 0x32, 0x30, 0xBB, 0x0D, 0x0A, 0x1A, 0x0A];
  if (buf.byteLength < 80) return { error: 'Too small' };
  for (let i = 0; i < magic.length; i++) if (buf[i] !== magic[i]) return { error: 'Bad KTX2 magic' };
  const vkFormat = buf.readUInt32LE(12);
  const typeSize = buf.readUInt32LE(16);
  const width = buf.readUInt32LE(20);
  const height = buf.readUInt32LE(24);
  const depth = buf.readUInt32LE(28);
  const layerCount = buf.readUInt32LE(32);
  const faceCount = buf.readUInt32LE(36);
  const levelCount = buf.readUInt32LE(40);
  const supercompressionScheme = buf.readUInt32LE(44);
  const dfdByteOffset = buf.readUInt32LE(48);
  const dfdByteLength = buf.readUInt32LE(52);
  // Look inside KTX2 Data Format Descriptor for BasisLZ/ETC1S (colorModel 163) vs UASTC (colorModel 166)
  let colorModel = null;
  if (dfdByteOffset + 12 <= buf.byteLength && dfdByteLength >= 12) {
    colorModel = buf[dfdByteOffset + 10];
  }
  const modelName = colorModel === 163 ? 'ETC1S_BasisLZ' : colorModel === 166 ? 'UASTC' : `unknown(${colorModel})`;
  const mipLevels = Math.max(1, levelCount);
  const mipFactor = levelCount > 1 ? 1.3333333 : 1.0;
  // Transcoded GPU VRAM on desktop D3D11/BPTC: BC7 (1 byte/px) for RGBA UASTC / BC7-or-BC1 (0.5 byte/px for ETC1S RGB or 1 B/px BC3/BC7 RGBA)
  const bppTranscodedDesktop = colorModel === 166 ? 1.0 : 1.0; // Conservative desktop BC7 target; mobile ETC2 RGB = 0.5, RGBA = 1.0
  const estDesktopVramBytes = Math.round(width * height * bppTranscodedDesktop * mipFactor);
  const vsUncompressedRgba8Bytes = Math.round(width * height * 4 * mipFactor);
  return {
    vkFormat,
    width,
    height,
    levelCount,
    supercompressionScheme, // 0=none, 1=BasisLZ, 2=Zstd
    basisFormat: modelName,
    estDesktopVramBytes,
    vsUncompressedRgba8Bytes,
  };
}

function getWebpSizes(paths) {
  const py = `
import sys, json
from PIL import Image
out = {}
for p in json.loads(sys.stdin.read()):
    try:
        with Image.open(p) as im:
            out[p] = {"width": im.width, "height": im.height, "mode": im.mode}
    except Exception as e:
        out[p] = {"error": str(e)}
print(json.dumps(out))
`;
  return JSON.parse(execFileSync('python3', ['-c', py], { input: JSON.stringify(paths), encoding: 'utf8', maxBuffer: 10 * 1024 * 1024 }));
}

function getOggInfo(paths) {
  const out = {};
  for (const p of paths) {
    try {
      const raw = execFileSync('ffprobe', ['-v', 'quiet', '-print_format', 'json', '-show_format', '-show_streams', p], { encoding: 'utf8' });
      const info = JSON.parse(raw);
      const st = (info.streams || [])[0] || {};
      const duration = Number(info.format?.duration || st.duration || 0);
      const sampleRate = Number(st.sample_rate || 48000);
      const channels = Number(st.channels || 1);
      const bitRate = Number(info.format?.bit_rate || st.bit_rate || 0);
      // Web Audio AudioBuffer always stores decoded Float32Array per channel at AudioContext sampleRate (~48kHz)
      const estDecodedAudioBufferBytes = Math.round(duration * sampleRate * channels * 4);
      out[p] = { durationSec: duration, sampleRate, channels, bitRate, codec: st.codec_name, estDecodedAudioBufferBytes };
    } catch (e) {
      out[p] = { error: e.message };
    }
  }
  return out;
}

const distDir = path.join(WORKTREE, 'dist');
const publicDir = path.join(WORKTREE, 'public');
const srcTexDir = path.join(WORKTREE, 'src/textures');

const distFiles = await walk(distDir);
const publicFiles = await walk(publicDir);
const srcTexFiles = await walk(srcTexDir);

const allWebpPaths = [...new Set([...distFiles, ...publicFiles, ...srcTexFiles].filter((p) => p.endsWith('.webp')))];
const webpDims = getWebpSizes(allWebpPaths);
const oggPaths = distFiles.filter((p) => p.endsWith('.ogg'));
const oggInfo = getOggInfo(oggPaths);

const distInventory = [];
const byExt = {};
for (const f of distFiles) {
  const rel = path.relative(distDir, f);
  const ext = path.extname(f).toLowerCase() || '(none)';
  const buf = await fs.readFile(f);
  const sizes = compressSizes(buf);
  const entry = { relPath: rel, ext, ...sizes };
  if (ext === '.glb') entry.glb = parseGlb(buf);
  if (ext === '.ktx2') entry.ktx2 = parseKtx2Header(buf);
  if (ext === '.webp') {
    const dim = webpDims[f] || {};
    entry.webp = {
      ...dim,
      estRgba8WithMipsBytes: dim.width && dim.height ? Math.round(dim.width * dim.height * 4 * 1.3333333) : null,
    };
  }
  if (ext === '.ogg') entry.audio = oggInfo[f];
  distInventory.push(entry);
  byExt[ext] ??= { count: 0, rawBytes: 0, gzipBytes: 0, brotliBytes: 0 };
  byExt[ext].count++;
  byExt[ext].rawBytes += sizes.rawBytes;
  byExt[ext].gzipBytes += sizes.gzipBytes;
  byExt[ext].brotliBytes += sizes.brotliBytes;
}

// Check duplication between public/atlas/tex/*.webp and public/ktx2/*.ktx2
const ktx2Bases = new Set(distInventory.filter((x) => x.relPath.startsWith('ktx2/')).map((x) => path.basename(x.relPath, '.ktx2')));
const atlasWebps = distInventory.filter((x) => x.relPath.startsWith('atlas/tex/') && x.ext === '.webp');
const duplicatedAtlasWebps = atlasWebps.filter((x) => ktx2Bases.has(path.basename(x.relPath, '.webp')));
const gp01Webps = distInventory.filter((x) => x.relPath.startsWith('gp01/tex/') && x.ext === '.webp');
const srcAssetWebps = distInventory.filter((x) => x.relPath.startsWith('assets/') && x.ext === '.webp');
const hdrAssets = distInventory.filter((x) => x.ext === '.hdr');

// Check unreferenced files in public/ by searching src/ for basename/path
const srcFiles = (await walk(path.join(WORKTREE, 'src'))).filter((p) => p.endsWith('.js') || p.endsWith('.css'));
const srcCorpus = (await Promise.all(srcFiles.map((f) => fs.readFile(f, 'utf8')))).join('\n')
  + '\n' + await fs.readFile(path.join(WORKTREE, 'index.html'), 'utf8');

const publicUnmatchedCheck = [];
for (const pf of publicFiles) {
  const rel = path.relative(publicDir, pf);
  const base = path.basename(pf);
  const stem = path.basename(pf, path.extname(pf));
  // Ignore dynamically matched stems (e.g. ktx2 mirrors atlas/tex, or pattern-loaded keys)
  const mentioned = srcCorpus.includes(base) || srcCorpus.includes(stem) || (rel.startsWith('ktx2/') && srcCorpus.includes(stem.replace(/-albedo$|-normal$|-orm$/, '')));
  if (!mentioned) publicUnmatchedCheck.push(rel);
}

const report = {
  auditedAt: new Date().toISOString(),
  commitSha: '4d15f5905ea6d9090221573881b4846c6dc89bc7',
  distSummary: {
    totalFiles: distInventory.length,
    totalRawBytes: distInventory.reduce((a, b) => a + b.rawBytes, 0),
    totalGzipBytes: distInventory.reduce((a, b) => a + b.gzipBytes, 0),
    totalBrotliBytes: distInventory.reduce((a, b) => a + b.brotliBytes, 0),
    byExtension: byExt,
  },
  bundles: distInventory.filter((x) => x.ext === '.js' || x.ext === '.css' || x.ext === '.wasm' || x.ext === '.html'),
  duplicationAndGaps: {
    atlasTexWebpCount: atlasWebps.length,
    atlasTexWebpRawBytes: atlasWebps.reduce((a, b) => a + b.rawBytes, 0),
    duplicatedByKtx2Count: duplicatedAtlasWebps.length,
    duplicatedByKtx2RawBytes: duplicatedAtlasWebps.reduce((a, b) => a + b.rawBytes, 0),
    ktx2Count: distInventory.filter((x) => x.ext === '.ktx2').length,
    ktx2RawBytes: distInventory.filter((x) => x.ext === '.ktx2').reduce((a, b) => a + b.rawBytes, 0),
    ktx2TotalEstDesktopVramBytes: distInventory.filter((x) => x.ext === '.ktx2').reduce((a, b) => a + (b.ktx2?.estDesktopVramBytes || 0), 0),
    ktx2EquivalentRgba8VramBytes: distInventory.filter((x) => x.ext === '.ktx2').reduce((a, b) => a + (b.ktx2?.vsUncompressedRgba8Bytes || 0), 0),
    gp01UncoveredWebpCount: gp01Webps.length,
    gp01UncoveredWebpRawBytes: gp01Webps.reduce((a, b) => a + b.rawBytes, 0),
    gp01UncoveredRgba8VramBytes: gp01Webps.reduce((a, b) => a + (b.webp?.estRgba8WithMipsBytes || 0), 0),
    srcBundledWebpCount: srcAssetWebps.length,
    srcBundledWebpRawBytes: srcAssetWebps.reduce((a, b) => a + b.rawBytes, 0),
    srcBundledWebpRgba8VramBytes: srcAssetWebps.reduce((a, b) => a + (b.webp?.estRgba8WithMipsBytes || 0), 0),
    hdrCount: hdrAssets.length,
    hdrRawBytes: hdrAssets.reduce((a, b) => a + b.rawBytes, 0),
    audioOggCount: oggPaths.length,
    audioOggRawBytes: distInventory.filter((x) => x.ext === '.ogg').reduce((a, b) => a + b.rawBytes, 0),
    audioTotalDurationSec: distInventory.filter((x) => x.ext === '.ogg').reduce((a, b) => a + (b.audio?.durationSec || 0), 0),
    audioEstDecodedPcmBytes: distInventory.filter((x) => x.ext === '.ogg').reduce((a, b) => a + (b.audio?.estDecodedAudioBufferBytes || 0), 0),
    publicUnmatchedNames: publicUnmatchedCheck,
  },
  glbTotals: {
    count: distInventory.filter((x) => x.ext === '.glb').length,
    rawBytes: distInventory.filter((x) => x.ext === '.glb').reduce((a, b) => a + b.rawBytes, 0),
    gzipBytes: distInventory.filter((x) => x.ext === '.glb').reduce((a, b) => a + b.gzipBytes, 0),
    totalVertices: distInventory.filter((x) => x.ext === '.glb').reduce((a, b) => a + (b.glb?.vertices || 0), 0),
    totalTriangles: distInventory.filter((x) => x.ext === '.glb').reduce((a, b) => a + (b.glb?.triangles || 0), 0),
    meshoptCount: distInventory.filter((x) => x.glb?.usesMeshopt).length,
    dracoCount: distInventory.filter((x) => x.glb?.usesDraco).length,
    quantizedCount: distInventory.filter((x) => x.glb?.usesQuantization).length,
  },
  files: distInventory,
};

await fs.writeFile(OUT_FILE, JSON.stringify(report, null, 2));
console.log('WROTE', OUT_FILE);
console.log('DIST SUMMARY:', JSON.stringify(report.distSummary, null, 2));
console.log('DUPLICATION & GAPS:', JSON.stringify(report.duplicationAndGaps, null, 2));
console.log('GLB TOTALS:', JSON.stringify(report.glbTotals, null, 2));
