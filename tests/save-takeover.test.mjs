import test from 'node:test';
import assert from 'node:assert/strict';
import { createSaveStore } from '../src/save-store.js';
import { readProgress } from '../src/progress.js';
import { SAVE_SCHEMA_VERSION } from '../src/config.js';

const KEY = 'night-chopper-afterlight-3d-v1';
const BACKUP = `${KEY}-backup`;
const WRITER = `${KEY}-writer`;
const WIN = { medal: 2, score: 43750, bestTime: 82.5 };

function makeSave({ pilot = 'niko', aircraft = 'helicopter', difficulty = 'rookie', best = 0, unlocked = 0, record0 = null } = {}) {
  const progress = readProgress();
  const campaign = progress.campaigns[`${aircraft}:${difficulty}`];
  campaign.unlocked = unlocked;
  if (record0) Object.assign(campaign, { started: true, resumeStage: Math.max(1, unlocked) }).records[0] = record0;
  return { saveSchemaVersion: SAVE_SCHEMA_VERSION, ...progress, best, pilot, aircraft, difficulty, settings: { muted: false } };
}
const oldSave = () => makeSave({ pilot: 'niko' });
const newerSave = () => makeSave({ pilot: 'kyrie', best: 43750, unlocked: 1, record0: WIN });

// One origin, several tabs. `before` runs another tab right before the n-th storage call of the watched tab.
class Origin {
  constructor(entries = []) { this.values = new Map(entries); }
  getItem(key) { return this.values.get(key) ?? null; }
  setItem(key, value) { this.values.set(key, String(value)); }
  removeItem(key) { this.values.delete(key); }
  watched(before) {
    const calls = [];
    const step = (op, key) => { calls.push(`${op} ${key === KEY ? 'save' : key === BACKUP ? 'backup' : 'writer'}`); before?.(calls.length); };
    return {
      calls,
      getItem: (key) => { step('get', key); return this.getItem(key); },
      setItem: (key, value) => { step('set', key); this.setItem(key, value); },
    };
  }
}
const seeded = () => new Origin([[KEY, JSON.stringify(oldSave())]]);
const progressOf = (text) => JSON.parse(text)?.campaigns['helicopter:rookie'].records[0] ?? null;

function takeOverAndWin(origin) {
  const tab = createSaveStore(() => origin);
  tab.load();
  assert.equal(tab.claim(), true);
  assert.equal(tab.save(newerSave()), true);
  assert.equal(tab.save(newerSave()), true);
  return tab;
}

test('a save that lands between load and claim is never adopted behind the loaded progress', () => {
  const origin = seeded();
  const tabA = createSaveStore(() => origin);
  assert.equal(tabA.load().data.pilot, 'niko');

  const tabB = takeOverAndWin(origin);
  assert.equal(tabA.claim(), false, 'the loaded revision is gone, so the claim must fail');
  assert.equal(tabA.isStale(), true);
  assert.equal(origin.getItem(WRITER), tabB.writerId, 'a failed claim must not take the writer key');
  assert.equal(tabA.save(oldSave()), false);
  assert.deepEqual(progressOf(origin.getItem(KEY)), WIN);
  assert.deepEqual(progressOf(origin.getItem(BACKUP)), WIN);
  assert.equal(tabB.isStale(), false, 'the tab with the newer progress keeps saving');
  assert.equal(tabB.save(newerSave()), true);

  const reloaded = createSaveStore(() => origin);
  assert.equal(reloaded.load().data.pilot, 'kyrie', 'a reload picks up the newer progress');
  assert.equal(reloaded.claim(), true);
});

test('a save that lands at any step of claim() leaves the newer progress in place', () => {
  const probe = seeded().watched();
  const clean = createSaveStore(() => probe);
  clean.load();
  const first = probe.calls.length;
  assert.equal(clean.claim(), true);
  const last = probe.calls.length;
  assert.ok(last > first);

  for (let at = first + 1; at <= last; at++) {
    const origin = seeded();
    const storage = origin.watched((n) => { if (n === at) takeOverAndWin(origin); });
    const tabA = createSaveStore(() => storage);
    tabA.load();
    tabA.claim();
    assert.equal(tabA.save(oldSave()), false, `step ${at} (${storage.calls[at - 1]}): old progress must not be saved`);
    assert.deepEqual(progressOf(origin.getItem(KEY)), WIN, `step ${at}: newer progress lost`);
  }
});

test('a takeover between the ownership check and the writes of save() never reverts the newer progress', () => {
  const probe = seeded().watched();
  const clean = createSaveStore(() => probe);
  clean.load();
  clean.claim();
  const first = probe.calls.length;
  assert.equal(clean.save(oldSave()), true);
  const steps = probe.calls.slice(first);
  const writes = steps.filter((step) => step.startsWith('set'));
  assert.deepEqual(writes, ['set backup', 'set save'], 'the previous good save is rotated first');
  for (const write of writes) {
    const at = steps.indexOf(write);
    assert.deepEqual(steps.slice(at - 2, at), ['get writer', 'get save'], `${write} must directly follow an ownership check`);
  }

  for (let offset = 1; offset <= steps.length; offset++) {
    // A check and the write right after it are two adjacent calls with no game code in between.
    if (steps[offset - 1] === 'set save') continue;
    const origin = seeded();
    const storage = origin.watched((n) => { if (n === first + offset) takeOverAndWin(origin); });
    const tabA = createSaveStore(() => storage);
    tabA.load();
    assert.equal(tabA.claim(), true);
    assert.equal(tabA.save(oldSave()), false, `step ${offset} (${steps[offset - 1]}): save must report failure`);
    assert.equal(tabA.isStale(), true);
    assert.deepEqual(progressOf(origin.getItem(KEY)), WIN, `step ${offset} (${steps[offset - 1]}): newer progress lost`);
  }
});

test('a browser that silently drops writes counts as unavailable, not as another tab', () => {
  for (const dropped of [[KEY], [WRITER], [KEY, BACKUP, WRITER]]) {
    const origin = seeded();
    const store = createSaveStore(() => ({
      getItem: (key) => origin.getItem(key),
      setItem: (key, value) => { if (!dropped.includes(key)) origin.setItem(key, value); },
    }));
    store.load();
    assert.equal(store.claim(), !dropped.includes(WRITER));
    assert.equal(store.save(newerSave()), !dropped.includes(KEY), `dropped: ${dropped}`);
    assert.equal(store.isStale(), false, 'no other tab is involved');
  }
});
