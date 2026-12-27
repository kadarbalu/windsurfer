/** Gives another number from 0 up to 1 each time it is called. */
export type Random = () => number;

/** A number somewhere between two others, another one on every visit. */
export const between = (low: number, high: number) => low + Math.random() * (high - low);

/** Random numbers from 0 to 1 that come out the same on every visit. */
export function createRandom(seed: number): Random {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}
