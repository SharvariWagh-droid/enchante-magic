/**
 * The cinematic compositor: the final picture of the show is assembled here, in
 * one WebGL frame, instead of the 2D stage showing through a transparent 3D layer.
 *
 *   1. the 2D stage (camera, scenes, the person cut-out, every 2D effect, Pip) is
 *      drawn as a texture onto the GL canvas;
 *   2. the 3D scene (creatures, flowers, butterflies) is drawn over it exactly as
 *      before (same tone mapping, same blending);
 *   3. that picture is copied, and a bloom pyramid is built from its bright,
 *      COLOURED parts (magic, not white walls);
 *   4. the final pass adds:
 *      - LIGHT SPILL: the widest level of the bloom (a very soft map of where the
 *        magic light is) multiplies the picture, so fire tints you and the room
 *        orange, ice blue-white, a nebula violet. Every spell gets this for free;
 *      - the bloom itself (glow around bright magic);
 *      - one colour grade for everything (midnight-blue shadows, warm highlights,
 *        a gentle contrast curve, highlight roll-off), so photos, paintings and 3D
 *        read as one world;
 *      - a vignette toward obsidian, fine film grain, dithering.
 *
 * Everything is display-referred (the 2D stage is already in display colours), so
 * with the effects turned to zero the picture is the original stage.
 * Cost: one stage-sized texture upload, one copy, two full-screen passes, and a
 * bloom pyramid at ½ (high) or ¼ (medium) resolution. The low tier does not use it.
 */
import * as THREE from 'three';

const VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

const BLIT_FS = /* glsl */ `
uniform sampler2D tMap;
varying vec2 vUv;
void main() {
  gl_FragColor = vec4(texture2D(tMap, vUv).rgb, 1.0);
}`;

/** bright, coloured parts of the picture → the first bloom level */
const PREFILTER_FS = /* glsl */ `
uniform sampler2D tMap;
uniform vec2 uTexel;      // source texel size
uniform float uThreshold;
uniform float uKnee;
varying vec2 vUv;
vec3 pick(vec2 uv) {
  vec3 c = texture2D(tMap, uv).rgb;
  float m = max(c.r, max(c.g, c.b));
  float n = min(c.r, min(c.g, c.b));
  float sat = m > 1e-3 ? (m - n) / m : 0.0;
  // soft threshold on the brightest channel
  float soft = clamp(m - uThreshold + uKnee, 0.0, 2.0 * uKnee);
  soft = soft * soft / (4.0 * uKnee + 1e-4);
  float w = max(soft, m - uThreshold) / max(m, 1e-4);
  // magic is coloured; a white wall or a lamp glows far less
  w *= mix(0.03, 1.0, smoothstep(0.18, 0.62, sat));
  return c * w;
}
void main() {
  vec2 o = uTexel;
  // 4 bilinear taps = a 4x4 box: no shimmering on small bright sparks
  vec3 c = pick(vUv + vec2(-o.x, -o.y)) + pick(vUv + vec2(o.x, -o.y)) + pick(vUv + vec2(-o.x, o.y)) + pick(vUv + vec2(o.x, o.y));
  gl_FragColor = vec4(c * 0.25, 1.0);
}`;

/** dual-filter downsample (centre + 4 diagonals) */
const DOWN_FS = /* glsl */ `
uniform sampler2D tMap;
uniform vec2 uTexel;
varying vec2 vUv;
void main() {
  vec2 o = uTexel;
  vec3 c = texture2D(tMap, vUv).rgb * 4.0;
  c += texture2D(tMap, vUv + vec2(-o.x, -o.y)).rgb;
  c += texture2D(tMap, vUv + vec2(o.x, -o.y)).rgb;
  c += texture2D(tMap, vUv + vec2(-o.x, o.y)).rgb;
  c += texture2D(tMap, vUv + vec2(o.x, o.y)).rgb;
  gl_FragColor = vec4(c * 0.125, 1.0);
}`;

/** tent upsample of the coarser level + this level */
const UP_FS = /* glsl */ `
uniform sampler2D tCoarse;
uniform sampler2D tFine;
uniform vec2 uTexel;      // coarse texel size
uniform float uScatter;
varying vec2 vUv;
void main() {
  vec2 o = uTexel;
  vec3 c = texture2D(tCoarse, vUv).rgb * 4.0;
  c += (texture2D(tCoarse, vUv + vec2(-o.x, 0.0)).rgb + texture2D(tCoarse, vUv + vec2(o.x, 0.0)).rgb
      + texture2D(tCoarse, vUv + vec2(0.0, -o.y)).rgb + texture2D(tCoarse, vUv + vec2(0.0, o.y)).rgb) * 2.0;
  c += texture2D(tCoarse, vUv + vec2(-o.x, -o.y)).rgb + texture2D(tCoarse, vUv + vec2(o.x, -o.y)).rgb
     + texture2D(tCoarse, vUv + vec2(-o.x, o.y)).rgb + texture2D(tCoarse, vUv + vec2(o.x, o.y)).rgb;
  gl_FragColor = vec4(texture2D(tFine, vUv).rgb + c / 16.0 * uScatter, 1.0);
}`;

const FINAL_FS = /* glsl */ `
uniform sampler2D tScene;
uniform sampler2D tBloom;
uniform sampler2D tSpill;
uniform float uBloom;
uniform float uSpill;
uniform float uGrade;
uniform float uExposure;
uniform float uVignette;
uniform float uGrain;
uniform float uTime;
uniform vec2 uRes;
varying vec2 vUv;

float hash(vec2 p) {
  p = fract(p * vec2(443.897, 441.423));
  p += dot(p, p.yx + 19.19);
  return fract((p.x + p.y) * p.x);
}

void main() {
  vec3 c = texture2D(tScene, vUv).rgb;
  vec3 bloom = texture2D(tBloom, vUv).rgb;
  vec3 spill = texture2D(tSpill, vUv).rgb;

  // magic light falls on the room and on you: each surface takes the light's colour
  // in proportion to its own (a dark coat stays dark, a face lights up)
  // (the light falls on surfaces, not on the light itself: bright coloured pixels are
  // the magic, and lighting them by their own glow would flatten a flame to one colour)
  float lc0 = dot(c, vec3(0.2126, 0.7152, 0.0722));
  float c0m = max(c.r, max(c.g, c.b));
  float c0sat = c0m > 1e-3 ? (c0m - min(c.r, min(c.g, c.b))) / c0m : 0.0;
  float emitter = smoothstep(0.35, 0.8, c0m) * smoothstep(0.3, 0.75, c0sat);
  vec3 col = c + c * min(spill * uSpill, vec3(1.6)) * (1.0 - emitter);
  // the glow surrounds bright magic rather than covering it (keeps the licks of a flame)
  col += bloom * uBloom * (1.0 - 0.65 * clamp(lc0, 0.0, 1.0));

  // ---- one grade for the whole world
  // a cooler, moonlit night everywhere; warmed back where the magic's light falls,
  // so the light of a spell is what brings colour to the room
  float magic = clamp(dot(spill, vec3(0.3333)) * uSpill * 2.5, 0.0, 1.0);
  // (saturated pixels are the magic itself: they keep their colour and brightness)
  float cm = max(col.r, max(col.g, col.b));
  float csat = cm > 1e-3 ? (cm - min(col.r, min(col.g, col.b))) / cm : 0.0;
  float keep = max(magic, smoothstep(0.25, 0.7, csat));
  vec3 g = col * mix(uExposure, 1.0, keep * 0.7);
  g *= mix(vec3(0.89, 0.94, 1.06), vec3(1.0), keep);
  // gentle S-curve
  vec3 s = clamp(g, 0.0, 1.0);
  g = mix(g, s * s * (3.0 - 2.0 * s), 0.25);
  // shadows lean to midnight blue
  float l = dot(g, vec3(0.2126, 0.7152, 0.0722));
  float sh = pow(1.0 - clamp(l, 0.0, 1.0), 3.0);
  g = g * mix(vec3(1.0), vec3(0.86, 0.9, 1.04), sh) + vec3(0.008, 0.016, 0.045) * sh;
  // highlights roll off in brightness only: fire stays orange instead of bleaching
  float lb = dot(g, vec3(0.2126, 0.7152, 0.0722));
  float lc = lb < 0.88 ? lb : 0.88 + 0.12 * (1.0 - exp(-(lb - 0.88) * 6.0));
  g *= lc / max(lb, 1e-4);
  col = mix(col, g, uGrade);

  // ---- vignette toward obsidian
  vec2 q = (vUv - 0.5) * vec2(uRes.x / uRes.y, 1.0);
  float v = smoothstep(0.32, 1.0, length(q));
  col = mix(col, col * vec3(0.16, 0.17, 0.26), v * uVignette);

  // ---- film grain (stronger in the shadows) and dithering against banding
  float n = hash(vUv * uRes + fract(uTime) * 61.7) - 0.5;
  col += n * uGrain * (1.0 - 0.6 * clamp(l, 0.0, 1.0));
  col += (hash(vUv * uRes * 1.37 + 3.1) - 0.5) / 255.0;

  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}`;

export interface CompositorSettings {
  /** 0 = off (the compositor is not used), 1 = medium, 2 = high */
  tier: number;
  /** seconds, for the grain */
  time: number;
  /** reduced motion: the grain stops moving */
  still: boolean;
}

function makeMat(fs: string, uniforms: Record<string, THREE.IUniform>) {
  return new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: fs, uniforms, depthTest: false, depthWrite: false, blending: THREE.NoBlending });
}

export class Compositor {
  /** the look; exposed so a later phase (or a spell) can tune it */
  readonly look = { bloom: 0.7, spill: 3.2, grade: 1, vignette: 0.8, grain: 0.026, exposure: 0.84, threshold: 0.55, knee: 0.25, scatter: 0.85 };

  private readonly quadScene = new THREE.Scene();
  private readonly quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly quad: THREE.Mesh;
  private stageTex: THREE.CanvasTexture;
  private stageW = 0;
  private stageH = 0;
  private readonly stage: HTMLCanvasElement;
  private frameTex: THREE.FramebufferTexture | null = null;
  private down: THREE.WebGLRenderTarget[] = [];
  private up: THREE.WebGLRenderTarget[] = [];
  private sizeKey = '';
  private readonly size = new THREE.Vector2();
  private readonly origin = new THREE.Vector2(0, 0);
  private readonly rtType: THREE.TextureDataType;

  private readonly blit = makeMat(BLIT_FS, { tMap: { value: null } });
  private readonly prefilter = makeMat(PREFILTER_FS, { tMap: { value: null }, uTexel: { value: new THREE.Vector2() }, uThreshold: { value: 0.6 }, uKnee: { value: 0.2 } });
  private readonly downMat = makeMat(DOWN_FS, { tMap: { value: null }, uTexel: { value: new THREE.Vector2() } });
  private readonly upMat = makeMat(UP_FS, { tCoarse: { value: null }, tFine: { value: null }, uTexel: { value: new THREE.Vector2() }, uScatter: { value: 0.9 } });
  private readonly final = makeMat(FINAL_FS, {
    tScene: { value: null },
    tBloom: { value: null },
    tSpill: { value: null },
    uBloom: { value: 0 },
    uSpill: { value: 0 },
    uGrade: { value: 1 },
    uExposure: { value: 1 },
    uVignette: { value: 0 },
    uGrain: { value: 0 },
    uTime: { value: 0 },
    uRes: { value: new THREE.Vector2(1, 1) },
  });

  constructor(
    private readonly renderer: THREE.WebGLRenderer,
    stage: HTMLCanvasElement,
  ) {
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.blit);
    this.quad.frustumCulled = false;
    this.quadScene.add(this.quad);
    this.stage = stage;
    this.stageTex = this.makeStageTex();
    const ext = renderer.extensions;
    this.rtType = ext.has('EXT_color_buffer_float') || ext.has('EXT_color_buffer_half_float') ? THREE.HalfFloatType : THREE.UnsignedByteType;
  }

  private makeStageTex() {
    const t = new THREE.CanvasTexture(this.stage);
    t.colorSpace = THREE.NoColorSpace;
    t.minFilter = THREE.LinearFilter;
    t.magFilter = THREE.LinearFilter;
    t.generateMipmaps = false;
    this.stageW = this.stage.width;
    this.stageH = this.stage.height;
    return t;
  }

  private ensure(tier: number) {
    // three allocates a texture's storage once and later only overwrites it:
    // when the adaptive render scale resizes the stage canvas, a new texture
    // is needed or the smaller picture lands in a corner of the old one
    if (this.stage.width !== this.stageW || this.stage.height !== this.stageH) {
      this.stageTex.dispose();
      this.stageTex = this.makeStageTex();
    }
    this.renderer.getDrawingBufferSize(this.size);
    const w = Math.max(2, Math.floor(this.size.x));
    const h = Math.max(2, Math.floor(this.size.y));
    const key = `${w}x${h}/${tier}`;
    if (key === this.sizeKey) return;
    this.sizeKey = key;
    this.frameTex?.dispose();
    this.frameTex = new THREE.FramebufferTexture(w, h);
    this.frameTex.minFilter = THREE.LinearFilter;
    this.frameTex.magFilter = THREE.LinearFilter;
    for (const rt of [...this.down, ...this.up]) rt.dispose();
    this.down = [];
    this.up = [];
    // high: ½ res and 6 levels (down to 1/64); medium: ¼ res and 5 levels
    const levels = tier >= 2 ? 6 : 5;
    let lw = Math.max(1, Math.round(w / (tier >= 2 ? 2 : 4)));
    let lh = Math.max(1, Math.round(h / (tier >= 2 ? 2 : 4)));
    for (let i = 0; i < levels; i++) {
      const opts = { type: this.rtType, depthBuffer: false, stencilBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false };
      this.down.push(new THREE.WebGLRenderTarget(lw, lh, opts));
      if (i < levels - 1) this.up.push(new THREE.WebGLRenderTarget(lw, lh, opts));
      lw = Math.max(1, Math.round(lw / 2));
      lh = Math.max(1, Math.round(lh / 2));
    }
  }

  private pass(mat: THREE.ShaderMaterial, target: THREE.WebGLRenderTarget | null) {
    this.quad.material = mat;
    this.renderer.setRenderTarget(target);
    this.renderer.render(this.quadScene, this.quadCam);
  }

  /** draws the whole frame onto the GL canvas */
  render(scene: THREE.Scene, camera: THREE.Camera, opts: CompositorSettings) {
    const r = this.renderer;
    this.ensure(opts.tier);
    const L = this.look;
    const prevAutoClear = r.autoClear;
    const prevTone = r.toneMapping;

    // 1. the 2D stage
    this.stageTex.needsUpdate = true;
    let picture: THREE.Texture = this.stageTex;
    r.toneMapping = THREE.NoToneMapping;
    if (scene.children.length) {
      this.blit.uniforms.tMap.value = this.stageTex;
      this.pass(this.blit, null);
      // 2. the 3D scene over it, exactly as the transparent layer drew it
      r.toneMapping = prevTone;
      r.autoClear = false;
      r.render(scene, camera);
      r.autoClear = prevAutoClear;
      // 3. copy the combined picture
      r.copyFramebufferToTexture(this.frameTex!, this.origin);
      picture = this.frameTex!;
      r.toneMapping = THREE.NoToneMapping;
    }
    // (no 3D object on stage: the passes read the 2D stage directly)

    // the bloom pyramid
    const d = this.down;
    const pf = this.prefilter.uniforms;
    pf.tMap.value = picture;
    pf.uTexel.value.set(1 / this.size.x, 1 / this.size.y);
    pf.uThreshold.value = L.threshold;
    pf.uKnee.value = L.knee;
    this.pass(this.prefilter, d[0]);
    for (let i = 1; i < d.length; i++) {
      this.downMat.uniforms.tMap.value = d[i - 1].texture;
      this.downMat.uniforms.uTexel.value.set(1 / d[i - 1].width, 1 / d[i - 1].height);
      this.pass(this.downMat, d[i]);
    }
    let coarse = d[d.length - 1];
    this.upMat.uniforms.uScatter.value = L.scatter;
    for (let i = d.length - 2; i >= 0; i--) {
      this.upMat.uniforms.tCoarse.value = coarse.texture;
      this.upMat.uniforms.tFine.value = d[i].texture;
      this.upMat.uniforms.uTexel.value.set(1 / coarse.width, 1 / coarse.height);
      this.pass(this.upMat, this.up[i]);
      coarse = this.up[i];
    }

    // 4. the final picture
    const f = this.final.uniforms;
    f.tScene.value = picture;
    f.tBloom.value = this.up[0].texture;
    // the widest light: a level that has gathered the coarse ones (≈ 1/16 of the stage)
    f.tSpill.value = this.up[Math.min(this.up.length - 1, 3)].texture;
    // the pyramid sums ~levels × scatter: normalise so the look holds across tiers
    const norm = 1 / (1 + L.scatter * (d.length - 1) * 0.55);
    f.uBloom.value = L.bloom * norm * 2.2;
    f.uSpill.value = L.spill * norm * 2.2;
    f.uGrade.value = L.grade;
    f.uExposure.value = L.exposure;
    f.uVignette.value = L.vignette;
    f.uGrain.value = L.grain;
    f.uTime.value = opts.still ? 0 : opts.time;
    f.uRes.value.set(this.size.x, this.size.y);
    this.pass(this.final, null);
    r.toneMapping = prevTone;
  }

  dispose() {
    for (const rt of [...this.down, ...this.up]) rt.dispose();
    this.frameTex?.dispose();
    this.stageTex.dispose();
    this.quad.geometry.dispose();
    for (const m of [this.blit, this.prefilter, this.downMat, this.upMat, this.final]) m.dispose();
  }
}
