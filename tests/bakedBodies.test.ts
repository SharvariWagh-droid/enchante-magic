import { describe, expect, it } from 'vitest';
import { BodyField, meshBodyLocal, type BodyMesh } from '../src/world/creatures/sdfMesh';
import { bakedName, decodeBody, encodeBody } from '../src/world/creatures/bakedBodies';
import { WOLF_COLORS, WOLF_HI, WOLF_LO, wolfBones, wolfPrims } from '../src/world/creatures/wolf/anatomy';

const boneIndex = (defs: { name: string }[]) => Object.fromEntries(defs.map((d, i) => [d.name, i])) as Record<string, number>;
/** gzip and back through the web streams, as the browser reads a baked file */
async function throughGzip(bytes: Uint8Array): Promise<ArrayBuffer> {
  const packed = await new Response(new Blob([bytes as BlobPart]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer();
  return new Response(new Blob([packed]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}

/** the round trip may only lose what the quantisation allows, and nothing structural */
function expectFaithful(a: BodyMesh, b: BodyMesh) {
  const nv = a.position.length / 3;
  expect(b.position.length).toBe(a.position.length);
  expect(Array.from(b.index)).toEqual(Array.from(a.index));
  expect(Array.from(b.skinIndex)).toEqual(Array.from(a.skinIndex));
  let span = 0;
  for (let ax = 0; ax < 3; ax++) {
    let lo = Infinity;
    let hi = -Infinity;
    for (let i = 0; i < nv; i++) {
      lo = Math.min(lo, a.position[i * 3 + ax]);
      hi = Math.max(hi, a.position[i * 3 + ax]);
    }
    span = Math.max(span, hi - lo);
  }
  const cMax = a.color.reduce((m, v) => Math.max(m, v), 0);
  const bMax = a.breath.reduce((m, v) => Math.max(m, v), 1e-6);
  let dp = 0;
  let minDot = 1;
  let dc = 0;
  let dw = 0;
  let db = 0;
  for (let i = 0; i < nv; i++) {
    let dot = 0;
    for (let ax = 0; ax < 3; ax++) {
      dp = Math.max(dp, Math.abs(a.position[i * 3 + ax] - b.position[i * 3 + ax]));
      dot += a.normal[i * 3 + ax] * b.normal[i * 3 + ax];
    }
    minDot = Math.min(minDot, dot);
    for (let k = 0; k < 4; k++) {
      dc = Math.max(dc, Math.abs(a.color[i * 4 + k] - b.color[i * 4 + k]));
      dw = Math.max(dw, Math.abs(a.skinWeight[i * 4 + k] - b.skinWeight[i * 4 + k]));
    }
    db = Math.max(db, Math.abs(a.breath[i] - b.breath[i]));
  }
  // positions to a 65535th of the body's size (well under a tenth of a millimetre)
  expect(dp).toBeLessThan((span / 65535) * 0.51 + 1e-6);
  // normals within a fraction of a degree
  expect(minDot).toBeGreaterThan(0.99995);
  expect(dc).toBeLessThan((cMax / 65535) * 0.51 + 1e-6);
  expect(db).toBeLessThan((bMax / 65535) * 0.51 + 1e-6);
  // bone weights to about 1/255, renormalised
  expect(dw).toBeLessThan(2.5 / 255);
}

describe('baked bodies (the guardians meshed ahead of time)', () => {
  it('a real guardian body survives the round trip through the file', async () => {
    const defs = wolfBones();
    const field = new BodyField(wolfPrims(boneIndex(defs)));
    const m = await meshBodyLocal(field, WOLF_LO, WOLF_HI, 0.03, WOLF_COLORS);
    expect(m.position.length).toBeGreaterThan(3000);
    const back = decodeBody(await throughGzip(encodeBody(m)));
    expectFaithful(m, back);
    // every vertex's weights still sum to one
    for (let i = 0; i < back.skinWeight.length; i += 4) expect(back.skinWeight[i] + back.skinWeight[i + 1] + back.skinWeight[i + 2] + back.skinWeight[i + 3]).toBeCloseTo(1, 5);
  }, 60000);

  it('a body too big for 16-bit indices keeps every index', () => {
    const nv = 70000;
    let s = 1;
    const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    const position = Float32Array.from({ length: nv * 3 }, () => rnd() * 2 - 1);
    const normal = new Float32Array(nv * 3);
    for (let i = 0; i < nv; i++) {
      const v = [rnd() - 0.5, rnd() - 0.5, rnd() - 0.5];
      const l = Math.hypot(v[0], v[1], v[2]) || 1;
      normal.set([v[0] / l, v[1] / l, v[2] / l], i * 3);
    }
    const color = Float32Array.from({ length: nv * 4 }, () => rnd());
    const skinIndex = Uint16Array.from({ length: nv * 4 }, () => Math.floor(rnd() * 40));
    const skinWeight = new Float32Array(nv * 4);
    for (let i = 0; i < nv; i++) {
      const w = [rnd(), rnd(), rnd(), rnd()];
      const t = w[0] + w[1] + w[2] + w[3];
      skinWeight.set(w.map((x) => x / t), i * 4);
    }
    const breath = Float32Array.from({ length: nv }, () => rnd());
    const index = Uint32Array.from({ length: 3 * 9000 }, () => Math.floor(rnd() * nv));
    index[0] = nv - 1;
    const m: BodyMesh = { position, normal, color, skinIndex, skinWeight, breath, index };
    const bytes = encodeBody(m);
    expectFaithful(m, decodeBody(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer));
  });

  it('refuses anything that is not a baked body', () => {
    expect(() => decodeBody(new ArrayBuffer(16))).toThrow();
    expect(() => decodeBody(new Uint32Array(64).buffer)).toThrow();
  });

  it('names its files without colons (not allowed in file names on Windows)', () => {
    expect(bakedName(1, '19785:1g1vy7g:qiftca')).toBe('1-19785-1g1vy7g-qiftca.bin');
  });
});
