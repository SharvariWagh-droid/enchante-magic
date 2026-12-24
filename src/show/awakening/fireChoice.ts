/**
 * The Fire kingdom's creature. IGNARA, the volcano phoenix, by default;
 * VORKHAL, the ember dragon, with ?vorkhal in the address. Both designs are
 * kept; each kingdom still shows exactly one creature of its own.
 */
export function fireDragon(): boolean {
  return typeof location !== 'undefined' && new URLSearchParams(location.search).has('vorkhal');
}
