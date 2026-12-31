import { clamp, degrees, wrapAngle } from '../angles';
import { TURN_RATE, type CruiseState } from './cruise';
import { WIDEST_SHIFT } from './wind';

/** Where the windsurfer is in changing from one side of the sail to the other. */
export interface Stance {
  /** From -1, settled on the left of the board, to 1, settled on the right. */
  readonly across: number;
  /** What takes them across, or undefined once they are settled. */
  readonly move: 'tack' | undefined;
}

const TACK_SECONDS = 1.2;
/** How fast they cross in a tack. Their whole way, from -1 to 1, is 2 long. */
const TACK_PACE = 2 / TACK_SECONDS;
/** How long they take to turn round when the player steers back. */
const REVERSAL_SECONDS = 0.3;
/** The same as a change of pace per second. */
const REVERSAL_RATE = (2 * TACK_PACE) / REVERSAL_SECONDS;
/**
 * They go by where the nose will point this much later if the turn goes on, so they
 * tell a turn from a shift of the wind. It is longer than a tack, so that they go back
 * as soon as the player steers back, however far they have come.
 */
const FORESIGHT_SECONDS = 1.5;
/** The nose is across the wind once it points this far past it. */
const ACROSS_WIND = degrees(3);
/** No turn changes the heading by this much more than the steering can. Only returning to the start does. */
const LEAP = degrees(5);
/** Within this angle of the board's middle the sail is passing from one side to the other. */
export const SAIL_AMIDSHIPS = 0.2;

/** Decides which side of the sail the windsurfer is on, from the cruise alone. It never changes the cruise. */
export function createChangingSides() {
  let across = 0;
  /** The side they are on or going to: -1 or 1. */
  let goal = -1;
  /** How fast they are crossing, and which way. */
  let pace = 0;
  let lastHeading: number | undefined;

  /** Where they are after going on towards the goal. It is worked out exactly, so the frame rate makes no difference. */
  const cross = (from: number, seconds: number) => {
    const wanted = goal * TACK_PACE;
    const turning = Math.min(seconds, Math.abs(wanted - pace) / REVERSAL_RATE);
    const before = pace;
    pace = turning < seconds ? wanted : pace + Math.sign(wanted - pace) * REVERSAL_RATE * turning;
    return clamp(from + ((before + pace) / 2) * turning + wanted * (seconds - turning), -1, 1);
  };

  return {
    /** Follows the cruise to its present state, `seconds` after the last one. */
    update(state: CruiseState, seconds: number): Stance {
      const offWind = wrapAngle(state.heading - state.wind.from);
      // They stand on the side that the wind comes from.
      const windward = offWind > 0 ? -1 : 1;
      const turned = wrapAngle(state.heading - (lastHeading ?? state.heading));
      if (lastHeading === undefined || Math.abs(turned) > TURN_RATE * seconds + LEAP) {
        lastHeading = state.heading;
        across = goal = windward;
        return { across, move: undefined };
      }
      lastHeading = state.heading;
      if (seconds > 0) {
        /** How far past the wind the nose is on the side away from the goal, now and soon. */
        const past = offWind * goal;
        const pastSoon = past + (turned / seconds) * FORESIGHT_SECONDS * goal;
        if (across !== goal) {
          if (pastSoon > ACROSS_WIND) goal = -goal;
        } else if (past > ACROSS_WIND && past < degrees(90) && pastSoon > WIDEST_SHIFT) {
          goal = -goal;
          pace = goal * TACK_PACE;
        }
        if (across !== goal) across = cross(across, seconds);
      }
      if (across === goal && Math.abs(offWind) > degrees(90)) {
        // Until there is a gybe, they simply go across with the sail.
        across = goal = state.sailAngle > 0 ? -1 : 1;
        return { across: -clamp(state.sailAngle / SAIL_AMIDSHIPS, -1, 1), move: undefined };
      }
      return { across, move: across === goal ? undefined : 'tack' };
    },
  };
}
