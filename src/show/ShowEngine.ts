import { glStats, recentLoads, timeLoad } from '../core/perfMarks';
import { Store } from '../core/store';
import { clamp, easeInOutCubic, lerp, rand, pick } from '../core/math';
import type { Vec2 } from '../core/math';
import { sound, type Sfx } from '../audio/SoundEngine';
import { MicListener } from '../audio/MicListener';
import { PipVoice } from '../audio/PipVoice';
import { commonLines } from './fairy/personality';
import { PersonLayer } from '../effects/PersonLayer';
import { warmFireIdle } from '../effects/fireTex';
import { warmMirrorArt } from './mirror/mirrorFrame';
import { ParticleSystem } from '../effects/ParticleSystem';
import { View } from '../effects/View';
import { glowSprite, starSprite } from '../effects/sprites';
import { GestureEngine, describeShape, type GestureEvent } from '../gestures/GestureEngine';
import { DEFAULT_GESTURE_SETTINGS, THRESHOLDS, type GestureSettings, type TrickId } from '../gestures/gestureConfig';
import { HandTracker, type RawHand } from '../vision/HandTracker';
import { HandGlide } from '../vision/handGlide';
import { PoseTracker } from '../vision/PoseTracker';
import type { LoadStep, SegmentationFrame, VisionCapabilities } from '../vision/VisionEngine';
import { VisionClient } from '../vision/VisionClient';
import { attachGLStage, disposeGL, glCompositing, glFrame, loadGL } from '../gl/glHost';
import { KINGDOMS_3D, kingdomReady, kingdomsSettling, kingdomStatus, requestKingdom, type KingdomFrame } from '../world/worldHost';
import { MediaAccessError, attachStream, describeMediaError, openCamera, stopStream } from '../vision/camera';
import { HAND_CONNECTIONS, type HeadState, type TrackedHand } from '../vision/types';
import { trickInfo } from './tricks';
import type { FrameContext, Trick, TrickStatus } from './types';
import { RitualTrick } from './tricks/RitualTrick';
import { parseCommand, type CommandResult, type ShowCommand } from './commands';
import { SPECIES } from '../effects/flowers/species';
import { WandSystem } from './wand/WandSystem';
import { VanishTrick } from './tricks/VanishTrick';
import { ButterflyTrick } from './tricks/ButterflyTrick';
import { SnowGlobeTrick } from './tricks/SnowGlobeTrick';
import { ShadowTrick } from './tricks/ShadowTrick';
import { FireflyTrick } from './tricks/FireflyTrick';
import { HeartTrick } from './tricks/HeartTrick';
import { ElementsTrick, type Element } from './tricks/ElementsTrick';
import { FinaleTrick } from './tricks/FinaleTrick';
import { LivingFlowerTrick } from './tricks/LivingFlowerTrick';
import { HatTrick } from './tricks/HatTrick';
import { UniverseTrick } from './tricks/UniverseTrick';
import { DragonEggTrick } from './tricks/DragonEggTrick';
import { RoseTrick } from './tricks/RoseTrick';
import { MirrorTrick } from './tricks/MirrorTrick';
import { PipPrank, type PrankFrameInfo } from './fairy/PipPrank';
import { GhostTrick } from './tricks/GhostTrick';
import { filterName, type FilterId } from './ghost/faceFilters';
import { FaceTracker } from '../vision/FaceTracker';
import type { FaceFrame } from '../vision/VisionEngine';
import { FairyCompanion } from './fairy/FairyCompanion';
import type { FairyCue, FairyMode, MagicKey } from './fairy/personality';
import { ShowDirector, type DirectorEvent } from './ShowDirector';
import { judgeFrames, shouldPace, type Verdict } from './framePacing';

export type Quality = 'low' | 'medium' | 'high';
/** 'auto' adapts between the fixed levels from the measured frame rate */
export type Intensity = Quality | 'auto';
export type InitStep = 'camera' | LoadStep | 'ready';
export type MicState = 'off' | 'requesting' | 'listening' | 'denied' | 'unavailable';

export interface ShowState {
  phase: 'idle' | 'starting' | 'running' | 'error';
  initStep: InitStep | null;
  error: string | null;
  camera: 'off' | 'live' | 'disabled' | 'error';
  cameraMessage: string | null;
  mic: MicState;
  micMessage: string | null;
  leftHand: string;
  rightHand: string;
  handsCount: number;
  headTracked: boolean;
  gesture: string | null;
  trick: TrickId;
  trickStatus: TrickStatus;
  paused: boolean;
  soundOn: boolean;
  /** the background music only (sound effects and Pip's voice follow soundOn) */
  musicOn: boolean;
  intensity: Intensity;
  /** the level actually in use (differs from `intensity` only in auto mode) */
  quality: Quality;
  debug: boolean;
  /** show the performance meter on the stage */
  perfHud: boolean;
  /** the fairy companion's mode, and what she is saying right now */
  fairyMode: FairyMode;
  /** Pip speaks her lines aloud (browser speech synthesis) */
  pipVoice: boolean;
  /** less motion: no flashes or shakes (defaults to the OS setting) */
  reducedMotion: boolean;
  /** the cinematic compositor (bloom, light spill, colour grade) on medium and high */
  cinematic: boolean;
  fairyLine: string | null;
  /** Pip is showing the gesture demonstration card */
  fairyDemo: boolean;
  fps: number;
  inferenceMs: number;
  caps: VisionCapabilities | null;
  element: Element;
  settings: GestureSettings;
  bgCoverage: number;
  capturing: number | null;
  /** the guided show: the act on stage (null outside the show), and the closing bow */
  showAct: { index: number; total: number; title: string } | null;
  showBow: boolean;
}

const SETTINGS_KEY = 'enchante.settings.v1';
const PREFS_KEY = 'enchante.prefs.v1';

function loadJSON<T>(key: string, fallback: T): T {
  try {
    const v = localStorage.getItem(key);
    return v ? { ...fallback, ...JSON.parse(v) } : fallback;
  } catch {
    return fallback;
  }
}

/**
 * Per-level budgets. `maxPixels` caps the canvas backing store: on a large
 * high-DPI screen the stage could otherwise be 8+ megapixels, and every
 * full-screen pass (camera, overlay, glows) costs fill-rate per pixel.
 */
const INTENSITY: Record<Quality, { k: number; dpr: number; maxParticles: number; maxPixels: number }> = {
  // a canvas above ~2 Mpx costs a lot of fill-rate on laptop graphics for little
  // visible gain over a camera picture that is itself only 1280×720
  low: { k: 0.4, dpr: 1, maxParticles: 1400, maxPixels: 0.9e6 },
  medium: { k: 0.7, dpr: 1.25, maxParticles: 2800, maxPixels: 1.4e6 },
  high: { k: 1, dpr: 1.5, maxParticles: 4200, maxPixels: 2.1e6 },
};

/**
 * Orchestrates the whole show: camera → vision → gesture recognition →
 * trick controllers → canvas rendering, in a single requestAnimationFrame
 * loop. React only talks to it through methods and the throttled `store`.
 */
export class ShowEngine {
  readonly store: Store<ShowState>;
  private video: HTMLVideoElement | null = null;
  private canvas: HTMLCanvasElement | null = null;
  private g: CanvasRenderingContext2D | null = null;
  private stream: MediaStream | null = null;
  private vision: VisionClient | null = null;
  /** the exact frame the current segmentation mask belongs to (vanish compositing) */
  private segSource: ImageBitmap | HTMLVideoElement | null = null;
  private mic = new MicListener();
  private voice = new PipVoice();
  private person = new PersonLayer();
  /** 0 = you as you are, 1 = small in the corner while a picture fills the room */
  private smallMe = 0;
  /** how far your cut-out has slid to the middle of the stage (a spell's centrepiece) */
  private centreK = 0;
  /** ... and how much it is scaled there, so the top of your head is a third of the way down */
  private centreScale = 1;
  private headroomScale(v: View) {
    const body = this.head?.body;
    if (!body || body.h <= 0) return this.centreScale;
    const head = this.head!.center;
    const top = Math.min(body.y * v.scale + v.oy, head.y * v.scale + v.oy - v.unit * 0.12);
    const want = v.h * 0.32;
    return top >= want ? 1 : clamp((v.h - want) / Math.max(1, v.h - top), 0.62, 1);
  }
  private smallAt = 0;
  private centreX = 0.5;
  private readonly cueFairy = (c: FairyCue) => this.fairy.cue(c);
  private readonly mapView = (p: Vec2) => this.view.map(p);
  /** Pip's Revenge: her secret pranks */
  readonly prank = new PipPrank();
  private prankInfo(): PrankFrameInfo {
    const s = this.liveStatus;
    return {
      mode: this.fairy.mode,
      pip: this.fairy.pos,
      pipR: this.fairy.radius,
      quiet: !!s && s.step === 0 && !s.done,
      say: (beat) => this.fairy.cue({ kind: 'prank', beat }),
      visit: (at, seconds) => this.fairy.visit(at, seconds),
    };
  }
  // (the cut-out shows the live camera picture inside the latest mask: smooth and sharp)
  private readonly personCut = () => (this.video ? this.person.get(this.seg, this.video, this.view.videoW, this.view.videoH) : null);
  private handTracker: HandTracker;
  private poseTracker = new PoseTracker();
  readonly gestures: GestureEngine;
  private view = new View();
  private particles = new ParticleSystem(INTENSITY.high.maxParticles);
  private raf: number | null = null;
  private resizeObs: ResizeObserver | null = null;
  private needsResize = true;
  private lastNow = 0;
  private lastVideoTime = -1;
  private frameCount = 0;
  private fpsT = 0;
  private lastStoreT = 0;
  private infMs = 0;
  /** exponential moving averages (ms) of each part of a frame, for profiling */
  readonly perf = { hands: 0, pose: 0, seg: 0, face: 0, logic: 0, render: 0, frame: 0, visionFrames: 0, frames: 0 };
  private ema(key: 'hands' | 'pose' | 'seg' | 'face' | 'logic' | 'render' | 'frame', ms: number) {
    this.perf[key] = this.perf[key] * 0.92 + ms * 0.08;
  }
  private hands: { left: TrackedHand | null; right: TrackedHand | null } = { left: null, right: null };
  /** the hands as drawn: eased between camera results so the magic glides (gestures read `hands`) */
  private glide = new HandGlide();
  private head: HeadState | null = null;
  private seg: SegmentationFrame | null = null;
  private pendingTransients: number[] = [];
  private pendingEvents: GestureEvent[] = [];
  private trickSwitchAt = -1e9;
  private destroyed = false;
  private poseTick = 0;
  private capturingUntil = 0;
  private onVisibility = () => {
    if (document.hidden) sound.stopMusic();
    else if (this.store.get().soundOn && this.store.get().musicOn && this.store.get().phase === 'running') sound.startMusic();
  };

  /** Pip, the fairy companion: always on stage, whatever the spell */
  readonly fairy = new FairyCompanion();
  /** latest status of the selected spell (refreshed with the UI store) */
  private liveStatus: TrickStatus | null = null;
  /** the guided show (Pip hosts a running order of acts) */
  private director = new ShowDirector();
  /** seconds of un-paused show time: the director's clock */
  private showClock = 0;

  /** the one shared wand, used by every wand-based spell */
  readonly wand = new WandSystem();
  readonly tricks: {
    ritual: RitualTrick;
    vanish: VanishTrick;
    butterflies: ButterflyTrick;
    snowglobe: SnowGlobeTrick;
    shadows: ShadowTrick;
    fireflies: FireflyTrick;
    heart: HeartTrick;
    elements: ElementsTrick;
    finale: FinaleTrick;
    living: LivingFlowerTrick;
    hat: HatTrick;
    ghost: GhostTrick;
    universe: UniverseTrick;
    dragon: DragonEggTrick;
    rose: RoseTrick;
    mirror: MirrorTrick;
  };
  /** face landmarks (only requested while the Ghost spell is selected) */
  readonly face = new FaceTracker();

  constructor() {
    const settings = loadJSON(SETTINGS_KEY, DEFAULT_GESTURE_SETTINGS);
    const prefs = loadJSON(PREFS_KEY, { intensity: 'auto' as Intensity, soundOn: true, musicOn: undefined as boolean | undefined, debug: false, perfHud: false, fairyMode: 'mischief' as FairyMode, pipVoice: true, reducedMotion: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false, cinematic: false, rev: 0 });
    // (older versions had one switch for everything, and "Music off" on the welcome
    // screen silenced every sound effect too: that choice now means music only)
    if (prefs.musicOn === undefined) {
      prefs.musicOn = prefs.soundOn;
      prefs.soundOn = true;
    }
    // (cinematic lighting used to be on by default: it halves the frame rate on a
    // laptop graphics chip and darkens the camera, so it is now an opt-in, once)
    if ((prefs.rev ?? 0) < 2) {
      prefs.cinematic = false;
      prefs.rev = 2;
    }
    this.quality = prefs.intensity === 'auto' ? 'medium' : prefs.intensity;
    this.handTracker = new HandTracker({ swapHands: settings.swapHands, occlusionGraceMs: THRESHOLDS.occlusionGraceMs });
    this.gestures = new GestureEngine(settings);
    const butterflies = new ButterflyTrick();
    this.tricks = {
      ritual: new RitualTrick(),
      vanish: new VanishTrick(),
      butterflies,
      snowglobe: new SnowGlobeTrick(),
      shadows: new ShadowTrick(),
      fireflies: new FireflyTrick(),
      heart: new HeartTrick(),
      elements: new ElementsTrick(),
      finale: new FinaleTrick(butterflies),
      living: new LivingFlowerTrick(),
      hat: new HatTrick(),
      ghost: new GhostTrick(),
      universe: new UniverseTrick(),
      dragon: new DragonEggTrick(),
      rose: new RoseTrick(),
      mirror: new MirrorTrick(),
    };
    this.tricks.elements.onElementChange = (e) => this.store.set({ element: e });
    this.particles.max = INTENSITY[this.quality].maxParticles;
    this.store = new Store<ShowState>({
      phase: 'idle',
      initStep: null,
      error: null,
      camera: 'off',
      cameraMessage: null,
      mic: 'off',
      micMessage: null,
      leftHand: '—',
      rightHand: '—',
      handsCount: 0,
      headTracked: false,
      gesture: null,
      trick: 'ritual',
      trickStatus: { text: '', progress: null, step: 0 },
      paused: false,
      soundOn: prefs.soundOn,
      musicOn: prefs.musicOn,
      intensity: prefs.intensity,
      quality: this.quality,
      debug: prefs.debug,
      perfHud: prefs.perfHud,
      fairyMode: prefs.fairyMode === 'guide' ? 'guide' : 'mischief',
      pipVoice: prefs.pipVoice !== false,
      reducedMotion: !!prefs.reducedMotion,
      cinematic: prefs.cinematic === true,
      fairyLine: null,
      fairyDemo: false,
      fps: 0,
      inferenceMs: 0,
      caps: null,
      element: 'fire',
      settings,
      bgCoverage: 0,
      capturing: null,
      showAct: null,
      showBow: false,
    });
    sound.setMuted(!prefs.soundOn);
    sound.onPercussive = (ms) => this.mic.suppress(ms);
    this.fairy.mode = this.store.get().fairyMode;
    this.voice.setGuide(this.fairy.mode === 'guide');
    this.fairy.voiceMs = (t) => (this.store.get().pipVoice !== false && this.store.get().soundOn ? this.voice.durationMs(t) : 0);
    this.voice.setMuted(!prefs.soundOn);
    this.voice.setEnabled(prefs.pipVoice !== false);
    this.tricks.elements.awakening.guardianVoice.setEnabled(prefs.pipVoice !== false);
    this.tricks.finale.eternal.voice.setEnabled(prefs.pipVoice !== false);
    this.fairy.spellNow(trickInfo(this.store.get().trick).name);
    this.fairy.onLine = (text) => {
      this.store.set({ fairyLine: text });
      if (text && this.store.get().phase === 'running' && !this.store.get().paused) this.voice.say(text);
    };
    this.fairy.onSound = (name) => sound.play(name, 0.9);
    this.fairy.onDemo = (on) => this.store.set({ fairyDemo: on });
  }

  private trick(id: TrickId): Trick {
    return this.tricks[id];
  }

  private get trickList(): Trick[] {
    return Object.values(this.tricks);
  }

  private savePrefs() {
    const s = this.store.get();
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify({ intensity: s.intensity, soundOn: s.soundOn, musicOn: s.musicOn, debug: s.debug, perfHud: s.perfHud, fairyMode: s.fairyMode, pipVoice: s.pipVoice, reducedMotion: s.reducedMotion, cinematic: s.cinematic, rev: 2 }));
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(s.settings));
    } catch {
      /* storage unavailable (private mode) */
    }
  }

  // ------------------------------------------------------------ lifecycle
  /** bumps on every start/destroy so a stale async start can't resurrect the show */
  private gen = 0;

  async start(video: HTMLVideoElement, canvas: HTMLCanvasElement) {
    if (this.store.get().phase === 'starting' || this.store.get().phase === 'running') return;
    const my = ++this.gen;
    const stale = () => my !== this.gen;
    this.destroyed = false;
    this.video = video;
    this.canvas = canvas;
    attachGLStage(canvas);
    // NOT desynchronized: a low-latency (front-buffer) canvas shows half-drawn frames
    // under load: the raw camera picture flashed through in bands before the scene
    // covered it (seen on a Windows laptop). Normal double-buffering never shows a
    // frame until it is complete.
    // alpha: a 3D kingdom (drawn by the GPU compositor) shows through where the
    // stage leaves its background clear; otherwise the stage is fully opaque as before
    this.g = canvas.getContext('2d', { alpha: true });
    if (!this.g) {
      this.store.set({ phase: 'error', error: 'Your browser could not create a drawing surface (Canvas 2D).' });
      return;
    }
    this.store.set({ phase: 'starting', initStep: 'camera', error: null });
    let vision: VisionClient | null = null;
    try {
      if (typeof WebAssembly === 'undefined') throw new Error('This browser does not support WebAssembly, which the hand-tracking models need.');
      const stream = await openCamera();
      if (stale()) return stopStream(stream);
      await this.useStream(stream);
      if (stale()) return;
      vision = new VisionClient({
        baseUrl: new URL(import.meta.env.BASE_URL, location.href).href,
        forceCpu: new URLSearchParams(location.search).has('cpu'),
      });
      const caps = await timeLoad('vision models (hands, pose, segmentation)', vision.load((step) => !stale() && this.store.set({ initStep: step })));
      if (stale()) return vision.dispose();
      this.vision = vision;
      this.tricks.vanish.available = caps.segmentation;
      this.store.set({ caps, initStep: 'ready' });
    } catch (err) {
      if (stale()) return vision?.dispose();
      const msg =
        err instanceof MediaAccessError
          ? describeMediaError(err.kind, 'camera')
          : `The magic could not be prepared: ${(err as Error)?.message ?? err}. Check your internet connection for the first load, then try again.`;
      console.error('[enchanté] start failed', err);
      vision?.dispose();
      this.stopCamera();
      this.store.set({ phase: 'error', error: msg, camera: err instanceof MediaAccessError ? 'error' : 'off' });
      return;
    }
    this.resizeObs?.disconnect();
    this.resizeObs = new ResizeObserver(() => (this.needsResize = true));
    this.resizeObs.observe(canvas);
    document.removeEventListener('visibilitychange', this.onVisibility);
    document.addEventListener('visibilitychange', this.onVisibility);
    // leaving the page (closing the tab, navigating away): the camera is released at once
    window.removeEventListener('pagehide', this.onPageHide);
    window.addEventListener('pagehide', this.onPageHide);
    this.store.set({ phase: 'running' });
    if (this.store.get().cinematic) this.warmCinematic();
    // paint the realistic fire textures in idle moments, before any spell needs them
    warmFireIdle();
    warmMirrorArt();
    // her most common lines, fetched ahead while the show is quiet
    window.setTimeout(() => this.voice.prefetch(commonLines()), 2500);
    if (this.store.get().soundOn && this.store.get().musicOn) sound.startMusic();
    sound.setMusicLevel(0.18);
    this.selectTrick(this.store.get().trick, true);
    this.lastNow = performance.now();
    if (this.raf === null) this.raf = requestAnimationFrame(this.loop);
  }

  private async useStream(stream: MediaStream) {
    stopStream(this.stream);
    this.stream = stream;
    // react if the camera is unplugged mid-show
    stream.getVideoTracks().forEach((tr) =>
      tr.addEventListener('ended', () => {
        if (this.destroyed || this.stream !== stream) return;
        this.store.set({ camera: 'error', cameraMessage: 'The camera was disconnected. Reconnect it and turn the camera back on.' });
      }),
    );
    await attachStream(this.video!, stream);
    this.lastVideoTime = -1;
    this.store.set({ camera: 'live', cameraMessage: null });
  }

  private onPageHide = () => {
    this.stopCamera();
    this.mic.stop();
  };

  private stopCamera() {
    stopStream(this.stream);
    this.stream = null;
    if (this.video) this.video.srcObject = null;
  }

  async setCameraEnabled(on: boolean) {
    if (!on) {
      this.stopCamera();
      this.handTracker.reset();
      this.hands = { left: null, right: null };
      this.store.set({ camera: 'disabled', cameraMessage: null });
      return;
    }
    try {
      await this.useStream(await openCamera());
    } catch (err) {
      const kind = err instanceof MediaAccessError ? err.kind : 'unknown';
      this.store.set({ camera: 'error', cameraMessage: describeMediaError(kind, 'camera') });
    }
  }

  async enableMicrophone() {
    const st = this.store.get().mic;
    if (st === 'listening' || st === 'requesting') return;
    const ctx = sound.ensure();
    if (!ctx) {
      this.store.set({ mic: 'unavailable', micMessage: 'Web Audio is not supported in this browser.' });
      return;
    }
    this.store.set({ mic: 'requesting', micMessage: null });
    try {
      await this.mic.start(ctx);
      if (this.destroyed) return this.mic.stop();
      this.store.set({ mic: 'listening', micMessage: null });
    } catch (err) {
      const kind = err instanceof MediaAccessError ? err.kind : 'unknown';
      this.store.set({
        mic: kind === 'denied' ? 'denied' : 'unavailable',
        micMessage: `${describeMediaError(kind, 'microphone')} Snaps will be detected from your hand alone.`,
      });
    }
  }

  destroy() {
    this.gen++;
    this.destroyed = true;
    if (this.raf !== null) cancelAnimationFrame(this.raf);
    this.raf = null;
    this.resizeObs?.disconnect();
    this.resizeObs = null;
    document.removeEventListener('visibilitychange', this.onVisibility);
    window.removeEventListener('pagehide', this.onPageHide);
    this.stopCamera();
    this.tricks.elements.releaseGL();
    disposeGL();
    this.voice.stop();
    this.mic.stop();
    this.vision?.dispose();
    this.vision = null;
    this.setSegSource(null);
    this.seg = null;
    this.particles.clear();
    this.trickList.forEach((t) => t.reset());
    this.handTracker.reset();
    this.poseTracker.reset();
    this.gestures.reset();
    sound.setMusicLevel(0.32);
    this.store.set({ phase: 'idle', initStep: null, camera: 'off', mic: 'off', handsCount: 0 });
  }

  // ------------------------------------------------------------ controls
  selectTrick(id: TrickId, silent = false, fromShow = false) {
    // picking a spell by hand ends the guided show
    if (!fromShow && this.director.active) this.stopShow();
    const prev = this.store.get().trick;
    const ctx = this.context(performance.now(), 0, []);
    if (prev !== id || silent || fromShow) {
      this.trick(prev).exit(ctx);
      // each act of the guided show starts fresh, and leaves nothing behind
      if (fromShow) {
        this.trick(prev).reset();
        this.trick(id).reset();
      }
      // one spell's sparks, petals and snow never drift into the next
      this.particles.clear();
      this.gestures.reset();
      const tIn = performance.now();
      this.trick(id).enter(ctx);
      this.trickSwitchAt = performance.now();
      this.paced = false;
      // the meter's "transition": the switch itself, then the first full frame of the new spell
      this.transition = { to: id, startAt: ctx.t, enterMs: this.trickSwitchAt - tIn, totalMs: -1, firstFrameMs: -1 };
      this.liveStatus = null;
      this.fairy.reset();
      this.fairy.spellNow(trickInfo(id).name);
      this.voice.stop(); // the old spell's line ends with the spell
      if (!silent) {
        sound.play('select');
        if (!fromShow) this.fairy.cue({ kind: 'spell-change', spell: trickInfo(id).name });
        // in Guide Mode she demonstrates every new spell's first gesture
        if (this.fairy.mode === 'guide') this.fairy.demo(7);
      }
    }
    this.store.set({ trick: id });
    const needs = trickInfo(id).needs ?? [];
    if (needs.includes('mic')) void this.enableMicrophone();
  }

  // ------------------------------------------------------------ the guided show
  /** start the guided show: Pip introduces each act in turn, then the bow */
  startShow() {
    if (this.store.get().phase !== 'running') return false;
    this.showDirector(this.director.start(this.showClock));
    return true;
  }
  /** move straight on to the next act (or end the bow) */
  skipAct() {
    this.showDirector(this.director.skip(this.showClock));
  }
  stopShow() {
    this.director.stop();
    this.store.set({ showAct: null, showBow: false });
  }
  private showDirector(events: DirectorEvent[]) {
    for (const e of events) {
      if (e.type === 'act') {
        this.selectTrick(e.act.trick, false, true);
        this.fairy.cue({ kind: 'magic', key: `show:${e.act.trick}` as MagicKey });
        this.store.set({ showAct: { index: e.index, total: this.director.total, title: e.act.title }, showBow: false });
      } else if (e.type === 'nudge') {
        this.fairy.cue({ kind: 'magic', key: 'show:nudge' });
      } else if (e.type === 'bow') {
        sound.play('applause');
        this.fairy.cue({ kind: 'magic', key: 'show:bow' });
        this.store.set({ showAct: null, showBow: true });
      } else if (e.type === 'end') {
        this.store.set({ showAct: null, showBow: false });
      }
    }
  }

  setPaused(p: boolean) {
    this.store.set({ paused: p });
    if (p) this.voice.stop();
  }

  setReducedMotion(on: boolean) {
    this.store.set({ reducedMotion: on });
    this.savePrefs();
  }

  /** the cinematic compositor; loads the WebGL layer when turned on */
  setCinematic(on: boolean) {
    this.store.set({ cinematic: on });
    this.savePrefs();
    if (on) this.warmCinematic();
  }

  private warmCinematic() {
    void loadGL()
      .then((m) => m.getGLLayer())
      .catch(() => undefined);
  }

  /** Pip's spoken voice on/off (captions always show) */
  setPipVoice(on: boolean) {
    this.voice.setEnabled(on);
    // (the guardians' voices follow the same switch)
    this.tricks.elements.awakening.guardianVoice.setEnabled(on);
    this.tricks.finale.eternal.voice.setEnabled(on);
    this.store.set({ pipVoice: on });
    this.savePrefs();
  }

  resetScene() {
    this.particles.clear();
    this.trickList.forEach((t) => t.reset());
    this.prank.reset();
    this.wand.reset();
    this.gestures.reset();
    const id = this.store.get().trick;
    this.trick(id).enter(this.context(performance.now(), 0, []));
    sound.play('whoosh', 0.6);
  }

  setSound(on: boolean) {
    sound.setMuted(!on);
    this.voice.setMuted(!on);
    if (on && this.store.get().musicOn && this.store.get().phase === 'running') sound.startMusic();
    this.store.set({ soundOn: on });
    this.savePrefs();
  }

  /** music only: sound effects and Pip's voice are not affected */
  setMusic(on: boolean) {
    this.store.set({ musicOn: on });
    if (!on) sound.stopMusic();
    else if (this.store.get().soundOn) sound.startMusic();
    this.savePrefs();
  }

  setIntensity(level: Intensity) {
    this.store.set({ intensity: level });
    this.applyQuality(level === 'auto' ? 'medium' : level);
    this.savePrefs();
  }

  private quality: Quality;
  private applyQuality(q: Quality) {
    this.quality = q;
    this.particles.max = INTENSITY[q].maxParticles;
    this.needsResize = true;
    this.autoQ = { since: 0, iv: [], slow: 0, goodFor: 0 };
    this.renderScale = 1;
    this.scaleQ = { since: 0, iv: [], slow: 0, goodFor: 0 };
    this.store.set({ quality: q });
  }

  /**
   * Auto quality: step down only when frames are really slow for 4 s (median
   * frame time, see framePacing), step back up after 8 s of smooth frames.
   * Spell changes (3D scenes and shaders being built) are not counted.
   */
  private autoQ = { since: 0, iv: [] as number[], slow: 0, goodFor: 0 };
  private adaptQuality(now: number, frameMs: number) {
    if (this.store.get().intensity !== 'auto' || this.quality === 'low') this.adaptScale(now, frameMs);
    if (this.store.get().intensity !== 'auto') return;
    const a = this.autoQ;
    if (!a.since || document.hidden || now - this.trickSwitchAt < 3000 || kingdomsSettling(now)) {
      a.since = now;
      a.iv.length = 0;
      return;
    }
    a.iv.push(frameMs);
    if (now - a.since < 2000) return;
    const verdict = judgeFrames(a.iv, this.perf.frame, this.paced);
    this.perfVerdict = verdict;
    a.since = now;
    a.iv.length = 0;
    const levels: Quality[] = ['low', 'medium', 'high'];
    const i = levels.indexOf(this.quality);
    if (verdict === 'slow') {
      a.goodFor = 0;
      if (++a.slow >= 2 && i > 0) this.applyQuality(levels[i - 1]);
    } else if (verdict === 'smooth' || verdict === 'capped') {
      a.slow = 0;
      a.goodFor += 2000;
      if (a.goodFor >= 8000 && i < levels.length - 1) this.applyQuality(levels[i + 1]);
    } else {
      a.slow = 0;
      a.goodFor = 0;
    }
  }
  /** the last frame-pacing verdict (performance meter) */
  private perfVerdict: Verdict = 'ok';

  /**
   * The safety net for a chosen quality (and for Auto once it is at Low): when
   * frames stay slow, the stage is drawn with fewer pixels (85 %, then 70 % of
   * the quality's resolution) instead of stuttering; it climbs back after a
   * smooth stretch. The quality you picked (effects, particles) is kept.
   */
  private renderScale = 1;
  private scaleQ = { since: 0, iv: [] as number[], slow: 0, goodFor: 0 };
  private adaptScale(now: number, frameMs: number) {
    const a = this.scaleQ;
    if (!a.since || document.hidden || now - this.trickSwitchAt < 3000 || kingdomsSettling(now)) {
      a.since = now;
      a.iv.length = 0;
      return;
    }
    a.iv.push(frameMs);
    if (now - a.since < 2000) return;
    const verdict = judgeFrames(a.iv, this.perf.frame, this.paced);
    a.since = now;
    a.iv.length = 0;
    if (verdict === 'slow') {
      a.goodFor = 0;
      if (++a.slow >= 2 && this.renderScale > 0.71) {
        a.slow = 0;
        this.renderScale = this.renderScale > 0.9 ? 0.85 : 0.7;
        this.needsResize = true;
      }
    } else if (verdict === 'smooth' || verdict === 'capped') {
      a.slow = 0;
      a.goodFor += 2000;
      if (a.goodFor >= 10000 && this.renderScale < 1) {
        this.renderScale = this.renderScale < 0.8 ? 0.85 : 1;
        a.goodFor = 0;
        this.needsResize = true;
      }
    } else {
      a.slow = 0;
      a.goodFor = 0;
    }
  }

  setPerfHud(on: boolean) {
    this.store.set({ perfHud: on });
    this.savePrefs();
  }

  /** frame intervals (ms) of the last ~2 s, for the performance meter */
  private frameTimes = new Float32Array(120);
  private frameTimeI = 0;
  private visionT: number[] = [];

  /**
   * Measured numbers for the performance meter (and for automated probes).
   * Nothing here is estimated: rates come from counted frames, model times
   * from timing each inference call, memory from the browser (Chrome only).
   */
  /** Shadow Puppets' hand-sign cards (null when another spell is on stage) */
  shadowSigns() {
    if (this.store.get().trick !== 'shadows' || this.store.get().phase !== 'running') return null;
    return this.tricks.shadows.signs(performance.now());
  }

  /** the last spell change, measured (performance meter) */
  private transition: { to: TrickId; startAt: number; enterMs: number; firstFrameMs: number; totalMs: number } | null = null;

  perfSnapshot() {
    const n = Math.min(this.perf.frames, this.frameTimes.length);
    const ft = Array.from(this.frameTimes.subarray(0, n)).sort((a, b) => a - b);
    const avg = n ? ft.reduce((a, b) => a + b, 0) / n : 0;
    const now = performance.now();
    this.visionT = this.visionT.filter((t) => now - t < 2000);
    const mem = (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory;
    const r1 = (x: number) => Math.round(x * 10) / 10;
    return {
      fps: avg ? r1(1000 / avg) : 0,
      frameMs: r1(avg),
      frameP95: r1(ft[Math.floor(n * 0.95)] ?? 0),
      visionFps: r1(this.visionT.length / 2),
      handsMs: r1(this.perf.hands),
      poseMs: r1(this.perf.pose),
      segMs: r1(this.perf.seg),
      faceMs: r1(this.perf.face),
      logicMs: r1(this.perf.logic),
      renderMs: r1(this.perf.render),
      delegate: this.vision?.caps?.delegate ?? '-',
      visionMode: this.vision?.mode ?? '-',
      quality: this.quality,
      canvas: this.canvas ? `${this.canvas.width}×${this.canvas.height}` : '-',
      dpr: r1(this.view.dpr),
      renderScale: this.renderScale,
      pacing: this.perfVerdict,
      particles: this.particles.count,
      heapMB: mem ? Math.round(mem.usedJSHeapSize / 1048576) : null,
      /** frames in the last ~2 s that took more than 50 ms (a visible hitch), and the worst one */
      spikes: ft.filter((x) => x > 50).length,
      worstMs: r1(ft[n - 1] ?? 0),
      /** the WebGL layer's last frame (all passes), null while it is not loaded */
      gl: glStats(),
      loads: recentLoads(4),
      transition: this.transition && this.transition.totalMs >= 0 ? { to: this.transition.to, enterMs: r1(this.transition.enterMs), firstFrameMs: r1(this.transition.firstFrameMs), totalMs: r1(this.transition.totalMs) } : null,
    };
  }

  /** species picker: transform the flower on stage, or choose the next bud */
  chooseSpecies(id: string) {
    const i = SPECIES.findIndex((s) => s.id === id);
    if (i < 0) return false;
    const ok = this.store.get().trick === 'living' ? (this.tricks.living.chooseSpecies(i), true) : this.tricks.ritual.chooseSpecies(this.context(performance.now(), 0, []), i);
    this.liveStatus = null;
    this.lastStoreT = 0; // refresh the indicator on the next frame
    return ok;
  }

  /** face landmarks are needed by the Ghost spell and to fit the tiara on the head */
  private wantsFace(trick: TrickId) {
    if (trick === 'ghost') return true;
    const r = this.tricks.ritual;
    // only once the tiara has started, so the palms-together gesture keeps the full hand-tracking rate
    return trick === 'ritual' && r.tiara.running;
  }

  /** Ghost spell: the filter picker */
  chooseFilter(id: FilterId) {
    return this.perform({ type: 'face-filter', filter: id });
  }

  setFairyMode(m: FairyMode) {
    // she stops mid-sentence at once, and the Guide speaks a little calmer
    if (m !== this.fairy.mode) this.voice.stop();
    this.voice.setGuide(m === 'guide');
    this.fairy.setMode(m);
    this.store.set({ fairyMode: m });
    this.savePrefs();
  }

  toggleFairyMode() {
    this.setFairyMode(this.fairy.mode === 'mischief' ? 'guide' : 'mischief');
  }

  /** ask the fairy for the current instruction (works in both modes) */
  askFairy() {
    this.fairy.requestHelp();
  }

  /** a click on the stage, in CSS px relative to the canvas; true if it hit the fairy */
  stageClick(x: number, y: number) {
    if (!this.fairy.hitTest(x, y)) return false;
    // mid-prank: she stops at once and turns innocent and helpful
    if (this.prank.requestCancel()) {
      this.setFairyMode('guide');
      return true;
    }
    this.toggleFairyMode();
    return true;
  }

  setDebug(on: boolean) {
    this.store.set({ debug: on });
    this.savePrefs();
  }

  /**
   * Flower Ritual: the circle may be drawn with either hand. When it came from
   * the other hand, the wand stays there and the flower moves to the free hand
   * (saved, so the next show starts the way you like it).
   */
  private wandSummonedBy(trick: TrickId) {
    const s = this.store.get().settings;
    if (trick !== 'ritual' || this.wand.side === s.wandHand) return;
    this.setSettings({ wandHand: this.wand.side, flowerHand: this.wand.side === 'left' ? 'right' : 'left' });
  }

  setSettings(patch: Partial<GestureSettings>) {
    const settings = { ...this.store.get().settings, ...patch };
    this.gestures.settings = settings;
    this.handTracker.opts.swapHands = settings.swapHands;
    if (patch.swapHands !== undefined) this.handTracker.reset();
    this.store.set({ settings });
    this.savePrefs();
  }

  setElement(e: Element) {
    this.tricks.elements.setElement(e, performance.now());
    sound.play('element');
  }

  captureBackground() {
    const t = performance.now();
    this.capturingUntil = t + 3500;
    this.tricks.vanish.captureBackground(t);
  }

  // ------------------------------------------------------------ command API
  /** Cast a spell by name (see commands.ts). The same rules apply as for gestures. */
  execute(cmd: ShowCommand): CommandResult {
    const now = performance.now();
    const ctx = this.context(now, 0, []);
    const ritual = this.tricks.ritual;
    const fail = (message: string): CommandResult => ({ ok: false, message });
    const done = (message: string): CommandResult => ({ ok: true, message });
    switch (cmd.type) {
      case 'select-spell':
        if (!(cmd.spell in this.tricks)) return fail(`Unknown spell “${cmd.spell}”.`);
        this.selectTrick(cmd.spell);
        return done(`${trickInfo(cmd.spell).name} selected.`);
      case 'summon-wand':
        if (!this.trick(this.store.get().trick).usesWand) return fail('The current spell does not use the wand.');
        if (this.wand.active) return fail('The wand is already in your hand.');
        this.wand.summonNow(now);
        sound.play('summon');
        return done('The wand appears.');
      case 'dismiss-wand':
        if (!this.wand.active) return fail('There is no wand to put away.');
        this.wand.dismiss(now);
        return done('The wand fades away.');
      case 'summon-flower': {
        if (this.store.get().trick !== 'ritual') return fail('Flowers belong to the Enchanted Flower Ritual.');
        const err = ritual.commandSummonFlower(ctx);
        return err ? fail(err) : done('A closed bud appears.');
      }
      case 'transform-flower': {
        const to = cmd.species ? SPECIES.findIndex((s) => s.id === cmd.species) : undefined;
        if (to === -1) return fail(`Unknown species “${cmd.species}”.`);
        // with no flower yet, a named species is remembered for the next bud
        if (to !== undefined && !ritual.speciesName) {
          ritual.chooseSpecies(ctx, to);
          return done(`The next flower will be a ${SPECIES[to].name}.`);
        }
        return ritual.transform(ctx, to) ? done(`The flower becomes a ${ritual.speciesName}.`) : fail('There is no flower to transform right now.');
      }
      case 'bloom-flower': {
        const err = ritual.commandBloom();
        return err ? fail(err) : done('The flower unfolds.');
      }
      case 'crown': {
        const err = ritual.commandCrown(ctx);
        return err ? fail(err) : done('Petals rise to crown you.');
      }
      case 'grow-living-flower': {
        if (this.store.get().trick !== 'living') return fail('Select The Living Flower first.');
        const err = this.tricks.living.commandGrow(ctx);
        return err ? fail(err) : done(`A ${this.tricks.living.speciesName} grows into full bloom.`);
      }
      case 'release-living-flower': {
        if (this.store.get().trick !== 'living') return fail('Select The Living Flower first.');
        const err = this.tricks.living.commandRelease(ctx);
        return err ? fail(err) : done('The flower flies out and bursts into a rain of petals.');
      }
      case 'ghost-skip':
      case 'ghost-replay':
      case 'face-filter': {
        if (this.store.get().trick !== 'ghost') return fail('Select The Ghost Behind You first.');
        const gh = this.tricks.ghost;
        if (cmd.type === 'ghost-replay') {
          gh.replay(ctx);
          return done('The surprise starts again.');
        }
        if (cmd.type === 'face-filter') {
          gh.chooseFilter(ctx, cmd.filter);
          return done(gh.filterLive ? `Face filter: ${filterName(cmd.filter)}.` : `The ghost will give you: ${filterName(cmd.filter)}.`);
        }
        const err = gh.skip(ctx);
        return err ? fail(err) : done('BOO! The ghost appears.');
      }
      case 'summon-hat':
      case 'swing-wand':
      case 'hat-animal': {
        if (this.store.get().trick !== 'hat') return fail('Select The Never-Ending Hat first.');
        const hat = this.tricks.hat;
        const err = cmd.type === 'summon-hat' ? hat.commandSummonHat(ctx) : cmd.type === 'swing-wand' ? hat.commandSwing(ctx) : hat.commandAnimal(ctx, cmd.animal);
        return err ? fail(err) : done(cmd.type === 'summon-hat' ? 'A top hat appears.' : 'Abracadabra!');
      }
      case 'vanish': {
        if (this.store.get().trick !== 'vanish') return fail('Select the Vanishing spell first.');
        const err = this.tricks.vanish.commandVanish(ctx);
        return err ? fail(err) : done('You dissolve into flame and petals.');
      }
      case 'reappear': {
        const err = this.tricks.vanish.commandReappear(ctx);
        return err ? fail(err) : done('You return in a shower of gold.');
      }
      case 'reset':
        this.resetScene();
        return done('The stage is reset.');
      case 'set-element':
        this.setElement(cmd.element);
        return done(`Element: ${cmd.element}.`);
      case 'awaken': {
        if (this.store.get().trick !== 'elements') return fail('Select Elemental Magic first.');
        this.setElement(cmd.element);
        return this.tricks.elements.awakening.force(cmd.element, now) ? done(`The ${cmd.element} awakens…`) : fail(`The ${cmd.element} awakening is not ready yet.`);
      }
      case 'finale-start':
        if (this.store.get().trick !== 'finale') return fail('Select the Grand Finale first.');
        if (this.tricks.finale.running) return fail('The Grand Finale is already playing.');
        this.tricks.finale.raiseNow();
        return done('The guardians are gathering…');
      case 'awaken-cut':
        return this.tricks.elements.awakening.cut(now) ? done('You cut through the flames!') : fail('There is nothing to cut yet: wait for the flame vortex.');
      case 'lantern-show':
      case 'lantern-release':
      case 'lantern-end': {
        if (this.store.get().trick !== 'heart') return fail('Select Heart Magic first.');
        const h = this.tricks.heart;
        const run = {
          'lantern-show': () => h.lanterns.commandShow(ctx),
          'lantern-release': () => h.lanterns.commandRelease(ctx),
          'lantern-end': () => h.lanterns.commandEnd(ctx),
        }[cmd.type];
        const err = run();
        const msg = {
          'lantern-show': 'A paper lantern glows between your hands.',
          'lantern-release': 'The lantern floats up into the night.',
          'lantern-end': 'The lanterns drift away to the stars.',
        }[cmd.type];
        return err ? fail(err) : done(msg);
      }
      case 'butterfly-transform':
      case 'butterfly-garden':
      case 'butterfly-bye': {
        if (this.store.get().trick !== 'butterflies') return fail('Select Butterflies first.');
        const b = this.tricks.butterflies;
        const run = {
          'butterfly-transform': () => b.commandTransform(ctx),
          'butterfly-garden': () => b.commandGarden(ctx),
          'butterfly-bye': () => b.commandBye(ctx),
        }[cmd.type];
        const err = run();
        const msg = {
          'butterfly-transform': 'Butterflies burst out of your hands.',
          'butterfly-garden': 'A butterfly garden blooms all around.',
          'butterfly-bye': 'The butterflies turn into golden sparkles.',
        }[cmd.type];
        return err ? fail(err) : done(msg);
      }
      case 'globe-show':
      case 'globe-weather': {
        if (this.store.get().trick !== 'snowglobe') return fail('Select the Snow Globe first.');
        const sg = this.tricks.snowglobe;
        const err = cmd.type === 'globe-show' ? sg.commandShow(ctx) : sg.commandWeather(ctx);
        return err ? fail(err) : done(cmd.type === 'globe-show' ? 'A snow globe appears.' : `The weather changes: ${sg.climate.name}.`);
      }
      case 'finger-heart': {
        if (this.store.get().trick !== 'heart') return fail('Select Heart Magic first.');
        this.tricks.heart.commandFingerHeart(ctx, cmd.side ?? 'right');
        return done('A heart floats up.');
      }
      case 'mirror-show':
      case 'mirror-wipe':
      case 'mirror-world':
      case 'mirror-secret':
      case 'mirror-close': {
        if (this.store.get().trick !== 'mirror') return fail('Select the Magical Mirror first.');
        const m = this.tricks.mirror;
        const err =
          cmd.type === 'mirror-show' ? m.commandShow(ctx) : cmd.type === 'mirror-wipe' ? m.commandWipe(ctx) : cmd.type === 'mirror-world' ? m.commandWorld(ctx) : cmd.type === 'mirror-secret' ? m.commandSecret(ctx) : m.commandClose(ctx);
        return err
          ? fail(err)
          : done(cmd.type === 'mirror-show' ? 'The magical mirror appears.' : cmd.type === 'mirror-wipe' ? 'The mist clears.' : cmd.type === 'mirror-world' ? 'The mirror shows another world.' : cmd.type === 'mirror-secret' ? 'The secret world opens.' : 'The mirror closes.');
      }
      case 'rose-show':
      case 'rose-bloom':
      case 'rose-fall':
      case 'rose-break':
      case 'rose-fade': {
        if (this.store.get().trick !== 'rose') return fail('Select the Enchanted Rose first.');
        const r = this.tricks.rose;
        const err = cmd.type === 'rose-show' ? r.commandShow(ctx) : cmd.type === 'rose-bloom' ? r.commandBloom(ctx) : cmd.type === 'rose-fall' ? r.commandFall(ctx) : cmd.type === 'rose-break' ? r.commandBreak(ctx) : r.commandFade(ctx);
        return err ? fail(err) : done(cmd.type === 'rose-show' ? 'The enchanted rose appears.' : cmd.type === 'rose-bloom' ? 'The rose blooms… and curses you.' : cmd.type === 'rose-fall' ? 'A petal falls.' : cmd.type === 'rose-break' ? 'You break free of the thorns.' : 'The rose fades away.');
      }
      case 'dragon-egg':
      case 'dragon-hatch':
      case 'dragon-next':
      case 'dragon-magic':
      case 'dragon-boop': {
        if (this.store.get().trick !== 'dragon') return fail('Select the Dragon Egg first.');
        const d = this.tricks.dragon;
        const err = cmd.type === 'dragon-egg' ? d.commandEgg(ctx) : cmd.type === 'dragon-hatch' ? d.commandHatch(ctx) : cmd.type === 'dragon-magic' ? d.commandMagic(ctx) : cmd.type === 'dragon-boop' ? d.commandBoop(ctx) : d.commandNext(ctx);
        return err ? fail(err) : done(cmd.type === 'dragon-egg' ? `${/^[AEIOU]/.test(d.variant.name) ? 'An' : 'A'} ${d.variant.name} egg appears.` : cmd.type === 'dragon-hatch' ? 'It is hatching!' : cmd.type === 'dragon-magic' ? `It shows you its magic: ${d.variant.power}.` : cmd.type === 'dragon-boop' ? `Boop! The ${d.variant.name} grows to full size: ${d.variant.power}.` : 'The baby dragon flies away.');
      }
      case 'universe-open':
      case 'universe-next':
      case 'universe-close': {
        if (this.store.get().trick !== 'universe') return fail('Select the Pocket-Sized Universe first.');
        const u = this.tricks.universe;
        const err = cmd.type === 'universe-open' ? u.commandOpen(ctx) : cmd.type === 'universe-next' ? u.commandNext(ctx) : u.commandClose(ctx);
        return err ? fail(err) : done(cmd.type === 'universe-open' ? 'The universe blooms around you…' : cmd.type === 'universe-next' ? `Flying on to ${u.place.name}.` : 'Flying home…');
      }
      case 'set-quality':
        this.setIntensity(cmd.quality);
        return done(`Effects quality: ${cmd.quality}.`);
      case 'pip-prank': {
        if (this.prank.active) return fail('Pip is already up to something.');
        this.prank.start(ctx, this.prankInfo(), cmd.prank ?? null);
        return done('Pip is up to something…');
      }
      case 'show-start':
        return this.startShow() ? done('The show begins!') : fail('Start the camera first.');
      case 'show-next':
        if (!this.director.active) return fail('The guided show is not running.');
        this.skipAct();
        return done('On with the show.');
      case 'show-stop':
        if (!this.director.active) return fail('The guided show is not running.');
        this.stopShow();
        return done('The show is over.');
      case 'pause':
        this.setPaused(cmd.paused);
        return done(cmd.paused ? 'Paused.' : 'Resumed.');
      default:
        return fail('Unknown command.');
    }
  }

  /**
   * Entry point for untrusted callers (a future voice / AI assistant): the
   * input is validated against COMMAND_SCHEMA first, then executed.
   */
  perform(input: unknown): CommandResult {
    const cmd = parseCommand(input);
    return typeof cmd === 'string' ? { ok: false, message: cmd } : this.execute(cmd);
  }

  // ------------------------------------------------------------ frame
  private sfx = (s: Sfx, v?: number) => sound.play(s, v);

  private context(t: number, dt: number, events: GestureEvent[]): FrameContext {
    const vw = this.video?.videoWidth || 1280;
    const vh = this.video?.videoHeight || 720;
    return {
      t,
      dt,
      view: this.view,
      particles: this.particles,
      intensity: INTENSITY[this.quality].k,
      // (each drawn frame eases the hands toward the latest camera result; a context made
      // outside the frame loop, with dt 0, sees the tracked hands as they are)
      hands: dt > 0 ? this.glide.update(this.hands, dt) : this.hands,
      head: this.head,
      frame: { width: vw, height: vh },
      events,
      gestures: this.gestures,
      settings: this.store.get().settings,
      sfx: this.sfx,
      wand: this.wand,
      segmentation: this.seg,
      segSource: this.segSource ?? this.video!,
      video: this.video!,
      person: this.personCut,
      face: this.face,
      fairy: this.cueFairy,
      map: this.mapView,
      reducedMotion: this.store.get().reducedMotion,
    };
  }

  private resize() {
    const c = this.canvas!;
    const rect = c.getBoundingClientRect();
    const budget = INTENSITY[this.quality];
    const area = Math.max(1, rect.width * rect.height);
    const dpr = Math.max(0.5, Math.min(window.devicePixelRatio || 1, budget.dpr, Math.sqrt(budget.maxPixels / area)) * this.renderScale);
    const w = Math.max(1, Math.round(rect.width * dpr));
    const h = Math.max(1, Math.round(rect.height * dpr));
    if (c.width !== w || c.height !== h) {
      c.width = w;
      c.height = h;
    }
    this.view.update(rect.width, rect.height, dpr, this.video?.videoWidth || 1280, this.video?.videoHeight || 720);
    this.needsResize = false;
  }

  /** steady 30 fps pacing while the machine cannot hold ~45 fps in this scene (see shouldPace) */
  private paced = false;
  private paceCheckAt = 0;
  private pacedSince = 0;
  private loop = (now: number) => {
    if (this.destroyed) return;
    this.raf = requestAnimationFrame(this.loop);
    // paced: draw every other display frame (a 1 ms margin absorbs vsync jitter)
    if (this.paced && this.lastNow && now - this.lastNow < 32) return;
    try {
      this.step(now);
    } catch (err) {
      // never let one bad frame kill the show; report it once per second at most
      if (now - this.lastErrorT > 1000) {
        console.error('[enchanté] frame error', err);
        this.lastErrorT = now;
      }
    }
  };
  private lastErrorT = 0;
  private segTick = 0;
  private lastSubmitAt = 0;

  private setSegSource(src: ImageBitmap | HTMLVideoElement | null) {
    if (this.segSource instanceof ImageBitmap && this.segSource !== src) this.segSource.close();
    this.segSource = src;
  }

  private step(now: number) {
    if (this.lastNow) {
      this.adaptQuality(now, Math.min(now - this.lastNow, 100));
      this.frameTimes[this.frameTimeI] = Math.min(now - this.lastNow, 250);
      this.frameTimeI = (this.frameTimeI + 1) % this.frameTimes.length;
      // (re)decide the pacing every 2 s; every 30 s pacing is lifted to test the machine again
      if (now - this.paceCheckAt > 2000 && now - this.trickSwitchAt > 3000 && !document.hidden) {
        this.paceCheckAt = now;
        if (this.paced && now - this.pacedSince > 30000) this.paced = false;
        else if (!this.paced && this.perf.frames >= 60) {
          const recent: number[] = [];
          for (let i = 1; i <= 60; i++) recent.push(this.frameTimes[(this.frameTimeI - i + this.frameTimes.length) % this.frameTimes.length]);
          if (shouldPace(recent)) {
            this.paced = true;
            this.pacedSince = now;
          }
        }
      }
    }
    const dt = clamp((now - this.lastNow) / 1000, 0, 0.05);
    this.lastNow = now;
    const video = this.video!;
    if (this.needsResize || this.view.videoW !== (video.videoWidth || 1280) || this.view.videoH !== (video.videoHeight || 720)) this.resize();
    // the guided show moves between acts before this frame's spell is chosen
    if (this.director.active && !this.store.get().paused) {
      this.showClock += dt;
      this.showDirector(this.director.update(this.showClock, this.liveStatus));
    }
    const state = this.store.get();
    const trick = state.trick;
    const cameraLive = state.camera === 'live' && !!this.stream && video.readyState >= 2;

    this.pendingTransients.push(...this.mic.poll(now));
    this.pendingTransients = this.pendingTransients.filter((t) => now - t < 1200);

    // ---- vision: frames go to the models (in a worker) without blocking drawing
    let events: GestureEvent[] = [];
    if (this.simHands && !state.paused) {
      // automated tests only (?debug): scripted landmarks go through the same
      // tracker, features and recognisers as real camera results
      const frame = { width: video.videoWidth || 1280, height: video.videoHeight || 720 };
      this.hands = this.handTracker.update(this.simHands, frame, now);
      const usesWand = !!this.trick(trick).usesWand;
      if (this.wand.track(this.hands, frame.height, now, state.settings.wandHand, usesWand, trick === 'ritual')) this.wandSummonedBy(trick);
      events = this.gestures.update(trick, { hands: this.hands, head: this.head, frame, t: now, transients: [], micActive: false });
    } else if (cameraLive && this.vision && !state.paused) {
      const caps = this.vision.caps;
      const ritual = this.tricks.ritual;
      const needHead = trick === 'finale' || ritual.tiara.running || (trick === 'ritual' && (ritual.stage === 'crown' || ritual.stage === 'done'));
      const wantSeg = !!caps?.segmentation && (this.prank.wantsSegmentation() || this.trickList.some((tr) => tr.wantsSegmentation?.(tr.id === trick) ?? (tr.id === 'vanish' && this.tricks.vanish.needsSegmentation(trick === 'vanish'))));
      // The models share the graphics chip with the drawing. Starting the next
      // frame the moment the last one finished kept the chip busy all the time
      // on laptops (the whole page stuttered). Leave it idle ~30 % of the time:
      // at most every infMs / 0.7 (24-30 fps when inference is quick, ~18 fps at
      // worst), and a little less often while the stage is already struggling.
      const duty = this.renderScale < 1 ? 0.6 : 0.7;
      const visionGap = clamp(this.infMs / duty, 1000 / 30, 1000 / 18);
      if (video.currentTime !== this.lastVideoTime && !this.vision.busy && now - this.lastSubmitAt >= visionGap - 4) {
        const wantFace = this.wantsFace(trick);
        // with a face in view the face landmarks place the tiara, so the pose model only runs now and then
        const faceGood = wantFace && this.face.present;
        const wantPose = !!caps?.pose && ((needHead && !faceGood) || this.poseTick++ % 4 === 0);
        // while you are shown small in the corner (a world fills the stage), the
        // person mask is only needed on every other frame: half the segmentation
        // work and half the full-size frame copies. The vanish needs every one.
        const segForVanish = trick === 'vanish' && this.tricks.vanish.needsSegmentation(true);
        const segNow = wantSeg && (segForVanish || this.smallMe < 0.9 || !this.seg || this.segTick++ % 2 === 0);
        if (this.vision.submit(video, now, { pose: wantPose, seg: segNow, face: wantFace, keepFrame: segNow })) {
          this.lastVideoTime = video.currentTime;
          this.lastSubmitAt = now;
        }
      }
      const res = this.vision.take();
      if (res) {
        const frame = { width: video.videoWidth, height: video.videoHeight };
        this.ema('hands', res.ms.hands);
        if (res.poseRequested) this.ema('pose', res.ms.pose);
        if (res.seg) this.ema('seg', res.ms.seg);
        if (res.ms.face > 0) this.ema('face', res.ms.face);
        // (face results come with the body worker's results, not with every hand result)
        if (this.wantsFace(trick) && this.simFace === undefined && res.aux) this.face.ingest(res.face, res.faceState, frame, res.t);
        this.perf.visionFrames++;
        this.visionT.push(now);
        while (this.visionT.length && now - this.visionT[0] > 2000) this.visionT.shift();
        this.infMs = this.infMs * 0.9 + (res.ms.hands + res.ms.pose + res.ms.seg + res.ms.face) * 0.1;
        const raw: RawHand[] = res.hands.map((h) => ({ landmarks: h.landmarks, label: h.label, score: h.score }));
        this.hands = this.handTracker.update(raw, frame, res.t);
        // the shared wand: its summoning circle is recognised in every wand-based spell
        const usesWand = !!this.trick(trick).usesWand;
        if (this.wand.track(this.hands, frame.height, res.t, state.settings.wandHand, usesWand, trick === 'ritual')) {
          this.gestures.note('Wand circle ✦ wand summoned', res.t);
          this.wandSummonedBy(trick);
        }
        this.gestures.wandTip = usesWand && this.wand.ready ? (this.wand.poseV?.tip ?? null) : null;
        if (res.poseRequested) this.head = this.poseTracker.update(res.pose, frame, res.t);
        if (res.seg) {
          this.seg = res.seg;
          this.setSegSource(res.frame);
        } else {
          if (res.frame instanceof ImageBitmap) res.frame.close();
          if (!wantSeg) {
            this.seg = null;
            this.setSegSource(null);
          }
        }
        events = this.gestures.update(trick, {
          hands: this.hands,
          head: this.head,
          frame,
          t: res.t,
          transients: this.pendingTransients,
          micActive: this.mic.active,
        });
        this.pendingTransients = [];
      }
    } else if (!cameraLive) {
      this.hands = { left: null, right: null };
    }
    this.pendingEvents = events;
    if (this.wantsFace(trick)) {
      if (this.simFace !== undefined && !state.paused) {
        const frame = { width: video.videoWidth || 1280, height: video.videoHeight || 720 };
        this.face.ingest(this.simFace, 'ready', frame, now);
      }
      this.face.tick(state.paused ? 0 : dt, now);
    } else if (this.face.info || this.face.present) this.face.reset();

    const ctx = this.context(now, state.paused ? 0 : dt, events);
    const tl = performance.now();
    if (!state.paused) {
      this.wand.update(ctx, !!this.trick(trick).usesWand);
      for (const tr of this.trickList) tr.update(ctx, tr.id === trick);
      this.liveStatus ??= this.tricks[trick].status(ctx);
      this.prank.update(ctx, this.prankInfo());
      this.fairy.busy = !!this.prank.active;
      this.fairy.update(ctx, { status: this.liveStatus, avoid: this.fairyAvoid(), bubbleBlock: this.switchCardRect(ctx), cameraLive, bothHands: trickInfo(trick).hands.startsWith('BOTH HANDS') });
      // her voice comes out of the speakers: don't let the snap detector hear it
      if (this.voice.speaking) this.mic.suppress(250);
      this.ambient(ctx);
      this.particles.update(dt);
    }
    const tr0 = performance.now();
    this.ema('logic', tr0 - tl);
    const kingdom = this.kingdomStep(ctx, trick);
    this.render(ctx, trick, cameraLive);
    glFrame({ w: this.view.w, h: this.view.h, dpr: this.view.dpr, tier: this.quality === 'high' ? 2 : this.quality === 'medium' ? 1 : 0, cinematic: state.cinematic, time: now / 1000, still: state.reducedMotion, world: this.worldInfo(), kingdom });
    const tEnd = performance.now();
    this.ema('render', tEnd - tr0);
    this.ema('frame', tEnd - now);
    this.perf.frames++;
    const tr = this.transition;
    if (tr && tr.totalMs < 0 && tr.startAt < now) {
      tr.firstFrameMs = tEnd - now;
      tr.totalMs = tEnd - tr.startAt;
    }

    // ---- throttled UI state
    this.frameCount++;
    if (now - this.fpsT > 1000) {
      this.store.set({ fps: Math.round((this.frameCount * 1000) / (now - this.fpsT)) });
      this.frameCount = 0;
      this.fpsT = now;
    }
    if (now - this.lastStoreT > 150) {
      this.lastStoreT = now;
      const last = this.gestures.lastEvent;
      const n = (this.hands.left ? 1 : 0) + (this.hands.right ? 1 : 0);
      this.store.set({
        leftHand: describeShape(this.hands.left),
        rightHand: describeShape(this.hands.right),
        handsCount: n,
        headTracked: !!this.head && now - this.head.lastSeen < 1000,
        gesture: last && now - last.t < 2500 ? last.label : null,
        trickStatus: (this.liveStatus = sameStatus(this.store.get().trickStatus, this.tricks[trick].status(ctx))),
        inferenceMs: Math.round(this.infMs * 10) / 10,
        bgCoverage: Math.round(this.tricks.vanish.comp.coverage * 100) / 100,
        capturing: now < this.capturingUntil ? Math.ceil((this.capturingUntil - now) / 1000) : null,
        mic: this.store.get().mic === 'listening' && !this.mic.active ? 'unavailable' : this.store.get().mic,
      });
    }
  }

  private ambient(ctx: FrameContext) {
    // the curtain call: golden stars and petals rain down on the magician
    const st = this.store.get();
    if (st.showBow && !st.reducedMotion) {
      const n = Math.random() < 40 * ctx.intensity * ctx.dt ? 1 : 0;
      for (let i = 0; i < n; i++)
        ctx.particles.spawn({
          sprite: Math.random() < 0.5 ? starSprite(pick(['#ffe9a8', '#ffc8f0', '#fff4d6'])) : glowSprite(pick(['#f3c969', '#ff8fbf'])),
          x: rand(0, ctx.view.w),
          y: -10,
          vx: rand(-30, 30),
          vy: rand(90, 180),
          turb: 30,
          size: rand(6, 14),
          max: rand(2.5, 4),
          twinkle: rand(3, 7),
          vrot: rand(-3, 3),
        });
    }
    // drifting fireflies keep the stage alive even when nothing is cast
    const target = 26 * ctx.intensity;
    if (Math.random() < (target / 6) * ctx.dt) {
      ctx.particles.spawn({
        sprite: Math.random() < 0.7 ? glowSprite(pick(['#f3c969', '#ffd6e8', '#c8a8ff'])) : starSprite('#fff4d6'),
        x: rand(0, ctx.view.w),
        y: rand(ctx.view.h * 0.1, ctx.view.h),
        vx: rand(-12, 12),
        vy: rand(-20, -4),
        turb: 18,
        drag: 0.2,
        size: rand(4, 9),
        max: rand(4, 8),
        twinkle: rand(2, 5),
        alpha: 0.8,
      });
    }
  }

  private backdrop: HTMLCanvasElement | null = null;
  /**
   * Portrait screens: fill the area the camera does not cover with the same
   * camera, blurred (a 40×22 copy stretched up — no ctx.filter needed) and
   * darkened, so the stage reads as one picture instead of black bars.
   */
  private drawBackdrop(g: CanvasRenderingContext2D, layer: CanvasImageSource) {
    const v = this.view;
    if (!this.backdrop) {
      this.backdrop = document.createElement('canvas');
      this.backdrop.width = 40;
      this.backdrop.height = 22;
    }
    const b = this.backdrop.getContext('2d')!;
    b.drawImage(layer, 0, 0, 40, 22);
    const cover = Math.max(v.w / v.videoW, v.h / v.videoH);
    const w = v.videoW * cover;
    const h = v.videoH * cover;
    g.save();
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = 'high';
    g.translate((v.w + w) / 2, (v.h - h) / 2);
    g.scale(-1, 1);
    g.drawImage(this.backdrop, 0, 0, w, h);
    g.restore();
    g.fillStyle = 'rgba(11,6,24,0.55)';
    g.fillRect(0, 0, v.w, v.h);
  }

  /** soften the seam between the camera and the backdrop */
  private featherEdges(g: CanvasRenderingContext2D) {
    const v = this.view;
    const top = v.oy;
    const bottom = v.oy + v.videoH * v.scale;
    const f = Math.min(60, v.h * 0.06);
    if (top > 1) {
      const gr = g.createLinearGradient(0, top, 0, top + f);
      gr.addColorStop(0, 'rgba(11,6,24,0.6)');
      gr.addColorStop(1, 'rgba(11,6,24,0)');
      g.fillStyle = gr;
      g.fillRect(0, top, v.w, f);
    }
    if (bottom < v.h - 1) {
      const gr = g.createLinearGradient(0, bottom, 0, bottom - f);
      gr.addColorStop(0, 'rgba(11,6,24,0.6)');
      gr.addColorStop(1, 'rgba(11,6,24,0)');
      g.fillStyle = gr;
      g.fillRect(0, bottom - f, v.w, f);
    }
  }

  private render(ctx: FrameContext, trick: TrickId, cameraLive: boolean) {
    const g = this.g!;
    const v = this.view;
    const dpr = v.dpr;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;
    // a 3D kingdom behind everything: the stage leaves its background clear (the
    // camera picture fades out as the kingdom comes in)
    const kk = this.kingdomK;
    if (kk > 0) g.clearRect(0, 0, v.w, v.h);
    g.globalAlpha = 1 - kk;
    g.fillStyle = '#0b0618';
    if (kk < 0.999) g.fillRect(0, 0, v.w, v.h);

    // a full-stage scene behind you paints over the camera picture: skip it
    const covered = this.trickList.some((tr) => tr.coversStage?.(ctx, tr.id === trick)) || kk >= 0.999;
    if (cameraLive && !covered) {
      const vanishLayer = this.tricks.vanish.videoLayer(ctx);
      const region = vanishLayer ? this.tricks.vanish.comp.region : null;
      // the room stays live: the vanish composite (paced by the mask model) is
      // only needed around you
      const base = vanishLayer && !region ? vanishLayer : this.video!;
      if (v.letterboxed) this.drawBackdrop(g, base);
      g.save();
      // mirror: like looking into a magic mirror
      g.translate(v.ox + v.videoW * v.scale, v.oy);
      g.scale(-v.scale, v.scale);
      g.drawImage(base, 0, 0, v.videoW, v.videoH);
      if (vanishLayer && region) {
        // same raw-video coordinates in both pictures
        g.drawImage(vanishLayer, region.x, region.y, region.w, region.h, region.x, region.y, region.w, region.h);
      }
      g.restore();
      if (v.letterboxed) this.featherEdges(g);
    }
    // fantasy colour grade + vignette: ONE pre-rendered layer, plain alpha
    // blending (a soft-light pass needs a destination read on the GPU, which
    // is costly over the whole stage on integrated graphics)
    // (the cinematic compositor grades the final picture instead)
    if (!covered && !glCompositing()) g.drawImage(this.overlay(), 0, 0, v.w, v.h);
    g.globalAlpha = 1;

    // scenes behind the performer, then the performer back on top
    let behind = false;
    let world: string | null = null;
    for (const tr of this.trickList) {
      if (!tr.renderBehind) continue;
      g.save();
      if (tr.renderBehind(g, ctx, tr.id === trick)) {
        behind = true;
        world ??= this.worldOf(tr.id);
      }
      g.restore();
    }
    this.worldNow = world;
    this.worldRect = null;
    g.save();
    if (this.prank.renderBehind(g, ctx)) behind = true;
    g.restore();
    // while a picture fills the room, you step aside: small, in the
    // bottom-left corner, so the picture can be seen
    const nowSm = performance.now();
    const dtSmall = Math.min(0.1, (nowSm - (this.smallAt || nowSm)) / 1000);
    this.smallAt = nowSm;
    // ... unless the spell wants you as its centrepiece: then you slide to the exact
    // middle of the picture, full size (the Grand Finale)
    let centreWant: number | null = null;
    for (const tr of this.trickList) {
      const c = tr.centresPerformer?.(ctx, tr.id === trick);
      if (c != null) centreWant = Math.max(centreWant ?? 0, c);
    }
    const centred = behind && centreWant !== null;
    this.smallMe += ((behind && !centred ? 1 : 0) - this.smallMe) * (1 - Math.exp(-dtSmall * 3.2));
    this.centreK += ((centred ? centreWant! : 0) - this.centreK) * (1 - Math.exp(-dtSmall * 2.4));
    if (this.centreK < 0.002 && !centred) this.centreK = 0;
    const shiftK = easeInOutCubic(clamp(this.centreK));
    if (centred) this.centreScale += (this.headroomScale(v) - this.centreScale) * (1 - Math.exp(-dtSmall * 1.5));
    if (behind && cameraLive) {
      const cut = this.person.get(this.seg, this.video!, v.videoW, v.videoH);
      if (cut) {
        const t = easeInOutCubic(clamp(this.smallMe));
        const fx = this.personCentre(v);
        // centred: in the exact middle, with room above your head for the flying guardians
        const fxC = fx + (v.w / 2 - fx) * shiftK;
        const sc = lerp(1, this.centreScale, shiftK);
        this.tricks.finale.place = { from: fx, to: fxC, scale: sc };
        const k = (1 - 0.64 * t) * sc;
        const ax = fxC + (Math.max(v.w * 0.14, 60) - fxC) * t;
        g.save();
        const moved = t > 0.01 || shiftK > 0.001;
        if (t > 0.01) {
          // a soft pool of light under your feet in the corner
          const gr = g.createRadialGradient(ax, v.h, 0, ax, v.h, v.h * 0.3 * k + 30);
          gr.addColorStop(0, `rgba(255,236,200,${0.35 * t})`);
          gr.addColorStop(1, 'rgba(255,236,200,0)');
          g.fillStyle = gr;
          g.fillRect(0, v.h * 0.4, v.w * 0.5, v.h * 0.6);
        }
        if (moved) {
          g.translate(ax, v.h);
          g.scale(k, k);
          g.translate(-fx, -v.h);
        }
        // where the magician is on screen (the world's atmosphere keeps clear of it)
        const kk = moved ? k : 1;
        const axx = moved ? ax : fx;
        const px0 = fx - Math.max(v.w * 0.2, 90);
        const px1 = fx + Math.max(v.w * 0.2, 90);
        this.worldRect = { x0: axx + (px0 - fx) * kk, y0: v.h + (v.h * 0.04 - v.h) * kk, x1: axx + (px1 - fx) * kk, y1: v.h };
        g.translate(v.ox + v.videoW * v.scale, v.oy);
        g.scale(-v.scale, v.scale);
        g.drawImage(cut, 0, 0, v.videoW, v.videoH);
        g.restore();
      }
    }

    for (const tr of this.trickList) {
      if (tr.id === 'butterflies') continue;
      g.save();
      tr.render(g, ctx, tr.id === trick);
      g.restore();
    }
    g.save();
    this.wand.render(g, ctx, !!this.trick(trick).usesWand);
    g.restore();
    this.particles.render(g, dpr);
    // butterflies fly above the particle haze
    this.tricks.butterflies.render(g, ctx);

    g.save();
    this.prank.render(g, ctx);
    g.restore();
    this.fairy.render(g, ctx);

    this.renderSwitchCard(g, ctx, trick);
    if (this.store.get().debug) this.renderDebug(g);
  }

  /** where you stand across the stage (stage px), from the cut-out, a few times a second */
  private centreStage: number | null = null;
  private personCentre(v: { w: number; ox: number; videoW: number; scale: number }) {
    // from the body the pose tracker already found (mirrored video px, like View.map):
    // no pixel read-back, which stalls the main thread until the GPU has caught up
    // (measured ~115 ms a call on an integrated GPU while a 3D kingdom is drawn)
    const body = this.head?.body;
    if (body && body.w > 0) {
      const want = (body.x + body.w / 2) * v.scale + v.ox;
      this.centreStage = this.centreStage === null ? want : this.centreStage + (want - this.centreStage) * 0.2;
      return this.centreStage;
    }
    this.centreStage = null;
    // no pose: where the cut-out's mask says you stand (measured while the mask is built,
    // on the CPU; reading the cut-out back stalled ~100 ms every 2 s, the frame drawn
    // on a GPU canvas having to finish first)
    const cx = this.person.centreX;
    if (cx !== null) this.centreX = cx;
    // the picture is mirrored on the stage
    return v.ox + v.videoW * v.scale * (1 - this.centreX);
  }

  /** stage areas the fairy keeps clear of: the instruction ribbon and the meters */
  private fairyAvoid() {
    const v = this.view;
    const half = Math.min(v.w * 0.43, 380);
    const rects = [
      { x0: v.w / 2 - half, y0: v.h - 100, x1: v.w / 2 + half, y1: v.h },
      { x0: v.w - 300, y0: 0, x1: v.w, y1: 48 }, // the fairy's own controls
    ];
    if (this.store.get().perfHud) rects.push({ x0: 0, y0: 0, x1: 380, y1: 220 });
    // the guided show's act banner (top centre, see .show-act)
    if (this.store.get().showAct) rects.push({ x0: v.w / 2 - 260, y0: 40, x1: v.w / 2 + 260, y1: 106 });
    return rects;
  }

  private overlayCache: { key: string; c: HTMLCanvasElement } | null = null;
  /** Grade + vignette only depend on the stage size: drawn once, at half resolution (they are smooth). */
  private overlay() {
    const v = this.view;
    const w = Math.max(2, Math.round(v.w / 2));
    const h = Math.max(2, Math.round(v.h / 2));
    const key = `${w}x${h}`;
    if (this.overlayCache?.key === key) return this.overlayCache.c;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const g = c.getContext('2d')!;
    const gr = g.createLinearGradient(0, 0, w, h);
    // (kept light: the camera should look like your room, a touch of purple at most)
    gr.addColorStop(0, 'rgba(76,30,150,0.07)');
    gr.addColorStop(0.5, 'rgba(59,31,107,0)');
    gr.addColorStop(1, 'rgba(21,10,37,0.08)');
    g.fillStyle = gr;
    g.fillRect(0, 0, w, h);
    const vg = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.45, w / 2, h / 2, Math.hypot(w, h) * 0.6);
    vg.addColorStop(0, 'rgba(9,4,16,0)');
    vg.addColorStop(1, 'rgba(9,4,16,0.32)');
    g.fillStyle = vg;
    g.fillRect(0, 0, w, h);
    this.overlayCache = { key, c };
    return c;
  }

  /** where the spell's title card sits while it shows (Pip's bubble keeps clear of it) */
  private switchCardRect(ctx: FrameContext) {
    if ((ctx.t - this.trickSwitchAt) / 1000 > 2) return [];
    const v = this.view;
    const size = Math.round(v.unit * 0.07);
    const y = v.h * 0.16;
    return [{ x0: v.w * 0.06, y0: y - size * 0.8, x1: v.w * 0.94, y1: y + size * 1.15 }];
  }

  /** the world a spell draws behind the magician (its atmosphere preset) */
  private worldOf(id: TrickId): string | null {
    switch (id) {
      case 'elements':
        return this.tricks.elements.awakening.world;
      case 'butterflies':
        return 'garden';
      case 'finale':
        return this.tricks.finale.eternal.running ? 'finale' : null;
      case 'heart':
        return 'lanterns';
      case 'mirror':
      case 'rose':
      case 'universe':
        return id;
      default:
        return null;
    }
  }

  /** how much of the picture a 3D kingdom fills this frame (0 = none) */
  private kingdomK = 0;
  /**
   * The 3D kingdoms: preload the one you are likely to awaken, and once it is
   * ready (and the GPU compositor is drawing), let it replace the painted world.
   */
  private kingdomStep(ctx: FrameContext, trick: TrickId): KingdomFrame | null {
    if (trick === 'finale') return this.finaleKingdomStep(ctx);
    this.tricks.finale.eternal.kingdomK = 0;
    const aw = this.tricks.elements.awakening;
    const want = trick === 'elements' ? aw.kingdomWanted : null;
    if (want && KINGDOMS_3D.has(want) && kingdomStatus(want) === 'none') {
      requestKingdom(want);
      void loadGL()
        .then((m) => m.getGLLayer())
        .catch(() => undefined);
    }
    const kf = trick === 'elements' ? aw.kingdomFrame(ctx.t) : null;
    const ready = !!kf && kingdomReady(kf.id);
    this.kingdomK = ready && glCompositing() ? kf.k : 0;
    aw.kingdomK = this.kingdomK;
    return ready ? kf : null;
  }

  /** the Grand Finale's realm: loaded while the finale is chosen, drawn while it plays */
  private finaleKingdomStep(ctx: FrameContext): KingdomFrame | null {
    const fin = this.tricks.finale;
    this.tricks.elements.awakening.kingdomK = 0;
    if (fin.wantsRealm && KINGDOMS_3D.has('finale') && kingdomStatus('finale') === 'none') {
      requestKingdom('finale');
      void loadGL()
        .then((m) => m.getGLLayer())
        .catch(() => undefined);
    }
    const kf = fin.eternal.kingdomFrame(ctx);
    const ready = !!kf && kingdomReady(kf.id);
    this.kingdomK = ready && glCompositing() ? kf.k : 0;
    fin.eternal.kingdomK = this.kingdomK;
    return ready ? kf : null;
  }

  /** the world's atmosphere: which world, faded in and out with it */
  private worldNow: string | null = null;
  private worldRect: { x0: number; y0: number; x1: number; y1: number } | null = null;
  private worldId: string | null = null;
  private worldK = 0;
  private worldT = 0;
  private worldInfo() {
    const now = performance.now();
    const dt = Math.min(0.1, (now - (this.worldT || now)) / 1000);
    this.worldT = now;
    if (this.worldNow) this.worldId = this.worldNow;
    this.worldK += ((this.worldNow ? 1 : 0) - this.worldK) * (1 - Math.exp(-dt * 2.2));
    if (!this.worldId || this.worldK < 0.004) return null;
    return { id: this.worldId, k: this.worldK, person: this.worldRect };
  }

  private renderSwitchCard(g: CanvasRenderingContext2D, ctx: FrameContext, trick: TrickId) {
    const s = (ctx.t - this.trickSwitchAt) / 1000;
    if (s > 2) return;
    const a = clamp(s / 0.3) * (1 - clamp((s - 1.3) / 0.7));
    const v = this.view;
    const info = trickInfo(trick);
    const y = v.h * 0.16 - (1 - a) * 10;
    g.save();
    g.globalAlpha = a;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const size = Math.round(v.unit * 0.07);
    g.font = `600 ${size}px Cinzel, "Cormorant Garamond", Georgia, serif`;
    // engraved gold title on a breath of darkness
    g.shadowColor = 'rgba(8,4,14,0.85)';
    g.shadowBlur = size * 0.6;
    g.fillStyle = '#e9dcb4';
    g.fillText(info.name.toUpperCase(), v.w / 2, y);
    g.shadowColor = 'rgba(201,166,92,0.55)';
    g.shadowBlur = size * 0.35;
    g.fillText(info.name.toUpperCase(), v.w / 2, y);
    g.shadowBlur = 0;
    // divider: two fading gold hairlines and a diamond
    const half = Math.min(v.w * 0.22, size * 3.2);
    const dy = y + size * 0.62;
    for (const sgn of [-1, 1]) {
      const gr = g.createLinearGradient(v.w / 2 + sgn * size * 0.3, 0, v.w / 2 + sgn * half, 0);
      gr.addColorStop(0, 'rgba(201,166,92,0.85)');
      gr.addColorStop(1, 'rgba(201,166,92,0)');
      g.fillStyle = gr;
      g.fillRect(Math.min(v.w / 2 + sgn * size * 0.3, v.w / 2 + sgn * half), dy - 0.5, half - size * 0.3, 1);
    }
    g.fillStyle = '#c9a65c';
    g.beginPath();
    const d = Math.max(2.5, size * 0.07);
    g.moveTo(v.w / 2, dy - d);
    g.lineTo(v.w / 2 + d, dy);
    g.lineTo(v.w / 2, dy + d);
    g.lineTo(v.w / 2 - d, dy);
    g.fill();
    g.font = `italic ${Math.round(size * 0.38)}px "Cormorant Garamond", Georgia, serif`;
    g.shadowColor = 'rgba(8,4,14,0.9)';
    g.shadowBlur = size * 0.3;
    g.fillStyle = '#d6cee8';
    g.fillText(info.tagline, v.w / 2, y + size * 1.0);
    g.restore();
  }

  private renderDebug(g: CanvasRenderingContext2D) {
    const v = this.view;
    for (const h of [this.hands.left, this.hands.right]) {
      if (!h) continue;
      const pts = h.lm.map((p) => v.map(p));
      g.strokeStyle = h.side === 'left' ? 'rgba(120,200,255,0.9)' : 'rgba(255,150,200,0.9)';
      g.lineWidth = 2;
      g.globalAlpha = h.stale ? 0.4 : 1;
      g.beginPath();
      for (const [a, b] of HAND_CONNECTIONS) {
        g.moveTo(pts[a].x, pts[a].y);
        g.lineTo(pts[b].x, pts[b].y);
      }
      g.stroke();
      g.fillStyle = '#fff';
      for (const p of pts) g.fillRect(p.x - 2, p.y - 2, 4, 4);
      const w = v.map(h.lm[0]);
      g.font = '600 14px ui-monospace, monospace';
      g.fillStyle = g.strokeStyle;
      const f = h.features;
      g.fillText(`${h.side.toUpperCase()} · ${f.shape} · fingers ${f.fingerCount} · pinch ${f.pinchRatio.toFixed(2)} · snap ${f.thumbMiddleRatio.toFixed(2)}`, w.x - 120, w.y + 28);
      g.globalAlpha = 1;
    }
    if (this.head) {
      const c = v.map(this.head.crown);
      const hc = v.map(this.head.center);
      g.strokeStyle = 'rgba(243,201,105,0.9)';
      g.beginPath();
      g.arc(hc.x, hc.y, v.len(this.head.width) / 2, 0, Math.PI * 2);
      g.stroke();
      g.fillStyle = '#f3c969';
      g.fillRect(c.x - 4, c.y - 4, 8, 8);
    }
    if (this.gestures.flowerTarget) {
      const c = v.map(this.gestures.flowerTarget.center);
      g.strokeStyle = 'rgba(120,255,160,0.8)';
      g.beginPath();
      g.arc(c.x, c.y, v.len(this.gestures.flowerTarget.radius), 0, Math.PI * 2);
      g.stroke();
    }
    const s = this.store.get();
    const lines = [
      `fps ${s.fps}  inference ${s.inferenceMs}ms  particles ${this.particles.count}`,
      `video ${this.video?.videoWidth}×${this.video?.videoHeight}  delegate ${s.caps?.delegate ?? '-'}`,
      `mic ${s.mic} level ${this.mic.level.toFixed(3)}  snap-ready ${this.gestures.snap.ready}`,
      `wand ${this.wand.phase} circle ${(this.wand.progress * 100).toFixed(0)}% twirl ${this.wand.twirl.toFixed(2)}  ritual ${this.tricks.ritual.stage} bloom ${(this.tricks.ritual.bloomProgress * 100).toFixed(0)}%  portal ${this.gestures.portalState.phase}`,
      `palms d=${this.gestures.palms.distance?.toFixed(2) ?? '-'} armed ${this.gestures.palms.isArmed}  hold ${(this.gestures.holdProgress * 100).toFixed(0)}%  events ${this.pendingEvents.map((e) => e.type).join(',')}`,
    ];
    g.font = '12px ui-monospace, monospace';
    g.fillStyle = 'rgba(10,4,24,0.7)';
    g.fillRect(8, v.h - 18 * lines.length - 16, 520, 18 * lines.length + 8);
    g.fillStyle = '#c8ffd8';
    lines.forEach((l, i) => g.fillText(l, 16, v.h - 18 * (lines.length - i) - 2));
  }

  /** scripted hands for automated tests (only reachable through window.__enchante, i.e. ?debug) */
  private simHands: RawHand[] | null = null;
  simulateHands(hands: RawHand[] | null) {
    this.simHands = hands;
  }
  /** scripted face landmarks for automated tests (undefined = use the camera, null = no face) */
  private simFace: FaceFrame | null | undefined = undefined;
  simulateFace(face: { lm: number[]; blend?: Partial<FaceFrame['blend']> } | null | undefined) {
    if (face === undefined || face === null) {
      this.simFace = face;
      return;
    }
    const blend = { eyeBlinkLeft: 0, eyeBlinkRight: 0, jawOpen: 0, mouthSmileLeft: 0, mouthSmileRight: 0, browInnerUp: 0, mouthPucker: 0, ...face.blend };
    this.simFace = { lm: Float32Array.from(face.lm), blend };
  }

  /** read-only snapshot for automated tests (enabled with ?debug) */
  /** the guided show's state (tests, assistant) */
  showInfo() {
    return { ...this.director.state, clock: this.showClock };
  }

  inspect() {
    return {
      state: this.store.get(),
      hands: {
        left: this.hands.left && { shape: this.hands.left.features.shape, palm: this.hands.left.palm, size: this.hands.left.size, stale: this.hands.left.stale, seen: this.hands.left.lastSeen },
        right: this.hands.right && { shape: this.hands.right.features.shape, palm: this.hands.right.palm, size: this.hands.right.size, stale: this.hands.right.stale, seen: this.hands.right.lastSeen },
      },
      head: this.head && { center: this.head.center, width: this.head.width },
      wand: this.wand.phase,
      wandTip: this.wand.pose && { x: this.wand.pose.tip.x, y: this.wand.pose.tip.y },
      wandAngle: this.wand.pose?.angle ?? null,
      aimed: this.tricks.ritual.isAimed,
      ritual: this.tricks.ritual.stage,
      ritualStep: this.tricks.ritual.stepIndex,
      flower: this.tricks.ritual.speciesName,
      bloom: this.tricks.ritual.bloomProgress,
      tiara: this.tricks.ritual.tiara.running,
      tiaraFit: { face: this.tricks.ritual.tiara.fittedToFace, fit: this.tricks.ritual.tiara.fitState, formed: this.tricks.ritual.tiara.formed },
      ghost: {
        phase: this.tricks.ghost.phase,
        filter: this.tricks.ghost.filter,
        face: { model: this.face.modelState, present: this.face.present, yaw: this.face.info?.yaw ?? null, eyeDist: this.face.info?.eyeDist ?? null },
      },
      hat: { phase: this.tricks.hat.phase, swings: this.tricks.hat.swings, animals: this.tricks.hat.animalNames },
      living: { phase: this.tricks.living.phase, grown: this.tricks.living.grown, bloom: this.tricks.living.bloom, species: this.tricks.living.speciesName },
      vanish: this.tricks.vanish.phase,
      universe: { phase: this.tricks.universe.phase, scene: this.tricks.universe.scene, name: this.tricks.universe.place.name, built: this.tricks.universe.builtCount, ready: this.tricks.universe.readyCount },
      heart: { lantern: this.tricks.heart.lanterns.phase, festival: Math.round(this.tricks.heart.lanterns.festK * 100) / 100, sky: this.tricks.heart.lanterns.skyCount, wishes: this.tricks.heart.lanterns.wishes },
      butterflies: { stage: this.tricks.butterflies.stage, count: this.tricks.butterflies.butterflies.length, landed: this.tricks.butterflies.landed, garden: Math.round(this.tricks.butterflies.gardenK * 100) / 100 },
      prank: { active: this.prank.active, step: this.prank.step, played: this.prank.played },
      mirror: { phase: this.tricks.mirror.phase, world: this.tricks.mirror.worldInfo.id, visited: this.tricks.mirror.visited.size, wiped: Math.round(this.tricks.mirror.wiped * 100) / 100, secret: Math.round(this.tricks.mirror.secretK * 100) / 100, hold: Math.round(this.tricks.mirror.secretHold * 100) / 100 },
      rose: { phase: this.tricks.rose.phase, fallen: this.tricks.rose.fallen, bloom: Math.round(this.tricks.rose.bloom * 100) / 100, castle: Math.round(this.tricks.rose.castleK * 100) / 100, dark: Math.round(this.tricks.rose.dark * 100) / 100, push: Math.round(this.tricks.rose.push * 100) / 100 },
      dragon: { phase: this.tricks.dragon.phase, warmth: Math.round(this.tricks.dragon.warmth * 100) / 100, stage: this.tricks.dragon.stage, variant: this.tricks.dragon.variant.name, action: this.tricks.dragon.action },
      awaken: {
        phase: this.tricks.elements.awakening.phase,
        progress: Math.round(this.tricks.elements.awakening.progress * 100) / 100,
        // what the guardians said (in order) and how the last line was voiced
        voice: { said: [...this.tricks.elements.awakening.guardianVoice.said], mode: this.tricks.elements.awakening.guardianVoice.lastMode },
      },
      voice: { mode: this.voice.lastMode, speaking: this.voice.speaking, recordings: this.voice.recordings, misses: this.voice.misses.slice(-10) },
      fairy: { mode: this.fairy.mode, line: this.fairy.currentLine, activity: this.fairy.currentActivity, x: this.fairy.pos.x, y: this.fairy.pos.y },
      particles: this.particles.count,
      segmentation: !!this.seg,
      pointer: this.wand.pointer,
      holdProgress: this.gestures.holdProgress,
      palmsDistance: this.gestures.palms.distance,
      perf: { ...this.perf, paced: this.paced },
      canvas: this.canvas && { w: this.canvas.width, h: this.canvas.height },
    };
  }
}

/** the previous status object when nothing a user can see has changed (avoids React re-renders) */
function sameStatus(prev: TrickStatus, next: TrickStatus): TrickStatus {
  const a = prev as unknown as Record<string, unknown>;
  const b = next as unknown as Record<string, unknown>;
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const k of keys) {
    const x = a[k];
    const y = b[k];
    if (k === 'progress' && typeof x === 'number' && typeof y === 'number') {
      if (Math.abs(x - y) > 0.01) return next;
    } else if (typeof x === 'object' && x !== null && typeof y === 'object' && y !== null) {
      if (JSON.stringify(x) !== JSON.stringify(y)) return next;
    } else if (!Object.is(x, y)) return next;
  }
  return prev;
}
