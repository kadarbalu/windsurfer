import { expect, test } from 'vitest';
import { degrees } from '../angles';
import { createCruise } from './cruise';
import { island, type Point } from './island';
import { FRAME, sailTo, shoreDistance } from './testSailing';

/** A player's way round, eastwards from the start: past the harbour, inside the islets and through the arch. */
const EASTWARDS: Point[] = [
  { x: 150, z: 300 }, { x: 400, z: 285 }, { x: 740, z: 205 }, { x: 880, z: 100 }, { x: 930, z: 10 },
  { x: 920, z: -90 }, { x: 800, z: -170 }, { x: 710, z: -222 }, { x: 652, z: -230 }, { x: 580, z: -222 },
  { x: 180, z: -262 }, { x: -60, z: -228 }, { x: -455, z: -250 }, { x: -720, z: -270 }, { x: -830, z: -180 },
  { x: -880, z: -60 }, { x: -885, z: 75 }, { x: -700, z: 205 }, { x: -400, z: 243 }, { x: -150, z: 250 },
];
const WESTWARDS = [...EASTWARDS.slice(0, -1).reverse(), EASTWARDS.at(-1)!];
const SIGHTING_RANGE = 230;

/** Sails the route, noting when each landmark first comes into range. */
function sailLoop(route: Point[], seed: number) {
  const cruise = createCruise({ seed });
  const sightings: { name: string; at: number }[] = [];
  for (const next of route) {
    sailTo(cruise, next, () => {
      const { position, time } = cruise.state;
      expect(shoreDistance(cruise)).toBeGreaterThan(0);
      for (const { name, x, z } of island.landmarks) {
        const close = Math.hypot(x - position.x, z - position.z) < SIGHTING_RANGE;
        if (close && !sightings.some((sighting) => sighting.name === name)) sightings.push({ name, at: time });
      }
    });
  }
  return { minutes: cruise.state.time / 60, sightings };
}

for (const [name, route] of Object.entries({ eastwards: EASTWARDS, westwards: WESTWARDS })) {
  test.each([1, 2, 3])(`a loop ${name} takes about ten minutes, with a new landmark about every minute (wind %i)`, (seed) => {
    const { minutes, sightings } = sailLoop(route, seed);
    expect(minutes).toBeGreaterThan(8.5);
    expect(minutes).toBeLessThan(11.5);

    expect(sightings).toHaveLength(island.landmarks.length);
    const waits = sightings.map(({ at }, i) => at - (sightings[i - 1]?.at ?? 0));
    expect(Math.max(...waits)).toBeLessThan(100);
  });
}

test('the island is much longer across the wind than along it', () => {
  // Close in from open sea on each side, through the middle of the island.
  const reach = (dx: number, dz: number) => {
    let distance = 2000;
    while (island.nearestShore(dx * distance, dz * distance).distance > 0) distance -= 1;
    return distance;
  };
  const acrossWind = reach(1, 0) + reach(-1, 0);
  const alongWind = reach(0, 1) + reach(0, -1);
  expect(acrossWind).toBeGreaterThan(alongWind * 3);
});

test('the sea arch has room to sail through', () => {
  const { headland: arch } = island.arch;
  const cruise = createCruise({ seed: 1, start: { x: arch.x + 70, z: -230, heading: degrees(-90) } });
  let tightest = Infinity;
  while (cruise.state.position.x > arch.x - 70) {
    cruise.advance({ steer: 0, sail: 1 }, FRAME);
    tightest = Math.min(tightest, shoreDistance(cruise));
  }
  expect(tightest).toBeGreaterThan(10);
  expect(island.nearestShore(island.arch.pillar.x, island.arch.pillar.z).distance).toBeLessThan(0);
});
