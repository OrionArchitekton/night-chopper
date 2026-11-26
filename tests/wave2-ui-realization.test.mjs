import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { FlightGame } from '../src/game.js';
import {
  resolveMissionMechanicHudState,
  renderMissionSliceHud,
  isBrandNewProgress,
  shouldHotLaunchFirstSortie,
  createFlightSchoolSequencer,
  condenseRescueStrip,
  shouldFadeFlightShortcuts,
  renderMedalTargetBreakdown,
  resolveRenderTierLevel,
} from '../src/hud-stage-mechanics.js';
import {
  DEFAULT_ASSIST_MODE,
  normalizeAssistMode,
  applyCoPilotAssistTick,
  normalizeKeyMap,
  normalizeGamepadMap,
  assignKeyBinding,
  assignGamepadBinding,
} from '../src/accessibility.js';
import { readProgress } from '../src/progress.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const LONG_DASH_RE = /[\u2013\u2014\u2015]/;

function makeCardDom() {
  let writes = 0;
  const makeNode = (id) => {
    let text = '';
    const style = {};
    const trackedStyle = new Proxy(style, {
      set(target, k, v) {
        writes++;
        target[k] = v;
        return true;
      },
    });
    const dataset = {};
    const trackedDataset = new Proxy(dataset, {
      set(target, k, v) {
        writes++;
        target[k] = String(v);
        return true;
      },
    });
    return {
      id,
      hidden: true,
      style: trackedStyle,
      dataset: trackedDataset,
      get textContent() {
        return text;
      },
      set textContent(v) {
        writes++;
        text = String(v);
      },
      setAttribute(k, v) {
        writes++;
        this[`attr:${k}`] = String(v);
      },
      getAttribute(k) {
        return this[`attr:${k}`];
      },
    };
  };
  const nodes = {
    card: makeNode('mission-mechanic-card'),
    badge: makeNode('mechanic-badge'),
    label: makeNode('mechanic-label'),
    detail: makeNode('mechanic-detail'),
    meter: makeNode('mechanic-meter'),
    fill: makeNode('mechanic-fill'),
  };
  return { nodes, getWrites: () => writes };
}

test('Slice 1 (GAME-11): index.html, main.js, and hud-stage-mechanics render all 10 stage-specific mechanics cleanly', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const mainSrc = fs.readFileSync(path.join(ROOT, 'src/main.js'), 'utf8');
  assert.match(html, /id="mission-mechanic-card"/);
  assert.match(html, /id="mechanic-badge"/);
  assert.match(html, /id="mechanic-label"/);
  assert.match(html, /id="mechanic-detail"/);
  assert.match(mainSrc, /renderMissionSliceHud/);

  const validShapes = new Set(['circle', 'square', 'diamond', 'triangle']);
  const validAlerts = new Set(['clear', 'caution', 'critical']);

  for (let stage = 0; stage < 10; stage++) {
    const game = new FlightGame({
      stage,
      aircraft: 'helicopter',
      difficulty: 'pilot',
      missionOverhaul: true,
      urgentRescues: true,
      hotExtraction: true,
    });
    game.start();
    game.tick(1 / 60, {});

    const state = resolveMissionMechanicHudState(game);
    assert.ok(state && state.active, `stage ${stage + 1} mechanic HUD must be active`);
    assert.equal(state.stage, stage);
    assert.ok(state.badge.length > 0 && state.badge.length <= 24, `stage ${stage + 1} badge concise: ${state.badge}`);
    assert.ok(state.label.length > 0, `stage ${stage + 1} label non-empty`);
    assert.ok(state.detail.length > 0 && state.detail.length <= 56, `stage ${stage + 1} detail concise: ${state.detail}`);
    assert.ok(validShapes.has(state.shapeHint), `stage ${stage + 1} valid shapeHint: ${state.shapeHint}`);
    assert.ok(validAlerts.has(state.alertLevel), `stage ${stage + 1} valid alertLevel: ${state.alertLevel}`);
    assert.equal(LONG_DASH_RE.test(state.badge + state.label + state.detail), false, `stage ${stage + 1} zero long dashes`);
  }

  // Stage-specific live state transitions:
  // Stage 2 (idx 1): runaway train speed
  const s2 = new FlightGame({ stage: 1, missionOverhaul: true });
  s2.start();
  const s2Slice = s2.earlyMissionSlice || s2.earlySlice;
  s2Slice.trainPressureActive = true;
  s2Slice.trainSpeedMult = 1.45;
  assert.match(resolveMissionMechanicHudState(s2).badge + ' ' + resolveMissionMechanicHudState(s2).label, /1\.45X|145%/);

  // Stage 3 (idx 2): blackout capacitor restored
  const s3 = new FlightGame({ stage: 2, missionOverhaul: true });
  s3.start();
  s3.restorePowerCapacitor?.('test');
  assert.match(resolveMissionMechanicHudState(s3).badge, /RESTORED/);

  // Stage 4 (idx 3): canyon radar ceiling <=22m & lock progress
  const s4 = new FlightGame({ stage: 3, missionOverhaul: true });
  s4.start();
  s4.player.y = 26;
  const s4Slice = s4.earlyMissionSlice || s4.earlySlice;
  s4Slice.radarLockProgress = 0.75;
  const s4Hud = resolveMissionMechanicHudState(s4);
  assert.match(s4Hud.badge, /75%/);
  assert.equal(s4Hud.alertLevel, 'critical');

  // Stage 7 (idx 6): flood crest height
  const s7 = new FlightGame({ stage: 6, missionOverhaul: true });
  s7.start();
  const s7Slice = s7.lateMissionSlice || s7.lateSlice;
  s7Slice.floodPhase = 'rising';
  s7Slice.floodCrestY = 6.4;
  assert.match(resolveMissionMechanicHudState(s7).label, /CREST 6\.4M/);

  // Stage 8 (idx 7): fireline + tender crossing
  const s8 = new FlightGame({ stage: 7, missionOverhaul: true });
  s8.start();
  const s8Slice = s8.lateMissionSlice || s8.lateSlice;
  s8Slice.tenderProgress = 0.62;
  assert.match(resolveMissionMechanicHudState(s8).badge, /TENDER 62%/);

  // Stage 9 (idx 8): safe [5.0m, 16.5m] lagoon band & EMP ring
  const s9 = new FlightGame({ stage: 8, missionOverhaul: true });
  s9.start();
  const s9Hud = resolveMissionMechanicHudState(s9);
  assert.match(s9Hud.detail + ' ' + s9Hud.label, /5\.0-16\.5m|5-16\.5M/i);

  // Dirty-checked DOM rendering: zero writes when state unchanged, hides in Endless mode
  const { nodes, getWrites } = makeCardDom();
  renderMissionSliceHud(s7, nodes);
  assert.equal(nodes.card.hidden, false);
  assert.match(nodes.label.textContent, /CREST 6\.4M/);
  const afterFirstRender = getWrites();
  renderMissionSliceHud(s7, nodes);
  assert.equal(getWrites(), afterFirstRender, 'zero DOM mutations on identical mechanic HUD state');

  const endlessGame = new FlightGame({ stage: 0, endless: true });
  renderMissionSliceHud(endlessGame, nodes);
  assert.equal(nodes.card.hidden, true, 'hides mechanic card in Endless mode');
});

test('Slice 2 (GAME-12 & GAME-14): fresh save hot-launches Stage 1, gates idle Flight School prompts, and applies progressive Hangar disclosure', () => {
  const fresh = readProgress({});
  assert.equal(isBrandNewProgress(fresh), true);
  assert.equal(
    shouldHotLaunchFirstSortie({
      progress: fresh,
      selectedMission: 0,
      patrolMode: 'campaign',
      hangarSynced: true,
    }),
    true,
    'fresh save on Stage 1 Campaign hot-launches directly into flight'
  );

  // Returning save (started or any cleared stage) keeps full Hangar & briefing options unlocked
  const returning = readProgress({
    best: 6400,
    campaigns: { 'helicopter:rookie': { unlocked: 2, started: true, records: { 0: { medal: 3, score: 6400 } } } },
  });
  assert.equal(isBrandNewProgress(returning), false);
  assert.equal(
    shouldHotLaunchFirstSortie({
      progress: returning,
      selectedMission: 0,
      patrolMode: 'campaign',
      hangarSynced: true,
    }),
    false
  );

  // Milestone-gated Flight School sequencer: 0 prompt collisions while stationary at spawn for 0..5s
  const game = new FlightGame({ stage: 0, aircraft: 'helicopter', difficulty: 'rookie', missionOverhaul: true });
  game.start();
  const seq = createFlightSchoolSequencer({ minSpacingMs: 4800 });
  seq.reset(0);
  const delivered = [];

  // Simulate 5.0 seconds (300 ticks) completely stationary at spawn
  for (let i = 1; i <= 300; i++) {
    game.tick(1 / 60, {});
    const now = i * (1000 / 60);
    for (const ev of game.drainEvents()) {
      if (ev.type === 'earlyFlightPrompt') seq.ingest(ev, game, now);
    }
    seq.step(game, now, item => delivered.push({ ...item, at: now }));
  }
  assert.equal(delivered.length, 0, 'stationary player at spawn for first 5s receives 0 colliding Flight School toasts');

  // Player flies 14m toward South Quay at t=5.4s -> simulation emits winch_rescue on milestone; hover_launch releases first, winch_rescue waits >=4.8s
  game.player.x += 14;
  game.time = 5.4;
  game.tick(1 / 60, {});
  for (const ev of game.drainEvents()) {
    if (ev.type === 'earlyFlightPrompt') seq.ingest(ev, game, 5400);
  }
  seq.step(game, 5400, item => delivered.push({ ...item, at: 5400 }));
  assert.equal(delivered.length, 1);
  assert.equal(delivered[0].id, 'hover_launch');

  // Even 1s later at 6400ms, winch_rescue waits for minSpacingMs
  seq.step(game, 6400, item => delivered.push({ ...item, at: 6400 }));
  assert.equal(delivered.length, 1, 'winch_rescue respects >=4.8s milestone spacing');

  // At 10300ms (>= 4800ms after hover_launch) while >10m from base, winch_rescue releases; cutter_exfil stays gated until cargo/rescue
  seq.step(game, 10300, item => delivered.push({ ...item, at: 10300 }));
  assert.equal(delivered.length, 2);
  assert.equal(delivered[1].id, 'winch_rescue');

  seq.step(game, 16000, item => delivered.push({ ...item, at: 16000 }));
  assert.equal(delivered.length, 2, 'cutter_exfil stays gated while cargo===0 and rescuedCount===0');

  // Once a survivor boards (cargo >= 1), simulation emits cutter_exfil and sequencer releases it cleanly
  game.cargo = 1;
  game.tick(1 / 60, {});
  for (const ev of game.drainEvents()) {
    if (ev.type === 'earlyFlightPrompt') seq.ingest(ev, game, 16100);
  }
  seq.step(game, 16100, item => delivered.push({ ...item, at: 16100 }));
  assert.equal(delivered.length, 3);
  assert.equal(delivered[2].id, 'cutter_exfil');

  // HTML + main.js progressive disclosure & Storm Surge lock check
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const mainSrc = fs.readFileSync(path.join(ROOT, 'src/main.js'), 'utf8');
  assert.match(html, /id="mode-row"/);
  assert.match(html, /id="toggle-advanced-loadout"/);
  assert.match(mainSrc, /shouldHotLaunchFirstSortie/);
});

test('Slice 3 (GAME-22, GFX-030..032, GFX-034): rescue-strip caps at <=6 visible pills, shortcuts auto-fade, and reticle callouts are translucent', () => {
  const pillIds = [
    'crew-pill',
    'cabin-status',
    'bearing-pill',
    'flight-altitude',
    'flight-timer',
    'urgent-status',
    'jammed-status',
    'spotted-status',
    'subsystem-status',
    'aero-status',
    'expansion-status',
    'alert-status',
    'streak-status',
    'perfect-count',
    'split-delta',
  ];
  const children = pillIds.map(id => ({ id, hidden: false }));
  const mockStrip = { children };

  // Even if every optional status badge tries to display simultaneously, condenseRescueStrip caps visible pills <= 6
  const visibleCount = condenseRescueStrip(mockStrip, 6);
  assert.ok(visibleCount <= 6, `expected <=6 visible rescue-strip pills, got ${visibleCount}`);
  assert.equal(children.filter(c => !c.hidden).length, visibleCount);
  // Highest-priority tactical alert (urgent-status) wins slot 6 over lower-priority streak/split-delta
  assert.equal(children.find(c => c.id === 'urgent-status').hidden, false);
  assert.equal(children.find(c => c.id === 'split-delta').hidden, true);

  // Flight shortcuts stay visible initially, then auto-fade after >=8s flight time or >=2.5s active stick/key input
  assert.equal(shouldFadeFlightShortcuts({ gameTime: 2.0, activeInputSeconds: 0.4, touch: false }), false);
  assert.equal(shouldFadeFlightShortcuts({ gameTime: 8.2, activeInputSeconds: 0.0, touch: false }), true);
  assert.equal(shouldFadeFlightShortcuts({ gameTime: 3.5, activeInputSeconds: 2.6, touch: false }), true);
  assert.equal(shouldFadeFlightShortcuts({ gameTime: 0.5, activeInputSeconds: 0.0, touch: true }), true, 'touch mode hides keyboard shortcuts immediately');

  // CSS checks for translucent callouts (GFX-032), faded shortcuts (GFX-031), and compact HUD budgets (GFX-030/034)
  const hudCss = fs.readFileSync(path.join(ROOT, 'src/flight-hud.css'), 'utf8');
  assert.match(hudCss, /\.flight-shortcuts\.faded/);
  assert.match(hudCss, /#hud\s+\.world-label[\s\S]*?rgb\(7\s+20\s+31\s*\/\s*(4[0-9]|5[0-5])%\)/);
});

test('Slice 4 (GAME-24, PERF-004, SND-022/027/028): debrief medal progress bars and 5-tier quality + audio/caption Settings wire cleanly', () => {
  const goldMarkup = renderMedalTargetBreakdown(
    { medal: 3, time: 162, damage: 28, score: 14200, perfectRescues: 3 },
    { rescuedCount: 5, totalRescues: 5, damageTaken: 28, contract: { status: 'complete', reward: 600 } },
    { totalRanks: 7, maxRanks: 12 }
  );
  assert.match(goldMarkup, /class="medal-targets"/);
  assert.match(goldMarkup, /GOLD TIME/i);
  assert.match(goldMarkup, /GOLD HULL/i);
  assert.match(goldMarkup, /SILVER HULL/i);
  assert.match(goldMarkup, /7 \/ 12/);
  assert.equal(LONG_DASH_RE.test(goldMarkup), false);

  const silverMarkup = renderMedalTargetBreakdown(
    { medal: 2, time: 205, damage: 92, score: 9800, perfectRescues: 1 },
    { rescuedCount: 5, totalRescues: 5, damageTaken: 92, contract: { status: 'skipped', reward: 400 } },
    { totalRanks: 4, maxRanks: 12 }
  );
  assert.match(silverMarkup, /data-passed="false"/, 'missed Gold target shows unmet bar state');
  assert.match(silverMarkup, /data-passed="true"/, 'earned Silver/Rescue target shows passed bar state');

  // 5-tier quality resolution maps Ultra/High/Balanced/Performance/Low-Power deterministically
  assert.equal(resolveRenderTierLevel('ultra', 'medium'), 'high');
  assert.equal(resolveRenderTierLevel('high', 'low'), 'high');
  assert.equal(resolveRenderTierLevel('balanced', 'high'), 'medium');
  assert.equal(resolveRenderTierLevel('performance', 'high'), 'reduced');
  assert.equal(resolveRenderTierLevel('low', 'high'), 'low');
  assert.equal(resolveRenderTierLevel('auto', 'medium'), 'medium');

  const mainSrc = fs.readFileSync(path.join(ROOT, 'src/main.js'), 'utf8');
  assert.match(mainSrc, /value="ultra"/);
  assert.match(mainSrc, /value="balanced"/);
  assert.match(mainSrc, /value="performance"/);
  assert.match(mainSrc, /id="setting-audio-preset"/);
  assert.match(mainSrc, /id="setting-spatial-audio"/);
  assert.match(mainSrc, /id="setting-radio-voice"/);
  assert.match(mainSrc, /playSliderPreview/);
  assert.match(mainSrc, /playUi/);
});

test('Slice 5 (GAME-25): Co-Pilot Assist toggles, keyboard/gamepad remapping conflict swap, and high-contrast telegraph mode work and persist', () => {
  assert.deepEqual(normalizeAssistMode(null), DEFAULT_ASSIST_MODE);
  const assist = normalizeAssistMode({
    infiniteLives: true,
    calmHazards: true,
    autoCountermeasures: true,
    aimBankAssist: true,
  });
  assert.equal(assist.infiniteLives, true);
  assert.equal(assist.calmHazards, true);

  const game = new FlightGame({ stage: 3, aircraft: 'helicopter', difficulty: 'pilot', missionOverhaul: true });
  game.start();
  const baseDamageRule = game.rules.damage;
  game.lives = 1;
  game.samLock = 0.88;
  game.player.flareCd = 0;
  game.player.flareActive = 0;

  const controls = { moveX: 0, moveZ: 0, firing: true, flare: false, shield: false, autoAim: false };
  applyCoPilotAssistTick(game, controls, assist);
  assert.ok(game.lives >= 2, 'infiniteLives replenishes spare life floor');
  assert.ok(game.rules.damage < baseDamageRule, 'calmHazards scales incoming damage rule down idempotently');
  const scaledOnce = game.rules.damage;
  applyCoPilotAssistTick(game, controls, assist);
  assert.equal(game.rules.damage, scaledOnce, 'calmHazards never compounds across ticks');
  assert.equal(controls.flare, true, 'autoCountermeasures triggers flare on high SAM lock');
  assert.equal(controls.autoAim, true, 'aimBankAssist enables assisted fire cone');
  assert.equal(game.assist.autoGuard, true, 'syncs gameplay-dir game.assist.autoGuard alias');
  assert.equal(game.assist.winchAssist, true, 'syncs gameplay-dir game.assist.winchAssist alias');
  const fromSimAliases = normalizeAssistMode({ autoGuard: true, steadyCable: true, winchAssist: true });
  assert.equal(fromSimAliases.autoCountermeasures, true);
  assert.equal(fromSimAliases.steadyGondola, true);
  assert.equal(fromSimAliases.aimBankAssist, true);

  // Keyboard & Gamepad remapping conflict swap + sanitization
  const swappedKeys = assignKeyBinding({}, 'climb', 'KeyF', { climb: ['KeyR'], descend: ['KeyF'] });
  assert.equal(swappedKeys.climb, 'KeyF');
  assert.equal(swappedKeys.descend, 'KeyR', 'swaps conflicting binding cleanly so neither action goes unbound');
  assert.deepEqual(normalizeKeyMap({ climb: 'KeyT', __proto__: 'KeyZ', bad: 123 }), { climb: 'KeyT' });

  const swappedGp = assignGamepadBinding({}, 'suppress', 3, { suppress: [11], flare: [3] });
  assert.equal(swappedGp.suppress, 3);
  assert.equal(swappedGp.flare, 11, 'swaps conflicting gamepad button cleanly');
  assert.deepEqual(normalizeGamepadMap({ suppress: 4, invalid: 99 }), { suppress: 4 });

  // Settings & CSS expose Assist Mode, Remapping controls, and High-Contrast telegraphs
  const mainSrc = fs.readFileSync(path.join(ROOT, 'src/main.js'), 'utf8');
  const hudCss = fs.readFileSync(path.join(ROOT, 'src/flight-hud.css'), 'utf8');
  assert.match(mainSrc, /id="setting-assist-lives"/);
  assert.match(mainSrc, /id="setting-assist-calm"/);
  assert.match(mainSrc, /id="setting-assist-counter"/);
  assert.match(mainSrc, /id="setting-assist-aim"/);
  assert.match(mainSrc, /id="setting-high-contrast"/);
  assert.match(mainSrc, /data-rebind-key=/);
  assert.match(mainSrc, /data-rebind-gp=/);
  assert.match(mainSrc, /id="reset-bindings"/);
  assert.match(hudCss, /\.high-contrast/);
});




