import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import {
  parseWebpBinary,
  parseKtx2Binary,
  parseGlbBinary,
  parseHdrBinary,
  expectedKtx2SpecForStem,
  validateAssetRepository,
} from '../dev/validate-assets.mjs';
import { encodingProfileFor, discoverSourceWebps } from '../dev/bake-ktx2-atlases.mjs';

const ROOT_DIR = path.resolve(new URL('..', import.meta.url).pathname);

function buildMinimalKtx2({
  width = 256,
  height = 256,
  levels = 9,
  supercompressionScheme = 2,
  dfdColorModel = 166,
  dfdTransferFunction = 1,
} = {}) {
  const magic = Buffer.from([0xab, 0x4b, 0x54, 0x58, 0x20, 0x32, 0x30, 0xbb, 0x0d, 0x0a, 0x1a, 0x0a]);
  const dfdOffset = 80 + Math.max(1, levels) * 24;
  const dfdLength = 44;
  const buf = Buffer.alloc(dfdOffset + dfdLength);
  magic.copy(buf, 0);
  buf.writeUInt32LE(0, 12); // vkFormat = VK_FORMAT_UNDEFINED (BasisU)
  buf.writeUInt32LE(1, 16); // typeSize
  buf.writeUInt32LE(width, 20);
  buf.writeUInt32LE(height, 24);
  buf.writeUInt32LE(0, 28); // pixelDepth
  buf.writeUInt32LE(0, 32); // layerCount
  buf.writeUInt32LE(1, 36); // faceCount
  buf.writeUInt32LE(levels, 40);
  buf.writeUInt32LE(supercompressionScheme, 44);
  buf.writeUInt32LE(dfdOffset, 48);
  buf.writeUInt32LE(dfdLength, 52);
  buf.writeUInt32LE(dfdLength, dfdOffset);
  buf[dfdOffset + 12] = dfdColorModel;
  buf[dfdOffset + 14] = dfdTransferFunction;
  return buf;
}

test('Slice 1: binary parsers decode real WebP, KTX2, GLB, and Radiance HDR headers deterministically', async () => {
  const webpBuf = await fs.readFile(path.join(ROOT_DIR, 'public/gp01/tex/helicopter-niko-albedo.webp'));
  const webpInfo = parseWebpBinary(webpBuf);
  assert.equal(webpInfo.valid, true);
  assert.ok(webpInfo.width >= 512 && webpInfo.width % 4 === 0);
  assert.ok(webpInfo.height >= 512 && webpInfo.height % 4 === 0);

  const uastcLinear = parseKtx2Binary(
    buildMinimalKtx2({ width: 512, height: 512, levels: 10, supercompressionScheme: 2, dfdColorModel: 166, dfdTransferFunction: 1 })
  );
  assert.equal(uastcLinear.valid, true);
  assert.equal(uastcLinear.codec, 'UASTC');
  assert.equal(uastcLinear.colorSpace, 'linear');
  assert.equal(uastcLinear.levels, 10);

  const etc1sSrgb = parseKtx2Binary(
    buildMinimalKtx2({ width: 512, height: 512, levels: 10, supercompressionScheme: 1, dfdColorModel: 163, dfdTransferFunction: 2 })
  );
  assert.equal(etc1sSrgb.valid, true);
  assert.equal(etc1sSrgb.codec, 'ETC1S');
  assert.equal(etc1sSrgb.colorSpace, 'srgb');

  const glbBuf = await fs.readFile(path.join(ROOT_DIR, 'public/gp01/helicopter-niko.glb'));
  const glbInfo = parseGlbBinary(glbBuf);
  assert.equal(glbInfo.valid, true);
  assert.equal(glbInfo.usesQuantization, true);
  assert.equal(glbInfo.hasTangent, true);
  assert.equal(glbInfo.hasTexcoord0, true);
  assert.equal(glbInfo.embeddedImages, 0);
  assert.equal(glbInfo.hasAtlasPbr, true);
  assert.ok(glbInfo.triangles > 1000 && glbInfo.triangles <= 20000);

  const hdrBuf = await fs.readFile(path.join(ROOT_DIR, 'src/textures/skies/harbor-ibl.hdr'));
  const hdrInfo = parseHdrBinary(hdrBuf);
  assert.equal(hdrInfo.valid, true);
  assert.equal(hdrInfo.width, 256);
  assert.equal(hdrInfo.height, 128);
});

test('Slice 1: expectedKtx2SpecForStem enforces UASTC linear on ORM/normal/6-way lightmaps and sRGB on color maps', () => {
  assert.deepEqual(expectedKtx2SpecForStem('harbor-hero-orm'), { codec: 'UASTC', colorSpace: 'linear' });
  assert.deepEqual(expectedKtx2SpecForStem('helicopter-niko-normal'), { codec: 'UASTC', colorSpace: 'linear' });
  assert.deepEqual(expectedKtx2SpecForStem('vfx-explosion-pos'), { codec: 'UASTC', colorSpace: 'linear' });
  assert.deepEqual(expectedKtx2SpecForStem('vfx-smoke-neg'), { codec: 'UASTC', colorSpace: 'linear' });
  assert.deepEqual(expectedKtx2SpecForStem('vfx-explosion-col'), { codec: 'UASTC', colorSpace: 'srgb' });
  assert.deepEqual(expectedKtx2SpecForStem('foliage-albedo'), { codec: 'UASTC', colorSpace: 'srgb' });
  assert.deepEqual(expectedKtx2SpecForStem('harbor-hero-albedo'), { codec: 'ETC1S', colorSpace: 'srgb' });
  assert.deepEqual(expectedKtx2SpecForStem('harbor-hero-emissive'), { codec: 'ETC1S', colorSpace: 'srgb' });
  assert.deepEqual(expectedKtx2SpecForStem('cockpit-mfd'), { codec: 'ETC1S', colorSpace: 'srgb' });
});

test('Slice 1: canary fixture fails closed on ETC1S ORM, wrong DFD transfer function, missing KTX2 peer, or long dash in provenance', async () => {
  const tmpRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'nc-asset-gate-'));
  try {
    await fs.mkdir(path.join(tmpRoot, 'public/atlas/tex'), { recursive: true });
    await fs.mkdir(path.join(tmpRoot, 'public/ktx2'), { recursive: true });
    await fs.mkdir(path.join(tmpRoot, 'public/licenses'), { recursive: true });
    await fs.mkdir(path.join(tmpRoot, 'src/textures/skies'), { recursive: true });

    // Copy one real WebP as a 512x512 test ORM texture + one uncovered WebP
    const sampleWebp = await fs.readFile(path.join(ROOT_DIR, 'public/gp01/tex/helicopter-niko-orm.webp'));
    const sampleInfo = parseWebpBinary(sampleWebp);
    await fs.writeFile(path.join(tmpRoot, 'public/atlas/tex/canary-orm.webp'), sampleWebp);
    await fs.writeFile(path.join(tmpRoot, 'public/atlas/tex/uncovered-albedo.webp'), sampleWebp);

    // Deliberately write an ETC1S + sRGB KTX2 for canary-orm (two violations: wrong codec + wrong colorSpace)
    await fs.writeFile(
      path.join(tmpRoot, 'public/ktx2/canary-orm.ktx2'),
      buildMinimalKtx2({
        width: sampleInfo.width,
        height: sampleInfo.height,
        levels: 9,
        supercompressionScheme: 1,
        dfdColorModel: 163,
        dfdTransferFunction: 2,
      })
    );

    // Deliberately include a banned U+2014 em-dash in provenance doc
    await fs.writeFile(
      path.join(tmpRoot, 'public/licenses/ASSET-PROVENANCE.md'),
      '# Provenance \u2014 Bad Dash\nSPDX-License-Identifier: CC0-1.0\n'
    );

    const report = await validateAssetRepository(tmpRoot, { requireFullSkySet: false });
    const codes = new Set(report.violations.map(v => v.code));
    assert.equal(report.ok, false);
    assert.equal(codes.has('KTX2_ORM_NOT_UASTC'), true, 'must reject ETC1S on -orm.ktx2');
    assert.equal(codes.has('KTX2_COLORSPACE_MISMATCH'), true, 'must reject sRGB transfer function on linear ORM');
    assert.equal(codes.has('WEBP_MISSING_KTX2'), true, 'must reject >128px WebP without KTX2 peer');
    assert.equal(codes.has('LONG_DASH_FORBIDDEN'), true, 'must reject Unicode long dash in license docs');
  } finally {
    await fs.rm(tmpRoot, { recursive: true, force: true });
  }
});

test('Slice 2: bake-ktx2-atlases encodingProfileFor enforces UASTC on ORM/normal/6-way VFX, Y-flip parity, and 251/251 repo KTX2 coverage', async () => {
  const ormSidecar = encodingProfileFor('public/atlas/tex/harbor-hero-orm.webp');
  assert.equal(ormSidecar.isUASTC, true, 'ORM must use UASTC, never ETC1S');
  assert.equal(ormSidecar.needSupercompression, true);
  assert.equal(ormSidecar.isSetKTX2SRGBTransferFunc, false);
  assert.equal(ormSidecar.isPerceptual, false);
  assert.equal(ormSidecar.isYFlip, false, 'glTF sidecars use flipY=false');

  const gp01Normal = encodingProfileFor('public/gp01/tex/helicopter-niko-normal.webp');
  assert.equal(gp01Normal.isUASTC, true);
  assert.equal(gp01Normal.isSetKTX2SRGBTransferFunc, false);
  assert.equal(gp01Normal.isYFlip, false);

  const biomeOrm = encodingProfileFor('src/textures/atlas/biome-asphalt-orm.webp');
  assert.equal(biomeOrm.isUASTC, true);
  assert.equal(biomeOrm.isSetKTX2SRGBTransferFunc, false);
  assert.equal(biomeOrm.isYFlip, true, 'src/textures THREE.Texture consumers expect Y-flipped texel rows');

  const vfxPos = encodingProfileFor('src/textures/atlas/vfx-explosion-pos.webp');
  assert.equal(vfxPos.isUASTC, true);
  assert.equal(vfxPos.isSetKTX2SRGBTransferFunc, false);
  assert.equal(vfxPos.isYFlip, true);

  const vfxCol = encodingProfileFor('src/textures/atlas/vfx-explosion-col.webp');
  assert.equal(vfxCol.isUASTC, true);
  assert.equal(vfxCol.isSetKTX2SRGBTransferFunc, true);
  assert.equal(vfxCol.isYFlip, true);

  const skySrgb = encodingProfileFor('src/textures/skies/harbor.webp');
  assert.equal(skySrgb.isUASTC, false);
  assert.equal(skySrgb.isSetKTX2SRGBTransferFunc, true);
  assert.equal(skySrgb.isYFlip, true);

  const sources = await discoverSourceWebps(ROOT_DIR);
  assert.ok(sources.length >= 251, 'must discover all >=251 source WebPs across public/atlas, public/gp01/tex, and src/textures');

  const report = await validateAssetRepository(ROOT_DIR);
  assert.equal(report.summary.ktx2OrmEtc1sCount, 0, '0 of -orm.ktx2 files may use ETC1S');
  assert.equal(report.summary.webpWithoutKtx2Count, 0, 'all WebPs must have valid KTX2 companions');
  assert.equal(report.summary.ktx2Count, sources.length);
});

test('Slice 5: SPDX provenance ledger covers 100% of asset roots and quantize_glb.py quantizes TEXCOORD_1 lightmap UVs', async () => {
  const { execFileSync } = await import('node:child_process');
  const provText = await fs.readFile(path.join(ROOT_DIR, 'public/licenses/ASSET-PROVENANCE.md'), 'utf8');
  const cc0Text = await fs.readFile(path.join(ROOT_DIR, 'public/licenses/CC0-1.0.txt'), 'utf8');
  assert.match(provText, /SPDX-License-Identifier:/);
  assert.ok(cc0Text.includes('CC0 1.0 Universal'));
  for (const requiredDir of [
    'public/gp01',
    'public/atlas',
    'public/ktx2',
    'public/basis',
    'public/fonts',
    'public/audio',
    'src/textures',
  ]) {
    assert.ok(provText.includes(requiredDir), `ASSET-PROVENANCE.md must document ${requiredDir}`);
  }
  assert.equal(/[\u2013\u2014\u2015]/.test(provText), false);
  assert.equal(/[\u2013\u2014\u2015]/.test(cc0Text), false);

  // Verify quantize_glb.py quantizes TEXCOORD_1 (VEC2 FLOAT32 -> USHORT 5123 normalized)
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'nc-uv2-quant-'));
  try {
    const tmpGlb = path.join(tmpDir, 'uv2-test.glb');
    const pyBuildAndQuantize = [
      'import json, struct, sys',
      'from pathlib import Path',
      'sys.path.insert(0, "dev/atlas_blender")',
      'import quantize_glb',
      'pos = struct.pack("<9f", 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 1.0, 0.0)',
      'nrm = struct.pack("<9f", 0.0, 0.0, 1.0, 0.0, 0.0, 1.0, 0.0, 0.0, 1.0)',
      'uv0 = struct.pack("<6f", 0.0, 0.0, 1.0, 0.0, 0.0, 1.0)',
      'uv1 = struct.pack("<6f", 0.1, 0.2, 0.8, 0.2, 0.1, 0.9)',
      'idx = struct.pack("<3I", 0, 1, 2)',
      'bin_blob = pos + nrm + uv0 + uv1 + idx',
      'gltf = {',
      '  "asset": {"version": "2.0"},',
      '  "buffers": [{"byteLength": len(bin_blob)}],',
      '  "bufferViews": [',
      '    {"buffer": 0, "byteOffset": 0, "byteLength": 36},',
      '    {"buffer": 0, "byteOffset": 36, "byteLength": 36},',
      '    {"buffer": 0, "byteOffset": 72, "byteLength": 24},',
      '    {"buffer": 0, "byteOffset": 96, "byteLength": 24},',
      '    {"buffer": 0, "byteOffset": 120, "byteLength": 12}',
      '  ],',
      '  "accessors": [',
      '    {"bufferView": 0, "componentType": 5126, "count": 3, "type": "VEC3", "min": [0,0,0], "max": [1,1,0]},',
      '    {"bufferView": 1, "componentType": 5126, "count": 3, "type": "VEC3"},',
      '    {"bufferView": 2, "componentType": 5126, "count": 3, "type": "VEC2"},',
      '    {"bufferView": 3, "componentType": 5126, "count": 3, "type": "VEC2"},',
      '    {"bufferView": 4, "componentType": 5125, "count": 3, "type": "SCALAR"}',
      '  ],',
      '  "materials": [{"name": "TestMat", "extras": {"atlasPbr": {"albedo": "/atlas/tex/harbor-hero-albedo.webp"}}}],',
      '  "meshes": [{"primitives": [{"attributes": {"POSITION": 0, "NORMAL": 1, "TEXCOORD_0": 2, "TEXCOORD_1": 3}, "indices": 4, "material": 0}]}],',
      '  "nodes": [{"mesh": 0}],',
      '  "scenes": [{"nodes": [0]}],',
      '  "scene": 0',
      '}',
      'p = Path(sys.argv[1])',
      'quantize_glb._write_glb(p, gltf, bin_blob)',
      'res = quantize_glb.quantize_glb(p)',
      'g2, _ = quantize_glb._read_glb(p)',
      'print(json.dumps({"changed": res["changed"], "uv1Comp": g2["accessors"][3]["componentType"], "uv1Norm": g2["accessors"][3].get("normalized")}))',
    ].join('\n');
    const out = JSON.parse(
      execFileSync('python3', ['-c', pyBuildAndQuantize, tmpGlb], { cwd: ROOT_DIR, encoding: 'utf8' })
    );
    assert.equal(out.changed, true);
    assert.equal(out.uv1Comp, 5123, 'TEXCOORD_1 must quantize to UNSIGNED_SHORT (5123)');
    assert.equal(out.uv1Norm, true, 'TEXCOORD_1 must set normalized=true');

    const parsed = parseGlbBinary(await fs.readFile(tmpGlb), 'public/atlas/landmarks/test-hero.glb');
    assert.equal(parsed.valid, true);
    assert.equal(parsed.hasTexcoord1, true);
    assert.equal(parsed.usesQuantization, true);
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});


