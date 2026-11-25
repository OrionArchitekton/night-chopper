import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  EXPECTED_FINDING_IDS,
  EXPECTED_WORK_PACKAGE_IDS,
  REQUIRED_ENTRY_KEYS,
  validateMasterFindings
} from '../dev/validate-master-findings.mjs';

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MASTER_PATH = path.join(ROOT_DIR, 'docs/studio-transformation/MASTER-FINDINGS.json');

test('MASTER-FINDINGS.json passes full 124-finding schema, WP-01..WP-24 DAG parity, and zero-long-dash validation', () => {
  const result = validateMasterFindings({ rootDir: ROOT_DIR });
  assert.equal(result.ok, true, `Validation errors: ${result.errors.join('; ')}`);
  assert.equal(result.summary.total, 124);
  assert.equal(result.summary.workPackages, 24);
  assert.deepEqual(result.summary.byAudit, {
    'gameplay-audit-20261125': 26,
    'graphics-audit-20261125': 42,
    'audio-audit-20261125': 30,
    'perf-audit-20261125': 26
  });
  assert.deepEqual(result.summary.byPriority, {
    P0: 23,
    P1: 47,
    P2: 42,
    P3: 12
  });
  assert.equal(EXPECTED_FINDING_IDS.length, 124);
  assert.equal(EXPECTED_WORK_PACKAGE_IDS.length, 24);
  assert.equal(REQUIRED_ENTRY_KEYS.length, 23);
});

test('validateMasterFindings fails closed on missing IDs, WP drift vs DEPENDENCY-GRAPH.md, silent deferrals, missing keys, unverified commits, and long dashes', () => {
  const baseDoc = JSON.parse(fs.readFileSync(MASTER_PATH, 'utf8'));

  // 1. Missing ID canary
  const missingDoc = structuredClone(baseDoc);
  missingDoc.findings = missingDoc.findings.filter((f) => f.finding_id !== 'SND-015');
  const resMissing = validateMasterFindings({
    rootDir: ROOT_DIR,
    masterFindingsOverride: missingDoc,
    skipFilesystemChecks: true,
    scanDirsOverride: []
  });
  assert.equal(resMissing.ok, false);
  assert.ok(resMissing.errors.some((e) => e.includes('SND-015')));

  // 2. Prohibited silent deferral disposition canary
  const deferredDoc = structuredClone(baseDoc);
  deferredDoc.findings[0].disposition = 'DEFERRED';
  const resDeferred = validateMasterFindings({
    rootDir: ROOT_DIR,
    masterFindingsOverride: deferredDoc,
    skipFilesystemChecks: true,
    scanDirsOverride: []
  });
  assert.equal(resDeferred.ok, false);
  assert.ok(resDeferred.errors.some((e) => e.includes('invalid disposition "DEFERRED"')));

  // 3. Missing required schema key canary
  const missingKeyDoc = structuredClone(baseDoc);
  delete missingKeyDoc.findings[3].required_physical_device_evidence;
  const resMissingKey = validateMasterFindings({
    rootDir: ROOT_DIR,
    masterFindingsOverride: missingKeyDoc,
    skipFilesystemChecks: true,
    scanDirsOverride: []
  });
  assert.equal(resMissingKey.ok, false);
  assert.ok(resMissingKey.errors.some((e) => e.includes('required_physical_device_evidence')));

  // 4. VERIFIED without integration_commit canary
  const unbackedVerifiedDoc = structuredClone(baseDoc);
  unbackedVerifiedDoc.findings[5].integration_commit = null;
  unbackedVerifiedDoc.findings[5].disposition = 'VERIFIED';
  const resUnbacked = validateMasterFindings({
    rootDir: ROOT_DIR,
    masterFindingsOverride: unbackedVerifiedDoc,
    skipFilesystemChecks: true,
    scanDirsOverride: []
  });
  assert.equal(resUnbacked.ok, false);
  assert.ok(resUnbacked.errors.some((e) => e.includes('requires both implementation_commit and integration_commit')));

  // 5. WP/Owner drift against DEPENDENCY-GRAPH.md canary (filesystem check active!)
  const wpDriftDoc = structuredClone(baseDoc);
  wpDriftDoc.findings[0].consolidated_work_package = 'WP-24 (W6): Wrong Package';
  const resWpDrift = validateMasterFindings({
    rootDir: ROOT_DIR,
    masterFindingsOverride: wpDriftDoc,
    scanDirsOverride: []
  });
  assert.equal(resWpDrift.ok, false);
  assert.ok(resWpDrift.errors.some((e) => e.includes('does not match DEPENDENCY-GRAPH.md Primary WP "WP-01"')));

  // 6. Banned Unicode long dash file canary
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nc-dash-canary-'));
  try {
    const badMd = path.join(tmpDir, 'bad.md');
    fs.writeFileSync(badMd, 'Bad typography \u2014 should fail closed.\n', 'utf8');
    const resDash = validateMasterFindings({
      rootDir: tmpDir,
      masterFindingsOverride: baseDoc,
      skipFilesystemChecks: true,
      scanDirsOverride: ['bad.md']
    });
    assert.equal(resDash.ok, false);
    assert.ok(resDash.errors.some((e) => e.includes('U+2014')));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
