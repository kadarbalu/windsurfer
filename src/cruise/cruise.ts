import { clamp, degrees, wrapAngle } from '../angles';
import { speedFactor } from './speedCurve';

/** What the player asks of the rig. */
export interface Intent {
  /** -1 left, 1 right, 0 straight on. */
  steer: number;
  /** 1 pulls the sail in, -1 lets it out, 0 holds it. */
  sail: number;
}

/**
 * Everything a viewer needs to show the cruise.
 * Angles are radians clockwise from north, seen from above.
 */
export interface CruiseState {
  /** Metres from the start: x grows eastwards, z grows southwards. */
  readonly position: { readonly x: number; readonly z: number };
  readonly heading: number;
  /** Metres per second. */
  readonly speed: number;
  /** 1 with the sail pulled fully in, 0 with it let right out. */
  readonly sailIn: number;
  /** How far the sail is swung from the board's centre line. Positive is to the right. */
  readonly sailAngle: number;
  /** `from` is the direction the wind blows from; speed is in metres per second. */
  readonly wind: { readonly from: number; readonly speed: number };
}

export interface Cruise {
  readonly state: CruiseState;
  advance(intent: Intent, seconds: number): void;
}

const WIND = { from: 0, speed: 8 };
const TURN_RATE = degrees(40);
const SAIL_HAUL_RATE = 0.8;
const SPEED_RESPONSE_SECONDS = 2.5;
const SAIL_SWING_SECONDS = 0.35;
/** Extra slowing, in m/s², that brings a gliding rig to a real stop. */
const WATER_DRAG = 0.15;

/** The simulation always moves in steps of this many seconds, so frame rate can't change a cruise. */
const STEP = 1 / 120;

interface Motion {
  readonly x: number;
  readonly z: number;
  readonly heading: number;
  readonly speed: number;
  readonly sailIn: number;
  readonly sailAngle: number;
}

/** Where the sail settles for a signed angle off the wind: pulled in it works, let out it streams downwind. */
function restingSailAngle(offWind: number, sailIn: number): number {
  const pulledIn = clamp((Math.abs(offWind) - degrees(15)) / 2, 0, degrees(82));
  const letOut = Math.min(Math.abs(offWind), degrees(90));
  return Math.sign(offWind) * (letOut + (pulledIn - letOut) * sailIn);
}

function step(motion: Motion, intent: Intent): Motion {
  const heading = wrapAngle(motion.heading + intent.steer * TURN_RATE * STEP);
  const sailIn = clamp(motion.sailIn + intent.sail * SAIL_HAUL_RATE * STEP, 0, 1);

  const offWind = wrapAngle(heading - WIND.from);

  const target = WIND.speed * speedFactor(Math.abs(offWind)) * sailIn;
  let speed = motion.speed + ((target - motion.speed) / SPEED_RESPONSE_SECONDS) * STEP;
  if (speed > target) speed = Math.max(target, speed - WATER_DRAG * STEP);

  return {
    x: motion.x + Math.sin(heading) * speed * STEP,
    z: motion.z - Math.cos(heading) * speed * STEP,
    heading,
    speed,
    sailIn,
    sailAngle:
      motion.sailAngle +
      ((restingSailAngle(offWind, sailIn) - motion.sailAngle) / SAIL_SWING_SECONDS) * STEP,
  };
}

/**
 * Starts a cruise at rest, with the wind from the side and the sail let out.
 * The seed is for the wind's variations; today's steady wind has none to draw.
 */
export function createCruise(_options: { seed: number }): Cruise {
  let current: Motion = { x: 0, z: 0, heading: degrees(90), speed: 0, sailIn: 0, sailAngle: degrees(90) };
  let previous = current;
  let elapsed = 0;
  let steps = 0;

  return {
    get state() {
      // Blend the last two steps, so motion stays smooth between them.
      const blend = clamp(elapsed / STEP - steps, 0, 1);
      const mix = (from: number, to: number) => from + (to - from) * blend;
      return {
        position: { x: mix(previous.x, current.x), z: mix(previous.z, current.z) },
        heading: wrapAngle(previous.heading + wrapAngle(current.heading - previous.heading) * blend),
        speed: mix(previous.speed, current.speed),
        sailIn: mix(previous.sailIn, current.sailIn),
        sailAngle: mix(previous.sailAngle, current.sailAngle),
        wind: WIND,
      };
    },
    advance(intent, seconds) {
      elapsed += seconds;
      // The small allowance keeps rounding in `elapsed` from delaying a step by a frame.
      while ((steps + 1) * STEP <= elapsed + 1e-7) {
        previous = current;
        current = step(current, intent);
        steps++;
      }
    },
  };
}
