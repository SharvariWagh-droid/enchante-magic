import * as THREE from 'three';

/**
 * Compiles every shader a world will draw with before it is shown, and resolves once the
 * GPU has linked them all (with KHR_parallel_shader_compile this runs beside the show
 * instead of blocking it).
 *
 * - Every object is compiled, the hidden ones too (the guardian is hidden until it
 *   emerges), into `target`: shader variants differ between the screen and a render
 *   target, and the kingdoms draw into the compositor's HDR target.
 * - three.js keys every shader by the number of lights in view, and each guardian carries
 *   a light of its own. So the world is compiled a second time with the hidden objects
 *   that carry lights left hidden: the frames drawn before the guardian emerges, at the
 *   start of every cast. Compiled with the guardian shown only, those frames compiled the
 *   world's shaders again, on the main thread, as the cast began.
 *
 * Resolves at once if the driver refuses to compile ahead (the shaders then compile on
 * their first draw).
 */
export function compileWorld(renderer: THREE.WebGLRenderer, scene: THREE.Object3D, camera: THREE.Camera, target: THREE.WebGLRenderTarget): Promise<void> {
  const hidden: THREE.Object3D[] = [];
  scene.traverse((o) => {
    if (!o.visible) hidden.push(o);
  });
  const carriers = hidden.filter(carriesLight);
  const before = new Set(renderer.info.programs ?? []);
  const prevTarget = renderer.getRenderTarget();
  try {
    renderer.setRenderTarget(target);
    for (const o of hidden) o.visible = true;
    renderer.compile(scene, camera);
    if (carriers.length) {
      for (const o of carriers) {
        o.visible = false;
        // (their own shaders were compiled above, and they are never drawn without their light)
        skipSubtree(o);
      }
      renderer.compile(scene, camera);
    }
  } catch {
    return Promise.resolve();
  } finally {
    for (const o of carriers) restoreSubtree(o);
    for (const o of hidden) o.visible = false;
    renderer.setRenderTarget(prevTarget);
  }
  const fresh = (renderer.info.programs ?? []).filter((p) => !before.has(p));
  return whenLinked(renderer, fresh);
}

function carriesLight(o: THREE.Object3D) {
  let lit = false;
  o.traverse((c) => {
    if ((c as THREE.Light).isLight === true) lit = true;
  });
  return lit;
}

// three.js gathers the materials to compile with scene.traverse, which descends through
// each child's own traverse(): shadowing it leaves that subtree out of the second pass
function skipSubtree(o: THREE.Object3D) {
  Object.defineProperty(o, 'traverse', { value: () => {}, configurable: true, writable: true });
}

function restoreSubtree(o: THREE.Object3D) {
  delete (o as { traverse?: unknown }).traverse;
}

/** polls each program's link status without blocking (as compileAsync does) */
function whenLinked(renderer: THREE.WebGLRenderer, programs: readonly unknown[]): Promise<void> {
  const gl = renderer.getContext();
  // (three.js reports a program ready at once when the driver cannot compile in parallel)
  const ready = (p: unknown) => (p as { isReady?: () => boolean }).isReady?.() ?? true;
  return new Promise((resolve) => {
    const check = () => {
      if (gl.isContextLost() || programs.every(ready)) resolve();
      else setTimeout(check, 10);
    };
    check();
  });
}
