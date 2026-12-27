import { expect, test } from 'vitest';
import { degrees } from '../angles';
import { createCruise } from './cruise';
import { createRandom } from '../random';
import { island, type Point } from './island';
import { FRAME, SAIL_IN, sail, sailTo, shoreDistance } from './testSailing';

/** A place to visit, a point in the open water outside it and a point well inside. */
const VISITS: [name: string, outside: Point, inside: Point][] = [
  ['harbour', { x: 292, z: 340 }, { x: 290, z: 238 }],
  ['pine cove', { x: -500, z: 260 }, { x: -497, z: 135 }],
  ['west cove', { x: -920, z: 20 }, { x: -806, z: 2 }],
];

test.each(VISITS)('the rig can sail into the %s, bump about in it and sail out again', (_name, outside, inside) => {
  for (const seed of [1, 2, 3]) {
    const cruise = createCruise({ seed, start: { ...outside, heading: degrees(90) } });
    const stayAfloat = () => expect(shoreDistance(cruise)).toBeGreaterThan(0);
    sailTo(cruise, inside, stayAfloat);
    // A careless player: any steering, with the sail in, straight into walls and beaches.
    const random = createRandom(seed);
    for (let turn = 0; turn < 12; turn++) {
      const steer = Math.floor(random() * 3) - 1;
      for (let i = 0; i < 2 / FRAME; i++) {
        cruise.advance({ steer, sail: 1 }, FRAME);
        stayAfloat();
      }
    }
    // Back to the middle first, as a pier can lie between here and the way out.
    sailTo(cruise, inside, stayAfloat);
    sailTo(cruise, outside, stayAfloat);
  }
});

test('the harbour is enclosed by its piers, with one way in', () => {
  // Water in the middle of the basin, and piers between it and the sea to the west.
  expect(island.nearestShore(270, 238).distance).toBeGreaterThan(15);
  for (const pier of island.piers) expect(island.nearestShore(pier.to.x, pier.to.z).distance).toBeLessThan(0);
});

test('the rig bumps into the moored boats and slides off them', () => {
  expect(island.boats.length).toBeGreaterThan(3);
  for (const boat of island.boats) {
    // Straight at the boat's side from the middle of the harbour.
    const start = { x: 282, z: 236 };
    const heading = Math.atan2(boat.x - start.x, start.z - boat.z);
    const cruise = createCruise({ seed: 1, start: { ...start, heading } });
    for (let second = 0; second < 20; second++) {
      sail(cruise, SAIL_IN, 1);
      const { x, z } = cruise.state.position;
      expect(Math.hypot(x - boat.x, z - boat.z)).toBeGreaterThan(boat.halfWidth);
      expect(shoreDistance(cruise)).toBeGreaterThan(0);
    }
    // Back to the middle first, as a pier can lie between here and the way out.
    sailTo(cruise, { x: 290, z: 238 });
    sailTo(cruise, { x: 292, z: 340 });
  }
});
