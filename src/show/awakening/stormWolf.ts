/**
 * THE STORM WOLF: a giant wolf made of thundercloud, outlined in living
 * lightning, with glowing eyes. Painted procedurally each frame (no images):
 * the body is one silhouette (torso, neck, head, four jointed legs, a bushy
 * tail) filled with dark storm cloud, crackling with electric veins inside,
 * its edges traced by flickering arcs. It gallops, leaps and howls.
 *
 * Local frame: the wolf faces +x, origin at the middle of its body, units of
 * S (the body is about 1.1 S from nose to rump; the tail adds 0.4 S).
 */
import { lightningTree, strokeArc } from '../../effects/elementFx';
import { glowSprite } from '../../effects/sprites';
import { clamp, lerp, type Vec2 } from '../../core/math';

export interface WolfPose {
  /** the gallop cycle (radians) */
  gait: number;
  /** 0 standing … 1 full gallop */
  run: number;
  /** 0 … 1 stretched mid-leap (front legs reaching, hind legs pushing back) */
  leap: number;
  /** 0 … 1 head thrown back, jaw open */
  howl: number;
  /** seconds (for the crackle and the tail) */
  t: number;
  /** 0 … 1 extra light (just out of the portal, or mid-howl) */
  glow: number;
  alpha: number;
}

const TAU = Math.PI * 2;

/** a tapered limb segment (A→B, widths wa→wb) as a closed polygon with round ends */
type Parts = Path2D[];
function limb(p: Parts, a: Vec2, b: Vec2, wa: number, wb: number) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const l = Math.hypot(dx, dy) || 1;
  const nx = -dy / l;
  const ny = dx / l;
  const sub = new Path2D();
  sub.moveTo(a.x + nx * wa, a.y + ny * wa);
  sub.lineTo(b.x + nx * wb, b.y + ny * wb);
  // round ends that bulge OUT of the segment (anticlockwise from one side to the other)
  sub.arc(b.x, b.y, wb, Math.atan2(ny, nx), Math.atan2(ny, nx) + Math.PI, true);
  sub.lineTo(a.x - nx * wa, a.y - ny * wa);
  sub.arc(a.x, a.y, wa, Math.atan2(-ny, -nx), Math.atan2(-ny, -nx) + Math.PI, true);
  sub.closePath();
  p.push(sub);
}

const rot = (p: Vec2, o: Vec2, a: number): Vec2 => {
  const c = Math.cos(a);
  const s = Math.sin(a);
  const x = p.x - o.x;
  const y = p.y - o.y;
  return { x: o.x + x * c - y * s, y: o.y + x * s + y * c };
};

/** one leg: thigh + shin + paw; angles from straight down, + = forward */
function leg(p: Parts, hip: Vec2, a1: number, a2: number, S: number, thick: number) {
  const l1 = 0.2 * S;
  const l2 = 0.21 * S;
  const knee = { x: hip.x + Math.sin(a1) * l1, y: hip.y + Math.cos(a1) * l1 };
  const foot = { x: knee.x + Math.sin(a2) * l2, y: knee.y + Math.cos(a2) * l2 };
  limb(p, hip, knee, thick * S, thick * 0.55 * S);
  limb(p, knee, foot, thick * 0.55 * S, thick * 0.42 * S);
  // the paw
  const paw = new Path2D();
  paw.ellipse(foot.x + 0.025 * S, foot.y, 0.045 * S, 0.022 * S, 0, 0, TAU);
  p.push(paw);
  return { knee, foot };
}

/** the gait angles of one leg (front legs fold their wrists back, hind legs their hocks) */
function legAngles(pose: WolfPose, front: boolean, offset: number) {
  const ph = pose.gait + (front ? 0 : Math.PI) + offset;
  const swing = Math.sin(ph) * 0.75 * pose.run;
  const bend = (0.15 + 0.75 * Math.max(0, Math.sin(ph + 1.2))) * pose.run;
  let a1 = (front ? 0.08 : -0.12) + swing;
  let a2 = front ? a1 - bend : a1 + bend * 0.8 - 0.25 * pose.run;
  // mid-leap: front legs reach forward, hind legs push out behind
  a1 = lerp(a1, front ? 1.15 + offset * 0.4 : -1.05 - offset * 0.4, pose.leap);
  a2 = lerp(a2, front ? 1.35 : -1.3, pose.leap);
  return [a1, a2] as const;
}

export function drawStormWolf(g: CanvasRenderingContext2D, S: number, pose: WolfPose) {
  if (pose.alpha <= 0.01) return;
  const t = pose.t;
  const bob = -0.035 * Math.sin(pose.gait * 2) * pose.run * S;
  const pitch = 0.07 * Math.sin(pose.gait) * pose.run - 0.12 * pose.leap + 0.1 * pose.howl;

  const hip = { x: -0.3 * S, y: 0.0 };
  const shoulder = { x: 0.2 * S, y: -0.02 * S };
  const neckJ = { x: 0.3 * S, y: -0.12 * S };
  const headAng = -0.12 + 0.05 * Math.sin(pose.gait * 2) * pose.run - 1.0 * pose.howl + 0.15 * pose.leap;

  const far: Parts = [];
  const body: Parts = [];
  // far legs (drawn darker, behind)
  {
    const [f1, f2] = legAngles(pose, true, 0.55);
    leg(far, { x: shoulder.x - 0.02 * S, y: shoulder.y + 0.03 * S }, f1, f2, S, 0.06);
    const [h1, h2] = legAngles(pose, false, 0.55);
    leg(far, { x: hip.x + 0.02 * S, y: hip.y + 0.02 * S }, h1, h2, S, 0.078);
  }
  // torso: deep chest, tucked waist, strong haunches
  const torso = new Path2D();
  torso.moveTo(-0.42 * S, -0.04 * S);
  torso.bezierCurveTo(-0.38 * S, -0.17 * S, -0.1 * S, -0.15 * S, 0.12 * S, -0.17 * S);
  torso.bezierCurveTo(0.26 * S, -0.2 * S, 0.33 * S, -0.1 * S, 0.3 * S, 0.0);
  torso.bezierCurveTo(0.28 * S, 0.1 * S, 0.18 * S, 0.15 * S, 0.08 * S, 0.12 * S);
  torso.bezierCurveTo(-0.04 * S, 0.09 * S, -0.12 * S, 0.06 * S, -0.22 * S, 0.08 * S);
  torso.bezierCurveTo(-0.34 * S, 0.1 * S, -0.44 * S, 0.06 * S, -0.42 * S, -0.04 * S);
  torso.closePath();
  body.push(torso);
  // the ruff: a jagged mane of fur over the neck and shoulders
  const mane = new Path2D();
  mane.moveTo(0.05 * S, -0.15 * S);
  for (let i = 0; i <= 7; i++) {
    const u = i / 7;
    const base = { x: lerp(0.05, 0.36, u) * S, y: lerp(-0.15, -0.14, u) * S };
    const tip = rot({ x: base.x - 0.05 * S, y: base.y - (0.07 + 0.03 * Math.sin(i * 2.3 + t * 9)) * S }, base, -0.3);
    mane.lineTo(tip.x, tip.y);
    mane.lineTo(lerp(0.05, 0.36, u + 0.07) * S, lerp(-0.15, -0.14, u) * S + 0.02 * S);
  }
  mane.lineTo(0.38 * S, 0.02 * S);
  mane.lineTo(0.12 * S, 0.0);
  mane.closePath();
  body.push(mane);
  // neck
  limb(body, { x: 0.18 * S, y: -0.05 * S }, neckJ, 0.11 * S, 0.075 * S);
  // head: skull, long muzzle, ears; the jaw opens to howl
  const head: Parts = [];
  const H = (x: number, y: number) => rot({ x: neckJ.x + x * S, y: neckJ.y + y * S }, neckJ, headAng);
  const poly = (pts: [number, number][]) => {
    const sp = new Path2D();
    pts.forEach(([x, y], i) => {
      const q = H(x, y);
      if (i) sp.lineTo(q.x, q.y);
      else sp.moveTo(q.x, q.y);
    });
    sp.closePath();
    head.push(sp);
  };
  {
    const c = H(0.1, -0.02);
    const sk = new Path2D();
    sk.ellipse(c.x, c.y, 0.1 * S, 0.075 * S, headAng, 0, TAU);
    head.push(sk);
  }
  poly([
    [0.15, -0.065],
    [0.31, -0.03],
    [0.335, -0.005],
    [0.31, 0.012],
    [0.16, 0.03],
  ]);
  // the lower jaw, hinged under the eye
  const jaw = 0.42 * pose.howl;
  const J = (x: number, y: number) => rot(H(x, y), H(0.14, 0.02), jaw);
  {
    const sp = new Path2D();
    [J(0.14, 0.015), J(0.3, 0.018), J(0.29, 0.04), J(0.13, 0.055)].forEach((q, i) => (i ? sp.lineTo(q.x, q.y) : sp.moveTo(q.x, q.y)));
    sp.closePath();
    head.push(sp);
  }
  // ears, swept back when running
  const earBack = 0.25 * pose.run + 0.3 * pose.leap;
  for (const dx of [0, -0.045]) {
    const base = H(0.05 + dx, -0.07);
    const tip = rot(H(0.06 + dx, -0.2), base, -earBack);
    const b2 = H(0.12 + dx, -0.075);
    const sp = new Path2D();
    sp.moveTo(base.x, base.y);
    sp.lineTo(tip.x, tip.y);
    sp.lineTo(b2.x, b2.y);
    sp.closePath();
    head.push(sp);
  }
  body.push(...head);
  // near legs
  const [f1, f2] = legAngles(pose, true, 0);
  const fl = leg(body, shoulder, f1, f2, S, 0.066);
  const [h1, h2] = legAngles(pose, false, 0);
  const hl = leg(body, hip, h1, h2, S, 0.088);
  // the tail: a bushy plume, streaming behind
  const tail: Parts = [];
  const tailPts: Vec2[] = [];
  for (let i = 0; i <= 10; i++) {
    const u = i / 10;
    const wave = Math.sin(t * 7 - u * 3.2) * 0.05 * u + 0.08 * u * u * (pose.howl - 0.5 * pose.run);
    tailPts.push({ x: (-0.4 - 0.42 * u) * S, y: (-0.05 - 0.06 * u + wave) * S });
  }
  for (let i = 1; i < tailPts.length; i++) {
    const u = i / tailPts.length;
    limb(tail, tailPts[i - 1], tailPts[i], (0.05 + 0.03 * Math.sin(u * Math.PI)) * S, (0.05 + 0.03 * Math.sin(((i + 1) / tailPts.length) * Math.PI)) * S * (1 - 0.35 * u));
  }
  body.push(...tail);

  // ---- paint the silhouette offscreen once, then use it for the rim and the body
  const W = Math.ceil(S * 2.3);
  const Hh = Math.ceil(S * 1.5);
  const ox = S * 1.05;
  const oy = S * 0.7;
  const body2 = surface('wolf-body', W, Hh);
  const rim = surface('wolf-rim', W, Hh);
  const b = body2.getContext('2d')!;
  b.setTransform(1, 0, 0, 1, 0, 0);
  b.clearRect(0, 0, body2.width, body2.height);
  b.translate(ox, oy);
  b.fillStyle = '#121a40';
  for (const q of far) b.fill(q);
  const fill = b.createLinearGradient(0, -0.25 * S, 0, 0.35 * S);
  fill.addColorStop(0, '#2f3d7e');
  fill.addColorStop(0.5, '#19214d');
  fill.addColorStop(1, '#0b0f28');
  b.fillStyle = fill;
  for (const q of body) b.fill(q);
  // inside the cloud: drifting light (only where the body is painted)
  b.save();
  b.globalCompositeOperation = 'source-atop';
  const glowS = glowSprite('#5f8cff');
  for (let i = 0; i < 6; i++) {
    const x = (-0.45 + ((i * 0.19 + t * 0.15) % 1) * 0.95) * S;
    const y = (-0.05 + 0.06 * Math.sin(t * 1.3 + i * 2)) * S;
    const r = (0.16 + 0.05 * Math.sin(i * 3.1)) * S;
    b.globalAlpha = 0.25 + 0.25 * pose.glow;
    b.drawImage(glowS, x - r, y - r, r * 2, r * 2);
  }
  b.restore();
  // the rim: the same silhouette, as solid electric blue
  const r = rim.getContext('2d')!;
  r.setTransform(1, 0, 0, 1, 0, 0);
  r.globalCompositeOperation = 'source-over';
  r.clearRect(0, 0, rim.width, rim.height);
  r.drawImage(body2, 0, 0);
  r.globalCompositeOperation = 'source-in';
  r.fillStyle = '#9cc8ff';
  r.fillRect(0, 0, rim.width, rim.height);

  g.save();
  g.globalAlpha = pose.alpha;
  g.translate(0, bob);
  g.rotate(pitch);
  // a soft glow all round the outline, then a crisp flickering edge
  // (the silhouette drawn a little offset in every direction, behind the body)
  g.globalCompositeOperation = 'lighter';
  const soft = S * 0.022;
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU;
    g.globalAlpha = 0.22 * pose.alpha;
    g.drawImage(rim, -ox + Math.cos(a) * soft, -oy + Math.sin(a) * soft);
  }
  const crisp = Math.max(1.2, S * 0.006);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + Math.random() * 0.6;
    g.globalAlpha = (0.6 + 0.4 * pose.glow) * pose.alpha;
    g.drawImage(rim, -ox + Math.cos(a) * crisp * (0.7 + Math.random() * 0.6), -oy + Math.sin(a) * crisp * (0.7 + Math.random() * 0.6));
  }
  g.globalCompositeOperation = 'source-over';
  g.globalAlpha = pose.alpha;
  g.drawImage(body2, -ox, -oy);
  // lightning veins along the spine and legs
  const veinA = 0.45 + 0.45 * pose.glow;
  const vein = (a: Vec2, b2: Vec2, rough: number) => strokeArc(g, lightningTree(a, b2, rough, 1, Math.random, 4)[0], S * 0.005, '#bfe1ff', veinA * pose.alpha);
  vein({ x: -0.38 * S, y: -0.07 * S }, { x: 0.25 * S, y: -0.1 * S }, S * 0.04);
  // ---- eyes: two cold-white sparks
  const eye = H(0.17, -0.04);
  const er = S * (0.05 + 0.03 * pose.glow + 0.02 * pose.howl);
  g.globalCompositeOperation = 'lighter';
  g.drawImage(glowSprite('#e8f6ff'), eye.x - er, eye.y - er, er * 2, er * 2);
  g.fillStyle = '#ffffff';
  g.beginPath();
  g.ellipse(eye.x, eye.y, S * 0.014, S * 0.008, headAng - 0.2, 0, TAU);
  g.fill();
  // ---- arcs jumping off the body now and then (more when it howls)
  const arcs = Math.random() < 0.5 + 0.5 * pose.glow ? 1 + Math.round(2 * pose.howl) : 0;
  for (let i = 0; i < arcs; i++) {
    const src = [fl.foot, hl.foot, eye, { x: 0.1 * S, y: -0.17 * S }, tailPts[tailPts.length - 1]][Math.floor(Math.random() * 5)];
    const ang = Math.random() * TAU;
    const len = S * (0.12 + 0.2 * Math.random());
    strokeArc(g, lightningTree(src, { x: src.x + Math.cos(ang) * len, y: src.y + Math.sin(ang) * len }, len * 0.3, 1, Math.random, 3)[0], S * 0.004, '#e6f4ff', 0.9 * pose.alpha);
  }
  g.restore();
}

const surfaces = new Map<string, HTMLCanvasElement>();
/** a reusable offscreen canvas, at least w × h */
function surface(key: string, w: number, h: number) {
  let c = surfaces.get(key);
  if (!c) {
    c = document.createElement('canvas');
    surfaces.set(key, c);
  }
  if (c.width < w || c.height < h || c.width > w * 1.5 || c.height > h * 1.5) {
    c.width = w;
    c.height = h;
  }
  return c;
}

/** where the wolf's nose is, for the howl's sound waves (local units of S) */
export function wolfMouth(S: number, howl: number): Vec2 {
  const neckJ = { x: 0.3 * S, y: -0.12 * S };
  return rot({ x: neckJ.x + 0.33 * S, y: neckJ.y }, neckJ, -0.12 - 1.0 * clamp(howl));
}
