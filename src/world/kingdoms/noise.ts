/** Deterministic value noise for shaping geometry on the CPU (rocks, masonry). */

/** a hash of three numbers, 0 … 1 */
export function hash3(x: number, y: number, z: number) {
  const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return s - Math.floor(s);
}

/** smooth value noise, 0 … 1 */
export function noise3(x: number, y: number, z: number) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fy = y - iy;
  const fz = z - iz;
  const u = fx * fx * (3 - 2 * fx);
  const v = fy * fy * (3 - 2 * fy);
  const w = fz * fz * (3 - 2 * fz);
  const a = hash3(ix, iy, iz);
  const b = hash3(ix + 1, iy, iz);
  const c = hash3(ix, iy + 1, iz);
  const d = hash3(ix + 1, iy + 1, iz);
  const e = hash3(ix, iy, iz + 1);
  const f = hash3(ix + 1, iy, iz + 1);
  const g = hash3(ix, iy + 1, iz + 1);
  const h = hash3(ix + 1, iy + 1, iz + 1);
  const x0 = a + (b - a) * u;
  const x1 = c + (d - c) * u;
  const x2 = e + (f - e) * u;
  const x3 = g + (h - g) * u;
  const y0 = x0 + (x1 - x0) * v;
  const y1 = x2 + (x3 - x2) * v;
  return y0 + (y1 - y0) * w;
}
