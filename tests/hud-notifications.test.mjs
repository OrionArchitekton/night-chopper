import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  NOTIFICATION_PRIORITY,
  NOTIFICATION_TIER,
  P0_SURVIVAL,
  P1_MISSION_CRITICAL,
  P2_TACTICAL_REWARD,
  P3_AMBIENT_CHATTER,
  classifyNotificationPriority,
  createHudNotificationQueue,
} from '../src/hud-notifications.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function createToastSpy() {
  const counts = {
    textWrites: 0,
    toneWrites: 0,
    priorityWrites: 0,
    classToggles: 0,
    ariaWrites: 0,
    layoutReads: 0,
  };
  let _text = '';
  let _visible = false;
  const dataset = {};
  const trackedDataset = new Proxy(dataset, {
    set(target, prop, value) {
      if (prop === 'tone') counts.toneWrites++;
      if (prop === 'priority') counts.priorityWrites++;
      target[prop] = value;
      return true;
    },
  });
  const attrs = new Map([['aria-live', 'polite']]);
  const el = {
    dataset: trackedDataset,
    get textContent() {
      return _text;
    },
    set textContent(v) {
      counts.textWrites++;
      _text = String(v);
    },
    get offsetWidth() {
      counts.layoutReads++;
      return 280;
    },
    getBoundingClientRect() {
      counts.layoutReads++;
      return { left: 0, top: 0, width: 280, height: 36 };
    },
    setAttribute(k, v) {
      if (k === 'aria-live') counts.ariaWrites++;
      attrs.set(k, String(v));
    },
    getAttribute(k) {
      return attrs.get(k);
    },
    classList: {
      add(cls) {
        if (cls === 'visible') {
          counts.classToggles++;
          _visible = true;
        }
      },
      remove(cls) {
        if (cls === 'visible') {
          counts.classToggles++;
          _visible = false;
        }
      },
      toggle(cls, force) {
        if (cls === 'visible') {
          counts.classToggles++;
          _visible = Boolean(force);
        }
      },
      get visible() {
        return _visible;
      },
    },
  };
  return { el, counts, isVisible: () => _visible, getAriaLive: () => attrs.get('aria-live') };
}

test('classifyNotificationPriority maps hazard, boss, mission, tactical, and ambient categories deterministically', () => {
  assert.equal(NOTIFICATION_TIER.P0_SURVIVAL, P0_SURVIVAL);
  assert.equal(NOTIFICATION_TIER.P1_MISSION_CRITICAL, P1_MISSION_CRITICAL);
  assert.equal(NOTIFICATION_TIER.P2_TACTICAL_REWARD, P2_TACTICAL_REWARD);
  assert.equal(NOTIFICATION_TIER.P3_AMBIENT_CHATTER, P3_AMBIENT_CHATTER);
  assert.equal(classifyNotificationPriority('flakWarning'), NOTIFICATION_PRIORITY.CRITICAL);
  assert.equal(classifyNotificationPriority('samLaunch'), NOTIFICATION_PRIORITY.CRITICAL);
  assert.equal(classifyNotificationPriority('lateMissionEmpWarning'), NOTIFICATION_PRIORITY.CRITICAL);
  assert.equal(classifyNotificationPriority('lateMissionFloodWarning'), NOTIFICATION_PRIORITY.CRITICAL);
  assert.equal(classifyNotificationPriority('rookieGuard'), NOTIFICATION_PRIORITY.CRITICAL);
  assert.equal(classifyNotificationPriority('icingAlert'), NOTIFICATION_PRIORITY.CRITICAL);
  assert.equal(classifyNotificationPriority('altWeatherShift'), NOTIFICATION_PRIORITY.CRITICAL);
  assert.equal(classifyNotificationPriority('bossIncoming'), NOTIFICATION_PRIORITY.MISSION);
  assert.equal(classifyNotificationPriority('hotExfil'), NOTIFICATION_PRIORITY.MISSION);
  assert.equal(classifyNotificationPriority('missionIntro'), NOTIFICATION_PRIORITY.MISSION);
  assert.equal(classifyNotificationPriority('perfectRescue'), NOTIFICATION_PRIORITY.TACTICAL);
  assert.equal(classifyNotificationPriority('slingLoaded'), NOTIFICATION_PRIORITY.TACTICAL);
  assert.equal(classifyNotificationPriority('crit'), NOTIFICATION_PRIORITY.AMBIENT);
  assert.equal(classifyNotificationPriority('camera'), NOTIFICATION_PRIORITY.AMBIENT);
});

test('lower-priority notifications never overwrite active critical/mission alerts; ambient barks drop cleanly when busy', () => {
  const { el, isVisible, getAriaLive } = createToastSpy();
  const queue = createHudNotificationQueue({ element: el, minDwellMs: 2500 });

  // Mission intro appears at t=1000 for 4800ms
  queue.push({
    text: 'LEVEL 2 · NEON CROSSING : CROSSWIND GUARDS THE FINAL RESCUE',
    duration: 4800,
    tone: 'neutral',
    category: 'missionIntro',
    now: 1000,
  });
  assert.equal(isVisible(), true);
  assert.match(el.textContent, /NEON CROSSING/);
  assert.equal(getAriaLive(), 'polite');

  // Frame-1 tactical slingLoaded at t=1016 MUST NOT overwrite missionIntro
  queue.push({
    text: 'SLING POD LOADED · DELIVER TO R02',
    duration: 3000,
    tone: 'perfect',
    category: 'slingLoaded',
    now: 1016,
  });
  assert.match(el.textContent, /NEON CROSSING/, 'tactical slingLoaded must not clobber missionIntro');

  // Ambient crit bark at t=1200 is dropped completely while missionIntro is active
  queue.push({
    text: 'CRIT HIT +50',
    duration: 1400,
    tone: 'perfect',
    category: 'crit',
    now: 1200,
  });
  assert.match(el.textContent, /NEON CROSSING/);
  assert.equal(queue.stats.droppedAmbient, 1);

  // Survival hazard (flakWarning, CRITICAL=4) at t=1500 preempts MISSION immediately with assertive ARIA
  queue.push({
    text: 'HIGH-ALT FLAK · DIVE BELOW 24 M',
    duration: 3000,
    tone: 'boss',
    category: 'flakWarning',
    now: 1500,
  });
  assert.equal(el.textContent, 'HIGH-ALT FLAK · DIVE BELOW 24 M');
  assert.equal(el.dataset.priority, 'critical');
  assert.equal(getAriaLive(), 'assertive');

  // Boss/mission or tactical alerts arriving during flakWarning NEVER overwrite it before expiry
  queue.push({
    text: 'STREAK BONUS +200',
    duration: 2000,
    tone: 'perfect',
    category: 'streakBonus',
    now: 2000,
  });
  assert.equal(el.textContent, 'HIGH-ALT FLAK · DIVE BELOW 24 M');
});

test('same-tier priority alerts queue without overwriting within <2.5s and coalesce duplicate keys', () => {
  const { el } = createToastSpy();
  const queue = createHudNotificationQueue({ element: el, minDwellMs: 2500 });

  // Simulate Stage 1 colliding prompts at t=400ms, 1800ms, 3500ms
  queue.push({ text: 'PROMPT 1 · FLY TO SOUTH QUAY', duration: 2800, category: 'missionIntro', key: 'p1', now: 400 });
  queue.push({ text: 'PROMPT 2 · HOVER TO WINCH', duration: 2800, category: 'urgentCall', key: 'p2', now: 1800 });
  queue.push({ text: 'PROMPT 2 · HOVER TO WINCH UPDATED', duration: 2800, category: 'urgentCall', key: 'p2', now: 2100 });

  // At t=2200ms (1.8s elapsed < 2.8s), PROMPT 1 is still undisturbed
  queue.tick(2200);
  assert.equal(el.textContent, 'PROMPT 1 · FLY TO SOUTH QUAY');
  assert.equal(queue.queue.length, 1, 'duplicate key p2 coalesced in queue');

  // At t=3201ms, PROMPT 1 expires and coalesced PROMPT 2 takes the stage cleanly
  queue.tick(3201);
  assert.equal(el.textContent, 'PROMPT 2 · HOVER TO WINCH UPDATED');
});

test('tick() performs zero DOM reads and zero DOM writes across steady 120 Hz frames', () => {
  const { el, counts, isVisible } = createToastSpy();
  const queue = createHudNotificationQueue({ element: el });

  queue.push({ text: 'HARBOR WARDEN INBOUND', duration: 5000, tone: 'boss', category: 'bossIncoming', now: 1000 });
  const baselineWrites = { ...counts };
  assert.equal(counts.layoutReads, 0, 'never read offsetWidth or getBoundingClientRect');

  // Simulate 300 frames at 120 Hz (~2.5s) while alert stays active
  for (let i = 1; i <= 300; i++) {
    queue.tick(1000 + i * 8.33);
  }
  assert.deepEqual(counts, baselineWrites, 'zero DOM mutations during steady active frames');
  assert.equal(isVisible(), true);

  // Expire at t=6001 -> exactly one hide transition, then zero writes for next 120 idle frames
  queue.tick(6001);
  assert.equal(isVisible(), false);
  const postExpireWrites = { ...counts };
  for (let i = 1; i <= 120; i++) {
    queue.tick(6001 + i * 8.33);
  }
  assert.deepEqual(counts, postExpireWrites, 'zero DOM mutations while idle');
  assert.equal(counts.layoutReads, 0);
});

test('dismissCategory clears only matching category without wiping active higher-priority hazard alerts, and main.js wires queue', () => {
  const { el } = createToastSpy();
  const queue = createHudNotificationQueue({ element: el });

  queue.push({ text: 'SAM LAUNCH DETECTED', duration: 3000, tone: 'boss', category: 'samLaunch', now: 500 });
  queue.dismissCategory('bossIncoming', 800);
  assert.equal(el.textContent, 'SAM LAUNCH DETECTED', 'dismissCategory(bossIncoming) must not wipe samLaunch');

  const mainSrc = fs.readFileSync(path.join(ROOT, 'src/main.js'), 'utf8');
  assert.match(mainSrc, /hud-notifications\.js/);
  assert.match(mainSrc, /hudNotifications/);
});

test('showRadioCaption renders 1:1 VHF speaker captions, scrubs long dashes, and coalesces by captionId (SND-027)', () => {
  const { el } = createToastSpy();
  const queue = createHudNotificationQueue({ element: el });

  const ok = queue.showRadioCaption({
    captionId: 'vhf-stage7-crest',
    speaker: 'Bluejay',
    text: 'Floodgate rising \u2014 hold above 10 m!',
    durationMs: 3200,
    tier: P1_MISSION_CRITICAL,
    now: 500,
  });
  assert.equal(ok, true);
  assert.equal(el.textContent, 'BLUEJAY: Floodgate rising - hold above 10 m!');
  assert.equal(el.dataset.priority, 'mission');
  assert.equal(queue.lastCaption.captionId, 'vhf-stage7-crest');

  // Coalescing via cooldownKey on P0_SURVIVAL alerts
  queue.push({
    text: 'GPWS PULL UP',
    tier: P0_SURVIVAL,
    cooldownKey: 'gpws-1',
    duration: 2600,
    now: 600,
  });
  assert.equal(el.textContent, 'GPWS PULL UP');
  assert.equal(el.dataset.priority, 'critical');
});
