/**
 * The guardians' bodies, baked ahead of time (scripts/bake-bodies.ts, run by
 * scripts/prepare-assets.mjs before `npm run dev` and `npm run build`): every
 * default guardian's meshed bodies at every quality tier, kept under /bodies as
 * small compressed files named by exactly the key the IndexedDB cache uses (a
 * hash of the anatomy, bounds, cell size and colours). So a guardian's FIRST
 * appearance loads its body in a fraction of a second instead of meshing it for
 * many seconds. Anything not baked (a changed anatomy, an alternate guardian such
 * as ?kaelum) is simply meshed as before; every failure here falls back to that.
 *
 * The file (gzip-compressed, little-endian): a header, then quantised streams:
 * positions (uint16 ×3 inside the body's bounds), normals (octahedral int16 ×2),
 * colours with their AO (uint16 ×4, scaled), bone indices (uint8 or uint16 ×4),
 * bone weights (uint8 ×4, renormalised when read), the breathing mask (uint16,
 * scaled) and the triangles (uint16 or uint32 indices).
 */
import type { BodyMesh } from './sdfMesh';

const MAGIC = 0x31444245; // 'EBD1'
const HEAD_U32 = 8;
const HEAD_F32 = 8;
const FLAG_INDEX32 = 1;
const FLAG_BONES16 = 2;

const pad4 = (n: number) => (n + 3) & ~3;

/** a baked body's file name (no ':' — it is not allowed in file names everywhere) */
export const bakedName = (version: number, key: string) => `${version}-${key.replace(/:/g, '-')}.bin`;

function octEncode(x: number, y: number, z: number): [number, number] {
  const l1 = Math.abs(x) + Math.abs(y) + Math.abs(z) || 1;
  let u = x / l1;
  let v = y / l1;
  if (z < 0) {
    const ou = u;
    u = (1 - Math.abs(v)) * (ou >= 0 ? 1 : -1);
    v = (1 - Math.abs(ou)) * (v >= 0 ? 1 : -1);
  }
  const q = (a: number) => Math.round(Math.max(-1, Math.min(1, a)) * 32767);
  return [q(u), q(v)];
}

/** packs a meshed body into the baked format (uncompressed; the caller compresses it) */
export function encodeBody(m: BodyMesh): Uint8Array {
  const nv = m.position.length / 3;
  const ni = m.index.length;
  let bones16 = false;
  for (let i = 0; i < m.skinIndex.length; i++) if (m.skinIndex[i] > 255) bones16 = true;
  const index32 = nv > 65535;
  const lo = [Infinity, Infinity, Infinity];
  const hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < nv; i++)
    for (let a = 0; a < 3; a++) {
      const v = m.position[i * 3 + a];
      if (v < lo[a]) lo[a] = v;
      if (v > hi[a]) hi[a] = v;
    }
  if (!nv) {
    lo.fill(0);
    hi.fill(0);
  }
  let cScale = 1e-6;
  for (let i = 0; i < m.color.length; i++) cScale = Math.max(cScale, m.color[i]);
  let bScale = 1e-6;
  for (let i = 0; i < m.breath.length; i++) bScale = Math.max(bScale, m.breath[i]);

  const sizes = [HEAD_U32 * 4, HEAD_F32 * 4, pad4(nv * 6), nv * 4, nv * 8, pad4(nv * 4 * (bones16 ? 2 : 1)), nv * 4, pad4(nv * 2), ni * (index32 ? 4 : 2)];
  const total = sizes.reduce((s, n) => s + n, 0);
  const buf = new ArrayBuffer(total);
  let o = 0;
  const take = <T>(make: (o: number) => T, i: number) => {
    const t = make(o);
    o += sizes[i];
    return t;
  };
  const head = take((o) => new Uint32Array(buf, o, HEAD_U32), 0);
  const hf = take((o) => new Float32Array(buf, o, HEAD_F32), 1);
  const pos = take((o) => new Uint16Array(buf, o, nv * 3), 2);
  const nrm = take((o) => new Int16Array(buf, o, nv * 2), 3);
  const col = take((o) => new Uint16Array(buf, o, nv * 4), 4);
  const si = take((o) => (bones16 ? new Uint16Array(buf, o, nv * 4) : new Uint8Array(buf, o, nv * 4)), 5);
  const sw = take((o) => new Uint8Array(buf, o, nv * 4), 6);
  const br = take((o) => new Uint16Array(buf, o, nv), 7);
  const idx = take((o) => (index32 ? new Uint32Array(buf, o, ni) : new Uint16Array(buf, o, ni)), 8);

  head.set([MAGIC, nv, ni, (index32 ? FLAG_INDEX32 : 0) | (bones16 ? FLAG_BONES16 : 0)]);
  hf.set([lo[0], lo[1], lo[2], hi[0], hi[1], hi[2], cScale, bScale]);
  for (let i = 0; i < nv; i++) {
    for (let a = 0; a < 3; a++) {
      const span = hi[a] - lo[a] || 1;
      pos[i * 3 + a] = Math.round(((m.position[i * 3 + a] - lo[a]) / span) * 65535);
    }
    const [u, v] = octEncode(m.normal[i * 3], m.normal[i * 3 + 1], m.normal[i * 3 + 2]);
    nrm[i * 2] = u;
    nrm[i * 2 + 1] = v;
    for (let a = 0; a < 4; a++) col[i * 4 + a] = Math.round(Math.max(0, Math.min(1, m.color[i * 4 + a] / cScale)) * 65535);
    br[i] = Math.round(Math.max(0, Math.min(1, m.breath[i] / bScale)) * 65535);
    for (let a = 0; a < 4; a++) {
      si[i * 4 + a] = m.skinIndex[i * 4 + a];
      sw[i * 4 + a] = Math.round(Math.max(0, Math.min(1, m.skinWeight[i * 4 + a])) * 255);
    }
  }
  idx.set(m.index);
  return new Uint8Array(buf);
}

/** unpacks a baked body (throws on anything that is not one) */
export function decodeBody(buf: ArrayBuffer): BodyMesh {
  if (buf.byteLength < (HEAD_U32 + HEAD_F32) * 4) throw new Error('not a baked body');
  const head = new Uint32Array(buf, 0, HEAD_U32);
  if (head[0] !== MAGIC) throw new Error('not a baked body');
  const nv = head[1];
  const ni = head[2];
  const index32 = (head[3] & FLAG_INDEX32) !== 0;
  const bones16 = (head[3] & FLAG_BONES16) !== 0;
  const hf = new Float32Array(buf, HEAD_U32 * 4, HEAD_F32);
  let o = (HEAD_U32 + HEAD_F32) * 4;
  const pos = new Uint16Array(buf, o, nv * 3);
  o += pad4(nv * 6);
  const nrm = new Int16Array(buf, o, nv * 2);
  o += nv * 4;
  const col = new Uint16Array(buf, o, nv * 4);
  o += nv * 8;
  const si = bones16 ? new Uint16Array(buf, o, nv * 4) : new Uint8Array(buf, o, nv * 4);
  o += pad4(nv * 4 * (bones16 ? 2 : 1));
  const sw = new Uint8Array(buf, o, nv * 4);
  o += nv * 4;
  const br = new Uint16Array(buf, o, nv);
  o += pad4(nv * 2);
  const idx = index32 ? new Uint32Array(buf, o, ni) : new Uint16Array(buf, o, ni);
  o += ni * (index32 ? 4 : 2);
  if (o > buf.byteLength) throw new Error('baked body is truncated');

  const position = new Float32Array(nv * 3);
  const normal = new Float32Array(nv * 3);
  const color = new Float32Array(nv * 4);
  const skinIndex = new Uint16Array(nv * 4);
  const skinWeight = new Float32Array(nv * 4);
  const breath = new Float32Array(nv);
  const cScale = hf[6] / 65535;
  const bScale = hf[7] / 65535;
  for (let i = 0; i < nv; i++) {
    for (let a = 0; a < 3; a++) position[i * 3 + a] = hf[a] + (pos[i * 3 + a] / 65535) * (hf[3 + a] - hf[a]);
    let u = nrm[i * 2] / 32767;
    let v = nrm[i * 2 + 1] / 32767;
    const z = 1 - Math.abs(u) - Math.abs(v);
    if (z < 0) {
      const ou = u;
      u = (1 - Math.abs(v)) * (ou >= 0 ? 1 : -1);
      v = (1 - Math.abs(ou)) * (v >= 0 ? 1 : -1);
    }
    const l = Math.hypot(u, v, z) || 1;
    normal[i * 3] = u / l;
    normal[i * 3 + 1] = v / l;
    normal[i * 3 + 2] = z / l;
    for (let a = 0; a < 4; a++) color[i * 4 + a] = col[i * 4 + a] * cScale;
    breath[i] = br[i] * bScale;
    let tot = 0;
    for (let a = 0; a < 4; a++) {
      skinIndex[i * 4 + a] = si[i * 4 + a];
      tot += sw[i * 4 + a];
    }
    if (tot > 0) for (let a = 0; a < 4; a++) skinWeight[i * 4 + a] = sw[i * 4 + a] / tot;
    else skinWeight[i * 4] = 1;
  }
  return { position, normal, color, skinIndex, skinWeight, breath, index: Uint32Array.from(idx) };
}

let manifest: Promise<Set<string> | null> | null = null;
const base = () => (typeof import.meta.env?.BASE_URL === 'string' ? import.meta.env.BASE_URL : '/');

/** the baked body for this key, or null when there is none (or anything fails) */
export async function bakedGet(version: number, key: string): Promise<BodyMesh | null> {
  if (typeof location === 'undefined' || typeof fetch === 'undefined' || typeof DecompressionStream === 'undefined') return null;
  try {
    manifest ??= fetch(`${base()}bodies/index.json`)
      .then((r) => (r.ok ? r.json() : null))
      .then((j: { version?: number; keys?: string[] } | null) => (j && j.version === version && Array.isArray(j.keys) ? new Set(j.keys) : null))
      .catch(() => null);
    const keys = await manifest;
    if (!keys?.has(key)) return null;
    const res = await fetch(`${base()}bodies/${bakedName(version, key)}`);
    if (!res.ok || !res.body) return null;
    const raw = await new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    return decodeBody(raw);
  } catch {
    return null;
  }
}
