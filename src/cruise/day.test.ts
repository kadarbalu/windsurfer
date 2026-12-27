import { expect, test } from 'vitest';
import { createCruise } from './cruise';
import { IDLE, SAIL_IN, sail } from './testSailing';

const HOURS = 24;
/** How far the clock has moved on from one time of day to another, across midnight if need be. */
const hoursBetween = (from: number, to: number) => (to - from + HOURS) % HOURS;

test('a cruise begins in late afternoon', () => {
  const { timeOfDay } = createCruise({ seed: 1 }).state;
  expect(timeOfDay).toBeGreaterThanOrEqual(16);
  expect(timeOfDay).toBeLessThanOrEqual(18);
});

test('a full day takes about 20 minutes and passes evenly', () => {
  const cruise = createCruise({ seed: 1 });
  let last = cruise.state.timeOfDay;
  let passed = 0;
  let minutes = 0;
  while (passed < HOURS) {
    sail(cruise, IDLE, 15);
    minutes += 0.25;
    const { timeOfDay } = cruise.state;
    expect(timeOfDay).toBeGreaterThanOrEqual(0);
    expect(timeOfDay).toBeLessThan(HOURS);
    const step = hoursBetween(last, timeOfDay);
    expect(step).toBeCloseTo(HOURS / 80, 1);
    passed += step;
    last = timeOfDay;
  }
  expect(minutes).toBeGreaterThan(19);
  expect(minutes).toBeLessThan(21);
});

test('returning to the start leaves the time of day alone', () => {
  const cruise = createCruise({ seed: 1 });
  sail(cruise, SAIL_IN, 120);
  const before = cruise.state.timeOfDay;
  cruise.advance({ ...IDLE, returnToStart: true }, 1 / 60);
  expect(hoursBetween(before, cruise.state.timeOfDay)).toBeLessThan(0.01);
});
