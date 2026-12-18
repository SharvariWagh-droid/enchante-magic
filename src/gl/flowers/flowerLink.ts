/**
 * A spell's handle on one 3D flower. Light (no three.js): it loads the WebGL layer
 * and the flower module in the background; until they are ready (or when WebGL is
 * unavailable, or for a species drawn only in 2D such as lavender) `canDraw` is
 * false and the spell keeps its 2D flower.
 */
import { loadGL } from '../glHost';
import type { FlowerSpecies } from '../../effects/flowers/species';
import type { FlowerGL, FlowerGLPose } from './FlowerGL';

export function preloadFlowerGL() {
  void loadGL().catch(() => undefined);
  void import('./FlowerGL').catch(() => undefined);
}

export class FlowerLink {
  private gl: FlowerGL | null = null;
  private disposed = false;

  constructor() {
    void Promise.all([loadGL(), import('./FlowerGL')])
      .then(([gl, mod]) => {
        const layer = gl.getGLLayer();
        if (layer && !this.disposed) this.gl = new mod.FlowerGL(layer);
      })
      .catch((err) => console.warn('[enchanté] 3D flowers unavailable', err));
  }

  /** true when this species can be drawn in 3D right now */
  canDraw(species: FlowerSpecies) {
    return this.gl !== null && !species.custom;
  }

  update(species: FlowerSpecies, pose: FlowerGLPose) {
    this.gl?.update(species, pose);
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
