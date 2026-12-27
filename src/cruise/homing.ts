import { clamp, degrees, wrapAngle } from '../angles';
import { island, type Point } from './island';
import { NO_GO_ANGLE } from './speedCurve';

/** Metres from the shore where the rig starts to turn back, and where the player can no longer resist. */
const TURNING_STARTS_AT = 600;
const TURNING_IS_FULL_AT = 850;
/** Turning never starts weaker than this, or the rig could stall into the wind at the edge. */
const WEAKEST = 0.2;
const HOMING_RATE = degrees(25);
/** Sailing this far outside the no-go zone keeps good speed when home lies upwind. */
const UPWIND_ANGLE = NO_GO_ANGLE + degrees(15);

/**
 * How the sea far out turns the rig back towards the island. `strength` runs from 0, where
 * the player steers alone, to 1; `turnRate` is in radians per second.
 */
export function homing(at: Point & { heading: number }, windFrom: number): { strength: number; turnRate: number } {
  const { distance, point } = island.nearestShore(at.x, at.z);
  if (distance <= TURNING_STARTS_AT) return { strength: 0, turnRate: 0 };
  const beyond = (distance - TURNING_STARTS_AT) / (TURNING_IS_FULL_AT - TURNING_STARTS_AT);
  const strength = clamp(beyond, WEAKEST, 1);

  const home = Math.atan2(point.x - at.x, at.z - point.z);
  const offWind = wrapAngle(home - windFrom);
  let course = home;
  if (Math.abs(offWind) < UPWIND_ANGLE) {
    // Home is upwind, so take whichever side of the wind needs the smaller turn.
    const headingOffWind = wrapAngle(at.heading - windFrom);
    course = windFrom + UPWIND_ANGLE * (headingOffWind < 0 ? -1 : 1);
  }
  const turn = wrapAngle(course - at.heading);
  return { strength, turnRate: clamp(turn, -1, 1) * HOMING_RATE };
}
