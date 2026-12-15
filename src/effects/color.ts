export type RGB = [number, number, number];

const cache = new Map<string, RGB>();
export function hex(c: string): RGB {
  let v = cache.get(c);
  if (v) return v;
  const s = c.replace('#', '');
  const n = parseInt(s.length === 3 ? s.split('').map((x) => x + x).join('') : s, 16);
  v = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  cache.set(c, v);
  return v;
}
export const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const shade = (c: RGB, k: number): RGB =>
  k <= 1 ? [c[0] * k, c[1] * k, c[2] * k] : mix(c, [255, 255, 255], Math.min(k - 1, 1));
export const css = (c: RGB, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;

export const PALETTE = {
  gold: '#f3c969',
  champagne: '#f7e7c4',
  rose: '#ff6fa8',
  pink: '#ffb3d1',
  lavender: '#c8a8ff',
  violet: '#8b5cf6',
  royal: '#5b21b6',
  white: '#ffffff',
  ember: '#ff8a3d',
  flame: '#ffb347',
  ice: '#bfeaff',
  water: '#4fb3ff',
  leaf: '#5fbf6a',
  electric: '#9d7bff',
};
