import * as THREE from 'three';

/** A colour written as in a paint program, as the linear light value shaders work in. */
export function paint(hex: number) {
  const { r, g, b } = new THREE.Color(hex);
  return `vec3(${[r, g, b].map((n) => n.toFixed(4)).join(', ')})`;
}

/** `noise` gives a smooth random value from 0 to 1 at a point. */
export const NOISE_GLSL = /* glsl */ `
  float hash(vec2 p) {
    p = fract(p * vec2(0.1031, 0.1030));
    p += dot(p, p.yx + 33.33);
    return fract((p.x + p.y) * p.x);
  }
  float noise(vec2 p) {
    vec2 cell = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(cell), hash(cell + vec2(1.0, 0.0)), f.x),
      mix(hash(cell + vec2(0.0, 1.0)), hash(cell + vec2(1.0, 1.0)), f.x),
      f.y);
  }
`;

/** `noiseAndSlope` gives the same value as `noise`, then how steeply it rises along x and y. It costs more, so `noise` stays. Needs `NOISE_GLSL`. */
export const NOISE_SLOPE_GLSL = /* glsl */ `
  vec3 noiseAndSlope(vec2 p) {
    vec2 cell = floor(p);
    vec2 f = fract(p);
    vec2 eased = f * f * (3.0 - 2.0 * f);
    float a = hash(cell);
    float b = hash(cell + vec2(1.0, 0.0));
    float c = hash(cell + vec2(0.0, 1.0));
    float d = hash(cell + vec2(1.0, 1.0));
    float twist = a - b - c + d;
    vec2 slope = 6.0 * f * (1.0 - f) * (vec2(b - a, c - a) + twist * eased.yx);
    return vec3(a + (b - a) * eased.x + (c - a) * eased.y + twist * eased.x * eased.y, slope);
  }
`;

/** `bumped` tilts a normal as if the surface rose by `height` metres, wherever that changes. Only for a fragment shader with `vViewPosition`. */
export const BUMP_GLSL = /* glsl */ `
  vec3 bumped(vec3 normal, float height) {
    vec3 alongX = dFdx(-vViewPosition);
    vec3 alongY = dFdy(-vViewPosition);
    vec3 acrossX = cross(alongY, normal);
    vec3 acrossY = cross(normal, alongX);
    float area = dot(alongX, acrossX);
    vec3 rise = sign(area) * (dFdx(height) * acrossX + dFdy(height) * acrossY);
    return normalize(abs(area) * normal - rise);
  }
`;
