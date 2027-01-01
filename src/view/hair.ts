import * as THREE from 'three';
import { degrees, wrapAngle } from '../angles';
import { RIM_TO_TOP, capAt } from './cap';
import type { Daylight } from './daylight';
import { BUMP_GLSL, NOISE_GLSL } from './glsl';
import { finish } from './gloss';
import { createSheet, steps } from './sheet';

/*
 * The hair is made in the resting model's own metres, and goes by the same angles as the cap: 0 at the back
 * of the head, a quarter turn at the ears and half a turn at the forehead.
 */

/** Where the hair ends, by the angle in degrees to either side. It goes behind and over the ear, and down in front of it. */
const HAIRLINE: readonly (readonly [angle: number, y: number])[] = [
  [0, 1.621], [22, 1.617], [42, 1.623], [58, 1.64], [67, 1.664], [74, 1.698], [80, 1.709], [97, 1.709],
  [101, 1.69], [104, 1.679], [112, 1.68], [118, 1.7], [126, 1.72], [180, 1.738],
];
/** The hair goes this far up under the cap, to be seen through the opening. */
const UNDER_CAP = 0.42;
/** About how far the hair is from the middle of the head. */
const AROUND = 0.095;
const COLUMNS = 144;

function hairlineAt(angle: number) {
  const aside = Math.abs(wrapAngle(angle)) / degrees(1);
  const next = Math.max(1, HAIRLINE.findIndex(([at]) => at >= aside));
  const [[from, low], [to, high]] = [HAIRLINE[next - 1]!, HAIRLINE[next]!];
  return THREE.MathUtils.lerp(low, high, THREE.MathUtils.smoothstep(aside, from, to));
}

/** Uneven locks around the head, from 0 to 1. */
const lockAt = (angle: number) => 0.5 + 0.28 * Math.sin(angle * 21 + 2 * Math.sin(angle * 5)) + 0.22 * Math.sin(angle * 47 + 1.3);

/** The head at rest, in the model's own metres. */
export interface Scalp {
  /** The skin where a level line towards `inside` first meets it, and how much it moves with each of `bones`. */
  skinTowards(inside: THREE.Vector3, from: THREE.Vector3): { readonly at: THREE.Vector3; readonly weights: readonly number[] };
  /** What moves the skin of the head and neck. The head itself is the first. */
  readonly bones: readonly THREE.Bone[];
}

/** Short hair, from under the cap to a natural hairline. It is skinned like the head, as the nape bends with the neck. */
export function createHair(daylight: Daylight, scalp: Scalp) {
  const withHead = scalp.bones.map((_, i) => (i === 0 ? 1 : 0));
  // The strands don't meet where the ends of this do, so that is above an ear, where little of it shows.
  const columns = steps(-Math.PI / 2, 1.5 * Math.PI, COLUMNS).map((angle) => {
    const lock = lockAt(angle);
    const rim = capAt(angle, 0);
    const end = Math.min(hairlineAt(angle), rim.y - 0.002) - 0.004 * lock;
    const hangs = rim.y - end;
    const hidden = steps(UNDER_CAP, 0, 7).map((up) => ({
      at: capAt(angle, up, -0.0055),
      weights: withHead,
      strand: [angle * AROUND, hangs + up * RIM_TO_TOP],
    }));
    const inside = new THREE.Vector3(0, 0, capAt(0, 1).z);
    const outwards = new THREE.Vector3(-Math.sin(angle), 0, -Math.cos(angle));
    const shown = steps(0, 1, 14).slice(1).map((down) => {
      inside.y = rim.y - down * hangs;
      const { at, weights } = scalp.skinTowards(inside, inside.clone().addScaledVector(outwards, 0.3));
      // Fullest a little below the cap, and thin at the end. In front of the ears it is cut short, below the arms of the sunglasses.
      const full = (Math.cos(angle) > -0.1 ? Math.min(0.008, 0.0025 + 0.12 * hangs) : 0.0025) * (0.75 + 0.5 * lock);
      const thick = 0.0013 + full * Math.min(1, 0.35 + down * 2.5) * Math.sqrt(1 - down ** 2.5);
      return { at: at.addScaledVector(outwards, thick), weights, strand: [angle * AROUND, hangs * (1 - down)] };
    });
    return [...hidden, ...shown].reverse();
  });
  const rows = columns[0]!.map((_, i) => columns.map((column) => column[i]!));
  const shape = createSheet(
    rows.map((row) => row.map(({ at }) => at)),
    {
      extra: {
        aStrand: rows.map((row) => row.map(({ strand }) => strand)),
        skinWeight: rows.map((row) => row.map(({ weights }) => [...weights, 0, 0, 0].slice(0, 4))),
      },
    },
  );
  // Every point names the same bones, and its weights say how much each counts.
  const named = [0, 1, 2, 3].map((i) => (i < scalp.bones.length ? i : 0));
  const { count } = shape.getAttribute('position');
  shape.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(Array<number[]>(count).fill(named).flat(), 4));

  const material = new THREE.MeshStandardMaterial({ color: 0x58351f, roughness: 0.55, side: THREE.DoubleSide });
  // Softens the ends of the strands without sorting.
  material.alphaToCoverage = true;
  // The picture's own alpha has to stay as it is, or the page would shine through there.
  material.blending = THREE.CustomBlending;
  material.blendSrc = THREE.OneFactor;
  material.blendDst = THREE.ZeroFactor;
  material.blendSrcAlpha = THREE.ZeroFactor;
  material.blendDstAlpha = THREE.OneFactor;
  finish(material, daylight, {
    attributes: 'attribute vec2 aStrand;',
    // Metres around the head, and metres from the end of the hair.
    varyings: 'varying vec2 vStrand;',
    vertex: 'vStrand = aStrand;',
    functions: `${NOISE_GLSL}\n${BUMP_GLSL}`,
    surface: /* glsl */ `
      float pixel = max(length(fwidth(vStrand)), 0.00001);
      // Strands lean a little to one side or the other.
      float across = vStrand.x + 0.006 * sin(vStrand.y * 70.0 + vStrand.x * 40.0);
      float lock = noise(vec2(across * 190.0, vStrand.y * 22.0));
      float strand = noise(vec2(across * 1100.0, vStrand.y * 45.0));
      float fine = 1.0 - smoothstep(0.0004, 0.0012, pixel);
      float locks = 1.0 - smoothstep(0.003, 0.008, pixel);
      diffuseColor.rgb *= 1.0 + locks * 0.7 * (lock - 0.5) + fine * 0.9 * (strand - 0.5);
      normal = bumped(normal, 0.0022 * locks * lock + 0.0005 * fine * strand);
      // Each strand ends somewhere else.
      float ends = 0.011 * mix(0.5, 0.65 * strand + 0.35 * lock, fine);
      diffuseColor.a = smoothstep(-0.5, 0.5, (vStrand.y - ends) / max(pixel, 0.0006));
      if (diffuseColor.a < 0.02) discard;`,
    gloss: 0,
  });
  return { shape, material };
}
