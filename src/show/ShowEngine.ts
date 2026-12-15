import { Store } from '../core/store';
import { clamp, rand, pick } from '../core/math';
import { sound, type Sfx } from '../audio/SoundEngine';
import { MicListener } from '../audio/MicListener';
import { ParticleSystem } from '../effects/ParticleSystem';
import { View } from '../effects/View';
import { glowSprite, starSprite } from '../effects/sprites';
import { GestureEngine, describeShape, type GestureEvent } from '../gestures/GestureEngine';
import { DEFAULT_GESTURE_SETTINGS, THRESHOLDS, type GestureSettings, type TrickId } from '../gestures/gestureConfig';
import { HandTracker, type RawHand } from '../vision/HandTracker';
import { PoseTracker } from '../vision/PoseTracker';
import { VisionEngine, type LoadStep, type SegmentationFrame, type VisionCapabilities } from '../vision/VisionEngine';
import { MediaAccessError, attachStream, describeMediaError, openCamera, stopStream } from '../vision/camera';
import { HAND_CONNECTIONS, type HeadState, type TrackedHand } from '../vision/types';
import { trickInfo } from './tricks';
import type { FrameContext, Trick, TrickStatus } from './types';
import { WandTrick } from './tricks/WandTrick';
import { FlowerTrick } from './tricks/FlowerTrick';
import { TiaraTrick } from './tricks/TiaraTrick';
import { VanishTrick } from './tricks/VanishTrick';
import { ButterflyTrick } from './tricks/ButterflyTrick';
import { StardustTrick } from './tricks/StardustTrick';
import { PortalTrick } from './tricks/PortalTrick';
import { HeartTrick } from './tricks/HeartTrick';
import { ElementsTrick, type Element } from './tricks/ElementsTrick';
import { TelekinesisTrick } from './tricks/TelekinesisTrick';
import { FinaleTrick } from './tricks/FinaleTrick';

export type Intensity = 'low' | 'medium' | 'high';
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
  intensity: Intensity;
  debug: boolean;
  fps: number;
  inferenceMs: number;
  caps: VisionCapabilities | null;
  element: Element;
  settings: GestureSettings;
  bgCoverage: number;
  capturing: number | null;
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

const INTENSITY: Record<Intensity, { k: number; dpr: number; maxParticles: number }> = {
  low: { k: 0.35, dpr: 1, maxParticles: 1400 },
  medium: { k: 0.7, dpr: 1.5, maxParticles: 3200 },
  high: { k: 1, dpr: 2, maxParticles: 5000 },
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
  private vision: VisionEngine | null = null;
  private mic = new MicListener();
  private handTracker: HandTracker;
  private poseTracker = new PoseTracker();
  private gestures: GestureEngine;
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
  private hands: { left: TrackedHand | null; right: TrackedHand | null } = { left: null, right: null };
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
    else if (this.store.get().soundOn && this.store.get().phase === 'running') sound.startMusic();
  };

  readonly tricks: {
    wand: WandTrick;
    flower: FlowerTrick;
    tiara: TiaraTrick;
    vanish: VanishTrick;
    butterflies: ButterflyTrick;
    stardust: StardustTrick;
    portal: PortalTrick;
    heart: HeartTrick;
    elements: ElementsTrick;
    telekinesis: TelekinesisTrick;
    finale: FinaleTrick;
  };

  constructor() {
    const settings = loadJSON(SETTINGS_KEY, DEFAULT_GESTURE_SETTINGS);
    const prefs = loadJSON(PREFS_KEY, { intensity: 'high' as Intensity, soundOn: true, debug: false });
    this.handTracker = new HandTracker({ swapHands: settings.swapHands, occlusionGraceMs: THRESHOLDS.occlusionGraceMs });
    this.gestures = new GestureEngine(settings);
    const butterflies = new ButterflyTrick();
    this.tricks = {
      wand: new WandTrick(),
      flower: new FlowerTrick(),
      tiara: new TiaraTrick(),
      vanish: new VanishTrick(),
      butterflies,
      stardust: new StardustTrick(),
      portal: new PortalTrick(),
      heart: new HeartTrick(),
      elements: new ElementsTrick(),
      telekinesis: new TelekinesisTrick(),
      finale: new FinaleTrick(butterflies),
    };
    this.tricks.elements.onElementChange = (e) => this.store.set({ element: e });
    this.particles.max = INTENSITY[prefs.intensity].maxParticles;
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
      trick: 'wand',
      trickStatus: { text: '', progress: null, step: 0 },
      paused: false,
      soundOn: prefs.soundOn,
      intensity: prefs.intensity,
      debug: prefs.debug,
      fps: 0,
      inferenceMs: 0,
      caps: null,
      element: 'fire',
      settings,
      bgCoverage: 0,
      capturing: null,
    });
    sound.setMuted(!prefs.soundOn);
    sound.onPercussive = (ms) => this.mic.suppress(ms);
  }

  private get trickList(): Trick[] {
    return Object.values(this.tricks);
  }

  private savePrefs() {
    const s = this.store.get();
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify({ intensity: s.intensity, soundOn: s.soundOn, debug: s.debug }));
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
    this.g = canvas.getContext('2d', { alpha: false });
    if (!this.g) {
      this.store.set({ phase: 'error', error: 'Your browser could not create a drawing surface (Canvas 2D).' });
      return;
    }
    this.store.set({ phase: 'starting', initStep: 'camera', error: null });
    let vision: VisionEngine | null = null;
    try {
      if (typeof WebAssembly === 'undefined') throw new Error('This browser does not support WebAssembly, which the hand-tracking models need.');
      const stream = await openCamera();
      if (stale()) return stopStream(stream);
      await this.useStream(stream);
      if (stale()) return;
      vision = new VisionEngine();
      const caps = await vision.load((step) => !stale() && this.store.set({ initStep: step }));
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
    this.store.set({ phase: 'running' });
    if (this.store.get().soundOn) sound.startMusic();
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
    this.stopCamera();
    this.mic.stop();
    this.vision?.dispose();
    this.vision = null;
    this.particles.clear();
    this.trickList.forEach((t) => t.reset());
    this.handTracker.reset();
    this.poseTracker.reset();
    this.gestures.reset();
    sound.setMusicLevel(0.32);
    this.store.set({ phase: 'idle', initStep: null, camera: 'off', mic: 'off', handsCount: 0 });
  }

  // ------------------------------------------------------------ controls
  selectTrick(id: TrickId, silent = false) {
    const prev = this.store.get().trick;
    const ctx = this.context(performance.now(), 0, []);
    if (prev !== id || silent) {
      this.tricks[prev].exit(ctx);
      this.gestures.reset();
      this.tricks[id].enter(ctx);
      this.trickSwitchAt = performance.now();
      if (!silent) sound.play('select');
    }
    this.store.set({ trick: id });
    const needs = trickInfo(id).needs ?? [];
    if (needs.includes('mic') || id === 'tiara') void this.enableMicrophone();
  }

  setPaused(p: boolean) {
    this.store.set({ paused: p });
  }

  resetScene() {
    this.particles.clear();
    this.trickList.forEach((t) => t.reset());
    this.gestures.reset();
    const id = this.store.get().trick;
    this.tricks[id].enter(this.context(performance.now(), 0, []));
    sound.play('whoosh', 0.6);
  }

  setSound(on: boolean) {
    sound.setMuted(!on);
    if (on && this.store.get().phase === 'running') sound.startMusic();
    this.store.set({ soundOn: on });
    this.savePrefs();
  }

  setIntensity(level: Intensity) {
    this.particles.max = INTENSITY[level].maxParticles;
    this.needsResize = true;
    this.store.set({ intensity: level });
    this.savePrefs();
  }

  setDebug(on: boolean) {
    this.store.set({ debug: on });
    this.savePrefs();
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
      intensity: INTENSITY[this.store.get().intensity].k,
      hands: this.hands,
      head: this.head,
      frame: { width: vw, height: vh },
      events,
      gestures: this.gestures,
      settings: this.store.get().settings,
      sfx: this.sfx,
      segmentation: this.seg,
      video: this.video!,
      map: (p) => this.view.map(p),
    };
  }

  private resize() {
    const c = this.canvas!;
    const rect = c.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, INTENSITY[this.store.get().intensity].dpr);
    const w = Math.max(1, Math.round(rect.width * dpr));
    const h = Math.max(1, Math.round(rect.height * dpr));
    if (c.width !== w || c.height !== h) {
      c.width = w;
      c.height = h;
    }
    this.view.update(rect.width, rect.height, dpr, this.video?.videoWidth || 1280, this.video?.videoHeight || 720);
    this.needsResize = false;
  }

  private loop = (now: number) => {
    if (this.destroyed) return;
    this.raf = requestAnimationFrame(this.loop);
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

  private step(now: number) {
    const dt = clamp((now - this.lastNow) / 1000, 0, 0.05);
    this.lastNow = now;
    const video = this.video!;
    if (this.needsResize || this.view.videoW !== (video.videoWidth || 1280) || this.view.videoH !== (video.videoHeight || 720)) this.resize();
    const state = this.store.get();
    const trick = state.trick;
    const cameraLive = state.camera === 'live' && !!this.stream && video.readyState >= 2;

    this.pendingTransients.push(...this.mic.poll(now));
    this.pendingTransients = this.pendingTransients.filter((t) => now - t < 1200);

    // ---- vision (only on new camera frames)
    let events: GestureEvent[] = [];
    if (cameraLive && this.vision && !state.paused && video.currentTime !== this.lastVideoTime) {
      this.lastVideoTime = video.currentTime;
      const t0 = performance.now();
      const frame = { width: video.videoWidth, height: video.videoHeight };
      const hr = this.vision.detectHands(video, now);
      const raw: RawHand[] = [];
      if (hr) {
        hr.landmarks.forEach((lm, i) => {
          const c = hr.handedness[i]?.[0];
          raw.push({ landmarks: lm, label: c?.categoryName ?? 'Right', score: c?.score ?? 0 });
        });
      }
      this.hands = this.handTracker.update(raw, frame, now);
      const needHead = trick === 'tiara' || trick === 'finale' || trick === 'flower' || this.tricks.tiara.running;
      if (this.vision.pose && (needHead || this.poseTick++ % 4 === 0)) {
        this.head = this.poseTracker.update(this.vision.detectPose(video, now), frame, now);
      }
      if (this.vision.segmenter && this.tricks.vanish.needsSegmentation(trick === 'vanish')) {
        this.seg = this.vision.segment(video, now);
      } else {
        this.seg = null;
      }
      this.infMs = this.infMs * 0.9 + (performance.now() - t0) * 0.1;
      events = this.gestures.update(trick, {
        hands: this.hands,
        head: this.head,
        frame,
        t: now,
        transients: this.pendingTransients,
        micActive: this.mic.active,
      });
      this.pendingTransients = [];
    } else if (!cameraLive) {
      this.hands = { left: null, right: null };
    }
    this.pendingEvents = events;

    const ctx = this.context(now, state.paused ? 0 : dt, events);
    if (!state.paused) {
      for (const tr of this.trickList) tr.update(ctx, tr.id === trick);
      this.ambient(ctx);
      this.particles.update(dt);
    }
    this.render(ctx, trick, cameraLive);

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
        trickStatus: this.tricks[trick].status(ctx),
        inferenceMs: Math.round(this.infMs * 10) / 10,
        bgCoverage: Math.round(this.tricks.vanish.comp.coverage * 100) / 100,
        capturing: now < this.capturingUntil ? Math.ceil((this.capturingUntil - now) / 1000) : null,
        mic: this.store.get().mic === 'listening' && !this.mic.active ? 'unavailable' : this.store.get().mic,
      });
    }
  }

  private ambient(ctx: FrameContext) {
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

  private render(ctx: FrameContext, trick: TrickId, cameraLive: boolean) {
    const g = this.g!;
    const v = this.view;
    const dpr = v.dpr;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;
    g.fillStyle = '#0b0618';
    g.fillRect(0, 0, v.w, v.h);

    if (cameraLive) {
      const layer = this.tricks.vanish.videoLayer(ctx) ?? this.video!;
      g.save();
      // mirror: like looking into a magic mirror
      g.translate(v.ox + v.videoW * v.scale, v.oy);
      g.scale(-v.scale, v.scale);
      g.drawImage(layer, 0, 0, v.videoW, v.videoH);
      g.restore();
    }
    // fantasy colour grade + vignette
    const grade = g.createLinearGradient(0, 0, v.w, v.h);
    grade.addColorStop(0, 'rgba(91,33,182,0.35)');
    grade.addColorStop(0.5, 'rgba(255,111,168,0.12)');
    grade.addColorStop(1, 'rgba(30,10,80,0.4)');
    g.globalCompositeOperation = 'soft-light';
    g.fillStyle = grade;
    g.fillRect(0, 0, v.w, v.h);
    g.globalCompositeOperation = 'source-over';
    const vig = g.createRadialGradient(v.w / 2, v.h / 2, v.unit * 0.35, v.w / 2, v.h / 2, Math.hypot(v.w, v.h) * 0.6);
    vig.addColorStop(0, 'rgba(8,3,20,0)');
    vig.addColorStop(1, 'rgba(8,3,20,0.7)');
    g.fillStyle = vig;
    g.fillRect(0, 0, v.w, v.h);

    for (const tr of this.trickList) {
      if (tr.id === 'butterflies') continue;
      g.save();
      tr.render(g, ctx, tr.id === trick);
      g.restore();
    }
    this.particles.render(g, dpr);
    // butterflies fly above the particle haze
    this.tricks.butterflies.render(g, ctx);

    this.renderSwitchCard(g, ctx, trick);
    if (this.store.get().debug) this.renderDebug(g);
  }

  private renderSwitchCard(g: CanvasRenderingContext2D, ctx: FrameContext, trick: TrickId) {
    const s = (ctx.t - this.trickSwitchAt) / 1000;
    if (s > 2) return;
    const a = clamp(s / 0.3) * (1 - clamp((s - 1.3) / 0.7));
    const v = this.view;
    const info = trickInfo(trick);
    g.save();
    g.globalAlpha = a;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const size = Math.round(v.unit * 0.07);
    g.font = `600 ${size}px Cinzel, "Cormorant Garamond", Georgia, serif`;
    g.shadowColor = 'rgba(243,201,105,0.9)';
    g.shadowBlur = size * 0.5;
    g.fillStyle = '#fff1c4';
    g.fillText(info.name.toUpperCase(), v.w / 2, v.h * 0.16 - (1 - a) * 10);
    g.shadowBlur = 0;
    g.font = `italic ${Math.round(size * 0.38)}px "Cormorant Garamond", Georgia, serif`;
    g.fillStyle = '#f7e7c4';
    g.fillText(info.tagline, v.w / 2, v.h * 0.16 + size * 0.75);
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
      `circle ${(this.gestures.circle.progress * 100).toFixed(0)}%  bloom ${(this.gestures.bloom.progress * 100).toFixed(0)}%  portal ${this.gestures.portalState.phase}`,
      `clap d=${this.gestures.clap.lastDistance?.toFixed(2) ?? '-'}  hold ${(this.gestures.holdProgress * 100).toFixed(0)}%  events ${this.pendingEvents.map((e) => e.type).join(',')}`,
    ];
    g.font = '12px ui-monospace, monospace';
    g.fillStyle = 'rgba(10,4,24,0.7)';
    g.fillRect(8, v.h - 18 * lines.length - 16, 520, 18 * lines.length + 8);
    g.fillStyle = '#c8ffd8';
    lines.forEach((l, i) => g.fillText(l, 16, v.h - 18 * (lines.length - i) - 2));
  }

  /** read-only snapshot for automated tests (enabled with ?debug) */
  inspect() {
    return {
      state: this.store.get(),
      hands: {
        left: this.hands.left && { shape: this.hands.left.features.shape, palm: this.hands.left.palm, size: this.hands.left.size, stale: this.hands.left.stale },
        right: this.hands.right && { shape: this.hands.right.features.shape, palm: this.hands.right.palm, size: this.hands.right.size, stale: this.hands.right.stale },
      },
      head: this.head && { center: this.head.center, width: this.head.width },
      hasWand: this.tricks.wand.hasWand,
      flower: this.tricks.flower.speciesName,
      vanish: this.tricks.vanish.phase,
      particles: this.particles.count,
      segmentation: !!this.seg,
      pointer: this.gestures.pointer,
      holdProgress: this.gestures.holdProgress,
      bloom: this.gestures.bloom.progress,
      clapDistance: this.gestures.clap.lastDistance,
    };
  }
}
