import * as THREE from 'three';
import { createRandom, type Random } from '../random';
import { paint } from './glsl';
import { SHADED_FOAM } from './rigShadow';

const SIZE = 256;
/** How many metres of water the pattern covers before it repeats. */
const TILE = 3.4;
/** Bubbles of these sizes lie on top of each other: how many fit across the pattern, and how much each size counts. */
const BUBBLES = [
  { across: 7, share: 0.5 },
  { across: 15, share: 0.32 },
  { across: 34, share: 0.18 },
];

/** For each pixel how far it is from the edge between two bubbles, for a pattern that repeats without a seam. */
function createBubbles(across: number, random: Random) {
  const middles = Array.from({ length: across * across }, () => [random(), random()] as const);
  return (x: number, y: number) => {
    const [column, row] = [Math.floor(x * across), Math.floor(y * across)];
    let [nearest, second] = [Infinity, Infinity];
    for (let r = row - 1; r <= row + 1; r++) {
      for (let c = column - 1; c <= column + 1; c++) {
        const [dx, dy] = middles[((r + across) % across) * across + ((c + across) % across)]!;
        const distance = Math.hypot(c + dx - x * across, r + dy - y * across);
        if (distance < nearest) [nearest, second] = [distance, nearest];
        else if (distance < second) second = distance;
      }
    }
    return second - nearest;
  };
}

/**
 * The pattern of all foam, as a texture. Its value is the share of the water that foam covers before it reaches
 * this place: a little foam is a net of thin threads, and more of it closes the holes.
 */
function createPattern() {
  const random = createRandom(7);
  const layers = BUBBLES.map(({ across, share }) => ({ share, bubbles: createBubbles(across, random) }));
  const heights = Float32Array.from({ length: SIZE * SIZE }, (_, i) => {
    const [x, y] = [(i % SIZE) / SIZE, Math.floor(i / SIZE) / SIZE];
    return layers.reduce((sum, { share, bubbles }) => sum + share * bubbles(x, y), 0);
  });
  const inOrder = heights.slice().sort();
  const lowest = inOrder[0]!;
  const steps = 1023;
  const perHeight = steps / (inOrder.at(-1)! - lowest);
  // How many places lie below each height, which turns the heights into even shares.
  const below = new Float32Array(steps + 1);
  for (const height of heights) below[Math.floor((height - lowest) * perHeight)]!++;
  for (let i = 1; i <= steps; i++) below[i]! += below[i - 1]!;
  const shares = Uint8Array.from(heights, (height) => (255 * below[Math.floor((height - lowest) * perHeight)]!) / heights.length);
  const texture = new THREE.DataTexture(shares, SIZE, SIZE, THREE.RedFormat);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

/** For shaders that use `FOAM_GLSL`, which also needs the uniforms of the daylight. */
export const createFoamUniforms = () => ({ uFoamPattern: { value: createPattern() } });

export type FoamUniforms = ReturnType<typeof createFoamUniforms>;

/**
 * `foamAt(point, across, down, cover)` gives how white the water is at a point, from 0 to 1, where foam covers
 * the share `cover` of it. The two in the middle are how far the point moves from one pixel to the next.
 * `foamColour(shade)` is the foam's colour, with `shade` as the share of the direct light that the rig keeps away.
 */
export const FOAM_GLSL = /* glsl */ `
  uniform sampler2D uFoamPattern;
  uniform vec3 uOnWhite;
  float foamAt(vec2 p, vec2 across, vec2 down, float cover) {
    if (cover <= 0.0) return 0.0;
    const float scale = ${(1 / TILE).toFixed(5)};
    // The second look is turned and larger, so that nobody sees the pattern repeat.
    const mat2 turn = mat2(0.33, 0.24, -0.24, 0.33);
    float pattern = 0.6 * textureGrad(uFoamPattern, p * scale, across * scale, down * scale).r
      + 0.4 * textureGrad(uFoamPattern, turn * p * scale, turn * across * scale, turn * down * scale).r;
    // Where a pixel holds many bubbles, only their average shows.
    float pixel = max(length(across), length(down));
    float soft = mix(0.2, 0.5, smoothstep(0.05, 0.8, pixel));
    cover = min(cover, 1.0);
    float bubbles = smoothstep(-soft, soft, mix(-soft, 1.0 + soft, cover) - pattern);
    // Thin foam lets the water through, and fine bubbles below the surface make it milky between the threads.
    return bubbles * (0.45 + 0.5 * cover) + 0.22 * cover * (1.0 - bubbles);
  }
  vec3 foamColour(float shade) {
    return ${paint(0xf8fbf8)} * uOnWhite * (1.0 - ${SHADED_FOAM.toFixed(4)} * shade);
  }
`;
