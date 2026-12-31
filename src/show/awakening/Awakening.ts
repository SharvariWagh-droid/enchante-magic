/**
 * The Elemental Awakening: a secret second level inside Elemental Magic.
 *
 * idle ── cast an element for a while ──► tease (Pip dares you; the movement
 * is measured) ── movement done ──► surge (the world changes behind you)
 * ── [fire only: cut] ──► split ──► emerge (the legend appears) ──► flight
 * ──► after (the world fades back) ──► idle, with a cooldown.
 *
 * Forgiving by design: the movement only needs to be roughly right, a missing
 * cut is done for you after a while, and putting your hand down during the
 * tease just quietly cancels it.
 */
import { fireGuardian, iceGuardian, waterGuardian, KINGDOMS_3D, kingdomStatus, stormGuardian, takeGuardianBeats } from '../../world/worldHost';
import { GuardianDirector, GuardianVoice, guardianByTitle, guardiansSpeak } from '../../audio/GuardianVoice';
import { PHOENIX_EMERGE_S, PyrathosPhoenix } from './pyrathosPhoenix';
import { NERATHYS_EMERGE_S, NerathysDragon } from './nerathysDragon';
import { clamp } from '../../core/math';
import { MAGIC_LINES, type AwakenElement, type MagicKey } from '../fairy/personality';
import type { FrameContext, TrickStatus } from '../types';
import type { Sfx } from '../../audio/SoundEngine';
import type { TrackedHand } from '../../vision/types';
import { FireScene } from './fireScene';
import { PhoenixFireScene } from './phoenixFireScene';
import { fireMode } from './fireChoice';
import { Guardian3DScene } from './guardian3d';
import { GuardianChatter } from './guardianChatter';
import { GuardianGift } from './guardianGift';
import { IceScene } from './iceScene';
import { LightningScene } from './lightningScene';
import { NatureScene } from './natureScene';
import { WaterScene } from './waterScene';
import { PalmTrail, swipe } from './motion';
import type { AwakenFrame, AwakenPhase, AwakenScene } from './types';
import type { KingdomFrame } from '../../world/worldHost';

/** seconds of casting before Pip dares you */
/** the guardians' own voices at their big moments (element-beat → sound, volume) */
const GUARDIAN_VOICES: Partial<Record<string, [Sfx, number]>> = {
  'fire-breath': ['dragon', 1],
  'fire-swoop': ['dragon', 0.8],
  'water-breath': ['serpent', 1],
  'water-swoop': ['serpent', 0.8],
  'lightning-call': ['snarl', 0.9],
  'lightning-howl': ['howl', 1.1],
  'ice-prance': ['vixen', 0.9],
  'ice-howl': ['vixen', 1],
  // (NIVARA as the snow leopard: a snarling roar as it awakens and at its signature)
  'leopard-call': ['leopard', 1],
  'leopard-howl': ['snarl', 1.2],
  'nature-rear': ['stag', 1],
  'nature-call': ['stag', 0.9],
};

const TEASE_AFTER = 4;
/** seconds after an awakening before the same dare comes again */
const COOLDOWN = 25;
/** a cut that never comes is done for you after this many seconds */
const AUTO_CUT = 12;
const AFTER_S = 3;
/** an element chosen this long (ms) starts loading its 3D kingdom */
const ELEMENT_SETTLE_MS = 1200;

const SURGE_TEXT: Record<AwakenElement, string> = {
  fire: 'The flames are out of control…',
  ice: 'Everything is freezing… something stirs inside the ice!',
  water: 'The water is swirling all by itself…',
  nature: 'The forest is waking up around you…',
  lightning: 'A storm is gathering…',
};

const LOADING_WORDS: Partial<Record<AwakenElement, string>> = {
  fire: 'The volcano is waking',
  ice: 'The frozen north is waking',
  lightning: 'The storm is gathering',
};

/** how long a 3D guardian performs after it has emerged (s): then it goes home
 *  (its kingdom plays its departure in the 'after' phase while the world fades) */
// (each guardian is on stage for about fifteen seconds: its emergence, then this long)
const GUARDIAN_HOLD_S = 13;

/** the beat that is each guardian's big moment: its signature line follows it */
const SIGNATURE_BEATS = new Set(['water-breath', 'nature-rear', 'lightning-howl', 'ice-howl']);

export class Awakening {
  private scenes: Partial<Record<AwakenElement, AwakenScene>> = {
    fire:
      fireMode() === 'vorkhal'
        ? new FireScene()
        : fireMode() === 'phoenix'
        ? new PhoenixFireScene()
        : // PYRATHOS: the Never-Ending Hat's own phoenix over the 3D volcano (?firedragon: the
          // eastern fire dragon); the painted volcano and phoenix are the fallback without WebGL
          new Guardian3DScene(
            new PhoenixFireScene({ palette: 'fire', title: 'PYRATHOS', subtitle: 'The Eternal Phoenix · awakened' }),
            fireGuardian() === 'phoenix'
              ? { title: 'PYRATHOS', subtitle: 'The Eternal Phoenix · awakened', color: '#ffb35a', emergeS: PHOENIX_EMERGE_S, holdS: GUARDIAN_HOLD_S, overlay: new PyrathosPhoenix() }
              : { title: 'PYRATHOS', subtitle: 'The Eternal Fire Dragon · awakened', color: '#ffb35a', emergeS: 2.6, holdS: GUARDIAN_HOLD_S },
          ),
    ice: new Guardian3DScene(new IceScene(), { title: 'NIVARA', subtitle: iceGuardian() === 'leopard' ? 'The Snow Leopard of the Frozen Peaks · awakened' : 'The Celestial Fox · awakened', color: '#c9c2ff', emergeS: 2.2, holdS: GUARDIAN_HOLD_S }),
    // NERATHYS in the sunken temple: the Dragon Egg's dragon as the winged water dragon of the owner's sheet (?seaserpent:
    // the sculpted eastern sea dragon); the painted deep is the fallback without WebGL
    water: new Guardian3DScene(
      new WaterScene(),
      waterGuardian() === 'egg'
        ? { title: 'NERATHYS', subtitle: 'The Water Dragon · awakened', color: '#8fe3ff', emergeS: NERATHYS_EMERGE_S, holdS: GUARDIAN_HOLD_S, overlay: new NerathysDragon() }
        : { title: 'NERATHYS', subtitle: 'The Storm-Tide Dragon · awakened', color: '#7fe0ff', emergeS: 2.4, holdS: GUARDIAN_HOLD_S },
    ),
    nature: new NatureScene(),
    // KAELUM the storm wolf (?griffin or ?kaelum shows VAELOR the griffin; the painted griffin is the fallback without WebGL)
    lightning: new Guardian3DScene(
      new LightningScene(),
      stormGuardian() === 'wolf'
        ? { title: 'KAELUM', subtitle: 'The Storm Wolf · awakened', color: '#b9b2ff', emergeS: 1.9, holdS: GUARDIAN_HOLD_S }
        : { title: 'VAELOR', subtitle: 'The Thunderstorm Griffin · awakened', color: '#b9b2ff', emergeS: 1.9, holdS: GUARDIAN_HOLD_S },
    ),
  };
  phase: AwakenPhase = 'idle';
  /** inspection only (reached through ?debug): the flight phase does not end */
  debugHold = false;
  private phaseAt = 0;
  private scene: AwakenScene | null = null;
  private castTime = 0;
  private lostFor = 0;
  private readyAt = 0;
  /** the guardian was sent home to switch elements: the next dare may come at once */
  private released = false;
  private env = 0;
  private trail = new PalmTrail(3200);
  private cutTrail = new PalmTrail(600);
  private moveProgress = 0;
  private hinted = false;
  private titleAt = -1;
  /** the casting palm, 0..1 across/down the stage, for the 3D kingdom */
  private palmN: { x: number; y: number; open: boolean } | null = null;
  private lastElement: AwakenElement | null = null;
  /** when the chosen element last changed (ms, show time) */
  private elementAt = 0;
  private nowT = 0;
  /** how much of the world the 3D kingdom draws (set by the engine); the painted world steps back */
  kingdomK = 0;
  /** the guardians' own voices (and their captions) */
  readonly guardianVoice = new GuardianVoice();
  private readonly director = new GuardianDirector(this.guardianVoice);
  /** seconds since the guardian began to emerge, and the hand's speed (view heights / s) */
  private guardianE = -1;
  private handSpeed = 0;
  private lastPalm: { x: number; y: number } | null = null;

  /** the element whose kingdom may be needed soon (preload while you cast or are dared) */
  get kingdomWanted(): AwakenElement | null {
    if (this.scene && this.phase !== 'idle') return this.scene.element;
    // a 3D kingdom (large) starts loading once its element has been chosen for a
    // moment, so it is ready by the time its creature appears. (Not at once: the
    // default element, fire, used to start a ~10 s load, shaders and all, for
    // everyone who opened Element Magic only to pick another element.)
    if (this.lastElement && KINGDOMS_3D.has(this.lastElement) && this.nowT - this.elementAt > ELEMENT_SETTLE_MS) return this.lastElement;
    return this.castTime > 1 ? this.lastElement : null;
  }

  /** what the 3D kingdom needs this frame, or null when no world is shown */
  kingdomFrame(t: number): KingdomFrame | null {
    const sc = this.scene;
    if (!sc || this.phase === 'tease' || (this.phase === 'idle' && this.env <= 0.001)) return null;
    // a guardian that settled on its painted scene: no 3D world behind it
    if (sc instanceof Guardian3DScene && !sc.in3D) return null;
    return { id: sc.element, k: this.env, phase: this.phase, pt: (t - this.phaseAt) / 1000, palm: this.palmN };
  }

  /** the element whose world is drawn behind the magician, if any (for the atmosphere) */
  get world(): AwakenElement | null {
    const sc = this.scene;
    if (!sc || (this.phase === 'idle' && this.env <= 0.001) || this.phase === 'tease') return null;
    return sc.element;
  }

  /** an awakening is under way (the normal element effects should step back) */
  get engaged() {
    return this.phase !== 'idle' && this.phase !== 'tease';
  }

  /** the person mask is needed while a world is painted behind them */
  get wantsSegmentation() {
    return this.phase !== 'idle' && this.phase !== 'tease';
  }

  /** for tests and the command API */
  get progress() {
    return this.moveProgress;
  }

  reset() {
    this.director.begin(null);
    this.guardianE = -1;
    this.go('idle', 0);
    this.castTime = 0;
    this.env = 0;
    this.readyAt = 0;
    this.trail.clear();
    for (const s of Object.values(this.scenes)) s?.reset();
    this.scene = null;
  }

  private go(p: AwakenPhase, t: number) {
    // past the surge a 3D guardian settles for good on 3D or on its painted scene
    if (p !== 'idle' && p !== 'tease' && p !== 'surge' && this.scene instanceof Guardian3DScene) this.scene.commit();
    this.phase = p;
    this.phaseAt = t;
  }

  /** start the awakening of `el` straight away (command API / tests) */
  force(el: AwakenElement, t: number): boolean {
    const sc = this.scenes[el];
    if (!sc) return false;
    // a kingdom still on stage (mid-flight) leaves with its creature: it would
    // otherwise stop being updated and stay frozen behind the new one
    if (this.scene && this.scene !== sc) this.scene.reset();
    this.scene = sc;
    sc.reset();
    this.go('surge', t);
    return true;
  }

  /** the guardian on stage goes home (its world fades) so another element can be chosen */
  release(t: number): boolean {
    if (this.phase !== 'flight' && this.phase !== 'emerge') return false;
    this.go('after', t);
    this.released = true;
    return true;
  }

  /** do the cut now (command API / tests) */
  cut(t: number) {
    if (this.phase === 'cut') {
      this.go('split', t);
      return true;
    }
    return false;
  }

  private frame(ctx: FrameContext, palm: { x: number; y: number } | null): AwakenFrame {
    return {
      ctx,
      phase: this.phase,
      pt: (ctx.t - this.phaseAt) / 1000,
      env: this.env,
      behind: ctx.segmentation ? 1 : 0.55,
      palm,
      kingdom: this.kingdomK,
    };
  }

  update(ctx: FrameContext, active: boolean, element: AwakenElement, cast: TrackedHand | null) {
    const t = ctx.t;
    const dt = ctx.dt;
    if (!active && this.phase !== 'idle') {
      this.reset();
      return;
    }
    const palm = cast ? ctx.map(cast.palm) : null;
    if (element !== this.lastElement) this.elementAt = t;
    this.nowT = t;
    this.lastElement = element;
    this.palmN = palm && cast ? { x: palm.x / ctx.view.w, y: palm.y / ctx.view.h, open: cast.features.fingerCount >= 4 } : null;
    if (palm && cast) this.trail.push({ t, x: palm.x, y: palm.y, size: ctx.view.len(cast.size) });
    // the cut may be made with either hand, in any shape
    for (const h of [ctx.hands.left, ctx.hands.right]) {
      if (h && !h.stale) {
        const p = ctx.map(h.palm);
        this.cutTrail.push({ t, x: p.x, y: p.y, size: 0 });
      }
    }
    const pt = (t - this.phaseAt) / 1000;
    const sc = this.scene;
    this.gift.update(ctx);
    this.guardianTalk(ctx, sc);
    this.guardianSpeech(ctx, sc, palm, pt);
    // the world fades in with the surge and out afterwards
    const wantEnv = this.phase === 'idle' || this.phase === 'tease' ? 0 : this.phase === 'after' ? 0 : 1;
    this.env = clamp(this.env + dt * (wantEnv > this.env ? 0.7 : -0.45));

    switch (this.phase) {
      case 'idle': {
        const own = this.scenes[element];
        if (cast && own) this.castTime += dt;
        else this.castTime = Math.max(0, this.castTime - dt * 0.5);
        if (own && this.castTime > TEASE_AFTER && t > this.readyAt) {
          this.scene = own;
          own.reset();
          this.trail.clear();
          this.moveProgress = 0;
          this.hinted = false;
          this.lostFor = 0;
          this.go('tease', t);
          ctx.fairy({ kind: 'awaken', element, beat: 'tease' });
        }
        break;
      }
      case 'tease': {
        if (!sc || sc.element !== element) {
          this.go('idle', t);
          break;
        }
        if (!this.hinted && pt > 2.6) {
          this.hinted = true;
          ctx.fairy({ kind: 'awaken', element, beat: 'hint' });
        }
        this.lostFor = cast ? 0 : this.lostFor + dt;
        if (this.lostFor > 6) {
          // quietly give up; the dare comes back later
          this.castTime = 0;
          this.readyAt = t + 8000;
          this.go('idle', t);
          break;
        }
        // movement progress only counts while casting; it decays gently otherwise
        const p = cast ? sc.progress(this.trail, this.frame(ctx, palm)) : 0;
        this.moveProgress = Math.max(p, this.moveProgress - dt * 0.15);
        if (this.moveProgress >= 1) {
          this.go('surge', t);
          ctx.sfx('vortex', 1);
          ctx.fairy({ kind: 'awaken', element, beat: 'surge' });
        }
        break;
      }
      case 'surge':
        // a 3D kingdom still loading: the surge holds (the scene shows that the
        // world is on its way) rather than showing the creature's 2D stand-in;
        // after 90 s, or when it failed / there is no WebGL, it goes on anyway (a first
        // visit on an integrated GPU can need ~45 s to build a world; falling back to the
        // painted creature then would show the wrong guardian for the whole awakening)
        if (sc && pt > sc.surgeS && KINGDOMS_3D.has(sc.element) && kingdomStatus(sc.element) === 'loading' && pt < sc.surgeS + 90) break;
        if (sc && pt > sc.surgeS) {
          if (sc.needsCut) {
            this.go('cut', t);
            this.cutTrail.clear();
            ctx.fairy({ kind: 'awaken', element: sc.element, beat: 'cut' });
          } else this.emerge(ctx, sc);
        }
        break;
      case 'cut': {
        if (!sc) break;
        const dir = swipe(this.cutTrail.samples, ctx.view.unit);
        if (dir !== 0 || pt > AUTO_CUT) {
          if (dir === 0) ctx.fairy({ kind: 'awaken', element: sc.element, beat: 'auto' });
          else ctx.fairy({ kind: 'awaken', element: sc.element, beat: 'split' });
          ctx.sfx('slash', 1);
          this.go('split', t);
        }
        break;
      }
      case 'split':
        if (sc && pt > 0.9) this.emerge(ctx, sc);
        break;
      case 'emerge':
        if (sc && pt > sc.emergeS) this.go('flight', t);
        break;
      case 'flight':
        if (sc && pt > sc.flightS && !this.debugHold) {
          this.go('after', t);
          ctx.fairy({ kind: 'awaken', element: sc.element, beat: 'after' });
          // a surprise, now and then: the guardian leaves you a gift as it goes
          this.gift.offer(sc.element, t);
        }
        break;
      case 'after':
        if (pt > AFTER_S) {
          if (sc instanceof Guardian3DScene) sc.release();
          this.director.end();
          this.readyAt = t + (this.released ? 2000 : COOLDOWN * 1000);
          this.released = false;
          this.castTime = 0;
          this.go('idle', t);
        }
        break;
    }
    if (sc && this.phase !== 'idle') sc.update(this.frame(ctx, palm));
  }

  /** what the 3D guardian's kingdom says it is doing, for Pip to react to */
  private readonly chatter = new GuardianChatter();
  /** the token a guardian sometimes leaves as it goes */
  private readonly gift = new GuardianGift();
  /** when a guardian last called out (ms, show time): never two calls on top of each other */
  private voiceAt = -1e9;
  private guardianTalk(ctx: FrameContext, sc: AwakenScene | null) {
    const beats = takeGuardianBeats();
    if (!sc || (this.phase !== 'emerge' && this.phase !== 'flight')) return;
    // the guardian's big moment (its kingdom's beat, or the overlay guardian's): its signature line follows
    for (const b of beats) if (b.id === sc.element && SIGNATURE_BEATS.has(`${b.id}-${b.beat}`)) this.director.bigMoment(this.guardianE);
    if (!(sc instanceof Guardian3DScene) || !sc.in3D) return;
    if (sc.takeMoment()) this.director.bigMoment(this.guardianE);
    for (const b of beats) {
      // (VAELOR, the ?griffin, neither snarls nor howls)
      const wolfless = b.id === 'lightning' && stormGuardian() !== 'wolf';
      // (the snow leopard has its own sounds and lines: `leopard-…`)
      const kind = b.id === 'ice' && iceGuardian() === 'leopard' ? 'leopard' : b.id;
      const voice = b.id === sc.element && !wolfless ? GUARDIAN_VOICES[`${kind}-${b.beat}`] : undefined;
      if (voice && ctx.t - this.voiceAt > 2500) {
        this.voiceAt = ctx.t;
        ctx.sfx(voice[0], voice[1]);
      }
    }
    for (const b of beats) {
      const key = `guardian:${b.id === 'ice' && iceGuardian() === 'leopard' ? 'leopard' : b.id}-${b.beat}`;
      // (Pip never talks over a guardian that is speaking, or about to)
      if (b.id !== sc.element || !(key in MAGIC_LINES) || !this.guardianVoice.free || !this.director.pipMayTalk || !this.chatter.want(b.beat, ctx.t / 1000)) continue;
      ctx.fairy({ kind: 'magic', key: key as MagicKey });
      break;
    }
  }

  /** the guardian speaks: when, and which line, is the director's */
  private guardianSpeech(ctx: FrameContext, sc: AwakenScene | null, palm: { x: number; y: number } | null, pt: number) {
    const p = palm ? { x: palm.x / ctx.view.h, y: palm.y / ctx.view.h } : null;
    const sp = p && this.lastPalm && ctx.dt > 0 ? Math.hypot(p.x - this.lastPalm.x, p.y - this.lastPalm.y) / ctx.dt : 0;
    this.handSpeed += (sp - this.handSpeed) * Math.min(1, ctx.dt * 6);
    this.lastPalm = p;
    if (!sc || !this.director.guardian) return;
    if (this.phase === 'emerge') this.guardianE = pt;
    else if (this.phase === 'flight') this.guardianE = sc.emergeS + pt;
    else if (this.phase === 'after') this.guardianE = sc.emergeS + sc.flightS + pt;
    else return;
    this.director.step(this.guardianE, sc.emergeS + sc.flightS + 1.2, ctx.dt, this.palmN, this.handSpeed);
  }

  private emerge(ctx: FrameContext, sc: AwakenScene) {
    this.chatter.reset();
    // (every guardian speaks, unless ?guardianquiet; the voice switch makes it captions only)
    this.director.begin(guardiansSpeak() ? guardianByTitle(sc.title) : null);
    this.guardianE = 0;
    this.go('emerge', ctx.t);
    this.titleAt = ctx.t;
    ctx.sfx('awaken', 1);
    if (sc.element === 'fire') ctx.sfx(fireMode() === 'phoenix' || (sc instanceof Guardian3DScene && !sc.in3D) ? 'phoenix' : 'dragon', 1.1);
    if (sc.element === 'water') ctx.sfx('serpent', 1);
    if (sc.element === 'nature') ctx.sfx('guardian', 1);
    // (a big cat's yowl for the snow leopard; the fox's icy cry only for the ?icefox)
    if (sc.element === 'ice') ctx.sfx(iceGuardian() === 'leopard' ? 'leopard' : 'vixen', 0.8);
    if (sc.element === 'lightning' && stormGuardian() === 'wolf') ctx.sfx('snarl', 0.7);
    ctx.fairy({ kind: 'awaken', element: sc.element, beat: 'emerge' });
  }

  renderBehind(g: CanvasRenderingContext2D, ctx: FrameContext): boolean {
    const sc = this.scene;
    if (!sc || (this.phase === 'idle' && this.env <= 0.001) || this.phase === 'tease') return false;
    // the 3D kingdom is the world now: the painted one only fades across while it comes in
    if (this.kingdomK < 0.999) {
      g.globalAlpha *= 1 - this.kingdomK;
      sc.renderBehind(g, this.frame(ctx, null));
    }
    return true;
  }

  render(g: CanvasRenderingContext2D, ctx: FrameContext) {
    const sc = this.scene;
    this.gift.render(g, ctx);
    if (!sc || this.phase === 'idle' || this.phase === 'tease') return;
    sc.renderFront(g, this.frame(ctx, null));
    if (sc instanceof Guardian3DScene) this.renderLoading(g, ctx, sc);
    this.renderTitle(g, ctx, sc);
    this.renderCaption(g, ctx, sc);
  }

  /** what the guardian is saying, under the stage, in its own colour */
  private renderCaption(g: CanvasRenderingContext2D, ctx: FrameContext, sc: AwakenScene) {
    const c = this.guardianVoice.caption;
    if (!c) return;
    const left = (c.until - performance.now()) / 1000;
    if (left <= 0) return;
    const v = ctx.view;
    const fs = Math.round(clamp(v.unit * 0.034, 15, 30));
    g.save();
    g.globalAlpha = clamp(left / 0.4);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = `italic 600 ${fs}px "Cormorant Garamond", Georgia, serif`;
    g.shadowColor = 'rgba(0,0,0,0.85)';
    g.shadowBlur = fs * 0.4;
    g.fillStyle = sc.color;
    // (above the status ribbon and its "✦ Magic! ✦" pill, ~80 px off the stage's foot)
    const wordsY = Math.min(v.h * 0.83 + fs * 1.25, v.h - 92 - fs * 0.6);
    g.fillText(`${sc.title}:`, v.w / 2, wordsY - fs * 1.25);
    g.fillStyle = '#fff8ea';
    g.fillText(`“${c.text}”`, v.w / 2, wordsY);
    g.restore();
  }

  /** a 3D kingdom still on its way while the surge waits for it: a ring of light and a word */
  private renderLoading(g: CanvasRenderingContext2D, ctx: FrameContext, sc: Guardian3DScene) {
    const pt = (ctx.t - this.phaseAt) / 1000;
    if (this.phase !== 'surge' || pt < sc.surgeS || kingdomStatus(sc.element) !== 'loading') return;
    const v = ctx.view;
    const t = ctx.t / 1000;
    const k = clamp((pt - sc.surgeS) / 0.6);
    const cx = v.w / 2;
    const cy = v.h * 0.46;
    const r = v.unit * 0.09;
    g.save();
    g.globalAlpha = k;
    g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 12; i++) {
      const a = t * 2.2 + (i / 12) * Math.PI * 2;
      const s = v.unit * (0.006 + 0.008 * ((Math.sin(t * 4 - i * 0.6) + 1) / 2));
      g.fillStyle = sc.color;
      g.beginPath();
      g.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r, s, 0, Math.PI * 2);
      g.fill();
    }
    g.globalCompositeOperation = 'source-over';
    g.font = `italic ${Math.round(v.unit * 0.032)}px "Cormorant Garamond", Georgia, serif`;
    g.textAlign = 'center';
    g.fillStyle = 'rgba(245,248,255,0.92)';
    g.shadowColor = 'rgba(0,0,0,0.6)';
    g.shadowBlur = 8;
    g.fillText(`${LOADING_WORDS[sc.element] ?? 'The kingdom is waking'}…`, cx, cy + r + v.unit * 0.07);
    g.restore();
  }

  /** the legend's name, like a film title card */
  private renderTitle(g: CanvasRenderingContext2D, ctx: FrameContext, sc: AwakenScene) {
    if (this.titleAt < 0) return;
    const e = (ctx.t - this.titleAt) / 1000;
    if (e < 0.4 || e > 5.2) return;
    const a = clamp((e - 0.4) / 0.6) * (1 - clamp((e - 4.2) / 1));
    const v = ctx.view;
    const fs = Math.round(clamp(v.unit * 0.085, 30, 78));
    g.save();
    g.globalAlpha = a;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = `600 ${fs}px "Cormorant Garamond", Georgia, serif`;
    g.shadowColor = sc.color;
    g.shadowBlur = fs * 0.5;
    g.fillStyle = '#fff6dc';
    const spaced = sc.title.split('').join(String.fromCharCode(8202));
    g.fillText(spaced, v.w / 2, v.h * 0.14);
    g.shadowBlur = 0;
    g.font = `italic ${Math.round(fs * 0.34)}px "Cormorant Garamond", Georgia, serif`;
    g.fillStyle = sc.color;
    g.fillText(sc.subtitle, v.w / 2, v.h * 0.14 + fs * 0.72);
    g.restore();
  }

  /** what the panel should say while the awakening is under way, or null */
  status(): TrickStatus | null {
    const sc = this.scene;
    if (!sc) return null;
    switch (this.phase) {
      case 'tease':
        return { text: sc.hint, progress: this.moveProgress, step: 3, done: true };
      case 'surge':
        return { text: SURGE_TEXT[sc.element], progress: null, step: 3, done: true };
      case 'cut':
        return { text: 'CUT through the flames: swipe your hand across, fast!', progress: null, step: 3, done: true };
      case 'split':
      case 'emerge':
      case 'flight':
        return { text: `${sc.title} has awakened!`, progress: null, step: 3, done: true };
      default:
        return null;
    }
  }
}
