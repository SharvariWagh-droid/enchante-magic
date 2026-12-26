/**
 * KAELUM's storm marks (the reference: a charcoal wolf branded with glowing blue runes,
 * lightning crackling over its body, an ornate dark collar):
 *
 *   - runes of storm-light on its chest, shoulders, forelegs, thighs and hind legs,
 *     laid on the surface of its fur (each found by marching in to the body's own
 *     distance field), riding their bones, pulsing with its glow;
 *   - lightning crackling between and around them: jagged arcs, redrawn many times a
 *     second, flickering in and out;
 *   - a collar of dark engraved metal round its neck, studded, with runes that glow
 *     and a blue storm-gem at its throat.
 */
import * as THREE from 'three';
import type { V3 } from '../sdfMesh';
import { armorTextures } from '../leopard/armorTextures';
import type { Rig } from '../guardian/rig';
import { v3, type BoneDef } from '../guardian/rig';

/** where the runes sit: the bone, a point near the body, the way the surface faces, its size and glyph */
interface Site {
  bone: string;
  at: V3;
  n: V3;
  size: number;
  glyph: number;
}

function sites(): Site[] {
  const out: Site[] = [{ bone: 'chest', at: [0, 0.74, 0.6], n: [0, -0.1, 1], size: 0.22, glyph: 0 }];
  for (const s of [-1, 1] as const) {
    const L = s < 0 ? 'L' : 'R';
    out.push(
      { bone: `sh${L}`, at: [s * 0.2, 0.74, 0.36], n: [s, 0.15, 0.25], size: 0.19, glyph: 1 },
      { bone: `el${L}`, at: [s * 0.13, 0.34, 0.33], n: [s * 0.55, 0, 0.85], size: 0.1, glyph: 2 },
      { bone: `hp${L}`, at: [s * 0.2, 0.68, -0.44], n: [s, 0.1, 0], size: 0.19, glyph: 3 },
      { bone: `kn${L}`, at: [s * 0.16, 0.36, -0.42], n: [s, 0, 0.1], size: 0.09, glyph: 2 },
    );
  }
  return out;
}

/** four glyphs of storm-light, side by side in one texture */
function runeTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const x = c.getContext('2d')!;
  x.fillStyle = '#000';
  x.fillRect(0, 0, 512, 128);
  x.strokeStyle = 'rgb(170,225,255)';
  x.shadowColor = 'rgb(60,160,255)';
  x.shadowBlur = 10;
  x.lineWidth = 5;
  x.lineCap = 'round';
  x.lineJoin = 'round';
  const path = (ox: number, pts: number[][]) => {
    for (const seg of pts) {
      x.beginPath();
      for (let i = 0; i < seg.length; i += 2) {
        if (i) x.lineTo(ox + seg[i], seg[i + 1]);
        else x.moveTo(ox + seg[i], seg[i + 1]);
      }
      x.stroke();
    }
  };
  // 0: a ring round a lightning bolt, with four ticks (the chest's great sigil)
  x.beginPath();
  x.arc(64, 64, 46, 0, Math.PI * 2);
  x.stroke();
  path(0, [
    [70, 26, 52, 66, 72, 62, 56, 102],
    [64, 6, 64, 18],
    [64, 110, 64, 122],
    [6, 64, 18, 64],
    [110, 64, 122, 64],
  ]);
  // 1: a stave with forked branches (the shoulders)
  path(128, [
    [64, 10, 64, 118],
    [64, 34, 34, 14],
    [64, 34, 94, 14],
    [64, 64, 36, 84],
    [64, 64, 92, 84],
    [44, 108, 84, 108],
  ]);
  // 2: a zigzag between two bars (the legs)
  path(256, [
    [30, 14, 98, 14],
    [76, 22, 44, 54, 84, 72, 50, 106],
    [30, 114, 98, 114],
  ]);
  // 3: a diamond crossed by a bolt (the thighs)
  path(384, [
    [64, 10, 112, 64, 64, 118, 16, 64, 64, 10],
    [74, 30, 54, 64, 74, 64, 54, 98],
  ]);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class StormMarks {
  private runeMat: THREE.MeshBasicMaterial | null = null;
  private arcMat: THREE.LineBasicMaterial | null = null;
  private collarGlow: THREE.MeshPhysicalMaterial[] = [];
  private arcs: { geo: THREE.BufferGeometry; c: THREE.Vector3; t1: THREE.Vector3; t2: THREE.Vector3; n: THREE.Vector3; r: number; next: number; on: boolean; lines: THREE.LineSegments }[] = [];
  private disposables: { dispose(): void }[] = [];

  build(rig: Rig, defs: BoneDef[], B: Record<string, number>, fur: (p: V3) => number) {
    const tex = runeTexture();
    const runeMat = new THREE.MeshBasicMaterial({
      map: tex,
      color: new THREE.Color(0.5, 0.85, 1.8),
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -4,
    });
    const arcMat = new THREE.LineBasicMaterial({ color: new THREE.Color(0.7, 0.9, 2.0), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
    this.runeMat = runeMat;
    this.arcMat = arcMat;
    this.disposables.push(tex, runeMat, arcMat);

    const field = rig.field;
    for (const s of sites()) {
      // march in from outside along the surface normal until we reach the body
      const n = v3(s.n).normalize();
      const p = v3(s.at).addScaledVector(n, 0.35);
      for (let i = 0; i < 70; i++) {
        const d = field.dist([p.x, p.y, p.z]);
        if (d < 0.002) break;
        p.addScaledVector(n, -Math.max(0.002, Math.min(d, 0.02)));
      }
      const g = field.grad([p.x, p.y, p.z]);
      const gn = new THREE.Vector3(g[0], g[1], g[2]);
      if (gn.lengthSq() > 1e-8) n.lerp(gn.normalize(), 0.6).normalize();
      p.addScaledVector(n, fur([p.x, p.y, p.z]) * 0.75 + 0.004);
      const boneAt = v3(defs[B[s.bone]].at);
      const plane = new THREE.PlaneGeometry(s.size, s.size);
      const uv = plane.attributes.uv as THREE.BufferAttribute;
      for (let i = 0; i < uv.count; i++) uv.setX(i, (s.glyph + uv.getX(i)) / 4);
      const m = new THREE.Mesh(plane, runeMat);
      m.position.copy(p).sub(boneAt);
      m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), n);
      m.renderOrder = 12;
      m.frustumCulled = false;
      rig.bones[B[s.bone]].add(m);
      this.disposables.push(plane);

      // the lightning that crackles round it (two jagged arcs, in the bone's space)
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(2 * 10 * 2 * 3), 3));
      const lines = new THREE.LineSegments(geo, arcMat);
      lines.frustumCulled = false;
      lines.renderOrder = 13;
      rig.bones[B[s.bone]].add(lines);
      const t1 = new THREE.Vector3(0, 1, 0).cross(n);
      if (t1.lengthSq() < 1e-4) t1.set(1, 0, 0);
      t1.normalize();
      const t2 = n.clone().cross(t1).normalize();
      this.arcs.push({ geo, c: m.position.clone().addScaledVector(n, 0.006), t1, t2, n, r: s.size * 0.9, next: 0, on: false, lines });
      this.disposables.push(geo);
    }
    this.buildCollar(rig, defs, B);
  }

  /** a collar of dark engraved metal, studded, glowing runes, a storm-gem at the throat */
  private buildCollar(rig: Rig, defs: BoneDef[], B: Record<string, number>) {
    const tex = armorTextures();
    this.disposables.push(...tex.all);
    const metal = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0.24, 0.24, 0.28),
      bumpMap: tex.engrave,
      bumpScale: 1.5,
      metalness: 0.9,
      roughness: 0.32,
      clearcoat: 0.6,
      clearcoatRoughness: 0.25,
      emissive: new THREE.Color(0.3, 0.7, 1.6),
      emissiveMap: tex.runes,
      emissiveIntensity: 0.5,
      envMapIntensity: 1.8,
    });
    const studMat = new THREE.MeshPhysicalMaterial({ color: new THREE.Color(0.55, 0.57, 0.62), metalness: 1, roughness: 0.25, envMapIntensity: 2 });
    const gemMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0.05, 0.25, 0.9),
      roughness: 0.1,
      clearcoat: 1,
      emissive: new THREE.Color(0.15, 0.5, 1.6),
      emissiveIntensity: 1,
      flatShading: true,
      envMapIntensity: 0.6,
    });
    this.collarGlow = [metal, gemMat];
    this.disposables.push(metal, studMat, gemMat);

    const collar = new THREE.Group();
    // round the middle of the neck, square to it, outside the ruff
    collar.position.copy(v3([0, 1.02, 0.615])).sub(v3(defs[B.neck].at));
    collar.rotation.set(-0.7, 0, 0);
    const R = 0.172;
    const bandGeo = new THREE.CylinderGeometry(R, R * 1.04, 0.06, 48, 1, true);
    bandGeo.rotateX(Math.PI / 2);
    const band = new THREE.Mesh(bandGeo, metal);
    band.scale.set(1, 0.96, 1);
    const rimGeo = new THREE.TorusGeometry(R * 1.03, 0.008, 8, 48);
    const rimA = new THREE.Mesh(rimGeo, studMat);
    rimA.position.z = 0.03;
    const rimB = new THREE.Mesh(rimGeo, studMat);
    rimB.position.z = -0.03;
    rimB.scale.setScalar(1.03);
    collar.add(band, rimA, rimB);
    // studs: short pyramids round it, pointing out
    const studGeo = new THREE.ConeGeometry(0.014, 0.038, 4, 1);
    const studs = new THREE.InstancedMesh(studGeo, studMat, 14);
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      const dir = new THREE.Vector3(Math.cos(a), Math.sin(a) * 0.96, 0);
      q.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
      m4.compose(dir.clone().multiplyScalar(R * 1.06 + 0.01), q, new THREE.Vector3(1, 1, 1));
      studs.setMatrixAt(i, m4);
    }
    collar.add(studs);
    // the medallion and its gem, at the throat
    const medGeo = new THREE.CylinderGeometry(0.045, 0.045, 0.014, 6);
    const med = new THREE.Mesh(medGeo, metal);
    med.position.set(0, -R * 1.08, 0.0);
    med.rotation.set(0, 0, 0);
    const gemGeo = new THREE.OctahedronGeometry(1, 0);
    const gem = new THREE.Mesh(gemGeo, gemMat);
    gem.position.set(0, -R * 1.08 - 0.012, 0.004);
    gem.scale.set(0.024, 0.034, 0.014);
    collar.add(med, gem);
    collar.traverse((o) => (o.frustumCulled = false));
    rig.bones[B.neck].add(collar);
    this.disposables.push(bandGeo, rimGeo, studGeo, medGeo, gemGeo, studs);
  }

  /** glow: the storm in it (0 … 1); surge: the howl; reveal: how far it has materialised */
  update(t: number, glow: number, surge: number, reveal: number) {
    const k = reveal > 0.55 ? Math.min(1, (reveal - 0.55) / 0.3) : 0;
    const flick = 0.85 + 0.15 * Math.sin(t * 31) * Math.sin(t * 7.7);
    if (this.runeMat) this.runeMat.opacity = k * (0.55 + 0.35 * glow + 0.4 * surge) * flick;
    this.collarGlow.forEach((m, i) => (m.emissiveIntensity = (i ? 0.9 : 0.35) + (i ? 2 : 1.4) * Math.max(glow * 0.6, surge)));
    if (this.arcMat) this.arcMat.opacity = k * Math.min(1, 0.6 + 0.6 * glow + surge);
    const rate = 0.35 + 0.5 * glow + surge;
    for (const a of this.arcs) {
      if (t < a.next) continue;
      a.on = Math.random() < rate;
      a.next = t + 0.05 + Math.random() * 0.12;
      a.lines.visible = a.on && k > 0;
      if (!a.on) continue;
      const pos = a.geo.attributes.position as THREE.BufferAttribute;
      let w = 0;
      const pt = new THREE.Vector3();
      const prev = new THREE.Vector3();
      for (let arc = 0; arc < 2; arc++) {
        // from near the rune's centre out past its edge, jagged, hugging the fur
        const a0 = Math.random() * Math.PI * 2;
        const a1 = a0 + (Math.random() - 0.5) * 2.2;
        const r0 = a.r * 0.15 * Math.random();
        const r1 = a.r * (0.7 + 0.6 * Math.random());
        for (let i = 0; i <= 10; i++) {
          const u = i / 10;
          const ang = a0 + (a1 - a0) * u;
          const rr = r0 + (r1 - r0) * u;
          const j = i === 0 || i === 10 ? 0 : (Math.random() - 0.5) * a.r * 0.35;
          pt.copy(a.c)
            .addScaledVector(a.t1, Math.cos(ang) * rr + j)
            .addScaledVector(a.t2, Math.sin(ang) * rr - j * 0.5)
            .addScaledVector(a.n, Math.random() * 0.01);
          if (i > 0) {
            pos.setXYZ(w++, prev.x, prev.y, prev.z);
            pos.setXYZ(w++, pt.x, pt.y, pt.z);
          }
          prev.copy(pt);
        }
      }
      pos.needsUpdate = true;
    }
  }

  dispose() {
    for (const d of this.disposables) d.dispose();
    this.disposables = [];
    this.arcs = [];
  }
}
