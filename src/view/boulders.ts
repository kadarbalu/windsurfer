import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Random } from '../random';
import { BUMP_GLSL, NOISE_GLSL, paint } from './glsl';
import { LIMESTONE_GLSL } from './limestone';
import type { Detail } from './plants';
import { WASHED_GLSL } from './waterline';

/** A flat side that weathering has left on a stone: which way it faces, and how far it is from the middle. */
interface Side {
  readonly facing: THREE.Vector3;
  readonly away: number;
}

function createBall(detail: number) {
  const ball = new THREE.IcosahedronGeometry(1, detail);
  ball.deleteAttribute('normal');
  ball.deleteAttribute('uv');
  return mergeVertices(ball);
}
const BALLS = { near: createBall(5), far: createBall(1), pebble: createBall(1) };
type Fineness = keyof typeof BALLS;

const randomWay = (random: Random) =>
  new THREE.Vector3(random() - 0.5, random() - 0.5, random() - 0.5).multiplyScalar(2).normalize();

/** The six sides of a rough block, and some corners knocked off. `taper` leans its walls inwards towards the top. */
function blockSides(random: Random, taper: number, knocks: number): Side[] {
  const walls = [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0], [0, -1, 0]] as const;
  return [
    ...walls.map(([x, y, z]) => ({
      facing: new THREE.Vector3(x, y + (y ? 0 : taper), z).addScaledVector(randomWay(random), 0.24).normalize(),
      away: 0.72 + random() * 0.2,
    })),
    ...Array.from({ length: knocks }, () => ({ facing: randomWay(random), away: 0.74 + random() * 0.2 })),
  ];
}

/** A stone between its sides, about 2 across. Its edges are more worn the lower `crisp` is. */
function createStone(random: Random, fineness: Fineness, sides: readonly Side[], crisp: number) {
  const stone = BALLS[fineness].clone();
  const points = stone.getAttribute('position');
  const way = new THREE.Vector3();
  const start = random() * 6;
  for (let i = 0; i < points.count; i++) {
    way.fromBufferAttribute(points, i).normalize();
    const nearness = sides.reduce((sum, { facing, away }) => sum + Math.max(0, way.dot(facing) / away) ** crisp, 0);
    const dents = Math.sin(way.x * 5 + start) + Math.sin(way.y * 6 + way.x * 2 + start * 2) + Math.sin(way.z * 7 - way.y * 3 + start * 3);
    way.multiplyScalar(nearness ** (-1 / crisp) * (1 + 0.014 * dents));
    points.setXYZ(i, way.x, way.y, way.z);
  }
  return stone;
}

/** Sinks a stone by this share of its half height, and scales it so that it reaches 1 from the ground at its middle at most, whichever way it is turned. */
function settle(stone: THREE.BufferGeometry, sunk: number) {
  stone.computeBoundingBox();
  const { min, max } = stone.boundingBox!;
  const halfHeight = (max.y - min.y) / 2;
  stone.translate(0, halfHeight * (1 - sunk) - max.y, 0);
  const points = stone.getAttribute('position');
  let reach = 0;
  for (let i = 0; i < points.count; i++) reach = Math.max(reach, Math.hypot(points.getX(i), points.getY(i), points.getZ(i)));
  stone.scale(1 / reach, 1 / reach, 1 / reach);
  stone.computeVertexNormals();
  return stone;
}

/** The kinds of boulder. Each has the ground at its middle at a height of 0, and goes on below it. */
export const BOULDERS: readonly ((random: Random, detail: Detail) => THREE.BufferGeometry)[] = [
  // A squarish block.
  (random, detail) => settle(createStone(random, detail, blockSides(random, 0.1, 6), 30).scale(1, 0.85, 0.85), 0.3),
  // A low, broad slab, broken off along a layer.
  (random, detail) => settle(createStone(random, detail, blockSides(random, 0.15, 5), 30).scale(1.15, 0.5, 0.85), 0.25),
  // Worn round by the waves.
  (random, detail) => {
    const sides = Array.from({ length: 14 }, () => ({ facing: randomWay(random), away: 0.8 + random() * 0.25 }));
    return settle(createStone(random, detail, [...sides, ...blockSides(random, 0, 0)], 7).scale(1, 0.8, 0.9), 0.2);
  },
  // An upright tooth, narrower at the top.
  (random, detail) => settle(createStone(random, detail, blockSides(random, 0.42, 5), 26).scale(0.8, 1.15, 0.65), 0.35),
  // A block split in two, its halves leaning apart.
  (random, detail) => {
    const halves = [-1, 1].map((way) =>
      createStone(random, detail, blockSides(random, 0.08, 4), 28)
        .scale(0.55, 0.8 + random() * 0.15, 0.85)
        .rotateZ(-way * (0.08 + random() * 0.1))
        .translate(way * 0.56, 0, (random() - 0.5) * 0.3),
    );
    return settle(mergeGeometries(halves), 0.3);
  },
];

/** A small stone, half in the ground. */
export const createSmallStone = (random: Random) =>
  settle(createStone(random, 'pebble', blockSides(random, 0.1, 4), 7).scale(1, 0.75, 0.8), 0.15);

/** The same limestone as the cliffs, in finer layers that lie as the stone does, cracked and stained near the ground. Wet at the water. */
export function createStoneMaterial() {
  const material = new THREE.MeshStandardMaterial({ roughness: 1 });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vOnStone;\nvarying vec3 vStoneAt;\nvarying float vAboveGround;')
      .replace(
        '#include <project_vertex>',
        /* glsl */ `#include <project_vertex>
        // In metres from the stone's own middle, and then somewhere else for each stone, so that no two have the same cracks.
        vOnStone = position * length(instanceMatrix[0].xyz);
        vAboveGround = vOnStone.y;
        vOnStone += instanceMatrix[3].xzx * vec3(3.7, 2.3, 5.1);
        vStoneAt = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `#include <common>
        varying vec3 vOnStone;
        varying vec3 vStoneAt;
        varying float vAboveGround;
        ${NOISE_GLSL}
        ${WASHED_GLSL}
        ${LIMESTONE_GLSL}
        ${BUMP_GLSL}
        // How much of a crack shows. One runs wherever 'across' passes a half. From far off it is thinner than a pixel.
        float cracked(float across, float wide, float pixel) {
          // How fast 'across' changes along the surface. Where the surface lies along the crack, it would smear into a blot.
          float pace = length(vec2(dFdx(across), dFdy(across))) / pixel;
          float away = abs(fract(across) - 0.5) / max(pace, 0.05);
          return (1.0 - smoothstep(wide * 0.3, wide + pixel, away)) * min(1.0, 2.0 * wide / pixel) * smoothstep(0.25, 0.45, pace);
        }`,
      )
      .replace(
        '#include <color_fragment>',
        /* glsl */ `
        vec3 p = vOnStone;
        float pixel = length(fwidth(p));
        float wander = noise(p.xz * 1.3) - 0.5;
        float layer = p.y * 3.2 + wander * 1.2;
        float pits = noise(vec2(p.x + p.y * 0.6, p.z - p.y * 0.7) * 13.0) - 0.5;
        pits *= 1.0 - smoothstep(0.03, 0.09, pixel);
        float streaks = noise(vec2((p.x + p.z) * 3.0, p.y * 0.8));
        diffuseColor.rgb = limestone(layer, streaks) * (1.0 + 0.20 * pits) * 0.95;
        // Two sets of upright cracks and one along the layers, each broken off here and there.
        float bent = 0.30 * (noise(p.yz * vec2(1.9, 1.1)) - 0.5) + 0.07 * (noise(p.yx * 6.0 + p.z * 4.0) - 0.5);
        float one = p.x * 0.75 + p.z * 0.30 + bent;
        float other = p.z * 0.62 - p.x * 0.26 + p.y * 0.2 - bent;
        float level = layer * 0.55;
        float wide = 0.003 + 0.013 * noise(p.xy * 2.3 + p.z);
        float cracks = cracked(one, wide, pixel) * smoothstep(0.22, 0.42, noise(p.yz * 1.2 + 9.0));
        cracks = max(cracks, cracked(other, wide, pixel) * smoothstep(0.32, 0.52, noise(p.xy * 1.2 + 23.0)));
        cracks = max(cracks, cracked(level, wide * 0.8, pixel) * smoothstep(0.35, 0.55, noise(p.xz * 1.1 + 41.0)));
        diffuseColor.rgb *= 1.0 - 0.62 * cracks;
        float stained = 1.0 - smoothstep(0.0, 0.28, vAboveGround + 0.25 * wander);
        diffuseColor.rgb = mix(diffuseColor.rgb, ${paint(0x9c8a68)}, 0.55 * stained);
        float rise = 0.012 * pits - 0.03 * cracks;
        // Each copy's tint only makes it lighter or darker, as this is all one kind of rock.
        diffuseColor.rgb *= dot(vColor.rgb, vec3(1.0 / 3.0));
        float wet = washed(vStoneAt);
        diffuseColor.rgb = wetColour(diffuseColor.rgb, wet);`,
      )
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = wetRoughness(roughnessFactor, wet);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = bumped(normal, rise);');
  };
  material.customProgramCacheKey = () => 'stone';
  return material;
}
