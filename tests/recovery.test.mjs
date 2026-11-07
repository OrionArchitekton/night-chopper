import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const base = resolve(root, 'recovery/live-v6');
const manifest = JSON.parse(readFileSync(resolve(root, 'recovery/retrieval.json'), 'utf8'));
const jsEntry = manifest.files.find(f => f.path.endsWith('.js'));
const code = readFileSync(resolve(base, jsEntry.path), 'utf8');
const sha = bytes => createHash('sha256').update(bytes).digest('hex');

// Read ONLY the version-pinned configuration literals. Never execute the browser application.
function literal(marker) {
  const at = code.indexOf(marker);
  assert.notEqual(at, -1, `Missing known live-bundle marker ${marker}`);
  const start = at + marker.length;
  assert.ok('[{'.includes(code[start]), `Expected an object/array at ${marker}`);
  let depth = 0, quote = null, escaped = false;
  for (let i = start; i < code.length; i++) {
    const c = code[i];
    if (quote) {
      if (escaped) escaped = false;
      else if (c === '\\') escaped = true;
      else if (c === quote) quote = null;
      continue;
    }
    if (c === '"' || c === "'") { quote = c; continue; }
    if (c === '[' || c === '{') depth++;
    else if (c === ']' || c === '}') {
      depth--;
      if (depth === 0) return code.slice(start, i + 1);
    }
  }
  throw new Error(`Unclosed configuration literal ${marker}`);
}
const home = vm.runInNewContext('(' + literal('sd=') + ')', {}, { timeout: 1000 });
const maps = JSON.parse(JSON.stringify(vm.runInNewContext('(' + literal('nt=') + ')', { sd: home }, { timeout: 1000 })));
const aircraft = JSON.parse(JSON.stringify(vm.runInNewContext('(' + literal('fn=') + ')', {}, { timeout: 1000 })));
const expected = ['Harbor Lights','Neon Crossing','Afterlight','Ember Ridge','Frostline','Dawn Citadel','Rainfall Basin','Wildfire Reach','Polar Crown','Stormbreak Caldera'];

test('all preserved production files match their recorded byte size and SHA-256', () => {
  assert.equal(manifest.files.length, 5);
  for (const f of manifest.files) {
    const bytes = readFileSync(resolve(base, f.path));
    assert.equal(bytes.length, f.bytes, f.path);
    assert.equal(sha(bytes), f.sha256, f.path);
  }
});
test('version is the actual live V6.0.0 runtime', () => {
  assert.match(code, /const id="6\.0\.0"/);
  assert.equal(jsEntry.sha256, '5e83f1037fe7c8a38228ed2dcd8566bd6d00d171fef882c9fbd885167dea37a2');
});
test('campaign has the correct ten maps in their published order', () => {
  assert.deepEqual(maps.map(m => m.name), expected);
  assert.deepEqual(maps.map(m => m.index), Array.from({length: 10}, (_, i) => i));
});
test('rescue targets rise from 3 to 12, totaling 75', () => {
  assert.deepEqual(maps.map(m => m.sites.length), Array.from({length: 10}, (_, i) => i + 3));
  assert.equal(maps.reduce((n, m) => n + m.sites.length, 0), 75);
});
test('all ten maps retain a required named boss with increasing health', () => {
  maps.forEach((m, i) => {
    assert.equal(m.boss, true, m.name);
    assert.ok(m.bossName && m.bossHealth > 0);
    if (i) assert.ok(m.bossHealth > maps[i - 1].bossHealth);
  });
  assert.equal(maps.at(-1).bossName, 'Tempest');
});
test('both original aircraft modes remain configured', () => {
  assert.deepEqual(Object.keys(aircraft).sort(), ['airplane', 'helicopter']);
});
test('snow, rain, fire and ash environments remain in the actual campaign', () => {
  assert.equal(maps[4].weather.kind, 'snow');
  assert.equal(maps[6].weather.kind, 'rain');
  assert.equal(maps[7].weather.kind, 'embers');
  assert.equal(maps[8].weather.kind, 'snow');
  assert.ok(maps[9].weather);
});
test('alternate Canvas campaign is not the recovered baseline', () => {
  assert.ok(!code.includes('Eclipse Citadel'));
  assert.ok(!code.includes('night-chopper.ten.'));
});

test('portable build retains byte-identical gameplay JavaScript', () => {
  execFileSync(process.execPath, ['tools/build-recovered.mjs'], { cwd: root });
  assert.equal(sha(readFileSync(resolve(root, 'dist', jsEntry.path))), jsEntry.sha256);
});
test('portable HTML removes only hosting injection and font preload', () => {
  const html = readFileSync(resolve(root, 'dist/index.html'), 'utf8');
  assert.ok(!html.includes('__CF$cv$params'));
  assert.ok(!html.includes('challenge-platform'));
  assert.ok(!html.includes('/fonts/'));
  assert.ok(html.includes('game-canvas'));
  assert.ok(html.includes('campaign-continue'));
  assert.ok(html.includes(jsEntry.path));
});
test('portable script and stylesheet references resolve to preserved local assets', () => {
  const html = readFileSync(resolve(root, 'dist/index.html'), 'utf8');
  const refs = [...html.matchAll(/(?:src|href)=["']([^"']+\.(?:js|css))["']/g)].map(m => m[1]);
  assert.equal(refs.length, 2);
  for (const ref of refs) {
    assert.ok(!/^https?:/.test(ref));
    assert.ok(existsSync(resolve(root, 'dist', ref.replace(/^\//, ''))), ref);
  }
});
test('rebuilding is deterministic and never edits the recovery snapshot', () => {
  const paths = manifest.files.map(f => f.path);
  const before = paths.map(p => sha(readFileSync(resolve(root, 'dist', p))));
  execFileSync(process.execPath, ['tools/build-recovered.mjs'], { cwd: root });
  assert.deepEqual(paths.map(p => sha(readFileSync(resolve(root, 'dist', p)))), before);
  for (const f of manifest.files) assert.equal(sha(readFileSync(resolve(base, f.path))), f.sha256);
});

// These are recovery/metadata/packaging tests, not replacement gameplay or GPU tests.
