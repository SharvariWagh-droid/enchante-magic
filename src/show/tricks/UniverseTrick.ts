/**
 * THE POCKET-SIZED UNIVERSE. Hold your palms close together, facing each
 * other, as if holding a tiny ball: a little galaxy (a real Hubble photo)
 * appears between them and slowly turns. Keep holding: Pip chants… a
 * flash… and the galaxy opens into the universe around you: twenty real
 * photographs from NASA's telescopes and spacecraft (Webb, Hubble, Cassini,
 * Juno, the Space Station, Artemis II), shown behind you, cross-fading
 * from one to the next, shifting a little as you move (parallax).
 * Swipe a hand sideways to fly on; make two fists to come home.
 *
 * Performance: a photo is fetched and decoded only just before it is shown;
 * at most three are held (the one fading out, the one shown, the next).
 * Per frame: one or two drawImage calls.
 */
import { clamp, easeInOutCubic, easeOutCubic, lerp, rand, type Vec2 } from '../../core/math';
import { palmsFacing } from '../../gestures/palmOrientation';
import { glowSprite, starSprite } from '../../effects/sprites';
import { PalmTrail, swipe } from '../awakening/motion';
import { HAND_GALAXY_URL, PHOTOS, photoUrl, type CosmicPhoto } from '../universe/photos';
import type { FrameContext, Trick, TrickStatus } from '../types';

const TAU = Math.PI * 2;

export type UniversePhase = 'idle' | 'forming' | 'chant' | 'expanding' | 'open' | 'closing';

/** seconds of holding before the chant, and before the flash */
const CHANT_AT = 1.6;
const FLASH_AT = 4.6;
const EXPAND_S = 1.5;
const CLOSE_S = 1.3;
/** seconds each place stays, and the cross-fade between two */
const SCENE_S = 9;
const FADE_S = 2.2;
/** Pip comments at most this often (seconds) */
const COMMENT_GAP = 13;

interface Meteor {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  len: number;
  w: number;
}

interface Loaded {
  img: HTMLImageElement;
  ready: boolean;
}

export class UniverseTrick implements Trick {
  readonly id = 'universe' as const;
  phase: UniversePhase = 'idle';
  /** index of the place shown */
  scene = 0;
  private phaseAt = 0;
  private hold = 0;
  private lost = 0;
  private galaxyK = 0;
  private galaxyAt: Vec2 = { x: 0, y: 0 };
  private galaxySize = 60;
  private flash = 0;
  private sceneAt = 0;
  private prevScene = -1;
  private fadeAt = -1e9;
  private lastComment = -1e9;
  private fists = 0;
  private swipeAt = 0;
  private cues = { galaxy: false, chant: false };
  private trails = { left: new PalmTrail(600), right: new PalmTrail(600) };
  private photos = new Map<number, Loaded>();
  private meteors: Meteor[] = [];
  private nextMeteor = 0;
  private par: Vec2 = { x: 0, y: 0 };
  private handGalaxy: HTMLImageElement | null = null;

  get place(): CosmicPhoto {
    return PHOTOS[this.scene];
  }
  /** how many photos are held in memory right now (never more than three) */
  get builtCount() {
    return this.photos.size;
  }
  /** how many of those are decoded and ready to draw */
  get readyCount() {
    let n = 0;
    for (const p of this.photos.values()) if (p.ready) n++;
    return n;
  }
  get inUniverse() {
    return this.phase === 'expanding' || this.phase === 'open' || this.phase === 'closing';
  }

  enter() {
    // the tiny galaxy is small (40 KB): fetch it as soon as the spell is chosen
    if (!this.handGalaxy) {
      this.handGalaxy = new Image();
      this.handGalaxy.src = HAND_GALAXY_URL;
    }
  }
  exit() {
    this.reset();
  }
  reset() {
    this.phase = 'idle';
    this.hold = 0;
    this.galaxyK = 0;
    this.flash = 0;
    this.meteors = [];
    this.cues = { galaxy: false, chant: false };
    this.freeAll();
  }

  wantsSegmentation(active: boolean) {
    return active && (this.inUniverse || this.phase === 'chant');
  }

  // ------------------------------------------------------------ commands
  /** open the universe without the gesture (commands / tests) */
  commandOpen(ctx: FrameContext): string | null {
    if (this.inUniverse) return 'The universe is already open.';
    this.galaxyAt = { x: ctx.view.w / 2, y: ctx.view.h / 2 };
    this.galaxySize = ctx.view.unit * 0.08;
    this.galaxyK = 1;
    this.bloom(ctx);
    return null;
  }
  commandNext(ctx: FrameContext): string | null {
    if (this.phase !== 'open') return 'Open the universe first.';
    this.goTo(ctx, (this.scene + 1) % PHOTOS.length);
    return null;
  }
  commandClose(ctx: FrameContext): string | null {
    if (!this.inUniverse) return 'The universe is not open.';
    this.close(ctx);
    return null;
  }

  // ------------------------------------------------------------ flow
  private go(p: UniversePhase, t: number) {
    this.phase = p;
    this.phaseAt = t;
  }

  private bloom(ctx: FrameContext) {
    this.go('expanding', ctx.t);
    this.flash = 1;
    ctx.sfx('cosmos', 1);
    this.scene = 0;
    this.sceneAt = ctx.t;
    this.prevScene = -1;
    this.lastComment = ctx.t; // the chant just finished: give her a moment
    this.load(0);
    this.load(1);
  }

  private close(ctx: FrameContext) {
    this.go('closing', ctx.t);
    ctx.sfx('whoosh', 0.8);
  }

  private goTo(ctx: FrameContext, i: number) {
    if (i === this.scene) return;
    this.prevScene = this.scene;
    this.scene = i;
    this.sceneAt = ctx.t;
    this.fadeAt = ctx.t;
    ctx.sfx('stars', 0.5);
    this.load(i);
    this.load((i + 1) % PHOTOS.length);
    if (ctx.t - this.lastComment > COMMENT_GAP * 1000) {
      this.lastComment = ctx.t;
      ctx.fairy({ kind: 'universe', beat: 'scene', line: PHOTOS[i].line });
    }
  }

  update(ctx: FrameContext, active: boolean) {
    const { t, dt } = ctx;
    this.flash = Math.max(0, this.flash - dt * 1.6);
    if (!active) {
      if (this.phase !== 'idle') this.reset();
      return;
    }
    const L = ctx.hands.left;
    const R = ctx.hands.right;
    for (const side of ['left', 'right'] as const) {
      const h = ctx.hands[side];
      if (h && !h.stale) {
        const p = ctx.map(h.palm);
        this.trails[side].push({ t, x: p.x, y: p.y, size: ctx.view.len(h.size) });
      } else this.trails[side].clear();
    }
    const pf = palmsFacing(L, R);
    switch (this.phase) {
      case 'idle':
      case 'forming': {
        if (pf.ok) {
          this.hold += dt;
          this.lost = 0;
          this.galaxyAt = ctx.map(pf.center);
          this.galaxySize = ctx.view.len(Math.max(pf.gap * 0.5, pf.size * 0.5));
          if (this.phase === 'idle') {
            this.go('forming', t);
            this.load(0);
            ctx.sfx('portal', 0.6);
          }
        } else {
          this.lost += dt;
          this.hold = Math.max(0, this.hold - dt * 2);
          if (this.phase === 'forming' && this.lost > 0.8) {
            this.go('idle', t);
            this.cues.galaxy = false;
          }
        }
        if (this.phase === 'forming' && this.hold > 0.7 && !this.cues.galaxy) {
          this.cues.galaxy = true;
          ctx.fairy({ kind: 'universe', beat: 'galaxy' });
        }
        if (this.phase === 'forming' && this.hold > CHANT_AT) {
          this.go('chant', t);
          this.cues.chant = true;
          ctx.sfx('chant', 0.9);
          ctx.fairy({ kind: 'universe', beat: 'chant' });
        }
        break;
      }
      case 'chant': {
        // forgiving: once she is chanting, the galaxy keeps going if you slip for a moment
        if (pf.ok) {
          this.lost = 0;
          this.galaxyAt = { x: lerp(this.galaxyAt.x, ctx.map(pf.center).x, 0.3), y: lerp(this.galaxyAt.y, ctx.map(pf.center).y, 0.3) };
        } else this.lost += dt;
        this.hold += dt;
        if (this.lost > 2.2) {
          this.go('idle', t);
          this.hold = 0;
          this.cues = { galaxy: false, chant: false };
          ctx.fairy({ kind: 'universe', beat: 'dropped' });
        } else if (this.hold > FLASH_AT) this.bloom(ctx);
        break;
      }
      case 'expanding':
        if (t - this.phaseAt > EXPAND_S * 1000) this.go('open', t);
        break;
      case 'open': {
        // fly on: a quick sideways swipe of either hand
        if (t - this.swipeAt > 1200) {
          for (const side of ['left', 'right'] as const) {
            const dir = swipe(this.trails[side].samples, ctx.view.unit, 300, 0.2);
            if (dir !== 0) {
              this.swipeAt = t;
              this.trails.left.clear();
              this.trails.right.clear();
              this.goTo(ctx, (this.scene + (dir > 0 ? 1 : PHOTOS.length - 1)) % PHOTOS.length);
              break;
            }
          }
        }
        // and on its own after a while
        if (t - this.sceneAt > SCENE_S * 1000) this.goTo(ctx, (this.scene + 1) % PHOTOS.length);
        // come home: both hands in fists for a moment
        const fist = L && R && !L.stale && !R.stale && L.features.shape === 'fist' && R.features.shape === 'fist';
        this.fists = fist ? this.fists + dt : 0;
        if (this.fists > 0.8) {
          this.fists = 0;
          this.close(ctx);
        }
        break;
      }
      case 'closing':
        if (t - this.phaseAt > CLOSE_S * 1000) {
          this.go('idle', t);
          this.hold = 0;
          this.galaxyK = 0;
          this.cues = { galaxy: false, chant: false };
          this.meteors = [];
          this.freeAll();
          ctx.fairy({ kind: 'universe', beat: 'home' });
        }
        break;
    }
    // the tiny galaxy grows while held, shrinks when let go
    const want = this.phase === 'forming' || this.phase === 'chant' ? 1 : 0;
    this.galaxyK = clamp(this.galaxyK + (want ? dt * 1.2 : -dt * 2.5));
    if ((this.phase === 'forming' || this.phase === 'chant') && Math.random() < 0.35 * ctx.intensity) {
      const a = rand(0, TAU);
      const r = this.galaxySize * this.galaxyK * 1.1;
      ctx.particles.spawn({
        sprite: starSprite(Math.random() < 0.5 ? '#ffd1ec' : '#c8a8ff'),
        x: this.galaxyAt.x + Math.cos(a) * r,
        y: this.galaxyAt.y + Math.sin(a) * r * 0.6,
        vx: -Math.sin(a) * 60,
        vy: Math.cos(a) * 30 - 20,
        size: rand(4, 9),
        max: rand(0.5, 1),
        drag: 1.2,
      });
    }
    if (this.inUniverse) this.updateSky(ctx);
  }

  /** meteors, parallax */
  private updateSky(ctx: FrameContext) {
    const { t, dt, view: v } = ctx;
    // parallax follows the head (or the hands) a little; still without either
    let target: Vec2 = { x: 0, y: 0 };
    const head = ctx.head?.center;
    const hands = [ctx.hands.left, ctx.hands.right].filter((h) => h && !h.stale);
    const anchor = head ? ctx.map(head) : hands.length ? ctx.map(hands[0]!.palm) : null;
    if (anchor) target = { x: clamp((anchor.x / v.w - 0.5) * 2, -1, 1), y: clamp((anchor.y / v.h - 0.5) * 2, -1, 1) };
    const k = clamp(dt * 2.5);
    this.par = { x: lerp(this.par.x, target.x, k), y: lerp(this.par.y, target.y, k) };
    // meteors (behind you): the place's own rate plus the odd shooting star
    if (t > this.nextMeteor && this.phase !== 'closing' && this.place.meteors) {
      const rate = 0.2;
      this.nextMeteor = t + (1000 / rate) * rand(0.4, 1.6) / (ctx.reducedMotion ? 0.5 : 1);
      const fromLeft = Math.random() < 0.5;
      const sp = v.unit * rand(0.9, 1.6) * (ctx.reducedMotion ? 0.5 : 1);
      const ang = fromLeft ? rand(0.35, 0.7) : Math.PI - rand(0.35, 0.7);
      this.meteors.push({
        x: fromLeft ? rand(-0.1, 0.6) * v.w : rand(0.4, 1.1) * v.w,
        y: rand(-0.15, 0.35) * v.h,
        vx: Math.cos(ang) * sp,
        vy: Math.sin(ang) * sp,
        life: 0,
        max: rand(0.7, 1.3),
        len: v.unit * rand(0.12, 0.3),
        w: rand(1.2, 2.8),
      });
      if (this.meteors.length > 24) this.meteors.shift();
    }
    for (const m of this.meteors) {
      m.x += m.vx * dt;
      m.y += m.vy * dt;
      m.life += dt;
    }
    this.meteors = this.meteors.filter((m) => m.life < m.max);
  }

  // ------------------------------------------------------------ the photos (lazy, at most three held)
  private load(i: number) {
    // keep only the photo fading out, the one shown and the next
    const keep = new Set([this.scene, this.prevScene, (this.scene + 1) % PHOTOS.length, i]);
    for (const [j, p] of this.photos) {
      if (!keep.has(j)) {
        p.img.src = '';
        this.photos.delete(j);
      }
    }
    if (this.photos.has(i)) return;
    const img = new Image();
    img.decoding = 'async';
    const entry: Loaded = { img, ready: false };
    this.photos.set(i, entry);
    img.src = photoUrl(PHOTOS[i]);
    // decode off the animation frame so showing it never stutters
    img
      .decode()
      .then(() => {
        entry.ready = true;
      })
      .catch(() => {
        entry.ready = img.complete && img.naturalWidth > 0;
      });
  }

  private freeAll() {
    for (const p of this.photos.values()) p.img.src = '';
    this.photos.clear();
  }

  /** draw one photo filling the stage (or whole, on black, for a planet) with a touch of parallax */
  private drawPhoto(g: CanvasRenderingContext2D, ctx: FrameContext, i: number, alpha: number) {
    const p = this.photos.get(i);
    if (!p || !p.ready || alpha <= 0.001) return;
    const v = ctx.view;
    const img = p.img;
    const info = PHOTOS[i];
    const iw = img.naturalWidth;
    const ih = img.naturalHeight;
    // 6% larger than the stage so it can shift with you without showing an edge
    const over = 1.06;
    const k = info.fit === 'cover' ? Math.max(v.w / iw, v.h / ih) * over : Math.min(v.w / iw, v.h / ih) * 0.92;
    const dw = iw * k;
    const dh = ih * k;
    const f = info.focus ?? { x: 0.5, y: 0.5 };
    let x = v.w / 2 - dw * f.x;
    let y = v.h / 2 - dh * f.y;
    if (info.fit === 'cover') {
      x = clamp(x, v.w - dw, 0);
      y = clamp(y, v.h - dh, 0);
    }
    const shift = v.unit * 0.025;
    g.save();
    g.globalAlpha = alpha;
    const px = x - this.par.x * shift;
    const py = y - this.par.y * shift;
    g.drawImage(img, px, py, dw, dh);
    if (info.fit === 'contain') {
      // feather the photo's edges into deep space so no rectangle shows
      const e = Math.min(dw, dh) * 0.12;
      const edge = (x0: number, y0: number, x1: number, y1: number, rx: number, ry: number, rw: number, rh: number) => {
        const gr = g.createLinearGradient(x0, y0, x1, y1);
        gr.addColorStop(0, 'rgba(3,2,10,1)');
        gr.addColorStop(1, 'rgba(3,2,10,0)');
        g.fillStyle = gr;
        g.fillRect(rx, ry, rw, rh);
      };
      edge(px, 0, px + e, 0, px, py, e, dh);
      edge(px + dw, 0, px + dw - e, 0, px + dw - e, py, e, dh);
      edge(0, py, 0, py + e, px, py, dw, e);
      edge(0, py + dh, 0, py + dh - e, px, py + dh - e, dw, e);
    }
    g.restore();
  }

  // ------------------------------------------------------------ render
  renderBehind(g: CanvasRenderingContext2D, ctx: FrameContext, active: boolean): boolean {
    if (!active || !this.inUniverse) return false;
    const v = ctx.view;
    const t = ctx.t;
    const behind = ctx.segmentation ? 1 : 0.62;
    // how much of the universe shows: a circle growing out of the galaxy (or shrinking back into it)
    let reveal = 1;
    if (this.phase === 'expanding') reveal = easeOutCubic(clamp((t - this.phaseAt) / (EXPAND_S * 1000)));
    else if (this.phase === 'closing') reveal = 1 - easeInOutCubic(clamp((t - this.phaseAt) / (CLOSE_S * 1000)));
    const far = Math.hypot(Math.max(this.galaxyAt.x, v.w - this.galaxyAt.x), Math.max(this.galaxyAt.y, v.h - this.galaxyAt.y));
    const R = Math.max(1, far * reveal * 1.05);
    g.save();
    g.globalAlpha = behind;
    if (reveal < 1) {
      g.beginPath();
      g.arc(this.galaxyAt.x, this.galaxyAt.y, R, 0, TAU);
      g.clip();
    }
    // deep space under everything (shows while a photo is still on its way)
    g.fillStyle = '#03020a';
    g.fillRect(0, 0, v.w, v.h);
    g.globalAlpha = 1;
    const fade = clamp((t - this.fadeAt) / (FADE_S * 1000));
    g.globalAlpha = behind;
    if (fade < 1 && this.prevScene >= 0) {
      this.drawPhoto(g, ctx, this.prevScene, behind);
      this.drawPhoto(g, ctx, this.scene, behind * easeInOutCubic(fade));
    } else if (this.photos.get(this.scene)?.ready) this.drawPhoto(g, ctx, this.scene, behind);
    else if (this.prevScene >= 0) this.drawPhoto(g, ctx, this.prevScene, behind);
    // fetch the next photo well before it is needed
    if (t - this.sceneAt > 1500) this.load((this.scene + 1) % PHOTOS.length);
    g.globalAlpha = 1;
    this.drawMeteors(g, behind);
    g.restore();
    // the bright rim of the opening universe
    if (reveal > 0 && reveal < 1) {
      g.save();
      g.globalCompositeOperation = 'lighter';
      g.strokeStyle = `rgba(255,220,250,${0.7 * (1 - reveal * 0.5)})`;
      g.lineWidth = v.unit * 0.012;
      g.beginPath();
      g.arc(this.galaxyAt.x, this.galaxyAt.y, R, 0, TAU);
      g.stroke();
      g.restore();
    }
    return true;
  }

  /** a real shooting star: a thin, fast, fading streak */
  private drawMeteors(g: CanvasRenderingContext2D, a: number) {
    g.save();
    g.globalCompositeOperation = 'lighter';
    g.lineCap = 'round';
    for (const m of this.meteors) {
      const k = Math.sin((m.life / m.max) * Math.PI);
      const sp = Math.hypot(m.vx, m.vy) || 1;
      const tx = m.x - (m.vx / sp) * m.len;
      const ty = m.y - (m.vy / sp) * m.len;
      const gr = g.createLinearGradient(m.x, m.y, tx, ty);
      gr.addColorStop(0, `rgba(255,252,240,${0.85 * k * a})`);
      gr.addColorStop(1, 'rgba(255,252,240,0)');
      g.strokeStyle = gr;
      g.lineWidth = m.w * 0.6;
      g.beginPath();
      g.moveTo(m.x, m.y);
      g.lineTo(tx, ty);
      g.stroke();
    }
    g.restore();
  }

  render(g: CanvasRenderingContext2D, ctx: FrameContext, active: boolean) {
    if (!active) return;
    const v = ctx.view;
    const t = ctx.t / 1000;
    // the tiny galaxy between your palms
    const k = this.phase === 'expanding' ? 1 : easeOutCubic(this.galaxyK);
    if (k > 0.01) {
      const grow = this.phase === 'expanding' ? 1 + easeOutCubic(clamp((ctx.t - this.phaseAt) / (EXPAND_S * 1000))) * 6 : 1;
      const fadeOut = this.phase === 'expanding' ? 1 - clamp((ctx.t - this.phaseAt) / (EXPAND_S * 700)) : 1;
      if (fadeOut > 0) this.drawGalaxy(g, this.galaxyAt, this.galaxySize * k * grow, t, fadeOut * k, this.phase === 'chant');
    }
    // the photo's credit, small, in the bottom-left corner
    if (this.phase === 'open') {
      const a = clamp((ctx.t - this.sceneAt) / 900) * (1 - clamp((ctx.t - this.sceneAt - SCENE_S * 1000 + 900) / 900));
      if (a > 0.01) this.drawCredit(g, v, a);
    }
    // the flash as it blooms
    if (this.flash > 0.01) {
      g.save();
      g.globalCompositeOperation = 'lighter';
      g.fillStyle = `rgba(255,240,250,${this.flash * (ctx.reducedMotion ? 0.2 : 0.75)})`;
      g.fillRect(0, 0, v.w, v.h);
      g.restore();
    }
  }

  /** the photo's credit, small, in the bottom-left corner (the ribbon already names the place) */
  private drawCredit(g: CanvasRenderingContext2D, v: { w: number; h: number; unit: number }, a: number) {
    const narrow = v.w < 1100;
    const fs = Math.max(10, v.unit * 0.017);
    const maxW = narrow ? Math.min(v.w * 0.6, 420) : v.w * 0.26;
    g.save();
    g.font = `${fs}px system-ui, sans-serif`;
    // wrap the credit into at most three lines
    const words = `Real photo · ${this.place.credit}`.split(' ');
    const lines: string[] = [];
    let cur = '';
    for (const w of words) {
      const next = cur ? `${cur} ${w}` : w;
      if (g.measureText(next).width > maxW && cur) {
        lines.push(cur);
        cur = w;
      } else cur = next;
    }
    if (cur) lines.push(cur);
    if (lines.length > 3) {
      lines.length = 3;
      lines[2] += '…';
    }
    const lh = fs * 1.3;
    const x = fs * 1.1;
    const bottom = narrow ? v.h - Math.max(96, v.unit * 0.16) : v.h - fs * 1.1;
    g.globalAlpha = a;
    g.textBaseline = 'bottom';
    g.shadowColor = 'rgba(0,0,0,0.9)';
    g.shadowBlur = fs * 0.6;
    g.fillStyle = 'rgba(255,240,250,0.82)';
    lines.forEach((l, i) => g.fillText(l, x, bottom - (lines.length - 1 - i) * lh));
    g.restore();
  }

  /** the tiny galaxy: a real photo of the Sunflower galaxy (M63), turning slowly between your palms */
  private drawGalaxy(g: CanvasRenderingContext2D, c: Vec2, R: number, t: number, a: number, charged: boolean) {
    g.save();
    g.translate(c.x, c.y);
    g.globalCompositeOperation = 'lighter';
    g.globalAlpha = a * (charged ? 0.35 + 0.1 * Math.sin(t * 6) : 0.22);
    g.drawImage(glowSprite('#9b5cff'), -R * 1.6, -R * 1.6, R * 3.2, R * 3.2);
    const img = this.handGalaxy;
    if (img && img.complete && img.naturalWidth > 0) {
      // drawn as it is (not added as light) so it stays a real, coloured galaxy even in a bright room
      g.globalCompositeOperation = 'source-over';
      g.globalAlpha = a;
      g.rotate(-0.35);
      g.scale(1, 0.62);
      g.rotate(t * (charged ? 0.9 : 0.35));
      g.drawImage(img, -R * 1.1, -R * 1.1, R * 2.2, R * 2.2);
    } else {
      g.globalAlpha = a * 0.6;
      g.drawImage(glowSprite('#ffe6f6'), -R * 0.4, -R * 0.4, R * 0.8, R * 0.8);
    }
    g.restore();
  }

  status(ctx: FrameContext): TrickStatus {
    const focus = this.galaxyK > 0.1 ? { x: this.galaxyAt.x, y: this.galaxyAt.y, r: this.galaxySize * 1.4 } : null;
    switch (this.phase) {
      case 'forming':
        return { text: 'A tiny galaxy! Keep holding it…', progress: clamp(this.hold / FLASH_AT), step: 1, focus };
      case 'chant':
        return { text: 'Pip is chanting… keep holding the galaxy!', progress: clamp(this.hold / FLASH_AT), step: 2, focus };
      case 'expanding':
        return { text: 'The universe is opening…', progress: null, step: 2 };
      case 'open':
        return {
          text: `✦ ${this.place.name} (${this.scene + 1}/${PHOTOS.length}) · swipe a hand to fly on · two fists to come home`,
          progress: null,
          step: 3,
          done: true,
        };
      case 'closing':
        return { text: 'Flying home…', progress: null, step: 3 };
      default: {
        const pf = palmsFacing(ctx.hands.left, ctx.hands.right);
        if (!ctx.hands.left || !ctx.hands.right) return { text: 'Show both hands to the camera', progress: null, step: 0 };
        return { text: pf.ok ? 'Hold still…' : `${pf.hint}: palms close together, facing each other`, progress: null, step: 0 };
      }
    }
  }
}
