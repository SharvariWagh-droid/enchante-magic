/**
 * Bakes the guardians' bodies (see src/world/creatures/bakedBodies.ts): builds every
 * default guardian at the given quality tiers exactly as its kingdom does, and
 * writes each body meshed on the way to public/bodies (gzip). A body baked before
 * is read back instead of meshed again. For each tier it writes bodies-<tier>.json
 * (the mesher's version and the keys that tier needs); prepare-assets.mjs merges
 * those into the manifest the app reads (index.json).
 *
 * Run by scripts/prepare-assets.mjs (one process per tier, side by side):
 *   node node_modules/vite-node/vite-node.mjs scripts/bake-bodies.ts 1
 */
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync, gzipSync } from 'node:zlib';

const root = process.cwd();
if (!existsSync(join(root, 'package.json'))) throw new Error('run from the project folder');
const out = join(root, 'public/bodies');
const tiers = process.argv
  .slice(2)
  .filter((a) => /^[012]$/.test(a))
  .map(Number);
if (!tiers.length) throw new Error('which tier? (0, 1 or 2)');

// The guardians paint a few textures in code (hair, irises); their pixels are not
// needed to mesh a body, so the canvas they draw on is a stand-in that ignores it all.
const gradient = { addColorStop() {} };
function standInContext() {
  const store: Record<string | symbol, unknown> = {};
  return new Proxy(store, {
    get(t, k) {
      if (k in t) return t[k];
      if (k === 'getImageData' || k === 'createImageData')
        return (...a: number[]) => {
          const [w, h] = a.length >= 4 ? [a[2], a[3]] : [a[0], a[1]];
          return { width: w, height: h, data: new Uint8ClampedArray(Math.max(4, (w | 0) * (h | 0) * 4)) };
        };
      if (k === 'measureText') return () => ({ width: 0 });
      return () => gradient;
    },
    set(t, k, v) {
      t[k] = v;
      return true;
    },
  });
}
(globalThis as Record<string, unknown>).document = {
  createElement: () => ({ width: 1, height: 1, style: {}, getContext: () => standInContext() }),
};

const { setBodyHooks, MESHER_VERSION } = await import('../src/world/creatures/sdfMesh');
const { bakedName, decodeBody, encodeBody } = await import('../src/world/creatures/bakedBodies');
const { qualityFor } = await import('../src/world/Kingdom');
const { Pyrathos } = await import('../src/world/creatures/eastern/Pyrathos');
const { IceFox } = await import('../src/world/creatures/fox/IceFox');
const { SnowLeopard } = await import('../src/world/creatures/leopard/SnowLeopard');
const { Alicorn } = await import('../src/world/creatures/alicorn/Alicorn');
const { StormWolf } = await import('../src/world/creatures/wolf/StormWolf');

interface Buildable {
  build(q: ReturnType<typeof qualityFor>): Promise<void>;
  dispose(): void;
}
/** the default guardians, as their kingdoms build them */
const guardians: [string, () => Buildable][] = [
  ['PYRATHOS', () => new Pyrathos('fire')],
  ['NERATHYS', () => new Pyrathos('sea')],
  ['NIVARA', () => new SnowLeopard()],
  ['NIVARA-fox', () => new IceFox()],
  ['SYLVARA', () => new Alicorn('sylvan')],
  ['KERAVYN', () => new StormWolf()],
];

mkdirSync(out, { recursive: true });
for (const tier of tiers) {
  const wanted = new Set<string>();
  let made = 0;
  let kept = 0;
  setBodyHooks({
    requested: (key) => void wanted.add(key),
    lookup(key) {
      const f = join(out, bakedName(MESHER_VERSION, key));
      if (!existsSync(f)) return null;
      try {
        const b = gunzipSync(readFileSync(f));
        const m = decodeBody(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
        kept++;
        return m;
      } catch {
        // half-written by a tier baking beside this one, or damaged: mesh it again
        return null;
      }
    },
    built(key, m) {
      // written under a temporary name, then renamed: a reader never sees half a body
      const f = join(out, bakedName(MESHER_VERSION, key));
      const tmp = `${f}.${process.pid}.tmp`;
      writeFileSync(tmp, gzipSync(encodeBody(m), { level: 9 }));
      renameSync(tmp, f);
      made++;
    },
  });
  const q = qualityFor(tier);
  for (const [name, make] of guardians) {
    const t0 = performance.now();
    const g = make();
    await g.build(q);
    g.dispose();
    console.log(`[bake] tier ${tier}  ${name.padEnd(9)} ${((performance.now() - t0) / 1000).toFixed(1)} s`);
  }
  setBodyHooks(null);
  writeFileSync(join(out, `bodies-${tier}.json`), JSON.stringify({ version: MESHER_VERSION, keys: [...wanted] }));
  console.log(`[bake] tier ${tier}: ${wanted.size} bodies (${made} meshed, ${kept} already baked)`);
}
