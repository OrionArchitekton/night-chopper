import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import * as config from '../src/config.js';
import * as progressAPI from '../src/progress.js';
import { createSaveStore, encodeBackup, decodeBackup } from '../src/save-store.js';

const KEY = 'night-chopper-afterlight-3d-v1';
const BACKUP = `${KEY}-backup`;
const WRITER = `${KEY}-writer`;

const makeSave = ({ pilot = 'niko', best = 0, unlocked = 0, record0 = null, aircraft = 'helicopter', difficulty = 'rookie' } = {}) => {
  const prog = progressAPI.readProgress();
  const camp = prog.campaigns[`${aircraft}:${difficulty}`];
  camp.unlocked = unlocked;
  if (record0) {
    camp.started = true;
    camp.resumeStage = Math.max(1, unlocked);
    camp.records[0] = record0;
  }
  return {
    saveSchemaVersion: config.SAVE_SCHEMA_VERSION,
    ...prog,
    best,
    pilot,
    aircraft,
    difficulty,
    settings: { muted: false, music: true, quality: 'auto', reduceMotion: false, camera: 'mission', coach: true },
  };
};

class SharedStorage {
  constructor() {
    this.map = new Map();
  }
  getItem(k) {
    return this.map.has(k) ? this.map.get(k) : null;
  }
  setItem(k, v) {
    this.map.set(k, String(v));
  }
  removeItem(k) {
    this.map.delete(k);
  }
}

test('SaveGuard 1: newer tab claim fences older tab across both primary and backup keys', () => {
  const storage = new SharedStorage();
  const tabA = createSaveStore(() => storage);
  const tabB = createSaveStore(() => storage);

  assert.equal(typeof tabA.claim, 'function', 'createSaveStore must expose claim()');
  assert.equal(typeof tabA.isStale, 'function', 'createSaveStore must expose isStale()');

  tabA.load();
  assert.equal(tabA.claim(), true);
  assert.equal(tabA.isStale(), false);
  assert.equal(storage.getItem(WRITER), tabA.writerId);

  // Tab B opens on same origin, loads, claims write authority, and saves Kyrie Level 1
  tabB.load();
  assert.equal(tabB.claim(), true);
  assert.equal(tabA.isStale(), true, 'Tab A must immediately detect staleness after Tab B claims writer key');
  assert.equal(tabB.isStale(), false);

  const kyrieInit = makeSave({ pilot: 'kyrie' });
  const kyrieWon = makeSave({
    pilot: 'kyrie',
    best: 43750,
    unlocked: 1,
    record0: { medal: 2, score: 43750, bestTime: 82.5 },
  });
  assert.equal(tabB.save(kyrieInit), true);
  assert.equal(tabB.save(kyrieWon), true);

  const primaryBefore = storage.getItem(KEY);
  const backupBefore = storage.getItem(BACKUP);

  // Stale Tab A tries to persist Niko (pagehide / visibilitychange / stale UI click)
  assert.equal(tabA.save(makeSave({ pilot: 'niko' })), false, 'Stale Tab A must refuse to overwrite');
  assert.equal(storage.getItem(KEY), primaryBefore, 'Primary save must remain untouched');
  assert.equal(storage.getItem(BACKUP), backupBefore, 'Backup save must remain untouched');

  // Even after Tab B writes once more and closes (leaving WRITER = tabB), Tab A still cannot write
  assert.equal(tabB.save(kyrieWon), true);
  const afterClosePrimary = storage.getItem(KEY);
  const afterCloseBackup = storage.getItem(BACKUP);
  assert.equal(tabA.save(makeSave({ pilot: 'niko' })), false);
  assert.equal(storage.getItem(KEY), afterClosePrimary);
  assert.equal(storage.getItem(BACKUP), afterCloseBackup);
});

test('SaveGuard 2: optimistic CAS fences older V9 tab even when newer tab is unmodified V8 (no writer key change)', () => {
  const storage = new SharedStorage();
  const tabV9 = createSaveStore(() => storage);
  tabV9.load();
  tabV9.claim();
  assert.equal(tabV9.isStale(), false);

  // Simulate unmodified V8 writing directly to KEY and BACKUP without touching WRITER
  const v8Kyrie = JSON.stringify(
    makeSave({ pilot: 'kyrie', best: 43750, unlocked: 1, record0: { medal: 2, score: 43750, bestTime: 82.5 } }),
  );
  storage.setItem(BACKUP, v8Kyrie);
  storage.setItem(KEY, v8Kyrie);

  assert.equal(tabV9.isStale(), true, 'V9 tab must detect external primary save mutation via CAS');
  assert.equal(tabV9.save(makeSave({ pilot: 'niko' })), false);
  assert.equal(storage.getItem(KEY), v8Kyrie, 'V8 primary save must survive stale V9 close');
  assert.equal(storage.getItem(BACKUP), v8Kyrie, 'V8 backup save must survive stale V9 close');
});

test('SaveGuard 3: active tab preserves deliberate lower-score restore, new campaign, independent modes, and reload takeover', () => {
  const storage = new SharedStorage();
  const tab = createSaveStore(() => storage);
  tab.load();
  tab.claim();

  const highScore = makeSave({ pilot: 'kyrie', best: 95000, unlocked: 5, record0: { medal: 3, score: 43750, bestTime: 70 } });
  assert.equal(tab.save(highScore), true);

  // Deliberate backup restore to lower score / earlier stage MUST succeed in the active writer tab
  const lowerRestore = makeSave({ pilot: 'niko', best: 5000, unlocked: 0 });
  assert.equal(tab.save(lowerRestore), true, 'Active writer must allow deliberate lower-score backup restore');
  assert.equal(JSON.parse(storage.getItem(KEY)).best, 5000);

  // Independent aircraft / difficulty save MUST succeed
  const planeAce = makeSave({ pilot: 'kyrie', aircraft: 'airplane', difficulty: 'ace', best: 12000, unlocked: 2 });
  assert.equal(tab.save(planeAce), true);
  assert.equal(JSON.parse(storage.getItem(KEY)).campaigns['airplane:ace'].unlocked, 2);

  // Reloading another tab takes over cleanly and fences the prior tab
  const reloadedTab = createSaveStore(() => storage);
  const loaded = reloadedTab.load();
  assert.equal(loaded.status, 'ready');
  assert.equal(loaded.data.campaigns['airplane:ace'].unlocked, 2);
  assert.equal(reloadedTab.claim(), true);
  assert.equal(tab.isStale(), true);
  assert.equal(tab.save(highScore), false, 'Old tab cannot overwrite after supported reload takeover');
  assert.equal(reloadedTab.save(makeSave({ pilot: 'kyrie', best: 55000, unlocked: 3 })), true);
});

test('SaveGuard 4: main.js reacts to storage event, marks stale without overwriting on pagehide/visibilitychange/pause', () => {
  const mainSource = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8')
    .replace(/^import[^\n]*\n/gm, '')
    .replace(/import\.meta\.env\.DEV/g, 'false')
    .replace(/\ninit\(\);\s*$/, '\n');

  const storage = new SharedStorage();
  const nodes = new Map();
  const winListeners = new Map();
  const docListeners = new Map();
  const makeNode = (id) => ({
    id,
    textContent: '',
    innerHTML: '',
    dataset: {},
    hidden: false,
    style: { setProperty() {} },
    classList: { add() {}, remove() {}, toggle() {} },
    setAttribute() {},
    addEventListener() {},
    querySelector: () => null,
    querySelectorAll: () => [],
  });
  const getNode = (id) => {
    if (!nodes.has(id)) nodes.set(id, makeNode(id));
    return nodes.get(id);
  };
  const win = {
    addEventListener(type, fn) {
      if (!winListeners.has(type)) winListeners.set(type, []);
      winListeners.get(type).push(fn);
    },
    removeEventListener() {},
    location: { reload() {} },
  };
  const doc = {
    hidden: false,
    body: makeNode('body'),
    getElementById: getNode,
    createElement: (tag) => makeNode(tag),
    addEventListener(type, fn) {
      if (!docListeners.has(type)) docListeners.set(type, []);
      docListeners.get(type).push(fn);
    },
    hasFocus: () => true,
  };
  const context = vm.createContext({
    ...config,
    ...progressAPI,
    encodeBackup,
    decodeBackup,
    createSaveStore: () => createSaveStore(() => storage),
    matchMedia: () => ({ matches: false }),
    window: win,
    document: doc,
    console,
  });
  vm.runInContext(mainSource, context, { filename: 'src/main.js' });

  // Simulate another tab taking over and saving Kyrie Level 1
  const tabB = createSaveStore(() => storage);
  tabB.load();
  tabB.claim();
  const kyrieWon = makeSave({ pilot: 'kyrie', best: 43750, unlocked: 1, record0: { medal: 2, score: 43750, bestTime: 82.5 } });
  assert.equal(tabB.save(kyrieWon), true);
  assert.equal(tabB.save(kyrieWon), true);
  const expectedPrimary = storage.getItem(KEY);
  const expectedBackup = storage.getItem(BACKUP);

  // Fire storage event in Tab A and attempt persist() (as visibilitychange / pagehide / clicks do)
  for (const fn of winListeners.get('storage') || []) {
    fn({ key: WRITER, newValue: tabB.writerId });
  }
  const wrote = vm.runInContext('persist()', context);
  assert.equal(wrote, false, 'Stale main.js persist() must return false');
  assert.equal(storage.getItem(KEY), expectedPrimary, 'main.js must not overwrite primary save when stale');
  assert.equal(storage.getItem(BACKUP), expectedBackup, 'main.js must not overwrite backup save when stale');
  const note = nodes.get('storage-note');
  assert.ok(note, 'Expected #storage-note update');
  assert.equal(note.dataset.state, 'stale');
  assert.equal(note.hidden, false);
  assert.match(note.textContent, /another.*tab|reload/i);
});

test('SaveGuard 5: stale main.js refuses backup restore and pauses active flight with reload action', async () => {
  const mainSource = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8')
    .replace(/^import[^\n]*\n/gm, '')
    .replace(/import\.meta\.env\.DEV/g, 'false')
    .replace(/\ninit\(\);\s*$/, '\n');

  const storage = new SharedStorage();
  const nodes = new Map();
  const winListeners = new Map();
  const dialogs = [];
  const actions = [];
  let pausedCalled = 0;
  let audioPaused = false;
  let reloadCalled = 0;
  const makeNode = (id) => ({
    id,
    textContent: '',
    innerHTML: '',
    dataset: {},
    hidden: false,
    style: { setProperty() {} },
    classList: { add() {}, remove() {}, toggle() {} },
    setAttribute() {},
    addEventListener() {},
    querySelector: () => null,
    querySelectorAll: () => [],
  });
  const getNode = (id) => {
    if (!nodes.has(id)) nodes.set(id, makeNode(id));
    return nodes.get(id);
  };
  const win = {
    addEventListener(type, fn) {
      if (!winListeners.has(type)) winListeners.set(type, []);
      winListeners.get(type).push(fn);
    },
    removeEventListener() {},
  };
  const doc = {
    hidden: false,
    body: makeNode('body'),
    getElementById: getNode,
    createElement: (tag) => makeNode(tag),
    addEventListener() {},
    hasFocus: () => true,
  };
  const context = vm.createContext({
    ...config,
    ...progressAPI,
    encodeBackup,
    decodeBackup,
    createSaveStore: () => createSaveStore(() => storage),
    matchMedia: () => ({ matches: false }),
    window: win,
    document: doc,
    location: { reload() { reloadCalled++; } },
    console,
  });
  vm.runInContext(mainSource, context, { filename: 'src/main.js' });
  context.__dialogs = dialogs;
  context.__actions = actions;
  vm.runInContext(`
    dialog = (k, t, d) => __dialogs.push({ k, t, d });
    action = (l, h) => __actions.push({ l, h });
    focusDialog = () => {};
    audio = { setPaused(v) { globalThis.__audioPaused = v; } };
    game = { state: 'playing', pause() { this.state = 'paused'; globalThis.__pausedCalled = (globalThis.__pausedCalled || 0) + 1; } };
    screen = 'playing';
  `, context);

  // Another tab takes over and writes Kyrie Level 1
  const tabB = createSaveStore(() => storage);
  tabB.load();
  tabB.claim();
  const kyrieWon = makeSave({ pilot: 'kyrie', best: 43750, unlocked: 1, record0: { medal: 2, score: 43750, bestTime: 82.5 } });
  assert.equal(tabB.save(kyrieWon), true);
  const expectedPrimary = storage.getItem(KEY);
  const expectedBackup = storage.getItem(BACKUP);

  // Fire storage event while Tab A is mid-flight
  for (const fn of winListeners.get('storage') || []) {
    fn({ key: WRITER, newValue: tabB.writerId });
  }
  pausedCalled = context.__pausedCalled || 0;
  audioPaused = Boolean(context.__audioPaused);
  assert.equal(pausedCalled, 1, 'Active flight in stale tab must pause cleanly');
  assert.equal(audioPaused, true, 'Audio must pause when stale tab pauses flight');
  assert.equal(storage.getItem(KEY), expectedPrimary);
  assert.equal(storage.getItem(BACKUP), expectedBackup);
  assert.ok(dialogs.some((d) => /ANOTHER TAB/i.test(d.k)), 'Expected stale-tab dialog');
  const reloadBtn = actions.find((a) => /RELOAD/i.test(a.l));
  assert.ok(reloadBtn, 'Expected reload action button');
  reloadBtn.h();
  assert.equal(reloadCalled, 1);

  // Attempt stale backup restore -> must be refused without touching storage
  const oldNikoJson = encodeBackup(makeSave({ pilot: 'niko', best: 0, unlocked: 0 }));
  vm.runInContext(`screen = 'settings-menu';`, context);
  await context.importProgress({ size: Buffer.byteLength(oldNikoJson), text: async () => oldNikoJson });
  assert.equal(storage.getItem(KEY), expectedPrimary, 'Stale restore must not overwrite primary save');
  assert.equal(storage.getItem(BACKUP), expectedBackup, 'Stale restore must not overwrite backup save');
});

test('SaveGuard 6: createSaveStore shares tabId with __ncSaveGuard and honors pre-existing staleness', () => {
  const storage = new SharedStorage();
  let guardStale = false;
  const prevGuard = globalThis.__ncSaveGuard;
  try {
    globalThis.__ncSaveGuard = {
      key: KEY,
      tabId: 'guard-tab-1',
      isStale: () => guardStale,
    };
    const store = createSaveStore(() => storage);
    assert.equal(store.writerId, 'guard-tab-1');
    store.load();
    assert.equal(store.claim(), true);
    assert.equal(storage.getItem(WRITER), 'guard-tab-1');
    assert.equal(store.save(makeSave({ pilot: 'kyrie', best: 1000 })), true);

    guardStale = true;
    assert.equal(store.isStale(), true);
    assert.equal(store.claim(), false, 'Stale tab must never reclaim writer authority');
    assert.equal(store.save(makeSave({ pilot: 'niko', best: 0 })), false);
    assert.equal(JSON.parse(storage.getItem(KEY)).pilot, 'kyrie');
  } finally {
    if (prevGuard === undefined) delete globalThis.__ncSaveGuard;
    else globalThis.__ncSaveGuard = prevGuard;
  }
});
