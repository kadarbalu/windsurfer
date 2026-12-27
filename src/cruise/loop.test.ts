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
  // The last two winds make the upwind stretch hardest.
  test.each([1, 2, 3, 8, 13])(`a loop ${name} takes about ten minutes, with a new landmark about every minute (wind %i)`, (seed) => {
    const { minutes, sightings } = sailLoop(route, seed);
    expect(minutes).toBeGreaterThan(8.5);
    expect(minutes).toBeLessThan(11.5);

    expect(sightings).toHaveLength(island.landmarks.length);
    const waits = sightings.map(({ at }, i) => at - (sightings[i - 1]?.at ?? 0));
    expect(Math.max(...waits)).toBeLessThan(100);
  });
}

test('the upwind stretch is short and forgiving in any wind', () => {
  // Round the island's western end, the longer of the two ways north.
  for (let seed = 1; seed <= 12; seed++) {
    const cruise = createCruise({ seed, start: { x: -885, z: 75, heading: degrees(-54) } });
    let slowest = Infinity;
    for (const next of [{ x: -880, z: -60 }, { x: -830, z: -180 }]) {
      sailTo(cruise, next, () => {
        // Changing sides takes the rig through the no-go zone, but it glides across.
        if (cruise.state.time > 10) slowest = Math.min(slowest, cruise.state.speed);
      });
    }
    expect(cruise.state.time).toBeLessThan(100);
    expect(slowest).toBeGreaterThan(2);
  }
});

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

test('the rig can sail through the arch both ways', () => {
  for (const seed of [1, 2, 3]) {
    const cruise = createCruise({ seed, start: { x: 740, z: -232, heading: degrees(-90) } });
    let tightest = Infinity;
    const measure = () => (tightest = Math.min(tightest, shoreDistance(cruise)));
    for (const x of [651, 560, 651, 740]) {
      sailTo(cruise, { x, z: -230 }, measure);
    }
    // Never so close that the shore touches the rig.
    expect(tightest).toBeGreaterThan(2.5);
  }
});

test('the rig can weave between the islets', () => {
  const [big, middle, small] = [{ x: 985, z: -45 }, { x: 1035, z: 35 }, { x: 965, z: 75 }];
  for (const islet of [big, middle, small]) expect(island.nearestShore(islet.x, islet.z).distance).toBeLessThan(0);
  // In and out of the gaps, then all the way round the outermost islet.
  const weave = [
    { x: 940, z: 15 }, { x: 1000, z: 15 }, { x: 1040, z: -20 }, { x: 1085, z: 30 }, { x: 1040, z: 85 },
    { x: 1000, z: 55 }, { x: 990, z: 10 }, { x: 930, z: 30 }, { x: 940, z: 110 }, { x: 1010, z: 110 },
  ];
  for (const seed of [1, 2, 3]) {
    const cruise = createCruise({ seed, start: { x: 920, z: -20, heading: degrees(90) } });
    for (const next of weave) sailTo(cruise, next, () => expect(shoreDistance(cruise)).toBeGreaterThan(0));
  }
});
