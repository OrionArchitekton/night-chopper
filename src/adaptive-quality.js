/**
 * Session-only adaptive quality controller (PERF-004, PERF-025).
 * Explicit player choices are never overridden. Supports shader-compile spike
 * immunity, hover-aware touch-laptop tier selection, optional dynamic renderScale,
 * and anti-oscillation bidirectional recovery hysteresis.
 */

const TIER_LADDER = Object.freeze(['high', 'medium', 'reduced', 'low']);
const VALID_PREFERENCES = new Set([
  'auto',
  'ultra',
  'high',
  'balanced',
  'medium',
  'performance',
  'reduced',
  'low_power',
  'low-power',
  'low',
]);

const IGPU_RE = /\b(intel\(r\)\s*(uhd|iris|graphics)|dev_7d67|radeon\s+\d{3}m|apple\s+m[12]\b)\b/i;

/**
 * PERF-004: Classify initial auto quality tier without penalizing 2-in-1 touchscreen
 * laptops that expose mouse/trackpad hover, while routing integrated GPUs to 'balanced'.
 */
export function resolveInitialAutoTier({
  touch = false,
  coarsePointer = false,
  hover = false,
  compatibility = false,
  softwareGl = false,
  gpuRenderer = '',
} = {}) {
  if (compatibility || softwareGl) return 'low';
  const pureTouchMobile = (touch || coarsePointer) && !hover;
  if (pureTouchMobile) return 'low';
  if (gpuRenderer && IGPU_RE.test(String(gpuRenderer))) return 'balanced';
  return 'high';
}

export class AdaptiveQuality {
  constructor(
    preference = 'auto',
    {
      touch = false,
      coarsePointer = false,
      hover = false,
      compatibility = false,
      softwareGl = false,
      gpuRenderer = '',
      allowRecovery = false,
      dynamicScale = false,
    } = {}
  ) {
    this.touch = touch;
    this.coarsePointer = coarsePointer;
    this.hover = hover;
    this.compatibility = compatibility;
    this.softwareGl = softwareGl;
    this.gpuRenderer = gpuRenderer;
    this.allowRecovery = Boolean(allowRecovery);
    this.dynamicScale = Boolean(dynamicScale);
    this.reset(preference);
  }

  reset(preference = this.preference) {
    this.preference = VALID_PREFERENCES.has(preference) ? preference : 'auto';
    if (this.preference !== 'auto') {
      const normalized = this.preference === 'performance'
        ? 'reduced'
        : (this.preference === 'low-power' || this.preference === 'low_power')
          ? 'low'
          : this.preference;
      this.level = normalized;
      const idx = TIER_LADDER.indexOf(normalized === 'balanced' ? 'medium' : normalized === 'ultra' ? 'high' : normalized);
      this.tier = idx >= 0 ? idx : 0;
    } else {
      const autoTier = resolveInitialAutoTier({
        touch: this.touch,
        coarsePointer: this.coarsePointer,
        hover: this.hover,
        compatibility: this.compatibility,
        softwareGl: this.softwareGl,
        gpuRenderer: this.gpuRenderer,
      });
      this.level = autoTier;
      this.tier = autoTier === 'low' ? 3 : autoTier === 'balanced' ? 1 : 0;
    }
    this.warmup = 1.5;
    this.slowTime = 0;
    this.fastTime = 0;
    this.compileHold = 0;
    this.renderScale = 1.0;
    this.reversals = 0;
    this.lastDirection = 0;
    this.oscillationLocked = false;
    return this.level;
  }

  notifyShaderCompile(holdSeconds = 1.2) {
    if (Number.isFinite(holdSeconds) && holdSeconds > 0) {
      this.compileHold = Math.max(this.compileHold, Math.min(4.0, holdSeconds));
    }
  }

  _recordDirection(dir) {
    if (this.lastDirection !== 0 && this.lastDirection !== dir) {
      this.reversals++;
      if (this.reversals >= 3) {
        this.oscillationLocked = true;
      }
    }
    this.lastDirection = dir;
  }

  observe(frameMs, active = true, renderMsOrMeta = null, maybeMeta = null) {
    const isMetaObject = renderMsOrMeta !== null && typeof renderMsOrMeta === 'object';
    const meta = isMetaObject ? renderMsOrMeta : maybeMeta;
    const renderMs = isMetaObject ? (renderMsOrMeta.renderMs ?? null) : renderMsOrMeta;
    if (!active || this.preference !== 'auto' || !Number.isFinite(frameMs) || frameMs <= 0 || frameMs > 250) {
      return null;
    }
    const dt = frameMs / 1000;
    if (this.warmup > 0) {
      this.warmup -= dt;
      return null;
    }

    // PERF-001 / PERF-004: Ignore shader compilation frames and post-compile settle hold
    if (meta?.compiling || (Number.isFinite(meta?.compileMs) && meta.compileMs > 4)) {
      this.compileHold = Math.max(this.compileHold, 0.35);
      return null;
    }
    if (this.compileHold > 0) {
      this.compileHold = Math.max(0, this.compileHold - dt);
      return null;
    }

    // Ignore external 30Hz compositor / VSync throttling when CPU/GPU render work is fast
    const gpuMs = Number.isFinite(meta?.gpuMs) ? meta.gpuMs : null;
    if (
      Number.isFinite(renderMs) &&
      renderMs >= 0 &&
      renderMs < 14 &&
      frameMs <= 42 &&
      (gpuMs === null || gpuMs < 14)
    ) {
      this.slowTime = Math.max(0, this.slowTime - dt);
      if (this.allowRecovery && !this.oscillationLocked && this.tier > 0 && frameMs <= 14.2 && renderMs <= 8.5 && (gpuMs === null || gpuMs <= 8.0)) {
        this.fastTime += dt;
        if (this.fastTime >= 8.0) {
          this.fastTime = 0;
          this.slowTime = 0;
          this.tier = Math.max(0, this.tier - 1);
          this.level = TIER_LADDER[this.tier];
          if (this.dynamicScale) this.renderScale = Math.min(1.0, Number((this.renderScale + 0.1).toFixed(2)));
          this._recordDirection(1);
          return this.level;
        }
      } else {
        this.fastTime = Math.max(0, this.fastTime - dt * 0.5);
      }
      return null;
    }

    // Legacy default one-way behavior stays locked once level === 'low' unless allowRecovery is enabled
    if (this.level === 'low' && !this.allowRecovery) return null;

    if (frameMs > 29) {
      this.fastTime = 0;
      this.slowTime += dt;
      if (this.dynamicScale && this.renderScale > 0.7 && this.slowTime >= 0.45) {
        this.renderScale = Math.max(0.7, Number((this.renderScale - 0.1).toFixed(2)));
      }
    } else {
      this.slowTime = Math.max(0, this.slowTime - dt * 2);
    }

    if (this.tier === 0 && this.slowTime >= 1.1) {
      this.tier = 1;
      this.level = 'medium';
      this._recordDirection(-1);
      return 'medium';
    }
    if (this.tier === 1 && this.slowTime >= 1.85) {
      this.tier = 2;
      this.level = 'reduced';
      this._recordDirection(-1);
      return 'reduced';
    }
    if (this.tier < 3 && this.slowTime >= 2.75) {
      this.tier = 3;
      this.level = 'low';
      this.slowTime = 0;
      this._recordDirection(-1);
      return 'low';
    }
    return null;
  }
}
