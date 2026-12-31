import { clamp, degrees, smooth, wrapAngle } from '../angles';
import { TURN_RATE, restingSailAngle, type CruiseState } from './cruise';
import { WIDEST_SHIFT } from './wind';

/** Where the windsurfer and the sail are in changing from one side to the other. */
export interface Stance {
  /** From -1, settled on the left of the board, to 1, settled on the right. */
  readonly across: number;
  /** What takes them across, or undefined once they are settled. */
  readonly move: Move | undefined;
  /**
   * How far the sail is swung from the board's centre line, positive to the right. It is the cruise's own
   * angle, except around a gybe: there the cruise's sail passes over the tail, and this one over the nose.
   */
  readonly sailAngle: number;
}

type Move = 'tack' | 'gybe';

/** How long each move takes. */
const MOVE_SECONDS = { tack: 1.2, gybe: 1.5 } as const;
/** How long they take to turn round when the player steers back. */
const REVERSAL_SECONDS = 0.3;
/**
 * They go by where the board will point after a whole move and this much more if the turn goes on, so they
 * tell a turn from a shift of the wind. That is far enough ahead for them to go back as soon as the player
 * steers back, however far they have come.
 */
const FORESIGHT_MARGIN_SECONDS = 0.3;
/** The nose or tail is across the wind once it points this far past it. */
const ACROSS_WIND = degrees(3);
/** No turn changes the heading by this much more than the steering can. Only returning to the start does. */
const LEAP = degrees(5);
/** After a gybe the sail joins the cruise's once that is this near. */
const NEAR_ENOUGH_TO_JOIN = degrees(8);
/** The drawn sail departs this much before the tail reaches the wind. The cruise turns less than this in one of its steps. */
const TAIL_MARGIN = degrees(0.5);
/** How quickly the last difference between them goes away. */
const JOINING_SECONDS = 0.15;

/**
 * Decides which side of the sail the windsurfer is on, and where a gybe takes the sail, from the cruise alone.
 * It never changes the cruise.
 */
export function createChangingSides() {
  let across = 0;
  /** The side they are on or going to: -1 or 1. */
  let goal = -1;
  let move: Move | undefined;
  /** How fast they are crossing, and which way. */
  let pace = 0;
  let lastHeading: number | undefined;
  /** Whether the sail follows the cruise's own, as it does except around a gybe. */
  let joined = true;
  /** What is left of the difference from the last time the sail joined or departed. */
  let apart = 0;
  let sailAngle = 0;

  /** Where they are after going on towards the goal. It is worked out exactly, so the frame rate makes no difference. */
  const cross = (from: number, seconds: number, fullPace: number) => {
    const wanted = goal * fullPace;
    const paceChange = (2 * fullPace) / REVERSAL_SECONDS;
    const turning = Math.min(seconds, Math.abs(wanted - pace) / paceChange);
    const before = pace;
    pace = turning < seconds ? wanted : pace + Math.sign(wanted - pace) * paceChange * turning;
    return clamp(from + ((before + pace) / 2) * turning + wanted * (seconds - turning), -1, 1);
  };

  /** Swings the sail after the cruise's, or on its own way over the nose. */
  const swing = (state: CruiseState, offWind: number, atTail: boolean, seconds: number) => {
    const resting = Math.abs(restingSailAngle(offWind, state.sailIn));
    // From the right with the windsurfer on the left, over the nose, to the left with them on the right.
    const overNose = resting + 2 * (Math.PI - resting) * smooth((across + 1) / 2);
    const near = Math.abs(wrapAngle(state.sailAngle - overNose)) < NEAR_ENOUGH_TO_JOIN;
    const joins = move === 'tack' || (move !== 'gybe' && !atTail && (joined || near));
    const goesTo = joins ? state.sailAngle : overNose;
    if (joins !== joined) apart = wrapAngle(sailAngle - goesTo);
    joined = joins;
    apart *= Math.exp(-seconds / JOINING_SECONDS);
    sailAngle = wrapAngle(goesTo + apart);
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
        move = undefined;
        joined = true;
        apart = 0;
        sailAngle = state.sailAngle;
        return { across, move, sailAngle };
      }
      lastHeading = state.heading;
      if (seconds > 0) {
        const nearest = move ?? (Math.abs(offWind) < degrees(90) ? 'tack' : 'gybe');
        /** How far the nose or tail is past the wind on the side away from the goal, now and soon. */
        const past = nearest === 'tack' ? offWind * goal : -wrapAngle(offWind - Math.PI) * goal;
        const passing = (turned / seconds) * (nearest === 'tack' ? goal : -goal);
        const pastSoon = past + passing * (MOVE_SECONDS[nearest] + FORESIGHT_MARGIN_SECONDS);
        const fullPace = 2 / MOVE_SECONDS[nearest]; // Their whole way, from -1 to 1, is 2 long.
        if (move) {
          if (pastSoon > ACROSS_WIND) goal = -goal;
        } else if (past > ACROSS_WIND && pastSoon > WIDEST_SHIFT) {
          goal = -goal;
          move = nearest;
          pace = goal * fullPace;
        }
        if (move) across = cross(across, seconds, fullPace);
        if (across === goal) move = undefined;
      }
      // At the tail, or past it but not far enough for a gybe, the cruise's sail may be swinging over already.
      const atTail = Math.abs(offWind) > (windward === goal ? Math.PI - TAIL_MARGIN : degrees(90));
      swing(state, offWind, atTail, seconds);
      return { across, move, sailAngle };
    },
  };
}
