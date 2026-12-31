/**
 * Elemental Magic's handle on its 3D effects. Light (no three.js): loads in the
 * background; until ready (or without WebGL) `ready` is false and the spell keeps
 * its 2D drawing of each element.
 */
import { loadGL } from '../glHost';
import type { ElementGL, ElementGLState } from './ElementGL';

export type { ElementGLState };

export class ElementLink {
  private gl: ElementGL | null = null;
  private disposed = false;

  constructor() {
    void Promise.all([loadGL(), import('./ElementGL')])
      .then(([gl, mod]) => {
        const layer = gl.getGLLayer();
        if (!layer || this.disposed) return;
        const made = new mod.ElementGL(layer);
        // (shown once its shaders have linked: drawn before, its first frame froze the show)
        return layer.linked().then(() => {
          if (this.disposed) made.dispose();
          else this.gl = made;
        });
      })
      .catch((err) => console.warn('[enchanté] 3D elements unavailable', err));
  }

  get ready() {
    return this.gl !== null;
  }

  update(s: ElementGLState) {
    this.gl?.update(s);
  }

  drawInto(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
    return this.gl?.drawInto(g, x, y, w, h) ?? false;
  }

  dispose() {
    this.disposed = true;
    this.gl?.dispose();
    this.gl = null;
  }
}
