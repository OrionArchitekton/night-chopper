import { getLateMissionHudState } from './missions/missions-late.js';
import { sanitizeUiText } from './accessibility.js';

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const domStateCache = new WeakMap();

function clean(text, maxLen = 56) {
  const normalized = sanitizeUiText(String(text ?? '')).trim();
  return normalized.length > maxLen ? normalized.slice(0, maxLen).trim() : normalized;
}

/**
 * Resolve the unified 10-stage MissionMechanicHudState (GAME-11 / SYSTEM-CONTRACTS 3.2).
 * Compatible with both earlySlice/lateSlice and earlyMissionSlice/lateMissionSlice aliases.
 */
export function resolveMissionMechanicHudState(game) {
  if (!game || game.endless) return null;
  const stage = Number.isInteger(game.stage) ? game.stage : 0;
  const p = game.player || { y: 18, icing: 0 };
  const earlySlice = game.earlyMissionSlice || game.earlySlice || null;
  const lateSlice = game.lateMissionSlice || game.lateSlice || null;
  const afterlightSlice = game.afterlightSlice || null;

  // Stage 1 (index 0): Harbor Lights - Quay Jammer & Coast Guard Cutter SAR
  if (stage === 0) {
    const total = Math.max(1, game.totalRescues || 5);
    const rescued = clamp((game.rescuedCount || 0) / total, 0, 1);
    if (game.hotExtractionActive) {
      return {
        active: true,
        stage: 0,
        id: 'harbor-sar',
        badge: clean('HOT EXFIL', 22),
        label: clean(`HOME H · ${Math.max(0, Math.ceil(game.hotExtractionTimer || 0))}S`, 24),
        detail: clean('Fly to Home H at 22 m or lower to finish', 48),
        progress: rescued,
        alertLevel: 'critical',
        shapeHint: 'square',
      };
    }
    const jammerAlive = (game.destructibles || []).some(d => !d.dead && (d.kind === 'jammer' || d.kind === 'radar'));
    const cutterReached = Boolean(earlySlice?.cutterReached);
    return {
      active: true,
      stage: 0,
      id: 'harbor-sar',
      badge: clean(jammerAlive ? 'QUAY JAMMER' : cutterReached ? 'CUTTER READY' : 'HARBOR SAR', 22),
      label: clean(earlySlice?.hotLaunchReady ? 'SOUTH QUAY' : 'CUTTER DECK H', 24),
      detail: clean(
        jammerAlive
          ? 'Clear Quay Jammer or offload at Cutter H'
          : 'Offload crew at Cutter deck or Home H',
        48
      ),
      progress: rescued,
      alertLevel: jammerAlive ? 'caution' : 'clear',
      shapeHint: 'square',
    };
  }

  // Stage 2 (index 1): Neon Crossing - Runaway Skytrain Express & Rail Barricade
  if (stage === 1) {
    const cleared = Boolean(earlySlice?.routeShortcutUnlocked || game.barricadeCleared);
    const speedMult = Number(earlySlice?.trainSpeedMult ?? 1);
    const pressure = Boolean(earlySlice?.trainPressureActive || speedMult > 1.05);
    const speedPct = Math.round(speedMult * 100);
    return {
      active: true,
      stage: 1,
      id: 'runaway-express',
      badge: clean(cleared ? 'TRACK CLEAR' : pressure ? `EXPRESS ${speedMult.toFixed(2)}X` : 'SKYTRAIN LINE', 22),
      label: clean(cleared ? 'SHORTCUT OPEN' : `SPEED ${speedPct}%`, 24),
      detail: clean(
        cleared
          ? 'Rail shortcut open for Skytrain hoist'
          : 'Break rail barricade ahead of Skytrain',
        48
      ),
      progress: cleared ? 1 : clamp((speedMult - 1) / 0.45, 0.18, 1),
      alertLevel: cleared ? 'clear' : pressure ? 'critical' : 'caution',
      shapeHint: 'diamond',
    };
  }

  // Stage 3 (index 2): Afterlight Islands - Grid Blackout & Power Capacitors
  if (stage === 2) {
    const phase = afterlightSlice?.phase || 'power_on';
    const restored = Boolean(afterlightSlice?.powerRestored);
    const subCut = Boolean(afterlightSlice?.substationDestroyed || game.capacitorWeakenedBoss);
    const lifeboat = Boolean(afterlightSlice?.lifeboatReached);
    const blk = clamp(afterlightSlice?.blackoutLevel ?? game.blackoutLevel ?? 0, 0, 1);
    const countdown = Math.max(0, Math.ceil((afterlightSlice?.triggerTimeSeconds ?? 18) - (game.time || 0)));
    return {
      active: true,
      stage: 2,
      id: 'afterlight-blackout',
      badge: clean(
        restored
          ? 'GRID RESTORED'
          : phase === 'power_on'
            ? `SURGE IN ${countdown}S`
            : `BLACKOUT ${Math.round(blk * 100)}%`,
        22
      ),
      label: clean(
        restored
          ? 'PYLONS -35%'
          : lifeboat
            ? 'LIFEBOAT EXFIL'
            : subCut
              ? 'SUBSTATION CUT'
              : 'CAPACITOR GRID',
        24
      ),
      detail: clean(
        restored
          ? 'Grid stabilized and boss pylons stripped'
          : 'Hover capacitor, hit radar, or Lifeboat',
        48
      ),
      progress: restored ? 1 : clamp(afterlightSlice?.restoreProgress ?? (1 - blk), 0, 1),
      alertLevel: restored || phase === 'power_on' ? 'clear' : blk > 0.7 ? 'critical' : 'caution',
      shapeHint: 'circle',
    };
  }

  // Stage 4 (index 3): Ember Ridge - Canyon Radar Ceiling & SAM Lock
  if (stage === 3) {
    const ceiling = Number(earlySlice?.ceilingMeters ?? 22);
    const suppressedSec = Math.max(
      Number(earlySlice?.suppressRemaining || 0),
      Number(game.radarSuppressedTimer || 0)
    );
    const suppressed = Boolean(earlySlice?.radarSuppressed || suppressedSec > 0);
    const lockRatio = clamp(Math.max(earlySlice?.radarLockProgress ?? 0, game.samLock ?? 0), 0, 1);
    const lockPct = Math.round(lockRatio * 100);
    const aboveRim = (p.y ?? 18) > ceiling;
    return {
      active: true,
      stage: 3,
      id: 'canyon-radar-ceiling',
      badge: clean(
        suppressed
          ? `RADAR DOWN ${Math.ceil(suppressedSec)}S`
          : lockPct > 0
            ? `SAM LOCK ${lockPct}%`
            : `CEILING <=${ceiling}M`,
        22
      ),
      label: clean(suppressed ? 'RIM MASK CLEAR' : `ALT ${Math.round(p.y ?? 18)}M / ${ceiling}M`, 24),
      detail: clean(
        suppressed
          ? 'Ridge SAM radar suppressed'
          : aboveRim
            ? `Drop below ${ceiling}m or pop Flares [X]`
            : `Stay below ${ceiling}m rim or hit radar`,
        48
      ),
      progress: suppressed ? 0 : lockRatio,
      alertLevel: suppressed ? 'clear' : lockPct >= 65 ? 'critical' : aboveRim ? 'caution' : 'clear',
      shapeHint: 'triangle',
    };
  }

  // Stage 5 (index 4): Frostline - Swinging Cableway Gondola & Wing Icing
  if (stage === 4) {
    const sway = Math.hypot(
      earlySlice?.pendulumOffset?.x || 0,
      earlySlice?.pendulumOffset?.z || 0
    );
    const icing = clamp(p.icing ?? 0, 0, 1);
    const icingPct = Math.round(icing * 100);
    const whiteout = Boolean(earlySlice?.whiteoutActive);
    const cableY = Math.round(game.cableRescue?.y ?? 24);
    return {
      active: true,
      stage: 4,
      id: 'frostline-cableway',
      badge: clean(whiteout ? 'WHITEOUT SQUALL' : `GONDOLA ${cableY}M`, 22),
      label: clean(icingPct >= 15 ? `ICING ${icingPct}%` : `SWAY ${sway.toFixed(1)}M`, 24),
      detail: clean(
        icingPct >= 40
          ? 'Purge ice with Coolant [V] or drop <17m'
          : 'Match swinging cable car height to hoist',
        48
      ),
      progress: icing,
      alertLevel: icingPct >= 65 ? 'critical' : whiteout || icingPct >= 25 ? 'caution' : 'clear',
      shapeHint: 'circle',
    };
  }

  // Stages 6-10 (indices 5..9): Late-campaign slice mechanics
  const lateHud = lateSlice
    ? getLateMissionHudState({ ...game, lateMissionSlice: lateSlice })
    : game.missionMechanicHud || null;

  if (lateHud && lateHud.active) {
    let detail = lateHud.detail || '';
    let label = lateHud.label || '';
    let badge = lateHud.badge || 'SECTOR OPS';
    let progress = undefined;

    if (stage === 5) {
      // Stage 6: Dawn Citadel seawall/bastion breach
      progress = lateSlice?.breachGateOpen ? 1 : 0.25;
    } else if (stage === 6) {
      // Stage 7: Rainfall Basin flood crest height (-0.75m .. 9.5m)
      const crest = Number(lateSlice?.floodCrestY ?? -0.75);
      progress = lateSlice?.floodgateCleared ? 0 : clamp((crest + 0.75) / 10.25, 0, 1);
    } else if (stage === 7) {
      // Stage 8: Wildfire Reach fireline + foam tender crossing
      const hotFb = (game.firebreakStates || []).find(
        f => !f.resolved && (game.time || 0) > (f.cooledUntil || 0)
      );
      const pct = Math.round((lateSlice?.tenderProgress ?? 0) * 100);
      progress = clamp(lateSlice?.tenderProgress ?? 0, 0, 1);
      if (!lateSlice?.smokeWallCleared) {
        badge = `TENDER ${pct}%`;
        label = lateSlice?.tenderStatus === 'paused' ? 'ESCORT PAUSED' : 'FOAM TENDER';
      }
      if (hotFb && !lateSlice?.smokeWallCleared) {
        detail = `Fireline R${String(hotFb.siteIndex + 1).padStart(2, '0')} ${Math.max(1, Math.ceil(hotFb.timer))}s - escort tender`;
      }
    } else if (stage === 8) {
      // Stage 9: Polar Crown safe [5.0m, 16.5m] lagoon band & EMP ring
      const empCycle = lateSlice?.empCycle || 'idle';
      const inSafePocket = (p.y ?? 18) >= 5.0 && (p.y ?? 18) <= 16.5;
      progress = clamp((lateSlice?.convoyIntegrity ?? 100) / 100, 0, 1);
      if (empCycle === 'telegraph') {
        detail = 'Safe band 5.0-16.5m, Shield [Q], or Flare [X]';
      } else {
        badge = empCycle === 'pulse' ? 'EMP PULSE' : 'BOREALIS EMP';
        label = inSafePocket
          ? 'SAFE BAND 5-16.5M'
          : `CONVOY ${Math.round(lateSlice?.convoyIntegrity ?? 100)}%`;
        detail = `Safe lagoon band 5.0-16.5m | EMPs ${lateSlice?.empCounteredCount ?? 0}/${lateSlice?.empWavesCount ?? 0}`;
      }
    } else if (stage === 9) {
      // Stage 10: Stormbreak Caldera 3-phase volcanic finale
      const phaseNum = lateSlice?.hotExtractionUnlocked
        ? 1
        : lateSlice?.calderaPhase === 'outer_flak_net'
          ? 0.33
          : lateSlice?.calderaPhase === 'conduit_vent_run'
            ? 0.66
            : 0.9;
      progress = phaseNum;
    }

    return {
      active: true,
      stage,
      id: lateHud.scriptId || `stage-${stage + 1}`,
      badge: clean(badge, 22),
      label: clean(label, 24),
      detail: clean(detail, 52),
      progress,
      alertLevel: lateHud.alertLevel || 'clear',
      shapeHint: lateHud.shapeHint || 'diamond',
    };
  }

  // Fallback for stock non-overhaul campaign sorties on Stages 6-10
  const fallbackProfiles = {
    5: { id: 'citadel-breach', badge: 'SEAWALL GATE', label: 'BASTION LOCK', detail: 'Break outer bastion defenses to open LZ', shapeHint: 'diamond' },
    6: { id: 'rainfall-flood', badge: 'FLOOD SURGE', label: 'CREST WATCH', detail: 'Rescue low rooftops before floodwaters crest', shapeHint: 'triangle' },
    7: { id: 'wildfire-tender', badge: 'FIRELINE', label: 'FOAM TENDER', detail: 'Use Coolant [V] and escort foam tender', shapeHint: 'square' },
    8: { id: 'polar-emp', badge: 'POLAR LAGOON', label: 'SAFE BAND 5-16.5M', detail: 'Hold safe 5.0-16.5m band against icing & EMP', shapeHint: 'diamond' },
    9: { id: 'caldera-tempest', badge: 'CALDERA PHASE', label: 'VOLCANIC VENT', detail: 'Clear rim flak, vent conduits, defeat Tempest', shapeHint: 'diamond' },
  };
  const fb = fallbackProfiles[stage] || fallbackProfiles[9];
  return {
    active: true,
    stage,
    id: fb.id,
    badge: fb.badge,
    label: fb.label,
    detail: fb.detail,
    progress: clamp((game.rescuedCount || 0) / Math.max(1, game.totalRescues || 6), 0, 1),
    alertLevel: 'clear',
    shapeHint: fb.shapeHint,
  };
}

/**
 * Dirty-checked DOM updater for #mission-mechanic-card (zero steady-state DOM thrash).
 */
export function renderMissionSliceHud(game, elements = {}) {
  const card = elements.card;
  if (!card) return null;
  let prev = domStateCache.get(card);
  if (!prev) {
    prev = {
      hidden: null,
      shape: null,
      alert: null,
      badge: null,
      label: null,
      detail: null,
      meterHidden: null,
      fillWidth: null,
    };
    domStateCache.set(card, prev);
  }

  const state = resolveMissionMechanicHudState(game);
  if (!state || !state.active) {
    if (prev.hidden !== true) {
      card.hidden = true;
      prev.hidden = true;
    }
    return null;
  }

  if (prev.hidden !== false) {
    card.hidden = false;
    prev.hidden = false;
  }
  if (prev.shape !== state.shapeHint) {
    if (card.dataset) card.dataset.shape = state.shapeHint;
    prev.shape = state.shapeHint;
  }
  if (prev.alert !== state.alertLevel) {
    if (card.dataset) card.dataset.alert = state.alertLevel;
    prev.alert = state.alertLevel;
  }
  if (elements.badge && prev.badge !== state.badge) {
    elements.badge.textContent = state.badge;
    prev.badge = state.badge;
  }
  if (elements.label && prev.label !== state.label) {
    elements.label.textContent = state.label;
    prev.label = state.label;
  }
  if (elements.detail && prev.detail !== state.detail) {
    elements.detail.textContent = state.detail;
    prev.detail = state.detail;
  }

  const hasProgress = Number.isFinite(state.progress);
  if (elements.meter && prev.meterHidden !== !hasProgress) {
    elements.meter.hidden = !hasProgress;
    prev.meterHidden = !hasProgress;
  }
  if (hasProgress && elements.fill?.style) {
    const pct = `${Math.round(clamp(state.progress, 0, 1) * 100)}%`;
    if (prev.fillWidth !== pct) {
      elements.fill.style.width = pct;
      prev.fillWidth = pct;
    }
  }
  return state;
}

/**
 * Returns true if the player has zero completed or started sorties across all campaigns/modes.
 */
export function isBrandNewProgress(progress) {
  if (!progress || typeof progress !== 'object') return true;
  if ((progress.best || 0) > 0) return false;
  if ((progress.endless?.bestWave || 0) > 0) return false;
  if ((progress.stormSurge?.clears || 0) > 0) return false;
  const campaigns = progress.campaigns && typeof progress.campaigns === 'object'
    ? Object.values(progress.campaigns)
    : [];
  for (const camp of campaigns) {
    if (!camp || typeof camp !== 'object') continue;
    if ((camp.unlocked || 0) > 0) return false;
    if (camp.started) return false;
    if (camp.records && Object.keys(camp.records).length > 0) return false;
  }
  return true;
}

/**
 * Fresh saves launching Level 1 Campaign skip the 1,349-char briefing wall directly into flight (GAME-12).
 */
export function shouldHotLaunchFirstSortie({
  progress,
  selectedMission = 0,
  patrolMode = 'campaign',
  hangarSynced = false,
} = {}) {
  if (!hangarSynced) return false;
  if (patrolMode !== 'campaign' || selectedMission !== 0) return false;
  return isBrandNewProgress(progress);
}

/**
 * Milestone-gated Flight School prompt sequencer (GAME-12 / Section 8.8).
 * Prevents Stage 1 from firing 3 prompts in 3.5s while stationary at spawn.
 */
export function createFlightSchoolSequencer({ minSpacingMs = 4800, initialQuietMs = 5200 } = {}) {
  const pending = [];
  const deliveredIds = new Set();
  let startMs = 0;
  let lastDeliveredMs = -Infinity;

  function distanceFromBase(game) {
    const p = game?.player;
    const base = game?.mission?.base;
    if (!p || !base) return 0;
    return Math.hypot((p.x || 0) - (base.x || 0), (p.z || 0) - (base.z || 0));
  }

  function distanceToNearestRescue(game) {
    const p = game?.player;
    if (!p || !Array.isArray(game?.rescues) || !game.rescues.length) return Infinity;
    let best = Infinity;
    for (const r of game.rescues) {
      if (r.status === 'rescued' || r.rescued) continue;
      const d = Math.hypot((p.x || 0) - (r.x || 0), (p.z || 0) - (r.z || 0));
      if (d < best) best = d;
    }
    return best;
  }

  function milestoneReady(item, game, nowMs) {
    const elapsedMs = nowMs - startMs;
    const baseDist = distanceFromBase(game);
    const rescueDist = distanceToNearestRescue(game);
    const hasBoarded = (game?.cargo || 0) >= 1 || (game?.rescuedCount || 0) >= 1;
    const bossActive = Boolean(game?.boss && !game.boss.dead);

    if (item.id === 'hover_launch') {
      // Never interrupt missionIntro while idle in the first 5.2s unless player already flew >6m
      return (baseDist >= 6 && elapsedMs >= 1500) || elapsedMs >= initialQuietMs;
    }
    if (item.id === 'winch_rescue') {
      return baseDist >= 10 || rescueDist <= 28 || hasBoarded;
    }
    if (item.id === 'cutter_exfil') {
      return hasBoarded || bossActive;
    }
    return elapsedMs >= initialQuietMs;
  }

  return {
    reset(nowMs = 0) {
      pending.length = 0;
      deliveredIds.clear();
      startMs = Number.isFinite(nowMs) ? nowMs : 0;
      lastDeliveredMs = -Infinity;
    },
    ingest(event, _game, nowMs = 0) {
      if (!event || !event.text) return false;
      const id = String(event.id || event.title || event.text);
      if (deliveredIds.has(id) || pending.some(p => p.id === id)) return false;
      pending.push({
        id,
        title: clean(event.title || '', 28),
        text: clean(event.text || '', 96),
        enqueuedAt: Number.isFinite(nowMs) ? nowMs : 0,
      });
      return true;
    },
    step(game, nowMs = 0, onDeliver) {
      if (!pending.length || !game || game.state !== 'playing') return null;
      if (nowMs - lastDeliveredMs < minSpacingMs) return null;
      const idx = pending.findIndex(item => milestoneReady(item, game, nowMs));
      if (idx < 0) return null;
      const [next] = pending.splice(idx, 1);
      deliveredIds.add(next.id);
      lastDeliveredMs = nowMs;
      onDeliver?.(next);
      return next;
    },
  };
}

const CORE_STRIP_KEYS = [
  'rescue-counter',
  'crew-pill',
  'cabin-status',
  'target-bearing',
  'bearing-pill',
  'flight-altitude',
  'flight-timer',
];

const OPTIONAL_STRIP_PRIORITY = [
  'urgent-status',
  'jammed-status',
  'spotted-status',
  'subsystem-status',
  'aero-status',
  'expansion-status',
  'alert-status',
  'perks-strip',
  'streak-status',
  'perfect-count',
  'split-delta',
  'aircraft-status',
];

function stripItemRank(el) {
  const id = el?.id || '';
  const cls = typeof el?.className === 'string' ? el.className : '';
  for (let i = 0; i < CORE_STRIP_KEYS.length; i++) {
    const key = CORE_STRIP_KEYS[i];
    if (id === key || cls.split(/\s+/).includes(key)) return i;
  }
  const optIdx = OPTIONAL_STRIP_PRIORITY.indexOf(id);
  return optIdx >= 0 ? 10 + optIdx : 99;
}

/**
 * Enforces <= maxPills (default 6) visible telemetry pills in #rescue-strip (GAME-22 / GFX-030).
 */
export function condenseRescueStrip(stripEl, maxPills = 6) {
  const list = stripEl?.children ? Array.from(stripEl.children) : [];
  if (!list.length) return 0;
  const active = list
    .filter(el => !el.hidden)
    .sort((a, b) => stripItemRank(a) - stripItemRank(b));
  let kept = 0;
  for (const el of active) {
    if (kept < maxPills) {
      kept++;
    } else {
      el.hidden = true;
    }
  }
  return kept;
}

/**
 * Auto-fades desktop .flight-shortcuts after >=8s flight time or >=2.5s active control input (GFX-031).
 */
export function shouldFadeFlightShortcuts({
  gameTime = 0,
  activeInputSeconds = 0,
  touch = false,
} = {}) {
  if (touch) return true;
  if ((activeInputSeconds || 0) >= 2.5) return true;
  return (gameTime || 0) >= 8.0;
}

function formatSeconds(sec) {
  const s = Math.max(0, Math.floor(Number(sec) || 0));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

/**
 * Map 5-tier user quality preference onto concrete FlightView render quality levels (PERF-004).
 */
export function resolveRenderTierLevel(preference = 'auto', autoLevel = 'high') {
  const pref = String(preference || 'auto').toLowerCase();
  if (pref === 'ultra' || pref === 'high') return 'high';
  if (pref === 'balanced' || pref === 'medium') return 'medium';
  if (pref === 'performance' || pref === 'reduced') return 'reduced';
  if (pref === 'low' || pref === 'low_power' || pref === 'low-power') return 'low';
  return autoLevel || 'high';
}

/**
 * Render post-sortie Medal Target progress bars and score/progression breakdown (GAME-24).
 */
export function renderMedalTargetBreakdown(stats = {}, game = {}, progressInfo = {}) {
  const totalRescues = Math.max(1, Number(game?.totalRescues) || 1);
  const rescued = clamp(Number(game?.rescuedCount ?? totalRescues), 0, totalRescues);
  const timeSec = Math.max(0, Number(stats?.time ?? game?.time ?? 0));
  const damage = Math.max(0, Math.round(Number(stats?.damage ?? game?.damageTaken ?? 0)));
  const perfectCount = Math.max(0, Math.floor(Number(stats?.perfectRescues ?? game?.perfectRescues ?? 0)));
  const contractBonus = game?.contract?.status === 'complete' ? Number(game.contract.reward || 0) : 0;
  const totalRanks = Math.max(0, Math.floor(Number(progressInfo?.totalRanks ?? 0)));
  const maxRanks = Math.max(1, Math.floor(Number(progressInfo?.maxRanks ?? 12)));

  const rescuePass = rescued >= totalRescues;
  const rescuePct = Math.round((rescued / totalRescues) * 100);

  const silverPass = rescuePass && damage < 160;
  const silverPct = Math.round(clamp(1 - damage / 160, 0.06, 1) * 100);

  const goldTimePass = rescuePass && timeSec < 190;
  const goldTimePct = Math.round(clamp(190 / Math.max(95, timeSec || 1), 0.08, 1) * 100);

  const goldHullPass = rescuePass && damage < 45;
  const goldHullPct = Math.round(clamp(1 - damage / 45, 0.06, 1) * 100);

  const row = (label, readout, pct, passed) =>
    `<div class="medal-target-row" data-passed="${passed}">` +
    `<div class="medal-target-head"><span>${clean(label, 28)}</span><b>${clean(readout, 36)}</b></div>` +
    `<div class="meter" role="progressbar" aria-label="${clean(label, 28)}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}"><i style="width:${pct}%"></i></div>` +
    `</div>`;

  return (
    `<section class="medal-targets" aria-label="Medal targets and score breakdown">` +
    `<div class="medal-targets-grid">` +
    row('RESCUE EVACUATION', `${rescued} / ${totalRescues} HOME`, rescuePct, rescuePass) +
    row('SILVER HULL (<160 DMG)', `${damage} / 160 DMG`, silverPct, silverPass) +
    row('GOLD TIME (<03:10)', `${formatSeconds(timeSec)} / 03:10`, goldTimePct, goldTimePass) +
    row('GOLD HULL (<45 DMG)', `${damage} / 45 DMG`, goldHullPct, goldHullPass) +
    `</div>` +
    `<div class="score-breakdown-strip">` +
    `<span>PERFECT +${perfectCount * 250} (${perfectCount})</span>` +
    `<span>CONTRACT +${contractBonus}</span>` +
    `<span>BUILD RANKS ${totalRanks} / ${maxRanks}</span>` +
    `</div>` +
    `</section>`
  );
}



