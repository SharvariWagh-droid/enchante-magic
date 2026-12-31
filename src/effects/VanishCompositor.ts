import { smoothstep } from '../core/math';
import type { SegmentationFrame } from '../vision/VisionEngine';

/** widest grid the compositor's per-cell pass works on */
const WORK_W = 320;

export interface EdgeSample {
  u: number;
  v: number;
  /** outward unit normal in raw (un-mirrored) normalised space */
  nx: number;
  ny: number;
}

function canvas(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}

/**
 * Real-time "invisibility" compositor working in raw (un-mirrored) video space.
 *
 *  - Learns a clean background plate continuously from pixels that even a
 *    DILATED person mask says are background (hair, blur and the soft rim
 *    never get printed into the plate).
 *  - Areas never seen (behind you) are filled by continuing the room from
 *    both sides of you, row by row, softened (see fillPlate).
 *  - Output = live camera, with (dilated person × burned) replaced by the
 *    plate. The burn threshold sweeps through a noise field, so you burn away
 *    organically; the burning edge is exported for glow and particle emission.
 *  - Fully vanished, the replaced region is the whole dilated person at full
 *    opacity: zero person pixels reach the screen.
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
  edgeSamples: EdgeSample[] = [];
  /** samples on the person's outer silhouette (for the opening flare) */
  outlineSamples: EdgeSample[] = [];
  /** dilated person confidence, used to keep the person out of the plate */
  private dil: Float32Array | null = null;
  private tmp: Float32Array | null = null;
  /** true once the dissolve has fully consumed the person: nothing of them is drawn */
  hidden = false;
  /** colour scheme of the burning edge */
  edgeMode: 'fire' | 'gold' = 'fire';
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
    this.out.width = vw;
    this.out.height = vh;
    const pw = Math.round(vw / 2);
    const ph = Math.round(vh / 2);
    // the person layer only ever holds the (half-resolution) plate: keep it at
    // half resolution too, a quarter of the pixels to clear, fill and mask
    for (const c of [this.plate, this.hole, this.filled, this.person]) {
      c.width = pw;
      c.height = ph;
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
    this.dil = new Float32Array(mw * mh);
    this.tmp = new Float32Array(mw * mh);
    this.plateCoverage = 0;
  }

  private small: Float32Array | null = null;
  private dirty = true;
  private lastVideo: unknown = null;
  private lastGlow = false;
  /**
   * The segmenter returns a mask at camera resolution (e.g. 960×540 = half a
   * million cells). Everything here is soft-edged and upscaled with smoothing
   * anyway, so work on a box-averaged grid at most WORK_W cells wide: about
   * 9× less work per frame with no visible difference.
   */
  private workingMask(seg: SegmentationFrame): SegmentationFrame {
    const f = Math.ceil(seg.width / WORK_W);
    if (f <= 1) return seg;
    const w = Math.floor(seg.width / f);
    const h = Math.floor(seg.height / f);
    if (!this.small || this.small.length !== w * h) this.small = new Float32Array(w * h);
    const out = this.small;
    const src = seg.mask;
    const inv = 1 / (f * f);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let acc = 0;
        for (let j = 0; j < f; j++) {
          const row = (y * f + j) * seg.width + x * f;
          for (let i = 0; i < f; i++) acc += src[row + i];
        }
        out[y * w + x] = acc * inv;
      }
    }
    return { mask: out, width: w, height: h };
  }

  private sample(mask: Float32Array, x: number, y: number, mw: number, mh: number, k: number): EdgeSample {
    const xa = Math.max(0, x - k);
    const xb = Math.min(mw - 1, x + k);
    const ya = Math.max(0, y - k);
    const yb = Math.min(mh - 1, y + k);
    // confidence falls off outward, so the outward normal is minus the gradient
    const gx = mask[y * mw + xa] - mask[y * mw + xb];
    const gy = mask[ya * mw + x] - mask[yb * mw + x];
    const l = Math.hypot(gx, gy);
    return { u: x / mw, v: y / mh, nx: l > 0.05 ? gx / l : 0, ny: l > 0.05 ? gy / l : 0 };
  }

  /** 0..1, the fraction of the frame whose background has actually been seen */
  get coverage() {
    return this.plateCoverage;
  }

  /**
   * @param progress 0 = fully visible … 1 = fully vanished
   */
  process(video: HTMLVideoElement | ImageBitmap, seg: SegmentationFrame | null, progress: number, emitBudget: number, now: number) {
    const vw = video instanceof ImageBitmap ? video.width : video.videoWidth;
    const vh = video instanceof ImageBitmap ? video.height : video.videoHeight;
    if (!vw || !vh) return;
    this.ensureSize(vw, vh);
    if (!seg) return;
    const { width: mw, height: mh, mask } = this.workingMask(seg);
    this.ensureMask(mw, mh);
    const md = this.maskData!.data;
    const vd = this.visData!.data;
    const ed = this.edgeData!.data;
    const noise = this.noise!;
    const p = progress * 1.12 - 0.06;
    // Max-filter the confidence so hair, motion blur and the soft rim never
    // leak into the learned background plate (the source of "ghost" outlines).
    const dil = this.dil!;
    const tmp = this.tmp!;
    const R = Math.max(2, Math.round(mw * 0.018));
    for (let y = 0; y < mh; y++) {
      const row = y * mw;
      for (let x = 0; x < mw; x++) {
        let m = 0;
        const a = Math.max(0, x - R);
        const b = Math.min(mw - 1, x + R);
        for (let k = a; k <= b; k++) if (mask[row + k] > m) m = mask[row + k];
        tmp[row + x] = m;
      }
    }
    for (let x = 0; x < mw; x++) {
      for (let y = 0; y < mh; y++) {
        let m = 0;
        const a = Math.max(0, y - R);
        const b = Math.min(mh - 1, y + R);
        for (let k = a; k <= b; k++) if (tmp[k * mw + x] > m) m = tmp[k * mw + x];
        dil[y * mw + x] = m;
      }
    }
    this.edgeSamples = [];
    this.outlineSamples = [];
    let u0 = 1;
    let v0 = 1;
    let u1 = 0;
    let v1 = 0;
    let personPixels = 0;
    let seenCells = 0;
    let cx = 0;
    let cy = 0;
    const seen = this.seen!;
    const learnRate = now < this.learnBoostUntil ? 0.5 : 0.08;
    const sampleP = emitBudget > 0 ? Math.min(1, emitBudget / 400) : 0;
    const gold = this.edgeMode === 'gold';
    const step = 2;
    for (let y = 0; y < mh; y++) {
      const vy = y / mh;
      for (let x = 0; x < mw; x++) {
        const i = y * mw + x;
        const conf = mask[i];
        const o = i * 4;
        // background plate learns only where even the dilated mask is clear
        md[o + 3] = smoothstep(0.03, 0.2, dil[i]) * 255;
        const bg = 1 - md[o + 3] / 255;
        if (bg > 0) seen[i] = Math.min(1, seen[i] + bg * learnRate);
        if (seen[i] > 0.6) seenCells++;
        const person = smoothstep(0.3, 0.7, conf);
        if (person > 0.5) {
          personPixels++;
          cx += x;
          cy += y;
          const u = x / mw;
          if (u < u0) u0 = u;
          if (u > u1) u1 = u;
          if (vy < v0) v0 = vy;
          if (vy > v1) v1 = vy;
        }
        // dissolve rises from the feet: lower pixels have smaller thresholds
        const d = noise[i] * 0.7 + (1 - vy) * 0.3;
        const keep = smoothstep(p - 0.025, p + 0.025, d);
        const vis = person * keep;
        // what gets replaced by the background plate: the burned part of the
        // DILATED person region, so hair and the soft rim go with the body
        vd[o + 3] = md[o + 3] * (1 - keep);
        // burning front: e > 0 is the still-standing side
        const e = d - p;
        const glow = person * Math.max(0, 1 - Math.abs(e - 0.005) / 0.022);
        const charK = gold ? 0 : person * Math.max(0, 1 - Math.abs(e - 0.04) / 0.028);
        if (glow > 0.02 || charK > 0.02) {
          if (glow >= charK) {
            if (gold) {
              ed[o] = 230 + glow * 25;
              ed[o + 1] = 175 + glow * 70;
              ed[o + 2] = 80 + glow * 150;
            } else {
              // orange → white-hot at the very front
              ed[o] = 255;
              ed[o + 1] = 110 + glow * 130;
              ed[o + 2] = 20 + glow * 150;
            }
            ed[o + 3] = Math.min(1, glow * 1.3) * 255;
          } else {
            // charred, smouldering rim just ahead of the flames
            ed[o] = 70 + charK * 40;
            ed[o + 1] = 22 + charK * 8;
            ed[o + 2] = 6;
            ed[o + 3] = charK * 0.85 * 255;
          }
          if (glow > 0.4 && Math.random() < sampleP * 0.03) this.edgeSamples.push(this.sample(mask, x, y, mw, mh, step));
        } else {
          ed[o + 3] = 0;
        }
        // silhouette rim of the still-visible person
        if (sampleP > 0 && conf > 0.4 && conf < 0.6 && vis > 0.3 && Math.random() < sampleP * 0.05) {
          this.outlineSamples.push(this.sample(mask, x, y, mw, mh, step));
        }
      }
    }
    // Where the mask has no gradient (the dissolve front inside the body), push
    // outward from the body's centre instead.
    if (personPixels > 0) {
      cx /= personPixels * mw;
      cy /= personPixels * mh;
      for (const s of this.edgeSamples) {
        const dx = s.u - cx;
        const dy = s.v - cy;
        const l = Math.hypot(dx, dy) || 1;
        const nx = s.nx + (dx / l) * 0.8;
        const ny = s.ny + (dy / l) * 0.8;
        const n = Math.hypot(nx, ny) || 1;
        s.nx = nx / n;
        s.ny = ny / n;
      }
    }
    this.hidden = progress >= 0.999;
    this.dirty = true;
    this.personBox = personPixels > 50 ? { u0, v0, u1, v1 } : null;
    this.updateRegion(now);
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
    // While invisible, keep adapting to lighting but slowly, so a mask miss on
    // a single frame cannot print the person into the plate.
    this.plateG.globalAlpha = this.plateCoverage < 0.01 ? 1 : boost ? 0.5 : progress > 0 ? 0.05 : 0.12;
    this.plateG.drawImage(this.hole, 0, 0);
    this.plateG.globalAlpha = 1;
    this.plateCoverage = seenCells / (mw * mh);
  }

  /**
   * The part of the frame (raw video px) where the composite differs from the
   * live camera: the person's box, joined with the previous one (so a moving
   * person stays inside it) plus a wide margin for the dilation, the rim and
   * the flames. Outside it the room is shown LIVE, at the full frame rate,
   * instead of at the (slower) rate of the mask model. null = use the whole
   * composite (no person found for a while: the safe, old behaviour).
   */
  region: { x: number; y: number; w: number; h: number } | null = null;
  private prevBox: { u0: number; v0: number; u1: number; v1: number } | null = null;
  private boxAt = -1e9;
  private updateRegion(now: number) {
    const b = this.personBox;
    if (!b) {
      // a missed mask keeps the last region briefly; then fall back to all of it
      if (now - this.boxAt > 1200) this.region = null;
      return;
    }
    const p = this.prevBox && now - this.boxAt < 400 ? this.prevBox : b;
    this.prevBox = b;
    this.boxAt = now;
    const m = 0.08;
    const u0 = Math.max(0, Math.min(b.u0, p.u0) - m);
    const v0 = Math.max(0, Math.min(b.v0, p.v0) - m * 1.4);
    const u1 = Math.min(1, Math.max(b.u1, p.u1) + m);
    const v1 = Math.min(1, Math.max(b.v1, p.v1) + m);
    this.region = { x: u0 * this.vw, y: v0 * this.vh, w: (u1 - u0) * this.vw, h: (v1 - v0) * this.vh };
  }

  private scan: HTMLCanvasElement | null = null;
  private scanAt = -1e9;
  /**
   * Fill the never-seen parts of the plate (the room right behind you, when
   * you never stepped away). The wall, curtain or shelf behind a person
   * almost always continues from both sides, so each row is filled by
   * blending the nearest seen colours to its left and right (and, where a
   * whole row is unseen, from the rows above and below), on a small grid
   * that is then upscaled smoothly. Much more convincing than an averaged
   * blur, which left a dark smudge in your shape. Refreshed ~2×/s: reading the
   * plate back from the GPU waits for everything drawn before it (40-90 ms on an
   * Iris Xe), and the unseen parts of the room change slowly.
   */
  private fillPlate() {
    const now = performance.now();
    const pw = this.plate.width;
    const ph = this.plate.height;
    const SW = Math.max(16, Math.round(pw / 5));
    const SH = Math.max(9, Math.round((ph / pw) * SW));
    if (!this.scan || this.scan.width !== SW || this.scan.height !== SH) {
      this.scan = canvas(SW, SH);
      this.scanAt = -1e9;
    }
    if (now - this.scanAt > 450) {
      this.scanAt = now;
      const sg = this.scan.getContext('2d', { willReadFrequently: true })!;
      sg.globalCompositeOperation = 'copy';
      sg.imageSmoothingQuality = 'medium';
      sg.drawImage(this.plate, 0, 0, SW, SH);
      sg.globalCompositeOperation = 'source-over';
      const img = sg.getImageData(0, 0, SW, SH);
      const d = img.data;
      const ok = new Uint8Array(SW * SH);
      // un-premultiply the partly seen cells, mark the well-seen ones
      for (let i = 0; i < SW * SH; i++) {
        const a = d[i * 4 + 3];
        if (a > 150) ok[i] = 1;
        if (a > 0 && a < 255) {
          const k = 255 / a;
          d[i * 4] = Math.min(255, d[i * 4] * k);
          d[i * 4 + 1] = Math.min(255, d[i * 4 + 1] * k);
          d[i * 4 + 2] = Math.min(255, d[i * 4 + 2] * k);
        }
      }
      const rowDone = new Uint8Array(SH);
      for (let y = 0; y < SH; y++) {
        const row = y * SW;
        let any = false;
        for (let x = 0; x < SW; x++) if (ok[row + x]) any = true;
        if (!any) continue;
        rowDone[y] = 1;
        let x = 0;
        while (x < SW) {
          if (ok[row + x]) {
            x++;
            continue;
          }
          const a = x - 1;
          let b = x;
          while (b < SW && !ok[row + b]) b++;
          for (let k = x; k < b; k++) {
            const t = a < 0 ? 1 : b >= SW ? 0 : (k - a) / (b - a);
            const ia = (row + Math.max(0, a)) * 4;
            const ib = (row + Math.min(SW - 1, b)) * 4;
            const o = (row + k) * 4;
            for (let c = 0; c < 3; c++) {
              const va = a < 0 ? d[ib + c] : d[ia + c];
              const vb = b >= SW ? d[ia + c] : d[ib + c];
              d[o + c] = va + (vb - va) * t;
            }
            d[o + 3] = 255;
          }
          x = b;
        }
        for (let k = 0; k < SW; k++) d[(row + k) * 4 + 3] = 255;
      }
      // whole rows never seen: copy the nearest filled row
      for (let y = 0; y < SH; y++) {
        if (rowDone[y]) continue;
        let n = -1;
        for (let r = 1; r < SH && n < 0; r++) {
          if (y - r >= 0 && rowDone[y - r]) n = y - r;
          else if (y + r < SH && rowDone[y + r]) n = y + r;
        }
        for (let k = 0; k < SW; k++) {
          const o = (y * SW + k) * 4;
          if (n < 0) {
            d[o] = 26;
            d[o + 1] = 16;
            d[o + 2] = 48;
          } else {
            const q = (n * SW + k) * 4;
            d[o] = d[q];
            d[o + 1] = d[q + 1];
            d[o + 2] = d[q + 2];
          }
          d[o + 3] = 255;
        }
      }
      // diffuse the filled cells (3 passes of a 3×3 blur that only writes to
      // unseen cells) so the row fill reads as a soft continuation, not streaks
      const W4 = SW * 4;
      for (let pass = 0; pass < 3; pass++) {
        for (let y = 1; y < SH - 1; y++) {
          for (let k = 1; k < SW - 1; k++) {
            const i = y * SW + k;
            if (ok[i]) continue;
            const o = i * 4;
            for (let c = 0; c < 3; c++) {
              d[o + c] =
                (d[o + c] * 4 + d[o - 4 + c] + d[o + 4 + c] + d[o - W4 + c] * 2 + d[o + W4 + c] * 2 + d[o - W4 - 4 + c] + d[o + W4 + 4 + c]) / 12;
            }
          }
        }
      }
      sg.putImageData(img, 0, 0);
    }
    const fg = this.filledG;
    fg.globalCompositeOperation = 'copy';
    fg.imageSmoothingEnabled = true;
    fg.imageSmoothingQuality = 'high';
    fg.drawImage(this.scan, 0, 0, pw, ph);
    fg.globalCompositeOperation = 'source-over';
    fg.drawImage(this.plate, 0, 0);
  }

  /**
   * Composite into `out`: the LIVE camera everywhere, with the burned part of
   * the (dilated) person region replaced by the learned background plate, plus
   * the burning edge. Fully vanished, the whole dilated person region is plate
   * at full opacity — no pixel of the person is drawn, so no ghost can show.
   */
  compose(video: HTMLVideoElement | ImageBitmap, glow: boolean): HTMLCanvasElement {
    // Nothing new since the last call (same camera frame, same mask/dissolve
    // state): the previous output is still exact. A live <video> element
    // changes under the same object, so it is always recomposited.
    if (!this.dirty && video instanceof ImageBitmap && video === this.lastVideo && glow === this.lastGlow) return this.out;
    this.dirty = false;
    this.lastVideo = video;
    this.lastGlow = glow;
    const g = this.outG;
    const { vw, vh } = this;
    g.globalCompositeOperation = 'source-over';
    g.drawImage(video, 0, 0, vw, vh);
    if (!this.visC) return this.out;
    this.fillPlate();
    const pg = this.personG;
    const pw = this.person.width;
    const ph = this.person.height;
    pg.globalCompositeOperation = 'copy';
    pg.drawImage(this.filled, 0, 0);
    pg.globalCompositeOperation = 'destination-in';
    pg.imageSmoothingEnabled = true;
    pg.drawImage(this.visC, 0, 0, pw, ph);
    pg.globalCompositeOperation = 'source-over';
    g.imageSmoothingEnabled = true;
    g.drawImage(this.person, 0, 0, vw, vh);
    if (glow && this.edgeC && !this.hidden) {
      g.drawImage(this.edgeC, 0, 0, vw, vh);
      // bloom: a slightly larger additive copy reads as heat without ctx.filter
      g.globalCompositeOperation = 'lighter';
      g.globalAlpha = 0.45;
      g.drawImage(this.edgeC, -vw * 0.006, -vh * 0.006, vw * 1.012, vh * 1.012);
      g.globalAlpha = 1;
      g.globalCompositeOperation = 'source-over';
    }
    return this.out;
  }

  reset() {
    this.region = null;
    this.prevBox = null;
    this.plateCoverage = 0;
    this.seen?.fill(0);
    this.plateG.clearRect(0, 0, this.plate.width, this.plate.height);
    this.hidden = false;
  }
}
