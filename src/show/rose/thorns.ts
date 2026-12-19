/**
 * The rose's curse: dark thorn vines that grow up out of the floor and wind
 * around the performer's body. Each vine is a helix round an elliptical
 * "torso" (from the body pose, smoothed), so it passes in front of you and
 * behind you: the parts behind are drawn behind the performer (under the
 * person mask), the parts in front over them.
 */
import { clamp } from '../../core/math';

const TAU = Math.PI * 2;

/** the body the vines wrap around, in stage px */
export interface ThornBody {
  cx: number;
  /** the neck: where the vines stop */
  top: number;
  /** the floor: where they come from (usually the bottom of the stage) */
  bottom: number;
  /** half the width of the shoulders */
  hw: number;
}

interface Vine {
  /** start angle round the body */
  a0: number;
  /** turns from the floor to the neck (sign = direction) */
  turns: number;
  /** when it starts to grow, 0..1 of the growth */
  delay: number;
  /** how high it climbs, 0..1 of the body */
  reach: number;
  /** thickness, in body half-widths */
  thick: number;
  /** how far out from the body it winds */
  rad: number;
  seed: number;
}

export interface VinePoint {
  x: number;
  y: number;
  /** >0 in front of the body, <0 behind */
  z: number;
  /** thickness, px */
  w: number;
}

const SAMPLES = 72;

export class ThornVines {
  private vines: Vine[] = [];
  /** 0..1, how far the vines have grown */
  grow = 0;
  /** 0..1, the vines shiver (you are pushing against them) */
  strain = 0;

  constructor() {
    this.reseed();
  }

  reseed() {
    const n = 6;
    this.vines = [];
    for (let i = 0; i < n; i++) {
      this.vines.push({
        a0: (i / n) * TAU + Math.random() * 0.5,
        turns: (i % 2 ? -1 : 1) * (0.9 + Math.random() * 1.3),
        delay: (i / n) * 0.35,
        reach: 0.6 + Math.random() * 0.45,
        rad: 0.85 + Math.random() * 0.35,
        thick: 0.13 + Math.random() * 0.05,
        seed: Math.random() * 100,
      });
    }
  }

  /** the points of every vine as far as it has grown (for drawing and for bursting them into petals) */
  points(body: ThornBody, time: number): VinePoint[][] {
    const out: VinePoint[][] = [];
    const H = body.bottom - body.top;
    for (const v of this.vines) {
      const g = clamp((this.grow - v.delay) / (1 - v.delay));
      if (g <= 0) continue;
      const n = Math.max(2, Math.round(SAMPLES * g));
      const pts: VinePoint[] = [];
      for (let i = 0; i <= n; i++) {
        const u = (i / SAMPLES) * v.reach;
        const th = v.a0 + u * v.turns * TAU + Math.sin(time * 0.8 + v.seed) * 0.06;
        // a little narrower at the waist, wider at the shoulders, and the vine pulls in near the neck
        const r = body.hw * v.rad * (0.95 - 0.12 * Math.sin(u * Math.PI) + (u > 0.85 ? -(u - 0.85) * 2.2 : 0));
        const shiver = this.strain * Math.sin(time * 40 + i * 1.3 + v.seed) * body.hw * 0.025;
        const wob = (Math.sin(u * 17 + v.seed) * 0.05 + Math.sin(u * 6.3 + v.seed * 2) * 0.08) * body.hw;
        pts.push({
          x: body.cx + Math.sin(th) * (r + wob) + shiver,
          y: body.bottom - u * H + Math.cos(th) * body.hw * 0.12 + Math.sin(u * 9 + v.seed) * body.hw * 0.06,
          z: Math.cos(th),
          // thick at the root, thinner toward the tip
          w: body.hw * v.thick * (1 - 0.55 * (i / n)) * (i === n ? 0.4 : 1),
        });
      }
      out.push(pts);
    }
    return out;
  }

  /**
   * Draw the parts of the vines behind the body (`side` < 0) or in front of
   * it (> 0). `curse` 0..1 makes the red glow inside the thorns pulse.
   */
  draw(g: CanvasRenderingContext2D, body: ThornBody, time: number, side: 1 | -1, alpha: number, curse: number) {
    if (this.grow <= 0 || alpha <= 0) return;
    const all = this.points(body, time);
    g.save();
    g.lineCap = 'round';
    g.lineJoin = 'round';
    for (const pts of all) {
      // runs of consecutive points on this side
      let run: VinePoint[] = [];
      const flush = () => {
        if (run.length > 1) this.stroke(g, run, side, alpha, curse, time);
        run = [];
      };
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        if (p.z * side >= -0.05) run.push(p);
        else flush();
      }
      flush();
    }
    g.restore();
  }

  private stroke(g: CanvasRenderingContext2D, run: VinePoint[], side: 1 | -1, alpha: number, curse: number, time: number) {
    const back = side < 0;
    const passes: [string, number][] = back
      ? [
          ['#070304', 1.25],
          ['#1c1410', 0.9],
        ]
      : [
          ['#030102', 1.3],
          ['#1e1512', 1],
          ['#33261e', 0.5],
          ['#57443a', 0.14],
        ];
    g.globalAlpha = alpha * (back ? 0.85 : 1);
    for (const [col, k] of passes) {
      g.strokeStyle = col;
      // the vine tapers: draw it in short chunks, each one path at its own width
      // (a handful of strokes per vine instead of one per segment)
      const CH = 6;
      for (let i0 = 0; i0 < run.length - 1; i0 += CH) {
        const i1 = Math.min(run.length - 1, i0 + CH);
        const wm = (run[i0].w + run[i1].w) / 2;
        g.lineWidth = Math.max(1, wm * k * (back ? 0.85 : 1));
        // the highlight sits on the lit (upper-left) side
        const off = col === '#57443a' || col === '#33261e' ? -wm * 0.2 : 0;
        g.beginPath();
        g.moveTo(run[i0].x + off, run[i0].y + off);
        for (let i = i0 + 1; i <= i1; i++) g.lineTo(run[i].x + off, run[i].y + off);
        g.stroke();
      }
    }
    // thorns: sharp hooked spikes along the vine, both sides alternating
    g.fillStyle = back ? '#120b08' : '#1b120c';
    for (let i = 2; i < run.length - 1; i += 2) {
      const a = run[i - 1];
      const b = run[i + 1];
      const tx = b.x - a.x;
      const ty = b.y - a.y;
      const L = Math.hypot(tx, ty) || 1;
      const nx = -ty / L;
      const ny = tx / L;
      const s = (i / 2) % 2 ? 1 : -1;
      const p = run[i];
      const len = p.w * (1.3 + 0.5 * Math.sin(i * 2.7));
      const bx = p.x + nx * s * p.w * 0.4;
      const by = p.y + ny * s * p.w * 0.4;
      g.beginPath();
      g.moveTo(bx - (tx / L) * p.w * 0.45, by - (ty / L) * p.w * 0.45);
      g.lineTo(bx + nx * s * len + (tx / L) * len * 0.45, by + ny * s * len + (ty / L) * len * 0.45);
      g.lineTo(bx + (tx / L) * p.w * 0.45, by + (ty / L) * p.w * 0.45);
      g.closePath();
      g.fill();
      // a pale glint on the thorn tip
      if (!back && i % 2) {
        g.fillStyle = '#b8a48c';
        g.fillRect(bx + nx * s * len * 0.8 + (tx / L) * len * 0.36, by + ny * s * len * 0.8 + (ty / L) * len * 0.36, 1.2, 1.2);
        g.fillStyle = '#1b120c';
      }
    }
    // the curse glows inside them: a slow red pulse along the vine
    if (curse > 0.01 && !back) {
      g.globalCompositeOperation = 'lighter';
      g.strokeStyle = '#ff1e3c';
      for (let i0 = 0; i0 < run.length - 1; i0 += 4) {
        const i1 = Math.min(run.length - 1, i0 + 4);
        const pulse = 0.5 + 0.5 * Math.sin(time * 3 - i0 * 0.35);
        g.globalAlpha = alpha * curse * 0.5 * pulse * pulse;
        g.lineWidth = Math.max(1, run[i0].w * 0.22);
        g.beginPath();
        g.moveTo(run[i0].x, run[i0].y);
        for (let i = i0 + 1; i <= i1; i++) g.lineTo(run[i].x, run[i].y);
        g.stroke();
      }
      g.globalCompositeOperation = 'source-over';
    }
    // small dark leaves now and then
    if (!back) {
      g.globalAlpha = alpha;
      for (let i = 5; i < run.length - 2; i += 11) {
        const p = run[i];
        const ang = Math.sin(i * 1.9) * 1.2 + (i % 2 ? 0.6 : -2.4);
        const L = p.w * 2.2;
        g.save();
        g.translate(p.x, p.y);
        g.rotate(ang);
        const lg = g.createLinearGradient(0, 0, L, 0);
        lg.addColorStop(0, '#0a0f08');
        lg.addColorStop(1, '#1c2616');
        g.fillStyle = lg;
        g.beginPath();
        g.moveTo(0, 0);
        g.quadraticCurveTo(L * 0.5, -L * 0.42, L, 0);
        g.quadraticCurveTo(L * 0.5, L * 0.42, 0, 0);
        g.fill();
        g.restore();
      }
    }
    g.globalAlpha = 1;
  }
}

/**
 * Break-free gesture: both arms pushed out to the sides. `spread` is the
 * distance between the two hands (or wrists) as a fraction of the frame
 * width, `headW` the head width in the same units (0 if unknown): a wide
 * push is far apart for the frame, or for the size of the person.
 */
export function pushingOut(spread: number, headW: number) {
  if (spread > 0.5) return true;
  // only a believable head counts (a tiny one is a misdetection), and never closer than 0.32
  return headW > 0.05 && spread > Math.max(0.32, headW * 4.2);
}
