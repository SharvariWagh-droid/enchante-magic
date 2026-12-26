import * as THREE from 'three';
import { queueCompile, whenLinked } from '../gl/programs';

/** what compileWorld keeps alive for the world's life */
export interface CompiledWorld {
  /** before every frame of the world: keeps the lights in view what its shaders were compiled for (see LightStandIns) */
  beforeFrame(): void;
  /** when the world is freed */
  release(): void;
}

/**
 * Compiles every shader a world will draw with before it is shown, and resolves once the
 * GPU has linked them all (with KHR_parallel_shader_compile this runs beside the show
 * instead of blocking it), one object at a time, in turn with everything else compiled
 * ahead (see queueCompile: a few shaders at a time).
 *
 * - Every object is compiled, the hidden ones too (the guardian is hidden until it
 *   emerges), into `target`: shader variants differ between the screen and a render
 *   target, and the kingdoms draw into the compositor's HDR target.
 * - three.js keys every shader by the number of lights in view, and each guardian carries
 *   a light of its own, hidden with it until it emerges. A dark stand-in takes its place
 *   while it is out of view (see LightStandIns), so every frame draws with the same
 *   shaders. A hidden light no stand-in can take the place of (one casting a shadow) is
 *   compiled for both ways: the world a second time, with it left hidden.
 * - The shadow pass draws every caster with a depth material three.js makes itself, which
 *   renderer.compile() never sees: those compiled on the first frame the world was shown,
 *   and the guardian's on the frame it emerged, each one stalling the show. They are
 *   compiled here too (see DepthTwins).
 *
 * The world must not be drawn until this resolves (it changes what is shown while it
 * waits). Resolves at once if the driver refuses to compile ahead (the shaders then
 * compile on their first draw).
 */
export async function compileWorld(renderer: THREE.WebGLRenderer, scene: THREE.Object3D, camera: THREE.Camera, target: THREE.WebGLRenderTarget): Promise<CompiledWorld> {
  const hidden: THREE.Object3D[] = [];
  const drawn: THREE.Object3D[] = [];
  // every mesh, not only those casting a shadow now: creatures switch theirs on as they
  // appear (SYLVARA's body casts once she is 60 % there), and depth shaders differ in so
  // few ways (skinned, instanced, cut out, sided) that the rest add only a handful
  const casters: THREE.Mesh[] = [];
  const lights: THREE.Light[] = [];
  scene.traverse((o) => {
    if (!o.visible) hidden.push(o);
    if (isDrawable(o)) drawn.push(o);
    if ((o as THREE.Mesh).isMesh && (o as THREE.Mesh).material) casters.push(o as THREE.Mesh);
    if ((o as THREE.Light).isLight) lights.push(o as THREE.Light);
  });
  // (made hidden: while the world compiles, everything is in view, every light in its place)
  const standIns = new LightStandIns(scene, lights);
  // hidden objects carrying a light no stand-in takes the place of
  const carriers = hidden.filter((o) => carriesLight(o, (l) => !standIns.covers(l)));
  const carried = new Set<THREE.Object3D>();
  for (const c of carriers) c.traverse((o) => carried.add(o));
  const shadows = castsShadows(renderer, scene) ? new DepthTwins(renderer) : null;
  const kept: CompiledWorld = {
    beforeFrame: () => standIns.update(),
    release: () => {
      shadows?.dispose();
      standIns.dispose();
    },
  };
  const world = scene as THREE.Scene;
  const gl = renderer.getContext();
  const made: unknown[] = [];

  /**
   * compiles `o` with `material` for drawing into `target`, when its turn comes; for the
   * shadow pass without the fog (it draws with no scene, and three.js keys every shader by
   * the scene's fog)
   */
  const compile = async (o: THREE.Object3D, material: THREE.Material | THREE.Material[], shadow = false) => {
    const fresh = await queueCompile(renderer, () => {
      const prevTarget = renderer.getRenderTarget();
      const fog = world.fog;
      try {
        renderer.setRenderTarget(target);
        if (shadow) world.fog = null;
        renderer.compile(alone(o, material), camera, world);
      } finally {
        if (shadow) world.fog = fog;
        renderer.setRenderTarget(prevTarget);
      }
    });
    made.push(...fresh);
  };
  const compileShadow = (c: THREE.Mesh) => compile(c, shadows!.of(c), true);

  try {
    for (const o of hidden) o.visible = true;
    for (const o of drawn) {
      if (gl.isContextLost()) return kept;
      await compile(o, (o as THREE.Mesh).material);
    }
    if (shadows) for (const c of casters) await compileShadow(c);
    if (carriers.length) {
      for (const o of carriers) o.visible = false;
      // (their own shaders were compiled above, and they are never drawn without their light)
      for (const o of drawn) {
        if (gl.isContextLost()) return kept;
        if (!carried.has(o)) await compile(o, (o as THREE.Mesh).material);
      }
      // the shadow pass lags the lights by a frame (three.js draws it before it counts the
      // frame's lights): on the frame the guardian emerges, its body is drawn into the shadow
      // with the lights of the frame before, its own not among them. So every caster, the
      // guardian's too, is compiled with these lights as well.
      if (shadows) for (const c of casters) await compileShadow(c);
    }
    await whenLinked(renderer, made);
  } catch {
    // (what was not compiled compiles on its first draw)
  } finally {
    for (const o of hidden) o.visible = false;
  }
  return kept;
}

function isDrawable(o: THREE.Object3D) {
  const d = o as THREE.Mesh & { isPoints?: boolean; isLine?: boolean; isSprite?: boolean };
  return !!d.material && (d.isMesh || d.isPoints === true || d.isLine === true || d.isSprite === true);
}

/**
 * `o` as three.js's compile() should see it: itself (skinned, instanced… as it is), drawn
 * with `material`, but alone. compile() also counts the lights inside the object it is
 * given, which the world (the target scene) already counts, and compiles its children.
 */
function alone(o: THREE.Object3D, material: THREE.Material | THREE.Material[]): THREE.Object3D {
  const a = Object.create(o) as THREE.Mesh;
  Object.defineProperties(a, {
    material: { value: material },
    traverse: { value: (f: (x: THREE.Object3D) => void) => f(a) },
    traverseVisible: { value: (f: (x: THREE.Object3D) => void) => f(a) },
  });
  return a;
}

function carriesLight(o: THREE.Object3D, which: (l: THREE.Light) => boolean) {
  let lit = false;
  o.traverse((c) => {
    if ((c as THREE.Light).isLight === true && which(c as THREE.Light)) lit = true;
  });
  return lit;
}

/**
 * Dark stand-ins for a world's lights. three.js keys every shader by the number of lights
 * in view, of each kind, and each guardian carries a light of its own, hidden with it until
 * it emerges and again once it has left: the frames without it drew the world with other
 * shaders than the frames with it, and the whole world was compiled twice. While a light is
 * out of view a stand-in of the same kind is in view instead, at the scene's root, dark
 * (intensity 0: it adds nothing to the picture), so the count never changes and one set of
 * shaders draws every frame. Lights casting a shadow (and kinds three.js counts in other
 * ways) get no stand-in: one would draw a shadow map of its own.
 */
class LightStandIns {
  private pairs: { light: THREE.Light; twin: THREE.Light }[] = [];
  private covered = new Set<THREE.Light>();

  constructor(
    private readonly root: THREE.Object3D,
    lights: readonly THREE.Light[],
  ) {
    for (const light of lights) {
      const twin = darkTwin(light);
      if (!twin) continue;
      twin.name = `stand-in for ${light.name || light.type}`;
      twin.layers.mask = light.layers.mask;
      twin.visible = false;
      root.add(twin);
      this.pairs.push({ light, twin });
      this.covered.add(light);
    }
  }

  covers(light: THREE.Light) {
    return this.covered.has(light);
  }

  /** each stand-in in view exactly while its light is not */
  update() {
    for (const { light, twin } of this.pairs) twin.visible = !inView(light, this.root);
  }

  dispose() {
    for (const { twin } of this.pairs) {
      twin.removeFromParent();
      twin.dispose();
    }
    this.pairs = [];
    this.covered.clear();
  }
}

function darkTwin(light: THREE.Light): THREE.Light | null {
  if (light.castShadow) return null;
  if ((light as THREE.PointLight).isPointLight) return new THREE.PointLight(0xffffff, 0);
  if ((light as THREE.SpotLight).isSpotLight && !(light as THREE.SpotLight).map) return new THREE.SpotLight(0xffffff, 0);
  if ((light as THREE.DirectionalLight).isDirectionalLight) return new THREE.DirectionalLight(0xffffff, 0);
  if ((light as THREE.HemisphereLight).isHemisphereLight) return new THREE.HemisphereLight(0xffffff, 0xffffff, 0);
  return null;
}

/** true when `o` is drawn as part of `root`: it and every parent up to `root` visible */
function inView(o: THREE.Object3D, root: THREE.Object3D) {
  for (let p: THREE.Object3D | null = o; p; p = p.parent) {
    if (!p.visible) return false;
    if (p === root) return true;
  }
  return false;
}

/** shadows are drawn by a light that is not a point light (point lights draw theirs with distance materials, not compiled here) */
function castsShadows(renderer: THREE.WebGLRenderer, scene: THREE.Object3D) {
  if (!renderer.shadowMap?.enabled) return false;
  let cast = false;
  scene.traverse((o) => {
    const l = o as THREE.Light;
    if (l.isLight && l.castShadow && !(l as THREE.PointLight).isPointLight) cast = true;
  });
  return cast;
}

const SHADOW_SIDE: Record<number, THREE.Side> = { [THREE.FrontSide]: THREE.BackSide, [THREE.BackSide]: THREE.FrontSide, [THREE.DoubleSide]: THREE.DoubleSide };

type DepthSource = THREE.Material & {
  map?: THREE.Texture | null;
  alphaMap?: THREE.Texture | null;
  displacementMap?: THREE.Texture | null;
  displacementScale?: number;
  displacementBias?: number;
  wireframe?: boolean;
};

/**
 * Stand-ins for the depth materials three.js's shadow pass draws with
 * (WebGLShadowMap.getDepthMaterial, r181): one per caster material, set up the way it sets
 * its own. three.js shares one program between materials whose shader key is the same, so
 * compiling a stand-in compiles the program the shadow pass will use, as long as the
 * stand-in lives: they are kept until the world is freed.
 */
class DepthTwins {
  private twins = new Map<THREE.Material, THREE.MeshDepthMaterial>();
  constructor(private readonly renderer: THREE.WebGLRenderer) {}

  /** the stand-ins for a caster's material(s) */
  of(c: THREE.Mesh): THREE.Material | THREE.Material[] {
    return Array.isArray(c.material) ? c.material.map((m) => this.twin(m)) : this.twin(c.material);
  }

  private twin(m: THREE.Material) {
    let d = this.twins.get(m);
    if (!d) {
      const s = m as DepthSource;
      d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
      d.name = `shadow of ${m.name || m.type}`;
      d.side = s.shadowSide ?? (this.renderer.shadowMap.type === THREE.VSMShadowMap ? s.side : SHADOW_SIDE[s.side]);
      d.map = s.map ?? null;
      d.alphaMap = s.alphaMap ?? null;
      d.alphaTest = s.alphaToCoverage ? 0.5 : s.alphaTest;
      d.displacementMap = s.displacementMap ?? null;
      d.displacementScale = s.displacementScale ?? 1;
      d.displacementBias = s.displacementBias ?? 0;
      d.clipShadows = s.clipShadows;
      d.clippingPlanes = s.clippingPlanes;
      d.clipIntersection = s.clipIntersection;
      d.wireframe = s.wireframe ?? false;
      this.twins.set(m, d);
    }
    return d;
  }

  dispose() {
    for (const d of this.twins.values()) d.dispose();
    this.twins.clear();
  }
}

/**
 * Uploads every texture the world draws with (the hidden guardian's too) before it is
 * shown, a few milliseconds' worth per task: three.js uploads a texture on its first draw,
 * so the world's first frame uploaded them all at once, a long frame just as it appeared.
 * (Videos and render targets are left alone: they are refreshed as they are drawn.)
 */
export async function uploadTextures(renderer: THREE.WebGLRenderer, scene: THREE.Object3D): Promise<void> {
  const textures = new Set<THREE.Texture>();
  scene.traverse((o) => {
    const mats = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
    if (!mats) return;
    for (const m of Array.isArray(mats) ? mats : [mats]) {
      for (const v of Object.values(m)) if (v instanceof THREE.Texture) textures.add(v);
      const uniforms = (m as THREE.ShaderMaterial).uniforms;
      if (uniforms) for (const u of Object.values(uniforms)) if (u?.value instanceof THREE.Texture) textures.add(u.value);
    }
  });
  const gl = renderer.getContext();
  let slice = performance.now();
  for (const t of textures) {
    if (gl.isContextLost()) return;
    if (t.version === 0 || t.isRenderTargetTexture || (t as THREE.VideoTexture).isVideoTexture) continue;
    try {
      renderer.initTexture(t);
    } catch {
      // (it goes up on its first draw instead)
    }
    if (performance.now() - slice > 8) {
      await new Promise((r) => setTimeout(r, 0));
      slice = performance.now();
    }
  }
}
