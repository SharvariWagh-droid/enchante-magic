import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { compileWorld } from '../src/world/compileWorld';

/** records what each compile() would prepare: the lights in view and the meshes reached */
function fakeRenderer(pollsUntilLinked = 0) {
  const passes: { lights: number; meshes: string[]; target: unknown }[] = [];
  const programs: { isReady: () => boolean }[] = [];
  let target: unknown = 'screen';
  const r = {
    info: { programs },
    getRenderTarget: () => target,
    setRenderTarget: (t: unknown) => {
      target = t;
    },
    getContext: () => ({ isContextLost: () => false }),
    compile(scene: THREE.Object3D) {
      // (as three.js: lights through traverseVisible, materials through traverse)
      let lights = 0;
      scene.traverseVisible((o) => {
        if ((o as THREE.Light).isLight) lights++;
      });
      const meshes: string[] = [];
      scene.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) {
          meshes.push(o.name);
          let polls = pollsUntilLinked;
          programs.push({ isReady: () => polls-- <= 0 });
        }
      });
      passes.push({ lights, meshes, target });
    },
  };
  return { renderer: r as unknown as THREE.WebGLRenderer, passes, programs, target: () => target };
}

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
  it('compiles with the guardian and its light, then without them (three.js keys shaders by light count)', async () => {
    const { scene, guardian, burst } = world();
    const f = fakeRenderer();
    const probe = new THREE.WebGLRenderTarget(4, 4);
    await compileWorld(f.renderer, scene, new THREE.PerspectiveCamera(), probe);

    expect(f.passes).toHaveLength(2);
    expect(f.passes[0].lights).toBe(3);
    expect(f.passes[0].meshes.sort()).toEqual(['burst', 'ground', 'guardian body']);
    // the frames before the guardian emerges: its light is not in view, its body is not drawn
    expect(f.passes[1].lights).toBe(2);
    expect(f.passes[1].meshes.sort()).toEqual(['burst', 'ground']);
    for (const p of f.passes) expect(p.target).toBe(probe);

    // the world is left as it was
    expect(guardian.visible).toBe(false);
    expect(burst.visible).toBe(false);
    expect(Object.prototype.hasOwnProperty.call(guardian, 'traverse')).toBe(false);
    expect(f.target()).toBe('screen');
  });

  it('compiles once when no hidden object carries a light', async () => {
    const scene = new THREE.Scene();
    scene.add(new THREE.PointLight(), Object.assign(new THREE.Mesh(), { name: 'ground', visible: false }));
    const f = fakeRenderer();
    await compileWorld(f.renderer, scene, new THREE.PerspectiveCamera(), new THREE.WebGLRenderTarget(4, 4));
    expect(f.passes).toHaveLength(1);
    expect(f.passes[0].meshes).toEqual(['ground']);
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
