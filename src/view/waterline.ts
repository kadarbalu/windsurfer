/** How far above still water sand, and rocks and walls, stay wet, in metres. Waves break higher against what is steep. */
export const WET_SAND = 0.24;
export const WET_STONE = 0.62;
/** Boulders lie on sand as well as below cliffs, so they are wet to a height in between. */
const WET_BOULDER = 0.4;
/** How far up and down the edge of what is wet fades out on walls and boulders, in metres. */
const WET_EDGE = 0.09;
/** How rough what is wet looks, where dry land is 1. */
const WET_ROUGHNESS = 0.42;

/**
 * `wetness(place, top, soft)` gives how wet land is, from 0 to 1. It is wet up to about `top` metres above still water,
 * along an uneven edge that fades out over `soft` metres up and down. The band keeps its place, whatever the waves do.
 * `wetColour` and `wetRoughness` give what water makes of a dry surface. Needs `NOISE_GLSL`.
 */
export const WET_GLSL = /* glsl */ `
  float wetness(vec3 p, float top, float soft) {
    // Most land is far above the water.
    if (p.y > top * 2.0) return 0.0;
    float edge = top * (0.65 + 0.45 * noise(p.xz * 0.45) + 0.2 * noise(p.xz * 1.9) + 0.04 * noise(p.xz * 7.0));
    return 1.0 - smoothstep(edge - soft, edge + soft, p.y);
  }
  vec3 wetColour(vec3 dry, float wet) {
    return dry * mix(vec3(1.0), vec3(0.58, 0.48, 0.38), wet);
  }
  float wetRoughness(float dry, float wet) {
    return mix(dry, ${WET_ROUGHNESS.toFixed(4)}, wet);
  }
`;

/** `washed(place)` gives how wet a boulder or stone is. */
export const WASHED_GLSL = /* glsl */ `
  ${WET_GLSL}
  float washed(vec3 p) { return wetness(p, ${WET_BOULDER.toFixed(4)}, ${WET_EDGE.toFixed(4)}); }
`;

/** `wallWetness(place)` gives how wet a wall that stands in the water is. */
export const WALL_WET_GLSL = /* glsl */ `
  ${WET_GLSL}
  float wallWetness(vec3 p) { return wetness(p, ${WET_STONE.toFixed(4)}, ${WET_EDGE.toFixed(4)}); }
`;
