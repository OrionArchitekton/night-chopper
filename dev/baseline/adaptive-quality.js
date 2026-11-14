/** A session-only quality fallback. Explicit player choices are never overridden. */
export class AdaptiveQuality {
  constructor(preference = 'auto', { touch = false, compatibility = false } = {}) {
    this.touch = touch; this.compatibility = compatibility; this.reset(preference);
  }
  reset(preference = this.preference) {
    this.preference = ['auto', 'high', 'low'].includes(preference) ? preference : 'auto';
    this.level = this.preference === 'low' || (this.preference === 'auto' && (this.touch || this.compatibility)) ? 'low' : 'high';
    this.warmup = 1.5; this.slowTime = 0; return this.level;
  }
  observe(frameMs, active = true) {
    if (!active || this.preference !== 'auto' || this.level !== 'high' || !Number.isFinite(frameMs) || frameMs <= 0 || frameMs > 250) return null;
    const dt = frameMs / 1000;
    if (this.warmup > 0) { this.warmup -= dt; return null; }
    this.slowTime = Math.max(0, this.slowTime + (frameMs > 29 ? dt : -dt * 2));
    if (this.slowTime < 2.4) return null;
    this.level = 'low'; this.slowTime = 0; return this.level;
  }
}
