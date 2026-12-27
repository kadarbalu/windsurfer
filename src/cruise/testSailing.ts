import { degrees, wrapAngle } from '../angles';
import { createCruise, type Cruise, type Intent } from './cruise';
import { island, type Point } from './island';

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

const CLOSEST_TO_WIND = degrees(54);

/** Sails to a point with the sail in, zigzagging if it lies upwind. `onFrame` runs after every frame. */
export function sailTo(cruise: Cruise, next: Point, onFrame = () => {}) {
  const from = cruise.state.position;
  const started = cruise.state.time;
  let tack = 1;
  for (;;) {
    const { position, heading, wind, time } = cruise.state;
    if (Math.hypot(next.x - position.x, next.z - position.z) < 12) return;
    if (time - started > 5 * 60) throw new Error(`stuck on the way to ${next.x}, ${next.z}`);

    let course = Math.atan2(next.x - position.x, position.z - next.z);
    const offWind = wrapAngle(course - wind.from);
    if (Math.abs(offWind) < CLOSEST_TO_WIND) {
      // Zigzag within 25 metres of the straight line to the next point.
      const length = Math.hypot(next.x - from.x, next.z - from.z);
      const aside = ((next.x - from.x) * (position.z - from.z) - (next.z - from.z) * (position.x - from.x)) / length;
      const right = next.z < from.z ? 1 : -1;
      if (aside * right > 25) tack = -1;
      if (aside * right < -25) tack = 1;
      course = wind.from + tack * CLOSEST_TO_WIND;
    }
    const off = wrapAngle(course - heading);
    cruise.advance({ steer: Math.abs(off) < degrees(1) ? 0 : Math.sign(off), sail: 1 }, FRAME);
    onFrame();
  }
}
