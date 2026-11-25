export const NOTIFICATION_PRIORITY = Object.freeze({
  AMBIENT: 1,
  TACTICAL: 2,
  MISSION: 3,
  CRITICAL: 4,
});

export const P0_SURVIVAL = 'P0_SURVIVAL';
export const P1_MISSION_CRITICAL = 'P1_MISSION_CRITICAL';
export const P2_TACTICAL_REWARD = 'P2_TACTICAL_REWARD';
export const P3_AMBIENT_CHATTER = 'P3_AMBIENT_CHATTER';

export const NOTIFICATION_TIER = Object.freeze({
  P0_SURVIVAL,
  P1_MISSION_CRITICAL,
  P2_TACTICAL_REWARD,
  P3_AMBIENT_CHATTER,
});

const TIER_TO_PRIORITY = Object.freeze({
  [P0_SURVIVAL]: NOTIFICATION_PRIORITY.CRITICAL,
  [P1_MISSION_CRITICAL]: NOTIFICATION_PRIORITY.MISSION,
  [P2_TACTICAL_REWARD]: NOTIFICATION_PRIORITY.TACTICAL,
  [P3_AMBIENT_CHATTER]: NOTIFICATION_PRIORITY.AMBIENT,
  P0_CRITICAL: NOTIFICATION_PRIORITY.CRITICAL,
  P1_MISSION: NOTIFICATION_PRIORITY.MISSION,
  P2_TACTICAL: NOTIFICATION_PRIORITY.TACTICAL,
  P3_CHATTER: NOTIFICATION_PRIORITY.AMBIENT,
  critical: NOTIFICATION_PRIORITY.CRITICAL,
  mission: NOTIFICATION_PRIORITY.MISSION,
  tactical: NOTIFICATION_PRIORITY.TACTICAL,
  ambient: NOTIFICATION_PRIORITY.AMBIENT,
});

export const PRIORITY_NAMES = Object.freeze({
  1: 'ambient',
  2: 'tactical',
  3: 'mission',
  4: 'critical',
});

const CRITICAL_CATEGORIES = new Set([
  'flakWarning',
  'icingAlert',
  'altWeatherShift',
  'samLaunch',
  'gpwsPullUp',
  'lateMissionEmpWarning',
  'lateMissionFloodWarning',
  'rookieGuard',
  'blackoutSurge',
  'blackout_surge',
  'firebreakWarn',
  'firebreakBurned',
  'whiteoutPulse',
  'alertLockdown',
  'hazard',
  'altitudeCeiling',
  'timerCritical',
  'critical',
]);

const MISSION_CATEGORIES = new Set([
  'missionIntro',
  'bossIncoming',
  'bossSpawn',
  'bossDown',
  'bossPhaseShift',
  'bossSignature',
  'hotExfil',
  'hotExfilComplete',
  'urgentCall',
  'afterlightSubstationDestroyed',
  'afterlightPhase',
  'zoneUnlocked',
  'pylonsCleared',
  'radarDestroyed',
  'jammerDown',
  'cabinFull',
  'radioChoice',
  'radioOrder',
  'escortStarted',
  'escortStalled',
  'dropshipInbound',
  'seekerPod',
  'actShift',
  'endlessWave',
  'mission',
]);

const TACTICAL_CATEGORIES = new Set([
  'rescue',
  'perfectRescue',
  'hotZone',
  'steadyHoist',
  'priorityRescue',
  'salvoFire',
  'overdrive',
  'spotted',
  'radarJam',
  'farpCaptured',
  'beaconHacked',
  'dropshipIntercepted',
  'wingmateActive',
  'slingLoaded',
  'slingDelivered',
  'supplyCrate',
  'streakBonus',
  'spotterSaved',
  'perkPicked',
  'radioOrderComplete',
  'radioCaption',
  'escortCleared',
  'afterlightPowerRestored',
  'afterlightLifeboat',
  'tactical',
]);

const AMBIENT_CATEGORIES = new Set([
  'crit',
  'evade',
  'flare',
  'suppress',
  'chainBlast',
  'hardpointBreak',
  'missileIntercept',
  'ambushKill',
  'wingmateOrder',
  'weatherFront',
  'camera',
  'visor',
  'doctrine',
  'ambient',
  'low',
]);

const LONG_DASH_RE = /[\u2013\u2014\u2015]/g;

function normalizeText(value) {
  return String(value ?? '').replace(LONG_DASH_RE, '-').trim();
}

export function classifyNotificationPriority(category = '', fallbackTone = 'neutral') {
  const key = String(category || '');
  if (CRITICAL_CATEGORIES.has(key)) return NOTIFICATION_PRIORITY.CRITICAL;
  if (MISSION_CATEGORIES.has(key)) return NOTIFICATION_PRIORITY.MISSION;
  if (TACTICAL_CATEGORIES.has(key)) return NOTIFICATION_PRIORITY.TACTICAL;
  if (AMBIENT_CATEGORIES.has(key)) return NOTIFICATION_PRIORITY.AMBIENT;
  if (fallbackTone === 'boss') return NOTIFICATION_PRIORITY.MISSION;
  if (fallbackTone === 'perfect') return NOTIFICATION_PRIORITY.TACTICAL;
  return NOTIFICATION_PRIORITY.AMBIENT;
}

export class HudNotificationQueue {
  constructor({
    element = null,
    minDwellMs = 2500,
    maxQueueSize = 5,
    tacticalTtlMs = 4500,
    missionTtlMs = 9500,
    criticalTtlMs = 12000,
  } = {}) {
    this.element = element;
    this.minDwellMs = Math.max(250, Number(minDwellMs) || 2500);
    this.maxQueueSize = Math.max(1, Number(maxQueueSize) || 5);
    this.ttlByPriority = {
      [NOTIFICATION_PRIORITY.AMBIENT]: 0,
      [NOTIFICATION_PRIORITY.TACTICAL]: Math.max(500, Number(tacticalTtlMs) || 4500),
      [NOTIFICATION_PRIORITY.MISSION]: Math.max(1000, Number(missionTtlMs) || 9500),
      [NOTIFICATION_PRIORITY.CRITICAL]: Math.max(1000, Number(criticalTtlMs) || 12000),
    };
    this.active = null;
    this.queue = [];
    this.lastCaption = null;
    this.stats = {
      pushed: 0,
      preempted: 0,
      queued: 0,
      coalesced: 0,
      droppedAmbient: 0,
      expiredQueued: 0,
    };
    this._domTarget = null;
    this._domState = {
      visible: null,
      text: null,
      tone: null,
      priority: null,
      ariaLive: null,
    };
  }

  _bindElement(targetElement) {
    const el = targetElement || this.element;
    if (el && el !== this._domTarget) {
      this._domTarget = el;
      this._domState = {
        visible: null,
        text: null,
        tone: null,
        priority: null,
        ariaLive: null,
      };
    }
    return el;
  }

  _pruneQueue(now) {
    let w = 0;
    for (let i = 0; i < this.queue.length; i++) {
      const item = this.queue[i];
      if (item.expiresAt > now) {
        this.queue[w++] = item;
      } else {
        this.stats.expiredQueued++;
      }
    }
    this.queue.length = w;
  }

  _enqueue(entry) {
    const existingIdx = this.queue.findIndex(item => item.key === entry.key);
    if (existingIdx >= 0) {
      const existing = this.queue[existingIdx];
      existing.text = entry.text;
      existing.duration = Math.max(existing.duration, entry.duration);
      existing.tone = entry.tone;
      existing.category = entry.category || existing.category;
      existing.priority = Math.max(existing.priority, entry.priority);
      existing.expiresAt = Math.max(existing.expiresAt, entry.expiresAt);
      this.queue.sort((a, b) => b.priority - a.priority || a.enqueuedAt - b.enqueuedAt);
      this.stats.coalesced++;
      return;
    }
    this.queue.push(entry);
    this.queue.sort((a, b) => b.priority - a.priority || a.enqueuedAt - b.enqueuedAt);
    if (this.queue.length > this.maxQueueSize) {
      this.queue.length = this.maxQueueSize;
    }
    this.stats.queued++;
  }

  _activate(entry, now) {
    const duration = Math.max(200, Number(entry.duration) || 3500);
    const minDwell = entry.priority >= NOTIFICATION_PRIORITY.TACTICAL ? Math.min(duration, this.minDwellMs) : 0;
    this.active = {
      key: entry.key,
      text: entry.text,
      tone: entry.tone || 'neutral',
      category: entry.category || '',
      priority: entry.priority,
      duration,
      startedAt: now,
      minUntil: now + minDwell,
      until: now + duration,
    };
  }

  push(input, targetElement = null) {
    const opts = typeof input === 'string' ? { text: input } : input || {};
    const text = normalizeText(opts.text);
    if (!text) return false;
    const now = Number.isFinite(opts.now) ? opts.now : 0;
    const duration = Math.max(200, Number(opts.duration) || 3500);
    const tone = opts.tone || 'neutral';
    const category = opts.category || '';
    const mappedTierPriority =
      TIER_TO_PRIORITY[opts.tier] ??
      (typeof opts.priority === 'string' ? TIER_TO_PRIORITY[opts.priority] : undefined);
    const rawPriority = Number.isFinite(mappedTierPriority)
      ? mappedTierPriority
      : Number.isFinite(opts.priority)
        ? opts.priority
        : classifyNotificationPriority(category, tone);
    const priority = Math.max(
      NOTIFICATION_PRIORITY.AMBIENT,
      Math.min(NOTIFICATION_PRIORITY.CRITICAL, Math.round(rawPriority))
    );
    const key = String(opts.key || opts.cooldownKey || category || text);
    this.stats.pushed++;

    this._pruneQueue(now);
    if (this.active && now >= this.active.until) {
      this.active = null;
    }

    const candidate = {
      key,
      text,
      duration,
      tone,
      category,
      priority,
      enqueuedAt: now,
      expiresAt: now + this.ttlByPriority[priority] + duration,
    };

    if (!this.active) {
      this._activate(candidate, now);
      this.syncDom(now, targetElement);
      return true;
    }

    // In-place update when identical key refreshes while active
    if (this.active.key === key) {
      this.active.text = text;
      this.active.tone = tone;
      this.active.priority = Math.max(this.active.priority, priority);
      this.active.until = Math.max(this.active.until, now + duration);
      this.syncDom(now, targetElement);
      return true;
    }

    // Lower-priority notifications NEVER overwrite active higher-priority alerts
    if (priority < this.active.priority) {
      if (priority === NOTIFICATION_PRIORITY.AMBIENT) {
        this.stats.droppedAmbient++;
        return false;
      }
      this._enqueue(candidate);
      return true;
    }

    // Strictly higher priority preempts immediately
    if (priority > this.active.priority) {
      const prev = this.active;
      const remaining = prev.until - now;
      if (prev.priority >= NOTIFICATION_PRIORITY.MISSION && remaining >= 1200) {
        this._enqueue({
          key: prev.key,
          text: prev.text,
          duration: remaining,
          tone: prev.tone,
          category: prev.category,
          priority: prev.priority,
          enqueuedAt: prev.startedAt,
          expiresAt: now + this.ttlByPriority[prev.priority] + remaining,
        });
      }
      this.stats.preempted++;
      this._activate(candidate, now);
      this.syncDom(now, targetElement);
      return true;
    }

    // Equal priority: ambient barks replace immediately; tactical/mission/critical queue cleanly without clobbering
    if (priority === NOTIFICATION_PRIORITY.AMBIENT) {
      this._activate(candidate, now);
      this.syncDom(now, targetElement);
      return true;
    }

    this._enqueue(candidate);
    return true;
  }

  showRadioCaption(
    {
      captionId = '',
      speaker = '',
      text = '',
      durationMs = 2800,
      priority,
      tier,
      category = 'radioCaption',
      tone = 'neutral',
      now = 0,
    } = {},
    targetElement = null
  ) {
    const cleanSpeaker = normalizeText(speaker);
    const cleanText = normalizeText(text);
    if (!cleanText) return false;
    const formatted = cleanSpeaker ? `${cleanSpeaker.toUpperCase()}: ${cleanText}` : cleanText;
    const key = String(captionId || `caption:${formatted}`);
    this.lastCaption = {
      captionId: String(captionId || ''),
      speaker: cleanSpeaker,
      text: cleanText,
      formatted,
      durationMs: Math.max(200, Number(durationMs) || 2800),
      at: Number.isFinite(now) ? now : 0,
    };
    return this.push(
      {
        key,
        text: formatted,
        duration: this.lastCaption.durationMs,
        tone,
        category,
        priority,
        tier,
        now,
      },
      targetElement
    );
  }

  dismissCategory(category, now = 0, targetElement = null) {
    if (!category) return false;
    let changed = false;
    const beforeLen = this.queue.length;
    this.queue = this.queue.filter(item => item.category !== category);
    if (this.queue.length !== beforeLen) changed = true;
    if (this.active && this.active.category === category) {
      this.active = null;
      this._advance(now);
      this.syncDom(now, targetElement);
      return true;
    }
    return changed;
  }

  clear(now = 0, targetElement = null) {
    this.active = null;
    this.queue.length = 0;
    this.syncDom(now, targetElement);
  }

  _advance(now) {
    this._pruneQueue(now);
    if (this.active && now < this.active.until) return;
    this.active = null;
    if (this.queue.length > 0) {
      const next = this.queue.shift();
      this._activate(next, now);
    }
  }

  tick(now = 0, targetElement = null) {
    this._advance(now);
    this.syncDom(now, targetElement);
    return this.active;
  }

  syncDom(now = 0, targetElement = null) {
    const el = this._bindElement(targetElement);
    if (!el) return;

    const visible = Boolean(this.active && now < this.active.until);
    if (!visible) {
      if (this._domState.visible !== false) {
        if (el.classList?.toggle) el.classList.toggle('visible', false);
        else el.classList?.remove?.('visible');
        this._domState.visible = false;
      }
      if (this._domState.ariaLive !== 'polite' && this._domState.ariaLive !== null) {
        el.setAttribute?.('aria-live', 'polite');
        this._domState.ariaLive = 'polite';
      }
      return;
    }

    const { text, tone, priority } = this.active;
    const priorityName = PRIORITY_NAMES[priority] || 'ambient';
    const ariaLive = priority >= NOTIFICATION_PRIORITY.CRITICAL ? 'assertive' : 'polite';

    if (this._domState.ariaLive !== ariaLive) {
      el.setAttribute?.('aria-live', ariaLive);
      this._domState.ariaLive = ariaLive;
    }
    if (this._domState.tone !== tone) {
      if (el.dataset) el.dataset.tone = tone;
      this._domState.tone = tone;
    }
    if (this._domState.priority !== priorityName) {
      if (el.dataset) el.dataset.priority = priorityName;
      this._domState.priority = priorityName;
    }
    if (this._domState.text !== text) {
      el.textContent = text;
      this._domState.text = text;
    }
    if (this._domState.visible !== true) {
      if (el.classList?.toggle) el.classList.toggle('visible', true);
      else el.classList?.add?.('visible');
      this._domState.visible = true;
    }
  }
}

export function createHudNotificationQueue(options = {}) {
  return new HudNotificationQueue(options);
}
