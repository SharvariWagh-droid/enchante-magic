import type { Vec2 } from '../core/math';

/**
 * Maps mirrored-video pixels to stage (CSS) pixels for an object-fit: cover
 * layout. One instance is shared by everything that draws.
 */
export class View {
  /** stage size in CSS px */
  w = 1;
  h = 1;
  dpr = 1;
  videoW = 1280;
  videoH = 720;
  scale = 1;
  ox = 0;
  oy = 0;

  update(w: number, h: number, dpr: number, videoW: number, videoH: number) {
    this.w = w;
    this.h = h;
    this.dpr = dpr;
    this.videoW = videoW || 1280;
    this.videoH = videoH || 720;
    this.scale = Math.max(w / this.videoW, h / this.videoH);
    this.ox = (w - this.videoW * this.scale) / 2;
    this.oy = (h - this.videoH * this.scale) / 2;
  }

  map(p: Vec2): Vec2 {
    return { x: p.x * this.scale + this.ox, y: p.y * this.scale + this.oy };
  }

  /** video px length → stage px length */
  len(v: number) {
    return v * this.scale;
  }

  /** shorter stage dimension, handy for sizing screen-wide effects */
  get unit() {
    return Math.min(this.w, this.h);
  }
}
