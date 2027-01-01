import { paint } from './glsl';
import { createOutline, type Outline } from './outline';

/** How a board looks. They all sail the same. */
export interface BoardDesign {
  readonly name: string;
  readonly outline: Outline;
  /** How thick it is under the feet. It gets thinner towards the nose and tail. */
  readonly thickness: number;
  /** How far the nose curves up, in metres, and how far behind the middle of the rig that begins. */
  readonly scoop: { readonly height: number; readonly from: number };
  /** How far the rounding of the edges reaches in over the deck, and in under the board at the middle and the tail. */
  readonly rails: { readonly over: number; readonly under: number; readonly underTail: number };
  /** GLSL that sets `colour` at `at`, in metres, where `inside` is how far it is from the edge. Underneath that is negative. It may use `band` and `noise`. */
  readonly paintwork: string;
  /** The same paint for a small picture from above: a colour and the marks on it, as SVG paths in metres. Fine lines are wider there, or left out. */
  readonly picture: { readonly colour: number; readonly marks: readonly { readonly path: string; readonly colour: number }[] };
  /** Where the deck pad begins and ends, and how far inside the edge it stays. */
  readonly pad: { readonly from: number; readonly to: number; readonly inset: number; readonly colour: number; readonly grooves: Grooves };
  /** Where the slot for the mast begins and ends. */
  readonly slot: { readonly from: number; readonly to: number };
  /** The middle of each footstrap, and how far its back end turns in to follow the edge. */
  readonly straps: readonly { readonly x: number; readonly z: number; readonly turn?: number }[];
  readonly strapColour: number;
  readonly fin: FinShape;
}

export type Grooves = 'diamonds' | 'squares' | 'planks';

interface FinShape {
  /** Where its front edge meets the board. */
  readonly from: number;
  readonly depth: number;
  /** How long it is at the board, from front to back. */
  readonly length: number;
  /** How far the tip is swept back. */
  readonly sweep: number;
  readonly colour: number;
}

const both = (x: number, z: number, turn = 0) => [{ x: -x, z, turn: -turn }, { x, z, turn }];

/**
 * The boards. The first is the one a cruise begins with unless the player chooses another.
 *
 * The windsurfer's steps are the same on all of them, so each is flat from 0.62 metres in front of the middle of the
 * rig to where the back foot stands, and its straps stay out of the way of the feet.
 * The simulation keeps the middle of the rig 2.2 metres off land, so a nose further out than that would go into a pier.
 */
export const BOARDS: readonly BoardDesign[] = [
  {
    name: 'Freeride',
    outline: createOutline([0, -1.32], [0.12, -1.275], [0.225, -1.11], [0.315, -0.75], [0.355, -0.25], [0.355, 0.2], [0.325, 0.65], [0.27, 1], [0.235, 1.12], [0.195, 1.172], [0.1, 1.18], [0, 1.18]),
    thickness: 0.125,
    scoop: { height: 0.15, from: -0.62 },
    rails: { over: 0.055, under: 0.035, underTail: 0.012 },
    paintwork: /* glsl */ `
      colour = ${paint(0xfff6e4)};
      // A nose in petrol, cut off in a sweeping line, with a fine golden one behind it.
      float sweep = at.z + 0.9 * abs(at.x) - 0.9 * at.x * at.x;
      colour = mix(colour, ${paint(0x14708a)}, band(sweep, -9.0, -0.78));
      colour = mix(colour, ${paint(0xe3a83c)}, band(sweep, -0.75, -0.725));
      // The tail the same.
      colour = mix(colour, ${paint(0x14708a)}, band(at.z, 1.09, 9.0));
      colour = mix(colour, ${paint(0xe3a83c)}, band(at.z, 1.055, 1.07));`,
    picture: {
      colour: 0xfff6e4,
      marks: [
        { path: 'M0 -.7Q.18 -.862 .36 -.907V-2H-.36V-.907Q-.18 -.862 0 -.7Z', colour: 0xe3a83c },
        { path: 'M0 -.78Q.18 -.942 .36 -.987V-2H-.36V-.987Q-.18 -.942 0 -.78Z', colour: 0x14708a },
        { path: 'M-.4 1.03H.4V2H-.4Z', colour: 0xe3a83c },
        { path: 'M-.4 1.09H.4V2H-.4Z', colour: 0x14708a },
      ],
    },
    pad: { from: -0.6, to: 1.03, inset: 0.058, colour: 0xc3d5d3, grooves: 'diamonds' },
    slot: { from: -0.29, to: -0.045 },
    straps: [...both(0.26, 0.42, 0.04), ...both(0.19, 0.89, 0.2)],
    strapColour: 0x1d3550,
    fin: { from: 0.83, depth: 0.34, length: 0.13, sweep: 0.09, colour: 0x14708a },
  },
  {
    name: 'Wave',
    outline: createOutline([0, -1.25], [0.03, -1.222], [0.11, -1.08], [0.2, -0.8], [0.255, -0.45], [0.291, -0.05], [0.298, 0.25], [0.285, 0.55], [0.235, 0.82], [0.155, 0.985], [0.075, 1.04], [0, 1.05]),
    thickness: 0.108,
    scoop: { height: 0.24, from: -0.62 },
    rails: { over: 0.042, under: 0.045, underTail: 0.04 },
    paintwork: /* glsl */ `
      colour = ${paint(0xfdfcf8)};
      // Slanting across the nose: a broad band in charcoal and a narrow one in ochre.
      float slant = at.z + 0.75 * at.x;
      colour = mix(colour, ${paint(0x2c3740)}, band(slant, -1.03, -0.82));
      colour = mix(colour, ${paint(0xe08a2e)}, band(slant, -0.79, -0.735));
      // Charcoal underneath.
      colour = mix(colour, ${paint(0x2c3740)}, band(inside, -9.0, -0.02));`,
    picture: {
      colour: 0xfdfcf8,
      marks: [
        { path: 'M-.3 -.805L.3 -1.255V-1.045L-.3 -.595Z', colour: 0x2c3740 },
        { path: 'M-.3 -.565L.3 -1.015V-.96L-.3 -.51Z', colour: 0xe08a2e },
      ],
    },
    pad: { from: -0.56, to: 0.995, inset: 0.03, colour: 0x9da9ad, grooves: 'squares' },
    slot: { from: -0.25, to: -0.05 },
    straps: [...both(0.235, 0.475, 0.06), { x: 0, z: 0.865 }],
    strapColour: 0xe08a2e,
    fin: { from: 0.72, depth: 0.25, length: 0.115, sweep: 0.12, colour: 0xe08a2e },
  },
  {
    name: 'Longboard',
    outline: createOutline([0, -2.18], [0.065, -2.139], [0.14, -1.981], [0.215, -1.62], [0.28, -1.033], [0.318, -0.4], [0.325, 0.2], [0.305, 0.7], [0.255, 1.1], [0.215, 1.27], [0.15, 1.325], [0, 1.33]),
    thickness: 0.135,
    scoop: { height: 0.2, from: -1 },
    rails: { over: 0.04, under: 0.04, underTail: 0.02 },
    paintwork: /* glsl */ `
      colour = ${paint(0xf8ebcd)};
      // A strip of wood along the middle between two fine lines, and one more line along the edge.
      float grain = noise(vec2(at.x * 260.0, at.z * 5.0));
      colour = mix(colour, ${paint(0xa67c48)} * (0.82 + 0.3 * grain), band(abs(at.x), -1.0, 0.026));
      colour = mix(colour, ${paint(0x1f4f78)}, band(abs(at.x), 0.04, 0.05));
      colour = mix(colour, ${paint(0x1f4f78)}, band(inside, 0.03, 0.042));`,
    picture: {
      colour: 0xf8ebcd,
      marks: [
        { path: 'M-.07 -3H.07V2H-.07Z', colour: 0x1f4f78 },
        { path: 'M-.035 -3H.035V2H-.035Z', colour: 0xa67c48 },
      ],
    },
    pad: { from: -0.72, to: 1.16, inset: 0.046, colour: 0xd9c49a, grooves: 'planks' },
    slot: { from: -0.34, to: -0.045 },
    straps: [...both(0.252, 0.42, 0.05), ...both(0.175, 0.98, 0.16)],
    strapColour: 0x1f4f78,
    fin: { from: 0.86, depth: 0.42, length: 0.19, sweep: 0.2, colour: 0x1f4f78 },
  },
];
