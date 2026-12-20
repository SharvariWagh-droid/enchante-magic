/**
 * One 3D kingdom: its own scene, camera and assets. The WorldRenderer loads it on
 * demand, updates and draws it while it is on screen, and frees it a while after.
 */
import type * as THREE from 'three';
import type { AssetManager } from '../gl/assets/AssetManager';
import type { KingdomFrame, KingdomId } from './worldHost';

export interface KingdomQuality {
  /** 0 = low … 2 = high */
  tier: number;
  shadows: boolean;
  shadowSize: number;
  /** instance count multiplier for vegetation, particles */
  density: number;
}

export function qualityFor(tier: number): KingdomQuality {
  if (tier >= 2) return { tier: 2, shadows: true, shadowSize: 2048, density: 1 };
  if (tier === 1) return { tier: 1, shadows: true, shadowSize: 1024, density: 0.75 };
  return { tier: 0, shadows: false, shadowSize: 512, density: 0.45 };
}

export interface Kingdom {
  readonly id: KingdomId;
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  /** every asset url it acquired (released on dispose) */
  load(assets: AssetManager, q: KingdomQuality): Promise<void>;
  /** advance the world; `aspect` = stage width / height */
  update(f: KingdomFrame, dt: number, time: number, aspect: number): void;
  dispose(assets: AssetManager): void;
}

/** a small seeded random generator (layouts are the same every visit) */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
