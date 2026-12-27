import { expect, test } from 'vitest';
import { degrees, wrapAngle } from '../angles';
import { createCruise, type CruiseState } from './cruise';
import { FRAME, IDLE, LET_OUT, holdCourse, offshore, sail, turnTo } from './testSailing';

/** The wind once a second for half an hour. */
function windOver30Minutes(seed: number) {
  const cruise = createCruise({ seed });
  return Array.from({ length: 30 * 60 }, () => {
    sail(cruise, IDLE, 1);
    return cruise.state.wind;
  });
}

const PREVAILING: CruiseState['wind'] = { from: 0, speed: 8 };
const shiftOf = (wind: CruiseState['wind']) => Math.abs(wrapAngle(wind.from - PREVAILING.from));

test('gusts and shifts vary around the prevailing wind and stay within its limits', { timeout: 30_000 }, () => {
  for (const seed of [1, 2, 3]) {
    const winds = windOver30Minutes(seed);
    const speeds = winds.map(({ speed }) => speed);
    expect(Math.min(...speeds)).toBeGreaterThanOrEqual(PREVAILING.speed);
    expect(Math.max(...speeds)).toBeLessThanOrEqual(PREVAILING.speed * 1.25);
    expect(Math.max(...winds.map(shiftOf))).toBeLessThanOrEqual(degrees(10));

    // They are strong enough to notice, but the wind is often at its usual strength.
    expect(Math.max(...speeds)).toBeGreaterThan(PREVAILING.speed * 1.18);
    expect(Math.max(...winds.map(shiftOf))).toBeGreaterThan(degrees(6));
    expect(speeds.filter((speed) => speed < PREVAILING.speed * 1.05).length).toBeGreaterThan(winds.length / 4);
  }
});

test('the wind never changes suddenly', () => {
  const cruise = createCruise({ seed: 4 });
  let before = cruise.state.wind;
  let [fastestGust, fastestShift] = [0, 0];
  for (let frame = 0; frame < (10 * 60) / FRAME; frame++) {
    cruise.advance(IDLE, FRAME);
    const { wind } = cruise.state;
    fastestGust = Math.max(fastestGust, Math.abs(wind.speed - before.speed) / FRAME);
    fastestShift = Math.max(fastestShift, Math.abs(wrapAngle(wind.from - before.from)) / FRAME);
    before = wind;
  }
  // Both are for each second, but measured from frame to frame, so a jump can't hide.
  expect(fastestGust).toBeLessThan(0.6);
  expect(fastestShift).toBeLessThan(degrees(1.5));
});

test('shifts can be felt: a let-out sail swings with them', () => {
  const cruise = offshore();
  turnTo(cruise, 60);
  sail(cruise, LET_OUT, 5);
  const shifts: number[] = [];
  for (let second = 0; second < 120; second++) {
    sail(cruise, IDLE, 1);
    const { heading, sailAngle, wind } = cruise.state;
    // It streams away from the wind like a flag.
    expect(Math.abs(wrapAngle(heading - sailAngle - wind.from))).toBeLessThan(degrees(2));
    shifts.push(wrapAngle(wind.from - PREVAILING.from));
  }
  expect(Math.max(...shifts) - Math.min(...shifts)).toBeGreaterThan(degrees(8));
});

test('another seed brings another wind', { timeout: 30_000 }, () => {
  const [first, second] = [windOver30Minutes(5), windOver30Minutes(6)];
  const differing = first.filter((wind, i) => Math.abs(wind.speed - second[i]!.speed) > 0.1);
  expect(differing.length).toBeGreaterThan(first.length / 4);
});

test('a gust can be felt: the rig speeds up with it', () => {
  const cruise = offshore();
  holdCourse(cruise, 90, 20);
  const inGusts: number[] = [];
  const between: number[] = [];
  for (let second = 0; second < 240; second++) {
    holdCourse(cruise, second % 120 < 60 ? 90 : -90, 1);
    if (second % 60 < 15) continue; // Still turning round.
    const { speed, wind } = cruise.state;
    if (wind.speed > PREVAILING.speed * 1.12) inGusts.push(speed);
    if (wind.speed < PREVAILING.speed * 1.03) between.push(speed);
  }
  const average = (speeds: number[]) => speeds.reduce((sum, speed) => sum + speed, 0) / speeds.length;
  expect(inGusts.length).toBeGreaterThan(5);
  expect(average(inGusts)).toBeGreaterThan(average(between) + 0.4);
});
