import { degrees, wrapAngle } from '../angles';
import { createCruise, type Cruise, type Intent } from './cruise';
import { island } from './island';

export const IDLE: Intent = { steer: 0, sail: 0 };
export const LET_OUT: Intent = { steer: 0, sail: -1 };
export const SAIL_IN: Intent = { steer: 0, sail: 1 };
export const FRAME = 1 / 60;

export function sail(cruise: Cruise, intent: Intent, seconds: number, frame = FRAME) {
  for (let i = 0; i < Math.round(seconds / frame); i++) cruise.advance(intent, frame);
}

export const shoreDistance = (cruise: Cruise) =>
  island.nearestShore(cruise.state.position.x, cruise.state.position.z).distance;

/** A cruise already well out to sea, downwind of the island. */
export function offshore() {
  const cruise = createCruise({ seed: 1 });
  turnTo(cruise, 180);
  while (shoreDistance(cruise) < 380) {
    cruise.advance(SAIL_IN, FRAME);
  }
  return cruise;
}

/** Steers like a player would, until the rig points at `angle` from the wind (positive: wind over the left side). */
export function turnTo(cruise: Cruise, angle: number, sailIntent = 1) {
  for (let i = 0; i < 60 * 30; i++) {
    const off = wrapAngle(cruise.state.wind.from + degrees(angle) - cruise.state.heading);
    if (Math.abs(off) < degrees(1)) return;
    cruise.advance({ steer: Math.sign(off), sail: sailIntent }, FRAME);
  }
  throw new Error(`never reached ${angle} degrees from the wind`);
}

/** Keeps the rig at `angle` from the wind with the sail in, following the wind's shifts, and gives its average speed. */
export function holdCourse(cruise: Cruise, angle: number, seconds: number) {
  const frames = Math.round(seconds / FRAME);
  let total = 0;
  for (let i = 0; i < frames; i++) {
    const off = wrapAngle(cruise.state.wind.from + degrees(angle) - cruise.state.heading);
    cruise.advance({ steer: Math.abs(off) < degrees(1) ? 0 : Math.sign(off), sail: 1 }, FRAME);
    total += cruise.state.speed;
  }
  return total / frames;
}
