import { smooth } from '../angles';
import { island } from './island';
import { PREVAILING_WIND } from './wind';

/** One train of waves. Swell is a few of them on top of each other. */
interface WaveTrain {
  /** Metres from still water up to a crest, where the swell is at its largest. */
  readonly height: number;
  /** Metres from crest to crest. */
  readonly length: number;
  /** Radians that the waves travel to the right of straight downwind. */
  readonly aside: number;
}

const TRAINS: readonly WaveTrain[] = [
  { height: 0.5, length: 46, aside: 0 },
  { height: 0.25, length: 29, aside: 0.35 },
  { height: 0.12, length: 17, aside: -0.45 },
];

const GRAVITY = 9.8;

/**
 * The swell's waves, ready to add up: at a point and time each one's height is
 * `height * sin(alongX * x + alongZ * z - turning * time)`. The scenery draws the sea from these same numbers.
 */
export const swellWaves = TRAINS.map(({ height, length, aside }) => {
  const along = (Math.PI * 2) / length;
  const towards = PREVAILING_WIND.from + Math.PI + aside;
  return {
    height,
    length,
    alongX: Math.sin(towards) * along,
    alongZ: -Math.cos(towards) * along,
    // Longer waves travel faster, as they do in deep water.
    turning: Math.sqrt(GRAVITY * along),
  };
});

/** What is left of the swell on the sheltered side. */
const CALMEST = 0.08;
/** From this far off the shore the land no longer calms the swell. */
const SHORE_REACH = 70;
/** Shelter grows from nothing this far north of the island's middle to full this far south of it. */
const SHELTER_GROWS_WITHIN = 220;
/** Towards the island's ends shelter starts to weaken this far inside them, and is gone this far past them. */
const WEAKENS_INSIDE = 200;
const GONE_PAST = 300;

/** How large the swell is at a place, from 0 at the shore to 1 out on the open side. */
export function swellSize(x: number, z: number): number {
  const { west, east } = island.bounds;
  /** Metres beyond the island's nearer end, or below zero alongside it. */
  const beyond = Math.max(west - x, x - east);
  // The island shelters what lies downwind of it, less and less towards its two ends and past them.
  const sheltered =
    smooth((z + SHELTER_GROWS_WITHIN) / (2 * SHELTER_GROWS_WITHIN)) *
    (1 - smooth((beyond + WEAKENS_INSIDE) / (WEAKENS_INSIDE + GONE_PAST)));
  const offshore = smooth(island.nearestShore(x, z).distance / SHORE_REACH);
  return (1 - (1 - CALMEST) * sheltered) * offshore;
}

/** The water's height above still water at a place and time, and how steeply its waves rise towards east and south. */
export function swellAt(x: number, z: number, time: number) {
  const size = swellSize(x, z);
  let [height, risingEast, risingSouth] = [0, 0, 0];
  for (const wave of swellWaves) {
    const phase = wave.alongX * x + wave.alongZ * z - wave.turning * time;
    height += size * wave.height * Math.sin(phase);
    const steepness = size * wave.height * Math.cos(phase);
    risingEast += steepness * wave.alongX;
    risingSouth += steepness * wave.alongZ;
  }
  return { height, risingEast, risingSouth };
}
