/**
 * An elemental guardian that lives in a 3D kingdom (src/world/kingdoms): the
 * awakening's gesture, timing and voice stay those of the element's painted scene
 * (`fallback`), which is still drawn whenever the 3D kingdom cannot be (no WebGL,
 * or it failed to load). While the 3D kingdom is on its way or shown, nothing of
 * the painted scene is drawn or loaded: no second creature, no 2D stand-in.
 */
import { kingdomStatus, type KingdomId } from '../../world/worldHost';
import type { PalmTrail } from './motion';
import type { AwakenFrame, AwakenScene } from './types';

export interface GuardianSpec {
  title: string;
  subtitle: string;
  color: string;
  /** the 3D guardian's emerge phase (s) and how long it then holds its guardian pose */
  emergeS: number;
  holdS: number;
}

export class Guardian3DScene implements AwakenScene {
  constructor(
    private readonly fallback: AwakenScene,
    private readonly spec: GuardianSpec,
  ) {}

  get element() {
    return this.fallback.element;
  }

  /** settled once the creature is due: the 3D guardian, or the painted one for good */
  private mode: '3d' | '2d' | null = null;

  /** the 3D kingdom is ready or loading (then the surge waits for it); once the
   *  creature is due this is settled and never changes mid-awakening, so a world
   *  that finishes loading late cannot leave the stage empty or show two creatures */
  get in3D() {
    if (this.mode) return this.mode === '3d';
    const s = kingdomStatus(this.fallback.element as KingdomId);
    return s === 'ready' || s === 'loading';
  }

  /** called by the awakening as the surge ends */
  commit() {
    if (!this.mode) this.mode = kingdomStatus(this.fallback.element as KingdomId) === 'ready' ? '3d' : '2d';
  }

  get title() {
    return this.in3D ? this.spec.title : this.fallback.title;
  }
  get subtitle() {
    return this.in3D ? this.spec.subtitle : this.fallback.subtitle;
  }
  get color() {
    return this.in3D ? this.spec.color : this.fallback.color;
  }
  get surgeS() {
    return this.fallback.surgeS;
  }
  /** (fire's swipe-to-cut belongs to the painted phoenix: the 3D dragon rises without it) */
  get needsCut() {
    return this.in3D ? false : this.fallback.needsCut;
  }
  get emergeS() {
    return this.in3D ? this.spec.emergeS : this.fallback.emergeS;
  }
  get flightS() {
    return this.in3D ? this.spec.holdS : this.fallback.flightS;
  }
  get hint() {
    return this.fallback.hint;
  }

  progress(trail: PalmTrail, f: AwakenFrame) {
    return this.fallback.progress(trail, f);
  }

  update(f: AwakenFrame) {
    if (!this.in3D) this.fallback.update(f);
  }

  renderBehind(g: CanvasRenderingContext2D, f: AwakenFrame) {
    if (!this.in3D) this.fallback.renderBehind(g, f);
  }

  renderFront(g: CanvasRenderingContext2D, f: AwakenFrame) {
    if (!this.in3D) this.fallback.renderFront(g, f);
  }

  reset() {
    this.mode = null;
    this.fallback.reset();
  }
}
