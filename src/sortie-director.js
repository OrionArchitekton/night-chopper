/**
 * Unified Sortie Director & Priority Notification Queue (GAME-06 / Mandate 8.2 & 8.3).
 *
 * Single authoritative owner for:
 *  - 4-Act mission pacing state (Act 1 Insertion -> Act 2 Escalation -> Act 3 Climax -> Act 4 Extraction)
 *  - Stage-differentiated victory condition descriptors across Stages 1-10
 *  - Active optional crisis budget (maxConcurrentCrises = 1, spacing cooldown)
 *  - Priority non-overwrite HUD notification queue & event classification contract
 */

const STAGE_VICTORY_PROFILES = [
  { stage: 0, templateId: 'T1_FIRST_RESPONSE', mode: 'harbor_sar_sweep', summary: 'Clear Quay Jammer, rescue South Quay crews, defeat Harbor Warden, and complete hot extraction.' },
  { stage: 1, templateId: 'T2_DISASTER_RACE', mode: 'express_corridor_intercept', summary: 'Break the rail AA blockade, intercept the runaway Skytrain, defeat Crosswind, and extract.' },
  { stage: 2, templateId: 'T3_BLACKOUT_INFILTRATION', mode: 'island_storm_relay', summary: 'Navigate offshore storm cells, rescue island and convoy crews, defeat Blackout, and exfiltrate.' },
  { stage: 3, templateId: 'T3_BLACKOUT_INFILTRATION', mode: 'canyon_nap_of_earth', summary: 'Fly below canyon rim radar or silence radar domes, evacuate quarry teams, and defeat Redline.' },
  { stage: 4, templateId: 'T1_FIRST_RESPONSE', mode: 'alpine_gondola_hoist', summary: 'Manage wing icing, hoist Frostline gondola passengers, defeat Whiteout, and return to base.' },
  { stage: 5, templateId: 'T4_FORTRESS_SIEGE', mode: 'citadel_breach_assault', summary: 'Breach outer bastion gates, shatter Daybreak armor pylons, evacuate terrace shelters, and extract.' },
  { stage: 6, templateId: 'T2_DISASTER_RACE', mode: 'floodwall_surge_evac', summary: 'Beat rising spillway flood crests or blow the floodgate capacitor, defeat Maelstrom, and extract.' },
  { stage: 7, templateId: 'T2_DISASTER_RACE', mode: 'firebreak_smoke_corridor', summary: 'Cool active firebreaks, escort the foam tender to shielded refuge, defeat Firebrand, and extract.' },
  { stage: 8, templateId: 'T3_BLACKOUT_INFILTRATION', mode: 'polar_emp_convoy', summary: 'Guard the icebreaker convoy through whiteouts, counter Borealis EMP waves, and extract.' },
  { stage: 9, templateId: 'T4_FORTRESS_SIEGE', mode: 'caldera_three_act_finale', summary: 'Shatter rim radar net, vent caldera conduits, defeat Tempest Dreadnought, and survive hot extraction.' },
];

export const NOTIFICATION_PRIORITIES = {
  P0_CRITICAL: 0,
  P1_MISSION: 1,
  P2_TACTICAL: 2,
  P3_CHATTER: 3,
};

const PRIORITY_LABELS = ['P0_CRITICAL', 'P1_MISSION', 'P2_TACTICAL', 'P3_CHATTER'];
const DEFAULT_DWELL_MS = [3400, 2800, 2500, 1500];

const P0_TYPES = new Set([
  'bossIncoming',
  'bossSpawn',
  'bossDown',
  'bossPhaseShift',
  'bossTell',
  'lateMissionEmpTelegraph',
  'lateMissionEmpPulse',
  'lateMissionFloodWarning',
  'lateMissionFloodCrest',
  'samLaunch',
  'samLockWarning',
  'canyonSamFired',
  'lifeLost',
  'gameOver',
  'complete',
]);

const P1_TYPES = new Set([
  'start',
  'missionIntro',
  'urgentCall',
  'hotExfil',
  'hotExfilComplete',
  'zoneUnlocked',
  'radioChoice',
  'radioOrder',
  'trainBarricadeImpact',
  'assistRecovery',
  'blackoutGridCleared',
  'tenderBridgeSaved',
  'earlyFlightPrompt',
  'earlyHotLaunchReady',
  'earlyBossPhaseChanged',
  'lateMissionCalderaPhase',
  'lateMissionHotExfilUnlocked',
  'lateMissionSmokeCleared',
  'lateMissionPylonsRestored',
  'lateMissionConvoyLost',
  'lateMissionEmpCountered',
  'lateMissionFloodReceding',
]);

const P2_TYPES = new Set([
  'slingLoaded',
  'slingDelivered',
  'farpCaptured',
  'escortStarted',
  'escortCleared',
  'escortStalled',
  'altWeatherShift',
  'weatherFront',
  'flakWarning',
  'bombWarning',
  'mapWarning',
  'suppress',
  'beaconHacked',
  'radarDestroyed',
  'barricadeCleared',
  'supplyCrate',
  'seekerPod',
  'dropshipIntercepted',
  'delivery',
  'approachGate',
  'signalAcquired',
  'wingmatePrompt',
  'wingmateOrder',
  'wingmateActive',
  'rescueCelebration',
]);

export function classifyGameplayEvent(type, payload = {}) {
  let priority = NOTIFICATION_PRIORITIES.P3_CHATTER;
  if (Number.isInteger(payload.priority) && payload.priority >= 0 && payload.priority <= 3) {
    priority = payload.priority;
  } else if (P0_TYPES.has(type)) {
    priority = NOTIFICATION_PRIORITIES.P0_CRITICAL;
  } else if (P1_TYPES.has(type)) {
    priority = NOTIFICATION_PRIORITIES.P1_MISSION;
  } else if (P2_TYPES.has(type)) {
    priority = NOTIFICATION_PRIORITIES.P2_TACTICAL;
  }

  let channel = payload.channel || 'general';
  if (!payload.channel) {
    if (type.startsWith('boss') || type.includes('Pylons') || type.includes('Emp')) channel = 'boss';
    else if (type.includes('sam') || type === 'flakWarning' || type === 'bombWarning' || type === 'canyonSamFired') channel = 'threat';
    else if (type.includes('Flood') || type.includes('Weather') || type === 'mapWarning') channel = 'hazard';
    else if (type.startsWith('radio') || type === 'earlyFlightPrompt' || type.startsWith('wingmate')) channel = 'comms';
    else if (type === 'urgentCall' || type === 'hotExfil' || type === 'hotExfilComplete' || type === 'zoneUnlocked') channel = 'objective';
    else if (type.startsWith('sling') || type.startsWith('escort') || type === 'farpCaptured') channel = 'tactical';
  }

  const minDwellMs = Number.isFinite(payload.minDwellMs) && payload.minDwellMs > 0
    ? payload.minDwellMs
    : DEFAULT_DWELL_MS[priority];

  return {
    priority,
    priorityLabel: PRIORITY_LABELS[priority],
    channel,
    minDwellMs,
  };
}

export function createSortieDirector(game) {
  const stageIdx = Math.max(0, Math.min(STAGE_VICTORY_PROFILES.length - 1, Math.floor(game?.stage ?? 0)));
  const profile = STAGE_VICTORY_PROFILES[stageIdx];
  return {
    stage: stageIdx,
    templateId: profile.templateId,
    act: 'act1_insertion',
    actIndex: 1,
    victoryMode: profile.mode,
    victorySummary: profile.summary,
    maxConcurrentCrises: 1,
    minCrisisSpacingSeconds: 18,
    activeCrises: [],
    lastCrisisAt: -Infinity,
    nextNotificationId: 1,
  };
}

function buildNotificationRecord(director, nowSec, type, payload, meta) {
  const message = typeof payload.text === 'string' ? payload.text.trim() : '';
  if (!message) return null;

  const dwellSec = meta.minDwellMs / 1000;
  return {
    id: director.nextNotificationId++,
    type,
    channel: meta.channel,
    priority: meta.priority,
    priorityLabel: meta.priorityLabel,
    minDwellMs: meta.minDwellMs,
    message,
    startedAt: nowSec,
    minDwellUntil: nowSec + dwellSec,
    expiresAt: nowSec + Math.max(dwellSec + 0.4, dwellSec * 1.15),
    enqueuedAt: nowSec,
    maxWaitUntil: nowSec + (meta.priority === 0 ? 12 : meta.priority === 1 ? 10 : 7.5),
  };
}

function enqueueNotification(game, candidate) {
  if (!candidate) return;
  // Drop low-priority chatter if higher-priority items are already active or waiting
  if (candidate.priority >= NOTIFICATION_PRIORITIES.P3_CHATTER) {
    if (game.activeNotification && game.activeNotification.priority < NOTIFICATION_PRIORITIES.P3_CHATTER) {
      return;
    }
    if (game.notificationQueue.length > 0) return;
  }

  // Deduplicate by (type, channel): replace older queued item of same type/channel
  const existingIdx = game.notificationQueue.findIndex(
    item => item.type === candidate.type || (item.channel === candidate.channel && item.priority === candidate.priority)
  );
  if (existingIdx >= 0) {
    game.notificationQueue.splice(existingIdx, 1, candidate);
  } else {
    game.notificationQueue.push(candidate);
  }

  game.notificationQueue.sort((a, b) => a.priority - b.priority || a.enqueuedAt - b.enqueuedAt);
  if (game.notificationQueue.length > 6) {
    game.notificationQueue.length = 6;
  }
}

export function routeEventThroughDirector(game, type, payload = {}) {
  const meta = classifyGameplayEvent(type, payload);
  const nowSec = Number.isFinite(game?.time) ? game.time : 0;
  const enriched = {
    type,
    ...payload,
    time: nowSec,
    priority: meta.priority,
    priorityLabel: meta.priorityLabel,
    channel: meta.channel,
    minDwellMs: meta.minDwellMs,
  };

  const director = game?.sortieDirector;
  if (!director) return enriched;

  game.notificationQueue ??= [];
  const record = buildNotificationRecord(director, nowSec, type, enriched, meta);
  if (!record) return enriched;

  const current = game.activeNotification;
  if (!current || nowSec >= current.expiresAt) {
    game.activeNotification = record;
    return enriched;
  }

  const inProtectedDwell = nowSec < current.minDwellUntil;
  if (record.priority < current.priority) {
    // Higher-importance alert preempts immediately; preserve unexpired P0/P1 alert in queue
    if (current.priority <= NOTIFICATION_PRIORITIES.P1_MISSION && current.expiresAt - nowSec > 0.75) {
      const remainingDwell = Math.max(0.9, current.minDwellUntil - nowSec);
      enqueueNotification(game, {
        ...current,
        minDwellMs: Math.round(remainingDwell * 1000),
        maxWaitUntil: nowSec + 10,
      });
    }
    game.activeNotification = record;
    return enriched;
  }

  if (!inProtectedDwell && record.priority <= current.priority) {
    game.activeNotification = record;
    return enriched;
  }

  enqueueNotification(game, record);
  return enriched;
}

export function computeActiveOptionalCrises(game) {
  const crises = [];
  if (game?.escortDefense?.active) {
    crises.push('escort_defense');
  }
  if (game?.radioChoice && !game.radioChoice.resolved && (game.time ?? 0) < game.radioChoice.expiresAt) {
    crises.push('radio_choice');
  }
  if (
    game?.midSortieUrgentTriggered &&
    Number.isInteger(game.urgentSiteIndex) &&
    game.urgentSiteIndex >= 0
  ) {
    const site = game.rescues?.[game.urgentSiteIndex];
    if (site && site.status === 'waiting' && (site.urgentUntil ?? 0) > (game.time ?? 0)) {
      crises.push('mid_sortie_urgent');
    }
  }
  return crises;
}

export function canStartOptionalCrisis(game, kind) {
  if (!game?.missionOverhaul || game.endless) return true;
  if (game.boss || (game.bossWarning ?? 0) > 0 || game.hotExtractionActive) return false;

  const director = game.sortieDirector;
  if (!director) return true;

  const crises = computeActiveOptionalCrises(game);
  director.activeCrises = crises;
  if (crises.includes(kind)) return true;
  if (crises.length >= director.maxConcurrentCrises) return false;

  const now = game.time ?? 0;
  // Respect spacing between sequential optional crises in continuous play,
  // while still permitting deterministic unit-test time jumps from t=0.
  if (Number.isFinite(director.lastCrisisAt) && now - director.lastCrisisAt < director.minCrisisSpacingSeconds) {
    return false;
  }
  return true;
}

export function markOptionalCrisisStarted(game, kind) {
  const director = game?.sortieDirector;
  if (!director) return;
  director.lastCrisisAt = game.time ?? 0;
  if (!director.activeCrises.includes(kind)) {
    director.activeCrises.push(kind);
  }
}

export function updateSortieDirector(game) {
  const director = game?.sortieDirector;
  if (!director) return;

  const nowSec = Number.isFinite(game.time) ? game.time : 0;
  director.activeCrises = computeActiveOptionalCrises(game);

  // Update 4-act mission structure
  const total = Math.max(1, game.totalRescues || 1);
  const rescuedRatio = (game.rescuedCount || 0) / total;
  if (game.hotExtractionActive || (game.bossDefeated && rescuedRatio >= 0.85) || game.state === 'complete' || game.state === 'victory') {
    director.act = 'act4_extraction';
    director.actIndex = 4;
  } else if (game.boss || game.bossSpawned || (game.bossWarning ?? 0) > 0) {
    director.act = 'act3_climax';
    director.actIndex = 3;
  } else if (rescuedRatio >= 0.28 || nowSec >= 24 || (game.alertTier ?? 1) >= 2) {
    director.act = 'act2_escalation';
    director.actIndex = 2;
  } else {
    director.act = 'act1_insertion';
    director.actIndex = 1;
  }

  // Prune expired queued notifications and promote next highest-priority alert when active expires
  if (Array.isArray(game.notificationQueue) && game.notificationQueue.length > 0) {
    game.notificationQueue = game.notificationQueue.filter(item => nowSec < item.maxWaitUntil);
  }
  const active = game.activeNotification;
  if (active && nowSec >= active.expiresAt) {
    game.activeNotification = null;
  }
  if (!game.activeNotification && game.notificationQueue?.length > 0) {
    const next = game.notificationQueue.shift();
    const dwellSec = next.minDwellMs / 1000;
    game.activeNotification = {
      ...next,
      startedAt: nowSec,
      minDwellUntil: nowSec + dwellSec,
      expiresAt: nowSec + Math.max(dwellSec + 0.4, dwellSec * 1.15),
    };
  }
}
