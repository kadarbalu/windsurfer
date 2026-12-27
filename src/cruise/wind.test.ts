import { expect, test } from 'vitest';
import { degrees, wrapAngle } from '../angles';
import { createCruise, type CruiseState } from './cruise';
import { IDLE, holdCourse, offshore, sail } from './testSailing';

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

test('gusts and shifts vary around the prevailing wind and stay within its limits', () => {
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
  const winds = windOver30Minutes(4);
  for (let i = 1; i < winds.length; i++) {
    expect(Math.abs(winds[i]!.speed - winds[i - 1]!.speed)).toBeLessThan(0.6);
    expect(Math.abs(wrapAngle(winds[i]!.from - winds[i - 1]!.from))).toBeLessThan(degrees(1.5));
  }
});

test('another seed brings another wind', () => {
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
