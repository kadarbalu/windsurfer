import * as THREE from 'three';
import { turnFromRest, type Skeleton } from './skeleton';

/** What a hand is to do, in the figure's frame. */
export interface Hold {
  /** The middle of what it holds. */
  readonly at: THREE.Vector3;
  /** Along what it holds, towards the thumb. */
  readonly along: THREE.Vector3;
  /** From the wrist to the knuckles, square to `along`. */
  readonly fingers: THREE.Vector3;
  /** 0 around the boom, 1 around the mast. */
  onMast: number;
  /** 0 open on its way, 1 closed around what it holds. */
  closed: number;
}

export const createHold = (): Hold => ({
  at: new THREE.Vector3(),
  along: new THREE.Vector3(),
  fingers: new THREE.Vector3(),
  onMast: 0,
  closed: 1,
});

/** From the middle of a finger's joints to its skin, and from the knuckles to the skin of the palm. */
const FINGER_THICKNESS = 0.008;
const PALM_THICKNESS = 0.013;
/** How far the fingers stay closed on the way from one hold to another. */
const HALF_OPEN = 0.5;
/** The thumb goes around the other way. */
const DIGITS = { index: 1, middle: 1, ring: 1, pinky: 1, thumb: -1 } as const;

/** The left (`l`) or right (`r`) hand, closing its fingers around a rod of the radius of the boom or the mast. */
export function createHand(skeleton: Skeleton, side: 'l' | 'r', radii: { readonly boom: number; readonly mast: number }) {
  const { restingAt, restingFrom } = skeleton;
  const wrist = restingAt(`hand_${side}`);
  const fingers = restingFrom(`hand_${side}`, `middle_01_${side}`);
  const toKnuckles = fingers.length();
  fingers.normalize();
  const along = restingFrom(`pinky_01_${side}`, `index_01_${side}`);
  along.addScaledVector(fingers, -along.dot(fingers)).normalize();
  /** Out of the palm. */
  const palm = new THREE.Vector3().crossVectors(fingers, along).multiplyScalar(side === 'l' ? 1 : -1);
  /** Turning about this closes the hand. */
  const closing = new THREE.Vector3().crossVectors(fingers, palm);

  /** How far each bone of a finger bends for its joints to lie on a circle around the rod. `way` is 1 over it and -1 under it. */
  const bendsAround = (digit: string, way: number, radius: number) => {
    const names = [1, 2, 3].map((n) => `${digit}_0${n}_${side}`);
    // Seen along the rod: `u` towards the fingers and `v` out of the palm, from the middle of the rod.
    const flat = (at: THREE.Vector3) => {
      const from = at.clone().sub(wrist);
      return new THREE.Vector2(from.dot(fingers) - toKnuckles, from.dot(palm) - PALM_THICKNESS - radius);
    };
    const rest = names.map((name) => flat(restingAt(name)));
    const lengths = [rest[0]!.distanceTo(rest[1]!), rest[1]!.distanceTo(rest[2]!)];
    lengths.push(lengths[1]! * 0.85);
    const angles = [rest[1]!.clone().sub(rest[0]!).angle(), rest[2]!.clone().sub(rest[1]!).angle()];
    angles.push(angles[1]!);
    const around = radius + FINGER_THICKNESS;
    const joint = rest[0]!.clone();
    let turned = 0;
    return names.map((name, i) => {
      const length = lengths[i]!;
      const toRod = joint.clone().negate();
      const distance = toRod.length();
      // The corner of a triangle between the bone, the way to the rod and the circle around it.
      const corner = (length ** 2 + distance ** 2 - around ** 2) / (2 * length * distance);
      const angle = toRod.angle() - way * Math.acos(THREE.MathUtils.clamp(corner, -1, 1));
      joint.add(new THREE.Vector2(length, 0).rotateAround(new THREE.Vector2(), angle));
      const bend = Math.atan2(Math.sin(angle - angles[i]!), Math.cos(angle - angles[i]!)) - turned;
      turned += bend;
      return { name, bend };
    });
  };
  const joints = Object.entries(DIGITS).flatMap(([digit, way]) => {
    const onMast = bendsAround(digit, way, radii.mast);
    return bendsAround(digit, way, radii.boom).map(({ name, bend }, i) => ({ name, boom: bend, mast: onMast[i]!.bend }));
  });

  const turnTo = turnFromRest(fingers, along);
  const back = new THREE.Vector3();
  return {
    /** Where the wrist goes for a hold. */
    wristFor({ at, along, fingers, onMast }: Hold) {
      back.crossVectors(along, fingers).multiplyScalar(side === 'l' ? 1 : -1);
      const depth = PALM_THICKNESS + THREE.MathUtils.lerp(radii.boom, radii.mast, onMast);
      return at.clone().addScaledVector(fingers, -toKnuckles).addScaledVector(back, depth);
    },
    /** Turns the hand to its hold and closes the fingers. */
    take({ along, fingers, onMast, closed }: Hold) {
      skeleton.turn(`hand_${side}`, turnTo(fingers, along));
      for (const { name, boom, mast } of joints) {
        skeleton.bend(name, closing, THREE.MathUtils.lerp(HALF_OPEN, 1, closed) * THREE.MathUtils.lerp(boom, mast, onMast));
      }
    },
  };
}
