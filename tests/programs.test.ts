import { describe, expect, it } from 'vitest';
import type * as THREE from 'three';
import { IN_FLIGHT, linked, queueCompile, whenFewer, whenLinked } from '../src/gl/programs';

/** a three.js program that reports itself linked after `polls` checks, counting how often it was looked over */
function program(polls: number) {
  const p = {
    left: polls,
    lookedOver: 0,
    isReady: () => p.left-- <= 0,
    getUniforms: () => p.lookedOver++,
    getAttributes: () => undefined,
  };
  return p;
}

const renderer = (lost = () => false) => ({ getContext: () => ({ isContextLost: lost }) }) as unknown as THREE.WebGLRenderer;

describe('waiting for shaders compiled ahead', () => {
  it('a program still compiling is only polled; once linked it is looked over as on its first draw', () => {
    const p = program(1);
    expect(linked(p)).toBe(false);
    expect(p.lookedOver).toBe(0);
    expect(linked(p)).toBe(true);
    expect(p.lookedOver).toBe(1);
  });

  it('waits until fewer than n are compiling, and gives back the rest', async () => {
    const quick = program(0);
    const slow = program(1000);
    const left = await whenFewer(renderer(), [quick, slow, program(2)], 2);
    expect(left).toEqual([slow]);
    expect(quick.lookedOver).toBe(1);
  });

  it('stops waiting when the GPU context is lost', async () => {
    let lost = false;
    setTimeout(() => (lost = true), 30);
    await expect(whenLinked(renderer(() => lost), [program(Number.POSITIVE_INFINITY)])).resolves.toBeUndefined();
  });
});

/** a renderer whose compile() makes one program, linked after `polls` checks */
function compiler(polls: number, lost = () => false) {
  const programs: ReturnType<typeof program>[] = [];
  const r = { info: { programs }, getContext: () => ({ isContextLost: lost }) } as unknown as THREE.WebGLRenderer;
  const make = () => {
    const p = program(polls);
    programs.push(p);
    return p;
  };
  return { r, programs, make, compiling: () => programs.filter((p) => p.left >= 0).length };
}

describe('one queue for everything compiled ahead', () => {
  it('every caller shares one limit: a few shaders compiling at once, handed over in the order asked', async () => {
    const c = compiler(3);
    const order: string[] = [];
    let most = 0;
    const job = (name: string) =>
      queueCompile(c.r, () => {
        most = Math.max(most, c.compiling());
        order.push(name);
        c.make();
      });
    // (the compositor's passes, the light filter, a world: asked for at once)
    const made = await Promise.all(['blit', 'final', 'ggx', 'blur', 'rock', 'tree', 'guardian'].map(job));
    expect(order).toEqual(['blit', 'final', 'ggx', 'blur', 'rock', 'tree', 'guardian']);
    expect(most).toBeLessThan(IN_FLIGHT);
    // each resolves with the program it made
    expect(made.map((m) => m.length)).toEqual([1, 1, 1, 1, 1, 1, 1]);
    expect(new Set(made.flat()).size).toBe(7);
  });

  it('a compile that throws does not hold up the rest', async () => {
    const c = compiler(0);
    const failed = queueCompile(c.r, () => {
      throw new Error('driver said no');
    });
    const next = queueCompile(c.r, () => c.make());
    await expect(failed).rejects.toThrow('driver said no');
    expect(await next).toHaveLength(1);
  });

  it('compiles nothing on a lost context', async () => {
    const c = compiler(0, () => true);
    let ran = false;
    await expect(
      queueCompile(c.r, () => {
        ran = true;
      }),
    ).resolves.toEqual([]);
    expect(ran).toBe(false);
  });

  it('a program freed while compiling no longer counts', async () => {
    const c = compiler(Number.POSITIVE_INFINITY);
    for (let i = 0; i < IN_FLIGHT; i++) await queueCompile(c.r, () => c.make());
    // the gate is full of programs that never link; the world they belonged to is freed
    let ran = false;
    const next = queueCompile(c.r, () => {
      ran = true;
    });
    await new Promise((r) => setTimeout(r, 30));
    expect(ran).toBe(false);
    c.programs.splice(0, c.programs.length);
    await next;
    expect(ran).toBe(true);
  });
});
