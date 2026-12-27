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
  // From the side, give or take a shift.
  expect(Math.abs(wrapAngle(heading - wind.from) - degrees(90))).toBeLessThanOrEqual(degrees(10));

  const bearing = Math.atan2(village.x - position.x, position.z - village.z);
  expect(Math.abs(wrapAngle(bearing - heading))).toBeLessThan(degrees(27));
  const distance = Math.hypot(village.x - position.x, village.z - position.z);
  expect(distance).toBeLessThan(600);

  // From a little above the water, no land hides anything from a low house's roof upwards.
  const eye = 3.5;
  const roof = island.elevationAt(village.x, village.z) + 5;
  for (let along = 0; along < 0.97; along += 0.005) {
    const x = position.x + (village.x - position.x) * along;
    const z = position.z + (village.z - position.z) * along;
    expect(island.elevationAt(x, z), `land at ${x}, ${z}`).toBeLessThan(eye + (roof - eye) * along);
  }
});

test('returning to the start restores the starting position at any time', () => {
  const cruise = createCruise({ seed: 1 });
  const start = cruise.state;
  sail(cruise, SAIL_IN, 30);
  expect(cruise.state.position.x).toBeGreaterThan(start.position.x + 50);

  cruise.advance({ ...IDLE, returnToStart: true }, FRAME);
  // The rig goes back, but the wind blows on.
  const { position, heading, speed, sailIn } = cruise.state;
  expect(start).toMatchObject({ position, heading, speed, sailIn });

  // The let-out sail already hangs where the present wind holds it.
  const { sailAngle } = cruise.state;
  sail(cruise, IDLE, 1);
  expect(Math.abs(cruise.state.sailAngle - sailAngle)).toBeLessThan(degrees(1.5));
});

test('sailing out to sea always leads back to the island', () => {
  // Off the south, west, east and north, on headings that lead away or into the wind.
  const departures = [
    ...[90, 135, 180, 270].map((heading) => ({ x: 0, z: 700, heading })),
    ...[0, 30, 225, 330].map((heading) => ({ x: -1449, z: 0, heading })),
    ...[0, 15, 90].map((heading) => ({ x: 1670, z: 0, heading })),
    ...[0, 45, 315].map((heading) => ({ x: 0, z: -820, heading })),
  ];
  for (const { x, z, heading } of departures) {
    // Holds the sail in and never steers.
    const cruise = createCruise({ seed: 1, start: { x, z, heading: degrees(heading) } });
    let farthest = 0;
    let back = false;
    for (let second = 0; second < 15 * 60 && !back; second++) {
      sail(cruise, SAIL_IN, 1);
      const distance = shoreDistance(cruise);
      farthest = Math.max(farthest, distance);
      back = farthest > 500 && distance < 300;
    }
    expect(back, `from ${x}, ${z} heading ${heading}`).toBe(true);
    expect(farthest, `from ${x}, ${z} heading ${heading}`).toBeLessThan(1000);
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
