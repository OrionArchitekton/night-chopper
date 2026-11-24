import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

import { FlightGame } from '../src/game.js';
import * as config from '../src/config.js';
import * as progress from '../src/progress.js';
import * as saveStore from '../src/save-store.js';
import * as adaptiveQuality from '../src/adaptive-quality.js';
import * as flightGuide from '../src/flight-guide.js';
import * as rescueFeedback from '../src/rescue-feedback.js';
import * as missionOverhaul from '../src/mission-overhaul.js';
import * as blackoutRing from '../src/blackout-ring.js';
import * as bossSignatures from '../src/boss-signatures.js';
import * as bossEncounters from '../src/nc27-boss-encounters.js';
import {
  AFTERLIGHT_BLACKOUT_DELAY,
  AFTERLIGHT_PHASES,
  AFTERLIGHT_PYLON_STRIP_RATIO,
  AFTERLIGHT_RESTORED_BLACKOUT,
} from '../src/missions/afterlight-slice.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function makeNode(id = '', tag = 'div') {
  const attrs = new Map();
  const classSet = new Set();
  const listeners = new Map();
  const node = {
    id,
    tagName: tag.toUpperCase(),
    dataset: {},
    style: {
      setProperty(k, v) {
        this[k] = v;
      },
      removeProperty(k) {
        delete this[k];
      },
    },
    hidden: false,
    disabled: false,
    open: true,
    checked: false,
    value: '',
    textContent: '',
    innerHTML: '',
    title: '',
    scrollTop: 0,
    scrollHeight: 100,
    clientHeight: 100,
    tabIndex: 0,
    children: [],
    parentElement: null,
    get firstElementChild() {
      return this.children[0] ?? null;
    },
    get lastElementChild() {
      return this.children[this.children.length - 1] ?? null;
    },
    classList: {
      add(...names) {
        names.forEach((n) => classSet.add(n));
      },
      remove(...names) {
        names.forEach((n) => classSet.delete(n));
      },
      toggle(name, force) {
        if (force === undefined) {
          if (classSet.has(name)) classSet.delete(name);
          else classSet.add(name);
          return classSet.has(name);
        }
        if (force) classSet.add(name);
        else classSet.delete(name);
        return !!force;
      },
      contains(name) {
        return classSet.has(name);
      },
    },
    setAttribute(k, v) {
      attrs.set(String(k), String(v));
      if (k === 'id') node.id = String(v);
    },
    getAttribute(k) {
      return attrs.get(String(k)) ?? null;
    },
    removeAttribute(k) {
      attrs.delete(String(k));
    },
    hasAttribute(k) {
      return attrs.has(String(k));
    },
    append(...items) {
      for (const item of items) {
        if (item && typeof item === 'object') {
          item.parentElement = node;
          node.children.push(item);
        }
      }
    },
    appendChild(item) {
      node.append(item);
      return item;
    },
    replaceChildren(...items) {
      node.children = [];
      node.append(...items);
    },
    focus() {
      if (node._ownerDoc) node._ownerDoc.activeElement = node;
    },
    click() {
      node.onclick?.({ target: node });
      for (const fn of listeners.get('click') || []) fn({ target: node });
    },
    addEventListener(type, fn) {
      const list = listeners.get(type) || [];
      list.push(fn);
      listeners.set(type, list);
    },
    removeEventListener(type, fn) {
      const list = listeners.get(type) || [];
      const idx = list.indexOf(fn);
      if (idx >= 0) list.splice(idx, 1);
    },
    querySelector() {
      return null;
    },
    querySelectorAll() {
      return [];
    },
    remove() {},
    getContext() {
      return null;
    },
  };
  return node;
}

function createMainHarness({ savedState = null, search = '', deferTimers = true } = {}) {
  const mainPath = path.join(ROOT, 'src/main.js');
  const source = fs
    .readFileSync(mainPath, 'utf8')
    .replace(/^(import .*\n)+/m, '')
    .replace(/\bimport\.meta\.env\.DEV\b/g, 'false');

  const elements = new Map();
  const storageMap = new Map();
  if (savedState) {
    const shaped = {
      unlocked: 0,
      records: {},
      campaigns: { 'helicopter:rookie': { unlocked: 0, records: {}, loadouts: {} } },
      ...savedState,
    };
    storageMap.set('night-chopper-afterlight-3d-v1', JSON.stringify(shaped));
  }

  const getOrMake = (id) => {
    if (!elements.has(id)) {
      const n = makeNode(id);
      n._ownerDoc = documentMock;
      elements.set(id, n);
    }
    return elements.get(id);
  };

  const documentMock = {
    hidden: false,
    activeElement: null,
    fullscreenElement: null,
    body: makeNode('body', 'body'),
    documentElement: makeNode('html', 'html'),
    getElementById(id) {
      return getOrMake(id);
    },
    createElement(tag) {
      const n = makeNode('', tag);
      n._ownerDoc = documentMock;
      return n;
    },
    querySelector() {
      return null;
    },
    querySelectorAll() {
      return [];
    },
    addEventListener() {},
  };

  const buttonSets = {
    pilot: ['niko', 'kyrie'],
    aircraft: ['helicopter', 'airplane'],
    difficulty: ['rookie', 'pilot', 'ace'],
    mod: ['standard', 'heavy_winch'],
    risk: ['none', 'blackout_comms'],
    mode: ['campaign', 'endless', 'daily'],
    preset: ['0', '1', '2'],
    livery: ['stock', 'ace'],
    mission: ['0', '1', '2', '3', '4'],
  };

  const menuNode = getOrMake('menu');
  menuNode.querySelectorAll = (sel) => {
    const m = /button\[data-([a-z]+)\]/i.exec(sel);
    if (!m) return [];
    const key = m[1];
    return (buttonSets[key] || []).map((val) => {
      const btn = makeNode('', 'button');
      btn.dataset[key] = val;
      if (key === 'mission') {
        const stateNode = makeNode('', 'i');
        btn.querySelector = (s) => (s === '.mission-state' ? stateNode : null);
      }
      return btn;
    });
  };
  getOrMake('livery-row').querySelectorAll = menuNode.querySelectorAll;
  const stickNode = getOrMake('touch-stick');
  stickNode.children.push(makeNode('', 'div'), makeNode('', 'span'));

  const targetBearingWrap = makeNode('target-bearing-wrap');
  const bearingKind = getOrMake('bearing-kind');
  targetBearingWrap.append(bearingKind);

  const cabinStatus = getOrMake('cabin-status');
  const cabinValue = getOrMake('cabin-value');
  const chainBadge = getOrMake('chain-badge');
  cabinStatus.append(cabinValue, chainBadge);

  const worldLabels = getOrMake('world-labels');
  worldLabels.querySelector = () => null;
  getOrMake('damage-arcs').querySelector = () => null;

  const dialogContent = getOrMake('dialog-content');
  const dialogActions = getOrMake('dialog-actions');
  dialogContent.querySelectorAll = () => [];
  dialogActions.querySelector = () => dialogActions.children[0] ?? null;

  const viewsConstructed = [];
  const audioCalls = {
    busVolumes: [],
    plays: [],
  };
  let now = 100;
  const rafQueue = [];
  const timerQueue = [];

  class MockView {
    constructor(canvas, cfg) {
      this.canvas = canvas;
      this.settings = cfg;
      this.compatibility = false;
      this.width = 1280;
      this.height = 720;
      this.camera = { position: { x: 0, y: 18, z: 30 }, matrixWorld: { elements: new Float32Array(16) } };
      this.updateCalls = [];
      this.renderCalls = [];
      this.blackouts = [];
      this.events = [];
      viewsConstructed.push(this);
    }
    setQuality() {}
    setMenu() {}
    setPilot() {}
    setGame(g) {
      this.game = g;
    }
    setVisor() {}
    setUpgrades() {}
    setHighEffectsReviewMode() {}
    setAcousticTelemetry() {}
    setGridBlackout(level) {
      this.blackouts.push(level);
    }
    aimAt() {
      return null;
    }
    updateTargetLock() {}
    updateSalvoLocks() {}
    event(e) {
      this.events.push(e);
    }
    update(dt, t) {
      this.updateCalls.push({ dt, t });
    }
    render(dt, t) {
      this.renderCalls.push({ dt, t });
    }
    prepareGraphicsRecovery() {
      return true;
    }
    restoreGraphics() {
      return true;
    }
  }

  class MockInput {
    constructor() {
      this.coarse = false;
      this.mouse = { active: false, x: 0, y: 0 };
    }
    setEnabled() {}
    reset() {}
    sample() {
      return {};
    }
  }

  class MockAudio {
    constructor() {
      this._busVolumes = { master: 1, music: 1, sfx: 1, ambience: 1 };
    }
    unlock() {
      return Promise.resolve(true);
    }
    setMuted() {}
    setMusicEnabled() {}
    setPaused() {}
    setAircraft() {}
    setBiome() {}
    setBossActive() {}
    setBossPhase() {}
    setOverdrive() {}
    setHotExfil() {}
    setThreat() {}
    setIntensity() {}
    setRotor() {}
    setWeather() {}
    setWeatherFront() {}
    update() {}
    getTelemetry() {
      return null;
    }
    setBusVolumes(vols) {
      Object.assign(this._busVolumes, vols);
      audioCalls.busVolumes.push({ ...this._busVolumes });
      return { ...this._busVolumes };
    }
    getBusVolumes() {
      return { ...this._busVolumes };
    }
    play(name, opts) {
      audioCalls.plays.push({ name, opts });
    }
  }

  const localStorageMock = {
    getItem(k) {
      return storageMap.has(k) ? storageMap.get(k) : null;
    },
    setItem(k, v) {
      storageMap.set(k, String(v));
    },
    removeItem(k) {
      storageMap.delete(k);
    },
  };

  const sandbox = {
    ...config,
    ...progress,
    ...saveStore,
    ...adaptiveQuality,
    ...flightGuide,
    ...rescueFeedback,
    ...missionOverhaul,
    ...blackoutRing,
    ...bossSignatures,
    ...bossEncounters,
    FlightGame,
    createSaveStore: () => saveStore.createSaveStore(() => localStorageMock),
    FlightView: MockView,
    FlightInput: MockInput,
    AudioEngine: MockAudio,
    URLSearchParams,
    document: documentMock,
    localStorage: localStorageMock,
    location: { search },
    performance: { now: () => now },
    matchMedia: () => ({ matches: false }),
    addEventListener() {},
    removeEventListener() {},
    requestAnimationFrame: (fn) => {
      rafQueue.push(fn);
      return rafQueue.length;
    },
    URL: { createObjectURL: () => 'blob:mock', revokeObjectURL: () => {} },
    Blob: class {},
    console,
    Math,
    Number,
    String,
    Boolean,
    Array,
    Object,
    Set,
    Map,
    WeakSet,
    Promise,
    Error,
  };
  if (deferTimers) {
    sandbox.setTimeout = (fn) => {
      timerQueue.push(fn);
      return timerQueue.length;
    };
    sandbox.clearTimeout = () => {};
  }
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;

  const context = vm.createContext(sandbox);
  vm.runInContext(
    `${source}\nglobalThis.__app = { init, frame, handleEvents, updateHUD, showSettings, startMission, readSettings, saveData, get view(){return view;}, get game(){return game;}, set game(v){game=v;}, get settings(){return settings;}, get screen(){return screen;}, get pendingLaunch(){return pendingLaunch;} };`,
    context
  );

  return {
    app: context.__app,
    elements,
    storageMap,
    viewsConstructed,
    audioCalls,
    rafQueue,
    timerQueue,
    advanceNow(ms) {
      now += ms;
      return now;
    },
    flushDeferredViewInit() {
      let guard = 0;
      while ((rafQueue.length || timerQueue.length) && viewsConstructed.length === 0 && guard++ < 10) {
        const rafBatch = rafQueue.splice(0, rafQueue.length);
        for (const fn of rafBatch) {
          if (viewsConstructed.length === 0) fn(now);
        }
        const timerBatch = timerQueue.splice(0, timerQueue.length);
        for (const fn of timerBatch) {
          if (viewsConstructed.length === 0) fn();
        }
      }
    },
  };
}

test('Stage 3 Afterlight grid blackout vertical slice transitions power_on -> grid_blackout -> tactical choices -> blackout_boss', () => {
  const game = new FlightGame({ stage: 2, aircraft: 'helicopter', missionOverhaul: true, hotExtraction: true });
  game.start();
  assert.equal(game.mission.mapKind, 'islands');
  assert.ok(game.afterlightSlice?.active);
  assert.equal(game.afterlightSlice.phase, AFTERLIGHT_PHASES.POWER_ON);
  assert.equal(game.blackoutLevel, 0);
  assert.equal(game.gridBlackout, 0);
  assert.ok((game.searchlights || []).length > 0);
  assert.ok(game.searchlights.every((l) => l.radarLinked && l.powered));

  // Trigger blackout via first shelter rescue.
  game.rescues[0].status = 'aboard';
  game.rescues[0].remainingEvacuees = 0;
  game.cargo = 1;
  game.tick(1 / 60, {});
  assert.equal(game.afterlightSlice.phase, AFTERLIGHT_PHASES.GRID_BLACKOUT);
  const eventsAfterFirstRescue = game.drainEvents();
  assert.ok(
    eventsAfterFirstRescue.some((e) => e.type === 'blackoutSurge'),
    'expected blackoutSurge event after first shelter rescue'
  );
  assert.ok(game.blackoutLevel > 0);

  // Ramp cleanly up to 1.0.
  for (let i = 0; i < 90; i++) game.tick(1 / 60, {});
  assert.equal(game.blackoutLevel, 1);
  assert.ok(
    game.searchlights.every((l) => l.rangeBoost > 1),
    'expected radar-linked searchlights to boost range while radar is alive'
  );

  // Timer path at 18s on a fresh sortie with no rescues yet.
  const timerGame = new FlightGame({ stage: 2, aircraft: 'helicopter', missionOverhaul: true });
  timerGame.start();
  timerGame.time = AFTERLIGHT_BLACKOUT_DELAY + 0.05;
  timerGame.tick(1 / 60, {});
  assert.equal(timerGame.afterlightSlice.phase, AFTERLIGHT_PHASES.GRID_BLACKOUT);
  assert.ok(timerGame.drainEvents().some((e) => e.type === 'blackoutSurge'));

  // Tactical choice 1: destroy radar -> radar-linked searchlights power down.
  const radar = game.destructibles.find((d) => !d.dead && d.kind === 'radar');
  assert.ok(radar, 'expected radar destructible in Stage 3');
  game.detonateDestructible(radar, { playerOwned: true });
  game.tick(1 / 60, {});
  assert.equal(game.afterlightSlice.searchlightsSuppressed, true);
  assert.ok(game.searchlights.filter((l) => l.radarLinked).every((l) => l.powered === false));

  // Tactical choice 2: Stealth Lifeboat forward vessel off-grid.
  const vessel = game.afterlightSlice.forwardVessel;
  assert.ok(vessel);
  game.player.x = vessel.x;
  game.player.z = vessel.z;
  game.player.y = 12;
  game.tick(1 / 60, {});
  assert.equal(game.afterlightSlice.lifeboatReached, true);
  assert.ok(game.afterlightSlice.tacticalChoicesCompleted.includes('stealth_lifeboat'));
  assert.ok(game.drainEvents().some((e) => e.type === 'afterlightLifeboat'));

  // Tactical choice 3: Restore power capacitor -> drops blackoutLevel to 0.2 & strips boss hardpoints/pylons by 35%.
  const boss = game.spawnEnemy(0, -35, 'boss');
  const fullEmitterHp = boss.hardpoints[0].hp;
  const pylon = game.spawnEnemy(10, -35, 'pylon');
  const fullPylonHp = pylon.hp;

  const restored = game.restorePowerCapacitor('test');
  assert.equal(restored, true);
  assert.equal(game.blackoutLevel, AFTERLIGHT_RESTORED_BLACKOUT);
  assert.equal(game.gridBlackout, AFTERLIGHT_RESTORED_BLACKOUT);
  assert.ok(game.afterlightSlice.tacticalChoicesCompleted.includes('capacitor_restored'));
  assert.equal(boss.hardpoints[0].hp, Math.max(1, Math.round(fullEmitterHp * (1 - AFTERLIGHT_PYLON_STRIP_RATIO))));
  assert.equal(pylon.hp, Math.max(1, Math.round(fullPylonHp * (1 - AFTERLIGHT_PYLON_STRIP_RATIO))));
  assert.ok(game.drainEvents().some((e) => e.type === 'afterlightPowerRestored'));

  // Advancing tick promotes slice to blackout_boss phase.
  game.tick(1 / 60, {});
  assert.equal(game.afterlightSlice.phase, AFTERLIGHT_PHASES.BLACKOUT_BOSS);
  assert.ok(game.drainEvents().some((e) => e.type === 'afterlightPhase'));

  // Substation destruction path weakens Blackout's pylons/hardpoints when destroyed before boss spawns.
  const destroyPath = new FlightGame({ stage: 2, aircraft: 'helicopter', missionOverhaul: true });
  let cap = destroyPath.destructibles.find((d) => !d.dead && d.kind === 'capacitor');
  if (!cap) {
    cap = { id: 9999, kind: 'capacitor', x: 20, y: 17.5, z: -20, r: 2.6, hp: 20, maxHp: 20, dead: false };
    destroyPath.destructibles.push(cap);
  }
  destroyPath.detonateDestructible(cap, { playerOwned: true });
  assert.equal(destroyPath.afterlightSlice.substationDestroyed, true);
  assert.ok(destroyPath.afterlightSlice.tacticalChoicesCompleted.includes('substation_destroyed'));
  assert.equal(destroyPath.capacitorWeakenedBoss, true);
  const weakenedBoss = destroyPath.spawnEnemy(0, -35, 'boss');
  const baseline = new FlightGame({ stage: 2, aircraft: 'helicopter', missionOverhaul: true }).spawnEnemy(0, -35, 'boss');
  assert.ok(weakenedBoss.hardpoints[0].hp < baseline.hardpoints[0].hp);
});

test('Deferred 3D Hangar boot shows interactive #menu before FlightView construction and handles early #launch cleanly', () => {
  const harness = createMainHarness({ deferTimers: true });
  const { app, elements, viewsConstructed, rafQueue } = harness;

  assert.equal(viewsConstructed.length, 0, 'FlightView must not construct before deferred callback runs');
  assert.equal(elements.get('loading').hidden, true);
  assert.equal(elements.get('menu').hidden, false);
  assert.equal(elements.get('deck-readiness').dataset.ready, 'preparing');

  // Early #launch click before background 3D view init completes must not throw or freeze.
  app.startMission();
  assert.ok(app.pendingLaunch, 'expected early launch to queue smoothly');
  assert.equal(elements.get('deck-readiness').dataset.ready, 'loading');
  assert.equal(viewsConstructed.length, 0);

  // Flush queued timers/rAF -> builds FlightView once and automatically launches queued mission.
  assert.ok(rafQueue.length > 0);
  harness.flushDeferredViewInit();
  assert.equal(viewsConstructed.length, 1);
  assert.equal(app.pendingLaunch, null);
  assert.equal(elements.get('deck-readiness').dataset.ready, 'ready');
  assert.equal(elements.get('menu').hidden, true);
  assert.equal(elements.get('hud').hidden, false);
  assert.ok(app.game);
});

test('#cabin-status stays visible in Campaign even when missionOverhaul is false, hides in Endless, and shows chain badge', () => {
  const harness = createMainHarness({ deferTimers: false });
  const { app, elements } = harness;

  app.game = new FlightGame({ stage: 0, missionOverhaul: false, endless: false, cabinCapacity: 2 });
  app.updateHUD();
  assert.equal(elements.get('cabin-status').hidden, false);
  assert.equal(elements.get('cabin-value').textContent, '0/2');
  assert.equal(elements.get('chain-badge').textContent, '1.0x');

  app.game.cargo = 2;
  if (app.game.sarState) app.game.sarState.chainMultiplier = 2.5;
  app.updateHUD();
  assert.equal(elements.get('cabin-status').dataset.full, 'true');
  assert.equal(elements.get('chain-badge').textContent, '2.5x');
  assert.equal(elements.get('chain-badge').dataset.chainHigh, 'true');

  app.game = new FlightGame({ stage: 0, missionOverhaul: true, endless: true });
  app.updateHUD();
  assert.equal(elements.get('cabin-status').hidden, true);
});

test('Settings exposes 4 independent volume sliders, legacy volume migration, and Smart Altitude Assist persistence', () => {
  // Backward-compatible readSettings({}) preserves exact 6 enumerable keys for save-integration.
  const emptyHarness = createMainHarness({ deferTimers: false });
  assert.deepEqual(Object.assign({}, emptyHarness.app.readSettings({})), {
    muted: false,
    music: true,
    quality: 'auto',
    reduceMotion: false,
    camera: 'mission',
    coach: true,
  });
  assert.equal(emptyHarness.app.readSettings({}).smartAltitude, true);
  assert.deepEqual(Object.assign({}, emptyHarness.app.readSettings({}).volumes), {
    master: 1,
    music: 1,
    sfx: 1,
    ambience: 1,
  });

  // Legacy numeric volume migrates cleanly to volumes.master.
  const legacyParsed = emptyHarness.app.readSettings({ volume: 0.45 });
  assert.equal(legacyParsed.volumes.master, 0.45);

  // Interactive settings sliders + Smart Altitude checkbox update live state and persist.
  const { app, elements, audioCalls, storageMap } = emptyHarness;
  app.showSettings(false);
  const dialogHtml = elements.get('dialog-content').innerHTML;
  assert.match(dialogHtml, /id="setting-vol-master"/);
  assert.match(dialogHtml, /id="setting-vol-music"/);
  assert.match(dialogHtml, /id="setting-vol-sfx"/);
  assert.match(dialogHtml, /id="setting-vol-ambience"/);
  assert.match(dialogHtml, /id="setting-smart-altitude"/);

  const sfxSlider = elements.get('setting-vol-sfx');
  sfxSlider.value = '55';
  sfxSlider.oninput();
  assert.equal(elements.get('setting-vol-sfx-val').textContent, '55%');
  assert.equal(audioCalls.busVolumes.at(-1).sfx, 0.55);

  const smartToggle = elements.get('setting-smart-altitude');
  smartToggle.checked = false;
  smartToggle.onchange({ target: smartToggle });
  assert.equal(app.settings.smartAltitude, false);
  const liveSaved = JSON.parse(storageMap.get('night-chopper-afterlight-3d-v1'));
  assert.equal(liveSaved.settings.volumes.sfx, 0.55);
  assert.equal(liveSaved.settings.smartAltitude, false);

  // Simulate reloading a fresh session with saved bus volumes and smartAltitude.
  const reloadHarness = createMainHarness({
    deferTimers: false,
    savedState: {
      settings: {
        muted: false,
        music: true,
        quality: 'auto',
        reduceMotion: false,
        camera: 'mission',
        coach: true,
        volumes: { master: 0.8, music: 0.4, sfx: 0.7, ambience: 0.35 },
        smartAltitude: false,
      },
    },
  });
  assert.deepEqual(reloadHarness.audioCalls.busVolumes.at(-1), {
    master: 0.8,
    music: 0.4,
    sfx: 0.7,
    ambience: 0.35,
  });
  assert.equal(reloadHarness.app.settings.smartAltitude, false);
  reloadHarness.app.startMission();
  assert.equal(reloadHarness.app.game.smartAltitude, false);
  const persisted = JSON.parse(reloadHarness.storageMap.get('night-chopper-afterlight-3d-v1'));
  assert.equal(persisted.settings.smartAltitude, false);
  assert.deepEqual(persisted.settings.volumes, { master: 0.8, music: 0.4, sfx: 0.7, ambience: 0.35 });
  assert.ok(audioCalls);
});

test('42ms hitstop visual freeze holds game.tick briefly without catch-up and respects reduceMotion', () => {
  const harness = createMainHarness({ deferTimers: false });
  const { app } = harness;
  const game = new FlightGame({ stage: 2, aircraft: 'helicopter', missionOverhaul: true });
  game.state = 'playing';
  game.hitstopTimer = 0.06;
  app.game = game;

  let ticks = 0;
  const origTick = game.tick.bind(game);
  game.tick = (...args) => {
    ticks += 1;
    return origTick(...args);
  };

  // Prime lastFrame baseline without hitstop, then set hitstopTimer for exact 16ms steps.
  game.hitstopTimer = 0;
  app.frame(harness.advanceNow(16));
  ticks = 0;
  app.view.renderCalls.length = 0;
  game.hitstopTimer = 0.06;

  // Frame 1 & 2 (16ms each = 32ms <= 42ms): hold simulation step, apply camera tremor + render().
  const startCamX = app.view.camera.position.x;
  app.frame(harness.advanceNow(16));
  assert.equal(ticks, 0, 'tick must pause during hitstop window');
  assert.equal(app.view.renderCalls.length, 1);

  app.frame(harness.advanceNow(16));
  assert.equal(ticks, 0, 'tick must stay paused through 32ms of hitstop');
  assert.equal(app.view.renderCalls.length, 2);

  // Advance past 42ms cap -> hitstop ends and resumes single non-replayed 1/60s tick step (>= 16.67ms).
  app.frame(harness.advanceNow(16));
  assert.equal(ticks, 0, 'remainder to reach 42ms finishes hitstop freeze cleanly');
  app.frame(harness.advanceNow(17));
  assert.equal(ticks, 1, 'normal single-frame tick resumes with no catch-up replay');
  assert.ok(app.view.blackouts.length >= 1, 'blackout level passes to view every frame');
  assert.ok(Number.isFinite(startCamX));

  // With reduceMotion enabled, hitstop pause + camera tremor are bypassed completely.
  const rmGame = new FlightGame({ stage: 2, aircraft: 'helicopter', reduceMotion: true });
  rmGame.state = 'playing';
  rmGame.hitstopTimer = 0.06;
  let rmTicks = 0;
  rmGame.tick = () => {
    rmTicks += 1;
  };
  app.settings.reduceMotion = true;
  app.game = rmGame;
  const camBefore = app.view.camera.position.x;
  app.frame(harness.advanceNow(20));
  assert.equal(rmTicks, 1, 'reduceMotion skips hitstop hold');
  assert.equal(app.view.camera.position.x, camBefore, 'reduceMotion applies zero camera tremor');
});

test('HTML & CSS define 4-cluster HUD, colorblind shapes, compact 1280x720 hangar, and 4-zone >=44px mobile touch ergonomics', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const hangarCss = fs.readFileSync(path.join(ROOT, 'src/hangar.css'), 'utf8');
  const hudCss = fs.readFileSync(path.join(ROOT, 'src/flight-hud.css'), 'utf8');
  const mobileCss = fs.readFileSync(path.join(ROOT, 'src/mobile-polish.css'), 'utf8');

  // Preserved tested IDs & structure.
  for (const id of [
    'menu',
    'hud',
    'launch',
    'rescue-strip',
    'cabin-status',
    'cabin-value',
    'chain-badge',
    'overlay',
    'dialog-content',
    'touch-controls',
    'touch-stick',
    'touch-climb',
    'touch-descend',
    'touch-fire',
    'touch-rocket',
    'touch-boost',
    'touch-flare',
    'touch-shield',
    'touch-wingmateCmd',
    'world-labels',
    'target-pointer',
    'threat-pointer',
    'gpws-alert',
    'deck-readiness',
  ]) {
    assert.ok(html.includes(`id="${id}"`), `expected id="${id}" in index.html`);
  }

  // Adjacent sibling rule and pointer child order preserved for view.js.
  assert.match(html, /<div id="world-labels"[^>]*><\/div>\s*<div id="target-pointer"/);
  assert.match(html, /<div id="target-pointer"[^>]*><span>/);
  assert.match(html, /<div id="threat-pointer"[^>]*><span>/);

  // 4 HUD clusters and all 4 colorblind shape encodings (circle, diamond, square, triangle).
  assert.match(html, /id="hud"[^>]*data-clusters="4"/);
  for (const shape of ['circle', 'diamond', 'square', 'triangle']) {
    assert.match(html, new RegExp(`data-shape="${shape}"`), `expected colorblind data-shape="${shape}"`);
  }
  assert.match(hudCss, /#hud\[data-clusters="4"\]/);
  assert.match(hudCss, /#hud \.cb-shape/);

  // Compact 1280x720 desktop hangar breakpoint keeps #launch and mission strip above fold.
  assert.match(hangarCss, /@media\s*\(min-width:\s*761px\)\s*and\s*\(max-height:\s*780px\)/);
  assert.match(hangarCss, /#menu #launch\s*\{\s*min-height:\s*44px/);
  assert.match(hangarCss, /#menu \.deck-readiness/);

  // 4-zone touch ergonomics & >=44px hit targets without breaking portrait/landscape.
  assert.match(html, /id="touch-controls"[^>]*data-touch-zones="4"/);
  for (const zone of ['stick', 'altitude', 'tactical', 'primary']) {
    assert.match(html, new RegExp(`data-touch-zone="${zone}"`));
  }
  assert.match(mobileCss, /min-width:\s*44px;\s*min-height:\s*44px/);
  assert.match(hudCss, /min-width:\s*44px;\s*min-height:\s*44px/);
});

test('Stage 3 blackout audio hook dispatches audio.play("blackoutSurge") from main.js', () => {
  const harness = createMainHarness({ deferTimers: false });
  const { app, audioCalls } = harness;
  const game = new FlightGame({ stage: 2, aircraft: 'helicopter', missionOverhaul: true });
  game.start();
  game.rescues[0].status = 'aboard';
  game.rescues[0].remainingEvacuees = 0;
  game.cargo = 1;
  game.tick(1 / 60, {});
  app.game = game;
  app.handleEvents();
  assert.ok(audioCalls.plays.some((p) => p.name === 'blackoutSurge'));
});
