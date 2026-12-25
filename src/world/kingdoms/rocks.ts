/** Rock shapes shared by the kingdoms: smooth, lumpy, every one its own (no facets). */
import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { noise3 } from './noise';

/**
 * a boulder of radius about 1: broad lumps and finer knobs, smooth-shaded;
 * `flatten` squashes it (water-worn stones lie flat; standing stones are
 * stretched by their instance instead)
 */
export function boulderGeometry(seed = 1, flatten = 0.68) {
  const g0 = new THREE.IcosahedronGeometry(1, 3);
  g0.deleteAttribute('normal');
  g0.deleteAttribute('uv');
  const g = mergeVertices(g0, 1e-4);
  g0.dispose();
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    const n = 1 + (noise3(x * 1.3 + seed, y * 1.3, z * 1.3) - 0.5) * 0.55 + (noise3(x * 3.2 - seed, y * 3.2, z * 3.2 + 5) - 0.5) * 0.14;
    p.setXYZ(i, x * n, y * n * flatten, z * n);
  }
  g.computeVertexNormals();
  return g;
}
