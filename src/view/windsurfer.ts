import * as THREE from 'three';
import { Limb } from './limb';

const FOOT_HEIGHT = 0.15;
const SHOULDER_WIDTH = 0.17;
const HIP_WIDTH = 0.09;

const cloth = (color: number) => new THREE.MeshStandardMaterial({ color, roughness: 0.75 });

/** The person riding the rig, posed each frame to hold the boom. */
export function createWindsurfer() {
  const figure = new THREE.Group();
  const skin = cloth(0xc58457);
  const shirt = cloth(0xfdf3df);
  const vest = cloth(0x14708a);
  const shorts = cloth(0x1d3550);
  const hair = cloth(0x4a2c1b);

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
    sleeve: limb(0.062, 0.05, shirt),
    forearm: limb(0.045, 0.032, skin),
    hand: limb(0.042, 0.036, skin),
    flank: limb(0.1, 0.125, vest),
  }));
  const waist = limb(0.115, 0.12, shorts);
  const yoke = limb(0.085, 0.085, shirt);
  const neck = limb(0.05, 0.05, skin);

  const head = new THREE.Group();
  const face = new THREE.Mesh(new THREE.SphereGeometry(0.115, 20, 16), skin);
  face.scale.set(0.9, 1.15, 1);
  const crop = new THREE.Mesh(new THREE.SphereGeometry(0.128, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.56), hair);
  crop.scale.set(0.94, 1.12, 1.04);
  crop.rotation.x = 0.55;
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 8), skin);
  nose.position.set(0, -0.01, -0.118);
  head.add(face, crop, nose);
  figure.add(head);

  const point = () => new THREE.Vector3();
  const hips = point();
  const chest = point();
  // Scratch points, reused every frame.
  const [a, b, c, joint] = [point(), point(), point(), point()];

  return {
    figure,
    /**
     * `hands` are the two grips on the boom, front first, and `windward` points
     * away from the sail. `pull` is how hard the sail pulls and `lift` how far the
     * board is up and planing, both from 0 to 1. `turn` is -1 turning hard left, 1 hard right.
     */
    pose(
      hands: readonly [THREE.Vector3, THREE.Vector3],
      windward: THREE.Vector3,
      { pull, lift, turn }: { pull: number; lift: number; turn: number },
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

      for (const { end, thigh, knee, shin, foot, sleeve, forearm, hand, flank } of sides) {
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

        const shoulder = a.copy(chest).add(c.set(0, 0.06, end * SHOULDER_WIDTH));
        flank.stretch(b.copy(hips).add(c.set(0, 0.08, end * 0.06)), c.copy(chest).add({ x: 0, y: -0.03, z: end * 0.085 }));
        const grip = hands[(end + 1) / 2]!;
        const elbow = joint.lerpVectors(shoulder, grip, 0.5);
        elbow.y -= 0.07;
        sleeve.stretch(shoulder, elbow);
        forearm.stretch(elbow, grip);
        hand.stretch(b.copy(grip).add({ x: 0, y: 0, z: -0.035 }), c.copy(grip).add({ x: 0, y: 0, z: 0.035 }));
      }
      waist.stretch(a.copy(hips).add({ x: 0, y: 0.02, z: -0.05 }), b.copy(hips).add({ x: 0, y: 0.02, z: 0.05 }));
      yoke.stretch(
        a.copy(chest).add({ x: 0, y: 0.055, z: -SHOULDER_WIDTH * 0.8 }),
        b.copy(chest).add({ x: 0, y: 0.055, z: SHOULDER_WIDTH * 0.8 }),
      );
      head.position.copy(chest).add({ x: -windward.x * 0.04, y: 0.3, z: -0.03 });
      neck.stretch(a.copy(chest).add({ x: 0, y: 0.08, z: 0 }), b.copy(head.position).add({ x: 0, y: -0.06, z: 0.01 }));
      // Looking ahead, chin a little towards the sail.
      head.rotation.set(0, windward.x * 0.25, windward.x * -0.1 * pull);
    },
  };
}
