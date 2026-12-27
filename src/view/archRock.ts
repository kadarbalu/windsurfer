import { island } from '../cruise/island';

/** Height of the rock's middle at the top of the arch, and how thick it is there, in metres. */
const TOP = 25;
const NECK = 6.2;
/** How much wider than thick the rock is at the top. */
const WIDER = 1.45;
const SECTIONS = 40;

/** One cut through the rock of the arch. */
export interface ArchSection {
  /** From 0 at the headland to 1 at the pillar. */
  readonly share: number;
  /** The middle of the cut. */
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** Which way the outside of the bend faces: 0 towards the headland, a quarter turn is up. */
  readonly angle: number;
  /** From the middle to the outside, in metres. */
  readonly thickness: number;
  /** How much further the rock reaches east and west than that. */
  readonly widening: number;
  /** 1 where the rock stands upright as a foot, 0 at the top. */
  readonly upright: number;
}

/** The arch as cuts from the headland, over the top, down to the pillar. Its feet go on below the water. */
export const archSections: readonly ArchSection[] = Array.from({ length: SECTIONS + 1 }, (_, i) => {
  const { headland, pillar } = island.arch;
  // The inner foot stands inside the headland, a little back from its shoreline.
  const inner = { z: headland.z + 4, radius: 12 };
  const share = i / SECTIONS;
  const angle = -0.12 + share * (Math.PI + 0.24);
  const upright = Math.abs(Math.cos(angle)) ** 1.6;
  const foot = inner.radius + (pillar.radius - inner.radius) * share;
  return {
    share,
    x: headland.x + (pillar.x - headland.x) * share,
    y: Math.sin(angle) * TOP,
    z: (inner.z + pillar.z) / 2 + (Math.cos(angle) * (inner.z - pillar.z)) / 2,
    angle,
    thickness: NECK + (foot - NECK) * upright,
    widening: WIDER - (WIDER - 1) * upright,
    upright,
  };
});

/** Metres from a point in the air to the rock of the arch, a little less at times. Below zero is inside it. */
export function distanceToArch(x: number, y: number, z: number): number {
  let nearest = Infinity;
  for (const section of archSections) {
    const across = (x - section.x) / section.widening;
    nearest = Math.min(nearest, Math.hypot(across, y - section.y, z - section.z) - section.thickness);
  }
  return nearest;
}
