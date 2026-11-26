import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const REPO_ROOT = path.resolve(import.meta.dirname, '..');
const MANIFEST_PATH = path.join(REPO_ROOT, 'public', 'audio', 'manifest.json');
const VERIFY_SCRIPT = path.join(REPO_ROOT, 'dev', 'audio_bake', 'verify_audio_bank.py');

function hasBinary(cmd) {
  const res = spawnSync('sh', ['-c', `command -v ${cmd}`], { encoding: 'utf8' });
  return res.status === 0 && Boolean(res.stdout.trim());
}

test('Gate 1 (SND-005, SND-008, SND-011, SND-012, SND-029): Acoustic Bank v2 manifest & decoded Opus metrics pass loop-seam, mono-sum, and Spk180 gates', () => {
  const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
  assert.equal(manifest.schemaVersion >= 2, true, 'expected Acoustic Bank v2 manifest schemaVersion >= 2');

  for (const cue of manifest.cues) {
    assert.ok(typeof cue.truePeakDbtp === 'number' && cue.truePeakDbtp <= -1.0, `${cue.id} truePeakDbtp ${cue.truePeakDbtp} must be <= -1.0 dBTP`);
    if (cue.loop) {
      assert.ok(
        typeof cue.wrapStepDelta === 'number' && cue.wrapStepDelta <= 0.015,
        `${cue.id} decoded loop wrapStepDelta ${cue.wrapStepDelta} must be <= 0.015`
      );
    }
    if (cue.id === 'sam_lock_alert' || cue.id === 'boss_horn') {
      assert.ok(
        typeof cue.sideMidDb === 'number' && cue.sideMidDb <= -6.0,
        `${cue.id} sideMidDb ${cue.sideMidDb} must be <= -6.0 dB (mono-safe)`
      );
    }
  }

  if (hasBinary('python3') && hasBinary('ffmpeg')) {
    const run = spawnSync('python3', [VERIFY_SCRIPT, '--json'], {
      cwd: REPO_ROOT,
      encoding: 'utf8'
    });
    assert.equal(
      run.status,
      0,
      `verify_audio_bank.py failed:\n${run.stdout || ''}\n${run.stderr || ''}`
    );
    const parsed = JSON.parse(run.stdout);
    assert.equal(parsed.ok, true);
    assert.equal(parsed.canarySelfTestPassed, true, 'Gate 1 fail-closed canary self-test must pass');
    assert.equal(parsed.radioPack?.present, true, 'Gate 1 must verify optional VHF radio pack');
    assert.ok(parsed.radioPack.totalBytes > 0 && parsed.radioPack.totalBytes <= 240 * 1024);
  }
});
