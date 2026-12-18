/**
 * The WebGL layer: a three.js canvas laid over the 2D stage with
 * `mix-blend-mode: screen`, so black is see-through and light adds to the
 * camera image (right for fire, light and glow). Loaded on demand; when no 3D
 * effect is on stage it is hidden and costs nothing.
 *
 * World units are stage CSS px with the origin at the stage centre and y up.
 * The perspective camera is placed so the z = 0 plane maps 1:1 onto the stage,
 * so a creature at z = 0 sits exactly where the 2D logic put it, and parts that
 * swing toward or away from the camera get real perspective.
 */
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { glStageCanvas, setGLFrame, type GLFrameInfo } from './glHost';

const FOV = 30;

export class GLLayer {
  readonly canvas: HTMLCanvasElement;
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(FOV, 1, 10, 50000);
  /** stage size in CSS px */
  w = 1;
  h = 1;
  /** GL backing pixels per CSS px */
  pixelRatio = 1;
  /** camera distance from the z = 0 plane (world units) */
  dist = 1;
  tier = 2;
  lost = false;
  private composer: EffectComposer | null = null;
  private bloom: UnrealBloomPass | null = null;
  private shown = false;
  private sizeKey = '';

  constructor(stage: HTMLCanvasElement) {
    const c = document.createElement('canvas');
    c.className = 'stage-gl';
    c.setAttribute('aria-hidden', 'true');
    c.style.display = 'none';
    stage.parentElement?.insertBefore(c, stage.nextSibling);
    this.canvas = c;
    this.renderer = new THREE.WebGLRenderer({ canvas: c, antialias: false, alpha: false, powerPreference: 'high-performance', stencil: false });
    this.renderer.setClearColor(0x000000, 1);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.95;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    c.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.lost = true;
    });
    c.addEventListener('webglcontextrestored', () => {
      this.lost = false;
      this.sizeKey = '';
    });
  }

  /** stage px (y down) → world (y up, origin at the centre) */
  toWorld(x: number, y: number, out = new THREE.Vector3()) {
    return out.set(x - this.w / 2, this.h / 2 - y, 0);
  }

  add(o: THREE.Object3D) {
    this.scene.add(o);
  }
  remove(o: THREE.Object3D) {
    this.scene.remove(o);
  }

  frame(info: GLFrameInfo) {
    const active = this.scene.children.length > 0 && !this.lost;
    if (!active) {
      if (this.shown) {
        this.canvas.style.display = 'none';
        this.shown = false;
      }
      return;
    }
    if (!this.shown) {
      this.canvas.style.display = 'block';
      this.shown = true;
    }
    this.resize(info);
    const filter = info.frozen ? 'saturate(0.2) brightness(0.85)' : '';
    if (this.canvas.style.filter !== filter) this.canvas.style.filter = filter;
    if (this.composer) this.composer.render();
    else this.renderer.render(this.scene, this.camera);
  }

  private resize(info: GLFrameInfo) {
    const pr = Math.min(info.dpr, info.tier >= 2 ? 1.5 : info.tier === 1 ? 1 : 0.75);
    const key = `${info.w}x${info.h}@${pr}/${info.tier}`;
    if (key === this.sizeKey) return;
    this.sizeKey = key;
    this.w = info.w;
    this.h = info.h;
    this.pixelRatio = pr;
    this.tier = info.tier;
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(info.w, info.h, false);
    this.dist = info.h / 2 / Math.tan(THREE.MathUtils.degToRad(FOV / 2));
    this.camera.aspect = info.w / info.h;
    this.camera.near = this.dist * 0.05;
    this.camera.far = this.dist * 4;
    this.camera.position.set(0, 0, this.dist);
    this.camera.lookAt(0, 0, 0);
    this.camera.updateProjectionMatrix();
    // bloom only where the device can afford it; it is what makes fire glow
    this.composer?.dispose();
    this.bloom?.dispose();
    this.composer = null;
    this.bloom = null;
    if (info.tier >= 1) {
      const composer = new EffectComposer(this.renderer);
      composer.setPixelRatio(pr);
      composer.setSize(info.w, info.h);
      composer.addPass(new RenderPass(this.scene, this.camera));
      const scale = info.tier >= 2 ? 0.5 : 0.35;
      this.bloom = new UnrealBloomPass(new THREE.Vector2(info.w * scale, info.h * scale), 0.42, 0.35, 0.42);
      composer.addPass(this.bloom);
      composer.addPass(new OutputPass());
      this.composer = composer;
    }
  }

  dispose() {
    this.composer?.dispose();
    this.bloom?.dispose();
    this.renderer.dispose();
    this.canvas.remove();
  }
}

let layer: GLLayer | null = null;
let failed = false;

/** the shared layer, created on first use; null when WebGL is unavailable */
export function getGLLayer(): GLLayer | null {
  if (layer || failed) return layer;
  const stage = glStageCanvas();
  if (!stage) return null;
  try {
    layer = new GLLayer(stage);
  } catch (err) {
    console.warn('[enchanté] WebGL unavailable, using 2D effects', err);
    failed = true;
    return null;
  }
  const l = layer;
  setGLFrame(
    (info) => l.frame(info),
    () => {
      l.dispose();
      layer = null;
      setGLFrame(null, null);
    },
  );
  return layer;
}
