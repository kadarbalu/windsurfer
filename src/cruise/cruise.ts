import { clamp, degrees, smooth, wrapAngle } from '../angles';
import { timeOfDayAt } from './day';
import { homing } from './homing';
import { island, type Point } from './island';
import { slideAlongShore } from './landfall';
import { NO_GO_ANGLE, speedFactor } from './speedCurve';
import { swellAt } from './swell';
import { createWind, type Wind } from './wind';

/** What the player asks of the rig. */
export interface Intent {
  /** -1 left, 1 right, 0 straight on. */
  steer: number;
  /** 1 pulls the sail in, -1 lets it out, 0 holds it. */
  sail: number;
  /** Puts the rig back where the cruise started. */
  returnToStart?: boolean;
  /** Holds the time of day still, while the player has yet to begin. */
  waiting?: boolean;
}

/**
 * Everything a viewer needs to show the cruise.
 * Angles are in radians. The heading is clockwise from north, seen from above.
 */
export interface CruiseState {
  /** Seconds since the simulation began, waiting included. Returning to the start doesn't turn it back. */
  readonly time: number;
  /** Hours from 0 up to 24, on a clock that runs much faster than a real one. */
  readonly timeOfDay: number;
  /** Metres from the middle of the island: x grows eastwards, z grows southwards. */
  readonly position: { readonly x: number; readonly z: number };
  readonly heading: number;
  /** Metres that the swell lifts the rig above still water. */
  readonly height: number;
  /** How far the swell tips the nose up. */
  readonly pitch: number;
  /** How far the swell tips the board over to the right. */
  readonly roll: number;
  /** Metres per second. */
  readonly speed: number;
  /** 1 with the sail pulled fully in, 0 with it let right out. */
  readonly sailIn: number;
  /** How far the sail is swung from the board's centre line. Positive is to the right. In a gybe the view draws it on another way, see `Stance`. */
  readonly sailAngle: number;
  /** True while the board skims over the water instead of pushing through it. */
  readonly planing: boolean;
  /** The wind the rig feels now, gusts and shifts included. */
  readonly wind: Wind;
}

export interface Cruise {
  readonly state: CruiseState;
  advance(intent: Intent, seconds: number): void;
}

/** How fast the rig turns with the steering hard over, in radians per second. */
export const TURN_RATE = degrees(40);
const SAIL_HAUL_RATE = 0.8;
const SPEED_RESPONSE_SECONDS = 2.5;
/** In the no-go zone the rig keeps its speed for longer while the sail is in, so that it gets across when it changes sides. */
const NO_GO_RESPONSE_SECONDS = 5;
const SAIL_SWING_SECONDS = 0.35;
/** Extra slowing, in m/s², that brings a gliding rig to a real stop. */
const WATER_DRAG = 0.15;
/**
 * Planing begins above the first speed and ends below the second, in m/s. The gap keeps it from flickering.
 * Straight across the wind it takes a slight gust to begin, and then lasts through the lulls.
 */
const PLANING_BEGINS = 7.8;
const PLANING_ENDS = 6.5;

/** Where a cruise begins, and the heading it begins on. */
export interface Start extends Point {
  readonly heading: number;
}

/** The simulation always moves in steps of this many seconds, so frame rate can't change a cruise. */
const STEP = 1 / 120;

interface Motion {
  readonly x: number;
  readonly z: number;
  readonly heading: number;
  readonly speed: number;
  readonly sailIn: number;
  readonly sailAngle: number;
  readonly planing: boolean;
}

/** Where the sail settles for a signed angle off the wind: pulled in it works, let out it streams downwind. */
export function restingSailAngle(offWind: number, sailIn: number): number {
  const pulledIn = clamp((Math.abs(offWind) - degrees(15)) / 2, 0, degrees(82));
  const letOut = Math.min(Math.abs(offWind), degrees(90));
  return Math.sign(offWind) * (letOut + (pulledIn - letOut) * sailIn);
}

function step(motion: Motion, intent: Intent, wind: Wind): Motion {
  const home = homing(motion, wind.from);
  const turnRate = intent.steer * TURN_RATE * (1 - home.strength) + home.turnRate * home.strength;
  const heading = wrapAngle(motion.heading + turnRate * STEP);
  const sailIn = clamp(motion.sailIn + intent.sail * SAIL_HAUL_RATE * STEP, 0, 1);

  const offWind = wrapAngle(heading - wind.from);

  const target = wind.speed * speedFactor(Math.abs(offWind)) * sailIn;
  const inNoGoZone = 1 - smooth((Math.abs(offWind) - NO_GO_ANGLE) / degrees(10));
  const response = SPEED_RESPONSE_SECONDS + (NO_GO_RESPONSE_SECONDS - SPEED_RESPONSE_SECONDS) * inNoGoZone * sailIn;
  let speedBeforeDrag = motion.speed + ((target - motion.speed) / response) * STEP;
  if (speedBeforeDrag > target) speedBeforeDrag = Math.max(target, speedBeforeDrag - WATER_DRAG * STEP);

  const { position, drag } = slideAlongShore(motion, {
    x: motion.x + Math.sin(heading) * speedBeforeDrag * STEP,
    z: motion.z - Math.cos(heading) * speedBeforeDrag * STEP,
  });
  const speed = speedBeforeDrag * (1 - drag * STEP);

  return {
    ...position,
    heading,
    speed,
    sailIn,
    sailAngle:
      motion.sailAngle +
      ((restingSailAngle(offWind, sailIn) - motion.sailAngle) / SAIL_SWING_SECONDS) * STEP,
    planing: speed > (motion.planing ? PLANING_ENDS : PLANING_BEGINS),
  };
}

/**
 * Starts a cruise at rest with the sail let out, off the beach unless told otherwise.
 * The seed decides how the wind varies.
 */
export function createCruise({ seed, start = island.start }: { seed: number; start?: Start }): Cruise {
  const windAt = createWind(seed);
  /** At rest at the start, with the sail hanging as the wind of that time holds it. */
  const atStart = (time: number): Motion => ({
    ...start,
    speed: 0,
    sailIn: 0,
    sailAngle: restingSailAngle(wrapAngle(start.heading - windAt(time).from), 0),
    planing: false,
  });
  let current = atStart(0);
  let previous = current;
  let elapsed = 0;
  let steps = 0;
  /** How many of the steps were spent waiting. */
  let waited = 0;

  return {
    get state() {
      // Blend the last two steps, so motion stays smooth between them.
      const blend = clamp(elapsed / STEP - steps, 0, 1);
      const mix = (from: number, to: number) => from + (to - from) * blend;
      const time = Math.max(0, (steps - 1 + blend) * STEP);
      const position = { x: mix(previous.x, current.x), z: mix(previous.z, current.z) };
      const heading = wrapAngle(previous.heading + wrapAngle(current.heading - previous.heading) * blend);
      const { height, risingEast, risingSouth } = swellAt(position.x, position.z, time);
      return {
        time,
        timeOfDay: timeOfDayAt(Math.max(0, time - waited * STEP)),
        position,
        heading,
        height,
        pitch: Math.atan(risingEast * Math.sin(heading) - risingSouth * Math.cos(heading)),
        roll: -Math.atan(risingEast * Math.cos(heading) + risingSouth * Math.sin(heading)),
        speed: mix(previous.speed, current.speed),
        sailIn: mix(previous.sailIn, current.sailIn),
        sailAngle: mix(previous.sailAngle, current.sailAngle),
        planing: current.planing,
        wind: windAt(time),
      };
    },
    advance(intent, seconds) {
      if (intent.returnToStart) previous = current = atStart(steps * STEP);
      elapsed += seconds;
      // The small allowance keeps rounding in `elapsed` from delaying a step by a frame.
      while ((steps + 1) * STEP <= elapsed + 1e-7) {
        previous = current;
        current = step(current, intent, windAt(steps * STEP));
        steps++;
        if (intent.waiting) waited++;
      }
    },
  };
}
