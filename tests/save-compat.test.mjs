import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createSaveStore, decodeBackup, encodeBackup } from '../src/save-store.js';
import { campaignFor, readProgress } from '../src/progress.js';
import { AIRCRAFT, DIFFICULTIES, PILOTS, SAVE_SCHEMA_VERSION } from '../src/config.js';
import { Browser, KEY } from './lib/browser-tabs.mjs';

// Written by main.js at commit 5ae4dae, before the takeover fixes: two missions
// flown and saved for every pilot, aircraft and difficulty.
const saves = JSON.parse(readFileSync(new URL('./fixtures/saves-main-5ae4dae.json', import.meta.url), 'utf8'));
const BACKUP = `${KEY}-backup`;
const label = (save) => `${save.pilot}, ${save.aircraft}, ${save.difficulty}`;
const plain = (value) => JSON.parse(JSON.stringify(value));

function browserWith(entries) {
  const browser = new Browser();
  for (const [key, value] of Object.entries(entries)) browser.values.set(key, value);
  return browser;
}
function assertProgress(app, save, expected, message) {
  assert.deepEqual(plain(app.crew), { pilot: save.pilot, aircraft: save.aircraft, difficulty: save.difficulty }, message);
  assert.deepEqual(plain(app.data), expected, message);
}

test('the saves cover both pilots, both aircraft and all three difficulties', () => {
  const wanted = Object.keys(PILOTS).flatMap((pilot) => Object.keys(AIRCRAFT).flatMap((aircraft) => Object.keys(DIFFICULTIES).map((difficulty) => label({ pilot, aircraft, difficulty }))));
  assert.equal(wanted.length, 12);
  assert.deepEqual(saves.map(label).sort(), wanted.sort());
  for (const save of saves) {
    const data = JSON.parse(save.primary);
    assert.equal(data.saveSchemaVersion, 7);
    const campaign = campaignFor(data, save.aircraft, save.difficulty);
    assert.equal(campaign.unlocked, 2);
    assert.deepEqual(Object.keys(campaign.records), ['0', '1']);
  }
  assert.equal(SAVE_SCHEMA_VERSION, 7);
});

test('every earlier save in the primary slot loads unchanged and is written back unchanged', () => {
  for (const save of saves) {
    const expected = JSON.parse(save.primary);
    const browser = browserWith({ [KEY]: save.primary, [BACKUP]: save.backup });
    const loaded = createSaveStore(() => ({ getItem: browser.read })).load();
    assert.equal(loaded.status, 'ready', label(save));
    assert.deepEqual(loaded.data, expected);
    const { pilot, difficulty, aircraft, tacticalMod, riskMod, settings, ...progress } = expected;
    assert.deepEqual(plain(readProgress(loaded.data)), progress);

    const tab = browser.open();
    assertProgress(tab.app, save, expected, label(save));
    assert.equal(browser.read(KEY), save.primary, 'opening the game does not touch the save');
    tab.hide();
    assert.deepEqual(browser.saved(), expected, `${label(save)} after saving again`);
    assertProgress(browser.open().app, save, expected, `${label(save)} after a reload`);
  }
});

test('every earlier save is recovered from the backup slot when the primary slot is lost or damaged', () => {
  for (const save of saves) for (const damaged of [undefined, '', '{', save.primary.slice(0, -9), '{"campaigns":[]}']) {
    const expected = JSON.parse(save.backup);
    const browser = browserWith(damaged === undefined ? { [BACKUP]: save.backup } : { [KEY]: damaged, [BACKUP]: save.backup });
    const tab = browser.open();
    assertProgress(tab.app, save, expected, `${label(save)}, primary ${damaged?.slice(0, 20)}`);
    assert.equal(tab.node('storage-note').dataset.state, 'recovered');
    assert.equal(browser.read(BACKUP), save.backup);
    tab.hide();
    assert.deepEqual(browser.saved(), expected, 'the primary slot is repaired');
    assert.deepEqual(JSON.parse(browser.read(BACKUP)), expected);
  }
});

test('export and import carry every earlier save to another browser', async () => {
  for (const save of saves) {
    const expected = JSON.parse(save.primary);
    const source = browserWith({ [KEY]: save.primary, [BACKUP]: save.backup }).open();
    const file = encodeBackup(source.app.data);
    assert.deepEqual(decodeBackup(file), expected, label(save));

    const target = new Browser();
    const tab = target.open();
    tab.app.screen = 'settings-menu';
    await tab.app.importProgress({ size: file.length, text: async () => file });
    assert.equal(tab.title, 'Restore this backup?');
    assert.match(tab.text, /^2 completed map records/);
    tab.press('RESTORE PROGRESS');
    assert.deepEqual(target.saved(), expected, label(save));
    assertProgress(target.open().app, save, expected, `${label(save)} after a reload`);
  }
});

test('an import is refused, not half done, once another tab has taken over', async () => {
  const [older, newer] = [saves[0], saves.at(-1)];
  const browser = browserWith({ [KEY]: older.primary, [BACKUP]: older.backup });
  const tab = browser.open({ events: false });
  tab.app.screen = 'settings-menu';
  await tab.app.importProgress({ size: newer.primary.length, text: async () => encodeBackup(JSON.parse(newer.primary)) });
  const other = browser.open();
  other.fly();
  other.win();
  const latest = browser.read(KEY);
  tab.press('RESTORE PROGRESS');
  assert.equal(tab.title, 'Saving paused');
  assert.equal(browser.read(KEY), latest);
  assertProgress(tab.app, older, JSON.parse(older.primary), 'the older tab keeps its own state');
});
