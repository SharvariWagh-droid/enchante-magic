/**
 * How an Eastern dragon flies: its head draws a path through the air and the
 * whole body follows that path, every part passing exactly where the head has
 * been (a serpent's "follow the leader"), with a living ripple running down it.
 *
 * - Trail: the head's recent positions (newest first), resampled by arc length,
 *   so any point of the body is "d metres behind the head".
 * - SerpentFlight: the choreography of the head: rising out of the ground in a
 *   spiral, a display (rearing to breathe fire at the sky), then a slow,
 *   majestic figure-eight across the sky in front of you, swooping close every
 *   other lap to look you in the eye and roar.
 * - aimChain: poses a chain of bones so each joint lands on its point.
 *
 * All positions are in the dragon's own (unscaled) body space.
 */
import * as THREE from 'three';

export class Trail {
  /** newest first */
  private pts: THREE.Vector3[] = [];
  private pool: THREE.Vector3[] = [];
  constructor(
    private spacing = 0.035,
    private keep = 9,
  ) {}

  /** a straight trail behind the head (`back` = the direction from the head toward the tail) */
  reset(head: THREE.Vector3, back: THREE.Vector3) {
    this.pool.push(...this.pts);
    this.pts = [];
    const n = Math.ceil(this.keep / this.spacing) + 2;
    for (let i = 0; i < n; i++) this.pts.push(this.take().copy(head).addScaledVector(back, i * this.spacing));
  }

  get empty() {
    return this.pts.length === 0;
  }

  push(head: THREE.Vector3) {
    if (!this.pts.length) {
      this.reset(head, new THREE.Vector3(0, -1, 0));
      return;
    }
    const first = this.pts[0];
    const d = first.distanceTo(head);
    if (d < this.spacing) {
      // the newest point slides with the head until it has moved a full step
      if (this.pts.length > 1 && this.pts[1].distanceTo(head) < this.spacing * 1.5) first.copy(head);
      else this.pts.unshift(this.take().copy(head));
    } else {
      // fill in evenly (a fast head must not leave gaps)
      const steps = Math.min(64, Math.floor(d / this.spacing));
      for (let i = 1; i <= steps; i++) this.pts.unshift(this.take().lerpVectors(first, head, i / steps));
    }
    // drop what lies beyond the tail
    let len = 0;
    for (let i = 1; i < this.pts.length; i++) {
      len += this.pts[i].distanceTo(this.pts[i - 1]);
      if (len > this.keep) {
        this.pool.push(...this.pts.splice(i + 1));
        break;
      }
    }
  }

  /** points at increasing arc distances `ds` (sorted) behind the head, written into `out` */
  sample(ds: number[], out: THREE.Vector3[]) {
    const p = this.pts;
    let i = 0;
    let acc = 0;
    for (let k = 0; k < ds.length; k++) {
      const d = ds[k];
      while (i < p.length - 1) {
        const seg = p[i].distanceTo(p[i + 1]);
        if (acc + seg >= d) {
          const f = seg > 1e-6 ? (d - acc) / seg : 0;
          out[k].lerpVectors(p[i], p[i + 1], f);
          break;
        }
        acc += seg;
        i++;
      }
      if (i >= p.length - 1) {
        // past the end: carry on in a straight line
        const a = p[Math.max(0, p.length - 2)];
        const b = p[p.length - 1];
        const dir = new THREE.Vector3().subVectors(b, a);
        const l = dir.length();
        out[k].copy(b).addScaledVector(l > 1e-6 ? dir.divideScalar(l) : dir.set(0, -1, 0), d - acc);
      }
    }
  }

  private take() {
    return this.pool.pop() ?? new THREE.Vector3();
  }
}

/** what the head is doing at a moment of the choreography */
export interface FlightBeat {
  /** where the head is (body space) */
  lead: THREE.Vector3;
  /** 0 … 1: the head turns to look at you */
  lookYou: number;
  /** 0 … 1: rearing back, head lifted to the sky */
  rear: number;
  /** 0 … 1: jaws open (roar) */
  roar: number;
  /** 0 … 1: breathing its element */
  breath: number;
  /** a roar's first instant (for sound, light and the camera) */
  roarStart: boolean;
}

export interface FlightStage {
  /** the camera (body space) */
  eye: THREE.Vector3;
  /** where it rises from (body space, on the ground) */
  from: THREE.Vector3;
  /** centre of the figure-eight (body space) */
  centre: THREE.Vector3;
  /** half-width (left–right) and half-depth of the figure-eight, and its height swing */
  rx: number;
  rz: number;
  ry: number;
  /** flying speed (body units / s) */
  speed: number;
  /** how high the emergence spiral climbs (body units) */
  rise: number;
  /** how close to the camera its swoop comes (body units; default 4.2) */
  near?: number;
}

const sm = (x: number) => {
  const t = Math.min(1, Math.max(0, x));
  return t * t * (3 - 2 * t);
};

/**
 * The head's flight, timed from the start of its emergence (e, s):
 *   0–3.2    rises out of the ground in a slow spiral
 *   3.2–7.2  rears: its head lifts to the sky; 4.9–6.8 breathes a column of its element
 *   7.2–     flies a figure-eight across the sky in front of you (crossing high
 *            and low, so it never meets itself); on the first lap (and every second
 *            one after) it swoops in, slows, turns its head to look at you and roars
 * and, once told to leave (`leave(e)`), climbs away into the sky, gathering speed.
 */
export class SerpentFlight {
  private u = 0;
  private lastE = -1;
  private roared = -1;
  private beat: FlightBeat = { lead: new THREE.Vector3(), lookYou: 0, rear: 0, roar: 0, breath: 0, roarStart: false };
  private p = new THREE.Vector3();
  private q = new THREE.Vector3();
  private cruiseStart = new THREE.Vector3();
  /** the departure: when it began (e) and where the head was */
  private leaveE = -1;
  private leaveFrom = new THREE.Vector3();
  private leaveDir = new THREE.Vector3();

  constructor(private stage: FlightStage) {}

  /** from moment `e` on, the head climbs away into the sky (once; a new flight forgets it) */
  leave(e: number) {
    if (this.leaveE >= 0) return;
    this.leaveE = e;
    this.leaveFrom.copy(this.beat.lead);
    // up, and away from you (never toward the camera)
    this.leaveDir.subVectors(this.beat.lead, this.stage.eye).setY(0);
    if (this.leaveDir.lengthSq() < 1e-6) this.leaveDir.set(0, 0, -1);
    this.leaveDir.normalize().add(this.q.set(0, 0.7, 0)).normalize();
  }

  /** seconds since it began to leave (-1: it has not) */
  leftFor(e: number) {
    return this.leaveE < 0 ? -1 : Math.max(0, e - this.leaveE);
  }

  /** the figure-eight (lemniscate of Gerono), crossing high one way and low the other */
  private loop(u: number, out: THREE.Vector3) {
    const s = this.stage;
    return out.set(s.centre.x + s.rx * Math.sin(u), s.centre.y + s.ry * Math.cos(u) + 0.35 * Math.sin(u * 3), s.centre.z + s.rz * Math.sin(u) * Math.cos(u));
  }

  /** a point on the emergence spiral (k: 0 … 1) */
  private spiral(k: number, out: THREE.Vector3) {
    const s = this.stage;
    const r = 0.55 * Math.sin(k * Math.PI);
    const a = k * Math.PI * 2.2;
    return out.set(s.from.x + Math.cos(a) * r, s.from.y - 1.2 + (s.rise + 1.2) * sm(k * 1.05), s.from.z + Math.sin(a) * r);
  }

  step(e: number, dt: number): FlightBeat {
    const b = this.beat;
    const s = this.stage;
    b.roarStart = false;
    if (e < this.lastE - 0.5) {
      this.u = 0;
      this.roared = -1;
      this.leaveE = -1;
    }
    this.lastE = e;
    b.lookYou = 0;
    b.rear = 0;
    b.roar = 0;
    b.breath = 0;
    if (this.leaveE >= 0) {
      // the departure: it climbs away, slowly at first, then faster and faster
      const t = Math.max(0, e - this.leaveE);
      const d = s.speed * (0.6 * t + 0.9 * t * t);
      b.lead.copy(this.leaveFrom).addScaledVector(this.leaveDir, d);
      b.lookYou = Math.max(0, 0.6 - t) / 0.6;
      return b;
    }
    if (e < 3.2) {
      this.spiral(e / 3.2, b.lead);
      this.u = 0;
      return b;
    }
    const top = this.spiral(1, this.p);
    if (e < 7.2) {
      // the display: the head rears back and up above where it rose, and breathes at the sky
      const k = sm((e - 3.2) / 1.6);
      const toEye = this.q.subVectors(s.eye, top).setY(0).normalize();
      b.lead.copy(top).addScaledVector(toEye, 0.6 * k).add(this.q.set(0, 0.5 * k + 0.08 * Math.sin(e * 2), 0));
      b.rear = sm((e - 3.4) / 1.0) * (1 - sm((e - 6.6) / 0.6));
      b.breath = e > 4.9 && e < 6.8 ? 1 : 0;
      b.roar = Math.max(b.breath, sm((e - 4.3) / 0.4) * (1 - sm((e - 4.9) / 0.2)) * 0.7);
      if (this.roared < 0 && e > 4.4) {
        this.roared = e;
        b.roarStart = true;
      }
      this.cruiseStart.copy(b.lead);
      return b;
    }
    // ---- the cruise: speed along the curve is constant in space (du from its length)
    const lap = Math.floor(this.u / (Math.PI * 2));
    const lu = this.u - lap * Math.PI * 2;
    // the first lap and every second one after, the swoop: through the near half it
    // comes in close and slow (the first lap's, so it comes to you before it leaves)
    const swoop = lap % 2 === 0 ? Math.exp(-(((lu - Math.PI * 0.5) / 0.6) ** 2)) : 0;
    const speed = s.speed * (1 - 0.55 * swoop);
    const a = this.loop(this.u, this.p);
    const n = this.loop(this.u + 0.01, this.q);
    const du = (speed * dt) / Math.max(1e-4, a.distanceTo(n) / 0.01);
    this.u += Math.min(0.2, du);
    this.loop(this.u, b.lead);
    // swooping in toward you (and a little lower), never closer than ~4 body units
    if (swoop > 0.001) {
      const toEye = this.q.subVectors(s.eye, b.lead);
      const dist = toEye.length();
      const pull = Math.max(0, dist - (s.near ?? 4.2)) * 0.6 * swoop;
      b.lead.addScaledVector(toEye.normalize(), pull);
      b.lead.y -= 0.4 * swoop;
    }
    // the first second of the cruise eases out of the display pose
    const ease = sm((e - 7.2) / 2.2);
    if (ease < 1) b.lead.lerpVectors(this.cruiseStart, b.lead, ease);
    b.lookYou = sm((swoop - 0.25) / 0.4);
    b.roar = sm((swoop - 0.6) / 0.25);
    if (b.roar > 0.5 && this.roared !== lap) {
      this.roared = lap;
      b.roarStart = true;
    }
    return b;
  }
}

const _qa = new THREE.Quaternion();
const _qp = new THREE.Quaternion();
const _v = new THREE.Vector3();
const _w = new THREE.Vector3();

/**
 * Poses a chain of bones (parent → child order, all with identity rest rotation)
 * so that each bone's child lands on its target point. bones[0] is placed by the
 * caller: its body-space orientation in world[0] and position in pos[0]. The
 * rest of `world` and `pos` are filled in. `restDir[i]` is the direction from
 * bone i to bone i+1 in the rest pose (bone i's frame).
 */
export function aimChain(bones: THREE.Bone[], targets: THREE.Vector3[], restDir: THREE.Vector3[], world: THREE.Quaternion[], pos: THREE.Vector3[]) {
  for (let i = 1; i < bones.length; i++) {
    // this joint is where its parent puts it
    pos[i].copy(pos[i - 1]).addScaledVector(_v.copy(restDir[i - 1]).applyQuaternion(world[i - 1]), bones[i].position.length());
    world[i].copy(world[i - 1]);
    if (i < bones.length - 1) {
      // turn (by the smallest rotation, so the body never twists) toward the next target
      _v.copy(restDir[i]).applyQuaternion(world[i]);
      _w.subVectors(targets[i + 1], pos[i]);
      const len = _w.length();
      if (len > 1e-6) {
        _qa.setFromUnitVectors(_v, _w.divideScalar(len));
        world[i].premultiply(_qa);
      }
    }
    _qp.copy(world[i - 1]).invert();
    bones[i].quaternion.copy(_qp).multiply(world[i]);
  }
}
