import { paint } from './glsl';

/** `limestone` gives the colour of the island's rock, in layers of 1 to 2 along `layer`, weathered where `streaks` is high. Needs `NOISE_GLSL`. */
export const LIMESTONE_GLSL = /* glsl */ `
  vec3 limestone(float layer, float streaks) {
    float bands = noise(vec2(layer * 1.7, 1.0)) * 0.6 + noise(vec2(layer * 5.0, 7.0)) * 0.4;
    vec3 rock = mix(${paint(0xd9c5a0)}, ${paint(0xfffaea)}, smoothstep(0.25, 0.7, bands));
    return mix(rock, ${paint(0xc9b999)}, smoothstep(0.62, 0.9, streaks) * 0.5);
  }
`;
