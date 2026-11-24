/** A session-only quality fallback. Explicit player choices are never overridden. */
export class AdaptiveQuality {
  constructor(preference = 'auto', { touch = false, compatibility = false } = {}) {
    this.touch = touch; this.compatibility = compatibility; this.reset(preference);
  }
  reset(preference = this.preference) {
    this.preference = ['auto', 'high', 'low'].includes(preference) ? preference : 'auto';
    this.level = this.preference === 'low' || (this.preference === 'auto' && (this.touch || this.compatibility)) ? 'low' : 'high';
    this.tier = this.level === 'low' ? 3 : 0;
    this.warmup = 1.5; this.slowTime = 0; return this.level;
  }
  observe(frameMs, active = true, renderMs = null) {
    if (!active || this.preference !== 'auto' || this.level !== 'high' || !Number.isFinite(frameMs) || frameMs <= 0 || frameMs > 250) return null;
    const dt = frameMs / 1000;
    if (this.warmup > 0) { this.warmup -= dt; return null; }
    if (Number.isFinite(renderMs) && renderMs >= 0 && renderMs < 14 && frameMs <= 42) {
      this.slowTime = Math.max(0, this.slowTime - dt);
      return null;
    }
    this.slowTime = Math.max(0, this.slowTime + (frameMs > 29 ? dt : -dt * 2));
    if (this.tier === 0 && this.slowTime >= 1.1) { this.tier = 1; return 'medium'; }
    if (this.tier === 1 && this.slowTime >= 1.85) { this.tier = 2; return 'reduced'; }
    if (this.slowTime < 2.75) return null;
    this.tier = 3; this.level = 'low'; this.slowTime = 0; return this.level;
  }
}
