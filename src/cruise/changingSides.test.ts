import { expect, test } from 'vitest';
import { degrees, toDegrees, wrapAngle } from '../angles';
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
  expect(windsurfer.update(cruise.state, 0)).toMatchObject({ across: -1, move: undefined });

  const seen = follow(cruise, windsurfer, LEFT, 3);
  expect(seen.some(({ move, across }) => move === 'tack' && Math.abs(across) < 0.1)).toBe(true);
  expect(seen.at(-1)).toMatchObject({ across: 1, move: undefined });
});

test('steering back halfway reverses the move without a jump', () => {
  const { cruise, windsurfer } = sailingAt(20);
  const there = follow(cruise, windsurfer, LEFT, 1.1);
  expect(there.at(-1)!.move).toBe('tack');
  expect(Math.abs(there.at(-1)!.across)).toBeLessThan(0.4);

  const back = follow(cruise, windsurfer, RIGHT, 1.6);
  expect(back.at(-1)).toMatchObject({ across: -1, move: undefined });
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
    expect(back.at(-1)).toMatchObject({ across: -1, move: undefined });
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
  expect(follow(cruise, windsurfer, SAIL_IN, 2).at(-1)).toMatchObject({ across: 1, move: undefined });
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
  expect(first).toMatchObject({ across: ready.update(cruise.state, 0).across, move: undefined });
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
  expect(seen.at(-1)).toMatchObject({ across: 1, move: undefined });
});

/** How far the sail swings from each frame to the next, in degrees. */
const swings = (seen: readonly Stance[]) =>
  seen.slice(1).map(({ sailAngle }, i) => toDegrees(wrapAngle(sailAngle - seen[i]!.sailAngle)));

test('turning with the wind behind swings the sail over the nose while the windsurfer changes sides', () => {
  for (const [angle, steer, side] of [[150, RIGHT, 1], [-150, LEFT, -1]] as const) {
    const { cruise, windsurfer } = sailingAt(angle);
    const seen = [...follow(cruise, windsurfer, steer, 2), ...follow(cruise, windsurfer, SAIL_IN, 2)];
    expect(seen[0]).toMatchObject({ across: -side, move: undefined });
    expect(seen.at(-1)).toMatchObject({ across: side, move: undefined });
    expect(countMoves(seen)).toBe(1);
    expect(seen.every(({ move }) => move !== 'tack')).toBe(true);
    // Over the nose the sail points straight ahead, half a turn from the tail. It never comes near the tail.
    const fromTail = seen.map(({ sailAngle }) => Math.abs(toDegrees(sailAngle)));
    expect(Math.max(...fromTail)).toBeGreaterThan(170);
    expect(Math.min(...fromTail)).toBeGreaterThan(50);
    // It goes one way, without a jump, and ends where the simulation has it.
    expect(Math.max(...swings(seen).map(Math.abs))).toBeLessThan(6);
    expect(seen.at(-1)!.sailAngle).toBeCloseTo(cruise.state.sailAngle, 6);
  }
});

test('a gybe begins as the tail crosses the wind and takes about 1.5 seconds, whatever the frame rate', () => {
  for (const framesPerSecond of [12, 30, 60, 144, 240]) {
    const frame = 1 / framesPerSecond;
    for (const [angle, steer] of [[130, RIGHT], [-130, LEFT]] as const) {
      const { cruise, windsurfer } = sailingAt(angle);
      let crossed = 0;
      let begun = 0;
      let ended = 0;
      for (let time = frame; time < 4; time += frame) {
        cruise.advance(steer, frame);
        const { move } = windsurfer.update(cruise.state, frame);
        const offWind = wrapAngle(cruise.state.heading - cruise.state.wind.from);
        if (!crossed && Math.sign(offWind) !== Math.sign(angle)) crossed = time;
        if (!begun && move === 'gybe') begun = time;
        if (begun && !ended && !move) ended = time;
      }
      expect(begun - crossed).toBeGreaterThanOrEqual(0);
      expect(begun - crossed).toBeLessThan(0.1 + frame);
      expect(Math.abs(ended - begun - 1.5)).toBeLessThan(0.02 + frame);
    }
  }
});

test('steering back in a gybe takes the sail and the windsurfer back without a jump, however far they have come', () => {
  for (const [angle, there, back] of [[170, RIGHT, LEFT], [-170, LEFT, RIGHT]] as const) {
    for (const [seconds, sail] of [[0.6, 1], [1, 1], [1.4, 1], [1.7, 1], [0.6, -1], [1.4, -1]] as const) {
      const { cruise, windsurfer } = sailingAt(angle);
      follow(cruise, windsurfer, { steer: 0, sail }, 1.5); // The sail is still swinging out after the turn there.
      const side = -Math.sign(angle);
      const going = follow(cruise, windsurfer, { ...there, sail }, seconds);
      expect(going.at(-1)!.move).toBe('gybe');
      const returning = follow(cruise, windsurfer, { ...back, sail }, 3);
      // They turn round where they are, without finishing the gybe first.
      const farthest = Math.max(...returning.map(({ across }) => across * -side));
      expect(farthest).toBeLessThan(going.at(-1)!.across * -side + 0.2);
      expect(countMoves(returning)).toBe(1);
      expect(returning.at(-1)).toMatchObject({ across: side, move: undefined });
      expect(returning.at(-1)!.sailAngle).toBeCloseTo(cruise.state.sailAngle, 2);

      const swung = swings([...going, ...returning]);
      expect(Math.max(...swung.map(Math.abs))).toBeLessThan(6);
      // Nor does it start or stop with a jerk.
      const changes = swung.slice(1).map((swing, i) => Math.abs(swing - swung[i]!));
      expect(Math.max(...changes)).toBeLessThan(1);
      // It goes back the way it came: over the nose and never near the tail, while the wind is behind.
      const fromTail = [...going, ...returning.slice(0, 100)].map(({ sailAngle }) => Math.abs(toDegrees(sailAngle)));
      expect(Math.min(...fromTail)).toBeGreaterThan(45);
    }
  }
});

test('sailing straight downwind, with shifts and gusts, starts no moves back and forth and leaves the sail on its side', () => {
  for (const seed of [1, 2, 3]) {
    const cruise = createCruise({ seed, start: { x: 0, z: 450, heading: degrees(180) } });
    const windsurfer = createChangingSides();
    // The wind takes about two minutes to shift through its whole range and back.
    const fromTail: number[] = [];
    const seen: Stance[] = [];
    for (let i = 0; i < 240 / FRAME; i++) {
      const [stance] = follow(cruise, windsurfer, SAIL_IN, FRAME);
      seen.push(stance!);
      // Far out the rig is turned back towards the island, so it doesn't run downwind all the time.
      const offWind = wrapAngle(cruise.state.heading - cruise.state.wind.from);
      if (Math.abs(offWind) > degrees(150)) fromTail.push(Math.abs(toDegrees(stance!.sailAngle)));
    }
    expect(countMoves(seen)).toBeLessThan(2);
    expect(Math.max(...swings(seen).map(Math.abs))).toBeLessThan(6);
    // The sail never passes over the tail.
    expect(Math.min(...fromTail)).toBeGreaterThan(50);
  }
});

test('small corrections while running downwind start no moves back and forth', () => {
  const cruise = offshore();
  turnTo(cruise, 180);
  const windsurfer = createChangingSides();
  const seen = Array.from({ length: 60 * 60 }, () => {
    const off = wrapAngle(cruise.state.wind.from + Math.PI - cruise.state.heading);
    cruise.advance({ steer: Math.abs(off) < degrees(1) ? 0 : Math.sign(off), sail: 1 }, FRAME);
    return windsurfer.update(cruise.state, FRAME);
  });
  expect(countMoves(seen)).toBe(0);
});

test('stopping a turn anywhere past the tail settles the windsurfer and the sail for good', () => {
  for (const seconds of [0.3, 0.5, 0.7, 1, 1.5]) {
    const { cruise, windsurfer } = sailingAt(170);
    follow(cruise, windsurfer, RIGHT, seconds);
    follow(cruise, windsurfer, SAIL_IN, 4);
    const after = follow(cruise, windsurfer, SAIL_IN, 10);
    expect(countMoves(after)).toBe(0);
    expect(Math.abs(after[0]!.across)).toBe(1);
    // The sail stays on the side away from the windsurfer.
    expect(after.every(({ across, sailAngle }) => across * sailAngle < 0)).toBe(true);
    expect(Math.max(...swings(after).map(Math.abs))).toBeLessThan(1);
  }
});

test('turning on from a tack into a gybe, or the other way round, makes one move of each without a jump', () => {
  for (const [angle, moves] of [[20, ['tack', 'gybe']], [-160, ['gybe', 'tack']]] as const) {
    const { cruise, windsurfer } = sailingAt(angle);
    const seen = follow(cruise, windsurfer, LEFT, 8);
    const begun = seen.filter(({ move }, i) => move && move !== seen[i - 1]?.move).map(({ move }) => move);
    expect(begun).toEqual(moves);
    expect(Math.max(...swings(seen).map(Math.abs))).toBeLessThan(6);
    expect(seen.at(-1)).toMatchObject({ across: angle > 0 ? -1 : 1, move: undefined });
  }
});

test('returning to the start ends a gybe at once', () => {
  const { cruise, windsurfer } = sailingAt(170);
  expect(follow(cruise, windsurfer, RIGHT, 1).at(-1)!.move).toBe('gybe');

  const [first] = follow(cruise, windsurfer, { steer: 0, sail: 0, returnToStart: true }, FRAME);
  expect(first!.move).toBeUndefined();
  expect(Math.abs(first!.across)).toBe(1);
  expect(first!.sailAngle).toBe(cruise.state.sailAngle);
});

test('no time passing means no progress in a gybe', () => {
  const { cruise, windsurfer } = sailingAt(170);
  const before = follow(cruise, windsurfer, RIGHT, 1).at(-1)!;
  for (let i = 0; i < 10; i++) expect(windsurfer.update(cruise.state, 0)).toEqual(before);
});

test('a gybe works the same at a standstill with the sail let out', () => {
  const cruise = createCruise({ seed: 1, start: { x: 0, z: 450, heading: degrees(160) } });
  const windsurfer = createChangingSides();
  const seen = follow(cruise, windsurfer, { steer: 1, sail: 0 }, 3);
  expect(cruise.state.speed).toBe(0);
  expect(countMoves(seen)).toBe(1);
  expect(seen.at(-1)).toMatchObject({ across: 1, move: undefined });
  expect(Math.max(...swings(seen).map(Math.abs))).toBeLessThan(6);
});

test('the sail holds still as the tail crosses the wind, whatever the moment of the frame', () => {
  for (const framesPerSecond of [60, 144, 240]) {
    for (let angle = 165; angle < 166; angle += 0.05) {
      const cruise = createCruise({ seed: 1, start: { x: 0, z: 450, heading: degrees(angle) } });
      const windsurfer = createChangingSides();
      const seen = follow(cruise, windsurfer, { steer: 1, sail: 0 }, 1, 1 / framesPerSecond);
      const before = seen.slice(0, seen.findIndex(({ move }) => move));
      expect(before.length).toBeGreaterThan(0);
      expect(Math.max(...swings(before).map(Math.abs))).toBeLessThan(0.5);
    }
  }
});
