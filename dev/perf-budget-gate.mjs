#!/usr/bin/env node
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as THREE from 'three';
import { MISSIONS } from '../src/config.js';
import { createWorld } from '../src/world.js';
import { createEnvironmentArt } from '../src/environment-art.js';
import { createWorldRemaster } from '../src/world-remaster.js';
import { createSurfacePolish } from '../src/surface-polish.js';
import {
  BUNDLE_BUDGETS,
  PERF_BUDGETS,
  evaluatePerfTelemetry,
} from '../src/perf-budget.js';

const DEFAULT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const KTX2_MAGIC = Buffer.from([0xab, 0x4b, 0x54, 0x58, 0x20, 0x32, 0x30, 0xbb, 0x0d, 0x0a, 0x1a, 0x0a]);
const LONG_DASH_RE = /[\u2013\u2014\u2015]/u;

async function walkFiles(dir) {
  let entries;
  try {
    entries = await fsp.readdir(dir, { withFileTypes: true });
  } catch {
    return [];
  }
  const files = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...await walkFiles(full));
    } else if (entry.isFile()) {
      files.push(full);
    }
  }
  return files.sort();
}

function gzipByteLength(buf) {
  return zlib.gzipSync(buf, { level: 9 }).byteLength;
}

function parseGlbQuantization(buf) {
  if (buf.byteLength < 20 || buf.toString('ascii', 0, 4) !== 'glTF') {
    return { valid: false, quantized: false, meshopt: false };
  }
  let offset = 12;
  while (offset + 8 <= buf.byteLength) {
    const chunkLen = buf.readUInt32LE(offset);
    const chunkType = buf.readUInt32LE(offset + 4);
    const start = offset + 8;
    if (chunkType === 0x4e4f534a && start + chunkLen <= buf.byteLength) {
      const json = JSON.parse(buf.subarray(start, start + chunkLen).toString('utf8'));
      const used = json.extensionsUsed || [];
      return {
        valid: true,
        quantized: used.includes('KHR_mesh_quantization'),
        meshopt: used.includes('EXT_meshopt_compression'),
      };
    }
    offset = start + chunkLen;
  }
  return { valid: false, quantized: false, meshopt: false };
}

async function auditBundleBudgets(rootDir, violations) {
  const distDir = path.join(rootDir, 'dist');
  const distIndex = path.join(distDir, 'index.html');
  if (!fs.existsSync(distIndex)) {
    violations.push({
      category: 'bundle',
      metric: 'dist/index.html',
      message: 'dist/index.html missing; run npm run build before perf-budget-gate',
    });
    return null;
  }

  const html = await fsp.readFile(distIndex, 'utf8');
  const initialRefs = [
    ...html.matchAll(/<(?:script[^>]+src|link[^>]+rel="modulepreload"[^>]+href)="([^"]+\.js)"/g),
  ].map((m) => m[1]);

  const eagerVendorThree = initialRefs.some((ref) => ref.includes('vendor-three'));
  if (eagerVendorThree) {
    violations.push({
      category: 'bundle',
      metric: 'eagerVendorThree',
      message: 'vendor-three must remain lazy-loaded and excluded from initial index.html preloads',
    });
  }

  let initialJsGzipBytes = 0;
  for (const ref of initialRefs) {
    const assetPath = path.join(distDir, ref.replace(/^\//, ''));
    if (!fs.existsSync(assetPath)) {
      violations.push({
        category: 'bundle',
        metric: 'missingInitialChunk',
        message: `Referenced initial JS asset missing: ${ref}`,
      });
      continue;
    }
    initialJsGzipBytes += gzipByteLength(await fsp.readFile(assetPath));
  }

  if (initialJsGzipBytes > BUNDLE_BUDGETS.maxInitialJsGzipBytes) {
    violations.push({
      category: 'bundle',
      metric: 'initialJsGzipBytes',
      actual: initialJsGzipBytes,
      limit: BUNDLE_BUDGETS.maxInitialJsGzipBytes,
      message: `Initial Hangar JS gzip (${initialJsGzipBytes} B) exceeds ${BUNDLE_BUDGETS.maxInitialJsGzipBytes} B`,
    });
  }

  const assetDir = path.join(distDir, 'assets');
  const assetFiles = await walkFiles(assetDir);
  const jsSources = new Map();
  const chunks = {};

  for (const file of assetFiles) {
    const base = path.basename(file);
    const ext = path.extname(base).toLowerCase();
    if (ext !== '.js' && ext !== '.css') continue;
    const buf = await fsp.readFile(file);
    const gz = gzipByteLength(buf);
    chunks[base] = { rawBytes: buf.byteLength, gzipBytes: gz };
    if (ext === '.js') {
      jsSources.set(base, buf.toString('utf8'));
    }
  }

  // Walk the static ESM import graph from Hangar boot (initialRefs) + Stage 1 FlightView (view-*.js)
  // so coreTransferGzipBytes measures physical Menu + Stage 1 transfer, while genuinely lazy
  // secondary chunks (import('./stage-biomes-...')) are counted in totalAppGzipBytes.
  const STATIC_IMPORT_RE = /\b(?:import|export)\s*(?!\()(?:[^'"();]*?\bfrom\s*)?['"](\.\/[^'"]+\.js)['"]/g;
  const coreJsSet = new Set();
  const queue = [];
  for (const ref of initialRefs) {
    const base = path.basename(ref);
    if (jsSources.has(base)) queue.push(base);
  }
  for (const base of jsSources.keys()) {
    if (base.startsWith('view-')) queue.push(base);
  }
  while (queue.length > 0) {
    const current = queue.pop();
    if (coreJsSet.has(current)) continue;
    coreJsSet.add(current);
    const src = jsSources.get(current) || '';
    for (const match of src.matchAll(STATIC_IMPORT_RE)) {
      const depBase = path.basename(match[1]);
      if (jsSources.has(depBase) && !coreJsSet.has(depBase)) {
        queue.push(depBase);
      }
    }
  }

  let totalJsRawBytes = 0;
  const htmlGzipBytes = gzipByteLength(Buffer.from(html, 'utf8'));
  let coreTransferGzipBytes = htmlGzipBytes;
  let totalAppGzipBytes = htmlGzipBytes;

  for (const [base, info] of Object.entries(chunks)) {
    const ext = path.extname(base).toLowerCase();
    const gz = info.gzipBytes;
    totalAppGzipBytes += gz;
    if (ext === '.css' || coreJsSet.has(base)) {
      coreTransferGzipBytes += gz;
    }
    if (ext === '.js') {
      totalJsRawBytes += info.rawBytes;
      const src = jsSources.get(base) || '';
      if (src.includes('WebGPURenderer') && base.startsWith('index-')) {
        violations.push({
          category: 'bundle',
          metric: 'eagerWebGpuBundleBloat',
          message: `${base} contains eager WebGPURenderer code in initial bundle`,
        });
      }
    }

    if (base.startsWith('vendor-three-') && gz > BUNDLE_BUDGETS.maxVendorThreeGzipBytes) {
      violations.push({
        category: 'bundle',
        metric: 'vendorThreeGzipBytes',
        actual: gz,
        limit: BUNDLE_BUDGETS.maxVendorThreeGzipBytes,
        message: `${base} gzip (${gz} B) exceeds ${BUNDLE_BUDGETS.maxVendorThreeGzipBytes} B`,
      });
    }
    if (base.startsWith('world-scenery-') && gz > BUNDLE_BUDGETS.maxWorldSceneryGzipBytes) {
      violations.push({
        category: 'bundle',
        metric: 'worldSceneryGzipBytes',
        actual: gz,
        limit: BUNDLE_BUDGETS.maxWorldSceneryGzipBytes,
        message: `${base} gzip (${gz} B) exceeds ${BUNDLE_BUDGETS.maxWorldSceneryGzipBytes} B`,
      });
    }
    if (base.startsWith('stage-biomes-')) {
      if (coreJsSet.has(base)) {
        violations.push({
          category: 'bundle',
          metric: 'eagerStageBiomesChunk',
          message: `${base} is statically imported on the Hangar/Stage-1 path instead of lazy-loaded`,
        });
      }
      if (gz > BUNDLE_BUDGETS.maxStageBiomesGzipBytes) {
        violations.push({
          category: 'bundle',
          metric: 'stageBiomesGzipBytes',
          actual: gz,
          limit: BUNDLE_BUDGETS.maxStageBiomesGzipBytes,
          message: `${base} gzip (${gz} B) exceeds ${BUNDLE_BUDGETS.maxStageBiomesGzipBytes} B`,
        });
      }
    }
    if (base.startsWith('view-') && gz > BUNDLE_BUDGETS.maxViewChunkGzipBytes) {
      violations.push({
        category: 'bundle',
        metric: 'viewChunkGzipBytes',
        actual: gz,
        limit: BUNDLE_BUDGETS.maxViewChunkGzipBytes,
        message: `${base} gzip (${gz} B) exceeds ${BUNDLE_BUDGETS.maxViewChunkGzipBytes} B`,
      });
    }
    if (ext === '.css' && gz > BUNDLE_BUDGETS.maxCssGzipBytes) {
      violations.push({
        category: 'bundle',
        metric: 'cssGzipBytes',
        actual: gz,
        limit: BUNDLE_BUDGETS.maxCssGzipBytes,
        message: `${base} gzip (${gz} B) exceeds ${BUNDLE_BUDGETS.maxCssGzipBytes} B`,
      });
    }
  }

  const wasmPath = path.join(distDir, 'basis', 'basis_transcoder.wasm');
  if (fs.existsSync(wasmPath)) {
    const wasmGz = gzipByteLength(await fsp.readFile(wasmPath));
    coreTransferGzipBytes += wasmGz;
    totalAppGzipBytes += wasmGz;
  }

  if (totalJsRawBytes > BUNDLE_BUDGETS.maxTotalJsRawBytes) {
    violations.push({
      category: 'bundle',
      metric: 'totalJsRawBytes',
      actual: totalJsRawBytes,
      limit: BUNDLE_BUDGETS.maxTotalJsRawBytes,
      message: `Total raw JS (${totalJsRawBytes} B) exceeds ${BUNDLE_BUDGETS.maxTotalJsRawBytes} B`,
    });
  }
  if (coreTransferGzipBytes > BUNDLE_BUDGETS.maxCoreTransferGzipBytes) {
    violations.push({
      category: 'bundle',
      metric: 'coreTransferGzipBytes',
      actual: coreTransferGzipBytes,
      limit: BUNDLE_BUDGETS.maxCoreTransferGzipBytes,
      message: `Core Hangar+Stage1 JS+CSS+WASM+HTML gzip (${coreTransferGzipBytes} B) exceeds ${BUNDLE_BUDGETS.maxCoreTransferGzipBytes} B`,
    });
  }
  if (totalAppGzipBytes > BUNDLE_BUDGETS.maxTotalAppGzipBytes) {
    violations.push({
      category: 'bundle',
      metric: 'totalAppGzipBytes',
      actual: totalAppGzipBytes,
      limit: BUNDLE_BUDGETS.maxTotalAppGzipBytes,
      message: `Total app JS+CSS+WASM+HTML gzip (${totalAppGzipBytes} B) exceeds ${BUNDLE_BUDGETS.maxTotalAppGzipBytes} B`,
    });
  }

  return {
    initialRefs,
    eagerVendorThree,
    initialJsGzipBytes,
    totalJsRawBytes,
    coreTransferGzipBytes,
    totalAppGzipBytes,
    coreChunks: [...coreJsSet].sort(),
    chunks,
  };
}

async function auditAssetBudgets(rootDir, violations) {
  const publicDir = path.join(rootDir, 'public');
  const basisJs = path.join(publicDir, 'basis', 'basis_transcoder.js');
  const basisWasm = path.join(publicDir, 'basis', 'basis_transcoder.wasm');
  if (!fs.existsSync(basisJs) || !fs.existsSync(basisWasm)) {
    violations.push({
      category: 'assets',
      metric: 'basisTranscoder',
      message: 'Missing public/basis/basis_transcoder.js or basis_transcoder.wasm',
    });
  }

  const ktx2Files = (await walkFiles(path.join(publicDir, 'ktx2'))).filter((f) => f.endsWith('.ktx2'));
  let ktx2ValidCount = 0;
  for (const file of ktx2Files) {
    const buf = await fsp.readFile(file);
    if (buf.byteLength >= 80 && buf.subarray(0, 12).equals(KTX2_MAGIC)) {
      const width = buf.readUInt32LE(20);
      const height = buf.readUInt32LE(24);
      if (width > 0 && height > 0 && width <= 4096 && height <= 4096) {
        ktx2ValidCount++;
        continue;
      }
    }
    violations.push({
      category: 'assets',
      metric: 'invalidKtx2',
      message: `Invalid KTX2 header or dimensions: ${path.relative(rootDir, file)}`,
    });
  }

  const glbFiles = (await walkFiles(publicDir)).filter((f) => f.endsWith('.glb'));
  let glbQuantizedCount = 0;
  let glbMeshoptCount = 0;
  for (const file of glbFiles) {
    const parsed = parseGlbQuantization(await fsp.readFile(file));
    if (!parsed.valid || !parsed.quantized) {
      violations.push({
        category: 'assets',
        metric: 'unquantizedGlb',
        message: `GLB missing valid KHR_mesh_quantization: ${path.relative(rootDir, file)}`,
      });
    } else {
      glbQuantizedCount++;
      if (parsed.meshopt) glbMeshoptCount++;
    }
  }

  const ktx2Stems = new Set(ktx2Files.map((f) => path.basename(f, '.ktx2')));
  const gp01Webps = (await walkFiles(path.join(publicDir, 'gp01', 'tex'))).filter((f) => f.endsWith('.webp'));
  const uncoveredGp01Count = gp01Webps.filter((f) => !ktx2Stems.has(path.basename(f, '.webp'))).length;
  if (uncoveredGp01Count > BUNDLE_BUDGETS.maxUncoveredGp01WebpCount) {
    violations.push({
      category: 'assets',
      metric: 'uncoveredGp01WebpCount',
      actual: uncoveredGp01Count,
      limit: BUNDLE_BUDGETS.maxUncoveredGp01WebpCount,
      message: `Uncovered gp01 WebPs (${uncoveredGp01Count}) grew past ceiling (${BUNDLE_BUDGETS.maxUncoveredGp01WebpCount})`,
    });
  }

  const srcWebps = (await walkFiles(path.join(rootDir, 'src', 'textures'))).filter((f) => f.endsWith('.webp'));
  if (srcWebps.length > BUNDLE_BUDGETS.maxUncoveredSrcWebpCount) {
    violations.push({
      category: 'assets',
      metric: 'srcTexturesWebpCount',
      actual: srcWebps.length,
      limit: BUNDLE_BUDGETS.maxUncoveredSrcWebpCount,
      message: `Uncompressed src/textures WebPs (${srcWebps.length}) grew past ceiling (${BUNDLE_BUDGETS.maxUncoveredSrcWebpCount})`,
    });
  }

  let distDedupPrunedCount = 0;
  let distDedupSavedBytes = 0;
  const dedupManifestPath = path.join(rootDir, 'dist', 'ktx2', 'dedup-manifest.json');
  if (fs.existsSync(dedupManifestPath)) {
    try {
      const dm = JSON.parse(await fsp.readFile(dedupManifestPath, 'utf8'));
      distDedupPrunedCount = dm.prunedCount || 0;
      distDedupSavedBytes = dm.savedBytes || 0;
    } catch {}
  }

  return {
    ktx2TotalCount: ktx2Files.length,
    ktx2ValidCount,
    glbTotalCount: glbFiles.length,
    glbQuantizedCount,
    glbMeshoptCount,
    uncoveredGp01Count,
    srcWebpCount: srcWebps.length,
    distDedupPrunedCount,
    distDedupSavedBytes,
  };
}

function auditAllStagesStaticAndDisposal(violations) {
  const stageReports = [];
  for (const mission of MISSIONS) {
    const scene = new THREE.Scene();
    const world = createWorld(scene, mission, { texturedFacades: true });
    const env = createEnvironmentArt(world, mission);
    if (env) world.group.add(env);
    const remaster = createWorldRemaster(scene, world, mission, { quality: 'high' });
    const polish = createSurfacePolish(world, mission, { compatibility: false });
    scene.add(polish);

    let staticRenderables = 0;
    try {
      scene.traverse((obj) => {
        if (obj.userData?.tier && obj.userData.tier !== 'all' && obj.userData.tier !== 'high') return;
        let p = obj;
        while (p) {
          if (p.visible === false) return;
          p = p.parent;
        }
        if (obj.isMesh || obj.isInstancedMesh) staticRenderables++;
      });
    } finally {
      polish.userData.dispose();
      remaster.userData.dispose();
      world.dispose();
    }

    const residualSceneChildrenAfterDispose = scene.children.length;
    if (staticRenderables > PERF_BUDGETS.high.maxDrawCalls) {
      violations.push({
        category: 'staticRenderables',
        metric: `stage_${mission.index + 1}_renderables`,
        actual: staticRenderables,
        limit: PERF_BUDGETS.high.maxDrawCalls,
        message: `Stage ${mission.index + 1} (${mission.name}) static renderables (${staticRenderables}) > ${PERF_BUDGETS.high.maxDrawCalls}`,
      });
    }
    if (residualSceneChildrenAfterDispose > 0) {
      violations.push({
        category: 'lifecycle',
        metric: `stage_${mission.index + 1}_residualChildren`,
        actual: residualSceneChildrenAfterDispose,
        limit: 0,
        message: `Stage ${mission.index + 1} (${mission.name}) left ${residualSceneChildrenAfterDispose} scene children after dispose()`,
      });
    }

    stageReports.push({
      stage: mission.index + 1,
      name: mission.name,
      mapKind: mission.mapKind,
      obstaclesCount: world.obstacles.length,
      staticRenderables,
      residualSceneChildrenAfterDispose,
    });
  }
  return stageReports;
}

async function auditLongDashes(rootDir, violations) {
  const targets = [
    ...(await walkFiles(path.join(rootDir, 'docs', 'studio-transformation'))).filter(
      (f) => path.basename(f) !== 'PROGRAM-DIRECTIVE.md'
    ),
    ...(await walkFiles(path.join(rootDir, 'src', 'engine'))),
  ].filter((f) => /\.(md|json|js|mjs)$/i.test(f));

  let scannedFiles = 0;
  for (const file of targets) {
    scannedFiles++;
    const text = await fsp.readFile(file, 'utf8');
    if (LONG_DASH_RE.test(text)) {
      violations.push({
        category: 'hygiene',
        metric: 'unicodeLongDash',
        message: `Unicode long dash detected in ${path.relative(rootDir, file)}`,
      });
    }
  }
  return { scannedFiles };
}

export async function runPerfBudgetGate({
  rootDir = DEFAULT_ROOT,
  checkDist = true,
  checkAssets = true,
  checkStaticRenderables = true,
  checkLongDashes = true,
  telemetry = null,
  telemetryFile = null,
} = {}) {
  const violations = [];
  const bundle = checkDist ? await auditBundleBudgets(rootDir, violations) : null;
  const assets = checkAssets ? await auditAssetBudgets(rootDir, violations) : null;
  const stages = checkStaticRenderables ? auditAllStagesStaticAndDisposal(violations) : [];
  const hygiene = checkLongDashes ? await auditLongDashes(rootDir, violations) : null;

  let telemetryReport = null;
  const telemetryInput = telemetry || (telemetryFile ? JSON.parse(await fsp.readFile(telemetryFile, 'utf8')) : null);
  if (telemetryInput) {
    telemetryReport = evaluatePerfTelemetry(telemetryInput, telemetryInput.tier || 'high');
    violations.push(...telemetryReport.violations);
  }

  return {
    ok: violations.length === 0,
    checkedAt: new Date().toISOString(),
    bundle,
    assets,
    stages,
    hygiene,
    telemetry: telemetryReport,
    violations,
  };
}

const isCli = process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
if (isCli) {
  const args = process.argv.slice(2);
  const jsonOnly = args.includes('--json');
  const telIdx = args.indexOf('--telemetry');
  const telemetryFile = telIdx >= 0 ? args[telIdx + 1] : null;
  const report = await runPerfBudgetGate({ telemetryFile });
  if (jsonOnly) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    console.log(`[perf-budget-gate] status=${report.ok ? 'PASS' : 'FAIL'} violations=${report.violations.length}`);
    if (report.bundle) {
      console.log(
        `  bundle: initialJsGzip=${report.bundle.initialJsGzipBytes}B ` +
        `coreTransferGzip=${report.bundle.coreTransferGzipBytes}B ` +
        `totalAppGzip=${report.bundle.totalAppGzipBytes}B ` +
        `eagerThree=${report.bundle.eagerVendorThree}`
      );
    }
    if (report.assets) {
      console.log(
        `  assets: ktx2Valid=${report.assets.ktx2ValidCount}/${report.assets.ktx2TotalCount} ` +
        `glbQuantized=${report.assets.glbQuantizedCount}/${report.assets.glbTotalCount} ` +
        `distWebpDedup=${report.assets.distDedupPrunedCount} (-${report.assets.distDedupSavedBytes}B)`
      );
    }
    if (report.stages?.length) {
      const maxDraws = Math.max(...report.stages.map((s) => s.staticRenderables));
      console.log(`  stages: checked=${report.stages.length}/10 maxStaticRenderables=${maxDraws}/${PERF_BUDGETS.high.maxDrawCalls}`);
    }
    for (const v of report.violations) {
      console.error(`  VIOLATION [${v.category || 'telemetry'}:${v.metric}]: ${v.message}`);
    }
  }
  process.exit(report.ok ? 0 : 1);
}
