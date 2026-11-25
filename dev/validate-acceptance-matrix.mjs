#!/usr/bin/env node
/**
 * Deterministic validator for docs/studio-transformation/ACCEPTANCE-MATRIX.md
 * and Wave 0 QA evidence files.
 *
 * Verifies:
 * 1. All 124 exact finding IDs (GAME-01..26, GFX-001..042, SND-001..030, PERF-001..026)
 *    are explicitly present with pass/fail gates in ACCEPTANCE-MATRIX.md.
 * 2. All 7 required acceptance domains (Gameplay, Graphics, Audio, Performance,
 *    UI/Input/Accessibility, Canvas2D fallback, Release Candidate sign-off) are present.
 * 3. Zero Unicode long dashes (U+2013, U+2014, U+2015) appear in any newly authored
 *    QA or studio-transformation files.
 */
import fs from 'node:fs';
import path from 'node:path';

const REPO_ROOT = path.resolve(import.meta.dirname, '..');
const MATRIX_PATH = path.join(REPO_ROOT, 'docs/studio-transformation/ACCEPTANCE-MATRIX.md');
const BANNED_DASH_RE = /[\u2013\u2014\u2015]/g;

function expectedFindingIds() {
  const ids = [];
  for (let i = 1; i <= 26; i++) ids.push(`GAME-${String(i).padStart(2, '0')}`);
  for (let i = 1; i <= 42; i++) ids.push(`GFX-${String(i).padStart(3, '0')}`);
  for (let i = 1; i <= 30; i++) ids.push(`SND-${String(i).padStart(3, '0')}`);
  for (let i = 1; i <= 26; i++) ids.push(`PERF-${String(i).padStart(3, '0')}`);
  return ids;
}

function walkFiles(dir) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) out.push(...walkFiles(p));
    else if (ent.isFile()) out.push(p);
  }
  return out.sort();
}

export function validateAcceptanceMatrix({ repoRoot = REPO_ROOT } = {}) {
  const failures = [];
  const matrixFile = path.join(repoRoot, 'docs/studio-transformation/ACCEPTANCE-MATRIX.md');
  if (!fs.existsSync(matrixFile)) {
    return { pass: false, failures: [`Missing ${matrixFile}`], countFound: 0 };
  }
  const text = fs.readFileSync(matrixFile, 'utf8');

  const expected = expectedFindingIds();
  const missingIds = [];
  for (const id of expected) {
    const rowPattern = new RegExp(`\\|\\s*\`${id}\`\\s*\\|`);
    if (!rowPattern.test(text)) missingIds.push(id);
  }
  if (missingIds.length > 0) {
    failures.push(`Missing ${missingIds.length} finding table rows: ${missingIds.join(', ')}`);
  }

  const requiredHeadings = [
    'Gameplay, Mission Realization & Campaign Integrity',
    'Graphics, Art Direction, Technical Art & Asset Pipeline',
    'Audio, Sound Design, Adaptive Music & Signal Hygiene',
    'Performance, Frame Pacing, Memory Lifecycle & Scalability',
    'UI, Input Parity, HUD Ergonomics & Accessibility',
    'Canvas2D Software Compatibility Fallback',
    'Cross-Discipline Shared Contracts',
    'Wave 6 Release Candidate Sign-Off Checklist',
  ];
  for (const heading of requiredHeadings) {
    if (!text.includes(heading)) {
      failures.push(`Missing required domain section: ${heading}`);
    }
  }

  const verbatimExemptRelPaths = new Set([
    'docs/studio-transformation/PROGRAM-DIRECTIVE.md',
  ]);

  const filesToScanForDashes = [
    ...walkFiles(path.join(repoRoot, 'docs/studio-transformation')).filter(
      (p) => path.basename(p) !== 'PROGRAM-DIRECTIVE.md'
    ),
    ...walkFiles(path.join(repoRoot, 'tests/lib')),
    path.join(repoRoot, 'tests/campaign-smoke.mjs'),
    path.join(repoRoot, 'tests/campaign-production-smoke.mjs'),
    path.join(repoRoot, 'tests/live-browser-acceptance.mjs'),
    path.join(repoRoot, 'tests/qa-harness-selftest.test.mjs'),
    path.join(repoRoot, 'dev/validate-acceptance-matrix.mjs'),
  ].filter((p) => {
    if (!fs.existsSync(p) || !/\.(md|json|mjs|js)$/.test(p)) return false;
    const rel = path.relative(repoRoot, p).split(path.sep).join('/');
    return !verbatimExemptRelPaths.has(rel);
  });

  for (const f of filesToScanForDashes) {
    const content = fs.readFileSync(f, 'utf8');
    const m = content.match(BANNED_DASH_RE);
    if (m) {
      failures.push(`Banned Unicode long dash (${m.length}x) in ${path.relative(repoRoot, f)}`);
    }
  }

  return {
    pass: failures.length === 0,
    expectedFindingCount: expected.length,
    foundFindingCount: expected.length - missingIds.length,
    scannedFilesCount: filesToScanForDashes.length,
    failures,
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const res = validateAcceptanceMatrix();
  console.log(JSON.stringify(res, null, 2));
  if (!res.pass) process.exitCode = 1;
}
