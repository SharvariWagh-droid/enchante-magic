/**
 * Loads the 3D assets of the cinematic pipeline (glTF models, textures, HDR skies)
 * on demand, shares them between spells and frees their GPU memory when the last
 * spell using them ends (see RefCache).
 *
 * - glTF/GLB with Draco or Meshopt geometry and KTX2 (Basis) textures. The decoders
 *   are copied into /three/ by scripts/prepare-assets.mjs and only fetched when a
 *   file needs them.
 * - HDR (Radiance .hdr) environment maps, prefiltered with PMREM for PBR lighting.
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

type Asset = GLTF | THREE.Texture;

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

export class AssetManager {
  private cache = new RefCache<Asset>();
  private gltfLoader: Promise<import('three/examples/jsm/loaders/GLTFLoader.js').GLTFLoader> | null = null;
  private pmrem: THREE.PMREMGenerator | null = null;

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
        const t = await new THREE.TextureLoader().loadAsync(url);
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
   */
  environmentFromScene(scene: THREE.Scene): THREE.Texture {
    this.pmrem ??= new THREE.PMREMGenerator(this.renderer);
    return ownedTexture(this.pmrem.fromScene(scene, 0.02));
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
  }
}
