/**
 * Meshes guardian bodies off the main thread (see meshBody in sdfMesh.ts): the
 * signed distance field is rebuilt here from its primitives (plain data), meshed,
 * and the typed arrays are handed back without copying.
 */
import { BodyField, meshBodyLocal, type Prim, type V3 } from './sdfMesh';

interface Job {
  id: number;
  prims: Prim[];
  lo: V3;
  hi: V3;
  cell: number;
  matColor: V3[];
}

self.onmessage = async (e: MessageEvent<Job>) => {
  const { id, prims, lo, hi, cell, matColor } = e.data;
  try {
    const mesh = await meshBodyLocal(new BodyField(prims), lo, hi, cell, matColor);
    const transfer = [mesh.position, mesh.normal, mesh.color, mesh.skinIndex, mesh.skinWeight, mesh.breath, mesh.index].map((a) => a.buffer as ArrayBuffer);
    (self as unknown as Worker).postMessage({ id, mesh }, transfer);
  } catch (err) {
    (self as unknown as Worker).postMessage({ id, error: String(err) });
  }
};
