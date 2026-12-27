import { expect, test } from 'vitest';
import { createCruise, type Cruise, type Intent } from './cruise';

const IDLE: Intent = { steer: 0, sail: 0 };
const SAIL_IN: Intent = { steer: 0, sail: 1 };
const FRAME = 1 / 60;

function sail(cruise: Cruise, intent: Intent, seconds: number, frame = FRAME) {
  for (let i = 0; i < Math.round(seconds / frame); i++) cruise.advance(intent, frame);
}

test('pulling the sail in gets a resting rig moving in side wind', () => {
  const cruise = createCruise({ seed: 1 });
  sail(cruise, IDLE, 5);
  expect(cruise.state.speed).toBe(0);

  sail(cruise, SAIL_IN, 10);
  expect(cruise.state.speed).toBeGreaterThan(5);
});

const LET_OUT: Intent = { steer: 0, sail: -1 };
const degrees = (n: number) => (n * Math.PI) / 180;
const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));

/** Steers like a player would, until the rig points at `angle` from the wind (positive: wind over the left side). */
function turnTo(cruise: Cruise, angle: number, sailIntent = 1) {
  for (let i = 0; i < 60 * 30; i++) {
    const off = wrap(cruise.state.wind.from + degrees(angle) - cruise.state.heading);
    if (Math.abs(off) < degrees(1)) return;
    cruise.advance({ steer: Math.sign(off), sail: sailIntent }, FRAME);
  }
  throw new Error(`never reached ${angle} degrees from the wind`);
}

function steadySpeedAt(angle: number) {
  const cruise = createCruise({ seed: 1 });
  turnTo(cruise, angle);
  sail(cruise, SAIL_IN, 40);
  return cruise.state.speed;
}

test('side wind is faster than sailing close to the wind, on either side', () => {
  expect(steadySpeedAt(90)).toBeGreaterThan(steadySpeedAt(50) * 1.3);
  expect(steadySpeedAt(-90)).toBeGreaterThan(steadySpeedAt(-50) * 1.3);
  expect(steadySpeedAt(50)).toBeGreaterThan(1);
});

test('side wind is faster than running straight downwind', () => {
  expect(steadySpeedAt(90)).toBeGreaterThan(steadySpeedAt(180));
  expect(steadySpeedAt(180)).toBeGreaterThan(2);
});

test('the rig loses speed gradually in the no-go zone and stops', () => {
  const cruise = createCruise({ seed: 1 });
  turnTo(cruise, 60);
  sail(cruise, SAIL_IN, 20);
  turnTo(cruise, 0);
  const entering = cruise.state.speed;
  expect(entering).toBeGreaterThan(1);

  sail(cruise, SAIL_IN, 1);
  expect(cruise.state.speed).toBeGreaterThan(entering * 0.4);
  expect(cruise.state.speed).toBeLessThan(entering);

  sail(cruise, SAIL_IN, 20);
  expect(cruise.state.speed).toBe(0);
});

test('a stopped rig facing the wind can turn away and sail off', () => {
  const cruise = createCruise({ seed: 1 });
  turnTo(cruise, 0);
  sail(cruise, SAIL_IN, 30);
  expect(cruise.state.speed).toBe(0);

  turnTo(cruise, 90);
  sail(cruise, SAIL_IN, 10);
  expect(cruise.state.speed).toBeGreaterThan(5);
});

test('letting the sail out slows the rig to a stop', () => {
  const cruise = createCruise({ seed: 1 });
  sail(cruise, SAIL_IN, 20);
  sail(cruise, LET_OUT, 25);
  expect(cruise.state.speed).toBe(0);
});

test('zigzagging makes progress upwind, while pointing straight at the wind does not', () => {
  // The wind is from the north, so upwind is towards smaller z.
  const zigzag = createCruise({ seed: 1 });
  for (let leg = 0; leg < 6; leg++) {
    turnTo(zigzag, leg % 2 ? -55 : 55);
    sail(zigzag, SAIL_IN, 20);
  }
  expect(zigzag.state.position.z).toBeLessThan(-150);

  const straight = createCruise({ seed: 1 });
  turnTo(straight, 0);
  sail(straight, SAIL_IN, 120);
  expect(straight.state.position.z).toBeGreaterThan(-50);
});

test('the same seed and inputs give the same cruise, whatever the frame rate', () => {
  const sailAt = (framesPerSecond: number) => {
    const cruise = createCruise({ seed: 7 });
    const frame = 1 / framesPerSecond;
    sail(cruise, SAIL_IN, 4, frame);
    sail(cruise, { steer: -1, sail: 0 }, 1, frame);
    sail(cruise, IDLE, 10, frame);
    sail(cruise, { steer: 1, sail: -1 }, 1, frame);
    sail(cruise, IDLE, 5, frame);
    return cruise.state;
  };
  const reference = sailAt(60);
  for (const framesPerSecond of [24, 30, 60, 75, 144]) {
    const state = sailAt(framesPerSecond);
    expect(state.position.x).toBeCloseTo(reference.position.x, 5);
    expect(state.position.z).toBeCloseTo(reference.position.z, 5);
    expect(state.heading).toBeCloseTo(reference.heading, 5);
    expect(state.speed).toBeCloseTo(reference.speed, 5);
  }
});

test('motion is smooth on a screen faster than the simulation', () => {
  const cruise = createCruise({ seed: 1 });
  sail(cruise, SAIL_IN, 20);
  const frame = 1 / 240;
  const steps = Array.from({ length: 48 }, () => {
    const before = cruise.state.position.x;
    cruise.advance(IDLE, frame);
    return cruise.state.position.x - before;
  });
  expect(Math.min(...steps)).toBeGreaterThan(Math.max(...steps) * 0.9);
});

test('the sail swings to the side away from the wind by itself', () => {
  const cruise = createCruise({ seed: 1 });
  turnTo(cruise, 90);
  sail(cruise, SAIL_IN, 3);
  expect(cruise.state.sailAngle).toBeGreaterThan(degrees(10));

  turnTo(cruise, -90);
  sail(cruise, SAIL_IN, 3);
  expect(cruise.state.sailAngle).toBeLessThan(degrees(-10));
});

test('the sail swings further out when it is let out, and when sailing downwind', () => {
  const cruise = createCruise({ seed: 1 });
  turnTo(cruise, 90);
  sail(cruise, SAIL_IN, 3);
  const pulledIn = cruise.state.sailAngle;
  sail(cruise, LET_OUT, 3);
  expect(cruise.state.sailAngle).toBeGreaterThan(pulledIn + degrees(20));

  turnTo(cruise, 150);
  sail(cruise, SAIL_IN, 3);
  expect(cruise.state.sailAngle).toBeGreaterThan(pulledIn + degrees(15));
});
