/**
 * The light half of the kingdom renderer (no three.js here): the engine asks for a
 * kingdom, learns when it is ready, and hands it one small frame description per
 * frame. The heavy half (WorldRenderer + the kingdom scenes) is loaded only when a
 * kingdom is first wanted.
 *
 * A KINGDOM is a full 3D world (perspective camera, PBR materials, HDR light,
 * shadows, fog, real scanned assets) drawn as the BACKGROUND of the show; the 2D
 * stage (your small mirror image, the spell effects, Pip, the panel) is laid over
 * it by the compositor. Until a kingdom is ready, or when WebGL is missing, the old
 * painted 2D world is used: nothing breaks while assets stream in.
 */
import { recordLoad } from '../core/perfMarks';
import { fireMode } from '../show/awakening/fireChoice';
/** (the five elements' kingdoms, and the Grand Finale's realm where their guardians meet) */
export type KingdomId = 'fire' | 'ice' | 'water' | 'nature' | 'lightning' | 'finale';

/** the kingdoms that have a 3D world (the rest keep the 2D painted world for now) */
// (fire is 3D only for PYRATHOS; ?phoenix and ?vorkhal keep their painted scenes)
export const KINGDOMS_3D: ReadonlySet<KingdomId> = new Set<KingdomId>(fireMode() === 'pyrathos' ? ['nature', 'ice', 'lightning', 'water', 'fire', 'finale'] : ['nature', 'ice', 'lightning', 'water', 'finale']);

export type KingdomPhase = 'idle' | 'tease' | 'surge' | 'cut' | 'split' | 'emerge' | 'flight' | 'after';

export interface KingdomFrame {
  id: KingdomId;
  /** how much of the picture the kingdom fills, 0..1 (fades in on the surge, out after) */
  k: number;
  phase: KingdomPhase;
  /** seconds since the phase began */
  pt: number;
  /** the casting palm, 0..1 across and down the stage (mirrored like the picture), or null */
  palm: { x: number; y: number; open: boolean } | null;
  /** (the Grand Finale) the magician: their height as a share of the stage (0..1), and how
   *  far their head leans from their body's centre (-1 left … 1 right, mirrored like the picture) */
  subject?: { h: number; lean?: number } | null;
}

export type KingdomStatus = 'none' | 'loading' | 'ready' | 'failed';

const status = new Map<KingdomId, KingdomStatus>();
let requestFn: ((id: KingdomId) => void) | null = null;
const pending = new Set<KingdomId>();

export function kingdomStatus(id: KingdomId): KingdomStatus {
  return status.get(id) ?? 'none';
}
const loadingSince = new Map<KingdomId, number>();
export function setKingdomStatus(id: KingdomId, s: KingdomStatus) {
  // (the performance meter shows how long each kingdom took to load)
  if (s === 'loading') loadingSince.set(id, performance.now());
  if (s === 'ready' && loadingSince.has(id)) {
    recordLoad(`${id} kingdom (3D world)`, performance.now() - loadingSince.get(id)!);
    loadingSince.delete(id);
  }
  if (s === 'ready') lastReadyAt = performance.now();
  status.set(id, s);
}
let lastReadyAt = -1e9;
/**
 * A kingdom is being built, or became ready less than 4 s ago (its shaders are
 * still compiling): frames are slow for reasons quality cannot fix, so the
 * automatic quality must not judge them.
 */
export function kingdomsSettling(now = performance.now()): boolean {
  if (now - lastReadyAt < 4000) return true;
  for (const v of status.values()) if (v === 'loading') return true;
  return false;
}
/** the kingdom is drawn by the GPU this frame (the 2D stage may leave its background clear) */
export function kingdomReady(id: string | null | undefined): boolean {
  return !!id && status.get(id as KingdomId) === 'ready';
}

/** start loading a kingdom's assets (idempotent); the renderer registers itself on load */
export function requestKingdom(id: KingdomId) {
  if (!KINGDOMS_3D.has(id)) return;
  const s = kingdomStatus(id);
  if (s === 'loading' || s === 'ready' || s === 'failed') return;
  if (requestFn) requestFn(id);
  else pending.add(id);
}

/** the renderer, once loaded, takes the requests (including any made before it existed) */
export function setKingdomLoader(fn: ((id: KingdomId) => void) | null) {
  requestFn = fn;
  if (fn) {
    for (const id of pending) fn(id);
    pending.clear();
  }
}

/** tests */
export function resetKingdoms() {
  status.clear();
  pending.clear();
  requestFn = null;
  beats.length = 0;
}

/**
 * A guardian's big moments (fire at the sky, a swoop past you, a pounce, a howl,
 * a bow…), told by its kingdom as they happen so Pip can react to them.
 */
export type GuardianBeat =
  | 'breath'
  | 'cruise'
  | 'swoop'
  | 'call'
  | 'flight'
  | 'land'
  | 'display'
  | 'prance'
  | 'hunt'
  | 'howl'
  | 'dance'
  | 'bow'
  | 'rear'
  | 'stroll'
  | 'graze';
const beats: { id: KingdomId; beat: GuardianBeat }[] = [];
export function guardianBeat(id: KingdomId, beat: GuardianBeat) {
  if (beats.length < 6) beats.push({ id, beat });
}
/** the beats told since the last call, oldest first */
export function takeGuardianBeats() {
  return beats.splice(0, beats.length);
}

/**
 * The Nature kingdom's guardian: AURELIA, a white deer with golden antlers and
 * fairy wings, who walks out of the trees and bows to you. The forest reindeer
 * (?reindeer) and the procedural alicorn (?alicorn) can still be seen.
 */
export function alicornEnabled() {
  return typeof location !== 'undefined' && new URLSearchParams(location.search).has('alicorn');
}
/** AURELIA by default; ?reindeer shows the forest reindeer and ?alicorn the alicorn */
export function guardianKind(): 'alicorn' | 'reindeer' | 'aurelia' | 'sylvan' {
  if (alicornEnabled()) return 'alicorn';
  const q = typeof location !== 'undefined' ? new URLSearchParams(location.search) : null;
  if (q?.has('reindeer')) return 'reindeer';
  // SYLVARA (russet summer deer, amber eyes, a flowing tail, living antlers of vines, leaves
  // and blossoms) is the forest's guardian; AURELIA (white deer, golden antlers, fairy wings) with ?aurelia
  if (q?.has('aurelia')) return 'aurelia';
  return 'sylvan';
}

/** the Lightning kingdom's guardian: KERAVYN the storm wolf by default; ?kaelum (or ?griffin) shows KAELUM the storm griffin */
export type StormGuardian = 'wolf' | 'kaelum';
/**
 * The fire kingdom's guardian: PYRATHOS is the phoenix of the Never-Ending Hat (the same
 * bird, drawn on the WebGL layer over the volcano); ?firedragon brings back the eastern
 * fire dragon that rose in the volcano before. Either way the volcano shows one creature.
 */
export type FireGuardian = 'phoenix' | 'dragon';
export function fireGuardianFrom(search: string): FireGuardian {
  return new URLSearchParams(search).has('firedragon') ? 'dragon' : 'phoenix';
}
export function fireGuardian(): FireGuardian {
  return typeof location === 'undefined' ? 'phoenix' : fireGuardianFrom(location.search);
}
/**
 * The water kingdom's guardian: NERATHYS is the Dragon Egg's dragon (the same 3D body,
 * in sapphire and silver, wingless, swimming like a serpent); ?seaserpent brings back
 * the sculpted eastern sea dragon.
 */
export type WaterGuardian = 'egg' | 'serpent';
export function waterGuardianFrom(search: string): WaterGuardian {
  return new URLSearchParams(search).has('seaserpent') ? 'serpent' : 'egg';
}
export function waterGuardian(): WaterGuardian {
  return typeof location === 'undefined' ? 'egg' : waterGuardianFrom(location.search);
}

/**
 * NIVARA, the ice guardian: a snow leopard of the frozen peaks (default), or the
 * earlier celestial fox with ?icefox.
 */
export type IceGuardian = 'leopard' | 'fox';
export function iceGuardianFrom(search: string): IceGuardian {
  return new URLSearchParams(search).has('icefox') ? 'fox' : 'leopard';
}
export function iceGuardian(): IceGuardian {
  return typeof location === 'undefined' ? 'leopard' : iceGuardianFrom(location.search);
}

export function stormGuardianFrom(search: string): StormGuardian {
  const q = new URLSearchParams(search);
  return q.has('kaelum') || q.has('griffin') ? 'kaelum' : 'wolf';
}
export function stormGuardian(): StormGuardian {
  return typeof location === 'undefined' ? 'wolf' : stormGuardianFrom(location.search);
}
