/**
 * The ice NIVARA throws: when the snow leopard roars, a volley of long ice shards
 * bursts out of its roar and flies out toward you, spinning, glinting, slowing, and
 * melting into frost. One instanced mesh (one draw), a fixed pool of shards.
 */
import * as THREE from 'three';

const N = 36;
const LIFE = 1.5;

interface Shard {
  at: THREE.Vector3;
  v: THREE.Vector3;
  spin: THREE.Vector3;
  rot: THREE.Euler;
  age: number;
  size: number;
}

export class IceShards {
  readonly mesh: THREE.InstancedMesh;
  private mat: THREE.MeshPhysicalMaterial;
  private geo: THREE.BufferGeometry;
  private shards: Shard[] = [];
  private next = 0;
  private m4 = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private s = new THREE.Vector3();

  constructor() {
    // a long, six-sided spear of ice, pointed at both ends
    this.geo = new THREE.OctahedronGeometry(1, 0);
    this.geo.scale(0.22, 1, 0.22);
    this.geo.rotateX(Math.PI / 2);
    this.mat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0.75, 0.9, 1.0),
      roughness: 0.05,
      metalness: 0.05,
      clearcoat: 1,
      iridescence: 0.6,
      emissive: new THREE.Color(0.4, 0.75, 1.5),
      emissiveIntensity: 0.9,
      transparent: true,
      opacity: 0.9,
      envMapIntensity: 2.5,
      flatShading: true,
    });
    this.mesh = new THREE.InstancedMesh(this.geo, this.mat, N);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    for (let i = 0; i < N; i++) this.shards.push({ at: new THREE.Vector3(), v: new THREE.Vector3(), spin: new THREE.Vector3(), rot: new THREE.Euler(), age: LIFE, size: 0 });
  }

  /** a volley of `n` shards out of `from`, flying toward `to` in a widening cone */
  throw(from: THREE.Vector3, to: THREE.Vector3, n = 14) {
    const dir = to.clone().sub(from).normalize();
    const side = new THREE.Vector3().crossVectors(dir, new THREE.Vector3(0, 1, 0)).normalize();
    const up = new THREE.Vector3().crossVectors(side, dir).normalize();
    for (let i = 0; i < n; i++) {
      const sh = this.shards[this.next++ % N];
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.4;
      const spread = 0.18 + Math.random() * 0.32;
      sh.at.copy(from).addScaledVector(dir, 0.1 + Math.random() * 0.2);
      sh.v.copy(dir)
        .addScaledVector(side, Math.cos(a) * spread)
        .addScaledVector(up, Math.sin(a) * spread * 0.7 + 0.08)
        .normalize()
        .multiplyScalar(5 + Math.random() * 3.5);
      sh.spin.set(Math.random() - 0.5, Math.random() - 0.5, (Math.random() - 0.5) * 6);
      sh.rot.set(0, 0, Math.random() * Math.PI);
      sh.age = -i * 0.012;
      sh.size = 0.07 + Math.random() * 0.08;
    }
  }

  update(dt: number) {
    let k = 0;
    for (const sh of this.shards) {
      if (sh.age >= LIFE) continue;
      sh.age += dt;
      if (sh.age < 0) continue;
      sh.v.multiplyScalar(Math.exp(-dt * 1.3));
      sh.v.y -= dt * 1.2;
      sh.at.addScaledVector(sh.v, dt);
      sh.rot.z += sh.spin.z * dt;
      // it flies point first, spinning about its length
      const dir = this.s.copy(sh.v).normalize();
      this.q.setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir).multiply(new THREE.Quaternion().setFromEuler(sh.rot));
      const grow = Math.min(1, sh.age / 0.12);
      const melt = 1 - Math.max(0, (sh.age - LIFE * 0.6) / (LIFE * 0.4));
      const sz = sh.size * grow * melt;
      this.m4.compose(sh.at, this.q, new THREE.Vector3(sz, sz, sz * 1.2));
      this.mesh.setMatrixAt(k++, this.m4);
    }
    this.mesh.count = k;
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    this.geo.dispose();
    this.mat.dispose();
  }
}
