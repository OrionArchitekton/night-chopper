import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import * as config from '../src/config.js';
import * as progress from '../src/progress.js';
import { FlightGame } from '../src/game.js';
import { createSaveStore, encodeBackup, decodeBackup } from '../src/save-store.js';
import { AdaptiveQuality } from '../src/adaptive-quality.js';

// Runs the real main.js twice against one shared storage, like two browser tabs.
// Only the DOM, renderer, audio and input devices are doubles.
const KEY = 'night-chopper-afterlight-3d-v1';
const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8')
  .replace(/^import[^\n]*\n/gm, '')
  .replace(/import\.meta\.env\.DEV/g, 'false')
  .replace(/\ninit\(\);\s*$/, '\n');

class Browser {
  values = new Map();
  tabs = [];
  quota = Infinity;
  read = (key) => this.values.get(key) ?? null;
  saved() { return JSON.parse(this.read(KEY) ?? 'null'); }

  open({ events = true } = {}) {
    const listeners = new Map();
    const nodes = new Map();
    const frames = [];
    const tab = { events, listeners };
    let now = 1000, reloads = 0;
    const element = (id) => ({
      id, dataset: {}, children: [], hidden: id === 'fatal' || id === 'overlay', textContent: '',
      style: { setProperty() {} }, classList: { add() {}, remove() {}, toggle() {} }, handlers: {},
      setAttribute() {}, addEventListener(type, fn) { this.handlers[type] = fn; },
      click() { this.onclick?.(); this.handlers.click?.(); }, focus() {},
      replaceChildren() { this.children = []; }, appendChild(child) { this.children.push(child); },
      querySelectorAll: () => [],
      querySelector(selector) { return selector === 'button' ? this.children[0] : (this.found ??= { textContent: '' }); },
    });
    const node = (id) => nodes.get(id) ?? nodes.set(id, element(id)).get(id);
    const doc = { getElementById: node, createElement: () => element(''), body: element('body'), hidden: false,
      hasFocus: () => true, querySelector: node, querySelectorAll: () => [], addEventListener: (type, fn) => listeners.set(type, fn) };
    const storage = {
      getItem: this.read,
      setItem: (key, value) => {
        if (String(value).length > this.quota) throw new Error('Quota exceeded');
        this.values.set(key, String(value));
        for (const other of this.tabs) if (other !== tab && other.events) other.listeners.get('storage')?.({ key, newValue: String(value) });
      },
    };
    class View { constructor() { this.camera = {}; } update() {} setGame() {} setMenu() {} setQuality() {} aimAt() {} event() {} }
    class Audio {
      setPaused() {} unlock() {} play() {} setMuted() {} setMusicEnabled() {} setAircraft() {}
      setWeather() {} setIntensity() {} setRotor() {} update() {}
    }
    class Input { constructor(canvas, handlers) { this.handlers = handlers; this.mouse = {}; } reset() {} setEnabled(on) { this.enabled = on; } sample() { return {}; } }
    const context = vm.createContext({
      ...config, ...progress, encodeBackup, decodeBackup, FlightGame, FlightView: View, AudioEngine: Audio, FlightInput: Input, AdaptiveQuality,
      matchMedia: () => ({ matches: false }), document: doc, performance: { now: () => now },
      window: { addEventListener: (type, fn) => listeners.set(type, fn) }, location: { reload: () => { reloads++; } },
      requestAnimationFrame: (fn) => frames.push(fn), createSaveStore: () => createSaveStore(() => storage), console,
    });
    this.tabs.push(tab);
    vm.runInContext(main, context, { filename: 'src/main.js' });
    const app = vm.runInContext(`
      buildMissionMenu=()=>{};syncMenu=()=>syncStorageNote();syncControlHints=()=>{};updateHUD=()=>{};init();
      ({get game(){return game;},get transition(){return transition;},get screen(){return screen;},input,resume,missionComplete,goMenu})`, context);
    return Object.defineProperties(tab, Object.getOwnPropertyDescriptors({
      app, node,
      get reloads() { return reloads; },
      get title() { return node('overlay').hidden ? null : node('dialog-title').textContent; },
      get text() { return node('dialog-description').textContent; },
      actions: () => node('dialog-actions').children.map((button) => button.textContent),
      press: (label) => node('dialog-actions').children.find((button) => button.textContent.includes(label)).click(),
      frame(ms = 16) { now += ms; for (const fn of frames.splice(0)) fn(now); },
      hide() { doc.hidden = true; listeners.get('visibilitychange')(); },
      show() { doc.hidden = false; listeners.get('visibilitychange')(); },
      win() { app.game.state = 'complete'; app.missionComplete(); },
      fly() { node('launch').click(); node('dialog-actions').children[0].click(); this.frame(40); assert.equal(app.game.state, 'playing'); },
    }));
  }
}

function assertReloadPrompt(tab, message) {
  assert.equal(tab.title, 'Saving paused', message);
  assert.match(tab.text, /another tab.*reload/i, message);
  assert.deepEqual(tab.actions(), ['RELOAD LATEST SAVE'], message);
  const before = tab.reloads;
  tab.press('RELOAD');
  assert.equal(tab.reloads, before + 1, message);
}

test('a paused flight shows the reload prompt as soon as another tab takes over, and cannot be resumed', () => {
  const browser = new Browser();
  const tabA = browser.open();
  tabA.fly();
  tabA.hide();
  assert.equal(tabA.app.game.state, 'paused');

  const tabB = browser.open();
  tabB.fly();
  tabB.win();
  const newest = browser.read(KEY);
  assert.equal(browser.saved().campaigns['helicopter:rookie'].unlocked, 1);

  tabA.show();
  assertReloadPrompt(tabA, 'the takeover must replace the pause dialog');
  tabA.app.resume();
  tabA.app.input.handlers.onPause();
  tabA.frame(40);
  assert.equal(tabA.app.game.state, 'paused');
  assertReloadPrompt(tabA);
  tabA.hide();
  assert.equal(browser.read(KEY), newest, 'the older tab must not write');
});

test('resume and launch check the ownership themselves when the browser delivered no storage event', () => {
  const browser = new Browser();
  const paused = browser.open({ events: false });
  paused.fly();
  paused.node('pause').click();
  assert.ok(paused.actions().some((label) => label.includes('BACK TO THE SKY')));
  const hangar = browser.open({ events: false });
  const briefing = browser.open({ events: false });
  briefing.node('launch').click();
  assert.equal(briefing.app.game.state, 'briefing');

  const newest = browser.open();
  newest.fly();
  const saved = browser.read(KEY);

  paused.press('BACK TO THE SKY');
  assert.equal(paused.app.game.state, 'paused');
  assertReloadPrompt(paused, 'resume');

  briefing.node('dialog-actions').children[0].click();
  assert.equal(briefing.app.game.state, 'briefing');
  assertReloadPrompt(briefing, 'takeoff');

  hangar.node('launch').click();
  assert.equal(hangar.app.game, null);
  assertReloadPrompt(hangar, 'launch');
  assert.equal(browser.read(KEY), saved);
});

test('a takeover during the debrief shows the reload prompt and stops the automatic takeoff', () => {
  const browser = new Browser();
  const tabA = browser.open();
  tabA.fly();
  tabA.win();
  assert.doesNotMatch(tabA.text, /not saved/i, 'a saved result carries no warning');
  assert.equal(browser.saved().campaigns['helicopter:rookie'].unlocked, 1);
  const finished = tabA.app.game;

  browser.open();
  assertReloadPrompt(tabA);
  tabA.frame(9000);
  assert.equal(tabA.app.game, finished, 'the next level must not start by itself');
});

test('a result that could not be saved says so, for another active tab and for blocked storage', () => {
  const browser = new Browser();
  const tabA = browser.open({ events: false });
  tabA.fly();
  const tabB = browser.open();
  tabB.fly();
  tabB.win();
  const newest = browser.read(KEY);

  tabA.win();
  assert.match(tabA.text, /not saved/i);
  assert.equal(browser.read(KEY), newest);
  tabA.press('FLY LEVEL 2');
  assertReloadPrompt(tabA, 'the next flight must ask for the reload first');

  for (const finish of ['win', 'final', 'defeat']) {
    const full = new Browser();
    const tab = full.open();
    tab.fly();
    full.quota = 10;
    if (finish === 'final') tab.app.game.state = 'victory', tab.app.missionComplete();
    else if (finish === 'defeat') tab.app.game.state = 'defeat', tab.frame();
    else tab.win();
    assert.match(tab.text, /not saved/i, finish);
  }
});

test('a tab that finds a newer save while it starts asks for the reload before the first flight', () => {
  const browser = new Browser();
  const other = browser.open();
  other.fly();
  other.win();
  const newest = browser.read(KEY);
  // The other tab saves once more between this tab's load() and claim().
  let reads = 0;
  const read = browser.read;
  browser.read = (key) => {
    const value = read(key);
    if (key === KEY && ++reads === 1) browser.values.set(KEY, newest.replace('"best":0', '"best":500'));
    return value;
  };
  const tab = browser.open();
  assert.equal(tab.node('storage-note').hidden, false);
  assert.equal(tab.node('storage-note').dataset.state, 'stale');
  tab.node('launch').click();
  assertReloadPrompt(tab);
});
