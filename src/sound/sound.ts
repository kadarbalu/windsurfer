import type { CruiseState } from '../cruise/cruise';
import { createSoundscape } from './soundscape';

const FADE_SECONDS = 0.08;

/** Plays the soundscape through the speakers. Browsers allow that only once the player has pressed a key or clicked. */
export function createSound() {
  let playing: ReturnType<typeof start> | undefined;
  let muted = false;

  function start() {
    const context = new AudioContext();
    const volume = context.createGain();
    volume.gain.value = muted ? 0 : 1;
    volume.connect(context.destination);
    return { context, volume, soundscape: createSoundscape(context, volume) };
  }

  /** Nothing moves in a hidden tab, so nothing should sound there either. */
  function resumeOrPause() {
    if (!playing) return;
    if (document.hidden) void playing.context.suspend();
    // A browser may refuse, and the next press then tries again.
    else playing.context.resume().catch(() => {});
  }

  function wake() {
    // Browsers don't count some keys, such as Shift and Escape, and warn about sound that starts with them.
    if (navigator.userActivation?.hasBeenActive === false) return;
    playing ??= start();
    resumeOrPause();
  }
  // Every press counts and not just the first, because a browser may stop the sound by itself.
  addEventListener('keydown', wake, { capture: true });
  addEventListener('pointerdown', wake, { capture: true });
  document.addEventListener('visibilitychange', resumeOrPause);

  return {
    /** Mutes all sound, or restores it. */
    toggleMute() {
      muted = !muted;
      playing?.volume.gain.setTargetAtTime(muted ? 0 : 1, playing.context.currentTime, FADE_SECONDS);
    },
    update(state: CruiseState, seconds: number) {
      if (playing?.context.state === 'running') playing.soundscape.update(state, seconds);
    },
  };
}
