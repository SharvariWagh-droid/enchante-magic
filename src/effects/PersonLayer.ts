import type { SegmentationFrame } from '../vision/VisionEngine';

/**
 * The live performer, cut out of the camera image with the segmentation mask.
 *
 * Used for "behind the user" magic: a spell paints a scene over the camera,
 * then this layer is drawn on top so the person stays in front of it.
 *
 * Cheap by design: the mask is box-averaged into a small alpha canvas (at
 * most MASK_W wide) and upscaled with smoothing, which also feathers the edge.
 * The mask is rebuilt only when a new one arrives; the picture inside it is the live
 * camera image whenever a <video> is given (redrawn on every new camera frame), so the
 * person moves smoothly at the camera's own rate and in its full quality, not at the
 * slower rate of the segmentation model.
 */
const MASK_W = 320;

export class PersonLayer {
  private out = document.createElement('canvas');
  private outG = this.out.getContext('2d')!;
  private mask = document.createElement('canvas');
  private maskG = this.mask.getContext('2d')!;
  private data: ImageData | null = null;
  private lastSeg: SegmentationFrame | null = null;
  private lastSrc: unknown = null;
  private lastTime = -1;
  private fade: CanvasGradient | null = null;
  private fadeH = 0;
  /** fraction of the frame that is person, from the last mask (0..1) */
  coverage = 0;
  /** where the person stands across the frame (0 left … 1 right, un-mirrored like the
   *  video), from the last mask; null when too little of the frame is person */
  centreX: number | null = null;

  /**
   * The cut-out at camera resolution (un-mirrored, like the video), or null
   * when there is no mask yet.
   */
  get(seg: SegmentationFrame | null, src: HTMLVideoElement | ImageBitmap, vw: number, vh: number): HTMLCanvasElement | null {
    if (!seg || !vw || !vh) return null;
    const time = src instanceof HTMLVideoElement ? src.currentTime : -1;
    if (seg === this.lastSeg && src === this.lastSrc && time === this.lastTime && this.out.width === vw) return this.out;
    if (seg !== this.lastSeg) this.buildMask(seg);
    this.lastSeg = seg;
    this.lastSrc = src;
    this.lastTime = time;
    if (this.out.width !== vw || this.out.height !== vh) {
      this.out.width = vw;
      this.out.height = vh;
    }
    const g = this.outG;
    g.globalCompositeOperation = 'source-over';
    g.clearRect(0, 0, vw, vh);
    g.imageSmoothingEnabled = true;
    g.drawImage(this.mask, 0, 0, vw, vh);
    g.globalCompositeOperation = 'source-in';
    g.drawImage(src, 0, 0, vw, vh);
    // the body melts away at the bottom of the picture instead of ending on a
    // hard line where the camera image stops (worlds continue below it)
    g.globalCompositeOperation = 'destination-out';
    if (!this.fade || this.fadeH !== vh) {
      this.fadeH = vh;
      this.fade = g.createLinearGradient(0, vh * 0.86, 0, vh);
      this.fade.addColorStop(0, 'rgba(0,0,0,0)');
      this.fade.addColorStop(1, 'rgba(0,0,0,1)');
    }
    g.fillStyle = this.fade;
    g.fillRect(0, vh * 0.86, vw, vh * 0.14);
    g.globalCompositeOperation = 'source-over';
    return this.out;
  }

  private buildMask(seg: SegmentationFrame) {
    const f = Math.max(1, Math.ceil(seg.width / MASK_W));
    const w = Math.floor(seg.width / f);
    const h = Math.floor(seg.height / f);
    if (this.mask.width !== w || this.mask.height !== h) {
      this.mask.width = w;
      this.mask.height = h;
      this.data = null;
    }
    if (!this.data) this.data = this.maskG.createImageData(w, h);
    const px = this.data.data;
    const src = seg.mask;
    const inv = 1 / (f * f);
    let sum = 0;
    let solid = 0;
    let solidX = 0;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let acc = 0;
        for (let j = 0; j < f; j++) {
          const row = (y * f + j) * seg.width + x * f;
          for (let i = 0; i < f; i++) acc += src[row + i];
        }
        const a = acc * inv;
        sum += a;
        // confident pixels solid, a soft rim kept soft; the unsure fringe (where
        // the room behind shows through as a halo) is dropped (a clean edge: the
        // cut-out starts at even odds, never on the room's side of the line)
        const k = a < 0.5 ? 0 : a > 0.85 ? 1 : (a - 0.5) / 0.35;
        solid += k;
        solidX += k * x;
        const o = (y * w + x) * 4;
        px[o] = px[o + 1] = px[o + 2] = 255;
        px[o + 3] = Math.round(k * 255);
      }
    }
    this.coverage = sum / (w * h);
    this.centreX = solid > w * h * 0.014 ? solidX / solid / Math.max(1, w - 1) : null;
    this.maskG.putImageData(this.data, 0, 0);
  }

  reset() {
    this.lastSeg = null;
    this.lastSrc = null;
    this.lastTime = -1;
    this.coverage = 0;
    this.centreX = null;
  }
}
