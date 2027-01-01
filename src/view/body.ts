import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import modelUrl from '../../models/windsurfer/windsurfer.glb?url';
import { createCap } from './cap';
import type { Daylight } from './daylight';
import { createHair } from './hair';
import { createHand, createHold, type Hold } from './hand';
import { createScalp } from './scalp';
import type { SailColours } from './sails';
import { creaseShirt } from './shirt';
import { bendBetween, createSkeleton, turnFromRest } from './skeleton';
import { HELD_RADII } from './spars';
import { createSunglasses } from './sunglasses';

/** The model is 1.8 metres tall, a little large for the rig. */
const SCALE = 0.92;
/** An arm or leg is never quite straight. */
const FULL_REACH = 0.985;
/** How much of the way to a hand out of reach the chest goes. The rest comes from leaning again in the next round. */
const CHEST_FOLLOWS = 0.8;
const ROUNDS = 6;
/** From the left shoulder joint to the armpit, in metres. */
const BELOW_SHOULDER = new THREE.Vector3(-0.01, -0.09, 0);
/** How much the neck shares in the turning of the head. */
const NECK_SHARE = 0.45;

const UP = new THREE.Vector3(0, 1, 0);
/** The model rests facing this way. */
const AHEAD = new THREE.Vector3(0, 0, 1);

/**
 * Where the parts of the body are to go. The feet and closed hands go there, and the rest
 * follows if it must. An open hand stays within the arm's reach.
 */
export interface Pose {
  /** Between the hip joints. */
  readonly hips: THREE.Vector3;
  /** Between the shoulders, at the base of the neck. */
  readonly chest: THREE.Vector3;
  /** Which way the body faces. */
  readonly facing: THREE.Vector3;
  /** How the head is turned from looking along -z. */
  readonly look: THREE.Euler;
  readonly left: Side;
  readonly right: Side;
}

interface Side {
  /** Which way the knee and elbow bend. */
  readonly knee: THREE.Vector3;
  readonly elbow: THREE.Vector3;
  /** The sole of the foot, below its ankle. */
  readonly foot: THREE.Vector3;
  readonly toes: THREE.Vector3;
  readonly hold: Hold;
}

const createSide = (): Side => ({
  knee: new THREE.Vector3(),
  elbow: new THREE.Vector3(),
  foot: new THREE.Vector3(),
  toes: new THREE.Vector3(),
  hold: createHold(),
});

export const createPose = (): Pose => ({
  hips: new THREE.Vector3(),
  chest: new THREE.Vector3(),
  facing: new THREE.Vector3(),
  look: new THREE.Euler(),
  left: createSide(),
  right: createSide(),
});

/** The loaded model, which `createBody` uses up. */
export type BodyModel = THREE.Group;

/** Loads the model for the windsurfer's body. It is built into the page, so nothing is fetched from elsewhere. */
export async function loadBodyModel(): Promise<BodyModel> {
  return (await new GLTFLoader().loadAsync(modelUrl)).scene;
}

/** The windsurfer's body, made once from its model. It is dressed and ready to be posed. */
export function createBody(bodyModel: BodyModel, daylight: Daylight) {
  const figure = new THREE.Group();
  bodyModel.scale.setScalar(SCALE);
  figure.add(bodyModel);
  const skeleton = createSkeleton(figure);
  const { restingAt, restingFrom, placeOf } = skeleton;

  const parts = new Map<string, THREE.SkinnedMesh>();
  bodyModel.traverse((part) => {
    if (!(part instanceof THREE.SkinnedMesh)) return;
    // Its size is only known at rest.
    part.frustumCulled = false;
    const material = part.material as THREE.MeshStandardMaterial;
    material.roughness = 0.75;
    parts.set(material.name, part);
  });
  const materialOf = (name: string) => parts.get(name)!.material as THREE.MeshStandardMaterial;
  // Tans the skin's own picture.
  materialOf('skin').color.set(0xdcc09c);
  materialOf('shorts').color.set(0x1d3550);
  materialOf('harness').color.set(0x22262b);

  const { cap, dress: dressCap } = createCap(daylight);
  const headgear = new THREE.Group();
  headgear.add(cap, createSunglasses(daylight));
  headgear.scale.setScalar(SCALE);
  figure.add(headgear);
  skeleton.bone('head').attach(headgear);
  const scalp = createScalp(parts.get('skin')!, ['head', 'neck_01', 'spine_03'].map(skeleton.bone), SCALE);
  const { shape, material } = createHair(daylight, scalp);
  const hair = new THREE.SkinnedMesh(shape.scale(SCALE, SCALE, SCALE), material);
  hair.frustumCulled = false;
  figure.add(hair);
  // A skeleton of its own over a few of the same bones, which are at rest now.
  hair.bind(new THREE.Skeleton([...scalp.bones]));

  const restHips = restingAt('thigh_l').clone().lerp(restingAt('thigh_r'), 0.5);
  const restNeck = restingAt('neck_01');
  creaseShirt([parts.get('shirt')!, parts.get('stripe')!], {
    harnessTop: THREE.MathUtils.lerp(restHips.y, restNeck.y, 0.35),
    armpit: restingAt('upperarm_l').clone().add(BELOW_SHOULDER),
  });

  const torsoTurn = turnFromRest(restNeck.clone().sub(restHips).setX(0), AHEAD);
  const pelvisFromHips = restingAt('pelvis').clone().sub(restHips);
  const ankleHeight = restingAt('foot_l').y;
  const thigh = restingFrom('thigh_l', 'calf_l').length();
  const calf = restingFrom('calf_l', 'foot_l').length();
  const limbs = (['l', 'r'] as const).map((s) => {
    const upperArm = restingFrom(`upperarm_${s}`, `lowerarm_${s}`);
    const forearm = restingFrom(`lowerarm_${s}`, `hand_${s}`);
    // The elbow is made to bend the way it already does at rest.
    const line = upperArm.clone().add(forearm).normalize();
    const elbow = upperArm.clone().addScaledVector(line, -upperArm.dot(line)).normalize();
    const knuckles = restingFrom(`pinky_01_${s}`, `index_01_${s}`);
    return {
      s,
      turnThigh: turnFromRest(restingFrom(`thigh_${s}`, `calf_${s}`), AHEAD),
      turnCalf: turnFromRest(restingFrom(`calf_${s}`, `foot_${s}`), AHEAD),
      turnFoot: turnFromRest(UP, restingFrom(`foot_${s}`, `ball_${s}`)),
      upperArm: upperArm.length(),
      forearm: forearm.length(),
      turnUpperArm: turnFromRest(upperArm, elbow),
      turnForearmByElbow: turnFromRest(forearm, elbow),
      turnForearmByHand: turnFromRest(forearm, knuckles),
      hand: createHand(skeleton, s, HELD_RADII),
    };
  });

  const torso = new THREE.Vector3();
  const at = new THREE.Vector3();
  const pull = new THREE.Vector3();
  const headTurn = new THREE.Quaternion();
  const aboutFace = new THREE.Quaternion().setFromAxisAngle(UP, Math.PI);

  return {
    figure,
    /** Gives the clothes the colours of a sail. */
    dress(sail: SailColours) {
      materialOf('shirt').color.set(sail.main);
      materialOf('stripe').color.set(sail.pale);
      dressCap(sail);
    },
    pose({ hips: wantedHips, chest: wantedChest, facing, look, left, right }: Pose) {
      const sides = [left, right];
      const ankles = sides.map(({ foot }) => foot.clone().setY(foot.y + ankleHeight));
      const wrists = sides.map(({ hold }, i) => limbs[i]!.hand.wristFor(hold));
      const hips = wantedHips.clone();
      const chest = wantedChest.clone();
      let turn: THREE.Quaternion;
      /** Draws `part` along by as much as a limb from `joint` falls short of `end`. */
      const follow = (part: THREE.Vector3, joint: string, end: THREE.Vector3, length: number, share: number) => {
        pull.copy(end).sub(placeOf(joint));
        const over = pull.length() - length * FULL_REACH;
        if (over > 0) part.addScaledVector(pull.normalize(), over * share);
      };
      for (let round = 0; ; round++) {
        turn = torsoTurn(torso.subVectors(chest, hips), facing);
        skeleton.place('pelvis', at.copy(pelvisFromHips).applyQuaternion(turn).add(hips));
        for (const name of ['pelvis', 'spine_01', 'spine_02', 'spine_03']) skeleton.turn(name, turn);
        if (round === ROUNDS) break;
        limbs.forEach(({ s, upperArm, forearm }, i) => {
          follow(hips, `thigh_${s}`, ankles[i]!, thigh + calf, 1);
          // A hand on its way is brought back within reach instead.
          follow(chest, `upperarm_${s}`, wrists[i]!, upperArm + forearm, CHEST_FOLLOWS * sides[i]!.hold.closed);
        });
      }

      headTurn.setFromEuler(look).multiply(aboutFace);
      skeleton.turn('neck_01', turn.slerp(headTurn, NECK_SHARE));
      skeleton.turn('head', headTurn);

      limbs.forEach((limb, i) => {
        const { s, hand } = limb;
        const { knee, elbow, toes, hold } = sides[i]!;
        const hip = placeOf(`thigh_${s}`);
        const leg = bendBetween(hip, ankles[i]!, thigh, calf, knee);
        skeleton.turn(`thigh_${s}`, limb.turnThigh(at.subVectors(leg.joint, hip), leg.side));
        skeleton.turn(`calf_${s}`, limb.turnCalf(at.subVectors(leg.end, leg.joint), leg.side));
        skeleton.turn(`foot_${s}`, limb.turnFoot(UP, toes));

        const shoulder = placeOf(`upperarm_${s}`);
        const arm = bendBetween(shoulder, wrists[i]!, limb.upperArm, limb.forearm, elbow);
        skeleton.turn(`upperarm_${s}`, limb.turnUpperArm(at.subVectors(arm.joint, shoulder), arm.side));
        // The forearm takes half of the hand's twist.
        const reach = at.subVectors(arm.end, arm.joint);
        const twist = limb.turnForearmByElbow(reach, arm.side).slerp(limb.turnForearmByHand(reach, hold.along), 0.5);
        skeleton.turn(`lowerarm_${s}`, twist);
        hand.take(hold);
      });
    },
  };
}

export type Body = ReturnType<typeof createBody>;
