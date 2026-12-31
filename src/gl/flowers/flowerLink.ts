/**
 * A spell's handle on one 3D flower. Light (no three.js): it loads the WebGL layer
 * and the flower module in the background; until they are ready (or when WebGL is
 * unavailable, or for a species drawn only in 2D such as lavender) `canDraw` is
 * false and the spell keeps its 2D flower.
 */
import { loadGL } from '../glHost';
import type { FlowerSpecies } from '../../effects/flowers/species';
import type { FlowerGL, FlowerGLPose, LoosePetal } from './FlowerGL';

export function preloadFlowerGL() {
  void loadGL().catch(() => undefined);
  void import('./FlowerGL').catch(() => undefined);
}

export class FlowerLink {
  private gl: FlowerGL | null = null;
  private disposed = false;

  /** `inline`: the flower is stamped into the spell's 2D drawing with drawInto()
   *  (for flowers that must sit under 2D art, like the rose under its glass dome) */
  constructor(inline = false) {
    void Promise.all([loadGL(), import('./FlowerGL')])
      .then(([gl, mod]) => {
        const layer = gl.getGLLayer();
        if (!layer || this.disposed) return;
        const made = new mod.FlowerGL(layer, inline);
        // (shown once its shaders have linked: drawn before, its first frame froze the show)
        return layer.linked().then(() => {
          if (this.disposed) made.dispose();
          else this.gl = made;
        });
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

  setLoose(species: FlowerSpecies, petals: LoosePetal[], alpha: number) {
    this.gl?.setLoose(species, petals, alpha);
  }

  /** inline mode: render now and stamp the region (stage CSS px) into g */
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
