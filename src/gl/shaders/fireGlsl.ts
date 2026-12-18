/** Shared GLSL: value noise, fbm and a black-body flame palette. */
export const NOISE_GLSL = /* glsl */ `
float hash12(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash12(i), hash12(i + vec2(1.0, 0.0)), f.x),
             mix(hash12(i + vec2(0.0, 1.0)), hash12(i + vec2(1.0, 1.0)), f.x), f.y);
}
float fbm(vec2 p) {
  float a = 0.5, s = 0.0;
  for (int i = 0; i < 4; i++) { s += a * vnoise(p); p = p * 2.03 + 17.1; a *= 0.5; }
  return s;
}
`;

/** heat 0 (dying ember) … 1.2 (white-hot) → linear RGB */
export const FIRE_GLSL = /* glsl */ `
vec3 fireColor(float t) {
  t = clamp(t, 0.0, 1.4);
  vec3 c = mix(vec3(0.18, 0.015, 0.0), vec3(0.78, 0.10, 0.01), smoothstep(0.0, 0.3, t));
  c = mix(c, vec3(1.0, 0.34, 0.03), smoothstep(0.25, 0.58, t));
  c = mix(c, vec3(1.0, 0.66, 0.16), smoothstep(0.55, 0.86, t));
  c = mix(c, vec3(1.0, 0.95, 0.78), smoothstep(0.85, 1.2, t));
  return pow(c, vec3(2.2));
}
`;
