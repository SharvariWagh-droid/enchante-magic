import { THRESHOLDS } from '../gestureConfig';
import type { Vec2 } from '../../core/math';
import type { TrackedHand } from '../../vision/types';

export type PortalPhase = 'idle' | 'armed' | 'opening' | 'open' | 'collapse';

export interface PortalState {
  phase: PortalPhase;
  center: Vec2;
  /** px */
  radius: number;
  /** 0..1 how far the hands have pulled the portal open */
  openness: number;
}

/** Palms together → pull apart: a portal stretches between the hands. */
export class PortalDetector {
  state: PortalState = { phase: 'idle', center: { x: 0, y: 0 }, radius: 0, openness: 0 };
  private closeSince = 0;
  private lostAt = 0;
  cfg = THRESHOLDS.portal;

  update(left: TrackedHand | null, right: TrackedHand | null, t: number): PortalState {
    const s = this.state;
    const ok = left && right && !(left.stale && right.stale);
    if (!ok) {
      if (s.phase !== 'idle') {
        if (!this.lostAt) this.lostAt = t;
        if (t - this.lostAt > 650) {
          s.phase = s.phase === 'open' || s.phase === 'opening' ? 'collapse' : 'idle';
          this.lostAt = 0;
        }
      }
      this.closeSince = 0;
      return s;
    }
    this.lostAt = 0;
    const size = (left!.size + right!.size) / 2;
    const dpx = Math.hypot(left!.palm.x - right!.palm.x, left!.palm.y - right!.palm.y);
    const d = dpx / size;
    const notFist = left!.features.shape !== 'fist' && right!.features.shape !== 'fist';
    s.center = { x: (left!.palm.x + right!.palm.x) / 2, y: (left!.palm.y + right!.palm.y) / 2 };

    switch (s.phase) {
      case 'idle':
      case 'collapse':
        if (d < this.cfg.closeStart && notFist) {
          if (!this.closeSince) this.closeSince = t;
          if (t - this.closeSince >= this.cfg.armMs) {
            s.phase = 'armed';
            s.openness = 0;
          }
        } else this.closeSince = 0;
        break;
      case 'armed':
        if (d > this.cfg.closeStart + 0.3) s.phase = 'opening';
        break;
      case 'opening':
      case 'open':
        s.radius = dpx * 0.42;
        s.openness = Math.min(Math.max((d - this.cfg.closeStart) / (this.cfg.openAt - this.cfg.closeStart), 0), 1);
        if (s.openness >= 1) s.phase = 'open';
        if (d < this.cfg.collapseAt) {
          s.phase = 'collapse';
          this.closeSince = 0;
        }
        break;
    }
    return s;
  }

  reset() {
    this.state = { phase: 'idle', center: { x: 0, y: 0 }, radius: 0, openness: 0 };
    this.closeSince = 0;
  }
}
