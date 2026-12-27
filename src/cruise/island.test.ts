import { expect, test } from 'vitest';
import { degrees, wrapAngle } from '../angles';
import { createCruise } from './cruise';
import { island } from './island';
import { FRAME, IDLE, SAIL_IN, sail, shoreDistance } from './testSailing';

test('a cruise starts just off the beach, in side wind, with the village ahead', () => {
  const { position, heading, wind } = createCruise({ seed: 1 }).state;
  const place = (name: string) => island.landmarks.find((landmark) => landmark.name === name)!;
  const beach = place('Sandy beach');
  const village = place('Village');
  expect(Math.hypot(beach.x - position.x, beach.z - position.z)).toBeLessThan(150);
  expect(Math.abs(wrapAngle(heading - wind.from))).toBeCloseTo(degrees(90), 1);

  const bearing = Math.atan2(village.x - position.x, position.z - village.z);
  expect(Math.abs(wrapAngle(bearing - heading))).toBeLessThan(degrees(27));
  expect(Math.hypot(village.x - position.x, village.z - position.z)).toBeLessThan(600);
});

test('returning to the start restores the starting position at any time', () => {
  const cruise = createCruise({ seed: 1 });
  const start = cruise.state;
  sail(cruise, SAIL_IN, 30);
  expect(cruise.state.position.x).toBeGreaterThan(start.position.x + 50);

  cruise.advance({ ...IDLE, returnToStart: true }, FRAME);
  expect(cruise.state).toEqual(start);
});

test('sailing out to sea always leads back to the island', () => {
  for (const heading of [90, 120, 150, 180, 210, 240, 270]) {
    // Holds the sail in and never steers.
    const cruise = createCruise({ seed: 1, start: { x: 0, z: 700, heading: degrees(heading) } });
    let farthest = 0;
    let back = false;
    for (let second = 0; second < 15 * 60 && !back; second++) {
      sail(cruise, SAIL_IN, 1);
      const distance = shoreDistance(cruise);
      farthest = Math.max(farthest, distance);
      back = farthest > 550 && distance < 300;
    }
    expect(back, `heading ${heading}`).toBe(true);
    expect(farthest, `heading ${heading}`).toBeLessThan(1000);
  }
});

test('steering out to sea on purpose still never loses the island', () => {
  for (const angle of [-90, 90, 180]) {
    const cruise = createCruise({ seed: 1, start: { x: 0, z: 500, heading: degrees(angle) } });
    let farthest = 0;
    for (let i = 0; i < 60 * 60 * 6; i++) {
      const off = wrapAngle(degrees(angle) - cruise.state.heading);
      cruise.advance({ steer: Math.sign(off), sail: 1 }, FRAME);
      if (i % 60 === 0) farthest = Math.max(farthest, shoreDistance(cruise));
    }
    expect(farthest, `angle ${angle}`).toBeLessThan(1000);
  }
});
