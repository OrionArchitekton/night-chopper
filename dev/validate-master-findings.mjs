#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

export const EXPECTED_FINDING_IDS = [
  ...Array.from({ length: 26 }, (_, i) => `GAME-${String(i + 1).padStart(2, '0')}`),
  ...Array.from({ length: 42 }, (_, i) => `GFX-${String(i + 1).padStart(3, '0')}`),
  ...Array.from({ length: 30 }, (_, i) => `SND-${String(i + 1).padStart(3, '0')}`),
  ...Array.from({ length: 26 }, (_, i) => `PERF-${String(i + 1).padStart(3, '0')}`)
];

export const EXPECTED_WORK_PACKAGE_IDS = Array.from(
  { length: 24 },
  (_, i) => `WP-${String(i + 1).padStart(2, '0')}`
);

export const REQUIRED_ENTRY_KEYS = [
  'finding_id',
  'source_audit',
  'document_ref',
  'severity',
  'priority',
  'original_recommendation',
  'root_cause',
  'current_state_verification',
  'consolidated_work_package',
  'primary_owner',
  'supporting_specialists',
  'dependencies',
  'affected_files',
  'expected_player_outcome',
  'acceptance_criteria',
  'required_automated_tests',
  'required_live_runtime_evidence',
  'required_physical_device_evidence',
  'implementation_commit',
  'integration_commit',
  'verification_results',
  'remaining_limitations',
  'disposition'
];

export const PERMITTED_DISPOSITIONS = new Set([
  'PENDING',
  'IN_PROGRESS',
  'IMPLEMENTED_NOT_VERIFIED',
  'INTEGRATED_NOT_VERIFIED',
  'VERIFIED',
  'VERIFIED_VIA_EQUIVALENT_IMPLEMENTATION',
  'BLOCKED'
]);

export const PERMITTED_SEVERITIES = new Set(['BLOCKING', 'WARNING', 'INFO']);
export const PERMITTED_PRIORITIES = new Set(['P0', 'P1', 'P2', 'P3']);
export const PERMITTED_AUDITS = new Set([
  'gameplay-audit-20261125',
  'graphics-audit-20261125',
  'audio-audit-20261125',
  'perf-audit-20261125'
]);

export const PERMITTED_AGENTS = new Set([
  'gameplay-dir',
  'graphics-dir',
  'audio-dir',
  'perf-arch',
  'ui-input',
  'tech-art',
  'mission-world',
  'integration-arch',
  'qa-lead',
  'release-ev'
]);

// Verbatim preserved input files inside docs/studio-transformation/ exempt from newly-authored dash scrub
// (verified via exact cryptographic SHA-256 instead)
export const VERBATIM_EXEMPT_RELATIVE_PATHS = new Set([
  'docs/studio-transformation/PROGRAM-DIRECTIVE.md'
]);

const LONG_DASH_RE = /[\u2013\u2014\u2015]/;
const GIT_SHA_RE = /^[0-9a-f]{7,40}$/i;
const TEXT_EXTENSIONS = new Set([
  '.md',
  '.json',
  '.mjs',
  '.js',
  '.cjs',
  '.txt',
  '.yaml',
  '.yml',
  '.html',
  '.css',
  '.svg'
]);

function walkFiles(dir) {
  if (!fs.existsSync(dir)) return [];
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkFiles(full));
    else out.push(full);
  }
  return out.sort();
}

export function parseDependencyGraphMd(depGraphContent) {
  const wpDefs = new Map();
  const findingDefs = new Map();

  for (const rawLine of depGraphContent.split('\n')) {
    const line = rawLine.trim();
    if (!line.startsWith('|')) continue;
    const cols = line.split('|').slice(1, -1).map((c) => c.trim());

    if (cols.length === 7 && /^\*\*WP-\d{2}\*\*$/.test(cols[0])) {
      const wpId = cols[0].replace(/\*\*/g, '');
      const wave = cols[1];
      const title = cols[2].replace(/\s+/g, ' ').trim();
      wpDefs.set(wpId, { wpId, wave, title, label: `${wpId} (${wave}): ${title}` });
    }

    if (cols.length === 8 && /^`(?:GAME-\d{2}|GFX-\d{3}|SND-\d{3}|PERF-\d{3})`$|^`GAME-\d{2}`$/.test(cols[0])) {
      const findingId = cols[0].replace(/`/g, '');
      const primaryWp = cols[3].replace(/`/g, '');
      const primaryOwner = cols[5].replace(/`/g, '');
      const prereqRaw = cols[6].replace(/`/g, '').trim();

      let dependencies = [];
      if (!/^wave\s*0$/i.test(prereqRaw) && prereqRaw !== '-' && prereqRaw.length > 0) {
        const rangeMatch = prereqRaw.match(/^(WP-\d{2})\.\.(WP-\d{2})$/);
        if (rangeMatch) {
          const start = Number(rangeMatch[1].slice(3));
          const end = Number(rangeMatch[2].slice(3));
          for (let n = start; n <= end; n += 1) {
            dependencies.push(`WP-${String(n).padStart(2, '0')}`);
          }
        } else {
          dependencies = prereqRaw.split(',').map((s) => s.trim()).filter(Boolean);
        }
      }

      findingDefs.set(findingId, { findingId, primaryWp, primaryOwner, dependencies });
    }
  }

  return { wpDefs, findingDefs };
}

export function scanForLongDashes(targetPaths, rootDir = process.cwd(), exemptRelPaths = VERBATIM_EXEMPT_RELATIVE_PATHS) {
  const violations = [];
  for (const target of targetPaths) {
    const absTarget = path.resolve(rootDir, target);
    if (!fs.existsSync(absTarget)) continue;
    const st = fs.statSync(absTarget);
    const files = st.isDirectory() ? walkFiles(absTarget) : [absTarget];
    for (const file of files) {
      const relFile = path.relative(rootDir, file).split(path.sep).join('/');
      if (exemptRelPaths.has(relFile)) continue;
      const ext = path.extname(file).toLowerCase();
      if (st.isDirectory() && !TEXT_EXTENSIONS.has(ext)) continue;
      const content = fs.readFileSync(file, 'utf8');
      if (!LONG_DASH_RE.test(content)) continue;
      const lines = content.split('\n');
      for (let idx = 0; idx < lines.length; idx += 1) {
        const match = lines[idx].match(LONG_DASH_RE);
        if (match) {
          const codepoint = 'U+' + match[0].codePointAt(0).toString(16).toUpperCase().padStart(4, '0');
          violations.push({
            file: relFile,
            line: idx + 1,
            column: match.index + 1,
            codepoint
          });
        }
      }
    }
  }
  return violations;
}

export function validateMasterFindings(options = {}) {
  const rootDir = path.resolve(options.rootDir || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'));
  const errors = [];

  const studioDir = path.join(rootDir, 'docs/studio-transformation');
  const requiredStudioPaths = [
    'docs/studio-transformation/PROGRAM-CHARTER.md',
    'docs/studio-transformation/PROGRAM-DIRECTIVE.md',
    'docs/studio-transformation/SOURCE-AUDIT-REGISTER.md',
    'docs/studio-transformation/MASTER-FINDINGS.json',
    'docs/studio-transformation/IMPLEMENTATION-STATUS.md',
    'docs/studio-transformation/SYSTEM-CONTRACTS.md',
    'docs/studio-transformation/DEPENDENCY-GRAPH.md',
    'docs/studio-transformation/SWARM-OWNERSHIP.md',
    'docs/studio-transformation/MASTER-IMPLEMENTATION-PLAN.md',
    'docs/studio-transformation/DECISION-LOG.md',
    'docs/studio-transformation/ACCEPTANCE-MATRIX.md',
    'docs/studio-transformation/evidence',
    'docs/studio-transformation/release'
  ];

  if (!options.skipFilesystemChecks) {
    for (const rel of requiredStudioPaths) {
      if (!fs.existsSync(path.join(rootDir, rel))) {
        errors.push(`Missing required studio transformation path: ${rel}`);
      }
    }
  }

  let doc = options.masterFindingsOverride;
  if (!doc) {
    const masterPath = path.join(studioDir, 'MASTER-FINDINGS.json');
    if (!fs.existsSync(masterPath)) {
      return { ok: false, errors: [`MASTER-FINDINGS.json not found at ${masterPath}`], summary: null };
    }
    try {
      doc = JSON.parse(fs.readFileSync(masterPath, 'utf8'));
    } catch (err) {
      return { ok: false, errors: [`Invalid JSON in MASTER-FINDINGS.json: ${err.message}`], summary: null };
    }
  }

  const findings = Array.isArray(doc) ? doc : doc?.findings;
  if (!Array.isArray(findings)) {
    return { ok: false, errors: ['MASTER-FINDINGS.json must contain a findings array.'], summary: null };
  }

  if (!Array.isArray(doc)) {
    if (doc.baseline_commit !== '4d15f5905ea6d9090221573881b4846c6dc89bc7') {
      errors.push(`Unexpected baseline_commit: ${doc.baseline_commit}`);
    }
    if (doc.rollback_tag !== 'v7.0.0-baseline-4d15f59') {
      errors.push(`Unexpected rollback_tag: ${doc.rollback_tag}`);
    }
    if (doc.total_findings !== 124) {
      errors.push(`Expected total_findings === 124, got ${doc.total_findings}`);
    }
  }

  if (findings.length !== EXPECTED_FINDING_IDS.length) {
    errors.push(`Expected exactly ${EXPECTED_FINDING_IDS.length} findings, found ${findings.length}`);
  }

  const seenIds = new Set();
  const byId = new Map();
  for (let i = 0; i < findings.length; i += 1) {
    const entry = findings[i];
    const label = entry?.finding_id || `index[${i}]`;
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      errors.push(`Entry at index ${i} is not an object.`);
      continue;
    }

    for (const key of REQUIRED_ENTRY_KEYS) {
      if (!Object.prototype.hasOwnProperty.call(entry, key)) {
        errors.push(`${label}: missing required key "${key}"`);
      }
    }

    if (typeof entry.finding_id !== 'string' || !entry.finding_id.trim()) {
      errors.push(`Entry at index ${i}: finding_id must be a non-empty string`);
    } else if (seenIds.has(entry.finding_id)) {
      errors.push(`Duplicate finding_id "${entry.finding_id}"`);
    } else {
      seenIds.add(entry.finding_id);
      byId.set(entry.finding_id, entry);
    }

    const nonEmptyStringKeys = [
      'source_audit',
      'document_ref',
      'severity',
      'priority',
      'original_recommendation',
      'root_cause',
      'current_state_verification',
      'consolidated_work_package',
      'primary_owner',
      'expected_player_outcome',
      'verification_results',
      'remaining_limitations',
      'disposition'
    ];

    for (const k of nonEmptyStringKeys) {
      if (typeof entry[k] !== 'string' || entry[k].trim().length === 0) {
        errors.push(`${label}: "${k}" must be a non-empty string`);
      }
    }

    if (typeof entry.consolidated_work_package === 'string' && !/^WP-(?:0[1-9]|1\d|2[0-4])\b/.test(entry.consolidated_work_package)) {
      errors.push(`${label}: consolidated_work_package "${entry.consolidated_work_package}" must reference WP-01..WP-24`);
    }

    if (typeof entry.source_audit === 'string' && !PERMITTED_AUDITS.has(entry.source_audit)) {
      errors.push(`${label}: invalid source_audit "${entry.source_audit}"`);
    }
    if (typeof entry.severity === 'string' && !PERMITTED_SEVERITIES.has(entry.severity)) {
      errors.push(`${label}: invalid severity "${entry.severity}"`);
    }
    if (typeof entry.priority === 'string' && !PERMITTED_PRIORITIES.has(entry.priority)) {
      errors.push(`${label}: invalid priority "${entry.priority}"`);
    }
    if (typeof entry.disposition === 'string' && !PERMITTED_DISPOSITIONS.has(entry.disposition)) {
      errors.push(`${label}: invalid disposition "${entry.disposition}" (silent deferrals prohibited)`);
    }
    if (typeof entry.primary_owner === 'string' && !PERMITTED_AGENTS.has(entry.primary_owner)) {
      errors.push(`${label}: invalid primary_owner "${entry.primary_owner}"`);
    }

    const nonEmptyArrayKeys = [
      'affected_files',
      'acceptance_criteria',
      'required_automated_tests',
      'required_live_runtime_evidence',
      'required_physical_device_evidence'
    ];
    for (const k of nonEmptyArrayKeys) {
      if (!Array.isArray(entry[k]) || entry[k].length === 0) {
        errors.push(`${label}: "${k}" must be a non-empty array of strings`);
      } else if (entry[k].some((item) => typeof item !== 'string' || item.trim().length === 0)) {
        errors.push(`${label}: "${k}" contains empty or non-string elements`);
      }
    }

    for (const k of ['supporting_specialists', 'dependencies']) {
      if (!Array.isArray(entry[k])) {
        errors.push(`${label}: "${k}" must be an array`);
      } else if (entry[k].some((item) => typeof item !== 'string' || item.trim().length === 0)) {
        errors.push(`${label}: "${k}" contains empty or non-string elements`);
      }
    }

    if (Array.isArray(entry.supporting_specialists)) {
      for (const ag of entry.supporting_specialists) {
        if (!PERMITTED_AGENTS.has(ag)) {
          errors.push(`${label}: invalid supporting specialist "${ag}"`);
        }
        if (ag === entry.primary_owner) {
          errors.push(`${label}: primary_owner "${ag}" duplicated in supporting_specialists`);
        }
      }
    }

    for (const commitKey of ['implementation_commit', 'integration_commit']) {
      const val = entry[commitKey];
      if (val !== null && (typeof val !== 'string' || !GIT_SHA_RE.test(val))) {
        errors.push(`${label}: "${commitKey}" must be null or a valid git SHA hex string`);
      }
    }

    if (entry.disposition === 'IMPLEMENTED_NOT_VERIFIED' && !entry.implementation_commit) {
      errors.push(`${label}: IMPLEMENTED_NOT_VERIFIED requires non-null implementation_commit`);
    }
    if (
      (entry.disposition === 'INTEGRATED_NOT_VERIFIED' ||
        entry.disposition === 'VERIFIED' ||
        entry.disposition === 'VERIFIED_VIA_EQUIVALENT_IMPLEMENTATION') &&
      (!entry.implementation_commit || !entry.integration_commit)
    ) {
      errors.push(`${label}: ${entry.disposition} requires both implementation_commit and integration_commit`);
    }
  }

  for (const expectedId of EXPECTED_FINDING_IDS) {
    if (!seenIds.has(expectedId)) {
      errors.push(`Missing required finding_id "${expectedId}"`);
    }
  }
  const expectedSet = new Set(EXPECTED_FINDING_IDS);
  for (const actualId of seenIds) {
    if (!expectedSet.has(actualId)) {
      errors.push(`Unexpected extra finding_id "${actualId}"`);
    }
  }

  // Cross-check against persisted source audit backlogs, DEPENDENCY-GRAPH.md (WP-01..WP-24), and SHA256 manifest
  if (!options.skipFilesystemChecks) {
    const sourceBacklogs = [
      ['gameplay-audit-20261125', 'docs/gameplay-audit-20261125/backlog.json'],
      ['graphics-audit-20261125', 'docs/graphics-audit-20261125/backlog.json'],
      ['audio-audit-20261125', 'docs/audio-audit-20261125/backlog.json'],
      ['perf-audit-20261125', 'docs/perf-audit-20261125/backlog.json']
    ];
    for (const [auditName, relPath] of sourceBacklogs) {
      const absPath = path.join(rootDir, relPath);
      if (!fs.existsSync(absPath)) {
        errors.push(`Missing persisted source audit backlog: ${relPath}`);
        continue;
      }
      const srcJson = JSON.parse(fs.readFileSync(absPath, 'utf8'));
      for (const srcItem of srcJson.items || []) {
        const masterItem = byId.get(srcItem.id);
        if (!masterItem) {
          errors.push(`Source item ${srcItem.id} from ${relPath} missing in MASTER-FINDINGS.json`);
          continue;
        }
        if (masterItem.source_audit !== auditName) {
          errors.push(`${srcItem.id}: source_audit mismatch (${masterItem.source_audit} !== ${auditName})`);
        }
        if (masterItem.priority !== srcItem.priority) {
          errors.push(`${srcItem.id}: priority mismatch against ${relPath} (${masterItem.priority} !== ${srcItem.priority})`);
        }
      }
    }

    // Enforce 1-to-1 alignment between MASTER-FINDINGS.json and DEPENDENCY-GRAPH.md (WP-01..WP-24)
    const depGraphPath = path.join(rootDir, 'docs/studio-transformation/DEPENDENCY-GRAPH.md');
    if (fs.existsSync(depGraphPath)) {
      const { wpDefs, findingDefs } = parseDependencyGraphMd(fs.readFileSync(depGraphPath, 'utf8'));
      for (const wpId of EXPECTED_WORK_PACKAGE_IDS) {
        if (!wpDefs.has(wpId)) {
          errors.push(`DEPENDENCY-GRAPH.md missing work package definition ${wpId}`);
        }
      }
      for (const expectedId of EXPECTED_FINDING_IDS) {
        const dagEntry = findingDefs.get(expectedId);
        const masterItem = byId.get(expectedId);
        if (!dagEntry) {
          errors.push(`DEPENDENCY-GRAPH.md missing traceability row for ${expectedId}`);
          continue;
        }
        if (!masterItem) continue;
        const expectedWpPrefix = `${dagEntry.primaryWp} (`;
        if (!String(masterItem.consolidated_work_package).startsWith(expectedWpPrefix)) {
          errors.push(
            `${expectedId}: consolidated_work_package "${masterItem.consolidated_work_package}" does not match DEPENDENCY-GRAPH.md Primary WP "${dagEntry.primaryWp}"`
          );
        }
        if (masterItem.primary_owner !== dagEntry.primaryOwner) {
          errors.push(
            `${expectedId}: primary_owner "${masterItem.primary_owner}" does not match DEPENDENCY-GRAPH.md Primary Owner "${dagEntry.primaryOwner}"`
          );
        }
        const actualDeps = JSON.stringify(masterItem.dependencies);
        const expectedDeps = JSON.stringify(dagEntry.dependencies);
        if (actualDeps !== expectedDeps) {
          errors.push(
            `${expectedId}: dependencies ${actualDeps} do not match DEPENDENCY-GRAPH.md Item Prerequisites ${expectedDeps}`
          );
        }
      }
    }

    const shaManifestPath = path.join(rootDir, 'docs/studio-transformation/evidence/wave0-source-audit-sha256.json');
    if (fs.existsSync(shaManifestPath)) {
      const shaManifest = JSON.parse(fs.readFileSync(shaManifestPath, 'utf8'));
      if (shaManifest.program_directive?.path) {
        const dp = path.join(rootDir, shaManifest.program_directive.path);
        if (!fs.existsSync(dp)) {
          errors.push(`Missing persisted program directive: ${shaManifest.program_directive.path}`);
        } else {
          const dSha = crypto.createHash('sha256').update(fs.readFileSync(dp)).digest('hex');
          if (dSha !== shaManifest.program_directive.sha256) {
            errors.push(`SHA256 drift on ${shaManifest.program_directive.path}: ${dSha} !== ${shaManifest.program_directive.sha256}`);
          }
        }
      }
      for (const audit of shaManifest.audits || []) {
        for (const f of audit.files || []) {
          const fp = path.join(rootDir, f.path);
          if (!fs.existsSync(fp)) {
            errors.push(`Missing persisted audit file from SHA256 manifest: ${f.path}`);
          } else {
            const actualSha = crypto.createHash('sha256').update(fs.readFileSync(fp)).digest('hex');
            if (actualSha !== f.sha256) {
              errors.push(`SHA256 drift on persisted audit file ${f.path}: ${actualSha} !== ${f.sha256}`);
            }
          }
        }
      }
    }
  }

  const scanTargets = options.scanDirsOverride || [
    'docs/studio-transformation',
    'dev/validate-master-findings.mjs'
  ];
  const dashViolations = scanForLongDashes(scanTargets, rootDir, options.exemptRelPaths || VERBATIM_EXEMPT_RELATIVE_PATHS);
  for (const v of dashViolations) {
    errors.push(`Banned Unicode long dash (${v.codepoint}) at ${v.file}:${v.line}:${v.column}`);
  }

  if (options.masterFindingsOverride) {
    const serialized = JSON.stringify(options.masterFindingsOverride);
    const m = serialized.match(LONG_DASH_RE);
    if (m) {
      const cp = 'U+' + m[0].codePointAt(0).toString(16).toUpperCase().padStart(4, '0');
      errors.push(`Banned Unicode long dash (${cp}) inside masterFindingsOverride payload`);
    }
  }

  const summary = {
    total: findings.length,
    workPackages: new Set(findings.map((f) => String(f?.consolidated_work_package || '').slice(0, 5))).size,
    byAudit: {},
    byPriority: { P0: 0, P1: 0, P2: 0, P3: 0 },
    bySeverity: { BLOCKING: 0, WARNING: 0, INFO: 0 },
    byDisposition: {}
  };
  for (const f of findings) {
    if (!f || typeof f !== 'object') continue;
    summary.byAudit[f.source_audit] = (summary.byAudit[f.source_audit] || 0) + 1;
    if (summary.byPriority[f.priority] !== undefined) summary.byPriority[f.priority] += 1;
    if (summary.bySeverity[f.severity] !== undefined) summary.bySeverity[f.severity] += 1;
    summary.byDisposition[f.disposition] = (summary.byDisposition[f.disposition] || 0) + 1;
  }

  if (!Array.isArray(doc) && doc.counts_by_priority) {
    for (const p of ['P0', 'P1', 'P2', 'P3']) {
      if (doc.counts_by_priority[p] !== summary.byPriority[p]) {
        errors.push(`counts_by_priority.${p} (${doc.counts_by_priority[p]}) !== computed (${summary.byPriority[p]})`);
      }
    }
  }

  if (!Array.isArray(doc) && doc.counts_by_disposition) {
    for (const d of PERMITTED_DISPOSITIONS) {
      const actual = summary.byDisposition[d] || 0;
      if (doc.counts_by_disposition[d] !== actual) {
        errors.push(`counts_by_disposition.${d} (${doc.counts_by_disposition[d]}) !== computed (${actual})`);
      }
    }
  }

  return {
    ok: errors.length === 0,
    errors,
    summary
  };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (isMain) {
  const result = validateMasterFindings();
  if (!result.ok) {
    console.error('MASTER-FINDINGS VALIDATION FAILED:');
    for (const err of result.errors) {
      console.error(`  - ${err}`);
    }
    process.exit(1);
  }
  console.log('MASTER-FINDINGS VALIDATION PASSED');
  console.log(JSON.stringify(result.summary, null, 2));
}
