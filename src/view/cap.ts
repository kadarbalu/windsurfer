import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { degrees } from '../angles';
import type { Daylight } from './daylight';
import { BUMP_GLSL, NOISE_GLSL } from './glsl';
import { finish } from './gloss';
import type { SailColours } from './sails';
import { createSheet, steps } from './sheet';

/*
 * The cap is made in the resting model's own metres, in which the model looks along +z. Angles go around
 * it from the back of the head, where a cap worn backwards has its brim, and grow towards the model's right.
 */

/** How far behind the model's origin the middle of the cap is. */
const MIDDLE_Z = 0.05;
/** From the middle to the cloth at the rim: aside, and to the back and the front. The head is narrower at the back than at the forehead. */
const ASIDE = 0.0805;
const BACK = { reach: 0.104, squareness: 2.2 } as const;
const FRONT = { reach: 0.1145, squareness: 2.7 } as const;
/** The rim rests on the ears, and is higher at the forehead than at the nape. */
const RIM_Y = 1.713;
const RIM_RISE = 0.27;
const TOP_Y = 1.825;
/** How upright the crown's sides are. 2 would make it round. */
const UPRIGHT = 2.5;
const PANELS = 6;
const PANEL = (Math.PI * 2) / PANELS;
/** How far the panels bulge between their seams, as a share of the crown's size. */
const BULGE = 0.014;
/** About how long the cloth is from the rim to the top. */
export const RIM_TO_TOP = 0.135;

/** The opening over the forehead: half its width as an angle, and how much of the way to the top it reaches. */
const OPENING = { aside: degrees(19), up: 0.3 } as const;
const STRAP = { from: 0.015, to: 0.115 } as const;
const BRIM = { aside: degrees(68), length: 0.07, thickness: 0.0032 } as const;

/** How far apart the rows of stitches on the brim and strap are. */
const ROW = 0.0095;
/** About how much cloth there is along the brim and strap for each step of an angle or share, for the length of their stitches. */
const EDGE_REACH = 0.11;

/** How far the rim is from the middle in a direction. */
function rimReach(angle: number) {
  const { reach, squareness } = Math.cos(angle) > 0 ? BACK : FRONT;
  const part = (n: number) => Math.abs(n) ** squareness;
  return (part(Math.sin(angle) / ASIDE) + part(Math.cos(angle) / reach)) ** (-1 / squareness);
}

/** How wide the cap is at a height, as a share of its width at the rim. */
const levelAt = (up: number) => Math.max(0, Math.cos((Math.max(0, up) * Math.PI) / 2)) ** (2 / UPRIGHT);

/** A point on the cap, `up` from 0 at the rim to 1 at the top, and `outwards` from the cloth in metres. */
export function capAt(angle: number, up: number, outwards = 0) {
  const rise = Math.sin((Math.max(0, up) * Math.PI) / 2) ** (2 / UPRIGHT);
  const rim = rimReach(angle);
  const bulge = 1 + BULGE * Math.sqrt(Math.abs(Math.sin((angle * PANELS) / 2)));
  const reach = rim * levelAt(up) * bulge + outwards * Math.cos((up * Math.PI) / 2);
  const rimY = RIM_Y - RIM_RISE * rim * Math.cos(angle);
  return new THREE.Vector3(
    -reach * Math.sin(angle),
    rimY + (TOP_Y - rimY) * rise + outwards * Math.sin((up * Math.PI) / 2),
    MIDDLE_Z - reach * Math.cos(angle),
  );
}

/** How high up the cloth begins: at the rim, or above the opening. */
const clothFrom = (angle: number) =>
  OPENING.up * Math.sqrt(Math.max(0, 1 - ((Math.PI - Math.abs(angle)) / OPENING.aside) ** 2));

/** The crown, whose lower edge is turned in. `aSewn` is how far a point is from the nearest seam and from the lower edge, in metres. */
function createCrown() {
  // Close together at the corners of the opening, and with one on each seam and in the middle of each panel.
  const clear = Math.PI - OPENING.aside - 0.03;
  const angles = [
    ...steps(-Math.PI, Math.PI, 96).filter((angle) => Math.abs(angle) < clear),
    ...steps(-Math.PI / 2, Math.PI / 2, 28).map((turn) => Math.PI + OPENING.aside * Math.sin(turn)),
  ];
  const wrapped = (angle: number) => (angle > Math.PI ? angle - Math.PI * 2 : angle);
  const levels: readonly (readonly [up: number, outwards: number])[] = [
    [0.09, -0.0035],
    [0, -0.003],
    [-0.008, -0.0015],
    ...steps(0, 0.99, 20).map((up) => [up, 0] as const),
  ];
  const upFrom = (angle: number, up: number) => clothFrom(wrapped(angle)) + up * (1 - clothFrom(wrapped(angle)));
  const rows = levels.map(([up, outwards]) => angles.map((angle) => capAt(angle, upFrom(angle, up), outwards)));
  const sewn = levels.map(([up]) =>
    angles.map((angle) => {
      const fromSeam = Math.abs(angle - Math.round(angle / PANEL) * PANEL);
      return [fromSeam * rimReach(angle) * levelAt(upFrom(angle, up)), up * (1 - clothFrom(wrapped(angle))) * RIM_TO_TOP];
    }),
  );
  return createSheet(rows, { ring: true, extra: { aSewn: sewn } });
}

/** The strap across the opening. Its ends go under the cloth beside it. */
function createStrap() {
  const ends = OPENING.aside + 0.07;
  const angles = steps(Math.PI - ends, Math.PI + ends, 24);
  // Once around its edges.
  const edges = [[STRAP.from, -0.0025], [STRAP.from, 0], [STRAP.to, 0], [STRAP.to, -0.0025], [STRAP.from, -0.0025]] as const;
  const rows = edges.map(([up, outwards]) => angles.map((angle) => capAt(angle, up, outwards - 0.0005)));
  // Two rows of stitches, sewn like the brim.
  const sewn = edges.map(([up]) => angles.map((angle) => [up === STRAP.from ? 0 : 2 * ROW, angle * EDGE_REACH]));
  return createSheet(rows, { extra: { aSewn: sewn } });
}

/** The brim over the nape, curved down at its sides. `aSewn` is how far a point is from the front edge and along it, in metres. */
function createBrim() {
  const { aside, length, thickness } = BRIM;
  // Over the top to the edge, and back below.
  const section = [
    ...steps(-0.06, 0.97, 10).map((out) => [out, 0] as const),
    [1, -0.5] as const,
    ...steps(0.97, -0.06, 6).map((out) => [out, -1] as const),
  ];
  const across = steps(-1, 1, 48);
  const placed = section.map(([out, below]) =>
    across.map((share) => {
      const reach = length * (1 - Math.abs(share) ** 2.8) ** 0.55;
      const droop = 0.3 + 0.62 * share ** 2;
      const point = capAt(share * aside, 0.005, 0.0005);
      const way = new THREE.Vector3(-0.12 * share, -droop, -1).normalize();
      // It arches a little on its way out.
      point.addScaledVector(way, out * reach).y += 0.005 * Math.sin(Math.PI * Math.max(0, out)) * (reach / length);
      point.y += below * thickness * Math.min(1, reach / 0.01);
      return { point, sewn: [(1 - out) * length, share * EDGE_REACH] };
    }),
  );
  return createSheet(
    placed.map((row) => row.map(({ point }) => point)),
    { extra: { aSewn: placed.map((row) => row.map(({ sewn }) => sewn)) } },
  );
}

/** Cloth that is sewn together. `sewing` is GLSL that may change `thread`, the share of it that is thread, and `height`, in metres. */
function createCloth(daylight: Daylight, sewing: string) {
  const cloth = new THREE.MeshStandardMaterial({ roughness: 0.85 });
  finish(cloth, daylight, {
    attributes: 'attribute vec2 aSewn;',
    varyings: 'varying vec2 vSewn;\nvarying vec3 vOnCap;',
    vertex: 'vSewn = aSewn;\nvOnCap = position;',
    functions: /* glsl */ `
      ${NOISE_GLSL}
      ${BUMP_GLSL}
      // A row of stitches, seen as an even line from further away, and then not at all.
      float stitches(float fromRow, float along, float pixel) {
        float line = (1.0 - smoothstep(0.0005, 0.0005 + max(pixel, 0.0003), abs(fromRow))) * min(1.0, 0.001 / pixel);
        float dash = abs(fract(along / 0.0042) - 0.5);
        return line * mix(smoothstep(0.1, 0.2, dash), 0.7, smoothstep(0.0008, 0.002, pixel));
      }`,
    surface: /* glsl */ `
      float pixel = max(length(fwidth(vSewn)), 0.00001);
      float thread = 0.0;
      float height = 0.0;
      ${sewing}
      // The weave, and where the cloth has faded a little.
      float weave = noise(vec2(vOnCap.x + vOnCap.z, vOnCap.y - vOnCap.z) * 1400.0) - 0.5;
      diffuseColor.rgb *= 1.0 + 0.14 * weave * (1.0 - smoothstep(0.0002, 0.0007, pixel));
      diffuseColor.rgb *= 0.95 + 0.1 * noise(vOnCap.xy * 45.0 + vOnCap.z * 30.0);
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.5 + 0.32, 0.75 * thread);
      normal = bumped(normal, height);`,
    gloss: 0,
  });
  return cloth;
}

/** A cap worn backwards, to be carried by the head of the resting model. */
export function createCap(daylight: Daylight) {
  // Each seam is a groove between two rows of stitches, and the hem has a row of its own.
  const crownCloth = createCloth(
    daylight,
    /* glsl */ `
    thread = stitches(vSewn.x - 0.0042, vSewn.y, pixel) + stitches(vSewn.y - 0.013, vSewn.x, pixel);
    float groove = exp(-vSewn.x * vSewn.x / 0.0000045);
    height = -0.0011 * groove;
    diffuseColor.rgb *= 1.0 - 0.45 * groove;`,
  );
  const brimCloth = createCloth(
    daylight,
    /* glsl */ `
    float row = fract(vSewn.x / ${ROW}) - 0.5;
    thread = stitches(row * ${ROW}, vSewn.y, pixel);
    height = 0.00035 * cos(row * 6.2832);`,
  );
  const strap = createStrap();
  const button = new THREE.SphereGeometry(1, 20, 10).scale(0.0085, 0.0045, 0.0085).translate(0, TOP_Y + 0.0005, MIDDLE_Z);
  // It has no seams.
  button.setAttribute('aSewn', new THREE.BufferAttribute(new Float32Array(button.getAttribute('position').count * 2).fill(0.05), 2));
  button.deleteAttribute('uv');

  const cap = new THREE.Group();
  cap.add(new THREE.Mesh(createCrown(), crownCloth));
  cap.add(new THREE.Mesh(mergeGeometries([createBrim(), strap, button]), brimCloth));
  return {
    cap,
    /** Gives it the colours of a sail. */
    dress({ main, accent }: SailColours) {
      crownCloth.color.set(main);
      brimCloth.color.set(accent);
    },
  };
}
