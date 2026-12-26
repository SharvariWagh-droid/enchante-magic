import { afterEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { AssetManager } from '../src/gl/assets/AssetManager';

/**
 * A renderer that records what each compile() prepared, and the render target bound at
 * the time; each program reports itself linked after `polls` checks (as a driver
 * compiling in parallel does).
 */
function fakeRenderer(polls = 2) {
  const compiled: { names: string[]; target: unknown }[] = [];
  const programs: unknown[] = [];
  const store = new WeakMap<object, Record<string, unknown>>();
  let target: unknown = 'screen';
  let lost = false;
  const checks = { n: 0 };
  const r = {
    info: { programs },
    properties: {
      get(o: object) {
        if (!store.has(o)) store.set(o, {});
        return store.get(o)!;
      },
    },
    getRenderTarget: () => target,
    setRenderTarget: (t: unknown) => {
      target = t;
    },
    getContext: () => ({ isContextLost: () => lost }),
    compile(scene: THREE.Object3D) {
      const mats = new Set<THREE.Material>();
      scene.traverse((o) => {
        const m = (o as THREE.Mesh).material as THREE.Material | undefined;
        if ((o as THREE.Mesh).isMesh && m && !mats.has(m)) {
          mats.add(m);
          let left = polls;
          const program = {
            isReady: () => {
              checks.n++;
              return left-- <= 0;
            },
          };
          r.properties.get(m).currentProgram = program;
          programs.push(program);
        }
      });
      compiled.push({ names: [...mats].map((m) => m.name), target });
      return mats;
    },
  };
  return {
    renderer: r as unknown as THREE.WebGLRenderer,
    compiled,
    checks,
    target: () => target,
    loseContext: () => {
      lost = true;
    },
  };
}

type Internals = { _ggxMaterial: THREE.ShaderMaterial | null; _setSize(n: number): void; _allocateTargets(): THREE.WebGLRenderTarget };
const generatorOf = (a: AssetManager) => (a as unknown as { pmrem: Internals }).pmrem;

afterEach(() => {
  vi.restoreAllMocks();
});

describe('the environment filter compiled ahead (no freeze while a world is built)', () => {
  it("compiles PMREM's filter shaders into a render target, then waits until they are linked", async () => {
    const f = fakeRenderer(3);
    const a = new AssetManager(f.renderer);
    await a.warmEnvironments();

    const all = f.compiled.flatMap((c) => c.names);
    expect(all).toEqual(expect.arrayContaining(['PMREMGGXConvolution', 'SphericalGaussianBlur', 'EquirectangularToCubeUV']));
    // compiled for a render target, as PMREM draws (variants differ from the screen's)
    for (const c of f.compiled) expect(c.target).not.toBe('screen');
    // and the target the show had bound is given back
    expect(f.target()).toBe('screen');
    // the link status was polled until every program reported ready
    expect(f.checks.n).toBeGreaterThanOrEqual(4);
  });

  it('compiles once, at the size the worlds prefilter at (a painted sky, and a 1k HDR)', async () => {
    const f = fakeRenderer(0);
    const a = new AssetManager(f.renderer);
    const p = a.warmEnvironments();
    expect(a.warmEnvironments()).toBe(p);
    await p;
    const n = f.compiled.length;
    await a.warmEnvironments();
    expect(f.compiled.length).toBe(n);

    const g = generatorOf(a);
    const ggx = g._ggxMaterial;
    expect(ggx).toBeTruthy();
    expect(ggx!.defines.CUBEUV_MAX_MIP).toBe('8.0');
    // fromScene (size 256) and fromEquirectangular of a 1024-wide HDR (1024 / 4) keep the compiled material
    g._setSize(256);
    g._allocateTargets().dispose();
    expect(g._ggxMaterial).toBe(ggx);
    g._setSize(1024 / 4);
    g._allocateTargets().dispose();
    expect(g._ggxMaterial).toBe(ggx);
  });

  it('stops waiting when the GPU context is lost', async () => {
    const f = fakeRenderer(Number.POSITIVE_INFINITY);
    const a = new AssetManager(f.renderer);
    const p = a.warmEnvironments();
    setTimeout(f.loseContext, 30);
    await expect(p).resolves.toBeUndefined();
  });

  it('an unexpected generator does not hold up the world (its shaders then compile on first use)', async () => {
    vi.spyOn(THREE.PMREMGenerator.prototype as unknown as Internals, '_allocateTargets').mockImplementation(() => {
      throw new Error('not the r181 generator');
    });
    const f = fakeRenderer(0);
    const a = new AssetManager(f.renderer);
    await expect(a.warmEnvironments()).resolves.toBeUndefined();
    expect(f.target()).toBe('screen');
  });

  it("a painted sky's own shaders are compiled (for a render target) before it is prefiltered", async () => {
    const f = fakeRenderer(1);
    const a = new AssetManager(f.renderer);
    const order: string[] = [];
    vi.spyOn(THREE.PMREMGenerator.prototype, 'fromScene').mockImplementation(() => {
      order.push(`prefilter after ${f.compiled.length} compiles`);
      return new THREE.WebGLRenderTarget(4, 4);
    });
    const scene = new THREE.Scene();
    scene.add(new THREE.Mesh(new THREE.SphereGeometry(1), new THREE.ShaderMaterial({ name: 'sky' })));
    const env = await a.environmentFromScene(scene);

    const sky = f.compiled.find((c) => c.names.includes('sky'));
    expect(sky).toBeTruthy();
    expect(sky!.target).not.toBe('screen');
    expect(order).toEqual([`prefilter after ${f.compiled.length} compiles`]);
    expect(f.target()).toBe('screen');
    expect(env).toBeInstanceOf(THREE.Texture);
  });
});
