/**
 * A spell's handle on the 3D dragon. Light (no three.js): it loads the WebGL layer
 * and the dragon in the background; until they are ready (or without WebGL) `ready`
 * stays false and the spell keeps its 2D dragon.
 */
import { loadGL } from '../glHost';
import type { DragonGL, DragonPalette, DragonPose } from './DragonGL';

export function preloadDragonGL() {
  void loadGL().catch(() => undefined);
  void import('./DragonGL').catch(() => undefined);
}

export class DragonLink {
  private gl: DragonGL | null = null;
  private disposed = false;

  constructor(palette: DragonPalette = 'fire') {
    void Promise.all([loadGL(), import('./DragonGL')])
      .then(([gl, mod]) => {
        const layer = gl.getGLLayer();
        if (layer && !this.disposed) this.gl = new mod.DragonGL(layer, palette);
      })
      .catch((err) => console.warn('[enchanté] 3D dragon unavailable', err));
  }

  get ready() {
    return this.gl !== null;
  }

  update(pose: DragonPose) {
    this.gl?.update(pose);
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
