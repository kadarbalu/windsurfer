import * as THREE from 'three';
import { smooth } from '../angles';
import { island, type Point } from '../cruise/island';
import { BUMP_GLSL, NOISE_GLSL, paint } from './glsl';
import { createRandom } from '../random';
import type { Spot } from './scattering';
import { terracesAt } from './terraces';
import { villageAt } from './village';
import { WET_GLSL, WET_SAND, WET_STONE } from './waterline';

const CELL = 3;
/** How many cells wide and high the table of random values is that the close details are made from. */
const CHANCES = 256;
/** Fallen needles lie this many metres around a pine of size 1, thinner towards the edge. */
const NEEDLES_REACH = 5.5;
/** Land that is higher than this so many metres from the water is a cliff, and stones have fallen to its foot. */
const CLIFF = { inland: 18, height: 9 };
/** Only ground this close to the water, in metres, can be the foot of a cliff. */
const CLIFF_FOOT = 18;

/** How much the ground at a place by the water lies below a cliff, from 0 to 1. `inland` is how far the place is from `shore`. */
function cliffAbove(x: number, z: number, inland: number, shore: Point) {
  if (inland > CLIFF_FOOT) return 0;
  // The islets and the arch's pillar are bare rock all round. Stonework hides the ground under the piers.
  if (island.nearestCoast(x, z).distance > 0) return 1;
  const further = CLIFF.inland / inland;
  const height = island.elevationAt(shore.x + (x - shore.x) * further, shore.z + (z - shore.z) * further);
  return smooth((height - CLIFF.height) / 5);
}

/** The land's surface, as a grid whose edge is pulled onto the shoreline so the coast is smooth. */
function createSurface(pines: readonly Spot[]) {
  const { west, east, north, south } = island.bounds;
  const columns = Math.ceil((east - west) / CELL);
  const rows = Math.ceil((south - north) / CELL);
  const positions = new Float32Array((columns + 1) * (rows + 1) * 3);
  /** How much each point is paved by the village, tilled for the terraces, covered by fallen needles, and at the foot of a cliff. */
  const uses = new Float32Array((columns + 1) * (rows + 1) * 4);
  const isLand = new Uint8Array((columns + 1) * (rows + 1));
  for (let i = 0; i < isLand.length; i++) {
    let x = west + (i % (columns + 1)) * CELL;
    let z = north + Math.floor(i / (columns + 1)) * CELL;
    let y = 0;
    const { distance, point } = island.nearestLand(x, z);
    if (Math.abs(distance) < CELL * 0.6) {
      // On the line itself there is no telling which way is inland, so look from where the point was.
      const inland = -Math.sign(distance) / Math.max(Math.abs(distance), 1e-3);
      uses[i * 4 + 3] = cliffAbove(point.x + (x - point.x) * inland, point.z + (z - point.z) * inland, 1, point);
      ({ x, z } = point);
    } else if (distance < 0) {
      y = island.elevationAt(x, z);
      isLand[i] = 1;
      uses.set([villageAt(x, z, -distance), terracesAt(x, z, y), 0, cliffAbove(x, z, -distance, point)], i * 4);
    }
    positions.set([x, y, z], i * 3);
  }
  for (const { x, z, size } of pines) {
    const reach = NEEDLES_REACH * size;
    for (let row = Math.ceil((z - reach - north) / CELL); row <= (z + reach - north) / CELL; row++) {
      for (let column = Math.ceil((x - reach - west) / CELL); column <= (x + reach - west) / CELL; column++) {
        const i = row * (columns + 1) + column;
        const away = Math.hypot(positions[i * 3]! - x, positions[i * 3 + 2]! - z);
        uses[i * 4 + 2] = Math.max(uses[i * 4 + 2]!, smooth((1 - away / reach) * 1.6));
      }
    }
  }

  const indices: number[] = [];
  const addFace = (a: number, b: number, c: number) => {
    if (isLand[a] || isLand[b] || isLand[c]) indices.push(a, b, c);
  };
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const i = row * (columns + 1) + column;
      addFace(i, i + columns + 1, i + 1);
      addFace(i + 1, i + columns + 1, i + columns + 2);
    }
  }
  const surface = new THREE.BufferGeometry();
  surface.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  surface.setAttribute('uses', new THREE.BufferAttribute(uses, 4));
  surface.setIndex(indices);
  surface.computeVertexNormals();
  return surface;
}

/**
 * What only shows close by. Its parts have different sizes and turns, so that nobody sees them repeat, and each fades into its
 * average before a pixel is too large for it. So nothing flickers, and from far away the land has only its broad colours.
 */
const CLOSE_GLSL = /* glsl */ `
  uniform sampler2D uChances;
  // Four random values from 0 to 1 for a cell of a grid.
  vec4 chancesOf(vec2 cell) {
    return textureLod(uChances, (cell + 0.5) / ${CHANCES.toFixed(1)}, 0.0);
  }
  // Smooth random values like those of 'noise', but from one look into the table. They repeat after as many cells as it has.
  float quickNoise(vec2 p) {
    vec2 f = fract(p);
    return textureLod(uChances, (floor(p) + f * f * (3.0 - 2.0 * f) + 0.5) / ${CHANCES.toFixed(1)}, 0.0).r;
  }
  // How much of a pattern with details 1 wide to show, when it moves by these from one pixel to the next.
  float shownAt(vec2 across, vec2 down) {
    vec2 pixel = max(abs(across), abs(down));
    return 1.0 - smoothstep(0.25, 0.9, max(pixel.x, pixel.y));
  }
  // Smooth random values from -0.5 to 0.5, with 'perMetre' of them along each axis once turned.
  float detail(vec2 p, vec2 across, vec2 down, mat2 perMetre) {
    float shown = shownAt(perMetre * across, perMetre * down);
    return shown == 0.0 ? 0.0 : shown * (quickNoise(perMetre * p) - 0.5);
  }
  // Thin strokes, 'abreast' of them in a metre side by side and 'inRow' end to end. They lean one way where 'lean' is 0, another
  // where it is 1, and hardly cross in between, or they would look woven.
  float strokes(vec2 p, vec2 across, vec2 down, float abreast, float inRow, float lean) {
    float one = 1.0 - smoothstep(0.35, 0.60, lean);
    float other = smoothstep(0.40, 0.65, lean);
    float sum = 0.0;
    if (one > 0.0) sum += one * detail(p, across, down, mat2(0.97 * abreast, -0.24 * inRow, 0.24 * abreast, 0.97 * inRow));
    if (other > 0.0) sum += other * detail(p + 31.0, across, down, mat2(0.84 * abreast, 0.54 * inRow, -0.54 * abreast, 0.84 * inRow));
    return 1.7 * sum;
  }
  // Loose stones on a grid that hides itself, as each has its own place, size and shade. 'share' of the places hold one.
  // Gives how much a stone covers, its shade from 0 to 1 and how far it rises, from 0 to 1.
  vec3 stones(vec2 p, vec2 across, vec2 down, float perMetre, float share) {
    mat2 turn = perMetre * mat2(0.80, 0.60, -0.60, 0.80);
    // A stone is about half as wide as its place.
    float shown = shownAt(2.0 * turn * across, 2.0 * turn * down);
    if (shown == 0.0 || share <= 0.0) return vec3(0.0);
    vec2 at = turn * p;
    vec2 cell = floor(at);
    vec4 chances = chancesOf(cell);
    if (chances.r >= share) return vec3(0.0);
    float shade = chances.g;
    vec2 off = at - cell - 0.5 - 0.3 * (chances.ab - 0.5);
    // Longer one way than the other, and turned.
    float angle = 40.0 * chances.a;
    off = mat2(cos(angle), sin(angle), -sin(angle), cos(angle)) * off * vec2(1.0, 1.45);
    // Where fewer lie they are smaller too. Otherwise the edge of a patch would cut stones in half.
    float size = mix(0.2, 0.34, fract(7.0 * chances.b)) * smoothstep(0.0, 0.1, share - chances.r);
    float away = length(off) / max(size, 0.001);
    return vec3(shown * (1.0 - smoothstep(0.82, 1.0, away)), shade, shown * max(0.0, 1.0 - away * away));
  }
`;

/** Sand by the water, grass above it, scrub on the hills and layered limestone where it is steep. Needles lie under the pines, and stones below the cliffs. */
const GROUND_GLSL = /* glsl */ `
  ${NOISE_GLSL}
  ${WET_GLSL}
  ${CLOSE_GLSL}
  // How much the ground is paved is in uses.x, tilled in uses.y, covered with needles in uses.z and below a cliff in uses.w.
  // The place moves by 'across' and 'down' from one pixel to the next. Also gives how far close details rise, in metres,
  // and how wet the ground is.
  vec3 groundColour(vec3 p, vec3 normal, vec4 uses, vec2 across, vec2 down, out float rise, out float wet) {
    rise = 0.0;
    float broad = noise(p.xz * 0.035);
    float patchy = noise(p.xz * 0.16 + 5.0);
    float fine = quickNoise(p.xz * 0.9);
    float grain = 0.5 + detail(p.xz, across, down, mat2(5.0, 0.0, 0.0, 5.0));
    float pixel = max(length(across), length(down));

    float steep = (1.0 - smoothstep(0.70, 0.83, normal.y + (patchy - 0.5) * 0.16));
    float grown = smoothstep(1.5, 2.3, p.y + (patchy - 0.5) * 1.5 + (fine - 0.5) * 0.5);
    float paved = smoothstep(0.35, 0.65, uses.x + (fine - 0.5) * 0.5);
    float tilled = smoothstep(0.35, 0.65, uses.y + (fine - 0.5) * 0.5);
    float fallen = uses.w * (1.0 - smoothstep(2.0, 5.0, p.y + (fine - 0.5) * 2.0));
    grown *= 1.0 - fallen;
    wet = wetness(p, mix(${WET_SAND.toFixed(4)}, ${WET_STONE.toFixed(4)}, max(steep, fallen * 0.5)), mix(0.07, 0.10, steep));
    // Beyond this nothing below would show.
    bool close = pixel < 0.9 && steep < 1.0 && paved < 1.0;
    // Dry patches and needles change the colour of large areas, so they go first, and the hills keep theirs from far off.
    float near = 1.0 - smoothstep(0.08, 0.45, pixel);

    vec3 soft = vec3(0.0);
    if (grown < 1.0) {
      vec3 sand = mix(${paint(0xf6e3b4)}, ${paint(0xe9cc92)}, patchy * 0.6 + grain * 0.25);
      vec3 shingle = mix(${paint(0xd8c7a3)}, ${paint(0xb5a382)}, fine * 0.6 + grain * 0.4);
      sand = mix(sand, shingle, fallen);
      if (close) {
        // Ripples lie across the prevailing wind, and waves smooth them away.
        vec2 bent = p.xz + vec2(0.0, 0.5 * (fine - 0.5) + 0.25 * (patchy - 0.5));
        float ripples = detail(bent, across, down, mat2(0.9, 0.0, 0.0, 6.5)) * (1.0 - wet) * (1.0 - fallen);
        float dust = detail(p.xz, across, down, mat2(23.0, 9.0, -9.0, 23.0));
        sand *= 1.0 + 0.16 * ripples + 0.14 * dust;
        rise += 0.035 * ripples * (1.0 - grown);
        // Pebbles gather in patches, most of them where the waves leave them.
        float gathered = smoothstep(0.35, 0.8, fine * 0.5 + patchy * 0.5) * (0.35 + 0.65 * (1.0 - smoothstep(0.1, 0.9, p.y)));
        vec3 small = stones(p.xz, across, down, 7.0, max(0.06 + 0.8 * gathered, 0.9 * fallen));
        vec3 middling = stones(p.xz + 13.0, across, down, 2.9, max(0.03 + 0.32 * gathered, 0.75 * fallen));
        vec3 large = stones(p.xz + 29.0, across, down, 1.1, 0.55 * fallen);
        // Between fallen stones it is dark.
        sand *= 1.0 - 0.22 * fallen * shownAt(7.0 * across, 7.0 * down);
        sand = mix(sand, mix(${paint(0x9a8a70)}, ${paint(0xfbf1da)}, small.y), small.x * 0.7);
        sand = mix(sand, mix(${paint(0xa08f74)}, ${paint(0xf6ead0)}, middling.y), middling.x);
        sand = mix(sand, mix(${paint(0xb7a585)}, ${paint(0xf3e6c9)}, large.y) * (0.92 + 0.16 * grain), large.x);
        rise += (1.0 - grown) * max(0.012 * small.z, max(0.03 * middling.z, 0.10 * large.z));
      }
      soft = sand;
    }
    if (grown > 0.0) {
      vec3 grass = mix(${paint(0xb9b45c)}, ${paint(0x86a049)}, smoothstep(0.3, 0.7, broad));
      grass = mix(grass, ${paint(0xd6c274)}, smoothstep(0.62, 0.85, patchy) * 0.7);
      vec3 scrub = mix(${paint(0x6f9142)}, ${paint(0x4f7838)}, fine * 0.5 + broad * 0.5);
      vec3 plants = mix(grass, scrub, smoothstep(7.0, 34.0, p.y + (patchy - 0.5) * 22.0));
      plants *= 0.90 + 0.2 * fine;
      if (close) {
        float tufts = detail(p.xz, across, down, mat2(2.1, 0.9, -0.9, 2.1));
        float leaves = strokes(p.xz, across, down, 13.0, 2.6, fine);
        float blades = leaves + 0.8 * strokes(p.xz + 7.0, across, down, 31.0, 6.0, grain);
        // As much is drier than the rest as is greener.
        float dry = detail(p.xz + 71.0, across, down, mat2(0.50, 0.21, -0.21, 0.50)) + 0.5 * tufts;
        plants = mix(plants, ${paint(0xd9c27a)}, near * 0.75 * smoothstep(0.08, 0.38, dry));
        plants = mix(plants, ${paint(0x5f8238)}, near * 0.55 * smoothstep(0.08, 0.38, -dry));
        plants *= 1.0 + 0.45 * tufts + 0.50 * blades;
        rise += grown * (0.06 * tufts + 0.02 * leaves);
      }
      soft = mix(soft, plants, grown);
    }
    // Needles fall on grass and sand alike.
    if (close && uses.z > 0.0) {
      float clumps = detail(p.xz + 43.0, across, down, mat2(2.1, 0.9, -0.9, 2.1));
      float needled = smoothstep(0.25, 0.6, uses.z + 0.5 * (fine - 0.5) + 0.3 * clumps) * near * (1.0 - wet);
      if (needled > 0.0) {
        float needles = strokes(p.xz + 17.0, across, down, 24.0, 3.4, grain);
        vec3 litter = mix(${paint(0x8f6238)}, ${paint(0xc2925a)}, clamp(0.5 + 0.9 * needles + 0.5 * clumps, 0.0, 1.0));
        soft = mix(soft, litter, 0.85 * needled);
      }
    }

    // Layers of rock that dip and wander a little, with weathered streaks down the face.
    vec3 rock = vec3(0.0);
    if (steep > 0.0) {
      float layer = p.y * 0.55 + broad * 5.0 + noise(p.xz * 0.11) * 1.6;
      float bands = noise(vec2(layer * 1.7, 1.0)) * 0.6 + noise(vec2(layer * 5.0, 7.0)) * 0.4;
      float streaks = noise(vec2((p.x + p.z) * 0.8, p.y * 0.12));
      rock = mix(${paint(0xd9c5a0)}, ${paint(0xfffaea)}, smoothstep(0.25, 0.7, bands));
      rock = mix(rock, ${paint(0xc9b999)}, smoothstep(0.62, 0.9, streaks) * 0.5);
    }
    rise *= (1.0 - steep) * (1.0 - paved) * (1.0 - tilled);

    vec3 wild = mix(soft, rock, steep);
    vec3 paving = mix(${paint(0xcdbd9c)}, ${paint(0xeadfc6)}, fine * 0.6 + grain * 0.4);
    vec3 soil = mix(${paint(0x9c9a50)}, ${paint(0x8fa04c)}, smoothstep(0.35, 0.65, patchy)) * (0.92 + 0.16 * fine);
    wild = mix(wild, paving, paved);
    return wetColour(mix(wild, soil, tilled * 0.85), wet);
  }
`;

function createChances() {
  const random = createRandom(17);
  const values = Uint8Array.from({ length: CHANCES * CHANCES * 4 }, () => random() * 256);
  const table = new THREE.DataTexture(values, CHANCES, CHANCES);
  table.wrapS = table.wrapT = THREE.RepeatWrapping;
  table.magFilter = table.minFilter = THREE.LinearFilter;
  table.needsUpdate = true;
  return table;
}

const chances = createChances();

/**
 * Colours land by its height and slope, with details that show close by, and wet at the water.
 * Shapes drawn with it need the `uses` attribute, 0 where the land is wild.
 */
export function createGroundMaterial() {
  const material = new THREE.MeshStandardMaterial({ roughness: 1 });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uChances = { value: chances };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 uses;\nvarying vec3 vGround;\nvarying vec3 vGroundNormal;\nvarying vec4 vUses;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGround = position;\nvGroundNormal = normal;\nvUses = uses;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vGround;\nvarying vec3 vGroundNormal;\nvarying vec4 vUses;\n${GROUND_GLSL}\n${BUMP_GLSL}`)
      .replace(
        '#include <color_fragment>',
        /* glsl */ `
        float rise, wet;
        diffuseColor.rgb = groundColour(
          vGround, normalize(vGroundNormal), vUses, dFdx(vGround.xz), dFdy(vGround.xz), rise, wet);`,
      )
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = wetRoughness(roughnessFactor, wet);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = bumped(normal, rise);');
  };
  return material;
}

/** The ground of the whole island, with fallen needles under the pines given. */
export function createGround(pines: readonly Spot[]) {
  const ground = new THREE.Mesh(createSurface(pines), createGroundMaterial());
  ground.castShadow = ground.receiveShadow = true;
  return ground;
}
