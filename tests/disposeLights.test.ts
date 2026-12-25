import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { disposeObject3D } from '../src/gl/assets/AssetManager';

describe('disposing a world', () => {
  it('frees the shadow maps of its lights (they were left on the GPU at every rebuild)', () => {
    const scene = new THREE.Scene();
    const sun = new THREE.DirectionalLight(0xffffff, 1);
    sun.castShadow = true;
    // (the renderer makes the map on the first shadowed frame)
    sun.shadow.map = new THREE.WebGLRenderTarget(4, 4);
    const lamp = new THREE.PointLight(0xffffff, 1);
    lamp.castShadow = true;
    lamp.shadow.map = new THREE.WebGLRenderTarget(4, 4);
    scene.add(sun, new THREE.Group().add(lamp), new THREE.HemisphereLight());
    const spies = [vi.spyOn(sun.shadow.map, 'dispose'), vi.spyOn(lamp.shadow.map, 'dispose')];
    disposeObject3D(scene);
    for (const s of spies) expect(s).toHaveBeenCalled();
  });
});
