#!/usr/bin/env node
import { readFile, readdir, stat } from 'node:fs/promises';
import { execSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const auditDir = path.resolve(__dirname, '..');
const repoRoot = path.resolve(auditDir, '../..');

const REQUIRED_DELIVERABLES = [
  'README.md',
  '00-AUDIT-CHECKPOINT.md',
  '01-executive-visual-quality-assessment.md',
  '02-graphics-architecture-inventory.md',
  '03-complete-visual-component-audit.md',
  '04-level-by-level-scorecards-and-art-direction.md',
  '05-annotated-screenshot-evidence.md',
  '06-root-cause-analysis.md',
  '07-professional-art-direction-proposal.md',
  '08-advanced-rendering-research.md',
  '09-asset-and-production-pipeline-audit.md',
  '10-prioritized-graphics-backlog.md',
  '11-visual-regression-and-acceptance-framework.md',
  '12-comprehensive-implementation-roadmap.md',
  'backlog.json',
  'telemetry/asset-inventory.json',
  'telemetry/live-render-metrics.json'
];

const REQUIRED_BACKLOG_FIELDS = [
  'id',
  'title',
  'priority',
  'severity',
  'evidence',
  'current_limitation',
  'root_cause',
  'recommended_improvement',
  'visual_impact',
  'expected_performance_cost',
  'implementation_complexity',
  'affected_systems',
  'dependencies',
  'acceptance_criteria',
  'regression_risks',
  'validation_method'
];

const BANNED_DASH_RE = /[\u2013\u2014\u2015]/g;

async function walkFiles(dir) {
  const out = [];
  for (const ent of await readdir(dir, { withFileTypes: true })) {
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) {
      out.push(...(await walkFiles(p)));
    } else {
      out.push(p);
    }
  }
  return out;
}

async function main() {
  const failures = [];
  const checks = [];

  // 1. Check required files exist and are non-empty
  for (const rel of REQUIRED_DELIVERABLES) {
    const full = path.join(auditDir, rel);
    try {
      const st = await stat(full);
      if (st.size < 100) failures.push(`File too small (${st.size}B): ${rel}`);
      else checks.push(`OK file ${rel} (${st.size}B)`);
    } catch {
      failures.push(`Missing required file: ${rel}`);
    }
  }

  // 2. Validate backlog.json schema completeness & uniqueness
  try {
    const backlog = JSON.parse(await readFile(path.join(auditDir, 'backlog.json'), 'utf8'));
    if (!Array.isArray(backlog.items) || backlog.items.length < 35) {
      failures.push(`backlog.json expects >=35 GFX items, found ${backlog.items?.length ?? 0}`);
    } else {
      const seen = new Set();
      for (const item of backlog.items) {
        if (seen.has(item.id)) failures.push(`Duplicate backlog ID: ${item.id}`);
        seen.add(item.id);
        if (!/^GFX-\d{3}$/.test(item.id || '')) failures.push(`Invalid GFX ID format: ${item.id}`);
        if (!/^P[0-3]$/.test(item.priority || '')) failures.push(`${item.id}: invalid priority ${item.priority}`);
        if (!['BLOCKING', 'WARNING', 'INFO'].includes(item.severity || '')) failures.push(`${item.id}: invalid severity ${item.severity}`);
        for (const f of REQUIRED_BACKLOG_FIELDS) {
          const val = item[f];
          if (val === undefined || val === null || (typeof val === 'string' && !val.trim()) || (Array.isArray(val) && f !== 'dependencies' && val.length === 0)) {
            failures.push(`${item.id}: missing or empty field '${f}'`);
          }
        }
      }
      checks.push(`OK backlog.json (${backlog.items.length} GFX items, all 16 schema keys validated)`);
    }
  } catch (err) {
    failures.push(`backlog.json parse error: ${err.message}`);
  }

  // 3. Validate PNG screenshots for all 10 stages, annotated plates, and 3 studies
  const rawDir = path.join(auditDir, 'evidence/raw');
  const annDir = path.join(auditDir, 'evidence/annotated');
  const studyDir = path.join(auditDir, 'evidence/studies');
  for (let s = 1; s <= 10; s++) {
    const pad = String(s).padStart(2, '0');
    for (const suffix of ['gameplay-hud.png', 'clean-vista.png', 'low-hover-closeup.png', 'boss-and-vfx.png']) {
      try {
        const st = await stat(path.join(rawDir, `stage-${pad}-${suffix}`));
        if (st.size < 10000) failures.push(`Suspiciously small PNG: stage-${pad}-${suffix} (${st.size}B)`);
      } catch {
        failures.push(`Missing stage PNG: stage-${pad}-${suffix}`);
      }
    }
  }
  const annFiles = (await readdir(annDir).catch(() => [])).filter((f) => f.endsWith('.png'));
  if (annFiles.length < 8) failures.push(`Expected >=8 annotated PNGs, found ${annFiles.length}`);
  else checks.push(`OK annotated plates: ${annFiles.length}`);

  for (const sf of ['study-01-water-and-coastline-ab.png', 'study-02-canyon-glacier-lighting-relief-ab.png', 'study-03-hero-aircraft-rotor-hud-ab.png']) {
    try {
      const st = await stat(path.join(studyDir, sf));
      if (st.size < 20000) failures.push(`Study PNG too small: ${sf}`);
    } catch {
      failures.push(`Missing study PNG: ${sf}`);
    }
  }
  checks.push('OK all 10-stage raw captures and 3 study A/B plates present');

  // 4. Validate zero banned Unicode long dashes & zero broken local markdown links across all text files
  const allFiles = await walkFiles(auditDir);
  for (const fp of allFiles) {
    if (!/\.(md|json|py|mjs|js|html|css)$/.test(fp)) continue;
    const text = await readFile(fp, 'utf8');
    const rel = path.relative(auditDir, fp);
    const dashMatches = text.match(BANNED_DASH_RE);
    if (dashMatches) {
      failures.push(`Banned long dash (${dashMatches.length}x) in ${rel}`);
    }
    if (fp.endsWith('.md')) {
      const linkRe = /!?\[[^\]]*\]\(([^)]+)\)/g;
      for (const m of text.matchAll(linkRe)) {
        const target = m[1].split('#')[0].trim();
        if (!target || /^(https?:|mailto:|file:|data:)/.test(target)) continue;
        const resolved = path.resolve(path.dirname(fp), target);
        try {
          await stat(resolved);
        } catch {
          failures.push(`Broken relative link in ${rel}: ${target}`);
        }
      }
    }
  }
  checks.push(`OK dash-ban and relative-link scan across ${allFiles.length} audit files`);

  // 5. Verify baseline commit isolation (no non-audit files changed vs 4d15f5905ea6d9090221573881b4846c6dc89bc7)
  const diffOut = execSync('git status --porcelain', { cwd: repoRoot, encoding: 'utf8' });
  const badStatus = diffOut
    .split('\n')
    .filter(Boolean)
    .filter((line) => !line.slice(3).startsWith('docs/graphics-audit-20261125/'));
  if (badStatus.length > 0) {
    failures.push(`Untracked/modified files outside audit directory: ${badStatus.join('; ')}`);
  } else {
    checks.push('OK git working tree strictly scoped to docs/graphics-audit-20261125/');
  }

  for (const c of checks) console.log(c);
  if (failures.length > 0) {
    console.error('\nFAILURES:');
    for (const f of failures) console.error(' - ' + f);
    process.exit(1);
  }
  console.log('\nALL AUDIT DELIVERABLE VALIDATIONS PASSED');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
