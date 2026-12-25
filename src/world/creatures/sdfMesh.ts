/**
 * Organic creature bodies from signed distance fields.
 *
 * A body is described as anatomical primitives (oriented ellipsoids for muscle
 * masses, round cones for limbs and neck, spheres for joints, carved hollows for
 * eye sockets and nostrils), blended with smooth unions. The field is meshed ONCE
 * at load with Surface Nets (one smooth, seamless, watertight surface: no seams
 * between neck and shoulder, leg and body), every vertex is projected back onto
 * the exact surface, its normal taken from the field's gradient, its ambient
 * occlusion baked from the field, and it is skinned to the skeleton by how close it
 * is to each primitive (each primitive belongs to one bone): joints bend smoothly.
 *
 * Meshing is chunked (yields to the browser between slabs), so building a creature
 * never freezes hand tracking.
 */
import { bakedGet } from './bakedBodies';

export type V3 = [number, number, number];

export interface Prim {
  /** 'rc' round cone a→b with radii r→r2; 'el' oriented ellipsoid at a with radii rad and basis; 'sub' carved hollow (sphere) */
  kind: 'rc' | 'el' | 'sub';
  a: V3;
  b?: V3;
  r: number;
  r2?: number;
  /** ellipsoid half-sizes along its own axes */
  rad?: V3;
  /** ellipsoid axes (unit, orthogonal): x, y, z in body space */
  basis?: [V3, V3, V3];
  /** smooth-union blend (metres) */
  k: number;
  bone: number;
  /** material channel: 0 coat, 1 hoof, 2 muzzle skin, 3 inner ear */
  mat: number;
  /** weight falloff for skinning (metres) */
  soft?: number;
  /** breathing mask (ribcage) */
  breath?: number;
}

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = (a: V3) => Math.sqrt(dot(a, a));
export const norm = (a: V3): V3 => {
  const l = len(a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** an orthonormal basis whose z axis points along `dir` (roll from `up`) */
export function basisAlong(dir: V3, up: V3 = [0, 1, 0]): [V3, V3, V3] {
  const z = norm(dir);
  let x = cross(up, z);
  if (len(x) < 1e-4) x = cross([1, 0, 0], z);
  x = norm(x);
  const y = cross(z, x);
  return [x, y, z];
}

interface Compiled {
  p: Prim;
  ba: V3;
  baba: number;
  min: V3;
  max: V3;
}

/** Inigo Quilez's round cone */
function sdRoundCone(p: V3, c: Compiled): number {
  const { a } = c.p;
  const r1 = c.p.r;
  const r2 = c.p.r2 ?? r1;
  const ba = c.ba;
  const l2 = c.baba;
  const rr = r1 - r2;
  const a2 = l2 - rr * rr;
  const il2 = 1 / l2;
  const pa = sub(p, a);
  const y = dot(pa, ba);
  const z = y - l2;
  const xv: V3 = [pa[0] * l2 - ba[0] * y, pa[1] * l2 - ba[1] * y, pa[2] * l2 - ba[2] * y];
  const x2 = dot(xv, xv);
  const y2 = y * y * l2;
  const z2 = z * z * l2;
  const k = Math.sign(rr) * rr * rr * x2;
  if (Math.sign(z) * a2 * z2 > k) return Math.sqrt(x2 + z2) * il2 - r2;
  if (Math.sign(y) * a2 * y2 < k) return Math.sqrt(x2 + y2) * il2 - r1;
  return (Math.sqrt(x2 * a2 * il2) + y * rr) * il2 - r1;
}

/** a good bound for an ellipsoid's distance (iq) */
function sdEllipsoid(p: V3, c: Compiled): number {
  const pa = sub(p, c.p.a);
  const [bx, by, bz] = c.p.basis!;
  const q: V3 = [dot(pa, bx), dot(pa, by), dot(pa, bz)];
  const r = c.p.rad!;
  const k0 = len([q[0] / r[0], q[1] / r[1], q[2] / r[2]]);
  const k1 = len([q[0] / (r[0] * r[0]), q[1] / (r[1] * r[1]), q[2] / (r[2] * r[2])]);
  return k1 > 1e-9 ? (k0 * (k0 - 1)) / k1 : -Math.min(r[0], r[1], r[2]);
}

function smin(a: number, b: number, k: number) {
  if (k <= 0) return Math.min(a, b);
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
}
function smax(a: number, b: number, k: number) {
  return -smin(-a, -b, k);
}

export class BodyField {
  private prims: Compiled[];
  private adds: Compiled[];
  private subs: Compiled[];

  constructor(prims: Prim[]) {
    this.prims = prims.map((p) => {
      let min: V3;
      let max: V3;
      let ba: V3 = [0, 0, 0];
      if (p.kind === 'rc') {
        const b = p.b!;
        ba = sub(b, p.a);
        const R = Math.max(p.r, p.r2 ?? p.r) + p.k + 0.08;
        min = [Math.min(p.a[0], b[0]) - R, Math.min(p.a[1], b[1]) - R, Math.min(p.a[2], b[2]) - R];
        max = [Math.max(p.a[0], b[0]) + R, Math.max(p.a[1], b[1]) + R, Math.max(p.a[2], b[2]) + R];
      } else {
        const R = (p.kind === 'el' ? Math.max(...p.rad!) : p.r) + p.k + 0.08;
        min = [p.a[0] - R, p.a[1] - R, p.a[2] - R];
        max = [p.a[0] + R, p.a[1] + R, p.a[2] + R];
      }
      return { p, ba, baba: dot(ba, ba), min, max };
    });
    this.adds = this.prims.filter((c) => c.p.kind !== 'sub');
    this.subs = this.prims.filter((c) => c.p.kind === 'sub');
  }

  get all() {
    return this.prims;
  }

  /** the distance from one primitive (large outside its bounds) */
  primDist(c: Compiled, p: V3): number {
    if (p[0] < c.min[0] || p[1] < c.min[1] || p[2] < c.min[2] || p[0] > c.max[0] || p[1] > c.max[1] || p[2] > c.max[2]) return 1;
    if (c.p.kind === 'rc') return c.baba < 1e-10 ? len(sub(p, c.p.a)) - c.p.r : sdRoundCone(p, c);
    if (c.p.kind === 'el') return sdEllipsoid(p, c);
    return len(sub(p, c.p.a)) - c.p.r;
  }

  /** a coarse grid of which primitives reach each cell, so a lookup tests only a handful */
  private grid = new Map<number, { adds: Compiled[]; subs: Compiled[] }>();
  private static readonly G = 0.12;
  private gridBuilt = false;

  private buildGrid() {
    const G = BodyField.G;
    for (const c of this.prims) {
      const i0 = Math.floor(c.min[0] / G), i1 = Math.floor(c.max[0] / G);
      const j0 = Math.floor(c.min[1] / G), j1 = Math.floor(c.max[1] / G);
      const k0 = Math.floor(c.min[2] / G), k1 = Math.floor(c.max[2] / G);
      for (let k = k0; k <= k1; k++)
        for (let j = j0; j <= j1; j++)
          for (let i = i0; i <= i1; i++) {
            const key = BodyField.key(i, j, k);
            let b = this.grid.get(key);
            if (!b) this.grid.set(key, (b = { adds: [], subs: [] }));
            (c.p.kind === 'sub' ? b.subs : b.adds).push(c);
          }
    }
    this.gridBuilt = true;
  }

  private static key(i: number, j: number, k: number) {
    return ((i + 512) * 1024 + (j + 512)) * 1024 + (k + 512);
  }

  dist(p: V3): number {
    if (!this.gridBuilt) this.buildGrid();
    const G = BodyField.G;
    const b = this.grid.get(BodyField.key(Math.floor(p[0] / G), Math.floor(p[1] / G), Math.floor(p[2] / G)));
    return b ? this.distIn(b.adds, b.subs, p) : 1;
  }

  /** the exhaustive version (kept for reference / tests) */
  distAll(p: V3): number {
    let d = 1;
    for (const c of this.adds) {
      const di = this.primDist(c, p);
      if (di < 0.999) d = smin(d, di, c.p.k);
    }
    for (const c of this.subs) {
      const di = this.primDist(c, p);
      if (di < 0.999) d = smax(d, -di, c.p.k);
    }
    return d;
  }

  /** dist() over a pre-culled subset (identical result: the others are out of range) */
  distIn(adds: Compiled[], subs: Compiled[], p: V3): number {
    let d = 1;
    for (const c of adds) {
      const di = this.primDist(c, p);
      if (di < 0.999) d = smin(d, di, c.p.k);
    }
    for (const c of subs) {
      const di = this.primDist(c, p);
      if (di < 0.999) d = smax(d, -di, c.p.k);
    }
    return d;
  }

  grad(p: V3, e = 0.0025): V3 {
    const dx = this.dist([p[0] + e, p[1], p[2]]) - this.dist([p[0] - e, p[1], p[2]]);
    const dy = this.dist([p[0], p[1] + e, p[2]]) - this.dist([p[0], p[1] - e, p[2]]);
    const dz = this.dist([p[0], p[1], p[2] + e]) - this.dist([p[0], p[1], p[2] - e]);
    return norm([dx, dy, dz]);
  }
}

export interface BodyMesh {
  position: Float32Array;
  normal: Float32Array;
  /** rgb: material tint, a: baked ambient occlusion */
  color: Float32Array;
  skinIndex: Uint16Array;
  skinWeight: Float32Array;
  /** ribcage mask for breathing */
  breath: Float32Array;
  index: Uint32Array;
}

const yieldFrame = () => new Promise<void>((r) => setTimeout(r, 0));

/**
 * Meshes a body: from a cache when the same body was built before (switching
 * elements back and forth), else the browser's own store of bodies built on an
 * earlier visit, else the bodies baked with the app (bakedBodies.ts: a guardian's
 * first appearance), otherwise in a Web Worker (meshing is ~10^7 field
 * evaluations: off the main thread it neither stalls the show nor competes with
 * hand tracking, and it runs on its own core), falling back to the main thread
 * where workers are unavailable (unit tests, the bake). Callers get their own copy.
 */
export async function meshBody(field: BodyField, lo: V3, hi: V3, cell: number, matColor: V3[]): Promise<BodyMesh> {
  const prims = field.all.map((c) => c.p);
  const key = meshKey(prims, lo, hi, cell, matColor);
  bodyHooks?.requested?.(key);
  let m = MESH_CACHE.get(key);
  if (m) {
    MESH_STATS.cached++;
    // most recently used last
    MESH_CACHE.delete(key);
    MESH_CACHE.set(key, m);
  } else {
    const t0 = performance.now();
    const hooked = bodyHooks?.lookup?.(key) ?? null;
    const stored = hooked ?? (await idbGet(key));
    const baked = stored ? null : await bakedGet(MESHER_VERSION, key);
    if (stored) {
      m = stored;
      MESH_STATS.stored++;
    } else if (baked) {
      m = baked;
      MESH_STATS.baked++;
    } else {
      const w = await meshInWorker(prims, lo, hi, cell, matColor);
      m = w ?? (await meshBodyLocal(field, lo, hi, cell, matColor));
      MESH_STATS[w ? 'worker' : 'local']++;
      void idbPut(key, m);
      bodyHooks?.built?.(key, m);
    }
    MESH_STATS.ms += Math.round(performance.now() - t0);
    MESH_CACHE.set(key, m);
    while (MESH_CACHE.size > MESH_CACHE_MAX) MESH_CACHE.delete(MESH_CACHE.keys().next().value!);
  }
  return copyMesh(m);
}

/** how bodies were meshed (performance meter / ?debug inspection) */
export const MESH_STATS = { worker: 0, local: 0, cached: 0, stored: 0, baked: 0, ms: 0 };

/**
 * For the bake (scripts/bake-bodies.ts) only: `requested` hears every body asked
 * for, `lookup` offers a body already baked (so an unchanged guardian is not meshed
 * again), `built` receives every body meshed. The app never sets these.
 */
export interface BodyHooks {
  requested?(key: string): void;
  lookup?(key: string): BodyMesh | null;
  built?(key: string, m: BodyMesh): void;
}
let bodyHooks: BodyHooks | null = null;
export function setBodyHooks(h: BodyHooks | null) {
  bodyHooks = h;
}

/**
 * Built bodies are also kept in the browser (IndexedDB), so a later visit does
 * not mesh them again. The key is a hash of the exact anatomy, bounds, cell size
 * and colours (and the mesher's version below): any change makes a new key, so a
 * stale body is never used. Everything degrades to building when storage fails.
 */
export const MESHER_VERSION = 1;
const DB_NAME = 'enchante-bodies';
const DB_KEEP = 24;
let dbPromise: Promise<IDBDatabase | null> | null = null;
function db(): Promise<IDBDatabase | null> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve) => {
    try {
      if (typeof indexedDB === 'undefined') return resolve(null);
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => req.result.createObjectStore('bodies');
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbPromise;
}
async function idbGet(key: string): Promise<BodyMesh | null> {
  const d = await db();
  if (!d) return null;
  return new Promise((resolve) => {
    try {
      const req = d.transaction('bodies').objectStore('bodies').get(`${MESHER_VERSION}/${key}`);
      req.onsuccess = () => resolve((req.result as { mesh: BodyMesh } | undefined)?.mesh ?? null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}
async function idbPut(key: string, mesh: BodyMesh) {
  const d = await db();
  if (!d) return;
  try {
    const store = d.transaction('bodies', 'readwrite').objectStore('bodies');
    store.put({ mesh, at: Date.now() }, `${MESHER_VERSION}/${key}`);
    // keep the most recent few dozen bodies (a few MB each)
    const all = store.getAllKeys();
    all.onsuccess = () => {
      const keys = all.result;
      if (keys.length <= DB_KEEP) return;
      const ages = store.getAll();
      ages.onsuccess = () => {
        const rows = (ages.result as { at: number }[]).map((r, i) => ({ k: keys[i], at: r.at })).sort((a, b) => a.at - b.at);
        for (const r of rows.slice(0, rows.length - DB_KEEP)) store.delete(r.k);
      };
    };
  } catch {
    /* storage full or unavailable: the body is simply built again next time */
  }
}

/** built bodies kept for a quick return (a creature is ~2-5 MB) */
const MESH_CACHE_MAX = 8;
const MESH_CACHE = new Map<string, BodyMesh>();

export function meshKey(prims: Prim[], lo: V3, hi: V3, cell: number, matColor: V3[]) {
  const s = JSON.stringify([prims, lo, hi, cell, matColor]);
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 16777619);
    h2 = Math.imul(h2 + c, 2246822519);
  }
  return `${s.length}:${(h1 >>> 0).toString(36)}:${(h2 >>> 0).toString(36)}`;
}

function copyMesh(m: BodyMesh): BodyMesh {
  return {
    position: m.position.slice(),
    normal: m.normal.slice(),
    color: m.color.slice(),
    skinIndex: m.skinIndex.slice(),
    skinWeight: m.skinWeight.slice(),
    breath: m.breath.slice(),
    index: m.index.slice(),
  };
}

/** two meshing workers: a kingdom's bodies (or two kingdoms) build side by side */
const POOL = 2;
const workers: (Worker | null | undefined)[] = [];
const busy = [0, 0];
let jobId = 0;
const jobs = new Map<number, { done: (m: BodyMesh | null) => void; w: number }>();

function getWorker(slot: number): Worker | null {
  if (workers[slot] !== undefined) return workers[slot]!;
  try {
    if (typeof Worker === 'undefined') return (workers[slot] = null);
    const w = new Worker(new URL('./sdfWorker.ts', import.meta.url), { type: 'module' });
    w.onmessage = (e: MessageEvent<{ id: number; mesh?: BodyMesh; error?: string }>) => {
      const job = jobs.get(e.data.id);
      jobs.delete(e.data.id);
      if (job) busy[job.w]--;
      job?.done(e.data.mesh ?? null);
    };
    w.onerror = () => {
      // the worker could not start or crashed: its waiting jobs fall back to the main thread
      for (const [id, job] of jobs) {
        if (job.w !== slot) continue;
        jobs.delete(id);
        job.done(null);
      }
      busy[slot] = 0;
      w.terminate();
      workers[slot] = null;
    };
    workers[slot] = w;
  } catch {
    workers[slot] = null;
  }
  return workers[slot]!;
}

function meshInWorker(prims: Prim[], lo: V3, hi: V3, cell: number, matColor: V3[]): Promise<BodyMesh | null> {
  // the less busy worker
  const slot = busy[0] <= busy[1] ? 0 : 1;
  const w = getWorker(slot) ?? getWorker(1 - slot);
  if (!w) return Promise.resolve(null);
  const used = workers[slot] === w ? slot : 1 - slot;
  return new Promise((resolve) => {
    const id = ++jobId;
    jobs.set(id, { done: resolve, w: used });
    busy[used]++;
    w.postMessage({ id, prims, lo, hi, cell, matColor });
  });
}
void POOL;

/**
 * Surface Nets over the field. `cell` = voxel size (m); `matColor` gives each
 * material channel its linear colour. (Runs where it is called: the worker uses it.)
 */
export async function meshBodyLocal(field: BodyField, lo: V3, hi: V3, cell: number, matColor: V3[], narrow = true): Promise<BodyMesh> {
  const nx = Math.ceil((hi[0] - lo[0]) / cell) + 1;
  const ny = Math.ceil((hi[1] - lo[1]) / cell) + 1;
  const nz = Math.ceil((hi[2] - lo[2]) / cell) + 1;
  const F = new Float32Array(nx * ny * nz);
  const at = (i: number, j: number, k: number) => i + nx * (j + ny * k);
  let budget = performance.now();
  const p: V3 = [0, 0, 0];
  // Narrow band: the field is first sampled on a coarse grid (every S cells); a
  // coarse cell whose corners are all farther from the surface than BAND cannot
  // hold the surface (the field is 1-Lipschitz), so its fine points only need the
  // right sign, not an exact distance. Only the band round the surface (a small
  // part of the box) is evaluated finely: the same mesh, several times faster.
  const S = 4;
  const cx = Math.ceil((nx - 1) / S) + 1;
  const cy = Math.ceil((ny - 1) / S) + 1;
  const cz = Math.ceil((nz - 1) / S) + 1;
  const Cd = new Float32Array(cx * cy * cz);
  for (let k = 0; k < cz; k++) {
    p[2] = lo[2] + k * S * cell;
    for (let j = 0; j < cy; j++) {
      p[1] = lo[1] + j * S * cell;
      for (let i = 0; i < cx; i++) {
        p[0] = lo[0] + i * S * cell;
        Cd[i + cx * (j + cy * k)] = field.dist(p);
      }
    }
  }
  const BAND = S * cell * Math.sqrt(3) * 1.5;
  // per coarse cell: 1 all outside, -1 all inside, 0 near the surface
  const flag = new Int8Array((cx - 1) * (cy - 1) * (cz - 1));
  for (let k = 0; k < cz - 1; k++)
    for (let j = 0; j < cy - 1; j++)
      for (let i = 0; i < cx - 1; i++) {
        let out = true;
        let inn = true;
        for (let c = 0; c < 8; c++) {
          const d = Cd[i + (c & 1) + cx * (j + ((c >> 1) & 1) + cy * (k + (c >> 2)))];
          if (d <= BAND) out = false;
          if (d >= -BAND) inn = false;
        }
        flag[i + (cx - 1) * (j + (cy - 1) * k)] = out ? 1 : inn ? -1 : 0;
      }
  for (let k = 0; k < nz; k++) {
    p[2] = lo[2] + k * cell;
    const ck = Math.min(cz - 2, Math.floor(k / S));
    for (let j = 0; j < ny; j++) {
      p[1] = lo[1] + j * cell;
      const cj = Math.min(cy - 2, Math.floor(j / S));
      const o = at(0, j, k);
      for (let i = 0; i < nx; i++) {
        const f = flag[Math.min(cx - 2, Math.floor(i / S)) + (cx - 1) * (cj + (cy - 1) * ck)];
        if (f !== 0 && narrow) {
          F[o + i] = f * BAND;
          continue;
        }
        p[0] = lo[0] + i * cell;
        F[o + i] = field.dist(p);
      }
    }
    if (performance.now() - budget > 12) {
      await yieldFrame();
      budget = performance.now();
    }
  }

  // one vertex per cell the surface crosses: the mean of its edge crossings
  const cellVert = new Int32Array((nx - 1) * (ny - 1) * (nz - 1)).fill(-1);
  const cat = (i: number, j: number, k: number) => i + (nx - 1) * (j + (ny - 1) * k);
  const pos: number[] = [];
  const corners = [
    [0, 0, 0],
    [1, 0, 0],
    [0, 1, 0],
    [1, 1, 0],
    [0, 0, 1],
    [1, 0, 1],
    [0, 1, 1],
    [1, 1, 1],
  ];
  const edges = [
    [0, 1],
    [2, 3],
    [4, 5],
    [6, 7],
    [0, 2],
    [1, 3],
    [4, 6],
    [5, 7],
    [0, 4],
    [1, 5],
    [2, 6],
    [3, 7],
  ];
  const v = new Float32Array(8);
  for (let k = 0; k < nz - 1; k++) {
    for (let j = 0; j < ny - 1; j++) {
      for (let i = 0; i < nx - 1; i++) {
        let mask = 0;
        for (let c = 0; c < 8; c++) {
          const o = corners[c];
          v[c] = F[at(i + o[0], j + o[1], k + o[2])];
          if (v[c] < 0) mask |= 1 << c;
        }
        if (mask === 0 || mask === 255) continue;
        let sx = 0;
        let sy = 0;
        let sz = 0;
        let n = 0;
        for (const [e0, e1] of edges) {
          const a = v[e0];
          const b = v[e1];
          if (a < 0 === b < 0) continue;
          const t = a / (a - b);
          const o0 = corners[e0];
          const o1 = corners[e1];
          sx += o0[0] + (o1[0] - o0[0]) * t;
          sy += o0[1] + (o1[1] - o0[1]) * t;
          sz += o0[2] + (o1[2] - o0[2]) * t;
          n++;
        }
        cellVert[cat(i, j, k)] = pos.length / 3;
        pos.push(lo[0] + (i + sx / n) * cell, lo[1] + (j + sy / n) * cell, lo[2] + (k + sz / n) * cell);
      }
    }
  }

  // a quad across every grid edge the surface crosses
  const idx: number[] = [];
  const quad = (a: number, b: number, c: number, d: number, flip: boolean) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    if (flip) idx.push(a, c, b, a, d, c);
    else idx.push(a, b, c, a, c, d);
  };
  for (let k = 1; k < nz - 1; k++) {
    for (let j = 1; j < ny - 1; j++) {
      for (let i = 0; i < nx - 1; i++) {
        // x edge (i,j,k)→(i+1,j,k): cells around it share j-1..j, k-1..k
        const a = F[at(i, j, k)] < 0;
        if (a !== F[at(i + 1, j, k)] < 0) quad(cellVert[cat(i, j - 1, k - 1)], cellVert[cat(i, j, k - 1)], cellVert[cat(i, j, k)], cellVert[cat(i, j - 1, k)], !a);
      }
    }
  }
  for (let k = 1; k < nz - 1; k++) {
    for (let j = 0; j < ny - 1; j++) {
      for (let i = 1; i < nx - 1; i++) {
        const a = F[at(i, j, k)] < 0;
        if (a !== F[at(i, j + 1, k)] < 0) quad(cellVert[cat(i - 1, j, k - 1)], cellVert[cat(i - 1, j, k)], cellVert[cat(i, j, k)], cellVert[cat(i, j, k - 1)], !a);
      }
    }
  }
  for (let k = 0; k < nz - 1; k++) {
    for (let j = 1; j < ny - 1; j++) {
      for (let i = 1; i < nx - 1; i++) {
        const a = F[at(i, j, k)] < 0;
        if (a !== F[at(i, j, k + 1)] < 0) quad(cellVert[cat(i - 1, j - 1, k)], cellVert[cat(i, j - 1, k)], cellVert[cat(i, j, k)], cellVert[cat(i - 1, j, k)], !a);
      }
    }
  }
  await yieldFrame();

  // project onto the exact surface, normals from the gradient, AO, materials, skin
  const nv = pos.length / 3;
  const P = new Float32Array(pos);
  const N = new Float32Array(nv * 3);
  const C = new Float32Array(nv * 4);
  const SI = new Uint16Array(nv * 4);
  const SW = new Float32Array(nv * 4);
  const BR = new Float32Array(nv);
  const prims = field.all;
  const nb = Math.max(...prims.map((c) => c.p.bone)) + 1;
  const boneW = new Float32Array(nb);
  const matW = new Float32Array(matColor.length);
  budget = performance.now();
  for (let vi = 0; vi < nv; vi++) {
    let p: V3 = [P[vi * 3], P[vi * 3 + 1], P[vi * 3 + 2]];
    for (let it = 0; it < 2; it++) {
      const d = field.dist(p);
      const g = field.grad(p);
      p = [p[0] - g[0] * d, p[1] - g[1] * d, p[2] - g[2] * d];
    }
    const n = field.grad(p);
    P.set(p, vi * 3);
    N.set(n, vi * 3);
    // ambient occlusion from the field: how much the surface around closes in
    let occ = 0;
    let w = 1;
    for (let s = 1; s <= 5; s++) {
      const h = 0.018 * s;
      occ += w * (h - field.dist([p[0] + n[0] * h, p[1] + n[1] * h, p[2] + n[2] * h]));
      w *= 0.6;
    }
    const ao = Math.max(0.25, Math.min(1, 1 - occ * 7));
    // weights from how close each primitive is
    boneW.fill(0);
    matW.fill(0);
    let dmin = 1e9;
    const ds: number[] = [];
    for (const c of prims) {
      const d = c.p.kind === 'sub' ? 1 : field.primDist(c, p);
      ds.push(d);
      if (d < dmin) dmin = d;
    }
    let br = 0;
    let bsum = 0;
    prims.forEach((c, i) => {
      if (c.p.kind === 'sub') return;
      const soft = c.p.soft ?? 0.05;
      const x = 1 - (ds[i] - dmin) / soft;
      if (x <= 0) return;
      const wt = x * x;
      boneW[c.p.bone] += wt;
      matW[c.p.mat] += wt * wt * wt;
      br += wt * (c.p.breath ?? 0);
      bsum += wt;
    });
    BR[vi] = bsum > 0 ? br / bsum : 0;
    // top four bones
    const order = Array.from(boneW.keys())
      .filter((b) => boneW[b] > 0)
      .sort((a, b) => boneW[b] - boneW[a])
      .slice(0, 4);
    const tot = order.reduce((s, b) => s + boneW[b], 0) || 1;
    order.forEach((b, i) => {
      SI[vi * 4 + i] = b;
      SW[vi * 4 + i] = boneW[b] / tot;
    });
    if (!order.length) SW[vi * 4] = 1;
    let mt = 0;
    const col: V3 = [0, 0, 0];
    matW.forEach((mw, m) => {
      mt += mw;
      col[0] += matColor[m][0] * mw;
      col[1] += matColor[m][1] * mw;
      col[2] += matColor[m][2] * mw;
    });
    mt = mt || 1;
    C.set([col[0] / mt, col[1] / mt, col[2] / mt, ao], vi * 4);
    if (performance.now() - budget > 12) {
      await yieldFrame();
      budget = performance.now();
    }
  }
  return { position: P, normal: N, color: C, skinIndex: SI, skinWeight: SW, breath: BR, index: new Uint32Array(idx) };
}
