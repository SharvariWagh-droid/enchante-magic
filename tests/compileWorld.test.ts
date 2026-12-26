import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { compileWorld, uploadTextures } from '../src/world/compileWorld';

type Pass = { lights: number; meshes: string[]; materials: THREE.Material[]; skinned: boolean[]; target: unknown; fog: unknown; outstanding: number };
type FakeProgram = { left: number; isReady: () => boolean };

/**
 * records what each compile() would prepare: the lights in view, the meshes reached, the
 * fog it is keyed by, and how many programs were still compiling when it was called
 */
function fakeRenderer(pollsUntilLinked = 0, shadowMap?: { enabled: boolean; type: THREE.ShadowMapType }) {
  const passes: Pass[] = [];
  const programs: FakeProgram[] = [];
  let target: unknown = 'screen';
  const r = {
    info: { programs },
    shadowMap,
    getRenderTarget: () => target,
    setRenderTarget: (t: unknown) => {
      target = t;
    },
    getContext: () => ({ isContextLost: () => false }),
    compile(scene: THREE.Object3D, _camera: THREE.Camera, targetScene: THREE.Object3D | null = null) {
      // (as three.js: lights through traverseVisible of the target scene and of the object
      // compiled, materials through traverse of the object compiled; keyed by the target's fog)
      const world = targetScene ?? scene;
      let lights = 0;
      const count = (o: THREE.Object3D) => {
        if ((o as THREE.Light).isLight) lights++;
      };
      world.traverseVisible(count);
      if (scene !== world) scene.traverseVisible(count);
      const outstanding = programs.filter((p) => p.left > 0).length;
      const meshes: string[] = [];
      const materials: THREE.Material[] = [];
      const skinned: boolean[] = [];
      scene.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) {
          meshes.push(o.name);
          materials.push((o as THREE.Mesh).material as THREE.Material);
          skinned.push((o as THREE.SkinnedMesh).isSkinnedMesh === true);
          const p: FakeProgram = { left: pollsUntilLinked, isReady: () => p.left-- <= 0 };
          programs.push(p);
        }
      });
      passes.push({ lights, meshes, materials, skinned, target, fog: (world as THREE.Scene).fog ?? null, outstanding });
    },
  };
  return { renderer: r as unknown as THREE.WebGLRenderer, passes, programs, target: () => target };
}

const isDepth = (p: Pass) => p.materials[0] instanceof THREE.MeshDepthMaterial;
/** lights three.js would count for a frame: those in view */
const lightsInView = (scene: THREE.Object3D) => {
  let n = 0;
  scene.traverseVisible((o) => {
    if ((o as THREE.Light).isLight) n++;
  });
  return n;
};
/** "mesh:lights" for every mesh compiled (not the shadow stand-ins) */
const compiled = (passes: Pass[]) =>
  passes
    .filter((p) => !isDepth(p))
    .flatMap((p) => p.meshes.map((m) => `${m}:${p.lights}`))
    .sort();

function world() {
  const scene = new THREE.Scene();
  const mesh = (name: string) => Object.assign(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial()), { name });
  scene.add(new THREE.DirectionalLight(), new THREE.PointLight(), mesh('ground'));
  // the guardian: hidden until it emerges, with a light of its own
  const guardian = new THREE.Group();
  guardian.add(mesh('guardian body'), new THREE.PointLight());
  guardian.visible = false;
  // an effect hidden at rest (no light)
  const burst = mesh('burst');
  burst.visible = false;
  scene.add(guardian, burst);
  return { scene, guardian, burst };
}

describe('compiling a world before it is shown', () => {
  it("compiles the world once, with the guardian's light in view; a dark stand-in keeps that count while the guardian is hidden", async () => {
    const { scene, guardian, burst } = world();
    const f = fakeRenderer();
    const probe = new THREE.WebGLRenderTarget(4, 4);
    const kept = await compileWorld(f.renderer, scene, new THREE.PerspectiveCamera(), probe);

    // everything, the hidden guardian and effect too, with the guardian's light in view (3 lights), once
    expect(compiled(f.passes)).toEqual(['burst:3', 'ground:3', 'guardian body:3']);
    // each object alone, into the render target
    for (const p of f.passes) {
      expect(p.meshes).toHaveLength(1);
      expect(p.target).toBe(probe);
    }

    // the world is left as it was
    expect(guardian.visible).toBe(false);
    expect(burst.visible).toBe(false);
    expect(Object.prototype.hasOwnProperty.call(guardian, 'traverse')).toBe(false);
    expect(f.target()).toBe('screen');

    // every frame then has the 3 lights it was compiled for: before the guardian emerges
    // (its light's stand-in in view, dark), while it is out, and once it has left
    kept.beforeFrame();
    expect(lightsInView(scene)).toBe(3);
    // (only the guardian's light is out of view: only its stand-in is in view)
    const inView = scene.children.filter((o) => o.name.startsWith('stand-in') && o.visible);
    expect(inView).toHaveLength(1);
    const standIn = inView[0] as THREE.PointLight;
    expect(standIn.isPointLight).toBe(true);
    expect(standIn.intensity).toBe(0);
    guardian.visible = true;
    kept.beforeFrame();
    expect(lightsInView(scene)).toBe(3);
    expect(standIn.visible).toBe(false);
    guardian.visible = false;
    kept.beforeFrame();
    expect(lightsInView(scene)).toBe(3);

    // and they leave with the world
    kept.release();
    expect(scene.children.some((o) => o.name.startsWith('stand-in'))).toBe(false);
  });

  it('compiles a hidden light that casts a shadow both ways (a stand-in would draw a shadow map of its own)', async () => {
    const scene = new THREE.Scene();
    const mesh = (name: string) => Object.assign(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial()), { name });
    const lantern = new THREE.Group();
    const beam = new THREE.SpotLight();
    beam.castShadow = true;
    lantern.add(mesh('lantern glass'), beam);
    lantern.visible = false;
    scene.add(new THREE.DirectionalLight(), mesh('ground'), lantern);
    const f = fakeRenderer();
    const kept = await compileWorld(f.renderer, scene, new THREE.PerspectiveCamera(), new THREE.WebGLRenderTarget(4, 4));
    // with the lantern's light (2) and without it (1); the lantern is never drawn without its light
    expect(compiled(f.passes)).toEqual(['ground:1', 'ground:2', 'lantern glass:2']);
    kept.beforeFrame();
    expect(lightsInView(scene)).toBe(1);
    expect(lantern.visible).toBe(false);
  });

  it('compiles once when no hidden object carries a light', async () => {
    const scene = new THREE.Scene();
    scene.add(new THREE.PointLight(), Object.assign(new THREE.Mesh(), { name: 'ground', visible: false }));
    const f = fakeRenderer();
    await compileWorld(f.renderer, scene, new THREE.PerspectiveCamera(), new THREE.WebGLRenderTarget(4, 4));
    expect(compiled(f.passes)).toEqual(['ground:1']);
  });

  it("compiles the shadow pass's depth materials too: each caster, fog-free, with and without the guardian's light", async () => {
    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x112233, 0.03);
    const sun = new THREE.DirectionalLight();
    sun.castShadow = true;
    const leaf = new THREE.MeshStandardMaterial({ name: 'leaf', map: new THREE.Texture(), alphaTest: 0.5, side: THREE.DoubleSide });
    const ground = Object.assign(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ name: 'stone' })), { name: 'ground', castShadow: true });
    const fern = Object.assign(new THREE.Mesh(new THREE.BoxGeometry(), leaf), { name: 'fern', castShadow: true });
    const mist = Object.assign(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial()), { name: 'mist' });
    // the guardian: a skinned body that casts a shadow, a light of its own inside it, hidden until it emerges
    const guardian = new THREE.Group();
    const body = Object.assign(new THREE.SkinnedMesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ name: 'scales' })), { name: 'body', castShadow: true });
    body.add(new THREE.PointLight());
    guardian.add(body);
    guardian.visible = false;
    scene.add(sun, new THREE.HemisphereLight(), ground, fern, mist, guardian);

    const f = fakeRenderer(0, { enabled: true, type: THREE.PCFSoftShadowMap });
    const kept = await compileWorld(f.renderer, scene, new THREE.PerspectiveCamera(), new THREE.WebGLRenderTarget(4, 4));

    // the world's own materials are keyed by its fog, the light inside the body counted once
    expect(compiled(f.passes)).toEqual(['body:3', 'fern:3', 'ground:3', 'mist:3']);
    for (const p of f.passes.filter((q) => !isDepth(q))) expect(p.fog).toBe(scene.fog);

    const depth = f.passes.filter(isDepth);
    // every mesh (a creature switches its shadow on as it appears: the mist may cast one
    // later), the hidden guardian's body too, with the lights of every frame (the body's
    // light or its stand-in: 3)
    expect(depth.map((p) => `${p.meshes[0]}:${p.lights}`).sort()).toEqual(['body:3', 'fern:3', 'ground:3', 'mist:3']);
    for (const p of depth) {
      expect(p.meshes).toHaveLength(1);
      expect(p.fog).toBeNull();
      expect((p.materials[0] as THREE.MeshDepthMaterial).depthPacking).toBe(THREE.RGBADepthPacking);
    }
    // set up as three.js sets its own: the leaf's cut-out and its side (double stays double), a plain stone's back face
    const fernDepth = depth.find((p) => p.meshes[0] === 'fern')!.materials[0] as THREE.MeshDepthMaterial;
    expect(fernDepth.map).toBe(leaf.map);
    expect(fernDepth.alphaTest).toBe(0.5);
    expect(fernDepth.side).toBe(THREE.DoubleSide);
    expect((depth.find((p) => p.meshes[0] === 'ground')!.materials[0] as THREE.Material).side).toBe(THREE.BackSide);
    // the body stands in as itself (skinned)
    expect(depth.filter((p) => p.meshes[0] === 'body').every((p) => p.skinned[0])).toBe(true);
    // the world is left as it was
    expect(scene.fog).toBeInstanceOf(THREE.FogExp2);
    expect(guardian.visible).toBe(false);
    expect(body.material).toBeInstanceOf(THREE.MeshStandardMaterial);

    // the stand-ins live until the world is freed (three.js frees a program with its last material)
    const twins = new Set(depth.map((p) => p.materials[0]));
    const freed: THREE.Material[] = [];
    for (const t of twins) t.addEventListener('dispose', () => freed.push(t));
    expect(freed).toHaveLength(0);
    kept.release();
    expect(freed).toHaveLength(twins.size);
  });

  it('compiles no depth materials when nothing in the world casts a shadow', async () => {
    const { scene } = world();
    const f = fakeRenderer(0, { enabled: true, type: THREE.PCFSoftShadowMap });
    await compileWorld(f.renderer, scene, new THREE.PerspectiveCamera(), new THREE.WebGLRenderTarget(4, 4));
    expect(f.passes.some(isDepth)).toBe(false);
  });

  it('hands the driver a few shaders at a time, never the whole world at once', async () => {
    const scene = new THREE.Scene();
    scene.add(new THREE.DirectionalLight());
    for (let i = 0; i < 20; i++) scene.add(Object.assign(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial()), { name: `rock ${i}` }));
    const f = fakeRenderer(4);
    await compileWorld(f.renderer, scene, new THREE.PerspectiveCamera(), new THREE.WebGLRenderTarget(4, 4));
    expect(f.passes).toHaveLength(20);
    expect(Math.max(...f.passes.map((p) => p.outstanding))).toBeLessThan(4);
  });

  it('resolves only once every new program is linked', async () => {
    const { scene } = world();
    const f = fakeRenderer(3);
    let done = false;
    const p = compileWorld(f.renderer, scene, new THREE.PerspectiveCamera(), new THREE.WebGLRenderTarget(4, 4)).then(() => {
      done = true;
    });
    expect(done).toBe(false);
    await p;
    expect(f.programs.every((q) => q.isReady())).toBe(true);
  });
});

describe("uploading a world's textures before it is shown", () => {
  it("uploads every texture its materials draw with, the hidden guardian's too, but no render target or empty texture", async () => {
    const tex = (name: string) => Object.assign(new THREE.Texture({ width: 4, height: 4 } as unknown as HTMLImageElement), { name, needsUpdate: true });
    const bark = tex('bark');
    const eye = tex('eye');
    const glow = tex('glow');
    const empty = new THREE.Texture();
    const rt = new THREE.WebGLRenderTarget(4, 4);
    const scene = new THREE.Scene();
    scene.add(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ map: bark, normalMap: empty })));
    const guardian = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.ShaderMaterial({ uniforms: { uEye: { value: eye }, uGlow: { value: glow }, uFeed: { value: rt.texture } } }));
    guardian.visible = false;
    scene.add(guardian);
    const uploaded: string[] = [];
    const renderer = { getContext: () => ({ isContextLost: () => false }), initTexture: (t: THREE.Texture) => uploaded.push(t.name) } as unknown as THREE.WebGLRenderer;
    await uploadTextures(renderer, scene);
    expect(uploaded.sort()).toEqual(['bark', 'eye', 'glow']);
  });
});
