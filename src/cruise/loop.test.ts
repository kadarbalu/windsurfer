import { expect, test } from 'vitest';
import { degrees, wrapAngle } from '../angles';
import { createCruise } from './cruise';
import { island, type Point } from './island';
import { FRAME, shoreDistance } from './testSailing';

/** A player's way round, eastwards from the start: past the harbour, inside the islets and through the arch. */
const EASTWARDS: Point[] = [
  { x: 150, z: 300 }, { x: 400, z: 285 }, { x: 740, z: 205 }, { x: 880, z: 100 }, { x: 930, z: 10 },
  { x: 920, z: -90 }, { x: 800, z: -170 }, { x: 710, z: -222 }, { x: 652, z: -230 }, { x: 580, z: -222 },
  { x: 180, z: -262 }, { x: -60, z: -228 }, { x: -455, z: -250 }, { x: -720, z: -270 }, { x: -830, z: -180 },
  { x: -880, z: -60 }, { x: -885, z: 75 }, { x: -700, z: 205 }, { x: -400, z: 243 }, { x: -150, z: 250 },
];
const WESTWARDS = [...EASTWARDS.slice(0, -1).reverse(), EASTWARDS.at(-1)!];
const SIGHTING_RANGE = 230;
const CLOSEST_TO_WIND = degrees(54);

/** Sails the route with the sail in, zigzagging where the next point lies upwind. */
function sailLoop(route: Point[], seed: number) {
  const cruise = createCruise({ seed });
  const sightings: { name: string; at: number }[] = [];
  let seconds = 0;
  let tack = 1;
  for (const next of route) {
    const from = cruise.state.position;
    for (;;) {
      const { position, heading, wind } = cruise.state;
      if (Math.hypot(next.x - position.x, next.z - position.z) < 12) break;
      if (seconds > 20 * 60) throw new Error(`stuck on the way to ${next.x}, ${next.z}`);

      let course = Math.atan2(next.x - position.x, position.z - next.z);
      const offWind = wrapAngle(course - wind.from);
      if (Math.abs(offWind) < CLOSEST_TO_WIND) {
        // Zigzag within 25 metres of the straight line to the next point.
        const length = Math.hypot(next.x - from.x, next.z - from.z);
        const aside =
          ((next.x - from.x) * (position.z - from.z) - (next.z - from.z) * (position.x - from.x)) / length;
        const right = next.z < from.z ? 1 : -1;
        if (aside * right > 25) tack = -1;
        if (aside * right < -25) tack = 1;
        course = wind.from + tack * CLOSEST_TO_WIND;
      }
      const off = wrapAngle(course - heading);
      cruise.advance({ steer: Math.abs(off) < degrees(1) ? 0 : Math.sign(off), sail: 1 }, FRAME);
      seconds += FRAME;
      expect(shoreDistance(cruise)).toBeGreaterThan(0);
      for (const { name, x, z } of island.landmarks) {
        const close = Math.hypot(x - position.x, z - position.z) < SIGHTING_RANGE;
        if (close && !sightings.some((sighting) => sighting.name === name)) sightings.push({ name, at: seconds });
      }
    }
  }
  return { minutes: seconds / 60, sightings };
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
