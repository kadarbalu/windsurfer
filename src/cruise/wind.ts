import { clamp, degrees } from '../angles';

export interface Wind {
  /** The direction the wind blows from, in radians clockwise from north. */
  readonly from: number;
  /** Metres per second. */
  readonly speed: number;
}

/** The steady main wind that gusts and shifts vary around. */
export const PREVAILING_WIND: Wind = { from: 0, speed: 8 };

/** Gusts add up to this share of the prevailing wind's speed. */
export const STRONGEST_GUST = 0.25;
/** How far the wind shifts to either side of the prevailing wind. */
export const WIDEST_SHIFT = degrees(10);
/** The gust waves, from -1 to 1, bring a gust above the first level and its full strength at the second. */
const GUST_BEGINS = 0.1;
const GUST_PEAKS = 0.9;

/** Gives the wind at any moment of a cruise, in seconds from its start. The same seed always brings the same wind. */
export function createWind(seed: number): (time: number) => Wind {
  // Waves that start at different points for each seed and never line up for long.
  const wave = (period: number, order: number) => {
    const start = Math.abs(Math.sin(seed * 12.9898 + order * 78.233) * 43758.5453) % 1;
    return (time: number) => Math.sin((time / period + start) * Math.PI * 2);
  };
  const [gustA, gustB] = [wave(47, 1), wave(29, 2)];
  const [shiftA, shiftB] = [wave(113, 3), wave(61, 4)];

  return (time) => {
    const rise = clamp((0.55 * gustA(time) + 0.45 * gustB(time) - GUST_BEGINS) / (GUST_PEAKS - GUST_BEGINS), 0, 1);
    const gust = rise * rise * (3 - 2 * rise);
    return {
      from: PREVAILING_WIND.from + WIDEST_SHIFT * (0.6 * shiftA(time) + 0.4 * shiftB(time)),
      speed: PREVAILING_WIND.speed * (1 + STRONGEST_GUST * gust),
    };
  };
}
