/** Below this many frames per second the picture has to become plainer. Screens that show 50 are fast enough. */
const TOO_SLOW = 45;
/** The pace is judged over this long. One slow stretch can come from a single stall, so it takes two in a row. */
const STRETCH_SECONDS = 1.5;
/** The first frames are always slow, so they don't count. */
const WARM_UP_SECONDS = 2;
/** All the steps together have to bring at least this gain, or something else sets the pace, such as a battery saver. */
const WORTHWHILE = 1.1;
/** Where the steps brought nothing, only a pace below this share of what it was then counts as too slow. */
const MUCH_WORSE = 0.8;

/**
 * Finds how plain a picture this computer needs for a good pace: from 0, the fullest, to `plainest`.
 * It goes one way, because a picture that keeps changing would distract. It goes back only where that brought nothing.
 */
export function createPaceKeeper(plainest: number, choose: (plainness: number) => void) {
  let plainness = 0;
  let warmUp = WARM_UP_SECONDS;
  let frames = 0;
  let seconds = 0;
  let wasSlow = false;
  let tooSlow = TOO_SLOW;
  /** The pace with the fullest picture, if every step since then followed at once. Older paces belong to other places. */
  let paceBefore: number | undefined;

  const change = (to: number) => {
    plainness = to;
    choose(plainness);
  };
  const forget = () => {
    frames = seconds = 0;
    wasSlow = false;
    paceBefore = undefined;
  };

  /** Judges a stretch by its frames per second. */
  function judge(pace: number) {
    if (pace >= tooSlow) return forget();
    wasSlow = !wasSlow;
    if (wasSlow) return;
    if (plainness < plainest) {
      if (plainness === 0) paceBefore = pace;
      change(plainness + 1);
    } else if (paceBefore !== undefined && pace < paceBefore * WORTHWHILE) {
      tooSlow = pace * MUCH_WORSE;
      forget();
      change(0);
    } else paceBefore = undefined;
  }

  return {
    get plainness() {
      return plainness;
    },
    /** Starts judging afresh, after the page was hidden or changed its size. */
    forget,
    /** Counts a frame that took this many seconds. */
    add(frameSeconds: number) {
      if (warmUp > 0) {
        warmUp -= frameSeconds;
        return;
      }
      frames++;
      seconds += frameSeconds;
      if (seconds < STRETCH_SECONDS) return;
      const pace = frames / seconds;
      frames = seconds = 0;
      judge(pace);
    },
  };
}
