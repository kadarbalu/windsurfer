import { expect, test } from 'vitest';
import { degrees, wrapAngle } from '../angles';
import { createChangingSides, type Stance } from './changingSides';
import { createCruise, type Cruise, type Intent } from './cruise';
import { FRAME, LET_OUT, SAIL_IN, offshore, turnTo } from './testSailing';

const LEFT: Intent = { steer: -1, sail: 1 };
const RIGHT: Intent = { steer: 1, sail: 1 };

/** Sails on with the windsurfer following, and gives where they are across the board after every frame. */
function follow(cruise: Cruise, windsurfer: ReturnType<typeof createChangingSides>, intent: Intent, seconds: number, frame = FRAME) {
  return Array.from({ length: Math.round(seconds / frame) }, () => {
    cruise.advance(intent, frame);
    return windsurfer.update(cruise.state, frame);
  });
}

const countMoves = (seen: readonly Stance[]) => seen.filter(({ move }, i) => move && !seen[i - 1]?.move).length;

/** A cruise at an angle from the wind, with a windsurfer settled on the side that the wind comes from. */
function sailingAt(angle: number) {
  const cruise = offshore();
  turnTo(cruise, angle);
  const windsurfer = createChangingSides();
  windsurfer.update(cruise.state, 0);
  return { cruise, windsurfer };
}

test('turning through the wind takes the windsurfer around the mast to the other side', () => {
  const { cruise, windsurfer } = sailingAt(50);
  expect(windsurfer.update(cruise.state, 0)).toEqual({ across: -1, move: undefined });

  const seen = follow(cruise, windsurfer, LEFT, 3);
  expect(seen.some(({ move, across }) => move === 'tack' && Math.abs(across) < 0.1)).toBe(true);
  expect(seen.at(-1)).toEqual({ across: 1, move: undefined });
});

test('steering back halfway reverses the move without a jump', () => {
  const { cruise, windsurfer } = sailingAt(20);
  const there = follow(cruise, windsurfer, LEFT, 1.1);
  expect(there.at(-1)!.move).toBe('tack');
  expect(Math.abs(there.at(-1)!.across)).toBeLessThan(0.4);

  const back = follow(cruise, windsurfer, RIGHT, 1.6);
  expect(back.at(-1)).toEqual({ across: -1, move: undefined });
  // They go back the way they came, without finishing the tack first.
  const places = [...there, ...back].map(({ across }) => across);
  expect(Math.max(...places)).toBeLessThan(0.6);
  const steps = places.slice(1).map((across, i) => across - places[i]!);
  expect(Math.max(...steps.map(Math.abs))).toBeLessThan(0.04);
  // The turn itself is gentle too: no frame changes their pace by more than a fraction.
  const changes = steps.slice(1).map((step, i) => Math.abs(step - steps[i]!));
  const turning = changes.slice(there.length - 1, there.length + 20);
  expect(Math.max(...turning)).toBeLessThan(0.01);
});

test('steering back late in a tack takes the windsurfer back from where they are', () => {
  for (const seconds of [1.3, 1.45, 1.55]) {
    const { cruise, windsurfer } = sailingAt(20);
    const there = follow(cruise, windsurfer, LEFT, seconds).at(-1)!;
    expect(there.move).toBe('tack');
    const back = follow(cruise, windsurfer, RIGHT, 2);
    expect(Math.max(...back.map(({ across }) => across))).toBeLessThan(there.across + 0.2);
    expect(back.at(-1)).toEqual({ across: -1, move: undefined });
    expect(countMoves(back)).toBe(1);
  }
});

test('sailing straight into the wind, with shifts and gusts, starts no moves back and forth', () => {
  for (const seed of [1, 2, 3]) {
    const cruise = createCruise({ seed, start: { x: 0, z: 450, heading: 0 } });
    const windsurfer = createChangingSides();
    // The wind takes about two minutes to shift through its whole range and back.
    const seen = follow(cruise, windsurfer, SAIL_IN, 240);
    expect(countMoves(seen)).toBeLessThan(2);
  }
});

test('a tack begins as the nose crosses the wind and takes about 1.2 seconds, whatever the frame rate', () => {
  for (const framesPerSecond of [12, 30, 60, 144, 240]) {
    const frame = 1 / framesPerSecond;
    for (const [angle, steer] of [[50, LEFT], [-50, RIGHT]] as const) {
      const { cruise, windsurfer } = sailingAt(angle);
      let crossed = 0;
      let begun = 0;
      let ended = 0;
      for (let time = frame; time < 4; time += frame) {
        cruise.advance(steer, frame);
        const { move } = windsurfer.update(cruise.state, frame);
        const offWind = wrapAngle(cruise.state.heading - cruise.state.wind.from);
        if (!crossed && Math.sign(offWind) !== Math.sign(angle)) crossed = time;
        if (!begun && move === 'tack') begun = time;
        if (begun && !ended && !move) ended = time;
      }
      expect(begun - crossed).toBeGreaterThanOrEqual(0);
      expect(begun - crossed).toBeLessThan(0.1 + frame);
      expect(Math.abs(ended - begun - 1.2)).toBeLessThan(0.02 + frame);
    }
  }
});

test('stopping while pointing into the wind leaves the windsurfer settled on one side', () => {
  for (const seconds of [0.9, 1.3, 1.6, 1.9]) {
    const { cruise, windsurfer } = sailingAt(50);
    follow(cruise, windsurfer, LEFT, seconds);
    follow(cruise, windsurfer, LET_OUT, 1.5);
    const after = follow(cruise, windsurfer, LET_OUT, 60);
    expect(after.every(({ across, move }) => !move && across === after[0]!.across)).toBe(true);
    expect(Math.abs(after[0]!.across)).toBe(1);
  }
});

test('stopping the turn after steering back leaves the windsurfer on the side the wind comes from', () => {
  const { cruise, windsurfer } = sailingAt(20);
  follow(cruise, windsurfer, LEFT, 1.2);
  follow(cruise, windsurfer, RIGHT, 0.2);
  // The nose still points well past the wind.
  expect(follow(cruise, windsurfer, SAIL_IN, 2).at(-1)).toEqual({ across: 1, move: undefined });
});

test('small corrections while pointing into the wind start no moves back and forth', () => {
  const cruise = offshore();
  turnTo(cruise, 0);
  const windsurfer = createChangingSides();
  const seen: Stance[] = [];
  for (let i = 0; i < 120 * 60; i++) {
    const off = wrapAngle(cruise.state.wind.from - cruise.state.heading);
    cruise.advance({ steer: Math.abs(off) < degrees(1) ? 0 : Math.sign(off), sail: 1 }, FRAME);
    seen.push(windsurfer.update(cruise.state, FRAME));
  }
  expect(countMoves(seen)).toBe(0);
});

test('returning to the start ends the move at once', () => {
  const { cruise, windsurfer } = sailingAt(20);
  expect(follow(cruise, windsurfer, LEFT, 1).at(-1)!.move).toBe('tack');
  const ready = createChangingSides();

  const [first] = follow(cruise, windsurfer, { steer: 0, sail: 0, returnToStart: true }, FRAME);
  expect(first).toEqual({ across: ready.update(cruise.state, 0).across, move: undefined });
  expect(Math.abs(first!.across)).toBe(1);
  expect(countMoves(follow(cruise, windsurfer, SAIL_IN, 3))).toBe(0);
});

test('no time passing means no progress', () => {
  const { cruise, windsurfer } = sailingAt(20);
  const before = follow(cruise, windsurfer, LEFT, 1).at(-1)!;
  for (let i = 0; i < 10; i++) expect(windsurfer.update(cruise.state, 0)).toEqual(before);
  const next = follow(cruise, windsurfer, LEFT, FRAME)[0]!;
  expect(next.across).toBeGreaterThan(before.across);
  expect(next.across).toBeLessThan(before.across + 0.04);
});

test('a tack works the same at a standstill', () => {
  const cruise = createCruise({ seed: 1, start: { x: 0, z: 450, heading: degrees(40) } });
  const windsurfer = createChangingSides();
  const seen = follow(cruise, windsurfer, { steer: -1, sail: 0 }, 3);
  expect(cruise.state.speed).toBe(0);
  expect(countMoves(seen)).toBe(1);
  expect(seen.at(-1)).toEqual({ across: 1, move: undefined });
});

test('turning with the wind behind brings the windsurfer to the other side with the sail, without a tack', () => {
  for (const [angle, steer, side] of [[150, RIGHT, 1], [-150, LEFT, -1]] as const) {
    const { cruise, windsurfer } = sailingAt(angle);
    const seen = follow(cruise, windsurfer, steer, 3);
    expect(seen[0]!.across).toBe(-side);
    expect(seen.at(-1)).toEqual({ across: side, move: undefined });
    expect(countMoves(seen)).toBe(0);
  }
});
