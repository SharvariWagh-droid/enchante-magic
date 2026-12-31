/**
 * The WebGL layer: a transparent three.js canvas laid over the 2D stage. Effects
 * use premultiplied alpha, so one layer can hold both SOLID things (feathers,
 * scales, petals: alpha 1, they cover the camera image and can be dark) and
 * pure LIGHT (glow, embers: alpha 0, they add to it). Loaded on demand; when no
 * 3D effect is on stage it is hidden and costs nothing.
 *
 * World units are stage CSS px with the origin at the stage centre and y up.
 * The perspective camera is placed so the z = 0 plane maps 1:1 onto the stage,
 * so a creature at z = 0 sits exactly where the 2D logic put it, and parts that
 * swing toward or away from the camera get real perspective.
 */
import * as THREE from 'three';
import { glStageCanvas, setGLCompositing, setGLFrame, type GLFrameInfo } from './glHost';
import { setGLStats } from '../core/perfMarks';
import { Compositor } from './Compositor';
import { ATMOSPHERES } from './atmosphere';
import { setKingdomLoader, setKingdomStatus, KINGDOMS_3D, type KingdomId } from '../world/worldHost';
import type { WorldRenderer } from '../world/WorldRenderer';

const FOV = 30;

export class GLLayer {
  readonly canvas: HTMLCanvasElement;
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(FOV, 1, 10, 50000);
  /** stage size in CSS px */
  w = 1;
  h = 1;
  /** GL backing pixels per CSS px */
  pixelRatio = 1;
  /** camera distance from the z = 0 plane (world units) */
  dist = 1;
  tier = 2;
  lost = false;
  private shown = false;
  private sizeKey = '';
  private readonly stage: HTMLCanvasElement;
  private compositor: Compositor | null = null;
  private compositing = false;
  private compositorFailed = false;
  /** the 3D kingdoms (loaded with the first kingdom request) */
  private world: WorldRenderer | null = null;
  private worldLoading: Promise<WorldRenderer> | null = null;

  constructor(stage: HTMLCanvasElement) {
    this.stage = stage;
    const c = document.createElement('canvas');
    c.className = 'stage-gl';
    c.setAttribute('aria-hidden', 'true');
    c.style.display = 'none';
    stage.parentElement?.insertBefore(c, stage.nextSibling);
    this.canvas = c;
    // no MSAA: every inline stamp (renderRegion + drawImage) had to resolve the
    // whole multisampled stage-sized buffer; the layer is drawn at up to 1.25×
    // instead, which smooths edges well enough at a fraction of the cost
    this.renderer = new THREE.WebGLRenderer({ canvas: c, antialias: false, alpha: true, premultipliedAlpha: true, powerPreference: 'high-performance', stencil: false });
    this.renderer.setClearColor(0x000000, 0);
    // Checking every shader for errors (three.js's default) asks the driver for the
    // compile log, which makes the GPU process finish that compile there and then: on
    // Direct3D that blocked the main thread for ~25 s while a kingdom loaded and undid
    // parallel compilation. The production build skips the check (the dev server keeps it).
    this.renderer.debug.checkShaderErrors = import.meta.env.DEV;
    // the meter counts a whole frame (every pass), so the counters are reset per frame, not per render()
    this.renderer.info.autoReset = false;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.95;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    // the kingdoms' soft shadows, chosen once here: three.js keys every shader by the
    // shadow-map type (shadows or not), so changing it when the first kingdom loaded made
    // every shader compiled ahead before then the wrong variant, compiled again on first use
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.askExtensionsWhenIdle();
    c.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.lost = true;
      // the kingdoms' GPU resources are gone: free them; they reload when wanted again
      this.disposeWorld();
      // the 2D stage shows again at once (see frame())
      this.setCompositing(false);
      this.compositor?.dispose();
      this.compositor = null;
    });
    c.addEventListener('webglcontextrestored', () => {
      this.lost = false;
      this.sizeKey = '';
    });
    setKingdomLoader((id) => this.loadKingdom(id));
  }

  /**
   * three.js asks the driver for an extension the first time it needs it (texture
   * filtering, compressed textures for the models, parallel compiling): a question that
   * waits for the GPU process to finish all its queued work, 0.2 to 0.5 s each while a
   * kingdom loaded. Asked once while the show is quiet; three.js keeps the answers: one
   * question per quiet moment, from a few seconds after the start (asked all at once within
   * 3 s, the first waited a second for the start-up's shader compiles).
   */
  private askExtensionsWhenIdle() {
    const names = [
        'EXT_texture_filter_anisotropic',
        'KHR_parallel_shader_compile',
        'WEBGL_compressed_texture_astc',
        'WEBGL_compressed_texture_etc1',
        'WEBGL_compressed_texture_etc',
        'WEBGL_compressed_texture_s3tc',
        'EXT_texture_compression_bptc',
        'WEBGL_compressed_texture_pvrtc',
        'WEBKIT_WEBGL_compressed_texture_pvrtc',
    ];
    const later = (f: () => void) => (typeof requestIdleCallback === 'function' ? requestIdleCallback(f, { timeout: 12000 }) : setTimeout(f, 800));
    const ask = () => {
      if (this.lost) return;
      const name = names.shift();
      try {
        if (name) this.renderer.extensions.has(name);
        else this.renderer.capabilities.getMaxAnisotropy();
      } catch {
        // (asked again when needed)
      }
      if (name) later(ask);
    };
    setTimeout(() => later(ask), 6000);
  }

  /**
   * the cinematic compositor, made the first time it is needed, or as soon as a kingdom is
   * on its way (a kingdom is drawn through it): its passes then compile beside the show
   * while the kingdom loads, not on the frame the guardian's world appears
   */
  private ensureCompositor() {
    if (this.compositor || this.compositorFailed || this.lost) return;
    try {
      this.compositor = new Compositor(this.renderer, this.stage);
      // ?debug: the look can be tuned live from the console (window.__enchanteLook)
      if (new URLSearchParams(location.search).has('debug')) Object.assign(window as unknown as object, { __enchanteLook: this.compositor.look, __enchanteComp: this.compositor, __enchanteGL: this, __enchanteAtmos: ATMOSPHERES });
    } catch (err) {
      console.warn('[enchanté] cinematic compositor unavailable', err);
      this.compositor = null;
      this.compositorFailed = true;
    }
  }

  private loadKingdom(id: KingdomId) {
    if (this.lost || !KINGDOMS_3D.has(id)) return;
    setKingdomStatus(id, 'loading');
    this.worldLoading ??= import('../world/WorldRenderer').then((m) => {
      this.world = new m.WorldRenderer(this.renderer);
      if (new URLSearchParams(location.search).has('debug')) Object.assign(window as unknown as object, { __enchanteWorld: this.world });
      return this.world;
    });
    this.worldLoading.then(
      (w) => {
        // made after the world renderer, which starts compiling the light filter: shaders
        // compile ahead in the order asked for, and the world's build waits on the filter,
        // the compositor's passes only on the finished world
        this.ensureCompositor();
        w.setTier(this.tier);
        return w.load(id);
      },
      (err) => {
        console.warn('[enchanté] kingdom renderer unavailable', err);
        setKingdomStatus(id, 'failed');
      },
    );
  }

  private disposeWorld() {
    this.world?.dispose();
    this.world = null;
    this.worldLoading = null;
  }

  /** stage px (y down) → world (y up, origin at the centre) */
  toWorld(x: number, y: number, out = new THREE.Vector3()) {
    return out.set(x - this.w / 2, this.h / 2 - y, 0);
  }

  add(o: THREE.Object3D) {
    this.scene.add(o);
  }
  remove(o: THREE.Object3D) {
    this.scene.remove(o);
  }

  frame(info: GLFrameInfo) {
    const inf = this.renderer.info;
    inf.reset();
    this.drawFrame(info);
    setGLStats({ calls: inf.render.calls, triangles: inf.render.triangles, programs: inf.programs?.length ?? 0, geometries: inf.memory.geometries, textures: inf.memory.textures });
  }

  private drawFrame(info: GLFrameInfo) {
    // keep the size current even while idle, so the first frame of a new 3D object
    // is already placed on the right stage coordinates
    this.resize(info);
    // the cinematic compositor: the GL canvas shows the final picture, the 2D stage
    // becomes its input (low tier and context loss: the plain layered path)
    // a 3D kingdom needs the compositor (it is the kingdom's canvas), on every tier
    const world = this.world;
    const kf = info.kingdom && world?.has(info.kingdom.id) && !this.lost ? info.kingdom : null;
    if (world) {
      world.setTier(info.tier);
      world.sweep();
    }
    const cinematic = (!!kf || (!!info.cinematic && info.tier >= 1)) && !this.lost && !this.compositorFailed;
    if (cinematic) {
      this.ensureCompositor();
      if (this.compositor) {
        if (!this.shown) {
          this.canvas.style.display = 'block';
          this.shown = true;
        }
        this.setCompositing(true);
        const time = info.time ?? 0;
        this.compositor.render(this.scene, this.camera, {
          tier: info.tier,
          time,
          still: !!info.still,
          world: info.world,
          stageW: info.w,
          stageH: info.h,
          kingdom: kf && world ? (rt) => world.render(kf, rt, time) : null,
        });
        return;
      }
    }
    this.setCompositing(false);
    const active = this.scene.children.length > 0 && !this.lost;
    if (!active) {
      if (this.shown) {
        this.canvas.style.display = 'none';
        this.shown = false;
      }
      return;
    }
    if (!this.shown) {
      this.canvas.style.display = 'block';
      this.shown = true;
    }
    this.renderer.render(this.scene, this.camera);
  }

  /**
   * Renders `scene` alone into a region of the stage (CSS px) right now, so a 2D
   * spell can stamp it into its own drawing at the right depth (e.g. a rose inside a
   * glass dome, under the glass). Returns the region in GL canvas pixels, or null
   * before the layer knows its size. Copy it out at once (drawImage): the next
   * frame clears it.
   */
  renderRegion(scene: THREE.Scene, x: number, y: number, w: number, h: number) {
    if (this.lost || this.w <= 1) return null;
    const x0 = Math.max(0, Math.floor(x));
    const y0 = Math.max(0, Math.floor(y));
    const x1 = Math.min(this.w, Math.ceil(x + w));
    const y1 = Math.min(this.h, Math.ceil(y + h));
    if (x1 <= x0 || y1 <= y0) return null;
    const r = this.renderer;
    r.setScissorTest(true);
    r.setScissor(x0, this.h - y1, x1 - x0, y1 - y0); // GL scissor: y from the bottom
    // the drawing buffer still holds the last picture (with the cinematic compositor,
    // a whole opaque frame): start the stamp from transparent
    r.setRenderTarget(null);
    r.clear(true, true, false);
    r.render(scene, this.camera);
    r.setScissorTest(false);
    const pr = this.pixelRatio;
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0, sx: x0 * pr, sy: y0 * pr, sw: (x1 - x0) * pr, sh: (y1 - y0) * pr };
  }

  private setCompositing(on: boolean) {
    if (on === this.compositing) return;
    this.compositing = on;
    setGLCompositing(on);
    // the 2D stage keeps drawing (it is the compositor's input) but is not shown
    this.stage.style.opacity = on ? '0' : '';
    // (its render targets are freed; its compiled passes are kept for the next kingdom)
    if (!on) this.compositor?.releaseTargets();
  }

  private resize(info: GLFrameInfo) {
    const pr = Math.min(info.dpr, info.tier >= 2 ? 1.25 : info.tier === 1 ? 1 : 0.9);
    const key = `${info.w}x${info.h}@${pr}/${info.tier}`;
    if (key === this.sizeKey) return;
    this.sizeKey = key;
    this.w = info.w;
    this.h = info.h;
    this.pixelRatio = pr;
    this.tier = info.tier;
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(info.w, info.h, false);
    this.dist = info.h / 2 / Math.tan(THREE.MathUtils.degToRad(FOV / 2));
    this.camera.aspect = info.w / info.h;
    this.camera.near = this.dist * 0.05;
    this.camera.far = this.dist * 4;
    this.camera.position.set(0, 0, this.dist);
    this.camera.lookAt(0, 0, 0);
    this.camera.updateProjectionMatrix();
  }

  /**
   * Compile the shaders of everything under `root` now, in the background where
   * the browser can (KHR_parallel_shader_compile), instead of on the first frame
   * the effect is seen: that first frame used to stall while the GPU driver
   * compiled and linked. Hidden objects are briefly shown to the compiler only;
   * nothing is drawn. Safe to call more than once (compiled programs are cached).
   */
  /** shader compiles started by prewarm() and not yet linked */
  private compiling = new Set<Promise<unknown>>();

  /**
   * Resolves once every shader prewarmed so far has linked (or after `maxMs`). An effect
   * drawn before its shaders linked made its first frame wait for them, freezing the whole
   * show (1.5 s for the first flower on Direct3D); the links wait for this instead, and
   * the spell keeps its 2D drawing meanwhile.
   */
  linked(maxMs = 8000): Promise<void> {
    if (!this.compiling.size) return Promise.resolve();
    return Promise.race([Promise.all([...this.compiling]).then(() => undefined), new Promise<void>((r) => setTimeout(r, maxMs))]);
  }

  prewarm(root: THREE.Object3D = this.scene) {
    if (this.lost) return;
    const hidden: THREE.Object3D[] = [];
    root.traverse((o) => {
      if (!o.visible) {
        o.visible = true;
        hidden.push(o);
      }
    });
    try {
      // compileAsync issues every compile synchronously, then only polls for completion
      const p = this.renderer.compileAsync(root, this.camera, root instanceof THREE.Scene ? root : this.scene).catch(() => undefined);
      this.compiling.add(p);
      void p.finally(() => this.compiling.delete(p));
    } catch {
      /* best effort: the effect still compiles on first use */
    } finally {
      for (const o of hidden) o.visible = false;
    }
  }

  dispose() {
    this.disposeWorld();
    setKingdomLoader(null);
    this.setCompositing(false);
    this.compositor?.dispose();
    this.compositor = null;
    this.renderer.dispose();
    this.canvas.remove();
  }
}

let layer: GLLayer | null = null;
let failed = false;

/** the shared layer, created on first use; null when WebGL is unavailable */
export function getGLLayer(): GLLayer | null {
  if (layer || failed) return layer;
  const stage = glStageCanvas();
  if (!stage) return null;
  try {
    layer = new GLLayer(stage);
  } catch (err) {
    console.warn('[enchanté] WebGL unavailable, using 2D effects', err);
    failed = true;
    return null;
  }
  const l = layer;
  setGLFrame(
    (info) => l.frame(info),
    () => {
      l.dispose();
      layer = null;
      setGLFrame(null, null);
    },
  );
  return layer;
}
