import * as THREE from 'three';
import { degrees } from '../angles';
import { createHead } from './head';
import { Limb } from './limb';
import type { SailColours } from './sails';
import { createTorso } from './torso';

const FOOT_HEIGHT = 0.15;
const SHOULDER_WIDTH = 0.155;
const HIP_WIDTH = 0.09;
/** How far the head turns to look into the tightest corner. */
const LOOK_ASIDE = degrees(42);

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
  // Scratch points, reused every frame.
  const [a, b, c, joint] = [point(), point(), point(), point()];

  return {
    figure,
    /** Gives the clothes the colours of a sail. */
    dress({ main, accent, pale }: SailColours) {
      for (const part of [shirt, sleeves, cap]) part.color.set(main);
      stripe.color.set(pale);
      brim.color.set(accent);
    },
    /**
     * `hands` are the two grips on the boom, front first, and `windward` points
     * away from the sail. `pull` is how hard the sail pulls and `lift` how far the
     * board is up and planing, both from 0 to 1. `turn` is -1 turning hard left, 1 hard right.
     * `time` runs on while the cruise does, in seconds.
     */
    pose(
      hands: readonly [THREE.Vector3, THREE.Vector3],
      windward: THREE.Vector3,
      { pull, lift, turn, time }: { pull: number; lift: number; turn: number; time: number },
    ) {
      // Sitting back against the sail: hips low and out, shoulders further out still.
      // Planing takes them lower and further back, and a turn carries them to its inside.
      hips.set(
        windward.x * (0.26 + 0.3 * pull + 0.06 * lift) + 0.07 * turn,
        0.86 - 0.12 * pull - 0.05 * lift,
        0.46 + windward.z * 0.14 + 0.06 * lift,
      );
      chest.set(
        windward.x * (0.3 + 0.52 * pull + 0.1 * lift) + 0.18 * turn,
        1.36 - 0.14 * pull - 0.07 * lift,
        0.38 + windward.z * 0.18 + 0.08 * lift,
      );

      for (const { end, thigh, knee, shin, foot, sleeve, forearm, hand } of sides) {
        const hip = a.copy(hips).add(c.set(0, 0, end * HIP_WIDTH));
        const ankle = b.set(windward.x * 0.13, FOOT_HEIGHT + 0.05, 0.46 + end * 0.27);
        // Knees bend towards the sail.
        const bend = joint.addVectors(hip, ankle).multiplyScalar(0.5);
        bend.x -= windward.x * (0.05 + 0.06 * pull);
        bend.z += end * 0.05;
        thigh.stretch(hip, bend);
        knee.stretch(bend, c.lerpVectors(bend, ankle, 0.1));
        shin.stretch(bend, ankle);
        c.set(ankle.x - windward.x * 0.17, FOOT_HEIGHT, ankle.z - 0.04);
        foot.stretch(ankle, c);

        const shoulder = a.copy(chest).add(c.set(0, 0.045, end * SHOULDER_WIDTH));
        const grip = hands[(end + 1) / 2]!;
        const elbow = joint.lerpVectors(shoulder, grip, 0.5);
        elbow.y -= 0.07;
        sleeve.stretch(shoulder, elbow);
        forearm.stretch(elbow, grip);
        hand.stretch(b.copy(grip).add({ x: 0, y: 0, z: -0.035 }), c.copy(grip).add({ x: 0, y: 0, z: 0.035 }));
      }
      torso.stretch(hips, a.copy(chest).add({ x: 0, y: 0.09, z: 0 }));
      torso.ripple(time, lift);
      head.position.copy(chest).add({ x: -windward.x * 0.04, y: 0.285, z: -0.03 });
      neck.stretch(a.copy(chest).add({ x: 0, y: 0.08, z: 0 }), b.copy(head.position).add({ x: 0, y: -0.06, z: 0.01 }));
      // Looking ahead or into the corner, chin a little towards the sail.
      head.rotation.set(0, windward.x * 0.25 - LOOK_ASIDE * turn, windward.x * -0.1 * pull);
    },
  };
}
