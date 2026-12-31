import * as THREE from 'three';
import { ANKLE_HEIGHT, between, createFooting, stepFrom, type Footing } from './tackSteps';

/**
 * When a foot takes its two steps, as shares of its way from the front of the board to the back. The other foot
 * goes the same way backwards, so its steps fall in the gaps, and one foot always stands.
 */
const STEPS = { beside: [0.06, 0.26], back: [0.52, 0.72] } as const;
/** When a hand goes from the boom to the mast, and on to the boom. The other hand holds on meanwhile. */
const TO_MAST = [0.2, 0.38] as const;
const TO_BOOM = [0.8, 0.98] as const;

/** How firmly a hand is on the mast: 0 on the boom, 1 on the mast. */
export const mastGripInGybe = (along: number) => between(along, ...TO_MAST) - between(along, ...TO_BOOM);

/** Behind the mast with the feet side by side, facing the nose. */
const beside = createFooting();

/**
 * Places a foot in a gybe. Each goes from the front place on the board to the back one, or the other way.
 * `own` is its side of the body (-1 left, 1 right), and `along` how far it is from front to back, from 0 to 1.
 */
export function placeFootInGybe(out: Footing, along: number, own: number, front: Footing, back: Footing) {
  beside.ankle.set(own * 0.14, ANKLE_HEIGHT, 0.42);
  beside.toes.set(own * 0.04, -0.05, -0.15);
  if (along < STEPS.back[0]) stepFrom(out, front, beside, between(along, ...STEPS.beside));
  else stepFrom(out, beside, back, between(along, ...STEPS.back));
}

/** Where the hips and chest are halfway, upright and close enough to hold the mast. */
export const HIPS_BEHIND = new THREE.Vector3(0, 0.85, 0.4);
export const CHEST_BEHIND = new THREE.Vector3(0, 1.38, 0.27);
