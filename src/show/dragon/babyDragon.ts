/**
 * The baby dragon. Its parts are painted once per kind as realistic sprites
 * (scaled skin, belly plates, horns, frills, a backlit wing membrane, an
 * iris with fibres), then put together and animated every frame: it
 * breathes, blinks, looks at you, tilts and turns its head, opens its
 * mouth, spreads and flaps its wings, sways its tail and grips the shell.
 *
 * Units are those of the egg sprite; the origin is the egg's centre.
 */
import { css, mix, shade } from '../../effects/color';
import type { Vec2 } from '../../core/math';
import { CUT_Y, CY, type EggArt } from './eggArt';
import { TAU, aoSprite, grain, hexA, lightVolume, makeCanvas, paintScales, seeded, type Skin } from './texture';
import type { DragonVariant } from './variants';

export interface DragonArt {
  body: HTMLCanvasElement;
  head: HTMLCanvasElement;
  snout: HTMLCanvasElement;
  wing: HTMLCanvasElement;
  iris: HTMLCanvasElement;
  ball: HTMLCanvasElement;
  v: DragonVariant;
}

export interface DragonPose {
  /** seconds (for the small idle motions) */
  t: number;
  /** 0 = still inside the shell … 1 = sitting up in it */
  rise: number;
  /** 0 = wings folded … 1 = spread */
  wing: number;
  /** extra wing angle (radians) while flapping */
  flap: number;
  /** head roll (radians), turn (−1..1) and nod (−1..1) */
  tilt: number;
  yaw: number;
  nod: number;
  /** 0 = eyes open … 1 = closed */
  blink: number;
  /** where it looks (−1..1) */
  gaze: Vec2;
  /** 0 = narrow slit … 1 = wide (excited, or in the dark) */
  pupil: number;
  /** 0..1 */
  mouth: number;
  /** −1..1 breathing */
  breathe: number;
  /** −1..1 */
  tailSway: number;
  /** a little hop (units up) */
  hop: number;
}

// layout (egg units, origin = egg centre)
const NECK_Y = -150;
const RIM_Y = CUT_Y - CY;

const cache = new Map<string, DragonArt>();

export function dragonArt(v: DragonVariant): DragonArt {
  const hit = cache.get(v.id);
  if (hit) return hit;
  const rnd = seeded(v.id.charCodeAt(1) * 131 + 17);
  const skin: Skin = { dark: v.dark, mid: v.mid, light: v.light };
  const art: DragonArt = {
    body: paintBody(v, skin, rnd),
    head: paintHead(v, skin, rnd),
    snout: paintSnout(v, skin, rnd),
    wing: paintWing(v, rnd),
    iris: paintIris(v, rnd),
    ball: paintBall(v, skin, rnd),
    v,
  };
  cache.set(v.id, art);
  return art;
}

// ------------------------------------------------------------------ painting (once)
/** a pearly, iridescent sheen and tiny glints over painted skin: what makes it look precious */
function pearl(g: CanvasRenderingContext2D, v: DragonVariant, rnd: () => number) {
  const W = g.canvas.width;
  const H = g.canvas.height;
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = 'source-atop';
  const ir = g.createLinearGradient(0, 0, W, H);
  ir.addColorStop(0, hexA(v.glow, 0.14));
  ir.addColorStop(0.45, css(v.accent, 0.08));
  ir.addColorStop(0.7, 'rgba(255,255,255,0)');
  ir.addColorStop(1, hexA(v.glow, 0.1));
  g.fillStyle = ir;
  g.fillRect(0, 0, W, H);
  for (let i = 0; i < 60; i++) {
    g.fillStyle = `rgba(255,255,255,${0.25 + rnd() * 0.5})`;
    g.beginPath();
    g.arc(rnd() * W, rnd() * H * 0.7, 0.5 + rnd() * 0.9, 0, TAU);
    g.fill();
  }
  g.restore();
}

function paintBody(v: DragonVariant, skin: Skin, rnd: () => number) {
  const [c, g] = makeCanvas(240, 260);
  const ox = 120;
  const oy = 30;
  g.save();
  g.translate(ox, oy);
  g.beginPath();
  g.moveTo(-40, -12);
  g.bezierCurveTo(-82, -2, -98, 60, -94, 120);
  g.bezierCurveTo(-92, 172, -60, 204, 0, 208);
  g.bezierCurveTo(60, 204, 92, 172, 94, 120);
  g.bezierCurveTo(98, 60, 82, -2, 40, -12);
  g.quadraticCurveTo(0, -30, -40, -12);
  g.closePath();
  g.fillStyle = css(v.mid);
  g.fill();
  g.clip();
  paintScales(
    g,
    14,
    15,
    (u, vv) => {
      const a = (u * 2 - 1) * (Math.PI / 2);
      const y = -14 + vv * 222;
      const hw = 48 + 48 * Math.min(1, Math.max(0, (y + 10) / 120));
      return { x: Math.sin(a) * hw, y, w: ((hw * Math.cos(a) * Math.PI) / 14) * 1.3 + 1, h: 26, f: Math.cos(a) };
    },
    skin,
    rnd,
  );
  // belly plates down the chest
  for (let i = 0; i < 10; i++) {
    const y = 4 + i * 21;
    const w = 34 + 36 * Math.sin(Math.min(1, (y + 20) / 190) * Math.PI * 0.85);
    // skin-toned, not paint: the belly colour pulled toward the body's own colour, darker in the folds
    const plate = mix(v.belly, v.mid, 0.38);
    const gr = g.createLinearGradient(0, y, 0, y + 19);
    gr.addColorStop(0, css(mix(plate, v.dark, 0.6)));
    gr.addColorStop(0.5, css(plate));
    gr.addColorStop(1, css(mix(plate, v.belly, 0.45)));
    g.fillStyle = gr;
    g.beginPath();
    g.roundRect(-w / 2, y, w, 19, 9);
    g.fill();
    g.lineWidth = 1.4;
    g.strokeStyle = 'rgba(40,15,20,0.55)';
    g.stroke();
    // fine creases across each plate
    g.strokeStyle = 'rgba(30,10,15,0.18)';
    g.lineWidth = 0.8;
    for (let k = 0; k < 5; k++) {
      const x = -w / 2 + 6 + rnd() * (w - 12);
      g.beginPath();
      g.moveTo(x, y + 3);
      g.lineTo(x + (rnd() - 0.5) * 4, y + 16);
      g.stroke();
    }
  }
  g.restore();
  lightVolume(g, { cx: ox, cy: oy + 100, rx: 96, ry: 120, key: { x: -0.4, y: -0.6 }, rim: v.glow, rimA: 0.28, depth: 1 });
  pearl(g, v, rnd);
  grain(g, 0.5);
  return c;
}

function paintHead(v: DragonVariant, skin: Skin, rnd: () => number) {
  const [c, g] = makeCanvas(320, 300);
  const ox = 160;
  const oy = 175;
  g.save();
  g.translate(ox, oy);
  // horns, behind the head
  for (const s of [-1, 1]) {
    horn(g, v, { x: s * 50, y: -70 }, { x: s * 62, y: -138 }, { x: s * 106, y: -166 }, 14);
    horn(g, v, { x: s * 84, y: -30 }, { x: s * 106, y: -54 }, { x: s * 130, y: -58 }, 8);
  }
  // a crest of little spikes along the top of the head
  for (const [x, top, w] of [
    [-24, -124, 9],
    [24, -124, 9],
    [0, -140, 11],
  ] as const) {
    g.beginPath();
    g.moveTo(x - w, -92);
    g.quadraticCurveTo(x - w * 0.3, -110, x + w * 0.15, top);
    g.quadraticCurveTo(x + w * 0.4, -108, x + w, -92);
    g.closePath();
    const sg = g.createLinearGradient(x, -92, x, top);
    sg.addColorStop(0, css(mix(v.accent, v.dark, 0.5)));
    sg.addColorStop(0.6, css(v.accent));
    sg.addColorStop(1, css(mix(v.horn, [255, 255, 255], 0.3)));
    g.fillStyle = sg;
    g.fill();
    g.strokeStyle = 'rgba(30,10,20,0.45)';
    g.lineWidth = 1;
    g.stroke();
  }
  // cheek frills
  for (const s of [-1, 1]) {
    const base = { x: s * 82, y: 22 };
    const tips = [
      { x: s * 140, y: -8 },
      { x: s * 148, y: 30 },
      { x: s * 128, y: 64 },
    ];
    g.beginPath();
    g.moveTo(s * 80, -6);
    g.lineTo(tips[0].x, tips[0].y);
    for (let i = 1; i < tips.length; i++) {
      const m = { x: (tips[i - 1].x + tips[i].x) / 2, y: (tips[i - 1].y + tips[i].y) / 2 };
      g.quadraticCurveTo(m.x + (base.x - m.x) * 0.35, m.y + (base.y - m.y) * 0.35, tips[i].x, tips[i].y);
    }
    g.lineTo(s * 74, 54);
    g.closePath();
    const fg = g.createRadialGradient(base.x, base.y, 4, base.x, base.y, 70);
    fg.addColorStop(0, css(mix(v.accent, v.dark, 0.55)));
    fg.addColorStop(0.7, css(v.accent, 0.92));
    fg.addColorStop(1, css(mix(v.accent, [255, 255, 255], 0.3), 0.85));
    g.fillStyle = fg;
    g.fill();
    g.lineWidth = 1.2;
    g.strokeStyle = css(shade(v.accent, 0.4), 0.7);
    g.stroke();
    for (const tp of tips) {
      g.beginPath();
      g.moveTo(base.x, base.y);
      g.quadraticCurveTo((base.x + tp.x) / 2, (base.y + tp.y) / 2 - 4, tp.x, tp.y);
      g.lineWidth = 3.2;
      g.strokeStyle = css(shade(v.accent, 0.5));
      g.stroke();
    }
  }
  // chin and throat (below the snout)
  g.beginPath();
  g.moveTo(-52, 52);
  g.bezierCurveTo(-50, 100, -26, 122, 0, 124);
  g.bezierCurveTo(26, 122, 50, 100, 52, 52);
  g.closePath();
  const cg = g.createLinearGradient(0, 52, 0, 124);
  cg.addColorStop(0, css(mix(v.belly, v.mid, 0.5)));
  cg.addColorStop(1, css(mix(v.belly, v.dark, 0.25)));
  g.fillStyle = cg;
  g.fill();
  // cranium
  g.save();
  g.beginPath();
  g.moveTo(-90, 30);
  g.bezierCurveTo(-104, -40, -70, -104, 0, -104);
  g.bezierCurveTo(70, -104, 104, -40, 90, 30);
  g.bezierCurveTo(84, 70, 50, 88, 0, 90);
  g.bezierCurveTo(-50, 88, -84, 70, -90, 30);
  g.closePath();
  g.fillStyle = css(v.mid);
  g.fill();
  g.clip();
  paintScales(
    g,
    16,
    14,
    (u, vv) => {
      const a = (u * 2 - 1) * (Math.PI / 2);
      const y = -110 + vv * 205;
      const lat = Math.max(0.2, 1 - Math.pow((y + 8) / 100, 2));
      return { x: Math.sin(a) * 96 * Math.sqrt(lat), y, w: ((96 * Math.cos(a) * Math.PI) / 16) * 1.25 * Math.sqrt(lat) + 1, h: 22 * (0.4 + 0.6 * lat), f: Math.cos(a) * lat };
    },
    skin,
    rnd,
  );
  // the eyes sit in soft hollows
  for (const s of [-1, 1]) {
    const r = g.createRadialGradient(s * 44, -2, 18, s * 44, -2, 40);
    r.addColorStop(0, 'rgba(10,2,8,0.55)');
    r.addColorStop(1, 'rgba(10,2,8,0)');
    g.fillStyle = r;
    g.fillRect(s * 44 - 40, -42, 80, 80);
  }
  g.restore();
  g.restore();
  lightVolume(g, { cx: ox, cy: oy - 12, rx: 100, ry: 100, key: { x: -0.4, y: -0.6 }, rim: v.glow, rimA: 0.3, depth: 0.8 });
  pearl(g, v, rnd);
  grain(g, 0.5);
  return c;
}

function horn(g: CanvasRenderingContext2D, v: DragonVariant, a: Vec2, b: Vec2, c: Vec2, w: number) {
  const N = 16;
  const pts: Vec2[] = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const u = 1 - t;
    pts.push({ x: u * u * a.x + 2 * u * t * b.x + t * t * c.x, y: u * u * a.y + 2 * u * t * b.y + t * t * c.y });
  }
  const L: Vec2[] = [];
  const R: Vec2[] = [];
  pts.forEach((p, i) => {
    const q = pts[Math.min(N, i + 1)];
    const o = pts[Math.max(0, i - 1)];
    const dx = q.x - o.x;
    const dy = q.y - o.y;
    const d = Math.hypot(dx, dy) || 1;
    const hw = w * Math.pow(1 - i / N, 0.85) + 0.6;
    L.push({ x: p.x - (dy / d) * hw, y: p.y + (dx / d) * hw });
    R.push({ x: p.x + (dy / d) * hw, y: p.y - (dx / d) * hw });
  });
  g.beginPath();
  g.moveTo(L[0].x, L[0].y);
  for (const p of L) g.lineTo(p.x, p.y);
  for (let i = R.length - 1; i >= 0; i--) g.lineTo(R[i].x, R[i].y);
  g.closePath();
  const gr = g.createLinearGradient(a.x, a.y, c.x, c.y);
  gr.addColorStop(0, css(shade(v.horn, 0.5)));
  gr.addColorStop(0.5, css(shade(v.horn, 0.85)));
  gr.addColorStop(1, css(mix(v.horn, [255, 255, 255], 0.3)));
  g.fillStyle = gr;
  g.fill();
  g.lineWidth = 1.2;
  g.strokeStyle = 'rgba(40,25,20,0.5)';
  g.stroke();
  // growth rings
  g.strokeStyle = 'rgba(60,40,30,0.35)';
  g.lineWidth = 1.3;
  for (let i = 2; i < N - 3; i += 2) {
    g.beginPath();
    g.moveTo(L[i].x, L[i].y);
    g.quadraticCurveTo(pts[i].x, pts[i].y + 2, R[i].x, R[i].y);
    g.stroke();
  }
  // a line of light along one side
  g.beginPath();
  for (let i = 1; i < N - 1; i++) {
    const p = { x: (L[i].x * 2 + pts[i].x) / 3, y: (L[i].y * 2 + pts[i].y) / 3 };
    if (i === 1) g.moveTo(p.x, p.y);
    else g.lineTo(p.x, p.y);
  }
  g.strokeStyle = 'rgba(255,255,250,0.35)';
  g.lineWidth = 1.6;
  g.stroke();
}

function paintSnout(v: DragonVariant, skin: Skin, rnd: () => number) {
  const [c, g] = makeCanvas(180, 120);
  const ox = 90;
  const oy = 18;
  g.save();
  g.translate(ox, oy);
  g.beginPath();
  g.moveTo(-60, 0);
  g.bezierCurveTo(-66, 40, -54, 78, -22, 86);
  g.quadraticCurveTo(0, 90, 22, 86);
  g.bezierCurveTo(54, 78, 66, 40, 60, 0);
  g.quadraticCurveTo(0, -16, -60, 0);
  g.closePath();
  g.fillStyle = css(mix(v.mid, v.light, 0.2));
  g.fill();
  g.clip();
  const lighter: Skin = { dark: mix(skin.dark, skin.mid, 0.4), mid: mix(skin.mid, skin.light, 0.22), light: skin.light };
  paintScales(
    g,
    13,
    8,
    (u, vv) => {
      const a = (u * 2 - 1) * (Math.PI / 2);
      return { x: Math.sin(a) * 62, y: -12 + vv * 100, w: ((62 * Math.cos(a) * Math.PI) / 13) * 1.3 + 1, h: 18, f: Math.cos(a) };
    },
    lighter,
    rnd,
  );
  // nostrils
  for (const s of [-1, 1]) {
    g.save();
    g.translate(s * 20, 52);
    g.rotate(s * 0.5);
    g.fillStyle = 'rgba(18,4,10,0.88)';
    g.beginPath();
    g.ellipse(0, 0, 7.5, 4.6, 0, 0, TAU);
    g.fill();
    g.strokeStyle = 'rgba(255,240,240,0.28)';
    g.lineWidth = 1.6;
    g.beginPath();
    g.ellipse(0, -1.5, 9, 6, 0, Math.PI * 1.1, Math.PI * 1.9);
    g.stroke();
    g.restore();
  }
  // the line of the lips
  g.beginPath();
  g.moveTo(-46, 72);
  g.quadraticCurveTo(0, 94, 46, 72);
  g.strokeStyle = 'rgba(25,8,12,0.6)';
  g.lineWidth = 2.6;
  g.stroke();
  g.restore();
  lightVolume(g, { cx: ox, cy: oy + 38, rx: 64, ry: 52, key: { x: -0.3, y: -0.7 }, depth: 0.7, sheen: 0.42 });
  grain(g, 0.45);
  return c;
}

/** the left wing: pivot (shoulder) at the bottom right of the canvas */
export const WING_PIVOT = { x: 280, y: 255 };
function paintWing(v: DragonVariant, rnd: () => number) {
  const [c, g] = makeCanvas(300, 280);
  const P0 = WING_PIVOT;
  const P1 = { x: 212, y: 150 };
  const P2 = { x: 150, y: 52 };
  const tips = [
    { x: 22, y: 34 },
    { x: 30, y: 142 },
    { x: 112, y: 218 },
  ];
  // the membrane
  g.beginPath();
  g.moveTo(P2.x, P2.y);
  g.lineTo(tips[0].x, tips[0].y);
  for (let i = 1; i < tips.length; i++) {
    const m = { x: (tips[i - 1].x + tips[i].x) / 2, y: (tips[i - 1].y + tips[i].y) / 2 };
    g.quadraticCurveTo(m.x + (P2.x - m.x) * 0.32, m.y + (P2.y - m.y) * 0.32, tips[i].x, tips[i].y);
  }
  const back = { x: 252, y: 262 };
  const m = { x: (tips[2].x + back.x) / 2, y: (tips[2].y + back.y) / 2 };
  g.quadraticCurveTo(m.x + (P1.x - m.x) * 0.3, m.y + (P1.y - m.y) * 0.3, back.x, back.y);
  g.lineTo(P0.x, P0.y);
  g.lineTo(P1.x, P1.y);
  g.closePath();
  const mg = g.createRadialGradient(P2.x, P2.y, 10, P2.x, P2.y, 230);
  mg.addColorStop(0, css(mix(v.accent, v.dark, 0.6), 0.95));
  mg.addColorStop(0.6, css(mix(v.accent, v.mid, 0.35), 0.88));
  mg.addColorStop(1, css(mix(v.accent, [255, 230, 220], 0.25), 0.82));
  g.fillStyle = mg;
  g.fill();
  g.save();
  g.clip();
  // veins, and the light shining through the thin skin
  g.strokeStyle = css(mix(v.accent, v.dark, 0.5), 0.35);
  g.lineWidth = 1.1;
  for (let i = 0; i < 16; i++) {
    const a = Math.PI * (0.95 + rnd() * 0.75);
    let p = { x: P2.x, y: P2.y };
    g.beginPath();
    g.moveTo(p.x, p.y);
    let ang = a;
    for (let k = 0; k < 9; k++) {
      ang += (rnd() - 0.5) * 0.5;
      p = { x: p.x + Math.cos(ang) * 22, y: p.y - Math.sin(ang) * -22 };
      g.lineTo(p.x, p.y);
    }
    g.stroke();
  }
  g.globalCompositeOperation = 'screen';
  const lg = g.createRadialGradient(60, 120, 10, 60, 120, 170);
  lg.addColorStop(0, hexA(v.glow, 0.35));
  lg.addColorStop(1, hexA(v.glow, 0));
  g.fillStyle = lg;
  g.fillRect(0, 0, 300, 280);
  g.restore();
  g.strokeStyle = css(shade(v.accent, 0.35), 0.6);
  g.lineWidth = 1.2;
  g.stroke();
  // bones: arm and three fingers, with a lit top edge
  const bone = (a: Vec2, b: Vec2, w0: number, w1: number) => {
    const n = 10;
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const x = a.x + (b.x - a.x) * t;
      const y = a.y + (b.y - a.y) * t;
      const w = w0 + (w1 - w0) * t;
      const r = g.createRadialGradient(x - w * 0.3, y - w * 0.3, 0, x, y, w);
      r.addColorStop(0, css(mix(v.mid, v.light, 0.5)));
      r.addColorStop(0.7, css(v.mid));
      r.addColorStop(1, css(v.dark));
      g.fillStyle = r;
      g.beginPath();
      g.arc(x, y, w, 0, TAU);
      g.fill();
    }
  };
  for (const tp of tips) bone(P2, tp, 4.5, 1.6);
  bone(P0, P1, 11, 8);
  bone(P1, P2, 8, 5.5);
  // the little thumb claw at the wrist
  g.beginPath();
  g.moveTo(P2.x - 4, P2.y - 2);
  g.quadraticCurveTo(P2.x + 2, P2.y - 22, P2.x + 12, P2.y - 20);
  g.quadraticCurveTo(P2.x + 6, P2.y - 8, P2.x + 5, P2.y + 2);
  g.closePath();
  g.fillStyle = css(v.horn);
  g.fill();
  grain(g, 0.4);
  return c;
}

function paintIris(v: DragonVariant, rnd: () => number) {
  const [c, g] = makeCanvas(128, 128);
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 62);
  r.addColorStop(0, css(mix(v.iris, [255, 255, 255], 0.5)));
  r.addColorStop(0.25, css(v.iris));
  r.addColorStop(0.72, css(shade(v.iris, 0.78)));
  r.addColorStop(0.9, css(shade(v.iris, 0.42)));
  r.addColorStop(1, 'rgba(10,2,4,1)');
  g.fillStyle = r;
  g.beginPath();
  g.arc(64, 64, 62, 0, TAU);
  g.fill();
  // fibres radiating from the pupil
  for (let i = 0; i < 140; i++) {
    const a = rnd() * TAU;
    const r0 = 12 + rnd() * 8;
    const r1 = 40 + rnd() * 20;
    g.strokeStyle = rnd() < 0.5 ? css(mix(v.iris, [255, 255, 255], 0.5), 0.22) : css(shade(v.iris, 0.5), 0.25);
    g.lineWidth = 0.8 + rnd() * 0.8;
    g.beginPath();
    g.moveTo(64 + Math.cos(a) * r0, 64 + Math.sin(a) * r0);
    g.lineTo(64 + Math.cos(a + 0.05) * r1, 64 + Math.sin(a + 0.05) * r1);
    g.stroke();
  }
  grain(g, 0.35);
  return c;
}

function paintBall(v: DragonVariant, skin: Skin, rnd: () => number) {
  const [c, g] = makeCanvas(64, 64);
  g.save();
  g.beginPath();
  g.arc(32, 32, 31, 0, TAU);
  g.fillStyle = css(v.mid);
  g.fill();
  g.clip();
  paintScales(
    g,
    8,
    8,
    (u, vv) => {
      const a = (u * 2 - 1) * (Math.PI / 2);
      const yn = vv * 2 - 1;
      const lat = Math.sqrt(Math.max(0, 1 - yn * yn));
      return { x: 32 + Math.sin(a) * 31 * lat, y: 32 + yn * 31, w: ((31 * lat * Math.cos(a) * Math.PI) / 8) * 1.3 + 0.5, h: 11 * (0.4 + 0.6 * lat), f: Math.cos(a) * lat };
    },
    skin,
    rnd,
  );
  g.restore();
  lightVolume(g, { cx: 32, cy: 32, rx: 31, ry: 31, depth: 0.9, sheen: 0.28 });
  grain(g, 0.4);
  return c;
}

// ------------------------------------------------------------------ drawing (every frame)
export function rimY(egg: EggArt, x: number) {
  const cut = egg.cut;
  const px = x + 160;
  for (let i = 1; i < cut.length; i++) {
    if (cut[i].x >= px) {
      const a = cut[i - 1];
      const b = cut[i];
      return a.y + ((b.y - a.y) * (px - a.x)) / (b.x - a.x || 1) - CY;
    }
  }
  return RIM_Y;
}

function neck(p: DragonPose) {
  return { x: 0, y: NECK_Y + (1 - p.rise) * 235 - p.hop + p.breathe * 1.5 };
}

/** the head's centre and turn, for placing eyes, nostrils and breath */
export function headFrame(p: DragonPose) {
  const n = neck(p);
  const c = { x: p.yaw * 10, y: -92 + p.nod * 8 };
  const cos = Math.cos(p.tilt);
  const sin = Math.sin(p.tilt);
  return {
    center: { x: n.x + c.x * cos - c.y * sin, y: n.y + c.x * sin + c.y * cos },
    /** a point given in head space, in egg space */
    at: (q: Vec2) => {
      const x = c.x + q.x;
      const y = c.y + q.y;
      return { x: n.x + x * cos - y * sin, y: n.y + x * sin + y * cos };
    },
  };
}

/** everything behind the front of the shell: wings, body, head */
export function drawDragonBack(g: CanvasRenderingContext2D, art: DragonArt, p: DragonPose) {
  const n = neck(p);
  g.save();
  // never below the shell (while it is still climbing out)
  g.beginPath();
  g.rect(-400, -700, 800, 700 + RIM_Y + 60);
  g.clip();
  // wings
  const spread = 0.72 * (0.3 + 0.7 * p.wing);
  for (const s of [-1, 1]) {
    g.save();
    g.translate(n.x + s * 46, n.y + 26);
    g.scale(-s, 1);
    g.rotate((1 - p.wing) * 0.55 + p.flap * (0.6 + 0.4 * p.wing) - 0.05);
    g.scale(spread, spread);
    g.drawImage(art.wing, -WING_PIVOT.x, -WING_PIVOT.y);
    g.restore();
  }
  // body, breathing
  g.save();
  g.translate(n.x, n.y + 30);
  g.scale(1 + p.breathe * 0.012, 1 + p.breathe * 0.018);
  g.drawImage(art.body, -120, -60);
  g.restore();
  // the head's shadow on the chest
  g.globalAlpha = 0.7;
  g.drawImage(aoSprite(), n.x - 90, n.y - 10, 180, 70);
  g.globalAlpha = 1;
  // head
  const hf = headFrame(p);
  g.save();
  g.translate(n.x, n.y);
  g.rotate(p.tilt);
  g.translate(p.yaw * 10, -92 + p.nod * 8);
  g.save();
  g.scale(1 - Math.abs(p.yaw) * 0.06, 1);
  g.drawImage(art.head, -160, -175);
  g.restore();
  for (const s of [-1, 1]) drawEye(g, art, s, p);
  drawBrows(g, art.v, p);
  if (p.mouth > 0.02) drawMouth(g, art.v, p);
  g.drawImage(art.snout, p.yaw * 20 - 90, 20 - 18);
  g.restore();
  g.restore();
  return hf;
}

function drawEye(g: CanvasRenderingContext2D, art: DragonArt, s: number, p: DragonPose) {
  const rx = 24;
  const ry = 22;
  g.save();
  g.translate(s * 44 + p.yaw * 12, -2);
  g.rotate(-s * 0.12);
  // a smaller, almond-shaped reptile eye (not a big round cartoon one)
  g.scale(0.78, 0.62);
  g.beginPath();
  g.ellipse(0, 0, rx, ry, 0, 0, TAU);
  g.save();
  g.clip();
  const gx = p.gaze.x * 6;
  const gy = p.gaze.y * 4.5;
  g.drawImage(art.iris, gx - 27, gy - 27, 54, 54);
  // the slit pupil
  const pr = g.createRadialGradient(gx, gy, 0, gx, gy, 18);
  pr.addColorStop(0, '#000000');
  pr.addColorStop(0.8, '#050003');
  pr.addColorStop(1, 'rgba(40,0,10,0.9)');
  g.fillStyle = pr;
  g.beginPath();
  g.ellipse(gx * 1.15, gy * 1.15, 3.8 + p.pupil * 7.5, 17, 0, 0, TAU);
  g.fill();
  // the upper lid's shadow on the eyeball
  const sh = g.createLinearGradient(0, -ry, 0, -ry * 0.2);
  sh.addColorStop(0, 'rgba(0,0,0,0.6)');
  sh.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = sh;
  g.fillRect(-rx, -ry, rx * 2, ry);
  // wet reflections
  g.fillStyle = 'rgba(255,255,255,0.8)';
  g.beginPath();
  g.ellipse(-8, -10, 4.5, 3.2, -0.4, 0, TAU);
  g.fill();
  g.fillStyle = 'rgba(255,255,255,0.6)';
  g.beginPath();
  g.arc(8, 9, 2.2, 0, TAU);
  g.fill();
  g.strokeStyle = 'rgba(255,255,255,0.2)';
  g.lineWidth = 1.5;
  g.beginPath();
  g.ellipse(0, 1, rx - 3, ry - 3, 0, Math.PI * 0.2, Math.PI * 0.8);
  g.stroke();
  // eyelids
  if (p.blink > 0.01) {
    const edge = -ry - 2 + (ry * 2 + 4) * p.blink;
    const lg = g.createLinearGradient(0, -ry, 0, edge);
    lg.addColorStop(0, css(art.v.dark));
    lg.addColorStop(1, css(mix(art.v.mid, art.v.light, 0.15)));
    g.fillStyle = lg;
    g.beginPath();
    g.moveTo(-rx - 2, -ry - 2);
    g.lineTo(rx + 2, -ry - 2);
    g.lineTo(rx + 2, edge - 4);
    g.quadraticCurveTo(0, edge + 6, -rx - 2, edge - 4);
    g.closePath();
    g.fill();
    g.strokeStyle = 'rgba(15,4,10,0.8)';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(-rx - 2, edge - 4);
    g.quadraticCurveTo(0, edge + 6, rx + 2, edge - 4);
    g.stroke();
  }
  g.restore();
  g.strokeStyle = 'rgba(14,4,10,0.85)';
  g.lineWidth = 3;
  g.beginPath();
  g.ellipse(0, 0, rx, ry, 0, 0, TAU);
  g.stroke();
  g.restore();
}

function drawBrows(g: CanvasRenderingContext2D, v: DragonVariant, p: DragonPose) {
  g.lineCap = 'round';
  for (const s of [-1, 1]) {
    const x = s * 44 + p.yaw * 11;
    g.beginPath();
    g.ellipse(x, -2, 34, 30, 0, s < 0 ? Math.PI * 1.08 : Math.PI * 1.32, s < 0 ? Math.PI * 1.68 : Math.PI * 1.92);
    g.strokeStyle = css(shade(v.mid, 0.55));
    g.lineWidth = 8;
    g.stroke();
    g.beginPath();
    g.ellipse(x, -4, 34, 30, 0, s < 0 ? Math.PI * 1.1 : Math.PI * 1.34, s < 0 ? Math.PI * 1.66 : Math.PI * 1.9);
    g.strokeStyle = css(v.light, 0.35);
    g.lineWidth = 2.5;
    g.stroke();
  }
}

function drawMouth(g: CanvasRenderingContext2D, v: DragonVariant, p: DragonPose) {
  const m = p.mouth;
  const x = p.yaw * 18;
  g.save();
  g.beginPath();
  g.ellipse(x, 98 + 6 * m, 32, 6 + 18 * m, 0, 0, TAU);
  const mg = g.createRadialGradient(x, 96, 2, x, 98 + 6 * m, 34);
  mg.addColorStop(0, '#5a0f1c');
  mg.addColorStop(1, '#16040a');
  g.fillStyle = mg;
  g.fill();
  g.clip();
  // the tongue
  g.fillStyle = '#d65a78';
  g.beginPath();
  g.ellipse(x, 104 + 16 * m, 18, 9 * m + 3, 0, 0, TAU);
  g.fill();
  g.restore();
  // two tiny fangs
  g.fillStyle = css(v.horn);
  for (const s of [-1, 1]) {
    g.beginPath();
    g.moveTo(x + s * 18, 92);
    g.lineTo(x + s * 13, 92);
    g.lineTo(x + s * 16, 92 + 7 * m);
    g.closePath();
    g.fill();
  }
}

/** what reaches over the front of the shell: arms with claws gripping the rim, and the tail */
export function drawDragonFront(g: CanvasRenderingContext2D, art: DragonArt, egg: EggArt, p: DragonPose) {
  if (p.rise < 0.8) return;
  const a = Math.min(1, (p.rise - 0.8) / 0.2);
  const n = neck(p);
  g.save();
  g.globalAlpha = a;
  // tail: out over the rim on the right and down the shell
  const sw = p.tailSway;
  const P = [
    { x: 64, y: RIM_Y + 4 },
    { x: 150, y: RIM_Y - 10 },
    { x: 172 + sw * 12, y: 70 },
    { x: 116 + sw * 22, y: 126 },
  ];
  const N = 26;
  const pts: { x: number; y: number; r: number }[] = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const u = 1 - t;
    pts.push({
      x: u * u * u * P[0].x + 3 * u * u * t * P[1].x + 3 * u * t * t * P[2].x + t * t * t * P[3].x,
      y: u * u * u * P[0].y + 3 * u * u * t * P[1].y + 3 * u * t * t * P[2].y + t * t * t * P[3].y,
      r: 19 * (1 - t) + 5 * t,
    });
  }
  // the spade at the tip
  const e = pts[N];
  const d = pts[N - 2];
  const ang = Math.atan2(e.y - d.y, e.x - d.x);
  g.save();
  g.translate(e.x, e.y);
  g.rotate(ang);
  g.beginPath();
  g.moveTo(-4, 0);
  g.quadraticCurveTo(6, -16, 26, 0);
  g.quadraticCurveTo(6, 16, -4, 0);
  const sg = g.createLinearGradient(0, -14, 0, 14);
  sg.addColorStop(0, css(mix(art.v.accent, [255, 255, 255], 0.2)));
  sg.addColorStop(1, css(shade(art.v.accent, 0.5)));
  g.fillStyle = sg;
  g.fill();
  g.restore();
  for (let i = N; i >= 0; i--) {
    const q = pts[i];
    g.drawImage(art.ball, q.x - q.r, q.y - q.r, q.r * 2, q.r * 2);
  }
  // arms
  for (const s of [-1, 1]) {
    const sh = { x: n.x + s * 58, y: n.y + 34 };
    const hand = { x: s * 50, y: rimY(egg, s * 50) - 2 };
    const el = { x: (sh.x + hand.x) / 2 + s * 22, y: (sh.y + hand.y) / 2 };
    const seg = (a: Vec2, b: Vec2, r0: number, r1: number) => {
      for (let i = 0; i <= 6; i++) {
        const t = i / 6;
        const r = r0 + (r1 - r0) * t;
        g.drawImage(art.ball, a.x + (b.x - a.x) * t - r, a.y + (b.y - a.y) * t - r, r * 2, r * 2);
      }
    };
    seg(sh, el, 15, 13);
    seg(el, hand, 13, 10);
    // three fingers over the rim, with claws
    g.drawImage(aoSprite(), hand.x - 22, hand.y + 2, 44, 20);
    for (const k of [-1, 0, 1]) {
      const b = { x: hand.x + k * 8, y: hand.y };
      const tip = { x: b.x + k * 3, y: b.y + 11 };
      g.drawImage(art.ball, b.x - 6, b.y - 6, 12, 12);
      g.drawImage(art.ball, tip.x - 5, tip.y - 7, 10, 10);
      g.beginPath();
      g.moveTo(tip.x - 3, tip.y);
      g.quadraticCurveTo(tip.x - 1, tip.y + 9, tip.x + 1.5, tip.y + 10);
      g.quadraticCurveTo(tip.x + 2, tip.y + 4, tip.x + 3, tip.y);
      g.closePath();
      g.fillStyle = css(art.v.horn);
      g.fill();
    }
  }
  g.restore();
}

/** the inside of the open shell, behind the dragon (egg space) */
export function drawShellInside(g: CanvasRenderingContext2D, egg: EggArt) {
  g.drawImage(egg.inner, -160, RIM_Y - 40);
}

