import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import * as config from '../../src/config.js';
import * as progress from '../../src/progress.js';
import { FlightGame } from '../../src/game.js';
import { createSaveStore, encodeBackup, decodeBackup } from '../../src/save-store.js';
import { AdaptiveQuality } from '../../src/adaptive-quality.js';

// Runs the real main.js any number of times against one shared storage, like browser tabs.
// Only the DOM, renderer, audio and input devices are doubles.
export const KEY = 'night-chopper-afterlight-3d-v1';
const main = readFileSync(new URL('../../src/main.js', import.meta.url), 'utf8')
  .replace(/^import[^\n]*\n/gm, '')
  .replace(/import\.meta\.env\.DEV/g, 'false')
  .replace(/\ninit\(\);\s*$/, '\n');

export class Browser {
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
      ({get game(){return game;},get transition(){return transition;},get screen(){return screen;},input,resume,missionComplete,goMenu,importProgress,
        choose(crew){({pilot,aircraft,difficulty}=crew);},get crew(){return {pilot,aircraft,difficulty};},get data(){return saveData();},set screen(name){screen=name;}})`, context);
    return Object.defineProperties(tab, Object.getOwnPropertyDescriptors({
      app, node,
      get reloads() { return reloads; },
      get running() { return frames.length > 0; },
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
