import * as THREE from 'three';
import { clamp, degrees, smooth } from '../angles';
import type { Stance } from '../cruise/changingSides';
import { CHEST_BEHIND, HIPS_BEHIND, mastGripInGybe, placeFootInGybe } from './gybeSteps';
import { createHead } from './head';
import { Limb } from './limb';
import { createJoints } from './prototypeModels';
import type { SailColours } from './sails';
import { ANKLE_HEIGHT, alongFor, createFooting, curve, jointOffset, mastGripInTack, placeFootInTack } from './tackSteps';
import { createTorso } from './torso';

const SHOULDER_WIDTH = 0.155;
const HIP_WIDTH = 0.09;
/** How far the head turns to look into the tightest corner. */
const LOOK_ASIDE = degrees(42);
/** How far they turn towards the nose with the sail square across the board. */
const FACE_FORWARD = degrees(40);
/** The body stays at least this far out, clear of the boom, where the sail is in line with the board. */
const HIPS_CLEAR = 0.3;
const CHEST_CLEAR = 0.37;
/** Half the length of a leg and of an arm when they are straight. */
const HALF_LEG = 0.365;
const HALF_ARM = 0.29;

/** Where the hips and chest go in a tack: out beside the mast, then in front of it. */
const HIPS_BESIDE = { x: 0.58, y: 0.74, z: -0.42 };
const HIPS_AHEAD = { x: 0, y: 0.88, z: -0.57 };
const CHEST_BESIDE = { x: 0.62, y: 1.3, z: -0.45 };
const CHEST_AHEAD = { x: 0, y: 1.4, z: -0.6 };

interface Pose {
  /** How hard the sail pulls, from 0 to 1. */
  readonly pull: number;
  /** How far the board is up and planing, from 0 to 1. */
  readonly lift: number;
  /** -1 turning hard left, 1 hard right. */
  readonly turn: number;
  /** Runs on while the cruise does, in seconds. */
  readonly time: number;
  /** How far the sail is swung towards the windsurfer, as the sine of its angle. */
  readonly crowding: number;
  /** Where the left and the right hand can hold the mast. */
  readonly mastHolds: readonly [THREE.Vector3, THREE.Vector3];
  readonly stance: Stance;
}

const cloth = (color = 0xffffff) => new THREE.MeshStandardMaterial({ color, roughness: 0.75 });

/** The person riding the rig, posed each frame to hold the boom. */
export function createWindsurfer() {
  const figure = new THREE.Group();
  const skin = cloth(0xc58457);
  // These take the colours of the sail.
  const shirt = cloth();
  // Of its own, because the torso makes the shirt ripple.
  const sleeves = cloth();
  const stripe = cloth();
  const cap = cloth();
  const brim = cloth();
  const shorts = cloth(0x1d3550);

  const limb = (startRadius: number, endRadius: number, material: THREE.Material) => {
    const part = new Limb(startRadius, endRadius, material);
    figure.add(part);
    return part;
  };
  const sides = [-1, 1].map((end) => ({
    end,
    thigh: limb(0.092, 0.07, shorts),
    knee: limb(0.062, 0.058, skin),
    shin: limb(0.06, 0.042, skin),
    foot: limb(0.045, 0.035, skin),
    sleeve: limb(0.062, 0.05, sleeves),
    forearm: limb(0.045, 0.032, skin),
    hand: limb(0.042, 0.036, skin),
  }));
  const neck = limb(0.05, 0.05, skin);

  const torso = createTorso({ shorts, harness: cloth(0x22262b), shirt, stripe });
  const head = createHead({ skin, hair: cloth(0x4a2c1b), cap, brim });
  figure.add(torso.body, head);

  const point = () => new THREE.Vector3();
  const hips = point();
  const chest = point();
  const shoulders = point();
  const facing = point();
  const front = createFooting();
  const back = createFooting();
  const footing = createFooting();
  // Scratch points, reused every frame.
  const [a, b, c, grip, joint] = [point(), point(), point(), point(), point()];

  const joints = createJoints();
  return {
    figure,
    /** PROTOTYPE: where everything went in the last pose. */
    joints,
    /** Gives the clothes the colours of a sail. */
    dress({ main, accent, pale }: SailColours) {
      for (const part of [shirt, sleeves, cap]) part.color.set(main);
      stripe.color.set(pale);
      brim.color.set(accent);
    },
    /**
     * `hands` are the two grips on the boom, front first, and `windward` points
     * away from the sail.
     */
    pose(
      hands: readonly [THREE.Vector3, THREE.Vector3],
      windward: THREE.Vector3,
      { pull, lift, turn, time, crowding, mastHolds, stance }: Pose,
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
        curve(hips, a.copy(hips), { ...HIPS_BESIDE, x: side * HIPS_BESIDE.x }, HIPS_AHEAD, halfway);
        curve(chest, a.copy(chest), { ...CHEST_BESIDE, x: side * CHEST_BESIDE.x }, CHEST_AHEAD, halfway);
      }

      // They face the sail, and turn with the way around the mast to go on facing it. In a gybe they
      // turn the other way, past the nose.
      const turnedShare = halfway ** 1.3;
      const forward = FACE_FORWARD * Math.max(0, windward.z) * (1 - turnedShare);
      const turned = (gybing ? -1 : 1) * (Math.PI / 2) * turnedShare - forward;
      facing.set(-side * Math.cos(turned), 0, Math.sin(turned));
      // From the left shoulder to the right.
      shoulders.set(-facing.z, 0, facing.x);

      for (const [place, end] of [[front, -1], [back, 1]] as const) {
        place.ankle.set(windward.x * 0.13, ANKLE_HEIGHT, 0.46 + end * 0.27);
        place.toes.set(-windward.x * 0.17, -0.05, -0.04 - 0.1 * Math.max(0, windward.z));
      }

      joints.hips.copy(hips);
      joints.chest.copy(chest);
      joints.shoulders.copy(shoulders);
      joints.facing.copy(facing);
      joints.boom.subVectors(hands[1], hands[0]).normalize();
      joints.mast.subVectors(mastHolds[0], mastHolds[1]).normalize();
      for (const { end, thigh, knee, shin, foot, sleeve, forearm, hand } of sides) {
        /** How far this side of the body is on its way from the front of the board to the back. */
        const along = alongFor(end, stance.move ? stance.across : side);
        /** Which place it has on the board and boom: 0 in front, 1 at the back. */
        const role = along < 0.5 ? 0 : 1;

        const hip = a.copy(hips).addScaledVector(shoulders, end * HIP_WIDTH);
        (gybing ? placeFootInGybe : placeFootInTack)(footing, along, end, front, back);
        const ankle = b.copy(footing.ankle);
        // Knees bend towards the sail. In a tack a near foot bends them further, and apart, to clear the mast.
        const bend = joint.addVectors(hip, ankle).multiplyScalar(0.5);
        const settledBend = inLine * (0.05 + 0.06 * pull);
        const spare = Math.min(1, halfway * 4) * Math.max(0, jointOffset(HALF_LEG, hip.distanceTo(ankle)) - settledBend);
        bend.addScaledVector(facing, settledBend + 0.4 * spare);
        bend.addScaledVector(shoulders, end * (0.05 + (gybing ? 0.25 : 0.8) * spare));
        const noted = joints.sides[(end + 1) / 2]!;
        noted.knee.copy(bend);
        noted.ankle.copy(ankle);
        noted.toes.copy(footing.toes);
        thigh.stretch(hip, bend);
        knee.stretch(bend, c.lerpVectors(bend, ankle, 0.1));
        shin.stretch(bend, ankle);
        foot.stretch(ankle, c.copy(ankle).add(footing.toes));

        const shoulder = a.copy(chest).addScaledVector(shoulders, end * SHOULDER_WIDTH);
        shoulder.y += 0.045;
        // From the boom to the mast, around with the mast in hand, and on to the boom on the other side.
        const onMast = (gybing ? mastGripInGybe : mastGripInTack)(along);
        grip.copy(hands[role]!);
        if (onMast > 0) {
          const onto = mastHolds[(end + 1) / 2]!;
          const hold = c.copy(hips).sub(onto).setY(0).setLength(0.05).add(onto);
          grip.lerp(hold, onMast);
          // Below the boom, in a tack around the outside of it, and no further than the arm reaches.
          const free = Math.sin(Math.PI * onMast);
          if (!gybing) grip.x += side * 0.13 * free;
          grip.y -= 0.06 * free;
          const reach = grip.distanceTo(shoulder);
          grip.lerp(shoulder, free * clamp(1 - (2 * HALF_ARM) / reach, 0, 1));
        }
        const elbow = joint.lerpVectors(shoulder, grip, 0.5);
        const drop = Math.max(0.07, jointOffset(HALF_ARM, shoulder.distanceTo(grip)));
        elbow.y -= THREE.MathUtils.lerp(0.07, drop, Math.min(1, halfway * 4));
        noted.elbow.copy(elbow);
        noted.grip.copy(grip);
        noted.onMast = onMast;
        sleeve.stretch(shoulder, elbow);
        forearm.stretch(elbow, grip);
        hand.stretch(b.copy(grip).add({ x: 0, y: 0, z: -0.035 }), c.copy(grip).add({ x: 0, y: 0, z: 0.035 }));
      }
      torso.stretch(hips, a.copy(chest).add({ x: 0, y: 0.09, z: 0 }), shoulders);
      torso.ripple(time, lift);
      /** How far they look where they are going, and not at the mast. */
      const settled = gybing ? 1 : 1 - halfway;
      head.position.copy(chest).add({ x: -windward.x * 0.04 * settled, y: 0.285, z: -0.03 * settled });
      neck.stretch(a.copy(chest).add({ x: 0, y: 0.08, z: 0 }), b.copy(head.position).add({ x: 0, y: -0.06, z: 0.01 }));
      // Looking ahead or into the corner, chin a little towards the sail. In a tack they look at the
      // mast all the way around it, and ahead again on the other side.
      head.rotation.set(
        0,
        settled * (windward.x * 0.25 - LOOK_ASIDE * turn) + (gybing ? 0 : side * Math.PI * smooth(halfway)),
        settled * windward.x * -0.1 * pull,
      );
      joints.look.copy(head.rotation);
    },
  };
}
