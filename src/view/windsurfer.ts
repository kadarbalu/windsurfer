import * as THREE from 'three';
import { clamp, degrees, smooth, wrapAngle } from '../angles';
import type { Stance } from '../cruise/changingSides';
import { createPose, type Body } from './body';
import { CHEST_BEHIND, HIPS_BEHIND, mastGripInGybe, placeFootInGybe } from './gybeSteps';
import { facingTurn } from './skeleton';
import { DECK, alongFor, createFooting, curve, mastGripInTack, placeFootInTack } from './tackSteps';

/** How far the head turns to look into the tightest corner. */
const LOOK_ASIDE = degrees(42);
/** The head turns no further than this from the way the body faces. */
const NECK_LIMIT = degrees(88);
/** How far they turn towards the nose with the sail square across the board. */
const FACE_FORWARD = degrees(40);
/** The body stays at least this far out, clear of the boom, where the sail is in line with the board. */
const HIPS_CLEAR = 0.36;
const CHEST_CLEAR = 0.5;
/** The hips and chest are this much higher than the places worked out for them, here and in `gybeSteps`, which were made for shorter legs. */
const TALLER = 0.11;

/** How steeply the hands rise over the boom. */
const OVER_BOOM = 1.2;
/** How far the hands come around the mast from their own sides. */
const AROUND_MAST = 0.4;
/** How far below the boom, and out from the sail, a hand goes between the boom and the mast. */
const BELOW_BOOM = 0.08;
const AROUND_LINE = 0.1;
const SHOULDER_WIDTH = 0.17;
const UP = new THREE.Vector3(0, 1, 0);

/** Where the hips and chest go in a tack: out beside the mast, then in front of it. */
const HIPS_BESIDE = { x: 0.58, y: 0.74, z: -0.42 };
const HIPS_AHEAD = { x: 0, y: 0.88, z: -0.57 };
const CHEST_BESIDE = { x: 0.62, y: 1.3, z: -0.45 };
const CHEST_AHEAD = { x: 0, y: 1.4, z: -0.6 };

interface Riding {
  /** How hard the sail pulls, from 0 to 1. */
  readonly pull: number;
  /** How far the board is up and planing, from 0 to 1. */
  readonly lift: number;
  /** -1 turning hard left, 1 hard right. */
  readonly turn: number;
  /** How far the sail is swung towards the windsurfer, as the sine of its angle. */
  readonly crowding: number;
  /** Where the left and the right hand can hold the mast. */
  readonly mastHolds: readonly [THREE.Vector3, THREE.Vector3];
  readonly stance: Stance;
}

/** The person riding the rig, whose body is posed each frame to hold the boom. */
export function createWindsurfer(body: Body) {
  const pose = createPose();
  const { hips, chest, facing } = pose;
  const sides = [
    { end: -1, ...pose.left },
    { end: 1, ...pose.right },
  ];
  const point = () => new THREE.Vector3();
  /** From the left shoulder to the right. */
  const shoulders = point();
  const front = createFooting();
  const back = createFooting();
  const footing = createFooting();
  // Scratch points, reused every frame.
  const [from, boom, mast, shoulder, towards, thumb] = [point(), point(), point(), point(), point(), point()];
  const grip = new THREE.Quaternion();

  return {
    figure: body.figure,
    /** Gives the clothes the colours of a sail. */
    dress: body.dress,
    /**
     * `hands` are the two grips on the boom, front first, and `windward` points
     * away from the sail.
     */
    pose(
      hands: readonly [THREE.Vector3, THREE.Vector3],
      windward: THREE.Vector3,
      { pull, lift, turn, crowding, mastHolds, stance }: Riding,
    ) {
      /** The side of the board they are on. */
      const side = stance.across < 0 ? -1 : 1;
      // They set off and arrive gently.
      const across = stance.move ? 2 * smooth((stance.across + 1) / 2) - 1 : side;
      const gybing = stance.move === 'gybe';
      /** 0 at their place on either side, 1 halfway: in front of the mast in a tack, behind it in a gybe. */
      const halfway = 1 - Math.abs(across);

      // Sitting back against the sail: hips low and out, shoulders further out still.
      // Planing takes them lower and further back, and a turn carries them to its inside, but not into the boom.
      const inLine = Math.abs(windward.x);
      const outwards = (reach: number, inTurn: number, clear: number) => {
        const out = inLine * reach + side * inTurn * turn;
        return side * (out + inLine ** 2 * Math.max(0, clear + 0.8 * crowding - out));
      };
      hips.set(
        outwards(0.26 + 0.3 * pull + 0.06 * lift, 0.07, HIPS_CLEAR),
        0.86 - 0.12 * pull - 0.05 * lift,
        0.46 + windward.z * 0.14 + 0.06 * lift,
      );
      chest.set(
        outwards(0.3 + 0.52 * pull + 0.1 * lift, 0.18, CHEST_CLEAR),
        1.36 - 0.14 * pull - 0.07 * lift,
        0.38 + windward.z * 0.18 + 0.08 * lift,
      );
      if (gybing) {
        const upright = 1 - across ** 2;
        hips.lerp(HIPS_BEHIND, upright);
        chest.lerp(CHEST_BEHIND, upright);
      } else if (halfway > 0) {
        curve(hips, from.copy(hips), { ...HIPS_BESIDE, x: side * HIPS_BESIDE.x }, HIPS_AHEAD, halfway);
        curve(chest, from.copy(chest), { ...CHEST_BESIDE, x: side * CHEST_BESIDE.x }, CHEST_AHEAD, halfway);
      }
      hips.y += TALLER;
      chest.y += TALLER;

      // They face the sail, and turn with the way around the mast to go on facing it. In a gybe they
      // turn the other way, past the nose.
      const turnedShare = halfway ** 1.3;
      const forward = FACE_FORWARD * Math.max(0, windward.z) * (1 - turnedShare);
      const turned = (gybing ? -1 : 1) * (Math.PI / 2) * turnedShare - forward;
      facing.set(-side * Math.cos(turned), 0, Math.sin(turned));
      shoulders.set(-facing.z, 0, facing.x);

      for (const [place, end] of [[front, -1], [back, 1]] as const) {
        place.sole.set(windward.x * 0.13, DECK, 0.42 + end * 0.26);
        place.toes.set(-windward.x * 0.17, 0, -0.04 - 0.1 * Math.max(0, windward.z));
      }
      boom.subVectors(hands[1], hands[0]).normalize();
      mast.subVectors(mastHolds[0], mastHolds[1]).normalize();

      for (const { end, knee, elbow, foot, toes, hold } of sides) {
        /** How far this side of the body is on its way from the front of the board to the back. */
        const along = alongFor(end, stance.move ? stance.across : side);
        /** Which place it has on the board and boom: 0 in front, 1 at the back. */
        const role = along < 0.5 ? 0 : 1;

        (gybing ? placeFootInGybe : placeFootInTack)(footing, along, end, front, back);
        foot.copy(footing.sole);
        toes.copy(footing.toes);
        // Knees bend towards the sail. In a tack they also bend apart, to clear the mast.
        const apart = 0.5 + Math.min(1, halfway * 4) * (gybing ? 0.1 : 1.5);
        knee.copy(facing).addScaledVector(shoulders, end * apart);
        // Elbows hang down and outwards. A hand that reached that way itself would make its elbow flip over.
        elbow.set(0, -1, 0).addScaledVector(shoulders, end * 0.6);

        // From the boom to the mast, around with the mast in hand, and on to the boom on the other side.
        const onMast = (gybing ? mastGripInGybe : mastGripInTack)(along);
        hold.at.copy(hands[role]!).lerp(mastHolds[(end + 1) / 2]!, onMast);
        // On its way it goes below the boom and around the harness line, moving off quickly to clear its strap.
        const free = Math.sin(Math.PI * onMast);
        hold.at.y -= BELOW_BOOM * free ** 0.6;
        hold.at.addScaledVector(windward, AROUND_LINE * free ** 0.6);
        hold.onMast = onMast;
        hold.closed = 1 - free;

        // The hand reaches straight out from its shoulder: over the boom with the thumbs towards each other,
        // and around the mast from its own side with the thumb up.
        shoulder.copy(chest).addScaledVector(shoulders, end * SHOULDER_WIDTH);
        towards.copy(hands[role]!).sub(shoulder).setY(0);
        towards.addScaledVector(boom, -towards.dot(boom)).normalize();
        thumb.crossVectors(towards, UP).multiplyScalar(-end);
        grip.copy(facingTurn(towards.addScaledVector(UP, OVER_BOOM), thumb));
        towards.copy(mastHolds[(end + 1) / 2]!).sub(shoulder).normalize().addScaledVector(shoulders, -end * AROUND_MAST);
        towards.addScaledVector(mast, -towards.dot(mast));
        grip.slerp(facingTurn(towards, mast), onMast);
        hold.fingers.set(0, 1, 0).applyQuaternion(grip);
        hold.along.set(0, 0, 1).applyQuaternion(grip);
      }

      /** How far they look where they are going, and not at the mast. */
      const settled = gybing ? 1 : 1 - halfway;
      // Looking ahead or into the corner, chin a little towards the sail. In a tack they look at the
      // mast all the way around it, and ahead again on the other side.
      const wanted = settled * (windward.x * 0.25 - LOOK_ASIDE * turn) + (gybing ? 0 : side * Math.PI * smooth(halfway));
      const faced = Math.atan2(-facing.x, -facing.z);
      pose.look.set(
        0,
        faced + clamp(wrapAngle(wanted - faced), -NECK_LIMIT, NECK_LIMIT),
        settled * windward.x * -0.1 * pull,
      );
      body.pose(pose);
    },
  };
}
