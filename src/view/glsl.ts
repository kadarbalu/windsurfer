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
