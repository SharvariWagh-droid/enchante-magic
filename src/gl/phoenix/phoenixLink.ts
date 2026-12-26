/**
 * A spell's handle on the 3D phoenix. Light (no three.js): it loads the WebGL
 * layer and the phoenix in the background, and until they are ready (or when
 * WebGL is unavailable) `ready` stays false so the spell keeps its 2D drawing.
 */
import { loadGL } from '../glHost';
import type { PhoenixGL, PhoenixPalette, PhoenixPose } from './PhoenixGL';

export function preloadPhoenixGL() {
  void loadGL().catch(() => undefined);
  void import('./PhoenixGL').catch(() => undefined);
}

export class PhoenixLink {
  private gl: PhoenixGL | null = null;
  private disposed = false;

  constructor(palette: PhoenixPalette = 'fire', opts: { twoEyes?: boolean } = {}) {
    void Promise.all([loadGL(), import('./PhoenixGL')])
      .then(([gl, mod]) => {
        const layer = gl.getGLLayer();
        if (layer && !this.disposed) this.gl = new mod.PhoenixGL(layer, palette, opts);
      })
      .catch((err) => console.warn('[enchanté] 3D phoenix unavailable', err));
  }

  get ready() {
    return this.gl !== null;
  }

  update(pose: PhoenixPose) {
    this.gl?.update(pose);
  }

  /** the tip of its beak on stage, once the 3D bird is drawn */
  beakTip() {
    return this.gl?.beakTip() ?? null;
  }

  dispose() {
    this.disposed = true;
    this.gl?.dispose();
    this.gl = null;
  }
}
