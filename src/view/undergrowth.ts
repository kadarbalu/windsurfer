import * as THREE from 'three';
import { smooth } from '../angles';
import { createRandom, type Random } from '../random';
import { createSmallStone, createStoneMaterial } from './boulders';
import type { Footing, LandSurface } from './landSurface';
import { copyTo, squaresOf, type Spot } from './scattering';
import { createTuft, createTuftMaterial } from './tufts';

/** Tufts and stones stand at most this many metres from the water, and further in there are fewer. */
const STRIP = 16;
/** They keep this far from the water, so that none reaches beyond the shoreline. */
const FROM_WATER = { tuft: 1.1, stone: 0.6 };
/** Random places tried in each cell of the ground, which is 9 square metres. */
const TRIES = { tuft: 19, stone: 6 };
/** Ground is bare rock where its `up` rises less than this, where 1 is level. */
const LEAST_LEVEL = 0.86;
/** Nothing small is drawn further from the camera than this, in metres. */
const SEEN = 65;
/** Neighbours within a square of this many metres are drawn together. */
const SQUARE = 30;

/** Lets each copy of a shape shrink into the ground as the camera goes away, some sooner than others. So none pops up or vanishes at once. */
function shrinkAfar(material: THREE.Material) {
  const { onBeforeCompile } = material;
  const key = material.customProgramCacheKey();
  material.onBeforeCompile = (shader, renderer) => {
    onBeforeCompile.call(material, shader, renderer);
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      /* glsl */ `#include <begin_vertex>
      vec3 standsAt = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
      float soon = 0.4 * fract(standsAt.x * 7.3 + standsAt.z * 3.1);
      transformed *= 1.0 - smoothstep(0.35 + soon, 0.6 + soon, distance(cameraPosition, standsAt) / ${SEEN.toFixed(1)});`,
    );
  };
  material.customProgramCacheKey = () => `shrinking ${key}`;
  return material;
}

/** Small things that stand near the shore, square by square. */
function strew(shapeOf: (random: Random) => THREE.BufferGeometry, material: THREE.Material, spots: readonly Spot[], seed: number) {
  return squaresOf(spots, SQUARE).map(({ column, row, middle, reach, members }) => {
    const ownSeed = seed + column * 101 + row * 1009;
    const copies = copyTo(shapeOf(createRandom(ownSeed)), material, members, middle, ownSeed);
    copies.castShadow = false;
    copies.position.copy(middle);
    // Now, around all of them. Otherwise it would be worked out around however many are drawn when it is first seen.
    copies.computeBoundingSphere();
    return { copies, middle, seenWithin: SEEN + reach, all: members.length };
  });
}

/** Tufts of grass and small stones in a strip near the shore, except where `isBare` holds. */
export function createUndergrowth(surface: LandSurface, isBare: (footing: Footing) => boolean) {
  const random = createRandom(13);
  const stands = (footing: Footing, fromWater: number) =>
    footing.inland > fromWater && footing.up.y > LEAST_LEVEL && !isBare(footing);
  const thinning = (inland: number) => smooth((STRIP - inland) / 6);

  const tufts: Spot[] = [];
  surface.forPlacesNearShore(random, STRIP, TRIES.tuft, (footing) => {
    const { x, y, z, inland, belowCliff } = footing;
    // They grow in clumps, and hardly on sand or among fallen stones.
    const clump = 0.5 + 0.5 * Math.sin(x * 0.53 + Math.sin(z * 0.37) * 2) * Math.sin(z * 0.61 + Math.sin(x * 0.29) * 2);
    const grown = smooth((y - 0.9) / 1) * (1 - 0.8 * belowCliff);
    const chance = (0.03 * smooth((y - 0.45) / 0.3) + 0.8 * grown * (0.15 + 0.85 * clump)) * thinning(inland);
    if (random() < chance && stands(footing, FROM_WATER.tuft)) tufts.push({ ...footing, size: 0.7 + random() * 0.8 });
  });
  // In no order, so that drawing fewer of them thins them out evenly.
  for (let i = tufts.length - 1; i > 0; i--) {
    const other = Math.floor(random() * (i + 1));
    [tufts[i], tufts[other]] = [tufts[other]!, tufts[i]!];
  }

  const stones: Spot[] = [];
  surface.forPlacesNearShore(random, STRIP, TRIES.stone, (footing) => {
    const { y, inland, belowCliff } = footing;
    const washedUp = 1 - smooth((y - 0.5) / 1);
    const chance = (0.05 + 0.12 * washedUp + 0.3 * belowCliff) * thinning(inland);
    if (random() >= chance || !stands(footing, FROM_WATER.stone)) return;
    const bed = surface.bedAt(footing, 0.07 + random() ** 3 * (0.22 + 0.15 * belowCliff));
    if (bed) stones.push(bed);
  });

  const tuftMaterial = shrinkAfar(createTuftMaterial());
  const stoneMaterial = shrinkAfar(createStoneMaterial());
  const grass = strew(createTuft, tuftMaterial, tufts, 700);
  const gravel = strew(createSmallStone, stoneMaterial, stones, 800);
  const squares = [...grass, ...gravel];
  const drawn = new THREE.Group();
  // One square of each is in the first frame, wherever the camera looks. So the graphics card prepares for them behind the
  // title, and the picture doesn't halt when the first ones come near.
  const firstOnes = [grass[0]!, gravel[0]!].map(({ copies }) => copies);
  for (const copies of firstOnes) copies.frustumCulled = false;
  let isFirstFrame = true;
  return {
    drawn,
    materials: [tuftMaterial, stoneMaterial],
    /** Keeps only what is close to the camera in the scene, as even hidden squares take time in every frame. */
    update(camera: THREE.Vector3) {
      if (isFirstFrame) {
        drawn.add(...firstOnes);
        isFirstFrame = false;
        return;
      }
      for (const copies of firstOnes) copies.frustumCulled = true;
      for (const { copies, middle, seenWithin } of squares) {
        const isSeen = camera.distanceTo(middle) < seenWithin;
        if (isSeen && !copies.parent) drawn.add(copies);
        else if (!isSeen && copies.parent) drawn.remove(copies);
      }
    },
    /** Draws only this share of the tufts, evenly thinned out. */
    thinTufts(share: number) {
      for (const { copies, all } of grass) copies.count = Math.ceil(all * share);
    },
  };
}
