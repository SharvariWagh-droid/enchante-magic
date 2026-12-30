/**
 * Atmosphere presets: what the air of each world looks like.
 *
 * The cinematic compositor draws them on the GPU over the world behind the
 * magician (never over the magician's corner): drifting mist, light shafts
 * from the world's own bright light (plus a sky light), floating motes and,
 * in the cold night worlds, an aurora. All values are display-referred
 * (0..1 colours).
 */
export interface Atmosphere {
  /** mist: colour, strength, how high it climbs (0 = ground only, 1 = whole sky), drift speed */
  mist: [number, number, number];
  mistAmount: number;
  mistHeight: number;
  mistSpeed: number;
  /** light shafts: strength, colour, the sky light's position (uv, y up) and size */
  rays: number;
  rayColor: [number, number, number];
  raySource: [number, number];
  raySun: number;
  /** motes: colour, density, size (px at 720p), vertical speed (+ rises, − falls), sway */
  motes: [number, number, number];
  moteAmount: number;
  moteSize: number;
  moteRise: number;
  moteSway: number;
  /** aurora curtains in the upper sky (0 = none) */
  aurora: number;
  auroraA: [number, number, number];
  auroraB: [number, number, number];
  /** aerial depth: the far air lifts dark tones toward this colour */
  haze: [number, number, number];
  hazeAmount: number;
}

const base: Atmosphere = {
  mist: [0.5, 0.45, 0.6],
  mistAmount: 0,
  mistHeight: 0.35,
  mistSpeed: 0.03,
  rays: 0,
  rayColor: [1, 0.9, 0.75],
  raySource: [0.5, 1.05],
  raySun: 0,
  motes: [1, 0.9, 0.7],
  moteAmount: 0,
  moteSize: 2.2,
  moteRise: 0.02,
  moteSway: 0.01,
  aurora: 0,
  auroraA: [0.3, 1, 0.65],
  auroraB: [0.6, 0.35, 1],
  haze: [0.2, 0.15, 0.3],
  hazeAmount: 0,
};

const P = (o: Partial<Atmosphere>): Atmosphere => ({ ...base, ...o });

export const ATMOSPHERES: Record<string, Atmosphere> = {
  // the volcano: smoke above, rising embers, heat light from the crater
  fire: P({
    mist: [0.32, 0.12, 0.08], mistAmount: 0.5, mistHeight: 0.85, mistSpeed: 0.05,
    rays: 0.55, rayColor: [1, 0.48, 0.18], raySource: [0.5, 0.55], raySun: 0,
    motes: [1, 0.55, 0.18], moteAmount: 0.9, moteSize: 2.4, moteRise: 0.09, moteSway: 0.025,
    haze: [0.28, 0.08, 0.05], hazeAmount: 0.25,
  }),
  // the frozen night: aurora, falling snow, cold ground mist
  ice: P({
    mist: [0.75, 0.82, 0.95], mistAmount: 0.42, mistHeight: 0.3, mistSpeed: 0.025,
    rays: 0.25, rayColor: [0.75, 0.85, 1], raySource: [0.5, 1.05], raySun: 0.35,
    motes: [0.92, 0.96, 1], moteAmount: 0.9, moteSize: 2.6, moteRise: -0.05, moteSway: 0.03,
    aurora: 1.15, auroraA: [0.35, 1, 0.75], auroraB: [0.55, 0.45, 1],
    haze: [0.35, 0.45, 0.65], hazeAmount: 0.2,
  }),
  // under the sea: shafts of light from the surface, drifting plankton
  water: P({
    mist: [0.1, 0.35, 0.5], mistAmount: 0.35, mistHeight: 0.55, mistSpeed: 0.02,
    rays: 0.75, rayColor: [0.55, 0.9, 1], raySource: [0.42, 1.08], raySun: 0.7,
    motes: [0.7, 0.95, 1], moteAmount: 0.7, moteSize: 2, moteRise: 0.015, moteSway: 0.04,
    haze: [0.05, 0.25, 0.38], hazeAmount: 0.3,
  }),
  // the old forest: golden light through the canopy, pollen, green mist
  nature: P({
    mist: [0.4, 0.62, 0.42], mistAmount: 0.4, mistHeight: 0.4, mistSpeed: 0.02,
    rays: 0.8, rayColor: [1, 0.9, 0.6], raySource: [0.22, 1.08], raySun: 0.75,
    motes: [1, 0.92, 0.55], moteAmount: 0.8, moteSize: 2.2, moteRise: 0.012, moteSway: 0.03,
    haze: [0.12, 0.25, 0.15], hazeAmount: 0.22,
  }),
  // the storm: rolling cloud above, blown sparks
  lightning: P({
    mist: [0.28, 0.3, 0.5], mistAmount: 0.6, mistHeight: 0.95, mistSpeed: 0.07,
    rays: 0.35, rayColor: [0.7, 0.8, 1], raySource: [0.5, 0.7], raySun: 0,
    motes: [0.75, 0.85, 1], moteAmount: 0.55, moteSize: 1.8, moteRise: -0.02, moteSway: 0.12,
    haze: [0.12, 0.14, 0.3], hazeAmount: 0.25,
  }),
  // the butterfly garden by day: warm sun shafts and pollen
  garden: P({
    mist: [1, 0.92, 0.75], mistAmount: 0.12, mistHeight: 0.5, mistSpeed: 0.015,
    rays: 0.5, rayColor: [1, 0.92, 0.7], raySource: [0.78, 1.08], raySun: 0.6,
    motes: [1, 0.95, 0.7], moteAmount: 0.6, moteSize: 2, moteRise: 0.01, moteSway: 0.03,
  }),
  // the lantern festival: warm night, ground mist, a faint aurora
  lanterns: P({
    mist: [0.45, 0.28, 0.35], mistAmount: 0.32, mistHeight: 0.28, mistSpeed: 0.02,
    rays: 0.3, rayColor: [1, 0.7, 0.4], raySource: [0.5, 0.6], raySun: 0,
    motes: [1, 0.75, 0.4], moteAmount: 0.45, moteSize: 2, moteRise: 0.02, moteSway: 0.02,
    aurora: 0.3, auroraA: [0.5, 0.35, 1], auroraB: [1, 0.45, 0.7],
  }),
  // the secret world behind the mirror: an ice palace, sparkling air
  mirror: P({
    mist: [0.75, 0.8, 0.95], mistAmount: 0.28, mistHeight: 0.35, mistSpeed: 0.02,
    rays: 0.4, rayColor: [0.85, 0.9, 1], raySource: [0.5, 1.05], raySun: 0.45,
    motes: [0.95, 0.97, 1], moteAmount: 0.6, moteSize: 2, moteRise: -0.02, moteSway: 0.02,
  }),
  // the rose: a moonbeam from above, dust in the light, violet floor mist
  rose: P({
    mist: [0.4, 0.25, 0.55], mistAmount: 0.4, mistHeight: 0.3, mistSpeed: 0.015,
    rays: 0.65, rayColor: [0.85, 0.8, 1], raySource: [0.5, 1.1], raySun: 0.6,
    motes: [0.95, 0.88, 1], moteAmount: 0.5, moteSize: 1.8, moteRise: -0.006, moteSway: 0.02,
    haze: [0.18, 0.1, 0.28], hazeAmount: 0.2,
  }),
  // the Eternal Awakening: violet night, gold dust, a soft aurora, low mist
  finale: P({
    mist: [0.42, 0.32, 0.6], mistAmount: 0.3, mistHeight: 0.26, mistSpeed: 0.02,
    rays: 0.45, rayColor: [1, 0.86, 0.6], raySource: [0.5, 1.08], raySun: 0.4,
    motes: [1, 0.88, 0.6], moteAmount: 0.55, moteSize: 2, moteRise: 0.012, moteSway: 0.025,
    aurora: 0.45, auroraA: [0.45, 0.9, 1], auroraB: [0.75, 0.45, 1],
    haze: [0.16, 0.1, 0.28], hazeAmount: 0.2,
  }),
  // deep space: star dust only (the photograph is the sky)
  universe: P({
    motes: [0.9, 0.92, 1], moteAmount: 0.35, moteSize: 1.6, moteRise: 0.004, moteSway: 0.004,
  }),
};

export function atmosphereFor(id: string): Atmosphere | null {
  return ATMOSPHERES[id] ?? null;
}
