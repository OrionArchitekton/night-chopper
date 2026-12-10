import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  AUDIO_EVENT_CONTRACT,
  AudioEngine,
  RADIO_CALLOUT_CATALOG
} from '../src/audio.js';
import { ACOUSTIC_CUE_FILES, RADIO_VOICE_FILES } from '../src/audio-samples.js';
import { attachCoopToGame } from '../src/coop.js';
import { createStudioGraphicsRemaster } from '../src/studio-graphics-remaster.js';

const REPO_ROOT = path.resolve(import.meta.dirname, '..');

test('Sprint 3C: 22-clip Mission Control neural radio pack includes Niko & Kyrie Co-Op lines and Uncle Dan drop-in script', () => {
  const coopRadioIds = [
    'rad_p2_joined',
    'rad_p2_down',
    'rad_p2_revived',
    'rad_wingman_highfive',
    'rad_coop_save',
    'rad_boss_finish'
  ];
  assert.ok(Object.keys(RADIO_CALLOUT_CATALOG).length >= 22, 'expected >= 22 curated radio callouts');
  for (const id of coopRadioIds) {
    assert.ok(RADIO_CALLOUT_CATALOG[id], `missing ${id} in RADIO_CALLOUT_CATALOG`);
    assert.ok(RADIO_VOICE_FILES[id], `missing ${id} in RADIO_VOICE_FILES`);
  }
  assert.ok(AUDIO_EVENT_CONTRACT.coopJoined, 'expected coopJoined in AUDIO_EVENT_CONTRACT');

  const emitted = [];
  const stubGame = {
    pilot: 'niko',
    mission: { base: { x: 0, y: 1.5, z: 54 } },
    player: { x: 0, y: 18, z: 54, maxHp: 100, hp: 100 },
    emit: (type, data) => emitted.push({ type, data })
  };
  attachCoopToGame(stubGame, { mode: 'dual' });
  assert.ok(emitted.some((e) => e.type === 'coopJoined'), 'attachCoopToGame must emit coopJoined for Mission Control greeting');

  const radioManifestPath = path.join(REPO_ROOT, 'public', 'audio', 'radio', 'manifest.json');
  const radioManifest = JSON.parse(fs.readFileSync(radioManifestPath, 'utf8'));
  assert.equal(radioManifest.containsSyntheticMedia, true);
  assert.match(String(radioManifest.watermark || ''), /PerTh/i);
  assert.match(String(radioManifest.ttsEngine || ''), /chatterbox/i, 'expected live neural chatterbox-tts voice bank');
  assert.ok(radioManifest.clips.length >= 22, `expected >= 22 clips in radio manifest, got ${radioManifest.clips.length}`);
  assert.ok(radioManifest.totalBytes > 0 && radioManifest.totalBytes <= 240 * 1024);

  const installScript = path.join(REPO_ROOT, 'dev', 'audio_bake', 'install_uncle_dan_voice.sh');
  assert.equal(fs.existsSync(installScript), true, 'expected install_uncle_dan_voice.sh drop-in helper');
  const scriptSrc = fs.readFileSync(installScript, 'utf8');
  assert.match(scriptSrc, /--voice-prompt/, 'install_uncle_dan_voice.sh must wire --voice-prompt');
});

test('Sprint 3C: ACE-Step 1.5 adaptive score loops are registered, verified, and crossfade across Hangar/Mission/Boss', () => {
  const stemIds = ['score_hangar_loop', 'score_mission_loop', 'score_boss_loop'];
  for (const id of stemIds) {
    assert.equal(ACOUSTIC_CUE_FILES[id], `${id}.ogg`, `missing ${id} in ACOUSTIC_CUE_FILES`);
    assert.equal(fs.existsSync(path.join(REPO_ROOT, 'public', 'audio', `${id}.ogg`)), true, `missing public/audio/${id}.ogg`);
  }

  const manifest = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'public', 'audio', 'manifest.json'), 'utf8'));
  assert.ok(manifest.totalBytes <= Math.floor(1.6 * 1024 * 1024), 'core audio totalBytes must stay <= 1.60 MiB');
  for (const id of stemIds) {
    const entry = manifest.cues.find((c) => c.id === id);
    assert.ok(entry, `missing ${id} in public/audio/manifest.json`);
    assert.equal(entry.loop, true);
    assert.ok(entry.wrapStepDelta <= 0.015, `${id} wrapStepDelta ${entry.wrapStepDelta} exceeds 0.015`);
    assert.ok(entry.truePeakDbtp <= -1.5, `${id} truePeakDbtp ${entry.truePeakDbtp} exceeds -1.5`);
  }

  // Verify live crossfade selection in AudioEngine._syncSampleLoops
  const started = [];
  const volumes = {};
  const audio = new AudioEngine();
  audio.unlocked = true;
  audio.muted = false;
  audio.paused = false;
  audio._hidden = false;
  audio.musicEnabled = true;
  audio.context = { state: 'running', currentTime: 1 };
  audio.rotorBus = {};
  audio.weatherBus = {};
  audio.musicBus = {};
  audio.samples = {
    ready: true,
    has: (id) => stemIds.includes(id),
    startLoop: (cueId, _bus, { slot }) => {
      started.push(cueId);
      volumes[slot] = 0;
      return {
        setVolume: (v) => { volumes[slot] = v; },
        setRate: () => {}
      };
    }
  };
  const baseArgs = { active: true, blend: 0, speed: 0.4, boost: false, climbFactor: 0, bankLoad: 0, groundWarmth: 0, stealthDamp: 1, winching: false, winchLoad: 0 };

  audio._suiteMode = 'hangar';
  audio._bossActive = false;
  audio._syncSampleLoops(baseArgs);
  assert.ok(volumes['music:score_hangar_loop'] > 0.5, 'hangar mode must raise score_hangar_loop');

  audio._suiteMode = 'mission';
  audio._harmony = { id: 'coastal', beatless: false };
  audio._syncSampleLoops(baseArgs);
  assert.equal(volumes['music:score_hangar_loop'], 0, 'mission mode must fade out score_hangar_loop');
  assert.ok(volumes['music:score_mission_loop'] > 0.5, 'mission mode must raise score_mission_loop');

  audio._bossActive = true;
  audio._syncSampleLoops(baseArgs);
  assert.equal(volumes['music:score_mission_loop'], 0, 'boss mode must fade out score_mission_loop');
  assert.ok(volumes['music:score_boss_loop'] > 0.6, 'boss mode must raise score_boss_loop');
});

test('Sprint 3C: Festive Holiday Base Lights instantiate in lazy studio remaster and toggle cleanly', () => {
  const remaster = createStudioGraphicsRemaster(
    { mapKind: 'harbor', base: { x: -68, y: 1.5, z: 52 }, rescueSites: [], obstacles: [] },
    { mapKind: 'harbor', base: { x: -68, y: 1.5, z: 52 }, sites: [] },
    { holidayLights: false }
  );
  const lights = remaster.group.getObjectByName('studio-holiday-lights');
  assert.ok(lights, 'expected studio-holiday-lights InstancedMesh');
  assert.ok(lights.count >= 60, `expected >= 60 festive bulbs, got ${lights.count}`);
  assert.equal(lights.visible, false, 'holiday lights start hidden when option is false');

  remaster.update(2.5, { holidayLights: true, reduceMotion: false });
  assert.equal(lights.visible, true, 'holiday lights turn visible when settings.holidayLights is true');
  assert.ok(lights.material.color.r > 0.7 && lights.material.color.r < 1.2, 'holiday lights pulse cleanly');

  remaster.update(4.0, { holidayLights: false, reduceMotion: true });
  assert.equal(lights.visible, false);
  remaster.dispose();
});

test('Sprint 3C: zero Unicode long dashes in audio bake scripts and manifests', () => {
  const files = [
    'dev/audio_bake/build_radio_pack.py',
    'dev/audio_bake/build_music_stems.py',
    'dev/audio_bake/install_uncle_dan_voice.sh',
    'public/audio/manifest.json',
    'public/audio/radio/manifest.json',
    'public/licenses/AUDIO-PROVENANCE.md'
  ];
  for (const rel of files) {
    const txt = fs.readFileSync(path.join(REPO_ROOT, rel), 'utf8');
    assert.equal(/[\u2013\u2014\u2015]/u.test(txt), false, `banned Unicode long dash found in ${rel}`);
  }
});
