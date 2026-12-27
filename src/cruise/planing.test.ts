import { expect, test } from 'vitest';
import { createCruise, type Cruise } from './cruise';
import { FRAME, IDLE, LET_OUT, SAIL_IN, holdCourse, offshore, sail } from './testSailing';

/** Keeps a course until the rig planes, for a minute at most. */
function sailUntilPlaning(cruise: Cruise, angle: number) {
  for (let i = 0; i < 60 / FRAME && !cruise.state.planing; i++) holdCourse(cruise, angle, FRAME);
  expect(cruise.state.planing).toBe(true);
}

const PREVAILING_SPEED = 8;

test.each([1, 2, 3])('in side wind from the start, a gust soon has the board planing (wind %i)', (seed) => {
  const cruise = createCruise({ seed });
  expect(cruise.state.planing).toBe(false);
  sailUntilPlaning(cruise, 90);
  expect(cruise.state.wind.speed).toBeGreaterThan(PREVAILING_SPEED * 1.01);
});

test('once planing, side wind keeps it going through a lull, and bearing away in a lull ends it', () => {
  const cruise = offshore();
  sailUntilPlaning(cruise, 90);
  let lull = 0;
  while (lull < 10) {
    holdCourse(cruise, 90, 1);
    expect(cruise.state.planing).toBe(true);
    lull = cruise.state.wind.speed < PREVAILING_SPEED * 1.01 ? lull + 1 : 0;
  }
  while (lull > 0) {
    holdCourse(cruise, 150, 1);
    lull = cruise.state.wind.speed < PREVAILING_SPEED * 1.01 ? lull + 1 : 0;
    if (!cruise.state.planing) return;
  }
  throw new Error('still planing after the lull');
});

test('planing begins above one speed and ends below a lower one, without flickering', () => {
  const cruise = offshore();
  const begins: number[] = [];
  const ends: number[] = [];
  let planing = cruise.state.planing;
  let lastChange = -Infinity;
  let shortest = Infinity;
  // Courses on both sides, some fast and some slow, held through gusts and lulls.
  const courses = [90, 170, -100, -60, 70, 150, -70, -170];
  for (let frame = 0; frame < (8 * 60) / FRAME; frame++) {
    const seconds = frame * FRAME;
    holdCourse(cruise, courses[Math.floor(seconds / 20) % courses.length]!, FRAME);
    const { state } = cruise;
    if (state.planing === planing) continue;
    planing = state.planing;
    (planing ? begins : ends).push(state.speed);
    shortest = Math.min(shortest, seconds - lastChange);
    lastChange = seconds;
  }
  expect(begins.length).toBeGreaterThan(3);
  expect(ends.length).toBeGreaterThan(3);
  expect(Math.min(...begins)).toBeGreaterThan(Math.max(...ends) + 1);
  expect(shortest).toBeGreaterThan(1);
});

test.each([90, -90, 110, -110])('letting the sail out always ends planing (%i degrees from the wind)', (angle) => {
  const cruise = offshore();
  // At several moments, so in gusts and in between.
  for (let time = 0; time < 5; time++) {
    sailUntilPlaning(cruise, angle);
    holdCourse(cruise, angle, 3 * time);
    sail(cruise, LET_OUT, 5);
    expect(cruise.state.planing).toBe(false);
    sail(cruise, IDLE, 5);
    expect(cruise.state.planing).toBe(false);
  }
});

test('returning to the start ends planing', () => {
  const cruise = offshore();
  sailUntilPlaning(cruise, 90);
  cruise.advance({ ...IDLE, returnToStart: true }, FRAME);
  expect(cruise.state.planing).toBe(false);
});
