/**
 * The guardians' shared body builder: a skeleton described as named joints, an
 * anatomy described as SDF primitives (sdfMesh.ts) belonging to those bones, meshed
 * once at load into one smooth, watertight skinned body (the same method as the
 * forest's guardians, generalised so every elemental guardian has its own anatomy).
 */
import * as THREE from 'three';
import { basisAlong, BodyField, meshBody, type Prim, type V3 } from '../sdfMesh';

export interface BoneDef {
  name: string;
  /** joint position (bone head) in body space */
  at: V3;
  parent: string | null;
}

export interface Rig {
  readonly bones: THREE.Bone[];
  /** each bone's rest position relative to its parent */
  readonly rest: THREE.Vector3[];
  readonly B: Record<string, number>;
  readonly skeleton: THREE.Skeleton;
  readonly skin: THREE.SkinnedMesh;
  readonly field: BodyField;
  /** rest positions and dominant bone per vertex (sparkles shed from the skin) */
  readonly restPos: Float32Array;
  readonly restSkin: Uint16Array;
}

export const v3 = (p: V3) => new THREE.Vector3(p[0], p[1], p[2]);

/** primitive constructors bound to a skeleton's bone names */
export function primKit(B: Record<string, number>) {
  const bone = (n: string) => {
    const i = B[n];
    if (i === undefined) throw new Error(`no bone ${n}`);
    return i;
  };
  return {
    rc: (a: V3, b: V3, r: number, r2: number, n: string, k = 0.05, extra: Partial<Prim> = {}): Prim => ({ kind: 'rc', a, b, r, r2, k, bone: bone(n), mat: 0, ...extra }),
    sph: (a: V3, r: number, n: string, k = 0.04, extra: Partial<Prim> = {}): Prim => ({ kind: 'rc', a, b: a, r, r2: r, k, bone: bone(n), mat: 0, ...extra }),
    el: (a: V3, rad: V3, dir: V3, n: string, k = 0.08, extra: Partial<Prim> = {}): Prim => ({ kind: 'el', a, rad, basis: basisAlong(dir), r: 0, k, bone: bone(n), mat: 0, ...extra }),
    hollow: (a: V3, r: number, n: string, k = 0.015): Prim => ({ kind: 'sub', a, r, k, bone: bone(n), mat: 0 }),
  };
}

export function boneIndex(defs: BoneDef[]) {
  return Object.fromEntries(defs.map((d, i) => [d.name, i])) as Record<string, number>;
}

/** a skinned body from its bones and primitives; `cell` = voxel size (m) */
export async function buildRig(defs: BoneDef[], prims: Prim[], lo: V3, hi: V3, cell: number, colors: V3[], material: THREE.Material, shadows: boolean): Promise<Rig> {
  const B = boneIndex(defs);
  const field = new BodyField(prims);
  const m = await meshBody(field, lo, hi, cell, colors);
  const geo = bodyGeometry(m);
  const bones: THREE.Bone[] = [];
  const rest: THREE.Vector3[] = [];
  const at = new Map(defs.map((d) => [d.name, d.at]));
  for (const d of defs) {
    const b = new THREE.Bone();
    b.name = d.name;
    const p = v3(d.at);
    if (d.parent) p.sub(v3(at.get(d.parent)!));
    b.position.copy(p);
    b.rotation.order = 'YXZ';
    bones.push(b);
    rest.push(p.clone());
  }
  defs.forEach((d, i) => {
    if (d.parent) bones[B[d.parent]].add(bones[i]);
  });
  const skin = new THREE.SkinnedMesh(geo, material);
  skin.frustumCulled = false;
  skin.castShadow = shadows;
  skin.receiveShadow = shadows;
  for (let i = 0; i < defs.length; i++) if (!defs[i].parent) skin.add(bones[i]);
  skin.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(bones);
  skin.bind(skeleton, new THREE.Matrix4());
  return { bones, rest, B, skeleton, skin, field, restPos: m.position, restSkin: m.skinIndex };
}

/** a coarser copy of a body's surface, skinned to the same skeleton (for fur shells) */
export async function coarseSkin(rig: Rig, lo: V3, hi: V3, cell: number, colors: V3[], material: THREE.Material, furLen: (p: V3) => number) {
  const m = await meshBody(rig.field, lo, hi, cell, colors);
  const geo = bodyGeometry(m);
  const n = m.position.length / 3;
  const fl = new Float32Array(n);
  for (let i = 0; i < n; i++) fl[i] = furLen([m.position[i * 3], m.position[i * 3 + 1], m.position[i * 3 + 2]]);
  geo.setAttribute('aFur', new THREE.BufferAttribute(fl, 1));
  // keep only the triangles that can grow fur: the shell shader discards every
  // fragment whose fur length is below FUR_MIN, so a triangle with all three
  // corners below it never draws a pixel (same picture; a mane or beard covers a
  // small part of the body, so each shell drops most of its triangles)
  geo.setIndex(new THREE.BufferAttribute(furTriangles(m.index, fl), 1));
  const skin = new THREE.SkinnedMesh(geo, material);
  skin.frustumCulled = false;
  skin.bind(rig.skeleton, new THREE.Matrix4());
  return skin;
}

/** the fur shells discard fragments whose fur length is below this (guardian/fur.ts) */
export const FUR_MIN = 0.002;

/** the triangles of `index` with at least one corner whose fur length reaches FUR_MIN */
export function furTriangles(index: ArrayLike<number>, fur: ArrayLike<number>): Uint32Array {
  const out = new Uint32Array(index.length);
  let n = 0;
  for (let i = 0; i + 2 < index.length; i += 3) {
    const a = index[i], b = index[i + 1], c = index[i + 2];
    if (fur[a] >= FUR_MIN || fur[b] >= FUR_MIN || fur[c] >= FUR_MIN) {
      out[n++] = a;
      out[n++] = b;
      out[n++] = c;
    }
  }
  return out.slice(0, n);
}

function bodyGeometry(m: Awaited<ReturnType<typeof meshBody>>) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(m.position, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(m.normal, 3));
  const n = m.color.length / 4;
  const col = new Float32Array(n * 3);
  const ao = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    col[i * 3] = m.color[i * 4];
    col[i * 3 + 1] = m.color[i * 4 + 1];
    col[i * 3 + 2] = m.color[i * 4 + 2];
    ao[i] = m.color[i * 4 + 3];
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('aAO', new THREE.BufferAttribute(ao, 1));
  geo.setAttribute('aBreath', new THREE.BufferAttribute(m.breath, 1));
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(m.skinIndex, 4));
  geo.setAttribute('skinWeight', new THREE.BufferAttribute(m.skinWeight, 4));
  geo.setIndex(new THREE.BufferAttribute(m.index, 1));
  return geo;
}

/** resets every bone to its rest pose (call at the start of each pose) */
export function restPose(rig: Rig) {
  for (let i = 0; i < rig.bones.length; i++) {
    rig.bones[i].position.copy(rig.rest[i]);
    rig.bones[i].quaternion.identity();
  }
}

/** a random point on the skin, where the skeleton has it now (world space) */
export function skinPoint(rig: Rig, out: THREE.Vector3, tmp: THREE.Matrix4) {
  const P = rig.restPos;
  const i = Math.floor(Math.random() * (P.length / 3));
  const b = rig.restSkin[i * 4];
  tmp.multiplyMatrices(rig.bones[b].matrixWorld, rig.skeleton.boneInverses[b]);
  return out.set(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]).applyMatrix4(tmp);
}

export const smooth = (x: number) => {
  const t = Math.min(1, Math.max(0, x));
  return t * t * (3 - 2 * t);
};
