/**
 * The Fire kingdom's creature. PYRATHOS, the eternal fire dragon, in the 3D
 * volcano by default (the painted phoenix IGNARA stands in where there is no
 * WebGL); ?phoenix shows IGNARA, ?vorkhal the painted ember dragon VORKHAL. All
 * designs are kept; each kingdom still shows exactly one creature of its own.
 */
export type FireMode = 'pyrathos' | 'phoenix' | 'vorkhal';

export function fireMode(): FireMode {
  if (typeof location === 'undefined') return 'pyrathos';
  const q = new URLSearchParams(location.search);
  return q.has('vorkhal') ? 'vorkhal' : q.has('phoenix') ? 'phoenix' : 'pyrathos';
}

/** the painted ember dragon (VORKHAL) is the fire scene */
export function fireDragon(): boolean {
  return fireMode() === 'vorkhal';
}
