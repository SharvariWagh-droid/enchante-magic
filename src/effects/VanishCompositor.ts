import { smoothstep } from '../core/math';
import type { SegmentationFrame } from '../vision/VisionEngine';

function canvas(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}

/**
 * Real-time "invisibility" compositor working in raw (un-mirrored) video space.
 *
 *  - Learns a clean background plate continuously from pixels the
 *    segmentation model says are *not* the person.
 *  - Areas never seen (behind you) are filled with pull-push inpainting:
 *    an alpha-weighted image pyramid that smears surrounding colours in.
 *  - The visible person = video × (person mask × dissolve mask). The dissolve
 *    threshold sweeps through a noise field, so you burn away organically,
 *    and the burning edge is exported for glow and particle emission.
 */
export class VanishCompositor {
  readonly out: HTMLCanvasElement;
  private outG: CanvasRenderingContext2D;
  private plate: HTMLCanvasElement;
  private plateG: CanvasRenderingContext2D;
  private hole: HTMLCanvasElement;
  private holeG: CanvasRenderingContext2D;
  private filled: HTMLCanvasElement;
  private filledG: CanvasRenderingContext2D;
  private pyramid: HTMLCanvasElement[] = [];
  private person: HTMLCanvasElement;
  private personG: CanvasRenderingContext2D;
  private maskC: HTMLCanvasElement | null = null;
  private visC: HTMLCanvasElement | null = null;
  private edgeC: HTMLCanvasElement | null = null;
  private maskData: ImageData | null = null;
  private visData: ImageData | null = null;
  private edgeData: ImageData | null = null;
  private noise: Float32Array | null = null;
  private plateCoverage = 0;
  /** per mask-cell confidence (0..1) that the background there has been seen */
  private seen: Float32Array | null = null;
  /** boosted learning while the user steps out of frame */
  learnBoostUntil = 0;
  vw = 0;
  vh = 0;
  /** sampled burning-edge points in normalised raw coords */
  edgeSamples: { u: number; v: number }[] = [];
  /** person bounding box (normalised raw coords) from the last mask */
  personBox: { u0: number; v0: number; u1: number; v1: number } | null = null;

  constructor() {
    this.out = canvas(2, 2);
    this.outG = this.out.getContext('2d')!;
    this.plate = canvas(2, 2);
    this.plateG = this.plate.getContext('2d', { willReadFrequently: false })!;
    this.hole = canvas(2, 2);
    this.holeG = this.hole.getContext('2d')!;
    this.filled = canvas(2, 2);
    this.filledG = this.filled.getContext('2d')!;
    this.person = canvas(2, 2);
    this.personG = this.person.getContext('2d')!;
  }

  private ensureSize(vw: number, vh: number) {
    if (vw === this.vw && vh === this.vh) return;
    this.vw = vw;
    this.vh = vh;
    for (const c of [this.out, this.person]) {
      c.width = vw;
      c.height = vh;
    }
    const pw = Math.round(vw / 2);
    const ph = Math.round(vh / 2);
    for (const c of [this.plate, this.hole, this.filled]) {
      c.width = pw;
      c.height = ph;
    }
    this.pyramid = [];
    let w = pw;
    let h = ph;
    while (w > 6 && h > 6) {
      w = Math.max(2, Math.round(w / 2));
      h = Math.max(2, Math.round(h / 2));
      this.pyramid.push(canvas(w, h));
    }
    this.plateCoverage = 0;
  }

  private ensureMask(mw: number, mh: number) {
    if (this.maskC && this.maskC.width === mw && this.maskC.height === mh) return;
    this.maskC = canvas(mw, mh);
    this.visC = canvas(mw, mh);
    this.edgeC = canvas(mw, mh);
    this.maskData = new ImageData(mw, mh);
    this.visData = new ImageData(mw, mh);
    this.edgeData = new ImageData(mw, mh);
    // smooth value noise (sum of octaves) for an organic dissolve
    const n = new Float32Array(mw * mh);
    const octave = (cell: number, amp: number) => {
      const gw = Math.ceil(mw / cell) + 2;
      const gh = Math.ceil(mh / cell) + 2;
      const grid = new Float32Array(gw * gh).map(() => Math.random());
      for (let y = 0; y < mh; y++) {
        for (let x = 0; x < mw; x++) {
          const gx = x / cell;
          const gy = y / cell;
          const x0 = Math.floor(gx);
          const y0 = Math.floor(gy);
          const fx = gx - x0;
          const fy = gy - y0;
          const sx = fx * fx * (3 - 2 * fx);
          const sy = fy * fy * (3 - 2 * fy);
          const a = grid[y0 * gw + x0];
          const b = grid[y0 * gw + x0 + 1];
          const c = grid[(y0 + 1) * gw + x0];
          const d = grid[(y0 + 1) * gw + x0 + 1];
          n[y * mw + x] += amp * (a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy);
        }
      }
    };
    octave(32, 0.5);
    octave(12, 0.3);
    octave(4, 0.2);
    this.noise = n;
    this.seen = new Float32Array(mw * mh);
    this.plateCoverage = 0;
  }

  /** 0..1, the fraction of the frame whose background has actually been seen */
  get coverage() {
    return this.plateCoverage;
  }

  /**
   * @param progress 0 = fully visible … 1 = fully vanished
   */
  process(video: HTMLVideoElement, seg: SegmentationFrame | null, progress: number, emitBudget: number, now: number) {
    const vw = video.videoWidth;
    const vh = video.videoHeight;
    if (!vw || !vh) return;
    this.ensureSize(vw, vh);
    if (!seg) return;
    const { width: mw, height: mh, mask } = seg;
    this.ensureMask(mw, mh);
    const md = this.maskData!.data;
    const vd = this.visData!.data;
    const ed = this.edgeData!.data;
    const noise = this.noise!;
    const p = progress * 1.12 - 0.06;
    this.edgeSamples = [];
    let u0 = 1;
    let v0 = 1;
    let u1 = 0;
    let v1 = 0;
    let personPixels = 0;
    let seenCells = 0;
    const seen = this.seen!;
    const learnRate = now < this.learnBoostUntil ? 0.5 : 0.08;
    const sampleP = emitBudget > 0 ? Math.min(1, emitBudget / 400) : 0;
    for (let y = 0; y < mh; y++) {
      const vy = y / mh;
      for (let x = 0; x < mw; x++) {
        const i = y * mw + x;
        const conf = mask[i];
        const o = i * 4;
        // generous mask for plate learning so we never learn the person's edge
        md[o + 3] = smoothstep(0.06, 0.3, conf) * 255;
        const bg = 1 - md[o + 3] / 255;
        if (bg > 0) seen[i] = Math.min(1, seen[i] + bg * learnRate);
        if (seen[i] > 0.6) seenCells++;
        const person = smoothstep(0.3, 0.7, conf);
        if (person > 0.5) {
          personPixels++;
          const u = x / mw;
          if (u < u0) u0 = u;
          if (u > u1) u1 = u;
          if (vy < v0) v0 = vy;
          if (vy > v1) v1 = vy;
        }
        // dissolve rises from the feet: lower pixels have smaller thresholds
        const d = noise[i] * 0.7 + (1 - vy) * 0.3;
        const vis = person * smoothstep(p - 0.025, p + 0.025, d);
        vd[o + 3] = vis * 255;
        const edge = person * Math.max(0, 1 - Math.abs(d - p) / 0.045);
        if (edge > 0.02) {
          ed[o] = 255;
          ed[o + 1] = 170 + edge * 80;
          ed[o + 2] = 120 + edge * 100;
          ed[o + 3] = edge * 255;
          if (edge > 0.4 && Math.random() < sampleP * 0.02) this.edgeSamples.push({ u: x / mw, v: vy });
        } else {
          ed[o + 3] = 0;
        }
      }
    }
    this.personBox = personPixels > 50 ? { u0, v0, u1, v1 } : null;
    this.maskC!.getContext('2d')!.putImageData(this.maskData!, 0, 0);
    this.visC!.getContext('2d')!.putImageData(this.visData!, 0, 0);
    this.edgeC!.getContext('2d')!.putImageData(this.edgeData!, 0, 0);

    // ---- learn the plate (background only)
    const pw = this.plate.width;
    const ph = this.plate.height;
    const hg = this.holeG;
    hg.globalCompositeOperation = 'source-over';
    hg.clearRect(0, 0, pw, ph);
    hg.drawImage(video, 0, 0, pw, ph);
    hg.globalCompositeOperation = 'destination-out';
    hg.drawImage(this.maskC!, 0, 0, pw, ph);
    hg.globalCompositeOperation = 'source-over';
    const boost = now < this.learnBoostUntil;
    this.plateG.globalAlpha = this.plateCoverage < 0.01 ? 1 : boost ? 0.5 : 0.12;
    this.plateG.drawImage(this.hole, 0, 0);
    this.plateG.globalAlpha = 1;
    this.plateCoverage = seenCells / (mw * mh);
  }

  /** Pull-push fill of never-seen plate areas. */
  private fillPlate() {
    const levels = this.pyramid;
    let src: HTMLCanvasElement = this.plate;
    for (const lv of levels) {
      const g = lv.getContext('2d')!;
      g.clearRect(0, 0, lv.width, lv.height);
      g.imageSmoothingQuality = 'medium';
      g.drawImage(src, 0, 0, lv.width, lv.height);
      src = lv;
    }
    const fg = this.filledG;
    const w = this.filled.width;
    const h = this.filled.height;
    fg.globalCompositeOperation = 'source-over';
    fg.fillStyle = '#1a1030';
    fg.fillRect(0, 0, w, h);
    for (let i = levels.length - 1; i >= 0; i--) {
      // draw coarse levels several times so partially-transparent holes become opaque
      const reps = i === levels.length - 1 ? 6 : 2;
      for (let r = 0; r < reps; r++) fg.drawImage(levels[i], 0, 0, w, h);
    }
    fg.drawImage(this.plate, 0, 0);
  }

  /** Composite background + dissolving person + glowing edge into `out`. */
  compose(video: HTMLVideoElement, glow: boolean): HTMLCanvasElement {
    const g = this.outG;
    const { vw, vh } = this;
    if (!this.visC) {
      g.drawImage(video, 0, 0, vw, vh);
      return this.out;
    }
    this.fillPlate();
    g.globalCompositeOperation = 'source-over';
    g.drawImage(this.filled, 0, 0, vw, vh);
    const pg = this.personG;
    pg.globalCompositeOperation = 'source-over';
    pg.clearRect(0, 0, vw, vh);
    pg.drawImage(video, 0, 0, vw, vh);
    pg.globalCompositeOperation = 'destination-in';
    pg.imageSmoothingEnabled = true;
    pg.drawImage(this.visC, 0, 0, vw, vh);
    pg.globalCompositeOperation = 'source-over';
    g.drawImage(this.person, 0, 0);
    if (glow && this.edgeC) {
      g.globalCompositeOperation = 'lighter';
      g.drawImage(this.edgeC, 0, 0, vw, vh);
      g.globalAlpha = 0.6;
      // a slightly larger copy reads as a soft bloom without needing ctx.filter
      g.drawImage(this.edgeC, -vw * 0.006, -vh * 0.006, vw * 1.012, vh * 1.012);
      g.globalAlpha = 1;
      g.globalCompositeOperation = 'source-over';
    }
    return this.out;
  }

  reset() {
    this.plateCoverage = 0;
    this.seen?.fill(0);
    this.plateG.clearRect(0, 0, this.plate.width, this.plate.height);
  }
}
