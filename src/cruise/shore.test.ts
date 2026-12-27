import { expect, test } from 'vitest';
import { degrees } from '../angles';
import { createCruise, type Cruise } from './cruise';
import { island } from './island';
import { FRAME, SAIL_IN, sail, shoreDistance, turnTo } from './testSailing';

/** Points just off the shore all the way round, including the piers, islets and arch. */
function placesAlongTheShore() {
  const { west, east, north, south } = island.bounds;
  const places: { x: number; z: number }[] = [];
  for (let x = west - 20; x <= east + 20; x += 12) {
    for (let z = north - 20; z <= south + 20; z += 12) {
      const { distance } = island.nearestShore(x, z);
      if (distance > 4 && distance < 13) places.push({ x, z });
    }
  }
  return places;
}

test('the rig never ends up on land from any angle, and can always leave', { timeout: 60_000 }, () => {
  const places = placesAlongTheShore();
  expect(places.length).toBeGreaterThan(200);
  places.forEach((place, i) => {
    // Ram the shore from a different angle at each place, holding the sail in.
    const cruise = createCruise({ seed: 1, start: { ...place, heading: degrees(i * 47) } });
    const label = `from ${place.x}, ${place.z}`;
    for (let frame = 0; frame < 60 * 12; frame++) {
      cruise.advance(SAIL_IN, FRAME);
      if (frame % 10 === 0) expect(shoreDistance(cruise), label).toBeGreaterThan(0);
    }

    // Then leave as a player would: point at the most open water that the wind allows.
    let away = 0;
    for (let leg = 0; leg < 8 && away < 35; leg++) {
      turnTo(cruise, mostOpenAngle(cruise));
      sail(cruise, SAIL_IN, 8);
      away = Math.max(away, shoreDistance(cruise));
      expect(shoreDistance(cruise), label).toBeGreaterThan(0);
    }
    expect(away, label).toBeGreaterThanOrEqual(35);
  });
});

/** The angle from the wind, outside the no-go zone, whose clear water leads furthest from the shore. */
function mostOpenAngle(cruise: Cruise) {
  const { position, wind } = cruise.state;
  let best = { angle: 180, room: -1 };
  for (let angle = -180; angle < 180; angle += 15) {
    if (Math.abs(angle) < 50) continue;
    const direction = wind.from + degrees(angle);
    const room = (run: number) =>
      island.nearestShore(position.x + Math.sin(direction) * run, position.z - Math.cos(direction) * run).distance;
    let run = 3;
    while (run < 60 && room(run) > 2) run += 3;
    if (room(run) > best.room) best = { angle, room: room(run) };
  }
  return best.angle;
}

test('touching the shore slows the rig and slides it along', () => {
  // Onto the beach at a slant, from the start.
  const cruise = createCruise({ seed: 1, start: { x: -200, z: 250, heading: degrees(65) } });
  sail(cruise, SAIL_IN, 8);
  let fastest = 0;
  while (shoreDistance(cruise) > 3) {
    cruise.advance(SAIL_IN, FRAME);
    fastest = Math.max(fastest, cruise.state.speed);
  }
  const landing = cruise.state;
  sail(cruise, SAIL_IN, 6);
  expect(cruise.state.speed).toBeLessThan(fastest * 0.8);
  expect(cruise.state.position.x).toBeGreaterThan(landing.position.x + 5);
});
