import * as THREE from 'three';
import { BUMP_GLSL, NOISE_GLSL, paint } from './glsl';
import { WALL_WET_GLSL } from './waterline';

/** What a point of stonework belongs to, as the third part of its `laid` attribute. */
export const LAID = { wall: 0, paving: 1, coping: 2 } as const;

/**
 * `blockAt(place, size, corner)` finds the block at a place on a wall or a paved floor, in metres along its courses and across them.
 * `size` is how large the blocks are on average, and `corner` is the radius of their worn corners. `stoneColour(tone)` gives the
 * colour of a block from a random number, and `jointAt` how much of the joint beside an edge shows. Needs `NOISE_GLSL`.
 */
export const MASONRY_GLSL = /* glsl */ `
  struct Block {
    vec2 id;
    // From the middle of the block, in metres.
    vec2 off;
    // Metres to the nearest joint across and along the courses, and how many metres a pixel covers each way.
    vec2 inside;
    vec2 pixels;
    // Metres to the nearest edge, round the worn corners.
    float edge;
  };
  // Joints come about once in every whole number, unevenly. Gives the number of the space between two, and where it begins and ends.
  vec3 betweenJoints(float v, float seed) {
    float i = floor(v);
    float joint = i + 0.55 * hash(vec2(i, seed));
    return v < joint
      ? vec3(i - 1.0, i - 1.0 + 0.55 * hash(vec2(i - 1.0, seed)), joint)
      : vec3(i, joint, i + 1.0 + 0.55 * hash(vec2(i + 1.0, seed)));
  }
  Block blockAt(vec2 at, vec2 size, float corner) {
    vec2 pixels = fwidth(at);
    vec3 course = betweenJoints(at.y / size.y, 3.0);
    vec3 span = betweenJoints(at.x / size.x + 0.37 * course.x, course.x * 1.7 + 11.0);
    vec2 low = vec2(span.y - 0.37 * course.x, course.y) * size;
    vec2 high = vec2(span.z - 0.37 * course.x, course.z) * size;
    vec2 inside = min(at - low, high - at);
    float edge = min(inside.x, inside.y);
    if (max(inside.x, inside.y) < corner) edge = corner - length(corner - inside);
    return Block(vec2(span.x, course.x), at - 0.5 * (low + high), inside, pixels, edge);
  }
  // How much of a pixel is joint. From far off joints are thinner than one, and darken all of it a little instead.
  float jointAt(float edge, float gap, float pixel) {
    return (1.0 - smoothstep(gap * 0.4, gap * 1.3 + pixel, edge)) * min(1.0, 2.0 * gap / pixel);
  }
  vec3 stoneColour(float tone) {
    vec3 stone = mix(${paint(0xb8a888)}, ${paint(0xe4d9bf)}, tone);
    // Every few blocks a greyer or a more golden one.
    float other = fract(tone * 7.31);
    stone = mix(stone, ${paint(0xb5b0a2)}, 0.6 * smoothstep(0.72, 0.8, other));
    return mix(stone, ${paint(0xcfae78)}, 0.55 * (1.0 - smoothstep(0.1, 0.16, other)));
  }
`;

/**
 * Limestone blocks with worn edges, for walls that stand in the water and the paving on them. Needs the `laid` attribute: metres
 * along and across the courses, and one of `LAID`. The colour of a coping stone is a random number and the metres to its nearer end.
 */
function createMasonry() {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 laid;\nvarying vec3 vLaid;\nvarying vec3 vMasonryAt;')
      .replace(
        '#include <project_vertex>',
        /* glsl */ `#include <project_vertex>
        vLaid = laid;
        vMasonryAt = (modelMatrix * vec4(transformed, 1.0)).xyz;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `#include <common>
        varying vec3 vLaid;
        varying vec3 vMasonryAt;
        ${NOISE_GLSL}
        ${MASONRY_GLSL}
        ${WALL_WET_GLSL}
        ${BUMP_GLSL}`,
      )
      .replace(
        '#include <color_fragment>',
        /* glsl */ `
        bool wall = vLaid.z < 0.5;
        bool coping = vLaid.z > 1.5;
        vec2 at = vLaid.xy;
        vec3 p = vMasonryAt;
        float pixel = length(fwidth(p));
        // Laid flat, so that nothing smears down the front of a wall or a coping stone.
        vec2 face = wall || coping ? at : p.xz;
        float rough = noise(face * 6.0) - 0.5;
        // Each finer size lies at another angle, or their grids would show together.
        float pits = (noise(mat2(0.80, 0.60, -0.60, 0.80) * face * 23.0) - 0.5) * (1.0 - smoothstep(0.012, 0.04, pixel));
        float grain = (noise(mat2(0.45, -0.89, 0.89, 0.45) * face * 83.0) - 0.5) * (1.0 - smoothstep(0.004, 0.013, pixel));
        // The sea has worn what it reaches the most.
        float worn = wall ? 1.0 - smoothstep(0.2, 1.1, p.y) : 0.35;
        float gap;
        float rounded;
        float tilt = 0.0;
        float edge;
        float across;
        float joint;
        vec3 stone;
        if (coping) {
          // Each of these stones is a shape of its own, so only its ends are known here.
          edge = vColor.g;
          across = pixel;
          gap = 0.012;
          joint = jointAt(edge, gap, across);
          rounded = 0.03;
          stone = mix(stoneColour(vColor.r), ${paint(0xeee4cf)}, 0.62);
        } else {
          at += 0.028 * vec2(noise(at.yx * 3.1) - 0.5, noise(at * 2.3 + 7.0) - 0.5);
          Block block = blockAt(at, wall ? vec2(0.74, 0.34) : vec2(0.95, 0.62), wall ? 0.05 + 0.04 * worn : 0.06);
          float tone = hash(block.id + 0.5);
          edge = block.edge + 0.010 * rough;
          across = max(block.pixels.x, block.pixels.y);
          gap = wall ? 0.011 + 0.008 * worn : 0.009;
          rounded = wall ? 0.05 + 0.04 * worn : 0.035;
          joint = max(jointAt(block.inside.x + 0.010 * rough, gap, block.pixels.x), jointAt(block.inside.y + 0.010 * rough, gap, block.pixels.y));
          joint = max(joint, jointAt(edge, gap, across) * (1.0 - smoothstep(0.02, 0.05, across)));
          stone = stoneColour(tone);
          if (!wall) stone = mix(stone, ${paint(0xe2d6bd)}, 0.5);
          // No two blocks were set quite alike.
          vec2 lean = vec2(hash(block.id + 3.5), hash(block.id + 8.5)) - 0.5;
          tilt = dot(block.off, lean) * (wall ? 0.09 : 0.02);
        }
        float shoulder = 1.0 - smoothstep(0.0, rounded, edge);
        float near = 1.0 - smoothstep(0.02, 0.07, across);
        // Level again at the edges, or the jump from one block to the next would show as dashes.
        tilt *= 1.0 - shoulder;
        float high = noise(vec2(vLaid.x * 2.6, p.y * 0.7));
        stone *= 1.0 + 0.16 * rough + 0.30 * pits + 0.34 * grain;
        // Rain has washed dirt down the walls, and feet have brought some onto the paving.
        stone *= wall ? 1.0 - 0.26 * smoothstep(0.45, 0.85, high) : 1.0 - 0.14 * smoothstep(0.4, 0.8, noise(p.xz * 0.6));
        // Worn edges are paler, just beside the joint.
        stone *= 1.0 + 0.10 * shoulder * near;
        diffuseColor.rgb = mix(stone, ${paint(0x6b5f49)}, 0.86 * joint);
        float rise = near * ((wall ? 0.022 : 0.010) * (1.0 - shoulder * shoulder) + tilt + 0.010 * rough) + 0.007 * pits;
        if (coping) rise = 0.008 * rough * near + 0.007 * pits;
        float wet = wallWetness(p);
        diffuseColor.rgb = wetColour(diffuseColor.rgb, wet);
        // Weed grows up to where the water keeps the wall wet, and higher in the joints.
        if (wall && p.y < 0.75) {
          float upTo = 0.22 + 0.16 * noise(vec2(vLaid.x * 0.8, 3.0)) + 0.12 * noise(vec2(vLaid.x * 5.0, 9.0)) + 0.10 * joint + 0.08 * rough;
          float weed = 1.0 - smoothstep(upTo - 0.10, upTo + 0.04, p.y);
          float tufted = noise(vec2(at.x * 31.0, at.y * 9.0));
          vec3 green = mix(${paint(0x2f3f14)}, ${paint(0x6f8130)}, mix(0.5, tufted, near) * smoothstep(-0.1, 0.35, p.y));
          diffuseColor.rgb = mix(diffuseColor.rgb, green, 0.85 * weed);
          rise += 0.012 * near * weed * tufted;
        }`,
      )
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = wetRoughness(roughnessFactor, wet);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = bumped(normal, rise);');
  };
  material.customProgramCacheKey = () => 'masonry';
  return material;
}

export const MASONRY = createMasonry();
