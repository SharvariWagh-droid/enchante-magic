/**
 * Procedural flower definitions. Each flower is a set of petal rings. A petal
 * is a curved, cupped 3D surface; `open` and `curl` interpolate between the
 * closed bud (index 0) and the full bloom (index 1).
 */
export type PetalShape = 'round' | 'pointed' | 'lance' | 'ray' | 'wide' | 'ruffle' | 'cup' | 'lip' | 'sepal';

export interface PetalLayer {
  count: number;
  /** length in flower radii */
  length: number;
  /** max width in flower radii */
  width: number;
  /** elevation from the stem axis (radians): [bud, bloom] */
  open: [number, number];
  /** extra bend along the petal (radians, + = outward): [bud, bloom] */
  curl: [number, number];
  /** cross-section cupping (0 = flat) */
  cup: number;
  shape: PetalShape;
  base: string;
  tip: string;
  back?: string;
  edge?: string;
  /** distance of petal bases from the centre (radii) */
  ring?: number;
  /** 0..1, how late this ring opens */
  stagger?: number;
  /** azimuth offset (radians) */
  offset?: number;
  /** explicit azimuths (radians) instead of an even spread */
  azimuths?: number[];
  /** colour stripe along the midrib */
  stripe?: string;
  spots?: { color: string; count: number; size: number };
  /** random per-petal variation 0..1 */
  jitter?: number;
  /** z-order bias (positive = drawn later) */
  bias?: number;
}

export type CenterKind = 'none' | 'stamens' | 'disk' | 'pod' | 'peony' | 'orchid' | 'tulip';

export interface FlowerSpecies {
  id: string;
  name: string;
  latin: string;
  /** viewing tilt (radians, 0 = side, π/2 = from above) */
  tilt: number;
  layers: PetalLayer[];
  center: CenterKind;
  centerColor?: string;
  centerColor2?: string;
  sepals?: PetalLayer;
  glow: string;
  /** colours used for particles/pollen when this flower is active */
  particles: string[];
  /** custom renderer (lavender) */
  custom?: 'lavender';
}

const GREEN = '#3f8f4a';
const GREEN_LIGHT = '#79c07f';

const roseLayers = (dark: string, mid: string, light: string, back: string): PetalLayer[] => [
  { count: 3, length: 0.42, width: 0.5, open: [0.04, 0.22], curl: [-0.32, -0.45], cup: 0.85, shape: 'round', base: dark, tip: mid, back, ring: 0.02, stagger: 0.55, bias: 0.5 },
  { count: 5, length: 0.55, width: 0.62, open: [0.06, 0.42], curl: [-0.32, -0.4], cup: 0.8, shape: 'round', base: dark, tip: mid, back, ring: 0.05, stagger: 0.45, offset: 0.6, bias: 0.4 },
  { count: 6, length: 0.7, width: 0.72, open: [0.08, 0.72], curl: [-0.3, -0.2], cup: 0.7, shape: 'round', base: dark, tip: light, back, ring: 0.08, stagger: 0.32, offset: 1.1, bias: 0.3 },
  { count: 7, length: 0.86, width: 0.82, open: [0.1, 1.05], curl: [-0.28, 0.15], cup: 0.55, shape: 'round', base: dark, tip: light, back, ring: 0.1, stagger: 0.18, offset: 0.3, bias: 0.2, jitter: 0.3 },
  { count: 8, length: 1.0, width: 0.9, open: [0.12, 1.32], curl: [-0.25, 0.5], cup: 0.42, shape: 'round', base: dark, tip: light, back, ring: 0.12, stagger: 0.0, offset: 0.9, bias: 0.1, jitter: 0.35 },
];

const roseSepals: PetalLayer = { count: 5, length: 0.72, width: 0.22, open: [0.18, 2.1], curl: [-0.2, 0.5], cup: 0.2, shape: 'sepal', base: GREEN, tip: GREEN_LIGHT, back: GREEN, ring: 0.06, stagger: 0 };

const lily = (base: string, tip: string, back: string, stripe?: string, spots?: PetalLayer['spots'], edge?: string): PetalLayer[] => [
  { count: 3, length: 1.02, width: 0.36, open: [0.1, 1.25], curl: [-0.25, 1.0], cup: 0.35, shape: 'lance', base, tip, back, stripe, spots, edge, ring: 0.04, stagger: 0.0, offset: 0, jitter: 0.15 },
  { count: 3, length: 1.0, width: 0.42, open: [0.08, 1.18], curl: [-0.25, 0.95], cup: 0.4, shape: 'lance', base, tip, back, stripe, spots, edge, ring: 0.04, stagger: 0.1, offset: Math.PI / 3, jitter: 0.15 },
];

export const SPECIES: FlowerSpecies[] = [
  {
    id: 'red-rose',
    name: 'Red Rose',
    latin: 'Rosa ‘Grand Amour’',
    tilt: 0.95,
    layers: roseLayers('#6d0a1c', '#b3132f', '#e0324f', '#8e1026'),
    center: 'none',
    sepals: roseSepals,
    glow: '#ff4d6d',
    particles: ['#ff4d6d', '#f3c969', '#ffb3c1'],
  },
  {
    id: 'pink-rose',
    name: 'Pink Rose',
    latin: 'Rosa ‘Blush Princess’',
    tilt: 0.95,
    layers: roseLayers('#c2477a', '#f48fb1', '#ffd6e5', '#e07aa2'),
    center: 'none',
    sepals: roseSepals,
    glow: '#ff9ec4',
    particles: ['#ffb3d1', '#f3c969', '#ffffff'],
  },
  {
    id: 'white-rose',
    name: 'White Rose',
    latin: 'Rosa ‘Moonlight Ivory’',
    tilt: 0.95,
    layers: roseLayers('#d9cbb8', '#f3ede2', '#ffffff', '#e8dfd0'),
    center: 'none',
    sepals: roseSepals,
    glow: '#fff4d6',
    particles: ['#ffffff', '#f7e7c4', '#f3c969'],
  },
  {
    id: 'pink-lily',
    name: 'Pink Lily',
    latin: 'Lilium ‘Rosy Dawn’',
    tilt: 1.0,
    // soft, even pink all over (the Stargazer is crimson with white margins)
    layers: lily('#f0609f', '#ff9dc9', '#f7a6cb', '#e2458a', { color: '#c22f72', count: 4, size: 0.014 }),
    center: 'stamens',
    centerColor: '#9be36c',
    centerColor2: '#c0581b',
    sepals: { ...roseSepals, count: 3, open: [0.15, 1.9], length: 0.45 },
    glow: '#ff8fc0',
    particles: ['#ff8fc0', '#f3c969', '#ffd6e8'],
  },
  {
    id: 'white-lily',
    name: 'White Lily',
    latin: 'Lilium candidum',
    tilt: 1.0,
    layers: lily('#e9f4d8', '#ffffff', '#f4f7ee', '#cfe8a8'),
    center: 'stamens',
    centerColor: '#c9e86a',
    centerColor2: '#e0a72a',
    sepals: { ...roseSepals, count: 3, open: [0.15, 1.9], length: 0.45 },
    glow: '#f8ffe8',
    particles: ['#ffffff', '#f3c969', '#e8ffd0'],
  },
  {
    id: 'stargazer',
    name: 'Stargazer Lily',
    latin: 'Lilium ‘Stargazer’',
    tilt: 1.02,
    layers: lily('#c2185b', '#ffffff', '#f6b6cf', '#b0124f', { color: '#7a0b33', count: 12, size: 0.02 }, '#ffffff'),
    center: 'stamens',
    centerColor: '#a7d86a',
    centerColor2: '#8b2c10',
    sepals: { ...roseSepals, count: 3, open: [0.15, 1.9], length: 0.45 },
    glow: '#ff5c9a',
    particles: ['#ff5c9a', '#ffffff', '#f3c969'],
  },
  {
    id: 'tulip',
    name: 'Tulip',
    latin: 'Tulipa ‘Coral Dream’',
    tilt: 0.62,
    layers: [
      { count: 3, length: 1.12, width: 0.78, open: [0.03, 0.26], curl: [-0.22, 0.02], cup: 0.8, shape: 'cup', base: '#ffd36e', tip: '#ff4f7b', back: '#ff7d8c', ring: 0.06, stagger: 0.25, offset: Math.PI / 3, bias: 0.3 },
      { count: 3, length: 1.18, width: 0.84, open: [0.04, 0.38], curl: [-0.2, 0.14], cup: 0.75, shape: 'cup', base: '#ffcf66', tip: '#ff3f70', back: '#ff7488', ring: 0.08, stagger: 0.0 },
    ],
    center: 'tulip',
    centerColor: '#2b1a2e',
    centerColor2: '#f2c94c',
    glow: '#ff7a6e',
    particles: ['#ff7a6e', '#f3c969', '#ffd1b3'],
  },
  {
    id: 'lotus',
    name: 'Sacred Lotus',
    latin: 'Nelumbo nucifera',
    tilt: 0.82,
    layers: [
      { count: 6, length: 0.66, width: 0.42, open: [0.06, 0.45], curl: [-0.2, 0.0], cup: 0.75, shape: 'pointed', base: '#fff7fb', tip: '#ff8fbf', back: '#ffd0e4', ring: 0.18, stagger: 0.5, bias: 0.3 },
      { count: 8, length: 0.86, width: 0.48, open: [0.08, 0.9], curl: [-0.2, 0.1], cup: 0.7, shape: 'pointed', base: '#fff7fb', tip: '#ff7ab3', back: '#ffc6de', ring: 0.2, stagger: 0.25, offset: 0.4, bias: 0.2 },
      { count: 9, length: 1.0, width: 0.52, open: [0.1, 1.3], curl: [-0.15, 0.25], cup: 0.62, shape: 'pointed', base: '#fffafc', tip: '#ff6fa8', back: '#ffbdd8', ring: 0.22, stagger: 0.0, offset: 0.15, bias: 0.1 },
    ],
    center: 'pod',
    centerColor: '#f2d34c',
    centerColor2: '#c9a227',
    glow: '#ffb3d1',
    particles: ['#ffb3d1', '#f3c969', '#ffffff'],
  },
  {
    id: 'orchid',
    name: 'Moth Orchid',
    latin: 'Phalaenopsis amabilis',
    tilt: 1.32,
    layers: [
      // dorsal + lateral sepals
      { count: 3, length: 0.95, width: 0.38, open: [0.12, 1.42], curl: [-0.3, 0.12], cup: 0.25, shape: 'pointed', base: '#f6d9f2', tip: '#fbeefa', back: '#f0d0ec', azimuths: [-Math.PI / 2, Math.PI / 2 + 0.55, Math.PI / 2 - 0.55], stagger: 0.0 },
      // two broad petals
      { count: 2, length: 0.9, width: 0.86, open: [0.1, 1.38], curl: [-0.3, 0.1], cup: 0.2, shape: 'wide', base: '#e7a6e0', tip: '#fff3fc', back: '#efc6ea', azimuths: [0.25, Math.PI - 0.25], stagger: 0.1, bias: 0.2, spots: { color: '#c04ba8', count: 6, size: 0.012 } },
      // the lip
      { count: 1, length: 0.55, width: 0.42, open: [0.15, 1.2], curl: [-0.2, 0.35], cup: 0.55, shape: 'lip', base: '#f2c94c', tip: '#b0127a', back: '#d24ca0', azimuths: [Math.PI / 2], stagger: 0.3, bias: 0.6 },
    ],
    center: 'orchid',
    centerColor: '#fff6d0',
    centerColor2: '#f2c94c',
    glow: '#e9a6ff',
    particles: ['#e9a6ff', '#ffffff', '#f3c969'],
  },
  {
    id: 'peony',
    name: 'Peony',
    latin: 'Paeonia ‘Sarah Bernhardt’',
    // seen more from above than the rose: a round, ruffled "bomb" of many
    // small crinkled petals in a cup of broad guard petals, vivid fuchsia (so it never reads as the blush Pink Rose)
    tilt: 1.12,
    layers: [
      { count: 9, length: 0.3, width: 0.36, open: [0.04, 0.22], curl: [-0.5, -0.6], cup: 0.9, shape: 'ruffle', base: '#8e0a4a', tip: '#ff4f9a', back: '#e05592', ring: 0.03, stagger: 0.6, jitter: 0.8, bias: 0.6 },
      { count: 13, length: 0.42, width: 0.4, open: [0.06, 0.42], curl: [-0.5, -0.55], cup: 0.85, shape: 'ruffle', base: '#9c0f55', tip: '#ff5ca3', back: '#e8639c', ring: 0.06, stagger: 0.5, offset: 0.3, jitter: 0.8, bias: 0.5 },
      { count: 15, length: 0.55, width: 0.46, open: [0.08, 0.66], curl: [-0.45, -0.4], cup: 0.8, shape: 'ruffle', base: '#ad1760', tip: '#ff6aac', back: '#ee74a8', ring: 0.09, stagger: 0.38, offset: 0.7, jitter: 0.8, bias: 0.4 },
      { count: 16, length: 0.68, width: 0.52, open: [0.1, 0.92], curl: [-0.4, -0.2], cup: 0.72, shape: 'ruffle', base: '#bd226c', tip: '#ff7ab4', back: '#f283b2', ring: 0.11, stagger: 0.24, offset: 0.15, jitter: 0.8, bias: 0.3 },
      { count: 14, length: 0.82, width: 0.62, open: [0.12, 1.15], curl: [-0.35, 0.05], cup: 0.66, shape: 'ruffle', base: '#c92e78', tip: '#ff8bbd', back: '#f592bc', ring: 0.13, stagger: 0.12, offset: 0.45, jitter: 0.7, bias: 0.2 },
      { count: 8, length: 1.12, width: 0.95, open: [0.14, 1.45], curl: [-0.3, 0.35], cup: 0.6, shape: 'wide', base: '#d23a82', tip: '#ff9cc6', back: '#f59cc2', ring: 0.15, stagger: 0.0, offset: 0.2, jitter: 0.5, bias: 0.1 },
    ],
    center: 'peony',
    centerColor: '#f2c94c',
    sepals: roseSepals,
    glow: '#ff4f9a',
    particles: ['#ff4f9a', '#ffffff', '#f3c969'],
  },
  {
    id: 'sunflower',
    name: 'Sunflower',
    latin: 'Helianthus annuus',
    tilt: 1.22,
    layers: [
      { count: 21, length: 0.72, width: 0.2, open: [0.12, 1.5], curl: [-0.2, 0.15], cup: 0.35, shape: 'ray', base: '#e8a317', tip: '#ffd23f', back: '#f5b82e', ring: 0.36, stagger: 0.1, offset: 0.15, jitter: 0.4 },
      { count: 21, length: 0.78, width: 0.22, open: [0.1, 1.58], curl: [-0.2, 0.2], cup: 0.3, shape: 'ray', base: '#e39a12', tip: '#ffcc2e', back: '#f0b02a', ring: 0.38, stagger: 0.0, jitter: 0.4, bias: -0.1 },
    ],
    center: 'disk',
    centerColor: '#4a2a12',
    centerColor2: '#8a5a1c',
    sepals: { count: 13, length: 0.6, width: 0.16, open: [0.2, 1.95], curl: [-0.2, 0.4], cup: 0.2, shape: 'sepal', base: GREEN, tip: GREEN_LIGHT, back: GREEN, ring: 0.3, stagger: 0 },
    glow: '#ffd23f',
    particles: ['#ffd23f', '#f3c969', '#ffb347'],
  },
  {
    id: 'lavender',
    name: 'Lavender Bouquet',
    latin: 'Lavandula angustifolia',
    tilt: 0.3,
    layers: [],
    center: 'none',
    glow: '#b38bff',
    particles: ['#b38bff', '#e2d1ff', '#f3c969'],
    custom: 'lavender',
  },
];

export const speciesById = (id: string) => SPECIES.find((s) => s.id === id) ?? SPECIES[0];
