import { THRESHOLDS } from '../gestureConfig';
import { angleDiff, type Vec2 } from '../../core/math';

interface Sample {
  x: number;
  y: number;
  t: number;
}

/**
 * Detects a hand *sweeping across* a target (the flower): the path must start
 * outside it on one side, pass close to its centre, and leave on the far side.
 * Positions are stored relative to the target so it works while the flower
 * itself moves with the other hand.
 */
export class StrokeDetector {
  private buf: Sample[] = [];
  private cooldownUntil = 0;
  cfg = THRESHOLDS.stroke;

  reset() {
    this.buf = [];
  }

  update(point: Vec2 | null, target: { center: Vec2; radius: number } | null, t: number): { direction: Vec2 } | null {
    if (!point || !target) {
      this.buf = [];
      return null;
    }
    const R = target.radius;
    this.buf.push({ x: point.x - target.center.x, y: point.y - target.center.y, t });
    while (this.buf.length && t - this.buf[0].t > this.cfg.windowMs) this.buf.shift();
    if (t < this.cooldownUntil || this.buf.length < 3) return null;

    const b = this.buf[this.buf.length - 1];
    const bd = Math.hypot(b.x, b.y);
    if (bd < this.cfg.outside * R) return null;
    const ba = Math.atan2(b.y, b.x);

    // walk backwards looking for a start point on the opposite side
    let closest = bd;
    for (let i = this.buf.length - 2; i >= 0; i--) {
      const a = this.buf[i];
      const ad = Math.hypot(a.x, a.y);
      closest = Math.min(closest, ad);
      if (ad < this.cfg.outside * R) continue;
      const angle = Math.abs(angleDiff(Math.atan2(a.y, a.x), ba));
      const travel = Math.hypot(b.x - a.x, b.y - a.y);
      if (
        angle >= (this.cfg.minAngleDeg * Math.PI) / 180 &&
        travel >= this.cfg.minTravel * R &&
        closest <= this.cfg.through * R
      ) {
        this.cooldownUntil = t + this.cfg.cooldownMs;
        this.buf = [];
        const l = travel || 1;
        return { direction: { x: (b.x - a.x) / l, y: (b.y - a.y) / l } };
      }
    }
    return null;
  }
}
