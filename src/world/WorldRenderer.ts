/**
 * The kingdom renderer (the heavy half of src/world): loads a kingdom's scene and
 * assets on request, draws it into a linear HDR render target for the compositor,
 * and frees everything a while after the kingdom was last on screen.
 *
 * It shares the GL layer's WebGLRenderer (one context for the whole show).
 */
import * as THREE from 'three';
import { AssetManager } from '../gl/assets/AssetManager';
import { MESH_STATS } from './creatures/sdfMesh';
import { qualityFor, type Kingdom } from './Kingdom';
import { setKingdomStatus, type KingdomFrame, type KingdomId } from './worldHost';

/** seconds a kingdom stays loaded after it was last drawn */
const KEEP_S = 90;
/** at most this many kingdoms stay built (the one on screen + the last one, for a quick return) */
const MAX_LOADED = 2;

const LOADERS: Partial<Record<KingdomId, () => Promise<Kingdom>>> = {
  nature: async () => new (await import('./kingdoms/nature/NatureKingdom')).NatureKingdom(),
  ice: async () => new (await import('./kingdoms/ice/IceKingdom')).IceKingdom(),
  fire: async () => new (await import('./kingdoms/fire/FireKingdom')).FireKingdom(),
  lightning: async () => new (await import('./kingdoms/storm/StormKingdom')).StormKingdom(),
  water: async () => new (await import('./kingdoms/water/WaterKingdom')).WaterKingdom(),
};

export class WorldRenderer {
  readonly assets: AssetManager;
  /** (public for ?debug inspection) */
  readonly kingdoms = new Map<KingdomId, Kingdom>();
  private lastDrawn = new Map<KingdomId, number>();
  private lastT = 0;
  private tier = 1;
  /** the last kingdom frame's draw calls and triangles (?debug, perf reports) */
  stats = { calls: 0, triangles: 0 };
  /** how creature bodies were meshed: in the worker, on the main thread, from the cache (?debug) */
  readonly mesh = MESH_STATS;
  private frameNo = 0;
  private lastShadowId: KingdomId | null = null;

  constructor(private readonly renderer: THREE.WebGLRenderer) {
    this.assets = new AssetManager(renderer);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  }

  setTier(tier: number) {
    this.tier = tier;
  }

  async load(id: KingdomId) {
    const make = LOADERS[id];
    if (!make || this.kingdoms.has(id)) return;
    setKingdomStatus(id, 'loading');
    try {
      const k = await make();
      await k.load(this.assets, qualityFor(this.tier));
      // compile the shaders now, not on the first visible frame (no hitch on the surge)
      k.update({ id, k: 0, phase: 'idle', pt: 0, palm: null }, 0, 0, 16 / 9);
      // Every object, the hidden guardian too (it only appears during the awakening,
      // and three.js compiles visible objects only), and into an HDR target like the
      // compositor's (shader variants differ between the screen and a render target:
      // compiling for the screen meant compiling everything again on the first real
      // frame: a freeze of many seconds on Direct3D). With KHR_parallel_shader_compile
      // this runs beside the show instead of blocking it.
      const hidden: THREE.Object3D[] = [];
      k.scene.traverse((o) => {
        if (!o.visible) {
          hidden.push(o);
          o.visible = true;
        }
      });
      const probe = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: true, samples: 2 });
      const prevTarget = this.renderer.getRenderTarget();
      let compiled: Promise<unknown> | null = null;
      try {
        this.renderer.setRenderTarget(probe);
        // (the programs are created synchronously here; only the readiness polling is async)
        compiled = this.renderer.compileAsync(k.scene, k.camera);
      } catch {
        /* older drivers: compiled on first draw instead */
      } finally {
        this.renderer.setRenderTarget(prevTarget);
        for (const o of hidden) o.visible = false;
      }
      await compiled?.catch(() => {});
      probe.dispose();
      this.kingdoms.set(id, k);
      this.lastDrawn.set(id, performance.now());
      setKingdomStatus(id, 'ready');
    } catch (err) {
      console.warn(`[enchanté] the ${id} kingdom could not be loaded; the painted world is used`, err);
      setKingdomStatus(id, 'failed');
    }
  }

  /** true when `id` can be drawn now */
  has(id: KingdomId) {
    return this.kingdoms.has(id);
  }

  /** draws the kingdom into `target` (linear HDR, not tone mapped) */
  render(f: KingdomFrame, target: THREE.WebGLRenderTarget, time: number) {
    const k = this.kingdoms.get(f.id);
    if (!k) return false;
    const now = performance.now();
    const dt = this.lastT ? Math.min(0.1, (now - this.lastT) / 1000) : 0;
    this.lastT = now;
    this.lastDrawn.set(f.id, now);
    k.update(f, dt, time, target.width / Math.max(1, target.height));
    const r = this.renderer;
    const prevClear = r.getClearAlpha();
    r.setRenderTarget(target);
    r.setClearAlpha(1);
    r.clear(true, true, false);
    // shadows are re-rendered every other frame (every third on Low): the guardians
    // move slowly, so the shadow cannot be told apart, and the shadow pass (which
    // skins and draws every creature a second time) costs half as much
    const prevAuto = r.shadowMap.autoUpdate;
    r.shadowMap.autoUpdate = false;
    if (this.frameNo++ % (this.tier <= 0 ? 3 : 2) === 0 || this.lastShadowId !== f.id) r.shadowMap.needsUpdate = true;
    this.lastShadowId = f.id;
    r.render(k.scene, k.camera);
    r.shadowMap.autoUpdate = prevAuto;
    this.stats = { calls: r.info.render.calls, triangles: r.info.render.triangles };
    r.setClearAlpha(prevClear);
    return true;
  }

  /** frees kingdoms that have not been seen for a while (called every frame; cheap) */
  sweep() {
    const now = performance.now();
    for (const [id, k] of this.kingdoms) {
      if (now - (this.lastDrawn.get(id) ?? 0) > KEEP_S * 1000) {
        k.dispose(this.assets);
        this.kingdoms.delete(id);
        setKingdomStatus(id, 'none');
      }
    }
    // never more than MAX_LOADED kingdoms in GPU memory at once: drop the least recently drawn
    while (this.kingdoms.size > MAX_LOADED) {
      let oldest: KingdomId | null = null;
      let at = Infinity;
      for (const id of this.kingdoms.keys()) {
        const t = this.lastDrawn.get(id) ?? 0;
        if (t < at) { at = t; oldest = id; }
      }
      if (!oldest) break;
      this.kingdoms.get(oldest)!.dispose(this.assets);
      this.kingdoms.delete(oldest);
      setKingdomStatus(oldest, 'none');
    }
  }

  /** context lost / leaving the show */
  dispose() {
    for (const [id, k] of this.kingdoms) {
      k.dispose(this.assets);
      setKingdomStatus(id, 'none');
    }
    this.kingdoms.clear();
    this.assets.dispose();
  }
}
