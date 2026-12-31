/**
 * A spell's handle on a 3D legendary beast. Light (no three.js): it loads the
 * WebGL layer and the beast in the background; until they are ready (or without
 * WebGL) `ready` stays false and the spell keeps its 2D drawing.
 */
import { loadGL } from '../glHost';
import type { BeastGL, BeastKind, BeastPose } from './BeastGL';

export type { BeastKind, BeastPose };

export function preloadBeastGL() {
  void loadGL().catch(() => undefined);
  void import('./BeastGL').catch(() => undefined);
}

export class BeastLink {
  private gl: BeastGL | null = null;
  private disposed = false;

  constructor(kind: BeastKind) {
    void Promise.all([loadGL(), import('./BeastGL')])
      .then(([gl, mod]) => {
        const layer = gl.getGLLayer();
        if (!layer || this.disposed) return;
        const made = new mod.BeastGL(layer, kind);
        // (shown once its shaders have linked: drawn before, its first frame froze the show)
        return layer.linked().then(() => {
          if (this.disposed) made.dispose();
          else this.gl = made;
        });
      })
      .catch((err) => console.warn('[enchanté] 3D beast unavailable', err));
  }

  get ready() {
    return this.gl !== null;
  }

  update(pose: BeastPose) {
    this.gl?.update(pose);
  }

  /** stage px of its mouth / horn tip (null until ready) */
  mouth() {
    return this.gl?.mouth() ?? null;
  }

  tailTips() {
    return this.gl?.tailTips() ?? [];
  }

  hornTip() {
    return this.gl?.hornTip() ?? null;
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
