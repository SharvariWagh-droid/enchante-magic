import { THRESHOLDS } from '../gestureConfig';
import type { Vec2 } from '../../core/math';

export interface CircleResult {
  center: Vec2;
  radius: number;
  /** +1 clockwise on screen, -1 counter-clockwise */
  direction: 1 | -1;
}

interface Sample {
  x: number;
  y: number;
  t: number;
}

/**
 * Recognises a circle from the *trajectory* of a fingertip (not from a static
 * pose). It looks for the shortest recent window of the path that sweeps at
 * least ~330° around its own centroid with a roughly constant radius.
 */
export class CircleDetector {
  private pts: Sample[] = [];
  private lastPointT = 0;
  private cooldownUntil = 0;
  /** 0..1 progress of the best partial circle, for UI feedback */
  progress = 0;
  cfg = THRESHOLDS.circle;

  reset() {
    this.pts = [];
    this.progress = 0;
  }

  get path(): readonly Sample[] {
    return this.pts;
  }

  update(p: Vec2 | null, palmSize: number, frameH: number, t: number): CircleResult | null {
    if (!p) {
      if (t - this.lastPointT > this.cfg.dropoutMs) this.reset();
      return null;
    }
    this.lastPointT = t;
    if (t < this.cooldownUntil) {
      this.pts = [];
      return null;
    }
    const lastS = this.pts[this.pts.length - 1];
    // ignore sub-pixel jitter so a still finger never accumulates "sweep"
    if (lastS && Math.hypot(p.x - lastS.x, p.y - lastS.y) < palmSize * 0.03) return null;
    this.pts.push({ x: p.x, y: p.y, t });
    while (this.pts.length && t - this.pts[0].t > this.cfg.maxDurationMs) this.pts.shift();

    const n = this.pts.length;
    if (n < 8) {
      this.progress = 0;
      return null;
    }
    const minR = Math.max(this.cfg.minRadiusPalms * palmSize, this.cfg.minRadiusFrame * frameH);
    const maxR = this.cfg.maxRadiusFrame * frameH;
    let best = 0;

    let sx = 0;
    let sy = 0;
    for (let i = n - 1; i >= 0; i--) {
      sx += this.pts[i].x;
      sy += this.pts[i].y;
      const count = n - i;
      if (count < 8) continue;
      const cx = sx / count;
      const cy = sy / count;
      // radius statistics
      let rSum = 0;
      let rSq = 0;
      for (let k = i; k < n; k++) {
        const r = Math.hypot(this.pts[k].x - cx, this.pts[k].y - cy);
        rSum += r;
        rSq += r * r;
      }
      const rMean = rSum / count;
      if (rMean < minR || rMean > maxR) continue;
      const rStd = Math.sqrt(Math.max(rSq / count - rMean * rMean, 0));
      if (rStd / rMean > this.cfg.maxRadiusVariation) continue;
      // signed sweep around the centroid
      let sweep = 0;
      let ok = true;
      let prevA = Math.atan2(this.pts[i].y - cy, this.pts[i].x - cx);
      for (let k = i + 1; k < n; k++) {
        const a = Math.atan2(this.pts[k].y - cy, this.pts[k].x - cx);
        let d = a - prevA;
        if (d > Math.PI) d -= 2 * Math.PI;
        if (d < -Math.PI) d += 2 * Math.PI;
        if (Math.abs(d) > this.cfg.maxStepRad) {
          ok = false;
          break;
        }
        sweep += d;
        prevA = a;
      }
      if (!ok) continue;
      best = Math.max(best, Math.abs(sweep) / this.cfg.minSweep);
      if (Math.abs(sweep) >= this.cfg.minSweep) {
        this.cooldownUntil = t + this.cfg.cooldownMs;
        this.pts = [];
        this.progress = 1;
        return { center: { x: cx, y: cy }, radius: rMean, direction: sweep > 0 ? 1 : -1 };
      }
    }
    this.progress = Math.min(best, 0.99);
    return null;
  }
}
