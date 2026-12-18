import type { Vec2 } from '../core/math';

/** the least fraction of the camera's width that stays on screen */
export const MIN_VISIBLE = 0.92;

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
    // object-fit: cover — but never crop away more than (1 - MIN_VISIBLE) of
    // the camera's width: on a portrait tablet a 16:9 camera would otherwise
    // show only its middle third, and hands near the sides would leave the
    // picture while still being tracked. The spare area is filled by the
    // renderer with a soft, blurred extension of the camera.
    const cover = Math.max(w / this.videoW, h / this.videoH);
    this.scale = Math.min(cover, w / (MIN_VISIBLE * this.videoW));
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

  /** true when the camera does not cover the whole stage (portrait screens) */
  get letterboxed() {
    return this.videoH * this.scale < this.h - 1 || this.videoW * this.scale < this.w - 1;
  }

  /** shorter stage dimension, handy for sizing screen-wide effects */
  get unit() {
    return Math.min(this.w, this.h);
  }
}
