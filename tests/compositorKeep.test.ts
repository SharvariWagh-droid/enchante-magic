import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { Compositor } from '../src/gl/Compositor';

/** just what the compositor asks of a renderer before it draws */
function fakeRenderer(w = 640, h = 360) {
  return {
    extensions: { has: () => true },
    getDrawingBufferSize: (v: THREE.Vector2) => v.set(w, h),
  } as unknown as THREE.WebGLRenderer;
}

type Inside = {
  ensure(tier: number): void;
  down: THREE.WebGLRenderTarget[];
  up: THREE.WebGLRenderTarget[];
  frameTex: THREE.Texture | null;
  blit: THREE.ShaderMaterial;
  final: THREE.ShaderMaterial;
  atmosMat: THREE.ShaderMaterial;
};

describe('the cinematic compositor between kingdoms', () => {
  it('frees its render targets but keeps its compiled passes (rebuilding them froze every cast)', () => {
    const stage = { width: 320, height: 180 } as HTMLCanvasElement;
    const comp = new Compositor(fakeRenderer(), stage);
    const c = comp as unknown as Inside;
    c.ensure(1);
    const targets = [...c.down, ...c.up];
    expect(targets.length).toBeGreaterThan(0);
    const freed = targets.map((rt) => vi.spyOn(rt, 'dispose'));
    const passes = [c.blit, c.final, c.atmosMat].map((m) => vi.spyOn(m, 'dispose'));

    comp.releaseTargets();
    for (const s of freed) expect(s).toHaveBeenCalledTimes(1);
    for (const s of passes) expect(s).not.toHaveBeenCalled();
    expect(c.down).toHaveLength(0);
    expect(c.frameTex).toBeNull();

    // the next kingdom frame makes new targets at the current size
    c.ensure(1);
    expect(c.down.length).toBeGreaterThan(0);
    expect(c.down.every((t) => !targets.includes(t))).toBe(true);
    expect(c.frameTex).not.toBeNull();

    // a real teardown still frees the passes
    comp.dispose();
    for (const s of passes) expect(s).toHaveBeenCalledTimes(1);
  });
});
