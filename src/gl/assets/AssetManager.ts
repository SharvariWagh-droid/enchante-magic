/**
 * Loads the 3D assets of the cinematic pipeline (glTF models, textures, HDR skies)
 * on demand, shares them between spells and frees their GPU memory when the last
 * spell using them ends (see RefCache).
 *
 * - glTF/GLB with Draco or Meshopt geometry and KTX2 (Basis) textures. The decoders
 *   are copied into /three/ by scripts/prepare-assets.mjs and only fetched when a
 *   file needs them.
 * - HDR (Radiance .hdr) environment maps, prefiltered with PMREM for PBR lighting
 *   (its shaders compiled ahead, beside the show: see warmEnvironments).
 * - Every asset file must be listed in src/core/credits.ts with its licence.
 *
 * Usage, in a spell:
 *   const gltf = await assets.gltf('/assets/dragon/dragon.glb');   // acquire
 *   ...
 *   assets.release('/assets/dragon/dragon.glb');                    // when the spell ends
 * A model is shared: clone its scene (SkeletonUtils.clone) before changing it.
 */
import * as THREE from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RefCache } from './refCache';
import { queueCompile, whenLinked } from '../programs';

type Asset = GLTF | THREE.Texture;

/**
 * The cube size every environment here is prefiltered at: fromScene's default, and a
 * 1k HDR's (PMREM takes width / 4). The filter shaders compiled ahead are built for it.
 */
const ENV_CUBE = 256;
/** a driver that never reports a shader linked is not waited on longer (it then compiles on first use, as before) */
const LINK_WAIT_MS = 30_000;

/** the PMREMGenerator internals the warm-up uses (three r181), each checked before use */
interface PmremInternals {
  _setSize?: (cubeSize: number) => void;
  _allocateTargets?: () => THREE.WebGLRenderTarget;
  compileEquirectangularShader?: () => void;
  _ggxMaterial?: THREE.Material | null;
  _blurMaterial?: THREE.Material | null;
  _equirectMaterial?: THREE.Material | null;
}

/** frees every geometry, material and texture under `root` */
export function disposeObject3D(root: THREE.Object3D) {
  const textures = new Set<THREE.Texture>();
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (mesh.geometry) mesh.geometry.dispose();
    const mats = mesh.material ? (Array.isArray(mesh.material) ? mesh.material : [mesh.material]) : [];
    for (const m of mats) {
      for (const v of Object.values(m)) if (v instanceof THREE.Texture) textures.add(v);
      const uniforms = (m as THREE.ShaderMaterial).uniforms;
      if (uniforms) for (const u of Object.values(uniforms)) if (u?.value instanceof THREE.Texture) textures.add(u.value);
      m.dispose();
    }
    const skinned = o as THREE.SkinnedMesh;
    if (skinned.isSkinnedMesh) skinned.skeleton?.dispose();
    // a light that cast shadows holds its shadow map (a render target and its texture)
    // until it is disposed: one more texture left on the GPU each time a world was rebuilt
    const light = o as THREE.Light;
    if (light.isLight) light.dispose();
  });
  for (const t of textures) t.dispose();
}

/**
 * A prefiltered environment is the texture of a PMREM render target, and three.js
 * frees a render target's texture only when the target itself is disposed:
 * `texture.dispose()` alone left it on the GPU (one HDR cube map, ~6 MB, for every
 * world built). Disposing the returned texture now frees its target.
 */
export function ownedTexture(rt: THREE.WebGLRenderTarget): THREE.Texture {
  const t = rt.texture;
  const free = () => {
    t.removeEventListener('dispose', free);
    rt.dispose();
  };
  t.addEventListener('dispose', free);
  return t;
}

/**
 * An image file as a texture, decoded off the main thread. An <img> (TextureLoader) is
 * decoded by the browser on the main thread when it is first uploaded: on the first frame
 * a world was shown, ~0.5 s of frozen show for the forest's textures (a 2730 x 1866
 * backdrop, a 2k bark). A bitmap is decoded beside the show while the world loads, flipped
 * and colour-converted as three.js would have (WebGL cannot flip a bitmap as it uploads it),
 * as GLTFLoader does for the models. Where bitmaps cannot be flipped (Safari before 17,
 * Firefox before 98) the <img> is kept.
 */
async function imageTexture(url: string, srgb: boolean): Promise<THREE.Texture> {
  if (!decodesOffThread()) return new THREE.TextureLoader().loadAsync(url);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  const bitmap = await createImageBitmap(await res.blob(), {
    imageOrientation: 'flipY',
    premultiplyAlpha: 'none',
    // (three.js lets the browser apply an image's colour profile to colour textures only)
    colorSpaceConversion: srgb ? 'default' : 'none',
  });
  const t = new THREE.Texture(bitmap);
  t.flipY = false;
  t.needsUpdate = true;
  return t;
}

let offThread: boolean | null = null;
function decodesOffThread() {
  if (offThread === null) {
    const ua = typeof navigator === 'undefined' ? '' : navigator.userAgent;
    const safari = /^((?!chrome|android).)*safari/i.test(ua) ? Number(ua.match(/Version\/(\d+)/)?.[1] ?? 0) : Infinity;
    const firefox = /Firefox\/(\d+)/.exec(ua);
    offThread = typeof createImageBitmap === 'function' && typeof fetch === 'function' && safari >= 17 && !(firefox && Number(firefox[1]) < 98);
  }
  return offThread;
}

export class AssetManager {
  private cache = new RefCache<Asset>();
  private gltfLoader: Promise<import('three/examples/jsm/loaders/GLTFLoader.js').GLTFLoader> | null = null;
  private pmrem: THREE.PMREMGenerator | null = null;
  private envWarm: Promise<void> | null = null;

  constructor(private renderer: THREE.WebGLRenderer) {}

  private loader() {
    this.gltfLoader ??= (async () => {
      const [{ GLTFLoader }, { DRACOLoader }, { KTX2Loader }, { MeshoptDecoder }] = await Promise.all([
        import('three/examples/jsm/loaders/GLTFLoader.js'),
        import('three/examples/jsm/loaders/DRACOLoader.js'),
        import('three/examples/jsm/loaders/KTX2Loader.js'),
        import('three/examples/jsm/libs/meshopt_decoder.module.js'),
      ]);
      const draco = new DRACOLoader().setDecoderPath('/three/draco/');
      const ktx2 = new KTX2Loader().setTranscoderPath('/three/basis/').detectSupport(this.renderer);
      return new GLTFLoader().setDRACOLoader(draco).setKTX2Loader(ktx2).setMeshoptDecoder(MeshoptDecoder);
    })();
    return this.gltfLoader;
  }

  /** a glTF/GLB model (shared: clone before you change it) */
  gltf(url: string): Promise<GLTF> {
    return this.cache.acquire(
      url,
      async () => (await this.loader()).loadAsync(url),
      (a) => disposeObject3D((a as GLTF).scene),
    ) as Promise<GLTF>;
  }

  /** a colour texture (sRGB) or a data texture (normal, roughness: linear) */
  texture(url: string, srgb = true): Promise<THREE.Texture> {
    return this.cache.acquire(
      `${url}#${srgb ? 's' : 'l'}`,
      async () => {
        const t = await imageTexture(url, srgb);
        t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
        t.anisotropy = Math.min(4, this.renderer.capabilities.getMaxAnisotropy());
        return t;
      },
      (t) => (t as THREE.Texture).dispose(),
    ) as Promise<THREE.Texture>;
  }

  /** an HDR sky, prefiltered for image-based lighting (scene.environment) */
  environment(url: string): Promise<THREE.Texture> {
    return this.cache.acquire(
      `${url}#env`,
      async () => {
        const { HDRLoader } = await import('three/examples/jsm/loaders/HDRLoader.js');
        const hdr = await new HDRLoader().loadAsync(url);
        hdr.mapping = THREE.EquirectangularReflectionMapping;
        await this.warmEnvironments();
        this.pmrem ??= new THREE.PMREMGenerator(this.renderer);
        const env = ownedTexture(this.pmrem.fromEquirectangular(hdr));
        hdr.dispose();
        return env;
      },
      (t) => (t as THREE.Texture).dispose(),
    ) as Promise<THREE.Texture>;
  }

  /**
   * image-based lighting painted in code: a small scene (a sky dome, glowing
   * shapes) prefiltered like an HDR sky. Not cached: the caller disposes it.
   * The scene's own shaders (its sky) are compiled beside the show first, for the
   * cube camera PMREM draws it with, while the filter shaders finish compiling.
   */
  async environmentFromScene(scene: THREE.Scene): Promise<THREE.Texture> {
    const r = this.renderer;
    const probe = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType });
    const cube = new THREE.PerspectiveCamera(90, 1, 0.1, 100);
    try {
      await Promise.all([this.warmEnvironments(), this.compileAhead(probe, () => r.compile(scene, cube))]);
    } finally {
      probe.dispose();
    }
    this.pmrem ??= new THREE.PMREMGenerator(this.renderer);
    return ownedTexture(this.pmrem.fromScene(scene, 0.02));
  }

  /**
   * Compiles the prefiltering shaders before the first environment is made, beside the
   * show (KHR_parallel_shader_compile). three.js compiled them on first use, inside
   * fromScene / fromEquirectangular, and needed the result there and then: its GGX
   * filter (a 256-sample loop) takes seconds to compile on Direct3D, and the whole page
   * froze that long while a world was built (7.9 s on the owner's laptop). Started when
   * the world renderer is made, so it is usually done before a kingdom needs it.
   * Resolves at once if the generator's internals are not the expected ones (its
   * shaders then compile on first use, as before).
   */
  warmEnvironments(): Promise<void> {
    return (this.envWarm ??= this.compilePrefilter());
  }

  private async compilePrefilter() {
    const r = this.renderer;
    const pmrem = (this.pmrem ??= new THREE.PMREMGenerator(r));
    const g = pmrem as unknown as PmremInternals;
    if (typeof g._setSize !== 'function' || typeof g._allocateTargets !== 'function' || typeof g.compileEquirectangularShader !== 'function') return;
    const probe = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType });
    const geometry = new THREE.BufferGeometry();
    const flat = new THREE.OrthographicCamera();
    /** one of the generator's shaders, when its turn comes (unless the generator was freed meanwhile: its materials went with it) */
    const ahead = (compile: () => THREE.Material | null | undefined) => this.compileAhead(probe, () => (this.pmrem === pmrem ? [compile()] : []));
    /** a filter material compiled as the generator compiles its own: alone, with no scene */
    const alone = (m: THREE.Material | null | undefined) => {
      if (m) r.compile(new THREE.Mesh(geometry, m), flat);
      return m;
    };
    try {
      g._setSize(ENV_CUBE);
      // makes the filter materials for this size (the output target it returns is never drawn into)
      g._allocateTargets().dispose();
      await Promise.all([
        // (the generator makes this one itself, and compiles it for whatever target is bound)
        ahead(() => {
          g.compileEquirectangularShader!();
          return g._equirectMaterial;
        }),
        ahead(() => alone(g._blurMaterial)),
        ahead(() => alone(g._ggxMaterial)),
      ]);
    } catch {
      // (an unexpected generator: its shaders compile on first use)
    } finally {
      geometry.dispose();
      probe.dispose();
    }
  }

  /**
   * Runs `compile` with `target` bound (shader variants differ between the screen and a
   * target) in turn with everything else compiled ahead (see ../programs: a few shaders at
   * a time), and resolves once the driver has linked the programs of the materials it gives
   * back (and they were looked over): polled, never asked for outright. Never rejects
   * (what was not compiled compiles on first use).
   */
  private async compileAhead(target: THREE.WebGLRenderTarget, compile: () => Iterable<THREE.Material | null | undefined>): Promise<void> {
    const r = this.renderer;
    let materials: (THREE.Material | null | undefined)[] = [];
    try {
      await queueCompile(r, () => {
        const prev = r.getRenderTarget();
        try {
          r.setRenderTarget(target);
          materials = [...compile()];
        } finally {
          r.setRenderTarget(prev);
        }
      });
    } catch {
      return;
    }
    const programs = materials.flatMap((m) => {
      const p = m ? (r.properties.get(m) as { currentProgram?: unknown }).currentProgram : undefined;
      return p === undefined ? [] : [p];
    });
    // (a driver that never reports them linked is not waited on for ever)
    await Promise.race([whenLinked(r, programs), new Promise<void>((resolve) => setTimeout(resolve, LINK_WAIT_MS))]);
  }

  /** `key` is the url given to gltf(), or `${url}#s` / `#l` / `#env` */
  release(urlOrKey: string) {
    for (const k of [urlOrKey, `${urlOrKey}#s`, `${urlOrKey}#l`, `${urlOrKey}#env`]) {
      if (this.cache.refs(k) > 0) {
        this.cache.release(k);
        return;
      }
    }
  }

  get loaded() {
    return this.cache.size;
  }

  dispose() {
    this.cache.clear();
    this.pmrem?.dispose();
    this.pmrem = null;
    this.envWarm = null;
  }
}
