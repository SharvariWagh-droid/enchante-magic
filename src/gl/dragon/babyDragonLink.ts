/**
 * The Dragon Egg spell's handle on the 3D baby dragon. Light (no three.js): it loads
 * the WebGL layer and the model in the background; until they are ready (or without
 * WebGL) `ready` stays false and the spell keeps its painted 2D hatchling.
 */
import { loadGL } from '../glHost';
import type { BabyDragonColors, BabyDragonGL, BabyDragonPose } from './BabyDragonGL';

export type { BabyDragonColors, BabyDragonPose };

export function preloadBabyDragonGL() {
  void loadGL().catch(() => undefined);
  void import('./BabyDragonGL').catch(() => undefined);
}

export class BabyDragonLink {
  private gl: BabyDragonGL | null = null;
  private disposed = false;

  constructor(colors: BabyDragonColors) {
    void Promise.all([loadGL(), import('./BabyDragonGL')])
      .then(([gl, mod]) => {
        const layer = gl.getGLLayer();
        if (!layer || this.disposed) return;
        const made = new mod.BabyDragonGL(layer, colors);
        // (shown once its shaders have linked: drawn before, its first frame froze the show)
        return layer.linked().then(() => {
          if (this.disposed) made.dispose();
          else this.gl = made;
        });
      })
      .catch((err) => console.warn('[enchanté] 3D baby dragon unavailable', err));
  }

  get ready() {
    return this.gl !== null;
  }

  update(pose: BabyDragonPose) {
    this.gl?.update(pose);
  }

  drawBack(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
    return this.gl?.drawBack(g, x, y, w, h) ?? false;
  }

  drawFront(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
    return this.gl?.drawFront(g, x, y, w, h) ?? false;
  }

  dispose() {
    this.disposed = true;
    this.gl?.dispose();
    this.gl = null;
  }
}
