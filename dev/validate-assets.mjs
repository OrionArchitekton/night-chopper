#!/usr/bin/env node
import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const KTX2_MAGIC = Buffer.from([0xab, 0x4b, 0x54, 0x58, 0x20, 0x32, 0x30, 0xbb, 0x0d, 0x0a, 0x1a, 0x0a]);
const LONG_DASH_RE = /[\u2013\u2014\u2015]/;

const TIER_TRIANGLE_CAPS = {
  heroAircraft: 20000,
  boss: 16000,
  landmark: 14000,
  fleet: 8000,
  enemy: 6000,
  crew: 4000,
  prop: 4000,
};

async function walkFiles(dir, predicate = () => true) {
  let entries;
  try {
    entries = await fs.readdir(dir, { withFileTypes: true });
  } catch {
    return [];
  }
  const results = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...(await walkFiles(full, predicate)));
    } else if (entry.isFile() && predicate(full)) {
      results.push(full);
    }
  }
  return results.sort();
}

export function parseWebpBinary(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 16) {
    return { valid: false, error: 'Buffer too short for WebP' };
  }
  if (buf.subarray(0, 4).toString('ascii') !== 'RIFF' || buf.subarray(8, 12).toString('ascii') !== 'WEBP') {
    return { valid: false, error: 'Invalid RIFF/WEBP signature' };
  }
  let offset = 12;
  while (offset + 8 <= buf.length) {
    const fourCC = buf.subarray(offset, offset + 4).toString('ascii');
    const chunkSize = buf.readUInt32LE(offset + 4);
    const dataStart = offset + 8;
    if (fourCC === 'VP8X' && dataStart + 10 <= buf.length) {
      const flags = buf[dataStart];
      const hasAlpha = (flags & 0x10) !== 0;
      const width = 1 + (buf[dataStart + 4] | (buf[dataStart + 5] << 8) | (buf[dataStart + 6] << 16));
      const height = 1 + (buf[dataStart + 7] | (buf[dataStart + 8] << 8) | (buf[dataStart + 9] << 16));
      return {
        valid: width > 0 && height > 0,
        format: 'VP8X',
        width,
        height,
        hasAlpha,
        estRgba8WithMipsBytes: Math.round(width * height * 4 * (4 / 3)),
      };
    }
    if (fourCC === 'VP8 ' && dataStart + 10 <= buf.length) {
      if (buf[dataStart + 3] === 0x9d && buf[dataStart + 4] === 0x01 && buf[dataStart + 5] === 0x2a) {
        const width = buf.readUInt16LE(dataStart + 6) & 0x3fff;
        const height = buf.readUInt16LE(dataStart + 8) & 0x3fff;
        return {
          valid: width > 0 && height > 0,
          format: 'VP8',
          width,
          height,
          hasAlpha: false,
          estRgba8WithMipsBytes: Math.round(width * height * 4 * (4 / 3)),
        };
      }
    }
    if (fourCC === 'VP8L' && dataStart + 5 <= buf.length && buf[dataStart] === 0x2f) {
      const bits = buf.readUInt32LE(dataStart + 1);
      const width = (bits & 0x3fff) + 1;
      const height = ((bits >>> 14) & 0x3fff) + 1;
      const hasAlpha = ((bits >>> 28) & 0x1) === 1;
      return {
        valid: width > 0 && height > 0,
        format: 'VP8L',
        width,
        height,
        hasAlpha,
        estRgba8WithMipsBytes: Math.round(width * height * 4 * (4 / 3)),
      };
    }
    offset = dataStart + chunkSize + (chunkSize % 2);
  }
  return { valid: false, error: 'Missing VP8/VP8L/VP8X bitstream chunk' };
}

export function parseKtx2Binary(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 80) {
    return { valid: false, error: 'Buffer shorter than 80-byte KTX2 header' };
  }
  if (!buf.subarray(0, 12).equals(KTX2_MAGIC)) {
    return { valid: false, error: 'Invalid KTX2 magic identifier' };
  }
  const vkFormat = buf.readUInt32LE(12);
  const typeSize = buf.readUInt32LE(16);
  const width = buf.readUInt32LE(20);
  const height = buf.readUInt32LE(24);
  const depth = buf.readUInt32LE(28);
  const layerCount = buf.readUInt32LE(32);
  const faceCount = buf.readUInt32LE(36);
  const levels = buf.readUInt32LE(40);
  const supercompressionScheme = buf.readUInt32LE(44);
  const dfdByteOffset = buf.readUInt32LE(48);
  const dfdByteLength = buf.readUInt32LE(52);

  let dfdColorModel = null;
  let dfdTransferFunction = null;
  if (dfdByteOffset + 16 <= buf.length && dfdByteLength >= 16) {
    // DFD starts with 4-byte totalSize, followed by basic descriptor header:
    // +4 vendorId(2), +6 descriptorType(2), +8 versionNumber(2), +10 descriptorBlockSize(2),
    // +12 colorModel(1), +13 colorPrimaries(1), +14 transferFunction(1), +15 flags(1)
    dfdColorModel = buf[dfdByteOffset + 12];
    dfdTransferFunction = buf[dfdByteOffset + 14];
  }

  let codec = 'unknown';
  if (dfdColorModel === 163 || supercompressionScheme === 1) {
    codec = 'ETC1S';
  } else if (dfdColorModel === 166) {
    codec = 'UASTC';
  } else if (vkFormat !== 0) {
    codec = `VK_${vkFormat}`;
  }

  // KHR_DF_TRANSFER_LINEAR = 1, KHR_DF_TRANSFER_SRGB = 2
  const colorSpace = dfdTransferFunction === 2 ? 'srgb' : dfdTransferFunction === 1 ? 'linear' : 'unknown';
  const mipFactor = levels > 1 ? 4 / 3 : 1;
  const estDesktopBc7VramBytes = Math.round(width * height * 1.0 * mipFactor);

  return {
    valid: width > 0 && height > 0 && levels >= 1,
    vkFormat,
    typeSize,
    width,
    height,
    depth,
    layerCount,
    faceCount,
    levels,
    supercompressionScheme,
    dfdColorModel,
    dfdTransferFunction,
    codec,
    colorSpace,
    estDesktopBc7VramBytes,
  };
}

function classifyGlbTier(relPath) {
  const norm = relPath.replace(/\\/g, '/');
  if (norm.includes('public/gp01/')) {
    const base = path.basename(norm);
    return base.startsWith('boss-') ? 'boss' : 'heroAircraft';
  }
  if (norm.includes('public/atlas/landmarks/')) return 'landmark';
  if (norm.includes('public/atlas/fleet/')) return 'fleet';
  if (norm.includes('public/atlas/enemies/')) return 'enemy';
  if (norm.endsWith('crew-survivor.glb')) return 'crew';
  return 'prop';
}

export function parseGlbBinary(buf, relPath = '') {
  if (!Buffer.isBuffer(buf) || buf.length < 20) {
    return { valid: false, error: 'Buffer shorter than 20-byte GLB header' };
  }
  if (buf.subarray(0, 4).toString('ascii') !== 'glTF') {
    return { valid: false, error: 'Invalid glTF magic' };
  }
  const version = buf.readUInt32LE(4);
  const totalLen = buf.readUInt32LE(8);
  if (version !== 2 || totalLen > buf.length) {
    return { valid: false, error: `Invalid GLB version (${version}) or truncated length (${totalLen} > ${buf.length})` };
  }

  let offset = 12;
  let gltf = null;
  let binChunk = null;
  while (offset + 8 <= totalLen) {
    const chunkLen = buf.readUInt32LE(offset);
    const chunkType = buf.readUInt32LE(offset + 4);
    const start = offset + 8;
    const end = start + chunkLen;
    if (end > buf.length) {
      return { valid: false, error: 'Truncated GLB chunk' };
    }
    if (chunkType === 0x4e4f534a) {
      try {
        gltf = JSON.parse(buf.subarray(start, end).toString('utf8').replace(/[\0\s]+$/, ''));
      } catch (err) {
        return { valid: false, error: `Invalid GLB JSON: ${err.message}` };
      }
    } else if (chunkType === 0x004e4942) {
      binChunk = buf.subarray(start, end);
    }
    offset = end;
  }
  if (!gltf) {
    return { valid: false, error: 'Missing JSON chunk in GLB' };
  }

  const accessors = gltf.accessors || [];
  const bufferViews = gltf.bufferViews || [];
  const attrsPresent = new Set();
  let vertices = 0;
  let triangles = 0;
  let primitives = 0;
  let indexedPrimitives = 0;
  let nonIndexedPrimitives = 0;
  const minBounds = [Infinity, Infinity, Infinity];
  const maxBounds = [-Infinity, -Infinity, -Infinity];

  for (const mesh of gltf.meshes || []) {
    for (const prim of mesh.primitives || []) {
      primitives++;
      const attrs = prim.attributes || {};
      for (const k of Object.keys(attrs)) attrsPresent.add(k);
      const posIdx = attrs.POSITION;
      let vCount = 0;
      if (posIdx !== undefined && accessors[posIdx]) {
        const posAcc = accessors[posIdx];
        vCount = posAcc.count || 0;
        vertices += vCount;
        if (Array.isArray(posAcc.min) && Array.isArray(posAcc.max) && posAcc.min.length >= 3 && posAcc.max.length >= 3) {
          for (let c = 0; c < 3; c++) {
            if (Number.isFinite(posAcc.min[c])) minBounds[c] = Math.min(minBounds[c], posAcc.min[c]);
            if (Number.isFinite(posAcc.max[c])) maxBounds[c] = Math.max(maxBounds[c], posAcc.max[c]);
          }
        } else if (binChunk && posAcc.componentType === 5126 && posAcc.type === 'VEC3' && bufferViews[posAcc.bufferView]) {
          const bv = bufferViews[posAcc.bufferView];
          const stride = bv.byteStride || 12;
          const base = (bv.byteOffset || 0) + (posAcc.byteOffset || 0);
          for (let i = 0; i < vCount; i++) {
            const pOff = base + i * stride;
            if (pOff + 12 <= binChunk.length) {
              for (let c = 0; c < 3; c++) {
                const v = binChunk.readFloatLE(pOff + c * 4);
                minBounds[c] = Math.min(minBounds[c], v);
                maxBounds[c] = Math.max(maxBounds[c], v);
              }
            }
          }
        }
      }
      if (prim.indices !== undefined && accessors[prim.indices]) {
        indexedPrimitives++;
        triangles += Math.floor((accessors[prim.indices].count || 0) / 3);
      } else {
        nonIndexedPrimitives++;
        triangles += Math.floor(vCount / 3);
      }
    }
  }

  const hasFiniteBounds = minBounds.every(Number.isFinite) && maxBounds.every(Number.isFinite);
  const bboxMinM = hasFiniteBounds ? minBounds.map(v => Number(v.toFixed(3))) : [0, 0, 0];
  const bboxMaxM = hasFiniteBounds ? maxBounds.map(v => Number(v.toFixed(3))) : [0, 0, 0];
  const bboxSizeM = hasFiniteBounds
    ? [0, 1, 2].map(i => Number((maxBounds[i] - minBounds[i]).toFixed(3)))
    : [0, 0, 0];

  const extUsed = gltf.extensionsUsed || [];
  const extReq = gltf.extensionsRequired || [];
  const materials = gltf.materials || [];
  const hasAtlasPbr = materials.some(m => m?.extras?.atlasPbr && typeof m.extras.atlasPbr === 'object');
  const embeddedImages = (gltf.images || []).length;
  const tier = classifyGlbTier(relPath);

  return {
    valid: (gltf.meshes || []).length > 0 && vertices > 0 && triangles > 0 && hasFiniteBounds,
    version,
    bytes: buf.length,
    tier,
    maxTriangleCap: TIER_TRIANGLE_CAPS[tier] || 16000,
    meshes: (gltf.meshes || []).length,
    nodes: (gltf.nodes || []).length,
    primitives,
    indexedPrimitives,
    nonIndexedPrimitives,
    vertices,
    triangles,
    hasPosition: attrsPresent.has('POSITION'),
    hasNormal: attrsPresent.has('NORMAL'),
    hasTangent: attrsPresent.has('TANGENT'),
    hasTexcoord0: attrsPresent.has('TEXCOORD_0'),
    hasTexcoord1: attrsPresent.has('TEXCOORD_1'),
    usesQuantization: extUsed.includes('KHR_mesh_quantization'),
    usesMeshopt: extUsed.includes('EXT_meshopt_compression'),
    usesDraco: extUsed.includes('KHR_draco_mesh_compression') || extReq.includes('KHR_draco_mesh_compression'),
    embeddedImages,
    hasAtlasPbr,
    materialNames: materials.map(m => m.name || ''),
    bboxMinM,
    bboxMaxM,
    bboxSizeM,
  };
}

export function parseHdrBinary(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 24) {
    return { valid: false, error: 'Buffer too short for Radiance HDR' };
  }
  const head = buf.subarray(0, Math.min(buf.length, 512)).toString('ascii');
  if (!head.startsWith('#?RADIANCE') && !head.startsWith('#?RGBE')) {
    return { valid: false, error: 'Missing #?RADIANCE / #?RGBE signature' };
  }
  const blankIdx = buf.indexOf(Buffer.from('\n\n'));
  if (blankIdx === -1) {
    return { valid: false, error: 'Missing header terminator blank line' };
  }
  const rest = buf.subarray(blankIdx + 2, Math.min(buf.length, blankIdx + 128)).toString('ascii');
  const firstLine = rest.split('\n')[0]?.trim() || '';
  const match = firstLine.match(/^-Y\s+(\d+)\s+\+X\s+(\d+)$/);
  if (!match) {
    return { valid: false, error: `Unrecognized HDR resolution line: ${firstLine}` };
  }
  const height = Number(match[1]);
  const width = Number(match[2]);
  return {
    valid: width > 0 && height > 0,
    width,
    height,
    bytes: buf.length,
  };
}

export function expectedKtx2SpecForStem(stem) {
  const clean = String(stem || '').replace(/\.(webp|ktx2)$/i, '');
  if (
    clean.endsWith('-orm') ||
    clean.endsWith('-normal') ||
    /^vfx-.*-(pos|neg)$/.test(clean)
  ) {
    return { codec: 'UASTC', colorSpace: 'linear' };
  }
  if (/^vfx-.*-col$/.test(clean) || clean === 'foliage-albedo') {
    return { codec: 'UASTC', colorSpace: 'srgb' };
  }
  return { codec: 'ETC1S', colorSpace: 'srgb' };
}

export async function validateAssetRepository(rootDir, {
  minKtx2SizePx = 128,
  maxTotalKtx2Bc7VramBytes = 180 * 1024 * 1024,
  requireFullSkySet = true,
  requireArchitecturalUv2 = false,
} = {}) {
  const root = path.resolve(rootDir);
  const violations = [];

  const glbPaths = await walkFiles(path.join(root, 'public'), p => p.endsWith('.glb'));
  const webpPaths = [
    ...(await walkFiles(path.join(root, 'public'), p => p.endsWith('.webp'))),
    ...(await walkFiles(path.join(root, 'src/textures'), p => p.endsWith('.webp'))),
  ].sort();
  const ktx2Paths = await walkFiles(path.join(root, 'public/ktx2'), p => p.endsWith('.ktx2'));
  const hdrPaths = await walkFiles(path.join(root, 'src/textures/skies'), p => p.endsWith('.hdr'));
  const licensePaths = await walkFiles(path.join(root, 'public/licenses'), () => true);

  const glbs = [];
  for (const abs of glbPaths) {
    const rel = path.relative(root, abs).replace(/\\/g, '/');
    const buf = await fs.readFile(abs);
    const info = parseGlbBinary(buf, rel);
    glbs.push({ path: rel, ...info });
    if (!info.valid) {
      violations.push({ code: 'GLB_INVALID', path: rel, detail: info.error || 'Invalid GLB structure' });
      continue;
    }
    if (!info.usesQuantization) {
      violations.push({ code: 'GLB_UNQUANTIZED', path: rel, detail: 'Missing KHR_mesh_quantization' });
    }
    if (info.usesDraco) {
      violations.push({ code: 'GLB_DRACO_FORBIDDEN', path: rel, detail: 'Draco forbidden; use KHR_mesh_quantization (+ optional EXT_meshopt_compression)' });
    }
    if (!info.hasTangent) {
      violations.push({ code: 'GLB_MISSING_TANGENT', path: rel, detail: 'Missing MikkTSpace TANGENT attribute' });
    }
    if (!info.hasTexcoord0) {
      violations.push({ code: 'GLB_MISSING_UV0', path: rel, detail: 'Missing TEXCOORD_0 attribute' });
    }
    if (info.embeddedImages > 0) {
      violations.push({ code: 'GLB_EMBEDDED_IMAGES', path: rel, detail: `Found ${info.embeddedImages} embedded images (breaks headless GLTFLoader)` });
    }
    if (!info.hasAtlasPbr) {
      violations.push({ code: 'GLB_MISSING_SIDECAR_PBR', path: rel, detail: 'Missing material.extras.atlasPbr sidecar metadata' });
    }
    if (info.triangles > info.maxTriangleCap) {
      violations.push({
        code: 'GLB_TRIANGLE_BUDGET_EXCEEDED',
        path: rel,
        detail: `${info.triangles} triangles exceeds ${info.tier} cap ${info.maxTriangleCap}`,
      });
    }
    if (
      requireArchitecturalUv2 &&
      (rel.startsWith('public/atlas/landmarks/') || /\/roof-[^/]+\.glb$/.test(rel)) &&
      !info.hasTexcoord1
    ) {
      violations.push({
        code: 'GLB_MISSING_UV2',
        path: rel,
        detail: 'Architectural/landmark GLB missing TEXCOORD_1 lightmap/AO UV channel',
      });
    }
  }

  const webps = [];
  const webpByStem = new Map();
  for (const abs of webpPaths) {
    const rel = path.relative(root, abs).replace(/\\/g, '/');
    const stem = path.basename(abs, '.webp');
    const buf = await fs.readFile(abs);
    const info = parseWebpBinary(buf);
    webps.push({ path: rel, stem, bytes: buf.length, ...info });
    if (webpByStem.has(stem)) {
      violations.push({
        code: 'WEBP_STEM_COLLISION',
        path: rel,
        detail: `Duplicate WebP stem '${stem}' collides with ${webpByStem.get(stem).path}`,
      });
    } else {
      webpByStem.set(stem, { path: rel, ...info });
    }
    if (!info.valid) {
      violations.push({ code: 'WEBP_INVALID', path: rel, detail: info.error || 'Invalid WebP' });
      continue;
    }
    if (info.width % 4 !== 0 || info.height % 4 !== 0) {
      violations.push({
        code: 'WEBP_ALIGNMENT_INVALID',
        path: rel,
        detail: `Dimensions ${info.width}x${info.height} are not a multiple of 4x4 BasisU blocks`,
      });
    }
  }

  const ktx2s = [];
  const ktx2ByStem = new Map();
  for (const abs of ktx2Paths) {
    const rel = path.relative(root, abs).replace(/\\/g, '/');
    const stem = path.basename(abs, '.ktx2');
    const buf = await fs.readFile(abs);
    const info = parseKtx2Binary(buf);
    const expected = expectedKtx2SpecForStem(stem);
    ktx2s.push({ path: rel, stem, bytes: buf.length, expectedCodec: expected.codec, expectedColorSpace: expected.colorSpace, ...info });
    ktx2ByStem.set(stem, { path: rel, ...info });

    if (!info.valid) {
      violations.push({ code: 'KTX2_INVALID', path: rel, detail: info.error || 'Invalid KTX2' });
      continue;
    }
    if (Math.min(info.width, info.height) >= 4 && info.levels < 2) {
      violations.push({ code: 'KTX2_MISSING_MIPMAPS', path: rel, detail: `Expected mipmap chain, got levels=${info.levels}` });
    }
    if (stem.endsWith('-orm') && info.codec !== 'UASTC') {
      violations.push({
        code: 'KTX2_ORM_NOT_UASTC',
        path: rel,
        detail: `ORM packed map must use UASTC, got ${info.codec}`,
      });
    } else if (info.codec !== expected.codec) {
      violations.push({
        code: 'KTX2_CODEC_MISMATCH',
        path: rel,
        detail: `Expected ${expected.codec} for ${stem}, got ${info.codec}`,
      });
    }
    if (info.colorSpace !== expected.colorSpace) {
      violations.push({
        code: 'KTX2_COLORSPACE_MISMATCH',
        path: rel,
        detail: `Expected DFD transfer '${expected.colorSpace}' for ${stem}, got '${info.colorSpace}' (dfdTransferFunction=${info.dfdTransferFunction})`,
      });
    }
    const peer = webpByStem.get(stem);
    if (peer && peer.valid && (peer.width !== info.width || peer.height !== info.height)) {
      violations.push({
        code: 'KTX2_DIMENSION_MISMATCH',
        path: rel,
        detail: `KTX2 ${info.width}x${info.height} != source WebP ${peer.width}x${peer.height} (${peer.path})`,
      });
    }
  }

  const webpWithoutKtx2 = [];
  for (const w of webps) {
    if (!w.valid) continue;
    if (Math.max(w.width, w.height) >= minKtx2SizePx && !ktx2ByStem.has(w.stem)) {
      webpWithoutKtx2.push(w.path);
      violations.push({
        code: 'WEBP_MISSING_KTX2',
        path: w.path,
        detail: `Missing public/ktx2/${w.stem}.ktx2 for ${w.width}x${w.height} texture`,
      });
    }
  }

  const totalKtx2Bc7VramBytes = ktx2s.reduce((sum, k) => sum + (k.estDesktopBc7VramBytes || 0), 0);
  if (totalKtx2Bc7VramBytes > maxTotalKtx2Bc7VramBytes) {
    violations.push({
      code: 'VRAM_BUDGET_EXCEEDED',
      path: 'public/ktx2',
      detail: `Estimated BC7 VRAM ${totalKtx2Bc7VramBytes} B exceeds cap ${maxTotalKtx2Bc7VramBytes} B`,
    });
  }

  const hdrs = [];
  for (const abs of hdrPaths) {
    const rel = path.relative(root, abs).replace(/\\/g, '/');
    const buf = await fs.readFile(abs);
    const info = parseHdrBinary(buf);
    hdrs.push({ path: rel, ...info });
    if (!info.valid) {
      violations.push({ code: 'HDR_INVALID', path: rel, detail: info.error || 'Invalid HDR file' });
    }
  }
  if (requireFullSkySet && hdrs.length !== 10) {
    violations.push({
      code: 'HDR_COUNT_MISMATCH',
      path: 'src/textures/skies',
      detail: `Expected 10 mission IBL .hdr probes, found ${hdrs.length}`,
    });
  }

  const assetProvenanceRel = 'public/licenses/ASSET-PROVENANCE.md';
  const assetProvenanceAbs = path.join(root, assetProvenanceRel);
  let hasAssetProvenance = false;
  try {
    const provText = await fs.readFile(assetProvenanceAbs, 'utf8');
    hasAssetProvenance = true;
    if (!/SPDX-License-Identifier:/i.test(provText) && !/\b(CC0-1\.0|Apache-2\.0|MIT)\b/.test(provText)) {
      violations.push({
        code: 'PROVENANCE_SPDX_MISSING',
        path: assetProvenanceRel,
        detail: 'ASSET-PROVENANCE.md must declare SPDX license identifiers (CC0-1.0 / MIT / Apache-2.0)',
      });
    }
  } catch {
    violations.push({
      code: 'PROVENANCE_MISSING',
      path: assetProvenanceRel,
      detail: 'Missing public/licenses/ASSET-PROVENANCE.md covering visual/3D/font/transcoder provenance',
    });
  }

  for (const abs of licensePaths) {
    const rel = path.relative(root, abs).replace(/\\/g, '/');
    const text = await fs.readFile(abs, 'utf8');
    if (LONG_DASH_RE.test(text)) {
      violations.push({
        code: 'LONG_DASH_FORBIDDEN',
        path: rel,
        detail: 'Unicode long dash (U+2013/U+2014/U+2015) forbidden by Orion estate style rule',
      });
    }
  }

  const ormEtc1sFiles = ktx2s.filter(k => k.stem.endsWith('-orm') && k.codec === 'ETC1S').map(k => k.path);
  const summary = {
    glbCount: glbs.length,
    glbTotalBytes: glbs.reduce((s, g) => s + (g.bytes || 0), 0),
    glbTotalTriangles: glbs.reduce((s, g) => s + (g.triangles || 0), 0),
    glbQuantizedCount: glbs.filter(g => g.usesQuantization).length,
    glbTangentCount: glbs.filter(g => g.hasTangent).length,
    glbTexcoord1Count: glbs.filter(g => g.hasTexcoord1).length,
    webpCount: webps.length,
    webpTotalBytes: webps.reduce((s, w) => s + (w.bytes || 0), 0),
    webpTotalRgba8VramBytes: webps.reduce((s, w) => s + (w.estRgba8WithMipsBytes || 0), 0),
    webpWithoutKtx2Count: webpWithoutKtx2.length,
    ktx2Count: ktx2s.length,
    ktx2TotalBytes: ktx2s.reduce((s, k) => s + (k.bytes || 0), 0),
    ktx2TotalBc7VramBytes: totalKtx2Bc7VramBytes,
    ktx2UastcCount: ktx2s.filter(k => k.codec === 'UASTC').length,
    ktx2Etc1sCount: ktx2s.filter(k => k.codec === 'ETC1S').length,
    ktx2OrmEtc1sCount: ormEtc1sFiles.length,
    hdrCount: hdrs.length,
    hdrTotalBytes: hdrs.reduce((s, h) => s + (h.bytes || 0), 0),
    licenseFileCount: licensePaths.length,
    hasAssetProvenance,
    violationCount: violations.length,
  };

  return {
    ok: violations.length === 0,
    summary,
    violations,
    ormEtc1sFiles,
    webpWithoutKtx2,
    glbs,
    webps,
    ktx2s,
    hdrs,
  };
}

async function runCli(argv) {
  const strict = argv.includes('--strict');
  const asJson = argv.includes('--json');
  const requireUv2 = argv.includes('--require-arch-uv2');
  const writeIdx = argv.indexOf('--write');
  const writePath = writeIdx !== -1 && argv[writeIdx + 1] ? path.resolve(argv[writeIdx + 1]) : null;
  const rootIdx = argv.indexOf('--root');
  const rootDir = rootIdx !== -1 && argv[rootIdx + 1] ? path.resolve(argv[rootIdx + 1]) : process.cwd();

  const report = await validateAssetRepository(rootDir, {
    requireArchitecturalUv2: requireUv2,
  });

  if (writePath) {
    await fs.mkdir(path.dirname(writePath), { recursive: true });
    await fs.writeFile(writePath, JSON.stringify(report, null, 2) + '\n', 'utf8');
  }

  if (asJson) {
    process.stdout.write(JSON.stringify({ ok: report.ok, summary: report.summary, violations: report.violations }, null, 2) + '\n');
  } else {
    const s = report.summary;
    console.log(
      `[validate-assets] ok=${report.ok} glbs=${s.glbCount} (quant=${s.glbQuantizedCount}, uv2=${s.glbTexcoord1Count}, tris=${s.glbTotalTriangles}) ` +
      `webps=${s.webpCount} ktx2s=${s.ktx2Count} (uastc=${s.ktx2UastcCount}, etc1s=${s.ktx2Etc1sCount}, ormEtc1s=${s.ktx2OrmEtc1sCount}, missingKtx2=${s.webpWithoutKtx2Count}, bc7MiB=${(s.ktx2TotalBc7VramBytes / (1024 * 1024)).toFixed(2)}) ` +
      `hdrs=${s.hdrCount} violations=${s.violationCount}`
    );
    for (const v of report.violations.slice(0, 20)) {
      console.log(`  - [${v.code}] ${v.path}: ${v.detail}`);
    }
    if (report.violations.length > 20) {
      console.log(`  ... and ${report.violations.length - 20} more violation(s)`);
    }
  }

  if (strict && !report.ok) {
    process.exitCode = 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  runCli(process.argv.slice(2)).catch(err => {
    console.error(err);
    process.exitCode = 1;
  });
}
