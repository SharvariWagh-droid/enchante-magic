/**
 * The kingdom renderer (the heavy half of src/world): loads a kingdom's scene and
 * assets on request, draws it into a linear HDR render target for the compositor,
 * and frees everything a while after the kingdom was last on screen.
 *
 * It shares the GL layer's WebGLRenderer (one context for the whole show).
 */
import * as THREE from 'three';
import { AssetManager } from '../gl/assets/AssetManager';
import { compileWorld, uploadTextures, type CompiledWorld } from './compileWorld';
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
  finale: async () => new (await import('./kingdoms/finale/FinaleKingdom')).FinaleKingdom(),
};

/**
 * three.js sorts (and culls) what it draws by each mesh's bounding sphere, and a skinned
 * mesh works its sphere out on the frame it is first drawn: every vertex through its
 * bones, on the main thread, once per layer of fur. That froze the show for up to a tenth
 * of a second just as each guardian emerged. Each skinned mesh takes its body's resting
 * sphere now, while the world loads (cheap: no bones).
 */
function restingBounds(scene: THREE.Object3D) {
  scene.traverse((o) => {
    const m = o as THREE.SkinnedMesh;
    if (!m.isSkinnedMesh || m.boundingSphere) return;
    if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere();
    if (m.geometry.boundingSphere) m.boundingSphere = m.geometry.boundingSphere.clone();
  });
}

export class WorldRenderer {
  readonly assets: AssetManager;
  /** (public for ?debug inspection) */
  readonly kingdoms = new Map<KingdomId, Kingdom>();
  /** what each built world's shader compile keeps alive (its shadow pass's and lights' stand-ins) */
  private compiled = new Map<KingdomId, CompiledWorld>();
  private lastDrawn = new Map<KingdomId, number>();
  private lastT = 0;
  private tier = 1;
  /** the last kingdom frame's draw calls and triangles (?debug, perf reports) */
  stats = { calls: 0, triangles: 0 };
  /** how creature bodies were meshed: in the worker, on the main thread, from the cache (?debug) */
  readonly mesh = MESH_STATS;
  /** where each kingdom's load time went, ms: its code, building its world, compiling its shaders and uploading its textures (?debug) */
  readonly timings: Partial<Record<KingdomId, { code: number; build: number; shaders: number }>> = {};
  private frameNo = 0;
  private lastShadowId: KingdomId | null = null;

  constructor(private readonly renderer: THREE.WebGLRenderer) {
    this.assets = new AssetManager(renderer);
    renderer.shadowMap.enabled = true;
    // (the GL layer already chose it: see there)
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    // the environment filter's shaders take seconds to compile on Direct3D: start now,
    // beside the show, so they are ready by the time the first kingdom lights its world.
    // (After the shadow settings: three.js keys every shader by the shadow-map type, so
    // compiled before them they were the wrong variant and compiled again on first use.)
    void this.assets.warmEnvironments();
  }

  setTier(tier: number) {
    this.tier = tier;
  }

  async load(id: KingdomId) {
    const make = LOADERS[id];
    if (!make || this.kingdoms.has(id)) return;
    setKingdomStatus(id, 'loading');
    try {
      const t0 = performance.now();
      const k = await make();
      const t1 = performance.now();
      await k.load(this.assets, qualityFor(this.tier));
      const t2 = performance.now();
      // compile the shaders now, not on the first visible frame (no hitch on the surge):
      // every object, the hidden guardian too, with and without the guardian's light, into
      // an HDR target like the compositor's (compiling for the screen meant compiling
      // everything again on the first real frame: a freeze of many seconds on Direct3D)
      k.update({ id, k: 0, phase: 'idle', pt: 0, palm: null }, 0, 0, 16 / 9);
      // the textures go up first, while the GPU is otherwise idle (each was uploaded on its
      // first draw: all of them on the world's first frame)
      await uploadTextures(this.renderer, k.scene);
      restingBounds(k.scene);
      const probe = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: true, samples: 2 });
      const compiled = await compileWorld(this.renderer, k.scene, k.camera, probe);
      probe.dispose();
      this.compiled.set(id, compiled);
      this.timings[id] = { code: Math.round(t1 - t0), build: Math.round(t2 - t1), shaders: Math.round(performance.now() - t2) };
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
    // (the guardian may have emerged or left: its light's dark stand-in follows)
    this.compiled.get(f.id)?.beforeFrame();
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
      if (now - (this.lastDrawn.get(id) ?? 0) > KEEP_S * 1000) this.free(id, k);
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
      this.free(oldest, this.kingdoms.get(oldest)!);
    }
  }

  private free(id: KingdomId, k: Kingdom) {
    k.dispose(this.assets);
    this.compiled.get(id)?.release();
    this.compiled.delete(id);
    this.kingdoms.delete(id);
    setKingdomStatus(id, 'none');
  }

  /** context lost / leaving the show */
  dispose() {
    for (const [id, k] of [...this.kingdoms]) this.free(id, k);
    this.assets.dispose();
  }
}
