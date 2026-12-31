import * as THREE from 'three';
import { clamp, smooth } from '../angles';

/** How far `at` has come between two moments, from 0 to 1, starting and ending gently. */
export const between = (at: number, from: number, to: number) => smooth((at - from) / (to - from));

/** Sets `out` to a point on the curve from `from` to `to` that is drawn towards `by`. */
export function curve(out: THREE.Vector3, from: THREE.Vector3Like, by: THREE.Vector3Like, to: THREE.Vector3Like, t: number) {
  const [a, b, c] = [(1 - t) ** 2, 2 * t * (1 - t), t * t];
  return out.set(a * from.x + b * by.x + c * to.x, a * from.y + b * by.y + c * to.y, a * from.z + b * by.z + c * to.z);
}

/** A place for a foot: its ankle, and where the toes point from there. */
export interface Footing {
  readonly ankle: THREE.Vector3;
  readonly toes: THREE.Vector3;
}

export const createFooting = (): Footing => ({ ankle: new THREE.Vector3(), toes: new THREE.Vector3() });

const STEP_HEIGHT = 0.1;
const ANKLE_HEIGHT = 0.2;

/** In front of the mast, facing it. */
const AHEAD = createFooting();
/** Beside the back of the mast on the new side, on the way to the back of the board. */
const BESIDE = createFooting();
/** The first step swings out around the mast, and the second keeps the toes clear of it. */
const OUTSIDE = new THREE.Vector3();
const PAST_MAST = new THREE.Vector3();

/**
 * Places a foot in a tack. Each foot goes the same way, from the front place on its own side of the
 * board, `own` (-1 left, 1 right), to the back place on the other. `along` is how far it is, from 0 to 1.
 * One foot sets out as the other arrives, so between them they take turns and one always stands.
 */
export function placeFoot(out: Footing, along: number, own: number, front: Footing, back: Footing) {
  AHEAD.ankle.set(-own * 0.1, ANKLE_HEIGHT, -0.5);
  AHEAD.toes.set(0, -0.05, 0.15);
  BESIDE.ankle.set(-own * 0.17, ANKLE_HEIGHT, 0.27);
  BESIDE.toes.set(own * 0.15, -0.05, -0.04);
  OUTSIDE.set(own * 0.56, ANKLE_HEIGHT, -0.34);
  PAST_MAST.set(-own * 0.36, ANKLE_HEIGHT, -0.15);

  const step = (from: Footing, to: Footing, t: number, by: THREE.Vector3) => {
    curve(out.ankle, from.ankle, by, to.ankle, t);
    out.ankle.y += STEP_HEIGHT * Math.sin(Math.PI * t);
    const length = THREE.MathUtils.lerp(from.toes.length(), to.toes.length(), t);
    out.toes.lerpVectors(from.toes, to.toes, t).setLength(length);
  };
  if (along < 0.43) step(front, AHEAD, between(along, 0.12, 0.32), OUTSIDE);
  else if (along < 0.75) step(AHEAD, BESIDE, between(along, 0.5, 0.68), PAST_MAST);
  else step(BESIDE, back, between(along, 0.85, 1), BESIDE.ankle);
}

/** Half the length of a limb bent so that its two halves of `half` reach over `distance`: how far its joint stands out. */
export const jointOffset = (half: number, distance: number) => Math.sqrt(Math.max(0, half ** 2 - (distance / 2) ** 2));

/** How far along its way a limb is that started in front on its `own` side, with the windsurfer at `across`. */
export const alongFor = (own: number, across: number) => clamp((1 - own * across) / 2, 0, 1);
