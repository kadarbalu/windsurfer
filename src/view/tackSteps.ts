import * as THREE from 'three';
import { clamp, smooth, wrapAngle } from '../angles';

/** How far `at` has come between two moments, from 0 to 1, starting and ending gently. */
export const between = (at: number, from: number, to: number) => smooth((at - from) / (to - from));

/** Sets `out` to a point on the curve from `from` to `to` that is drawn towards `by`. */
export function curve(out: THREE.Vector3, from: THREE.Vector3Like, by: THREE.Vector3Like, to: THREE.Vector3Like, t: number) {
  const [a, b, c] = [(1 - t) ** 2, 2 * t * (1 - t), t * t];
  return out.set(a * from.x + b * by.x + c * to.x, a * from.y + b * by.y + c * to.y, a * from.z + b * by.z + c * to.z);
}

/** A place for a foot: its sole below the ankle, and which way the toes point from there, however long. */
export interface Footing {
  readonly sole: THREE.Vector3;
  readonly toes: THREE.Vector3;
}

export const createFooting = (): Footing => ({ sole: new THREE.Vector3(), toes: new THREE.Vector3() });

/**
 * When a foot takes its three steps, as shares of its way. The other foot goes the same way backwards,
 * so its steps fall in the gaps, and one foot always stands.
 */
const STEPS = { around: [0.13, 0.32], past: [0.5, 0.68], back: [0.87, 1] } as const;
/** When a hand goes from the boom to the mast, and on to the boom. The other hand holds on meanwhile. */
const TO_MAST = [0, 0.16] as const;
const TO_BOOM = [0.66, 0.84] as const;

/** How firmly a hand is on the mast: 0 on the boom, 1 on the mast. */
export const mastGripInTack = (along: number) => between(along, ...TO_MAST) - between(along, ...TO_BOOM);

const STEP_HEIGHT = 0.1;
/** The top of the grip that the feet stand on, in the rig's frame. */
export const DECK = 0.108;
/** In front of the mast there is no grip, and the board rises to the nose. */
const FOREDECK = 0.117;

// Set anew for each foot, because they depend on the side it starts on.
/** In front of the mast, facing it. */
const ahead = createFooting();
/** Beside the back of the mast on the new side, on the way to the back of the board. */
const beside = createFooting();
/** The first step swings out around the mast, and the second keeps the toes clear of it. */
const outside = new THREE.Vector3();
const pastMast = new THREE.Vector3();

/** Places a foot on its way from one place to another, lifted over the board and drawn towards `by`. */
export function stepFrom(out: Footing, from: Footing, to: Footing, t: number, by: THREE.Vector3 = from.sole) {
  curve(out.sole, from.sole, by, to.sole, t);
  out.sole.y += STEP_HEIGHT * Math.sin(Math.PI * t);
  // Turning the short way.
  const start = Math.atan2(from.toes.x, from.toes.z);
  const turned = start + t * wrapAngle(Math.atan2(to.toes.x, to.toes.z) - start);
  out.toes.set(Math.sin(turned), 0, Math.cos(turned));
}

/**
 * Places a foot in a tack. Each foot goes the same way, from the front place on its own side of the
 * board, `own` (-1 left, 1 right), to the back place on the other. `along` is how far it is, from 0 to 1.
 */
export function placeFootInTack(out: Footing, along: number, own: number, front: Footing, back: Footing) {
  ahead.sole.set(-own * 0.1, FOREDECK, -0.5);
  ahead.toes.set(0, 0, 0.15);
  beside.sole.set(-own * 0.17, DECK, 0.27);
  beside.toes.set(own * 0.15, 0, -0.04);
  outside.set(own * 0.56, DECK, -0.34);
  pastMast.set(-own * 0.36, DECK, -0.15);

  if (along < STEPS.past[0]) stepFrom(out, front, ahead, between(along, ...STEPS.around), outside);
  else if (along < STEPS.back[0]) stepFrom(out, ahead, beside, between(along, ...STEPS.past), pastMast);
  else stepFrom(out, beside, back, between(along, ...STEPS.back));
}

/** How far along its way a limb is that started in front on its `own` side, with the windsurfer at `across`. */
export const alongFor = (own: number, across: number) => clamp((1 - own * across) / 2, 0, 1);
