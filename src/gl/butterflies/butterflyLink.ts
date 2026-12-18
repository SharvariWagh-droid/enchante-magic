/**
 * A spell's handle on a swarm of 3D butterflies. Light (no three.js): loads in the
 * background; until it is ready (or without WebGL) `ready` is false and the spell
 * keeps its 2D butterflies.
 */
import { loadGL } from '../glHost';
import type { ButterflyGL, ButterflyPose } from './ButterflyGL';

export function preloadButterflyGL() {
  void loadGL().catch(() => undefined);
  void import('./ButterflyGL').catch(() => undefined);
}

export class ButterflyLink {
  private gl: ButterflyGL | null = null;
  private disposed = false;

  /** `inline`: stamped into a 2D drawing with drawInto() (e.g. behind the person) */
  constructor(max = 256, inline = false) {
    void Promise.all([loadGL(), import('./ButterflyGL')])
      .then(([gl, mod]) => {
        const layer = gl.getGLLayer();
        if (layer && !this.disposed) this.gl = new mod.ButterflyGL(layer, max, inline);
      })
      .catch((err) => console.warn('[enchanté] 3D butterflies unavailable', err));
  }

  get ready() {
    return this.gl !== null;
  }

  set(list: ButterflyPose[]) {
    this.gl?.set(list);
  }

  drawInto(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
    return this.gl?.drawInto(g, x, y, w, h) ?? false;
  }

  hide() {
    this.gl?.hide();
  }

  dispose() {
    this.disposed = true;
    this.gl?.dispose();
    this.gl = null;
  }
}
