import { expect, test } from 'vitest';
import { degrees } from '../angles';
import { createCruise } from './cruise';
import type { Point } from './island';
import { FRAME, IDLE, SAIL_IN, sail } from './testSailing';

const floatingAt = ({ x, z }: Point, heading = Math.PI / 2) => createCruise({ seed: 1, start: { x, z, heading } });

/** Metres between the lowest and highest a rig floats in a minute at one place. */
function riseAndFall(place: Point) {
  const cruise = floatingAt(place);
  const heights = Array.from({ length: 240 }, () => {
    sail(cruise, IDLE, 0.25);
    return cruise.state.height;
  });
  return Math.max(...heights) - Math.min(...heights);
}

test('the swell rolls on the open side and is almost flat on the sheltered side', () => {
  for (const x of [-600, -200, 200, 600]) {
    expect(riseAndFall({ x, z: -420 })).toBeGreaterThan(0.8);
    expect(riseAndFall({ x, z: 330 })).toBeLessThan(0.15);
  }
});

test.each([
  ['eastern', 90, 1],
  ['western', 0, -1],
])('the swell changes gradually around the %s end', (_end, middle, side) => {
  // Half a ring round the end, from the open side to the sheltered side.
  const sizes = Array.from({ length: 25 }, (_, i) => {
    const angle = degrees((i / 24) * 180);
    return riseAndFall({ x: middle + side * (400 + 850 * Math.sin(angle)), z: -420 * Math.cos(angle) });
  });
  expect(sizes[0]).toBeGreaterThan(0.8);
  expect(sizes.at(-1)).toBeLessThan(0.15);
  for (let i = 1; i < sizes.length; i++) expect(Math.abs(sizes[i]! - sizes[i - 1]!)).toBeLessThan(sizes[0]! / 3);
});

test('close along the western end too, the swell changes gradually', () => {
  const sizes = Array.from({ length: 26 }, (_, i) => riseAndFall({ x: -930, z: -250 + i * 20 }));
  expect(sizes[0]! - sizes.at(-1)!).toBeGreaterThan(0.4);
  for (let i = 1; i < sizes.length; i++) expect(Math.abs(sizes[i]! - sizes[i - 1]!)).toBeLessThan(0.2);
});

test('the swell dies down gradually towards the shore', () => {
  // From the foot of the cliffs straight out to sea.
  const sizes = Array.from({ length: 12 }, (_, i) => riseAndFall({ x: 200, z: -224 - i * 10 }));
  expect(sizes[0]).toBeLessThan(0.1);
  expect(sizes.at(-1)).toBeGreaterThan(1);
  for (let i = 1; i < sizes.length; i++) expect(Math.abs(sizes[i]! - sizes[i - 1]!)).toBeLessThan(0.5);
});

test('the swell rolls in with the prevailing wind, from the north', () => {
  const [north, south] = [-460, -450].map((z) => {
    const cruise = floatingAt({ x: 100, z });
    return Array.from({ length: 240 }, () => {
      sail(cruise, IDLE, 0.25);
      return cruise.state.height;
    });
  });
  /** How badly the second place repeats, a little over a second later, what the first one did. */
  const mismatch = (first: number[], second: number[]) =>
    first.slice(0, -5).reduce((sum, height, i) => sum + Math.abs(height - second[i + 5]!), 0);
  expect(mismatch(north!, south!)).toBeLessThan(mismatch(south!, north!) / 3);
});

test('the rig tilts with the water under it', () => {
  // What a rig feels has to match the height of the water a step ahead of it and to its right.
  for (const heading of [0, 1, 2.5, 4]) {
    const here = { x: 100, z: -450 };
    const ahead = { x: here.x + Math.sin(heading) * 0.5, z: here.z - Math.cos(heading) * 0.5 };
    const right = { x: here.x + Math.cos(heading) * 0.5, z: here.z + Math.sin(heading) * 0.5 };
    const rigs = [here, ahead, right].map((place) => floatingAt(place, heading));
    let steepest = 0;
    for (let i = 0; i < 40; i++) {
      for (const rig of rigs) sail(rig, IDLE, 0.25);
      const [middle, front, side] = rigs.map(({ state }) => state);
      expect(Math.abs(Math.tan(middle!.pitch) - (front!.height - middle!.height) / 0.5)).toBeLessThan(0.008);
      expect(Math.abs(Math.tan(middle!.roll) - (middle!.height - side!.height) / 0.5)).toBeLessThan(0.008);
      steepest = Math.max(steepest, Math.abs(middle!.pitch), Math.abs(middle!.roll));
    }
    expect(steepest).toBeGreaterThan(degrees(2));
    expect(steepest).toBeLessThan(degrees(12));
  }
});

test('sailing through the swell is smooth', () => {
  const cruise = floatingAt({ x: 500, z: -450 }, -Math.PI / 2);
  let last = cruise.state;
  for (let i = 0; i < 60 / FRAME; i++) {
    cruise.advance(SAIL_IN, FRAME);
    const { state } = cruise;
    expect(Math.abs(state.height - last.height) / FRAME).toBeLessThan(1.5);
    expect(Math.abs(state.pitch - last.pitch) / FRAME).toBeLessThan(degrees(20));
    expect(Math.abs(state.roll - last.roll) / FRAME).toBeLessThan(degrees(20));
    last = state;
  }
});
