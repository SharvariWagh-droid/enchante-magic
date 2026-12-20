import type { Vec2 } from '../../core/math';
import type { AwakenElement } from '../fairy/personality';
import type { FrameContext } from '../types';
import type { PalmTrail } from './motion';

export type AwakenPhase = 'idle' | 'tease' | 'surge' | 'cut' | 'split' | 'emerge' | 'flight' | 'after';

export interface AwakenFrame {
  ctx: FrameContext;
  phase: AwakenPhase;
  /** seconds since this phase began */
  pt: number;
  /** environment strength 0..1 (fades in on the surge, out after) */
  env: number;
  /** how solid a behind-the-user scene may be (lower without a person mask) */
  behind: number;
  /** the casting palm in stage px, if any */
  palm: Vec2 | null;
  /** how much of the world a 3D kingdom draws (0..1): painted scenery steps back as it comes in */
  kingdom: number;
}

/** One element's secret second level: its movement, world, creature and title. */
export interface AwakenScene {
  readonly element: AwakenElement;
  readonly title: string;
  readonly subtitle: string;
  /** the creature's colour for the title card */
  readonly color: string;
  /** seconds of surge before the creature (or the cut) */
  readonly surgeS: number;
  /** a second gesture (fire's cut) is needed after the surge */
  readonly needsCut: boolean;
  /** seconds of emerging and flying */
  readonly emergeS: number;
  readonly flightS: number;
  /** 0..1 progress of the special movement */
  progress(trail: PalmTrail, f: AwakenFrame): number;
  /** short instruction for the panel while the movement is expected */
  readonly hint: string;
  update(f: AwakenFrame): void;
  renderBehind(g: CanvasRenderingContext2D, f: AwakenFrame): void;
  renderFront(g: CanvasRenderingContext2D, f: AwakenFrame): void;
  reset(): void;
}
