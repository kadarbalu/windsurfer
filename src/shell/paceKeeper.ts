/** Below this many frames per second the picture has to become plainer. */
const TOO_SLOW = 50;
/** The pace is judged over this long. One slow stretch can be chance, so it takes two in a row. */
const STRETCH_SECONDS = 1.5;
/** The first frames are always slow, so they don't count. */
const WARM_UP_SECONDS = 2;
/** A frame counts for no longer than this, so that a single stall weighs little. */
const LONGEST_FRAME_SECONDS = 1;
/** Two steps have to bring at least this gain, or something else holds the pace down, such as a battery saver. */
const WORTHWHILE = 1.1;
/** After giving up it tries again only if the pace falls to this share of what it was. */
const MUCH_WORSE = 0.8;

/**
 * Finds how rich a picture this computer can draw at a good pace: from 0, the fullest, to `plainest`.
 * It mostly goes one way, because a picture that keeps changing would distract.
 */
export function createPaceKeeper(plainest: number, choose: (level: number) => void) {
  let level = 0;
  let warmUp = WARM_UP_SECONDS;
  let frames = 0;
  let seconds = 0;
  let wasSlow = false;
  /** The pace measured at each level so far, in frames per second. */
  let paces: number[] = [];
  let gaveUpAt = Infinity;

  const change = (to: number) => {
    level = to;
    choose(level);
  };

  function judge(pace: number) {
    const slow = pace < TOO_SLOW && pace < gaveUpAt * MUCH_WORSE;
    const twice = slow && wasSlow;
    wasSlow = slow && !twice;
    if (!twice) return;
    if (gaveUpAt < Infinity) paces = [];
    gaveUpAt = Infinity;
    paces[level] = pace;
    const before = paces[level - 2];
    if (before !== undefined && pace < before * WORTHWHILE) {
      gaveUpAt = pace;
      change(level - 2);
    } else if (level < plainest) change(level + 1);
  }

  return {
    get level() {
      return level;
    },
    /** Counts a frame that took this many seconds. */
    add(frameSeconds: number) {
      if (warmUp > 0) {
        warmUp -= frameSeconds;
        return;
      }
      frames++;
      seconds += Math.min(frameSeconds, LONGEST_FRAME_SECONDS);
      if (seconds < STRETCH_SECONDS) return;
      judge(frames / seconds);
      frames = seconds = 0;
    },
  };
}
